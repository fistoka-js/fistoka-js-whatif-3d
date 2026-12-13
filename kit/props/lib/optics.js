// Shared by lens and prism: light rays followed through glass by Snell's law, drawn as soft ribbons, and the look of polished glass.
// Glass data (Sellmeier formula): Schott N-BK7 and N-SF11, refractiveindex.info "SCHOTT-optical". The index at 587.56 nm is true; the spread of the
// index over the colours is drawn SPREAD = 2 times the real one, everywhere, or the fan inside the glass would be thinner than the ray.
// So the angle at which a colour starts to be reflected totally is off by a few degrees too.
// Colour of a wavelength: CIE 1931 curves, fit of Wyman, Sloan, Shirley 2013 (J. Computer Graphics Techniques 2(2)), then the sRGB matrix (IEC 61966-2-1,
// Wikipedia "sRGB"); negative values cut to 0 because a screen can't show pure spectral colours. All WAVES added together give white.
// Where glass lets part of the light through and reflects the rest, the shares are computed (Wikipedia "Fresnel equations"). By eye: how bright
// a share is drawn (a mirrored ray shows only from 55 % of the light on, and the weak mirror image on the first face never).
// Exports: glass.BK7(nm), glass.SF11(nm) -> index; WAVES; rgb(nm); line(), cap() -> faces; trace() -> legs; Light -> the ribbons; glassMat(); lensGlass() -> a lens; sameDepth()

import * as THREE from 'three';

export const SPREAD = 2, ND = 587.56;
const sellmeier = (B, C) => nm => { const l = (nm / 1000) ** 2; return Math.sqrt(1 + B.reduce((s, b, i) => s + b * l / (l - C[i]), 0)); };
export const REAL = {
  BK7: sellmeier([1.03961212, 0.231792344, 1.01046945], [0.00600069867, 0.0200179144, 103.560653]),
  SF11: sellmeier([1.73759695, 0.313747346, 1.89878101], [0.013188707, 0.0623068142, 155.23629]),
};
const drawn = f => nm => f(ND) + SPREAD * (f(nm) - f(ND));
export const glass = { BK7: drawn(REAL.BK7), SF11: drawn(REAL.SF11) };

// Red to violet, in equal steps of the index, so that the lines of the fan lie equally close everywhere.
const N = 40, bend = glass.SF11;
export const WAVES = Array.from({ length: N }, (_, i) => { const n = bend(700) + (bend(400) - bend(700)) * i / (N - 1); let a = 400, b = 700; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (bend(m) > n) a = m; else b = m; } return (a + b) / 2; });
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const linear = w => {
  const X = 1.056 * lobe(w, 599.8, 0.0264, 0.0323) + 0.362 * lobe(w, 442, 0.0624, 0.0374) - 0.065 * lobe(w, 501.1, 0.049, 0.0382);
  const Y = 0.821 * lobe(w, 568.8, 0.0213, 0.0247) + 0.286 * lobe(w, 530.9, 0.0613, 0.0322), Z = 1.217 * lobe(w, 437, 0.0845, 0.0278) + 0.681 * lobe(w, 459, 0.0385, 0.0725);
  // by eye: the dim far ends of the spectrum are lifted by the screen curve (power 1/2.2)
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map(v => Math.max(0, v) ** (1 / 2.2));
};
const MEAN = [0, 1, 2].map(k => WAVES.reduce((s, w) => s + linear(w)[k], 0) / N);
export const rgb = nm => linear(nm).map((v, k) => v / MEAN[k]);   // the mean over WAVES is (1, 1, 1)
const PEAK = Math.max(...WAVES.flatMap(rgb));

