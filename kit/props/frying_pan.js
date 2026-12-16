// Prop: frying_pan. A dark non-stick pan with a long handle, seen from the side or above; optional oil film or fried egg; the base can glow with heat.
// Exports: meta, build(params, ctx). Animate "heat" (cold -> red-hot glow of the base, floor and lower wall) and "cook" (egg white clear -> opaque white).
// Science: the pan spreads the burner's heat evenly across the food; oil carries heat into the egg, and egg white sets (turns opaque) as its proteins heat.

import * as THREE from 'three';

export const meta = {
  name: 'frying_pan',
  summary: 'A frying pan with handle; optional oil or fried egg. Animate "heat" (base glows) and "cook" (egg sets).',
  tags: ['everyday', 'kitchen', 'heat', 'cooking', 'food'],
  floats: false,
  params: {
    color: { type: 'color', default: '#34363d', doc: 'pan metal colour (the handle stays black)' },
    contents: { type: 'enum', values: ['empty', 'oil', 'egg'], default: 'empty', doc: 'empty pan; a thin film of oil; or a fried egg (sunny side up) in oil' },
  },
  animatable: {
    heat: { min: 0, max: 1, default: 0, doc: 'heat of the base (0 = cold metal, 1 = glowing orange-red floor and a warm glow round the base)' },
    cook: { min: 0, max: 1, default: 1, doc: 'egg white only (contents "egg"; no effect otherwise): 0 = raw, clear and glossy, 1 = set, opaque white' },
  },
};

const R = 0.5, FLOOR = 0.026, H = 0.13, HANDLE = 0.56, HY = 0.1, TILT = 0.12;

