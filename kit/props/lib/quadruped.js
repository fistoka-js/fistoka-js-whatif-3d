// Shared by cat and dog: one blended animal skin over a simple skeleton, posed by moving the bones.
// Exports: quadruped(spec, ctx, keep) -> { group, head, mat, skin, stand, update(t) }, eyes(animal, look, ctx, keep) -> lid, lids(d, p, eye) -> d with the eye opening, walkLegs(stand, gait) -> t => legs,
//          painted(m, key, glsl, uniforms) -> the kit material m coloured by a small shader function (also used by the insects),
//          focus(f, spots) -> { g, back }: room made bigger round the given spots, so solidMesh spends its triangles there.
// Lengths are in the units of the prop (cm for the cat), x = forward, y = up from the floor, z = the animal's left (+) and right (-).
//
// Every skin point belongs to its nearest bone and that bone's neighbours; it also knows where it would be on the same animal
// standing straight with its tail out behind (aC). The coat is painted there, so stripes and patches follow the body in every pose.

import * as THREE from 'three';
import { smin, smax, slope, openness, solidMesh } from './solidMesh.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
// A bone's own axes: x from a to b, z as near as possible to the given side. [origin, x, y, z]
export function frame(a, b, side = [0, 0, 1]) { const x = unit(sub(b, a)), y = unit(cross(side, x)); return [a, x, y, cross(x, y)]; }
const local = (F, p) => { const d = sub(p, F[0]); return [1, 2, 3].map(k => d[0] * F[k][0] + d[1] * F[k][1] + d[2] * F[k][2]); };
const world = (F, q) => [0, 1, 2].map(k => F[0][k] + q[0] * F[1][k] + q[1] * F[2][k] + q[2] * F[3][k]);
// Distance to an ellipsoid, good near its surface (nearer the truth than solidMesh's egg for long shapes, so blends stay even).
export const blob = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d); return k < 1e-3 ? -Math.min(...r) : k * (k - 1) / Math.hypot(a / r[0], b / r[1], d / r[2]); };

export function focus(f, spots) {
  const move = (p, c, k) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k];
  const back = q => {
    let p = q;
    for (const { c, m, r } of spots) {
      const d = Math.hypot(...sub(p, c)); if (d > 3 * r || d < 1e-6) { if (d < 1e-6) p = c; continue; }
      let s = d; for (let i = 0; i < 6; i++) { const e = (m - 1) * Math.exp(-s * s / r / r); s -= (s + s * e - d) / (1 + e * (1 - 2 * s * s / r / r)); }
      p = move(p, c, s / d);
    }
    return p;
  };
  return { g: (x, y, z) => f(...back([x, y, z])), back };
}

// paint is GLSL: void coat(vec3 p, vec2 flag). It sets gT, the shade of the material's colour, and covers parts of it with fixed
// colours: lay(colour, how much). three.js shares one compiled shader between materials with the same key, so any number in the text of
// paint that can differ must be in key too, or be a uniform. It may set gWet (0..1, shiny), gA (opacity) and gTurn (1 = lit as if half turned to the viewer: no bright rim). p comes from aC; aS = shade in folds, then the two flags.
export function painted(m, key, paint, uniforms = {}) {
  const rim = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    rim(s); Object.assign(s.uniforms, uniforms);
    const after = (kind, chunk, code) => { s[kind] = s[kind].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
    if (s.vertexShader) {
      s.vertexShader = 'attribute vec3 aC; attribute vec3 aS; varying vec3 vC, vS;\n' + s.vertexShader;
      after('vertexShader', 'begin_vertex', 'vC = aC; vS = aS;');
    }
    s.fragmentShader = `varying vec3 vC, vS; float gWet = 0.0, gA = 1.0, gTurn = 0.0; vec3 gT = vec3(1.0), gF = vec3(0.0);
void lay(vec3 c, float k) { k = clamp(k, 0.0, 1.0); gT *= 1.0 - k; gF = mix(gF, c, k); }
float h31(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
${Object.keys(uniforms).map(k => `uniform ${uniforms[k].value.isColor ? 'vec3' : 'float'} ${k};`).join(' ')}
${paint}\n` + s.fragmentShader;
    after('fragmentShader', 'color_fragment', 'coat(vC, vS.yz); diffuseColor.rgb = (diffuseColor.rgb * gT + gF) * vS.x; diffuseColor.a *= gA;');
    after('fragmentShader', 'roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, 0.22, gWet);');
    after('fragmentShader', 'normal_fragment_maps', 'if (gTurn > 0.0) { vec3 eye = normalize(vViewPosition); normal = normalize(normal + gTurn * (1.0 + 2.0 * max(0.0, -dot(normal, eye))) * eye); }');       // the second part: hair rooted on the far side
    after('fragmentShader', 'emissivemap_fragment', 'totalEmissiveRadiance = diffuseColor.rgb * dot(emissive, vec3(1.0)) / max(dot(diffuse, vec3(1.0)), 0.003);');   // a glow keeps the pattern
  };
  m.customProgramCacheKey = () => 'kit-animal-' + key;
  return m;
}

