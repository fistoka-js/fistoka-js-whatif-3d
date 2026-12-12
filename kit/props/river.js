// Prop: river. A square patch of land with a winding river cut through it: green banks, pale sandy edges, and blue water whose streaks, foam flecks and ripples run along the flow (toward +z, the front).
// Exports: meta, build(params, ctx). The flow is a pure function of t.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { hash, smoothstep, fbm } from './lib/noise.js';

export const meta = {
  name: 'river',
  summary: 'A winding river between green banks, water always flowing toward the front with foam flecks. For rivers, erosion, valleys.',
  notes: 'A square slab of land with the river across it, flowing toward +z (toward the viewer) all the time. Turn it with "rotate" to change the flow direction. For a river filling the whole background use the "riverside" environment.',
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

  // The water: a ribbon along the channel (9 points across); its streaks, foam flecks and ripples slide along the flow.
  const across = 8, pos = new Float32Array((SEGS + 1) * (across + 1) * 3), col = new Float32Array(pos.length), idx = [];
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
  const wMat = ctx.mat.solid(0xffffff, { rough: 0.1, rim: 0.45, main: false }); wMat.vertexColors = true; wMat.side = THREE.DoubleSide;
  let cur = ctx.color(params.color);
  const water = new THREE.Mesh(g, wMat);
  // The water colour is in the vertex colours (the material is white; setColor below repaints): darker and paler streaks,
  // plus white foam flecks. Everything moves toward +z at the same speed, so the water visibly flows.
  const wc = new THREE.Color(), foam = new THREE.Color(0xf4fbff), c = new THREE.Color();
  let lastT = 0;
  function flow(t) {
    lastT = t;
    for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= across; u++) {
      const z = s / SEGS - 0.5, e = Math.abs(u / across * 2 - 1), w = z - 0.16 * t, k = (s * (across + 1) + u) * 3;
      const v = smoothstep(0.35, 0.75, fbm(11, w * 9, u * 0.9, 0, 2)), fleck = smoothstep(0.64, 0.76, fbm(23, w * 22, u * 1.6, 0, 2));
      c.copy(wc).multiplyScalar((0.62 + 0.38 * v) * (1 - 0.2 * e)).lerp(foam, 0.85 * fleck).toArray(col, k);
      pos[k + 1] = LEVEL + 0.006 * Math.sin(w * 70 + u * 0.8) * (1 - e);
    }
    g.attributes.color.needsUpdate = true; g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  }
  wc.set(cur); flow(0);
  let glow = 0;   // the water glows in its own colour (the material itself is white, so the emissive colour is set here)
  const lit = () => { wMat.emissive.setHex(cur); wMat.emissiveIntensity = glow * 0.7; };
  const group = new THREE.Group(); group.add(land, water);
  return {
    object: group,
    update(t) { flow(t); },
    setColor(hex) { if (hex !== cur) { cur = hex; wc.set(hex); flow(lastT); if (glow) lit(); } },
    setGlow(v) { if (v !== glow) { glow = v; lit(); } },
    dispose() { slab.geo.dispose(); g.dispose(); landMat.dispose(); wMat.dispose(); },
  };
}
