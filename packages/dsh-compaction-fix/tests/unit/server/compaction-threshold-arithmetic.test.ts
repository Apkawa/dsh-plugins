import { describe, expect, it } from 'vitest'

/**
 * Fixture-based verification of the compaction threshold arithmetic for the
 * values this plugin injects (headroomTokens 8192 / maxTokens 16384, see
 * `patches/preset-standard.patch.yml`) on the user's 100K context window, and
 * documentation of how the pristine upstream defaults break that window.
 *
 * The threshold formula is transcribed VERBATIM from
 * `@deepseek-ai/dsh-compaction-basic` `lib/index.js` — `resolveCompactSpec`
 * (L124-132 in 0.2.1-rc.5; L155-180 in 0.3.0-rc.4; the formula and defaults
 * are identical in both versions, verified in research.md sections
 * "dsh 0.2.1" and "dsh 0.3.0-rc.4"):
 *
 *   messageBudget  = contextWindow - reservedCompletionTokens
 *   pressureBudget = messageBudget - headroomTokens
 *   threshold      = floor(min(contextWindow * thresholdRatio, pressureBudget))
 *
 * plus the two budget-exhaustion guards that raise `TargetPressureConfigError`
 * (messageBudget <= 0 at L129; pressureBudget <= 0 at L131).
 *
 * Trade-off: the upstream package is NOT resolvable from this package without
 * adding a dependency (frozen installs forbid it — the pnpm farm copy sits
 * under the workspace root `node_modules/.pnpm/` and is not linked into this
 * package), and `resolveCompactSpec` is not part of the package's runtime
 * exports anyway (the root export is `BasicCompactionEngine`). So instead of
 * re-testing upstream logic (repo principle: don't duplicate logic into
 * tests), these tests verify the arithmetic OUTCOME of the injected fixture
 * values against the documented formula — i.e. what threshold the fix values
 * produce, and why the pristine defaults do not.
 */

/** Mirrors the upstream error class for the budget-exhaustion guards. */
class TargetPressureConfigError extends Error {}

/** Inputs of the upstream threshold formula (policy fields + capacity + reservation). */
interface ThresholdInputs {
  /** Adapter-declared capacity (`info.context.contextWindow`), e.g. 100000. */
  contextWindow: number
  /** Policy `thresholdRatio`; upstream default 0.8. */
  thresholdRatio: number
  /** Policy `headroomTokens`; upstream default 65536 (absolute). */
  headroomTokens: number
  /** Session request maxTokens ?? adapter defaultMaxTokens ?? 0. */
  reservedCompletionTokens: number
}

/**
 * Verbatim transcription of `resolveCompactSpec`'s budget math and its two
 * guards (see the module doc-comment for the source citation). Returns the
 * threshold token count; throws when a budget is exhausted, exactly like the
 * upstream `TargetPressureConfigError` guards.
 */
function resolveThresholdTokens(inputs: ThresholdInputs): number {
  const messageBudgetTokens = inputs.contextWindow - inputs.reservedCompletionTokens
  if (messageBudgetTokens <= 0) {
    throw new TargetPressureConfigError(
      `reserves ${inputs.reservedCompletionTokens} completion tokens of its ${inputs.contextWindow}-token context window, leaving no message budget`,
    )
  }
  const pressureBudgetTokens = messageBudgetTokens - inputs.headroomTokens
  if (pressureBudgetTokens <= 0) {
    throw new TargetPressureConfigError(
      `reserves ${inputs.reservedCompletionTokens} completion tokens and ${inputs.headroomTokens} headroom tokens of its ${inputs.contextWindow}-token context window, leaving no pressure budget`,
    )
  }
  return Math.floor(Math.min(inputs.contextWindow * inputs.thresholdRatio, pressureBudgetTokens))
}

/** The values this plugin injects into the nested compaction-basic row. */
const INJECTED_HEADROOM_TOKENS = 8192

/** Upstream code default `headroomTokens` (pristine preset ships no config block). */
const PRISTINE_HEADROOM_TOKENS = 65536

/** Upstream default `thresholdRatio` (unchanged in both 0.2.1 and 0.3.0-rc.4). */
const DEFAULT_THRESHOLD_RATIO = 0.8

/** pi-ai adapter `defaultMaxTokens`: 32768 in 0.2.1-rc.5, 128000 in 0.3.0-rc.4. */
const PI_AI_DEFAULT_MAX_TOKENS_021 = 32768
const PI_AI_DEFAULT_MAX_TOKENS_030 = 128000

