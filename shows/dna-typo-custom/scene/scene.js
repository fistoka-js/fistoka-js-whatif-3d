// A typo in your DNA. One cell, one ladder; the bad rung is IE. Rungs are numbered i, going DOWN the screen.
// Ladder, unzipper, copiers, letters and cell are taken from shows/dna-custom/scene/scene.js. Sources for the shapes and directions:
//  right-handed, 0.34 nm per rung, 10 rungs and 3.4 nm per turn, 2 nm wide, major and minor groove, strands antiparallel,
//  A-T two bonds, G-C three bonds: https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing
//  wide groove 2.2 nm, narrow 1.2 nm: https://en.wikipedia.org/wiki/Nucleic_acid_double_helix
//  smooth side made towards the fork, short pieces away from it: https://openstax.org/books/biology-2e/pages/14-4-dna-replication-in-prokaryotes
//  letters added only at the 3' end, different copiers on the two sides: .../14-5-dna-replication-in-eukaryotes
//  unzipper = ring of six parts in two tiers, around the smooth side's old strand: https://pmc.ncbi.nlm.nih.gov/articles/PMC4812828
//  the checker and the repair crew take out NEW letters only; the crew works after copying: .../14-6-dna-repair
//  splitting: nucleus wall opens, chromosomes (46, two joined halves each) line up, halves pull apart arms trailing, middle pinches, walls re-form: .../10-2-the-cell-cycle
import { THREE, run, look, V, ss, mix, clamp, curve, rng, envMap, glowSprite, renderer, text, circle, proj, at, end, END, grows, mk, tex, g as ctx, TAU, PI } from '/starter/stage.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const DUR = +(END + 2.5).toFixed(2);
// ---------- keyed tables ----------
const STEP = .34, PER_TURN = 10, D = TAU / PER_TURN, GROOVE = 25 * PI / 180, MID = 28;     // 1 unit = 1 nm; strands 130 deg apart round the axis: 1.2 nm and 2.2 nm grooves
const I0 = 7, IMIN = -16, IMAX = 56, CUT = [15, 41], IE = 28, WRONG = 'C', MISSED = { by: 16, L: 'G' };   // first opened rung; rungs that exist in close shots; rungs shown inside a whole cell; the mistake; the other mistake the crew finds: 16 rungs further down, a G facing a T
const COL = { A: '#58c93a', T: '#f0463c', C: '#2f7df5', G: '#f7ac1c' }, OLD = '#f1dfb8', NEW = '#c05cff';
const PAIR = { A: 'T', T: 'A', C: 'G', G: 'C' };
const SHOTS = [['typo', 0], ['wear', at('It has to')], ['split', at('New ones')], ['dive', at('But before')], ['unzip', at('First')], ['bare', at('Now each side')], ['rule', at('The rule')], ['slide', at('So more')], ['wrong', at('And this')],
  ['race', at('At first')], ['marks', at('In a single')], ['shake', at('So why')], ['check', at('Because the')], ['crew', at('Then a repair')], ['split2', at('Now the cell')], ['end', at('And almost')]];
const S0 = Object.fromEntries(SHOTS), shotAt = t => SHOTS.findLast(s => t >= s[1] - 1e-6)?.[0] ?? 'typo';
const LADDER = ['typo', 'race', 'crew', 'end'], FORK = ['dive', 'unzip', 'bare', 'rule', 'slide', 'wrong', 'check'];
const T = { typo: at('typo'), cancer: at('cancer'), copying: at('copying'), wear: at('wear out'), repl: at('replace'), n330: at('330'), day: at('every day'),
  unz: at('unzips'), open: end('middle'), miss: at('missing'), bare: end('partners'), ta0: at('A goes with T'), ta: at('T', 1) + .12, gc0: at('C goes with G'), gc: at('G', 1) + .1, behind: at('So more'), slide: at('slide along'), wrong: at('goes wrong') + .3,
  mistake: at('mistake'), tens: at('tens of thousands'), apart: at('falling apart'), check: at('check their'), fit: at('not fit'), back: at('backs up'), cut: at('cuts it out'), again: at('again') + .12, click: at('again') + .3,
  hunt: at('hunts for'), missed: at('missed'), full: at('full copy'), gone: at('already gone'), green: at('gone') };
const seqA = (() => { const r = rng(41), o = {}; for (let i = IMIN; i <= IMAX; i++) o[i] = 'ATCG'[Math.floor(r() * 4)];
  return Object.assign(o, { 6: 'C', 7: 'T', 8: 'G', 9: 'A', 26: 'A', 27: 'G', 28: 'T', 29: 'A', 30: 'G' }); })(), N = IMAX - IMIN + 1, sq = i => seqA[((i - IMIN) % N + N) % N + IMIN];   // 7, 8 = the spoken pairs
const lin = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K.at(-1)[1]; };
const soft = (f, t, w) => { let s = 0; for (let k = -4; k <= 4; k++) s += f(t + k / 8 * w); return s / 9; };
const fade = (t, a, z, w = .3) => ss(a, a + w, t) * (1 - ss(z - w, z, t));
const FK = [[T.unz + .2, I0], [T.open, 13], [T.bare, 18], [T.behind, 26], [T.slide, 29], [T.wrong - .4, 38], [T.wrong, 40], [T.back, 41], [T.again, 43], [T.again + 1.6, 62]];
const fork = t => soft(x => lin(FK, x), t, .4);
// arrival time of every new letter. Smooth side: rung number rises (towards the fork). Short pieces: each falls (away from the fork)
const lead = {}, lag = {}, spread = (o, a, b, t0, t1) => { const n = Math.abs(b - a), s = Math.sign(b - a); for (let k = 0; k <= n; k++) o[a + s * k] = mix(t0, t1, k / n); };
spread(lead, IMIN, 6, T.behind - .55, T.slide - .05); lead[7] = T.ta; lead[8] = T.gc; spread(lead, 9, 27, T.slide + .18, T.wrong - .45); lead[IE] = T.again; spread(lead, 29, IMAX, S0.crew + .6, S0.crew + 2.3);   // none flies in before the cut: the finished pair is what is left to see
const FRAG = [[IMIN, 13], [14, 20], [21, 27], [28, 34], [35, 41], [42, 48], [49, IMAX]], S = T.slide, HOLD = S0.check;
spread(lag, 13, IMIN, S + .2, S + 1.5); spread(lag, 20, 14, S + 1.1, S + 2.05); spread(lag, 27, 21, S + 2.15, S + 3.2); spread(lag, 34, 28, HOLD + .4, HOLD + 2);
spread(lag, 41, 35, T.again + .5, T.again + .9); spread(lag, 48, 42, T.again + 1.1, T.again + 1.4); spread(lag, IMAX, 49, T.again + 1.8, T.again + 2.1);
const JOIN = [S + 2.3, HOLD - 1, HOLD + 2.2, 99, 99, 99];
// the repair crew's short stretch of the new side: out, then refilled in the same order as copying
const PATCH = [IE - 3, IE + 3], outK = (i, t) => ss(T.hunt + .22, T.hunt + .75, t), carry = k => -3.6 * ss(.45, 1, k), refill = i => T.missed - .05 + (i - PATCH[0]) * .065;
// camera of each shot: [time, distance, rung in the middle, x, turn to the side, tilt from above]
const P0 = [9.1, 27.6, -.4, 0, .05];
const coilC = { x: 0, y: 0 };   // filled in below: the first mark on the long DNA
const CAMS = { typo: [[0, ...P0], [T.typo, 8.9, 27.9, -.4, 0, .03], [T.typo + .45, 7.4, 28, -.52, 0, 0], [at('The wrong') + .05, 7.5, 28, -.5, 0, 0], [T.cancer, 26, 28, 0, 0, 0], [end('cancer'), 38, 28, 0, .1, .02], [T.copying + .1, 58, 28, 0, .16, .05], [S0.wear, 92, 28, 0, .1, .08]],
  wear: [[S0.wear, 42, 28, 0, -.3, .1], [T.wear, 35, 28, 0, -.1, .04], [T.repl, 33, 28, 0, 0, 0], [T.n330 + .1, 90, 28, 0, .05, .02], [T.day, 215, 28, 0, .12, .06], [S0.split, 290, 28, 0, .14, .06]],
  split: [[S0.split, 32, 28, 0, .25, .2], [at('split'), 44, 28, 0, .08, .12], [at('two,') + .35, 66, 28, 0, 0, .06], [S0.dive, 60, 28, 0, -.12, .04]],
  dive: [[S0.dive, 50, 28, 0, .2, .05], [at('split', 2), 31, 28, 0, .05, 0], [at('copy') + .1, 12.8, 27, 0, 0, 0], [S0.unzip, 11.5, 19, 0, 0, 0]],
  unzip: [[S0.unzip, 16.5, 9, 0, 0, .05], [at('tiny') + .2, 17, 6.5, 0, 0, .05], [T.unz, 16.5, 5.6, .1, 0, .05], [T.open, 18.5, 8.5, 0, 0, .03]],
  bare: [[S0.bare, 14, 7, .9, -.25, .05], [T.miss, 12.5, 9.5, 1.1, -.1, .02], [T.bare, 19, 10.5, 0, .1, 0], [S0.rule, 19, 10.8, 0, .1, 0]],
  rule: [[S0.rule, 12, 7.6, 1.8, .15, .06], [T.ta0, 9.3, 7, 2, 0, 0], [T.ta + .2, 9, 7, 2, 0, 0], [T.gc0 + .1, 9, 7.9, 2, 0, 0], [S0.slide, 8.8, 7.8, 2, 0, 0]],
  slide: [[S0.slide, 17.5, 7, 0, 0, .02], [S + .2, 19, 9.5, 0, 0, .02], [S + 1.5, 18.5, 16, 0, .08, .02], [S0.wrong, 17.5, 22, .2, .05, .02]],
  wrong: [[S0.wrong, 12.5, 24, 1.25, .12, .02], [T.wrong - .25, 9.8, 27.6, 1.2, 0, 0], [T.wrong + .15, 9, 27.8, 1.05, 0, 0], [S0.race, 8.6, 27.9, .95, 0, 0]],
  race: [[S0.race, 13.5, 28, 0, .5, -.62], [at('every hundred'), 11.5, 28, 0, .3, -.8], [T.mistake - .35, 12, 28, -.2, -.25, -.7], [T.mistake + .15, 8.8, 28, -.4, .05, -.12], [S0.marks, 7.8, 28, -.5, -.05, 0]],
  marks: [[S0.marks, 7.5, 28, 0, .1, 0], [at('single') + .15, 14, 28, 0, .05, 0], [T.tens - .05, 38, 28, 0, 0, .02], [S0.shake, 33, 28, 0, -.12, .04]],
  shake: [[S0.shake, 62, 28, 0, .3, .1], [T.apart, 40, 28, 0, .1, .04], [S0.check, 37, 28, 0, 0, .02]],
  check: [[S0.check, 13, 26.4, 1.2, 0, 0], [T.check, 11.6, 26.2, 1.15, 0, 0], [T.fit - .3, 11, 27, 1.15, 0, 0], [T.fit + .2, 8.8, 27.9, .95, 0, 0], [T.back, 9.4, 27.6, 1.05, 0, 0], [T.cut, 10, 27.6, 1.05, .12, 0], [T.again - .25, 10.6, 27.8, 1.1, .05, 0], [T.again + .15, 9, 28, 1, 0, 0], [S0.crew, 9.6, 28.6, 1, 0, 0]],
  crew: [[S0.crew, 17, 22, 0, -.3, .05], [T.hunt, 12.5, 26.5, 0, -.12, .03], [T.hunt + .5, 11.4, 27.8, -.2, .05, .02], [S0.split2, 10.6, 28, -.1, .12, .02]],
  split2: [[S0.split2, 21, 28, 0, -.35, .34], [at('split', 3) + .1, 26, 28, 0, -.25, .28], [at('each new') + .25, 66, 28, 0, -.05, .1], [S0.end, 58, 28, 0, .06, .03]],
  end: [[S0.end, 44, 28, 0, .15, .04], [at('almost') + .1, 33, 28, 0, .05, 0], [at('typo', 2) + .2, 10.5, 27.8, 0, 0, 0], [T.gone, 8.9, 27.9, -.05, 0, 0], [DUR, ...P0]] };
