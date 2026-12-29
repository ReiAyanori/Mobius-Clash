import { describe, expect, it } from 'vitest'

import {
  beginDrag,
  moveDrag,
  pathDelta,
  samplePath,
  shouldReverse,
  type ProxyMode,
} from './mobius-motion'

const layout = { x: 500, y: 280, width: 800 }
const start = 0.035

function coords(position: number) {
  const point = samplePath(position)
  return {
    x: layout.x + point.x * layout.width,
    y: layout.y + point.y * layout.width,
  }
}

function gesture(mode: ProxyMode, from: number, travel: number, delay = 15) {
  const origin = coords(from)
  const drag = beginDrag(1, from, origin.x, origin.y, 0, mode)
  for (let step = 1; step <= 12; step++) {
    const point = coords(from + (travel * step) / 12)
    moveDrag(drag, layout, point.x, point.y, step * delay)
  }
  return drag
}

describe('Möbius ring drag', () => {
  it('uses opposite signed travel in the two modes', () => {
    expect(shouldReverse(gesture('system', start, -0.055), layout, 185)).toBe(
      true,
    )
    expect(shouldReverse(gesture('tun', start, 0.055), layout, 185)).toBe(true)
    expect(shouldReverse(gesture('system', start, 0.055), layout, 185)).toBe(
      false,
    )
    expect(shouldReverse(gesture('tun', start, -0.055), layout, 185)).toBe(
      false,
    )
  })

  it('ignores short, slow, sideways and stale gestures', () => {
    expect(shouldReverse(gesture('system', start, -0.01), layout, 185)).toBe(
      false,
    )
    expect(
      shouldReverse(gesture('system', start, -0.055, 130), layout, 1565),
    ).toBe(false)
    expect(shouldReverse(gesture('system', start, -0.055), layout, 500)).toBe(
      false,
    )

    const { x, y } = coords(start)
    const { tx, ty } = samplePath(start)
    const drag = beginDrag(1, start, x, y, 0, 'system')
    moveDrag(drag, layout, x - 90 * ty, y + 90 * tx, 16)
    expect(shouldReverse(drag, layout, 20)).toBe(false)
  })

  it('keeps the front and back strands distinct through their intersection', () => {
    const front = gesture('system', 0.018, -0.042)
    const back = gesture('system', 0.518, -0.042)
    expect(samplePath(0).z).toBeGreaterThan(samplePath(0.5).z)
    expect(Math.abs(pathDelta(front.position, -0.024))).toBeLessThan(0.008)
    expect(Math.abs(pathDelta(back.position, 0.476))).toBeLessThan(0.008)
    expect(shouldReverse(front, layout, 185)).toBe(true)
    expect(shouldReverse(back, layout, 185)).toBe(true)
  })
})
