// Prop: pipe_flow. Water in a see-through pipe on stands with a valve at the inlet; dye beads show how fast each layer moves.
// Exports: meta, build(params, ctx), makePath(kind), pressureLevels(open), makeTracers(rng), tracerPose(...), RATIO (area ratio of the narrowing), sizes R1, R2, Y0, H0, DROP, TOP.
// Kinds: straight, narrowing (throat), elbow (90 degree bend), pressure (narrowing + three standing tubes).
// Sources. Continuity A1 v1 = A2 v2, so v2 / v1 = (r1 / r2)^2 exactly: Reclamation (usbr.gov) Water Measurement Manual ch. 2; Wikipedia "Venturi effect".
// The level in a standing tube is lower over the throat (Bernoulli: head = H0 - v^2 / 2g, ideal water, no friction): same manual; Venturi tube pages (Knowino).
// Laminar: parabolic u = 2 U (1 - (r/R)^2), zero at the wall, middle = 2 x the mean: Wikipedia "Hagen-Poiseuille equation" and NPTEL lecture 26.
// Turbulent: flat power law u = umax (1 - r/R)^(1/7), mean = 49/60 umax (my own integral, 2n^2 / ((n+1)(2n+1)) for n = 7): Purdue ME309 pipe-flow notes; eddies are by eye.
// By eye: all sizes, the 4 : 1 area ratio, the 0.06 drop scale (H0 - h = 0.06 x (v/v1)^2 in scene units), tube sizes, valve, bolts, eddy sizes and speeds, bead colours.
// Not checked: real Reynolds numbers; flow in the bend is drawn as if the same parabola followed the pipe (no Dean vortices).
// Speed: a changing speed would need the history of the flow, so `speed` is fixed per shot and the animatable one is the valve `open`:
// it sets how many beads, how long their streaks and (pressure) how far the levels fall. Beads are a pure function of (t, params).

import * as THREE from 'three';
import { dress, plain } from './lib/dress.js';
import { tightBounds } from './lib/arthropod.js';
import { merge } from './lib/sweep.js';

const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); }, fr = v => v - Math.floor(v);
export const R1 = 0.34, R2 = 0.17, RATIO = (R1 / R2) ** 2, Y0 = 0.62, H0 = 1.35, DROP = 0.06, TOP = 2.12;   // TOP = open end of the standing tubes: 0.15 above the highest level, Y0 + H0
const UBAR = 0.35, TC = 10, PULSES = 6, KP = 17, RT = 0.09;   // mean speed in the wide pipe, bead life (s), pulses, beads per line, tube radius
const COLS = [[1, 0.25, 0.12], [1, 0.78, 0.08], [0.95, 0.97, 1]];

export const meta = {
  name: 'pipe_flow',
  summary: 'Water flowing in a see-through pipe on stands, with dye beads that show the speed; narrowing, bend or standing tubes.',
  notes: 'Flows left to right. narrowing: beads run 4 times faster in the throat. pressure: the water stands lowest in the tube over the throat.',
  tags: ['science', 'physics', 'fluid', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'steel frame, stands and flanges' },
    kind: { type: 'enum', values: ['straight', 'narrowing', 'elbow', 'pressure'], default: 'narrowing', doc: 'pressure = narrowing with 3 standing tubes' },
    flow: { type: 'enum', values: ['laminar', 'turbulent'], default: 'laminar', doc: 'laminar: smooth layers, fast in the middle; turbulent: swirling' },
    speed: { type: 'number', min: 0.25, max: 2, default: 1, doc: 'bead speed, fixed (not animatable)' },
  },
  ownColor: () => '#8a96a3',
  animatable: { open: { min: 0, max: 1, default: 1, doc: 'valve: 0 shut, 1 full; changes the number of beads and the tube levels, not the bead speed' } },
};

