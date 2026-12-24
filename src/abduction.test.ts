import { expect, it, vi } from "vite-plus/test";
import { abduction, LETTER_X, ON_GRASS, ON_LETTER } from "./abduction.ts";
import { playPaw } from "./sound.ts";

vi.mock("./sound.ts", () => ({ playNote: vi.fn(), playPaw: vi.fn() }));

it.each([30, 144])("drops the cat and picks it up again at %i frames a second", (rate) => {
  vi.mocked(playPaw).mockClear();
  const scene = abduction();
  function catAfter(seconds: number) {
    for (let frame = 1; frame < seconds * rate; frame++) scene.move(1 / rate);
    const [x, y] = scene.move(1 / rate).catAt;
    return { x, y };
  }

  expect(catAfter(2).y).toBeGreaterThan(1.1);

  scene.press();
  expect(catAfter(1.5).y).toBeCloseTo(ON_GRASS, 2);
  expect(playPaw).toHaveBeenCalledTimes(1);
  scene.release();
  expect(catAfter(2).y).toBeGreaterThan(1.1);

  scene.aim(LETTER_X, 3);
  catAfter(2);
  scene.press();
  const { x, y } = catAfter(1.5);
  expect(y).toBeCloseTo(ON_LETTER, 2);
  expect(x).toBeCloseTo(LETTER_X, 1);
  expect(playPaw).toHaveBeenCalledTimes(2);
});
