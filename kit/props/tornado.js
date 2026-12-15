// Prop: tornado. A dark funnel from a storm-cloud base to the ground, swirling, with debris and a dust ring at the foot.
// Exports: meta, build(params, ctx). Everything is a pure function of t. Animate "strength" (rope to full funnel) and "spin".

import * as THREE from 'three';
import { jitter } from './lib/facets.js';
import { hash } from './lib/noise.js';

export const meta = {
  name: 'tornado',
  summary: 'A swirling grey tornado funnel under a storm cloud, with dust and debris. Animate "strength". For storms.',
  notes: 'Stands on the ground; the cloud is part of it. strength 0 = thin rope touching down, 1 = wide funnel with a big debris cloud.',
  tags: ['nature', 'weather', 'storm'],
  floats: false,
  params: {
    color: { type: 'color', default: '#3f434b', doc: 'funnel colour (the cloud is darker)' },
    dust: { type: 'color', default: '#b79b6c', doc: 'colour of the dust ring at the ground' },
  },
  animatable: {
    strength: { min: 0, max: 1, default: 0.6, doc: 'size: 0 = thin rope funnel barely touching down, 1 = wide funnel with a big debris cloud' },
    spin: { min: 0, max: 3, default: 1, doc: 'spin speed (0 = still, 1 = normal, 3 = frantic)' },
  },
};

const H = 1.5, SEGS = 14, RAD = 16, CHUNKS = 22, PUFFS = 14;
const radius = y => 0.03 + 0.42 * Math.pow(y / H, 1.7); // funnel radius at height y (before the strength width factor)

// Streaky grey texture: dark and light bands running up the funnel, so a turning funnel reads as turning.
function streakTexture() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    const b = 0.5 + 0.28 * Math.sin(6.283 * (5 * u + 0.6 * Math.sin(6.283 * 2 * v))) + 0.22 * Math.sin(6.283 * (11 * u + 3 * v));
    const k = Math.round(255 * (0.3 + 0.5 * Math.max(0, Math.min(1, b))));
    const i = 4 * (y * n + x);
    data[i] = data[i + 1] = data[i + 2] = k; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

