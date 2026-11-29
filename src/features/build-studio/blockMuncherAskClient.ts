/**
 * "Ask for a change" on the Block Muncher card — the tablet's side of the line
 * (LOCAL-VISION-005 C / LOCAL-VISION-007 slice 5).
 *
 * What lives here, and what deliberately does not:
 *
 *   • the BUILD-TIME switch. The feature is off in every ordinary deployment; it
 *     exists only where `VITE_BLOCK_MUNCHER_ASK` is `true`.
 *   • this browser's two small secrets — an enrolment (the grant id the server
 *     gave back, and the random device credential this browser made BEFORE it
 *     redeemed) — and the idea in progress (its request id and the words typed so
 *     far). Both are kept per FAMILY + CHILD, never shared between two owners.
 *   • the one call to the server. It never throws: every failure becomes the
 *     fixed "could not reach the build helper" sentence, because a thrown error
 *     can carry a provider payload or the child's own words.
 *
 * It decides nothing about who may ask. A browser that holds an enrolment is only
 * *offered* the card; the server re-checks the grant, the family and the device
 * credential on every single call.
 *
 * No audio ever passes through here: dictation is the browser's own speech
 * recognition (whatever the browser does with the sound is the browser's business,
 * and this app does not claim it stays on the device), and only the typed or
 * dictated TEXT is passed to this app's endpoint.
 */

import {
  ASK_MESSAGES,
  isPreviewUrl,
  type AskResponse,
  type AskView,
} from '../../../functions/src/shared/blockMuncherAskText'

/** Off unless the build says otherwise. Read per call so a test can switch it. */
export function blockMuncherAskEnabled(): boolean {
  return import.meta.env.VITE_BLOCK_MUNCHER_ASK === 'true'
}

/** Whose tablet-side state this is. Both halves, always. */
export interface AskOwner {
  familyId: string
  childId: string
}

export const askOwnerKey = (owner: AskOwner): string => `${owner.familyId}\u0000${owner.childId}`

export interface AskEnrollment {
  grantId: string
  deviceCredential: string
}

/** The idea in progress, kept so a reload, a retry or a profile switch loses nothing. */
export interface AskPending {
  requestId: string
  want: string
  how: string
  publicWant: string
  publicHow: string
}

// ── Storage ─────────────────────────────────────────────────────────────────

const HEX64 = /^[0-9a-f]{64}$/
const HEX32 = /^[0-9a-f]{32}$/

