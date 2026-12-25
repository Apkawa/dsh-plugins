import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { trackConsoleErrors } from '@root/tests-helpers/e2e/live.ts'
import { E2E_DSH_VERSIONS, launchDsh, stopDsh } from '@root/tests-helpers/e2e/dsh.ts'
import type { DshHandle } from '@root/tests-helpers/e2e/dsh.ts'

// Acceptance lane for the mcp-settings plugin: one live `dsh web` per version.
// The flow drives the real UI end to end — settings section adds a stdio
// server, the "MCP" right-sidebar tab toggles it off — and reads the profile
// patch file back after each step (the store's write target on both versions).
// Failures must come from the section/pane behavior, never from the lane
// mechanics (launch, cookie, workspace, dialogs).
//
// DOM hooks the implementation provides:
//   [data-sidebar-right-expand] / [data-sidebar-right-open]
//                                       framework: rightbar controls
//   [data-sidebar-right-guide-entry="mcp-settings"]
//                                       framework: the Start page's guide entry
//                                       capsule (the tab type's guide registration)
//   role="tab", name "MCP"              framework: dockkit tab chip (once opened)
//   [data-testid="mcp-section"]         plugin: the settings section root
//   [data-testid="mcp-form"]            plugin: the add/edit form card
//   [data-testid="mcp-add"]             plugin: the "Add server" button
//   [data-testid="mcp-save"]            plugin: the form's Save button
//   [data-testid="mcp-server-row"]      plugin: one row card, data-server-name set
//   [data-testid="mcp-server-name"]     plugin: the row's name span
//   [data-testid="mcp-server-enabled"]  plugin: the row's enabled checkbox
//   [data-testid="mcp-pane"]            plugin: the tab body root; inside it
//                                       [data-testid="mcp-row"] rows with
//                                       data-server-name and [data-testid="mcp-enabled"]
//                                       checkboxes
//
// The shared launcher boots a plain `dsh web` (no in-page picker overlay), so
// the workspace picker on a headless host is the native backend, which shells
// out to `zenity` — absent in this sandbox. `dsh.ts` spawns the server with the
// test process's env, so a `zenity` shim first on PATH answers the native
// picker with the workspace path; the connect flow then opens a session and the
// rightbar (and its tabs) become available.
const WORKSPACE = path.join(fileURLToPath(new URL('../../../..', import.meta.url)), '.tmp', 'mcp-settings-e2e-workspace')
const SHIM_DIR = path.join(fileURLToPath(new URL('../../../..', import.meta.url)), '.tmp', 'mcp-settings-e2e-shims')
mkdirSync(SHIM_DIR, { recursive: true })
const shimPath = path.join(SHIM_DIR, 'zenity')
writeFileSync(shimPath, `#!/bin/sh\necho "${WORKSPACE}"\n`)
chmodSync(shimPath, 0o755)
process.env.PATH = `${SHIM_DIR}:${process.env.PATH}`

// The bounded settle window for the profile patch file: the 0.3.x disabled
// flip is a file write the host watcher reconciles, so it may lag the RPC
// answer (same window as the vitest e2e lane).
const SETTLE_TIMEOUT_MS = 5_000
const POLL_MS = 250

