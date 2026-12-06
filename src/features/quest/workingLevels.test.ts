import { describe, expect, it } from 'vitest'

import type { SkillSnapshot, WorkingLevel, EvaluationFinding } from '../../core/types/evaluation'
import type { SessionQuestion } from './questTypes'
import {
  computeStartLevel,
  computeWorkingLevelFromSession,
  deriveWorkingLevelFromEvaluation,
  deriveMathWorkingLevelFromScan,
  derivePhonicsWorkingLevelFromScan,
  deriveReadingWorkingLevelFromScan,
  canOverwriteWorkingLevel,
  manualOverrideHolds,
  sessionHighWaterLevel,
  computeQuestActivityMarker,
  computeWritingLevelFromSpellingQuestions,
  deriveSpellingFindings,
  computeSentenceLevelFromQuestions,
  deriveSentenceFindings,
} from './workingLevels'

// ── Helpers ─────────────────────────────────────────────────────

function makeQuestion(overrides: Partial<SessionQuestion> = {}): SessionQuestion {
  return {
    id: `q_${Math.random().toString(36).slice(2)}`,
    type: 'multiple-choice',
    level: 2,
    skill: 'phonics.cvc',
    prompt: 'What sound?',
    options: ['a', 'b', 'c'],
    correctAnswer: 'a',
    childAnswer: 'a',
    correct: true,
    responseTimeMs: 2000,
    timestamp: new Date().toISOString(),
    ...overrides,
  }
}

function makeQuestions(specs: Array<{ level: number; correct: boolean; skipped?: boolean; flaggedAsError?: boolean }>): SessionQuestion[] {
  return specs.map((s) =>
    makeQuestion({
      level: s.level,
      correct: s.correct,
      childAnswer: s.correct ? 'a' : 'b',
      skipped: s.skipped,
      flaggedAsError: s.flaggedAsError,
    }),
  )
}

function makeWorkingLevel(overrides: Partial<WorkingLevel> = {}): WorkingLevel {
  return {
    level: 3,
    updatedAt: new Date().toISOString(),
    source: 'quest',
    evidence: 'test',
    ...overrides,
  }
}

// ── canOverwriteWorkingLevel ──────────────────────────────────
//
// The proposal a quest makes is used throughout the manual-pin cases below, so
// those assertions weigh the pin and nothing else — exactly as they did before
// the UX-382 direction rule existed.

const questProposal = makeWorkingLevel({ source: 'quest', level: 4 })

describe('canOverwriteWorkingLevel', () => {
  it('allows overwrite when no current level exists', () => {
    expect(canOverwriteWorkingLevel(undefined, questProposal)).toBe(true)
  })

  it('allows overwrite when source is quest', () => {
    expect(canOverwriteWorkingLevel(makeWorkingLevel({ source: 'quest' }), questProposal)).toBe(true)
  })

  it('allows overwrite when source is evaluation', () => {
    expect(canOverwriteWorkingLevel(makeWorkingLevel({ source: 'evaluation' }), questProposal)).toBe(true)
  })

  it('allows overwrite when source is curriculum', () => {
    expect(canOverwriteWorkingLevel(makeWorkingLevel({ source: 'curriculum' }), questProposal)).toBe(true)
  })

  it('blocks overwrite when source is manual and within 48 hours', () => {
    const recent = new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString() // 1 hour ago
    expect(
      canOverwriteWorkingLevel(makeWorkingLevel({ source: 'manual', updatedAt: recent }), questProposal),
    ).toBe(false)
  })

  it('allows overwrite when source is manual but older than 48 hours', () => {
    const old = new Date(Date.now() - 49 * 60 * 60 * 1000).toISOString() // 49 hours ago
    expect(
      canOverwriteWorkingLevel(makeWorkingLevel({ source: 'manual', updatedAt: old }), questProposal),
    ).toBe(true)
  })
})

// ── UX-382: a scan never lowers a level ───────────────────────

