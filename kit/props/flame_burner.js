// Prop: flame_burner. A laboratory flame: Bunsen burner with a turning air collar, spirit lamp or candle, alone or under a tripod with gauze.
// Exports: meta, build(params, ctx), flameState(kind, air, flame, t, room) -> the numbers that shape the flame, SIZE (mm).
// Sources. Burner 160 mm tall, tube 13 mm, base 80 mm, nickel-plated sleeve over the air ports, brass flame stabiliser, inlet for 6 to 8 mm tubing: Fisher Scientific, Eisco Bunsen burner with flame stabilizer (S13932).
// Tripod 210 mm, ring 135 / 150 mm: Fisher Scientific 12956916. Gauze 150 x 150 mm with 90 mm ceramic centre: ISOLAB (labfriend.com.au). Lamp 75 x 103 mm: DWK DURAN spirit lamp 234002406.
// Air hole closed: yellow, sooty, less hot; open: blue, roaring, hotter. The yellow is soot so hot that it glows: Wikipedia "Bunsen burner", "Flame" (900 to 1600 C depending on the air valve).
// Open flame: inner cone blue, outer cone lilac, hottest just above the inner cone, which is unburnt gas: CLEAPSS SSS092 (read through a search summary, the site was down).
// Spirit flame about 5 cm, less hot than the gas flame: Wikipedia "Alcohol burner". Candle: blue at the foot, dark round the wick, yellow-white above: Wikipedia "Candle".
// Flames pulse by themselves, about 1.5 / sqrt(width in m) times a second (Cetegen and Ahmed 1993, cited in arXiv 1803.10400), 13 a second for this tube: too fast for 30 pictures a second, so it is slowed down here.
// By eye: flame heights of burner and candle, half-open air flame, all flame shapes and colours on screen, size of the air holes, hose, candle, saucer, how the flame spreads under the gauze.
// The flame is one see-through body: the shader walks along the line of sight and adds up the light, so there are no layers to sort and no edges. Frequencies are fixed; air and size only change amounts, so nothing jumps.

import * as THREE from 'three';
import { dress, plain } from './lib/dress.js';
import { coated, tightBounds } from './lib/arthropod.js';
import { sweep } from './lib/sweep.js';
import { vessel, arc } from './lib/labGlass.js';

const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const KINDS = {
  bunsen: { color: '#39434d', mouth: 160, out: 35, top: 130 },
  spirit_lamp: { color: '#b9c8ff', mouth: 112, out: 19, top: 62 },
  candle: { color: '#f3ead2', mouth: 83, out: 13, top: 50 },
};
export const SIZE = { gauze: 211.4, gauzes: { bunsen: 211.4, spirit_lamp: 149, candle: 111 }, kinds: KINDS };   // gauze height per kind: the small flames just reach it (by eye)

