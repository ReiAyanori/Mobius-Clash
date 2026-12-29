import {
  beginDrag,
  clamp,
  dragPhaseOffset,
  dragProgress,
  dragTargetMode,
  ease,
  isClick,
  mix,
  modeDirection,
  moveDrag,
  type ProxyMode,
  type RingDrag,
} from './mobius-motion'
import {
  canvasRenderer,
  webGLRenderer,
  type Dot,
  type ParticleRenderer,
} from './mobius-renderer'
import {
  BAND_HALF,
  BASE_PITCH,
  BASE_YAW,
  CAMERA_DISTANCE,
  DEPTH_HALF,
  sampleSurface,
  type SurfaceSample,
} from './mobius-surface'

export interface MobiusState {
  mode: ProxyMode
  flowing: boolean
  paused: boolean
  pending: boolean
  dark: boolean
}

const DOTS = 1140
const SPEED = 0.031
const IDLE_SPEED = 0.004
const ACCELERATION_MS = 1550
const DECELERATION_MS = 1450
const REVERSAL_MS = 380
const DRAG_MAX_SPEED = 0.12
const DRAG_RELEASE_MS = 260
const CLICK_IMPULSE = 0.85
const CLICK_SPRING = 28
const CLICK_DAMPING = 9
const CLICK_MAX_OFFSET = 0.075
const TAU = 2 * Math.PI
const LIGHT_X = -0.45
const LIGHT_Y = 0.8
const LIGHT_Z = 0.55
const LIGHT_LENGTH = Math.hypot(LIGHT_X, LIGHT_Y, LIGHT_Z)
const LX = LIGHT_X / LIGHT_LENGTH
const LY = LIGHT_Y / LIGHT_LENGTH
const LZ = LIGHT_Z / LIGHT_LENGTH

interface ViewState {
  camX: number
  camY: number
  camZ: number
  rx: number
  ry: number
  rz: number
  ux: number
  uy: number
  uz: number
  fx: number
  fy: number
  fz: number
  focal: number
  centerNX: number
  centerNY: number
}

function setBasis(view: ViewState, yaw: number, pitch: number) {
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  const camX = Math.sin(yaw) * cosPitch * CAMERA_DISTANCE
  const camY = sinPitch * CAMERA_DISTANCE
  const camZ = Math.cos(yaw) * cosPitch * CAMERA_DISTANCE
  const inverseDistance = 1 / CAMERA_DISTANCE
  const fx = -camX * inverseDistance
  const fy = -camY * inverseDistance
  const fz = -camZ * inverseDistance

  let rx = -fz
  let ry = 0
  let rz = fx
  const rightLength = 1 / Math.hypot(rx, ry, rz)
  rx *= rightLength
  ry *= rightLength
  rz *= rightLength

  view.camX = camX
  view.camY = camY
  view.camZ = camZ
  view.fx = fx
  view.fy = fy
  view.fz = fz
  view.rx = rx
  view.ry = ry
  view.rz = rz
  view.ux = ry * fz - rz * fy
  view.uy = rz * fx - rx * fz
  view.uz = rx * fy - ry * fx
}

function makeDots(): Dot[] {
  let seed = 17
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  return Array.from({ length: DOTS }, (_, index) => {
    const u = (index + random()) / DOTS
    return {
      base: u,
      ribbon: random() * 2 - 1,
      thickness: random() * 2 - 1,
      size: 2.65 + random() ** 1.95 * 5.6,
      hue: random(),
      shape: random() * TAU,
      speed: 0.55 + random() * 0.9,
      inertia: 0.3 + random() * 0.35,
      phase: random() * TAU,
      u,
      flow: 0,
      ox: 0,
      oy: 0,
      oz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      x: 0,
      y: 0,
      z: 0,
      diameter: 0,
      red: 0,
      green: 0,
      blue: 0,
      opacity: 0,
      softness: 0,
      warm: 0,
      colorFrom: 0,
    }
  })
}

