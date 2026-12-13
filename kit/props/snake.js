// A snake: ball python, western diamondback rattlesnake or Indian cobra; sliding along in waves, coiled up, or with its front raised.
// Sources: Wikipedia "Snake scale" (scales overlap like roof tiles, rows offset diagonally, keels, clear spectacle over the eye, no lids),
// "Undulatory locomotion" (every part follows the path of the head and neck), "Ball python", "Western diamondback rattlesnake", "Rattlesnake",
// "Indian cobra" (hood mark: two ocelli joined by a curved line; its shape here after the photos Naja.jpg and Indian_Binocellate_Cobra.JPG on Wikimedia Commons); animals.howstuffworks.com "Snake Anatomy 101" (short, very wide belly scales like the rungs of a ladder); Animal Diversity
// Web "Python regius" (head larger than the neck); livingdesert.org "Ball python" (four lip pits a side); ebsco.com "Western diamondback
// rattlesnake" (upright oval pupils); Young & Kardong 2010, J Exp Biol 213 (ribs spread the hood).
// By eye, not measured: exact proportions, number of scales, the small shapes of the paint, timing. The python's pupil is drawn faint: no good source.
//
// The body is one tube of rings, so nothing is joined on. s = length along the body from the snout, yaw and pitch = where it heads there. Every
// ring stays upright (its back is never rolled over), so the belly is always under it, or in front where the neck stands up.

import * as THREE from 'three';
import { sweep, merge } from './lib/sweep.js';
import { painted, wave } from './lib/quadruped.js';
import { bumpy } from './lib/bumpy.js';

export const meta = {
  name: 'snake',
  summary: 'A realistic snake (python, rattlesnake or cobra): slithering in waves, coiled, or with its front raised. The tongue flicks.',
  tags: ['animal', 'nature'],
  floats: false,
  notes: 'Slithers on the spot toward its head. The cobra always spreads its hood.',
  params: {
    color: { type: 'color', default: null, doc: 'main skin colour (default: natural); markings and belly stay' },
    kind: { type: 'enum', values: ['python', 'rattlesnake', 'cobra'], default: 'python', doc: 'which snake' },
    pose: { type: 'enum', values: ['slithering', 'coiled', 'raised'], default: 'slithering', doc: 'raised = front lifted, alert' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: {},
};

// L length, r thickest half width, H head length, neck half width, N scales round the body, eye [s, height, radius], mouth its length;
// head: rows of [s / H, half width, height above, depth below the middle line, squareness].
const KINDS = {
  python: { color: '#4a2e1a', L: 128, r: 2.5, H: 8.6, neck: 1.5, N: 44, eye: [2.6, 0.52, 0.36], mouth: 6.9, rough: 0.42,
    head: [[0.035, 0.85, 0.5, 0.42, 2.6], [0.12, 1.3, 0.85, 0.72, 2.5], [0.3, 1.62, 1.22, 0.95, 2.4], [0.5, 1.98, 1.45, 1.1, 2.3], [0.7, 2.3, 1.5, 1.2, 2.2], [0.86, 2.2, 1.45, 1.22, 2.1], [1.05, 1.72, 1.4, 1.2, 2], [1.3, 1.5, 1.4, 1.2, 2]] },
  rattlesnake: { color: '#b09a6e', L: 112, r: 2.6, H: 8.2, neck: 1.3, N: 26, eye: [2.55, 0.55, 0.4], mouth: 6.6, rough: 0.68,
    head: [[0.035, 0.85, 0.6, 0.45, 2.6], [0.12, 1.25, 0.95, 0.75, 2.5], [0.3, 1.65, 1.3, 0.95, 2.4], [0.5, 2.3, 1.42, 1.1, 2.2], [0.72, 2.85, 1.4, 1.2, 2.1], [0.86, 2.6, 1.35, 1.2, 2], [1.04, 1.6, 1.25, 1.1, 2], [1.25, 1.3, 1.25, 1.05, 2]] },
  cobra: { color: '#6b4a2c', L: 124, r: 2, H: 7, neck: 1.45, N: 22, eye: [2.3, 0.45, 0.36], mouth: 5.6, rough: 0.4,
    head: [[0.035, 0.75, 0.5, 0.42, 2.4], [0.13, 1.2, 0.85, 0.72, 2.4], [0.33, 1.5, 1.15, 0.92, 2.3], [0.6, 1.75, 1.28, 1.05, 2.2], [0.85, 1.68, 1.25, 1.05, 2.1], [1.05, 1.5, 1.2, 1.05, 2], [1.3, 1.45, 1.2, 1.05, 2]] },
};
const mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const HOOD = { from: 0.4, full: 8, to: 21, w: 5.1 };                  // counted from the back of the head
const hoodAt = (K, s) => K === KINDS.cobra ? ss(K.H + HOOD.from, K.H + HOOD.full, s) * (1 - ss(K.H + HOOD.full, K.H + HOOD.to, s)) : 0;

// [half width, height, depth, squareness] of the body at s.
function shape(K, s) {
  const u = s / K.H, h = K.head, last = h[h.length - 1];
  if (u < h[0][0]) { const k = Math.sqrt(Math.max(0, 1 - (1 - u / h[0][0]) ** 2)); return [h[0][1] * k, h[0][2] * k, h[0][3] * k, h[0][4]]; }
  for (let i = 1; i < h.length; i++) if (u < h[i][0]) {                  // a smooth curve through the rows
    const a = h[i - 1], b = h[i], p = h[Math.max(0, i - 2)], q = h[Math.min(h.length - 1, i + 1)], d = b[0] - a[0], k = (u - a[0]) / d, k2 = k * k, k3 = k2 * k;
    return [1, 2, 3, 4].map(c => { const m0 = (b[c] - p[c]) / (b[0] - p[0]) * d, m1 = (q[c] - a[c]) / (q[0] - a[0]) * d; return (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * b[c] + (k3 - k2) * m1; });
  }
  const neck = last[0] * K.H, left = K.L - s, end = K === KINDS.rattlesnake ? 0.75 : 0.07, tip = Math.min(end, 0.3), g = ss(neck, neck + 12, s);
  const r = mix(K.neck, K.r, ss(neck, 0.4 * K.L, s)) * mix(end / K.r, 1, Math.min(1, left / (0.42 * K.L)) ** 0.75) * Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - left / tip) ** 2));
  return [r, r * mix(last[2] / last[1], 0.96, g), r * mix(last[3] / last[1], 0.84, g), 2];
}

