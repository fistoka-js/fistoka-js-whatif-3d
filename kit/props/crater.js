// Prop: crater. An impact crater on flat ground: a dark bowl inside a raised rocky rim, with a molten floor.
// Exports: meta, build(params, ctx). Animate "open" 0..1 (small scar to full crater) and "melt" 0..1 (floor glow).
// It has no side walls or soil layers, so it sits on a ground env without looking like a slab laid on top of it.

import * as THREE from 'three';

export const meta = {
  name: 'crater',
  summary: 'Impact crater: a raised rocky rim around a molten floor, on flat ground. Animate "open" 0..1.',
  notes: 'On sky grass or desert, never on terrain; size 3, camera angle high.',
  tags: ['nature', 'earth', 'effect'],
  floats: false,
  params: { color: { type: 'color', default: '#7a5238', doc: 'rock colour (the floor is darker, the rim lighter)' } },
  animatable: {
    open: { min: 0, max: 1, default: 1, doc: '0 = a small scar, 1 = full-width crater with a tall rim' },
    melt: { min: 0, max: 1, default: 0.6, doc: 'glowing molten rock on the floor' },
  },
};

// The cross-section, in rim radii from the centre: [distance, height as a share of the rim height, shade].
const PROFILE = [
  [0, 0.04, 0.2], [0.3, 0.04, 0.2], [0.55, 0.1, 0.26], [0.7, 0.35, 0.4], [0.85, 0.75, 0.65], [1, 1, 1.35],
  [1.12, 0.62, 0.9], [1.26, 0.26, 0.6], [1.43, 0.02, 0.3],
];
const SEG = 48;

export function build(params, ctx) {
  const rng = ctx.rng, group = new THREE.Group();
  // one wobble per spoke makes the outline ragged; one per vertex makes the rock facets
  const spokes = Array.from({ length: SEG }, () => ({ r: 0.93 + 0.14 * rng(), h: 0.6 + 0.65 * rng() }));
  const verts = [], colors = [], index = [];
  PROFILE.forEach(([s, h, shade]) => {
    for (let j = 0; j < SEG; j++) {
      verts.push({ a: (j / SEG) * Math.PI * 2, s: s * (s > 0.3 ? spokes[j].r : 1), h: h * spokes[j].h * (0.85 + 0.3 * rng()) });
      const c = shade * (0.8 + 0.4 * rng());
      colors.push(c, c, c);
    }
  });
  for (let i = 0; i < PROFILE.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j, b = i * SEG + ((j + 1) % SEG), c = a + SEG, d = b + SEG;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(verts.length * 3), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const rock = ctx.mat.solid(ctx.color(params.color), { rough: 0.95, flat: true, rim: 0.08 });
  rock.vertexColors = true;
  const ground = new THREE.Mesh(geo, rock);
  ground.frustumCulled = false;
  group.add(ground);

  // molten floor: two ragged discs (deep red under a hotter centre) that keep their own colours
  const poolGeos = [], poolMats = [];
  const pools = [[0xc4220a, 1], [0xff8a1e, 0.55]].map(([hex, share], k) => {
    const g = new THREE.CircleGeometry(1, 18), p = g.attributes.position;
    for (let i = 1; i < p.count; i++) { const w = 0.7 + 0.4 * rng(); p.setXY(i, p.getX(i) * w, p.getY(i) * w); }
    const m = ctx.mat.solid(hex, { main: false, emissive: 0.7, rough: 0.6, rim: 0 });
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);
    poolGeos.push(g); poolMats.push(m);
    return { mesh, m, share, lift: k * 0.002 };
  });

  // loose blocks thrown out just past the rim
  const blockGeo = new THREE.IcosahedronGeometry(1, 0);
  const blockMat = ctx.mat.solid(ctx.color(params.color), { rough: 0.95, flat: true, rim: 0.1 });
  const blocks = Array.from({ length: 22 }, () => {
    const m = new THREE.Mesh(blockGeo, blockMat), a = rng() * Math.PI * 2;
    m.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    group.add(m);
    return { m, a, s: 1.05 + 0.32 * rng(), size: 0.01 + 0.022 * rng() };
  });

  function update(t, state) {
    const open = Math.max(0, Math.min(1, state.params.open)), melt = Math.max(0, Math.min(1, state.params.melt));
    const R = 0.07 + 0.26 * open, H = 0.11 * Math.sqrt(open);
    verts.forEach((v, i) => pos.setXYZ(i, Math.cos(v.a) * v.s * R, 0.003 + v.h * H, -Math.sin(v.a) * v.s * R));
    pos.needsUpdate = true;
    for (const q of pools) {
      q.mesh.visible = melt > 0.01;
      q.mesh.position.y = 0.003 + 0.12 * H + 0.004 + q.lift;
      q.mesh.scale.setScalar(R * 0.6 * q.share * Math.sqrt(melt) + 1e-4);
      q.m.emissiveIntensity = melt * (0.65 + 0.15 * Math.sin(t * 5 + q.share * 7));
    }
    for (const b of blocks) {
      b.m.position.set(Math.cos(b.a) * b.s * R, b.size * open + H * Math.max(0, 1.43 - b.s) * 1.4, Math.sin(b.a) * b.s * R);
      b.m.scale.setScalar(b.size * open + 1e-4);
    }
  }
  update(0, { params: { open: 1, melt: 0.6 } });
  return {
    object: group,
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0.2, 0.5)),
    update,
    dispose() { for (const x of [geo, blockGeo, rock, blockMat, ...poolGeos, ...poolMats]) x.dispose(); },
  };
}
