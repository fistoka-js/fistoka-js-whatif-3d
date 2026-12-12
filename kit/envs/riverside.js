// Environment: riverside. A wide river flows from left to right all the time (streaks and flecks of foam slide
// downstream and the surface ripples) between grassy banks, with trees on the far bank, hills, sky and clouds. Props stand
// on the near bank with the river a good way behind them (spot "bank"), or float on the water in mid-river (spot "river").
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, lightRig } from './lib/parts.js';
import { terrain, clouds, sunSprites, smooth } from './lib/scenery.js';
import { fbm, noise3 } from '../props/lib/noise.js';

export const meta = {
  name: 'riverside',
  summary: 'A wide river always flowing between grassy banks, trees on the far bank. Props on the bank or floating mid-river.',
  notes: 'Suits rivers, streams, erosion, floods, fresh water, fishing, boats, valleys. The water flows left to right all the time. spot "river" with a "top" camera angle fills the frame with flowing water ("high" shows mostly water, the far bank at the top); spot "bank" shows the river behind the props.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'sunset'], default: 'day', doc: 'day = bright, sunset = warm orange light' },
    spot: { type: 'enum', values: ['bank', 'river'], default: 'bank', doc: 'bank = props stand on the grass with the river behind them; river = props float on the water in mid-river' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0x9ec9ee], [0, 0xd6ecf8], [0.1, 0xa4d2f2], [0.45, 0x5aa2e6], [1, 0x2f74d0]], haze: 0xc8e2f2, sunDir: [-0.45, 0.62, -0.65], sunColor: 0xfff6d8,
    key: [0xfff2dc, 3.0], rim: [0xcfe8ff, 1.8], fill: [0x9fc8ff, 0.8], sky: 0xb4dcf8, gnd: 0x4a6a3a, hemi: 1.0,
    grass: [0x5f9a42, 0x3f7a30], mud: 0x8a7350, bed: 0x5a4a36, deep: 0x1d5f8a, water: 0x3d93c4, light: 0x9fd6ee, leaf: [0x3f7f35, 0x2c6428], hill: 0x5f8a5a, cloud: 0xffffff,
  },
  sunset: {
    dome: [[-1, 0x6a4a58], [0, 0xf4c090], [0.06, 0xe8a088], [0.25, 0xb88aa8], [0.6, 0x6a6aa8], [1, 0x2e3670]], haze: 0xdca890, sunDir: [-0.2, 0.1, -0.97], sunColor: 0xffc890,
    key: [0xffcfa0, 2.6], rim: [0xff9a80, 2.0], fill: [0x8a90e0, 0.9], sky: 0xc09ab8, gnd: 0x4a3a40, hemi: 0.85,
    grass: [0x6a7a3a, 0x4a5a2c], mud: 0x7a5a44, bed: 0x4a3a30, deep: 0x24406a, water: 0x4a6a9a, light: 0xe0b098, leaf: [0x4a5a30, 0x343f24], hill: 0x6a6070, cloud: 0xffb89c,
  },
};

const FLOW = 1.3;   // flow speed (units of s per second)

function tree(rng, s, leaf, x, y, z) {
  const g = new THREE.Group(), h = (1.6 + rng() * 1.4) * s;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.12 * s, h, 6).translate(0, h / 2, 0), new THREE.MeshLambertMaterial({ color: 0x6a5038 })));
  const m = new THREE.MeshLambertMaterial({ color: leaf[rng() < 0.5 ? 0 : 1], flatShading: true });
  for (let i = 0; i < 3; i++) {
    const r = (0.55 + rng() * 0.35) * s, b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
    b.position.set((rng() - 0.5) * 0.6 * s, h + (i - 0.5) * 0.45 * s, (rng() - 0.5) * 0.6 * s); g.add(b);
  }
  g.position.set(x, y, z);
  return g;
}