// The paint. p = (scale rows from the snout, angle round the body: 0 = back, +-PI = belly, s); flag = height and side distance from the middle line.
const COAT = `
vec3 scaleAt(vec2 q, out vec2 slope, out vec2 mid) {              // -> (how near its edge, its own shade, the shadow behind the one in front); rows overlap backward
  float i = floor(q.x * 2.0), x = q.x - 0.5 * i + 0.5, o = 0.5 * mod(i - 1.0, 2.0), y = fract(q.y + o) - 0.5, e = length(vec2(y * 2.0, (x - 0.4) / 0.62)), under = 0.0, row = i - 1.0;
  if (e > 1.0) { under = 1.0 - smoothstep(1.0, 1.3, e); row = i; x -= 0.5; o = 0.5 * mod(i, 2.0); y = fract(q.y + o) - 0.5; e = length(vec2(y * 2.0, (x - 0.4) / 0.62)) * step(0.4, x); }
  mid = vec2(0.5 * row + 0.45, floor(q.y + o) + 0.5 - o);
  float lip = smoothstep(0.62, 1.0, e);
  slope = vec2(0.16 - 0.5 * lip * step(0.4, x), -0.75 * sign(y) * lip - 0.5 * y);
#if KIND == 1
  slope.y -= 0.8 * sign(y) * (1.0 - smoothstep(0.1, 0.22, abs(y))) * smoothstep(0.0, 0.2, x);             // the keel
#endif
  return vec3(e, h31(vec3(mid, 3.0)), under);
}
void coat(vec3 p, vec2 flag) {
  float s = p.z, az = abs(flag.y), head = 1.0 - smoothstep(uNose * 0.92, uNose * 1.25, s), around = NCOL / 6.2831853;
  vec2 q = vec2(p.x, p.y * around), slope, mid; gUV = q * uRow;                                           // both in lengths, near enough
  float far = smoothstep(0.35, 0.9, max(fwidth(q.x), fwidth(q.y))), near = 1.0 - far;
  vec3 sc = scaleAt(q, slope, mid);
  vec2 c = mix(vec2(s + (mid.x - p.x) * uRow, mid.y / around), vec2(s, p.y), max(far, 0.8 * head)); float a = abs(c.y);    // the pattern is laid scale by scale
  float belly = smoothstep(BELLY - 0.04, BELLY + 0.04, abs(p.y) - 0.15 * head), wob = n3(vec3(c.x * 0.35, c.y * 1.6, 2.0));
  gT = vec3(0.86 + 0.28 * mix(0.5, sc.y, near) + 0.18 * (n3(vec3(s * 1.4, p.y * 5.0, 1.0)) - 0.5));
  vec3 pale = vec3(0.74, 0.65, 0.48), tone = gT;
#if KIND == 0
  float side = c.y < 0.0 ? 0.0 : 0.37, P = 9.0, k = c.x / P + side, id = floor(k), u = (k - id - 0.5 + 0.2 * (h31(vec3(id * 3.7, side * 9.0, 4.0)) - 0.5)) * P;
  float size = 0.85 + 0.3 * h31(vec3(id, side, 2.0)), b = length(vec2(u / (3.3 * size), (a - 1.42) / 0.8)) + 0.45 * (wob - 0.5);
  float spots = length(vec2((abs(u) - 1.15) / 0.75, (a - 1.3) / 0.22)) + 0.5 * (wob - 0.5), sp = h31(vec3(id, side, 8.0)), body = smoothstep(uNose * 1.15, uNose * 1.6, s);
  float blotch = (1.0 - smoothstep(0.86, 0.96, b)) * body;
  vec3 tan1 = mix(vec3(0.6, 0.38, 0.17), vec3(0.42, 0.24, 0.1), smoothstep(0.0, 0.75, b)); tan1 = mix(tan1, vec3(0.78, 0.6, 0.35), smoothstep(0.7, 0.86, b));
  lay(tan1 * tone, blotch); lay(vec3(0.05, 0.028, 0.016), blotch * (1.0 - smoothstep(0.8, 1.05, spots)) * step(0.25, sp) * 0.9);
  float bu = (fract(c.x / 13.0 + 0.2 * wob) - 0.5) * 13.0, bk = 1.0 - smoothstep(0.8, 1.0, length(vec2(bu / 3.4, c.y / 0.26)) + 0.5 * (wob - 0.5));
  lay(vec3(0.52, 0.32, 0.14) * tone, bk * (1.0 - blotch) * body);
  pale = vec3(0.76, 0.67, 0.5) * (1.0 - 0.82 * smoothstep(0.72, 0.8, n3(vec3(s * 0.55, p.y * 3.0, 9.0))) * (1.0 - head));
#elif KIND == 1
  float tail = smoothstep(uLen - 13.5, uLen - 12.9, c.x), P = 5.2, u = abs(fract(c.x / P) - 0.5) * 2.0, d = u + a / 1.02 + 0.16 * (wob - 0.5), body = smoothstep(uNose * 1.2, uNose * 1.5, s) * (1.0 - tail);
  gT *= 0.9 + 0.35 * smoothstep(0.45, 0.75, n3(vec3(c.x * 1.6, c.y * 6.0, 5.0)));
  lay(vec3(0.83, 0.74, 0.55) * tone, body * (1.0 - smoothstep(1.0, 1.06, d)));                           // pale edge, dark rim, middle
  lay(vec3(0.06, 0.034, 0.018) * tone, body * (1.0 - smoothstep(0.84, 0.9, d)));
  lay(vec3(0.2, 0.12, 0.06) * tone, body * (1.0 - smoothstep(0.5, 0.66, d)));
  lay(vec3(0.2, 0.13, 0.075) * tone, 0.75 * body * (1.0 - smoothstep(0.75, 1.0, length(vec2((abs(fract(c.x / P + 0.5) - 0.5) * P) / 1.1, (a - 1.6) / 0.2)))));
  float band = step(0.5, fract((uLen - c.x) / 2.6)); lay(mix(vec3(0.8, 0.77, 0.7), vec3(0.02, 0.017, 0.015), band), tail);
  float e1 = flag.x - EYEY + 0.3 * (s - EYES);                                                          // the stripes behind and in front of the eye
  lay(vec3(0.16, 0.11, 0.07), head * step(EYES, s) * smoothstep(0.5, 0.9, az) * (1.0 - smoothstep(0.3, 0.42, abs(e1 + 0.05))) * 0.85);
  lay(vec3(0.85, 0.78, 0.62), head * smoothstep(0.5, 0.9, az) * step(EYES - 0.8, s) * max(1.0 - smoothstep(0.09, 0.17, abs(e1 - 0.47)), 1.0 - smoothstep(0.1, 0.18, abs(e1 + 0.57))));
#else
  float spk = smoothstep(0.78, 0.86, h31(vec3(mid, 7.0))) * near * (1.0 - head); lay(vec3(0.75, 0.62, 0.4), 0.32 * spk);
  gT *= 1.0 - 0.28 * smoothstep(0.4, 0.8, sin(c.x * 1.15 + wob)) * smoothstep(uNose + 24.0, uNose + 28.0, s);
  vec2 m = vec2(s - uNose - 7.2, az), o = m - vec2(-1.1, 1.45); o = vec2(o.x * 0.97 + o.y * 0.24, o.y * 0.97 - o.x * 0.24) / vec2(1.1, 0.56);     // the spectacle mark: a narrow U, each arm ending in a small long loop that leans outward
  float loop = length(o), ring = abs(loop - 1.0) * loop / max(0.01, length(o / vec2(1.1, 0.56))), bow = abs(m.x - 3.2 + 4.2 * az * az * az) / length(vec2(1.0, 12.6 * az * az)) + 9.0 * step(m.x, -0.7), line1 = min(ring, bow), back = 1.0 - smoothstep(1.35, 1.5, abs(p.y));
  lay(vec3(0.035, 0.022, 0.015), back * max(1.0 - smoothstep(0.3, 0.44, line1), 0.55 * (1.0 - smoothstep(0.9, 1.0, loop)))); lay(vec3(0.72, 0.6, 0.4) * tone, back * (1.0 - smoothstep(0.1, 0.18, line1)));
  float thr = s - uNose, bands = max(smoothstep(8.6, 8.9, thr) * (1.0 - smoothstep(11.4, 11.7, thr)), smoothstep(14.4, 14.7, thr) * (1.0 - smoothstep(17.4, 17.7, thr)));
  pale = mix(mix(vec3(0.78, 0.66, 0.4), vec3(0.6, 0.46, 0.29), smoothstep(18.0, 40.0, thr)), vec3(0.09, 0.055, 0.035), bands * 0.93);
#endif
  float bx = fract(p.x), blip = smoothstep(0.86, 0.99, bx);                                              // the wide belly scales, one row, each overlapping the next
  lay(pale * (0.94 + 0.1 * bx), belly);
  vec2 bslope = vec2(0.14 - blip, 0.0);
  lay(pale * 0.92, LIPK * head * smoothstep(-0.25, 0.1, MOUTH(s) + LIPH - flag.x) * (1.0 - smoothstep(GAPE - 0.5, GAPE + 2.0, s)));
  float line = max(smoothstep(0.8, 1.0, sc.x) * 0.5, sc.z * 0.75) * mix(near, 0.3, far) * mix(1.0, HEADSC, head);            // darker between the scales; plain at the very tip of the snout
  float tipK = smoothstep(0.5, 1.7, s); line *= tipK;
  line = mix(line, (blip + 1.0 - smoothstep(0.0, 0.1, bx)) * 0.4 * near, belly);
  gGrad = mix(slope * mix(1.0, HEADSC, head), bslope, belly) * near * tipK;
  // The head: the mouth line, lip scales, nostrils, pits and the skin round the eyes.
  float md = flag.x - MOUTH(s), gape = head * (1.0 - smoothstep(GAPE, GAPE + 0.4, s)), mouth = gape * (1.0 - smoothstep(0.03, 0.1, abs(md)));
  float lab = gape * step(abs(md), 0.42) * step(0.35, s), cut = abs(fract(s / LAB + 0.5 * step(md, 0.0)) - 0.5) * LAB, rim = max(1.0 - smoothstep(0.02, 0.07, 0.5 * LAB - cut), 1.0 - smoothstep(0.02, 0.07, abs(abs(md) - 0.4)));
  line = max(line * (1.0 - lab), rim * lab * 0.55 * near); gGrad *= 1.0 - lab;
#if KIND == 2
  float pl = min(min(abs(s - 1.25), abs(s - 2.15 - 0.25 * az)), min(abs(s - 4.1 + 0.3 * az), abs(s - 5.9 + 0.6 * az))), between = step(0.95, abs(s - 3.1)), seam = az + 10.0 * (1.0 - between), brow = abs(az - 0.62) + 10.0 * between;
  line = max(line, head * step(0.35, flag.x) * near * 0.5 * (1.0 - smoothstep(0.02, 0.08, min(min(pl, seam), brow))) * step(s, 6.0));   // the large plates on top
#endif
  float hole = length(vec2(s - NOSE.x, (flag.x - NOSE.y) * 1.3)) / NOSE.z, off = head * step(0.25, az), eye = length(vec2(s - EYES, flag.x - EYEY)) / EYER;
  line = max(line, off * near * 0.6 * smoothstep(1.0, 1.1, eye) * (1.0 - smoothstep(1.2, 1.3, eye))); gGrad *= 1.0 - off * (1.0 - smoothstep(1.3, 1.5, eye));
  gT *= 1.0 - line; gF *= 1.0 - line;
  float dark = max(mouth * 0.92, off * max(1.0 - smoothstep(0.75, 1.05, hole), 0.85 * (1.0 - smoothstep(0.95, 1.12, eye))));
#if KIND == 0
  dark = max(dark, gape * step(0.5, s) * step(s, 0.5 + 4.0 * LAB) * (1.0 - smoothstep(0.08, 0.13, length(vec2((fract(s / LAB + 0.5) - 0.5) * LAB, md - 0.22)))));
#elif KIND == 1
  dark = max(dark, off * (1.0 - smoothstep(0.17, 0.25, length(vec2(s - 1.75, flag.x - 0.22)))));
#endif
  lay(vec3(0.016, 0.01, 0.008), dark);
}`;
// Numbers of each kind put into the paint (they are part of its text, so the kind is in the shader's key).
const DEFS = {
  python: { KIND: 0, BELLY: '2.55', LIPH: '0.16', LIPK: '0.5', HEADSC: '0.55', LAB: '0.62', NOSE: 'vec3(0.62, 0.3, 0.16)' },
  rattlesnake: { KIND: 1, BELLY: '2.45', LIPH: '0.1', LIPK: '0.45', HEADSC: '0.8', LAB: '0.5', NOSE: 'vec3(0.6, 0.35, 0.17)' },
  cobra: { KIND: 2, BELLY: '2.4', LIPH: '0.2', LIPK: '0.5', HEADSC: '0.0', LAB: '0.75', NOSE: 'vec3(0.75, 0.3, 0.19)' },
};
const IRIS = {
  python: 'vec3 iris(vec2 q) { return mix(vec3(0.07, 0.04, 0.025), vec3(0.006), 1.0 - smoothstep(-0.05, 0.05, length(q * vec2(1.6, 1.0)) - 0.6)); }',
  rattlesnake: 'vec3 iris(vec2 q) { vec3 c = mix(vec3(0.5, 0.36, 0.15), vec3(0.22, 0.14, 0.06), n3(vec3(q * 7.0, 2.0))); return mix(c, vec3(0.005), 1.0 - smoothstep(-0.03, 0.03, length(q * vec2(4.2, 1.15)) - 0.82)); }',
  cobra: 'vec3 iris(vec2 q) { return mix(vec3(0.2, 0.1, 0.04), vec3(0.005), 1.0 - smoothstep(-0.03, 0.03, length(q) - 0.56)); }',
};

