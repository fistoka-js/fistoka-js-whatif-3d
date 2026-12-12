// Prop: lungs. A pair of lungs seen from the front: the right lung (viewer's left) has three lobes, the left lung two
// lobes and a notch for the heart. The tissue is see-through, so the airway tree shows inside: the trachea with its
// C-shaped cartilage rings splits into two bronchi, which branch again and again into each lobe.
// Exports: meta, build(params, ctx). "breath" (0 = breathed out, 1 = full breath in) plus a slow idle breath, pure in t.

import * as THREE from 'three';
import { tube, merge } from './lib/sweep.js';
import { fbm, smoothstep } from './lib/noise.js';

export const meta = {
  name: 'lungs',
  summary: 'A pair of see-through lungs with the branching airway (trachea, bronchi) inside. Animate "breath" to inhale and exhale.',
  notes: 'Trachea on top. They always breathe a little; breath 0 = breathed out, 1 = deep breath in (bind it to a dial).',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#f08c9a', doc: 'lung tissue colour' },
  },
  animatable: {
    breath: { min: 0, max: 1, default: 0.4, doc: 'how full the lungs are: 0 breathed out, 1 a deep breath in' },
  },
};

const CY = -0.05, H = 0.42, TOP = CY + H;
const taper = y => 0.42 + 0.58 * Math.pow((1 - y) / 2, 0.55);       // y = -1 (base) .. 1 (apex): narrow at the top

