// Prop: puddle. A patch of ground with a puddle in a dip: it reflects the sky, rain makes ripple rings, and it shrinks and thins as it dries, and the ground stays darker where it was wet.
// Exports: meta, build(params, ctx), KINDS, N (rain slots), RIPPLE_SPEED, impact(i, t) -> { x, z, age, P, k }, level(amount) (water level for amount 0..1).
// Kinds: asphalt (dark road, lane line), dirt (brown mud), cobbles (stone setts with water in the joints). Light: overcast, clear (sun glint), sunset.
// Sources. Water reflects little at a steep view and almost everything at a flat one: Fresnel, Schlick's form F = F0 + (1 - F0)(1 - cos)^5, F0 = ((n - 1)/(n + 1))^2 = 0.02 for n = 1.33: Wikipedia "Schlick's approximation", "Fresnel equations".
// Ripple speed: the slowest waves on clean water travel at 0.23 m/s (wavelength 1.7 cm): Wikipedia "Capillary wave". With 0.75 m per scene unit (by eye) that is 0.30 units/s (RIPPLE_SPEED).
// Fall speed of a 3 mm raindrop about 8 m/s: Wikipedia "Drop (liquid)"; I use 8 m/s = 10.7 units/s. Rain streaks are drawn 1/60 s long.
// Heavy rain (25 mm/h) on a 1.5 m^2 puddle is about 20,000 drops per second, my own sum: 25 mm/h = 6.9e-6 m/s, x 1.5 m^2 = 1.04e-5 m^3/s, / 5.2e-10 m^3 per 1 mm drop (pi/6 mm^3) = about 20,000. The prop shows up to 40 slots of 1 to 2 s (P = 1 + R), about 27 hits per second at full rain, not the real rate.
// A shallow film hides little of the ground (Beer-Lambert, exp(-k depth)): kinds differ in k (mud is much cloudier). The ground has a bowl and bumps (height field); water fills it up to a level, so as the level falls
//   the edge draws in and the last water sits in the deepest spots, like a real drying puddle. The ground stays darker where it was wet (a damp ring).
// By eye: all sizes, the bowl and bump shapes, 2.5 x stronger reflection than true Fresnel (so it reads on a phone), colours, sky looks, drop splash heights, ripple wavelength (6 cm) and envelope.
// Not checked: surface tension at the edge, real evaporation rate (amount is a picture of the level, not a clock), reflections of objects (only the sky, a few clouds and the sun).
// Rain streaks and splash drops are screen-facing quads, so with a steep camera angle they lean a little.

import * as THREE from 'three';
import { plain } from './lib/dress.js';
import { painted } from './lib/quadruped.js';
import { tightBounds } from './lib/arthropod.js';
import { makeSprites } from './lib/sprites.js';
import { hash01 } from '../engine/rng.js';

const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); }, fr = v => v - Math.floor(v);
export const N = 40, RIPPLE_SPEED = 0.23 / 0.75, FALL = 8 / 0.75, TOP = 1.6, SURF = 0.1, COS = 100;
export const level = a => 1.2 * clamp(a) ** 0.65 - 0.1;   // ground is never below -0.1 (see the test), so 0 is dry; the curve sets the water level for each amount
const R = (i, n) => hash01(i * 31.7 + n * 7.13 + 0.3);

// Rain slot i: every P seconds a drop lands at a new place; age = seconds since the last landing. A pure function of t.
export function impact(i, t) {
  const P = 1 + R(i, 1), ph = t / P + R(i, 2), k = Math.floor(ph), at = k2 => { const a = hash01(i * 31.7 + k2 * 7.13 + 0.3) * 6.2832, r = 1.15 * Math.sqrt(hash01(i * 17.3 + k2 * 3.77 + 1.9)); return [r * Math.cos(a), r * Math.sin(a)]; };
  return { x: at(k)[0], z: at(k)[1], age: (ph - k) * P, P, k, next: at(k + 1), left: (1 - (ph - k)) * P };
}

const N3 = `float h31(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }\n`;
const COB = `vec3 cob(vec2 p) { vec2 s = vec2(0.30, 0.20); p.x += mod(floor(p.y / s.y), 2.0) * s.x * 0.5; vec2 id = floor(p / s), f = fract(p / s) - 0.5, a = 0.5 - abs(f); float e = min(a.x * s.x, a.y * s.y);
  return vec3(smoothstep(0.004, 0.02, e), h31(vec3(id, 1.0)), smoothstep(0.0, 0.07, e)); }\n`;
