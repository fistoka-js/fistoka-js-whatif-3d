// What a mosquito does under your skin. Two connected worlds: OUTSIDE 1 unit = 1 mm (mosquito on a forearm), INSIDE 1 unit = 10 µm (0.01 mm).
// The fascicle path is one function of t used by both worlds (inside units × 0.01 = mm), so the cut-away and the close-ups always agree.
// Anatomy and sizes (comments only, no numbers on screen):
// - Choo, Buss, Tan & Leal 2015, Front. Physiol. 6:306 (PMC4625056): a gutter-like labium encloses a fascicle of six stylets: labrum (food canal),
//   hypopharynx (salivary canal), two teeth-bearing maxillae, two mandibles. The labium bends and the labella stay on the skin while the fascicle goes in.
// - biostor 194862 (search result only): Aedes aegypti proboscis about 2 mm long, food canal about 0.03 mm wide -> labrum 0.03 mm, labium about 0.09 mm.
// - Smithsonian WRBU, Aedes aegypti page and UF/IFAS adult table (search results): dark scutum with white lyre-shaped markings; females: short palps
//   with white tips, antennae with sparse short hairs (male antennae are bushy); white bands on the legs.
// - National Geographic, Ed Yong 2013: tip bends almost at right angles and probes between cells; saliva while probing; several attempts; vessels collapse.
// - Rockefeller University 2020: taste neurons in two rows on both sides of the stylet; fire only when sugar, salt and other blood parts are all present.
// - Pitt Immunology 2026: saliva proteins, mast cells release histamine, which stimulates nerve endings.
// Six legs on the thorax (fore, mid, hind), knee = femur-tibia joint bending up and out; two wings folded flat over the abdomen; two halteres behind them.
// Aedes females often hold the hind legs raised while feeding (common field photographs); here they are raised.
import { THREE, run, look, V, ss, mix, clamp, curve, rng, envMap, label, proj, at, end, atPhrase, END, grows, TAU, PI, cam, renderer, mk, tex, glowSprite } from '/starter/stage.js';

// ---------- word times ----------
const T = {
  six: at('six'), bite: at('bite'), what: at('what'), is: atPhrase('is really'), bundle: at('bundle'), hard: at('hard'), start: atPhrase('start to collapse'), they: at('they'), team: at('team'),
  her: at('her'), outer: at('outer'), bends: at('bends'), skin1: end('skin'),
  the6: atPhrase('the six'), slide: at('slide'), it: end('it'), two: at('two'), teeth: at('teeth'), cut: at('cut'), skin2: end('skin', 2),
  now: at('now'), inside: at('inside'), hunting: at('hunting'), huntEnd: end('hunting'),
  tip: atPhrase('her tip'), bend: at('bend'), angle: at('angle'), angleEnd: end('angle'), probing: at('probing'), cellsEnd: end('cells'),
  through: atPhrase('through another'), spits: at('spits'), stop: at('stop'), clotting: end('clotting'),
  finding: at('finding'), couple: at('couple'), minutes: end('minutes'),
  sheFinds: atPhrase('she finds'), finds: at('finds'), tastes: at('tastes'),
  some: at('some'), nerves: at('nerves'), drinking: at('drinking'), sugar: at('sugar'), salt: at('salt'), parts: at('parts'), together: at('together'),
  sheDrinks: atPhrase('she drinks for'), drinks: at('drinks', 2), toFeed: atPhrase('to feed'), eggs: at('eggs'),
  sheSucks: atPhrase('she sucks'), collapse: at('collapse'), collapseEnd: end('collapse'),
  then: at('then'), pulls: at('pulls'), outEnd: end('out'),
  soWhy: atPhrase('so why'), itch: at('itch'), finished: end('finished'),
  herSpit: atPhrase('her spit'), spit: at('spit'),
  yourImmune: atPhrase('your immune'), proteins: at('proteins'), alarm: at('alarm'),
  cellsRelease: atPhrase('cells release'), release: at('release'), histamine: at('histamine'), sets: at('sets'), nerves2: at('nerves', 2),
  theItch: atPhrase('the itch is'), wound: at('wound'), itIs: atPhrase('it is your'), body: at('body'), behind: end('behind'),
  immune: at('immune'), fighting: at('fighting'), bloodParts: at('blood', 3) };
const DUR = +(END + 2.5).toFixed(2);
const LAND = DUR - 3.1;                       // the next landing starts here (u = t - DUR runs -2.45 .. 0)

const SHOTS = [['perch', 0], ['bundle', T.what], ['team', T.they], ['bend', T.her], ['cutaway', T.the6], ['teeth', T.two], ['inside', T.now], ['angle', T.tip],
  ['spit', T.through], ['search', T.finding], ['vessel', T.sheFinds], ['sensors', T.some], ['taste', T.sugar], ['drink', T.drinks], ['belly', T.toFeed],
  ['collapse', T.sheSucks], ['out', T.then], ['itch', T.soWhy], ['pockets', T.herSpit], ['alarm', T.yourImmune], ['histamine', T.cellsRelease],
  ['nerves', T.sets], ['wound', T.theItch], ['loop', T.itIs]];
const INSIDE = new Set(['teeth', 'inside', 'angle', 'spit', 'search', 'vessel', 'sensors', 'taste', 'drink', 'collapse', 'pockets', 'alarm', 'histamine', 'nerves']);
const CUT = new Set(['cutaway', 'out', 'wound']);
const shotAt = t => { let i = 0; for (let j = 0; j < SHOTS.length; j++) if (t >= SHOTS[j][1]) i = j; const a = SHOTS[i][1], b = SHOTS[i + 1]?.[1] ?? DUR; return { id: SHOTS[i][0], k: clamp((t - a) / (b - a)), a, b }; };

// ---------- key quantities ----------
const PROB = 2.0;            // proboscis (labium and fascicle) length, mm
const STY = [                // inside units; offsets in the bundle frame (n = towards the labrum side, b = sideways)
  { k: 'labrum', n: .9, b: 0, rn: 1.5, rb: 1.5, tip: 0, tl: 1.9, col: '#e0882c' },
  { k: 'hypo', n: -1.05, b: 0, rn: .45, rb: .55, tip: -1.0, tl: .9, col: '#3fcf8c' },
  { k: 'maxL', n: -.8, b: 1.3, rn: .26, rb: .62, tip: -.35, tl: 1.6, col: '#f1e9d6', saw: 1 },
  { k: 'maxR', n: -.8, b: -1.3, rn: .26, rb: .62, tip: -.35, tl: 1.6, col: '#f1e9d6', saw: -1 },
  { k: 'mandL', n: .55, b: 1.8, rn: .3, rb: .3, tip: -1.9, tl: 2.2, col: '#7f9fd6', lancet: 1 },
  { k: 'mandR', n: .55, b: -1.8, rn: .3, rb: .3, tip: -1.9, tl: 2.2, col: '#7f9fd6', lancet: 1 }];
const FAN = [1.5, -1.9, 5.3, -5.6, 8.7, -9.0];       // sideways place of each stylet's tip when the bundle is fanned out (same order as STY)
const VES = { r: 3, y: 0, x0: -70, x1: 26 };       // the vessel she finds (inside units), axis along x at z 0; y set below from the path
const Z = V(0, 0, 1), UP = V(0, 1, 0), X = V(1, 0, 0);
const D = V(-.57, -.82, 0).normalize(), U = D.clone().negate(), DORS = V(-.82, .57, 0).normalize();

// ---------- the probing path (inside units): straight along D, then the tip bends by th degrees towards b over 6 units ----------
const A = [{ Ls: 26, b: V(0, 0, -1) }, { Ls: 22, b: V(0, 0, 1) }, { Ls: 1e4, b: V(0, 0, 1) }];
function place(a, th, s, o = V(0, 0, 0)) { const { Ls, b } = A[a];
  if (s <= Ls || th < .01) return o.copy(D).multiplyScalar(s);
  const q = th * PI / 180, Lb = 6, u = Math.min(s - Ls, Lb), f = Lb / q, ph = q * u / Lb;
  o.copy(D).multiplyScalar(Ls + f * Math.sin(ph)).addScaledVector(b, f * (1 - Math.cos(ph)));
  if (s > Ls + Lb) o.addScaledVector(D, (s - Ls - Lb) * Math.cos(q)).addScaledVector(b, (s - Ls - Lb) * Math.sin(q));
  return o; }
const LDRINK = 48;           // depth while she tastes and drinks: the drinking needle's tip lies on the vessel axis
const R1 = T.finding, R1e = T.finding + .7, X2e = R1e + .85, R2e = X2e + .6, X3e = T.finds + .3;
function probe(t) {
  if (t < R1e) {
    // the cut-away shows the whole slide, deeper than the teeth close-up that follows it, which goes back to the moment of cutting
    const L = t >= T.slide && t < T.two ? curve([[T.slide, 3], [T.slide + .4, 14], [T.it, 20]], t) : curve([[T.bends, 0], [T.skin1, 2.5], [T.slide, 3], [T.it, 9.5], [T.cut, 10], [T.inside + .2, 13.5], [T.huntEnd, 24], [T.bend, 26], [T.angleEnd, 40], [T.cellsEnd, 44], [R1, 45.5], [R1e, 21]], t);
    const th = 80 * ss(T.bend, T.angleEnd, t) + 7 * Math.sin((t - T.probing) * 6) * ss(T.probing, T.probing + .3, t) * (1 - ss(R1 - .3, R1, t));
    return { a: 0, L, th }; }
  if (t < R2e) return { a: 1, L: curve([[R1e, 21], [X2e, 37], [R2e, 19]], t), th: 60 };
  // on "some nerves" the tip goes on to the middle of the vessel; at the end 16 stay outside the lip, so the freed tips are seen
  return { a: 2, L: t < T.soWhy ? curve([[R2e, 19], [X3e, 46], [T.some, 46], [T.sugar, LDRINK], [T.pulls, LDRINK], [T.outEnd - .15, 16]], t) : 0, th: 0 }; }
const pullUp = t => t < T.soWhy ? .45 * ss(T.pulls + .45, T.outEnd, t) : 0;   // she lifts the lip and the needle tips clear of the skin, mm
const tipAt = t => { const p = probe(t); return place(p.a, p.th, p.L); };
{ const tp = place(2, 0, 46); VES.y = tp.y + D.y * 1.4; }        // the final tip ends 1.15 units from the vessel axis, inside its lumen
const LTIP = place(2, 0, LDRINK).addScaledVector(DORS, .9);      // the mouth of the drinking needle at full depth
const recipAt = t => .7 * Math.sin(TAU * 5 * t) * (ss(T.two, T.teeth, t) * (1 - ss(T.inside, T.huntEnd, t)) + .5 * ss(T.slide, T.slide + .3, t) * (1 - ss(T.two, T.teeth, t)))
  + 1.1 * Math.sin(TAU * 3 * t) * ss(T.team - .3, T.team, t) * (1 - ss(T.her - .2, T.her + .2, t));
// the fan: opens on "six needles", shuts on "what looks like one", opens again on "really a bundle", shuts in the pull-back. k = stylet, one after the other so they can be counted
// in the two cut-away shots the needles stand slightly apart, so all six are seen; little enough that none goes behind the cut face
const CUTFAN = [0, .3, .5, .35, .4, .5];
const fanAt = (t, k) => (t >= T.the6 && t < T.two) || (t >= T.then && t < T.soWhy) ? CUTFAN[k] : ss(T.six + .12 + k * .05, T.six + .4 + k * .05, t) * (1 - ss(T.what, T.what + .4, t)) + ss(T.is + .15 + k * .1, T.is + .5 + k * .1, t) * (1 - ss(T.her - .1, T.her + .35, t));
// the sheath is a gutter: it opens along the front just before the needles spread, and shuts behind them
const gutterAt = t => ss(T.six, T.six + .3, t) * (1 - ss(T.what + .2, T.what + .5, t)) + ss(T.is, T.is + .35, t) * (1 - ss(T.her + .15, T.her + .5, t));
// bite site on the skin, bump and redness afterwards (mm)
const DIMR = .13;                              // dimple radius under the labella, mm (just wider than the two lobes)
const dimpAt = t => (CUT.has(shotAt(t).id) ? .02 : .06) * ss(T.six - .1, T.six + .35, t) * (1 - ss(T.pulls, T.outEnd, t)) * (t < T.soWhy ? 1 : 0);
// after the last word the camera follows the next mosquito, the mark leaves the frame, and only then it clears (loop); selfCheck proves it is out of frame
const FADE = [T.behind + 1.05, T.behind + 1.5], loopFade = t => 1 - ss(FADE[0], FADE[1], t);
const bumpAt = t => .95 * (.7 * ss(T.soWhy, T.itch + .7, t) + .3 * ss(T.body, T.behind, t)) * loopFade(t);   // may only grow until the loop fade
const redAt = t => (.7 * ss(T.soWhy, T.itch + .4, t) + .3 * ss(T.body, T.behind, t)) * loopFade(t);
const BR = 1.15;
const bumpH = (x, z, t) => bumpAt(t) * Math.exp(-(x * x + z * z) / (BR * BR)) - dimpAt(t) * Math.exp(-(x * x + z * z) / (DIMR * DIMR));
const CYL = 35;                                                 // forearm radius, mm (rounded skin, horizon behind the mosquito)
const cylY = z => { const a = Math.min(Math.abs(z), CYL * .985); return Math.sqrt(CYL * CYL - a * a) - CYL - Math.max(0, Math.abs(z) - CYL * .985) * 3; };
const skinY = (x, z, t) => cylY(z) + bumpH(x, z, t);
const bellyAt = t => t < T.soWhy ? 1 + .55 * ss(T.drinks, T.eggs + .5, t) : 1;   // abdomen fills with blood; may only grow while she feeds
// saliva: emitted from the hypopharynx tip while probing (National Geographic), lingers afterwards
const SAL = []; { const r = rng(91); for (let i = 0; i < 420; i++) { const burst = i < 70; const tau = burst ? T.spits + r() * .5 : T.spits + .5 + r() * (T.finds + .25 - T.spits - .5);
    const dir = V(r() - .5, r() - .5, r() - .5).normalize(); SAL.push({ tau, dir, rad: (burst ? 1.4 : .7) + r() * 2.2, drift: V(r() - .5, r() - .5, r() - .5).multiplyScalar(.25), m: -1 }); } }
const hypoTip = (t, o = V(0, 0, 0), back = 1) => { const p = probe(t), s = p.L - back, P = place(p.a, p.th, s), Q = place(p.a, p.th, s + .3).sub(P).normalize();
  const N = DORS.clone().addScaledVector(Q, -DORS.dot(Q)).normalize(); return o.copy(P).addScaledVector(N, -1.05); };
SAL.forEach(s => { s.o = hypoTip(s.tau); });
const salAt = (s, t) => { const age = t - s.tau; if (age < 0) return null; return s.o.clone().addScaledVector(s.dir, s.rad * Math.sqrt(ss(0, 2.2, age))).addScaledVector(s.drift, Math.min(age, 6)); };
const salCount = t => SAL.reduce((a, s) => a + (t >= s.tau ? 1 : 0), 0);   // may only grow

// ---------- generic tube that is reshaped every frame ----------
function frames(P) { const n = P.length, Tn = [], N = [], B = []; let nv = null;
  for (let i = 0; i < n; i++) { const t = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]); if (t.lengthSq() < 1e-14) t.copy(Tn[i - 1] || D); t.normalize(); Tn.push(t);
    if (!nv) nv = Math.abs(t.dot(DORS)) < .95 ? DORS.clone() : Z.clone(); nv.addScaledVector(t, -nv.dot(t)); if (nv.lengthSq() < 1e-10) nv.copy(Math.abs(t.dot(Z)) < .9 ? Z : X).addScaledVector(t, -t.dot(Math.abs(t.dot(Z)) < .9 ? Z : X)); nv.normalize(); N.push(nv.clone()); B.push(t.clone().cross(nv)); }
  return { Tn, N, B }; }