// Two moving eyes on the head: a ball of radius r set in each socket. at and gaze are for the left one. iris is GLSL: vec3 iris(float y,
// float z, float r) on the front of the ball. lid.value 1 = shut (the lid is painted on the ball, in the fur colour).
export function eyes({ head, mat, stand }, { at, gaze, r, open, slant, iris, key }, ctx, keep) {
  const ball = keep(new THREE.SphereGeometry(r, 20, 12)), lid = { value: 0 }; ball.rotateZ(-Math.PI / 2);            // finest round the front, +x
  ball.setAttribute('aC', ball.attributes.position.clone()); ball.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
  for (const s of [1, -1]) {
    const m = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.5, rim: 0 }), 'eye-' + key, iris + `
void coat(vec3 q, vec2 flag) {
  vec3 p = q / uSize; lay(iris(p.y, p.z * uSide, length(p.yz)), 1.0);
  lay(vec3(1.0), 1.0 - smoothstep(0.07, 0.12, length(p.yz - vec2(0.27, -0.17))));
  float h = p.y + 0.3 * p.z * p.z, edge = mix(0.95, -1.05, uLid), shut = step(edge, h);
  lay(uFur * mix(0.75, 0.1, 1.0 - smoothstep(0.0, 0.07, h - edge)), shut); gWet = 1.0 - shut;
}`, { uLid: lid, uFur: { value: mat.color }, uSide: { value: s }, uSize: { value: r } })), eye = new THREE.Mesh(ball, m);
    eye.position.set(at[0], at[1], at[2] * s); eye.rotation.y = -s * Math.atan2(gaze[2], gaze[0]) * 0.86; head.add(eye);
  }
  // The lids lie on the ball round an almond opening and run on under the skin of the head, which is cut back there (see lids). They wear
  // the same coat: aC is the place on the standing head. A thin dark cord is their edge. k = 1 on the edge, more = further out.
  const edge = keep(ctx.mat.solid(0x0c0807, { rough: 0.45, rim: 0.1 })), l = Math.hypot(gaze[0], gaze[2]), RINGS = [[1, 0.1], [1.25, 0.15], [1.6, 0.14], [2.4, -0.12]], N = 24;
  for (const s of [1, -1]) {
    const on = (i, k, out) => {
      const w = s * i / N * 2 * Math.PI, b = Math.cos(w) * open[1], y = gaze[1] * r + slant * b + Math.sin(w) * open[0], v = unit([Math.sqrt(r * r - b * b - y * y), gaze[1] * r + (y - gaze[1] * r) * k, b * k]), a = v[0] * (r + out), c = v[2] * (r + out);
      return new THREE.Vector3(at[0] + (a * gaze[0] - c * gaze[2]) / l, at[1] + v[1] * (r + out), s * (at[2] + (a * gaze[2] + c * gaze[0]) / l));
    };
    head.add(new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: N }, (_, i) => on(i, 1, 0.08)), true), N, 0.1, 6, true)), edge));
    const g = keep(new THREE.BufferGeometry().setFromPoints(RINGS.flatMap(([k, out]) => Array.from({ length: N }, (_, i) => on(i, k, out))))), idx = [];
    for (let q = 0; q < RINGS.length - 1; q++) for (let i = 0; i < N; i++) { const a = q * N + i, b = q * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); }
    g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('aC', g.attributes.position.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(...stand))); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(N * RINGS.length * 3).map((_, i) => i % 3 ? 0 : 0.95), 3));
    head.add(new THREE.Mesh(g, mat));
  }
  return lid;
}

// The skin d of the head, cut back round that eyeball, to leave room for the lids. open = half height and half width between the lids.
export function lids(d, [x, y, zz], { at, gaze, r, open, slant }) {
  if (x < 0) return d;
  const q = sub([x, y, Math.abs(zz)], at), l = Math.hypot(gaze[0], gaze[2]), a = (q[0] * gaze[0] + q[2] * gaze[2]) / l, b = (q[2] * gaze[0] - q[0] * gaze[2]) / l, ball = Math.hypot(...q);
  const wide = 1.1 + 0.4 * Math.max(0, a - 0.8 * r), gap = Math.max((Math.hypot((q[1] - gaze[1] * r - slant * b) / open[0], b / open[1]) / wide - 1) * Math.min(...open), r - 0.3 - ball, -a);
  return smax(smin(d, ball - r - 0.05, 0.6), -gap, 0.6);
}

