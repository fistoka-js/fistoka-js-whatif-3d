// DNA copying. One world, one ladder. Rungs are numbered i, going DOWN the screen; the unzipper works its way down.
// Sources for the shapes and directions:
//  right-handed, 0.34 nm per rung, 10 rungs and 3.4 nm per turn, 2 nm wide, major and minor groove, strands antiparallel,
//  A-T two bonds, G-C three bonds: https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing
//  wide groove 2.2 nm, narrow 1.2 nm: https://en.wikipedia.org/wiki/Nucleic_acid_double_helix
//  smooth side made towards the fork, short pieces away from it: https://openstax.org/books/biology-2e/pages/14-4-dna-replication-in-prokaryotes
//  letters added only at the 3' end, different copiers on the two sides, pieces sealed by a ligase: .../14-5-dna-replication-in-eukaryotes
//  unzipper = ring of six parts in two tiers, around the smooth side's old strand, other strand outside: https://pmc.ncbi.nlm.nih.gov/articles/PMC4812828
//  wrong letter removed, then refitted: https://www.ncbi.nlm.nih.gov/books/NBK26850
import { THREE, run, look, V, ss, mix, clamp, curve, rng, envMap, glowSprite, renderer, cam, label, text, circle, arrow, proj, at, end, END, grows, mk, tex, g as ctx, TAU, PI, W, H } from '/starter/stage.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const DUR = +(END + 2.5).toFixed(2);
// ---------- keyed tables ----------
const STEP = .34, PER_TURN = 10, D = TAU / PER_TURN, GROOVE = 25 * PI / 180, MID = 21.5;   // 1 unit = 1 nm; strands 130 deg apart round the axis: 1.2 nm and 2.2 nm grooves
const I0 = 7, IMIN = -16, IMAX = 56, CUT = [2, 41];                                        // first opened rung; rungs that exist in close shots; rungs shown in the cells
const COL = { A: '#58c93a', T: '#f0463c', C: '#2f7df5', G: '#f7ac1c' }, OLD = '#f1dfb8', NEW = '#c05cff';
const PAIR = { A: 'T', T: 'A', C: 'G', G: 'C' };
const T = { unz: at('unzips'), open: end('middle'), bare: end('partners', 2), loose: at('Loose letters'), behind: at('Behind it'), slide: at('slide along'), ta: end('T to A') - .1, gc: end('G to C') - .1,
  one: at('One side'), run: end('run'), other: at('other side'), opp: at('opposite'), so: at('so it is copied'), short: at('short'), pieces: at('pieces'), join: at('joined up'), aft: at('afterwards'), first: at('At first'),
  ta0: at('T to A'), gc0: at('G to C'), each: at('So each machine'), wrong: at('wrong') + .05, checks: at('checks'), fit: at('not fit'), back: at('backs up'), cut: at('cuts it out'), again: at('again') + .15, look: at('And look'), two: at('Two ladders'), both: at('So both') };
const seqA = (() => { const r = rng(41), o = {}; for (let i = IMIN; i <= IMAX; i++) o[i] = 'ATCG'[Math.floor(r() * 4)];
  return Object.assign(o, { 14: 'G', 15: 'A', 16: 'C', 17: 'T', 10: 'A', 11: 'T', 12: 'G', 13: 'C', 27: 'G', 28: 'T', 29: 'A' }); })();   // 15, 16 = the spoken pairs; 11, 12 = "T to A, G to C"; 28 = the mistake
const IE = 28, WRONG = 'C';
const lin = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K.at(-1)[1]; };
const soft = (f, t, w) => { let s = 0; for (let k = -4; k <= 4; k++) s += f(t + k / 8 * w); return s / 9; };
const FK = [[T.unz + .2, I0], [T.open, 12], [T.bare, 17], [T.behind, 21], [T.slide, 29], [T.gc, 35], [T.one, 37], [T.run, 43], [T.short, 45], [T.aft, 46], [T.again, 48], [T.two, 56], [END - .8, 57]];
const fork = t => soft(x => lin(FK, x), t, .4);
// arrival time of every new letter. Smooth side: rung number rises (towards the fork). Short pieces: each falls (away from the fork)
const lead = {}, lag = {}, spread = (o, a, b, t0, t1) => { const n = Math.abs(b - a), s = Math.sign(b - a); for (let k = 0; k <= n; k++) o[a + s * k] = mix(t0, t1, k / n); };
spread(lead, 7, 10, T.slide + .5, T.ta - .8); lead[11] = T.ta; lead[12] = T.gc; spread(lead, 13, 24, T.one + .15, T.run); spread(lead, 25, 27, T.other + .3, T.join);
lead[IE] = T.again; spread(lead, 29, 48, T.again + .25, T.two - .05); spread(lead, 49, IMAX, T.two, T.two + .6); spread(lead, IMIN, 6, T.one, T.run);
const FRAG = [[IMIN, 13], [14, 20], [21, 27], [28, 34], [35, 41], [42, 48], [49, IMAX]];
spread(lag, 13, 7, T.slide + .25, T.gc - .5); spread(lag, 6, IMIN, T.gc - .2, T.run + .5); spread(lag, 20, 14, T.so + .05, T.short + .12); spread(lag, 27, 21, T.short + .15, T.pieces + .4);
spread(lag, 34, 28, T.look + .15, T.look + .6); spread(lag, 41, 35, T.look + .5, T.look + 1); spread(lag, 48, 42, T.look + .95, T.look + 1.35); spread(lag, IMAX, 49, T.look + 1.4, T.look + 1.8);
const JOIN = [T.join + .12, T.aft + .25, T.two - .3, T.two - .2, T.two - .1, T.two + .5], JOINLEAD = T.run + .3;
// camera: [time, distance, rung in the middle, x]
const CAM = [[0, 36, MID, 0], [end('letters'), 10.5, 17, 0], [at('twisted'), 13, 16.5, 0], [at('Each rung') + .5, 9.3, 15.6, 0], [at('A goes with T') - .25, 9, 15, .06], [end('A goes with T') + .1, 8.9, 15, .06], [at('C goes with G') + .05, 8.9, 16, .06], [end('trick') - .5, 9.5, 15.6, 0],
  [at('machine'), 19, 5.6, 0], [T.unz, 18.5, 5.4, .1], [T.open, 19.5, 7, 0], [T.bare, 18.5, 10.2, 0], [T.behind, 19, 10.6, 0], 
  [T.slide + .4, 18, 11, 0], [at('each', 3), 17, 11.2, .1], [T.ta0 + .2, 12.6, 11.4, 1], [T.gc + .15, 12, 12.2, 1],   // both sides, then in on the spoken pairs
  [T.one + .35, 13.4, 16.6, 1.15], [T.run + .1, 14.2, 17.8, 1.05], [T.opp - .2, 19.5, 20.4, 0], [end('way'), 19, 20.6, 0],   // smooth run: nearly still, so the new side is seen to grow; then both sides
  [T.short - .15, 15, 20.4, -1.7], [T.pieces + .5, 14.5, 20.5, -1.7], [T.join - .05, 12.6, 17, -1.85], [T.aft + .5, 11.8, 17.3, -1.85],   // short pieces; closer on the two breaks
  [T.first + .75, 13.5, 26, 1], [T.wrong - .4, 11.2, 28, 1.25], [T.checks, 10.6, 27.5, 1.25], [T.cut + .3, 10.2, 27.6, 1.2], [T.again, 11.2, 28.6, 1.2], [T.look, 13.5, 31, 1], [at('end') + .1, 20, 21, 0],   // the mistake; the repair
  [T.two + .1, 21.2, 19, 0], [T.both, 20.4, 19, 0], [at('cells', 2) + .3, 71, MID, 0], [end('full'), 70, MID, 0], [end('half of each'), 57.5, MID, 0], [END - .15, 55.8, MID, 0], [DUR - .03, 36, MID, -11]];
