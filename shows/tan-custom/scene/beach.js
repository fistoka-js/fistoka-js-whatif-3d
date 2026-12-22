// tan-custom, the outside shot: your own left forearm and hand, palm down on a striped towel, sea and low sun beyond. 1 unit = 1 cm.
// Local frame of the arm: x = thumb side (a left hand, palm down, seen by its owner has the thumb on the right), y = up from the towel, -z = towards the fingers. Wrist crease at z = 0.
// SIZES (web search 22 Dec 2026, adult hand tables in PMC9225906 and PMC4630214): hand length about 18 to 19 cm, hand breadth about 8.5 cm, wrist breadth about 5.6 cm, first index bone about 4.9 cm.
import { THREE, look, V, ss, mix, clamp, rng, envMap, glowSprite, TAU, PI } from '/starter/stage.js';

export const NOISE = `
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*n2(p)+.27*n2(p*2.1+3.)+.15*n2(p*4.3+7.)+.08*n2(p*8.7+1.); }
vec3 vor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+.08+.84*h2(i+o)-f; float d=dot(r,r); if(d<a){b=a;a=d;id=i+o;} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b)-sqrt(a),h1(id)); }
float h13(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

// surface nets: one seamless mesh from a distance field f (below 0 = inside); G is the sampled field
export function nets(f, lo, hi, h) {
  const nx = Math.ceil((hi.x - lo.x) / h), ny = Math.ceil((hi.y - lo.y) / h), nz = Math.ceil((hi.z - lo.z) / h), G = new Float32Array(nx * ny * nz), at3 = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[at3(i, j, k)] = f(lo.x + i * h, lo.y + j * h, lo.z + k * h);
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [], e = h / 3;
  const EDGES = [[[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1]], [[0, 1, 1], [1, 1, 1]], [[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[0, 0, 1], [0, 1, 1]], [[1, 0, 1], [1, 1, 1]], [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { if (Math.abs(G[at3(i, j, k)]) > h * 4) continue; let n = 0, X = 0, Y = 0, Z = 0;
    for (const [a, b] of EDGES) { const g0 = G[at3(i + a[0], j + a[1], k + a[2])], g1 = G[at3(i + b[0], j + b[1], k + b[2])]; if ((g0 < 0) !== (g1 < 0)) { const s = g0 / (g0 - g1); X += mix(a[0], b[0], s); Y += mix(a[1], b[1], s); Z += mix(a[2], b[2], s); n++; } }
    if (n) { vid[at3(i, j, k)] = pos.length / 3; const x = lo.x + (i + X / n) * h, y = lo.y + (j + Y / n) * h, z = lo.z + (k + Z / n) * h; pos.push(x, y, z); const N = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); nor.push(N.x, N.y, N.z); } }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = G[at3(i, j, k)] < 0;
    if (s !== G[at3(i + 1, j, k)] < 0) quad(vid[at3(i, j - 1, k - 1)], vid[at3(i, j, k - 1)], vid[at3(i, j - 1, k)], vid[at3(i, j, k)], !s);
    if (s !== G[at3(i, j + 1, k)] < 0) quad(vid[at3(i - 1, j, k - 1)], vid[at3(i, j, k - 1)], vid[at3(i - 1, j, k)], vid[at3(i, j, k)], s);
    if (s !== G[at3(i, j, k + 1)] < 0) quad(vid[at3(i - 1, j - 1, k)], vid[at3(i, j - 1, k)], vid[at3(i - 1, j, k)], vid[at3(i, j, k)], !s); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return { geo: g, G, nx, ny, nz }; }

// ---------- the arm as a distance field ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const cap = (x, y, z, a, b, ra, rb) => { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, k = clamp(((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(x - a.x - k * bx, y - a.y - k * by, z - a.z - k * bz) - mix(ra, rb, k); };
const U = (x, y, u) => V(x, y, -u);   // u = distance from the wrist towards the fingers
const FA = (() => { const c = new THREE.CatmullRomCurve3([[5, 4.3], [5, 4.3], [4.8, 4.1], [4.4, 3.7], [3.75, 3.05], [3.05, 2.35], [2.8, 2.0]].map(([a, b], i) => V(-30 + i * 5, a, b))), T = []; for (let i = 0; i <= 300; i++) { const p = c.getPoint(i / 300); T.push([p.y, p.z]); } return u => { const q = clamp((u + 30) / 30) * 300, i = Math.min(299, Math.floor(q)), k = q - i; return [mix(T[i][0], T[i + 1][0], k), mix(T[i][1], T[i + 1][1], k)]; }; })();   // no steps: they would show as streaks in low light
const FINGERS = [ // knuckle, direction (degrees towards the thumb), bone lengths to the centre of the tip, radii at knuckle, middle joint, end joint, tip
  { b: U(2.95, 2.30, 9.0), a: 3, l: [4.7, 2.7, 1.9], r: [1.0, .87, .74, .60], s: [-8, -14, -6] },   // flat end joints, so the nails face the camera
  { b: U(.80, 2.48, 9.35), a: -1, l: [5.2, 3.1, 2.0], r: [1.02, .89, .76, .61], s: [-8, -13, -6] },
  { b: U(-1.25, 2.28, 8.8), a: -6, l: [4.8, 2.9, 2.0], r: [.97, .84, .72, .58], s: [-8, -14, -6] },
  { b: U(-3.15, 1.95, 7.9), a: -14, l: [3.7, 2.1, 1.75], r: [.88, .74, .63, .52], s: [-8, -14, -8] }].map(f => { const a = f.a * PI / 180, P = [f.b]; f.l.forEach((l, i) => { const e = f.s[i] * PI / 180; P.push(P[i].clone().add(V(Math.sin(a) * Math.cos(e) * l, Math.sin(e) * l, -Math.cos(a) * Math.cos(e) * l))); }); return { P, r: f.r, up: V(0, 1, 0), k: .45, nail: [f.r[3] * .92, .80] }; });
FINGERS.push({ P: [U(2.5, 2.0, 1.9), U(5.0, 1.75, 5.5), U(6.25, 1.5, 8.6), U(6.75, 1.12, 11.0)], r: [1.5, 1.14, .98, .74], up: V(.62, .78, 0), k: .9, nail: [.74, .78] });
const META = [[1.7, 0], [.55, 1], [-.6, 2], [-1.7, 3]].map(([x, i]) => [U(x, 1.95, .8), FINGERS[i].P[0], 1.5, 1.02]);
const TEND = [[.5, 0], [.2, 1], [-.2, 2], [-.6, 3]].map(([x, i]) => { const m = FINGERS[i].P[0]; return [U(x, 3.36, 2.2), U(m.x, m.y + .93, -m.z - .6)]; });
const TH1 = U(2.5, 1.45, 2), TH2 = U(4.0, 1.4, 5.4), HY1 = U(-2.1, 1.4, 1.4), HY2 = U(-3.2, 1.25, 6), WEB1 = U(3.6, 1.7, 4.6), WEB2 = U(3.5, 1.75, 7.0);
function arm(x, y, z) { const u = -z; if (u > 1 && y > 6) return y - 5; if (x < -8) return Math.max(2, -6 - x);
  let d = 1e3;
  if (u < 6) { const [a, b] = FA(u), cx = .35 * ss(0, -16, u), cy = b - .3; d = (Math.hypot((x - cx) / a, (y - cy) / b) - 1) * b; d += Math.max(0, u - .5) * .5; d = smin(d, Math.hypot(x + 1.95, y - 2.55, u + 1.7) - .98, 1.0); }
  if (u > -4) { for (const [a, b, r0, r1] of META) d = smin(d, cap(x, y, z, a, b, r0, r1), 1.3); d = smin(d, cap(x, y, z, TH1, TH2, 1.45, 1.15), 1.2); d = smin(d, cap(x, y, z, HY1, HY2, 1.3, 1.1), 1.2); d = smin(d, cap(x, y, z, WEB1, WEB2, .95, .75), 1.2);
    for (const [a, b] of TEND) d = smin(d, cap(x, y, z, a, b, .10, .16), .6);
    for (let i = 0; i < 4; i++) { const p = FINGERS[i].P[0]; d = smin(d, Math.hypot(x - p.x, y - p.y - .36, z - p.z) - .82, .5); }
    let m = d; for (const f of FINGERS) { let q = 1e3; for (let i = 0; i < 3; i++) q = smin(q, cap(x, y, z, f.P[i], f.P[i + 1], f.r[i], f.r[i + 1]), .16); q = smin(q, Math.hypot(x - f.P[1].x, y - f.P[1].y - .05, z - f.P[1].z) - f.r[1] - .015, .3); m = Math.min(m, smin(d, q, f.k)); } d = m; }
  return d; }
const surfY = (x, z) => { let y = 9.5; for (let i = 0; i < 60; i++) { const d = arm(x, y, z); if (d < .001) break; y -= d * .7; } return y; };
const surfN = (x, y, z) => V(arm(x + .05, y, z) - arm(x - .05, y, z), arm(x, y + .05, z) - arm(x, y - .05, z), arm(x, y, z + .05) - arm(x, y, z - .05)).normalize();

// ---------- placing: the towel lies on a gentle rise that falls away behind the hand ----------
export const beach = new THREE.Scene(); beach.environment = envMap; beach.environmentIntensity = .5;
const TILT = 12 * PI / 180, YAW = 15 * PI / 180, WATCH = { x: 7.7, z: 6.0, a: .5, s: .86 };   // WATCH: its place on the towel once it is off, and its size
const plane2arm = (px, pz) => [px * Math.cos(YAW) + pz * Math.sin(YAW), -px * Math.sin(YAW) + pz * Math.cos(YAW)];
const A = new THREE.Group(), tiltG = new THREE.Group(); tiltG.rotation.x = TILT; A.rotation.y = -YAW; tiltG.add(A); beach.add(tiltG);
export const H = new THREE.Group(); A.add(H); beach.updateMatrixWorld(true);   // the arm and what is on it; turns about the elbow when the arm is lifted
const ELBOW = V(0, 2, 26);
export const moved = p => H.localToWorld(A.worldToLocal(p.clone()));   // where a point of the resting arm is now
const MARK = { x: .1, z: 3.1 };   // where the watch is worn
export const onArm = (x, z, h = 0) => { const y = surfY(x, z); return A.localToWorld(V(x, y, z).addScaledVector(surfN(x, y, z), h)); };

const lo = V(-7.5, -.7, -21.5), hi = V(14.5, 8.9, 27), HH = .13, net = nets(arm, lo, hi, HH);
const [WX, WZ] = plane2arm(WATCH.x, WATCH.z), WA = WATCH.a;
const SDF = (() => { const D = Uint16Array.from(net.G, d => THREE.DataUtils.toHalfFloat(clamp(d, -4, 60)));   // the arm only; the watch moves, so the shader adds it
  const t = new THREE.Data3DTexture(D, net.nx, net.ny, net.nz); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();
export const SU = { tan_: { value: 0 }, sun: { value: V(0, 1, 0) }, sunC: { value: V(1, 1, 1) }, amb: { value: V(1, 1, 1) }, camL: { value: V(0, 0, 0) }, sdf: { value: SDF }, lo: { value: lo }, dim: { value: V(net.nx, net.ny, net.nz) }, wI: { value: new THREE.Matrix4() }, wl: { value: 0 }, armI: { value: new THREE.Matrix4() } };
const LIT = `uniform highp sampler3D sdf; uniform vec3 lo,dim,sun,sunC,amb,camL; uniform mat4 wI,armI; uniform float wl;
float D(vec3 p){ vec3 u=((p-lo)/${HH}+.5)/dim; if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,vec3(1.)))) return 2.;
  vec3 w=(wI*vec4(p,1.)).xyz; float dc=max(length(w.xz)-2.,abs(w.y-.75)-.55), ds=max(max(abs(w.x)-1.,abs(w.z)-wl),abs(w.y-.2)-.25); return min(texture(sdf,u).r,min(dc,ds)*${WATCH.s}); }