// Shapes and small helpers both animals use.
export const mirror = (F, H) => ({ LF: F, RF: F.map(([x, y, z]) => [x, y, -z]), LH: H, RH: H.map(([x, y, z]) => [x, y, -z]) });
export const wave = (t, n, ph = 0) => Math.sin(2 * Math.PI / 12 * n * t + ph);                // every idle movement fits n times in 12 s
export const spline = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))).getSpacedPoints(n).map(p => p.toArray());
export const pawAt = (x, y, z) => {                                 // four toes, the middle two in front
  const a = Math.abs(z); let d = blob(x, y, z, [-0.1, 0.1, 0], [1.35, 1.3, 1.3]);
  d = smin(d, blob(x, y, a, [1.45, -0.12, 0.42], [1.2, 0.96, 0.5]), 0.14);
  return smin(d, blob(x, y, a, [0.85, -0.16, 1.2], [1.15, 0.92, 0.48]), 0.14);
};
// An upright ear: a flat cone (h up, y to its front, z across; height H, half width w0) with its front scooped out.
export const pricked = (H, w0) => ({
  shape(h, y, z) {
    const k = Math.max(0, 1 - Math.max(0, h) / H), w = w0 * k ** 0.85 + 0.28, d = 0.9 * k + 0.3, over = h > H ? (h - H) / 0.4 : Math.min(0, h) / 1.8, c = Math.max(0, 1 - Math.max(0, h) / (H - 1.7)) ** 0.75;
    const out = (Math.hypot(y / d, z / w, over) - 1) * d;                                           // both ends round: a small tip, and the base in the head
    return smax(out, -Math.max((Math.hypot((y - 1.15 * d) / (1.6 * c + 0.05), z / ((w0 - 0.4) * c + 0.02)) - 1) * (c + 0.05), 1.2 - h), 0.45);
  },
  inside(h, y, z) { const k = Math.max(0, 1 - h / (H - 0.9)), d = 1.05 * k + 0.3, c = v => Math.min(1, Math.max(0, v)); return c(((w0 - 0.1) * k ** 0.85 - Math.abs(z)) / 0.4) * c((h - 0.3) / 0.8) * c((y + d * 0.55) / 0.3); },
});

// Two bones a and b long from p to q; the joint between them lies on the side given by the sign.
function joint(p, q, a, b, sign) {
  const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.min(Math.hypot(dx, dy), (a + b) * 0.999), k = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - k * k)), l = Math.hypot(dx, dy);
  return [p[0] + (dx * k - sign * dy * h) / l, p[1] + (dy * k + sign * dx * h) / l];
}
const ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

// Walking on the spot, as on a treadmill: the toes stay on the floor and move back at one speed for the part "duty" of a step; over
// the last 28% of that the rest of the paw already rolls up over them. Then the foot swings forward. Order: right hind, right fore, left hind, left fore, a quarter of a step apart. legs = [root, ..., paw, toe tip].
export function walkLegs(stand, { T, reach, lift, duty }) {
  return t => Object.fromEntries(Object.entries(stand).map(([name, J]) => {
    const hind = name[1] === 'H', ph = (((t / T - { RH: 0, RF: 0.25, LH: 0.5, LF: 0.75 }[name]) % 1) + 1) % 1, len = (i, j) => Math.hypot(J[i][0] - J[j][0], J[i][1] - J[j][1]);
    let x, y = 0, roll;
    if (ph < duty) { const u = ph / duty; x = reach * (1 - 2 * u); roll = 0.75 * ease((u - 0.72) / 0.28); }
    else {
      const v = (ph - duty) / (1 - duty), s = -2 * reach * (1 - duty) / duty;      // same speed as the floor when it lands and leaves
      x = -reach * (2 * v ** 3 - 3 * v * v + 1) + s * (v ** 3 - 2 * v * v + v) + reach * (3 * v * v - 2 * v ** 3) + s * (v ** 3 - v * v);
      y = lift * 16 * (v * (1 - v)) ** 2; roll = 0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, v / 0.6)) - 0.75 * ease(v / 0.75) - 0.2 * Math.sin(Math.PI * v) ** 2;
    }
    const n = J.length, out = J.map(p => p.slice()), tip = out[n - 1], paw = out[n - 2], cuff = out[n - 3];
    const turn = (p, o, a) => [o[0] + (p[0] - o[0]) * Math.cos(a) - (p[1] - o[1]) * Math.sin(a), o[1] + (p[0] - o[0]) * Math.sin(a) + (p[1] - o[1]) * Math.cos(a), p[2]];
    // Rolled over, the round toe (see pawAt; 0.25 for its flat sole) would hang above the floor by this much, so the foot comes down by it.
    const s = Math.sin(roll), c = Math.cos(roll), hang = Math.max(0, J[n - 1][1] + (len(n - 2, n - 1) - 1.2) * s - 0.12 * c - Math.hypot(1.2 * s, 0.96 * c));
    tip[0] += x; tip[1] += y - hang; out[n - 2] = turn([paw[0] + x, paw[1] + y - hang, paw[2]], tip, -roll);
    out[n - 3] = turn([cuff[0] + out[n - 2][0] - paw[0], cuff[1] + out[n - 2][1] - paw[1], cuff[2]], out[n - 2], -roll * 0.75 + (hind ? 0.022 : 0.03) * x * (30 / J[0][1]));
    if (!hind) { out[1] = turn(J[1], J[0], x * 0.022); }                            // the shoulder blade swings with the leg
    const r = n - 5, k = joint(out[r], out[n - 3], len(r, r + 1), len(r + 1, r + 2), hind ? 1 : -1); out[r + 1] = [k[0], k[1], J[r + 1][2]];
    return [name, out];
  }));
}

