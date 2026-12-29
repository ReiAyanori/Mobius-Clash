export interface Dot {
  base: number
  ribbon: number
  thickness: number
  size: number
  hue: number
  shape: number
  x: number
  y: number
  z: number
  diameter: number
  red: number
  green: number
  blue: number
  opacity: number
  warm: number
  colorFrom: number
  offsetX: number
  offsetY: number
}

export interface ParticleRenderer {
  draw: (dots: Dot[], width: number, height: number, ratio: number) => void
  dispose: () => void
}

const vertexSource = `
attribute vec2 position;
attribute vec2 sizeShape;
attribute vec4 shade;
uniform vec3 viewport;
varying vec4 color;
varying float shape;
void main() {
  gl_Position = vec4(position / viewport.xy * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  gl_PointSize = sizeShape.x * viewport.z;
  shape = sizeShape.y;
  color = shade;
}
`

const fragmentSource = `
precision mediump float;
varying float shape;
varying vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  p = mat2(cos(shape), -sin(shape), sin(shape), cos(shape)) * p;
  float roundness = mix(length(p), abs(p.x) * .72 + abs(p.y), .34);
  float alpha = 1. - smoothstep(.72, 1., roundness);
  gl_FragColor = vec4(color.rgb, color.a * alpha);
}
`

export function webGLRenderer(canvas: HTMLCanvasElement, count: number) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  })
  if (!gl) return
  const program = gl.createProgram()
  const vertex = gl.createShader(gl.VERTEX_SHADER)
  const fragment = gl.createShader(gl.FRAGMENT_SHADER)
  const buffer = gl.createBuffer()
  if (!program || !vertex || !fragment || !buffer) {
    gl.deleteProgram(program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    gl.deleteBuffer(buffer)
    return
  }
  gl.shaderSource(vertex, vertexSource)
  gl.compileShader(vertex)
  gl.shaderSource(fragment, fragmentSource)
  gl.compileShader(fragment)
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    gl.deleteBuffer(buffer)
    return
  }

  const floats = new Float32Array(count * 8)
  const viewport = gl.getUniformLocation(program, 'viewport')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, floats.byteLength, gl.DYNAMIC_DRAW)
  const attributes = [
    ['position', 2, 0],
    ['sizeShape', 2, 2],
    ['shade', 4, 4],
  ] as const
  for (const [name, length, offset] of attributes) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, 32, offset * 4)
  }
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  )

  return {
    draw(dots, width, height, ratio) {
      let index = 0
      for (const dot of dots) {
        floats[index++] = dot.x
        floats[index++] = dot.y
        floats[index++] = dot.diameter
        floats[index++] = dot.shape
        floats[index++] = dot.red
        floats[index++] = dot.green
        floats[index++] = dot.blue
        floats[index++] = dot.opacity
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform3f(viewport, width, height, ratio)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, floats)
      gl.drawArrays(gl.POINTS, 0, dots.length)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  } satisfies ParticleRenderer
}

export function canvasRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  return {
    draw(dots, width, height, ratio) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      for (const dot of dots) {
        context.fillStyle = `rgba(${Math.round(dot.red * 255)},${Math.round(dot.green * 255)},${Math.round(dot.blue * 255)},${dot.opacity})`
        context.beginPath()
        context.ellipse(
          dot.x,
          dot.y,
          dot.diameter * 0.5,
          dot.diameter * 0.43,
          dot.shape,
          0,
          2 * Math.PI,
        )
        context.fill()
      }
    },
    dispose() {
      context.clearRect(0, 0, canvas.width, canvas.height)
    },
  } satisfies ParticleRenderer
}
