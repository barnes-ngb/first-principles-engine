import { describe, expect, it } from 'vitest'

import {
  emptyCompletionDraft,
  completionDraftIsEmpty,
  reviewCompletionDraft,
  eligibleCitations,
  citationLabel,
  coverageSummary,
  coverageSummaryHeadline,
  completionPreview,
  completionSavedNotice,
  completionAlreadyRecordedNotice,
  completionFailureNotice,
  completionNotSentNotice,
  completionChildSwitchNotice,
  activeCompletionSentence,
  projectionStatusLine,
  needsApplyRetry,
  mappingUpgradeAvailable,
  sourceConflictNotice,
  lastWithdrawSentence,
  eventSentence,
  OBSERVED_ON_FLOOR,
  ASSISTANCE_LABEL,
  ASSISTANCE_CHOICES,
  WITHDRAW_REASON_LABEL,
  WITHDRAW_REASON_CHOICES,
  COMPLETION_PROGRAMS,
  type CompletionDraft,
} from './programCompletionRule'
import {
  ProgramCompletionProgram,
  CompletionAssistance,
  CompletionWithdrawReason,
  CompletionProjectionStatus,
  type ProgramCompletionState,
  type ProgramCompletionEvent,
} from '../../../core/types/programCompletion'
import {
  NativeProgressSource,
  NativeProgressMeaning,
  NOTE_MAX_LENGTH,
  type NativeProgressObservation,
} from '../../../core/types/nativeProgress'

// ── Helpers ─────────────────────────────────────────────────────

const TODAY = '2026-10-15'

function makeDraft(overrides: Partial<CompletionDraft> = {}): CompletionDraft {
  return {
    ...emptyCompletionDraft(TODAY),
    ...overrides,
  }
}

function makeRow(
  overrides: Partial<NativeProgressObservation> = {},
): NativeProgressObservation {
  return {
    id: 'row-1',
    childId: 'child-1',
    program: ProgramCompletionProgram.FastPhonics,
    entryKey: 'peak-20',
    nativeNumber: 20,
    meaning: NativeProgressMeaning.CompletedThrough,
    source: NativeProgressSource.ParentReport,
    observedOn: '2026-10-10',
    recordedAt: '2026-10-10T12:00:00Z',
    ...overrides,
  } as NativeProgressObservation
}

// ── emptyCompletionDraft ────────────────────────────────────────

describe('emptyCompletionDraft', () => {
  it('creates a draft seeded with the given date', () => {
    const draft = emptyCompletionDraft('2026-10-01')
    expect(draft.observedOn).toBe('2026-10-01')
    expect(draft.program).toBe(ProgramCompletionProgram.FastPhonics)
    expect(draft.note).toBe('')
    expect(draft.reportObservationId).toBe('')
    expect(draft.assistance).toBe(CompletionAssistance.Unknown)
    expect(draft.source).toBe(NativeProgressSource.ParentReport)
  })
})

// ── completionDraftIsEmpty ──────────────────────────────────────

describe('completionDraftIsEmpty', () => {
  it('returns true for a fresh draft at the seeded date', () => {
    expect(completionDraftIsEmpty(emptyCompletionDraft(TODAY), TODAY)).toBe(true)
  })

  it('returns false when any field has been changed', () => {
    expect(completionDraftIsEmpty(makeDraft({ note: 'some note' }), TODAY)).toBe(false)
    expect(completionDraftIsEmpty(makeDraft({ observedOn: '2026-09-01' }), TODAY)).toBe(false)
    expect(completionDraftIsEmpty(makeDraft({ reportObservationId: 'row-1' }), TODAY)).toBe(false)
    expect(completionDraftIsEmpty(makeDraft({ assistance: CompletionAssistance.Independent }), TODAY)).toBe(false)
  })
})

// ── reviewCompletionDraft ───────────────────────────────────────

