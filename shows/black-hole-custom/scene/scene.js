// How does a black hole bend light? One ray-traced black hole (Schwarzschild, no spin) is the subject; two cutaways
// (galaxy lens, 1919 eclipse) are other modes of the same full-screen shader. Every frame is a pure function of t.
//
// Physics and sources (numbers in code only; nothing is written on screen):
// - Units: r_s = 1 (Schwarzschild radius = event horizon radius).
// - Light paths: null geodesics from the Binet equation u'' + u = 1.5 r_s u^2, integrated as x'' = -1.5 h^2 x / r^5
//   (h = |x × v|). Same integrator in the shader (every pixel) and in JS (the sparks), so sparks follow true paths.
// - Photon sphere 1.5 r_s (Wikipedia "Innermost stable circular orbit", search 25 Dec 2026); shadow edge at impact
//   parameter 3√3/2 r_s ≈ 2.6 r_s (arXiv 2603.03660, shadow angular size 6√3 M / r). NASA Black Hole Anatomy: shadow
//   "roughly twice" the horizon; ESO eso1907a: horizon about 2.5 times smaller than the shadow. selfCheck asserts 2..2.7.
// - Disc inner edge 3 r_s = innermost stable circular orbit for a non-spinning hole (Wikipedia ISCO page); outer edge 10 r_s
//   is a framing choice. Gas speed on circular orbits sqrt(0.5/(r-1)) c, Doppler and gravitational redshift applied.
// - Humps above and below come from the far side of the disc (NASA Black Hole Anatomy) - they appear here by themselves
//   from the ray tracing; the thin nested photon rings too (NASA Goddard 2019 visualization page).
// - Eclipse: deflection 1.75 arcsec at the Sun's limb, falling as 1/distance (Wikipedia "Eddington experiment");
//   Sun's angular diameter 31'27"-32'32" (Wikipedia "Angular diameter"), so radius about 960 arcsec. The star shift is
//   drawn at its true size: it only becomes visible after a 270x push-in on one star (about 75 px then).
// - Galaxy lens: singular-isothermal-sphere lens beta = theta - thetaE theta/|theta| (standard lens model), NASA Hubble
//   "Nature's Boost": large galaxies and clusters bend light and let us see objects we would otherwise miss.
import { THREE, run, look, V, ss, clamp, mix, cam, proj, circle, bloom, glowSprite, at, end, atPhrase, END, grows, W, H, PI, TAU } from '/starter/stage.js';

const DUR = +(END + 2.5).toFixed(2), deg = PI / 180;

// ---------- keyed tables ----------
const BH = { horizon: 1, photonSphere: 1.5, shadow: 3 * Math.sqrt(3) / 2, discIn: 3, discOut: 10 };
const SUN = { radiusArcsec: 960, limbDeflArcsec: 1.75, star: [0.55, 1.4], zoom: 270, pxPerR: 230 };
const LENS = { thetaE: 0.12, src: [0.025, 0.012] };
const T = {
  bend: at('bend'), light1: at('light'), hot: at('hot'), hump: at('hump'), hidden: at('hidden'), far1: at('far'), disc2: at('disc', 2), humpEnd: at('hump', 3),
  leaves: at('leaves'),
  galaxies: at('around', 2), lens: at('bending'), spot: at('spot'), miss: at('miss'),
  now: at('now'), beam: at('beam', 2), far2: at('far', 2), over1: at('over'), einstein: at('einstein'),
  gravity: at('gravity'), bends: at('bends'), time: at('time'),
  tries: at('tries'), straight: at('straight'), space2: at('space', 2), curved: at('curved'),
  bendsUp: at('bends', 2), over2: at('over', 2), hole5: end('hole', 4), toward: at('toward'), us: end('us'),
  light2: atPhrase('light from beneath'), takes: at('takes'), second: at('second'), below: end('below'),
  y1919: atPhrase('in 1919'), eclipse: at('eclipse'), eddington: at('eddington'), sun: at('sun'), starlight: at('starlight'), tiny: at('tiny'),
  bending2: at('bending', 2), hump2: at('hump', 2), stays: at('stays'),
  so: atPhrase('so what happens'), closer: at('closer'),
  circles: at('circles'), several: at('several'), before: at('before'), escaping: at('escaping'), thin: at('thin'), faint: at('faint'),
  closer2: at('closer', 2), event: at('event'), crosses: at('crosses'), inside: end('inside'),
  that: atPhrase('that with the bending'), bending3: at('bending', 3), dark: at('dark'), shadowW: end('shadow'), bigger: at('bigger'), hole7: at('hole', 6),
  and: atPhrase('and our beam'), top: at('top'), finally: at('finally'), reaches: at('reaches'), spark: at('spark'),
};

// ---------- light paths in JS (same equation as the shader) ----------
function integ(p0, v0, { stopDisc = true, maxLen = 200, rMax = 75, rIn = 1 } = {}) {
  let [x, y, z] = p0, [vx, vy, vz] = v0; const n0 = Math.hypot(vx, vy, vz); vx /= n0; vy /= n0; vz /= n0;
  const cx = y * vz - z * vy, cy = z * vx - x * vz, cz = x * vy - y * vx, k = -1.5 * (cx * cx + cy * cy + cz * cz);
  const pts = [[x, y, z]]; let s = 0, sweep = 0, hit = null, captured = false, lastKeep = 0, cross = 0;
  let r = Math.hypot(x, y, z), f = k / r ** 5, ax = f * x, ay = f * y, az = f * z;
  for (let i = 0; i < 400000; i++) {
    const dt = clamp(0.006 * r * clamp(r - 1, 0.3, 1), 0.002, 0.25);
    const nx = x + vx * dt + .5 * ax * dt * dt, ny = y + vy * dt + .5 * ay * dt * dt, nz = z + vz * dt + .5 * az * dt * dt;
    const nr = Math.hypot(nx, ny, nz), nf = k / nr ** 5, nax = nf * nx, nay = nf * ny, naz = nf * nz;
    vx += .5 * (ax + nax) * dt; vy += .5 * (ay + nay) * dt; vz += .5 * (az + naz) * dt;
    s += Math.hypot(nx - x, ny - y, nz - z);
    sweep += Math.acos(clamp((x * nx + y * ny + z * nz) / (r * nr), -1, 1));
    if (y * ny < 0) { const u = y / (y - ny), qx = x + (nx - x) * u, qz = z + (nz - z) * u, qr = Math.hypot(qx, qz);
      if (stopDisc && qr >= 2.95 && qr <= 10.4) { hit = { p: [qx, 0, qz], fromAbove: y > 0, n: cross, r: qr }; pts.push([qx, 0, qz]); break; }
      cross++; }
    x = nx; y = ny; z = nz; r = nr; ax = nax; ay = nay; az = naz;
    if (s - lastKeep >= .04) { pts.push([x, y, z]); lastKeep = s; }
    if (r < rIn) { captured = true; pts.push([x, y, z]); break; }
    if ((r > rMax && x * vx + y * vy + z * vz > 0) || s > maxLen) break;
  }
  return { pts, sweep, hit, captured };
}
const mkPath = pts => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const ang = [0]; for (let i = 1; i < pts.length; i++) { const a = V(...pts[i - 1]), b = V(...pts[i]); ang.push(ang[i - 1] + a.angleTo(b)); }
  return { pts, s, ang, L: s.at(-1) }; };
