// ARM: a left forearm and hand, palm down, seen by its owner: tendons, knuckles, nails, skin creases and fine pale hairs. The skin can tan.
// From: tan-custom (its watch, towel and beach are left out). Units: 1 = 1 cm. The wrist is at 0,0,0; fingers point to -z, the thumb is at +x, y is up; the elbow end is at z 27.
// Use:  const A = makeArm(); A.obj.rotation.set(.21, -.26, 0); scene.add(A.obj);
//       each frame:  look(V(-.65, 13.8, 27.3), V(.9, 1.23, -.97), 175, 68); A.update(0);
// update(tan): tan 0 = fair skin, 1 = tanned. Call it after look() and after moving A.obj. You may move and turn A.obj; the sun stays where it is.
// Real sizes: hand 18 to 19 cm long, 8.5 cm wide (sources in tan-custom/scene/beach.js).
// Weak points: one pose only: the fingers and wrist do not bend. Closer than about 15 the skin creases look scaly, and the knob of the wrist shines (the show had a watch on it). The cut end at z 27 and the flat underside must stay out of the picture. It has its own warm afternoon light, scene lights do nothing to it, and it throws no shadow on other things.
import { THREE, V, ss, mix, clamp, rng, cam, TAU, PI } from '/starter/stage.js';

export function makeArm() {
const NOISE = `
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*n2(p)+.27*n2(p*2.1+3.)+.15*n2(p*4.3+7.)+.08*n2(p*8.7+1.); }
vec3 vor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+.08+.84*h2(i+o)-f; float d=dot(r,r); if(d<a){b=a;a=d;id=i+o;} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b)-sqrt(a),h1(id)); }
float h13(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

// surface nets: one seamless mesh from a distance field f (below 0 = inside); G is the sampled field
function nets(f, lo, hi, h) {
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

const H = new THREE.Group();
const lo = V(-7.5, -.7, -21.5), hi = V(14.5, 8.9, 27), HH = .13, net = nets(arm, lo, hi, HH);
const SDF = (() => { const D = Uint16Array.from(net.G, d => THREE.DataUtils.toHalfFloat(clamp(d, -4, 60)));
  const t = new THREE.Data3DTexture(D, net.nx, net.ny, net.nz); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();
const SU = { tan_: { value: 0 }, sun: { value: V(0, 1, 0) }, sunC: { value: V(1, 1, 1) }, amb: { value: V(.50, .53, .60) }, camL: { value: V(0, 0, 0) }, sdf: { value: SDF }, lo: { value: lo }, dim: { value: V(net.nx, net.ny, net.nz) } };
const LIT = `uniform highp sampler3D sdf; uniform vec3 lo,dim,sun,sunC,amb,camL;
float D(vec3 p){ vec3 u=((p-lo)/${HH}+.5)/dim; if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,vec3(1.)))) return 2.; return texture(sdf,u).r; }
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
  float nk=pow(abs(nail.x),3.)+pow(abs(nail.y),3.2), nm=(1.-smoothstep(.82,1.02,nk))*smoothstep(.25,.45,nail.z), rim=smoothstep(.62,.95,nk)*(1.-smoothstep(1.0,1.5,nk))*smoothstep(.25,.45,nail.z);
  alb=mix(alb,alb*vec3(.50,.415,.345),tan_*(1.-nm*.9));
  alb=mix(alb,mix(vec3(.60,.235,.195),vec3(.88,.76,.62),smoothstep(.56,.68,nail.y)+(1.-smoothstep(-.80,-.55,nail.y))*.35),nm*.95); alb*=1.-.78*rim*(1.-nm);
  if(nm>0.) N=normalize(mix(N,N0,nm));
  float g=dot(N0,sun), nl=dot(N,sun), sh=shadow(lp+N0*.42), ao=occl(lp,N0); vec3 wrap=vec3(.36,.17,.10); vec3 dif=max(vec3(0.),(nl+wrap)/(1.+wrap))*smoothstep(-.35,.15,g)*pow(vec3(sh),vec3(.75,1.,1.12));
  float up=.5+.5*N.y; vec3 env=amb*mix(vec3(.62,.46,.36),vec3(.62,.70,.80),up)*ao; env+=sunC*vec3(.055,.045,.034)*ao;
  vec3 Hh=normalize(sun+E); float nh=max(0.,dot(N,Hh)), fr=pow(clamp(1.-dot(N,E),0.,1.),4.);
  float sp=(pow(nh,18.)*.10+pow(nh,70.)*.12*(.5+.8*n2(q*vec2(40.,34.))))*(1.+nm*1.5)+nm*pow(nh,160.)*.7;
  vec3 c=alb*(dif*sunC+env)+sunC*sp*sh*smoothstep(0.,.2,nl)+fr*ao*(amb*vec3(.16,.19,.23)+sunC*.10*max(0.,g+.3)*sh);
  gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; H.add(m); }