function dynTube(seg, rad, mat, colorFn) {
  const n = (seg + 1) * (rad + 1), g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), UV = new Float32Array(n * 2), idx = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { UV[(i * (rad + 1) + j) * 2] = i / seg; UV[(i * (rad + 1) + j) * 2 + 1] = j / rad; }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  if (colorFn) { const C = new Float32Array(n * 3), c = new THREE.Color(); for (let i = 0; i <= seg; i++) { colorFn(i / seg, c); for (let j = 0; j <= rad; j++) C.set([c.r, c.g, c.b], (i * (rad + 1) + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.seg = seg;
  m.ring = (i, c, N, B, rn, rb) => { for (let j = 0; j <= rad; j++) { const a = j / rad * TAU, ca = Math.cos(a), sa = Math.sin(a), k = (i * (rad + 1) + j) * 3;
      P[k] = c.x + N.x * ca * rn + B.x * sa * rb; P[k + 1] = c.y + N.y * ca * rn + B.y * sa * rb; P[k + 2] = c.z + N.z * ca * rn + B.z * sa * rb;
      let nx = N.x * ca / rn + B.x * sa / rb, ny = N.y * ca / rn + B.y * sa / rb, nz = N.z * ca / rn + B.z * sa / rb; const l = Math.hypot(nx, ny, nz) || 1; Nn[k] = nx / l; Nn[k + 1] = ny / l; Nn[k + 2] = nz / l; } };
  m.done = () => { g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; };
  // a tube with a real wall, slit along +N: open 0 = shut tube, 1 = wide gutter
  m.gutter = (i, c, N, B, r, open) => { const h = rad / 2 | 0, g0 = 1.25 * open; for (let j = 0; j <= rad; j++) { const outer = j <= h || j === rad, f = j === rad ? 0 : outer ? j / h : 1 - (j - h - 1) / (rad - h - 2), a = g0 + (TAU - 2 * g0) * f, ca = Math.cos(a), sa = Math.sin(a), R = outer ? r : r * .74, k = (i * (rad + 1) + j) * 3, sg = outer ? 1 : -1;
      P[k] = c.x + (N.x * ca + B.x * sa) * R; P[k + 1] = c.y + (N.y * ca + B.y * sa) * R; P[k + 2] = c.z + (N.z * ca + B.z * sa) * R; Nn[k] = sg * (N.x * ca + B.x * sa); Nn[k + 1] = sg * (N.y * ca + B.y * sa); Nn[k + 2] = sg * (N.z * ca + B.z * sa); } };
  m.along = (pts, rFn) => { const F = frames(pts); for (let i = 0; i <= seg; i++) { const r = rFn(i / seg); m.ring(i, pts[i], F.N[i], F.B[i], r, r); } m.done(); };
  return m; }
function makeAxis(placeFn, sA, sB, n) { const P = []; for (let i = 0; i <= n; i++) P.push(placeFn(sA + (sB - sA) * i / n)); const F = frames(P);
  return { sA, sB, P, at(s, o) { const f = clamp((s - sA) / (sB - sA)) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
      o.p.lerpVectors(P[i], P[i + 1], k); o.N.lerpVectors(F.N[i], F.N[i + 1], k).normalize(); o.B.lerpVectors(F.B[i], F.B[i + 1], k).normalize(); o.T.lerpVectors(F.Tn[i], F.Tn[i + 1], k).normalize(); return o; } }; }
const fr = () => ({ p: V(0, 0, 0), N: V(0, 0, 0), B: V(0, 0, 0), T: V(0, 0, 0) });
function makeBundle(parent, seg, scale) {
  const tubes = STY.map(st => { const m = dynTube(seg, 12, new THREE.MeshPhysicalMaterial({ color: st.col, roughness: .3, clearcoat: .7, clearcoatRoughness: .2, sheen: .4, sheenColor: '#ffffff', transparent: st.k === 'labrum' }));
    m.castShadow = true; parent.add(m); return m; });
  // teeth on the outer edge of each maxilla near its tip, pointing back
  const NT = 11, teeth = new THREE.InstancedMesh(new THREE.ConeGeometry(.24, .95, 8), new THREE.MeshPhysicalMaterial({ color: '#fff6df', roughness: .25, clearcoat: .8 }), 2 * NT); teeth.frustumCulled = false; parent.add(teeth);
  const o = fr(), c = V(0, 0, 0), dir = V(0, 0, 0), q = new THREE.Quaternion(), M = new THREE.Matrix4(), tip = V(0, 0, 0);
  const taper = (st, s, sE) => Math.max(.05, Math.pow(clamp((sE - s) / st.tl), st.k === 'labrum' ? .55 : .8));
  const centre = (st, k, s, L, f) => { ax0.at(s, o); const w = f * clamp((s - L + 70) / 60); return c.copy(o.p).addScaledVector(o.N, mix(st.n, .3, w) * scale).addScaledVector(o.B, mix(st.b, FAN[k], w) * scale); };
  let ax0 = null;
  // fan(k): 0 = packed bundle, 1 = spread sideways with the tips drawn back a little from the skin
  return { tubes, teeth, tip, update(ax, L, fan, recip) { ax0 = ax; let n = 0;
    for (let k = 0; k < 6; k++) { const st = STY[k], m = tubes[k], f = fan(k), sE = L + st.tip * (1 + f) - 14 * f + (st.saw ? st.saw * recip * (1 + f) : 0);
      for (let i = 0; i <= m.seg; i++) { const s = sE - (sE - ax.sA) * Math.pow(1 - i / m.seg, 2), tp = taper(st, s, sE), lan = st.lancet ? 1 + .9 * Math.exp(-(((sE - s) - 2.4) ** 2) / 1.6) : 1;   // rings crowd towards the tip, so its shape shows
        centre(st, k, s, L, f); m.ring(i, c, o.N, o.B, st.rn * scale * tp, st.rb * scale * tp * lan); }
      m.done();
      if (st.saw) for (let i = 0; i < NT; i++) { const s = sE - .55 - i * .55, tp = taper(st, s, sE), sg = Math.sign(st.b); centre(st, k, s, L, f).addScaledVector(o.B, sg * st.rb * tp * scale);
        dir.copy(o.B).multiplyScalar(sg).addScaledVector(o.T, -.7).normalize(); if (st.saw < 0 && i === 4) tip.copy(c).addScaledVector(dir, .2 * scale);
        teeth.setMatrixAt(n++, M.compose(c, q.setFromUnitVectors(UP, dir), dir.set(1, 1, 1).multiplyScalar(scale * (.35 + .65 * tp)))); } }
    teeth.instanceMatrix.needsUpdate = true; } }; }
// material helper: inside tissue is cut away near the camera, so the view is never blocked (uClear = radius)
const CLR = { value: 0 };
function clearable(mat, key) { mat.onBeforeCompile = sh => { sh.uniforms.uClear = CLR; sh.fragmentShader = 'uniform float uClear;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (length(vViewPosition) < uClear) discard;'); };
  mat.customProgramCacheKey = () => 'clear-' + key; return mat; }

// =====================================================================================================
// OUTSIDE (1 = 1 mm)
// =====================================================================================================
const OUT = new THREE.Scene(); OUT.environment = envMap; OUT.fog = new THREE.Fog('#4d6b58', 16, 60); OUT.environmentIntensity = .55;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const key = new THREE.DirectionalLight('#fff1de', 2.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 60 }); key.shadow.bias = -.0004; key.shadow.normalBias = .01; key.shadow.radius = 4;
OUT.add(key, key.target); key.target.position.set(1.8, 0, 0); key.position.set(1.8 - 9, 22, 12);
const rim = new THREE.DirectionalLight('#cfe6ff', 2.0); rim.position.set(6, 9, -14); OUT.add(rim);
OUT.add(new THREE.HemisphereLight('#e6f2ff', '#b07a5c', 1.0));
// background: a green garden at dusk, out of focus, so the dark body, pale leg bands and clear wings all stand out
{ const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; vec3 bk(vec3 c,float r,vec3 col){ float a=acos(clamp(dot(normalize(d),normalize(c)),-1.,1.)); return col*(1.-smoothstep(r*.72,r,a)); }
      void main(){ float y=d.y; vec3 c=mix(vec3(.34,.47,.38),vec3(.50,.66,.56),smoothstep(-.05,.55,y)); c=mix(c,vec3(.26,.30,.22),1.-smoothstep(-.4,.0,y));
        c+=.10*sin(d.x*9.+1.3*sin(d.y*11.))*sin(d.y*13.+d.z*7.)*vec3(.7,1.,.5);
        for(int i=0;i<90;i++){ float f=float(i); float a=f*2.39996, h=-.04+.36*fract(f*.6180); c+=bk(vec3(cos(a),h,sin(a)),.022+.04*fract(f*.377),mix(vec3(.10,.17,.06),vec3(.26,.20,.07),fract(f*.731))); }   // out-of-focus lights between the leaves
        c+=bk(vec3(-.6,.35,-1.),.09,vec3(.20,.16,.10))+bk(vec3(-.2,.5,-1.),.06,vec3(.16,.15,.12))+bk(vec3(.3,.28,-1.),.11,vec3(.14,.11,.08))+bk(vec3(.7,.55,-1.),.07,vec3(.18,.17,.15))
         +bk(vec3(-.9,.2,-.6),.08,vec3(.15,.12,.08))+bk(vec3(.1,.7,-1.),.05,vec3(.12,.13,.14))+bk(vec3(.9,.25,-.7),.1,vec3(.12,.10,.07))+bk(vec3(-.4,.15,1.),.1,vec3(.15,.12,.08))+bk(vec3(.5,.4,1.),.08,vec3(.14,.13,.1));
        gl_FragColor=vec4(pow(max(c,vec3(0.)),vec3(2.2)),1.); }` });
  OUT.add(new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), m)); }

// ---- skin: a polar mesh (fine at the bite, coarse far away) on a 35 mm forearm; micro-relief, colour, bump and redness in the shader ----
const SKU = { uBump: { value: 0 }, uBR: { value: BR }, uDimp: { value: 0 }, uRed: { value: 0 }, uPunct: { value: 0 }, uDark: { value: 0 } };
const SKIN_GLSL = `uniform float uBump,uBR,uDimp,uRed,uPunct,uDark;
float hSk(vec2 q){ float r2=dot(q,q); return uBump*exp(-r2/(uBR*uBR))-uDimp*exp(-r2/(.0169)); }
float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
vec2 vor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+.1+.8*h2(i+o)-f; float d=dot(r,r); if(d<a){b=a;a=d;} else if(d<b) b=d; } return vec2(sqrt(a),sqrt(b)-sqrt(a)); }
float relief(vec2 p, float px){ vec2 w=p+.06*vec2(n2(p*3.),n2(p*3.+7.));
  vec2 v=vor(vec2(w.x*2.3+w.y*.9,w.y*2.9-w.x*.5)); float h=-.006*(1.-smoothstep(0.,.07,v.y));
  float f1=1.-smoothstep(.01,.04,px); if(f1>0.) h-=.03*f1*(1.-smoothstep(.03,.2,vor(w*1.7+3.).x));   // pores
  float f2=1.-smoothstep(.002,.01,px); if(f2>0.){ vec2 b=vor(w*9.); h-=.0035*f2*(1.-smoothstep(0.,.14,b.y)); h+=.0012*f2*n2(w*60.); }
  float f3=1.-smoothstep(.0006,.003,px); if(f3>0.) h+=.0006*f3*n2(w*260.);
  return h; }`;
function skinMat() { const m = new THREE.MeshPhysicalMaterial({ color: '#b0654a', specularIntensity: .25, roughness: .62, sheen: .12, sheenColor: '#ff9a78', sheenRoughness: .6, clearcoat: .08, clearcoatRoughness: .5, envMapIntensity: .6 });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, SKU);
    sh.vertexShader = SKIN_GLSL + '\nvarying vec2 vQ;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { vec2 q=position.xz; float e=.004; float hx=(hSk(q+vec2(e,0.))-hSk(q-vec2(e,0.)))/(2.*e), hz=(hSk(q+vec2(0.,e))-hSk(q-vec2(0.,e)))/(2.*e); objectNormal=normalize(objectNormal+vec3(-hx,0.,-hz)); }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vQ=position.xz; transformed.y+=hSk(position.xz);');
    sh.fragmentShader = SKIN_GLSL + '\nvarying vec2 vQ;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float px=length(fwidth(vQ)); vec2 w=vQ+.06*vec2(n2(vQ*3.),n2(vQ*3.+7.)); vec2 v=vor(vec2(w.x*2.3+w.y*.9,w.y*2.9-w.x*.5));
        float cr=(1.-smoothstep(0.,.08,v.y))*(1.-smoothstep(.01,.05,px)*.7); float mot=n2(vQ*.7)*.6+n2(vQ*2.3)*.4;
        diffuseColor.rgb*=mix(1.,.86,cr)*mix(vec3(.86,.78,.76),vec3(1.1,1.06,1.),mot); float r2=dot(vQ,vQ);
        diffuseColor.rgb*=1.-.4*(1.-smoothstep(.02,.16,vor(w*1.7+3.).x))*(1.-smoothstep(.01,.05,px));   // pores lie in their own shade
        diffuseColor.rgb*=1.-uDark;   // the skin falls into shade while the needles are the subject
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.035,.035),.85*min(1.,uRed*(.7*exp(-r2/(uBR*uBR*1.6))+.5*exp(-r2/(uBR*uBR*.35)))));
        diffuseColor.rgb*=1.-.45*(uDimp/.06)*exp(-r2/.012);   // the pressed-in skin under the labella lies in its own shade
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.08,.07),uPunct*(1.-smoothstep(.012,.03,sqrt(r2)))); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float px=length(fwidth(vQ)); float e=max(.0012,px*.8); float h0=relief(vQ,px),hx=relief(vQ+vec2(e,0.),px),hz=relief(vQ+vec2(0.,e),px);
        vec3 g=vec3((hx-h0)/e,0.,(hz-h0)/e); normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*.45); }`); };
  m.customProgramCacheKey = () => 'skin'; return m; }
const CLIP = new THREE.Plane(V(0, 0, -1), 1000);     // constant CUTZ when cut open: everything nearer than z = CUTZ is removed
const skin = (() => { const RS = 220, SEG = 256, pos = [], idx = []; pos.push(0, cylY(0), 0);
  for (let i = 0; i < RS; i++) { const r = .006 * Math.pow(1.037, i); for (let j = 0; j < SEG; j++) { const a = j / SEG * TAU, x = r * Math.cos(a), z = r * Math.sin(a); pos.push(x, cylY(z), z); } }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + (j + 1) % SEG, 1 + j);
  for (let i = 0; i < RS - 1; i++) for (let j = 0; j < SEG; j++) { const a = 1 + i * SEG + j, b = 1 + i * SEG + (j + 1) % SEG, c = a + SEG, d = b + SEG; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, skinMat()); m.material.clippingPlanes = [CLIP]; m.receiveShadow = true; m.frustumCulled = false; OUT.add(m); return m; })();
