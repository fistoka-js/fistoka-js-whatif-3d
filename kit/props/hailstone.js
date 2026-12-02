// Prop: hailstone. One lumpy lump of ice (not a cube, not a smooth ball) built of nested layers that appear one by one as it grows.
// Exports: meta, build(params, ctx). Many falling stones are the "hail" prop.

import * as THREE from 'three';
import { jitter } from './lib/facets.js';

export const meta = {
  name: 'hailstone',
  summary: 'One lumpy layered lump of ice. Animate "grow" 0..1 to add layers. A single hailstone or ice pellet.',
  notes: 'Use for a single hailstone or ice pellet; for many falling stones use hail. Keep it much smaller than any tree, cloud, car or person beside it. When it must be large to be seen, show it close up with none of those in the shot. Animate grow 0 -> 1 for a pellet getting bigger, layer by layer. In envs with a ground it rests on it at at.y 0; raise at.y to hold it in the air.',
  tags: ['nature', 'weather', 'ice'],
  floats: false,
  params: {
    color: { type: 'color', default: '#7fb6ee', doc: 'colour of the clear ice layers (the layers between them stay milky white)' },
    layers: { type: 'int', min: 2, max: 6, default: 4, doc: 'how many ice layers the full-grown stone has' },
  },
  animatable: {
    grow: { min: 0, max: 1, default: 1, doc: 'size growth: 0 = small milky pellet, 1 = full size; new layers (clear, then milky, in turn) form on the way' },
  },
};

const FULL = 0.46, START = 0.3;   // full radius in prop units; share of it at grow 0

export function build(params, ctx) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  jitter(geo, ctx.rng, 0.07);   // small bumps
  // Broad lumps, so the outline is not a ball. A pure function of direction, so shared corners stay together.
  const pos = geo.attributes.position, p = new THREE.Vector3(), a = ctx.rng() * 6, b = ctx.rng() * 6;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.multiplyScalar(1 + 0.09 * Math.sin(3.1 * p.x + a) * Math.sin(2.7 * p.y + b) + 0.07 * Math.sin(3.7 * p.z + a + b));
    pos.setXYZ(i, p.x, p.y * 0.9, p.z);
  }
  geo.computeVertexNormals();

  const group = new THREE.Group(), n = params.layers;
  const milky = new THREE.Color(0xf4f8ff);
  // Layer 0 is the solid milky core; the shells around it are see-through, so the older layers show inside.
  const layers = Array.from({ length: n }, (_, i) => {
    const mat = ctx.mat.solid(0xffffff, { rough: 0.25, metal: 0.05, flat: true, rim: 0.7, transparent: i > 0, opacity: i ? 0.65 : 1 });
    mat.emissive = new THREE.Color(); mat.emissiveIntensity = 0.04;
    mat.userData.main = false;   // setColor below keeps the clear/milky banding
    mat.depthWrite = i === 0;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = i;
    group.add(mesh);
    return mesh;
  });
  const setColor = hex => layers.forEach(({ material: m }, i) => {
    m.color.set(hex);
    if (i % 2 === 0) m.color.lerp(milky, 0.75);
    m.emissive.copy(m.color);
    m.userData.rimColor.value.copy(m.color).lerp(milky, 0.6);
  });
  setColor(ctx.color(params.color));

  geo.computeBoundingBox();
  const box = geo.boundingBox.clone();
  box.min.multiplyScalar(FULL); box.max.multiplyScalar(FULL);

  function update(t, state) {
    const r = FULL * (START + (1 - START) * state.params.grow);
    let inner = 0;
    layers.forEach((mesh, i) => {
      const outer = FULL * (START + (1 - START) * (i + 1) / n);
      mesh.visible = r > inner;
      mesh.scale.setScalar(Math.min(r, outer));
      inner = outer;
    });
    group.position.y = box.min.y * (1 - r / FULL);   // grow from the bottom, so a pellet on the ground stays on it
    group.rotation.y = t * 0.4;   // slow turn so the lumps catch the light
  }
  update(0, { params: { grow: params.grow ?? 1 } });
  return {
    object: new THREE.Group().add(group),   // outer group: the engine measures bounds through it, so update() may move the inner one
    // Fixed at full size, so the engine's size fitting cannot cancel the growth.
    bounds: box,
    update,
    setColor,
    setGlow(v) { layers.forEach(({ material: m }) => { m.emissiveIntensity = 0.04 + v * 0.7; }); },
    dispose() { geo.dispose(); layers.forEach(m => m.material.dispose()); },
  };
}
