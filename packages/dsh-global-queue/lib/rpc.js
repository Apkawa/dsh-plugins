import z from '@deepseek-ai/schemastery';
/** The logical RPC channel the client calls. */
const CHANNEL = '/global-queue';
/** Build an RPC error in the shape the dsh carrier validates. */
function rpcFailure(code, message, details) {
    return { ok: false, error: { code, message, details } };
}
/**
 * Mount the /global-queue prefix route; returns the route's unregister.
 * `onAdd` wakes the watcher after a successful `add` so a freshly queued item
 * starts even when no live agent would fire an `agent/status` event.
 */
export function mountChannel(store, webServer, onAdd) {
    const route = {
        kind: 'prefix',
        path: CHANNEL,
        handler: (req, res) => handleRequest(store, onAdd, req, res),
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
function endpointFromPath(pathname) {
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
/** Dispatch one endpoint to the store; validation failures and store throws become ok:false results. */
function dispatch(store, onAdd, endpoint, payload) {
    try {
        switch (endpoint) {
            case 'list':
                return { ok: true, value: { items: store.list() } };
            case 'add': {
                const p = payload;
                const text = p?.text;
                const workspacePath = p?.workspacePath;
                const targetSessionId = p?.targetSessionId;
                const agentPreset = p?.agentPreset;
                if (typeof text !== 'string' || text.trim() === '')
                    return rpcFailure('bad-request', 'add requires a non-empty text string', { issues: [] });
                if (typeof workspacePath !== 'string' || workspacePath === '')
                    return rpcFailure('bad-request', 'add requires a non-empty workspacePath string', { issues: [] });
                if (targetSessionId !== null && typeof targetSessionId !== 'string')
                    return rpcFailure('bad-request', 'add requires targetSessionId to be a string or null', { issues: [] });
                if (agentPreset !== undefined && typeof agentPreset !== 'string')
                    return rpcFailure('bad-request', 'add requires agentPreset to be a string', { issues: [] });
                const item = store.add({ text, workspacePath, targetSessionId, ...(agentPreset === undefined ? {} : { agentPreset }) });
                onAdd();
                return { ok: true, value: { item } };
            }
            case 'reorder': {
                const p = payload;
                const id = p?.id;
                const toIndex = p?.toIndex;
                if (typeof id !== 'string' || typeof toIndex !== 'number')
                    return rpcFailure('bad-request', 'reorder requires an id string and a toIndex number', { issues: [] });
                return { ok: true, value: { items: store.reorder(id, toIndex) } };
            }
            case 'editText': {
                const p = payload;
                const id = p?.id;
                const text = p?.text;
                if (typeof id !== 'string' || typeof text !== 'string')
                    return rpcFailure('bad-request', 'editText requires an id string and a text string', { issues: [] });
                return { ok: true, value: { item: store.editText(id, text) } };
            }
            case 'remove': {
                const id = payload?.id;
                if (typeof id !== 'string')
                    return rpcFailure('bad-request', 'remove requires an id string', { issues: [] });
                store.remove(id);
                return { ok: true, value: { ok: true } };
            }
            default:
                return rpcFailure('internal', `unknown endpoint "${endpoint}"`, {});
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // 'internal' is the dsh carrier's catch-all code; the thrown message stays human-readable.
        return rpcFailure('internal', message, {});
    }
}
/** One request into the channel: validate the envelope, then dispatch to the store. */
async function handleRequest(store, onAdd, req, res) {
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
    const result = dispatch(store, onAdd, endpoint, message.payload);
    sendJson(res, 200, { type: 'server-response', rpcId: message.rpcId, result });
}
//# sourceMappingURL=rpc.js.map