const palettes = {
  light: [
    [
      [0x00 / 255, 0x64 / 255, 0xe0 / 255],
      [0x00 / 255, 0x73 / 255, 0xee / 255],
      [0x00 / 255, 0x82 / 255, 0xfb / 255],
    ],
    [
      [0.76, 0.27, 0.39],
      [0.91, 0.4, 0.32],
      [0.88, 0.59, 0.28],
    ],
  ],
  dark: [
    [
      [0x00 / 255, 0x64 / 255, 0xe0 / 255],
      [0x00 / 255, 0x73 / 255, 0xee / 255],
      [0x00 / 255, 0x82 / 255, 0xfb / 255],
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
  onSelectMode: (mode: ProxyMode) => void,
  onToggle: () => void,
) {
  const dots = makeDots()
  const layout = { x: 0, y: 0, width: 1 }
  const view: ViewState = {
    camX: 0,
    camY: 0,
    camZ: CAMERA_DISTANCE,
    rx: 1,
    ry: 0,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    fx: 0,
    fy: 0,
    fz: -1,
    focal: 1,
    centerNX: 0,
    centerNY: 0,
  }
  const surface: SurfaceSample = {
    x: 0,
    y: 0,
    z: 0,
    nx: 0,
    ny: 0,
    nz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    tx: 0,
    ty: 0,
    tz: 0,
  }
  const probe: SurfaceSample = { ...surface }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let state = initial
  let focus = document.hasFocus() && !document.hidden
  let width = 0
  let height = 0
  let ratio = 1
  let frame = 0
  let previousTime = 0
  let flowVelocity = modeDirection(initial.mode) * (initial.flowing ? SPEED : IDLE_SPEED)
  let rampFrom = flowVelocity
  let rampTarget = flowVelocity
  let rampElapsed = ACCELERATION_MS
  let rampDuration = ACCELERATION_MS
  let dragRate = 1
  let burstActive = false
  let gesture: RingDrag | null = null
  let armed = false
  let dragPhaseTarget = 0
  let dragPhaseApplied = 0
  let dragVelocity = 0
  let targetWarm = initial.mode === 'tun' ? 1 : 0
  let transition: {
    elapsed: number
    reverses: boolean
  } | null = null
  let renderer: ParticleRenderer | undefined
  let hasDrawn = false

  for (const dot of dots) {
    dot.warm = targetWarm
    dot.flow = flowVelocity
  }

  function selectRenderer(gpu: boolean) {
    renderer?.dispose()
    const accelerated = gpu ? webGLRenderer(canvas, DOTS) : undefined
    renderer = accelerated ?? canvasRenderer(fallback)
    canvas.hidden = !accelerated
    fallback.hidden = Boolean(accelerated)
  }

  const available = () => focus && !document.hidden && !state.paused

  function wake() {
    if (!frame && renderer && available()) {
      previousTime = 0
      frame = requestAnimationFrame(tick)
    }
  }

  function fitView() {
    setBasis(view, BASE_YAW, BASE_PITCH)
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let step = 0; step < 48; step++) {
      const position = step / 48
      for (const ribbon of [-1, 0, 1]) {
        for (const thickness of [-1, 0, 1]) {
          sampleSurface(position, ribbon, thickness, probe)
          const dx = probe.x - view.camX
          const dy = probe.y - view.camY
          const dz = probe.z - view.camZ
          const zc = dx * view.fx + dy * view.fy + dz * view.fz
          const nx = (dx * view.rx + dy * view.ry + dz * view.rz) / zc
          const ny = (dx * view.ux + dy * view.uy + dz * view.uz) / zc
          if (nx < minX) minX = nx
          if (nx > maxX) maxX = nx
          if (ny < minY) minY = ny
          if (ny > maxY) maxY = ny
        }
      }
    }
    const spanX = Math.max(maxX - minX, 0.001)
    const spanY = Math.max(maxY - minY, 0.001)
    view.focal = Math.min((width * 0.84) / spanX, (height * 0.6) / spanY)
    view.centerNX = (minX + maxX) * 0.5
    view.centerNY = (minY + maxY) * 0.5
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
    fitView()
    for (const target of [canvas, fallback]) {
      const surfaceWidth = Math.round(width * ratio)
      const surfaceHeight = Math.round(height * ratio)
      if (target.width !== surfaceWidth) target.width = surfaceWidth
      if (target.height !== surfaceHeight) target.height = surfaceHeight
    }
    wake()
  }

  function hitRing(x: number, y: number) {
    if (!hasDrawn) return false
    const segments = 96
    let previousX = 0
    let previousY = 0
    let previousDepth = CAMERA_DISTANCE
    let minimum = Infinity
    let nearestDepth = CAMERA_DISTANCE
    for (let index = 0; index <= segments; index++) {
      sampleSurface(index / segments, 0, 0, surface)
      const dx = surface.x - view.camX
      const dy = surface.y - view.camY
      const dz = surface.z - view.camZ
      const zc = dx * view.fx + dy * view.fy + dz * view.fz
      const xc = dx * view.rx + dy * view.ry + dz * view.rz
      const yc = dx * view.ux + dy * view.uy + dz * view.uz
      const sx = layout.x + (xc / zc - view.centerNX) * view.focal
      const sy = layout.y - (yc / zc - view.centerNY) * view.focal
      if (index > 0) {
        const vx = sx - previousX
        const vy = sy - previousY
        const lengthSquared = vx * vx + vy * vy
        const t =
          lengthSquared > 0
            ? clamp(
                ((x - previousX) * vx + (y - previousY) * vy) / lengthSquared,
              )
            : 0
        const closestX = previousX + vx * t
        const closestY = previousY + vy * t
        const distance = Math.hypot(x - closestX, y - closestY)
        if (distance < minimum) {
          minimum = distance
          nearestDepth = previousDepth + (zc - previousDepth) * t
        }
      }
      previousX = sx
      previousY = sy
      previousDepth = zc
    }
    const worldWidth = BAND_HALF + DEPTH_HALF * 0.9
    const tolerance = (worldWidth * view.focal) / nearestDepth + 5
    return minimum <= tolerance
  }

  function clickBurst(x: number, y: number) {
    if (reducedMotion.matches) return
    const radius = clamp(layout.width * 0.05, 25, 42)
    for (const dot of dots) {
      const dx = dot.x - x
      const dy = dot.y - y
      const distance = Math.hypot(dx, dy)
      if (distance >= radius) continue
      const angle = distance < 1 ? dot.phase : Math.atan2(dy, dx)
      const mx = Math.cos(angle)
      const my = -Math.sin(angle)
      const strength = CLICK_IMPULSE * ease(1 - distance / radius)
      // Use actual projected particles, so a front or back strand can react.
      dot.vx += (view.rx * mx + view.ux * my) * strength
      dot.vy += (view.ry * mx + view.uy * my) * strength
      dot.vz += (view.rz * mx + view.uz * my) * strength
    }
    burstActive = true
  }

  function tick(time: number) {
    frame = 0
    if (!available() || !renderer || width < 1) return
    const dtMs = previousTime ? Math.min(time - previousTime, 40) : 16.7
    previousTime = time
    const dt = dtMs / 1000
    const staticMotion = reducedMotion.matches
    const direction = modeDirection(state.mode)

    // The camera and projected ring stay fixed. A drag advances each particle
    // along the same closed surface instead of translating the ring.
    let dragPhaseStep = 0
    if (staticMotion) {
      dragPhaseApplied = dragPhaseTarget
      dragVelocity = 0
    } else if (gesture) {
      const previousPhase = dragPhaseApplied
      const desiredPhase = mix(
        dragPhaseApplied,
        dragPhaseTarget,
        1 - Math.exp(-dtMs / 130),
      )
      const maxStep = DRAG_MAX_SPEED * dt
      dragPhaseApplied =
        previousPhase + clamp(desiredPhase - previousPhase, -maxStep, maxStep)
      if (Math.abs(dragPhaseApplied - dragPhaseTarget) < 0.00005) {
        dragPhaseApplied = dragPhaseTarget
      }
      dragPhaseStep = dragPhaseApplied - previousPhase
      dragVelocity = dt > 0 ? dragPhaseStep / dt : dragVelocity
    } else {
      // Continue from the actual release position and velocity. Integrate the
      // decaying velocity instead of chasing an unapplied pointer target.
      const decay = Math.exp(-dtMs / DRAG_RELEASE_MS)
      dragPhaseStep = dragVelocity * (DRAG_RELEASE_MS / 1000) * (1 - decay)
      dragVelocity *= decay
      if (Math.abs(dragVelocity) < 0.00005) dragVelocity = 0
    }

    const activeTransition = transition
    let transitionProgress = 1
    if (activeTransition && !staticMotion) {
      activeTransition.elapsed += dtMs
      const duration = activeTransition.reverses ? 1160 : 780
      transitionProgress = clamp(activeTransition.elapsed / duration)
    }

    const nextVelocity = direction * (state.flowing ? SPEED : IDLE_SPEED)
    if (staticMotion) {
      flowVelocity = 0
      rampFrom = 0
      rampTarget = nextVelocity
      rampElapsed = 0
      rampDuration = ACCELERATION_MS
      dragRate = 1
    } else {
      if (nextVelocity !== rampTarget) {
        // New transitions start from the velocity already reached, never
        // restart the ring or change a particle's angular position.
        const reversing = rampTarget * nextVelocity < 0
        rampFrom = flowVelocity
        rampTarget = nextVelocity
        rampElapsed = 0
        rampDuration = reversing
          ? REVERSAL_MS
          : state.flowing
            ? ACCELERATION_MS
            : DECELERATION_MS
      }
      rampElapsed = Math.min(rampElapsed + dtMs, rampDuration)
      flowVelocity = mix(
        rampFrom,
        rampTarget,
        ease(rampElapsed / rampDuration),
      )
      const dragSlow = gesture ? 1 - dragProgress(gesture, layout) * 0.25 : 1
      dragRate = mix(dragRate, dragSlow, 1 - Math.exp(-dtMs / 150))
    }
    const targetFlow = flowVelocity * dragRate
    const sizeScale = clamp(layout.width / 680, 0.75, 1.25)
    const [cool, warm] = palettes[state.dark ? 'dark' : 'light']
    let burstStillActive = false
    for (const dot of dots) {
      dot.flow = targetFlow
      dot.u += dot.flow * dt + dragPhaseStep
      dot.u -= Math.floor(dot.u * 0.5) * 2

      // Keep the projected figure-eight fixed; only its particles circulate.
      if (activeTransition && !staticMotion) {
        dot.warm = mix(dot.colorFrom, targetWarm, ease(transitionProgress))
      } else {
        dot.warm = targetWarm
      }

      sampleSurface(dot.u, dot.ribbon, dot.thickness, surface)
      if (burstActive && !staticMotion) {
        dot.vx += (-CLICK_SPRING * dot.ox - CLICK_DAMPING * dot.vx) * dt
        dot.vy += (-CLICK_SPRING * dot.oy - CLICK_DAMPING * dot.vy) * dt
        dot.vz += (-CLICK_SPRING * dot.oz - CLICK_DAMPING * dot.vz) * dt
        dot.ox += dot.vx * dt
        dot.oy += dot.vy * dt
        dot.oz += dot.vz * dt
        const offset = Math.hypot(dot.ox, dot.oy, dot.oz)
        if (offset > CLICK_MAX_OFFSET) {
          const shorten = CLICK_MAX_OFFSET / offset
          dot.ox *= shorten
          dot.oy *= shorten
          dot.oz *= shorten
          dot.vx *= 0.5
          dot.vy *= 0.5
          dot.vz *= 0.5
        }
        if (
          Math.abs(dot.ox) + Math.abs(dot.oy) + Math.abs(dot.oz) > 0.0003 ||
          Math.abs(dot.vx) + Math.abs(dot.vy) + Math.abs(dot.vz) > 0.001
        ) {
          burstStillActive = true
        } else {
          dot.ox = dot.oy = dot.oz = 0
          dot.vx = dot.vy = dot.vz = 0
        }
      } else if (staticMotion && burstActive) {
        dot.ox = dot.oy = dot.oz = 0
        dot.vx = dot.vy = dot.vz = 0
      }
      const worldX = surface.x + dot.ox
      const worldY = surface.y + dot.oy
      const worldZ = surface.z + dot.oz
      const dx = worldX - view.camX
      const dy = worldY - view.camY
      const dz = worldZ - view.camZ
      const zc = dx * view.fx + dy * view.fy + dz * view.fz
      const xc = dx * view.rx + dy * view.ry + dz * view.rz
      const yc = dx * view.ux + dy * view.uy + dz * view.uz
      dot.x = layout.x + (xc / zc - view.centerNX) * view.focal
      dot.y = layout.y - (yc / zc - view.centerNY) * view.focal
      dot.z = zc

      const distance = Math.hypot(dx, dy, dz)
      const viewScale = distance > 0 ? 1 / distance : 0
      const vx = -dx * viewScale
      const vy = -dy * viewScale
      const vz = -dz * viewScale
      let nx = surface.nx
      let ny = surface.ny
      let nz = surface.nz
      if (nx * vx + ny * vy + nz * vz < 0) {
        nx = -nx
        ny = -ny
        nz = -nz
      }
      const lambert = Math.max(0, nx * LX + ny * LY + nz * LZ)
      const sky = 0.5 + 0.5 * ny
      const shade = 0.7 + 0.08 * sky + 0.36 * lambert
      let hx = LX + vx
      let hy = LY + vy
      let hz = LZ + vz
      const halfLength = 1 / Math.max(0.0001, Math.hypot(hx, hy, hz))
      hx *= halfLength
      hy *= halfLength
      hz *= halfLength
      const specular =
        lambert > 0
          ? Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 26) * 0.24
          : 0

      const depthFactor = clamp((zc - (CAMERA_DISTANCE - 1.3)) / 2.6)

      const hueValue =
        clamp(0.58 * dot.hue + 0.42 * (0.5 + 0.5 * surface.x)) * 2
      const band = Math.min(1, Math.floor(hueValue))
      const hueMix = hueValue - band
      let red = mix(
        mix(cool[band][0], cool[band + 1][0], hueMix),
        mix(warm[band][0], warm[band + 1][0], hueMix),
        dot.warm,
      )
      let green = mix(
        mix(cool[band][1], cool[band + 1][1], hueMix),
        mix(warm[band][1], warm[band + 1][1], hueMix),
        dot.warm,
      )
      let blue = mix(
        mix(cool[band][2], cool[band + 1][2], hueMix),
        mix(warm[band][2], warm[band + 1][2], hueMix),
        dot.warm,
      )
      const brightness = mix(1.1, 0.82, depthFactor)
      const saturation = mix(1.1, 0.9, depthFactor)
      const luminance = red * 0.299 + green * 0.587 + blue * 0.114
      red = luminance + (red - luminance) * saturation
      green = luminance + (green - luminance) * saturation
      blue = luminance + (blue - luminance) * saturation
      const light = shade * brightness
      dot.red = clamp(red * light + specular)
      dot.green = clamp(green * light + specular)
      dot.blue = clamp(blue * light + specular)
      dot.opacity = clamp(
        mix(0.95, 0.56, depthFactor) + dot.hue * 0.05 + lambert * 0.04,
      )
      dot.diameter = dot.size * sizeScale * (CAMERA_DISTANCE / zc) * 1.05
      dot.softness = clamp(Math.abs(zc - CAMERA_DISTANCE) / 1.35) * 0.35
    }

    if (
      transition &&
      (staticMotion || transition.elapsed >= (transition.reverses ? 1160 : 780))
    ) {
      transition = null
    }
    burstActive = burstStillActive
    dots.sort((a, b) => b.z - a.z)
    renderer.draw(dots, width, height, ratio)
    hasDrawn = true
    if (!staticMotion) {
      frame = requestAnimationFrame(tick)
    }
  }

  function clearGesture() {
    const id = gesture?.id
    gesture = null
    armed = false
    delete host.dataset.ringDrag
    if (id !== undefined && host.hasPointerCapture(id)) {
      host.releasePointerCapture(id)
    }
  }

  function cancelGesture() {
    if (gesture) dragPhaseTarget = dragPhaseApplied
    clearGesture()
  }

  function suspend() {
    cancelAnimationFrame(frame)
    frame = 0
    cancelGesture()
    dragPhaseTarget = 0
    dragPhaseApplied = 0
    dragVelocity = 0
    delete host.dataset.ringHover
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
      gesture ||
      !hasDrawn ||
      isControl(event)
    ) {
      return
    }
    const { x, y } = point(event)
    if (!hitRing(x, y)) return
    try {
      host.setPointerCapture(event.pointerId)
    } catch {
      return
    }
    event.preventDefault()
    // Hit testing is ring-local, but gesture direction must be screen-relative.
    gesture = beginDrag(
      event.pointerId,
      event.clientX,
      event.clientY,
      event.timeStamp,
      state.mode,
    )
    armed = false
    dragPhaseTarget = 0
    dragPhaseApplied = 0
    delete host.dataset.ringHover
    host.dataset.ringDrag = 'active'
    wake()
  }

  function move(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !available()) return
    const position = point(event)
    if (gesture?.id === event.pointerId) {
      if ((event.buttons & 1) === 0) {
        cancelGesture()
        wake()
        return
      }
      moveDrag(gesture, event.clientX, event.clientY, event.timeStamp)
      dragPhaseTarget = dragPhaseOffset(gesture, layout)
      const target = dragTargetMode(gesture, layout)
      armed = target !== null && target !== state.mode
      host.dataset.ringDrag = armed ? 'armed' : 'active'
      wake()
      return
    }
    const overRing = !isControl(event) && hitRing(position.x, position.y)
    if (overRing) host.dataset.ringHover = 'true'
    else delete host.dataset.ringHover
  }

  function release(event: PointerEvent) {
    const current = gesture
    if (current?.id !== event.pointerId) return
    const { x, y } = point(event)
    if (event.type === 'pointerup') {
      moveDrag(current, event.clientX, event.clientY, event.timeStamp)
    }
    const canCommit =
      event.type === 'pointerup' && !state.pending && available()
    const target = canCommit ? dragTargetMode(current, layout) : null
    const click = canCommit && isClick(current)
    // Abandon any unrendered drag displacement; coast from the actual phase.
    dragPhaseTarget = dragPhaseApplied
    if (click) dragVelocity = 0
    clearGesture()
    wake()
    if (target !== null && target !== state.mode) onSelectMode(target)
    else if (click) {
      clickBurst(x, y)
      onToggle()
    }
  }

  function leave() {
    delete host.dataset.ringHover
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
        cancelGesture()
      }
      if (switched) {
        for (const dot of dots) dot.colorFrom = dot.warm
        targetWarm = next.mode === 'tun' ? 1 : 0
        transition = {
          elapsed: 0,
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
