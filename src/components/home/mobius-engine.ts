import {
  beginDrag,
  clamp,
  ease,
  dragProgress,
  mix,
  modeDirection,
  moveDrag,
  pathDelta,
  samplePath,
  shouldReverse,
  wrap,
  type ProxyMode,
  type RingDrag,
} from './mobius-motion'
import {
  canvasRenderer,
  webGLRenderer,
  type Dot,
  type ParticleRenderer,
} from './mobius-renderer'

export interface MobiusState {
  mode: ProxyMode
  flowing: boolean
  paused: boolean
  pending: boolean
  dark: boolean
}

const DOTS = 760
const SPEED = 0.155
const TAU = 2 * Math.PI

function makeDots(): Dot[] {
  let seed = 17
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  return Array.from({ length: DOTS }, (_, index) => ({
    base: (index + random()) / DOTS,
    ribbon: random() * 2 - 1,
    thickness: random() * 2 - 1,
    size: 2.65 + random() ** 1.95 * 5.6,
    hue: random(),
    shape: random() * TAU,
    x: 0,
    y: 0,
    z: 0,
    diameter: 0,
    red: 0,
    green: 0,
    blue: 0,
    opacity: 0,
    warm: 0,
    colorFrom: 0,
    offsetX: 0,
    offsetY: 0,
  }))
}

const palettes = {
  light: [
    [
      [0.1, 0.57, 0.64],
      [0.15, 0.67, 0.48],
      [0.52, 0.7, 0.34],
    ],
    [
      [0.76, 0.27, 0.39],
      [0.91, 0.4, 0.32],
      [0.88, 0.59, 0.28],
    ],
  ],
  dark: [
    [
      [0.37, 0.84, 0.93],
      [0.45, 0.89, 0.67],
      [0.7, 0.89, 0.45],
    ],
    [
      [0.97, 0.45, 0.56],
      [1, 0.56, 0.47],
      [0.99, 0.75, 0.49],
    ],
  ],
}

