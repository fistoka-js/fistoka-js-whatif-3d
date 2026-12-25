// Why an octopus has three hearts and blue blood. One octopus rig in every body shot; every frame is a pure function of t.
// Anatomy sources:
//  [A] IZVG Pathology poster "Octopus vulgaris", photos and labelled dissection, https://izvg.co.uk/pathology/octopus.pdf :
//      big heart in the midline of the mantle, its aorta running to the head; one gill each side, a pine-cone of folded rows;
//      a gill heart at the inner base of each gill; brain in the head between the eyes; siphon (funnel) under the head.
//  [B] MarLIN, https://www.marlin.ac.uk/species/detail/1117 : two rows of suckers on each arm, dorsal arms slightly shorter, warty skin.
//  [C] Wikipedia Octopus: eight arms, suckers on the inner side, mantle behind the head, pupil a horizontal slit, arms trail when jetting.
//  [D] Wikipedia Branchial heart / Hemocyanin: body -> vena cava -> gill hearts -> gills -> big heart; blue only while carrying oxygen,
//      dissolved in the blood (no cells), two copper atoms hold one oxygen molecule.
import { THREE, run, look, V, ss, mix, clamp, rng, envMap, label as plainLabel, g as ctx, proj, words, cam, glowSprite, curve, at, end, atPhrase, END, grows, renderer, TAU, PI } from '/starter/stage.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DUR = +(END + 2.5).toFixed(2);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ================= times, all from the words =================
const T = { blood1: at('blood'), blue1: at('blue'), three: atPhrase('three hearts'), both: atPhrase('The two go'), together: at('together'), tubes: at('Your'), red: at('red'), oxy1: at('oxygen'), iron: at('iron'),
  octo: atPhrase('An octopus uses'), copper: at('copper'), turns: at('turns'), blue2: at('blue', 2), trouble: at('trouble'), less: at('less'), than: at('than'), pushed: at('pushed'), hard: at('hard'),
  xray: atPhrase('That is where'), extra: at('extra'), two1: at('Two', 2), gills1: at('gills'), one1: atPhrase('one on each'), their: at('Their'), squeeze: at('squeeze'), tired: at('tired'), gills2: at('gills', 2), picks: at('picks'), oxy3: at('oxygen', 3),
  caps: atPhrase('But getting'), uses: atPhrase('uses up some'), push: at('push'), third: atPhrase('So the third'), big: at('big'), takes: at('takes'), gives: atPhrase('It gives'), shove: at('shove'), brain: at('brain'), down: at('down'), arms: at('arms'), armsEnd: end('arms'),
  twoH: atPhrase('Two hearts to'), load: at('load'), deliver: atPhrase('one to deliver'), jet: atPhrase('There is a catch'), when: at('When'), jets: at('jets'), water: at('water'), heart2: at('heart', 2), stop: atPhrase('stop beating'), tires: at('tires'), quickly: at('quickly'), which: at('which'), crawl: at('crawl'), next: atPhrase('So next'), rocks: at('rocks'), saving: at('saving'), breath: at('breath') };

// ================= tables =================
// beats: every key word gets a beat, the gaps between are filled evenly
const fill = (A, gap = .86) => { const o = [A[0]]; for (let i = 1; i < A.length; i++) { const n = Math.max(1, Math.round((A[i] - A[i - 1]) / gap)); for (let j = 1; j <= n; j++) o.push(mix(A[i - 1], A[i], j / n)); } return o; };
const LAG = .3;   // the gill hearts are drawn just ahead of the big heart, so blood visibly arrives before it leaves
const MAIN = [...fill([-.86, 0, T.blue1, T.three + LAG, T.together, T.xray, T.third, T.takes, T.shove, T.deliver, T.when, T.heart2]), ...fill([T.tires + .25, T.crawl, DUR, DUR + .86])];   // no beat from "stop" to "tires"
const GILL = fill([-.86 - LAG, -LAG, T.three, T.two1, T.one1, T.squeeze, T.gills2, T.twoH, T.load, DUR - LAG, DUR - LAG + .86]);
const beatAt = (L, t) => { let o = -9; for (const b of L) if (b <= t + 1e-9) o = b; else break; const x = t - o; return x < .14 ? ss(0, .14, x) : 1 - ss(.14, .58, x); };   // 0 relaxed .. 1 squeezed
const sinceBeat = (L, t) => { let o = -9; for (const b of L) if (b <= t + 1e-9) o = b; else break; return t - o; };
const integral = v => { const n = Math.ceil(DUR * 60) + 2, a = new Float32Array(n + 1); for (let i = 0; i < n; i++) a[i + 1] = a[i] + v(i / 60) / 60; return t => { const x = clamp(t * 60, 0, n - 1), i = Math.floor(x); return mix(a[i], a[i + 1], x - i); }; };
const stopK = t => ss(T.stop, T.stop + .2, t) * (1 - ss(T.tires + .2, T.tires + .7, t));                    // 1 while the big heart stands still
const flowMain = integral(t => (.45 + 2.6 * Math.exp(-sinceBeat(MAIN, t) / .28)) * (1 - .95 * stopK(t))), flowGill = integral(t => .35 + 2.4 * Math.exp(-sinceBeat(GILL, t) / .28));
const XR = [[0, 0], [T.blood1, 0], [T.blue1 + .25, .8], [T.tubes, .85]];                                    // how glassy the skin is on the reef; 1 in the x-ray shots
const heartsK = t => ss(T.three, T.three + .25, t) * (1 - ss(T.together - .3, T.together + .2, t));         // the hearts stay bright through the glassy skin while the question names them
const OX2 = { red: 3, blue: 1 };                                                                            // oxygen carried per carrier drawn: blue less than red, no numbers on screen
const blueK = t => ss(T.turns, T.blue2 + .2, t);                                                            // octopus blood in the tube: pale until oxygen docks
const freshK = t => t < T.squeeze ? 1 : t < T.caps ? (1 - ss(T.squeeze, T.squeeze + .35, t)) + ss(T.picks, T.oxy3 + .1, t) : 1;   // gill: tired blood is squeezed in, then it turns blue
const LOSS = .65;                                                                                           // how far the stream slows down in the fine vessels (part of it, not all)
const WAVE = [[T.shove, 0], [T.brain, 1.35], [T.down, 1.9], [T.arms + .1, 4.4], [T.armsEnd + .1, 8.4], [T.twoH, 10.5]], waveAt = t => curve(WAVE, t);   // the second shove: distance travelled from the big heart
const SQUEEZE = [[T.jet, 0], [T.when, .02], [T.jets, .13], [T.jets + .28, -.26], [T.jets + .75, .08], [T.water + .22, .1], [T.water + .5, -.26], [T.heart2 + .05, .08], [T.stop - .1, .08], [T.stop + .2, -.25], [T.stop + .75, .03], [T.which, 0]];
const JETS = [T.jets, T.water + .22, T.stop - .1];
const jetOn = t => Math.max(...JETS.map(a => ss(a, a + .1, t) * (1 - ss(a + .3, a + .75, t))));
const speed = t => JETS.reduce((s, a) => s + (t > a ? 9 * ss(a, a + .25, t) * Math.exp(-Math.max(0, t - a - .25) / .55) : 0), 0) - .5 * ss(T.tires, T.quickly, t), dist = integral(speed);
const TILT = .55;                                                                                           // the jet travels up and to the left at this angle; everything it passes slides the opposite way
const manJet = t => .6 * (1 - ss(T.quickly, T.which - .05, t));                                            // the window over the big heart stays open until the heart beats again
const PUSH = [T.pushed, T.hard, T.hard + .3], puffs = t => PUSH.map(a => t < a ? -9 : -3.2 + 10 * (t - a));   // three surges run down the octopus vessel, the first two on the words
const puf = (x, t) => puffs(t).reduce((w, c) => w + .19 * Math.exp(-(((x - c) * 1.25) ** 2)) - .11 * Math.exp(-(((x - c + 1.5) * 1.1) ** 2)), 0);
const bundleK = t => ss(T.jets + .05,T.jets + .75, t) * (1 - ss(T.tires - .1, T.tires + .9, t));            // arms trailing in a bundle
// the crawl: it is already moving at the cut, speeds up on "crawl", surges with each pull of the arms and arrives in the opening pose
const CRAWL0 = -7, CR0 = T.which - .5, STEP = 1, crawlI = integral(t => ss(CR0, CR0 + .5, t) * mix(.6, 1, ss(T.crawl - .3, T.crawl + .3, t)) * (1 - ss(END - 1, END + .5, t)) * (1 + .35 * Math.sin(TAU * (t - CR0) / STEP)));
const crawlX = t => CRAWL0 * (1 - crawlI(t) / crawlI(DUR)), bodyX = t => t < T.which - .01 ? 0 : crawlX(t);
const paleK = t => ss(T.tires, T.which, t) * (1 - ss(T.which, T.which + 2, t));                              // tired: a little paler, then the colour comes back while it crawls
const winK = t => t < T.which ? 1 : ss(T.saving - .1, T.saving + .8, t);                                    // the see-through window in the mantle on the reef
const R2 = .17;                                                                                            // on the reef the right gill heart is shown a moment after the left, then the big one: one, two, three
const twoK = t => ss(T.twoH - .1, T.twoH + .2, t) * (1 - ss(T.deliver - .1, T.deliver + .15, t)), oneK = t => ss(T.deliver - .1, T.deliver + .15, t);   // spotlight: two to load, then one to deliver

// ================= shader bits =================
const NOISE = `
vec3 hash3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453123); }
float hash1(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash1(i),hash1(i+vec3(1,0,0)),f.x),mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),f.x),mix(hash1(i+vec3(0,1,1)),hash1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return .53*vnoise(p)+.27*vnoise(p*2.03+7.1)+.13*vnoise(p*4.1+3.3)+.07*vnoise(p*8.3+1.7); }
vec3 vor(vec3 p){ vec3 i=floor(p), f=fract(p); float f1=9., f2=9.; vec3 id=vec3(0.);
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 o=vec3(float(x),float(y),float(z)); vec3 r=o+.1+.8*hash3(i+o)-f; float d=dot(r,r);
    if(d<f1){ f2=f1; f1=d; id=i+o; } else if(d<f2) f2=d; }
  f1=sqrt(f1); f2=sqrt(f2); return vec3(f1, f2-f1, hash1(id)); }
uniform vec2 uCyc; uniform float uCau;
float ridge(vec3 p){ return clamp(1.-abs(2.*vnoise(p)-1.),0.,1.); }
float caustic(vec3 w){ vec2 q = w.xz*1.15 + w.y*.35; vec3 c = vec3(uCyc*.75, 0.);
  vec2 wq = q + .35*vec2(vnoise(vec3(q*1.3,2.)+c.yxz), vnoise(vec3(q*1.3,9.)-c));
  return pow(ridge(vec3(wq*1.1,0.)+c), 7.) + .7*pow(ridge(vec3(wq*1.9+4.,3.)-c.yxz), 8.); }`;
const G = { uCyc: { value: new THREE.Vector2() }, uCau: { value: 1 } };   // caustic clock: walks whole circles, so it loops
const BUMP = `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(gH), hy = dFdy(gH); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
  vec3 nn = abs(det)*normal - sign(det)*(hx*r1 + hy*r2); if (dot(nn, nn) > 1e-14) normal = normalize(nn); }`;