const RUSH = [[S0.race - .3, 52], [T.mistake - .3, 30], [T.mistake + .1, 28]];                // the race: about a quarter of a rung per frame, so it does not flicker
function camAt(t) { const id = shotAt(t), K = CAMS[id], c = [1, 2, 3, 4, 5].map(k => k === 1 ? Math.exp(curve(K.map(r => [r[0], Math.log(r[1])]), t)) : curve(K.map(r => [r[0], r[k]]), t));
  if (id === 'race') c[1] = soft(x => lin(RUSH, x), t, .5); if (id === 'marks') { const e = 1 - ss(at('single'), T.tens - .1, t); c[1] = MID - coilC.y / STEP * e; c[2] = coilC.x * e; } return c; }
const apart = t => curve([[T.unz, 1.3], [T.open, 1.75], [T.bare, 2], [T.slide, 1.9], [S0.wrong, 1.5], [T.wrong, 1.3]], t);
const phase = t => curve([[S0.dive, -1.7], [T.unz - .1, 0]], t);                              // turn of the uncopied ladder; 0 while it is open, so the letters face us
const OM = .19, PH0 = -.22;                                                                 // steady turn of the closed ladder; same angle and speed in the first and last frame
const phLad = t => { const id = shotAt(t); return id === 'typo' ? PH0 + OM * t : id === 'end' ? PH0 + OM * (t - DUR) : id === 'race' ? .3 * (t - T.mistake - .2) : .06 * (t - T.hunt) - .05; };

// ---------- where everything is ----------
const sp = (x, w = 1.5) => w * Math.log(1 + Math.exp(clamp(x / w, -40, 40))), yOf = i => (MID - i) * STEP;
const flat = t => curve([[T.open, 12], [T.bare, 20], [T.behind, 26], [T.wrong, 28]], t);      // rungs behind the unzipper before the finished ladders twist again
const openAt = (i, t) => { const u = fork(t) - i, up = mix(I0, IMIN - 8, ss(T.unz + .1, T.unz + 1.9, t)); return ss(-.5, 9, u) * ss(0, 6, i - up); };   // 0 = still a ladder, 1 = fully apart
const frame = (i, t, side) => { const u = fork(t) - i, k = 1 - ss(T.unz, T.unz + 1.7, t);
  return { x: side * apart(t) * openAt(i, t), y: yOf(i), phi: phase(t) + D * (u < 0 ? u : k * u + (1 - k) * sp(u - flat(t))) }; };
const M4 = () => new THREE.Matrix4(), ry = a => M4().makeRotationY(a), tr = (x, y, z) => M4().makeTranslation(x, y, z), ZT = -.16, ZB = -Math.tan(GROOVE);
const flipY = ry(PI), flipZ = M4().makeRotationZ(PI);
// one letter with its piece of side rail. s: -1 = on the left of its ladder, 1 = on the right. dir: which way its rail runs, 1 = up
const nuc = (list, L, s, f, i, str, dir, o = {}) => { const M = tr(f.x, f.y, f.z ?? 0).multiply(ry(f.phi)), off = o.off ?? V(0, 0, 0), sc = o.sc ?? 1; if (sc <= .001) return;
  if (o.off || o.rot || sc !== 1) M.multiply(tr(s * .5 + off.x, off.y, off.z)).multiply(M4().makeRotationFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0])))).multiply(M4().makeScale(sc, sc, sc)).multiply(tr(-s * .5, 0, 0));
  const tile = M.clone().multiply(tr(s, 0, ZT)); if (s > 0) tile.multiply(flipY); const sugar = M.clone().multiply(tr(s * .87, 0, ZB * .62)); if (dir < 0) sugar.multiply(flipZ);
  const q = { L, i, str, dir, tile, sugar, bead: V(s, 0, ZB).applyMatrix4(M), sc, b: o.b ?? 1, placed: o.placed ?? true, c: V(s * .5, 0, 0).applyMatrix4(M) }; list.push(q); return q; };
// proof-reading: a light steps from letter to letter and stops on the bad one
const TICK = [.06, .34, .62].map(k => T.check + k), PROBE = [[T.check - .3, IE - 3], [TICK[0] + .06, IE - 3], [TICK[1] - .04, IE - 2], [TICK[1] + .06, IE - 2], [TICK[2] - .04, IE - 1], [TICK[2] + .08, IE - 1], [at('If a letter') + .2, IE]];
const probe = t => lin(PROBE, t), probeOn = t => fade(t, T.check - .2, T.fit + .1), alarm = t => fade(t, T.fit - .1, T.cut + .3) * (.5 - .5 * Math.cos((t - T.fit + .1) * TAU * 2.2));
const judder = t => fade(t, T.wrong - .02, T.wrong + .55, .15) * Math.sin(t * 27) + fade(t, T.fit - .1, T.back, .15) * Math.sin(t * 27);
const R0 = rng(77), rand = Array.from({ length: 900 }, () => R0() - .5);
// path of a loose letter into its gap: from the dim background, between the two sides, into place
const fly = (i, s, k, key) => { const e = k * k * (3 - 2 * k), a = (1 - e) ** 2, b = 2 * e * (1 - e), r = n => rand[(Math.abs(i * 7 + key * 131) + n * 13) % 900];
  return { off: V(s * (a * (1.9 + r(1)) + b * .9), a * (-1 + 3 * r(2)) + b * -.2, a * -3.8 + b * .9), rot: [(1 - e) * r(3) * 1.2, (1 - e) * r(4) * 1.4, (1 - e) * r(5) * 1.6], sc: ss(0, .3, k), placed: k >= 1 }; };
const LOOSE = Array.from({ length: 72 }, (_, n) => ({ L: 'ATCG'[n % 4], x: (R0() - .5) * 8.4, y: R0(), z: -2.9 - R0() * 3.2, a: R0() * TAU, b: R0() * TAU, t0: R0() * .9 - .5 }));
// how the wrong letter sits: pushed out, tilted, never touching its partner, always trembling
const crook = t => ({ off: V(-.35, -.05, .3), rot: [.05 * Math.sin(t * 3.1), -.12, .3 +.06 * Math.sin(t * 7) + .03 * Math.sin(t * 17)] });
const beat = t => .5 + .5 * Math.cos(t * TAU * 1.1);                                          // the white pulse; full at t = 0

function forkState(t) { const list = [], id = shotAt(t), [d, ci] = camAt(t), F = fork(t), [lo, hi] = id === 'dive' && d >= 14 ? CUT : [IMIN, IMAX];
  const scan = i => 1 + .9 * probeOn(t) * Math.exp(-((i - probe(t)) ** 2) * 2.5);
  // "A goes with T, C goes with G": the spoken pair comes forward and stays lit, all the rest goes dim
  const out2 = i => i === 7 ? ss(T.ta0 - .3, T.ta0 + .1, t) * (1 - .55 * ss(T.gc0 - .1, T.gc0 + .2, t)) * (1 - ss(S0.slide - .02, S0.slide, t)) : i === 8 ? ss(T.gc0 - .25, T.gc0 + .1, t) * (1 - ss(S0.slide - .02, S0.slide, t)) : 0, hush = ss(S0.rule + .2, T.ta0, t) * (t < S0.slide ? 1 : 0), dimmed = i => 1 - .72 * hush * (1 - out2(i));
  const fwd = (i, o = {}) => { const k = out2(i); return k > 0 ? { ...o, off: (o.off ?? V(0, 0, 0)).add(V(0, 0, .75 * k)) } : o; }, snap = T0 => ss(T0 - .05, T0, t) * (1 - ss(T0, T0 + .5, t)) * .7;
  for (let i = lo; i <= hi; i++) { const f = frame(i, t, -1), g = frame(i, t, 1);
    nuc(list, seqA[i], -1, f, i, 'A', -1, { b: 1 - .72 * hush }); nuc(list, PAIR[seqA[i]], 1, g, i, 'B', 1, { ...fwd(i), b: scan(i) * dimmed(i) * (1 + .4 * out2(i)) });
    const k1 = clamp((t - lead[i]) / (i === 7 || i === 8 ? .62 : i < 7 ? .4 : .6) + 1), k2 = clamp((t - lag[i]) / .55 + 1);
    const o = fwd(i, k1 < 1 ? fly(i, -1, k1, 1) : {});
    if (i === IE) o.off = (o.off ?? V(0, 0, 0)).add(V(-.22 + .255 * ss(T.click - .07, T.click, t), 0, 0));   // the right letter stops short, then clicks home, closing the usual hairline too
    if (k1 > 0) nuc(list, seqA[i], -1, g, i, 'NR', -1, { ...o, b: (scan(i) + snap(i === IE ? T.click : lead[i])) * dimmed(i) * (1 + .4 * out2(i)) });
    if (k2 > 0) nuc(list, PAIR[seqA[i]], 1, f, i, 'NL', 1, { ...(k2 < 1 ? fly(i, 1, k2, 2) : {}), b: 1 + snap(lag[i]) }); }
  // the wrong letter: lands badly, sits crooked, is cut out and drifts off
  const kw = clamp((t - T.wrong) / .7 + 1); if (kw > 0 && t < T.cut + 2) { const g = frame(IE, t, 1), f = fly(IE, -1, kw, 3), c = crook(t), pop = ss(T.cut, T.cut + .4, t), out = ss(T.cut + .3, T.cut + 1.2, t), sit = ss(.6, 1, kw);
    nuc(list, WRONG, -1, g, IE, 'X', -1, { off: f.off.add(c.off.multiplyScalar(sit)).add(V(-.1 * pop - .5 * out, -1.5 * out, 1.3 * pop - 3.6 * out * out)), b: 1 + .5 * alarm(t), rot: [f.rot[0] + c.rot[0] * sit + out * .5, f.rot[1] + c.rot[1] * sit, f.rot[2] + c.rot[2] * sit + out * 1.3], sc: f.sc * (1 - ss(T.cut + .8, T.cut + 1.3, t)), placed: kw >= 1 && t < T.cut }); }
  if (t > T.bare - .6) for (const [n, q] of LOOSE.entries()) { const t0 = T.bare + q.t0, k = ss(t0, t0 + .6, t) * (id === 'rule' ? .8 : 1); if (k <= 0) continue;   // loose letters
    const span = 15, y0 = yOf(ci) - 1, y = y0 + (((q.y * span - y0 + .3 * t) % span) + span) % span - span / 2, x = q.x + .25 * Math.sin(t * .6 + q.a), px = d / (d - q.z), cx = camAt(t)[2];
    const near = 1 - ss(.9, 1.5, Math.hypot(cx + (x - cx) * px - .4, yOf(ci) + (y - yOf(ci)) * px - yOf(IE)));   // no loose letter behind the wrong one while it is talked about
    nuc(list, q.L, n % 2 ? 1 : -1, { x, y, z: q.z, phi: .45 * Math.sin(t * .5 + q.b) }, null, 'free', 1, { rot: [.3 * Math.sin(t * .9 + q.a), 0, .6 * Math.sin(t * .8 + q.b)], sc: k * (t > S0.wrong ? 1 - near : 1), placed: false, b: (1 - .4 * ss(T.behind, T.slide, t)) * (1 - .75 * hush) }); }
  return { list, F, lo, hi }; }