const camAt = t => [1, 2, 3].map(k => k === 1 ? Math.exp(curve(CAM.map(r => [r[0], Math.log(r[1])]), t)) : curve(CAM.map(r => [r[0], r[k]]), t));
const apart = t => curve([[T.other + .3, 1.3], [T.so + .2, 2.1], [T.aft + .4, 2.1], [T.first + 1, 1.3], [T.look, 1.3], [T.two + .2, 1.42], [T.both, 1.42], [at('cells', 2) + .05, 5.25], [END - .15, 5.2], [DUR - .03, 11]], t);   // last value = the last camera x, so the video loops
const phase = t => curve([[0, -.4 * PI + 0], [at('A goes with T') - .3, 8 * D], [end('A goes with T') + .1, 8 * D], [at('C goes with G') + .05, 9 * D], [end('C goes with G') + .1, 9 * D], [at('machine'), 10 * D]], t);   // turn of the uncopied ladder; first value = its turn at the end, for the loop
const narrow = t => t > 3.3 && t < T.both;                    // long ladder in close shots; both ends are outside the picture when this switches

// ---------- where everything is ----------
const sp = (x, w = 1.5) => w * Math.log(1 + Math.exp(clamp(x / w, -40, 40))), yOf = i => (MID - i) * STEP;
const flat = t => curve([[T.bare, 12], [T.slide, 23.5], [T.gc, 29], [T.run, 36], [T.so, 35.5], [T.aft + .3, 35], [T.first + 1.2, 25], [T.cut + .6, 26], [T.two, 12]], t);   // rungs behind the unzipper before the finished ladders twist again; longer while the short pieces are shown side by side
const openAt = (i, t) => { const u = fork(t) - i, up = mix(I0, IMIN - 8, ss(T.unz + .1, T.unz + 1.9, t)); return ss(-.5, 9, u) * ss(0, 6, i - up); };   // 0 = still a ladder, 1 = fully apart
const frame = (i, t, side) => { const u = fork(t) - i, k = 1 - ss(T.unz, T.unz + 1.7, t), d = camAt.d ?? 20;
  return { x: side * apart(t) * openAt(i, t) + .45 * ss(22, 36, d) * Math.sin(yOf(i) * .42 + TAU * t / DUR), y: yOf(i), phi: phase(t) + D * (u < 0 ? u : k * u + (1 - k) * sp(u - flat(t))) }; };
const M4 = () => new THREE.Matrix4(), ry = a => M4().makeRotationY(a), tr = (x, y, z) => M4().makeTranslation(x, y, z), ZT = -.16, ZB = -Math.tan(GROOVE);
const flipY = ry(PI), flipZ = M4().makeRotationZ(PI);
// one letter with its piece of side rail. s: -1 = on the left of its ladder, 1 = on the right. dir: which way its rail runs, 1 = up
const nuc = (list, L, s, f, i, str, dir, o = {}) => { const M = tr(f.x, f.y, f.z ?? 0).multiply(ry(f.phi)), off = o.off ?? V(0, 0, 0), sc = o.sc ?? 1; if (sc <= .001) return;
  if (o.off || o.rot || sc !== 1) M.multiply(tr(s * .5 + off.x, off.y, off.z)).multiply(M4().makeRotationFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0])))).multiply(M4().makeScale(sc, sc, sc)).multiply(tr(-s * .5, 0, 0));
  const tile = M.clone().multiply(tr(s, 0, ZT)); if (s > 0) tile.multiply(flipY); const sugar = M.clone().multiply(tr(s * .87, 0, ZB * .62)); if (dir < 0) sugar.multiply(flipZ);
  const bead = V(s + (o.curl ?? 0) * s * .26, -(o.curlY ?? 0) * .13, ZB + (o.curl ?? 0) * .3).applyMatrix4(M); const q = { L, i, str, dir, tile, sugar, bead, sc, b: o.b ?? 1, placed: o.placed ?? true, c: V(s * .5, 0, 0).applyMatrix4(M) }; list.push(q); return q; };
const fade = (t, a, z, w = .3) => ss(a, a + w, t) * (1 - ss(z - w, z, t));
// proof-reading: a light steps from letter to letter and stops on the bad one, while the copier nudges to and fro; then the bad letter flashes
const TICK = [.12, .47, .82].map(k => T.checks + k), PROBE = [[T.checks - .1, IE - 3], [TICK[0] + .08, IE - 3], [TICK[1] - .05, IE - 2], [TICK[1] + .08, IE - 2], [TICK[2] - .05, IE - 1], [TICK[2] + .08, IE - 1], [T.checks + 1.15, IE]];
const probe = t => lin(PROBE, t), probeOn = t => fade(t, T.each + .2, T.fit + .1), alarm = t => fade(t, T.fit - .15, T.cut + .3) * (.5 - .5 * Math.cos((t - T.fit + .15) * TAU * 2.2));
const nudge = t => t > T.each && t < T.each + 1.86 ? -1.25 * (.5 - .5 * Math.cos((t - T.each) * TAU / .62)) : 0, judder = t => fade(t, T.fit - .15, T.back, .15) * Math.sin(t * 27);
const pieceK = t => ss(T.so, T.so + .5, t) * (1 - ss(JOIN[1], JOIN[1] + .5, t));   // short pieces are lit differently until they are joined
const R0 = rng(77), rand = Array.from({ length: 900 }, () => R0() - .5);
// path of a loose letter into its gap: from the dim background, between the two sides, into place
const fly = (i, s, k, key) => { const e = k * k * (3 - 2 * k), a = (1 - e) ** 2, b = 2 * e * (1 - e), r = n => rand[(Math.abs(i * 7 + key * 131) + n * 13) % 900];
  return { off: V(-(-s) * 0 + s * (a * (1.9 + r(1)) + b * .9), a * (-1 + 3 * r(2)) + b * -.2, a * -3.8 + b * .9), rot: [(1 - e) * r(3) * 1.2, (1 - e) * r(4) * 1.4, (1 - e) * r(5) * 1.6], sc: ss(0, .3, k), placed: k >= 1 }; };
