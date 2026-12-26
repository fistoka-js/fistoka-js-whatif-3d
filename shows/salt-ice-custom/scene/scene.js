// Why does salt melt ice? One world: a frozen stone doorstep -> its ice glaze cut open -> the molecules at the ice surface
// -> back out to the step at night -> a gritting lorry -> the same doorstep (loop).
// Facts on screen come only from script.txt. Structure notes (see SOURCES.md / direction.md):
// - Ice Ih: oxygens on puckered hexagonal rings, every molecule hydrogen-bonded to four neighbours; seen along the c axis the
//   oxygens form a honeycomb (direction.md: LSBU "Hexagonal ice"; SOURCES.md: Wikipedia "Phases of ice", search results).
//   Built as the wurtzite-type oxygen net; hydrogens obey the ice rules (two on each oxygen, one on each O-O bond).
//   Lattice sizes a = 4.52 A, c = 7.36 A, O-H 0.96 A are standard textbook values used only for geometry; nothing on screen.
// - Water molecule: bent, H-O-H about 105 deg (arXiv "Snow Crystals": free molecule 104.5 deg).
// - Rock salt crystal: cube of alternating Na+ and Cl-, each touching six of the other kind, Na+ drawn smaller than Cl-
//   (LibreTexts "Structure: Rock Salt (NaCl)"). A 3x3x3 block, so the centre ion has all six neighbours.
// - Ions never enter the ice lattice (Physics Van 1598: ice is "an almost perfect array of pure water molecules").
// - Same rate of leaving, fewer joining once ions are present (Scientific American, Pelton: detachment unaffected, attachment decreased).
// - The gritting lorry spreads from a spinner at its rear.
import { THREE, run, look, V, ss, mix, clamp, rng, envMap, label, text, arrow, proj, at, end, atPhrase, END, grows, mk, tex, glowSprite, renderer, TAU, PI, W, H } from '/starter/stage.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------- times, all from the spoken words ----------------
const T = {
  fall: at('salt'), icy: at('icy'), saltThere: atPhrase('the salt is there'), slip: at('slipping'),
  closer: at('look'), thin: atPhrase('thin film'), film: at('film'), liquid: at('liquid'),
  molStart: atPhrase('water molecules are'), swap: at('swapping'), brk: at('break'), lock1: at('lock'), zero: at('zero'), pace: at('pace'), nothing: at('nothing'),
  grain: atPhrase('a grain of salt'), lands: at('lands'), dissolves: at('dissolves'), splits: at('splits'), sodium: at('sodium'), chloride: at('chloride'),
  pull: at('pull'), way: atPhrase('get in the way'),
  still: atPhrase('molecules still'), fewer: at('fewer'), lock2: at('lock', 2), turns: atPhrase('so the ice'), turnsW: at('turns'), salty1: atPhrase('salty water'),
  little: atPhrase('a little salt'), melts: atPhrase('melts a little'), weak: at('weak'),
  night: atPhrase('but on a'), bitter: at('bitterly'), nightW: at('night'), stop: atPhrase('stop working'),
  cmp: atPhrase('salty water freezes'), freezes: at('freezes'), lower: at('lower'),
  once: at('once'), ground: at('ground'), nine: at('nine'), rock: atPhrase('rock salt'), vlittle: atPhrase('very little'),
  below: at('below'), m21: at('twenty-one'), saltiest: at('saltiest'), solid: at('solid'),
  roads: atPhrase('so some roads'), other: atPhrase('other salts'), deeper: at('deeper'),
  kq: atPhrase('what else'), kitchen: at('kitchen'),
};
const DUR = +(END + 2.5).toFixed(2);
const SHOTS = [['doorstep', 0], ['ice-film-cutaway', T.closer], ['molecules-swap', T.molStart], ['salt-grain-splits', T.grain],
  ['fewer-lock-on', T.still], ['melting-stops', T.little], ['night-step', T.night], ['freeze-compare', T.cmp],
  ['minus-nine-ground', T.once], ['minus-21-solid', T.below], ['gritter-lorry', T.roads], ['loop-doorstep', T.kq]];
const shotOf = t => { let k = 0; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i][1]) k = i; return k; };
const win = (t, a, b, fi = .35, fo = .3) => ss(a, a + fi, t) * (1 - ss(b - fo, b, t));
const lerpV = (a, b, k) => a.clone().lerp(b, k);

// ---------------- key quantities (checked in selfCheck) ----------------
const LEAVE_DT = .8;                          // one highlighted molecule breaks free every 0.8 s, before and after the salt
const MELT_DEPTH = 3.9;                       // A: the lattice edge retreats by one bilayer while salty water forms
const meltDepth = t => MELT_DEPTH * ss(T.turnsW, T.melts + .6, t);   // on "turns": the top bilayer dissolves, done by "melts a little"
const dipK = t => t < T.night ? ss(T.night - .33, T.night, t) : 1 - ss(T.night, T.night + .45, t);   // dip through dark at the night cut
const frostAmt = t => mix(.04, .62, ss(T.bitter, T.stop + .3, t)) + .12 * ss(T.lower, T.nine, t) + .1 * ss(T.below, T.solid, t);   // frost spreads from "bitterly cold", thickens all night
const pudBFrozen = t => .3 * ss(T.lower, T.once - .1, t) + .7 * ss(T.saltiest, T.solid + .25, t);   // salty puddle: a little at "lower", solid at "solid"
const pudAFrozen = t => ss(T.cmp + .15, T.freezes + .9, t);                                        // plain water freezes first
const haloGrow = t => .35 * ss(T.rock, T.vlittle, t);                                              // rock salt melts very little
const wetOp = t => 1 - ss(END + .4, DUR - .2, t);                                                  // wet patch dries in the tail, so the loop matches
const downLen = t => 150 * (1 - .5 * ss(T.fewer, T.fewer + .6, t) + .5 * ss(T.weak, T.weak + .8, t)); // LOCK ON arrow: halved on "fewer", back on "weak"

// ---------------- canvas textures ----------------
const gaussR = r => () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
function stoneCanvas(n, seed) { const c = mk(n, n), g = c.getContext('2d'), r = rng(seed); g.fillStyle = '#8b8377'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 70; i++) { const x = r() * n, y = r() * n, rad = n * (.04 + .14 * r()), gr = g.createRadialGradient(x, y, 0, x, y, rad), l = r() < .5;
    gr.addColorStop(0, l ? 'rgba(178,168,150,.35)' : 'rgba(66,60,54,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); }
  for (let i = 0; i < n * n / 16; i++) { const v = r(), s = 1 + r() * 2.4;
    g.fillStyle = v < .35 ? `rgba(38,34,32,${.3 + .5 * r()})` : v < .7 ? `rgba(206,198,186,${.3 + .5 * r()})` : `rgba(150,118,92,${.2 + .4 * r()})`; g.fillRect(r() * n, r() * n, s, s); }
  return c; }
function brickCanvas() { const n = 1024, c = mk(n, n), g = c.getContext('2d'), r = rng(5); g.fillStyle = '#b4ab9e'; g.fillRect(0, 0, n, n);
  const bw = n / 8, bh = n / 24;
  for (let row = 0; row < 24; row++) { const off = row % 2 ? bw / 2 : 0; for (let x = -bw; x < n + bw; x += bw) {
    g.fillStyle = `hsl(${8 + r() * 14},${42 + r() * 20}%,${27 + r() * 14}%)`; g.fillRect(x + off + 5, row * bh + 5, bw - 10, bh - 10);
    for (let k = 0; k < 50; k++) { g.fillStyle = r() < .5 ? `rgba(0,0,0,${r() * .25})` : `rgba(255,220,190,${r() * .12})`; g.fillRect(x + off + 5 + r() * (bw - 12), row * bh + 5 + r() * (bh - 12), 2 + r() * 4, 2 + r() * 3); } } }
  return c; }
function normalFromHeight(n, seed, blobs, amp, rmax = 40) { const h = new Float32Array(n * n), r = rng(seed);
  for (let b = 0; b < blobs; b++) { const cx = r() * n, cy = r() * n, rad = 3 + r() * rmax, a = (r() - .5) * 2, R = Math.ceil(rad * 2);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = (x * x + y * y) / (rad * rad); if (d > 4) continue;
      const xx = (((cx + x) | 0) % n + n) % n, yy = (((cy + y) | 0) % n + n) % n; h[yy * n + xx] += a * Math.exp(-d * 1.5); } }
  const c = mk(n, n), g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (h[y * n + (x + 1) % n] - h[y * n + (x - 1 + n) % n]) * amp, dy = (h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x]) * amp, l = Math.hypot(dx, dy, 1), i = 4 * (y * n + x);
    im.data[i] = (-dx / l * .5 + .5) * 255; im.data[i + 1] = (-dy / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c; }
function blobCanvas(n, seed, blur) { const c = mk(n, n), g = c.getContext('2d'), r = rng(seed), p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
  g.filter = `blur(${blur}px)`; g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU, rr = n * .36 * (1 + .12 * Math.sin(3 * a + p1) + .07 * Math.sin(5 * a + p2) + .04 * Math.sin(9 * a + p3)); g.lineTo(n / 2 + rr * Math.cos(a), n / 2 + rr * Math.sin(a)); }
  g.fill(); return c; }
