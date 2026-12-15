// Prop: waterfall. Water goes over a rock lip, falls as a sheet that thins and breaks into drops, and lands in a pool with foam, ripples, spray and mist.
// Exports: meta, build(params, ctx), KINDS, G, headOf(q), crestSpeed(q), nappeOffset(q, dropM) (metres out from the lip), fallTime(dropM), speedAt(q, dropM).
// Kinds: plunge (tall narrow fall into a round pool), curtain (wide, bows forward as it falls, low and thick), cascade (four steps, each landing in a ledge pool).
// Sources. Free fall from rest: z = g t^2 / 2, v = g t, g = 9.81 m/s^2: Wikipedia "Free fall". A jet that leaves a lip sideways at speed u keeps u and falls
//   z = g t^2 / 2, so the sheet bows out like a parabola: same page ("Projectile motion" gives x = u t).
// Water going over a crest: Q = C L H^(3/2) (broad crest, n = 3/2): Wikipedia "Weir". I use critical flow over the crest (my own algebra, not a source value):
//   depth yc = 2/3 H, speed vc = sqrt(g yc), flow per metre of width q = vc yc = sqrt(g) (2/3)^1.5 H^1.5 = 1.705 H^1.5 (m^2/s), the same H^(3/2) form as the weir page.
// The sheet keeps q = v x thickness, so it thins as 1/v while it speeds up (continuity; also the pipe_flow prop). A thin sheet breaks into streaks and drops: by eye (depth scale 8 to 45 m).
// Pattern and drops are pinned to the water itself: a bit of water that left the lip at time t0 is at depth z(t - t0) at time t, so the streaks run down at the true speed.
// By eye: all sizes and metres-per-unit (plunge 25, curtain 14.8, cascade 12), the flow maxima (1.7, 2.6, 0.9 m^2/s per metre), the width narrowing at low flow,
//   the curtain's bow (grows with depth below the lip), rock shapes and colours, foam, spray and mist sizes and heights (larger than true scale so they show), water colours (tea = tannin brown, glacial = milky rock flour; not checked).
// Not checked: air drag, wind, real foam physics; the pool never overflows.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { makeSprites } from './lib/sprites.js';
import { hash01 } from '../engine/rng.js';

export const G = 9.81;
const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); }, fr = v => v - Math.floor(v);
export const headOf = q => Math.pow(Math.max(0, q) / 1.705, 2 / 3), crestSpeed = q => Math.sqrt(G * 2 / 3 * headOf(q));
export const fallTime = dropM => Math.sqrt(2 * dropM / G), nappeOffset = (q, dropM) => crestSpeed(q) * fallTime(dropM), speedAt = (q, dropM) => Math.hypot(crestSpeed(q), G * fallTime(dropM));

// z of the water at depth d (units): a = place across the fall (-1..1). A curved fall starts straight on the lip and bows forward as it drops.
const zAt = (f, vc, m, a, d) => f.z + f.arc * Math.min(1, a * a) * Math.min(1, d / f.drop) + vc * fallTime(d * m) / m;

