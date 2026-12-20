import { describe, it, expect } from 'vitest'
import {
  styleBlurb,
  artHelpStyles,
  artHelp,
  artBudgetLines,
  generateHint,
} from './artHelpContent'
import type {
  ArtHelpSurface,
  ArtHelpAudience,
  ArtHelpDoor,
  ArtBudgetState,
} from './artHelpContent'
import { GENERATION_STYLES } from './bookTypes'
import { FANCY_STYLE_OPTIONS } from './drawingStickerStyles'

// ── Readability bar ──────────────────────────────────────────────
//
// Every kid line must be: at most 8 words, end with a period, and no word over
// 2 syllables by a vowel-group proxy. This is the test the module header says
// exists, and it keeps the copy honest for a six-year-old.

/** Cheap syllable proxy: count maximal runs of vowels after stripping trailing silent e/es. */
function approxSyllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (w.endsWith('es') && w.length > 3) w = w.slice(0, -2)
  else if (w.endsWith('e') && w.length > 2) w = w.slice(0, -1)
  const matches = w.match(/[aeiouy]+/g)
  return matches ? matches.length : 1
}

const ALL_SURFACES: ArtHelpSurface[] = [
  'stickers',
  'sketch',
  'bookImages',
  'generateBook',
  'kitArt',
  'workshop',
  'avatarPhoto',
]

