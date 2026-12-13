// hand: a right hand with the palm toward the viewer: palm, thumb and four fingers in one continuous surface, with creases
// and nails. Exports: meta, build(params, ctx). Each pose is a set of joint angles; "blend" moves smoothly from one to another.
// Built once, open and straight, from one solid function (solidAt); every frame its points are turned round the joints, so
// the skin stretches over the knuckles and never tears. Nothing depends on anything but pose, to and blend.
// Finger lengths (crease to tip): Anat Cell Biol 2024;57(2):172-182, table 1, right hand, all people. The split into bones is
// drawn by eye from Gray's Anatomy fig. 219; widths, thicknesses, joint angles and skin lines are drawn by eye.

import * as THREE from 'three';
import { smoothstep, noise3 } from './lib/noise.js';
import { smin, smax, segment, slope, solidMesh } from './lib/solidMesh.js';
import { detailMap } from './lib/detailMap.js';

const POSES_DOC = 'open, relaxed, fist, point, pinch, peace, thumbs_up';
export const meta = {
  name: 'hand',
  summary: 'A realistic human hand that can change pose: open, fist, pointing, pinch, peace, thumbs up.',
  notes: 'Right hand, palm toward the viewer, fingers up; rotation y 180 shows the back and nails. set blend 0 to 1 = moves from pose to "to".',
  tags: ['body', 'people'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e8b08c', doc: 'skin tone' },
    pose: { type: 'enum', values: POSES_DOC.split(', '), default: 'open', doc: 'pose at blend 0' },
    to: { type: 'enum', values: POSES_DOC.split(', '), default: 'fist', doc: 'pose at blend 1' },
  },
  animatable: {
    blend: { min: 0, max: 1, default: 0, doc: '0 = pose, 1 = to; pinch to a folded pose passes through open' },
  },
};

const RAD = Math.PI / 180, unit = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Each finger (mm): root = where its crease crosses the middle line, lean = degrees toward the thumb, L = crease to tip, r = size.
const DIGITS = [
  { root: [29, 46, -2], lean: 7, L: 63.4, r: 1, palm: 21 }, { root: [8.5, 50, -4], lean: 1, L: 70.7, r: 1.03, palm: 22 },
  { root: [-12, 46, -3], lean: -5, L: 65.8, r: 0.97, palm: 21 }, { root: [-30.5, 34, 0], lean: -13, L: 54.1, r: 0.84, palm: 18 },
].map(d => {
  const u = [Math.sin(d.lean * RAD), Math.cos(d.lean * RAD), 0], from = d.root.map((c, q) => c - u[q] * d.palm);
  const s = [0, d.palm + 0.36 * d.L, d.palm + 0.69 * d.L], end = d.palm + d.L;
  return { ...d, u, from, s, end, back: [0, 0, -1], axis: [u[1], -u[0], 0], bend: [9, 7, 6] };
});
// The thumb is turned on its own axis, so it bends across the palm. Its root joint lies deep at the wrist.
{
  const from = [41, -8, 7], u = unit([0.56, 0.82, 0.06]), back = unit(cross(cross(u, [0.75, -0.5, -0.65]), u));
  DIGITS.push({ u, from, s: [0, 31], end: 59, r: 1.12, back, axis: cross(back, u), bend: [9, 7], thumb: true });
}
const CMC = [15, -38, 4];
// Half thickness of a finger along its length (s from the knuckle joint, e = its end).
function girth(d, s) {
  const [, p, q] = d.thumb ? [0, 31, 31] : d.s, at = (c, w) => Math.exp(-(((s - c) / w) ** 2));
  return d.r * (9.9 - 1.9 * smoothstep(0, d.end, s) + 0.55 * at(p, 6) + 0.3 * at(q, 5) - (d.thumb ? 0.9 * at(16, 8) - 1.2 * at(46, 9) : 0));
}
// Position in a finger: s along it, l sideways, b toward its back.
const inDigit = (d, x, y, z) => { const p = [x - d.from[0], y - d.from[1], z - d.from[2]]; return [dot(p, d.u), dot(p, d.axis), dot(p, d.back)]; };
function digitAt(d, x, y, z) {
  const [s, l, b] = inDigit(d, x, y, z), r = girth(d, s), tip = d.end - r * 0.95, over = Math.max(0, s - tip), k = b > 0 ? 1.1 : 1 - 0.05 * Math.cos((s - d.s[0]) * 0.29);
  return Math.hypot(l, b * k + 0.12 * over, over, Math.max(0, -4 - s)) - r;
}
// The open hand without its digits: below 0 inside, about the distance in mm.
function palmAt(x, y, z) {
  let d = 1e9;
  for (const f of DIGITS.slice(0, 4)) d = smin(d, segment(x, y, z, [f.from[0] * 0.62, -46, 0], [f.from[0] * 1.02, f.from[1], f.from[2] + 1], 13, 11.5 * f.r), 8);
  d = smin(d, segment(x, y, z, [17, -38, 8], [38, -11, 8], 14.5, 12), 12);          // ball of the thumb
  d = smin(d, segment(x, y, z, [-18, -38, 4.5], [-28, 4, 3.5], 13, 11), 9);         // heel of the hand, little-finger side
  d += 3 * Math.exp(-(((x - 1) / 13) ** 2) - ((y + 2) / 26) ** 2) * smoothstep(0, 10, z);            // hollow of the palm
  if (z < 0) for (const f of DIGITS.slice(0, 4)) {                                  // knuckles, and the tendons behind them
    const away = x - f.from[0] - (y - f.from[1]) * f.from[0] * 0.0055;
    d -= smoothstep(0, 8, -z) * (1.9 * Math.exp(-((away / 5.5) ** 2) - ((y - f.from[1]) / 7) ** 2) + 0.9 * Math.exp(-((away / 2.6) ** 2)) * smoothstep(-48, -20, y) * (1 - smoothstep(f.from[1] - 12, f.from[1], y)));
  }
  return smin(d, smax(Math.hypot(x / 1.62, z) - 18, y + 46, 8), 14);                // wrist
}
// The whole open hand.
function solidAt(x, y, z) {
  const d = palmAt(x, y, z); let out = 1e9;
  for (const f of DIGITS) out = smin(out, smin(d, digitAt(f, x, y, z), f.thumb ? 15 : 6), f.thumb ? 4 : 1.6);
  return smax(out, -84 - y, 5);
}