// frost: colour map + growth map (bright = grows first); mode 'field' (all over) or 'rim' (from a puddle's edge inward)
function frostCanvases(n, seed, mode) { const c = mk(n, n), g = c.getContext('2d'), a = mk(n, n), ga = a.getContext('2d'), r = rng(seed);
  g.fillStyle = '#d9e8f4'; g.fillRect(0, 0, n, n); ga.fillStyle = '#000'; ga.fillRect(0, 0, n, n);
  if (mode === 'field') for (let i = 0; i < 260; i++) { const x = r() * n, y = r() * n, rad = n * (.02 + .07 * r()), v = 40 + r() * 150 | 0, gr = ga.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${v},${v},${v},1)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); ga.fillStyle = gr; ga.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); }
  else { const m = blobCanvas(n, seed + 1, 2), gr = ga.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n * .42); gr.addColorStop(0, '#0d0d0d'); gr.addColorStop(1, '#a0a0a0');
    ga.fillStyle = gr; ga.fillRect(0, 0, n, n); ga.globalCompositeOperation = 'destination-in'; ga.drawImage(m, 0, 0); ga.globalCompositeOperation = 'source-over'; }
  const branch = (x, y, ang, len, w, depth, order) => { const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    g.strokeStyle = `rgba(255,255,255,${.55 + .45 * r()})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    const v = clamp(1 - order) * 230 + 25 | 0; ga.strokeStyle = `rgb(${v},${v},${v})`; ga.lineWidth = w + 3; ga.beginPath(); ga.moveTo(x, y); ga.lineTo(x2, y2); ga.stroke();
    if (depth <= 0) return; const no = order + len / (n * .8);
    branch(x2, y2, ang + (r() - .5) * .35, len * .82, w * .82, depth - 1, no);
    for (const sgn of [1, -1]) if (r() < .7) branch(x2, y2, ang + sgn * (1.0 + .2 * r()), len * .45, w * .7, depth - 3, no); };
  if (mode === 'field') for (let i = 0; i < 45; i++) branch(r() * n, r() * n, r() * TAU, n * (.02 + .03 * r()), 2.2, 6, r() * .5);
  else for (let i = 0; i < 40; i++) { const an = i / 40 * TAU + r() * .1, rr = n * .34; branch(n / 2 + rr * Math.cos(an), n / 2 + rr * Math.sin(an), an + PI + (r() - .5) * .5, n * .03, 2.4, 7, 0); }
  if (mode !== 'field') { ga.globalCompositeOperation = 'destination-in'; ga.drawImage(blobCanvas(n, seed + 1, 2), 0, 0); ga.globalCompositeOperation = 'source-over'; }
  return [c, a]; }
const wrapT = (t, rx = 1, ry = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const frostMat = (cv, opacity = .9) => new THREE.MeshStandardMaterial({ map: tex(cv[0]), alphaMap: tex(cv[1], false), transparent: true, opacity, alphaTest: .9, roughness: .75, color: '#f2f8ff', depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const setFrost = (mesh, amount, top = .9) => { mesh.visible = amount > .01; mesh.material.alphaTest = mix(top * .995, .03, clamp(amount)); };

// =====================================================================================
// STEP WORLD (1 unit = 1 cm): stone step 110 x 18 x 36 cm, ice glaze, brick wall, front door, snow.
// =====================================================================================
const step = new THREE.Scene(); step.environment = envMap;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const stoneC = stoneCanvas(1024, 3);
const stoneMat = new THREE.MeshStandardMaterial({ map: wrapT(tex(stoneC), 2.5, 1), bumpMap: wrapT(tex(stoneC, false), 2.5, 1), bumpScale: 1.2, roughness: .9, color: '#9a9184' });
const tread = new THREE.Mesh(new RoundedBoxGeometry(110, 18, 36, 3, 1.5), stoneMat); tread.position.set(0, -9, 0); tread.castShadow = tread.receiveShadow = true; step.add(tread);
const sill = new THREE.Mesh(new RoundedBoxGeometry(100, 3, 9, 2, .6), stoneMat); sill.position.set(0, 1.5, -22.5); sill.receiveShadow = true; step.add(sill);
// brick wall with the door opening (UVs = cm, one texture = 8 bricks = 180 cm)
{ const sh = new THREE.Shape(); sh.moveTo(-220, -18); sh.lineTo(220, -18); sh.lineTo(220, 320); sh.lineTo(-220, 320); sh.lineTo(-220, -18);
  const hole = new THREE.Path(); hole.moveTo(-50, 0); hole.lineTo(50, 0); hole.lineTo(50, 210); hole.lineTo(-50, 210); hole.lineTo(-50, 0); sh.holes.push(hole);
  const bc = brickCanvas(), bm = wrapT(tex(bc), 1 / 180, 1 / 180), bb = wrapT(tex(bc, false), 1 / 180, 1 / 180);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ map: bm, bumpMap: bb, bumpScale: 2, roughness: .92 })); wall.position.z = -18; wall.receiveShadow = true; step.add(wall);
  const plaster = new THREE.MeshStandardMaterial({ color: '#d9d2c4', roughness: .8 });
  for (const sx of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(4, 210, 9), plaster); j.position.set(sx * 50, 105, -22.5); j.receiveShadow = true; step.add(j); }
  const paint = new THREE.MeshPhysicalMaterial({ color: '#1d4b58', roughness: .42, clearcoat: .5, clearcoatRoughness: .3 });
  const door = new THREE.Group(); door.position.set(0, 3, -27);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(96, 207, 4), paint); slab.position.y = 103.5; door.add(slab);
  for (const [x, y, w, h] of [[-22, 60, 36, 70], [22, 60, 36, 70], [-22, 150, 36, 80], [22, 150, 36, 80]]) { const p = new THREE.Mesh(new RoundedBoxGeometry(w, h, 1.6, 2, .6), paint); p.position.set(x, y, 2.4); door.add(p); }
  const brass = new THREE.MeshPhysicalMaterial({ color: '#e0b860', metalness: .85, roughness: .38, envMapIntensity: 2.5 });
  const kick = new THREE.Mesh(new RoundedBoxGeometry(88, 20, .6, 2, .25), brass); kick.position.set(0, 12, 2.3); door.add(kick);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), brass); knob.position.set(38, 100, 5); door.add(knob);
  const plate = new THREE.Mesh(new RoundedBoxGeometry(30, 7, .8, 2, .3), brass); plate.position.set(0, 112, 2.6); door.add(plate);
  door.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); step.add(door);
}
// snow on the ground and heaped at the ends of the step
const snowNormal = wrapT(tex(normalFromHeight(256, 41, 300, 2.5, 20), false), 6, 6);
const snowMat = new THREE.MeshStandardMaterial({ color: '#eef3fa', roughness: .95, normalMap: snowNormal });
{ const gnd = new THREE.Mesh(new THREE.PlaneGeometry(500, 300, 1, 1), snowMat); gnd.rotation.x = -PI / 2; gnd.position.set(0, -18, 160); gnd.receiveShadow = true; step.add(gnd);
  const r = rng(55), sg = new THREE.SphereGeometry(1, 24, 16);
  for (const sx of [-1, 1]) for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(sg, snowMat); const s = 5 + r() * 9; m.scale.set(s * 1.3, s * .7, s); m.position.set(sx * (58 + r() * 16), -16 + r() * 16 + (i < 5 ? 10 : 0), -14 + r() * 34); m.castShadow = m.receiveShadow = true; step.add(m); }
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(sg, snowMat); const s = 6 + r() * 10; m.scale.set(s * 1.6, s * .45, s); m.position.set(-90 + r() * 180, -18, 22 + r() * 40); m.receiveShadow = true; step.add(m); } }
// ice glaze on the tread: clear, lumpy where meltwater refroze, thinning to nothing at the edges
const glazeH = (x, z) => { let h = .12; for (const b of GB) h += b[3] * Math.exp(-((x - b[0]) ** 2 + (z - b[1]) ** 2) / (b[2] * b[2])); return Math.min(.42, h) * ss(0, 3, 52 - Math.abs(x)) * ss(0, 2.5, 16.5 - Math.abs(z)) + .05; };
const GB = (() => { const r = rng(21); return Array.from({ length: 70 }, () => [(r() - .5) * 104, (r() - .5) * 33, 2 + r() * 7, r() * .22]); })();
const iceNormal = wrapT(tex(normalFromHeight(512, 9, 500, 3), false), 3, 1);
const glazeMat = new THREE.MeshPhysicalMaterial({ color: '#d6efff', roughness: .04, transparent: true, opacity: .2, clearcoat: 1, clearcoatRoughness: .02, normalMap: iceNormal, normalScale: new THREE.Vector2(.8, .8), envMapIntensity: 3.5 });
{ const gg = new THREE.PlaneGeometry(104, 33, 208, 66); gg.rotateX(-PI / 2); const p = gg.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, glazeH(p.getX(i), p.getZ(i))); gg.computeVertexNormals();
  const glaze = new THREE.Mesh(gg, glazeMat); glaze.receiveShadow = true; step.add(glaze);
  const r = rng(61), icMat = glazeMat.clone(); icMat.opacity = .75;   // icicles hang from the front edge
  for (let i = 0; i < 18; i++) { const h = 1.5 + r() * 5, ic = new THREE.Mesh(new THREE.ConeGeometry(.35 + r() * .5, h, 10), icMat); ic.rotation.x = PI; ic.position.set(-50 + i * 5.8 + r() * 3, -h / 2 - .4, 18.3); step.add(ic); } }
// rock-salt grains: irregular little cubes, 4.5-9.5 mm
const grainGeo = (() => { const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position, fr = v => v - Math.floor(v);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = a => fr(Math.sin(x * a[0] + y * a[1] + z * a[2]) * 43758.5) - .5;
    p.setXYZ(i, x * (1 + .3 * h([12.9, 78.2, 37.7])), y * (1 + .3 * h([39.3, 11.1, 83.4])), z * (1 + .3 * h([71.7, 27.5, 9.2]))); }
  g.computeVertexNormals(); return g; })();
const grainMat = new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: .32, clearcoat: .7, clearcoatRoughness: .2, sheen: .5, sheenColor: new THREE.Color('#ffffff'), flatShading: true });
const NG = 44, grains = new THREE.InstancedMesh(grainGeo, grainMat, NG); grains.castShadow = true; step.add(grains);
const GR = (() => { const r = rng(77), n = gaussR(r), out = [];
  for (let i = 0; i < NG; i++) { const s = .45 + r() * .5, x = clamp(8 + 5 * n(), -40, 45), z = clamp(2 + 3.5 * n(), -13, 14);
    const L = V(x, glazeH(x, z) + s * .42, z), P0 = V(x + 3 + 4 * r(), L.y + 6 + 30 * r(), z + 2 * r() - 1);
    const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * .3, r() * TAU, r() * .3)), ax = V(r() - .5, r() - .5, r() - .5).normalize();
    out.push({ s, L, P0, qr, ax, sp: 2 + 3 * r(), ph: r() * TAU }); } return out; })();
const FALL_A = 40, PRE_V = 1;                                  // slow-motion fall, cm/s^2 and cm/s
const fallDist = t => t < T.fall ? PRE_V * t : PRE_V * t + .5 * FALL_A * (t - T.fall) ** 2;
const qTmp = new THREE.Quaternion(), mTmp = new THREE.Matrix4(), sTmp = new THREE.Vector3();
function grainPose(i, t) { const G = GR[i];
  const tumble = u => qTmp.setFromAxisAngle(G.ax, G.ph + G.sp * u * .25).clone();
  if (t >= T.kq) { const u = t - DUR; return [G.P0.clone().add(V(0, 2 * u * u - PRE_V * u, 0)), tumble(u)]; }   // fresh handful drifting in (loop); same place and speed as t = 0 at u = 0
  const d = fallDist(t), y = G.P0.y - d, span = G.P0.y - G.L.y;
  if (y > G.L.y) { const f = d / span; return [lerpV(G.P0, G.L, f).setY(y), tumble(t).slerp(G.qr, f * f)]; }
  // landed: tiny bounce, then rest
  const tl = (() => { let a = 0, b = 60; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (fallDist(m) >= span) b = m; else a = m; } return b; })(), tb = t - tl;
  return [G.L.clone().setY(G.L.y + G.s * .5 * Math.abs(Math.sin(tb * 10)) * Math.exp(-tb * 7)), G.qr.clone()]; }
// wet halos round each grain (night), puddle A (plain water) and puddle B (salty water round the grains, the later wet patch)
const blobTex = tex(blobCanvas(256, 3, 10), false), haloTex = (() => { const c = mk(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  r.addColorStop(0, '#ffffff'); r.addColorStop(.55, '#d0d0d0'); r.addColorStop(1, '#000000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return tex(c, false); })();
const wetMat = (op, tx) => new THREE.MeshPhysicalMaterial({ color: '#3d4750', roughness: .02, clearcoat: 1, transparent: true, opacity: op, alphaMap: tx, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), wetMat(.75, haloTex), NG); step.add(halos);
const PUD = { A: V(-8, 0, 3.5), B: V(8, 0, 2), rA: 10, rB: 15 };
const pudA = new THREE.Mesh(new THREE.PlaneGeometry(PUD.rA, PUD.rA).rotateX(-PI / 2), wetMat(.85, blobTex)); pudA.position.copy(PUD.A).setY(.47); step.add(pudA);
const pudB = new THREE.Mesh(new THREE.PlaneGeometry(PUD.rB, PUD.rB * .8).rotateX(-PI / 2), wetMat(.85, tex(blobCanvas(256, 13, 10), false))); pudB.position.copy(PUD.B).setY(.48); step.add(pudB);
const frostField = new THREE.Mesh(new THREE.PlaneGeometry(104, 33).rotateX(-PI / 2), frostMat(frostCanvases(1024, 91, 'field'), .85)); frostField.position.y = .44; step.add(frostField);
frostField.material.map.repeat.set(1, 1); frostField.material.emissive.set('#6f8fc4'); frostField.material.emissiveIntensity = .35;   // frost glints in the moonlight
const frostA = new THREE.Mesh(new THREE.PlaneGeometry(PUD.rA, PUD.rA).rotateX(-PI / 2), frostMat(frostCanvases(512, 33, 'rim'), .95)); frostA.position.copy(PUD.A).setY(.5); step.add(frostA);
const frostB = new THREE.Mesh(new THREE.PlaneGeometry(PUD.rB, PUD.rB * .8).rotateX(-PI / 2), frostMat(frostCanvases(512, 12, 'rim'), .95)); frostB.position.copy(PUD.B).setY(.51); step.add(frostB);
// lights: winter morning, or night with the porch lamp
const hemi = new THREE.HemisphereLight('#cfe3ff', '#57493a', 1); step.add(hemi);
const sun = new THREE.DirectionalLight('#ffe4c4', 2.4); sun.position.set(-70, 90, 60); sun.castShadow = true; step.add(sun);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
const front = new THREE.DirectionalLight('#dfe8ff', .8); front.position.set(20, 40, 120); step.add(front);
const lamp = new THREE.PointLight('#ffb062', 0, 0, 1.2); lamp.position.set(-60, 60, -14); step.add(lamp);
const lampBulb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffc27a', transparent: true, depthWrite: false })); lampBulb.position.copy(lamp.position); lampBulb.scale.set(16, 16, 1); step.add(lampBulb);
function setStep(t, night, k = 1) {
  step.background = new THREE.Color(night ? '#22355a' : '#a9bdd0');
  hemi.color.set(night ? '#5b78b8' : '#cfe3ff'); hemi.groundColor.set(night ? '#2a2638' : '#57493a'); hemi.intensity = night ? 1.5 : 1;
  sun.color.set(night ? '#9db8ff' : '#ffe4c4'); sun.intensity = night ? 2.4 : 2.4;                // night: blue moonlight from the same side
  step.environment = night ? null : envMap; front.color.set(night ? '#8fb0ff' : '#dfe8ff'); front.intensity = night ? .7 : .8;   // blue fill so the door and step read
  lamp.intensity = night ? 420 * k : 0; lampBulb.material.opacity = night ? k : 0;
  frostField.visible = night; frostA.visible = frostB.visible = pudA.visible = night; pudB.visible = night || t >= T.kq;
  if (night) { setFrost(frostField, frostAmt(t), .85); setFrost(frostA, pudAFrozen(t), .95); setFrost(frostB, pudBFrozen(t), .95); }
  pudB.material.opacity = night ? .85 : .7 * wetOp(t); pudB.visible = pudB.visible && pudB.material.opacity > .005;
  halos.visible = night;
  for (let i = 0; i < NG; i++) { const [p, q] = grainPose(i, t); grains.setMatrixAt(i, mTmp.compose(p, q, sTmp.setScalar(GR[i].s)));
    const hs = GR[i].s * (1.9 + haloGrow(t)); halos.setMatrixAt(i, mTmp.compose(V(GR[i].L.x, .46, GR[i].L.z), new THREE.Quaternion(), sTmp.set(hs, 1, hs))); }
  grains.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true;
}
// opening and closing pose: one function of u (u = t at the start, t - DUR at the end) so the last frame is the first
const OPEN = { p: V(15, 42, 76), at: V(4, 9, -5), v: V(-.6, -.3, -1.4) };
const openCam = u => { const p = OPEN.p.clone().addScaledVector(OPEN.v, u), a = OPEN.at.clone();
  if (u > 0) { const k = ss(T.slip - .15, T.closer, u); p.add(V(-4, -16, -8).multiplyScalar(k)); a.add(V(0, -1, 0).multiplyScalar(k)); }
  else { const k = 1 - ss(T.kq - DUR, -.35, u); p.add(V(-1, -15, -26).multiplyScalar(k)); a.add(V(4, -8, 7).multiplyScalar(k)); }   // ending: from the wet patch, ease back to the first pose (zero speed change at the loop)
  look(p, a, 175, 46); };

// =====================================================================================
// CUTAWAY (1 unit = 1 mm): the glaze cut open on its stone, a film of liquid water slides over the crystal
// =====================================================================================
const cut = new THREE.Scene(); cut.environment = envMap;
{ // the same doorstep, far out of focus behind the cut: teal door, brass kick plate, dark sill
  const c = mk(540, 960), g = c.getContext('2d'), r = rng(4);
  g.filter = 'blur(22px)';
  const l = g.createLinearGradient(0, 0, 0, 960); l.addColorStop(0, '#2a6272'); l.addColorStop(.3, '#1d4b58'); l.addColorStop(.36, '#c9a24c'); l.addColorStop(.5, '#b08a3c'); l.addColorStop(.56, '#4a3a2c'); l.addColorStop(.7, '#5c554c'); l.addColorStop(1, '#2a2622');
  g.fillStyle = l; g.fillRect(-60, -60, 660, 1080);
  g.fillStyle = 'rgba(20,60,70,.6)'; for (const x of [40, 300]) g.fillRect(x, 20, 200, 230);            // door panels
  g.fillStyle = 'rgba(255,230,170,.35)'; g.fillRect(-40, 330, 620, 14);                                  // light along the brass edge
  g.filter = 'none';
  for (let i = 0; i < 9; i++) { const x = r() * 540, y = 330 + r() * 180, rad = 14 + r() * 26, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,225,160,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); }   // glints on the brass
  cut.background = tex(c); }
const cutStone = new THREE.MeshStandardMaterial({ map: wrapT(tex(stoneC), 3, 1), bumpMap: wrapT(tex(stoneC, false), 3, 1), bumpScale: 1, roughness: .9, color: '#e8e2d8' });
{ const base = new THREE.Mesh(new RoundedBoxGeometry(70, 12, 34, 2, .8), cutStone); base.position.y = -6; cut.add(base);
  const iceBox = new THREE.Mesh(new RoundedBoxGeometry(70, 4, 34, 3, .9), new THREE.MeshPhysicalMaterial({ color: '#d8efff', roughness: .1, transmission: .6, thickness: 4, ior: 1.31, transparent: true, opacity: .9, normalMap: iceNormal, normalScale: new THREE.Vector2(.3, .3), clearcoat: 1 }));
  iceBox.position.y = 2; cut.add(iceBox);
  // cut face of the ice: grain boundaries and trapped air bubbles
  const c = mk(1024, 64), g = c.getContext('2d'), r = rng(17); g.clearRect(0, 0, 1024, 64);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.6; for (let i = 0; i < 16; i++) { let x = r() * 1024, y = 0; g.beginPath(); g.moveTo(x, y); while (y < 64) { x += (r() - .5) * 14; y += 6 + r() * 8; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 60; i++) { const x = r() * 1024, y = 8 + r() * 50, rad = .8 + r() * 2.4; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - rad * .4, y - rad * .5, rad * .5, rad * .4); }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(68, 2.2), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false })); face.position.set(0, 2, 17.03); cut.add(face); }
const FILM_Y = 4, FILM_TH = .35;
const filmClip = new THREE.Plane(V(-1, 0, 0), -40);
const filmGeo = new THREE.BoxGeometry(70, FILM_TH, 34, 140, 1, 68);
// the film: a clear glossy skin lying on the ice top (ice shows through), with a bright thin edge where it is cut open
const filmMat = new THREE.MeshPhysicalMaterial({ color: '#cdeefa', roughness: .0, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: .22, emissive: '#2a8fb0', emissiveIntensity: .05, envMapIntensity: 1.4, clippingPlanes: [filmClip], depthWrite: false });
const filmEdgeMat = new THREE.MeshPhysicalMaterial({ color: '#8eeaff', roughness: .05, clearcoat: 1, transparent: true, opacity: .95, emissive: '#43c8f0', emissiveIntensity: .8, clippingPlanes: [filmClip] });
const filmMesh = new THREE.Mesh(filmGeo, [filmMat, filmMat, filmMat, filmMat, filmEdgeMat, filmMat]); filmMesh.position.y = FILM_Y + FILM_TH / 2; cut.add(filmMesh);
const filmBase = Float32Array.from(filmGeo.attributes.position.array);
const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glint.scale.set(9, 3, 1); cut.add(glint);
cut.add(new THREE.HemisphereLight('#d6e8ff', '#3a3028', .9));
const cutKey = new THREE.DirectionalLight('#fff1dc', 2.6); cutKey.position.set(-30, 50, 40); cut.add(cutKey);
const cutRim = new THREE.DirectionalLight('#9fd4ff', 1.4); cutRim.position.set(30, 20, -40); cut.add(cutRim);
function drawCut(t) {
  const k = ss(T.thin, T.thin + .7, t); filmClip.constant = mix(-16, 36, k);   // glossy film spreads across the visible surface on "thin film"
  const fo = ss(T.thin, T.thin + .25, t); filmMat.opacity = .22 * fo; filmEdgeMat.opacity = .95 * fo; filmMesh.visible = t > T.thin;
  const p = filmGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = filmBase[3 * i], y = filmBase[3 * i + 1], z = filmBase[3 * i + 2];
    p.setY(i, y > 0 ? y + .07 * Math.sin(x * .9 + t * 2.2) * Math.cos(z * .7 - t * 1.6) : y); } p.needsUpdate = true; filmGeo.computeVertexNormals();
  glint.position.set(mix(-14, 18, ((Math.max(0, t - T.thin) * .3) % 1)), FILM_Y + FILM_TH + .1, 12); glint.material.opacity = .8 * k;
  const u = ss(T.closer, T.molStart, t);
  look(lerpV(V(7, 24, 58), V(-3, 14, 33), u), lerpV(V(2, 2, 4), V(-1, 3, 8), u), 175, 40); return cut; }   // looking down onto the ice top, so the film reads as a skin on it

// =====================================================================================
// MOLECULES (1 unit = 1 Angstrom): ice Ih seen along its c axis, liquid film above, then salt
// =====================================================================================
const mol = new THREE.Scene(); mol.environment = envMap;
const SQ3 = Math.sqrt(3), A_ = 4.52, C_ = 7.36, OH = .96, HOH = 104.5 * PI / 180;
const NX = 9, NY = 5, NZ = 2, LX = NX * A_, LY = NY * A_ * SQ3, LZ = NZ * C_, YSH = LY - A_ * SQ3 / 6;
const raw = []; { const seen = new Set();
  for (let i = -3 * NX; i < 3 * NX; i++) for (let j = -3 * NY; j < 3 * NY; j++) for (const [fa, fb, fz] of [[1 / 3, 1 / 3, 0], [1 / 3, 1 / 3, 3 / 8], [2 / 3, 2 / 3, 1 / 2], [2 / 3, 2 / 3, 7 / 8]]) for (let k = 0; k < NZ; k++) {
    let x = (i + fa) * A_ + (j + fb) * A_ / 2, y = (j + fb) * A_ * SQ3 / 2; const z = (k + fz) * C_;
    x -= LX * Math.floor(x / LX); y -= LY * Math.floor(y / LY); if (x > LX - .05) x -= LX; if (y > LY - .05) y -= LY;
    const key = `${Math.round(x * 10)},${Math.round(y * 10)},${Math.round(z * 10)}`; if (seen.has(key)) continue; seen.add(key); raw.push([x, y, z]); } }
const NS = raw.length, mi = (d, L) => d - L * Math.round(d / L);
const edges = []; for (let a = 0; a < NS; a++) for (let b = a + 1; b < NS; b++) { const dx = mi(raw[b][0] - raw[a][0], LX), dy = mi(raw[b][1] - raw[a][1], LY), dz = mi(raw[b][2] - raw[a][2], LZ);
  if (Math.hypot(dx, dy, dz) < 3) edges.push({ a, b, d: V(dx, dy, dz), wrap: Math.abs(raw[b][0] - raw[a][0] - dx) + Math.abs(raw[b][1] - raw[a][1] - dy) + Math.abs(raw[b][2] - raw[a][2] - dz) > .01 }); }
// ice rules: orient every O-O bond along an Euler circuit of the periodic net, so each oxygen gives exactly two hydrogens
{ const adj = raw.map(() => []); edges.forEach((e, i) => { adj[e.a].push([e.b, i]); adj[e.b].push([e.a, i]); });
  const used = new Uint8Array(edges.length), ptr = new Int32Array(NS), st = [];
  for (let s0 = 0; s0 < NS; s0++) { st.push(s0); while (st.length) { const v = st[st.length - 1]; while (ptr[v] < adj[v].length && used[adj[v][ptr[v]][1]]) ptr[v]++;
    if (ptr[v] < adj[v].length) { const [w, i] = adj[v][ptr[v]]; used[i] = 1; edges[i].from = v; edges[i].to = w; st.push(w); } else st.pop(); } } }
const siteW = raw.map(([x, y, z]) => V(x - LX / 2, y - YSH, z)), donors = raw.map(() => []), nb = raw.map(() => 0);
edges.forEach((e, i) => { nb[e.a]++; nb[e.b]++; const d = e.from === e.a ? e.d.clone() : e.d.clone().negate(); e.hIdx = donors[e.from].length; donors[e.from].push(d.normalize()); });
const HL = [V(Math.sin(HOH / 2) * OH, Math.cos(HOH / 2) * OH, 0), V(-Math.sin(HOH / 2) * OH, Math.cos(HOH / 2) * OH, 0)];
const quatFromH = (h1, h2) => { const b = h1.clone().add(h2).normalize(), xd = h1.clone().sub(h2).normalize(), zd = new THREE.Vector3().crossVectors(xd, b).normalize(), x2 = new THREE.Vector3().crossVectors(b, zd);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x2, b, zd)); };
const siteQ = donors.map(d => d.length === 2 ? quatFromH(d[0], d[1]) : new THREE.Quaternion());
// columns: the molecules stacked behind each other along c (one honeycomb site on screen)
const cols = (() => { const m = new Map(); siteW.forEach((p, s) => { const k = `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`; if (!m.has(k)) m.set(k, { x: p.x, y: p.y, sites: [] }); m.get(k).sites.push(s); });
  return [...m.values()].map((c, id) => ({ ...c, id, bil: Math.floor((-c.y + .1) / (A_ * SQ3 / 2)), sites: c.sites.sort((a, b) => siteW[b].z - siteW[a].z) })); })();
// liquid film molecules
const NF = 135, filmBases = (() => { const r = rng(909), out = []; let tries = 0;
  while (out.length < NF && tries++ < 40000) { const p = V((r() - .5) * 46, 2.0 + r() * 7.6, .4 + r() * (LZ - .8)); if (out.every(q => q.distanceToSquared(p) > 2.75 * 2.75)) out.push(p); } return out; })();
const fr = rng(4242);
const filmState = base => ({ k: 'f', b: base, p: [fr() * TAU, fr() * TAU, fr() * TAU, fr() * TAU], w: [.7 + fr() * .8, .6 + fr() * .7, .7 + fr() * .8, .5 + fr()], ax: V(fr() - .5, fr() - .5, fr() - .5).normalize(), q0: new THREE.Quaternion().setFromEuler(new THREE.Euler(fr() * TAU, fr() * TAU, fr() * TAU)) });
const M = NS + filmBases.length;
const TL = []; for (let s = 0; s < NS; s++) TL.push([[-1e9, { k: 's', s }, 0]]); filmBases.forEach(b => TL.push([[-1e9, filmState(b), 0]]));
// ---- salt: 3x3x3 rock-salt block, Na+ and Cl- alternate, spacing 2.82 A
const NACL = 2.82, R_NA = .72, R_CL = 1.25;
const CR = { y0: 34, y1: 7.8, x: .5, z: LZ * .55 };
const ions = []; { const r = rng(313); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) ions.push({ o: V(a, b, c).multiplyScalar(NACL), na: (a + b + c + 9) % 2 === 1, d: Math.hypot(a, b, c) + r() * .01 }); }
const VIEW_IONS = { na: [V(-5, 5.3, LZ - 3), V(6, 5.5, LZ - 4), V(-15.5, 5.6, LZ - 5)], cl: [V(-12, 5.9, LZ - 2.2), V(.5, 6.0, LZ - 9), V(12.5, 5.9, LZ - 2.5)] };
{ ions.sort((p, q) => q.d - p.d); const r = rng(515), n = ions.length, span = T.pull - .5 - (T.dissolves + .1); let na = 0, cl = 0;
  ions.forEach((I, k) => { I.tr = k < 3 ? T.dissolves + .15 + k * .3 : T.splits + (k - 3) * (span - (T.splits - T.dissolves)) / (n - 3); I.r = I.na ? R_NA : R_CL;
    const pool = I.na ? VIEW_IONS.na : VIEW_IONS.cl, idx = I.na ? na++ : cl++;
    if (idx < 3) { I.tgt = pool[idx].clone(); I.view = true; I.dur = 1.8; }
    else { const sx = r() < .5 ? -1 : 1; I.tgt = V(sx * (25 + r() * 10), 4.5 + r() * 4, 1 + r() * (LZ - 2)); I.view = false; I.dur = 3.2; }
    I.ph = r() * TAU; I.qs = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * TAU, r() * TAU, r() * TAU)); }); }
const crystalC = t => V(CR.x, mix(CR.y0, CR.y1, ss(T.grain, T.lands + .35, t)), CR.z);
const crystalQ = t => new THREE.Quaternion().setFromAxisAngle(V(.4, 1, .25).normalize(), .9 * Math.min(t - T.grain, T.lands + .35 - T.grain) + .08 * Math.max(0, t - T.lands));
const thinK = t => ss(T.weak, T.weak + 1.6, t);               // on "weak": the meltwater thins the ions out (they spread, none vanish)
const dil = t => 1 + .75 * thinK(t);
function ionPos(I, t) { const c = crystalC(t).add(I.o.clone().applyQuaternion(crystalQ(t)));
  if (t < I.tr) { const j = .14 * ss(T.dissolves, I.tr, t); return c.add(V(Math.sin(t * 23 + I.ph), Math.sin(t * 19 + 2 * I.ph), Math.sin(t * 29 + I.ph)).multiplyScalar(j)); }
  const g = I.tgt.clone(); if (I.view) { g.x *= dil(t); g.y -= 1.4 * thinK(t); } g.add(V(.35 * Math.sin(.9 * t + I.ph), .25 * Math.sin(.7 * t + 2 * I.ph), .3 * Math.sin(.8 * t + 3 * I.ph)));
  return c.lerp(g, ss(I.tr, I.tr + I.dur, t)); }
// ---- molecule states
const tmpV = new THREE.Vector3(), qA = new THREE.Quaternion();
function stPos(S, t) {
  if (S.k === 's') { const p = siteW[S.s]; return V(p.x + .05 * Math.sin(7 * t + S.s), p.y + .05 * Math.sin(8.3 * t + 2 * S.s), p.z + .05 * Math.sin(6.1 * t + 3 * S.s)); }
  if (S.k === 'f') { const { b, p, w } = S; return V(b.x + .6 * Math.sin(w[0] * t + p[0]) + .35 * Math.sin(.21 * t + p[3]), b.y + .45 * Math.sin(w[1] * t + p[1]), b.z + .6 * Math.sin(w[2] * t + p[2])); }
  const I = ions[S.ion]; return ionPos(I, t).add(S.d.clone().applyQuaternion(qA.setFromAxisAngle(V(0, 1, 0), .25 * t)).multiplyScalar(S.r)); }
function stQuat(S, t) {
  if (S.k === 's') return siteQ[S.s].clone();
  if (S.k === 'f') return S.q0.clone().multiply(qA.setFromAxisAngle(S.ax, S.w[3] * 1.2 * t + S.p[0]));
  const spin = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), .25 * t), dir = S.d.clone().applyQuaternion(spin);
  const I = ions[S.ion]; if (I.na) return new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir).multiply(qA.setFromAxisAngle(V(0, 1, 0), S.roll));   // O faces Na+, H point away
  return new THREE.Quaternion().setFromUnitVectors(HL[0].clone().normalize(), dir.negate()).multiply(qA.setFromAxisAngle(HL[0].clone().normalize(), S.roll)); }  // one H points at Cl-
// ---- swap schedule, built once in time order: same leaving pace throughout, fewer joining once the ions are in
const occ = Int32Array.from({ length: NS }, (_, s) => s), lastT = new Float64Array(M).fill(-1e9), touched = new Map(), HLITE = [], reserved = new Set();
const lastSt = m => TL[m][TL[m].length - 1][1];
const melted = new Set();   // columns of the top bilayer that have dissolved into the salty water: nothing locks back on there
function leave(c, t, hl, melt) { const ms = []; if (melt) melted.add(c.id);
  c.sites.forEach((s, j) => { const m = occ[s]; if (m < 0) return;
    const base = siteW[s].clone().add(melt ? V((fr() - .5) * 5, 1.6 + fr() * 3.6, (fr() - .5) * 2) : V((fr() - .5) * 3, 2.8 + fr() * 2.2, (fr() - .5) * 2));
    TL[m].push([t + .12 * j, filmState(base), melt ? 1.5 : 1.15]); lastT[m] = t + .12 * j; occ[s] = -1; ms.push(m); });
  touched.set(c.id, t); if (hl && ms.length) HLITE.push({ t0: t, m: ms[0], kind: 'leave' }); return ms.length; }
function join(c, t, hl) { if (melted.has(c.id)) return; let first = -1; c.sites.forEach((s, j) => { if (occ[s] >= 0) return; let best = -1, bd = 1e9; const tj = t + .12 * j;
    for (let m = 0; m < M; m++) { const S = lastSt(m); if (S.k !== 'f' || lastT[m] > tj - 1.25 || reserved.has(m)) continue; const d = stPos(S, tj).distanceToSquared(siteW[s]); if (d < bd) { bd = d; best = m; } }
    if (best < 0) return; TL[best].push([tj, { k: 's', s }, 1.0]); lastT[best] = tj; occ[s] = best; if (first < 0) first = best; });
  touched.set(c.id, t); if (hl && first >= 0) HLITE.push({ t0: t, m: first, kind: 'join' }); }
const full = (c, t) => c.sites.every(s => occ[s] >= 0 && lastT[occ[s]] < t - 1.25) && (touched.get(c.id) ?? -1e9) < t - 1.7;
const topEq = cols.filter(c => c.bil === 0 && Math.abs(c.x) < 9).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
const meltOrder = cols.filter(c => c.bil <= 1 && Math.abs(c.x) < 18).sort((a, b) => a.bil - b.bil || Math.abs(a.x) - Math.abs(b.x));
const hlOrder = cols.filter(c => c.bil === 0 && Math.abs(c.x) < 6).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
const MELT_COLS = cols.filter(c => c.bil === 0 && Math.abs(c.x) < 18).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));   // whole top bilayer, centre outward
const LAG = (() => { let l = (T.lock1 - T.brk) % LEAVE_DT; if (l < .4) l += LEAVE_DT; return l; })();   // a join lands on "lock"
const SCHED = []; { for (let t = T.brk; t >= T.swap; t -= LEAVE_DT) SCHED.push({ t, kind: 'eq' }); for (let t = T.brk + LEAVE_DT; t < T.still - .05; t += LEAVE_DT) SCHED.push({ t, kind: 'eq' });
  let n = 0; for (let t = T.still + .1; t < T.weak; t += LEAVE_DT) SCHED.push({ t, kind: 'uneq', n: n++ });
  MELT_COLS.forEach((c, i) => SCHED.push({ t: T.turnsW + i * (T.melts + .2 - T.turnsW) / MELT_COLS.length, kind: 'melt', c, n: i }));
  for (let t = T.weak + .2; t < T.night; t += LEAVE_DT) SCHED.push({ t, kind: 'post' });
  SCHED.push({ t: T.pull, kind: 'shell' }); SCHED.sort((a, b) => a.t - b.t); }
const JOINS = [];   // [t, column, hl] waiting
let eqPtr = 0;
const pickFrom = (list, t, rot) => { for (let k = 0; k < list.length; k++) { const c = list[rot ? (eqPtr + k) % list.length : k]; if (full(c, t)) { if (rot) eqPtr = (eqPtr + k + 1) % list.length; return c; } } return null; };
const flushJoins = t => { JOINS.sort((a, b) => a[0] - b[0]); while (JOINS.length && JOINS[0][0] <= t) { const [tj, c, hl] = JOINS.shift(); join(c, tj, hl); } };
for (const E of SCHED) { flushJoins(E.t);
  const hlOn = E.t < T.grain - .3 || E.t > T.still;
  if (E.kind === 'eq') { const c = pickFrom(topEq, E.t, true); if (c && leave(c, E.t, hlOn, false)) JOINS.push([E.t + LAG, c, hlOn && E.t + LAG < T.grain - .3]); }
  else if (E.kind === 'uneq') { const c = pickFrom(hlOrder, E.t, false) || pickFrom(meltOrder, E.t, false); if (c && leave(c, E.t, true, false) && E.n % 2 === 0) JOINS.push([E.t + LAG, c, true]); }
  else if (E.kind === 'melt') { // wait until no molecule of this column is still moving, so nothing jumps
    const tm = E.c.sites.reduce((a, s) => occ[s] >= 0 ? Math.max(a, lastT[occ[s]] + 1.3) : a, E.t); leave(E.c, tm, E.n % 2 === 0, true); }
  else if (E.kind === 'post') { const c = pickFrom(meltOrder, E.t, false); if (c && leave(c, E.t, true, false)) JOINS.push([E.t + LAG, c, true]); }
  else if (E.kind === 'shell') { // the ions in view gather a shell of six water molecules each
    ions.filter(I => I.view).forEach((I, ii) => { const dirs = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)].map(d => d.applyQuaternion(I.qs));
      dirs.forEach((d, j) => { const tj = E.t + .08 * (ii * 6 + j) * .5, S = { k: 'h', ion: ions.indexOf(I), d, r: I.na ? 2.4 : 3.15, roll: fr() * TAU }, goal = stPos(S, tj);
        let best = -1, bd = 1e9; for (let m = 0; m < M; m++) { const L = lastSt(m); if (L.k !== 'f' || reserved.has(m) || lastT[m] > tj - 1.25) continue; const dd = stPos(L, tj).distanceToSquared(goal); if (dd < bd) { bd = dd; best = m; } }
        if (best >= 0) { TL[best].push([tj, S, 1.3]); lastT[best] = tj; reserved.add(best); } }); }); } }
flushJoins(1e9);
// ---- molecular drawing
const sph = new THREE.SphereGeometry(1, 24, 16);
const matO = new THREE.MeshPhysicalMaterial({ color: '#e2463b', roughness: .32, clearcoat: .7, clearcoatRoughness: .2 }), matH = new THREE.MeshPhysicalMaterial({ color: '#f3f5fa', roughness: .3, clearcoat: .5 });
const oMesh = new THREE.InstancedMesh(sph, matO, M), hMesh = new THREE.InstancedMesh(sph, matH, 2 * M); mol.add(oMesh, hMesh);
const naMesh = new THREE.InstancedMesh(sph, new THREE.MeshPhysicalMaterial({ color: '#9d6cff', roughness: .25, clearcoat: 1, emissive: '#3a1a80', emissiveIntensity: .35 }), 27);
const clMesh = new THREE.InstancedMesh(sph, new THREE.MeshPhysicalMaterial({ color: '#36cf72', roughness: .25, clearcoat: 1, emissive: '#0d5a2a', emissiveIntensity: .3 }), 27); mol.add(naMesh, clMesh);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const DRAWN = edges.filter(e => !e.wrap), hbMesh = new THREE.InstancedMesh(cyl, new THREE.MeshBasicMaterial({ color: '#c8f2ff', transparent: true, opacity: .55, depthWrite: false }), DRAWN.length); mol.add(hbMesh);
const XB = []; ions.forEach((I, a) => ions.forEach((J, b) => { if (b > a && I.na !== J.na && Math.abs(I.o.distanceTo(J.o) - NACL) < .01) XB.push([a, b]); }));
const xbMesh = new THREE.InstancedMesh(cyl, new THREE.MeshPhysicalMaterial({ color: '#e9e4ff', roughness: .3, transparent: true, opacity: .8 }), XB.length); mol.add(xbMesh);
const bgU = { edge: { value: 0 } };
const bg = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShaderMaterial({ uniforms: bgU, depthWrite: false,
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec3 vW; uniform float edge; void main(){ float y = vW.y;
    vec3 ice = mix(vec3(.012,.05,.13), vec3(.06,.22,.42), smoothstep(-45., edge, y));
    vec3 liq = mix(vec3(.18,.46,.58), vec3(.50,.72,.82), smoothstep(edge + 6., edge + 40., y));
    vec3 c = mix(ice, liq, smoothstep(edge - 1., edge + 3., y)) + vec3(.2,.5,.65) * exp(-abs(y - edge) * .3) * .35;
    gl_FragColor = vec4(c, 1.); }` }));
