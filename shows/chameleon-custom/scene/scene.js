// How a chameleon really changes colour. One custom scene; every frame is a pure function of t.
// Worlds: the animal on its branch (head scene), a scale landscape, a cut-away of the skin (deep scene), a radio.
import { THREE, run, look, V, ss, mix, clamp, rng, envMap, label, text, measure, circle, proj, words, cam, renderer, mk, tex, glowSprite, curve, g, W, H, TAU, PI } from '/starter/stage.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const LAST_END = words[words.length - 1].end, DUR = +(LAST_END + 2.5).toFixed(2);

// ================= ONE table: gap state k (0 calm .. 1 most excited) -> crystal spacing, reflected light, skin colour =================
const CALM_RATIO = 0.70;                          // resting spacing about 30 % smaller than excited (SOURCES.md, Teyssier 2015)
const A_EXC = 0.15, A_CALM = A_EXC * CALM_RATIO;  // centre-to-centre spacing in scene units, drawn at the true ratio
const TABLE = [ // [k, hue of the light the crystals bounce back (deg), its name, skin colour seen through the yellow layer]
  [0, 222, 'BLUE', '#4ea535'],
  [.55, 52, 'YELLOW', '#e8c41c'],
  [.78, 27, 'ORANGE', '#f2781a'],
  [1, 4, 'RED', '#d9341a']];
const seg = k => { k = clamp(k); let i = 1; while (i < TABLE.length - 1 && k > TABLE[i][0]) i++; return [i, (k - TABLE[i - 1][0]) / (TABLE[i][0] - TABLE[i - 1][0])]; };
const spacing = k => mix(A_CALM, A_EXC, clamp(k));
const reflHue = k => { const [i, f] = seg(k); return mix(TABLE[i - 1][1], TABLE[i][1], f); };
const reflCol = k => new THREE.Color().setHSL(reflHue(k) / 360, 1, .55);
const SKIN = TABLE.map(r => new THREE.Color(r[3]));
const skinCol = k => { const [i, f] = seg(k); return SKIN[i - 1].clone().lerp(SKIN[i], f); };
const nameAt = k => { const r = TABLE.find(r => Math.abs(r[0] - k) < .07); return r ? r[2] : null; };

// k over time, keyed to the words (each change starts on its word)
const KK = [[0, 0], [5.02, 0], [5.8, .55], [6.13, .55], [6.75, .78], [8.43, .78], [9.0, .85], [22.91, .85], [23.6, 0], [29.4, 0], [30.45, .3],
  [31.17, .3], [33.37, .42], [34.35, .55], [34.66, .55], [35.0, .78], [35.14, .78], [35.35, 1], [36.12, 1], [37.4, 0], [39.45, 0], [40.35, .78],
  [41.16, .78], [42.0, 0], [44.03, 0], [45.0, .78], [46.57, .78], [47.4, 0], [52.06, 0], [52.95, .78], [55.3, .78], [56.3, 0]];   // the rival glances back on "changes"
const kAt = t => curve(KK, t);
const LAG = .9;                                    // skin patches follow the table up to this many seconds late (the colour spreads)
const lensA = t => ss(46.3, 46.65, t) * (1 - ss(48.45, 48.8, t)) + ss(51.75, 52.05, t) * (1 - ss(55.3, 55.65, t));
const lagAt = t => LAG * (1 - ss(44.0, 44.4, t) * (1 - ss(48.8, 49.2, t)) - ss(51.3, 51.7, t));   // no lag while the inset shows: skin and inset agree; none after it either, so old orange never comes back
const setSkinK = t => { U.kNow.value = kAt(t); U.kLag.value = kAt(t - lagAt(t)); };
const PUFF = [[0, 0], [8.26, 0], [9.0, 1], [10.4, 1], [11.0, 0]];
const RX_IN = -1.75;                            // the rival's spot on its branch, far enough in that its head and eye turret show
const WALKS = [[2.25, 4.75, 1], [8.05, 9.85, 0], [11.19, 11.2, 1], [45.6, 47.6, 0], [50.8, 52.9, 1], [55.2, 57.2, 0]];   // the rival's walks: [start, end, 1 comes in / 0 backs away]. It backs off from the puffed-up display; the third (unseen) puts it back while we are inside the skin
const rivalOut = t => { let u = 1; for (const [a, b, into] of WALKS) if (t >= a) { const k = clamp((t - a) / (b - a)); u = into ? 1 - k : k; } return u; };   // 0 = at its spot, 1 = out of the picture

