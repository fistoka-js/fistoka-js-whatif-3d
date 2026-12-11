// Prop: round_hailstone. The "hailstone" prop (same dials, same layered growth, rests on the ground) as a smooth, rounded, glassy-white lump.
// Exports: meta, build(params, ctx). Builds hailstone, then swaps its faceted shape for a rounded lump of ice of the same size.

import * as THREE from 'three';
import { meta as stone, build as buildStone } from './hailstone.js';
import { roundIce } from './lib/roundIce.js';

export const meta = {
  ...stone,
  name: 'round_hailstone',
  summary: 'One rounded, glassy-white layered lump of ice. Animate "grow" 0..1 to add layers. A single hailstone.',
  notes: 'Placed, sized and grown exactly like hailstone (same dials, rests on the ground), but smooth and rounded. Keep it much smaller than any tree, cloud, car or person beside it; when it must be big, show it close up with none of those in the shot. Many falling: round_hail.',
  params: { ...stone.params, color: { ...stone.params.color, default: '#d4e8fa' } },
};

export function build(params, ctx) {
  const inst = buildStone(params, ctx), layers = inst.object.children[0].children, old = layers[0].geometry;
  const geo = roundIce(8, ctx.rng, 0.3);   // 1620 faces a layer (6 layers max, under 10k): at detail 4 (500) a full-screen close-up still showed straight edges
  // Fit the new lump into the old shape's box, so hailstone's bounds and its sit-on-the-ground growth stay right.
  geo.computeBoundingBox();
  const from = geo.boundingBox, to = old.boundingBox, a = new THREE.Vector3(), b = new THREE.Vector3();
  geo.translate(...from.getCenter(a).negate().toArray());
  geo.scale(...to.getSize(a).divide(from.getSize(b)).toArray());
  geo.translate(...to.getCenter(a).toArray());
  geo.computeVertexNormals(); geo.computeBoundingBox();
  layers.forEach(m => { m.geometry = geo; Object.assign(m.material, { flatShading: false, roughness: 0.12, needsUpdate: true }); });
  old.dispose();
  return { ...inst, dispose() { inst.dispose(); geo.dispose(); } };
}