const posAt = (P, sv) => { const S = P.s; sv = clamp(sv, 0, P.L); let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= sv) lo = m; else hi = m; }
  const u = S[hi] > S[lo] ? (sv - S[lo]) / (S[hi] - S[lo]) : 0, a = P.pts[lo], b = P.pts[hi]; return V(mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)); };
const firstS = (P, test, from = 0) => { for (let i = 0; i < P.pts.length; i++) if (P.s[i] >= from && test(i)) return P.s[i]; return P.L; };

// camera poses: az around the y axis from +z, el above the disc plane, r distance, tgt look-at point
const sph = (az, el, r) => V(r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az));
const P_OBS = { az: 0, el: 7 * deg, r: 40, tgt: [0, 0, 0], fov: 31 };
const usePose = P => look(sph(P.az, P.el, P.r), V(...P.tgt), 175, P.fov);
const blend = (A, B, k) => ({ az: mix(A.az, B.az, k), el: mix(A.el, B.el, k), r: mix(A.r, B.r, k), fov: mix(A.fov, B.fov, k), tgt: A.tgt.map((v, i) => mix(v, B.tgt[i], k)) });
const OBS_POS = sph(P_OBS.az, P_OBS.el, P_OBS.r);

// backward rays from the opening camera, down the middle column (plane x = 0), to find the true paths
usePose(P_OBS);
const rayDir = ndcY => V(0, ndcY, .5).unproject(cam).sub(cam.position).normalize();
const back = ndcY => integ(OBS_POS.toArray(), rayDir(ndcY).toArray());
let top = null, bot = null;
for (let py = 60; py < 1400; py += 2) { const ny = 1 - 2 * py / H, R = back(ny); if (!R.hit || R.hit.p[2] >= 0) continue;
  if (R.hit.fromAbove && R.hit.n === 0 && (!top || Math.abs(R.hit.r - 6.5) < Math.abs(top.R.hit.r - 6.5))) top = { ny, py, R };
  if (!R.hit.fromAbove && (!bot || Math.abs(R.hit.r - 5) < Math.abs(bot.R.hit.r - 5))) bot = { ny, py, R }; }
// top edge of the shadow on that column, then a ray just outside it that loops before reaching the disc
const cy = (V(0, 0, 0).project(cam)).y; let lo = cy, hi = cy + .5;   // lo captured, hi escapes
for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (back(m).captured) lo = m; else hi = m; }
const edgeNdc = hi; let loop = null;
for (let i = 0; i < 160 && !loop; i++) { const d = 3e-3 * .86 ** i, R = back(edgeNdc + d); if (R.hit && R.sweep >= 5 * PI && R.sweep < 7 * PI) loop = { d, R }; }
const edgeDir = rayDir(edgeNdc), EDGE_PT = OBS_POS.clone().add(edgeDir.clone().multiplyScalar(-OBS_POS.dot(edgeDir)));   // shadow rim, seen from the opening camera
const rev = R => mkPath(R.pts.slice().reverse());
const P1 = rev(top.R), P2 = rev(bot.R), P3 = rev(loop.R);
const P4 = mkPath(integ([0, 0, -4.2], [0, .45, .89], { stopDisc: false, rIn: .6 }).pts);      // falls in: b = 1.89 < 2.6; followed a little past the horizon so it is seen crossing
const sCross4 = firstS(P4, i => Math.hypot(...P4.pts[i]) < 1);
// opening beam: passes the hole in the plane facing the camera (z = 0), impact parameter 3.3 r_s (just outside the shadow), so its bend is seen side-on
const PB = mkPath(integ([-10, 3.3, 0], [1, 0, 0], { stopDisc: false, maxLen: 26, rMax: 60 }).pts);
const FAN_B = [-5.8, -4.6, -3.6, -2.9, -2.3, -1.6, -.8, .8, 1.6, 2.3, 2.9, 3.6, 4.6, 5.8];
const FAN = FAN_B.map(b => { const R = integ([0, b, -15], [0, 0, 1], { stopDisc: false, maxLen: 34, rMax: 40 }); return { b, captured: R.captured, P: mkPath(R.pts) }; });
const E1 = V(...P1.pts[0]), D1 = V(...P1.pts[Math.min(8, P1.pts.length - 1)]).sub(E1).normalize();
const GHOST = mkPath(Array.from({ length: 400 }, (_, i) => E1.clone().addScaledVector(D1, i * .04).toArray()));
const sTop1 = firstS(P1, i => P1.pts[i][2] >= 0);                     // right above the hole

const sBot2 = firstS(P2, i => P2.pts[i][2] >= 0);                     // right under the hole
const r3 = i => Math.hypot(...P3.pts[i]);
const sA3 = firstS(P3, i => r3(i) < 2.2), iA3 = P3.s.indexOf(sA3), a0 = P3.ang[iA3];
const sL1 = firstS(P3, i => P3.ang[i] >= a0 + TAU), sL2 = firstS(P3, i => P3.ang[i] >= a0 + 2 * TAU), sEsc = firstS(P3, i => r3(i) > 7, sL2);
const LOOPS = (P3.ang.at(-1) - a0) / TAU;

