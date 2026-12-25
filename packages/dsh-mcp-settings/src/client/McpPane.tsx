/**
 * The MCP right-sidebar tab body (browser half): a read-only list of the
 * configured servers (name + transport badge + enabled toggle). Mutation
 * forms stay in the settings section; the pane renders the same snapshot
 * store through the shared face's `useMcpSection` hook and toggles through
 * the face's `toggle`, so no RPC logic is duplicated here. Carrier failures
 * surface inline, never alerts.
 */

import { useState } from 'react'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { McpSettingsError, type StoredServer } from './form.ts'
import type { McpSectionFace } from './McpSection.tsx'
import css from './mcp-pane.module.css'

/**
 * The pane's props: the shared face's hook and toggle, plus the seat's
 * session-scope id — accepted and ignored, the server list is global.
 */
type McpPaneProps = InjectFace<McpSectionFace> & { sessionId: string }

export function McpPane(props: McpPaneProps) {
  const state = props.useMcpSection(snapshot => snapshot)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  async function onToggle(server: StoredServer, enabled: boolean): Promise<void> {
    setError(undefined)
    setBusy(true)
    try {
      await props.toggle(server.serverName, enabled)
    } catch (e) {
      setError(e instanceof McpSettingsError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (state.phase === 'loading') {
    return <div data-testid="mcp-pane" className={css.pane}><p className={css.stateText}>Loading MCP servers…</p></div>
  }

  if (state.phase === 'error') {
    return (
      <div data-testid="mcp-pane" className={css.pane}>
        <div className={css.error}>
          <p className={css.errorNotice} role="alert">{state.error ?? 'Failed to load MCP servers.'}</p>
          <button type="button" className={css.retry} data-testid="mcp-retry" onClick={() => props.load()}>Retry</button>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="mcp-pane" className={css.pane}>
      {error !== undefined && <p className={css.errorNotice} role="alert">{error}</p>}
      {state.servers.length === 0 && <p className={css.stateText}>No MCP servers configured.</p>}
      <div className={css.list}>
        {state.servers.map(server => (
          <div key={server.serverName} data-testid="mcp-row" data-server-name={server.serverName} className={css.row}>
            <span className={css.name} title={server.serverName}>{server.serverName}</span>
            <span className={css.tag}>{server.transport}</span>
            <label className={css.enabledRow} title="Checked, the server is enabled for sessions">
              <input type="checkbox" data-testid="mcp-enabled" checked={server.enabled} disabled={busy} onChange={e => void onToggle(server, e.target.checked)} />
              <span className={css.enabledName}>Enabled</span>
            </label>
          </div>
        ))}
      </div>
    </div>
  )
}