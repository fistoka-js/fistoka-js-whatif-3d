// coral: a staghorn coral, a brain coral, a sea fan, a table coral, or a small reef of all four on a rock. Stony corals' polyps reach out and sway (the fan is drawn without polyps); the colony can bleach white.
// Units: a colony is about 100 across; y = up from the sea floor (y 0), z = toward the viewer. Shapes are grown from a seeded random at build time.
// Sources. Wikipedia "Staghorn coral": thick upright branches like a stag's antlers, 1 to 3 inches thick, colonies up to 2 m high and wide, tissue light brown, beige, green,
//   blue or purple. "Brain coral": roughly ball-shaped, its surface grooved like a brain; tentacles out at night, wrapped over the grooves by day. "Gorgonia ventalina": a fan,
//   a lattice of linked branches lying flat in one plane, up to 1.5 m, set at right angles to the current, white, yellow or pale purple with main branches often purple,
//   polyps with eight tentacles. "Acropora hyacinthus": plate- or table-shaped colonies of thin branches in a lattice, strongly inclined branchlets, corallites often darker
//   than the branches. "Coral": polyps a few mm across; tentacles pulled in by day and spread at night to catch plankton; the colour comes from the algae (zooxanthellae).
//   "Coral bleaching": stressed corals lose their algae and turn lighter or completely white, the white skeleton showing.
// By eye, not sourced: every size and angle drawn, the colours (fan purple and staghorn beige are from the sources), the table's stalk, the rock, the polyps (drawn about
//   ten times too big so a viewer sees them) and their six tentacles on the stony corals, how fast things sway, the layout of the reef.

import * as THREE from 'three';
import { painted } from './lib/quadruped.js';
import { bumpy, tightBounds } from './lib/evenSkin.js';
import { sweep, merge } from './lib/sweep.js';
import { fbm } from './lib/noise.js';

export const meta = {
  name: 'coral',
  summary: 'Realistic coral: staghorn, brain, table, sea fan (polyps not drawn on it) or a small reef; can bleach white.',
  notes: 'Stands on the sea floor; best in "underwater". bleach 0 -> 1 turns the living colour to bare white skeleton. polyps 0 = tentacles pulled in (day), 1 = out feeding (night); this prop does not draw polyps on the sea fan, so it has no effect on it.',
  tags: ['nature', 'water', 'animal'],
  params: {
    color: { type: 'color', default: null, doc: 'living tissue colour (default: natural for each kind)' },
    kind: { type: 'enum', values: ['staghorn', 'brain', 'fan', 'table', 'reef'], default: 'staghorn', doc: 'reef = all four on a rock' },
  },
  ownColor: p => COLORS[p.kind === 'reef' ? 'staghorn' : p.kind],
  animatable: {
    bleach: { min: 0, max: 1, default: 0, doc: '0 = healthy colour, 1 = bleached white' },
    polyps: { min: 0, max: 1, default: 1, doc: '0 = tentacles pulled in, 1 = spread out and swaying; no effect on the fan' },
  },
};

const COLORS = { staghorn: '#c29467', brain: '#9c9a5c', fan: '#8c4ea0', table: '#9c855a' }, PARTS = ['staghorn', 'brain', 'fan', 'table', 'polyp'], TAU = 2 * Math.PI;
const clamp01 = k => Math.min(1, Math.max(0, k)), V = (...a) => new THREE.Vector3(...a);

