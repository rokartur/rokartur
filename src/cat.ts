// All shapes below are in units of 1/149 of the chart's width.
const WIDTH = 149;
const HEIGHT = 83;

// Traced from public/avatar.png of commit b967995, without the face, and levelled.
const OUTLINE =
  "M50.5 20.9C37.3 29.1 4.8 67.6 18 73.6C21.1 75 25.3 73.9 28.3 72.6C33.7 70.3 37.3 67.2 41.8 64.2C50 62.2 91.4 66.1 94.7 63.3C96.4 60.6 96 60.2 98 59.6C99.5 61.9 93.2 66.9 97.1 72.7C102.1 80.5 122.7 62.5 129.8 63.3C131.5 66.2 142 65 144.3 64.2C144.4 54.6 130 42.9 129.3 40.4C130.5 33.2 130.7 22.9 127.6 16.2C120.7 17.9 118.8 23.1 115.8 24.4C88.9 16.9 95.7 18.2 68.2 16.3C65 13.4 62.6 9.4 59.2 9C54.7 12.2 55.1 18.7 50.5 20.9Z";
export const EYES = [
  { x: 50.4, y: 47.2 },
  { x: 92.6, y: 50.2 },
];
const ROUNDING = 12;
const TEXELS_PER_UNIT = 2;

export const CAT_SHADER = `
uniform sampler2D catMap;

// Red: how much of the spot is cat. Green: how high its fur is there, and outside how far away it is.
vec2 catMapAt(vec2 at) { return textureLod(catMap, at / vec2(${WIDTH}, ${HEIGHT}), 0.).rg; }

vec3 furNormal(vec2 at) {
  vec2 e = vec2(1, 0);
  float across = catMapAt(at + e.xy).g - catMapAt(at - e.xy).g;
  float down = catMapAt(at + e.yx).g - catMapAt(at - e.yx).g;
  return normalize(vec3(-across, down, 2));
}

// Around the middle between the eyes.
bool isMouth(vec2 p, float thickness) {
  p -= vec2(-2.2, .4);
  float lip = 2.4 * pow(abs(sin(clamp(p.x / 8., -1., 1.) * PI)), .75);
  return abs(p.x) < 8.4 && abs(p.y - lip) < thickness * sqrt(1. - sq(sq(p.x / 8.6)));
}
`;

export function catMap(gl: WebGL2RenderingContext) {
  const cols = WIDTH * TEXELS_PER_UNIT;
  const rows = HEIGHT * TEXELS_PER_UNIT;
  // Read back at once, so the canvas has no business on the GPU.
  const context = new OffscreenCanvas(cols, rows).getContext("2d", { willReadFrequently: true })!;
  context.scale(TEXELS_PER_UNIT, TEXELS_PER_UNIT);
  context.fill(new Path2D(OUTLINE));
  const { data } = context.getImageData(0, 0, cols, rows);

  const height = new Float32Array(cols * rows);
  const gap = new Float32Array(cols * rows);
  for (let i = 0; i < height.length; i++) {
    const isCat = data[i * 4 + 3] > 127;
    height[i] = isCat ? Infinity : 0;
    gap[i] = isCat ? 0 : Infinity;
  }
  spread(height, cols);
  spread(gap, cols);
  for (let i = 0; i < height.length; i++) {
    const slope = 1 - Math.min(1, height[i] / TEXELS_PER_UNIT / ROUNDING);
    height[i] = ROUNDING * Math.sqrt(1 - slope * slope);
  }
  for (let pass = 0; pass < TEXELS_PER_UNIT * 2.4; pass++) blur(height, cols);

  const texels = new Float32Array(cols * rows * 2);
  for (let i = 0; i < height.length; i++) {
    texels[i * 2] = data[i * 4 + 3] / 255;
    texels[i * 2 + 1] = data[i * 4 + 3] > 127 ? height[i] : gap[i] / TEXELS_PER_UNIT;
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, texels);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// Turns every number into the distance to the nearest 0. Two sweeps instead of the exact transform: up
// to 8% off, which the blur hides.
function spread(far: Float32Array, cols: number) {
  function sweep(from: number, to: number, step: number) {
    for (let i = from; i !== to; i += step) {
      far[i] = Math.min(
        far[i],
        far[i - step] + 1,
        far[i - step * cols] + 1,
        far[i - step * (cols - 1)] + Math.SQRT2,
        far[i - step * (cols + 1)] + Math.SQRT2,
      );
    }
  }
  sweep(cols + 1, far.length, 1);
  sweep(far.length - cols - 2, -1, -1);
}

function blur(height: Float32Array, cols: number) {
  const from = height.slice();
  for (let i = cols + 1; i < from.length - cols - 1; i++) {
    const sides = from[i - 1] + from[i + 1] + from[i - cols] + from[i + cols];
    const corners =
      from[i - cols - 1] + from[i - cols + 1] + from[i + cols - 1] + from[i + cols + 1];
    height[i] = (4 * from[i] + 2 * sides + corners) / 16;
  }
}