// The pipe: its centre line (frame), radius r(l) and the list of places to cut it into rings. l = length along the pipe from the inlet flange.
export function makePath(kind) {
  const bend = kind === 'elbow';
  if (bend) {
    const L1 = 1.3, Rb = 0.75, Lb = Math.PI / 2 * Rb, L2 = 1.3, x0 = -1.5;
    return {
      len: L1 + Lb + L2, x0, R: () => R1, r: () => R1, tubes: [],
      stations: [0, L1, ...Array.from({ length: 16 }, (_, i) => L1 + Lb * (i + 1) / 16), L1 + Lb + L2],
      stands: [0.3, 1.0],
      frame(l) {
        if (l <= L1) return { x: x0 + l, y: Y0, tx: 1, ty: 0 };
        if (l <= L1 + Lb) { const p = (l - L1) / Rb; return { x: x0 + L1 + Rb * Math.sin(p), y: Y0 + Rb - Rb * Math.cos(p), tx: Math.cos(p), ty: Math.sin(p) }; }
        return { x: x0 + L1 + Rb, y: Y0 + Rb + l - L1 - Lb, tx: 0, ty: 1 };
      },
    };
  }
  const narrow = kind === 'narrowing' || kind === 'pressure', r = l => narrow ? R1 + (R2 - R1) * (ss(0.9, 1.4, l) - ss(2.4, 2.9, l)) : R1, ramp = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 1) / n);
  return {
    len: 3.8, x0: -1.9, r, tubes: kind === 'pressure' ? [0.45, 1.9, 3.35] : [], stands: [0.3, 3.5],
    stations: narrow ? [0, 0.9, ...ramp(0.9, 1.4, 10), 2.4, ...ramp(2.4, 2.9, 10), 3.8] : [0, 3.8],
    frame: l => ({ x: -1.9 + l, y: Y0, tx: 1, ty: 0 }),
  };
}

// G(l) = integral of (r / R1)^2: a bead on a streamline moves G at a steady rate, so its speed along the pipe is exactly (R1 / r)^2 times
// its speed in the wide part. This is continuity, and it makes the bead position a pure function of time (no history).
function table(path) {
  const n = 900, G = new Float64Array(n + 1); for (let i = 1; i <= n; i++) { const l = (i - 0.5) / n * path.len; G[i] = G[i - 1] + (path.r(l) / R1) ** 2 * path.len / n; }
  const inv = g => { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (G[m] <= g) a = m; else b = m; } return (a + (g - G[a]) / Math.max(1e-9, G[b] - G[a])) / n * path.len; };
  return { total: G[n], inv };
}

// Levels (height above the pipe axis) of the water in the three standing tubes: H0 minus the velocity head (v/v1)^2 x DROP. v goes with open.
export function pressureLevels(open) { const o = clamp(open); return [1, RATIO, 1].map(a => H0 - DROP * (o * a) ** 2); }

const vdc = m => { let q = 0, f = 0.5; for (; m; m >>= 1, f /= 2) if (m & 1) q += f; return q; };
export function makeTracers(rng) {
  const out = [];
  for (let j = 0; j < PULSES; j++) for (let k = 0; k < 2; k++) for (let m = 0; m < KP; m++) out.push({ j, th: k * Math.PI / 2, s0: -0.92 + 1.84 * m / (KP - 1), q: vdc(m) * 0.97, p1: rng() * 6.28, p2: rng() * 6.28, p3: rng() * 6.28, fac: 0.85 + 0.3 * rng(), col: COLS[j % 3] });
  return out;
}

