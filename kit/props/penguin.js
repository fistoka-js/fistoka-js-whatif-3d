// penguin: an emperor, Adelie or rockhopper penguin, standing, waddling on the spot or swimming under water.
// Sources: Wikipedia "Emperor penguin" (black head, chin, throat, back and flippers, sharply bordered; white belly, yellow ear patches fading into a pale yellow breast; black upper bill, pink, orange
// or lilac lower bill; beats its flippers on the up and the down stroke), "Adelie penguin" (black head, white eye ring, bill mostly hidden in feathers, pinkish feet, flipper black above with a white trailing
// edge, white below with a narrow black leading edge and a small black tip, long stiff tail sweeping the ground), "Southern rockhopper penguin" (red eye, slate-grey back, straight yellow eyebrow ending in plumes
// behind the eye), "Penguin" (upright waddling gait), "Flight feather" (no flight feathers on the flipper); Animal Diversity Web "Eudyptes chrysocome" (spiked black feathers on the crown, white below);
// SeaWorld "Penguins: physical characteristics" (short broad overlapping feathers, scale-like on the flippers; webbed feet with visible claws; wedge-shaped tail of 14 to 18 stiff feathers, longer on the Adelie);
// New Zealand Birds Online "Emperor penguin" (slender decurved bill); National Geographic "Southern rockhopper penguin" (red-orange bill, pink webbed feet); Stanford "Feet" and "Swimming" essays (three webbed toes forward; the
// leading edge of the flipper tips down on the downstroke and up on the upstroke, so both push forward).
// Edge of the black head: New Zealand Birds Online "Adelie penguin" and "Emperor penguin" (black head and chin), Penguin World "Rockhopper" (black throat); its curve is drawn by eye after photos on Wikimedia Commons:
// "Hope Bay-2016-Trinity Peninsula-Adélie penguin (Pygoscelis adeliae) 04", "Rockhopper Penguin on Saunders Island (5586446214)", "Gorfou sauteur - Rockhopper Penguin", "Aptenodytes forsteri -Snow Hill Island, Antarctica -adults and juvenile-8".
// By eye, not sourced: proportions, timing and angles, the size of the drawn feathers (real ones are smaller), emperor foot and eye colour, the white and dark edges of the emperor and rockhopper flipper, the feet held back when swimming. The tiny first toe is left out.
//
// Units: about 40 from floor to crown. Body, flippers and feathered legs are one skin, so nothing is stuck on; feet, beak, eyes, tail and crest are parts of their own.

import * as THREE from 'three';
import { smin, smax, segment, outline } from './lib/solidMesh.js';
import { blob, focus, wave } from './lib/quadruped.js';
import { evenSkin, tightBounds } from './lib/evenSkin.js';
import { bumpy } from './lib/bumpy.js';
import { merge } from './lib/sweep.js';
import { ss, mix3, unit, cross, birdSkin, blades, quill, loft, cone, eye, PLUME } from './lib/bird.js';