export function build(params, ctx) {
  const L = LOOK[params.time], s = ctx.scale, rng = ctx.rng;
  // spot bank: the river (centre CZ, half width HW) runs well behind the props (CZ = -10.5 so even the "back" slot at the smallest scale still stands on level grass). spot river: the props float in mid-river
  // on the water (level 0) and the land is lifted so the banks stay above it.
  // Mid-river the water's highest ripple stays just under y = 0, so the props' ground shadows show on it cleanly.
  const onWater = params.spot === 'river', CZ = onWater ? 0 : -10.5, HW = onWater ? 3.4 : 2.6, LIFT = onWater ? 0.085 : 0, LEVEL = -0.12 + LIFT;
  const zc = x => CZ + 0.5 * Math.sin(x * 0.11 + 0.6) - 0.5 * Math.sin(0.6) + 0.25 * Math.sin(x * 0.27);   // the river bends gently (centre CZ at x = 0)
  const group = new THREE.Group(), far = new THREE.Group(), landG = new THREE.Group();
  landG.position.y = LIFT * s; group.add(landG);
  far.add(gradientDome(L.dome));
  far.add(sunSprites(new THREE.Vector3().fromArray(L.sunDir), L.sunColor, params.time === 'day' ? 28 : 36));
  group.add(far);
  group.add(clouds(rng, s, { color: L.cloud, opacity: 0.7, clusters: 6 }));

  // Land: level grass where the props stand, a muddy edge sloping down into the channel, the far bank rising to low hills.
  const g0 = new THREE.Color(L.grass[0]), g1 = new THREE.Color(L.grass[1]), mud = new THREE.Color(L.mud), bed = new THREE.Color(L.bed), c = new THREE.Color();
  const ground = (x, z) => {
    const d = Math.abs(z - zc(x)) / HW;                                  // 0 mid-river, 1 at the water's edge
    return -0.55 * (1 - smooth(0.75, 1.25, d)) + (z < zc(x) - HW - 4 ? 0.9 * smooth(0, 14, zc(x) - HW - 4 - z) * (0.6 + 0.4 * Math.sin(x * 0.2)) : 0);
  };
  const land = terrain(s, {
    seg: 110, size: 60, flat: 0, ramp: 0.001, far: true, farColor: L.hill,
    height: ground,
    color: (x, z, y) => {
      const d = Math.abs(z - zc(x)) / HW, n = fbm(5, x * 0.35, z * 0.35, 0, 2);
      c.copy(g0).lerp(g1, n);
      return c.lerp(mud, 1 - smooth(1.05, 1.35, d)).lerp(bed, 1 - smooth(0.7, 1.0, d));
    },
  });
  landG.add(land.object);

  // Trees and a few rocks along the far bank.
  for (let i = 0; i < 9; i++) {
    const x = (-14 + i * 3.4 + (rng() - 0.5) * 1.6), z = zc(x) - HW - 1.2 - rng() * 2.5;
    landG.add(tree(rng, s, L.leaf, x * s, ground(x, z) * s, z * s));
  }
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x7a746a, flatShading: true });
  for (let i = 0; i < 7; i++) {
    const x = (rng() - 0.5) * 16, side = i % 2 ? 1 : -1, z = zc(x) + side * (HW + 0.1 + rng() * 0.3), r = (0.12 + rng() * 0.18) * s;
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat); rk.position.set(x * s, (ground(x, z) + 0.02) * s, z * s); rk.scale.y = 0.6; landG.add(rk);
  }

  // Water: a strip following the channel; every frame its colours (streaks and foam flecks) slide downstream (+x) and
  // small ripples run along it. All pure functions of t.
  // Points are packed closest (about 0.06 units apart) near the props, where the camera looks, and spread out towards the
  // far ends, so the flecks stay smooth in a close-up without a huge mesh.
  const NX = 240, NZ = 48, WL = 60;
  const wg = new THREE.PlaneGeometry(2, 2 * HW * 1.08 * s, NX, NZ).rotateX(-Math.PI / 2);
  const wp = wg.attributes.position, wc = new Float32Array(wp.count * 3);
  for (let i = 0; i < wp.count; i++) {
    const u = wp.getX(i), x = WL / 2 * (0.3 * u + 0.7 * u * u * u);
    wp.setX(i, x * s); wp.setZ(i, wp.getZ(i) + zc(x) * s);
  }
  const base = wp.array.slice(), across = new Float32Array(wp.count);   // across: 0 mid-river, 1 at the water's edge (fixed, so worked out once)
  for (let i = 0; i < wp.count; i++) across[i] = Math.abs(base[i * 3 + 2] / s - zc(base[i * 3] / s)) / HW;
  wg.setAttribute('color', new THREE.BufferAttribute(wc, 3));   // BufferAttribute keeps `wc` itself (Float32BufferAttribute would copy it)
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.93 }));
  water.renderOrder = -4; group.add(water);
  const deep = new THREE.Color(L.deep), mid = new THREE.Color(L.water), light = new THREE.Color(L.light), foam = new THREE.Color(0xf2f8ff);
  function flow(t) {
    for (let i = 0; i < wp.count; i++) {
      const x = base[i * 3] / s, z = base[i * 3 + 2] / s, d = across[i], u = x - FLOW * t;
      // Streaks and flecks are stretched along the flow (noise squeezed across the river), so they read as moving water.
      // The noise is sheared (u and z mixed) so its grid never shows as square blocks; the flecks also change slowly as they go.
      const streak = noise3(11, u * 0.5 + z * 0.9, z * 3.2 - u * 0.35, 0.5), fleck = noise3(23, u * 0.9 + z * 0.8, z * 3.2 - u * 0.4, t * 0.4);
      wp.setY(i, s * (LEVEL + (0.018 * Math.sin(u * 3.1 + z * 1.7) + 0.01 * Math.sin(u * 5.3 - z * 2.9)) * (1 - d * 0.5)));
      c.copy(deep).lerp(mid, 0.3 + 0.6 * d).lerp(light, smooth(0.52, 0.72, streak) * 0.55);
      c.lerp(foam, smooth(0.72, 0.9, fleck) * 0.6 + smooth(0.88, 1.05, d) * 0.45);
      c.toArray(wc, i * 3);
    }
    wp.needsUpdate = true; wg.attributes.color.needsUpdate = true; wg.computeVertexNormals();
  }
  flow(0);

  const lights = lightRig({
    key: [L.key[0], L.key[1], [-5, 6, 5]], fill: [L.fill[0], L.fill[1], [5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [4, 4, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 20 * s, 140 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 3; fog.far = cam.distance * 30;
      flow(t);
    },
  };
}