// A point of one lung (side -1 = right lung at x < 0, +1 = left lung), from a unit-sphere direction (x lateral, y up, z front).
function lungPoint(x, y, z, side, out) {
  const t = taper(y);
  let lx = x * 0.2 * t * (x < 0 ? 0.55 : 1), ly = y * H, lz = z * 0.19 * t;
  ly = Math.max(ly, -H + 0.08 * (1 - Math.min(1, (lx / 0.2) ** 2 + (lz / 0.19) ** 2)));      // the base is hollowed by the diaphragm
  if (side > 0) lx += 0.07 * Math.max(0, -x) * Math.max(0, z) * Math.exp(-(((ly + 0.12) / 0.15) ** 2));  // cardiac notch
  // Fissures: shallow grooves between the lobes. Oblique: high at the back to low at the front. Horizontal: right lung only.
  const o = ly + 0.1 + 1.16 * lz;
  let g = Math.exp(-((o / 0.022) ** 2));
  if (side < 0) g = Math.max(g, Math.exp(-((ly / 0.02) ** 2)) * smoothstep(-0.09, -0.05, lz) * (o > 0 ? 1 : 0) * smoothstep(-0.2, 0.2, x + 0.6));
  const k = 1 - 0.13 * g + 0.035 * (fbm(side > 0 ? 3 : 4, x * 3, y * 3, z * 3, 3) - 0.5);
  return out.set(side * (0.26 + lx * k), CY + ly * k, lz * k);
}
// Roughly inside the lung (for the airway tree).
const inside = (p, side) => {
  const y = (p.y - CY) / H, t = taper(Math.max(-1, Math.min(1, y))), lx = side * p.x - 0.26;
  return (lx / (0.2 * t * (lx < 0 ? 0.55 : 1))) ** 2 + y * y + (p.z / (0.19 * t)) ** 2 < 0.75;
};

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group();
  const lungMat = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.6, rim: 0.55, transparent: true, opacity: 0.55 }));
  lungMat.depthWrite = false;
  const cart = keep(ctx.mat.solid(0xf3e6d6, { rough: 0.5, rim: 0.3, main: false }));
  const pinkTube = keep(ctx.mat.solid(0xe2a7a4, { rough: 0.5, rim: 0.3, main: false }));

  // Trachea with C-shaped cartilage rings (open at the back), splitting into the two main bronchi.
  const trachea = keep(merge(THREE, [tube(THREE, [[0, 0.52, -0.01], [0, 0.33, 0], [0, 0.15, 0]], 0.032, 0.03, 10, 12)]));
  group.add(new THREE.Mesh(trachea, pinkTube));
  // Close the cut top (the tube is open): a dark lining disc facing up, with a rim ring, so you cannot see through it from above.
  const lumen = keep(ctx.mat.solid(0x8e4a4a, { rough: 0.8, main: false }));
  const topCap = new THREE.Mesh(keep(new THREE.CircleGeometry(0.031, 18)), lumen);
  topCap.rotation.x = -Math.PI / 2; topCap.position.set(0, 0.52, -0.01); group.add(topCap);
  const topRing = new THREE.Mesh(keep(new THREE.TorusGeometry(0.032, 0.005, 6, 18)), pinkTube);
  topRing.rotation.x = Math.PI / 2; topRing.position.copy(topCap.position); group.add(topRing);
  const rings = [];
  for (let i = 0; i < 9; i++) {
    const r = new THREE.TorusGeometry(0.034, 0.0065, 5, 18, Math.PI * 1.6);
    r.rotateZ(-Math.PI * 0.3); r.rotateX(Math.PI / 2); r.translate(0, 0.19 + i * 0.036, 0);   // arc round the front, gap at the back (-z)
    rings.push(r);
  }
  group.add(new THREE.Mesh(keep(merge(THREE, rings)), cart));

  const rng = ctx.rng, lungs = [];
  const v = new THREE.Vector3();
  for (const side of [-1, 1]) {
    const holder = new THREE.Group(), geo = keep(new THREE.SphereGeometry(1, 48, 36)), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { lungPoint(side * pos.getX(i), pos.getY(i), pos.getZ(i), side, v); pos.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    const lung = new THREE.Mesh(geo, lungMat); lung.renderOrder = 2;
    holder.add(lung);

    // The airway tree: main bronchus to the lung root, then lobar bronchi, each branching four more times.
    const parts = [], hilum = new THREE.Vector3(side * 0.17, side < 0 ? 0.03 : 0.06, 0);
    parts.push(tube(THREE, [[0, 0.16, 0], [side * 0.07, side < 0 ? 0.1 : 0.12, 0], hilum.toArray()], 0.024, 0.02, 8, 8));
    const grow = (from, dir, len, r, depth, twist) => {
      let to = from.clone().addScaledVector(dir, len);
      for (let k = 0; k < 3 && !inside(to, side); k++) { len *= 0.6; to = from.clone().addScaledVector(dir, len); }
      if (!inside(to, side)) return;
      const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(len * 0.12));
      parts.push(tube(THREE, [from.toArray(), mid.toArray(), to.toArray()], r, r * 0.8, depth > 1 ? 5 : 3, depth > 1 ? 6 : 4));   // thin twigs need fewer sides
      if (depth === 0) return;
      // Two children, splitting in a plane turned a quarter turn from the parent's split (as real airways branch).
      const axis = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), twist).cross(dir).normalize();
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      for (const s of [-1, 1]) {
        const d = dir.clone().applyAxisAngle(axis, s * (0.45 + 0.25 * rng())).normalize();
        grow(to, d, len * (0.72 + 0.1 * rng()), r * 0.7, depth - 1, twist + Math.PI / 2);
      }
    };
    const lobes = side < 0 ? [[0.6, 1, -0.1], [0.8, -0.3, 0.6], [0.4, -1, -0.3]] : [[0.5, 1, -0.1], [0.5, -1, 0.05]];
    for (const d of lobes) grow(hilum, new THREE.Vector3(side * d[0], d[1], d[2]).normalize(), 0.12, 0.016, 4, rng() * Math.PI);
    holder.add(new THREE.Mesh(keep(merge(THREE, parts)), cart));
    group.add(holder); lungs.push(holder);
  }

  // Inflating: each lung grows wider and longer from its top (the diaphragm pulls the base down).
  const pose = f => {
    for (const h of lungs) {
      const sy = 1 + 0.07 * f, sx = 1 + 0.06 * f;
      h.scale.set(sx, sy, sx); h.position.y = TOP * (1 - sy);
    }
  };
  pose(1); group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  pose(0);
  return {
    object: group,
    bounds,
    update(t, state) {
      const b = state.params.breath ?? 0.4;
      pose(0.85 * b + 0.15 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 4.5)));
    },
    dispose() { for (const x of made) x.dispose(); },
  };
}
