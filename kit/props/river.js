// Prop: river. Land with a winding river cut through it, running on past the size box to every side so it fills the frame (the far edges fade into dark green-grey, no slab edge in view): green banks, pale sandy edges, and blue water whose streaks and foam flecks run along the flow (toward +z, the front).
// The land lies a hair above the ground in and round the size box, so a prop standing on the ground beside the box is not buried;
// behind the box it rises gently, so the river runs downhill toward the front all the way, on one smooth ground with no step.
// Exports: meta, build(params, ctx). The flow is a pure function of t.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { hash, smoothstep, fbm } from './lib/noise.js';

export const meta = {
  name: 'river',
  summary: 'A winding river between green banks, water always flowing toward the front with foam flecks. For rivers, erosion, valleys.',
  notes: 'Fills the frame: flat land with the river across it, a hair above the ground in and round its size box, running on past the box to every side. Behind the box the land and river rise gently, by 0.3 x size from 0.7 to 3.6 x size back, so the river runs downhill toward +z (toward the viewer) all the time; turn it with "rotate" to change the flow direction. Other props stand on the ground beside the box, outside its size box, and show whole (only ships and icebergs may sit on the water inside it). On an environment with ground relief the rise hides it only while the relief stays under 0.3 x size: use size 1.5 or more on "mountains" (relief about 0.45), 1.3 on "arctic", 1.1 on "cave", 0.8 on "forest", 3 on "desert". The land in front and to the sides stays flat, so relief out there can still poke through. For a river filling the whole background use the "riverside" environment.',
  tags: ['nature', 'water', 'earth'],
  floats: false,
  params: {
    color: { type: 'color', default: '#3aa0e6', doc: 'colour of the river water' },
    bank: { type: 'color', default: '#5e9a45', doc: 'colour of the grassy banks' },
  },
  animatable: {},
};

const N = 78, W = 0.085, LEVEL = 0.035, SEGS = 130;   // land 2N² + 8N and water 16 x SEGS triangles: about 14,900, under the 15,000 budget
// The river winds inside the size box; at z -0.301 and 0.696 its bends turn (the slope there is 0), and past them it runs on
// dead straight at that x, so there is no kink where the winding part meets the straight reaches.
const ZB = -0.301, ZF = 0.696, cx = z => { z = Math.min(ZF, Math.max(ZB, z)); return 0.17 * Math.sin(z * 6 + 0.5) + 0.06 * Math.sin(z * 13 + 2); };
// The land lies a hair above the ground it stands on (FL, like river_mouth's far land), keeping 3 % of its bank relief, so the
// river still lies in a shallow channel. Behind the box (from z -0.7 to -3.6) one long, gentle rise lifts land and river by
// RISE, so the river runs downhill toward +z and the far land stays above an environment's ground relief (which starts a few
// units out from the stage) instead of being cut by it.
const FL = -0.12 + 0.004, RISE = 0.3, flat = y => FL + (y - FL) * 0.03, rise = z => RISE * smoothstep(0.7, 3.6, -z);
// Land columns follow the river: each column is a fixed distance from the centre line (in W), with columns exactly on the
// bank's colour and slope changes, so the sandy banks stay sharp even right in front of the camera. Past 3 W the columns
// space out to 0.8 (the size box), then grow to 6.
const COLS = [0, 0.35, 0.7, 0.95, 1.05, 1.15, 1.3, 1.45, 1.6, 1.85, 2.15, 2.2, 2.6, 3].map(d => d * W);
for (let i = 1; i <= 19; i++) COLS.push(3 * W + (0.8 - 3 * W) * i / 19);
COLS.push(1.05, 1.35, 1.8, 2.5, 3.4, 4.6, 6);   // 40 values: the centre and N / 2 columns a side
const fromRiver = u => Math.sign(u) * COLS[Math.round(Math.abs(u) * N)];   // grid u (-0.5..0.5, on a column) to its distance from the river