const LOOSE = Array.from({ length: 84 }, (_, n) => ({ L: 'ATCG'[n % 4], x: (R0() - .5) * 8.4, y: R0(), z: n < 12 ? 1 + R0() * 1.2 : -2.9 - R0() * 3.2, a: R0() * TAU, b: R0() * TAU, t0: n < 30 ? R0() * 2 - 2.9 : R0() * 1.1 - .35, front: n < 12 }));
// "A goes with T", "C goes with G": how much rung i is the named pair, and how dark all the rest is
const named = (i, t) => { const c = at('C goes with G'); return i === 15 ? ss(at('A goes with T') - .3, at('A goes with T') + .1, t) * (1 - ss(c - .3, c, t)) : i === 16 ? ss(c - .3, c + .05, t) * (1 - ss(at('That rule') - .1, at('That rule') + .4, t)) : 0; };
const gloom = t => ss(at('A goes with T') - .4, at('A goes with T'), t) * (1 - ss(at('That rule') - .1, at('That rule') + .5, t));
export function state(t) { camAt.d = camAt(t)[0]; const [d, ci] = camAt(t), list = [], [lo, hi] = narrow(t) ? [IMIN, IMAX] : CUT, F = fork(t), joined = k => ss(JOIN[k], JOIN[k] + .3, t);
  const pull = (i, n) => { const a = i === 15 ? at('A goes with T') : at('C goes with G'), z = i === 15 ? end('A goes with T') : end('C goes with G'), k = n > 0 ? ss(a - .3, a + .1, t) * (1 - ss(z - .3, z + .02, t)) : 0, e = named(i, t);   // both letters of the named pair come forward and grow; the right one swings in and fits
    return { off: V(n * .125 * e + .1 * k, -.03 * k, .45 * e + .3 * k), rot: [0, -.25 * k, -.16 * k], sc: 1 + .25 * e, b: 1 + .3 * e + .4 * ss(z - .1, z + .02, t) * (1 - ss(z + .1, z + .7, t)) }; };
  const scan = i => 1 + .9 * probeOn(t) * Math.exp(-((i - probe(t)) ** 2) * 2.5) + (i === IE ? .8 * alarm(t) : 0);
  // "T to A, G to C": the spoken pair comes forward and stays lit, all the rest goes dim
  const out2 = i => i === 11 ? ss(T.ta0 - .25, T.ta0 + .05, t) * (1 - ss(T.gc0 - .05, T.gc0 + .2, t)) : i === 12 ? ss(T.gc0 - .15, T.gc0 + .1, t) * (1 - ss(T.one, T.one + .3, t)) : 0, hush = ss(T.ta0 - .3, T.ta0, t) * (1 - ss(T.one, T.one + .35, t)), dimmed = i => 1 - .7 * hush * (1 - out2(i));
  const fwd = (i, o = {}) => { const k = out2(i); return k > 0 ? { ...o, off: (o.off ?? V(0, 0, 0)).add(V(0, 0, .75 * k)) } : o; };
  for (let i = lo; i <= hi; i++) { const f = frame(i, t, -1), g = frame(i, t, 1), pair = (i === 15 || i === 16) && t < T.unz, b = pair ? pull(i, 1) : {}, a = pair ? pull(i, -1) : {};
    const dim = 1 - .88 * gloom(t) * (1 - named(i, t));   // the spoken pair stays lit
    nuc(list, seqA[i], -1, f, i, 'A', -1, { ...a, b: (a.b ?? 1) * dim * (1 - .7 * hush) }); nuc(list, PAIR[seqA[i]], 1, g, i, 'B', 1, { ...fwd(i, b), b: (b.b ?? scan(i)) * dim * dimmed(i) * (1 + .5 * out2(i)) });
    const dt1 = i > IE ? .5 : i === IE ? .6 : i > 12 && i < 25 ? .6 : .95, k1 = clamp((t - lead[i]) / dt1 + 1), k2 = clamp((t - lag[i]) / (i > 13 ? .5 : .9) + 1), glow = T0 => ss(T0 - .05, T0, t) * (1 - ss(T0, T0 + .5, t)) * .7;
    if (k1 > 0) nuc(list, PAIR[PAIR[seqA[i]]], -1, g, i, 'NR', -1, { ...fwd(i, k1 < 1 ? fly(i, -1, k1, 1) : {}), b: (scan(i) + glow(lead[i])) * dimmed(i) * (1 + .5 * out2(i)) });
    if (k2 > 0) { const fr = FRAG.findIndex(r => i >= r[0] && i <= r[1]), near = n => [1, .35][n] ?? 0, top = fr > 0 ? near(i - FRAG[fr][0]) * (1 - joined(fr - 1)) : 0, bot = fr < JOIN.length ? near(FRAG[fr][1] - i) * (1 - joined(fr)) : 0;   // loose ends stand out until joined
      nuc(list, PAIR[seqA[i]], 1, f, i, 'NL', 1, { ...(k2 < 1 ? fly(i, 1, k2, 2) : {}), curl: top + bot, curlY: top - bot, b: (1 + glow(lag[i])) * (1 - .7 * hush) * (1 + pieceK(t) * (fr === 1 ? .3 : fr < 3 ? -.2 : 0)) }); } }
  // the wrong letter: lands badly, sits crooked, is cut out and drifts off
  const kw = clamp((t - T.wrong) / .8 + 1); if (kw > 0 && t < T.cut + 2) { const g = frame(IE, t, 1), f = fly(IE, -1, kw, 3), pop = ss(T.cut, T.cut + .45, t), out = ss(T.cut + .35, T.cut + 1.5, t), jig = (.02 * Math.sin(t * 7) + .05 * fade(t, T.fit - .1, T.cut) * Math.sin(t * 24)) * (1 - pop), sit = ss(.6, 1, kw);   // pop: straight out towards the viewer; out: then down past the empty letters and away
    nuc(list, WRONG, -1, g, IE, 'X', -1, { off: f.off.add(V(-.2 * sit - .1 * pop - .4 * out, .05 * sit - 1.3 * out, .16 * sit + 1.3 * pop - 3.6 * out * out)), b: 1 + .9 * alarm(t), rot: [f.rot[0] + out * .5, f.rot[1] - .1 * sit, f.rot[2] + .24 * sit + jig + out * 1.3], sc: f.sc * (1 - ss(T.cut + 1, T.cut + 1.55, t)), placed: kw >= 1 && t < T.cut }); }
  for (const [n, q] of LOOSE.entries()) { const t0 = T.loose + q.t0, k = ss(t0, t0 + .7, t) * (q.front ? 1 : 1 - (n % 4 ? ss(T.slide + (n % 9) * .1, T.slide + .8 + (n % 9) * .1, t) : 0)) * (q.front ? 1 : 1 - ss(T.two - .5 + (n % 7) * .06, T.two + .5 + (n % 7) * .06, t)); if (k <= 0) continue;   // loose letters
    const away = q.front ? Math.max(0, t - T.behind + .4) ** 2 * 2.2 : 0; if (away > 12) continue; const sx = q.front ? Math.sign(q.x) : 0, span = 15, y0 = yOf(ci) - 1;
    const y = y0 + (((q.y * span - y0 + .12 * t) % span) + span) % span - span / 2, x = (q.front ? sx * (1.1 + Math.abs(q.x) * .45) : q.x) + sx * away + .25 * Math.sin(t * .6 + q.a);
    const px = d / (d - q.z), cx = camAt(t)[2], near = 1 - ss(.9, 1.5, Math.hypot(cx + (x - cx) * px - .4, yOf(ci) + (y - yOf(ci)) * px - yOf(IE)));   // no loose letter behind the wrong one while it is talked about
    nuc(list, q.L, n % 2 ? 1 : -1, { x, y, z: q.z, phi: .45 * Math.sin(t * .5 + q.b) }, null, 'free', 1, { rot: [.3 * Math.sin(t * .4 + q.a), 0, .5 * Math.sin(t * .45 + q.b)], off: V(0, 0, 0), sc: k * (1 - near * fade(t, T.first + .8, T.look, .7)), placed: false, b: (1 - .58 * ss(T.behind, T.slide, t)) * (1 - .7 * hush) }); }
  return { list, F, lo, hi }; }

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
  col+=vec3(.12,.3,.42)*exp(-dot(q-vec3(0.,.16,0.).xy,q-vec2(0.,.16))*3.2)*(.65+.7*a);col+=vec3(.42,.3,.2)*exp(-length(q-vec2(-.45,.85))*2.4)*.8;
  vec3 cc=mix(vec3(.02,.06,.12),vec3(.08,.18,.26),a);for(int i=0;i<7;i++){float k=float(i);vec2 o=vec2(h3(vec3(k,1.,2.))-.5,h3(vec3(k,5.,3.))-.5)*vec2(1.5,2.1);float r=length((q-o)*vec2(1.,.7));cc+=mix(vec3(.06,.2,.24),vec3(.2,.12,.26),h3(vec3(k,9.,1.)))*(smoothstep(.34,.2,r)*.45+.5*smoothstep(.07,.0,abs(r-.27)));}col=mix(col*.8,cc,c);col*=1.-.4*dot(q,q)*.7;gl_FragColor=vec4(col,1.);}` })); back.frustumCulled = false; back.renderOrder = -20; scene.add(back);

// tiles: A and T meet in two round knobs (two bonds), C and G in three teeth (three bonds); A and G are the long ones
const HT = .29, TH = .15, edge = { A: y => .1 * Math.abs(Math.sin(TAU * y)) ** .8, G: y => .11 * (1 - Math.abs(((y * 3) % 1) * 2 - 1)) }; edge.T = edge.A; edge.C = edge.G;
const tileGeo = L => { const big = L === 'A' || L === 'G', s = new THREE.Shape(), r = .05, x0 = .2, y0 = -HT / 2, n = 48; s.moveTo(x0 + r, y0);
  for (let k = 0; k <= n; k++) { const y = k / n, e = edge[L](y); s.lineTo(big ? 1.085 + e : .885 - e, y0 + y * HT); }
  s.lineTo(x0 + r, y0 + HT); s.quadraticCurveTo(x0, y0 + HT, x0, y0 + HT - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return new THREE.ExtrudeGeometry(s, { depth: TH - .03, bevelEnabled: true, bevelThickness: .015, bevelSize: .01, bevelOffset: -.01, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -(TH - .03) / 2); };
const letterGeo = L => { const g = new THREE.PlaneGeometry(.27, .27), h = g.clone().rotateY(PI), x = L === 'A' || L === 'G' ? .62 : .49, z = TH / 2 + .004; g.translate(x, 0, z); h.translate(x, 0, -z);   // a separate, correctly written letter on each face, so none is ever mirrored
  const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...g.attributes[k].array, ...h.attributes[k].array]), k === 'uv' ? 2 : 3)); o.setIndex([...g.index.array, ...[...h.index.array].map(n => n + 4)]); return o; };
const letterTex = L => { const c = mk(256, 256), g = c.getContext('2d'); g.font = '900 236px "Segoe UI", Arial'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#101a3a'; g.fillStyle = '#fff'; g.strokeText(L, 128, 212); g.fillText(L, 128, 212); return tex(c); };
const inst = (geo, mat, n, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = m.receiveShadow = shadow; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return m; };
const tiles = {}, glyphs = {}; for (const L of 'ATCG') { tiles[L] = inst(tileGeo(L), new THREE.MeshPhysicalMaterial({ color: COL[L], emissive: COL[L], emissiveIntensity: .14, roughness: .34, clearcoat: .7, clearcoatRoughness: .25 }), 260);
  glyphs[L] = inst(letterGeo(L), new THREE.MeshBasicMaterial({ map: letterTex(L), alphaTest: .45, color: '#e8e8e8' }), 260, false); }
const railMat = c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .1, roughness: .38, clearcoat: .6, clearcoatRoughness: .3, sheen: .4 });
const penta = (() => { const s = new THREE.Shape(); [[0, .15], [.1, .03], [.075, -.1], [-.075, -.1], [-.1, .03]].forEach(([x, y], k) => k ? s.lineTo(x, y) : s.moveTo(x, y)); const g = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: 2 }).translate(0, 0, -.025); return g; })();   // the sugar, pointing the way its rail runs
const beads = inst(new THREE.SphereGeometry(.135, 20, 14), new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .7, clearcoatRoughness: .25 }), 700), sugars = inst(penta, new THREE.MeshPhysicalMaterial({ roughness: .45, clearcoat: .4, clearcoatRoughness: .4 }), 700);
// a tiny edge that mirrors the sun for one frame would flash through the bloom: cap the brightness
const cap = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.7));\n#include <opaque_fragment>'); }; }; [beads, sugars, ...Object.values(tiles)].forEach(m => cap(m.material));
class Path extends THREE.CatmullRomCurve3 { getPointAt(u, o) { return this.getPoint(u, o); } getTangentAt(u, o) { return this.getTangent(u, o); } }
const tubes = []; let tubeN = 0; const matOld = railMat(OLD), matNew = railMat(NEW), oldGlow = t => fade(t, at('half of each') - .05, END + .5, .4),colOld = new THREE.Color(OLD), colNew = new THREE.Color(NEW), nowNew = new THREE.Color(), matHi = railMat(NEW), matLo = railMat(NEW), HI = new THREE.Color('#ff86e6'), LO = new THREE.Color('#7f35ff');   // HI, LO: neighbouring short pieces, two shades of the new colour
[matOld, matNew, matHi, matLo].forEach(cap);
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
  m.onBeforeCompile = s => { s.uniforms.rimC = { value: new THREE.Color(rim) }; s.fragmentShader = 'uniform vec3 rimC;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float edgeK = 1. - saturate(dot(normal, normalize(vViewPosition)));\noutgoingLight += rimC * pow(edgeK, 2.6) * .55;\noutgoingLight = min(outgoingLight, vec3(1.7));\ndiffuseColor.a = mix(diffuseColor.a, 1., pow(edgeK, 2.2) * .8 * smoothstep(0., .5, diffuseColor.a));\n#include <opaque_fragment>'); }; return m; };
const body = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };
// see-through machine: a depth-only copy is drawn first, so only the nearest surface shows and the letters stay readable behind it
const veil = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const ghost = (geo, mat, op) => { const g = new THREE.Group(), pre = new THREE.Mesh(geo, veil), m = new THREE.Mesh(geo, mat); mat.transparent = true; mat.opacity = op; pre.renderOrder = 1; m.renderOrder = 2; g.add(pre, m); return g; };
// ring unzipper: six parts, two tiers, waist between them
const partGeo = blob([...cloud(0, .46, 0, .3, .24, .58, 34, .25), ...cloud(0, -.42, .02, .3, .24, .54, 34, .25), ...cloud(0, 0, 0, .18, .2, .36, 12, .2)], 1.15, 104);
const ring = new THREE.Group(), parts = [], tint = ['#ef8f86', '#e57f92', '#f2a07f', '#e88a9c', '#ee9a8a', '#dd7690']; for (let k = 0; k < 6; k++) { const m = ghost(partGeo, flesh(tint[k], '#ffd9c4'), 1); parts.push(m); ring.add(m); } scene.add(ring);
const ringState = t => { const F = fork(t), i = F - 3.5, come = ss(at('tiny') - .75, at('clamps'), t), o = openAt(i, t); return { i, x: mix(5.2, 0, come) + (apart(t) + 1.4) * o, y: yOf(i), z: 1.2 * Math.sin(PI * come) * .4, R: mix(1.78, 1.5, ss(.1, .38, o)), gap: 1 - ss(at('clamps'), end('clamps on'), t) + ss(T.unz - .15, T.unz + .3, t) * (1 - ss(T.unz + .75, T.unz + 1.4, t)), show: t > at('First') && t < T.both - .3 }; };
// copier, shaped like a half-open right hand and about four rungs tall: palm behind the working end, wrist outside the old side, thumb and finger over the old side only,
// so the finished pairs, the new side and the bare letters ahead stay in view. Local +y = back over finished ladder
const handGeo = blob([...cloud(.2, .02, -1.02, 1.05, .56, .26, 64, .24), ...cloud(-1.02, .3, -.95, .32, .34, .22, 16, .2), ...cloud(1.5, .03, -.3, .3, .6, .5, 40, .24), ...arc(12, k => { const a = mix(-.3, 1.75, k); return [.92 + .64 * Math.cos(a), .56 + .05 * k, -.18 + .62 * Math.sin(a)]; }, .2), ...arc(10, k => { const a = mix(-.3, 1.35, k); return [.94 + .64 * Math.cos(a), -.5 - .05 * k, -.18 + .6 * Math.sin(a)]; }, .18)], 2.1, 160);
const hand = () => { const g = body(handGeo, flesh('#12b5a0', '#c4fff2', .16)); scene.add(g); return g; };
const smoothHand = hand(), handA = hand(), handB = hand();
// the copier's cutter: two blades on a short arm, kept behind the palm until it is needed
const claw = new THREE.Group(), line = (n, fn) => Array.from({ length: n }, (_, k) => fn(k / (n - 1))), bladeGeo = blob(line(28, k => [.02 + .2 * Math.sin(PI * k), -.58 * k, 0, mix(.095, .035, k)]), .75, 120), armGeo = blob(line(24, k => [-.3 * Math.sin(PI * k), .5 * k, -1.05 * k, .1 + (k < .08 ? .05 : 0)]), 1.3, 120), clawM = flesh('#86ead6', '#e8fffa', .06), blades = [0, PI].map(a => { const m = body(bladeGeo, clawM), h = new THREE.Group(); m.rotation.y = a; h.add(m); claw.add(h); return h; }); claw.add(body(armGeo, clawM)); smoothHand.add(claw);
const LK = [[T.behind + .1, -13], [T.slide + .1, 6.3], ...Object.entries(lead).map(([i, a]) => [a, +i]).filter(k => k[1] >= 7 && k[1] < IE).sort((a, b) => a[0] - b[0]), [T.wrong - .35, IE], [T.back, IE], [T.back + .5, IE - 2.3], [T.cut + .75, IE - 2.3], [T.again - .1, IE], ...Object.entries(lead).map(([i, a]) => [a, +i]).filter(k => k[1] > IE).sort((a, b) => a[0] - b[0]), [T.two + 1.4, 74]];
const leadPos = t => soft(x => lin(LK, x), t, .3);
// short-piece copiers: [time, rung, how far away from the strand]. Two of them take turns, so none has to jump
const HA = [[T.behind + .1, 13, 1], [T.slide + .1, 13, 0], [T.gc - .5, 7, 0], [T.run + .5, IMIN, 0], [T.opp, 24, 1], [T.so - .1, 27.6, 1], [T.short + .1, 27, 0], [T.pieces + .4, 21, 0], [T.pieces + .95, 20.4, 1], [T.look - .5, 34, 1], [T.look + .1, 34, 0], [T.look + .6, 28, 0], [T.two, 26, 1]];
const HB = [[T.opp - .2, 21, 1], [T.so, 20, 0], [T.short + .12, 14, 0], [T.pieces + .3, 13, 1], [T.look - .2, 42, 1], [T.look + .45, 41, 0], [T.look + 1, 35, 0], [T.two + .1, 33, 1]];
const key3 = (K, t, k) => soft(x => lin(K.map(r => [r[0], r[k]]), x), t, .2);
// joiner: small ring that closes round the ladder at each break
const joiner = new THREE.Group(), jm = flesh('#e2b23f', '#fff0b0', .12), jGeo = blob([...arc(26, k => { const a = mix(.35, TAU - .35, k); return [1.32 * Math.cos(a), .12 * Math.sin(3 * a), 1.32 * Math.sin(a)]; }, .19), ...cloud(-1.38, 0, 0, .22, .34, .3, 14, .18)], 1.95, 110); joiner.add(body(jGeo, jm)); scene.add(joiner);
const JK = [[T.pieces - .1, 11, 1], [T.join + .02, 13.5, 0], [JOIN[0] + .25, 13.5, 0], [JOIN[1] - .08, 20.5, 0], [JOIN[1] + .25, 20.5, 0], [T.first + .5, 22, 1]];
const glow = Array.from({ length: 5 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.renderOrder = 5; scene.add(s); return s; });
const dustG = new THREE.BufferGeometry(), DN = 900, dp = new Float32Array(DN * 3), dR = rng(5); for (let i = 0; i < DN; i++) dp.set([(dR() - .5) * 22, (dR() - .5) * 38, 3 - dR() * 20], i * 3); dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ map: glowSprite, size: .13, color: '#a8dcff', transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; scene.add(dust);
// packed DNA far behind: threads wound round beads (how a living cell stores it)
const threads = new THREE.Group(); { const r = rng(23), bm = [], tm = new THREE.MeshStandardMaterial({ color: '#4f86ad', roughness: .7, fog: false, transparent: true }), up = V(0, 1, 0);
  for (let n = 0; n < 11; n++) { const p = V((r() - .5) * 20, (r() - .5) * 26, -9 - r() * 9), pts = [], dir = V(r() - .5, r() - .5, (r() - .5) * .4).normalize(); for (let k = 0; k < 13; k++) { pts.push(p.clone()); dir.add(V(r() - .5, r() - .5, (r() - .5) * .5).multiplyScalar(1.3)).normalize(); p.addScaledVector(dir, 1.7); p.z = clamp(p.z, -19, -8.5); }
    const c = new THREE.CatmullRomCurve3(pts); threads.add(new THREE.Mesh(new THREE.TubeGeometry(c, 160, .13, 6), tm)); for (let k = 0; k < 17; k++) bm.push([c.getPointAt(k / 17), c.getTangentAt(k / 17)]); }
  const m = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.42, .35, 6, 14), new THREE.MeshPhysicalMaterial({ color: '#5a6fb0', roughness: .6, fog: false, transparent: true }), bm.length); bm.forEach(([p, d], i) => m.setMatrixAt(i, M4().compose(p, new THREE.Quaternion().setFromUnitVectors(up, d), V(1, 1, 1)))); m.frustumCulled = false; threads.add(m); scene.add(threads); }

// ---------- the living cell: outer skin, nucleus wall with pores, and the working parts between them ----------
const SEMI = V(4.95, 10, 5), NUC = V(3, 7.9, 3.1), sphere = new THREE.SphereGeometry(1, 128, 96);
const shell = (semi, kind, order) => { const m = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ side: kind === 'fill' || kind === 'nfill' ? THREE.BackSide : THREE.FrontSide, transparent: !kind.includes('fill'), depthWrite: false, blending: kind.includes('fill') ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { semi: { value: semi }, x: { value: 0 }, e: { value: 1 }, a: { value: 1 }, t: { value: 0 } },
  vertexShader: `uniform vec3 semi;uniform float x,e,t;varying vec3 vp,vn,vw;void main(){vp=position;vec3 q=position*semi*(1.+.018*sin(position.y*7.+t)+.014*sin(position.x*6.-t+position.z*5.));vn=normalize(position/semi);vec3 w=vec3(x,0.,0.)+q*e;vw=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader: `varying vec3 vp,vn,vw;uniform float a,t;${NOISE}
  void main(){vec3 v=normalize(cameraPosition-vw);float f=max(0.,1.-abs(dot(normalize(vn+.16*(vec3(n3(vp*9.),n3(vp*9.+5.),n3(vp*9.+9.))-.5)),v)));float n=fb(vp*vec3(5.,8.,5.)+2.);vec3 c;float o;float key=smoothstep(-.4,1.,dot(vn,normalize(vec3(-.5,.6,.6))));
  ${{ fill: 'c=mix(vec3(.02,.1,.17),vec3(.12,.42,.42),n*n*1.8)*(1.2-.5*f)+vec3(.1,.06,.1)*fb(vp*16.);o=.96;', nfill: 'c=mix(vec3(.02,.04,.17),vec3(.17,.14,.46),n*n*1.7)+vec3(.13,.24,.5)*pow(1.-f,3.)*.5;o=.93;',
    skin: 'c=mix(vec3(.2,.62,.66),vec3(.85,1.,.95),pow(f,3.)*.8+.25*key);o=.05+.1*n*key+.85*pow(f,3.2);', nskin: `vec3 g=vp*vec3(9.,17.,9.);vec3 id=floor(g),r=fract(g)-.5;float d=length(r-(vec3(h3(id),h3(id+3.),h3(id+7.))-.5)*.4);float pore=smoothstep(.27,.2,d);float rimp=smoothstep(.36,.27,d)*(1.-pore);
      c=mix(vec3(.42,.36,.85),vec3(.9,.82,1.),pow(f,2.2)+.35*key)+rimp*vec3(.25,.22,.3);o=(.03+.05*key+.85*pow(f,2.)+rimp*.14*key)*(1.-pore*.5);` }[kind]}
  gl_FragColor=vec4(c,o*a);
  #include <tonemapping_fragment>
  }` })); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m; };