export const meta = {
  name: 'flame_burner',
  summary: 'A lit Bunsen burner, spirit lamp or candle.',
  notes: 'On the tripod: beaker y = 1 (bunsen), 0.9 (lamp), 0.67 (candle) x burner size; beaker size 0.45 (bunsen), 0.57 (lamp, candle) x.',
  tags: ['science', 'chemistry', 'fire', 'heat'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'burner base / spirit / wax' },
    kind: { type: 'enum', values: ['bunsen', 'spirit_lamp', 'candle'], default: 'bunsen', doc: 'which burner; each has its own base colour and flame size' },
    stand: { type: 'enum', values: ['none', 'tripod'], default: 'none', doc: 'tripod with gauze' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: {
    air: { min: 0, max: 1, default: 1, doc: 'bunsen only: 0 sooty yellow, 1 hot blue' },
    flame: { min: 0, max: 1, default: 1, doc: '0 = out' },
  },
};

// All sizes in mm, measured from the mouth. room = height of the gauze above it.
export function flameState(kind, air, flame, t, room = 1e4) {
  const a = clamp(air), f = clamp(flame), big = 0.2 + 0.8 * f, wide = 0.55 + 0.45 * f, open = ss(0.12, 0.62, a), b = kind === 'bunsen', lamp = kind === 'spirit_lamp';
  const s = b ? { H: mix(108, 88, ss(0, 1, a)), R: mix(13.5, 10.5, open), r0: 5.2, soot: 1 - ss(0.12, 0.66, a), low: mix(0.02, 0.62, ss(0, 0.6, a)), blue: mix(0.3, 1, ss(0.1, 0.9, a)), cone: ss(0.35, 0.9, a), coneH: mix(54, 31, ss(0.3, 1, a)), sway: mix(8, 1, open), pulse: mix(0.3, 0.09, open), lick: mix(0.75, 0.16, open), dark: 0 }
    : lamp ? { H: 50, R: 9, r0: 4.4, soot: 0.5, low: 0.36, blue: 0.75, cone: 0, coneH: 20, sway: 2.6, pulse: 0.13, lick: 0.3, dark: 0.5 }
      : { H: 40, R: 6.2, r0: 2.6, soot: 1.15, low: 0.06, blue: 0.4, cone: 0, coneH: 20, sway: 1.1, pulse: 0.05, lick: 0.08, dark: 0.85 };
  const breath = 0.5 * Math.sin(5.3 * t) + 0.3 * Math.sin(8.9 * t + 1.3) + 0.2 * Math.sin(2.1 * t + 4);
  const lively = b ? mix(0.1, 0.02, open) : lamp ? 0.06 : 0.03;
  return { ...s, H: s.H * big * (1 + lively * breath), R: s.R * wide, r0: s.r0 * Math.min(1, 0.5 + f), coneH: s.coneH * big * (1 + 0.02 * Math.sin(17 * t)), sway: s.sway * big, power: ss(0, 0.12, f) * (1 + 0.05 * breath), room };
}

const FLAME = `uniform float uOpacity, uT, uH, uR, uR0, uSoot, uLow, uBlue, uCone, uConeH, uSway, uPulse, uLick, uDark, uPower, uRoom, uOut, uTop; varying vec3 vP, vEye;
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h33(i).x, h33(i + vec3(1,0,0)).x, f.x), mix(h33(i + vec3(0,1,0)).x, h33(i + vec3(1,1,0)).x, f.x), f.y),
    mix(mix(h33(i + vec3(0,0,1)).x, h33(i + vec3(1,0,1)).x, f.x), mix(h33(i + vec3(0,1,1)).x, h33(i + vec3(1,1,1)).x, f.x), f.y), f.z); }
// Light (rgb) and cover (a) per mm at a place.
vec4 burn(vec3 p) {
  float y = p.y, spread = 0.36 * max(0.0, uH - uRoom), q = smoothstep(uRoom * 0.35, uRoom, y), e = clamp(y / uH, 0.0, 1.2);
  vec2 c = uSway * pow(e, 1.4) * (1.0 - q) * vec2(sin(2.3 * uT - y * 0.045) + 0.6 * sin(3.7 * uT - y * 0.083 + 2.0), 0.8 * sin(1.9 * uT - y * 0.051 + 4.0) + 0.6 * sin(4.3 * uT - y * 0.079));
  float r = length(p.xz - c), h = e + 0.5 * spread * q * clamp(r / 40.0, 0.0, 1.0) / uH * 2.0;
  float w = mix(uR0, uR, smoothstep(0.0, 0.3, e)) * pow(max(0.0, 1.0 - e), 0.62) * (1.0 + 0.25 * e);
  w *= 1.0 + uPulse * smoothstep(0.05, 0.5, e) * (0.6 * sin(y * 0.13 - uT * 10.3) + 0.4 * sin(y * 0.21 - uT * 14.9 + 1.0));
  w *= 1.0 + uLick * smoothstep(0.1, 0.8, e) * (n3(vec3((p.xz - c) * 0.1, y * 0.055 - uT * 4.6)) * 1.6 - 0.8);
  w += spread * q * q; float s = r / max(w, 0.05), body = smoothstep(1.0, 0.2, s) * smoothstep(-0.5, 2.5, y) * smoothstep(1.0, 0.8, e);
  float per = 1.0 / max(uR, 1.0);
  // soot: deep orange outside and at the tip, yellow-white inside
  float low = smoothstep(uLow, uLow + 0.22, h) * (1.0 - uDark * exp(-r * r / (0.18 * uR * uR)) * (1.0 - smoothstep(0.2, 0.42, e)));
  float hot = clamp(1.25 * (1.0 - s) + 0.35 * (1.0 - e) - 0.15, 0.0, 1.0); vec3 glow = mix(vec3(1.0, 0.20, 0.01), vec3(1.0, 0.60, 0.13), hot);
  float soot = uSoot * body * low; vec4 o = vec4(glow * soot * 3.6, soot * 2.6) * per;
  // burning gas: a lilac-blue mantle, thickest near its skin; in a sooty flame only at the foot
  float skin = exp(-pow((s - 0.62) / 0.26, 2.0)), gas = uBlue * (0.35 * body + 0.65 * skin * smoothstep(1.0, 0.82, s)) * smoothstep(-0.5, 2.0, y) * smoothstep(1.0, 0.55, h) * mix(1.0, 1.0 - smoothstep(0.12, 0.42, e), min(1.0, uSoot * 1.4));
  o += vec4(mix(vec3(0.10, 0.22, 1.0), vec3(0.26, 0.17, 0.95), smoothstep(0.1, 0.8, h)) * gas * 0.85, gas * 1.1) * per;
  // the inner cone: unburnt gas inside, so only its thin skin shines
  float d = r - uR0 * (1.0 - y / uConeH), k = uCone * (exp(-d * d / 1.1) + 0.16 * exp(-d * d / 9.0)) * smoothstep(-0.5, 1.5, y) * smoothstep(uConeH * 1.12, uConeH * 0.9, y);
  o += vec4(vec3(0.16, 0.62, 1.0) * k * 0.5, k * 0.3);
  return o * smoothstep(uOut, uOut * 0.8, length(p.xz)) * smoothstep(uTop, uTop * 0.93, y) * smoothstep(uRoom, uRoom - 2.0, y);
}
void main() {
  vec3 d = normalize(vP - vEye); float a = dot(d.xz, d.xz), b = dot(vEye.xz, d.xz), c = dot(vEye.xz, vEye.xz) - uOut * uOut, D = b * b - a * c, hi = min(uTop, uRoom), t0 = 0.0, t1 = 1e6;
  if (a > 1e-6) { if (D < 0.0) discard; t0 = (-b - sqrt(D)) / a; t1 = (-b + sqrt(D)) / a; }
  if (abs(d.y) > 1e-5) { float p = (-0.5 - vEye.y) / d.y, q = (hi - vEye.y) / d.y; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); }
  t0 = max(t0, 0.0); if (t1 <= t0) discard;
  // steps close together where the line of sight passes the middle, wider outside
  float m = clamp(a > 1e-6 ? -b / a : t0, t0, t1), l = m - t0, g = t1 - m; vec3 sum = vec3(0.0); float T = 1.0;
  for (int i = 0; i < 44; i++) { float u = (float(i) + 0.5) / 22.0 - 1.0, v = abs(u), w = u < 0.0 ? l : g, s = m + sign(u) * w * v * (0.35 + 0.65 * v), dt = w * (0.35 + 1.3 * v) / 22.0;
    vec4 e = burn(vEye + d * s); sum += T * e.rgb * dt; T *= exp(-e.a * dt); }
  vec3 col = 1.0 - exp(-1.5 * uPower * sum); float k = (1.0 - T) * min(1.0, uPower);
  gl_FragColor = linearToOutputTexel(vec4(col, 1.0)); gl_FragColor = vec4(gl_FragColor.rgb, k) * uOpacity;
}`;

const NAMES = { uH: 'H', uR: 'R', uR0: 'r0', uSoot: 'soot', uLow: 'low', uBlue: 'blue', uCone: 'cone', uConeH: 'coneH', uSway: 'sway', uPulse: 'pulse', uLick: 'lick', uDark: 'dark', uPower: 'power', uRoom: 'room' };
function flameMat(out, top) {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uT: { value: 0 }, uOut: { value: out }, uTop: { value: top }, ...Object.fromEntries(Object.keys(NAMES).map(k => [k, { value: 0 }])) },
    vertexShader: 'varying vec3 vP, vEye; void main() { vP = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FLAME, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  });
}

