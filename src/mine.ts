import { catMap } from "./cat.ts";
import { clamp } from "./dither.ts";
import still from "./mine.png?no-inline";
import { randoms } from "./painter.ts";
import { SCENE_SHADER, type Scene } from "./scene.ts";
import { playNote, playPaw } from "./sound.ts";

const STEP = 2.3;
const CAT_AHEAD = 2.7;

// Level 404 of a Silesian coal mine. The pointer is the headlamp, a press is two steps deeper.
export function mine(): Scene {
  let look = { x: 0, y: -0.1 };
  const light = { x: 0, y: -0.1 };
  let aimedAt = -9;
  let goal = -3.2;
  let depth = goal;
  let cat = goal - CAT_AHEAD;
  let flash = 0;
  let presses = 0;
  let footfall = Math.floor(depth / (STEP / 2));
  let now = 0;

  return {
    fragment: FRAGMENT,
    textures: { catMap, randoms },
    still: `url(${still}) center / contain no-repeat`,
    // Covers the canvas like a photo, but a tall screen still shows 1.5 units across: the sign and the cat.
    frame(cols, rows) {
      const unit = Math.max(cols / 3.9, Math.min(rows / 2.3, cols / 1.5));
      return [cols / 2, rows * 0.47, unit];
    },
    aim(x, y) {
      look = { x, y };
      aimedAt = now;
    },
    press() {
      goal -= STEP;
      flash = 1;
      playNote(presses++ % 6);
    },
    release() {},
    move(dt) {
      now += dt;
      if (now - aimedAt > 3) {
        look = { x: 0.26 * Math.sin(now * 0.55), y: -0.12 + 0.14 * Math.sin(now * 0.83) };
      }
      light.x += (look.x - light.x) * dt * 9;
      light.y += (look.y - light.y) * dt * 9;
      depth += (goal - depth) * dt * 3.2;
      // It runs ahead as soon as you move.
      cat += (goal - CAT_AHEAD - cat) * dt * 6;
      flash -= flash * dt * 5;

      const stepped = Math.floor(depth / (STEP / 2));
      if (stepped !== footfall) playPaw(stepped & 1);
      footfall = stepped;

      const walking = Math.min(1, depth - goal);
      const running = Math.min(1, (cat - goal + CAT_AHEAD) * 2);
      const hop = Math.abs(Math.sin(cat * 4)) * 0.16 * running;
      const reach = Math.hypot(light.x, light.y, 1.25);
      return {
        time: [now],
        eye: [
          Math.sin(depth * 2.7) * 0.05 * walking + light.x * 0.08,
          1.42 + Math.sin(depth * 5.4) * 0.05 * walking,
          depth,
        ],
        aim: [light.x / reach, light.y / reach, -1.25 / reach],
        catAt: [0.05, 0.66 + hop, cat],
        gaze: [clamp(light.x * 1.6, -1, 1), clamp(light.y * -1.6, -1, 1)],
        flash: [flash],
      };
    },
  };
}

