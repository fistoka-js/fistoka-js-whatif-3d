// Prop: tooth. A lower first molar seen from the cheek side: a blocky white crown with five cusps around a sunken, grooved
// chewing surface, a neck, a short root trunk and two long cream roots with an arch between them. With "cut" the front is
// sliced away through the front cusps to show the layers: white enamel (thick over the cusps, nothing at the neck), yellow
// dentin, a thin cementum skin on the roots, and the pink-red pulp in a chamber with horns and a canal down each root.
// How: the whole tooth is ONE blended shape, solidAt(x, y, z) (below 0 = inside), turned into triangles. The enamel edge, the
// slice and every cut layer are the same shape trimmed along a smooth line (clip), so they always share its outline.
// Sizes are in millimetres, y 0 = the neck, after Wheeler's Dental Anatomy table 12-1 and text on the lower first molar (crown
// 7.5 high, 11 x 10.5 wide, 9 x 9 at the neck, roots 14 long, dividing about 3 below the neck;
// pocketdentistry.com/12-the-permanent-mandibular-molars). The layer thicknesses and the pulp shape are drawn by eye.
// Exports: meta, build(params, ctx). Static.

import * as THREE from 'three';
import { smoothstep } from './lib/noise.js';

export const meta = {
  name: 'tooth',
  summary: 'A molar tooth with cusps and two roots. "cut" slices it open to show enamel, dentin and the pink pulp with its root canals.',
  notes: 'Crown up, roots down; the cut face points at the camera (+z).',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#f4f1e6', doc: 'enamel (crown) colour' },
    cut: { type: 'bool', default: false, doc: 'slice the front away to show enamel, dentin and pulp' },
  },
  animatable: {},
};

// Smooth curve through [y, value] points (rising y), flat outside them.
function curve(y, pts) {
  const n = pts.length - 1;
  if (y <= pts[0][0]) return pts[0][1];
  if (y >= pts[n][0]) return pts[n][1];
  let i = 0; while (y > pts[i + 1][0]) i++;
  const slope = j => (pts[Math.min(n, j + 1)][1] - pts[Math.max(0, j - 1)][1]) / (pts[Math.min(n, j + 1)][0] - pts[Math.max(0, j - 1)][0]);
  const [y0, a] = pts[i], [y1, b] = pts[i + 1], h = y1 - y0, t = (y - y0) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * b + (t3 - t2) * h * slope(i + 1);
}
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
const smax = (a, b, k) => -smin(-a, -b, k);
const oval = (x, z, hx, hz, p) => ((Math.abs(x / hx) ** p + Math.abs(z / hz) ** p) ** (1 / p) - 1) * Math.min(hx, hz);

// Cusps [x, z, height]: three on the cheek side (front), two higher ones on the tongue side.
const CUSPS = [[-3.0, -0.1, 7.0], [0.75, 0, 7.1], [3.75, -1.5, 6.3], [-2.5, -4.6, 7.5], [2.2, -4.6, 7.4]];
// Half-widths and centre of the crown and root trunk by height.
const HALF_X = [[-4, 4.1], [0, 4.35], [2.5, 5.2], [4.8, 5.5], [7.5, 4.7]];
const HALF_Z = [[-4, 4], [0, 4.2], [2.2, 5.2], [4, 5.1], [7.5, 3.9]];
const MID_Z = [[-14, -0.5], [-7, -1.2], [0, -1.7], [2.2, -2], [7.5, -2.3]];
// Each root: centre line x, half-width side to side, half-width front to back, tip.
const ROOTS = [
  { x: [[-14, -2.5], [-11, -3.25], [-7, -3.55], [-3, -2.9], [0, -2.3]], a: [[-14, 0.85], [-11, 1.2], [-7, 1.65], [-3, 1.95], [0, 2.1]], b: [[-14, 1.4], [-7, 3.3], [0, 4.1]], tip: -14.25 },
  { x: [[-13.4, 4.3], [-7, 3.5], [-3, 2.75], [0, 2.3]], a: [[-13.4, 0.75], [-7, 1.55], [-3, 1.9], [0, 2.1]], b: [[-13.4, 1.2], [-7, 2.9], [0, 4]], tip: -13.4 },
];