// ================= shared bits =================
const grad = (stops, w = 4, h = 512) => { const c = mk(w, h), x = c.getContext('2d'), l = x.createLinearGradient(0, 0, 0, h); stops.forEach(([p, col]) => l.addColorStop(p, col)); x.fillStyle = l; x.fillRect(0, 0, w, h); return tex(c); };
const NOISE = `
vec3 hash3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453123); }
float hash1(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash1(i),hash1(i+vec3(1,0,0)),f.x),mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),f.x),mix(hash1(i+vec3(0,1,1)),hash1(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 vor(vec3 p){ vec3 i=floor(p), f=fract(p); float f1=9., f2=9.; vec3 id=vec3(0.);
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 o=vec3(float(x),float(y),float(z)); vec3 r=o+.1+.8*hash3(i+o)-f; float d=dot(r,r);
    if(d<f1){ f2=f1; f1=d; id=i+o; } else if(d<f2) f2=d; }
  f1=sqrt(f1); f2=sqrt(f2); return vec3(f1, f2-f1, hash1(id)); }
uniform float uScale;
void scaleField(vec3 p, out float h, out float crev, out float rnd){
  vec3 q = p*uScale;
  float big = smoothstep(.46,.7, vnoise(q*3.1+3.7));
  vec3 a = vor(q*36.), b = vor(q*15.);
  float ha = sqrt(max(0., 1.-a.x*a.x*1.7)) * smoothstep(0.,.2,a.y);
  float hb = sqrt(max(0., 1.-b.x*b.x*1.4)) * smoothstep(0.,.16,b.y);
  h = mix(ha*.6, hb, big); crev = 1. - smoothstep(0., .13, mix(a.y, b.y, big)); rnd = mix(a.z, b.z, big); }
`;
// Skin material: scales of two sizes (bump), colour from the table per patch, optional lip/side stripes, turret eye, back-light glow.
function skinMat(o) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: o.rough ?? .48, clearcoat: o.coat ?? .18, clearcoatRoughness: .45, envMapIntensity: .75 });
  if (o.turret) m.defines = { TURRET: '' };
  if (o.leg) m.defines.LEG = '';
  const u = { uKNow: o.U.kNow, uKLag: o.U.kLag, uPuff: o.U.puff ?? { value: 0 }, uScale: { value: o.scale ?? 1 }, uAmp: { value: o.amp ?? .012 }, uDisp: { value: o.disp ?? 0 },
    uPattern: { value: o.pattern ? 1 : 0 }, uRim: { value: o.rim ?? 0 }, uMicro: { value: o.micro ?? 0 }, uKs: { value: new THREE.Vector4(...TABLE.map(r => r[0])) }, uSkin: { value: SKIN } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDisp, uPuff; varying vec3 vObj;\n#ifdef LEG\nattribute vec3 aPuff; attribute vec3 aLimb; varying vec3 vLimb;\n#endif\n' + NOISE)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position;
        if (uDisp > 0.) { float h_, c_, r_; scaleField(position, h_, c_, r_); transformed += objectNormal * h_ * uDisp; }
        #ifdef LEG
        vLimb = aLimb; vec3 puffN = aPuff;
        #else
        vec3 puffN = objectNormal;
        #endif
        #ifndef TURRET
        transformed += puffN * uPuff * (smoothstep(-.12,-.45,position.y) * smoothstep(-.6,-.1,position.x) * .055 + smoothstep(.45,1.2,position.x) * .06);
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uKNow, uKLag, uAmp, uPattern, uRim, uMicro; uniform vec4 uKs; uniform vec3 uSkin[4]; varying vec3 vObj;\n#ifdef LEG\nvarying vec3 vLimb;\n#endif\n${NOISE}
        vec3 skinAt(float k){ k = clamp(k,0.,1.);
          if (k < uKs.y) return mix(uSkin[0], uSkin[1], k/uKs.y);
          if (k < uKs.z) return mix(uSkin[1], uSkin[2], (k-uKs.y)/(uKs.z-uKs.y));
          return mix(uSkin[2], uSkin[3], (k-uKs.z)/(uKs.w-uKs.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gH, gCrev, gRnd, gRing = 0.; scaleField(vObj, gH, gCrev, gRnd); float gBody = 1., gFlank = 1.;
        #ifdef LEG   // scales get smaller down the limb
          { gBody = 1. - vLimb.x; gFlank = vLimb.z; vec3 s_ = vor(vObj*uScale*54.);
            gH = mix(sqrt(max(0., 1.-s_.x*s_.x*1.7)) * smoothstep(0.,.2,s_.y) * .42, gH, gBody); gCrev = mix(1. - smoothstep(0.,.13,s_.y), gCrev, gBody); gRnd = mix(s_.z, gRnd, gBody); }
        #endif
        float gN = clamp(vnoise(vObj*uScale*2.3)*1.3-.15, 0., 1.)*.85 + gRnd*.15;
        vec3 col = skinAt(mix(uKNow, uKLag, gN));
        #ifdef TURRET
          vec3 dd = normalize(vObj); float cz = dd.z;
          float pupil = smoothstep(.984,.989,cz); gRing = smoothstep(.952,.962,cz);
          float st = smoothstep(.55,.95,.5+.5*sin(atan(dd.y,dd.x)*11.)) * (1.-gRing) * smoothstep(.1,.8,cz);
          col *= 1. - .4*st;
          col = mix(col, vec3(.8,.56,.12), gRing*(1.-pupil)); col = mix(col, vec3(.008), pupil);
          gH *= 1.-gRing; gCrev *= 1.-gRing;
        #else
          if (uPattern > .5) {
            vec3 p = vObj; float my = -.12 - .09*clamp((p.x+1.)/1.15, 0., 1.); float front = 1.-smoothstep(.1,.16,p.x);
            float lip = (1.-smoothstep(.02,.06, abs(p.y - my + .055))) * front;
            float lat = gFlank * (1.-smoothstep(.05,.11, abs(p.y + .42 - .06*(p.x-1.)))) * smoothstep(.55,.9,p.x);
            float bars = smoothstep(.5,.85, .5+.5*sin(p.x*8. + vnoise(p*3.)*2.5)) * smoothstep(.35,.75,p.x);
            col = mix(col, col*vec3(.52,.56,.46), bars*.5);
            col = mix(col, vec3(.86,.9,.76)*(.55+.5*max(col.r,col.g)), max(lip, lat)*.45);
            col *= mix(1., .15, (1.-smoothstep(.006,.02, abs(p.y - my))) * front);
          }
        #endif
        col *= (.86 + .28*gRnd) * mix(1., .4, gCrev) * (.8 + .32*gH);
        float gMic = 0.;
        if (uMicro > 0.) {   // tiny tubercles and speckle on each scale, faded out where they would be smaller than a pixel
          vec3 mq = vObj*uScale*190.; vec3 mv = vor(mq); float fw = length(fwidth(mq));
          gMic = uMicro * (1. - smoothstep(.35, .8, fw)) * (sqrt(max(0., 1. - mv.x*mv.x*1.6)) - .5);
          col *= 1. + 1.1*gMic + .22*uMicro*(1. - smoothstep(.35, .8, fw))*(vnoise(mq*2.7) - .5);
          gH += gMic * .7; }
        #ifdef LEG
          col *= vLimb.y;   // soft shade where the limb tucks under the body
        #endif
        diffuseColor.rgb = col; gH *= uAmp;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .85, gCrev); roughnessFactor = mix(roughnessFactor, .1, gRing); roughnessFactor = clamp(roughnessFactor + abs(gMic)*.8, 0., 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(gH), hy = dFdy(gH);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          vec3 nn = abs(det)*normal - sign(det)*(hx*r1 + hy*r2); if (dot(nn, nn) > 1e-14) normal = normalize(nn); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uRim * pow(max(0., 1. - abs(dot(normal, normalize(vViewPosition)))), 3.) * smoothstep(.12, .45, vObj.y);`);
  };
  m.userData.u = u; return m;
}
const U = { kNow: { value: 0 }, kLag: { value: 0 }, puff: { value: 0 } };   // the animal (and the skin close-ups) read k from here

// ================= the animal: one smooth surface from a signed-distance sculpt (marching cubes) =================
const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };
const E = (x, y, z, cx, cy, cz, rx, ry, rz) => { const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz, k0 = Math.hypot(X, Y, Z), k1 = Math.hypot(X / rx, Y / ry, Z / rz); return k0 * (k0 - 1) / k1; };
const C = (x, y, z, ax, ay, az, bx, by, bz, r) => { const px = x - ax, py = y - ay, pz = z - az, bax = bx - ax, bay = by - ay, baz = bz - az, h = clamp((px * bax + py * bay + pz * baz) / (bax * bax + bay * bay + baz * baz)); return Math.hypot(px - bax * h, py - bay * h, pz - baz * h) - r; };
const mouthY = x => -.12 - .09 * clamp((x + 1) / 1.15);
function sdfBody(x, y, z) {   // local frame: snout toward -x, up +y, sides +-z. 1 unit ~ head height.
  const az = Math.abs(z);
  let d = E(x, y, z, .05, .1, 0, .52, .4, .3);                              // cranium
  d = smin(d, E(x, y, z, -.52, -.02, 0, .5, .24, .21), .12);                 // snout
  d = smin(d, E(x, y, z, -.25, -.26, 0, .62, .19, .25), .1);                 // lower jaw
  d = smin(d, E(x, y, z, .22, -.36, 0, .42, .26, .27), .12);                 // throat
  d = smin(d, E(x, y, z, .33, .4, 0, .46, .22, .13), .1);                    // casque (helmet)
  d = smin(d, C(x, y, z, -.18, .44, 0, .64, .58, 0, .045), .08);             // casque ridge
  d = smin(d, C(x, y, az, -.93, .05, .1, -.3, .3, .17, .05), .07);          // ridges from the eye to the snout tip
  d = smin(d, E(x, y, az, -.17, .11, .2, .24, .24, .16), .06);              // eye socket
  d = smin(d, C(x, y, z, .35, -.05, 0, 1.25, -.2, 0, .36), .2);             // neck
  d = smin(d, E(x, y, z, 2.0, -.25, 0, 1.0, .72, .44), .25);                // body
  return d; }

// ================= limbs: slim two-segment arms with a bent elbow, and mitten feet whose toes clamp the real branch curve =================
const BRANCH = new THREE.CatmullRomCurve3([V(-2.6, -1.0, .02), V(-1, -1.02, .08), V(.6, -.98, .1), V(2, -1.06, .12), V(4, -1.2, .1)]), BR = .105;
const branchAt = (x, K = BRANCH) => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; K.getPoint(m).x < x ? a = m : b = m; } return a; };
const TC = (p, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h); };
const TOE0 = .3, toeR = f => mix(.034, .026, f) + .003 * Math.sin(f * PI * 3) ** 2;   // start angle from the top of the branch; toe radius along the toe, with soft knuckles
const TOES = [[1, -.026, -.05, 2.12], [1, .026, .05, 2.0], [-1, -.05, -.078, 1.98], [-1, 0, 0, 2.14], [-1, .05, .078, 2.02]];   // [side: +1 outside, offset along the branch at base, at tip, end angle]
function makeLeg(s, footX, shoulder, elbow) {   // s: +1 near side, -1 far side
  const u = branchAt(footX), c = BRANCH.getPoint(u), T = BRANCH.getTangent(u), S = V(0, 0, s).addScaledVector(T, -T.z * s).normalize(), Up = S.clone().cross(T).multiplyScalar(s > 0 ? 1 : -1);
  const at = (w, a, b) => c.clone().addScaledVector(T, w).addScaledVector(Up, a).addScaledVector(S, b);   // along the branch, up, outward
  return { s, c, T, S, Up, at, shoulder, elbow, wrist: at(-.01, BR + .1, .06).toArray(), palm: at(0, BR + .045, .015).toArray() }; }
// Shoulders sit on the front of the trunk, about x 1.2 (the neck runs from the head to x 1.25, inside the body from x 1). Inferred from muscle attachments (serratus anterior
// runs from ribs to shoulder blade) and the fore-and-aft swing of the front leg: Molnar et al. 2017, J. Morphology, doi 10.1002/jmor.20708. Elbow to the tail is not from that paper.
const LEGS = [makeLeg(1, 1.1, [1.2, -.36, .25], [1.47, -.75, .58]), makeLeg(-1, .7, [1.19, -.39, -.24], [1.23, -.87, -.36])];   // front legs: the elbow points to the tail and a little outward, the forearm comes forward to the hand
const toePoint = ([side, w0, w1, end], th) => { const f = (th - TOE0) / (end - TOE0), R = BR + toeR(f) - .003; return [mix(w0, w1, f), Math.cos(th) * R, Math.sin(th) * R * side, toeR(f)]; };
function sdfLeg(L, x, y, z) {
  const p = [x, y, z]; let d = smin(TC(p, L.shoulder, L.elbow, .095, .066), TC(p, L.elbow, L.wrist, .066, .043), .025);
  d = smin(d, TC(p, L.wrist, L.palm, .043, .05), .03);
  const qx = x - L.c.x, qy = y - L.c.y, qz = z - L.c.z; if (qx * qx + qy * qy + qz * qz > .12) return d;
  const w = qx * L.T.x + qy * L.T.y + qz * L.T.z, a = qx * L.Up.x + qy * L.Up.y + qz * L.Up.z, b = qx * L.S.x + qy * L.S.y + qz * L.S.z;
  let f = E(w, a, b, 0, BR + .025, 0, .078, .042, .075);
  for (const o of TOES) { const q = toePoint(o, clamp(Math.atan2(b * o[0], a), TOE0, o[3])); f = smin(f, Math.hypot(w - q[0], a - q[1], b - q[2]) - q[3], .012); }
  return smin(d, f, .035); }
const sdfLegs = (x, y, z) => Math.min(...LEGS.map(L => sdfLeg(L, x, y, z)));
let CREST = null;   // small back crest: bumps sit on the top line of the body, found once by scanning down
function sdf(x, y, z) {
  if (!CREST) { CREST = []; for (let i = 0; i < 16; i++) { const cx = .5 + i * .16; let cy = 1; while (cy > -1 && sdfBody(cx, cy, 0) > 0) cy -= .005; CREST.push([cx, cy]); } }
  let d = sdfBody(x, y, z);
  for (const [cx, cy] of CREST) d = smin(d, E(x, y, z, cx, cy + .015, 0, .04, .055, .03), .025);
  const groove = Math.max(Math.abs(y - mouthY(x)) - .012, -(d + .05), x - .12);   // mouth line, only cut into the outer shell
  d = Math.max(d, -groove);
  for (const s of [1, -1]) d = Math.max(d, -(Math.hypot(x + .9, y - .07, z - s * .125) - .022));   // nostrils
  return d;
}
function march(N, MC_S, MC_C, dist) {   // surface of dist() in the cube of half-size MC_S round MC_C
  const mc = new MarchingCubes(N, new THREE.MeshBasicMaterial(), false, false, 450000), f = mc.field, h = N / 2;
  mc.isolation = 0;
  for (let z = 0; z < N; z++) { const pz = MC_C[2] + MC_S * (z - h) / h;
    for (let y = 0; y < N; y++) { const py = MC_C[1] + MC_S * (y - h) / h;
      for (let x = 0; x < N; x++) f[z * N * N + y * N + x] = -dist(MC_C[0] + MC_S * (x - h) / h, py, pz) * 100; } }
  mc.update();
  const n = mc.count, P = mc.geometry.attributes.position.array, Q = mc.geometry.attributes.normal.array, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) pos[i * 3 + c] = MC_C[c] + MC_S * P[i * 3 + c];
    const l = Math.hypot(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nor[i * 3 + c] = Q[i * 3 + c] / l; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  mc.geometry.dispose(); return geo;
}
const animalGeo = march(150, 1.95, [.8, -.25, 0], (x, y, z) => Math.abs(z) > .7 || y < -1.25 || y > .9 ? .09 : sdf(x, y, z));
// Each limb is its own finer mesh of the SAME blended surface (body + limb), kept only where the limb shapes it, so the shoulder has no seam.
const JOIN = .07;
const legGeos = LEGS.map(L => {
  const mid = [Math.max(L.c.x + .1, L.elbow[0] - .38), -.66, L.s * .18], raw = march(136, .56, mid, (x, y, z) => { const l = sdfLeg(L, x, y, z); return l > .12 ? l : smin(sdfBody(x, y, z), l, JOIN); });
  const p = raw.attributes.position.array, n = raw.attributes.normal.array, P = [], N = [], puff = [], limb = [];
  for (let i = 0; i < p.length; i += 9) { if (sdfLeg(L, (p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3) > JOIN + .01) continue;
    for (let j = i; j < i + 9; j += 3) { const x = p[j], y = p[j + 1], z = p[j + 2], b = sdfBody(x, y, z), e = .004;
      P.push(x, y, z); N.push(n[j], n[j + 1], n[j + 2]);
      const q = V(x, y, z).sub(L.c), w = (1 - ss(0, .35, b)) * ss(BR + .1, BR + .29, Math.hypot(q.dot(L.Up), q.dot(L.S))), G = V(sdfBody(x + e, y, z) - b, sdfBody(x, y + e, z) - b, sdfBody(x, y, z + e) - b).normalize().multiplyScalar(w);   // puffing carries the shoulder outward with the body; the push fades out toward the branch, so the hand stays on it even close under the belly
      puff.push(G.x, G.y, G.z); limb.push(ss(.005, .1, b), mix(.8, 1, clamp(ss(.02, .22, b) + ss(-.1, .5, n[j + 1]))), ss(.02, .05, sdfLeg(L, x, y, z))); } }   // last: 0 on the arm, 1 on the flank beside it, so the flank stripe stops at the arm's edge
  raw.dispose(); const geo = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['aPuff', puff, 3], ['aLimb', limb, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  return geo; });
const clawMat = new THREE.MeshPhysicalMaterial({ color: '#cdb98a', roughness: .35, clearcoat: .4 });
const clawGeos = LEGS.flatMap(L => TOES.map(o => {   // a small curved claw carries on from each toe and just touches the bark
  const q = toePoint(o, o[3]), pts = [0, 1, 2, 3, 4].map(i => { const th = o[3] + i * .15, R = Math.hypot(q[1], q[2]) + .004 - .0055 * i; return L.at(q[0] * (1 + .04 * i), Math.cos(th) * R, Math.sin(th) * R * o[0]); });
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, .021, 10), a = geo.attributes.position, c = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i <= 10; i++) { const m = c.getPointAt(i / 10); for (let j = 0; j <= 10; j++) { const v = V(0, 0, 0).fromBufferAttribute(a, i * 11 + j).lerp(m, (i / 10) * .95); a.setXYZ(i * 11 + j, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return geo; }));
function addLegs(parent, o) { const m = skinMat({ ...o, leg: true }); legGeos.forEach(q => parent.add(new THREE.Mesh(q, m))); clawGeos.forEach(q => parent.add(new THREE.Mesh(q, clawMat))); }

// ================= head scene =================
const head = new THREE.Scene(); head.environment = envMap; head.background = new THREE.Color('#2f5a2a'); head.fog = new THREE.Fog('#4f7d3d', 9, 34);
const sun = new THREE.DirectionalLight('#fff0d4', 3.2); sun.position.set(-3, 4.5, 5); head.add(sun);
const rimL = new THREE.DirectionalLight('#e4ffb8', 3.4); rimL.position.set(3.5, 3, -4.5); head.add(rimL);
head.add(new THREE.HemisphereLight('#cfe8ff', '#33451c', .7));
function leafBokeh(seed, w, h, blur, n, bg) {
  const c = mk(w, h), x = c.getContext('2d'), R = rng(seed);
  if (bg) { const l = x.createLinearGradient(0, 0, 0, h); bg.forEach(([p, col]) => l.addColorStop(p, col)); x.fillStyle = l; x.fillRect(0, 0, w, h); }
  x.filter = `blur(${blur}px)`;
  for (let i = 0; i < n; i++) { x.fillStyle = `hsla(${78 + R() * 40},${40 + R() * 30}%,${bg ? 14 + R() * 38 : 10 + R() * 18}%,${bg ? .55 : .9})`; x.beginPath(); x.ellipse(R() * w, R() * h, 30 + R() * 110, 12 + R() * 40, R() * PI, 0, TAU); x.fill(); }
  if (bg) for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,${235 + R() * 20},${170 + R() * 60},${.12 + R() * .3})`; x.beginPath(); x.arc(R() * w, R() * h * .8, 12 + R() * 34, 0, TAU); x.fill(); }
  x.filter = 'none'; return tex(c);
}
const farBg = new THREE.Mesh(new THREE.PlaneGeometry(26, 44), new THREE.MeshBasicMaterial({ map: leafBokeh(3, 1024, 1700, 26, 260, [[0, '#b7dc7a'], [.35, '#6fa447'], [.7, '#35652a'], [1, '#1d3a18']]), fog: false }));
farBg.position.set(0, -1, -22); head.add(farBg);
const midBg = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), new THREE.MeshBasicMaterial({ map: leafBokeh(9, 1024, 1700, 12, 60, null), transparent: true, depthWrite: false, fog: false }));
midBg.position.set(1, -1, -10); head.add(midBg);
const animal = new THREE.Group(), inner = new THREE.Group(); animal.add(inner); head.add(animal);
animal.rotation.y = .38; inner.rotation.z = -.5;
const body = new THREE.Mesh(animalGeo, skinMat({ U, pattern: true, rim: .55, micro: .7 })); inner.add(body);
const turretGeo = new THREE.SphereGeometry(.235, 96, 64); turretGeo.scale(1, 1, 1.15);
const turretMat = skinMat({ U, turret: true, rough: .4 });
const eyes = [1, -1].map(s => { const e = new THREE.Mesh(turretGeo, turretMat); e.position.set(-.17, .12, s * .23); inner.add(e); return e; });
function barkTex() { const c = mk(1024, 256), x = c.getContext('2d'), R = rng(5); x.fillStyle = '#5a4330'; x.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 420; i++) { const y = R() * 256, l = 80 + R() * 400, x0 = R() * 1024; x.strokeStyle = R() < .5 ? `rgba(30,20,12,${.25 + R() * .4})` : `rgba(150,125,95,${.15 + R() * .3})`; x.lineWidth = 1 + R() * 5; const y1 = y + (R() - .5) * 14, y2 = y + (R() - .5) * 14, y3 = y + (R() - .5) * 10;
    for (const dx of [0, -1024]) for (const dy of [0, 256, -256]) { x.beginPath(); x.moveTo(x0 + dx, y + dy); x.bezierCurveTo(x0 + l / 3 + dx, y1 + dy, x0 + 2 * l / 3 + dx, y2 + dy, x0 + l + dx, y3 + dy); x.stroke(); } }   // drawn past each edge and back in on the other side, so the repeats join without a line
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 1); return t; }
const bark = barkTex();
const branchMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 3, roughness: .9 });
const gripMat = branchMat.clone(); gripMat.vertexColors = true;
const branchGeo = new THREE.TubeGeometry(BRANCH, 600, BR, 48);
{ const p = branchGeo.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const s = p.getX(i) > -.3 && p.getX(i) < 1.6 ? mix(.3, 1, ss(0, .09, sdfLegs(p.getX(i), p.getY(i), p.getZ(i)))) : 1; c.push(s, s, s); } branchGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }   // contact shade under the toes
const branch = new THREE.Mesh(branchGeo, gripMat);
inner.add(branch); addLegs(inner, { U, pattern: true, rim: .55, micro: .7 });
function leafTex(hue) { const c = mk(256, 512), x = c.getContext('2d');
  x.beginPath(); x.moveTo(128, 6); x.bezierCurveTo(250, 120, 240, 380, 128, 506); x.bezierCurveTo(16, 380, 6, 120, 128, 6); x.closePath();
  const l = x.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, hue[0]); l.addColorStop(.5, hue[1]); l.addColorStop(1, hue[0]); x.fillStyle = l; x.fill();
  x.save(); x.clip(); x.strokeStyle = 'rgba(220,245,170,.55)'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 512); x.stroke(); x.lineWidth = 2.2;
  for (let i = 0; i < 11; i++) { const y = 60 + i * 40; for (const s of [1, -1]) { x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(128 + s * 60, y - 10, 128 + s * 125, y - 55); x.stroke(); } } x.restore(); return tex(c); }
