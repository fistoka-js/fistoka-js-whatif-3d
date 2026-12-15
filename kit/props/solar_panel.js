// Prop: solar_panel. A tilted panel of dark blue cells (silver grid lines) on a small stand, with an output cable.
// Exports: meta, build(params, ctx). Animatable power (cells brighten, glow pulses run down the cable) and tilt.
// cutaway: one cell is lifted off and shown as its layers (glass, n-type, p-type silicon, back contact).

import * as THREE from 'three';
import { rbox, kit } from './lib/machines.js';

export const meta = {
  name: 'solar_panel',
  summary: 'A solar panel on a stand: blue cells, output cable. power lights it, tilt aims it, cutaway shows a cell.',
  tags: ['machine', 'energy', 'everyday'],
  floats: false,
  notes: 'The face looks toward the camera (+z) and tilts up and back. The cable leaves the stand and ends in a plug on the right (+x). cutaway lifts one cell off the top right as a stack of layers, top to bottom: glass, n-type silicon (blue), p-type silicon (red), back contact (silver).',
  params: {
    color: { type: 'color', default: '#16337a', doc: 'cell colour' },
    cutaway: { type: 'bool', default: false, doc: 'lift one cell off and show its four layers' },
  },
  animatable: {
    power: { min: 0, max: 1, default: 0.5, doc: 'power output: cells brighten and glow pulses run down the cable to the plug (0 = dark, 1 = full)' },
    tilt: { min: 0, max: 1, default: 0.5, doc: 'panel angle from the ground (0 = nearly flat, 1 = nearly upright)' },
  },
};

const W = 1.6, D = 1.0, COLS = 6, ROWS = 4, PIVOT = 0.62;
const CUT = [4, 1];   // [column, row] of the cell that is lifted off in the cutaway

export function build(params, ctx) {
  const k = kit(ctx), root = new THREE.Group(), panel = new THREE.Group();
  const m = (g, mt, x, y, z, p = panel) => k.mesh(g, mt, x, y, z, p);
  const silver = k.mat(0xc9d0da, { rough: 0.3, metal: 0.8 }), dark = k.mat(0x2a2f38, { rough: 0.5 });
  const cellMat = k.main(ctx.color(params.color), { rough: 0.22, metal: 0.25 });
  // Stand: base, post, hinge. The panel turns about the hinge.
  m(rbox(0.7, 0.05, 0.45, 0.02), dark, 0, 0.025, 0, root);
  m(new THREE.CylinderGeometry(0.04, 0.05, PIVOT - 0.05, 16), dark, 0, 0.05 + (PIVOT - 0.05) / 2, 0, root);
  const hinge = m(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 16), silver, 0, PIVOT, 0, root); hinge.rotation.z = Math.PI / 2;
  root.add(panel); panel.position.y = PIVOT;
  // Panel: frame, silver backing, cells, long silver busbars.
  const F = 0.05, T = 0.05, y0 = 0.1;   // panel sits above the hinge
  for (const s of [-1, 1]) {
    m(rbox(W, T, F, 0.012), silver, 0, y0, s * (D - F) / 2);
    m(rbox(F, T, D, 0.012), silver, s * (W - F) / 2, y0, 0);
  }
  m(new THREE.BoxGeometry(W - 0.02, 0.02, D - 0.02), silver, 0, y0 - 0.005, 0);
  const cw = (W - 2 * F) / COLS, cd = (D - 2 * F) / ROWS, gap = 0.016;
  const cx = i => -W / 2 + F + (i + 0.5) * cw, cz = j => -D / 2 + F + (j + 0.5) * cd;
  const cells = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const c = m(new THREE.BoxGeometry(cw - gap, 0.02, cd - gap), cellMat, cx(i), y0 + 0.012, cz(j));
    if (params.cutaway && i === CUT[0] && j === CUT[1]) c.visible = false;
    cells.push(c);
  }
  for (let i = 0; i < COLS; i++) for (const s of [-0.28, 0.28]) m(new THREE.BoxGeometry(0.008, 0.004, D - 2 * F - 0.02), silver, cx(i) + s * cw, y0 + 0.024, 0);
  // Cutaway: layers lifted along the panel normal, with four thin posts down to the empty cell slot.
  if (params.cutaway) {
    const s = 1.8, sw = (cw - gap) * s, sd = (cd - gap) * s, X = cx(CUT[0]), Z = cz(CUT[1]), base = 0.2;
    const glass = k.raw(new THREE.MeshStandardMaterial({ color: 0xbfe0ff, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }));
    const pType = k.mat(0xe0533a, { rough: 0.35 }), nType = k.mat(0x2f86ff, { rough: 0.3, emissive: 0.15 });
    // bottom to top: back contact, p-type (thick), n-type (thin), glass; each shifted a little so its edge shows face-on
    [[0.03, silver], [0.08, pType], [0.04, nType], [0.04, glass]].reduce((y, [h, mt], n) => {
      m(rbox(sw, h, sd, 0.01), mt, X, y0 + y + h / 2, Z - 0.06 * n); return y + h + 0.07;
    }, base);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const h = base - 0.02;
      m(new THREE.CylinderGeometry(0.004, 0.004, h, 6), silver, X + a * sw / 2, y0 + 0.02 + h / 2, Z + b * sd / 2);
    }
  }
  // Output cable from the hinge, down the post and along the ground to a plug with a glowing tip.
  const path = new THREE.CatmullRomCurve3([[0, PIVOT - 0.06, -0.06], [0, 0.35, -0.08], [0, 0.07, -0.02], [0.2, 0.025, 0.25], [0.8, 0.025, 0.4], [1.25, 0.03, 0.4]].map(a => new THREE.Vector3(...a)));
  m(new THREE.TubeGeometry(path, 60, 0.016, 8), dark, 0, 0, 0, root);
  const plug = m(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 16), dark, 1.3, 0.04, 0.4, root); plug.rotation.z = Math.PI / 2;
  const tipMat = k.raw(new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.3, emissive: 0xffd23a, emissiveIntensity: 0 }));
  m(new THREE.SphereGeometry(0.035, 16, 12), tipMat, 1.37, 0.04, 0.4, root);
  const endGlow = ctx.mat.glowSprite(0xffd23a, 1, 1); endGlow.position.set(1.37, 0.05, 0.4); root.add(endGlow);
  const pulses = [0, 1, 2].map(() => { const s = ctx.mat.glowSprite(0xffe066, 1, 1); root.add(s); return s; });
  const P = new THREE.Vector3();
  return {
    object: root,
    update(t, state) {
      const pw = Math.min(1, Math.max(0, state.params.power)), tl = Math.min(1, Math.max(0, state.params.tilt));
      panel.rotation.x = (15 + 65 * tl) * Math.PI / 180;
      const c = cellMat.color; cellMat.emissive.copy(c).multiplyScalar(1 / Math.max(c.r, c.g, c.b, 0.05));   // glow in the cell colour, brightened
      cellMat.emissiveIntensity = pw * (0.5 + 0.08 * Math.sin(t * 3));
      tipMat.emissiveIntensity = pw * 1.6;
      endGlow.visible = pw > 0.02; endGlow.scale.setScalar(0.1 + 0.4 * pw * (0.9 + 0.1 * Math.sin(t * 5)));
      pulses.forEach((s, n) => {
        s.visible = pw > 0.02;
        path.getPointAt(((t * 0.4 + n / 3) % 1 + 1) % 1, P); s.position.copy(P);
        s.scale.setScalar(0.04 + 0.14 * pw);
      });
    },
    dispose() { k.dispose(); },
  };
}