describe('canOverwriteWorkingLevel — direction (UX-382)', () => {
  const scanAt = (level: number) =>
    makeWorkingLevel({ source: 'curriculum', level, evidence: `Scanned Something Lesson ${level}` })

  it('refuses a curriculum-sourced write that would LOWER the level', () => {
    // The reported defect, in one line: phonics 5 standing, a handwriting page
    // read as phonics lesson 35 proposing 2.
    const standing = makeWorkingLevel({ source: 'curriculum', level: 5 })
    expect(canOverwriteWorkingLevel(standing, scanAt(2))).toBe(false)
  })

  it('refuses a curriculum-sourced write at the SAME level', () => {
    expect(canOverwriteWorkingLevel(makeWorkingLevel({ level: 3 }), scanAt(3))).toBe(false)
  })

  it('allows a curriculum-sourced write that RAISES the level', () => {
    expect(canOverwriteWorkingLevel(makeWorkingLevel({ level: 3 }), scanAt(4))).toBe(true)
  })

  it('allows a curriculum-sourced write into an empty slot', () => {
    expect(canOverwriteWorkingLevel(undefined, scanAt(2))).toBe(true)
  })

  it('refuses a scan even into a level a scan itself wrote', () => {
    expect(canOverwriteWorkingLevel(scanAt(5), scanAt(2))).toBe(false)
  })

  it('still lets a quest, an evaluation and the manual stepper move a level DOWN', () => {
    const standing = makeWorkingLevel({ level: 5, source: 'curriculum' })
    for (const source of ['quest', 'evaluation', 'manual'] as const) {
      expect(canOverwriteWorkingLevel(standing, makeWorkingLevel({ level: 2, source }))).toBe(true)
    }
  })

  it('the manual pin still outranks a raise', () => {
    const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const pinned = makeWorkingLevel({ source: 'manual', level: 3, updatedAt: recent })
    expect(canOverwriteWorkingLevel(pinned, scanAt(6))).toBe(false)
  })
})

// ── manualOverrideHolds ───────────────────────────────────────

describe('manualOverrideHolds', () => {
  it('is false with no level, and for every non-manual source', () => {
    expect(manualOverrideHolds(undefined)).toBe(false)
    for (const source of ['quest', 'evaluation', 'curriculum'] as const) {
      expect(manualOverrideHolds(makeWorkingLevel({ source }))).toBe(false)
    }
  })

  it('holds for 48 hours after a manual write and not beyond', () => {
    const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const old = new Date(Date.now() - 49 * 60 * 60 * 1000).toISOString()
    expect(manualOverrideHolds(makeWorkingLevel({ source: 'manual', updatedAt: recent }))).toBe(true)
    expect(manualOverrideHolds(makeWorkingLevel({ source: 'manual', updatedAt: old }))).toBe(false)
  })
})

// ── UX-382 positive control: the ladders' own numbers are UNCHANGED ──
//
// The direction rule changes only WHETHER a curriculum-sourced level lands. It
// computes nothing. These pin every band boundary of all three scan ladders, so
// a change to any derived number fails here rather than in production.

describe('scan ladders — the numbers this change does not touch', () => {
  const phonicsAt = (lesson: number) =>
    derivePhonicsWorkingLevelFromScan(lesson, 'Book')?.level ?? null
  const mathAt = (lesson: number) => deriveMathWorkingLevelFromScan(lesson, 'Book')?.level ?? null
  const readingAt = (lesson: number) =>
    deriveReadingWorkingLevelFromScan(lesson, 'Book')?.level ?? null

  it('phonics: 20/40/60/80/100/120/140 band boundaries', () => {
    expect([1, 20, 21, 40, 41, 60, 61, 80, 81, 100, 101, 120, 121, 140, 141].map(phonicsAt)).toEqual(
      [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8],
    )
    // The reported case: lesson 35 of anything reads as phonics level 2.
    expect(phonicsAt(35)).toBe(2)
  })

  it('math: 30/60/90/120/150 band boundaries', () => {
    expect([1, 30, 31, 60, 61, 90, 91, 120, 121, 150, 151].map(mathAt)).toEqual(
      [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6],
    )
  })

  it('reading: 25/50/75/100 band boundaries', () => {
    expect([1, 25, 26, 50, 51, 75, 76, 100, 101].map(readingAt)).toEqual([1, 1, 3, 3, 4, 4, 5, 5, 6])
  })

  it('a missing or non-positive lesson number derives nothing, on all three', () => {
    for (const lesson of [null, undefined, 0, -1]) {
      expect(derivePhonicsWorkingLevelFromScan(lesson, 'Book')).toBeNull()
      expect(deriveMathWorkingLevelFromScan(lesson, 'Book')).toBeNull()
      expect(deriveReadingWorkingLevelFromScan(lesson, 'Book')).toBeNull()
    }
  })
})