// Paint: flag.x = part detail (brain: unused; table: 1 = underside), flag.y unused. Every part ends with the bleach: white skeleton over the colour.
const COAT = `
void coat(vec3 p, vec2 flag) {
  float grain = n3(p * 3.0), mid = n3(p * 0.3); gT = vec3(0.9 + 0.15 * mid + 0.06 * grain); gWet = 0.15;
#if PART == 0
  vec3 c = floor(p * 1.3), f = fract(p * 1.3) - 0.5 - 0.3 * (vec3(h31(c), h31(c + 7.0), h31(c + 3.0)) - 0.5); float cup = exp(-dot(f, f) / 0.03);
  gH += 0.18 * cup - 0.25 * exp(-dot(f, f) / 0.006); gT *= 1.0 - 0.12 * exp(-dot(f, f) / 0.008);              // corallites: little cups standing out of the branch
#elif PART == 1
  vec3 q = p * 0.11 + 3.0 * vec3(n3(p * 0.05 + 3.0), n3(p * 0.05 + 7.0), n3(p * 0.05 + 11.0)); float m = cos(6.2832 * 4.0 * (0.65 * n3(q) + 0.35 * n3(q * 2.03 + 5.0)));
  float ridge = smoothstep(-0.55, 0.55, m); gH += 1.3 * ridge; gT *= mix(0.6, 1.08, ridge);                                  // winding valleys between rounded walls
  lay(vec3(0.86, 0.84, 0.66) * (0.9 + 0.1 * grain), 0.45 * smoothstep(0.82, 0.97, m)); lay(vec3(0.2, 0.22, 0.12), 0.4 * smoothstep(-0.8, -0.97, m));
#elif PART == 2
  vec2 uv = p.xy / 2.3, c = floor(uv), f = fract(uv); float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), r = o + vec2(h31(vec3(c + o, 1.0)), h31(vec3(c + o, 2.0))) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  float e = sqrt(d2) - sqrt(d1), strand = 1.0 - smoothstep(0.1, 0.17, e); gA = max(flag.x, strand); gH += 0.5 * (1.0 - smoothstep(0.0, 0.17, e)); gT *= 1.0 + 0.2 * (1.0 - flag.x);   // a net of linked strands; branches (flag.x 1) solid
#elif PART == 3
  float under = step(0.9, flag.x), top = 1.0 - step(0.25, flag.x);                // flag.x: 0 top of the plate, 0.5 branchlets, 1 underside and stalk
  vec3 f = fract(p * 1.1) - 0.5; float dot2 = exp(-dot(f.xz, f.xz) / 0.02) * top; gT *= 1.0 - 0.3 * dot2; gH -= 0.2 * dot2;   // darker corallites between the branchlets
  float rib = abs(fract(atan(p.z, p.x) * 14.0 + 0.3 * n3(p * 0.2)) - 0.5); gH += under * 0.4 * smoothstep(0.35, 0.1, rib); gT *= (1.0 - 0.25 * under) * (1.0 + 0.1 * (1.0 - top - under));   // radial branches below
#elif PART == 4
  gT *= 1.3; lay(vec3(0.95, 0.92, 0.84), 0.25); gWet = 0.5;
#endif
  lay(vec3(0.95, 0.94, 0.9) * (0.88 + 0.1 * mid + 0.04 * grain), 0.94 * uBleach);
}`;

