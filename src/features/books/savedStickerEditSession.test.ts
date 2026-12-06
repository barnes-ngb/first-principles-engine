import { describe, expect, it } from 'vitest'

import {
  savedStickerEditSource,
  cloneSavedStickerEditSource,
  savedStickerEditSessionKey,
  savedStickerEditInstructionProblem,
  savedStickerEditRequest,
  usableSavedStickerEdit,
  checkSavedStickerSourceRow,
  editedStickerPayload,
  savedStickerEditFailureMessage,
  SAVED_STICKER_EDIT_INSTRUCTION_EMPTY,
  SAVED_STICKER_EDIT_INSTRUCTION_TOO_LONG,
  SAVED_STICKER_EDIT_SOURCE_GONE,
  SAVED_STICKER_EDIT_SOURCE_CHANGED,
  SAVED_STICKER_EDIT_INELIGIBLE,
  SAVED_STICKER_EDIT_UNAVAILABLE,
  SAVED_STICKER_EDIT_MAX_LENGTH,
} from './savedStickerEditSession'
import type { SavedStickerEditSource } from './savedStickerEditSession'
import { StickerCategory } from '../../core/types/enums'
import type { Sticker } from '../../core/types'

// ── Helpers ──────────────────────────────────────────────────────

function sticker(overrides: Partial<Sticker> = {}): Sticker {
  return {
    id: 'stk-1',
    storagePath: 'families/fam-1/stickers/stk-1.png',
    url: 'https://storage.example/stk-1.png',
    label: 'Cool Cat',
    category: StickerCategory.Custom,
    childId: 'child-1',
    createdAt: '2026-09-10T12:00:00.000Z',
    theme: 'fantasy',
    ...overrides,
  }
}

function source(overrides: Partial<SavedStickerEditSource> = {}): SavedStickerEditSource {
  return {
    id: 'stk-1',
    storagePath: 'families/fam-1/stickers/stk-1.png',
    url: 'https://storage.example/stk-1.png',
    lookId: 'fantasy',
    label: 'Cool Cat',
    childId: 'child-1',
    childProfile: 'both',
    tags: ['animal', 'fantasy'],
    sourceDrawingId: undefined,
    ...overrides,
  }
}

// ── savedStickerEditSource ───────────────────────────────────────

describe('savedStickerEditSource', () => {
  it('snapshots a valid sticker with a known look', () => {
    const result = savedStickerEditSource(sticker())
    expect(result).not.toBeNull()
    expect(result!.id).toBe('stk-1')
    expect(result!.lookId).toBe('fantasy')
    expect(result!.label).toBe('Cool Cat')
  })

  it('returns null for a null sticker', () => {
    expect(savedStickerEditSource(null)).toBeNull()
  })

  it('returns null for a sticker with no id', () => {
    expect(savedStickerEditSource(sticker({ id: '' }))).toBeNull()
  })

  it('returns null for a sticker with no storagePath', () => {
    expect(savedStickerEditSource(sticker({ storagePath: '' }))).toBeNull()
  })

  it('returns null for a sticker with no url', () => {
    expect(savedStickerEditSource(sticker({ url: '' }))).toBeNull()
  })

  it('returns null for an original drawing (no AI look to preserve)', () => {
    expect(savedStickerEditSource(sticker({ isOriginal: true }))).toBeNull()
  })

  it('returns null for a sticker with no theme', () => {
    expect(savedStickerEditSource(sticker({ theme: undefined }))).toBeNull()
    expect(savedStickerEditSource(sticker({ theme: '' }))).toBeNull()
  })

  it('copies tags rather than referencing them', () => {
    const s = sticker({ tags: ['a', 'b'] })
    const result = savedStickerEditSource(s)!
    expect(result.tags).toEqual(['a', 'b'])
    expect(result.tags).not.toBe(s.tags)
  })
})

// ── cloneSavedStickerEditSource ──────────────────────────────────

describe('cloneSavedStickerEditSource', () => {
  it('creates an independent copy including tags', () => {
    const s = source({ tags: ['x', 'y'] })
    const clone = cloneSavedStickerEditSource(s)
    expect(clone).toEqual(s)
    expect(clone.tags).not.toBe(s.tags)
  })

  it('handles undefined tags', () => {
    const s = { ...source(), tags: undefined } as SavedStickerEditSource
    const clone = cloneSavedStickerEditSource(s)
    expect(clone.tags).toBeUndefined()
  })
})

