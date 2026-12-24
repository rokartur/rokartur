import { useInView, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { clamp, smooth } from "./dither.ts";
import { createPainter, randoms, type Picture } from "./painter.ts";
import { heavens, isDaylight } from "./sky.ts";
import still from "./spodek.png?no-inline";

// The arena as a solid of revolution: [radius, height] from the ground to the roof.
const PROFILE = [
  [0.6, 0],
  [0.62, 0.05],
  [0.94, 0.275],
  [1, 0.3],
  [1, 0.345],
  [0.95, 0.36],
  [0.72, 0.435],
  [0.72, 0.455],
  [0.42, 0.515],
  [0.42, 0.55],
  [0.36, 0.56],
  [0, 0.575],
];
const BANDS = PROFILE.length - 1;
const CLOUD_STEP_MS = 160;

// x and y count dots from the top left corner.
const FRAGMENT = `
uniform vec3 sun, moon, source;
uniform vec2 phase;
uniform float horizon, scale, day, dusk, moonlit, page, strength, drift;

const vec2 PROFILE[${PROFILE.length}] = vec2[${PROFILE.length}](${PROFILE.map((point) => `vec2(${point.join()})`).join()});
const int WINDOW_BAND = 3, LANTERN_BAND = 8;
const float EYE_HEIGHT = .15, EYE_DISTANCE = 4.5;

float bell(float x, float center, float spread) { return exp(-sq((x - center) / spread)); }

float moonFace(vec2 p) {
  float lit = max(0., dot(phase, vec2(p.x, sqrt(max(0., 1. - dot(p, p))))));
  float relief = sin(p.x * 4.2 + 1.1) * cos(p.y * 3.4 - .7) + .35 * sin(p.x * 9. + p.y * 7.);
  return clamp(pow(lit, .55) * (1.05 - .4 * smoothstep(.35, .8, relief)), .06, 1.);
}

float clouds(vec2 at) {
  float density = 0., cells = 6., weight = .5;
  for (int octave = 0; octave < 5; octave++) {
    density += weight * noise(vec3(at / size * vec2(1, 1.5) * cells, octave * 5));
    cells *= 2.;
    weight *= .52;
  }
  return smoothstep(.46, .74, density);
}

float sky(vec2 at) {
  float low = at.y / horizon, radius = clamp(size.y * .085, 9., 17.);
  float toSun = length((at - sun.xy) * vec2(1, 1.1)), toMoon = distance(at, moon.xy);
  float fromPage = smoothstep(0., .16, low);

  float air = mix(.01 + .09 * pow(low, 5.), mix(.86, .42, pow(1. - low, .8)), day);
  air += (1. - day) * .3 * pow(low, 5.) * bell(at.x, size.x / 2., scale * .36);
  air += dusk * .95 * pow(low, 2.1) * (.35 + .65 * bell(at.x, sun.x, size.x * .36));
  float glow = moonlit * .4 * exp(-max(0., toMoon - radius) / (radius * 1.1));
  glow += day * .5 * exp(-max(0., toSun - radius) / (radius * 1.6));
  float tone = mix(page, air + glow, fromPage);

  float nightCloud = .03 + .62 * moonlit * exp(-toMoon / (radius * 4.));
  float haze = fromPage * smoothstep(0., .3, 1. - low) * mix(dusk * .18 + nightCloud, .55, day);
  if (toSun < radius && sun.z > -4.) {
    tone = 1.;
    haze = 0.;
  }
  if (toMoon < radius && moon.z > -4.) {
    // The dark side is as bright as the air in front of it, not a hole in the sky at dawn.
    float face = max(moonFace((at - moon.xy) / vec2(radius, -radius)), air);
    tone = mix(face, tone, day);
    haze *= day;
  }
  // A star for every four dots of width, more of them near the top.
  float down = max(at.y, 1.) / (horizon * .85);
  bool isStar = down < 1. && hash(at) < .18 * pow(down, -.29) / (horizon * .85);
  if (isStar && day < .35 && tone < .16) return 1.;
  return tone + haze * clouds(at + vec2(drift, 0));
}

float ground(vec2 at) {
  float near = (at.y - horizon) / (size.y - horizon), center = size.x / 2., reach = scale * .23;
  float fromWindows = .8 * bell(near, .42, .26) * exp(-1.3 * sq((at.x - center) / reach));
  float shadow = .75 * bell(near, .42, .2);
  shadow *= exp(-sq(sq((at.x - center + (sun.x - center) * .25) / (reach * .95))));
  return mix(mix(.1 * (1. - near) + fromWindows, .8 - shadow, day), page, smoothstep(.55, 1., near));
}

// The ray of the dot against every cone of the profile, the nearest hit wins. Below 0 it hits none.
float arena(vec2 at) {
  vec2 ray = vec2(at.x + .5 - size.x / 2., horizon - at.y - .5) / scale;
  if (abs(ray.x) > .3 || abs(ray.y) > .15) return -1.;
  float nearest = 1e9;
  int hit = -1;
  float slope = 0.;
  for (int band = 0; band < ${BANDS}; band++) {
    vec2 low = PROFILE[band], high = PROFILE[band + 1];
    float steep = (high.x - low.x) / (high.y - low.y);
    float atEye = low.x + steep * (EYE_HEIGHT - low.y);
    float a = ray.x * ray.x + 1. - sq(steep * ray.y);
    float b = -EYE_DISTANCE - steep * ray.y * atEye;
    float root = b * b - a * (sq(EYE_DISTANCE) - atEye * atEye);
    if (root < 0.) continue;
    for (float side = -1.; side < 2.; side += 2.) {
      float t = (-b + side * sqrt(root)) / a, height = EYE_HEIGHT + t * ray.y;
      if (t <= 0. || t >= nearest || height < low.y || height > high.y) continue;
      nearest = t;
      hit = band;
      slope = steep;
    }
  }
  if (hit < 0) return -1.;

  float lamps = smoothstep(.6, .1, day);
  if (hit == LANTERN_BAND) return .62 * lamps;
  vec2 around = vec2(nearest * ray.x, EYE_DISTANCE - nearest);
  float angle = atan(around.x, around.y), height = EYE_HEIGHT + nearest * ray.y;
  vec3 normal = normalize(vec3(normalize(around), -slope).xzy);
  float facing = strength * pow(max(0., dot(normal, normalize(source))), 1.2);
  if (hit < WINDOW_BAND) {
    float ribs = .82 + .18 * sign(sin(angle * 40.));
    float fromGround = (1. - day) * .3 * smoothstep(.11, 0., height);
    return (mix(.01, .12, day) + facing * mix(.25, 1., day)) * ribs + fromGround;
  }
  float tone = mix(.05, .12, day) + facing;
  if (hit == WINDOW_BAND && abs(height - .327) < .011) {
    float pane = floor((angle / PI + 1.) * 70.);
    if (hash(vec2(pane, 1)) > .22 || abs(angle) > 1.2) return mix(tone, 1., lamps);
  }
  return tone;
}

void main() {
  vec2 at = vec2(floor(gl_FragCoord.x), size.y - 1. - floor(gl_FragCoord.y));
  float tone = arena(at);
  if (tone < 0.) tone = at.y < horizon ? sky(at) : ground(at);
  color = vec4(vec3(tone > threshold(at) ? .98 : 0.), 1);
}`;

const PICTURE: Picture = {
  fragment: FRAGMENT,
  textures: { randoms },
  still: `url(${still}) center / cover`,
};

export function Spodek({ at, width, dot }: { at: number; width: number; dot: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<ReturnType<typeof createPainter>>(undefined);
  const drift = useRef(0);
  const inView = useInView(canvasRef);
  const reduceMotion = useReducedMotion();
  const cols = Math.ceil(width / dot);
  const rows = Math.round(clamp(cols * 0.5, 120, 210));

  useLayoutEffect(() => {
    drawRef.current = createPainter(canvasRef.current!, PICTURE);
  }, []);

  useLayoutEffect(() => {
    const uniforms = skyUniforms(at, cols, rows);
    function show() {
      drawRef.current?.({ ...uniforms, drift: [drift.current] });
    }
    show();
    if (!inView || reduceMotion) return;
    const timer = setInterval(() => {
      drift.current++;
      show();
    }, CLOUD_STEP_MS);
    return () => clearInterval(timer);
  }, [at, cols, rows, inView, reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Spodek arena in Katowice under the sky of the hour shown on the clock"
      width={cols}
      height={rows}
      style={{ width: cols * dot, height: rows * dot }}
    />
  );
}

function skyUniforms(at: number, cols: number, rows: number) {
  const { sun, moon } = heavens(at);
  const horizon = Math.round(rows * 0.8);

  // The view faces south, from azimuth 60 at the left edge to 300 at the right.
  function place({ altitude, azimuth }: { altitude: number; azimuth: number }) {
    const sine = Math.sin((altitude * Math.PI) / 180);
    const climb = Math.sign(sine) * (Math.abs(sine) / 0.92) ** 0.72;
    return { x: (cols * (azimuth - 60)) / 240, y: horizon - (horizon - 16) * climb };
  }

  const sunAt = place(sun);
  const moonAt = place(moon);
  const day = smooth(-6, 7, sun.altitude);
  const dusk = Math.exp(-(((sun.altitude + 1) / 6.5) ** 2));
  const moonlit = ((1 - Math.cos(moon.phase)) / 2) * smooth(-1, 8, moon.altitude) * (1 - day);
  const source = day > 0.5 || dusk > 0.6 ? sunAt : moonAt;
  return {
    sun: [sunAt.x, sunAt.y, sun.altitude],
    moon: [moonAt.x, moonAt.y, moon.altitude],
    phase: [Math.sin(moon.phase), -Math.cos(moon.phase)],
    source: [
      clamp((source.x - cols / 2) / (cols * 0.4), -1.2, 1.2),
      clamp((horizon - source.y) / (horizon * 0.8), 0.12),
      0.75,
    ],
    strength: [Math.max(day * 0.62, dusk * 0.45, moonlit * 0.75)],
    horizon: [horizon],
    scale: [clamp(cols * 1.18, 300, 560)],
    day: [day],
    dusk: [dusk],
    moonlit: [moonlit],
    page: [isDaylight(at) ? 1 : 0],
  };
}
