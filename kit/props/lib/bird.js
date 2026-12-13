// Shared by penguin and owl: a bird's skin with a turning head, feathers as thin curved blades, beaks, eyes, and the GLSL of overlapping feathers.
// Axes of a standing bird: x = forward, y = up, z = the bird's left (+) and right (-).
// Exports: ss, mix3, unit, cross small maths; birdSkin(f, spec) -> the skin of a distance function, whose head can turn;
//          blades(list) -> { geo, set(place) }: feathers lying on any surface; loft(rings, n) -> geometry of a beak; cone(pts, r, ...) -> claw or toe;
//          eye(r, key, iris, uniforms, ctx) -> the material and ball of an eye; PLUME = GLSL for rows of feathers drawn on the skin.

import * as THREE from 'three';
import { painted } from './quadruped.js';
import { evenSkin } from './evenSkin.js';

export const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const attr = (g, name, a, n = 3) => g.setAttribute(name, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n));

// canon(p) -> { c: the place on the standing bird (for the pattern), flag: [a, b], shade }. move(i, p, out) puts a point where it is now.
export function birdSkin(f, { lo, hi, step, back, canon }) {
  const { P, idx } = evenSkin(f, { lo, hi, step, back }), geo = new THREE.BufferGeometry(), aC = [], aS = [];
  for (const p of P) { const { c, flag = [0, 0], shade = 1 } = canon(p); aC.push(...c); aS.push(shade, ...flag); }
  attr(geo, 'position', P.flat()); attr(geo, 'aC', aC); attr(geo, 'aS', aS); geo.setIndex(idx); geo.computeVertexNormals();
  const pos = geo.attributes.position, out = [0, 0, 0];
  return { geo, P, move(fn) { for (let i = 0; i < P.length; i++) { fn(i, P[i], out); pos.setXYZ(i, out[0], out[1], out[2]); } pos.needsUpdate = true; geo.computeVertexNormals(); } };
}

// A feather lies in a flat plan (a, b) with its height h above it: { root: [a, b], tip: [a, b], wide: half width, h, rise: height gained toward the tip,
// cup: how much the edges droop, bow: sideways curve, blunt: 1 = round tip, 0 = pointed, type, id, shade, place(a, b, h) -> [x, y, z] (its own place) }.
// aC = (0 root..1 tip, -1..1 across, id), aS = (shade, 10 + type, length).
const ALONG = [0, 0.2, 0.42, 0.62, 0.78, 0.89, 0.96, 1];
export function blades(list, along = ALONG) {
  const n = along.length, pos = new Float32Array(list.length * n * 9), aC = [], aS = [], idx = [], flat = [], geo = new THREE.BufferGeometry();
  list.forEach((q, k) => {
    const dx = q.tip[0] - q.root[0], dy = q.tip[1] - q.root[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, blunt = q.blunt ?? 1;
    along.forEach((u, i) => {
      const round = u > 0.62 ? Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 2)) : 1, w = q.wide * (0.45 + 0.55 * ss(0, 0.4, u)) * (blunt * round + (1 - blunt) * (1 - u ** 1.6)), bow = (q.bow || 0) * 4 * u * (1 - u);
      for (const v of [-1, 0, 1]) {
        const s = v * w + bow; flat.push(q.root[0] + dx * u - uy * s, q.root[1] + dy * u + ux * s, q.h + (q.rise || 0) * u - (q.cup ?? 0.12) * w * v * v);
        aC.push(u, v, q.id ?? k); aS.push(q.shade ?? 1, 10 + (q.type || 0), len);
      }
      if (i < n - 1) { const a = (k * n + i) * 3; for (const c of [a, a + 1]) idx.push(c, c + 3, c + 1, c + 1, c + 3, c + 4); }
    });
  });
  attr(geo, 'position', pos); attr(geo, 'aC', aC); attr(geo, 'aS', aS); geo.setIndex(idx);
  return { geo, set(place) {
    for (let i = 0, k = 0; i < flat.length; i += 3, k++) { const q = list[Math.floor(k / (3 * n))], p = (q.place || place)(flat[i], flat[i + 1], flat[i + 2], q); pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2]; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
  } };
}
// A place function for one feather growing from a point: a runs along dir, b sideways, h toward up.
export function quill(at, dir, up) { const x = unit(dir), z = unit(cross(up, x)), y = cross(x, z); return (a, b, h) => [0, 1, 2].map(k => at[k] + x[k] * a + z[k] * b + y[k] * h); }