float shadow(vec3 p){ float r=1.,t=.12; for(int i=0;i<44;i++){ vec3 q=p+sun*t; if(q.y>9.||t>34.) break; float d=D(q); r=min(r,.5+7.*d/t); if(r<.0) break; t+=clamp(d*.8,.10,1.4); } r=clamp(r,0.,1.); return r*r*(3.-2.*r); }
float occl(vec3 p,vec3 n){ float a=0.; a+=clamp(D(p+n*.35)/.35,0.,1.)*.3; a+=clamp(D(p+n*1.0)/1.0,0.,1.)*.35; a+=clamp(D(p+n*2.4)/2.4,0.,1.)*.35; return a; }
`;
const vert = extra => `varying vec3 lp,n; ${extra[0]} void main(){ lp=position; n=normal; ${extra[1]} gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

// ---------- skin ----------
{ const g = net.geo, p = g.attributes.position, nn = g.attributes.normal, nl = new Float32Array(p.count * 3), jt = new Float32Array(p.count * 2), P = V(0, 0, 0), N = V(0, 0, 0);
  const F = FINGERS.map(f => { const dir = i => f.P[i + 1].clone().sub(f.P[i]).normalize(), d = dir(2), up = f.up.clone().addScaledVector(d, -f.up.dot(d)).normalize(); return { f, d, up, side: d.clone().cross(up), c: f.P[3].clone().addScaledVector(d, -.30), j: [1, 2].map(i => { const q = dir(i - 1).add(dir(i)).normalize(); return { p: f.P[i], q, up: f.up.clone().addScaledVector(q, -f.up.dot(q)).normalize(), w: i === 1 ? 1 : .65 }; }) }; });
  for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i); N.fromBufferAttribute(nn, i); nl.set([9, 9, 0], i * 3); jt.set([9, 0], i * 2); if (P.z > -7) continue;
    let best = 1e9, bj = 1e9; for (const { f, d, up, side, c, j } of F) { const q = cap(P.x, P.y, P.z, f.P[1], f.P[3], .8, .6); if (q < best) { best = q; const w = P.clone().sub(c); nl.set([w.dot(side) / f.nail[0], w.dot(d) / f.nail[1], N.dot(up)], i * 3); for (const o of j) { const v = P.clone().sub(o.p), s = v.dot(o.q); if (Math.abs(s) < Math.abs(bj) || o === j[0]) { bj = s; jt.set([s, Math.max(0, N.dot(o.up)) * o.w], i * 2); } } } } }
  g.setAttribute('nl', new THREE.BufferAttribute(nl, 3)); g.setAttribute('jt', new THREE.BufferAttribute(jt, 2));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: SU, vertexShader: vert(['attribute vec3 nl; attribute vec2 jt; varying vec3 nail; varying vec2 j;', 'nail=nl; j=jt;']), fragmentShader: NOISE + LIT + `uniform float tan_; varying vec3 lp,n,nail; varying vec2 j;
float H(vec2 p,float px){ vec2 a=p+.035*vec2(n2(p*5.),n2(p*5.+9.)); float cw=mix(.10,.6,1.-smoothstep(.004,.016,px)), fw=1.-smoothstep(.003,.010,px), gw=1.-smoothstep(.0012,.004,px);
  vec3 v=vor(vec2(a.x*8.+a.y*3.2,a.y*11.-a.x*2.4)); float deep=.35+.9*smoothstep(.25,.8,n2(p*2.3+4.));
  float h=-.0034*cw*(1.-smoothstep(0.,.42,v.y))*deep+.0012*cw*(1.-v.x*v.x)+.05*fbm(p*.9);
  if(fw>0.){ vec3 b=vor(a*25.); h-=.0017*fw*(1.-smoothstep(0.,.4,b.y)); h+=.0014*fw*n2(p*70.); }
  if(gw>0.) h+=gw*.0008*n2(p*170.);
  return h; }
void main(){ vec2 q=vec2(lp.x+20.,lp.z+30.); float px=max(length(dFdx(lp)),length(dFdy(lp))), e=max(.0008,px*.75);
  vec3 N0=normalize(n), E=normalize(camL-lp); float topw=smoothstep(.15,.6,N0.y);
  float h0=H(q,px),hu=H(q+vec2(e,0.),px),hv=H(q+vec2(0.,e),px); vec3 bump=vec3(hu-h0,0.,hv-h0)/e; bump-=N0*dot(bump,N0);
  float wr=j.y*exp(-j.x*j.x*4.5); float wx=j.x+.05*n2(lp.xz*3.); bump+=normalize(vec3(0.,0.,1.))*wr*.24*sin(wx*21.)*(.4+.6*n2(lp.xz*vec2(5.,1.5)));
  vec3 N=normalize(N0-1.15*bump*topw);
  vec2 a=q+.035*vec2(n2(q*5.),n2(q*5.+9.)); vec3 v=vor(vec2(a.x*8.+a.y*3.2,a.y*11.-a.x*2.4)); float crease=(1.-smoothstep(0.,.2,v.y))*(1.-smoothstep(.004,.02,px)*.8);
  float m2=fbm(q*2.7+5.), kn=smoothstep(1.3,.0,abs(j.x))*j.y;
  vec3 alb=vec3(.53,.305,.20)*(.93+.14*m2)*mix(vec3(1.),vec3(1.05,.86,.82),kn*.55);
  alb*=mix(vec3(1.),vec3(.88,.79,.76),crease*.35+wr*.30*(.5-.5*sin(wx*21.)));
  // the place where the watch was: the tan never reaches it. A straight band and the round face, a little inside the watch itself
  float strap=1.-smoothstep(.62,.72,abs(lp.z-${MARK.z.toFixed(2)})), disc=(1.-smoothstep(1.50,1.60,length(vec2(lp.x-${MARK.x.toFixed(2)},lp.z-${MARK.z.toFixed(2)}))))*step(1.5,lp.y), mark=max(strap,disc);
  float nk=pow(abs(nail.x),3.)+pow(abs(nail.y),3.2), nm=(1.-smoothstep(.82,1.02,nk))*smoothstep(.25,.45,nail.z), rim=smoothstep(.62,.95,nk)*(1.-smoothstep(1.0,1.5,nk))*smoothstep(.25,.45,nail.z);
  alb=mix(alb,alb*vec3(.50,.415,.345),tan_*(1.-.94*mark)*(1.-nm*.9));
  alb=mix(alb,mix(vec3(.60,.235,.195),vec3(.88,.76,.62),smoothstep(.56,.68,nail.y)+(1.-smoothstep(-.80,-.55,nail.y))*.35),nm*.95); alb*=1.-.78*rim*(1.-nm);
  if(nm>0.) N=normalize(mix(N,N0,nm));
  float g=dot(N0,sun), nl=dot(N,sun), sh=shadow(lp+N0*.42), ao=occl(lp,N0); vec3 wrap=vec3(.36,.17,.10); vec3 dif=max(vec3(0.),(nl+wrap)/(1.+wrap))*smoothstep(-.35,.15,g)*pow(vec3(sh),vec3(.75,1.,1.12));
  float up=.5+.5*N.y; vec3 env=amb*mix(vec3(.62,.46,.36),vec3(.62,.70,.80),up)*ao; env+=sunC*vec3(.055,.045,.034)*ao;
  vec3 Hh=normalize(sun+E); float nh=max(0.,dot(N,Hh)), fr=pow(clamp(1.-dot(N,E),0.,1.),4.);
  float sp=(pow(nh,18.)*.10+pow(nh,70.)*.12*(.5+.8*n2(q*vec2(40.,34.))))*(1.+nm*1.5)+nm*pow(nh,160.)*.7;
  vec3 c=alb*(dif*sunC+env)+sunC*sp*sh*smoothstep(0.,.2,nl)+fr*ao*(amb*vec3(.16,.19,.23)+sunC*.10*max(0.,g+.3)*sh);
  gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; H.add(m); }
export const DIVE = { x: .35, z: 7.4 };   // the bare spot we dive into, a little behind the watch mark
// fine pale hairs, leaning towards the hand and the little finger
{ const R = rng(41), pos = [], nor = [], idx = [], SEG = 7, SD = 3;
  for (let i = 0; i < 420; i++) { const z = 4.6 + R() * 17, w = FA(-z)[0] * .82, x = (R() * 2 - 1) * w, len = .45 + R() * .55, a = -PI / 2 - .5 + (R() - .5) * .7, bend = (R() - .5) * .8, lift = .12 + R() * .15; if (Math.hypot(x - DIVE.x, z - DIVE.z) < 1.0) continue;
    const W3 = []; for (let k = 0; k <= SEG; k++) { const s = k / SEG, an = a + bend * s, hx = x + Math.cos(an) * len * s, hz = z + Math.sin(an) * len * s, y = surfY(hx, hz), N = surfN(hx, y, hz); W3.push(V(hx, y, hz).addScaledVector(N, lift * Math.sin(s * 2.4) * len - .004)); }
    const b0 = pos.length / 3; for (let k = 0; k <= SEG; k++) { const d = W3[Math.min(SEG, k + 1)].clone().sub(W3[Math.max(0, k - 1)]).normalize(), sd = d.clone().cross(V(0, 1, 0)).normalize(), u2 = sd.clone().cross(d); for (let j = 0; j < SD; j++) { const q = j / SD * TAU, o = sd.clone().multiplyScalar(Math.cos(q)).addScaledVector(u2, Math.sin(q)), P = W3[k].clone().addScaledVector(o, .0034 * (1 - .8 * k / SEG)); pos.push(P.x, P.y, P.z); nor.push(o.x, o.y, o.z); } }
    for (let k = 0; k < SEG; k++) for (let j = 0; j < SD; j++) { const a0 = b0 + k * SD + j, a1 = b0 + k * SD + (j + 1) % SD; idx.push(a0, a1, a0 + SD, a1, a1 + SD, a0 + SD); } }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const h = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: SU, vertexShader: vert(['', '']), fragmentShader: 'uniform vec3 sun,sunC,amb,camL; varying vec3 lp,n; void main(){ vec3 N=normalize(n),E=normalize(camL-lp); float d=.4+.6*max(0.,dot(N,sun)), s=pow(max(0.,dot(N,normalize(sun+E))),12.); gl_FragColor=vec4(vec3(.60,.42,.26)*((.45+.55*d)*sunC*.7+amb*.6)+sunC*vec3(1.,.8,.5)*s*.08,.32); }' })); h.renderOrder = 2; h.frustumCulled = false; H.add(h); }

// ---------- towel and sand ----------
{ const nx = 150, nz = 190, pos = [], idx = [], R = rng(9), W = Array.from({ length: 7 }, () => [R() * .32 - .16, R() * .3 - .15, R() * 6, .08 + R() * .10]);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const px = -48 + i / nx * 96, pz = 34 - j / nz * 100, far = ss(-26, -40, pz), [x, z] = plane2arm(px, pz), near = ss(1.5, 7, Math.max(Math.abs(x - .5) - 4.5, -z - 20));
    let y = 0; for (const [a, b, c, k] of W) y += k * 1.5 * Math.sin(px * a * 1.8 + pz * b * 1.8 + c); y = y * (.15 + .85 * near) - .05; y -= far * far * 1.2 + Math.max(0, -pz - 27) ** 1.6 * .10; pos.push(x, y, z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: SU, vertexShader: vert(['', '']), fragmentShader: NOISE + LIT + `varying vec3 lp,n;
