import { describe, expect, it } from 'vitest'
import { createMcpSettingsHandler } from '../../../src/rpc.ts'
import { ServersStoreError, type ServerConfig, type ServersStore, type StoredServer } from '../../../src/servers-store.ts'

const WEATHER: StoredServer = { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'], enabled: true }
const DOCS: StoredServer = { serverName: 'docs', transport: 'streamable-http', url: 'https://example.test/mcp', enabled: false }
const WEATHER_ADD: ServerConfig = { serverName: 'weather', transport: 'stdio', command: 'node', args: ['server.js'] }

/** One recorded store call. */
type Call = { method: 'list' | 'add' | 'edit' | 'setEnabled' | 'remove'; args: unknown[] }

/** Plain ServersStore double: records calls, serves canned rows, throws a configured error. */
function fakeStore(options: { servers?: StoredServer[]; fail?: Error } = {}): ServersStore & { calls: Call[] } {
  const calls: Call[] = []
  const servers = options.servers ?? []
  const fail = options.fail
  return {
    calls,
    async list() {
      calls.push({ method: 'list', args: [] })
      if (fail !== undefined) throw fail
      return servers
    },
    async add(server) {
      calls.push({ method: 'add', args: [server] })
      if (fail !== undefined) throw fail
    },
    async edit(serverName, config) {
      calls.push({ method: 'edit', args: [serverName, config] })
      if (fail !== undefined) throw fail
    },
    async setEnabled(serverName, enabled) {
      calls.push({ method: 'setEnabled', args: [serverName, enabled] })
      if (fail !== undefined) throw fail
    },
    async remove(serverName) {
      calls.push({ method: 'remove', args: [serverName] })
      if (fail !== undefined) throw fail
    },
  }
}

describe('createMcpSettingsHandler', () => {
  it('list wraps the stored servers in the carrier', async () => {
    const store = fakeStore({ servers: [WEATHER, DOCS] })
    expect(await createMcpSettingsHandler(store)('list', null)).toEqual({ ok: true, value: [WEATHER, DOCS] })
  })

  it('add forwards the server config and answers null', async () => {
    const store = fakeStore()
    expect(await createMcpSettingsHandler(store)('add', WEATHER_ADD)).toEqual({ ok: true, value: null })
    expect(store.calls).toEqual([{ method: 'add', args: [WEATHER_ADD] }])
  })

  it('update forwards the serverName and the whole payload as the edit config', async () => {
    const store = fakeStore()
    const payload = { serverName: 'weather', transport: 'streamable-http', url: 'https://example.test/mcp' }
    expect(await createMcpSettingsHandler(store)('update', payload)).toEqual({ ok: true, value: null })
    expect(store.calls).toEqual([{ method: 'edit', args: ['weather', payload] }])
  })

  it('remove forwards the serverName', async () => {
    const store = fakeStore()
    expect(await createMcpSettingsHandler(store)('remove', { serverName: 'weather' })).toEqual({ ok: true, value: null })
    expect(store.calls).toEqual([{ method: 'remove', args: ['weather'] }])
  })

  it('toggle forwards the requested enabled state unchanged (the store flips the row)', async () => {
    const store = fakeStore()
    expect(await createMcpSettingsHandler(store)('toggle', { serverName: 'weather', enabled: false })).toEqual({ ok: true, value: null })
    expect(store.calls).toEqual([{ method: 'setEnabled', args: ['weather', false] }])
  })

  it('maps a duplicate-name store error to its carrier code', async () => {
    const store = fakeStore({ fail: new ServersStoreError('duplicate server name: weather', 'DUPLICATE_SERVER_NAME') })
    expect(await createMcpSettingsHandler(store)('add', WEATHER_ADD)).toEqual({
      ok: false,
      error: { code: 'DUPLICATE_SERVER_NAME', message: 'duplicate server name: weather', details: {} },
    })
  })

  it('maps an invalid-name store error to its carrier code', async () => {
    const store = fakeStore({ fail: new ServersStoreError('invalid server name: "bad name!"', 'INVALID_SERVER_NAME') })
    expect(await createMcpSettingsHandler(store)('add', { serverName: 'bad name!', transport: 'stdio', command: 'node', args: [] })).toEqual({
      ok: false,
      error: { code: 'INVALID_SERVER_NAME', message: 'invalid server name: "bad name!"', details: {} },
    })
  })

  it('maps a plain store failure to INTERNAL, keeping the message', async () => {
    const store = fakeStore({ fail: new Error('servers-store: unknown server "ghost"') })
    expect(await createMcpSettingsHandler(store)('remove', { serverName: 'ghost' })).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: 'servers-store: unknown server "ghost"', details: {} },
    })
  })

  it('answers an unknown endpoint with NOT_FOUND', async () => {
    const store = fakeStore()
    expect(await createMcpSettingsHandler(store)('nope', null)).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'unknown endpoint "nope"', details: {} },
    })
  })
})