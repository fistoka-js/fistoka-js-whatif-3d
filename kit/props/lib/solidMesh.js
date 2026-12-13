// Shared by the body props: turns a solid function f(x, y, z) (below 0 inside, above 0 outside, roughly the distance)
// into one smooth closed surface, so blended parts have no joints. The same method as tooth.js, for any shape.
// Exports: smin, smax (blended minimum and maximum, k = width of the blend), distances to simple shapes to build from:
//          segment (a straight tapering rod), rod (a bent one), egg, outline (a flat closed shape),
//          openness and skinTone (shading of folds), slope(f, p, e) -> the direction in which f grows, solidMesh(f, lo, hi, step, cut) -> { skin, face },
//          clip(tris, f) -> the part where f < 0, toGeo(THREE, tris, opts) -> geometry,
//          vertexPaint(m) and paintFace(THREE, m, n, paint, skin) -> the material m, painted, glowing in its painted colours.
// "tris" is a list of [x, y, z] corner points, three per triangle, counter-clockwise from outside.

import { detailMap } from './detailMap.js';

export const smin = (a, b, k) => { const h = Math.max(0, 1 - Math.abs(a - b) / k); return Math.min(a, b) - h * h * k / 4; };
export const smax = (a, b, k) => -smin(-a, -b, k);

// Distance from (x, y, z) to the rod a -> b with radius ra at a and rb at b.
export function segment(x, y, z, a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
}

// An egg with half sizes r = [x, y, z] round c.
export const egg = (x, y, z, c, r) => (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(...r);

const spline = (THREE, pts, n, closed) => new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)), closed).getPoints(n).map(p => p.toArray());
// A smooth bent rod through [x, y, z, radius] points, cut into n straight pieces; returns its distance function.
export function rod(THREE, pts, n) {
  const c = spline(THREE, pts, n, false), r = c.map((_, i) => { const k = Math.min(pts.length - 1.001, i / n * (pts.length - 1)), a = Math.floor(k); return pts[a][3] + (pts[a + 1][3] - pts[a][3]) * (k - a); });
  return (x, y, z) => { let d = 1e9; for (let i = 0; i < n; i++) d = Math.min(d, segment(x, y, z, c[i], c[i + 1], r[i], r[i + 1])); return d; };
}
// A smooth closed flat shape through [x, y] points; returns the distance to its edge, below 0 inside.
export function outline(THREE, pts, n) {
  const e = spline(THREE, pts, n, true);
  return (x, y) => {
    let m = 1e9, inside = false;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = e[i], [bx, by] = e[i + 1], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      m = Math.min(m, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
      if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(m) : Math.sqrt(m);
  };
}
// How open the surface of f is at p: 1 = nothing near in front of it, lower in folds and hollows (used to shade them).
export function openness(f, p) {
  const g = slope(f, p, 0.4), l = Math.hypot(...g) || 1; let a = 0;
  for (const s of [1.5, 3.5, 7]) a += Math.min(1, Math.max(0, f(p[0] + g[0] / l * s, p[1] + g[1] / l * s, p[2] + g[2] / l * s) / s)) / 3;
  return a;
}
// Skin colour multiplier for that openness: folds go a little darker and redder.
export const skinTone = (f, p) => { const a = openness(f, p); return [0.62 + 0.38 * a, 0.42 + 0.58 * a, 0.36 + 0.64 * a]; };

export function slope(f, [x, y, z], e) {
  return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)].map(v => v / (2 * e));
}

