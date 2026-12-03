// Prop: hair_dryer. One chunky hand-held dryer: barrel, nozzle toward +x, back vent and grip.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';

export const meta = {
  name: 'hair_dryer',
  summary: 'Hair dryer blowing toward +x.',
  notes: 'Air: "wind" from this id to a point at +x.',
  tags: ['object', 'tool'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e8486b', doc: 'colour of the body' },
  },
  animatable: {},
};

export function build(params, ctx) {
  const body = ctx.mat.solid(0xffffff, { rough: 0.35 }), dark = ctx.mat.solid(0x2b2f3a, { rough: 0.6, main: false });
  body.color.set(ctx.color(params.color));
  const group = new THREE.Group(), geos = [];
  const add = (g, m, x, y) => { geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, 0); group.add(o); return o; };
  const tube = (r0, r1, len, x, m) => { add(new THREE.CylinderGeometry(r1, r0, len, 24), m, x, 0.15).rotation.z = -Math.PI / 2; };  // r0 at -x, r1 at +x
  tube(0.2, 0.2, 0.46, -0.09, body);       // barrel
  add(new THREE.SphereGeometry(0.2, 24, 12), body, -0.32, 0.15).scale.x = 0.55;
  tube(0.2, 0.12, 0.14, 0.21, body);       // shoulder
  tube(0.12, 0.13, 0.2, 0.38, dark);       // nozzle
  tube(0.14, 0.14, 0.04, -0.43, dark);     // back vent
  add(new THREE.CapsuleGeometry(0.08, 0.34, 6, 16), body, -0.2, -0.17).rotation.z = -0.25;   // grip
  add(new THREE.BoxGeometry(0.05, 0.12, 0.08), dark, -0.09, -0.12).rotation.z = -0.25;       // switch
  return {
    object: group,
    setColor(hex) { body.color.setHex(hex); },
    dispose() { geos.forEach(g => g.dispose()); body.dispose(); dark.dispose(); },
  };
}