export const meta = {
  name: 'penguin',
  summary: 'A realistic penguin (emperor, Adelie or crested rockhopper): standing, waddling on the spot, or swimming with beating flippers.',
  tags: ['animal', 'nature'],
  floats: p => p.pose === 'swimming',
  params: {
    color: { type: 'color', default: null, doc: 'dark back colour (default: natural); white and markings stay' },
    kind: { type: 'enum', values: ['emperor', 'adelie', 'rockhopper'], default: 'emperor', doc: 'rockhopper has the yellow crest' },
    pose: { type: 'enum', values: ['standing', 'waddling', 'swimming'], default: 'standing', doc: 'swimming: level, floating' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: {},
};

// neck = height of the head's middle, head = its size, fat = width of the body, tail = length; bill: rings of the upper and the lower half.
export const KINDS = {
  emperor: { id: 0, color: '#23272e', neck: 36.2, head: 1, fat: 1, flip: 15, tail: 4.5, foot: '#1d1b1c', claw: 0x0c0b0b, up: 0x17171a, low: 0xe08a6a, eye: 0x2a1710,
    bill: [[[2.2, 0.1, 0.7, 0.4, 0.9], [3.4, 0.1, 0.62, 0.2, 0.72], [4.8, -0.05, 0.4, 0.16, 0.46], [6.1, -0.4, 0.28, 0.14, 0.3], [7.1, -0.95, 0.16, 0.1, 0.17], [7.5, -1.3, 0.02, 0.02, 0.02]],
      [[2.2, -0.35, 0.2, 0.45, 0.7], [3.4, -0.35, 0.2, 0.42, 0.62], [4.8, -0.42, 0.2, 0.3, 0.42], [6, -0.66, 0.14, 0.2, 0.25], [6.8, -1.02, 0.02, 0.02, 0.02]]] },
  adelie: { id: 1, color: '#16181d', neck: 33.4, head: 1.18, fat: 1.02, flip: 14, tail: 9, foot: '#d9a294', claw: 0x241b19, up: 0x2a1a18, low: 0x4a2620, eye: 0x1a1210,
    bill: [[[3.2, -0.3, 0.75, 0.5, 0.85], [4.5, -0.35, 0.7, 0.3, 0.64], [5.5, -0.5, 0.5, 0.16, 0.43], [6.2, -0.85, 0.3, 0.14, 0.24], [6.5, -1.35, 0.02, 0.02, 0.02]],
      [[3.2, -0.85, 0.2, 0.55, 0.65], [4.5, -0.85, 0.2, 0.46, 0.52], [5.4, -0.92, 0.16, 0.3, 0.33], [6, -1.08, 0.02, 0.02, 0.02]]] },
  rockhopper: { id: 2, color: '#39404a', neck: 32.2, head: 1.26, fat: 1.06, flip: 13.5, tail: 6.5, foot: '#d8a09a', claw: 0x1c1514, up: 0xc9511f, low: 0xb8481c, eye: 0xb3160c,
    bill: [[[2, 0, 0.9, 0.5, 0.95], [3.1, 0, 0.92, 0.3, 0.8], [4.2, -0.15, 0.74, 0.2, 0.6], [5.1, -0.55, 0.46, 0.18, 0.36], [5.6, -1.05, 0.22, 0.12, 0.17], [5.7, -1.45, 0.02, 0.02, 0.02]],
      [[2, -0.6, 0.2, 0.7, 0.8], [3.1, -0.6, 0.2, 0.62, 0.7], [4.2, -0.68, 0.2, 0.46, 0.48], [5, -0.92, 0.02, 0.02, 0.02]]] },
};

const GLSL = kind => `#define KIND ${KINDS[kind].id}
#define FLIP ${KINDS[kind].flip.toFixed(1)}
${PLUME}
// p = the place on the standing bird, the middle of the head at (0, 40, 0) and its size taken out from 35 up; flag.x = 1 on a flipper (drawn where it hangs on the standing bird), 10 and up: feather blades.
void coat(vec3 p, vec2 flag) {
  vec3 white = vec3(0.86, 0.87, 0.87), black = vec3(0.012, 0.013, 0.016);
  if (flag.x > 9.5) {                                                          // tail (10) and crest (11 yellow, 12 black)
    float e = abs(p.y), barb = sin((p.x * flag.y * 5.0 + e * 3.0) * 3.0); gTurn = 0.4;
    if (flag.x > 11.5) lay(black * 1.4, 1.0); else if (flag.x > 10.5) lay(vec3(0.86, 0.6, 0.03) * (0.8 + 0.2 * fract(p.z * 0.37)), 1.0);
    gT *= (0.8 + 0.35 * fract(p.z * 0.618)) * (1.0 - 0.4 * smoothstep(0.7, 1.0, e)) * (1.0 + 0.1 * barb) * (1.0 + 0.5 * (1.0 - smoothstep(0.05, 0.16, e))); return;
  }
  float ang = atan(p.z, -p.x) / 6.2832, dark, round = length(p.xz);
  float n3b = n3(p * 0.9) - 0.5, up = smoothstep(33.0, 36.0, p.y);
  // Rows of short feathers down the body; smaller toward the head. They fade out where they get too small to draw.
  float rows = 1.9, n = 88.0, y = -p.y * rows; vec4 q = plume(ang + 0.5, y, n); float tiny = max(length(fwidth(p)) * rows, length(fwidth(p.xz)) / max(round, 0.5) * n / 6.2832);
  float show = (1.0 - smoothstep(0.3, 0.75, tiny)) * (1.0 - 0.85 * up);
  float jag = (q.y - 0.5) * 0.35 * show;                                       // the border follows the feather tips
  float s = abs(p.z), shoulder = exp(-pow((p.y - 25.5) / 3.2, 2.0));
  float edge = KIND == 0 ? -0.9 + 4.4 * shoulder - 0.8 * smoothstep(12.0, 5.0, p.y) : -1.0 + 1.5 * shoulder;
  // The edge of the black head, over the front of the neck: the emperor's chin hangs down as a rounded bib; on the others the white comes up under the bill and the black runs down the sides of the neck.
  float w = s / max(round, 0.5), throat = KIND == 0 ? 34.1 + 2.8 * w * w : KIND == 1 ? 37.4 - 9.5 * w * w : 34.9 + 1.9 * exp(-pow((w - 0.42) / 0.26, 2.0)) - 8.0 * w * w;         // w = 0 in front, 1 at the side
  float strand = (1.0 - smoothstep(0.1, 0.35, length(fwidth(p)))) * (n3(vec3(ang * 150.0, p.y * 1.1, 3.0)) - 0.5);                       // single feathers, longer than wide
  float side = edge - p.x, top = p.y - throat + (q.y - 0.5) * 0.4 * (1.0 - smoothstep(0.3, 0.75, tiny)) + 0.9 * strand + n3b * 0.5, mixd = max(0.0, 1.0 - abs(side - top) / 2.4);
  dark = smoothstep(-0.12, 0.12, max(side, top) + 0.6 * mixd * mixd - jag - n3b * 0.35);                                                   // the two borders meet in a round bend
#if KIND == 0
  vec2 e = vec2(p.x + 1.0 - 0.28 * (38.0 - p.y), p.y - 36.2); float lobe = length(e / vec2(1.45, 3.6)); // the ear patch
  float patch1 = (1.0 - smoothstep(0.9, 1.04, lobe + jag * 0.3)) * smoothstep(1.2, 2.0, s);
  dark *= 1.0 - patch1;
#endif
  float inner = 0.0, flipT = clamp(flag.x, 0.0, 1.0);
  if (flipT > 0.02) {                                                           // the flipper: dark outside, white inside
    vec3 o = vec3(p.x - 0.2, p.y - 25.2, s - 5.5); float l = dot(o.yz, vec2(-0.8, 0.6)) / FLIP, c = o.x + 1.1 * l * l; inner = smoothstep(0.04, 0.14, -dot(o.yz, vec2(0.6, 0.8))) * smoothstep(0.1, 0.2, l);
    float lead = c - (2.0 - 1.1 * l * l);
    float under = KIND == 0 ? max(smoothstep(0.0, 0.2, lead + 0.25), smoothstep(0.9, 0.93, l)) : max(smoothstep(-0.05, 0.12, lead + 0.35), smoothstep(0.88, 0.91, l));
    float m = smoothstep(0.6, 0.9, flipT); dark = max(dark, smoothstep(0.02, 0.3, flipT) * (1.0 - inner)); dark = mix(dark, mix(1.0, under, inner), m);
    if (KIND > 0) dark *= 1.0 - m * smoothstep(0.0, 0.12, -c - (1.75 - 0.8 * l * l)) * step(l, 0.93) * step(0.2, l);
    if (flipT > 0.5) { q = plume((c + 8.0) / 16.0, l * FLIP * 2.6, 34.0); show = (1.0 - smoothstep(0.3, 0.75, length(fwidth(p)) * 2.6)) * 0.8; }
  }
  lay(white, 1.0 - dark);
#if KIND == 0
  if (flipT < 0.5) {
    lay(mix(vec3(0.9, 0.36, 0.02), vec3(0.93, 0.7, 0.2), smoothstep(37.5, 33.5, p.y)), patch1);
    lay(vec3(0.93, 0.74, 0.3), (1.0 - dark) * (1.0 - patch1) * 0.75 * smoothstep(26.0, 35.0, p.y) * smoothstep(-0.5, 2.5, p.x));
  }
  if (flipT < 0.5) gT *= 1.0 - 0.72 * smoothstep(34.4, 36.4, p.y); else gT *= 0.85;                     // the head is blacker than the back
#elif KIND == 1
  { vec3 d = vec3(p.x - 1.7, p.y - 40.6, s - 2.6); lay(vec3(0.95), step(1.0, s) * (1.0 - smoothstep(0.78, 0.86, length(d.xy)))); }
#else
  { float brow = p.y - (41.6 + 0.16 * (2.0 - p.x)); lay(vec3(0.9, 0.66, 0.05), (1.0 - smoothstep(0.2, 0.34, abs(brow))) * step(1.2, s) * step(-1.6, p.x) * (1.0 - smoothstep(3.0, 3.3, p.x))); }
  if (flipT < 0.5) gT *= 1.0 - 0.45 * smoothstep(34.0, 37.0, p.y);
#endif
  float tipEdge = smoothstep(0.0, 0.3, q.w), amp = mix(0.28, 1.0, dark);
  float tone = 1.0 + show * amp * ((q.z - 0.5) * 0.4 + 0.5 * (q.y - 0.55) - 0.35 * (1.0 - tipEdge));
  gT *= tone; gF *= tone; gBump = show * mix(0.018, 0.045, dark) * tipEdge * q.y + 0.03 * up * n3(p * vec3(5.0, 9.0, 5.0)) * (1.0 - smoothstep(0.1, 0.3, length(fwidth(p))));
}`;

const S0 = [0.2, 25.2, 5.5];                                                   // the shoulder joint (left)
// The flipper as built: d = along it, c = toward its leading edge, n = out of its upper (dark) side.
const plate = swim => { const d = unit(swim ? [-0.12, -0.5, 0.86] : [0, -0.8, 0.6]), n = unit(swim ? [-1, 0, 0] : [0, 0.6, 0.8]), c = unit(cross(d, n)), cc = c[swim ? 1 : 0] < 0 ? c.map(v => -v) : c; return { d, n, c: cc }; };

// Also used by the test: torso and head do not move against each other much, so a flipper point is clear of the body where torso(p) > 0.
export function shape(K, swim, beta) {
  const F = plate(swim), L = K.flip, N = [0, 30, 0], cb = Math.cos(beta), sb = Math.sin(beta), top = K.neck - 30;
  const local = (x, y, z) => { const q = [x - S0[0], y - S0[1], z - S0[2]], dot = v => q[0] * v[0] + q[1] * v[1] + q[2] * v[2]; return [dot(F.d), dot(F.c), dot(F.n)]; };
  const toHead = (x, y, z) => [(x - N[0]) * cb + (y - N[1]) * sb, -(x - N[0]) * sb + (y - N[1]) * cb, z];              // head axes, from the neck joint
  const torso = (x, y, z) => {
    const g = K.fat, a = Math.abs(z);
    let d = smin(blob(x, y, z, [0.5, 13.2, 0], [6.9 * g, 11.2, 7.5 * g]), blob(x, y, z, [0.5, 21.5, 0], [6 * g, 9.6, 6.5 * g]), 5);
    d = smin(d, segment(x, y, z, [0, 24, 0], [0.1, 29.5, 0], 4.7 * g, 3.9), 5);
    d = smin(d, segment(x, y, z, [-4.2, 5.5, 0], [-6.2, 3.6, 0], 2.6, 1), 3);                                          // the rump, where the tail grows
    return swim ? smin(d, segment(x, y, a, [-1, 6, 2.8], [-1.6, 0.6, 3.4], 2.6, 1.5), 2.5) : smin(d, segment(x, y, a, [0.4, 7, 3.3], [0.3, 3.2, 3.4], 3.3, 2.3), 2.2);
  };
  const head = (x, y, z) => {
    const h = toHead(x, y, z), s = K.head, a = h[0] / s, b = (h[1] - top) / s;
    let d = blob(a, b, z / s, [0.1, 0.4, 0], [3.5, 3, 2.95]);
    d = smin(d, segment(a, b, z / s, [1.5, 0.1, 0], [K.id === 1 ? 3.7 : 3, K.id === 1 ? -0.5 : -0.2, 0], 1.9, K.id === 0 ? 0.95 : 1.05), 1.8) * s;
    return smin(d, segment(h[0], h[1], z, [0, -2, 0], [0, top - 0.6, 0], 3.9, 2.7 * s), 3);
  };
  const flipper = (x, y, z) => {
    const [l, c, n] = local(x, y, Math.abs(z)), k = Math.min(1, Math.max(0, l / L)), w = Math.max(0.3, (2.15 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.25))) * Math.sqrt(Math.max(0, 1 - Math.max(0, (k - 0.5) / 0.5) ** 2.6)) + 0.1), th = 0.85 - 0.35 * k, q = c + 1.1 * k * k;
    const e = Math.hypot(q / w, n / th), d = e < 1e-3 ? -th : e * (e - 1) / Math.hypot(q / w / w, n / th / th);
    return l > L ? Math.hypot(Math.max(0, d), l - L) : l < -1 ? Math.hypot(Math.max(0, d), l + 1) : Math.min(d, 8);
  };
  const body = (x, y, z) => smin(torso(x, y, z), head(x, y, z), 2.6);
  return { F, N, L, top, local, toHead, torso, head, body, flipper, all: (x, y, z) => smin(body(x, y, z), flipper(x, y, z), 1.5) };
}