// ── computeStartLevel ─────────────────────────────────────────

describe('computeStartLevel', () => {
  it('uses workingLevel when present', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: { phonics: makeWorkingLevel({ level: 5 }) },
    }
    expect(computeStartLevel(snapshot, 'phonics')).toBe(5)
  })

  it('falls back to curriculum data when workingLevel absent', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: {},
    }
    expect(computeStartLevel(snapshot, 'phonics', { level: 6 })).toBe(6)
  })

  it('falls back to Level 2 when both absent', () => {
    expect(computeStartLevel(null, 'phonics')).toBe(2)
    expect(computeStartLevel(undefined, 'phonics')).toBe(2)
    expect(computeStartLevel({ workingLevels: {} }, 'phonics')).toBe(2)
  })

  it('caps the result at the mode ceiling even if workingLevel is higher', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: { comprehension: makeWorkingLevel({ level: 10 }) },
    }
    // comprehension cap is 6
    expect(computeStartLevel(snapshot, 'comprehension')).toBe(6)
  })

  it('caps math at 8 (FEAT-08 math slice — raised from 6)', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: { math: makeWorkingLevel({ level: 10 }) },
    }
    expect(computeStartLevel(snapshot, 'math')).toBe(8)
  })

  it('starts at the new top math bands (L7/L8) without clamping down', () => {
    expect(
      computeStartLevel({ workingLevels: { math: makeWorkingLevel({ level: 7 }) } }, 'math'),
    ).toBe(7)
    expect(
      computeStartLevel({ workingLevels: { math: makeWorkingLevel({ level: 8 }) } }, 'math'),
    ).toBe(8)
  })

  it('behavior-preserving: a child mid-progression (L1-6) sees no shift', () => {
    for (let level = 1; level <= 6; level++) {
      expect(
        computeStartLevel({ workingLevels: { math: makeWorkingLevel({ level }) } }, 'math'),
      ).toBe(level)
    }
  })

  it('different quest modes use different working levels', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: {
        phonics: makeWorkingLevel({ level: 4 }),
        comprehension: makeWorkingLevel({ level: 3 }),
        math: makeWorkingLevel({ level: 5 }),
      },
    }
    expect(computeStartLevel(snapshot, 'phonics')).toBe(4)
    expect(computeStartLevel(snapshot, 'comprehension')).toBe(3)
    expect(computeStartLevel(snapshot, 'math')).toBe(5)
  })

  it('prefers workingLevel over curriculum hint', () => {
    const snapshot: Pick<SkillSnapshot, 'workingLevels'> = {
      workingLevels: { phonics: makeWorkingLevel({ level: 3 }) },
    }
    expect(computeStartLevel(snapshot, 'phonics', { level: 7 })).toBe(3)
  })

  it('handles undefined questMode gracefully', () => {
    expect(computeStartLevel(null, undefined)).toBe(2)
  })
})

// ── computeWorkingLevelFromSession ────────────────────────────