const FRAGMENT = `${SCENE_SHADER}
uniform vec3 eye, aim, catAt;
uniform float flash;

const float FAR = 34., SIGN_EVERY = 13.8, CAT = .0142;
const vec3 SIGN = vec3(.85, .46, .03);
const float SIGN_AT = 2.02;
// "404" from the bottom row up, one bit per square.
const int DIGITS[5] = int[5](0x171, 0x151, 0x757, 0x555, 0x575);

float rect(vec2 p, vec2 size) {
  vec2 q = abs(p) - size;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}

const float COAL = 0., STEEL = 1., SHEET = 2.;

// How far the nearest surface is, and what it is made of.
vec2 mine(vec3 p) {
  float radius = length(vec2(p.x, max(p.y - 1.15, 0.)));
  // The noise is the expensive part, so it waits until the rock is within its reach.
  float wall = 2.05 - radius, ground = p.y + .07;
  wall -= wall > .9 ? .6 : abs(noise(p * 1.35) - .5) * .8 + noise(p * 3.7) * .2;
  ground -= ground > .3 ? .1 : noise(p * vec3(3, 1, 3)) * .1;
  float coal = min(wall, ground);

  float arch = max(abs(mod(p.z, 2.3) - 1.15) - .07, abs(radius - 1.5) - .05);
  float rail = rect(vec2(abs(p.x) - .46, p.y - .13), vec2(.03, .06));
  float sleeper = box(vec3(p.x, p.y - .04, mod(p.z, .72) - .36), vec3(.74, .035, .1));
  float pipe = length(p.xy - vec2(1.26, 1.62)) - .06;
  float hung = mod(p.z, SIGN_EVERY) - SIGN_EVERY * .5;
  float wire = max(rect(vec2(abs(p.x) - .7, hung), vec2(.016)), abs(p.y - 2.75) - .3);
  float steel = min(min(arch, min(rail, sleeper)), min(pipe, wire));
  float sheet = box(vec3(p.x, p.y - SIGN_AT, hung), SIGN);

  // The rock keeps clear of the sign, or a bulge would cut a corner off it.
  coal = max(coal, .1 - sheet);

  if (sheet < min(coal, steel)) return vec2(sheet, SHEET);
  return coal < steel ? vec2(coal, COAL) : vec2(steel, STEEL);
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(.006, -.006);
  return normalize(e.xyy * mine(p + e.xyy).x + e.yyx * mine(p + e.yyx).x + e.yxy * mine(p + e.yxy).x + e.xxx * mine(p + e.xxx).x);
}

float lampReaches(vec3 p, vec3 toLamp, float away) {
  float t = .08, light = 1.;
  for (int i = 0; i < 16 && t < away - .1; i++) {
    float near = mine(p + toLamp * t).x;
    if (near < .003) return 0.;
    light = min(light, 18. * near / t);
    t += clamp(near, .04, .8);
  }
  return light;
}

float headlamp(vec3 p, vec3 lamp) {
  vec3 toPoint = p - lamp;
  float away = length(toPoint), inside = dot(toPoint / away, aim);
  return (smoothstep(.84, .98, inside) + .2 * smoothstep(.45, .95, inside)) * (2.2 + flash * 3.) * min(1., away * .4) / (.8 + .05 * away * away);
}

bool isInk(vec2 p) {
  ivec2 cell = ivec2(floor((p / SIGN.xy * .5 + .5) * vec2(13, 7))) - 1;
  if (cell.x < 0 || cell.x > 10 || cell.y < 0 || cell.y > 4) return false;
  return (DIGITS[cell.y] >> (10 - cell.x) & 1) == 1;
}

// In the dark only the eyes and the lamp on the helmet shine back. Below 0 there is no cat.
float cat(vec2 at, float light, bool inDark) {
  vec2 hat = at - vec2(84, 21);
  if (length(hat - vec2(-4, -7)) < 5.5) return 1.;
  if (length(hat * vec2(1, 1.25)) < 21. && hat.y < 2.) return .1 + light * (hat.y > -2. ? .25 : .54 - .02 * hat.x);
  if (abs(hat.x) < 27. && abs(hat.y - 3.) < 1.8) return .06 + light * .75;
  if (catMapAt(at).r < .5) return -1.;
  if (isEye(at, 5.6)) return inDark ? 1. : 0.;
  if (isMouth(fromEyes(at), 1.9)) return 0.;
  return light * (.42 + .5 * pow(max(dot(furNormal(at), normalize(vec3(-.55, .6, .75))), 0.), 1.6));
}

void main() {
  vec2 dotAt = floor(gl_FragCoord.xy);
  float shade = threshold(dotAt);
  vec3 ray = normalize(vec3((gl_FragCoord.xy - view.xy) / view.z, -1.25));
  vec3 lamp = eye + vec3(-.42, .34, .1);

  float t = .2, kind = COAL;
  for (int i = 0; i < 60 && t < FAR; i++) {
    vec2 near = mine(eye + ray * t);
    kind = near.y;
    if (near.x < .0025 * t) break;
    t += near.x * .8;
  }

  float tone = 0.;
  if (t < FAR) {
    vec3 p = eye + ray * t, normal = normalAt(p), toLamp = lamp - p;
    float away = length(toLamp);
    toLamp /= away;
    float light = headlamp(p, lamp) * lampReaches(p + normal * .012, toLamp, away);
    float facing = max(dot(normal, toLamp), 0.), mirrored = max(dot(reflect(-toLamp, normal), -ray), 0.);
    if (kind == COAL) {
      float glitter = step(.988, hash(dotAt));
      tone = light * (.04 + .34 * facing + .5 * pow(mirrored, 22.) + .5 * glitter);
    } else {
      tone = light * (.1 + .7 * facing + .6 * pow(mirrored, 12.));
    }
    tone = 1. - exp(-tone * 1.5);
    // Below zero, or the dust in the light would turn the digits grey.
    if (kind == SHEET && normal.z > .5) tone = isInk(p.xy - vec2(0, SIGN_AT)) ? -.4 : .62 + .5 * light;
  }

  float toCat = (catAt.z - eye.z) / ray.z;
  if (toCat > 0. && toCat < t) {
    vec3 p = eye + ray * toCat;
    vec2 q = (p.xy - catAt.xy) / CAT;
    vec2 at = vec2(q.x + 79., 42. - q.y);
    float fur = cat(at, min(1.1, headlamp(p, lamp) * 1.1), headlamp(catAt, lamp) < .35);
    if (fur >= 0.) { tone = fur; t = toCat; }
    tone += (.45 + .15 * sin(time * 2.1)) * exp(-distance(at, vec2(80, 14)) * CAT * 6.);
  }

  float dust = 0.;
  for (int i = 0; i < 8; i++) {
    vec3 p = eye + ray * (float(i) + shade) / 8. * min(t, 9.);
    dust += headlamp(p, lamp) * (.4 + .6 * noise(p * 2.2 + time * vec3(.25, -.1, .4)));
  }
  tone += dust * .03;

  color = vec4(vec3(tone > shade ? .98 : 0.), 1);
}
`;