// one patcher for every lit material: world position, noise, bump height gH, moving water light
let patchN = 0;
function patch(m, o) { const id = 'p' + patchN++; m.customProgramCacheKey = () => id;   // else three.js reuses the first patched shader for all
  m.onBeforeCompile = s => { Object.assign(s.uniforms, G, o.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; ${o.vh ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.v ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w_ = vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw_ = instanceMatrix*w_;\n#endif\nvW = (modelMatrix*w_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; ${NOISE} ${o.fh ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat gH = 0.; ${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.color ? BUMP : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 up_ = normalize((viewMatrix*vec4(.15,1.,.35,0.)).xyz); totalEmissiveRadiance += diffuseColor.rgb*vec3(.8,1.,.95)*uCau*1.5*caustic(vW)*smoothstep(-.1,.8,dot(normal,up_)); }\n${o.emis ?? ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${o.last ?? ''}\ngl_FragColor = min(max(gl_FragColor, vec4(0.)), vec4(40.));`); };   // one invalid pixel would become a black block in the bloom
  return m; }

// JS noise for the rock shape
const h1 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return mix(mix(h1(i, j), h1(i + 1, j), f), mix(h1(i, j + 1), h1(i + 1, j + 1), f), g); };
const rockS = (x, z) => .75 * n2(x * .42 + 5.2, z * .42 + 1.3) + .32 * n2(x * 1.05 + 9, z * 1.05) - .17 * Math.max(0, z) - .012 * z * z - .1 * Math.max(0, Math.abs(x + 1) - 4) + .65 * Math.exp(-(((x + 4.9) / 1.8) ** 2) - ((z - .3) / 3) ** 2);   // what the arms lie on, with a hump it climbs over
const rockF = (x, z) => rockS(x, z) + .16 * (n2(x * 2.7, z * 2.7 + 4) - .6) + .05 * (n2(x * 7, z * 7) - .6);

// ================= smooth surfaces from distance fields (surface nets) =================
const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };
const ELL = (x, y, z, cx, cy, cz, a, b, c) => { const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c, k0 = Math.hypot(X, Y, Z), k1 = Math.hypot(X / a, Y / b, Z / c); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
const CAP = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h); };
function nets(f, lo, hi, h) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], at3 = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at3(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let c = 0, x = 0, y = 0, z = 0; const v = q => D[at3(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
    let neg = 0; for (let q = 0; q < 8; q++) if (v(q) < 0) neg++; if (!neg || neg === 8) continue;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) if (!(q & b)) { const u = v(q), w = v(q | b); if (u < 0 !== w < 0) { const m = u / (u - w); x += (q & 1) + (b === 1 ? m : 0); y += (q >> 1 & 1) + (b === 2 ? m : 0); z += (q >> 2) + (b === 4 ? m : 0); c++; } }
    id[at3(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h); }
  const st = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = at3(i, j, k); for (let a = 0; a < 3; a++) { const u = D[o] < 0, w = D[o + st[a]] < 0; if (u === w) continue; const b = st[(a + 1) % 3], c = st[(a + 2) % 3], q = [id[o - b - c], id[o - c], id[o], id[o - b]]; if (u) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }

// ================= the octopus at rest: +Y mantle tip, +Z back (dorsal), eyes +-X, arms in a cone round -Y =================
const L = 6.6, KN = 132, DS = L / KN, TH = 1.03, RR = .3, RY = -.25, sT = Math.sin(TH), cT = Math.cos(TH);
const armLen = i => i === 1 || i === 2 ? .93 : 1;                                                   // [B] dorsal pair slightly shorter
const rad = s => .225 * Math.pow(clamp(1 - s / L), .85) + .011;
const ARMS = Array.from({ length: 8 }, (_, i) => { const a = (i + .5) * TAU / 8, c = Math.cos(a), s = Math.sin(a); const D = V(c * sT, -cT, s * sT), N = V(c * cT, sT, s * cT); return { a, R: V(c * RR, RY, s * RR), D, N, B: D.clone().cross(N), C: new Float32Array(3 * KN + 3), n: new Float32Array(3 * KN + 3), b: new Float32Array(3 * KN + 3) }; });
const FUN0 = [0, .3, -.45], FUN1 = [0, -.2, -.98];                                                  // funnel: under the head on the belly side [A]
function sdfBody(x, y, z) {
  const ax = Math.abs(x), r = Math.hypot(x, z), q = TAU / 8, ang = Math.atan2(z, x), l = Math.abs(ang - (Math.floor(ang / q) + .5) * q);
  let d = ELL(x, y, z, 0, 1.62, -.06, .93, 1.16, .86);                                              // mantle
  d = smin(d, ELL(x, y, z, 0, .95, -.08, .66, .7, .62), .3);
  d = smin(d, ELL(x, y, z, 0, .16, 0, .52, .5, .47), .22);                                          // head
  d = smin(d, ELL(ax, y, z, .43, .33, .15, .27, .26, .27), .12);                                    // eye mounds
  d = smin(d, ELL(ax, y, z, .47, .53, .24, .15, .07, .16), .06);                                    // upper lid above the eye
  d = smin(d, ELL(ax, y, z, .5, .2, .24, .15, .06, .15), .06);                                      // lower lid
  const dr = r - RR, dy = y - RY;
  const arm = (cl, sl) => { const X = r * cl - RR, Z = r * sl, s = X * sT - dy * cT, w = X * cT + dy * sT; if (s < -.1) return Math.hypot(X, dy, Z) - .2; const c = Math.min(s, 1.5); return Math.hypot(w, Z, s - c) - rad(Math.max(0, c)); };
  let a = smin(arm(Math.cos(l), Math.sin(l)), arm(Math.cos(q - l), Math.sin(q - l)), .1);
  const s = dr * sT - dy * cT, w = dr * cT + dy * sT, web = Math.max(Math.abs(w + .03) - .035, s - (1.25 - .55 * ss(.05, q / 2, l)), -s - .1);
  a = smin(a, web, .13); d = smin(d, a, .16);
  d = smin(d, CAP(x, y, z, FUN0, FUN1, .17, .1), .07); return Math.max(d, -CAP(x, y, z, [0, .02, -.75], [0, -.3, -1.09], .05, .068)); }
const bodyG = nets(sdfBody, [-1.75, -1.35, -1.75], [1.75, 2.9, 1.75], .03), bodyRest = bodyG.attributes.position.array.slice(), BN = bodyRest.length / 3;
bodyG.setAttribute('aRest', new THREE.BufferAttribute(bodyRest, 3)); bodyG.attributes.position.setUsage(THREE.DynamicDrawUsage);
const SK = { i: new Uint8Array(2 * BN), c: new Float32Array(6 * BN), w: new Float32Array(BN), f: new Float32Array(BN) }, under = new Float32Array(BN);   // each skin point rides on its two nearest arms
{ const p = V(), q = TAU / 8; for (let k = 0; k < BN; k++) { p.fromArray(bodyRest, 3 * k); const ang = (Math.atan2(p.z, p.x) + TAU) % TAU, i = Math.floor(ang / q) % 8, l = ang - (i + .5) * q, j = (i + (l > 0 ? 1 : 7)) % 8;
  [i, j].forEach((m, e) => { const A = ARMS[m], v = p.clone().sub(A.R); SK.i[2 * k + e] = m; SK.c.set([v.dot(A.D), v.dot(A.N), v.dot(A.B)], 6 * k + 3 * e); });
  SK.w[k] = .5 * ss(.1, q / 2, Math.abs(l)); under[k] = ss(.02, -.12, SK.c[6 * k + 1]) * ss(-.15, .1, SK.c[6 * k]); if (SK.c[6 * k + 1] > .02) under[k] = 0;
  SK.f[k] = p.z < -.42 && p.y < .3 && Math.abs(p.x) < .2 ? 1 - ss(-.02, .06, CAP(p.x, p.y, p.z, FUN0, FUN1, .17, .1)) : 0; if (SK.f[k] > .3) under[k] = .4; } }
bodyG.setAttribute('aUnder', new THREE.BufferAttribute(under, 1));

// tubes that ride along all eight arms: the arm skin itself, the artery, the vein
const armTubes = (s0, seg, r, off, dir) => { const K = Math.round((L - s0) / DS) + 1, n = 8 * K * (seg + 1), pos = new Float32Array(3 * n), rest = new Float32Array(3 * n), un = new Float32Array(n), U = new Float32Array(n), VV = new Float32Array(n), S = new Float32Array(3 * n), I = []; let o = 0;
  for (let m = 0; m < 8; m++) { const A = ARMS[m]; for (let k = 0; k < K; k++) for (let j = 0; j <= seg; j++, o++) { const s = s0 + k * DS, ps = j / seg * TAU, R = k === K - 1 ? .002 : r(s), [oa, ob] = off(s), oral = Math.cos(ps), a = oa - R * oral * (oral > 0 ? .85 : 1), b = ob + R * Math.sin(ps);
    S.set([s, a, b], 3 * o); rest.set([0, 1, 2].map(e => A.R.getComponent(e) + A.D.getComponent(e) * s + A.N.getComponent(e) * a + A.B.getComponent(e) * b), 3 * o); un[o] = ss(-.05, .5, oral); U[o] = dir > 0 ? 1.6 + s : L - s; VV[o] = j / seg;
    if (k < K - 1 && j < seg) { const e = o + seg + 1; I.push(o, e, o + 1, o + 1, e, e + 1); } } }
  const g = new THREE.BufferGeometry(); const A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s)); A('position', pos, 3); A('aRest', rest, 3); A('aUnder', un, 1); A('aU', U, 1); A('aV', VV, 1); A('aOx', new Float32Array(n).fill(dir > 0 ? 1 : 0), 1); g.setIndex(I); g.userData = { S, per: n / 8 }; return g; };
const armG = armTubes(.95, 24, s => rad(s) + .002, () => [0, 0], 1);
const artG = armTubes(-.45, 8, s => mix(.046, .013, clamp(s / L)), s => [0, .3 * rad(Math.max(s, 0))], 1), veinG = armTubes(-.45, 8, s => mix(.032, .01, clamp(s / L)), s => [0, -.38 * rad(Math.max(s, 0))], -1);

// ---------- pose the arms: each is grown from its root in small steps, so its length never changes ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), O = V(), _p = V(), _d = V(), _n = V(), _b = V(), _w = V(), _r = new THREE.Quaternion();
const sway = (t, n, ph) => Math.sin(TAU * n * t / DUR + ph);   // whole cycles over the video, so it loops
function growArms(t, steer) { ARMS.forEach((A, i) => { _p.copy(A.R).applyMatrix4(M); _d.copy(A.D).applyQuaternion(Q); _n.copy(A.N).applyQuaternion(Q); const cyc = { u: 0 };
  for (let k = 0; k <= KN; k++) { const s = k * DS; _b.crossVectors(_d, _n).normalize(); const tw = steer.twist ? steer.twist(i, s) : 0, c = Math.cos(tw), e = Math.sin(tw);
    _p.toArray(A.C, 3 * k); for (let q = 0; q < 3; q++) { const N = _n.getComponent(q), B = _b.getComponent(q); A.n[3 * k + q] = N * c + B * e; A.b[3 * k + q] = B * c - N * e; }
    steer(i, s, _p, _d, _n, _b, cyc); _d.normalize(); _n.addScaledVector(_d, -_n.dot(_d)).normalize(); _p.addScaledVector(_d, DS * armLen(i)); } }); }
function deform(m, s, a, b, out, o) { const A = ARMS[m], x = clamp(s / DS, 0, KN - .001), k = Math.floor(x), f = x - k, k3 = 3 * k; for (let q = 0; q < 3; q++) out[o + q] = mix(A.C[k3 + q], A.C[k3 + 3 + q], f) + mix(A.n[k3 + q], A.n[k3 + 3 + q], f) * a + mix(A.b[k3 + q], A.b[k3 + 3 + q], f) * b; }
const toWorld = (x, y, z, out, o) => { const e = M.elements; out[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
const t1 = [0, 0, 0], t2 = [0, 0, 0];
function placeSkin(squeeze, funBend) {   // squeeze: mantle swells (+) or tightens (-); funBend: the funnel swings to point past the arms
  const P = bodyG.attributes.position.array;
  for (let k = 0; k < BN; k++) { let x = bodyRest[3 * k], y = bodyRest[3 * k + 1], z = bodyRest[3 * k + 2]; const s1 = SK.c[6 * k], s2 = SK.c[6 * k + 3], w = SK.w[k];
    if (y > .5) { const g = 1 + squeeze * ss(.5, 1.2, y) * (1 - .25 * ss(2.3, 2.8, y)); x *= g; z *= g; y += (y - .5) * -squeeze * .22; }
    if (SK.f[k] > 0) { const a = -funBend * SK.f[k] * clamp((.3 - y) / .3), Y = y - .3, Z = z + .45, c = Math.cos(a), s = Math.sin(a); toWorld(x, .3 + Y * c - Z * s, -.45 + Y * s + Z * c, P, 3 * k); continue; }
    if (s1 <= 0) toWorld(x, y, z, t1, 0); else deform(SK.i[2 * k], s1, SK.c[6 * k + 1], SK.c[6 * k + 2], t1, 0);
    if (w > 0) { if (s2 <= 0) toWorld(x, y, z, t2, 0); else deform(SK.i[2 * k + 1], s2, SK.c[6 * k + 4], SK.c[6 * k + 5], t2, 0); for (let q = 0; q < 3; q++) t1[q] = mix(t1[q], t2[q], w); }
    P[3 * k] = t1[0]; P[3 * k + 1] = t1[1]; P[3 * k + 2] = t1[2]; }
  bodyG.attributes.position.needsUpdate = true; bodyG.computeVertexNormals();
  for (const g of [armG, artG, veinG]) { const p = g.attributes.position.array, { S, per } = g.userData; for (let o = 0; o < p.length / 3; o++) { const s = S[3 * o], m = Math.floor(o / per); if (s <= 0) toWorld(...[0, 1, 2].map(e => g.attributes.aRest.array[3 * o + e]), p, 3 * o); else deform(m, s, S[3 * o + 1], S[3 * o + 2], p, 3 * o); } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
  placeSuckers(); }

// ---------- skin ----------
const SU = { uX: { value: 0 }, uHP: { value: [V(), V(), V()] }, uHG: { value: [0, 0, 0] }, uWin: { value: 1 }, uPale: { value: 0 }, uMan: { value: 0 }, uWY: { value: 1.66 } };
// uMan opens a glassy window in the front of the mantle, on the side the camera sees; X_ is how glassy this spot is
const alphaGLSL = `vec2 wq_ = vec2(dot(vR.xz, vec2(.88,.47))/.73, (vR.y-uWY)/.9); float wd_ = length(wq_)/max(uMan,.001) + .16*(vnoise(vR*6.)-.5), mw_ = (1.-smoothstep(.84,1.,wd_))*smoothstep(-.05,.2,dot(vR.xz, vec2(-.47,.88))), X_ = max(uX, .92*mw_);
  float ndv_ = min(1., abs(dot(normalize(vViewPosition), normal))); vec3 ro_ = cameraPosition, rd_ = normalize(vW - ro_); float glow_ = 0., win_ = 0.;
  for (int i = 0; i < 3; i++) { float d_ = length(cross(uHP[i] - ro_, rd_)); float k_ = i == 0 ? 1. : 1.9; glow_ += uHG[i]*exp(-d_*d_*k_*17.); win_ += min(1.,uHG[i]*2.)*exp(-d_*d_*k_*k_*13.); } float inM_ = smoothstep(.55,.95,vR.y); glow_ *= inM_; win_ = min(1.,win_)*inM_*uWin;`;
const skinM = patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .5, clearcoat: .45, clearcoatRoughness: .35, envMapIntensity: .7, transparent: true }), { u: SU,
  vh: 'attribute vec3 aRest; attribute float aUnder; varying vec3 vR; varying float vUn;', v: 'vR = aRest; vUn = aUnder;',
  fh: 'varying vec3 vR; varying float vUn; uniform float uX, uHG[3], uWin, uPale, uMan, uWY; uniform vec3 uHP[3];',
  color: `vec3 q = vR; float un = smoothstep(.25,.75,vUn);
    vec3 A = vor(q*5.5 + 1.1*vec3(vnoise(q*4.), vnoise(q*4.+9.), vnoise(q*4.+17.))), B = vor(q*17. + .6*vnoise(q*11.)), C = vor(q*43.);
    float m1 = fbm(q*1.5+4.), m2 = fbm(q*3.7+11.);
    vec3 col = mix(vec3(.23,.045,.022), vec3(.62,.15,.05), smoothstep(.3,.62,m1)); col = mix(col, vec3(.78,.33,.12), smoothstep(.52,.72,m2)*.75);
    float net = (1.-smoothstep(.0,.3,A.y))*(.35+.65*smoothstep(.35,.6,vnoise(q*2.6+5.))); col *= 1. - .5*net; col = mix(col, vec3(.9,.68,.46), smoothstep(.72,.95,A.z)*(1.-smoothstep(.08,.36,A.x))*.75);   // dark net, pale warts
    float gr = 1.-smoothstep(0.,.62,B.x), fine = 1.-smoothstep(0.,.6,C.x); col *= .72 + .42*gr + .16*fine; col = mix(col, vec3(.09,.02,.02), step(.8,C.z)*fine*.55);   // colour cells
    col = mix(col, vec3(.74,.45,.36)*(.85+.3*m2), un*.85); col = mix(col, dot(col, vec3(.4,.5,.1))*vec3(2.2,1.2,.8)+vec3(.05,.025,.015), uPale*.42);
    diffuseColor.rgb = col; gH = (1.-un*.8)*(.022*gr*smoothstep(.0,.25,B.y) + .006*fine + .06*smoothstep(.72,.95,A.z)*(1.-smoothstep(0.,.42,A.x)) - .012*net);`,
  rough: 'roughnessFactor = mix(.62, .4, vnoise(vR*9.));',
  emis: `${alphaGLSL} totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.5,.35)*.35*pow(1.-ndv_,2.5) + vec3(1.,.11,.06)*glow_*3.2*(1.-.83*uX);`,
  last: `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.16,.42,.8)*(.35+1.1*pow(1.-ndv_,2.)) + gl_FragColor.rgb*.35, X_*.9); float g_ = .1 + .8*pow(1.-ndv_,1.8) + .1*gH*20.; gl_FragColor.a = mix(1., clamp(g_,0.,1.), X_)*(1.-.82*win_*(1.-uX));` });
