// bread_loaf: a baked loaf (round sourdough, tin sandwich loaf or baguette) with uneven crust, scoring cuts opened in the oven, flour dust and
// browned ridges; "cut" shows the crumb (irregular bubbles with depth). "rise" runs dough shaped, proved, scored, oven spring, browning.
// Exports: meta, build(params, ctx). Units: cm, standing on its base. Same method as apple.js: one blended shape f turned into triangles
// (solidMesh); the scores are cut into f; crust, flour and the whole crumb are drawn by the shader (bumpy) from the position.
// For rise the baked mesh is built once; each vertex moves between a smaller, un-scored dough shape (stored when built) and the baked one.
// Sources: Wikipedia "Bread" (dough rises, optional final rising after shaping, loaves formed; in the oven steam expands and is the main
// factor in the rise; the Maillard reaction browns and hardens the surface; crumb = porous interior of bubbles with elastic walls; crust
// harder than crumb), "Baguette" (about 65 cm long, 5-6 cm across, drawn 6.5 cm, by eye; steam lets the crust expand before it sets and glazes it slightly).
// By eye (not checked): the loaf sizes (baguette drawn 50 cm), the score layout and the ear, flour put on before scoring, the size ratios of
// dough, proved and baked (dough about 0.7, proved 0.9, baked 1.0 across), crust thickness, bubble sizes and colours, the tin loaf's dough shape, crown and torn band.
// Looked at (Wikimedia Commons photos): "Slices of sourdough bread", "Sliced loaf of sourdough bread", "White bread 800" (crumb warm cream, holes
// rounded, irregular, darker inside; crust thin, golden to brown). Shapes, hole and blister sizes are by eye from them, not measured.
// Skipped: steam.

import * as THREE from 'three';
import { noise3 } from './lib/noise.js';
import { smax, egg, rod, slope, openness, solidMesh, toGeo } from './lib/solidMesh.js';
import { bumpy } from './lib/bumpy.js';
import { tightBounds } from './lib/arthropod.js';

// slash = [ax, az, bx, bz, half width, depth, lip height] in the plan of the loaf.
const KINDS = {
  sourdough: { color: '#73401a', H: 7.9, slashes: [[-7.8, -2.4, 7.8, 2.4, 1.6, 0.9, 1.2]], W: 1.6, flour: 0.85, ring: 1, blis: 0.1, low: 1.0, high: 7.5, crustT: 0.42, ms: 0.85, mo: 0.5, bs: 0.3, bo: 0.3, fo: 0.5, sy: 1.15, crumb: [0.8, 0.58, 0.27] },
  tin: { color: '#8a5322', H: 12.0, slashes: [[0, -9.5, 0, 9.5, 0.55, 0.7, 0.5]], W: 0.55, flour: 0.15, ring: 0, blis: 0.04, low: 7.0, high: 11.5, crustT: 0.26, ms: 2.6, mo: 0.5, bs: 0.9, bo: 0.03, fo: 0.6, sy: 0.85, crumb: [0.88, 0.72, 0.42] },
  baguette: { color: '#7f4a1c', H: 5.6, slashes: [-14.4, -7.2, 0, 7.2, 14.4].map(x => [x - 4.7, -1.8, x + 4.7, 1.8, 0.55, 0.9, 1.1]), W: 0.55, flour: 0.5, ring: 0, blis: 0.2, low: 1.5, high: 5.0, crustT: 0.22, ms: 1.0, mo: 0.6, bs: 0.38, bo: 0.3, fo: 0.5, sy: 1.0, crumb: [0.84, 0.64, 0.33] },
};
const RIM = 8.2;       // tin loaf: height where the crown swells out over the sides
const SA = 50 * Math.PI / 180, U0 = 9;      // cut baguette: the knife runs 50 degrees to the loaf; the loaf's own length u starts at U0 on the cut