describe('computeWorkingLevelFromSession', () => {
  it('stable ceiling at Level 5 with 3 correct → working level = 5', () => {
    const questions = makeQuestions([
      { level: 3, correct: true },
      { level: 3, correct: true },
      { level: 4, correct: true },
      { level: 4, correct: true },
      { level: 5, correct: true },
      { level: 5, correct: true },
      { level: 5, correct: true },
    ])
    const result = computeWorkingLevelFromSession(questions, 5, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(5)
    expect(result!.source).toBe('quest')
  })

  it('got 4 correct at Level 6 but ended at Level 4 (frustration drop) → working level = 4', () => {
    const questions = makeQuestions([
      { level: 5, correct: true },
      { level: 5, correct: true },
      { level: 6, correct: true },
      { level: 6, correct: true },
      { level: 6, correct: true },
      { level: 6, correct: true },
      // then crashed
      { level: 5, correct: false },
      { level: 4, correct: false },
    ])
    // Session ended at level 4 after frustration
    const result = computeWorkingLevelFromSession(questions, 4, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
  })

  it('no level has 2+ correct, ended at Level 3 → working level = 2 (gentle downstep)', () => {
    const questions = makeQuestions([
      { level: 2, correct: true },
      { level: 2, correct: false },
      { level: 3, correct: true },
      { level: 3, correct: false },
      { level: 3, correct: false },
    ])
    const result = computeWorkingLevelFromSession(questions, 3, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2) // 3 - 1 = 2
  })

  it('short session (3 questions, no clear pattern) → returns null (don\'t update)', () => {
    const questions = makeQuestions([
      { level: 2, correct: true },
      { level: 2, correct: false },
      { level: 2, correct: true },
    ])
    const result = computeWorkingLevelFromSession(questions, 2, 'phonics')
    expect(result).toBeNull()
  })

  it('Level 6 stable ceiling in comprehension → clamped to 6 (cap)', () => {
    const questions = makeQuestions([
      { level: 4, correct: true },
      { level: 4, correct: true },
      { level: 5, correct: true },
      { level: 5, correct: true },
      { level: 6, correct: true },
      { level: 6, correct: true },
      { level: 6, correct: true },
    ])
    const result = computeWorkingLevelFromSession(questions, 6, 'comprehension')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6) // capped at 6
  })

  it('never goes below 1', () => {
    const questions = makeQuestions([
      { level: 1, correct: false },
      { level: 1, correct: false },
      { level: 1, correct: false },
      { level: 1, correct: false },
      { level: 1, correct: false },
    ])
    // No stable ceiling, session ended at 1, downstep would be 0 → clamped to 1
    const result = computeWorkingLevelFromSession(questions, 1, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
  })

  it('hit level cap with 3+ correct → working level = cap (mastery)', () => {
    const questions = makeQuestions([
      { level: 7, correct: true },
      { level: 7, correct: true },
      { level: 8, correct: true },
      { level: 8, correct: true },
      { level: 8, correct: true },
    ])
    // phonics cap is 8
    const result = computeWorkingLevelFromSession(questions, 8, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(8)
  })

  it('skipped and flagged questions are excluded from count', () => {
    const questions = makeQuestions([
      { level: 2, correct: true },
      { level: 2, correct: true },
      { level: 2, correct: true, skipped: true }, // excluded
      { level: 3, correct: true, flaggedAsError: true }, // excluded
      { level: 3, correct: true },
      { level: 3, correct: false },
      { level: 3, correct: true },
    ])
    // After exclusions: 5 answered, level 2 has 2 correct, level 3 has 2 correct
    const result = computeWorkingLevelFromSession(questions, 3, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(3) // stable ceiling at 3, session ended at 3
  })

  it('evidence string contains session details', () => {
    const questions = makeQuestions([
      { level: 2, correct: true },
      { level: 2, correct: true },
      { level: 3, correct: true },
      { level: 3, correct: true },
      { level: 3, correct: false },
    ])
    const result = computeWorkingLevelFromSession(questions, 3, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('Level 3')
    expect(result!.evidence).toContain('4/5')
  })
})

// ── deriveWorkingLevelFromEvaluation ──────────────────────────

describe('deriveWorkingLevelFromEvaluation', () => {
  function makeFinding(overrides: Partial<EvaluationFinding>): EvaluationFinding {
    return {
      skill: 'phonics.cvc',
      status: 'mastered',
      evidence: 'Test evidence',
      testedAt: new Date().toISOString(),
      ...overrides,
    }
  }

  it('maps mastered phonics skills to levels', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'phonics.cvc.short-a', status: 'mastered' }), // L2
      makeFinding({ skill: 'phonics.cvce', status: 'mastered' }), // L5
      makeFinding({ skill: 'phonics.vowel-team', status: 'emerging' }), // not counted (emerging)
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(5)
    expect(result!.source).toBe('evaluation')
  })

  it('returns null when no relevant mastered findings', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'phonics.cvc', status: 'emerging' }),
      makeFinding({ skill: 'phonics.blends', status: 'not-yet' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'phonics')
    expect(result).toBeNull()
  })

  it('maps comprehension skills correctly', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'comprehension.inference', status: 'mastered' }), // L4
      makeFinding({ skill: 'comprehension.recall', status: 'mastered' }), // L1
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'comprehension')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
  })

  it('caps at mode ceiling', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'comprehension.synthesis', status: 'mastered' }), // L6
      makeFinding({ skill: 'comprehension.evaluation', status: 'mastered' }), // L6
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'comprehension')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('evidence includes mastered skill names', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'phonics.digraphs.ch', status: 'mastered' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'phonics')
    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('digraph')
  })

  // ── Math domain (G26) ──────────────────────────────────────

  it('math: maps mastered addition within 20 to level 2', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.addition.within-20', status: 'mastered' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2)
    expect(result!.source).toBe('evaluation')
  })

  it('math: picks highest mastered level from mixed findings (G26 ceiling rule)', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.addition.within-20', status: 'mastered' }), // L2
      makeFinding({ skill: 'math.subtraction.within-20', status: 'emerging' }), // L3 — not mastered
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2)
  })

  it('math: ignores struggling/not-yet findings (only mastered counts)', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.number-sense', status: 'mastered' }), // L1
      makeFinding({ skill: 'math.addition.within-20', status: 'not-yet' }), // L2 — not counted
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
  })

  it('math: caps at QUEST_MODE_LEVEL_CAP.math = 6', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.fractions.comparing', status: 'mastered' }), // L6
      makeFinding({ skill: 'math.measurement', status: 'mastered' }), // L6
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('math: returns null when no mastered math findings present', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.addition.within-20', status: 'emerging' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).toBeNull()
  })

  it('math: maps multiplication and division to level 5', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.multiplication.facts', status: 'mastered' }),
      makeFinding({ skill: 'math.division.basic', status: 'mastered' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(5)
  })

  // ── FEAT-08 math slice: new top bands (L7 larger subtraction, L8 times tables) ──

  it('math: maps multi-digit subtraction (regrouping) to level 7', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.multi-digit.subtraction', status: 'mastered' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(7)
  })

  it('math: maps times-table fluency to level 8', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.multiplication.tables', status: 'mastered' }),
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(8)
  })

  it('math: caps at the raised ceiling QUEST_MODE_LEVEL_CAP.math = 8', () => {
    const findings: EvaluationFinding[] = [
      makeFinding({ skill: 'math.multiplication.tables', status: 'mastered' }), // L8
      makeFinding({ skill: 'math.times-tables', status: 'mastered' }), // L8
    ]
    const result = deriveWorkingLevelFromEvaluation(findings, 'math')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(8)
  })

  it('behavior-preserving: existing L3/L4/L5 subtraction & multiplication tags are unchanged', () => {
    // The new L7/L8 tags must not steal levels from the original within-20 / two-digit /
    // singular times-table mappings (substring-collision guard).
    expect(
      deriveWorkingLevelFromEvaluation(
        [makeFinding({ skill: 'math.subtraction.within-20', status: 'mastered' })],
        'math',
      )!.level,
    ).toBe(3)
    expect(
      deriveWorkingLevelFromEvaluation(
        [makeFinding({ skill: 'math.two-digit.subtraction', status: 'mastered' })],
        'math',
      )!.level,
    ).toBe(4)
    expect(
      deriveWorkingLevelFromEvaluation(
        [makeFinding({ skill: 'math.multiplication.facts', status: 'mastered' })], // L5 intro
        'math',
      )!.level,
    ).toBe(5)
  })
})

