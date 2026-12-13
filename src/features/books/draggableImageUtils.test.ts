import { describe, expect, it } from 'vitest'

import type { ImagePosition, StackImage } from './draggableImageUtils'
import {
  clampPosition,
  cornerScaleFromDrag,
  effectiveZ,
  keepImageVisible,
  layerTypeOf,
  moveInStack,
  normalizedStackZ,
  rotationFromDrag,
  scaleAboutCenter,
  scaleImagePosition,
  stackOrder,
  stackOrderTopFirst,
  wrapDegrees,
} from './draggableImageUtils'

// ── helpers ────────────────────────────────────────────────────

const pos = (overrides: Partial<ImagePosition> = {}): ImagePosition => ({
  x: 10,
  y: 10,
  width: 30,
  height: 30,
  rotation: 0,
  zIndex: 0,
  flipH: false,
  flipV: false,
  ...overrides,
})

const img = (id: string, type: StackImage['type'], extra: Partial<StackImage> = {}): StackImage => ({
  id,
  type,
  ...extra,
})

// ── clampPosition ──────────────────────────────────────────────

describe('clampPosition', () => {
  it('leaves a centered position unchanged', () => {
    expect(clampPosition(10, 10, 30, 30)).toEqual({ x: 10, y: 10 })
  })

  it('clamps a position that is too far left', () => {
    const result = clampPosition(-100, 10, 30, 30)
    expect(result.x).toBe(-(30 * 0.8))
  })

  it('clamps a position that is too far right', () => {
    const result = clampPosition(200, 10, 30, 30)
    expect(result.x).toBe(100 - 30 * 0.2)
  })

  it('clamps a position that is too far up', () => {
    const result = clampPosition(10, -100, 30, 30)
    expect(result.y).toBe(-(30 * 0.8))
  })

  it('clamps a position that is too far down', () => {
    const result = clampPosition(10, 200, 30, 30)
    expect(result.y).toBe(100 - 30 * 0.2)
  })

  it('handles a very large image', () => {
    const result = clampPosition(-500, -500, 200, 200)
    expect(result.x).toBe(-(200 * 0.8))
    expect(result.y).toBe(-(200 * 0.8))
  })
})

// ── scaleAboutCenter ───────────────────────────────────────────

describe('scaleAboutCenter', () => {
  it('preserves the center when scaling up', () => {
    const original = { x: 10, y: 10, width: 30, height: 30 }
    const result = scaleAboutCenter(original, 60, 60)
    const centerBefore = { x: original.x + original.width / 2, y: original.y + original.height / 2 }
    const centerAfter = { x: result.x + 60 / 2, y: result.y + 60 / 2 }
    expect(centerAfter.x).toBeCloseTo(centerBefore.x)
    expect(centerAfter.y).toBeCloseTo(centerBefore.y)
  })

  it('preserves the center when scaling down', () => {
    const original = { x: 20, y: 20, width: 60, height: 40 }
    const result = scaleAboutCenter(original, 30, 20)
    const centerBefore = { x: original.x + original.width / 2, y: original.y + original.height / 2 }
    const centerAfter = { x: result.x + 30 / 2, y: result.y + 20 / 2 }
    expect(centerAfter.x).toBeCloseTo(centerBefore.x)
    expect(centerAfter.y).toBeCloseTo(centerBefore.y)
  })

  it('no-op when size is unchanged', () => {
    const original = { x: 10, y: 20, width: 30, height: 40 }
    const result = scaleAboutCenter(original, 30, 40)
    expect(result.x).toBeCloseTo(10)
    expect(result.y).toBeCloseTo(20)
  })
})

// ── scaleImagePosition ─────────────────────────────────────────

describe('scaleImagePosition', () => {
  it('scale of 1 leaves size unchanged', () => {
    const p = pos({ x: 10, y: 10, width: 30, height: 30 })
    const result = scaleImagePosition(p, 1)
    expect(result.width).toBeCloseTo(30)
    expect(result.height).toBeCloseTo(30)
  })

  it('caps scale so neither dimension exceeds 100%', () => {
    const p = pos({ x: 10, y: 10, width: 30, height: 50 })
    const result = scaleImagePosition(p, 10)
    expect(result.width).toBeLessThanOrEqual(100)
    expect(result.height).toBeLessThanOrEqual(100)
  })

  it('enforces a minimum size', () => {
    const p = pos({ x: 10, y: 10, width: 30, height: 30 })
    const result = scaleImagePosition(p, 0.01)
    expect(result.width).toBeGreaterThanOrEqual(10)
    expect(result.height).toBeGreaterThanOrEqual(10)
  })

  it('returns unchanged for zero width', () => {
    const p = pos({ width: 0, height: 30 })
    expect(scaleImagePosition(p, 2)).toEqual(p)
  })

  it('returns unchanged for negative height', () => {
    const p = pos({ width: 30, height: -5 })
    expect(scaleImagePosition(p, 2)).toEqual(p)
  })

  it('returns unchanged for non-finite scale', () => {
    const p = pos({ width: 30, height: 30 })
    expect(scaleImagePosition(p, Infinity)).toEqual(p)
    expect(scaleImagePosition(p, NaN)).toEqual(p)
  })

  it('preserves the center after scaling', () => {
    const p = pos({ x: 20, y: 20, width: 40, height: 40 })
    const centerBefore = { x: p.x + p.width / 2, y: p.y + p.height / 2 }
    const result = scaleImagePosition(p, 0.5)
    const centerAfter = { x: result.x + result.width / 2, y: result.y + result.height / 2 }
    expect(centerAfter.x).toBeCloseTo(centerBefore.x, 0)
    expect(centerAfter.y).toBeCloseTo(centerBefore.y, 0)
  })
})

