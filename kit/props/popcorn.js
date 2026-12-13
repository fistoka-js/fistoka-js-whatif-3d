// popcorn: one kernel that heats, splits and bursts into a flake (pop), a kernel cut open, or a full tub. Exports: meta, build(params, ctx).
// The finished flake is one surface made once; every corner belongs to a few lobes that swell out of the kernel one after the other, so any pop value is a whole picture.
// The hull is a set of strips that share their torn edges while shut, then roll outwards and stay at the foot of the flake.
// Sources. Virot and Ponomarenko 2015, "Popcorn: critical temperature, jump and sound" (J. R. Soc. Interface 12, 20141247): hull breaks near 180 C at about 10 bar; first the
// hull breaks, then starch comes out, one part first; kernel radius 3.1 mm, flake 6.5 mm; hull 0.16 mm thick; vapour leaves at the break. Wikipedia "Popcorn": 14-20 % water, tight hull,
// 180 C and 930 kPa; the starch softens, steam blows it into a foam that sets as it cools; butterfly flakes have wings, mushroom flakes are mostly a ball. Hoseney et al. 1983, "Mechanism of
// popcorn popping": hull = pressure vessel, starch stretched to a thin film. Wikipedia "Corn kernel": tip cap = where the kernel sat on the cob, not covered by the hull. US patent 6555147: mostly see-through starch, less of
// the opaque kind, in grains. (Hoseney: only a search summary was read, not the paper.) The flake's volume differs by source: about 8 times (Virot) or 20 to 50 times (Wikipedia); drawn twice as wide as the kernel, as Virot
// measured (round flake 8 times its volume, winged one 3 times, its gaps not counted). By eye: outline and colours, where the germ and the opaque starch lie, the number of strips, where they end up on the flake, the drops and steam pockets (far too large), timing, the tub.
// Left out: the small jump the flake makes (Virot), because the prop stands on the floor.

import * as THREE from 'three';
import { noise3, smoothstep as ss } from './lib/noise.js';
import { solidMesh, slope, smin } from './lib/solidMesh.js';
import { bumpy } from './lib/bumpy.js';
import { tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'popcorn',
  summary: 'A popcorn kernel that heats, splits and bursts into a white flake; whole, cut open, or a striped tub full.',
  notes: 'pop: 0 kernel, 0.35 hull splits, 0.85 flake. A kernel at pop 0 is small, give it a larger size. cutaway: the inside shows until about pop 0.6. tub ignores pop.',
  tags: ['food', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'hull (tub: stripes); default natural' },
    kind: { type: 'enum', values: ['butterfly', 'mushroom'], default: 'butterfly', doc: 'flake: winged or round' },
    view: { type: 'enum', values: ['single', 'cutaway', 'tub'], default: 'single', doc: 'cutaway = starch, germ, water turning to steam' },
  },
  ownColor: p => (p.view === 'tub' ? '#c3201f' : '#d98a1c'),
  animatable: { pop: { min: 0, max: 1, default: 1, doc: '0 kernel, 1 flake' } },
};

const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k;
const SPLIT = 0.35;

// --- the kernel: 1 unit = 3.1 mm, standing on its tip cap. [radius, height] from the tip to the crown.
const LINE = new THREE.CatmullRomCurve3([[0, -1.36], [0.2, -1.33], [0.27, -1.2], [0.36, -1.06], [0.66, -0.62], [0.9, -0.1], [0.97, 0.35], [0.82, 0.83], [0.46, 1.1], [0, 1.18]].map(([r, y]) => new THREE.Vector3(r, y, 0)));
const ROWS = 30, OUT = LINE.getPoints(240);
const lineAt = u => { const f = clamp(u) * 240, i = Math.min(239, Math.floor(f)), k = f - i; return [mix(OUT[i].x, OUT[i + 1].x, k), mix(OUT[i].y, OUT[i + 1].y, k)]; };
const flatter = 0.84;
const onKernel = (u, a) => { const [r, y] = lineAt(u), n = 1 + 0.05 * (noise3(3, Math.cos(a) * 1.3, y * 1.2, Math.sin(a) * 1.3) - 0.5); return [r * n * Math.cos(a), y, r * n * Math.sin(a) * flatter]; };

