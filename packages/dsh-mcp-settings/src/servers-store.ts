/**
 * MCP server settings store with two interchangeable paths: the configEditor
 * `rowOps` path (when the host provides it) and a fallback that reads and
 * rewrites the plugin patch file through an injectable atomic write seam.
 * The fallback ships a small targeted YAML dialect parser/serializer for the
 * row list (plain rows and the `insert:` items the host nests on 0.3.x) — no
 * YAML library (frozen deps; yaml/js-yaml are transitive-only). Server names
 * are validated and unique; a patch that would become empty is written as `[]`
 * because boot fails on empty/comment-only patch files.
 */

import { readFile } from 'node:fs/promises'
import { writeFileAtomic } from './atomic-write.ts'

export type ServersStoreErrorCode = 'INVALID_SERVER_NAME' | 'DUPLICATE_SERVER_NAME'

export class ServersStoreError extends Error {
  readonly code: ServersStoreErrorCode

  constructor(message: string, code: ServersStoreErrorCode) {
    super(message)
    this.name = 'ServersStoreError'
    this.code = code
  }
}

export type StdioServerConfig = { serverName: string; transport: 'stdio'; command: string; args: string[] }
export type HttpServerConfig = { serverName: string; transport: 'streamable-http'; url: string }
export type ServerConfig = StdioServerConfig | HttpServerConfig
export type StdioServerEdit = Omit<StdioServerConfig, 'serverName'>
export type HttpServerEdit = Omit<HttpServerConfig, 'serverName'>
export type ServerEdit = StdioServerEdit | HttpServerEdit
export type StoredServer = ServerConfig & { enabled: boolean }

/** One configEditor row as the store sees it (`inserted` and other extras are ignored). */
type ConfigRow = { id: string; name: string; config: Record<string, unknown>; disabled?: boolean }
/** A parsed patch row: `config` is optional (unrelated rows may carry none); `inserted` marks rows the host nests under an `insert:` item. */
type PatchRow = { id: string; name: string; config?: Record<string, unknown> | undefined; disabled?: boolean | undefined; inserted?: boolean | undefined }
type RowChange = { config?: Record<string, unknown>; disabled?: boolean }

export type RowOps = {
  configuration(): Promise<ConfigRow[]>
  insert(row: { id: string; name: string; config: Record<string, unknown> }): Promise<void>
  editRow(id: string, change: RowChange): Promise<void>
  remove(id: string): Promise<void>
}

export type AtomicWrite = (filename: string, content: string) => Promise<void>

export type ServersStoreOptions = {
  patchPath: string
  rowOps?: RowOps
  atomic?: AtomicWrite
}

export interface ServersStore {
  list(): Promise<StoredServer[]>
  add(server: ServerConfig): Promise<void>
  edit(serverName: string, config: ServerEdit): Promise<void>
  setEnabled(serverName: string, enabled: boolean): Promise<void>
  remove(serverName: string): Promise<void>
}

const MANAGER_MODULE = '@deepseek-ai/dsh-mcp-manager/server'
const CLIENT_MODULE = '@deepseek-ai/dsh-mcp-client'
const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