// the dark inside of the mantle, seen through the window
const wallU = { uX: SU.uX }, wallM = new THREE.ShaderMaterial({ uniforms: wallU, side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: 'attribute vec3 aRest; varying vec3 vR, vN; void main(){ vR=aRest; vN=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `${NOISE} varying vec3 vR, vN; uniform float uX; void main(){ float n=fbm(vR*5.), k=abs(vN.z)/max(length(vN),1e-4); vec3 c=mix(vec3(.006,.014,.045), vec3(.03,.075,.17), n*k); gl_FragColor=vec4(clamp(c,0.,1.), 1.-uX); }` });
const preM = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const octo = new THREE.Group(); for (const g of [bodyG, armG]) { const a = new THREE.Mesh(g, preM), b = new THREE.Mesh(g, skinM); a.renderOrder = 5; b.renderOrder = 6; b.castShadow = true; b.receiveShadow = true; a.frustumCulled = b.frustumCulled = false; octo.add(a, b); }
const wall = new THREE.Mesh(bodyG, wallM); wall.renderOrder = 4; wall.frustumCulled = false; octo.add(wall);

// ---------- suckers: two staggered rows on the inner side of each arm [B] ----------
const SUCK = []; for (let m = 0; m < 8; m++) { let s = .3, k = 0; while (s < L - .25) { SUCK.push([m, s, k++ % 2 ? 1 : -1]); s += rad(s) * .46 + .006; } }
const suckG = new THREE.LatheGeometry([[0, -.28], [.2, -.26], [.3, -.1], [.36, .12], [.62, .26], [.86, .3], [1, .2], [.98, 0], [.7, -.3], [.62, -.6]].map(p => new THREE.Vector2(...p)), 20);
{ const p = suckG.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); const k = new THREE.Color(r < .33 ? '#5a2f2c' : r < .55 ? '#d9b3a4' : '#f3e2d2'); c.push(k.r, k.g, k.b); } suckG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
const suckM = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .45, clearcoat: .4, side: THREE.DoubleSide, transparent: true, envMapIntensity: .7 }), { u: SU, fh: 'uniform float uX;', last: 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.2,.45,.8)*.8, uX*.8); gl_FragColor.a = mix(1., .2, uX);' });
const suck = new THREE.InstancedMesh(suckG, suckM, SUCK.length); suck.frustumCulled = false; suck.renderOrder = 7; suck.castShadow = true; octo.add(suck);
const _m = new THREE.Matrix4(), sx = V(), sy = V(), sz = V(), sp = [0, 0, 0];
function placeSuckers() { SUCK.forEach(([m, s, side], i) => { const A = ARMS[m], k = 3 * Math.min(KN, Math.round(s / DS)), r = rad(s); deform(m, s, -r * .8, side * r * .46, sp, 0); sy.fromArray(A.n, k).multiplyScalar(-1).addScaledVector(sx.fromArray(A.b, k), side * .28).normalize(); sx.addScaledVector(sy, -sx.dot(sy)).normalize(); sz.crossVectors(sx, sy); const R = r * .43; _m.makeBasis(sx.multiplyScalar(R), sy.multiplyScalar(R), sz.multiplyScalar(R)).setPosition(...sp); suck.setMatrixAt(i, _m); }); suck.instanceMatrix.needsUpdate = true; }

// ---------- eyes: gold iris, horizontal slit pupil [C] ----------
const eyeM = patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3 }), { vh: 'varying vec3 vE;', v: 'vE = position;', fh: 'varying vec3 vE;',
  color: `vec3 e = normalize(vE); float r = length(e.xy), an = atan(e.y,e.x); float ir = 1.-smoothstep(.72,.8,r); vec3 ic = mix(vec3(.85,.52,.1), vec3(.95,.66,.2), smoothstep(.3,.7,r)); ic *= .6+.6*vnoise(vec3(an*9., r*3., 1.)); ic *= 1.-.5*smoothstep(.55,.78,r);
    float pu = 1.-smoothstep(.0,.03, max(abs(e.x)-.5, abs(e.y)-(.15+.04*cos(e.x*4.)))); diffuseColor.rgb = mix(mix(vec3(.1,.035,.025), ic, ir), vec3(.004), pu);` });
const frame = new THREE.Group(); frame.matrixAutoUpdate = false; octo.add(frame);   // everything rigid in the body
for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.165, 48, 32), eyeM); e.position.set(s * .515, .36, .245); e.lookAt(s * .515 + s * .78, .36 + .1, .245 + .72); frame.add(e); }

// ================= blood vessels and organs, in the body's own frame =================
const PALE = 'vec3(.60,.63,.66)', BLUE = 'vec3(.012,.17,.95)';
const flowU = () => ({ uPh: { value: 0 }, uWv: { value: -9 }, uWA: { value: 0 }, uW2: { value: -9 }, uOn: { value: 1 }, uMix: { value: 1 } });
const flowM = u => new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'attribute float aU, aV, aOx; uniform float uMix, uW2; varying float vU, vA, vO; varying vec3 vN, vP; void main(){ vU=aU; vA=aV; vO=aOx*uMix; vN=normalize(normalMatrix*normal); float dw=(aU-uW2)*1.5; vec4 p=modelViewMatrix*vec4(position+normal*.03*exp(-dw*dw),1.); vP=p.xyz; gl_Position=projectionMatrix*p; }',
  fragmentShader: `${NOISE} uniform float uPh, uWv, uWA, uW2, uOn; varying float vU, vA, vO; varying vec3 vN, vP; void main(){ vec3 n=normalize(vN), v=normalize(-vP); float nd=min(1.,abs(dot(n,v))); vec3 c=mix(${PALE},${BLUE},vO);
    float st = vnoise(vec3((vU-uPh)*5., vA*7., 3.)); st = smoothstep(.45,.85,st); float sl = smoothstep(.55,.95,vnoise(vec3((vU-uPh)*2.2, 4., 1.)));
    vec3 o = c*mix(.16+.12*nd,.42+.4*nd,vO) + c*st*.55*nd + c*sl*mix(.35,.6,vO) + mix(c,vec3(.7,.85,1.),.35)*pow(1.-nd,mix(1.8,3.,vO))*mix(.9,.35,vO) + vec3(.6)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.7,.6)))),30.)*.3;
    o += (c+vec3(.0,.12,.1)*vO)*(1.6*exp(-pow((vU-uWv)*1.6,2.))*uWA) + (c*1.3+vec3(.12,.4,.35))*exp(-(vU-uW2)*(vU-uW2)*1.6); gl_FragColor = vec4(clamp(o*uOn,0.,20.), 1.); }` , });
const uArt = flowU(), uVein = flowU(), uEff = flowU(), uAff = flowU(); const matArt = flowM(uArt), matVein = flowM(uVein), matEff = flowM(uEff), matAff = flowM(uAff); for (const u of [uArt, uVein, uEff, uAff]) Object.assign(u, G);
const inside = new THREE.Group(); frame.add(inside); const armBlood = new THREE.Group(); octo.add(armBlood);
for (const [g, m] of [[artG, matArt], [veinG, matVein]]) { const x = new THREE.Mesh(g, m); x.frustumCulled = false; armBlood.add(x); }
const tube = (pts, r0, r1, u0, ox0, ox1, m, seg = 90, rs = 16) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), len = c.getLength(), g = new THREE.TubeGeometry(c, seg, 1, rs), p = g.attributes.position, n = g.attributes.normal, U = [], VV = [], OX = [];
  for (let i = 0; i < p.count; i++) { const k = Math.floor(i / (rs + 1)) / seg, r = typeof r0 === 'function' ? r0(k) : mix(r0, r1, k); for (let q = 0; q < 3; q++) p.setComponent(i, q, p.getComponent(i, q) + n.getComponent(i, q) * (r - 1)); U.push(u0 + k * len); VV.push((i % (rs + 1)) / rs); OX.push(typeof ox0 === 'function' ? ox0(k) : mix(ox0, ox1, k)); }
  g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(VV, 1)); g.setAttribute('aOx', new THREE.Float32BufferAttribute(OX, 1)); const x = new THREE.Mesh(g, m); x.userData = { curve: c, len, ox: [OX[0], OX.at(-1)] }; return x; };
// positions from the photos in [A]: heart in the midline, gills either side, gill heart at the base, gill tip towards the head
const HC = V(0, 1.5, 0), GH = s => V(s * .45, 2.0, -.1), GB = s => V(s * .55, 1.86, -.02), GT = s => V(s * .6, .98, .12);
const lump = (seed, a) => (x, y, z) => a * (Math.sin(x * 19 + seed) * Math.sin(y * 17 + seed * 2) * Math.sin(z * 21 + seed * 3));
const heartSDF = (x, y, z) => { let d = ELL(x, y, z, 0, .02, 0, .2, .17, .155); d = smin(d, ELL(Math.abs(x), y, z, .16, .035, 0, .13, .1, .1), .08); d = smin(d, CAP(x, y, z, [.01, -.06, .02], [.036, -.27, .055], .11, .078), .06);
  d = smin(d, CAP(x, y, z, [.036, -.27, .055], [.055, -.42, .09], .078, .03), .03); d = smin(d, CAP(Math.abs(x), y, z, [.2, .035, .04], [.335, -.02, .125], .092, .022), .05); return d + lump(1, .004)(x, y, z); };   // each neck thins until it sinks into its vessel, so no pipe end shows
const gillHeartSDF = (x, y, z) => { let d = ELL(x, y, z, 0, 0, 0, .115, .135, .11); d = smin(d, CAP(x, y, z, [-.01, .06, -.01], [-.15, .135, -.09], .085, .022), .05); d = smin(d, CAP(x, y, z, [.03, -.06, .03], [.22, -.21, .125], .075, .02), .05); return d + lump(4, .004)(x, y, z); };
const mkHeart = (sdf, r, p, s) => { const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .34, clearcoat: .8, clearcoatRoughness: .25, envMapIntensity: .9 }), hot = { value: 0 }, lit = { value: 1 }; patch(m, { ...HEARTOPT, u: { uHot: hot, uLit: lit } }); const x = new THREE.Mesh(nets(sdf, [-r, -r, -r], [r, r, r], .0095), m); const g = new THREE.Group(); g.position.copy(p); x.scale.x = s; if (s < 0) m.side = THREE.DoubleSide; g.add(x); g.userData = { hot, lit }; inside.add(g); return g; };
const HEARTOPT = { vh: 'varying vec3 vO3;', v: 'vO3 = position;', fh: 'varying vec3 vO3; uniform float uHot, uLit;', last: 'gl_FragColor.rgb *= uLit;',
  color: `vec3 q=vO3; float f1 = vnoise(vec3(q.x*14.+3.*q.y*9., q.y*70.+q.x*45., q.z*20.)); float f2 = vnoise(vec3(q.x*60.-q.y*40., q.y*30., q.z*40.)); diffuseColor.rgb = mix(vec3(.62,.12,.13), vec3(.95,.38,.3), .55*f1+.35*f2); gH = .004*f1 + .002*f2;`,
  emis: 'totalEmissiveRadiance += vec3(.95,.09,.06)*uHot*(.35+.65*pow(abs(dot(normal,normalize(vViewPosition))),1.5));' };
