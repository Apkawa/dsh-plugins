/**
 * Pure form logic for the MCP settings section (browser half): the transport →
 * visible field mapping, the args textarea parse/serialize, the store's name
 * rule, and the RPC carrier unwrap. No React and no dsh imports — unit-tested
 * on its own (tests/unit/client/form.test.ts). The config shapes and the
 * carrier shapes are spelled here rather than imported: a client package must
 * not depend on the Host half (client bundle purity), mirroring how the
 * model-settings client spells its channel and row shapes.
 */

/** The transports the host store accepts, in select order. */
export const TRANSPORTS = ['stdio', 'streamable-http'] as const
export type McpTransport = (typeof TRANSPORTS)[number]

export type StdioServerConfig = { serverName: string; transport: 'stdio'; command: string; args: string[] }
export type HttpServerConfig = { serverName: string; transport: 'streamable-http'; url: string }
export type ServerConfig = StdioServerConfig | HttpServerConfig
/** The update payload's config part (the name keys the edit, it is never renamed). */
export type StdioServerEdit = Omit<StdioServerConfig, 'serverName'>
export type HttpServerEdit = Omit<HttpServerConfig, 'serverName'>
export type ServerEdit = StdioServerEdit | HttpServerEdit
/** One row the store lists: a config plus its enabled flag. */
export type StoredServer = ServerConfig & { enabled: boolean }

/** Which transport-specific fields the form shows for a transport. */
export type TransportFields = { command: boolean; args: boolean; url: boolean }

export function fieldsFor(transport: McpTransport): TransportFields {
  if (transport === 'stdio') return { command: true, args: true, url: false }
  return { command: false, args: false, url: true }
}

/** One arg per line; blank and whitespace-only lines are dropped, each line trimmed. */
export function parseArgs(text: string): string[] {
  return text.split('\n').map(line => line.trim()).filter(line => line !== '')
}

/** One arg per line (round-trips parseArgs for clean args). */
export function serializeArgs(args: readonly string[]): string {
  return args.join('\n')
}

/** The host store's name rule; the form validates with it before any RPC. */
export const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

export function isValidServerName(serverName: string): boolean {
  return SERVER_NAME_PATTERN.test(serverName)
}

/** The carrier's error-code union (mirrors the Host rpc.ts union). */
export type McpErrorCode = 'INVALID_SERVER_NAME' | 'DUPLICATE_SERVER_NAME' | 'NOT_FOUND' | 'INTERNAL'

/** The carrier's one result shape (mirrors the Host rpc.ts RpcResult). */
export type RpcResult = { ok: true; value: unknown } | { ok: false; error: { code: McpErrorCode; message: string; details: Record<string, unknown> } }

/** The typed carrier failure the unwrap throws: code plus message, for inline display. */
export class McpSettingsError extends Error {
  readonly code: McpErrorCode

  constructor(message: string, code: McpErrorCode) {
    super(message)
    this.name = 'McpSettingsError'
    this.code = code
  }
}

/**
 * Unwrap the carrier: the value on ok, a typed code+message error on failure.
 * The parameter is the carrier-neutral result shape (`code: string` on the
 * wire); the Host validates codes against the closed union above, so the cast
 * back to `McpErrorCode` is safe by both sides' agreement.
 */
export function unwrap(result: { ok: true; value: unknown } | { ok: false; error: { code: string; message: string } }): unknown {
  if (result.ok) return result.value
  throw new McpSettingsError(result.error.message, result.error.code as McpErrorCode)
}