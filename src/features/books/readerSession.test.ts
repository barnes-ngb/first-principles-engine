import { describe, expect, it } from 'vitest'

import {
  ReaderOwnership,
  readerDocumentKey,
  readerIdentityKey,
  readerSessionKey,
  resolveReaderSession,
  nextReaderSession,
  readerSessionAdmits,
  readerSessionCovers,
  readerSessionLabel,
} from './readerSession'
import type {
  ReaderIdentityInputs,
  ReaderSession,
  ReaderSessionIdentity,
} from './readerSession'

// ── Helpers ──────────────────────────────────────────────────────

function identity(overrides: Partial<ReaderSessionIdentity> = {}): ReaderSessionIdentity {
  return {
    familyId: 'fam-1',
    bookId: 'book-1',
    readerChildId: 'child-lincoln',
    readerName: 'Lincoln',
    ownership: ReaderOwnership.ChildReader,
    ...overrides,
  }
}

function session(id: number, overrides: Partial<ReaderSession> = {}): ReaderSession {
  const ident = identity(overrides)
  return {
    ...ident,
    id,
    key: readerSessionKey(ident),
    questionId: 1,
    ...overrides,
  }
}

function inputs(overrides: Partial<ReaderIdentityInputs> = {}): ReaderIdentityInputs {
  return {
    familyId: 'fam-1',
    book: { id: 'book-1', childId: 'child-lincoln' },
    documentProven: true,
    isChildProfile: true,
    activeChildId: 'child-lincoln',
    activeChildName: 'Lincoln',
    identitySettled: true,
    identityFailed: false,
    ...overrides,
  }
}

// ── readerDocumentKey ────────────────────────────────────────────

describe('readerDocumentKey', () => {
  it('combines familyId and bookId', () => {
    expect(readerDocumentKey('fam-1', 'book-1')).toBe('fam-1|book-1')
  })

  it('handles undefined bookId', () => {
    expect(readerDocumentKey('fam-1', undefined)).toBe('fam-1|')
  })
})

// ── readerIdentityKey ────────────────────────────────────────────

describe('readerIdentityKey', () => {
  it('includes child profile, profile id and active child for a child reader', () => {
    const key = readerIdentityKey(true, 'prof-1', 'child-lincoln')
    expect(key).toBe('child|prof-1|child-lincoln')
  })

  it('excludes activeChildId for a parent — header chip moves do not end a parent session', () => {
    const key = readerIdentityKey(false, 'prof-1', 'child-lincoln')
    expect(key).toBe('parent|prof-1')
  })

  it('handles null profile', () => {
    expect(readerIdentityKey(true, null, 'child-1')).toBe('child||child-1')
    expect(readerIdentityKey(false, null, 'child-1')).toBe('parent|')
  })

  it('switching the selected child changes the key for a child profile', () => {
    const a = readerIdentityKey(true, 'prof-1', 'child-lincoln')
    const b = readerIdentityKey(true, 'prof-1', 'child-london')
    expect(a).not.toBe(b)
  })

  it('switching the selected child does NOT change the key for a parent', () => {
    const a = readerIdentityKey(false, 'prof-1', 'child-lincoln')
    const b = readerIdentityKey(false, 'prof-1', 'child-london')
    expect(a).toBe(b)
  })
})

// ── readerSessionKey ─────────────────────────────────────────────

describe('readerSessionKey', () => {
  it('encodes all scope dimensions', () => {
    const key = readerSessionKey(identity())
    expect(key).toContain('fam-1')
    expect(key).toContain('book-1')
    expect(key).toContain('child-lincoln')
    expect(key).toContain(ReaderOwnership.ChildReader)
  })

  it('differs for different children on the same book', () => {
    const a = readerSessionKey(identity({ readerChildId: 'child-lincoln' }))
    const b = readerSessionKey(identity({ readerChildId: 'child-london' }))
    expect(a).not.toBe(b)
  })

  it('differs for different ownership on the same book and child', () => {
    const a = readerSessionKey(identity({ ownership: ReaderOwnership.ChildReader }))
    const b = readerSessionKey(identity({ ownership: ReaderOwnership.BookOwner }))
    expect(a).not.toBe(b)
  })
})

// ── resolveReaderSession ─────────────────────────────────────────

