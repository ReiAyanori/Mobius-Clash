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
  return isHorizontalDrag(drag)
    ? clamp(Math.abs(dragDelta(drag)) / dragThreshold(layout.width))
    : 0
}

function isHorizontalDrag(drag: RingDrag) {
  return Math.abs(dragDelta(drag)) >= Math.abs(drag.y - drag.startY)
}

export function dragPhaseOffset(drag: RingDrag, layout: RingLayout) {
  if (!isHorizontalDrag(drag)) return 0
  const delta = dragDelta(drag)
  const distance = Math.max(0, Math.abs(delta) - CLICK_SLOP)
  return (
    -Math.sign(delta) *
    clamp((distance / Math.max(layout.width, 1)) * 0.42, 0, 0.105)
  )
}

export function dragTargetMode(
  drag: RingDrag,
  layout: RingLayout,
): ProxyMode | null {
  if (
    !isHorizontalDrag(drag) ||
    Math.abs(dragDelta(drag)) < dragThreshold(layout.width)
  ) {
    return null
  }
  // Screen direction always selects an explicit mode, not a relative toggle.
  return dragDelta(drag) < 0 ? 'system' : 'tun'
}

export function shouldSwitchMode(drag: RingDrag, layout: RingLayout) {
  const target = dragTargetMode(drag, layout)
  return target !== null && target !== drag.mode
}

export function isClick(drag: RingDrag) {
  return Math.hypot(drag.x - drag.startX, drag.y - drag.startY) <= CLICK_SLOP
}