/** The user's cataloged context window (profile patch sets `contextWindow: 100000`). */
const USER_CONTEXT_WINDOW = 100000

/** A larger window where the ratio term, not the absolute headroom, binds. */
const LARGE_CONTEXT_WINDOW = 262144

describe('compaction threshold arithmetic on the 100K window', () => {
  it('produces a ~59K threshold with the injected headroom values', () => {
    const threshold = resolveThresholdTokens({
      contextWindow: USER_CONTEXT_WINDOW,
      thresholdRatio: DEFAULT_THRESHOLD_RATIO,
      headroomTokens: INJECTED_HEADROOM_TOKENS,
      reservedCompletionTokens: PI_AI_DEFAULT_MAX_TOKENS_021,
    })
    // min(0.8 * 100000, 100000 - 32768 - 8192) = min(80000, 59040) = 59040 (~59% fill).
    expect(threshold).toBe(59040)
    expect(threshold).toBeGreaterThanOrEqual(USER_CONTEXT_WINDOW / 2)
  })

  it('documents the pristine-default bug: 65536 headroom collapses the threshold to 1696', () => {
    const threshold = resolveThresholdTokens({
      contextWindow: USER_CONTEXT_WINDOW,
      thresholdRatio: DEFAULT_THRESHOLD_RATIO,
      headroomTokens: PRISTINE_HEADROOM_TOKENS,
      reservedCompletionTokens: PI_AI_DEFAULT_MAX_TOKENS_021,
    })
    // min(80000, 100000 - 32768 - 65536) = min(80000, 1696) = 1696 (~1.7% fill).
    // The absolute 65536 headroom (sized for a 1M window) is the binding
    // constraint on any window below ~328K tokens — this is what the plugin
    // fixes by restating the row with headroomTokens: 8192.
    expect(threshold).toBe(1696)
    expect(threshold).toBeLessThan(USER_CONTEXT_WINDOW / 20)
  })

  it('keeps reserved + headroom well under the window for the injected values', () => {
    // No TargetPressureConfigError condition: the message and pressure budgets
    // stay strictly positive with a healthy margin (40960 spare tokens).
    expect(PI_AI_DEFAULT_MAX_TOKENS_021 + INJECTED_HEADROOM_TOKENS).toBeLessThan(USER_CONTEXT_WINDOW)
    expect(USER_CONTEXT_WINDOW - PI_AI_DEFAULT_MAX_TOKENS_021 - INJECTED_HEADROOM_TOKENS).toBeGreaterThan(0)
  })

  it('fires the upstream guard for the 0.3.x hazard case (reserved 128000 > 100K window)', () => {
    // 0.3.0-rc.4 raised pi-ai's default maxTokens to 128000; on a cataloged
    // 100K window the reserved tokens exceed the whole window, so upstream
    // fails loudly instead of silently misfiring. Our injected values do not
    // trip this guard (previous test), so the fix stays safe on 0.3.x.
    expect(() =>
      resolveThresholdTokens({
        contextWindow: USER_CONTEXT_WINDOW,
        thresholdRatio: DEFAULT_THRESHOLD_RATIO,
        headroomTokens: INJECTED_HEADROOM_TOKENS,
        reservedCompletionTokens: PI_AI_DEFAULT_MAX_TOKENS_030,
      }),
    ).toThrow(TargetPressureConfigError)
  })
})

describe('compaction threshold arithmetic on larger windows', () => {
  it('keeps the ratio term binding at 262144 with the injected values', () => {
    const threshold = resolveThresholdTokens({
      contextWindow: LARGE_CONTEXT_WINDOW,
      thresholdRatio: DEFAULT_THRESHOLD_RATIO,
      headroomTokens: INJECTED_HEADROOM_TOKENS,
      reservedCompletionTokens: PI_AI_DEFAULT_MAX_TOKENS_021,
    })
    // min(0.8 * 262144, 262144 - 32768 - 8192) = min(209715.2, 221184) = 209715:
    // the ratio term binds again, so the injected headroom does not distort
    // large windows (ratio-bound behavior preserved).
    expect(threshold).toBe(209715)
    expect(threshold).toBeLessThan(LARGE_CONTEXT_WINDOW * DEFAULT_THRESHOLD_RATIO + 1)
  })
})