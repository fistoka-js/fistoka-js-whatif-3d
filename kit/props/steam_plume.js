// Prop: steam_plume. A rising plume of white steam from an opening: a wisp from a hot drink, a nozzle jet, a cooling-tower cloud, or a geyser.
// Exports: meta, build(params, ctx), KINDS, GEYSER, geyserTop(t), geyserFall(t), discs(kind, lean), reach(kind, lean), bound(...), size(amount), CEIL.
// Sources. Steam itself is invisible gas; the white is droplets that condense when it mixes with cooler air, so there is a clear gap at the opening:
//   Indiana Public Media "A Moment of Science: Clouds in the Kitchen"; Scientific American "How does bathwater give off steam?".
// A turbulent round jet widens at a half-angle of about 11.8 degrees (radius = 1/5 of the distance): Dartmouth ENGS 43 Turbulent-Jet notes; Chapter 9 of Fluid Mechanics (Dartmouth EFM).
// A buoyant plume widens by entrainment coefficient 0.10 to 0.16 (the jet value is lower): Morton, Taylor and Turner 1956; J. Fluid Mech. 763 (2015). I use 0.075 for the tower (by eye, so that it stays a column).
// Geyser: Old Faithful throws boiling water 106 to 184 ft (32 to 56 m, mean 130 ft), eruption 1.5 to 5 min: NPS "Old Faithful Geyser" and the NPS 2010 brochure. Cooling-tower plume is condensed water, not smoke: Wikipedia "Cooling tower".
// By eye: all sizes, the gap length (0.14, a bit over the nozzle's width), the jet's white part being 0.63 of the theory width, the pulse shape (rises fast, falls back slowly, about 4 s apart), lobes, strands, droplets, speeds, colours.
// Not checked: real droplet optics; the plume does not hide behind objects that stand inside its box (the box is drawn as one see-through volume); in front of or behind the box is right (engine/plumes.js).
// The plume is one see-through body: the shader walks along the line of sight, adds up the light (from the scene's own lights, with a little self-shadow) and the cover.
// The box never cuts it: the density is zero above CEIL x height and beyond 1.45 x the visible radius, and the box is built from reach() with a margin (tested).
// No state: every number is a pure function of t and the params. Frequencies are fixed; amount only changes size and thickness.

import * as THREE from 'three';
import { dress, plain } from './lib/dress.js';
import { tightBounds } from './lib/arthropod.js';

const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
// h = height of the steam, src = height of the opening, r0 = radius there, sp = widening per unit height, gap/gapS = clear gap and how it fades in,
// rise = speed the noise moves up, sc = noise per unit length, str = vertical stretch of the noise (strands), bil = lumpiness, lobe = cauliflower ridges (0..1),
// rf = visible edge as a share of the jet / plume theory radius, fine = ragged edge detail, warp, erode = narrowing with height, fade = share of the height where the top starts
// to break up, thin = how much density is lost toward the top, sig = how thick it is, mea = sway, curl = sway turns along the height.
export const KINDS = {
  wisp: { h: 2.6, src: 0, r0: 0.05, sp: 0.075, rf: 1.3, gap: 0.07, gapS: 0.13, rise: 0.5, sc: 3.0, str: 0.4, bil: 1.3, lobe: 0, fine: 1.1, warp: 1.5, erode: 1.0, fade: 0.45, thin: 0.4, sig: 7.5, mea: 0.26, curl: 12 },
  jet: { h: 3.8, src: 0.62, r0: 0.08, sp: 0.21, rf: 0.63, gap: 0.14, gapS: 0.1, rise: 2.2, sc: 3.2, str: 0.6, bil: 1.0, lobe: 0.7, fine: 0.8, warp: 0.9, erode: 0.55, fade: 0.5, thin: 0.6, sig: 9.0, mea: 0.025, curl: 5 },
  tower: { h: 7.8, src: 0, r0: 0.5, sp: 0.075, rf: 1.3, gap: 0, gapS: 0.45, rise: 0.45, sc: 1.3, str: 0.9, bil: 1.2, lobe: 0.8, fine: 0.7, warp: 1.3, erode: 0.7, fade: 0.45, thin: 0.9, sig: 2.8, mea: 0.18, curl: 5 },
  geyser: { h: 3.4, src: 0.3, r0: 0.3, sp: 0.15, rf: 1.3, gap: 0, gapS: 0.3, rise: 0.9, sc: 1.5, str: 1.0, bil: 1.3, lobe: 0.6, fine: 0.8, warp: 1.1, erode: 0.8, fade: 0.45, thin: 0, sig: 2.0, mea: 0.08, curl: 5, sigW: 30 },
};
export const GEYSER = { hmax: 2.6, per: 4 };   // water height at the top of a pulse, seconds between pulses
const WATER = 0.8;                             // the water and spray of the geyser stay within this radius of the column
export const CEIL = 0.85;                    // the steam never goes above this share of its height (the box is taller)
export const size = amount => (0.3 + (CEIL - 0.3) * amount) / CEIL;   // the whole plume scales with amount about the opening: same shape, only smaller

