// Prop: mouse. A small friendly cartoon mouse: big round ears, whiskers, long thin tail, pink feet. Faces +x.
// Exports: meta, build(params, ctx). Legs, breathing and the tail are pure functions of t and the animatable values.

import * as THREE from 'three';

export const meta = {
  name: 'mouse',
  summary: 'A small cartoon mouse (stand/run/sit) with big ears and a long tail. Good for biology and scale scenes.',
  tags: ['animal', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#a9a39b', doc: 'fur colour' },
    pose: { type: 'enum', values: ['stand', 'run', 'sit'], default: 'stand', doc: 'stand on four feet, run (stretched out), or sit up' },
  },
  animatable: {
    run: { min: 0, max: 1, default: 0, doc: 'leg cycle strength: 0 = feet still, 1 = full scamper (run pose never goes below 0.4)' },
    breathe: { min: 0, max: 1, default: 0.5, doc: 'how much the body gently rises and falls' },
  },
};

const NSEG = 9, SEG = 0.11;
// tail bend per segment (rad, + = down): down to the floor then level; sitting lies flat on the floor; running lifts it
const TAIL = [0.3, 0.2, 0.1, -0.25, -0.25, -0.1, 0, 0, 0], TAIL_SIT = [0, 0, 0, 0, 0, 0, 0, 0, 0], TAIL_RUN = [-0.1, -0.05, 0, 0.05, 0.05, 0, 0, 0, 0];

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const fur = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.6, rim: 0.3 }));
  const pale = keep(ctx.mat.solid(new THREE.Color(ctx.color(params.color)).lerp(new THREE.Color(0xffffff), 0.45).getHex(), { rough: 0.6, main: false }));
  const pink = keep(ctx.mat.solid(0xf29aa8, { rough: 0.5, main: false })), black = keep(ctx.mat.solid(0x0b0c10, { rough: 0.2, main: false, rim: 0 }));
  const white = keep(ctx.mat.solid(0xffffff, { rough: 0.2, main: false }));
  const sph = keep(new THREE.SphereGeometry(1, 18, 12)), cone = keep(new THREE.ConeGeometry(1, 1, 14)), cyl = keep(new THREE.CylinderGeometry(1, 1, 1, 8));
  const whiskerG = keep(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4));
  const tailGs = [];
  for (let i = 0; i < NSEG; i++) { const g = keep(new THREE.CylinderGeometry(0.03 - i * 0.0025, 0.032 - i * 0.0025, SEG, 8)); g.rotateZ(Math.PI / 2); g.translate(-SEG / 2, 0, 0); tailGs.push(g); }

  const sit = params.pose === 'sit', runPose = params.pose === 'run';
  const root = new THREE.Group(), core = new THREE.Group();
  root.add(core);
  const H = sit ? new THREE.Vector3(-0.2, 0.16, 0) : new THREE.Vector3(-0.25, 0.2, 0);   // core origin = the haunch, so sitting tips the body up around it
  core.position.copy(H);
  const m = (parent, geo, mat, x, y, z, sx, sy = sx, sz = sx) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  const c = (geo, mat, x, y, z, ...s) => m(core, geo, mat, x - H.x, y - H.y, z - H.z, ...s);   // place in "stand" body coordinates

  const bodyMesh = c(sph, fur, 0, 0.24, 0, 0.4, 0.23, 0.22);   // body
  c(sph, pale, 0.02, 0.17, 0, 0.3, 0.14, 0.17);              // pale belly
  c(sph, fur, 0.4, 0.3, 0, 0.19, 0.17, 0.16);                // head
  const snout = c(cone, fur, 0.66, 0.28, 0, 0.1, 0.26, 0.1); snout.rotation.z = -Math.PI / 2;
  c(sph, pink, 0.79, 0.28, 0, 0.04);                         // nose
  for (const s of [-1, 1]) {
    const ear = c(sph, fur, 0.3, 0.46, s * 0.14, 0.14, 0.14, 0.03); ear.rotation.set(s * 0.5, s * 0.4, 0);
    const inner = c(sph, pink, 0.31, 0.465, s * 0.158, 0.1, 0.1, 0.02); inner.rotation.copy(ear.rotation);
    c(sph, white, 0.52, 0.35, s * 0.1, 0.035); c(sph, black, 0.545, 0.355, s * 0.108, 0.02);   // eyes
    for (let k = -1; k <= 1; k++) {                           // whiskers: fan of three
      const pv = new THREE.Group(); pv.position.set(0.64 - H.x, 0.285 - H.y, s * 0.07); pv.rotation.set(0, s * (0.3 + k * 0.28), k * 0.12); core.add(pv);
      const w = new THREE.Mesh(whiskerG, white); w.rotation.x = Math.PI / 2; w.position.z = s * 0.15; pv.add(w);
    }
  }

  // tail: chain of thin segments, a pure function of t
  const tail = new THREE.Group(); if (sit) { tail.position.set(-0.4, 0.04, 0); root.add(tail); } else { tail.position.set(-0.62 - H.x, 0.2 - H.y, 0); core.add(tail); }
  const segs = []; let parent = tail;
  for (let i = 0; i < NSEG; i++) { const g = new THREE.Group(); if (i) g.position.x = -SEG; parent.add(g); g.add(new THREE.Mesh(tailGs[i], pink)); segs.push(g); parent = g; }

  // legs: [x, z, hind]; each a pivot at the hip with a thin leg and a pink foot
  const legs = [];
  for (const [x, z, hind] of [[0.24, 0.13, 0], [0.24, -0.13, 0], [-0.2, 0.15, 1], [-0.2, -0.15, 1]]) {
    const piv = new THREE.Group(), toCore = sit && !hind;
    piv.position.set(x, 0.21, z);
    if (toCore) { piv.position.set(x - H.x, 0.21 - H.y, z); core.add(piv); } else root.add(piv);
    const len = hind && sit ? 0.2 : 0.17;
    m(piv, cyl, fur, 0, -len / 2, 0, 0.045, len, 0.045);
    m(piv, sph, pink, 0.04, -len - 0.005, 0, 0.085, 0.035, 0.05);
    legs.push({ piv, hind, x: x, z, ph: (x > 0) === (z > 0) ? 0 : Math.PI });   // diagonal pairs move together
    if (sit) { piv.rotation.z = hind ? 1.45 : 0.9; if (hind) piv.position.set(-0.27, 0.085, z); m(piv, sph, fur, 0, 0, 0, 0.1, 0.1, 0.085); }
  }

  const tilt = sit ? 1.0 : runPose ? -0.06 : 0; let lift = 0;
  const update = (t, state) => {
    const p = state && state.params || {}, br = p.breathe ?? meta.animatable.breathe.default;
    const speed = sit ? 0 : Math.max(p.run ?? 0, runPose ? 0.4 : 0);
    const ph = t * 13, bob = Math.sin(t * 2.2);
    core.position.y = H.y + lift + 0.012 * br * bob + speed * 0.022 * Math.abs(Math.sin(ph));
    core.scale.y = 1 + 0.025 * br * bob;
    core.rotation.z = tilt + speed * 0.07 * Math.sin(ph * 2) + 0.01 * br * bob;
    for (const l of legs) if (!sit) l.piv.rotation.z = (runPose ? -0.25 : 0) + speed * 0.9 * Math.sin(ph + l.ph + (l.hind ? 0.5 : 0));
    else if (!l.hind) l.piv.rotation.z = 0.9 + 0.08 * Math.sin(t * 5);
    segs.forEach((s, i) => {
      s.rotation.y = (0.16 + 0.12 * speed) * Math.sin(t * (2.2 + 4 * speed) - i * 0.6) * (sit ? 2.2 : 1);
      s.rotation.z = (sit ? TAIL_SIT : runPose ? TAIL_RUN : TAIL)[i] - (i === 0 ? speed * 0.1 : 0);
    });
  };
  update(0);
  if (sit) { lift = -new THREE.Box3().setFromObject(bodyMesh).min.y; update(0); }   // sitting tips the rump below the floor: lift the body onto it
  root.rotation.y = -0.45;
  const bounds = new THREE.Box3();
  for (let i = 0; i < 40; i++) { update(i * 0.37, { params: { run: i % 2, breathe: 1 } }); bounds.expandByObject(root, true); }
  update(0); bounds.min.y = 0;
  return { object: root, bounds, update, dispose() { for (const x of made) x.dispose(); } };
}
