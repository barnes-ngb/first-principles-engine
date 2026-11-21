// ── Hashes, ids and comparisons for "Ask for a change" ───────────────────────
//
// Node's own crypto only. Nothing here is a dependency, and nothing is secret
// material: the enrolment code and the device credential are only ever held as
// SHA-256 digests, with a distinct prefix per purpose so one digest can never
// stand in for another.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** The grant document id for an enrolment code. */
export const hashCode = (code: string): string => sha256Hex(`bm-ask-code\u0000${code}`);
/** The digest the grant keeps of the browser's device credential. */
export const hashDevice = (credential: string): string =>
  sha256Hex(`bm-ask-device\u0000${credential}`);

/** The authoritative owner id: derived on the server, from the grant, never sent. */
export const ownerIdFor = (familyId: string, childId: string): string =>
  sha256Hex(`bm-ask-owner\u0000${familyId}\u0000${childId}`).slice(0, 40);

/** Compare two hex digests without an early exit. */
export function safeEqualHex(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** The opaque correlation marker that enters the public issue. */
export const newMarker = (): string => `bmask-${randomBytes(12).toString("hex")}`;

export const CODE_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
export const HEX64 = /^[0-9a-f]{64}$/;
export const REQUEST_ID_PATTERN = /^[0-9a-f]{32}$/;
export const MARKER_PATTERN = /^bmask-[0-9a-f]{24}$/;