// ── deriveMathWorkingLevelFromScan ────────────────────────────

describe('deriveMathWorkingLevelFromScan', () => {
  it('returns null for null lesson number', () => {
    expect(deriveMathWorkingLevelFromScan(null, 'GATB Math')).toBeNull()
  })

  it('returns null for zero lesson number', () => {
    expect(deriveMathWorkingLevelFromScan(0, 'GATB Math')).toBeNull()
  })

  it('maps lesson 1-30 to level 1', () => {
    const result = deriveMathWorkingLevelFromScan(15, 'GATB Math Level 1')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
    expect(result!.source).toBe('curriculum')
  })

  it('maps lesson 31-60 to level 2', () => {
    const result = deriveMathWorkingLevelFromScan(45, 'GATB Math Level 2')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2)
  })

  it('maps lesson 91-120 to level 4', () => {
    const result = deriveMathWorkingLevelFromScan(107, 'GATB Math Level 3')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
  })

  it('maps lesson 151+ to level 6 (capped at math ceiling)', () => {
    const result = deriveMathWorkingLevelFromScan(175, 'GATB Math Level 5')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('evidence includes curriculum name and lesson', () => {
    const result = deriveMathWorkingLevelFromScan(107, 'Good and the Beautiful Math')
    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('Good and the Beautiful Math')
    expect(result!.evidence).toContain('Lesson 107')
  })
})

// ── derivePhonicsWorkingLevelFromScan ─────────────────────────

describe('derivePhonicsWorkingLevelFromScan', () => {
  it('returns null for null lesson number', () => {
    expect(derivePhonicsWorkingLevelFromScan(null, 'GATB Phonics')).toBeNull()
  })

  it('returns null for zero lesson number', () => {
    expect(derivePhonicsWorkingLevelFromScan(0, 'GATB Phonics')).toBeNull()
  })

  it('maps lesson 1-20 to level 1 (letter sounds)', () => {
    const result = derivePhonicsWorkingLevelFromScan(10, 'GATB Language Arts Level K')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
    expect(result!.source).toBe('curriculum')
  })

  it('maps lesson 21-40 to level 2 (CVC)', () => {
    const result = derivePhonicsWorkingLevelFromScan(35, 'GATB Language Arts Level 1')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2)
  })

  it('maps lesson 41-60 to level 3 (blends)', () => {
    const result = derivePhonicsWorkingLevelFromScan(50, 'GATB Language Arts Level 1')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(3)
  })

  it('maps lesson 61-80 to level 4 (digraphs)', () => {
    const result = derivePhonicsWorkingLevelFromScan(75, 'GATB Language Arts Level 2')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
  })

  it('maps lesson 81-100 to level 5 (CVCe / silent-e)', () => {
    const result = derivePhonicsWorkingLevelFromScan(90, 'GATB Language Arts Level 2')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(5)
  })

  it('maps lesson 101-120 to level 6 (vowel teams)', () => {
    const result = derivePhonicsWorkingLevelFromScan(110, 'GATB Language Arts Level 3')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('maps lesson 121-140 to level 7 (diphthongs, r-controlled)', () => {
    const result = derivePhonicsWorkingLevelFromScan(130, 'GATB Language Arts Level 3')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(7)
  })

  it('maps lesson 141+ to level 8 (capped at phonics ceiling)', () => {
    const result = derivePhonicsWorkingLevelFromScan(160, 'GATB Language Arts Level 4')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(8)
  })

  it('does not exceed phonics level cap of 8', () => {
    const result = derivePhonicsWorkingLevelFromScan(200, 'GATB Language Arts Level 5')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(8)
  })

  it('evidence includes curriculum name and lesson', () => {
    const result = derivePhonicsWorkingLevelFromScan(75, 'Good and the Beautiful LA')
    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('Good and the Beautiful LA')
    expect(result!.evidence).toContain('Lesson 75')
  })
})

// ── deriveReadingWorkingLevelFromScan ─────────────────────────

describe('deriveReadingWorkingLevelFromScan', () => {
  it('returns null for null lesson number', () => {
    expect(deriveReadingWorkingLevelFromScan(null, 'Reading Comprehension')).toBeNull()
  })

  it('returns null for zero lesson number', () => {
    expect(deriveReadingWorkingLevelFromScan(0, 'Reading Comprehension')).toBeNull()
  })

  it('maps lesson 1-25 to level 1 (literal recall)', () => {
    const result = deriveReadingWorkingLevelFromScan(10, 'GATB Reading Level 1')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
    expect(result!.source).toBe('curriculum')
  })

  it('maps lesson 26-50 to level 3 (main idea, character)', () => {
    const result = deriveReadingWorkingLevelFromScan(40, 'GATB Reading Level 2')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(3)
  })

  it('maps lesson 51-75 to level 4 (inference)', () => {
    const result = deriveReadingWorkingLevelFromScan(60, 'GATB Reading Level 3')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
  })

  it('maps lesson 76-100 to level 5 (compare-contrast, theme)', () => {
    const result = deriveReadingWorkingLevelFromScan(85, 'GATB Reading Level 3')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(5)
  })

  it('maps lesson 101+ to level 6 (capped at comprehension ceiling)', () => {
    const result = deriveReadingWorkingLevelFromScan(120, 'GATB Reading Level 4')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('does not exceed comprehension level cap of 6', () => {
    const result = deriveReadingWorkingLevelFromScan(200, 'GATB Reading Level 5')
    expect(result).not.toBeNull()
    expect(result!.level).toBe(6)
  })

  it('evidence includes curriculum name and lesson', () => {
    const result = deriveReadingWorkingLevelFromScan(60, 'Good and the Beautiful Reading')
    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('Good and the Beautiful Reading')
    expect(result!.evidence).toContain('Lesson 60')
  })
})

// ── sessionHighWaterLevel ────────────────────────────────────────

describe('sessionHighWaterLevel', () => {
  it('returns the highest correct-answer level', () => {
    const qs = makeQuestions([
      { level: 2, correct: true },
      { level: 3, correct: true },
      { level: 4, correct: false },
      { level: 5, correct: true },
    ])
    expect(sessionHighWaterLevel(qs, 3)).toBe(5)
  })

  it('falls back to the given fallback when nothing is correct', () => {
    const qs = makeQuestions([
      { level: 2, correct: false },
      { level: 3, correct: false },
    ])
    expect(sessionHighWaterLevel(qs, 4)).toBe(4)
  })

  it('excludes skipped and flagged questions', () => {
    const qs = makeQuestions([
      { level: 5, correct: true, skipped: true },
      { level: 6, correct: true, flaggedAsError: true },
      { level: 3, correct: true },
    ])
    expect(sessionHighWaterLevel(qs, 1)).toBe(3)
  })

  it('never returns below 1', () => {
    expect(sessionHighWaterLevel([], 0)).toBe(1)
  })
})

// ── computeQuestActivityMarker ──────────────────────────────────

describe('computeQuestActivityMarker', () => {
  it('reports rose when no prior level exists (first signal)', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: undefined,
      newLevel: 3,
      sessionHighWater: 3,
      at: '2026-10-10T12:00:00Z',
    })
    expect(marker.outcome).toBe('rose')
    expect(marker.levelReached).toBe(3)
  })

  it('reports rose when new level is strictly higher', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: 2,
      newLevel: 4,
      sessionHighWater: 4,
    })
    expect(marker.outcome).toBe('rose')
  })

  it('reports held when new level equals prior', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: 3,
      newLevel: 3,
      sessionHighWater: 4,
    })
    expect(marker.outcome).toBe('held')
    expect(marker.levelReached).toBe(4)
  })

  it('reports held when new level is lower', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: 5,
      newLevel: 3,
      sessionHighWater: 4,
    })
    expect(marker.outcome).toBe('held')
  })

  it('reports held when no new level was derived', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: 3,
      newLevel: undefined,
      sessionHighWater: 5,
    })
    expect(marker.outcome).toBe('held')
  })

  it('levelReached is always at least 1', () => {
    const marker = computeQuestActivityMarker({
      priorLevel: undefined,
      newLevel: undefined,
      sessionHighWater: 0,
    })
    expect(marker.levelReached).toBe(1)
  })
})