const slot = (kind: 'enroll' | 'redeem' | 'pending', owner: AskOwner): string =>
  `fpe.bmAsk.${kind}.v1:${owner.familyId}:${owner.childId}`

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readJson(key: string): unknown {
  try {
    const raw = store()?.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function remove(key: string): void {
  try {
    store()?.removeItem(key)
  } catch {
    // Nothing to do.
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function readEnrollment(owner: AskOwner): AskEnrollment | null {
  const v = readJson(slot('enroll', owner))
  if (!isRecord(v)) return null
  return typeof v.grantId === 'string' &&
    HEX64.test(v.grantId) &&
    typeof v.deviceCredential === 'string' &&
    HEX64.test(v.deviceCredential)
    ? { grantId: v.grantId, deviceCredential: v.deviceCredential }
    : null
}

export function readPending(owner: AskOwner): AskPending | null {
  const v = readJson(slot('pending', owner))
  if (!isRecord(v) || typeof v.requestId !== 'string' || !HEX32.test(v.requestId)) return null
  const s = (x: unknown): string => (typeof x === 'string' ? x : '')
  return {
    requestId: v.requestId,
    want: s(v.want),
    how: s(v.how),
    publicWant: s(v.publicWant),
    publicHow: s(v.publicHow),
  }
}

/** True only if the exact value is durably readable back afterwards. */
function writeVerified(key: string, value: unknown): boolean {
  try {
    const s = store()
    if (!s) return false
    const raw = JSON.stringify(value)
    s.setItem(key, raw)
    return s.getItem(key) === raw
  } catch {
    return false
  }
}

export function writePending(owner: AskOwner, pending: AskPending): boolean {
  return writeVerified(slot('pending', owner), pending)
}

export function clearPending(owner: AskOwner): void {
  remove(slot('pending', owner))
}

export function clearEnrollment(owner: AskOwner): void {
  remove(slot('enroll', owner))
  remove(slot('redeem', owner))
}

/** `bytes` of browser randomness as lowercase hex. Throws if there is none. */
export function randomHex(bytes: number): string {
  const c = typeof crypto === 'undefined' ? undefined : crypto
  if (!c?.getRandomValues) throw new Error('no secure randomness')
  const buf = new Uint8Array(bytes)
  c.getRandomValues(buf)
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** A fresh owner-scoped pending request id (32 hex). */
export const newRequestId = (): string => randomHex(16)

// ── The one call ────────────────────────────────────────────────────────────

export type AskTransport = (data: Record<string, unknown>) => Promise<AskResponse>

let transportOverride: AskTransport | null = null

/** Tests hand in a synthetic transport; `null` restores the real one. */
export function setAskTransportForTests(transport: AskTransport | null): void {
  transportOverride = transport
}

async function callableTransport(data: Record<string, unknown>): Promise<AskResponse> {
  // Imported on demand: a surface that never uses this feature never pulls the
  // callable client in, and the feature switch keeps it out of ordinary tests.
  const [{ getFunctions, httpsCallable }, { app }] = await Promise.all([
    import('firebase/functions'),
    import('../../core/firebase/firebase'),
  ])
  const call = httpsCallable<Record<string, unknown>, AskResponse>(
    getFunctions(app),
    'blockMuncherAsk',
    { timeout: 60_000 },
  )
  return (await call(data)).data
}

const unavailable: AskResponse = { ok: false, code: 'unavailable', message: ASK_MESSAGES.unavailable }

const ISSUE_URL = /^https:\/\/github\.com\/barnes-ngb\/block-muncher\/issues\/[1-9][0-9]{0,8}$/

/** Keep only a view that is well formed and carries a link only if it is a preview. */
function acceptView(view: unknown): AskView | null {
  if (!isRecord(view)) return null
  if (typeof view.requestId !== 'string' || typeof view.childId !== 'string') return null
  if (typeof view.state !== 'string' || typeof view.line !== 'string') return null
  const v = view as unknown as AskView
  return {
    ...v,
    // A link is drawn only for a Ready answer, and only if it is EXACTLY the one
    // canonical shape: the fixed Pages origin and `/block-muncher/preview/` path,
    // `?commit=<40 hex>&sha256=<64 hex>` in that order, nothing else.
    previewUrl: v.state === 'ready' && isPreviewUrl(v.previewUrl) ? v.previewUrl : null,
    issueUrl:
      typeof v.issueUrl === 'string' && ISSUE_URL.test(v.issueUrl) ? v.issueUrl : null,
  }
}

/** Call the server. Never throws; never returns an unchecked link. */
export async function askServer(data: Record<string, unknown>): Promise<AskResponse> {
  try {
    const res = await (transportOverride ?? callableTransport)(data)
    if (!isRecord(res) || typeof res.ok !== 'boolean') return unavailable
    const view = 'view' in res ? acceptView(res.view) : null
    if (res.ok) return { ...(res as Extract<AskResponse, { ok: true }>), view }
    const code = (res as { code?: unknown }).code
    const known = typeof code === 'string' && code in ASK_MESSAGES
    return {
      ok: false,
      code: known ? (code as keyof typeof ASK_MESSAGES) : 'unavailable',
      // Always OUR sentence for the code, never a string the server (or a proxy) sent.
      message: ASK_MESSAGES[known ? (code as keyof typeof ASK_MESSAGES) : 'unavailable'],
      problems: (res as { problems?: Extract<AskResponse, { ok: false }>['problems'] }).problems,
      view,
    }
  } catch {
    return unavailable
  }
}

/**
 * Enrol this browser. The device credential is made and SAVED before the call, so
 * repeating the same redemption after an answer that never arrived presents the
 * very same credential — which is exactly what lets the server say yes twice to
 * one device and no to any other.
 */
export async function redeemEnrollment(owner: AskOwner, code: string): Promise<AskResponse> {
  let credential = ''
  let held: string | null = null
  try {
    held = store()?.getItem(slot('redeem', owner)) ?? null
  } catch {
    return unavailable
  }
  if (held && HEX64.test(held)) credential = held
  else {
    try {
      credential = randomHex(32)
      const s = store()
      if (!s) return unavailable
      s.setItem(slot('redeem', owner), credential)
      // Must be durably present BEFORE the one-use call; otherwise make no call.
      if (s.getItem(slot('redeem', owner)) !== credential) return unavailable
    } catch {
      // Without a place to keep it the repeat could not be the same one: stop.
      return unavailable
    }
  }
  const res = await askServer({
    action: 'redeem',
    code: code.trim(),
    childId: owner.childId,
    deviceCredential: credential,
  })
  if (res.ok && res.enrollment && res.enrollment.childId === owner.childId && HEX64.test(res.enrollment.grantId)) {
    const grant = { grantId: res.enrollment.grantId, deviceCredential: credential }
    const saved =
      writeVerified(slot('enroll', owner), grant) &&
      readEnrollment(owner)?.grantId === grant.grantId &&
      readEnrollment(owner)?.deviceCredential === credential
    if (!saved) {
      // Keep the original credential so the same scoped retry can recover the grant.
      return unavailable
    }
    remove(slot('redeem', owner))
  } else if (!res.ok && res.code === 'denied') {
    // A clean no: the next attempt (a different code) starts from a new credential.
    remove(slot('redeem', owner))
  }
  return res
}