// One bead at time tau (s). Beads of one pulse start together as a line across the pipe; age = time since then. Returns false when it is not shown.
export function tracerPose(path, tab, tr, tau, turb, open, o) {
  const age = fr(tau / TC + tr.j / PULSES) * TC;
  let sy = tr.s0 * Math.cos(tr.th), sz = tr.s0 * Math.sin(tr.th), w;
  if (turb) {
    const A = 0.34 * (1 - Math.exp(-age / 1.3));
    sy += A * (Math.sin(1.9 * age + tr.p1) + 0.6 * Math.sin(3.7 * age + tr.p2)); sz += A * (Math.sin(2.3 * age + tr.p3) + 0.6 * Math.sin(4.1 * age + tr.p1 * 1.7));
    const n = Math.hypot(sy, sz); if (n > 0.93) { sy *= 0.93 / n; sz *= 0.93 / n; }
    w = UBAR * 60 / 49 * Math.pow(1 - Math.abs(tr.s0), 1 / 7) * tr.fac;
  } else w = 2 * UBAR * (1 - tr.s0 * tr.s0);
  const g = w * age, vis = ss(0, 1, (open * 1.25 - tr.q) / 0.25);
  if (g >= tab.total || vis <= 0) { o.a = 0; return false; }
  const l = tab.inv(g), f = path.frame(l), r = path.r(l), sc = ss(0, 0.5, age) * (1 - ss(TC - 1, TC, age)) * (1 - ss(path.len - 0.3, path.len, l)) * vis, speed = w * (R1 / r) ** 2;
  o.x = f.x - f.ty * sy * r; o.y = f.y + f.tx * sy * r; o.z = sz * r; o.dx = f.tx; o.dy = f.ty; o.a = 0.034 * sc; o.L = 0.5 * speed * 0.09 * open * sc; o.speed = speed;
  return o.a > 0.001;
}

const METAL = 'void coat(vec3 p, vec2 f) { gT = vec3(0.9 + 0.12 * n3(p * 11.0) + 0.05 * n3(p * 53.0)); gShine = 0.55; gBump = 0.0015 * n3(p * 90.0) * (1.0 - smoothstep(0.3, 1.0, fwidth(p.x) * 400.0)); }';
const PAINT = 'void coat(vec3 p, vec2 f) { gT = vec3(0.92 + 0.1 * n3(p * 25.0)); gShine = 0.3; }';
const ROOM = `float room(vec3 r) { float a = abs(fract((atan(r.x, r.z) + 0.95) / 3.14159 + 0.5) - 0.5) * 3.14159;
  return smoothstep(0.34, 0.24, a) * smoothstep(0.93, 0.8, abs(r.y - 0.05)) + 0.35 * smoothstep(0.75, 1.0, r.y); }\n`;
