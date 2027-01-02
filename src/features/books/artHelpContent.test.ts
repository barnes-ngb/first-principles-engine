import { describe, expect, it } from 'vitest'

import {
  artHelp,
  artHelpStyles,
  artBudgetLines,
  generateHint,
  styleBlurb,
} from './artHelpContent'
import type {
  ArtHelpSurface,
  ArtHelpAudience,
  ArtHelpDoor,
  ArtBudgetState,
} from './artHelpContent'
import { GENERATION_STYLES } from './bookTypes'
import { FANCY_STYLE_OPTIONS } from './drawingStickerStyles'

// ── Every surface × audience returns well-formed content ───────

const SURFACES: ArtHelpSurface[] = [
  'stickers', 'sketch', 'bookImages', 'generateBook', 'kitArt', 'workshop', 'avatarPhoto',
]
const AUDIENCES: ArtHelpAudience[] = ['kid', 'parent']

describe('artHelp', () => {
  for (const surface of SURFACES) {
    for (const audience of AUDIENCES) {
      it(`returns content for ${surface} / ${audience}`, () => {
        const content = artHelp(surface, audience)
        expect(content.title).toBeTruthy()
        expect(content.sections.length).toBeGreaterThan(0)
        for (const section of content.sections) {
          expect(section.id).toBeTruthy()
          expect(section.heading).toBeTruthy()
        }
      })
    }
  }

  it('every surface has a budget section', () => {
    for (const surface of SURFACES) {
      for (const audience of AUDIENCES) {
        const content = artHelp(surface, audience)
        const budget = content.sections.find((s) => s.id === 'budget')
        expect(budget, `${surface}/${audience} missing budget`).toBeDefined()
        expect(budget!.lines.length).toBeGreaterThan(0)
      }
    }
  })

  it('every surface has a "never" section', () => {
    for (const surface of SURFACES) {
      for (const audience of AUDIENCES) {
        const content = artHelp(surface, audience)
        const never = content.sections.find((s) => s.id === 'never')
        expect(never, `${surface}/${audience} missing never`).toBeDefined()
      }
    }
  })
})

// ── Kid readability bar ────────────────────────────────────────

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!clean) return 0
  const noTrailingE = clean.replace(/e(s)?$/, '')
  const vowelGroups = noTrailingE.match(/[aeiouy]+/g)
  return Math.max(1, vowelGroups?.length ?? 1)
}

describe('kid copy readability bar', () => {
  for (const surface of SURFACES) {
    const content = artHelp(surface, 'kid')
    for (const section of content.sections) {
      if (section.id === 'styles') continue
      for (const line of section.lines) {
        it(`kid line is readable: "${line.slice(0, 50)}…"`, () => {
          const words = line.split(/\s+/)
          expect(words.length).toBeLessThanOrEqual(8)
          expect(line).toMatch(/\.$/)
          for (const word of words) {
            const syllables = countSyllables(word)
            expect(
              syllables,
              `"${word}" has ${syllables} syllables (max 2)`,
            ).toBeLessThanOrEqual(2)
          }
        })
      }
    }
  }
})

// ── artHelpStyles ──────────────────────────────────────────────

describe('artHelpStyles', () => {
  it('returns book illustration styles for bookImages', () => {
    const styles = artHelpStyles('bookImages')
    expect(styles.length).toBe(GENERATION_STYLES.length)
    expect(styles.map((s) => s.id)).toEqual(GENERATION_STYLES.map((g) => g.value))
  })

  it('returns book illustration styles for generateBook', () => {
    expect(artHelpStyles('generateBook').length).toBe(GENERATION_STYLES.length)
  })

  it('returns sticker styles for stickers', () => {
    const styles = artHelpStyles('stickers')
    expect(styles.length).toBe(FANCY_STYLE_OPTIONS.length)
  })

  it('returns sticker styles for sketch', () => {
    expect(artHelpStyles('sketch').length).toBe(FANCY_STYLE_OPTIONS.length)
  })

  it('returns empty for kitArt (fixed look)', () => {
    expect(artHelpStyles('kitArt')).toEqual([])
  })

  it('returns empty for workshop (fixed look)', () => {
    expect(artHelpStyles('workshop')).toEqual([])
  })

  it('returns empty for avatarPhoto (no picture)', () => {
    expect(artHelpStyles('avatarPhoto')).toEqual([])
  })
})

// ── styleBlurb coverage ────────────────────────────────────────

describe('styleBlurb', () => {
  it('every book illustration style has a blurb', () => {
    for (const style of GENERATION_STYLES) {
      for (const audience of AUDIENCES) {
        const blurb = styleBlurb(style.value, audience)
        expect(blurb.length, `${style.value}/${audience}`).toBeGreaterThan(10)
      }
    }
  })

  it('every sticker style has a blurb', () => {
    for (const style of FANCY_STYLE_OPTIONS) {
      for (const audience of AUDIENCES) {
        const blurb = styleBlurb(style.id, audience)
        expect(blurb.length, `${style.id}/${audience}`).toBeGreaterThan(10)
      }
    }
  })

  it('falls back for an unknown style', () => {
    expect(styleBlurb('nonexistent', 'kid')).toBe('A look for your picture.')
    expect(styleBlurb('nonexistent', 'parent')).toBe('A look for your picture.')
  })
})