// One point per grid cell the surface crosses, joined across crossed edges. cut = keep only z < 0 and close it with a flat
// face at exactly z 0 (returned apart, as "face"); the face and the skin share their rim points, so there is no gap.
export function solidMesh(f, lo, hi, step, cut = false) {
  const [nx, ny, nz] = lo.map((v, q) => Math.ceil((hi[q] - v) / step) + 1);
  const at = (i, j, k) => (i * ny + j) * nz + k, val = new Float32Array(nx * ny * nz), cell = new Map(), skin = [], face = [];
  const P = (i, j, k) => [lo[0] + i * step, lo[1] + j * step, lo[2] + k * step];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { const p = P(i, j, k); val[at(i, j, k)] = cut && p[2] > 0 ? p[2] : f(...p); }
  const point = (i, j, k) => {
    const id = at(i, j, k);
    if (cell.has(id)) return cell.get(id);
    const sum = [0, 0, 0]; let n = 0;
    for (let c = 0; c < 8; c++) for (let ax = 0; ax < 3; ax++) {
      if (c >> ax & 1) continue;
      const a = [i + (c & 1), j + (c >> 1 & 1), k + (c >> 2 & 1)], b = a.slice(); b[ax]++;
      const va = val[at(...a)], vb = val[at(...b)];
      if (va < 0 === vb < 0) continue;
      const p = P(...a); p[ax] += step * va / (va - vb);
      for (let q = 0; q < 3; q++) sum[q] += p[q];
      n++;
    }
    const p = sum.map(v => v / n), flat = cut && P(i, j, k + 1)[2] > 0;
    if (flat) p[2] = 0;
    const inside = flat && [0, 1, 2, 3].every(c => val[at(i + (c & 1), j + (c >> 1), k)] < 0);
    if (!inside) for (let r = 0; r < 2; r++) {                    // pull the point onto the true surface
      const g = slope(f, p, step / 10); if (flat) g[2] = 0;
      const l2 = Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2), s = Math.max(-0.35 * step, Math.min(0.35 * step, f(...p) / l2));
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
    const flat = cut && q.every(p => p[2] === 0);
    const area = (r, s, t) => (q[s][0] - q[r][0]) * (q[t][1] - q[r][1]) - (q[s][1] - q[r][1]) * (q[t][0] - q[r][0]);
    const len = (r, s) => Math.hypot(...[0, 1, 2].map(m => q[r][m] - q[s][m]));
    // Split along the better diagonal: on the flat face the one that does not fold over at the rim, on the skin the shorter.
    if (flat ? Math.min(area(0, 1, 2), area(0, 2, 3)) < Math.min(area(1, 2, 3), area(1, 3, 0)) : len(1, 3) < len(0, 2)) q.push(q.shift());
    (flat ? face : skin).push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  return { skin, face };
}

// Keeps the part of the triangles where f(x, y, z) < 0, cutting the ones the line crosses.
export function clip(tris, f) {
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

// opts: normal(p) -> a direction of any length (left out: a flat cut face, +z); color(p) -> [r, g, b] multiplied with the
// material's colour (it needs vertexColors); uv(p) -> [u, v]. Corners that are the same point share one vertex.
export function toGeo(THREE, tris, { normal, color, uv } = {}) {
  const ids = new Map(), idx = [], pos = [], nor = [], col = [], uvs = [];
  for (const p of tris) {
    if (!ids.has(p)) {
      ids.set(p, ids.size); pos.push(...p);
      const n = normal ? normal(p) : [0, 0, 1], l = Math.hypot(...n) || 1;
      nor.push(n[0] / l, n[1] / l, n[2] / l);
      if (color) col.push(...color(p));
      if (uv) uvs.push(...uv(p));
    }
    idx.push(ids.get(p));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  return geo;
}

// The engine's glow is one flat colour over a whole material (white on a painted one). The two below make it follow the paint.
const patch = (m, key, change) => { const rim = m.onBeforeCompile; m.onBeforeCompile = shader => { rim(shader); change(shader); }; m.customProgramCacheKey = () => key; return m; };
const after = (shader, chunk, code) => { shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };

// Switches a kit material to vertex colours.
export const vertexPaint = m => { m.vertexColors = true; return patch(m, 'kit-rim-vertex-glow', shader => after(shader, 'emissivemap_fragment', 'totalEmissiveRadiance *= vColor;')); };

// Paints the white kit material m of a flat cut face with detailMap, n x n pixels. paint(i, j) returns [r, g, b, height, k]:
// where k is 1 the pixel is multiplied with the colour of the material "skin", whatever that is at the moment; 0 = as painted.
export function paintFace(THREE, m, n, paint, skin) {
  const mask = [], { map, normalMap } = detailMap(THREE, n, n, (i, j) => { const c = paint(i, j); mask[j * n + i] = c[4]; return c; });
  mask.forEach((k, i) => { map.image.data[4 * i + 3] = Math.round(255 * k); });
  map.colorSpace = THREE.SRGBColorSpace; m.map = map; m.normalMap = normalMap;
  return patch(m, 'kit-rim-cut-face', shader => {
    shader.uniforms.uSkin = { value: skin.color };
    shader.fragmentShader = 'uniform vec3 uSkin;\n' + shader.fragmentShader;
    after(shader, 'map_fragment', 'diffuseColor = vec4(diffuse * sampledDiffuseColor.rgb * mix(vec3(1.0), uSkin, sampledDiffuseColor.a), opacity);');
    after(shader, 'emissivemap_fragment', 'totalEmissiveRadiance *= diffuseColor.rgb;');
  });
}