// a finished ladder: old side right (cream), new side left (purple)
function ladState(t) { const list = [], id = shotAt(t), [d, ci] = camAt(t), [lo, hi] = id === 'race' ? [Math.floor(ci) - 62, Math.ceil(ci) + 12] : (id === 'typo' || id === 'end') && d >= 14 ? CUT : [IE - 26, IE + 26], ph = phLad(t);
  const tw = x => id === 'crew' ? x - 3.6 * Math.tanh(x / 5) : x;                             // the crew holds its stretch a little unwound
  const L = i => sq(id === 'crew' ? i + MISSED.by : i);                                       // the crew works on another place of the ladder: other letters
  for (let i = lo; i <= hi; i++) { const g = { x: 0, y: yOf(i), phi: ph - D * tw(i - IE) }; nuc(list, PAIR[L(i)], 1, g, i, 'B', 1);
    const inP = id === 'crew' && i >= PATCH[0] && i <= PATCH[1], k = inP ? outK(i, t) : 0, o = { off: V(-1.5 * k, .35 * k + .1 * k * (IE - i), 1.7 * k), sc: 1, rot: [0, 0, .35 * k] }, bad = i === IE && id !== 'end';
    if (inP) { const kr = clamp((t - refill(i)) / .3 + 1); if (kr > 0 && k >= 1) nuc(list, L(i), -1, g, i, 'NR', -1, { ...(kr < 1 ? fly(i, -1, kr, 4) : {}), b: 1 + .8 * ss(.8, 1, kr) * (1 - ss(refill(i), refill(i) + .4, t)) }); }
    if (inP && k >= 1) continue;
    g.x = carry(k);                                                                           // the cut stretch leaves the picture in one piece, with the machine that pulls it
    if (bad) { const c = crook(t); if (id === 'race') c.off.add(V(0, -.06, .2));   // seen from the side here: its teeth must clear the letter above
      if (id === 'crew') { c.off.add(V(-.17, -.03, 0)); c.rot[2] -= .06; }                      // a G is longer than a C
      nuc(list, id === 'crew' ? MISSED.L : WRONG, -1, g, i, 'X', -1, { off: c.off.add(o.off), rot: c.rot.map((r, n) => r + o.rot[n]), sc: o.sc, b: 1 + .35 * beat(t), placed: k < .02 }); }
    else nuc(list, L(i), -1, g, i, k > 0 ? 'S' : 'NR', -1, k > 0 ? { ...o, placed: false } : {}); }
  return { list, F: 0, lo, hi }; }
// the one typo on the folded-up DNA: the same crooked C, small, in front of its place there
const markSize = t => .3 * Math.sqrt(Math.max(1, camAt(t)[0] / 7.5));                          // grows a little as the camera pulls back, so it can still be read
const markPos = t => marks.userData.first.clone().add(V(0, 0, 1.2 * markSize(t)));             // in front of the strands and of its own white glow
const markState = t => { const list = [], f = markPos(t); nuc(list, WRONG, -1, { x: f.x, y: f.y, z: f.z, phi: 0 }, null, 'mark', -1, { off: V(.5, 0, 0), rot: crook(t).rot, sc: markSize(t) * (1 - ss(T.tens, T.tens + .2, t)) }); return { list, F: 0, lo: 1, hi: 0 }; };
const state = t => { const id = shotAt(t); return id === 'marks' ? markState(t) : LADDER.includes(id) ? ladState(t) : FORK.includes(id) ? forkState(t) : { list: [], F: 0, lo: 0, hi: 0 }; };

// ---------- picture ----------
const scene = new THREE.Scene(); scene.environment = envMap; scene.environmentIntensity = .75; scene.fog = new THREE.Fog('#1f5276', 20, 40);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const sun = new THREE.DirectionalLight('#fff1dc', 2.6), rimL = new THREE.DirectionalLight('#69c8ff', 2.2), low = new THREE.DirectionalLight('#ff8fd0', .8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
scene.add(sun, sun.target, rimL, rimL.target, low, low.target, new THREE.HemisphereLight('#bfe0ff', '#4a2f66', .7));
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;
// soft glowing nucleus fluid behind everything
const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false, uniforms: { p: { value: V(0, 0, 0) }, t: { value: 0 }, c: { value: 0 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader: `varying vec2 v;uniform vec3 p;uniform float t,c;${NOISE}
  void main(){vec2 q=(v-.5)*vec2(1.,1.78);vec3 w=vec3(q*3.2+p.xy*.16,t*.05);float a=fb(w+fb(w*1.4+3.)*1.3),b=fb(w*2.3+9.);
  vec3 col=mix(vec3(.018,.07,.17),vec3(.05,.24,.38),smoothstep(.3,.75,a));col=mix(col,vec3(.24,.1,.36),smoothstep(.45,.8,b)*.7);
  col+=vec3(.12,.3,.42)*exp(-dot(q-vec2(0.,.16),q-vec2(0.,.16))*3.2)*(.65+.7*a);col+=vec3(.42,.3,.2)*exp(-length(q-vec2(-.45,.85))*2.4)*.8;
  vec3 cc=mix(vec3(.02,.07,.13),vec3(.07,.17,.24),a);col=mix(col*.8,cc,c);col*=1.-.4*dot(q,q)*.7;gl_FragColor=vec4(col,1.);}` })); back.frustumCulled = false; back.renderOrder = -20; scene.add(back);

// tiles: A and T meet in two round knobs (two bonds), C and G in three teeth (three bonds); A and G are the long ones
const HT = .29, TH = .15, edge = { A: y => .1 * Math.abs(Math.sin(TAU * y)) ** .8, G: y => .11 * (1 - Math.abs(((y * 3) % 1) * 2 - 1)) }; edge.T = edge.A; edge.C = edge.G;
const tileGeo = L => { const big = L === 'A' || L === 'G', s = new THREE.Shape(), r = .05, x0 = .2, y0 = -HT / 2, n = 48; s.moveTo(x0 + r, y0);
  for (let k = 0; k <= n; k++) { const y = k / n, e = edge[L](y); s.lineTo(big ? 1.085 + e : .885 - e, y0 + y * HT); }
  s.lineTo(x0 + r, y0 + HT); s.quadraticCurveTo(x0, y0 + HT, x0, y0 + HT - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return new THREE.ExtrudeGeometry(s, { depth: TH - .03, bevelEnabled: true, bevelThickness: .015, bevelSize: .01, bevelOffset: -.01, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -(TH - .03) / 2); };
const letterGeo = L => { const g = new THREE.PlaneGeometry(.27, .27), h = g.clone().rotateY(PI), x = L === 'A' || L === 'G' ? .62 : .49, z = TH / 2 + .004; g.translate(x, 0, z); h.translate(x, 0, -z);   // a separate, correctly written letter on each face, so none is ever mirrored
  const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...g.attributes[k].array, ...h.attributes[k].array]), k === 'uv' ? 2 : 3)); o.setIndex([...g.index.array, ...[...h.index.array].map(n => n + 4)]); return o; };
const letterTex = L => { const c = mk(256, 256), g = c.getContext('2d'); g.font = '900 236px "Segoe UI", Arial'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#101a3a'; g.fillStyle = '#fff'; g.strokeText(L, 128, 212); g.fillText(L, 128, 212); return tex(c); };
const inst = (geo, mat, n, shadow = true, to = scene) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = m.receiveShadow = shadow; const w = new THREE.Color(1, 1, 1); for (let k = 0; k < n; k++) m.setColorAt(k, w); to.add(m); return m; };
const tiles = {}, glyphs = {}; for (const L of 'ATCG') { tiles[L] = inst(tileGeo(L), new THREE.MeshPhysicalMaterial({ color: COL[L], emissive: COL[L], emissiveIntensity: .14, roughness: .34, clearcoat: .7, clearcoatRoughness: .25 }), 260);
  glyphs[L] = inst(letterGeo(L), new THREE.MeshBasicMaterial({ map: letterTex(L), alphaTest: .45, color: '#e8e8e8' }), 260, false); }
const railMat = c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .1, roughness: .38, clearcoat: .6, clearcoatRoughness: .3, sheen: .4 });
const penta = (() => { const s = new THREE.Shape(); [[0, .15], [.1, .03], [.075, -.1], [-.075, -.1], [-.1, .03]].forEach(([x, y], k) => k ? s.lineTo(x, y) : s.moveTo(x, y)); return new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: 2 }).translate(0, 0, -.025); })();   // the sugar, pointing the way its rail runs
const beads = inst(new THREE.SphereGeometry(.135, 20, 14), new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .7, clearcoatRoughness: .25 }), 700), sugars = inst(penta, new THREE.MeshPhysicalMaterial({ roughness: .45, clearcoat: .4, clearcoatRoughness: .4 }), 700);
// a tiny edge that mirrors the sun for one frame would flash through the bloom: cap the brightness
const cap = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.7));\n#include <opaque_fragment>'); }; }; [beads, sugars, ...Object.values(tiles)].forEach(m => cap(m.material));
class Path extends THREE.CatmullRomCurve3 { getPointAt(u, o) { return this.getPoint(u, o); } getTangentAt(u, o) { return this.getTangent(u, o); } }
const tubes = []; let tubeN = 0; const matOld = railMat(OLD), matNew = railMat(NEW), colOld = new THREE.Color(OLD), colNew = new THREE.Color(NEW); [matOld, matNew].forEach(cap);
const tube = (pts, mat, r = .095) => { if (pts.length < 2 || pts[0].distanceTo(pts[1]) < .002 && pts.length < 3) return; const m = tubes[tubeN] ??= (() => { const x = new THREE.Mesh(new THREE.BufferGeometry(), mat); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; scene.add(x); return x; })(); tubeN++; m.visible = true; m.material = mat; m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new Path(pts), Math.max(4, pts.length * 6), r, 9); };

// ---------- protein machines: surfaces wrapped round clouds of "atoms" ----------
const blob = (atoms, half, res = 92) => { const mc = new MarchingCubes(res, new THREE.MeshBasicMaterial(), false, false, 500000), f = mc.field, h = res / 2; f.fill(0);
  for (const [x, y, z, r] of atoms) { const c = [x, y, z].map(v => v / half * h + h), R = r / half * h, m = Math.ceil(R * 1.9), a = c.map(v => Math.max(1, Math.floor(v - m))), b = c.map(v => Math.min(res - 2, Math.ceil(v + m)));
    for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) f[k * res * res + j * res + i] += 80 * Math.exp(3 * (1 - ((i - c[0]) ** 2 + (j - c[1]) ** 2 + (k - c[2]) ** 2) / (R * R))); }
  mc.update(); const n = mc.count ?? mc.geometry.drawRange.count, g = new THREE.BufferGeometry(), p = mc.positionArray.slice(0, n * 3), q = mc.normalArray.slice(0, n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = p[i * 3] *= half, y = p[i * 3 + 1] *= half, z = p[i * 3 + 2] *= half, v = .84 + .16 * Math.sin(x * 3.1 + 1.7 * Math.sin(y * 2.3)) * Math.cos(z * 2.7 + y * 1.9); col[i * 3] = v; col[i * 3 + 1] = v * (.93 + .07 * Math.sin(y * 4 + z * 3)); col[i * 3 + 2] = v * (.95 + .1 * Math.cos(x * 3 - y * 2)); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); mc.geometry.dispose(); return g; };
const RA = rng(9), cloud = (cx, cy, cz, rx, ry2, rz, n, ar) => Array.from({ length: n * 6 }, () => { let v; do v = V(RA() * 2 - 1, RA() * 2 - 1, RA() * 2 - 1); while (v.length() > 1); if (RA() < .8) v.setLength(.9 + .22 * RA()); return [cx + v.x * rx, cy + v.y * ry2, cz + v.z * rz, ar * .52 * (.7 + .6 * RA())]; });
const arc = (n, fn, ar) => Array.from({ length: n }, (_, k) => { const [x, y, z] = fn(k / (n - 1)); return cloud(x, y, z, ar * .85, ar * 1.15, ar * .85, 3, ar); }).flat();
const flesh = (c, rim, em = .06) => { const m = new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, roughness: .46, clearcoat: .45, clearcoatRoughness: .35, emissive: c, emissiveIntensity: em, sheen: .5, sheenColor: rim });
  m.onBeforeCompile = s => { s.uniforms.rimC = { value: new THREE.Color(rim) }; s.fragmentShader = 'uniform vec3 rimC;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float edgeK = 1. - saturate(dot(normal, normalize(vViewPosition)));\noutgoingLight += rimC * pow(edgeK, 2.6) * .55;\noutgoingLight = min(outgoingLight, vec3(1.7));\n#include <opaque_fragment>'); }; return m; };