// ── savedStickerEditSessionKey ───────────────────────────────────

describe('savedStickerEditSessionKey', () => {
  it('produces a stable key for the same inputs', () => {
    const a = savedStickerEditSessionKey('fam-1', source())
    const b = savedStickerEditSessionKey('fam-1', source())
    expect(a).toBe(b)
  })

  it('differs when the family differs', () => {
    expect(savedStickerEditSessionKey('fam-1', source())).not.toBe(
      savedStickerEditSessionKey('fam-2', source()),
    )
  })

  it('differs when the look changes', () => {
    const a = { ...source(), lookId: 'fantasy' }
    const b = { ...source(), lookId: 'comic' }
    expect(savedStickerEditSessionKey('fam-1', a)).not.toBe(
      savedStickerEditSessionKey('fam-1', b),
    )
  })

  it('differs when the label changes (a rename splits the session)', () => {
    const a = { ...source(), label: 'Cool Cat' }
    const b = { ...source(), label: 'Space Cat' }
    expect(savedStickerEditSessionKey('fam-1', a)).not.toBe(
      savedStickerEditSessionKey('fam-1', b),
    )
  })

  it('uses JSON.stringify so no separator collision is possible', () => {
    const key = savedStickerEditSessionKey('fam-1', source())
    expect(() => JSON.parse(key)).not.toThrow()
  })
})

// ── savedStickerEditInstructionProblem ────────────────────────────

describe('savedStickerEditInstructionProblem', () => {
  it('returns null for a valid short instruction', () => {
    expect(savedStickerEditInstructionProblem('take the hat off')).toBeNull()
  })

  it('reports empty for a blank instruction', () => {
    expect(savedStickerEditInstructionProblem('')).toBe(SAVED_STICKER_EDIT_INSTRUCTION_EMPTY)
    expect(savedStickerEditInstructionProblem('   ')).toBe(SAVED_STICKER_EDIT_INSTRUCTION_EMPTY)
  })

  it('reports too-long for an overlength instruction', () => {
    const long = 'a'.repeat(SAVED_STICKER_EDIT_MAX_LENGTH + 50)
    expect(savedStickerEditInstructionProblem(long)).toBe(SAVED_STICKER_EDIT_INSTRUCTION_TOO_LONG)
  })
})

// ── savedStickerEditRequest ──────────────────────────────────────

describe('savedStickerEditRequest', () => {
  it('builds a request with the canonical instruction', () => {
    const req = savedStickerEditRequest({
      familyId: 'fam-1',
      source: source(),
      instruction: 'take the hat off',
    })
    expect(req).not.toBeNull()
    expect(req!.familyId).toBe('fam-1')
    expect(req!.sketchStoragePath).toBe(source().storagePath)
    expect(req!.savedStickerEdit).toBeDefined()
    expect(req!.savedStickerEdit!.sourceStickerId).toBe('stk-1')
    expect(req!.savedStickerEdit!.sourceLookId).toBe('fantasy')
  })

  it('returns null for an unacceptable instruction', () => {
    expect(savedStickerEditRequest({
      familyId: 'fam-1',
      source: source(),
      instruction: '',
    })).toBeNull()
  })
})

// ── usableSavedStickerEdit ───────────────────────────────────────

describe('usableSavedStickerEdit', () => {
  it('returns a preview when both url and storagePath are present', () => {
    const result = usableSavedStickerEdit({
      url: 'https://example.com/new.png',
      storagePath: 'families/fam-1/stickers/new.png',
    })
    expect(result).toEqual({
      url: 'https://example.com/new.png',
      storagePath: 'families/fam-1/stickers/new.png',
    })
  })

  it('returns null when url is missing', () => {
    expect(usableSavedStickerEdit({ url: '', storagePath: 'path' })).toBeNull()
  })

  it('returns null when storagePath is missing', () => {
    expect(usableSavedStickerEdit({ url: 'url', storagePath: '' })).toBeNull()
  })

  it('returns null for null result', () => {
    expect(usableSavedStickerEdit(null)).toBeNull()
  })

  it('trims whitespace from both fields', () => {
    const result = usableSavedStickerEdit({
      url: '  https://example.com/x.png  ',
      storagePath: '  path/x.png  ',
    })
    expect(result!.url).toBe('https://example.com/x.png')
    expect(result!.storagePath).toBe('path/x.png')
  })
})