// One webbed foot, the ankle over (0, 0), toes along +x. It is symmetrical, so it serves both sides. Swimming, the ankle is stretched: it runs back along -x into the leg.
const TOES = [-0.44, 0, 0.44].map((a, i) => ({ a, l: i === 1 ? 6.6 : 5.7 }));
const toeAt = ({ a, l }, r, y) => [Math.cos(a) * l * r, y, Math.sin(a) * l * r];
function footShape(swim) {
  const web = outline(THREE, [[-1, 0], [0.6, -1.4], toeAt(TOES[0], 0.97, 0), [4.9, 0, -1.2], toeAt(TOES[1], 0.95, 0), [4.9, 0, 1.2], toeAt(TOES[2], 0.97, 0), [0.6, 1.4]].map(p => p.length === 3 ? [p[0], p[2]] : p), 40);
  return (x, y, z) => {
    let d = smax(web(x, z), Math.abs(y - 0.42) - 0.24, 0.3);
    for (const t of TOES) { d = smin(d, segment(x, y, z, [0, 1, 0], toeAt(t, 0.5, 0.72), 1.05, 0.72), 0.5); d = smin(d, segment(x, y, z, toeAt(t, 0.5, 0.72), toeAt(t, 1, 0.55), 0.72, 0.52), 0.3); }
    d = smin(d, swim ? segment(x, y, z, [0, 1, 0], [-2.4, 1, 0], 1.1, 0.95) : segment(x, y, z, [-0.5, 0.9, 0], [-0.3, 4.6, 0], 1.15, 1.3), 0.8);
    return smax(d, -y, 0.2);
  };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, P0 = plate(false), { kind, pose } = params, K = KINDS[kind], swim = pose === 'swimming', waddle = pose === 'waddling';
  const beta = swim ? 1.32 : 0, A = shape(K, swim, beta), s = K.head, tipOf = k => [0, 1, 2].map(q => S0[q] + A.F.d[q] * A.L * k);
  // Where the middle of the head is: the neck joint plus the height of the head turned by beta (forward for a swimmer lies along the body).
  const H = [A.N[0] - Math.sin(beta) * A.top, A.N[1] + Math.cos(beta) * A.top, 0];
  const spots = [{ c: H, m: 1.45, r: 4 }, ...[1, -1].map(m => { const t = tipOf(0.55); return { c: [t[0], t[1], t[2] * m], m: 2.4, r: 7 }; })];
  const { back } = focus(A.all, spots), skinOf = birdSkin(A.all, {
    lo: [-13, -2, -24], hi: [13, 46, 24], step: 0.98, back,
    canon(p) {
      const l = A.local(p[0], p[1], Math.abs(p[2])), out = ss(0.05, 0.6, A.torso(...p) - A.flipper(...p)) * (A.flipper(...p) < A.head(...p) ? 1 : 0), h = A.toHead(...p), w = ss(-1.5, 1.5, A.torso(...p) - A.head(...p));
      const up = h[1] - A.top, st = [h[0], 30 + h[1], h[2]], big = ss(-6, -2, up);                                   // the head drawn at size 1, its middle at y = 40
      const c = mix3(mix3(p, st, w), [h[0] / s, 40 + up / s, h[2] / s], big * w);
      c[1] = w > 0 ? c[1] + (1 - big * w) * (40 - K.neck) * ss(26, 34, c[1]) : c[1];
      return { c: out > 0 ? mix3(c, S0.map((v, q) => (v + P0.d[q] * l[0] + P0.c[q] * l[1] + P0.n[q] * l[2]) * (q === 2 && p[2] < 0 ? -1 : 1)), out) : c, flag: [out, 0], shade: 1 - 0.22 * ss(6, 1, p[1]) * (swim ? 0 : 1) };
    },
  });
  keep(skinOf.geo);
  const skin = keep(bumpy(ctx.mat.solid(ctx.color(params.color ?? K.color), { rough: 0.62, rim: 0.12 }), 'penguin-' + kind, GLSL(kind))); skin.side = THREE.DoubleSide;
  const group = new THREE.Group(), bodyG = new THREE.Group(), headG = new THREE.Group(), body = new THREE.Mesh(skinOf.geo, skin); body.name = 'skin';
  group.add(bodyG); bodyG.add(body, headG); headG.matrixAutoUpdate = false;
  const plain = (c, rough) => keep(ctx.mat.solid(c, { rough, rim: 0.05, main: false })), mesh = (g, m, name, to) => { const o = new THREE.Mesh(g, m); o.name = name; to.add(o); return o; };

  // Beak, eyes and crest sit on the head, in its own axes (the middle of the head at 0, size 1).
  const beak = new THREE.Group(); beak.position.y = A.top; beak.scale.setScalar(s); headG.add(beak);
  mesh(keep(loft(K.bill[0])), plain(K.up, 0.32), 'beak', beak); mesh(keep(loft(K.bill[1])), plain(K.low, 0.38), 'beak', beak);
  const lid = { value: 0 }, iris = new THREE.Color(K.eye), { ball, mat } = eye(0.68, 'penguin-eye', 'vec3 iris(float r) { return mix(vec3(0.004), uIris, smoothstep(0.4, 0.46, r)); }', { lid, fur: new THREE.Color(0x15171b), more: { uIris: { value: iris } } }, ctx);
  keep(ball); keep(mat);
  let eyeZ = 4; { const e = A.N, at = z => { const a = 1.7 * s, b = A.top + 0.6 * s; return A.body(e[0] + a * Math.cos(beta) - b * Math.sin(beta), e[1] + a * Math.sin(beta) + b * Math.cos(beta), z * s); }; while (at(eyeZ) > 0) eyeZ -= 0.02; }   // on the surface of the head
  for (const m of [1, -1]) { const o = mesh(ball, mat, 'eye', beak); o.position.set(1.7, 0.6, (eyeZ - 0.3) * m); o.rotation.y = -m * 1.2; }
  if (kind === 'rockhopper') {
    const list = [];
    for (const m of [1, -1]) {
      for (let i = 0; i < 16; i++) { const k = i / 15, r = ctx.rng(); list.push({ root: [0, 0], tip: [2.6 + 2.2 * k + r, 0], wide: 0.17, h: 0, cup: 0.3, blunt: 0.1, type: 1, id: i, place: quill([1.2 - 2.6 * k, 1.75 + 0.2 * k, (2.35 + 0.1 * k) * m], [-1.6, 0.75 - 1.1 * ctx.rng(), (0.75 + 0.9 * r) * m], [0, 1, 0.3 * m]), bow: 0 }); }
    }
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 1.9 * Math.sqrt((i + 0.5) / 46), x = -0.5 + Math.cos(a) * r * 1.15, z = Math.sin(a) * r * 0.95; list.push({ root: [0, 0], tip: [1.9 + 1.1 * ctx.rng(), 0], wide: 0.2, h: 0, cup: 0.3, blunt: 0.1, type: 2, id: i, place: quill([x, 3.35 - 0.16 * r * r - 0.5, z], [-1.1 + 0.35 * x, 1.5, 0.5 * z], [1, 0.4, 0]) }); }
    const b = blades(list, [0, 0.35, 0.7, 1]); b.set(); keep(b.geo); mesh(b.geo, skin, 'crest', beak);
  }
  // The tail: 16 stiff feathers in a wedge, the middle ones longest and on top.
  {
    const list = Array.from({ length: 16 }, (_, i) => { const k = (i - 7.5) / 7.5, m = 1 - Math.abs(k); return { root: [0, 0], tip: [K.tail * (0.62 + 0.38 * m) + 2, 0], wide: 0.62, h: 0, blunt: 0.75, cup: 0.15, type: 0, id: i, place: quill([-5.2 - 0.25 * m, 4.7 + 0.35 * m, k * 1.7], swim ? [-0.35, -1, k * 0.42] : [-1, K.id === 1 ? -0.34 : -0.42, k * 0.4], [0.3, 1, 0]) }; });
    const b = blades(list); b.set(); keep(b.geo); mesh(b.geo, skin, 'tail', bodyG);
  }
  // Feet.
  const ff = footShape(swim), fg = evenSkin(ff, { lo: [swim ? -4.2 : -3, -0.6, -4.5], hi: [8.5, 5.4, 4.5], step: 0.4, pull: 0.2 }), fgeo = keep(new THREE.BufferGeometry());
  fgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fg.P.flat().map((v, i) => i % 3 === 1 ? Math.max(0, v) : v)), 3)); fgeo.setIndex(fg.idx); fgeo.computeVertexNormals();
  fgeo.setAttribute('aC', fgeo.attributes.position.clone()); fgeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(fg.P.length * 3).fill(1), 3));
  const fmat = keep(bumpy(ctx.mat.solid(ctx.color(K.foot), { rough: 0.6, rim: 0.06, main: false }), 'penguin-foot', PLUME + `
void coat(vec3 p, vec2 flag) {
  float l = length(p.xz), a = abs(atan(p.z, p.x)), toe = min(a, abs(a - 0.44)) * l, web = smoothstep(0.45, 0.8, toe) * smoothstep(1.5, 3.0, l); gT = vec3(mix(1.0, 0.62, web));
  vec4 q = plume(p.z / 12.0 + 0.5, p.x * 2.2, 20.0); float k = 1.0 - smoothstep(0.2, 0.6, length(fwidth(p)) * 2.2); gT *= 1.0 + k * (0.3 * (q.z - 0.5) - 0.3 * (1.0 - smoothstep(0.0, 0.2, q.w))); gBump = 0.03 * k * smoothstep(0.0, 0.25, q.w);
  gT *= mix(0.55, 1.0, smoothstep(-0.1, 0.5, p.y));
}`));
  const claws = keep(merge(THREE, TOES.map(t => { const a = toeAt(t, 0.97, 0.62), b = toeAt(t, 1.12, 0.6), c = toeAt(t, 1.24, 0.14); return cone([a, b, c], u => 0.36 * (1 - u) ** 0.7 + 0.015, 5, 7); }))), cmat = plain(K.claw, 0.4);
  const feet = [1, -1].map(m => { const g = new THREE.Group(); mesh(fgeo, fmat, 'foot', g); mesh(claws, cmat, 'claw', g); (swim ? bodyG : group).add(g); return { g, m }; });

  // What moves each point of the skin: the flipper (more, the farther out of the body), the head, the foot under it.
  const info = skinOf.P.map(p => {
    const t = A.torso(...p), fl = A.flipper(...p) < A.head(...p) + 1 ? ss(0, 3.2, t) : 0, h = A.toHead(...p);
    return { m: p[2] < 0 ? -1 : 1, fl, h, w: fl > 0 && A.head(...p) > 1 ? 0 : ss(-1, 5, h[1]) * (swim ? ss(-12, -4, p[1] - A.N[1]) : 1), leg: swim ? 0 : ss(7.5, 3, p[1]) * ss(0.4, 2.4, Math.abs(p[2])) };
  });
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), M = new THREE.Matrix4(), B = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(...A.F.d);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  const turn = (q, w, v) => { const a = 2 * Math.acos(Math.min(1, Math.abs(q.w))) * w, l = Math.hypot(q.x, q.y, q.z) || 1, g = (q.w < 0 ? -1 : 1) / l, x = q.x * g, y = q.y * g, z = q.z * g, c = Math.cos(a), n = Math.sin(a), d = (x * v.x + y * v.y + z * v.z) * (1 - c);
    return v.set(v.x * c + (y * v.z - z * v.y) * n + x * d, v.y * c + (z * v.x - x * v.z) * n + y * d, v.z * c + (x * v.y - y * v.x) * n + z * d); };
  const T = 1.2, HEEL = [-0.5, 3.4], OUT = waddle ? 0.1 : -0.3;
  const update = t => {
    const g = t / T * 2 * Math.PI, arms = [new THREE.Quaternion(), new THREE.Quaternion()];
    let yaw = 0, nod = 0, tip = 0;
    bodyG.position.set(0, 0, 0); bodyG.rotation.set(0, 0, 0);
    const shift = [0, 0], push = [[0, 0, 0], [0, 0, 0]];
    if (swim) {
      const f = 2 * Math.PI * t / 1.5, beat = Math.sin(f), vel = Math.cos(f);
      bodyG.rotation.set(0, 0, -Math.PI / 2 + 0.04 + 0.025 * Math.cos(f)); bodyG.position.y = -0.35 * Math.sin(f - 0.35);
      // Up in the water is -x on the bird. A falling flipper tips its leading edge down, a rising one up.
      for (const q of arms) q.setFromAxisAngle(Y, -(0.62 * beat + 0.02)).multiply(Q2.setFromAxisAngle(D, 0.4 * vel));
      yaw = 0.14 * wave(t, 1); nod = 0.03 * wave(t, 2);
      feet.forEach(({ g: o, m }) => { o.position.set(-2.5, -0.9, 3.4 * m); o.rotation.set(0, 0, -1.42 + 0.1 * wave(t, 4, m)); });
    } else if (waddle) {
      // Both feet stay in their places: the body rocks over one while the other lifts.
      const lean = Math.sin(g); tip = 0.13 * lean; yaw = -0.5 * 0.16 * Math.cos(g);
      bodyG.rotation.set(tip, 0.1 * Math.cos(g), 0); bodyG.position.set(0, 0.25 * Math.abs(lean), 0.55 * lean);
      feet.forEach(({ g: o, m }, i) => { const up = Math.max(0, -lean * m), k = ss(0.12, 1, up); shift[i] = k; o.position.set(0.9 * k, 1.5 * k, 3.4 * m); o.rotation.set(0, -0.12 * m, -0.16 * k); });
      arms.forEach((q, i) => { const m = i ? -1 : 1; q.setFromAxisAngle(X, -(OUT + 0.16 * lean * m + 0.05)).multiply(Q2.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.16 * Math.cos(g) * m)); });
      nod = 0.03 * Math.sin(2 * g);
    } else {
      yaw = -0.12 - 0.4 * wave(t, 1) + 0.1 * wave(t, 3, 0.8); nod = 0.05 * wave(t, 2, 1); bodyG.rotation.set(0.012 * wave(t, 2), 0, 0.008 * wave(t, 3));
      feet.forEach(({ g: o, m }) => { o.position.set(0, 0, 3.4 * m); o.rotation.set(0, -0.14 * m, 0); });
      const flick = Math.max(0, wave(t, 1, 0.6)) ** 8; for (const q of arms) q.setFromAxisAngle(X, -(OUT + 0.28 * flick * (1 + 0.25 * wave(t, 12))));
    }
    bodyG.updateMatrix(); B.copy(bodyG.matrix).invert();
    if (!swim) feet.forEach(({ g: o, m }, i) => { V.set(HEEL[0], HEEL[1], 0).applyEuler(o.rotation).add(o.position).applyMatrix4(B); push[i] = [V.x - HEEL[0], V.y - HEEL[1], V.z - 3.4 * m]; });
    const pose = (w, h) => { E.set(-tip * 0.8 * w, yaw * w, nod * w, 'XYZ'); V.set(h[0], h[1], h[2]).applyEuler(E); return [A.N[0] + V.x * cb - V.y * sb, A.N[1] + V.x * sb + V.y * cb, V.z]; };
    skinOf.move((i, p, out) => {
      const { m, fl, h, w, leg } = info[i]; let q = p;
      if (w > 0) q = pose(w, h);
      if (fl > 0) { V.set(q[0] - S0[0], q[1] - S0[1], q[2] * m - S0[2]); turn(arms[m > 0 ? 0 : 1], fl, V); q = [V.x + S0[0], V.y + S0[1], (V.z + S0[2]) * m]; }
      const f = push[m > 0 ? 0 : 1]; for (let k = 0; k < 3; k++) out[k] = q[k] + f[k] * leg;
    });
    E.set(-tip * 0.8, yaw, nod, 'XYZ'); headG.matrix.makeRotationZ(beta).multiply(M.makeRotationFromEuler(E)).setPosition(...A.N); headG.matrixWorldNeedsUpdate = true;
    lid.value = Math.max(0, wave(t, 3, 1.9)) ** 60;
  };
  group.rotation.y = swim ? -0.5 : -0.6;
  const all = new THREE.Group(); all.add(group);
  const bounds = tightBounds(all, update, Array.from({ length: waddle ? 24 : swim ? 48 : 60 }, (_, i) => waddle ? i / 20 : swim ? i / 4 + (i % 12) / 96 : i / 5), 0.1); if (!swim) bounds.min.y = 0;
  return {
    object: all, bounds, update,
    setColor(hex) { ctx.mat.setColor(body, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