export function build(params, ctx) {
  const group = new THREE.Group(), geos = [], mats = [], contents = params.contents || 'empty';
  const mesh = (g, m, parent = group) => { geos.push(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const solid = (c, o = {}) => { const m = ctx.mat.solid(c, o); mats.push(m); return m; };
  const basic = (o = {}) => { const m = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o }); mats.push(m); return m; };
  const lathe = (pts, seg = 40) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.computeVertexNormals(); return g; };
  const metal = new THREE.Color(ctx.color(params.color));

  // Body: one lathe from the underside centre, round the outer wall and rim, down the inner wall to the floor edge. A disc covers the floor.
  const bodyMat = solid(metal, { metal: 0.55, rough: 0.38 }); bodyMat.side = THREE.DoubleSide;
  mesh(lathe([[0, 0], [0.33, 0], [0.4, 0.008], [0.45, 0.05], [0.49, 0.105], [R, H - 0.006], [R, H], [R - 0.016, H], [R - 0.022, H - 0.004], [0.46, 0.1], [0.43, 0.06], [0.38, FLOOR + 0.004], [0.3, FLOOR]]), bodyMat);
  const floorMat = solid(metal.clone().multiplyScalar(0.7), { metal: 0.35, rough: 0.5, main: false });
  const floor = mesh(new THREE.CircleGeometry(0.34, 40), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR;

  // Handle: black, thicker toward the end, rising slightly, on a steel bracket with two rivets.
  const hAxis = new THREE.Vector3(Math.cos(TILT), Math.sin(TILT), 0), hStart = new THREE.Vector3(R - 0.02, HY, 0);
  const handle = mesh(new THREE.CylinderGeometry(0.036, 0.024, HANDLE, 12), solid(0x1b1c20, { rough: 0.5, main: false }));
  handle.scale.x = 0.7; handle.rotation.z = TILT - Math.PI / 2; handle.position.copy(hStart).addScaledVector(hAxis, HANDLE / 2 + 0.07);
  const bracket = mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.1, 10), solid(0xb9bcc4, { metal: 0.7, rough: 0.3, main: false }));
  bracket.rotation.z = TILT - Math.PI / 2; bracket.scale.x = 0.7; bracket.position.copy(hStart).addScaledVector(hAxis, 0.04);
  for (const z of [-0.016, 0.016]) mesh(new THREE.SphereGeometry(0.012, 8, 6), solid(0xd9dce2, { metal: 0.8, rough: 0.25, main: false })).position.set(R + 0.004, HY + 0.01, z);

  // Oil film (oil and egg): thin amber disc on the floor. Egg: wobbly white puddle with a glossy yolk.
  const oilMat = solid(0xe6a82a, { metal: 0.25, rough: 0.06, main: false }); oilMat.transparent = true; oilMat.depthWrite = false; oilMat.side = THREE.DoubleSide;
  const oil = mesh(new THREE.CircleGeometry(0.335, 40), oilMat); oil.rotation.x = -Math.PI / 2; oil.position.y = FLOOR + 0.002; oil.visible = contents !== 'empty';
  const whiteMat = solid(0xfffdf4, { rough: 0.3, main: false }); whiteMat.transparent = true;
  const white = mesh(lathe([[0, 0.034], [0.05, 0.034], [0.12, 0.031], [0.18, 0.024], [0.215, 0.014], [0.225, 0.004], [0.2, 0.003], [0, 0.003]], 36), whiteMat);
  const p = white.geometry.attributes.position, wob = th => 1 + 0.15 * Math.sin(2 * th + 0.6) + 0.09 * Math.sin(3 * th + 2) + 0.04 * Math.sin(5 * th);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = wob(Math.atan2(z, x)); p.setXYZ(i, x * k * 1.25 + 0.02, p.getY(i) + FLOOR, z * k * 1.25 - 0.015); }
  white.geometry.computeVertexNormals(); white.visible = contents === 'egg';
  const yolk = mesh(new THREE.SphereGeometry(0.095, 20, 12), solid(0xffa81a, { rough: 0.12, main: false })); yolk.scale.y = 0.62; yolk.position.set(0.04, FLOOR + 0.058, 0.005); yolk.visible = contents === 'egg';

  // Heat: red-hot floor (radial glow disc), orange band on the lower outer wall, and a warm halo round the base. All additive, none counts towards bounds.
  const glowTex = ctx.mat.glowTexture();
  const hotFloor = ctx.mat.noBounds(mesh(new THREE.CircleGeometry(0.34, 40), basic({ map: glowTex, color: 0xff4a12, opacity: 0 }))); hotFloor.rotation.x = -Math.PI / 2; hotFloor.position.y = FLOOR + 0.004; hotFloor.renderOrder = 3;
  const bandMat = basic({ color: 0xff5a14, opacity: 0, side: THREE.DoubleSide });
  const band = ctx.mat.noBounds(mesh(lathe([[0.33, -0.002], [0.4, 0.006], [0.45, 0.048], [0.468, 0.075]]), bandMat)); band.scale.set(1.012, 1, 1.012); band.renderOrder = 3;
  const halo = ctx.mat.glowSprite(0xff7a28, 1.7, 0); halo.position.y = 0.03; group.add(halo);

  function update(t, state) {
    const heat = state.params.heat, cook = state.params.cook, op = state.opacity === undefined ? 1 : state.opacity;
    const f = 1 + 0.05 * Math.sin(t * 6.3) + 0.03 * Math.sin(t * 11.9 + 0.7), hot = heat * f;
    floorMat.emissive.setHex(0xff2a06); floorMat.emissiveIntensity = heat * 0.9;
    bodyMat.emissive.setHex(0xff2a06); bodyMat.emissiveIntensity = heat * 0.07;
    hotFloor.material.opacity = op * Math.min(1, hot * 0.95);
    bandMat.opacity = op * Math.min(1, hot * 0.7);
    halo.visible = heat > 0.02; halo.material.opacity = op * hot * 0.55;
    oilMat.opacity = op * (0.34 + 0.05 * Math.sin(t * 1.9 + heat * 3));
    whiteMat.opacity = op * (0.55 + 0.45 * cook); whiteMat.color.setRGB(0.9 + 0.1 * cook, 0.95 + 0.05 * cook, 0.93 + 0.07 * cook);
  }
  update(0, { opacity: 1, params: { heat: 0, cook: 1 } });
  return {
    object: group, update,
    bounds: new THREE.Box3(new THREE.Vector3(-R - 0.02, 0, -R - 0.02), new THREE.Vector3(R + HANDLE + 0.1, 0.26, R + 0.02)),
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