const LEAF_GREEN = ['#2f6e22', '#4f9a33'];
const leafMat = new THREE.MeshStandardMaterial({ map: leafTex(LEAF_GREEN), alphaTest: .5, side: THREE.DoubleSide, roughness: .55 });
const leafGeo = new THREE.PlaneGeometry(.55, 1.1, 6, 16); { const p = leafGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), xx = p.getX(i); p.setZ(i, -.25 * xx * xx - .08 * (y + .55) ** 2); } leafGeo.computeVertexNormals(); }
const twig = new THREE.Group(); head.add(twig);
const twigMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(1.75, -1.75, -1.4), V(1.05, -.85, -1.4), V(.55, .2, -1.3), V(.8, 1.2, -1.25), V(1.0, 2.4, -1.3)]), 40, .03, 10), branchMat); twig.add(twigMesh);
const LEAVES = [[.92, 1.3, -1.2, -.5, .5, 1], [.95, 1.75, -1.35, .4, .2, .85], [.45, .1, -1.25, -.8, -.3, .8]];
const leaves = LEAVES.map(([x, y, z, rz, ry, s]) => { const m = new THREE.Mesh(leafGeo, leafMat); m.position.set(x, y, z); m.rotation.set(.2, ry, rz); m.scale.setScalar(s); twig.add(m); return m; });
const rivalU = { kNow: { value: .25 }, kLag: { value: .25 } };
const rival = new THREE.Mesh(animalGeo, skinMat({ U: rivalU, pattern: true })); rival.scale.setScalar(.8); rival.rotation.set(0, PI - .3, -.15); head.add(rival);
const rivalEyes = [1, -1].map(s => { const e = new THREE.Mesh(turretGeo, skinMat({ U: rivalU, turret: true, rough: .4 })); e.position.set(-.17, .12, s * .23); rival.add(e); return e; });
rival.position.set(RX_IN, 1.84, -6.1); rival.updateMatrixWorld(true);
const RTRACK = new THREE.CatmullRomCurve3([V(-8, -1.1, 0), ...BRANCH.points, V(9, -1.4, .1)]);   // the rival's own branch, in the frame of the rival at its spot; it runs through its grip
const rivalBranch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(RTRACK.points.map(p => rival.localToWorld(p.clone()))), 200, BR * .8, 24), branchMat); head.add(rivalBranch);
// The rival walks: a hand stays where it holds the branch while the body moves over it, then lifts, passes on its own side and takes a new hold. One hand at a time.
// All in u (0 at its spot, 1 out of the picture), so coming in is backing away played in reverse.
const GAIT = { n: 6, far: 2.3, ramp: .2, bias: [.1, -.15], lift: .17, out: .1 };   // steps; distance; share of the walk spent speeding up; the hands keep apart on the branch; how high and how far out a hand swings
const bodyAt = u => { const r = GAIT.ramp, v = GAIT.far / (1 - r / 2); return u < r ? v * u * u / 2 / r : v * (u - r / 2); };
const STEPS = LEGS.map((L, l) => { const o = []; for (let i = l; i < GAIT.n; i += 2) o.push([i / GAIT.n, (i + 1) / GAIT.n, L.c.x + GAIT.bias[l] + bodyAt(Math.min(1, (i + 1.5) / GAIT.n))]); return o; });   // [lifts, lands, new hold]
const holdAt = (l, u) => { let x = LEGS[l].c.x, h = 0; for (const [a, b, X] of STEPS[l]) if (u > a) { const k = clamp((u - a) / (b - a)); h = k < 1 ? Math.sin(PI * k) : 0; x = mix(x, X, ss(0, 1, k)); } return [x, h]; };   // where along the branch, how far lifted (0..1)
const RIG = LEGS.map(L => {   // arm bones for the rival only: 0 body, 1 upper arm, 2 forearm, 3 hand. At its spot every bone is at rest, so the arm is exactly the modelled one
  const geo = legGeos[LEGS.indexOf(L)], P = geo.attributes.position, idx = [], wt = [];
  for (let i = 0; i < P.count; i++) { const p = [P.getX(i), P.getY(i), P.getZ(i)], q = V(...p).sub(L.c), [S, E, F] = [L.shoulder, L.elbow, L.wrist], a = V(...S), ab = V(...E).sub(a);
    const hand = 1 - ss(BR + .07, BR + .13, Math.hypot(q.dot(L.Up), q.dot(L.S))), fore = (1 - hand) * ss(-.05, .05, TC(p, S, E, .095, .066) - TC(p, E, F, .066, .043)), up = (1 - hand - fore) * ss(.1, .5, V(...p).sub(a).dot(ab) / ab.lengthSq());
    idx.push(0, 1, 2, 3); wt.push(1 - hand - fore - up, up, fore, hand); }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
  return { bones: [0, 1, 2, 3].map(() => new THREE.Bone()), S: V(...L.shoulder), E: V(...L.elbow), W: V(...L.wrist), T0: RTRACK.getTangent(branchAt(L.c.x, RTRACK)) }; });
{ const m = skinMat({ U: rivalU, pattern: true, leg: true });
  RIG.forEach((r, l) => { const s = new THREE.SkinnedMesh(legGeos[l], m); s.add(...r.bones); s.bind(new THREE.Skeleton(r.bones, r.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); s.frustumCulled = false; rival.add(s);
    clawGeos.slice(l * TOES.length, (l + 1) * TOES.length).forEach(q => r.bones[3].add(new THREE.Mesh(q, clawMat))); }); }
const REST = rival.matrixWorld.clone(), RQ = rival.quaternion.clone(), HIP = V(.9, -1, .1);   // HIP: the body rocks about its grip, midway between the two hands
const setBone = (b, q, from, to) => { b.quaternion.copy(q); b.position.copy(to).sub(from.clone().applyQuaternion(q)); };
function placeRival(u) {
  const env = ss(0, .12, u), w = u * GAIT.n * PI, d = bodyAt(u) + .035 * env * Math.sin(w * 2);   // rocks to and fro once a step, and sways from side to side
  const roll = new THREE.Quaternion().setFromEuler(new THREE.Euler(.05 * env * Math.sin(w), 0, .025 * env * Math.sin(w * 2 + 1)));
  const off = RTRACK.getPoint(branchAt(HIP.x + d, RTRACK)).sub(RTRACK.getPoint(branchAt(HIP.x, RTRACK))).add(HIP).sub(HIP.clone().applyQuaternion(roll));
  rival.position.copy(off.applyMatrix4(REST)); rival.quaternion.copy(RQ).multiply(roll); rival.visible = u < 1; rival.updateMatrixWorld(true);
  const rel = rival.matrixWorld.clone().invert().multiply(REST), relQ = roll.clone().invert();   // from the branch's frame to the moving body's frame
  RIG.forEach((r, l) => { const L = LEGS[l], [x, h] = holdAt(l, u), k = branchAt(x, RTRACK);
    const hq = relQ.clone().multiply(new THREE.Quaternion().setFromUnitVectors(r.T0, RTRACK.getTangent(k)));
    const grip = RTRACK.getPoint(k).addScaledVector(L.Up, GAIT.lift * h).addScaledVector(L.S, GAIT.out * h).applyMatrix4(rel);
    setBone(r.bones[3], hq, L.c, grip);
    const F = r.W.clone().sub(L.c).applyQuaternion(hq).add(grip), l1 = r.S.distanceTo(r.E), l2 = r.E.distanceTo(r.W), dir = F.clone().sub(r.S), dist = dir.length(); dir.divideScalar(dist); r.reach = dist / (l1 + l2);
    const D = Math.min(dist, l1 + l2 - 1e-4), a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), rest = r.W.clone().sub(r.S).normalize(), pole = r.E.clone().sub(r.S); pole.addScaledVector(rest, -pole.dot(rest)).addScaledVector(dir, -pole.dot(dir)).normalize();   // the elbow keeps pointing to the tail and outward, never up over the back
    const E = r.S.clone().addScaledVector(dir, a).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - a * a))), turn = (p, q) => new THREE.Quaternion().setFromUnitVectors(p.normalize(), q.normalize());
    setBone(r.bones[1], turn(r.E.clone().sub(r.S), E.clone().sub(r.S)), r.S, r.S); setBone(r.bones[2], turn(r.W.clone().sub(r.E), F.clone().sub(E)), r.E, E); r.elbow = E; r.hand = F; });
  rival.updateMatrixWorld(true); }
