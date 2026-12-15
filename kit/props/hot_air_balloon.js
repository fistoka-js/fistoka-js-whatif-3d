// Prop: hot_air_balloon. Striped teardrop envelope, ropes, wicker basket and a burner. Animate "heat" (flame + warm glow) and "cutaway" (see-through envelope showing warm air rising).
// Exports: meta, build(params, ctx). Every moving bit is a pure function of t and the animatable values (no state, no random at run time).

import * as THREE from 'three';
import { hash } from './lib/noise.js';

export const meta = {
  name: 'hot_air_balloon',
  summary: 'Hot air balloon with striped panels, basket, burner. Animate "heat" and "cutaway" to show warm air inside.',
  tags: ['vehicle', 'air', 'heat'],
  floats: true,
  notes: 'About 1 unit tall. "cutaway" turns the envelope see-through so the warm air particles and glow inside show; "heat" drives the flame.',
  params: {
    color: { type: 'color', default: '#e5483c', doc: 'main panel colour' },
    color2: { type: 'color', default: '#f6c445', doc: 'alternate panel colour' },
    panels: { type: 'int', min: 4, max: 16, default: 12, doc: 'number of vertical coloured panels (gores); odd values round up to the next even number so the two colours alternate all the way round' },
  },
  animatable: {
    heat: { min: 0, max: 1, default: 0.6, doc: '0 = burner off (cool air), 1 = roaring flame and glowing warm air' },
    cutaway: { min: 0, max: 1, default: 0, doc: '0 = solid envelope, 1 = see-through to show the warm air inside' },
  },
};

const RMAX = 0.34, NECK = 0.075, Y0 = 0.42, EH = 0.6, STEPS = 28, SEGS = 96, PARTS = 36;
const WARM = 0xff8a30, WARM2 = 0xffd070;
// Envelope radius at height fraction s (0 = mouth, 1 = crown): teardrop, widest about 55% up.
const radius = s => RMAX * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.8) + NECK * Math.pow(1 - s, 6);

