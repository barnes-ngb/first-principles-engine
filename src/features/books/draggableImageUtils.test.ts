import { describe, it, expect } from 'vitest'

import {
  clampPosition,
  scaleAboutCenter,
  scaleImagePosition,
  cornerScaleFromDrag,
  keepImageVisible,
  wrapDegrees,
  rotationFromDrag,
  layerTypeOf,
  imageGeometry,
  effectiveZ,
  stackOrder,
  stackOrderTopFirst,
  moveInStack,
  normalizedStackZ,
  reorderPageImages,
  backgroundTarget,
  DEFAULT_IMAGE_GEOMETRY,
} from './draggableImageUtils'
import type { ImagePosition, StackImage } from './draggableImageUtils'

// ── clampPosition ───────────────────────────────────────────────

describe('clampPosition', () => {
  it('leaves a centered image untouched', () => {
    expect(clampPosition(30, 30, 40, 40)).toEqual({ x: 30, y: 30 })
  })

  it('clamps an image drifting far left', () => {
    const result = clampPosition(-500, 50, 40, 40)
    // minX = -(40 * 0.8) = -32
    expect(result.x).toBe(-32)
    expect(result.y).toBe(50)
  })

  it('clamps an image drifting far right', () => {
    const result = clampPosition(500, 50, 40, 40)
    // maxX = 100 - 40 * 0.2 = 92
    expect(result.x).toBe(92)
  })

  it('clamps an image drifting far up', () => {
    const result = clampPosition(50, -500, 40, 40)
    // minY = -(40 * 0.8) = -32
    expect(result.y).toBe(-32)
  })

  it('clamps an image drifting far down', () => {
    const result = clampPosition(50, 500, 40, 40)
    // maxY = 100 - 40 * 0.2 = 92
    expect(result.y).toBe(92)
  })

  it('allows up to 80% off-canvas (20% visible)', () => {
    // A 50-wide image: minX = -40, maxX = 90
    const leftEdge = clampPosition(-40, 50, 50, 50)
    expect(leftEdge.x).toBe(-40)

    const justPast = clampPosition(-41, 50, 50, 50)
    expect(justPast.x).toBe(-40)
  })
})

// ── scaleAboutCenter ────────────────────────────────────────────

describe('scaleAboutCenter', () => {
  it('keeps center fixed when scaling up', () => {
    const pos = { x: 20, y: 20, width: 40, height: 40 }
    // center = (40, 40)
    const result = scaleAboutCenter(pos, 60, 60)
    expect(result.x).toBe(10) // 40 - 30
    expect(result.y).toBe(10) // 40 - 30
  })

  it('keeps center fixed when scaling down', () => {
    const pos = { x: 20, y: 20, width: 40, height: 40 }
    const result = scaleAboutCenter(pos, 20, 20)
    expect(result.x).toBe(30) // 40 - 10
    expect(result.y).toBe(30) // 40 - 10
  })

  it('handles non-square images', () => {
    const pos = { x: 10, y: 20, width: 60, height: 40 }
    // center = (40, 40)
    const result = scaleAboutCenter(pos, 80, 50)
    expect(result.x).toBe(0)   // 40 - 40
    expect(result.y).toBe(15)  // 40 - 25
  })
})

// ── scaleImagePosition ──────────────────────────────────────────

describe('scaleImagePosition', () => {
  const basePos: ImagePosition = {
    x: 25, y: 25, width: 50, height: 50,
    rotation: 0, zIndex: 0, flipH: false, flipV: false,
  }

  it('applies a scale of 1 as identity', () => {
    const result = scaleImagePosition(basePos, 1)
    expect(result.width).toBe(50)
    expect(result.height).toBe(50)
  })

  it('scales up and clamps at 100% container', () => {
    const result = scaleImagePosition(basePos, 5)
    // max = min(100/50, 100/50) = 2
    expect(result.width).toBe(100)
    expect(result.height).toBe(100)
  })

  it('scales down with minimum 10%', () => {
    const result = scaleImagePosition(basePos, 0.01)
    // min = max(10/50, 10/50) = 0.2
    expect(result.width).toBeCloseTo(10)
    expect(result.height).toBeCloseTo(10)
  })

  it('returns unchanged for zero-width image', () => {
    const zeroWidth = { ...basePos, width: 0 }
    expect(scaleImagePosition(zeroWidth, 2)).toBe(zeroWidth)
  })

  it('returns unchanged for NaN scale', () => {
    expect(scaleImagePosition(basePos, NaN)).toBe(basePos)
  })

  it('returns unchanged for Infinity scale', () => {
    expect(scaleImagePosition(basePos, Infinity)).toBe(basePos)
  })

  it('preserves aspect ratio', () => {
    const rect: ImagePosition = {
      x: 10, y: 10, width: 60, height: 30,
      rotation: 0, zIndex: 0, flipH: false, flipV: false,
    }
    const result = scaleImagePosition(rect, 1.5)
    expect(result.width / result.height).toBeCloseTo(60 / 30)
  })
})

