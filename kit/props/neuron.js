// Prop: neuron. A nerve cell lying left to right: a lumpy cell body and branching dendrites on the
// left, a long axon wrapped in cream myelin segments with bare gaps (nodes of Ranvier), ending on the right in a spray
// of terminal branches with round buttons. Glowing pulses run from the cell body down the axon and flash the buttons.
// Exports: meta, build(params, ctx). Pulses and a gentle drift are a pure function of t.

import * as THREE from 'three';
import { sweep, tube, merge } from './lib/sweep.js';
import { fbm } from './lib/noise.js';
import { sampledBounds } from './lib/sampled-bounds.js';

export const meta = {
  name: 'neuron',
  summary: 'A nerve cell: body with branching dendrites, long myelinated axon and terminals. Glowing pulses run down the axon ("signal").',
  notes: 'Dendrites and cell body left, axon terminals right. signal 1 fires a pulse every 1.5 s (each takes 1.2 s).',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#7f8cff', doc: 'colour of the cell body, dendrites and axon' },
    pulse: { type: 'color', default: '#fff2a0', doc: 'colour of the travelling signal' },
  },
  animatable: {
    signal: { min: 0, max: 1, default: 0.6, doc: 'how often it fires: 0 quiet, 1 a pulse every 1.5 s' },
  },
};

