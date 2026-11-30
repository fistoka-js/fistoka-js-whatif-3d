// Environment: beach. Pale sand underfoot, a wet-sand edge and a shoreline running across behind the props, then an
// ocean with gentle waves and a foam line, a sky with clouds and a couple of palms. Props stand on the dry sand at y = 0.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { gradientDome, motes, lightRig } from './lib/parts.js';
import { terrain, clouds, sunSprites, smooth } from './lib/scenery.js';

export const meta = {
  name: 'beach',
  summary: 'A sandy beach meeting the sea: gentle waves and foam, palms, sky and clouds. Day or sunset. Props stand on the dry sand.',
  notes: 'Suits oceans and tides, waves, coasts, holidays, sand, sunscreen and sunburn, seaside, shells and crabs. The sea is behind the props and does not move or rise. day = bright blue; sunset = orange glow.',
  ground: () => true,
  params: {
    time: { type: 'enum', values: ['day', 'sunset'], default: 'day', doc: 'day = bright blue sea and sky, sunset = orange sky over a darker sea' },
  },
};

const LOOK = {
  day: {
    dome: [[-1, 0xa8d4ec], [0, 0xdcf0f8], [0.06, 0xbfe2f4], [0.3, 0x7cc0ee], [1, 0x3f8ee0]], haze: 0xc4e4f4, sunDir: [-0.45, 0.6, -0.65], sunColor: 0xfff6d8,
    key: [0xfff2dc, 3.1], rim: [0xcfe8ff, 1.8], fill: [0x9fc8ff, 0.8], sky: 0xb4dcf8, gnd: 0xc8b48a, hemi: 1.0,
    sand: [0xe2cd98, 0xd0b87c], wet: 0xa8946a, near: 0x4fd0c8, deep: 0x1670b0, cloud: 0xffffff,
  },
  sunset: {
    dome: [[-1, 0x6a4a58], [0, 0xf4c090], [0.06, 0xe8a088], [0.25, 0xb88aa8], [0.6, 0x6a6aa8], [1, 0x2e3670]], haze: 0xdca890, sunDir: [-0.2, 0.08, -0.97], sunColor: 0xffc890,
    key: [0xffcfa0, 2.7], rim: [0xff9a80, 2.0], fill: [0x8a90e0, 0.9], sky: 0xc09ab8, gnd: 0x8a6a58, hemi: 0.85,
    sand: [0xcaa888, 0xb09070], wet: 0x8a6a56, near: 0x58a8b0, deep: 0x1c3c78, cloud: 0xffb89c,
  },
};

const shoreAt = x => -9 + 1.2 * Math.sin(x * 0.16) + 0.6 * Math.sin(x * 0.41); // where the water's edge lies (units of s)

function palm(rng, s, x, z) {
  const g = new THREE.Group(), lean = (rng() - 0.5) * 1.4, h = (2.6 + rng() * 1) * s;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.35 * s, h * 0.5, 0), new THREE.Vector3(lean * s, h, 0)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.17 * s, 6), new THREE.MeshLambertMaterial({ color: 0x8a6a46 })));
  const leaf = new THREE.MeshLambertMaterial({ color: 0x3c8a40, side: THREE.DoubleSide, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.34 * s, 2.6 * s, 4).translate(0, 1.3 * s, 0), leaf);
    f.scale.z = 0.25; f.position.set(lean * s, h, 0);
    f.rotation.set(0, (i / 8) * Math.PI * 2, 0); f.rotateZ(1.25 + 0.35 * rng()); // fan out and droop
    g.add(f);
  }
  g.position.set(x, 0, z);
  return g;
}