// m = metres per scene unit, qmax = flow per metre of width at flow 1. falls: lip (x, z, y), drop and width w in units, crest arc. pools: patch of still or running water.
export const KINDS = {
  plunge: { m: 25, qmax: 1.7, ns: 90, nm: 40, nd: 70,
    falls: [{ x: 0, z: -0.08, y: 2.4, drop: 2.26, w: 0.55, arc: 0, nu: 10, ns: 26, pool: 0 }],
    pools: [{ x: 0, y: 0.14, z: 0.4, rx: 1.05, rz: 0.8, p: 2.2, fall: 0 }, { x: 0, y: 2.39, z: -0.78, rx: 0.3, rz: 0.7, p: 5, run: 1 }],
    rocks: [[-1, 1, 0, 2.34, -1.5, -0.1, 0.06], [-1.6, -0.42, 0, 2.8, -1.5, 0.3, 0.07], [0.42, 1.6, 0, 2.8, -1.5, 0.3, 0.07], [-1.7, 1.7, 0, 0.12, -0.1, 1.6, 0.03]], ring: [0, 0.4, 1.2, 0.95] },
  curtain: { m: 14.8, qmax: 2.6, ns: 160, nm: 60, nd: 100,
    falls: [{ x: 0, z: -0.08, y: 1.35, drop: 1.2, w: 2.6, arc: 0.35, nu: 28, ns: 20, pool: 0, line: 1 }],
    pools: [{ x: 0, y: 0.15, z: 0.6, rx: 1.85, rz: 0.85, p: 2.4, fall: 0 }, { x: 0, y: 1.34, z: -0.8, rx: 1.25, rz: 0.72, p: 8, run: 1 }],
    rocks: [[-1.9, 1.9, 0, 1.29, -1.5, -0.12, 0.05], [-2.1, -1.2, 0, 1.33, -1.5, 0.5, 0.05], [1.2, 2.1, 0, 1.33, -1.5, 0.5, 0.05], [-2.2, 2.2, 0, 0.13, -0.1, 1.7, 0.03]], ring: [0, 0.6, 1.9, 1] },
  cascade: { m: 12, qmax: 0.9, ns: 28, nm: 10, nd: 16,
    falls: [0, 1, 2, 3].map(i => ({ x: [0, 0.25, -0.2, 0.15][i], z: i ? -0.8 + 0.54 * i + 0.22 : -0.3, y: 2 - 0.5 * i, drop: i < 3 ? 0.48 : 0.36, w: [0.9, 0.8, 1, 0.9][i], arc: 0.04, nu: 10, ns: 14, pool: i + 1 })),
    pools: [...[0, 1, 2, 3].map(i => ({ x: [0, 0.25, -0.2, 0.15][i], y: 2 - 0.5 * i - 0.01, z: -0.8 + 0.54 * i, rx: [0.9, 0.8, 1, 0.9][i] / 2 + 0.2, rz: i ? 0.22 : 0.5, p: 3.5, fall: i - 1, run: i ? 0 : 1 })), { x: 0.15, y: 0.12, z: 1.62, rx: 0.8, rz: 0.5, p: 2.4, fall: 3 }],
    rocks: [[-0.9, 0.9, 0, 1.94, -1.5, -0.3, 0.05], ...[1, 2, 3].map(i => [[-0.85, -0.98, -0.65][i - 1], 0.93 + 0.02 * i, 0, 2 - 0.5 * i - 0.05, -0.8 + 0.54 * i - 0.42, -0.8 + 0.54 * i + 0.22, 0.04]), [-1.2, 1.2, 0, 0.1, 0.7, 2.2, 0.03]], ring: [0.15, 1.62, 0.8, 0.5] },
};
const WATERS = { clear: [[0.2, 0.62, 0.72], [0.05, 0.25, 0.35], [0.96, 0.99, 1]], glacial: [[0.35, 0.8, 0.8], [0.12, 0.5, 0.58], [0.97, 1, 1]], tea: [[0.5, 0.3, 0.12], [0.22, 0.11, 0.04], [0.95, 0.87, 0.74]] };

export const meta = {
  name: 'waterfall',
  summary: 'A waterfall: falling sheet, foam, spray and mist, pool below; tall plunge, wide curtain or stepped cascade.',
  notes: 'Water falls at true free-fall speed. Animate flow 0 (dry) to 1 (full). Good for erosion, power, tall-cliff stories.',
  tags: ['science', 'nature', 'water', 'landscape'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'rock colour' },
    kind: { type: 'enum', values: ['plunge', 'curtain', 'cascade'], default: 'plunge', doc: 'plunge: tall narrow; curtain: wide, thick; cascade: four steps' },
    water: { type: 'enum', values: ['clear', 'glacial', 'tea'], default: 'clear', doc: 'water colour: clear blue-green, milky glacial, brown tea' },
  },
  ownColor: () => '#77716a',
  animatable: { flow: { min: 0, max: 1, default: 1, doc: 'how much water goes over the lip: 0 dry, 1 full; changes width, thickness, speed, spray' } },
};

const n3 = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), u = a => a * a * (3 - 2 * a), fx = u(x - ix), fy = u(y - iy), fz = u(z - iz), h = (a, b, c) => hash01(a + b * 57 + c * 113), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(ix, iy, iz), h(ix + 1, iy, iz), fx), L(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy), L(L(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), L(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy), fz); };