describe('kid readability bar', () => {
  for (const surface of ALL_SURFACES) {
    describe(`surface: ${surface}`, () => {
      const content = artHelp(surface, 'kid')

      it('every kid line ends with a period', () => {
        for (const section of content.sections) {
          for (const line of section.lines) {
            expect(line, `line: "${line}"`).toMatch(/\.\s*$/)
          }
        }
      })

      it('every kid line is at most 8 words', () => {
        for (const section of content.sections) {
          for (const line of section.lines) {
            const wordCount = line.trim().split(/\s+/).length
            expect(wordCount, `line: "${line}" has ${wordCount} words`).toBeLessThanOrEqual(8)
          }
        }
      })

      it('no kid word exceeds 2 syllables by vowel-group proxy', () => {
        for (const section of content.sections) {
          for (const line of section.lines) {
            const words = line.replace(/[.,!?;:'"]/g, '').trim().split(/\s+/)
            for (const word of words) {
              if (!word) continue
              const syllables = approxSyllables(word)
              expect(
                syllables,
                `word "${word}" in line "${line}" has ${syllables} syllables`,
              ).toBeLessThanOrEqual(2)
            }
          }
        }
      })
    })
  }
})

// ── styleBlurb ──────────────────────────────────────────────────

describe('styleBlurb', () => {
  it('returns a blurb for every GENERATION_STYLES id (book looks)', () => {
    for (const style of GENERATION_STYLES) {
      const parent = styleBlurb(style.value, 'parent')
      const kid = styleBlurb(style.value, 'kid')
      expect(parent, `missing parent blurb for "${style.value}"`).toBeTruthy()
      expect(kid, `missing kid blurb for "${style.value}"`).toBeTruthy()
      expect(parent.length).toBeGreaterThan(10)
    }
  })

  it('returns a blurb for every FANCY_STYLE_OPTIONS id (sticker looks)', () => {
    for (const opt of FANCY_STYLE_OPTIONS) {
      const parent = styleBlurb(opt.id, 'parent')
      const kid = styleBlurb(opt.id, 'kid')
      expect(parent, `missing parent blurb for "${opt.id}"`).toBeTruthy()
      expect(kid, `missing kid blurb for "${opt.id}"`).toBeTruthy()
    }
  })

  it('returns a fallback for unknown style ids', () => {
    expect(styleBlurb('nonexistent', 'parent')).toBe('A look for your picture.')
    expect(styleBlurb('nonexistent', 'kid')).toBe('A look for your picture.')
  })
})

// ── artHelpStyles ────────────────────────────────────────────────

describe('artHelpStyles', () => {
  it('returns book styles for bookImages and generateBook', () => {
    const bookStyles = artHelpStyles('bookImages')
    expect(bookStyles.length).toBe(GENERATION_STYLES.length)
    expect(bookStyles.map((s) => s.id)).toEqual(GENERATION_STYLES.map((s) => s.value))

    const genStyles = artHelpStyles('generateBook')
    expect(genStyles).toEqual(bookStyles)
  })

  it('returns sticker styles for stickers and sketch', () => {
    const stickerStyles = artHelpStyles('stickers')
    expect(stickerStyles.length).toBe(FANCY_STYLE_OPTIONS.length)
    expect(stickerStyles.map((s) => s.id)).toEqual(FANCY_STYLE_OPTIONS.map((o) => o.id))

    const sketchStyles = artHelpStyles('sketch')
    expect(sketchStyles).toEqual(stickerStyles)
  })

  it('returns empty for surfaces with no style picker', () => {
    expect(artHelpStyles('kitArt')).toEqual([])
    expect(artHelpStyles('workshop')).toEqual([])
    expect(artHelpStyles('avatarPhoto')).toEqual([])
  })
})

// ── artHelp ──────────────────────────────────────────────────────

describe('artHelp', () => {
  for (const surface of ALL_SURFACES) {
    for (const audience of ['kid', 'parent'] as ArtHelpAudience[]) {
      it(`returns content for ${surface} / ${audience}`, () => {
        const content = artHelp(surface, audience)
        expect(content.title).toBeTruthy()
        expect(content.sections.length).toBeGreaterThan(0)
        expect(content.sections.every((s) => s.id && s.heading)).toBe(true)
      })
    }
  }

  it('every surface has a budget section', () => {
    for (const surface of ALL_SURFACES) {
      const content = artHelp(surface, 'parent')
      const budgetSection = content.sections.find((s) => s.id === 'budget')
      expect(budgetSection, `${surface} missing budget section`).toBeDefined()
    }
  })

  it('every surface has a "never" section (charter honesty rail)', () => {
    for (const surface of ALL_SURFACES) {
      const content = artHelp(surface, 'parent')
      const neverSection = content.sections.find((s) => s.id === 'never')
      expect(neverSection, `${surface} missing never section`).toBeDefined()
    }
  })

  it('bookImages and generateBook have a styles section', () => {
    for (const surface of ['bookImages', 'generateBook'] as ArtHelpSurface[]) {
      const content = artHelp(surface, 'parent')
      expect(content.sections.some((s) => s.id === 'styles')).toBe(true)
    }
  })

  it('bookImages has a fit section (FEAT-177)', () => {
    for (const audience of ['kid', 'parent'] as ArtHelpAudience[]) {
      const content = artHelp('bookImages', audience)
      expect(content.sections.some((s) => s.id === 'fit')).toBe(true)
    }
  })

  it('generateBook parent has a level section (FEAT-176)', () => {
    const content = artHelp('generateBook', 'parent')
    expect(content.sections.some((s) => s.id === 'level')).toBe(true)
  })
})

// ── artBudgetLines ───────────────────────────────────────────────

describe('artBudgetLines', () => {
  it('uncapped parent gets the uncapped message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: Infinity, capped: false }
    const lines = artBudgetLines('parent', budget)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('not capped')
  })

  it('uncapped kid gets a friendly message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: Infinity, capped: false }
    const lines = artBudgetLines('kid', budget)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('lots')
  })

  it('capped with zero remaining → exhausted message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 0, capped: true }
    const parentLines = artBudgetLines('parent', budget)
    expect(parentLines[0]).toContain('None left')
    expect(parentLines[0]).toContain('resets')

    const kidLines = artBudgetLines('kid', budget)
    expect(kidLines[0]).toContain('used all')
  })

  it('capped with negative remaining → exhausted message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: -5, capped: true }
    const lines = artBudgetLines('parent', budget)
    expect(lines[0]).toContain('None left')
  })

  it('capped with remaining → shows count', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 42, capped: true }
    const parentLines = artBudgetLines('parent', budget)
    expect(parentLines[0]).toContain('42')
    expect(parentLines[0]).toContain('100')

    const kidLines = artBudgetLines('kid', budget)
    expect(kidLines[0]).toContain('42')
  })
})

// ── generateHint ────────────────────────────────────────────────