// Joint angles in degrees. Fingers (index to little): [sideways, knuckle, middle joint, end joint]; thumb: turn of its root
// joint about x, y and z, then its two bends; last, a turn of the whole hand (thumbs up has the forearm level).
const POSES = {
  open: [[0, 4, 6, 4], [0, 2, 6, 4], [0, 4, 7, 4], [0, 6, 9, 5], [0, 0, 0, 4, 4]],
  relaxed: [[-2, 24, 30, 16], [0, 30, 36, 20], [2, 36, 40, 22], [5, 40, 42, 24], [18, -22, 12, 12, 18]],
  fist: [[-6, 80, 108, 66], [-2, 88, 102, 58], [5, 90, 102, 58], [13, 92, 100, 58], [39, -39, -29, 37, 54]],
  point: [[-3, 2, 5, 3], [-2, 88, 102, 58], [5, 90, 102, 58], [13, 92, 100, 58], [35, -39, -29, 37, 54]],
  pinch: [[-2, 50, 53, 28], [0, 30, 36, 18], [2, 22, 30, 16], [3, 16, 26, 14], [13, -32, 0, 10, 0]],
  peace: [[6, 2, 5, 3], [-5, 2, 5, 3], [3, 90, 102, 58], [11, 92, 100, 58], [31, -43, -14, 38, 43]],
  thumbs_up: [[-6, 84, 102, 58], [-2, 88, 102, 58], [5, 90, 102, 58], [13, 92, 100, 58], [0, 0, -34, -8, -10], [84]],
};
// The pose part of the way (b) from A to B. A thumb lying over the fingers first swings clear, then the fingers move, then
// the thumb comes back, so it never passes through them.
function between(A, B, b) {
  const { open, relaxed, pinch } = POSES, other = A === pinch ? B : B === pinch ? A : open;
  if (![open, relaxed, pinch].includes(other)) return b < 0.5 ? between(A, open, 2 * b) : between(open, B, 2 * b - 1);      // a pinch opens first
  const over = A !== B && (A[4][0] > 30 || B[4][0] > 30), clear = over ? smoothstep(0, 0.32, b) * (1 - smoothstep(0.68, 1, b)) : 0;
  const k = over ? smoothstep(0.22, 0.78, b) : smoothstep(0, 1, b), kt = over ? smoothstep(0.3, 0.7, b) : k;
  const mix = A.slice(0, 5).map((a, i) => a.map((v, j) => v + (B[i][j] - v) * (i === 4 ? kt : k)));
  mix[4] = mix[4].map((v, j) => v + (POSES.open[4][j] - v) * clear);
  const [ra, rb] = [A, B].map(p => (p[5] || [0])[0]);
  return [...mix, [ra + (rb - ra) * smoothstep(0, 1, b)]];
}

