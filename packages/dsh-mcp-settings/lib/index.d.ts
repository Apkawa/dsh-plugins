/**
 * The mcp-settings plugin, host face. Scaffolding placeholder: the feature
 * stages fill this in (the MCP server registration and the settings seams).
 * Mirrors the minimal host shape: plugin `name`, an empty `inject` (no
 * services are read yet), and a no-op `apply`.
 */
import type { Context } from '@deepseek-ai/cordis';
export declare const name = "mcp-settings";
/** No services are read by the placeholder half yet. */
export declare const inject: string[];
export declare function apply(_ctx: Context): void;
