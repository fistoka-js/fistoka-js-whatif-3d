// Environment: street (a city street). A street-level view: asphalt road with lane dashes and pavements, a canyon of buildings on both
// sides (windows painted by a texture) and a skyline of tall towers at the end. Day, or night with lit windows and street
// lamps. Props stand on the road at y = 0. Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, pointLayer, motes, lightRig } from './lib/parts.js';
import { sunSprites, smooth } from './lib/scenery.js';
import { glowSprite } from '../engine/materials.js';

export const meta = {
  name: 'street',
  summary: 'A street in a city: road, pavements, buildings both sides, a skyline ahead. Day or night with lit windows and street lamps.',
  notes: 'Suits cities, traffic, pollution, skyscrapers, power grids and blackouts, urban life, crowds, buildings, street, rush hour, noise, night life. night = dark with lit windows and lamps. Props stand on the road.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'night'], default: 'day', doc: 'day = daylight, night = dark sky with lit windows and street lamps' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0xcfdbe6], [0, 0xe4edf4], [0.1, 0xb8d4ec], [0.5, 0x6aa4e0], [1, 0x3f80cc]],
    haze: 0xd2e0ec, key: [0xfff2dc, 3.0], rim: [0xcfe4ff, 1.8], fill: [0x9cc0f0, 0.9], sky: 0xbcd8f4, gnd: 0x707478, hemi: 1.0,
    wall: [0xcfc8bc, 0xa8b4c4, 0xd8c6a8, 0x9aa6b6, 0xe0d8c8, 0xb8a898], road: 0x4a4d52, pave: 0xb4b2ac, dash: 0xf2ecd8, dim: 1,
  },
  night: {
    dome: [[-1, 0x05060c], [0, 0x3a2a40], [0.06, 0x2a2440], [0.3, 0x10142c], [1, 0x04060f]],
    haze: 0x20233a, key: [0xb4c4ff, 1.4], rim: [0x9a8cff, 1.8], fill: [0xff9a50, 0.7], sky: 0x40507c, gnd: 0x1a1a26, hemi: 0.75,
    wall: [0xcfc8bc, 0xa8b4c4, 0xd8c6a8, 0x9aa6b6, 0xe0d8c8, 0xb8a898], road: 0x30323a, pave: 0x4a4a52, dash: 0xc8c0a0, dim: 0.22,
  },
};

