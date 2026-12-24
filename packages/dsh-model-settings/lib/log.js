/**
 * The plugin's gated logger. Every level except `error` is silent unless the process runs with
 * `DEBUG=1` (the exact value — no namespace globs); `error` is never gated, so autofill failures
 * stay visible in quiet runs. The `[model-settings]` tag lives here so call sites don't repeat it.
 */
/** True when this process was started with exactly `DEBUG=1`. */
const isEnabled = () => process.env.DEBUG === '1';
const TAG = '[model-settings]';
export const dbg = {
    log: (...args) => { if (isEnabled())
        console.log(TAG, ...args); },
    info: (...args) => { if (isEnabled())
        console.info(TAG, ...args); },
    warn: (...args) => { if (isEnabled())
        console.warn(TAG, ...args); },
    debug: (...args) => { if (isEnabled())
        console.debug(TAG, ...args); },
    /** Never gated — failures must stay loud. */
    error: (...args) => { console.error(TAG, ...args); },
};
//# sourceMappingURL=log.js.map