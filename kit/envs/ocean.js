// Environment: ocean. Open sea in every direction out to the horizon, under a sky with clouds. The sea never stops moving:
// swells roll across it all the time (no dial needed), with paler crests and white foam on the tallest ones. Props float on
// the surface at y = 0 (near them the waves are low and stay just under y = 0, so a ship sits on the water). A high or top
// camera angle fills the whole frame with moving water.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, lightRig } from './lib/parts.js';
import { clouds, sunSprites, smooth } from './lib/scenery.js';

export const meta = {
  name: 'ocean',
  summary: 'Open sea to the horizon, waves always rolling, sky and clouds. Day or sunset; gentle or rough. Props sit on the sea surface like boats; the water is not see-through.',
  notes: 'Suits oceans, waves, tides, ships, storms at sea, sea level. For anything under the water use underwater instead. The water moves all the time. A "high" or "top" camera angle fills the frame with sea; "front" shows the horizon.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'sunset'], default: 'day', doc: 'day = bright blue sea and sky, sunset = orange sky over a darker sea' },
    waves: { type: 'enum', values: ['gentle', 'rough'], default: 'gentle', doc: 'gentle swell, or tall rough waves with lots of white foam' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0x9ec9ee], [0, 0xd8eefa], [0.08, 0xa8d6f4], [0.4, 0x5aa6ea], [1, 0x2f7ad8]], haze: 0xc6e2f4, sunDir: [-0.45, 0.6, -0.65], sunColor: 0xfff6d8,
    key: [0xfff2dc, 3.0], rim: [0xcfe8ff, 1.8], fill: [0x9fc8ff, 0.8], sky: 0xb4dcf8, gnd: 0x2a5a80, hemi: 1.0,
    trough: 0x0c4f8c, body: 0x1e7fc4, crest: 0x5cc4e8, far: 0x2a78b8, cloud: 0xffffff,
  },
  sunset: {
    dome: [[-1, 0x6a4a58], [0, 0xf4c090], [0.06, 0xe8a088], [0.25, 0xb88aa8], [0.6, 0x6a6aa8], [1, 0x2e3670]], haze: 0xdca890, sunDir: [-0.2, 0.08, -0.97], sunColor: 0xffc890,
    key: [0xffcfa0, 2.7], rim: [0xff9a80, 2.0], fill: [0x8a90e0, 0.9], sky: 0xc09ab8, gnd: 0x3a3050, hemi: 0.85,
    trough: 0x14284c, body: 0x2a4a7c, crest: 0x7a86b0, far: 0x5a5a80, cloud: 0xffb89c,
  },
};

// The moving sea: a fine 24 x 24 sheet (units of s) round the props on a coarse 80 x 80 one; a flat far sheet goes on to the horizon.
const NEAR = 24, NSEG = 144, SIZE = 80, SEG = 64;

export function build(params, ctx) {
  const L = LOOK[params.time], s = ctx.scale, rng = ctx.rng, rough = params.waves === 'rough';
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  far.add(sunSprites(new THREE.Vector3().fromArray(L.sunDir), L.sunColor, params.time === 'day' ? 28 : 36));
  group.add(far);
  group.add(clouds(rng, s, { color: L.cloud, opacity: 0.7, clusters: 6 }));

  // The sea: a fine sheet round the props (small choppy waves need close-set points) on top of a coarse wide sheet that
  // carries the long swells out to the far sheet; heights and colours of both are set every frame in update().
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05 });
  const sheet = (size, seg, y0) => {
    const geo = new THREE.PlaneGeometry(size * s, size * s, seg, seg).rotateX(-Math.PI / 2);
    const col = new Float32Array(geo.attributes.position.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));   // BufferAttribute keeps `col` itself (Float32BufferAttribute would copy it)
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = -5; group.add(mesh);
    return { geo, pos: geo.attributes.position, col, base: geo.attributes.position.array.slice(), y0 };
  };
  const sheets = [sheet(NEAR, NSEG, 0), sheet(SIZE, SEG, -0.03)];
  const farSea = new THREE.Mesh(new THREE.RingGeometry((SIZE / 2 - 2) * s, 900 * s, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.far, fog: true }));
  farSea.position.y = -0.1 * s; farSea.renderOrder = -6; group.add(farSea);

  const trough = new THREE.Color(L.trough), body = new THREE.Color(L.body), crest = new THREE.Color(L.crest), foam = new THREE.Color(0xf4fbff), farC = new THREE.Color(L.far), c = new THREE.Color();
  const A = rough ? 0.3 : 0.14, ph = rng() * 6, DROP = A * 0.1 * 2.6 + 0.005;   // DROP: the whole sea sits this far below y = 0, so at the props even a crest stays just under it (their shadows show cleanly)
  // Height of the sea at (x, z) in units of s (a pure function of t): long swells travelling in two directions, plus a
  // short chop (waves 1 to 2.5 units long) on the fine sheet, faded out before its edge so the two sheets meet.
  const swell = (x, z, t) => Math.sin(0.55 * x + 0.35 * z - 1.25 * t + ph) + 0.6 * Math.sin(-0.3 * x + 0.8 * z - 1.5 * t + 1);
  const chop = (x, z, t) => Math.sin(2.6 * x + 0.9 * z - 3.0 * t + ph) + 0.7 * Math.sin(-1.6 * x + 3.7 * z - 3.6 * t + 2) + 0.45 * Math.sin(4.4 * x - 4.5 * z - 4.6 * t + 4);
  function set(t) {
    for (const { geo, pos, col, base, y0 } of sheets) {
      const fine = y0 === 0;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3] / s, z = base[i * 3 + 2] / s, r = Math.hypot(x, z), edge = Math.max(Math.abs(x), Math.abs(z));
        // Near the props the swell is damped so they float level; the coarse sheet sinks out of sight under the fine one.
        const k = 0.1 + 0.9 * smooth(1.2, 5, r), ch = fine ? 1 - smooth(NEAR * 0.38, NEAR * 0.48, edge) : 0;
        const w = swell(x, z, t) + 0.45 * ch * chop(x, z, t);
        pos.setY(i, s * (A * k * w - DROP + y0 - (!fine && edge < NEAR / 2 - 1 ? 1 : 0)));
        // Colour: dark in the troughs, paler on the crests, white foam on the tallest crests; fading to the far colour.
        const u = (w + 1.6 + 0.97 * ch) / (3.2 + 1.94 * ch);
        c.copy(trough).lerp(body, smooth(0.15, 0.55, u)).lerp(crest, smooth(0.55, 0.82, u));
        c.lerp(foam, smooth(rough ? 0.72 : 0.8, rough ? 0.86 : 0.93, u) * 0.85);
        c.lerp(farC, smooth(SIZE * 0.25, SIZE * 0.5, r));
        c.toArray(col, i * 3);
      }
      pos.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
    }
  }
  set(0);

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
      set(t);
    },
  };
}