describe('resolveReaderSession — child profile', () => {
  it('resolves a child reader with settled identity', () => {
    const result = resolveReaderSession(inputs())
    expect(result).not.toBeNull()
    expect(result!.ownership).toBe(ReaderOwnership.ChildReader)
    expect(result!.readerChildId).toBe('child-lincoln')
    expect(result!.readerName).toBe('Lincoln')
  })

  it('returns null when identity has not settled', () => {
    expect(resolveReaderSession(inputs({ identitySettled: false }))).toBeNull()
  })

  it('returns null when identity read failed', () => {
    expect(resolveReaderSession(inputs({ identityFailed: true }))).toBeNull()
  })

  it('returns null when activeChildId is empty', () => {
    expect(resolveReaderSession(inputs({ activeChildId: '' }))).toBeNull()
  })

  it('returns null when document is not proven', () => {
    expect(resolveReaderSession(inputs({ documentProven: false }))).toBeNull()
  })

  it('returns null when book is null', () => {
    expect(resolveReaderSession(inputs({ book: null }))).toBeNull()
  })

  it('returns null when familyId is empty', () => {
    expect(resolveReaderSession(inputs({ familyId: '' }))).toBeNull()
  })
})

describe('resolveReaderSession — parent profile', () => {
  it('resolves a parent reader from the book owner', () => {
    const result = resolveReaderSession(inputs({
      isChildProfile: false,
      identitySettled: false,
    }))
    expect(result).not.toBeNull()
    expect(result!.ownership).toBe(ReaderOwnership.BookOwner)
    expect(result!.readerChildId).toBe('child-lincoln')
    expect(result!.readerName).toBe('')
  })

  it('does NOT require identitySettled for a parent', () => {
    const result = resolveReaderSession(inputs({
      isChildProfile: false,
      identitySettled: false,
      identityFailed: false,
    }))
    expect(result).not.toBeNull()
  })

  it('returns null when book has no childId', () => {
    expect(resolveReaderSession(inputs({
      isChildProfile: false,
      book: { id: 'book-1', childId: '' },
    }))).toBeNull()
  })
})

// ── nextReaderSession ────────────────────────────────────────────

describe('nextReaderSession', () => {
  it('increments the id by one', () => {
    const s = nextReaderSession(3, 1, identity())
    expect(s.id).toBe(4)
  })

  it('carries the question id', () => {
    const s = nextReaderSession(0, 7, identity())
    expect(s.questionId).toBe(7)
  })

  it('derives the key from the identity', () => {
    const ident = identity()
    const s = nextReaderSession(0, 1, ident)
    expect(s.key).toBe(readerSessionKey(ident))
  })

  it('spreads all identity fields', () => {
    const ident = identity({ readerName: 'London', readerChildId: 'child-london' })
    const s = nextReaderSession(0, 1, ident)
    expect(s.readerChildId).toBe('child-london')
    expect(s.readerName).toBe('London')
    expect(s.familyId).toBe(ident.familyId)
    expect(s.bookId).toBe(ident.bookId)
  })
})

// ── readerSessionAdmits ──────────────────────────────────────────

describe('readerSessionAdmits', () => {
  it('admits when the incarnation matches the live session', () => {
    const s = session(5)
    expect(readerSessionAdmits(s, s)).toBe(true)
  })

  it('refuses when the incarnation is from a previous session', () => {
    expect(readerSessionAdmits(session(5), session(4))).toBe(false)
  })

  it('refuses when either session is null', () => {
    expect(readerSessionAdmits(null, session(1))).toBe(false)
    expect(readerSessionAdmits(session(1), null)).toBe(false)
    expect(readerSessionAdmits(null, null)).toBe(false)
  })

  it('A → B → A is a THIRD incarnation, not the first', () => {
    const first = session(1)
    const third = session(3)
    expect(readerSessionAdmits(third, first)).toBe(false)
  })
})

// ── readerSessionCovers ──────────────────────────────────────────

describe('readerSessionCovers', () => {
  it('covers when family and book match', () => {
    const s = session(1)
    expect(readerSessionCovers(s, 'fam-1', { id: 'book-1' })).toBe(true)
  })

  it('does not cover a different family', () => {
    expect(readerSessionCovers(session(1), 'fam-2', { id: 'book-1' })).toBe(false)
  })

  it('does not cover a different book', () => {
    expect(readerSessionCovers(session(1), 'fam-1', { id: 'book-2' })).toBe(false)
  })

  it('does not cover when session is null', () => {
    expect(readerSessionCovers(null, 'fam-1', { id: 'book-1' })).toBe(false)
  })

  it('does not cover when book is null or missing id', () => {
    expect(readerSessionCovers(session(1), 'fam-1', null)).toBe(false)
  })
})

// ── readerSessionLabel ───────────────────────────────────────────

describe('readerSessionLabel', () => {
  it('returns the frozen name for a child reader', () => {
    expect(readerSessionLabel(identity({ readerName: 'Lincoln' }), 'London')).toBe('Lincoln')
  })

  it('returns the legacy live name for a book-owner session', () => {
    const ident = identity({ ownership: ReaderOwnership.BookOwner, readerName: '' })
    expect(readerSessionLabel(ident, 'London')).toBe('London')
  })
})