// ---------- the shader: black hole (mode 0), galaxy lens (1), eclipse (2) ----------
const U = { uCamPos: { value: V(0, 0, 0) }, uInvPV: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(W, H) },
  uT: { value: 0 }, uDur: { value: DUR }, uLoopW: { value: 0 }, uMode: { value: 0 },
  uHumpTop: { value: 0 }, uHumpBot: { value: 0 }, uFront: { value: 1 }, uRing: { value: 0 }, uRing2: { value: 0 }, uFlare: { value: 0 },
  uThE: { value: 0 }, uGZoom: { value: 1 }, uGPan: { value: new THREE.Vector2() }, uSrc: { value: new THREE.Vector2(...LENS.src) },
  uEZoom: { value: 1 }, uEZoomK: { value: 0 }, uEPan: { value: new THREE.Vector2() }, uMoonX: { value: .4 }, uSky: { value: 1 }, uStars: { value: 0 }, uShift: { value: 0 },
  uDefl: { value: SUN.limbDeflArcsec / SUN.radiusArcsec } };
const FRAG = /* glsl */`
uniform vec3 uCamPos; uniform mat4 uInvPV; uniform vec2 uRes;
uniform float uT, uDur, uLoopW, uMode, uHumpTop, uHumpBot, uFront, uRing, uRing2, uFlare;
uniform float uThE, uGZoom; uniform vec2 uGPan, uSrc;
uniform float uEZoom, uEZoomK, uMoonX, uSky, uStars, uShift, uDefl; uniform vec2 uEPan;
float hash13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s; }

// gas pattern: Keplerian shear (angular speed ~ r^-1.5), long streaks, hot clumps
float pattern(float r, float ang, float t){
  float a = ang - 4.2*pow(r, -1.5)*t; vec2 c = vec2(cos(a), sin(a)); float lr = log(r);
  float big = fbm(vec3(c*1.7, lr*3.6));
  float fine = fbm(vec3(c*3.4, lr*15.) + 7.3);
  float lanes = .55 + .45*sin(lr*40. + big*7.);
  float hot = smoothstep(.6, .8, fbm(vec3(c*2.6, lr*6.5) + 3.1));
  return .22 + 1.6*big*big + 1.0*fine*lanes + uFlare*hot*2.4;
}
vec4 disc(vec3 q, vec3 vd, int n, bool fromAbove){
  float r = length(q.xz), ang = atan(q.z, q.x);
  float edge = smoothstep(2.95, 3.3, r)*(1. - smoothstep(8.0, 10.4, r));
  float f = pow(3.2/r, 2.3);
  float pat = pattern(r, ang, uT); if (uLoopW > 0.) pat = mix(pat, pattern(r, ang, uT - uDur), uLoopW);
  vec3 u = normalize(vec3(-q.z, 0., q.x));                 // gas moves toward increasing angle
  float beta = sqrt(.5/(r - 1.)), gam = inversesqrt(1. - beta*beta);
  float g = sqrt(1. - 1./r)/(gam*(1. - beta*dot(u, -vd)));  // Doppler + gravitational shift, photon heads along -vd
  float I = f*pat*pow(g, 3.)*1.5;
  float far = smoothstep(.5, -1.5, q.z), boost = 1.;
  if (n == 0 && fromAbove) boost += uHumpTop*far*1.6;
  if (!fromAbove && n <= 1) boost += uHumpBot*far*2.2;
  if (n == 0) boost *= mix(1., uFront, 1. - far);
  if (n >= 1) boost *= 1. + uRing*1.5 + uRing2*float(n - 1)*1.5;   // light that went round the hole: nested rings
  float heat = clamp(f*g*.85, 0., 1.4);
  vec3 col = mix(vec3(1., .34, .07), vec3(1., .82, .55), clamp(heat, 0., 1.)) + vec3(.2, .25, .35)*max(heat - 1., 0.);
  return vec4(col*I*boost, edge*.97);
}
vec3 sky(vec3 d){
  float neb = fbm(d*2.2 + 5.), neb2 = fbm(d*5.5 + 11.);
  float band = exp(-pow(dot(d, normalize(vec3(.35, .9, .25)))*2.6, 2.));
  vec3 c = vec3(.007, .009, .022) + vec3(.02, .032, .08)*neb*neb*2. + vec3(.07, .04, .08)*band*neb2*neb2*1.6;
  vec3 p = d*240.; vec3 id = floor(p); vec3 f = fract(p) - .5; float h = hash13(id);
  if (h > .962){ vec3 o = vec3(hash13(id + .31), hash13(id + .57), hash13(id + .83)) - .5; float dd = length(f - o*.5);
    float b = pow((h - .962)/.038, 3.)*7. + .35; vec3 sc = mix(vec3(1., .8, .6), vec3(.7, .85, 1.), hash13(id + .11));
    c += sc*b*exp(-dd*dd*55.); }
  return c;
}
vec3 traceBH(vec3 ro, vec3 rd){
  vec3 p = ro, v = rd; vec3 L = cross(p, v); float k = -1.5*dot(L, L);
  vec3 col = vec3(0.); float Tr = 1.; int n = 0; float r = length(p); vec3 a = k*p/pow(r, 5.); bool esc = false;
  for (int i = 0; i < 460; i++){
    float dt = clamp(.045*r*clamp(r - 1., .25, 1.), .01, 1.6);
    vec3 np = p + v*dt + .5*a*dt*dt; float nr = length(np); vec3 na = k*np/pow(nr, 5.);
    v += .5*(a + na)*dt;
    if (p.y*np.y < 0.){ float f = p.y/(p.y - np.y); vec3 q = mix(p, np, f); float qr = length(q.xz);
      if (qr > 2.9 && qr < 10.5){ vec4 e = disc(q, normalize(v), n, p.y > 0.); col += Tr*e.rgb*e.a; Tr *= 1. - e.a; }
      n++; }
    p = np; r = nr; a = na;
    if (r < 1.) { Tr = 0.; break; }
    if (Tr < .01) break;
    if (r > 70. && dot(p, v) > 0.) { esc = true; break; }
  }
  if (esc) col += Tr*sky(normalize(v));
  return col;
}
// ----- galaxy cluster lens -----
vec3 member(vec2 th, vec2 c, float b, float rc, float e, float an){ vec2 d = th - c; d = mat2(cos(an), -sin(an), sin(an), cos(an))*d; d.y /= e;
  float r = length(d); return vec3(1., .78, .45)*(b/pow(1. + (r/rc)*(r/rc), 1.25) + b*.16*exp(-r/(rc*9.))); }
vec3 galaxy(vec2 pc){
  vec2 th = (pc - vec2(540., 785.))*vec2(1., -1.)/(900.*uGZoom) + uGPan;
  float rr = max(length(th), 1e-4); vec2 be = th - uThE*th/rr;
  vec3 col = vec3(.008, .01, .022) + vec3(.012, .016, .04)*fbm(vec3(th*6., 2.));
  for (int k = 0; k < 2; k++){ float sc = k == 0 ? 8. : 21.; vec2 gg = be*sc + float(k)*17.; vec2 id = floor(gg); vec2 f = fract(gg) - .5;
    float h = hash13(vec3(id, float(k)));
    if (h > .42){ vec2 o = vec2(hash13(vec3(id, 3.)), hash13(vec3(id, 5.))) - .5; vec2 d = f - o*.5; float an = h*40.;
      d = mat2(cos(an), -sin(an), sin(an), cos(an))*d; d.y /= .3 + .6*hash13(vec3(id, 7.));
      float sz = (.02 + .045*hash13(vec3(id, 9.)))*(k == 0 ? 1. : .75);
      float I = exp(-length(d)/sz*2.)*(.4 + 1.2*hash13(vec3(id, 11.)));
      col += mix(vec3(.45, .62, 1.), vec3(1., .72, .42), hash13(vec3(id, 13.)))*I*.35; } }
  vec2 s = be - uSrc; s = mat2(cos(.7), -sin(.7), sin(.7), cos(.7))*s; s.y /= .6;
  float sr = length(s)/.03, an = atan(s.y, s.x);
  float arms = pow(.5 + .5*cos(2.*an - 6.*log(sr + .05)), 2.);
  float knots = smoothstep(.55, .8, fbm(vec3(s*110., 1.)));
  float src = exp(-sr*1.3)*(.3 + 1.2*arms*smoothstep(.05, .6, sr) + 1.4*knots*arms);
  col += vec3(.32, .58, 1.)*src*.9 + vec3(1., .92, .85)*exp(-sr*sr*20.)*.6;
  col += member(th, vec2(0.), 2.6, .007, .8, .5);
  col += member(th, vec2(.30, .44), .9, .005, .7, 1.1) + member(th, vec2(-.36, .26), .7, .004, .85, 2.)
       + member(th, vec2(.24, -.40), .8, .005, .6, .3) + member(th, vec2(-.29, -.37), .6, .004, .9, 0.)
       + member(th, vec2(.47, -.08), .5, .004, .75, 1.7) + member(th, vec2(-.52, .02), .55, .004, .7, 2.6)
       + member(th, vec2(.08, .62), .45, .004, .8, .9);
  col += vec3(.06, .045, .025)*exp(-length(th)/.35);    // light between the cluster galaxies
  return col;
}
// ----- total eclipse, 1919 -----
vec3 starE(int i){ if (i == 0) return vec3(.55, 1.4, 1.3); if (i == 1) return vec3(-1.9, 1.1, .8); if (i == 2) return vec3(2.1, -.6, .9);
  if (i == 3) return vec3(-1.2, -1.9, .7); if (i == 4) return vec3(1.5, 2.7, .6); if (i == 5) return vec3(-2.0, -.5, .5); return vec3(.9, -2.1, .6); }
vec3 eclipse(vec2 pc){
  float S = 230.*uEZoom; vec2 th = (pc - vec2(540., 800.))*vec2(1., -1.)/S + uEPan;
  float r = length(th), ang = atan(th.y, th.x);
  vec3 col = mix(vec3(.014, .02, .045), vec3(.12, .2, .38), uSky);
  float st = fbm(vec3(cos(ang)*2.4, sin(ang)*2.4, log(max(r, 1.))*.9));
  float stream = .3 + 1.5*st*st + .6*pow(abs(cos(ang - .3)), 8.);
  float fineS = fbm(vec3(ang*260., log(max(r, 1.))*6., 4.));          // fine coronal rays, seen in the push-in
  stream *= mix(1., .25 + 1.6*fineS*fineS, uEZoomK);
  col += vec3(.92, .94, 1.)*pow(max(r, 1.), -3.6)*stream*1.6*(1. - .75*uSky)*mix(1., .45, uEZoomK);
  float sun = 1. - smoothstep(.997, 1.003, r), limb = sqrt(max(0., 1. - r*r));
  vec2 m = th - vec2(uMoonX, .3*uMoonX); float moon = 1. - smoothstep(1.026, 1.034, length(m));
  float chrom = exp(-pow((r - 1.006)/.007, 2.));
  col += (vec3(1., .95, .85)*14.*(.4 + .6*limb)*sun + vec3(1., .3, .45)*chrom*2.5)*(1. - moon);
  col = mix(col, vec3(.002, .002, .004) + vec3(.003, .003, .005)*fbm(vec3(m*4., 1.)), moon);
  for (int i = 0; i < 7; i++){ vec3 sv = starE(i); vec2 sp = sv.xy; float rs = length(sp);
    vec2 ob = sp + sp/rs*(uDefl/rs)*uShift;               // seen pushed away from the Sun by 1.75"/distance
    vec2 px = vec2(540., 800.) + (ob - uEPan)*S*vec2(1., -1.); float d = length(pc - px);
    col += vec3(.85, .9, 1.)*uStars*sv.z*(exp(-d*d/14.)*5. + exp(-d/10.)*.35); }
  return col;
}
void main(){
  vec2 pc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); vec3 col;
  if (uMode < .5){ vec2 ndc = gl_FragCoord.xy/uRes*2. - 1.; vec4 w = uInvPV*vec4(ndc, 1., 1.); col = traceBH(uCamPos, normalize(w.xyz/w.w - uCamPos)); }
  else if (uMode < 1.5) col = galaxy(pc); else col = eclipse(pc);
  gl_FragColor = vec4(col, 1.);
}`;
const scene = new THREE.Scene();
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false,
  vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG }));