// inset lens (shows the crystals while we are outside)
const rt = new THREE.WebGLRenderTarget(720, 720, { samples: 4, type: THREE.HalfFloatType });
const lens = new THREE.Group(); head.add(lens);
const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ map: rt.texture, depthTest: false, transparent: true, fog: false }));
const lensRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.045, 96), new THREE.MeshBasicMaterial({ color: '#f4f7ff', depthTest: false, transparent: true, fog: false }));
lensDisc.renderOrder = 10; lensRing.renderOrder = 11; lens.add(lensDisc, lensRing);
lensDisc.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D( map, vMapUv ).rgb;'); };   // ignore the target's alpha: the disc shows crystals only, never the skin behind it
const placeLens = (px, py, rpx, a) => { const nx = px / W * 2 - 1, ny = 1 - py / H * 2, dir = V(nx, ny, .5).unproject(cam).sub(cam.position).normalize(), fwd = V(0, 0, -1).applyQuaternion(cam.quaternion);
  lens.position.copy(cam.position).addScaledVector(dir, 1 / dir.dot(fwd)); lens.quaternion.copy(cam.quaternion); lens.scale.setScalar(rpx * 2 * Math.tan(cam.fov * PI / 360) / H);
  lensDisc.material.opacity = lensRing.material.opacity = a; lens.visible = a > .01; };
const SKIN_SPOT = V(.5, -.05, .37);   // a point on the neck skin (animal's own frame) the lens and the dive look at
const toWorld = p => { animal.updateMatrixWorld(true); return inner.localToWorld(p.clone()); };

// head camera keys: [t, px,py,pz, ax,ay,az]
const P0 = [-.12, -.1, 6.0, -.05, -.35, 0], PW = [-.15, 0, 6.9, -.08, -.28, 0], PR = [-.38, .12, 8.2, -.31, -.12, 0];   // PR: rival and hero together at the end   // opening (and last) frame; wider view while the lens is up
const HEADCAM = [[0, ...P0], [2.57, ...P0], [4.4, -.42, .3, 8.4, -.34, .05, 0], [4.67, -.42, .3, 8.4, -.34, .05, 0], [6.3, -.2, -.02, 6.5, -.18, -.18, 0], [6.85, -.2, -.02, 6.5, -.18, -.18, 0],
  [8.6, .05, -.35, 8.6, .15, -.6, 0], [9.41, .05, -.35, 8.6, .15, -.6, 0],
  [45.0, -.42, .3, 8.4, -.34, .05, 0], [46.7, -.42, .3, 8.4, -.34, .05, 0], [48.0, ...PW], [48.83, ...PW], [49.7, .1, .13, 8.5, .15, .13, 0], [51.6, .1, .13, 8.5, .15, .13, 0],
  [52.7, ...PR], [55.5, ...PR], [57.0, ...P0], [DUR, ...P0]];