// --- rays, in the plane z = 0 -----------------------------------------------------------------------------------------------------------------------
// A body: { n(nm), faces }. line: from a to b, outward normal on the right of a->b. cap: part of the circle (c, r) on the side of axis, not wider than h; dish = hollow.
export const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, normal: () => [(b[1] - a[1]) / l, (a[0] - b[0]) / l] }; };
export const cap = (c, r, axis, h, dish) => ({ c, r, axis, h, normal: p => [(p[0] - c[0]) / r * (dish ? -1 : 1), (p[1] - c[1]) / r * (dish ? -1 : 1)] });
const EPS = 1e-7;
function reach(f, p, d) {
  if (f.a) {
    const ex = f.b[0] - f.a[0], ey = f.b[1] - f.a[1], q = d[0] * ey - d[1] * ex; if (Math.abs(q) < 1e-12) return Infinity;
    const ax = f.a[0] - p[0], ay = f.a[1] - p[1], t = (ax * ey - ay * ex) / q, u = (ax * d[1] - ay * d[0]) / q;
    return t > EPS && u >= 0 && u <= 1 ? t : Infinity;
  }
  const x = p[0] - f.c[0], y = p[1] - f.c[1], b = x * d[0] + y * d[1], q = b * b - x * x - y * y + f.r * f.r; if (q < 0) return Infinity;
  for (const t of [-b - Math.sqrt(q), -b + Math.sqrt(q)]) {
    const X = x + t * d[0], Y = y + t * d[1]; if (t > EPS && X * f.axis[0] + Y * f.axis[1] > 0 && Math.abs(X * f.axis[1] - Y * f.axis[0]) <= f.h) return t;
  }
  return Infinity;
}
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Follows one colour. end(p, d) -> { t, card }: how far a ray in the air may go. Legs: { a, b, d, s0, s1 (optical path: light is slower in glass), k brightness, key, hit }
export function trace(bodies, p, d, nm, end) {
  const legs = [];
  (function go(p, d, inside, s, k, key, from, depth) {
    let t = Infinity, face = null, body = null, id = '';
    bodies.forEach((b, i) => { if (!inside || b === inside) b.faces.forEach((f, j) => { const q = reach(f, p, d); if (q < t) { t = q; face = f; body = b; id = `${i}.${j}`; } }); });
    const stop = inside ? null : end(p, d), n = inside ? inside.n(nm) : 1, out = stop && stop.t <= t; if (out) t = stop.t;
    if (!Number.isFinite(t)) return;
    const q = [p[0] + t * d[0], p[1] + t * d[1]], leg = { a: p, b: q, d, n, from, next: null, s0: s, s1: s + n * t, k, key, card: !!(out && stop.card), open: !!(out && !stop.card) }; legs.push(leg);
    if (out || depth > 6) return;
    let m = face.normal(q), c = -(d[0] * m[0] + d[1] * m[1]); if (c < 0) { m = [-m[0], -m[1]]; c = -c; }
    const n2 = inside ? 1 : body.n(nm), e = n / n2, w = 1 - e * e * (1 - c * c), c2 = w > 0 ? Math.sqrt(w) : 0;
    const R = w <= 0 ? 1 : (((n * c - n2 * c2) / (n * c + n2 * c2)) ** 2 + ((n * c2 - n2 * c) / (n * c2 + n2 * c)) ** 2) / 2;
    const thru = w > 0 ? [e * d[0] + (e * c - c2) * m[0], e * d[1] + (e * c - c2) * m[1]] : null, back = [d[0] + 2 * c * m[0], d[1] + 2 * c * m[1]];
    const kT = thru ? k * smooth(0, 0.4, 1 - R) : 0, kR = inside ? k * smooth(0.55, 1, R) : 0;   // the weak mirror image of the first face is left out
    leg.hit = { body: +id.split('.')[0], face: +id.split('.')[1], R }; leg.next = kR > kT ? back : thru;
    if (kT > 0.004) go(q, thru, inside ? null : body, leg.s1, kT, key + '>' + id, d, depth + 1);
    if (kR > 0.004) go(q, back, inside, leg.s1, kR, key + '^' + id, d, depth + 1);
  })(p, d, null, 0, 1, '', null, 0);
  return legs;
}

// --- ribbons ----------------------------------------------------------------------------------------------------------------------------------------
// Ribbons always turn their flat side to the camera. Drawn twice: first they darken what is behind, then they add their light, so colours stay true on a bright
// background. The colours of white light lie on top of each other and add up to white; where they part, each is weighted up (by how few lie over it).
const VERT = `attribute vec3 aA, aB, aCol; attribute vec4 aQ; uniform float uW; varying vec3 vCol; varying vec4 vQ;
vec3 flat1(vec3 d, vec3 v) { vec3 c = cross(d, v); return c / max(length(c), 1e-5); }
void main() { vCol = aCol; vQ = vec4(sign(aQ.x), aQ.yzw); vec3 v = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position), a = flat1(aA, v), b = flat1(aB, v), m = normalize(a + b + 1e-5);
  m /= max(dot(m, a), 0.5); if (aQ.z > 1.5) m = vec3(1.6, 0.0, 0.0);   // 2 = the light lying on the card, 1 = dashed
  if (aQ.z > 0.5 && aQ.z < 1.5) m *= 0.6;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + m * aQ.x * uW, 1.0); }`;