// ── computeWritingLevelFromSpellingQuestions (FEAT-11 Phase 1) ──

describe('computeWritingLevelFromSpellingQuestions', () => {
  function spellQ(overrides: Partial<SessionQuestion> = {}): SessionQuestion {
    return makeQuestion({ type: 'spell-word', skill: 'writing.spelling.cvc', ...overrides })
  }

  it('returns the highest correct level', () => {
    const qs = [
      spellQ({ level: 2, correct: true }),
      spellQ({ level: 3, correct: true }),
      spellQ({ level: 4, correct: false }),
    ]
    const result = computeWritingLevelFromSpellingQuestions(qs)
    expect(result).not.toBeNull()
    expect(result!.level).toBe(3)
    expect(result!.source).toBe('quest')
  })

  it('gentle downstep when nothing correct', () => {
    const qs = [
      spellQ({ level: 3, correct: false }),
      spellQ({ level: 3, correct: false }),
    ]
    const result = computeWritingLevelFromSpellingQuestions(qs)
    expect(result).not.toBeNull()
    expect(result!.level).toBe(2) // 3 - 1
  })

  it('never goes below 1', () => {
    const qs = [spellQ({ level: 1, correct: false })]
    const result = computeWritingLevelFromSpellingQuestions(qs)
    expect(result).not.toBeNull()
    expect(result!.level).toBe(1)
  })

  it('returns null for no spelling questions', () => {
    const qs = [makeQuestion({ type: 'multiple-choice', level: 3, correct: true })]
    expect(computeWritingLevelFromSpellingQuestions(qs)).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(computeWritingLevelFromSpellingQuestions([])).toBeNull()
  })

  it('excludes skipped and flagged', () => {
    const qs = [
      spellQ({ level: 5, correct: true, skipped: true }),
      spellQ({ level: 2, correct: true }),
    ]
    const result = computeWritingLevelFromSpellingQuestions(qs)
    expect(result!.level).toBe(2)
  })
})

