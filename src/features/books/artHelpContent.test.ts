import { describe, expect, it } from 'vitest'

import { GENERATION_STYLES } from './bookTypes'
import { FANCY_STYLE_OPTIONS } from './drawingStickerStyles'
import type {
  ArtBudgetState,
  ArtHelpAudience,
  ArtHelpDoor,
  ArtHelpSurface,
} from './artHelpContent'
import {
  artBudgetLines,
  artHelp,
  artHelpStyles,
  generateHint,
  styleBlurb,
} from './artHelpContent'

const ALL_SURFACES: ArtHelpSurface[] = [
  'stickers',
  'sketch',
  'bookImages',
  'generateBook',
  'kitArt',
  'workshop',
  'avatarPhoto',
]

const ALL_AUDIENCES: ArtHelpAudience[] = ['kid', 'parent']

const ALL_DOORS: ArtHelpDoor[] = [
  'makeSticker',
  'makeItFancy',
  'addVersion',
  'makeVersions',
  'bookScene',
  'illustrateBook',
  'kitArt',
  'kitArtBatch',
  'workshopGame',
  'workshopRegenerate',
  'avatarPhoto',
  'revisePagePicture',
]

// ── Readability bar ────────────────────────────────────────────
// Cheap vowel-group syllable proxy matching the module header's description.

function vowelGroupCount(word: string): number {
  const stripped = word.replace(/e?s?$/, '') || word
  const groups = stripped.match(/[aeiouyAEIOUY]+/g)
  return groups ? groups.length : 0
}