const FRAG = `uniform float uFront, uOpacity, uT, uGain, uCover; varying vec3 vCol; varying vec4 vQ;
void main() { float x = vQ.x, p = (0.82 * exp(-x * x * 11.0) + 0.18 * exp(-x * x * 3.0)) * smoothstep(1.0, 0.75, abs(x));
  p *= smoothstep(uFront, uFront - 0.07, vQ.y) * uOpacity; if (vQ.z > 0.5 && vQ.z < 1.5) p *= 0.6 * smoothstep(0.28, 0.2, abs(fract(vQ.y / 0.075) - 0.5));
  if (p < 0.002) discard; float wave = 0.5 + 0.5 * sin(6.2831853 * (vQ.y / 0.8 - uT * 0.5));
  gl_FragColor = uCover > 0.5 ? vec4(0.0, 0.0, 0.0, 1.0 - pow(1.0 - (vQ.z > 1.5 ? 0.9 : 0.8) * min(p, 1.0), vQ.w)) : vec4(vCol * p * uGain * (1.0 + 0.1 * wave), 1.0); }`;
const CUT = 6;   // pieces per leg

export class Light {
  // most = room for this many legs; width = half the ribbon, the visible core is about a third of it
  constructor(most, width) {
    const v = most * (CUT + 1) * 2, g = this.geometry = new THREE.BufferGeometry(), at = (n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(v * k), k)); this.most = most; this.width = width;
    at('position', 3); at('aA', 3); at('aB', 3); at('aCol', 3); at('aQ', 4);
    const ix = []; for (let l = 0; l < most; l++) for (let i = 0; i < CUT; i++) { const o = 2 * (l * (CUT + 1) + i); ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setIndex(ix);
    this.uniforms = { uW: { value: width }, uFront: { value: 9 }, uT: { value: 0 }, uGain: { value: 1 } };
    const mat = cover => new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uOpacity: { value: 1 }, uCover: { value: cover } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: cover ? THREE.NormalBlending : THREE.AdditiveBlending });
    this.meshes = [1, 0].map(c => { const m = new THREE.Mesh(g, mat(c)); m.name = c ? 'light cover' : 'light'; m.frustumCulled = false; return m; });
    this.parts = [g, ...this.meshes.map(m => m.material)]; this.n = 0;
  }
  start() { this.n = 0; }
  // P, A, B: functions of the place i = 0..CUT; col, q likewise
  add(point, A, B, col, quality) {
    if (this.n >= this.most) throw new Error('optics: too many rays'); const a = this.geometry.attributes;
    for (let i = 0; i <= CUT; i++) for (let s = 0; s < 2; s++) {
      const v = 2 * (this.n * (CUT + 1) + i) + s, p = point(i / CUT), [S, flag, weight, wide = 1] = quality(i / CUT), c = col(i / CUT);
      a.position.setXYZ(v, p[0], p[1], p[2] || 0); a.aA.setXYZ(v, ...(i === 0 && B.from ? B.from : A), 0); a.aB.setXYZ(v, ...(i === CUT && B.to ? B.to : A), 0);
      a.aCol.setXYZ(v, c[0], c[1], c[2]); a.aQ.setXYZW(v, s ? wide : -wide, S, flag, weight);
    }
    this.n++;
  }
  finish() { this.geometry.setDrawRange(0, this.n * CUT * 6); for (const a of Object.values(this.geometry.attributes)) a.needsUpdate = true; }

  leg(l, col, weight = () => 1, tone = () => 1, wide = () => 1) {
    const at = u => [l.a[0] + (l.b[0] - l.a[0]) * u, l.a[1] + (l.b[1] - l.a[1]) * u], k = u => weight(u) * l.k * (l.open ? 1 - smooth(0.6, 1, u) : 1);
    this.add(at, l.d, { from: l.from, to: l.next }, u => col.map(c => c * tone(u) * k(u)), u => [l.s0 + (l.s1 - l.s0) * u, 0, k(u), wide(u)]);
  }
  dash() { const q = this.geometry.attributes.aQ, v = 2 * (CUT + 1); for (let i = (this.n - 1) * v; i < this.n * v; i++) q.setZ(i, 1); }   // the last leg becomes a dashed line
  // White light: all = trace() of every one of WAVES. The way to the glass is drawn once, in white. card: { y, z0, z1 } draws the light lying on the card.
  white(all, card) {
    this.start(); const w = this.width * 0.42, groups = new Map();
    all.forEach((legs, i) => legs.forEach(l => { if (!groups.has(l.key)) groups.set(l.key, []); groups.get(l.key).push({ l, c: rgb(WAVES[i]) }); }));
    for (const [key, g] of groups) {
      if (!key) { this.leg(g[0].l, [1, 1, 1]); continue; }
      const at = (l, u) => [l.a[0] + (l.b[0] - l.a[0]) * u, l.a[1] + (l.b[1] - l.a[1]) * u];
      // near the angle of total reflection the colours part so fast that the lines would show as a comb: there each is drawn wider, up to its neighbour
      for (const [j, { l, c }] of g.entries()) {
        const W = [], wide = [], near = [g[j - 1], g[j + 1]].filter(Boolean), off = (o, i, p) => { const q = at(o.l, i / CUT); return Math.abs((q[0] - p[0]) * l.d[1] - (q[1] - p[1]) * l.d[0]) / w; };
        for (let i = 0; i <= CUT; i++) { const p = at(l, i / CUT), k = Math.min(8, Math.max(1, ...near.map(o => 1.1 * off(o, i, p)))); let s = 0; for (const o of g) s += Math.exp(-((off(o, i, p) / k) ** 2)); W.push(1 / s); wide.push(k); }
        // alone, a colour is scaled to what a screen can show, or violet would burn out to pink
        const own = 1.1 / (Math.max(...c) ** 0.65 * PEAK ** 0.35), tone = s => own + (1 - own) * smooth(0.35, 0.95, s / N); this.leg(l, c, u => W[Math.round(u * CUT)], u => tone(1 / W[Math.round(u * CUT)]), u => wide[Math.round(u * CUT)]);
        if (!card || !l.card) continue;
        const gap = o => Math.abs(o.l.b[0] - l.b[0]) / w / 1.6, q = Math.min(8, Math.max(1, ...near.map(o => 1.1 * gap(o)))); let s = 0; for (const o of g) s += Math.exp(-((gap(o) / q) ** 2));
        const o = tone(s), k = u => 0.85 * l.k / s * (u > 0 && u < 1 ? 1 : 0), z = u => u === 0 || u === 1 ? u : 0.5 + (u - 0.5) * 1.38;   // a long soft end would show as dark ribs
        this.add(u => [l.b[0], l.b[1] + 0.004, card.z0 + (card.z1 - card.z0) * z(u)], [0, 0], {}, u => c.map(v => v * o * k(u)), u => [l.s1 + 0.07, 2, k(u), q]);
      }
    }
    this.finish();
  }
}

