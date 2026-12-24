import { CAT_SHADER, catMap, EYES } from "./cat.ts";
import still from "./chart.png?no-inline";
import calendar from "./contributions.json";
import { clamp } from "./dither.ts";
import type { Picture } from "./painter.ts";

export const weeks = calendar.weeks;

// In the units of the cat's outline.
export const CHART_WIDTH = 149;
export const CHART_TOP = 63;
export const TILE = CHART_WIDTH / weeks.length;
const PAWS = [
  { x: 27.2, y: 65.5 },
  { x: 110.2, y: 64.3 },
];

export const REVEAL_MS = 900;
export const LIFT_MS = 150;
export const WAVE_MS = 900;
export const BLINK_MS = 150;
export const MOST_HITS = 4;

export type Hit = { paw: number; at: number };

type Pose = {
  lamp: { x: number; y: number };
  hits: Hit[];
  blinkedAt: number;
  revealedAt: number;
  marked: { col: number; row: number } | null;
};

const busiest = Math.max(...weeks.flat().map((day) => day.count));
export const density = weeks.map((week) =>
  week.map((day) => Math.max(0.05, (Math.log1p(day.count) / Math.log1p(busiest)) ** 1.5)),
);

const FRAGMENT = `${CAT_SHADER}
uniform sampler2D days;
uniform float zoom, light, revealed, eyeRadius, openness;
uniform vec2 lamp, marked;
uniform vec4 eyes, hits[${MOST_HITS}];

// The dot of the resting cat that shows here while a paw is up.
vec2 restingDot(vec2 dotAt) {
  float row = dotAt.y;
  for (int i = 0; i < ${MOST_HITS}; i++) {
    // Nothing fades below the paw, or its resting outline would stay behind on the chart.
    float above = min(0., (dotAt.y + hits[i].z) / zoom - hits[i].y) / 15.;
    float near = length(vec2((dotAt.x / zoom - hits[i].x) / 24., above));
    row += floor(hits[i].z * smoothstep(1., .7, near) + .5);
  }
  return vec2(dotAt.x, min(row, size.y - 1.));
}

float cat(vec2 at, vec2 onMap, float height) {
  vec2 toLeft = at - eyes.xy, toRight = at - eyes.zw;
  vec2 lids = vec2(1, openness);
  if (min(length(toLeft / lids), length(toRight / lids)) < eyeRadius) return 0.;
  vec2 fromMouth = at - (eyes.xy + eyes.zw) / 2.;
  if (isMouth(fromMouth, 1.25)) return 0.;
  // Dark dots of the fur touching an eye would spoil its shape.
  if (min(length(toLeft), length(toRight)) < eyeRadius + 1. / zoom) return 1.;
  vec3 toLamp = normalize(vec3(lamp.x - at.x, at.y - lamp.y, 66. - height));
  return .27 + .84 * pow(max(dot(furNormal(onMap), toLamp), 0.), 1.7);
}

float chart(vec2 at, float strength, float gap) {
  float tone = strength * clamp((revealed - at.x / ${CHART_WIDTH}.) / .35, 0., 1.);
  for (int i = 0; i < ${MOST_HITS}; i++) {
    float age = hits[i].w;
    float front = length(vec2(at.x - hits[i].x, (at.y - ${CHART_TOP}.) * 1.3)) - age * ${CHART_WIDTH * 0.75};
    tone += .9 * (1. - age) * exp(-sq(front / ${TILE * 2.4}));
  }
  return tone * smoothstep(1.2, 9., gap);
}

void main() {
  vec2 dotAt = vec2(floor(gl_FragCoord.x), size.y - 1. - floor(gl_FragCoord.y));
  vec2 at = dotAt / zoom, onMap = (restingDot(dotAt) + .5) / zoom, map = catMapAt(onMap);
  float shade = threshold(dotAt);
  if (map.r > .5) {
    color = vec4(vec3(cat(at, onMap, map.g) > shade ? .98 : 0.), 1);
    return;
  }
  vec2 tile = floor((at - vec2(0, ${CHART_TOP})) / ${TILE});
  float strength = tile.y < 0. ? 0. : texelFetch(days, ivec2(tile), 0).r;
  bool isInk = strength > 0. && (tile == marked || chart(at, strength, map.g) > shade);
  color = isInk ? vec4(vec3(light > .5 ? 0. : .98), 1) : vec4(0);
}`;

export const CHART: Picture = {
  fragment: FRAGMENT,
  textures: { catMap, days },
  still: `url(${still}) center / contain no-repeat`,
};

// One texel per day, 0 where the year has not started or ended yet.
function days(gl: WebGL2RenderingContext) {
  const texels = new Uint8Array(weeks.length * 7);
  density.forEach((week, col) =>
    week.forEach((strength, row) => (texels[row * weeks.length + col] = strength * 255)),
  );
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, weeks.length, 7, 0, gl.RED, gl.UNSIGNED_BYTE, texels);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
}

export function chartUniforms(pose: Pose, light: boolean, cols: number, now: number) {
  const { lamp, hits, blinkedAt, revealedAt, marked } = pose;
  const zoom = cols / CHART_WIDTH;
  const progress = (start: number, duration: number) => clamp((now - start) / duration);
  const eyes = EYES.map((eye) => {
    const pull = 1.3 / Math.max(20, Math.hypot(lamp.x - eye.x, lamp.y - eye.y));
    // Centered on a dot: between dots a small eye turns into a square.
    return [
      Math.round((eye.x + (lamp.x - eye.x) * pull) * zoom) / zoom,
      Math.round((eye.y + (lamp.y - eye.y) * pull) * zoom) / zoom,
    ];
  });
  const hitting = Array.from({ length: MOST_HITS }, (_, i) => {
    if (!hits[i]) return [0, 0, 0, 1];
    const { paw, at } = hits[i];
    const lift = Math.round(9 * zoom * Math.sin(Math.PI * progress(at, LIFT_MS)));
    // The wave starts when the paw lands. At age 1 it is gone, and so it is before.
    const age = progress(at + LIFT_MS, WAVE_MS) || 1;
    return [PAWS[paw].x, PAWS[paw].y, lift, age];
  });
  return {
    zoom: [zoom],
    light: [light ? 1 : 0],
    lamp: [lamp.x, lamp.y],
    eyes: eyes.flat(),
    // Whole dots and a third: with less, single dots stick out of an eye, with more a small one is square.
    eyeRadius: [(Math.floor(3.5 * zoom) + 0.3) / zoom],
    openness: [1 - 0.9 * Math.sin(Math.PI * progress(blinkedAt, BLINK_MS))],
    revealed: [progress(revealedAt, REVEAL_MS) * 1.35],
    marked: marked ? [marked.col, marked.row] : [-1, -1],
    hits: hitting.flat(),
  };
}
