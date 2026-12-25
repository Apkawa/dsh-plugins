/**
 * The mcp-settings plugin, browser half: registers the MCP Servers settings
 * section (`settings.section`, ordered after the model-settings section) and
 * the "MCP" right-sidebar tab (the type into `ctx.sidebarRightTabs`, the body
 * under the keyed `sidebar.right.pane.tab` seat) over the /mcp-settings RPC
 * channel. The section component renders the snapshot store and calls the
 * injected face; the face owns the carrier calls (list on mount and after
 * every mutation) and the carrier unwrap; the tab pane reuses the same face.
 * Mirrors the model-settings client identity: the `slots` / `connection` /
 * `remote` services and structural slot mirrors.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { createMcpFace } from './face.ts'
import { McpSection, type McpSectionState } from './McpSection.tsx'
import { McpPane } from './McpPane.tsx'

/** The tab type's identity: the key its body registers under, and the kind it opens by. */
const TAB_ID = '@apkawa/dsh-mcp-settings'
const TAB_KIND = 'mcp-settings'

/**
 * The slot registry, as this plugin consumes it (structural mirror, as
 * model-settings declares it: only the two methods used are named).
 */
interface SlotRegistryFace {
  register(options: unknown, component: unknown): () => void
  inject(key: string, callback: () => SlotInjectionEffect): () => void
}

/** One registration effect: a plain disposer, or a generator yielding disposers. */
type SlotInjectionEffect = (() => void) | Iterable<() => void, void, void>

/** One guide-page entry capsule, as this plugin consumes it (structural mirror). */
interface GuideEntryFace {
  readonly id: string
  readonly order: number
  readonly title: () => string
}

/** The right-sidebar tab-type registry, as this plugin consumes it (structural mirror). */
interface SidebarRightTabsFace {
  register(definition: {
    readonly id: string
    readonly kind: string
    readonly title: (address: string) => string
    readonly guide?: readonly GuideEntryFace[]
  }): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** The renderer-owned slot registry. */
    slots: SlotRegistryFace
    /** The right-sidebar tab-type registry (ui-sidebar-right). */
    sidebarRightTabs: SidebarRightTabsFace
  }
}

/**
 * Required services (cordis fiber inject). `sidebarRight` is injected unused
 * for now (future work: opening the tab on demand, as global-queue does).
 */
export const inject = ['slots', 'connection', 'remote', 'sidebarRight', 'sidebarRightTabs']

export function apply(ctx: Context): void {
  const connection = ctx.get('connection') as ConnectionHandle
  const store = createSnapshotStore<McpSectionState>({ phase: 'loading', servers: [] })
  const face = createMcpFace(connection, store)

  // Populate on mount; the section surfaces a Retry control if this fails early.
  face.load()

  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      { name: 'settings.section', id: 'mcp-settings', order: 16, label: 'MCP Servers', inject: () => face },
      McpSection,
    ),
  )

  // The tab type — identity, kind, the chip title, and the guide entry that
  // opens it from the Start page.
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: TAB_KIND,
    title: () => 'MCP',
    guide: [{
      id: 'mcp-settings',
      order: 0,
      title: () => 'MCP',
    }],
  }), 'mcp-settings: tab type')

  // The tab body under the definition's id: the pane reuses the section's
  // face (the snapshot hook and the toggle); the seat's session-scope id
  // passes through the pane unused.
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: TAB_ID,
    inject: () => face,
  }, McpPane)), 'mcp-settings: tab body')
}