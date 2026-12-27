import { describe, it, expect } from 'vitest'

import {
  reimagineBand,
  reimagineCaption,
  REIMAGINE_LEFT_LABEL,
  REIMAGINE_RIGHT_LABEL,
  REIMAGINE_LOOK_CHOICES,
} from './reimagineCaptions'
import type { ReimagineBand } from './reimagineCaptions'

// ── reimagineBand ───────────────────────────────────────────────

describe('reimagineBand', () => {
  it('returns light for intensity 0', () => {
    expect(reimagineBand(0)).toBe('light')
  })

  it('returns light for intensity 25', () => {
    expect(reimagineBand(25)).toBe('light')
  })

  it('returns medium for intensity 26', () => {
    expect(reimagineBand(26)).toBe('medium')
  })

  it('returns medium for intensity 50 (default watercolor)', () => {
    expect(reimagineBand(50)).toBe('medium')
  })

  it('returns medium for intensity 74', () => {
    expect(reimagineBand(74)).toBe('medium')
  })

  it('returns full for intensity 75', () => {
    expect(reimagineBand(75)).toBe('full')
  })

  it('returns full for intensity 100 (comic-book)', () => {
    expect(reimagineBand(100)).toBe('full')
  })
})

// ── reimagineCaption ────────────────────────────────────────────

describe('reimagineCaption', () => {
  it('light band mentions composition', () => {
    const caption = reimagineCaption(10)
    expect(caption).toContain('composition')
  })

  it('medium band (50) mentions watercolor', () => {
    const caption = reimagineCaption(50)
    expect(caption).toContain('watercolor')
  })

  it('full band (100) mentions comic-book', () => {
    const caption = reimagineCaption(100)
    expect(caption).toContain('comic')
  })

  it('each band has a distinct caption', () => {
    const bands: ReimagineBand[] = ['light', 'medium', 'full']
    const intensities = [10, 50, 100]
    const captions = intensities.map(reimagineCaption)
    expect(new Set(captions).size).toBe(bands.length)
  })
})

// ── labels and choices ──────────────────────────────────────────

describe('REIMAGINE_LOOK_CHOICES', () => {
  it('has exactly 2 choices', () => {
    expect(REIMAGINE_LOOK_CHOICES).toHaveLength(2)
  })

  it('first choice is watercolor at intensity 50', () => {
    expect(REIMAGINE_LOOK_CHOICES[0].intensity).toBe(50)
    expect(REIMAGINE_LOOK_CHOICES[0].label).toBe(REIMAGINE_LEFT_LABEL)
  })

  it('second choice is comic-book at intensity 100', () => {
    expect(REIMAGINE_LOOK_CHOICES[1].intensity).toBe(100)
    expect(REIMAGINE_LOOK_CHOICES[1].label).toBe(REIMAGINE_RIGHT_LABEL)
  })

  it('left label says Watercolor', () => {
    expect(REIMAGINE_LEFT_LABEL).toContain('Watercolor')
  })

  it('right label says Comic', () => {
    expect(REIMAGINE_RIGHT_LABEL).toContain('Comic')
  })
})

// ── band ↔ caption consistency ──────────────────────────────────

describe('band-caption consistency', () => {
  it('the two offered look intensities (50, 100) each produce a known band', () => {
    expect(reimagineBand(50)).toBe('medium')
    expect(reimagineBand(100)).toBe('full')
  })

  it('reimagineCaption at 50 and 100 are distinct', () => {
    expect(reimagineCaption(50)).not.toBe(reimagineCaption(100))
  })
})