export const meta = {
  name: 'bread_loaf',
  summary: 'A baked loaf with crust, opened scoring cuts and flour; cut true shows the airy crumb.',
  notes: 'rise: 0 dough, 0.4 proved and scored, 0.7 sprung, 1 baked; ignored when cut. Cut face looks at +z.',
  tags: ['food', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'baked crust; default fits the kind' },
    kind: { type: 'enum', values: ['sourdough', 'tin', 'baguette'], default: 'sourdough', doc: 'tin = sandwich loaf' },
    cut: { type: 'bool', default: false, doc: 'cut open, shows the crumb' },
  },
  ownColor: p => KINDS[p.kind ?? 'sourdough'].color,
  animatable: { rise: { min: 0, max: 1, default: 1, doc: '0 dough, 1 baked' } },
};

const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Score field: how far the surface is pushed in (groove, positive) or out (the raised edge, negative), distance to the nearest cut, and its taper 0..1.
function scores(list, x, z) {
  let g = 0, best = 1e9, wt = 0, ww = 1;
  for (const [ax, az, bx, bz, w, depth, lip] of list) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), rx = x - ax - dx * t, rz = z - az - dz * t, dist = Math.hypot(rx, rz);
    const side = (x - ax) * dz - (z - az) * dx > 0 ? 1 : -1, end = sstep(0, 0.2, t) * sstep(1, 0.8, t);
    g += depth * end * Math.exp(-((dist / w) ** 2)) - lip * (side > 0 ? 1 : 0.4) * end * Math.exp(-(((dist - 1.5 * w) / (1.1 * w)) ** 2));
    if (dist < best) { best = dist; wt = end; ww = w; }
  }
  return { g, sd: Math.min(best, 4 * ww), wt: best > 6 * ww ? 0 : wt };      // distance to the nearest cut, capped (smooth between two cuts)
}

function shape(kind, cut) {
  const K = KINDS[kind], H = K.H;
  const near = (y, a, b) => sstep(a * H, b * H, y);                 // scores only on the upper surface
  let base, lo, hi, step, dough = null, map = (x, z) => [x, z];
  if (kind === 'sourdough') {
    base = (x, y, z) => smax(smax(egg(x, y, z * 1.06, [0, 0.4, 0], [11.6, 7.6, 11.6]), -y, 2.4), y - H, 2.5) + 0.5 * (noise3(11, x * 0.12, y * 0.12, z * 0.12) - 0.5);
    lo = [-13, -1, -13]; hi = [13, H + 1.5, cut ? 0.5 : 13]; step = 0.45;
  } else if (kind === 'tin') {
    // Straight sides that swell out into the crown near the rim: up to about 1.2 cm along the long sides, unevenly, and hardly at the ends. The swell
    // starts in the torn break, a shallow hollow whose height wanders (same wave and same side mask as in CRUST, which paints it).
    const hw = 5.7, hl = 12, r = 1.8, rim = RIM, A = 3.9;
    base = (x, y, z) => {
      const qx = Math.abs(x) - (hw - r), qz = Math.abs(z) - (hl - r), d2 = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(smax(qx, qz, 3), 0) - r;
      const long = sstep(-2, 2, qx - qz), v = y - 0.35 * Math.sin(0.43 * z + 0.3 * x) - 0.2 * Math.sin(1.1 * z - 0.5 * x + 1) - rim;
      const ov = 0.2 + long * (0.65 + 0.7 * (noise3(14, x * 0.15, 0, z * 0.22) - 0.5)), s = 1 - (Math.abs(x) / (hw + ov)) ** 2.3 - (Math.abs(z) / (hl + ov)) ** 6;
      const side = d2 - ov * sstep(-2.0, 1.4, v) + 0.14 * (0.3 + 0.7 * long) * Math.exp(-(((v + 1.3) / 0.6) ** 2));
      return smax(smax(side, y - rim - (s > 0 ? A * Math.sqrt(s) : 2 * s), 1.6), -y, 0.8) + 0.25 * (noise3(12, x * 0.2, y * 0.2, z * 0.2) - 0.5);
    };
    // Before the oven: a soft log, round on top and at the ends, slack where it sits.
    dough = (x, y, z) => {
      const R = [5.6, 5.8, 11.7], e = 2.5, q = [x, y - 2.6, z].map((v, a) => Math.abs(v) / R[a]), s = Math.max(1e-6, q.reduce((n, v) => n + v ** e, 0));
      return smax((s ** (1 / e) - 1) / (Math.hypot(...q.map((v, a) => v ** (e - 1) / R[a])) * s ** (1 / e - 1)) + 0.3 * (noise3(15, x * 0.2, y * 0.2, z * 0.2) - 0.5), -y, 0.8);
    };
    lo = [-8, -1, -14]; hi = [8, H + 1.5, cut ? 0.5 : 14]; step = 0.5;
  } else {
    const core = rod(THREE, [[-25.6, 2.8, 0, 0.35], [-23.6, 2.8, 0, 1.5], [-20, 2.8, 0, 2.7], [-10, 2.8, 0, 3.2], [10, 2.8, 0, 3.2], [20, 2.8, 0, 2.7], [23.6, 2.8, 0, 1.5], [25.6, 2.8, 0, 0.35]], 28);
    const loaf = (x, y, z) => smax(core(x, 2.8 + (y - 2.8) / 0.88, z) * 0.9, -y, 0.9) + 0.3 * (noise3(13, x * 0.15, y * 0.15, z * 0.15) - 0.5);
    if (cut) {      // the loaf lies along u, the knife plane is z = 0: the face is an oval and the rest of the loaf runs back and to the right
      map = (x, z) => [x * Math.cos(SA) - z * Math.sin(SA) + U0, x * Math.sin(SA) + z * Math.cos(SA)];
      base = (x, y, z) => { const [u, w] = map(x, z); return loaf(u, y, w); };
      lo = [-5, -1, -17]; hi = [14, H + 1.2, 0.5]; step = 0.45;
    } else { base = loaf; lo = [-27, -1, -5]; hi = [27, H + 1.2, 5]; step = 0.45; }
  }
  const open = near, S = (x, z) => scores(K.slashes, ...map(x, z));
  const f = (x, y, z) => smax(base(x, y, z) + S(x, z).g * open(y, 0.6, 0.85), -y, 0.05);
  return { K, base, f, lo, hi, step, open, S, dough };
}

