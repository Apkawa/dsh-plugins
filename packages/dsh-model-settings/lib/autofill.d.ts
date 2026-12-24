import { type Fetcher } from './probe.ts';
import { type LlmRouteProfile, type SettingsStore } from './settings-io.ts';
/** Options for one autofill round. */
export interface AutofillOptions {
    /** The settings seam to read candidates from and write the fills to. */
    store: SettingsStore;
    /** The fetch seam used to list `/v1/models` (production: global fetch). */
    fetcher: Fetcher;
    /** Resolve a route's Bearer key (from its `apiKeyEnv`); absent means unauthenticated. */
    apiKeyFor?: (route: LlmRouteProfile) => string | undefined;
}
/**
 * Run one autofill round. For each candidate route it fetches the `/v1/models`
 * listing once and, per model, fills whichever parts are missing: a contextWindow
 * for models without a nonzero one that carry a `ctx-size`/`fit-ctx` in the listing
 * (rounded down), and an `input` of `[text, image]` for models without an explicit
 * list whose entry declares image input. A part is never overwritten once stored.
 * Routes whose models are all already sized and have an explicit input are skipped
 * entirely — that is the self-cycle guard, so our own write never schedules another
 * round (a route whose endpoint reports no modalities stays unsettled and is
 * re-listed, but never re-written). Every failure — a failed or timed-out listing,
 * or a refused write — skips that model quietly; nothing leaks to the caller, and
 * the next round retries what was skipped.
 */
export declare function autofill(options: AutofillOptions): Promise<void>;