export function createServersStore(options: ServersStoreOptions): ServersStore {
  async function currentRows(): Promise<PatchRow[]> {
    if (!options.rowOps) return readPatchRows()
    // The disabled flip is a patch-file write the host watcher reconciles into
    // the configuration rows with a lag; overlay the file's flags so the list
    // reflects the store's own writes immediately — the file is authoritative
    // for `disabled` (no other path writes it), and a configuration row the
    // file does not carry keeps its own flag.
    const rows = await options.rowOps.configuration()
    const fileRows = await readPatchRows()
    return rows.map(row => {
      const fileRow = fileRows.find(candidate => candidate.id === row.id)
      return fileRow === undefined ? row : { ...row, disabled: fileRow.disabled }
    })
  }

  async function requireUnique(serverName: string): Promise<void> {
    if (serverRows(await currentRows()).some(server => server.serverName === serverName)) {
      throw new ServersStoreError(`duplicate server name: ${serverName}`, 'DUPLICATE_SERVER_NAME')
    }
  }

  async function readPatchRows(): Promise<PatchRow[]> {
    try {
      return parsePatch(await readFile(options.patchPath, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  async function writePatch(rows: PatchRow[]): Promise<void> {
    const write = options.atomic ?? ((filename: string, content: string) => writeFileAtomic(filename, content, { mode: 0o600 }))
    // Boot fails on an empty or comment-only patch file, so an emptied list is written as `[]`.
    await write(options.patchPath, rows.length === 0 ? '[]\n' : serializeRows(rows))
  }

  function requireRow(rows: PatchRow[], serverName: string): PatchRow {
    const row = rows.find(candidate => candidate.id === rowId(serverName))
    if (row === undefined) throw new Error(`servers-store: unknown server "${serverName}"`)
    return row
  }

  return {
    async list() {
      return serverRows(await currentRows())
    },
    async add(server) {
      requireName(server.serverName)
      await requireUnique(server.serverName)
      const id = rowId(server.serverName)
      if (options.rowOps) {
        await options.rowOps.insert({ id, name: MANAGER_MODULE, config: server })
        return
      }
      await writePatch([...await readPatchRows(), { id, name: CLIENT_MODULE, config: server }])
    },
    async edit(serverName, config) {
      requireName(serverName)
      const next = { serverName, ...config }
      if (options.rowOps) {
        await options.rowOps.editRow(rowId(serverName), { config: next })
        return
      }
      const rows = await readPatchRows()
      const row = requireRow(rows, serverName)
      row.config = next
      await writePatch(rows)
    },
    async setEnabled(serverName, enabled) {
      requireName(serverName)
      if (options.rowOps) {
        await options.rowOps.editRow(rowId(serverName), { disabled: !enabled })
        return
      }
      const rows = await readPatchRows()
      const row = requireRow(rows, serverName)
      if (enabled) delete row.disabled
      else row.disabled = true
      await writePatch(rows)
    },
    async remove(serverName) {
      requireName(serverName)
      if (options.rowOps) {
        await options.rowOps.remove(rowId(serverName))
        return
      }
      await writePatch((await readPatchRows()).filter(row => row.id !== rowId(serverName)))
    },
  }
}

function rowId(serverName: string): string {
  return `mcp-${serverName}`
}

function requireName(serverName: string): void {
  if (!SERVER_NAME_PATTERN.test(serverName)) throw new ServersStoreError(`invalid server name: "${serverName}"`, 'INVALID_SERVER_NAME')
}

/** Recognized server rows (both module names, valid config) mapped to stored servers with `enabled`. */
function serverRows(rows: PatchRow[]): StoredServer[] {
  return rows.flatMap(row => isServerRow(row) ? [{ ...row.config, enabled: !row.disabled }] : [])
}

function isServerRow(row: PatchRow): row is PatchRow & { config: ServerConfig } {
  if (row.name !== MANAGER_MODULE && row.name !== CLIENT_MODULE) return false
  return isStdioConfig(row.config) || isHttpConfig(row.config)
}

function isStdioConfig(value: unknown): value is StdioServerConfig {
  if (typeof value !== 'object' || value === null) return false
  const config = value as Record<string, unknown>
  return typeof config.serverName === 'string' && config.transport === 'stdio'
    && typeof config.command === 'string' && Array.isArray(config.args) && config.args.every(item => typeof item === 'string')
}

function isHttpConfig(value: unknown): value is HttpServerConfig {
  if (typeof value !== 'object' || value === null) return false
  const config = value as Record<string, unknown>
  return typeof config.serverName === 'string' && config.transport === 'streamable-http' && typeof config.url === 'string'
}

// The dialect: a top-level list of items; a plain item is one row (keys at two
// spaces — `id`, quoted `name`, optional `disabled`, `config:` opening a nested
// map; config keys at four, nested lists (`args`) as `- item` lines at six); an
// `insert:` item nests its rows one level deeper (the host's insert shape on
// 0.3.x) and round-trips back as one. Rows without both `id` and `name` are
// malformed and skipped.

type RowDraft = { id?: string; name?: string; config?: Record<string, unknown>; disabled?: boolean }

function parsePatch(text: string): PatchRow[] {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed === '[]') return []
  const blocks = text.split('\n').reduce<string[][]>((acc, line) => {
    if (line.startsWith('- ')) acc.push([line])
    else acc.at(-1)?.push(line)
    return acc
  }, [])
  return blocks.flatMap(parseBlock)
}

/** One patch item: an `insert:` item yields the rows it nests, any other item is one row. */
function parseBlock(lines: string[]): PatchRow[] {
  if (lines[0]?.trim() === '- insert:') return parseInsertRows(lines.slice(1))
  const row = parseRow(lines)
  return row === undefined ? [] : [row]
}

/** The rows an `insert:` item nests: one indent level (four columns) deeper than top-level rows. */
function parseInsertRows(lines: string[]): PatchRow[] {
  const blocks = lines.reduce<string[][]>((acc, line) => {
    if (line.startsWith('    - ')) acc.push([line])
    else acc.at(-1)?.push(line)
    return acc
  }, [])
  return blocks.flatMap(block => {
    const row = parseRow(block.map(line => line.slice(4)))
    return row === undefined ? [] : [{ ...row, inserted: true }]
  })
}

function parseRow(lines: string[]): PatchRow | undefined {
  const row: RowDraft = {}
  let config: Record<string, unknown> | undefined
  let list: string[] | undefined
  for (const line of lines) {
    if (line.trim() === '') continue
    const indent = line.length - line.trimStart().length
    const key = line.trim()
    if (indent === 0) {
      applyRowKey(row, key.slice(2))
      continue
    }
    if (indent === 2) {
      list = undefined
      if (key === 'config:') {
        config = {}
        row.config = config
        continue
      }
      applyRowKey(row, key)
      continue
    }
    if (indent === 4 && config !== undefined) {
      if (key.endsWith(':')) {
        list = []
        config[key.slice(0, -1)] = list
        continue
      }
      const [name, value] = splitKeyValue(key)
      config[name] = parseScalar(value)
      continue
    }
    if (indent >= 6 && list !== undefined && key.startsWith('- ')) list.push(parseScalar(key.slice(2)))
  }
  if (row.id === undefined || row.name === undefined) return undefined
  return { id: row.id, name: row.name, config: row.config, disabled: row.disabled }
}

function applyRowKey(row: RowDraft, text: string): void {
  const [key, value] = splitKeyValue(text)
  if (key === 'id') row.id = parseScalar(value)
  if (key === 'name') row.name = parseScalar(value)
  if (key === 'disabled') row.disabled = parseBoolean(value)
}

function splitKeyValue(text: string): [string, string] {
  const index = text.indexOf(': ')
  return [text.slice(0, index), text.slice(index + 2)]
}

// Strips either quote style: the host's serializer double-quotes module names,
// the dialect writes them single-quoted (the host parses both identically).
function parseScalar(text: string): string {
  const first = text.charAt(0)
  if (text.length >= 2 && (first === "'" || first === '"') && text.endsWith(first)) return text.slice(1, -1)
  return text
}

function parseBoolean(text: string): boolean {
  return parseScalar(text) === 'true'
}

function serializeRows(rows: PatchRow[]): string {
  const inserted = rows.filter(row => row.inserted === true)
  const topLevel = rows.filter(row => row.inserted !== true)
  const block = inserted.length === 0 ? '' : `- insert:\n${inserted.map(serializeNestedRow).join('')}`
  return block + topLevel.map(serializeRow).join('')
}

/** One nested row: the row's serialization indented one level (the host's insert shape). */
function serializeNestedRow(row: PatchRow): string {
  return serializeRow(row).split('\n').map(line => line === '' ? line : `    ${line}`).join('\n')
}

function serializeRow(row: PatchRow): string {
  const lines = [`- id: ${quote(row.id)}`, `  name: ${quote(row.name)}`]
  if (row.disabled === true) lines.push('  disabled: true')
  lines.push('  config:')
  lines.push(...serializeConfig(row.config ?? {}))
  return `${lines.join('\n')}\n`
}

function serializeConfig(config: Record<string, unknown>): string[] {
  return Object.entries(config).flatMap(([key, value]) => {
    if (Array.isArray(value)) return [`    ${key}:`, ...value.map(item => `      - ${quote(String(item))}`)]
    return [`    ${key}: ${scalar(value)}`]
  })
}

function scalar(value: unknown): string {
  return typeof value === 'string' ? quote(value) : String(value)
}

// Quote anything carrying characters outside the bare-scalar safe set (module
// names contain `@`, so they land quoted, matching the fixture dialect).
const BARE_SCALAR_PATTERN = /^[A-Za-z0-9_./:-]+$/

function quote(value: string): string {
  return BARE_SCALAR_PATTERN.test(value) ? value : `'${value}'`
}