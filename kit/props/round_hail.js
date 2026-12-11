// Prop: round_hail. The "hail" prop (same dials, same fall and ground behaviour) with rough, irregular, smooth-shaded, translucent pale-blue stones.
// Exports: meta, build(params, ctx). Builds hail, then swaps its faceted stone shape for a smooth-shaded, irregular lump of ice.

import { meta as hail, build as buildHail } from './hail.js';
import { roundIce } from './lib/roundIce.js';
import { jitter } from './lib/facets.js';

export const meta = {
  ...hail,
  name: 'round_hail',
  summary: 'Falling rough, translucent pale-blue hailstones. Animate "amount" 0..1 to start or stop it. Hailstorms.',
  notes: 'Placed and animated exactly like hail (same dials, same fall to the ground), but each stone is a rough, irregular, smooth-shaded lump of ice. Put it under a storm cloud, top of its box meeting the cloud underside; always with its cloud in the shot.',
  params: { ...hail.params, color: { ...hail.params.color, default: '#9cc7ee', doc: 'colour of the ice (translucent pale blue by default)' } },
};

export function build(params, ctx) {
  const inst = buildHail(params, ctx), mesh = inst.object.children[0], old = mesh.geometry;
  mesh.geometry = jitter(roundIce(1, ctx.rng, 0.08), ctx.rng, 0.28, 0.25);   // 80 faces a stone: a 170-stone storm measures 13600 triangles with streak 0 (16150 with a streak: 15 more a stone)
  mesh.geometry.computeVertexNormals();   // same corner jitter as hail (rough, irregular outline), but smooth-shaded, not faceted
  old.dispose();
  // At streak 0 or speed 0 the streak cones are zero-length but still drawn (15 triangles a stone), so hide them to stay under the 15000 budget.
  if (!params.streak || !params.speed) inst.object.children[1].visible = false;
  Object.assign(mesh.material, { flatShading: false, roughness: 0.5, opacity: 0.74, needsUpdate: true });
  mesh.material.userData.rim.value = 0.3;   // v2's rim 1.2 made bright bubble outlines on smooth stones; low rim keeps them looking like bluish ice
  return { ...inst, dispose() { inst.dispose(); mesh.geometry.dispose(); } };
}