// Paint attributes: aC = where the pattern is read (the part's own unscaled place), aS = [shade, flag, 0].
function paint(g, shade) { const p = g.attributes.position, s = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) s.set(shade(p.getX(i), p.getY(i), p.getZ(i)), 3 * i); g.setAttribute('aC', p.clone()); g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); return g; }
// A closed surface of revolution with poles at k = 0 (top) and k = 1 (bottom): at(k, a) -> [x, y, z]; no seam, so normals are smooth.
function lathe(NK, NA, at) {
  const P = [at(0, 0)], idx = [], v = (i, j) => 1 + (i - 1) * NA + (j % NA);
  for (let i = 1; i < NK; i++) for (let j = 0; j < NA; j++) P.push(at(i / NK, j / NA * TAU));
  P.push(at(1, 0)); const last = P.length - 1;
  for (let j = 0; j < NA; j++) { idx.push(0, v(1, j + 1), v(1, j), last, v(NK - 1, j), v(NK - 1, j + 1)); for (let i = 1; i < NK - 1; i++) idx.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
  return g;
}
const tubeAlong = (pts, r0, r1, nSeg, nRad, round) => { const c = new THREE.CatmullRomCurve3(pts), s = sweep(THREE, nSeg, nRad, u => { const r = r0 + (r1 - r0) * u; return round && u > 0.7 ? r * Math.sqrt(Math.max(0, 1 - ((u - 0.7) / 0.3) ** 2)) : r; }); s.set(u => c.getPoint(u).toArray()); return s.geo; };
const perp = (n, rng) => { const a = Math.abs(n.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0), u = a.clone().cross(n).normalize(); return u.applyAxisAngle(n, rng() * TAU); };

// Each grower returns { parts: [{ geo, part }], spots: polyp places [{ p, n, s }], sway: (geo, t) bending, or none }. q < 1 = fewer triangles (in the reef).
function staghorn(rng, q) {
  const geos = [], spots = [];
  function grow(p, d, r, depth) {
    const L = (9 + 5 * rng()) * (depth ? 1 : 1.4), bend = perp(d, rng).multiplyScalar(0.12 * L), mid = p.clone().addScaledVector(d, L / 2).add(bend), end = p.clone().addScaledVector(d, L).addScaledVector(bend, 1.4);
    const last = depth >= 3 || r < 0.9, r1 = r * 0.88; geos.push(tubeAlong([p, mid, end], r, last ? r1 * 0.9 : r1, last ? 6 : 4, q < 1 ? 6 : 7, last));
    for (let i = 0; i < (q < 1 ? 1 : 2); i++) { const u = 0.25 + 0.5 * rng(), at = new THREE.CatmullRomCurve3([p, mid, end]).getPoint(u), n = perp(d, rng); spots.push({ p: at.addScaledVector(n, r * 0.95), n, s: 1 }); }
    if (last) { spots.push({ p: end.clone(), n: end.clone().sub(mid).normalize(), s: 1.1 }); return; }
    const nd = end.clone().sub(mid).normalize(), back = end.clone().addScaledVector(nd, -r1), keep = nd.clone().applyAxisAngle(perp(nd, rng), 0.15 + 0.2 * rng()); keep.y = Math.max(keep.y, 0.3); keep.normalize();
    grow(back, keep, r1, depth + 1);
    if (rng() < 0.88) { const side = nd.clone().applyAxisAngle(perp(nd, rng), 0.5 + 0.3 * rng()); side.y = Math.max(side.y, 0.35); grow(back, side.normalize(), r1 * 0.92, depth + 1); }
  }
  const n0 = q < 1 ? 4 : 8;                                                      // a thicket: stems from a small patch, leaning out a little, forking like antlers
  for (let i = 0; i < n0; i++) { const a = (i + 0.5 * rng()) / n0 * TAU, tilt = (i % 3 ? 0.3 : 0.05) + 0.35 * rng(), d = V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)); grow(V(7 * Math.cos(a) * rng(), -1.5, 7 * Math.sin(a) * rng()), d, 2.5, 0); }
  return { parts: [{ geo: paint(merge(THREE, geos), (x, y) => [0.6 + 0.4 * clamp01(y / 50), 0, 0]), part: 0 }], spots };
}
function brain(rng, q) {
  const R = 50, seed = Math.floor(rng() * 1000), geo = lathe(q < 1 ? 22 : 34, q < 1 ? 48 : 76, (k, a) => {
    const th = k * Math.PI, d = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)], r = R * (1 + 0.1 * (fbm(seed, d[0] * 1.6 + 5, d[1] * 1.6, d[2] * 1.6, 3) - 0.5)), y = d[1] * r;
    return [d[0] * r, y < 0 ? y * 0.12 : y * 0.78, d[2] * r];                         // a dome; the underside is pressed flat on the floor
  });
  geo.translate(0, 2, 0); const P = geo.attributes.position, N = geo.attributes.normal, spots = [];
  for (let i = 0; i < P.count; i++) if (P.getY(i) > 6 && rng() < (q < 1 ? 0.05 : 0.07)) spots.push({ p: V(P.getX(i), P.getY(i), P.getZ(i)), n: V(N.getX(i), N.getY(i), N.getZ(i)), s: 0.9 });
  return { parts: [{ geo: paint(geo, (x, y) => [0.7 + 0.3 * clamp01(y / 30), 0, 0]), part: 1 }], spots };
}
function fan(rng, q) {
  const H = 100, out = (x, y) => { const dx = x, dy = y - 50, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return r < 47 + 4 * Math.sin(5 * a + 1) + 3 * Math.sin(9 * a) && Math.abs(x) < 2.2 * y - 4; };      // round, narrowing to the trunk
  const st = q < 1 ? 3.6 : 2.6, n = Math.ceil(100 / st), P = [], idx = [], id = new Map();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -50 + i * st, y = 2 + j * st * 0.98; id.set(j * 1000 + i, P.length); P.push([x, y, 0]); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -50 + (i + 0.5) * st, y = 2 + (j + 0.5) * st * 0.98; if (!out(x, y)) continue; const a = id.get(j * 1000 + i), b = id.get(j * 1000 + i + 1), c = id.get((j + 1) * 1000 + i), d = id.get((j + 1) * 1000 + i + 1); idx.push(a, b, c, b, d, c); }
  const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3)); sheet.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.length * 3).map((_, i) => i % 3 === 2 ? 1 : 0), 3)); sheet.setIndex(idx);
  const geos = [{ geo: paint(sheet, () => [0.95, 0, 0]), part: 2 }];
  // main branches: from a short trunk out across the fan, forking once or twice; they lie in the fan's plane
  const top = V(0, 9, 0), sticks = [tubeAlong([V(0, -1, 0), V(0.5, 4, 0), top], 2.4, 1.9, 4, 7, false)];
  const NB = q < 1 ? 5 : 7;
  for (let b = 0; b < NB; b++) {
    const a = Math.PI * (0.12 + 0.76 * (b + 0.5) / NB) + 0.08 * (rng() - 0.5), e = V(44 * Math.cos(a), 50 + 44 * Math.sin(a) - 4, 0), mid = top.clone().lerp(e, 0.45).add(V(3 * (rng() - 0.5), 3 * (rng() - 0.5), 0.6 * (rng() - 0.5)));
    sticks.push(tubeAlong([top, mid, e], 1.6, 0.5, 8, 6, true));
    for (const s of [-1, 1]) if (rng() < 0.85) { const f = top.clone().lerp(mid, 0.4 + 0.5 * rng()).lerp(e, 0.3), g = f.clone().add(e.clone().sub(f).applyAxisAngle(V(0, 0, 1), s * (0.25 + 0.2 * rng())).multiplyScalar(0.8)); sticks.push(tubeAlong([f, f.clone().lerp(g, 0.5).add(V(0, 0, 0.4 * (rng() - 0.5))), g], 1, 0.35, 6, 5, true)); }
  }
  geos.push({ geo: paint(merge(THREE, sticks), () => [0.9, 1, 0]), part: 2 });
  // it bends to and fro across its face in the current (z); more the higher up
  const sway = (geo, rest, t, s, y0) => { const p = geo.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const y = Math.max(0, rest[i + 1] - y0) / (H * s); p[i + 2] = rest[i + 2] + s * (4.5 * y * y * Math.sin(TAU * t / 4.2 - 1.2 * y) + 1.2 * y * Math.sin(TAU * t / 2.3 + rest[i] * 0.05 / s)); } geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere(); };
  return { parts: geos, spots: [], sway };
}
function table(rng, q) {
  const Ht = 30, seed = Math.floor(rng() * 1000), R = a => 50 * (1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(7 * a + 2) + 0.05 * (fbm(seed, Math.cos(a) * 2, Math.sin(a) * 2, 0, 3) - 0.5));
  // the plate: a slightly domed top, thinning to a rounded rim, flat below; k runs from the top centre out over the rim and back under
  const plate = lathe(q < 1 ? 22 : 28, q < 1 ? 44 : 60, (k, a) => {
    const top = k < 0.46, rim = k >= 0.46 && k <= 0.54, s = top ? k / 0.46 : rim ? 1 : (1 - k) / 0.46, w = rim ? Math.sin((k - 0.46) / 0.08 * Math.PI) : 0, r = R(a) * (s * (rim ? 1 : 0.985) + (rim ? 0.012 * w : 0)), y = Ht + (top ? 3.2 - 1.6 * s * s : rim ? 1.6 - 1.9 * (k - 0.46) / 0.08 : -0.3 - 1.2 * (1 - s));
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
  const parts = [{ geo: paint(plate, (x, y) => y < Ht + 1 ? [0.6, 1, 0] : [1, 0, 0]), part: 3 }], spots = [];
  parts.push({ geo: paint(tubeAlong([V(0, -1, 0), V(1, Ht * 0.5, 0.5), V(0, Ht - 1, 0)], 7, 4.5, 5, 10, false), () => [0.55, 0.5, 0]), part: 3 });
  const NB = q < 1 ? 70 : 330, nubs = [];                                       // short upturned branchlets over the top, spread evenly (sunflower spiral), leaning outward
  for (let i = 0; i < NB; i++) {
    const a = i * 2.39996, f = Math.sqrt((i + 0.5) / NB) * 0.95, r = R(a) * f, p = V(r * Math.cos(a), Ht + 3.2 - 1.6 * f * f - 0.4, r * Math.sin(a)), d = V(Math.cos(a) * 0.9 * f, 1, Math.sin(a) * 0.9 * f).normalize(), L = 1.6 + 1.2 * rng();
    nubs.push(tubeAlong([p, p.clone().addScaledVector(d, L / 2), p.clone().addScaledVector(d, L)], 0.85, 0.65, 3, 4, true)); if (i % 3 === 1) spots.push({ p: p.clone().addScaledVector(d, L + 0.1), n: d, s: 0.8 });
  }
  parts.push({ geo: paint(merge(THREE, nubs), () => [1, 0.5, 0]), part: 3 });
  return { parts, spots };
}
const GROW = { staghorn, brain, fan, table };

export function build(params, ctx) {
  const kind = GROW[params.kind] || params.kind === 'reef' ? params.kind : 'staghorn', made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group(), uBleach = { value: 0 };
  const mats = {}, matOf = part => mats[part] || (mats[part] = keep(bumpy(painted(ctx.mat.solid(ctx.color(part === 'polyp' ? '#ecdfc6' : params.color || COLORS[part]), { rough: 0.75, rim: 0.2, main: part !== 'polyp' }), 'coral-' + part, `#define PART ${PARTS.indexOf(part)}\n` + COAT, { uBleach }), 'coral-' + part)));
  const onRock = (x, z) => [x, 13 * Math.sqrt(Math.max(0, 1 - (x / 46) ** 2 - (z / 34) ** 2)) - 2.5, z];          // set into the top of the rock
  const pieces = kind === 'reef' ? [['fan', 0.7, onRock(2, -18), 0.1], ['table', 0.45, onRock(-26, -2), 0.5], ['staghorn', 0.55, onRock(24, 2), -0.4], ['brain', 0.4, onRock(-4, 16), 0]] : [[kind, 1, [0, 0, 0], 0]];
  const swayers = [], spots = [];
  for (const [name, s, at, turn] of pieces) {
    const rng = ctx.rng, got = GROW[name](rng, kind === 'reef' ? 0.6 : 1), m = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(s, s, s));
    for (const { geo } of got.parts) { geo.applyMatrix4(m); const mesh = new THREE.Mesh(keep(geo), matOf(name)); mesh.name = name; group.add(mesh); if (got.sway) swayers.push({ geo, rest: geo.attributes.position.array.slice(), sway: got.sway, s, y0: at[1] }); }
    for (const [i, sp] of got.spots.entries()) if (kind !== 'reef' || i % 2) spots.push({ p: sp.p.applyMatrix4(m), n: sp.n.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)), s: sp.s * Math.max(0.6, s) });
  }
  if (kind === 'fan') for (const m of group.children) { m.material.side = THREE.DoubleSide; m.material.alphaTest = 0.5; }
  else if (mats.fan) { mats.fan.side = THREE.DoubleSide; mats.fan.alphaTest = 0.5; }
  if (kind === 'reef') {                                                         // the rock they grow on
    const seed = Math.floor(ctx.rng() * 1000), rock = lathe(18, 40, (k, a) => { const th = k * Math.PI, d = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)], r = 1 + 0.35 * (fbm(seed, d[0] * 2 + 3, d[1] * 2, d[2] * 2, 3) - 0.5); return [d[0] * r * 46, Math.max(-0.5, d[1] * r * 13), d[2] * r * 34]; });
    const m = new THREE.Mesh(keep(paint(rock, () => [0.8, 0, 0])), keep(ctx.mat.solid(0x6e675c, { rough: 0.95, rim: 0.15, main: false }))); m.name = 'rock'; group.add(m);
  }
  // Polyps: six tentacles round a mouth, each a thin cone; they lengthen with "polyps" and their tips sway in the current.
  const NT = 6, pos = new Float32Array(spots.length * NT * 4 * 3), idx = [], tent = [];
  spots.forEach((sp, i) => { const u = perp(sp.n, ctx.rng), w = sp.n.clone().cross(u), ph = ctx.rng() * TAU; for (let k = 0; k < NT; k++) { const a = k / NT * TAU, d = sp.n.clone().multiplyScalar(0.9).addScaledVector(u, 0.75 * Math.cos(a)).addScaledVector(w, 0.75 * Math.sin(a)).normalize(), b = (i * NT + k) * 4; const tu = u.clone().multiplyScalar(-Math.sin(a)).addScaledVector(w, Math.cos(a)); tent.push({ base: sp.p, d, u: tu, v: d.clone().cross(tu), s: sp.s, ph: ph + k * 0.7 }); idx.push(b, b + 1, b + 3, b + 1, b + 2, b + 3, b + 2, b, b + 3); } });
  const pg = keep(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setIndex(idx); paint(pg, () => [1, 0, 0]);
  if (spots.length) { const polypMesh = new THREE.Mesh(pg, matOf('polyp')); polypMesh.name = 'polyps'; polypMesh.frustumCulled = false; group.add(polypMesh); }
  const tip = new THREE.Vector3(), cur = V(1, 0, 0.5).normalize();
  function update(t, state) {
    const e = clamp01(state?.params?.polyps ?? params.polyps ?? 1); uBleach.value = clamp01(state?.params?.bleach ?? params.bleach ?? 0);
    for (const { geo, rest, sway, s, y0 } of swayers) sway(geo, rest, t, s, y0);
    tent.forEach((T, j) => {
      const L = 1.3 * T.s * e, r = 0.16 * T.s * (0.3 + 0.7 * e), o = j * 12; tip.copy(T.base).addScaledVector(T.d, L).addScaledVector(cur, 0.45 * L * Math.sin(TAU * t / 2.6 + T.ph));
      for (let c = 0; c < 3; c++) { const a = c / 3 * TAU, ca = r * Math.cos(a), sa = r * Math.sin(a); pos[o + 3 * c] = T.base.x + ca * T.u.x + sa * T.v.x; pos[o + 3 * c + 1] = T.base.y + ca * T.u.y + sa * T.v.y; pos[o + 3 * c + 2] = T.base.z + ca * T.u.z + sa * T.v.z; }
      pos[o + 9] = tip.x; pos[o + 10] = tip.y; pos[o + 11] = tip.z;
    });
    pg.attributes.position.needsUpdate = true; pg.computeVertexNormals(); pg.computeBoundingSphere();
  }
  const holder = new THREE.Group(); holder.add(group);
  const bounds = tightBounds(holder, t => update(t, { params: { polyps: 1 } }), Array.from({ length: 12 }, (_, i) => i * 0.37), 0.3);
  return {
    object: holder, bounds, update,
    // The engine sends meta.ownColor when no colour is set; then every part keeps its own natural colour (the reef is several colours).
    setColor(hex) { const own = !params.color && hex === ctx.color(meta.ownColor(params)); for (const o of group.children) if (COLORS[o.name]) ctx.mat.setColor(o, own ? ctx.color(COLORS[o.name]) : hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
