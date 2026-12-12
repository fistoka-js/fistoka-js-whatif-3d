// Prop: pantheon_dome. The Pantheon in Rome: a round drum of stone with two cornice bands, a huge grey dome on top with
// step rings round its base and a round hole (the oculus) at its crown, and a temple porch with columns and a triangular
// pediment on the front (+z).
// Exports: meta, build(params, ctx).

import * as THREE from 'three';

export const meta = {
  name: 'pantheon_dome',
  summary: 'The Pantheon: a huge Roman concrete dome with an open oculus on a round drum, and a columned temple porch in front.',
  notes: 'The porch faces +z (toward the viewer). The oculus (hole in the top) only shows from a "high" or "top" camera angle. For Roman concrete, domes, ancient Rome, architecture.',
  tags: ['object', 'building', 'history'],
  floats: false,
  params: {
    color: { type: 'color', default: '#d9c9a8', doc: 'colour of the stone walls and porch' },
    dome: { type: 'color', default: '#a7a9a4', doc: 'colour of the dome (grey lead roof by default)' },
  },
  animatable: {},
};

const R = 0.36, DRUM = 0.3;

export function build(params, ctx) {
  const wall = ctx.mat.solid(ctx.color(params.color), { rough: 0.85, rim: 0.15 });
  const marble = ctx.mat.solid(new THREE.Color(ctx.color(params.color)).lerp(new THREE.Color(0xffffff), 0.35).getHex(), { rough: 0.6, rim: 0.2, main: false });
  const roof = ctx.mat.solid(ctx.color(params.dome), { rough: 0.6, rim: 0.25, main: false });
  const dark = ctx.mat.solid(0x2a2622, { rough: 1, rim: 0, main: false }); dark.side = THREE.BackSide;
  const group = new THREE.Group(), geos = [];
  const add = (g, m, x = 0, y = 0, z = 0) => { geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); return o; };

  // Drum: the round wall, two cornice bands, a flat ring on top.
  add(new THREE.CylinderGeometry(R, R, DRUM, 64), wall, 0, DRUM / 2);
  for (const y of [0.12, DRUM - 0.01]) add(new THREE.CylinderGeometry(R + 0.008, R + 0.008, 0.018, 64), marble, 0, y);
  // Step rings round the foot of the dome.
  // Each ring is a straight-sided step 8 mm wider than the dome at the ring's top (dome radius there: see the sphere below), so the steps show outside the dome's curve.
  for (let i = 0; i < 4; i++) { const hTop = (i + 1) * 0.024, r = Math.sqrt((R - 0.006) ** 2 - (hTop / 0.82) ** 2) + 0.008; add(new THREE.CylinderGeometry(r, r, 0.024, 64), roof, 0, DRUM + 0.012 + i * 0.024); }
  // The dome: a flattened half-sphere with the oculus cut out of its top; its inside is dark (seen through the oculus).
  const thetaHole = 0.2, dg = new THREE.SphereGeometry(R - 0.006, 64, 18, 0, Math.PI * 2, thetaHole, Math.PI / 2 - thetaHole);
  const dome = add(dg, roof, 0, DRUM); dome.scale.y = 0.82;
  const inner = new THREE.Mesh(dg, dark); dome.add(inner);
  const ry = DRUM + (R - 0.006) * Math.cos(thetaHole) * 0.82, rr = (R - 0.006) * Math.sin(thetaHole);
  add(new THREE.TorusGeometry(rr, 0.008, 8, 40).rotateX(Math.PI / 2), marble, 0, ry);

  // Porch: a block joining it to the drum, a stepped platform, two rows of columns, the beam and the triangular pediment.
  const PZ = R + 0.17, PW = 0.6, PD = 0.3, CH = 0.2;
  add(new THREE.BoxGeometry(0.4, 0.3, 0.16), wall, 0, 0.15, R - 0.02);
  add(new THREE.BoxGeometry(PW + 0.04, 0.03, PD + 0.04), marble, 0, 0.015, PZ);
  add(new THREE.BoxGeometry(PW + 0.08, 0.015, PD + 0.08), marble, 0, 0.0075, PZ);
  const colG = new THREE.CylinderGeometry(0.019, 0.022, CH, 14); geos.push(colG);
  for (const [z, xs] of [[PZ + PD / 2 - 0.03, [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5]], [PZ - 0.04, [-3.5, -1.5, 1.5, 3.5]]]) {
    for (const k of xs) { const m = new THREE.Mesh(colG, marble); m.position.set(k * 0.078, 0.03 + CH / 2, z); group.add(m); }
  }
  add(new THREE.BoxGeometry(PW + 0.02, 0.045, PD + 0.02), marble, 0, 0.03 + CH + 0.0225, PZ);
  const tri = new THREE.Shape(); tri.moveTo(-(PW + 0.04) / 2, 0); tri.lineTo((PW + 0.04) / 2, 0); tri.lineTo(0, 0.1); tri.closePath();
  const pg = new THREE.ExtrudeGeometry(tri, { depth: PD + 0.04, bevelEnabled: false }); pg.translate(0, 0, -(PD + 0.04) / 2);
  add(pg, wall, 0, 0.03 + CH + 0.045, PZ);
  const tymp = new THREE.Shape(); tymp.moveTo(-0.24, 0.012); tymp.lineTo(0.24, 0.012); tymp.lineTo(0, 0.075); tymp.closePath();
  add(new THREE.ShapeGeometry(tymp), marble, 0, 0.03 + CH + 0.045, PZ + (PD + 0.04) / 2 + 0.001);

  const mats = [wall, marble, roof, dark];
  return {
    object: group,
    // Own setColor so the paler marble porch follows the wall (the default only recolours "main" materials).
    setColor(hex) {
      const pale = new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.35);
      for (const [m, c] of [[wall, new THREE.Color(hex)], [marble, pale]]) { m.color.copy(c); m.userData.rimColor.value.copy(c).lerp(new THREE.Color(0xffffff), 0.6); }
    },
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
