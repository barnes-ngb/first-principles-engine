import { describe, it, expect } from 'vitest'
import { inferBookTheme } from './bookThemeInference'

describe('inferBookTheme', () => {
  // ── sight_words (highest priority — any words present) ────────

  it('returns sight_words when words list is non-empty', () => {
    expect(inferBookTheme('a dragon adventure', ['the', 'is'], '')).toBe('sight_words')
  })

  it('returns sight_words even with empty idea and style', () => {
    expect(inferBookTheme('', ['cat'], '')).toBe('sight_words')
  })

  it('sight_words takes priority over keyword matches', () => {
    expect(inferBookTheme('minecraft adventure', ['go'], 'fantasy')).toBe('sight_words')
  })

  // ── minecraft ─────────────────────────────────────────────────

  it.each([
    'minecraft', 'creeper', 'cave', 'nether',
    'enderman', 'pickaxe', 'diamond', 'crafting',
  ])('returns minecraft for keyword "%s" in idea', (keyword) => {
    expect(inferBookTheme(`A story about ${keyword}`, [], '')).toBe('minecraft')
  })

  it('matches minecraft keywords in style too', () => {
    expect(inferBookTheme('some story', [], 'minecraft blocks')).toBe('minecraft')
  })

  it('is case-insensitive for minecraft keywords', () => {
    expect(inferBookTheme('MINECRAFT adventure', [], '')).toBe('minecraft')
  })

  // ── animals ───────────────────────────────────────────────────

  it.each([
    'animal', 'dog', 'cat', 'bunny', 'rabbit', 'bear',
    'lion', 'horse', 'pig', 'bird', 'fish', 'fox', 'deer',
    'whale', 'elephant',
  ])('returns animals for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`A ${keyword} story`, [], '')).toBe('animals')
  })

  // ── fantasy ───────────────────────────────────────────────────

  it.each([
    'dragon', 'fairy', 'wizard', 'magic', 'princess',
    'castle', 'unicorn', 'enchant', 'potion',
  ])('returns fantasy for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`A ${keyword} tale`, [], '')).toBe('fantasy')
  })

  // ── adventure ─────────────────────────────────────────────────

  it.each([
    'adventure', 'quest', 'hero', 'journey', 'explore',
    'mission', 'treasure', 'sword', 'knight',
  ])('returns adventure for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`The ${keyword}`, [], '')).toBe('adventure')
  })

  // ── family ────────────────────────────────────────────────────

  it.each([
    'family', 'mom', 'dad', 'brother', 'sister', 'grandma', 'grandpa',
  ])('returns family for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`A ${keyword} story`, [], '')).toBe('family')
  })

  // ── science ───────────────────────────────────────────────────

  it.each([
    'science', 'robot', 'space', 'planet', 'experiment', 'lab',
  ])('returns science for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`A ${keyword} story`, [], '')).toBe('science')
  })

  // ── faith ─────────────────────────────────────────────────────

  it.each([
    'faith', 'god', 'jesus', 'prayer', 'bible', 'church',
  ])('returns faith for keyword "%s"', (keyword) => {
    expect(inferBookTheme(`A story about ${keyword}`, [], '')).toBe('faith')
  })

  // ── priority (first match wins) ──────────────────────────────

  it('minecraft beats animals when both present', () => {
    expect(inferBookTheme('minecraft cat adventure', [], '')).toBe('minecraft')
  })

  it('animals beats fantasy when both present', () => {
    expect(inferBookTheme('a dragon cat story', [], '')).toBe('animals')
  })

  // ── other (no match) ─────────────────────────────────────────

  it('returns other for unrecognised text', () => {
    expect(inferBookTheme('a story about cooking pancakes', [], '')).toBe('other')
  })

  it('returns other for empty inputs', () => {
    expect(inferBookTheme('', [], '')).toBe('other')
  })

  // ── combined idea + style ────────────────────────────────────

  it('matches keywords in style even if idea is empty', () => {
    expect(inferBookTheme('', [], 'a dragon style')).toBe('fantasy')
  })

  it('combines idea and style for matching', () => {
    expect(inferBookTheme('some random idea', [], 'with a unicorn')).toBe('fantasy')
  })
})