// Turns p round the line through o along the unit vector a.
function turn(p, o, a, angle) {
  if (!angle) return p;
  const c = Math.cos(angle), s = Math.sin(angle), v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], k = dot(a, v) * (1 - c), w = cross(a, v);
  return [0, 1, 2].map(q => o[q] + v[q] * c + w[q] * s + a[q] * k);
}
// How strongly each joint moves a point of the open hand: { digit, s along it, share, [weight per joint] } for every finger,
// and the thumb's part. pin = on a digit clear of the webs, so it belongs to that digit alone.
function weights(p) {
  const pos = DIGITS.map(d => inDigit(d, ...p)), T = DIGITS[4], th = pos[4];
  const off = segment(...p, CMC, T.from, 0, 0), ray = segment(...p, T.from, T.from.map((c, q) => c + T.u[q] * T.end), 0, 0);
  const root = smoothstep(2, 34, dot([p[0] - CMC[0], p[1] - CMC[1], p[2] - CMC[2]], unit(T.from.map((c, q) => c - CMC[q])))) * (1 - smoothstep(13, 32, Math.min(off, ray)));
  const near = pos.slice(0, 4).map(([s, l, b], i) => ({ i, s, l2: l * l + b * b })).sort((a, b) => a.l2 - b.l2), width = 7 - 5 * smoothstep(0, DIGITS[near[0].i].palm + 3, near[0].s);
  // side = 0 follows the fingers, 1 the thumb; the web between thumb and index finger goes part of the way with each.
  const I = DIGITS[0], index = segment(...p, I.from, I.from.map((c, q) => c + I.u[q] * I.end), 0, 0), toThumb = smoothstep(-5, 15, index - Math.min(off, ray));
  const list = near.map(n => ({ i: n.i, s: n.s, share: Math.exp(-(n.l2 - near[0].l2) / width ** 2), w: DIGITS[n.i].s.map((c, j) => smoothstep(-DIGITS[n.i].bend[j], DIGITS[n.i].bend[j], n.s - c)) }));
  const sum = list.reduce((a, e) => a + e.share, 0); for (const e of list) e.share /= sum;
  const pin = near[0].s > DIGITS[near[0].i].palm + 18 || (th[0] > 28 && ray < 16);
  return { pin, side: toThumb, root, list: list.sort((a, b) => a.i - b.i), thumb: T.s.map((c, j) => smoothstep(-T.bend[j], T.bend[j], th[0] - c) * (1 - smoothstep(15, 24, ray))) };
}
// Two neighbours in a web can be told to follow different digits, which would tear the skin into long flaps. So the shares
// are averaged with those of the points next to them, along the skin, again and again: the stretch spreads over the whole web.
function spread(W, tri) {
  const near = W.map(() => new Set());
  for (let i = 0; i < tri.length; i += 3) for (let q = 0; q < 3; q++) { const a = tri[i + q], b = tri[i + (q + 1) % 3]; near[a].add(b); near[b].add(a); }
  const next = near.map(n => [...n]); let S = W.map(w => [...w.list.map(e => e.share * (1 - w.side)), w.side, w.root]);
  for (let n = 0; n < 100; n++) S = S.map((v, i) => (W[i].pin ? v : v.map((c, q) => 0.4 * c + 0.6 * next[i].reduce((a, k) => a + S[k][q], 0) / next[i].length)));
  return W.map((w, i) => { const fingers = S[i][0] + S[i][1] + S[i][2] + S[i][3]; return { ...w, next: next[i], side: S[i][4], root: S[i][5], list: w.list.map((e, q) => ({ ...e, share: fingers > 1e-6 ? S[i][q] / fingers : e.share })) }; });
}
function bend(p, w, pose) {
  let out = [0, 0, 0];
  // Where a web joins a straight finger to a folded one (apart = 1), it slips back toward the knuckles, up to 5 mm.
  const mean = w.list.reduce((a, e) => a + e.share * pose[e.i][1], 0), apart = Math.min(1, Math.sqrt(w.list.reduce((a, e) => a + e.share * (pose[e.i][1] - mean) ** 2, 0)) / 43);
  for (const { i, s, share, w: k } of w.list) {
    if (share < 1e-4) continue;
    const d = DIGITS[i], a = pose[i], slip = 5 * apart * smoothstep(0, d.palm, s); let v = p.map((c, q) => c - d.u[q] * slip);
    for (let j = 2; j >= 0; j--) if (k[j]) v = turn(v, d.from.map((c, q) => c + d.u[q] * d.s[j]), d.axis, a[j + 1] * RAD * k[j]);
    if (k[0]) v = turn(v, d.from, [0, 0, 1], -a[0] * RAD * k[0]);
    out = out.map((c, q) => c + v[q] * share);
  }
  if (!w.side) return out;
  const T = DIGITS[4], a = pose[4]; let t = p;
  for (let j = 1; j >= 0; j--) if (w.thumb[j]) t = turn(t, T.from.map((c, q) => c + T.u[q] * T.s[j]), T.axis, a[j + 3] * RAD * w.thumb[j]);
  for (let q = 0; q < 3; q++) t = turn(t, CMC, [+(q === 0), +(q === 1), +(q === 2)], a[q] * RAD * w.root);
  return out.map((c, q) => c + (t[q] - c) * w.side);
}