// ── cornerScaleFromDrag ────────────────────────────────────────

describe('cornerScaleFromDrag', () => {
  const canvas = { width: 400, height: 400 }

  it('returns 1 when there is no movement', () => {
    expect(cornerScaleFromDrag(pos(), canvas, 0, 0)).toBe(1)
  })

  it('returns > 1 for outward drag on an unrotated box', () => {
    const p = pos({ width: 50, height: 50, rotation: 0 })
    expect(cornerScaleFromDrag(p, canvas, 10, 10)).toBeGreaterThan(1)
  })

  it('returns < 1 for inward drag on an unrotated box', () => {
    const p = pos({ width: 50, height: 50, rotation: 0 })
    expect(cornerScaleFromDrag(p, canvas, -10, -10)).toBeLessThan(1)
  })

  it('accounts for horizontal flip', () => {
    const normal = pos({ width: 50, height: 50 })
    const flipped = pos({ width: 50, height: 50, flipH: true })
    const scaleNormal = cornerScaleFromDrag(normal, canvas, 10, 0)
    const scaleFlipped = cornerScaleFromDrag(flipped, canvas, 10, 0)
    expect(scaleNormal).not.toBeCloseTo(scaleFlipped)
  })

  it('returns 1 when squared ray length is 0', () => {
    const p = pos({ width: 0, height: 0 })
    expect(cornerScaleFromDrag(p, canvas, 10, 10)).toBe(1)
  })
})

// ── keepImageVisible ───────────────────────────────────────────

describe('keepImageVisible', () => {
  const canvas = { width: 400, height: 400 }

  it('leaves a centered image alone', () => {
    const p = pos({ x: 25, y: 25, width: 50, height: 50 })
    const result = keepImageVisible(p, canvas)
    expect(result.x).toBe(p.x)
    expect(result.y).toBe(p.y)
  })

  it('constrains an image that is fully off-screen', () => {
    const p = pos({ x: -200, y: -200, width: 30, height: 30 })
    const result = keepImageVisible(p, canvas)
    expect(result.x + result.width / 2).toBeGreaterThan(-100)
  })

  it('returns unchanged for zero canvas', () => {
    const p = pos({ x: -200, y: -200 })
    expect(keepImageVisible(p, { width: 0, height: 0 })).toEqual(p)
  })
})

// ── wrapDegrees ────────────────────────────────────────────────

describe('wrapDegrees', () => {
  it('leaves 0 unchanged', () => {
    expect(wrapDegrees(0)).toBe(0)
  })

  it('wraps 360 to 0', () => {
    expect(wrapDegrees(360)).toBe(0)
  })

  it('wraps 720 to 0', () => {
    expect(wrapDegrees(720)).toBe(0)
  })

  it('wraps -90 to 270', () => {
    expect(wrapDegrees(-90)).toBe(270)
  })

  it('wraps -360 to 0', () => {
    expect(wrapDegrees(-360)).toBe(0)
  })

  it('leaves 45 unchanged', () => {
    expect(wrapDegrees(45)).toBe(45)
  })

  it('wraps 450 to 90', () => {
    expect(wrapDegrees(450)).toBe(90)
  })
})

// ── rotationFromDrag ───────────────────────────────────────────

describe('rotationFromDrag', () => {
  it('no pointer movement means no rotation change', () => {
    expect(rotationFromDrag(45, 10, 10)).toBe(45)
  })

  it('applies the angular delta to the starting rotation', () => {
    expect(rotationFromDrag(0, 0, 90)).toBe(90)
  })

  it('wraps into [0, 360)', () => {
    expect(rotationFromDrag(10, 50, 0)).toBe(320)
  })

  it('handles negative start rotation', () => {
    expect(rotationFromDrag(-10, 0, 0)).toBe(350)
  })
})

// ── layerTypeOf ────────────────────────────────────────────────

