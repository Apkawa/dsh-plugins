import z from "@deepseek-ai/schemastery";
//#region ../utils/lib/log.js
const registry = /* @__PURE__ */ new Map();
var Log = class Log {
	namespace;
	constructor(namespace) {
		this.namespace = namespace;
		const existing = registry.get(namespace);
		if (existing) return existing;
		registry.set(namespace, this);
	}
	newLog(sub) {
		return new Log(`${this.namespace}/${sub}`);
	}
	log(...args) {
		this.print("log", args);
	}
	info(...args) {
		this.print("info", args);
	}
	warn(...args) {
		this.print("warn", args);
	}
	debug(...args) {
		this.print("debug", args);
	}
	error(...args) {
		console.error(`ERROR [${this.namespace}] ${format(args)}`);
	}
	print(level, args) {
		if (process.env.DEBUG !== "1") return;
		console[level](`${level.toUpperCase()} [${this.namespace}] ${format(args)}`);
	}
};
function format(args) {
	return args.map(String).join(" ");
}
//#endregion
//#region src/probe.ts
const logger$2 = new Log("model-settings");
/** Replies larger than this are refused (mirrors dsh discovery). */
const MAX_RESPONSE_BYTES = 4194304;
/** Default listing-fetch timeout. */
const FETCH_TIMEOUT_MS = 15e3;
/**
* Join the base with the models endpoint, trimming a trailing slash. If the base
* already ends with `/v1` (an OpenAI-compatible root like `http://host:8080/v1`),
* append only `/models`; otherwise append `/v1/models`. This handles both spellings
* of a llama.cpp route's baseURL without double-stamping `/v1`.
*/
function modelsUrl(baseURL) {
	const base = baseURL.replace(/\/+$/, "");
	if (base.endsWith("/v1")) return `${base}/models`;
	return `${base}/v1/models`;
}
/**
* Read a reply body up to `MAX_RESPONSE_BYTES`, refusing one that outgrows the
* ceiling. A declared length is checked first so an honest server is turned away
* without transferring anything; the accumulated total is what actually enforces
* the bound, because a streaming or under-declaring server says little up front.
*/
async function readBounded(response) {
	const declared = Number(response.headers.get("content-length") ?? NaN);
	if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
		await response.body?.cancel();
		throw new Error("response exceeds the byte ceiling");
	}
	if (response.body === null) return "";
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > MAX_RESPONSE_BYTES) throw new Error("response exceeds the byte ceiling");
			chunks.push(value);
		}
	} finally {
		await reader.cancel().catch(() => {});
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return new TextDecoder().decode(bytes);
}
/**
* Fetch the `/v1/models` listing for one route. A single GET returns every model
* with its `status.preset`; v1 parses those presets for context sizes. Every
* failure — network error, timeout, non-2xx, oversized or malformed reply — throws
* a descriptive Error so the caller can see exactly what went wrong (the watcher's
* .catch logs it); no silent nulls.
* @param fetcher - the injected fetch seam (production: global fetch).
* @param baseURL - the route's endpoint base.
* @param options - optional Bearer key and timeout.
* @returns the listing entries; throws on any failure.
*/
async function fetchModels(fetcher, baseURL, options) {
	const url = modelsUrl(baseURL);
	logger$2.debug(`fetchModels GET ${url} auth=${options?.apiKey !== void 0}`);
	const controller = new AbortController();
	const timeoutMs = options?.timeoutMs ?? FETCH_TIMEOUT_MS;
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const headers = { accept: "application/json" };
		if (options?.apiKey !== void 0) headers.authorization = `Bearer ${options.apiKey}`;
		const response = await fetcher.fetch(url, {
			method: "GET",
			headers,
			signal: controller.signal
		});
		logger$2.debug(`fetchModels HTTP ${response.status}`);
		if (!response.ok) throw new Error(`fetchModels: HTTP ${response.status} from ${url}`);
		const body = await readBounded(response);
		logger$2.debug(`fetchModels body=${body.length} bytes`);
		let json;
		try {
			json = JSON.parse(body);
		} catch {
			throw new Error(`fetchModels: malformed JSON from ${url}`);
		}
		const root = typeof json === "object" && json !== null ? json : null;
		if (root === null || !Array.isArray(root.data)) throw new Error(`fetchModels: no data[] in reply from ${url}`);
		logger$2.debug(`fetchModels parsed ${root.data.length} models`);
		return root.data;
	} catch (err) {
		throw err instanceof Error ? err : new Error(String(err));
	} finally {
		clearTimeout(timer);
	}
}
//#endregion
//#region src/props.ts
/**
* Parse the context keys out of a llama-server INI preset (the `status.preset`
* field of a `/v1/models` entry). Lines look like `ctx-size = 120000`; only the
* two integer keys v1 cares about are extracted, everything else is ignored.
* @param preset - the INI text, or undefined when the entry has no preset.
* @returns the found keys; `{}` when none apply.
*/
function parsePreset(preset) {
	if (typeof preset !== "string" || preset.length === 0) return {};
	const result = {};
	for (const line of preset.split("\n")) {
		const match = line.match(/^\s*(ctx-size|fit-ctx)\s*=\s*(\d+)\s*$/);
		if (match === null) continue;
		const value = Number(match[2]);
		if (match[1] === "ctx-size") result.ctxSize = value;
		else result.fitCtx = value;
	}
	return result;
}
/**
* Extract the context window from one `/v1/models` entry: prefer an explicit
* `ctx-size`, fall back to `fit-ctx`. @returns the size, or `null` when neither
* key is present or positive (the model's context is unknown from the listing).
*/
function contextWindowFromEntry(entry) {
	const parsed = parsePreset(entry.status?.preset);
	if (parsed.ctxSize !== void 0 && parsed.ctxSize > 0) return parsed.ctxSize;
	if (parsed.fitCtx !== void 0 && parsed.fitCtx > 0) return parsed.fitCtx;
	return null;
}
/**
* True when a listing entry declares image input via `architecture.input_modalities`.
* Only a list naming `image` counts; anything else (absent, empty, malformed)
* means the endpoint says nothing about vision.
*/
function entrySupportsVision(entry) {
	const list = entry.architecture?.input_modalities;
	if (!Array.isArray(list)) return false;
	return list.some((modality) => modality === "image");
}
//#endregion
//#region src/round.ts
/**
* Floor an n_ctx value down to the nearest thousand so a route never claims
* more context than it actually has. Values at or below 1000 are returned
* unchanged; any non-finite or non-positive input yields `null` so a caller
* can treat it as "no usable context size" and skip.
* @param nCtx - the raw context size read from llama.cpp `/props`.
* @returns the floored size, or `null` when the input is unusable.
*/
function roundDown(nCtx) {
	if (!Number.isFinite(nCtx) || nCtx <= 0) return null;
	const value = Math.floor(nCtx);
	return value <= 1e3 ? value : Math.floor(value / 1e3) * 1e3;
}
//#endregion
//#region src/settings-io.ts
/** Wire protocols that can serve llama.cpp `/props`; a route naming one is a candidate. */
const CANDIDATE_APIS = /* @__PURE__ */ new Set(["openai-completions", "llama.cpp"]);
/**
* Structural candidate rule (§3.1): the route names an openai-compatible or
* llama.cpp protocol and has a non-empty baseURL. Confirmation (that the endpoint
* really serves `/props`) is decided later by the probe, not here.
* @param route - the profile to judge; absent means it is not a candidate.
*/
function isCandidateRoute(route) {
	if (route === void 0) return false;
	const api = route.api;
	const baseURL = route.baseURL;
	return typeof api === "string" && CANDIDATE_APIS.has(api) && typeof baseURL === "string" && baseURL.length > 0;
}
/**
* Plan how one model's `contextWindow` changes, without touching the store. A
* model absent from the list is created as `{ id, contextWindow }`; an existing
* entry with no usable (nonzero) contextWindow is filled; an entry that already
* carries a positive contextWindow is left untouched — that is the user's override.
* @param models - the route's current models list.
* @param modelId - the model to size.
* @param rounded - the floored n_ctx to write.
*/
function planContextWindowWrite(models, modelId, rounded) {
	const index = models.findIndex((m) => m.id === modelId);
	if (index === -1) return {
		models: [...models, {
			id: modelId,
			contextWindow: rounded
		}],
		changed: true
	};
	const existing = models[index];
	if (existing !== void 0 && typeof existing.contextWindow === "number" && existing.contextWindow > 0) return {
		models: [...models],
		changed: false
	};
	return {
		models: models.map((m, i) => i === index ? {
			...m,
			contextWindow: rounded
		} : m),
		changed: true
	};
}
/**
* Plan how one model's `contextWindow` changes when the caller explicitly asks
* to replace the stored value (the settings UI's refresh/save path). Unlike
* {@link planContextWindowWrite}, an existing positive contextWindow is NOT a
* user override here — it is overwritten. A missing entry is created; a value
* that already matches needs no write.
* @param models - the route's current models list.
* @param modelId - the model to replace the value for.
* @param value - the contextWindow to store.
*/
function planContextWindowOverwrite(models, modelId, value) {
	const index = models.findIndex((m) => m.id === modelId);
	if (index === -1) return {
		models: [...models, {
			id: modelId,
			contextWindow: value
		}],
		changed: true
	};
	const existing = models[index];
	if (existing !== void 0 && existing.contextWindow === value) return {
		models: [...models],
		changed: false
	};
	return {
		models: models.map((m, i) => i === index ? {
			...m,
			contextWindow: value
		} : m),
		changed: true
	};
}
/** True for two modality lists that hold the same entries, order-insensitive. */
function sameModalitySet(a, b) {
	const sortedA = [...a].sort();
	const sortedB = [...b].sort();
	return sortedA.length === sortedB.length && sortedA.every((m, i) => m === sortedB[i]);
}
/**
* Plan how one model's `input` list changes when the caller explicitly asks to
* replace it (the vision checkbox's save path). Unlike {@link planContextWindowWrite},
* a stored list is NOT a user override here — it is overwritten; a stored list
* that already holds the same set needs no write. An absent entry is created as
* `{ id, input }`. @param models - the route's current models list.
* @param modelId - the model to replace the list for.
* @param input - the modality list to store.
*/
function planInputOverwrite(models, modelId, input) {
	const index = models.findIndex((m) => m.id === modelId);
	if (index === -1) return {
		models: [...models, {
			id: modelId,
			input: [...input]
		}],
		changed: true
	};
	const existing = models[index];
	if (existing !== void 0 && Array.isArray(existing.input) && sameModalitySet(existing.input, input)) return {
		models: [...models],
		changed: false
	};
	return {
		models: models.map((m, i) => i === index ? {
			...m,
			input: [...input]
		} : m),
		changed: true
	};
}
/** True when a thrown error is a settings revision conflict. */
function isConflict$1(err) {
	return err instanceof Error && err.code === "SETTINGS_CONFLICT";
}
/**
* Write one model's contextWindow through the store with revision fencing. Reads
* the section, plans the write, and persists it; on a single `SettingsConflictError`
* it re-reads and retries once, then gives up. A route that is absent from the
* section, or a value already held as a user override, is skipped quietly. Any
* other error — including a second conflict or a schema rejection — propagates.
* @param store - the injected settings seam.
* @param routeId - the provider route key to write under.
* @param modelId - the model to size.
* @param rounded - the floored n_ctx to write.
*/
async function persistModels(store, routeId, modelId, rounded) {
	let retried = false;
	for (;;) {
		const { value, revision } = store.read();
		const route = value.providers?.[routeId];
		if (route === void 0) return;
		const plan = planContextWindowWrite(Array.isArray(route.models) ? [...route.models] : [], modelId, rounded);
		if (!plan.changed) return;
		try {
			await store.setRouteModels(routeId, plan.models, revision);
			return;
		} catch (err) {
			if (isConflict$1(err) && !retried) {
				retried = true;
				continue;
			}
			throw err;
		}
	}
}
/**
* Explicitly replace one model's `contextWindow` through the store with
* revision fencing. Unlike {@link persistModels}, an existing positive value is
* overwritten — this is a deliberate user act (the settings UI's refresh/save),
* not the autofill path. On a single `SettingsConflictError` it re-reads and
* retries once, then gives up. A route that is absent from the section, or a
* value already stored, is skipped quietly; any other error propagates.
* @param store - the injected settings seam.
* @param routeId - the provider route key to write under.
* @param modelId - the model to replace the value for.
* @param value - the contextWindow to store.
*/
async function persistContextWindow(store, routeId, modelId, value) {
	let retried = false;
	for (;;) {
		const { value: section, revision } = store.read();
		const route = section.providers?.[routeId];
		if (route === void 0) return;
		const plan = planContextWindowOverwrite(Array.isArray(route.models) ? [...route.models] : [], modelId, value);
		if (!plan.changed) return;
		try {
			await store.setRouteModels(routeId, plan.models, revision);
			return;
		} catch (err) {
			if (isConflict$1(err) && !retried) {
				retried = true;
				continue;
			}
			throw err;
		}
	}
}
//#endregion
//#region src/efforts.ts
/** The thinking levels dsh offers, in escalation order (mirrors `llm-pi-ai` catalog). */
const THINKING_LEVELS = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
/** True when two mappings carry the same levels with the same wire values. */
function sameMapping(a, b) {
	const ak = Object.keys(a).slice().sort();
	const bk = Object.keys(b).slice().sort();
	if (ak.length !== bk.length) return false;
	if (!ak.every((k, i) => k === bk[i])) return false;
	return ak.every((k) => a[k] === b[k]);
}
/**
* Plan how one model's `reasoningEfforts` changes, without touching the store.
* A model absent from the list is created as `{ id, reasoningEfforts }`; an
* existing entry has its mapping replaced (an explicit edit always wins); a
* sibling field (name, contextWindow, …) and every other model are preserved.
* `changed` is false when the target already carries an identical mapping, so a
* no-op Save does not churn the revision. An empty mapping is the clear: it
* writes dsh's explicit non-reasoning spelling (`reasoningEfforts: false`).
* @param models - the route's current models list.
* @param modelId - the model to edit.
* @param efforts - the mapping the section holds (only offered levels; empty = clear).
*/
function planReasoningWrite(models, modelId, efforts) {
	const index = models.findIndex((m) => m.id === modelId);
	if (Object.keys(efforts).length === 0) return planClear(models, index, modelId);
	if (index === -1) return {
		models: [...models, {
			id: modelId,
			reasoningEfforts: { ...efforts }
		}],
		changed: true
	};
	const current = models[index]?.reasoningEfforts;
	if (current !== void 0 && sameMapping(current, efforts)) return {
		models: [...models],
		changed: false
	};
	return {
		models: models.map((m, i) => i === index ? {
			...m,
			reasoningEfforts: { ...efforts }
		} : m),
		changed: true
	};
}
/** Plan a clear: the entry gains dsh's explicit non-reasoning spelling (`reasoningEfforts: false`). */
function planClear(models, index, modelId) {
	if (index !== -1 && models[index]?.reasoningEfforts === false) return {
		models: [...models],
		changed: false
	};
	return {
		models: index === -1 ? [...models, {
			id: modelId,
			reasoningEfforts: false
		}] : models.map((m, i) => i === index ? {
			...m,
			reasoningEfforts: false
		} : m),
		changed: true
	};
}
/**
* Validate an efforts mapping against dsh's resolution rules. Returns one error
* string per problem; an empty array means the mapping is acceptable. Mirrors
* `llm-pi-ai`'s `resolveModelReasoning`: at least one thinking level beyond
* `off`; a `null` wire value only for `off`; no empty-string wire values. An
* empty mapping is legal on its own — it is the clear (a deliberate
* non-reasoning model, stored as `reasoningEfforts: false`).
* @param efforts - the mapping to judge (only offered levels present; empty = clear).
*/
function validateEfforts(efforts) {
	if (Object.keys(efforts).length === 0) return [];
	const errors = [];
	let offersNonOff = false;
	for (const level of THINKING_LEVELS) {
		const wire = efforts[level];
		if (wire === void 0) continue;
		if (wire === null) {
			if (level !== "off") errors.push(`"${level}" cannot be empty; only "off" may send nothing`);
		} else if (typeof wire === "string" && wire.length === 0) errors.push(`"${level}" must not be an empty string`);
		else offersNonOff = true;
	}
	if (!offersNonOff) errors.push("offers no thinking level beyond \"off\"");
	return errors;
}
//#endregion
//#region src/model-save.ts
/**
* One commit for the fields the v2 settings section edits together: a model's
* `contextWindow` (explicit overwrite), its `reasoningEfforts` mapping, and its
* `input` modality list. Composes the pure planners — {@link planContextWindowOverwrite},
* {@link planReasoningWrite}, and {@link planInputOverwrite} — into a single
* planned models list, so one Save is one revision-fenced write. Lives in its
* own module (rather than in settings-io) because it depends on both siblings;
* the store seam, the fencing and the retry rule are the same as everywhere
* else in this package.
*/
/**
* Plan one model's combined save without touching the store. Each provided part
* is planned in turn against the running models list, so an absent model ends
* up as a single merged entry. `changed` is false only when every provided part
* already matches, so a no-op Save does not churn the revision.
* @param models - the route's current models list.
* @param modelId - the model to edit.
* @param parts - which fields to commit; at least one is expected by callers.
*/
function planModelSave(models, modelId, parts) {
	let current = [...models];
	let changed = false;
	if (parts.contextWindow !== void 0) {
		const ctx = parts.contextWindow === null ? clearContextWindow(current, modelId) : planContextWindowOverwrite(current, modelId, parts.contextWindow);
		current = ctx.models;
		changed = changed || ctx.changed;
	}
	if (parts.efforts !== void 0) {
		const efforts = planReasoningWrite(current, modelId, parts.efforts);
		current = efforts.models;
		changed = changed || efforts.changed;
	}
	if (parts.input !== void 0) {
		const input = planInputOverwrite(current, modelId, parts.input);
		current = input.models;
		changed = changed || input.changed;
	}
	return {
		models: current,
		changed
	};
}
/** Plan the context-window clear: drop the stored key (an absent model has nothing to clear). */
function clearContextWindow(models, modelId) {
	const index = models.findIndex((m) => m.id === modelId);
	if (index === -1 || models[index]?.contextWindow === void 0) return {
		models: [...models],
		changed: false
	};
	return {
		models: models.map((m, i) => {
			if (i !== index) return m;
			const { contextWindow: _dropped, ...rest } = m;
			return rest;
		}),
		changed: true
	};
}
/** True when a thrown error is a settings revision conflict. */
function isConflict(err) {
	return err instanceof Error && err.code === "SETTINGS_CONFLICT";
}
/**
* Write one model's combined save through the store with revision fencing.
* Reads the section, plans the write, and persists it; on a single
* `SettingsConflictError` it re-reads and retries once, then gives up. A route
* that is absent from the section, or a save where every part already matches,
* is skipped quietly. Any other error — including a second conflict or a schema
* rejection — propagates.
* @param store - the injected settings seam.
* @param routeId - the provider route key to write under.
* @param modelId - the model to edit.
* @param parts - which fields to commit.
*/
async function persistModelSave(store, routeId, modelId, parts) {
	let retried = false;
	for (;;) {
		const { value: section, revision } = store.read();
		const route = section.providers?.[routeId];
		if (route === void 0) return;
		const plan = planModelSave(Array.isArray(route.models) ? [...route.models] : [], modelId, parts);
		if (!plan.changed) return;
		try {
			await store.setRouteModels(routeId, plan.models, revision);
			return;
		} catch (err) {
			if (isConflict(err) && !retried) {
				retried = true;
				continue;
			}
			throw err;
		}
	}
}
//#endregion
//#region src/autofill.ts
const logger$1 = new Log("model-settings");
/** The canonical list written for a vision-capable model; `text` is always present. */
const VISION_INPUT = ["text", "image"];
/** True when the model already carries a usable (positive) contextWindow. */
function hasNonzeroContextWindow(model) {
	return typeof model.contextWindow === "number" && model.contextWindow > 0;
}
/** True for a non-empty stored `input` list — a user or autofill decision, never overwritten. */
function hasExplicitInput(model) {
	return Array.isArray(model.input) && model.input.length > 0;
}
/** Build a map of modelId → context size from a listing, using ctx-size else fit-ctx. */
function contextSizesFromListing(entries) {
	const sizes = {};
	for (const entry of entries) {
		if (typeof entry.id !== "string") continue;
		const size = contextWindowFromEntry(entry);
		if (size !== null) sizes[entry.id] = size;
	}
	return sizes;
}
/** Build the set of model ids the listing declares vision-capable (`architecture.input_modalities`). */
function visionIdsFromListing(entries) {
	const ids = /* @__PURE__ */ new Set();
	for (const entry of entries) if (typeof entry.id === "string" && entrySupportsVision(entry)) ids.add(entry.id);
	return ids;
}
/**
* Run one autofill round. For each candidate route it fetches the `/v1/models`
* listing once and, per model, fills whichever parts are missing: a contextWindow
* for models without a nonzero one that carry a `ctx-size`/`fit-ctx` in the listing
* (rounded down), and an `input` of `[text, image]` for models without an explicit
* list whose entry declares image input. A part is never overwritten once stored.
* Routes whose models are all already sized and have an explicit input are skipped
* entirely — that is the self-cycle guard, so our own write never schedules another
* round (a route whose endpoint reports no modalities stays unsettled and is
* re-listed, but never re-written). Every failure — a failed or timed-out listing,
* or a refused write — skips that model quietly; nothing leaks to the caller, and
* the next round retries what was skipped.
*/
async function autofill(options) {
	logger$1.debug("autofill: round start");
	const section = options.store.read().value;
	for (const [routeId, route] of Object.entries(section.providers ?? {})) {
		if (!isCandidateRoute(route)) {
			logger$1.debug(`autofill: route "${routeId}" not a candidate (api=${route.api} baseURL=${route.baseURL}), skip`);
			continue;
		}
		const baseURL = route.baseURL;
		if (typeof baseURL !== "string" || baseURL.length === 0) continue;
		const models = route.models ?? [];
		if (models.every((m) => hasNonzeroContextWindow(m) && hasExplicitInput(m))) {
			logger$1.debug(`autofill: route "${routeId}" all ${models.length} models already sized and modalized, skip`);
			continue;
		}
		logger$1.debug(`autofill: route "${routeId}" baseURL=${baseURL} models=[${models.map((m) => m.id).join(", ")}]`);
		const apiKey = options.apiKeyFor?.(route);
		const fetchOptions = apiKey === void 0 ? void 0 : { apiKey };
		const entries = await fetchModels(options.fetcher, baseURL, fetchOptions);
		logger$1.debug(`autofill: got ${entries.length} models from listing`);
		const sizes = contextSizesFromListing(entries);
		logger$1.debug("autofill: parsed sizes:", JSON.stringify(sizes));
		const vision = visionIdsFromListing(entries);
		for (const model of models) {
			const parts = {};
			if (!hasNonzeroContextWindow(model)) {
				const raw = sizes[model.id];
				const rounded = raw === void 0 ? null : roundDown(raw);
				if (rounded !== null) parts.contextWindow = rounded;
			}
			if (!hasExplicitInput(model) && vision.has(model.id)) parts.input = [...VISION_INPUT];
			const partNames = Object.keys(parts);
			if (partNames.length === 0) {
				logger$1.debug(`autofill: model "${model.id}" has nothing to fill, skip`);
				continue;
			}
			logger$1.debug(`autofill: filling model "${model.id}" (${partNames.join(", ")})`);
			try {
				await persistModelSave(options.store, routeId, model.id, parts);
			} catch (err) {
				logger$1.error(`autofill: persist failed for "${model.id}":`, err);
			}
		}
	}
	logger$1.debug("autofill: round end");
}
//#endregion
//#region src/index.ts
const logger = new Log("model-settings");
const name = "model-settings";
/** The llm-pi-ai section we read and patch (owned by the llm adapter). At runtime
* the namespace is the plain profile entry id; the branded cast types it against
* the `dsh-settings` `SettingsNamespace` Branded type. */
const LLM_NS = "llm-pi-ai";
/** The logical RPC channel the browser card calls. */
const CHANNEL = "/model-settings";
/** Build an RPC error in the shape the dsh carrier validates (mirrors its `transportError` catch-all). */
function rpcFailure(code, message, details) {
	return {
		ok: false,
		error: {
			code,
			message,
			details
		}
	};
}
/** The host hmr's executing handle, or undefined when the host provides no such service.
* The root-level hmr service is only reachable from a plugin context through `inject`
* (a direct `ctx.hmr` read throws on Cordis contexts); the injected callback runs on
* the next tick once the service is available, so this is awaited. The host's `emit`
* does not await listeners, so the await never blocks the host's in-flight write, and
* a host without the service simply never settles this round. */
async function hmrExecuting(ctx) {
	let executing;
	await ctx.inject(["hmr"], (hctx) => {
		executing = hctx.hmr?.executing;
	});
	return executing;
}
/** Production fetch seam: the host process's global fetch. */
const productionFetcher = { fetch: (input, init) => globalThis.fetch(input, init) };
/** Resolve a route's Bearer key from its `apiKeyEnv` reference; absent means unauthenticated. */
function apiKeyFor(route) {
	const name = route.apiKeyEnv;
	if (typeof name !== "string" || name.length === 0) return void 0;
	const value = process.env[name];
	return value === void 0 ? void 0 : value;
}
/**
* Adapt the dsh settings seam to the `SettingsStore` the modules consume. Reads the
* llm-pi-ai section and its revision from a descriptor; writes one route's models
* list through a path op so nothing else in the section is restated or clobbered.
*/
function makeLlmStore(settings) {
	return {
		read() {
			const descriptor = settings.describe().find((row) => row.ns === LLM_NS);
			if (descriptor === void 0) return {
				value: {},
				revision: 0
			};
			return {
				value: descriptor.value,
				revision: descriptor.revision
			};
		},
		async setRouteModels(routeId, models, expectedRevision) {
			await settings.mutate(LLM_NS, [{
				op: "set",
				path: [
					"providers",
					routeId,
					"models"
				],
				value: [...models]
			}], expectedRevision);
		}
	};
}
/** The rows the card lists: every candidate route's models with their current contextWindow. */
function listModelRows(store) {
	const section = store.read().value;
	const rows = [];
	for (const [routeId, route] of Object.entries(section.providers ?? {})) {
		if (!isCandidateRoute(route)) continue;
		for (const model of route.models ?? []) rows.push({
			routeId,
			modelId: model.id,
			...model.contextWindow !== void 0 ? { contextWindow: model.contextWindow } : {}
		});
	}
	return rows;
}
/** The rows the v2 settings section lists: every candidate route's models with their current reasoningEfforts, contextWindow, and input. */
function listReasoningRows(store) {
	const section = store.read().value;
	const rows = [];
	for (const [routeId, route] of Object.entries(section.providers ?? {})) {
		if (!isCandidateRoute(route)) continue;
		for (const model of route.models ?? []) {
			const raw = model.reasoningEfforts;
			const efforts = typeof raw === "object" && raw !== null ? raw : void 0;
			const input = Array.isArray(model.input) && model.input.length > 0 ? model.input : void 0;
			rows.push({
				routeId,
				modelId: model.id,
				...model.contextWindow !== void 0 ? { contextWindow: model.contextWindow } : {},
				...efforts !== void 0 ? { efforts } : {},
				...input !== void 0 ? { input } : {}
			});
		}
	}
	return rows;
}
/** True for a non-empty list of dsh input modalities restricted to the `text`/`image` set. */
function isInputList(value) {
	if (!Array.isArray(value) || value.length === 0) return false;
	return value.every((modality) => modality === "text" || modality === "image");
}
/** Resolve one route's probe inputs from the section; a missing route or base throws. */
function resolveRoute(store, routeId) {
	const route = store.read().value.providers?.[routeId];
	if (route === void 0) throw new Error(`route "${routeId}" is not in the llm-pi-ai section`);
	return route;
}
/** The RPC handler for the `/model-settings` channel; every failure becomes an `ok:false` result. Exported so its endpoints are unit-testable. */
function makeRpcHandler(store, fetcher = productionFetcher) {
	return async (endpoint, payload) => {
		try {
			switch (endpoint) {
				case "listModels": return {
					ok: true,
					value: listModelRows(store)
				};
				case "fetchModels": {
					const p = payload;
					if (p?.routeId === void 0) return rpcFailure("bad-request", "fetchModels requires routeId", { issues: [] });
					const route = resolveRoute(store, p.routeId);
					const baseURL = route.baseURL;
					if (typeof baseURL !== "string" || baseURL.length === 0) throw new Error(`route "${p.routeId}" has no baseURL`);
					const apiKey = apiKeyFor(route);
					const entries = await fetchModels(fetcher, baseURL, apiKey === void 0 ? void 0 : { apiKey });
					if (entries === null) throw new Error("the endpoint did not return a llama.cpp model listing");
					return {
						ok: true,
						value: { models: entries.map((e) => ({
							id: e.id ?? null,
							contextWindow: contextWindowFromEntry(e)
						})) }
					};
				}
				case "applyContextWindows": {
					const p = payload;
					if (p?.routeId === void 0 || !Array.isArray(p.windows)) return rpcFailure("bad-request", "applyContextWindows requires routeId and windows", { issues: [] });
					for (const w of p.windows) {
						if (typeof w.modelId !== "string" || typeof w.rounded !== "number") return rpcFailure("bad-request", "each window needs a modelId and rounded size", { issues: [] });
						await persistModels(store, p.routeId, w.modelId, w.rounded);
					}
					return {
						ok: true,
						value: null
					};
				}
				case "listReasoningRows": return {
					ok: true,
					value: listReasoningRows(store)
				};
				case "saveModel": {
					const p = payload;
					if (p?.routeId === void 0 || p.modelId === void 0) return rpcFailure("bad-request", "saveModel requires routeId and modelId", { issues: [] });
					if (p.efforts === void 0 && p.contextWindow === void 0 && p.input === void 0) return rpcFailure("bad-request", "saveModel requires efforts, contextWindow, or input", { issues: [] });
					if (p.efforts !== void 0) {
						const errors = validateEfforts(p.efforts);
						if (errors.length > 0) return rpcFailure("bad-request", errors.join("; "), { issues: [] });
					}
					if (typeof p.contextWindow === "number" && (!Number.isInteger(p.contextWindow) || p.contextWindow <= 0)) return rpcFailure("bad-request", "contextWindow must be a positive integer", { issues: [] });
					if (p.input !== void 0 && !isInputList(p.input)) return rpcFailure("bad-request", "input must be a non-empty list of \"text\"/\"image\" modalities", { issues: [] });
					const parts = {};
					if (p.efforts !== void 0) parts.efforts = p.efforts;
					if (p.contextWindow !== void 0) parts.contextWindow = p.contextWindow;
					if (p.input !== void 0) parts.input = p.input;
					await persistModelSave(store, p.routeId, p.modelId, parts);
					return {
						ok: true,
						value: null
					};
				}
				case "refreshContextWindow": {
					const p = payload;
					if (p?.routeId === void 0 || p.modelId === void 0) return rpcFailure("bad-request", "refreshContextWindow requires routeId and modelId", { issues: [] });
					return {
						ok: true,
						value: { contextWindow: await refreshContextWindowValue(store, fetcher, p.routeId, p.modelId) }
					};
				}
				default: return rpcFailure("internal", `unknown endpoint "${endpoint}"`, {});
			}
		} catch (error) {
			return rpcFailure("internal", error instanceof Error ? error.message : String(error), {});
		}
	};
}
/**
* Read one model's context window straight from its llama.cpp listing and force-write it:
* resolve the route (a baseURL is required), fetch `/v1/models`, find the entry by id, read
* ctx-size/fit-ctx, floor to the thousand. Every failure throws a descriptive error — refresh
* is an explicit user act and must never skip quietly.
*/
async function refreshContextWindowValue(store, fetcher, routeId, modelId) {
	const route = resolveRoute(store, routeId);
	const baseURL = route.baseURL;
	if (typeof baseURL !== "string" || baseURL.length === 0) throw new Error(`route "${routeId}" has no baseURL`);
	const apiKey = apiKeyFor(route);
	const entry = (await fetchModels(fetcher, baseURL, apiKey === void 0 ? void 0 : { apiKey })).find((e) => e.id === modelId);
	if (entry === void 0) throw new Error(`model "${modelId}" is not in the ${routeId} listing`);
	const raw = contextWindowFromEntry(entry);
	if (raw === null) throw new Error(`model "${modelId}" has no ctx-size or fit-ctx in its preset`);
	const rounded = roundDown(raw);
	if (rounded === null) throw new Error(`model "${modelId}" has an unusable context size (${raw})`);
	await persistContextWindow(store, routeId, modelId, rounded);
	return rounded;
}
function apply(ctx) {
	ctx.inject(["settings"], (sctx) => {
		const store = makeLlmStore(sctx.settings);
		let running = false;
		ctx.on("settings/document-updated", (ns, revision) => {
			logger.debug(`settings/document-updated fired: ns=${ns} revision=${revision} isLlmNs=${ns === LLM_NS} running=${running}`);
			if (ns !== LLM_NS || running) return;
			running = true;
			hmrExecuting(ctx).then((executing) => {
				if (executing === void 0) return void 0;
				return executing.exit(() => autofill({
					store,
					fetcher: productionFetcher,
					apiKeyFor
				}));
			}).catch((error) => {
				logger.error("autofill round FAILED:", error);
				ctx.logger.error("model-settings: autofill round failed");
				ctx.logger.error(error);
			}).finally(() => {
				running = false;
			});
		});
		sctx.inject(["webServer"], (webCtx) => {
			const route = {
				kind: "prefix",
				path: CHANNEL,
				handler: (req, res) => handleChannelRequest(store, req, res)
			};
			webCtx.effect(() => webCtx.webServer.register(route), "model-settings: /model-settings channel");
		});
	});
}
const clientRequestSchema = z.object({
	type: z.const("client-request"),
	rpcId: z.string(),
	method: z.string(),
	payload: z.any()
});
const ENDPOINT_SEGMENT_PATTERN = /^[A-Za-z0-9_$.-]+$/;
/** The endpoint after the channel prefix; undefined for non-endpoint pathnames. */
function endpointFromPath(pathname) {
	if (!pathname.startsWith(`${CHANNEL}/`)) return void 0;
	const endpoint = pathname.slice(16);
	if (endpoint === "") return void 0;
	if (endpoint.split("/").some((segment) => segment === "" || segment === "." || segment === ".." || !ENDPOINT_SEGMENT_PATTERN.test(segment))) return void 0;
	return endpoint;
}
/** The request content-type's media type: first `;`-delimited part, trimmed, lowercased. */
function mediaType(contentType) {
	return (Array.isArray(contentType) ? contentType[0] : contentType)?.split(";")[0]?.trim().toLowerCase();
}
/** Collect the request body stream into a UTF-8 string. */
function readBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		req.on("data", (chunk) => chunks.push(chunk));
		req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
		req.on("error", reject);
	});
}
/** A plain-text response. */
function sendText(res, status, body) {
	res.writeHead(status, { "content-type": "text/plain" });
	res.end(body);
}
/** A JSON response. */
function sendJson(res, status, value) {
	res.writeHead(status, { "content-type": "application/json" });
	res.end(JSON.stringify(value));
}
/** The parsed body's rpcId when the body is an object carrying a string one. */
function rpcIdOf(body) {
	if (typeof body !== "object" || body === null || Array.isArray(body)) return void 0;
	const id = body.rpcId;
	return typeof id === "string" ? id : void 0;
}
/** One request into the channel: validate the envelope, then dispatch to the RPC handler. */
async function handleChannelRequest(store, req, res) {
	const endpoint = endpointFromPath(new URL(req.url ?? "/", "http://localhost").pathname);
	if (req.method !== "POST" || endpoint === void 0) {
		sendText(res, 404, "not found");
		return;
	}
	if (mediaType(req.headers["content-type"]) !== "application/json") {
		sendText(res, 415, "content type must be application/json");
		return;
	}
	let body;
	try {
		body = JSON.parse(await readBody(req));
	} catch {
		sendText(res, 400, "body is not JSON");
		return;
	}
	const parsed = await clientRequestSchema["~standard"].validate(body);
	if ("issues" in parsed) {
		sendJson(res, 200, {
			type: "server-response",
			rpcId: rpcIdOf(body) ?? "invalid-request",
			result: rpcFailure("gateway/bad-request", "invalid client-request message", { issues: parsed.issues })
		});
		return;
	}
	const message = parsed.value;
	if (message.method !== endpoint) {
		sendJson(res, 200, {
			type: "server-response",
			rpcId: message.rpcId,
			result: rpcFailure("gateway/bad-request", `method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(endpoint)}`, { issues: [] })
		});
		return;
	}
	try {
		const result = await makeRpcHandler(store)(endpoint, message.payload);
		sendJson(res, 200, {
			type: "server-response",
			rpcId: message.rpcId,
			result
		});
	} catch (error) {
		sendText(res, 500, `handler failure: ${String(error)}`);
	}
}
//#endregion
export { apply, makeRpcHandler, name };

//# sourceMappingURL=index.js.map