// Prop: snowflake. One snow crystal, chunky enough to read at phone size: six arms or six sides, or a hexagonal column.
// Exports: meta, build(params, ctx), KINDS. Every part is one six-sided prism (stretched into a pointed branch, flattened into a plate,
// or long as a column), drawn as one InstancedMesh, so the crystal can grow smoothly: "growth" 0 = a tiny hexagonal seed (by eye).
// Sources. Six-fold symmetry from the hexagonal crystal of ice; few real flakes are perfectly even: Wikipedia "Snowflake".
// Shape by temperature and moisture (Nakaya diagram, Wikipedia "Snowflake"): 0 to -3.5 C plates; -3.5 to -10 C prisms (columns), needles
// when wetter; -10 to -22 C plates, sectored plates and dendrites when wetter; -22 to -40 C plates or columns. Near -2 C thin plates,
// near -6 C slender columns, near -15 C large thin plates: snowcrystals.com, "Snowflake morphology" (K. Libbrecht).
// Stellar dendrites, stellar plates, capped columns ("two wheels on an axle"): snowcrystals.com, "Field guide to snowflakes".
// Falling: dendrites settle at about 1 m/s and fall flat side down when steady; they sway at about 2 to 2.6 Hz, swing and glide,
// some turn as they glide: Li, Guala, Hong, "Field investigation of 3D snow settling dynamics under weak atmospheric turbulence",
// arXiv 2406.08737 (citing Kajikawa). Here the sway is slowed for a close-up (by eye),
// and the flake faces the camera so the star reads; the show's move action does the falling.
// By eye: side branches at 60 degrees to their arm and arms from the corners of the seed, thickness of every part, branch spacing
// and lengths, ridges, the column's proportions and turn, the growth order, sway size and periods, the colour and its slight glow.

import * as THREE from 'three';

export const meta = {
  name: 'snowflake',
  summary: 'One six-sided snow crystal: star (dendrite), plates, column or needle; grows from a tiny hexagon and sways.',
  notes: 'Kind follows the cloud temperature (Nakaya): stellar_dendrite and sectored_plate near -15 C, hex_plate near -2 C, column and needle near -6 C.',
  tags: ['weather', 'winter', 'ice', 'snow', 'crystal', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#5b9be8', doc: 'ice colour (the default mid blue shows on dark and pale skies; very pale colours fade into a day sky)' },
    kind: { type: 'enum', values: ['stellar_dendrite', 'stellar_plate', 'sectored_plate', 'hex_plate', 'column', 'needle', 'capped_column'], default: 'stellar_dendrite', doc: 'crystal shape' },
  },
  animatable: {
    growth: { min: 0, max: 1, default: 1, doc: '0 = a tiny hexagonal seed, 1 = fully grown' },
    flutter: { min: 0, max: 1, default: 0.5, doc: 'how much it sways and turns, as when falling' },
  },
};

const TH = 0.034, clamp = v => Math.min(1, Math.max(0, v));
// A part: centre x, y, z, turn in its plane, half-length, half-width (across the flats), thickness, column (lies along x), shade (times the colour).
const part = (out, x, y, z, a, sx, sy, sz, col = 0, shade = 1) => { if (sx > 1e-4 && sy > 1e-4) out.push([x, y, z, a, sx, sy, sz, col, shade]); };
const hex = (out, x, y, R, th, a = 0, z = 0, shade = 1) => part(out, x, y, z, a, R, R, th, 0, shade);
// A pointed branch from (x, y) in direction a, as long as len, half as wide as w.
const bar = (out, x, y, a, len, w, th, z = 0, shade = 1) => part(out, x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, z, a, len / 2, w / 0.866, th, 0, shade);
const room = s => (-s + Math.sqrt(4 * 0.49 * 0.49 - 3 * s * s)) / 2;   // longest 60-degree branch from s that still ends inside radius 0.49
const six = (out, arm) => { for (let k = 0; k < 6; k++) arm(k * Math.PI / 3, k); };
const rot = (a, r, t) => [Math.cos(a) * r - Math.sin(a) * t, Math.sin(a) * r + Math.cos(a) * t];