// check winding: the skin normal must point up
if (skin.geometry.attributes.normal.getY(0) < 0) { const ix = skin.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const s = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = s; } skin.geometry.computeVertexNormals(); }
// forearm hairs: thin, lying towards +x; none where the mosquito stands
const FEET0 = [];   // filled below; used to keep hairs away from the feet
const hairs = (() => { const r = rng(17), G = [];
  for (let i = 0; i < 260; i++) { const rr = 1.2 + Math.sqrt(r()) * 26, a = r() * TAU, x = rr * Math.cos(a), z = rr * Math.sin(a) * .8; if (Math.abs(z) > 24) continue;
    if (x > -3.2 && x < 7 && Math.abs(z) < 4.8) continue;
    const len = 2.5 + r() * 4, dir = V(Math.cos(.35 * (r() - .5)), 0, Math.sin(.35 * (r() - .5)) + .25), pts = [];
    for (let k = 0; k <= 6; k++) { const s = k / 6, px = x + dir.x * len * s, pz = z + dir.z * len * s; r(); pts.push(V(px, cylY(pz) + .02 + Math.sin(Math.min(1, s * 1.6) * PI * .5) * .25 * (1 - .55 * s), pz)); }   // r(): unused draw, keeps every later hair where it is
    const cv = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cv, 14, .02 + r() * .014, 5), tp = tg.attributes.position, v = V(0, 0, 0);
    for (let k = 0; k <= 14; k++) { const c = cv.getPointAt(k / 14); for (let j = 0; j <= 5; j++) { v.fromBufferAttribute(tp, k * 6 + j).lerp(c, .9 * k / 14); tp.setXYZ(k * 6 + j, v.x, v.y, v.z); } }   // hairs run out to a fine point
    G.push(tg); }
  const g = mergeGeoms(G), m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#4a2e1e', roughness: .65, sheen: .5, sheenColor: '#a88060', transparent: true, opacity: .85 }));
  m.material.clippingPlanes = [CLIP]; m.castShadow = true; m.receiveShadow = true; OUT.add(m); return m; })();
function mergeGeoms(list) { let n = 0, ni = 0; for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint32Array(ni); let o = 0, oi = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + o; o += g.attributes.position.count; oi += ix.length; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }

// ---- cut face of the skin (vertical section just behind the bite, z = CUTZ): layers drawn into a canvas, top edge follows the skin ----
const CUTZ = -.055;
const cutTex = (() => { const Wc = 4096, Hc = 1229, c = mk(Wc * 2, Hc * 2), g = c.getContext('2d'); g.scale(2, 2);   // drawn at double size, sharp in the close cut-away
  const r = rng(5), PX = Wc / 10, dpx = Hc / 3;   // x -5..5 mm, depth 0..3 mm
  const X = x => (x + 5) * PX, Y = d => d * dpx;
  let gr = g.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, '#f1c6bb'); gr.addColorStop(.6, '#eab3ab'); gr.addColorStop(.68, '#efcf9a'); gr.addColorStop(1, '#f1d48c'); g.fillStyle = gr; g.fillRect(0, 0, Wc, Hc);
  // fat lobules below about 2 mm
  for (let i = 0; i < 700; i++) { const x = r() * Wc, y = Y(2.0 + r() * 1.0), rr = 18 + r() * 30; g.fillStyle = `rgba(${248 - r() * 10},${220 - r() * 20},${130 + r() * 30},.9)`; g.strokeStyle = 'rgba(200,150,90,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill(); g.stroke(); }
  // dermis collagen: wavy strokes
  for (let i = 0; i < 4200; i++) { const x = r() * Wc, y = Y(.12 + r() * 1.9), len = 50 + r() * 220, a = (r() - .5) * .5, w = 2 + r() * 6;
    g.strokeStyle = r() < .6 ? `rgba(255,236,232,${.25 + r() * .35})` : `rgba(196,112,118,${.12 + r() * .2})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    for (let k = 1; k <= 6; k++) { const s = k / 6; g.lineTo(x + Math.cos(a) * len * s, y + Math.sin(a) * len * s + Math.sin(s * 9 + i) * 5); } g.stroke(); }
  // nuclei of dermis cells
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${110 + r() * 30},${60 + r() * 20},${120 + r() * 30},.55)`; g.beginPath(); g.ellipse(r() * Wc, Y(.12 + r() * 1.85), 2 + r() * 3, 1.2 + r() * 1.5, r() * PI, 0, TAU); g.fill(); }
  // (small vessel cross-sections removed: on screen they read as loose drops of blood)
  // the vessel she finds: lengthwise in this plane, near the bite (inside y -> depth), dipping away at both ends
  { const pts = [[-2.6, .75], [-1.7, .46], [-1.0, -VES.y * .01], [.4, -VES.y * .01], [1.2, .5], [2.2, .8]], rr = VES.r * .01 * dpx;
    const path = () => { g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) { const xm = (pts[i][0] + pts[i + 1][0]) / 2, ym = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(X(pts[i][0]), Y(pts[i][1]), X(xm), Y(ym)); } g.lineTo(X(pts.at(-1)[0]), Y(pts.at(-1)[1])); };
    g.lineCap = 'round'; path(); g.strokeStyle = '#e88a8e'; g.lineWidth = rr * 2 + 6; g.stroke(); path(); g.strokeStyle = '#a3222e'; g.lineWidth = rr * 2 - 2; g.stroke();
    for (let i = 0; i < 160; i++) { const x = mix(-1.0, .4, r()), y = -VES.y * .01 + (r() - .5) * .04; g.fillStyle = r() < .5 ? '#c8323c' : '#8a1820'; g.beginPath(); g.ellipse(X(x), Y(y), 3.5, 2, r() * PI, 0, TAU); g.fill(); } }
  // epidermis with rete ridges, cells and darker basal layer; stratum corneum on top
  const jn = x => .085 + .022 * Math.sin(x * TAU / .13) + .008 * Math.sin(x * TAU / .047 + 1);
  g.fillStyle = '#e2b096'; g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 1024; i++) { const x = -5 + 10 * i / 1024; g.lineTo(X(x), Y(jn(x))); } g.lineTo(Wc, 0); g.fill();
  for (let i = 0; i < 26000; i++) { const x = -5 + r() * 10, d = .016 + r() * (jn(x) - .02), base = d > jn(x) - .012; g.fillStyle = base ? `rgba(150,92,70,.75)` : `rgba(${150 + r() * 20},${95 + r() * 15},${100 + r() * 15},.45)`;
    g.beginPath(); g.ellipse(X(x), Y(d), 2.2, base ? 2.6 : 1.6, 0, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(140,80,70,.5)'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 1024; i++) { const x = -5 + 10 * i / 1024; i ? g.lineTo(X(x), Y(jn(x))) : g.moveTo(X(x), Y(jn(x))); } g.stroke();
  g.fillStyle = '#efd8bc'; g.fillRect(0, 0, Wc, Y(.016)); g.strokeStyle = 'rgba(190,150,120,.6)'; g.lineWidth = 1.5; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(0, Y(.004 * k)); g.lineTo(Wc, Y(.004 * k)); g.stroke(); }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t; })();
const CUTU = { uInfl: { value: 0 } };
const cutFace = (() => { const xs = []; for (let k = 160; k >= 1; k--) xs.push(-.004 * (Math.pow(1.045, k) - 1)); xs.push(0); for (let k = 1; k <= 160; k++) xs.push(.004 * (Math.pow(1.045, k) - 1));
  const ds = []; for (let k = 0; k <= 70; k++) ds.push(3 * Math.pow(k / 70, 1.6));
  const pos = [], uv = [], idx = [], nx = xs.length; for (const d of ds) for (const x of xs) { pos.push(x, cylY(CUTZ) - d, CUTZ); uv.push((x + 5) / 10, 1 - d / 3); }
  for (let j = 0; j < ds.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d2 = c + 1; idx.push(a, c, b, b, c, d2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: cutTex, roughness: .42, metalness: 0, emissive: '#2a0c0a', side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, SKU, CUTU); sh.vertexShader = SKIN_GLSL + '\nvarying vec2 vC;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC=position.xy; transformed.y+=hSk(position.xz)*(1.+position.y/3.);');
    sh.fragmentShader = 'uniform float uInfl,uBR;\nvarying vec2 vC;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=uInfl*vec3(.55,.07,.06)*exp(-(vC.x*vC.x)/(uBR*uBR*.5))*exp(-(vC.y+.35)*(vC.y+.35)/.2025);'); };
  m.customProgramCacheKey = () => 'cutface'; const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.frustumCulled = false; OUT.add(me); return me; })();
// saliva drawn on the cut face (inside positions × 0.01, flattened onto the face)
const ptsMat = (col, size, add) => new THREE.ShaderMaterial({ uniforms: { map: { value: glowSprite }, col: { value: new THREE.Color(col) }, size: { value: size }, uNear: CLR }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: `attribute float aA; varying float vA; uniform float size,uNear; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vA=aA*smoothstep(uNear*.8,uNear+.001,-mv.z); gl_PointSize=size*960.*projectionMatrix[1][1]/-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(col,a*vA); }` });
function makePoints(n, col, size, add, parent) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n), 1));
  const p = new THREE.Points(g, ptsMat(col, size, add)); p.frustumCulled = false; parent.add(p);
  p.put = (i, v, a) => { g.attributes.position.setXYZ(i, v.x, v.y, v.z); g.attributes.aA.setX(i, a); }; p.done = () => { g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true; }; return p; }
const salOut = makePoints(SAL.length, '#43e08f', .045, false, OUT);

// ---- the mosquito (rest pose built in world coordinates, facing -x; labella at the origin) ----
const MQ = new THREE.Group(), MQi = new THREE.Group(), PIV = V(2.2, 2.0, 0); MQ.add(MQi); MQi.position.copy(PIV).negate(); OUT.add(MQ);
const HB = U.clone().multiplyScalar(PROB);                     // proboscis base under the head
const HC = HB.clone().add(V(.2, .22, 0));                      // head centre
const cuticle = (extra = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: '#ffffff', vertexColors: true, roughness: .7, clearcoat: 0, envMapIntensity: .25, sheen: .6, sheenColor: '#c7b8a8', sheenRoughness: .45 }, extra));
function colored(geo, fn) { const p = geo.attributes.position, C = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), c); C.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); return geo; }
const DARK = new THREE.Color('#1c1611'), WHITE = new THREE.Color('#eeece6'), BRONZE = new THREE.Color('#3a2a1e');
// flat scales lying on a body part, tips towards the tail (+x); at(r, o) fills in place, normal, size and colour of one scale
function scales(parent, n, seed, at1) { const r = rng(seed), o = { p: V(0, 0, 0), n: V(0, 1, 0), s: .05, c: new THREE.Color() }, M = new THREE.Matrix4(), q = new THREE.Quaternion(), d = V(0, 0, 0), w = V(0, 0, 0);
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5).translate(.7, 0, 0), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .42, sheen: .5, sheenColor: '#a86a3a', envMapIntensity: 1 }), n);
  for (let i = 0; i < n; i++) { at1(r, o); d.set(1, .15 * (r() - .5), .3 * (r() - .5)).addScaledVector(o.n, -o.n.x); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize().addScaledVector(o.n, .22).normalize(); w.crossVectors(d, o.n).normalize(); const up = w.clone().cross(d);
    q.setFromRotationMatrix(M.makeBasis(d, up, w)); m.setMatrixAt(i, M.compose(o.p, q, V(o.s * .6, o.s * .07, o.s * .32))); m.setColorAt(i, o.c); }
  m.frustumCulled = false; parent.add(m); return m; }
// thorax: humped, dark, white lyre on the scutum
{ const g = colored(new THREE.SphereGeometry(1, 220, 160), (x, y, z, c) => { const f = -x, az = Math.abs(z); const lyre = Math.abs(az - (.44 - .28 * f * f)) < .035 && y > .25 && f > -.75 && f < .65;
    const med = az > .045 && az < .075 && y > .5 && f > -.55 && f < .35;
    c.copy(lyre || med ? WHITE : DARK.clone().lerp(BRONZE, .4 * Math.max(0, y))); });
  const form = (x, y, z) => V(x * .8, y * .62 + .14 * Math.max(0, y) * Math.max(0, -x + .2), z * .52);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = form(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
  const m = new THREE.Mesh(g, cuticle()); m.position.set(2.2, 2.22, 0); m.rotation.z = .22; m.castShadow = true; MQi.add(m);
  // overlapping scales: bronze, with the white lyre on the back and white patches on the flank
  const PATCH = [[-.45, -.1], [-.1, -.42], [.3, -.2], [.05, .12], [-.62, .3], [.55, .15]];
  scales(m, 6500, 61, (r, o) => { const h = 2 * r() - 1, a = r() * TAU, q = Math.sqrt(Math.max(0, 1 - h * h)), x = q * Math.cos(a), y = h, z = q * Math.sin(a), f = -x, az = Math.abs(z);
    o.p.copy(form(x, y, z)); o.n.set(x / .8, y / .62, z / .52).normalize(); o.s = .055 + .025 * r();
    const white = (y > .25 && f > -.8 && f < .7 && (Math.abs(az - (.46 - .28 * f * f)) < .05 || az < .035)) || (az > .5 && PATCH.some(([px, py]) => Math.hypot(x - px, y - py) < .13));
    white ? o.c.set('#f3ead6') : o.c.setHSL(.05 + .03 * r(), .6, .035 + .06 * r()); });
  // bristles along the scutum edge
  const r = rng(3), G = []; for (let i = 0; i < 26; i++) { const f = -.7 + 1.4 * r(), s = r() < .5 ? -1 : 1, base = V(-f * .8, .62 * .75 + .05, s * .52 * (.75 + .2 * r())).applyAxisAngle(Z, .22).add(V(2.2, 2.22, 0));
    const dir = V(-.3 - r() * .3, .9, s * .4).normalize(); G.push(new THREE.CylinderGeometry(.002, .005, .12 + r() * .08, 4).translate(0, .07, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir)).translate(base.x, base.y, base.z)); }
  const bg = mergeGeoms(G); const bm = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#1a120c', roughness: .5 })); MQi.add(bm); }
// neck, head, compound eyes, white scales between the eyes
{ const neck = new THREE.Mesh(new THREE.CylinderGeometry(.14, .17, .4, 16).rotateZ(PI / 2 - .7), cuticle({ vertexColors: false, color: '#20170f' })); neck.position.copy(HC).lerp(V(1.65, 2.05, 0), .55); MQi.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.27, 40, 30), cuticle({ vertexColors: false, color: '#1e1610' })); head.position.copy(HC); head.castShadow = true; MQi.add(head);
  // each eye: a dark ball packed with about 1100 small lenses, copper to green like a fly's
  const NL = 1100, lens = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .18, clearcoat: 1, clearcoatRoughness: .1, iridescence: .8, iridescenceIOR: 1.5, envMapIntensity: 1.6 }), M = new THREE.Matrix4(), c = new THREE.Color();
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.3, 48, 32), new THREE.MeshStandardMaterial({ color: '#0c0705', roughness: .6 })); e.scale.set(.95, 1.08, .78); e.position.copy(HC).add(V(-.06, .02, s * .15)); e.castShadow = true; MQi.add(e);
    const L = new THREE.InstancedMesh(new THREE.SphereGeometry(.0165, 8, 6), lens, NL); for (let i = 0; i < NL; i++) { const y = 1 - 2 * (i + .5) / NL, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963; L.setMatrixAt(i, M.makeTranslation(.3 * q * Math.cos(a), .3 * y, .3 * q * Math.sin(a))); L.setColorAt(i, c.setHSL(.03 + .3 * clamp(.5 + .5 * y + .15 * Math.sin(a)), .8, .2)); }
    e.add(L); }
  // cream scales between the eyes and round the back of the head
  scales(head, 900, 77, (r, o) => { const x = .9 * r() - .6, z = (r() - .5) * .34, y = Math.sqrt(Math.max(0, 1 - x * x - z * z)); o.n.set(x, y, z).normalize(); o.p.copy(o.n).multiplyScalar(.3); o.s = .06; Math.abs(z) < .1 ? o.c.set('#f3ead6') : o.c.set('#5a3c22'); }); }