describe('generateHint', () => {
  describe('kid audience', () => {
    it('single picture door → "Makes 1 picture. Uses 1 art."', () => {
      const hint = generateHint('bookScene', 'kid', 1)
      expect(hint).toContain('Makes 1 picture')
      expect(hint).toContain('Uses 1 art')
    })

    it('sticker door uses "sticker" noun', () => {
      const hint = generateHint('makeSticker', 'kid', 1)
      expect(hint).toContain('1 sticker')
      expect(hint).not.toContain('picture')
    })

    it('batch count → plural', () => {
      const hint = generateHint('illustrateBook', 'kid', 5)
      expect(hint).toContain('5 pictures')
      expect(hint).toContain('5 art')
    })

    it('batch sticker count → plural stickers', () => {
      const hint = generateHint('kitArtBatch', 'kid', 3)
      expect(hint).toContain('3 stickers')
    })

    it('count 0 → "Makes no pictures. Uses no art."', () => {
      const hint = generateHint('bookScene', 'kid', 0)
      expect(hint).toContain('no pictures')
      expect(hint).toContain('no art')
    })

    it('negative count floors to 0', () => {
      const hint = generateHint('bookScene', 'kid', -3)
      expect(hint).toContain('no pictures')
    })

    it('avatarPhoto → non-picture subject', () => {
      const hint = generateHint('avatarPhoto', 'kid', 1)
      expect(hint).toContain('Reads your photo')
      expect(hint).not.toContain('picture')
    })

    it('atMost → "Up to N"', () => {
      const hint = generateHint('workshopGame', 'kid', 8, { atMost: true })
      expect(hint).toContain('Up to 8 pictures')
      expect(hint).toContain('Up to 8 art')
    })

    it('atMost with count 0 → no "Up to"', () => {
      const hint = generateHint('workshopGame', 'kid', 0, { atMost: true })
      expect(hint).not.toContain('Up to')
    })
  })

  describe('parent audience', () => {
    it('single call → "1 paid image call"', () => {
      const hint = generateHint('bookScene', 'parent', 1)
      expect(hint).toContain('1 paid image call')
    })

    it('batch → "N paid image calls"', () => {
      const hint = generateHint('illustrateBook', 'parent', 6)
      expect(hint).toContain('6 paid image calls')
    })

    it('count 0 → "nothing to pay for"', () => {
      const hint = generateHint('illustrateBook', 'parent', 0)
      expect(hint).toContain('No pictures to make')
      expect(hint).toContain('nothing to pay for')
    })

    it('atMost → "up to N"', () => {
      const hint = generateHint('workshopGame', 'parent', 10, { atMost: true })
      expect(hint).toContain('up to 10 paid image calls')
    })

    it('includes the door subject', () => {
      const hint = generateHint('makeSticker', 'parent', 1)
      expect(hint).toContain('One sticker from your words')
    })
  })

  describe('conditional door (revisePagePicture)', () => {
    it('kid → conditional wording regardless of count', () => {
      const hint = generateHint('revisePagePicture', 'kid', 5)
      expect(hint).toContain('Changes the words')
      expect(hint).toContain('may change too')
      expect(hint).not.toContain('5')
    })

    it('parent → conditional wording', () => {
      const hint = generateHint('revisePagePicture', 'parent', 1)
      expect(hint).toContain('if the picture is redrawn')
      expect(hint).toContain('1 paid image call')
    })
  })

  describe('fractional count floors', () => {
    it('fractional count is floored', () => {
      const hint = generateHint('bookScene', 'kid', 2.7)
      expect(hint).toContain('2 pictures')
    })
  })
})

// ── Kid budget lines readability ─────────────────────────────────

describe('kid budget lines readability', () => {
  const budgetStates: ArtBudgetState[] = [
    { limit: 100, remaining: Infinity, capped: false },
    { limit: 100, remaining: 0, capped: true },
    { limit: 100, remaining: 42, capped: true },
  ]

  for (const budget of budgetStates) {
    it(`budget(remaining=${budget.remaining}, capped=${budget.capped}) lines end with a period`, () => {
      const lines = artBudgetLines('kid', budget)
      for (const line of lines) {
        expect(line, `line: "${line}"`).toMatch(/\.\s*$/)
      }
    })
  }
})
