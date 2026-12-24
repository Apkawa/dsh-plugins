/**
 * Reading and writing a model's `reasoningEfforts` in the `llm-pi-ai` section.
 * Sibling of {@link settings-io} — the same injected {@link SettingsStore} seam,
 * the same revision-fenced write — but for the per-model reasoning mapping the
 * v2 settings section edits. Unlike contextWindow (an autofill that respects a
 * user override), an `reasoningEfforts` edit is always deliberate: the section
 * shows the current mapping and Save writes exactly what it holds.
 *
 * The module stays pure: it plans against the read value, validates against
 * dsh's rules, and persists through the store; orchestration never touches the
 * dsh settings seam directly (SOLID).
 */
import { type LlmModelEntry, type SettingsStore } from './settings-io.ts';
/** The thinking levels dsh offers, in escalation order (mirrors `llm-pi-ai` catalog). */
export declare const THINKING_LEVELS: readonly ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
/** One offered thinking level. */
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
/**
 * A level → wire-value mapping: the on-disk `reasoningEfforts` shape. Only the
 * levels a model offers are present; absent levels are pinned unsupported by dsh.
 * A value of `null` is legal only for `off` (the "send nothing" option).
 */
export type ReasoningEfforts = Partial<Record<ThinkingLevel, string | null>>;
/** The outcome of planning one model's reasoningEfforts write. */
export interface EffortsPlanResult {
    /** The next models list (a copy; input is never mutated). */
    models: LlmModelEntry[];
    /** Whether a write is needed at all; false means the mapping is already identical. */
    changed: boolean;
}
/**
 * Plan how one model's `reasoningEfforts` changes, without touching the store.
 * A model absent from the list is created as `{ id, reasoningEfforts }`; an
 * existing entry has its mapping replaced (an explicit edit always wins); a
 * sibling field (name, contextWindow, …) and every other model are preserved.
 * `changed` is false when the target already carries an identical mapping, so a
 * no-op Save does not churn the revision. An empty mapping is the clear: it
 * writes dsh's explicit non-reasoning spelling (`reasoningEfforts: false`).
 * @param models - the route's current models list.
 * @param modelId - the model to edit.
 * @param efforts - the mapping the section holds (only offered levels; empty = clear).
 */
export declare function planReasoningWrite(models: readonly LlmModelEntry[], modelId: string, efforts: ReasoningEfforts): EffortsPlanResult;
/**
 * Validate an efforts mapping against dsh's resolution rules. Returns one error
 * string per problem; an empty array means the mapping is acceptable. Mirrors
 * `llm-pi-ai`'s `resolveModelReasoning`: at least one thinking level beyond
 * `off`; a `null` wire value only for `off`; no empty-string wire values. An
 * empty mapping is legal on its own — it is the clear (a deliberate
 * non-reasoning model, stored as `reasoningEfforts: false`).
 * @param efforts - the mapping to judge (only offered levels present; empty = clear).
 */
export declare function validateEfforts(efforts: ReasoningEfforts): string[];
/**
 * Write one model's `reasoningEfforts` through the store with revision fencing.
 * Reads the section, plans the write, and persists it; on a single
 * `SettingsConflictError` it re-reads and retries once, then gives up. A route
 * that is absent from the section, or a mapping already held identical, is
 * skipped quietly. Any other error — including a second conflict or a schema
 * rejection — propagates.
 * @param store - the injected settings seam.
 * @param routeId - the provider route key to write under.
 * @param modelId - the model to edit.
 * @param efforts - the mapping to set (only offered levels).
 */
export declare function persistReasoning(store: SettingsStore, routeId: string, modelId: string, efforts: ReasoningEfforts): Promise<void>;