bg.position.z = -16; mol.add(bg);
mol.add(new THREE.HemisphereLight('#dff3ff', '#20304a', .7));
const mKey = new THREE.DirectionalLight('#ffffff', 2.4); mKey.position.set(-20, 30, 40); mol.add(mKey);
const mFill = new THREE.DirectionalLight('#7fd0ff', .9); mFill.position.set(30, -10, 25); mol.add(mFill);
const SPR = Array.from({ length: 30 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; mol.add(s); return s; });
const COL = { leave: '#ff9a3c', join: '#4fc3ff' };
const P = Array.from({ length: M }, () => V(0, 0, 0)), Q = Array.from({ length: M }, () => new THREE.Quaternion());
const siteOcc = new Float32Array(NS), siteM = new Int32Array(NS);
const up = V(0, 1, 0);
const setCyl = (mesh, i, a, b, r) => { const d = b.clone().sub(a), l = d.length(); mesh.setMatrixAt(i, mTmp.compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), sTmp.set(r, l, r))); };
function molState(t) {   // fills P, Q, siteOcc for time t
  siteOcc.fill(0); siteM.fill(-1); const ip = ions.map(I => t > T.grain - .2 ? ionPos(I, t) : null);
  for (let m = 0; m < M; m++) { const L = TL[m]; let i = L.length - 1; while (i > 0 && L[i][0] > t) i--;
    const [ts, S, dur] = L[i]; let p = stPos(S, t), q = stQuat(S, t), k = 1;
    if (i > 0 && t < ts + dur) { k = ss(ts, ts + dur, t); const S0 = L[i - 1][1]; p = stPos(S0, t).lerp(p, k); q = stQuat(S0, t).slerp(q, k); if (S0.k === 's' && 1 - k > siteOcc[S0.s]) { siteOcc[S0.s] = 1 - k; siteM[S0.s] = m; } }
    if (S.k === 's' && k > siteOcc[S.s]) { siteOcc[S.s] = k; siteM[S.s] = m; }
    if (S.k === 'f' || (i > 0 && L[i - 1][1].k === 'f' && k < 1)) for (let j = 0; j < ions.length; j++) { const c = ip[j]; if (!c) continue; const R = ions[j].r + 1.95, d = tmpV.subVectors(p, c), l = d.length();
      if (l < R && S.k === 'f') p.copy(c).addScaledVector(d.normalize(), R); }
    P[m].copy(p); Q[m].copy(q); }
  return ip; }