// ── cornerScaleFromDrag ─────────────────────────────────────────

describe('cornerScaleFromDrag', () => {
  const pos: ImagePosition = {
    x: 25, y: 25, width: 50, height: 50,
    rotation: 0, zIndex: 0, flipH: false, flipV: false,
  }
  const canvas = { width: 400, height: 400 }

  it('returns 1 for no movement', () => {
    expect(cornerScaleFromDrag(pos, canvas, 0, 0)).toBe(1)
  })

  it('increases for outward drag (positive dx+dy, unrotated)', () => {
    const scale = cornerScaleFromDrag(pos, canvas, 10, 10)
    expect(scale).toBeGreaterThan(1)
  })

  it('decreases for inward drag (negative dx+dy, unrotated)', () => {
    const scale = cornerScaleFromDrag(pos, canvas, -10, -10)
    expect(scale).toBeLessThan(1)
  })

  it('accounts for horizontal flip', () => {
    const flipped = { ...pos, flipH: true }
    // With flipH, positive dx should DECREASE scale (corner is on the left)
    const normal = cornerScaleFromDrag(pos, canvas, 20, 0)
    const flipResult = cornerScaleFromDrag(flipped, canvas, 20, 0)
    expect(normal).toBeGreaterThan(1)
    expect(flipResult).toBeLessThan(1)
  })
})

// ── wrapDegrees ─────────────────────────────────────────────────