// ── checkSavedStickerSourceRow ───────────────────────────────────

describe('checkSavedStickerSourceRow', () => {
  const src = source()

  it('passes when the stored row matches the source', () => {
    const row = {
      storagePath: src.storagePath,
      theme: src.lookId,
      label: src.label,
      childId: src.childId,
      childProfile: src.childProfile,
      sourceDrawingId: src.sourceDrawingId,
    }
    expect(checkSavedStickerSourceRow(row, src)).toEqual({ ok: true })
  })

  it('reports gone when the row is null', () => {
    expect(checkSavedStickerSourceRow(null, src)).toEqual({
      ok: false,
      message: SAVED_STICKER_EDIT_SOURCE_GONE,
    })
  })

  it('reports gone when the row is not an object', () => {
    expect(checkSavedStickerSourceRow('string', src)).toEqual({
      ok: false,
      message: SAVED_STICKER_EDIT_SOURCE_GONE,
    })
  })

  it('reports ineligible when the stored row is an original', () => {
    expect(checkSavedStickerSourceRow({ ...src, isOriginal: true, theme: src.lookId }, src)).toEqual({
      ok: false,
      message: SAVED_STICKER_EDIT_INELIGIBLE,
    })
  })

  it('reports changed when the storagePath differs', () => {
    const row = { storagePath: 'different', theme: src.lookId, label: src.label }
    expect(checkSavedStickerSourceRow(row, src)).toEqual({
      ok: false,
      message: SAVED_STICKER_EDIT_SOURCE_CHANGED,
    })
  })

  it('reports changed when the label differs (a rename splits the session)', () => {
    const row = { storagePath: src.storagePath, theme: src.lookId, label: 'New Name' }
    expect(checkSavedStickerSourceRow(row, src)).toEqual({
      ok: false,
      message: SAVED_STICKER_EDIT_SOURCE_CHANGED,
    })
  })
})

// ── editedStickerPayload ─────────────────────────────────────────

describe('editedStickerPayload', () => {
  it('builds a sticker row from the source and result', () => {
    const payload = editedStickerPayload({
      source: source(),
      result: { url: 'https://new.png', storagePath: 'path/new.png' },
      createdAt: '2026-09-15T10:00:00.000Z',
    })
    expect(payload.url).toBe('https://new.png')
    expect(payload.storagePath).toBe('path/new.png')
    expect(payload.label).toBe('Cool Cat')
    expect(payload.category).toBe(StickerCategory.Custom)
    expect(payload.theme).toBe('fantasy')
    expect(payload.createdAt).toBe('2026-09-15T10:00:00.000Z')
  })

  it('copies tags from the source', () => {
    const s = { ...source(), tags: ['x'] } as SavedStickerEditSource
    const payload = editedStickerPayload({
      source: s,
      result: { url: 'u', storagePath: 'p' },
      createdAt: 'now',
    })
    expect(payload.tags).toEqual(['x'])
    expect(payload.tags).not.toBe(s.tags)
  })

  it('omits tags when source has none', () => {
    const s = { ...source(), tags: undefined } as SavedStickerEditSource
    const payload = editedStickerPayload({
      source: s,
      result: { url: 'u', storagePath: 'p' },
      createdAt: 'now',
    })
    expect('tags' in payload).toBe(false)
  })
})

// ── savedStickerEditFailureMessage ───────────────────────────────

describe('savedStickerEditFailureMessage', () => {
  it('returns the failure message when present', () => {
    expect(savedStickerEditFailureMessage({ message: 'Server is down' })).toBe('Server is down')
  })

  it('returns the default unavailable message when no message', () => {
    expect(savedStickerEditFailureMessage(null)).toBe(SAVED_STICKER_EDIT_UNAVAILABLE)
    expect(savedStickerEditFailureMessage(undefined)).toBe(SAVED_STICKER_EDIT_UNAVAILABLE)
    expect(savedStickerEditFailureMessage({ message: '' })).toBe(SAVED_STICKER_EDIT_UNAVAILABLE)
  })

  it('trims whitespace from the message', () => {
    expect(savedStickerEditFailureMessage({ message: '  oops  ' })).toBe('oops')
  })
})