// Skin detail, painted flat: left half of the picture = palm side, right half = back. 0.4 mm per pixel.
const PX = 0.4, W = 400, H = 560, X0 = -66, Y0 = -92;
const LINES = [[[-38, 16], [-18, 13], [2, 18], [18, 34]], [[38, 14], [16, 8], [-8, -4], [-26, -18]], [[38, 16], [18, 4], [8, -18], [10, -44]], [[-27, -52], [0, -49], [27, -52]]];
// The palm lines as a small picture: every line is a smooth curve stamped dot by dot.
const PALM = new Float32Array(W * H);
for (const [n, pts] of LINES.entries()) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  for (let q = 0; q <= 300; q++) {
    const p = curve.getPoint(q / 300), ci = (p.x - X0) / PX, cj = (p.y - Y0) / PX, fade = (n === 3 ? 0.5 : 0.85) * Math.min(1, 12 * (q / 300), 12 * (1 - q / 300) + 0.3);
    for (let j = Math.floor(cj) - 5; j <= cj + 6; j++) for (let i = Math.floor(ci) - 5; i <= ci + 6; i++) PALM[j * W + i] = Math.max(PALM[j * W + i], fade * Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / 5));
  }
}
function skinPaint(i, j) {
  const back = i >= W, x = X0 + (i % W) * PX, y = Y0 + j * PX;
  let best = null, crease = 0, red = 0;
  for (const d of DIGITS) { const [s] = inDigit(d, x, y, d.from[2]), l = (x - d.from[0]) * d.u[1] - (y - d.from[1]) * d.u[0]; if (s > -4 && s < d.end + 4 && (!best || Math.abs(l) < Math.abs(best.l))) best = { d, s, l }; }
  const line = (v, w) => Math.exp(-((v / w) ** 2));
  if (best && Math.abs(best.l) < 13) {
    const { d, s, l } = best, joints = d.s.slice(1), arc = 0.02 * l * l;
    if (back) {
      for (const [n, c] of joints.entries()) {
        for (const o of n === 0 && !d.thumb ? [-4.2, -1.8, 0.6, 3] : [-1.8, 0.4, 2.4]) crease += (0.75 - 0.1 * Math.abs(o)) * line(s - c - o - arc * Math.sign(o || 1), 0.5) * line(l, 7);
        red += 0.8 * line(s - c, 8);
      }
      red += 0.6 * line(s, 9);
    } else {
      const at = d.thumb ? [13, 30, 32.5] : [d.palm, joints[0] - 1.2, joints[0] + 1.4, joints[1]];
      for (const c of at) if (c > 5) crease += 0.9 * line(s - c + arc * 0.6, 0.6);
    }
    const edge = smoothstep(0.9, 0.6, Math.abs(l) / girth(d, s)); crease *= edge; red *= edge;    // the two pictures agree where they meet
    red += 0.9 * smoothstep(d.end - 24, d.end - 8, s);       // pink fingertip, the same in both: they also meet over the tip
  }
  if (!back) crease += PALM[j * W + i];
  red += 0.8 * line(Math.hypot(x - 30, y + 22), 17) + 0.7 * line(Math.hypot(x + 24, y + 18), 16) + 0.5 * line(y - 27, 9) * line(x, 36);
  const k = 0.85 * Math.min(1, crease), pale = 0.03 + 0.07 * (noise3(3, x / 7, y / 7, 0) - 0.5);      // slightly blotchy, as skin is
  return [1 - 0.2 * k + pale, 0.97 - 0.36 * k - 0.1 * Math.min(1, red) + pale, 0.95 - 0.4 * k - 0.1 * Math.min(1, red) + pale, -1.5 * k];
}