export function build(params, ctx) {
  const slab = gridSlab(N, -0.12);
  // Run the land on past the size box (like river_mouth); most rows stay in -0.65 < z < 0.75 (the bends) for detail, about 12
  // more lie along the rise behind (-3.8 < z < -0.65) so it is a smooth slope, then they grow toward the far edges. The
  // straight river runs on with it.
  const fz = pw([[-0.5, -40], [-0.47, -9], [-0.43, -3.8], [-0.28, -0.65], [0.34, 0.75], [0.44, 2.5], [0.5, 8]]);
  const a = slab.geo.attributes.position.array;   // every point of the gridSlab (top grid and wall), from the unit square
  for (let i = 0; i < a.length; i += 3) { const z = fz(a[i + 2]); a[i] = cx(z) + fromRiver(a[i]); a[i + 2] = z; }
  const haze = new THREE.Color(0x1e3328), fog = (x, z) => Math.max(smoothstep(2, 6, Math.abs(x)), smoothstep(4, 22, -z));   // far edges melt into this colour
  const fine = (x, z) => 1 - smoothstep(0.2, 0.5, Math.hypot(x, z * 0.85));   // the grass speckle fades out gradually (round, so no square patch) before the grid gets coarse, where they would smear into streaks
  slab.update((x, z) => flat(0.07 * smoothstep(0.7 * W, 1.6 * W, Math.abs(x - cx(z)))) + rise(z));   // no bumps: on land this flat they only freckle the shading
  const bed = new THREE.Color(0x6b5a45), sand = new THREE.Color(0xd2bf8e), grass = new THREE.Color(ctx.color(params.bank));
  slab.paint((x, z) => {
    const d = Math.abs(x - cx(z)) / W, k = 0.5 + (hash(Math.round(x * 64) * 7 + Math.round(z * 64) * 131) - 0.5) * fine(x, z);   // grass speckle fades out past the size box, where the grid is coarse and it would smear into streaks
    // Sharp bank edges: each change sits between two neighbouring columns (0.95-1.05 and 2.15-2.2 W), the water edge at 1.15 W.
    const c = bed.clone().lerp(sand, smoothstep(0.95, 1.05, d)).lerp(grass.clone().multiplyScalar(0.85 + 0.3 * k), smoothstep(2.15, 2.2, d));
    return c.lerp(haze, fog(x, z));
  }, haze);
  const landMat = ctx.mat.solid(0xffffff, { rough: 0.9, rim: 0.12, main: false }); landMat.vertexColors = true; landMat.side = THREE.DoubleSide;
  const land = new THREE.Mesh(slab.geo, landMat);

  // The water: a ribbon along the channel (9 points across); its streaks and foam flecks slide along the flow.
  // Most segments run along the winding part (-1 < z < 0.8, so the streaks fade out on fine segments), about 31 down the rise
  // behind it; the few past them lie along the straight reach. The water follows the land everywhere, just above its bed.
  const fr = pw([[-0.5, -40], [-0.47, -9], [-0.43, -3.8], [-0.19, -1], [0.41, 0.8], [0.45, 1.8], [0.5, 8]]);
  const across = 8, pos = new Float32Array((SEGS + 1) * (across + 1) * 3), col = new Float32Array(pos.length), idx = [];
  for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= across; u++) {
    const z = fr(s / SEGS - 0.5), k = (s * (across + 1) + u) * 3;
    pos[k] = cx(z) + (u / across * 2 - 1) * W * 1.25; pos[k + 1] = LEVEL; pos[k + 2] = z;
  }
  for (let s = 0; s < SEGS; s++) for (let u = 0; u < across; u++) {
    const a = s * (across + 1) + u, b = a + across + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const wMat = ctx.mat.solid(0xffffff, { rough: 0.1, rim: 0.45, main: false }); wMat.vertexColors = true; wMat.side = THREE.DoubleSide;
  let cur = ctx.color(params.color);
  const water = new THREE.Mesh(g, wMat);
  // The water colour is in the vertex colours (the material is white; setColor below repaints): darker and paler streaks,
  // plus white foam flecks. Everything moves toward +z at the same speed, so the water visibly flows.
  const wc = new THREE.Color(), foam = new THREE.Color(0xf4fbff), c = new THREE.Color();
  let lastT = 0;
  function flow(t) {
    lastT = t;
    for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= across; u++) {
      const z = fr(s / SEGS - 0.5), e = Math.abs(u / across * 2 - 1), w = z - 0.16 * t, k = (s * (across + 1) + u) * 3;
      const near = 1 - (z > 0 ? smoothstep(0.65, 0.8, z) : smoothstep(0.45, 0.95, -z));   // streaks and flecks fade on the long segments past the winding part (they would only flicker)
      const v = 0.5 + (smoothstep(0.35, 0.75, fbm(11, w * 9, u * 0.9, 0, 2)) - 0.5) * near, fleck = smoothstep(0.64, 0.76, fbm(23, w * 22, u * 1.6, 0, 2)) * near;
      c.copy(wc).multiplyScalar((0.62 + 0.38 * v) * (1 - 0.2 * e)).lerp(foam, 0.85 * fleck * (1 - fog(pos[k], z))).lerp(haze, fog(pos[k], z)).toArray(col, k);
      pos[k + 1] = flat(LEVEL) + 0.004 + rise(z);   // + 0.004: clear of the bed below, also where the land rows cut the rise's curve
    }
    g.attributes.color.needsUpdate = true; g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  }
  wc.set(cur); flow(0);
  let glow = 0;   // the water glows in its own colour (the material itself is white, so the emissive colour is set here)
  const lit = () => { wMat.emissive.setHex(cur); wMat.emissiveIntensity = glow * 0.7; };
  const group = new THREE.Group(); group.add(land, water);
  return {
    object: group,
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, -0.12, -0.5), new THREE.Vector3(0.5, 0.1, 0.5)),   // the square that is sized and framed; the land runs on past it
    update(t) { flow(t); },
    setColor(hex) { if (hex !== cur) { cur = hex; wc.set(hex); flow(lastT); if (glow) lit(); } },
    setGlow(v) { if (v !== glow) { glow = v; lit(); } },
    dispose() { slab.geo.dispose(); g.dispose(); landMat.dispose(); wMat.dispose(); },
  };
}

// Piecewise-straight map through [u, value] points (u from -0.5 to 0.5).
function pw(pts) {
  return u => { for (let i = 1; i < pts.length; i++) if (u <= pts[i][0] || i === pts.length - 1) { const [a, x0] = pts[i - 1], [b, x1] = pts[i]; return x0 + (x1 - x0) * (u - a) / (b - a); } };
}