const bigHeart = mkHeart(heartSDF, .47, HC, 1), gillHearts = [mkHeart(gillHeartSDF, .3, GH(-1), -1), mkHeart(gillHeartSDF, .3, GH(1), 1)];
// gills: rows of folded beads round an axis; tired blood enters along the outer edge, fresh blood leaves along the inner edge
const gillU = { uFresh: { value: 1 }, uGW: { value: 0 }, uGA: { value: 0 }, uLit: { value: 1 } };
const gillM = patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .42, clearcoat: .6, clearcoatRoughness: .3, envMapIntensity: .8, side: THREE.DoubleSide }), { u: gillU, vh: 'attribute vec3 aG; varying vec3 vG, vO3;', v: 'vG = aG; vO3 = position;', fh: 'varying vec3 vG, vO3; uniform float uFresh, uGW, uGA, uLit;', last: 'gl_FragColor.rgb *= uLit;',
  color: `float ph = vG.x; float ed = mix(.36,.16,uFresh), ox = smoothstep(ed,ed+mix(.42,.3,uFresh),ph + .1*(vnoise(vO3*20.)-.5)); vec3 bl = mix(vec3(.62,.63,.64), vec3(.015,.17,.9), ox); float ves = smoothstep(.35,.9,vG.z); vec3 ti = mix(vec3(.3,.15,.19), vec3(.66,.45,.44), vG.z); float n = vnoise(vO3*90.);
    diffuseColor.rgb = mix(ti*(.8+.35*n), bl, mix(.3+.4*ves, .72+.22*ves, ox)*smoothstep(.1,.6,n+.3)); gH = .004*n + .002*vnoise(vO3*200.);`,
  emis: `totalEmissiveRadiance += bl*(.14 + .1*ves) + bl*uGA*.7*exp(-pow((ph-uGW)*5.,2.));` });
function gill(s) { const ax = GT(s).sub(GB(s)), len = ax.length(), Y = ax.clone().normalize(), Xo = V(s, 0, 0).addScaledVector(Y, -Y.x * s).normalize(), Zo = V().crossVectors(Xo, Y).multiplyScalar(s), NU = 260, NV = 230, rows = 10, P = [], GA = [], I = [];
  if (Zo.z < 0) Zo.negate();
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const v = j / NV, f = i / NU * TAU, env = .215 * Math.pow(Math.sin(PI * clamp(v * .93 + .045)), .62) * (1.08 - .3 * v), front = Math.abs(((i / NU + .5) % 1) - .5) * 2;   // front: 0 outer edge .. 1 inner edge
    const row = v * rows + .28 * Math.sin(f) , rr = Math.abs(Math.sin(row * PI)), bead = Math.abs(Math.sin(f * 9 + Math.floor(row) * 1.57)), r = env * (.7 + .24 * Math.pow(rr, .6) + .1 * Math.pow(bead, .7) * rr);
    const p = GB(s).addScaledVector(Y, v * len).addScaledVector(Xo, r * Math.cos(f)).addScaledVector(Zo, r * .85 * Math.sin(f)); P.push(p.x, p.y, p.z); GA.push(front, v, rr * (.6 + .4 * bead)); if (j < NV && i < NU) { const o = j * (NU + 1) + i, e = o + NU + 1; I.push(o, e, o + 1, o + 1, e, e + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(GA, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, gillM); inside.add(m); return m; }
gill(-1); gill(1);
const VES = { cava: tube([[0, -.1, -.02], [-.05, .02, -.14], [-.1, .22, -.24], [-.13, .6, -.32], [-.1, 1.2, -.34], [-.03, 1.75, -.3], [0, 1.92, -.265]], .05, .06, L + .45, 0, 0, matVein), aorta: tube([[.03, 1.3, .05], [.07, .95, .12], [.06, .6, .14], [.01, .28, .1], [0, .05, .02]], .06, .046, .1, 1, 1, matArt) }; inside.add(VES.cava, VES.aorta);
// round collectors where the eight arm veins and arm arteries meet, and where the main vein forks: no open pipe ends
for (const [p, r, u, ox, m] of [[[0, -.1, -.01], .1, L + .45, 0, matVein], [[0, .05, .01], .075, 1.3, 1, matArt], [[0, 1.92, -.265], .072, L + 2.5, 0, matVein]]) { const g = new THREE.SphereGeometry(r, 28, 20).translate(...p), n = g.attributes.position.count; for (const [k, v] of [['aU', u], ['aV', .5], ['aOx', ox]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Array(n).fill(v), 1)); inside.add(new THREE.Mesh(g, m)); }
for (const s of [-1, 1]) { const o = GB(s).x; VES['branch' + s] = tube([[0, 1.9, -.27], [s * .16, 2.05, -.26], [s * .33, 2.13, -.18], [s * .44, 2.06, -.11]], .045, .05, L + .45 + VES.cava.userData.len, 0, 0, matVein);   // to the gill heart: tired, pale
  VES['aff' + s] = tube([[s * .54, 1.86, -.04], [s * .74, 1.72, .06], [s * .785, 1.45, .1], [s * .74, 1.15, .12], [s * .64, .99, .12]], k => mix(.042, .012, k), 0, 0, 0, 0, matAff);   // gill heart to the outer edge of the gill: tired, pale
  VES['eff' + s] = tube([[s * .56, 1.0, .14], [s * .42, 1.12, .18], [s * .365, 1.35, .17], [s * .33, 1.5, .12], [s * .22, 1.54, .05]], k => mix(.014, .046, Math.min(1, k * 1.6)), 0, 0, k => mix(.75, 1, k), 0, matEff); inside.add(VES['branch' + s], VES['aff' + s], VES['eff' + s]); }
// brain: one smooth mass between the eyes that widens into a lobe behind each eye [A]
const brainM = patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .5, clearcoat: .4, envMapIntensity: .8 }), { u: { uBr: { value: 0 } }, vh: 'varying vec3 vO3;', v: 'vO3 = position;', fh: 'varying vec3 vO3; uniform float uBr;', color: 'float n = vnoise(vO3*9.), r = ridge(vO3*11.); diffuseColor.rgb = mix(vec3(.5,.3,.62), vec3(.8,.6,.88), n)*(1.-.22*r*r*r); gH = -.005*r*r*r;', emis: 'totalEmissiveRadiance += vec3(.3,.34,.95)*uBr*.8 + diffuseColor.rgb*.12;' });
const uBr = { value: 0 }; { const old = brainM.onBeforeCompile; brainM.onBeforeCompile = s => { old(s); s.uniforms.uBr = uBr; }; }
const brain = new THREE.Mesh(nets((x, y, z) => { const a = Math.abs(x); const d = smin(ELL(x, y, z, 0, .03, .01, .2, .13, .12), ELL(x, y, z, 0, -.07, 0, .13, .09, .1), .1); return smin(d, ELL(a, y, z, .27, .05, .03, .11, .105, .09), .14); }, [-.42, -.22, -.18], [.42, .22, .2], .011), brainM); brain.position.set(0, .27, .02); inside.add(brain);

