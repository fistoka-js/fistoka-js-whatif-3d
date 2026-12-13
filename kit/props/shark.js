// shark: a great white, a great hammerhead or a whale shark, swimming on the spot. One skin for the body; the fins wear the same material and grow out of it in a smooth curve.
// Units: the shark is 100 long; x = forward (the snout is at 50), y = up, z = the shark's left (+) and right (-).
// Sources: Florida Museum species profiles. White shark: conical snout, long gill slits that do not go round the head, first dorsal large and above the inner edge of the pectoral fins, second dorsal and anal fin tiny,
// crescent tail with one keel, sharp line between dark back and white belly, large erect triangular teeth, narrower below. Great hammerhead: nearly straight front edge with a shallow notch in the middle, very tall pointed
// first dorsal, pelvic fins hollow behind, anal fin deeply notched, uneven tail. Whale shark: broad flat head, very wide mouth nearly at the tip, small eyes on the sides, nostrils at both sides of the upper jaw, very large
// gill slits, first dorsal far back and much larger than the second, checkerboard of light spots and stripes, white belly. Wikipedia "Great white shark" (blue-grey back, blue iris, black tips under the pectorals),
// "Great hammerhead" (head 23 to 27% of the length), "Hammerhead shark" (an eye on each end of the head, small mouth under it), "Whale shark" (five pairs of gills, three ridges on each side, larger upper tail lobe, teeth tiny),
// "Shark anatomy" (five gill slits on most sharks, about three rows of teeth); Paradise Valley lab page on the dogfish (nostrils under the snout, in front of the jaws); studies of leopard sharks (the tail swings wider than the front).
// By eye, not sourced: exact proportions, number of teeth drawn, swimming speed and wave, bending of the fins, the hammerhead's nostril place and the eye colour of hammerhead and whale shark. The whale shark's teeth are left out (too small to see).

import * as THREE from 'three';
import { smin, smax, openness } from './lib/solidMesh.js';
import { blob, painted, focus } from './lib/quadruped.js';
import { evenSkin, tightBounds, bumpy } from './lib/evenSkin.js';

export const meta = {
  name: 'shark',
  summary: 'A realistic swimming shark: great white, hammerhead or whale shark, with its mouth closed or open.',
  tags: ['animal', 'nature', 'water'],
  floats: true,
  params: {
    color: { type: 'color', default: '#66737d', doc: 'colour of the back; the belly stays pale' },
    kind: { type: 'enum', values: ['great_white', 'hammerhead', 'whale_shark'], default: 'great_white', doc: 'whale_shark: spotted, wide front mouth' },
    mouth_open: { type: 'bool', default: false, doc: 'open mouth; shows the teeth' },
  },
  animatable: {},
};

const lerp = (a, b, k) => a + (b - a) * k, clamp01 = k => Math.min(1, Math.max(0, k)), ease = k => { k = clamp01(k); return k * k * (3 - 2 * k); };
// A smooth curve through rows [place, value, value, ...], places falling or rising.
function table(rows) {
  const r = rows[0][0] < rows[rows.length - 1][0] ? rows : rows.slice().reverse(), n = r.length - 1;
  return x => {
    let i = 0; while (i < n - 1 && x > r[i + 1][0]) i++;
    const a = r[i], b = r[i + 1], p = r[Math.max(0, i - 1)], q = r[Math.min(n, i + 2)], h = b[0] - a[0], k = clamp01((x - a[0]) / h);
    return a.slice(1).map((v, j) => { const c = j + 1, m0 = i ? (b[c] - p[c]) / (b[0] - p[0]) * h : b[c] - v, m1 = i < n - 1 ? (q[c] - v) / (q[0] - a[0]) * h : b[c] - v; return (2 * k ** 3 - 3 * k * k + 1) * v + (k ** 3 - 2 * k * k + k) * m0 + (3 * k * k - 2 * k ** 3) * b[c] + (k ** 3 - k * k) * m1; });
  };
}