float loops(vec2 p,float w){ return w*(.6*n2(p*vec2(8.,10.))+.4*n2(p*vec2(19.,22.)+7.)); }
void main(){ vec2 p=vec2(lp.x*${Math.cos(YAW).toFixed(5)}-lp.z*${Math.sin(YAW).toFixed(5)},lp.x*${Math.sin(YAW).toFixed(5)}+lp.z*${Math.cos(YAW).toFixed(5)}); float px=max(length(dFdx(p)),length(dFdy(p))); vec3 N0=normalize(n); if(N0.y<0.) N0=-N0;
  vec2 q=mat2(.985,.174,-.174,.985)*p; float edge=q.y+22.5+.25*sin(q.x*.35)+.10*sin(q.x*1.1); float isT=smoothstep(-.12,.12,edge);
  // towel: woven stripes and terry loops
  float w=1.-smoothstep(.05,.16,px), e=max(.02,px); vec2 lq=q+.06*vec2(n2(q*3.),n2(q*3.+4.)); float l0=loops(lq,w), lu=loops(lq+vec2(e,0.),w), lv=loops(lq+vec2(0.,e),w);
  float s=fract((q.y+4.2)/15.)*15.; vec3 white=vec3(.80,.77,.70), teal=vec3(.045,.36,.40), coral=vec3(.80,.27,.17); float k1=smoothstep(.0,.12,s)*(1.-smoothstep(6.,6.12,s)), k2=smoothstep(7.2,7.32,s)*(1.-smoothstep(8.2,8.32,s))+smoothstep(12.8,12.92,s)*(1.-smoothstep(13.8,13.92,s));
  vec3 tw=mix(mix(white,teal,k1),coral,k2)*(.88+.22*n2(q*.8)); float hem=1.-smoothstep(1.0,1.25,edge); tw=mix(tw,white*.95,hem);
  tw*=mix(.86,.60+.5*l0,w);
  // sand
  float g1=n2(p*9.)*.5+n2(p*21.)*.5, gr=h1(floor(p*26.)); vec3 sand=vec3(.66,.47,.29)*(.80+.25*fbm(p*.35)+.20*(g1-.5)+(gr-.5)*.18*(1.-smoothstep(.03,.09,px))); float dune=fbm(p*.45)*1.4;
  vec3 alb=mix(sand,tw,isT); vec3 N=normalize(N0-mix(vec3(fbm((p+vec2(.3,0.))*.45)*1.4-dune,0.,fbm((p+vec2(0.,.3))*.45)*1.4-dune)*1.6,vec3(lu-l0,0.,lv-l0)/e*.11*(1.-hem*.6),isT));
  vec3 la=(armI*vec4(lp,1.)).xyz; float sh=shadow(la+vec3(0.,.12,0.)), ao=occl(la+vec3(0.,.03,0.),vec3(0.,1.,0.)); ao=mix(.25,1.,ao); float under=1.-.55*(1.-smoothstep(-1.1,-.1,edge))*smoothstep(-1.4,-.9,edge)*0.;
  float wrap=mix(.1,.28,isT), dif=max(0.,(dot(N,sun)+wrap)/(1.+wrap)); vec3 c=alb*(dif*sh*sunC*1.12+amb*mix(vec3(.60,.52,.42),vec3(.64,.72,.82),.5+.5*N.y)*ao+sunC*.05*ao)*under; gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; A.add(m); }