export const meta = {
  name: 'steam_plume',
  summary: 'A rising plume of white steam from an opening: wisp, nozzle jet with its clear gap, cooling-tower cloud, or pulsing geyser.',
  notes: 'wisp and tower are steam only (no cup or tower is drawn). jet brings its nozzle, geyser its rock mound. The clear gap is real: steam is invisible until it cools to droplets.',
  tags: ['science', 'weather', 'steam', 'heat'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'steam tint' },
    kind: { type: 'enum', values: ['wisp', 'jet', 'tower', 'geyser'], default: 'wisp', doc: 'wisp: hot drink; jet: nozzle; tower: cooling tower; geyser: water and steam in pulses' },
    lean: { type: 'number', min: -1, max: 1, default: 0, doc: 'wind: lean of the plume to the right (+) or left (-)' },
  },
  ownColor: () => '#f2f5f8',
  animatable: { amount: { min: 0, max: 1, default: 1, doc: '0 nothing, 1 full plume; between: smaller and thinner' } },
};

// Height of the geyser's water column (0..1 of GEYSER.hmax) at time t: shoots up quickly, hangs, falls back slowly, then the next pulse.
export function geyserTop(t) {
  const u = t / GEYSER.per - Math.floor(t / GEYSER.per);
  return 0.12 + 0.88 * ss(0, 0.16, u) * (1 - ss(0.4, 0.98, u));
}
// 0 while it rises, 1 while the water falls back as spray (smooth at the start of the next pulse).
export function geyserFall(t) {
  const u = t / GEYSER.per - Math.floor(t / GEYSER.per);
  return ss(0.4, 0.6, u) * (1 - ss(0.9, 1, u));
}

// The farthest the density can reach at any time (same numbers as the shader: radius cap 1.45 R, sway, lean, ceiling), in the prop's own units:
// level discs from the opening up, { x, y, r } = middle (z is 0) and radius.
export function discs(kind, lean) {
  const K = KINDS[kind], top = K.h * CEIL, out = [];
  for (let i = 0; i <= 60; i++) {
    const y = top * i / 60, h = y / K.h, e = 1.45 * K.rf * (K.r0 + K.sp * y), cx = lean * 0.55 * K.h * Math.pow(h, 1.6), m = K.mea * h;
    out.push({ x: cx, y: K.src + y, r: m + e });
    if (kind === 'geyser') out.push({ x: 0.3 * cx, y: K.src + y, r: m + WATER });   // the water column sits at 0.3 of the lean
  }
  return out;
}
// The sides and the top of all the discs together.
export function reach(kind, lean) {
  const all = discs(kind, lean);
  return { x0: Math.min(...all.map(d => d.x - d.r)), x1: Math.max(...all.map(d => d.x + d.r)), z: Math.max(...all.map(d => d.r)), top: all.at(-1).y };
}
// The upper bound of the density at a point p = {x, y, z}: 0 above the ceiling and beyond the radius cap (the same tests the shader makes first), else 1. amount = the shader's uAmt.
export function bound(kind, lean, amount, t, p) {
  const K = KINDS[kind], k = size(amount), y = (p.y - K.src) / k; if (y < -0.001 || y > K.h * CEIL) return 0;
  const h = Math.max(0, y / K.h), cx = lean * 0.55 * K.h * Math.pow(h, 1.6) + K.mea * h * Math.sin(K.curl * (h - 0.18 * t) + 1), cz = K.mea * h * Math.cos(K.curl * (0.86 * h - 0.14 * t));
  if (Math.hypot(p.x / k - cx, p.z / k - cz) < 1.45 * K.rf * (K.r0 + K.sp * y)) return 1;
  return kind === 'geyser' && Math.hypot(p.x - 0.3 * k * cx, p.z - 0.3 * k * cz) < WATER ? 1 : 0;
}