const keyCurves = K => [1, 2, 3, 4, 5, 6].map(c => K.map(r => [r[0], r[c]]));
const HC = keyCurves(HEADCAM);
const drift = t => V(.04 * Math.sin(TAU * 5 * t / DUR), .03 * Math.sin(TAU * 7 * t / DUR), 0);
const EYE = (() => { const R = rng(21), n = 24, T = []; for (let i = 0; i < n; i++) T.push([-.35 + (R() - .5) * .7, (R() - .5) * .5]); T.push(T[0]); return { n, T }; })();
function eyeAngles(t, side) { const st = DUR / EYE.n, i = Math.min(EYE.n - 1, Math.floor(t / st)), f = ss(.0, .18, (t - i * st) / st), a = EYE.T[i], b = EYE.T[i + 1], s2 = side > 0 ? 0 : 1.3;
  let yaw = mix(a[0], b[0], f), pitch = mix(a[1], b[1], ss(0, .18, ((t + s2) % st) / st));
  const lookRival = ss(3.55, 3.85, t) * (1 - ss(7.6, 8.1, t)) + ss(45.5, 45.8, t) * (1 - ss(46.9, 47.3, t)) + ss(52.15, 52.45, t) * (1 - ss(55.3, 55.7, t));
  return [mix(pitch, .12, lookRival), mix(yaw, -1.25, lookRival)]; }
function drawHead(t) {
  setSkinK(t); U.puff.value = curve(PUFF, t);
  const br = 1 + .006 * Math.sin(TAU * 20 * t / DUR); inner.scale.set(1, br * (1 + .03 * U.puff.value), 1 + .04 * U.puff.value);
  eyes.forEach((e, i) => { const [p, y] = eyeAngles(t, i ? -1 : 1); e.rotation.set(p, i ? PI - y : y, 0); });
  placeRival(rivalOut(t));
  rivalEyes.forEach((e, i) => { const y = -.9 + .18 * Math.sin(t * 1.7 + i); e.rotation.set(.1, i ? PI - y : y, 0); });
  twig.rotation.z = .02 * Math.sin(TAU * 3 * t / DUR);
  let pos, at;
  if (t >= 9.41 && t < 11.3) {   // dive: push toward the skin spot, ending a few scales away
    const tgt = toWorld(SKIN_SPOT), nrm = toWorld(SKIN_SPOT.clone().add(V(.15, 0, 1))).sub(tgt).normalize(), c0 = V(...HEADCAM[7].slice(1, 4));
    const f = ss(9.41, 11.2, t) ** 1.4, d = Math.exp(mix(Math.log(c0.distanceTo(tgt)), Math.log(.22), f));
    const dir = c0.clone().sub(tgt).normalize().lerp(nrm, ss(9.41, 10.6, t)).normalize();
    pos = tgt.clone().addScaledVector(dir, d); at = tgt.clone().lerp(V(...HEADCAM[7].slice(4)), 1 - ss(9.41, 10.2, t));
  } else { const c = HC.map(K => curve(K, t)); pos = V(c[0], c[1], c[2]).add(drift(t)); at = V(c[3], c[4], c[5]); }
  look(pos, at);
  // the lens: crystals inside, while we are back outside
  const la = lensA(t);
  if (la > .01) { drawDeep(t, 'lens'); renderer.setRenderTarget(rt); renderer.render(deep, deepCam); renderer.setRenderTarget(null); }
  const L = lensAt(t); placeLens(L[0], L[1], L[2], la);
  return head;
}
const lensAt = t => t < 50 ? [240, 1165, 180] :[850, 300, 165];  // first time low left, under the departing rival; second time top right, clear of it

// ================= scale landscape (the skin up close) =================
const land = new THREE.Scene(); land.environment = envMap; land.background = grad([[0, '#a9c98a'], [1, '#3a5a2a']]); land.fog = new THREE.Fog('#7f9f64', 3, 9);
const lsun = new THREE.DirectionalLight('#fff2d8', 3.4); lsun.position.set(-2, 1.6, -3); land.add(lsun);
const lfill = new THREE.DirectionalLight('#cfe6ff', 1.2); lfill.position.set(2, 3, 3); land.add(lfill);
land.add(new THREE.HemisphereLight('#dfeeff', '#3a3018', .5));
const landGeo = new THREE.PlaneGeometry(10, 10, 420, 420); landGeo.rotateX(-PI / 2);
const landMesh = new THREE.Mesh(landGeo, skinMat({ U, scale: .1, amp: .12, disp: .12, micro: 1, rough: .74, coat: .04 })); land.add(landMesh);
const LANDCAM = [[11.19, 0, 2.3, 1.6, 0, 0, -.8], [12.45, 0, .42, .7, 0, .02, -1.6]];
const LC = keyCurves(LANDCAM);
function drawLand(t) { setSkinK(t); U.puff.value = 0; const c = LC.map(K => curve(K, t)); look(V(c[0], c[1], c[2]), V(c[3], c[4], c[5])); return land; }

// ================= deep scene: cut-away of the skin =================
const deep = new THREE.Scene(); deep.environment = envMap; deep.background = grad([[0, '#2b5f73'], [.5, '#173446'], [1, '#160f22']]);
const dsun = new THREE.DirectionalLight('#fff4e0', 2.4); dsun.position.set(-.6, 4, 2.5); deep.add(dsun); deep.add(new THREE.HemisphereLight('#bfe4ff', '#2a1830', .8));
const topSkin = new THREE.Mesh(new THREE.BoxGeometry(9, .06, 1.3), skinMat({ U, scale: .5, amp: .01, coat: .4 })); topSkin.position.set(0, -.03, -.15); deep.add(topSkin);   // a thin slice of skin
const epi = new THREE.Mesh(new THREE.BoxGeometry(9, .2, 1.3), new THREE.MeshPhysicalMaterial({ color: '#dbe9d4', roughness: .35, transparent: true, opacity: .45, depthWrite: false })); epi.position.set(0, -.16, -.15); deep.add(epi);
// yellow layer: one thin, see-through sheet of tissue with soft cell blotches and a gently uneven top and bottom
const xGeo = new THREE.BoxGeometry(9, .07, 1.3, 300, 1, 44);
{ const p = xGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), s = Math.sign(p.getY(i));
  p.setY(i, p.getY(i) + s * .011 * (Math.sin(x * 6.1 + z * 2.3 + (s > 0 ? 0 : 2.1)) * .6 + Math.sin(x * 15.7 - z * 9.1 + (s > 0 ? 1.3 : 4.0)) * .4)); } xGeo.computeVertexNormals(); }
const xanthTex = (() => { const c = mk(1024, 256), x = c.getContext('2d'), R = rng(44); x.fillStyle = '#fff21a'; x.fillRect(0, 0, 1024, 256); x.filter = 'blur(6px)';
  for (let i = 0; i < 260; i++) { x.fillStyle = `hsla(${54 + R() * 8},100%,${50 + R() * 22}%,${.35 + R() * .4})`; x.beginPath(); x.ellipse(R() * 1024, R() * 256, 14 + R() * 26, 10 + R() * 18, R() * PI, 0, TAU); x.fill(); }
  x.filter = 'none'; const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t; })();
// unlit: it makes its own lemon yellow, so no lamp or coloured glow can muddy it or leave a dark underside
const xanth = new THREE.Mesh(xGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.25, 1.25), map: xanthTex, transparent: true, opacity: .84, depthWrite: false, fog: false }));
xanth.position.set(0, -.34, -.15); deep.add(xanth);
const CELL = { w: 1.3, h: 1.6, d: 1.0, y: -1.22 }, LAT = { cols: 7, rows: 9, top: -.52 };
const CELLS = [[-2.8, 0], [-1.4, 0], [0, 0], [1.4, 0], [2.8, 0]];   // [x, z]; index 2 is the one we visit
const MAIN = 2;
const membrane = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color('#bfe9ff') } },
  vertexShader: 'varying vec3 n; varying vec3 v; varying vec3 o; void main(){ o = position; vec4 mv = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); v = -mv.xyz; gl_Position = projectionMatrix*mv; }',
  fragmentShader: NOISE + 'uniform vec3 c; varying vec3 n; varying vec3 v; varying vec3 o; void main(){ float f = pow(max(0., 1.-abs(dot(normalize(n), normalize(v)))), 2.2);'
    + ' float m = vnoise(o*5.)*.6 + vnoise(o*13.+4.)*.4;'   // soft, low-contrast mottling of the cell body
    + ' gl_FragColor = vec4(c*(.35+1.3*f)*(.8+.4*m), (.06+.6*f)*(.75+.6*m)); }' });
const cellGeo = new RoundedBoxGeometry(CELL.w, CELL.h, CELL.d, 5, .28);
CELLS.forEach(([x, z]) => { const m = new THREE.Mesh(cellGeo, membrane); m.position.set(x, CELL.y, z); deep.add(m); });
const melan = new THREE.Mesh(new THREE.BoxGeometry(9, .5, 1.3), new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: .8 })); melan.position.set(0, -2.35, -.15); deep.add(melan);
const hexGeo = new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(.0245 * Math.cos(PI / 6 + i * PI / 3), .0245 * Math.sin(PI / 6 + i * PI / 3)))),
  { depth: .009, bevelEnabled: true, bevelThickness: .006, bevelSize: .008, bevelSegments: 1 }); hexGeo.center(); hexGeo.computeVertexNormals(); hexGeo.computeBoundingBox();   // thicker plate with one sharp bevel: facets that catch the light; outer width unchanged