// ── artBudgetLines ─────────────────────────────────────────────

describe('artBudgetLines', () => {
  it('uncapped parent gets the uncapped message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 100, capped: false }
    const lines = artBudgetLines('parent', budget)
    expect(lines[0]).toMatch(/not capped/)
  })

  it('uncapped kid gets "lots of art left"', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 100, capped: false }
    const lines = artBudgetLines('kid', budget)
    expect(lines[0]).toMatch(/lots of art/)
  })

  it('capped kid at zero gets "used all your art"', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 0, capped: true }
    const lines = artBudgetLines('kid', budget)
    expect(lines[0]).toMatch(/used all/)
  })

  it('capped parent at zero mentions reset', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 0, capped: true }
    const lines = artBudgetLines('parent', budget)
    expect(lines[0]).toMatch(/None left/)
  })

  it('capped kid with remaining shows the number', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 42, capped: true }
    const lines = artBudgetLines('kid', budget)
    expect(lines[0]).toContain('42')
  })

  it('capped parent with remaining shows remaining out of limit', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 42, capped: true }
    const lines = artBudgetLines('parent', budget)
    expect(lines[0]).toContain('42')
    expect(lines[0]).toContain('100')
  })
})

// ── generateHint ───────────────────────────────────────────────

const COUNTING_DOORS: ArtHelpDoor[] = [
  'makeSticker', 'makeItFancy', 'addVersion', 'makeVersions',
  'bookScene', 'illustrateBook', 'kitArt', 'kitArtBatch',
  'workshopGame', 'workshopRegenerate', 'avatarPhoto',
]

describe('generateHint', () => {
  it('every counting door produces a non-empty hint for both audiences', () => {
    for (const door of COUNTING_DOORS) {
      for (const audience of AUDIENCES) {
        const hint = generateHint(door, audience, 1)
        expect(hint.length, `${door}/${audience}`).toBeGreaterThan(0)
      }
    }
  })

  it('count=0 for a kid says "Makes no pictures"', () => {
    expect(generateHint('illustrateBook', 'kid', 0)).toMatch(/no picture/)
  })

  it('count=0 for a parent says "No pictures to make here"', () => {
    expect(generateHint('illustrateBook', 'parent', 0)).toMatch(/No pictures/)
  })

  it('count=1 says singular for a kid', () => {
    const hint = generateHint('bookScene', 'kid', 1)
    expect(hint).toMatch(/1 picture/)
    expect(hint).not.toMatch(/pictures/)
  })

  it('count=5 says plural for a kid', () => {
    const hint = generateHint('illustrateBook', 'kid', 5)
    expect(hint).toMatch(/5 pictures/)
  })

  it('sticker doors say "sticker" not "picture" for kids', () => {
    expect(generateHint('makeSticker', 'kid', 1)).toMatch(/1 sticker/)
    expect(generateHint('kitArt', 'kid', 1)).toMatch(/1 sticker/)
  })

  it('parent hint says "paid image call" not "art budget"', () => {
    const hint = generateHint('bookScene', 'parent', 1)
    expect(hint).toMatch(/paid image call/)
  })

  it('parent hint says plural calls for count > 1', () => {
    const hint = generateHint('illustrateBook', 'parent', 5)
    expect(hint).toMatch(/5 paid image calls/)
  })

  it('atMost flag adds "Up to" for kid', () => {
    const hint = generateHint('workshopGame', 'kid', 8, { atMost: true })
    expect(hint).toMatch(/Up to/)
  })

  it('atMost flag adds "up to" for parent', () => {
    const hint = generateHint('workshopGame', 'parent', 8, { atMost: true })
    expect(hint).toMatch(/up to/)
  })

  it('atMost with count=0 does not say "up to"', () => {
    const hint = generateHint('workshopGame', 'kid', 0, { atMost: true })
    expect(hint).not.toMatch(/Up to/)
  })

  it('avatarPhoto kid gets special non-picture subject', () => {
    const hint = generateHint('avatarPhoto', 'kid', 1)
    expect(hint).toMatch(/Reads your photo/)
  })

  it('conditional door (revisePagePicture) ignores count', () => {
    const hint1 = generateHint('revisePagePicture', 'kid', 1)
    const hint5 = generateHint('revisePagePicture', 'kid', 5)
    expect(hint1).toBe(hint5)
    expect(hint1).toMatch(/may change/)
  })

  it('conditional door parent says "if the picture is redrawn"', () => {
    const hint = generateHint('revisePagePicture', 'parent')
    expect(hint).toMatch(/if the picture is redrawn/)
  })

  it('negative count is clamped to 0', () => {
    const hint = generateHint('bookScene', 'kid', -3)
    expect(hint).toMatch(/no picture/)
  })

  it('fractional count is floored', () => {
    const hint = generateHint('bookScene', 'kid', 2.7)
    expect(hint).toMatch(/2 picture/)
  })
})