export function build(params, ctx) {
  const L = LOOK[params.time], s = ctx.scale, rng = ctx.rng;
  const group = new THREE.Group(), far = new THREE.Group();
  far.add(gradientDome(L.dome));
  const sunDir = new THREE.Vector3().fromArray(L.sunDir);
  far.add(sunSprites(sunDir, L.sunColor, params.time === 'day' ? 28 : 36));
  group.add(far);
  group.add(clouds(rng, s, { color: L.cloud, opacity: 0.7, clusters: 6 }));

  // Sand: dry and pale where the props stand, darker and wetter towards the water, sloping down under it.
  const a = new THREE.Color(L.sand[0]), b = new THREE.Color(L.sand[1]), wet = new THREE.Color(L.wet), c = new THREE.Color(), ph = rng() * 6;
  const sand = terrain(s, {
    flat: 5, ramp: 3, far: false,
    height: (x, z) => -0.7 * smooth(shoreAt(x) + 1.2, shoreAt(x) - 4, z) + 0.04 * Math.sin(x * 1.1 + z * 0.7 + ph),
    color: (x, z) => {
      const rip = 0.5 + 0.5 * Math.sin(z * 2.2 + Math.sin(x * 0.8 + ph) * 1.5);
      c.copy(a).lerp(b, 0.15 + 0.4 * rip);
      return c.lerp(wet, smooth(shoreAt(x) + 4.5, shoreAt(x) + 0.5, z) * 0.85);
    },
  });
  group.add(sand.object);
  const behind = new THREE.Mesh(new THREE.PlaneGeometry(700 * s, 280 * s).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color(L.sand[0]).lerp(b, 0.5) }));
  behind.position.set(0, -0.04 * s, 160 * s); group.add(behind); // sand stretching away behind the camera
  for (const sd of [-1, 1]) { // flat sand either side of the detailed patch, short of the water
    const side = new THREE.Mesh(new THREE.PlaneGeometry(280 * s, 23 * s).rotateX(-Math.PI / 2), behind.material);
    side.position.set(sd * 160 * s, -0.02 * s, 8.5 * s); group.add(side);
  }

  // Sea: a gridded sheet whose heights roll in update(); colour goes from turquoise at the shore to deep blue far out.
  const SW = 150 * s, SD = 100 * s, seg = [60, 44];
  const wg = new THREE.PlaneGeometry(SW, SD, seg[0], seg[1]).rotateX(-Math.PI / 2);
  const wp = wg.attributes.position, wc = new Float32Array(wp.count * 3), nearC = new THREE.Color(L.near), deepC = new THREE.Color(L.deep);
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i) / s, zz = wp.getZ(i) / s - 54; // the sheet is centred 54 units behind the props
    const d = Math.max(0, shoreAt(x) - zz);
    nearC.clone().lerp(deepC, smooth(0, 38, d)).toArray(wc, i * 3);
  }
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.05 }));
  water.position.set(0, -0.06 * s, -54 * s); water.renderOrder = -4; group.add(water);
  const baseY = wp.array.slice();
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900 * s, 700 * s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.deep, fog: true }));
  sea.position.set(0, -0.08 * s, -300 * s); sea.renderOrder = -6; group.add(sea);

  // Foam: a thin white band that follows the shoreline and slides up and down the sand.
  const fg = new THREE.PlaneGeometry(150 * s, 1.0 * s, 60, 1).rotateX(-Math.PI / 2), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, fp.getZ(i) + shoreAt(fp.getX(i) / s) * s);
  const fbase = fp.array.slice();
  const foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  foam.position.y = 0.004 * s; foam.renderOrder = -3; group.add(foam);

  group.add(palm(rng, s, -2.4 * s, -6 * s), palm(rng, s, 2.8 * s, -8 * s), palm(rng, s, -5 * s, -10 * s), palm(rng, s, 6 * s, -12 * s));

  const dust = motes(rng, { scale: s, count: 40, colors: [0xffffff, 0xfff0d0], size: 0.03, opacity: 0.25 });
  group.add(dust.object);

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
      // Waves: a few travelling sines (a pure function of t); the swell is bigger further out.
      for (let i = 0; i < wp.count; i++) {
        const x = baseY[i * 3] / s, z = baseY[i * 3 + 2] / s;
        wp.setY(i, s * 0.09 * (Math.sin(z * 0.9 - t * 1.3 + x * 0.2) + 0.6 * Math.sin(x * 0.5 + z * 0.4 - t * 0.9)) * (0.25 + smooth(9, 60, 54 - z) * 0.75));
      }
      wp.needsUpdate = true; wg.computeVertexNormals();
      const wash = Math.sin(t * 0.7); // the wave washes up the beach and back
      for (let i = 0; i < fp.count; i++) fp.setZ(i, fbase[i * 3 + 2] + (0.55 + 0.55 * wash) * s);
      fp.needsUpdate = true; foam.material.opacity = 0.55 + 0.3 * Math.sin(t * 0.7 + 1);
      dust.update(t);
    },
  };
}
