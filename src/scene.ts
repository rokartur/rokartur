import { CAT_SHADER, EYES } from "./cat.ts";
import { clamp, snapToPixels } from "./dither.ts";
import { createPainter, type Picture, type Uniforms } from "./painter.ts";

export type Scene = Picture & {
  // Where x = 0, y = 0 of the picture lies on the canvas, and how many dots one unit takes.
  frame: (cols: number, rows: number) => [x: number, y: number, unit: number];
  aim: (x: number, y: number) => void;
  press: () => void;
  release: () => void;
  // Moves everything ahead in time and returns the uniforms that show it.
  move: (seconds: number) => Uniforms;
};

export const SCENE_SHADER = `${CAT_SHADER}
uniform vec3 view;
uniform float time;
uniform vec2 gaze;

const vec2 LEFT_EYE = vec2(${EYES[0].x}, ${EYES[0].y}), RIGHT_EYE = vec2(${EYES[1].x}, ${EYES[1].y});

bool isEye(vec2 at, float radius) {
  at -= gaze * 1.6;
  return min(distance(at, LEFT_EYE), distance(at, RIGHT_EYE)) < radius;
}

vec2 fromEyes(vec2 at) { return at - gaze * 1.6 - (LEFT_EYE + RIGHT_EYE) / 2.; }

float box(vec3 p, vec3 reach) {
  vec3 q = abs(p) - reach;
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.);
}
`;

// An M1 Max draws the mine in 1.7 ms at this many dots, so a GPU nine times slower keeps 60 fps.
const MOST_DOTS = 150_000;

// Fills the parent. A bigger screen gets bigger dots, not more of them: every dot costs a ray.
function fit(canvas: HTMLCanvasElement, coarser: number) {
  const { clientWidth, clientHeight } = canvas.parentElement!;
  const finest = Math.max(2, Math.round(Math.sqrt((clientWidth * clientHeight) / MOST_DOTS)));
  const dot = snapToPixels(finest + coarser);
  canvas.width = Math.ceil(clientWidth / dot);
  canvas.height = Math.ceil(clientHeight / dot);
  canvas.style.width = `${canvas.width * dot}px`;
  canvas.style.height = `${canvas.height * dot}px`;
}

export function play(canvas: HTMLCanvasElement, scene: Scene, frozen: boolean) {
  const draw = createPainter(canvas, scene);
  if (!draw) return;
  const gl = canvas.getContext("webgl2")!;
  let before = performance.now();
  let request = 0;
  let coarser = 0;
  let late = 0;
  let drawn: WebGLSync | null = null;

  function show(seconds: number) {
    return draw!({ view: scene.frame(canvas.width, canvas.height), ...scene.move(seconds) });
  }
  function tick(now: number) {
    // The next picture is due and the GPU is not done with the last one: 30 times in a row and the dots grow.
    const isLate = drawn && gl.getSyncParameter(drawn, gl.SYNC_STATUS) === gl.UNSIGNALED;
    late = isLate ? late + 1 : 0;
    if (late > 30 && coarser < 3) {
      late = 0;
      coarser++;
      fit(canvas, coarser);
    }
    // Capped, or a tab back from the background would jump ahead by minutes.
    const isDrawn = show(clamp((now - before) / 1000, 0, 0.033));
    before = now;
    gl.deleteSync(drawn);
    drawn = isDrawn ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    request = requestAnimationFrame(tick);
  }
  const sizing = new ResizeObserver(() => {
    fit(canvas, coarser);
    show(0);
  });
  sizing.observe(canvas.parentElement!);
  if (!frozen) request = requestAnimationFrame(tick);

  return () => {
    sizing.disconnect();
    cancelAnimationFrame(request);
  };
}
