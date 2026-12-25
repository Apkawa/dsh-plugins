/**
 * The MCP settings section (browser half): lists configured MCP servers as
 * cards (name, transport badge, enabled checkbox, edit/remove) and carries one
 * add/edit form whose transport select switches the visible fields. The
 * component holds drafts and renders the snapshot store only — every RPC goes
 * through the injected face (built in face.ts over the connection carrier);
 * carrier failures surface inline as code + message, never alerts.
 */

import { useState } from 'react'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { fieldsFor, isValidServerName, McpSettingsError, parseArgs, serializeArgs, TRANSPORTS, type McpTransport, type ServerConfig, type ServerEdit, type StoredServer } from './form.ts'
import css from './mcp-section.module.css'

/** Everything the section renders, held in one snapshot store (created in index.ts). */
export type McpSectionState = {
  phase: 'loading' | 'ready' | 'error'
  error?: string
  servers: readonly StoredServer[]
}

/** The registration-side face the section's slot entry injects. */
export interface McpSectionFace {
  hooks: {
    /** Section snapshot bound by the renderer as `useMcpSection`. */
    mcpSection: SnapshotStore<McpSectionState>
  }
  /** (Re)load the server list from the Host. */
  load(): void
  /** Add one server; throws the typed carrier error on failure. */
  add(server: ServerConfig): Promise<void>
  /** Replace one server's config (the name keys the edit); throws on failure. */
  update(serverName: string, config: ServerEdit): Promise<void>
  /** Remove one server; throws on failure. */
  remove(serverName: string): Promise<void>
  /** Flip one server's enabled flag; throws on failure. */
  toggle(serverName: string, enabled: boolean): Promise<void>
}

/** The composed props the slot dispatcher hands the section. */
type SectionProps = InjectFace<McpSectionFace>

/** The add/edit form draft; `original` undefined means add mode. */
type Draft = {
  serverName: string
  transport: McpTransport
  command: string
  argsText: string
  url: string
  enabled: boolean
  original: StoredServer | undefined
}

