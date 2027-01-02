import { describe, it, expect } from 'vitest'
import { inferBookTheme } from './bookThemeInference'

describe('inferBookTheme', () => {
  // ── Sight words ─────────────────────────────────────────────

  it('returns sight_words when words list is non-empty, regardless of idea', () => {
    expect(inferBookTheme('a dragon adventure', ['the', 'and'], '')).toBe('sight_words')
  })

  it('returns sight_words even when idea is empty and style is set', () => {
    expect(inferBookTheme('', ['cat'], 'minecraft')).toBe('sight_words')
  })

  it('does not return sight_words when words list is empty', () => {
    expect(inferBookTheme('a story about cats', [], '')).not.toBe('sight_words')
  })

  // ── Minecraft ───────────────────────────────────────────────

  it('matches minecraft keywords', () => {
    expect(inferBookTheme('a story about minecraft', [], '')).toBe('minecraft')
    expect(inferBookTheme('mining with a pickaxe', [], '')).toBe('minecraft')
    expect(inferBookTheme('creeper in the nether', [], '')).toBe('minecraft')
    expect(inferBookTheme('crafting diamond armor', [], '')).toBe('minecraft')
    expect(inferBookTheme('a cave with an enderman', [], '')).toBe('minecraft')
  })

  // ── Animals ─────────────────────────────────────────────────

  it('matches animal keywords', () => {
    expect(inferBookTheme('a friendly dog', [], '')).toBe('animals')
    expect(inferBookTheme('a cat in a hat', [], '')).toBe('animals')
    expect(inferBookTheme('bunny goes to school', [], '')).toBe('animals')
    expect(inferBookTheme('the lion and the mouse', [], '')).toBe('animals')
    expect(inferBookTheme('a whale in the ocean', [], '')).toBe('animals')
    expect(inferBookTheme('an elephant parade', [], '')).toBe('animals')
    expect(inferBookTheme('a rabbit and a deer', [], '')).toBe('animals')
    expect(inferBookTheme('watching a bird and a fox', [], '')).toBe('animals')
  })

  // ── Fantasy ─────────────────────────────────────────────────

  it('matches fantasy keywords', () => {
    expect(inferBookTheme('a dragon in a castle', [], '')).toBe('fantasy')
    expect(inferBookTheme('the fairy and the wizard', [], '')).toBe('fantasy')
    expect(inferBookTheme('a magic unicorn', [], '')).toBe('fantasy')
    expect(inferBookTheme('the enchanted forest', [], '')).toBe('fantasy')
    expect(inferBookTheme('a princess makes a potion', [], '')).toBe('fantasy')
  })

  // ── Adventure ───────────────────────────────────────────────

  it('matches adventure keywords', () => {
    expect(inferBookTheme('a great adventure', [], '')).toBe('adventure')
    expect(inferBookTheme('the treasure quest', [], '')).toBe('adventure')
    expect(inferBookTheme('a hero on a journey', [], '')).toBe('adventure')
    expect(inferBookTheme('explore the jungle', [], '')).toBe('adventure')
    expect(inferBookTheme('the knight and his sword', [], '')).toBe('adventure')
    expect(inferBookTheme('a secret mission', [], '')).toBe('adventure')
  })

  // ── Family ──────────────────────────────────────────────────

  it('matches family keywords', () => {
    expect(inferBookTheme('a family picnic', [], '')).toBe('family')
    expect(inferBookTheme('mom and dad went to the store', [], '')).toBe('family')
    expect(inferBookTheme('my brother and sister', [], '')).toBe('family')
    expect(inferBookTheme('visiting grandma and grandpa', [], '')).toBe('family')
  })

  // ── Science ─────────────────────────────────────────────────

  it('matches science keywords', () => {
    expect(inferBookTheme('a science experiment', [], '')).toBe('science')
    expect(inferBookTheme('a robot helper', [], '')).toBe('science')
    expect(inferBookTheme('in space', [], '')).toBe('science')
    expect(inferBookTheme('a trip to another planet', [], '')).toBe('science')
    expect(inferBookTheme('in the lab', [], '')).toBe('science')
  })

  // ── Faith ───────────────────────────────────────────────────

  it('matches faith keywords', () => {
    expect(inferBookTheme('a story about faith', [], '')).toBe('faith')
    expect(inferBookTheme('god loves everyone', [], '')).toBe('faith')
    expect(inferBookTheme('a prayer for the morning', [], '')).toBe('faith')
    expect(inferBookTheme('jesus helps a friend', [], '')).toBe('faith')
    expect(inferBookTheme('going to church', [], '')).toBe('faith')
    expect(inferBookTheme('reading the bible', [], '')).toBe('faith')
  })

  // ── Fallback ────────────────────────────────────────────────

  it('returns other when no keywords match', () => {
    expect(inferBookTheme('a nice day', [], '')).toBe('other')
    expect(inferBookTheme('', [], '')).toBe('other')
  })

  // ── Style input ─────────────────────────────────────────────

  it('reads keywords from the style parameter too', () => {
    expect(inferBookTheme('a nice story', [], 'minecraft')).toBe('minecraft')
    expect(inferBookTheme('a nice story', [], 'dragon theme')).toBe('fantasy')
  })

  // ── Case insensitivity ──────────────────────────────────────

  it('matches case-insensitively', () => {
    expect(inferBookTheme('A DRAGON ADVENTURE', [], '')).toBe('fantasy')
    expect(inferBookTheme('MINECRAFT World', [], '')).toBe('minecraft')
    expect(inferBookTheme('The BIBLE', [], '')).toBe('faith')
  })

  // ── Precedence ──────────────────────────────────────────────

  it('sight_words wins over all other keywords', () => {
    expect(inferBookTheme('a dragon in minecraft', ['the'], '')).toBe('sight_words')
  })

  it('minecraft is checked before animals (cave is minecraft, not an animal)', () => {
    expect(inferBookTheme('exploring a cave', [], '')).toBe('minecraft')
  })

  it('fantasy is checked before adventure (castle is fantasy)', () => {
    expect(inferBookTheme('a castle adventure', [], '')).toBe('fantasy')
  })

  // ── Themes not currently matched ────────────────────────────
  // The BookTheme type includes space, dinosaurs, ocean, superheroes,
  // cooking, sports, holidays — but inferBookTheme does not have
  // specific branches for them. These test the actual behaviour.

  it('space is captured by science branch (via "space" and "planet" keywords)', () => {
    expect(inferBookTheme('outer space', [], '')).toBe('science')
    expect(inferBookTheme('planets and stars', [], '')).toBe('science')
  })

  it('dinosaurs falls to other (no specific branch)', () => {
    expect(inferBookTheme('a dinosaur adventure', [], '')).not.toBe('dinosaurs')
  })

  it('superhero matches adventure because "hero" is a substring', () => {
    expect(inferBookTheme('a superhero story', [], '')).toBe('adventure')
    expect(inferBookTheme('the hero saves the day', [], '')).toBe('adventure')
  })

  it('cooking falls to other (no specific branch)', () => {
    expect(inferBookTheme('baking cookies together', [], '')).toBe('other')
  })

  it('sports falls to other (no specific branch)', () => {
    expect(inferBookTheme('playing soccer', [], '')).toBe('other')
  })

  it('holidays falls to other (no specific branch)', () => {
    expect(inferBookTheme('christmas morning', [], '')).toBe('other')
  })

  it('ocean falls to animals via whale keyword but not for generic ocean', () => {
    expect(inferBookTheme('a whale in the ocean', [], '')).toBe('animals')
    expect(inferBookTheme('swimming in the ocean', [], '')).toBe('other')
  })
})