// antennae (female: sparse short hairs) and short palps with white tips
{ const r = rng(23), aM = cuticle({ vertexColors: false, color: '#2a2118' }), hairG = [];
  for (const s of [-1, 1]) { const base = HC.clone().add(V(-.32, .13, s * .08)), pts = [];
    const ped = new THREE.Mesh(new THREE.SphereGeometry(.075, 20, 14), cuticle({ vertexColors: false, color: '#8a5a34' })); ped.position.copy(base); MQi.add(ped); for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push(base.clone().add(V(-.85 * u * 1.55, .62 * u * 1.55 - .25 * u * u, s * (.5 * u * 1.55)))); }
    const cv = new THREE.CatmullRomCurve3(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 60, .019, 6), aM); m.castShadow = true; MQi.add(m);
    for (let k = 1; k <= 13; k++) { const u = k / 14, p = cv.getPointAt(u), tg = cv.getTangentAt(u); for (let j = 0; j < 5; j++) { const hl = .15 * (1 - .4 * u), a = j / 5 * TAU + r(), perp = V(0, 1, 0).cross(tg).normalize().applyAxisAngle(tg, a);
        const dir = perp.clone().addScaledVector(tg, .5).normalize(); hairG.push(new THREE.CylinderGeometry(.0015, .0055, hl, 3).translate(0, hl / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir)).translate(p.x, p.y, p.z)); } } }
  MQi.add(new THREE.Mesh(mergeGeoms(hairG), new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: .5 })));
  for (const s of [-1, 1]) { const g = colored(new THREE.CylinderGeometry(.045, .036, .4, 12, 8).translate(0, -.2, 0), (x, y, z, c) => c.copy(y < -.3 ? WHITE : DARK));
    const m = new THREE.Mesh(g, cuticle()); m.quaternion.setFromUnitVectors(V(0, -1, 0), D); m.position.copy(HB).add(V(-.03, .05, s * .06)); m.castShadow = true; MQi.add(m); } }
// abdomen: eight segments, dark with white patches at the base of each segment; the sides turn red as she fills with blood
const ABD = new THREE.Group(); ABD.position.set(2.8, 2.12, 0); ABD.rotation.z = .13; MQi.add(ABD);
const ABU = { uE: { value: 0 }, uEgg: { value: 0 } };
// uEgg: pale oval eggs seen through the stretched belly wall, laid out in staggered rows along the body
{ const m = cuticle(); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, ABU); sh.vertexShader = 'attribute float memb; varying float vM; varying vec3 vAb;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vM=memb; vAb=position;');
    sh.fragmentShader = 'uniform float uE,uEgg; varying float vM; varying vec3 vAb;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float eggG=0.; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.03,.04),uE*mix(vM,smoothstep(0.,.42,vM),uE*.9));   // the pale rings stretch away as she fills
      { vec2 e=vec2(vAb.x/.40,atan(vAb.y,abs(vAb.z)+1e-4)/.44); float row=floor(e.y); e.x+=.5*mod(row,2.); float id=fract(sin(floor(e.x)*12.9+row*78.2)*437.5); vec2 c=(fract(e)-.5)*vec2(2.25,2.4)+.16*vec2(id-.5,fract(id*7.)-.5);
        float d2=dot(c,c), in1=1.-smoothstep(.72,1.,d2), dome=sqrt(max(0.,1.-d2)); eggG=uEgg*in1*smoothstep(.35,.6,vAb.x)*(1.-smoothstep(2.0,2.3,vAb.x))*(1.-smoothstep(-.15,.05,vAb.y));
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*uEgg*vM),vec3(.95,.80,.62)*(.25+.75*dome)*(1.+.25*c.y),.92*eggG); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=uE*vM*vec3(.10,.0,.0)*(1.-eggG)+eggG*vec3(.10,.07,.05);'); };
  m.customProgramCacheKey = () => 'abdomen';
  // one tapering body of eight ringed segments: a cream band at the front of each, dark bronze behind, a pale stretchy belly
  const LA = 2.75, SL = LA / 8, rad = x => .36 * Math.pow(Math.max(0, Math.sin(PI * clamp(.13 + .85 * x / LA))), .55) * (.9 + .1 * Math.pow(Math.max(0, Math.sin(PI * ((x / SL) % 1))), .5));
  const g = new THREE.CylinderGeometry(1, 1, LA, 64, 240).rotateZ(PI / 2).translate(LA / 2, 0, 0), p = g.attributes.position, M = new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), R = rad(x); p.setXYZ(k, x, y * R, z * R); M[k] = (1 - ss(-.1, .45, y)) * (.45 + .55 * ss(.12, .3, (x / SL) % 1)); }
  g.setAttribute('memb', new THREE.BufferAttribute(M, 1)); g.computeVertexNormals();
  colored(g, (x, y, z, c) => { const f = (x / SL) % 1, up = y / Math.max(.01, rad(x)); c.set(f < .26 ? '#efe3c8' : up < -.1 ? '#a88560' : '#2c1c12'); });
  const s = new THREE.Mesh(g, m); s.castShadow = true; ABD.add(s);
  const sc = scales(ABD, 5200, 83, (r, o) => { const x = r() * LA * .97, a = r() * TAU, f = (x / SL) % 1, R = rad(x) * 1.005, up = Math.cos(a); o.p.set(x, up * R, Math.sin(a) * R); o.n.set(0, up, Math.sin(a)); const band = f < .26;
    o.s = !band && up < .05 ? 0 : .038 + .014 * r(); band ? o.c.set('#f3ead6') : o.c.setHSL(.05 + .03 * r(), .6, .035 + .06 * r()); });
  // as the belly stretches, the scales on its lower half draw back and the bare, blood-filled wall shows
  sc.material.onBeforeCompile = sh => { sh.uniforms.uE = ABU.uE; sh.vertexShader = 'uniform float uE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed*=1.-uE*(1.-smoothstep(-.02,.1,instanceMatrix[3].y));'); };
  sc.material.customProgramCacheKey = () => 'abdscales'; }
// wings (flat over the abdomen at rest), halteres
const wingTex = (() => { const c = mk(2048, 512), g = c.getContext('2d'), r = rng(19); g.fillStyle = 'rgba(214,232,240,.17)'; g.fillRect(0, 0, 2048, 512); g.lineCap = 'round';
  // long veins, two of them forked, each lined with tiny dark scales; then the cross-veins and the fringe
  const vein = (P, w) => { g.strokeStyle = 'rgba(58,36,20,.95)'; g.lineWidth = w; g.beginPath(); g.moveTo(...P[0]); g.bezierCurveTo(...P[1], ...P[2], ...P[3]); g.stroke(); g.fillStyle = 'rgba(40,24,14,.8)';
    for (let i = 0; i < 260; i++) { const u = r(), v = 1 - u, b = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u], x = P.reduce((a, p, k) => a + p[0] * b[k], 0), y = P.reduce((a, p, k) => a + p[1] * b[k], 0); g.fillRect(x, y + (r() - .5) * 14, 14, 3); } };
  for (const [P, w] of [[[[0, 240], [500, 50], [1400, 30], [2040, 170]], 13], [[[0, 245], [500, 110], [1000, 100], [1900, 105]], 8], [[[900, 118], [1200, 150], [1600, 160], [1990, 190]], 7], [[[0, 255], [500, 210], [1300, 220], [2040, 250]], 8], [[[0, 262], [500, 300], [900, 300], [2000, 320]], 8],
    [[[1000, 300], [1300, 340], [1600, 370], [1900, 390]], 7], [[[0, 270], [400, 360], [900, 400], [1500, 450]], 8]]) vein(P, w);
  g.strokeStyle = 'rgba(58,36,20,.9)'; g.lineWidth = 6; for (const [x, a, b] of [[620, 105, 220], [860, 118, 222], [900, 222, 300], [760, 300, 375]]) { g.beginPath(); g.moveTo(x, a); g.lineTo(x + 20, b); g.stroke(); }
  return tex(c); })();
const WINGS = []; { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.5, .2, 1.8, .34, 2.9, .12); sh.bezierCurveTo(3.0, .05, 3.0, -.12, 2.85, -.2); sh.bezierCurveTo(1.9, -.36, .6, -.2, 0, -.03);
  const g = new THREE.ShapeGeometry(sh, 24); g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y)); g.scale(1, 1.7, 1); g.rotateX(-PI / 2);
  const m = new THREE.MeshPhysicalMaterial({ map: wingTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .5, iridescence: .9, iridescenceIOR: 1.45, iridescenceThicknessRange: [250, 600], specularIntensity: .6, envMapIntensity: 1.6 });
  for (const s of [-1, 1]) { const hinge = new THREE.Group(); hinge.position.set(2.32, 2.6 + (s > 0 ? .012 : 0), s * .26); MQi.add(hinge); const copies = [];
    for (let k = 0; k < 7; k++) { const w = new THREE.Mesh(g, k ? m.clone() : m); if (s < 0) w.scale.z = -1; w.castShadow = k === 0; hinge.add(w); copies.push(w); }
    WINGS.push({ s, hinge, copies }); } }
const qRest = s => new THREE.Quaternion().setFromEuler(new THREE.Euler(s * .55, s * -.1, .16, 'YXZ'));   // roof-like over the abdomen, so the near wing faces us
const qFly = (s, phi) => new THREE.Quaternion().setFromEuler(new THREE.Euler(s * phi, s * -1.35, .05, 'XYZ'));
for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.008, .012, .16, 6).translate(0, .08, 0), new THREE.MeshStandardMaterial({ color: '#b8ab98' }));
  st.position.set(2.75, 2.42, s * .28); st.rotation.set(s * .9, 0, -.6); MQi.add(st); const kn = new THREE.Mesh(new THREE.SphereGeometry(.032, 12, 8), new THREE.MeshStandardMaterial({ color: '#d8ccb8' })); kn.position.set(0, .17, 0); st.add(kn); }
// labium (outer lip), labella, and the six stylets (outside copy)
const labMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: .5, clearcoat: .25, sheen: .2, sheenColor: '#e0b080', transparent: true });
const labium = (() => { const r = rng(71), a = new THREE.Color('#5a2f18'), b = new THREE.Color('#8a5430'); return dynTube(144, 41, labMat, (u, c) => c.copy(a).lerp(b, .7 * r())); })();
{ const C = labium.geometry.attributes.color; for (let i = 0; i < C.count; i++) if (i % 42 > 20 && i % 42 < 41) C.setXYZ(i, .022, .008, .005); }   // the inside of the gutter is dark, so the needles stand out against it
labium.castShadow = true; OUT.add(labium);   // warm brown with fine rings: never mistaken for a leg
const lobeMat = labMat.clone(); lobeMat.vertexColors = false; lobeMat.color.set('#6b3a20'); lobeMat.clearcoat = 0; lobeMat.roughness = .75;
const labella = new THREE.Group(); OUT.add(labella); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lobeMat); l.scale.set(.085, .05, .042); l.position.set(-.035, 0, s * .026); l.castShadow = true; labella.add(l); }
const bOut = makeBundle(OUT, 150, .01);
// legs: hip on the thorax, femur, tibia, five tarsomeres with white bases (Aedes); grounded legs solved with two-bone IK
const LEGS = [ // hip (rest, world), lengths femur/tibia/tarsus (mm), foot on the skin (rest) or null for the raised hind legs
  ...[-1, 1].map(s => ({ s, hip: V(1.78, 1.86, s * .2), Lf: 1.9, Lt: 2.0, Lr: 2.4, foot: s < 0 ? V(-2.0, 0, -1.35) : V(.9, 0, 3.2) })),   // the near foreleg stands to the side, clear of the face and the proboscis
  ...[-1, 1].map(s => ({ s, hip: V(2.15, 1.8, s * .27), Lf: 2.0, Lt: 2.1, Lr: 2.5, foot: V(s < 0 ? 1.55 : 3.0, 0, s * 3.7) })),
  ...[-1, 1].map(s => ({ s, hip: V(2.5, 1.86, s * .25), Lf: 2.2, Lt: 2.4, Lr: 2.6, foot: null }))];
const legMat = cuticle({ roughness: .45, envMapIntensity: .8 });
const TARS = [0, .38, .58, .73, .86, 1];
const LEGD = new THREE.Color('#3b2617'), CREAM = new THREE.Color('#d9c39a');   // brown legs with cream rings: both colours stay visible on skin and on the dark background
for (const L of LEGS) { L.fem = dynTube(40, 10, legMat, (u, c) => c.copy(u > .9 ? CREAM : LEGD));
  L.tib = dynTube(40, 10, legMat, (u, c) => c.copy(u < .05 || (u > .5 && u < .58) ? CREAM : LEGD));
  L.tar = dynTube(100, 10, legMat, (u, c) => { let w = false; for (let i = 0; i < 5; i++) if (u >= TARS[i] && u < TARS[i] + .055 && (L.foot === null || i < 4)) w = true; c.copy(w ? CREAM : LEGD); });
  L.cox = dynTube(4, 8, cuticle({ vertexColors: false, color: '#2a1f17' }));
  L.j = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cuticle({ vertexColors: false, color: '#262019' })); OUT.add(m); m.castShadow = true; return m; });
  for (const m of [L.fem, L.tib, L.tar, L.cox]) { m.castShadow = true; OUT.add(m); }
  if (L.foot) { L.foot.y = cylY(L.foot.z); FEET0.push(L.foot); } }
const tmpQ = new THREE.Quaternion();
function ik(H, Aa, Lf, Lt, pole) { const d = Math.min(Aa.distanceTo(H), Lf + Lt - .01), u = Aa.clone().sub(H).normalize(), a = (Lf * Lf - Lt * Lt + d * d) / (2 * d), h = Math.sqrt(Math.max(0, Lf * Lf - a * a));
  const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return H.clone().addScaledVector(u, a).addScaledVector(p, h); }
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t); });
const lineP = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n));

