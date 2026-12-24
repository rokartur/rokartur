import still from "./abduction.png?no-inline";
import { catMap } from "./cat.ts";
import { clamp, smooth } from "./dither.ts";
import { randoms } from "./painter.ts";
import { SCENE_SHADER, type Scene } from "./scene.ts";
import { playNote, playPaw } from "./sound.ts";

export const LETTER_X = 2.85;
// The middle of the cat when it lies on the grass, and on top of a four.
export const ON_GRASS = 0.42;
export const ON_LETTER = 2.82;

// Spodek has taken off, stands in for the zero and holds the cat in its beam.
export function abduction(): Scene {
  const ship = { x: 0, y: 2.75, z: 0, vx: 0, vy: 0, lean: 0, back: 0.5 };
  const cat = { x: 0, y: 1.39, z: 0.89, vx: 0, vy: 0, lean: 0, squash: 0, spring: 0, scared: 1 };
  const wave = { x: 0, z: 0, at: -9 };
  let lies = false;
  let perched = false;
  let target = { x: 0, y: 2.75 };
  let aimedAt = -9;
  let pressed = false;
  let droppedAt = -9;
  let beam = 1;
  let note = 0;
  let now = 0;

  function moveShip(dt: number) {
    const idle = now - aimedAt > 2.5;
    const goal = idle
      ? { x: 0.16 * Math.sin(now * 0.7), y: 2.75 + 0.1 * Math.sin(now * 1.3) }
      : target;
    // Without the weight of the cat it bobs up, which also clears the view of where the cat lands.
    const height = goal.y + (pressed ? 0.9 : 0);
    ship.vx += ((goal.x - ship.x) * 30 - ship.vx * 8) * dt;
    ship.vy += ((height - ship.y) * 30 - ship.vy * 8) * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // In front of the letters, never through them.
    ship.z = 1.7 * smooth(0.25, 0.95, Math.abs(ship.x));
    ship.lean = clamp(ship.vx * 0.1, -0.55, 0.55) + 0.05 * Math.sin(now * 0.9);
    ship.back = 0.5 + 0.04 * Math.sin(now * 1.1);

    const passed = clamp(Math.round((ship.x + 4.2) * 1.4), 0, 12);
    if (!idle && passed !== note) playNote(passed);
    note = passed;
  }

  function hangInBeam(dt: number) {
    const hang = 1.55 + 0.07 * Math.sin(now * 1.7);
    const pull = lies ? 9 : 34;
    const x = ship.x + hang * Math.cos(ship.back) * Math.sin(ship.lean);
    const y = ship.y - hang * Math.cos(ship.back) * Math.cos(ship.lean);
    const z = ship.z + hang * Math.sin(ship.back) + 0.15;
    cat.vx += ((x - cat.x) * pull - cat.vx * 6) * dt;
    cat.vy += ((y - cat.y) * pull - cat.vy * 6) * dt;
    cat.z += (z - cat.z) * dt * 5;
    cat.lean += (Math.sin(now * 0.8) * 0.24 - cat.vx * 0.12 - cat.lean) * dt * 4;
    if (cat.y > 0.8) lies = false;
    perched = false;
  }

  function fall(dt: number) {
    // Let go above a four and it jumps on top of it.
    if (!lies && !perched && Math.abs(Math.abs(cat.x) - LETTER_X) < 0.95 && cat.y > 1.5) {
      perched = true;
      cat.vy = Math.sqrt(34 * Math.max(0.1, ON_LETTER + 0.35 - cat.y));
    }
    const top = perched ? ON_LETTER : ON_GRASS;
    cat.vy -= 17 * dt;
    cat.vx *= 1 - dt * (lies ? 14 : 0.6);
    cat.z += ((perched ? 0.3 : 1.1) - cat.z) * dt * 9;
    if (perched) cat.x += (Math.sign(cat.x) * LETTER_X - cat.x) * dt * 7;
    cat.lean -= cat.lean * dt * 11;
    if (cat.vy > 0 || cat.y + cat.vy * dt >= top) return;
    if (!lies) {
      cat.spring = Math.min(7, -cat.vy) * 0.9;
      Object.assign(wave, { x: cat.x, z: perched ? 0 : cat.z, at: now });
      playPaw(cat.x > 0 ? 1 : 0);
      lies = true;
    }
    cat.vy = 0;
    cat.y = top;
  }

  return {
    fragment: FRAGMENT,
    textures: { catMap, randoms },
    still: `url(${still}) center / contain no-repeat`,
    // Two fours and the ship are 7.8 units wide. What a tall screen has left goes to the sky and the grass.
    frame(cols, rows) {
      const unit = Math.min(cols / 7.8, rows / 5.1);
      return [cols / 2, (0.95 + (rows / unit - 5.1) * 0.4) * unit, unit];
    },
    aim(x, y) {
      target = { x: clamp(x, -4.2, 4.2), y: Math.max(2.3, y) };
      aimedAt = now;
    },
    press() {
      pressed = true;
      droppedAt = now;
    },
    release() {
      pressed = false;
    },
    move(dt) {
      now += dt;
      moveShip(dt);
      const shines = !pressed && now - droppedAt > 0.55;
      beam += ((shines ? 1 : 0) - beam) * dt * 16;
      const held = beam > 0.5 && Math.abs(cat.x - ship.x) < 1.1 && cat.y < ship.y;
      if (held) hangInBeam(dt);
      else fall(dt);
      cat.x += cat.vx * dt;
      cat.y += cat.vy * dt;
      cat.spring += (-cat.squash * 320 - cat.spring * 15) * dt;
      cat.squash += cat.spring * dt;
      cat.scared += ((held ? 1 : 0) - cat.scared) * dt * 14;

      const away = Math.hypot(ship.x - cat.x, ship.y - cat.y);
      return {
        time: [now],
        ship: [ship.x, ship.y, ship.z],
        tilt: [ship.back, ship.lean],
        beam: [beam],
        catAt: [cat.x, cat.y - cat.squash * 0.3, cat.z],
        catLean: [cat.lean],
        squash: [cat.squash],
        scared: [cat.scared],
        gaze: [(ship.x - cat.x) / away, (cat.y - ship.y) / away],
        wave: [wave.x, wave.z, Math.min(1, (now - wave.at) / 1.1)],
      };
    },
  };
}