const NOISE = `float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }\n`;
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const SHEET_V = `attribute float aTau, aDm, aU; varying float vTau, vDm, vU; void main() { vTau = aTau; vDm = aDm; vU = aU; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const SHEET_F = `uniform float uT, uOpacity, uVc, uQ, uFade, uWM, uSeed; uniform vec3 uWater, uFoam; varying float vTau, vDm, vU;\n${NOISE}
void main() {
  float t0 = uT - vTau, x = vU * uWM, v = sqrt(uVc * uVc + 19.62 * vDm), thick = uQ / v;                        // t0: when this water left the lip
  float st = 0.6 * vn(vec2(x * 2.2, t0 * 0.7 + uSeed)) + 0.4 * vn(vec2(x * 7.0, t0 * 1.9 + uSeed * 3.0)), surge = vn(vec2(x * 0.4, t0 * 1.3 + uSeed));
  float br = smoothstep(8.0, 45.0, vDm), a0 = 1.0 - exp(-thick * 45.0);                                         // br: how broken up; a0: thinner sheet, clearer
  float keep = smoothstep(br * 0.75 - 0.12, br * 0.75 + 0.05, st), edge = smoothstep(0.0, 0.06 + 0.1 * br, min(vU, 1.0 - vU) + (st - 0.5) * 0.05);
  float foam = clamp(0.12 + br * 0.9 + surge * 0.2 + (st - 0.5) * 0.5, 0.0, 1.0);
  vec3 col = mix(uWater * (0.85 + 0.3 * st), uFoam, foam);
  gl_FragColor = vec4(col, clamp(a0, 0.25, 1.0) * keep * edge * uFade * uOpacity);
${END}}`;
const POOL_V = `attribute vec3 aP; varying vec2 vP; varying float vR; void main() { vP = aP.xy; vR = aP.z; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const POOL_F = `uniform float uT, uOpacity, uStr, uSeed, uRun; uniform vec3 uWater, uDeep, uFoam, uLine; uniform vec2 uDir, uImp; varying vec2 vP; varying float vR;\n${NOISE}
void main() {
  vec2 q = vP, mq = q - uDir * uT; float lx = clamp(q.x - uImp.x, -uLine.x, uLine.x), a = lx / uLine.y, d = length(q - uImp - vec2(lx, uLine.z * a * a));   // uLine: landing half width, fall half width, arc
  float s = mix(0.55 * vn(q * 9.0 + uSeed) + 0.3 * vn(q * 23.0), 0.55 * vn(mq * 9.0 + uSeed) + 0.3 * vn(mq * 23.0), uRun);   // fixed scroll speed; flow only fades it in
  float ring = sin(60.0 * d - 5.5 * uT) * exp(-2.2 * d) * uStr, foam = uStr * (exp(-d * d * 22.0) * (0.55 + 0.45 * vn(q * 30.0 + uT * 2.0)) + 0.35 * exp(-d * 3.0) * vn(q * 40.0 - vec2(0.0, uT * 3.0)));
  foam += 0.7 * smoothstep(0.8, 1.0, vR) * vn(q * 28.0 + uSeed) + 0.5 * smoothstep(0.0, 0.6, length(uDir)) * vn(q * 55.0 - uDir * uT * 3.0) * 0.3 * uRun;
  vec3 col = mix(uDeep, uWater, 0.35 + 0.5 * s) * (1.0 + 0.25 * ring); col = mix(col, uFoam, clamp(foam, 0.0, 1.0));
  gl_FragColor = vec4(col, uOpacity);
${END}}`;

function rockGeo(boxes, ring, falls, rng) {   // boxes and boulders pushed about by noise, flat colours per vertex (strata, moss on top, dark where wet), all in one geometry
  const P = [], C = [], I = [];
  const add = g => {
    const a = g.attributes.position, o = P.length / 3;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i); P.push(x, y, z);
      const strata = 0.82 + 0.28 * n3(x * 0.5, y * 9, z * 0.5), top = g.attributes.normal ? g.attributes.normal.getY(i) : 0, wet = falls.some(f => Math.abs(x - f.x) < f.w / 2 + 0.1 && y < f.y && y > f.y - f.drop - 0.05 && z < f.z + 0.3) ? 0.55 : 1;
      C.push(strata * wet * (top > 0.6 ? 0.8 : 1), strata * wet * (top > 0.6 ? 1.05 : 1), strata * wet * (top > 0.6 ? 0.7 : 1));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.array[i] + o); else for (let i = 0; i < a.count; i++) I.push(o + i);
  };
  const push = (g, rough, y0) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 2 * rough;
    a.setXYZ(i, x + k * (n3(x * 2.3 + 5, y * 2.3, z * 2.3) - 0.5), Math.max(y0, y + 0.4 * k * (n3(x * 2.3, y * 2.3 + 9, z * 2.3) - 0.5)), z + k * (n3(x * 2.3, y * 2.3, z * 2.3 + 17) - 0.5)); } return g; };
  for (const [x0, x1, y0, y1, z0, z1, rough] of boxes) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, Math.min(14, Math.ceil((x1 - x0) / 0.22)), Math.min(12, Math.ceil((y1 - y0) / 0.25)), Math.min(12, Math.ceil((z1 - z0) / 0.22)));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); add(push(g, rough, y0));
  }
  const [cx, cz, rx, rz] = ring;
  const last = falls[falls.length - 1];
  for (let i = 0; i < 14; i++) { const ang = Math.PI * (0.9 + 1.2 * (i + rng() * 0.6) / 14) * 1 + Math.PI * 0.0, r = 0.14 + 0.16 * rng();   // boulders on the back and sides of the pool
    const x = cx + (rx + r * 0.6) * Math.cos(ang), z = cz + (rz + r * 0.6) * Math.sin(ang);
    if (Math.abs(x - last.x) < last.w / 2 + r && z > last.z - r) continue;   // none in front of the foot of the fall
    const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, 0.7, 1); g.translate(x, 0.1 + r * 0.25, z); add(push(g, 0.04, 0)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  return geo;
}