// Rings [x, y, up, down, half width] along a path in the x-y plane, closed to a point at both ends: half of a beak.
export function loft(rings, n = 12) {
  const pos = [], idx = [], m = rings.length;
  rings.forEach(([x, y, up, down, w], i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(m - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (let j = 0; j < n; j++) { const q = j / n * 2 * Math.PI, s = Math.sin(q), h = s * (s > 0 ? up : down); pos.push(x + nx * h, y + ny * h, Math.cos(q) * w); if (i < m - 1) { const c = i * n + j, d = i * n + (j + 1) % n; idx.push(c, c + n, d, d, c + n, d + n); } }
  });
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos); attr(g, 'uv', new Float32Array(pos.length / 3 * 2), 2); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A round rod through pts, radius(u), closed at the far end: a toe or a claw.
export function cone(pts, radius, seg = 6, n = 7) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pos = [], idx = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = c.getPoint(u), r = radius(u); c.getTangent(u, T); if (!i) N.set(Math.abs(T.y) < 0.8 ? 0 : 1, Math.abs(T.y) < 0.8 ? 1 : 0, 0); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
    for (let j = 0; j < n; j++) { const q = j / n * 2 * Math.PI, a = Math.cos(q) * r, b = Math.sin(q) * r; pos.push(p.x + N.x * a + B.x * b, p.y + N.y * a + B.y * b, p.z + N.z * a + B.z * b); if (i < seg) { const k = i * n + j, d = i * n + (j + 1) % n; idx.push(k, d, k + n, d, d + n, k + n); } }
  }
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos); attr(g, 'uv', new Float32Array(pos.length / 3 * 2), 2); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// An eyeball looking along +x. iris is GLSL: vec3 iris(float r), r = 0 in the middle, 1 at the edge of the opening. The upper lid comes down as lid.value goes to 1.
export function eye(r, key, iris, { lid, fur, spark = 0.34, more = {} }, ctx) {
  const ball = new THREE.SphereGeometry(r, 20, 12); ball.rotateZ(-Math.PI / 2);
  ball.setAttribute('aC', ball.attributes.position.clone()); attr(ball, 'aS', new Float32Array(ball.attributes.position.count * 3).fill(1));
  const mat = painted(ctx.mat.solid(0xffffff, { rough: 0.45, rim: 0, main: false }), key, iris + `
void coat(vec3 q, vec2 flag) {
  vec2 p = q.zy / uSize; float l = length(p), h = p.y - 0.25 * p.x * p.x, edge = mix(1.0, -1.0, uLid), shut = smoothstep(edge - 0.02, edge + 0.02, h);
  lay(mix(iris(l), vec3(0.012, 0.01, 0.01), smoothstep(0.8, 0.84, l)), 1.0);
  lay(vec3(1.0), 1.0 - smoothstep(0.1, 0.14, length(p - vec2(uSpark * 0.7, uSpark))));
  lay(uFur * mix(0.35, 0.9, smoothstep(0.0, 0.1, h - edge)), shut); gWet = 1.0 - shut;
}`, { uLid: lid, uSize: { value: r }, uFur: { value: fur }, uSpark: { value: spark }, ...more });
  return { ball, mat };
}

// plume(x, y, n): rows of overlapping feathers. x = 0..1 once round, n feathers in a row, y = down, in rows. Returns (-1..1 across, 0 root..1 tip, a random
// number, how far inside the feather's edge); the feather of the row above lies on top.
export const PLUME = `
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 plume(float x, float y, float n) {
  float r = floor(y), f = y - r, a = fract(x) * n + 0.5 * mod(r - 1.0, 2.0), u = fract(a) * 2.0 - 1.0, reach = 0.7 * sqrt(max(0.0, 1.0 - u * u * 0.96));
  if (f < reach) return vec4(u, (1.0 + f) / 1.7, rnd(vec2(mod(floor(a), n), r - 1.0)), reach - f);
  a = fract(x) * n + 0.5 * mod(r, 2.0); u = fract(a) * 2.0 - 1.0;
  return vec4(u, f / 1.7, rnd(vec2(mod(floor(a), n), r)), 1.0 + 0.7 * sqrt(max(0.0, 1.0 - u * u * 0.96)) - f);
}
`;
