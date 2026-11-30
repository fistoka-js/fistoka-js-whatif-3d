// Environment: desert. Rolling sand dunes under a hot hazy sky with a big low sun, distant dune ridges and a few red
// mesas. Props stand on the sand at y = 0 (level near the props, dunes rise further out). Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, motes, lightRig } from './lib/parts.js';
import { terrain, clouds, sunSprites, smooth } from './lib/scenery.js';

export const meta = {
  name: 'desert',
  summary: 'A sand-dune desert: warm sand, hot hazy sky, big sun, distant dunes and mesas. Props stand on the sand.',
  notes: 'Suits heat, evaporation, drought, sand, deserts, sunburn, mirages, water scarcity. day = bright hot haze; sunset = orange glow. Sand ground is always on.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'sunset'], default: 'day', doc: 'day = bright hot haze, sunset = low orange sun' },
    sun: { type: 'number', min: 0, max: 1, default: 0.55, doc: 'how high the sun is: 0 = on the horizon, 1 = high overhead' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0xe8d2a8], [0, 0xf6e0b4], [0.02, 0xf0dcb8], [0.1, 0xa0c8e6], [0.5, 0x5a9cdc], [1, 0x3a80c8]],
    haze: 0xf0dcb4, sunColor: 0xfff0c8, key: [0xfff0d6, 3.2], rim: [0xffe0b0, 1.8], fill: [0xf0b878, 0.8], sky: 0xd8dcd0, gnd: 0xb8935a, hemi: 1.0,
    sand: [0xe6c68c, 0xcfa86c], far: [0xd8b87c, 0xc9a56e, 0xbf9660], mesa: [0xb4694a, 0x9a5a40], cloud: 0xfff4de,
  },
  sunset: {
    dome: [[-1, 0x6a4048], [0, 0xf2b070], [0.08, 0xe89a62], [0.3, 0xc4788a], [0.6, 0x6a5a98], [1, 0x2c3470]],
    haze: 0xe0a070, sunColor: 0xffc080, key: [0xffc690, 2.8], rim: [0xff9a6a, 2.2], fill: [0x8a7ac8, 0.9], sky: 0xb88aa0, gnd: 0x7a4a3a, hemi: 0.8,
    sand: [0xdca070, 0xc0805a], far: [0xa8684a, 0x985a44, 0x8a5040], mesa: [0x8a4438, 0x6e3a34], cloud: 0xf4a888,
  },
};

