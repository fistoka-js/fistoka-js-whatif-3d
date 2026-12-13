// owl: a barn owl, great horned owl or snowy owl, perched on a branch, standing on the ground or flying slowly.
// Sources: Wikipedia "Owl" (forward-facing eyes fixed in the skull, so the whole head turns, up to about 270 degrees; facial disc; short hooked beak pointing down; inner and middle toe equal in barn owls, inner toe
// clearly shorter in other owls), "American barn owl" and "Barn owl" (white heart-shaped face, blackish eyes, pale brown to grey above, white to buff below with tiny dark specks, long legs, feathered lower legs, beak pale horn
// to buff, light brown flight feathers with darker bands), "Great horned owl" (ear tufts, yellow iris, reddish, brown or grey disc with a dark rim and blackish side brackets, white throat patch, brown bars across
// light underparts, mottled brown above, beak and talons dark gunmetal grey, feet feathered), "Snowy owl" (mostly white, females barred and spotted dark brown, yellow eyes, black beak and claws, thickly feathered toes, ear tufts
// usually not seen, flap-and-glide flight), "Flight feather" (six pairs of tail feathers in most birds; coverts over the bases of the flight feathers, above and below); brinzal.org owl handbook ch. 1 (owls: 10 primaries
// and 12 tail feathers; barn owl 14 secondaries); Sustaita et al. 2019, PeerJ 6243, and the Naturalis glossary (an owl's outer toe swings to the back: two toes forward, two back);
// Buffalo Bill Center of the West "Eyelids like a bird" (owls blink with the upper lid); MDC field guide "Barn owl" (grey and cinnamon above, dark spots).
// Outline, breast running up to the face, belly feathers over the legs and folded wings over the base of the tail follow photos on Wikimedia Commons, judged by eye: "Bubo virginianus 06", "Great Horned Owl,
// Ontario, Canada", "Snowy Owl Barrow Alaska", "Bubo scandiacus (Linnaeus, 1758) Male", "American Barn Owl (Tyto furcata guatemalae), Orange Walk".
// By eye, not sourced: proportions, all angles and timing (the wingbeat is slowed down), 14 secondaries on every kind, the exact place of bars and spots, barn owl talons drawn dark (the source gives two colours), the outer toe on the ground.
//
// Units: about 40 tall. Body, head and feathered legs are one skin, in the body's own axes; in flight the body lies level and the head is bent back up. The wings are real overlapping feathers: laid out flat
// (see FOLDED and SPREAD), then wrapped round the body or bent along the beating wing.

import * as THREE from 'three';
import { smin, smax, segment } from './lib/solidMesh.js';
import { blob, focus, wave } from './lib/quadruped.js';
import { tightBounds } from './lib/evenSkin.js';
import { bumpy } from './lib/bumpy.js';
import { merge } from './lib/sweep.js';
import { ss, mix3, birdSkin, blades, quill, loft, cone, eye, PLUME } from './lib/bird.js';