const organs = (() => { const g = new THREE.Group(), r = rng(61), mito = mk(256, 64), c = mito.getContext('2d'); c.fillStyle = '#d9603c'; c.fillRect(0, 0, 256, 64); for (let k = 0; k < 26; k++) { c.strokeStyle = k % 2 ? 'rgba(140,46,34,.75)' : 'rgba(255,170,120,.6)'; c.lineWidth = 3 + 2 * r(); c.beginPath(); c.moveTo(k * 10 + 4, 0); c.bezierCurveTo(k * 10 - 4, 20, k * 10 + 12, 40, k * 10 + 4, 64); c.stroke(); }
  const mt = tex(mito); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.rotation = PI / 2; mt.repeat.set(1, 2); const mm = new THREE.MeshPhysicalMaterial({ map: mt, roughness: .4, clearcoat: .5 }), geo = new THREE.CapsuleGeometry(.3, .75, 10, 20); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .16 * p.getY(i) ** 2); geo.computeVertexNormals(); }
  const spot = (lo, hi) => { const a = r() * TAU, k = mix(lo, hi, r()); return V(Math.cos(a) * mix(NUC.x, SEMI.x, k), Math.sin(a) * mix(NUC.y, SEMI.y, k), (r() - .3) * 1.6); };
  for (let k = 0; k < 24; k++) { const m = new THREE.Mesh(geo, mm), a = k / 24 * TAU + r() * .15, q = .5 + r() * .22; m.position.set(Math.cos(a) * mix(NUC.x, SEMI.x, q), Math.sin(a) * mix(NUC.y, SEMI.y, q), (r() - .4) * 1.6); m.rotation.set(r(), r(), a + (r() - .5) * 1.2); m.scale.set(.75 + .25 * r(), 1 + .6 * r(), .8); m.userData.a = r() * TAU; g.add(m); }
  const cols = ['#ffd36e', '#7fe3c8', '#ff9fc4', '#a9d6ff'].map(x => new THREE.MeshPhysicalMaterial({ color: x, roughness: .2, clearcoat: 1, emissive: x, emissiveIntensity: .12 })), sg = new THREE.SphereGeometry(1, 20, 14);
  for (let k = 0; k < 150; k++) { const m = new THREE.Mesh(sg, cols[k % 4]); m.position.copy(spot(.18, .86)); m.scale.setScalar(.05 + .15 * r() ** 2); m.userData.a = r() * TAU; g.add(m); }
  const em = new THREE.MeshPhysicalMaterial({ color: '#5fb4c9', roughness: .5, clearcoat: .3 });   // folded sheets lying round the nucleus
  for (let k = 0; k < 20; k++) { const a0 = [2.6, 5.7, .5, 3.7, 1.7][k % 5] + r() * .15, len = .6 + r() * .4, q = 1.08 + .07 * Math.floor(k / 5), pts = Array.from({ length: 26 }, (_, j) => { const a = a0 + len * (j / 25 - .5); return V(Math.cos(a) * (NUC.x * q + .07 * Math.sin(j * 1.3 + k)), Math.sin(a) * (NUC.y * (1 + (q - 1) * .6) + .07 * Math.cos(j * 1.1)), .5 * Math.sin(j * .5 + k)); }); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .085, 8), em); m.scale.z = 2; m.userData.a = 0; g.add(m); }
  const nm = new THREE.MeshStandardMaterial({ color: '#8b86d8', roughness: .6 });   // the rest of the DNA, loosely packed at the edge of the nucleus
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, p = V(Math.cos(a) * NUC.x * .72, Math.sin(a) * NUC.y * .8, -1.6 - r()), pts = []; for (let j = 0; j < 12; j++) { pts.push(p.clone()); p.add(V((r() - .5) * 1.1, (r() - .5) * 1.5, (r() - .5) * .4)); const f = Math.hypot(p.x / NUC.x, p.y / NUC.y); if (f > .86) { p.x *= .86 / f; p.y *= .86 / f; } } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 100, .075, 6), nm); m.userData.a = 0; g.add(m); }
  return g; })();