const TILT = (() => { const R = rng(31); return Array.from({ length: 5 * 63 }, () => [(R() - .5) * .5, (R() - .5) * .6]); })();   // each little mirror sits a bit askew
const HX = hexGeo.boundingBox.max.x;   // half-width of a crystal across the gap direction
const PER = LAT.cols * LAT.rows, NCRYS = CELLS.length * PER;
const crystals = new THREE.InstancedMesh(hexGeo, new THREE.MeshPhysicalMaterial({ color: '#f2f6fa', metalness: .9, roughness: .06, envMapIntensity: 3.2, emissive: '#7d8a9c', emissiveIntensity: .22, clearcoat: 1, clearcoatRoughness: .02, flatShading: true }), NCRYS); deep.add(crystals);
crystals.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.5));\n#include <opaque_fragment>'); };   // cap glints: a very bright facet blooms into a big soft square
const latX = (i, j, a) => (i - 3 + (j % 2) * .5 - .25) * a, latY = (j, a) => -(LAT.rows - 1 - j) * a * .866;   // top row (j = 8) stays put, rows below move
const crysPos = (c, i, j, a) => V(CELLS[c][0] + latX(i, j, a), LAT.top + latY(j, a), CELLS[c][1]);
const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: glowSprite, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.set(0, -.85, -.2); deep.add(glow);
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, grow: { value: 1 }, a: { value: 1 }, core: { value: 1.1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 c0, c1; uniform float grow, a, core; varying vec2 vUv; void main(){ if (vUv.x > grow) discard; float s = vUv.y-.5, w = exp(-s*s/.04), c = exp(-s*s/.0036); gl_FragColor = vec4(mix(c0,c1,vUv.x)*(w*.9+c*core)*a*.55, 1.); }' });
const beams = ['in', 'refl', 'cross', 'out'].map((_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beamMat()); m.renderOrder = 5; if (i) m.material.uniforms.core.value = .35; deep.add(m); return m; });
const mirror = [0, 1].map(i => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beamMat()); m.renderOrder = 5; m.material.uniforms.c0.value.set('#fff8ec'); m.material.uniforms.c1.value.set('#fff8ec'); if (i) m.material.uniforms.core.value = .6; deep.add(m); return m; });   // "little mirrors": one white ray bounces off one crystal
const mirrorFlash = new THREE.Mesh(new THREE.PlaneGeometry(.085, .085), new THREE.MeshBasicMaterial({ map: glowSprite, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); mirrorFlash.renderOrder = 6; deep.add(mirrorFlash);
const MIRROR = [4, 7];   // the crystal the ray hits [col, row]: right of the GAP marker (cols 2-3, row 6)
const setBeam = (m, A, B, wd) => { m.position.copy(A).add(B).multiplyScalar(.5); m.rotation.set(0, 0, Math.atan2(B.y - A.y, B.x - A.x)); m.scale.set(A.distanceTo(B), wd, 1); };
const Y_TOP = -.27, Y_BOT = -.41, HIT = V(0, -.6, .55), BEAM_IN = V(-.4, .3, .55), BEAM_OUT = V(.4, .3, .55);
const onRay = y => HIT.clone().lerp(BEAM_OUT, (y - HIT.y) / (BEAM_OUT.y - HIT.y));
const deepCam = new THREE.PerspectiveCamera(30, 1, .01, 100);
const DEEPCAM = [[12.45, .5, 1.35, 2.5, 0, -.25, 0], [13.1, .12, -.2, 1.95, 0, -.36, 0], [13.75, .08, -.42, 1.9, 0, -.5, 0], [14.02, .08, -.42, 1.9, 0, -.5, 0],
  [14.9, 0, -.95, 6.5, 0, -1.12, 0], [15.64, 0, -.95, 6.3, 0, -1.12, 0], [16.3, .22, -.85, 1.9, 0, -.9, 0], [16.36, .22, -.85, 1.9, 0, -.9, 0], [17.0, 0, -.95, 2.35, 0, -.95, 0],
  [17.71, 0, -.95, 2.35, 0, -.95, 0], [18.5, 0, -.485, 2.1, 0, -.5, 0], [35.41, 0, -.485, 2.1, 0, -.5, 0],
  [40.92, .25, -.95, 4.9, 0, -1.0, 0], [45.13, .25, -.95, 4.6, 0, -1.0, 0]];
const DC = keyCurves(DEEPCAM);
const vis = (t, a, b, f = .35) => ss(a, a + f, t) * (1 - ss(b - f, b, t));
const D = { a: 0, k: 0 };   // what the deep scene shows right now (read by the overlay and selfCheck)
function drawDeep(t, mode) {
  const k = kAt(t), a = spacing(k); D.k = k; D.a = a; setSkinK(t); U.puff.value = 0;
  const o = new THREE.Object3D(); let n = 0, sweep = mix(-.7, .7, ss(18.6, 19.9, t)), glint = vis(t, 18.5, 20.1, .3);
  for (let c = 0; c < CELLS.length; c++) for (let j = 0; j < LAT.rows; j++) for (let i = 0; i < LAT.cols; i++) {
    const p = crysPos(c, i, j, a); o.position.copy(p);
    const tilt = glint * .55 * Math.exp(-((((p.x - CELLS[c][0]) - sweep) / .14) ** 2)) + .05 * Math.sin(t * 1.3 + n * 1.7);
    o.rotation.set(TILT[n % TILT.length][0] + .04 * Math.sin(t * .9 + n), TILT[n % TILT.length][1] + tilt, 0); o.updateMatrix(); crystals.setMatrixAt(n++, o.matrix); }
  crystals.instanceMatrix.needsUpdate = true;
  const rc = reflCol(k), sc = skinCol(k);
  const lit = mode === 'lens' ? 1 : vis(t, 24.3, 36.2) + vis(t, 40.92, 45.3);   // ends after the cut at 35.73: no fade before a hard cut
  glow.material.color.copy(rc).multiplyScalar(.75 * lit);
  const inA = mode === 'lens' ? 0 : vis(t, 23.7, 36.2), reA = mode === 'lens' ? 0 : vis(t, 24.34, 36.2), crA = mode === 'lens' ? 0 : vis(t, 26.0, 36.2);
  const yb = onRay(Y_BOT), yt = onRay(Y_TOP);
  setBeam(beams[0], BEAM_IN, HIT, .05); beams[0].material.uniforms.c0.value.set('#fff8ec'); beams[0].material.uniforms.c1.value.set('#fff8ec'); beams[0].material.uniforms.grow.value = ss(23.7, 24.3, t); beams[0].material.uniforms.a.value = inA;
  setBeam(beams[1], HIT, yb, .05); beams[1].material.uniforms.c0.value.copy(rc); beams[1].material.uniforms.c1.value.copy(rc); beams[1].material.uniforms.grow.value = ss(24.34, 25.0, t); beams[1].material.uniforms.a.value = reA * 1.4;
  setBeam(beams[2], yb, yt, .05); beams[2].material.uniforms.c0.value.copy(rc); beams[2].material.uniforms.c1.value.copy(sc); beams[2].material.uniforms.grow.value = ss(26.18, 26.7, t); beams[2].material.uniforms.a.value = crA * 1.4;
  setBeam(beams[3], yt, BEAM_OUT, .05); beams[3].material.uniforms.c0.value.copy(sc); beams[3].material.uniforms.c1.value.copy(sc); beams[3].material.uniforms.grow.value = ss(26.7, 27.4, t); beams[3].material.uniforms.a.value = crA * 1.4;
  const mA = mode === 'lens' ? 0 : vis(t, 17.88, 21.6, .4), mh = crysPos(MAIN, MIRROR[0], MIRROR[1], a).add(V(0, 0, .02));   // in on "crystals", bounce on "mirrors"
  setBeam(mirror[0], mh.clone().add(V(-.32, .62, 0)), mh, .045); mirror[0].material.uniforms.grow.value = ss(17.88, 18.5, t); mirror[0].material.uniforms.a.value = mA;
  setBeam(mirror[1], mh, mh.clone().add(V(.32, .62, 0)), .045); mirror[1].material.uniforms.grow.value = ss(18.5, 19.05, t); mirror[1].material.uniforms.a.value = mA;
  mirrorFlash.position.copy(mh); mirrorFlash.material.opacity = mA * ss(18.4, 18.55, t) * (.75 + .25 * Math.sin(t * 6));
  if (mode === 'lens') { deepCam.position.set(0, -.88, .97); deepCam.lookAt(0, -.88, 0); }   // framed inside the lattice: crystals only
  if (mode !== 'lens') { const c = DC.map(K => curve(K, t)); look(V(c[0], c[1], c[2]).add(V(.025 * Math.sin(t * .7), .02 * Math.sin(t * .53), 0)), V(c[3], c[4], c[5])); }
  return deep;
}

// ================= radio =================
const radio = new THREE.Scene(); radio.environment = envMap; radio.background = grad([[0, '#3b2416'], [.6, '#1d120b'], [1, '#0e0906']]);
const rkey = new THREE.DirectionalLight('#ffe9cc', 2.2); rkey.position.set(-2.5, 3, 4); radio.add(rkey); radio.add(new THREE.HemisphereLight('#ffe8d0', '#20140c', .5));
const rRim = new THREE.DirectionalLight('#ffd7a0', 2); rRim.position.set(3, 2, -3); radio.add(rRim);
function woodTex(seed, base) { const c = mk(1024, 512), x = c.getContext('2d'), R = rng(seed); x.fillStyle = base; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 260; i++) { const y0 = R() * 512, ph = R() * 6, amp = 3 + R() * 10; x.strokeStyle = R() < .6 ? `rgba(30,14,5,${.15 + R() * .35})` : `rgba(190,120,60,${.08 + R() * .2})`; x.lineWidth = .8 + R() * 3.5; x.beginPath();
    for (let xx = 0; xx <= 1024; xx += 16) x.lineTo(xx, y0 + amp * Math.sin(xx * .006 + ph) + 4 * Math.sin(xx * .03 + ph * 2)); x.stroke(); } return tex(c); }
const radioBody = new THREE.Mesh(new RoundedBoxGeometry(2.4, 1.5, .9, 6, .16), new THREE.MeshPhysicalMaterial({ map: woodTex(4, '#6a3a1a'), roughness: .38, clearcoat: 1, clearcoatRoughness: .12 })); radio.add(radioBody);
const grilleTex = (() => { const c = mk(512, 512), x = c.getContext('2d'); x.fillStyle = '#b89a6a'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 512; i += 4) { x.fillStyle = 'rgba(60,40,20,.28)'; x.fillRect(i, 0, 2, 512); x.fillRect(0, i, 512, 2); } return tex(c); })();
const grille = new THREE.Mesh(new THREE.PlaneGeometry(.95, 1.05), new THREE.MeshStandardMaterial({ map: grilleTex, roughness: .95 })); grille.position.set(-.6, -.05, .452); radio.add(grille);
const darkWood = new THREE.MeshPhysicalMaterial({ map: woodTex(8, '#3a1e0c'), roughness: .3, clearcoat: 1 });
for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new RoundedBoxGeometry(.06, 1.05, .05, 2, .02), darkWood); b.position.set(-.96 + i * .24 + .12, -.05, .47); radio.add(b); }
const brass = new THREE.MeshPhysicalMaterial({ color: '#d6a84e', metalness: 1, roughness: .25 });
const DIAL = { x: .55, y: .33, w: 1.0, h: .34, band: .88 };
const dialTex = (() => { const c = mk(1024, 348), x = c.getContext('2d'); const l = x.createLinearGradient(0, 0, 0, 348); l.addColorStop(0, '#2a1a0a'); l.addColorStop(.5, '#3a2610'); l.addColorStop(1, '#1e1208'); x.fillStyle = l; x.fillRect(0, 0, 1024, 348);
  const x0 = 512 - 512 * DIAL.band, x1 = 512 + 512 * DIAL.band;
  x.filter = 'blur(14px)'; for (let xx = x0; xx < x1; xx += 4) { x.fillStyle = '#' + reflCol((xx - x0) / (x1 - x0)).getHexString(); x.globalAlpha = .5; x.fillRect(xx, 170, 5, 60); } x.filter = 'none'; x.globalAlpha = 1;
  for (let xx = x0; xx < x1; xx += 2) { x.fillStyle = '#' + reflCol((xx - x0) / (x1 - x0)).getHexString(); x.fillRect(xx, 185, 3, 30); }
  x.fillStyle = '#f3e3c0'; for (let i = 0; i <= 24; i++) { const xx = mix(x0, x1, i / 24), L = i % 4 ? 22 : 44; x.fillRect(xx - 2, 150 - L, 4, L); x.fillRect(xx - 2, 240, 4, L * .6); }
  return tex(c); })();