// ── deriveSpellingFindings ──────────────────────────────────────

describe('deriveSpellingFindings', () => {
  function spellQ(overrides: Partial<SessionQuestion> = {}): SessionQuestion {
    return makeQuestion({ type: 'spell-word', skill: 'writing.spelling.cvc', ...overrides })
  }

  it('returns one finding per spelling skill', () => {
    const qs = [
      spellQ({ skill: 'writing.spelling.cvc', correct: true }),
      spellQ({ skill: 'writing.spelling.blends', correct: false }),
    ]
    const findings = deriveSpellingFindings(qs)
    expect(findings).toHaveLength(2)
    const skills = findings.map((f) => f.skill)
    expect(skills).toContain('writing.spelling.cvc')
    expect(skills).toContain('writing.spelling.blends')
  })

  it('caps status at emerging — never mastered', () => {
    const qs = [
      spellQ({ skill: 'writing.spelling.cvc', correct: true }),
      spellQ({ skill: 'writing.spelling.cvc', correct: true }),
      spellQ({ skill: 'writing.spelling.cvc', correct: true }),
    ]
    const findings = deriveSpellingFindings(qs)
    expect(findings).toHaveLength(1)
    expect(findings[0].status).toBe('emerging')
  })

  it('reports not-yet when nothing correct for a skill', () => {
    const qs = [spellQ({ skill: 'writing.spelling.cvc', correct: false })]
    const findings = deriveSpellingFindings(qs)
    expect(findings[0].status).toBe('not-yet')
  })

  it('returns empty for no spelling questions', () => {
    expect(deriveSpellingFindings([])).toEqual([])
    expect(deriveSpellingFindings([makeQuestion()])).toEqual([])
  })
})

