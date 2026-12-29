export type ProxyMode = 'system' | 'tun'

export const modeDirection = (mode: ProxyMode) => (mode === 'tun' ? -1 : 1)
export const wrap = (value: number) => value - Math.floor(value)
export const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value))
export const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount
export const ease = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

const CLICK_SLOP = 6
const dragThreshold = (width: number) => clamp(width * 0.075, 40, 68)

export interface RingLayout {
  x: number
  y: number
  width: number
}

export interface RingDrag {
  id: number
  startX: number
  startY: number
  x: number
  y: number
  time: number
  mode: ProxyMode
}

export function beginDrag(
  id: number,
  x: number,
  y: number,
  time: number,
  mode: ProxyMode,
): RingDrag {
  return {
    id,
    startX: x,
    startY: y,
    x,
    y,
    time,
    mode,
  }
}

export function moveDrag(drag: RingDrag, x: number, y: number, time: number) {
  drag.x = x
  drag.y = y
  drag.time = time
}

export function dragDelta(drag: RingDrag) {
  return drag.x - drag.startX
}

export function dragProgress(drag: RingDrag, layout: RingLayout) {
  return clamp(Math.abs(dragDelta(drag)) / dragThreshold(layout.width))
}

export function shouldSwitchMode(drag: RingDrag, layout: RingLayout) {
  return Math.abs(dragDelta(drag)) >= dragThreshold(layout.width)
}

export function isClick(drag: RingDrag) {
  return Math.hypot(drag.x - drag.startX, drag.y - drag.startY) <= CLICK_SLOP
}
