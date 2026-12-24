/** A successfully parsed llama.cpp `/props` reply (deferred per-model probe, §5). */
export interface ParsedProps {
    /** The raw context size from `default_generation_settings.n_ctx`. */
    nCtx: number;
    /** Sampling params; present only when the server returns them. */
    params?: Record<string, unknown>;
    /** Modality flags at the top level of the reply. */
    modalities?: Record<string, unknown>;
}
/**
 * Parse and validate a llama.cpp `/props` body. The only field the deferred
 * per-model probe requires is `default_generation_settings.n_ctx` (a positive
 * integer); `params` and `modalities` are read for later stages but optional.
 * @param body - the raw response text.
 * @returns the parsed values, or `null` when the body is unusable.
 */
export declare function parseProps(body: string): ParsedProps | null;
/** The context-related keys parsed out of a llama-server INI preset. */
export interface ParsedPreset {
    /** The explicit `--ctx-size` (the real prompt-context size), when present. */
    ctxSize?: number;
    /** The `--fit-ctx` floor, used as a fallback when there is no `ctx-size`. */
    fitCtx?: number;
}
/**
 * Parse the context keys out of a llama-server INI preset (the `status.preset`
 * field of a `/v1/models` entry). Lines look like `ctx-size = 120000`; only the
 * two integer keys v1 cares about are extracted, everything else is ignored.
 * @param preset - the INI text, or undefined when the entry has no preset.
 * @returns the found keys; `{}` when none apply.
 */
export declare function parsePreset(preset: string | undefined): ParsedPreset;
/** A minimal shape of a `/v1/models` listing entry, enough to read its context and modalities. */
export interface ModelEntry {
    id?: string;
    status?: {
        preset?: string;
    };
    /** llama.cpp stamps the served input modalities here (`input_modalities`). */
    architecture?: {
        input_modalities?: unknown;
    };
}
/**
 * Extract the context window from one `/v1/models` entry: prefer an explicit
 * `ctx-size`, fall back to `fit-ctx`. @returns the size, or `null` when neither
 * key is present or positive (the model's context is unknown from the listing).
 */
export declare function contextWindowFromEntry(entry: ModelEntry): number | null;
/**
 * True when a listing entry declares image input via `architecture.input_modalities`.
 * Only a list naming `image` counts; anything else (absent, empty, malformed)
 * means the endpoint says nothing about vision.
 */
export declare function entrySupportsVision(entry: ModelEntry): boolean;