describe('layerTypeOf', () => {
  it('stickers default to element', () => {
    expect(layerTypeOf(img('s', 'sticker'))).toBe('element')
  })

  it('photos default to background', () => {
    expect(layerTypeOf(img('p', 'photo'))).toBe('background')
  })

  it('ai-generated defaults to background', () => {
    expect(layerTypeOf(img('a', 'ai-generated'))).toBe('background')
  })

  it('sketches default to background', () => {
    expect(layerTypeOf(img('sk', 'sketch'))).toBe('background')
  })

  it('explicit layerType overrides the heuristic', () => {
    expect(layerTypeOf(img('p', 'photo', { layerType: 'element' }))).toBe('element')
    expect(layerTypeOf(img('s', 'sticker', { layerType: 'background' }))).toBe('background')
  })
})

// ── effectiveZ ─────────────────────────────────────────────────

describe('effectiveZ', () => {
  it('uses stored zIndex when present', () => {
    expect(effectiveZ(img('a', 'sticker', { position: { zIndex: 5 } }), 0)).toBe(5)
  })

  it('falls back to a high band + array index when no zIndex', () => {
    expect(effectiveZ(img('a', 'sticker'), 3)).toBe(1_000_000 + 3)
  })

  it('handles null position', () => {
    expect(effectiveZ(img('a', 'sticker', { position: null }), 2)).toBe(1_000_000 + 2)
  })
})

// ── stackOrder ─────────────────────────────────────────────────

describe('stackOrder', () => {
  it('puts backgrounds before elements', () => {
    const images: StackImage[] = [
      img('sticker1', 'sticker', { position: { zIndex: 0 } }),
      img('bg1', 'photo', { position: { zIndex: 100 } }),
    ]
    const ordered = stackOrder(images)
    expect(ordered[0].id).toBe('bg1')
    expect(ordered[1].id).toBe('sticker1')
  })

  it('orders within a plane by zIndex', () => {
    const images: StackImage[] = [
      img('bg-high', 'photo', { position: { zIndex: 10 } }),
      img('bg-low', 'photo', { position: { zIndex: 1 } }),
    ]
    const ordered = stackOrder(images)
    expect(ordered[0].id).toBe('bg-low')
    expect(ordered[1].id).toBe('bg-high')
  })

  it('orders unset-zIndex images by array index, after set-zIndex ones', () => {
    const images: StackImage[] = [
      img('no-z', 'sticker'),
      img('with-z', 'sticker', { position: { zIndex: 0 } }),
    ]
    const ordered = stackOrder(images)
    expect(ordered[0].id).toBe('with-z')
    expect(ordered[1].id).toBe('no-z')
  })

  it('handles empty input', () => {
    expect(stackOrder([])).toEqual([])
  })
})

// ── stackOrderTopFirst ─────────────────────────────────────────

describe('stackOrderTopFirst', () => {
  it('reverses the bottom-to-top order', () => {
    const images: StackImage[] = [
      img('bg', 'photo', { position: { zIndex: 0 } }),
      img('elem', 'sticker', { position: { zIndex: 0 } }),
    ]
    expect(stackOrderTopFirst(images)).toEqual(['elem', 'bg'])
  })
})

// ── moveInStack ────────────────────────────────────────────────

describe('moveInStack', () => {
  it('swaps two images in the same plane', () => {
    const images: StackImage[] = [
      img('s1', 'sticker', { position: { zIndex: 0 } }),
      img('s2', 'sticker', { position: { zIndex: 1 } }),
    ]
    const result = moveInStack(images, 's1', 'up')
    expect(result).toEqual(['s2', 's1'])
  })

  it('refuses to cross plane boundaries', () => {
    const images: StackImage[] = [
      img('bg', 'photo', { position: { zIndex: 0 } }),
      img('elem', 'sticker', { position: { zIndex: 0 } }),
    ]
    const result = moveInStack(images, 'bg', 'up')
    expect(result).toEqual(['bg', 'elem'])
  })

  it('no-op for a move past the end', () => {
    const images: StackImage[] = [
      img('s1', 'sticker', { position: { zIndex: 0 } }),
    ]
    expect(moveInStack(images, 's1', 'up')).toEqual(['s1'])
    expect(moveInStack(images, 's1', 'down')).toEqual(['s1'])
  })

  it('no-op for an unknown id', () => {
    const images: StackImage[] = [img('a', 'sticker')]
    expect(moveInStack(images, 'unknown', 'up')).toEqual(['a'])
  })

  it('move down works', () => {
    const images: StackImage[] = [
      img('s1', 'sticker', { position: { zIndex: 0 } }),
      img('s2', 'sticker', { position: { zIndex: 1 } }),
    ]
    const result = moveInStack(images, 's2', 'down')
    expect(result).toEqual(['s2', 's1'])
  })
})

// ── normalizedStackZ ───────────────────────────────────────────

describe('normalizedStackZ', () => {
  it('assigns contiguous 0-based indices', () => {
    expect(normalizedStackZ(['a', 'b', 'c'])).toEqual({ a: 0, b: 1, c: 2 })
  })

  it('handles empty input', () => {
    expect(normalizedStackZ([])).toEqual({})
  })

  it('single element gets 0', () => {
    expect(normalizedStackZ(['only'])).toEqual({ only: 0 })
  })
})