quad.frustumCulled = false; quad.renderOrder = -10; scene.add(quad);
const horizon = new THREE.Mesh(new THREE.SphereGeometry(BH.horizon, 48, 24), new THREE.MeshBasicMaterial({ color: 0x000000, colorWrite: false }));   // depth only: hides sparks that pass behind the hole
scene.add(horizon);

// ---------- sparks and their trails (gold = light from the disc, all through the video) ----------
const GOLD = new THREE.Color(1.0, .72, .36);
function mkTrail(P, size = 9, col = GOLD) {
  const g = new THREE.BufferGeometry(), A = new Float32Array(P.pts.length);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.pts.flat()), 3)); g.setAttribute('alpha', new THREE.BufferAttribute(A, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uCol: { value: col.clone() }, uSize: { value: size } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float alpha; varying float vA; uniform float uSize; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_PointSize = uSize; }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float k = exp(-dot(d, d)*20.); if (vA*k < .002) discard; gl_FragColor = vec4(uCol*k*vA, 1.); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.visible = false; scene.add(o); return { P, o, A, g };
}
function setTrail(tr, head, a, { tail = 0, decay = 1e9, dash = 0, rFade = false, rOut = 0 } = {}) {
  if (a <= .002) { tr.o.visible = false; return; } tr.o.visible = true;
  const S = tr.P.s; for (let i = 0; i < S.length; i++) { const s = S[i]; let v = 0;
    if (s <= head && s >= tail) { v = a * Math.exp(-(head - s) / decay) * ss(tail, tail + .4, s); if (dash && Math.floor(s / dash) % 2) v = 0;
      if (rFade) v *= clamp((Math.hypot(...tr.P.pts[i]) - .6) / .5);
      if (rOut) v *= clamp((rOut - Math.hypot(...tr.P.pts[i])) / 3); }      // only near the hole, where the paths are curved
    tr.A[i] = v; }
  tr.g.attributes.alpha.needsUpdate = true;
}
function mkSpark() { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: new THREE.Color(4, 3.1, 1.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false }));
  s.visible = false; scene.add(s); return s; }
