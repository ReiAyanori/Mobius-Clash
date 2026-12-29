import { describe, expect, it } from 'vitest'

import {
  beginDrag,
  dragPhaseOffset,
  dragProgress,
  dragTargetMode,
  isClick,
  moveDrag,
  shouldSwitchMode,
} from './mobius-motion'

const layout = { x: 500, y: 280, width: 800 }

describe('Möbius ring gestures', () => {
  it('selects the system mode on a left drag and TUN on a right drag', () => {
    for (const mode of ['system', 'tun'] as const) {
      for (const delta of [-70, 70]) {
        const drag = beginDrag(1, 400, 300, 0, mode)
        moveDrag(drag, 400 + delta, 302, 120)
        expect(dragProgress(drag, layout)).toBe(1)
        expect(Math.sign(dragPhaseOffset(drag, layout))).toBe(-Math.sign(delta))
        const expectedMode = delta < 0 ? 'system' : 'tun'
        expect(dragTargetMode(drag, layout)).toBe(expectedMode)
        expect(shouldSwitchMode(drag, layout)).toBe(mode !== expectedMode)
        expect(isClick(drag)).toBe(false)
      }
    }
  })

  it('does not switch modes for short or vertical drags', () => {
    const short = beginDrag(1, 400, 300, 0, 'tun')
    moveDrag(short, 430, 300, 80)
    expect(dragTargetMode(short, layout)).toBeNull()
    expect(shouldSwitchMode(short, layout)).toBe(false)
    expect(isClick(short)).toBe(false)

    const vertical = beginDrag(2, 400, 300, 0, 'tun')
    moveDrag(vertical, 405, 420, 80)
    expect(dragTargetMode(vertical, layout)).toBeNull()
    expect(shouldSwitchMode(vertical, layout)).toBe(false)
    expect(dragPhaseOffset(vertical, layout)).toBe(0)
    expect(isClick(vertical)).toBe(false)
  })

  it('treats a press without meaningful movement as a click', () => {
    const click = beginDrag(1, 400, 300, 0, 'system')
    moveDrag(click, 403, 302, 90)
    expect(isClick(click)).toBe(true)
    expect(dragPhaseOffset(click, layout)).toBe(0)
    expect(dragTargetMode(click, layout)).toBeNull()
    expect(shouldSwitchMode(click, layout)).toBe(false)

    moveDrag(click, 430, 302, 140)
    expect(isClick(click)).toBe(false)
  })
})