const SOMA = new THREE.Vector3(-0.3, 0.02, 0), PERIOD = 1.5, TRAVEL = 1.2;
const AXON = new THREE.CatmullRomCurve3([[-0.24, 0.0, 0], [-0.1, -0.035, 0.01], [0.05, 0.0, -0.01], [0.2, 0.03, 0.01], [0.33, 0.0, 0]].map(p => new THREE.Vector3(...p)));

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), cellGroup = new THREE.Group(); group.add(cellGroup);
  const rng = ctx.rng;
  const cellMat = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.45, rim: 0.4 }));
  const myelin = keep(ctx.mat.solid(0xf1e7cc, { rough: 0.4, rim: 0.3, main: false }));
  const pulseColor = ctx.color(params.pulse);
  const buttonMat = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.4, rim: 0.4, emissive: 0.05 }));   // main: follows colour changes; update sets its flash after the engine's glow

  // Dendrites: seven main branches leaving the body away from the axon, each forking two or three times, wavy and tapering.
  const dirs = [], parts = [];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.38 + (k / 6) * 1.24) + (rng() - 0.5) * 0.2;
    dirs.push(new THREE.Vector3(Math.cos(a), Math.sin(a), (rng() - 0.5) * 0.8).normalize());
  }
  const grow = (from, dir, len, r, depth) => {
    const pts = [from.clone()];
    let p = from.clone(), d = dir.clone();
    for (let i = 0; i < 3; i++) {
      d.add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.5)).normalize();
      p = p.clone().addScaledVector(d, len / 3); pts.push(p);
    }
    parts.push(tube(THREE, pts.map(q => q.toArray()), r, r * 0.6, 8, 6));
    if (depth === 0) return;
    const n = depth === 2 ? 2 : 2 + (rng() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const nd = d.clone().add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.1)).normalize();
      grow(p, nd, len * (0.62 + 0.15 * rng()), r * 0.6, depth - 1);
    }
  };
  for (const d of dirs) grow(SOMA.clone().addScaledVector(d, 0.05), d, 0.13 + 0.05 * rng(), 0.016, 2);

  // Cell body: a lumpy rounded star, pulled out toward each dendrite and toward the axon (the axon hillock).
  const soma = keep(new THREE.SphereGeometry(0.07, 32, 24)), sp = soma.attributes.position, v = new THREE.Vector3();
  const pulls = [...dirs, new THREE.Vector3(1, -0.1, 0).normalize()];
  for (let i = 0; i < sp.count; i++) {
    v.fromBufferAttribute(sp, i).normalize();
    let k = 1 + 0.12 * (fbm(5, v.x * 3, v.y * 3, v.z * 3, 3) - 0.5);
    for (const d of pulls) k += 0.55 * Math.pow(Math.max(0, v.dot(d)), 8);
    v.multiplyScalar(0.07 * k); v.z *= 0.8;
    sp.setXYZ(i, v.x + SOMA.x, v.y + SOMA.y, v.z + SOMA.z);
  }
  soma.computeVertexNormals();
  parts.push(soma);
  // Axon: thin core along the whole path (shows in the gaps between the myelin).
  const axon = sweep(THREE, 90, 8, u => 0.011 + 0.012 * Math.max(0, 1 - u / 0.06));
  axon.set(u => AXON.getPointAt(u).toArray());
  parts.push(axon.geo);

  // Terminals: the axon end splits into five short branches, each with a round button (a synapse) at its tip.
  const end = AXON.getPointAt(1), buttons = [];
  for (let k = 0; k < 5; k++) {
    const a = -0.9 + k * 0.45 + (rng() - 0.5) * 0.15;
    const tip = end.clone().add(new THREE.Vector3(Math.cos(a) * 0.12, Math.sin(a) * 0.12, (rng() - 0.5) * 0.06));
    const mid = end.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, (rng() - 0.5) * 0.03, 0));
    parts.push(tube(THREE, [end.toArray(), mid.toArray(), tip.toArray()], 0.009, 0.006, 8, 6));
    buttons.push(tip);
  }
  cellGroup.add(new THREE.Mesh(keep(merge(THREE, parts)), cellMat));
  const bGeo = keep(new THREE.SphereGeometry(0.019, 12, 8));
  for (const b of buttons) { const m = new THREE.Mesh(bGeo, buttonMat); m.position.copy(b); cellGroup.add(m); }

  // Myelin: eight cream sheaths with rounded ends and small bare gaps between them.
  const sheaths = [];
  const N = 8, u0 = 0.08, u1 = 0.93, gap = 0.012;
  for (let k = 0; k < N; k++) {
    const a = u0 + ((u1 - u0) * k) / N + gap, b = u0 + ((u1 - u0) * (k + 1)) / N - gap;
    const s = sweep(THREE, 16, 10, w => 0.026 * Math.pow(Math.sin(Math.PI * w), 0.35));
    s.set(w => AXON.getPointAt(a + (b - a) * w).toArray());
    sheaths.push(s.geo);
  }
  cellGroup.add(new THREE.Mesh(keep(merge(THREE, sheaths)), myelin));

  group.updateMatrixWorld(true);
  // A gentle drift (slow sway and bob); the size box covers it at every time.
  const drift = t => {
    cellGroup.rotation.set(0.05 * Math.sin(0.31 * t), 0.08 * Math.sin(0.23 * t + 1), 0.03 * Math.sin(0.27 * t + 2));
    cellGroup.position.y = 0.01 * Math.sin(0.5 * t);
  };
  const bounds = sampledBounds(THREE, group, drift, Array.from({ length: 80 }, (_, i) => i * 0.5), 0.005);

  // The pulse: a bright bead a little wider than the myelin, with a soft glow round it and a fading tail.
  const beadMat = keep(ctx.mat.solid(pulseColor, { rough: 0.3, rim: 0.6, main: false, emissive: 2.2 }));
  const beadGeo = keep(new THREE.SphereGeometry(0.03, 16, 12));
  const GLOW_SIZE = [0.16, 0.125, 0.09];
  const pulses = [0, 1].map(() => {
    const bead = new THREE.Mesh(beadGeo, beadMat);
    const glows = GLOW_SIZE.map((s, i) => ctx.mat.glowSprite(pulseColor, s, 0.9 - i * 0.25));
    for (const g of glows) { keep(g.material); cellGroup.add(g); }
    cellGroup.add(bead);
    return { bead, glows };
  });
  const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

  function update(t, state) {
    const signal = state.params.signal ?? 0.6;
    let flash = 0;
    pulses.forEach((p, j) => {
      const k = Math.floor(t / PERIOD) - j, u = (t - k * PERIOD) / TRAVEL;
      const fires = k >= 0 && ((k * 0.6180339) % 1) < signal;             // a fixed pattern per pulse, so a lower signal skips some
      // Each part grows in at the cell body and shrinks away over the last stretch of the axon (size 0 at both ends), so nothing pops.
      const env = w => (fires && w > 0 && w < 1) ? ease(0, 0.25, w) * (1 - ease(0.7, 1, w)) : 0;
      const eb = env(u);
      p.bead.visible = eb > 0;
      p.bead.scale.setScalar(eb);
      p.glows.forEach((g, i) => {
        const w = u - i * 0.035, e = env(w);
        g.visible = e > 0;
        g.scale.setScalar(GLOW_SIZE[i] * e);
        g.position.copy(AXON.getPointAt(Math.min(1, Math.max(0, w))));
      });
      p.bead.position.copy(AXON.getPointAt(Math.min(1, Math.max(0, u))));
      if (fires && u > 0.6 && u < 1.7) flash = Math.max(flash, ease(0.6, 0.9, u) * Math.exp(-(((u - 1.05) / 0.2) ** 2)));   // rises from 0 as the pulse arrives, dies away after
    });
    buttonMat.emissive.setHex(pulseColor); buttonMat.emissiveIntensity = 0.05 + 2 * flash;
    drift(t);
  }
  update(0, { params: { signal: 0.6 } });
  return { object: group, bounds, update, dispose() { for (const x of made) x.dispose(); } };
}
