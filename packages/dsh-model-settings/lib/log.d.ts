/**
 * The plugin's gated logger. Every level except `error` is silent unless the process runs with
 * `DEBUG=1` (the exact value — no namespace globs); `error` is never gated, so autofill failures
 * stay visible in quiet runs. The `[model-settings]` tag lives here so call sites don't repeat it.
 */
export declare const dbg: {
    log: (...args: unknown[]) => void;
    info: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    debug: (...args: unknown[]) => void;
    /** Never gated — failures must stay loud. */
    error: (...args: unknown[]) => void;
};