export const meta = {
  name: 'owl',
  summary: 'A realistic owl (barn, great horned or snowy): perched on a branch turning its head, standing on the ground, or flying slowly.',
  tags: ['animal', 'nature'],
  floats: p => p.pose !== 'standing',
  params: {
    color: { type: 'color', default: null, doc: 'main feather colour (default: natural); face and markings stay' },
    kind: { type: 'enum', values: ['barn', 'great_horned', 'snowy'], default: 'great_horned', doc: 'which owl' },
    pose: { type: 'enum', values: ['perched', 'flying', 'standing'], default: 'perched', doc: 'perched includes a branch' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: {},
};

// leg = how far the body is above the feet, shank = thickness of the leg above the toes; eye [height, side, radius]; toe = thickness, inner = length of the inner toe (middle = 4).
export const KINDS = {
  barn: { id: 0, color: '#c08a4a', fat: 0.88, head: 0.98, leg: 2.4, shank: 1.15, eye: [0.5, 2.9, 1.5], iris: 0x0d0806, pupil: 0.62, toe: 0.55, inner: 3.9, foot: '#c9a797', claw: 0x2a2322, beak: 0xd8b9a0, brow: 0 },
  great_horned: { id: 1, color: '#8a6a48', fat: 1, head: 1, leg: 0.7, shank: 1.5, eye: [0.5, 3.35, 2.25], iris: 0xf2b705, pupil: 0.5, toe: 0.8, inner: 3, foot: '#c9ab84', claw: 0x24262a, beak: 0x2b2e33, brow: 1 },
  snowy: { id: 2, color: '#f1efe9', fat: 1.04, head: 0.94, leg: 0.6, shank: 1.8, eye: [0.5, 2.9, 1.75], iris: 0xf0bd12, pupil: 0.45, toe: 0.82, inner: 3, foot: '#ece9e2', claw: 0x141315, beak: 0x17171a, brow: 0.7 },
};

const GLSL = kind => `#define KIND ${KINDS[kind].id}
#define HEAD ${KINDS[kind].head.toFixed(2)}
#define EYE vec2(${KINDS[kind].eye.slice(0, 2).map(v => v.toFixed(2)).join(', ')})
#define EYER ${KINDS[kind].eye[2].toFixed(2)}
${PLUME}
float band(float x, float w) { float f = abs(fract(x) - 0.5) * 2.0; return smoothstep(1.0 - w - 0.12, 1.0 - w + 0.12, f); }
// One feather of the upper side: u along (0..1), v across, len in units, id a random number.
void upper(float u, float v, float len, float id, vec3 p, float big) {
  float far = (1.0 - u) * len, e = abs(v), shaft = 1.0 - smoothstep(0.03, 0.12, e), spot = length(vec2(v * 0.9, (far - 0.8) * 1.1)), grain = n3(p * 2.3) * 0.6 + n3(p * 5.1) * 0.4;
#if KIND == 0
  lay(vec3(0.3, 0.275, 0.26) * (0.8 + 0.4 * n3(p * 6.0)), big < 0.5 ? 0.62 * smoothstep(0.36, 0.7, grain + 0.12 * (id - 0.5) + 0.1 * u) : 0.3 * smoothstep(0.5, 0.7, grain));
  if (big > 0.5) lay(vec3(0.16, 0.1, 0.06), 0.55 * band(far / 3.1 + 0.08 * e, 0.28)); else { float some = step(0.45, fract(id * 7.3)); lay(vec3(0.07, 0.05, 0.04), 0.8 * some * (1.0 - smoothstep(0.2, 0.36, spot))); lay(vec3(0.9), some * (1.0 - smoothstep(0.08, 0.2, spot))); }
#elif KIND == 1
  lay(vec3(0.62, 0.47, 0.3), 0.6 * smoothstep(0.55, 0.75, grain)); lay(vec3(0.045, 0.032, 0.024), big > 0.5 ? 0.85 * band(far / 2.7 + 0.12 * e + 0.1 * id + 0.3 * (grain - 0.5), 0.4) : 0.85 * smoothstep(0.5, 0.3, grain + 0.1 * u));
  if (big < 0.5) lay(vec3(0.04, 0.03, 0.022), (1.0 - smoothstep(0.1, 0.35, e)) * smoothstep(0.2, 0.6, u) * 0.8);
#else
  lay(vec3(0.16, 0.12, 0.1), (big > 0.5 ? 0.85 * band(far / 4.2 + 0.1 * e + 0.2, 0.2) * smoothstep(0.95, 0.6, e) : 0.85 * step(0.3, id) * (1.0 - smoothstep(0.14, 0.24, abs(far - 0.75 - 0.25 * e * e))) * smoothstep(1.0, 0.75, e)));
#endif
  float barb = sin((u * len * 2.2 + e * 1.6) * 14.0) * (1.0 - smoothstep(0.15, 0.5, length(fwidth(vec2(u * len * 2.2, e * 1.6))) * 4.0));
  float tone = (0.86 + 0.24 * id) * (1.0 - 0.3 * smoothstep(0.78, 1.0, e)) * (1.0 + 0.07 * barb) * mix(0.72, 1.0, smoothstep(0.0, 0.5, u)) * (1.0 - 0.25 * shaft * big); gT *= tone; gF *= tone;
}
// flag.x: 0 body, 1 head, 10 flight feather, 11 covert, 12 tail, 13 ear tuft, 14 covert under the wing, 16 the arm of the wing (p = its flat plan). flag.y = length, on the body 1 on the legs.
void coat(vec3 p, vec2 flag) {
  if (flag.x > 9.5 && flag.x < 15.5) {
    float id = fract(p.z * 0.618 + 0.13), type = floor(flag.x + 0.5); gTurn = 0.35;
    if (type == 13.0) { float e = abs(p.y); gT *= 0.45 + 0.3 * id; lay(vec3(0.5, 0.33, 0.18), 0.7 * smoothstep(0.45, 0.75, e)); lay(vec3(0.02), 0.8 * (1.0 - smoothstep(0.3, 0.6, e))); return; }
    bool below = type == 14.0 || (type != 11.0 && !gl_FrontFacing);
    upper(p.x, p.y, flag.y, id, vec3(p.x * flag.y, p.y * 1.5, p.z * 3.7), type == 11.0 ? 0.0 : 1.0);
    if (below) { vec3 pale = KIND == 1 ? vec3(0.66, 0.6, 0.5) : vec3(0.93, 0.91, 0.87); lay(pale * (0.85 + 0.2 * id) * (1.0 - 0.25 * smoothstep(0.8, 1.0, abs(p.y))), KIND == 1 ? 0.85 : 0.97);
      float fa = (1.0 - p.x) * flag.y, sp = n3(vec3(p.x * flag.y * 2.0, p.y * 6.0, p.z * 3.7));
#if KIND == 1
      lay(vec3(0.14, 0.1, 0.07), 0.6 * band(fa / 2.6 + 0.1 * abs(p.y) + 0.1 * id, 0.3));
#elif KIND == 2
      lay(vec3(0.5, 0.45, 0.4), 0.2 * band(fa / 3.0 + 0.1 * abs(p.y) + 0.1 * id, 0.25));
#else
      lay(vec3(0.35, 0.28, 0.2), 0.3 * step(0.78, sp));
#endif
    }
    if (below) gTurn = 2.5;   // the back face is lit as if turned to the viewer: the lamps sit above, so the underwing got none
    return;
  }
  if (flag.x > 15.5) {
    vec4 q = plume(p.y / 48.0, (4.0 - p.x) * 0.8, 40.0); upper(q.y, q.x, 1.8, q.z, vec3(p.xy, 3.0), 0.0); float t = smoothstep(0.0, 0.2, q.w); gT *= 0.75 + 0.25 * t; gF *= 0.75 + 0.25 * t; gBump = 0.06 * t * q.y;
    if (p.z < 0.0) { lay(KIND == 1 ? vec3(0.66, 0.6, 0.5) : vec3(0.93, 0.91, 0.87), 0.9 * smoothstep(0.0, -0.2, p.z)); gTurn = 2.5 * smoothstep(0.0, -0.2, p.z); } return;
  }
  float ang = atan(p.z, -p.x) / 6.2832 + 0.5, s = abs(p.z), head = flag.x, leg = flag.y, rows = 0.85, n = 40.0, round = length(p.xz);
  vec3 h = (p - vec3(0.3, 32.5, 0.0)) / HEAD; float w = length(fwidth(p));
  vec4 q = plume(ang, -p.y * rows, n); float show = 1.0 - smoothstep(0.35, 0.9, max(w * rows, w / max(round, 0.5) * n / 6.2832));
  // The feathers of head, throat and breast end in loose, uneven strands, so nothing changes along a ruler line.
  float loose = n3(vec3(h.x * 1.3, h.y * 0.45, h.z * 1.3)) - 0.5, strand = loose + 0.7 * (n3(vec3(ang * 110.0, p.y * 0.9, 7.0)) - 0.5) * (1.0 - smoothstep(0.1, 0.4, w));
  if (head + 4.0 * head * (1.0 - head) * strand > 0.5) { float a = atan(length(h.yz), h.x), bk = smoothstep(2.0, 2.6, a); vec4 qh = plume(atan(h.z, h.y) / 6.2832 + 0.5, a * 9.0, 44.0); float sh = (1.0 - smoothstep(0.3, 0.8, max(w * 1.35, w / max(length(h.yz), 0.5) * 7.0))); q = mix(qh, q, bk); show = mix(sh, show, bk); }
  show *= 1.0 - leg;
  float front = smoothstep(-0.8, 0.8, p.x + 0.6 + 1.5 * (n3(p * 0.7) - 0.5) + 0.06 * (p.y - 16.0)) * (1.0 - smoothstep(-0.5, 0.5, h.y + 4.2 + 0.045 * s * s + 3.4 * strand)), grain = n3(p * 1.7) * 0.6 + n3(p * 4.3) * 0.4;
  front = max(front, leg);
  upper(mix(0.5, q.y, show), mix(0.6, q.x, show), 1.7, mix(KIND == 2 ? 0.25 : 0.5, q.z, show), p, 0.0);
  // Underparts.
#if KIND == 0
  lay(mix(vec3(0.9, 0.87, 0.82), vec3(0.86, 0.68, 0.45), 0.5 * smoothstep(2.5, 7.0, s) * (1.0 - leg)), front);
  lay(vec3(0.1, 0.07, 0.05), front * (1.0 - leg) * show * step(0.7, q.z) * (1.0 - smoothstep(0.06, 0.15, length(vec2(q.x * 0.55, q.y - 0.5 - 0.3 * fract(q.z * 9.0))))));
#elif KIND == 1
  lay(mix(vec3(0.72, 0.6, 0.45), vec3(0.8, 0.72, 0.6), n3(p * 0.8)), front);
  { float bar = band(-p.y * 0.95 + 0.3 * q.x * q.x * show + 0.3 * q.z * show + 1.1 * (n3(p * vec3(0.5, 0.3, 0.5)) - 0.5) + 0.3 * grain, 0.28); lay(vec3(0.13, 0.075, 0.04), front * bar * mix(0.85, 0.2, leg) * smoothstep(27.0, 24.0, p.y + 4.0 * strand)); }
  lay(vec3(0.9, 0.88, 0.84), smoothstep(1.0, 0.75, length(vec2((p.y - 25.0 - 0.05 * s * s) / 2.0, s / 5.2)) + 1.1 * strand + 0.25 * (grain - 0.5)) * smoothstep(1.5, 3.0, p.x));                                                     // white throat
#else
  lay(vec3(0.9, 0.895, 0.88), front);
  lay(vec3(0.2, 0.15, 0.12), front * (1.0 - leg) * show * step(0.35, q.z) * (1.0 - smoothstep(0.05, 0.1, abs(q.y - 0.74 + 0.1 * q.x * q.x))) * smoothstep(0.95, 0.7, abs(q.x)) * 0.75 * smoothstep(27.0, 22.0, p.y + 4.0 * strand));
#endif
  // The face: the disc of stiff feathers round each eye, seen from the front.
  if (head > 0.02) {
    float y = h.y - 0.3, z = abs(h.z), d;                                       // d = distance outside the disc
    vec2 e = vec2(h.y * HEAD - EYE.x, abs(p.z) - EYE.y); float er = length(e), ray = sin(atan(e.y, e.x) * 34.0 + 3.0 * n3(p * 0.9)) * (1.0 - smoothstep(0.1, 0.3, w)) * smoothstep(EYER, EYER + 1.0, er);
#if KIND == 0
    d = y > 0.4 ? length(vec2(z - 3.1, y - 0.4)) - 4.1 : z - 7.2 * (1.0 - pow(min(1.0, (0.4 - y) / 6.4), 1.7)); d = z < 3.1 && y > 0.4 ? max(d, y - 4.5 + 0.55 * (3.1 - z)) : d;
    float in1 = smoothstep(0.12, -0.12, d) * smoothstep(0.5, 1.5, h.x), rim = smoothstep(-6.7, -6.2, y) * (1.0 - smoothstep(0.2, 0.45, abs(d - 0.2))) * smoothstep(0.3, 1.3, h.x);
    lay(vec3(0.93, 0.91, 0.88) * (1.0 + 0.04 * ray), in1); lay(vec3(0.4, 0.2, 0.08) * (0.8 + 0.4 * grain), rim * 0.9);
    lay(vec3(0.42, 0.2, 0.1), in1 * 0.7 * (1.0 - smoothstep(0.2, 1.2, length(vec2(e.x + 0.5, e.y + EYER * 0.95)))));
    lay(vec3(0.02), step(1.0, h.x) * (1.0 - smoothstep(EYER * 0.86, EYER * 0.86 + 0.25, er)));
#else
    d = (length(vec2((z - 3.3) / 4.5, y / 5.6)) - 1.0) * 4.8; float in1 = smoothstep(0.2, -0.2, d) * smoothstep(0.5, 1.5, h.x), side = smoothstep(2.5, 5.5, z);
#if KIND == 1
    lay(vec3(0.5, 0.27, 0.11) * (1.0 + 0.12 * ray) * (0.75 + 0.5 * grain), in1);
    lay(vec3(0.015), smoothstep(0.9, 0.5, abs(d + 0.1) + 0.3 * (grain - 0.5)) * side * smoothstep(0.0, 1.2, h.x));
    lay(vec3(0.82, 0.78, 0.7) * (1.0 + 0.08 * ray), in1 * smoothstep(0.9, 0.3, abs(z - 0.9 - 0.42 * abs(h.y - 0.4)) + 0.2 * grain) * smoothstep(4.4, 3.0, abs(h.y - 0.3)) * smoothstep(2.0, 3.5, h.x));                 // the pale X between the eyes
#else
    lay(vec3(0.94, 0.935, 0.92) * (1.0 + 0.03 * ray), max(in1, smoothstep(1.0, 3.0, h.x))); lay(vec3(0.62, 0.58, 0.54), 0.35 * smoothstep(0.5, 0.2, abs(d)) * side * smoothstep(0.5, 1.5, h.x));
#endif
    lay(vec3(0.012), step(1.0, h.x) * (1.0 - smoothstep(EYER * 0.84, EYER * 0.84 + 0.3, er)));
#endif
    show *= 1.0 - in1; gBump = 0.02 * ray * in1;
  }
  float t = smoothstep(0.0, 0.25, q.w), tone = 1.0 - show * mix(0.28, 0.09, front) * (1.0 - t); gT *= tone; gF *= tone; gBump += show * mix(0.07, 0.028, front) * t * q.y + (0.05 * leg + 0.015) * n3(p * vec3(4.0, 1.6, 4.0)) * (1.0 - smoothstep(0.1, 0.4, w));
}`;

const N = [0.3, 27, 0], TOP = 5.5;                                             // the neck joint and the middle of the head above it
// The bird as distance functions, in the body's axes. beta = how far the head is bent back (flying). floor = height of the feet.
export function shape(K, beta, floor, flying) {
  const cb = Math.cos(beta), sb = Math.sin(beta), g = K.fat, s = K.head, [ey, ez] = K.eye, fx = 5.9;
  const toHead = (x, y, z) => [(x - N[0]) * cb + (y - N[1]) * sb, -(x - N[0]) * sb + (y - N[1]) * cb, z];
  const trunk = (x, y, z) => {
    let d = flying ? smin(blob(x, y, z, [0, 16.5, 0], [7.5 * g, 12, 8.1 * g]), blob(x, y, z, [1.4, 20.5, 0], [6.6 * g, 8.5, 7.3 * g]), 5)
      : smin(blob(x, y, z, [0, 15, 0], [7.4 * g, 11.5, 8.1 * g]), blob(x, y, z, [1.5, 19.5, 0], [7.9 * g, 9.5, 8.9 * g]), 5);
    if (!flying) d = smin(d, blob(x, y, z, [0.9, 8, 0], [5.4 * g, 7.2, 6.7 * g]), 4);                                                 // the loose belly feathers hang over the legs, down to about 1
    return smin(d, segment(x, y, z, [-3, 8.5, 0], [-6.4, 5, 0], 3.2, 1.7), 4);
  };
  const knee = Math.max(4, floor + 5.5), r = flying ? 0.85 : 1, thigh = flying ? 2.9 * r : 2.2;
  const leg = (x, y, z) => { const a = Math.abs(z); return smin(segment(x, y, a, [1, 10, 3.9], [1.3, knee, 3.9], 3.5 * r, thigh), segment(x, y, a, [1.3, knee, 3.9], [1, floor + Math.max(1.5, K.shank + 0.1), 3.8], thigh, K.shank), 1); };
  const head = (x, y, zz) => {
    const h = toHead(x, y, zz), a = h[0] / s, b = (h[1] - TOP) / s, z = zz / s, zs = Math.abs(z), e = ey / s, w = ez / s;
    let d = blob(a, b, z, [0.1, 0, 0], [6.9, 6.9, 8]);
    d = smax(d, a - fx, 2.6);
    d = smax(d, -blob(a, b, zs, [fx + 2.3, e - 0.3, w + 0.3], [3.5, 5.4, 4.3]), 0.9);                                                   // the hollow of the disc
    if (K.brow) d = smin(d, segment(a, b, zs, [fx - 0.3, e + 1.6, 0.9], [fx - 1.9, e + 3.1 * K.brow + 0.4, 4.6], 0.75 * K.brow, 0.6 * K.brow), 1.6);
    d = smin(d, segment(a, b, z, [fx - 0.7, e + 1.8, 0], [fx - 0.5, e - 2.6, 0], 0.7, 0.95), 1.2) * s;                                        // the ridge the beak grows from
    return smin(d, segment(h[0], h[1], zz, [0, flying ? -3 : -4, 0], [0, 1.5, 0], (flying ? 6.5 : 7.7) * g, (flying ? 6.3 : 7) * s), 3);                                           // a round neck: turning the head cannot tear it
  };
  const torso = (x, y, z) => smin(trunk(x, y, z), leg(x, y, z), 2);
  return { toHead, trunk, leg, torso, head, all: (x, y, z) => smin(torso(x, y, z), head(x, y, z), 4) };
}

// Feathers of one wing. FOLDED: [height, distance back round the body]; SPREAD: [forward, out from the shoulder].
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0));
const FOLDED = [
  ...range(10, (i, k) => ({ root: [14 - 2 * k, 6.5], tip: [3.8 - 3 * k, 15.6 - 1.4 * k], wide: 1.35, h: 0.3 + 0.05 * (9 - i), type: 0 })),
  ...range(14, (i, k) => ({ root: [17, 2.5 + 6.5 * k], tip: [3.6 + 4.6 * k, 8.6 + 7.4 * k], wide: 1.65, h: 0.95 + 0.05 * i, type: 0 })),
  ...range(12, (i, k) => ({ root: [19.5, 2 + 7.5 * k], tip: [11 + 1.5 * k, 5.6 + 9 * k], wide: 1.45, h: 1.75 + 0.03 * i, type: 1 })),
  ...range(11, (i, k) => ({ root: [21.5, 1.6 + 8.6 * k], tip: [15 + 1 * k, 4 + 11 * k], wide: 1.4, h: 2.15 + 0.03 * i, type: 1 })),
  ...[0, 1, 2].flatMap(r => range(9, (i, k) => ({ root: [24.2 + 1.9 * r, 1.4 + r * 0.4 + 11 * k], tip: [18.4 + 2 * r, 2.4 + r * 0.6 + 12 * k], wide: 1.35, h: 2.5 + 0.35 * r + 0.03 * (i % 2), type: 1 }))),
  ...range(7, (i, k) => ({ root: [25 - 7 * k, 12.4 + 1.2 * k], tip: [18.5 - 8.5 * k, 14.2 + 1.4 * k], wide: 1.7, h: 3.6 - 0.09 * i, type: 1 })),
];
const arm = s => s < 19 ? -0.2 + 3.7 * ss(0, 19, s) : 3.5 - 2 * (s - 19) / 9;                                                   // the bones of the spread wing: forward at distance s
const flight = [...range(14, (i, k) => ({ s: 2.6 + 16 * k, a: 0.02 + 0.12 * k, l: 12.5 + 2.6 * k, w: 1.75 })), ...range(10, (i, k) => ({ s: 19.4 + 8 * k, a: 0.2 + 1.16 * k ** 1.15, l: 16.6 + 4.2 * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.08)) - 2 * k ** 4, w: 1.6 }))];
const lay = (q, from, len, more) => ({ root: [arm(q.s) + from, q.s], tip: [arm(q.s) + from - Math.cos(q.a) * len, q.s + Math.sin(q.a) * len], ...more });
const SPREAD = [
  ...flight.map((q, i) => lay(q, -0.6, q.l, { wide: q.w, h: -0.05 * i, type: 0, cup: 0.08, bow: i > 13 ? -0.5 : 0 })),
  ...flight.map((q, i) => lay(q, 0.2, i < 14 ? 7.2 : 7.2 - 0.12 * (i - 14), { wide: 1.35, h: 0.5 - 0.02 * i, type: 1, cup: 0.1, rise: -0.15 })),
  ...range(16, (i, k) => lay({ s: 1.6 + 24 * k, a: 0.02 + 0.5 * k * k }, 0.9, 4.6 - 0.8 * k, { wide: 1.35, h: 1 - 0.3 * k, type: 1, cup: 0.1, rise: -0.35 })),
  ...range(16, (i, k) => lay({ s: 3.6 + 23.3 * k, a: 0.02 + 0.6 * k * k }, 0, 6, { wide: 1.35, h: -1.75 + 0.35 * k, type: 4, cup: -0.1, rise: 0.15 })),
  ...range(4, (i, k) => ({ root: [1.2 - 1.2 * k, -0.6 + 0.3 * k], tip: [-8.5 - 1.5 * k, 1 + 1.2 * k], wide: 1.8, h: 1.15 - 0.12 * i, type: 1, rise: -0.3 })),
];
const BEAT = 2, LONG = 45, SHOULDER = [-3.4, 22.3, 5.9], PITCH = 1.3;          // seconds per wingbeat, span of one wing, the joint in the body's axes, how far the body lies down in flight

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, pose } = params, K = KINDS[kind], flying = pose === 'flying', perched = pose === 'perched';
  const beta = flying ? PITCH : 0, cb = Math.cos(beta), sb = Math.sin(beta), floor = flying ? -1.5 : -(K.leg + (perched ? 0 : 1.9)), A = shape(K, beta, floor, flying), s = K.head;
  const put = (x, y, z) => [N[0] + x * cb - y * sb, N[1] + x * sb + y * cb, z];                                                   // head axes -> body axes
  const { back } = focus(A.all, [{ c: put(5, TOP, 0), m: 1.5, r: 6 }, ...[1, -1].map(m => ({ c: [1, floor + 2, 3.8 * m], m: 1.5, r: 3 }))]);
  const skinOf = birdSkin(A.all, {
    lo: [-16, floor - 3, -13], hi: [13, 46, 13], step: 1.02, back,
    canon(p) { const h = A.toHead(...p), w = ss(-1.6, 1.6, A.torso(...p) - A.head(...p)), lg = ss(0.2, 1.6, A.trunk(...p) - A.leg(...p)) * ss(9, 6, p[1]); return { c: mix3(p, [h[0] + N[0], h[1] + N[1], h[2]], w), flag: [w, lg * (1 - w)], shade: 1 - 0.25 * lg * ss(3, 0.4, Math.abs(p[2])) }; },
  });
  keep(skinOf.geo);
  const skin = keep(bumpy(ctx.mat.solid(ctx.color(params.color ?? K.color), { rough: 0.82, rim: 0.08 }), 'owl-' + kind, GLSL(kind))); skin.side = THREE.DoubleSide;
  const group = new THREE.Group(), bodyG = new THREE.Group(), headG = new THREE.Group(), mesh = (g, m, name, to) => { const o = new THREE.Mesh(g, m); o.name = name; to.add(o); return o; };
  const body = mesh(skinOf.geo, skin, 'skin', bodyG); group.add(bodyG); bodyG.add(headG); headG.matrixAutoUpdate = false; if (!flying) bodyG.position.y = -floor;
  const plain = (c, rough) => keep(ctx.mat.solid(c, { rough, rim: 0.04, main: false }));

  // The head's own parts, in its axes from the neck joint: eyes (they only look where the head looks), beak, ear tufts.
  const [ey, ez, er] = K.eye, surf = (y, z) => { let x = 9; while (A.all(...put(x, y, z)) > 0 && x > 0) x -= 0.02; return x; };
  const lid = { value: 0 }, { ball, mat } = eye(er, 'owl-eye', 'vec3 iris(float r) { return mix(vec3(0.004), uIris * (0.75 + 0.35 * smoothstep(uPupil, 0.8, r)), smoothstep(uPupil - 0.02, uPupil + 0.02, r)); }',
    { lid, fur: new THREE.Color(kind === 'great_horned' ? 0x9a6f45 : 0xe6ded2), more: { uIris: { value: new THREE.Color(K.iris) }, uPupil: { value: K.pupil } } }, ctx); keep(ball); keep(mat);
  for (const m of [1, -1]) { const o = mesh(ball, mat, 'eye', headG); o.position.set(surf(TOP + ey, ez) - er * 0.68, TOP + ey, ez * m); o.rotation.y = -m * 0.16; }
  const bx = surf(TOP + ey - 1.4, 0) - 0.7, by = TOP + ey - 1.1, bm = plain(K.beak, 0.4), bill = rings => keep(loft(rings.map(([x, y, ...r]) => [bx + x * s, by + y * s, ...r.map(v => v * s)])));
  mesh(bill([[0, 0.35, 0.5, 0.6, 0.6], [0.75, 0.1, 0.55, 0.7, 0.85], [1.45, -0.7, 0.55, 0.7, 0.8], [1.75, -1.7, 0.45, 0.6, 0.6], [1.6, -2.7, 0.3, 0.4, 0.36], [1.2, -3.5, 0.14, 0.18, 0.16], [0.95, -3.85, 0.01, 0.01, 0.01]]), bm, 'beak', headG);
  mesh(bill([[0, -1.6, 0.3, 0.3, 0.5], [0.6, -2, 0.35, 0.35, 0.5], [0.85, -2.7, 0.2, 0.25, 0.3], [0.8, -3.2, 0.01, 0.01, 0.01]]), bm, 'beak', headG);
  if (K.id === 1) {
    const list = [1, -1].flatMap(m => range(10, (i, k) => ({ root: [0, 0], tip: [5.9 - 2.6 * Math.abs(k - 0.45) - (i % 2) * 0.7, 0], wide: 0.72, h: 0, cup: 0.25, blunt: 0.45, type: 3, id: i, place: quill([1.6 - 2.2 * k, TOP + 5.1, (4.1 + 1.1 * (i % 2)) * m], [0.35 - 0.75 * k, 1, (0.42 + 0.12 * (i % 3)) * m], [1, 0, 0.5 * m]) })));
    const b = blades(list); b.set(); keep(b.geo); mesh(b.geo, skin, 'tuft', headG);
  }

  // Tail: 12 feathers, the middle pair on top.
  {
    const list = range(12, (i, k) => { const c = k * 2 - 1, in2 = 5.5 - Math.abs(i - 5.5); return { root: [0, 0], tip: [12.5 - 0.8 * c * c, 0], wide: 1.45, h: 0, type: 2, id: i, cup: 0.1, place: quill([-5.2 - 0.06 * in2, 6.6 + 0.12 * in2, c * 1.5], flying ? [-0.12, -1, c * 0.62] : perched ? [-0.62, -1, c * 0.16] : [-0.85, -0.8, c * 0.16], [-1, 0.5, 0]) }; });
    const b = blades(list); b.set(); keep(b.geo); mesh(b.geo, skin, 'tail', bodyG);
  }

  // Wings. The flat plan is kept right-handed on both sides, so the upper side of every feather faces out.
  const both = (list, f) => [1, -1].flatMap(m => list.map((q, i) => ({ ...q, root: [q.root[0], q.root[1] * m * f], tip: [q.tip[0], q.tip[1] * m * f], bow: (q.bow || 0) * m * f, id: i + (m > 0 ? 0 : 0.35) })));
  let beat = null;
  if (!flying) {
    // The folded wing hugs the body: rays from the middle of the body find its skin; below the rump the wing runs on by itself.
    const WING = [[28, 0, 4.5, 5], [22, 0, 7, 7.6], [16, 0, 7.5, 8.2], [12, -0.5, 7.2, 8], [8, -2.4, 7, 7.5], [4, -5, 6.8, 6.6], [0, -7.8, 6.2, 5.6], [-5, -10.6, 5.4, 4.6]];       // [height, middle, half depth, half width]
    const at = y => { let i = 0; while (i < WING.length - 2 && y < WING[i + 1][0]) i++; const a = WING[i], b = WING[i + 1], k = Math.max(0, Math.min(1, (a[0] - y) / (a[0] - b[0]))); return [1, 2, 3].map(q => a[q] + (b[q] - a[q]) * k); };
    const wrap = (a, b, h) => {
      const m = b < 0 ? -1 : 1, X = Math.abs(b), [c, dx, dz] = at(a), f = 0.6 + X / 7.2, cs = Math.cos(f), sn = Math.sin(f), own = (1 + (K.fat - 1) * ss(3, 9, a)) / Math.hypot(cs / dx, sn / dz); let lo = 0, hi = 14;
      for (let i = 0; i < 14; i++) { const r = (lo + hi) / 2; if (A.trunk(c + cs * r, a, sn * r) < 0) lo = r; else hi = r; }
      const r = smax(own, lo, 1.5) + h * (0.25 + 0.75 * ss(0, 5, X)) * (0.35 + 0.65 * ss(28.5, 21, a)) * 0.75 - 0.9 * ss(4, 0.5, X) - 0.6 * ss(25, 28, a);
      return [c + cs * r, a, sn * r * m];
    };
    const b = blades(both(FOLDED, 1)); b.set(wrap); keep(b.geo); mesh(b.geo, skin, 'wing', bodyG);
  } else {
    const b = blades(both(SPREAD, -1)); mesh(keep(b.geo), skin, 'wing', group);
    // The arm: a flat rounded rod along the bones, drawn with small coverts.
    const RS = 18, RN = 12, plan = [], aC = [], aS = [], idx = [], geo = keep(new THREE.BufferGeometry());
    for (const m of [1, -1]) for (let i = 0; i <= RS; i++) for (let j = 0; j < RN; j++) {
      const u = i / RS, q = j / RN * 2 * Math.PI, end = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.8) / 0.2) ** 2)), x = arm(29 * u) - 0.3 + Math.cos(q) * (2.9 - 1.5 * u) * end, h = Math.sin(q) * (1.5 - 0.9 * u) * end - 0.35, k = plan.length;
      plan.push([x, -m * 29.4 * u, h]); aC.push(x, 29 * u, Math.sin(q)); aS.push(1, 16, 0);
      if (i < RS) { const n = (j + 1) % RN - j; idx.push(...(m > 0 ? [k, k + n, k + RN, k + n, k + RN + n, k + RN] : [k, k + RN, k + n, k + n, k + RN, k + RN + n])); }
    }
    const pos = new Float32Array(plan.length * 3); for (const [name, a] of [['position', pos], ['aC', new Float32Array(aC)], ['aS', new Float32Array(aS)]]) geo.setAttribute(name, new THREE.BufferAttribute(a, 3)); geo.setIndex(idx);
    mesh(geo, skin, 'wing', group);
    const STEP = 0.5, Yc = [], Zc = [], Th = [];
    beat = (t, root) => {
      const w = 2 * Math.PI * t / BEAT, fold = 0.42 * Math.max(0, Math.cos(w - 0.35)) ** 1.5, vel = Math.cos(w - 0.5); let y = 0, z = 0;                                // the hand folds back a little on the way up
      for (let i = 0; i <= 110; i++) { const k = i * STEP / LONG, th = 0.12 + 0.56 * Math.sin(w - 0.95 * k) * (0.45 + 0.75 * k) - 0.1 * k; Yc[i] = y; Zc[i] = z; Th[i] = th; y += Math.sin(th) * STEP; z += Math.cos(th) * STEP; }
      const place = (a, b, h) => {
        const m = b < 0 ? 1 : -1; let x = a, s0 = Math.max(0, b * -m);
        const f = fold * ss(11, 23, s0), c = Math.cos(f), n = Math.sin(f), dx = x - 3.5, ds = s0 - 19; if (f > 0) { x = 3.5 + dx * c - ds * n; s0 = Math.max(0, 19 + dx * n + ds * c); }
        const i = Math.min(109, Math.floor(s0 / STEP)), k = s0 / STEP - i, th = Th[i] + (Th[i + 1] - Th[i]) * k, tw = (0.05 + 0.16 * vel * ss(4, 40, s0)) * (x - arm(Math.min(28, s0)));
        const up = h - 0.012 * (x - 2) ** 2 * ss(2, -4, x) + tw; return [root[0] + x, root[1] + Yc[i] + (Yc[i + 1] - Yc[i]) * k + up * Math.cos(th), m * (root[2] + Zc[i] + (Zc[i + 1] - Zc[i]) * k - up * Math.sin(th))];
      };
      b.set(place); plan.forEach((q, i) => { const p = place(...q); pos[3 * i] = p[0]; pos[3 * i + 1] = p[1]; pos[3 * i + 2] = p[2]; }); geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
  }

  // Feet: toe 1 (hind) and 4 (outer) back, 2 (inner) and 3 forward. On the branch, and loosely in flight, the toes curl round a rod.
  const R = perched ? 2.3 : 1.7, r0 = K.toe, long = pose === 'standing' ? 1.3 : 1, curl = perched || flying, toes = [], claws = [];
  const at = (d, up, a, m) => curl ? [Math.sin(d * Math.cos(a) / (R + r0)) * (R + up), Math.cos(d * Math.cos(a) / (R + r0)) * (R + up) - R, d * Math.sin(a) * m] : [d * Math.cos(a), up, d * Math.sin(a) * m];
  for (const m of [1, -1]) for (const [a, l0] of [[-0.3, K.inner], [0.16, 4], [perched ? 2.5 : flying ? 2.85 : 2, 3.3], [3.35, 2.5]]) {
    const l = a < 1 ? l0 * long : l0, path = [0, 0.33, 0.66, 1].map(k => at(l * k, r0 * (1 - 0.12 * k), a, m)), shift = p => [p[0], p[1], p[2] + 3.8 * m];
    toes.push(cone(path.map(shift), u => u >= 0.999 ? 0.02 : r0 * (1 - 0.18 * u) * (1 + 0.1 * Math.cos(u * 3 * 2 * Math.PI)) * Math.sqrt(1 - Math.max(0, (u - 0.8) / 0.2) ** 2 * 0.9), 9, 7));
    claws.push(cone([at(l - 0.35, r0 * 0.95, a, m), at(l + 0.75, r0 * 1.25, a, m), at(l + 1.6, r0 * 0.85, a, m), at(l + 2.15, 0.1, a, m)].map(shift), u => 0.5 * (1 - u) ** 0.75 + 0.012, 5, 6));
  }
  const painted = g => { g.setAttribute('aC', g.attributes.position.clone()); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  const fluffy = K.id > 0, feet = new THREE.Group(); (flying ? bodyG : group).add(feet); if (flying) { feet.position.set(1, floor, 0); feet.rotation.z = 0.45; } else feet.position.x = 1;
  mesh(keep(painted(merge(THREE, toes))), keep(bumpy(ctx.mat.solid(ctx.color(K.foot), { rough: fluffy ? 0.9 : 0.6, rim: 0.05, main: false }), 'owl-foot' + (fluffy ? '-feathered' : ''), fluffy
    ? 'void coat(vec3 p, vec2 flag) { float f = n3(p * vec3(3.0, 7.0, 7.0)), joint = smoothstep(0.55, 0.95, abs(fract(length(p.xz - vec2(0.0, 3.8 * sign(p.z))) * 0.62) - 0.5) * 2.0); gT = vec3((0.62 + 0.42 * f) * (1.0 - 0.35 * joint)); gBump = 0.09 * f; }'
    : 'void coat(vec3 p, vec2 flag) { float f = smoothstep(0.25, 0.6, abs(fract(length(p.xz - vec2(0.0, 3.8 * sign(p.z))) * 2.6) - 0.5) * 2.0); gT = vec3(0.78 + 0.22 * f); gBump = 0.03 * f; }')), 'toe', feet);
  mesh(keep(merge(THREE, claws)), plain(K.claw, 0.35), 'claw', feet);
  if (perched) {
    const log = loft([[0, 0], ...range(26, (i, k) => [k, 1]), [1, 0]].map(([k, on]) => { const out = Math.max(0, Math.abs(k - 0.5) - 0.22), r = on * (R - 0.28 * Math.abs(Math.sin(k * 23)) * Math.min(1, out * 12) + 0.02); return [-17 + 34 * k, Math.sin((k - 0.5) * 5) * out * 1.5, r, r, r]; }), 16);
    log.rotateY(-Math.PI / 2); log.translate(1, -R, 0);
    const twig = cone([[2, -2.6, 12], [4, -0.8, 14], [5, 2.2, 15], [7, 5, 17.5]], u => 0.95 * (1 - u) + 0.14, 10, 8);
    mesh(keep(painted(merge(THREE, [log, twig]))), keep(bumpy(ctx.mat.solid(0x5b4636, { rough: 0.92, rim: 0.06, main: false }), 'owl-branch', `void coat(vec3 p, vec2 flag) {
  float a = atan(p.x - 1.0, p.y + 2.3), b = n3(vec3(cos(a) * 5.0, sin(a) * 5.0, p.z * 0.55)), c = n3(vec3(cos(a) * 11.0, sin(a) * 11.0, p.z * 1.3)), f = 0.65 * b + 0.35 * c, end = smoothstep(16.93, 16.99, abs(p.z)) * step(p.x, 3.4);
  gT = vec3(0.45 + 1.0 * f); lay(vec3(0.33, 0.36, 0.22), 0.5 * smoothstep(0.55, 0.75, n3(p * 0.6)) * smoothstep(-2.5, 0.0, p.y)); gBump = 0.35 * f * (1.0 - end);
  lay(vec3(0.5, 0.36, 0.22) * (0.8 + 0.25 * sin(length(vec2(p.x - 1.0, p.y + 2.3)) * 14.0)), end); }`)), 'branch', group);
  }

  // Each skin point knows its place on the head and how much it turns with it; the chest breathes.
  const info = skinOf.P.map(p => { const h = A.toHead(...p); return { h, w: ss(flying ? -4.8 : -6, 0.6, h[1]) * (flying ? ss(-12, -4, p[1] - N[1]) : 1), air: flying ? 0 : 0.2 * ss(1, 6, p[0]) * ss(9, 16, p[1]) * ss(27, 21, p[1]) }; });
  const E = new THREE.Euler(), V = new THREE.Vector3(), M = new THREE.Matrix4(), [jx, jy, jw] = SHOULDER, jz = jw * K.fat, S0 = [jx * Math.cos(PITCH) + jy * Math.sin(PITCH), -jx * Math.sin(PITCH) + jy * Math.cos(PITCH), jz];
  const update = t => {
    let yaw, nod, roll = 0;
    if (flying) {
      const w = 2 * Math.PI * t / BEAT, lift = -0.55 * Math.sin(w - 0.5); bodyG.position.y = lift; bodyG.rotation.z = -PITCH; beat(t, [S0[0], S0[1] + lift, S0[2]]);
      yaw = 0.22 * wave(t, 1); nod = 0.03 * Math.sin(w);
    } else {
      yaw = -0.35 - (perched ? 0.9 : 0.7) * Math.tanh(2.2 * wave(t, 1, perched ? 0 : 0.7)) + 0.08 * wave(t, 3, 1); nod = 0.06 * wave(t, 2, 0.5); roll = 0.09 * wave(t, 2, 2);
    }
    const breath = 0.5 + 0.5 * wave(t, 4);
    skinOf.move((i, p, out) => {
      const { h, w, air } = info[i]; if (w <= 0) { out[0] = p[0] + air * breath; out[1] = p[1]; out[2] = p[2]; return; }
      E.set(roll * w, yaw * w, nod * w, 'XYZ'); V.set(h[0], h[1], h[2]).applyEuler(E); out[0] = N[0] + V.x * cb - V.y * sb + air * breath; out[1] = N[1] + V.x * sb + V.y * cb; out[2] = V.z;
    });
    E.set(roll, yaw, nod, 'XYZ'); headG.matrix.makeRotationZ(beta).multiply(M.makeRotationFromEuler(E)).setPosition(...N); headG.matrixWorldNeedsUpdate = true;
    lid.value = Math.max(0, wave(t, 3, 1.2)) ** 40;
  };
  group.rotation.y = flying ? -0.5 : -0.75;
  const all = new THREE.Group(); all.add(group);
  const bounds = tightBounds(all, update, range(flying ? 96 : 40, i => flying ? i * 0.1301 : i * 0.3), 0.15); if (pose === 'standing') bounds.min.y = 0;
  return {
    object: all, bounds, update,
    setColor(hex) { ctx.mat.setColor(body, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
