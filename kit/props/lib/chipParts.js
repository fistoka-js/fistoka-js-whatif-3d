// Shared by computer_chip and laptop: flat slabs with a planar UV, merged geometry, oriented bars, painted textures
// (traces with a travelling-pulse hook, a tiny digit font) and a small vertex-colour "screen" builder. No canvas, works in Node.
// Exports: hash, smooth, rbox2, slab, merge, place, bar, rasterTraces, patternTex, mapTex, glowHook, digitsOn, Shapes (screen drawing).

import * as THREE from 'three';
import { detailMap } from './detailMap.js';

export const hash = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Like machines.rbox (a rounded box w x h x d, centred, extruded along z) but light: few segments (about 150 triangles); r <= 0.004 gives a plain box.
export function rbox2(w, h, d, r = 0.02, seg = 3) {
  if (r <= 0.004) return new THREE.BoxGeometry(w, h, d);
  const bv = Math.max(0.001, Math.min(r * 0.45, w / 2.6, h / 2.6, d / 2.6)), x = w / 2 - bv, y = h / 2 - bv, rr = Math.max(0.001, Math.min(r - bv, x, y)), s = new THREE.Shape(), P = Math.PI;
  s.moveTo(-x + rr, -y); s.lineTo(x - rr, -y); s.absarc(x - rr, -y + rr, rr, -P / 2, 0); s.lineTo(x, y - rr); s.absarc(x - rr, y - rr, rr, 0, P / 2);
  s.lineTo(-x + rr, y); s.absarc(-x + rr, y - rr, rr, P / 2, P); s.lineTo(-x, -y + rr); s.absarc(-x + rr, -y + rr, rr, P, 1.5 * P);
  const depth = Math.max(0.001, d - 2 * bv), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 1, curveSegments: seg });
  g.translate(0, 0, -depth / 2); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, 0); return g;   // the bevel leaves the outline a little off centre: recentre
}

// A flat block w (x) by d (z), standing on y = 0 up to h. UV is planar from above: u = x/w, v = 0.5 - z/d (times k).
export function slab(w, d, h, r = 0.01, k = 1) {
  const g = rbox2(w, d, h, r); g.rotateX(-Math.PI / 2); g.translate(0, h / 2, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / w + 0.5) * k, (0.5 - p.getZ(i) / d) * k);
  return g;
}

// Merge geometries (indexed or not) into one non-indexed geometry with position, normal and uv. Inputs are disposed.
export function merge(geos) {
  const parts = geos.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
  for (const g of parts) {
    const c = g.attributes.position.count; if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += c;
  }
  geos.forEach(g => g.dispose()); parts.forEach(g => g.dispose());
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return out;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
export function place(g, x = 0, y = 0, z = 0, ry = 0) { M.compose(V.set(x, y, z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), S1); return g.applyMatrix4(M); }

// A box from point a to point b (lateral width w along `side`, thickness t), a little longer than a-b so bends join.
export function bar(a, b, w, t, side) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), y = d.normalize();
  const x = new THREE.Vector3(...side).normalize(), z = new THREE.Vector3().crossVectors(x, y).normalize();
  const g = new THREE.BoxGeometry(w, L + t, t); g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(0.5)));
  return g;
}

// Traces: lines [{pts:[[u,v],...], ph}] in 0..1 texture space (v up). Returns per pixel mask (0..1), s (0..1 along the line), ph.
export function rasterTraces(W, H, lines, halfW, discs = []) {
  const mask = new Float32Array(W * H), s = new Float32Array(W * H), ph = new Float32Array(W * H), hw = halfW * W;
  const put = (i, j, cov, sv, p) => { const o = j * W + i; if (cov > mask[o]) { mask[o] = cov; s[o] = sv; ph[o] = p; } };
  for (const L of lines) {
    const P = L.pts.map(([u, v]) => [u * W, v * H]); let tot = 0; const cum = [0];
    for (let k = 1; k < P.length; k++) { tot += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); cum.push(tot); }
    for (let k = 1; k < P.length; k++) {
      const [ax, ay] = P[k - 1], [bx, by] = P[k], dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1, len = Math.sqrt(len2);
      for (let j = Math.max(0, Math.floor(Math.min(ay, by) - hw - 1)); j <= Math.min(H - 1, Math.ceil(Math.max(ay, by) + hw + 1)); j++)
        for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - hw - 1)); i <= Math.min(W - 1, Math.ceil(Math.max(ax, bx) + hw + 1)); i++) {
          const t = Math.min(1, Math.max(0, ((i + 0.5 - ax) * dx + (j + 0.5 - ay) * dy) / len2)), d = Math.hypot(i + 0.5 - ax - t * dx, j + 0.5 - ay - t * dy);
          const cov = Math.min(1, Math.max(0, hw + 0.5 - d)); if (cov > 0) put(i, j, cov, (cum[k - 1] + t * len) / tot, L.ph ?? 0);
        }
    }
  }
  for (const [u, v, r, sv, p] of discs) { // round pads at the end of a trace
    const cx = u * W, cy = v * H, R = r * W;
    for (let j = Math.max(0, Math.floor(cy - R - 1)); j <= Math.min(H - 1, Math.ceil(cy + R + 1)); j++) for (let i = Math.max(0, Math.floor(cx - R - 1)); i <= Math.min(W - 1, Math.ceil(cx + R + 1)); i++)
      put(i, j, Math.min(1, Math.max(0, R + 0.5 - Math.hypot(i + 0.5 - cx, j + 0.5 - cy))), sv, p);
  }
  return { mask, s, ph, W, H };
}