// fine pale hairs, leaning towards the hand and the little finger
{ const R = rng(41), pos = [], nor = [], idx = [], SEG = 7, SD = 3;
  for (let i = 0; i < 420; i++) { const z = 4.6 + R() * 17, w = FA(-z)[0] * .82, x = (R() * 2 - 1) * w, len = .45 + R() * .55, a = -PI / 2 - .5 + (R() - .5) * .7, bend = (R() - .5) * .8, lift = .12 + R() * .15;
    const W3 = []; for (let k = 0; k <= SEG; k++) { const s = k / SEG, an = a + bend * s, hx = x + Math.cos(an) * len * s, hz = z + Math.sin(an) * len * s, y = surfY(hx, hz), N = surfN(hx, y, hz); W3.push(V(hx, y, hz).addScaledVector(N, lift * Math.sin(s * 2.4) * len - .004)); }
    const b0 = pos.length / 3; for (let k = 0; k <= SEG; k++) { const d = W3[Math.min(SEG, k + 1)].clone().sub(W3[Math.max(0, k - 1)]).normalize(), sd = d.clone().cross(V(0, 1, 0)).normalize(), u2 = sd.clone().cross(d); for (let j = 0; j < SD; j++) { const q = j / SD * TAU, o = sd.clone().multiplyScalar(Math.cos(q)).addScaledVector(u2, Math.sin(q)), P = W3[k].clone().addScaledVector(o, .0034 * (1 - .8 * k / SEG)); pos.push(P.x, P.y, P.z); nor.push(o.x, o.y, o.z); } }
    for (let k = 0; k < SEG; k++) for (let j = 0; j < SD; j++) { const a0 = b0 + k * SD + j, a1 = b0 + k * SD + (j + 1) % SD; idx.push(a0, a1, a0 + SD, a1, a1 + SD, a0 + SD); } }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const h = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: SU, vertexShader: vert(['', '']), fragmentShader: 'uniform vec3 sun,sunC,amb,camL; varying vec3 lp,n; void main(){ vec3 N=normalize(n),E=normalize(camL-lp); float d=.4+.6*max(0.,dot(N,sun)), s=pow(max(0.,dot(N,normalize(sun+E))),12.); gl_FragColor=vec4(vec3(.60,.42,.26)*((.45+.55*d)*sunC*.7+amb*.6)+sunC*vec3(1.,.8,.5)*s*.08,.32); }' })); h.renderOrder = 2; h.frustumCulled = false; H.add(h); }

const sunW = V(-.78, .5446, -.4055).normalize(), Q = new THREE.Quaternion();   // the late afternoon sun of the show: low, from the left and ahead
function update(tan) { H.updateMatrixWorld(true); const L = SU.sun.value.copy(sunW).applyQuaternion(H.getWorldQuaternion(Q).invert());
  SU.sunC.value.set(2.0, 1.66, 1.24).multiplyScalar(Math.min(1, .52 / Math.max(.3, L.y))); SU.tan_.value = tan; SU.camL.value.copy(cam.position); H.worldToLocal(SU.camL.value); }
return { obj: H, update };
}