const setSpark = (sp, pos, a, px = 70) => { if (a <= .002) { sp.visible = false; return; } sp.visible = true; sp.position.copy(pos); sp.material.opacity = clamp(a);
  sp.scale.setScalar(px / (cam.projectionMatrix.elements[5] * H / 2)); };
const tr1 = mkTrail(P1), tr2 = mkTrail(P2), tr3 = mkTrail(P3), tr4 = mkTrail(P4), trG = mkTrail(GHOST, 8, new THREE.Color(.55, .75, 1));
const trF = FAN.map(f => mkTrail(f.P, 8));
const sp1 = mkSpark(), sp2 = mkSpark(), sp3 = mkSpark(), sp4 = mkSpark(), spF = FAN.map(() => mkSpark());

// ---------- curved-space grid in the beam's plane (x = 0), pulled in toward the hole ----------
const GR = { step: 1.3, n: 10, seg: 160, pull: .6, a: 3 };
const gridBase = []; { const L = GR.n * GR.step; for (let i = -GR.n; i <= GR.n; i++) { const c = i * GR.step;
  for (let j = 0; j < GR.seg; j++) { const u0 = -L + 2 * L * j / GR.seg, u1 = -L + 2 * L * (j + 1) / GR.seg; gridBase.push([c, u0], [c, u1], [u0, c], [u1, c]); } } }
const gridGeo = new THREE.BufferGeometry(), gPos = new Float32Array(gridBase.length * 3), gCol = new Float32Array(gridBase.length * 3);
gridGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3)); gridGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
grid.frustumCulled = false; scene.add(grid);
const gridR = r => r - GR.pull * r / (1 + (r / GR.a) ** 2);                // shrinks distances near the hole, never folds (slope >= 0.4)
function setGrid(a, sag, pulseR) {
  if (a <= .002) { grid.visible = false; return; } grid.visible = true;
  for (let i = 0; i < gridBase.length; i++) { const [y, z] = gridBase[i], r = Math.hypot(y, z) || 1e-6, k = mix(1, gridR(r) / r, sag);
    gPos[3 * i] = 0; gPos[3 * i + 1] = y * k; gPos[3 * i + 2] = z * k;
    const e = Math.exp(-((r / 12) ** 4)) * a * (1 + 2.5 * Math.exp(-(((r - pulseR) / .9) ** 2)));
    gCol[3 * i] = .1 * e; gCol[3 * i + 1] = .26 * e; gCol[3 * i + 2] = .62 * e; }
  gridGeo.attributes.position.needsUpdate = true; gridGeo.attributes.color.needsUpdate = true;
}

// ---------- time curves ----------
const lin = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K.at(-1)[1]; };
const win = (t, a, b, fi = .35, fo = .35) => ss(a, a + fi, t) * (1 - ss(b - fo, b, t));
const mode = t => (t >= T.galaxies && t < T.now) ? 1 : (t >= T.y1919 && t < T.so) ? 2 : 0;
const s1 = t => t < T.and ? lin([[T.tries, 0], [T.curved, .3 * sTop1], [T.hole5, sTop1], [T.us, sTop1 + 10]], t)
                          : lin([[T.and, sTop1 - 4], [T.top, sTop1], [T.finally, sTop1 + 4], [T.reaches + .2, sTop1 + 12], [T.humpEnd, P1.L - 6]], t);   // lands in the hump on "hump"