describe('reviewCompletionDraft', () => {
  it('passes a valid draft with all required fields', () => {
    const result = reviewCompletionDraft(makeDraft(), TODAY, [])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.reviewed.program).toBe(ProgramCompletionProgram.FastPhonics)
      expect(result.reviewed.observedOn).toBe(TODAY)
    }
  })

  it('rejects a future date', () => {
    const result = reviewCompletionDraft(
      makeDraft({ observedOn: '2027-01-01' }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.observedOn).toBeTruthy()
      expect(result.errors.observedOn).toContain("hasn't happened yet")
    }
  })

  it('rejects an ancient date as a typo', () => {
    const result = reviewCompletionDraft(
      makeDraft({ observedOn: '1899-01-01' }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.observedOn).toContain('typo')
    }
  })

  it('rejects an empty date', () => {
    const result = reviewCompletionDraft(
      makeDraft({ observedOn: '' }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.observedOn).toBeTruthy()
    }
  })

  it('rejects a note exceeding the max length', () => {
    const result = reviewCompletionDraft(
      makeDraft({ note: 'x'.repeat(NOTE_MAX_LENGTH + 1) }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.note).toContain(`${NOTE_MAX_LENGTH}`)
    }
  })

  it('allows a note at exactly the max length', () => {
    const result = reviewCompletionDraft(
      makeDraft({ note: 'x'.repeat(NOTE_MAX_LENGTH) }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(true)
  })

  it('rejects a citation to a non-eligible row', () => {
    const result = reviewCompletionDraft(
      makeDraft({ reportObservationId: 'nonexistent' }),
      TODAY,
      [makeRow({ id: 'row-1' })],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.reportObservationId).toBeTruthy()
    }
  })

  it('accepts a citation to an eligible row', () => {
    const row = makeRow({ id: 'row-1' })
    const result = reviewCompletionDraft(
      makeDraft({ reportObservationId: 'row-1' }),
      TODAY,
      [row],
    )
    expect(result.ok).toBe(true)
  })

  it('reports ALL bad fields at once, not just the first', () => {
    const result = reviewCompletionDraft(
      makeDraft({
        observedOn: '',
        note: 'x'.repeat(NOTE_MAX_LENGTH + 1),
        reportObservationId: 'missing',
      }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.observedOn).toBeTruthy()
      expect(result.errors.note).toBeTruthy()
      expect(result.errors.reportObservationId).toBeTruthy()
    }
  })

  it('strips note from the reviewed output when it is empty', () => {
    const result = reviewCompletionDraft(makeDraft({ note: '' }), TODAY, [])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect('note' in result.reviewed).toBe(false)
    }
  })

  it('strips citation from the reviewed output when it is empty', () => {
    const result = reviewCompletionDraft(
      makeDraft({ reportObservationId: '' }),
      TODAY,
      [],
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect('reportObservationId' in result.reviewed).toBe(false)
    }
  })
})

// ── eligibleCitations ───────────────────────────────────────────

describe('eligibleCitations', () => {
  it('returns rows that say the program was completed through the final position', () => {
    const rows = [
      makeRow({ id: 'r1' }),
      makeRow({ id: 'r2', nativeNumber: 15 }),
    ]
    const eligible = eligibleCitations(rows, ProgramCompletionProgram.FastPhonics)
    expect(eligible.map((r) => r.id)).toEqual(['r1'])
  })

  it('excludes rows with the wrong meaning', () => {
    const rows = [
      makeRow({ id: 'r1', meaning: NativeProgressMeaning.WorkingOn }),
    ]
    expect(eligibleCitations(rows, ProgramCompletionProgram.FastPhonics)).toEqual([])
  })

  it('excludes corrected rows', () => {
    const rows = [
      makeRow({ id: 'r1' }),
      makeRow({ id: 'correction', correctsObservationId: 'r1' }),
    ]
    const eligible = eligibleCitations(rows, ProgramCompletionProgram.FastPhonics)
    expect(eligible.map((r) => r.id)).not.toContain('r1')
  })

  it('sorts newest first', () => {
    const rows = [
      makeRow({ id: 'r1', observedOn: '2026-10-01' }),
      makeRow({ id: 'r2', observedOn: '2026-10-10' }),
    ]
    const eligible = eligibleCitations(rows, ProgramCompletionProgram.FastPhonics)
    expect(eligible[0].id).toBe('r2')
  })
})