// Paints. p = the place on the part in mm. uLit = strength of the flame, uTone = its colour.
const CAST = 'void coat(vec3 p, vec2 flag) { gBump = 0.10 * n3(p * 1.5) * (1.0 - smoothstep(0.3, 1.0, fwidth(p.x) + fwidth(p.y) + fwidth(p.z))); gT = vec3(0.9 + 0.2 * n3(p * 0.35)); gShine = 0.28; }';
const METAL = 'void coat(vec3 p, vec2 flag) { gT = vec3(0.94 + 0.12 * n3(vec3(p.x, p.y * 6.0, p.z) * 0.5)); gShine = uShine; }';
// Round the tube: angle from the nearer of the two air holes (at front and back), and the size of a pixel in mm.
const ROUND = 'float turn(vec3 p) { float a = atan(p.x, p.z); return a - 3.14159265 * floor(a / 3.14159265 + 0.5); } float pix(vec3 p) { return length(fwidth(p)); }\n';
const TUBE = ROUND + `void coat(vec3 p, vec2 flag) { gShine = 0.85; gT = vec3(0.95); float d = length(vec2(turn(p) * 8.2, p.y - 38.0)), w = 0.05 + pix(p); float hole = 1.0 - smoothstep(4.0 - w, 4.0 + w, d); lay(vec3(0.012), hole); gShine *= 1.0 - hole; }`;
const COLLAR = ROUND + `void coat(vec3 p, vec2 flag) { float d = length(vec2(turn(p) * 9.7, p.y - 38.0)); if (d < 4.2) discard; gShine = 0.95;
  float fine = 1.0 - smoothstep(0.35, 1.2, pix(p)), grip = smoothstep(47.0, 47.4, p.y) * (1.0 - smoothstep(51.6, 52.0, p.y)); gBump = 0.22 * grip * fine * sin(40.0 * turn(p)); gT = vec3(1.0 - 0.2 * grip * (1.0 - fine)); }`;
