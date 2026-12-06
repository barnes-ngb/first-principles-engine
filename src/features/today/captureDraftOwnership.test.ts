import { describe, expect, it } from 'vitest'

import {
  classifyDraftClaim,
  captureSuccessText,
  captureUnsavedText,
  captureErrorText,
  type CaptureDraftClaim,
  type CaptureDraftState,
} from './captureDraftOwnership'

// ── Helpers ─────────────────────────────────────────────────────

function claim(visit: number, revision: number): CaptureDraftClaim {
  return { visit, revision, childName: 'Lincoln', day: '2026-10-10' }
}

function state(visit: number, revision: number): CaptureDraftState {
  return { visit, revision }
}

// ── classifyDraftClaim ──────────────────────────────────────────

describe('classifyDraftClaim', () => {
  it('returns owned when both visit and revision match', () => {
    expect(classifyDraftClaim(claim(1, 5), state(1, 5))).toBe('owned')
  })

  it('returns draft-changed when only revision differs', () => {
    expect(classifyDraftClaim(claim(1, 5), state(1, 6))).toBe('draft-changed')
    expect(classifyDraftClaim(claim(1, 5), state(1, 100))).toBe('draft-changed')
  })

  it('returns scope-changed when visit differs, regardless of revision', () => {
    expect(classifyDraftClaim(claim(1, 5), state(2, 5))).toBe('scope-changed')
    expect(classifyDraftClaim(claim(1, 5), state(2, 99))).toBe('scope-changed')
  })

  it('scope-changed wins over draft-changed when both differ', () => {
    expect(classifyDraftClaim(claim(1, 5), state(3, 10))).toBe('scope-changed')
  })

  it('day A → day B → day A is a NEW visit (bumped epoch), not the same', () => {
    // Visit 1 = day A, Visit 2 = day B, Visit 3 = day A again
    // A save from visit 1 completing on visit 3 is scope-changed
    expect(classifyDraftClaim(claim(1, 5), state(3, 5))).toBe('scope-changed')
  })
})

// ── captureSuccessText ──────────────────────────────────────────

describe('captureSuccessText', () => {
  const base = 'Captured + 45 min logged'

  it('returns the base text when owned', () => {
    expect(captureSuccessText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('appends a newer-edits notice when draft changed', () => {
    const text = captureSuccessText(base, 'draft-changed', claim(1, 1))
    expect(text).toContain(base)
    expect(text).toContain('earlier capture saved')
    expect(text).toContain('newer edits')
  })

  it('names the child and day when scope changed', () => {
    const c = claim(1, 1)
    const text = captureSuccessText(base, 'scope-changed', c)
    expect(text).toContain(base)
    expect(text).toContain(c.childName)
    expect(text).toContain(c.day)
    expect(text).toContain('untouched')
  })
})

// ── captureUnsavedText ──────────────────────────────────────────

describe('captureUnsavedText', () => {
  const base = 'Evidence saved. Hours not logged — could not read the day'

  it('returns the base text when owned', () => {
    expect(captureUnsavedText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('says "submitted earlier" rather than "saved" when draft changed', () => {
    const text = captureUnsavedText(base, 'draft-changed', claim(1, 1))
    expect(text).toContain('submitted earlier')
    expect(text).not.toContain('earlier capture saved')
  })

  it('names the child and day when scope changed', () => {
    const c = claim(1, 1)
    const text = captureUnsavedText(base, 'scope-changed', c)
    expect(text).toContain(c.childName)
    expect(text).toContain(c.day)
    expect(text).toContain('untouched')
  })
})

// ── captureErrorText ────────────────────────────────────────────

describe('captureErrorText', () => {
  const base = 'Photo upload failed.'

  it('returns the base text when owned', () => {
    expect(captureErrorText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('says "submitted earlier" rather than "saved" when draft changed', () => {
    const text = captureErrorText(base, 'draft-changed', claim(1, 1))
    expect(text).toContain('submitted earlier')
    expect(text).toContain('still here')
  })

  it('names the child and day when scope changed', () => {
    const c = { visit: 1, revision: 1, childName: 'London', day: '2026-10-11' }
    const text = captureErrorText(base, 'scope-changed', c)
    expect(text).toContain('London')
    expect(text).toContain('2026-10-11')
    expect(text).toContain('untouched')
  })
})

// ── cross-cutting: success vs unsaved vs error never disagree ──

describe('receipt consistency', () => {
  it('only the success text says "saved" for a non-owned draft', () => {
    const c = claim(1, 1)
    const success = captureSuccessText('Done', 'draft-changed', c)
    const unsaved = captureUnsavedText('Partial', 'draft-changed', c)
    const error = captureErrorText('Failed.', 'draft-changed', c)

    expect(success).toContain('saved')
    expect(unsaved).not.toContain('saved')
    expect(error).not.toContain('saved')
  })

  it('all three paths say "untouched" when scope changed', () => {
    const c = claim(1, 1)
    expect(captureSuccessText('Done', 'scope-changed', c)).toContain('untouched')
    expect(captureUnsavedText('Partial', 'scope-changed', c)).toContain('untouched')
    expect(captureErrorText('Failed.', 'scope-changed', c)).toContain('untouched')
  })
})
