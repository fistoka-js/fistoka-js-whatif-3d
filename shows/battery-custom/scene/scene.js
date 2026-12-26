// How does a battery light a bulb? — custom three.js scene. Every frame is a pure function of t.
// World units: 1 = 1 cm (circuit, thick wire). The marble pipe is an analogy model in its own units.
// Build facts (SOURCES.md):
// - AA alkaline layout: zinc powder gel in the centre, separator lining the hollow centre of the cathode, manganese dioxide
//   paste against the steel can; flat end negative, raised button positive (Wikipedia "Alkaline battery", opened 25 Dec 2026).
//   The page names no current collector, so none is modelled: electrons drain from the gel to the flat cap.
//   A plastic gasket is "usually added"; it is drawn only as the ring that keeps the flat cap off the can.
// - Bulb filament: a long coiled conductor inside a glass bulb (Penn State EGEE 102). Screw shell = one contact, tip = the other.
// - Outside the cell electrons go flat end -> wire -> bulb -> button (University of Washington, Ole Miss).
// - Drift about 0.02 cm/s in thick copper wire (Union University); the push travels at nearly light speed (HyperPhysics).
import { THREE, run, look, V, ss, mix, clamp, curve, rng, envMap, label, text, measure, circle, proj, at, atPhrase, END, grows, mk, tex, glowSprite, renderer, bloom, TAU, PI } from '/starter/stage.js';

// ---------------- word times (all from words.json) ----------------
const T = {
  loop1: at('loop'), really: at('really'),
  inside: at('Inside'), AA: at('AA'), likeThis: atPhrase('like this'), zinc: at('zinc'), mang: at('manganese'),
  close1: at('Close'), reacts: at('reacts'), elec1: at('electrons'),
  cannot: at('cannot'), leave: at('leave'), flat: at('flat'),
  they2: atPhrase('They flow'), bulb2: at('bulb', 2), back: at('back'), button: at('button'),
  meanwhile: at('Meanwhile'), charged: at('charged'), ions: at('ions'), complete: at('complete'),
  inBulb: atPhrase('In the bulb'), path: at('path'), coil: at('coil'), tungsten: at('tungsten'),
  resists: at('resists'), hot: at('hot'), glows: at('glows'),
  brk: at('Break'), anywhere: at('anywhere'), dark: at('dark'),
  inThick: atPhrase('In a thick'), copper: at('copper'), drift: at('drift'), fifth: at('fifth'),
  so: atPhrase('So why'), light2: at('light', 2), close2: at('close', 2),
  theWire: atPhrase('The wire is'), packed: at('packed'), likePipe: atPhrase('like a pipe'),
  push: at('Push'), pops: at('pops'), straight: at('straight'),
  that: atPhrase('That push'), travels: at('travels'), nearly: at('nearly'), each: at('each'),
  grab: at('Grab'), battery2: at('battery', 2), bulb6: at('bulb', 6), wires: at('wires'), close3: at('close', 3),
};
const DUR = +(END + 2.5).toFixed(2);

// ---------------- keyed tables: the main quantities ----------------
// loop state: 1 = closed. Opened by the lifted wire end (LIFT) or by the cut in the side wire (GAP).
// The wire end lifts off the flat end as the cell splits open ("like this"), so the bulb stays lit through "Inside an AA".
// For the ending it is already lifted when the picture cuts back on "Grab" (circuit hidden while it moves): no unexplained dimming.
const LIFT = t => clamp(ss(T.likeThis, T.likeThis + .7, t) - ss(T.close1, T.close1 + .3, t) + ss(T.grab - .8, T.grab - .2, t) - ss(T.close3, T.close3 + .35, t));
const GAP = t => clamp(ss(T.brk, T.brk + .55, t) - ss(T.close2, T.close2 + .35, t));
const OPEN = t => Math.max(LIFT(t), GAP(t));
const GLOW = t => 1 - ss(0, .15, OPEN(t));          // contact made = bulb lit at once; flow likewise
const LOOP_EXPECT = [[0, 1], [T.inside, 1], [T.likeThis + .8, 0], [T.grab, 0], [T.close1 + .4, 1], [T.dark, 0], [T.close2 + .4, 1], [T.wires, 0], [T.close3 + .5, 1], [DUR, 1]];
// coil heat inside the coil shot: dull while the path is shown, red on "hot", bright on "glows"
const HEATK = t => (t >= T.inBulb && t < T.brk) ? curve([[T.path, 1], [T.path + .7, .03], [T.hot, .03], [T.hot + .3, .45], [T.glows, .45], [T.glows + .35, 1]], t) : 1;
const HEAT = t => GLOW(t) * HEATK(t);
const CUT = t => ss(T.likeThis, T.likeThis + 1.1, t) * (1 - ss(T.inBulb + .6, T.inBulb + 1.6, t));   // battery cut open
const XRAY = t => ss(T.leave, T.leave + .6, t) * (1 - ss(T.grab, T.grab + .8, t));                  // see-through wires + electrons
const VDRIFT = .02;   // cm per second: "a fifth of a millimetre a second" (Union University: 0.02 cm/s)

// ---------------- scene, light, backdrop ----------------
const scene = new THREE.Scene(); scene.environment = envMap;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
scene.add(new THREE.HemisphereLight('#c9dcff', '#4a3524', .9));
const key = new THREE.DirectionalLight('#fff1dc', 2.6); key.position.set(-5, 8, 7); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -6, near: 1, far: 30 }); key.shadow.bias = -.0004; scene.add(key);
const rim = new THREE.DirectionalLight('#9cc4ff', 1.8); rim.position.set(4, 3, -6); scene.add(rim);
const fill = new THREE.DirectionalLight('#ffffff', .5); fill.position.set(6, 1, 5); scene.add(fill);
const R = rng(7);
{ // backdrop: soft cool-to-warm gradient room with out-of-focus lights
  const c = mk(2048, 1024), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 1024);
  l.addColorStop(0, '#a4b6d2'); l.addColorStop(.38, '#6f81a0'); l.addColorStop(.5, '#4d5a72'); l.addColorStop(.62, '#3a3530'); l.addColorStop(1, '#1e1a17');
  g.fillStyle = l; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 140; i++) { const x = R() * 2048, y = 300 + R() * 300, r = 10 + R() * 46, warm = R() < .6, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, warm ? 'rgba(255,214,150,.33)' : 'rgba(160,210,255,.28)'); gr.addColorStop(.75, warm ? 'rgba(255,214,150,.16)' : 'rgba(160,210,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(140, 64, 32), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide, depthWrite: false }));
  sky.position.set(30, 0, 0); scene.add(sky);
  // wooden bench top
  const w = mk(1024, 1024), wg = w.getContext('2d'); wg.fillStyle = '#6e4c33'; wg.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) { const y = R() * 1024, a = .05 + R() * .12; wg.strokeStyle = R() < .5 ? `rgba(40,22,10,${a})` : `rgba(190,140,95,${a})`; wg.lineWidth = 1 + R() * 4;
    wg.beginPath(); wg.moveTo(0, y); for (let x = 0; x <= 1024; x += 32) wg.lineTo(x, y + 6 * Math.sin(x / 140 + i) + 3 * Math.sin(x / 37 + i * 2)); wg.stroke(); }
  const wt = tex(w); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(10, 10);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: wt, roughness: .55, metalness: 0, envMapIntensity: .6 }));
  table.rotation.x = -PI / 2; table.position.set(30, -3.11, 0); table.receiveShadow = true; scene.add(table);
}