const body = (geo, mat, to) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; to?.add(m); return m; };
// ring unzipper: six parts, two tiers, waist between them
const partGeo = blob([...cloud(0, .46, 0, .3, .24, .58, 34, .25), ...cloud(0, -.42, .02, .3, .24, .54, 34, .25), ...cloud(0, 0, 0, .18, .2, .36, 12, .2)], 1.15, 104);
const ring = new THREE.Group(), parts = ['#ef8f86', '#e57f92', '#f2a07f', '#e88a9c', '#ee9a8a', '#dd7690'].map(c => body(partGeo, flesh(c, '#ffd9c4'), ring)); scene.add(ring);
const ringState = t => { const i = fork(t) - 3.5, come = ss(at('tiny') - .45, at('machine') + .1, t), o = openAt(i, t); return { i, x: mix(5.2, 0, come) + (apart(t) + 1.4) * o, y: yOf(i), z: .5 * Math.sin(PI * come), R: mix(1.78, 1.5, ss(.1, .38, o)), gap: 1 - ss(at('machine') + .02, at('machine') + .28, t) + ss(T.unz - .1, T.unz + .3, t) * (1 - ss(T.unz + .75, T.unz + 1.4, t)) }; };
// copier, shaped like a half-open right hand and about four rungs tall: palm behind the working end, wrist outside the old side, thumb and finger over the old side only,
// so the finished pairs, the new side and the bare letters ahead stay in view. Local +y = back over finished ladder
const handGeo = blob([...cloud(.2, .02, -1.02, 1.05, .56, .26, 64, .24), ...cloud(-1.02, .3, -.95, .32, .34, .22, 16, .2), ...cloud(1.5, .03, -.3, .3, .6, .5, 40, .24), ...arc(12, k => { const a = mix(-.3, 1.75, k); return [.92 + .64 * Math.cos(a), .56 + .05 * k, -.18 + .62 * Math.sin(a)]; }, .2), ...arc(10, k => { const a = mix(-.3, 1.35, k); return [.94 + .64 * Math.cos(a), -.5 - .05 * k, -.18 + .6 * Math.sin(a)]; }, .18)], 2.1, 160);
const teal = flesh('#12b5a0', '#c4fff2', .16), smoothHand = body(handGeo, teal, scene), handA = body(handGeo, teal, scene), handB = body(handGeo, teal, scene);
// the copier's cutter: two blades on a short arm, kept behind the palm until it is needed
const claw = new THREE.Group(), line = (n, fn) => Array.from({ length: n }, (_, k) => fn(k / (n - 1))), bladeGeo = blob(line(28, k => [.02 + .2 * Math.sin(PI * k), -.58 * k, 0, mix(.095, .035, k)]), .75, 120), armGeo = blob(line(24, k => [-.3 * Math.sin(PI * k), .5 * k, -1.05 * k, .1 + (k < .08 ? .05 : 0)]), 1.3, 120), clawM = flesh('#86ead6', '#e8fffa', .06), blades = [0, PI].map(a => { const m = body(bladeGeo, clawM), h = new THREE.Group(); m.rotation.y = a; h.add(m); claw.add(h); return h; }); claw.add(body(armGeo, clawM)); smoothHand.add(claw);
const KEYS = Object.entries(lead).map(([i, a]) => [a, +i]).sort((a, b) => a[0] - b[0]);
const LK = [[T.behind - .7, -20], ...KEYS.filter(k => k[1] < 7), ...KEYS.filter(k => k[1] > 8 && k[1] < IE), [T.wrong - .25, IE], [T.back, IE], [T.back + .4, IE - 2.3], [T.cut + .5, IE - 2.3], [T.again - .1, IE], ...KEYS.filter(k => k[1] > IE)];
const leadPos = t => soft(x => lin(LK, x), t, .3);
// short-piece copiers: [time, rung, how far away from the strand]. Two of them take turns, so none has to jump
const HA = [[T.behind, 13, 1], [at('machines') + .2, 13, 0], [S + .1, 13, 0], [S + 1.5, IMIN, 0], [S + 1.6, IMIN, 1], [S + 1.95, 28, 1], [S + 2.15, 27, 0], [S + 3.2, 21, 0], [S + 3.6, 20.4, 1], [HOLD, 34.5, 1], [HOLD + .4, 34, 0], [HOLD + 2, 28, 0], [HOLD + 2.6, 27, 1]];
const HB = [[S + .8, 21, 1], [S + 1.1, 20, 0], [S + 2.05, 14, 0], [S + 2.4, 13, 1]];
const key3 = (K, t, k) => soft(x => lin(K.map(r => [r[0], r[k]]), x), t, .2);
// repair crew, all gold: a ring that slides along and hunts, a holder on the old side, and a puller that takes the bad stretch away
const gold = flesh('#e2a63a', '#fff0b0', .12), seeker = body(blob([...arc(26, k => { const a = mix(.35, TAU - .35, k); return [1.32 * Math.cos(a), .12 * Math.sin(3 * a), 1.32 * Math.sin(a)]; }, .19), ...cloud(-1.38, 0, 0, .22, .34, .3, 14, .18)], 1.95, 110), gold, scene), holder = body(handGeo, gold, scene), puller = body(partGeo, gold, scene);
const glow = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.renderOrder = 12; scene.add(s); return s; });
const dustG = new THREE.BufferGeometry(), DN = 900, dp = new Float32Array(DN * 3), dR = rng(5); for (let i = 0; i < DN; i++) dp.set([(dR() - .5) * 22, (dR() - .5) * 38, 3 - dR() * 20], i * 3); dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ map: glowSprite, size: .13, color: '#a8dcff', transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; scene.add(dust);
// packed DNA far behind: threads wound round beads (how a living cell stores it)
const threads = new THREE.Group(); { const r = rng(23), bm = [], tm = new THREE.MeshStandardMaterial({ color: '#4f86ad', roughness: .7, fog: false, transparent: true }), up = V(0, 1, 0);
  for (let n = 0; n < 11; n++) { const p = V((r() - .5) * 20, (r() - .5) * 26, -9 - r() * 9), pts = [], dir = V(r() - .5, r() - .5, (r() - .5) * .4).normalize(); for (let k = 0; k < 13; k++) { pts.push(p.clone()); dir.add(V(r() - .5, r() - .5, (r() - .5) * .5).multiplyScalar(1.3)).normalize(); p.addScaledVector(dir, 1.7); p.z = clamp(p.z, -19, -8.5); }
    const c = new THREE.CatmullRomCurve3(pts); threads.add(new THREE.Mesh(new THREE.TubeGeometry(c, 160, .13, 6), tm)); for (let k = 0; k < 17; k++) bm.push([c.getPointAt(k / 17), c.getTangentAt(k / 17)]); }
  const m = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.42, .35, 6, 14), new THREE.MeshPhysicalMaterial({ color: '#5a6fb0', roughness: .6, fog: false, transparent: true }), bm.length); bm.forEach(([p, d], i) => m.setMatrixAt(i, M4().compose(p, new THREE.Quaternion().setFromUnitVectors(up, d), V(1, 1, 1)))); m.frustumCulled = false; threads.add(m); scene.add(threads); }