export function McpSection(props: SectionProps) {
  const state = props.useMcpSection(snapshot => snapshot)
  const [draft, setDraft] = useState<Draft | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  if (state.phase === 'loading') return <p className={css.stateText}>Loading MCP servers…</p>

  if (state.phase === 'error') {
    return (
      <div data-testid="mcp-section" className={css.section}>
        <p className={css.errorNotice} role="alert">{state.error ?? 'Failed to load MCP servers.'}</p>
        <button type="button" className={css.secondaryButton} onClick={() => props.load()}>Retry</button>
      </div>
    )
  }

  function openAdd(): void {
    setDraft({ serverName: '', transport: 'stdio', command: '', argsText: '', url: '', enabled: true, original: undefined })
    setError(undefined)
  }

  function openEdit(server: StoredServer): void {
    setDraft({
      serverName: server.serverName,
      transport: server.transport,
      command: server.transport === 'stdio' ? server.command : '',
      argsText: server.transport === 'stdio' ? serializeArgs(server.args) : '',
      url: server.transport === 'streamable-http' ? server.url : '',
      enabled: server.enabled,
      original: server,
    })
    setError(undefined)
  }

  async function onSave(): Promise<void> {
    if (draft === undefined) return
    if (!isValidServerName(draft.serverName)) {
      setError('Server name must be 1-32 letters, digits, "_" or "-"')
      return
    }
    const fields = fieldsFor(draft.transport)
    if (fields.command && draft.command.trim() === '') {
      setError('Command is required')
      return
    }
    if (fields.url && draft.url.trim() === '') {
      setError('URL is required')
      return
    }
    const config: ServerEdit = draft.transport === 'stdio'
      ? { transport: 'stdio', command: draft.command.trim(), args: parseArgs(draft.argsText) }
      : { transport: 'streamable-http', url: draft.url.trim() }
    setError(undefined)
    setBusy(true)
    try {
      const original = draft.original
      if (original === undefined) {
        const server: ServerConfig = draft.transport === 'stdio'
          ? { serverName: draft.serverName, transport: 'stdio', command: draft.command.trim(), args: parseArgs(draft.argsText) }
          : { serverName: draft.serverName, transport: 'streamable-http', url: draft.url.trim() }
        await props.add(server)
        // A new server lands enabled on the Host; an unchecked box needs the toggle endpoint.
        if (!draft.enabled) await props.toggle(draft.serverName, false)
      } else {
        await props.update(original.serverName, config)
        if (draft.enabled !== original.enabled) await props.toggle(original.serverName, draft.enabled)
      }
      setDraft(undefined)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function onToggle(server: StoredServer, enabled: boolean): Promise<void> {
    setError(undefined)
    try {
      await props.toggle(server.serverName, enabled)
    } catch (e) {
      setError(errorText(e))
    }
  }

  async function onRemove(serverName: string): Promise<void> {
    setError(undefined)
    setBusy(true)
    try {
      await props.remove(serverName)
      // Removing the row the form edits closes the form with it.
      if (draft?.serverName === serverName) setDraft(undefined)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="mcp-section" className={css.section}>
      {error !== undefined && <p className={css.errorNotice} role="alert">{error}</p>}
      {draft !== undefined ? (
        <ServerForm draft={draft} busy={busy} onChange={setDraft} onSave={() => void onSave()} onCancel={() => setDraft(undefined)} onRemove={serverName => void onRemove(serverName)} />
      ) : (
        <button type="button" data-testid="mcp-add" className={`${css.secondaryButton} ${css.addButton}`} disabled={busy} onClick={openAdd}>Add server</button>
      )}
      {state.servers.length === 0 && draft === undefined && <p className={css.stateText}>No MCP servers configured.</p>}
      {state.servers.map(server => (
        <ServerRow key={server.serverName} server={server} busy={busy} onEdit={openEdit} onRemove={serverName => void onRemove(serverName)} onToggle={onToggle} />
      ))}
    </div>
  )
}

/** One server row: name + transport badge + enabled checkbox + edit/remove. */
function ServerRow({ server, busy, onEdit, onRemove, onToggle }: {
  server: StoredServer
  busy: boolean
  onEdit(server: StoredServer): void
  onRemove(serverName: string): void
  onToggle(server: StoredServer, enabled: boolean): void
}) {
  return (
    <section data-testid="mcp-server-row" data-server-name={server.serverName} className={css.rowCard}>
      <div className={css.rowHead}>
        <span data-testid="mcp-server-name" className={css.rowName} title={server.serverName}>{server.serverName}</span>
        <span className={css.rowTag}>{server.transport}</span>
        <label className={css.enabledRow} title="Checked, the server is enabled for sessions">
          <input type="checkbox" data-testid="mcp-server-enabled" checked={server.enabled} disabled={busy} onChange={e => onToggle(server, e.target.checked)} />
          <span className={css.enabledName}>Enabled</span>
        </label>
        <div className={css.rowActions}>
          <button type="button" className={css.secondaryButton} disabled={busy} onClick={() => onEdit(server)}>Edit</button>
          <button type="button" className={css.secondaryButton} disabled={busy} onClick={() => onRemove(server.serverName)}>Remove</button>
        </div>
      </div>
      <p className={css.detail}>{server.transport === 'stdio' ? [server.command, ...server.args].join(' ') : server.url}</p>
    </section>
  )
}

/** The add/edit form; the transport select switches the visible fields. */
function ServerForm({ draft, busy, onChange, onSave, onCancel, onRemove }: {
  draft: Draft
  busy: boolean
  onChange(draft: Draft): void
  onSave(): void
  onCancel(): void
  onRemove(serverName: string): void
}) {
  const fields = fieldsFor(draft.transport)
  const original = draft.original
  return (
    <section data-testid="mcp-form" className={css.rowCard}>
      <header className={css.rowHead}>
        <span className={css.rowName}>{original === undefined ? 'Add server' : `Edit ${original.serverName}`}</span>
      </header>
      <label className={css.fieldRow}>
        <span className={css.fieldLabel}>Name</span>
        <input
          type="text"
          className={css.textInput}
          value={draft.serverName}
          placeholder="my-server"
          // The store keys a server by its name; the update endpoint never renames.
          disabled={original !== undefined || busy}
          onChange={e => onChange({ ...draft, serverName: e.target.value })}
        />
      </label>
      <p className={css.hint}>1-32 letters, digits, "_" or "-"</p>
      <label className={css.fieldRow}>
        <span className={css.fieldLabel}>Transport</span>
        <select
          className={css.textInput}
          value={draft.transport}
          disabled={busy}
          onChange={e => onChange({ ...draft, transport: e.target.value as McpTransport })}
        >
          {TRANSPORTS.map(transport => <option key={transport} value={transport}>{transport}</option>)}
        </select>
      </label>
      {fields.command && (
        <label className={css.fieldRow}>
          <span className={css.fieldLabel}>Command</span>
          <input type="text" className={css.textInput} value={draft.command} placeholder="npx" disabled={busy} onChange={e => onChange({ ...draft, command: e.target.value })} />
        </label>
      )}
      {fields.args && (
        <label className={css.fieldStack}>
          <span className={css.fieldLabel}>Args (one per line)</span>
          <textarea className={css.argsInput} rows={4} value={draft.argsText} disabled={busy} onChange={e => onChange({ ...draft, argsText: e.target.value })} />
        </label>
      )}
      {fields.url && (
        <label className={css.fieldRow}>
          <span className={css.fieldLabel}>URL</span>
          <input type="text" className={css.textInput} value={draft.url} placeholder="https://host/mcp" disabled={busy} onChange={e => onChange({ ...draft, url: e.target.value })} />
        </label>
      )}
      <label className={css.enabledRow}>
        <input type="checkbox" checked={draft.enabled} disabled={busy} onChange={e => onChange({ ...draft, enabled: e.target.checked })} />
        <span className={css.enabledName}>Enabled</span>
      </label>
      <div className={css.formActions}>
        <button type="button" data-testid="mcp-save" className={css.saveButton} disabled={busy} onClick={onSave}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className={css.secondaryButton} disabled={busy} onClick={onCancel}>Cancel</button>
        {original !== undefined && (
          <button type="button" className={css.secondaryButton} disabled={busy} onClick={() => onRemove(original.serverName)}>Remove</button>
        )}
      </div>
    </section>
  )
}

/** Carrier failures carry code + message; anything else falls back to its text. */
function errorText(error: unknown): string {
  if (error instanceof McpSettingsError) return `${error.code}: ${error.message}`
  return error instanceof Error ? error.message : String(error)
}