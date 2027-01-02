import { describe, it, expect } from 'vitest'
import {
  reimagineBand,
  reimagineCaption,
  REIMAGINE_LEFT_LABEL,
  REIMAGINE_RIGHT_LABEL,
  REIMAGINE_LOOK_CHOICES,
} from './reimagineCaptions'

describe('reimagineBand', () => {
  it('light for intensity ≤ 25', () => {
    expect(reimagineBand(0)).toBe('light')
    expect(reimagineBand(1)).toBe('light')
    expect(reimagineBand(25)).toBe('light')
  })

  it('medium for intensity 26-74', () => {
    expect(reimagineBand(26)).toBe('medium')
    expect(reimagineBand(50)).toBe('medium')
    expect(reimagineBand(74)).toBe('medium')
  })

  it('full for intensity ≥ 75', () => {
    expect(reimagineBand(75)).toBe('full')
    expect(reimagineBand(100)).toBe('full')
    expect(reimagineBand(200)).toBe('full')
  })
})

describe('reimagineCaption', () => {
  it('low intensity → watercolor close-composition caption', () => {
    const caption = reimagineCaption(10)
    expect(caption).toContain('watercolor')
    expect(caption).toContain('closely as possible')
  })

  it('medium intensity → watercolor polished illustration caption', () => {
    const caption = reimagineCaption(50)
    expect(caption).toContain('watercolor')
    expect(caption).toContain('polished illustration')
  })

  it('high intensity → comic-book look caption', () => {
    const caption = reimagineCaption(100)
    expect(caption).toContain('comic-book look')
    expect(caption).toContain('halftone')
  })

  it('the two offered looks produce different captions', () => {
    expect(reimagineCaption(50)).not.toBe(reimagineCaption(100))
  })
})

describe('REIMAGINE_LOOK_CHOICES', () => {
  it('has exactly two choices', () => {
    expect(REIMAGINE_LOOK_CHOICES).toHaveLength(2)
  })

  it('the first choice is watercolor at intensity 50', () => {
    expect(REIMAGINE_LOOK_CHOICES[0].intensity).toBe(50)
    expect(REIMAGINE_LOOK_CHOICES[0].label).toBe(REIMAGINE_LEFT_LABEL)
  })

  it('the second choice is comic-book at intensity 100', () => {
    expect(REIMAGINE_LOOK_CHOICES[1].intensity).toBe(100)
    expect(REIMAGINE_LOOK_CHOICES[1].label).toBe(REIMAGINE_RIGHT_LABEL)
  })

  it('each choice maps to a distinct band', () => {
    const bands = REIMAGINE_LOOK_CHOICES.map((c) => reimagineBand(c.intensity))
    expect(bands[0]).toBe('medium')
    expect(bands[1]).toBe('full')
    expect(bands[0]).not.toBe(bands[1])
  })
})
