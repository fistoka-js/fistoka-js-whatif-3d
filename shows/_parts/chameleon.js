// CHAMELEON: head, front half of the body, two front feet that grip a branch, two turret eyes that look about on their own, scaly skin that changes colour in patches.
// From: chameleon-custom. Units: 1 = about the height of the head. The snout points left and a little towards the camera.
// Use:  const C = makeChameleon(DUR); scene.environment = envMap; scene.add(C.obj, C.lights, C.back);
//       each frame:  look(V(-.12, -.1, 6), V(-.05, -.35, 0)); C.update(t, t => curve([[1, 0], [2, .78]], t));      // green, then orange
// update(t, kAt, puff): kAt(t) gives the colour 0 = green, .55 = yellow, .78 = orange, 1 = red; patches follow up to .9 s late, so the colour spreads. puff 0..1 swells the throat and body.
// C.back is the blurred green forest; leave it out to use your own. DUR (the video's length) makes the breathing and the eyes loop.
// Weak points: no tail and no back legs: keep the body's right end outside the picture. The mouth does not open and it does not walk.
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { THREE, V, ss, mix, clamp, rng, mk, tex, PI, TAU } from '/starter/stage.js';

export function makeChameleon(DUR) {
const TABLE = [[0, '#4ea535'], [.55, '#e8c41c'], [.78, '#f2781a'], [1, '#d9341a']];   // [colour state, skin colour]
const SKIN = TABLE.map(r => new THREE.Color(r[1]));
const LAG = .9;                                    // skin patches follow up to this many seconds late (the colour spreads)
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

// ================= lights, forest, animal =================
const lights = new THREE.Group(), back = new THREE.Group();
const sun = new THREE.DirectionalLight('#fff0d4', 3.2); sun.position.set(-3, 4.5, 5); lights.add(sun);
const rimL = new THREE.DirectionalLight('#e4ffb8', 3.4); rimL.position.set(3.5, 3, -4.5); lights.add(rimL);
lights.add(new THREE.HemisphereLight('#cfe8ff', '#33451c', .7));
function leafBokeh(seed, w, h, blur, n, bg) {
  const c = mk(w, h), x = c.getContext('2d'), R = rng(seed);
  if (bg) { const l = x.createLinearGradient(0, 0, 0, h); bg.forEach(([p, col]) => l.addColorStop(p, col)); x.fillStyle = l; x.fillRect(0, 0, w, h); }
  x.filter = `blur(${blur}px)`;
  for (let i = 0; i < n; i++) { x.fillStyle = `hsla(${78 + R() * 40},${40 + R() * 30}%,${bg ? 14 + R() * 38 : 10 + R() * 18}%,${bg ? .55 : .9})`; x.beginPath(); x.ellipse(R() * w, R() * h, 30 + R() * 110, 12 + R() * 40, R() * PI, 0, TAU); x.fill(); }
  if (bg) for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,${235 + R() * 20},${170 + R() * 60},${.12 + R() * .3})`; x.beginPath(); x.arc(R() * w, R() * h * .8, 12 + R() * 34, 0, TAU); x.fill(); }
  x.filter = 'none'; return tex(c);
}
const farBg = new THREE.Mesh(new THREE.PlaneGeometry(26, 44), new THREE.MeshBasicMaterial({ map: leafBokeh(3, 1024, 1700, 26, 260, [[0, '#b7dc7a'], [.35, '#6fa447'], [.7, '#35652a'], [1, '#1d3a18']]), fog: false }));
farBg.position.set(0, -1, -22); back.add(farBg);
const midBg = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), new THREE.MeshBasicMaterial({ map: leafBokeh(9, 1024, 1700, 12, 60, null), transparent: true, depthWrite: false, fog: false }));
midBg.position.set(1, -1, -10); back.add(midBg);
const animal = new THREE.Group(), inner = new THREE.Group(); animal.add(inner);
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
const EYE = (() => { const R = rng(21), n = 24, T = []; for (let i = 0; i < n; i++) T.push([-.35 + (R() - .5) * .7, (R() - .5) * .5]); T.push(T[0]); return { n, T }; })();
function eyeAngles(t, side) { const st = DUR / EYE.n, i = Math.min(EYE.n - 1, Math.floor(t / st)), f = ss(.0, .18, (t - i * st) / st), a = EYE.T[i], b = EYE.T[i + 1], s2 = side > 0 ? 0 : 1.3;
  let yaw = mix(a[0], b[0], f), pitch = mix(a[1], b[1], ss(0, .18, ((t + s2) % st) / st));
  return [pitch, yaw]; }
function update(t, kAt, puff = 0) {
  U.kNow.value = kAt(t); U.kLag.value = kAt(t - LAG); U.puff.value = puff;
  const br = 1 + .006 * Math.sin(TAU * 20 * t / DUR); inner.scale.set(1, br * (1 + .03 * U.puff.value), 1 + .04 * U.puff.value);
  eyes.forEach((e, i) => { const [p, y] = eyeAngles(t, i ? -1 : 1); e.rotation.set(p, i ? PI - y : y, 0); });
}
return { obj: animal, lights, back, update };
}
