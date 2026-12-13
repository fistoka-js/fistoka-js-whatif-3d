// Shared by pendulum and spring: bright metal that mirrors a small painted studio, a laboratory stand, smooth bent wire and flat printed strokes.
// Exports: workshop(ctx) bookkeeping and materials, cyl(a, b, r, n, r2) a round bar between two points, wireGeo(pts, r, nRad) round wire along points,
//   bend(pts, radius, n) rounds the corners of a path, board(w, h, d, r, x, y, z) a rounded box, slab(w, d, h, r, x, y, z) one lying flat, stand(at, post, front, r, width) the parts of a stand, inked(strokes) flat print.
// By eye: the painted studio, roughness of the metals, all sizes of the stand.

import * as THREE from 'three';
import { sweep, merge } from './sweep.js';

// What polished metal mirrors: a floor, walls, a big soft lamp on the left, a narrow one on the right and one overhead.
function room() {
  const W = 256, H = 128, data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, step = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const up = ((j + 0.5) / H - 0.5) * 180, a = ((i + 0.5) / W - 0.5) * 360, o = 4 * (j * W + i);   // degrees; a = 90 is +z, towards the viewer
    const lamp = (c, w, lo, hi, k) => { const d = Math.abs(((a - c + 540) % 360) - 180); return k * (1 - step(w, w + 7, d)) * step(lo - 6, lo, up) * (1 - step(hi, hi + 6, up)); };
    const wall = 0.16 + 0.42 * step(-4, 60, up), floor = 0.3 - 0.2 * step(-70, -3, up), v = floor + (wall - floor) * step(-3, 3, up) + lamp(140, 22, 12, 58, 3.4) + lamp(38, 7, -8, 62, 2.6) + lamp(-100, 40, 20, 50, 1.6) + 1.8 * step(70, 84, up) + 0.5 * Math.exp(-(((a - 90) / 48) ** 2) - ((up - 6) / 34) ** 2);   // the last one: light from the viewer's side, or flat faces turned to us go black
    data[o] = half(v * 0.97); data[o + 1] = half(v); data[o + 2] = half(v * 1.04); data[o + 3] = half(1);
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function workshop(ctx) {
  const made = [], keep = x => { made.push(x); return x; }, sky = keep(room());
  return {
    keep,
    metal(color, rough = 0.22, main = false) { const m = keep(ctx.mat.solid(color, { rough, metal: 1, rim: 0.06, main })); m.envMap = sky; m.envMapIntensity = 1; return m; },
    paint(color, rough = 0.5, o = {}) { const m = keep(ctx.mat.solid(color, { rough, rim: 0.12, main: false, ...o })); m.envMap = sky; m.envMapIntensity = 0.35; return m; },
    mesh(name, geo, m, parent) { const o = new THREE.Mesh(keep(Array.isArray(geo) || !geo.index ? merge(THREE, [geo].flat()) : geo), m); o.name = name; parent.add(o); return o; },
    // Colour and gentle glow of the main metal together, so their order does not matter.
    tint(m, color) {
      let c = color, g = 0; const put = () => { m.color.setHex(c); m.userData.rimColor.value.setHex(c).lerp(new THREE.Color(0xffffff), 0.6); m.emissive.setHex(g > 0 ? c : 0); m.emissiveIntensity = 0.35 * g; };
      put(); return { setColor(h) { c = h; put(); }, setGlow(v) { g = v; put(); } };
    },
    dispose() { made.forEach(x => x.dispose()); },
  };
}

const V = p => new THREE.Vector3(...p), Y = new THREE.Vector3(0, 1, 0);
export function cyl(a, b, r, n = 14, r2 = r) {
  const A = V(a), d = V(b).sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize())); const m = A.addScaledVector(d, 0.5); g.translate(m.x, m.y, m.z); return g;
}

export function wireGeo(pts, r, nRad = 10) { const s = sweep(THREE, pts.length - 1, nRad, () => r); s.set(u => pts[Math.round(u * (pts.length - 1))]); return s.geo; }

export function bend(pts, radius, n = 6) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = V(pts[i]), a = V(pts[i - 1]).sub(c).setLength(radius).add(c), b = V(pts[i + 1]).sub(c).setLength(radius).add(c), q = new THREE.QuadraticBezierCurve3(a, c, b);
    for (let k = 0; k <= n; k++) out.push(q.getPoint(k / n).toArray());
  }
  return [...out, pts[pts.length - 1]];
}

// Like rbox in machines.js with a third of its triangles: n pieces per rounded corner.
function block(w, h, d, r, n) {
  const b = Math.min(r * 0.6, w / 2.6, h / 2.6, d / 2.6), x = w / 2 - b, y = h / 2 - b, q = Math.max(0.0002, Math.min(r - b, x, y)), s = new THREE.Shape(), P = Math.PI;
  s.absarc(x - q, y - q, q, 0, P / 2); s.absarc(q - x, y - q, q, P / 2, P); s.absarc(q - x, q - y, q, P, 1.5 * P); s.absarc(x - q, q - y, q, 1.5 * P, 2 * P);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: n }); g.translate(0, 0, b - d / 2); return g;
}
export const board = (w, h, d, r, x = 0, y = 0, z = 0) => { const g = block(w, h, d, r, 3); g.translate(x, y, z); return g; };
export const slab = (w, d, h, r, x = 0, y = 0, z = 0) => { const g = block(w, d, h, r, w > 0.3 ? 8 : 3); g.rotateX(-Math.PI / 2); g.translate(x, y + h / 2, z); return g; };   // lying flat, y = its underside

// A heavy foot, an upright rod behind the origin and an arm along z whose end lies at height `at`. Returns the parts by material.
export function stand(at, post, front, r, width = 0.6) {
  const z = -post, top = at + 0.09, R = 0.015, dome = new THREE.SphereGeometry(R, 16, 5, 0, 2 * Math.PI, 0, Math.PI / 2); dome.translate(0, top, z);
  return {
    iron: [slab(width, 0.42, 0.036, 0.05, 0, 0, -0.04), slab(0.09, 0.09, 0.02, 0.03, 0, 0.034, z), board(0.056, 0.062, 0.056, 0.012, 0, at, z), cyl([0.028, at, z], [0.066, at, z], 0.006, 10), cyl([0.066, at, z], [0.084, at, z], 0.019, 12)],
    steel: [cyl([0, 0.04, z], [0, top, z], R, 20), dome, cyl([0, at, z - 0.06], [0, at, front], r, 18)],
  };
}

// strokes: [{ pts: [[x, y]], w }] (see line and text in labGlass.js), drawn flat facing +z, each scaled by k and moved to x, y, z.
export function inked(strokes, k, x, y, z) {
  const pos = [], idx = [];
  for (const { pts, w } of strokes) for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l * w / 2, uy = dy / l * w / 2, o = pos.length / 3;
    for (const [p, s, e] of [[a, 1, -1], [a, -1, -1], [b, 1, 1], [b, -1, 1]]) pos.push(x + k * (p[0] - uy * s + ux * e * 0.6), y + k * (p[1] + ux * s + uy * e * 0.6), z);
    idx.push(o, o + 1, o + 3, o, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry(), n = new Float32Array(pos.length); for (let i = 2; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