// body: [x, top, bottom, half width]; nose = how long the rounding of the front is. Fins: base = [front, back] is in edge, whose rows are [share of the height, front edge, back edge];
// from = height of the root's start inside the body, dir = [up, out]. jaw: hinge x, reach forward, half width, height of the roof at the hinge and at the front, how far it opens.
const KINDS = {
  great_white: {
    nose: 2.6, body: [[50, 2.2, 0.2, 1], [47.5, 3.6, -0.9, 2.2], [44, 5.4, -2.7, 4], [38, 7.6, -5.5, 6.2], [30, 9.8, -8.2, 8.2], [20, 11.2, -10, 9.3], [8, 10.6, -10, 9], [-6, 8.3, -8, 7.2], [-20, 5.2, -5.2, 4.6], [-32, 2.6, -2.6, 2.4], [-38, 1.5, -1.5, 1.3], [-41, 1.1, -1.1, 0.55], [-43.5, 0.6, -0.6, 0.08]],
    fins: [
      { name: 'dorsal', dir: [1, 0], from: 2, high: 11.5, thick: 0.1, edge: [[0, 19, 7], [0.1, 17.6, 5.4], [0.25, 15.6, 6.6], [0.5, 12.2, 6.3], [0.8, 7.9, 4.6], [1, 4.6, 3]] },
      { name: 'pectoral', dir: [-0.42, 0.9], from: -4.5, high: 21, thick: 0.1, edge: [[0, 23, 13.5], [0.1, 21.8, 11.6], [0.3, 18.6, 11], [0.6, 13, 7.6], [0.85, 7.6, 4.4], [1, 3.6, 2.2]] },
      { name: 'pelvic', dir: [-0.75, 0.66], from: -3, high: 4.6, thick: 0.09, edge: [[0, -9, -14], [0.3, -10.4, -15.4], [0.7, -12.6, -15.6], [1, -14.6, -15.8]] },
      { name: 'dorsal2', dir: [1, 0], from: 1, high: 1.9, thick: 0.1, edge: [[0, -22, -24.6], [0.5, -23.2, -25.6], [1, -25, -26.4]] },
      { name: 'anal', dir: [-1, 0], from: -1, high: 1.9, thick: 0.1, edge: [[0, -24, -26.6], [0.5, -25.2, -27.6], [1, -27, -28.4]] }],
    tail: [[-12.5, -50, -51], [-10, -47.6, -50.2], [-6, -44.4, -47.6], [-2, -41.2, -45], [0, -39, -44.4], [2, -41, -45], [6.5, -44.4, -47.8], [11, -47.8, -50.6], [14, -50.4, -51.4]],
    jaw: { x: 34.6, long: 9.2, wide: 5.6, roof: [-3, -0.9], open: 0.48 }, teeth: { up: 24, low: 22, size: 1.4, flat: 0.5 }, eye: { x: 41.6, y: 2.7, r: 0.95, iris: 0x16304a }, gills: { x: 29.5, gap: 1.75, y: [-5.6, 3.4] }, nostril: [46.4, -1.1, 1.5], wave: [0.7, 7.5, 2.6], T: 2.4,
  },
  hammerhead: {
    nose: 1.5, body: [[48, 1.2, -0.8, 1.4], [44, 1.9, -1.8, 4], [40, 3, -3.2, 4.6], [35, 4.9, -4.8, 5], [28, 7, -6, 6], [18, 8.4, -6.8, 6.6], [6, 7.8, -6.6, 6.2], [-8, 6, -5.2, 4.8], [-20, 3.8, -3.4, 3.1], [-29, 2.1, -1.8, 1.8], [-33.5, 1.6, -1.2, 1], [-36.5, 1.5, -0.6, 0.45], [-39, 1.2, 0, 0.08]],
    fins: [
      { name: 'dorsal', dir: [1, 0], from: 2, high: 17.5, thick: 0.1, edge: [[0, 21, 10], [0.08, 19.8, 8], [0.22, 17.6, 9.6], [0.45, 13.8, 8.6], [0.75, 7.6, 4.8], [0.92, 3, 1.6], [1, 0.4, -0.4]] },
      { name: 'pectoral', dir: [-0.42, 0.9], from: -3.5, high: 14.5, thick: 0.1, edge: [[0, 24.5, 17], [0.12, 23.2, 15.4], [0.4, 19.4, 14], [0.75, 14, 10.6], [1, 9.4, 8.4]] },
      { name: 'pelvic', dir: [-0.8, 0.6], from: -2, high: 5.4, thick: 0.09, edge: [[0, -5, -10], [0.2, -5.8, -12.2], [0.5, -7.8, -11.2], [0.8, -10.2, -12.2], [1, -12, -12.9]] },
      { name: 'dorsal2', dir: [1, 0], from: 1, high: 4.6, thick: 0.09, edge: [[0, -17, -21.6], [0.15, -17.8, -25.4], [0.45, -19.6, -22.8], [0.8, -22, -24], [1, -23.8, -24.6]] },
      { name: 'anal', dir: [-1, 0], from: -1, high: 5, thick: 0.09, edge: [[0, -16, -21.4], [0.15, -16.8, -25.2], [0.45, -18.8, -22], [0.8, -21.4, -23.6], [1, -23.4, -24.4]] }],
    tail: [[-9, -42.6, -43.4], [-6.5, -38.8, -42], [-3.5, -35.2, -40.6], [-1, -32.4, -40], [1.5, -32.6, -40.6], [5, -35.8, -42.4], [10, -40, -45.4], [15, -44.6, -48.4], [18.5, -48.6, -50]],
    hammer: { x: 46.2, half: 12.6, chord: 3.9, thick: 1.5 },
    jaw: { x: 35.2, long: 6.2, wide: 4, roof: [-1.7, -0.5], open: 0.5 }, teeth: { up: 20, low: 18, size: 0.8, flat: 0.6 }, eye: { x: 46.4, y: 0, r: 0.95, iris: 0x3a372e }, gills: { x: 30, gap: 1.5, y: [-3.6, 2.2] }, nostril: [48.6, -0.7, 8.6], wave: [1, 8, 2.2], T: 2,
  },
  whale_shark: {
    nose: 3.4, body: [[50, 3.6, -3.8, 8.8], [47, 4.4, -4.8, 10.4], [42, 5.4, -5.8, 11.2], [34, 7.4, -6.8, 11], [24, 9.4, -8.2, 10.4], [10, 10.4, -8.6, 9.4], [-4, 8.8, -7.4, 7.6], [-18, 5.6, -4.8, 5], [-30, 2.8, -2.6, 2.8], [-38, 1.7, -1.6, 1.5], [-41.5, 1.3, -1.2, 0.6], [-44.5, 0.7, -0.6, 0.08]],
    fins: [
      { name: 'dorsal', dir: [1, 0], from: 2, high: 8.6, thick: 0.1, edge: [[0, -4, -13], [0.12, -5.2, -15], [0.3, -6.8, -13.8], [0.6, -9.8, -14.2], [0.85, -12.8, -15.4], [1, -15, -16.2]] },
      { name: 'pectoral', dir: [-0.42, 0.9], from: -4, high: 19, thick: 0.1, edge: [[0, 23, 12.5], [0.1, 21.8, 10.8], [0.35, 17.6, 9.4], [0.7, 10.6, 5.6], [0.9, 5.8, 3], [1, 3, 1.6]] },
      { name: 'pelvic', dir: [-0.75, 0.66], from: -2.5, high: 4.4, thick: 0.1, edge: [[0, -9, -13.6], [0.3, -10.2, -15], [0.7, -12.4, -15.2], [1, -14.4, -15.6]] },
      { name: 'dorsal2', dir: [1, 0], from: 1, high: 3.5, thick: 0.1, edge: [[0, -20.5, -25], [0.3, -21.8, -26.2], [0.7, -24, -26.4], [1, -26, -27]] },
      { name: 'anal', dir: [-1, 0], from: -1, high: 3.3, thick: 0.1, edge: [[0, -21.5, -25.6], [0.3, -22.6, -26.8], [0.7, -24.8, -27], [1, -26.6, -27.6]] }],
    tail: [[-10.5, -47.6, -48.6], [-8, -45.2, -48], [-4.5, -42.6, -46.8], [-1, -39.4, -45.8], [1, -39.6, -45.8], [5, -42.4, -47], [10, -45.8, -49], [15, -49.4, -51.2], [17.5, -51.4, -52]],
    jaw: { x: 38.5, long: 17, wide: 12.6, roof: [0, -0.5], open: 0.42 }, eye: { x: 43.4, y: 2.1, r: 0.62, iris: 0x3a372e }, gills: { x: 33, gap: 2.4, y: [-5.2, 4.4] }, nostril: [48.6, 1, 6.6], wave: [0.6, 6, 2.2], T: 4,
  },
};