export const KINDS = {
  stellar_dendrite(g, out, jit) {
    const tip = 0.04 + 0.45 * g, w = 0.013 + 0.012 * g;
    hex(out, 0, 0, Math.min(0.085, 0.035 + 0.5 * g), TH * 1.2);
    six(out, (a, k) => {
      bar(out, 0, 0, a, tip, w, TH); bar(out, 0, 0, a, tip * 0.96, w * 0.35, TH * 1.9);   // arm and its middle ridge
      for (let j = 0; j < 6; j++) {
        const s = 0.13 + j * 0.054, L = Math.min(room(s), 0.22 * (1 - ((s - 0.27) / 0.2) ** 2) * jit[k * 8 + j], 0.85 * (tip - s - 0.03));
        for (const side of [-1, 1]) {
          const b = a + side * Math.PI / 3, [x, y] = rot(a, s, 0); bar(out, x, y, b, L, w * 0.6, TH * 0.9);
          if (L > 0.1) for (const u of [0.35, 0.65]) { const [tx, ty] = [x + Math.cos(b) * L * u, y + Math.sin(b) * L * u]; bar(out, tx, ty, a, Math.min(0.3 * L * (1 - u), 0.05), w * 0.4, TH * 0.8); }
        }
      }
    });
  },
  stellar_plate(g, out) {
    const tip = 0.04 + 0.45 * g, w = 0.016 + 0.014 * g, s0 = 0.22;
    hex(out, 0, 0, Math.min(0.13, 0.035 + 0.4 * g), TH); hex(out, 0, 0, Math.min(0.06, 0.02 + 0.2 * g), TH * 1.6);
    six(out, a => {
      bar(out, 0, 0, a, tip, w, TH); bar(out, 0, 0, a, tip * 0.97, w * 0.35, TH * 1.8);
      if (tip > s0) { const h = (tip - s0) / 2, [x, y] = rot(a, s0 + h, 0); part(out, x, y, 0, a, h, Math.min(0.1, h * 1.5), TH * 0.9); }
    });
  },
  sectored_plate(g, out) {
    const R = 0.04 + 0.45 * g;
    // darker plate and near-white ridges: seen face on, raised parts shade like the plate, so only colour shows them
    hex(out, 0, 0, R, TH * 0.8, 0, 0, 0.55); hex(out, 0, 0, R * 0.2, TH * 1.8, 0, 0, 1.8);
    six(out, a => {
      bar(out, 0, 0, a, R * 0.99, 0.014 + 0.016 * g, TH * 1.7, 0, 1.8);   // the ribs between sectors
      for (const f of [0.58, 0.9]) { const [x, y] = rot(a, R * f, 0); bar(out, x, y, a + 2 * Math.PI / 3, R * f, 0.006 + 0.006 * g, TH * 1.4, 0, 1.4); }
    });
  },
  hex_plate(g, out) {
    const R = 0.04 + 0.45 * g;
    // rings within rings, bright and dark in turn (no spokes, unlike sectored_plate); each step stands a little higher
    [[1, 1.8], [0.86, 0.55], [0.6, 1.6], [0.46, 0.55], [0.18, 1.8]].forEach(([r, shade], i) => hex(out, 0, 0, R * r, TH * (1.2 + 0.17 * i), 0, 0, shade));
  },
  column(g, out) { const L = 0.08 + 0.86 * g, r = 0.05 + 0.12 * g; part(out, 0, 0, 0, 0, r, r, L, 1); },
  needle(g, out) { const L = 0.1 + 0.89 * g, r = 0.022 + 0.02 * g; part(out, 0, 0, 0, 0, r, r, L, 1); },
  capped_column(g, out) {
    const c = clamp(g / 0.5), p = clamp((g - 0.4) / 0.6), L = 0.05 + 0.25 * c, r = 0.04 + 0.06 * c, R = 0.02 + 0.452 * p;
    part(out, 0, 0, 0, 0, r, r, L, 1);
    for (const e of [-1, 1]) { part(out, e * (L / 2 + 0.008), 0, 0, 0, R, R, TH * 0.9, 1); if (p > 0) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; part(out, e * (L / 2 + 0.012), Math.sin(a) * R * 0.48, -Math.cos(a) * R * 0.48, a, R * 0.48, 0.008 / 0.866, TH * 1.2, 1); } }
  },
};

export function build(params, ctx) {
  const kind = KINDS[params.kind] ? params.kind : meta.params.kind.default, jit = Array.from({ length: 48 }, () => 0.93 + 0.14 * ctx.rng());   // arms a few % unequal
  const pieces = g => { const out = []; KINDS[kind](g, out, jit); return out; };
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);   // six-sided prism: corners on +-x, thickness along z
  const mat = ctx.mat.solid(ctx.color(params.color), { rough: 0.22, flat: true, rim: 0.45, emissive: 0.2 });   // a little own light so it stays bright under a night sky (by eye)
  const full = pieces(1), mesh = new THREE.InstancedMesh(geo, mat, full.length); mesh.name = 'crystal'; mesh.frustumCulled = false;
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body); body.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const set = g => {
    const list = pieces(clamp(g)); mesh.count = list.length;
    list.forEach(([x, y, z, a, sx, sy, sz, col, shade], i) => { e.set(0, col ? Math.PI / 2 : 0, a); mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e), s.set(sx, sy, sz))); mesh.setColorAt(i, c.setScalar(shade)); });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  };
  // Columns are turned a little so their six-sided ends show (by eye); plates face the camera.
  const tall = /column|needle/.test(kind), base = tall ? [0.32, -0.6] : [0, 0];
  const pose = (t, g, f) => {
    set(g); const A = 0.38 * clamp(f);
    body.rotation.set(base[0] + A * Math.sin(t * 2 * Math.PI / 5.3), base[1] + 0.8 * A * Math.sin(t * 2 * Math.PI / 7.1 + 1), A * Math.sin(t * 2 * Math.PI / 13), 'XYZ');   // rocks, not spins: flutter times t would whip round when flutter changes late
  };
  // Every corner stays within this radius of the middle, so a fixed box holds the crystal at any growth and turn.
  const v = new THREE.Vector3(), P = geo.attributes.position; let reach = 0;
  set(1); for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); for (let k = 0; k < P.count; k++) reach = Math.max(reach, v.fromBufferAttribute(P, k).applyMatrix4(m).length()); }
  pose(0, meta.animatable.growth.default, meta.animatable.flutter.default);
  return {
    object, bounds: new THREE.Box3(new THREE.Vector3(-reach, -reach, -reach), new THREE.Vector3(reach, reach, reach)),
    update(t, state) { const a = state?.params || {}; pose(t, a.growth ?? meta.animatable.growth.default, a.flutter ?? meta.animatable.flutter.default); },
    dispose() { geo.dispose(); mat.dispose(); mesh.dispose?.(); },
  };
}
