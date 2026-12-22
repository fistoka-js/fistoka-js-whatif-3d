// HAILSTONE: a lumpy ball of real-looking ice: clear skin, cloudy white rings and tiny air bubbles inside, and it bends the picture behind it. It can be cut open to show the rings.
// From: hail-custom. Units: 1 = 1 cm. Comes with its own backdrop: the dark blue mist inside a storm cloud.
// Use:  const I = makeHailstone(); scene.add(I.obj);
//       each frame:  look(V(0, 0, 9), V(0, 0, 0)); I.update(t, { R: .9 });
// update(t, o): call it after look(). It also sets the exposure and the bloom. o may hold (default when left out):
//   pos V(0,0,0)     R radius in cm (1)     rot a quaternion (a slow tumble)     rel how much of a full-grown stone it is, 0..1: a young stone shows only its inner rings (1)
//   cut [x, y, z, d] slices the stone along a plane, in the stone's own frame (none)     hi 1 = light up the cloudy rings, -1 = colour the clear rings blue (0)     bub 0..1 air bubbles (1)
// It fills the whole picture: anything behind the stone, your own background included, must be added to I.back (a scene), and the ice bends it. Things in front go in your own scene as usual.
// Weak points: one stone per makeHailstone(). It is lit for the inside of a cloud; for a sunny day copy the 'day' numbers from hail-custom line 255. The outline is a little jagged: add the FXAA pass (see README).
import { THREE, V, mix, clamp, rng, W, H, cam, renderer, bloom } from '/starter/stage.js';

export function makeHailstone() {
// ice layers from the middle (0) to the skin (1): cloudy between each pair, clear elsewhere
const LAYERS = [[-1, .17], [.36, .53], [.66, .76]];

// ---------- noise volume: R soft gradient noise, G/B/A round billows at 4, 8, 16 cells ----------
const NS = 64, noiseTex = (() => {
  const d = new Uint16Array(NS ** 3 * 4), half = THREE.DataUtils.toHalfFloat, h = (x, y, z, s) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const lat = [4, 8, 16].map((c, o) => Float32Array.from({ length: c ** 3 }, (_, i) => h(i % c, ((i / c) | 0) % c, (i / c / c) | 0, o)));
  const pts = [4, 8, 16].map((c, o) => Float32Array.from({ length: c ** 3 * 3 }, (_, i) => h(((i / 3) | 0) % c, (((i / 3) | 0) / c | 0) % c, ((i / 3) | 0) / c / c | 0, 10 + o * 3 + i % 3)));
  const val = (x, y, z, c, L) => { const X = x * c, Y = y * c, Z = z * c, i = X | 0, j = Y | 0, k = Z | 0, f = [X - i, Y - j, Z - k].map(a => a * a * (3 - 2 * a)); let s = 0;
    for (let q = 0; q < 8; q++) { const a = q & 1, b = (q >> 1) & 1, e = q >> 2; s += L[((i + a) % c) + c * ((j + b) % c) + c * c * ((k + e) % c)] * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (e ? f[2] : 1 - f[2]); } return s; };
  const wor = (x, y, z, c, P) => { const X = x * c, Y = y * c, Z = z * c, i = X | 0, j = Y | 0, k = Z | 0; let m = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const n = 3 * (((i + a + c) % c) + c * ((j + b + c) % c) + c * c * ((k + e + c) % c)), u = i + a + P[n] - X, v = j + b + P[n + 1] - Y, w = k + e + P[n + 2] - Z, r = u * u + v * v + w * w; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); };
  let n = 0; for (let k = 0; k < NS; k++) for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) { const x = i / NS, y = j / NS, z = k / NS;
    d[n++] = half(val(x, y, z, 4, lat[0]) * .55 + val(x, y, z, 8, lat[1]) * .3 + val(x, y, z, 16, lat[2]) * .15); for (let o = 0; o < 3; o++) d[n++] = half(wor(x, y, z, 4 << o, pts[o])); }
  const t = new THREE.Data3DTexture(d, NS, NS, NS); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t; })();