describe('wrapDegrees', () => {
  it('leaves 0 as 0', () => {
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

  it('leaves 45 as 45', () => {
    expect(wrapDegrees(45)).toBe(45)
  })

  it('wraps 400 to 40', () => {
    expect(wrapDegrees(400)).toBeCloseTo(40)
  })
})

// ── rotationFromDrag ────────────────────────────────────────────

describe('rotationFromDrag', () => {
  it('returns startRotation when angles are equal', () => {
    expect(rotationFromDrag(45, 30, 30)).toBe(45)
  })

  it('adds the angular delta', () => {
    expect(rotationFromDrag(10, 20, 50)).toBe(40) // 10 + (50 - 20)
  })

  it('wraps into [0, 360)', () => {
    const result = rotationFromDrag(350, 10, 30)
    expect(result).toBe(10) // (350 + 20) % 360 = 10
  })
})

// ── keepImageVisible ────────────────────────────────────────────

describe('keepImageVisible', () => {
  it('returns unchanged for a centered image', () => {
    const pos: ImagePosition = {
      x: 25, y: 25, width: 50, height: 50,
      rotation: 0, zIndex: 0, flipH: false, flipV: false,
    }
    const result = keepImageVisible(pos, { width: 400, height: 400 })
    expect(result.x).toBe(25)
    expect(result.y).toBe(25)
  })

  it('returns unchanged for zero-size canvas', () => {
    const pos: ImagePosition = {
      x: 200, y: 200, width: 50, height: 50,
      rotation: 0, zIndex: 0, flipH: false, flipV: false,
    }
    expect(keepImageVisible(pos, { width: 0, height: 0 })).toBe(pos)
  })
})

// ── layerTypeOf ─────────────────────────────────────────────────

describe('layerTypeOf', () => {
  it('returns explicit layerType when set', () => {
    expect(layerTypeOf({ id: 'a', type: 'sticker', layerType: 'background' })).toBe('background')
    expect(layerTypeOf({ id: 'b', type: 'photo', layerType: 'element' })).toBe('element')
  })

  it('stickers default to element', () => {
    expect(layerTypeOf({ id: 'a', type: 'sticker' })).toBe('element')
  })

  it('photos default to background', () => {
    expect(layerTypeOf({ id: 'a', type: 'photo' })).toBe('background')
  })

  it('ai-generated defaults to background', () => {
    expect(layerTypeOf({ id: 'a', type: 'ai-generated' })).toBe('background')
  })

  it('sketches default to background', () => {
    expect(layerTypeOf({ id: 'a', type: 'sketch' })).toBe('background')
  })
})

// ── imageGeometry ───────────────────────────────────────────────

describe('imageGeometry', () => {
  it('uses stored position when present', () => {
    const image = { id: 'a', type: 'photo' as const, position: { x: 5, y: 5, width: 90, height: 90 } }
    const geo = imageGeometry(image)
    expect(geo.x).toBe(5)
    expect(geo.width).toBe(90)
  })

  it('falls back to background default for a photo with no position', () => {
    const image = { id: 'a', type: 'photo' as const }
    const geo = imageGeometry(image)
    expect(geo).toEqual(DEFAULT_IMAGE_GEOMETRY['ai-generated'])
  })

  it('falls back to sticker default for a sticker with no position', () => {
    const image = { id: 'a', type: 'sticker' as const }
    const geo = imageGeometry(image)
    expect(geo).toEqual(DEFAULT_IMAGE_GEOMETRY.sticker)
  })

  it('merges partial position onto fallback', () => {
    const image = { id: 'a', type: 'sticker' as const, position: { x: 50 } }
    const geo = imageGeometry(image)
    expect(geo.x).toBe(50)
    expect(geo.y).toBe(DEFAULT_IMAGE_GEOMETRY.sticker.y)
    expect(geo.width).toBe(DEFAULT_IMAGE_GEOMETRY.sticker.width)
  })
})

// ── effectiveZ ──────────────────────────────────────────────────

describe('effectiveZ', () => {
  it('returns stored zIndex when present', () => {
    expect(effectiveZ({ id: 'a', type: 'photo', position: { zIndex: 5 } }, 0)).toBe(5)
  })

  it('returns high band + index when no zIndex', () => {
    const z = effectiveZ({ id: 'a', type: 'photo' }, 3)
    expect(z).toBe(1_000_003)
  })

  it('returns high band + index for null position', () => {
    const z = effectiveZ({ id: 'a', type: 'photo', position: null }, 7)
    expect(z).toBe(1_000_007)
  })
})

// ── stackOrder ──────────────────────────────────────────────────

describe('stackOrder', () => {
  it('puts backgrounds before elements', () => {
    const images: StackImage[] = [
      { id: 'sticker', type: 'sticker' },
      { id: 'bg', type: 'ai-generated' },
    ]
    const ordered = stackOrder(images)
    expect(ordered[0].id).toBe('bg')
    expect(ordered[1].id).toBe('sticker')
  })

  it('orders within a plane by zIndex', () => {
    const images: StackImage[] = [
      { id: 'a', type: 'sticker', position: { zIndex: 2 } },
      { id: 'b', type: 'sticker', position: { zIndex: 1 } },
      { id: 'c', type: 'sticker', position: { zIndex: 3 } },
    ]
    const ids = stackOrder(images).map((i) => i.id)
    expect(ids).toEqual(['b', 'a', 'c'])
  })

  it('breaks ties by array index', () => {
    const images: StackImage[] = [
      { id: 'a', type: 'sticker', position: { zIndex: 1 } },
      { id: 'b', type: 'sticker', position: { zIndex: 1 } },
    ]
    const ids = stackOrder(images).map((i) => i.id)
    expect(ids).toEqual(['a', 'b'])
  })

  it('handles empty array', () => {
    expect(stackOrder([])).toEqual([])
  })
})

// ── stackOrderTopFirst ──────────────────────────────────────────

describe('stackOrderTopFirst', () => {
  it('reverses the bottom-to-top order', () => {
    const images: StackImage[] = [
      { id: 'bg', type: 'photo' },
      { id: 'sticker', type: 'sticker' },
    ]
    const ids = stackOrderTopFirst(images)
    expect(ids).toEqual(['sticker', 'bg'])
  })
})

// ── moveInStack ─────────────────────────────────────────────────

describe('moveInStack', () => {
  it('moves a sticker up within its plane', () => {
    const images: StackImage[] = [
      { id: 'a', type: 'sticker', position: { zIndex: 0 } },
      { id: 'b', type: 'sticker', position: { zIndex: 1 } },
    ]
    const ids = moveInStack(images, 'a', 'up')
    expect(ids).toEqual(['b', 'a'])
  })

  it('refuses to move a background into the element plane', () => {
    const images: StackImage[] = [
      { id: 'bg', type: 'photo', position: { zIndex: 0 } },
      { id: 'el', type: 'sticker', position: { zIndex: 0 } },
    ]
    const before = stackOrder(images).map((i) => i.id)
    const after = moveInStack(images, 'bg', 'up')
    expect(after).toEqual(before)
  })

  it('no-ops for a missing image id', () => {
    const images: StackImage[] = [{ id: 'a', type: 'sticker' }]
    const result = moveInStack(images, 'missing', 'up')
    expect(result).toEqual(['a'])
  })

  it('no-ops when already at the top of its plane', () => {
    const images: StackImage[] = [
      { id: 'a', type: 'sticker', position: { zIndex: 0 } },
      { id: 'b', type: 'sticker', position: { zIndex: 1 } },
    ]
    const result = moveInStack(images, 'b', 'up')
    expect(result).toEqual(['a', 'b'])
  })
})

// ── normalizedStackZ ────────────────────────────────────────────

describe('normalizedStackZ', () => {
  it('maps bottom-to-top ids to 0-based indices', () => {
    expect(normalizedStackZ(['a', 'b', 'c'])).toEqual({ a: 0, b: 1, c: 2 })
  })

  it('returns empty for empty input', () => {
    expect(normalizedStackZ([])).toEqual({})
  })
})

// ── reorderPageImages ───────────────────────────────────────────

describe('reorderPageImages', () => {
  it('swaps two stickers and normalizes zIndex', () => {
    const images = [
      { id: 'a', type: 'sticker' as const, position: { zIndex: 0 } },
      { id: 'b', type: 'sticker' as const, position: { zIndex: 1 } },
    ]
    const result = reorderPageImages(images, 'a', 'up')
    const a = result.find((i) => i.id === 'a')!
    const b = result.find((i) => i.id === 'b')!
    expect(a.position!.zIndex).toBeGreaterThan(b.position!.zIndex!)
  })

  it('does not modify images in the other plane', () => {
    const images = [
      { id: 'bg', type: 'photo' as const, position: { zIndex: 0 } },
      { id: 'a', type: 'sticker' as const, position: { zIndex: 0 } },
      { id: 'b', type: 'sticker' as const, position: { zIndex: 1 } },
    ]
    const result = reorderPageImages(images, 'a', 'up')
    const bg = result.find((i) => i.id === 'bg')!
    expect(bg.position).toEqual({ zIndex: 0 })
  })

  it('returns input unchanged for a missing image', () => {
    const images = [{ id: 'a', type: 'sticker' as const }]
    expect(reorderPageImages(images, 'missing', 'up')).toBe(images)
  })
})

// ── backgroundTarget ────────────────────────────────────────────

describe('backgroundTarget', () => {
  it('returns the selected background', () => {
    const images = [
      { id: 'bg1', type: 'ai-generated' as const, position: { zIndex: 0 } },
      { id: 'bg2', type: 'photo' as const, position: { zIndex: 1 } },
      { id: 'el', type: 'sticker' as const, position: { zIndex: 0 } },
    ]
    expect(backgroundTarget(images, 'bg1')?.id).toBe('bg1')
  })

  it('falls back to topmost background when no selection', () => {
    const images = [
      { id: 'bg1', type: 'ai-generated' as const, position: { zIndex: 0 } },
      { id: 'bg2', type: 'photo' as const, position: { zIndex: 1 } },
    ]
    expect(backgroundTarget(images)?.id).toBe('bg2')
  })

  it('ignores stickers', () => {
    const images = [
      { id: 'el', type: 'sticker' as const, position: { zIndex: 5 } },
    ]
    expect(backgroundTarget(images)).toBeUndefined()
  })

  it('returns undefined for empty images', () => {
    expect(backgroundTarget([])).toBeUndefined()
  })
})
