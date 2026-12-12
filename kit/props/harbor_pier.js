// Prop: harbor_pier. A Roman harbour pier: a massive block of sea-water concrete built out into the sea, poured in three
// layers (the lines between the pours, both under water, show faintly through it), standing on the sandy sea floor. Clear sea water fills the
// square round it with small waves always moving on top, so the part under water shows through; a dark band of weed
// marks the waterline. Two stone mooring posts on top.
// Exports: meta, build(params, ctx). The waves are a pure function of t.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { fbm } from './lib/noise.js';

export const meta = {
  name: 'harbor_pier',
  summary: 'A Roman concrete harbour pier standing in clear sea water, waves moving, the underwater part visible. For Roman concrete.',
  notes: 'A square of sea (seen from the side its water is see-through) with the pier running in from the left (-x). For Roman concrete that grows stronger in sea water, harbours, ports, breakwaters.',
  tags: ['object', 'building', 'history', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#b8ae9c', doc: 'colour of the concrete' },
    sea: { type: 'color', default: '#3f9fd0', doc: 'colour of the sea water' },
  },
  animatable: {},
};

const SEA = 0.34, TOP = 0.5, PZ = 0.17, X0 = -0.48, X1 = 0.3;   // water level, pier top, pier half width, pier ends (left end 0.02 inside the water wall at x = -0.5, so the two faces never share a plane)

export function build(params, ctx) {
  const seed = Math.floor(ctx.rng() * 1000);
  let cur = ctx.color(params.color);
  // The pier: one box with enough points for weathered colour; lines between the three poured layers (30 rows in y, so rows sit exactly at TOP/3 and 2*TOP/3); weed at the waterline.
  const pg = new THREE.BoxGeometry(X1 - X0, TOP, 2 * PZ, 32, 30, 12); pg.translate((X0 + X1) / 2, TOP / 2, 0);
  const pp = pg.attributes.position, pc = new Float32Array(pp.count * 3); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const stone = new THREE.Color(), weed = new THREE.Color(0x3c4a2a), c = new THREE.Color();
  const paint = hex => {
    stone.set(hex);
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), n = fbm(seed, x * 12, y * 12, z * 12, 3);
      const seam = [TOP / 3, 2 * TOP / 3].some(s => Math.abs(y - s) < 0.006) ? 0.4 : 1;                // lines between pours
      c.copy(stone).multiplyScalar((0.82 + 0.3 * (n - 0.5)) * seam);
      c.lerp(weed, Math.max(0, 1 - Math.abs(y - SEA + 0.02) / 0.05) * 0.8);                            // weed round the waterline
      if (y < SEA - 0.05) c.lerp(new THREE.Color(0x56706a), 0.25);                                     // wet, greenish under water
      c.toArray(pc, i * 3);
    }
    pg.attributes.color.needsUpdate = true;
  };
  paint(cur);
  const pierMat = ctx.mat.solid(0xffffff, { rough: 0.95, rim: 0.12, main: false }); pierMat.vertexColors = true;   // colour in vertex colours; setColor repaints
  let glow = 0;   // the pier glows in its own colour (white / vertex-coloured material, so the emissive colour is set here)
  const lit = () => { pierMat.emissive.setHex(cur); pierMat.emissiveIntensity = glow * 0.7; };
  const pier = new THREE.Mesh(pg, pierMat);
  const postMat = ctx.mat.solid(0x8a8478, { rough: 0.8, rim: 0.15, main: false }), postG = new THREE.CylinderGeometry(0.025, 0.03, 0.06, 12);
  const posts = [-0.25, 0.15].map(x => { const m = new THREE.Mesh(postG, postMat); m.position.set(x, TOP + 0.03, PZ - 0.05); return m; });

  // Sea floor (sand) and the water: a slab from the floor up to the moving surface, see-through.
  const sandMat = ctx.mat.solid(0xd8c69a, { rough: 1, rim: 0.05, main: false }), sandG = new THREE.BoxGeometry(1, 0.02, 1);
  const sand = new THREE.Mesh(sandG, sandMat); sand.position.y = 0.01;
  const slab = gridSlab(40, -SEA + 0.02);
  const seaC = new THREE.Color(ctx.color(params.sea)), lo = seaC.clone().multiplyScalar(0.75), hi = seaC.clone().lerp(new THREE.Color(0xd8f0ff), 0.2), floorC = seaC.clone().multiplyScalar(0.45);
  const waterMat = ctx.mat.solid(0xffffff, { rough: 0.15, rim: 0.35, transparent: true, opacity: 0.6, main: false });
  waterMat.vertexColors = true; waterMat.side = THREE.DoubleSide; waterMat.depthWrite = false;
  const water = new THREE.Mesh(slab.geo, waterMat); water.position.y = SEA; water.renderOrder = 2; water.frustumCulled = false;
  const A = 0.006;
  function waves(t) {
    slab.update((x, z) => A * (Math.sin(14 * (0.8 * x + 0.6 * z) - 2.4 * t) + 0.5 * Math.sin(23 * (-0.5 * x + 0.87 * z) - 3.1 * t + 1)));
    slab.paint((x, z, y) => lo.clone().lerp(hi, Math.min(1, Math.max(0, 0.5 + y / (3 * A)))), floorC);
  }
  waves(0);
  const group = new THREE.Group(); group.add(sand, pier, ...posts, water);
  return {
    object: group,
    update(t) { waves(t); },
    setColor(hex) { if (hex !== cur) { cur = hex; paint(hex); if (glow) lit(); } },
    setGlow(v) { if (v !== glow) { glow = v; lit(); } },
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, TOP + 0.06, 0.5)),
    dispose() { [pg, postG, sandG, slab.geo].forEach(g => g.dispose()); [pierMat, postMat, sandMat, waterMat].forEach(m => m.dispose()); },
  };
}