// ── completionChildSwitchNotice ─────────────────────────────────

describe('completionChildSwitchNotice', () => {
  it('returns null when nothing was in progress', () => {
    expect(completionChildSwitchNotice('Lincoln', false, false)).toBeNull()
  })

  it('warns about a cleared draft', () => {
    const notice = completionChildSwitchNotice('Lincoln', true, false)
    expect(notice).toContain('Lincoln')
    expect(notice).toContain('cleared')
  })

  it('warns about confirmed saves belonging to the other child', () => {
    const notice = completionChildSwitchNotice('Lincoln', false, true)
    expect(notice).toContain('Lincoln')
    expect(notice).toContain('record')
  })

  it('combines both warnings', () => {
    const notice = completionChildSwitchNotice('Lincoln', true, true)
    expect(notice).toContain('cleared')
    expect(notice).toContain('record')
  })
})

// ── projectionStatusLine ────────────────────────────────────────

describe('projectionStatusLine', () => {
  it('returns null for a null state', () => {
    expect(projectionStatusLine(null)).toBeNull()
  })

  it('returns a line for each projection status', () => {
    const base: ProgramCompletionState = {
      childId: 'child-1',
      program: ProgramCompletionProgram.FastPhonics,
      projection: { status: CompletionProjectionStatus.Applied },
    } as ProgramCompletionState

    expect(projectionStatusLine({ ...base, projection: { status: CompletionProjectionStatus.Applied } })).toContain('learning picture')
    expect(projectionStatusLine({ ...base, projection: { status: CompletionProjectionStatus.Pending } })).toContain('not been updated')
    expect(projectionStatusLine({ ...base, projection: { status: CompletionProjectionStatus.WithdrawalPending } })).toContain('still has to be updated')
  })
})

// ── needsApplyRetry ─────────────────────────────────────────────

describe('needsApplyRetry', () => {
  it('returns false for null', () => {
    expect(needsApplyRetry(null)).toBe(false)
  })

  it('returns true for Pending and WithdrawalPending', () => {
    const base = {
      childId: 'child-1',
      program: ProgramCompletionProgram.FastPhonics,
    } as ProgramCompletionState
    expect(
      needsApplyRetry({ ...base, projection: { status: CompletionProjectionStatus.Pending } } as ProgramCompletionState),
    ).toBe(true)
    expect(
      needsApplyRetry({ ...base, projection: { status: CompletionProjectionStatus.WithdrawalPending } } as ProgramCompletionState),
    ).toBe(true)
  })

  it('returns false for Applied', () => {
    expect(
      needsApplyRetry({
        childId: 'child-1',
        program: ProgramCompletionProgram.FastPhonics,
        projection: { status: CompletionProjectionStatus.Applied },
      } as ProgramCompletionState),
    ).toBe(false)
  })
})

// ── notice copy ─────────────────────────────────────────────────