// Where the rings are: close together on the head and at the tail's tip.
function rings(K, n) {
  const out = [], head = 36, H = K.head[K.head.length - 1][0] * K.H, m = n - head - 6;
  for (let i = 0; i < head; i++) out.push(H * (i / head) ** 1.6);
  for (let i = 0; i <= m; i++) out.push(H + (K.L - 0.6 - H) * (i / m) ** 1.08);
  for (const d of [0.4, 0.22, 0.09, 0.02, 0]) out.push(K.L - d);
  return out;
}

// Positions from headings: starts at ring "from" at the given place and goes both ways. P[0] is the snout.
function walk(S, yaw, pitch, from, at) {
  const n = S.length, P = new Array(n); P[from] = at.slice();
  const step = i => { const y = (yaw[i] + yaw[i + 1]) / 2, p = (pitch[i] + pitch[i + 1]) / 2, d = S[i + 1] - S[i]; return [Math.cos(p) * Math.cos(y) * d, Math.sin(p) * d, Math.cos(p) * Math.sin(y) * d]; };
  for (let i = from - 1; i >= 0; i--) { const d = step(i); P[i] = P[i + 1].map((v, q) => v + d[q]); }
  for (let i = from + 1; i < n; i++) { const d = step(i - 1); P[i] = P[i - 1].map((v, q) => v - d[q]); }
  return P;
}