const VERT = `#include <common>
#include <lights_pars_begin>
varying vec3 vP, vEye, vL0, vL1, vL2;
void main() { vP = position; mat4 im = inverse(modelViewMatrix); vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vL0 = normalize(vec3(-0.5, 0.7, 0.6)); vL1 = normalize(vec3(0.8, 0.1, 0.5)); vL2 = normalize(vec3(0.4, 0.6, -0.8));
#if NUM_DIR_LIGHTS > 0
  vL0 = normalize((im * vec4(directionalLights[0].direction, 0.0)).xyz);
#endif
#if NUM_DIR_LIGHTS > 1
  vL1 = normalize((im * vec4(directionalLights[1].direction, 0.0)).xyz);
#endif
#if NUM_DIR_LIGHTS > 2
  vL2 = normalize((im * vec4(directionalLights[2].direction, 0.0)).xyz);
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = `#include <common>
#include <lights_pars_begin>
uniform float uOpacity, uT, uK, uDens, uLean, uH, uSrc, uR0, uSp, uRf, uGap, uGapS, uRise, uSc, uStr, uBil, uLobe, uFine, uWarp, uErode, uFade, uThin, uSig, uSigW, uMea, uCurl, uTop, uWTop, uFall, uGlow;
uniform vec3 uColor, uMin, uMax; varying vec3 vP, vEye, vL0, vL1, vL2;
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h33(i).x, h33(i + vec3(1,0,0)).x, f.x), mix(h33(i + vec3(0,1,0)).x, h33(i + vec3(1,1,0)).x, f.x), f.y),
    mix(mix(h33(i + vec3(0,0,1)).x, h33(i + vec3(1,0,1)).x, f.x), mix(h33(i + vec3(0,1,1)).x, h33(i + vec3(1,1,1)).x, f.x), f.y), f.z); }