// The chewing surface at (x, z): its height, and how deep in a groove between two cusps the point is (0..1).
function chewing(x, z) {
  let best = -9, next = -9;
  for (const [cx, cz, h] of CUSPS) {
    const t = h - 0.8 * (Math.hypot(x - cx, z - cz, 0.7) - 0.7);
    if (t > best) { next = best; best = t; } else if (t > next) next = t;
  }
  return { top: smax(best, next, 0.5), groove: Math.exp(-(((best - next) / 0.75) ** 2)) * (1 - smoothstep(4, 5.2, Math.abs(x))) };
}
// The whole tooth: below 0 inside, above 0 outside, roughly the distance in mm.
function solidAt(x, y, z) {
  const dz = z - curve(y, MID_Z);
  let d = oval(x, dz, curve(y, HALF_X), curve(y, HALF_Z), 2.7);
  if (y > 0) {
    const { top, groove } = chewing(x, z);
    d += 0.4 * groove * smoothstep(2.2, 5.5, y);                  // the grooves run over the edge and fade down the sides
    d = smax(d, (y - top + 0.5 * groove) * 0.78, 1.1);
  }
  // The root trunk: a shallow hollow front and back, ending in an arch.
  d = smax(d + 0.6 * smoothstep(0, 3, -y) * Math.exp(-((x / 1.3) ** 2)), -2.6 - y + 0.1 * x * x, 2);
  if (y < 2) for (const R of ROOTS) {
    const r = oval(x - curve(y, R.x), dz, curve(y, R.a), curve(y, R.b), 2.2);
    d = smin(d, smax(smax(r, R.tip - y, 1.8), y - 0.4, 1), 1.6);
  }
  return d;
}
// Height above the enamel edge: the edge dips toward the arch at the front and back and rises on the left (mesial) side.
const aboveEdge = (x, y, z) => y + 0.5 * Math.exp(-((x / 1.6) ** 2)) - (x < 0 ? Math.min(1, (x / 4.5) ** 4) * Math.exp(-(((z + 1.7) / 3) ** 2)) : 0);
// The dentin: the same shape, pulled in by the enamel above the edge and by the thin cementum below it.
const dentinAt = (x, y) => {
  const h = aboveEdge(x, y, 0);
  return solidAt(x, y, 0) + (h > 0 ? 2 * smoothstep(-1.2, 5.5, h) - 2 * smoothstep(-1.2, 5.5, 0) : 0.35 * smoothstep(0, 1.5, -h));
};
// The pulp: a chamber at the neck, a horn toward each front cusp, a canal down the middle of each root.
const HORNS = [[-1.9, -2.7, 3.2], [0.4, 0.7, 2.9], [1.9, 2.8, 2.5]];   // x at the chamber, x at the tip, tip height
function pulpAt(x, y) {
  let d = oval(x, y + 0.1, 2.7, 1.2, 2.6);
  for (const [x0, x1, top] of HORNS) {
    const t = Math.min(1, Math.max(0, y / top));
    d = smin(d, Math.hypot(x - x0 - (x1 - x0) * t, y - top * t) - (0.75 - 0.5 * t), 0.7);
  }
  for (const R of ROOTS) d = smin(d, smax(Math.abs(x - curve(y, R.x)) - 0.28 * curve(y, R.a) + 0.02, Math.max(R.tip + 1.5 - y, y), 0.3), 1);
  return d;
}