// Window texture: 4 x 8 windows per tile. Day: dark-blue glass in pale walls. Night: walls dark, a random share of windows
// lit (an emissive map). Plain DataTexture so it works without a browser.
function windowTexture(rng, kind) {
  const W = 32, H = 64, data = new Uint8Array(W * H * 4);
  for (let wy = 0; wy < 8; wy++) for (let wx = 0; wx < 4; wx++) {
    const lit = rng() < 0.5, warm = rng() < 0.75;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const win = x >= 1 && x <= 6 && y >= 2 && y <= 6, i = ((wy * 8 + y) * W + wx * 8 + x) * 4;
      let r, g, b;
      if (kind === 'day') { [r, g, b] = win ? [118, 146, 172] : [255, 255, 255]; }
      else if (kind === 'wall') { [r, g, b] = win ? [60, 70, 90] : [255, 255, 255]; }
      else { [r, g, b] = win && lit ? (warm ? [255, 206, 120] : [190, 220, 255]) : [0, 0, 0]; } // emissive
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  return tex;
}

function noiseTexture(rng) {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const v = 215 + Math.floor(rng() * 40); data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}

export function build(params, ctx) {
  const L = LOOK[params.time], night = params.time === 'night', s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  if (night) far.add(pointLayer({ rng, count: 250, size: 1.6, colors: [0xffffff, 0xcfe0ff], place: r => {
    const u = 0.15 + r() * 0.85, a = r() * Math.PI * 2, q = Math.sqrt(1 - u * u);
    return [Math.cos(a) * q * 380, u * 380, Math.sin(a) * q * 380];
  } }));
  else far.add(sunSprites(new THREE.Vector3(-0.4, 0.6, -0.7), 0xfff6d8, 24));
  group.add(far);

  // Road, pavements and the flat ground under the buildings.
  const ROAD = 2.4 * s, PAVE = 3.7 * s, LEN = 420 * s, zc = -150 * s;
  const tex = noiseTexture(rng); tex.repeat.set(6, 120);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD, LEN).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: L.road, map: tex }));
  road.position.set(0, 0, zc); road.renderOrder = -5; group.add(road);
  const paveMat = new THREE.MeshLambertMaterial({ color: L.pave });
  for (const sd of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(PAVE - ROAD, 0.16 * s, LEN), paveMat);
    p.position.set(sd * (ROAD + PAVE) / 2, 0.08 * s - 0.001, zc); group.add(p);
  }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(400 * s, LEN).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color(L.pave).multiplyScalar(0.8) }));
  under.position.set(0, -0.04 * s, zc); under.renderOrder = -6; group.add(under);
  // Centre-line dashes: one instanced mesh, 3 world units apart.
  const nd = 60, dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16 * s, 1.5 * s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(L.dash).multiplyScalar(night ? 0.55 : 0.8) }), nd);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < nd; i++) { m4.makeTranslation(0, 0.006 * s, (24 - i * 3.2) * s); dashes.setMatrixAt(i, m4); }
  dashes.renderOrder = -4; group.add(dashes);

  // Buildings: two rows each side of the road, getting taller towards the far end (a skyline), plus a wall of towers.
  const sideTex = windowTexture(rng, night ? 'wall' : 'day'), glowTex = night ? windowTexture(rng, 'glow') : null;
  const roofMats = L.wall.map(h => new THREE.MeshLambertMaterial({ color: new THREE.Color(h).multiplyScalar(L.dim * 0.8) }));
  const sideMats = L.wall.map(h => {
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(h).multiplyScalar(L.dim), map: sideTex });
    if (night) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = glowTex; }
    return m;
  });
  function tower(x, z, w, d, h, k) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv; // windows keep their size: repeat by the building's real width and height
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((w + d) / 2) / (8 * s), uv.getY(i) * h / (16 * s));
    g.clearGroups(); g.addGroup(0, 12, 0); g.addGroup(12, 6, 1); g.addGroup(24, 12, 0); // sides, roof, sides: the unseen underside is dropped (fewer draw calls)
    const m = new THREE.Mesh(g, [sideMats[k], roofMats[k]]);
    m.position.set(x, h / 2, z); m.userData.half = [w / 2, h / 2, d / 2]; group.add(m); towers.push(m);
  }
  const towers = [];
  for (const sd of [-1, 1]) for (let row = 0; row < 2; row++) {
    let z = 22 * s;
    while (z > -190 * s) {
      const w = (10 + rng() * 8) * s, d = (11 + rng() * 9) * s, depthK = Math.min(1, Math.max(0, (-z / s) / 170));
      const h = (18 + rng() * 16 + depthK * (30 + rng() * 70) + row * 14 * rng()) * s;
      tower(sd * (PAVE + (w / 2) + row * 16 * s + 0.5 * s + rng() * 2 * s), z - d / 2, w, d, h, Math.floor(rng() * L.wall.length));
      z -= d + (1 + rng() * 2.5) * s;
    }
  }
  for (let i = 0; i < 9; i++) { // skyline wall at the end of the street
    const w = (14 + rng() * 14) * s, h = (50 + rng() * 80) * s;
    tower((i - 4) * 17 * s + (rng() - 0.5) * 6 * s, -(185 + rng() * 25) * s, w, w, h, Math.floor(rng() * L.wall.length));
  }

  // Night: street lamps along both pavements (pole + warm glow).
  const lamps = [];
  if (night) {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x2a2c34 });
    for (const sd of [-1, 1]) for (let i = 0; i < 12; i++) {
      const z = (8 - i * 14 - (sd > 0 ? 7 : 0)) * s, x = sd * (ROAD + 0.8 * s);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 4.2 * s, 6), poleMat); pole.position.set(x, 2.1 * s, z); group.add(pole); lamps.push(pole);
      const lamp = glowSprite(0xffc878, 3.2 * s, 1); lamp.position.set(x, 4.3 * s, z); lamp.material.fog = true; group.add(lamp); lamps.push(lamp);
    }
  }

  const dust = motes(rng, { scale: s, count: 40, colors: [0xffffff, 0xffe8c0], size: 0.03, opacity: night ? 0.4 : 0.22 });
  group.add(dust.object);

  const lights = lightRig({
    key: [L.key[0], L.key[1], [-5, 7, 5]], fill: [L.fill[0], L.fill[1], [5, 1, 4]],
    rim: [L.rim[0], L.rim[1], [4, 4, -6]], sky: L.sky, ground: L.gnd, hemi: L.hemi,
  });
  const fog = new THREE.Fog(L.haze, 20 * s, 150 * s);
  return {
    object: group, lights, fog, background: L.haze,
    update(t, cam) {
      far.position.fromArray(cam.position);
      fog.near = cam.distance * 3; fog.far = cam.distance * 28;
      // Hide any tower close to the camera (an orbit or pull-out would otherwise end up inside or against a wall).
      const cx = cam.position[0], cy = cam.position[1], cz = cam.position[2], sinEl = (cy - cam.target[1]) / cam.distance;
      const r = Math.max(8 * s, cam.distance * 2) * (1 - smooth(0.25, 0.55, sinEl)); // a high camera looks down on the rows, so it keeps them
      for (const m of towers) {
        const [hx, hy, hz] = m.userData.half, p = m.position;
        const dx = Math.max(0, Math.abs(cx - p.x) - hx), dy = Math.max(0, Math.abs(cy - p.y) - hy), dz = Math.max(0, Math.abs(cz - p.z) - hz);
        m.visible = dx * dx + dy * dy + dz * dz > r * r;
      }
      for (const m of lamps) m.visible = m.position.distanceTo(new THREE.Vector3(cx, cy, cz)) > cam.distance * 0.6; // not a pole in the lens
      dust.update(t);
    },
  };
}