export function build(params, ctx) {
  const L = LOOK[params.time], s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  const el = 0.04 + 0.8 * params.sun;
  const sunDir = new THREE.Vector3(-0.45, el, -0.8);
  far.add(sunSprites(sunDir, L.sunColor, 34 + 10 * (1 - params.sun)));
  group.add(far);
  group.add(clouds(rng, s, { color: L.cloud, opacity: 0.35, clusters: 3, h0: 18, h1: 34 }));

  // Near ground: sand with soft wind ripples and dunes that start a few units from the props.
  const ph = [rng() * 6, rng() * 6];
  const a = new THREE.Color(L.sand[0]), b = new THREE.Color(L.sand[1]), c = new THREE.Color();
  const dune = (x, z) => 0.4 * (Math.sin(x * 0.3 + z * 0.14 + ph[0]) + 0.6 * Math.sin(z * 0.5 - x * 0.2 + ph[1]) + 0.6);
  const ground = terrain(s, {
    flat: 2.5, ramp: 4, farColor: new THREE.Color(L.sand[0]).lerp(b, 0.5),
    height: dune,
    color: (x, z, y) => {
      const rip = 0.5 + 0.5 * Math.sin((x * 0.8 + z * 1.6) * 1.6 + Math.sin(z * 0.7) * 2);
      const slope = Math.sin(x * 0.3 + z * 0.14 + ph[0]); // lee side of a dune is in shade
      return c.copy(a).lerp(b, 0.12 + 0.3 * rip + 0.4 * Math.max(0, -slope) * smooth(2.5, 7, Math.hypot(x, z)));
    },
  });
  group.add(ground.object);

  // Distant dune ridges (big flattened domes, hazier and paler the further away) and a few red mesas.
  const domeGeo = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + rng() * 0.3, d = (80 + rng() * 110) * s, w = (30 + rng() * 40) * s;
    const m = new THREE.Mesh(domeGeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(L.far[i % 3]) }));
    m.scale.set(w, (2 + rng() * 4.5) * s, w * 0.45);
    m.position.set(Math.cos(ang) * d, -0.3 * s, Math.sin(ang) * d); m.rotation.y = -ang + (rng() - 0.5) * 0.5;
    group.add(m);
  }
  const mesaGeo = new THREE.CylinderGeometry(0.8, 1, 1, 9, 4, false);
  const mp = mesaGeo.attributes.position, mc = new Float32Array(mp.count * 3), m0 = new THREE.Color(L.mesa[0]), m1 = new THREE.Color(L.mesa[1]);
  for (let i = 0; i < mp.count; i++) new THREE.Color().copy(m0).lerp(m1, 0.5 + 0.5 * Math.sin(mp.getY(i) * 14)).toArray(mc, i * 3); // rock bands
  mesaGeo.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3));
  for (let i = 0; i < 4; i++) {
    const ang = -Math.PI / 2 + (rng() - 0.5) * 2.4, d = (95 + rng() * 40) * s, w = (7 + rng() * 8) * s;
    const m = new THREE.Mesh(mesaGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    m.scale.set(w, (7 + rng() * 6) * s, w * 0.7); m.position.set(Math.cos(ang) * d, 3.5 * s, Math.sin(ang) * d); m.rotation.y = rng() * 3;
    group.add(m);
  }

  // A few saguaro cacti and dry bushes in the middle distance, clear of the props.
  const cactMat = new THREE.MeshLambertMaterial({ color: 0x5f8a4a }), bush = new THREE.MeshLambertMaterial({ color: L.far[2] });
  for (let i = 0; i < 9; i++) {
    const ang = i < 7 ? -Math.PI / 2 + (rng() - 0.5) * 2.4 : rng() * Math.PI * 2, d = (6 + rng() * 14) * s, h = (0.7 + rng() * 0.8) * s, g = new THREE.Group();
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (Math.abs(x) < 2.2 * s && z > -1 * s) continue;
    if (i % 3 === 2) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 * s, 0), bush); b.scale.y = 0.6; b.position.y = 0.15 * s; g.add(b); }
    else {
      const r = 0.09 * s, trunk = new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 3, 8), cactMat); trunk.position.y = h / 2 + r; g.add(trunk);
      for (const sd of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.75, h * 0.35, 3, 8), cactMat); arm.position.set(sd * r * 2.6, h * (0.5 + 0.15 * sd), 0); g.add(arm);
        const el = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.75, r * 3, 3, 8), cactMat); el.rotation.z = Math.PI / 2; el.position.set(sd * r * 1.4, h * (0.5 + 0.15 * sd) - h * 0.15, 0); g.add(el);
      }
    }
    g.position.set(x, dune(x / s, z / s) * s * smooth(2.5, 6.5, Math.hypot(x, z) / s), z); group.add(g);
  }

  const dust = motes(rng, { scale: s, count: 50, colors: [0xfff0d0, 0xe8c890], size: 0.035, opacity: 0.3 });
  group.add(dust.object);

  const sx = -1;
  const lights = lightRig({
    key: [L.key[0], L.key[1], [sx * 5, Math.max(3, el * 8), 5]], fill: [L.fill[0], L.fill[1], [-sx * 5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [-sx * 4, 4, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 20 * s, 140 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 3; fog.far = cam.distance * 30;
      dust.update(t);
    },
  };
}