describe('completion notice copy', () => {
  it('completionAlreadyRecordedNotice names the child', () => {
    expect(completionAlreadyRecordedNotice('Lincoln')).toContain('Lincoln')
    expect(completionAlreadyRecordedNotice('Lincoln')).toContain('Already recorded')
  })

  it('completionFailureNotice mentions retry safety', () => {
    expect(completionFailureNotice()).toContain('cannot be recorded twice')
  })

  it('completionNotSentNotice includes the reason', () => {
    const notice = completionNotSentNotice('the server is down')
    expect(notice).toContain('the server is down')
    expect(notice).toContain('Nothing was written')
  })

  it('completionSavedNotice says what changed and what did NOT', () => {
    const reviewed = {
      program: ProgramCompletionProgram.FastPhonics,
      observedOn: '2026-10-10',
      source: NativeProgressSource.ParentReport,
      assistance: CompletionAssistance.Unknown,
    }
    const applied = completionSavedNotice(reviewed, 'Lincoln', true)
    expect(applied).toContain('Lincoln')
    expect(applied).toContain('covered')
    expect(applied).toContain('No hours')

    const notApplied = completionSavedNotice(reviewed, 'Lincoln', false)
    expect(notApplied).toContain('NOT been marked')
  })
})

// ── coverageSummary ─────────────────────────────────────────────

describe('coverageSummary', () => {
  it('returns lines for FastPhonics', () => {
    const lines = coverageSummary(ProgramCompletionProgram.FastPhonics)
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      expect(line.conceptId).toBeTruthy()
      expect(line.kidName).toBeTruthy()
      expect(line.reach).toMatch(/^Covered/)
    }
  })

  it('never says "mastered" in coverage — only "Covered" or "Covered in part"', () => {
    const lines = coverageSummary(ProgramCompletionProgram.FastPhonics)
    for (const line of lines) {
      expect(line.reach.toLowerCase()).not.toContain('master')
    }
  })
})

describe('coverageSummaryHeadline', () => {
  it('mentions reading building blocks, never mastery', () => {
    const headline = coverageSummaryHeadline(ProgramCompletionProgram.FastPhonics)
    expect(headline).toContain('reading building block')
    expect(headline).toContain('Covered means the material was taught')
    expect(headline.toLowerCase()).not.toContain('master')
  })
})

// ── eventSentence ───────────────────────────────────────────────

describe('eventSentence', () => {
  it('formats a confirm event', () => {
    const event: ProgramCompletionEvent = {
      kind: 'confirm',
      program: ProgramCompletionProgram.FastPhonics,
      recordedAt: '2026-10-10T12:00:00Z',
      assertion: {
        observedOn: '2026-10-05',
        source: NativeProgressSource.ParentReport,
        assistance: CompletionAssistance.Unknown,
      },
    } as ProgramCompletionEvent
    const sentence = eventSentence(event)
    expect(sentence).toContain('confirmed')
    expect(sentence).toContain('finished')
  })

  it('formats a withdraw event', () => {
    const event: ProgramCompletionEvent = {
      kind: 'withdraw',
      program: ProgramCompletionProgram.FastPhonics,
      recordedAt: '2026-10-10T12:00:00Z',
      withdrawReason: CompletionWithdrawReason.NotComplete,
    } as ProgramCompletionEvent
    const sentence = eventSentence(event)
    expect(sentence).toContain('withdrawn')
  })
})

// ── constant shape ──────────────────────────────────────────────

describe('constant exports', () => {
  it('COMPLETION_PROGRAMS has at least one entry', () => {
    expect(COMPLETION_PROGRAMS.length).toBeGreaterThan(0)
  })

  it('ASSISTANCE_CHOICES has all three answers', () => {
    expect(ASSISTANCE_CHOICES).toHaveLength(3)
    for (const choice of ASSISTANCE_CHOICES) {
      expect(ASSISTANCE_LABEL[choice]).toBeTruthy()
    }
  })

  it('WITHDRAW_REASON_CHOICES excludes the app-only sourceCorrected reason', () => {
    expect(WITHDRAW_REASON_CHOICES).not.toContain(CompletionWithdrawReason.SourceCorrected)
    expect(WITHDRAW_REASON_LABEL[CompletionWithdrawReason.SourceCorrected]).toBeTruthy()
  })

  it('OBSERVED_ON_FLOOR is a sane past date', () => {
    expect(OBSERVED_ON_FLOOR).toBe('2000-01-01')
  })
})
