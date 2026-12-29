const TAU = Math.PI * 2
const SAMPLES = 384

export const CAMERA_DISTANCE = 4
export const BASE_YAW = -0.16
export const BASE_PITCH = 0.12

const LOOP_WIDTH = 0.16
const LOOP_HEIGHT = 0.052
const LOOP_DEPTH = 1.12
const TWIST_OFFSET = Math.PI / 2

export const BAND_HALF = 0.105
export const DEPTH_HALF = 0.06

export interface SurfaceSample {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  wx: number
  wy: number
  wz: number
  tx: number
  ty: number
  tz: number
}

const cosYaw = Math.cos(BASE_YAW)
const sinYaw = Math.sin(BASE_YAW)
const cosPitch = Math.cos(BASE_PITCH)
const sinPitch = Math.sin(BASE_PITCH)
const forwardX = -sinYaw * cosPitch
const forwardY = -sinPitch
const forwardZ = -cosYaw * cosPitch
const rightX = cosYaw
const rightY = 0
const rightZ = -sinYaw
const upX = -sinYaw * sinPitch
const upY = cosPitch
const upZ = -cosYaw * sinPitch

const centerX = new Float32Array(SAMPLES)
const centerY = new Float32Array(SAMPLES)
const centerZ = new Float32Array(SAMPLES)
const tangentX = new Float32Array(SAMPLES)
const tangentY = new Float32Array(SAMPLES)
const tangentZ = new Float32Array(SAMPLES)
const normalX = new Float32Array(SAMPLES)
const normalY = new Float32Array(SAMPLES)
const normalZ = new Float32Array(SAMPLES)
const binormalX = new Float32Array(SAMPLES)
const binormalY = new Float32Array(SAMPLES)
const binormalZ = new Float32Array(SAMPLES)

for (let index = 0; index < SAMPLES; index++) {
  const angle = (index / SAMPLES) * TAU
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  const sin2 = Math.sin(2 * angle)
  const cos2 = Math.cos(2 * angle)

  const depth = CAMERA_DISTANCE - LOOP_DEPTH * cos
  const depthDerivative = LOOP_DEPTH * sin
  const screenX = LOOP_WIDTH * sin
  const screenXDerivative = LOOP_WIDTH * cos
  const screenY = LOOP_HEIGHT * sin2
  const screenYDerivative = 2 * LOOP_HEIGHT * cos2

  const localX = screenX * depth
  const localY = screenY * depth
  const localXDerivative = screenXDerivative * depth + screenX * depthDerivative
  const localYDerivative = screenYDerivative * depth + screenY * depthDerivative
  const localZ = depth - CAMERA_DISTANCE

  centerX[index] = rightX * localX + upX * localY + forwardX * localZ
  centerY[index] = rightY * localX + upY * localY + forwardY * localZ
  centerZ[index] = rightZ * localX + upZ * localY + forwardZ * localZ

  let tx =
    rightX * localXDerivative +
    upX * localYDerivative +
    forwardX * depthDerivative
  let ty =
    rightY * localXDerivative +
    upY * localYDerivative +
    forwardY * depthDerivative
  let tz =
    rightZ * localXDerivative +
    upZ * localYDerivative +
    forwardZ * depthDerivative
  const tangentLength = 1 / Math.hypot(tx, ty, tz)
  tx *= tangentLength
  ty *= tangentLength
  tz *= tangentLength

  let bx = -ty * tx
  let by = 1 - ty * ty
  let bz = -ty * tz
  const binormalLength = 1 / Math.hypot(bx, by, bz)
  bx *= binormalLength
  by *= binormalLength
  bz *= binormalLength

  tangentX[index] = tx
  tangentY[index] = ty
  tangentZ[index] = tz
  binormalX[index] = bx
  binormalY[index] = by
  binormalZ[index] = bz
  normalX[index] = by * tz - bz * ty
  normalY[index] = bz * tx - bx * tz
  normalZ[index] = bx * ty - by * tx
}

export function sampleSurface(
  position: number,
  ribbon: number,
  thickness: number,
  out: SurfaceSample,
) {
  const fraction = position - Math.floor(position)
  const scaled = fraction * SAMPLES
  const first = scaled | 0
  const second = first + 1 === SAMPLES ? 0 : first + 1
  const amount = scaled - first

  const cx = centerX[first] + (centerX[second] - centerX[first]) * amount
  const cy = centerY[first] + (centerY[second] - centerY[first]) * amount
  const cz = centerZ[first] + (centerZ[second] - centerZ[first]) * amount

  let tx = tangentX[first] + (tangentX[second] - tangentX[first]) * amount
  let ty = tangentY[first] + (tangentY[second] - tangentY[first]) * amount
  let tz = tangentZ[first] + (tangentZ[second] - tangentZ[first]) * amount
  const tangentScale = 1 / Math.hypot(tx, ty, tz)
  tx *= tangentScale
  ty *= tangentScale
  tz *= tangentScale

  const ax = normalX[first] + (normalX[second] - normalX[first]) * amount
  const ay = normalY[first] + (normalY[second] - normalY[first]) * amount
  const az = normalZ[first] + (normalZ[second] - normalZ[first]) * amount
  const bx = binormalX[first] + (binormalX[second] - binormalX[first]) * amount
  const by = binormalY[first] + (binormalY[second] - binormalY[first]) * amount
  const bz = binormalZ[first] + (binormalZ[second] - binormalZ[first]) * amount

  const twist = position * Math.PI + TWIST_OFFSET
  const cos = Math.cos(twist)
  const sin = Math.sin(twist)
  let wx = cos * ax + sin * bx
  let wy = cos * ay + sin * by
  let wz = cos * az + sin * bz
  const widthScale = 1 / Math.hypot(wx, wy, wz)
  wx *= widthScale
  wy *= widthScale
  wz *= widthScale

  let nx = ty * wz - tz * wy
  let ny = tz * wx - tx * wz
  let nz = tx * wy - ty * wx
  const normalScale = 1 / Math.hypot(nx, ny, nz)
  nx *= normalScale
  ny *= normalScale
  nz *= normalScale

  const across = ribbon * BAND_HALF
  const depth = thickness * DEPTH_HALF
  out.x = cx + across * wx + depth * nx
  out.y = cy + across * wy + depth * ny
  out.z = cz + across * wz + depth * nz
  out.nx = nx
  out.ny = ny
  out.nz = nz
  out.wx = wx
  out.wy = wy
  out.wz = wz
  out.tx = tx
  out.ty = ty
  out.tz = tz
}
