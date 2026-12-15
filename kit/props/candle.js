// Prop: candle. A wax candle on a brass dish: wick, melt pool, drips, and a flame blue at the base, yellow-orange above.
// Exports: meta, build(params, ctx). Animate "burn" (candle shortens, drips run) and "flame" (0 = out with a smoke wisp).
// Science: the flame burns wax VAPOUR drawn up the wick, not the solid wax; the blue base is where vapour meets the most air.

import * as THREE from 'three';

export const meta = {
  name: 'candle',
  summary: 'A wax candle with wick, melt pool and flickering flame. Animate "burn" (shorter, drips) and "flame". Vapour burns.',
  tags: ['everyday', 'fire', 'energy', 'light'],
  floats: false,
  params: {
    color: { type: 'color', default: '#f6ecd2', doc: 'wax colour' },
    shape: { type: 'enum', values: ['pillar', 'taper'], default: 'pillar', doc: 'fat short pillar candle, or thin tall taper candle' },
  },
  animatable: {
    burn: { min: 0, max: 1, default: 0, doc: 'how far it has burnt (0 = new, 1 = a stub with long drips)' },
    flame: { min: 0, max: 1, default: 1, doc: 'flame (0 = out, a thin smoke wisp rises; 1 = full flickering flame)' },
  },
};

const SHAPES = { pillar: { R: 0.15, H: 0.6, top: 0.97 }, taper: { R: 0.07, H: 0.9, top: 0.85 } };
const WICK = 0.07, FH = 0.34, FW = 0.058;

// Teardrop flame: round at the bottom, pointed at the top.
function flameGeo(w, h) {
  const pts = [];
  for (let i = 0; i <= 14; i++) { const s = i / 14; pts.push(new THREE.Vector2(Math.max(0.0005, w * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.85) * (1 - s * 0.25)), s * h)); }
  const g = new THREE.LatheGeometry(pts, 14); g.computeVertexNormals(); return g;
}

export function build(params, ctx) {
  const { R, H, top } = SHAPES[params.shape] || SHAPES.pillar, group = new THREE.Group(), geos = [], mats = [];
  const mesh = (g, m, parent = group) => { geos.push(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const solid = (c, o = {}) => { const m = ctx.mat.solid(c, o); mats.push(m); return m; };
  const basic = (c, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...o }); mats.push(m); return m; };
  const wax = new THREE.Color(ctx.color(params.color));

  mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.12, 0.03, 20), solid(0xc99a3c, { metal: 0.5, rough: 0.35, main: false })).position.y = 0.015;
  const body = mesh(new THREE.CylinderGeometry(R * top, R, 1, 20), solid(wax)); // unit height, scaled to the candle's length
  const poolMat = solid(wax.clone().lerp(new THREE.Color(0xffd070), 0.4), { rough: 0.2, main: false });
  const pool = mesh(new THREE.CylinderGeometry(1, 1, 1, 20), poolMat);
  const wick = mesh(new THREE.CylinderGeometry(0.008, 0.01, WICK, 6), solid(0x2a211c, { main: false })); wick.rotation.z = 0.12;
  const dripMat = solid(wax.clone().lerp(new THREE.Color(0xffd070), 0.25), { rough: 0.3, main: false });
  const drips = [[0.4, 0.45], [2.1, 0.3], [3.6, 0.55], [5.1, 0.38]].map(([a, f]) => {
    const stick = mesh(new THREE.CylinderGeometry(R * 0.11, R * 0.11, 1, 8), dripMat), bead = mesh(new THREE.SphereGeometry(R * 0.17, 8, 6), dripMat);
    bead.name = 'drip';
    return { a, f, stick, bead };
  });

  // Flame: blue cup at the base, orange outer teardrop, yellow-white inner teardrop.
  const flame = new THREE.Group(); group.add(flame);
  const orange = mesh(flameGeo(FW, FH), basic(0xff8a1f, { transparent: true, opacity: 0.88, depthWrite: false }), flame); orange.renderOrder = 2;
  const yellow = mesh(flameGeo(FW * 0.62, FH * 0.72), basic(0xffd84a, { transparent: true, opacity: 0.95, depthWrite: false }), flame); yellow.renderOrder = 3;
  const blue = mesh(new THREE.SphereGeometry(FW * 0.7, 14, 10), basic(0x3f6dff, { transparent: true, opacity: 0.85, depthWrite: false }), flame);
  blue.scale.set(1, 0.6, 1); blue.position.y = FW * 0.38; blue.renderOrder = 4;
  const glow = ctx.mat.glowSprite(0xff9a30, 1.2, 0.7); group.add(glow);

  // Smoke wisp: a thin wavy tube that only shows once the flame is out.
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return new THREE.Vector3(0.05 * u * Math.sin(u * 6), 0.4 * u, 0.04 * u * Math.cos(u * 5)); }));
  const smokeMat = basic(0xc9ccd2, { transparent: true, opacity: 0, depthWrite: false });
  const smoke = mesh(new THREE.TubeGeometry(curve, 28, 0.007, 5), smokeMat);

  function update(t, state) {
    const burn = state.params.burn, fl = state.params.flame, op = state.opacity === undefined ? 1 : state.opacity;
    const h = H * (1 - 0.7 * burn), tipY = h + WICK;
    body.scale.y = h; body.position.y = h / 2 + 0.03;
    const top0 = h + 0.03;
    pool.scale.set(R * (0.5 + 0.22 * burn), 0.012, R * (0.5 + 0.22 * burn)); pool.position.y = top0 + 0.004;
    wick.position.set(0.006, top0 + WICK / 2, 0);
    for (const d of drips) {
      const L = Math.min(h - 0.04, burn * d.f * H * 1.3), show = L > 0.012;
      d.stick.visible = d.bead.visible = show;
      if (!show) continue;
      const x = Math.cos(d.a) * (R * 0.99 + 0.004), z = Math.sin(d.a) * (R * 0.99 + 0.004);
      d.stick.scale.y = L; d.stick.position.set(x, top0 - L / 2, z); d.bead.position.set(x, top0 - L, z);
    }
    const flick = 1 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7 + 1.3), sway = 0.1 * Math.sin(t * 4.3) + 0.05 * Math.sin(t * 11.1);
    flame.visible = glow.visible = fl > 0.02;
    flame.position.set(0.006, tipY - 0.015 + top0 - h, 0);
    flame.scale.set((0.35 + 0.65 * fl) * (2 - flick), fl * flick, (0.35 + 0.65 * fl) * (2 - flick));
    flame.rotation.z = sway * fl; yellow.rotation.z = -0.5 * sway * fl;
    glow.position.set(0, flame.position.y + 0.16 * fl, 0); glow.scale.setScalar(0.4 + 0.8 * fl);
    glow.material.opacity = op * fl * (0.55 + 0.1 * Math.sin(t * 9.1));
    const sm = Math.min(1, Math.max(0, 1 - fl / 0.15));
    smoke.visible = sm > 0.01; smoke.position.set(0.006, tipY + top0 - h, 0);
    smoke.scale.set(1 + 0.4 * Math.sin(t * 1.7), 1, 1 + 0.4 * Math.cos(t * 1.3)); smoke.rotation.y = 0.6 * Math.sin(t * 0.9);
    smokeMat.opacity = op * sm * (0.6 + 0.15 * Math.sin(t * 2.3));
  }
  update(0, { opacity: 1, params: { burn: 0, flame: 1 } });
  return {
    object: group, update,
    bounds: new THREE.Box3(new THREE.Vector3(-R - 0.12, 0, -R - 0.12), new THREE.Vector3(R + 0.12, H + 0.55, R + 0.12)),
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
