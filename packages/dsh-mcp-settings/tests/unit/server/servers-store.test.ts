import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { createServersStore, ServersStoreError } from '../../../src/servers-store.ts'

/** Per-test scratch root under the repo `.tmp/`; every case gets its own dir. */
const SCRATCH_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../../.tmp', 'mcp-settings-unit')

const CLIENT_MODULE = '@deepseek-ai/dsh-mcp-client'
const MANAGER_MODULE = '@deepseek-ai/dsh-mcp-manager/server'

const STDIO_ROW = `- id: mcp-weather
  name: '${CLIENT_MODULE}'
  config:
    serverName: weather
    transport: stdio
    command: node
    args:
      - server.js
`

const HTTP_DISABLED_ROW = `- id: mcp-docs
  name: '${CLIENT_MODULE}'
  disabled: true
  config:
    serverName: docs
    transport: streamable-http
    url: https://example.test/mcp
`

/** Unrelated plugin row (no config) the store must ignore. */
const PLUGIN_ROW = `- id: mcp-settings
  name: '@apkawa/dsh-mcp-settings'
`

/** The host's insert shape: a row nested under an `insert:` item (4 columns deeper). */
const INSERT_BLOCK = `- insert:
    - id: mcp-weather
      name: '${CLIENT_MODULE}'
      config:
        serverName: weather
        transport: stdio
        command: node
        args:
          - server.js
`

const INSERT_BLOCK_DISABLED = INSERT_BLOCK.replace('      name:', '      disabled: true\n      name:')

