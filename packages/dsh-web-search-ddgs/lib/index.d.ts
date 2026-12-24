import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
export declare const name = "web-search-ddgs";
/** This plugin needs the dsh web seam to register its search provider. */
export declare const inject: string[];
export interface Config {
    backend?: string;
    maxResults?: number;
    timeoutMs?: number;
    venvDir?: string;
    ddgsVersion?: string;
}
export declare const Config: z<Config>;
/** Default managed-venv location (POSIX). */
export declare const DEFAULT_VENV_DIR: string;
export declare function apply(ctx: Context, config: Config): void;