// Playwright has no test.describe.each; the version matrix is a loop of
// describe blocks over the pinned version list.
for (const version of E2E_DSH_VERSIONS) {
  test.describe(`mcp-settings flow on dsh ${version}`, () => {
    let handle: DshHandle | undefined
    let cookie: string | null

    test.beforeAll(async () => {
      handle = await launchDsh({ packageName: 'dsh-mcp-settings', keyless: true, port: 0, version })
      cookie = handle.cookie
      mkdirSync(WORKSPACE, { recursive: true })
    }, 180_000)

    test.afterAll(async () => {
      // Guaranteed cleanup: a throwing suite must still stop the spawned `dsh web`
      // and remove the temp root, or the child leaks its port and .tmp/dsh-e2e-*.
      if (handle === undefined) return
      const result = await stopDsh(handle)
      expect(result.code).toBe(0)
      expect(result.rootRemoved).toBe(true)
    }, 60_000)

    test('settings add + MCP tab toggle: the server lands in the profile patch with the version-specific module name and disabled flag', async ({ page }) => {
      if (handle === undefined) throw new Error('dsh handle is not ready')
      test.setTimeout(120_000)
      const errors = trackConsoleErrors(page)

      // Boot the app on this home (cookie, first-run dialogs).
      await boot(page)

      // Settings through the Account-menu popover, then the plugin's section.
      await openSettings(page)
      await page.getByRole('button', { name: 'MCP Servers' }).click()
      await expect(page.getByTestId('mcp-section')).toBeVisible()

      // Add the stdio server: name, command, one-arg-per-line textarea, enabled.
      // The fields are scoped to the form card — the composer surface carries
      // unrelated "commands" labels that collide with unscoped label lookups.
      await page.getByTestId('mcp-add').click()
      const form = page.getByTestId('mcp-form')
      await form.getByLabel('Name').fill('e2e-acc')
      await form.getByLabel('Command').fill('npx')
      await form.getByLabel('Args (one per line)').fill('-y\ntest-server')
      await expect(form.getByLabel('Enabled')).toBeChecked()
      await page.getByTestId('mcp-save').click()

      // The row appears in the section list and the patch row lands with the
      // version-specific module name (0.2.x writes the client module directly,
      // 0.3.x row ops insert the manager server row).
      const sectionRow = page.locator('[data-server-name="e2e-acc"]')
      await expect(sectionRow).toBeVisible()
      const expectedModule = version.startsWith('0.2') ? '@deepseek-ai/dsh-mcp-client' : '@deepseek-ai/dsh-mcp-manager/server'
      await waitForPatch(handle, patch => {
        const row = rowBlock(patch, 'mcp-e2e-acc')
        return row !== undefined && row.includes(expectedModule)
      })

      // Close settings so the session surface takes pointer events again.
      await closeSettings(page)

      // Open the "MCP" tab through its guide capsule and toggle the server off.
      await openMcpTab(page)
      const paneRow = page.getByTestId('mcp-pane').locator('[data-server-name="e2e-acc"]')
      await expect(paneRow).toBeVisible()
      const toggle = paneRow.getByTestId('mcp-enabled')
      await expect(toggle).toBeChecked()
      await toggle.click()
      await expect(toggle).not.toBeChecked()

      // The patch row carries disabled: true after the toggle (bounded settle
      // poll — the 0.3.x flip is watcher-reconciled).
      await waitForPatch(handle, patch => rowBlock(patch, 'mcp-e2e-acc')?.includes('disabled: true') === true)

      // Lane sanity: the client bundle is loaded and the plugin is registered.
      expect(errors().filter(text => /missed the module table/.test(text))).toEqual([])
      expect(await page.getByText('Failed to load plugins').count()).toBe(0)
      const manifest = await page.evaluate(() => (window as unknown as { __DSH_BOOT__: DshBoot }).__DSH_BOOT__)
      expect(manifest.entries.some(entry => entry.id === '@apkawa/dsh-mcp-settings')).toBe(true)
      expect(errors()).toEqual([])
    })

    // Load the app on this home (cookie, first-run dialogs) and race for the
    // first surface: a session-less home shows the workspace chooser (fresh) or
    // a "New session" button (registered workspace); an open session shows the
    // rightbar controls. The first-run dialogs can re-trigger late and their
    // masks intercept the clicks, so every click retries with dismissals.
    async function boot(page: Page): Promise<void> {
      const url = handle?.url ?? ''
      if (cookie !== null) {
        const [cookieName, cookieValue] = cookie.split('=')
        await page.context().addCookies([{ name: cookieName ?? '', value: cookieValue ?? '', url }])
      }
      await page.goto(url)
      await dismissIfVisible(page, 'Preview Notice', 'Continue')
      await dismissIfVisible(page, 'Get started', 'Close')
      const chooser = page.getByRole('textbox', { name: 'Choose workspace' })
      const newSession = page.getByRole('button', { name: 'New session' }).first()
      const expand = page.locator('[data-sidebar-right-expand]')
      const open = page.locator('[data-sidebar-right-open]')
      await Promise.race([
        chooser.waitFor({ state: 'visible', timeout: 30_000 }),
        newSession.waitFor({ state: 'visible', timeout: 30_000 }),
        expand.waitFor({ state: 'visible', timeout: 30_000 }),
        open.waitFor({ state: 'visible', timeout: 30_000 }),
      ]).catch(() => null)
      const preview = page.getByRole('dialog', { name: 'Preview Notice' })
      if (await chooser.isVisible()) {
        // The native picker resolves through the `zenity` shim; the returned
        // path registers the workspace and opens a session.
        const deadline = Date.now() + 30_000
        for (;;) {
          await dismissIfVisible(page, 'Preview Notice', 'Continue')
          await dismissIfVisible(page, 'Get started', 'Close')
          if (await chooser.click({ timeout: 2_000 }).then(() => true).catch(() => false)) break
          if (Date.now() > deadline) throw new Error('the workspace chooser never became clickable')
        }
      } else if (await newSession.isVisible()) {
        const deadline = Date.now() + 30_000
        for (;;) {
          await dismissIfVisible(page, 'Preview Notice', 'Continue')
          await dismissIfVisible(page, 'Get started', 'Close')
          if (await newSession.click({ timeout: 2_000 }).then(() => true).catch(() => false)) break
          if (Date.now() > deadline) throw new Error('the New session button never became clickable')
        }
      }
      // A freshly live session re-triggers the onboarding dialogs after the
      // workspace registers; their modal masks block the rightbar controls.
      // Poll for whichever surface shows up first, dismissing dialogs whenever
      // they appear, and expand the collapsed rightbar once it is on screen.
      const deadline = Date.now() + 30_000
      for (;;) {
        const rightbar = await Promise.race([
          expand.waitFor({ state: 'visible', timeout: 1_000 }).then(() => true),
          open.waitFor({ state: 'visible', timeout: 1_000 }).then(() => true),
          preview.waitFor({ state: 'visible', timeout: 1_000 }).then(() => false),
        ]).catch(() => null)
        if (rightbar === true) break
        await dismissIfVisible(page, 'Get started', 'Close')
        await dismissIfVisible(page, 'Preview Notice', 'Continue')
        if (Date.now() > deadline) throw new Error('neither the rightbar nor an onboarding dialog appeared within the settle window')
      }
      if (await expand.isVisible()) await expand.click()
    }
  })
}

