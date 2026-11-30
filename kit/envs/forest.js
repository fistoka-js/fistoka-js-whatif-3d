// Environment: forest. A leaf-litter forest floor with dappled sunlight, tall tree trunks all round (pines and broad
// trees), a canopy overhead and soft light shafts through the haze. Props stand on the forest floor at y = 0.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, motes, lightRig } from './lib/parts.js';
import { terrain, smooth } from './lib/scenery.js';

export const meta = {
  name: 'forest',
  summary: 'A forest: leaf-litter floor, tree trunks and canopy all round, dappled sunlight and light shafts. Summer green or autumn colours.',
  notes: 'Suits forests, trees and photosynthesis, wildlife, deforestation, mushrooms and fungi, decomposition, carbon, leaves and seasons (autumn). Props stand on the forest floor.',
  ground: () => true,
  params: {
    season: { type: 'enum', values: ['summer', 'autumn'], default: 'summer', doc: 'summer = green leaves, autumn = orange, red and yellow leaves' },
  },
};

const LOOK = {
  summer: {
    dome: [[-1, 0xa0c090], [0, 0xbcd4a8], [0.1, 0xa8c8a8], [0.5, 0x88b8b8], [1, 0x5a9cc0]], haze: 0x9cba8c,
    leaf: [0x2f6a2a, 0x3f7a30, 0x4f8a3a, 0x256028], pine: [0x1f5a32, 0x2a6a38], bark: [0x5a4030, 0x6a4c36],
    litter: [0x5a4a2a, 0x6e5a30, 0x3f5a2a], fallen: [0x9a6428, 0x84602a, 0x6a7a30],
    key: [0xfff0c8, 3.0], fill: [0x88b890, 0.8], rim: [0xdcf0b0, 1.6], sky: 0xa8d0b0, gnd: 0x4a3a28, hemi: 0.9,
  },
  autumn: {
    dome: [[-1, 0xe0c8a0], [0, 0xe8cca0], [0.1, 0xdcc4a0], [0.5, 0xa8b8c0], [1, 0x6a94bc]], haze: 0xc8aa88,
    leaf: [0xd0702a, 0xc04a22, 0xe0a030, 0xb8541e], pine: [0x2a5a30, 0x3a6a34], bark: [0x5a4030, 0x6a4c36],
    litter: [0x8a5a2a, 0xa06c30, 0x6a4a28], fallen: [0xd0702a, 0xc04a22, 0xe0a030],
    key: [0xffe0b0, 3.0], fill: [0xc0946a, 0.8], rim: [0xffd090, 1.7], sky: 0xd8c0a0, gnd: 0x5a3a20, hemi: 0.9,
  },
};

// Soft slanted light shaft: a tall quad that fades to black at the edges (additive, so black is see-through).
function shaft(w, h, color) {
  const geo = new THREE.PlaneGeometry(w, h, 4, 8), pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color(color);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / w * 2, v = pos.getY(i) / h + 0.5;
    c.clone().multiplyScalar(Math.max(0, 1 - u * u) * Math.pow(v, 0.8) * 0.3).toArray(cols, i * 3);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
}

// Tiled detail for the floor (multiplies the vertex colours): small leaf-sized flecks, light and dark, so the ground
// has crisp texture close up instead of a soft smear. Mipmaps keep it calm far away.
function litterTexture(rng) {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const v = 205 + Math.floor(rng() * 50); data.fill(v, i * 4, i * 4 + 3); data[i * 4 + 3] = 255; }
  for (let k = 0; k < 1000; k++) { // leaf flecks, 2 to 5 px
    const cx = Math.floor(rng() * n), cy = Math.floor(rng() * n), w = 4 + Math.floor(rng() * 8), h = 2 + Math.floor(rng() * 3), v = rng() < 0.5 ? 160 + Math.floor(rng() * 35) : 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (((cy + y) % n) * n + (cx + x) % n) * 4; data.fill(v, i, i + 3); }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(24, 24); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  return tex;
}