const FRAGMENT = `${SCENE_SHADER}
uniform vec3 ship, catAt, wave;
uniform vec2 tilt;
uniform float beam, catLean, squash, scared;

const float FAR = 60., CAMERA = 11., RADIUS = 1.3, CAT = .0136;
const vec3 MOON = normalize(vec3(-.55, .62, .56));
mat3 upright;

float cone(vec2 q, float halfHeight, float bottom, float top) {
  vec2 rim = vec2(top, halfHeight), side = vec2(top - bottom, 2. * halfHeight);
  vec2 toCap = vec2(q.x - min(q.x, q.y < 0. ? bottom : top), abs(q.y) - halfHeight);
  vec2 toSide = q - rim + side * clamp(dot(rim - q, side) / dot(side, side), 0., 1.);
  float inside = toSide.x < 0. && toCap.y < 0. ? -1. : 1.;
  return inside * sqrt(min(dot(toCap, toCap), dot(toSide, toSide)));
}

float saucer(vec3 p) {
  vec2 q = vec2(length(p.xz), p.y);
  return min(cone(q - vec2(0, .15), .15, .6, 1.), cone(q - vec2(0, .43), .13, 1., .4));
}

float four(vec3 p) {
  float post = box(p - vec3(.55, 1.2, 0), vec3(.22, 1.2, .26));
  float arm = box(p - vec3(-.55, 1.66, 0), vec3(.22, .74, .26));
  float bar = box(p - vec3(0, 1.14, 0), vec3(.77, .22, .26));
  return min(post, min(arm, bar));
}

vec3 inShip(vec3 p) { return upright * (p - ship); }

float world(vec3 p) {
  float letters = four(vec3(p.x - sign(p.x) * ${LETTER_X}, p.yz));
  return min(letters, RADIUS * saucer(inShip(p) / RADIUS + vec3(0, .29, 0)));
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(.004, -.004);
  return normalize(e.xyy * world(p + e.xyy) + e.yyx * world(p + e.yyx) + e.yxy * world(p + e.yxy) + e.xxx * world(p + e.xxx));
}

float march(vec3 from, vec3 ray, float end) {
  float t = CAMERA - 4.;
  for (int i = 0; i < 72 && t < end; i++) {
    float near = world(from + ray * t);
    if (near < .004) return t;
    t += near;
  }
  return FAR;
}

float moonlight(vec3 p) {
  float t = .06, light = 1.;
  for (int i = 0; i < 30 && t < 9.; i++) {
    float near = world(p + MOON * t);
    if (near < .004) return 0.;
    light = min(light, 14. * near / t);
    t += max(near, .05);
  }
  return light;
}

float inBeam(vec3 p, float edge) {
  vec3 q = inShip(p);
  float reach = .62 + max(-q.y, 0.) * .2;
  return beam * smoothstep(reach, reach * edge, length(q.xz)) * step(q.y, 0.);
}

float moonFace(vec2 p) {
  float z = sqrt(max(0., 1. - dot(p, p)));
  float relief = sin(p.x * 4.2 + 1.1) * cos(p.y * 3.4 - .7) + .35 * sin(p.x * 9. + p.y * 7.);
  return clamp(pow(max(0., .2 * p.x + .98 * z), .55) * (1.05 - .45 * smoothstep(.35, .8, relief)), .06, 1.);
}

float sky(vec2 dotAt, vec3 ray) {
  vec2 at = ray.xy / -ray.z;
  vec2 fromMoon = (at - vec2(-.235, .2)) / .036;
  if (length(fromMoon) < 1.) return moonFace(fromMoon);
  // The blocks of Katowice, a lit window here and there.
  float tall = .008 + .05 * pow(hash(vec2(floor(at.x * 46.), 7)), 3.) + .012 * hash(vec2(floor(at.x * 17.), 3));
  if (at.y < tall) return step(.93, hash(floor(dotAt / 2.) + 5.));
  float tone = .012 + .24 * exp(-at.y * 17. - at.x * at.x * 6.) + .34 * exp(-(length(fromMoon) - 1.) * .75);
  float star = hash(dotAt);
  return star > .9975 ? max(tone, .55 + .45 * sin(time * (1. + star * 400. - 399.) * 2. + star * 9e3)) : tone;
}

float grass(vec3 p) {
  float away = length(p.xz - vec2(0, 1)), moon = moonlight(p + vec3(0, .01, 0));
  float tone = (.05 + .16 * moon) * (.45 + .9 * noise(p * 2.6)) / (1. + .015 * away * away);
  // The ring Spodek stood on.
  tone += .3 * smoothstep(.09, .03, abs(length(p.xz) - 1.25)) * (.4 + .6 * moon);
  float underCat = smoothstep(.75, .3, length((p.xz - catAt.xz) * vec2(1, 1.6)));
  tone += inBeam(p, .72) * (.95 - .75 * underCat);
  float front = length(p.xz - wave.xy) - wave.z * 7.;
  return tone + (1. - wave.z) * exp(-front * front * 16.);
}

float solid(vec3 p, vec3 ray) {
  vec3 q = inShip(p) / RADIUS, normal = normalAt(p);
  float moon = max(dot(normal, MOON), 0.) * moonlight(p + normal * .02);
  float grazing = pow(1. - abs(dot(normal, ray)), 3.);
  if (length(q) > 1.12) {
    float glow = inBeam(p, .5) * (.3 + .7 * max(dot(normal, normalize(ship - p)), 0.));
    return .07 + .82 * moon + .25 * grazing + glow + .12 * max(0., 1. - p.y);
  }
  float around = atan(q.z, q.x) / (2. * PI), radius = length(q.xz), height = q.y + .29;
  if (radius > .955) return step(.2, fract(around * 34.)) * mix(.5, 1., step(.45, fract(around * 3. - time * .45)));
  float tone = .04 + .6 * moon + .5 * grazing;
  if (height > .3) return tone + .05;
  if (radius < .61 && height < .04) return mix(.12, 1., beam) * (.8 + .2 * step(.5, fract(radius * 5. - time)));
  // The ribs of the bowl, and a lamp on every second one.
  tone *= .7 + .3 * sign(sin(around * 2. * PI * 28.));
  vec2 fromLamp = vec2((fract(around * 14.) - .5) * 2. * PI * radius / 14., radius - .8);
  float blink = .35 + .65 * step(.5, fract(around * 7. + time * .9));
  return max(tone + .3 * beam * smoothstep(1., .6, radius), blink * smoothstep(.085, .06, length(fromLamp)));
}

vec2 leanWithCat(vec2 v) {
  float c = cos(catLean), s = sin(catLean);
  return vec2(v.x * c + v.y * s, v.y * c - v.x * s);
}

float fur(vec2 at) {
  if (isEye(at, mix(3.6, 5., scared))) return 0.;
  vec2 mouth = fromEyes(at);
  if (scared > .5 ? length((mouth - vec2(-2.2, 4.4)) * vec2(1, .8)) < 3.4 : isMouth(mouth, 1.25)) return 0.;
  vec3 normal = furNormal(at), toShip = normalize(vec3(ship.xy - catAt.xy, 1.1));
  toShip.xy = leanWithCat(toShip.xy);
  return .4 + .62 * pow(max(dot(normal, MOON), 0.), 1.4) + .5 * beam * pow(max(dot(normal, toShip), 0.), 1.5);
}

void main() {
  float c = cos(tilt.x), s = sin(tilt.x), cl = cos(tilt.y), sl = sin(tilt.y);
  upright = mat3(cl, -sl * c, -sl * s, sl, cl * c, cl * s, 0, -s, c);

  vec2 dotAt = floor(gl_FragCoord.xy);
  float shade = threshold(dotAt);
  vec3 eye = vec3(0, 1.35, CAMERA);
  vec3 ray = normalize(vec3((gl_FragCoord.xy - view.xy) / view.z, 0) - eye);

  float t = ray.y < 0. ? min(FAR, -eye.y / ray.y) : FAR;
  float hit = march(eye, ray, t), tone;
  if (hit < t) tone = solid(eye + ray * hit, ray);
  else if (t < FAR) tone = mix(grass(eye + ray * t), .05, smoothstep(14., 50., t));
  else tone = sky(dotAt, ray);
  t = min(t, hit);

  float toCat = (catAt.z - eye.z) / ray.z;
  if (toCat < t) {
    vec2 q = leanWithCat((eye + ray * toCat).xy - catAt.xy) / vec2(1. + squash, 1. - squash) / CAT;
    vec2 at = vec2(q.x + 79., 42. - q.y), map = catMapAt(at);
    if (map.r > .5) { tone = fur(at); t = toCat; }
    // Nothing shines right next to the cat, so its outline stays readable on anything.
    else tone *= min(1., map.g / 4.5);
  }

  // The beam itself: light added up along the ray, with rings that climb towards the ship.
  float from = CAMERA - 3.4, stride = max(0., min(t, CAMERA + 2.) - from) / 22., shaft = 0.;
  for (int i = 0; i < 22; i++) {
    vec3 p = eye + ray * (from + (float(i) + shade) * stride);
    if (p.y < 0.) break;
    float below = -inShip(p).y;
    shaft += inBeam(p, .55) * (.45 + .55 * sin(below * 10. + time * 8.)) * exp(-below * .28);
  }
  tone += shaft * stride * .4;

  tone *= smoothstep(0., .5, gl_FragCoord.y / view.z);
  color = vec4(vec3(tone > shade ? .98 : 0.), 1);
}
`;
