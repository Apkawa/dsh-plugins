import { homedir } from "node:os";
import { join } from "node:path";
import z from "@deepseek-ai/schemastery";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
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
//#region src/provider.ts
const logger$2 = new Log("web-search-ddgs");
const PROVIDER_ID = "ddgs";
/**
* A ddgs-backed `WebSearchProvider`. Searches are serialized through an
* internal queue: the tool fires up to four queries concurrently, and rapid
* bursts trip the active backend's rate limits (see research notes).
*/
var DdgsSearchProvider = class {
	options;
	id = PROVIDER_ID;
	queue = Promise.resolve();
	constructor(options) {
		this.options = options;
	}
	/** Cheap local check, no network: the venv exists, or uv can provision it. */
	available() {
		const venvReady = existsSync(join(this.options.venvDir, "bin", "python"));
		const uvOnPath = !venvReady && onPath("uv");
		logger$2.log("available:", venvReady || uvOnPath, venvReady ? "(venv ready)" : uvOnPath ? "(uv on PATH)" : "(no venv, no uv)");
		return venvReady || uvOnPath;
	}
	search(request, signal) {
		const params = {
			query: request.query,
			backend: this.options.backend,
			maxResults: request.maxResults ?? this.options.maxResults,
			signal
		};
		logger$2.log("search:", params.query, "backend:", params.backend, "maxResults:", params.maxResults);
		const task = this.queue.then(() => this.options.runner.search(params));
		this.queue = task.then(() => void 0, () => void 0);
		return task.then((result) => {
			logger$2.log("search ok:", result.items.length, "items");
			return {
				sources: toSources(result.items),
				truncated: false
			};
		});
	}
};
function toSources(items) {
	return items.map((item) => ({
		url: item.href,
		...item.title !== void 0 ? { title: item.title } : {},
		...item.body !== void 0 ? { snippet: item.body } : {}
	}));
}
/** Whether `bin` resolves to an executable on PATH (POSIX colon-separated). */
function onPath(bin) {
	return (process.env.PATH?.split(":") ?? []).some((dir) => existsSync(join(dir, bin)));
}
//#endregion
//#region src/runner.ts
const logger$1 = new Log("web-search-ddgs");
/** ddgs per-engine request timeout, seconds (the script's outer budget is timeoutMs). */
const DDGS_TIMEOUT_SEC = 10;
/** The ddgs-search.py shipped at the package root (one level above lib/ or src/). */
const DEFAULT_SCRIPT_PATH = fileURLToPath(new URL("../ddgs-search.py", import.meta.url));
function createRunner(options, spawner = runCommand) {
	let ready;
	const venvPython = () => join(options.venvDir, "bin", "python");
	function ensureVenv() {
		if (!ready) ready = setupVenv().catch((error) => {
			ready = void 0;
			throw error;
		});
		return ready;
	}
	async function setupVenv() {
		if (!existsSync(venvPython())) {
			logger$1.log("venv missing, provisioning:", options.venvDir);
			await uv("venv", [options.venvDir]);
			await uv("pip", [
				"install",
				"-p",
				options.venvDir,
				options.ddgsVersion
			]);
			return;
		}
		if (!existsSync(join(options.venvDir, "bin", "ddgs"))) {
			logger$1.log("ddgs missing, installing:", options.ddgsVersion);
			await uv("pip", [
				"install",
				"-p",
				options.venvDir,
				options.ddgsVersion
			]);
			return;
		}
		logger$1.log("venv ready:", options.venvDir);
	}
	async function uv(args0, rest) {
		logger$1.log("uv:", [args0, ...rest].join(" "));
		const outcome = await spawner("uv", [args0, ...rest], {});
		if (outcome.code !== 0) throw new Error(`uv ${args0} failed: ${outcome.stderr.trim() || outcome.stdout.trim() || `exit ${outcome.code}`}`);
	}
	return { async search(params) {
		await ensureVenv();
		let timedOut = false;
		const controller = new AbortController();
		const timer = setTimeout(() => {
			timedOut = true;
			controller.abort();
		}, options.timeoutMs);
		const onCallerAbort = () => controller.abort();
		params.signal?.addEventListener("abort", onCallerAbort);
		logger$1.log("spawn:", venvPython(), options.scriptPath, "timeout:", options.timeoutMs, "ms");
		const outcome = await spawner(venvPython(), [
			options.scriptPath,
			"--query",
			params.query,
			"--backend",
			params.backend,
			"--max-results",
			String(params.maxResults),
			"--timeout",
			String(DDGS_TIMEOUT_SEC)
		], { signal: controller.signal });
		clearTimeout(timer);
		params.signal?.removeEventListener("abort", onCallerAbort);
		if (timedOut) throw new Error(`ddgs search timed out after ${options.timeoutMs}ms`);
		if (params.signal?.aborted) throw new Error("ddgs search aborted");
		if (outcome.code !== 0) throw new Error(`ddgs exited with code ${outcome.code}: ${outcome.stderr.trim() || outcome.stdout.trim()}`);
		return { items: parseItems(outcome.stdout) };
	} };
}
function runCommand(cmd, args, options) {
	return new Promise((resolve, reject) => {
		const child = spawn(cmd, args, {
			signal: options.signal,
			stdio: [
				"ignore",
				"pipe",
				"pipe"
			]
		});
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => {
			stdout += chunk.toString();
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk.toString();
		});
		child.on("error", (error) => reject(error));
		child.on("close", (code) => resolve({
			code: code ?? 1,
			stdout,
			stderr
		}));
	});
}
function parseItems(stdout) {
	let raw;
	try {
		raw = JSON.parse(stdout);
	} catch {
		throw new Error(`ddgs returned malformed JSON: ${stdout.slice(0, 200)}`);
	}
	if (!Array.isArray(raw)) throw new Error("expected a JSON array of search items");
	return raw.map(normalizeItem);
}
function normalizeItem(entry) {
	if (typeof entry !== "object" || entry === null) throw new Error("expected an object search item");
	const record = entry;
	if (typeof record.href !== "string" || record.href.length === 0) throw new Error("expected a string href on the search item");
	const item = { href: record.href };
	if (typeof record.title === "string" && record.title !== "") item.title = record.title;
	if (typeof record.body === "string" && record.body !== "") item.body = record.body;
	return item;
}
//#endregion
//#region src/index.ts
const logger = new Log("web-search-ddgs");
const name = "web-search-ddgs";
/** This plugin needs the dsh web seam to register its search provider. */
const inject = ["web"];
const Config = z.object({
	/** ddgs search backend (default: duckduckgo). */
	backend: z.string(),
	/** Max sources per query (default: 8, matching dsh's web_search tool default). */
	maxResults: z.number().step(1).min(1),
	/** Per-search subprocess timeout, ms (default: 30000). */
	timeoutMs: z.number().min(1e3),
	/** Managed uv venv directory (default: ~/.cache/dsh-web-search-ddgs/venv). */
	venvDir: z.string(),
	/** ddgs version pin for the managed venv (default: ddgs = latest). */
	ddgsVersion: z.string()
});
/** Default managed-venv location (POSIX). */
const DEFAULT_VENV_DIR = join(homedir(), ".cache", "dsh-web-search-ddgs", "venv");
function apply(ctx, config) {
	const venvDir = config.venvDir ?? DEFAULT_VENV_DIR;
	logger.log("apply: backend:", config.backend ?? "duckduckgo", "maxResults:", config.maxResults ?? 8, "timeoutMs:", config.timeoutMs ?? 3e4, "venvDir:", venvDir, "ddgsVersion:", config.ddgsVersion ?? "ddgs");
	const runner = createRunner({
		venvDir,
		ddgsVersion: config.ddgsVersion ?? "ddgs",
		scriptPath: DEFAULT_SCRIPT_PATH,
		timeoutMs: config.timeoutMs ?? 3e4
	});
	ctx.web.registerSearchProvider(new DdgsSearchProvider({
		runner,
		venvDir,
		backend: config.backend ?? "duckduckgo",
		maxResults: config.maxResults ?? 8
	}));
	logger.log("registered search provider:", PROVIDER_ID);
}
//#endregion
export { Config, DEFAULT_VENV_DIR, apply, inject, name };

//# sourceMappingURL=index.js.map