const hgt = extra => `float hgt(vec2 q) { q.x *= 0.85; float h = dot(q, q) * 1.1 + 0.5 * (n3(vec3(q * 1.6 + 3.0, 0.0)) - 0.25) + 0.18 * (n3(vec3(q * 4.7, 5.0)) - 0.2); ${extra} return h; }\n`;
const WET = 'if (p.y < 0.097) { gT = vec3(0.6); return; } float d = uLevel - hgt(q), wet = smoothstep(-0.12, 0.03, d);';
const END_WET = 'gT *= 1.0 - 0.55 * wet; gF *= 1.0 - 0.4 * wet; gWet = smoothstep(-0.04, 0.02, d); }';

export const KINDS = {
  asphalt: { own: '#3d3f43', tint: [0.04, 0.05, 0.06], k: 2.5, pre: '', extra: '', coat: `void coat(vec3 p, vec2 f) { vec2 q = p.xz; ${WET}
  float g = n3(vec3(q * 90.0, 1.0)), m = n3(vec3(q * 5.0, 2.0)), peb = step(0.9, n3(vec3(q * 150.0, 7.0))); gT = vec3((0.8 + 0.45 * g) * (0.85 + 0.3 * m)); lay(vec3(0.34, 0.34, 0.35), peb * 0.5);
  float line = smoothstep(1.2, 1.21, q.x) * (1.0 - smoothstep(1.34, 1.35, q.x)) * (0.55 + 0.45 * n3(vec3(q * 25.0, 3.0))); lay(vec3(0.78, 0.76, 0.68), line * 0.85); ${END_WET}` },
  dirt: { own: '#7a5a3a', tint: [0.33, 0.22, 0.12], k: 14, pre: '', extra: '', coat: `void coat(vec3 p, vec2 f) { vec2 q = p.xz; ${WET}
  float m = n3(vec3(q * 3.0, 2.0)), g = n3(vec3(q * 60.0, 1.0)), peb = step(0.92, n3(vec3(q * 110.0, 7.0))); gT = vec3((0.7 + 0.5 * m) * (0.85 + 0.3 * g)) * (1.0 + 0.3 * (1.0 - wet)); lay(vec3(0.45, 0.4, 0.35), peb * 0.6); ${END_WET}` },
  cobbles: { own: '#8d8780', tint: [0.1, 0.12, 0.12], k: 3, pre: COB, extra: 'h -= 0.1 * (1.0 - cob(q).z);', coat: `void coat(vec3 p, vec2 f) { vec2 q = p.xz; ${WET}
  vec3 c = cob(q); gT = vec3((0.75 + 0.5 * c.y) * (0.9 + 0.2 * n3(vec3(q * 40.0, 1.0)))); lay(vec3(0.07, 0.1, 0.05), (1.0 - c.x) * 0.9); lay(vec3(0.12, 0.22, 0.08), (1.0 - c.x) * smoothstep(0.5, 0.8, n3(vec3(q * 8.0, 4.0))) * 0.7); ${END_WET}` },
};
const SKIES = { overcast: { top: [0.62, 0.66, 0.72], hor: [0.85, 0.87, 0.9], sun: [0, 0.5, -0.8], sunK: 0, cloud: 1 }, clear: { top: [0.3, 0.55, 0.95], hor: [0.85, 0.93, 1], sun: [0.25, 0.35, -0.9], sunK: 1.5, cloud: 0.6 }, sunset: { top: [0.35, 0.35, 0.6], hor: [1, 0.55, 0.3], sun: [0.2, 0.12, -0.97], sunK: 2.5, cloud: 0.5 } };

export const meta = {
  name: 'puddle',
  summary: 'A puddle on asphalt, dirt or cobbles: sky reflection, rain ripples, shrinks and thins as it dries, with damp ground left darker.',
  notes: 'Animate rain 0..1 (ripple rings and streaks) and amount 1..0 (the puddle dries up). Good for rain, reflection, evaporation stories.',
  tags: ['science', 'weather', 'water', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'ground colour' },
    kind: { type: 'enum', values: ['asphalt', 'dirt', 'cobbles'], default: 'asphalt', doc: 'asphalt road, dirt (brown mud), or stone setts' },
    light: { type: 'enum', values: ['overcast', 'clear', 'sunset'], default: 'overcast', doc: 'sky the water mirrors' },
  },
  ownColor: p => (KINDS[p?.kind] ?? KINDS.asphalt).own,
  animatable: {
    rain: { min: 0, max: 1, default: 0, doc: 'rain: 0 none, 1 heavy; drops fall and make ripple rings' },
    amount: { min: 0, max: 1, default: 1, doc: 'how much water: 1 full puddle, 0 dry; the water shrinks and thins as it falls, and damp ground stays darker' },
  },
};