const meltEdgeBg = (cp, t) => { const yTop = -meltDepth(t) + .6; return cp.y - (cp.y - yTop) * (cp.z + 16) / (cp.z - LZ / 2); };
function drawMol(t, sh) {
  const cams = { 2: [V(-2, 8, LZ + 64), V(1.5, 6.5, LZ + 52), V(0, 3, LZ / 2), T.molStart, T.grain], 3: [V(3, 11, LZ + 62), V(0, 9, LZ + 54), V(0, 5, LZ / 2), T.grain, T.still],
    4: [V(-2.5, 5.5, LZ + 45), V(-1, 5, LZ + 40), V(0, 2, LZ / 2), T.still, T.little], 5: [V(-1.5, 5.5, LZ + 56), V(1.5, 5, LZ + 58), V(0, 1, LZ / 2), T.little, T.night] }[sh];   // shot 5 holds still so the retreated edge and the spreading ions read
  const cp = lerpV(cams[0], cams[1], ss(cams[3], cams[4], t)); look(cp, cams[2], 175, 40);
  bgU.edge.value = meltEdgeBg(cp, t);
  const ip = molState(t);
  for (let m = 0; m < M; m++) { oMesh.setMatrixAt(m, mTmp.compose(P[m], Q[m], sTmp.setScalar(.66)));
    for (let h = 0; h < 2; h++) hMesh.setMatrixAt(2 * m + h, mTmp.compose(HL[h].clone().applyQuaternion(Q[m]).add(P[m]), Q[m], sTmp.setScalar(.34))); }
  oMesh.instanceMatrix.needsUpdate = hMesh.instanceMatrix.needsUpdate = true;
  DRAWN.forEach((e, i) => { const pres = Math.min(siteOcc[e.from], siteOcc[e.to]); const md = siteM[e.from], ma = siteM[e.to];
    if (pres < .03 || md < 0 || ma < 0) { hbMesh.setMatrixAt(i, mTmp.makeScale(0, 0, 0)); return; }
    const hp = HL[e.hIdx].clone().applyQuaternion(Q[md]).add(P[md]), op = P[ma].clone(), d = op.clone().sub(hp); setCyl(hbMesh, i, hp.clone().addScaledVector(d, .2), op.clone().addScaledVector(d, -.3), .075 * pres); });
  hbMesh.instanceMatrix.needsUpdate = true;
  let ni = 0, ci = 0; ions.forEach((I, j) => { const pp = ip[j] ?? V(0, -999, 0), mesh = I.na ? naMesh : clMesh; mesh.setMatrixAt(I.na ? ni++ : ci++, mTmp.compose(pp, Q[0].clone().identity(), sTmp.setScalar(I.r))); });
  for (; ni < 27; ni++) naMesh.setMatrixAt(ni, mTmp.makeScale(0, 0, 0)); for (; ci < 27; ci++) clMesh.setMatrixAt(ci, mTmp.makeScale(0, 0, 0));
  naMesh.instanceMatrix.needsUpdate = clMesh.instanceMatrix.needsUpdate = true;
  XB.forEach(([a, b], i) => { const pr = ip[a] && ip[b] ? Math.min(1 - ss(ions[a].tr, ions[a].tr + .4, t), 1 - ss(ions[b].tr, ions[b].tr + .4, t)) : 0;
    if (pr < .03) { xbMesh.setMatrixAt(i, mTmp.makeScale(0, 0, 0)); return; } setCyl(xbMesh, i, ip[a], ip[b], .16 * pr); }); xbMesh.instanceMatrix.needsUpdate = true;
  const act = HLITE.filter(h => t >= h.t0 - .05 && t < h.t0 + 1.7); SPR.forEach((s, i) => { const h = act[i]; s.visible = !!h; if (!h) return;
    s.position.copy(P[h.m]); s.material.color.set(COL[h.kind]); const a = ss(h.t0 - .05, h.t0 + .25, t) * (1 - ss(h.t0 + 1.2, h.t0 + 1.7, t)); s.material.opacity = a; s.scale.setScalar(5.2 + .6 * Math.sin(t * 9)); });
  return mol; }