const NOISE = `precision highp float; precision highp sampler3D; uniform sampler3D uN;
vec4 N(vec3 p){ return textureLod(uN,p,0.); }
vec4 Ns(vec3 p){ p=p*64.-.5; vec3 f=fract(p); p=(floor(p)+f*f*(3.-2.*f)+.5)/64.; return textureLod(uN,p,0.); }
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
`;
// light arriving from direction d (what ice and water mirror and bend)
const ENV = `uniform vec3 eUp,eMid,eDn,eSun,eSunC;
vec3 env(vec3 d){ vec3 c=mix(eMid,eUp,smoothstep(.0,.75,d.y)); c=mix(c,eDn,smoothstep(.03,-.22,d.y)); float s=max(dot(d,eSun),0.); return c+eSunC*(pow(s,900.)*26.+pow(s,60.)*.8+pow(s,6.)*.25); }
`;
const U = { uN: { value: noiseTex }, uT: { value: 0 }, eUp: { value: V() }, eMid: { value: V() }, eDn: { value: V() }, eSun: { value: V() }, eSunC: { value: V() }, tA: { value: null }, uInv: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uCam: { value: V() } };
const quadGeo = new THREE.PlaneGeometry(2, 2), QV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (frag, uniforms, opt = {}) => { const m = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: frag, uniforms: { ...U, ...uniforms }, depthTest: false, depthWrite: false, ...opt })); m.frustumCulled = false; return m; };