export function build(params, ctx) {
  const root = new THREE.Group(), rig = new THREE.Group(); // rig bobs and sways; root stays put
  root.add(rig);
  const G = Math.round(params.panels / 2) * 2; // two alternating colours need an even count, odd would double up at the seam
  const colA = new THREE.Color(ctx.color(params.color)), colB = new THREE.Color(ctx.color(params.color2));

  // Envelope: lathe with scalloped gores, painted per panel through vertex colours.
  const prof = [];
  for (let i = 0; i <= STEPS; i++) { const s = i / STEPS; prof.push(new THREE.Vector2(Math.max(radius(s), 0.0005), Y0 + EH * s)); }
  let geo = new THREE.LatheGeometry(prof, SEGS);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), k = 1 + 0.035 * (Math.cos(G * Math.atan2(z, x)) - 1) * Math.min(1, r / 0.1);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  geo = geo.toNonIndexed();
  const pos = geo.attributes.position, gore = new Int16Array(pos.count);
  for (let f = 0; f < pos.count; f += 3) {
    const a = Math.atan2((pos.getZ(f) + pos.getZ(f + 1) + pos.getZ(f + 2)) / 3, (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)) / 3);
    const g = Math.floor((a + Math.PI) / (2 * Math.PI) * G) % G;
    gore[f] = gore[f + 1] = gore[f + 2] = g;
  }
  const colors = new Float32Array(pos.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  let main = colA;
  function paint() {
    for (let i = 0; i < pos.count; i++) (gore[i] % 2 ? colB : main).toArray(colors, i * 3);
    geo.attributes.color.needsUpdate = true;
  }
  paint();
  const envMat = ctx.mat.solid(0xffffff, { rough: 0.6, rim: 0.2, emissive: 1 });
  envMat.vertexColors = true; envMat.side = THREE.DoubleSide; envMat.emissive.setHex(WARM); envMat.emissiveIntensity = 0;
  const env = new THREE.Mesh(geo, envMat);
  env.renderOrder = 2;
  rig.add(env);

  // Basket, ropes, burner frame.
  const wicker = ctx.mat.solid(0xb07a3c, { rough: 0.9, flat: true, main: false });
  const darkWood = ctx.mat.solid(0x6b4220, { rough: 0.9, flat: true, main: false });
  const metal = ctx.mat.solid(0x9aa3ad, { rough: 0.35, metal: 0.8, main: false });
  const ropeMat = ctx.mat.solid(0x3a2c20, { rough: 0.9, main: false });
  const basketGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.13, 4, 1);
  basketGeo.rotateY(Math.PI / 4);
  const basket = new THREE.Mesh(basketGeo, wicker); basket.position.y = 0.065;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.2), darkWood); rim.position.y = 0.13;
  const rimHole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.15), ctx.mat.solid(0x2a1a0e, { main: false })); rimHole.position.y = 0.131;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.18), darkWood); base.position.y = 0.01;
  rig.add(basket, base, rim, rimHole);
  const ropeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 5), ropes = [];
  const sTop = 0.07, rTop = radius(sTop) * 0.985;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const from = new THREE.Vector3(Math.cos(a) * 0.095, 0.135, Math.sin(a) * 0.095);
    const to = new THREE.Vector3(Math.cos(a) * rTop, Y0 + EH * sTop, Math.sin(a) * rTop);
    const m = new THREE.Mesh(ropeGeo, ropeMat), d = to.clone().sub(from);
    m.position.copy(from).addScaledVector(d, 0.5); m.scale.y = d.length();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    rig.add(m); ropes.push(m);
  }
  const rodGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.19, 6);
  for (const sx of [-1, 1]) { const r = new THREE.Mesh(rodGeo, metal); r.position.set(sx * 0.06, 0.225, 0); rig.add(r); }
  const burnerGeo = new THREE.CylinderGeometry(0.026, 0.034, 0.05, 10);
  const burner = new THREE.Mesh(burnerGeo, metal); burner.position.y = 0.33;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.02, 8), darkWood); nozzle.position.y = 0.365;
  rig.add(burner, nozzle);

  // Flame (outer orange, inner yellow) and its glow; effects do not count towards the prop's size.
  const fx = ctx.mat.noBounds(new THREE.Group());
  fx.position.y = 0.375;
  const flameGeo = new THREE.ConeGeometry(0.034, 1, 10); flameGeo.translate(0, 0.5, 0);
  const outerMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a, toneMapped: false });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false });
  const outer = new THREE.Mesh(flameGeo, outerMat), inner = new THREE.Mesh(flameGeo, innerMat);
  const flameGlow = ctx.mat.glowSprite(0xff8a30, 0.5, 0.6); flameGlow.position.y = 0.06;
  fx.add(outer, inner, flameGlow);
  rig.add(fx);

  // Inside the envelope: warm glow and rising warm-air specks (only visible in the cutaway).
  const air = ctx.mat.noBounds(new THREE.Group()); air.renderOrder = 1;
  const innerGlow = ctx.mat.glowSprite(WARM, 0.95, 0.7); innerGlow.position.y = Y0 + EH * 0.5; innerGlow.renderOrder = 1;
  const specGeo = new THREE.IcosahedronGeometry(0.018, 0), specMat = new THREE.MeshBasicMaterial({ color: WARM2, toneMapped: false });
  const specs = [];
  for (let i = 0; i < PARTS; i++) {
    const m = new THREE.Mesh(specGeo, specMat); m.renderOrder = 1;
    air.add(m); specs.push({ m, a: hash(i * 1.7) * 6.283, rf: Math.sqrt(hash(i * 3.1 + 2)) * 0.8, ph: hash(i * 5.3 + 1), v: 0.7 + 0.6 * hash(i * 2.3), z: 0.6 + 0.8 * hash(i * 4.9) });
  }
  air.add(innerGlow); rig.add(air);

  function update(t, state) {
    const h = state.params.heat, c = state.params.cutaway, o = state.opacity;
    rig.position.y = 0.012 * Math.sin(t * 1.1);
    rig.rotation.z = 0.012 * Math.sin(t * 0.7 + 1); rig.rotation.x = 0.008 * Math.sin(t * 0.9);
    // Envelope: solid -> see-through; warms up with heat.
    const op = o * (1 - 0.72 * c), clear = op < 0.999;
    envMat.opacity = op; envMat.transparent = clear; envMat.depthWrite = !clear;
    envMat.emissiveIntensity = 0.07 * h;
    // Flame: grows with heat, flickers; off when heat is 0.
    const fl = 0.8 + 0.2 * Math.sin(t * 17) * Math.sin(t * 11 + 1) + 0.08 * Math.sin(t * 29), H = (0.025 + 0.2 * h) * fl;
    fx.visible = h > 0.02 && o > 0.01;
    outer.scale.set(0.5 + 0.7 * h, H, 0.5 + 0.7 * h);
    inner.scale.set(0.3 + 0.4 * h, H * 0.62, 0.3 + 0.4 * h);
    outer.rotation.y = t * 3;
    flameGlow.material.opacity = o * h * 0.7 * fl; flameGlow.scale.setScalar(0.25 + 0.5 * h);
    // Warm air inside: glow and rising specks, only when seen through the envelope.
    const show = h * c * o;
    air.visible = show > 0.01;
    innerGlow.material.opacity = show * 0.55; innerGlow.scale.setScalar(0.7 + 0.35 * h);
    for (const s of specs) {
      const u = (t * 0.22 * s.v * (0.4 + h) + s.ph) % 1, sc = Math.sin(Math.PI * u), y = Y0 + 0.03 + EH * 0.9 * u;
      const r = radius((y - Y0) / EH) * 0.8 * (s.rf + 0.15), a = s.a + t * 0.35 * s.z + u * 1.5;
      s.m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      s.m.scale.setScalar(Math.max(sc, 0.001) * (0.6 + 0.8 * h));
    }
  }
  update(0, { opacity: 1, params: { heat: 0, cutaway: 0 } });

  return {
    object: root, update,
    setColor(hex) { main = new THREE.Color(hex); paint(); }, // the colour action recolours the main panels
    bounds: new THREE.Box3(new THREE.Vector3(-RMAX, 0, -RMAX), new THREE.Vector3(RMAX, Y0 + EH, RMAX)),
    dispose() { geo.dispose(); envMat.dispose(); basketGeo.dispose(); wicker.dispose(); darkWood.dispose(); metal.dispose(); ropeMat.dispose(); ropeGeo.dispose(); rodGeo.dispose(); burnerGeo.dispose(); flameGeo.dispose(); outerMat.dispose(); innerMat.dispose(); specGeo.dispose(); specMat.dispose(); },
  };
}