// Open the settings page on either matrix version: the sidebar "Settings"
// button when present, otherwise the "Account menu" popover's "Settings"
// menuitem. Counted, not waited on, so the older shape wins whenever it is
// present and the popover fallback never times out.
async function openSettings(page: Page): Promise<void> {
  const settingsButton = page.getByRole('button', { name: 'Settings' }).first()
  if (await settingsButton.count() > 0) {
    await settingsButton.click()
    return
  }
  await page.getByRole('button', { name: 'Account menu' }).first().click()
  await page.getByRole('menuitem', { name: 'Settings' }).first().click()
}

// Close the settings dialog: Escape first, the nav's Close button as the
// fallback; the dialog must be gone before the session surface takes clicks.
async function closeSettings(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog').first()
  await page.keyboard.press('Escape')
  if (await dialog.isVisible().catch(() => false)) {
    await dialog.getByRole('button', { name: 'Close' }).click()
  }
  await expect(dialog).toBeHidden({ timeout: 5_000 })
}

// Open the "MCP" tab: its guide capsule on the Start page when shown, else
// close the docked tabs other than Start so the guide page (and the capsule)
// appears; the chip carries the tab title and the body renders the pane.
async function openMcpTab(page: Page): Promise<void> {
  const entry = page.locator('[data-sidebar-right-guide-entry="mcp-settings"]')
  if (!(await entry.isVisible({ timeout: 15_000 }).catch(() => false))) {
    const chips = page.locator('[data-dockkit-tab]')
    for (let i = await chips.count() - 1; i >= 0; i--) {
      const chip = chips.nth(i)
      if ((await chip.textContent()) === 'Start') continue
      const close = chip.locator('[data-dockkit-tab-close]')
      if (await close.count() === 0) continue
      await close.click()
    }
    // Closing the sole docked tab collapses the column; expanding re-seeds the
    // default page, which is the Start page once the guide entries register.
    if (await chips.count() === 0) await page.locator('[data-sidebar-right-expand]').click()
    await expect(entry).toBeVisible({ timeout: 15_000 })
  }
  await entry.click()
  await expect(page.getByRole('tab', { name: 'MCP' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('mcp-pane')).toBeVisible()
}

// A first-run dialog appears only on a fresh home and may not reappear on later
// loads; dismiss it only when present within a short window. The button click
// is bounded — the Preview Notice "Continue" stays disabled while its
// acknowledgement saves, and an unbounded click would wait on the stale element.
async function dismissIfVisible(page: Page, dialogName: string, button: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name: dialogName })
  if (!(await dialog.isVisible({ timeout: 3_000 }).catch(() => false))) return
  await dialog.getByRole('button', { name: button }).click({ timeout: 5_000 }).catch(() => undefined)
}

// The web profile patch file under the isolated home (the store's write target
// on both versions).
function patchPath(handle: DshHandle): string {
  return path.join(handle.root, '.dsh', 'profiles', 'web', 'cordis.patch.yml')
}

// Poll the patch file until `predicate` holds (bounded settle window); throws
// past the deadline, returns the settled text for the caller's assertions.
async function waitForPatch(handle: DshHandle, predicate: (patch: string) => boolean): Promise<string> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  let text = await patchText(handle)
  while (!predicate(text)) {
    if (Date.now() >= deadline) throw new Error(`patch file did not settle within ${SETTLE_TIMEOUT_MS / 1000}s`)
    await new Promise(resolve => setTimeout(resolve, POLL_MS))
    text = await patchText(handle)
  }
  return text
}

async function patchText(handle: DshHandle): Promise<string> {
  return existsSync(patchPath(handle)) ? readFile(patchPath(handle), 'utf8') : ''
}

// The patch file block of the row with `id` — from its `- id:` line (at any
// nesting depth, quoted or bare) to the next `- ` line at equal-or-lower
// indent; undefined when absent.
function rowBlock(patch: string, id: string): string | undefined {
  const lines = patch.split('\n')
  const start = lines.findIndex(line => new RegExp(`^\\s*- id: ['"]?${id}['"]?\\s*$`).test(line))
  if (start < 0) return undefined
  const indent = lines[start]!.length - lines[start]!.trimStart().length
  const end = lines.findIndex((line, index) => index > start && line.trimStart().startsWith('- ') && line.length - line.trimStart().length <= indent)
  return lines.slice(start, end < 0 ? lines.length : end).join('\n')
}

// Shape of window.__DSH_BOOT__ (WebBootGraph: a graph rev, entries with
// id/url/rev, and combo-script batches); read via page.evaluate.
interface DshBoot {
  rev: string
  entries: Array<{ id: string; url: string; rev: string }>
  batches: Array<{ phase: string; url: string; rev: string; entries: string[] }>
}