function shapes(K, open) {
  const at = table(K.body), x0 = K.body[0][0], x1 = K.body[K.body.length - 1][0], N = 1200, LUT = Array.from({ length: N + 1 }, (_, i) => {
    const x = lerp(x1, x0, i / N), [t, b, w] = at(x), k = x > x0 - K.nose ? Math.sqrt(Math.max(0, 1 - ((x - x0 + K.nose) / K.nose) ** 2)) : 1; return [(t + b) / 2, Math.max(0.02, (t - b) / 2 * k), Math.max(0.02, w * k)];
  });
  const body = (x, y, z) => {
    const g = clamp01((x - x1) / (x0 - x1)) * N, e = Math.min(N - 1, Math.floor(g)), q = g - e, A = LUT[e], B = LUT[e + 1], c = lerp(A[0], B[0], q), h = lerp(A[1], B[1], q), w = lerp(A[2], B[2], q);
    const u = (y - c) / h, v = z / w, k = Math.hypot(u, v); let d = k < 0.05 ? -Math.min(h, w) : k * (k - 1) / Math.hypot(u / h, v / w); d = Math.max(d, -Math.min(h, w));
    if (x > x0) d = Math.hypot(Math.max(0, d), x - x0); else if (x < x1) d = Math.hypot(Math.max(0, d), x - x1);
    if (K.hammer && x > 30) {                                           // the wide flat head: an airfoil with round ends, a shallow notch in the middle of its front edge and one near each end
      const H = K.hammer, a = Math.abs(z), front = H.chord - 0.016 * a * a - 0.45 * Math.exp(-((a / 1.1) ** 2)) - 0.5 * Math.exp(-(((a - 9.4) / 0.9) ** 2)), back = H.chord + 0.6 - 0.12 * a + 0.5 * ease((a - 9) / 3.5), dx = x - H.x, m = (front - back) / 2, r = (front + back) / 2;
      const s = Math.hypot((dx - m) / r, (y - 0.15) / (H.thick * (1 - 0.018 * a + 0.2 * ease((a - 10) / 2))), (a / H.half) ** 4); d = smin(d, (s - 1) * H.thick * 0.85, 1.6);
    }
    if (K.tail[0][0] < -12) d = smin(d, blob(x, y, z, [-35.5, 0, 0], [7, 0.42, 2.5]), 0.7);                                                 // keel of the white shark
    return d;
  };
  // The closed lower jaw is the part of the body under the roof of the mouth and inside a U seen from below. To open, it turns down round its hinge.
  const J = K.jaw, roof = x => lerp(J.roof[0], J.roof[1], (x - J.x) / J.long), U = (x, z, more) => (Math.hypot(Math.max(0, x - J.x) / J.long, z / (J.wide + more)) - 1) * Math.min(J.long, J.wide), c = Math.cos(J.open), s = Math.sin(J.open), HY = J.roof[0] - 0.4, LIP = K.hammer ? 0.6 : 0.9, RIM = K.teeth ? LIP : 1.8;      // LIP: how round the lips are; RIM: the same for their outer edge, broad on the whale shark
  const shut = ([x, y, z]) => [J.x + (x - J.x) * c - (y - HY) * s, HY + (x - J.x) * s + (y - HY) * c, z], drop = ([x, y, z]) => [J.x + (x - J.x) * c + (y - HY) * s, HY - (x - J.x) * s + (y - HY) * c, z];
  const jaw = (x, y, z, more = 0, back = 0) => Math.max(U(x, z, more * ease((x - J.x) / 3)), y - roof(x), J.x - back - x);      // more: the gap is wider than the jaw, so no thin rag of cheek is left beside it; back: how far it reaches into the head behind its hinge
  // The hollow of the mouth never comes nearer to the outside than the thickness of a lip.
  const hollow = (x, y, z, up) => !K.teeth ? smax(body(x, y, z) + 2.6, blob(x, y, z, [J.x + 3.2, roof(J.x + 3.2) + (up ? -0.1 : 0.1), 0], [6, up ? 3.1 : 2.8, 8.8]), 1.5) : Math.max(body(x, y, z) + (K.hammer ? 0.7 : 1), blob(x, y, z, [J.x + J.long * 0.2, roof(J.x + J.long * 0.2) + (up ? -0.1 : 0.1), 0], [J.long * 0.46, K.hammer ? 0.9 : up ? 2.3 : 1.9, J.wide * 0.6]));
  const lower = (x, y, z) => { const q = shut([x, y, z]); return smax(smax(body(...q), K.teeth ? jaw(q[0], q[1] + 0.15, q[2]) : jaw(q[0], q[1] + 0.15, q[2], 2, 4), RIM), -hollow(...q, false), LIP); };
  const skin = !open ? body : (x, y, z) => { const d = body(x, y, z); if (x < J.x - 4 || y > 8) return d; return smin(smax(smax(d, -jaw(x, y, z, K.hammer ? 1 : 2), RIM), -hollow(x, y, z, true), LIP), lower(x, y, z), 0.5); };
  return { body, skin, lower, roof, shut, drop, J };
}

