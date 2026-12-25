import { describe, it, expect } from 'vitest'
import { createMcpFace } from '../../../src/client/face.ts'
import { McpSettingsError, type RpcResult, type ServerConfig, type StoredServer } from '../../../src/client/form.ts'
import type { McpSectionState } from '../../../src/client/McpSection.tsx'

/** One recorded carrier call; the channel is part of the contract — every endpoint lives on the plugin channel. */
type Call = { channel: string; endpoint: string; payload: unknown }

/** Minimal ConnectionHandle double: records every call and answers from an endpoint-keyed script. */
function makeConnection(script: Record<string, RpcResult>): { calls: Call[]; connection: { rpc: { call(channel: string, endpoint: string, payload: unknown): Promise<RpcResult> } } } {
  const calls: Call[] = []
  return {
    calls,
    connection: {
      rpc: {
        call: async (channel: string, endpoint: string, payload: unknown): Promise<RpcResult> => {
          calls.push({ channel, endpoint, payload })
          return script[endpoint]
        },
      },
    },
  }
}

/** Minimal SnapshotStore double: mutators run against the plain state (the face only assigns fields). */
function makeStore(initial: McpSectionState) {
  let state = initial
  return {
    getSnapshot: () => state,
    subscribe: () => () => {},
    update: (mutator: (draft: McpSectionState) => void) => mutator(state),
    set: (next: McpSectionState) => { state = next },
  }
}

/** load() is fire-and-forget by contract; one macrotask tick drains its microtask chain. */
async function settled(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0))
}

const HTTP: StoredServer = { serverName: 'gh', transport: 'streamable-http', url: 'https://host/mcp', enabled: true }
const FS: StoredServer = { serverName: 'fs', transport: 'stdio', command: 'npx', args: ['-y', 'server-fs'], enabled: true }
const STDIO: ServerConfig = { serverName: 'fs', transport: 'stdio', command: 'npx', args: ['-y', 'server-fs'] }

describe('createMcpFace (RPC face over the connection carrier)', () => {
  it('load lists on the plugin channel and stores the unwrapped servers as ready', async () => {
    const { calls, connection } = makeConnection({ list: { ok: true, value: [HTTP] } })
    const store = makeStore({ phase: 'loading', servers: [] })
    createMcpFace(connection, store).load()
    await settled()
    expect(calls).toStrictEqual([{ channel: '/mcp-settings', endpoint: 'list', payload: {} }])
    expect(store.getSnapshot()).toStrictEqual({ phase: 'ready', servers: [HTTP] })
  })

  it('load lands a carrier failure in the error phase with the message and cleared servers', async () => {
    const { connection } = makeConnection({ list: { ok: false, error: { code: 'INTERNAL', message: 'host down', details: {} } } })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    createMcpFace(connection, store).load()
    await settled()
    expect(store.getSnapshot()).toStrictEqual({ phase: 'error', error: 'host down', servers: [] })
  })

  it('add sends the full server config, then re-lists', async () => {
    const { calls, connection } = makeConnection({
      add: { ok: true, value: null },
      list: { ok: true, value: [HTTP, FS] },
    })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    await createMcpFace(connection, store).add(STDIO)
    expect(calls).toStrictEqual([
      { channel: '/mcp-settings', endpoint: 'add', payload: STDIO },
      { channel: '/mcp-settings', endpoint: 'list', payload: {} },
    ])
    expect(store.getSnapshot()).toStrictEqual({ phase: 'ready', servers: [HTTP, FS] })
  })

  it('update keys the edit by name, merging the config into the payload, then re-lists', async () => {
    const { calls, connection } = makeConnection({
      update: { ok: true, value: null },
      list: { ok: true, value: [] },
    })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    await createMcpFace(connection, store).update('gh', { transport: 'streamable-http', url: 'https://host/mcp2' })
    expect(calls[0]).toStrictEqual({
      channel: '/mcp-settings',
      endpoint: 'update',
      payload: { serverName: 'gh', transport: 'streamable-http', url: 'https://host/mcp2' },
    })
    expect(calls[1]?.endpoint).toBe('list')
  })

  it('remove sends the bare name, then re-lists', async () => {
    const { calls, connection } = makeConnection({
      remove: { ok: true, value: null },
      list: { ok: true, value: [] },
    })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    await createMcpFace(connection, store).remove('gh')
    expect(calls[0]).toStrictEqual({ channel: '/mcp-settings', endpoint: 'remove', payload: { serverName: 'gh' } })
    expect(calls[1]?.endpoint).toBe('list')
  })

  it('toggle sends the name and enabled flag, then re-lists', async () => {
    const { calls, connection } = makeConnection({
      toggle: { ok: true, value: null },
      list: { ok: true, value: [] },
    })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    await createMcpFace(connection, store).toggle('gh', false)
    expect(calls[0]).toStrictEqual({ channel: '/mcp-settings', endpoint: 'toggle', payload: { serverName: 'gh', enabled: false } })
    expect(calls[1]?.endpoint).toBe('list')
  })

  it('a carrier failure rejects the mutation with a typed code+message error and skips the re-list', async () => {
    const { calls, connection } = makeConnection({
      add: { ok: false, error: { code: 'DUPLICATE_SERVER_NAME', message: 'duplicate server name: fs', details: {} } },
    })
    const store = makeStore({ phase: 'ready', servers: [HTTP] })
    try {
      await createMcpFace(connection, store).add(STDIO)
      expect.unreachable('a carrier failure must reject the mutation')
    } catch (error) {
      expect(error).toBeInstanceOf(McpSettingsError)
      expect((error as McpSettingsError).code).toBe('DUPLICATE_SERVER_NAME')
      expect((error as McpSettingsError).message).toBe('duplicate server name: fs')
    }
    expect(calls).toHaveLength(1)
  })
})