const depth = (size, i) => size[Math.min(i, size.length - 6)][2];                  // from the middle line down to the belly; level where the tail's tip is rounded off
// Heights of a coil laid down from the tail on: each part rests on the floor or on what lies there already.
function laid(S, P, size, first, last) {
  const base = size.map((z, i) => depth(size, i)), y = base.slice(), win = 3.2;
  for (let round = 0; round < 7; round++) {
    const up = base.slice();
    for (let i = last; i >= first; i--) for (let j = i + 1; j <= last; j++) {
      if (S[j] - S[i] < 11) continue;
      const d = Math.hypot(P[i][0] - P[j][0], P[i][2] - P[j][2]) / (size[i][0] + size[j][0]); if (d >= 1) continue;
      up[i] = Math.max(up[i], y[j] + (size[j][1] + size[i][2]) * Math.sqrt(1 - d * d));
    }
    const lift = S.map((s, i) => { let m = 0; for (let j = first; j <= last; j++) if (Math.abs(S[j] - s) < win) m = Math.max(m, up[j] - base[j]); return m; });
    for (let i = first; i <= last; i++) { let sum = 0, n = 0; for (let j = first; j <= last; j++) { const k = 1 - Math.abs(S[j] - S[i]) / win; if (k > 0) { const g = k * (S[Math.min(S.length - 1, j + 1)] - S[Math.max(0, j - 1)]); sum += g * lift[j]; n += g; } } y[i] = base[i] + sum / n; }
  }
  return y;
}