// --- glass ------------------------------------------------------------------------------------------------------------------------------------------
// The line of sight is refracted into the solid, followed through it (mirrored inside where it must be) and out again, to a painted room with two tall windows and a
// pale ceiling. So facets light up and the windows swim through the glass as in real glass, but what stands behind it in the scene is not bent.
// The solid: planes (xyz normal, w distance) and up to two balls (xyz centre, w radius; negative = hollow side), in the mesh's own space.
const THROUGH = `vec3 p = vP, d = refract(V, N, 1.0 / uN); float thru = 1.0;
    for (int k = 0; k < 4; k++) { float t = 1e3; vec3 m = -d;
      for (int i = 0; i < 5; i++) { float q = dot(uP[i].xyz, d); if (q > 1e-5) { float s = (uP[i].w - dot(uP[i].xyz, p)) / q; if (s > 1e-4 && s < t) { t = s; m = uP[i].xyz; } } }
      for (int i = 0; i < 2; i++) { vec4 b = uB[i]; if (b.w == 0.0) continue; vec3 o = p - b.xyz; float h = dot(o, d), q = h * h - dot(o, o) + b.w * b.w; if (q <= 0.0) continue;
        float s = b.w > 0.0 ? -h + sqrt(q) : -h - sqrt(q); if (s > 1e-3 && s < t) { t = s; m = normalize(p + d * s - b.xyz) * sign(b.w); } }
      if (t > 900.0) break; p += d * t; vec3 o = refract(d, -m, uN); if (dot(o, o) > 0.5) { d = o; break; } d = reflect(d, -m); thru *= 0.85; }
    float bend = 1.0 - clamp(dot(d, V), -1.0, 1.0);   // looking straight through shows the scene itself: nothing to add`;