const dial = new THREE.Mesh(new THREE.PlaneGeometry(DIAL.w, DIAL.h), new THREE.MeshStandardMaterial({ map: dialTex, emissiveMap: dialTex, emissive: '#ffffff', emissiveIntensity: .8, roughness: .3 })); dial.position.set(DIAL.x, DIAL.y, .462); radio.add(dial);
const bezel = new THREE.Mesh(new RoundedBoxGeometry(DIAL.w + .08, DIAL.h + .08, .03, 3, .03), brass); bezel.position.set(DIAL.x, DIAL.y, .44); radio.add(bezel);
const glass = new THREE.Mesh(new THREE.PlaneGeometry(DIAL.w, DIAL.h), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .04, transparent: true, opacity: .12, metalness: 0, clearcoat: 1 })); glass.position.set(DIAL.x, DIAL.y, .47);
const needle = new THREE.Mesh(new THREE.BoxGeometry(.014, .3, .01), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .55, .25) })); radio.add(needle);
const needleGlow = new THREE.Mesh(new THREE.PlaneGeometry(.24, .24), new THREE.MeshBasicMaterial({ map: glowSprite, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); radio.add(needleGlow);
const knobMat = new THREE.MeshPhysicalMaterial({ color: '#2a1a10', roughness: .3, clearcoat: 1 });
const knobs = [.3, .8].map(x => { const k = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(.11, .125, .1, 48), knobMat); c.rotation.x = PI / 2; k.add(c);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.115, .012, 10, 48), brass); ring.position.z = .03; k.add(ring);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(.015, .08, .01), new THREE.MeshBasicMaterial({ color: '#f3e3c0' })); mark.position.set(0, .06, .055); k.add(mark); k.position.set(x, -.27, .5); radio.add(k); return k; });
const rlight = new THREE.PointLight('#ffffff', 3, 3, 1.5); radio.add(rlight);
const table = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshPhysicalMaterial({ map: woodTex(12, '#4a2a14'), roughness: .45, clearcoat: .6 })); table.rotation.x = -PI / 2; table.position.y = -.76; radio.add(table);
const RADIOCAM = [[35.73, -1.2, .7, 8.4, .05, .05, 0], [36.5, .2, .4, 4.2, .5, .15, 0], [40.6, .3, .38, 3.9, .52, .15, 0]];
const RC = keyCurves(RADIOCAM);
const needleX = k => DIAL.x + DIAL.w * DIAL.band * (clamp(k) - .5);
function drawRadio(t) { const k = kAt(t); D.k = k; const rc = reflCol(k);
  needle.position.set(needleX(k), DIAL.y, .472); needleGlow.position.set(needleX(k), DIAL.y, .48); needleGlow.material.color.copy(rc).multiplyScalar(.85); needleGlow.scale.setScalar(1.35);
  needle.material.color.copy(rc).multiplyScalar(2.2).addScalar(.15);   // the needle itself takes the station's colour
  rlight.color.copy(rc); rlight.position.set(needleX(k), DIAL.y - .05, 1.0); rlight.intensity = 3.2;
  knobs[1].rotation.z = -k * TAU * .8; knobs[0].rotation.z = .3;
  const c = RC.map(K => curve(K, t)); look(V(c[0], c[1], c[2]).add(V(.03 * Math.sin(t * .8), .02 * Math.sin(t * .6), 0)), V(c[3], c[4], c[5])); return radio; }

// ================= time line =================
const SHOTS = [['calm', 0], ['rival', 2.57], ['colour', 4.67], ['show-off', 6.85], ['question', 9.41], ['scales', 11.19], ['cut-away', 12.45], ['cells', 14.02], ['mirrors', 17.71],
  ['calm-blue', 21.66], ['green', 25.71], ['spread', 28.12], ['red', 30.77], ['radio', 35.73], ['same-crystals', 40.92], ['rival-leaves', 45.45], ['leaf', 48.83], ['loop', 51.9]];
function draw3D(t) {
  if (t < 11.19) return drawHead(t);
  if (t < 12.45) return drawLand(t);
  if (t < 35.73) return drawDeep(t);
  if (t < 40.92) return drawRadio(t);
  if (t < 45.45) return drawDeep(t);
  return drawHead(t);
}
const P = (v) => proj(v.x, v.y, v.z);
function overlay(t) {
  if (t < 11.19 || t >= 45.45) {
    // RIVAL label only once the rival's eye is inside the frame; it sits in front of the snout, clear of the face
    const rv = vis(t, 3.9, 5.3) * ss(60, 140, P(rival.localToWorld(V(-.17, .15, 0)))[0]); if (rv > 0) { const p = rival.localToWorld(V(-.98, .02, 0)); label('RIVAL', 610, 300, 'center', [p.x, p.y, p.z], '#ffffff', rv); }
    const lf = vis(t, 50.0, 51.6); if (lf > 0) { const lp = leaves[0].getWorldPosition(V(0, 0, 0)), lq = P(lp); label('LEAF', clamp(lq[0] - 240, 170, 900), clamp(lq[1] + 10, 260, 1250), 'center', lp.toArray(), '#c8f59a', lf); const s = toWorld(V(.35, -.1, .36)); label('SKIN', 760, 1180, 'center', [s.x, s.y, s.z], '#ffd27a', lf); }
    const la = lensA(t);
    if (la > .01) { const LENS = lensAt(t), s = P(toWorld(SKIN_SPOT)), ang = Math.atan2(s[1] - LENS[1], s[0] - LENS[0]); g.save(); g.globalAlpha = la; g.strokeStyle = '#f4f7ff'; g.lineWidth = 4; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6;
      g.beginPath(); g.moveTo(LENS[0] + Math.cos(ang) * LENS[2] * 1.05, LENS[1] + Math.sin(ang) * LENS[2] * 1.05); g.lineTo(s[0], s[1]); g.stroke(); g.fillStyle = '#f4f7ff'; g.beginPath(); g.arc(s[0], s[1], 9, 0, TAU); g.fill(); g.restore(); }
    return;
  }
  if (t >= 35.73 && t < 40.92) {   // radio
    const a = vis(t, 36.3, 40.92), l = P(radio.localToWorld(V(DIAL.x - DIAL.w * DIAL.band / 2, DIAL.y + DIAL.h / 2 + .06, .46))), r = P(radio.localToWorld(V(DIAL.x + DIAL.w * DIAL.band / 2, DIAL.y + DIAL.h / 2 + .06, .46)));   // above the two ends of the scale, away from the knobs
    label('NARROW GAP', Math.max(70, l[0] - 30), l[1] - 70, 'left', null, '#9fd0ff', a); label('WIDE GAP', Math.min(1010, r[0] + 30), r[1] - 70, 'right', null, '#ff9b7a', a); return;
  }
  if (t < 14.02) { const y = vis(t, 13.03, 14.02, .25); label('YELLOW LAYER', 540, 300, 'center', [-.25, -.34, .5], '#ffe14d', y); return; }
  const cell = vis(t, 14.63, 15.64, .25); label('CELLS', 330, 330, 'center', [CELLS[MAIN][0] - .55, CELL.y + .5, .5], '#bfe9ff', cell);
  const cr = vis(t, 15.64, 17.6, .25); if (cr > 0) label('CRYSTALS', 540, 300, 'center', crysPos(MAIN, 3, 8, D.a).toArray(), '#ffffff', cr);
  const rows = vis(t, 16.36, 17.6, .25); if (rows > 0) { g.save(); g.globalAlpha = rows * .8; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.setLineDash([14, 12]);
    for (let j = 0; j < LAT.rows; j++) { const p0 = P(crysPos(MAIN, 0, j, D.a)), p1 = P(crysPos(MAIN, LAT.cols - 1, j, D.a)); g.beginPath(); g.moveTo(p0[0] - 40, p0[1]); g.lineTo(p1[0] + 40, p1[1]); g.stroke(); } g.restore(); }
  if (t < 40.92) {
    const ga = vis(t, 20.57, 36.2); if (ga > 0) { const j = GAPROW, p0 = crysPos(MAIN, GAPCOL, j, D.a), p1 = crysPos(MAIN, GAPCOL + 1, j, D.a), q0 = P(p0.clone().add(V(HX, 0, 0))), q1 = P(p1.clone().add(V(-HX, 0, 0))); measure(q0[0], q1[0], q0[1], 'GAP', ga); }
    const yl = vis(t, 25.71, 29.3, .25); label('YELLOW LAYER', 300, 260, 'center', [-.3, -.34, .5], '#ffe14d', yl);
    const bl = vis(t, 24.88, 29.3, .25), bp = P(HIT.clone().lerp(onRay(Y_BOT), .55)); label('BLUE', bp[0] + 150, bp[1] + 20, 'left', [bp[0], bp[1]], '#8fc0ff', bl);
    const gr = vis(t, 27.48, 29.3, .2), gp = P(onRay(-.23)); label('GREEN', 680, 270, 'left', [gp[0], gp[1]], '#9dea7a', gr);
    const nm = t > 33.9 && t < 35.73 ? nameAt(D.k) : null; if (nm) { const c = '#' + reflCol(D.k).getHexString(); label(nm, bp[0] + 150, bp[1] + 20, 'left', [bp[0], bp[1]], c, vis(t, 33.9, 36.2, .15)); }
    return;
  }
  // same crystals: follow three of them as they move
  const sa = vis(t, 41.0, 45.45, .3); for (const [i, j] of TRACK) { const p = P(crysPos(MAIN, i, j, D.a)); circle(p[0], p[1], 34, '#ffffff', sa, 5); }
  label('SAME CRYSTALS', 540, 292, 'center', null, '#ffffff', vis(t, 43.59, 45.45, .25));   // on a plate: it sits over the bright yellow layer
}
const GAPROW = 6, GAPCOL = 2, TRACK = [[1, 2], [5, 4], [2, 7]];

