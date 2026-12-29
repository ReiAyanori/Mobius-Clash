const GRID = 16
const CELLS = GRID * GRID * GRID
const TAU = Math.PI * 2

const field = new Float32Array(CELLS * 3)
const scratch = { x: 0, y: 0, z: 0 }

function buildField() {
  let seed = 0x9e3779b9
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  const waves = Array.from({ length: 6 }, () => {
    const vector = { x: 0, y: 0, z: 0 }
    while (vector.x === 0 && vector.y === 0 && vector.z === 0) {
      vector.x = Math.round((random() * 2 - 1) * 3)
      vector.y = Math.round((random() * 2 - 1) * 3)
      vector.z = Math.round((random() * 2 - 1) * 3)
    }
    const magnitude = Math.hypot(vector.x, vector.y, vector.z)
    return {
      x: vector.x,
      y: vector.y,
      z: vector.z,
      amplitude: (0.6 + random() * 0.6) / magnitude ** 0.65,
      phase: random() * TAU,
    }
  })

  const potential = [
    new Float32Array(CELLS),
    new Float32Array(CELLS),
    new Float32Array(CELLS),
  ]

  for (let ix = 0; ix < GRID; ix++) {
    for (let iy = 0; iy < GRID; iy++) {
      for (let iz = 0; iz < GRID; iz++) {
        const index = (ix * GRID + iy) * GRID + iz
        for (let component = 0; component < 3; component++) {
          let value = 0
          for (let w = 0; w < waves.length; w++) {
            const wave = waves[w]
            const phase =
              TAU * ((wave.x * ix + wave.y * iy + wave.z * iz) / GRID) +
              wave.phase +
              component * 1.9
            value += wave.amplitude * Math.sin(phase)
          }
          potential[component][index] = value
        }
      }
    }
  }

  const wrap = (value: number) => (value + GRID) % GRID
  let peak = 0
  for (let ix = 0; ix < GRID; ix++) {
    const xp = wrap(ix + 1)
    const xm = wrap(ix - 1)
    for (let iy = 0; iy < GRID; iy++) {
      const yp = wrap(iy + 1)
      const ym = wrap(iy - 1)
      for (let iz = 0; iz < GRID; iz++) {
        const zp = wrap(iz + 1)
        const zm = wrap(iz - 1)
        const index = (ix * GRID + iy) * GRID + iz
        const d0y =
          (potential[0][(ix * GRID + yp) * GRID + iz] -
            potential[0][(ix * GRID + ym) * GRID + iz]) *
          0.5
        const d0z =
          (potential[0][(ix * GRID + iy) * GRID + zp] -
            potential[0][(ix * GRID + iy) * GRID + zm]) *
          0.5
        const d1x =
          (potential[1][(xp * GRID + iy) * GRID + iz] -
            potential[1][(xm * GRID + iy) * GRID + iz]) *
          0.5
        const d1z =
          (potential[1][(ix * GRID + iy) * GRID + zp] -
            potential[1][(ix * GRID + iy) * GRID + zm]) *
          0.5
        const d2x =
          (potential[2][(xp * GRID + iy) * GRID + iz] -
            potential[2][(xm * GRID + iy) * GRID + iz]) *
          0.5
        const d2y =
          (potential[2][(ix * GRID + yp) * GRID + iz] -
            potential[2][(ix * GRID + ym) * GRID + iz]) *
          0.5

        const cx = d2y - d1z
        const cy = d0z - d2x
        const cz = d1x - d0y
        const offset = index * 3
        field[offset] = cx
        field[offset + 1] = cy
        field[offset + 2] = cz
        peak = Math.max(peak, Math.abs(cx), Math.abs(cy), Math.abs(cz))
      }
    }
  }

  const scale = peak > 0 ? 1 / peak : 1
  for (let index = 0; index < field.length; index++) field[index] *= scale
}

buildField()

function sampleLayer(
  x: number,
  y: number,
  z: number,
  time: number,
  frequency: number,
  driftX: number,
  driftY: number,
  driftZ: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  out: { x: number; y: number; z: number },
) {
  const gx = x * frequency + time * driftX + offsetX
  const gy = y * frequency + time * driftY + offsetY
  const gz = z * frequency + time * driftZ + offsetZ

  const baseX = Math.floor(gx)
  const baseY = Math.floor(gy)
  const baseZ = Math.floor(gz)
  const fx = gx - baseX
  const fy = gy - baseY
  const fz = gz - baseZ

  const x0 = ((baseX % GRID) + GRID) % GRID
  const y0 = ((baseY % GRID) + GRID) % GRID
  const z0 = ((baseZ % GRID) + GRID) % GRID
  const x1 = x0 + 1 === GRID ? 0 : x0 + 1
  const y1 = y0 + 1 === GRID ? 0 : y0 + 1
  const z1 = z0 + 1 === GRID ? 0 : z0 + 1

  const i000 = ((x0 * GRID + y0) * GRID + z0) * 3
  const i001 = ((x0 * GRID + y0) * GRID + z1) * 3
  const i010 = ((x0 * GRID + y1) * GRID + z0) * 3
  const i011 = ((x0 * GRID + y1) * GRID + z1) * 3
  const i100 = ((x1 * GRID + y0) * GRID + z0) * 3
  const i101 = ((x1 * GRID + y0) * GRID + z1) * 3
  const i110 = ((x1 * GRID + y1) * GRID + z0) * 3
  const i111 = ((x1 * GRID + y1) * GRID + z1) * 3

  const ix = 1 - fx
  const iy = 1 - fy
  const iz = 1 - fz

  for (let component = 0; component < 3; component++) {
    const c00 = field[i000 + component] * iz + field[i001 + component] * fz
    const c01 = field[i010 + component] * iz + field[i011 + component] * fz
    const c10 = field[i100 + component] * iz + field[i101 + component] * fz
    const c11 = field[i110 + component] * iz + field[i111 + component] * fz
    const c0 = c00 * iy + c01 * fy
    const c1 = c10 * iy + c11 * fy
    const value = c0 * ix + c1 * fx
    if (component === 0) out.x = value
    else if (component === 1) out.y = value
    else out.z = value
  }
}

export function sampleCurlFlow(
  x: number,
  y: number,
  z: number,
  time: number,
  out: { x: number; y: number; z: number },
) {
  sampleLayer(x, y, z, time, 0.9, 0.11, 0.07, -0.05, 0.37, -0.21, 0.64, out)
  sampleLayer(
    x,
    y,
    z,
    time,
    2.15,
    -0.16,
    0.09,
    0.12,
    -0.61,
    0.48,
    -0.33,
    scratch,
  )
  out.x = out.x * 0.72 + scratch.x * 0.28
  out.y = out.y * 0.72 + scratch.y * 0.28
  out.z = out.z * 0.72 + scratch.z * 0.28
}