// ---------- the living cell ----------
// Its outline is a Cassini oval turned round the long axis: k = 0 is a plain rounded cell, k near .8 has a waist, k over 1 is two cells. The volume stays the same all the way.
const SEMI = V(5, 8, 5), NUC = V(3, 5.7, 3.1), RND = Math.cbrt(SEMI.x * SEMI.y * SEMI.z), hero = new THREE.Group(); scene.add(hero);
const casR = (y, k) => Math.sqrt(Math.max(0, -(y * y + k * k) + Math.sqrt(1 + 4 * k * k * y * y))), casY = k => [k > 1 ? Math.sqrt(k * k - 1) : 0, Math.sqrt(1 + k * k)];
const casN = k => { const [a, b] = casY(k); let v = 0; for (let n = 0; n < 200; n++) v += casR(mix(a, b, (n + .5) / 200), k) ** 2 * (b - a) / 200; return Math.cbrt((2 / 3) / v); };
const casMid = k => { const [a, b] = casY(k); return (a + b) / 2 * casN(k); };
const cas = (u, k) => { const [a, b] = casY(k), w = Math.asin(clamp(Math.abs(u))) / (PI / 2), y = mix(a, b, mix(Math.sin(w * PI / 2), .5 - .5 * Math.cos(w * PI), ss(.8, 1.05, k))); return [Math.sign(u) * y, casR(y, k)]; };
const sphere = new THREE.SphereGeometry(1, 128, 128);
const shell = (kind, order) => { const fill = kind.includes('fill'), m = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ side: fill ? THREE.BackSide : THREE.FrontSide, transparent: !fill, depthWrite: false, blending: fill ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { semi: { value: V(1, 1, 1) }, pos: { value: V(0, 0, 0) }, k: { value: 0 }, aN: { value: 1 }, a: { value: 1 }, t: { value: 0 }, wob: { value: 0 }, wi: { value: 0 } },
  vertexShader: `uniform vec3 semi,pos;uniform float k,aN,t,wob,wi;varying vec3 vp,vn,vw;${NOISE}
  void main(){vp=position;float kk=k*k,u=position.y,w=asin(clamp(abs(u),0.,1.))/1.5707963,y1=sqrt(1.+kk),y0=k>1.?sqrt(kk-1.):0.;
  float y=mix(y0,y1,mix(sin(w*1.5707963),.5-.5*cos(w*3.1415927),smoothstep(.8,1.05,k))),r=sqrt(max(0.,-(y*y+kk)+sqrt(1.+4.*kk*y*y))),s=sign(u),r2=y*y+r*r;vec2 h=position.xz/max(length(position.xz),1e-4);
  vec3 c=vec3(h.x*r,s*y,h.y*r)*aN;vn=normalize(vec3(h.x*r*(r2+kk),s*y*(r2-kk),h.y*r*(r2+kk))/semi+1e-6);
  float f=1.+.018*sin(c.y*7.+t)+.014*sin(c.x*6.-t+c.z*5.)+wob*(.5*sin(c.y*9.+t*40.)+.5*sin(c.x*7.-t*33.+c.y*4.))-wi*(.16+.3*n3(position*3.4)+.06*n3(position*11.));
  vn=normalize(mat3(modelMatrix)*(vn+wi*.9*(vec3(n3(position*7.),n3(position*7.+5.),n3(position*7.+9.))-.5)));vec4 q=modelMatrix*vec4(pos+c*semi*f,1.);vw=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
  fragmentShader: `varying vec3 vp,vn,vw;uniform float a,t,k,wi;${NOISE}
  void main(){if(k>1.&&abs(vp.y)<.03)discard;vec3 v=normalize(cameraPosition-vw);float f=max(0.,1.-abs(dot(normalize(vn+.16*(vec3(n3(vp*9.),n3(vp*9.+5.),n3(vp*9.+9.))-.5)),v)));float n=fb(vp*vec3(5.,8.,5.)+2.);vec3 c;float o;float key=smoothstep(-.4,1.,dot(vn,normalize(vec3(-.5,.6,.6))));
  ${{ fill: 'c=mix(vec3(.02,.1,.17),vec3(.12,.42,.42),n*n*1.8)*(1.2-.5*f)+vec3(.1,.06,.1)*fb(vp*16.);o=.96;', nfill: 'c=mix(vec3(.02,.04,.17),vec3(.17,.14,.46),n*n*1.7)+vec3(.13,.24,.5)*pow(1.-f,3.)*.5;o=.93;',
    skin: 'c=mix(vec3(.2,.62,.66),vec3(.85,1.,.95),pow(f,3.)*.8+.25*key);o=.05+.1*n*key+.85*pow(f,3.2);', nskin: `vec3 g=vp*vec3(9.,17.,9.);vec3 id=floor(g),r=fract(g)-.5;float d=length(r-(vec3(h3(id),h3(id+3.),h3(id+7.))-.5)*.4);float pore=smoothstep(.27,.2,d);float rimp=smoothstep(.36,.27,d)*(1.-pore);
      c=mix(vec3(.42,.36,.85),vec3(.9,.82,1.),pow(f,2.2)+.35*key)+rimp*vec3(.25,.22,.3);o=(.03+.05*key+.85*pow(f,2.)+rimp*.14*key)*(1.-pore*.5);` }[kind]}
  c=mix(c,vec3(.36,.27,.2)*(.15+1.2*n*n+.35*key),wi*.88);o=mix(o,max(o*.8,.4),wi*${fill ? '0.' : '1.'});gl_FragColor=vec4(c,o*a);
  #include <tonemapping_fragment>
  }` })); m.renderOrder = order; m.frustumCulled = false; hero.add(m); return m; };
const cell = { fill: shell('fill', -9), skin: shell('skin', 9), nf: [0, 1].map(() => shell('nfill', -8)), ns: [0, 1].map(() => shell('nskin', 8)) };
// the working parts. bits: spread through the cell and carried along when it splits; er: folded sheets round the nucleus; nm: the rest of the DNA, loose in the nucleus
const bits = new THREE.Group(), er = new THREE.Group(), nm = new THREE.Group(); hero.add(bits, er, nm); { const r = rng(61), mito = mk(256, 64), c = mito.getContext('2d'); c.fillStyle = '#d9603c'; c.fillRect(0, 0, 256, 64); for (let k = 0; k < 26; k++) { c.strokeStyle = k % 2 ? 'rgba(140,46,34,.75)' : 'rgba(255,170,120,.6)'; c.lineWidth = 3 + 2 * r(); c.beginPath(); c.moveTo(k * 10 + 4, 0); c.bezierCurveTo(k * 10 - 4, 20, k * 10 + 12, 40, k * 10 + 4, 64); c.stroke(); }
  const mt = tex(mito); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.rotation = PI / 2; mt.repeat.set(1, 2); const mm = new THREE.MeshPhysicalMaterial({ map: mt, roughness: .4, clearcoat: .5, transparent: true }), geo = new THREE.CapsuleGeometry(.3, .75, 10, 20); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .16 * p.getY(i) ** 2); geo.computeVertexNormals(); }
  const add = (g, m, a) => { m.userData = { u: m.position.clone().divide(SEMI), s: m.scale.clone(), r: m.rotation.clone(), rod: m.geometry === geo, a }; g.add(m); }, spot = (lo, hi) => { const a = r() * TAU, k = mix(lo, hi, r()); return V(Math.cos(a) * mix(NUC.x, SEMI.x, k), Math.sin(a) * mix(NUC.y, SEMI.y, k), (r() - .3) * 1.6); };
  for (let k = 0; k < 26; k++) { const m = new THREE.Mesh(geo, mm), a = k / 26 * TAU + r() * .15, q = .5 + r() * .22; m.position.set(Math.cos(a) * mix(NUC.x, SEMI.x, q), Math.sin(a) * mix(NUC.y, SEMI.y, q), (r() - .4) * 1.6); m.rotation.set(r(), r(), a + (r() - .5) * 1.2); m.scale.set(.75 + .25 * r(), 1 + .6 * r(), .8); add(bits, m, r() * TAU); }
  const cols = ['#ffd36e', '#7fe3c8', '#ff9fc4', '#a9d6ff'].map(x => new THREE.MeshPhysicalMaterial({ color: x, roughness: .2, clearcoat: 1, emissive: x, emissiveIntensity: .12, transparent: true })), sg = new THREE.SphereGeometry(1, 20, 14);
  for (let k = 0; k < 150; k++) { const m = new THREE.Mesh(sg, cols[k % 4]); m.position.copy(spot(.18, .86)); m.scale.setScalar(.05 + .15 * r() ** 2); add(bits, m, r() * TAU); }
  const em = new THREE.MeshPhysicalMaterial({ color: '#5fb4c9', roughness: .5, clearcoat: .3, transparent: true });
  for (let k = 0; k < 20; k++) { const a0 = [2.6, 5.7, .5, 3.7, 1.7][k % 5] + r() * .15, len = .6 + r() * .4, q = 1.08 + .07 * Math.floor(k / 5), pts = Array.from({ length: 26 }, (_, j) => { const a = a0 + len * (j / 25 - .5); return V(Math.cos(a) * (NUC.x * q + .07 * Math.sin(j * 1.3 + k)), Math.sin(a) * (NUC.y * (1 + (q - 1) * .6) + .07 * Math.cos(j * 1.1)), .5 * Math.sin(j * .5 + k)); }); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .085, 8), em); m.scale.z = 2; er.add(m); }
  const nmat = new THREE.MeshStandardMaterial({ color: '#8b86d8', roughness: .6, transparent: true });
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, p = V(Math.cos(a) * NUC.x * .72, Math.sin(a) * NUC.y * .8, -1.6 - r()), pts = []; for (let j = 0; j < 12; j++) { pts.push(p.clone()); p.add(V((r() - .5) * 1.1, (r() - .5) * 1.5, (r() - .5) * .4)); const f = Math.hypot(p.x / NUC.x, p.y / NUC.y); if (f > .86) { p.x *= .86 / f; p.y *= .86 / f; } } nm.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 100, .075, 6), nmat)); } }
const opac = (g, a) => { g.visible = a > .01; g.children.forEach(m => m.material.opacity = a); };

// ---------- chromosomes: 46, each two joined copies; every copy is half old (cream), half new (purple) ----------
const NC = 46, chromo = new THREE.Group(); hero.add(chromo); const stripe = (() => { const c = mk(128, 128), g = c.getContext('2d'); g.fillStyle = OLD; g.fillRect(0, 0, 128, 128); g.strokeStyle = NEW; g.lineWidth = 34; for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * 64 - 20, 148); g.lineTo(k * 64 + 84, -20); g.stroke(); } const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t; })();
const armG = new THREE.CapsuleGeometry(.2, .85, 8, 16).translate(0, .5, 0), chM = new THREE.MeshPhysicalMaterial({ map: stripe, roughness: .4, clearcoat: .6, clearcoatRoughness: .3, emissive: '#7a4a9a', emissiveIntensity: .18 }), chArms = inst(armG, chM, NC * 4, true, chromo);
const fibres = inst(new THREE.CylinderGeometry(.022, .022, 1, 5).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: '#9fe6f2', transparent: true, opacity: .4, depthWrite: false }), NC * 2 + 40, false, chromo);
const rc = rng(314), CH = Array.from({ length: NC }, (_, j) => { let v; do v = V(rc() * 2 - 1, rc() * 2 - 1, rc() * 2 - 1); while (v.length() > 1); const r = 3.5 * Math.sqrt((j + .5) / NC), a = j * 2.39996; return { v: v.multiply(V(2.3, 3, 2.3)), p: V(r * Math.cos(a), 0, r * Math.sin(a)), r, a: rc() * TAU, l: .75 + .5 * rc(), tilt: V(rc() - .5, rc() - .5, rc() - .5).multiplyScalar(2) }; });
// one splitting, two sets of times: [wall opens], [line up], [halves pull apart], [middle pinches], [walls form again]
const sp1 = at('split'), sp3 = at('split', 3), MIT = { split: { open: [S0.split, S0.split + .4], line: [S0.split + .1, at('other') + .1], sep: [sp1 - .2, sp1 + .55], pinch: [sp1 - .1, end('two') + .15], wall: [end('two') + .2, at('mitosis') + .3], tilt: -.27 },
  split2: { open: [S0.split2 - .5, S0.split2 + .1], line: [S0.split2 - .45, S0.split2 + .5], sep: [sp3, sp3 + .8], pinch: [sp3 + .1, at('each new') + .4], wall: [T.full - .1, T.full + .5], tilt: .24 } };
const mit = (id, t) => { const m = MIT[id], q = n => ss(...m[n], t), s = 1 - 1.25 * q('pinch') - .1 * ss(m.pinch[1], m.pinch[1] + 1.2, t), k = Math.sqrt(1 - s * Math.abs(s));   // s = width of the waist, then (below 0) the gap; eased itself, so the cell never snaps apart
  return { open: q('open'), line: q('line'), sep: q('sep'), k, wall: q('wall'), clear: ss(m.wall[0] - .5, m.wall[0] + .05, t), tilt: m.tilt, mid: casMid(k) * RND }; };
const upY = V(0, 1, 0), Q = new THREE.Quaternion(), aim = (mesh, n, p, d, sx, sy) => mesh.setMatrixAt(n, M4().compose(p, Q.setFromUnitVectors(upY, d), V(sx, sy, sx)));
function drawChromo(m, t) { let n = 0, f = 0; const reach = m.sep * m.mid, pole = m.sep > 0 ? Math.max(4.3, reach + 1.6) : 4.3, tuck = 1 - .3 * m.wall, spin = mix(.02, 1, m.line);
  CH.forEach((c, j) => { for (const h of [1, -1]) { const b = c.v.clone().lerp(c.p, m.line), sh = mix(1, .4, m.sep), lagY = 1 - .1 * (c.r / 3.5) ** 2 * (1 - m.wall), p = V(b.x * sh, b.y + h * (.17 + (reach - .17 * m.sep) * lagY) + .05 * Math.sin(t * 5 + j) * m.line * (1 - m.sep), b.z * sh);
    if (m.wall > 0) { p.x += .5 * m.wall * Math.sin(j * 1.7); p.y += .9 * m.wall * Math.sin(j * 2.9 + 1); }
    const be = mix(.32, -1.05, ss(0, .4, m.sep)) * (1 - .6 * m.wall), a = c.a + .3 * Math.sin(t * .8 + j), tw = c.tilt.clone().multiplyScalar((1 - m.line) + .8 * m.wall);
    for (const e of [1, -1]) { const d = V(e * Math.cos(a) * Math.cos(be), h * Math.sin(be), e * Math.sin(a) * Math.cos(be)).addScaledVector(tw, .6 * e).normalize(); aim(chArms, n++, p, d, tuck, c.l * tuck * (e > 0 ? 1 : .75)); }
    const P = V(0, h * pole, 0), v = p.clone().sub(P), L = v.length(); aim(fibres, f++, P, v.divideScalar(L), 1, L * spin); } });
  for (let j = 0; j < 40; j++) { const h = j % 2 ? 1 : -1, a = j * 2.4, P = V(0, h * pole, 0), w = V(Math.cos(a) * mix(2.6, .5, m.sep), h * -.6, Math.sin(a) * mix(2.6, .5, m.sep)).sub(P), L = w.length(); aim(fibres, f++, P, w.divideScalar(L), 1, L * spin); }
  chArms.instanceMatrix.needsUpdate = fibres.instanceMatrix.needsUpdate = true; fibres.material.opacity = .42 * m.line * (1 - ss(.75, 1, m.sep)); fibres.visible = fibres.material.opacity > .01; }

// ---------- one long DNA ladder, folded up in the nucleus; its typos light up along it ----------
const coil = new THREE.Group(); hero.add(coil); const marks = (() => { const r = rng(88), pts = [], p = V(0, .6, 2.1), dir = V(1, .3, 0).normalize(), lim = V(2.55, 5, 2.4);
  for (let k = 0; k < 230; k++) { pts.push(p.clone()); dir.add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.25)).normalize(); const q = p.clone().addScaledVector(dir, .95), f = q.clone().divide(lim).length(); if (f > 1) { dir.sub(q.clone().multiplyScalar(.55 / q.length())).normalize(); q.copy(p).addScaledVector(dir, .95); const f2 = q.clone().divide(lim).length(); if (f2 > 1) q.divideScalar(f2); } p.copy(q); }
  const c = new Path(pts), M = 3400, fr = c.computeFrenetFrames(M, false), A = [], B = [], bars = inst(new THREE.CylinderGeometry(.021, .021, 1, 5), new THREE.MeshStandardMaterial({ roughness: .5 }), M / 2 | 0, false, coil), mid = [];
  for (let k = 0; k <= M; k++) { const o = c.getPoint(k / M), a = k * TAU / 9, e = V(0, 0, 0).addScaledVector(fr.normals[k], Math.cos(a) * .17).addScaledVector(fr.binormals[k], Math.sin(a) * .17); A.push(o.clone().add(e)); B.push(o.clone().sub(e)); if (k % 2 && k < M) { const n = k >> 1; bars.setMatrixAt(n, M4().compose(o, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), e.clone().normalize()), V(1.5, .34, 1.5))); bars.setColorAt(n, new THREE.Color(COL['ATCG'[Math.floor(r() * 4)]])); mid.push(o); } }
  for (const [q, col] of [[A, OLD], [B, NEW]]) { const m = new THREE.Mesh(new THREE.TubeGeometry(new Path(q), M, .048, 6), new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: .12, roughness: .4, clearcoat: .5 })); m.frustumCulled = false; coil.add(m); }
  let first = 0; mid.forEach((q, n) => { if (Math.abs(q.y) < 2 && Math.abs(q.x) < 1 && q.z > mid[first].z) first = n; }); coilC.x = mid[first].x; coilC.y = mid[first].y;
  const CNT = 520, pos = new Float32Array(CNT * 3), t0 = new Float32Array(CNT), sd = new Float32Array(CNT); for (let n = 0; n < CNT; n++) { const j = n ? Math.floor(r() * mid.length) : first; pos.set(mid[j].toArray(), n * 3); t0[n] = n ? Math.sqrt(Math.abs(j - first) / mid.length) + r() * .12 : -9; sd[n] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('t0', new THREE.BufferAttribute(t0, 1)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { g: { value: 0 }, t: { value: 0 }, m: { value: glowSprite } },
    // one typo alone is a soft pulsing glow behind the crooked C; once they spread, each is a crisp red disc with a white cross
    vertexShader: 'attribute float t0,sd;uniform float g,t;varying float v,s;void main(){float k=smoothstep(t0,t0+.04,g);s=smoothstep(0.,.02,g);v=k*(.6+.4*cos(6.2832*(t*1.1+sd)));vec4 p=modelViewMatrix*vec4(position,1.);p.z+=.2;gl_Position=projectionMatrix*p;float d=max(-p.z,1.);gl_PointSize=k*mix(min(110.,1500./d),(1.+.6*(1.-smoothstep(t0+.04,t0+.16,g)))*min(40.,950./d),s);}',
    fragmentShader: 'uniform sampler2D m;varying float v,s;void main(){vec2 q=gl_PointCoord-.5;float r=length(q),x=(1.-smoothstep(.07,.11,abs(abs(q.x)-abs(q.y))))*(1.-smoothstep(.29,.33,r));vec3 c=mix(mix(vec3(1.,.04,.04),vec3(1.),x),vec3(.09,0.,0.),smoothstep(.37,.41,r));gl_FragColor=vec4(mix(vec3(1.),c,s),mix(texture2D(m,gl_PointCoord).a*v,1.-smoothstep(.45,.5,r),s));}' })); m.frustumCulled = false; m.renderOrder = 11; coil.add(m); m.userData = { t0, first: mid[first] }; return m; })();
const markK = t => t < S0.marks ? 0 : 1.2 * ss(T.tens, end('thousands') + .25, t);           // how far the marks have spread along the DNA
const markN = t => [...marks.userData.t0].filter(x => x + .05 <= markK(t)).length;

// ---------- the body's other cells: one simple cell drawn many times ----------
const NX = 8, NY = 9, TIS = []; { const r = rng(12); for (let z = 0; z < 2; z++) for (let i = -NX; i <= NX; i++) for (let j = -NY; j <= NY; j++) TIS.push({ i, j, z, x: i * 10.4 + z * 5.2 + (r() - .5) * .8, y: j * 16.6 + (i & 1 ? 8.3 : 0) + z * 4 + (r() - .5) * 1.2, zz: -13 * z + (r() - .5) * 2, s: .93 + .12 * r(), a: r(), b: r(), c: r() }); }
const tisM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, dim: { value: 1 } },
  vertexShader: `attribute vec3 st;uniform float t;varying vec3 vp,vo,vs;varying float vz;${NOISE}
  void main(){vec3 p=position;float s=st.z*37.;p*=1.+.045*sin(p.y*5.+s+t)+.04*sin(p.x*4.-t+s*2.)-st.x*(.2+.25*n3(p*5.+s)+.05*sin(p.y*24.+s));vec3 S=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)),T=instanceMatrix[3].xyz;
  vo=(cameraPosition-T)/S;vp=p;vs=st;vz=T.z;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.);}`,
  fragmentShader: `uniform float dim;varying vec3 vp,vo,vs;varying float vz;${NOISE}
  void main(){vec3 rd=normalize(vp-vo),n=normalize(vp);float s=vs.z*37.,f=max(0.,1.-abs(dot(n,rd))),key=.5+.5*dot(n,normalize(vec3(-.5,.6,.6)));
  float g=fb(vp*3.+s);vec3 c=mix(vec3(.02,.12,.18),vec3(.13,.46,.46),g*g*1.9);vec3 q=vp+rd*.3;
  c=mix(c,vec3(.8,.34,.2),.8*smoothstep(.7,.78,n3(q*vec3(7.,11.,7.)+s)));c=mix(c,vec3(1.,.82,.45),.8*smoothstep(.8,.85,n3(q*vec3(15.,24.,15.)+s)));c=mix(c,vec3(.45,.85,.78),.7*smoothstep(.8,.86,n3(q*vec3(13.,21.,13.)+s+40.)));
  vec3 cc=vec3(.1*(vs.z-.5),.1*(fract(s)-.5),0.);float b=dot(rd,cc-vp);vec3 w=vp+rd*b;float dd=length(w-cc),nk=smoothstep(.6,.575,dd);
  float ch=abs(n3(w*vec3(9.,13.,9.)+s)-.5);vec3 nc=mix(vec3(.09,.07,.28),vec3(.33,.29,.72),fb(w*5.+s))+vec3(.32,.28,.5)*smoothstep(.07,.0,ch)*.5;nc+=vec3(.5,.46,.85)*smoothstep(.09,.0,abs(dd-.55))*.7;c=mix(c,nc,nk);c+=vec3(.75,.36,1.)*vs.y*exp(-dd*dd*7.)*1.3;
  c*=.65+.6*key;c+=mix(vec3(.2,.62,.66),vec3(.85,1.,.95),f*f)*pow(f,2.6)*.85;c=mix(c,vec3(.3,.25,.21)*(.35+1.2*g+.4*key),vs.x*.85);c=mix(vec3(.025,.1,.17),c,(vz<-6.?.38:1.)*dim);gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  }` }), TIS.length); const tisA = new THREE.InstancedBufferAttribute(new Float32Array(TIS.length * 3), 3); tisM.geometry.setAttribute('st', tisA); tisM.frustumCulled = false; tisM.renderOrder = -12; scene.add(tisM);
const flood = c => Math.hypot(c.x / 45, c.y / 85), bornAt = c => c.i === 0 && c.j === 0 && !c.z ? T.repl + .1 : flood(c) < .28 ? -9 : T.repl + .35 + 1.15 * Math.min(1.6, flood(c)) + .25 * c.a;   // "you replace": the new one first, then more and more
function drawTissue(t, id) { const mitosis = id === 'split' || id === 'split2', tw = t * .9; tisM.material.uniforms.t.value = tw; tisM.material.uniforms.dim.value = mitosis ? .5 : 1; TIS.forEach((c, n) => { let s = c.s, w = 0, g = 0; const own = c.i === 0 && c.j === 0 && !c.z, wide = mitosis && !c.z ? 1.32 : 1;
  if (id === 'wear') { const b = bornAt(c), dies = T.n330 + c.b * 3.6; if (b > 0) s *= ss(b, b + .4, t) * (1 + .12 * Math.sin(PI * ss(b + .2, b + .6, t))); if (c.a < .5 && dies > b + .7) { w = ss(dies, dies + .25, t) * (1 - ss(dies + .4, dies + .42, t)); s *= 1 - ss(dies + .25, dies + .4, t) + ss(dies + .42, dies + .75, t); } g = b > 0 ? .8 * ss(b, b + .3, t) * (1 - ss(b + .5, b + 1.1, t)) : 0; }
  else if (own || mitosis && !c.z && c.i === 0 && Math.abs(c.j) < 2) s = 0;
  if (id === 'typo') g = ss(T.copying, T.copying + .4, t) * Math.max(0, Math.sin(t * 3.2 + c.b * TAU)) ** 3 * (c.a < .55 ? 1.2 : .15);
  s = Math.max(s, .0001); dummy.makeScale(SEMI.x * s, SEMI.y * s, SEMI.z * s).setPosition(c.x * wide, c.y * wide, c.zz); tisM.setMatrixAt(n, dummy); tisA.setXYZ(n, w, g, c.c); }); tisM.instanceMatrix.needsUpdate = tisA.needsUpdate = true; }

// ---------- every frame ----------
const m0 = new THREE.Color(), dummy = M4(); let now = null;
// a new nucleus (radius 3, centre at height cy) is about to form: the working parts move out into the ring between it and the cell wall, rods lying along the ring
const makeRoom = (m, cy, c, j) => { const p = m.position, x = p.x, y = p.y - cy, a = Math.atan2(y, x), r = Math.hypot(x, y), R = mix(r, mix(3.42, 3.95 + .9 * Math.sin(a) ** 4, clamp(r / 4.3)), c); p.set(R * Math.cos(a), cy + R * Math.sin(a), p.z * mix(1, .6, c));
  if (m.userData.rod) { const e = m.rotation, d = a + (j % 3 - 1) * .15 - e.z; e.set(e.x * (1 - c), e.y * (1 - c), e.z + c * (d - PI * Math.round(d / PI))); } };
// the same wobble as in the wall's shader: pull a part (for a rod: its middle and both ends) back inside the wall
const wallF = (c, t, wob) => 1 + .018 * Math.sin(c.y * 7 + t) + .014 * Math.sin(c.x * 6 - t + c.z * 5) + wob * (.5 * Math.sin(c.y * 9 + t * 40) + .5 * Math.sin(c.x * 7 - t * 33 + c.y * 4));
const keepIn = (m, semi, t, wob) => { const ax = V(0, m.userData.rod ? .675 * m.scale.y : 0, 0).applyQuaternion(m.quaternion); for (let n = 0; n < 4; n++) { let s = 1; for (const e of [-1, 0, 1]) { const c = m.position.clone().addScaledVector(ax, e).divide(semi), l = Math.max(c.length(), 1e-6); s = Math.min(s, (wallF(c.divideScalar(l), t, wob) - .05) / l); } m.position.multiplyScalar(s); } };
const quake = t => fade(t, T.apart - .12, end('falling apart') + .2, .2);
function draw3D(t) { const id = shotAt(t), St = state(t), [d, ci, cx, ya, pi] = camAt(t), cy = yOf(ci), inCell = ['wear', 'split', 'split2', 'shake'].includes(id), cellK = inCell ? 1 : ss(20, 30, d); now = St; const yaw = ya + (FORK.includes(id) ? .07 * Math.sin(t * .9) : 0) * (1 - cellK);
  look(V(cx + d * Math.sin(yaw) * Math.cos(pi), cy + d * Math.sin(pi), d * Math.cos(yaw) * Math.cos(pi)), V(cx, cy, 0)); scene.fog.near = d + 1.6; scene.fog.far = d + mix(id === 'race' ? 13 : 15, 60, cellK);
  sun.position.set(cx - 5, cy + 8, 10); sun.target.position.set(cx, cy, 0); rimL.position.set(cx + 7, cy + 3, -7); rimL.target.position.copy(sun.target.position); low.position.set(cx - 6, cy - 7, -3); low.target.position.copy(sun.target.position);
  const sh = Math.min(14, d * .32), c = sun.shadow.camera; c.left = -sh; c.right = sh; c.top = sh; c.bottom = -sh; c.near = .5; c.far = 32; c.updateProjectionMatrix();
  back.material.uniforms.p.value.set(cx * (1 - cellK), cy, 0); back.material.uniforms.t.value = 3 * Math.sin(TAU * t / DUR); back.material.uniforms.c.value = cellK;
  // letters
  const n = { A: 0, T: 0, C: 0, G: 0 }; let b = 0; const hush = id === 'rule' ? ss(S0.rule + .2, T.ta0, t) : 0; matOld.color.copy(colOld).multiplyScalar(1 - .55 * hush); matOld.emissiveIntensity = .1 * (1 - hush);
  for (const q of St.list) { const k = n[q.L]++; tiles[q.L].setMatrixAt(k, q.tile); tiles[q.L].setColorAt(k, m0.setRGB(q.b, q.b, q.b)); glyphs[q.L].setMatrixAt(k, q.tile); glyphs[q.L].setColorAt(k, m0.setScalar(Math.min(1, q.b)));
    const col = q.str === 'A' || q.str === 'B' ? colOld : colNew, rb = mix(1, clamp(q.b, .28, 1), hush); beads.setMatrixAt(b, dummy.makeScale(q.sc, q.sc, q.sc).setPosition(q.bead)); beads.setColorAt(b, m0.copy(col).multiplyScalar(rb)); sugars.setMatrixAt(b, q.sugar); sugars.setColorAt(b, m0.copy(col).multiplyScalar(.8 * rb)); b++; }
  const dull = id === 'race' ? ss(T.mistake - .6, T.mistake - .25, t) : 0; for (const L of 'ATCG') { const m = tiles[L].material; m.clearcoat = .7 * (1 - .99 * dull); m.specularIntensity = 1 - dull; }   // no mirror flash on a good pair next to the typo
  for (const m of [...'ATCG'].flatMap(L => [tiles[L], glyphs[L]])) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; for (const L of 'ATCG') tiles[L].count = glyphs[L].count = n[L];
  beads.count = sugars.count = b; beads.instanceMatrix.needsUpdate = beads.instanceColor.needsUpdate = sugars.instanceMatrix.needsUpdate = sugars.instanceColor.needsUpdate = true;
  // side rails
  tubeN = 0; tubes.forEach(m => m.visible = false); const by = {}; for (const q of St.list) if (q.i !== null) (by[q.str] ??= {})[q.i] = q;
  for (const k of 'AB') if (by[k]) tube(Object.values(by[k]).sort((a, z) => a.i - z.i).map(q => q.bead), matOld);
  if (LADDER.includes(id)) { const all = St.list.filter(q => ['NR', 'S', 'X'].includes(q.str)).sort((a, z) => a.i - z.i), torn = q => q.str === 'S' || q.str === 'X' && !q.placed; let seg = [];   // the new side: broken where the crew cuts
    const flush = () => { tube(seg.map(q => q.bead), matNew, .095 * Math.min(1, ...seg.map(q => q.sc))); seg = []; }; for (const q of all) { if (q.str === 'NR' && !q.placed) { flush(); continue; } if (seg.length && (q.i !== seg.at(-1).i + 1 || torn(q) !== torn(seg.at(-1)))) flush(); seg.push(q); } flush(); }
  if (FORK.includes(id)) { const grow = (O, a, z, times) => { const s = Math.sign(z - a) || 1, pts = []; for (let i = a; s * i <= s * z; i += s) { const q = O?.[i]; if (!q || t < times[i]) break; const e = ss(0, .14, t - times[i]); pts.push(pts.length && e < 1 ? pts.at(-1).clone().lerp(q.bead, Math.max(.02, e)) : q.bead); } tube(pts, matNew); };
    const link = (O, a, z, T0) => { const e = ss(T0, T0 + .3, t); if (e > 0 && O?.[a]?.placed && O?.[z]?.placed) tube([O[a].bead, O[a].bead.clone().lerp(O[z].bead, e)], matNew); };
    grow(by.NR, IMIN, 6, lead); grow(by.NR, 7, 8, lead); link(by.NR, 6, 7, lead[6] + .02); grow(by.NR, 9, IMAX, lead); link(by.NR, 8, 9, lead[9]); FRAG.forEach(([a, z], k) => { grow(by.NL, z, a, lag); if (k < JOIN.length) link(by.NL, z, z + 1, JOIN[k]); });
    if (by.X?.[IE] && by.NR?.[IE - 1]) { const e = ss(T.wrong - .03, T.wrong + .15, t) * (1 - ss(T.cut, T.cut + .1, t)); if (e > 0) tube([by.NR[IE - 1].bead, by.NR[IE - 1].bead.clone().lerp(by.X[IE].bead, e)], matNew); } }
  // machines
  const fk = FORK.includes(id), r = ringState(t); ring.visible = fk && t > S0.unzip && t < S0.slide + .5;
  ring.position.set(r.x, r.y, r.z); ring.rotation.set(.34, 0, -.05 + .03 * Math.sin(t * 1.3), 'ZXY'); const g6 = PI / 3 * (1 - .15 * r.gap);
  parts.forEach((m, k) => { const a = (k - 2.5) * g6, w = .05 * Math.sin(t * 9 - k * PI / 3) * ss(T.unz, T.unz + .5, t); m.position.set((r.R + w) * Math.cos(a), w * .8, (r.R + w) * Math.sin(a)); m.rotation.set(0, -a, 0); });   // the way in is on the left
  const armX = i => frame(i, t, 1).x, place = (h, i, side, off) => { h.position.set(side * (armX(i) + off * 5.5), yOf(i), -off * 1.2); h.rotation.set(.05 * Math.sin(t * 1.7 + side), off * .5 * side, side < 0 ? PI : 0); };
  smoothHand.visible = fk && t > T.behind - .1; place(smoothHand, leadPos(t), 1, 0); smoothHand.position.x += .05 * judder(t); smoothHand.rotation.z += .05 * judder(t + .06); handA.visible = fk && t > T.behind; place(handA, key3(HA, t, 1), -1, key3(HA, t, 2)); handB.visible = fk && t > S + .7 && t < S + 2.6; place(handB, key3(HB, t, 1), -1, key3(HB, t, 2));
  { const k = ss(T.back + .2, T.cut - .12, t) * (1 - ss(T.cut + .3, T.cut + .6, t)), open = mix(.12, .62, 1 - ss(T.cut - .1, T.cut + .02, t)); claw.visible = k > .01; claw.position.set(-1 - .5 * Math.sin(PI * k), mix(.35, -.08, k), mix(-1.05, .1, k)); claw.scale.setScalar(mix(.4, 1, k)); blades[0].rotation.z = open; blades[1].rotation.z = -open; }   // reaches forward, then snaps shut on the word "cuts"
  seeker.visible = holder.visible = puller.visible = id === 'crew'; if (id === 'crew') { const k = outK(IE, t), inn = ss(at('crew') - .25, T.hunt + .1, t), off = 1 - inn, si = curve([[S0.crew - .3, IE - 17], [T.hunt + .1, IE - 5]], t);
    seeker.position.set(0, yOf(si), 0); seeker.rotation.set(.22, .5 * Math.sin(t * 3), .06); holder.position.set(off * 5, yOf(IE + .2), -off); holder.rotation.set(.05 * Math.sin(t * 2), off * .5, 0);
    puller.position.set(-2.05 - 4 * off - 1.6 * k + carry(k), yOf(IE) + .4 * k, .5 + 1.4 * k); puller.rotation.set(.2, .2, .1 * Math.sin(t * 6)); }
  // glows
  glow.forEach(s => s.visible = false); const shine = (k, p, col, size, a) => { if (a <= .01) return; const s = glow[k]; s.visible = true; s.position.copy(p); s.material.color.set(col); s.material.opacity = a; s.scale.setScalar(size); }, lift = (p, z) => p.clone().add(V(0, 0, z));
  const x = by.X?.[IE]; if (x && (x.placed || id === 'crew')) shine(0, lift(x.c, -.3), '#ffffff', Math.max(1.7, d * .07), x.sc * (.12 + .3 * Math.max(fk ? alarm(t) : 0, beat(t))));   // behind the letter, so the letter stays readable
  if (fk) { if (by.NR?.[IE - 1]) shine(1, lift(by.NR[IE - 1].bead, .4), '#ffffff', 1.3, ss(T.cut - .05, T.cut + .05, t) * (1 - ss(T.cut + .1, T.cut + .45, t))); shine(2, V(armX(IE) - .1, yOf(probe(t)), .9), '#d8fbff', 1.7, .3 * probeOn(t));
    for (const [k, i, T0] of [[3, 7, T.ta], [4, 8, T.gc]]) if (by.B?.[i]) shine(k, lift(by.B[i].bead, .4).add(V(-1, 0, 0)), '#fff2c8', 1.5, .3 * ss(T0 - .04, T0 + .04, t) * (1 - ss(T0 + .1, T0 + .55, t))); }
  // surroundings
  const far = id === 'race' ? .7 : .25; dust.position.y = cy * far; dust.position.x = .3 * Math.sin(TAU * 4 * t / DUR); dust.material.opacity = .5 * (1 - cellK); dust.visible = cellK < 1; threads.visible = !inCell && d < 25; threads.children.forEach(m => m.material.opacity = .55 * (1 - ss(14, 24, d))); threads.position.set(cx * .5, cy * (id === 'race' ? .85 : .55), -mix(0, 26, ss(15, 25, d)));
  // the cell
  const e = inCell ? 1 : mix(6, 1, ss(15, 31, d)), a = inCell ? 1 : ss(17, 27, d), tw = TAU * 3 * t / DUR, M = MIT[id] ? mit(id, t) : null, wi = id === 'wear' ? ss(T.wear, T.wear + .6, t) : 0, die = id === 'wear' ? ss(T.repl - .1, T.repl + .25, t) : 0, q = id === 'shake' ? quake(t) : 0;
  hero.visible = true; const show = a > .002 && die < 1, k = M?.k ?? 0, aN = casN(k), es = e * (1 - .9 * die), semi = SEMI.clone().lerp(V(RND, RND, RND), M ? M.line : 0).multiplyScalar(es);
  hero.rotation.z = M ? M.tilt * ss(0, 1, M.line) : .05 * q * Math.sin(t * 38); hero.position.set(.28 * q * Math.sin(t * 47), .22 * q * Math.sin(t * 41 + 1), 0);
  const set = (m, on, pos, sm, al, kk = 0, an = 1) => { m.visible = on && al > .003; const u = m.material.uniforms; u.pos.value.copy(pos); u.semi.value.copy(sm); u.a.value = al; u.k.value = kk; u.aN.value = an; u.t.value = tw * 2; u.wob.value = .085 * q; u.wi.value = wi; }, O = V(0, 0, 0);
  const thin = inCell ? 1 : ss(21, 32, d); set(cell.fill, show, O, semi, a * (1 - die), k, aN); set(cell.skin, show, O, semi, a * thin * (1 - die), k, aN);   // the skin is clear while the camera passes through it
  const wall0 = a * (1 - die) * (M ? 1 - M.open : 1), nBig = NUC.clone().lerp(V(3.6, 3.6, 3.6), M ? M.line : 0).multiplyScalar(es * (1 + .25 * (M ? M.open : 0)));
  for (const m of [cell.nf, cell.ns]) { const after = M && M.wall > 0; set(m[0], show, after ? V(0, M.mid, 0) : O, after ? V(3, 3, 3).multiplyScalar(mix(.85, 1, M.wall)) : nBig, after ? M.wall : wall0); set(m[1], show && !!after, V(0, -(M?.mid ?? 0), 0), V(3, 3, 3).multiplyScalar(mix(.85, 1, M?.wall ?? 0)), M?.wall ?? 0); }
  const vis = show && (inCell || d > 20) ? a * (1 - die) : 0; opac(er, vis * (M ? 1 - M.open : 1) * (1 - .6 * wi)); er.scale.setScalar(es * (1 - .25 * wi)); opac(nm, id === 'marks' || id === 'shake' ? 0 : vis * (M ? 1 - M.open : 1)); nm.scale.setScalar(es * (1 - .25 * wi)); opac(bits, vis);
  if (vis > 0) bits.children.forEach((m, j) => { const u = m.userData, h = Math.sqrt(Math.max(1e-6, 1 - u.u.y ** 2)), [y, rr] = cas(u.u.y, k), j1 = q * .25, cut = ss(.6, 1.05, k), y9 = k > .6 ? mix(y, Math.sign(y) * (casY(k)[0] + casY(k)[1]) / 2, .2 * cut) : y; m.position.set(u.u.x * rr / h * (1 - .14 * cut), y9, u.u.z * rr / h * (1 - .14 * cut)).multiplyScalar(aN * (1 - .36 * wi)).multiply(semi).add(V((.12 * Math.sin(3 * tw + u.a) + j1 * Math.sin(t * 44 + j)), (.12 * Math.cos(2 * tw + u.a) + j1 * Math.cos(t * 39 + j * 2)), 0)); m.scale.copy(u.s).multiplyScalar(es * (1 - .45 * wi) * (1 - .28 * cut));
    m.rotation.copy(u.r); if (M?.clear > 0) makeRoom(m, Math.sign(y9) * M.mid, M.clear, j); if (id === 'shake') keepIn(m, semi, tw * 2, .085 * q); });
  chromo.visible = !!M; if (M) { drawChromo(M, t); if (id === 'split2') for (const h of [0, 1]) shine(h, hero.localToWorld(V(0, (h ? -1 : 1) * M.mid, 2.5)), '#d9a8ff', 9, .5 * ss(T.full - .15, T.full + .15, t) * (1 - .5 * ss(T.full + .3, T.full + .7, t))); }
  coil.visible = id === 'marks' || id === 'shake'; marks.material.uniforms.g.value = markK(t); marks.material.uniforms.t.value = t;
  tisM.visible = inCell || d > 30; if (tisM.visible) drawTissue(t, id); hero.updateMatrixWorld(true);
  return scene; }

// ---------- words on the picture ----------
const stroke = (pts, col, w, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = ctx.lineJoin = 'round'; for (const [c, lw] of [['rgba(6,10,28,.9)', w + 9], [col, w]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } ctx.restore(); };
const ping = (x, y, R, t, a) => { for (const o of [.2, .7]) { const k = (t * 1.1 + o) % 1; circle(x, y, R * mix(.72, 1.35, k), '#ffffff', a * (1 - k) ** .8 * ss(0, .08, k), 9); } };   // the white pulse round a wrong letter
const LAB = { typo: [T.typo - .03, end('DNA') + .25], n: [T.n330 - .03, S0.split], mit: [at('two,'), S0.dive], rate: [at('one letter') - .03, S0.marks], tens: [T.tens - .03, S0.shake] };
function overlay(t) { const id = shotAt(t), find = (s, i) => now.list.find(q => q.str === s && q.i === i), P = v => proj(v.x, v.y, v.z), px = 3583 / camAt(t)[0], lab = k => ss(LAB[k][0], LAB[k][0] + .15, t) * (1 - ss(LAB[k][1] - .12, LAB[k][1], t));
  const w = find('X', IE); if (w && (w.placed || id === 'crew')) ping(...P(w.c), Math.max(34, .47 * px), t, w.sc * (id === 'race' ? ss(T.mistake - .25, T.mistake, t) : id === 'wrong' ? ss(T.wrong, T.wrong + .15, t) : id === 'crew' ? 1 - ss(0, .3, outK(IE, t)) : 1));
  if (id === 'marks' && t < T.tens + .2) { const f = markPos(t); ping(...P(f), markSize(t) * px, t, 1 - ss(T.tens, T.tens + .2, t)); }
  text('TYPO', 540, 260, 120, '#ffffff', 'center', lab('typo')); text('330 BILLION', 540, 260, 120, '#ffffff', 'center', lab('n')); text('MITOSIS', 240, 790, 88, '#ffffff', 'center', lab('mit'));
  text('1 IN 100,000', 540, 260, 110, '#ffffff', 'center', lab('rate')); text('TENS OF', 540, 240, 96, '#ffffff', 'center', lab('tens')); text('THOUSANDS', 540, 345, 96, '#ffffff', 'center', lab('tens'));
  const tick = (x, y, z, col, w, a) => stroke([[-24, -2], [-7, 17], [25, -22]].map(([a, b]) => [x + a * z, y + b * z]), col, w, a);
  if (id === 'check') TICK.forEach((t0, k) => { const q = find('NR', IE - 3 + k), o = find('B', IE - 3 + k); if (q && o) tick(...P(q.c.clone().lerp(o.c, .5)), .6 + .4 * ss(t0, t0 + .15, t), '#ffffff', 12, fade(t, t0, T.back + .1, .15)); });   // these pairs are right: the tick sits where the two letters meet
  // the last shot: the opening's ring comes back to the same place, and turns green on "gone"; out before the last frame, for the loop
  const r = id === 'end' && find('NR', IE); if (r) { const [x, y] = P(r.c), R = .47 * px, g = ss(T.green - .03, T.green + .12, t), out = 1 - ss(DUR - .9, DUR - .35, t); ping(x, y, R, t, ss(T.gone - .25, T.gone, t) * (1 - g));
    circle(x, y, R * (1 + .15 * (1 - ss(T.green, T.green + .3, t))), '#7dff6a', g * out, 12); tick(x - R - 62, y, 1 + .6 * ss(T.green, T.green + .2, t), '#7dff6a', 17, g * out); } }

// ---------- self check: reads the same list that is drawn ----------
function selfCheck() { const bad = [], say = (ok, s) => ok || bad.push(s), at2 = (t, f) => { const s = state(t), m = {}; s.list.forEach(q => { if (q.i !== null && q.placed) (m[q.str] ??= {})[q.i] = q; }); f(m, s); };
  const wrongNow = t => { const id = shotAt(t); return id === 'typo' || id === 'race' && camAt(t)[1] < IE + 62 || id === 'crew' && outK(IE, t) < .02 || FORK.includes(id) && t >= T.wrong && t < T.cut ? 1 : 0; };
  for (let t = 0; t <= DUR; t += .25) at2(t, (m, s) => { let wrong = 0; if (!s.list.length) return; for (let i = s.lo; i <= s.hi; i++) { const a = m.A?.[i], b = m.B[i]; if (a) say(PAIR[a.L] === b.L, `old pair ${i} at ${t}`); for (const [o, n] of [[b, m.NR?.[i]], [a, m.NL?.[i]], [b, m.X?.[i]]]) if (o && n && PAIR[o.L] !== n.L) wrong++; }
    say(wrong === wrongNow(t), `${wrong} wrong pairs at ${t}`); });
  for (const t of [0, S0.dive + 2.8]) at2(t, m => { const s = m.A ?? m.NR, p = [10, 11, 12].map(i => V(s[i + 10].bead.x, 0, s[i + 10].bead.z)), turn = Math.atan2(p[0].clone().cross(p[1]).y, p[0].dot(p[1]));   // turn going down one rung; right-handed = counter-clockwise (+) going up
    say(turn < 0, 'twist is not right-handed'); say(Math.abs(TAU / -turn - 10) < .5, 'not ten rungs per turn'); const g = s[20].bead.clone().setY(0).angleTo(m.B[20].bead.clone().setY(0)) / TAU * 3.4; say(g > 1.1 && g < 1.35, `narrow groove ${g}`); for (const i in s) say(s[i].dir === -m.B[i].dir, 'the two sides must run opposite ways'); });
  at2(0, m => say(m.X?.[IE]?.L === 'C' && m.B[IE].L === 'A', 'first frame needs the C facing an A')); at2(DUR, m => say(!m.X && m.NR[IE].L === 'T' && m.B[IE].L === 'A', 'last frame needs a T facing the A')); at2(S0.split2 - .02, m => { for (let i = PATCH[0]; i <= PATCH[1]; i++) say(m.NR?.[i], `crew did not refill ${i}`); say(m.NR?.[IE]?.L === 'A' && m.B[IE].L === 'T', 'the crew must put an A opposite the T'); });
  at2(S0.crew + .1, m => say(m.X?.[IE]?.L === 'G' && m.B[IE].L === 'T', 'the missed typo must be a G facing a T'));
  for (let i = 9; i <= 34; i++) { if (i > 9) say(lead[i] > lead[i - 1], `smooth side out of order at ${i}`); say(fork(lead[i]) > i + 4.5, `unzipper not ahead of the smooth copier at ${i}: ${fork(lead[i]) - i}`); say(fork(lag[i]) > i + 2, `unzipper not ahead of short piece at ${i}: ${fork(lag[i]) - i}`); }
  FRAG.forEach(([a, z]) => { for (let i = a; i < z; i++) say(lag[i] > lag[i + 1], `short piece grows the wrong way at ${i}`); });
  at2(HOLD + 1, m => { say(m.X?.[IE], 'wrong letter missing'); say(!m.NR[IE] && !m.NR[IE + 1], 'copier went past the wrong letter'); }); at2(T.bare, m => say(!m.NR && !m.NL, 'new letters too early'));
  at2(T.ta + .02, m => say(m.NR[7].L === 'T' && m.B[7].L === 'A', 'A with T')); at2(T.gc + .02, m => say(m.NR[8].L === 'G' && m.B[8].L === 'C', 'C with G'));
  for (const [id, t] of [['split', at('mitosis')], ['split2', at('each new') + .45]]) { const m = mit(id, t); say(m.k > 1.02 && m.sep === 1, `${id}: not two cells at ${t}`); say(mit(id, SHOTS.find(s => s[0] === id)[1] + .1).k < .05, `${id}: must start as one cell`); say(MIT[id].open[1] <= MIT[id].sep[0] && MIT[id].line[1] <= MIT[id].sep[0] && MIT[id].wall[0] >= MIT[id].sep[1], `${id}: wrong order`); }
  say(Math.abs(casN(0) - 1) < .01, 'cell volume'); say(markN(T.tens - .05) === 1 && markN(end('thousands') + .3) > 400, `marks ${markN(T.tens - .05)} ${markN(end('thousands') + .3)}`);
  return [...bad.slice(0, 12), ...grows('opened rungs', fork, S0.dive, S0.crew), ...grows('marks', markN, S0.marks, S0.check), ...grows('split', t => mit('split', t).k, S0.split, S0.dive), ...grows('split2', t => mit('split2', t).k, S0.split2, S0.end)]; }

run({ duration: DUR, draw3D, overlay, selfCheck, shots: SHOTS,
  events: [[.05, 'buzz', 'a wrong letter'], [T.typo, 'pop', 'typo'], [at('wrong') + .1, 'whoosh', 'pull back to the cell'], [T.copying, 'shimmer', 'cells copying'], [T.wear, 'thud', 'a cell wears out'], [T.repl + .1, 'pop', 'a new cell'], [T.n330, 'rise', 'new cells fill the screen'], [S0.split, 'whoosh', 'one cell'], [sp1, 'pop', 'splits in two'], [at('mitosis'), 'chime', 'two cells'],
    [S0.dive + .5, 'whoosh', 'into the nucleus'], [at('tiny'), 'whoosh', 'machine arrives'], [T.unz, 'buzz', 'unzips'], [T.miss, 'shimmer', 'bare letters'], [T.ta, 'pop', 'A and T fit'], [T.gc, 'pop', 'C and G fit'], [T.slide - .3, 'whoosh', 'copiers slide in'], [T.slide + .5, 'rise', 'letters fill the gaps'], [T.wrong, 'thud', 'wrong letter'],
    [S0.race, 'whoosh', 'race along the ladder'], [T.mistake, 'thud', 'stop at the mistake'], [S0.marks + .2, 'whoosh', 'pull back'], [T.tens, 'shimmer', 'typos light up'], [T.apart, 'rumble', 'the cell shakes'], [TICK[0], 'tick', 'letters checked'], [T.fit, 'buzz', 'does not fit'], [T.back, 'whoosh', 'backs up'], [T.cut, 'tick', 'cut out'], [T.click - .02, 'pop', 'right letter'],
    [at('repair'), 'whoosh', 'repair crew'], [T.hunt + .25, 'tick', 'bad stretch out'], [T.missed + .3, 'pop', 'refilled'], [sp3, 'pop', 'the cell splits'], [T.full, 'chime', 'full copy'], [at('almost'), 'whoosh', 'into the new cell'], [T.green, 'chime', 'the typo is gone']],
  expect: [['TYPO', at('typo') + .4], ['330 BILLION', at('billion')], ['MITOSIS', end('mitosis') - .1], ['1 IN 100,000', end('thousand')], ['TENS OF', at('thousands')], ['THOUSANDS', end('thousands')]] });