// Surface of solidAt as a list of corner points, three per triangle (one point per crossed grid cell, joined across crossed edges).
// cut = only the half behind z 0, closed by a flat face at exactly z 0 that shares its rim points with the skin.
const STEP = 0.42, LO = [-6.5, -14.9, -8.6], N = [32, 56, 30];
function toothTriangles(cut) {
  const [nx, ny, nz] = N, at = (i, j, k) => (i * ny + j) * nz + k, val = new Float32Array(nx * ny * nz), cell = new Map(), out = [];
  const P = (i, j, k) => [LO[0] + i * STEP, LO[1] + j * STEP, LO[2] + k * STEP];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { const p = P(i, j, k); val[at(i, j, k)] = cut && p[2] > 0 ? p[2] : solidAt(...p); }
  const point = (i, j, k) => {
    const id = at(i, j, k);
    if (cell.has(id)) return cell.get(id);
    const sum = [0, 0, 0]; let n = 0;
    for (let c = 0; c < 8; c++) for (let ax = 0; ax < 3; ax++) {
      if (c >> ax & 1) continue;
      const a = [i + (c & 1), j + (c >> 1 & 1), k + (c >> 2 & 1)], b = a.slice(); b[ax]++;
      const va = val[at(...a)], vb = val[at(...b)];
      if (va < 0 === vb < 0) continue;
      const p = P(...a); p[ax] += STEP * va / (va - vb);
      for (let q = 0; q < 3; q++) sum[q] += p[q];
      n++;
    }
    const p = sum.map(v => v / n), flat = cut && P(i, j, k + 1)[2] > 0;
    if (flat) p[2] = 0;
    const inside = flat && [0, 1, 2, 3].every(c => val[at(i + (c & 1), j + (c >> 1), k)] < 0);
    if (!inside) for (let r = 0; r < 2; r++) {                    // pull the point onto the true surface
      const g = slopeAt(p); if (flat) g[2] = 0;
      const l2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2, s = Math.max(-0.15, Math.min(0.15, solidAt(...p) / l2));
      for (let q = 0; q < 3; q++) p[q] -= g[q] * s;
    }
    cell.set(id, p); return p;
  };
  for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) for (let ax = 0; ax < 3; ax++) {
    const a = [i, j, k], b = a.slice(); b[ax]++;
    const inA = val[at(...a)] < 0, inB = val[at(...b)] < 0;
    if (inA === inB) continue;
    const u = (ax + 1) % 3, v = (ax + 2) % 3, c = (du, dv) => { const q = a.slice(); q[u] -= du; q[v] -= dv; return point(...q); };
    const q = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)]; if (!inA) q.reverse();
    const area = (r, s, t) => (q[s][0] - q[r][0]) * (q[t][1] - q[r][1]) - (q[s][1] - q[r][1]) * (q[t][0] - q[r][0]);
    // Split a flat square along its better diagonal, so it does not fold over at the rim.
    if (cut && q.every(p => p[2] === 0) && Math.min(area(0, 1, 2), area(0, 2, 3)) < Math.min(area(1, 2, 3), area(1, 3, 0))) q.push(q.shift());
    out.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  return out;
}
function slopeAt([x, y, z], e = 0.04) {
  return [solidAt(x + e, y, z) - solidAt(x - e, y, z), solidAt(x, y + e, z) - solidAt(x, y - e, z), solidAt(x, y, z + e) - solidAt(x, y, z - e)].map(v => v / (2 * e));
}
// Keeps the part of the triangles where f(x, y, z) < 0, cutting the ones the line crosses.
function clip(tris, f) {
  const out = [];
  for (let i = 0; i < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]], v = t.map(p => f(...p)), poly = [];
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3;
      if (v[a] < 0) poly.push(t[a]);
      if (v[a] < 0 !== v[b] < 0) { const k = v[a] / (v[a] - v[b]); poly.push(t[a].map((c, q) => c + (t[b][q] - c) * k)); }
    }
    for (let a = 2; a < poly.length; a++) out.push(poly[0], poly[a - 1], poly[a]);
  }
  return out;
}
// A flat sheet of small triangles facing +z, to be clipped into a cut layer.
function sheet(x0, x1, dx, y0, y1, dy, z) {
  const out = [];
  for (let x = x0; x < x1; x += dx) for (let y = y0; y < y1; y += dy) {
    const a = [x, y, z], b = [x + dx, y, z], c = [x + dx, y + dy, z], d = [x, y + dy, z];
    out.push(a, b, c, a, c, d);
  }
  return out;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), cut = !!params.cut;
  const enamel = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.25, rim: 0.3 }));
  const cementum = keep(ctx.mat.solid(0xe6d3a2, { rough: 0.6, rim: 0.2 }));
  enamel.vertexColors = true;                                     // only darkens the grooves, whatever the enamel colour
  // flat = a cut layer (faces +z); otherwise the skin, with normals from the shape itself, so pieces meet without a seam.
  const add = (tris, mat, flat) => {
    const geo = keep(new THREE.BufferGeometry()), normal = [], color = [];
    for (const p of tris) {
      const n = flat ? [0, 0, 1] : slopeAt(p, 0.25), l = Math.hypot(...n);
      normal.push(n[0] / l, n[1] / l, n[2] / l);
      const shade = flat ? 1 : 1 - 0.45 * chewing(p[0], p[2]).groove * smoothstep(2.5, 5.5, p[1]);
      color.push(shade, shade * (0.94 + 0.06 * shade), shade * (0.85 + 0.15 * shade));
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    if (mat === enamel) geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
    return mesh;
  };
  const tooth = toothTriangles(cut), top = clip(tooth, (x, y, z) => -aboveEdge(x, y, z)), root = clip(tooth, aboveEdge);
  const part = (tris, flat) => tris.filter((p, i) => [0, 1, 2].every(q => tris[i - i % 3 + q][2] === 0) === flat);   // cut face or skin
  const crown = add(part(top, false), enamel);
  add(part(root, false), cementum);

  let bounds;
  if (cut) {
    // Dentin and pulp each lie a little in front of the layer they cover.
    const colour = (hex, rough) => keep(ctx.mat.solid(hex, { rough, rim: 0.05 }));
    add(part(top, true), enamel, true);
    add(part(root, true), colour(0xcfae74, 0.6), true);
    add(clip(sheet(-6, 6, 0.5, -14.5, 8, 0.5, 0.1), dentinAt), colour(0xf0d08c, 0.6), true);
    add(clip(sheet(-6, 6, 0.16, -14.5, 8, 0.2, 0.16), pulpAt), colour(0xd84a58, 0.45), true);
    // Measured as if whole and centred on the cut face, so the face stays at the prop's z 0.
    bounds = new THREE.Box3().setFromObject(group); bounds.max.z = -bounds.min.z;
  }
  // Every layer is "main" so glow lights the whole tooth in its own colours; the colour action tints only the enamel (the shared material).
  return { object: group, bounds, setColor(hex) { ctx.mat.setColor(crown, hex); }, dispose() { for (const x of made) x.dispose(); } };
}