export function startMobius(
  canvas: HTMLCanvasElement,
  fallback: HTMLCanvasElement,
  host: HTMLElement,
  initial: MobiusState,
  onReverse: () => void,
) {
  const dots = makeDots()
  const layout = { x: 0, y: 0, width: 1 }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let state = initial
  let focus = document.hasFocus() && !document.hidden
  let width = 0
  let height = 0
  let ratio = 1
  let frame = 0
  let previousTime = 0
  let phase = 0
  let speed = initial.flowing ? modeDirection(initial.mode) * SPEED : 0
  let targetWarm = initial.mode === 'tun' ? 1 : 0
  let transition: {
    elapsed: number
    speed: number
    origin: number
    reverses: boolean
  } | null = null
  let pointer: { x: number; y: number } | null = null
  let drag: RingDrag | null = null
  let armed = false
  let grip = 0
  let gripPosition = 0
  let gripTarget = 0
  let gripDirection = 1
  let renderer: ParticleRenderer | undefined
  let hasDrawn = false
  for (const dot of dots) dot.warm = targetWarm

  function selectRenderer(gpu: boolean) {
    renderer?.dispose()
    const accelerated = gpu ? webGLRenderer(canvas, DOTS) : undefined
    renderer = accelerated ?? canvasRenderer(fallback)
    canvas.hidden = !accelerated
    fallback.hidden = Boolean(accelerated)
  }

  const available = () => focus && !document.hidden && !state.paused
  const targetSpeed = () =>
    state.flowing ? modeDirection(state.mode) * SPEED : 0

  function wake() {
    if (!frame && renderer && available()) {
      previousTime = 0
      frame = requestAnimationFrame(tick)
    }
  }

  function resize() {
    const box = host.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return
    width = box.width
    height = box.height
    ratio = Math.min(window.devicePixelRatio || 1, 2)
    layout.x = width * 0.5
    layout.y = height * 0.47
    layout.width = Math.min(width * 0.85, height * 2.16)
    for (const surface of [canvas, fallback]) {
      const surfaceWidth = Math.round(width * ratio)
      const surfaceHeight = Math.round(height * ratio)
      if (surface.width !== surfaceWidth) surface.width = surfaceWidth
      if (surface.height !== surfaceHeight) surface.height = surfaceHeight
    }
    wake()
  }

  function tick(time: number) {
    frame = 0
    if (!available() || !renderer || width < 1) return
    const dt = previousTime ? Math.min(time - previousTime, 40) : 16.7
    previousTime = time
    const staticMotion = reducedMotion.matches
    const activeTransition = transition
    const target = staticMotion ? 0 : targetSpeed()
    const gripGoal = staticMotion ? 0 : gripTarget
    const response = 1 - Math.exp(-dt / 95)
    grip = mix(grip, gripGoal, response)
    if (Math.abs(grip - gripGoal) < 0.002) grip = gripGoal
    if (activeTransition && !staticMotion) {
      activeTransition.elapsed += dt
      const elapsed = activeTransition.elapsed
      if (activeTransition.reverses && state.flowing) {
        if (elapsed < 200)
          speed = mix(activeTransition.speed, 0, ease(elapsed / 200))
        else speed = target * ease((elapsed - 350) / 250)
      } else {
        speed = mix(activeTransition.speed, target, ease(elapsed / 260))
      }
    } else if (!staticMotion) {
      speed = mix(speed, target * (1 - grip * 0.88), response)
      if (Math.abs(speed - target) < 0.0001 && grip === 0) speed = target
    } else {
      speed = 0
    }
    phase = (((phase + (speed * dt) / 1000) % 2) + 2) % 2

    let settling = grip !== gripGoal || Math.abs(speed - target) > 0.0001
    const [cool, warm] = palettes[state.dark ? 'dark' : 'light']
    for (const dot of dots) {
      const position = dot.base + phase
      const distance = pathDelta(position, gripPosition)
      const influence = ease(1 - Math.abs(distance) / 0.115) * grip
      const pulled =
        position -
        gripDirection * influence * 0.028 -
        distance * influence * 0.42
      const point = samplePath(pulled)
      const twist = pulled * Math.PI
      const ribbonWidth = layout.width * 0.04
      const ribbon =
        (dot.ribbon * Math.cos(twist) +
          dot.thickness * 0.52 * Math.sin(twist)) *
        ribbonWidth
      const depth =
        point.z * 0.74 +
        (dot.ribbon * Math.sin(twist) -
          dot.thickness * 0.48 * Math.cos(twist)) *
          0.24
      const x = layout.x + point.x * layout.width - ribbon * point.ty
      const y = layout.y + point.y * layout.width + ribbon * point.tx
      let repelX = 0
      let repelY = 0
      if (pointer && !drag && !state.pending && !staticMotion) {
        const dx = x - pointer.x
        const dy = y - pointer.y
        const length = Math.hypot(dx, dy)
        const radius = clamp(layout.width * 0.095, 46, 82)
        if (length > 0.05 && length < radius) {
          const push = 21 * ease(1 - length / radius)
          repelX = (dx / length) * push
          repelY = (dy / length) * push
        }
      }
      dot.offsetX = staticMotion ? 0 : mix(dot.offsetX, repelX, response)
      dot.offsetY = staticMotion ? 0 : mix(dot.offsetY, repelY, response)
      if (
        Math.abs(dot.offsetX - repelX) > 0.035 ||
        Math.abs(dot.offsetY - repelY) > 0.035
      ) {
        settling = true
      } else {
        dot.offsetX = repelX
        dot.offsetY = repelY
      }
      dot.x = x + dot.offsetX
      dot.y = y + dot.offsetY
      dot.z = depth
      dot.diameter =
        dot.size * clamp(layout.width / 620, 0.66, 1.22) * (1 + depth * 0.16)
      dot.opacity = clamp(
        0.57 +
          depth * 0.17 +
          dot.hue * 0.24 +
          influence * (armed ? 0.21 : 0.08),
      )

      if (activeTransition && !staticMotion) {
        const wave = wrap(
          (dot.base - activeTransition.origin) * modeDirection(state.mode),
        )
        const begins = activeTransition.reverses ? 570 : 0
        const progress = ease(
          (activeTransition.elapsed - begins - wave * 340) / 250,
        )
        dot.warm = mix(dot.colorFrom, targetWarm, progress)
      } else {
        dot.warm = targetWarm
      }
      const hue = clamp(0.58 * dot.hue + 0.42 * (0.5 + 0.5 * point.x)) * 2
      const band = Math.min(1, Math.floor(hue))
      const shade = hue - band
      dot.red = mix(
        mix(cool[band][0], cool[band + 1][0], shade),
        mix(warm[band][0], warm[band + 1][0], shade),
        dot.warm,
      )
      dot.green = mix(
        mix(cool[band][1], cool[band + 1][1], shade),
        mix(warm[band][1], warm[band + 1][1], shade),
        dot.warm,
      )
      dot.blue = mix(
        mix(cool[band][2], cool[band + 1][2], shade),
        mix(warm[band][2], warm[band + 1][2], shade),
        dot.warm,
      )
    }
    if (
      transition &&
      (staticMotion || transition.elapsed >= (transition.reverses ? 1160 : 590))
    ) {
      transition = null
    }
    dots.sort((a, b) => a.z - b.z)
    renderer.draw(dots, width, height, ratio)
    hasDrawn = true
    if (!staticMotion && (state.flowing || transition || settling)) {
      frame = requestAnimationFrame(tick)
    }
  }

  function clearDrag() {
    const id = drag?.id
    drag = null
    armed = false
    delete host.dataset.ringDrag
    if (id !== undefined && host.hasPointerCapture(id))
      host.releasePointerCapture(id)
  }

  function suspend() {
    cancelAnimationFrame(frame)
    frame = 0
    pointer = null
    gripTarget = 0
    clearDrag()
  }

  function point(event: PointerEvent) {
    const box = host.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  function isControl(event: PointerEvent) {
    return (
      event.target instanceof Element &&
      Boolean(event.target.closest('button, input, a, [role="button"]'))
    )
  }

  function pointerDown(event: PointerEvent) {
    if (
      event.button !== 0 ||
      event.pointerType !== 'mouse' ||
      !event.isPrimary ||
      !available() ||
      state.pending ||
      drag ||
      !hasDrawn ||
      isControl(event)
    )
      return
    const { x, y } = point(event)
    let hit: Dot | undefined
    let nearest = Infinity
    for (let index = dots.length - 1; index >= 0; index--) {
      const dot = dots[index]
      const distance = Math.hypot(dot.x - x, dot.y - y) - dot.diameter * 0.5
      if (distance <= 1.25) {
        hit = dot
        break
      }
      if (distance <= 4.5 && distance < nearest) {
        hit = dot
        nearest = distance
      }
    }
    if (!hit) return
    try {
      host.setPointerCapture(event.pointerId)
    } catch {
      return
    }
    event.preventDefault()
    gripPosition = hit.base + phase
    gripDirection = modeDirection(state.mode)
    drag = beginDrag(
      event.pointerId,
      gripPosition,
      x,
      y,
      event.timeStamp,
      state.mode,
    )
    host.dataset.ringDrag = 'active'
    wake()
  }

  function move(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !available()) return
    const position = point(event)
    pointer = !isControl(event) || drag ? position : null
    if (drag?.id === event.pointerId) {
      if ((event.buttons & 1) === 0) {
        gripTarget = 0
        clearDrag()
      } else {
        moveDrag(drag, layout, position.x, position.y, event.timeStamp)
        gripTarget = dragProgress(drag, layout)
        gripPosition = drag.position
        armed = shouldReverse(drag, layout, event.timeStamp)
        host.dataset.ringDrag = armed ? 'armed' : 'active'
      }
    }
    wake()
  }

  function release(event: PointerEvent) {
    const current = drag
    if (current?.id !== event.pointerId) return
    const { x, y } = point(event)
    if (event.type === 'pointerup')
      moveDrag(current, layout, x, y, event.timeStamp)
    const commit =
      event.type === 'pointerup' &&
      !state.pending &&
      available() &&
      shouldReverse(current, layout, event.timeStamp)
    gripTarget = 0
    if (x < 0 || x > width || y < 0 || y > height || event.type !== 'pointerup')
      pointer = null
    clearDrag()
    if (commit) onReverse()
    wake()
  }

  function leave() {
    pointer = null
    wake()
  }

  function visibility() {
    focus = document.hasFocus() && !document.hidden
    if (available()) resize()
    else suspend()
  }

  function blur() {
    focus = false
    suspend()
  }

  function lost(event: Event) {
    event.preventDefault()
    selectRenderer(false)
    wake()
  }

  function restored() {
    selectRenderer(true)
    wake()
  }

  selectRenderer(true)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  reducedMotion.addEventListener('change', wake)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('focus', visibility)
  window.addEventListener('blur', blur)
  window.addEventListener('pageshow', visibility)
  window.addEventListener('pagehide', blur)
  host.addEventListener('pointerdown', pointerDown)
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerleave', leave)
  host.addEventListener('pointerup', release)
  host.addEventListener('pointercancel', release)
  host.addEventListener('lostpointercapture', release)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  resize()

  return {
    update(next: MobiusState) {
      const switched = state.mode !== next.mode
      const flowChanged = state.flowing !== next.flowing
      if (switched || flowChanged || next.pending) {
        gripTarget = 0
        clearDrag()
      }
      if (switched) {
        for (const dot of dots) dot.colorFrom = dot.warm
        targetWarm = next.mode === 'tun' ? 1 : 0
        transition = {
          elapsed: 0,
          speed,
          origin: (grip > 0.02 ? gripPosition : 0) - phase,
          reverses: state.flowing && next.flowing,
        }
      }
      state = next
      if (!available()) suspend()
      else wake()
    },
    dispose() {
      suspend()
      observer.disconnect()
      reducedMotion.removeEventListener('change', wake)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('focus', visibility)
      window.removeEventListener('blur', blur)
      window.removeEventListener('pageshow', visibility)
      window.removeEventListener('pagehide', blur)
      host.removeEventListener('pointerdown', pointerDown)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', release)
      host.removeEventListener('pointercancel', release)
      host.removeEventListener('lostpointercapture', release)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      renderer?.dispose()
    },
  }
}