const cells = [-1, 1].map((side, k) => { const o = organs.clone(), hold = new THREE.Group(), mats = new Map(); o.traverse(m => { if (m.isMesh) { if (!mats.has(m.material)) { const c = m.material.clone(); c.transparent = true; mats.set(m.material, c); } m.material = mats.get(m.material); } }); hold.add(o); scene.add(hold); return { side, hold, o, mats, fill: shell(SEMI, 'fill', -9), nfill: shell(NUC, 'nfill', -8), nskin: shell(NUC, 'nskin', 8), skin: shell(SEMI, 'skin', 9) }; });

const m0 = new THREE.Color(), dummy = M4(); let now = null;
function draw3D(t) { const S = state(t), [d, ci, cx] = camAt(t), cy = yOf(ci), cellK = ss(22, 33, d); now = S; const yaw = .1 * Math.sin(t * .55) * (1 - cellK);
  look(V(cx + d * Math.sin(yaw), cy + d * .035 * (1 - cellK), d * Math.cos(yaw)), V(cx, cy, 0)); scene.fog.near = d + 1.6; scene.fog.far = d + mix(15, 60, cellK);
  sun.position.set(cx - 5, cy + 8, 10); sun.target.position.set(cx, cy, 0); rimL.position.set(cx + 7, cy + 3, -7); rimL.target.position.copy(sun.target.position); low.position.set(cx - 6, cy - 7, -3); low.target.position.copy(sun.target.position);
  const sh = Math.min(14, d * .32), c = sun.shadow.camera; c.left = -sh; c.right = sh; c.top = sh; c.bottom = -sh; c.near = .5; c.far = 32; c.updateProjectionMatrix();
  back.material.uniforms.p.value.set(cx * (1 - cellK), cy, 0); back.material.uniforms.t.value = 3 * Math.sin(TAU * t / DUR); back.material.uniforms.c.value = cellK;
  // letters
  const n = { A: 0, T: 0, C: 0, G: 0 }; let b = 0; nowNew.copy(colNew).lerp(colOld, ss(END + .5, DUR - .25, t)); matNew.color.copy(nowNew); matNew.emissive.copy(nowNew); for (const [m, c] of [[matHi, HI], [matLo, LO]]) { m.color.copy(nowNew).lerp(c, pieceK(t)); m.emissive.copy(m.color); }   // the finished copy is now "the book" of the next cell
  const og = oldGlow(t), gl = gloom(t); matOld.color.copy(colOld).multiplyScalar(1 - .72 * gl); matOld.emissive.copy(colOld); matOld.emissiveIntensity = .1 * (1 - gl) + .55 * og;
  for (const q of S.list) { const k = n[q.L]++; tiles[q.L].setMatrixAt(k, q.tile); tiles[q.L].setColorAt(k, m0.setRGB(q.b, q.b, q.b)); glyphs[q.L].setMatrixAt(k, q.tile); m0.setScalar(Math.min(1, q.b)); glyphs[q.L].setColorAt(k, m0);
    const col = q.str === 'A' || q.str === 'B' ? colOld : q.str === 'NL' && q.i <= FRAG[2][1] ? (q.i >= FRAG[1][0] && q.i <= FRAG[1][1] ? matHi : matLo).color : nowNew, rb = mix(1, clamp(q.b, .28, 1), gl), rs = q.sc * (col === colOld ? 1 + .5 * og : 1); beads.setMatrixAt(b, dummy.makeScale(rs, rs, rs).setPosition(q.bead)); beads.setColorAt(b, m0.copy(col).multiplyScalar(rb)); sugars.setMatrixAt(b, q.sugar); sugars.setColorAt(b, m0.copy(col).multiplyScalar(.8 * rb)); b++; }
  for (const m of [...'ATCG'].flatMap(L => [tiles[L], glyphs[L]])) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; for (const L of 'ATCG') tiles[L].count = glyphs[L].count = n[L];
  beads.count = sugars.count = b; beads.instanceMatrix.needsUpdate = beads.instanceColor.needsUpdate = sugars.instanceMatrix.needsUpdate = sugars.instanceColor.needsUpdate = true;
  // side rails
  tubeN = 0; tubes.forEach(m => m.visible = false); const by = {}; for (const q of S.list) if (q.i !== null) (by[q.str] ??= {})[q.i] = q;
  for (const k of 'AB') tube(Object.values(by[k]).sort((a, z) => a.i - z.i).map(q => q.bead), matOld, .095 * (1 + .6 * og));
  const grow = (O, a, z, times, mat = matNew) => { const s = Math.sign(z - a) || 1, pts = []; for (let i = a; s * i <= s * z; i += s) { const q = O?.[i]; if (!q || t < times[i]) break; const e = ss(0, .14, t - times[i]); pts.push(pts.length && e < 1 ? pts.at(-1).clone().lerp(q.bead, Math.max(.02, e)) : q.bead); } tube(pts, mat); };
  const link = (O, a, z, T0) => { const e = ss(T0, T0 + .3, t); if (e > 0 && O?.[a]?.placed && O?.[z]?.placed) tube([O[a].bead, O[a].bead.clone().lerp(O[z].bead, e)], matNew); };
  const L0 = Math.max(S.lo, IMIN), H0 = Math.min(S.hi, IMAX); if (L0 < I0) { grow(by.NR, L0, I0 - 1, lead); link(by.NR, I0 - 1, I0, JOINLEAD); } grow(by.NR, I0, H0, lead);
  FRAG.forEach(([a, z], k) => { const p = Math.max(a, L0), q = Math.min(z, H0); if (q >= p) grow(by.NL, q, p, lag, [matLo, matHi, matLo][k]); if (k < JOIN.length && z < H0) link(by.NL, z, z + 1, JOIN[k]); });
  if (by.X?.[IE] && by.NR?.[IE - 1]) { const e = ss(T.wrong - .03, T.wrong + .15, t) * (1 - ss(T.cut, T.cut + .1, t)); if (e > 0) tube([by.NR[IE - 1].bead, by.NR[IE - 1].bead.clone().lerp(by.X[IE].bead, e)], matNew); }
  // machines
  const r = ringState(t), seen = 1 - ss(T.behind, T.slide + .3, t); ring.visible = r.show && seen > 0;   // it runs on ahead, out of the picture
 ring.position.set(r.x, r.y, r.z); ring.rotation.set(.34, 0, -.05 + .03 * Math.sin(t * 1.3), 'ZXY'); const g6 = PI / 3 * (1 - .15 * r.gap);
  parts.forEach((m, k) => { m.children[1].material.opacity = seen; const a = PI + PI + (k - 2.5) * g6, w = .05 * Math.sin(t * 9 - k * PI / 3) * ss(T.unz, T.unz + .5, t); m.position.set((r.R + w) * Math.cos(a), w * .8, (r.R + w) * Math.sin(a)); m.rotation.set(0, -a, 0); });   // the way in is on the left (a = PI)
  const armX = i => { const f = frame(i, t, 1); return f.x; }, place = (h, i, side, off) => { h.position.set(side * (armX(i) + off * 5.5), yOf(i) - (side < 0 ? 0 : 0), -off * 1.2); h.rotation.set(.05 * Math.sin(t * 1.7 + side), off * .5 * side, side < 0 ? PI : 0); };
  smoothHand.visible = t > T.behind - .2 && t < T.two + 1.3; place(smoothHand, leadPos(t) + nudge(t), 1, 0); smoothHand.position.x += .05 * judder(t); smoothHand.rotation.z += .05 * judder(t + .06) - .1 * nudge(t); handA.visible = t > T.behind && t < T.two; place(handA, key3(HA, t, 1), -1, key3(HA, t, 2)); handB.visible = t > T.opp - .3 && t < T.two + .2; place(handB, key3(HB, t, 1), -1, key3(HB, t, 2));
  { const k = ss(T.back + .25, T.cut - .12, t) * (1 - ss(T.cut + .3, T.cut + .7, t)), open = mix(.12, .62, 1 - ss(T.cut - .12, T.cut + .02, t)); claw.visible = k > .01; claw.position.set(-1 - .5 * Math.sin(PI * k), mix(.35, -.08, k), mix(-1.05, .1, k)); claw.scale.setScalar(mix(.4, 1, k)); blades[0].rotation.z = open; blades[1].rotation.z = -open; }   // reaches forward, then snaps shut on the word "cuts"
  const jo = key3(JK, t, 2), ji = key3(JK, t, 1); joiner.visible = t > T.pieces - .2 && t < T.first + .7; joiner.position.set(-armX(ji) - jo * 5, yOf(ji), 0); joiner.rotation.set(.3, .2 * Math.sin(t * 2), .06);
  glow.forEach(s => s.visible = false); const shine = (k, p, col, size, a) => { if (a <= .01) return; const s = glow[k]; s.visible = true; s.position.copy(p); s.position.z += .4; s.material.color.set(col); s.material.opacity = a; s.scale.setScalar(size); };
  [0, 1].forEach(k => { const z = FRAG[k][1], q = by.NL?.[z], w = by.NL?.[z + 1]; if (q && w) shine(k, q.bead.clone().lerp(w.bead, .5), '#ffe9a0', 1.5, ss(JOIN[k] - .05, JOIN[k] + .1, t) * (1 - ss(JOIN[k] + .2, JOIN[k] + .8, t))); });
  if (by.NR?.[IE - 1]) shine(2, by.NR[IE - 1].bead, '#ffffff', 1.3, ss(T.cut - .05, T.cut + .05, t) * (1 - ss(T.cut + .1, T.cut + .45, t)));
  { const f = frame(IE, t, 1); shine(3, V(f.x - .1, yOf(probe(t)), .5), '#d8fbff', 1.7, .3 * probeOn(t)); shine(4, V(f.x - .6, yOf(IE), .5), '#ff5a48', 2.3, .8 * alarm(t) * (1 - ss(T.cut, T.cut + .3, t))); }
  // surroundings
  dust.position.y = cy * .25; dust.position.x = .3 * Math.sin(t * .4); dust.material.opacity = .5 * (1 - cellK); dust.visible = cellK < 1; threads.visible = d < 27; threads.children.forEach(m => m.material.opacity = .55 * (1 - ss(16, 26, d))); threads.position.set(cx * .5, cy * .55, -mix(0, 26, ss(17, 27, d)));
  const two = t > T.unz, e = two ? 1 : mix(6, 1, ss(17, 34, d)), a = two ? ss(at('cells', 2) + .05, at('cells', 2) + .5, t) : ss(19, 29, d), tw = TAU * t / DUR; for (const c2 of cells) {   // at the end the two ladders are apart before a cell shows round each
    c2.mats.forEach(m => m.opacity = two ? a : 1); const on = a > .002 && (two || c2.side < 0), x = two ? c2.side * apart(t) : 0; c2.hold.visible = on && d > 22; c2.hold.position.set(x, 0, 0); c2.hold.scale.setScalar(e);
    for (const m of [c2.fill, c2.nfill, c2.nskin, c2.skin]) { m.visible = on; const u = m.material.uniforms; u.x.value = x; u.e.value = e; u.a.value = a; u.t.value = tw; }
    if (on) c2.o.children.forEach((m, k) => { if (!m.userData.p) m.userData.p = m.position.clone(); m.position.copy(m.userData.p); if (m.userData.a) m.position.add(V(.12 * Math.sin(3 * tw + m.userData.a), .12 * Math.cos(2 * tw + m.userData.a), 0)); }); }
  return scene; }