const GEO = new Map();
const coat = (geo, shade, a, b) => {
  const p = geo.attributes.position, n = p.count, c = new Float32Array(3 * n), s = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [u, v] = [a(x, y, z), b(x, y, z)]; c.set([x, y, z], 3 * i); s.set([shade(x, y, z), u, v], 3 * i); }
  geo.setAttribute('aC', new THREE.BufferAttribute(c, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 3));
  return geo;
};

function geometry(kind, cut) {
  const key = kind + cut;
  if (!GEO.has(key)) {
    const { K, f: f0, base: b0, S, dough, lo, hi, step } = shape(kind, cut), { skin, face } = solidMesh(f0, lo, hi, step, cut);
    const low = Math.min(...skin.map(p => p[1])); for (const p of new Set([...skin, ...face])) p[1] -= low;      // stand exactly on the floor
    const f = (x, y, z) => f0(x, y + low, z), normal = p => slope(f, p, 0.25);
    const body = coat(toGeo(THREE, skin, { normal }), (x, y, z) => 0.8 + 0.2 * openness(f, [x, y, z]), (x, y, z) => S(x, z).sd, (x, y, z) => S(x, z).wt);
    const flat = cut ? coat(toGeo(THREE, face), () => 1, () => 0, (x, y) => -f(x, y, 0)) : null;
    // For rise: where the scores are, each vertex's un-scored position is found by pulling it onto the plain loaf shape (no trace of a cut is left).
    // "soft" is the way from there to the dough shape, for a loaf that has one.
    const bs = (x, y, z) => b0(x, y + low, z), P = body.attributes.position, shift = new Float32Array(P.count * 3), soft = dough && !cut ? new Float32Array(P.count * 3) : null;
    const pull = (g, q) => { for (let k = 0; k < 8; k++) { const v = g(...q), n = slope(g, q, 0.25), l = Math.hypot(...n) || 1; q = q.map((c, a) => c - 0.8 * v * n[a] / l); } return q; };
    for (let i = 0; i < P.count; i++) {
      const p0 = [P.getX(i), P.getY(i), P.getZ(i)], scored = Math.abs(S(p0[0], p0[2]).g * sstep(0.6 * K.H, 0.85 * K.H, p0[1])) >= 1e-3, q = scored ? pull(bs, p0) : p0;
      if (scored) shift.set(q.map((c, a) => c - p0[a]), 3 * i);
      if (soft) soft.set(pull(dough, q).map((c, a) => c - q[a]), 3 * i);
    }
    GEO.set(key, { body, flat, shift, soft, K });
  }
  const g = GEO.get(key);
  return { body: g.body.clone(), flat: g.flat && g.flat.clone(), shift: g.shift, soft: g.soft, K: g.K };
}