const WEATHER_ADD = { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }
const WEATHER_STDIO = { ...WEATHER_ADD, enabled: true }
const DOCS_HTTP = { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp', enabled: false }

const scratchDirs: string[] = []

afterEach(async () => {
  await Promise.all(scratchDirs.splice(0).map(dir => rm(dir, { force: true, recursive: true })))
})

async function scratch(): Promise<string> {
  await mkdir(SCRATCH_ROOT, { recursive: true })
  const dir = await mkdtemp(join(SCRATCH_ROOT, 'case-'))
  scratchDirs.push(dir)
  return dir
}

type Row = { id: string; name: string; config: Record<string, unknown>; inserted: boolean; disabled?: boolean }
type RowChange = { config?: Record<string, unknown>; disabled?: boolean }

/** Plain fake mirroring configEditor row ops: records calls, applies changes to its rows. */
function fakeRowOps(rows: Row[] = []) {
  const inserted: Array<{ id: string; name: string; config: Record<string, unknown> }> = []
  const edited: Array<{ id: string; change: RowChange }> = []
  const removed: string[] = []
  return {
    rows,
    inserted,
    edited,
    removed,
    insert: async (row: { id: string; name: string; config: Record<string, unknown> }) => {
      inserted.push(row)
      rows.push({ ...row, inserted: true })
    },
    editRow: async (id: string, change: RowChange) => {
      edited.push({ id, change })
      const row = rows.find(candidate => candidate.id === id)
      if (change.config) row.config = change.config
      if ('disabled' in change) row.disabled = change.disabled
    },
    remove: async (id: string) => {
      removed.push(id)
      const index = rows.findIndex(row => row.id === id)
      if (index >= 0) rows.splice(index, 1)
    },
    configuration: async () => rows,
  }
}

/** Resolves a rejected call to its thrown error, asserting the typed store error. */
async function thrownCode(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(() => null, (reason: unknown) => reason)
  expect(error).toBeInstanceOf(ServersStoreError)
  return (error as ServersStoreError).code
}

describe('servers store — file fallback path', () => {
  it('lists nothing when the patch file is missing', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await store.list()).toEqual([])
  })

  it('lists nothing for an empty [] patch', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, '[]\n')
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await store.list()).toEqual([])
  })

  it('parses existing server rows and ignores unrelated rows', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW + HTTP_DISABLED_ROW + PLUGIN_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await store.list()).toEqual([WEATHER_STDIO, DOCS_HTTP])
  })

  it('adds a stdio server as a client row without a disabled flag', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.add(WEATHER_ADD)
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain('id: mcp-weather')
    expect(patch).toContain(CLIENT_MODULE)
    expect(patch).toContain('transport: stdio')
    expect(patch).toContain('command')
    expect(patch).toContain('node')
    expect(patch).toContain('server.js')
    expect(patch).not.toContain('disabled: true')
    expect(await store.list()).toEqual([WEATHER_STDIO])
  })

  it('marks the row disabled when the server is toggled off', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.setEnabled('weather', false)
    expect(await readFile(patchPath, 'utf8')).toContain('disabled: true')
    expect(await store.list()).toEqual([{ ...WEATHER_STDIO, enabled: false }])
  })

  it('clears disabled when the server is toggled back on', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, HTTP_DISABLED_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.setEnabled('docs', true)
    expect(await readFile(patchPath, 'utf8')).not.toContain('disabled: true')
    expect(await store.list()).toEqual([{ ...DOCS_HTTP, enabled: true }])
  })

  it('removes the row from the patch and keeps other rows', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW + HTTP_DISABLED_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.remove('weather')
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).not.toContain('id: mcp-weather')
    expect(patch).toContain('id: mcp-docs')
    expect(await store.list()).toEqual([DOCS_HTTP])
  })

  it('replaces the whole config on edit', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.edit('weather', { transport: 'streamable-http', url: 'https://example.test/mcp' })
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain('streamable-http')
    expect(patch).toContain('example.test')
    expect(patch).not.toContain('command:')
    expect(patch).not.toContain('args:')
    expect(await store.list()).toEqual([{ serverName: 'weather', transport: 'streamable-http', url: 'https://example.test/mcp', enabled: true }])
  })

  it('rejects an invalid serverName and leaves the patch untouched', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await thrownCode(store.add({ serverName: 'bad name!', transport: 'stdio', command: 'node', args: [] }))).toBe('INVALID_SERVER_NAME')
    expect(await readFile(patchPath, 'utf8')).toBe(STDIO_ROW)
  })

  it('rejects a duplicate serverName', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW)
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await thrownCode(store.add({ serverName: 'weather', transport: 'streamable-http', url: 'https://other.example/mcp' }))).toBe('DUPLICATE_SERVER_NAME')
    expect(await readFile(patchPath, 'utf8')).toBe(STDIO_ROW)
  })

  it('adds into an empty [] patch and yields a single-row list', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, '[]\n')
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.add(WEATHER_ADD)
    expect(await store.list()).toEqual([WEATHER_STDIO])
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain('id: mcp-weather')
    expect(patch).toContain(CLIENT_MODULE)
  })

  it('parses rows nested under an insert item', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, INSERT_BLOCK)
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await store.list()).toEqual([WEATHER_STDIO])
  })

  it('strips host-style double quotes from row scalars and rewrites them bare', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, INSERT_BLOCK.replace(`'${CLIENT_MODULE}'`, `"${CLIENT_MODULE}"`))
    const store = createServersStore({ patchPath, atomic: writeFile })
    expect(await store.list()).toEqual([WEATHER_STDIO])
    await store.setEnabled('weather', false)
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain(`name: '${CLIENT_MODULE}'`)
    expect(patch).not.toContain(`"${CLIENT_MODULE}"`)
  })

  it('toggles a nested row disabled and keeps the insert shape', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, INSERT_BLOCK)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.setEnabled('weather', false)
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain('- insert:')
    expect(patch).toContain('    - id: mcp-weather')
    expect(patch).toContain('disabled: true')
    expect(await store.list()).toEqual([{ ...WEATHER_STDIO, enabled: false }])
  })

  it('clears disabled on a nested row and keeps the insert shape', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, INSERT_BLOCK_DISABLED)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.setEnabled('weather', true)
    const patch = await readFile(patchPath, 'utf8')
    expect(patch).toContain('- insert:')
    expect(patch).not.toContain('disabled: true')
    expect(await store.list()).toEqual([WEATHER_STDIO])
  })

  it('removes a nested row and writes an empty patch', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, INSERT_BLOCK)
    const store = createServersStore({ patchPath, atomic: writeFile })
    await store.remove('weather')
    expect(await readFile(patchPath, 'utf8')).toBe('[]\n')
    expect(await store.list()).toEqual([])
  })
})