// --- the flake: lobes = { at, out (long way), flat (thin way), r: [long, wide, thin], bend, late (0..1) }
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const WINGS = [                                                                  // the first to come out is the first in the list
  [[0.05, 0.75, 0.15], [0.1, 1, 0.1], [0.3, 0, 1], [0.95, 0.85, 0.62], 0.1],
  [[0.95, 1.2, 0.25], [1, 0.75, 0.1], [-0.5, 0.7, 0.6], [0.85, 0.72, 0.4], 0.45],
  [[-0.85, 1.35, -0.05], [-0.8, 1, -0.1], [0.5, 0.45, 0.75], [0.88, 0.74, 0.42], -0.4],
  [[0.15, 1.7, -0.35], [0.1, 1, -0.5], [0.9, -0.1, 0.3], [0.7, 0.75, 0.42], 0.3],
  [[-1.15, 0.2, 0.35], [-1, -0.25, 0.35], [0.1, 0.8, 0.6], [0.82, 0.66, 0.42], 0.5],
  [[1.1, 0.05, -0.1], [1, -0.4, 0], [0.2, 0.75, 0.65], [0.85, 0.7, 0.42], -0.45],
  [[0.25, 0.65, 0.95], [0.25, 0.25, 1], [0.7, 0.7, -0.2], [0.66, 0.62, 0.4], 0.3],
  [[-0.2, 0.35, -1], [-0.2, 0, -1], [0.2, 1, 0.1], [0.8, 0.78, 0.46], 0.3],
  [[-0.5, 0.95, 0.75], [-0.4, 0.5, 0.8], [0.8, -0.1, 0.5], [0.58, 0.55, 0.36], -0.3],
];
function makeFlake(kind, rng) {
  const seed = 1 + Math.floor(rng() * 50), wob = () => (rng() - 0.5) * 0.22;
  const lobes = kind === 'mushroom'
    ? Array.from({ length: 13 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.39996; return { at: [1.0 * r * Math.cos(a), 0.74 + 0.95 * y, 1.0 * r * Math.sin(a)], late: 0.36 + 0.5 * i / 13 }; })
    : WINGS.map(([at, out, flat, r, bend], i, all) => { const o = unit(out.map(v => v + wob())), w = unit(cross(flat, o)); return { at: at.map(v => v + wob() * 0.6), o, w, f: cross(o, w), r: r.map((v, k) => v * (k === 2 ? 0.8 : 1) * (1 + wob() * 0.4)), bend: bend * 1.6, late: i / all.length }; });   // thin curled petals
  // rough distance to one lobe, without the fine crumpling
  const lobe = (L, x, y, z) => {
    const d = [x - L.at[0], y - L.at[1], z - L.at[2]]; if (!L.r) return Math.hypot(...d) - 0.75;
    const a = dot(d, L.o), b = dot(d, L.w), c = dot(d, L.f) + L.bend * (a * a + 0.5 * b * b), k0 = Math.hypot(a / L.r[0], b / L.r[1], c / L.r[2]), k1 = Math.hypot(a / L.r[0] ** 2, b / L.r[1] ** 2, c / L.r[2] ** 2);
    return k1 < 1e-6 ? -L.r[2] : k0 * (k0 - 1) / k1;
  };
  const puff = (s, x, y, z) => Math.abs(2 * noise3(s, x, y, z) - 1);              // rounded swellings with sharp valleys between them
  // the round flake's skin: uneven low swellings that meet in creases
  const knobs = Array.from({ length: 30 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 30, a = i * 2.39996 + rng() * 0.5, r = Math.sqrt(1 - y * y); return [...unit([r * Math.cos(a), y + 0.25 * (rng() - 0.5), r * Math.sin(a)]), 0.5 + 0.35 * rng()]; });
  const swell = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; let up = 0; for (const [a, b, c, r] of knobs) up = Math.max(up, r * r - (2 - 2 * (x * a + y * b + z * c) / l)); return 0.85 * Math.min(0.5, up) - 0.12; };
  const body = (x, y, z) => {
    if (kind === 'mushroom') return (Math.hypot(x, (y - 0.74) * 1.04, z) - 1.68);
    y += SINK; let d = 9; for (const L of lobes) d = smin(d, lobe(L, x, y, z), 0.16); return d;
  };
  const f = (x, y, z) => {
    const far = body(x, y, z); if (far > 0.75) return far - 0.3;
    const wx = x + 0.26 * (noise3(seed, x * 1.3, y * 1.3, z * 1.3) - 0.5), wy = y + 0.26 * (noise3(seed + 1, x * 1.3, y * 1.3, z * 1.3) - 0.5), wz = z + 0.26 * (noise3(seed + 2, x * 1.3, y * 1.3, z * 1.3) - 0.5);
    let d = kind === 'mushroom' ? far : body(wx, wy, wz);
    if (Math.abs(d) < 0.6) d -= kind === 'mushroom' ? swell(wx, wy - 0.74, wz) + 0.1 * puff(seed + 4, wx * 2.7, wy * 2.7, wz * 2.7) : 0.2 * (noise3(seed + 3, wx * 1.9, wy * 1.9, wz * 1.9) - 0.5) + 0.07 * (noise3(seed + 4, wx * 4.1, wy * 4.1, wz * 4.1) - 0.5);   // soft swellings, no sharp valleys
    return smax(d, 0.42 - Math.hypot(x / 1.2, (y + 1.35) / 0.9, z / 1.2), 0.2);       // a hollow at the foot, where the hull stays
  };
  // the tub's pieces: the same petals, but plump and smooth, so a coarse mesh still shows round curled puffs
  const plump = (x, y, z) => { const e = 0.1 * (noise3(seed + 6, x * 1.5, y * 1.5, z * 1.5) - 0.5); return body(x + e, y + 0.1 * (noise3(seed + 7, x * 1.5, y * 1.5, z * 1.5) - 0.5), z + 0.1 * (noise3(seed + 8, x * 1.5, y * 1.5, z * 1.5) - 0.5)) - 0.2 - 0.08 * (noise3(seed + 9, x * 2.3, y * 2.3, z * 2.3) - 0.5); };
  return { f, plump: kind === 'mushroom' ? f : plump, lobe: kind === 'mushroom' ? lobe : (L, x, y, z) => lobe(L, x, y + SINK, z), lobes };
}
const SINK = 0.62;                                                                // how far the winged flake sits down round the hull
const smax = (a, b, k) => -smin(-a, -b, k);
// Light lost in the folds (0..1): how much of the way out of the surface is open.
const open = (f, p, n) => { let s = 0; for (const e of [0.12, 0.3, 0.6]) s += clamp(f(p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e) / e); return s / 3; };

