// Prop: bullet. A fired rifle bullet (the projectile only, no casing) flying nose first toward +x.
// Exports: meta, build(params, ctx). Animate "speed" 0..1 for the streaks trailing behind it.

import * as THREE from 'three';

export const meta = {
  name: 'bullet',
  summary: 'A rifle bullet flying nose first to +x, with speed streaks. For speed comparisons.',
  tags: ['object'],
  floats: true,
  params: { color: { type: 'color', default: '#d98a4a', doc: 'jacket metal colour' } },
  animatable: { speed: { min: 0, max: 1, default: 0.7, doc: 'length and strength of the streaks behind it (0 = none)' } },
};

export function build(params, ctx) {
  const group = new THREE.Group();
  // [radius, distance along the bullet]: flat base, body with one crimp groove, then the pointed nose
  const outline = [[0, -0.5], [0.13, -0.5], [0.165, -0.46], [0.165, -0.2], [0.145, -0.18], [0.145, -0.13], [0.165, -0.11], [0.165, 0.06]];
  for (let i = 1; i <= 10; i++) { const u = i / 10; outline.push([0.165 * Math.cos(u * Math.PI / 2) ** 0.85, 0.06 + 0.44 * u]); }
  const geo = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), 40);
  geo.rotateZ(-Math.PI / 2);
  const mat = ctx.mat.solid(ctx.color(params.color), { rough: 0.3, metal: 0.55, rim: 0.4 });
  group.add(new THREE.Mesh(geo, mat));

  const lineGeo = new THREE.CylinderGeometry(0.012, 0.001, 1, 8);
  lineGeo.rotateZ(-Math.PI / 2);
  lineGeo.translate(-0.5, 0, 0);                  // the thick end sits at the origin, the tail trails to -x
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const lines = [[0.14, 0.8], [0, 1], [-0.14, 0.65]].map(([y, len]) => {
    const m = new THREE.Mesh(lineGeo, lineMat);
    m.position.set(-0.58, y, 0);
    ctx.mat.noBounds(m);
    group.add(m);
    return { m, len };
  });

  function update(t, state) {
    const v = Math.max(0, Math.min(1, state.params.speed));
    lines.forEach((l, i) => { l.m.visible = v > 0.01; l.m.scale.x = v * l.len * (0.85 + 0.15 * Math.sin(t * 23 + i * 2)) * 0.7 + 1e-4; });
  }
  update(0, { params: { speed: 0.7 } });
  return {
    object: group,
    update,
    dispose() { for (const x of [geo, lineGeo, mat, lineMat]) x.dispose(); },
  };
}
