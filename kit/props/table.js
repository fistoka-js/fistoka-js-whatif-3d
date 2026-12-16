// Prop: table. A kitchen table (wooden, four tapered legs, plank lines) or a lab bench (steel frame, worktop, lower shelf), both with a
// drawer that can slide open. The top is flat and level, so other props can stand on it. Exports: meta, build(params, ctx).
// Proportions are by eye from common sizes (kitchen table about 1.2 x 0.75 x 0.75 m, lab bench about 1.8 x 0.75 x 0.9 m), not from one product.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const meta = {
  name: 'table',
  summary: 'Kitchen table or lab bench with a flat top to stand props on. Animate "drawer" (slides open).',
  notes: 'Top surface height above the floor, in table sizes (size 1 = the 1 wide side): kitchen 0.58, lab 0.50. To stand a prop on it, give the prop the table x and z and set its y to the top height times the table size (a prop on a ground stands with its base at its y), e.g. size 0.8 kitchen: y 0.464. '
    + 'Keep the prop smaller than the top: kitchen top is 1.0 wide x 0.62 deep, lab top 1.0 wide x 0.46 deep (x table size). '
    + 'The drawer opens toward the viewer (+z, front). The table does not move by itself, it has no sink, taps or gas points, and the default wood colour suits the kitchen; for a lab try color #2a2e33.',
  tags: ['everyday', 'furniture', 'kitchen', 'lab'],
  floats: false,
  params: {
    look: { type: 'enum', values: ['kitchen', 'lab'], default: 'kitchen', doc: 'kitchen = wooden table with four tapered legs, lab = bench with steel frame and a lower shelf' },
    color: { type: 'color', default: '#b9854f', doc: 'wood of the kitchen table, or the worktop of the lab bench (frame stays grey)' },
  },
  animatable: {
    drawer: { min: 0, max: 1, default: 0, doc: 'the drawer in the front edge (0 = shut, 1 = pulled out about a quarter of the table depth)' },
  },
};

const LOOK = {
  kitchen: { W: 1, D: 0.62, H: 0.58, top: 0.045, travel: 0.14, dx: 0 },
  lab: { W: 1, D: 0.46, H: 0.5, top: 0.05, travel: 0.12, dx: 0.22 },
};

export function build(params, ctx) {
  const L = LOOK[params.look] || LOOK.kitchen, lab = params.look === 'lab', geos = [], mats = [], group = new THREE.Group();
  const wood = new THREE.Color(ctx.color(params.color)), dark = wood.clone().multiplyScalar(0.72), light = wood.clone().lerp(new THREE.Color(1, 1, 1), 0.18);
  const m = (c, o = {}) => { const x = ctx.mat.solid(c, { main: false, ...o });  // only the top and wood legs follow the colour param
     mats.push(x); return x; };
  const put = (g, mt, x, y, z, parent = group) => { geos.push(g); const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); parent.add(o); return o; };
  const box = (w, h, d, mt, x, y, z, parent) => put(new THREE.BoxGeometry(w, h, d), mt, x, y, z, parent);
  const { W, D, H, top, travel, dx } = L, yTop = H - top;
  const topMat = m(wood, { rough: lab ? 0.35 : 0.6, main: true }), wk = m(dark, { rough: 0.7 });
  const steel = m(0x9aa3ab, { rough: 0.4, metal: 0.3 }), steelDark = m(0x5d666e, { rough: 0.45, metal: 0.25 });

  put(new RoundedBoxGeometry(W, top, D, 3, lab ? 0.006 : 0.016), topMat, 0, H - top / 2, 0);
  if (!lab) for (const z of [-0.25, 0, 0.25]) box(W - 0.02, 0.0012, 0.004, wk, 0, H + 0.0006, z * D); // plank lines

  const lx = W / 2 - (lab ? 0.045 : 0.075), lz = D / 2 - (lab ? 0.045 : 0.075), legH = yTop - (lab ? 0.012 : 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (lab) { box(0.04, legH, 0.04, steel, sx * lx, 0.012 + legH / 2, sz * lz); box(0.055, 0.012, 0.055, m(0x25292d, { rough: 0.8 }), sx * lx, 0.006, sz * lz); }
    else put(new THREE.CylinderGeometry(0.032, 0.022, yTop, 14), m(wood, { rough: 0.6, main: true }), sx * lx, yTop / 2, sz * lz);
  }
  // Rails between the legs. Front rail is left out where the drawer is.
  const railY = yTop - (lab ? 0.05 : 0.0575), railH = lab ? 0.09 : 0.07, rail = lab ? steelDark : wk, th = 0.02;
  box(2 * lx, railH, th, rail, 0, railY, -lz);
  for (const sx of [-1, 1]) box(th, railH, 2 * lz, rail, sx * lx, railY, 0);
  const open = 0.34, fx0 = -lx, fx1 = lx, c0 = dx - open / 2, c1 = dx + open / 2;
  for (const [a, b] of [[fx0, c0], [c1, fx1]]) if (b - a > 0.01) box(b - a, railH, th, rail, (a + b) / 2, railY, lz);
  if (lab) {  // lower shelf on two side rails, and a lower side rail each side
    box(2 * lx, 0.014, 2 * lz, m(0xc9ced2, { rough: 0.5, metal: 0.2 }), 0, 0.16, 0);
    for (const sx of [-1, 1]) box(th, 0.04, 2 * lz, steelDark, sx * lx, 0.13, 0);
    for (const sz of [-1, 1]) box(2 * lx, 0.04, th, steelDark, 0, 0.13, sz * lz);
  }
  // Drawer: front panel, handle, and an open box behind it, all moving together.
  const drawer = new THREE.Group(); group.add(drawer);
  const fm = lab ? m(0x3f6f9a, { rough: 0.45, metal: 0.2 }) : m(light, { rough: 0.55 }), inside = m(lab ? 0x8a949c : dark, { rough: 0.7 });
  box(open - 0.012, railH - 0.012, 0.018, fm, dx, railY, lz + 0.004, drawer);
  if (lab) box(0.2, 0.014, 0.014, steel, dx, railY, lz + 0.022, drawer);
  else put(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 12).rotateX(Math.PI / 2), m(dark, { rough: 0.5 }), dx, railY, lz + 0.021, drawer);
  const tw = open - 0.04, tdp = lab ? 0.3 : 0.34, ty = railY - railH / 2 + 0.012, tz = lz - tdp / 2 - 0.005;
  box(tw, 0.01, tdp, inside, dx, ty, tz, drawer);
  for (const s of [-1, 1]) box(0.01, 0.045, tdp, inside, dx + s * tw / 2, ty + 0.0275, tz, drawer);
  box(tw, 0.045, 0.01, inside, dx, ty + 0.0275, tz - tdp / 2, drawer);

  function update(t, state) {
    const v = Math.min(1, Math.max(0, state?.params?.drawer ?? 0));
    drawer.position.z = v * travel;
  }
  update(0, {});
  return {
    object: group, update,
    bounds: new THREE.Box3(new THREE.Vector3(-W / 2, 0, -D / 2), new THREE.Vector3(W / 2, H + 0.002, D / 2 + travel)),
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(x => x.dispose()); },
  };
}