const VERT = `varying vec3 vN, vW, vL;
void main() { vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position; gl_Position = projectionMatrix * viewMatrix * w; }`;
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function glassMat(side, far, tick) {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uFar: { value: far }, uTick: { value: tick } }, vertexShader: VERT,
    fragmentShader: `uniform float uOpacity, uFar, uTick; varying vec3 vN, vW, vL;\n${ROOM}void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  float f = 1.0 - clamp(dot(N, V), 0.0, 1.0), light = 0.85 * pow(f, 4.0) + (uFar > 0.5 ? 0.12 : 0.4) * smoothstep(0.95, 0.6, abs(N.y)) * room(reflect(-V, N));
  float dark = 0.3 * smoothstep(0.4, 0.72, f) * (1.0 - smoothstep(0.74, 0.92, f)), tick = 0.0;
  if (uTick > 0.0 && uFar < 0.5) { float yy = (vL.y - 0.62) / uTick, w = fwidth(vL.y), d = abs(fract(yy + 0.5) - 0.5) * uTick; tick = (1.0 - smoothstep(0.0035, 0.0035 + w, d)) * smoothstep(0.7, 0.3, abs(N.x)) * (1.0 - smoothstep(0.004, 0.012, w)) * 0.55; }
  float a = clamp(0.035 + light + dark + tick, 0.0, 0.95);
  gl_FragColor = vec4(mix(vec3(0.10, 0.20, 0.23), vec3(0.93, 0.98, 1.0), clamp((light + 0.02) / a, 0.0, 1.0)) * (1.0 - 0.8 * tick / a), a * uOpacity);
${END}}`,
    transparent: true, depthWrite: false, side,
  });
}
function waterMat(cap) {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uCap: { value: cap } }, vertexShader: VERT,
    fragmentShader: `uniform float uOpacity, uCap; varying vec3 vN, vW, vL;
void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float c = abs(dot(N, V)), top = uCap * smoothstep(0.8, 0.95, N.y);
  vec3 col = mix(mix(vec3(0.1, 0.45, 1.0), vec3(0.72, 0.93, 1.0), uCap), vec3(0.05, 0.36, 1.0), pow(c, 0.6)) * (0.85 + 0.25 * N.y); float a = 1.0 - exp(-mix(6.0, 2.6, uCap) * c); a += 0.35 * pow(1.0 - c, 3.0);   // bright rim, blue middle
  col = mix(col, vec3(0.8, 0.95, 1.0), top); a = mix(a, 0.6, top);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * mix(0.93, 0.95, uCap) * uOpacity);
${END}}`,
    transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
}
const BEAD_V = `attribute vec2 aC; attribute vec3 aDir, aCol; attribute vec2 aS; varying vec2 vU, vD; varying vec3 vCol; varying float vL, vA;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float sm = length(modelViewMatrix[0].xyz);
  vec3 dv = mat3(modelViewMatrix) * aDir; vec2 d2 = dv.xy; float l2 = length(d2) / max(1e-6, length(dv)); d2 = length(d2) > 1e-6 ? normalize(d2) : vec2(1.0, 0.0);
  float Lp = aS.y * l2, a = max(aS.x, 1e-5); vec2 u = vec2(aC.x * (Lp + a), aC.y * a); vU = u / a; vL = Lp / a; vA = aS.x; vCol = aCol; vD = d2;
  mv.xy += (d2 * u.x + vec2(-d2.y, d2.x) * u.y) * sm; gl_Position = projectionMatrix * mv; if (aS.x < 1e-4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
function beadMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uGlow: { value: 0 } }, vertexShader: BEAD_V,
    fragmentShader: `uniform float uOpacity, uGlow; varying vec2 vU, vD; varying vec3 vCol; varying float vL, vA;
