// Prop: ice_cube. One rounded, translucent pale-blue ice cube with a cloudy white core. Animate "melt" 0..1: it shrinks and sinks while a puddle spreads under it.
// Exports: meta, build(params, ctx). The cube is a rounded box made by pushing a subdivided box's corners onto a rounded shape.

import * as THREE from 'three';

export const meta = {
  name: 'ice_cube',
  summary: 'A translucent ice cube with rounded corners. Animate "melt" 0..1 to shrink it into a spreading puddle.',
  notes: 'One cube of ice (for many, use hailstone or iceberg). "melt" 0 = whole cube, 1 = a small lump in a puddle of water.',
  tags: ['object', 'ice', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#bfe6ff', doc: 'colour of the ice (pale blue by default)' },
    puddle: { type: 'color', default: '#8fd0ff', doc: 'colour of the melt water' },
  },
  animatable: { melt: { min: 0, max: 1, default: 0, doc: '0 = whole cube, 1 = nearly melted into a puddle' } },
};

const SIZE = 0.6, R = 0.1;

function roundedCube(seg) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, nor = g.attributes.normal, h = 0.5 - R, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const inner = new THREE.Vector3(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z)));
    const dir = v.clone().sub(inner).normalize();
    p.setXYZ(i, inner.x + dir.x * R, inner.y + dir.y * R, inner.z + dir.z * R);
    nor.setXYZ(i, dir.x, dir.y, dir.z);
  }
  return g;
}

export function build(params, ctx) {
  const ice = ctx.mat.solid(ctx.color(params.color), { rough: 0.05, rim: 0.9, transparent: true, opacity: 0.62 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false });
  const poolMat = ctx.mat.solid(ctx.color(params.puddle), { rough: 0.05, rim: 0.6, transparent: true, opacity: 0.7, main: false });
  const cg = roundedCube(8), kg = new THREE.IcosahedronGeometry(0.22, 1), pg = new THREE.CylinderGeometry(1, 1, 0.012, 40);
  const group = new THREE.Group(), cube = new THREE.Mesh(cg, ice), core = new THREE.Mesh(kg, coreMat), pool = new THREE.Mesh(pg, poolMat);
  core.scale.set(1, 0.8, 0.9); core.rotation.set(0.4, 0.7, 0.2); core.position.set(0.03, 0, -0.02);
  cube.add(core); cube.rotation.y = 0.55;
  group.add(pool, cube);
  function set(melt) {
    const k = 1 - 0.7 * melt, h = SIZE * (1 - 0.8 * melt);
    cube.scale.set(SIZE * k, h, SIZE * k); cube.position.y = h / 2 + 0.006;
    pool.scale.set(0.001 + 0.5 * Math.sqrt(melt), 1, 0.001 + 0.5 * Math.sqrt(melt)); pool.position.y = 0.006; pool.visible = melt > 0.01;
  }
  set(0);
  return {
    object: group,
    update(t, state) { set(state.params.melt); },
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, SIZE + 0.006, 0.5)),
    dispose() { [cg, kg, pg].forEach(g => g.dispose()); [ice, coreMat, poolMat].forEach(m => m.dispose()); },
  };
}