const s2 = t => lin([[T.takes, 0], [T.below - .7, sBot2], [T.second, sBot2 + 5]], t);
const s3 = t => lin([[T.circles, Math.max(0, sA3 - 3)], [T.circles + .45, sA3], [T.several, sL1], [T.before, sL2], [T.escaping + .5, sEsc]], t);
const s4 = t => lin([[T.closer2, 0], [T.crosses + .2, sCross4], [T.stays + .1, P4.L]], t);
const sFan = t => lin([[T.that, 3], [T.bending3 + .15, 15], [T.dark, 22]], t);       // heads pass the hole on "bending"; stop before the long exit legs of the strongest-bent rays
const aFan = t => (t >= T.that && t < T.and ? win(t, T.that, T.dark + .02, .3, .3) : 0);    // about 1 s fully visible, gone on "dark", before the camera swings
const sB = t => lin([[T.bend - .3, 0], [T.hot + .1, 24]], t);                       // opening beam
const gasPhase = t => t + 4 * ss(T.hot, T.hump, t);                                   // gas streams faster on "hot gas spin"; only grows
const ghostLen = t => 15 * ss(T.straight, T.straight + .9, t);
const sag = t => ss(T.bends, T.bends + .9, t);
const thetaE = t => LENS.thetaE * ss(T.lens, T.lens + .85, t);
const eZoom = t => Math.exp(Math.log(SUN.zoom) * (ss(T.eddington, T.sun + .25, t) - ss(T.tiny, T.so - .1, t)));   // on "tiny" pull all the way back to the whole eclipse: the shift shrinks to a fraction of a pixel
const eScale = t => 230 * eZoom(t) * (1 + .04 * ss(T.y1919, T.eddington, t));      // px per solar radius, shader and overlay alike
const eShift = t => ss(T.bending2, T.bending2 + .6, t);
const P_BEHIND = { az: -150 * deg, el: 13 * deg, r: 15, tgt: E1.toArray(), fov: 46 };
const P_SIDE = { az: -90 * deg, el: 5 * deg, r: 34, tgt: [0, 1.5, -.5], fov: 40 };
const P_LOOP = { az: -90 * deg, el: 3 * deg, r: 14, tgt: [0, .2, .6], fov: 50 };
const P_RING = { ...P_OBS, fov: 9, tgt: [EDGE_PT.x, EDGE_PT.y + 1.2, EDGE_PT.z] };
const P_HOR = { az: -90 * deg, el: 24 * deg, r: 13, tgt: [0, 0, 0], fov: 45 };   // high enough that the near disc passes below the horizon circle
const P_FAN = { az: -90 * deg, el: 3 * deg, r: 26, tgt: [0, 0, 0], fov: 40 };
const P_GAS = { az: 30 * deg, el: 22 * deg, r: 17, tgt: [1.5, 0, 2.5], fov: 40 };  // close on the near disc: the gas streams past
const P_HUMP = { ...P_OBS, r: 30, tgt: [0, 1.8, 0] };
const P_PUSH = { az: -100 * deg, el: 8 * deg, r: 20, tgt: [0, 1.2, -3.5], fov: 40 };
const P_CURV = { az: -65 * deg, el: 16 * deg, r: 30, tgt: [0, 1.5, -.5], fov: 40 };
const P_END = { az: -60 * deg, el: 6 * deg, r: 30, tgt: [0, 1.5, -.5], fov: 40 };   // last beam: side-on enough to see the bend, short swing to the opening pose
// "far side of the disc": the camera rises, the hump opens out into the bright far half of the flat disc; on "hidden" it sinks back
const humpPose = t => { const k = ss(T.far1, T.disc2 + .25, t);
  return { ...P_HUMP, el: P_HUMP.el + 30 * deg * k, r: P_HUMP.r - 1.5 * ss(T.hump, T.hidden, t) - 3 * k, tgt: [0, 1.8 - 1.5 * k, -2 * k] }; };
function pose(t) {
  if (t < T.galaxies) {
    if (t < T.hot) return { ...P_OBS, r: 40 - .8 * ss(0, T.hot, t) };
    if (t < T.hump) { const k = ss(T.hot, T.hump, t); return { ...P_GAS, az: P_GAS.az - 10 * deg * k, r: P_GAS.r - 1.5 * k }; }
    if (t < T.hidden) return humpPose(t);
    return blend(humpPose(T.hidden), { ...P_OBS, r: 37 }, ss(T.hidden, T.hidden + 1.2, t)); }
  if (t < T.now) return { ...P_OBS, r: 38 };
  if (t < T.einstein) return blend({ ...P_OBS, r: 38 }, P_BEHIND, ss(T.now, T.over1 - .1, t));
  if (t < T.second) { let P = blend(P_BEHIND, P_SIDE, ss(T.einstein, T.einstein + 1.3, t));
    P = blend(P, P_PUSH, ss(T.tries, T.tries + .8, t)); P = blend(P, P_CURV, ss(T.curved, T.curved + 1, t)); P.r -= 2 * ss(T.curved + 1, T.second, t);
    P.tgt = [P.tgt[0], P.tgt[1], P.tgt[2] + 2.5 * ss(T.toward, T.us + .3, t) - 2.5 * ss(T.light2, T.takes + .3, t)]; return P; }
  if (t < T.y1919) return { ...P_OBS };          // fixed, so the second spark sits exactly on the lower-hump pixel
  if (t < T.so) return { ...P_OBS };
  if (t < T.circles) return blend(P_OBS, { ...P_OBS, r: 26, fov: 24, tgt: [EDGE_PT.x, EDGE_PT.y + 1.5, EDGE_PT.z] }, ss(T.closer, T.closer + .75, t));
  if (t < T.thin) return { ...P_LOOP, r: 14 - 1.2 * ss(T.circles, T.thin, t) };
  if (t < T.closer2) { const k = ss(T.thin, T.closer2, t); return { ...P_RING, fov: 9 - 1.5 * k, tgt: [EDGE_PT.x - .25 + .5 * k, EDGE_PT.y + 1.2 - .2 * k, EDGE_PT.z] }; }
  if (t < T.dark) { const P = blend(P_HOR, P_FAN, ss(T.that, T.that + .7, t)); P.r -= .8 * ss(T.closer2, T.that, t); return P; }
  if (t < T.and) { const P = blend({ ...P_FAN, r: P_FAN.r - .8 }, { ...P_OBS, fov: 22 }, ss(T.dark + .1, T.dark + 1.1, t)); P.r -= 1 * ss(T.dark + 1, T.and, t); return P; }
  const k = ss(T.top, T.spark - .1, t), P = blend(P_END, P_OBS, k); P.r -= 1.2 * (1 - ss(T.and, T.top, t)) * (1 - k);
  // the camera leans toward the spark while it flies over the top and toward us, so it never leaves the frame
  const w = .55 * ss(T.top - .3, T.top + .4, t) * (1 - ss(T.reaches, T.spark - .1, t));
  if (w > 0) { const sp = posAt(P1, s1(t)); P.tgt = P.tgt.map((v, i) => mix(v, sp.getComponent(i), w)); }
  return P;
}

// ---------- run ----------
const C = new THREE.Color(), tmp = new THREE.Matrix4();
// same formula as the shader: seen position = true position pushed away from the Sun by (deflection / distance) * shift
const eclStarPx = (t, shifted) => { const z = eZoom(t), S = eScale(t), [sx, sy] = SUN.star, rs = Math.hypot(sx, sy), k = shifted ? (U.uDefl.value / rs) * eShift(t) / rs : 0,
  ox = sx + sx * k, oy = sy + sy * k, px = sx * (1 - 1 / z), py = sy * (1 - 1 / z); return [540 + (ox - px) * S, 800 - (oy - py) * S]; };
