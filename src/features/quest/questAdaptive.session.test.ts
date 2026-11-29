import { describe, expect, it } from 'vitest'

import type { QuestState } from './questTypes'
import {
  DEFAULT_LEVEL_CAP,
  MAX_QUESTIONS,
  MAX_SECONDS,
  MIN_QUESTIONS,
  QUEST_MODE_LEVEL_CAP,
} from './questTypes'
import { computeNextState, shouldEndSession } from './questAdaptive'

/**
 * Whole-session runs: `computeNextState` chained answer by answer into
 * `shouldEndSession`, the way `useQuestSession` drives them. The single-step
 * rules are pinned in `questAdaptive.test.ts`; this file asserts what a
 * SEQUENCE of answers does. (End-on-a-win's bonus round lives inside the hook,
 * not in this pure layer, so it is not covered here.)
 */

function start(overrides: Partial<QuestState> = {}): QuestState {
  return {
    currentLevel: 2,
    consecutiveCorrect: 0,
    consecutiveWrong: 0,
    levelDownsInARow: 0,
    wrongAtFloor: 0,
    totalQuestions: 0,
    totalCorrect: 0,
    questionsThisLevel: 0,
    startedAt: '2026-11-29T10:00:00.000Z',
    elapsedSeconds: 0,
    ...overrides,
  }
}

interface Run {
  final: QuestState
  /** 1-based question number the session ended after, or null if it never did. */
  endedAfter: number | null
  timedOut: boolean
  levels: number[]
}

/** Answer until the session ends or the answers run out. */
function play(
  answers: boolean[],
  initial: QuestState = start(),
  opts: { cap?: number; secondsPerAnswer?: number } = {},
): Run {
  let state = initial
  const levels: number[] = []
  for (let i = 0; i < answers.length; i++) {
    state = computeNextState(state, answers[i], opts.cap)
    state = { ...state, elapsedSeconds: state.elapsedSeconds + (opts.secondsPerAnswer ?? 10) }
    levels.push(state.currentLevel)
    const { end, timedOut } = shouldEndSession(state)
    if (end) return { final: state, endedAfter: i + 1, timedOut, levels }
  }
  return { final: state, endedAfter: null, timedOut: false, levels }
}

/** Every true/false sequence of length n. */
function allSequences(n: number): boolean[][] {
  const out: boolean[][] = []
  for (let mask = 0; mask < 1 << n; mask++) {
    out.push(Array.from({ length: n }, (_, i) => Boolean(mask & (1 << i))))
  }
  return out
}

describe('quest session — a full correct run', () => {
  it('levels up once after three right, and ends at the question cap', () => {
    const run = play([true, true, true, true, true, true])
    expect(run.endedAfter).toBe(MAX_QUESTIONS)
    expect(run.timedOut).toBe(false)
    expect(run.levels).toEqual([2, 2, 3, 3, 3])
    expect(run.final.totalCorrect).toBe(5)
    expect(run.final.totalQuestions).toBe(5)
  })

  it('never climbs past the mode cap even when starting on it', () => {
    const cap = QUEST_MODE_LEVEL_CAP.comprehension
    const run = play(Array(5).fill(true), start({ currentLevel: cap }), { cap })
    expect(run.levels.every((l) => l === cap)).toBe(true)
  })
})

describe('quest session — a full wrong run', () => {
  it('steps down every second miss and stops at the floor', () => {
    const run = play(Array(5).fill(false), start({ currentLevel: 3 }))
    expect(run.levels).toEqual([3, 2, 2, 1, 1])
    expect(run.final.levelDownsInARow).toBe(2)
    expect(run.endedAfter).toBe(MAX_QUESTIONS)
    expect(run.final.totalCorrect).toBe(0)
  })

  it('does not end on frustration before the minimum, even at two level-downs in a row', () => {
    let state = start({ currentLevel: 3 })
    for (let i = 0; i < 4; i++) state = computeNextState(state, false)
    expect(state.levelDownsInARow).toBe(2)
    expect(state.totalQuestions).toBeLessThan(MIN_QUESTIONS)
    expect(shouldEndSession(state).end).toBe(false)
  })

  it('a single right answer breaks the level-down run', () => {
    const run = play([false, false, true, false, false], start({ currentLevel: 4 }))
    // Down at q2 (4→3), right at q3 resets the streak, down again at q5 (3→2).
    expect(run.levels).toEqual([4, 3, 3, 3, 2])
    expect(run.final.levelDownsInARow).toBe(1)
  })
})

describe('quest session — the clock', () => {
  it('a timeout ends the session early, before the minimum, and says so', () => {
    const run = play(Array(5).fill(true), start(), { secondsPerAnswer: MAX_SECONDS / 2 })
    expect(run.endedAfter).toBe(2)
    expect(run.timedOut).toBe(true)
  })

  it('one second short of the limit does not end the session', () => {
    const state = start({ totalQuestions: 1, elapsedSeconds: MAX_SECONDS - 1 })
    expect(shouldEndSession(state)).toEqual({ end: false, timedOut: false })
  })
})

describe('quest session — properties over every 5-answer sequence', () => {
  const sequences = allSequences(MAX_QUESTIONS)

  it('covers all 32 sequences', () => {
    expect(sequences).toHaveLength(2 ** MAX_QUESTIONS)
  })

  it('the level always stays within [1, cap]', () => {
    for (const startLevel of [1, 2, 5, DEFAULT_LEVEL_CAP]) {
      for (const seq of sequences) {
        const run = play(seq, start({ currentLevel: startLevel }))
        for (const l of run.levels) {
          expect(l).toBeGreaterThanOrEqual(1)
          expect(l).toBeLessThanOrEqual(DEFAULT_LEVEL_CAP)
        }
      }
    }
  })

  it('the level moves by at most one per answer', () => {
    for (const seq of sequences) {
      const run = play(seq)
      const path = [2, ...run.levels]
      for (let i = 1; i < path.length; i++) {
        expect(Math.abs(path[i] - path[i - 1])).toBeLessThanOrEqual(1)
      }
    }
  })

  it('totals agree with the answers given', () => {
    for (const seq of sequences) {
      const run = play(seq)
      const asked = run.endedAfter ?? seq.length
      expect(run.final.totalQuestions).toBe(asked)
      expect(run.final.totalCorrect).toBe(seq.slice(0, asked).filter(Boolean).length)
    }
  })

  /**
   * Characterization, not a design claim: MIN_QUESTIONS equals MAX_QUESTIONS,
   * so the frustration and floor-escape rules in `shouldEndSession` cannot end
   * a session before the question cap does. Every untimed run is exactly five
   * questions. If the two constants are separated, this test is expected to
   * fail and should be rewritten to pin the new early-exit behaviour.
   */
  it('without a timeout, every run ends exactly at the question cap', () => {
    expect(MIN_QUESTIONS).toBe(MAX_QUESTIONS)
    for (const startLevel of [1, 3]) {
      for (const seq of sequences) {
        const run = play(seq, start({ currentLevel: startLevel }))
        expect(run.endedAfter).toBe(MAX_QUESTIONS)
        expect(run.timedOut).toBe(false)
      }
    }
  })
})