// ---------------- the AA cell (radius 0.725, height 5.05: AA proportions) ----------------
const RB = .725, YT = 2.525, YB = -2.525;
const circuit = new THREE.Group(); scene.add(circuit);
const backHalf = new THREE.Group(), frontHalf = new THREE.Group(); circuit.add(backHalf, frontHalf);
function wrapTex(withText) {
  const c = mk(1024, 2048), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 2048);
  l.addColorStop(0, '#2a62c4'); l.addColorStop(.5, '#174496'); l.addColorStop(1, '#0f2f70'); g.fillStyle = l; g.fillRect(0, 0, 1024, 2048);
  const s = g.createLinearGradient(0, 0, 0, 300); s.addColorStop(0, '#d6dbe3'); s.addColorStop(1, '#8c95a3'); g.fillStyle = s; g.fillRect(0, 0, 1024, 280);
  g.fillStyle = '#e2b84a'; g.fillRect(0, 280, 1024, 18); g.fillRect(0, 1880, 1024, 12);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${.02 + R() * .03})`; g.fillRect(0, 320 + R() * 1500, 1024, 2 + R() * 6); }
  if (withText) { g.font = '900 300px "Segoe UI", Arial'; g.textAlign = 'center'; g.fillStyle = '#f4f6fa'; g.fillText('AA', 512, 1180);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(262, 1260, 500, 10); }
  return tex(c); }
const jackF = new THREE.MeshPhysicalMaterial({ map: wrapTex(true), roughness: .32, metalness: .15, clearcoat: .8, clearcoatRoughness: .25 });
const jackB = new THREE.MeshPhysicalMaterial({ map: wrapTex(false), roughness: .32, metalness: .15, clearcoat: .8, clearcoatRoughness: .25 });
const steel = new THREE.MeshStandardMaterial({ color: '#c3c8cf', metalness: 1, roughness: .28, side: THREE.DoubleSide });
const nickel = new THREE.MeshStandardMaterial({ color: '#d0d3d8', metalness: 1, roughness: .22, side: THREE.DoubleSide });
const plastic = new THREE.MeshStandardMaterial({ color: '#2c2c31', metalness: 0, roughness: .6, side: THREE.DoubleSide });
const topProf = [[0, 2.625], [.24, 2.625], [.268, 2.612], [.27, 2.54], [.3, YT], [.64, YT], [.7, 2.51], [RB, 2.488]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
const botSteel = [[RB, -2.47], [.705, -2.5], [.645, -2.515]].map(([x, y]) => new THREE.Vector2(x, y));
const botGask = [[.645, -2.515], [.585, -2.522]].map(([x, y]) => new THREE.Vector2(x, y));
const botCap = [[.585, -2.525], [.5, -2.528], [0, -2.528]].map(([x, y]) => new THREE.Vector2(x, y));
const halfParts = (front) => { const a = front ? -PI / 2 : PI / 2, grp = front ? frontHalf : backHalf, mats = [];
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, front ? mat.clone() : mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); if (front) mats.push(m.material); return m; };
  const jk = add(new THREE.CylinderGeometry(RB, RB, 2.488 + 2.47, 96, 1, true, a, PI), front ? jackF : jackB); jk.position.y = (2.488 - 2.47) / 2;
  add(new THREE.LatheGeometry(topProf, 96, a, PI), steel);   // lathe angle is measured from +z like the cylinder
  add(new THREE.LatheGeometry(botSteel, 96, a, PI), steel);
  add(new THREE.LatheGeometry(botGask, 96, a, PI), plastic);
  add(new THREE.LatheGeometry(botCap, 96, a, PI), nickel);
  return mats; };
halfParts(false); const frontMats = halfParts(true);
// cut face: the layers seen when the cell is sliced lengthways
const FX = x => (x + RB) / (2 * RB) * 512, FH = 2.63 - -2.53, FY = y => (2.63 - y) / FH * 1824;
const faceTex = (() => { const c = mk(512, 1824), g = c.getContext('2d'), r = rng(11);
  const box = (x0, x1, y0, y1, col) => { g.fillStyle = col; g.fillRect(FX(x0), FY(y1), FX(x1) - FX(x0), FY(y0) - FY(y1)); };
  const both = (a, b, y0, y1, col) => { box(-b, -a, y0, y1, col); box(a, b, y0, y1, col); };
  const grains = (x0, x1, y0, y1, n, cols, s0, s1) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.beginPath(); g.arc(mix(FX(x0), FX(x1), r()), mix(FY(y1), FY(y0), r()), mix(s0, s1, r()), 0, TAU); g.fill(); } };
  both(.70, RB, -2.47, 2.488, '#1d4fa8');
  both(.675, .70, -2.50, YT, '#a7adb5'); box(-.70, .70, 2.50, YT, '#a7adb5'); both(.25, .27, YT, 2.625, '#b9bec4'); box(-.27, .27, 2.605, 2.625, '#c4c8ce'); box(-.25, .25, YT, 2.605, '#14161a');
  // manganese dioxide + carbon paste
  both(.43, .675, -2.33, 2.50, '#222224'); box(-.43, .43, 2.40, 2.50, '#222224');
  for (const s of [-1, 1]) grains(s < 0 ? -.675 : .43, s < 0 ? -.43 : .675, -2.33, 2.5, 5200, ['#2f2f33', '#161617', '#3b3a3f', '#0c0c0d'], .8, 2.6);
  grains(-.43, .43, 2.40, 2.5, 500, ['#2f2f33', '#161617', '#3b3a3f'], .8, 2.4);
  // separator
  both(.405, .43, -2.33, 2.40, '#ece6d2'); box(-.43, .43, 2.375, 2.40, '#ece6d2');
  g.strokeStyle = 'rgba(150,140,110,.35)'; g.lineWidth = 1; for (let i = 0; i < 260; i++) { const s = r() < .5 ? -1 : 1, x = FX(s * mix(.405, .43, r())), y = r() * FY(-2.33); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 4, y + 6 + r() * 14); g.stroke(); }
  // zinc powder gel
  box(-.405, .405, -2.45, 2.375, '#868c93');
  grains(-.405, .405, -2.45, 2.375, 9000, ['#b9bfc6', '#6d7279', '#d8dde2', '#959ba2', '#5b6066'], .7, 2.2);
  // gasket ring and flat cap
  both(.405, .70, -2.45, -2.33, '#38383e'); both(.585, .675, -2.525, -2.45, '#38383e'); box(-.585, .585, -2.528, -2.45, '#c6cad0'); both(.675, .70, -2.525, -2.50, '#a7adb5');
  return tex(c); })();
const face = new THREE.Mesh(new THREE.PlaneGeometry(2 * RB, FH), new THREE.MeshStandardMaterial({ map: faceTex, bumpMap: faceTex, bumpScale: 1.2, roughness: .72, metalness: .12, alphaTest: .5 }));
face.position.set(0, (2.63 + -2.53) / 2, .0015); backHalf.add(face);
const sepMat = new THREE.MeshBasicMaterial({ color: '#ff6040', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.032, 2.73 + 2.33), sepMat); m.position.set(s * .4175, (2.40 - 2.33) / 2, .004); backHalf.add(m); }

// ---------------- bulb (miniature screw bulb: tip contact, insulator, screw shell, glass, coiled filament) ----------------
const COIL = { x0: .18, x1: -.18, y: 4.15, r: .028, turns: 16 };
const helix = s => V(mix(COIL.x0, COIL.x1, s), COIL.y + COIL.r * Math.cos(TAU * COIL.turns * s), COIL.r * Math.sin(TAU * COIL.turns * s));
class Helix extends THREE.Curve { getPoint(s, o = new THREE.Vector3()) { return o.copy(helix(s)); } }
const bulb = new THREE.Group(); circuit.add(bulb);
const tip = new THREE.Mesh(new THREE.LatheGeometry([[0, 2.895], [.1, 2.9], [.14, 2.93], [.15, 2.955]].map(([x, y]) => new THREE.Vector2(x, y)), 48), new THREE.MeshStandardMaterial({ color: '#c9c2b0', metalness: 1, roughness: .35 }));
const insul = new THREE.Mesh(new THREE.CylinderGeometry(.31, .3, .13, 48), new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: .15, clearcoat: 1 })); insul.position.y = 3.015;
const shellPts = []; for (let i = 0; i <= 120; i++) { const y = mix(3.08, 3.66, i / 120); shellPts.push(new THREE.Vector2(.465 + .022 * Math.sin((y - 3.08) / .11 * TAU), y)); }
const shell = new THREE.Mesh(new THREE.LatheGeometry(shellPts, 64), new THREE.MeshStandardMaterial({ color: '#d8d0bd', metalness: 1, roughness: .25 }));
const glassPts = [new THREE.Vector2(.4, 3.6), new THREE.Vector2(.41, 3.7)]; for (let i = 0; i <= 40; i++) { const a = mix(-.73, PI / 2, i / 40); glassPts.push(new THREE.Vector2(Math.max(.001, .55 * Math.cos(a)), 4.12 + .55 * Math.sin(a))); }
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, metalness: 0, transparent: true, opacity: .2, clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
const glass = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 64), glassMat); glass.renderOrder = 5;
// glass stem (pinch): the two leads are sealed through it, so it is a clear, faint mound wide enough to hold them (leads at x = ±0.12-0.13)
const stemMat = new THREE.MeshPhysicalMaterial({ color: '#f2f7ff', roughness: .04, metalness: 0, transparent: true, opacity: .1, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide });
const stem = new THREE.Mesh(new THREE.LatheGeometry([[.205, 3.6], [.2, 3.67], [.172, 3.77], [.158, 3.83], [.13, 3.868], [.07, 3.882], [.001, 3.885]].map(([x, y]) => new THREE.Vector2(x, y)), 48), stemMat); stem.renderOrder = 4;
const coilMat = new THREE.MeshStandardMaterial({ color: '#57534e', metalness: .8, roughness: .4, emissive: new THREE.Color(0, 0, 0) });
const coil = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 900, .006, 6), coilMat);
const leadMat = new THREE.MeshStandardMaterial({ color: '#8d8a86', metalness: 1, roughness: .35 });
const LEAD_R = [V(.12, 3.6, 0), V(.13, 3.9, 0), V(.18, 4.15, 0)], LEAD_L = [V(-.18, 4.15, 0), V(-.13, 3.9, 0), V(-.12, 3.6, 0)];
for (const L of [LEAD_R, LEAD_L]) bulb.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), 40, .008, 6), leadMat));
for (const m of [tip, insul, shell]) { m.castShadow = true; m.receiveShadow = true; }
bulb.add(tip, insul, shell, stem, coil, glass);
const glowMat = new THREE.SpriteMaterial({ map: glowSprite, color: '#ffc27a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
const glow = new THREE.Sprite(glowMat); glow.position.set(0, COIL.y, 0); glow.renderOrder = 9; bulb.add(glow);
const bulbLight = new THREE.PointLight('#ffbb66', 0, 40, 1.6); bulbLight.position.set(0, COIL.y, .2); circuit.add(bulbLight);

// ---------------- wires ----------------
// side wire (red): from under the flat end, along the bench, up the side, to the bulb's screw shell
const B_PTS = [[0, -2.535], [0, -2.74], [.18, -2.97], [.8, -3.045], [1.7, -2.99], [2.15, -2.62], [2.26, -1.5], [2.26, .5], [2.23, 2.4], [2.05, 3.25], [1.6, 3.55], [1.0, 3.56], [.49, 3.42]].map(([x, y]) => V(x, y, 0));
const curveB = new THREE.CatmullRomCurve3(B_PTS, false, 'centripetal');
// short wire (black): from the bulb's tip contact out to the side and onto the raised button
const A_PTS = [[-.03, 2.9], [-.35, 2.87], [-.72, 2.8], [-.8, 2.7], [-.55, 2.66], [-.15, 2.67]].map(([x, y]) => V(x, y, 0));
const curveA = new THREE.CatmullRomCurve3(A_PTS, false, 'centripetal');
const UM = .5;   // where the side wire is cut on "Break"
const wireBPos = (u, L, M) => { const p = curveB.getPointAt(clamp(u)).clone();
  if (L > 0 && u < .2) { const k = (1 - u / .2) ** 2 * L; p.x += .95 * k; p.y += .3 * k; p.z += .75 * k; }   // end clearly off the cap, out in front
  if (M > 0) { const d = u - UM, k = Math.exp(-((d / .06) ** 2)) * M; p.x += .3 * k; p.y += .22 * k * Math.sign(d); p.z += .1 * k; }
  return p; };
const copperMat = new THREE.MeshStandardMaterial({ color: '#e08a50', metalness: 1, roughness: .28 });
const redMat = new THREE.MeshPhysicalMaterial({ color: '#c8262b', roughness: .35, clearcoat: .6, transparent: true });
const blackMat = new THREE.MeshPhysicalMaterial({ color: '#202024', roughness: .35, clearcoat: .6, transparent: true });
const wireBGroup = new THREE.Group(); circuit.add(wireBGroup);
let wireKey = '';
const tubeOf = (fn, u0, u1, r, n = 120) => { const pts = []; for (let i = 0; i <= 60; i++) pts.push(fn(mix(u0, u1, i / 60))); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 12); };
function buildWireB(L, M) { const k = L.toFixed(3) + '/' + M.toFixed(3); if (k === wireKey) return; wireKey = k;
  for (const c of [...wireBGroup.children]) { c.geometry.dispose(); wireBGroup.remove(c); }
  const fn = u => wireBPos(u, L, M), g = .03 * M, ranges = M > .001 ? [[0, UM - g], [UM + g, 1]] : [[0, 1]];
  for (const [u0, u1] of ranges) { const e0 = u0 === 0 ? .014 : .004, e1 = u1 === 1 ? .012 : .004;
    const core = new THREE.Mesh(tubeOf(fn, u0, u1, .024), copperMat), ins = new THREE.Mesh(tubeOf(fn, u0 + e0, u1 - e1, .055), redMat);
    core.castShadow = ins.castShadow = true; wireBGroup.add(core, ins); } }
{ const fn = u => curveA.getPointAt(u); const core = new THREE.Mesh(tubeOf(fn, 0, 1, .024, 60), copperMat), ins = new THREE.Mesh(tubeOf(fn, .1, .9, .055, 60), blackMat); core.castShadow = ins.castShadow = true; circuit.add(core, ins); }

// ---------------- the electron path: gel -> flat cap -> side wire -> screw shell -> lead -> coil -> lead -> tip -> short wire -> button ----------------
const poly = pts => { const c = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) c.add(new THREE.LineCurve3(pts[i - 1], pts[i])); return c; };
const intCurve = poly([V(0, 2.25, .03), V(0, -2.42, .03), V(0, -2.56, 0)]);
const bulbPts = [V(.47, 3.42, 0), V(.2, 3.42, 0), ...LEAD_R]; for (let i = 1; i <= 400; i++) bulbPts.push(helix(i / 400)); bulbPts.push(...LEAD_L.slice(1), V(-.05, 3.2, 0), V(-.03, 2.9, 0));
const bulbCurve = poly(bulbPts), endCurve = poly([V(-.15, 2.67, 0), V(-.02, 2.61, 0)]);
const SEGS = [{ c: intCurve, n: 240 }, { c: curveB, n: 600 }, { c: bulbCurve, n: 1600 }, { c: curveA, n: 120 }, { c: endCurve, n: 10 }];
const segPos = (si, u, L, M) => si === 1 ? wireBPos(u, L, M) : SEGS[si].c.getPointAt(clamp(u));
const inCoil = p => Math.abs(p.x) < COIL.x0 - .002 && Math.abs(p.y - COIL.y) < .04;
const S_seg = [], S_u = [], S_a = [], S_w = []; { let a = 0, w = 0, prev = null;
  SEGS.forEach((s, si) => { for (let j = si ? 1 : 0; j <= s.n; j++) { const u = j / s.n, p = segPos(si, u, 0, 0); if (prev) { const d = p.distanceTo(prev); a += d; w += d * (inCoil(p) ? 3 : 1); } prev = p; S_seg.push(si); S_u.push(u); S_a.push(a); S_w.push(w); } }); }
const A_TOT = S_a.at(-1), W_TOT = S_w.at(-1);
const segStartA = si => S_a[S_seg.indexOf(si)];
const A_INT = segStartA(1), A_BULB = segStartA(2), A_WIREA = segStartA(3);
const find = (arr, v) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= v) lo = m; else hi = m; } return lo; };
// position at weighted coordinate (or arc) w; returns [pos, arc, hiddenByGap]
const pathAt = (arr, v, L, M) => { const i = find(arr, v), j = Math.min(i + 1, arr.length - 1), k = arr[j] > arr[i] ? (v - arr[i]) / (arr[j] - arr[i]) : 0;
  const si = S_seg[j], u = S_seg[i] === si ? mix(S_u[i], S_u[j], k) : S_u[j] * k, arc = mix(S_a[i], S_a[j], k);
  return [segPos(si, u, L, M), arc, si === 1 && Math.abs(u - UM) < .035 * M]; };
// flow phase: integral of the flow (= the glow: contact made or not)
const PH = (() => { const a = [0]; for (let i = 1; i <= Math.ceil(DUR * 60) + 2; i++) a.push(a[i - 1] + GLOW((i - .5) / 60) / 60); return a; })();
const phase = t => { const x = clamp(t, 0, DUR) * 60, i = Math.floor(x); return mix(PH[i], PH[i + 1] ?? PH[i], x - i); };
const FRONT = t => t < T.leave ? 0 : curve([[T.leave, 0], [T.flat + .6, A_INT], [T.they2, A_INT + .3], [T.bulb2, A_BULB], [T.button, A_WIREA + .3], [T.button + .6, A_TOT]], t);

const eMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.45, 1.5, 3.2) });
const sph = new THREE.SphereGeometry(1, 12, 8), M4 = new THREE.Matrix4();
const NE = 360, eMesh = new THREE.InstancedMesh(sph, eMat, NE); eMesh.frustumCulled = false; circuit.add(eMesh);
const NG = 70, gMesh = new THREE.InstancedMesh(sph, eMat.clone(), NG); gMesh.frustumCulled = false; circuit.add(gMesh);
const gelHome = Array.from({ length: NG }, () => [mix(-.37, .37, R()), mix(-2.15, 2.2, R()), R()]);
// the electron the ELECTRONS label points at: early to appear, mid-gel (y about -1.0), so it stays well inside the frame while the camera moves down
const EL = gelHome.reduce((b, [x, y, r], i) => { const s = (Math.abs(y + 1.0) < .2 ? 0 : 10) + r + .3 * Math.abs(x); return s < b[1] ? [i, s] : b; }, [0, 1e9])[0];
const ionMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.0, .25) });
const NI = 160, iMesh = new THREE.InstancedMesh(sph, ionMat, NI); iMesh.frustumCulled = false; circuit.add(iMesh);
const ionHome = Array.from({ length: NI }, (_, i) => [i % 2 ? 1 : -1, mix(-2.1, 2.25, R()), R() * TAU, 1.2 + R() * 1.6]);
// zinc reacting: twinkles on the gel
const NS = 70, spGeo = new THREE.BufferGeometry(), spPos = new Float32Array(NS * 3), spCol = new Float32Array(NS * 3), spPh = [];
for (let i = 0; i < NS; i++) { spPos.set([mix(-.38, .38, R()), mix(-2.1, 2.2, R()), .035], i * 3); spPh.push([R() * TAU, 3 + R() * 5]); }
spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ size: .16, map: glowSprite, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); circuit.add(sparks);
// "loop" trace: a warm light running round the outside path
const trace = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffe2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); circuit.add(s); return s; });
const TRACES = [[T.loop1, 1.3], [T.complete, 1.3], [END + .25, 1.6]];

// ---------------- thick copper wire, cut open (in its own corner of the world) ----------------
const W0 = V(30, 0, 0), thick = new THREE.Group(); thick.position.copy(W0); scene.add(thick);
const thickFront = new THREE.Group(); thick.add(thickFront);
const copperFace = (() => { const c = mk(2048, 160), g = c.getContext('2d'); g.fillStyle = '#c8733d'; g.fillRect(0, 0, 2048, 160);
  for (let i = 0; i < 900; i++) { g.fillStyle = R() < .5 ? `rgba(255,190,140,${R() * .18})` : `rgba(90,35,10,${R() * .16})`; g.fillRect(R() * 2048, R() * 160, 30 + R() * 300, 1 + R() * 2); }
  return tex(c); })();
const tCopper = new THREE.MeshStandardMaterial({ color: '#ffc49a', map: copperFace, metalness: .45, roughness: .4, emissive: '#3a1a08' });
const tIns = new THREE.MeshPhysicalMaterial({ color: '#c8262b', roughness: .4, clearcoat: .5 });
const tInsFace = new THREE.MeshStandardMaterial({ color: '#e04a44', roughness: .7 });
const halfCyl = (r, a, mat, open, grp) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3, 64, 1, open, a, PI), mat); m.rotation.z = PI / 2; grp.add(m); return m; };
halfCyl(.1, PI / 2, tCopper, false, thick); halfCyl(.13, PI / 2, tIns, true, thick);
{ const f = new THREE.Mesh(new THREE.PlaneGeometry(3, .2), tCopper); thick.add(f); for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(3, .03), tInsFace); st.position.set(0, s * .115, 0); thick.add(st); } }
const tFrontMats = [tCopper.clone(), tIns.clone()]; halfCyl(.1, -PI / 2, tFrontMats[0], false, thickFront); halfCyl(.13, -PI / 2, tFrontMats[1], true, thickFront);
const NT = 2600, tMat = new THREE.MeshBasicMaterial({ color: '#ffffff' }), tMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), tMat, NT); tMesh.frustumCulled = false; thick.add(tMesh);
const tCol = new THREE.Color(.45, 1.5, 3.2); for (let i = 0; i < NT; i++) tMesh.setColorAt(i, tCol);   // per-electron colour: they flare as the push passes
const thickHome = Array.from({ length: NT }, () => [mix(-1.5, 1.5, R()), mix(-.093, .093, R()), R() * TAU, 3 + R() * 4]);
thickHome[0] = [-.01 - VDRIFT * (T.fifth - T.inThick), .012, 0, 4];   // the marked electron: at the left end of the bar on "fifth"
const thickX = (i, t) => { const [x0] = thickHome[i]; let x = x0 + VDRIFT * (t - T.inThick); x = ((x + 1.5) % 3 + 3) % 3 - 1.5; return x; };
// the push: a bright front with a fading tail racing along the wire (+x, the electrons' way), again and again, while every electron keeps its slow drift
const pulseTex = (() => { const c = mk(8, 256), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#000000'); l.addColorStop(.05, '#ffffff'); l.addColorStop(.25, '#3a5a80'); l.addColorStop(1, '#000000'); g.fillStyle = l; g.fillRect(0, 0, 8, 256); return tex(c); })();   // canvas top = uv v 1 = cylinder top = the +x end = the front
const pulseMat = new THREE.MeshBasicMaterial({ map: pulseTex, color: new THREE.Color(1.5, 2.2, 3.0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const PULSE_LEN = .4, pulse = new THREE.Mesh(new THREE.CylinderGeometry(.108, .108, PULSE_LEN, 48, 1, true), pulseMat); pulse.rotation.z = -PI / 2; thick.add(pulse);   // -PI/2: local +y (top, uv v 1) points to +x
const PULSE_T = .75, PULSE_RUN = .45;   // one pass every 0.75 s, each pass crosses the whole piece of wire in 0.45 s
// the camera sees only about x -0.1 .. 0.7 of the wire, so each pass is swept from just left of the view to just past it (> P_X1: pass over)
const P_X0 = -.2, P_X1 = 1.4, pulseFront = (t) => { const q = ((t - T.travels) % PULSE_T + PULSE_T) % PULSE_T; return P_X0 + (P_X1 - P_X0) * q / PULSE_RUN; };
const PULSE_ON = t => shotAt(t) === 'light-speed' && t >= T.travels ? ss(T.travels, T.travels + .1, t) * (1 - ss(T.grab - .25, T.grab - .05, t)) : 0;

// ---------------- pipe full of marbles (analogy model) ----------------
const MP = V(60, 0, 0), pipeG = new THREE.Group(); pipeG.position.copy(MP); pipeG.rotation.z = -.45; scene.add(pipeG);
const MR = .4, PH2 = 2.4;   // marble radius, half pipe length: 6 marbles fit exactly
pipeG.add(new THREE.Mesh(new THREE.CylinderGeometry(MR + .07, MR + .07, 2 * PH2, 64, 1, true), new THREE.MeshPhysicalMaterial({ color: '#eaf4ff', roughness: .04, transparent: true, opacity: .22, clearcoat: 1, envMapIntensity: 2.5, side: THREE.DoubleSide, depthWrite: false })));
for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(MR + .07, .03, 12, 64), new THREE.MeshPhysicalMaterial({ color: '#dfefff', roughness: .1, transparent: true, opacity: .6 })); ring.rotation.x = PI / 2; ring.position.y = s * PH2; pipeG.add(ring); }
const marbles = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(MR, 48, 32), new THREE.MeshPhysicalMaterial({ color: '#cfefff', metalness: .55, roughness: .18, clearcoat: 1, envMapIntensity: 1.6, emissive: new THREE.Color(0, 0, 0), transparent: true })); m.castShadow = true; pipeG.add(m); return m; });
const C1 = () => T.push + .7, C2 = () => T.straight + .45;
const SHIFT = t => ss(C1(), C1() + .35, t) + ss(C2(), C2() + .35, t);
const rowY = (k, s) => PH2 - MR - (k + s) * 2 * MR;

// ---------------- camera, shots ----------------
// each cut lands on the frame where the caption turns to its sentence (stage.js shows a caption group from its first word's start - 0.04 s)
const CAP = w => +(w - .04).toFixed(3);
const SHOTS = [['outside', 0], ['cut-open', CAP(T.inside)], ['zinc-react', CAP(T.close1)], ['flow', CAP(T.they2)], ['ions', CAP(T.meanwhile)], ['coil', CAP(T.inBulb)], ['break', CAP(T.brk)],
  ['copper', CAP(T.inThick)], ['question', CAP(T.so)], ['packed', CAP(T.theWire)], ['marbles', CAP(T.likePipe)], ['light-speed', CAP(T.that)], ['ending', CAP(T.grab)]];
const shotAt = t => { let s = SHOTS[0][0]; for (const [id, t0] of SHOTS) if (t >= t0) s = id; return s; };
const baseCam = t => { const ph = .2 * Math.sin(TAU * t / DUR), d = 22, tg = [.75, .78, 0]; return [[tg[0] + d * Math.sin(ph), tg[1] + 2.2, d * Math.cos(ph)], tg]; };
const CAM = {
  'cut-open': [[T.inside, [1.4, 1.0, 15.0], [.1, .3, 0]], [T.close1, [-.5, .6, 13.2], [0, .1, 0]]],
  'zinc-react': [[T.close1, [2.4, -.3, 14.0], [.2, .1, 0]], [T.elec1, [1.2, 0, 9.0], [0, -.1, 0]], [T.cannot + .2, [1.0, -.4, 5.6], [.15, -.6, 0]], [T.leave, [.9, -1.2, 6.0], [.05, -1.3, 0]], [T.they2, [1.0, -2.0, 5.8], [.05, -2.0, 0]]],
  flow: [[T.they2, [2.6, -1.7, 8.5], [.6, -2.0, 0]], [T.bulb2, [2.8, 2.6, 9.0], [.7, 2.6, 0]], [T.button, [1.4, 3.0, 6.8], [.1, 2.9, 0]], [T.meanwhile, [1.3, 3.0, 6.6], [.1, 2.9, 0]]],
  ions: [[T.meanwhile, [.75, .75, 2.2], [.43, .55, 0]], [T.complete, [.7, .65, 1.9], [.43, .55, 0]], [T.complete + 1.0, [1.6, 1.8, 19], [.75, .9, 0]], [T.inBulb, [1.9, 1.9, 19.5], [.75, .9, 0]]],
  coil: [[T.inBulb, [.9, 4.5, 4.0], [0, 3.9, 0]], [T.path, [.7, 4.35, 3.4], [0, 3.95, 0]], [T.coil + .3, [.15, 4.25, 1.6], [0, 4.12, 0]], [T.hot, [.05, 4.2, 1.45], [0, 4.12, 0]], [T.brk, [-.1, 4.2, 1.5], [0, 4.12, 0]]],
  break: [[T.brk, [2.6, 1.6, 19.5], [.9, .8, 0]], [T.anywhere + .8, [2.3, 1.6, 19], [.9, .8, 0]], [T.dark, [1.38, 3.63, 9.0], [.6, 3.4, 0]], [T.inThick, [1.2, 3.7, 8.6], [.5, 3.45, 0]]],   // framed high: the AA lettering stays below the frame, not cut by it beside the caption
  copper: [[T.inThick, [30.6, .55, 1.9], [30, 0, 0]], [T.drift, [30.25, .2, .9], [30, 0, 0]], [T.drift + .8, [30.04, .03, .34], [30, 0, 0]], [T.so, [30.03, .03, .32], [30.003, 0, 0]]],
  question: [[T.so, [3.0, 1.6, 18.5], [1.1, 1.1, 0]], [T.light2, [2.7, 1.7, 16.8], [1.1, 1.1, 0]], [T.theWire, [2.6, 1.7, 16.3], [1.1, 1.1, 0]]],
  packed: [[T.theWire, [30.15, .1, .55], [30.05, 0, 0]], [T.packed + .6, [29.3, .7, 2.2], [30.3, 0, 0]], [T.likePipe, [29.2, .75, 2.4], [30.3, 0, 0]]],
  marbles: [[T.likePipe, [61.0, .4, 16.5], [60, .2, 0]], [T.that, [59.4, .2, 15.5], [60, .1, 0]]],
  'light-speed': [[T.that, [29.0, .8, 2.6], [30.3, 0, 0]], [T.each, [29.6, .35, 1.3], [30.26, .01, 0]], [T.grab, [29.65, .32, 1.2], [30.26, .01, 0]]],
};
const camAt = (K, t) => { const c = i => curve(K.map(k => [k[0], k[1][i]]), t), d = i => curve(K.map(k => [k[0], k[2][i]]), t); return [[c(0), c(1), c(2)], [d(0), d(1), d(2)]]; };
const pulseAt = (t0, t) => ss(t0, t0 + .25, t) * (1 - ss(t0 + .7, t0 + 1.2, t));

// ---------------- per frame ----------------
const tmp = V(0, 0, 0);
function draw3D(t) {
  const shot = shotAt(t), [cp, ct] = CAM[shot] ? camAt(CAM[shot], t) : baseCam(t);
  look(V(...cp), V(...ct));
  circuit.visible = !['copper', 'packed', 'marbles', 'light-speed'].includes(shot);
  thick.visible = ['copper', 'packed', 'light-speed'].includes(shot);
  pipeG.visible = shot === 'marbles';
  const L = LIFT(t), M = GAP(t), G = GLOW(t), H = HEAT(t), X = XRAY(t), C = CUT(t);
  buildWireB(L, M);
  // the cell opens
  frontHalf.position.set(-2.6 * C, .05 * C, .5 * C); frontHalf.rotation.y = .35 * C; frontHalf.visible = C < .98;
  const fo = 1 - ss(.35, .9, C); for (const m of frontMats) { m.opacity = fo; m.transparent = fo < 1; m.depthWrite = fo > .5; }
  sepMat.opacity = .85 * Math.sin(PI * clamp((t - T.cannot) / 1.1)) * (t > T.cannot ? 1 : 0);
  // highlights for the ending ("Grab a battery, a bulb and two wires")
  const hb = pulseAt(T.battery2, t), hw = pulseAt(T.wires, t), hl = pulseAt(T.bulb6, t);
  jackF.emissive.setRGB(.10 * hb, .22 * hb, .5 * hb); jackB.emissive.copy(jackF.emissive);
  for (const m of [redMat, blackMat]) { m.opacity = 1 - .72 * X; m.depthWrite = X < .05; }
  redMat.emissive.setRGB(.5 * hw, .06 * hw, .05 * hw); blackMat.emissive.setRGB(.25 * hw, .25 * hw, .3 * hw);
  glassMat.opacity = (.2 + .25 * hl) * (1 - .8 * (shot === 'coil' ? ss(T.inBulb, T.coil, t) : 0)); glassMat.emissive = glassMat.emissive || new THREE.Color(); glassMat.emissive.setRGB(.25 * hl, .3 * hl, .4 * hl);
  // the glass stem goes see-through with the bulb glass as the camera enters the coil shot (up close it would only read as a pale blur)
  const stemK = shot === 'coil' ? ss(T.inBulb, T.inBulb + .7, t) : 0; stemMat.opacity = .1 * (1 - stemK); stem.visible = stemK < .99;
  // coil heat
  coilMat.emissive.setRGB(4 * H ** 1.6, 2.6 * H ** 2.2, 1.2 * H ** 3);
  const small = shot === 'coil' ? ss(T.inBulb, T.coil + .3, t) : 0;
  glowMat.opacity = .85 * H ** 1.5 * (1 - .75 * small); glow.scale.setScalar(mix(2.6, .3, small) * (.5 + .5 * H));
  bloom.strength = shot === 'coil' ? .25 : .35;
  bulbLight.intensity = 9 * H * (1 - .95 * small);
  // electrons on the path
  const ph = phase(t) * 1.1, front = FRONT(t), eR = shot === 'coil' ? mix(.032, .0045, ss(T.path + .2, T.coil + .3, t)) : .032;
  const jit = shot === 'coil' ? ss(T.resists, T.resists + .4, t) : 0;
  // loop open = current stopped: the electrons stay in the metal but stop and dim; in the filament they almost fade out
  const OP = OPEN(t), eDim = mix(1, .28, OP), coilDim = mix(1, .25, OP); eMat.color.setRGB(.45 * eDim, 1.5 * eDim, 3.2 * eDim);
  for (let i = 0; i < NE; i++) { const w = ((i / NE * W_TOT + ph) % W_TOT + W_TOT) % W_TOT, [p, a, hid] = pathAt(S_w, w, L, M);
    let s = eR * X * ss(front, front - .25, a) * ss(0, .2, a) * ss(A_TOT, A_TOT - .2, a) * (hid ? 0 : 1);
    if (Math.abs(p.x) < .25 && p.y > 3.7) s *= coilDim;   // filament and its leads inside the glass
    if (jit && inCoil(p)) { p.x += .006 * jit * Math.sin(37 * t + i * 1.7); p.y += .006 * jit * Math.sin(31 * t + i * 2.3); }
    M4.makeScale(s, s, s); M4.setPosition(p); eMesh.setMatrixAt(i, M4); }
  eMesh.instanceMatrix.needsUpdate = true;
  // electrons in the gel: appear, bounce off the separator, drain to the flat end
  for (let i = 0; i < NG; i++) { const [x0, y0, r] = gelHome[i], appear = ss(T.elec1 + r * .5, T.elec1 + r * .5 + .25, t);
    const b = Math.sin(PI * clamp((t - T.cannot - r * .25) / .9)), side = Math.sign(x0) || 1; let x = mix(x0, side * .385, .9 * b * (t > T.cannot ? 1 : 0)), y = y0 + .01 * Math.sin(5 * t + i);
    const k = ss(T.leave + r * .4, T.leave + r * .4 + .9, t); x = mix(x, 0, k); y = mix(y, Math.min(y, -1.5 + y * .3), k);
    const s = .032 * appear * (1 - ss(.55, 1, k)); M4.makeScale(s, s, s); M4.setPosition(x, y, .03); gMesh.setMatrixAt(i, M4); }
  gMesh.instanceMatrix.needsUpdate = true;
  // ions crossing the separator sideways, both ways (no particular ion or direction is claimed)
  const ia = ss(T.charged, T.charged + .6, t) * (1 - ss(T.inBulb, T.inBulb + .3, t));
  for (let i = 0; i < NI; i++) { const [side, y0, p0, f] = ionHome[i], x = side * (.4175 + .075 * Math.sin(f * t + p0)), s = .016 * ia;
    M4.makeScale(s, s, s); M4.setPosition(x, y0 + .02 * Math.sin(.7 * f * t + i), .03); iMesh.setMatrixAt(i, M4); }
  iMesh.instanceMatrix.needsUpdate = true;
  const sa = ss(T.reacts, T.reacts + .3, t) * (1 - ss(T.leave + .5, T.leave + 1.2, t));
  for (let i = 0; i < NS; i++) { const [p0, f] = spPh[i], v = sa * Math.max(0, Math.sin(f * t + p0)) ** 3; spCol.set([v * 1.0, v * 1.1, v * 1.3], i * 3); }
  spGeo.attributes.color.needsUpdate = true;
  // loop trace
  let tk = -1, tl = 1; for (const [t0, d] of TRACES) if (t >= t0 && t <= t0 + d) { tk = (t - t0) / d; tl = d; }
  trace.forEach((s, j) => { const k = tk - j * .025, on = tk >= 0 && k > 0 && k < 1; if (!on) { s.visible = false; return; }
    const [p] = pathAt(S_a, mix(A_INT, A_TOT - .05, k), L, M); s.visible = true; s.position.copy(p); s.scale.setScalar(.42 * (1 - j / 12)); s.material.opacity = Math.sin(PI * k) * (1 - j / 10); });
  // thick wire
  if (thick.visible) { const k9 = ss(T.inThick, T.inThick + .8, t); thickFront.position.z = 1.2 * k9; thickFront.visible = k9 < .98;
    for (const m of tFrontMats) { m.transparent = true; m.opacity = 1 - ss(.3, .9, k9); m.depthWrite = k9 < .5; }
    const xf = pulseFront(t), fl = 1 + 1.2 * pulseAt(T.packed, t), pOn = PULSE_ON(t) * ss(P_X0, P_X0 + .15, xf) * (1 - ss(P_X1 - .4, P_X1, xf));
    const vis = ss(.4, .9, k9);
    for (let i = 0; i < NT; i++) { const [, y0, p0, f] = thickHome[i], x = thickX(i, t), j = i ? .0012 : .0003, s = .0022 * vis * ss(1.5, 1.42, Math.abs(x));
      M4.makeScale(s, s, s); M4.setPosition(x + j * Math.sin(f * t + p0), y0 + j * Math.sin(1.3 * f * t + 2 * p0), .004); tMesh.setMatrixAt(i, M4);
      const d = x - xf, b = fl + (pOn > 0 ? pOn * (d < 0 ? 1.6 * Math.exp(d / .18) : 2.4 * Math.exp(-((d / .03) ** 2))) : 0);   // flare at the front, glow in the tail; position unchanged
      tCol.setRGB(.45 * b, 1.5 * b, 3.2 * b); tMesh.setColorAt(i, tCol); }
    tMesh.instanceMatrix.needsUpdate = true; tMesh.instanceColor.needsUpdate = true;
    // the push: a bright front with a tail sweeps the wire; only the glow travels, the electrons stay where they drift
    pulse.position.x = xf - PULSE_LEN / 2; pulse.visible = pOn > 0;
    pulseMat.opacity = .55 * pOn; }
  // marbles: push one in, one pops out at once
  if (pipeG.visible) { const s = SHIFT(t);
    marbles.forEach((m, n) => { const k = n - 2; let y = rowY(k, s), op = 1, fl = 0;
      if (k === -1 && t < C1()) { y = mix(PH2 + 1.4, rowY(-1, 0), ss(T.push, C1(), t)); op = ss(T.push - .2, T.push + .3, t); }
      if (k === -2) { y = t < C2() ? mix(PH2 + 1.4, rowY(-2, 1), ss(T.straight, C2(), t)) : y; op = ss(T.straight - .2, T.straight + .3, t); }
      if (k === 5) { y = rowY(5, Math.min(s, 1)) - 1.2 * Math.max(0, t - T.pops) ** 2; op = 1 - ss(T.pops + .3, T.pops + .9, t); }
      if (k === 4) { const tp = C2() + .35; y = rowY(4, Math.min(s, 2)) - 1.2 * Math.max(0, t - tp) ** 2; op = 1 - ss(tp + .3, tp + .9, t); }
      for (const c of [C1(), C2()]) fl += Math.exp(-(((t - c - .05 * (k + 2)) / .09) ** 2));
      m.position.set(0, y, 0); m.material.opacity = op; m.visible = op > .01; m.material.emissive.setRGB(.2 * fl, .9 * fl, 1.6 * fl); }); }
  return scene;
}

// ---------------- words on screen ----------------
const fw = (t, a, b) => ss(a, a + .2, t) * (1 - ss(b - .2, b, t));
function overlay(t) {
  const shot = shotAt(t);
  if (shot === 'cut-open') {
    label('AA', 120, 520, 'left', [-RB, 1.3, 0], '#ffffff', fw(t, T.AA, T.zinc - .05));
    label('ZINC', 110, 760, 'left', [-.18, .7, .02], '#dfe6ee', fw(t, T.zinc, T.close1 - .02));
    label('MANGANESE DIOXIDE', 540, 1330, 'center', [.56, -.9, .02], '#ffd27a', fw(t, T.mang, T.close1 - .02));
  }
  if (shot === 'zinc-react') {
    const g = new THREE.Vector3(); gMesh.getMatrixAt(EL, M4); g.setFromMatrixPosition(M4);
    label('ELECTRONS', 110, 330, 'left', [g.x, g.y, .03], '#7fe3ff', fw(t, T.elec1, T.leave - .1));
    label('FLAT END', 640, 1330, 'center', [0, -2.53, .2], '#ffffff', fw(t, T.flat, T.they2 + .7));
  }
  if (shot === 'flow') label('FLAT END', 640, 1330, 'center', [0, -2.53, .2], '#ffffff', fw(t, T.flat, T.they2 + .7));
  if (shot === 'flow') label('BUTTON', 700, 1300, 'center', [.05, 2.63, .15], '#ffffff', fw(t, T.back, T.meanwhile - .02));
  if (shot === 'ions') label('IONS', 540, 330, 'center', [.45, .62, .03], '#ffb060', fw(t, T.ions, T.complete + .35));   // gone before the pull-back brings the bulb up behind it
  if (shot === 'coil') label('TUNGSTEN', 540, 330, 'center', [.06, COIL.y + .03, .02], '#ffe08a', fw(t, T.tungsten, T.hot - .1));
  if (shot === 'break') { const a = fw(t, T.anywhere, T.anywhere + 1.0); /* gone before the push-in to the dark bulb carries them off the frame */ for (const p of [curveA.getPointAt(.45), curveB.getPointAt(.86)]) { const [x, y] = proj(p.x, p.y, p.z); circle(x, y, 70, '#ffffff', a, 5, [14, 10]); } }
  if (shot === 'copper') {
    label('COPPER', 540, 330, 'center', [30, .05, .01], '#ffc79a', fw(t, T.copper, T.drift + .6));
    const a = fw(t, T.fifth, T.so - .02), [x0] = proj(30 - .01, -.022, .004), [x1, y] = proj(30 + .01, -.022, .004);
    measure(x0, x1, y, '1/5 mm', a);
    const ex = thickX(0, t), [cx, cy] = proj(30 + ex, .012, .004); circle(cx, cy, 34, '#ffe14d', a, 5);
  }
  if (shot === 'light-speed') {
    text('NEARLY LIGHT SPEED', 540, 290, 72, '#ffffff', 'center', fw(t, T.nearly, T.grab - .1));
    const [cx, cy] = proj(30 + thickX(0, t), .012, .004); circle(cx, cy, 38, '#ffe14d', fw(t, T.each, T.grab - .1), 5);
  }
}

// ---------------- checks ----------------
function selfCheck() {
  const out = [];
  for (const [t, want] of LOOP_EXPECT) { const g = GLOW(Math.min(t, DUR)); if (Math.abs(g - want) > .02) out.push(`loop at ${t.toFixed(2)} s should be ${want ? 'closed' : 'open'}, glow ${g.toFixed(2)}`); }
  if (OPEN(T.close1 - .1) < .9) out.push('loop must be open just before "Close"');
  if (GAP(T.dark) < .99 || GLOW(T.dark) > .01) out.push('bulb must be dark on "dark"');
  if (XRAY(0) || XRAY(DUR) || CUT(0) || CUT(DUR) || LIFT(DUR) || GAP(DUR)) out.push('last frame differs from first');
  if (HEAT(T.glows + .4) < .99) out.push('coil must glow fully on "glows"');
  if (HEAT(T.hot - .05) > .15) out.push('coil must be dull before "hot"');
  if (FRONT(T.button + .6) < A_TOT - 1e-6) out.push('electron front must reach the button');
  if (Math.abs(thickX(0, T.fifth + 1) - thickX(0, T.fifth) - .02) > 1e-9) out.push('marked electron must drift 0.02 cm in 1 s');
  out.push(...grows('cut opening', CUT, T.likeThis, T.inBulb), ...grows('electron front', FRONT, T.leave, T.button + .6), ...grows('coil heat', HEAT, T.hot, T.brk - .02));
  if (gelHome[EL][1] < -1.2 || gelHome[EL][1] > -.8) out.push('ELECTRONS label must point at a mid-gel electron');
  if (PULSE_ON(T.nearly) < .99 || PULSE_ON(T.each + .3) < .99 || PULSE_ON(T.grab + .1) > 0) out.push('the push must race along the wire from "travels" to "Grab"');
  if (Math.abs(thickX(0, T.grab) - thickX(0, T.travels) - VDRIFT * (T.grab - T.travels)) > 1e-9) out.push('the marked electron must only drift while the push runs');
  if (Math.abs(DUR - (END + 2.5)) > .01) out.push('duration must be END + 2.5');
  return out;
}

run({
  duration: DUR, draw3D, overlay, selfCheck,
  shots: SHOTS,
  events: [[.1, 'shimmer', 'lit bulb'], [T.loop1, 'rise', 'light runs round the loop'], [T.really, 'tick', 'wire lifts off'], [T.likeThis, 'whoosh', 'cell splits open'],
    [T.zinc, 'pop', 'zinc label'], [T.mang, 'pop', 'paste label'], [T.close1, 'tick', 'loop closes'], [T.reacts, 'shimmer', 'zinc reacts'], [T.elec1, 'pop', 'electrons appear'],
    [T.cannot, 'thud', 'blocked at the separator'], [T.they2, 'whoosh', 'flow shot'], [T.button, 'tick', 'into the button'], [T.charged, 'shimmer', 'ions'],
    [T.inBulb, 'whoosh', 'into the bulb'], [T.glows, 'rise', 'coil glows'], [T.brk, 'thud', 'loop breaks'], [T.inThick, 'whoosh', 'into a copper wire'], [T.drift, 'purr', 'electrons drift'],
    [T.close2, 'tick', 'loop closes'], [T.likePipe, 'whoosh', 'pipe of marbles'], [T.push + .7, 'tick', 'marble pushed in'], [T.pops, 'pop', 'marble pops out'],
    [T.that, 'whoosh', 'back to the wire'], [T.nearly, 'buzz', 'push runs the wire'], [T.close3, 'tick', 'loop closes'], [END + .25, 'chime', 'light runs round the loop']],
  expect: [['AA', T.AA + .6], ['ZINC', T.zinc + .6], ['MANGANESE DIOXIDE', T.mang + .6], ['ELECTRONS', T.elec1 + .6], ['FLAT END', T.flat + .4], ['BUTTON', T.button],
    ['IONS', T.ions + .6], ['TUNGSTEN', T.tungsten + .6], ['COPPER', T.copper + .6], ['1/5 mm', T.fifth + .8], ['NEARLY LIGHT SPEED', T.nearly + .8]],
});