// Skin paint: dark back, pale belly, gill slits, mouth, nostrils; spots and bars on the whale shark. flag.x = inside of the mouth, flag.y = fin (1 dark side, -1 pale side).
const COAT = `
float n1(float v) { return n3(vec3(v, 3.7, 1.3)); }
void coat(vec3 p, vec2 flag) {
  float a = abs(p.z), grain = n3(p * 6.0), mid = n3(p * 0.5), big = n3(p * 0.13 + 4.0);
  gT = vec3(0.86 + 0.16 * big + 0.12 * mid + 0.05 * grain); gT *= mix(1.0, 0.72, smoothstep(2.0, 10.0, p.y)); gWet = 0.18; gH = 0.02 * grain;
  float edge = LINE + 0.5 * (n3(p * vec3(0.35, 0.2, 0.35)) - 0.5) + WOBBLE * (0.6 * n3(p * vec3(0.37, 0.2, 0.2) + 9.0) + 0.3 * n3(p * vec3(1.1, 0.6, 0.6) + 5.0) + 0.22 * n3(p * vec3(2.9, 1.9, 1.9)) - 0.56);
  edge = mix(edge, CHIN, smoothstep(38.0, 46.0, p.x));                        // the underside of the snout is pale too
  float pale = 1.0 - smoothstep(-SOFT, SOFT, p.y - edge); pale = mix(pale, step(flag.y, 0.0), smoothstep(0.1, 0.6, abs(flag.y)));
  vec3 belly = vec3(0.80, 0.82, 0.80) * (0.93 + 0.07 * mid + 0.05 * grain);
#if KIND == 2
  float body = 1.0 - smoothstep(0.1, 0.5, abs(flag.y)), head = smoothstep(26.0, 38.0, p.x), around = atan(a, p.y + 1.0) * 8.5;
  vec2 q = mix(vec2(p.x * 0.40, around * 0.40), vec2(p.x * 0.40, length(p.yz) * 0.62), step(0.4, abs(flag.y))) * 1.0; if (p.x > 31.0) q = vec2(p.x, around * 0.9) * 0.78;
  if (p.x > 31.0 / 0.78) { float side = smoothstep(5.0, 10.5, a), down = p.y - 2.5; q = vec2(p.x - down * (1.0 - side) * smoothstep(42.0, 47.0, p.x), a - down * side) * 0.78; }      // lines round the nose would run together at its tip, so there the spots lie as on a cloth folded down over the front and the sides
  vec2 c = floor(q), f = fract(q) - 0.5, j = vec2(h31(vec3(c, 1.0)), h31(vec3(c, 2.0))) - 0.5;
  float spot = 1.0 - smoothstep(0.20, 0.30, length((f - 0.3 * j) * vec2(1.0, 1.0)) + 0.06 * j.x);
  float bar = (1.0 - smoothstep(0.05, 0.11, abs(abs(f.x) - 0.5 + 0.06 * (n1(q.y * 1.3 + c.x) - 0.5)))) * smoothstep(0.25, 0.45, n3(vec3(floor(q.x + 0.5) * 3.1, q.y * 0.8, 2.0))) * (1.0 - step(31.0, p.x)) * body;
  lay(vec3(0.74, 0.78, 0.74), 0.82 * max(spot, bar) * (1.0 - pale) * (0.8 + 0.2 * mid));
  for (int i = 0; i < 3; i++) { float y = (5.2 - 3.4 * float(i)) * smoothstep(-52.0, 0.0, p.x) , d = (p.y - y) / 0.42; float on = body * smoothstep(-40.0, -34.0, p.x) * (1.0 - smoothstep(20.0, 27.0, p.x)) * step(0.8, a); gH += 0.38 * exp(-d * d) * on; gT *= 1.0 - 0.16 * exp(-(d + 1.5) * (d + 1.5)) * on; }
#endif
  lay(belly, pale);
#if KIND == 0
  float tip = smoothstep(19.5, 21.5, a - 0.25 * (p.x - 4.0)); lay(vec3(0.05, 0.055, 0.06), tip * step(flag.y, 0.0) * smoothstep(0.3, 0.8, -flag.y));
#endif
  float slit = 0.0, lip = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i), tall = 1.0 - 0.07 * abs(k - 1.5), m = 0.5 * (GILL_Y.x + GILL_Y.y), h = 0.5 * (GILL_Y.y - GILL_Y.x) * tall, v = (p.y - m) / h, x = p.x - (GILL_X.x - k * GILL_X.y) - 0.9 * v * v + 0.35 * v, in1 = (1.0 - smoothstep(0.85, 1.0, abs(v))) * step(2.0, a) * step(abs(flag.y), 0.3), w = 0.17 * (1.0 - 0.8 * v * v) * GILL_X.y / 1.6;
    slit = max(slit, (1.0 - smoothstep(w, w + 0.16, abs(x))) * in1); lip = max(lip, exp(-(x + 0.75) * (x + 0.75) * 3.0) * in1);
  }
  gH += 0.10 * lip - 0.25 * slit; gT *= 1.0 + 0.10 * lip; lay(vec3(0.045, 0.03, 0.03), 0.92 * slit);
  float r = (length(vec2(max(0.0, p.x - JAW.x) / JAW.y, p.z / JAW.z)) - 1.0) * min(JAW.y, JAW.z), top = p.y - mix(ROOF.x, ROOF.y, (p.x - JAW.x) / JAW.y), line = abs(max(r, top));
  float front = smoothstep(-0.6, 0.6, p.x - JAW.x) * step(abs(flag.y), 0.3) * (1.0 - flag.x);
  if (SHUT > 0.5) { float l = front * (1.0 - smoothstep(0.10, 0.28, line)); gH -= 0.25 * l; lay(vec3(0.07, 0.035, 0.035), l); lay(vec3(0.5, 0.33, 0.31), 0.45 * front * (1.0 - smoothstep(0.2, 0.9, line)) * (1.0 - l)); }
  vec3 nq = (vec3(p.xy, a) - NOSTRIL) * vec3(1.5, 0.8, 0.65); float nose = (1.0 - smoothstep(0.28, 0.5, length(nq) + 0.25 * abs(nq.x + nq.z))) * (1.0 - smoothstep(0.0, 0.1, flag.x)); gH -= 0.08 * nose; lay(vec3(0.03, 0.02, 0.02), nose);
  vec3 flesh = mix(vec3(0.46, 0.19, 0.18), vec3(0.10, 0.02, 0.025), smoothstep(0.35, 1.0, flag.x)) * (0.85 + 0.3 * mid); if (KIND == 2) flesh = mix(vec3(0.34, 0.29, 0.29), vec3(0.05, 0.035, 0.04), smoothstep(0.35, 1.0, flag.x));
  lay(flesh, smoothstep(0.10, 0.38, flag.x)); gWet = max(gWet, 0.7 * smoothstep(0.1, 0.4, flag.x));
}`;

