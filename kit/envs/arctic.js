// Environment: arctic. A snow and ice field under a pale sky, with jagged blue-white ice ridges far away and chunks of ice
// scattered about. At night: stars and (optionally) a green aurora. Props stand on the snow at y = 0.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, pointLayer, motes, lightRig } from './lib/parts.js';
import { terrain, peakGeometry, sunSprites } from './lib/scenery.js';

export const meta = {
  name: 'arctic',
  summary: 'A snow and ice field: pale sky, distant ice ridges, ice chunks. Option: night with stars and an aurora. Props stand on the snow.',
  notes: 'Suits cold, polar regions, ice and glaciers, melting, penguins and polar bears, freezing, winter, climate, the aurora, Antarctica (for the night sky or stars use space instead). night = dark blue with stars; aurora adds green curtains at night.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'night'], default: 'day', doc: 'day = pale low-sun daylight, night = dark blue with stars' },
    aurora: { type: 'bool', default: true, doc: 'green northern-lights curtains in the night sky (only at night)' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0xdce8f0], [0, 0xeef4f8], [0.02, 0xdce9f2], [0.1, 0x9ac0e8], [0.5, 0x4a88d0], [1, 0x2c64b4]],
    haze: 0xe2edf4, sunColor: 0xfff4e0, key: [0xfff6ea, 2.8], rim: [0xcfe4ff, 1.8], fill: [0x9cc0f0, 1.0], sky: 0xcfe2f6, gnd: 0x7a9cc4, hemi: 1.0,
    snow: [0xeef4fb, 0x9ebde2], dim: 1, ice: [0x90c0e8, 0x6aa0d4], cap: 0xf4f9fd, chunk: 0x8cc4ec,
  },
  night: {
    dome: [[-1, 0x04070f], [0, 0x1a3050], [0.08, 0x10213c], [0.4, 0x070f24], [1, 0x02040c]],
    haze: 0x12243c, sunColor: 0xdbe8ff, key: [0xb4c8ff, 1.3], rim: [0x7ab8ff, 1.6], fill: [0x40607a, 0.6], sky: 0x506a80, gnd: 0x141c28, hemi: 0.55,
    snow: [0xdce6f4, 0xb8c8e0], dim: 0.3, ice: [0x7aa0cc, 0x5a80b0], cap: 0xc4d8f0, chunk: 0x7aa8d4,
  },
};

// One curtain of aurora: a tall wavy strip, bright green at the bottom edge fading up to violet and black (additive, so
// black = see-through). Vertical streaks come from the colours alone.
function curtain(rng, w, h, hue) {
  const geo = new THREE.PlaneGeometry(w, h, 64, 8);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const ph = [rng() * 6, rng() * 6, rng() * 6], c = new THREE.Color(), bot = new THREE.Color(hue), top = new THREE.Color(0x3a9a68);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), v = pos.getY(i) / h + 0.5; // v: 0 bottom .. 1 top
    pos.setZ(i, 14 * Math.sin(x * 0.012 + ph[0]) + 7 * Math.sin(x * 0.03 + ph[1]));
    const streak = 0.55 + 0.45 * Math.sin(x * 0.11 + ph[2] + Math.sin(x * 0.05) * 2);
    const fade = Math.pow(1 - v, 1.6) * (0.25 + 0.75 * Math.min(1, v * 14)); // soft bottom edge, long fade up
    c.copy(bot).lerp(top, Math.min(1, v * 1.3)).multiplyScalar(fade * streak * 2.2).toArray(cols, i * 3);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  m.frustumCulled = false;
  return m;
}

