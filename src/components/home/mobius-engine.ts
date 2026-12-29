import { sampleCurlFlow } from './mobius-flow'
import {
  beginDrag,
  clamp,
  dragDelta,
  dragProgress,
  ease,
  isClick,
  mix,
  modeDirection,
  moveDrag,
  shouldSwitchMode,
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
const TAU = 2 * Math.PI
const PARALLAX_YAW = 0.16
const PARALLAX_PITCH = 0.11
const SPRING = 42
const DAMPING = 10
const MAX_OFFSET = 0.22
const CURL_STRENGTH = 3.6
const VORTEX_STRENGTH = 2.4
const MOUSE_RADIUS = 0.55
const MOUSE_REPEL = 12
const MOUSE_SWIRL = 6
const VORTEX_SAMPLES = 256

const LIGHT_X = -0.45
const LIGHT_Y = 0.8
const LIGHT_Z = 0.55
const LIGHT_LENGTH = Math.hypot(LIGHT_X, LIGHT_Y, LIGHT_Z)
const LX = LIGHT_X / LIGHT_LENGTH
const LY = LIGHT_Y / LIGHT_LENGTH
const LZ = LIGHT_Z / LIGHT_LENGTH

const vortexField = new Float32Array(VORTEX_SAMPLES)
{
  const zones = [
    { at: 0.12, strength: 1, width: 0.055 },
    { at: 0.37, strength: -0.8, width: 0.05 },
    { at: 0.63, strength: 0.9, width: 0.06 },
    { at: 0.88, strength: -1.1, width: 0.05 },
  ]
  for (let index = 0; index < VORTEX_SAMPLES; index++) {
    const fraction = index / VORTEX_SAMPLES
    let value = 0
    for (const zone of zones) {
      let distance = Math.abs(fraction - zone.at)
      distance = Math.min(distance, 1 - distance)
      value +=
        zone.strength *
        Math.exp(-(distance * distance) / (2 * zone.width * zone.width))
    }
    vortexField[index] = value
  }
}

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
  const flow = { x: 0, y: 0, z: 0 }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let state = initial
  let focus = document.hasFocus() && !document.hidden
  let width = 0
  let height = 0
  let ratio = 1
  let frame = 0
  let previousTime = 0
  let clock = 0
  let cameraYaw = BASE_YAW
  let cameraPitch = BASE_PITCH
  let pointer: { x: number; y: number } | null = null
  const mouseWorld = { x: 0, y: 0, z: 0 }
  let mouseStrength = 0
  let gesture: RingDrag | null = null
  let armed = false
  let dragTarget = 0
  let dragX = 0
  let flowActivity = initial.flowing ? 1 : 0
  let targetWarm = initial.mode === 'tun' ? 1 : 0
  let transition: {
    elapsed: number
    origin: number
    reverses: boolean
  } | null = null
  let renderer: ParticleRenderer | undefined
  let hasDrawn = false

  for (const dot of dots) {
    dot.warm = targetWarm
    if (initial.flowing) {
      dot.flow = modeDirection(initial.mode) * SPEED * dot.speed
    }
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

  function updateMouseWorld() {
    if (!pointer) return
    const nx = (pointer.x - layout.x) / view.focal + view.centerNX
    const ny = -(pointer.y - layout.y) / view.focal + view.centerNY
    let dx = view.rx * nx + view.ux * ny + view.fx
    let dy = view.ry * nx + view.uy * ny + view.fy
    let dz = view.rz * nx + view.uz * ny + view.fz
    const length = Math.hypot(dx, dy, dz)
    if (length < 0.0001) return
    const inverse = 1 / length
    dx *= inverse
    dy *= inverse
    dz *= inverse
    const along = dx * view.fx + dy * view.fy + dz * view.fz
    if (Math.abs(along) < 0.0001) return
    const distance = CAMERA_DISTANCE / along
    mouseWorld.x = view.camX + dx * distance
    mouseWorld.y = view.camY + dy * distance
    mouseWorld.z = view.camZ + dz * distance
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
      const sx = layout.x + (xc / zc - view.centerNX) * view.focal + dragX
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
    const worldWidth = BAND_HALF + DEPTH_HALF * 0.8
    const tolerance = (worldWidth * view.focal) / nearestDepth + 5
    return minimum <= tolerance
  }

  function tick(time: number) {
    frame = 0
    if (!available() || !renderer || width < 1) return
    const dtMs = previousTime ? Math.min(time - previousTime, 40) : 16.7
    previousTime = time
    const dt = dtMs / 1000
    clock += dt
    const staticMotion = reducedMotion.matches
    const direction = modeDirection(state.mode)
    let activeMotion = false

    const pointerX = pointer
      ? clamp((pointer.x - layout.x) / (width * 0.5), -1, 1)
      : 0
    const pointerY = pointer
      ? clamp((pointer.y - layout.y) / (height * 0.5), -1, 1)
      : 0
    const targetYaw = BASE_YAW + pointerX * PARALLAX_YAW
    const targetPitch = BASE_PITCH - pointerY * PARALLAX_PITCH
    if (staticMotion) {
      cameraYaw = BASE_YAW
      cameraPitch = BASE_PITCH
    } else {
      const cameraResponse = 1 - Math.exp(-dtMs / 240)
      cameraYaw = mix(cameraYaw, targetYaw, cameraResponse)
      cameraPitch = mix(cameraPitch, targetPitch, cameraResponse)
      if (Math.abs(cameraYaw - targetYaw) < 0.0004) cameraYaw = targetYaw
      else activeMotion = true
      if (Math.abs(cameraPitch - targetPitch) < 0.0004) {
        cameraPitch = targetPitch
      } else {
        activeMotion = true
      }
    }
    setBasis(view, cameraYaw, cameraPitch)

    const dragResponse = 1 - Math.exp(-dtMs / 65)
    dragX = mix(dragX, dragTarget, dragResponse)
    if (Math.abs(dragX - dragTarget) < 0.05) dragX = dragTarget
    else activeMotion = true

    const activityTarget = state.flowing ? 1 : 0
    if (staticMotion) {
      flowActivity = 0
    } else {
      flowActivity = mix(
        flowActivity,
        activityTarget,
        1 - Math.exp(-dtMs / 420),
      )
      if (Math.abs(flowActivity - activityTarget) < 0.001) {
        flowActivity = activityTarget
      } else {
        activeMotion = true
      }
    }

    const mouseTarget = pointer && !staticMotion ? 1 : 0
    mouseStrength = mix(mouseStrength, mouseTarget, 1 - Math.exp(-dtMs / 160))
    if (Math.abs(mouseStrength - mouseTarget) < 0.001) {
      mouseStrength = mouseTarget
    } else {
      activeMotion = true
    }
    if (mouseStrength > 0.001 && pointer) updateMouseWorld()

    const activeTransition = transition
    let transitionEnergy = 0
    if (activeTransition && !staticMotion) {
      activeTransition.elapsed += dtMs
      const duration = activeTransition.reverses ? 1160 : 590
      transitionEnergy = Math.sin(
        Math.PI * clamp(activeTransition.elapsed / duration),
      )
    }

    const dragSlow = gesture ? 1 - dragProgress(gesture, layout) * 0.82 : 1
    const sizeScale = clamp(layout.width / 680, 0.75, 1.25)
    const [cool, warm] = palettes[state.dark ? 'dark' : 'light']
    const curlStrength =
      CURL_STRENGTH * flowActivity * (1 + 0.55 * transitionEnergy)
    const vortexBoost = 1 + 1.8 * transitionEnergy
    const mouseActive = mouseStrength > 0.001
    const forceActive = !staticMotion

    for (const dot of dots) {
      const speedWave =
        1 +
        0.26 * Math.sin(TAU * (dot.u * 2.1 - clock * 0.045)) +
        0.14 * Math.sin(TAU * (dot.u * 3.3 + clock * 0.032) + 1.3)
      const targetFlow =
        state.flowing && !staticMotion
          ? direction * SPEED * dot.speed * speedWave * dragSlow
          : 0
      const flowResponse = 1 - Math.exp(-dtMs / (dot.inertia * 1000))
      dot.flow = mix(dot.flow, targetFlow, flowResponse)
      if (Math.abs(dot.flow - targetFlow) < 0.00002) {
        dot.flow = targetFlow
      } else {
        activeMotion = true
      }
      dot.u += dot.flow * dt
      dot.u -= Math.floor(dot.u * 0.5) * 2

      const vScale =
        0.84 + 0.2 * Math.sin(TAU * (dot.u * 1.45 + clock * 0.035) + 0.6)
      const wScale =
        0.86 + 0.18 * Math.sin(TAU * (dot.u * 1.15 - clock * 0.028) + 2.1)
      sampleSurface(dot.u, dot.ribbon * vScale, dot.thickness * wScale, surface)
      const waveN =
        flowActivity *
        (0.022 *
          Math.sin(TAU * (dot.u * 1.7 - clock * 0.05) + dot.phase * 0.4) +
          0.012 * Math.sin(TAU * (dot.u * 2.9 + clock * 0.037) + 1.1))
      const breath = 1 + flowActivity * 0.012 * Math.sin(clock * 0.42)
      const anchorX = (surface.x + surface.nx * waveN) * breath
      const anchorY = (surface.y + surface.ny * waveN) * breath
      const anchorZ = (surface.z + surface.nz * waveN) * breath
      const positionX = anchorX + dot.ox
      const positionY = anchorY + dot.oy
      const positionZ = anchorZ + dot.oz

      let forceX = 0
      let forceY = 0
      let forceZ = 0
      if (forceActive) {
        if (flowActivity > 0.001) {
          sampleCurlFlow(positionX, positionY, positionZ, clock, flow)
          forceX += flow.x * curlStrength
          forceY += flow.y * curlStrength
          forceZ += flow.z * curlStrength

          const vortexIndex = (wrap(dot.u) * VORTEX_SAMPLES) | 0
          const vortexAmp = vortexField[vortexIndex % VORTEX_SAMPLES]
          if (vortexAmp !== 0) {
            const angle = dot.phase + clock * 1.35 + dot.ribbon * 1.6
            const cos = Math.cos(angle)
            const sin = Math.sin(angle)
            const amplitude =
              VORTEX_STRENGTH * vortexAmp * flowActivity * vortexBoost
            forceX += (surface.wx * cos + surface.nx * sin) * amplitude
            forceY += (surface.wy * cos + surface.ny * sin) * amplitude
            forceZ += (surface.wz * cos + surface.nz * sin) * amplitude
          }

          const weave =
            1.1 *
            flowActivity *
            Math.sin(TAU * (dot.u * 1.9 + clock * 0.04) + dot.phase * 0.5)
          forceX += surface.wx * weave
          forceY += surface.wy * weave
          forceZ += surface.wz * weave
        }

        if (mouseActive) {
          const mx = positionX - mouseWorld.x
          const my = positionY - mouseWorld.y
          const mz = positionZ - mouseWorld.z
          const md = Math.hypot(mx, my, mz)
          if (md < MOUSE_RADIUS && md > 0.0001) {
            const falloff = ease(1 - md / MOUSE_RADIUS) * mouseStrength
            const inverse = 1 / md
            const nxm = mx * inverse
            const nym = my * inverse
            const nzm = mz * inverse
            const repel = MOUSE_REPEL * falloff
            const swirl = MOUSE_SWIRL * falloff
            forceX += nxm * repel + (view.fy * nzm - view.fz * nym) * swirl
            forceY += nym * repel + (view.fz * nxm - view.fx * nzm) * swirl
            forceZ += nzm * repel + (view.fx * nym - view.fy * nxm) * swirl
          }
        }
      }

      const ax = -SPRING * dot.ox - DAMPING * dot.vx + forceX
      const ay = -SPRING * dot.oy - DAMPING * dot.vy + forceY
      const az = -SPRING * dot.oz - DAMPING * dot.vz + forceZ
      dot.vx += ax * dt
      dot.vy += ay * dt
      dot.vz += az * dt
      dot.ox += dot.vx * dt
      dot.oy += dot.vy * dt
      dot.oz += dot.vz * dt

      const offsetLength = Math.hypot(dot.ox, dot.oy, dot.oz)
      if (offsetLength > MAX_OFFSET) {
        const scale = MAX_OFFSET / offsetLength
        dot.ox *= scale
        dot.oy *= scale
        dot.oz *= scale
        dot.vx *= 0.6
        dot.vy *= 0.6
        dot.vz *= 0.6
      }
      if (
        Math.abs(dot.vx) + Math.abs(dot.vy) + Math.abs(dot.vz) > 0.0004 ||
        Math.abs(dot.ox) + Math.abs(dot.oy) + Math.abs(dot.oz) > 0.0002
      ) {
        activeMotion = true
      } else {
        dot.ox = 0
        dot.oy = 0
        dot.oz = 0
        dot.vx = 0
        dot.vy = 0
        dot.vz = 0
      }

      const worldX = anchorX + dot.ox
      const worldY = anchorY + dot.oy
      const worldZ = anchorZ + dot.oz
      const dx = worldX - view.camX
      const dy = worldY - view.camY
      const dz = worldZ - view.camZ
      const zc = dx * view.fx + dy * view.fy + dz * view.fz
      const xc = dx * view.rx + dy * view.ry + dz * view.rz
      const yc = dx * view.ux + dy * view.uy + dz * view.uz
      dot.x = layout.x + (xc / zc - view.centerNX) * view.focal + dragX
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

      if (activeTransition && !staticMotion) {
        const wave = wrap((dot.u - activeTransition.origin) * direction)
        const begins = activeTransition.reverses ? 570 : 0
        const progress = ease(
          (activeTransition.elapsed - begins - wave * 340) / 250,
        )
        dot.warm = mix(dot.colorFrom, targetWarm, progress)
      } else {
        dot.warm = targetWarm
      }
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
      (staticMotion || transition.elapsed >= (transition.reverses ? 1160 : 590))
    ) {
      transition = null
    }
    dots.sort((a, b) => b.z - a.z)
    renderer.draw(dots, width, height, ratio)
    hasDrawn = true
    if (
      !staticMotion &&
      (state.flowing ||
        transition ||
        activeMotion ||
        gesture ||
        Math.abs(dragX - dragTarget) > 0.05 ||
        flowActivity > 0.001 ||
        mouseStrength > 0.001)
    ) {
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
    dragTarget = 0
    armed = false
    clearGesture()
  }

  function suspend() {
    cancelAnimationFrame(frame)
    frame = 0
    pointer = null
    dragTarget = 0
    dragX = 0
    mouseStrength = 0
    cancelGesture()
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
    gesture = beginDrag(event.pointerId, x, y, event.timeStamp, state.mode)
    armed = false
    dragTarget = 0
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
        pointer = position
        wake()
        return
      }
      moveDrag(gesture, position.x, position.y, event.timeStamp)
      const delta = dragDelta(gesture)
      const limit = layout.width * 0.11
      const offset = clamp(delta, -limit, limit)
      armed = shouldSwitchMode(gesture, layout)
      dragTarget = armed ? offset * 1.12 : offset
      host.dataset.ringDrag = armed ? 'armed' : 'active'
      wake()
      return
    }
    pointer = position
    const overRing = !isControl(event) && hitRing(position.x, position.y)
    if (overRing) host.dataset.ringHover = 'true'
    else delete host.dataset.ringHover
    wake()
  }

  function release(event: PointerEvent) {
    const current = gesture
    if (current?.id !== event.pointerId) return
    const { x, y } = point(event)
    if (event.type === 'pointerup') {
      moveDrag(current, x, y, event.timeStamp)
    }
    const canCommit =
      event.type === 'pointerup' && !state.pending && available()
    const switchMode = canCommit && shouldSwitchMode(current, layout)
    const click = canCommit && isClick(current)
    dragTarget = 0
    armed = false
    clearGesture()
    pointer =
      event.type === 'pointerup' &&
      x >= 0 &&
      x <= width &&
      y >= 0 &&
      y <= height
        ? { x, y }
        : null
    wake()
    if (switchMode) onReverse()
    else if (click) onToggle()
  }

  function leave() {
    pointer = null
    delete host.dataset.ringHover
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
        cancelGesture()
      }
      if (switched) {
        for (const dot of dots) dot.colorFrom = dot.warm
        targetWarm = next.mode === 'tun' ? 1 : 0
        transition = {
          elapsed: 0,
          origin: 0,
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