function assertKidReadability(lines: string[]) {
  for (const line of lines) {
    const words = line.replace(/[.,!?'"()]/g, '').split(/\s+/).filter(Boolean)
    expect(words.length).toBeLessThanOrEqual(8)
    for (const word of words) {
      // Allow small numbers and symbols through
      if (/^\d+$/.test(word)) continue
      expect(
        vowelGroupCount(word),
        `"${word}" in "${line}" exceeds 2 syllables`,
      ).toBeLessThanOrEqual(2)
    }
  }
}

// ── styleBlurb ─────────────────────────────────────────────────

describe('styleBlurb', () => {
  const bookIds = GENERATION_STYLES.map((s) => s.value)
  const stickerIds = FANCY_STYLE_OPTIONS.map((o) => o.id)
  const allIds = [...new Set([...bookIds, ...stickerIds])]

  it('covers every id in both pickers', () => {
    for (const id of allIds) {
      for (const audience of ALL_AUDIENCES) {
        const blurb = styleBlurb(id, audience)
        expect(blurb).toBeTruthy()
        expect(blurb).not.toBe('A look for your picture.')
      }
    }
  })

  it('returns a generic fallback for an unknown id', () => {
    expect(styleBlurb('unknown-style-xyz', 'kid')).toBe('A look for your picture.')
    expect(styleBlurb('unknown-style-xyz', 'parent')).toBe('A look for your picture.')
  })

  it('kid blurbs are short and simple', () => {
    for (const id of allIds) {
      const blurb = styleBlurb(id, 'kid')
      // Each kid blurb is one or two short sentences
      const sentences = blurb.split('.').filter((s) => s.trim())
      for (const sentence of sentences) {
        const words = sentence.trim().split(/\s+/).filter(Boolean)
        expect(words.length).toBeLessThanOrEqual(8)
      }
    }
  })

  it('parent blurbs are longer than kid blurbs', () => {
    for (const id of allIds) {
      const kid = styleBlurb(id, 'kid')
      const parent = styleBlurb(id, 'parent')
      expect(parent.length).toBeGreaterThan(kid.length)
    }
  })
})

// ── artHelpStyles ──────────────────────────────────────────────

describe('artHelpStyles', () => {
  it('bookImages and generateBook return GENERATION_STYLES entries', () => {
    const bookStyles = artHelpStyles('bookImages')
    const genStyles = artHelpStyles('generateBook')
    expect(bookStyles.map((s) => s.id)).toEqual(GENERATION_STYLES.map((s) => s.value))
    expect(genStyles.map((s) => s.id)).toEqual(GENERATION_STYLES.map((s) => s.value))
  })

  it('stickers and sketch return FANCY_STYLE_OPTIONS entries', () => {
    const stickerStyles = artHelpStyles('stickers')
    const sketchStyles = artHelpStyles('sketch')
    expect(stickerStyles.map((s) => s.id)).toEqual(FANCY_STYLE_OPTIONS.map((o) => o.id))
    expect(sketchStyles.map((s) => s.id)).toEqual(FANCY_STYLE_OPTIONS.map((o) => o.id))
  })

  it('kitArt, workshop, and avatarPhoto return empty (no style picker)', () => {
    expect(artHelpStyles('kitArt')).toEqual([])
    expect(artHelpStyles('workshop')).toEqual([])
    expect(artHelpStyles('avatarPhoto')).toEqual([])
  })
})

// ── artHelp ────────────────────────────────────────────────────

describe('artHelp', () => {
  it('returns content for every surface × audience combination', () => {
    for (const surface of ALL_SURFACES) {
      for (const audience of ALL_AUDIENCES) {
        const content = artHelp(surface, audience)
        expect(content.title).toBeTruthy()
        expect(content.sections.length).toBeGreaterThan(0)
      }
    }
  })

  it('every surface has budget and never sections', () => {
    for (const surface of ALL_SURFACES) {
      for (const audience of ALL_AUDIENCES) {
        const content = artHelp(surface, audience)
        const ids = content.sections.map((s) => s.id)
        expect(ids).toContain('budget')
        expect(ids).toContain('never')
      }
    }
  })

  it('kid copy lines pass the readability bar', () => {
    for (const surface of ALL_SURFACES) {
      const content = artHelp(surface, 'kid')
      for (const section of content.sections) {
        // The 'styles' section has empty lines (filled from artHelpStyles)
        if (section.id === 'styles') continue
        assertKidReadability(section.lines)
      }
    }
  })

  it('styles section exists on surfaces with style pickers', () => {
    for (const surface of ['bookImages', 'generateBook', 'stickers', 'sketch'] as const) {
      const content = artHelp(surface, 'parent')
      expect(content.sections.map((s) => s.id)).toContain('styles')
    }
  })

  it('generateBook parent content includes the reading level section', () => {
    const content = artHelp('generateBook', 'parent')
    expect(content.sections.map((s) => s.id)).toContain('level')
  })

  it('bookImages content includes the fit section', () => {
    for (const audience of ALL_AUDIENCES) {
      const content = artHelp('bookImages', audience)
      expect(content.sections.map((s) => s.id)).toContain('fit')
    }
  })
})

// ── artBudgetLines ─────────────────────────────────────────────

describe('artBudgetLines', () => {
  it('uncapped parent gets the uncapped message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 100, capped: false }
    const lines = artBudgetLines('parent', budget)
    expect(lines.some((l) => l.includes('not capped'))).toBe(true)
  })

  it('uncapped kid gets an encouraging message', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 100, capped: false }
    const lines = artBudgetLines('kid', budget)
    expect(lines.some((l) => l.includes('lots'))).toBe(true)
  })

  it('remaining > 0 shows the count', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 42, capped: true }
    const kidLines = artBudgetLines('kid', budget)
    const parentLines = artBudgetLines('parent', budget)
    expect(kidLines.some((l) => l.includes('42'))).toBe(true)
    expect(parentLines.some((l) => l.includes('42'))).toBe(true)
    expect(parentLines.some((l) => l.includes('100'))).toBe(true)
  })

  it('remaining <= 0 says used all / none left', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: 0, capped: true }
    const kidLines = artBudgetLines('kid', budget)
    const parentLines = artBudgetLines('parent', budget)
    expect(kidLines.some((l) => /used all/i.test(l))).toBe(true)
    expect(parentLines.some((l) => /none left/i.test(l))).toBe(true)
  })

  it('negative remaining still reads as exhausted', () => {
    const budget: ArtBudgetState = { limit: 100, remaining: -5, capped: true }
    const lines = artBudgetLines('kid', budget)
    expect(lines.some((l) => /used all/i.test(l))).toBe(true)
  })
})

