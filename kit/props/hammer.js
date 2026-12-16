// Prop: hammer. A chunky claw hammer that swings about the end of its handle (where a hand would hold it).
// Animate "swing" 0..1: back-swing, upright, strike. Exports: meta, build(params, ctx).

import * as THREE from 'three';

export const meta = {
  name: 'hammer',
  summary: 'A claw hammer. Animate "swing" 0..1 to raise it and bring it down about the handle end (builders, impact).',
  tags: ['tool', 'basic'],
  notes: 'Swings in its own left-right/up-down plane: from the front the head goes from the left (back-swing) over the top to the right (strike, face down); use rotate [0,y,0] to turn that plane. The size box covers the whole swing, so it looks about half the size of other props: use size 1.5 to 2. It does not hit or move anything and has no sound, impact flash or nail.',
  floats: false,
  params: {
    color: { type: 'color', default: 'grey', doc: 'colour of the steel head (the "color" action recolours the head only)' },
    handle: { type: 'enum', values: ['wood', 'rubber', 'fiberglass'], default: 'wood', doc: 'wood handle, black rubber grip on steel, or yellow fibreglass with a rubber grip' },
  },
  animatable: {
    swing: { min: 0, max: 1, default: 0.33, doc: '0 = cocked back (leaning 45 deg away from the face), 0.33 = upright, 1 = struck: handle level, face down. Turns about the handle end' },
  },
};

const H = 0.9;                                   // handle length; the head sits on top of it
const ANGLE = s => THREE.MathUtils.degToRad(45 - 135 * s);   // rotation about z: + leans to -x (back), - leans to +x (strike)
const HANDLE = {
  wood: { body: 0xb9814a, grip: null },
  rubber: { body: 0x7b828a, grip: 0x24272d },
  fiberglass: { body: 0xffc21f, grip: 0x24272d },
};

export function build(params, ctx) {
  const hd = HANDLE[params.handle];
  const group = new THREE.Group(), swing = new THREE.Group();   // swing turns about the origin = the handle's butt end
  group.add(swing);
  const geos = [], mats = [];
  const headG = new THREE.Group(); headG.position.y = H; headG.scale.setScalar(1.45); swing.add(headG);   // chunky toy proportions: big head
  const add = (geo, mat, x = 0, y = 0, z = 0, to = swing) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  const steel = ctx.mat.solid(ctx.color(params.color), { rough: 0.3, metal: 0.75 });
  const bodyMat = ctx.mat.solid(hd.body, { rough: hd.grip ? 0.35 : 0.7, metal: hd.grip ? 0.5 : 0, main: false });
  mats.push(steel, bodyMat);

  // Handle: a lathe (radius, height) with a flared butt, thicker at the head so it reads from afar.
  const prof = [[0, 0], [0.058, 0], [0.066, 0.03], [0.045, 0.16], [0.04, 0.5], [0.044, 0.78], [0.05, H + 0.04], [0, H + 0.04]];
  add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * 1.3, y)), 14), bodyMat);
  if (hd.grip) {                                  // rubber grip sleeve over the lower half, slightly fatter
    const gm = ctx.mat.solid(hd.grip, { rough: 0.9, main: false }); mats.push(gm);
    const g = [[0, 0], [0.066, 0], [0.074, 0.03], [0.056, 0.16], [0.05, 0.4], [0.054, 0.44], [0, 0.44]];
    add(new THREE.LatheGeometry(g.map(([r, y]) => new THREE.Vector2(r * 1.3, y)), 14), gm);
  }

  // Head: a block on the handle top (the "eye"), a flared round striking face on +x, a curved split claw on -x.
  add(new THREE.BoxGeometry(0.16, 0.13, 0.11), steel, 0, 0, 0, headG);
  const face = [[0.052, 0], [0.066, 0.025], [0.068, 0.1], [0.06, 0.125], [0, 0.125]];   // (radius, along x)
  const fg = new THREE.LatheGeometry(face.map(([r, x]) => new THREE.Vector2(r, x)), 14);
  fg.rotateZ(-Math.PI / 2);                        // lathe axis y -> +x
  add(fg, steel, 0.07, 0, 0, headG);
  const sh = new THREE.Shape();                    // claw side view: from the eye, down and out to a tip
  sh.moveTo(-0.05, 0.065); sh.bezierCurveTo(-0.17, 0.07, -0.27, 0.03, -0.31, -0.12);
  sh.lineTo(-0.285, -0.125); sh.bezierCurveTo(-0.24, -0.02, -0.16, -0.035, -0.05, -0.065); sh.closePath();
  for (const z of [-1, 1]) {                       // two prongs with a slit between them
    const cg = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 8 });
    add(cg, steel, 0, 0, z > 0 ? 0.014 : -0.054, headG);
  }

  swing.rotation.z = ANGLE(meta.animatable.swing.default);
  // The bounds cover the whole swing (and an idle margin), so the prop keeps one size while it moves.
  const bounds = new THREE.Box3();
  for (let i = 0; i <= 24; i++) { swing.rotation.z = ANGLE(i / 24); swing.updateMatrixWorld(true); bounds.union(new THREE.Box3().setFromObject(group)); }
  const update = (t, state) => {
    const s = state?.params?.swing ?? meta.animatable.swing.default;
    swing.rotation.z = ANGLE(Math.min(1, Math.max(0, s)));
  };
  update(0, {});
  return {
    object: group, update, bounds,
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); },
  };
}