const ROUND = `if (uFar > 0.5) L = 0.10 * room(reflect(V, N)) + 0.25 * f;
  else { ${THROUGH}
    L = f * 0.25 + (0.9 * f + 0.1) * room(reflect(V, N)) + 0.6 * (1.0 - f) * thru * room(d) * smoothstep(0.0, 0.12, bend); L = min(L, 0.42); dark = 0.34 * smoothstep(0.02, 0.7, bend) * (1.0 - room(d)); }
  L = mix(L, uFar > 0.5 ? 0.0 : 0.5 + 0.4 * room(reflect(V, N)), vE * 0.85); dark = uFar > 0.5 ? 0.4 * vE : dark;   // ground edges: pale in front, dark behind, so that the solid shows on any background`;
// Flat faces: almost nothing but a few sharp windows (pane), bright edges and a thin dark line beside each edge, for pale backgrounds.
const FACETS = `float own = 1e3, rim = 1e3; for (int i = 0; i < 5; i++) { float s = uP[i].w - dot(uP[i].xyz, vP); if (s < own) { rim = own; own = s; } else rim = min(rim, s); }   // rim = how far the nearest other face is
  rim = (1.0 - vE) * smoothstep(0.05, 0.015, rim);
  if (uFar > 0.5) { L = mix(0.09 * pane(vP, reflect(V, N)), 0.3, vE); dark = 0.16 * rim + 0.14 * vE; }
  else { ${THROUGH}
    L = 0.4 * (f - 0.06) + (0.5 + 0.2 * f) * pane(vP, reflect(V, N)) + 0.1 * thru * pane(p, d) * smoothstep(0.0, 0.12, bend); L = mix(min(L, 0.6), 0.62, vE); dark = (1.0 - vE) * (0.07 * smoothstep(0.02, 0.7, bend) + 0.4 * rim); }`;