const tex = (data, W, H, mip) => {
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = !!mip; t.needsUpdate = true; return t;
};
// Pattern texture for the pulse hook: r = amount, g = place along the path (or block id), b = phase. Plain data, not a colour.
export function patternTex(W, H, fn) {
  const d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [r, g, b] = fn(i, j), o = 4 * (j * W + i); d[o] = Math.round(255 * r); d[o + 1] = Math.round(255 * g); d[o + 2] = Math.round(255 * b); d[o + 3] = 255; }
  return tex(d, W, H, false);
}
// Colour + normal map from paint(i, j) -> [r, g, b, height]; the colour map is sRGB. Caller disposes both.
export function mapTex(W, H, paint, strength = 1) {
  const m = detailMap(THREE, W, H, paint, strength); m.map.colorSpace = THREE.SRGBColorSpace; return m;
}

// Lets a material show travelling pulses (mode 0: along the traces of the pattern) or flickering blocks (mode 1) as light of
// its own. Everything is a function of time and amount only, so the picture is the same for the same time. Needs a map (for vMapUv).
export function glowHook(m, pat, tone, mode, freq = 3, boost = 1.2) {
  const u = { uPat: { value: pat }, uAct: { value: 0 }, uTime: { value: 0 }, uTone: { value: new THREE.Color(tone) }, uMode: { value: mode }, uFreq: { value: freq }, uBoost: { value: boost } };
  const before = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    before.call(m, s); Object.assign(s.uniforms, u);
    s.fragmentShader = 'uniform sampler2D uPat; uniform float uAct, uTime, uMode, uFreq, uBoost; uniform vec3 uTone;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{ vec4 pt = texture2D(uPat, vMapUv);
  float f = 1.0 - fract(pt.g * uFreq - uTime * 0.5 + pt.b);   // 0 at the front of the pulse (it runs toward larger pt.g), growing behind it
  float pulse = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.12, 0.42, f));
  float blk = 0.5 + 0.5 * sin(uTime * (0.8 + 2.4 * pt.g) + pt.g * 40.0 + pt.b * 6.0); blk *= blk * (0.35 + 0.65 * pt.b);
  totalEmissiveRadiance += uTone * mix(pulse, blk, uMode) * pt.r * uAct * uBoost; }`);
  };
  m.customProgramCacheKey = () => 'kit-rim+chipglow';
  return u;
}

// A 3x5 digit font for part numbers: digitsOn(text, px, py, x0, y0, sc) is true when the pixel (px, py) is on a letter.
const G = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
export function digitsOn(text, px, py, x0, y0, sc) {
  const gx = Math.floor((px - x0) / sc), gy = Math.floor((py - y0) / sc); if (gx < 0 || gy < 0 || gy > 4) return false;
  const c = text[Math.floor(gx / 4)], cx = gx % 4; if (!c || cx > 2 || !G[c]) return false; return G[c][gy * 3 + cx] === '1';
}

// Flat 2D shapes in one vertex-coloured geometry (a screen). Coordinates in the screen's own units, y up; later shapes are drawn over earlier ones.
export function Shapes() {
  const P = [], C = [];
  const tri = (a, b, c, col) => { if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b];   // always counter-clockwise: the screen material is single-sided
    for (const p of [a, b, c]) { P.push(p[0], p[1], 0); C.push(col[0], col[1], col[2], col[3] ?? 1); } };
  const rgba = (c, a = 1) => { const k = new THREE.Color(c); return [k.r, k.g, k.b, a]; };
  const self = {
    rect(x, y, w, h, c, a) { const k = rgba(c, a); tri([x, y], [x + w, y], [x + w, y + h], k); tri([x, y], [x + w, y + h], [x, y + h], k); return self; },
    grad(x, y, w, h, c00, c10, c11, c01) { const k = [c00, c10, c11, c01].map(c => rgba(c)); const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      for (const t of [[0, 1, 2], [0, 2, 3]]) for (const i of t) { P.push(p[i][0], p[i][1], 0); C.push(...k[i]); } return self; },
    rrect(x, y, w, h, r, c, a) { const k = rgba(c, a), pts = [], n = 4; r = Math.min(r, w / 2, h / 2);
      for (const [cx, cy, a0] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) for (let i = 0; i <= n; i++) { const t = (a0 + 90 * i / n) * Math.PI / 180; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
      for (let i = 1; i < pts.length - 1; i++) tri(pts[0], pts[i], pts[i + 1], k); return self; },
    disc(x, y, r, c, a, n = 20, sx = 1) { const k = rgba(c, a); for (let i = 0; i < n; i++) { const t0 = i / n * 2 * Math.PI, t1 = (i + 1) / n * 2 * Math.PI; tri([x, y], [x + r * sx * Math.cos(t0), y + r * Math.sin(t0)], [x + r * sx * Math.cos(t1), y + r * Math.sin(t1)], k); } return self; },
    line(x0, y0, x1, y1, w, c, a) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2, k = rgba(c, a);
      tri([x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], k); tri([x0 + nx, y0 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny], k); return self; },
    tri(a, b, c, col, al) { tri(a, b, c, rgba(col, al)); return self; },
    geometry(box) { if (box) for (let i = 0; i < P.length; i += 3) { P[i] = Math.min(box[2], Math.max(box[0], P[i])); P[i + 1] = Math.min(box[3], Math.max(box[1], P[i + 1])); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); return g; },
  };
  return self;
}