export function build(params, ctx) {
  const L = LOOK[params.season], s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  group.add(far);

  // Forest floor: brown leaf litter with fallen leaves, plus dapples of sun that wander over it.
  const ph = [rng() * 6, rng() * 6], c = new THREE.Color(), c0 = new THREE.Color(L.litter[0]), c1 = new THREE.Color(L.litter[1]), c2 = new THREE.Color(L.litter[2]);
  const farC = new THREE.Color(L.litter[1]).lerp(new THREE.Color(L.haze), 0.45), sunSpot = new THREE.Color(0xc0c070), fall = L.fallen.map(h => new THREE.Color(h));
  const ground = terrain(s, {
    material: new THREE.MeshLambertMaterial({ vertexColors: true, map: litterTexture(rng) }), seg: 170, flat: 3, ramp: 4, farColor: farC,
    height: (x, z) => 0.12 * (Math.sin(x * 0.5 + ph[0]) + Math.sin(z * 0.6 + x * 0.3 + ph[1])),
    color: (x, z) => {
      const n = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7 + ph[0]) * 2), m = 0.5 + 0.5 * Math.sin(z * 1.3 - x * 0.5 + ph[1]);
      c.copy(c0).lerp(c1, n).lerp(c2, m * 0.5);
      const leaf = Math.sin(x * 3.1 + z * 1.9) * Math.sin(x * 1.7 - z * 2.9); // soft patches of fallen leaves
      if (leaf > 0.5) c.lerp(fall[(Math.floor(x * 0.5 + z * 0.4) & 3) % fall.length], 0.3 * smooth(0.5, 0.9, leaf));
      const dap = Math.sin(x * 0.55 + ph[0] + Math.sin(z * 0.45) * 1.6) * Math.sin(z * 0.6 + ph[1] - Math.sin(x * 0.5) * 1.4);
      c.lerp(sunSpot, Math.max(0, dap - 0.35) * 0.5);
      return c.lerp(farC, smooth(12, 19, Math.hypot(x, z))); // the floor melts into the haze colour at its edge
    },
  });
  group.add(ground.object);

  // Trees: trunks and crowns as instanced meshes (one draw call each). Broad trees have blobs of leaves, pines stacked cones.
  const N = 130, trees = [];
  for (let i = 0; i < N; i++) {
    const ang = rng() * Math.PI * 2, d = (6 + Math.pow(rng(), 0.55) * 90) * s, h = (6 + rng() * 7) * s;
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (Math.abs(x) < 2.6 * s && z > -2 * s) continue; // keep the camera's side and the props clear
    trees.push({ x, z, h, pine: rng() < 0.4, r: (0.3 + rng() * 0.25) * s, k: rng(), k2: rng() });
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 1, 1, 7), new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
  const blobs = trees.filter(t => !t.pine), pines = trees.filter(t => t.pine);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), blobs.length * 3);
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial({ flatShading: true }), pines.length * 4);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const put = (mesh, idx, x, y, z, sx, sy, sz, ry, color) => { m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), sc.set(sx, sy, sz)); mesh.setMatrixAt(idx, m); mesh.setColorAt(idx, color); };
  trees.forEach((t, i) => put(trunks, i, t.x, t.h / 2, t.z, t.r, t.h, t.r, 0, col.set(L.bark[i & 1]).multiplyScalar(0.8 + 0.4 * t.k)));
  blobs.forEach((t, i) => {
    for (let j = 0; j < 3; j++) {
      const rr = (2.2 + 1.8 * t.k) * s * (1 - 0.18 * j), a = j * 2.1 + t.k2 * 6;
      put(crowns, i * 3 + j, t.x + Math.cos(a) * rr * 0.45, t.h * (0.82 + 0.1 * j) + rr * 0.2, t.z + Math.sin(a) * rr * 0.45, rr, rr * 0.8, rr, a, col.set(L.leaf[(i + j) % L.leaf.length]).multiplyScalar(0.7 + 0.5 * t.k2));
    }
  });
  pines.forEach((t, i) => {
    for (let j = 0; j < 4; j++) {
      const w = (2.4 - j * 0.45) * s * (0.8 + 0.4 * t.k), hh = t.h * 0.34;
      put(cones, i * 4 + j, t.x, t.h * (0.35 + 0.2 * j) + hh / 2, t.z, w, hh, w, 0, col.set(L.pine[j & 1]).multiplyScalar(0.7 + 0.5 * t.k2));
    }
  });
  for (const mesh of [trunks, crowns, cones]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.frustumCulled = false; group.add(mesh); }

  // Light shafts and drifting spores / pollen.
  const shafts = [];
  for (let i = 0; i < 7; i++) {
    const sh = shaft((2 + rng() * 2.5) * s, 12 * s, 0xfff0b8);
    const a = -Math.PI / 2 + (rng() - 0.5) * 2.2, d = (5 + rng() * 14) * s;
    sh.position.set(Math.cos(a) * d, 6 * s, Math.sin(a) * d); sh.rotation.set(0, rng() * 3, 0.28); shafts.push({ sh, ph: rng() * 6 });
    group.add(sh);
  }
  const dust = motes(rng, { scale: s, count: 70, colors: [0xfff0c0, 0xffffff], size: 0.035, opacity: 0.5 });
  group.add(dust.object);

  const lights = lightRig({
    key: [L.key[0], L.key[1], [-4, 8, 4]], fill: [L.fill[0], L.fill[1], [5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [3, 5, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 10 * s, 90 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 4; fog.far = cam.distance * 24;
      for (const q of shafts) q.sh.rotation.z = 0.28 + 0.03 * Math.sin(t * 0.3 + q.ph);
      dust.update(t);
    },
  };
}