// ── computeSentenceLevelFromQuestions (FEAT-11 Phase 2) ─────────

describe('computeSentenceLevelFromQuestions', () => {
  function sentQ(overrides: Partial<SessionQuestion> = {}): SessionQuestion {
    return makeQuestion({
      type: 'build-sentence',
      skill: 'writing.composition.sentence',
      ...overrides,
    })
  }

  it('returns the highest correct level', () => {
    const qs = [
      sentQ({ level: 2, correct: true }),
      sentQ({ level: 4, correct: true }),
      sentQ({ level: 5, correct: false }),
    ]
    const result = computeSentenceLevelFromQuestions(qs)
    expect(result).not.toBeNull()
    expect(result!.level).toBe(4)
    expect(result!.source).toBe('quest')
  })

  it('gentle downstep when nothing correct', () => {
    const qs = [sentQ({ level: 3, correct: false })]
    const result = computeSentenceLevelFromQuestions(qs)
    expect(result!.level).toBe(2)
  })

  it('never goes below 1', () => {
    const qs = [sentQ({ level: 1, correct: false })]
    expect(computeSentenceLevelFromQuestions(qs)!.level).toBe(1)
  })

  it('returns null for no sentence questions', () => {
    expect(computeSentenceLevelFromQuestions([makeQuestion()])).toBeNull()
    expect(computeSentenceLevelFromQuestions([])).toBeNull()
  })
})

// ── deriveSentenceFindings ─────────────────────────────────────

describe('deriveSentenceFindings', () => {
  function sentQ(overrides: Partial<SessionQuestion> = {}): SessionQuestion {
    return makeQuestion({
      type: 'build-sentence',
      skill: 'writing.composition.sentence',
      ...overrides,
    })
  }

  it('returns one finding per sentence skill', () => {
    const qs = [
      sentQ({ skill: 'writing.sentence.simple', correct: true }),
      sentQ({ skill: 'writing.sentence.compound', correct: false }),
    ]
    const findings = deriveSentenceFindings(qs)
    expect(findings).toHaveLength(2)
  })

  it('caps status at emerging — never mastered', () => {
    const qs = [sentQ({ correct: true }), sentQ({ correct: true }), sentQ({ correct: true })]
    const findings = deriveSentenceFindings(qs)
    expect(findings[0].status).toBe('emerging')
  })

  it('reports not-yet when nothing correct', () => {
    const qs = [sentQ({ correct: false })]
    expect(deriveSentenceFindings(qs)[0].status).toBe('not-yet')
  })

  it('returns empty for no sentence questions', () => {
    expect(deriveSentenceFindings([])).toEqual([])
  })
})
