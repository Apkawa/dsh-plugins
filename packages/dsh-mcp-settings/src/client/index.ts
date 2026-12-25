/**
 * The mcp-settings plugin, browser half. Scaffolding placeholder: the feature
 * stages fill this in (the settings UI and its connection wiring). Mirrors the
 * model-settings client identity: the `slots` / `connection` / `remote`
 * services and a no-op `apply`.
 */

import type { Context } from '@deepseek-ai/cordis'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'connection', 'remote']

export function apply(_ctx: Context): void {}