// [s, value] points joined smoothly.
const curve = pts => s => { if (s <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (s < pts[i][0]) return mix(pts[i - 1][1], pts[i][1], ss(pts[i - 1][0], pts[i][0], s)); return pts[pts.length - 1][1]; };

const T = 3;                                                                        // seconds for one whole wave to pass
function slither(K, S, size) {
  const W = K.L / 2.4, A = 1.18, M = 600, X = [0], Z = [0], cobra = K === KINDS.cobra;       // the path on the floor: its heading swings like a sine
  for (let i = 0; i < M; i++) { const h = A * Math.sin(2 * Math.PI * (i + 0.5) / M); X.push(X[i] + Math.cos(h) * W / M); Z.push(Z[i] + Math.sin(h) * W / M); }
  const on = sig => { const u = sig / W, n = Math.floor(u), k = (u - n) * M, i = Math.min(M - 1, Math.floor(k)); return [n * X[M] + mix(X[i], X[i + 1], k - i), mix(Z[i], Z[i + 1], k - i)]; };
  const free = K.H + (cobra ? 25 : 13), from = S.findIndex(s => s > free), lift = curve(cobra ? [[K.H * 1.1, 0.02], [K.H + 8, 1.0], [K.H + 12, 1.12], [K.H + 24, 0]] : [[K.H * 0.9, 0], [K.H + 3, 0.16], [K.H + 10, 0]]);
  return t => {
    const go = t / T * W, back = t / T * X[M], yaw = S.map(s => A * Math.sin(2 * Math.PI * (go - s) / W) * mix(cobra ? 0.12 : 0.3, 1, ss(K.H * 0.9, free, s)));   // the head looks ahead, the neck makes the path
    const [x0, z0] = on(go - S[from]), P = walk(S, yaw, S.map(lift), from, [x0 - back, size[from][2], z0]);
    for (let i = from; i < S.length; i++) { const [x, z] = on(go - S[i]); P[i] = [x - back, depth(size, i), z]; }
    if (!cobra) for (let i = 0; i < from; i++) P[i][1] += size[i][2] - size[from][2];
    if (K === KINDS.rattlesnake) for (let i = from; i < S.length; i++) P[i][1] += 1.9 * Math.max(0, (S[i] - K.L + 10) / 10) ** 2;       // the rattle is carried off the ground
    return { P, yaw };
  };
}

// bend: [s, how sharply it turns there (1 / radius)], rise: [s, pitch], up: where the raised part starts, side: how far the head looks round.
const COILS = {
  python: { coiled: { bend: [[9, 0], [17, 0.1], [26, 0.19], [40, 0.165], [62, 0.14], [84, 0.118], [128, 0.112]], up: 16, rise: [[8.6, -0.02], [12, 0.24], [16, 0.01]], side: 0.16 },
    raised: { bend: [[30, 0], [44, 0.13], [58, 0.15], [86, 0.125], [128, 0.115]], up: 40, rise: [[9, -0.02], [15, 0.75], [20, 1.75], [25, 1.5], [33, 0.85], [40, 0]], side: 0.22 } },
  rattlesnake: { coiled: { bend: [[9, 0], [16, 0.1], [25, 0.19], [38, 0.16], [60, 0.135], [80, 0.12], [94, 0.11], [100, 0.04], [112, 0]], up: 15, rise: [[8.2, -0.02], [10.5, 0.36], [13.5, 0.3], [15, 0.12]], side: 0.16 },
    raised: { bend: [[30, 0], [42, 0.14], [56, 0.155], [78, 0.13], [93, 0.115], [100, 0.04], [112, 0]], up: 39, rise: [[8.6, -0.04], [14, 0.7], [19, 1.95], [24, 1.7], [32, 0.85], [39, 0]], side: 0.3 } },
  cobra: { coiled: { bend: [[26, 0], [36, 0.12], [46, 0.21], [62, 0.175], [84, 0.15], [124, 0.135]], up: 36, rise: [[7.4, -0.06], [13, 1.25], [18, 1.42], [26, 1.0], [36, 0]], side: 0.1 },
    raised: { bend: [[34, 0], [48, 0.11], [62, 0.16], [90, 0.135], [124, 0.115]], up: 47, rise: [[7.4, -0.08], [13, 1.4], [20, 1.55], [35, 1.25], [47, 0]], side: 0.12 } },
};
function coil(K, name, pose, S, size) {
  const C = COILS[name][pose], bend = curve(C.bend), rise = curve(C.rise), n = S.length, turn = new Array(n).fill(0), from = S.findIndex(s => s >= C.up), rattler = name === 'rattlesnake';
  for (let i = 1; i < n; i++) turn[i] = turn[i - 1] - bend((S[i] + S[i - 1]) / 2) * (S[i] - S[i - 1]);
  const tip = rattler ? S.findIndex(s => s > K.L - 9) : n - 1, flat = walk(S, turn, S.map(s => (rattler ? -1.35 * ss(K.L - 9, K.L - 3, s) : 0)), from, [0, 0, 0]), y = laid(S, flat, size, from, tip);      // the rattlesnake's tail stands up
  for (let i = tip + 1; i < n; i++) y[i] = y[tip] + flat[i][1] - flat[tip][1] + (rattler ? 0 : size[i][2] - size[tip][2]);
  const mid = [0, 2].map(q => flat.slice(from).reduce((a, p) => a + p[q], 0) / (n - from)), rest = flat.map((p, i) => [p[0] - mid[0], y[i], p[2] - mid[1]]);
  const start = Math.atan2(y[from] - y[from + 3], S[from + 3] - S[from]);
  return t => {
    const yaw = S.map((s, i) => turn[i] + (i < from ? C.side * wave(t, 1, 0.6) * (1 - ss(K.H, C.up, s)) + 0.35 * C.side * wave(t, 3) * Math.sin(Math.PI * ss(K.H, C.up, s)) : 0));
    const pitch = S.map((s, i) => (i < from ? rise(s) + start * ss(C.up - 6, C.up, s) + 0.035 * wave(t, 2, 1) * Math.sin(Math.PI * ss(K.H, C.up, s)) : 0));
    const P = walk(S, yaw, pitch, from, rest[from]);
    for (let i = from; i < n; i++) P[i] = rest[i].slice();
    if (rattler) for (let i = tip; i < n; i++) { const q = 0.5 * ((S[i] - S[tip]) / (K.L - S[tip])) ** 2 * Math.sin(2 * Math.PI * 9 * t); P[i][0] -= Math.sin(turn[i]) * q; P[i][2] += Math.cos(turn[i]) * q; }
    return { P, yaw };
  };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, pose } = params, K = KINDS[kind], NR = 28, col = NR + 1, S = rings(K, kind === 'cobra' ? 236 : 226), n = S.length, size = S.map(s => shape(K, s));
  const move = pose === 'slithering' ? slither(K, S, size) : coil(K, kind, pose, S, size);

  // One skin: rings of NR + 1 points, the first and last at the middle of the belly. flat = each point's place in its own ring.
  const pos = new Float32Array(n * col * 3), nor = new Float32Array(pos.length), aC = new Float32Array(pos.length), aS = new Float32Array(pos.length), idx = [], flat = [];
  let q = 0;
  for (let i = 0; i < n; i++) {
    const [w, up, down, p] = size[i], s = S[i], hood = hoodAt(K, s), W = mix(w, HOOD.w, hood), brow = Math.exp(-(((s - K.eye[0] - 0.1) / 1.05) ** 2)) * (kind === 'rattlesnake' ? 0.26 : 0.14);
    if (i) q += (s - S[i - 1]) / Math.max(0.16, 2 * Math.PI * Math.max(w, 0.3) / K.N * mix(1.12, 0.62, 1 - ss(K.H * 0.8, K.H * 1.4, s)));      // scales as long as they are wide, smaller on the head
    for (let j = 0; j <= NR; j++) {
      const f = (j / NR * 2 - 1) * Math.PI, c = Math.cos(f), v = Math.sin(f), sq = x => Math.sign(x) * Math.abs(x) ** (2 / p), k = 3 * (i * col + j);
      let z = W * sq(v), h = (c > 0 ? up : down) * sq(c);
      if (hood) h = h * mix(1, 0.34 + 0.66 * Math.exp(-((z / (w * 0.95)) ** 2)), hood) - hood * 0.15 * z * z / HOOD.w;                        // flat, and bent a little forward at the sides
      if (c > 0) { const b = brow * Math.exp(-(((Math.abs(f) - 0.86) / 0.3) ** 2)); h += 0.8 * b; z += 0.7 * b * Math.sign(v); }
      flat.push([h, z]); aC.set([q, f, s], k); aS.set([1 - 0.3 * ss(1.7, 2.6, Math.abs(f)), h, z], k);
      if (i < n - 1 && j < NR) { const a = i * col + j, b = a + col; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const geo = keep(new THREE.BufferGeometry()); geo.setIndex(idx);
  for (const [name, a] of [['position', pos], ['normal', nor], ['aC', aC], ['aS', aS]]) geo.setAttribute(name, new THREE.BufferAttribute(a, 3));
  const defs = { ...DEFS[kind], NCOL: K.N.toFixed(1), EYES: K.eye[0].toFixed(3), EYEY: K.eye[1].toFixed(3), EYER: K.eye[2].toFixed(3), GAPE: K.mouth.toFixed(2), 'MOUTH(s)': '(-0.12 - 0.02 * (s) - 0.18 * smoothstep(0.55, 1.0, (s) / GAPE))' };
  const skin = keep(bumpy(ctx.mat.solid(ctx.color(params.color ?? K.color), { rough: K.rough, rim: 0.16 }), 'snake-' + kind, Object.entries(defs).map(([k, v]) => `#define ${k} ${v}\n`).join('') + COAT,
    { uRow: { value: 2 * Math.PI * K.r / K.N }, uNose: { value: K.H }, uLen: { value: K.L } }));
  const group = new THREE.Group(), body = new THREE.Mesh(geo, skin); group.add(body);

  // What sits on the head: eyes under their clear scale, and the tongue.
  const head = new THREE.Group(); head.name = 'head'; head.matrixAutoUpdate = false; group.add(head);
  const [es, ey, er] = K.eye, at = size[S.findIndex(s => s >= es)], ez = at[0] * (1 - (ey / at[1]) ** at[3]) ** (1 / at[3]);
  const ball = keep(new THREE.SphereGeometry(er * 1.06, 18, 12)); ball.rotateX(Math.PI / 2); ball.setAttribute('aC', ball.attributes.position.clone()); ball.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
  const glass = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.3, rim: 0.05, main: false }), 'snake-eye-' + kind, IRIS[kind] + `
void coat(vec3 p, vec2 flag) { vec2 q = p.xy / uSize; lay(iris(q / 0.86) * (1.0 - smoothstep(0.72, 0.95, length(q))), 1.0); lay(vec3(1.0), 0.9 * (1.0 - smoothstep(0.07, 0.13, length(q - vec2(0.24, 0.3))))); gWet = 1.0; }`, { uSize: { value: er * 1.06 } }));
  for (const s of [1, -1]) { const e = new THREE.Mesh(ball, glass); e.position.set(-es, ey, s * (ez - er * 0.74)); e.rotation.set(-0.22, s > 0 ? 0.42 : Math.PI - 0.42, 0, 'YXZ'); head.add(e); }
  const tines = [1, -1].map(() => sweep(THREE, 12, 5, u => 0.15 * (1 - 0.55 * u) * Math.sqrt(Math.max(0, 1 - u ** 12)))), tongue = keep(ctx.mat.solid(0x3a1216, { rough: 0.35, rim: 0.2, main: false }));
  for (const x of tines) { keep(x.geo); head.add(new THREE.Mesh(x.geo, tongue)); }

  // The rattle: hollow rings of horn, one after the other, held by the end of the tail.
  let rattle = null;
  if (kind === 'rattlesnake') {
    rattle = new THREE.Group(); rattle.name = 'rattle'; rattle.matrixAutoUpdate = false; group.add(rattle);
    rattle.add(new THREE.Mesh(keep(merge(THREE, Array.from({ length: 9 }, (_, i) => {
      const r = 1.02 - 0.055 * i, g = new THREE.SphereGeometry(1, 12, 6), a = g.attributes.position; g.scale(0.56, r * 1.12, r * 0.72);
      for (let j = 0; j < a.count; j++) { const pinch = 1 - 0.14 * Math.exp(-((a.getX(j) / 0.12) ** 2)); a.setY(j, a.getY(j) * pinch); a.setZ(j, a.getZ(j) * pinch); }
      g.computeVertexNormals(); g.translate(-0.1 - 0.78 * i, 0, 0); return g;
    }))), keep(ctx.mat.solid(0xa98d5d, { rough: 0.5, rim: 0.25, main: false }))));
  }

  // Tv forward, Bv to the side (always level), Nv = the back.
  const Tv = new THREE.Vector3(), Bv = new THREE.Vector3(), Nv = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), jaw = S.findIndex(s => s > K.H * 0.8);
  const axes = (P, yaw, i, j, k) => { Tv.set(P[i][0] - P[j][0], P[i][1] - P[j][1], P[i][2] - P[j][2]).normalize(); Bv.set(-Math.sin(yaw[k]), 0, Math.cos(yaw[k])); Bv.addScaledVector(Tv, -Bv.dot(Tv)).normalize(); Nv.crossVectors(Bv, Tv); };
  const update = t => {
    const { P, yaw } = move(t), puff = 0.012 * wave(t, 4);
    for (let i = 0; i < n; i++) {
      if (i < jaw) axes(P, yaw, 0, jaw, 0); else axes(P, yaw, i - 1, Math.min(n - 1, i + 1), i);        // the head is stiff
      const breath = 1 + puff * ss(K.H * 2, K.L * 0.4, S[i]) * (1 - ss(K.L * 0.6, K.L * 0.85, S[i]));
      for (let j = 0; j < col; j++) {
        const k = 3 * (i * col + j), [h0, z0] = flat[i * col + j], h = h0 > 0 ? h0 * breath : h0, z = z0 * breath;
        pos[k] = P[i][0] + Nv.x * h + Bv.x * z; pos[k + 1] = P[i][1] + Nv.y * h + Bv.y * z; pos[k + 2] = P[i][2] + Nv.z * h + Bv.z * z;
      }
    }
    for (let i = 1; i < n - 1; i++) for (let j = 0; j < col; j++) {
      const id = (a, b) => 3 * (a * col + b), l = id(i, j ? j - 1 : NR - 1), r = id(i, j < NR ? j + 1 : 1), u = id(i - 1, j), d = id(i + 1, j);
      A.set(pos[r] - pos[l], pos[r + 1] - pos[l + 1], pos[r + 2] - pos[l + 2]); B.set(pos[d] - pos[u], pos[d + 1] - pos[u + 1], pos[d + 2] - pos[u + 2]); B.cross(A).normalize().toArray(nor, id(i, j));
    }
    axes(P, yaw, n - 9, n - 1, n - 1); for (let j = 0; j < col; j++) A.copy(Tv).negate().toArray(nor, 3 * ((n - 1) * col + j));
    if (rattle) rattle.matrix.makeBasis(Tv, Nv, Bv).setPosition(...P[n - 1]);
    axes(P, yaw, 0, jaw, 0); for (let j = 0; j < col; j++) Tv.toArray(nor, 3 * j);
    head.matrix.makeBasis(Tv, Nv, Bv).setPosition(...P[0]);
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
    // Every 3 s the tongue comes out, waves up and down and goes in again. Near the floor it swings down only as far as there is room.
    const c = ((t % 3) + 3) % 3, out = ss(0.5, 0.68, c) * (1 - ss(1.5, 1.68, c)), wag = Math.sin((c - 0.5) * 2 * Math.PI * 2.6), reach = 3.6 * out, swing = wag * (wag < 0 ? Math.min(0.16 * reach, Math.max(0, P[0][1] + Tv.y * (reach - 0.35) - 0.16 * Nv.y - 0.12)) : 0.16 * reach);
    tines.forEach((x, i) => x.set(u => [-0.9 + u * (0.55 + reach), -0.16 + swing * u * u, (i ? -1 : 1) * (0.035 + 0.5 * out * (Math.max(0, u - 0.6) / 0.4) ** 1.3)]));
  };

  group.rotation.y = pose === 'slithering' ? -0.7 : -0.75;                                       // turned so the head comes toward the viewer
  const all = new THREE.Group(); all.add(group);                                                 // the box is measured round the turned snake
  const bounds = new THREE.Box3(); for (let i = 0; i < 48; i++) { update(i / 4 + (i % 5) / 23); bounds.expandByObject(all, true); }
  update(0); bounds.expandByScalar(0.3); bounds.min.y = 0;
  return {
    object: all, bounds, update,
    setColor(hex) { ctx.mat.setColor(body, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