// mosquito pose as a function of u (u = t in the opening, u = t - DUR in the landing that loops back to frame 0)
const uOf = t => t >= LAND - .1 ? t - DUR : t;
function flightOff(u) { const k = curve([[-3.1, 1], [-1.5, .42], [-.95, .36], [-.08, 0]], u); return V(7.5, 3.4, 3.0).multiplyScalar(k).add(V(0, .2 * Math.sin(u * 7) * k, 0)); }   // drifts in from the right, hovers, then settles
function poseOut(t) {
  const u = uOf(t), pr = probe(t), Lmm = pr.L * .01, landing = t >= LAND - .1;
  const lift = u < 0 ? .12 + 1.1 * bumpAt(t) : .12 * (1 - ss(0, .9, u)), pitch = u < 0 ? .05 : .05 * (1 - ss(0, .9, u));
  const raise = landing ? 0 : -dimpAt(t);          // landing: the lip hovers .12 above the skin, just at the top of the bump
  const off = U.clone().multiplyScalar(pullUp(t) - Lmm).add(V(0, lift + raise, 0)).add(u < 0 ? flightOff(u) : V(0, 0, 0)).add(V(0, .015 * Math.sin(t * 3.1), 0));
  MQ.position.copy(PIV).add(off); MQ.rotation.set(0, 0, pitch); MQ.updateMatrixWorld(true);
  const Hb = MQi.localToWorld(HB.clone()), Ur = U.clone().applyAxisAngle(Z, pitch), contact = !landing && t >= .9 && t < T.soWhy;
  const E = contact ? V(0, -dimpAt(t), 0).addScaledVector(U, pullUp(t)) : Hb.clone().addScaledVector(Ur, -PROB);
  // abdomen fills with blood
  const be = bellyAt(t); ABD.scale.set(1, be, mix(1, be, .9)); ABU.uE.value = clamp((be - 1) / .55); ABU.uEgg.value = t < T.soWhy ? ss(T.toFeed + .15, T.eggs + .1, t) : 0;
  // wings: rest, or a beating blur while flying
  const spread = u < 0 ? 1 - ss(-.5, -.04, u) : 0;
  for (const W of WINGS) W.copies.forEach((w, k) => { const phi = k ? mix(-.9, 1.1, (k - 1) / 5) + .25 * Math.sin(t * 40 + k) : .2 * Math.sin(t * 60);
    w.quaternion.copy(qRest(W.s)).slerp(qFly(W.s, phi), spread); w.visible = k === 0 || spread > .02; w.material.opacity = k ? .28 * spread : 1; });
  // legs
  for (let i = 0; i < LEGS.length; i++) { const L = LEGS[i], H = MQi.localToWorld(L.hip.clone()), s = L.s;
    let ank, foot, ctrl, knee;
    if (L.foot) { foot = L.foot.clone(); if (u < 0) foot.add(flightOff(u)).add(V(0, -.25 * clamp(-u / 3.1), 0));
      if (i === 1) foot.y += .3 * Math.exp(-Math.pow((u - .25) / .32, 2));           // the near foreleg settles after landing (also at the loop point)
      if (i === 3) foot.y += .22 * Math.exp(-Math.pow((u - .9) / .3, 2));
      if (u >= 0 || -u < .05) foot.y = Math.max(foot.y, skinY(foot.x, foot.z, t));
      const hd = V(H.x - foot.x, 0, H.z - foot.z).normalize(); ank = foot.clone().addScaledVector(hd, 1.35).add(V(0, .95, 0)); ctrl = foot.clone().addScaledVector(hd, .45).add(V(0, .3, 0));
      knee = ik(H, ank, L.Lf, L.Lt, V(i < 2 ? -.15 : .1, 1, s * .7)); }
    else { const sw = .06 * Math.sin(t * 1.7 + s); knee = H.clone().add(V(1.15, .45 + sw, s * 1.6)); ank = knee.clone().add(V(1.1, 2.0, s * .25)); foot = ank.clone().add(V(1.6, .55, s * .2)); ctrl = ank.clone().add(V(.7, .75, s * .1)); }
    const cox = H.clone().add(V(0, -.12, s * .05));
    L.cox.along(lineP(MQi.localToWorld(L.hip.clone().add(V(0, .12, -s * .05))), cox, 4), () => .055);
    L.fem.along(lineP(cox, knee, 40), u2 => .085 - .03 * u2); L.tib.along(lineP(knee, ank, 40), u2 => .052 - .008 * u2); L.tar.along(bez(ank, ctrl, foot, 100), u2 => .042 - .016 * u2);
    L.j[0].position.copy(knee); L.j[0].scale.setScalar(.06); L.j[1].position.copy(ank); L.j[1].scale.setScalar(.047); }
  // labium: from the labella to the base, bowing backwards when the chord is shorter than the lip; straight until "bends", or the head's small bob would bow it off the straight needles
  // once the needles go in, the lip rests on top of the skin right behind them; in the cut-away shots it stands on the skin that is left, just behind the cut face
  const rest = t >= T.the6 && t < T.soWhy, El = rest ? E.clone().add(CUT.has(shotAt(t).id) ? V(.1, .04, -.06) : V(.04, .04, 0)) : E.clone(), lpts = t < T.bends ? lineP(El, Hb, 144) : (rest ? restPts : arcPts)(El, Hb, PROB, 144, V(.82, -.57, 0)), F = frames(lpts), go = gutterAt(t);
  for (let i = 0; i <= 144; i++) { const u2 = i / 144, op = go * (1 - ss(.35, .7, u2)); labium.gutter(i, lpts[i].clone().addScaledVector(F.N[i], -.05 * op), F.N[i], F.B[i], (.042 + .012 * u2) * (1 + 1.1 * op), op); } labium.done();
  const tg = F.Tn[0]; labella.position.copy(El).addScaledVector(DORS, -.03 * go); labella.quaternion.setFromUnitVectors(X, tg.clone().negate()); labella.children.forEach((l, i) => { l.position.z = (i ? 1 : -1) * (.026 + .022 * go); });
  // fascicle (outside copy): straight from the base to the skin, then along the probing path
  const ax = makeAxis(s => s < 0 ? E.clone().lerp(Hb, -s / (200 - pr.L)) : E.clone().add(place(pr.a, pr.th, s).multiplyScalar(.01)), pr.L - 200, pr.L + 1.5, 320);
  bOut.update(ax, pr.L, k => fanAt(t, k), recipAt(t));
  return { E, Hb, ax, lpts, pr }; }
function arcPts(Ap, Bp, Lab, n, hint) { const c = Ap.distanceTo(Bp), ch = Bp.clone().sub(Ap).normalize();
  if (c >= Lab * .9995) return lineP(Ap, Bp, n);
  const nb = hint.clone().addScaledVector(ch, -hint.dot(ch)).normalize(), r = c / Lab; let ph = Math.sqrt(6 * (1 - r));
  for (let i = 0; i < 12; i++) { const f = Math.sin(ph) / ph - r, df = (ph * Math.cos(ph) - Math.sin(ph)) / (ph * ph); ph = clamp(ph - f / df, .001, 3.1); }
  const R = Lab / (2 * ph), M = Ap.clone().add(Bp).multiplyScalar(.5), C = M.clone().addScaledVector(nb, -R * Math.cos(ph));
  return Array.from({ length: n + 1 }, (_, i) => { const a = mix(-ph, ph, i / n); return C.clone().addScaledVector(nb, R * Math.cos(a)).addScaledVector(ch, R * Math.sin(a)); }); }
// the lip while the needles are in: same length, but its tip always comes down onto the skin from above (a plain arc this short would dip under the skin)
function restPts(Ap, Bp, Lab, n, hint) { const c = Ap.distanceTo(Bp), ch = Bp.clone().sub(Ap).normalize();
  if (c >= Lab * .9995) return lineP(Ap, Bp, n);
  const nb = hint.clone().addScaledVector(ch, -hint.dot(ch)).normalize(), ph = Math.sqrt(6 * (1 - c / Lab)), dir = (s, a) => ch.clone().multiplyScalar(s * Math.cos(a)).addScaledVector(nb, Math.sin(a));
  const d1 = dir(1, Math.min(ph, .35)), d2 = dir(-1, ph), curve3 = a => new THREE.CubicBezierCurve3(Ap, Ap.clone().addScaledVector(d1, a), Bp.clone().addScaledVector(d2, a), Bp);
  let lo = 0, hi = Lab; for (let i = 0; i < 20; i++) { const a = (lo + hi) / 2; curve3(a).getLength() < Lab ? lo = a : hi = a; }
  return curve3(lo).getSpacedPoints(n); }

// nerve material, inside and on the cut face
const NERVE_OUT = [];
const NU = { uFire: { value: 0 }, uT: { value: 0 } };
function nerveMat(key) { const m = new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: .45, emissive: '#5a3a00' }); m.defines = { USE_UV: '' };   // nerves: yellow, unlike blood (red) and fibres (pale)
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, NU); if (key === 'in') sh.uniforms.uClear = CLR;
    sh.fragmentShader = 'uniform float uFire,uT;\n' + (key === 'in' ? 'uniform float uClear;\n' : '') + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.82,.35)*uFire*(.3+3.5*pow(max(0.,sin(vUv.x*18.-uT*10.)),8.));')
      .replace('void main() {', key === 'in' ? 'void main() {\n if (length(vViewPosition) < uClear) discard;' : 'void main() {'); };
  m.customProgramCacheKey = () => 'nerve-' + key; return m; }
// nerves on the cut face (mm): two trunks from deep in the skin, each branching up to the surface layer
const NERVE_LAB = V(.3, -.36, 0);
{ const m = nerveMat('out'); for (const [p, r] of [[[[.42, -1.1], [.36, -.7], [.3, -.36], [.34, -.1]], .017], [[[.3, -.36], [.18, -.24], [.12, -.1]], .011], [[[.33, -.52], [.47, -.32], [.52, -.1]], .011],
  [[[-.3, -1.1], [-.38, -.72], [-.33, -.4], [-.38, -.1]], .017], [[[-.33, -.4], [-.2, -.26], [-.14, -.1]], .011], [[[-.37, -.55], [-.52, -.34], [-.56, -.1]], .011]]) {
    const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(a => V(a[0], a[1], CUTZ + .012))), 60, r, 8), m); me.visible = false; OUT.add(me); NERVE_OUT.push(me); } }

// =====================================================================================================
// INSIDE (1 = 10 µm). Skin surface at y = 0, epidermis down to y = -10, dermis below.
// =====================================================================================================
const IN = new THREE.Scene(); IN.environment = envMap; IN.background = new THREE.Color('#c88e84'); IN.fog = new THREE.FogExp2('#c88e84', .02);
const DAY = new THREE.Color('#c88e84'), NIGHT = new THREE.Color('#2a0d16'), inHemi = new THREE.HemisphereLight('#fff2ea', '#8a4a46', 1.5); IN.add(inHemi); const inKey = new THREE.DirectionalLight('#fff4e6', 2.2); inKey.position.set(-10, 30, 14); IN.add(inKey);
const headL = new THREE.DirectionalLight('#ffe8de', .9); IN.add(headL, headL.target);
const bIn = makeBundle(IN, 220, 1);
const vesselY = VES.y;
// rejection list: every place a stylet, the vessel, a cell or a nerve goes, so tissue never crosses them
const KEEP = []; for (const [a, th, Lm] of [[0, 80, 46], [0, 73, 46], [0, 87, 46], [1, 60, 38], [2, 0, 47]]) for (let s = -2; s <= Lm; s += .8) KEEP.push([place(a, th, s), 3.1]);
// mast cells (immune cells already sitting in the skin, near vessels) and nerve endings rising from deep dermis into the epidermis, passing them
const MC = [V(-15, -24.6, -14.5), V(-14.3, -27.6, 12.5), V(-21.5, -32.6, -5.4), V(-30.5, -31.5, -6.5)];   // the third sits behind the needle (−z), not between camera and needle
for (const c of MC) KEEP.push([c, 1.6]);
const NERVES = [[[-6, -50, -13], [-10, -38, -14], [-13.2, -26.6, -12.2], [-15.5, -17, -11.5], [-16.5, -8, -11]], [[-13.2, -26.6, -12.2], [-11, -18, -15.5], [-10, -7, -17]],
  [[-30, -52, 11], [-22, -40, 13], [-16.5, -28.6, 14.5], [-18, -18, 13.6], [-19.5, -7.5, 13]], [[-16.5, -28.6, 14.5], [-12.5, -19, 10.5], [-11.5, -8, 9]],
  [[-44, -52, -9], [-36, -40, -8], [-31.5, -29, -4.4], [-34, -18, -3.5], [-36, -7.5, -3]], [[-31.5, -29, -4.4], [-27, -18, -7], [-26, -7, -6.5]]].map(p => p.map(a => V(...a)));
for (const p of NERVES) { const cv = new THREE.CatmullRomCurve3(p); for (let i = 0; i <= 60; i++) KEEP.push([cv.getPoint(i / 60), .5]); }
const farFromKeep = (p, r) => { for (const [q, rr] of KEEP) if (p.distanceToSquared(q) < (r + rr) * (r + rr)) return false; const dv = Math.hypot(p.y - vesselY, p.z); return dv > VES.r + .4 + r || p.x < VES.x0 || p.x > VES.x1; };
// epidermis: keratinocytes (flatter towards the top), stratum corneum plates, darker basal cells
const EPI = (() => { const r = rng(7), P = [], S = [], C = []; for (let y = -9.4; y < -.2; y += 1.15) for (let x = -26; x < 14; x += 1.2) for (let z = -13; z < 13; z += 1.2) {
    const p = V(x + (r() - .5) * .5, y + (r() - .5) * .3, z + (r() - .5) * .5), top = clamp((p.y + 9.4) / 9.2); P.push(p);
    S.push(top > .82 ? V(.75, .14, .75) : V(.62 + .1 * r(), .5 - .3 * top, .62 + .1 * r()));
    C.push(new THREE.Color().setHSL(.02 + .02 * r(), .42 + .1 * r(), top < .15 ? .38 : top > .82 ? .72 : .56 + .08 * r())); }
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), clearable(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .5, sheen: .6, sheenColor: '#fff0ea', clearcoat: .25, transparent: false }), 'epi'), P.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(); P.forEach((p, i) => { M.compose(p, q, S[i]); m.setMatrixAt(i, M); m.setColorAt(i, C[i]); }); m.frustumCulled = false; IN.add(m); return { m, P, S }; })();
function pushEpidermis(L, cutAway) { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), w = V(0, 0, 0), perp = V(0, 0, 0);
  for (let i = 0; i < EPI.P.length; i++) { const p = EPI.P[i], s = p.dot(D); perp.copy(p).addScaledVector(D, -s); const d = perp.length(); let k = 0;
    if (s < L + 1.5 && d < 3.4) k = (3.4 - d) * clamp((L + 1.5 - s) / 1.5); w.copy(p).addScaledVector(perp, d > 1e-4 ? k / d : 0); M.compose(w, q, cutAway(p) || cutAway(w) ? V(0, 0, 0) : EPI.S[i]); EPI.m.setMatrixAt(i, M); }
  EPI.m.instanceMatrix.needsUpdate = true; }
// a tissue fibre: a tube with closed, rounded ends (each end gets K extra rings along a half circle)
function fibre(cv, seg, rad, sides) { const len = Math.max(cv.getLength(), rad * 3), K = 5, us = [];
  for (let k = 0; k < K; k++) { const a = k / K * PI / 2; us.push([rad * (1 - Math.cos(a)) / len, Math.sin(a), -Math.cos(a)]); }
  for (let i = 0; i <= seg; i++) us.push([(rad + (len - 2 * rad) * i / seg) / len, 1, 0]);
  for (let k = K - 1; k >= 0; k--) us.push([1 - us[k][0], us[k][1], -us[k][2]]);
  const n = us.length - 1, path = Object.create(cv), at0 = u => us[Math.round(u * n)][0]; path.getPointAt = (u, o) => cv.getPointAt(at0(u), o); path.getTangentAt = (u, o) => cv.getTangentAt(at0(u), o);
  const g = new THREE.TubeGeometry(path, n, rad, sides), P = g.attributes.position, N = g.attributes.normal, v = V(0, 0, 0), m = V(0, 0, 0);
  us.forEach(([u, s, c], i) => { if (s === 1) return; const o = cv.getPointAt(u), tg = cv.getTangentAt(u); for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j;
    v.fromBufferAttribute(P, k).sub(o).multiplyScalar(s).add(o); P.setXYZ(k, v.x, v.y, v.z); m.fromBufferAttribute(N, k).multiplyScalar(s).addScaledVector(tg, c); N.setXYZ(k, m.x, m.y, m.z); } });
  return { g, pts: cv.getSpacedPoints(24), rad }; }
// all fibres in one mesh; show(hidden) leaves whole fibres out, so none is ever sliced open near the camera
function fibreMesh(list, mat) { const off = [0]; for (const f of list) off.push(off.at(-1) + f.g.index.count);
  const geo = mergeGeoms(list.map(f => f.g)), full = geo.index.array.slice(), me = new THREE.Mesh(geo, mat); IN.add(me);
  me.show = hidden => { let n = 0; list.forEach((f, i) => { if (hidden(f.pts, f.rad)) return; geo.index.array.set(full.subarray(off[i], off[i + 1]), n); n += off[i + 1] - off[i]; }); geo.setDrawRange(0, n); geo.index.needsUpdate = true; };
  return me; }