// ---------- the watch: worn (off = 0), or taken off and laid beside the arm (off = 1). On the left wrist: 12 towards the little finger, crown towards the hand ----------
let drawWatch;
const key = new THREE.DirectionalLight('#ffffff', 1); beach.add(key, key.target); const fill = new THREE.HemisphereLight('#cfe2f5', '#8a7050', .8); beach.add(fill);
{ const w = new THREE.Group(); w.scale.setScalar(WATCH.s); H.add(w); const M = (c, r, m = 0, cc = 0) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, clearcoat: cc }), add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); w.add(o); return o; };
  const steel = M('#d9dce0', .25, 1), navy = M('#22385c', .7), dial = M('#f4f1e8', .5, 0, 1), ink = M('#1a2230', .5);
  add(new THREE.CylinderGeometry(1.9, 1.95, .75, 72), steel, 0, .8); const bz = add(new THREE.TorusGeometry(1.75, .17, 16, 72), steel, 0, 1.17); bz.rotation.x = PI / 2; add(new THREE.CylinderGeometry(1.66, 1.66, .06, 72), dial, 0, 1.17);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, o = add(new THREE.BoxGeometry(i % 3 ? .06 : .13, .03, i % 3 ? .2 : .32), ink, Math.sin(a) * 1.38, 1.21, Math.cos(a) * 1.38); o.rotation.y = a; }
  const hands = [[-55, .85, .14, 2], [58, 1.2, .10, 4]].map(([a, l, b, turns]) => { const g = new THREE.BoxGeometry(b, .03, l); g.translate(0, 0, -l * .42); return { o: add(g, ink, 0, 1.24, 0), r: a * PI / 180, turns }; });   // shortcut: the minute hand makes only 4 turns a day, 24 would flicker at 30 frames a second
  add(new THREE.CylinderGeometry(.1, .1, .08, 20), steel, 0, 1.25);
  const cr = add(new THREE.CylinderGeometry(.2, .2, .3, 20), steel, 2.05, .82, 0); cr.rotation.z = PI / 2;
  const worn = V(MARK.x, surfY(MARK.x, MARK.z) - .45, MARK.z), laid = V(WX, 0, WZ), SN = 40;
  // each half of the strap is a chain of 40 short links; every link has an angle when worn (it follows the wrist) and one when laid flat, and the strap opens by blending the angles
  const angles = P => P.slice(1).map((q, i) => Math.atan2(q[1] - P[i][1], q[0] - P[i][0])).map((a, i, A) => a > 1 && i > 5 ? a - TAU : a);
  const straps = [-1, 1].map(s => { const L = s > 0 ? 8 : 6.6, g = new THREE.BoxGeometry(2, .24, L, 10, 1, SN), p = g.attributes.position, V0 = [];
    for (let i = 0; i < p.count; i++) { const k = p.getZ(i) / L + .5, taper = 1 - .14 * k - (s > 0 ? .35 * ss(.9, 1, k) : 0); V0.push([Math.round(k * SN), p.getY(i)]); p.setX(i, p.getX(i) * taper); }
    if (s < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; } const mesh = add(g, navy); mesh.frustumCulled = false;
    const flat = angles(Array.from({ length: SN + 1 }, (_, i) => { const k = i / SN; return [k * L, -.60 * ss(0, .42, k) + .16 * Math.sin(k * 7)]; }));
    const C = [MARK.x, 1.8], ring = [[1.75, .72]]; for (let f = .4; f < 4.4; f += .04) { const dx = s * Math.sin(f), dy = Math.cos(f); let r = 0; for (const z of [2.4, 3.1, 3.8]) { let q = 5; for (let i = 0; i < 60; i++) { const d = arm(C[0] + dx * q, C[1] + dy * q, z); if (d < .001) break; q -= d * .7; } r = Math.max(r, q); }
      const h = s * (C[0] + dx * (r + .14) - worn.x) / WATCH.s, y = (C[1] + dy * (r + .14) - worn.y) / WATCH.s; if (ring.length > 1 || h > 2.3) ring.push([h, y]); }
    const even = [ring[0]]; { let i = 1, left = L / SN, at = ring[0]; while (even.length <= SN && i < ring.length) { const d = Math.hypot(ring[i][0] - at[0], ring[i][1] - at[1]); if (d < left) { left -= d; at = ring[i++]; } else { at = [mix(at[0], ring[i][0], left / d), mix(at[1], ring[i][1], left / d)]; even.push(at); left = L / SN; } } }
    let round = angles(even); while (round.length < SN) round.push(round.at(-1)); for (let n = 0; n < 3; n++) round = round.map((a, i) => (round[Math.max(0, i - 1)] + a + round[Math.min(SN - 1, i + 1)]) / 3);
    const hang = (o, k, up) => { const q = new THREE.Group(); w.add(q); q.add(o); return { q, i: Math.round(k * SN), up }; };
    const parts = s > 0 ? Array.from({ length: 6 }, (_, i) => hang(add(new THREE.CylinderGeometry(.09, .09, .02, 14), ink), .45 + i * .08, .125))
      : [(() => { const b = add(new THREE.TorusGeometry(.95, .10, 10, 4), steel, 0, 0, -.25); b.rotation.set(PI / 2, 0, PI / 4); b.scale.set(1.15, .8, 1); return hang(b, 1, .08); })()];
    return { s, L, p, g, V0, flat, round, parts }; });
  const qWorn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI / 2), qLaid = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), WA);
  drawWatch = (off, day) => { const wrap = 1 - ss(0, .5, off), go = ss(.18, 1, off);
    w.position.copy(worn).lerp(laid, go); w.position.y += 3.2 * Math.sin(PI * ss(.08, 1, off)); w.quaternion.copy(qWorn).slerp(qLaid, go); w.updateMatrix(); SU.wI.value.copy(w.matrix).invert(); SU.wl.value = mix(1.5, 9, (1 - wrap) ** 3);
    for (const { o, r, turns } of hands) o.rotation.y = -(r + TAU * turns * day);
    for (const { s, L, p, g, V0, flat, round, parts } of straps) { const N = [[1.75, .72]], A2 = flat.map((a, i) => mix(a, round[i], wrap)); A2.forEach(a => { const q = N.at(-1); N.push([q[0] + Math.cos(a) * L / SN, q[1] + Math.sin(a) * L / SN]); });
      const ang = i => (A2[Math.max(0, i - 1)] + A2[Math.min(SN - 1, i)]) / 2; V0.forEach(([i, y], n) => { const a = ang(i); p.setY(n, N[i][1] + Math.cos(a) * y); p.setZ(n, s * (N[i][0] - Math.sin(a) * y)); }); p.needsUpdate = true; g.computeVertexNormals();
      for (const { q, i, up } of parts) { const a = ang(i); q.position.set(0, N[i][1] + Math.cos(a) * up, s * (N[i][0] - Math.sin(a) * up)); q.rotation.x = -s * a; } } }; }

