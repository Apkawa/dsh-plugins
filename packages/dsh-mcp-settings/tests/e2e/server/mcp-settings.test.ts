import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startDsh, stopDsh, rpc, sleep, type DshHandle } from '@root/tests-helpers/e2e/dsh-fixture.ts'
import { E2E_DSH_VERSIONS } from '@root/tests-helpers/e2e/dsh.ts'

/**
 * Live e2e for the mcp-settings plugin: one `dsh web` per matrix version, the
 * boot smoke (startup activation audit over the child's shared stdout+stderr
 * buffer) plus the /mcp-settings RPC round-trip (list → add → toggle off/on →
 * remove) and the validation path, with the profile patch file read back after
 * every mutation. The store path differs per version — 0.2.1 writes the patch
 * file directly (atomic), 0.3.x goes through the host configEditor row ops
 * (with the file-path instance writing the `disabled` flips the watcher
 * reconciles) — so the patch assertions poll with a bounded settle window
 * instead of fixed sleeps, and the added row's module name is version-specific.
 */

const CHANNEL = 'mcp-settings'
const ROW_ID = 'mcp-e2e-test'
const SERVER = { serverName: 'e2e-test', transport: 'stdio', command: 'npx', args: ['-y', 'test-server'] }
const SETTTLE_TIMEOUT_MS = 5_000
const POLL_MS = 250

/** One listed server as the channel's list endpoint reports it (the store's shape plus `enabled`). */
type ListedServer = typeof SERVER & { enabled: boolean }

describe.each(E2E_DSH_VERSIONS)('mcp-settings e2e (live dsh web, %s)', (version) => {
  let handle: DshHandle | undefined

  beforeAll(async () => {
    handle = await startDsh({ packageName: 'dsh-mcp-settings', version })
  }, 180_000)

  afterAll(async () => {
    if (handle === undefined) return
    const result = await stopDsh(handle)
    expect(result.code).toBe(0)
    expect(result.rootRemoved).toBe(true)
  }, 60_000)

  it('boots clean: the startup activation audit reports no inactive entry', async () => {
    const output = handle!.readOutput()
    expect(output).not.toContain('did not activate')
    expect(output).not.toContain('startup failed')
  })

  it('cold: list answers an empty carrier', async () => {
    const list = await rpc<ListedServer[]>(handle!, CHANNEL, 'list', {})
    expect(list.ok).toBe(true)
    expect(list.value).toEqual([])
  })

  it('add: the carrier answers null, the list shows the server, and the patch row lands', async () => {
    const added = await rpc(handle!, CHANNEL, 'add', SERVER)
    expect(added).toEqual({ ok: true, value: null })
    const text = await waitForPatch(handle!, patch => rowLines(patch, ROW_ID) !== undefined)
    // The row module name is version-specific: the 0.2.1 file-path store writes
    // the client module, the 0.3.x row ops insert the manager server row.
    expect(text).toContain(version.startsWith('0.2') ? '@deepseek-ai/dsh-mcp-client' : '@deepseek-ai/dsh-mcp-manager/server')
    const list = await rpc<ListedServer[]>(handle!, CHANNEL, 'list', {})
    expect(list.value).toEqual([{ ...SERVER, enabled: true }])
  })

  it('toggle off: the carrier answers null and the patch row carries disabled: true', async () => {
    const toggled = await rpc(handle!, CHANNEL, 'toggle', { serverName: SERVER.serverName, enabled: false })
    expect(toggled).toEqual({ ok: true, value: null })
    // The 0.3.x flip is a file write the host watcher reconciles; poll for it.
    await waitForPatch(handle!, patch => rowLines(patch, ROW_ID)?.includes('disabled: true'))
  })

  it('toggle on: the carrier answers null and the patch row drops the disabled flag', async () => {
    const toggled = await rpc(handle!, CHANNEL, 'toggle', { serverName: SERVER.serverName, enabled: true })
    expect(toggled).toEqual({ ok: true, value: null })
    await waitForPatch(handle!, patch => {
      const row = rowLines(patch, ROW_ID)
      return row !== undefined && !row.includes('disabled: true')
    })
  })

  it('remove: the carrier answers null, the patch row is gone, and list is empty again', async () => {
    const removed = await rpc(handle!, CHANNEL, 'remove', { serverName: SERVER.serverName })
    expect(removed).toEqual({ ok: true, value: null })
    await waitForPatch(handle!, patch => rowLines(patch, ROW_ID) === undefined)
    const list = await rpc<ListedServer[]>(handle!, CHANNEL, 'list', {})
    expect(list.value).toEqual([])
  })

  it('validation: an invalid server name fails with INVALID_SERVER_NAME and the full carrier', async () => {
    const response = await fetch(`http://127.0.0.1:${handle!.port}/${CHANNEL}/add`, {
      method: 'POST',
      headers: handle!.cookie === null
        ? { 'content-type': 'application/json' }
        : { 'content-type': 'application/json', cookie: handle!.cookie },
      body: JSON.stringify({ type: 'client-request', rpcId: 'e2e-invalid-name', method: 'add', payload: { serverName: 'bad name!', transport: 'stdio', command: 'npx', args: [] } }),
    })
    const envelope = (await response.json()) as {
      type: string
      rpcId: string
      result: { ok: boolean; error?: { code: string; message: string; details: Record<string, unknown> } }
    }
    expect(envelope.type).toBe('server-response')
    expect(envelope.rpcId).toBe('e2e-invalid-name')
    expect(envelope.result.ok).toBe(false)
    expect(envelope.result.error?.code).toBe('INVALID_SERVER_NAME')
    expect(typeof envelope.result.error?.message).toBe('string')
    expect(envelope.result.error?.details).toBeTypeOf('object')
  })
})

/** The web profile patch file under the isolated home (the store's write target on both versions). */
function patchPath(handle: DshHandle): string {
  return join(handle.root, '.dsh', 'profiles', 'web', 'cordis.patch.yml')
}

/**
 * Poll the patch file until `predicate` holds (bounded settle window: the
 * 0.3.x watcher-reconciled writes may lag the RPC answer); throws past the
 * deadline, returns the settled text for the caller's assertions.
 */
async function waitForPatch(handle: DshHandle, predicate: (patch: string) => boolean): Promise<string> {
  const deadline = Date.now() + SETTTLE_TIMEOUT_MS
  let text = await patchText(handle)
  while (!predicate(text)) {
    if (Date.now() >= deadline) throw new Error(`patch file did not settle within ${SETTTLE_TIMEOUT_MS / 1000}s`)
    await sleep(POLL_MS)
    text = await patchText(handle)
  }
  return text
}

async function patchText(handle: DshHandle): Promise<string> {
  const path = patchPath(handle)
  return existsSync(path) ? readFile(path, 'utf8') : ''
}

/**
 * The patch file block of the row with `id` — from its `- id:` line (at any
 * nesting depth, quoted or bare) to the next `- ` line at equal-or-lower
 * indent, joined as text for substring assertions; undefined when absent.
 */
function rowLines(patch: string, id: string): string | undefined {
  const lines = patch.split('\n')
  const start = lines.findIndex(line => new RegExp(`^\\s*- id: ['"]?${id}['"]?\\s*$`).test(line))
  if (start < 0) return undefined
  const indent = lines[start]!.length - lines[start]!.trimStart().length
  const end = lines.findIndex((line, index) => index > start && line.trimStart().startsWith('- ') && line.length - line.trimStart().length <= indent)
  return lines.slice(start, end < 0 ? lines.length : end).join('\n')
}