// --- paint. Flake: p = place on the finished flake, flag = [how near the hull, fold]. Kernel skin: p = place on the kernel, flag = [distance to a tear, -].
const FLAKE = `vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.3), h31(p + 41.7)); }
vec2 cellF(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), d = g + h33(i + g) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else b = min(b, l); }
  return sqrt(vec2(a, b)); }
void coat(vec3 p, vec2 flag) {
  float px = max(length(fwidth(p)), 1e-5), fine = 1.0 - smoothstep(0.03, 0.09, px), a = n3(p * 2.3 + 4.0), b = n3(p * 9.0), c = n3(p * 23.0);
  vec2 q = cellF(p * 8.0), r = cellF(p * 19.0 + 5.0); float see = 1.0 - smoothstep(0.012, 0.035, px), see2 = 1.0 - smoothstep(0.006, 0.016, px);   // fine bubbly skin, faded when too small to see
  float dome = sqrt(max(0.0, 1.0 - (q.x / 0.7) * (q.x / 0.7))), dome2 = sqrt(max(0.0, 1.0 - (r.x / 0.7) * (r.x / 0.7))), wall = 1.0 - smoothstep(0.0, 0.22, q.y - q.x);
  gT = mix(vec3(1.0, 0.985, 0.94), vec3(1.0, 0.86, 0.56), clamp(1.1 * flag.y * flag.y + 0.3 * a - 0.12, 0.0, 1.0)) * (0.96 + 0.05 * b) * mix(vec3(1.0), vec3(0.98, 0.93, 0.82), 0.55 * wall * see);
  float hull = clamp(flag.x * (0.55 + 0.9 * b), 0.0, 1.0); gT = mix(gT, vec3(0.93, 0.74, 0.40), hull * 0.75);
  gT *= mix(vec3(1.0), vec3(1.0, 0.93, 0.80), uWet * 0.6); gWet = 0.7 * uWet;
  float fold = abs(2.0 * n3(p * 1.9 + 3.0) - 1.0), crease = uRough * (1.0 - smoothstep(0.0, 0.22, fold)); gT *= mix(vec3(1.0), vec3(0.95, 0.82, 0.56), crease);      // the tub's flakes have few corners: folds are painted
  gBump = uRough * 0.2 * min(fold, 0.5) + (0.02 * n3(p * 5.0 + 2.0) + 0.016 * dome * see + 0.006 * dome2 * see2) * (1.0 - 0.5 * uWet); gTurn = 0.42;     // light shines into the foam, so its shade is soft
}`;
const HULL = `void coat(vec3 p, vec2 flag) {
  float a = n3(p * vec3(5.0, 1.6, 5.0)), b = n3(p * vec3(30.0, 6.0, 30.0)), cap = 1.0 - smoothstep(-1.17, -1.08, p.y + 0.06 * (a - 0.5)), up = smoothstep(-1.1, 0.9, p.y);
  gT = mix(vec3(1.18, 1.35, 1.9), vec3(1.0), up) * (0.9 + 0.18 * a + 0.05 * b) * mix(vec3(1.0), vec3(0.93, 0.80, 0.62), uHot);
  lay(vec3(0.56, 0.40, 0.22) * (0.7 + 0.5 * b), cap * 0.9); gWet = 0.75 * (1.0 - cap);
  if (!gl_FrontFacing) { gT *= 0.0; gF = vec3(0.80, 0.56, 0.24) * (0.8 + 0.3 * a); gWet = 0.2; }
  lay(vec3(0.16, 0.07, 0.02), (1.0 - smoothstep(0.0, 0.035, flag.x)) * uTear);
  gBump = 0.004 * b + 0.05 * cap * b;
}`;
// the cut face: p.xy = place, flag.x = distance to the outline
const CUT = `float h2(vec2 p) { return h31(vec3(p, 3.7)); }
void coat(vec3 p, vec2 flag) {
  vec2 q = p.xy + 0.06 * (vec2(n3(vec3(p.xy * 4.0, 1.0)), n3(vec3(p.xy * 4.0, 2.0))) - 0.5); float px = max(length(fwidth(p.xy)), 1e-5), a = n3(vec3(p.xy * 3.0, 5.0)), b = n3(vec3(p.xy * 22.0, 6.0));
  vec2 g = fract(p.xy * 22.0), id = floor(p.xy * 22.0); float d1 = 9.0, d2 = 9.0;
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 o = vec2(float(i), float(j)), c = o + 0.15 + 0.7 * vec2(h2(id + o), h2(id + o + 31.0)) - g; float d = length(c); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
  float grain = (1.0 - smoothstep(0.02, 0.16, d2 - d1)) * (1.0 - smoothstep(0.02, 0.05, px)), floury = 1.0 - smoothstep(0.80, 1.06, length((q - vec2(0.10, 0.10)) / vec2(0.40, 0.56)) + 0.25 * (a - 0.5));
  vec3 glassy = mix(vec3(0.80, 0.50, 0.15), vec3(0.90, 0.64, 0.26), a), soft = vec3(0.97, 0.93, 0.82);
  vec3 c = mix(mix(glassy, vec3(0.92, 0.70, 0.36), uHot), mix(soft, vec3(0.96, 0.89, 0.70), uHot), floury) * (0.93 + 0.1 * b); c *= 1.0 - 0.13 * grain * (1.0 - 0.85 * uHot);
  gWet = mix(0.55, 0.9, uHot) * (1.0 - 0.8 * floury);
  // water: small drops between the grains, then pockets of steam that grow with the heat
  vec2 w = p.xy * 3.6 + 7.0, wi = floor(w); float drop = 0.0, gas = 0.0, rim = 0.0;
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
    vec2 o = wi + vec2(float(i), float(j)), m = o + 0.12 + 0.76 * vec2(h2(o + 5.0), h2(o + 17.0)), v = w - m; float big = h2(o + 43.0), turn = h2(o + 71.0) * 6.3; if (big < 0.22) continue;
    v = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * v; v.x *= 1.0 + 0.5 * h2(o + 91.0);
    float mine = smoothstep(0.35 * big, 0.35 * big + 0.6, uHot), r = mix(0.11 + 0.11 * big, 0.17 + 0.22 * big, mine), l = length(v) * (1.0 + 0.16 * (n3(vec3(p.xy * 16.0, big * 9.0)) - 0.5)), e = max(px * 3.6, 0.015);
    float in1 = 1.0 - smoothstep(r - e, r + e, l); drop = max(drop, in1 * (1.0 - mine)); gas = max(gas, in1 * mine); rim = max(rim, in1 * smoothstep(0.55 * r, r, l) * mine);
  }
  vec2 k = mat2(0.94, 0.34, -0.34, 0.94) * (q - vec2(-0.30, -0.52)); float germ = length(k / vec2(0.25, 0.56)), core = length((k - vec2(0.02, -0.02)) / vec2(0.085, 0.36));
  float inside = smoothstep(0.08, 0.13, flag.x) * smoothstep(1.0, 1.12, germ) * smoothstep(-1.10, -1.0, q.y); drop *= inside; gas *= inside; rim *= inside;
  c = mix(c, vec3(0.16, 0.46, 0.72), drop * 0.85); c = mix(c, mix(vec3(0.93, 0.96, 0.98), vec3(0.66, 0.50, 0.28), rim * 0.75), gas * 0.9); gWet = max(gWet, drop);
  // germ: low on one side, with the young plant in it
  float inG = 1.0 - smoothstep(0.97, 1.03, germ); c = mix(c, mix(vec3(0.95, 0.85, 0.55), vec3(0.50, 0.31, 0.10), smoothstep(0.84, 0.97, germ)) * (0.94 + 0.1 * b), inG); gWet *= 1.0 - 0.7 * inG; c = mix(c, vec3(0.72, 0.60, 0.22) * (0.9 + 0.2 * b), (1.0 - smoothstep(0.85, 1.05, core)) * inG * 0.8);
  c = mix(c, vec3(0.60, 0.43, 0.24) * (0.75 + 0.5 * b), 1.0 - smoothstep(-1.15, -1.07, q.y)); gWet *= smoothstep(-1.15, -1.0, q.y);
  c = mix(c, vec3(0.36, 0.17, 0.04), 1.0 - smoothstep(0.045, 0.06, flag.x));
  float front = p.y + 0.5 * (a - 0.5) + 0.12 * (b - 0.5) + 0.25 * p.x * p.x - uLeft; if (front > 0.0) discard; c = mix(c, vec3(1.0, 0.97, 0.89), smoothstep(-0.28, -0.04, front));
  gT = vec3(0.0); gF = c; gTurn = 0.2; gBump = 0.003 * b - 0.010 * gas;
}`;
const TUB = `void coat(vec3 p, vec2 flag) {
  float s = p.x * 10.0, e = max(fwidth(s), 0.004), k = abs(fract(s) - 0.5), red = smoothstep(0.25 - e, 0.25 + e, k), b = n3(vec3(cos(p.x * 6.2832) * 30.0, p.y * 14.0, sin(p.x * 6.2832) * 30.0)), lip = smoothstep(0.985, 0.995, p.y);
  if (!gl_FrontFacing || flag.x > 0.5) red = 0.0; gT = vec3(0.93 + 0.1 * b); lay(vec3(0.93, 0.90, 0.84) * (0.94 + 0.08 * b), 1.0 - red); lay(vec3(0.95, 0.92, 0.86), lip); gBump = 0.002 * b;
}`;

