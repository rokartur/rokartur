import { expect, it } from "vite-plus/test";
import { EYES } from "./cat.ts";
import { chartUniforms, LIFT_MS, WAVE_MS } from "./chart.ts";

const resting = {
  lamp: { x: 62, y: 10 },
  hits: [],
  blinkedAt: -Infinity,
  revealedAt: -Infinity,
  marked: null,
};

it("keeps an eye in place with the pointer right on it", () => {
  const { eyes } = chartUniforms({ ...resting, lamp: EYES[0] }, false, 149, 0);
  expect(eyes.slice(0, 2)).toEqual([Math.round(EYES[0].x), Math.round(EYES[0].y)]);
});

it("sends the wave out when the paw lands, not before", () => {
  const pose = { ...resting, hits: [{ paw: 0, at: 0 }] };
  const ageAt = (now: number) => chartUniforms(pose, false, 149, now).hits[3];
  expect(ageAt(LIFT_MS / 2)).toBe(1);
  expect(ageAt(LIFT_MS + WAVE_MS / 2)).toBeCloseTo(0.5);
  expect(ageAt(LIFT_MS + WAVE_MS)).toBe(1);
});