// ── generateHint ───────────────────────────────────────────────

describe('generateHint', () => {
  it('single picture for a kid', () => {
    expect(generateHint('bookScene', 'kid', 1)).toBe(
      'Makes 1 picture. Uses 1 art.',
    )
  })

  it('multiple pictures for a kid', () => {
    expect(generateHint('illustrateBook', 'kid', 5)).toBe(
      'Makes 5 pictures. Uses 5 art.',
    )
  })

  it('zero count for a kid', () => {
    expect(generateHint('illustrateBook', 'kid', 0)).toBe(
      'Makes no pictures. Uses no art.',
    )
  })

  it('zero count for a parent', () => {
    const hint = generateHint('illustrateBook', 'parent', 0)
    expect(hint).toMatch(/no pictures/i)
    expect(hint).toMatch(/nothing to pay/i)
  })

  it('sticker doors say sticker not picture', () => {
    expect(generateHint('makeSticker', 'kid', 1)).toMatch(/sticker/)
    expect(generateHint('kitArt', 'kid', 1)).toMatch(/sticker/)
    expect(generateHint('kitArtBatch', 'kid', 3)).toMatch(/stickers/)
  })

  it('non-sticker doors say picture', () => {
    expect(generateHint('bookScene', 'kid', 1)).toMatch(/picture/)
  })

  it('atMost option adds "Up to" wording', () => {
    const kid = generateHint('workshopGame', 'kid', 7, { atMost: true })
    expect(kid).toMatch(/Up to/)
    expect(kid).toContain('7')

    const parent = generateHint('workshopGame', 'parent', 7, { atMost: true })
    expect(parent).toMatch(/up to/)
    expect(parent).toContain('7')
  })

  it('atMost with zero does not say "Up to"', () => {
    const hint = generateHint('workshopGame', 'kid', 0, { atMost: true })
    expect(hint).not.toMatch(/Up to/)
  })

  it('conditional door (revisePagePicture) uses special wording', () => {
    const kid = generateHint('revisePagePicture', 'kid', 1)
    const parent = generateHint('revisePagePicture', 'parent', 1)
    // Should not mention picture counts
    expect(kid).not.toMatch(/Makes \d/)
    expect(parent).not.toMatch(/Makes \d/)
    // Should mention words changing
    expect(kid).toMatch(/words/i)
    expect(parent).toMatch(/words/i)
  })

  it('conditional door ignores count', () => {
    const a = generateHint('revisePagePicture', 'kid', 1)
    const b = generateHint('revisePagePicture', 'kid', 99)
    expect(a).toBe(b)
  })

  it('avatarPhoto kid gets the non-picture subject', () => {
    const kid = generateHint('avatarPhoto', 'kid', 1)
    expect(kid).toMatch(/Reads your photo/)
    expect(kid).not.toMatch(/picture/)
  })

  it('parent hint includes the door subject', () => {
    const hint = generateHint('bookScene', 'parent', 1)
    expect(hint).toMatch(/One picture from the words you type/)
    expect(hint).toMatch(/1 paid image call/)
  })

  it('parent multiple hint pluralizes paid calls', () => {
    const hint = generateHint('illustrateBook', 'parent', 3)
    expect(hint).toMatch(/3 paid image calls/)
  })

  it('fractional counts are floored', () => {
    expect(generateHint('bookScene', 'kid', 2.7)).toBe(
      'Makes 2 pictures. Uses 2 art.',
    )
  })

  it('negative counts are clamped to zero', () => {
    expect(generateHint('bookScene', 'kid', -3)).toBe(
      'Makes no pictures. Uses no art.',
    )
  })

  it('every door returns a string for both audiences', () => {
    for (const door of ALL_DOORS) {
      for (const audience of ALL_AUDIENCES) {
        const hint = generateHint(door, audience)
        expect(hint).toBeTruthy()
        expect(typeof hint).toBe('string')
      }
    }
  })
})
