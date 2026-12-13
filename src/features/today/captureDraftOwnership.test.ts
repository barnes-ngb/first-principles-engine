import { describe, expect, it } from 'vitest'

import {
  classifyDraftClaim,
  captureSuccessText,
  captureUnsavedText,
  captureErrorText,
} from './captureDraftOwnership'
import type { CaptureDraftClaim, CaptureDraftState } from './captureDraftOwnership'

const claim = (visit: number, revision: number): CaptureDraftClaim => ({
  visit,
  revision,
  childName: 'Lincoln',
  day: '2026-09-15',
})

const state = (visit: number, revision: number): CaptureDraftState => ({
  visit,
  revision,
})

// ── classifyDraftClaim ─────────────────────────────────────────

describe('classifyDraftClaim', () => {
  it('returns "owned" when both counters match', () => {
    expect(classifyDraftClaim(claim(1, 5), state(1, 5))).toBe('owned')
  })

  it('returns "draft-changed" when visit matches but revision differs', () => {
    expect(classifyDraftClaim(claim(1, 5), state(1, 8))).toBe('draft-changed')
  })

  it('returns "scope-changed" when visit differs', () => {
    expect(classifyDraftClaim(claim(1, 5), state(2, 5))).toBe('scope-changed')
  })

  it('scope-changed wins over draft-changed when both differ', () => {
    expect(classifyDraftClaim(claim(1, 5), state(3, 10))).toBe('scope-changed')
  })

  it('going back to the same scope is a NEW visit (epoch, not identity)', () => {
    // day A (visit 1) → day B (visit 2) → day A again (visit 3)
    // The claim from visit 1 sees visit 3 and says scope-changed, which is correct:
    // the person has been somewhere else.
    expect(classifyDraftClaim(claim(1, 5), state(3, 5))).toBe('scope-changed')
  })
})

// ── captureSuccessText ─────────────────────────────────────────

describe('captureSuccessText', () => {
  const base = 'Captured + 19 min logged'

  it('owned: returns the base text unchanged', () => {
    expect(captureSuccessText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('draft-changed: names the earlier capture and says edits are still here', () => {
    const text = captureSuccessText(base, 'draft-changed', claim(1, 1))
    expect(text).toContain(base)
    expect(text).toMatch(/earlier capture saved/)
    expect(text).toMatch(/newer edits/)
  })

  it('scope-changed: names the child and day that was saved', () => {
    const c = claim(1, 1)
    const text = captureSuccessText(base, 'scope-changed', c)
    expect(text).toContain(c.childName)
    expect(text).toContain(c.day)
    expect(text).toMatch(/untouched/)
  })
})

// ── captureUnsavedText ─────────────────────────────────────────

describe('captureUnsavedText', () => {
  const base = 'Hours not saved — tap to retry'

  it('owned: returns base only', () => {
    expect(captureUnsavedText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('draft-changed: says "submitted" not "capture saved" (unlike the success path)', () => {
    const text = captureUnsavedText(base, 'draft-changed', claim(1, 1))
    expect(text).not.toMatch(/capture saved/)
    expect(text).toMatch(/submitted earlier/)
  })

  it('scope-changed: names the child and day', () => {
    const c = claim(1, 1)
    const text = captureUnsavedText(base, 'scope-changed', c)
    expect(text).toContain(c.childName)
    expect(text).toContain(c.day)
  })
})

// ── captureErrorText ───────────────────────────────────────────

describe('captureErrorText', () => {
  const base = 'Photo upload failed.'

  it('owned: returns base only', () => {
    expect(captureErrorText(base, 'owned', claim(1, 1))).toBe(base)
  })

  it('draft-changed: appends context about the earlier capture', () => {
    const text = captureErrorText(base, 'draft-changed', claim(1, 1))
    expect(text).toContain(base)
    expect(text).toMatch(/submitted earlier/)
    expect(text).toMatch(/still here/)
  })

  it('scope-changed: names the child and day', () => {
    const c = claim(1, 1)
    const text = captureErrorText(base, 'scope-changed', c)
    expect(text).toContain(c.childName)
    expect(text).toContain(c.day)
    expect(text).toMatch(/untouched/)
  })
})
