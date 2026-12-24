// The 8x8 Bayer matrix: a dot is lit when its tone is above the threshold of its place.
export const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28,
  52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7,
  39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
];

export function isLit(tone: number, x: number, y: number) {
  return tone > (BAYER[(y % 8) * 8 + (x % 8)] + 0.5) / 64;
}

// At 125% zoom a 2px dot is 2.5 device pixels, and dots of uneven size show up as moire.
export function snapToPixels(size: number) {
  return Math.round(size * devicePixelRatio) / devicePixelRatio;
}

export function clamp(value: number, low = 0, high = 1) {
  return Math.min(high, Math.max(low, value));
}

export function smooth(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
