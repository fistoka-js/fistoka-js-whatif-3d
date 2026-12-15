// Prop: bubble_cluster. A clump of soap bubbles stuck together (foam): one big bubble with smaller ones pressed round it,
// each with the same clear rainbow skin and white highlights as "bubble", each wobbling at its own pace.
// Exports: meta, build(params, ctx). Builds "bubble" once per bubble (lighter spheres so the clump stays under budget).

import * as THREE from 'three';
import { meta as one, build as buildBubble } from './bubble.js';

export const meta = {
  ...one,
  name: 'bubble_cluster',
  summary: 'A clump of soap bubbles stuck together (foam): one big bubble with smaller ones round it, rainbow skins, wobbling.',
  notes: 'Bubbles joined into foam; floats like "bubble". For foam, soap, suds, froth, bubbles in a drink. One bubble: "bubble"; a half-bubble on a surface: "bubble_dome".',
  animatable: {},   // every shell is replaced by a sphere, so stretch/cube/lumps cannot show
  params: (({ shape, ...rest }) => rest)(one.params),   // no "shape": every shell is replaced by a sphere, so it cannot be a cube
};

// [x, y, z, radius]: one big bubble, the rest pressed into it and into each other (they overlap a little, like real foam).
const LAYOUT = [[0, 0, 0, 0.5], [0.56, -0.18, 0.12, 0.3], [-0.5, -0.22, 0.18, 0.28], [0.32, 0.38, 0.1, 0.24], [-0.34, 0.36, -0.05, 0.2],
  [0.05, -0.42, 0.34, 0.2], [0.76, 0.16, -0.05, 0.16], [-0.72, 0.08, -0.1, 0.14], [-0.12, 0.12, 0.5, 0.12]];

export function build(params, ctx) {
  const sg = new THREE.SphereGeometry(0.5, 32, 20), group = new THREE.Group();
  const parts = LAYOUT.map(([x, y, z, r], i) => {
    const b = buildBubble({ ...params, shape: 'sphere' }, ctx), shell = b.object.children[0], old = shell.geometry;
    shell.geometry = sg; old.dispose();
    if (r < 0.2) b.object.children[2].visible = false;   // tiny bubbles keep only the main highlight
    b.object.position.set(x, y, z); b.object.scale.setScalar(r / 0.5);
    group.add(b.object);
    return { b, dt: i * 0.83 };
  });
  return {
    object: group,
    setColor(hex) { parts.forEach(p => p.b.setColor(hex)); },
    update(t, state) { parts.forEach(p => p.b.update(t + p.dt, state)); },
    dispose() { parts.forEach(p => p.b.dispose()); sg.dispose(); },
  };
}
