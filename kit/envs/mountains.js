// Environment: mountains. High-altitude rocky ground with boulders and patches of snow, snowy peaks all round in two
// hazy layers, a deep thin-air blue sky and clouds drifting among the summits. Props stand on the rock at y = 0.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, motes, lightRig } from './lib/parts.js';
import { terrain, peakGeometry, clouds, sunSprites, smooth } from './lib/scenery.js';

export const meta = {
  name: 'mountains',
  summary: 'High in the mountains: rocky ground, boulders, snow patches, snowy peaks all round, deep blue thin sky. Day or sunset.',
  notes: 'Suits mountains and climbing, Everest, altitude and thin air, snow and avalanches, glaciers, tectonics and how mountains form, erosion, volcanoes at a distance, weather and clouds, cold. Props stand on the rock.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'sunset'], default: 'day', doc: 'day = bright snow under a deep blue sky, sunset = pink and gold light on the peaks' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0xa8c8e8], [0, 0xc8e0f4], [0.05, 0x9cc4ee], [0.3, 0x4a88d8], [1, 0x1c4ca8]], haze: 0xb4d0ec, sunDir: [-0.5, 0.55, -0.65], sunColor: 0xfffae8,
    key: [0xfff6e8, 3.2], rim: [0xd0e4ff, 2.0], fill: [0x90b4f0, 0.8], sky: 0xa8ccf4, gnd: 0xa0a0a8, hemi: 1.05,
    rock: [0xb09f86, 0x6a5c4c, 0xcdbfa4], snow: 0xf6f9fd, gsnow: 0xf6f9fd, peakRock: [0x7a7468, 0x5e5a56], cap: 0xffffff, cloud: 0xffffff, boulder: 0x7a7468,
  },
  sunset: {
    dome: [[-1, 0x5a4458], [0, 0xf0b894], [0.05, 0xdc9ca0], [0.25, 0x9a7ab8], [0.6, 0x4a4a98], [1, 0x1c2864]], haze: 0xd0a0a0, sunDir: [-0.25, 0.1, -0.96], sunColor: 0xffd0a0,
    key: [0xffc898, 2.8], rim: [0xff9a80, 2.2], fill: [0x8a90e0, 0.9], sky: 0xb898c0, gnd: 0x3a3040, hemi: 0.65,
    rock: [0x433f4c, 0x2e2b38, 0x4e4756], snow: 0xf0dcea, gsnow: 0x8a7488, peakRock: [0x5e5868, 0x474250], cap: 0xffe4dc, cloud: 0xf4b0a0, boulder: 0x5a5662,
  },
};

export function build(params, ctx) {
  const L = LOOK[params.time], s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  far.add(sunSprites(new THREE.Vector3().fromArray(L.sunDir), L.sunColor, params.time === 'day' ? 22 : 34));
  group.add(far);
  group.add(clouds(rng, s, { color: L.cloud, opacity: 0.6, clusters: 6, h0: 6, h1: 16, d0: 45, d1: 110 }));

  // Ground: grey-brown rock, rubble-bumpy, with white snow lying in patches. Level near the props.
  const ph = [rng() * 6, rng() * 6], c = new THREE.Color(), r0 = new THREE.Color(L.rock[0]), r1 = new THREE.Color(L.rock[1]), r2 = new THREE.Color(L.rock[2]), snow = new THREE.Color(L.gsnow);
  const hf = (x, z) => 0.3 * (Math.sin(x * 0.8 + ph[0]) * Math.sin(z * 0.9 + ph[1]) + 0.5 * Math.sin(x * 2.1 + z * 1.7));
  const ground = terrain(s, {
    seg: 150, flat: 3, ramp: 4, farColor: new THREE.Color(L.rock[1]).lerp(new THREE.Color(L.snow), 0.45),
    height: hf,
    color: (x, z, y) => {
      const n = 0.5 + 0.5 * Math.sin(x * 0.6 + Math.sin(z * 0.5 + ph[0]) * 2), grit = Math.sin(x * 2.9 + z * 1.9) * Math.sin(x * 1.7 - z * 2.5);
      c.copy(r0).lerp(r1, n).lerp(r2, Math.max(0, grit) * 0.4);
      const patch = Math.sin(x * 0.33 + ph[1] + Math.sin(z * 0.28) * 2) * Math.sin(z * 0.37 - ph[0] + Math.sin(x * 0.3) * 1.7);
      return c.lerp(snow, smooth(0.12, 0.45, patch) * 0.95 * smooth(2.5, 6, Math.hypot(x, z)));
    },
  });
  group.add(ground.object);

  // Peaks: a near ring of dark rock with white caps, and a bigger, paler ring behind (the fog does the paling).
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [n, d0, d1, w0, w1, h0, h1] of [[12, 95, 135, 16, 26, 20, 34], [14, 150, 230, 34, 54, 38, 62]]) {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.4, d = (d0 + rng() * (d1 - d0)) * s, w = (w0 + rng() * (w1 - w0)) * s, h = (h0 + rng() * (h1 - h0)) * s;
      const g = peakGeometry(rng, { seg: 10, rows: 9, rock: L.peakRock[0], rock2: L.peakRock[1], snow: L.cap, snowLine: 0.2 + 0.18 * rng(), jag: 0.28 });
      const m = new THREE.Mesh(g, mat);
      m.scale.set(w, h, w * 0.8); m.position.set(Math.cos(ang) * d, -1 * s, Math.sin(ang) * d); m.rotation.y = rng() * 6;
      group.add(m);
    }
  }
  // Boulders lying about on the slope, clear of the props.
  const bm = new THREE.MeshLambertMaterial({ color: L.boulder, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const ang = i < 12 ? -Math.PI / 2 + (rng() - 0.5) * 2.4 : rng() * Math.PI * 2, d = (5 + rng() * 22) * s, r = (0.3 + rng() * 1.1) * s;
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (Math.abs(x) < 2.2 * s && z > -1 * s) continue;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), bm);
    m.scale.y = 0.6 + rng() * 0.4; m.rotation.set(rng() * 3, rng() * 3, rng() * 3); m.position.set(x, hf(x / s, z / s) * smooth(3, 7, Math.hypot(x, z) / s) * s + r * 0.3, z); group.add(m);
  }

  const dust = motes(rng, { scale: s, count: 50, colors: [0xffffff, 0xdfeeff], size: 0.035, opacity: 0.35 }); // blown snow crystals
  group.add(dust.object);

  const lights = lightRig({
    key: [L.key[0], L.key[1], [-5, 6, 5]], fill: [L.fill[0], L.fill[1], [5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [4, 4, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 20 * s, 250 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 5; fog.far = cam.distance * 60;
      dust.update(t);
    },
  };
}
