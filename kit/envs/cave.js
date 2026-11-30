// Environment: cave. An underground chamber: rough layered rock walls and a domed ceiling, stalactites and stalagmites, a
// rock floor, dim warm light with a pool of light round the props, and (optionally) a shaft of daylight from a hole in the
// roof. Props stand on the floor at y = 0. Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { motes, lightRig } from './lib/parts.js';
import { terrain, smooth } from './lib/scenery.js';
import { glowSprite } from '../engine/materials.js';

export const meta = {
  name: 'cave',
  summary: 'Inside a cave: layered rock walls and ceiling, stalactites, rock floor, dim warm light, optional shaft of daylight. Props stand on the floor.',
  notes: 'Suits underground, geology, rocks and minerals, strata and fossils, caves and bats, mining, magma and the Earth\'s crust, darkness, echoes, hiding places, stalactites and crystals. skylight adds a beam of daylight from the roof.',
  ground: () => true,
  params: {
    skylight: { type: 'bool', default: true, doc: 'a shaft of daylight falling from a hole in the roof' },
  },
};

// Fine grit tiled over the floor (multiplies vertex colours) so close-up rock is crisp, not blocky. 256px, mipmapped.
function gritTexture(rng) {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const v = 200 + Math.floor(rng() * 55); data.fill(v, i * 4, i * 4 + 3); data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(40, 40); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; // 8: renderer not reachable here; three clamps to the GPU max
  return tex;
}

const R = 20, H = 10; // chamber radius and height, in units of s
const BANDS = [0x6e665c, 0x9a9080, 0x585248, 0x80786a, 0xa8a08c, 0x45413a]; // rock strata colours