// ================= worlds =================
const bgU = { ...G, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uRay: { value: 1 }, uOff: { value: 0 } };
const bgMesh = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: bgU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
  fragmentShader: `${NOISE} varying vec2 vP; uniform vec3 uTop,uMid,uLow; uniform float uRay,uOff; void main(){ float y=vP.y; vec3 c = y>0. ? mix(uMid,uTop,smoothstep(0.,1.1,y)) : mix(uMid,uLow,smoothstep(0.,-1.,y)); vec2 o=vec2(.5,2.4); vec2 d=vP-o; float a=atan(d.x,-d.y); vec3 cy=vec3(uCyc*.5,0.);
    float r = pow(vnoise(vec3(a*17.,1.,0.)+cy),3.) + .5*pow(vnoise(vec3(a*41.,5.,0.)-cy),3.); c += uTop*r*uRay*smoothstep(-1.1,1.,y)*.9; c *= .9+.25*fbm(vec3(vP.x*2.,vP.y*3.+uOff,uCyc.x*.3)); c += (hash1(vec3(gl_FragCoord.xy,1.))-.5)*.004; gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; m.renderOrder = -100; return m; };
const setBg = (a, b, c, ray, off = 0) => { bgU.uTop.value.set(a); bgU.uMid.value.set(b); bgU.uLow.value.set(c); bgU.uRay.value = ray; bgU.uOff.value = off; };
const snow = (n, box, size, seed, op) => { const r = rng(seed), p = new Float32Array(3 * n), b = Array.from({ length: n }, () => [r(), r(), r(), 1 + Math.floor(r() * 3), r() * TAU]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowSprite, size, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, color: '#bfe8ff' })); m.frustumCulled = false; m.renderOrder = 9;
  m.userData.set = (t, dx = 0, dy = 0) => { b.forEach(([x, y, z, k, f], i) => { p[3 * i] = (((x + dx / box[0]) % 1 + 1) % 1 - .5) * box[0] + .3 * sway(t, k, f); p[3 * i + 1] = (((y + dy / box[1]) % 1 + 1) % 1 - .5) * box[1] + .3 * sway(t, k, f + 1.6); p[3 * i + 2] = (z - .5) * box[2]; }); g.attributes.position.needsUpdate = true; }; return m; };

// ---------- the reef ----------
const reef = new THREE.Scene(); reef.environment = envMap; reef.fog = new THREE.FogExp2('#0d5f86', .034); reef.add(bgMesh());
const sun = new THREE.DirectionalLight('#fff3dc', 3.6); sun.position.set(-3.5, 9, 6.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5; reef.add(sun, sun.target, new THREE.HemisphereLight('#8fdcff', '#3a2b3a', 1.15));
const rim = new THREE.DirectionalLight('#6fd0ff', 1.6); rim.position.set(5, 4, -7); reef.add(rim);
const front = new THREE.Group(); reef.add(front);   // rocks and corals near the camera, only for the shot where the octopus creeps past behind them
const rockM = patch(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .85, envMapIntensity: .5 }), {
  color: `vec3 q=vW; float a=fbm(q*.9+2.), b=fbm(q*2.3+8.); vec3 K=vor(q*3.1+b), F=vor(q*13.); vec3 col=mix(vec3(.05,.045,.04),vec3(.3,.24,.17),smoothstep(.25,.75,a)); col=mix(col,vec3(.5,.17,.29),smoothstep(.5,.6,b)*.85); col=mix(col,vec3(.62,.36,.44),smoothstep(.5,.6,b)*smoothstep(.55,.8,K.z)*.7); col=mix(col,vec3(.16,.24,.07),smoothstep(.52,.66,fbm(q*1.4+20.))*.8);
    col=mix(col,vec3(.75,.42,.1),smoothstep(.8,.86,K.z)*smoothstep(.45,.2,K.x)*.8); col*=.55+.6*smoothstep(0.,.22,K.y)*.6+.5*(1.-F.x)*.7; col*=.6+.7*vnoise(q*31.); col*=.62*mix(.35,1.15,smoothstep(.25,.65,fbm(q*.55+40.))); diffuseColor.rgb=col; gH=.07*b+.05*smoothstep(0.,.3,K.y)+.028*(1.-F.x)+.008*vnoise(q*31.);` });
{ const g = new THREE.PlaneGeometry(26, 20, 420, 320).rotateX(-PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 1, z = p.getZ(i) - 2; p.setXYZ(i, x, rockF(x, z), z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, rockM); m.receiveShadow = true; m.castShadow = true; reef.add(m);
  for (const [x, y, z, s, to = reef] of [[-6.4, .8, -8.8, 2.8], [5.6, .9, -7, 2.9], [-1, -.2, -9.5, 2.4], [8.5, 1.5, -11, 4.2], [-10, 1.4, -11, 4.4], [-5.1, -.15, 6, 1.15, front], [-2.1, -.3, 6.3, 1.1, front]]) { const b = new THREE.IcosahedronGeometry(s, 24), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const v = V().fromBufferAttribute(q, i), k = 1 + .5 * (n2(v.x * .8 + v.z * .6 + x, v.y * .8 + z) - .5) + .16 * (n2(v.x * 2.5 + v.y, v.z * 2.5 - v.y) - .5); q.setXYZ(i, v.x * k, v.y * k * 1.15, v.z * k); } b.computeVertexNormals(); const e = new THREE.Mesh(b, rockM); e.position.set(x, y, z); to.add(e); } }
const coralM = (c, tip) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: .75, envMapIntensity: .5 }), { vh: 'attribute float aTip; varying float vT;', v: 'vT = aTip;', fh: 'varying float vT;', color: `diffuseColor.rgb = mix(diffuseColor.rgb*.6, vec3(${tip}), pow(vT,1.6)); vec3 F=vor(vW*24.); diffuseColor.rgb *= .7+.5*(1.-F.x); gH=.02*(1.-F.x);` });
function coral(seed, depth, flat, spread, len, r0, m) { const r = rng(seed), G = []; const grow = (p, d, l, w, k) => { const q = p.clone().addScaledVector(d, l), c = new THREE.CylinderGeometry(w * .78, w, l, 7, 2); c.translate(0, l / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); c.translate(p.x, p.y, p.z); const T = c.attributes.position, tip = []; for (let i = 0; i < T.count; i++) tip.push(clamp((k + V().fromBufferAttribute(T, i).sub(p).dot(d) / l) / (depth + 1))); c.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); G.push(c); if (k >= depth) { const e = new THREE.SphereGeometry(w * .8, 7, 5); e.translate(q.x, q.y, q.z); e.setAttribute('aTip', new THREE.Float32BufferAttribute(new Array(e.attributes.position.count).fill(1), 1)); G.push(e); return; }
    const n = 2 + (r() > .55 ? 1 : 0); for (let i = 0; i < n; i++) grow(q, d.clone().add(V((r() - .5) * 2 * spread, .3, (r() - .5) * 2 * spread * flat)).normalize(), l * (.72 + r() * .25), w * .76, k + 1); }; for (let i = 0; i < 3; i++) grow(V((r() - .5) * .3, -.1, (r() - .5) * .3 * flat), V((r() - .5) * spread, 1, (r() - .5) * spread * flat).normalize(), len, r0, 0); return new THREE.Mesh(mergeGeometries(G), m); }
const cA = coralM('#c2457a', '1.,.72,.8'), cB = coralM('#d98a2b', '1.,.86,.5'), cC = coralM('#6a4bb0', '.8,.66,1.');
const put = (m, x, z, s, ry = 0, dy = 0) => { m.position.set(x, rockF(x, z) + dy, z); m.scale.setScalar(s); m.rotation.y = ry; m.castShadow = true; reef.add(m); return m; };
const fans = [put(coral(5, 5, .06, .75, .5, .06, cA), -3.3, -4.7, 1.6, .25), put(coral(9, 4, 1, .8, .42, .1, cB), 2.75, -2.3, 1.1), put(coral(14, 5, .06, .7, .5, .055, cC), 2.1, -4.6, 1.6, -.3), put(coral(21, 4, 1, .8, .4, .1, cC), -5.3, -4.6, 1.5), put(coral(33, 4, 1, .9, .3, .09, cB), -1.6, -4.8, 1.2), put(coral(41, 4, 1, .9, .22, .06, cA), 3.3, 2.0, .8), put(coral(44, 4, 1, .9, .22, .07, cB), -7, -4.5, 1.7), put(coral(52, 5, .06, .7, .5, .055, cA), -8.7, -4.8, 1.6, -.2)];
for (const [i, x, y, z, s, ry] of [[0, -4.75, .4, 5.9, .8, .2], [1, -5.6, .3, 6.4, .8, 0], [2, -2.3, .1, 6.1, .8, -.2], [4, -1.75, .1, 6.6, .8, 0]]) { const m = new THREE.Mesh(fans[i].geometry, fans[i].material); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; front.add(m); }
const motes = snow(260, [13, 11, 12], .07, 3, .55); reef.add(motes);
// ---------- dark water for the x-ray and open water for the jet ----------
const deep = new THREE.Scene(); deep.environment = envMap; deep.add(bgMesh()); const dk = new THREE.DirectionalLight('#ffffff', 2.6); dk.position.set(-3, 5, 7); const dr = new THREE.DirectionalLight('#69c4ff', 2.2); dr.position.set(4, 1, -4); deep.add(dk, dr, new THREE.HemisphereLight('#bcdcff', '#30344a', .9)); const dust = snow(240, [12, 14, 10], .07, 8, .5); deep.add(dust);
// the jet passes a reef slope: +Y of this group is the way it travels, the slope lies below it and falls away into open water
const passing = new THREE.Group(), jetFog = new THREE.FogExp2('#0b4f86', .03); passing.rotation.z = TILT; deep.add(passing);
{ const top = (x, y) => -5.5 - .45 * Math.min(x, 0) - .5 * Math.max(0, x + .2) ** 2 + 2.6 * (n2(x * .5 + 3, y * .5 + 40) - .5) + 1.1 * (n2(x * 1.3 + 7, y * 1.3 + 60) - .5) + .2 * n2(x * 4, y * 4 + 90);
  const g = new THREE.PlaneGeometry(14, 38, 130, 360), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 3, y = p.getY(i) + 10; p.setXYZ(i, x, y, top(x, y)); } g.computeVertexNormals(); passing.add(new THREE.Mesh(g, rockM));
  for (let i = 0; i < 16; i++) { const f = fans[i % fans.length], x = -.4 - (i * 7 % 5) * .55, y = -6 + i * 1.9, m = new THREE.Mesh(f.geometry, f.material); m.position.set(x, y, top(x, y) - .1); m.rotation.z = -TILT; m.scale.setScalar(1.5); passing.add(m); } }
// drops of light in the water: they stream past, drawn out into streaks by the speed
const NS = 220, streaks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), NS), sr = rng(31), sk = Array.from({ length: NS }, () => [sr(), sr(), sr(), sr()]); streaks.frustumCulled = false; streaks.renderOrder = 9; deep.add(streaks);
function stream(t, camZ) { const dd = dist(t) * 1.3, v = Math.abs(speed(t)), ql = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), TILT); sk.forEach(([a, b, c, d], i) => { const z = -4 + 9 * c, y = (((b - dd / 18) % 1 + 1) % 1 - .5) * 18, x = (a - .5) * 12, near = ss(1.8, 3.2, camZ - z) * (z > -1.2 && Math.abs(x) < 1.5 ? 0 : 1), w = (.006 + .009 * d) * near;   // none in front of the octopus
    _m.compose(V(x, y, z).applyQuaternion(ql), ql, V(Math.max(w, 1e-4), Math.max(w * 1.3 + .045 * v * near * (.5 + d), 1e-4), Math.max(w, 1e-4))); streaks.setMatrixAt(i, _m); }); streaks.instanceMatrix.needsUpdate = true; }
const o2G = (() => { const a = new THREE.SphereGeometry(1, 14, 10).translate(-.72, 0, 0), b = new THREE.SphereGeometry(1, 14, 10).translate(.72, 0, 0); return mergeGeometries([a, b]); })();
const o2M = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e8fbff', emissiveIntensity: .75, roughness: .3 });
const NO = 46, o2in = new THREE.InstancedMesh(o2G, o2M, NO); o2in.frustumCulled = false; deep.add(o2in);   // oxygen from the water going into the left-hand gill
const o2r = rng(77), o2seed = Array.from({ length: NO }, () => [o2r(), o2r(), o2r(), o2r()]);
// the water jet out of the funnel
const plumeU = { ...G, uP: { value: 0 }, uA: { value: 0 } }, plume = new THREE.Mesh(new THREE.CylinderGeometry(.62, .075, 3.4, 40, 40, true).translate(0, 1.7, 0), new THREE.ShaderMaterial({ uniforms: plumeU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `${NOISE} varying vec3 vP,vN,vV; uniform float uP; void main(){ vP=position; vec3 p=position; float h=p.y/3.4; p.xz*=1.+.5*h*(vnoise(vec3(p.x*2.,p.y*2.-uP*3.,p.z*2.))-.5); vN=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(p,1.); vV=-q.xyz; gl_Position=projectionMatrix*q; }`,
  fragmentShader: `${NOISE} varying vec3 vP,vN,vV; uniform float uP,uA; void main(){ float h=vP.y/3.4, a=atan(vP.z,vP.x); float n=vnoise(vec3(cos(a)*3.,h*7.-uP*4.,sin(a)*3.)), m=vnoise(vec3(cos(a)*9.,h*12.-uP*5.,sin(a)*9.)); float nd=abs(dot(normalize(vN),normalize(vV))); float k=(.35+.9*n*n+.7*m*m*m)*(1.-smoothstep(.25,1.,h))*pow(nd,1.7)*1.3*uA; gl_FragColor=vec4(vec3(.6,.88,1.)*min(k*1.5,1.2)*.85,1.); }` })); plume.renderOrder = 8; plume.frustumCulled = false; frame.add(plume);
const NB = 90, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#d8f4ff', roughness: .05, transparent: true, opacity: .55, envMapIntensity: 2, depthWrite: false }), NB); bub.frustumCulled = false; bub.renderOrder = 8; frame.add(bub); const bs = Array.from({ length: NB }, () => [o2r(), o2r(), o2r(), o2r()]);

// ---------- comparison: your blood and octopus blood in two wide vessels ----------
const pipes = new THREE.Scene(); pipes.environment = envMap; pipes.background = new THREE.Color('#07060c'); const pk = new THREE.DirectionalLight('#fff6ea', 3); pk.position.set(-2, 4, 6); pipes.add(pk, new THREE.HemisphereLight('#ffffff', '#443040', 1));
const TR = .92, TY = 1.02, pipeU = { uBlue: { value: 0 }, uPh: { value: 0 }, uRPh: { value: 0 }, uS3: { value: V(-9, -9, -9) } };
const PUF = 'uniform vec3 uS3; float puf(float x){ float w=0.; for(int i=0;i<3;i++){ float c=i==0?uS3.x:i==1?uS3.y:uS3.z, a=(x-c)*1.25, b=(x-c+1.5)*1.1; w+=.19*exp(-a*a)-.11*exp(-b*b); } return w; }';   // the same shape as puf() above: a bulge with a squeeze behind it
for (const [y, isB] of [[TY, 0], [-TY, 1]]) { const wall = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, 14, 96, 160, true).rotateZ(PI / 2), patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .5, clearcoat: .6, side: THREE.BackSide, envMapIntensity: .5 }), { u: pipeU, vh: `${PUF} varying vec3 vO3; varying float vPu;`, v: isB ? 'vO3 = position; vPu = puf(position.x); transformed.yz *= 1. + vPu*vec2(1.,.6);' : 'vO3 = position; vPu = 0.;', fh: 'varying vec3 vO3; varying float vPu; uniform float uBlue,uPh,uRPh;',
    color: isB ? `vec3 q=vO3; float n=fbm(vec3(q.x*1.1-uPh*1.1,q.y*2.2,q.z*2.2)), m=fbm(vec3(q.x*2.6-uPh*2.6,q.y*5.,q.z*5.+3.)); vec3 pa=mix(vec3(.07,.085,.1),vec3(.3,.34,.37),n), bl=mix(vec3(.004,.045,.32),vec3(.02,.26,.95),smoothstep(.25,.75,n*.7+m*.3)); diffuseColor.rgb=mix(pa,bl,smoothstep(0.,1.,uBlue*1.6-.6*m))*(1.+5.*max(vPu,0.)+3.*min(vPu,0.)); gH=.03*m;` : `vec3 q=vO3; float n=fbm(vec3(q.x*1.3-uRPh*1.3,q.y*2.4,q.z*2.4)); diffuseColor.rgb=mix(vec3(.16,.008,.01),vec3(.6,.05,.035),n); gH=.03*n;`, emis: 'totalEmissiveRadiance += diffuseColor.rgb*.45;' })); wall.position.y = y; pipes.add(wall);
  // the vessel wall in front: a thin glassy skin with a wet highlight, and flesh round it
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, 14, 96, 60, true).rotateZ(PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: pipeU, vertexShader: `${PUF} varying vec3 vN,vV; void main(){ vec3 p=position, n=normal; ${isB ? 'n.x-=(puf(p.x+.05)-puf(p.x-.05))*9.; p.yz*=1.+puf(p.x)*vec2(1.,.6);' : ''} vN=normalize(normalMatrix*n); vec4 q=modelViewMatrix*vec4(p,1.); vV=normalize(-q.xyz); gl_Position=projectionMatrix*q; }`, fragmentShader: `varying vec3 vN,vV; void main(){ float nd=clamp(dot(normalize(vN),normalize(vV)),0.,1.); float s=pow(max(0.,dot(normalize(vN),normalize(vec3(-.1,.72,.68)))),60.); vec3 c=${isB ? 'vec3(.5,.72,1.)' : 'vec3(1.,.55,.5)'}; gl_FragColor=vec4(c*(.5*pow(1.-nd,2.))+vec3(1.)*s*.5, .75*pow(1.-nd,2.2)+s*.3); }` })); glass.position.y = y; glass.renderOrder = 5; pipes.add(glass); }
{ const g = new THREE.PlaneGeometry(16, 12, 1, 1); const m = new THREE.Mesh(g, patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .5, clearcoat: .5, envMapIntensity: .5 }), { color: `vec3 q=vW; vec3 K=vor(vec3(q.x*1.6,q.y*4.,1.)), F=vor(q*9.); float k=smoothstep(.08,-.08,q.y); vec3 a=mix(vec3(.26,.06,.06),vec3(.5,.17,.14),K.z), b=mix(vec3(.05,.09,.16),vec3(.13,.2,.3),K.z); diffuseColor.rgb=mix(a,b,k)*(.5+.7*smoothstep(0.,.3,K.y))*(.75+.4*(1.-F.x)); gH=.08*smoothstep(0.,.35,K.y)+.02*(1.-F.x);` })); m.position.z = -1.05; pipes.add(m); }
const NC = 150, NH = 78, LEN = 9, pr = rng(5), spot = n => Array.from({ length: n }, (_, i) => { const r = Math.sqrt(pr()) * .8, a = pr() * TAU; return { x: (i + pr() * .7) / n * LEN, y: r * Math.cos(a), z: r * Math.sin(a) * .75, v: 1.08 - .22 * r, q: new THREE.Quaternion(pr() - .5, pr() - .5, pr() - .5, pr() - .5).normalize(), ax: V(pr() - .5, pr() - .5, pr() - .5).normalize(), w: .5 + pr(), k: pr() }; }), cells = spot(NC), haemo = spot(NH);
Object.assign(cells[0], { y: .12, z: .78, v: 1 }); Object.assign(haemo[0], { y: .1, z: .76, v: 1 });
const rbcG = new THREE.LatheGeometry(Array.from({ length: 21 }, (_, i) => { const f = (i / 20 - .5) * PI, r = Math.cos(f); return new THREE.Vector2(Math.max(0, r), Math.sign(f) * Math.sqrt(Math.max(0, 1 - r * r)) * (.21 + 1.0 * r * r - .85 * r ** 4) * .62); }), 32); rbcG.computeVertexNormals();
const rbc = new THREE.InstancedMesh(rbcG, patch(new THREE.MeshPhysicalMaterial({ color: '#a30d0a', roughness: .5, clearcoat: .22, side: THREE.DoubleSide, envMapIntensity: .8 }), { vh: 'varying vec3 vO3;', v: 'vO3=position;', fh: 'varying vec3 vO3;', color: 'float n=vnoise(vO3*7.); diffuseColor.rgb*=.75+.4*n; gH=.004*n;', emis: 'totalEmissiveRadiance += vec3(.5,.02,.01)*(.25+.6*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.));' }), NC);
const ringG = new THREE.LatheGeometry([[.5, -.55], [.82, -.6], [1, -.45], [.94, -.2], [1, 0], [.94, .2], [1, .45], [.82, .6], [.5, .55], [.44, 0], [.5, -.55]].map(p => new THREE.Vector2(...p)), 30);   // the carrier is a cylinder (measured in a squid) [D]; drawing it hollow is our choice, not sourced
const ringCol = { value: 0 }, ring = new THREE.InstancedMesh(ringG, patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .25, clearcoat: 1, envMapIntensity: 1 }), { u: { uBlue: pipeU.uBlue }, fh: 'uniform float uBlue;', vh: '', color: 'float n=vnoise(vW*30.); diffuseColor.rgb=mix(vec3(.4,.44,.48),vec3(.05,.33,1.),uBlue)*(.8+.3*n); gH=.002*n;', emis: 'totalEmissiveRadiance += diffuseColor.rgb*.22;' }), NH);
const beadG = new THREE.SphereGeometry(1, 20, 14), iron = new THREE.InstancedMesh(beadG, new THREE.MeshStandardMaterial({ color: '#cfd3dc', metalness: 1, roughness: .22, emissive: '#8890a0', emissiveIntensity: .25 }), NC * OX2.red), copper = new THREE.InstancedMesh(beadG, new THREE.MeshStandardMaterial({ color: '#f08a4b', metalness: 1, roughness: .2, emissive: '#b04a14', emissiveIntensity: .45 }), NH * 2), oxR = new THREE.InstancedMesh(o2G, o2M, NC * OX2.red), oxB = new THREE.InstancedMesh(o2G, o2M, NH * OX2.blue);
for (const m of [rbc, ring, iron, copper, oxR, oxB]) { m.frustumCulled = false; pipes.add(m); }
const pipeR = integral(t => .55), pipeB = integral(t => .5 + 8 * PUSH.reduce((s, a) => s + (t > a ? ss(a, a + .08, t) * Math.exp(-(t - a) / .13) : 0), 0)), qt = new THREE.Quaternion(), P3 = V(), S3 = V(), off = V(), ANCH = { iron: V(), copper: V() };
function flowPipes(t) { const setI = (m, i, p, q, s) => { _m.compose(p, q, S3.setScalar(Math.max(1e-4, s))); m.setMatrixAt(i, _m); }, wrap = (x, d) => ((x + d) % LEN + LEN) % LEN - LEN / 2, ironK = 1 + .7 * ss(T.iron - .02, T.iron + .15, t) * (1 - ss(T.octo - .2, T.octo + .2, t)), copK = 1 + .6 * ss(T.copper, T.copper + .15, t) * (1 - ss(T.trouble, T.trouble + .5, t)), gl = 1 + .5 * ss(T.less, T.less + .2, t) * (1 - ss(T.than + .5, T.than + .9, t)), dock = ss(T.turns, T.blue2 + .1, t);
  const R = pipeR(t), B = pipeB(t), r0 = pipeR(T.iron), b0 = pipeB(T.copper);   // hero carriers: in the middle of the picture when they are named
  cells.forEach((c, i) => { P3.set(wrap(i ? c.x : LEN / 2 - r0 - .12, R * c.v), TY + c.y, c.z); if (i) qt.setFromAxisAngle(c.ax, c.w * R * 1.4 + c.k * 6).multiply(c.q); else qt.setFromEuler(new THREE.Euler(1.15, .25 + .15 * (R - r0), .1)); setI(rbc, i, P3, qt, .27); const base = P3.clone();
    for (let j = 0; j < OX2.red; j++) { const a = j / OX2.red * TAU + c.k * 6, up = j % 2 && i ? -1 : 1; off.set(.55 * Math.cos(a), .2 * up, .55 * Math.sin(a)).multiplyScalar(.27).applyQuaternion(qt); P3.copy(base).add(off); setI(iron, 3 * i + j, P3, qt, .024 * ironK); if (!i && !j) ANCH.iron.copy(P3); off.set(.55 * Math.cos(a), .42 * up, .55 * Math.sin(a)).multiplyScalar(.27).applyQuaternion(qt); P3.copy(base).add(off); setI(oxR, 3 * i + j, P3, qt, .021 * gl); } });
  haemo.forEach((c, i) => { P3.set(wrap(i ? c.x : LEN / 2 - b0 - .12, B * c.v), -TY + c.y, c.z); P3.y = -TY + c.y * (1 + puf(P3.x, t)); if (i) qt.setFromAxisAngle(c.ax, c.w * B * .8 + c.k * 6).multiply(c.q); else qt.setFromEuler(new THREE.Euler(.75, .1 * (B - b0), .15)); const s = i ? .15 : .19; setI(ring, i, P3, qt, s); const base = P3.clone();
    for (let j = 0; j < 2; j++) { off.set((j ? .3 : -.3), 0, 1.04).multiplyScalar(s).applyQuaternion(qt); P3.copy(base).add(off); setI(copper, 2 * i + j, P3, qt, .03 * copK * (i ? 1 : 1.15)); if (!i && !j) ANCH.copper.copy(P3); }
    const k = ss(0, .5, dock * 1.5 - c.k); off.set(0, 0, (1.2 + 2.2 * (1 - k))).multiplyScalar(s).applyQuaternion(qt); P3.copy(base).add(off); setI(oxB, i, P3, qt, .023 * gl * k); });
  for (const m of [rbc, ring, iron, copper, oxR, oxB]) m.instanceMatrix.needsUpdate = true;
  pipeU.uBlue.value = blueK(t); pipeU.uPh.value = B; pipeU.uRPh.value = R; pipeU.uS3.value.set(...puffs(t)); }

// ---------- the fine vessels of the gill: one stream splits into many and joins again ----------
const fine = new THREE.Scene(); fine.environment = envMap; fine.background = new THREE.Color('#120d1c'); const fk = new THREE.DirectionalLight('#fff', 2.6); fk.position.set(-3, 4, 6); fine.add(fk, new THREE.HemisphereLight('#dfe8ff', '#40304a', .8));
{ const g = new THREE.PlaneGeometry(9, 12, 220, 280), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -.55 + .28 * Math.sin(x * 3.6 + 1.2 * Math.sin(y * .7)) + .25 * n2(x * 1.4, y * 1.4)); } g.computeVertexNormals();
  fine.add(new THREE.Mesh(g, patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .45, clearcoat: .7, clearcoatRoughness: .3, envMapIntensity: .6 }), { color: 'vec3 q=vW; vec3 K=vor(q*5.), F=vor(q*17.); float n=fbm(q*1.3); diffuseColor.rgb=mix(vec3(.13,.05,.11),vec3(.42,.2,.29),n)*(.82+.2*smoothstep(0.,.25,K.y))*(.8+.35*(1.-F.x)); gH=.02*smoothstep(0.,.4,K.y)+.016*(1.-F.x);' }))); }
const YB = -3.6, YT = 3.6, fineU = flowU(), fineOx = y => ss(-.9, 1.3, y), LEV = [1, 2, 4, 8, 16], node = (l, i) => { const n = LEV[l]; return n === 1 ? 0 : ((i + .5) / n - .5) * 3.5 * (l === 4 ? 1 : .94); }, ys = [-3.6, -2.55, -1.85, -1.25, -.65, .65, 1.25, 1.85, 2.55, 3.6], rf = rng(31), PATHS = [];
const fineM = new THREE.ShaderMaterial({ uniforms: { ...fineU, ...G }, vertexShader: 'attribute float aU,aV,aOx; varying float vU,vA,vO; varying vec3 vN,vP; void main(){ vU=aU; vA=aV; vO=aOx; vN=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }',
  fragmentShader: `${NOISE} uniform float uPh,uWv,uWA,uOn; varying float vU,vA,vO; varying vec3 vN,vP; void main(){ vec3 n=normalize(vN),v=normalize(-vP); float nd=min(1.,abs(dot(n,v))); vec3 c=mix(${PALE}*1.1,${BLUE},vO); float st=smoothstep(.45,.85,vnoise(vec3((vU-uPh)*4.,vA*6.,3.))); vec3 o=c*mix(.3+.16*nd,.35+.42*nd,vO)+c*st*.5*nd+mix(c,vec3(.8,.9,1.),.4)*pow(1.-nd,mix(1.7,2.5,vO))*mix(.9,.4,vO)+vec3(.7)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.7,.6)))),24.)*.35; o+=c*1.5*exp(-pow((vU-uWv)*1.3,2.))*uWA; gl_FragColor=vec4(o*uOn,1.); }` });
const farM = fineM.clone(); farM.uniforms = { ...fineM.uniforms, uOn: { value: .5 } };   // more fine vessels deeper in the gill, same flow, dimmer
{ const jit = (l, i, up) => { const k = Math.sin(l * 12.9 + i * 78.2 + up * 37.7) * 43758.5; return k - Math.floor(k) - .5; }, pos = (l, i, up) => [node(l, i) + (l ? .14 * jit(l, i, up) : 0), up ? ys[9 - l] : ys[l], l ? .16 * jit(l + 5, i, up) : 0], R = [.2, .145, .105, .076, .052], G2 = [];
  const add = (A, B, r0, r1) => { const h = (B[1] - A[1]) * .5, m = tube([A, [A[0], A[1] + h * .35, A[2]], [mix(A[0], B[0], .5) + .08 * (rf() - .5), A[1] + h, mix(A[2], B[2], .5) + .1 * (rf() - .5)], [B[0], B[1] - h * .35, B[2]], B], r0, r1, 0, 0, 0, fineM, 26, 12), g = m.geometry, p = g.attributes.position, U = g.attributes.aU, O2 = g.attributes.aOx; for (let i = 0; i < p.count; i++) { U.setX(i, p.getY(i) - YB); O2.setX(i, fineOx(p.getY(i))); } G2.push(g); return m.userData.curve; }, seg = {};
  seg.in = add([0, -5.6, 0], pos(0, 0, 0), .22, .2); for (let l = 1; l < 5; l++) for (let i = 0; i < LEV[l]; i++) seg[`a${l}_${i}`] = add(pos(l - 1, i >> 1, 0), pos(l, i, 0), R[l - 1] * .82, R[l]);
  for (let i = 0; i < 16; i++) seg['m' + i] = add(pos(4, i, 0), pos(4, i, 1), .05, .05); for (let l = 1; l < 5; l++) for (let i = 0; i < LEV[l]; i++) seg[`b${l}_${i}`] = add(pos(l, i, 1), pos(l - 1, i >> 1, 1), R[l], R[l - 1] * .82); seg.out = add(pos(0, 0, 1), [0, 5.6, 0], .2, .22);
  const net = mergeGeometries(G2); fine.add(new THREE.Mesh(net, fineM)); for (const [x, sx2] of [[-1.42, .4], [-.02, -.38], [1.4, .41]]) { const m = new THREE.Mesh(net, farM); m.position.set(x, .12, -.3); m.scale.set(sx2, 1, .5); fine.add(m); } farM.side = THREE.DoubleSide; for (let i = 0; i < 16; i++) PATHS.push(['in', `a1_${i >> 3}`, `a2_${i >> 2}`, `a3_${i >> 1}`, `a4_${i}`, 'm' + i, `b4_${i}`, `b3_${i >> 1}`, `b2_${i >> 2}`, `b1_${i >> 3}`, 'out'].map(k => seg[k])); }
// glints carried by the stream. Their height obeys one law: fast before the fine vessels, slower after them
const slow = y => 1 - LOSS * ss(-1.2, 1.0, y), TAUY = []; { let s = 0; for (let y = -5.6; y <= 5.6; y += .02) { TAUY.push([s, y]); s += .02 / slow(y); } } const TOT = TAUY.at(-1)[0], yOf = q => { let a = 0, b = TAUY.length - 1; while (b - a > 1) { const m = a + b >> 1; TAUY[m][0] < q ? a = m : b = m; } return mix(TAUY[a][1], TAUY[b][1], clamp((q - TAUY[a][0]) / (TAUY[b][0] - TAUY[a][0]))); };
const bounds = [-5.6, ...ys, 5.6], NG = 260, gs = Array.from({ length: NG }, (_, i) => [rf(), i % 16, rf() * TAU, rf()]), glint = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#cfeaff' }), NG); glint.frustumCulled = false; fine.add(glint);
const fineFlow = integral(t => 1.7 + 2.6 * Math.exp(-sinceBeat(GILL, t) / .25)), beatSmooth = integral(t => 2.6);
function flowFine(t) { const F = fineFlow(t); gs.forEach(([o, p, a, k], i) => { const q = (o * TOT + F * (.92 + .16 * k)) % TOT, y = yOf(q); let j = 0; while (j < 10 && bounds[j + 1] < y) j++; const c = PATHS[p][j].getPoint(clamp((y - bounds[j]) / (bounds[j + 1] - bounds[j]))), r = j === 0 || j === 10 ? .19 : [0, .15, .11, .08, .055, .05, .055, .08, .11, .15][j]; const stretch = 1 + 2.4 * slow(y) * (.3 + Math.exp(-sinceBeat(GILL, t) / .25)); _m.makeScale(.016, .016 * stretch, .016).setPosition(c.x + Math.cos(a) * r * .75, c.y, c.z + r * (.75 + .3 * Math.abs(Math.sin(a)))); glint.setMatrixAt(i, _m); }); glint.instanceMatrix.needsUpdate = true;
  fineU.uPh.value = F * .55; const b = sinceBeat(GILL, t); fineU.uWv.value = b * 9 - .5; fineU.uWA.value = Math.max(0, 1 - b * 9 / 7.2) * .9; }

// ================= poses =================
const pose = (p, e) => { Q.setFromEuler(e); O.copy(p); M.compose(O, Q, V(1, 1, 1)); frame.matrix.copy(M); frame.matrixWorldNeedsUpdate = true; };
const HERO = new THREE.Euler(-.42, .52, -.13, 'YXZ');
// reef arms: [heading on the rock (PI/2 = to the camera), sideways waves, where the tip starts to curl, curl strength and side, curl up? , twist]
const REEF = [[.3, .3, 3.0, 1.7, 1, 0, .9], [1.02, .3, 3.1, 1.7, 1, 0, 1.1], [1.72, .3, 3.5, 1.9, -1, 0, -1.1], [2.5, .28, 2.9, 1.9, -1, 1, 0], [3.3, .3, 3.2, 1.6, 1, 0, 0], [4.15, .2, 4, 1.4, 1, 0, 0], [5.25, .2, 4, 1.4, -1, 0, 0], [5.95, .3, 3.4, 1.6, -1, 1, 0]];
const stepX = (t, i) => { const q = (t - CR0) / STEP + (i * 3 % 8) / 8, n = Math.floor(q), f = q - n, xs = m => crawlX(CR0 + (m + 1.1 - (i * 3 % 8) / 8) * STEP), a = n < 0 ? CRAWL0 : xs(n - 1), b = n < 0 ? CRAWL0 : xs(n), k = ss(.45, .95, f); return [mix(a, b, k), Math.sin(PI * clamp((f - .45) / .5)) * clamp(Math.abs(b - a))]; };   // an arm stays planted, then swings to its next hold
function reefPose(t) { const back = t > T.which - .01, x = back ? bodyX(t) : 0, move = back ? ss(CR0, T.crawl + .3, t) * (1 - ss(END - .8, END + .8, t)) : 0, st8 = TAU * (t - CR0) / STEP;
  pose(V(x, rockS(x, 0) + .74 + .03 * sway(t, 13, 0) + .06 * move * Math.sin(st8), 0), new THREE.Euler(HERO.x + .02 * sway(t, 13, 1), HERO.y + .2 * move, HERO.z + move * (.2 + .06 * Math.sin(st8 + 1)) + .015 * sway(t, 7, 0), 'YXZ'));
  const st = ARMS.map((_, i) => back ? stepX(t, i) : [0, 0]);
  const steer = (i, s, p, d, n, b, c) => { const [h, wave, sc, ks, side, up] = REEF[i], g = DS * 3.2 * ss(.1, .9, s), sf = s + .55, r = rad(s);
    if (s < sc) { const w = wave * Math.sin(sf * 1.7 + i * 1.9 + .25 * sway(t, 9, i)) * ss(.3, 1.6, sf), X = mix(x, st[i][0], ss(.2, 2.6, s)) + Math.cos(h) * (sf * .9 + .3) - Math.sin(h) * w, Z = Math.sin(h) * (sf * .9 + .3) + Math.cos(h) * w; _w.set(X, rockS(X, Z) + r * 1.05 + .03 + st[i][1] * .55 * Math.sin(PI * clamp((s - .6) / 3)), Z).sub(p).normalize(); d.lerp(_w, g); }
    else { const k = (s - sc) / (L - sc), kap = ks * (.5 + 1.9 * k * k) * (1 + .12 * sway(t, 11, i)) * (1 - .6 * st[i][1]);   // an arm uncurls as it reaches for its next hold
 if (up) { _w.copy(b).multiplyScalar(1); d.applyQuaternion(_r.setFromAxisAngle(_w, kap * DS)); n.applyQuaternion(_r); } else { d.applyQuaternion(_r.setFromAxisAngle(_w.set(0, 1, 0), side * kap * DS)); n.applyQuaternion(_r); const q = p.clone().addScaledVector(d, .12); d.y = mix(d.y, (rockS(q.x, q.z) + r * .9 - p.y) / .12, .35); } }
    if (!(up && s > sc)) n.lerp(_w.set(0, 1, 0), DS * 1.5 * ss(.6, 1.6, s)); const lo = rockS(p.x, p.z) + r * .9 + .03; if (s > .7 && p.y < lo) p.y = mix(p.y, lo, .5); };
  steer.twist = (i, s) => REEF[i][6] * ss(1.6, 4.2, s); growArms(t, steer); }
// free water: a loose fan (all eight visible) that closes into a trailing bundle
const FAN = [.7, .12, -.12, -.7, -1.12, -.42, .42, 1.12], FZ = [.2, .28, .28, .2, -.15, -.25, -.25, -.15];
const EVEN = [.23, -.06, .06, -.23, -.53, -.21, .21, .52];   // "all eight arms": evenly spread, so eight tips can be counted
function freeArms(t, bun, droop = 0, even = false) { const d2 = V(); const steer = (i, s, p, d, n, b) => { const g = DS * mix(2.6, 4.5, bun) * ss(.12, .7, s), side = Math.sign(FAN[i]) || 1; const f = even ? EVEN[i] * (1 - .7 * ss(.8, 3.4, s)) + .1 * Math.sin(s * 1.35 - TAU * 14 * t / DUR + i * .12) * ss(.5, 2.5, s) : FAN[i] * (1 - .66 * ss(.8, 3.4, s)) + .34 * Math.sin(s * 1.35 - TAU * 14 * t / DUR + side * .9 + i * .12) * ss(.5, 2.5, s) * (1 - .5 * droop);
    _w.set(Math.sin(f), -Math.cos(f), FZ[i] * (1 - ss(1, 4, s))); d2.set(Math.cos(ARMS[i].a) * .16 * (1 - s * .55) + .05 * Math.sin(s * 1.6 - t * 7 + i), -1, Math.sin(ARMS[i].a) * .16 * (1 - s * .55) + .05 * Math.cos(s * 1.4 - t * 6 + i * 2)); _w.lerp(d2, bun).normalize().applyQuaternion(Q); d.lerp(_w, g);
    if (s > 4.3 && bun < 1) { d.applyQuaternion(_r.setFromAxisAngle(_w.set(0, 0, 1).applyQuaternion(Q), side * (1 - bun) * (s - 4.3) * (even ? .3 : 1.9) * DS)); n.applyQuaternion(_r); } }; steer.twist = (i, s) => (1 - bun) * (Math.sign(FAN[i]) || 1) * .9 * ss(1.2, 3.4, s); growArms(t, steer); }

// hearts, glow, blood: the same rules in every body shot
function beatHearts(t, o) { const m = beatAt(MAIN, t) * (1 - ss(T.stop, T.stop + .15, t) * (1 - ss(T.tires, T.tires + .2, t))), gs = [beatAt(GILL, t), beatAt(GILL, t - (o.reef ? R2 : 0))], g = gs[0], sm = stopK(t), amp = o.reef || o.jet ? 1.5 : 1, step = Math.max(o.one ?? 0, o.two ?? 0);
  const put2 = (h, c, a, hot) => { h.scale.set(1 - a * c, 1 - a * .55 * c, 1 - a * c); h.userData.hot.value = hot; }; put2(bigHeart, m, .2 * amp, (.12 + .5 * m) * o.big * (1 - .85 * sm)); gillHearts.forEach((h, i) => { put2(h, gs[i], .26 * amp, (.12 + .5 * gs[i]) * o.gillH[i]); h.visible = !o.hideGills && !o.jet; h.userData.lit.value = 1 - .25 * (o.one ?? 0); });   // in the jet the gill hearts are left out: sources disagree on what they do
  bigHeart.userData.lit.value = 1 - .25 * (o.two ?? 0) - .3 * sm; gillU.uLit.value = 1 - Math.max(.25 * step, o.reef || o.jet ? .5 * (1 - o.x) : 0); uVein.uOn.value = uEff.uOn.value = 1 - .25 * step; uAff.uOn.value = 1 - .3 * (o.one ?? 0); uArt.uOn.value = 1 - .3 * (o.two ?? 0);
  [HC, GH(-1), GH(1)].forEach((p, i) => SU.uHP.value[i].copy(p).applyMatrix4(M)); SU.uHG.value = [(.5 + .75 * m) * o.glow * (1 - .8 * sm), (.4 + .6 * g) * (o.hideGills ? 0 : o.glow), (.4 + .6 * g) * (o.hideGills ? 0 : o.glow)];
  uArt.uPh.value = flowMain(t); uVein.uPh.value = flowMain(t) * .8; uAff.uPh.value = flowGill(t) * .8; uEff.uPh.value = flowGill(t) * .5; const a = sinceBeat(MAIN, t), b = sinceBeat(GILL, t); uArt.uWv.value = a * 5; uArt.uWA.value = clamp(1 - a * .8) * .55 * (1 - sm); uArt.uW2.value = t > T.shove && t < T.twoH ? waveAt(t) : t > T.deliver && t < T.jet ? (t - T.deliver) * 3.2 : -9; uAff.uWv.value = b * 2.6; uAff.uWA.value = clamp(1 - b * 1.4) * .6; uEff.uWv.value = -9; gillU.uGW.value = b * 2.2; gillU.uGA.value = clamp(1 - b * 1.6) * .5; gillU.uFresh.value = freshK(t);
  uBr.value = t > T.brain && t < T.twoH ? ss(T.brain, T.brain + .15, t) * (1 - ss(T.armsEnd, T.twoH, t)) : 0; if (o.jet) { uAff.uPh.value = uEff.uPh.value = flowMain(t) * .5; uAff.uWA.value = gillU.uGA.value = 0; }
  const sq = o.jet ? 1 + Math.min(0, o.squeeze) : 1; inside.traverse(x => { if (x.material === gillM || (x.material === matAff || x.material === matEff)) { x.visible = !o.hideGills; x.scale.set(sq, 1, sq); } }); }   // the gills give way when the mantle tightens, so they never poke through

const camP = V(), camT = V(), key = (K, t) => { let i = 1; while (i < K.length - 1 && t > K[i][0]) i++; const [a, p, q] = K[i - 1], [b, r, s] = K[i], k = ss(a, b, t); camP.set(...p).lerp(_w.set(...r), k); camT.set(...q).lerp(_w.set(...s), k); };
const HP = [-1.3, 4.6, 7.9], HT = [-.08, 2.38, 0];
const CAMR = [[0, HP, HT], [T.both, [-1.25, 4.4, 7.6], [-.1, 2.33, 0]], [T.together + .3, [-.8, 3.2, 7], [-.25, 1.95, -.3]], [T.tubes + .05, [-.1, 3.1, 6.3], [-.25, 2.05, -.35]]];
// the crawl, seen from cameras that stand (almost) still on the reef: first low and close as the arms step towards us, then wide as it creeps past behind the front rocks, then home to the opening view
const CAMA = [[T.which, [-1.6, 2.1, 10], [-5.7, 1.1, .3]], [T.next, [-1.3, 1.9, 9.2], [-4.9, .95, .4]]];
const CAMC = [[T.next, [-3.2, 3.3, 13.4], [-3.9, 1.55, 0]], [T.rocks, [-2.8, 3.3, 13.2], [-3.4, 1.55, 0]], [T.saving - .1, [-1.7, 4.1, 10], [-.9, 2, 0]], [END + .9, HP, HT], [DUR, HP, HT]];
const CAMX = [[T.xray, [0, .5, 17], [0, .1, 0]], [T.extra + .25, [0, 1.5, 9.6], [0, 1.42, 0]], [T.their, [0, 1.5, 9.1], [0, 1.45, 0]], [T.their + .85, [-.35, 1.62, 4.35], [-.55, 1.53, 0]], [T.caps, [-.62, 1.4, 3.6], [-.57, 1.45, 0]]];
const CAMH = [[T.third, [.9, 1.75, 4.6], [.05, 1.5, 0]], [T.takes, [.15, 1.55, 3.3], [0, 1.47, 0]], [T.gives, [0, 1.5, 3.2], [0, 1.45, 0]], [T.shove, [0, 1.5, 3.4], [0, 1.42, 0]], [T.brain + .15, [0, .8, 6.4], [0, .7, 0]], [T.arms, [0, -3.1, 18], [0, -3.2, 0]], [T.armsEnd + .15, [0, -3.2, 18.5], [0, -3.25, 0]], [T.twoH + .55,[0, 1.55, 6.2], [0, 1.5, 0]], [T.deliver, [0, 1.55, 6], [0, 1.5, 0]], [T.deliver + .7, [0, 1.5, 4.9], [0, 1.3, 0]], [T.jet, [0, 1.5, 4.7], [0, 1.3, 0]]];
const CAMP = [[T.tubes, [-.2, TY + .1, 4.3], [0, TY, 0]], [T.octo - .1, [.15, TY, 5.2], [0, TY, 0]], [T.octo + .55, [-.1, -TY, 5.2], [0, -TY, 0]], [T.trouble - .1, [.1, -TY, 4.6], [0, -TY, 0]], [T.trouble + .75, [0, 0, 11.6], [0, 0, 0]], [T.pushed - .3, [0, 0, 11.2], [0, 0, 0]], [T.hard, [0, -.3, 9.6], [0, -.3, 0]], [T.xray, [0, -.35, 9.4], [0, -.35, 0]]];

const LEFTG = V();
function drawBody(t, scene, o) { scene.add(octo); inside.visible = true; bub.visible = plume.visible = !!o.jet; placeSkin(o.squeeze ?? 0, o.fun ?? 0); SU.uX.value = o.x; SU.uWin.value = o.win ?? 1; SU.uPale.value = paleK(t); SU.uMan.value = o.man ?? 0; SU.uWY.value = o.jet ? 1.42 : 1.66; passing.visible = streaks.visible = !!o.jet; deep.fog = o.jet ? jetFog : null; wall.visible = SU.uMan.value > .001 && o.x < 1; beatHearts(t, o); armBlood.visible = o.x > .001; G.uCau.value = o.cau; octo.updateMatrixWorld(true); }
function draw3D(t) {
  const c = TAU * 9 * t / DUR; G.uCyc.value.set(Math.cos(c), Math.sin(c)); o2in.visible = false;
  if (t < T.tubes || t >= T.which) {   // reef
    reefPose(t); setBg('#3fb6cf', '#0f6f96', '#063250', .9); const x = t < T.tubes ? curve(XR, t) : 0; const w = winK(t); drawBody(t, reef, { x, reef: true, man: w, hideGills: w === 0, cau: 1 - .5 * x, glow: 0, big: 1.9 - .9 * x * (1 - heartsK(t)), gillH: [1.9 - .9 * x * (1 - heartsK(t)), 1.9 - .9 * x * (1 - heartsK(t))], squeeze: .03 * sway(t, 15, 0) - (t > T.breath ? .05 * Math.sin(PI * ss(T.breath, T.breath + 1.2, t)) : 0) });
    motes.userData.set(t); fans.forEach((f, i) => f.rotation.z = .025 * sway(t, 8, i)); sun.target.position.set(O.x, 0, 0); sun.position.set(O.x - 3.5, 9, 6.5); front.visible = t >= T.next; key(t < T.tubes ? CAMR : t < T.next ? CAMA : CAMC, t); look(camP, camT); return reef; }
  if (t < T.xray) { flowPipes(t); G.uCau.value = 0; key(CAMP, t); look(camP, camT); return pipes; }
  if (t >= T.caps && t < T.third) { flowFine(t); G.uCau.value = 0; const k = (t - T.caps) / (T.third - T.caps); look(V(.35 - .5 * k, mix(-1.9, .75, ss(0, 1, k)), 9.4), V(0, mix(-1.25, .75, ss(0, 1, k)), 0)); return fine; }
  if (t < T.jet) {   // x-ray
    pose(V(0, 0, 0), new THREE.Euler(0, .05 * Math.sin(t * .7), 0)); freeArms(t, 0, 0, t > T.caps); setBg('#0d3358', '#071b38', '#030a1a', .35); const L1 = 1 + .9 * ss(T.two1, T.two1 + .2, t) * (1 - ss(T.their, T.their + .5, t)), over = ss(T.big, T.big + .4, t), gl = (.4 + .6 * ss(T.extra, T.extra + .3, t)) * (1 - .7 * over * (1 - ss(T.twoH - .1, T.twoH + .2, t)));   // the big heart takes over the picture on "big", the gill hearts step back until "two hearts"
    const two = twoK(t), one = oneK(t), gH = gl * L1 * (1 + 1.4 * two) * (1 - .7 * one); drawBody(t, deep, { x: 1, cau: 0, glow: .55 * (1 - Math.max(two, one)), two, one, big: mix(.35, 1.7, over) * (1 - .8 * two) * (1 + .7 * one), gillH: [gH, gH] }); dust.userData.set(t); key(t < T.caps ? CAMX : CAMH, t); look(camP, camT);
    if (t > T.gills2 && t < T.caps) { o2in.visible = true; o2seed.forEach(([a, b, d, e], i) => { const s0 = T.gills2 + .1 + a * (T.caps - T.gills2 - .6), k = clamp((t - s0) / 1.1), h = e, ph = (.12 + .5 * b) * PI, end3 = GB(-1).lerp(GT(-1), .12 + .75 * h).add(V(-Math.cos(ph) * .17, 0, .15 * Math.sin(ph))), st3 = end3.clone().add(V(-.35 + .5 * d, .25 * (b - .5), .75)); const p = st3.lerp(end3, k * k * (3 - 2 * k)); qt.setFromEuler(new THREE.Euler(a * 6 + t, b * 6 + t * .7, d * 6)); _m.compose(p, qt, S3.setScalar(.0001 + .0115 * ss(0, .2, k) * (1 - ss(.9, 1, k)))); o2in.setMatrixAt(i, _m); }); o2in.instanceMatrix.needsUpdate = true; }
    return deep; }
  // jet: seen from the same side as the opening, so the same window shows the big heart; the water jet comes out below. It travels mantle first, arms and water jet point away from travel [C]
  const bun = bundleK(t), dd = dist(t), tire = ss(T.tires, T.which, t), hop = ss(T.jets, T.jets + .7, t); const lean = .1 + (TILT - .1) * hop - .4 * tire;
  pose(V(mix(.1, .15, hop), mix(-.1, 1.35, hop) - 1.5 * tire + .08 * Math.sin(t * 1.8), 0), new THREE.Euler(0, HERO.y, 0)); Q.premultiply(_r.setFromAxisAngle(V(0, 0, 1), lean)); M.compose(O, Q, V(1, 1, 1)); frame.matrix.copy(M);
  freeArms(t, bun, tire * .4); setBg('#2f9fd0', '#0b4f86', '#04203f', .8, dd * .12); drawBody(t, deep, { x: 0, cau: .75, glow: 0, man: manJet(t), big: 1.9, gillH: [0, 0], squeeze: curve(SQUEEZE, t) + .02 * Math.sin(t * 4), fun: .5 * bun, jet: true });
  dust.userData.set(t, dd * Math.sin(TILT), -dd * Math.cos(TILT)); passing.position.set(.8 * dd * Math.sin(TILT), -.8 * dd * Math.cos(TILT), 0); const J = jetOn(t), fd = V(0, -.72, -.69).applyAxisAngle(V(1, 0, 0), -.5 * bun), fp = V(0, .3, -.45).add(V(0, -.52, -.54).applyAxisAngle(V(1, 0, 0), -.5 * bun)); fd.x = -.3; fd.normalize(); plume.scale.set(1.5, 1.25, 1.5); plume.position.copy(fp); plume.quaternion.setFromUnitVectors(V(0, 1, 0), fd); plumeU.uA.value = J; plumeU.uP.value = t * 2.2; plume.visible = J > .001;
  bs.forEach(([a, b, d, e], i) => { const j = JETS[i % 3], k = (t - j - a * .3) / .8, on = k > 0 && k < 1 ? ss(0, .1, k) * (1 - ss(.6, 1, k)) : 0, r = .08 + .5 * k; const p = fp.clone().addScaledVector(fd, .1 + 3.4 * (1 - (1 - clamp(k)) ** 2)).add(V((b - .5) * r, (d - .5) * r * .4, (e - .5) * r)); _m.makeScale(...Array(3).fill(.0001 + on * (.018 + .045 * e * e))).setPosition(p); bub.setMatrixAt(i, _m); }); bub.instanceMatrix.needsUpdate = true;
  // close on the beating heart, wide while it shoots away, then in on the heart again before it stops
  const [z, near] = [[[T.jet, 6.6], [T.when, 6], [T.jets + .15, 14.5], [T.water, 16.5], [T.water + .2, 16.5], [T.heart2 + .15, 5.3], [T.tires, 4.9], [T.which, 9]], [[T.jet, 1], [T.when, 1], [T.jets + .15, 0], [T.water + .2, 0], [T.heart2 + .15, .92], [T.tires, .95], [T.which, .7]]].map(K => curve(K, t)), H = HC.clone().applyMatrix4(M);
  stream(t, z); look(V(0, -.6, z).lerp(V(H.x, H.y + .1, z), near), V(0, .6, 0).lerp(H, near)); return deep; }

// ================= labels =================
const show = (t, a, b) => ss(a, a + .15, t) * (1 - ss(b - .15, b, t)), PINK = '#ff9d8a', SKY = '#6db8ff', MILK = '#eef2f5', bodyPt = v => v.clone().applyMatrix4(M).toArray();
// the stage's leader line is thin, so a dark-edged thick one is drawn under it
function label(s, tx, ty, al, anchor, col, a) { if (anchor && a > 0) { const [x, y] = proj(...anchor); ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = 'round'; for (const [c, w, r] of [['rgba(3,8,22,.92)', 17, 17], [col, 8, 12]]) { ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(tx + (al === 'left' ? 10 : -10), ty + 14); ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); } ctx.restore(); } plainLabel(s, tx, ty, al, anchor, col, a); }
function overlay(t) {
  if (t > T.tubes && t < T.xray) { label('IRON', 300, 330, 'center', ANCH.iron.toArray(), '#e6e9f0', show(t, T.iron, T.octo - .05)); label('COPPER', 300, 330, 'center', ANCH.copper.toArray(), '#ffb27d', show(t, T.copper, T.turns));
    const a = show(t, T.trouble + .55, T.xray - .02); label('YOURS', 70, 245, 'left', null, '#ff9a90', a); label('OCTOPUS', 70, 890, 'left', null, SKY, a); }
  if (t > T.xray && t < T.caps) { for (const s of [0, 1]) label('GILL HEART', s ? 1000 : 80, 260, s ? 'right' : 'left', bodyPt(GH(s ? 1 : -1)), PINK, show(t, s ? T.two1 + .25 : T.two1, T.their + .1)); for (const s of [0, 1]) label('GILL', s ? 1010 : 70, 880, s ? 'right' : 'left', bodyPt(GB(s ? 1 : -1).lerp(GT(s ? 1 : -1), .6)), SKY, show(t, T.gills1, T.their + .1));
    label('TIRED BLOOD', 270, 260, 'center', bodyPt(V(-.785, 1.5, .12)), MILK, show(t, T.tired, T.picks - .05)); label('FRESH OXYGEN', 270, 260, 'center', bodyPt(V(-.7, 1.4, .3)), SKY, show(t, T.picks, T.caps)); }
  if (t >= T.caps && t < T.third) label('LESS PUSH', 540, 250, 'center', null, SKY, show(t, T.uses, T.third));
  if (t >= T.third && t < T.jet) { label('BIG HEART', 540, 250, 'center', null, PINK, show(t, T.big, T.gives + .3)); label('BRAIN', 860, 640, 'center', bodyPt(V(.12, .3, .1)), '#d9c2ff', show(t, T.brain, T.down + .05));
    for (const s of [0, 1]) label('LOAD', s ? 1000 : 80, 330, s ? 'right' : 'left', bodyPt(GH(s ? 1 : -1)), PINK, show(t, T.load - .1, T.deliver)); label('DELIVER', 540, 270, 'center', bodyPt(HC), PINK, show(t, T.deliver + .25, T.jet)); }
  if (t > T.jet) { const edge = bodyPt(HC.clone().add(V(.1, .1, .1))); label('BIG HEART', 760, 260, 'center', edge, PINK, show(t, T.heart2 - .1, T.stop - .02)); label('STOPS', 760, 260, 'center', edge,'#ffffff', show(t, T.stop, T.tires + .1)); } }

run({ duration: DUR, draw3D, overlay,
  shots: [['reef', 0], ['two-bloods', T.tubes], ['xray-gill-hearts', T.xray], ['fine-vessels', T.caps], ['big-heart', T.third], ['jet', T.jet], ['crawl-close', T.which], ['crawl', T.next]],
  events: [[T.blue1, 'shimmer', 'blue blood lights up'], [T.three, 'rumble', 'heartbeats'], [T.tubes, 'whoosh', 'into the red vessel'], [T.octo, 'whoosh', 'down to the blue vessel'], [T.turns, 'rise', 'pale blood turns blue'], [T.pushed, 'thud', 'hard push'], [T.xray, 'whoosh', 'see-through octopus'], [T.two1, 'pop', 'gill hearts'], [T.squeeze, 'thud', 'gill heart squeezes'], [T.picks, 'shimmer', 'fresh oxygen'], [T.caps, 'whoosh', 'fine vessels'], [T.takes, 'thud', 'big heart takes over'], [T.shove, 'whoosh', 'second shove'], [T.armsEnd, 'chime', 'reaches the arms'], [T.deliver, 'pop', 'one to deliver'], [T.jets, 'whoosh', 'jet'], [T.water + .22, 'whoosh', 'second jet'], [T.stop, 'thud', 'big heart stops'], [T.which, 'whoosh', 'back to the reef'], [T.breath, 'chime', 'settled']],
  expect: [['IRON', T.iron + .3], ['COPPER', T.copper + .3], ['YOURS', T.less], ['OCTOPUS', T.less], ['GILL HEART', T.two1 + .5], ['GILL', T.gills1 + .3], ['TIRED BLOOD', T.tired + .2], ['FRESH OXYGEN', T.oxy3], ['LESS PUSH', T.push], ['BIG HEART', T.big + .3], ['BRAIN', T.brain + .2], ['BIG HEART', T.heart2 + .2], ['STOPS', T.stop + .2]],
  selfCheck: () => { const e = [], ok = (c, m) => c || e.push(m); ok(ARMS.length === 8, 'an octopus has eight arms'); ok(new Set(SUCK.map(s => s[2])).size === 2, 'two rows of suckers'); ok(!MAIN.some(b => b >= T.stop && b < T.tires), 'the big heart beats while it should stand still'); ok(MAIN.some(b => Math.abs(b - T.heart2) < 1e-6), 'the big heart must still beat just before it stops');
    ok(GILL.includes(T.three) && MAIN.includes(T.three + LAG) && heartsK(T.three + .3) === 1 && XR[2][0] === T.blue1 + .25, 'blue blood must show on "blue" and the three hearts beat on "three hearts"');
    ok(OX2.blue < OX2.red && NH * OX2.blue < NC * OX2.red, 'blue blood must carry less oxygen'); ok(blueK(T.copper + .3) === 0 && blueK(end('blue', 2)) > .9, 'octopus blood must turn blue on the words'); ok(freshK(T.gills2) < .05 && freshK(end('oxygen', 3)) > .95, 'the gill must turn blue on "picks up fresh oxygen"'); for (const s of [-1, 1]) { ok(VES['branch' + s].userData.ox[1] === 0 && VES['aff' + s].userData.ox[0] === 0, 'blood to the gill must be pale'); ok(VES['eff' + s].userData.ox[1] === 1, 'blood from the gill must be blue'); }
    ok(waveAt(T.brain) >= 1.3 && waveAt(T.armsEnd + .1) > 1.6 + L, 'the shove must reach brain and arm tips on the words'); ok(slow(3) < .5 && slow(3) > .1, 'only part of the push is used up'); ok(bodyX(0) === 0 && Math.abs(bodyX(DUR)) < 1e-6, 'last pose must be the first'); ok(ARMS.every((_, i) => Math.abs(stepX(DUR, i)[0]) < 1e-4), 'arms must end where they began'); ok(winK(0) === 1 && winK(DUR) === 1, 'the window must be open at both ends'); ok(Math.abs(paleK(T.which - .001) - paleK(T.which + .001)) < .01, 'the skin colour must not jump at the cut');
    draw3D(T.stop + .5); const still = bigHeart.scale.x, shut = SU.uMan.value; draw3D(T.stop + 1); ok(still === 1 && bigHeart.scale.x === 1 && shut === SU.uMan.value && shut > .5, 'the big heart must be seen standing still for a second after "stop"');
    draw3D(T.armsEnd); const tips = ARMS.map(A => proj(...A.C.slice(3 * KN))).sort((a, b) => a[0] - b[0]); ok(tips.every(([x, y], i) => x > 40 && x < 1040 && y < 1450 && (!i || x - tips[i - 1][0] > 70)), 'eight separate arm tips must show on "arms": ' + tips.map(p => p.map(Math.round)).join(' '));
    return [...e, ...grows('blue in the tube', blueK, T.octo, T.xray), ...grows('second shove', waveAt, T.shove, T.twoH), ...grows('crawl', bodyX, T.which, DUR), ...grows('main flow', flowMain, 0, DUR), ...grows('fresh oxygen', freshK, T.gills2, T.caps)]; } });