export function build(params, ctx) {
  const L = LOOK[params.time], night = params.time === 'night', s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  const sunDir = night ? new THREE.Vector3(0.5, 0.3, -0.8) : new THREE.Vector3(-0.5, 0.2, -0.8);
  far.add(sunSprites(sunDir, L.sunColor, night ? 12 : 30, night ? 0.9 : 0.9)); // the moon at night, a low sun by day
  group.add(far);

  const curtains = [];
  if (night) {
    far.add(pointLayer({ rng, count: 700, size: 2.0, colors: [0xffffff, 0xcfe0ff], place: r => {
      const u = 0.06 + r() * 0.94, a = r() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      return [Math.cos(a) * q * 380, u * 380, Math.sin(a) * q * 380];
    } }));
    if (params.aurora) {
      for (let i = 0; i < 3; i++) {
        const m = curtain(rng, 420, 150 + rng() * 60, i === 1 ? 0x30ffa0 : 0x50ff60);
        const a = -Math.PI / 2 + (i - 1) * 0.9 + (rng() - 0.5) * 0.3, d = 300 + i * 20;
        m.position.set(Math.cos(a) * d, 25 + i * 14, Math.sin(a) * d); m.rotation.y = -a - Math.PI / 2;
        far.add(m); curtains.push({ m, x: m.position.x, ph: rng() * 6 });
      }
    }
  }

  // Snow: soft drifts, wind-crust lines in a slightly bluer white. Level near the props.
  const ph = [rng() * 6, rng() * 6], a = new THREE.Color(L.snow[0]).multiplyScalar(L.dim), b = new THREE.Color(L.snow[1]).multiplyScalar(L.dim), c = new THREE.Color();
  const ground = terrain(s, {
    flat: 3, ramp: 5, farColor: new THREE.Color(L.snow[0]).lerp(new THREE.Color(L.snow[1]), 0.35).multiplyScalar(L.dim),
    height: (x, z) => 0.26 * (Math.sin(x * 0.35 + ph[0]) * Math.sin(z * 0.3 + ph[1]) + 0.5 * Math.sin(x * 0.8 + z * 0.6)),
    color: (x, z) => {
      const crust = 0.5 + 0.5 * Math.sin(z * 1.4 + Math.sin(x * 0.6 + ph[0]) * 2.5);
      const drift = 0.5 + 0.5 * Math.sin(x * 0.4 + ph[1] + Math.sin(z * 0.5) * 2);
      return c.copy(a).lerp(b, 0.15 + 0.45 * drift + 0.3 * crust);
    },
  });
  group.add(ground.object);

  // Distant ice ridges: faceted blue-white peaks in a ring, hazier the further away.
  const icy = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 + rng() * 0.3, d = (90 + rng() * 80) * s, w = (18 + rng() * 24) * s, h = (5 + rng() * 8) * s;
    const g = peakGeometry(rng, { seg: 7, rows: 6, rock: L.ice[0], rock2: L.ice[1], snow: L.cap, snowLine: 0.45 + 0.2 * rng(), jag: 0.3 });
    const m = new THREE.Mesh(g, icy);
    m.scale.set(w, h, w * 0.7); m.position.set(Math.cos(ang) * d, -0.5 * s, Math.sin(ang) * d); m.rotation.y = rng() * 6;
    group.add(m);
  }
  // Ice chunks lying about in the middle distance (clear of the props).
  const chunkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(L.chunk).multiplyScalar(night ? 0.55 : 1), roughness: 0.25, flatShading: true });
  for (let i = 0; i < 12; i++) {
    const ang = i < 9 ? -Math.PI / 2 + (rng() - 0.5) * 2.4 : rng() * Math.PI * 2, d = (6 + rng() * 22) * s, r = (0.25 + rng() * 0.8) * s;
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (Math.abs(x) < 2.2 * s && z > -1 * s) continue;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), chunkMat);
    m.scale.set(1.2, 0.35 + rng() * 0.4, 0.8 + rng() * 0.5); m.position.set(x, r * 0.3, z); m.rotation.y = rng() * 6;
    group.add(m);
  }

  const dust = motes(rng, { scale: s, count: 70, colors: [0xffffff, 0xdfeeff], size: 0.04, opacity: night ? 0.45 : 0.55 }); // drifting snow
  group.add(dust.object);

  const sx = night ? 1 : -1;
  const lights = lightRig({
    key: [L.key[0], L.key[1], [sx * 5, 4, 5]], fill: [L.fill[0], L.fill[1], [-sx * 5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [-sx * 4, 4, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 20 * s, 150 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 3; fog.far = cam.distance * 30;
      for (const q of curtains) { q.m.position.x = q.x + 10 * Math.sin(t * 0.07 + q.ph); q.m.material.opacity = 0.75 + 0.25 * Math.sin(t * 0.5 + q.ph); }
      dust.update(t);
    },
  };
}