export function build(params, ctx) {
  const s = ctx.scale, rng = ctx.rng, group = new THREE.Group();
  const ph = [rng() * 9, rng() * 9, rng() * 9];
  // Smooth bumpy noise of a position (used for the wall shape and colour).
  const noise = (x, y, z) => 0.5 * Math.sin(x * 0.55 + ph[0] + Math.sin(y * 0.4 + z * 0.3)) * Math.sin(z * 0.5 + ph[1] + Math.sin(x * 0.35)) + 0.3 * Math.sin(x * 1.3 + y * 0.9 + ph[2]) * Math.sin(z * 1.1 - y * 0.7) + 0.2 * Math.sin(x * 2.9 + z * 2.3 + y * 1.7);

  // Walls and ceiling: the top half of a squashed sphere seen from inside, pushed in and out by noise, with strata
  // colours by height (bent by the noise), flat-shaded so it looks chiselled.
  const geo = new THREE.SphereGeometry(1, 72, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color(), c2 = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i), dy = pos.getY(i), dz = pos.getZ(i);
    const n = noise(dx * R, dy * H, dz * R), k = 1 + 0.17 * n * (1 - 0.5 * dy);
    pos.setXYZ(i, dx * R * k * s, dy * H * (0.92 + 0.12 * n) * s, dz * R * k * s);
    const band = dy * H * 1.5 + 1.5 * n, f = band - Math.floor(band / BANDS.length) * BANDS.length, bi = Math.floor(f);
    // Wide soft blend between strata, edges wobbled by finer noise so no straight hard line shows.
    const edge = smooth(0.1, 0.9, f - bi + 0.25 * noise(dx * 25, dy * 25, dz * 25));
    c.set(BANDS[bi % BANDS.length]).lerp(c2.set(BANDS[(bi + 1) % BANDS.length]), edge);
    c.lerp(c2.set(0x6a645a), 0.3).multiplyScalar(0.85 + 0.25 * noise(dx * 40, dy * 40, dz * 40)).toArray(cols, i * 3);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const walls = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide }));
  walls.renderOrder = -8; group.add(walls);

  // Floor: dark rock with pebbles and paler damp patches. Level near the props, a little rubble further out.
  const f0 = new THREE.Color(0x66645f), f1 = new THREE.Color(0x484745), f2 = new THREE.Color(0x84827c), fc = new THREE.Color();
  const floor = terrain(s, {
    size: 64, seg: 110, flat: 4, ramp: 5, far: false,
    material: new THREE.MeshLambertMaterial({ vertexColors: true, map: gritTexture(rng) }),
    height: (x, z) => 0.22 * (Math.sin(x * 0.7 + ph[0]) * Math.sin(z * 0.8 + ph[1]) + 0.5 * Math.sin(x * 1.9 + z * 1.4)),
    color: (x, z) => {
      const n = 0.5 + 0.5 * noise(x, 0, z), peb = Math.sin(x * 7.3 + z * 4.1) * Math.sin(x * 4.7 - z * 6.3);
      fc.copy(f1).lerp(f0, n).lerp(f2, Math.max(0, peb - 0.35) * 1.3);
      return fc.multiplyScalar(0.85 + 0.15 * Math.sin(x * 0.4 + z * 0.3));
    },
  });
  group.add(floor.object);

  // Stalactites hang from the ceiling, stalagmites rise from the floor, and boulders lie about.
  const rock = new THREE.MeshLambertMaterial({ color: 0x8a7a66, flatShading: true });
  const rockDark = new THREE.MeshLambertMaterial({ color: 0x6a5c4c, flatShading: true });
  const ceilY = rho => H * 0.92 * Math.sqrt(Math.max(0, 1 - (rho / R) * (rho / R)));
  for (let i = 0; i < 34; i++) {
    const a = rng() * Math.PI * 2, rho = 6 + rng() * 11, len = (2 + rng() * 4.5) * s, w = (0.35 + rng() * 0.5) * s;
    const m = new THREE.Mesh(new THREE.ConeGeometry(w, len, 7, 1), i % 2 ? rock : rockDark);
    m.rotation.x = Math.PI; m.position.set(Math.cos(a) * rho * s, (ceilY(rho) + 1.5) * s - len / 2, Math.sin(a) * rho * s);
    group.add(m);
  }
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2, rho = 7 + rng() * 14, len = (1 + rng() * 3) * s, w = (0.3 + rng() * 0.5) * s;
    const m = new THREE.Mesh(new THREE.ConeGeometry(w, len, 7, 1), i % 2 ? rock : rockDark);
    m.position.set(Math.cos(a) * rho * s, len / 2 - 0.1 * s, Math.sin(a) * rho * s); group.add(m);
  }
  for (let i = 0; i < 22; i++) {
    // Re-roll (same rng, so still deterministic) until clear of the camera side and the camera's lane (x near 0, z > 0).
    let a, rho, r;
    for (let tries = 0; tries < 30; tries++) {
      a = rng() * Math.PI * 2; rho = 4.5 + rng() * 13; r = (0.5 + rng() * 1.3) * s;
      const sa = Math.sin(a);
      if (!(sa > 0.2 && rho < 10) && !(sa > 0 && Math.abs(Math.cos(a) * rho * s) < 3 * s + r)) break;
    }
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), rock);
    m.scale.y = 0.55 + rng() * 0.3; m.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    m.position.set(Math.cos(a) * rho * s, r * 0.25, Math.sin(a) * rho * s); group.add(m);
  }

  // Daylight shaft: a soft additive cone from a hole in the roof to a bright spot on the floor, off to one side.
  let beam = null;
  if (params.skylight) {
    const hx = -2.2 * s, hz = -10 * s, top = (ceilY(Math.hypot(hx, hz) / s) - 0.5) * s;
    // Two crossed soft-edged quads (a cone would show hard edges from the side).
    beam = new THREE.Group();
    for (const ry of [0, Math.PI / 2]) {
      const g = new THREE.PlaneGeometry(6 * s, top, 16, 12), p = g.attributes.position, bc = new Float32Array(p.count * 3), col = new THREE.Color(0xbcd6f0);
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (3 * s), v = p.getY(i) / top + 0.5, fall = Math.max(0, 1 - u * u); col.clone().multiplyScalar(0.16 * fall * fall * (0.8 + 0.2 * Math.sin(u * 7 + ry * 3 + v * 2)) * (0.3 + 0.7 * (1 - v)) * Math.min(1, v * 6)).toArray(bc, i * 3); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
      const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      q.rotation.y = ry; beam.add(q);
    }
    beam.position.set(hx, top / 2, hz); group.add(beam);
    const spot = glowSprite(0xcfe4ff, 7 * s, 0.3); spot.position.set(hx, 0.4 * s, hz); group.add(spot);
    const hole = glowSprite(0xe8f2ff, 4 * s, 0.6); hole.position.set(hx, top + 0.3 * s, hz); group.add(hole);
  }

  const dust = motes(rng, { scale: s, count: 70, colors: [0xffd8a0, 0xffffff], size: 0.035, opacity: 0.45 });
  group.add(dust.object);

  // Dim warm light: an amber key from above and in front, a faint cool fill, an amber rim, and a lamp-like pool of light
  // round the props (a point light that fades out).
  const lights = lightRig({
    key: [0xfff0e0, 2.0, [-3, 7, 5]], fill: [0x5a7a98, 0.5, [5, 1, 4]], rim: [0xffc890, 1.4, [3, 4, -6]], sky: 0x9a8a78, ground: 0x4a3c30, hemi: 0.95,
  });
  const lamp = new THREE.PointLight(0xffdcb8, 2.2, 22 * s, 1.4); lamp.position.set(0.6 * s, 3.5 * s, 2.5 * s); lights.push(lamp);
  const fog = new THREE.Fog(0x140d09, 10 * s, 50 * s);
  return {
    object: group, lights, fog, background: 0x140d09,
    update(t, cam) {
      fog.near = cam.distance * 2; fog.far = cam.distance * 11;
      lamp.intensity = 2.2 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.1); // a gentle flicker
      if (beam) beam.scale.x = beam.scale.z = 1 + 0.06 * Math.sin(t * 0.4);
      dust.update(t);
    },
  };
}
