import { describe, expect, it } from 'vitest'

import {
  DEFAULT_LEVEL_STRETCH,
  LEVEL_STRETCH_CAPTION,
  LEVEL_STRETCH_FOOTNOTE,
  LEVEL_STRETCH_VALUES,
  MAX_LEVEL_STRETCH,
  levelStretchHint,
  levelStretchOptions,
  levelStretchPhrase,
  normalizeLevelStretch,
  ownLevelLabel,
} from './storyLevelStretch'

describe('normalizeLevelStretch', () => {
  it('returns valid stretch values unchanged', () => {
    expect(normalizeLevelStretch(0)).toBe(0)
    expect(normalizeLevelStretch(1)).toBe(1)
    expect(normalizeLevelStretch(2)).toBe(2)
  })

  it('returns the default for absent or non-numeric input', () => {
    expect(normalizeLevelStretch(undefined)).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch(null)).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch('')).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch('abc')).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch(NaN)).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch(Infinity)).toBe(DEFAULT_LEVEL_STRETCH)
    expect(normalizeLevelStretch(-Infinity)).toBe(DEFAULT_LEVEL_STRETCH)
  })

  it('clamps values outside the valid range', () => {
    expect(normalizeLevelStretch(-1)).toBe(0)
    expect(normalizeLevelStretch(7)).toBe(MAX_LEVEL_STRETCH)
    expect(normalizeLevelStretch(100)).toBe(MAX_LEVEL_STRETCH)
  })

  it('rounds fractional values to the nearest integer', () => {
    expect(normalizeLevelStretch(0.4)).toBe(0)
    expect(normalizeLevelStretch(0.6)).toBe(1)
    expect(normalizeLevelStretch(1.5)).toBe(2)
  })

  it('coerces string numbers', () => {
    expect(normalizeLevelStretch('1')).toBe(1)
    expect(normalizeLevelStretch('2')).toBe(2)
    expect(normalizeLevelStretch('0')).toBe(0)
  })
})

describe('levelStretchPhrase', () => {
  it('returns "one step up" for stretch 1', () => {
    expect(levelStretchPhrase(1)).toBe('one step up')
  })

  it('returns "two steps up" for stretch 2', () => {
    expect(levelStretchPhrase(2)).toBe('two steps up')
  })

  it('returns "two steps up" for stretch 0 (the else branch)', () => {
    expect(levelStretchPhrase(0)).toBe('two steps up')
  })

  it('normalizes invalid input before phrasing', () => {
    expect(levelStretchPhrase(NaN)).toBe('two steps up')
    expect(levelStretchPhrase(-1)).toBe('two steps up')
  })
})

describe('ownLevelLabel', () => {
  it('uses the child name when present', () => {
    expect(ownLevelLabel('Lincoln')).toBe("Lincoln's level")
  })

  it('falls back to "Their level" for empty or whitespace name', () => {
    expect(ownLevelLabel('')).toBe('Their level')
    expect(ownLevelLabel('   ')).toBe('Their level')
  })
})

describe('levelStretchOptions', () => {
  it('returns exactly three options in order', () => {
    const options = levelStretchOptions('Lincoln')
    expect(options).toHaveLength(3)
    expect(options.map((o) => o.value)).toEqual([0, 1, 2])
  })

  it('covers every LEVEL_STRETCH_VALUES member', () => {
    const options = levelStretchOptions('Lincoln')
    for (const v of LEVEL_STRETCH_VALUES) {
      expect(options.find((o) => o.value === v)).toBeDefined()
    }
  })

  it('names the child in labels and hints', () => {
    const options = levelStretchOptions('Lincoln')
    expect(options[0].label).toContain('Lincoln')
    expect(options[1].hint).toContain('Lincoln')
    expect(options[2].hint).toContain('Lincoln')
  })

  it('falls back to "this reader" when the name is empty', () => {
    const options = levelStretchOptions('')
    expect(options[0].hint).toContain('this reader')
    expect(options[1].hint).toContain('this reader')
  })

  it('every option has a non-empty hint', () => {
    for (const o of levelStretchOptions('Test')) {
      expect(o.hint.length).toBeGreaterThan(0)
    }
  })
})

describe('levelStretchHint', () => {
  it('returns the matching hint for each valid value', () => {
    const options = levelStretchOptions('Lincoln')
    for (const o of options) {
      expect(levelStretchHint(o.value, 'Lincoln')).toBe(o.hint)
    }
  })

  it('normalizes invalid input', () => {
    expect(levelStretchHint(NaN, 'Lincoln')).toBe(levelStretchHint(0, 'Lincoln'))
  })
})

describe('constants', () => {
  it('caption is a question', () => {
    expect(LEVEL_STRETCH_CAPTION).toMatch(/\?$/)
  })

  it('footnote says it is just this book', () => {
    expect(LEVEL_STRETCH_FOOTNOTE).toMatch(/just this book/i)
    expect(LEVEL_STRETCH_FOOTNOTE).toMatch(/skill snapshot/i)
  })
})