// Crust: p = position, flag.x = signed distance to the nearest cut (cm), flag.y = its taper. Smooth golden to dark brown skin, a few blisters, soft flour in
// rings (round loaf) or streaks, the opened cut pale and torn with a dark lifted ear; raw dough is cream with gas bubbles that grow as it proves (uProve).
const CRUST = `void coat(vec3 p, vec2 flag) {
  float big = n3(p * 0.45 + 1.0), mid = n3(p * 1.5 + 2.0), fine = n3(p * 6.0 + 3.0), grain = n3(p * 17.0 + 5.0);
  float hgt = smoothstep(uLow, uHigh, p.y), d = abs(flag.x), cre = (1.0 - smoothstep(uW * 0.5, uW * 1.0, d)) * flag.y * uCutOn, edge = (1.0 - smoothstep(uW * 1.0, uW * 3.2, d)) * flag.y * uOpen;
  float crest = exp(-pow((d - 1.5 * uW) / (0.8 * uW), 2.0)) * flag.y * uOpen;
  float bake = clamp(uBake * 1.3 - 0.3 * (1.0 - hgt) - 0.12 * (1.0 - mid), 0.0, 1.0), bk = smoothstep(0.0, 0.5, bake);
  float dk = smoothstep(0.0, 1.0, 0.2 + 0.55 * hgt + 0.45 * (big - 0.5) + 0.3 * (mid - 0.5) + 0.1 * (fine - 0.5));
  gT = mix(vec3(1.0), vec3(0.62 + 0.3 * dk) * vec3(1.0, 0.97 + 0.05 * mid, 0.94 + 0.1 * fine), bk);
  lay(vec3(0.5, 0.22, 0.06) * (0.92 + 0.16 * mid), (1.0 - dk) * 0.7 * bk);
  vec3 gb = p * 0.5, ib = floor(gb), fb = fract(gb) - 0.5 - 0.3 * (vec3(h31(ib + 1.0), h31(ib + 2.0), h31(ib + 3.0)) - 0.5);
  float lb = length(fb), bl = step(1.0 - uBlis, h31(ib)) * (1.0 - smoothstep(0.1, 0.26, lb)) * smoothstep(0.3, 0.6, hgt) * (1.0 - cre) * bk;
  lay(vec3(0.62, 0.32, 0.1), bl * 0.5);
  lay(vec3(0.55, 0.27, 0.08) * (0.9 + 0.2 * mid), edge * 0.6 * bake);
  lay(vec3(0.2, 0.08, 0.025), crest * 0.3 * bake * (1.0 - cre));
  float doughW = (1.0 - smoothstep(0.0, 0.35, bake)) * (1.0 - cre * 0.5);
  lay(uDough * (0.94 + 0.08 * mid + 0.04 * fine), doughW);
  vec3 gd = p * 0.6, id = floor(gd), fd = fract(gd) - 0.5 - 0.25 * (vec3(h31(id + 1.0), h31(id + 2.0), h31(id + 3.0)) - 0.5);
  float rad = (0.18 + 0.32 * h31(id + 4.0)) * uProve, ld = length(fd), gas = step(0.55, h31(id)) * (1.0 - smoothstep(rad * 0.6, rad, ld)), gring = smoothstep(rad * 0.9, rad * 1.05, ld) * (1.0 - smoothstep(rad * 1.05, rad * 1.7, ld)) * step(0.55, h31(id));
  lay(uDough * 0.85, gring * 0.2 * doughW); lay(vec3(0.88, 0.74, 0.46), gas * 0.4 * doughW);
  float ring = smoothstep(0.3, 1.0, 0.5 + 0.5 * cos(length(p.xz) * 2.6 + 1.5 * (big - 0.5) + 2.5 * (mid - 0.5))) * smoothstep(0.2, 0.85, 0.6 * big + 0.5 * mid), streak = smoothstep(0.3, 0.78, n3(vec3(p.x * 0.09, p.y * 0.9, p.z * 0.9) + 4.0));
  float dust = (mix(streak, ring, uRing) + 0.25 * smoothstep(0.3, 0.8, mid)) * (0.5 + 0.7 * hgt) * uFlour * (0.8 + 0.4 * grain);
  lay(vec3(0.82, 0.76, 0.64), dust * 0.15 * (1.0 - cre) * (0.4 + 0.6 * hgt) * (1.0 - 0.8 * edge) * (1.0 - doughW * 0.8));
  lay(mix(vec3(0.8, 0.45, 0.16), vec3(0.62, 0.31, 0.1), smoothstep(0.3, 0.75, fine)) * (0.92 + 0.16 * grain), cre * 0.95);
  float brk = 0.0, shred = 0.0;       // tin loaf: the pale torn band where the crown broke away from the sides, pulled into upright shreds
  if (uBrk > 0.0) {
    float v = p.y - 0.35 * sin(0.43 * p.z + 0.3 * p.x) - 0.2 * sin(1.1 * p.z - 0.5 * p.x + 1.0) - uBrk + 0.8, side = smoothstep(-2.0, 2.0, abs(p.x) - abs(p.z) + 6.3);
    gTurn = 1.2 * (1.0 - smoothstep(0.5, 1.6, abs(v - 0.3))) * uOpen;      // the swell hangs over the sides: lit as if turned to the viewer, else its underside is almost black
    shred = n3(vec3(p.x * 2.6, p.y * 0.9, p.z * 2.6)); v += 0.5 * (shred - 0.5) + 0.3 * (mid - 0.5);
    brk = (1.0 - smoothstep(0.15, 1.0, abs(v))) * (0.2 + 0.8 * side) * smoothstep(0.25, 0.75, 0.3 * side + 0.8 * big);
    lay(mix(vec3(0.76, 0.45, 0.17), vec3(0.55, 0.27, 0.085), smoothstep(0.25, 0.75, shred)) * (0.92 + 0.16 * grain), brk * 0.8 * bk);
  }
  gWet = ((0.1 + 0.12 * mid) * smoothstep(0.1, 0.8, bake) * (1.0 - dust) + 0.22 * (1.0 - bake) + 0.3 * bl) * (1.0 - cre);
  gBump = 0.05 * (mid - 0.5) + 0.012 * (fine - 0.5) + 0.07 * bl * (1.0 - lb / 0.26) + 0.02 * gas * doughW + cre * (0.03 * (fine - 0.5) + 0.012 * (grain - 0.5)) + brk * 0.1 * (shred - 0.5);
}`;

