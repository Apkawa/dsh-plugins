/**
 * The /mcp-settings host RPC channel: one prefix route on the host web server
 * serving the MCP servers store's list/add/update/remove/toggle endpoints over
 * the dsh client-request wire shape. The pure handler factory is unit-tested on
 * its own (tests/unit/server/rpc.test.ts); the route plumbing mirrors the
 * proven ghl/model-settings channel shape.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import z from '@deepseek-ai/schemastery'
import { ServersStoreError, type ServerConfig, type ServerEdit, type ServersStore } from './servers-store.ts'

/** The logical RPC channel the browser halves call. */
const CHANNEL = '/mcp-settings'

/**
 * The handler's closed error-code union: the two store validation codes plus
 * the generic pair (route dispatch and unexpected failures). Both matrix
 * versions validate the carrier's `code` as a plain string, so this union is
 * plugin-local; `details` stays a required record in every result.
 */
export type McpSettingsErrorCode = 'INVALID_SERVER_NAME' | 'DUPLICATE_SERVER_NAME' | 'NOT_FOUND' | 'INTERNAL'

/** The one RPC result shape the client unwraps (the dsh carrier's contract). */
export type RpcResult = { ok: true; value: unknown } | { ok: false; error: { code: McpSettingsErrorCode; message: string; details: Record<string, unknown> } }

/** Build an RPC error in the shape the dsh carrier validates. */
function rpcFailure(code: McpSettingsErrorCode, message: string, details: Record<string, unknown>): RpcResult {
  return { ok: false, error: { code, message, details } }
}

/**
 * The pure endpoint dispatch: list/add/update/remove/toggle to the store, every
 * failure wrapped in the carrier. Mutations answer `null` (the client re-reads
 * the list); the store validates names and uniqueness and throws `ServersStoreError`.
 */
export function createMcpSettingsHandler(store: ServersStore): (endpoint: string, payload: unknown) => Promise<RpcResult> {
  return async (endpoint, payload) => {
    try {
      switch (endpoint) {
        case 'list':
          return { ok: true, value: await store.list() }
        case 'add':
          await store.add(payload as ServerConfig)
          return { ok: true, value: null }
        case 'update': {
          // The payload carries serverName plus the edit fields; the store keys
          // the edit by serverName and replaces the whole config.
          const p = payload as { serverName: string } & ServerEdit
          await store.edit(p.serverName, p)
          return { ok: true, value: null }
        }
        case 'remove':
          await store.remove((payload as { serverName: string }).serverName)
          return { ok: true, value: null }
        case 'toggle': {
          const p = payload as { serverName: string; enabled: boolean }
          await store.setEnabled(p.serverName, p.enabled)
          return { ok: true, value: null }
        }
        default:
          return rpcFailure('NOT_FOUND', `unknown endpoint "${endpoint}"`, {})
      }
    } catch (error) {
      if (error instanceof ServersStoreError) return rpcFailure(error.code, error.message, {})
      return rpcFailure('INTERNAL', error instanceof Error ? error.message : String(error), {})
    }
  }
}

/** One prefix route the host web server dispatches; the handler owns the full response lifecycle. */
export interface WebRoute {
  kind: 'prefix'
  path: string
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
}

/** The host web server's route registry, as this plugin consumes it. */
export interface WebServerRegistry {
  register(route: WebRoute): () => void
}

/** Mount the /mcp-settings prefix route; returns the route's unregister. */
export function mountChannel(store: ServersStore, webServer: WebServerRegistry): () => void {
  const handler = createMcpSettingsHandler(store)
  const route: WebRoute = {
    kind: 'prefix',
    path: CHANNEL,
    handler: (req, res) => handleRequest(handler, req, res),
  }
  return webServer.register(route)
}

/** The client-request envelope this channel accepts (the dsh carrier's wire shape). */
type ClientRequest = { type: 'client-request'; rpcId: string; method: string; payload: unknown }

const clientRequestSchema = z.object({
  type: z.const('client-request'),
  rpcId: z.string(),
  method: z.string(),
  payload: z.any(),
})

const ENDPOINT_SEGMENT_PATTERN = /^[A-Za-z0-9_$.-]+$/

/** The endpoint after the channel prefix; undefined for non-endpoint pathnames. */
function endpointFromPath(pathname: string): string | undefined {
  if (!pathname.startsWith(`${CHANNEL}/`)) return undefined
  const endpoint = pathname.slice(CHANNEL.length + 1)
  if (endpoint === '') return undefined
  const segments = endpoint.split('/')
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..' || !ENDPOINT_SEGMENT_PATTERN.test(segment))) return undefined
  return endpoint
}

/** The request content-type's media type: first `;`-delimited part, trimmed, lowercased. */
function mediaType(contentType: string | string[] | undefined): string | undefined {
  const value = Array.isArray(contentType) ? contentType[0] : contentType
  return value?.split(';')[0]?.trim().toLowerCase()
}

/** Collect the request body stream into a UTF-8 string. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** A plain-text response. */
function sendText(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { 'content-type': 'text/plain' })
  res.end(body)
}

/** A JSON response. */
function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(value))
}

/** The parsed body's rpcId when the body is an object carrying a string one. */
function rpcIdOf(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  const id = (body as { rpcId?: unknown }).rpcId
  return typeof id === 'string' ? id : undefined
}

/** One request into the channel: validate the envelope, then dispatch to the handler. */
async function handleRequest(handler: (endpoint: string, payload: unknown) => Promise<RpcResult>, req: IncomingMessage, res: ServerResponse): Promise<void> {
  // The dsh host derives the endpoint from the URL pathname, so parse it the same way.
  const endpoint = endpointFromPath(new URL(req.url ?? '/', 'http://localhost').pathname)
  if (req.method !== 'POST' || endpoint === undefined) { sendText(res, 404, 'not found'); return }
  if (mediaType(req.headers['content-type']) !== 'application/json') { sendText(res, 415, 'content type must be application/json'); return }
  let body: unknown
  try {
    body = JSON.parse(await readBody(req))
  } catch {
    sendText(res, 400, 'body is not JSON'); return
  }
  const parsed = await clientRequestSchema['~standard'].validate(body)
  if ('issues' in parsed) {
    sendJson(res, 200, { type: 'server-response', rpcId: rpcIdOf(body) ?? 'invalid-request', result: rpcFailure('INTERNAL', 'invalid client-request message', { issues: parsed.issues }) })
    return
  }
  // The standard schema result is untyped (`value: unknown`), so the wire shape
  // has to be re-asserted against the local ClientRequest.
  const message = parsed.value as ClientRequest
  if (message.method !== endpoint) {
    sendJson(res, 200, { type: 'server-response', rpcId: message.rpcId, result: rpcFailure('INTERNAL', `method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(endpoint)}`, { issues: [] }) })
    return
  }
  const result = await handler(endpoint, message.payload)
  sendJson(res, 200, { type: 'server-response', rpcId: message.rpcId, result })
}