describe('servers store — rowOps path', () => {
  it('lists configuration rows and ignores unrelated rows', async () => {
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true },
      { id: 'mcp-docs', name: MANAGER_MODULE, config: { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp' }, inserted: true, disabled: true },
      { id: 'mcp-settings', name: '@apkawa/dsh-mcp-settings', config: {}, inserted: true },
    ])
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    expect(await store.list()).toEqual([WEATHER_STDIO, DOCS_HTTP])
  })

  it('inserts a manager row with the streamable-http config and no enabled key', async () => {
    const ops = fakeRowOps()
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    await store.add({ serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp' })
    expect(ops.inserted).toStrictEqual([{ id: 'mcp-docs', name: MANAGER_MODULE, config: { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp' } }])
    expect(ops.inserted[0].config).not.toHaveProperty('enabled')
  })

  it('toggles the row disabled state through editRow', async () => {
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true },
    ])
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    await store.setEnabled('weather', false)
    expect(ops.edited[0].change).toMatchObject({ disabled: true })
    expect(await store.list()).toEqual([{ ...WEATHER_STDIO, enabled: false }])
    await store.setEnabled('weather', true)
    expect(await store.list()).toEqual([WEATHER_STDIO])
    expect(ops.edited[1].change.disabled).not.toBe(true)
  })

  it('removes the row through rowOps.remove', async () => {
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true },
    ])
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    await store.remove('weather')
    expect(ops.removed).toEqual(['mcp-weather'])
    expect(await store.list()).toEqual([])
  })

  it('replaces the whole config on edit through editRow', async () => {
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true },
    ])
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    await store.edit('weather', { transport: 'streamable-http', url: 'https://example.test/mcp' })
    expect(ops.edited[0].change.config).toStrictEqual({ serverName: 'weather', transport: 'streamable-http', url: 'https://example.test/mcp' })
    expect(await store.list()).toEqual([{ serverName: 'weather', transport: 'streamable-http', url: 'https://example.test/mcp', enabled: true }])
  })

  it('lists the file\'s disabled flag over a lagging configuration row', async () => {
    // The 0.3.x disabled flip is a patch-file write the host watcher reconciles
    // into the configuration rows with a lag; the file is authoritative for
    // `disabled` meanwhile, so the list must reflect it immediately.
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, HTTP_DISABLED_ROW)
    const ops = fakeRowOps([
      { id: 'mcp-docs', name: MANAGER_MODULE, config: { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp' }, inserted: true },
    ])
    const store = createServersStore({ patchPath, rowOps: ops })
    expect(await store.list()).toEqual([DOCS_HTTP])
  })

  it('clears the disabled flag from a stale configuration row when the file dropped it', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    await writeFile(patchPath, STDIO_ROW)
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true, disabled: true },
    ])
    const store = createServersStore({ patchPath, rowOps: ops })
    expect(await store.list()).toEqual([WEATHER_STDIO])
  })

  it('keeps the configuration disabled flag when the file has no matching row', async () => {
    const patchPath = join(await scratch(), 'cordis.patch.yml')
    const ops = fakeRowOps([
      { id: 'mcp-docs', name: MANAGER_MODULE, config: { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp' }, inserted: true, disabled: true },
    ])
    const store = createServersStore({ patchPath, rowOps: ops })
    expect(await store.list()).toEqual([DOCS_HTTP])
  })

  it('rejects an invalid serverName before touching rowOps', async () => {
    const ops = fakeRowOps()
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    expect(await thrownCode(store.add({ serverName: 'bad name!', transport: 'stdio', command: 'node', args: [] }))).toBe('INVALID_SERVER_NAME')
    expect(ops.inserted).toEqual([])
  })

  it('rejects a duplicate serverName against existing rows', async () => {
    const ops = fakeRowOps([
      { id: 'mcp-weather', name: CLIENT_MODULE, config: { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }, inserted: true },
    ])
    const store = createServersStore({ patchPath: join(await scratch(), 'cordis.patch.yml'), rowOps: ops })
    expect(await thrownCode(store.add(WEATHER_ADD))).toBe('DUPLICATE_SERVER_NAME')
    expect(ops.inserted).toEqual([])
  })
})