const CROWN = ROUND + `void coat(vec3 p, vec2 flag) { gShine = 0.85; float w = pix(p); float slot = smoothstep(0.75, 0.75 - w - 0.15, abs(fract(turn(p) * 1.9098593) - 0.5) * 4.66) * smoothstep(151.5, 152.0, p.y) * (1.0 - smoothstep(157.2, 157.7, p.y)); lay(vec3(0.02, 0.017, 0.01), 0.92 * slot * flag.x); gShine *= 1.0 - slot * flag.x; gT = vec3(0.94 + 0.12 * n3(p * 0.7)); }`;
const RUBBER = 'void coat(vec3 p, vec2 flag) { gT = vec3(0.93 + 0.14 * n3(p * 0.3)); gShine = 0.10; }';
const GAUZE = `void coat(vec3 p, vec2 flag) { vec2 q = p.xz / 2.0, w = fwidth(q) + 0.001, c = abs(fract(q) - 0.5); vec2 on = smoothstep(vec2(0.27) - w, vec2(0.27) + w * 0.5, c); float far = smoothstep(0.25, 0.7, max(w.x, w.y));
  float wire = mix(max(on.x, on.y), 0.66, far); gA = max(wire, smoothstep(73.6, 74.2, max(abs(p.x), abs(p.z)))); if (gA < 0.04) discard; gT = vec3(mix(0.75 + 0.35 * on.x * (1.0 - on.y), 0.9, far)); gShine = 0.5;
  float r = length(p.xz); gT *= 1.0 - 0.35 * exp(-r * r / 3000.0); }`;