// ---------- the backdrop: drifting walls of mist, drawn to a picture that the ice can bend ----------
const mkRT = (o = {}) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, ...o });
const rtA = mkRT({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rtA.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
U.tA.value = rtA.texture; const back = new THREE.Scene();
const bgU = { uS: { value: 0 }, uW: { value: 0 } };
const bgQ = quad(NOISE + `varying vec2 vUv; uniform float uS,uW,uT;
void main(){ vec3 col; vec2 u=(vUv-.5)*vec2(1.125,2.);
  // inside the cloud: drifting walls of mist, bright above, deep below
    float g=smoothstep(-1.15,1.2,u.y*.9-u.x*.55); col=mix(vec3(.018,.036,.075),vec3(.30,.43,.60),g*g);
    for(int i=0;i<5;i++){ float f=float(i); vec2 p=u*(.34-.035*f); p.y*=1.-.45*clamp(uW,0.,1.); p.y-=uS*(.028+.014*f); vec4 n=Ns(vec3(p,f*.217+uT*.006)); vec4 m=Ns(vec3(p*2.9,f*.13+.5));
      float b=n.g*.62+n.b*.33+m.g*.16+m.b*.1; float a=smoothstep(.50,.86,b)*.62; float lit=smoothstep(.45,.95,b+.18*(Ns(vec3(p+vec2(.03,-.035),f*.217+uT*.006)).g-n.g)*-3.);
      col=mix(col,mix(vec3(.05,.085,.15),vec3(.60,.74,.92),g*(.35+.65*lit)),a); }
  gl_FragColor=vec4(col,1.); }`, bgU); bgQ.renderOrder = -10; back.add(bgQ);

// ---------- the ice ----------
const blit = quad('varying vec2 vUv; uniform sampler2D tA,tD; void main(){ vec2 k=vUv-.5; gl_FragColor=textureLod(tA,vUv,0.)*(1.-.45*dot(k,k)); gl_FragDepth=textureLod(tD,vUv,0.).r; }', { tD: { value: rtA.depthTexture } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }); blit.renderOrder = -10;

const NL = 26, lumps = (() => { const r = rng(29), L = []; for (let i = 0; i < NL; i++) { const y = 1 - 2 * (i + .5) / NL, a = i * 2.39996 + r() * .5, s = Math.sqrt(1 - y * y), w = .22 + .19 * r(); L.push({ d: V(s * Math.cos(a), y + .12 * (r() - .5), s * Math.sin(a)).normalize(), w, c: .9 + .1 * r() - w }); } return L; })();
const CORE = .70, LAY = LAYERS.map(([a, b]) => `smoothstep(${(a - .02).toFixed(3)},${(a + .02).toFixed(3)},q)-smoothstep(${(b - .03).toFixed(3)},${(b + .03).toFixed(3)},q)`).join('+');
const ICE = NOISE + ENV + `varying vec2 vUv; uniform sampler2D tA; uniform mat4 uInv,uVP; uniform vec3 uCam,uPos; uniform mat3 uRot; uniform float uR,uRel,uT,uHi,uLod,uAmb,uWet,uBub; uniform vec4 uL[${NL}],uCut; uniform float uFr[${NL}];
float stone(vec3 p){ float d=length(p)-${CORE.toFixed(2)}; for(int i=0;i<${NL};i++){ float e=length(p-uL[i].xyz)-uL[i].w; float h=max(.17-abs(d-e),0.)/.17; d=min(d,e)-h*h*.0425; } return d; }
float map(vec3 p){ return max(stone(p),dot(p,uCut.xyz)-uCut.w); }
vec3 grad(vec3 p){ vec2 e=vec2(1.,-1.)*.004; return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx)); }
float cloudy(float q){ return clamp(${LAY},0.,1.); }
vec3 behind(vec3 p,vec3 d){ vec3 w=transpose(uRot)*d; vec4 c=uVP*vec4(transpose(uRot)*p*uR+uPos+w*uR*7.,1.); vec2 u=c.xy/c.w*.5+.5; vec2 e=smoothstep(vec2(0.),vec2(.12),u)*smoothstep(vec2(1.),vec2(.88),u); float k=c.w>0.?e.x*e.y:0.; return mix(env(w),textureLod(tA,clamp(u,0.,1.),uLod).rgb,k*.8); }
void main(){ vec4 w=uInv*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam); vec3 o=uRot*(uCam-uPos)/uR,d=uRot*rd; float b=dot(o,d),D=b*b-dot(o,o)+1.1; if(D<0.) discard; D=sqrt(D); if(-b+D<0.) discard;
  float t=max(-b-D,0.),m=1.; vec3 p; for(int i=0;i<70;i++){ p=o+d*t; m=map(p); if(m<.0012||t>-b+D) break; t+=m*.92; } if(m>.01) discard;
  vec3 L=uRot*eSun,n0=grad(p); bool face=dot(p,uCut.xyz)-uCut.w>stone(p)+.0005; float clF=1.; if(face){ float s0=stone(p),l0=length(p); clF=cloudy(l0/(l0-s0)*uRel+(N(p*.8+.1).r-.5)*.045); }   // ring under this point of the cut face
  float hl0=max(-uHi,0.)*(face?1.-clF:0.); vec4 a1=Ns(p*.9+.2),a2=Ns(p*2.3); vec3 n=normalize(n0+((a1.xyz-a1.yzx)*.17+(a2.xyz-a2.yzx)*.13)*(face?.3:1.));
  if(uWet>0.&&!face){ vec4 r=Ns(vec3(p.x*2.2,p.y*.8+uT*.05,p.z*2.2)); n=normalize(n+(r.yzw-r.zwy)*.10*uWet); }
  float cs=max(dot(-d,n),0.),F=.02+.98*pow(1.-cs,5.); vec3 refl=env(transpose(uRot)*reflect(d,n)); vec3 rr=refract(d,n,1./1.31);
  // walk through the ice: white where air is trapped, clear elsewhere
  float ds=.062,jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uT*7.)); vec3 q=p+rr*(.012+ds*jit*.6),acc=vec3(0.),last=vec3(99.); float T=1.,len=0.;
  vec3 white=eSunC*.36+(eUp+eMid)*.13*uAmb; float hc=max(uHi,0.),hl=max(-uHi,0.);
  for(int i=0;i<34;i++){ float s=stone(q),mm=max(s,dot(q,uCut.xyz)-uCut.w); if(mm>.002||T<.02) break; float lq=length(q),qq=lq/(lq-s)*uRel; vec4 nn=N(q*.8+.1),n2=N(q*2.6); qq+=(nn.r-.5)*.045;
    float cl=cloudy(qq); float sp=Ns(q/(lq+.02)*.55).b; float sig=cl*(.7+7.*n2.g*n2.g+10.*smoothstep(.42,.85,nn.b)*smoothstep(.3,.75,sp))+.18+2.*smoothstep(.6,.8,nn.g*.6+n2.b*.4); sig*=(1.-.55*hl*cl)*(1.-.9*hl0); if(uCut.w<5.) sig*=smoothstep(.42,.16,uCut.w-dot(q,uCut.xyz)); float s2=stone(q+L*.28); float li=mix(.13,1.5,smoothstep(-.52,.16,s2));
    vec3 c=white*li*mix(vec3(.74,.88,1.),vec3(1.),cl); c*=1.+hc*(cl*.45-(1.-cl)*.45)-hl*cl*.5; float a=1.-exp(-sig*ds); acc+=T*a*c; T*=1.-a;
    const float FQ=17.; vec3 ce=floor(q*FQ); if(any(notEqual(ce,last))){ last=ce; vec3 h=h3(ce+91.); vec3 cc=(ce+.28+.44*h)/FQ; float keep=mix(uCut.w<5.?0.:.07,.85,cl)*uBub*(1.-hl0); float ra=(.07+.17*h.x*h.y)/FQ*step(h.z,keep); vec3 v=cc-q; float di=length(v-rr*dot(v,rr)); if(ra>0.&&di<ra&&stone(cc)<-.03){ float e=di/ra; float rim=smoothstep(.45,.95,e); vec3 bn=normalize(v-rr*dot(v,rr)+1e-5); float hi=smoothstep(.75,.95,dot(bn,normalize(L-rr*dot(L,rr))))*smoothstep(.35,.6,e)*smoothstep(.95,.75,e); acc+=T*white*(rim*.75+hi*1.8)*li; T*=mix(.72,.35,rim); } }
    q+=rr*ds; len+=ds; }
  vec3 n2=grad(q-rr*ds*.5); vec3 ou=refract(rr,-n2,1.31); vec3 bg; if(dot(ou,ou)<.01){ ou=reflect(rr,-n2); bg=env(transpose(uRot)*ou)*.75; } else bg=behind(q,ou);
  vec3 col=acc+T*bg*exp(-len*vec3(.42,.13,.06));
  float fw=0.; for(int i=0;i<${NL};i++) fw+=uFr[i]*smoothstep(uL[i].w+.16,uL[i].w-.05,length(p-uL[i].xyz)); fw=clamp(fw,0.,1.); float cr=.75+.5*Ns(p*3.1).a; col=mix(col,white*(.55+.6*max(dot(n,L),0.))*cr*1.25,fw*.85);
  if(face){ float s=stone(p),lq=length(p),qq=lq/(lq-s)*uRel+(N(p*.8+.1).r-.5)*.045; float cl=cloudy(qq); col=mix(col*(1.-.25*hc*(1.-cl)),white*(.55+.65*Ns(p*2.6).g)*(1.+.45*hc-.5*hl),cl*.6); col=mix(col,vec3(.05,.40,.62)*(.8+.4*Ns(p*1.7).g),hl0*.7);   // clear rings only: smooth blue ice
    vec3 fc=floor(p*30.),fh=h3(fc+17.); vec3 v=(fc+.3+.4*fh)/30.-p; v-=uCut.xyz*dot(v,uCut.xyz); float ra=(.12+.2*fh.x*fh.y)/30.,e=length(v)/ra; if(fh.z<.75*smoothstep(.5,.9,cl)&&e<1.){ float dk=smoothstep(1.,.8,e); col=mix(col,vec3(.13,.21,.33)+.5*white*smoothstep(.75,.3,length(v/ra-normalize(-L-uCut.xyz*dot(-L,uCut.xyz))*.45)*1.6),dk*.85); }   // trapped air
    col*=.93+.14*Ns(vec3(p.x*1.4,p.y*5.,.2)).a; }
  float half_=pow(max(dot(n,normalize(L-d)),0.),320.); col=col*(1.-F)+refl*F*(face?.5:1.)+eSunC*half_*(face?1.:7.);
  vec3 wp=transpose(uRot)*p*uR+uPos; vec4 c=uVP*vec4(wp,1.); gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.); vec2 k=vUv-.5; gl_FragColor=vec4(col*(1.-.45*dot(k,k)),1.); }`;   // slightly darker corners, as in the show
const mkIce = () => { const u = { uPos: { value: V() }, uRot: { value: new THREE.Matrix3() }, uR: { value: 1 }, uRel: { value: 1 }, uHi: { value: 0 }, uLod: { value: 3.5 }, uAmb: { value: 1 }, uWet: { value: 0 }, uBub: { value: 1 }, uL: { value: lumps.map(() => new THREE.Vector4()) }, uFr: { value: new Array(NL).fill(0) }, uCut: { value: new THREE.Vector4(0, 0, 1, 9) } };
  const m = quad(ICE, u, { depthTest: true, depthWrite: true }); m.u = u; return m; };
const ice = mkIce(), obj = new THREE.Group(); obj.add(blit, ice);
const rotAt = t => new THREE.Quaternion().setFromEuler(new THREE.Euler(.35 + .16 * Math.sin(t * .5), t * .42, .1 * Math.sin(t * .7)));
lumps.forEach((l, i) => ice.u.uL.value[i].set(l.d.x * l.c, l.d.y * l.c, l.d.z * l.c, l.w));
{ const [a, b, c, s, d] = [[1.15, 1.35, 1.6], [.42, .54, .70], [.015, .035, .075], [-.52, .72, .46], [1.7, 1.85, 2.1]]; U.eUp.value.set(...a); U.eMid.value.set(...b); U.eDn.value.set(...c); U.eSun.value.set(...s).normalize(); U.eSunC.value.set(...d); }   // light inside the cloud
const syncCam = () => { cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uInv.value.copy(U.uVP.value).invert(); };
function update(t, { pos = V(0, 0, 0), R = 1, rot = rotAt(t), rel = 1, cut = [0, 0, 1, 9], hi = 0, bub = 1 } = {}) {
  const u = ice.u; u.uPos.value.copy(pos); u.uR.value = R; u.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(rot.clone().invert())); u.uRel.value = rel; u.uHi.value = hi; u.uBub.value = bub; u.uCut.value.set(...cut);
  U.uT.value = t; bgU.uS.value = t * 2.2; bgU.uW.value = 1; syncCam(); renderer.toneMappingExposure = 1; bloom.strength = .22;
  renderer.setRenderTarget(rtA); renderer.render(back, cam); renderer.setRenderTarget(null); }
return { obj, back, update };
}