// A geometry from lists, with the two paint attributes.
function sheet(pos, idx, aC, aS, nor) {
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['aC', aC], ['aS', aS], ...(nor ? [['normal', nor]] : [])]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g;
}

export function build(params, ctx) {
  const object = new THREE.Group(), stand = new THREE.Group(), made = []; object.add(stand);
  const keep = x => { made.push(x); return x; }, view = params.view, cut = view === 'cutaway', hot = { value: 0 }, wet = { value: 0 }, tear = { value: 0 }, eaten = { value: 9 };
  const own = ctx.color(params.color ?? meta.ownColor(params));
  const lit = (color, rough, rim, key, paint, uniforms, main = false) => { const m = keep(bumpy(ctx.mat.solid(color, { rough, rim, main }), 'popcorn-' + key, paint, uniforms)); m.side = THREE.DoubleSide; return m; };
  const add = (geo, mat, name) => { const o = new THREE.Mesh(keep(geo), mat); o.name = name; stand.add(o); return o; };
  const foam = lit(0xfff8ea, 0.85, 0.06, 'flake', FLAKE, { uWet: wet, uRough: { value: view !== 'tub' ? 0 : params.kind === 'mushroom' ? 0.4 : 0.25 } }), flake = makeFlake(params.kind, ctx.rng);
  const foamPaint = foam.onBeforeCompile;   // light passes through the thin foam: shadows stay warm cream, a small fixed lift (not the glow)
  foam.onBeforeCompile = s => { foamPaint(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.84, 0.58) * diffuseColor.rgb * 0.17;\n#include <opaque_fragment>'); };
  foam.customProgramCacheKey = () => 'popcorn-flake-warm';
  // The corners of a flake, with its paint: shade in the folds, colour near the hull.
  const paintFlake = (tris, soft = 0.03, fld = flake.f) => {
    const up = new Map(), root = p => { while (up.has(p)) p = up.get(p); return p; }, size = new Map();       // loose crumbs: keep only the largest joined piece
    for (let i = 0; i < tris.length; i += 3) for (let k = 1; k < 3; k++) { const a = root(tris[i]), b = root(tris[i + k]); if (a !== b) { const [s, l] = (size.get(a) || 1) < (size.get(b) || 1) ? [a, b] : [b, a]; up.set(s, l); size.set(l, (size.get(a) || 1) + (size.get(b) || 1)); } }
    const whole = [...size].sort((a, b) => b[1] - a[1])[0][0]; tris = tris.filter(p => root(p) === whole);
    const list = [], idx = [], ids = new Map(); for (const p of tris) { if (!ids.has(p)) { ids.set(p, list.length); list.push(p); } idx.push(ids.get(p)); }
    const pos = [], nor = [], aS = [];
    for (const p of list) { const n = unit(slope(fld, p, soft)), o = open(fld, p, n); pos.push(...p); nor.push(...n); aS.push(mix(0.72, 1, ss(0.05, 0.75, o)), clamp(1.25 - Math.hypot(p[0], (p[1] + 0.75) * 1.1, p[2]) / 1.25), 1 - ss(0.1, 0.75, o)); }
    return { pos, nor, aS, idx, list };
  };
  const tints = m => ({ setColor: hex => { m.color.setHex(hex); m.userData.rimColor.value.setHex(hex).lerp(new THREE.Color(0xffffff), 0.6); },
    setGlow: v => { for (const x of made) if (x.isMaterial && x.emissive) { x.emissive.copy(x.color); x.emissiveIntensity = v * (x === m ? 0.35 : 0.22); } } });
  const dispose = () => made.forEach(x => x.dispose());

  if (view === 'tub') {
    const R = [1.3, 1.75], H = 3.1, paper = lit(own, 0.6, 0.15, 'tub', TUB, {}, true), N = 72, M = 4, pos = [], aC = [], aS = [], idx = [];
    const wall = [...Array.from({ length: M + 1 }, (_, j) => [mix(R[0], R[1], j / M), H * j / M, 0]), [R[1] + 0.07, H + 0.02, 1], [R[1] + 0.08, H + 0.07, 1], [R[1] + 0.02, H + 0.1, 1], [R[1] - 0.04, H + 0.05, 1], [R[1] - 0.12, H - 0.6, 1]];
    wall.forEach(([r, y, flag]) => { for (let i = 0; i <= N; i++) { const a = TAU * i / N; pos.push(r * Math.sin(a), y, r * Math.cos(a)); aC.push(i / N, Math.min(1, y / H), 0); aS.push(flag && y < H ? 0.6 : 1, flag, 0); } });
    for (let j = 0; j < wall.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    add(sheet(pos, idx, aC, aS), paper, 'tub');
    // The heap: rough flakes in rings on a dome, and one crumpled layer under them, so no gap shows the tub's inside.
    const makeRough = fl => paintFlake(solidMesh(fl.plump, [-2.9, -1.9, -2.9], [2.9, 3.3, 2.9], params.kind === 'mushroom' ? 0.57 : 0.54).skin, 0.16, fl.plump), roughs = [makeRough(flake), makeRough(makeFlake(params.kind, ctx.rng))], all ={ pos: [], nor: [], aC: [], aS: [], idx: [] }, rng = ctx.rng;
    let nPut = 0;
    const put = (s, at, q) => { const rough = roughs[nPut++ % 2], m =new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(s, s, s)), n0 = all.pos.length / 3, v = new THREE.Vector3(), shift = rng() * 20;
      rough.list.forEach((p, i) => { v.set(p[0], p[1] - 0.5, p[2]).applyMatrix4(m); const r = Math.hypot(v.x, v.z), in1 = Math.min(1, mix(R[1] - 0.06, 9, ss(H + 0.08, H + 0.9, v.y)) / r); v.x *= in1; v.z *= in1; const depth = ss(-0.62, 0.1, v.y - dome(Math.hypot(v.x, v.z))); all.pos.push(v.x, v.y, v.z); all.aC.push(p[0] + shift, p[1], p[2]); all.aS.push(rough.aS[3 * i] * mix(0.7, 1, depth), rough.aS[3 * i + 1], rough.aS[3 * i + 2]);
        v.fromArray(rough.nor, 3 * i).applyQuaternion(q); all.nor.push(v.x, v.y, v.z); }); 
      const buried = k => { const o = 3 * (n0 + k); return all.pos[o + 1] < dome(Math.hypot(all.pos[o], all.pos[o + 2])) - 0.33; };   // under the crumpled layer: nobody sees it
      for (let k = 0; k < rough.idx.length; k += 3) { const t = rough.idx.slice(k, k + 3); if (!t.every(buried)) all.idx.push(...t.map(v => n0 + v)); } };
    const dome = r => H + 0.1 + 0.75 * (1 - (r / R[1]) ** 2);
    [[0, 1], [0.66, 6], [1.18, 10], [1.53, 12]].forEach(([r, n], ring) => { for (let i = 0; i < n; i++) { const a = TAU * (i + 0.5 * (ring % 2) + 0.25 * (rng() - 0.5)) / n, d = r + 0.08 * (rng() - 0.5), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 6.3, rng() * 6.3, rng() * 6.3)); put(0.215 + 0.035 * rng() - (ring === 3 ? 0.025 : 0), [d * Math.sin(a), dome(d) - 0.12 + 0.14 * rng(), d * Math.cos(a)], q); } });
    const n0 = all.pos.length / 3, U = 12, V = 36; for (let j = 0; j <= U; j++) for (let i = 0; i <= V; i++) { const r = (R[1] - 0.08) * j / U, a = TAU * i / V, x = r * Math.sin(a), z = r * Math.cos(a); all.pos.push(x, dome(r) - 0.3, z); all.nor.push(0, 1, 0); all.aC.push(x * 5, 0, z * 5); all.aS.push(0.45, 0.2, 1); if (j < U && i < V) { const k = n0 + j * (V + 1) + i; all.idx.push(k, k + V + 1, k + 1, k + 1, k + V + 1, k + V + 2); } }
    add(sheet(all.pos, all.idx, all.aC, all.aS, all.nor), foam, 'flakes');
    const bounds = tightBounds(object, () => {}, [0], 0.01); bounds.min.y = 0;
    return { object, bounds, ...tints(paper), update() {}, dispose };
  }

  // --- one kernel and its flake
  const fine = paintFlake(solidMesh(flake.f, [-2.9, -1.9, -2.9], [2.9, 3.3, 2.9], params.kind === 'mushroom' ? 0.12 : 0.115).skin), n = fine.list.length;
  const geo = sheet(fine.pos.slice(), fine.idx, fine.pos, fine.aS, fine.nor), puffed = add(geo, foam, 'flake'), L = flake.lobes, NEAR = 4, who = new Uint8Array(n * NEAR), share = new Float32Array(n * NEAR);
  fine.list.forEach((p, i) => { const d = L.map((l, q) => [flake.lobe(l, ...p), q]).sort((a, b) => a[0] - b[0]), edge = d[NEAR][0], w = d.slice(0, NEAR).map(([v]) => Math.exp((d[0][0] - v) / 0.16) * ss(0, 0.12, edge - v) + 1e-9), sum = w.reduce((a, b) => a + b); w.forEach((v, q) => { who[i * NEAR + q] = d[q][1]; share[i * NEAR + q] = v / sum; }); });
  // where the crumpled starch waits: small, in the middle of the kernel (cut kernel: behind the face)
  const K0 = cut ? 0.15 : 0.3, WAIT = [0, 0.2, cut ? -0.42 : 0];

  const skin = lit(own, 0.4, 0.25, 'hull', HULL, { uHot: hot, uTear: tear }, true), strips = cut ? 3 : 5, COLS = cut ? 12 : 10, from = cut ? Math.PI : 0.5, turn = cut ? Math.PI : TAU, seed = 60;
  const LOW = 0.36, edge = (i, u) => from + turn * i / strips + (cut && (i === 0 || i === strips) ? 0 : 0.42 * (noise3(seed + (i % strips), u * 9, 0, 0) - 0.5) * ss(LOW - 0.1, LOW + 0.25, u) + 0.12 * (noise3(seed + (i % strips), u * 26, 5, 0) - 0.5) * ss(LOW, LOW + 0.1, u));
  const hull = [];
  for (let s = 0; s < strips; s++) {
    const mid = from + turn * (s + 0.5) / strips, rest = [], aC = [], aS = [], idx = [];
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
      const u = j / ROWS, a = mix(edge(s, u), edge(s + 1, u), i / COLS), p = onKernel(u, a), gap = Math.min(i, COLS - i) / COLS * turn / strips * lineAt(u)[0];
      rest.push(...p); aC.push(...p); aS.push(1, u < LOW - 0.04 || (cut && ((s === 0 && i < COLS / 2) || (s === strips - 1 && i > COLS / 2))) ? 1 : gap + 0.3 * (1 - ss(LOW - 0.04, LOW + 0.06, u)), 0);
      if (j < ROWS && i < COLS) { const k = j * (COLS + 1) + i; idx.push(k, k + COLS + 1, k + 1, k + 1, k + COLS + 1, k + COLS + 2); }
    }
    // the strip's middle line, the part that rolls
    const spine = Array.from({ length: ROWS + 1 }, (_, j) => onKernel(j / ROWS, mid)), out = [Math.cos(mid), 0, Math.sin(mid) * flatter]; const l = Math.hypot(...out); hull.push({ geo: add(sheet(rest.slice(), idx, aC, aS), skin, 'hull').geometry, rest, spine, out: out.map(v => v / l), most: 1.3 + 0.9 * ctx.rng(), late: s === 0 ? 0 : 0.1 + 0.3 * ctx.rng() });
  }
  // the starch that has not foamed yet: fills the hull, shrinks away as the foam takes over
  const face = { pos: [], aC: [], aS: [], idx: [] }, rim = OUT.filter((_, i) => i % 6 === 0), W = 26;
  let block;
  if (cut) {
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= W; i++) { const u = j / ROWS, r = onKernel(u, 0)[0], l = onKernel(u, Math.PI)[0], v = i / W * 2 - 1, k = v * (1.5 - 0.5 * v * v), x = mix(l, r, (k + 1) / 2), y = lineAt(u)[1]; face.pos.push(x, y, 0); face.aC.push(x, y, 0); face.aS.push(1, Math.min(...rim.map(p => Math.hypot(Math.abs(x) - p.x, y - p.y))), 0); if (j < ROWS && i < W) { const q = j * (W + 1) + i; face.idx.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1); } }
    block = add(sheet(face.pos, face.idx, face.aC, face.aS), lit(0xffffff, 0.6, 0.05, 'cut', CUT, { uHot: hot, uLeft: eaten }), 'cut face');
  } else {
    const S = 24; for (let j = 0; j <= ROWS; j += 2) for (let i = 0; i <= S; i++) { const p = onKernel(j / ROWS, TAU * i / S).map(v => v * 0.95); face.pos.push(...p); face.aC.push(...p); face.aS.push(0.9, 0.3, 0.4); if (j < ROWS && i < S) { const q = j / 2 * (S + 1) + i; face.idx.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); } }
    block = add(sheet(face.pos, face.idx, face.aC, face.aS), foam, 'starch');
  }
  // steam: soft clouds that always face the camera, gone before the flake has set
  const CLOUDS = 9, at = [], corner = [], sIdx = []; for (let i = 0; i < CLOUDS; i++) { const a = ctx.rng() * TAU, r = 0.25 + 0.9 * ctx.rng(), h = 0.9 + 1.5 * ctx.rng(), late = 0.5 * i / CLOUDS; for (let c = 0; c < 4; c++) { at.push(r * Math.cos(a), h, (cut ? Math.abs(r * Math.sin(a)) : r * Math.sin(a)) + 0.3); corner.push(c % 2 * 2 - 1, (c >> 1) * 2 - 1, late); } sIdx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3); }
  const blown = { value: 0 }, sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); sGeo.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 3)); sGeo.setIndex(sIdx);
  const steam = add(sGeo, keep(new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 1 }, uBlown: blown }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `attribute vec3 corner; uniform float uBlown; varying vec2 vQ; varying float vA; void main() { float k = clamp((uBlown - corner.z) / 0.5, 0.0, 1.0); vQ = corner.xy; vA = 0.42 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.35, 1.0, k));
      vec4 m = modelViewMatrix * vec4(position * mix(0.45, 1.0, k), 1.0); m.xy += corner.xy * length(modelMatrix[0].xyz) * mix(0.3, 0.85, k); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uOpacity; varying vec2 vQ; varying float vA; void main() { float r = length(vQ); gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), uOpacity * vA * pow(max(0.0, 1.0 - r), 1.5)); }` })), 'steam'); ctx.mat.noBounds(steam); stand.remove(steam);    // back in once the size is measured

  let shown = -1, low = 0;
  function pose(pop) {
    if (pop === shown) return; shown = pop;
    const s = clamp((pop - SPLIT) / (0.85 - SPLIT)); hot.value = clamp(pop / SPLIT); tear.value = ss(SPLIT - 0.04, SPLIT, pop); wet.value = 1 - ss(0.72, 1, pop); blown.value = s;
    low = 1e9;
    // the foam: each lobe swells from the waiting place to its own place; it starts fast and slows down
    const grow = L.map(l => { const k = clamp((s - 0.5 * l.late) / (1 - 0.5 * l.late)), e = ss(0, 0.12, k); return 1 - (1 - k * mix(0.5, 1, e)) ** 1.9; }), P = geo.attributes.position.array;
    for (let i = 0; i < n; i++) {
      let g = 0; for (let q = 0; q < NEAR; q++) g += share[i * NEAR + q] * grow[who[i * NEAR + q]];
      const k = mix(K0, 1, g), o = 3 * i; for (let c = 0; c < 3; c++) P[o + c] = WAIT[c] * (1 - g) + k * fine.pos[o + c]; if (P[o + 1] < low) low = P[o + 1];
    }
    geo.attributes.position.needsUpdate = true; puffed.visible = !cut || s > 0;
    // the hull: each strip rolls outwards from its foot
    for (const h of hull) {
      const k = ss(0, 1, (s - 0.3 * h.late) / 0.62), A = h.geo.attributes.position.array, line = [h.spine[0].slice()], ang = [0];
      for (let j = 0; j <= ROWS; j++) ang[j] = k * h.most * ss(LOW * 0.5, 0.95, j / ROWS);
      const roll = (d, a) => { const r = dot(d, h.out), c = Math.cos(a), q = Math.sin(a); const dr = r * c + d[1] * q - r, dy = d[1] * c - r * q - d[1]; return [d[0] + h.out[0] * dr, d[1] + dy, d[2] + h.out[2] * dr]; };
      for (let j = 1; j <= ROWS; j++) { const d = roll(h.spine[j].map((v, c) => v - h.spine[j - 1][c]), (ang[j] + ang[j - 1]) / 2); line.push(line[j - 1].map((v, c) => v + d[c] * mix(1, 0.6, k))); }
      for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) { const o = 3 * (j * (COLS + 1) + i), d = roll([0, 1, 2].map(c => h.rest[o + c] - h.spine[j][c]), ang[j]); for (let c = 0; c < 3; c++) A[o + c] = line[j][c] + d[c]; if (A[o + 1] < low) low = A[o + 1]; }
      h.geo.attributes.position.needsUpdate = true; h.geo.computeVertexNormals();
    }
    // the starch that is left: whole, it shrinks inside the foam; cut, it is eaten away from the crown down
    const left = 1 - ss(0.18, 0.7, s); eaten.value = mix(-1.45, 1.4, left); block.visible = left > 0.02; if (!cut) { block.scale.setScalar(Math.max(0.02, left)); block.position.y = -0.9 * (1 - left); }
    stand.position.y = -low;                                                     // the lowest point always rests on the floor
  }
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);
  const bounds = tightBounds(object, pose, steps, 0.02); bounds.min.y = 0; stand.add(steam);
  return { object, bounds, ...tints(skin), update(t, state) { pose(clamp(state?.params?.pop ?? params.pop ?? 1)); }, dispose };
}
