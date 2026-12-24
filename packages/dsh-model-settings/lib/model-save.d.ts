/**
 * One commit for the fields the v2 settings section edits together: a model's
 * `contextWindow` (explicit overwrite), its `reasoningEfforts` mapping, and its
 * `input` modality list. Composes the pure planners — {@link planContextWindowOverwrite},
 * {@link planReasoningWrite}, and {@link planInputOverwrite} — into a single
 * planned models list, so one Save is one revision-fenced write. Lives in its
 * own module (rather than in settings-io) because it depends on both siblings;
 * the store seam, the fencing and the retry rule are the same as everywhere
 * else in this package.
 */
import { type ReasoningEfforts } from './efforts.ts';
import { type LlmModelEntry, type SettingsStore } from './settings-io.ts';
/** The parts of one model a Save may commit; an absent part is left untouched. */
export interface ModelSaveParts {
    /** The mapping to replace (only offered levels); omitted leaves the stored mapping as-is. An empty mapping clears it. */
    efforts?: ReasoningEfforts;
    /** The contextWindow to store (explicit overwrite); omitted leaves the stored value as-is. `null` clears it. */
    contextWindow?: number | null;
    /** The `input` modality list to store (explicit overwrite); omitted leaves the stored list as-is. */
    input?: string[];
}
/** The outcome of planning one model's combined save. */
export interface ModelSavePlanResult {
    /** The next models list (a copy; input is never mutated). */
    models: LlmModelEntry[];
    /** Whether a write is needed at all; false means every provided part already matches. */
    changed: boolean;
}
/**
 * Plan one model's combined save without touching the store. Each provided part
 * is planned in turn against the running models list, so an absent model ends
 * up as a single merged entry. `changed` is false only when every provided part
 * already matches, so a no-op Save does not churn the revision.
 * @param models - the route's current models list.
 * @param modelId - the model to edit.
 * @param parts - which fields to commit; at least one is expected by callers.
 */
export declare function planModelSave(models: readonly LlmModelEntry[], modelId: string, parts: ModelSaveParts): ModelSavePlanResult;
/**
 * Write one model's combined save through the store with revision fencing.
 * Reads the section, plans the write, and persists it; on a single
 * `SettingsConflictError` it re-reads and retries once, then gives up. A route
 * that is absent from the section, or a save where every part already matches,
 * is skipped quietly. Any other error — including a second conflict or a schema
 * rejection — propagates.
 * @param store - the injected settings seam.
 * @param routeId - the provider route key to write under.
 * @param modelId - the model to edit.
 * @param parts - which fields to commit.
 */
export declare function persistModelSave(store: SettingsStore, routeId: string, modelId: string, parts: ModelSaveParts): Promise<void>;