export function glassMat({ n, planes = [], balls = [], far = false, tint }) {
  const P = Array.from({ length: 5 }, (_, i) => planes[i] || new THREE.Vector4(0, 0, 0, 1e3)), B = Array.from({ length: 2 }, (_, i) => balls[i] || new THREE.Vector4(0, 0, 0, 0));
  return new THREE.ShaderMaterial({
    uniforms: { uP: { value: P }, uB: { value: B }, uN: { value: n }, uFar: { value: far ? 1 : 0 }, uTint: tint.color, uGlow: tint.glow, uOpacity: { value: 1 } },
    vertexShader: `attribute float aE; varying vec3 vP, vN, vD; varying float vE;
void main() { vP = position; vN = normal; vE = aE; vD = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec4 uP[5], uB[2]; uniform float uN, uFar, uGlow, uOpacity; uniform vec3 uTint; uniform mat4 modelMatrix; varying vec3 vP, vN, vD; varying float vE;
float room(vec3 d) { vec3 r = normalize(mat3(modelMatrix) * d); float a = abs(fract((atan(r.x, r.z) + 0.95) / 3.14159 + 0.5) - 0.5) * 3.14159;
  return smoothstep(0.42, 0.34, a) * (1.0 - 0.8 * smoothstep(0.05, 0.02, abs(a - 0.02))) * smoothstep(0.8, 0.74, abs(r.y - 0.05)) + 0.5 * smoothstep(0.35, 1.0, r.y); }
// The same room with near walls (2.2 away), or a flat face would mirror one single spot and turn evenly white: four tall windows with a cross of bars, sharp at any size.
float pane(vec3 p, vec3 d) { mat3 M = mat3(modelMatrix); vec3 r = normalize(M * d), o = M * p / length(M[0]); float b = dot(o, r); o += r * (sqrt(max(0.0, b * b - dot(o, o) + 4.84)) - b);
  float a = (fract(atan(o.x, o.z) / 1.5708 + 0.04) - 0.5) * 1.5708, y = o.y / 2.2 - 0.18, w = 0.004;
  return (0.65 + 1.1 * y) * smoothstep(0.12 + w, 0.12 - w, abs(a)) * smoothstep(0.32 + w, 0.32 - w, abs(y)) * smoothstep(0.012 - w, 0.012 + w, abs(a)) * smoothstep(0.012 - w, 0.012 + w, abs(y - 0.08)); }
void main() { vec3 V = normalize(vD), N = normalize(vN); if (dot(N, V) > 0.0) N = -N; float c = -dot(N, V), f = 0.06 + 0.94 * pow(1.0 - c, 5.0), L, dark = 0.0;
  ${planes.length ? FACETS : ROUND}
  L = min(L, 0.85);
  float body = uFar > 0.5 ? 0.0 : 0.03 + 0.4 * max(0.0, 0.75 - min(uTint.r, min(uTint.g, uTint.b))), a = clamp(L + dark + body, 0.0, 0.92);
  vec3 col = (mix(uTint, vec3(1.0), 0.6) * L + uTint * vec3(0.10, 0.20, 0.23) * dark + uTint * 0.55 * body) / max(a, 1e-4);
  gl_FragColor = vec4(col + uTint * uGlow * 0.25, min(1.0, a + 0.12 * uGlow) * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: far ? THREE.BackSide : THREE.FrontSide,
  });
}

// All see-through parts of one prop sit at the same place with the same ball, so three.js finds them equally far away and draws them in the order they were made.
export function sameDepth(meshes, at) { const ball = new THREE.Sphere(new THREE.Vector3(), 3); for (const m of meshes) { m.position.copy(at); m.geometry.boundingSphere = ball; } }

// A lens with two equal faces of radius R, axis along x, edge radius h. Convex: edge = thickness at the edge. dish (concave): edge = thickness in the middle.
// shape(R) bends it; body(at, dir) -> the same faces for trace().
const ROWS = 12, SEG = 72;
// middle() makes what is drawn between the far and the near side (see sameDepth).
export function lensGlass({ h, edge, dish = false, n, tint, middle }) {
  const geo = new THREE.BufferGeometry(), rows = 2 * ROWS + 6, v = rows * (SEG + 1), at = (k, w) => { geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v * w), w)); return geo.attributes[k]; };
  const P = at('position', 3), M = at('normal', 3), E = at('aE', 1), ix = [], balls = [new THREE.Vector4(), new THREE.Vector4()]; let R = 1, mid = 0;
  for (let i = 0; i < rows - 1; i++) if (i !== ROWS && i !== ROWS + 4) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } geo.setIndex(ix);
  const sag = r => R - Math.sqrt(R * R - r * r);
  const shape = r => {
    R = r; mid = dish ? edge / 2 : edge / 2 + sag(h); const thick = q => dish ? mid + sag(q) : mid - sag(q), rim = thick(h);
    for (let i = 0; i < rows; i++) {
      const cap = i <= ROWS ? 1 : i >= ROWS + 5 ? -1 : 0, q = cap ? h * (cap > 0 ? i : rows - 1 - i) / ROWS : h, x = cap ? cap * thick(q) : [rim, rim - 0.012, 0.012 - rim, -rim][i - ROWS - 1], nr = cap ? q / R * (dish ? -1 : 1) : 1, nx = cap ? cap * Math.sqrt(1 - nr * nr) : 0;
      for (let j = 0; j <= SEG; j++) { const a = j / SEG * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = i * (SEG + 1) + j; P.setXYZ(k, x, q * c, q * s); M.setXYZ(k, nx, nr * c, nr * s); E.setX(k, cap ? 0 : i === ROWS + 1 || i === ROWS + 4 ? 1 : 0.12);   /* the edges are ground off and catch the light */ }
    }
    P.needsUpdate = M.needsUpdate = E.needsUpdate = true; const c = dish ? mid + R : mid - R, w = dish ? -R : R; balls[0].set(c, 0, 0, w); balls[1].set(-c, 0, 0, w);
  };
  shape(1);
  const side = f => { const m = new THREE.Mesh(geo, glassMat({ n: n(ND), balls, far: f, tint })); m.name = f ? 'glass far' : 'glass'; return m; }, far = side(true); middle?.(); const near = side(false);
  const body = (c, d) => { const s = dish ? mid + R : mid - R, f = k => cap([c[0] + k * s * d[0], c[1] + k * s * d[1]], R, (dish ? -k : k) < 0 ? [-d[0], -d[1]] : d, h, dish); return { n, faces: [f(-1), f(1)] }; };
  // moves the points, not the mesh, so that sameDepth() still holds; once, after shape()
  const place = m4 => { const v3 = new THREE.Vector3(), ball = geo.boundingSphere; geo.boundingSphere = null; geo.applyMatrix4(m4); geo.boundingSphere = ball; for (const b of balls) { v3.copy(b).applyMatrix4(m4); b.set(v3.x, v3.y, v3.z, b.w); } };
  return { far, near, shape, place, body, get mid() { return mid; }, parts: [geo, far.material, near.material] };
}
