import z from "@deepseek-ai/schemastery";
import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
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
//#region src/issues.ts
/**
* Issue provider seam (host half). `BaseIssue` is the provider-agnostic
* contract for read-only issue access; `GitHubIssue` is the GitHub
* implementation over the public REST API (no token) and an injected
* `Fetcher` boundary.
*/
const logger$3 = new Log("ghl");
/** The requested resource does not exist (GitHub 404). */
var IssueNotFoundError = class extends Error {
	constructor(repo, number) {
		const target = number === void 0 ? `${repo.owner}/${repo.repo}` : `issue ${number} in ${repo.owner}/${repo.repo}`;
		super(`not found: ${target}`);
		this.name = "IssueNotFoundError";
	}
};
/** GitHub's rate limit is exhausted (HTTP 403/429). */
var RateLimitError = class extends Error {
	constructor(status) {
		super(`GitHub rate limit exceeded (HTTP ${status})`);
		this.name = "RateLimitError";
	}
};
/** The read-only GitHub issue provider over the public REST API (no token). */
var GitHubIssue = class {
	fetcher;
	constructor(fetcher) {
		this.fetcher = fetcher;
	}
	listIssues(repo, params, opts) {
		return this.request(repo, issuesUrl(repo, params), void 0, opts, (raw) => raw.map(toIssue));
	}
	getIssue(repo, number, opts) {
		return this.request(repo, issueUrl(repo, number), number, opts, (raw) => toIssue(raw));
	}
	/**
	* Perform one GET against the public API, mapping failure statuses to
	* distinct errors. A sent `opts.etag` rides an `If-None-Match` header; a
	* 304 answer (no body) returns a null value with the etag sent.
	*/
	async request(repo, url, number, opts, map) {
		logger$3.debug("request: GET", url);
		const etag = opts?.etag;
		const init = etag === void 0 ? void 0 : { headers: { "if-none-match": etag } };
		const response = await this.fetcher(url, init);
		if (response.status === 403 || response.status === 429) {
			logger$3.error("rate limit", `GET ${url} → HTTP ${response.status}`);
			throw new RateLimitError(response.status);
		}
		if (response.status === 404) {
			logger$3.error("not found", `GET ${url} → HTTP 404`);
			throw new IssueNotFoundError(repo, number);
		}
		if (response.status === 304) {
			const notModified = {
				value: null,
				status: 304
			};
			if (etag !== void 0) notModified.etag = etag;
			return notModified;
		}
		if (!response.ok) {
			logger$3.error("GitHub API failure", `GET ${url} → HTTP ${response.status}`);
			throw new Error(`GitHub API HTTP ${response.status} for ${url}`);
		}
		const fresh = {
			value: map(await response.json()),
			status: response.status
		};
		const responseEtag = response.headers.get("etag");
		if (responseEtag !== null) fresh.etag = responseEtag;
		return fresh;
	}
};
/** The full public-API URL for one page of issues, with the optional query params serialized. */
function issuesUrl(repo, params) {
	const search = new URLSearchParams();
	if (params?.state !== void 0) search.set("state", params.state);
	if (params?.perPage !== void 0) search.set("per_page", String(params.perPage));
	if (params?.page !== void 0) search.set("page", String(params.page));
	const query = search.toString();
	const url = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues`;
	return query === "" ? url : `${url}?${query}`;
}
/** The full public-API URL for a single issue. */
function issueUrl(repo, number) {
	return `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues/${number}`;
}
/** Map one GitHub issue object to the provider-agnostic `Issue` shape. */
function toIssue(raw) {
	const issue = raw;
	const labels = Array.isArray(issue.labels) ? issue.labels : [];
	return {
		number: issue.number,
		title: issue.title,
		state: issue.state,
		body: typeof issue.body === "string" ? issue.body : "",
		htmlUrl: issue.html_url,
		labels: labels.map((label) => label.name)
	};
}
//#endregion
//#region src/cache.ts
const logger$2 = new Log("ghl");
const DEFAULT_TTL_MS = 6e4;
const NEGATIVE_TTL_MS = 6e4;
const WINDOW_MS = 36e5;
const DEFAULT_BUDGET = 60;
/** A TTL + ETag + budget-aware cache in front of a `BaseIssue` provider. */
function createIssueCache(provider, options = {}) {
	const now = options.now ?? Date.now;
	const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
	const budgetPerHour = options.budgetPerHour ?? DEFAULT_BUDGET;
	const cache = /* @__PURE__ */ new Map();
	const calls = [];
	return {
		async listIssues(repo, params) {
			const url = issuesUrl(repo, params);
			const key = listKey(repo, params);
			const state = lookup(key);
			if (state.entry !== null) {
				logger$2.debug(`GET ${state.entry.status} ${url} [cached]`);
				return settle(state.entry);
			}
			return miss(key, url, state.stale, () => provider.listIssues(repo, params, etagOpts(state.stale)));
		},
		async getIssue(repo, number) {
			const url = issueUrl(repo, number);
			const key = getKey(repo, number);
			const state = lookup(key);
			if (state.entry !== null) {
				logger$2.debug(`GET ${state.entry.status} ${url} [cached]`);
				return settle(state.entry);
			}
			return miss(key, url, state.stale, () => provider.getIssue(repo, number, etagOpts(state.stale)));
		},
		clear(repo) {
			const prefix = `${repo.owner}/${repo.repo}`;
			[...cache.keys()].filter((key) => {
				const body = key.slice(key.indexOf(":") + 1);
				return body === prefix || body.startsWith(`${prefix}:`);
			}).forEach((key) => cache.delete(key));
		}
	};
	/** The key's fresh entry (hit) and stale entry (expired, dropped from the map). */
	function lookup(key) {
		const found = cache.get(key);
		if (found === void 0) return {
			entry: null,
			stale: null
		};
		if (now() < found.expires) return {
			entry: found,
			stale: null
		};
		cache.delete(key);
		return {
			entry: null,
			stale: found
		};
	}
	/** Resolve (or reject) a cached entry as an `IssueResult`. */
	function settle(entry) {
		if (entry.notFound) return Promise.reject(entry.notFound);
		const result = {
			value: entry.value,
			status: entry.status
		};
		if (entry.etag !== void 0) result.etag = entry.etag;
		return Promise.resolve(result);
	}
	/** The revalidation opts for a stale entry; undefined carries no etag. */
	function etagOpts(stale) {
		return stale?.etag === void 0 ? void 0 : { etag: stale.etag };
	}
	/**
	* A cache miss: charge the budget (failing fast when exhausted), call the
	* provider, and store the outcome. A 304 revalidation keeps the stale
	* value and refreshes its expiry; `IssueNotFoundError` is cached (briefly);
	* `RateLimitError` and other errors are never cached.
	*/
	function miss(key, url, stale, fetch) {
		const t = now();
		guard(t);
		return fetch().then((outcome) => {
			if (outcome.status === 304) {
				const etag = outcome.etag ?? stale?.etag;
				const value = stale?.value ?? null;
				store(key, t + ttlMs, outcome.status, etag, null, value);
				const result = {
					value,
					status: outcome.status
				};
				if (etag !== void 0) result.etag = etag;
				logger$2.debug(`GET ${outcome.status} ${url} [cache-miss]`);
				return result;
			}
			store(key, t + ttlMs, outcome.status, outcome.etag, null, outcome.value);
			logger$2.debug(`GET ${outcome.status} ${url} [cache-miss]`);
			return outcome;
		}, (error) => {
			if (error instanceof IssueNotFoundError) store(key, t + NEGATIVE_TTL_MS, 404, void 0, error, null);
			throw error;
		});
	}
	/** Record one upstream call, throwing when the sliding-hour window is full. */
	function guard(t) {
		const cutoff = t - WINDOW_MS;
		while (calls.length > 0 && (calls[0] ?? Infinity) < cutoff) calls.shift();
		if (calls.length >= budgetPerHour) {
			logger$2.warn("rate budget exhausted", `${calls.length}/${budgetPerHour} calls in the sliding hour`);
			throw new RateLimitError(429);
		}
		calls.push(t);
	}
	/** Store one entry. */
	function store(key, expires, status, etag, notFound, value) {
		const entry = {
			expires,
			status,
			notFound,
			value
		};
		if (etag !== void 0) entry.etag = etag;
		cache.set(key, entry);
	}
	/** Cache key for a single issue: repo + number. */
	function getKey(repo, number) {
		return `get:${repo.owner}/${repo.repo}:${number}`;
	}
	/** Cache key for a listing: repo + serialized query params. */
	function listKey(repo, params) {
		const query = new URLSearchParams();
		if (params?.state !== void 0) query.set("state", params.state);
		if (params?.perPage !== void 0) query.set("per_page", String(params.perPage));
		if (params?.page !== void 0) query.set("page", String(params.page));
		const suffix = query.toString();
		return `list:${repo.owner}/${repo.repo}${suffix === "" ? "" : `:${suffix}`}`;
	}
}
//#endregion
//#region src/repo.ts
/**
* Repo detection (host half). Derives a `RepoRef` from a git remote URL so the
* plugin knows which GitHub repository to query. `resolveWorkspacePath`
* resolves which workspace's git remote to read; `detectRepo` composes the
* injected remote-URL boundary with that resolution; `gitRemoteUrl` is the
* production boundary that shells out to `git remote get-url origin`.
*/
const logger$1 = new Log("ghl");
/**
* The origin remote URL of the working tree rooted at `cwd` (the process CWD
* when omitted): the only place git is invoked. A given `cwd` must carry its
* own git root (`.git` directory or file) — git's parent search must not leak
* an enclosing repository's remote — and a failing command (no git, no origin
* remote) also resolves null, so detection degrades to "no repo" instead of
* throwing.
*/
async function gitRemoteUrl(cwd) {
	if (cwd !== void 0) {
		if (!await stat(path.join(cwd, ".git")).then(() => true, () => false)) {
			logger$1.debug("gitRemoteUrl: no git root", cwd);
			return null;
		}
	}
	return new Promise((resolve) => {
		execFile("git", [
			"remote",
			"get-url",
			"origin"
		], { cwd }, (error, stdout) => {
			const remote = stdout.trim();
			logger$1.debug("gitRemoteUrl", {
				cwd: cwd ?? "(process CWD)",
				remote: error !== null || remote === "" ? null : remote
			});
			resolve(remote === "" ? null : remote);
		});
	});
}
/** Parse a GitHub remote URL into `{owner, repo}`; null for non-GitHub/malformed. */
function parseGithubRemote(url) {
	const scp = parseScp(url);
	if (scp) return scp;
	return parseUrl(url);
}
/**
* Resolve the workspace whose git remote to read: a non-empty payload path
* wins, else exactly one registered workspace wins; zero → no-workspace, more
* than one → ambiguous-workspace (the message lists the paths).
*/
function resolveWorkspacePath(payloadPath, workspaces) {
	if (payloadPath !== void 0 && payloadPath !== "") {
		logger$1.debug("resolveWorkspacePath: payload path wins", payloadPath);
		return {
			ok: true,
			path: payloadPath
		};
	}
	if (workspaces.length === 0) {
		logger$1.debug("resolveWorkspacePath: no-workspace");
		return {
			ok: false,
			code: "no-workspace",
			message: "no workspace is registered"
		};
	}
	const single = workspaces[0]?.path;
	if (workspaces.length === 1 && single !== void 0) {
		logger$1.debug("resolveWorkspacePath: single workspace wins", single);
		return {
			ok: true,
			path: single
		};
	}
	logger$1.debug("resolveWorkspacePath: ambiguous-workspace", workspaces.map((w) => w.path).join(", "));
	return {
		ok: false,
		code: "ambiguous-workspace",
		message: `multiple workspaces: ${workspaces.map((w) => w.path).join(", ")}`
	};
}
/**
* Derive the repo from the injected remote-URL boundary at the resolved
* workspace: resolution failures pass through, a null URL is no-remote, a
* non-GitHub URL is not-github.
*/
async function detectRepo(getRemoteUrl, resolution) {
	if (!resolution.ok) {
		logger$1.debug(`detectRepo: ${resolution.code}`, resolution.message);
		return resolution;
	}
	const url = await getRemoteUrl(resolution.path);
	if (url === null) {
		logger$1.debug("detectRepo: no-remote", resolution.path);
		return {
			ok: false,
			code: "no-remote",
			message: `no git origin remote at ${resolution.path}`
		};
	}
	const repo = parseGithubRemote(url);
	if (repo === null) {
		logger$1.debug("detectRepo: not-github", url);
		return {
			ok: false,
			code: "not-github",
			message: `not a GitHub remote: ${url}`
		};
	}
	logger$1.debug("detectRepo", `${repo.owner}/${repo.repo}`);
	return {
		ok: true,
		repo
	};
}
/** SCP-like form: `git@github.com:owner/repo(.git)`. */
function parseScp(url) {
	const match = /^git@github\.com:([^/]+)\/([^/]+)/.exec(url);
	if (!match) return null;
	const owner = match[1];
	const repo = match[2];
	if (owner === void 0 || repo === void 0) return null;
	return {
		owner,
		repo: stripGit(repo)
	};
}
/** URL form: `https://github.com/owner/repo(.git)` (and `ssh://git@github.com/...`). */
function parseUrl(url) {
	let parsed;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	if (parsed.hostname !== "github.com") return null;
	const parts = parsed.pathname.split("/").filter((part) => part !== "");
	const owner = parts[0];
	const repo = parts[1];
	if (owner === void 0 || repo === void 0) return null;
	return {
		owner,
		repo: stripGit(repo)
	};
}
/** Strip a trailing `.git` suffix. */
function stripGit(repo) {
	return repo.endsWith(".git") ? repo.slice(0, -4) : repo;
}
//#endregion
//#region src/rpc.ts
const logger = new Log("ghl");
/** The logical RPC channel the client calls. */
const CHANNEL = "/ghl";
/** Build an RPC error in the shape the dsh carrier validates. */
function rpcFailure(code, message, details) {
	logger.error(`rpc failure ${code}: ${message}`);
	return {
		ok: false,
		error: {
			code,
			message,
			details
		}
	};
}
/** A detection failure as an RPC result, passed through verbatim. */
function detectionFailure(result) {
	return rpcFailure(result.code, result.message, {});
}
/**
* Mount the /ghl prefix route; returns the route's unregister.
*/
function mountChannel(deps, webServer) {
	const route = {
		kind: "prefix",
		path: CHANNEL,
		handler: (req, res) => handleRequest(deps, req, res)
	};
	return webServer.register(route);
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
	const endpoint = pathname.slice(5);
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
/** The `listIssues` payload validated into params; null when a field is mis-typed. A null payload carries no params. */
function listParams(payload) {
	if (payload === null) return {};
	if (typeof payload !== "object" || Array.isArray(payload)) return null;
	const p = payload;
	if (p.state !== void 0 && p.state !== "open" && p.state !== "closed" && p.state !== "all") return null;
	if (p.perPage !== void 0 && typeof p.perPage !== "number") return null;
	if (p.page !== void 0 && typeof p.page !== "number") return null;
	const params = {};
	if (p.state !== void 0) params.state = p.state;
	if (p.perPage !== void 0) params.perPage = p.perPage;
	if (p.page !== void 0) params.page = p.page;
	return params;
}
/** One request into the channel: validate the envelope, then dispatch to the deps. */
async function handleRequest(deps, req, res) {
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
	const result = await dispatch(deps, endpoint, message.payload);
	sendJson(res, 200, {
		type: "server-response",
		rpcId: message.rpcId,
		result
	});
}
/** Dispatch one endpoint to the deps; validation failures and provider throws become ok:false results. */
async function dispatch(deps, endpoint, payload) {
	try {
		switch (endpoint) {
			case "detectRepo": {
				const result = await deps.getRepo(payload);
				if (!result.ok) return detectionFailure(result);
				return {
					ok: true,
					value: { repo: result.repo }
				};
			}
			case "listIssues": {
				const result = await deps.getRepo(payload);
				if (!result.ok) return detectionFailure(result);
				const params = listParams(payload);
				if (params === null) return rpcFailure("bad-request", "listIssues accepts only state (\"open\"|\"closed\"|\"all\"), perPage, and page numbers", { issues: [] });
				if (payload?.force === true) deps.issue.clear(result.repo);
				return {
					ok: true,
					value: { issues: (await deps.issue.listIssues(result.repo, params)).value }
				};
			}
			case "getIssue": {
				const result = await deps.getRepo(payload);
				if (!result.ok) return detectionFailure(result);
				const number = payload?.number;
				if (typeof number !== "number") return rpcFailure("bad-request", "getIssue requires a number", { issues: [] });
				return {
					ok: true,
					value: { issue: (await deps.issue.getIssue(result.repo, number)).value }
				};
			}
			default: return rpcFailure("internal", `unknown endpoint "${endpoint}"`, {});
		}
	} catch (error) {
		if (error instanceof IssueNotFoundError) return rpcFailure("not-found", error.message, {});
		if (error instanceof RateLimitError) return rpcFailure("rate-limit", error.message, {});
		return rpcFailure("internal", error instanceof Error ? error.message : String(error), {});
	}
}
//#endregion
//#region src/index.ts
const name = "ghl";
/** The host services this plugin's apply reads; declared so `ctx.<name>` resolves in `apply`. */
const inject = ["workspaceRegistry"];
const Config = z.object({});
function apply(ctx) {
	const cached = createIssueCache(new GitHubIssue(globalThis.fetch), { now: Date.now });
	const getRepo = (payload) => {
		const workspacePath = payload?.workspacePath;
		return detectRepo(gitRemoteUrl, resolveWorkspacePath(typeof workspacePath === "string" ? workspacePath : void 0, ctx.workspaceRegistry.list()));
	};
	ctx.inject(["webServer"], (webCtx) => {
		webCtx.effect(() => mountChannel({
			issue: cached,
			getRepo
		}, webCtx.webServer), "ghl: /ghl channel");
	});
}
//#endregion
export { Config, apply, inject, name };

//# sourceMappingURL=index.js.map