// ---------- words on the picture ----------
const stroke = (pts, col, w, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = ctx.lineJoin = 'round'; for (const [c, lw] of [['rgba(6,10,28,.9)', w + 9], [col, w]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } ctx.restore(); };
const LAB = { dna: [at('DNA'), at('Each rung')], rate: [at('hundred thousand') - .05, T.checks + .1], pieces: [T.short - .05, T.pieces + .95], old: [at('half old'), T.both + .15], nw: [at('half new'), T.both + .15] };
function overlay(t) { const find = (s, i) => now.list.find(q => q.str === s && q.i === i), P = v => proj(v.x, v.y, v.z);
  text('DNA', 170, 330, 92, '#ffffff', 'center', fade(t, ...LAB.dna));
  const ar = fade(t, T.opp - .15, T.so + .15); if (ar > 0) { const k = 60 * ((t * .9) % 1); arrow(975, 420 + k, 975, 620 + k, '#e6bcff', ar); arrow(105, 640 - k, 105, 440 - k, '#e6bcff', ar); }
  const pa = fade(t, ...LAB.pieces); if (pa > 0) { const mid = Math.min(920, proj(0, 0, 0)[0] - 40), ty = proj(0, yOf(20.5), 0)[1];   // one bracket beside each short piece, both tied to the words between the two ladders
    for (const k of [1, 2]) { const [p, z] = FRAG[k], a = k === 1 ? pa : pa * ss(lag[z] - .2, lag[z] + .2, t), at3 = i => { const f = frame(i, t, -1); return proj(f.x + 1.32, f.y, -.4); }, [x, y0] = at3(p), y1 = at3(z)[1], ym = (y0 + y1) / 2;
      stroke([[mid - 70, ty + (k === 1 ? -40 : 34)], [x + 4, ym]], '#ffffff', 9, a); stroke([[x - 24, y0], [x, y0], [x, y1], [x - 24, y1]], '#ffffff', 9, a); }
    text('SHORT', mid, ty - 8, 60, '#ffffff', 'center', pa); text('PIECES', mid, ty + 58, 60, '#ffffff', 'center', pa); }
  text('1 IN 100,000', 540, 250, 92, '#ffffff', 'center', fade(t, ...LAB.rate));
  const u = 13.8 / camAt(t)[0], w = find('X', IE); if (w) { const [x, y] = P(w.c); circle(x, y, (122 + 6 * Math.sin(t * 5) + 12 * alarm(t)) * u, t < T.fit - .15 ? '#ffffff' : '#ff5a48', fade(t, T.wrong - .1, T.cut + .15), 11);
    const [cx, cy] = P(w.bead), a = fade(t, T.fit - .15, T.back + .3, .2), r = 26, x0 = cx - 92 * u; stroke([[x0 - r, cy - r], [x0 + r, cy + r]], '#ff5a48', 14, a); stroke([[x0 - r, cy + r], [x0 + r, cy - r]], '#ff5a48', 14, a); }
  TICK.forEach((t0, k) => { const q = find('NR', IE - 3 + k); if (q) { const [x, y] = P(q.bead), z = .6 + .4 * ss(t0, t0 + .2, t); stroke([[-24, -2], [-7, 17], [25, -22]].map(([a, b]) => [x - 72 * u + a * z, y + b * z]), '#ffffff', 12, fade(t, t0, T.back + .1, .2)); } });   // these letters are right
  if (t > LAB.old[0] && t < LAB.old[1]) { const iL = faceOn(), tags = [[150, 'OLD', 'A'], [405, 'NEW', 'NL'], [675, 'NEW', 'NR'], [930, 'OLD', 'B']].map(r => [...r, find(r[2], iL), fade(t, ...(r[1] === 'OLD' ? LAB.old : LAB.nw)), r[1] === 'OLD' ? OLD : '#dda6ff']);
    for (const [x, , , q, a] of tags) if (q) { const p = P(q.bead); stroke([[x, 260], p], '#ffffff', 9, a); circle(...p, 13, '#ffffff', a, 9); } for (const [x, s, , , a, c] of tags) label(s, x, 250, 'center', null, c, a); } }
let iFace; const faceOn = () => iFace ??= Array.from({ length: 10 }, (_, k) => 12 + k).sort((a, b) => Math.cos(frame(b, T.both - .3, 1).phi) - Math.cos(frame(a, T.both - .3, 1).phi))[0];   // the rung that lies flat to the viewer while the labels are up, so the four lines do not cross

// ---------- self check: reads the same list that is drawn ----------
function selfCheck() { const bad = [], say = (ok, s) => ok || bad.push(s), at2 = (t, f) => { const S = state(t), m = {}; S.list.forEach(q => { if (q.i !== null && q.placed) (m[q.str] ??= {})[q.i] = q; }); f(S, m); };
  for (let t = 0; t <= DUR; t += .5) at2(t, (S, m) => { let wrong = 0; for (let i = S.lo; i <= S.hi; i++) { const a = m.A[i], b = m.B[i]; say(PAIR[a.L] === b.L, `old pair ${i} at ${t}`); for (const [o, n] of [[b, m.NR?.[i]], [a, m.NL?.[i]], [b, m.X?.[i]]]) if (n && PAIR[o.L] !== n.L) wrong++; }
    say(wrong === (t >= T.wrong && t < T.cut ? 1 : 0), `${wrong} wrong pairs at ${t}`); });
  at2(6, (S, m) => { const p = [10, 11, 12].map(i => V(m.A[i].bead.x, 0, m.A[i].bead.z)), turn = Math.atan2(p[0].clone().cross(p[1]).y, p[0].dot(p[1]));   // turn going down one rung; right-handed = counter-clockwise (+) going up
    say(turn < 0, 'twist is not right-handed'); say(Math.abs(TAU / -turn - 10) < .5, 'not ten rungs per turn'); const g = m.A[10].bead.clone().setY(0).angleTo(m.B[10].bead.clone().setY(0)) / TAU * 3.4; say(g > 1.1 && g < 1.35, `narrow groove ${g}`); });
  at2(6, (S, m) => { for (let i = S.lo; i <= S.hi; i++) say(m.A[i].dir === -m.B[i].dir, 'old strands must run opposite ways'); });
  for (let i = I0; i <= 48; i++) {   // rungs below 48 never come into the picture
    if (i > I0) say(lead[i] > lead[i - 1], `smooth side out of order at ${i}`); say(fork(lead[i]) > i + 4.5, `unzipper not ahead of the smooth copier at ${i}: ${fork(lead[i]) - i}`); say(fork(lag[i]) > i + 2, `unzipper not ahead of short piece at ${i}: ${fork(lag[i]) - i}`); }
  FRAG.forEach(([a, z]) => { for (let i = a; i < z; i++) say(lag[i] > lag[i + 1], `short piece grows the wrong way at ${i}`); });
  at2(IE && T.wrong + 1, (S, m) => { say(m.X?.[IE], 'wrong letter missing'); say(!m.NR[IE] && !m.NR[IE + 1], 'copier went past the wrong letter'); });
  at2(T.bare, (S, m) => say(!m.NR && !m.NL, 'new letters too early')); at2(T.ta + .02, (S, m) => say(m.NR[11].L === 'T' && m.B[11].L === 'A', 'T to A')); at2(T.gc + .02, (S, m) => say(m.NR[12].L === 'G' && m.B[12].L === 'C', 'G to C'));
  for (const t of [T.two + .1, END, DUR]) at2(t, (S, m) => { for (const [o, n] of [['A', 'NL'], ['B', 'NR']]) for (let i = CUT[0]; i <= CUT[1]; i++) say(m[o][i] && m[n]?.[i], `rung ${i} not half old, half new at ${t}`); });
  at2(END, (S, m) => { const c = ['A', 'B', 'NL', 'NR'].map(k => Object.keys(m[k]).length); say(c.every(x => x === CUT[1] - CUT[0] + 1), `counts ${c}`); say(Object.values(m.A).every(q => q.bead.x < 0) && Object.values(m.B).every(q => q.bead.x > 0), 'one ladder per cell'); });
  for (let t = T.slide; t < T.again; t += .25) say(fork(t) - 6.2 > leadPos(t) + 2.5, `ring touches the smooth copier at ${t}`); say(fork(T.slide) - 6.2 > 13 + 2.5, 'ring touches the other copier');
  for (const [t, w] of [[end('get a full'), SEMI.x], [end('half of each'), NUC.x], [at('original'), NUC.x], [END, NUC.x]]) say(apart(t) > 5.15 && apart(t) + w * 1.03 < camAt(t)[0] * .1507, `both cells (then both nuclei) whole and apart at ${t}`);
  say(apart(at('cells', 2) + .05) > SEMI.x * 1.03, 'cells touch when they appear');
  const count = (o, t) => Object.values(o).filter(x => x <= t).length; return [...bad.slice(0, 12), ...grows('opened rungs', fork, 0, DUR), ...grows('new letters', t => count(lead, t) + count(lag, t), 0, DUR)]; }

run({ duration: DUR, draw3D, overlay, selfCheck,
  shots: [['cell and dive', 0], ['twisted ladder', at('The book')], ['pairs', at('Each rung')], ['unzipper', at('First a tiny')], ['bare rows', at('Now each')], ['copiers', T.behind], ['smooth run', T.one], ['short pieces', T.other], ['mistake', T.first], ['two ladders', T.look], ['two cells', T.both], ['loop', END]],
  events: [[.3, 'whoosh', 'fall into the cell'], [at('letters'), 'shimmer', 'the ladder'], [end('A goes with T') - .1, 'pop', 'A and T fit'], [end('C goes with G') - .1, 'pop', 'C and G fit'], [at('tiny'), 'whoosh', 'machine arrives'], [at('clamps'), 'thud', 'clamps on'], [T.unz, 'buzz', 'unzips'], [T.loose, 'shimmer', 'loose letters'], [T.slide - .3, 'whoosh', 'copiers slide in'],
    [T.ta, 'pop', 'T to A'], [T.gc, 'pop', 'G to C'], [T.one, 'rise', 'smooth run'], [T.short, 'tick', 'piece'], [T.pieces + .5, 'tick', 'piece'], [JOIN[0], 'chime', 'joined'], [JOIN[1], 'chime', 'joined'], [T.wrong, 'thud', 'wrong letter'], ...TICK.map(t => [t, 'tick', 'letter checked']), [T.fit, 'buzz', 'bad letter flashes'], [T.cut, 'tick', 'cut out'], [T.again, 'pop', 'right letter'], [T.look, 'whoosh', 'finish and pull back'], [T.two, 'chime', 'two ladders'], [T.both, 'whoosh', 'two cells'], [END + .4, 'shimmer', 'into the new cell']],
  expect: [['DNA', at('DNA') + .5], ['SHORT', T.pieces], ['PIECES', T.pieces + .3], ['1 IN 100,000', end('thousand')], ['OLD', end('half old')], ['NEW', at('new', 1) + .3]] });
