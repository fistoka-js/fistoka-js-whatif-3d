// Prop: tent. A camping tent on a ground sheet with pegs and a hinged door flap that swings open to a dark doorway.
// Exports: meta, build(params, ctx). Animate "door" (0 = zipped shut, 1 = flap swung wide). The doorway shows a dark panel, no furniture.

import * as THREE from 'three';

export const meta = {
  name: 'tent',
  summary: 'A camping tent with a door flap that swings open. Animate "door". For camping, shelter, outdoors, night talk.',
  tags: ['everyday', 'outdoors', 'shelter', 'camping'],
  floats: false,
  params: {
    color: { type: 'color', default: '#e8742a', doc: 'tent body colour' },
    accent: { type: 'color', default: '#2f7f9e', doc: 'door flap colour' },
    shape: { type: 'enum', values: ['ridge', 'cabin'], default: 'ridge', doc: 'A-frame tent with sloping sides, or cabin tent with upright walls and a roof' },
  },
  animatable: {
    door: { min: 0, max: 1, default: 0, doc: 'door flap (0 = shut, 1 = swung open about 115 degrees to the left, dark doorway visible)' },
  },
};

const W = 0.6, D = 1.6, DW = 0.18, DH = 0.46, CAP = 0.03, SWING = 2.0;
// Front outline (x, y), centred on x = 0, floor at y = 0.
const OUTLINE = { ridge: [[-W, 0], [W, 0], [0, 0.9]], cabin: [[-W, 0], [W, 0], [W, 0.55], [0, 0.88], [-W, 0.55]] };

export function build(params, ctx) {
  const shape = OUTLINE[params.shape] ? params.shape : 'ridge', group = new THREE.Group(), geos = [], mats = [];
  const mesh = (g, m, parent = group) => { geos.push(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const solid = (c, o = {}) => { const m = ctx.mat.solid(c, o); mats.push(m); return m; };
  const outline = () => { const s = new THREE.Shape(); OUTLINE[shape].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const slab = (s, depth) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  const body = solid(ctx.color(params.color), { rough: 0.8 }), accent = solid(ctx.color(params.accent), { rough: 0.7, main: false });
  const ground = new THREE.Color(0x4f6a3d).getHex();

  mesh(new THREE.BoxGeometry(2 * W + 0.12, 0.03, D + 0.16), solid(ground, { rough: 0.95, main: false })).position.y = 0.015;
  const prism = mesh(slab(outline(), D), body); prism.position.set(0, 0.03, -D / 2);
  const back = mesh(slab(outline(), CAP), body); back.position.set(0, 0.03, -D / 2 - CAP);
  // Front cap with a door-shaped hole, so the doorway has a visible edge; a dark panel sits in the hole.
  const capShape = outline(), hole = new THREE.Path();
  hole.moveTo(-DW, 0); hole.lineTo(DW, 0); hole.lineTo(DW, DH); hole.lineTo(-DW, DH); hole.closePath(); capShape.holes.push(hole);
  const cap = mesh(slab(capShape, CAP), body); cap.position.set(0, 0.03, D / 2);
  const dark = mesh(new THREE.PlaneGeometry(2 * DW, DH), new THREE.MeshBasicMaterial({ color: 0x14161d, toneMapped: false })); mats.push(dark.material);
  dark.position.set(0, 0.03 + DH / 2, D / 2 + 0.002);
  // Pegs at the four corners.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const peg = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.12, 6), solid(0xd8d8d8, { metal: 0.6, rough: 0.4, main: false }));
    peg.position.set(x * (W + 0.1), 0.065, z * (D / 2 + 0.1)); peg.rotation.z = -x * 0.35;
  }
  // Door flap: hinged on its left edge, slightly bigger than the hole so it overlaps when shut.
  const hinge = new THREE.Group(); hinge.position.set(-DW - 0.03, 0.03, D / 2 + CAP); group.add(hinge);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(2 * DW + 0.06, 0); fs.lineTo(2 * DW + 0.06, DH + 0.03); fs.lineTo(0, DH + 0.03); fs.closePath();
  mesh(slab(fs, 0.022), accent, hinge);
  mesh(new THREE.BoxGeometry(0.014, DH - 0.06, 0.008), solid(0x1b1b1f, { main: false }), hinge).position.set(2 * DW + 0.03, (DH + 0.03) / 2, 0.025);

  function update(t, state) {
    const door = state.params.door;
    hinge.rotation.y = -(SWING * door + 0.05 * Math.sin(t * 1.7) * door * (1 - 0.5 * door));
  }
  update(0, { params: { door: 0 } });
  return {
    object: group, update,
    bounds: new THREE.Box3(new THREE.Vector3(-W - 0.2, 0, -D / 2 - CAP - 0.12), new THREE.Vector3(W + 0.2, 0.96, D / 2 + CAP + 0.45)),
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