// =====================================================================================
// ROAD (1 unit = 1 m): a gritting lorry at night, spinner at the rear throwing salt across the lane
// =====================================================================================
const road = new THREE.Scene(); road.environment = envMap; road.background = new THREE.Color('#1d3050'); road.fog = new THREE.Fog('#2a3f60', 30, 140);
const LORRY_V = 7;                                             // m/s
const lorryZ = t => -LORRY_V * (t - T.roads);
{ const c = mk(512, 512), g = c.getContext('2d'), r = rng(8); g.fillStyle = '#34363b'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24000; i++) { g.fillStyle = r() < .5 ? `rgba(15,15,18,${r() * .7})` : `rgba(150,150,155,${r() * .5})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(16, 600), new THREE.MeshStandardMaterial({ map: wrapT(tex(c), 4, 150), roughness: .38, metalness: .1, color: '#c8c8cc' }));
  asphalt.rotation.x = -PI / 2; asphalt.position.z = -250; road.add(asphalt);
  const lineMat = new THREE.MeshStandardMaterial({ color: '#e8e8e0', roughness: .6 }), dash = new THREE.InstancedMesh(new THREE.BoxGeometry(.15, .01, 3), lineMat, 70);
  for (let i = 0; i < 70; i++) dash.setMatrixAt(i, mTmp.makeTranslation(0, .01, 40 - i * 9)); road.add(dash);
  for (const sx of [-1, 1]) { const ln = new THREE.Mesh(new THREE.BoxGeometry(.15, .01, 600), lineMat); ln.position.set(sx * 5.6, .01, -250); road.add(ln);
    const banks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), snowMat, 220), rr = rng(sx > 0 ? 3 : 4);
    for (let i = 0; i < 220; i++) banks.setMatrixAt(i, mTmp.compose(V(sx * (7.6 + rr() * 1.5), -.2, 40 - i * 2.6), new THREE.Quaternion(), V(1.8 + rr(), .7 + rr() * .5, 2.2 + rr()))); road.add(banks); }
  const pole = new THREE.MeshStandardMaterial({ color: '#555b63', roughness: .5, metalness: .6 }), head = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
  for (let i = 0; i < 16; i++) { const z = 20 - i * 32, p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 8, 8), pole); p.position.set(8.6, 4, z); road.add(p);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2, .1, .1), pole); arm.position.set(7.7, 8, z); road.add(arm);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(.7, .12, .3), head); hd.position.set(6.9, 7.95, z); road.add(hd);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffe2a8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1.6, 1.6, 1); gl.position.set(6.9, 7.8, z); road.add(gl); } }
const lorry = new THREE.Group(); road.add(lorry);
const wheels = [];
{ const orange = new THREE.MeshPhysicalMaterial({ color: '#f08a1c', roughness: .4, clearcoat: .6 }), white = new THREE.MeshPhysicalMaterial({ color: '#eeeeea', roughness: .35, clearcoat: .6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1e2023', roughness: .7 }), glass = new THREE.MeshPhysicalMaterial({ color: '#16222c', roughness: .08, metalness: .3, clearcoat: 1 });
  const add = (geo, mat, x, y, z, parent = lorry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  add(new THREE.BoxGeometry(1.9, .35, 8.6), dark, 0, .85, -4.5);                       // chassis
  add(new RoundedBoxGeometry(2.5, 2.5, 2.1, 3, .15), white, 0, 2.2, -8.1);            // cab
  add(new THREE.BoxGeometry(2.3, .9, .05), glass, 0, 2.75, -9.17);                     // windscreen (faces forward)
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(.05, .8, 1.2), glass, sx * 1.26, 2.7, -8.2);
  const hop = new THREE.Shape(); hop.moveTo(-.7, 0); hop.lineTo(.7, 0); hop.lineTo(1.25, 1.7); hop.lineTo(-1.25, 1.7); hop.lineTo(-.7, 0);   // hopper, wide at the top
  const hg = new THREE.ExtrudeGeometry(hop, { depth: 5.4, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2 }); const hm = add(hg, orange, 0, 1.1, -6.5);
  const cc = mk(256, 256), cg = cc.getContext('2d'); for (let i = -8; i < 16; i++) { cg.fillStyle = i % 2 ? '#e8231c' : '#ffd21c'; cg.beginPath(); cg.moveTo(i * 32, 0); cg.lineTo(i * 32 + 32, 0); cg.lineTo(i * 32 + 32 - 256, 256); cg.lineTo(i * 32 - 256, 256); cg.fill(); }
  const chev = new THREE.Mesh(new THREE.ShapeGeometry(hop), new THREE.MeshStandardMaterial({ map: tex(cc), roughness: .4, emissive: '#ffffff', emissiveMap: tex(cc), emissiveIntensity: .25 }));
  chev.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = (v + (i % 2 ? 0 : 1.25)) / 2.5; }); chev.position.set(0, 1.1, -1.03); lorry.add(chev);
  add(new THREE.BoxGeometry(.45, .7, .45), orange, 0, .85, -.75);                      // chute down to the spinner
  const spinner = add(new THREE.CylinderGeometry(.36, .3, .06, 24), new THREE.MeshStandardMaterial({ color: '#9aa1a8', metalness: .8, roughness: .35 }), 0, .5, -.45); spinner.name = 'spinner';
  for (let k = 0; k < 4; k++) { const v = add(new THREE.BoxGeometry(.6, .05, .04), dark, 0, .55, 0, spinner); v.rotation.y = k * PI / 4; }
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(.25, .18, .05), new THREE.MeshBasicMaterial({ color: '#ff2a1a' }), sx * .95, 1.0, -1.02); }
  const tyre = new THREE.CylinderGeometry(.52, .52, .38, 28).rotateZ(PI / 2), hub = new THREE.CylinderGeometry(.28, .28, .4, 16).rotateZ(PI / 2), hubM = new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: .8, roughness: .3 });
  for (const z of [-7.6, -2.9, -1.6]) for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 1.05, .52, z); add(tyre, dark, 0, 0, 0, w); add(hub, hubM, sx * .02, 0, 0, w); lorry.add(w); wheels.push(w); }
  for (const sx of [-.6, .6]) { const b = add(new THREE.CylinderGeometry(.12, .12, .16, 16), new THREE.MeshBasicMaterial({ color: '#ffae1a' }), sx, 3.55, -8.4); b.name = 'beacon'; } }
const beacons = lorry.children.filter(o => o.name === 'beacon'), spinnerObj = lorry.getObjectByName('spinner');
const beaconGlow = beacons.map(b => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffab2e', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.copy(b.position); lorry.add(s); return s; });
const work = new THREE.SpotLight('#fff4e0', 14, 22, .9, .6, 1.2); work.position.set(0, 3.2, -.8); work.target.position.set(0, 0, 5); lorry.add(work, work.target);
road.add(new THREE.HemisphereLight('#6d8fc8', '#151a22', 1.3));
const moon = new THREE.DirectionalLight('#a8c2ff', 1.1); moon.position.set(-20, 30, 20); road.add(moon);
const NP = 3600, ptsGeo = new THREE.BufferGeometry(); ptsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
const pts = new THREE.Points(ptsGeo, new THREE.PointsMaterial({ color: '#fffaf0', size: 11, sizeAttenuation: false, map: glowSprite, transparent: true, depthWrite: false, toneMapped: false })); road.add(pts);
const SPRAY_T0 = T.roads - 1.2, SPRAY_RATE = NP / (DUR - SPRAY_T0);   // spinner already throwing when the shot opens
const PT = (() => { const r = rng(606); return Array.from({ length: NP }, (_, i) => ({ te: SPRAY_T0 + i / SPRAY_RATE, th: (r() - .5) * 3.2, v: 3 + r() * 5, vy: 1.2 + r() * 2.4 })); })();
const SPRAY_AIM = V(-1.1, .95, 1.0);   // lorry frame: a point inside the airborne fan, left-behind the spinner
// frost on the untreated road ahead of the lorry; it thickens on "deeper"
const roadFrost = new THREE.Mesh(new THREE.PlaneGeometry(16, 160).rotateX(-PI / 2), frostMat(frostCanvases(1024, 71, 'field'), .7)); roadFrost.material.map = wrapT(roadFrost.material.map, 2, 20); roadFrost.material.alphaMap = wrapT(roadFrost.material.alphaMap, 2, 20); road.add(roadFrost);
function drawRoad(t) {
  const lz = lorryZ(t); lorry.position.z = lz;
  wheels.forEach(w => w.children.forEach(c => { c.rotation.x = -(LORRY_V * (t - T.roads)) / .52; }));
  spinnerObj.rotation.y = t * 18;
  beacons.forEach((b, i) => { const on = .5 + .5 * Math.sin(t * 9 + i * PI); b.material.color.setRGB(1, .55 + .25 * on, .1); beaconGlow[i].material.opacity = .4 + .6 * on; beaconGlow[i].scale.setScalar(1.2 + 1.4 * on); });
  const a = ptsGeo.attributes.position.array;
  PT.forEach((p, i) => { const tau = t - p.te; if (tau < 0 || tau > 4) { a[3 * i + 1] = -50; return; }
    const sx = 0, sz = lorryZ(p.te) - .45 + .3, dir = V(Math.sin(p.th), 0, Math.cos(p.th)), tl = (p.vy + Math.sqrt(p.vy * p.vy + 2 * 9.8 * .5)) / 9.8, tt = Math.min(tau, tl);
    a[3 * i] = sx + dir.x * p.v * tt; a[3 * i + 1] = Math.max(.02, .5 + p.vy * tt - 4.9 * tt * tt); a[3 * i + 2] = sz + (dir.z * p.v - LORRY_V) * tt; });
  ptsGeo.attributes.position.needsUpdate = true;
  roadFrost.position.set(0, .015, lz - 9.5 - 80); roadFrost.material.map.offset.y = roadFrost.material.alphaMap.offset.y = -(lz - 89.5) / 160 * 20 % 1;
  setFrost(roadFrost, .3 + .45 * ss(T.deeper, T.deeper + 1, t), .7);
  const u = ss(T.roads, T.kq, t); look(V(-3.6 + 1.2 * u, 3.6 - .4 * u, lz + 9.8 - 1.2 * u), V(.3, 1.2, lz - 2.5), 175, 45);
  return road; }

// =====================================================================================
// DRAW AND OVERLAY
// =====================================================================================
function draw3D(t) {
  const sh = shotOf(t);
  renderer.toneMappingExposure = 1 - .88 * dipK(t);   // molecules darken into the cut, the night step comes up out of dark
  if (sh === 0) { setStep(t, false); openCam(t); return step; }
  if (sh === 11) { setStep(t, false); openCam(t - DUR); return step; }
  if (sh === 1) return drawCut(t);
  if (sh >= 2 && sh <= 5) return drawMol(t, sh);
  if (sh === 10) return drawRoad(t);
  setStep(t, true, mix(.6, 1.15, ss(T.nightW, T.nightW + .6, t)));   // porch lamp comes up on "night"
  if (sh === 6) { const u = ss(T.night, T.cmp, t); look(lerpV(V(-22, 50, 96), V(-12, 40, 78), u), V(3, 14, -10), 175, 44); }
  if (sh === 7) { const u = ss(T.cmp, T.once, t); look(lerpV(V(0, 31, 41), V(1, 28, 37), u), V(0, 0, 2.5), 175, 50); }
  if (sh === 8) { const u = ss(T.once, T.ground + .8, t), v = ss(T.ground, T.below, t), G = ROCK_G.L;   // keep the rock-salt grains in frame
    look(lerpV(G.clone().add(V(13, 8, 15)), G.clone().add(V(9.5, 5, 10.5)), u).add(V(-1.2 * v, -.6 * v, -1 * v)), G.clone().add(V(-.5, .3, -1)), 175, 40); }
  if (sh === 9) { const u = ss(T.below, T.roads, t); look(lerpV(V(8.6, 46, 17), V(8.3, 41, 14), u), V(8, 0, 2), 175, 45); }   // far enough back that the puddle and all its grains sit in frame (grains keep their real size)
  return step; }
const ROCK_G = GR.reduce((b, G) => G.L.distanceTo(V(10, 0, 5)) < b.L.distanceTo(V(10, 0, 5)) ? G : b, GR[0]);   // a grain in the middle of the -9 shot
const onScreen = (p) => { const [x, y] = proj(p.x, p.y, p.z); return [clamp(x, 80, 1000), clamp(y, 200, 1350)]; };
function overlay(t) {
  const sh = shotOf(t), S = i => SHOTS[i][1], NEXT = i => SHOTS[i + 1]?.[1] ?? DUR;
  // doorstep and cutaway: ICE stays on across the cut into the cutaway
  if (sh === 0) { const iceA = win(t, T.icy, NEXT(1) + 1, .35, .3); label('ICE', 250, 1180, 'center', onScreen(V(-6, glazeH(-6, 9), 9)), '#bfe9ff', iceA);
    label('SALT', 780, 560, 'center', [...proj(GR[0].L.x, GR[0].L.y, GR[0].L.z)], '#ffffff', win(t, T.saltThere, NEXT(0))); }
  if (sh === 1) { label('ICE', 250, 1180 + 100 * ss(T.thin, T.thin + .6, t), 'center', onScreen(V(-3, 1.6, 17)), '#bfe9ff', 1 - ss(NEXT(1) - .3, NEXT(1), t));
    label('LIQUID WATER', 540, 560, 'center', [...proj(-4, FILM_Y + FILM_TH * .6, 17)], '#7fe6ff', win(t, T.liquid, NEXT(1))); }
  if (sh >= 2 && sh <= 5) {
    const molA = (a, b) => win(t, a, b);
    if (sh === 2) { const w = P[NS + 40] ?? V(0, 5, LZ);
      label('WATER', 200, 640, 'center', [...proj(-10, 4.5, LZ - 1)], '#7fe6ff', molA(S(2) + .15, NEXT(2)));
      label('ICE', 200, 1260, 'center', [...proj(-9, -8, LZ)], '#bfe9ff', molA(T.brk, NEXT(2)));
      text('0 °C', 540, 430, 96, '#ffffff', 'center', molA(T.zero, NEXT(2))); }
    const rateA = sh === 2 ? 1 : sh >= 4 ? 1 : 0;
    if (rateA) { const aU = sh === 2 ? molA(T.brk, NEXT(2)) : molA(S(4), NEXT(5)), aD = sh === 2 ? molA(T.lock1, NEXT(2)) : molA(S(4), NEXT(5));
      label('BREAK FREE', 280, 270, 'center', null, COL.leave, aU); arrow(280, 480, 280, 330, COL.leave, aU);
      label('LOCK ON', 800, 270, 'center', null, COL.join, aD); arrow(800, 310, 800, 310 + downLen(t), COL.join, aD); }
    if (sh === 3) { const na = ions.find(I => I.view && I.na), cl = ions.filter(I => I.view && !I.na)[1];
      label('SODIUM +', 290, 300, 'center', onScreen(ionPos(na, t)), '#c7a8ff', molA(T.sodium, NEXT(3)));
      label('CHLORIDE −', 790, 300, 'center', onScreen(ionPos(cl, t)), '#7dffb0', molA(T.chloride, NEXT(3))); }
    if (sh >= 4) { label('SALTY WATER', 330, 650, 'center', [...proj(-6, 3, LZ - 1)], '#9ff5ff', molA(T.salty1, NEXT(5))); } }
  if (sh === 7) { label('WATER', 260, 520, 'center', [...proj(PUD.A.x, .5, PUD.A.z)], '#bfe9ff', win(t, S(7) + .1, NEXT(7)));
    label('SALTY WATER', 740, 380, 'center', [...proj(PUD.B.x - 2, .5, PUD.B.z)], '#9ff5ff', win(t, S(7) + .1, NEXT(7)));
    label('0 °C', 260, 1200, 'center', null, '#ffffff', win(t, T.freezes + .3, NEXT(7))); }
  // one temperature readout: -9 replaced by -21 on the very next frame
  if (t >= T.nine && t < T.m21) text('−9 °C', 540, 330, 130, '#cfeaff', 'center', ss(T.nine, T.nine + .35, t));
  if (t >= T.m21 && t < NEXT(9)) text('−21 °C', 540, 330, 130, '#cfeaff', 'center', 1 - ss(NEXT(9) - .3, NEXT(9), t));
  if (sh === 8) label('ROCK SALT', 300, 560, 'center', [...proj(ROCK_G.L.x, ROCK_G.L.y + ROCK_G.s * .45, ROCK_G.L.z)], '#ffffff', win(t, T.rock, NEXT(8)));
  if (sh === 10) label('OTHER SALTS', 300, 860, 'center', [...proj(SPRAY_AIM.x, SPRAY_AIM.y, lorryZ(t) + SPRAY_AIM.z)], '#ffffff', win(t, T.other, NEXT(10)));
}

// =====================================================================================
const EVENTS = [[.15, 'shimmer', 'frozen doorstep'], [T.fall + 1.1, 'tick', 'grains land on the ice'], [T.closer, 'whoosh', 'into the ice'], [T.film, 'shimmer', 'film of water spreads'],
  [T.molStart, 'whoosh', 'molecular scale'], [T.swap, 'pop', 'first swap'], [T.lock1, 'tick', 'lock back on'], [T.zero, 'chime', 'zero degrees'],
  [T.grain, 'whoosh', 'salt crystal falls'], [T.lands, 'thud', 'crystal lands in film'], [T.splits, 'pop', 'ions split apart'], [T.pull, 'purr', 'water shells form'],
  [T.fewer, 'tick', 'fewer lock on'], [T.turnsW, 'rise', 'ice edge retreats'], [T.night, 'whoosh', 'night'], [T.freezes, 'shimmer', 'water freezes'],
  [T.once, 'whoosh', 'down to the ground'], [T.nine, 'tick', 'minus nine'], [T.m21, 'tick', 'minus twenty-one'], [T.solid, 'shimmer', 'puddle locks solid'],
  [T.roads, 'rumble', 'gritting lorry'], [T.other, 'buzz', 'spinner spreads salt'], [T.kq, 'whoosh', 'back to the doorstep'], [END + .5, 'shimmer', 'fresh handful, loop']];
function selfCheck() { const out = [];
  if (NS !== 8 * NX * NY * NZ) out.push(`ice sites ${NS}, expected ${8 * NX * NY * NZ}`);
  if (nb.some(n => n !== 4)) { const hst = {}; nb.forEach(n => hst[n] = (hst[n] || 0) + 1); out.push('an ice molecule does not have four neighbours ' + JSON.stringify(hst) + ' edges ' + edges.length); }
  if (donors.some(d => d.length !== 2)) out.push('ice rule broken: an oxygen without exactly two hydrogens');
  const ang = HL[0].angleTo(HL[1]) * 180 / PI; if (Math.abs(ang - 104.5) > .1) out.push(`H-O-H angle ${ang}`);
  if (ions.filter(I => I.na).length !== 13 || ions.length !== 27) out.push('salt block is not 13 Na + 14 Cl');
  const ctr = ions.find(I => I.o.length() < .01); if (ions.filter(J => J.na !== ctr.na && Math.abs(J.o.distanceTo(ctr.o) - NACL) < .01).length !== 6) out.push('centre ion does not touch six of the other kind');
  if (!(R_NA < R_CL)) out.push('sodium must be drawn smaller than chloride');
  const cnt = (a, b, k) => HLITE.filter(h => h.kind === k && h.t0 >= a && h.t0 < b).length;
  const eqL = cnt(T.swap, T.grain - .3, 'leave'), eqJ = cnt(T.swap, T.grain - .3, 'join'); if (Math.abs(eqL - eqJ) > 1) out.push(`at 0 deg leaving ${eqL} vs joining ${eqJ}: must keep pace`);
  const kL = cnt(T.still, T.weak, 'leave'), kJ = cnt(T.still, T.weak, 'join'); if (!(kJ < kL)) out.push(`with salt, joins ${kJ} must be fewer than leaves ${kL}`);
  if (!HLITE.some(h => h.kind === 'join' && Math.abs(h.t0 - T.lock1) < .3)) out.push('no molecule locks on at "lock"');
  for (let t = T.grain; t < T.night; t += .25) for (const I of ions) { const p = ionPos(I, t); if (p.y - I.r < -meltDepth(t) + 1.2 && Math.abs(p.x) < LX / 2) out.push(`ion inside the ice at ${t.toFixed(2)}`); }
  out.push(...grows('melted depth', meltDepth, T.still, DUR), ...grows('frost', frostAmt, T.night, T.roads), ...grows('salty puddle frozen', pudBFrozen, T.cmp, T.roads), ...grows('plain puddle frozen', pudAFrozen, T.cmp, T.once));
  if (Math.abs(DUR - (END + 2.5)) > .01) out.push('duration must be END + 2.5');
  if (melted.size !== MELT_COLS.length || MELT_COLS.length < 6) out.push(`top bilayer: ${melted.size} of ${MELT_COLS.length} columns melted`);
  if (MELT_COLS.some(c => c.sites.some(s => occ[s] >= 0))) out.push('a melted column was refilled');
  if (dipK(T.night - .5) !== 0 || dipK(T.night + .5) !== 0 || dipK(T.night) !== 1) out.push('dip through dark must sit on the night cut only');
  if (!(dil(T.weak + 2) > 1.6 && dil(T.weak - .01) === 1)) out.push('ions must spread out on "weak", not before');
  return [...new Set(out)].slice(0, 12); }
run({ duration: DUR, shots: SHOTS, events: EVENTS, draw3D, overlay, selfCheck,
  expect: [['ICE', T.icy + .6], ['SALT', T.saltThere + .6], ['LIQUID WATER', T.liquid + .6], ['WATER', T.molStart + .7], ['BREAK FREE', T.brk + .6], ['LOCK ON', T.lock1 + .6],
    ['0 °C', T.zero + .6], ['SODIUM +', T.sodium + .6], ['CHLORIDE −', T.chloride + .6], ['BREAK FREE', T.fewer + .3], ['LOCK ON', T.lock2 + .3], ['SALTY WATER', T.salty1 + .6],
    ['WATER', T.freezes], ['SALTY WATER', T.lower], ['0 °C', T.lower], ['−9 °C', T.nine + .6], ['ROCK SALT', T.rock + .6], ['−21 °C', T.m21 + .6], ['OTHER SALTS', T.other + .6]] });
