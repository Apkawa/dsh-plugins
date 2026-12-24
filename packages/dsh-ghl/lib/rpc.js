import z from '@deepseek-ai/schemastery';
import { IssueNotFoundError, RateLimitError } from "./issues.js";
import { Log } from '@apkawa/utils';
const logger = new Log('ghl');
/** The logical RPC channel the client calls. */
const CHANNEL = '/ghl';
/** Build an RPC error in the shape the dsh carrier validates. */
function rpcFailure(code, message, details) {
    logger.error(`rpc failure ${code}: ${message}`);
    return { ok: false, error: { code, message, details } };
}
/** A detection failure as an RPC result, passed through verbatim. */
function detectionFailure(result) {
    return rpcFailure(result.code, result.message, {});
}
/**
 * Mount the /ghl prefix route; returns the route's unregister.
 */
export function mountChannel(deps, webServer) {
    const route = {
        kind: 'prefix',
        path: CHANNEL,
        handler: (req, res) => handleRequest(deps, req, res),
    };
    return webServer.register(route);
}
const clientRequestSchema = z.object({
    type: z.const('client-request'),
    rpcId: z.string(),
    method: z.string(),
    payload: z.any(),
});
const ENDPOINT_SEGMENT_PATTERN = /^[A-Za-z0-9_$.-]+$/;
/** The endpoint after the channel prefix; undefined for non-endpoint pathnames. */
export function endpointFromPath(pathname) {
    if (!pathname.startsWith(`${CHANNEL}/`))
        return undefined;
    const endpoint = pathname.slice(CHANNEL.length + 1);
    if (endpoint === '')
        return undefined;
    const segments = endpoint.split('/');
    if (segments.some(segment => segment === '' || segment === '.' || segment === '..' || !ENDPOINT_SEGMENT_PATTERN.test(segment)))
        return undefined;
    return endpoint;
}
/** The request content-type's media type: first `;`-delimited part, trimmed, lowercased. */
function mediaType(contentType) {
    const value = Array.isArray(contentType) ? contentType[0] : contentType;
    return value?.split(';')[0]?.trim().toLowerCase();
}
/** Collect the request body stream into a UTF-8 string. */
function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}
/** A plain-text response. */
function sendText(res, status, body) {
    res.writeHead(status, { 'content-type': 'text/plain' });
    res.end(body);
}
/** A JSON response. */
function sendJson(res, status, value) {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(value));
}
/** The parsed body's rpcId when the body is an object carrying a string one. */
function rpcIdOf(body) {
    if (typeof body !== 'object' || body === null || Array.isArray(body))
        return undefined;
    const id = body.rpcId;
    return typeof id === 'string' ? id : undefined;
}
/** The `listIssues` payload validated into params; null when a field is mis-typed. A null payload carries no params. */
function listParams(payload) {
    if (payload === null)
        return {};
    if (typeof payload !== 'object' || Array.isArray(payload))
        return null;
    const p = payload;
    if (p.state !== undefined && p.state !== 'open' && p.state !== 'closed' && p.state !== 'all')
        return null;
    if (p.perPage !== undefined && typeof p.perPage !== 'number')
        return null;
    if (p.page !== undefined && typeof p.page !== 'number')
        return null;
    const params = {};
    if (p.state !== undefined)
        params.state = p.state;
    if (p.perPage !== undefined)
        params.perPage = p.perPage;
    if (p.page !== undefined)
        params.page = p.page;
    return params;
}
/** One request into the channel: validate the envelope, then dispatch to the deps. */
export async function handleRequest(deps, req, res) {
    // The dsh host derives the endpoint from the URL pathname, so parse it the same way.
    const endpoint = endpointFromPath(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (req.method !== 'POST' || endpoint === undefined) {
        sendText(res, 404, 'not found');
        return;
    }
    if (mediaType(req.headers['content-type']) !== 'application/json') {
        sendText(res, 415, 'content type must be application/json');
        return;
    }
    let body;
    try {
        body = JSON.parse(await readBody(req));
    }
    catch {
        sendText(res, 400, 'body is not JSON');
        return;
    }
    const parsed = await clientRequestSchema['~standard'].validate(body);
    if ('issues' in parsed) {
        sendJson(res, 200, { type: 'server-response', rpcId: rpcIdOf(body) ?? 'invalid-request', result: rpcFailure('gateway/bad-request', 'invalid client-request message', { issues: parsed.issues }) });
        return;
    }
    // The standard schema result is untyped (`value: unknown`), so the wire shape
    // has to be re-asserted against the local ClientRequest.
    const message = parsed.value;
    if (message.method !== endpoint) {
        sendJson(res, 200, { type: 'server-response', rpcId: message.rpcId, result: rpcFailure('gateway/bad-request', `method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(endpoint)}`, { issues: [] }) });
        return;
    }
    const result = await dispatch(deps, endpoint, message.payload);
    sendJson(res, 200, { type: 'server-response', rpcId: message.rpcId, result });
}
/** Dispatch one endpoint to the deps; validation failures and provider throws become ok:false results. */
async function dispatch(deps, endpoint, payload) {
    try {
        switch (endpoint) {
            case 'detectRepo': {
                const result = await deps.getRepo(payload);
                if (!result.ok)
                    return detectionFailure(result);
                return { ok: true, value: { repo: result.repo } };
            }
            case 'listIssues': {
                const result = await deps.getRepo(payload);
                if (!result.ok)
                    return detectionFailure(result);
                const params = listParams(payload);
                if (params === null)
                    return rpcFailure('bad-request', 'listIssues accepts only state ("open"|"closed"|"all"), perPage, and page numbers', { issues: [] });
                // A strictly-true `force` bypasses the cache for this list read.
                if (payload?.force === true)
                    deps.issue.clear(result.repo);
                const issues = await deps.issue.listIssues(result.repo, params);
                return { ok: true, value: { issues: issues.value } };
            }
            case 'getIssue': {
                const result = await deps.getRepo(payload);
                if (!result.ok)
                    return detectionFailure(result);
                const number = payload?.number;
                if (typeof number !== 'number')
                    return rpcFailure('bad-request', 'getIssue requires a number', { issues: [] });
                const issue = await deps.issue.getIssue(result.repo, number);
                return { ok: true, value: { issue: issue.value } };
            }
            default:
                return rpcFailure('internal', `unknown endpoint "${endpoint}"`, {});
        }
    }
    catch (error) {
        if (error instanceof IssueNotFoundError)
            return rpcFailure('not-found', error.message, {});
        if (error instanceof RateLimitError)
            return rpcFailure('rate-limit', error.message, {});
        const message = error instanceof Error ? error.message : String(error);
        // 'internal' is the dsh carrier's catch-all code; the thrown message stays human-readable.
        return rpcFailure('internal', message, {});
    }
}
/** The pure, unit-testable endpoint dispatch. */
export function makeRpcHandler(deps) {
    return (endpoint, payload) => dispatch(deps, endpoint, payload);
}
//# sourceMappingURL=rpc.js.map