const CERAMIC = `void coat(vec3 p, vec2 flag) { float r = length(p.xz); vec2 q = p.xz / 2.0, w = fwidth(q); gBump = 0.12 * (1.0 - smoothstep(0.2, 0.6, max(w.x, w.y))) * (cos(6.2832 * q.x) + cos(6.2832 * q.y)) + 0.1 * n3(p * 0.6);
  gT = vec3(0.9 + 0.16 * n3(p * 0.12) + 0.06 * n3(p * 1.4)); lay(vec3(0.16, 0.13, 0.11), 0.4 * flag.x * exp(-r * r / 500.0)); gGlow = uTone * uLit * 0.5 * flag.x * exp(-r * r / 420.0); }`;
const WAX = `void coat(vec3 p, vec2 flag) { gT = vec3(0.96 + 0.07 * n3(p * 0.12)); float r = length(p.xz), top = smoothstep(34.0, 78.0, p.y); gWet = 0.5 + 0.5 * flag.x; gShine = 0.05 + 0.12 * flag.x;
  gWarm = uTone * uLit * (0.42 * top * top * top + 0.55 * flag.x * exp(-r * r / 60.0)); }`;
const WICK = `void coat(vec3 p, vec2 flag) { float braid = sin(p.y * 3.2 + atan(p.x, p.z) * 2.0); gT = vec3(1.0); gBump = 0.05 * braid; lay(vec3(0.02, 0.016, 0.014), smoothstep(uChar, uChar + 2.5, p.y)); gGlow = vec3(1.0, 0.16, 0.02) * uLit * 0.9 * smoothstep(uTip - 1.6, uTip, p.y); }`;