// Nail: a curved plate that follows the finger's back, its sides and root sunk in the skin. Returns grid points and colours.
const NU = 9, NV = 9;                      // the outermost ring of points is the plate's edge, turned down into the skin
function nailPoints(d) {
  const out = [], r = girth(d, d.end - 8), s0 = d.end - 14 * d.r, s1 = d.end - 0.3 * r, half = 0.8 * r;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = Math.min(1, Math.max(0, (i - 1) / (NU - 2))), v = Math.min(1, Math.max(0, (j - 1) / (NV - 2))) * 2 - 1, rim = i === 0 || i === NU || j === 0 || j === NV;
    const s = s0 + (s1 - s0) * u + 3 * (1 - u) ** 2 * v * v - 1.8 * u * u * v * v, l = v * half * (1 - 0.12 * (1 - u) ** 2 - 0.16 * u ** 3);
    const o = d.from.map((c, q) => c + d.u[q] * s + d.axis[q] * l);
    let a = 0, b = 2 * r;
    for (let n = 0; n < 20; n++) { const m = (a + b) / 2; if (solidAt(...o.map((c, q) => c + d.back[q] * m)) < 0) a = m; else b = m; }
    out.push({ p: o.map((c, q) => c + d.back[q] * (a + (rim ? -1.2 : 0.4))), c: u > 0.85 ? [1.08, 1.06, 1.02] : u < 0.3 && Math.abs(v) < 0.6 ? [1.02, 0.95, 0.93] : [1, 0.84, 0.81] });
  }
  return out;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group();
  const paint = detailMap(THREE, W * 2, H, skinPaint, 1); keep(paint.map); keep(paint.normalMap);
  const skinMat = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.55, rim: 0.22, map: paint.map }));
  skinMat.normalMap = paint.normalMap; skinMat.emissiveMap = paint.map;         // a glow keeps the creases
  const nailMat = keep(ctx.mat.solid(0xf0c0ae, { rough: 0.28, rim: 0.2 })); nailMat.vertexColors = true;

  // Welded points and triangles of the open hand; drawn with separate corners where the palm and back pictures meet.
  const tris = solidMesh(solidAt, [-62, -88, -26], [86, 126, 32], 2.95).skin, id = new Map(), pts = [];
  const tri = tris.map(p => { if (!id.has(p)) { id.set(p, pts.length); pts.push(p); } return id.get(p); });
  const rest = [...pts], uv = [], from = [], idx = [], seen = new Map();
  for (let i = 0; i < tri.length; i += 3) {
    const n = [0, 1, 2].reduce((s, q) => s + slope(solidAt, pts[tri[i + q]], 0.5)[2], 0), side = n > 0 ? 0 : 1;
    for (let q = 0; q < 3; q++) {
      const k = tri[i + q] * 2 + side;
      if (!seen.has(k)) { seen.set(k, from.length); from.push(tri[i + q]); const p = pts[tri[i + q]]; uv.push(((p[0] - X0) / PX + 0.5 + side * W) / (2 * W), ((p[1] - Y0) / PX + 0.5) / H); }
      idx.push(seen.get(k));
    }
  }
  const mesh = (vert, index, mat, extra) => {
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vert * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vert * 3), 3));
    for (const [k, [a, n]] of Object.entries(extra)) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    geo.setIndex(index); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; group.add(m); return m;
  };
  const skin = mesh(from.length, idx, skinMat, { uv: [uv, 2] });
  const nailAt = DIGITS.flatMap(nailPoints), nIdx = [], per = (NU + 1) * (NV + 1);
  for (let d = 0; d < 5; d++) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = d * per + i * (NV + 1) + j, b = a + NV + 1; nIdx.push(a, b, a + 1, a + 1, b, b + 1); }
  const nails = mesh(nailAt.length, nIdx, nailMat, { color: [nailAt.flatMap(n => n.c), 3] });

  const skinW = spread(rest.map(weights), tri), nailW = nailAt.map(n => weights(n.p)), now = new Float32Array(rest.length * 3), nrm = new Float32Array(rest.length * 3);
  // The web of the thumb: 1 in its middle, fading out within about 2 cm.
  const soft = rest.map(p => Math.exp(-((p[0] - 41) ** 2 + (p[1] - 15) ** 2 + (p[2] - 5) ** 2) / 144)), web = rest.flatMap((p, i) => (soft[i] > 0.02 ? [i] : []));
  // How much each neighbour counts when the web is smoothed: by the angles that face their shared edge in the open hand (cotangent
  // weights), so points move in or out but do not slide along the skin, which would turn its creases jagged.
  const pulls = rest.map(() => new Map());
  for (let i = 0; i < tri.length; i += 3) for (let q = 0; q < 3; q++) {
    const [a, e, c] = [tri[i + q], tri[i + (q + 1) % 3], tri[i + (q + 2) % 3]], v = rest[a].map((p, k) => p - rest[c][k]), w = rest[e].map((p, k) => p - rest[c][k]), cot = dot(v, w) / Math.max(1e-6, Math.hypot(...cross(v, w)));
    for (const [m, n] of [[a, e], [e, a]]) pulls[m].set(n, (pulls[m].get(n) || 0) + cot);
  }
  const around = web.map(i => { const list = [...pulls[i]].map(([k, c]) => [k, Math.max(0.02, c)]), sum = list.reduce((s, [, c]) => s + c, 0); return list.map(([k, c]) => [k, c / sum]); });
  let last = null;
  function pose(b) {
    if (b === last) return; last = b;
    const P = between(POSES[params.pose], POSES[params.to], b), c = Math.cos(P[5][0] * RAD), s = Math.sin(P[5][0] * RAD);
    const place = (p, w) => { const [x, y, z] = bend(p, w, P); return [x * c - y * s, x * s + y * c, z]; };
    for (let i = 0; i < rest.length; i++) now.set(place(rest[i], skinW[i]), 3 * i);
    // When the thumb closes, its web has skin to spare and would buckle into a sharp fold: pull each point toward its neighbours.
    const closed = Math.min(1, Math.hypot(...P[4].slice(0, 3)) / 25);
    if (closed) for (let n = 0; n < 60; n++) for (let w = 0; w < web.length; w++) for (let q = 0; q < 3; q++) {
      const i = web[w]; let sum = 0; for (const [k, share] of around[w]) sum += share * now[3 * k + q];
      now[3 * i + q] += (sum - now[3 * i + q]) * 0.5 * closed * soft[i];
    }
    nrm.fill(0);
    for (let i = 0; i < tri.length; i += 3) {
      const [a, e, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3], n = cross([now[e] - now[a], now[e + 1] - now[a + 1], now[e + 2] - now[a + 2]], [now[c] - now[a], now[c + 1] - now[a + 1], now[c + 2] - now[a + 2]]);
      for (const v of [a, e, c]) for (let q = 0; q < 3; q++) nrm[v + q] += n[q];
    }
    const pos = skin.geometry.attributes.position, nor = skin.geometry.attributes.normal;
    for (let i = 0; i < from.length; i++) {
      const v = from[i] * 3, l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
      pos.setXYZ(i, now[v], now[v + 1], now[v + 2]); nor.setXYZ(i, nrm[v] / l, nrm[v + 1] / l, nrm[v + 2] / l);
    }
    nailAt.forEach((n, i) => nails.geometry.attributes.position.setXYZ(i, ...place(n.p, nailW[i])));
    pos.needsUpdate = nor.needsUpdate = nails.geometry.attributes.position.needsUpdate = true;
    nails.geometry.computeVertexNormals();
    for (const m of [skin, nails]) { m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); }
  }
  // The room the whole movement needs. Between two of these 21 blends a finger gets at most 0.22 mm further (all pose pairs, steps of 0.001), hence the 0.3 mm.
  const bounds = new THREE.Box3();
  for (let i = 0; i <= 20; i++) { pose(i / 20); bounds.union(skin.geometry.boundingBox).union(nails.geometry.boundingBox); }
  bounds.expandByScalar(0.3); pose(0);
  return {
    object: group, bounds, setColor(hex) { ctx.mat.setColor(skin, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.4 * v); },                // the engine's full glow would bleach the skin white
    update(t, state) { pose(Math.min(1, Math.max(0, state.params.blend ?? 0))); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