// spec: rest, stand -> skeletons { trunk: [4 points], neck: [2], head: { at, pitch, yaw }, tail: [points], legs, ears: turn };
//       at(t) -> skeleton at a moment; breath(t) -> how far the chest swells;
//       size: { trunk: [[c, r] per piece], neck: [r, r], tail: u => r, fore: [[r, r] per bone], hind: ..., paw(x, y, z) } ; blend widths k;
//       headAt(x, y, z), ear { at, to, face, shape(x, y, z), inside(x, y, z), hangs = lies on the cheek }, carve(f, p in head) ; coat GLSL, uniforms, key;
//       step, spots (bone 'tail' = its last bone only), rough, brush: [locks of hair on the tail, their length, first bone with locks, how far they may pass the tip]; folded = the lower legs lie against the body in the rest pose.
export function quadruped(spec, ctx, keep) {
  const { size, k } = spec;
  // The skeleton as a flat list of bones, each with its axes, parent and shape.
  function bones(J) {
    const out = [], add = (name, parent, F, len, shape, kk) => { out.push({ name, parent, F, len, shape, k: kk }); return out.length - 1; };
    const rod = (len, [r0, r1], flat = 1) => (x, y, z) => { const t = Math.min(1, Math.max(0, x / len)); return Math.hypot(x - t * len, y, z / flat) * (flat < 1 ? 0.5 + flat / 2 : 1) - (r0 + (r1 - r0) * t) * (flat < 1 ? 0.5 + flat / 2 : 1); };
    const bone = (name, parent, a, b, r, kk, flat) => { const l = Math.hypot(...sub(b, a)); return add(name, parent, frame(a, b), l, typeof r === 'function' ? r : rod(l, r, flat), kk); };
    let last = -1;
    const trunk = [0, 1, 2].map(i => (last = bone('trunk' + i, last, J.trunk[i], J.trunk[i + 1], (x, y, z) => blob(x, y, z, ...size.trunk[i]), k.trunk)));
    const neck = bone('neck', trunk[2], J.neck[0], J.neck[1], size.neck, k.neck);
    const c = Math.cos(J.head.pitch), s = Math.sin(J.head.pitch), cy = Math.cos(J.head.yaw), sy = Math.sin(J.head.yaw), tilt = J.head.tilt || 0;
    const X = [c * cy, s, -c * sy], Z0 = [sy, 0, cy], Y0 = cross(Z0, X), Y = Y0.map((v, i) => v * Math.cos(tilt) + Z0[i] * Math.sin(tilt)), H = [J.head.at, X, Y, cross(X, Y)];
    const head = add('head', neck, H, 1, spec.headAt, k.head);
    for (const z of [1, -1]) {
      const e = spec.ear, m = p => [p[0], p[1], p[2] * z], T = sub(e.to, e.at), turn = (J.ears || [0, 0])[z > 0 ? 0 : 1], f = unit(e.face), side = cross(unit(T), f);
      const f2 = f.map((v, i) => v * Math.cos(turn) + side[i] * Math.sin(turn)), a = world(H, m(e.at)), to = world(H, m([0, 1, 2].map(i => e.at[i] + T[i] + (e.swing || [0, 0, 0])[i] * turn)));
      const dir = m(f2), face = [0, 1, 2].map(q => dir[0] * H[1][q] + dir[1] * H[2][q] + dir[2] * H[3][q]), x = unit(sub(to, a));
      add('ear', head, frame(a, to, cross(x, face)), Math.hypot(...T), (x, y, zz) => e.shape(x, y, zz * z), e.k);
    }
    last = trunk[0]; const n = J.tail.length - 1;
    for (let i = 0; i < n; i++) last = bone('tail', last, J.tail[i], J.tail[i + 1], [size.tail(i / n), size.tail((i + 1) / n)], k.tail);       // these move the skin; its shape is the tube below
    for (const [name, L] of Object.entries(J.legs)) {
      const R = name[1] === 'H' ? size.hind : size.fore; last = name[1] === 'H' ? trunk[0] : trunk[2];
      for (let i = 0; i < L.length - 1; i++) last = i === L.length - 2 ? bone('paw' + name, last, L[i], L[i + 1], size.paw, k.paw) : bone(name + i, last, L[i], L[i + 1], R[i], i ? k.joint : k.leg, i < 2 && R[i][2] || 1);
    }
    return out;
  }
  const B = bones(spec.rest), canon = bones(spec.stand), nb = B.length, headI = B.findIndex(b => b.name === 'head');
  // The skin is built in parts: the body, and the lower legs of spec.folded ('H' hind, 'FH' all four), which only lie against it. One mesh for
  // all of it would weld them together. The bone above a lower leg is in both: it ends in the body just past up (a share of its length) and
  // starts in the lower leg just before it, so the two tubes meet there in one clean line. part.has: bone number -> null or (point in the bone's axes, distance) => distance.
  const main = { has: new Map(B.map((_, j) => [j, null])), step: spec.step, slot: 1.7 * spec.step }, parts = [main];
  const line = B.map(b => /[LR][FH]/.exec(b.name)?.[0] || (b.name === 'tail' ? 'tail' : ''));
  for (const [name, up] of [['LF', 0.5], ['RF', 0.5], ['LH', 0.85], ['RH', 0.85]]) {
    if (!spec.folded || !spec.folded.includes(name[1])) continue;
    const [, j, ...rest] = line.flatMap((l, k) => l === name ? [k] : []), { len } = B[j];
    for (const k of rest) main.has.delete(k);
    main.has.set(j, (q, d) => d + 4 * Math.max(0, q[0] / len - up));
    parts.push({ has: new Map([[j, (q, d) => d + 6 * Math.max(0, up - q[0] / len)], ...rest.map(k => [k, null])]), step: spec.step });
  }
  // A hanging ear lies against the cheek in the same way: it starts as a small copy of the head round its root.
  if (spec.ear.hangs) B.forEach((b, j) => {
    if (b.name !== 'ear') return; main.has.delete(j);
    const o = local(B[headI].F, b.F[0]); parts.push({ has: new Map([[headI, (q, d) => d + 0.06 + 1.5 * Math.max(0, Math.hypot(...sub(q, o)) - 1.3)], [j, null]]), step: spec.step });
  });
  const dist = (part, j, p) => { const q = local(B[j].F, p), v = B[j].shape(...q), trim = part.has.get(j); return trim ? trim(q, v) : v; };
  // Different legs (a knee beside an elbow) stay apart too: the mesher sees a gap there, part.slot wide. Afterwards each point goes back
  // onto the surface of its own leg (own = its bones and weights), which closes the gap again.
  const apart = B.map((a, i) => B.map((b, j) => line[i] !== line[j] && line[i] && line[j] && !(a.name.endsWith('0') && b.name.endsWith('0'))));
  // The tail is one smooth tube along a curve: separate tapering pieces would show a ring at every joint. Returns [distance, blend width].
  const core = spline(spec.rest.tail, 90), runs = core.slice(1).map((b, i) => { const e = sub(b, core[i]); return [...core[i], ...e, e[0] ** 2 + e[1] ** 2 + e[2] ** 2]; }), tube = p => {
    let m = 1e9, u = 0;
    for (let i = 0; i < 90; i++) { const [a, b, c, d, e, f, l] = runs[i], x = p[0] - a, y = p[1] - b, z = p[2] - c, t = Math.min(1, Math.max(0, (x * d + y * e + z * f) / l)), v = (x - t * d) ** 2 + (y - t * e) ** 2 + (z - t * f) ** 2; if (v < m) { m = v; u = (i + t) / 90; } }
    return [Math.sqrt(m) - size.tail(u),0.02 + (k.tail - 0.02) * (1 - ease((u * (spec.rest.tail.length - 1) - 1) / 1.5))];
  };
  const surface = (part, p, own) => {
    const near = []; let low = 1e9, wall = -1e9, d = 1e9;
    for (const j of part.has.keys()) if (Math.hypot(...sub(p, B[j].F[0])) - B[j].len - 9 < Math.max(1, low + 4)) { const v = dist(part, j, p); near.push([j, v, 0]); low = Math.min(low, v); }
    if (own) for (const a of near) for (let q = 0; q < own.length; q += 2) { if (apart[own[q]][a[0]]) a[2] += 8 * own[q + 1]; }
    else if (part.slot && low < 3) for (const a of near) for (const b of near) if (apart[a[0]][b[0]] && a[1] <= b[1]) { b[2] += 4 * (b[1] - a[1]); wall = Math.max(wall, part.slot - (b[1] - a[1]) - 2 * (b[1] - low)); }
    let rear = 1e9; for (const [j, v, more] of near) if (line[j] === 'tail') rear = Math.min(rear, more); else d = smin(d, v + more, B[j].k);
    if (rear < 1e9) { const [v, w] = tube(p); d = smin(d, v + rear, w); }
    if (part.has.get(headI) === null) d = spec.carve(Math.max(d, wall), local(B[headI].F, p));
    return smax(d, -p[1], 0.25);                                       // flat soles: the animal stands on the floor
  };
  const whole = { has: new Map(B.map((_, j) => [j, null])) }, f = (x, y, z) => surface(whole, [x, y, z]), P = [], idx = [], from = [];
  for (const part of parts) {
    const spots = spec.spots.flatMap(s => [...part.has.keys()].filter(j => B[j].name.startsWith(s.bone) && !(s.bone === 'tail' && B[j + 1]?.name === 'tail')).map(j => ({ ...s, c: world(B[j].F, s.at) })));
    const push = spots.reduce((v, q) => v + (part === main && q.bone === 'paw' ? 0 : 0.43 * (q.m - 1) * q.r), 0), lo = [1e9, -2.5 - push * 0.3, 1e9], hi = [-1e9, -1e9, -1e9];       // push: focus moves points outward by up to this
    for (const j of part.has.keys()) for (const x of [0, B[j].len]) { const b = B[j], p = world(b.F, [x, 0, 0]), m = b.name === 'head' ? spec.headR : b.name.startsWith('trunk') || b.name === 'neck' ? spec.trunkR : spec.limbR; for (let q = 0; q < 3; q++) { if (q !== 1) lo[q] = Math.min(lo[q], p[q] - m - push); hi[q] = Math.max(hi[q], p[q] + m + push); } }
    const zoom = focus((x, y, z) => surface(part, [x, y, z]), spots), id = new Map();
    for (const q of solidMesh(zoom.g, lo, hi, part.step).skin) { if (!id.has(q)) { id.set(q, P.length); P.push(zoom.back(q)); from.push(part); } idx.push(id.get(q)); }
  }
  // The tail is thin, so it gets four triangles for every one; those at its root are cut in two or three, so nothing opens.
  const tail = P.map((p, i) => { const d = [...from[i].has.keys()].map(j => [dist(from[i], j, p), j]); return B[d.reduce((a, b) => b[0] < a[0] ? b : a)[1]].name === 'tail'; }), mid = new Map(), old = idx.splice(0);
  for (let i = 0; i < old.length; i += 3) {
    const v = [0, 1, 2].map(q => old[i + q]), m = v.map((a, q) => {
      const b = v[(q + 1) % 3], key = a < b ? a + '_' + b : b + '_' + a; if (!tail[a] || !tail[b]) return -1;
      if (!mid.has(key)) { mid.set(key, P.length); P.push(P[a].map((x, c) => (x + P[b][c]) / 2)); from.push(from[a]); }
      return mid.get(key);
    });
    const r = m.findIndex((x, q) => x >= 0 && m[(q + 2) % 3] < 0), at = q => (Math.max(0, r) + q) % 3, [a, b, c] = [0, 1, 2].map(q => v[at(q)]), ab = m[at(0)], bc = m[at(1)];
    if (r < 0) idx.push(...(m[0] < 0 ? v : [v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], ...m])); else idx.push(...(bc < 0 ? [a, ab, c, ab, b, c] : [ab, b, bc, a, ab, c, ab, bc, c]));
  }
  let n = P.length;
  const around = P.map(() => new Set()); for (let i = 0; i < idx.length; i += 3) for (let q = 0; q < 3; q++) around[idx[i + q]].add(idx[i + (q + 1) % 3]);
  // How much each bone moves each point, smoothed over the skin so joints bend softly.
  const kin = B.map((b, i) => B.map((o, j) => i === j || (b.name === 'tail' && o.name === 'tail' && Math.abs(i - j) < 4) || b.parent === j || o.parent === i || (b.parent >= 0 && o.parent === b.parent && /trunk|[FH]0/.test(b.name + o.name))));
  let W = P.map((p, i) => {
    const d = B.map((_, j) => from[i].has.has(j) ? dist(from[i], j, p) : 1e9), near = d.indexOf(Math.min(...d)); let sum = 0;
    const w = d.map((v, j) => { const x = kin[near][j] ? Math.exp(-(v - d[near]) / spec.soft) : 0; sum += x; return x; });
    return Float32Array.from(w, v => v / sum);
  });
  for (let r = 0; r < 8; r++) W = W.map((w, i) => { const s = Float32Array.from(w, v => v * 0.5), c = 0.5 / around[i].size; for (const o of around[i]) for (let j = 0; j < nb; j++) s[j] += W[o][j] * c; return s; });
  const list = W.map(w => { const l = []; w.forEach((v, j) => { if (v > 0.004) l.push(j, v); }); return l; }), skinOf = i => (x, y, z) => surface(from[i], [x, y, z], list[i]);
  // Spread the points evenly: each slides toward the middle of its neighbours and back onto the surface, so no triangle folds over.
  // The mesher cuts thin ends off flat, so the nearest point to the tip of each ear and of the tail is put on the tip and stays there.
  const tips = new Set(); let tailEnd;
  B.forEach((b, j) => {
    if (!(b.name === 'ear' && !spec.ear.hangs) && !(b.name === 'tail' && B[j + 1]?.name !== 'tail')) return;
    let a = 0, o = b.len + 3; for (let r = 0; r < 24; r++) { const x = (a + o) / 2; if (b.shape(x, 0, 0) < 0) a = x; else o = x; }
    const tip = world(b.F, [a, 0, 0]), far = P.map(p => Math.hypot(...sub(p, tip))), i = far.indexOf(Math.min(...far)); P[i] = tip; tips.add(i); if (b.name === 'tail') tailEnd = tip;
  });
  for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) {
    if (tips.has(i)) continue;
    const p = P[i], m = [0, 0, 0], own = skinOf(i); for (const o of around[i]) for (let q = 0; q < 3; q++) m[q] += P[o][q] / around[i].size;
    for (let q = 0; q < 3; q++) p[q] += (m[q] - p[q]) * 0.5;
    for (let z = 0; z < 2; z++) { const g = slope(own, p, 0.06), s = Math.max(-0.3, Math.min(0.3, own(...p) / Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2))); for (let q = 0; q < 3; q++) p[q] -= g[q] * s; }
  }
  // In a tight crease a triangle can still lie folded back: its corners then move to the middle of their neighbours, and take the mean
  // direction of the triangles round them, until it opens.
  const N = P.map((p, i) => unit(slope(skinOf(i), p, 0.12)));
  for (let r = 0; r < 12; r++) {
    const bad = new Set(), mean = P.map(() => [0, 0, 0]);
    for (let i = 0; i < idx.length; i += 3) {
      const v = [0, 1, 2].map(q => idx[i + q]), m = cross(sub(P[v[1]], P[v[0]]), sub(P[v[2]], P[v[0]])); let s = 0;
      for (const k of v) for (let q = 0; q < 3; q++) { s += m[q] * N[k][q]; mean[k][q] += m[q]; }
      if (s < 0) for (const k of v) bad.add(k);
    }
    if (!bad.size) break;
    for (const i of bad) { N[i] = unit(mean[i]); const p = [0, 0, 0]; for (const o of around[i]) for (let q = 0; q < 3; q++) p[q] += P[o][q] / around[i].size; P[i] = p; }
  }
  // A bushy tail: locks of hair that lie back along it and stand out a little; each is one triangle that moves and is coloured with the skin at its root.
  const bald = n, root = [];
  if (spec.brush) {
    const [count, long, from = 0, over = 9] = spec.brush, first = B.findIndex(b => b.name === 'tail'), roots = P.flatMap((_, i) => (i >= tail.length || tail[i]) && !tips.has(i) && W[i][0] < 0.02 && W[i].indexOf(Math.max(...W[i])) >= first + from ? [i] : []), r = () => ctx.rng() - 0.5;
    for (let h = 0; h < count; h++) {
      const i = roots[Math.floor(ctx.rng() * roots.length)], v = N[i], back = B[W[i].indexOf(Math.max(...W[i]))].F[1], side = unit(cross(v, back)), left = sub(tailEnd, P[i]), size = Math.max(0.05, Math.min(long * (0.7 + 0.6 * ctx.rng()), over + left[0] * back[0] + left[1] * back[1] + left[2] * back[2])), lean = [0.17 + 0.16 * r(), 0.4 * r()];
      const at = (b, s, o) => [0, 1, 2].map(q => P[i][q] + back[q] * b + side[q] * s + v[q] * o), m = unit([0, 1, 2].map(q => v[q] + 0.5 * r() * side[q] - 0.2 * back[q]));
      for (const p of [at(-0.2, 0.28, -0.06), at(size, lean[1] * size, lean[0] * size), at(-0.2, -0.28, -0.06)]) { p[1] = Math.max(0.25, p[1]); root[P.length] = i; idx.push(P.length); P.push(p); N.push(m); W.push(W[i]); list.push(list[i]); }
    }
    n = P.length;
  }
  const aC = new Float32Array(n * 3), aS = new Float32Array(n * 3), swell = P.map((p, i) => (W[i][2] + 0.6 * W[i][1]) * Math.min(1, p[1] / 3));       // a belly on the floor breathes upward only
  P.forEach((p, i) => {
    if (i >= bald) for (let a = 0; a < 3; a++) aC[3 * i + a] = aC[3 * root[i] + a];       // painted like the skin at its root
    else for (let q = 0; q < list[i].length; q += 2) { const j = list[i][q], c = world(canon[j].F, local(B[j].F, p)); for (let a = 0; a < 3; a++) aC[3 * i + a] += c[a] * list[i][q + 1]; }
    aS[3 * i] = i < bald ? 0.5 + 0.5 * openness(f, p) : (i - bald) % 3 === 1 ? 1 + 1.6 * ctx.rng() : 0.6;       // a lock: dark root, lighter tip
    if (i >= bald) aS[3 * i + 2] = -1; else B.forEach((b, j) => { if (b.name !== 'ear') return; aS[3 * i + 2] += W[i][j]; if (W[i][j] > 0.3) aS[3 * i + 1] = spec.ear.inside(...local(b.F, p)); });       // flags: skin inside the ear, ear (-1 = a lock of the tail)
  });
  const geo = keep(new THREE.BufferGeometry()), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), attr = (name, a, s) => geo.setAttribute(name, new THREE.BufferAttribute(a, s));
  attr('position', pos, 3); attr('normal', nor, 3); attr('aC', aC, 3); attr('aS', aS, 3); geo.setIndex(idx);
  const mat = keep(painted(ctx.mat.solid(ctx.color(spec.color), { rough: spec.rough ?? 0.8, rim: 0.22 }), spec.key, spec.coat)), group = new THREE.Group(), head = new THREE.Group(), skin = new THREE.Mesh(geo, mat);
  skin.name = 'skin'; head.name = 'head'; skin.frustumCulled = false; head.matrixAutoUpdate = false; group.add(skin, head);

  function update(t) {
    const G = bones(spec.at(t)), M = new Float32Array(nb * 12), puff = spec.breath(t);
    for (let j = 0; j < nb; j++) {                                      // the move of each bone from the rest pose: turn, then shift
      const a = B[j].F, b = G[j].F;
      for (let r = 0; r < 3; r++) { let s = b[0][r]; for (let c = 0; c < 3; c++) { const v = b[1][r] * a[1][c] + b[2][r] * a[2][c] + b[3][r] * a[3][c]; M[12 * j + 4 * r + c] = v; s -= v * a[0][c]; } M[12 * j + 4 * r + 3] = s; }
    }
    const m = new Float32Array(12);
    for (let i = 0; i < n; i++) {
      m.fill(0); const l = list[i], p = P[i], v = N[i], up = swell[i] * puff;
      for (let q = 0; q < l.length; q += 2) for (let c = 0; c < 12; c++) m[c] += M[12 * l[q] + c] * l[q + 1];
      const x = p[0] + v[0] * up, y = p[1] + v[1] * up, z = p[2] + v[2] * up, w = [0, 1, 2].map(r => m[4 * r] * v[0] + m[4 * r + 1] * v[1] + m[4 * r + 2] * v[2]), len = Math.hypot(...w) || 1;
      for (let r = 0; r < 3; r++) { pos[3 * i + r] = m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3]; nor[3 * i + r] = w[r] / len; }
    }
    const [o, X, Y, Z] = G[headI].F; head.matrix.set(X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2], 0, 0, 0, 1); head.matrixWorldNeedsUpdate = true;
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
  }
  update(0);
  return { group, head, mat, skin, stand: spec.stand.head.at, update };
}