function poolGeo(p, rng) {   // a flat patch with a wobbly superellipse edge; aP = place on the patch and how far out
  const n = 44, pos = [0, p.y, 0], loc = [0, 0, 0], idx = [], ph = rng() * 9;
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c) / p.rx, p.p) + Math.pow(Math.abs(s) / p.rz, p.p), -1 / p.p) * (1 + 0.06 * (n3(c * 1.5 + ph, s * 1.5, 0) - 0.5));
    pos.push(c * r, p.y, s * r); loc.push(c * r, s * r, 1); idx.push(0, 1 + i, 1 + (i + 1) % n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v, i) => v + (i % 3 === 0 ? p.x : i % 3 === 2 ? p.z : 0)), 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(loc, 3)); g.setIndex(idx);
  return g;
}

export function build(params, ctx) {
  const K = KINDS[params.kind] ?? KINDS.plunge, [WATER, DEEP, FOAM] = WATERS[params.water] ?? WATERS.clear, m = K.m, gs = G / m, made = [], keep = x => { made.push(x); return x; };
  const object = new THREE.Group(), v3 = a => new THREE.Vector3(...a);
  const rockMat = keep(ctx.mat.solid(ctx.color(params.color ?? '#77716a'), { rough: 0.9, flat: true, rim: 0.12 })); rockMat.vertexColors = true;
  const rock = new THREE.Mesh(keep(rockGeo(K.rocks, K.ring, K.falls, ctx.rng)), rockMat); rock.name = 'rock'; object.add(rock);
  // sheets
  const sheets = K.falls.map((f, k) => {
    const nu = f.nu, ns = f.ns, N = (nu + 1) * (ns + 1), pos = new Float32Array(N * 3), tau = new Float32Array(N), dm = new Float32Array(N), au = new Float32Array(N), idx = [];
    for (let j = 0; j <= ns; j++) for (let i = 0; i <= nu; i++) { const o = j * (nu + 1) + i, d = f.drop * Math.pow(j / ns, 1.7); dm[o] = d * m; tau[o] = fallTime(d * m); au[o] = i / nu; if (j < ns && i < nu) idx.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1); }
    const g = keep(new THREE.BufferGeometry()), pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('aTau', new THREE.BufferAttribute(tau, 1)); g.setAttribute('aDm', new THREE.BufferAttribute(dm, 1)); g.setAttribute('aU', new THREE.BufferAttribute(au, 1)); g.setIndex(idx);
    const mat = keep(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uOpacity: { value: 1 }, uVc: { value: 1 }, uQ: { value: 1 }, uFade: { value: 1 }, uWM: { value: f.w * m }, uSeed: { value: k * 7.3 }, uWater: { value: v3(WATER) }, uFoam: { value: v3(FOAM) } }, vertexShader: SHEET_V, fragmentShader: SHEET_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'sheet'; mesh.renderOrder = 2; mesh.frustumCulled = false; object.add(mesh);
    return { f, pos, pa, mat, nu, ns, dm, tau };
  });
  const pools = K.pools.map((p, k) => {
    const mat = keep(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uOpacity: { value: 1 }, uStr: { value: 0 }, uSeed: { value: k * 3.1 }, uRun: { value: 0 }, uLine: { value: new THREE.Vector3(0, 1, 0) }, uWater: { value: v3(WATER) }, uDeep: { value: v3(DEEP) }, uFoam: { value: v3(FOAM) }, uDir: { value: new THREE.Vector2(0, p.run ? Math.max(0.12, crestSpeed(K.qmax) / m) : 0) }, uImp: { value: new THREE.Vector2(9, 9) } }, vertexShader: POOL_V, fragmentShader: POOL_F, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(keep(poolGeo(p, ctx.rng)), mat); mesh.name = 'pool'; object.add(mesh); return { p, mat };
  });
  const total = K.falls.length * (K.ns + K.nm + K.nd), sp = makeSprites(THREE, total, FOAM); keep(sp.geo); keep(sp.mat); sp.mesh.name = 'spray'; sp.mesh.renderOrder = 3; object.add(sp.mesh);
  const R = (k, j, n) => hash01(k * 977 + j * 13.7 + n * 3.91 + 0.5);
  sp.park(K.falls[0].x, K.pools[K.falls[0].pool].y + 0.02, K.falls[0].z);

  const pose = (t, flow) => {
    const q = K.qmax * flow, vc = crestSpeed(q), wet = 0.45 + 0.55 * Math.sqrt(flow), fade = ss(0, 0.06, flow); let si = 0;
    sheets.forEach(({ f, pos, pa, mat, nu, ns, dm }, k) => {
      for (let j = 0; j <= ns; j++) for (let i = 0; i <= nu; i++) { const o = j * (nu + 1) + i, u = i / nu, d = f.drop * Math.pow(j / ns, 1.7);
        pos[o * 3] = f.x + (u - 0.5) * f.w * wet; pos[o * 3 + 1] = f.y - d; pos[o * 3 + 2] = zAt(f, vc, m, 2 * u - 1, d); }
      pa.needsUpdate = true; const U = mat.uniforms; U.uT.value = t; U.uVc.value = vc; U.uQ.value = q; U.uFade.value = fade; U.uWM.value = f.w * m * wet;
      const dropM = f.drop * m, power = Math.min(1, dropM / 50) * (0.35 + 0.65 * flow), yi = K.pools[f.pool].y, xi = f.x, zi = a => zAt(f, vc, m, a, f.drop);   // zi(a): landing z, a = place across (-1..1)
      const wide = 0.6 + 0.4 * Math.min(1, f.w);
      for (let j = 0; j < K.ns; j++, si++) {   // spray: drops thrown up and out by the landing, then falling back (g scaled to the picture)
        const P = 1.2 + 1.3 * R(k, j, 2), ph = fr(t / P + R(k, j, 3)), age = ph * P, ang = (R(k, j, 4) - 0.5) * 2.6, vh = (0.12 + 0.5 * R(k, j, 5)) * wide, vy = (0.25 + 0.8 * R(k, j, 6)) * (0.5 + 0.5 * power), Lf = Math.min(P, 2 * vy / gs);
        if (age > Lf || fade < 0.01) { sp.set(si, 0, 0, 0, 0, 0, 0); continue; }
        sp.set(si, xi + (R(k, j, 7) - 0.5) * f.w * wet + Math.sin(ang) * vh * age, yi + 0.01 + vy * age - 0.5 * gs * age * age, zi(2 * R(k, j, 7) - 1) + Math.cos(ang) * vh * age,0.012 + 0.016 * R(k, j, 8), 0.012 + 0.016 * R(k, j, 8), 0.9 * fade * Math.sin(Math.PI * age / Lf), 1);
      }
      for (let j = 0; j < K.nm; j++, si++) {   // mist: big soft puffs that rise, spread and thin out
        const P = 3 + 3 * R(k, j, 12), ph = fr(t / P + R(k, j, 13)), age = ph * P, rise = (0.1 + 0.18 * R(k, j, 14)) * (0.3 + 0.7 * power * 2);
        sp.set(si, xi + (R(k, j, 15) - 0.5) * f.w * wet + (R(k, j, 16) - 0.5) * 0.2 * age, yi + 0.04 + rise * age, zi(2 * R(k, j, 15) - 1) + 0.05 * age + (R(k, j, 17) - 0.3) * 0.2, 0.09 + 0.05 * age * (0.5 + power), 0.09 + 0.05 * age * (0.5 + power), 0.32 * fade * (0.3 + 0.7 * power) * Math.pow(Math.sin(Math.PI * ph), 1.5), 0);
      }
      for (let j = 0; j < K.nd; j++, si++) {   // drops that came off the sheet: they start with the sheet's speed and then fall freely
        const fd = 0.3 + 0.7 * R(k, j, 22), d0 = f.drop * fd, d0m = d0 * m, v0 = Math.hypot(vc, G * fallTime(d0m)), rem = (f.drop - d0) * m, tl = (-v0 + Math.sqrt(v0 * v0 + 2 * G * rem)) / G, s0 = G * fallTime(d0m), P = (-s0 + Math.sqrt(s0 * s0 + 2 * G * rem)) / G + 0.4 + 0.8 * R(k, j, 23), age = fr(t / P + R(k, j, 24)) * P;
        if (age > tl || fade < 0.01) { sp.set(si, 0, 0, 0, 0, 0, 0); continue; }
        const sx = 0.005 + 0.005 * R(k, j, 25), v = v0 + G * age, y = f.y - d0 - (v0 * age + 0.5 * G * age * age) / m;
        const a = (R(k, j, 26) - 0.5) * 1.1;   // the period above does not follow flow (so animating it cannot shuffle drops); they fade out just before landing
        sp.set(si, f.x + a * f.w * wet, Math.max(yi + 0.01, y), zAt(f, 0, m, 2 * a, f.y - Math.max(yi + 0.01, y)) + vc * (fallTime(d0m) + age) / m + 0.01, sx, sx + v / m * 0.03, 0.75 * fade * Math.min(1, dropM / 30) * ss(0, 0.15, age) * ss(0, 0.1, tl - age), 1);
      }
    });
    sp.flush();
    pools.forEach(({ p, mat }) => {
      const U = mat.uniforms, f = p.fall >= 0 ? K.falls[p.fall] : null; U.uT.value = t;
      if (f) { const dropM = f.drop * m; U.uImp.value.set(f.x - p.x, f.z + nappeOffset(K.qmax * flow, dropM) / m - p.z); U.uStr.value = flow * Math.min(1, 0.4 + dropM / 60); if (f.line) U.uLine.value.set(f.w * wet / 2, f.w * wet / 2, f.arc); } else { U.uImp.value.set(9, 9); U.uStr.value = 0; }
      U.uRun.value = p.run ? crestSpeed(q) / crestSpeed(K.qmax) * fade : 0;
    });
  };
  pose(0, 1);
  const samples = []; for (let i = 0; i < 40; i++) for (const fl of [0, 0.3, 0.65, 1]) samples.push([i * 0.43 + 0.11, fl]);
  const bounds = tightBounds(object, i => pose(...samples[i]), samples.map((_, i) => i), 0.03); bounds.min.y = 0; pose(0, 1);
  return {
    object, bounds,
    setColor(h) { ctx.mat.setColor(object, h); },
    setGlow(g) { ctx.mat.setGlow(object, 0.5 * g); },
    update(t, state) { pose(t, clamp(state?.params?.flow ?? 1)); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
