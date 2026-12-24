import { BAYER } from "./dither.ts";

export type Picture = {
  fragment: string;
  // Each one binds and fills the texture that the shader reads under its name.
  textures: Record<string, (gl: WebGL2RenderingContext) => void>;
  // The CSS background for a browser that cannot draw the rest.
  still: string;
};

export type Uniforms = Record<string, number[]>;

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

const SHARED = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 size;
uniform highp sampler3D randoms;
out vec4 color;

const float PI = 3.14159265;
const int BAYER[64] = int[64](${BAYER.join()});

float threshold(vec2 dotAt) {
  ivec2 at = ivec2(dotAt) & 7;
  return (float(BAYER[at.y * 8 + at.x]) + .5) / 64.;
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  return textureLod(randoms, (i + f * f * (3. - 2. * f) + .5) / 32., 0.).r;
}

float sq(float x) { return x * x; }
`;

// The GPU blends random bytes into noise in one read. Hashing them in the shader takes eight.
export function randoms(gl: WebGL2RenderingContext) {
  // Random but the same on every visit: the next number of a Lehmer generator.
  let seed = 1;
  const bytes = Uint8Array.from({ length: 32 ** 3 }, () => (seed = (seed * 48271) % 2147483647));
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 32, 32, 32, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
}

// Runs the fragment shader once per dot of the canvas. Returns the function that shows the picture
// with new uniforms, or nothing where there is no WebGL 2.
export function createPainter(canvas: HTMLCanvasElement, { fragment, textures, still }: Picture) {
  function showStill() {
    canvas.style.background = still;
  }
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false })!;
  if (!gl) return showStill();

  let program: WebGLProgram;
  let parallel: KHR_parallel_shader_compile | null;
  let linked: WebGLSync;
  let places: Map<string, WebGLUniformLocation | null> | undefined;
  let latest: Uniforms | undefined;

  function compile() {
    // Firefox would hold back every frame of the page until a canvas in sight has its picture.
    canvas.style.visibility = "hidden";
    // Safari compiles in the background only what comes after this. A lost GPU returns without it.
    parallel = gl.getExtension("KHR_parallel_shader_compile");
    program = gl.createProgram();
    const sources = [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, SHARED + fragment],
    ] as const;
    for (const [kind, source] of sources) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    linked = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    finish();
  }

  function finish() {
    if (gl.isContextLost()) return;
    // Any other question would block the page until the driver is done compiling, 0.3 s on a first visit.
    // Firefox has no such extension, but there a fence behind the link does not pass earlier either.
    const isCompiled = parallel
      ? gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
      : gl.getSyncParameter(linked, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!isCompiled) {
      requestAnimationFrame(finish);
      return;
    }
    canvas.style.visibility = "";
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const [, shader] = gl.getAttachedShaders(program)!;
      console.error(gl.getProgramInfoLog(program), gl.getShaderInfoLog(shader));
      return showStill();
    }
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    Object.entries(textures).forEach(([name, fill], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      fill(gl);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    });
    places = new Map();
    if (latest) draw(latest);
    // The rest of the page is there already, and a picture that pops in late looks broken.
    canvas.animate({ opacity: [0, 1] }, 300);
  }

  // Tells whether it drew: it cannot before the shader is compiled.
  function draw(uniforms: Uniforms) {
    latest = uniforms;
    if (!places) return false;
    // React runs effects twice in development, so there two programs share the canvas.
    gl.useProgram(program);
    for (const [name, values] of Object.entries({
      size: [canvas.width, canvas.height],
      ...uniforms,
    })) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      const place = places.get(name)!;
      if (values.length === 1) gl.uniform1fv(place, values);
      if (values.length === 2) gl.uniform2fv(place, values);
      if (values.length === 3) gl.uniform3fv(place, values);
      if (values.length >= 4) gl.uniform4fv(place, values);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  // Phones take the GPU away from tabs in the background, and Chrome shows such a canvas white.
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    places = undefined;
    canvas.style.visibility = "hidden";
  });
  canvas.addEventListener("webglcontextrestored", compile);

  compile();
  return draw;
}
