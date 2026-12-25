/**
 * The RPC face (browser half): the section/tab face over the connection
 * carrier — one unary call per endpoint with the carrier unwrap, a re-list
 * after every mutation, and the error phase on a failed list. No React and no
 * runtime dsh imports (the carrier is a structural mirror, the store type is
 * type-only) — unit-tested on its own with plain doubles (face.test.ts). The
 * store is passed in: the renderer creates it with the platform seed's
 * `createSnapshotStore`, which is not an npm dependency of this package.
 */

import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { unwrap, type ServerConfig, type ServerEdit, type StoredServer } from './form.ts'
import type { McpSectionFace, McpSectionState } from './McpSection.tsx'

/** The logical RPC channel the Host half serves (spelled, not imported: no Host dependency). */
const CHANNEL = '/mcp-settings'

/** The connection carrier, as this plugin consumes it (structural mirror: only the unary call is named). */
interface ConnectionCarrier {
  rpc: { call(channel: string, endpoint: string, payload: unknown): Promise<{ ok: true; value: unknown } | { ok: false; error: { code: string; message: string } }> }
}

export function createMcpFace(connection: ConnectionCarrier, store: SnapshotStore<McpSectionState>): McpSectionFace {
  /** One unary call over the plugin-owned channel, unwrapping the carrier. */
  async function call<T>(endpoint: string, payload: unknown): Promise<T> {
    return unwrap(await connection.rpc.call(CHANNEL, endpoint, payload)) as T
  }

  /** Re-list the servers; a failure lands in the section's error phase. */
  async function list(): Promise<void> {
    store.update(draft => {
      draft.phase = 'loading'
    })
    try {
      const servers = await call<StoredServer[]>('list', {})
      store.update(draft => {
        draft.phase = 'ready'
        draft.servers = servers
      })
    } catch (error) {
      store.update(draft => {
        draft.phase = 'error'
        draft.error = messageOf(error)
        draft.servers = []
      })
    }
  }

  /** One mutation, then the re-list that shows its effect. */
  async function mutate(endpoint: string, payload: unknown): Promise<void> {
    await call(endpoint, payload)
    await list()
  }

  return {
    hooks: { mcpSection: store },
    load: () => { void list() },
    add: (server: ServerConfig) => mutate('add', server),
    update: (serverName: string, config: ServerEdit) => mutate('update', { serverName, ...config }),
    remove: (serverName: string) => mutate('remove', { serverName }),
    toggle: (serverName: string, enabled: boolean) => mutate('toggle', { serverName, enabled }),
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}