const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind } = params, K = KINDS[kind], tripod = params.stand === 'tripod', own = ctx.color(params.color ?? K.color);
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body); body.scale.setScalar(0.01);
  const uLit = { value: 1 }, uTone = { value: new THREE.Color(1, 0.6, 0.2) };
  const lit = (c, rough, key, paint, u = {}, o = {}) => keep(dress(ctx.mat.solid(c, { rough, rim: 0.08, main: false, ...o }), 'burner-' + key, paint, u));
  const add = (g, m, name, parent = body) => { const o = new THREE.Mesh(keep(g), m); o.name = name; parent.add(o); return o; };
  const nickel = lit(0xc9ced2, 0.28, 'metal', METAL, { uShine: { value: 0.95 } }, { metal: 0.8 }), brass = lit(0xc9953a, 0.32, 'metal', METAL, { uShine: { value: 1 } }, { metal: 0.75 });
  let collar = null, lamp = null, spirit = own, glowV = 0;

  if (kind === 'bunsen') {
    add(plain(lathe([[0, 0], [38.6, 0], [40, 1.4], [40, 4], [39, 5.4], [36, 6.6], [26, 8.6], [17, 11.4], [13.4, 14.5], [12.4, 18], [12.4, 22], [11.6, 23.6], [8.2, 24]], 56)), lit(own, 0.5, 'cast', CAST, {}, { main: true }), 'base');
    add(plain(lathe([[10.6, 23.4], [10.6, 26], [10, 26.6], [8.2, 26.6]], 40)), brass, 'nut');
    add(plain(lathe([[8.2, 26], [8.2, 32], [8.2, 44], [8.2, 53]], 48)), lit(0xb9bec2, 0.35, 'tube', TUBE, {}, { metal: 0.8 }), 'tube');
    add(plain(lathe([[8.2, 53], [7.6, 54.4], [6.5, 55], [6.5, 100], [6.5, 149]], 40)), nickel, 'barrel');
    collar = new THREE.Group(); body.add(collar); const sleeve = lit(0xcfd4d8, 0.28, 'collar', COLLAR, {}, { metal: 0.8 }); sleeve.side = THREE.DoubleSide;
    add(plain(lathe([[8.5, 27.4], [9.5, 27.6], [9.7, 28.2], [9.7, 46.6], [10.2, 47], [10.2, 51.8], [9.7, 52.2], [8.5, 52.4]], 72)), sleeve, 'collar', collar);
    // the rim of each air hole, bent round the sleeve
    for (const turn of [0, Math.PI]) { const g = new THREE.TorusGeometry(4.2, 0.5, 8, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / 9.7, r = 9.45 + p.getZ(i); p.setXYZ(i, Math.sin(a) * r, p.getY(i) + 38, Math.cos(a) * r); } g.computeVertexNormals(); g.rotateY(turn); add(plain(g), nickel, 'hole rim', collar); }
    const crown = plain(lathe([[6.5, 147], [8.4, 148.4], [8.9, 150], [8.9, 158.8], [8.3, 160], [5.6, 160], [5.2, 159.2], [5.2, 146]], 48)); for (let i = 0; i < crown.attributes.aS.count; i++) if (i % 8 === 2 || i % 8 === 3) crown.attributes.aS.setY(i, 1);
    add(crown, lit(0xc9953a, 0.35, 'crown', CROWN, {}, { metal: 0.75 }), 'stabiliser');
    add(plain(lathe([[0, 146.2], [5.3, 146.2]], 20)), lit(0x0c0b0a, 1, 'metal', METAL, { uShine: { value: 0 } }), 'bore');
    // gas inlet with barbs and the hose, off to the right and back
    const side = new THREE.Group(); side.rotation.y = 32 * Math.PI / 180; body.add(side);
    const arm = plain(lathe([[4, 0], [4, 12], [4.4, 12], [3.4, 16], [4.4, 16], [3.4, 20], [4.4, 20], [3.4, 24], [4.4, 24], [3, 30]], 20)); arm.rotateZ(-Math.PI / 2); arm.translate(11, 17.5, 0); add(arm, brass, 'inlet', side);
    const C = new THREE.CatmullRomCurve3([[25, 17.5, 0], [34, 17.4, 0], [46, 14.6, -2], [57, 8.4, -9], [63, 5.6, -22], [60, 5.5, -40], [52, 5.5, -56], [48, 5.5, -72]].map(p => new THREE.Vector3(...p))), L = 110;
    const R = u => u * L < 1 ? 3.4 + 1.9 * Math.sqrt(Math.max(0, u * L)) : u > 0.995 ? 4.9 : 5.3, hose = sweep(THREE, 44, 16, R), v = new THREE.Vector3(); hose.set(u => C.getPointAt(u, v).toArray()); add(plain(hose.geo), lit(0xc9592b, 0.6, 'rubber', RUBBER), 'hose', side);
    const end = new THREE.RingGeometry(3, 4.95, 20, 1), cap = new THREE.CircleGeometry(3.05, 20), dir = C.getTangentAt(1), at = C.getPointAt(1), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    for (const [g, c, n] of [[end, 0xc9592b, 'hose end'], [cap, 0x120a07, 'hose hole']]) { g.applyQuaternion(turn); g.translate(at.x, at.y, at.z); add(plain(g), lit(c, 0.8, 'rubber', RUBBER), n, side); }
  } else if (kind === 'spirit_lamp') {
    // Shoulder: a wide arc that runs over into the hollow arc of the neck, both LEAN degrees long, from radius 37.5 at height 30 to 13.5 at 73; wall = how far inside that line.
    const LEAN = 58.34, shoulder = (wall, n, m) => [...arc(-1, 30, 38.5 - wall, 0, LEAN, n), ...arc(25.5, 73, 12 + wall, 180 + LEAN, 180, m).slice(1)];
    lamp = vessel(keep, ctx, { bend: 14, rows: 8,
      outer: [[0, 1], [27, 1], ...arc(29, 8, 7, -90, -10, 4), [37.3, 20], ...shoulder(0, 8, 5), [13.5, 79], ...arc(13.2, 80.6, 1.4, -45, 90, 2)],
      inner: [[11.6, 81.5], ...shoulder(2.1, 5, 4).reverse(), [35.2, 20], ...arc(28, 10.5, 7, -5, -90, 4), [0, 3.5]] }, { seg: 46 }); body.add(lamp.group); lamp.group.position.y = -0.2;   // 0.8 mm off the floor, as if hollow below: flat on the floor the two surfaces would flicker
    add(plain(lathe([[0, 82.6], [12, 82.6], [14.6, 82.2], [15, 83], [15, 86.4], [14.2, 87.4], [6.4, 88.6], [5.2, 90], [5.2, 103], [4.6, 103.6], [4.1, 103.2], [4.1, 101]], 44)), nickel, 'wick holder');
  } else {
    const pts = [[0, 1.6], [34, 1.6], [40, 4.2], [43.4, 8.6], [44.6, 9.4], [45.2, 8.8], [44, 6], [40, 1.6], [37, 0], [0, 0]]; add(plain(lathe(pts.slice().reverse(), 56)), brass, 'saucer');
    const out = [[0, 1.7], [17.4, 1.7], [17.6, 12], [17.4, 30], [17.2, 50], [17, 66], [16.6, 73], [15.6, 75.6], [14.2, 75.2], [12.6, 73.4], [10, 72.4], [5, 72], [0, 72]], g = lathe(out, 72), p = g.attributes.position;
    // runs of wax: each a rounded ridge that ends in a drop
    const runs = [[0.5, 31, 0.17, 2.4], [1.02, 49, 0.12, 1.7], [2.9, 22, 0.16, 2.3], [4.4, 43, 0.14, 2], [5.4, 56, 0.1, 1.5]];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 14.5 || y < 2) continue; let k = 0.35 * Math.sin(3 * Math.atan2(x, z) + y * 0.03); for (const [a, foot, w, h] of runs) { let d = Math.atan2(x, z) - a; d -= TAU * Math.round(d / TAU); k += h * Math.exp(-((d / w) ** 2)) * ss(foot - 5, foot + 3, y) * (1 + 0.5 * Math.exp(-(((y - foot - 4) / 7) ** 2))); } p.setXYZ(i, x * (1 + k / r), y, z * (1 + k / r)); }
    g.computeVertexNormals(); const rows = out.length, N = g.attributes.normal; for (let j = 0; j < rows; j++) { const a = j, b = 72 * rows + j, n = [0, 1, 2].map(i => N.getComponent(a, i) + N.getComponent(b, i)), l = Math.hypot(...n) || 1; for (const i of [a, b]) N.setXYZ(i, ...n.map(x => x / l)); }
    coated(g, i => [p.getX(i), p.getY(i), p.getZ(i)]); const s = g.attributes.aS; for (let i = 0; i < p.count; i++) if (i % rows > 8) s.setY(i, 1);   // the melted pool
    add(g, lit(own, 0.5, 'wax', WAX, { uLit, uTone }, { main: true }), 'wax');
  }
  if (kind !== 'bunsen') {
    const c = kind === 'candle', tip = c ? 81.5 : 110, thick = c ? 1.1 : 3.8, w = sweep(THREE, 16, 14, u => thick * (u > 0.94 ? Math.sqrt(Math.max(0, 1 - ((u - 0.94) / 0.06) ** 2)) : 1), true);
    w.set(u => c ? [2.2 * u * u * u, mix(71.5, tip, u), 0] : [0, mix(99, tip, u), 0]); add(plain(w.geo), lit(0xe9e2d2, 0.95, 'wick', WICK, { uLit, uChar: { value: c ? 74 : 105 }, uTip: { value: tip } }), 'wick');
  }
  if (tripod) {
    const G = SIZE.gauzes[kind], steel = nickel, ring = new THREE.TorusGeometry(71.2, 3.4, 10, 56); ring.rotateX(Math.PI / 2); ring.translate(0, G - 4, 0); add(plain(ring), steel, 'tripod ring');
    for (const deg of [30, 150, 270]) {
      const a = deg * Math.PI / 180, at = (r, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), from = at(87, 4), to = at(71.2, G - 4.4), len = from.distanceTo(to), g = new THREE.CylinderGeometry(3.2, 3.2, len, 12, 1, true);
      g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())); g.translate(from.x, from.y, from.z); add(plain(g), steel, 'tripod leg');
      const f = lathe([[0, 0], [4.6, 0], [5.4, 1], [5, 12], [4.2, 13], [3, 13]], 16), q = at(86.4, 0); f.translate(q.x, 0, q.z); add(plain(f), lit(0x24272b, 0.7, 'rubber', RUBBER), 'tripod foot');
    }
    const bend = (x, z) => 0.5 * Math.sin(x * 0.05 + 1) * Math.sin(z * 0.06) * ss(45, 75, Math.hypot(x, z)), mesh = new THREE.PlaneGeometry(150, 150, 18, 18); mesh.rotateX(-Math.PI / 2); const p = mesh.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, G + bend(p.getX(i), p.getZ(i)));
    mesh.computeVertexNormals(); const net = lit(0x9da2a5, 0.45, 'gauze', GAUZE, {}, { metal: 0.5 }); net.side = THREE.DoubleSide; net.transparent = true; add(plain(mesh), net, 'gauze');
    const d = lathe([[0, -0.7], [43, -0.7], [45, -0.2], [45, 0.3], [43, 0.8], [0, 0.8]], 48); d.translate(0, G, 0); plain(d); const s = d.attributes.aS; for (let i = 0; i < s.count; i++) if (i % 6 < 2) s.setY(i, 1); add(d, lit(0xe6e0d4, 0.95, 'ceramic', CERAMIC, { uLit, uTone }), 'ceramic');
  }

  // The flame: a cylinder of air it burns in, and its glow.
  const low = kind === 'candle' ? 76 : kind === 'spirit_lamp' ? 104 : 160, room = tripod ? SIZE.gauzes[kind] - 0.9 - low : 1e4, tall = Math.min(K.top, room), out = tripod && room < K.top ? 52 : K.out;
  const mat = keep(flameMat(out * 0.985, tall)), hull = new THREE.CylinderGeometry(out, out, tall + 0.5, 32); hull.translate(0, (tall - 0.5) / 2, 0); const fire = add(hull, mat, 'flame'); fire.position.y = low;
  const roomAt = room, halo = ctx.mat.glowSprite(0xffa040, 1, 0); keep(halo.material); body.add(halo);
  const yellow = new THREE.Color(1, 0.5, 0.14), blue = new THREE.Color(0.22, 0.38, 1);
  const pose = (t, air, flame, opacity) => {
    const s = flameState(kind, air, flame, t, roomAt); for (const [u, k] of Object.entries(NAMES)) mat.uniforms[u].value = s[k]; mat.uniforms.uT.value = t; mat.uniforms.uPower.value = s.power * (1 + 0.15 * glowV);
    fire.visible = s.power > 0.001; uLit.value = s.power; uTone.value.copy(blue).lerp(yellow, clamp(s.soot * 1.3));
    halo.visible = fire.visible; halo.material.color.copy(uTone.value); halo.material.opacity = opacity * s.power * mix(0.16, 0.36, clamp(s.soot)) * (1 + 0.2 * glowV); const h = Math.min(s.H, roomAt); halo.position.y = low + 0.45 * h; halo.scale.setScalar(2.1 * s.H * (1 + 0.1 * s.soot));
    if (collar) collar.rotation.y = 0.35 + (1 - clamp(air)) * 1.05;
    lamp?.set({ ml: 88, color: spirit, glow: 0.5 * glowV, t: 0 });
  };
  for (const o of body.children) if (o.name === 'tube') o.rotation.y = 0.35;
  pose(0, 1, 1, 1);
  const bounds = tightBounds(object, () => pose(0, 1, 1, 1), [0], 0.002); bounds.min.y = 0;
  return {
    object, bounds,
    setColor(h) { if (lamp) spirit = h; else ctx.mat.setColor(object, h); },
    setGlow(g) { glowV = g; ctx.mat.setGlow(object, 0.5 * g); },
    update(t, state) { const P = state?.params || {}; pose(t, P.air ?? 1, P.flame ?? 1, state?.opacity ?? 1); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