export function build(params, ctx) {
  const root = new THREE.Group(), geos = [], mats = [], rng = ctx.rng;
  const track = (m) => { mats.push(m); return m; };
  const tex = streakTexture();
  // Funnel: stacked open cones. Each sits in position > tilt > spin groups, so the whole thing can sway and twist.
  const inner = track(ctx.mat.solid(new THREE.Color(ctx.color(params.color)), { map: tex, transparent: true, opacity: 0.93, rough: 0.9, rim: 0.12 }));
  const sheath = track(ctx.mat.solid(new THREE.Color(ctx.color(params.color)).lerp(new THREE.Color(0x000000), 0.2), { map: tex, transparent: true, opacity: 0.4, rough: 0.9, rim: 0.05, main: false }));
  for (const m of [inner, sheath]) { m.side = THREE.DoubleSide; m.depthWrite = false; }
  const funnel = new THREE.Group(); root.add(funnel);
  const segs = [];
  for (let i = 0; i < SEGS; i++) {
    const y0 = H * i / SEGS, y1 = H * (i + 1) / SEGS;
    const g = new THREE.CylinderGeometry(radius(y1), radius(y0), (y1 - y0) * 1.12, RAD, 1, true); geos.push(g);
    const pos = new THREE.Group(), tilt = new THREE.Group(), spinA = new THREE.Group(), spinB = new THREE.Group();
    const a = new THREE.Mesh(g, inner), b = new THREE.Mesh(g, sheath); b.scale.set(1.2, 1, 1.2);
    a.renderOrder = 2; b.renderOrder = 3;
    spinA.add(a); spinB.add(b); tilt.add(spinA, spinB); pos.add(tilt); funnel.add(pos);
    segs.push({ pos, tilt, spinA, spinB, y0, y1, ph: hash(i * 2.3) * 6.283 });
  }
  // Storm cloud: a few squashed, dark, lumpy blobs.
  const cloud = new THREE.Group(); cloud.position.y = H + 0.02; root.add(cloud);
  const cloudMat = track(ctx.mat.solid(0x2f333b, { flat: true, rough: 1, rim: 0.1, main: false }));
  for (let i = 0; i < 9; i++) {
    const g = jitter(new THREE.IcosahedronGeometry(1, 1), rng, 0.12); geos.push(g);
    const m = new THREE.Mesh(g, cloudMat), a = i < 1 ? 0 : (i / 8) * 6.283, d = i < 1 ? 0 : 0.42 + 0.1 * hash(i * 1.9);
    m.position.set(Math.cos(a) * d, 0.04 * Math.sin(i * 2) + (i < 1 ? 0.06 : 0), Math.sin(a) * d);
    m.scale.set(0.46 + 0.1 * hash(i * 4.1), 0.17 + 0.05 * hash(i * 6.3), 0.46 + 0.1 * hash(i * 8.7)); cloud.add(m);
  }
  // Debris chunks and dust puffs circling the funnel. Not part of the size box (they come and go with strength).
  const fx = ctx.mat.noBounds(new THREE.Group()); root.add(fx);
  const chunkGeo = jitter(new THREE.BoxGeometry(0.05, 0.03, 0.04), rng, 0.006); geos.push(chunkGeo);
  const chunkMats = [track(ctx.mat.solid(0x4a3a2c, { flat: true, main: false })), track(ctx.mat.solid(0x7a746a, { flat: true, main: false }))];
  const chunks = [];
  for (let i = 0; i < CHUNKS; i++) {
    const m = new THREE.Mesh(chunkGeo, chunkMats[i % 2]); fx.add(m);
    chunks.push({ m, h: hash(i * 3.1), a: hash(i * 5.7) * 6.283, v: 0.6 + 0.8 * hash(i * 7.3), off: hash(i * 9.1), sz: 0.7 + 0.8 * hash(i * 2.9) });
  }
  const dustMat = track(new THREE.SpriteMaterial({ map: ctx.mat.glowTexture(), color: new THREE.Color(ctx.color(params.dust)), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
  const puffs = [];
  for (let i = 0; i < PUFFS; i++) {
    const s = new THREE.Sprite(dustMat); fx.add(s);
    puffs.push({ s, a: (i / PUFFS) * 6.283 + hash(i * 1.3), h: hash(i * 4.9), v: 0.8 + 0.4 * hash(i * 6.1) });
  }

  // Sideways wander of the funnel centre at height y (the rope wobbles more than the full funnel; the foot stays close to the ground spot).
  const sway = (y, t, s) => (0.03 + 0.1 * (1 - s)) * Math.sin(t * 0.8 + y * 2.4) * (0.15 + 0.85 * y / H);

  function update(t, state) {
    const s = state.params.strength, sp = state.params.spin, k = state.opacity;
    const w = 0.25 + 0.75 * s; // width factor: the rope is a quarter as wide as the full funnel
    funnel.position.y = (1 - s) * 0.05 * (0.5 + 0.5 * Math.sin(t * 2.3)); // a rope hops, barely touching down
    for (const q of segs) {
      const ym = (q.y0 + q.y1) / 2;
      // Shear (not tilt) so each ring's centre lands exactly on sway(y): neighbouring segments join with no notch.
      const x0 = sway(q.y0, t, s), x1 = sway(q.y1, t, s);
      q.pos.matrixAutoUpdate = false;
      q.pos.matrix.set(w, (x1 - x0) / (q.y1 - q.y0), 0, (x0 + x1) / 2, 0, 1, 0, ym, 0, 0, w, 0, 0, 0, 0, 1);
      q.pos.matrixWorldNeedsUpdate = true;
      const om = sp * (2.4 + 3.2 * (1 - ym / H));
      q.spinA.rotation.y = q.ph + t * om; q.spinB.rotation.y = q.ph - t * om * 0.7;
    }
    inner.opacity = 0.93 * k; sheath.opacity = 0.4 * k; cloudMat.opacity = k; cloudMat.transparent = k < 1;
    cloud.rotation.y = t * 0.12 * (0.3 + 0.7 * sp);
    cloud.scale.set(0.62 + 0.3 * s, 0.8 + 0.2 * s, 0.62 + 0.3 * s);
    const on = 4 + CHUNKS * s;
    chunks.forEach((c, i) => {
      const u = (c.h + t * 0.07 * c.v * (0.3 + 0.7 * sp)) % 1, y = 0.03 + u * H * 0.55 * (0.4 + 0.6 * s);
      const r = radius(y) * w * 1.25 + 0.07 + 0.12 * c.off * (0.4 + s), ang = c.a + t * sp * (3.2 - 1.6 * y / H) * c.v;
      c.m.visible = i < on && k > 0.01;
      c.m.position.set(sway(y, t, s) + Math.cos(ang) * r, y, Math.sin(ang) * r);
      c.m.rotation.set(t * 3 * c.v + c.a, t * 2.3 * c.v, c.a); c.m.scale.setScalar(c.sz * (0.6 + 0.8 * s) * (1 - 0.6 * u * u));
    });
    dustMat.opacity = k * (0.4 + 0.35 * s);
    for (const p of puffs) {
      const ang = p.a + t * sp * 1.3 * p.v, r = 0.08 + 0.18 * w + (0.15 + 0.4 * s) * p.h, sc = (0.26 + 0.55 * s) * (0.8 + 0.4 * p.h);
      const y = Math.max(0.04 + 0.04 * p.h + 0.5 * s * p.h * p.h, sc / 2); // keep the quad's bottom edge above the ground so it can't be cut flat
      p.s.position.set(sway(0, t, s) + Math.cos(ang) * r, y, Math.sin(ang) * r);
      p.s.scale.setScalar(sc);
    }
  }
  update(0, { opacity: 1, params: { strength: 0.6, spin: 1 } });
  return {
    object: root, update,
    bounds: new THREE.Box3(new THREE.Vector3(-0.95, 0, -0.95), new THREE.Vector3(0.95, H + 0.2, 0.95)),
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); tex.dispose(); },
  };
}