void main() {   // a round bright head at the front (+x) and a tail that narrows to 0.35 of it
  float k = vL > 0.02 ? clamp((vU.x + vL) / (2.0 * vL), 0.0, 1.0) : 1.0, rad = mix(0.35, 1.0, k * k); vec2 q = (vU - vec2(vL > 0.02 ? mix(-vL, vL, k) : 0.0, 0.0)) / rad;
  float d = length(q); float fw = fwidth(d) * 1.2, al = 1.0 - smoothstep(1.0 - fw, 1.0, d); if (al <= 0.0) discard;
  float z = sqrt(max(0.0, 1.0 - d * d)); vec3 n = vec3(vD * q.x + vec2(-vD.y, vD.x) * q.y, z); vec3 L = normalize(vec3(-0.4, 0.7, 0.6));
  float df = max(0.0, dot(n, L)), sp = pow(max(0.0, dot(reflect(-L, n), vec3(0.0, 0.0, 1.0))), 24.0), head = smoothstep(0.55, 1.0, k);
  vec3 col = vCol * (0.55 + 0.75 * df) * (0.75 + 0.5 * head) * (1.0 + 0.25 * uGlow) + vec3(0.55) * sp * (0.4 + 0.6 * head); gl_FragColor = vec4(col, al * uOpacity);
${END}}`,
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
  });
}

export function build(params, ctx) {
  const made = [], keep = x => { if (!made.includes(x)) made.push(x); return x; }, { kind } = params, turb = params.flow === 'turbulent', speed = params.speed ?? 1;
  const path = makePath(kind), tab = table(path), object = new THREE.Group(), tracers = makeTracers(ctx.rng);
  const own = ctx.color(params.color ?? '#8a96a3'), xs = path.x0, Lv = 0.55;
  const steel = keep(dress(ctx.mat.solid(own, { rough: 0.4, metal: 0.7, rim: 0.08 }), 'pipe-metal', METAL, {})), dark = keep(dress(ctx.mat.solid(0x3a4047, { rough: 0.5, metal: 0.6, rim: 0.05, main: false }), 'pipe-metal', METAL, {}));
  const red = keep(dress(ctx.mat.solid(0xc8321f, { rough: 0.45, rim: 0.08, main: false }), 'pipe-paint', PAINT, {}));
  const frameT = [], boltT = [];
  const at = (g, x, y, z = 0, rz = 0) => { g.rotateZ(rz); g.translate(x, y, z); return g; };
  const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  const along = (g, l) => { const f = path.frame(l); return at(g, f.x, f.y, 0, Math.atan2(f.ty, f.tx) - Math.PI / 2); };   // g has its axis on y: turn it onto the pipe
  const flange = (g0, ring, rr) => {   // a flange disc with 8 bolts; g0 puts a geometry on the pipe
    ring.push(g0(lathe([[rr + 0.035, -0.04], [rr + 0.035, 0.04], [rr + 0.2, 0.034], [rr + 0.21, 0.02], [rr + 0.21, -0.02], [rr + 0.2, -0.034]].reverse(), 40)));
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6); b.translate((rr + 0.125) * Math.cos(a), 0, (rr + 0.125) * Math.sin(a)); boltT.push(g0(b)); }
  };
  // Pipe flanges at both ends, a valve body in front of the inlet.
  flange(g => along(g, 0), frameT, R1); flange(g => along(g, path.len), frameT, R1);
  const vx = xs - Lv / 2, vy = Y0, rb = R1 * 1.2;
  const barrel = new THREE.CylinderGeometry(rb, rb, Lv - 0.08, 32); barrel.rotateZ(Math.PI / 2); frameT.push(at(barrel, vx, vy));
  const bulge = lathe([[0, -0.22], [0.2, -0.2], [0.3, -0.1], [0.32, 0.05], [0.26, 0.2], [0.17, 0.29], [0.12, 0.34], [0.12, 0.62], [0.17, 0.64], [0.17, 0.68], [0, 0.68]], 28); frameT.push(at(bulge, vx, vy + 0.0));
  flange(g => at(g, xs - Lv, Y0, 0, -Math.PI / 2), frameT, R1);
  const topY = vy + 0.68, stem0 = topY;
  // Stands: a column with a foot, and a clamp round the pipe.
  for (const l of path.stands) {
    const f = path.frame(l), r = path.r(l) + 0.04, cy = f.y - r;
    frameT.push(at(new THREE.BoxGeometry(0.6, 0.05, 0.42), f.x, 0.025, 0));
    frameT.push(at(new THREE.CylinderGeometry(0.06, 0.08, cy - 0.04, 16), f.x, 0.05 + (cy - 0.04) / 2, 0));
    const saddle = new THREE.BoxGeometry(0.22, 0.05, 0.3); frameT.push(at(saddle, f.x, cy - 0.01));
    const ring = new THREE.TorusGeometry(r + 0.015, 0.03, 8, 32); ring.rotateY(Math.PI / 2); frameT.push(at(ring, f.x, f.y));
  }
  if (kind === 'elbow') {   // the upright part is held by a post and an arm
    const f = path.frame(path.len - 0.6), r = R1 + 0.05, px = f.x + 0.62;
    frameT.push(at(new THREE.BoxGeometry(0.5, 0.05, 0.42), px, 0.025, 0)); frameT.push(at(new THREE.CylinderGeometry(0.06, 0.08, f.y + 0.1, 16), px, 0.05 + (f.y + 0.1) / 2, 0));
    frameT.push(at(new THREE.BoxGeometry(px - f.x - r + 0.05, 0.05, 0.12), (px + f.x + r) / 2 - 0.025, f.y));
    const ring = new THREE.TorusGeometry(r, 0.03, 8, 32); ring.rotateX(Math.PI / 2); frameT.push(at(ring, f.x, f.y));
  }
  // Standing tubes' collars.
  const tubeAt = path.tubes.map(l => { const f = path.frame(l); return { x: f.x, base: Y0 + path.r(l) - 0.03 }; });
  for (const t of tubeAt) frameT.push(at(new THREE.CylinderGeometry(RT + 0.035, RT + 0.05, 0.1, 20), t.x, t.base + 0.1));
  const add = (g, m, name, parent = object) => { const o = new THREE.Mesh(keep(g), m); o.name = name; parent.add(o); return o; };
  add(plain(merge(THREE, frameT)), steel, 'frame'); add(plain(merge(THREE, boltT)), dark, 'bolts');
  // Valve stem and wheel (they rise as the valve opens).
  const wheel = new THREE.Group(); object.add(wheel);
  const spokes = [0, 1].map(i => { const s = new THREE.BoxGeometry(0.36, 0.022, 0.03); s.rotateY(i * Math.PI / 2); return s; }), rim = new THREE.TorusGeometry(0.18, 0.024, 8, 32); rim.rotateX(Math.PI / 2);
  add(plain(merge(THREE, [...spokes, rim, new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12)])), red, 'wheel', wheel);
  const stem = add(plain(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 10)), dark, 'stem'); stem.geometry.translate(0, 0.17, 0);
  // See-through parts, all with one bounding sphere so that three.js draws them in the order they are made: far glass, water, beads, water in the tubes, near glass.
  const ring = (rOff, n = 36) => { const nS = path.stations.length, pos = new Float32Array(nS * (n + 1) * 3), nor = new Float32Array(nS * (n + 1) * 3), idx = [];
    path.stations.forEach((l, i) => { const f = path.frame(l), r = path.r(l), dr = (path.r(Math.min(path.len, l + 1e-3)) - path.r(Math.max(0, l - 1e-3))) / 2e-3;
      for (let j = 0; j <= n; j++) { const a = j / n * 6.2832, c = Math.cos(a), s = Math.sin(a), nx = -f.ty * c, ny = f.tx * c, k = (i * (n + 1) + j) * 3, nn = Math.hypot(nx - dr * f.tx, ny - dr * f.ty, s);
        pos.set([f.x + nx * (r + rOff), f.y + ny * (r + rOff), s * (r + rOff)], k); nor.set([(nx - dr * f.tx) / nn, (ny - dr * f.ty) / nn, s / nn], k);
        if (i < nS - 1 && j < n) { const p = i * (n + 1) + j, q = p + n + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); return g; };
  const wall = ring(0.03), core = ring(-0.004);
  // Each tube has its true height in its geometry, so the scale marks (drawn by the shader from the height above the floor) line up on all tubes.
  const tubeGs = tubeAt.map(t => new THREE.CylinderGeometry(RT, RT, TOP - t.base, 20, 1, true).translate(0, (TOP + t.base) / 2, 0)), colG = new THREE.CylinderGeometry(RT - 0.01, RT - 0.01, 1, 20, 1, false);
  colG.translate(0, 0.5, 0);
  const see = [], sphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4), tick = 0.25;
  const glass = (far, name) => { const side = far ? THREE.BackSide : THREE.FrontSide, m = keep(glassMat(side, far ? 1 : 0, 0)), mt = keep(glassMat(side, far ? 1 : 0, tick));
    see.push(add(wall, m, name)); tubeAt.forEach((t, i) => { const o = add(tubeGs[i], mt, name + ' tube'); o.position.x = t.x; see.push(o); }); };
  glass(true, 'glass far');
  see.push(add(core, keep(waterMat(0)), 'water'));   // before the beads, so that the blue never dulls them
  // Beads: one square each, turned to the camera, with a round (or streak-shaped) bead painted on it.
  const N = tracers.length, bg = keep(new THREE.BufferGeometry()), P = new Float32Array(N * 12), D = new Float32Array(N * 12), S = new Float32Array(N * 8), C = new Float32Array(N * 8), K = new Float32Array(N * 12), I = [];
  tracers.forEach((tr, i) => { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, k) => { C.set(c, (i * 4 + k) * 2); K.set(tr.col, (i * 4 + k) * 3); }); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const dyn = (a, n) => { a.setUsage(THREE.DynamicDrawUsage); bg.setAttribute(n, a); };
  dyn(new THREE.BufferAttribute(P, 3), 'position'); dyn(new THREE.BufferAttribute(D, 3), 'aDir'); dyn(new THREE.BufferAttribute(S, 2), 'aS'); bg.setAttribute('aC', new THREE.BufferAttribute(C, 2)); bg.setAttribute('aCol', new THREE.BufferAttribute(K, 3)); bg.setIndex(I);
  const bm = keep(beadMat()), beads = add(bg, bm, 'beads'); beads.frustumCulled = false; see.push(beads);
  const water = keep(waterMat(1)), cols = tubeAt.map(t => { const o = add(colG, water, 'water column'); o.position.set(t.x, t.base, 0); see.push(o); return o; });
  const skin = keep(new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })), skinG = new THREE.CylinderGeometry(RT - 0.006, RT - 0.006, 0.024, 20);   // the bright water line in each tube
  const lines = tubeAt.map(t => { const o = add(skinG, skin, 'water surface'); o.position.x = t.x; see.push(o); return o; });
  glass(false, 'glass near');
  const rimM = keep(new THREE.MeshBasicMaterial({ color: 0xd4ecf5, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })), rimG = new THREE.TorusGeometry(RT, 0.011, 8, 28); rimG.rotateX(Math.PI / 2);   // the open end of each tube
  for (const t of tubeAt) { const o = add(rimG, rimM, 'tube rim'); o.position.set(t.x, TOP, 0); see.push(o); }
  for (const o of see) o.geometry.boundingSphere = sphere;
  for (const g of tubeGs) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TOP, 0), 4);   // sorted by the open end, so the near glass and its marks are drawn after the water in the tube
  let glowV = 0; const o = {};
  const pose = (t, open) => {
    const tau = t * speed; let n = 0;
    tracers.forEach((tr, i) => {
      const ok = tracerPose(path, tab, tr, tau, turb, open, o);
      for (let k = 0; k < 4; k++) { const v = i * 4 + k; if (ok) { P.set([o.x, o.y, o.z], v * 3); D.set([o.dx, o.dy, 0], v * 3); S.set([o.a, o.L], v * 2); } else { P.set([o.x ?? 0, o.y ?? 0, o.z ?? 0], v * 3); S.set([0, 0], v * 2); } }
      n += ok;
    });
    for (const a of ['position', 'aDir', 'aS']) bg.attributes[a].needsUpdate = true;
    bm.uniforms.uGlow.value = glowV;
    const L = pressureLevels(open); cols.forEach((c, i) => { const h = Math.max(1e-4, Y0 + L[i] - tubeAt[i].base); c.scale.set(1, h, 1); lines[i].position.y = Y0 + L[i]; });
    stem.position.set(xs - Lv / 2, stem0 + 0.1 * open - 0.1, 0); wheel.position.set(xs - Lv / 2, stem0 + 0.3 + 0.1 * open - 0.1, 0); wheel.rotation.y = open * 3 * Math.PI;
  };
  pose(0, 1);
  const bounds = tightBounds(object, u => pose(0, u), [0, 0.5, 1], 0.002); bounds.min.y = 0; pose(0, 1);
  return {
    object, bounds, tracers: N,
    setColor(h) { ctx.mat.setColor(object, h); },
    setGlow(g) { glowV = g; ctx.mat.setGlow(object, 0.5 * g); },
    update(t, state) { pose(t, clamp(state?.params?.open ?? 1)); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
