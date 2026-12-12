// Prop: salt_crystal. A small heap of salt: clear white cubes (the real NaCl crystal shape) of different sizes, with pale edges, sitting on the ground and stacked a little.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';

export const meta = {
  name: 'salt_crystal',
  summary: 'A few cubic salt crystals: glassy white cubes with crisp edges, as real table salt looks up close.',
  notes: 'Salt is made of cubes: use this for salt, sodium chloride, or any cubic crystal. The cubes sit on the ground in a small cluster.',
  tags: ['object', 'chemistry', 'crystal'],
  floats: false,
  params: {
    color: { type: 'color', default: '#f2f6fb', doc: 'colour of the crystals (white by default)' },
    count: { type: 'int', min: 1, max: 12, default: 6, doc: 'how many cubes (1 = a single big cube)' },
  },
  animatable: {},
};

export function build(params, ctx) {
  const mat = ctx.mat.solid(ctx.color(params.color), { rough: 0.18, rim: 0.7, transparent: true, opacity: 0.92 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x8fa6c4, transparent: true, opacity: 0.9 });
  const group = new THREE.Group(), geos = [], placed = [];
  const n = Math.max(1, Math.min(12, params.count | 0));
  const add = (s, x, y, z, ry) => {
    const g = new THREE.BoxGeometry(s, s, s); geos.push(g);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y + s / 2, z); m.rotation.y = ry; group.add(m);
    const e = new THREE.EdgesGeometry(g); geos.push(e);
    const l = new THREE.LineSegments(e, edgeMat); l.position.copy(m.position); l.rotation.copy(m.rotation); group.add(l);
  };
  if (n === 1) add(1, 0, 0, 0, 0.5);
  else {
    add(0.42, 0, 0, 0, 0.35); placed.push([0, 0, 0.42]);
    const ring = n - 1 - Math.floor((n - 1) / 4);   // the rest sit round the first; every fourth one is stacked on top
    for (let i = 0; i < ring; i++) {
      const a = i / ring * Math.PI * 2 + 0.4, s = 0.2 + 0.2 * ctx.rng(), r = 0.2 + s * 0.5 + 0.06 * ctx.rng();
      add(s, Math.cos(a) * r, 0, Math.sin(a) * r, ctx.rng() * 1.5);
    }
    for (let i = 0; i < n - 1 - ring; i++) add(0.16 + 0.05 * ctx.rng(), (ctx.rng() - 0.5) * 0.14, 0.42, (ctx.rng() - 0.5) * 0.14, ctx.rng() * 1.5);
  }
  return {
    object: group,
    setColor(hex) { mat.color.setHex(hex); },
    dispose() { geos.forEach(g => g.dispose()); mat.dispose(); edgeMat.dispose(); },
  };
}