// Crumb: p.xy = place on the cut face, flag.y = depth below the crust (cm). Holes of three sizes: one rounded, slightly stretched ellipse per cell of a jittered
// grid (so no straight edges), thin walls between them, bowl-shaped, darker and glossier inside; big and medium holes stay away from the crust.
const CRUMB = `vec2 h22(vec2 p, float s) { return vec2(h31(vec3(p, s)), h31(vec3(p.yx + 3.1, s + 5.3))); }
vec3 holes(vec2 q, float amt, float rlo, float rhi, float s) {
  vec2 i = floor(q), f = fract(q); float e = 9.0, id = 0.0, ty = 0.0, wob = 0.88 + 0.24 * n3(vec3(q * 3.7, s));
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    vec2 c = i + vec2(float(a), float(b)), o = h22(c, s), o2 = h22(c, s + 9.0), r = vec2(float(a), float(b)) + 0.2 + 0.6 * o - f;
    float rad = rlo + (rhi - rlo) * h31(vec3(c, s + 6.0)) * h31(vec3(c, s + 7.0)) * 1.6, ang = 0.7 * (o2.x - 0.5), asp = 1.0 + 0.8 * o2.y;
    vec2 ex = vec2(cos(ang), sin(ang)), t = vec2(dot(r, ex), dot(r, vec2(-ex.y, ex.x))) / vec2(rad * sqrt(asp), rad / sqrt(asp));
    float ee = length(t) * wob; if (h31(vec3(c, s + 3.0)) > amt) ee = 9.0;
    if (ee < e) { e = ee; id = h31(vec3(c, s + 1.7)); ty = t.y; }
  }
  return vec3(e, id, ty);
}
float inside(float e) { float a = max(fwidth(e), 0.05); return 1.0 - smoothstep(1.0 - a, 1.0 + a, e); }
void coat(vec3 p, vec2 flag) {
  float dep = flag.y, n = n3(vec3(p.xy * 0.7, 1.0)), g1 = n3(vec3(p.xy * 40.0, 2.0)), g2 = n3(vec3(p.xy * 11.0, 3.0));
  float tc = uCrustT * (0.75 + 0.5 * n3(vec3(p.xy * 1.3, 4.0))) * (1.0 + 0.7 * smoothstep(uLow, uHigh, p.y));
  vec2 w = vec2(n3(vec3(p.xy * 0.8, 5.0)), n3(vec3(p.xy * 0.8, 6.0))) - 0.5, q = (p.xy + w * 0.7) * vec2(1.0, uSy);
  float fw = fwidth(p.x) + fwidth(p.y), fv = smoothstep(0.12, 0.03, fw);
  vec3 hb = holes(q * uBs, uBo, 0.2, 0.42, 11.0), hm = holes(q * uMs, uMo, 0.18, 0.4, 21.0), hf = holes(q * uMs * 3.3, uFo, 0.18, 0.4, 31.0);
  float mb = inside(hb.x) * smoothstep(tc + 0.9, tc + 2.8, dep), mm = inside(hm.x) * smoothstep(tc + 0.35, tc + 1.4, dep), mf = inside(hf.x) * smoothstep(tc + 0.1, tc + 0.7, dep) * fv;
  float hole = max(max(mb, mm * 0.85), mf * 0.6);
  vec3 hs = mb >= mm * 0.85 ? hb : hm; float bowl = sqrt(max(1.0 - hs.x * hs.x, 0.0)), shade = 0.62 + 0.38 * smoothstep(-1.0, 1.0, hs.z);
  vec3 wallc = uCrumb * (0.94 + 0.08 * n + 0.05 * g1 + 0.04 * g2) * mix(0.9, 1.0, smoothstep(tc, tc + 2.5, dep));
  vec3 inner = mix(vec3(0.5, 0.25, 0.08), vec3(0.28, 0.12, 0.035), 0.35 + 0.35 * bowl) * shade * (0.9 + 0.2 * hs.y) * (0.95 + 0.1 * g1);
  vec3 col = mix(wallc, inner, hole), fine3 = wallc * vec3(0.93, 0.8, 0.62);
  col = mix(col, fine3, mf * 0.5 * (1.0 - mm) * (1.0 - mb)) ;
  col = mix(col, vec3(0.5, 0.26, 0.09) * (0.95 + 0.1 * g2), (1.0 - smoothstep(tc, tc + 0.5, dep)) * 0.85 * smoothstep(tc - 0.25, tc, dep));
  col = mix(col, vec3(0.3, 0.14, 0.045) * (0.8 + 0.4 * n3(vec3(p.xy * 4.0, 8.0))), 1.0 - smoothstep(tc - 0.12, tc, dep));
  gT = vec3(0.0); gF = col; gTurn = 1.6;      // as the cut apple: else the pale crumb turns green when it faces away from the lamp
  gWet = 0.05 + 0.35 * hole;
  gBump = -(0.12 * mb * bowl + 0.07 * mm * bowl + 0.03 * mf) + 0.006 * (g1 - 0.5) + 0.01 * (g2 - 0.5);
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, kind = params.kind ?? 'sourdough', cut = !!params.cut, group = new THREE.Group();
  const g = geometry(kind, cut), K = g.K, c3 = a => ({ value: new THREE.Color(...a) });
  const lit = (color, rough, rim, key, paint, uniforms) => keep(bumpy(ctx.mat.solid(color, { rough, rim }), key, paint, uniforms));
  const st = { uBake: { value: 1 }, uOpen: { value: 1 }, uCutOn: { value: 1 }, uProve: { value: 1 } };
  const skinMat = lit(ctx.color(params.color ?? K.color), 0.7, 0.1, 'bread-crust', CRUST, { ...st, uLow: { value: K.low }, uHigh: { value: K.high }, uW: { value: K.W }, uFlour: { value: K.flour }, uRing: { value: K.ring }, uBlis: { value: K.blis }, uBrk: { value: kind === 'tin' ? RIM : -1 }, uDough: c3([0.78, 0.6, 0.34]) });
  const skin = new THREE.Mesh(keep(g.body), skinMat); skin.name = 'skin'; group.add(skin);
  if (cut) {
    const m = lit(0xffffff, 0.85, 0.03, 'bread-crumb', CRUMB, { uLow: { value: K.low }, uHigh: { value: K.high }, uCrustT: { value: K.crustT }, uCrumb: c3(K.crumb), uMs: { value: K.ms }, uMo: { value: K.mo }, uBs: { value: K.bs }, uBo: { value: K.bo }, uFo: { value: K.fo }, uSy: { value: K.sy } });
    const crumb = new THREE.Mesh(keep(g.flat), m); crumb.name = 'crumb'; group.add(crumb);
  }
  // Rise: sizes across and up, how far the cuts are open, how baked.
  const P = g.body.attributes.position, S = g.body.attributes.aS, fin = Float32Array.from(P.array), shade0 = Float32Array.from({ length: P.count }, (_, i) => S.getX(i)), N = P.count;
  let was = -1;
  const pose = r => {
    if (cut) r = 1;
    if (r === was) return; was = r;
    const prove = sstep(0, 0.45, r), spring = sstep(0.45, 0.75, r), k = 0.7 + 0.2 * prove + 0.1 * spring, log = 1 - sstep(0.45, 0.8, r);
    const open = 0.12 * sstep(0.36, 0.42, r) + 0.88 * sstep(0.5, 0.8, r);
    st.uBake.value = Math.min(1, Math.max(0, (r - 0.6) / 0.4)); st.uOpen.value = sstep(0.5, 0.8, r); st.uCutOn.value = sstep(0.36, 0.42, r); st.uProve.value = sstep(0.04, 0.35, r);
    for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) P.array[3 * i + a] = (fin[3 * i + a] + (1 - open) * g.shift[3 * i + a] + (g.soft ? log * g.soft[3 * i + a] : 0)) * k;
    for (let i = 0; i < N; i++) S.setX(i, 1 - (1 - shade0[i]) * open);
    P.needsUpdate = true; S.needsUpdate = true; g.body.computeVertexNormals(); g.body.computeBoundingBox(); g.body.computeBoundingSphere();
  };
  const steps = []; for (let i = 0; i <= 20; i++) steps.push(i / 20);
  const bounds = tightBounds(group, s => pose(s), steps, 0.02); pose(1); if (cut && kind !== 'baguette') bounds.max.z = -bounds.min.z;
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(skin, h); },
    setGlow(v) { ctx.mat.setGlow(group, 0.5 * v); },
    update(t, state) { pose(Math.min(1, Math.max(0, state?.params?.rise ?? params.rise ?? 1))); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
