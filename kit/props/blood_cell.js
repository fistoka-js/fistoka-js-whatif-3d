// Prop: blood_cell. Red blood cells: smooth biconcave discs (thick rim, thin dimpled middle), shaped by the measured
// red-cell profile (Evans and Fung), each tumbling slowly and drifting a little.
// Exports: meta, build(params, ctx). Motion is a pure function of t.

import * as THREE from 'three';

export const meta = {
  name: 'blood_cell',
  summary: 'Red blood cells: smooth dimpled discs tumbling slowly, as if carried in blood.',
  notes: 'Biconcave discs (thick rim, thin middle), each turning slowly. Count 1 is one big cell.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#c81e2c', doc: 'cell colour' },
    count: { type: 'int', min: 1, max: 6, default: 3, doc: 'how many cells' },
  },
  animatable: {},
};

// Half-thickness of a red cell at x = distance from its centre / its radius (Evans and Fung 1972:
// z = 0.5 sqrt(1 - x^2) (0.81 + 7.83 x^2 - 4.39 x^4) micrometres for radius 3.91, here divided by 3.91 for radius 1).
const half = x => Math.sqrt(Math.max(0, 1 - x * x)) * (0.1036 + 1.0013 * x * x - 0.5614 * x ** 4);

export function build(params, ctx) {
  const n = Math.max(1, Math.min(6, Math.round(params.count ?? 3)));
  const R = 0.5, pts = [];
  for (let i = 0; i <= 30; i++) {                 // from the bottom centre round the rim to the top centre; dense at the rim
    const f = -Math.PI / 2 + (i / 30) * Math.PI, x = Math.max(1e-4, Math.cos(f));
    pts.push(new THREE.Vector2(R * x, Math.sign(f) * R * half(x)));
  }
  const geo = new THREE.LatheGeometry(pts, 40);
  const mat = ctx.mat.solid(ctx.color(params.color), { rough: 0.42, rim: 0.32 });

  // Places for the cells: far enough apart that two turning cells never touch, in a loose flattened cluster.
  const spots = [[0, 0, 0]];
  for (let tries = 0, spread = 0.9; spots.length < n; tries++) {
    if (tries % 60 === 59) spread += 0.2;
    const p = [(ctx.rng() * 2 - 1) * spread, (ctx.rng() * 2 - 1) * spread * 0.8, (ctx.rng() * 2 - 1) * spread * 0.45];
    if (spots.every(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.08)) spots.push(p);
  }
  const group = new THREE.Group(), cells = [], BOB = 0.03;
  const bounds = new THREE.Box3();
  for (const s of spots) {
    const m = new THREE.Mesh(geo, mat);
    const c = { m, s, a: ctx.rng() * 6.28, b: ctx.rng() * 6.28, sa: 0.18 + 0.12 * ctx.rng(), sb: 0.12 + 0.1 * ctx.rng(), ph: ctx.rng() * 6.28 };
    cells.push(c); group.add(m);
    bounds.union(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...s), new THREE.Vector3(1, 1 + 2 * BOB, 1)));   // any turn fits in a sphere of radius 0.5
  }
  function update(t) {
    for (const c of cells) {
      c.m.position.set(c.s[0], c.s[1] + BOB * Math.sin(0.7 * t + c.ph), c.s[2]);
      c.m.rotation.set(c.a + c.sa * t, c.b + c.sb * t, 0.3 * Math.sin(0.25 * t + c.ph));
    }
  }
  update(0);
  return { object: group, bounds, update, dispose() { geo.dispose(); mat.dispose(); } };
}