const vec = (...v) => `vec${v.length}(${v.map(x => (+x).toFixed(4)).join(', ')})`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind } = params, open = params.mouth_open, K = KINDS[kind], group = new THREE.Group(), { body, skin, lower, roof, shut, drop, J } = shapes(K, open);
  const flesh = [];                                                     // every mesh bends with the body: { geo, rest, nor, flex }
  function add(name, geo, mat, flex) {
    const m = new THREE.Mesh(keep(geo), mat), p = geo.attributes.position, n = geo.attributes.normal; m.name = name; m.frustumCulled = false; group.add(m);
    flesh.push({ geo, rest: p.array.slice(), nor: n.array.slice(), flex }); return m;
  }
  const geoOf = (P, N, idx, C, S) => { const g = new THREE.BufferGeometry(), f = a => new THREE.BufferAttribute(new Float32Array(a.flat()), 3); g.setAttribute('position', f(P)); if (N) g.setAttribute('normal', f(N)); g.setIndex(idx); if (!N) g.computeVertexNormals(); if (C) { g.setAttribute('aC', f(C)); g.setAttribute('aS', f(S)); } return g; };

  // Body. The mesher's room is squeezed lengthwise (long triangles on a long body) and opened up round the head.
  const SQ = 0.62, spots = [{ c: [(J.x + J.long * (open && !K.teeth ? 0.7 : 0.6)) * SQ, roof(J.x) - (open ? 2 : 0.5), 0], m: { great_white: open ? 2.2 : 1.5, hammerhead: open ? 2.3 : 1.5, whale_shark: open ? 2.2 : 1.3 }[kind], r: { great_white: 6, hammerhead: 4.5, whale_shark: open ? 13 : 9 }[kind] }];      // just outside r the mesh is coarser, so r reaches past the lips
  if (K.hammer) for (const z of [-9.5, 0, 9.5]) spots.push({ c: [46 * SQ, 0, z], m: 1.55, r: 5 });
  const zoom = focus(() => 0, spots), { P, N, idx } = evenSkin(skin, { lo: [-33, -22, -24], hi: [43, 17, 24], step: 1.2, back: q => { const p = zoom.back(q); return [p[0] / SQ, p[1], p[2]]; }, pull: 0.4 });
  const below = P.map(p => open && p[0] > J.x - 1 && lower(...p) < 0.02), C = P.map((p, i) => below[i] ? shut(p) : p), S = P.map((p, i) => [0.5 + 0.5 * openness(skin, p), open ? clamp01((-body(...C[i]) - 0.12) / 1.6) * clamp01((p[0] - J.x + 6) / 3) : 0, 0]);
  const LINE = { great_white: -1.6, hammerhead: -1.4, whale_shark: -3.6 }[kind], key = 'shark-' + kind + (open ? '-open' : '');
  const coat = `#define KIND ${Object.keys(KINDS).indexOf(kind)}\n#define SHUT ${open ? '0.0' : '1.0'}\n#define LINE ${LINE.toFixed(2)}\n#define CHIN ${{ great_white: '(-0.1)', hammerhead: '(-0.5)', whale_shark: '(-1.6)' }[kind]}\n#define SOFT ${kind === 'great_white' ? '0.22' : '1.10'}\n#define WOBBLE ${kind === 'great_white' ? '1.6' : '0.8'}
#define GILL_X ${vec(K.gills.x, K.gills.gap)}\n#define GILL_Y ${vec(...K.gills.y)}\n#define JAW ${vec(J.x, J.long, J.wide)}\n#define ROOF ${vec(...J.roof)}\n#define NOSTRIL ${vec(...K.nostril)}\n` + COAT;
  const mat = keep(bumpy(painted(ctx.mat.solid(ctx.color(params.color), { rough: 0.6, rim: 0.22 }), key, coat), key)), main = add('skin', geoOf(P, N, idx, C, S), mat);

  // A fin: sections shaped like a wing (round front edge, thin back edge) stacked outward from the body. Over the first bit of its height it flares in a
  // quarter circle until it lies flat on the body and takes over its direction there, so the light runs on without a seam.
  const RING = 18, wing = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1015 * c ** 4);
  const weave = (rows, flip) => { const t = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + (j + 1) % RING, q = [a, b, a + RING, b, b + RING, a + RING]; t.push(...(flip ? q.reverse() : q)); } return t; };
  for (const F of K.fins) for (const side of F.dir[1] ? [1, -1] : [1]) {
    const edge = table(F.edge), D = [0, F.dir[0], F.dir[1] * side], l = Math.hypot(...D), d = D.map(v => v / l), M = [0, -d[2], d[1]].map(v => v * side), k = Math.min(1.5, F.high * 0.22), hs = [-0.03, 0.06 * k, 0.2 * k, 0.45 * k, 0.75 * k, k];
    for (let i = 1; i <= 8; i++) hs.push(lerp(k, F.high, (i / 8) ** 0.9));
    const p = [], base = [], s3 = [], flex = [];
    for (const h of hs) for (let j = 0; j < RING; j++) {
      const s = clamp01(h / F.high), [lead, trail] = edge(s), w = j / RING * 2 * Math.PI, c = (1 - Math.cos(w)) / 2, chord = lead - trail, half = (wing(c) * F.thick * chord + 0.05) * Math.sqrt(Math.max(0, 1 - s ** 8)), up = Math.sin(w) >= 0 ? 1 : -1;
      const g = h < k ? k * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, h) / k) ** 2))) : 0, n = [Math.cos(w) * 2 * F.thick, Math.sin(w)], nl = Math.hypot(...n), x = lead - chord * c + g * n[0] / nl, m = half * up * (Math.abs(Math.sin(w)) < 1e-6 ? 0 : 1) + g * n[1] / nl, o = [x, F.from + m * M[1], m * M[2]];
      let a = 0, b = 24; for (let r = 0; r < 18; r++) { const q = (a + b) / 2; if (body(x, o[1] + d[1] * q, o[2] + d[2] * q) < 0) a = q; else b = q; }
      const q = [x, o[1] + d[1] * (a + h), o[2] + d[2] * (a + h)]; p.push(q); base.push(h <= 0 ? [1, 0, 0].map((_, e) => { const v = [0, 0, 0]; v[e] = 0.05; return body(q[0] + v[0], q[1] + v[1], q[2] + v[2]) - body(q[0] - v[0], q[1] - v[1], q[2] - v[2]); }) : null);
      const dark = F.name === 'pectoral' ? Math.max(-1, Math.min(1, Math.sin(w) * M[1] * 4)) * ease(h / k) : F.name.startsWith('dorsal') ? ease(h / k) : 0; s3.push([0.97, 0, dark]); flex.push([s * s, F.name === 'pectoral' ? 1 : 0, M, F.high]);
    }
    const g = geoOf(p, null, weave(hs.length, side < 0 === (F.dir[0] > 0)), p, s3), nor = g.attributes.normal.array;
    const top = 3 * (8 * RING + 4); if (nor[top + 1] * M[1] + nor[top + 2] * M[2] < 0) { g.setIndex(weave(hs.length, side < 0 !== (F.dir[0] > 0))); g.computeVertexNormals(); }          // outward, whichever way the fin points
    base.forEach((b, i) => { if (!b) return; const q = Math.hypot(...b); for (let e = 0; e < 3; e++) g.attributes.normal.array[3 * i + e] = b[e] / q; });
    add(F.name, g, mat, flex);
  }
  {                                                                     // the tail fin: one wing from the lower tip to the upper one; the thin end of the body sinks into it
    const edge = table(K.tail), y0 = K.tail[0][0], y1 = K.tail[K.tail.length - 1][0], rows = 23, p = [], flex = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < RING; j++) { const u = i / (rows - 1) * 2 - 1, y = lerp(y0, y1, (u + 0.25 * Math.sin(Math.PI * u) / Math.PI + 1) / 2), [lead, trail] = edge(y), w = j / RING * 2 * Math.PI, c = (1 - Math.cos(w)) / 2, chord = lead - trail; p.push([lead - chord * c, y, (Math.abs(Math.sin(w)) < 1e-6 ? 0 : Math.sign(Math.sin(w))) * (wing(c) * 0.1 * chord * (1 + 1.4 * Math.exp(-((y / 2.2) ** 2))) + 0.05) * Math.sqrt(Math.max(0, 1 - u ** 10))]); flex.push([u * u, 0, [0, 0, 1], 10]); }
    const g = geoOf(p, null, weave(rows, false), p, p.map(() => [0.95, 0, 1])), q = 3 * (11 * RING + 4); if (g.attributes.normal.array[q + 2] < 0) { g.setIndex(weave(rows, true)); g.computeVertexNormals(); }
    add('tail', g, mat, flex);
  }

  // Eyes: balls set in the skin where a line from the middle to the side leaves the body (on the hammerhead: at the ends of the head).
  const E = K.eye, look = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.5, rim: 0 }), 'shark-eye', `void coat(vec3 p, vec2 flag) { float r = length(p.xy); lay(mix(vec3(0.004), uIris, smoothstep(0.42, 0.52, r) * (1.0 - smoothstep(0.80, 0.93, r))), 1.0); gWet = 1.0; }`, { uIris: { value: new THREE.Color(E.iris) } }));
  for (const s of [1, -1]) {
    let a = 0, b = 16; for (let r = 0; r < 24; r++) { const q = (a + b) / 2; if (body(E.x, E.y, q) < 0) a = q; else b = q; }
    const out = [0.12, 0.05, 1], l = Math.hypot(...out), g = new THREE.SphereGeometry(1, 16, 12).rotateX(Math.PI / 2), c = g.attributes.position.clone(); g.setAttribute('aC', c); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(c.count * 3).map((_, i) => i % 3 ? 0 : 1), 3));
    const dz = body(E.x, E.y, a) - body(E.x, E.y, a - 0.4), dx = body(E.x + 0.2, E.y, a) - body(E.x - 0.2, E.y, a), dy = body(E.x, E.y + 0.2, a) - body(E.x, E.y - 0.2, a), n = new THREE.Vector3(dx + out[0] * 0.05 / l, dy, dz).normalize();
    g.scale(E.r, E.r, E.r * 0.55); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)).setPosition(E.x - n.x * E.r * 0.2, E.y - n.y * E.r * 0.2, a - n.z * E.r * 0.2));
    if (s < 0) { const p = g.attributes.position, m = g.attributes.normal, i = g.index.array; for (let q = 0; q < p.count; q++) { p.setZ(q, -p.getZ(q)); m.setZ(q, -m.getZ(q)); } for (let q = 0; q < i.length; q += 3) [i[q], i[q + 1]] = [i[q + 1], i[q]]; }
    add('eye', g, look);
  }

  // Teeth: flat triangles with a little thickness along both jaws, in rows; those behind are smaller and lean inward. A closed mouth shows only the tips of the upper front row.
  if (K.teeth) {
    const p = [], t = [], { up, low, size, flat } = K.teeth, tooth = (o, along, out, down, w, h, lean) => {
      const n = p.length, q = (a, b, c) => [0, 1, 2].map(i => o[i] + along[i] * a + out[i] * b + down[i] * c), tip = q(lean * h, -0.12 * h, h);
      for (const [a, b, c] of [[-w, 0, -0.3 * h], [0, 0.22 * w, -0.3 * h], [w, 0, -0.3 * h], [0, -0.22 * w, -0.3 * h], [-0.62 * w + lean * 0.3 * h, 0, 0.35 * h], [0, 0.2 * w, 0.35 * h], [0.62 * w + lean * 0.3 * h, 0, 0.35 * h], [0, -0.2 * w, 0.35 * h]]) p.push(q(a, b, c));
      p.push(tip); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; t.push(n + i, n + j, n + 4 + i, n + j, n + 4 + j, n + 4 + i, n + 4 + i, n + 4 + j, n + 8); }
    };
    for (const [count, top] of [[up, true], [low, false]]) for (let row = 0; row < (open ? 3 : 1); row++) for (let i = 0; i < count; i++) {
      if (!open && !top) continue;
      const v = (i + 0.5) / count * 2 - 1, w = v * 1.36, off = (top ? 0.92 : 0.86) - 0.12 * row, x = J.x + J.long * off * Math.cos(w), z = J.wide * off * Math.sin(w), big = size * (1 - 0.55 * v * v) * (1 - 0.18 * row) * (top ? 1 : 0.88), al = [-J.long * Math.sin(w), 0, J.wide * Math.cos(w)], l = Math.hypot(...al), along = al.map(a => a / l), out = [along[2], 0, -along[0]];
      const wide = (top ? flat : flat * 0.7) * big, lean = Math.sign(v) * 0.35 * v * v * (kind === 'hammerhead' ? 1.6 : 1); let o = [x, 0, z], down = [-0.25 * row * out[0], top ? -1 : 1, -0.25 * row * out[2]], a = along, b = out;
      if (!open) {                                                      // on the lip: the line where the U meets the outside of the body
        let lo = -12, hi = roof(x); for (let r = 0; r < 20; r++) { const q = (lo + hi) / 2; if (body(x / 1 + (J.x + J.long * Math.cos(w) - x), q, J.wide * Math.sin(w)) > 0) lo = q; else hi = q; } if (Math.abs(v) > 0.8) continue;
        tooth([J.x + J.long * Math.cos(w), hi + 0.06 * big, J.wide * Math.sin(w)], a, b, [0, -1, 0], wide * 0.75, big * 0.3, lean); continue;
      }
      o[1] = roof(x) + (top ? 0.1 : -0.15) * big; if (top) { if (body(x, o[1], z) > -0.05) continue; } else { if (body(x, o[1], z) > -0.05) continue; const q = drop([o[0] + down[0], o[1] + down[1], o[2] + down[2]]); o = drop(o); down = q.map((e, r) => e - o[r]); a = [along[0] * Math.cos(J.open), -along[0] * Math.sin(J.open), along[2]]; b = [out[0] * Math.cos(J.open), -out[0] * Math.sin(J.open), out[2]]; }
      tooth(o, a, b, down, wide, big, lean);
    }
    const flatGeo = geoOf(t.map(i => p[i]), null, t.map((_, i) => i)); add('teeth', flatGeo, keep(ctx.mat.solid(0xf3efe2, { rough: 0.3, rim: 0.15 }))).material.side = THREE.DoubleSide;
  }

  // Swimming: a sideways wave runs from head to tail and grows on the way. The middle line keeps its length; everything is carried along on it.
  const W = 2 * Math.PI / K.T, STEPS = 110, [A0, A1, POW] = K.wave, line = new Float32Array((STEPS + 1) * 4);
  function update(t) {
    const side = x => { const u = clamp01((50 - x) / 100); return (A0 + A1 * u ** POW) * Math.sin(W * t + 0.068 * x); };
    for (let i = 0, x = 50, gone = 50; i <= STEPS; i++) {               // [x, z, cos, sin] at each unit of length from the snout
      const z = side(x), dz = (side(x + 0.2) - side(x - 0.2)) / 0.4, l = Math.hypot(1, dz); line[4 * i] = gone; line[4 * i + 1] = z; line[4 * i + 2] = 1 / l; line[4 * i + 3] = dz / l; x -= 1; gone -= 1 / l;
    }
    const slow = Math.sin(W * t / 2 + 0.6), lag = Math.sin(W * t - 1.2);
    for (const { geo, rest, nor, flex } of flesh) {
      const p = geo.attributes.position.array, n = geo.attributes.normal.array;
      for (let i = 0; i < rest.length; i += 3) {
        let x = rest[i], y = rest[i + 1], z = rest[i + 2]; const f = flex && flex[i / 3];
        if (f) { const b = f[0] * f[3] * (f[1] ? 0.07 * slow : 0.05 * lag); y += b * f[2][1] * (f[1] ? Math.sign(f[2][1]) : 1); z += b * f[2][2] * (f[1] ? Math.sign(f[2][1]) : 1); }
        const g = Math.min(STEPS - 0.001, Math.max(0, 50 - x)), e = Math.floor(g), q = g - e, o = 4 * e, c = lerp(line[o + 2], line[o + 6], q), s = lerp(line[o + 3], line[o + 7], q), ahead = Math.max(0, x - 50);
        p[i] = lerp(line[o], line[o + 4], q) - s * z + ahead; p[i + 1] = y; p[i + 2] = lerp(line[o + 1], line[o + 5], q) + c * z;
        n[i] = c * nor[i] - s * nor[i + 2]; n[i + 1] = nor[i + 1]; n[i + 2] = s * nor[i] + c * nor[i + 2];
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
    }
  }
  group.rotation.set(0, -0.75, 0, 'YZX'); if (K.hammer) group.rotation.set(0, -0.95, -0.2, 'YZX');      // turned, so face and side both show; the hammerhead dips a little, so its wide head does too
  const holder = new THREE.Group(); holder.add(group);                    // the size box lies straight in this one
  const bounds = tightBounds(holder, update, Array.from({ length: 24 }, (_, i) => i / 24 * 2 * K.T), 0.5);
  return {
    object: holder, bounds, update,
    setColor(hex) { ctx.mat.setColor(main, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