// ---------- sky and sea: a dome read by view direction, so the horizon is right from every camera ----------
const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sunW: { value: V(0, 1, 0) }, light: { value: 1 }, dusk: { value: 0 }, tt: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: NOISE + `uniform vec3 sunW; uniform float light,dusk,tt; varying vec3 d;
void main(){ vec3 r=normalize(d); float y=r.y, az=atan(r.x,-r.z), saz=atan(sunW.x,-sunW.z), near=exp(-pow((az-saz)/1.1,2.));
  vec3 hz=mix(vec3(1.0,.70,.42),vec3(1.05,.42,.18),dusk), top=mix(vec3(.16,.42,.72),vec3(.16,.20,.46),dusk); vec3 sky=mix(hz*(.80+.45*near),top,smoothstep(-.02,.30,y)); float cl=smoothstep(.45,.75,fbm(vec2(az*3.2,y*22.)+4.)); sky=mix(sky,hz*1.12,cl*.35*smoothstep(.0,.06,y));
  float dist=1./max(.012,-y); vec2 s=vec2(az*dist*1.4,dist*2.2); float wv=n2(s*vec2(.6,1.5)+vec2(0.,tt))*.6+n2(s*vec2(1.7,3.8)-vec2(0.,tt*1.3))*.4; wv=mix(.5,wv,smoothstep(-.012,-.045,y)); float ny=smoothstep(.0,-.24,y); vec3 sea=mix(vec3(.05,.27,.40),vec3(.10,.52,.52),ny); sea=mix(sea,hz*.75,(.45*exp(y*22.)+.05)*(.6+.4*near)); sea*=.78+.45*wv; float gl=smoothstep(.62,.80,wv)*(.18+.95*near); sea+=mix(vec3(1.,.82,.55),vec3(1.,.5,.25),dusk)*gl*.7*light;
  float fo=smoothstep(.55,.72,n2(vec2(az*7.,dist*1.0+tt*.35))+.35*n2(vec2(az*22.,dist*3.)))*smoothstep(-.13,-.17,y); sea=mix(sea,vec3(.92,.90,.86),fo*.55);
  vec3 c=mix(sea,sky,smoothstep(-.0035,.0035,y)); vec3 night=c*vec3(.18,.26,.44)+vec3(.010,.018,.045); vec2 sg=vec2(az*60.,y*60.); night+=step(.985,h1(floor(sg)))*(1.-smoothstep(.0,.25,length(fract(sg)-.5)))*step(.01,y)*.7; c=mix(night,c,light); gl_FragColor=vec4(c*.82,1.); }` }));
