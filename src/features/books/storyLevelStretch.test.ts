import { describe, it, expect } from 'vitest'

import {
  normalizeLevelStretch,
  levelStretchPhrase,
  ownLevelLabel,
  levelStretchOptions,
  levelStretchHint,
  LEVEL_STRETCH_VALUES,
  DEFAULT_LEVEL_STRETCH,
  MAX_LEVEL_STRETCH,
  LEVEL_STRETCH_CAPTION,
  LEVEL_STRETCH_FOOTNOTE,
} from './storyLevelStretch'

// ── normalizeLevelStretch ───────────────────────────────────────

describe('normalizeLevelStretch', () => {
  it('returns 0 for 0', () => {
    expect(normalizeLevelStretch(0)).toBe(0)
  })

  it('returns 1 for 1', () => {
    expect(normalizeLevelStretch(1)).toBe(1)
  })

  it('returns 2 for 2', () => {
    expect(normalizeLevelStretch(2)).toBe(2)
  })

  it('clamps values above MAX_LEVEL_STRETCH to 2', () => {
    expect(normalizeLevelStretch(5)).toBe(2)
    expect(normalizeLevelStretch(100)).toBe(2)
  })

  it('clamps negative values to 0', () => {
    expect(normalizeLevelStretch(-1)).toBe(0)
    expect(normalizeLevelStretch(-100)).toBe(0)
  })

  it('rounds fractional values', () => {
    expect(normalizeLevelStretch(0.4)).toBe(0)
    expect(normalizeLevelStretch(0.6)).toBe(1)
    expect(normalizeLevelStretch(1.5)).toBe(2)
  })

  it('returns default for NaN', () => {
    expect(normalizeLevelStretch(NaN)).toBe(DEFAULT_LEVEL_STRETCH)
  })

  it('returns default for Infinity', () => {
    expect(normalizeLevelStretch(Infinity)).toBe(DEFAULT_LEVEL_STRETCH)
  })

  it('returns default for undefined', () => {
    expect(normalizeLevelStretch(undefined)).toBe(DEFAULT_LEVEL_STRETCH)
  })

  it('returns default for null', () => {
    expect(normalizeLevelStretch(null)).toBe(DEFAULT_LEVEL_STRETCH)
  })

  it('coerces a numeric string', () => {
    expect(normalizeLevelStretch('1')).toBe(1)
    expect(normalizeLevelStretch('2')).toBe(2)
  })

  it('returns default for a non-numeric string', () => {
    expect(normalizeLevelStretch('abc')).toBe(DEFAULT_LEVEL_STRETCH)
  })
})

// ── levelStretchPhrase ──────────────────────────────────────────

describe('levelStretchPhrase', () => {
  it('returns "one step up" for stretch 1', () => {
    expect(levelStretchPhrase(1)).toBe('one step up')
  })

  it('returns "two steps up" for stretch 2', () => {
    expect(levelStretchPhrase(2)).toBe('two steps up')
  })

  it('returns "two steps up" for stretch 0 (normalized → 0, not 1)', () => {
    expect(levelStretchPhrase(0)).toBe('two steps up')
  })
})

// ── ownLevelLabel ───────────────────────────────────────────────

describe('ownLevelLabel', () => {
  it('formats with the child name', () => {
    expect(ownLevelLabel('Lincoln')).toBe("Lincoln's level")
  })

  it('trims whitespace', () => {
    expect(ownLevelLabel('  Lincoln  ')).toBe("Lincoln's level")
  })

  it('falls back to "Their level" for empty name', () => {
    expect(ownLevelLabel('')).toBe('Their level')
  })

  it('falls back to "Their level" for whitespace-only name', () => {
    expect(ownLevelLabel('   ')).toBe('Their level')
  })
})

// ── levelStretchOptions ─────────────────────────────────────────

describe('levelStretchOptions', () => {
  it('returns exactly 3 options', () => {
    const options = levelStretchOptions('Lincoln')
    expect(options).toHaveLength(3)
  })

  it('option values are 0, 1, 2 in order', () => {
    const values = levelStretchOptions('Lincoln').map((o) => o.value)
    expect(values).toEqual([0, 1, 2])
  })

  it('default (0) comes first', () => {
    expect(levelStretchOptions('Lincoln')[0].value).toBe(0)
  })

  it('first option label matches ownLevelLabel', () => {
    const options = levelStretchOptions('Lincoln')
    expect(options[0].label).toBe(ownLevelLabel('Lincoln'))
  })

  it('hints mention the child name', () => {
    const options = levelStretchOptions('Lincoln')
    expect(options[0].hint).toContain('Lincoln')
    expect(options[1].hint).toContain('Lincoln')
    expect(options[2].hint).toContain('Lincoln')
  })

  it('uses "this reader" when name is empty', () => {
    const options = levelStretchOptions('')
    expect(options[1].hint).toContain('this reader')
  })

  it('every option has a non-empty hint', () => {
    for (const opt of levelStretchOptions('London')) {
      expect(opt.hint.length).toBeGreaterThan(0)
    }
  })
})

// ── levelStretchHint ────────────────────────────────────────────

describe('levelStretchHint', () => {
  it('returns the matching option hint for each value', () => {
    const options = levelStretchOptions('Lincoln')
    for (const opt of options) {
      expect(levelStretchHint(opt.value, 'Lincoln')).toBe(opt.hint)
    }
  })

  it('normalizes out-of-range values before lookup', () => {
    const hint = levelStretchHint(5, 'Lincoln')
    expect(hint).toBe(levelStretchOptions('Lincoln')[2].hint)
  })

  it('never returns empty string', () => {
    for (const v of [0, 1, 2]) {
      expect(levelStretchHint(v, 'Lincoln').length).toBeGreaterThan(0)
    }
  })
})

// ── constants ───────────────────────────────────────────────────

describe('constants', () => {
  it('LEVEL_STRETCH_VALUES has 3 entries', () => {
    expect(LEVEL_STRETCH_VALUES).toEqual([0, 1, 2])
  })

  it('DEFAULT_LEVEL_STRETCH is 0', () => {
    expect(DEFAULT_LEVEL_STRETCH).toBe(0)
  })

  it('MAX_LEVEL_STRETCH is 2', () => {
    expect(MAX_LEVEL_STRETCH).toBe(2)
  })

  it('LEVEL_STRETCH_CAPTION is a non-empty string', () => {
    expect(LEVEL_STRETCH_CAPTION.length).toBeGreaterThan(0)
  })

  it('LEVEL_STRETCH_FOOTNOTE mentions "Skill Snapshot"', () => {
    expect(LEVEL_STRETCH_FOOTNOTE).toContain('Skill Snapshot')
  })
})
