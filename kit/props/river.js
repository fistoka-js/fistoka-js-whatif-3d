// Prop: river. A square patch of land with a winding river cut through it: green banks, pale sandy edges, and blue water whose ripples run along the flow (toward +z, the front).
// Exports: meta, build(params, ctx). The ripples are a pure function of t.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { hash, smoothstep } from './lib/noise.js';

export const meta = {
  name: 'river',
  summary: 'A winding river between green banks, water flowing toward the front. For rivers, erosion, valleys.',
  notes: 'A square slab of land with the river across it, flowing toward +z (toward the viewer). Turn it with "rotate" to change the flow direction.',
  tags: ['nature', 'water', 'earth'],
  floats: false,
  params: {
    color: { type: 'color', default: '#3aa0e6', doc: 'colour of the river water' },
    bank: { type: 'color', default: '#5e9a45', doc: 'colour of the grassy banks' },
  },
  animatable: {},
};

const N = 64, W = 0.085, LEVEL = 0.035, SEGS = 110;
const cx = z => 0.17 * Math.sin(z * 6 + 0.5) + 0.06 * Math.sin(z * 13 + 2);

export function build(params, ctx) {
  const slab = gridSlab(N, -0.12);
  slab.update((x, z) => 0.07 * smoothstep(0.7 * W, 1.6 * W, Math.abs(x - cx(z))) + 0.012 * hash(Math.round(x * 40) * 91 + Math.round(z * 40)) * smoothstep(1.6 * W, 2.6 * W, Math.abs(x - cx(z))));
  const bed = new THREE.Color(0x6b5a45), sand = new THREE.Color(0xd2bf8e), grass = new THREE.Color(ctx.color(params.bank)), dirt = new THREE.Color(0x5a4630);
  slab.paint((x, z) => {
    const d = Math.abs(x - cx(z)) / W, k = hash(Math.round(x * 64) * 7 + Math.round(z * 64) * 131);
    const c = bed.clone().lerp(sand, smoothstep(0.8, 1.5, d)).lerp(grass.clone().multiplyScalar(0.85 + 0.3 * k), smoothstep(1.9, 2.8, d));
    return c;
  }, dirt);
  const landMat = ctx.mat.solid(0xffffff, { rough: 0.9, rim: 0.12, main: false }); landMat.vertexColors = true; landMat.side = THREE.DoubleSide;
  const land = new THREE.Mesh(slab.geo, landMat);

  // The water: a ribbon along the channel (5 points across); its colour bands slide along the flow.
  const across = 4, pos = new Float32Array((SEGS + 1) * (across + 1) * 3), col = new Float32Array(pos.length), idx = [];
  for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= across; u++) {
    const z = s / SEGS - 0.5, k = (s * (across + 1) + u) * 3;
    pos[k] = cx(z) + (u / across * 2 - 1) * W * 1.25; pos[k + 1] = LEVEL; pos[k + 2] = z;
  }
  for (let s = 0; s < SEGS; s++) for (let u = 0; u < across; u++) {
    const a = s * (across + 1) + u, b = a + across + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const wMat = ctx.mat.solid(ctx.color(params.color), { rough: 0.1, rim: 0.45 }); wMat.vertexColors = true; wMat.side = THREE.DoubleSide;
  const water = new THREE.Mesh(g, wMat);
  function flow(t) {
    for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= across; u++) {
      const z = s / SEGS - 0.5, e = Math.abs(u / across * 2 - 1);
      const v = 0.5 + 0.5 * Math.sin(z * 55 - t * 4.5 + u * 1.7 + 3 * Math.sin(z * 9));
      const m = 0.68 + 0.32 * v * (1 - 0.5 * e) + 0.0, k = (s * (across + 1) + u) * 3;
      col[k] = col[k + 1] = col[k + 2] = Math.min(1, m);
    }
    g.attributes.color.needsUpdate = true;
  }
  flow(0);
  const group = new THREE.Group(); group.add(land, water);
  return {
    object: group,
    update(t) { flow(t); },
    dispose() { slab.geo.dispose(); g.dispose(); landMat.dispose(); wMat.dispose(); },
  };
}
