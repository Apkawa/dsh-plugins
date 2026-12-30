import { describe, expect, it } from 'vitest'
import { mountedCompactionConfigLine, referenceThresholdTokens } from '../../../src/index.ts'

/**
 * Unit tests for the exported observable formatting logic. The reference
 * threshold mirrors the binding term of the compaction-basic budget math on
 * the user's 100K window (see `compaction-threshold-arithmetic.test.ts` for
 * the full upstream formula and the pristine-default hazard): the observable
 * reports `floor(min(W × thresholdRatio, W − headroomTokens))` at a fixed
 * W = 100000, echoing the MOUNTED engine config rather than fix constants.
 */

describe('referenceThresholdTokens', () => {
  it('reports the fixed config threshold (ratio term binds)', () => {
    // min(100000 × 0.8, 100000 − 8192) = min(80000, 91808) = 80000.
    expect(referenceThresholdTokens(0.8, 8192)).toBe(80000)
  })

  it('reports the pristine-headroom threshold (headroom term binds)', () => {
    // The upstream default headroom collapses the threshold on a 100K window:
    // min(100000 × 0.8, 100000 − 65536) = min(80000, 34464) = 34464.
    expect(referenceThresholdTokens(0.8, 65536)).toBe(34464)
  })

  it('handles a headroom large enough to drive the threshold to zero', () => {
    // headroom ≥ W makes W − headroom ≤ 0; the observable still reports the
    // floor of the binding (non-positive) term rather than throwing.
    expect(referenceThresholdTokens(0.8, 100000)).toBe(0)
    expect(referenceThresholdTokens(0.8, 120000)).toBe(-20000)
  })

  it('floors a fractional ratio product', () => {
    // 100000 × 0.3333 = 33330 (integer here); 0.800001 × 100000 = 80000.1 → 80000.
    expect(referenceThresholdTokens(0.3333, 8192)).toBe(33330)
    expect(referenceThresholdTokens(0.800001, 8192)).toBe(80000)
  })
})

describe('mountedCompactionConfigLine', () => {
  it('formats the fixed config as the e2e-asserted line', () => {
    const line = mountedCompactionConfigLine({ thresholdRatio: 0.8, headroomTokens: 8192, maxTokens: 32768 })
    expect(line).toBe('compaction-fix: mounted compaction config: headroom=8192 max=32768 threshold=80000')
  })

  it('formats a pristine (unfixed) config as a distinct line', () => {
    // A patch that failed to land reads back with the upstream defaults; the
    // line differs from the fixed one, which is what makes the e2e assertion
    // meaningful (the deviation is the evidence).
    const line = mountedCompactionConfigLine({ thresholdRatio: 0.8, headroomTokens: 65536, maxTokens: 65536 })
    expect(line).toBe('compaction-fix: mounted compaction config: headroom=65536 max=65536 threshold=34464')
  })
})