const trB = mkTrail(PB), spB = mkSpark();
run({
  duration: DUR,
  shots: [['open: black hole, a beam bends past it', 0], ['close on the streaming gas', T.hot], ['hump above brightens', T.hump], ['galaxy cluster lens', T.galaxies], ['fly behind the hole', T.now], ['side view: grid and beam', T.einstein],
    ['second hump below', T.second], ['1919 eclipse', T.y1919], ['dive to the shadow edge', T.so], ['light loops twice', T.circles], ['thin faint rings', T.thin],
    ['event horizon: light falls in', T.closer2], ['fan of rays', T.that], ['shadow bigger than the hole', T.dark], ['last beam over the top', T.and], ['spark in the hump = opening', T.finally]],
  events: [[.1, 'rumble', 'black hole hum'], [T.bend, 'shimmer', 'beam bends past the hole'], [T.hot, 'whoosh', 'close on the hot gas'], [T.hump, 'chime', 'hump brightens'], [T.far1, 'whoosh', 'rise over the far side of the disc'],[T.tries, 'whoosh', 'push in on the beam'],
    [T.galaxies, 'whoosh', 'cut to galaxy lens'], [T.lens, 'shimmer', 'galaxy light bends into arcs'], [T.spot, 'whoosh', 'push in on the arc'],
    [T.now, 'whoosh', 'fly behind the hole'], [T.beam, 'pop', 'spark leaves the far disc'], [T.einstein, 'whoosh', 'swing to side view'], [T.bends, 'rumble', 'grid pulls in'],
    [T.straight, 'tick', 'straight line'], [T.curved, 'rise', 'beam follows curved space'], [T.light2, 'pop', 'second spark under the disc'], [T.second, 'chime', 'second hump'],
    [T.y1919, 'whoosh', 'cut to eclipse'], [T.eclipse, 'thud', 'totality'], [T.eddington, 'whoosh', 'push in on the star'], [T.bending2, 'tick', 'star shifts'],
    [T.so, 'whoosh', 'back to the black hole'], [T.closer, 'whoosh', 'dive'], [T.circles, 'whoosh', 'light loops'], [T.thin, 'shimmer', 'rings'],
    [T.crosses, 'thud', 'light falls in'], [T.that, 'whoosh', 'fan of rays'], [T.dark, 'rumble', 'shadow'], [T.and, 'whoosh', 'last beam'], [T.humpEnd, 'chime', 'spark in the hump']],
  draw3D: t => {
    const m = mode(t); usePose(pose(t));
    U.uMode.value = m; U.uT.value = gasPhase(t); U.uDur.value = gasPhase(DUR); U.uLoopW.value = ss(DUR - 3, DUR, t);
    U.uCamPos.value.copy(cam.position); U.uInvPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    U.uFlare.value = ss(T.hot, T.hot + .6, t) * (1 - ss(END, DUR - .2, t));
    U.uHumpTop.value = (t < T.galaxies ? 1.7 * ss(T.hump, T.hump + .4, t) : 0) + .35 * ss(T.humpEnd - .2, T.humpEnd + .3, t) * (1 - ss(T.humpEnd + .6, END + 1.8, t));
    U.uFront.value = 1 - .6 * (t < T.galaxies ? ss(T.hidden, T.hidden + .6, t) : (t >= T.second && t < T.y1919) ? 1 : 0);
    U.uHumpBot.value = (t >= T.second && t < T.y1919) ? 1.3 * ss(T.hump2, T.hump2 + .35, t) : 0;
    // opening beam: bends past the hole on "bend"
    const aB = m === 0 && t < T.galaxies ? win(t, T.bend - .3, T.hot, .2, .05) : 0;
    setSpark(spB, posAt(PB, sB(t)), aB); setTrail(trB, sB(t), .95 * aB, { decay: 16 });
    U.uRing.value = .9 * win(t, T.bend, T.hot, .25, .8) + (t >= T.thin && t < T.closer2 ? ss(T.thin, T.thin + .3, t) * 1.2 : 0);
    U.uRing2.value = t >= T.thin && t < T.closer2 ? ss(T.faint, T.faint + .3, t) * 2 : 0;
    U.uThE.value = thetaE(t); const gz = (1 + .08 * ss(T.galaxies, T.lens, t)) * mix(1, 2.1, ss(T.spot, T.spot + .9, t)) * (1 + .06 * ss(T.spot + .9, T.now, t));
    U.uGZoom.value = gz; const ad = V(...LENS.src, 0).normalize(); U.uGPan.value.set(ad.x, ad.y).multiplyScalar(LENS.thetaE * .9 * ss(T.spot, T.spot + .9, t));
    const ez = eZoom(t); U.uEZoom.value = eScale(t) / 230; U.uEPan.value.set(...SUN.star).multiplyScalar(1 - 1 / ez);
    U.uMoonX.value = lin([[T.y1919, .42], [T.eclipse, .28], [T.eclipse + .65, 0]], t); U.uSky.value = 1 - ss(T.eclipse, T.eclipse + .65, t);
    U.uStars.value = ss(T.eclipse, T.eclipse + .6, t); U.uShift.value = eShift(t);
    bloom.strength = m === 2 ? .22 : m === 1 ? .45 : .42; bloom.radius = .25; bloom.threshold = .8;
    U.uEZoomK.value = ss(T.eddington, T.sun + .25, t) * (1 - ss(T.tiny, T.so - .1, t));
    const bh = m === 0, inHor = t >= T.closer2 && t < T.that; horizon.visible = bh && !inHor;   // horizon shot: the spark is seen going through, then fades
    // main beam: at the end it melts into the hump (no flash), so the last frame is the first
    const a1 = bh ? (t < T.and ? win(t, T.beam, T.second, .4, .05) : win(t, T.and, DUR, .3, .01) * (1 - ss(T.humpEnd + .3, END + 1.4, t))) : 0;   // sits in the hump on "hump", then melts away softly
    const f1 = t >= T.and ? 1 + .25 * ss(T.humpEnd - .25, T.humpEnd + .15, t) : 1 + .6 * Math.sin(TAU * 2 * t) * (t < T.tries ? 1 : 0);
    setSpark(sp1, posAt(P1, s1(t)), a1, 70 * f1);
    setTrail(tr1, s1(t), bh ? (t < T.and ? .55 * win(t, T.tries, T.second, .3, .05) : .55 * win(t, T.and, T.reaches + .3, .5, .5)) : 0, { decay: t < T.and ? 60 : 40 });
    setTrail(trG, ghostLen(t), bh ? .5 * win(t, T.straight, T.light2, .3, .5) : 0, { dash: .5 });
    setGrid(bh && t >= T.gravity && t < T.second ? win(t, T.gravity, T.second, .5, .05) : 0, sag(t), (t - T.time) * 6 - 2);
    // second beam, under the far side
    const a2 = bh && t >= T.light2 && t < T.y1919 ? ss(T.light2, T.light2 + .4, t) : 0, inObs = t >= T.second;
    setSpark(sp2, posAt(P2, inObs ? P2.L - 6 : s2(t)), a2 * (inObs ? 1 - .75 * ss(T.hump2, T.hump2 + .5, t) - .25 * ss(T.y1919 - .3, T.y1919, t) : 1), inObs ? 70 * (1 + .3 * ss(T.second, T.second + .3, t)) : 70);
    setTrail(tr2, s2(t), bh && !inObs ? .55 * a2 : 0, { decay: 60 });
    // looping light, light that falls in, the fan
    const a3 = bh && t >= T.circles && t < T.thin ? ss(T.circles, T.circles + .12, t) * (1 - ss(T.escaping + .45, T.thin, t)) : 0;
    setSpark(sp3, posAt(P3, s3(t)), a3); setTrail(tr3, s3(t), .6 * (bh && t >= T.circles && t < T.thin ? 1 : 0) * ss(T.circles, T.circles + .12, t), { decay: 14 });
    const r4 = posAt(P4, s4(t)).length(), a4 = bh && inHor ? ss(T.closer2, T.closer2 + .4, t) * clamp((r4 - .6) / .4) : 0;
    setSpark(sp4, posAt(P4, s4(t)), a4); setTrail(tr4, s4(t), bh && inHor ? .55 * ss(T.closer2, T.closer2 + .4, t) * (1 - ss(T.inside, T.that, t)) : 0, { decay: 12, rFade: true });
    const aF = bh ? aFan(t) : 0, hF = sFan(t);
    trF.forEach((tr, i) => { setTrail(tr, hF, aF, { decay: 30, rFade: true, rOut: 7.5 });
      const hp = posAt(tr.P, hF), hr = hp.length(), [hx, hy] = proj(hp.x, hp.y, hp.z);
      const edge = clamp((Math.min(hx, W - hx) - 60) / 140) * clamp((Math.min(hy, H - hy) - 160) / 140);   // no spark sitting on the frame edge
      setSpark(spF[i], hp, aF * clamp((hr - 1.4) / .8) * clamp((7.5 - hr) / 3) * edge, 40); });   // fades before the horizon sphere could clip the glow
    return scene;
  },
  overlay: t => {
    const m = mode(t);
    if (m === 2) { const [x, y] = eclStarPx(t, true), [gx, gy] = eclStarPx(t, false);
      circle(x, y, 46, '#ffe9b0', win(t, T.eclipse + .3, T.so, .3, .15), 5);                 // the star, marked beside the Sun from totality on
      circle(gx, gy, 30, '#ffffff', win(t, T.bending2, T.so, .2, .15), 4, [8, 7]); return; }   // where it would be without the bending
    if (m !== 0) return;
    const [ox, oy] = proj(0, 0, 0), rt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), hr = Math.hypot(...proj(rt.x, rt.y, rt.z).map((v, i) => v - [ox, oy][i]));
    // the horizon itself, in the side view and again inside the shadow
    const aH = win(t, T.event, T.that, .35, .15) * (t < T.dark ? 1 : 0) + win(t, T.hole7, T.and, .3, .25) * (t >= T.dark ? 1 : 0);
    circle(ox, oy, hr, '#ffffff', aH, 4, [12, 10]);
    if (t >= T.dark && t < T.and) { const [ex, ey] = proj(EDGE_PT.x, EDGE_PT.y, EDGE_PT.z), sr = Math.hypot(ex - ox, ey - oy);
      circle(ox, oy, sr, '#9fd3ff', win(t, T.shadowW - .2, T.and, .3, .25), 4); }
  },
  selfCheck: () => {
    const out = [], ratio = BH.shadow / BH.horizon;
    if (!(ratio >= 2 && ratio <= 2.7)) out.push(`shadow/horizon ${ratio.toFixed(2)} outside 2..2.7 (NASA ~2, ESO ~2.5)`);
    if (!top || !(top.R.hit.p[2] < 0 && top.R.hit.fromAbove)) out.push('beam 1 does not start on the top of the far disc');
    if (!bot || !(bot.R.hit.p[2] < 0 && !bot.R.hit.fromAbove)) out.push('beam 2 does not start under the far disc');
    if (!loop || LOOPS < 2) out.push(`looping light goes round ${LOOPS?.toFixed?.(2)} times, script says several`);
    if (!(Math.hypot(...P4.pts.at(-1)) < 1.01)) out.push('falling light does not reach the horizon');
    FAN.forEach(f => { if (f.captured !== (Math.abs(f.b) < BH.shadow)) out.push(`fan ray b=${f.b}: captured ${f.captured}`); });
    const p0 = pose(0), pE = pose(DUR); if (['az', 'el', 'r', 'fov'].some(k => Math.abs(p0[k] - pE[k]) > 1e-6) || p0.tgt.some((v, i) => Math.abs(v - pE.tgt[i]) > 1e-6)) out.push('last camera pose differs from the first');
    usePose(P_OBS); const [hx, hy] = proj(...posAt(P1, P1.L - 6).toArray()); if (Math.hypot(hx - 540, hy - top.py) > 4) out.push(`final spark lands ${Math.hypot(hx - 540, hy - top.py).toFixed(1)} px from the hump pixel`);
    const shiftPx = (U.uDefl.value / Math.hypot(...SUN.star)) * 230 * SUN.zoom; if (!(shiftPx > 50 && shiftPx < 100)) out.push(`eclipse shift ${shiftPx.toFixed(1)} px after zoom`);
    return [...out, ...grows('grid pull', sag, T.gravity, T.second - .01), ...grows('lens strength', thetaE, T.lens, T.now - .01),
      ...grows('beam 1 travelled', s1, T.beam, T.second - .01), ...grows('straight line', ghostLen, T.straight, T.light2), ...grows('eclipse zoom', eZoom, T.y1919, T.tiny),
      ...grows('loop light travelled', s3, T.circles, T.thin - .01), ...grows('falling light travelled', s4, T.closer2, T.that - .01),
      ...grows('opening beam travelled', sB, 0, T.galaxies - .01), ...grows('gas phase', gasPhase, 0, DUR), ...grows('star shift', eShift, T.y1919, T.so - .01)];
  },
});