const TISSUE = [];
// dermis: collagen bundles (wavy, glossy), thin elastic fibres, fibroblasts
{ const r = rng(29), G = [], GE = []; let tries = 0;
  while (G.length < 210 && tries++ < 9000) { const c = V(-58 + r() * 84, -12 - r() * 44, -32 + r() * 62), dir = V(r() - .5, (r() - .5) * .35, r() - .5).normalize(), len = 18 + r() * 30, rad = .35 + r() * .45, pts = []; let ok = true;
    const side = V(0, 1, 0).cross(dir).normalize(); for (let k = 0; k <= 8; k++) { const s = k / 8 - .5, p = c.clone().addScaledVector(dir, s * len).addScaledVector(side, Math.sin(s * 9 + r() * 6) * .8).add(V(0, Math.sin(s * 7) * .5, 0)); if (p.y > -11 || !farFromKeep(p, rad + .4)) { ok = false; break; } pts.push(p); }
    if (ok) G.push(fibre(new THREE.CatmullRomCurve3(pts), 40, rad, 10)); }
  tries = 0; while (GE.length < 140 && tries++ < 5000) { const c = V(-58 + r() * 84, -12 - r() * 44, -32 + r() * 62), dir = V(r() - .5, (r() - .5) * .6, r() - .5).normalize(), len = 12 + r() * 20, pts = []; let ok = true;
    for (let k = 0; k <= 6; k++) { const p = c.clone().addScaledVector(dir, (k / 6 - .5) * len).add(V(Math.sin(k * 2.1) * .6, 0, Math.cos(k * 1.7) * .6)); if (p.y > -10.5 || !farFromKeep(p, .3)) { ok = false; break; } pts.push(p); }
    if (ok) GE.push(fibre(new THREE.CatmullRomCurve3(pts), 24, .12, 5)); }
  TISSUE.push(fibreMesh(G, new THREE.MeshPhysicalMaterial({ color: '#f4d4ca', roughness: .42, sheen: 1, sheenColor: '#ffffff', clearcoat: .35, clearcoatRoughness: .4 })));
  TISSUE.push(fibreMesh(GE, new THREE.MeshStandardMaterial({ color: '#f5e4e0', roughness: .5 })));
  const P = []; tries = 0; while (P.length < 260 && tries++ < 6000) { const p = V(-58 + r() * 84, -12 - r() * 44, -32 + r() * 62); if (farFromKeep(p, 2.4)) P.push(p); }
  const fb = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshPhysicalMaterial({ color: '#c9a2c4', roughness: .4, sheen: .6, clearcoat: .3, transparent: true, opacity: .9 }), P.length); fb.frustumCulled = false; IN.add(fb);
  const Ms = P.map(p => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), V(1.5, .38, .42))), none = new THREE.Matrix4().makeScale(0, 0, 0);
  fb.show = hidden => { P.forEach((p, i) => fb.setMatrixAt(i, hidden([p], 1.5) ? none : Ms[i])); fb.instanceMatrix.needsUpdate = true; }; TISSUE.push(fb);
  // (capillary loops removed: unexplained on screen, they read as odd red bars next to the saliva) }
}
// the vessel: translucent wall with endothelial cells; it sags in near the tip when she sucks hard
const VU = { uC: { value: 0 }, uTx: { value: 0 }, uHard: { value: 0 } };   // uHard 1 = the near wall is almost clear and the far wall dense, so the needle inside is seen
const vesWall = (() => { const c = mk(1024, 256), g = c.getContext('2d'), r = rng(11); g.fillStyle = '#e8a3a4'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 260; i++) { const x = r() * 1024, y = r() * 256; g.strokeStyle = 'rgba(150,60,70,.55)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 40 + r() * 30, 9 + r() * 5, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(140,70,120,.5)'; g.beginPath(); g.ellipse(x, y, 7, 3.5, 0, 0, TAU); g.fill(); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  const len = VES.x1 - VES.x0, geo = new THREE.CylinderGeometry(VES.r, VES.r, len, 64, 160, true).rotateZ(PI / 2);
  const m = new THREE.MeshPhysicalMaterial({ map: t, color: '#ffffff', roughness: .3, clearcoat: .5, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, VU); sh.uniforms.uClear = CLR; sh.vertexShader = 'uniform float uC,uTx;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float dxC=(position.x-uTx)/SAGW; float gC=uC*exp(-dxC*dxC); objectNormal=normalize(objectNormal-vec3(VESR*gC*2.*dxC/SAGW,0.,0.));').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.yz*=1.-gC;').replaceAll('SAGW', SAGW.toFixed(2)).replaceAll('VESR', VES.r.toFixed(2));
    sh.fragmentShader = 'uniform float uClear,uHard;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (length(vViewPosition) < uClear) discard;')
      .replace('#include <opaque_fragment>', `#ifdef FLIP_SIDED
        #define WALL_A .85
      #else
        #define WALL_A .1
      #endif
      { diffuseColor.a=mix(diffuseColor.a,WALL_A,uHard);   // three draws the far side of the wall in its own pass (FLIP_SIDED)
        float fr=max(0.,1.-abs(dot(normalize(vViewPosition+vec3(0.,0.,1e-5)),normal))); float f2=fr*fr;   // darker, denser rim: the outline of the wall reads, so its sag is seen
        outgoingLight=mix(outgoingLight,vec3(.5,.07,.09),.65*f2); diffuseColor.a=max(diffuseColor.a,.92*f2*mix(fr,1.,uHard)); }
      #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'vessel'; const me = new THREE.Mesh(geo, m); me.position.set((VES.x0 + VES.x1) / 2, vesselY, 0); me.renderOrder = 3; IN.add(me); return me; })();
const SAGX = -1.0, SAGW = 2.6;  // where the walls sag in: right at the mouth of the drinking needle, just ahead of it; SAGW = half width (inside units)
const collapseAt = t => (.14 * ss(T.hard, T.hard + .4, t) + .46 * ss(T.start, T.collapse + .4, t)) * (1 - ss(T.pulls + .3, T.outEnd + 1.2, t));
// red blood cells (biconcave discs) flowing along the vessel; a column runs up the drinking needle while she drinks
const rbcGeo = (() => { const pts = [], R = .39; for (let i = 0; i <= 24; i++) { const rho = i / 24, h = .5 * R * Math.sqrt(Math.max(0, 1 - rho * rho)) * (.207 + 2.003 * rho * rho - 1.123 * rho ** 4); pts.push(new THREE.Vector2(rho * R, h)); }
  for (let i = 24; i >= 0; i--) { const rho = i / 24, h = .5 * R * Math.sqrt(Math.max(0, 1 - rho * rho)) * (.207 + 2.003 * rho * rho - 1.123 * rho ** 4); pts.push(new THREE.Vector2(rho * R, -h)); }
  return new THREE.LatheGeometry(pts, 24); })();
const rbcMat = new THREE.MeshPhysicalMaterial({ color: '#c3202a', roughness: .35, clearcoat: .6, clearcoatRoughness: .3, sheen: .6, sheenColor: '#ff8a80' });
const RBC = (() => { const r = rng(13), n = 330, m = new THREE.InstancedMesh(rbcGeo, rbcMat, n), D0 = []; for (let i = 0; i < n; i++) D0.push({ x: r(), rr: Math.sqrt(r()) * (VES.r - .55), a: r() * TAU, e: new THREE.Euler(r() * 6, r() * 6, r() * 6), w: (r() - .5) * 2 }); m.frustumCulled = false; IN.add(m); return { m, D0 }; })();
const SIP = (() => { const m = new THREE.InstancedMesh(rbcGeo, rbcMat, 70); m.frustumCulled = false; IN.add(m); return m; })();
// red cells rushing from both sides of the vessel into the mouth of the needle while she sucks hard (x = start beside the mouth, a / rr = place in the lumen)
const GULP = (() => { const r = rng(59), n = 70, m = new THREE.InstancedMesh(rbcGeo, rbcMat, n), S = Array.from({ length: n }, (_, i) => { const right = i % 4 === 0; return { x: right ? 3 + 3 * r() : -4 - 4 * r(), a: right ? PI + (r() - .5) * 2 : r() * TAU, rr: Math.sqrt(r()) * 2.2, ph: r(), w: r() * 6 }; }); m.frustumCulled = false; IN.add(m); return { m, S }; })();
// taste rows: two rows of sensors, one on each side of the labrum near the tip; only about half of them answer to blood (Rockefeller)
const FIRES = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0];
const SENS = (() => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 16); m.frustumCulled = false; IN.add(m); return m; })();
// mast cells, each full of granules
const mcMat = clearable(new THREE.MeshPhysicalMaterial({ color: '#d9b7d9', roughness: .35, transparent: true, opacity: .55, clearcoat: .4, depthWrite: false, emissive: '#ff7a2a', emissiveIntensity: 0 }), 'mc');
const MCN = [];
const MCM = MC.map(c => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.35, 40, 28), mcMat); m.scale.set(1.12, .9, 1); m.position.copy(c); m.renderOrder = 2; IN.add(m);
  const nu = new THREE.Mesh(new THREE.SphereGeometry(.42, 20, 14), clearable(new THREE.MeshStandardMaterial({ color: '#6a4a9a', roughness: .5 }), 'nuc')); nu.scale.set(1.2, .85, 1); nu.position.copy(c).add(V(.5, .25, .15)); IN.add(nu); MCN.push(nu); return m; });
const GRAN = (() => { const r = rng(37), n = MC.length * 44, m = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 10, 8), clearable(new THREE.MeshPhysicalMaterial({ color: '#8a2a7a', roughness: .3, clearcoat: .6 }), 'gran'), n), G = [];
  for (let i = 0; i < n; i++) { const ci = Math.floor(i / 44), dir = V(r() - .5, r() - .5, r() - .5 + 1e-3).normalize(); G.push({ ci, dir, r0: .25 + r() * .9, out: r() < .4, far: 1.6 + r() * 2.8, d: r() * .3 }); } m.frustumCulled = false; IN.add(m); return { m, G }; })();
// nerve endings
const nMatIn = nerveMat('in'), NERVE_IN = NERVES.map((p, i) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 120, i % 2 ? .2 : .32, 9), nMatIn); IN.add(m); return m; });
const NERVE_PTS = new THREE.CatmullRomCurve3(NERVES[0]).getPoints(200);
// points: saliva (green), histamine (yellow), sugar / salt / other blood parts, firing pulses
const salIn = makePoints(SAL.length, '#47e394', 2.6, false, IN);
const HIS = (() => { const r = rng(41), L = []; for (let i = 0; i < 4 * 80; i++) L.push({ ci: i % 4, dir: V(r() - .5, r() - .5, r() - .5).normalize(), far: 2 + r() * 7, d: r() * .5 }); return L; })();
const hisIn = makePoints(HIS.length, '#ffb000', .5, false, IN);   // normal blending: additive yellow vanished on the pale tissue
const HISM = (() => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(.1, 10, 8), clearable(new THREE.MeshStandardMaterial({ color: '#ffc400', emissive: '#8a5a00', roughness: .4 }), 'his'), HIS.length); m.frustumCulled = false; IN.add(m); return m; })();   // solid yellow specks, so the puff reads on pale tissue
// the particle the label points at: a short flier going up (the tall axis of the frame) and a little towards the camera of the histamine shot, so it stays in frame
const HCD = V(-.58, .34, .74).normalize(), HCR = V(.74, 0, .58).normalize();
const HISL = HIS.reduce((b, h, i) => { if (h.ci !== 0 || h.far > 3.2) return b; const sc = x => x.dir.y + .4 * x.dir.dot(HCD) - .3 * Math.abs(x.dir.dot(HCR)); return b < 0 || sc(h) > sc(HIS[b]) ? i : b; }, -1);
const hisPos = (i, t) => { const h = HIS[i], k = ss(T.release + h.d * .5, T.release + 2.4 + h.d, t); return { p: MC[h.ci].clone().addScaledVector(h.dir, 1.4 + h.far * Math.sqrt(k)), a: k > 0 ? (1 - .3 * k) * ss(0, .1, k) : 0 }; };
// each kind has its own shape and comes from its own side: sugar (white plates, left), salt (blue cubes, right), other blood parts (amber balls, below)
const CHEM = [['#ffffff', T.sugar, new THREE.CylinderGeometry(.3, .3, .16, 6), 1], ['#4fb4ff', T.salt, new THREE.BoxGeometry(.38, .38, .38), -1], ['#ffb21e', T.bloodParts - .1, new THREE.SphereGeometry(.25, 16, 12), 0]].map(([c, t0, geo, side], k) => { const r = rng(50 + k), n = 26;
  const m = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .5, roughness: .3, clearcoat: .6 }), n); m.frustumCulled = false; IN.add(m);
  // place in the blood beside the needle's mouth: x along the vessel (upstream is -x), y up, z across; the first one is the one the label points at
  const seeds = Array.from({ length: n }, (_, i) => ({ x: i ? (side ? -2.2 + 2.4 * r() : -3 + 2.2 * r()) : side ? -.2 : -.9, y: i ? (side ? -1 + 2 * r() : -1.9 + r()) : side ? .7 : -1.1, z: i ? (side ? -side * (1 + 1.1 * r()) : 3 * r() - 1.5) : -side * 1.9, d: i ? .5 * r() : 0, w: r() * 6 }));
  return { t0, m, side, seeds, lead: V(0, 0, 0) }; });
// they come with the stream, inside the vessel all the way, and go into the needle when she starts to drink
const chemAt = (ch, s, t) => { const a = ss(ch.t0 + s.d, ch.t0 + s.d + .5, t), gone = ss(T.drinks + s.d * .5, T.drinks + s.d * .5 + .4, t), bob = .1 * Math.sin(t * 2.1 + s.w);
  return { p: V(LTIP.x + s.x - 13 * (1 - a), vesselY + s.y + bob, s.z + bob).lerp(LTIP, gone), a: a > 0 ? 1 - gone : 0 }; };
const SPK = makePoints(12, '#fff3b0', .7, true, IN);
const HALO = makePoints(MC.length, '#ffa95a', 3.8, true, IN);      // glow around each immune cell when it raises the alarm
for (const p of [salIn, hisIn, SPK, HALO]) p.renderOrder = 5;

// ---------- per-frame state ----------
const tmpM = new THREE.Matrix4(), tmpV = V(0, 0, 0), tmpC = new THREE.Color(), o1 = fr();
let STATE = {};
const axisOf = pr => makeAxis(s => place(pr.a, pr.th, s), -30, pr.L + 1.5, Math.ceil((pr.L + 31.5) / .3));
// the tissue left out in front of the subject: chosen once per unbroken camera move, from the whole move, so no fibre comes or goes during it
const MOVE = { sensors: 'taste', drink: 'taste', histamine: 'alarm', nerves: 'alarm' }, moveOf = id => MOVE[id] || id;
const clearOf = (id, dist) => dist * ({ search: .75, pockets: .6, vessel: .62, sensors: .8, taste: .84, drink: .84 }[id] || .7);
// the stream for the tasting move: a red cell that would pass in front of (or through) sugar, salt or blood parts while their labels are up
// swims elsewhere in the vessel, mostly behind them (left out if there is no free place); chosen once for the whole move, so none jumps on screen
let TASTE_RBC = null;
function tasteCells() { if (TASTE_RBC) return TASTE_RBC; const v = V(0, 0, 0), r = rng(97), times = [];
  for (let t = CHEM[0].t0 + .3; t < T.drinks; t += .05) { const pr = probe(t), cp = camera(t, shotAt(t), { pr, ax: axisOf(pr), tip: tipAt(t) }).p;
    times.push({ t, cp, rays: CHEM.flatMap(ch => ch.seeds.map(s => chemAt(ch, s, t)).filter(c => c.a > .3).map(c => { const u = c.p.clone().sub(cp), l = u.length(); return { u: u.divideScalar(l), l }; })) }); }
  const covers = d => times.some(({ t, cp, rays }) => { const q = rbcPos(d, t, 1).sub(cp); return rays.some(({ u, l }) => { const s = v.copy(q).dot(u); return s < l + .6 && v.addScaledVector(u, -s).length() < .7; }); });
  return TASTE_RBC = RBC.D0.map(d => { for (let k = 0; k < 40; k++) { const c = k ? { ...d, a: r() * TAU, rr: Math.sqrt(r()) * (VES.r - .55) } : d; if (!covers(c)) return c; } return null; }); }
// place of a red cell in the stream; it parts round the needle's tip and passes beside and below it, never through it
function rbcPos(d, t, deep) { const len = VES.x1 - VES.x0, tipX = LTIP.x + SAGX, x = VES.x0 + ((d.x * len + t * 5 + 1e4 * len) % len), dxC = (x - tipX) / SAGW, fC = 1 - VU.uC.value * Math.exp(-dxC * dxC);
  const w = deep * ss(LTIP.x - 3.2, LTIP.x - .7, x), R0 = 1.7 * w, rr = (R0 + d.rr * (1 - R0 / (VES.r - .55))) * fC, a0 = d.a > PI ? d.a - TAU : d.a, a = Math.sign(a0) * mix(Math.abs(a0), 1.3 + Math.abs(a0) * (PI - 1.3) / PI, w);
  return V(x, vesselY + Math.cos(a) * rr, Math.sin(a) * rr); }
let shown = '';
function showTissue(id) { if (moveOf(id) === shown) return; shown = moveOf(id); const cams = [];
  SHOTS.forEach(([sid, a], i) => { if (!INSIDE.has(sid) || moveOf(sid) !== shown) return; for (let k = 0; k <= 8; k++) { const t = mix(a, SHOTS[i + 1][1] - .001, k / 8), pr = probe(t), c = camera(t, shotAt(t), { pr, ax: axisOf(pr), tip: tipAt(t) }), dist = c.p.distanceTo(c.q);
    cams.push({ p: c.p, dir: c.q.clone().sub(c.p).normalize(), dist, R: clearOf(sid, dist) }); } });
  const v = V(0, 0, 0), hidden = (pts, r) => cams.some(c => pts.some(p => { v.copy(p).sub(c.p); const l2 = v.lengthSq(); if (l2 < (c.R + r) ** 2) return true; const s = v.dot(c.dir); return s < c.dist - .6 && Math.sqrt(Math.max(0, l2 - s * s)) < .13 * s + r; }));
  TISSUE.forEach(m => m.show(hidden)); }
function updateInside(t, id) {
  showTissue(id);
  const pr = probe(t), visible = t < T.outEnd + .3 && pr.L > .05, ax = axisOf(pr);
  bIn.update(ax, Math.max(pr.L, .01), () => 0, recipAt(t)); [...bIn.tubes, bIn.teeth].forEach(m => m.visible = visible);
  NERVE_IN.forEach(m => m.visible = ['pockets', 'alarm', 'histamine', 'nerves'].includes(id));   // earlier they only cross the needles, unexplained
  const drinkOp = ss(T.drinks - .4, T.drinks, t) * (1 - ss(T.pulls, T.pulls + .3, t)); bIn.tubes[0].material.opacity = 1 - (id === 'collapse' ? .35 : .5) * drinkOp;
  pushEpidermis(visible ? pr.L : 0, id === 'teeth' ? p => -p.dot(DORS) > .3 : id === 'inside' ? p => p.z > 2.2 : () => false);   // a cut-away of the epidermis in front of the needles, on the camera's side
  // sensors and their light
  const taste = ss(T.tastes - .1, T.tastes + .25, t), fire = ss(T.together, T.together + .15, t) * (1 - ss(T.drinks + 1.5, T.drinks + 2.5, t)), col = new THREE.Color();
  for (let i = 0; i < 16; i++) { const row = i < 8 ? 1 : -1, j = i % 8, s = pr.L - 1.1 - j * .5, tp = Math.pow(clamp((pr.L - s) / STY[0].tl), .55); ax.at(s, o1); const c = o1.p.clone().addScaledVector(o1.N, .9 + 1.25 * tp).addScaledVector(o1.B, row * .85 * tp);
    // dark until sugar, salt and the other blood parts are all there; only a faint shimmer when she first tastes
    const sweep = Math.exp(-(((t - T.tastes - .1 - j * .07) / .14) ** 2)), fi = fire * FIRES[i], b = .35 * sweep + 2.4 * fi * (.8 + .2 * Math.sin(t * 30 + j));
    tmpM.compose(c, tmpQ.identity(), V(1, 1, 1).multiplyScalar(visible && t > T.finds - .3 ? (1.15 + .35 * fi) * (.3 + .7 * taste) : 0)); SENS.setMatrixAt(i, tmpM); col.setRGB(.9 * b + .16, .85 * b + .07, .35 * b + .03); SENS.setColorAt(i, col); }
  SENS.instanceMatrix.needsUpdate = true; SENS.instanceColor.needsUpdate = true;
  // firing pulses running up the rows towards her head
  for (let i = 0; i < 12; i++) { const row = i % 2 ? 1 : -1, ph = ((t - T.together) * 1.6 + (i >> 1) / 6) % 1, s = pr.L - 2.3 - ph * 26; ax.at(s, o1);
    SPK.put(i, o1.p.clone().addScaledVector(o1.N, 2.25).addScaledVector(o1.B, row * .85), t > T.together ? fire * (1 - ph) * 1.2 : 0); } SPK.done();
  // vessel, red cells, the column she drinks
  const hardSuck = id === 'collapse', tipX = LTIP.x + SAGX; VU.uC.value = collapseAt(t); VU.uTx.value = tipX - vesWall.position.x; VU.uHard.value = hardSuck ? 1 : 0; const deep = clamp((pr.L - 46) / (LDRINK - 46)) * (pr.a === 2 ? 1 : 0);
  const cells = moveOf(id) === 'taste' ? tasteCells() : RBC.D0;
  for (let i = 0; i < cells.length; i++) { const d = cells[i] || RBC.D0[i], pos = rbcPos(d, t, deep);
    const sc = !cells[i] ? 0 : hardSuck && i % 4 ? 1 - ss(LTIP.x - 3, LTIP.x, pos.x) : 1;   // most cells do not get past the mouth: the GULP cells carry them in
    tmpM.compose(pos, tmpQ.setFromEuler(new THREE.Euler(d.e.x + t * d.w, d.e.y, d.e.z)), V(sc, sc, sc)); RBC.m.setMatrixAt(i, tmpM); }
  RBC.m.instanceMatrix.needsUpdate = true;
  GULP.m.visible = hardSuck; if (hardSuck) { GULP.S.forEach((s, i) => { const ph = (s.ph + t * .9) % 1, k = 1 - Math.pow(ph, 1.5), x = LTIP.x + s.x * k, dxC = (x - tipX) / SAGW, f = k * (1 - VU.uC.value * Math.exp(-dxC * dxC)), sc = 1.15 * ss(0, .12, ph) * (1 - .5 * ss(.94, 1, ph));   // faster and faster towards the mouth
    tmpM.compose(V(x, mix(LTIP.y, vesselY + Math.cos(s.a) * s.rr * f, k), Math.sin(s.a) * s.rr * f), tmpQ.setFromEuler(new THREE.Euler(s.w + t * 3, s.w * 2, t * 2)), V(sc, sc, sc)); GULP.m.setMatrixAt(i, tmpM); }); GULP.m.instanceMatrix.needsUpdate = true; }
  for (let i = 0; i < 70; i++) { const x = (t - T.drinks) * 14 - i * 1.05, s = pr.L - 1.6 - x, on = x >= 0 && s > pr.L - 75 && t < T.pulls + .1 && visible;
    ax.at(s, o1); tmpM.compose(o1.p.clone().addScaledVector(o1.N, .9), tmpQ.setFromUnitVectors(UP, o1.T).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.3 * Math.sin(i), 0, .3 * Math.cos(i * 1.3)))), V(1, .9, 1).multiplyScalar(on ? 2.1 : 0)); SIP.setMatrixAt(i, tmpM); }
  SIP.instanceMatrix.needsUpdate = true;
  // chemicals arriving at the sensors with the blood
  CHEM.forEach(ch => { ch.m.visible = id === 'taste' || id === 'drink'; if (!ch.m.visible) return; ch.seeds.forEach((s, i) => { const { p, a } = chemAt(ch, s, t); if (i === 0) ch.lead.copy(p);
      ch.m.setMatrixAt(i, tmpM.compose(p, tmpQ.setFromEuler(new THREE.Euler(t * .7 + s.w, t * .5 + s.w * 2, 0)), V(1, 1, 1).multiplyScalar(a))); }); ch.m.instanceMatrix.needsUpdate = true; });
  // saliva pockets; some of their proteins end up on the mast cells
  const bind = ss(T.proteins, T.proteins + 1.1, t), thin = id === 'alarm' || id === 'histamine' || id === 'nerves';
  SAL.forEach((s, i) => { let p = salAt(s, t); if (!p) { salIn.put(i, V(0, 1e4, 0), 0); return; }
    if (s.m < 0) { let best = 1e9; MC.forEach((c, j) => { const d = c.distanceTo(s.o); if (d < 9 && d < best) { best = d; s.m = j; } }); if (s.m < 0) s.m = 99; }
    const bound = s.m < 10 && i % 3 === 0;
    if (bound) { const c = MC[s.m], dv = p.clone().sub(c); if (dv.lengthSq() < 1e-8) dv.set(0, 1, 0); const surf = c.clone().add(dv.normalize().multiplyScalar(1.45)); p = p.lerp(surf, bind); }
    salIn.put(i, p, thin ? (bound && s.m === 0 ? .8 : 0) : .4); }); salIn.done(); salIn.material.uniforms.size.value = thin ? .35 : 2.6;   // small dots on the cell, not a green fog over it
  // mast cells (shown only in the immune shots, so nothing round and unexplained sits beside the needle earlier): alarm glow, granules, histamine
  const mcOn = id === 'pockets' || thin; MCM.forEach(m => m.visible = mcOn); MCN.forEach(m => m.visible = mcOn); GRAN.m.visible = mcOn;
  const alarm = ss(T.alarm, T.alarm + .5, t), rel = ss(T.release, T.release + 1.6, t); mcMat.emissiveIntensity = .4 * alarm * (1 - .3 * rel) + .15 * alarm * Math.sin(t * 9) ** 2;   // gentle: a stronger glow blew the cell out to white
  mcMat.opacity = .55 + .25 * alarm; mcMat.color.set('#d9b7d9').lerp(tmpC.set('#cf6f7e'), alarm);   // the cell firms up and flushes as it raises the alarm; the deeper colour keeps the glow from going white
  MC.forEach((c, i) => HALO.put(i, c, mcOn ? .2 * alarm * (.75 + .25 * Math.sin(t * 9 + i)) * (1 - .5 * rel) : 0)); HALO.done();
  GRAN.G.forEach((g, i) => { const c = MC[g.ci], k = g.out ? ss(T.release + g.d, T.release + 1.2 + g.d, t) : 0; tmpM.compose(c.clone().addScaledVector(g.dir, mix(g.r0, g.far, k)), tmpQ.identity(), V(1, 1, 1).multiplyScalar(1 - .5 * k)); GRAN.m.setMatrixAt(i, tmpM); });
  GRAN.m.instanceMatrix.needsUpdate = true;
  HIS.forEach((h, i) => { const q = hisPos(i, t); hisIn.put(i, q.p, q.a * .6); tmpM.compose(q.p, tmpQ.identity(), V(1, 1, 1).multiplyScalar(mcOn && q.a > .01 ? Math.min(1, q.a * 1.5) : 0)); HISM.setMatrixAt(i, tmpM); }); hisIn.done(); HISM.instanceMatrix.needsUpdate = true;
  NU.uFire.value = ss(T.sets, T.sets + .35, t) * (1 - ss(T.wound + .3, T.itIs + .6, t) * .6); NU.uT.value = t;
  return { pr, ax }; }

// ---------- cameras ----------
const dirN = (x, y, z) => V(x, y, z).normalize();
const C0 = { q: V(1.85, 1.4, 0), d: dirN(-.42, .22, .88), r: 14.5 };   // the first (and last) frame: a portrait from the front quarter, face and proboscis large
const FOLLOW = V(3.4, 1.3, 0);   // how far the camera swings to the right to meet the next mosquito, mm
// the needles face-on: from above the front of the sheath, so the fan spreads across the frame. back = how far up the needles we look (mm), turn = swing round them
const faceOn = (back, turn, r) => ({ q: U.clone().multiplyScalar(back), d: DORS.clone().applyAxisAngle(U, turn), r });
const mixCam = (a, b, k) => ({ q: a.q.clone().lerp(b.q, k), d: a.d.clone().lerp(b.d, k).normalize(), r: logMix(a.r, b.r, k) });
const hookCam = t => mixCam(mixCam(faceOn(.19, .28, 1.0), faceOn(.21, .1, 1.12), ss(T.what, T.is + .3, t)), faceOn(.17, -.22, .86), ss(T.bundle, T.her, t));
const logMix = (a, b, k) => Math.exp(mix(Math.log(a), Math.log(b), k));   // a, b > 0
function camera(t, S, st) {
  const k = S.k, e = ss(0, 1, k);
  let p, q, fov = 30;
  switch (S.id) {
    case 'perch': case 'bundle': case 'team': { const g = .1 * ss(0, T.six - .25, t) + .9 * ss(T.six - .25, T.six + .3, t), c = mixCam(C0, hookCam(t), g);   // slow drift, then the push to the needles on "six"; one unbroken move to the end of "team"
      q = c.q; p = q.clone().addScaledVector(c.d, c.r); break; }
    case 'bend': { const b = ss(S.a, S.a + .9, t);   // continuous pull-back from the end of the 'team' close-up
      const qB = V(.75, .8, 0).lerp(V(.6, .7, 0), k), dB = dirN(-.45, .16, .88).lerp(dirN(-.36, .14, .92), k).normalize();
      const c = mixCam(hookCam(T.her), { q: qB, d: dB, r: mix(7.2, 6.2, k) }, b); q = c.q; p = q.clone().addScaledVector(c.d, c.r); break; }
    case 'cutaway': { q = V(.0, .0, 0).lerp(V(-.03, -.04, 0), k); p = q.clone().addScaledVector(dirN(-.6, .2, .77).lerp(dirN(-.7, .22, .68), k).normalize(), mix(1.9, 1.6, k)); break; }   // from the front quarter, where the needles stand clear of the lip
    case 'teeth': { q = st.tip.clone().addScaledVector(U, 2.6); p = q.clone().addScaledVector(DORS.clone().negate().applyAxisAngle(U, mix(.3, -.12, k)), mix(10.5, 8.5, k)); break; }   // from behind the drinking needle: both saws in profile
    case 'inside': { const tp = st.tip; q = tp.clone(); p = q.clone().add(V(mix(4, 3, k), mix(1.5, 1, k), mix(10, 9, k))); break; }
    case 'angle': { const bp = place(0, 0, 26); q = bp.clone().add(V(-.5, -1.6, mix(-4, -7, e))); p = q.clone().addScaledVector(dirN(.75, .32, .58).lerp(dirN(.86, .3, .4), k), mix(20, 17, k)); break; }
    case 'spit': { const tp = hypoTip(t); q = tp.clone(); p = q.clone().addScaledVector(dirN(.55, .35, .76).lerp(dirN(.75, .28, .6), k), mix(10, 12.5, k)); break; }
    case 'search': { q = V(-17, -27, -2).lerp(V(-22, -32, 0), e); p = q.clone().addScaledVector(dirN(.62, .28, .73).lerp(dirN(.5, .26, .83), k), mix(44, 38, k)); break; }
    case 'vessel': { const tp = place(2, 0, 46); q = tp.clone().add(V(1.5, 2.5, 0)).lerp(tp.clone().add(V(.6, 1.6, 0)), e); p = q.clone().addScaledVector(dirN(.35, .3, .89).lerp(dirN(.5, .22, .84), k), mix(15, 11, k)); break; }
    // tasting: swing round to the front of the drinking needle, so both rows of nerve endings face us; one unbroken move through both shots
    case 'sensors': case 'taste': { const g = ss(T.some, T.sugar, t), h = ss(T.sugar, T.drinks, t); q = st.ax.at(st.pr.L - mix(4, .8, g), fr()).p; p = q.clone().addScaledVector(dirN(.1, .35, .93).lerp(DORS.clone().applyAxisAngle(U, .06), g).normalize(), mix(9, 10.5, g) + 1.2 * h - 1.6 * ss(T.together, T.drinks, t)); break; }
    case 'drink': { q = st.ax.at(st.pr.L - mix(.8, 8, e), fr()).p; p = q.clone().addScaledVector(DORS.clone().applyAxisAngle(U, mix(.06, .3, e)), mix(10.1, 12, e)); break; }   // goes on from the tasting view and climbs with the blood
    case 'belly': { q = V(2.4, 1.5, 0); p = q.clone().addScaledVector(dirN(-.22, .06, .92).lerp(dirN(-.13, .05, .92), k).normalize(), mix(19.6, 18.8, k)); break; }   // the whole feeding mosquito from the side, a little from the front, clear of the near foreleg: head, needles in the skin and the filling belly
    case 'collapse': { q = V(LTIP.x + .3, vesselY + .5, 0); p = q.clone().addScaledVector(dirN(-.66, .22, .72).lerp(dirN(-.58, .18, .8), k).normalize(), mix(12.5, 10.5, k)); break; }   // the needle's mouth in the middle of the vessel, the walls caving in on it
    case 'out': { q = V(-.05, -.1, 0).lerp(V(.08, .1, 0), e); p = q.clone().addScaledVector(dirN(-.55, .14, .82).lerp(dirN(-.62, .16, .77), k).normalize(), mix(3.1, 2.4, e)); break; }
    case 'itch': { q = V(0, .15, 0); p = q.clone().addScaledVector(dirN(.3, .26, .95).lerp(dirN(-.05, .13, .98), k), mix(14, 11.5, k)); break; }   // low from the side: the bump rises against the skyline
    case 'pockets': { q = V(-17, -26, -2).lerp(V(-17, -26, -2), k); p = q.clone().addScaledVector(dirN(.45, .45, .77).lerp(dirN(.55, .35, .76), k), mix(46, 36, k)); break; }
    // alarm / histamine look from the side where no nerve passes in front of the immune cell
    case 'alarm': { q = MC[0].clone(); p = q.clone().addScaledVector(dirN(-.69, .3, .65).lerp(dirN(-.55, .3, .78), k).normalize(), mix(6, 4.6, e)); break; }
    case 'histamine': { q = MC[0].clone(); p = q.clone().addScaledVector(dirN(-.55, .3, .78).lerp(dirN(-.6, .38, .7), k).normalize(), mix(4.6, 7, e)); break; }
    case 'nerves': { const n = ss(0, .4, k); q = MC[0].clone().lerp(V(-14.6, -20, -12), n); p = q.clone().addScaledVector(dirN(-.6, .38, .7).lerp(dirN(-.2, .3, .93), n).normalize(), mix(7, 15, n)); break; }
    case 'wound': { q = V(0, bumpAt(t) - .38, 0); p = q.clone().add(V(mix(.35, .2, k), mix(.45, .35, k), mix(4.6, 4.0, k))); break; }
    case 'loop': { // low grazing view while the bump rises ("your own body"), then a pull-back to the opening framing while she drifts in to land
      const b = ss(T.fighting, T.behind + .35, t), rLow = mix(11, 9.5, ss(S.a, T.fighting, t));
      const q0 = V(0, .2, 0), d0 = dirN(.25, .26, .94);   // away from the rim light's mirror direction, so no glare hides the red bump
      const h = ss(T.behind - .15, FADE[0], t) * (1 - ss(FADE[1], DUR - .05, t));   // to the right to meet her, then back with her as she settles: the bump leaves the frame before it clears
      q = q0.clone().lerp(C0.q, b).addScaledVector(FOLLOW, h); p = q.clone().addScaledVector(d0.clone().lerp(C0.d, b).normalize(), logMix(rLow, C0.r, b)); break; }
  }
  if (INSIDE.has(S.id)) p = q.clone().lerp(p, 2.2);          // inside: the frame is about 0.27 × distance wide
  look(p, q, 175, fov); return { p, q }; }

// ---------- draw ----------
function draw3D(t) {
  const S = shotAt(t), inside = INSIDE.has(S.id);
  SKU.uBump.value = bumpAt(t); SKU.uDimp.value = dimpAt(t); SKU.uRed.value = redAt(t); SKU.uPunct.value = t > T.outEnd ? ss(T.outEnd, T.outEnd + 1, t) * loopFade(t) : 0;
  if (inside) {
    const st = updateInside(t, S.id); st.tip = tipAt(t);
    const cm = camera(t, S, st); CLR.value = clearOf(S.id, cm.p.distanceTo(cm.q));
    IN.fog.density = { search: .006, pockets: .006, nerves: .008, angle: .008 }[S.id] || .011;
    headL.position.copy(cm.p); headL.target.position.copy(cm.q);
    // tasting has its own light: the tissue goes dark while the ingredients arrive, so the nerve endings can light up on "together"
    const dk = ['sensors', 'taste', 'drink'].includes(S.id) ? .8 * ss(T.sugar - .7, T.sugar + .2, t) * (1 - .8 * ss(T.drinks - .2, T.drinks + .7, t)) : 0;
    IN.background.copy(DAY).lerp(NIGHT, dk); IN.fog.color.copy(IN.background); inHemi.intensity = 1.5 * (1 - 1.05 * dk); inKey.intensity = 2.2 * (1 - .95 * dk); headL.intensity = S.id === 'teeth' ? 1.6 : .9 * (1 - .5 * dk); IN.environmentIntensity = 1 - 1.05 * dk;
    { const lim = (CLR.value + 1.2) ** 2, Z0 = new THREE.Matrix4().makeScale(0, 0, 0); let ch = false;   // remove whole epidermal cells near the camera instead of slicing them into rings
      for (let i = 0; i < EPI.P.length; i++) if (EPI.P[i].distanceToSquared(cm.p) < lim) { EPI.m.setMatrixAt(i, Z0); ch = true; } if (ch) EPI.m.instanceMatrix.needsUpdate = true; }
    STATE = { S, st, inside: true }; return IN; }
  CLR.value = 0; const ps = poseOut(t); const cut = CUT.has(S.id); CLIP.constant = cut ? CUTZ : 1000;
  MQ.visible = !(t >= T.soWhy && t < LAND - .1); [labium, labella, ...bOut.tubes, bOut.teeth].forEach(m => m.visible = MQ.visible);
  for (let i = 0; i < LEGS.length; i++) { const L = LEGS[i], vis = MQ.visible && !(cut && L.s > 0); [L.fem, L.tib, L.tar, L.cox, ...L.j].forEach(m => m.visible = vis); }
  cutFace.visible = cut; CUTU.uInfl.value = S.id === 'wound' ? .9 : 0;
  const wound = S.id === 'wound', up = wound ? bumpAt(t) * .85 : 0;   // what lies in the skin rises with the bump
  SKU.uDark.value = .55 * (t < T.the6 ? gutterAt(t) : 0);
  NERVE_OUT.forEach(m => { m.visible = wound; m.position.y = up; }); NU.uFire.value = wound ? .8 : 0; NU.uT.value = t;
  // the spit: along the needles while they are in, a soft round cloud once they are gone
  SAL.forEach((s, i) => { const p = salAt(s, t); salOut.put(i, !p ? V(0, 1e4, 0) : wound ? V(s.dir.x * .55 + s.drift.x, up - .32 + s.dir.y * .3, .006) : V(p.x * .01, p.y * .01, .006), p && cut ? (wound ? .16 : .7) : 0); }); salOut.done(); salOut.material.uniforms.size.value = wound ? .16 : .045;
  const cm = camera(t, S, ps);
  STATE = { S, ps, inside: false, cm }; return OUT; }

// ---------- labels ----------
const fade = (t, a, b, d = .15) => ss(a - .05, a + d, t) * (1 - ss(b - d, b + .05, t));
function overlay(t) {
  const S = STATE.S; if (!S) return; const id = S.id;
  // every label is fully gone about 0.1 s before its shot's cut; its leader ends on a real stylet / part in the current shot
  if (id === 'bundle' || id === 'team') label('SIX NEEDLES', 540, 330, 'center', null, '#ffe14d', fade(t, T.bundle, T.her - .15));   // no line: the name is for all six
  if (id === 'bend') { const a = fade(t, T.outer + .1, T.the6 - .15); if (a > 0) { const m = STATE.ps.lpts[72]; label('OUTER LIP', 860, 640, 'center', [m.x, m.y, m.z], '#ffffff', a); } }
  if (id === 'teeth') { const a = fade(t, T.teeth, T.now - .15); if (a > 0) label('TEETH', 250, 330, 'center', bIn.tip.toArray(), '#ffe14d', a); }
  if (id === 'spit') { const a = fade(t, T.spits + .15, T.finding - .15); if (a > 0) { const c = hypoTip(t, V(0, 0, 0), 2.6); label('SPIT', 760, 360, 'center', [c.x, c.y, c.z], '#7dffb4', a); } }
  if (id === 'vessel') { const a = fade(t, T.finds + .1, T.some - .15); if (a > 0) { label('BLOOD VESSEL', 540, 1210, 'center', [place(2, 0, 46).x - 2, vesselY - .4, 0], '#ff9a9a', a); } }
  if (id === 'sensors') { const a = fade(t, T.drinking, T.sugar - .1); if (a > 0) { const o = STATE.st.ax.at(STATE.st.pr.L - 5, fr()), c = o.p.clone().addScaledVector(o.N, STY[0].n + .6); label('DRINKING NEEDLE', 540, 300, 'center', [c.x, c.y, c.z], '#ffd08a', a); } }
  if (id === 'taste') { const anchor = k => CHEM[k].lead.toArray();
    // each name starts once its first particle has arrived beside the needle (0.5 s after its own start)
    label('SUGAR', 180, 560, 'center', anchor(0), '#ffffff', fade(t, CHEM[0].t0 + .5, T.drinks - .15));
    label('SALT', 890, 560, 'center', anchor(1), '#8fd4ff', fade(t, CHEM[1].t0 + .5, T.drinks - .15));
    label('BLOOD PARTS', 540, 1355, 'center', anchor(2), '#ffc040', fade(t, CHEM[2].t0 + .5, T.drinks - .15)); }
  if (id === 'pockets') { const a = fade(t, T.spit, T.yourImmune - .15); if (a > 0) { const p = V(0, 0, 0); let n = 0; for (let i = 0; i < 70; i++) { const q = salAt(SAL[i], t); if (q) { p.add(q); n++; } } if (n) p.multiplyScalar(1 / n); else p.copy(SAL[0].o);   // centre of the spit cloud
      label('SPIT', 760, 330, 'center', [p.x, p.y, p.z], '#7dffb4', a); } }
  if (id === 'alarm') { const a = fade(t, T.immune, T.cellsRelease - .15); if (a > 0) { const c = MC[0].clone().add(V(-.6, 1.1, .3)); label('IMMUNE CELL', 300, 330, 'center', [c.x, c.y, c.z], '#ffb070', a); } }
  if (id === 'histamine' || id === 'nerves') { const a = fade(t, T.histamine, T.theItch - .15); if (a > 0) { const c = hisPos(HISL, t).p; label('HISTAMINE', 300, 330, 'center', [c.x, c.y, c.z], '#ffd34a', a); } }
  if (id === 'nerves' || id === 'wound') { const a = fade(t, T.nerves2 - .15, T.itIs - .15); if (a > 0) {   // starts once the nerve is well inside the frame; carries into the cut face, where the same nerves are drawn
      const near = p => { const [x, y] = proj(p.x, p.y, p.z); return Math.hypot(x - 720, y - 760); };   // the point of the nerve that lies best in the frame
      const c = id === 'nerves' ? NERVE_PTS.reduce((b, p) => near(p) < near(b) ? p : b) : NERVE_LAB.clone().setY(NERVE_LAB.y + bumpAt(t) * .85); label('NERVES', 780, 330, 'center', [c.x, c.y, c.z], '#ffc21a', a); } }
}

// ---------- checks ----------
function selfCheck() { const out = [];
  const dV = t => { const p = tipAt(t); return Math.hypot(p.y - vesselY, p.z); };
  if (!(dV(T.finds + .5) < VES.r - .6)) out.push(`tip not inside the vessel at "finds" + .5 (distance ${dV(T.finds + .5).toFixed(2)})`);
  for (let t = T.bends; t < T.finds; t += .05) if (dV(t) < VES.r + 1.6) { out.push(`tip touches the vessel before "finds" at ${t.toFixed(2)}`); break; }
  if (probe(T.bends - .01).L > .01) out.push('needles enter before "bends"');
  if (Math.abs(probe(T.slide).L - 3) > 1) out.push('needles not just entering at "slide"');
  for (let t = T.bend; t < R1e; t += .02) if (probe(t).th > 90) { out.push(`bend over a right angle at ${t.toFixed(2)}`); break; }   // the wobble starts at "probing", after the bend
  if (probe(T.angleEnd + .1).th < 70) out.push('tip not bent at "angle"');
  if (salCount(T.spits - .05) > 0) out.push('saliva before "spits"');
  // the needle tips are above the skin before the cut
  { const t = T.soWhy - .15, clear = pullUp(t) - probe(t).L * .01; if (clear < .15) out.push(`needles not out of the skin before the cut (${clear.toFixed(2)} mm)`); }
  // sugar, salt and the other parts stay inside the vessel
  for (const ch of CHEM) for (const s of ch.seeds) for (let t = ch.t0; t < T.drinks + .8; t += .1) { const { p } = chemAt(ch, s, t); if (Math.hypot(p.y - vesselY, p.z) > VES.r - .3) { out.push(`particle outside the vessel at ${t.toFixed(2)}`); t = 1e9; } }
  // the bump and its redness (2.3 mm around) are out of the frame while they clear
  for (let t = FADE[0]; t <= FADE[1] + .01; t += .05) { camera(t, shotAt(t), {}); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, x = 2.3 * Math.cos(a), z = 2.3 * Math.sin(a), [sx, sy] = proj(x, skinY(x, z, t), z); if (sx > 0 && sx < 1080 && sy > 0 && sy < 1920) { out.push(`bump in frame while it clears at ${t.toFixed(2)} (x ${sx.toFixed(0)}, y ${sy.toFixed(0)})`); break; } } }
  return [...out, ...grows('bump', bumpAt, 0, T.behind + .9), ...grows('saliva', salCount, 0, DUR), ...grows('belly', t => t < T.soWhy ? bellyAt(t) : 99, T.drinks, T.soWhy - .01)]; }

run({ duration: DUR, draw3D, overlay, selfCheck,
  shots: SHOTS,
  events: [[.05, 'buzz', 'mosquito on the skin'], [T.bundle, 'shimmer', 'six needles revealed'], [T.slide, 'whoosh', 'needles slide in'], [T.teeth, 'tick', 'teeth cut'],
    [T.now, 'whoosh', 'inside the skin'], [T.spits, 'pop', 'spit cloud'], [T.finds + .1, 'pop', 'vessel pierced'], [T.tastes, 'shimmer', 'she tastes'],
    [T.together, 'chime', 'taste nerves fire'], [T.drinks, 'rise', 'blood flows up'], [T.collapse, 'rumble', 'vessel sags'], [T.pulls, 'whoosh', 'needles out'],
    [T.alarm, 'chime', 'mast cells alarm'], [T.release, 'shimmer', 'histamine'], [T.sets, 'tick', 'nerves fire'], [T.behind + .2, 'buzz', 'a mosquito comes into the frame to land again']],
  expect: [['SIX NEEDLES', T.bundle + .8], ['OUTER LIP', T.skin1 - .2], ['TEETH', T.cut], ['SPIT', T.stop], ['BLOOD VESSEL', T.tastes - .3], ['DRINKING NEEDLE', T.drinking + .6],
    ['SUGAR', T.salt + .3], ['SALT', T.parts], ['BLOOD PARTS', T.together], ['IMMUNE CELL', T.alarm], ['HISTAMINE', T.sets], ['NERVES', T.nerves2]] });