// ================= sound =================
const EVENTS = [[.2, 'shimmer', 'open'], [3.6, 'thud', 'rival steps in'], [5.05, 'rise', 'colour starts to change'], [8.3, 'pop', 'puffs up'], [9.5, 'whoosh', 'toward the skin'],
  [11.19, 'whoosh', 'dive into the scales'], [12.45, 'whoosh', 'cut-away'], [14.63, 'pop', 'cells'], [15.64, 'shimmer', 'crystals'], [18.5, 'tick', 'ray bounces'], [18.8, 'shimmer', 'mirrors glint'],
  [20.57, 'tick', 'gap marked'], [22.95, 'tick', 'crystals close up'], [24.34, 'chime', 'blue bounces back'], [27.3, 'chime', 'green'], [29.45, 'rise', 'crystals spread'],
  [34.05, 'tick', 'yellow'], [34.66, 'tick', 'orange'], [35.14, 'tick', 'red'], [35.73, 'whoosh', 'radio'], [36.15, 'tick', 'dial turns'], [39.45, 'buzz', 'new station'],
  [40.92, 'whoosh', 'back to the cell'], [44.5, 'shimmer', 'same crystals move'], [45.45, 'whoosh', 'back outside'], [47.7, 'chime', 'green returns'], [51.75, 'thud', 'rival glances back'], [52.06, 'rise', 'skin flushes'], [55.5, 'chime', 'calm again']];

run({
  duration: DUR, shots: SHOTS, events: EVENTS, draw3D, overlay,
  selfCheck: () => {
    const bad = [], near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
    if (!near(DUR, LAST_END + 2.5, .006)) bad.push('length is not last word + 2.5 s');
    if (!near(spacing(0) / spacing(1), .70)) bad.push('calm spacing is not 30 % smaller than excited');
    if (spacing(1) - 2 * HX > 2.05 * (spacing(0) - 2 * HX)) bad.push('gap enlarged more than double');
    for (const [t, k, why] of [[1.9, 0, 'calm green'], [5.02, 0, 'change starts on "turns"'], [5.9, .55, 'yellow'], [6.8, .78, 'orange'], [24.88, 0, 'blue when calm'], [27.48, 0, 'green'],
      [34.4, .55, 'yellow'], [35.05, .78, 'orange'], [35.41, 1, 'red (end of the word)'], [47.73, 0, 'green returns'], [52.05, 0, 'change starts on "changes"'], [53.1, .78, 'orange'], [54.7, .78, 'orange on "to show others"'], [DUR, 0, 'loop']]) if (!near(kAt(t), k, .01)) bad.push(`k at ${t} is ${kAt(t).toFixed(2)}, words say ${why}`);
    for (const L of LEGS) if (L.elbow[0] <= L.shoulder[0] || L.elbow[0] <= L.wrist[0]) bad.push('a front elbow does not point to the tail');   // the head faces -x
    for (const L of LEGS) for (const o of TOES) for (const th of [.6, 1.2, o[3]]) {   // every toe rests on the bark: neither floating nor sunk in
      const q = toePoint(o, th), p = L.at(q[0], q[1], q[2]), gap = p.distanceTo(BRANCH.getPoint(branchAt(p.x))) - BR - q[3]; if (Math.abs(gap) > .01) bad.push(`toe is ${gap.toFixed(3)} off the branch`); }
    { const was = [null, null];   // the rival's walk: a holding hand does not slide, arms never overstretch, elbows point to the tail, hands keep clear of each other
      for (let u = 0; u <= 1; u += .004) { placeRival(u); const at = RIG.map((r, l) => r.bones[3].localToWorld(LEGS[l].c.clone()));
        RIG.forEach((r, l) => { const h = holdAt(l, u)[1]; if (h === 0 && was[l] && at[l].distanceTo(was[l]) > 1e-5) bad.push(`rival hand ${l} slides at u ${u.toFixed(2)}`); was[l] = h === 0 ? at[l] : null;
          if (r.reach > .97) bad.push(`rival arm ${l} overstretched at u ${u.toFixed(2)}: ${r.reach.toFixed(2)}`); if (r.elbow.x <= Math.min(r.S.x, r.hand.x)) bad.push(`rival elbow ${l} points forward at u ${u.toFixed(2)}`); });
        if (at[0].distanceTo(at[1]) < .15) bad.push(`rival hands touch at u ${u.toFixed(2)}`); }
      if (RIG.some((r, l) => holdAt(l, 0)[0] !== LEGS[l].c.x)) bad.push('rival does not end at rest'); }
    if (reflHue(0) < 200 || reflHue(0) > 240) bad.push('calm light is not blue');
    for (const t of [25.2, 30.0, 34.4, 35.05, 35.6, 42.8]) {   // drawn values agree with the one table
      drawDeep(t); const k = kAt(t), m = new THREE.Matrix4(), p0 = V(0, 0, 0), p1 = V(0, 0, 0);
      crystals.getMatrixAt(MAIN * PER + GAPROW * LAT.cols + GAPCOL, m); p0.setFromMatrixPosition(m); crystals.getMatrixAt(MAIN * PER + GAPROW * LAT.cols + GAPCOL + 1, m); p1.setFromMatrixPosition(m);
      if (!near(p1.x - p0.x, spacing(k), 1e-5)) bad.push(`drawn spacing at ${t} disagrees with the table`);
      if (!beams[1].material.uniforms.c0.value.equals(reflCol(k))) bad.push(`bounced light at ${t} disagrees with the table`);
      if (!beams[3].material.uniforms.c0.value.equals(skinCol(k))) bad.push(`light through yellow at ${t} disagrees with the table`);
      if (U.kNow.value !== k) bad.push(`skin k at ${t} disagrees`); }
    drawDeep(35.41); if (beams[1].material.uniforms.a.value < 1.39 || !nameAt(kAt(35.41)) || nameAt(kAt(35.41)) !== 'RED') bad.push('red light not fully shown at 35.41');
    if (crystals.count !== NCRYS) bad.push('crystal count changed');
    for (let t = 45.45; t < DUR; t += 1 / 30) if (lensA(t) > 0) {   // skin next to the inset shows the same state as the crystals inside it, every frame
      drawDeep(t, 'lens'); if (!near(U.kNow.value, D.k, .005) || !near(U.kLag.value, D.k, .005)) { bad.push(`skin and inset disagree at ${t.toFixed(2)}`); break; } }
    drawDeep(19.05); if (mirror[1].material.uniforms.a.value < .99 || mirror[1].material.uniforms.grow.value < .99) bad.push('no mirror bounce on "mirrors"');
    for (const t of [38.5, 42.8]) { const h = reflHue(kAt(t)); if (h < 200 || h > 240) bad.push(`narrow spacing at ${t} is not blue`); }
    if (latX(LAT.cols - 1, 1, A_EXC) + HX > CELL.w / 2 - .05 || LAT.top + HX > CELL.y + CELL.h / 2 - .03 || LAT.top + latY(0, A_EXC) - HX < CELL.y - CELL.h / 2 + .03) bad.push('spread lattice leaves its cell');
    return bad; },
});