vec3 n33(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);   // three noises for the price of one
  return mix(mix(mix(h33(i), h33(i + vec3(1,0,0)), f.x), mix(h33(i + vec3(0,1,0)), h33(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h33(i + vec3(0,0,1)), h33(i + vec3(1,0,1)), f.x), mix(h33(i + vec3(0,1,1)), h33(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p, int oct) { float a = 0.5, s = 0.0, w = 0.0; for (int i = 0; i < 4; i++) { if (i >= oct) break; s += a * n3(p); w += a; p = p * 2.03 + vec3(1.7, 4.1, 2.9); a *= 0.5; } return s / w; }
// x = steam, y = water drops, both per unit length of cover. Zero above uTop and beyond 1.45 x the radius: the box can never cut it.
// Steam at P (scaled by size(amount), y from the opening) beside the middle line c. The early returns only skip places where the result is zero anyway.
float steam(vec3 P, vec2 c, int oct) {
  float y = P.y, s = length(P.xz - c) / (uRf * (uR0 + uSp * y)); if (s >= 1.45) return 0.0;
  float h = y / uH, q = y / uTop, top = smoothstep(uFade, 1.0, q);
  float env = smoothstep(uGap, uGap + uGapS, y) * (1.0 - smoothstep(0.8, 1.0, q)) * (1.0 - smoothstep(1.25, 1.45, s)) * (1.0 - uThin * smoothstep(0.2, 1.0, q)); if (env <= 0.0) return 0.0;
  float nz = 0.25 + 0.75 * smoothstep(0.0, min(0.3 * uH, 1.02), y);   // calm and solid right at the opening, ragged further up
  float amp = uBil * (0.45 + 0.9 * h) * nz, base = 1.0 - s - 0.2 * h * uErode - 0.33 * top - 0.9 * smoothstep(0.65, 0.95, q), fine = uFine * nz; if (base + 0.5 * (amp + fine) <= 0.0) return 0.0;
  vec3 np = (P + vec3(0.0, -uRise * uT, 0.0)) * uSc * vec3(1.0, uStr, 1.0); np += uWarp * 0.7 * (n33(np * 0.6 + 7.0) - 0.5);
  float n = fbm(np, oct); n = mix(n, 1.0 - abs(2.0 * n - 1.0), uLobe);   // ridges make round cauliflower lobes
  float d0 = base + (n - 0.5) * amp; if (top > 0.0) d0 -= 1.32 * top * n3(np * 0.3 + 11.0);   // very large scale: the top breaks up at different heights
  if (d0 + 0.5 * fine <= 0.0) return 0.0;
  if (oct >= 2) d0 += (fbm(np * 3.3 + 5.0, 2) - 0.5) * fine * (1.0 - 0.5 * smoothstep(0.0, 0.6, d0));   // ragged, wispy edges
  return smoothstep(0.0, 0.5, d0) * env;
}
vec2 field(vec3 p, int oct) {
  vec3 P = vec3(p.x, p.y - uSrc, p.z) / uK; float y = P.y; if (y < -0.001 || y > uTop) return vec2(0.0);
  float h = max(y / uH, 0.0);
  vec2 c = vec2(uLean * 0.55 * uH * pow(h, 1.6), 0.0) + uMea * h * vec2(sin(uCurl * (h - 0.18 * uT) + 1.0), cos(uCurl * (0.86 * h - 0.14 * uT)));
  vec2 o = vec2(steam(P, c, oct) * uDens, 0.0);
  if (uWTop > 0.0) {   // geyser: bursting water that breaks into drops, and spray that falls back
    y *= uK; c *= uK;
    float bigW = n3(vec3(p.xz * 0.9, uT * 0.8)), wt = uWTop * (0.85 + 0.3 * bigW), wy = y / wt;
    if (wy < 1.0 && length(p.xz - c * 0.3) < 0.78) {
      float rw = length(p.xz - c * 0.3), core = 0.09 + 0.3 * smoothstep(0.25, 1.0, wy);
      float nr = fbm(vec3(p.x * 12.0, p.y * 3.5 - 5.0 * uT, p.z * 12.0), oct), ns = uFall > 0.0 ? fbm(vec3(p.x * 8.0, p.y * 3.0 + 4.0 * uT, p.z * 8.0), oct) : 0.0;
      float rise = smoothstep(0.52, 0.8, 0.8 * nr + 0.75 * (1.0 - rw / (core * (1.0 - 0.5 * uFall))) - 0.25 * wy) * smoothstep(1.0, 0.65, wy);
      float rs = 0.18 + 0.5 * wy, spray = smoothstep(0.6, 0.85, 0.8 * ns + 0.55 * (1.0 - rw / rs)) * smoothstep(1.0, 0.45, wy + (bigW - 0.5) * 0.5);
      o.y = max(rise * (1.0 - 0.5 * uFall), spray * uFall * 0.8) * smoothstep(-0.001, 0.03, y) * (1.0 - smoothstep(0.62, 0.78, rw));
    }
  }
  vec3 e = min(p - uMin, uMax - p); float edge = smoothstep(0.0, 0.06, min(e.x, e.z)) * smoothstep(0.0, 0.05, e.y);
  return o * edge;
}
void main() {
  vec3 rd = normalize(vP - vEye), inv = 1.0 / rd, ta = (uMin - vEye) * inv, tb = (uMax - vEye) * inv, tmn = min(ta, tb), tmx = max(ta, tb);
  // Draw the near faces of the box; when the eye is inside it, the far faces instead (so that a close-up still works and the floor never fights the bottom face).
  bool inside = all(greaterThan(vEye, uMin)) && all(lessThan(vEye, uMax)); if (gl_FrontFacing == inside) discard;
  float t0 = max(max(tmn.x, max(tmn.y, tmn.z)), 0.0), t1 = min(tmx.x, min(tmx.y, tmx.z)); if (t1 <= t0) discard;
  vec3 kc = vec3(2.4, 2.3, 2.2), fc = vec3(0.8, 0.85, 0.9), rc = vec3(2.0), ac = vec3(0.8);
#if NUM_DIR_LIGHTS > 0
  kc = directionalLights[0].color;
#endif
#if NUM_DIR_LIGHTS > 1
  fc = directionalLights[1].color;
#endif
#if NUM_DIR_LIGHTS > 2
  rc = directionalLights[2].color;
#endif
#if NUM_HEMI_LIGHTS > 0
  ac = 0.5 * (hemisphereLights[0].skyColor + hemisphereLights[0].groundColor);
#endif
  float dt = (t1 - t0) / 32.0, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), ls = 0.12 * uH * uK;
  float c0 = dot(rd, vL0), c2 = dot(rd, vL2);
  vec3 sum = vec3(0.0); float T = 1.0;
  for (int i = 0; i < 32; i++) {
    vec3 p = vEye + rd * (t0 + (float(i) + jit) * dt); vec2 f = field(p, 3); float sa = uSig * f.x, sw = uSigW * f.y, sg = sa + sw; if (sg < 1e-3) continue;
    vec2 g1 = field(p + vL0 * ls, 2); float tk = exp(-(uSig * g1.x + uSigW * g1.y) * ls * 1.4 - (uSig * field(p + vL0 * ls * 2.6, 1).x) * ls * 2.0);
    float lit = clamp(0.55 + 1.8 * (f.x - g1.x), 0.0, 1.0);   // the side that faces the light is brighter than the side that turns away
    float up = clamp(0.5 + 0.5 * (p.y - uSrc) / (uH * uK), 0.0, 1.0);
    vec3 L = ac * vec3(0.8, 0.9, 1.1) * mix(vec3(0.8, 0.9, 1.0), vec3(1.0), up) * 0.55 + kc * tk * (0.3 + 0.95 * lit) * (0.7 + 0.9 * pow(max(0.0, c0), 4.0)) + fc * mix(0.4, 1.0, tk) * 0.4 + rc * mix(0.5, 1.0, tk) * (0.1 + 0.7 * pow(max(0.0, c2), 4.0));
    L *= uColor / 3.14159 * (1.0 + 0.35 * uGlow); L = mix(L, vec3(max(L.r, max(L.g, L.b))) * vec3(0.93, 0.97, 1.0) + L * 0.2, step(0.5, sw / sg));
    float a = 1.0 - exp(-sg * dt); sum += T * a * L; T *= 1.0 - a; if (T < 0.02) break;
  }
  float alpha = 1.0 - T; if (alpha < 0.002) discard;
  vec3 col = 1.0 - exp(-1.7 * sum / max(alpha, 0.02)); col = linearToOutputTexel(vec4(col, 1.0)).rgb;
  gl_FragColor = vec4(col * alpha, alpha) * uOpacity;
}`;

const U = ['uT', 'uK', 'uDens', 'uLean', 'uTop', 'uWTop', 'uFall', 'uGlow'];
const ROCK = 'void coat(vec3 p, vec2 f) { float n = n3(p * 7.0) * 0.6 + n3(p * 19.0) * 0.4; gT = vec3(0.78 + 0.3 * n); gBump = 0.012 * n3(p * 11.0) * (1.0 - smoothstep(0.3, 1.0, fwidth(p.x) * 300.0)); gShine = 0.05; lay(vec3(0.5, 0.36, 0.2), 0.35 * smoothstep(0.55, 0.9, n3(p * 3.0))); }';
const STEEL = 'void coat(vec3 p, vec2 f) { gT = vec3(0.9 + 0.12 * n3(p * 17.0)); gShine = 0.6; }';
const FIXED = { uH: 'h', uSrc: 'src', uR0: 'r0', uSp: 'sp', uGap: 'gap', uGapS: 'gapS', uRise: 'rise', uSc: 'sc', uStr: 'str', uBil: 'bil', uLobe: 'lobe', uFine: 'fine', uWarp: 'warp', uErode: 'erode', uSig: 'sig', uMea: 'mea', uRf: 'rf', uFade: 'fade', uThin: 'thin', uCurl: 'curl' };

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind } = params, K = KINDS[kind], lean = params.lean ?? 0, object = new THREE.Group(), rc = reach(kind, lean);
  // The box starts a little above the floor: seen from inside, a bottom face lying on it would flicker.
  const lo = new THREE.Vector3(rc.x0 - 0.1, 0.008, -rc.z - 0.1), hi = new THREE.Vector3(rc.x1 + 0.1, K.src + K.h, rc.z + 0.1);
  const mat = keep(new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uOpacity: { value: 1 }, uColor: { value: new THREE.Color(1, 1, 1) }, uMin: { value: lo }, uMax: { value: hi }, uSigW: { value: K.sigW ?? 0 }, ...Object.fromEntries(U.map(k => [k, { value: 0 }])), ...Object.fromEntries(Object.entries(FIXED).map(([k, n]) => [k, { value: K[n] }])) },
    vertexShader: VERT, fragmentShader: FRAG, lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  }));
  const u = mat.uniforms; u.uLean.value = lean; u.uColor.value.set(ctx.color(params.color ?? '#f2f5f8'));
  const hullG = new THREE.BoxGeometry(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z); hullG.translate((hi.x + lo.x) / 2, (hi.y + lo.y) / 2, (hi.z + lo.z) / 2);
  const add = (g, m, name) => { const o = new THREE.Mesh(keep(g), m); o.name = name; object.add(o); return o; };
  const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  // The opening: a short steel pipe with a reducing nozzle (jet) or a mound of mineral crust (geyser).
  if (kind === 'jet') add(plain(lathe([[0, 0], [0.26, 0], [0.26, 0.05], [0.14, 0.07], [0.105, 0.1], [0.105, 0.17], [0.15, 0.18], [0.15, 0.23], [0.105, 0.24], [0.105, 0.4], [0.095, 0.42], [0.078, 0.5], [0.068, 0.58], [0.064, 0.61], [0.06, 0.62], [0.05, 0.62], [0.05, 0.5], [0, 0.5]])), keep(dress(ctx.mat.solid(0x9aa4ad, { rough: 0.35, metal: 0.8, rim: 0.08, main: false }), 'steam-steel', STEEL, {})), 'nozzle');
  if (kind === 'geyser') add(plain(lathe([[0, 0], [0.8, 0], [0.74, 0.05], [0.55, 0.13], [0.4, 0.23], [0.3, 0.31], [0.23, 0.34], [0.18, 0.31], [0.15, 0.2], [0, 0.18]])), keep(dress(ctx.mat.solid(0xcfc6b2, { rough: 0.95, rim: 0.03, main: false }), 'steam-rock', ROCK, {})), 'mound');
  const hull = add(hullG, mat, 'steam'); hull.frustumCulled = false; hull.userData.discs = discs(kind, lean);   // no renderOrder: engine/plumes.js draws props behind it first and props in front after it
  let glowV = 0;
  const pose = (t, amount) => {
    const a = clamp(amount), g = kind === 'geyser', b = g ? a * (0.5 + 0.5 * ss(0.12, 1, geyserTop(t))) : a;
    u.uT.value = t; u.uK.value = size(b); u.uDens.value = b * (2 - b); u.uGlow.value = glowV; u.uTop.value = K.h * CEIL;
    u.uWTop.value = g ? GEYSER.hmax * geyserTop(t) * (0.15 + 0.85 * a) : 0; u.uFall.value = g ? geyserFall(t) : 0;
    hull.visible = a > 0.002;
  };
  pose(0, 1);
  const bounds = tightBounds(object, () => pose(0, 1), [0], 0.002); bounds.min.y = 0;
  return {
    object, bounds, plume: hull,
    setColor(h) { u.uColor.value.setHex(h); },
    setGlow(g) { glowV = g; u.uGlow.value = g; },
    update(t, state) { pose(t, state?.params?.amount ?? 1); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