const WV = 'varying vec3 vL, vW, vX, vY, vZ; void main() { vL = position; vX = mat3(modelMatrix) * vec3(1.0, 0.0, 0.0); vY = mat3(modelMatrix) * vec3(0.0, 1.0, 0.0); vZ = mat3(modelMatrix) * vec3(0.0, 0.0, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }';
const wf = (kind, K) => `uniform float uT, uOpacity, uLevel, uAbs, uRefl, uSunK, uCloud; uniform vec3 uTint, uTop, uHor, uSun; uniform vec4 uImp[${N}]; varying vec3 vL, vW, vX, vY, vZ;\n${N3}${K.pre}${hgt(K.extra)}
vec3 skyOf(vec3 R) { float y = clamp(R.y, 0.0, 1.0); vec3 c = mix(uHor, uTop, pow(y, 0.45)); vec2 u = R.xz / (y + 0.3);
  float cl = 0.7 * n3(vec3(u * 1.3, 0.0)) + 0.3 * n3(vec3(u * 3.5, 2.0)); c = mix(c, vec3(0.95), 0.4 * uCloud * smoothstep(0.45, 0.75, cl));
  return c + vec3(1.0, 0.95, 0.85) * pow(max(dot(R, normalize(uSun)), 0.0), 120.0) * uSunK; }
void main() {
  vec2 q = vL.xz; float d = uLevel - hgt(q); if (d <= 0.0) discard;
  vec2 g = vec2(0.0); float spl = 0.0;
  for (int i = 0; i < ${N}; i++) { vec4 I = uImp[i]; if (I.w < 0.001) continue; vec2 dv = q - I.xy; float r = length(dv) + 1e-4, s = r - ${RIPPLE_SPEED.toFixed(4)} * I.z, w = 0.035 + 0.04 * I.z, env = exp(-s * s / (w * w)) * I.w / sqrt(1.0 + r * 8.0), k = 75.0;
    g += env * (k * cos(k * s) - 2.0 * s / (w * w) * sin(k * s)) * dv / r; spl += I.w * exp(-r * r / 0.0008) * exp(-I.z * 16.0); }
  g = g * 0.004 + 0.01 * (vec2(n3(vec3(q * 8.0, uT * 0.4)), n3(vec3(q * 8.0 + 7.0, uT * 0.4))) - 0.5);
  vec3 n = normalize(vY - g.x * vX - g.y * vZ), V = normalize(cameraPosition - vW), sky = skyOf(reflect(-V, n));
  float c = max(dot(n, V), 0.0), F = min(1.0, uRefl * (0.02 + 0.98 * pow(1.0 - c, 5.0))), ab = 1.0 - exp(-uAbs * d), a = F + (1.0 - F) * ab, men = exp(-d * 60.0);
  vec3 col = (sky * F + uTint * (1.0 - F) * ab) / max(a, 1e-3); col = mix(col, vec3(1.0), clamp(spl * 0.5 + men * 0.35, 0.0, 1.0)); a = max(a, clamp(spl * 0.8 + men * 0.3, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * smoothstep(0.0, 0.03, d) * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export function build(params, ctx) {
  const K = KINDS[params.kind] ?? KINDS.asphalt, S = SKIES[params.light] ?? SKIES.overcast, made = [], keep = x => { made.push(x); return x; }, v3 = a => new THREE.Vector3(...a), lvl = { value: level(1) };
  const object = new THREE.Group(), H = 1.5, r = 0.25, shape = new THREE.Shape();
  shape.moveTo(-H + r, -H); shape.lineTo(H - r, -H); shape.quadraticCurveTo(H, -H, H, -H + r); shape.lineTo(H, H - r); shape.quadraticCurveTo(H, H, H - r, H); shape.lineTo(-H + r, H); shape.quadraticCurveTo(-H, H, -H, H - r); shape.lineTo(-H, -H + r); shape.quadraticCurveTo(-H, -H, -H + r, -H);
  const slabG = new THREE.ExtrudeGeometry(shape, { depth: SURF, bevelEnabled: false, curveSegments: 6 }); slabG.rotateX(-Math.PI / 2);
  const gm = keep(painted(ctx.mat.solid(ctx.color(params.color ?? K.own), { rough: 0.85, rim: 0.1 }), 'puddle-' + params.kind, `${hgt(K.extra).replace('float hgt', K.pre + 'float hgt')}${K.coat}`, { uLevel: lvl }));
  const slab = new THREE.Mesh(keep(plain(slabG)), gm); slab.name = 'ground'; object.add(slab);
  const planeG = keep(new THREE.PlaneGeometry(2 * H, 2 * H)); planeG.rotateX(-Math.PI / 2); planeG.translate(0, SURF + 0.003, 0);
  const imp = Array.from({ length: N }, () => new THREE.Vector4());
  const wm = keep(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uOpacity: { value: 1 }, uLevel: lvl, uAbs: { value: K.k }, uRefl: { value: 2.5 }, uSunK: { value: S.sunK }, uCloud: { value: S.cloud }, uTint: { value: v3(K.tint) }, uTop: { value: v3(S.top) }, uHor: { value: v3(S.hor) }, uSun: { value: v3(S.sun) }, uImp: { value: imp } }, vertexShader: WV, fragmentShader: wf(params.kind, K), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const water = new THREE.Mesh(planeG, wm); water.name = 'water'; water.renderOrder = 1; object.add(water);
  const NS = N + 3 * N + COS, sp = makeSprites(THREE, NS, [0.85, 0.92, 1]); keep(sp.geo); keep(sp.mat); sp.mesh.name = 'rain'; sp.mesh.renderOrder = 2; object.add(sp.mesh); sp.park(0, SURF + 0.01, 0);

  const pose = (t, rain, amount) => {
    lvl.value = level(amount); wm.uniforms.uT.value = t; let si = 0;
    for (let i = 0; i < N; i++) {
      const I = impact(i, t), act = ss(i / N * 0.7, i / N * 0.7 + 0.3, rain), amp = act * (0.45 + 0.55 * rain) * Math.exp(-I.age / 1.3) * (1 - ss(I.P * 0.7, I.P, I.age));
      imp[i].set(I.x, I.z, I.age, amp);
      const tf = I.left < TOP / FALL ? I.left : -1;   // the drop that will land next, on its way down
      if (tf >= 0 && act > 0.01) sp.set(si, I.next[0], SURF + FALL * tf, I.next[1], 0.004, FALL * 0.016, 0.45 * act * ss(0, 0.02, TOP / FALL - tf), 1); else sp.set(si, 0, 0, 0, 0, 0, 0);
      si++;
    }
    for (let i = 0; i < N; i++) for (let n = 0; n < 3; n++, si++) {   // splash drops thrown up by the landing, then falling back (g = 9.81 / 0.75 units/s^2)
      const I = impact(i, t), a = R(i * 3 + n, 5) * 6.2832, vh = 0.2 + 0.3 * R(i * 3 + n, 6), vy = 0.7 + 0.6 * R(i * 3 + n, 7), life = 2 * vy / (9.81 / 0.75), act = ss(i / N * 0.7, i / N * 0.7 + 0.3, rain);
      if (I.age > life || act < 0.01) { sp.set(si, 0, 0, 0, 0, 0, 0); continue; }
      sp.set(si, I.x + Math.cos(a) * vh * I.age, SURF + vy * I.age - 0.5 * (9.81 / 0.75) * I.age * I.age, I.z + Math.sin(a) * vh * I.age, 0.006, 0.006, 0.8 * act * (1 - I.age / life), 1);
    }
    for (let j = 0; j < COS; j++, si++) {   // streaks far from any ripple: only for the look of rain
      const Pc = 0.35 + 0.5 * R(j, 31), ph = t / Pc + R(j, 32), k = Math.floor(ph), y = SURF + TOP - FALL * (ph - k) * Pc, act = ss(j / COS * 0.7, j / COS * 0.7 + 0.3, rain) * rain;
      if (y < SURF + 0.02 || act < 0.01) { sp.set(si, 0, 0, 0, 0, 0, 0); continue; }
      const a = hash01(j * 5.3 + k * 1.7) * 6.2832, rr = 1.4 * Math.sqrt(hash01(j * 2.9 + k * 4.1 + 0.8));
      sp.set(si, rr * Math.cos(a), y, rr * Math.sin(a), 0.003, FALL * 0.016, 0.3 * act * ss(0, 0.3, SURF + TOP - y), 1);
    }
    sp.flush();
  };
  pose(0, 0, 1);
  const samples = []; for (let i = 0; i < 40; i++) for (const k of [0, 0.5, 1]) samples.push([i * 0.43 + 0.11, k, k === 0 ? 1 : 0.5 + 0.5 * k]);
  const bounds = tightBounds(object, i => pose(...samples[i]), samples.map((_, i) => i), 0.02); bounds.min.y = 0; pose(0, 0, 1);
  return {
    object, bounds,
    setColor(h) { ctx.mat.setColor(object, h); },
    setGlow(g) { ctx.mat.setGlow(object, 0.5 * g); },
    update(t, state) { pose(t, clamp(state?.params?.rain ?? 0), clamp(state?.params?.amount ?? 1)); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
