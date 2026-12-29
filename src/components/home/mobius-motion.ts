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

const TAU = Math.PI * 2
const SEGMENTS = 384
const path = Array.from({ length: SEGMENTS + 1 }, (_, index) => {
  const angle = (index / SEGMENTS) * TAU
  const dx = Math.cos(angle) / 2
  const dy = (2 * Math.cos(2 * angle)) / 7.1
  const length = Math.hypot(dx, dy)
  return {
    x: Math.sin(angle) / 2,
    y: Math.sin(2 * angle) / 7.1,
    z: Math.cos(angle),
    tx: dx / length,
    ty: dy / length,
    distance: 0,
  }
})
for (let index = 1; index < path.length; index++) {
  const current = path[index]
  const previous = path[index - 1]
  current.distance =
    previous.distance +
    Math.hypot(current.x - previous.x, current.y - previous.y)
}
const pathLength = path[SEGMENTS].distance

export function samplePath(position: number) {
  const distance = wrap(position) * pathLength
  let low = 0
  let high = SEGMENTS
  while (high - low > 1) {
    const middle = (low + high) >>> 1
    if (path[middle].distance <= distance) low = middle
    else high = middle
  }
  const a = path[low]
  const b = path[high]
  const amount = (distance - a.distance) / (b.distance - a.distance)
  return {
    x: mix(a.x, b.x, amount),
    y: mix(a.y, b.y, amount),
    z: mix(a.z, b.z, amount),
    tx: mix(a.tx, b.tx, amount),
    ty: mix(a.ty, b.ty, amount),
  }
}

export const pathDelta = (position: number, origin: number) =>
  wrap(position - origin + 0.5) - 0.5

export interface RingLayout {
  x: number
  y: number
  width: number
}

export interface RingDrag {
  id: number
  position: number
  x: number
  y: number
  time: number
  reverse: number
  forward: number
  sideways: number
  peakSpeed: number
  lastReverse: number
  direction: number
}

export function beginDrag(
  id: number,
  position: number,
  x: number,
  y: number,
  time: number,
  mode: ProxyMode,
): RingDrag {
  return {
    id,
    position,
    x,
    y,
    time,
    reverse: 0,
    forward: 0,
    sideways: 0,
    peakSpeed: 0,
    lastReverse: -Infinity,
    direction: modeDirection(mode),
  }
}

export function moveDrag(
  drag: RingDrag,
  layout: RingLayout,
  x: number,
  y: number,
  time: number,
) {
  const dx = x - drag.x
  const dy = y - drag.y
  const length = Math.hypot(dx, dy)
  if (length < 0.5) return

  const tangent = samplePath(drag.position)
  const travel = drag.direction * (dx * tangent.tx + dy * tangent.ty)
  const lateral = Math.abs(dx * tangent.ty - dy * tangent.tx)
  const elapsed = Math.max(8, time - drag.time)
  const range = clamp((length * 1.5) / (layout.width * pathLength), 0.002, 0.08)
  let nearest = drag.position
  let best = Infinity
  for (let step = -8; step <= 8; step++) {
    const position = drag.position + (step / 8) * range
    const point = samplePath(position)
    const distance = Math.hypot(
      layout.x + layout.width * point.x - x,
      layout.y + layout.width * point.y - y,
    )
    if (distance < best) {
      nearest = position
      best = distance
    }
  }
  drag.x = x
  drag.y = y
  drag.time = time
  drag.position = nearest
  if (best > clamp(layout.width * 0.067, 24, 54)) {
    drag.sideways += length
    return
  }

  drag.sideways += lateral
  if (travel < 0) {
    drag.reverse -= travel
    drag.peakSpeed = Math.max(drag.peakSpeed, -travel / elapsed)
    drag.lastReverse = time
  } else {
    drag.forward += travel
  }
}

const dragThreshold = (width: number) => clamp(width * 0.085, 42, 74)

export function dragProgress(drag: RingDrag, layout: RingLayout) {
  return clamp(
    (drag.reverse - drag.forward * 1.4) / dragThreshold(layout.width),
  )
}

export function shouldReverse(
  drag: RingDrag,
  layout: RingLayout,
  time: number,
) {
  return (
    dragProgress(drag, layout) === 1 &&
    drag.reverse > drag.sideways * 1.1 &&
    drag.reverse > drag.forward * 2.5 &&
    drag.peakSpeed >= 0.12 &&
    time - drag.lastReverse <= 220
  )
}