dome.renderOrder = -10; dome.frustumCulled = false; beach.add(dome);

// ---------- light and camera ----------
// day 0, 1, 2 = the same afternoon. In between the sun sets on the left, a moonlit night passes, and the sun comes up on the right.
const sunAngle = d => { const f = d - Math.floor(d); return f < .3 ? mix(147, 184, f / .3) : f < .62 ? -8 : mix(-4, 147, (f - .62) / .38); };
const wideDir = V(-.05, Math.sin(24 * PI / 180), Math.cos(24 * PI / 180)).normalize(), WIDE = { at: tiltG.localToWorld(V(.9, 1, -1.2)), dist: 31 }, FOV = 68;
const spotL = (() => { const y = surfY(DIVE.x, DIVE.z); return V(DIVE.x, y, DIVE.z); })(), spot = A.localToWorld(spotL.clone()), spotN = surfN(spotL.x, spotL.y, spotL.z).transformDirection(A.matrixWorld);
export function drawBeach(day, tan, z, w, off, lift, sea, soft) {   // w = 0..1 over the whole video, for whole-turn drifts; off = watch taken off; lift = arm raised from the towel; sea = extra time for the waves; soft = 1: nights that rush past stay half bright, so they do not flash
  const turn = lift * .10; H.rotation.x = turn; H.position.copy(ELBOW).sub(ELBOW.clone().applyAxisAngle(V(1, 0, 0), turn)); H.updateMatrix(); H.updateMatrixWorld(true); SU.armI.value.copy(H.matrix).invert(); drawWatch(off, day);
  const a = sunAngle(day) * PI / 180, high = Math.sin(a), sunW = V(Math.cos(a) * .93, Math.max(high, .02), -.36 - .1 * (1 - high)).normalize(), f = day - Math.floor(day), light = f < .5 ? 1 - ss(.08, .34, f) : ss(.54, .86, f), dusk = Math.max(1 - ss(.05, .5, high), 0) ;
  const inv = A.matrixWorld.clone().invert(), L = sunW.clone().transformDirection(inv), moon = V(.45, .82, .2).normalize().transformDirection(inv), day1 = light > .12;   // sun and moon swap while neither shines
  SU.sun.value.copy(day1 ? L : moon); // a high sun must not bleach the skin while the tan is the point
  const c = day1 ? V(2.0, mix(1.66, .92, dusk), mix(1.24, .42, dusk)).multiplyScalar((light - .12) / .88 * Math.min(1, .52 / Math.max(.3, L.y))) : V(.03, .045, .08).multiplyScalar(1 - light / .12); SU.sunC.value.copy(c);
  const lit = light + soft * (1 - light) * .55; SU.amb.value.set(mix(.33, .50, lit), mix(.41, .53, lit), mix(.60, .60, lit)).multiplyScalar(1 + soft * (1 - light) * .9); SU.tan_.value = tan;
  key.position.copy(day1 ? sunW : V(.45, .82, .2)).multiplyScalar(30); key.color.setRGB(c.x, c.y, c.z); fill.intensity = mix(.25, .8, lit); beach.environmentIntensity = mix(.15, .5, lit);
  const u = dome.material.uniforms; u.sunW.value.copy(sunW); u.light.value = lit; u.dusk.value = dusk * .9; u.tt.value = w * 30 + sea;
  const s = TAU * w, wob = 1 - ss(.1, .7, z), dist = Math.exp(mix(Math.log(WIDE.dist), Math.log(1.7), z)), dir = wideDir.clone().add(V(.012 * Math.sin(s * 4) * wob, .010 * Math.sin(s * 5) * wob, 0)).normalize().lerp(spotN, ss(.15, .85, z)).normalize(), at = WIDE.at.clone().lerp(spot, ss(0, .5, z));
  const pos = at.clone().addScaledVector(dir, dist); look(pos, at, 175, FOV); dome.position.copy(pos); SU.camL.value.copy(pos).applyMatrix4(inv); return beach; }
