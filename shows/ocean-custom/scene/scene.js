// ocean-custom: why the sea is salty. One ray-marched world from mountain to deep sea; every frame is a pure function of t.
// Facts: SOURCES.md (NOAA whysalty, NOAA riversnotsalty, USGS why-ocean-salty). Axes: +z runs downhill to the sea, shore at z = 0,
// the sea is cut open at z = ZC, so a camera beyond it sees under the surface.
import { THREE, run, look, V, ss, mix, clamp, rng, renderer, cam, bloom, label, text, arrow, proj, at, end, atPhrase, END, grows, W, H, PI, TAU } from '/starter/stage.js';
const DUR = +(END + 2.5).toFixed(2), ZC = 6.2, VX = 1.0, VZ = 5.45, AA = 3;
bloom.strength = .22; bloom.threshold = 1.15;

// ---------- when: every time comes from a spoken word ----------
const T = {
  taste: atPhrase('you just cannot'), rain: atPhrase('it starts with'), rainWord: at('rain'), rock: atPhrase('rain is very'), acid: at('acidic'), wears: at('wears'), takes: at('takes'), minerals: at('minerals'),
  streams: at('streams'), pass: atPhrase('pass them on'), billions: at('billions'), year: end('year'), fresh: atPhrase('so why does'), freshW: at('fresh'), rinse: atPhrase('because the rain'), rinsing: at('rinsing'),
  never: atPhrase('the salt never'), build: atPhrase('build up'), ocean: atPhrase('the ocean is different'), line: atPhrase('it is the end'), lineEnd: end('line'), water: atPhrase('water has one'), lifts: at('lifts'),
  but: atPhrase('but salt'), fly: at('fly'), leaves: atPhrase('the water leaves'), stays2: atPhrase('salt stays behind'), then: atPhrase('then that same'), falls: at('falls'), back: atPhrase('goes back'),
  deep: atPhrase('the deep sea'), hot: atPhrase('hot water'), gushes: at('gushes'), floorE: end('floor'), years: atPhrase('this has gone'), byears: atPhrase('billions of years'), keep: atPhrase('keep the sea'), salty: end('salty'),
  ever: atPhrase('it is not getting'), settle: atPhrase('salt also settles'), settles: at('settles'), fast: atPhrase('as fast'), arrives: at('arrives'), arrivesE: end('arrives'), passing: atPhrase('so a river'), left: atPhrase('the ocean is where'), leftW: at('left'),
};
const env = (t, a, b, f = .4) => ss(a, a + f, t) * (1 - ss(b - f, b, t));
// ---------- how much: main quantities, 0..1 ----------
const Q = {
  storm: t => Math.max(env(t, T.rain - .2, T.fresh, 1), env(t, T.then, T.deep + .6, .9)),                          // dark cloud over the mountains
  rain: t => Math.max(env(t, T.rainWord, T.billions + .3, .5), env(t, T.falls, T.deep + .4, .5)),                  // rain in the mountains
  rinse: t => env(t, T.rinse + .15, T.ocean, .5),                                                                  // rain on the lower river
  erode: t => clamp((t - T.wears) / (T.streams - T.wears)),                                                         // steady clock: chips and pits share it
  gloom: t => env(t, T.rinse - 1.1, T.ocean + .5, .9),                                                             // cloud over the lower river: there before its rain, gone after it
  vapour: t => ss(T.lifts - .1, T.lifts + .3, t) * (1 - ss(T.then + .6, T.then + 1.6, t)),
  vapTop: t => .05 + 2.7 * (1 - (1 - clamp((t - T.lifts + .1) / (T.but + .9 - T.lifts))) ** 1.8),
  vent: t => .22 + .78 * env(t, T.hot, T.ever, .7),
  settle: t => .12 + .88 * env(t, T.ever - .3, T.passing + 1.0, 1.0),                                               // out: down to the floor
  arrive: t => env(t, T.ever - .3, T.passing + 1.0, 1.0),                                                          // in: same rise and fall as settle, so the sea stays level
  deposit: t => clamp((t - T.settles) / (T.passing + .8 - T.settles)),                            // the layer on the floor: only grows
  seaSalt: () => 1,                                                                                              // the sea is salty from the first frame and stays level
};
const eons = t => clamp((t - T.years + .3) / (T.ever + .2 - T.years + .3));                                          // 'years' shot: stars wheel, moon shadows sweep, the range wears down; light level stays even

// ---------- shared GLSL: the same river maths places the land, the water and the salt ----------
const GL = `
precision highp float; precision highp sampler2D; precision highp sampler3D;
#define PI 3.14159265
#define TAU 6.2831853
const float ZC=${ZC.toFixed(2)}, VX=${VX.toFixed(2)}, VZ=${VZ.toFixed(2)};
float sat(float x){return clamp(x,0.,1.);}
float S(float a,float b,float x){float k=clamp((x-a)/(b-a),0.,1.);return k*k*(3.-2.*k);}
uint hu(uint x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
float h1(vec2 p){ivec2 i=ivec2(floor(p));return float(hu(uint(i.x)*1597334677U^hu(uint(i.y)*3812015801U)))/4294967295.;}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+vec2(913.,-377.)));}
float Rm(float z){float q=max(-z,0.);return S(0.,2.2,q)*(.58*sin(z*1.05+.4)+.17*sin(z*2.3+1.));}
float lvl(float z){float q=max(-z,0.);return .014*q+.07*pow(max(q-5.,0.),1.45);}
float wM(float z){float q=max(-z,0.);return .014*sat((12.4-q)/4.)+(.012+.11*exp(-q*.15)+.40*exp(-q*2.0))*S(11.2,5.6,q)+.010*S(8.,5.,q)+max(z,0.)*1.3;}
const vec4 TJ=vec4(-3.4,-5.2,-30.,-30.),TS=vec4(1.,-1.,1.,-1.),TK=vec4(.5,.5,.42,.36),TW=vec4(.050,.085,.020,.014);
float Xt(int i,float z){float s=max(TJ[i]-z,0.);return Rm(z)+TS[i]*TK[i]*s+.13*sin(z*2.7+float(i)*2.)*S(0.,1.6,s);}
float wT(int i,float z){return TW[i]*sat((z-TJ[i]+3.4)/3.2);}                 // long even taper: a thread at the head, full width where it joins
const vec3 VB=vec3(VX,-2.30,VZ);const float VK=1.5;            // vents: base point and size
vec3 vq(vec3 p){return VB+(p-VB)/VK;}
`;
// ---------- small GPU bakery ----------
const quadG = new THREE.PlaneGeometry(2, 2), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VS = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (frag, uniforms = {}, o = {}) => { const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: GL + 'varying vec2 vUv;\n' + frag, uniforms, depthTest: false, depthWrite: false, ...o }), q = new THREE.Mesh(quadG, m); q.frustumCulled = false; s.add(q); s.u = uniforms; return s; };
const rt = (w, h, type, o = {}) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const paint = (scene, target, clear = true) => { const a = renderer.autoClear; renderer.autoClear = clear; renderer.setRenderTarget(target); renderer.render(scene, ortho); renderer.setRenderTarget(null); renderer.autoClear = a; };
renderer.getContext().getExtension('OES_texture_float_linear'); renderer.getContext().getExtension('EXT_float_blend');

// tileable noise: R, G = broad fractal noise, B = fine grain, A = round tree crowns (64 per side)
const tN = rt(2048, 2048, THREE.HalfFloatType, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
paint(pass(`
vec2 gr(vec2 i,float per,float s){float a=h1(mod(i,per)+s*131.)*TAU;return vec2(cos(a),sin(a));}
float pn(vec2 p,float per,float s){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(gr(i,per,s),f),dot(gr(i+vec2(1,0),per,s),f-vec2(1,0)),u.x),mix(dot(gr(i+vec2(0,1),per,s),f-vec2(0,1)),dot(gr(i+1.,per,s),f-1.),u.x),u.y);}
float fb(vec2 p,float per,int n,float s){float a=0.,b=.5;for(int i=0;i<n;i++){a+=b*pn(p*per,per,s+float(i));per*=2.;b*=.52;}return a;}
void main(){vec2 p=vUv;float c=0.;vec2 q=p*64.,i=floor(q);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=i+vec2(x,y),w=mod(g,64.),o=h2(w+7.);float r=.40+.38*h1(w+51.);vec2 dv=q-g-o;float an=atan(dv.y,dv.x);float d=length(dv)/r*(1.+.10*sin(an*5.+o.x*9.)+.07*sin(an*9.+o.y*20.));if(h1(w+17.)>.22)c=max(c,pow(max(1.-d,0.),.72)*(.5+.5*h1(w+91.)));}
 gl_FragColor=vec4(.5+.85*fb(p,8.,8,1.),.5+.85*fb(p,8.,8,40.),.5+.9*fb(p,64.,5,80.),c);}`), tN);

// land height (R), distance to the nearest stream bank (G, negative = in the channel), woodland (B), cliff/rock (A). x -9..9, z -18..8
const tH = rt(2048, 3072, THREE.FloatType);
paint(pass(`
vec3 nd(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);float a=h1(i),b=h1(i+vec2(1,0)),c=h1(i+vec2(0,1)),d=h1(i+1.);
 return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
const mat2 M=mat2(.8,-.6,.6,.8);
float mt(vec2 p){float a=0.,b=1.;vec2 d=vec2(0);for(int i=0;i<8;i++){vec3 n=nd(p);d+=n.yz;a+=b*n.x/(1.+dot(d,d));b*=.5;p=M*p*2.;}return a;}
float fb(vec2 p,int n){float a=0.,b=.5;for(int i=0;i<n;i++){a+=b*nd(p).x;b*=.5;p=M*p*2.03;}return a;}
void main(){float x=vUv.x*18.-9.,z=vUv.y*26.-18.,q=-z;vec2 p=vec2(x,z);
 float dR=(Rm(z+.02)-Rm(z-.02))/.04,w=wM(z),sd=abs(x-Rm(z))/sqrt(1.+dR*dR)-w,ww=w;
 for(int i=0;i<4;i++)if(z<TJ[i]+.02){float k=dR+TS[i]*TK[i],wi=wT(i,z),e=abs(x-Xt(i,z))/sqrt(1.+k*k)-wi;if(e<sd){sd=e;ww=wi;}}
 float d=max(sd,0.),n=fb(p*1.3+4.,6),n2=fb(p*.55+19.,5);
 float bank=.010+mix(.03,.075,S(.35,.65,n))*S(0.,mix(.07,.40,S(.4,.66,n2)*S(-6.,-1.,z)+.0),d);
 bank+=S(5.5,7.5,q)*S(12.6,10.5,q)*(.20*S(.012,.20,d)+.16*S(.1,.5,d))*(.55+.9*n);     // the streams lie in cut valleys
 float hills=S(.12,1.8,d)*(S(.8,4.5,q)*.62*n2*(.6+.8*n)+.04*n);
 float val=mix(S(0.,1.,pow(d/1.5,.85)),1.,S(12.,14.5,q));
 float mou=S(4.8,12.5,q+.9*(n2-.5))*val*(2.25*mt(p*.50+vec2(3.7,8.2))+.1);
 float cape=S(1.0,2.5,abs(x-.1)+.5*(n2-.5))*S(1.2,-.4,z+.8*(n-.5)-.25*abs(x))*(.18+.6*n)*S(-3.2,-.8,z);     // rocky headlands on both sides of the bay
 float land=lvl(z)+bank+hills+mou+cape*S(.15,.7,d);
 if(sd<0.){float u=clamp(1.+sd/max(ww,.001),0.,1.);land=lvl(z)+mix(-max(ww*.32,.028*S(.006,.022,ww))*S(-12.6,-11.0,z),.010,u*u*u);}
 float zc=.55*(n2-.5)+.22*(n-.5)+.18*sin(x*2.1)-.9*S(1.,2.4,abs(x-.1))*-1.;zc*=S(.2,.9,abs(x));
 float s=z-zc;
 float sea=-.085*max(s,0.)-.05*S(0.,.4,s)-.55*S(1.6,3.2,s)-1.42*S(2.9,4.9,s)+(.10*(n-.5)+.12*(n2-.5))*S(.8,3.,s);
 sea-=.10*S(.0,1.4,s);if(z<2.2)sea=min(sea,mix(sea,-.13-.05*max(z,0.),S(.10,-.12,abs(x-Rm(z))-(.42+.5*max(z,0.)))*S(-1.,-.2,z)));
 sea=max(sea,-2.32+.09*(n-.5)+.10*(n2-.5));
 sea+=.13*exp(-dot(p-vec2(VX,VZ),p-vec2(VX,VZ))*3.)*(.7+.6*n)+.10*S(3.,5.,z)*S(.62,.8,fb(p*2.2+40.,6));
 float rg=1.-abs(2.*fb(p*1.5+11.,6)-.98)*2.2,vd=length(p-vec2(VX,VZ));sea+=S(3.9,4.9,z)*mix(.25,1.,S(.35,1.0,vd))*mix(.45,1.,S(.5,1.3,length(p-vec2(-.45,5.9))))*(.18*S(.35,1.,rg)+.30*S(.50,.74,fb(p*1.1+63.,5)));     // rough deep floor: ridges and outcrops
 float h=mix(land,sea,S(-.42,.05,s));
 float wood=S(.40,.62,fb(p*.9+70.,5)+.12*S(1.,4.,q))*S(.03,.13,d-.10*(n2-.4))*S(.3,.9,-s)*S(2.0,1.3,h-.25*n);
 gl_FragColor=vec4(h,sd,wood,clamp(cape*3.+S(6.,9.,q),0.,1.));}`), tH);

// 3D noise for cloud, vapour, smoke: R fractal, G puffy cells
const t3 = (() => { const N = 64, d = new Uint8Array(N ** 3 * 2), r = rng(11), lat = p => Float32Array.from({ length: p ** 3 }, r), F = [[4, lat(4)], [8, lat(8)], [16, lat(16)], [32, lat(32)]];
  const val = ([p, L], x, y, z) => { x *= p; y *= p; z *= p; const i = x | 0, j = y | 0, k = z | 0, s = f => f * f * (3 - 2 * f), u = s(x - i), v = s(y - j), w = s(z - k), g = (a, b, c) => L[(a % p) + p * ((b % p) + p * (c % p))], m = (a, b, t) => a + (b - a) * t;
    return m(m(m(g(i, j, k), g(i + 1, j, k), u), m(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), m(m(g(i, j, k + 1), g(i + 1, j, k + 1), u), m(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w); };
  const cells = p => { const c = Array.from({ length: p ** 3 }, () => [r(), r(), r()]); return (x, y, z) => { x *= p; y *= p; z *= p; const i = x | 0, j = y | 0, k = z | 0; let b = 9; for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) for (let f = -1; f < 2; f++) { const o = c[(i + a + p) % p + p * ((j + e + p) % p + p * ((k + f + p) % p))], X = i + a + o[0] - x, Y = j + e + o[1] - y, Z = k + f + o[2] - z; b = Math.min(b, X * X + Y * Y + Z * Z); } return 1 - Math.min(1, Math.sqrt(b)); }; };
  const c1 = cells(4), c2 = cells(9);
  for (let k = 0, o = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N, z = k / N; let a = 0, b = .53; for (const f of F) { a += b * val(f, x, y, z); b *= .5; } d[o++] = 255 * clamp(a); d[o++] = 255 * clamp(.62 * c1(x, y, z) + .38 * c2(x, y, z)); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();

// ---------- uniforms ----------
const U = { tN: { value: tN.texture }, tH: { value: tH.texture }, t3: { value: t3 }, uTime: { value: 0 }, uT: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uRo: { value: V(0, 0, 0) }, uJ: { value: new THREE.Vector2() }, uW: { value: 1 }, uK: { value: 0 },
  uSun: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uDay: { value: 1 }, uStorm: { value: 0 }, uRain: { value: 0 }, uRinse: { value: 0 }, uVap: { value: 0 }, uVapTop: { value: 1 }, uVent: { value: 0 }, uSet: { value: 0 }, uEr: { value: 0 }, uErT: { value: 0 }, uHop: { value: 0 }, uWind: { value: 0 }, uLift: { value: 0 }, uArr: { value: 0 }, uDeep: { value: 0 }, uNight: { value: 0 }, uAge: { value: 0 }, uSpin: { value: 0 }, uDep: { value: 0 }, uGloom: { value: 0 }, uDepth: { value: null } };
const HEAD = `
uniform sampler2D tN,tH;uniform sampler3D t3;uniform float uTime,uT,uDay,uStorm,uRain,uRinse,uVap,uVapTop,uVent,uSet,uEr,uErT,uHop,uWind,uW,uK,uLift,uArr,uDeep,uNight,uAge,uSpin,uDep,uGloom;uniform vec3 uSun,uSunC,uRo;uniform mat4 uInv,uVP;uniform vec2 uJ;
// uAge 1..0: long ago the range stood higher, then it wears down to today's shape
vec4 Hm(vec2 p){vec4 m=textureLod(tH,vec2((p.x+9.)/18.,(p.y+18.)/26.),0.);if(uAge>.001)m.r+=max(m.r-lvl(p.y)-.1,0.)*uAge*S(-4.5,-8.,p.y)*(.06+.62*sat((textureLod(tN,p*.13+.2,0.).r-.36)*3.));return m;}
const vec2 DP=vec2(-.18,5.82);                                // the deposit on the sea floor, under the SETTLES arrow
float depo(vec2 p){vec2 q=(p-DP)/vec2(.36,.27);float n=textureLod(tN,p*.9,2.).r;return uDep*.055*exp(-dot(q,q))*(.6+.8*n);}
vec4 nz(vec2 uv,float w){return textureLod(tN,uv,log2(max(w*2048.,1.)));}
// rain rings on water: returns a slope
vec2 rings(vec2 p,float cell){vec2 r=vec2(0);for(int L=0;L<2;L++){vec2 q=p/cell+float(L)*7.3,i=floor(q);float ph=h1(i+31.*float(L)),tt=uTime*1.5+ph,e=floor(tt),f=fract(tt);vec2 c=.3+.4*h2(i+e*17.+float(L)*5.),d=fract(q)-c;float l=length(d),R=f*.3;
 r+=d/max(l,.001)*sin((l-R)*60.)*exp(-pow((l-R)*16.,2.))*(1.-f)*(1.-f);}return r;}
float rainStreaks(vec2 v,float amt){float a=0.;for(int i=0;i<4;i++){float k=1.+float(i)*.75;vec2 q=v*vec2(15.*k,1.15*k)+vec2(v.y*1.1,uTime*(5.6-.5*float(i))+float(i)*3.7);vec2 c=floor(q);q.y+=h1(vec2(c.x,float(i)*9.))*5.;c=floor(q);vec2 f=fract(q);float r=h1(c+float(i)*77.);
 a+=step(r,.6)*S(.075/k*1.6,.0,abs(f.x-.2-.6*fract(r*17.)))*S(0.,.35,f.y)*S(.9,.4,f.y)*(.24-.04*float(i));}return a*amt;}
`;

const WORLD = HEAD + `
#define PXA .00055
float wood(vec2 p,float t){return nz(p*.36,t*PXA*.36).a;}
float landH(vec2 p,float t,out vec4 m){m=Hm(p);float h=m.r;
 if(t<9.){float k=S(9.,3.,t);h+=k*(nz(p*.55,t*PXA*.55).g-.5)*(.05*S(0.,.12,m.g)+.006*S(-.02,.0,m.g)*S(-8.,-4.,p.y))*S(-.6,.1,h+.3);}
 if(m.b>.02){float w=wood(p,t);h+=m.b*.066*S(.1,.6,m.b)*w*(1.+(t<5.?1.5*(nz(p*3.1,t*PXA*3.1).b-.5)+1.1*(nz(p*7.3,t*PXA*7.3).b-.5):0.));}
 return h;}
float landS(vec2 p){return Hm(p).r;}
vec3 landN(vec2 p,float t){vec4 m;float e=max(.0045,t*.0011);return normalize(vec3(landH(p-vec2(e,0),t,m)-landH(p+vec2(e,0),t,m),2.*e,landH(p-vec2(0,e),t,m)-landH(p+vec2(0,e),t,m)));}
float waveL(float x){return .034+.011*sin(x*4.6+TAU*22.*uT)+.007*sin(x*9.7-TAU*37.*uT+1.)+.004*sin(x*21.+TAU*61.*uT)+.05*(nz(vec2(x*.13+3.*uT,.31+2.*uT),0.).r-.5);}
float sho(vec3 p){float r=1.,t=.03;for(int i=0;i<26;i++){vec3 q=p+uSun*t;float h=q.y-landS(q.xz);r=min(r,12.*h/t);t+=clamp(h*.6,.02+.02*t,.4);if(r<.0||q.y>4.)break;}return S(0.,1.,r);}
// clouds: a layer between y 2.5 and 4.1
float cov(vec2 p){float st=uStorm*exp(-pow((p.x-.1)/4.2,2.)-pow((p.y+10.)/3.6,2.));return mix(.36,.42,S(-3.,-9.,p.y))*S(3.5,-2.5,p.y)+(uRo.z<ZC?.36*S(7.,12.,p.y):0.)+.62*st+uGloom*(.5*exp(-pow(p.x/3.,2.)-pow((p.y+3.6)/2.4,2.))+.58*S(-5.,-1.,p.y)*S(34.,18.,p.y));}
float cd(vec3 p,bool det){float y=(p.y-2.45)/1.7;if(y<0.||y>1.)return 0.;float c=cov(p.xz);if(c<.03)return 0.;vec3 q=p*vec3(.21,.30,.21)+vec3(uWind,0.,uWind*.0+.3);
 vec2 n=textureLod(t3,q,0.).rg;float d=n.r*.55+n.g*.5;if(det){vec2 e=textureLod(t3,q*3.3+vec3(0.,uTime*.012,0.),0.).rg;d-=.20*(1.-e.g)+.08*e.r;}else d-=.13;
 d*=S(0.,.16,y)*S(1.,.45,y)*.35+.65;return sat((d-(.78-.62*c))*4.2)*S(0.,.1,y)*S(1.,.7,y);}
float cshad(vec3 p){float t=(2.9-p.y)/uSun.y;vec3 q=p+uSun*t;return exp(-2.2*cd(q,false)-1.2*cd(q+uSun*.7,false));}
vec3 sky(vec3 rd){float y=max(rd.y,0.);vec3 c=mix(vec3(.42,.61,.82),vec3(.055,.19,.50),pow(sat(y*1.7),.62));float s=max(dot(rd,uSun),0.);
 c=mix(c,vec3(1.0,.68,.40),(.10+.62*pow(s,6.))*exp(-y*7.));c=mix(c,vec3(.20,.25,.31)*(1.+.5*exp(-y*5.)),sat(.72*uStorm*S(.9,-.6,rd.z)+.85*uGloom));
 if(uLift>.5)c*=mix(vec3(.36,.38,.44),vec3(.17,.25,.40),S(.0,.35,y));                       // sun shot: deeper sky so the plumes show
 c=mix(c*uDay,vec3(.012,.024,.070)+vec3(.050,.085,.150)*exp(-y*4.),uNight);
 return c+uSunC*(.035*pow(s,7.)+.10*pow(s,40.)+.5*pow(s,700.)+7.*S(.99955,.9998,s))*(1.-.6*uStorm)*(1.-uNight)*(1.-.85*uGloom);}
// facing north: stars turn anticlockwise about the pole and draw short arcs, as in a long exposure
vec3 stars(vec3 rd){vec3 P=normalize(vec3(.06,.50,-.86)),X=normalize(cross(vec3(0,1,0),-P)),Y=cross(-P,X);float th=acos(clamp(dot(rd,P),-1.,1.)),ph=atan(dot(rd,Y),dot(rd,X)),w=.0085,i=floor(th/w);
 float n=floor(2.+26.*sin(th)),a=(ph-uSpin)/TAU+h1(vec2(i,3.)),u=-a*n,id=mod(floor(u),n),f=fract(u),b=h1(vec2(i,id+11.)),L=min((.05+.42*uSpin)*n/TAU,.9)*(.5+.5*b),o=(fract(th/w)-.3-.4*h1(vec2(id,i+5.)))*w;
 vec3 tint=mix(vec3(1.,.86,.68),vec3(.72,.84,1.),h1(vec2(i+9.,id)));return tint*exp(-o*o/(.00075*.00075))*sat(1.-f/L)*S(.35,1.,b)*(.35+.9*b*b)*S(.0,.12,rd.y);}
vec4 clouds(vec3 ro,vec3 rd,float tm,float dz){float a,b;if(abs(rd.y)<1e-4)rd.y=1e-4;a=(2.45-ro.y)/rd.y;b=(4.15-ro.y)/rd.y;if(a>b){float q=a;a=b;b=q;}a=max(a,0.);b=min(min(b,tm),a+15.);b=min(b,30.);if(b<=a)return vec4(0,0,0,1);
 const int N=22;float dt=(b-a)/float(N),t=a+dt*dz,T=1.;vec3 c=vec3(0);float mu=dot(rd,uSun),ph=.55+.9*pow(sat(mu*.5+.5),6.);
 for(int i=0;i<N;i++){vec3 p=ro+rd*t;float d=cd(p,true);if(d>.004){float l=cd(p+uSun*.16,false)+cd(p+uSun*.42,false)*1.5;float y=(p.y-2.45)/1.7;
  vec3 li=uSunC*exp(-l*1.7)*ph*.62*(1.-exp(-d*6.-.35))+mix(vec3(.20,.25,.33),vec3(.50,.60,.74),y)*uDay*mix(1.,.5,uStorm*S(0.,-6.,p.z));
  li=mix(li,sky(rd)*1.,1.-exp(-t*.026));float e=1.-exp(-d*dt*5.5);c+=T*e*li;T*=1.-e;if(T<.02)break;}t+=dt;}
 return vec4(c,T);}
float march(vec3 ro,vec3 rd,float t,float tm,int n){if(ro.y+rd.y*t>4.2){if(rd.y>=0.)return -1.;t=max(t,(4.2-ro.y)/rd.y);}vec4 m;float pt=t;
 for(int i=0;i<n;i++){vec3 p=ro+rd*t;if(t>tm||(p.y>4.3&&rd.y>0.))return -1.;float s=p.y-max(landH(p.xz,t,m),lvl(p.z));if(s<.00035*t+.0002){float a=pt,b=t;if(s<-.002)for(int k=0;k<7;k++){float c=.5*(a+b);vec3 q=ro+rd*c;if(q.y-max(landH(q.xz,c,m),lvl(q.z))<0.)b=c;else a=c;}return b;}pt=t;t+=max(s*.42,.0005*t+.0002);}return t;}
vec3 fogc(vec3 c,vec3 rd,float t,float y){float f=1.-exp(-t*.021*(1.+uStorm*.5)*exp(-max(y,0.)*.22));return mix(c,sky(normalize(vec3(rd.x,.012,rd.z)))*.96,f);}
vec3 landC(vec3 p,vec3 rd,float t,out vec3 N){vec4 m=Hm(p.xz);vec3 n=landN(p.xz,t);float fw=t*PXA;vec4 a=nz(p.xz*.9,fw*.9),b=nz(p.xz*4.1+.3,fw*4.1),c=nz(p.xz*.21,fw*.21);
 float bw=S(6.,.5,t)*.9;vec2 e=vec2(.0016+fw,0.);vec2 g=vec2(nz((p.xz+e.xy)*2.3,fw*2.3).r-nz((p.xz-e.xy)*2.3,fw*2.3).r,nz((p.xz+e.yx)*2.3,fw*2.3).r-nz((p.xz-e.yx)*2.3,fw*2.3).r)/(2.*e.x);
 float hgt=p.y-lvl(p.z),sl=n.y,tr=m.b>.02?wood(p.xz,t)*S(.1,.5,m.b):0.;
 n=normalize(n-vec3(g.x,0.,g.y)*(.010+.03*S(.9,.6,sl))*(1.-tr));N=n;
 float str=sin(p.y*46.+a.r*9.+c.g*14.)*.5+.5;
 vec3 rock=mix(vec3(.155,.135,.12),vec3(.36,.325,.29),sat(.25+.5*str*b.r+.9*(b.b-.4)+.5*(a.g-.5)));rock=mix(rock,vec3(.30,.235,.18),S(.5,.68,c.r)*.6);
 vec3 grass=mix(vec3(.10,.155,.035),vec3(.21,.235,.065),sat(a.r*1.5-.25+.5*(b.b-.5)));grass=mix(grass,vec3(.28,.25,.10),S(.52,.7,c.g+.2*(a.g-.5))*.7);
 vec3 sand=mix(vec3(.42,.35,.245),vec3(.60,.52,.385),b.r)*(.86+.28*b.b);
 float sea=S(-.9,.1,p.z),al=S(1.25,2.2,p.y+.5*(a.r-.5));
 vec3 col=mix(grass,rock,sat(S(.86,.66,sl+.12*(a.r-.5))+al+m.a*S(.93,.80,sl)));
 col=mix(col,mix(sand,vec3(.30,.28,.255)*(.6+.8*b.g),.55*S(-1.,-3.,p.z)),S(mix(.030,.052,S(-1.6,-.2,p.z)),.012,hgt+.06*(a.g-.5)-.004)*S(.8,.93,sl)*(1.-S(-6.,-9.,p.z)*.6));
 if(tr>0.){float v=h1(floor(p.xz*23.));vec3 lf=mix(vec3(.026,.060,.020),vec3(.095,.130,.034),sat(tr*.7+1.1*(a.r-.5)+.9*(b.b-.5)));col=mix(col,lf*(.35+.85*tr),S(.06,.35,tr)*S(.1,.35,m.b));}
 float sn=S(1.95,2.45,p.y+.5*(a.r-.5)+.25*(b.g-.5))*S(.50,.72,sl);col=mix(col,vec3(.80,.85,.92),sn);
 float wet=max(S(.022,.0,hgt),.75*S(.028,.0,p.y)*S(-1.,0.,p.z));wet=max(wet,.6*uRain*S(-2.,-7.,p.z));col*=mix(1.,.5,wet*(1.-sn));
 float sh=sho(p+n*.012)*cshad(p),ao=mix(.62,1.,sat(.5+.5*n.y))*mix(1.,.55,S(.0,.25,.12-(p.y-lvl(p.z))*.0-n.y*.12)*0.);
 float df=sat(dot(n,uSun));vec3 L=uSunC*df*sh+(vec3(.17,.25,.38)*(.5+.5*n.y)+vec3(.10,.085,.06)*sat(.5-.5*n.y+.3))*uDay*ao*(1.-.25*uStorm);
 vec3 r=col*L*1.25;vec3 hv=normalize(uSun-rd);r+=uSunC*sh*wet*.35*pow(sat(dot(n,hv)),60.);
 return r;}
// under water, starting at p0: soft blue haze, floor, vents, sun shafts
// looks of vents: black iron-sulfide chimneys and dark plumes of fine particles (https://oceanservice.noaa.gov/facts/vents.html),
// a cluster of orifices, beehives and thin spires, plume levels off below the surface (NOAA Okeanos dive summary; pmel.noaa.gov/eoi)
float chim(vec3 p){p=vq(p);float d=9.;vec4 C[5];C[0]=vec4(VX,.62,VZ,.075);C[1]=vec4(VX+.19,.40,VZ+.10,.06);C[2]=vec4(VX-.20,.33,VZ+.16,.058);C[3]=vec4(VX+.05,.22,VZ+.33,.05);C[4]=vec4(VX-.36,.17,VZ-.05,.05);
 for(int i=0;i<5;i++){float base=-2.30,y=p.y-base,hh=C[i].y;vec2 q=p.xz-C[i].xz-.035*vec2(sin(y*7.+float(i)*2.),cos(y*6.+float(i)));float k=sat(y/hh);float r=C[i].w*(1.35-.75*k+.13*sin(y*34.+float(i)*4.)+.5*exp(-y*9.));
  float e=max(length(q)-r,y-hh);e=max(e,-max(length(q)-C[i].w*.36,hh-.07-y));d=min(d,e);}
 if(d<.12){float n=abs(textureLod(t3,p*vec3(7.,2.4,7.),0.).r-.5)*.17+textureLod(t3,p*vec3(5.,1.6,5.)+.4,0.).r*.034+abs(textureLod(t3,p*vec3(17.,8.,17.),0.).r-.5)*.050;d+=n-.034;}return d*VK;}
vec3 wcol(float y){return mix(mix(vec3(.004,.050,.125),vec3(.028,.30,.44),exp(y*1.05)),vec3(.0022,.017,.040),uDeep)*uDay;}      // uDeep: far below the light
float plume(vec3 p){p=vq(p);float d=0.;vec4 C[3];C[0]=vec4(VX,-1.70,VZ,1.);C[1]=vec4(VX+.19,-1.92,VZ+.10,.8);C[2]=vec4(VX-.20,-1.99,VZ+.16,.75);
 for(int i=0;i<3;i++){float y=p.y-C[i].y;if(y<-.02)continue;float top=(.22+.62*uVent)*C[i].w,k=y/top;vec2 q=p.xz-C[i].xz-.05*vec2(sin(y*5.-uTime*1.3+float(i)*2.),cos(y*4.-uTime*1.1))*S(0.,.4,y);float r=.022+.17*pow(y,.8);
  float e=1.-length(q)/r;if(e<=0.)continue;d+=sat(e*1.8)*S(1.,.25,k)*S(-.02,.02,y)/(1.+3.*y);}
 if(d>0.){vec2 n=textureLod(t3,p*vec3(2.3,1.7,2.3)-vec3(0.,uTime*1.0,0.),0.).rg,m=textureLod(t3,p*vec3(6.,4.4,6.)-vec3(0.,uTime*2.2,0.),0.).rg;d*=sat((n.g*.7+n.r*.5+m.g*.45-.62)*3.2);}
 return d;}
vec3 seaIn(vec3 p0,vec3 rd,float dz,out float ds){float t=.0,tm=15.;int hit=0;
 if(uDeep>.5){vec3 h=p0+rd*((VZ-p0.z)/min(rd.z,-.01));float w=exp(-pow((h.x-VX)/.42,2.))*S(-1.75,-1.35,h.y)*S(-.45,-1.0,h.y)*uVent;rd.xy+=w*.030*(textureLod(t3,vec3(h.x*2.6,h.y*1.7-uTime*.55,uTime*.09),0.).rg-.5);rd=normalize(rd);}     // hot water shimmers
 if(rd.y>0.&&uDeep<.5)tm=min(tm,(-.005-p0.y)/rd.y);
 for(int i=0;i<110;i++){vec3 p=p0+rd*t;float a=(p.y-Hm(p.xz).r-depo(p.xz)-.02*(nz(p.xz*1.3,.0).r-.5))*.6,b=(uDeep>.5&&abs(p.x-VX)<1.2&&p.z>4.4&&p.y<-1.2)?chim(p)*.5:9.;float d=min(a,b);if(d<.0009+.0004*t){hit=b<a?2:1;break;}t+=max(d,.002);if(t>tm){t=tm;break;}}
 vec3 p=p0+rd*t,c;ds=t;float lamp=1./(1.+.10*t*t)*S(-.6,-1.7,p.y);
 if(hit==0){c=wcol(p.y);if(rd.y>0.&&p.y>-.05&&uDeep<.5){vec2 g=vec2(nz(p.xz*.5+vec2(4.,3.)*uT,.004).r-nz(p.xz*.5+vec2(.004,0.)+vec2(4.,3.)*uT,.004).r,nz(p.xz*.5+vec2(4.,3.)*uT,.004).r-nz(p.xz*.5+vec2(0.,.004)+vec2(4.,3.)*uT,.004).r)*60.;c=vec3(.10,.46,.56)*uDay*(.55+1.6*sat(rd.y+.3*g.x+.3*g.y))+.6*uSunC*pow(sat(dot(normalize(rd+vec3(g.x,0.,g.y)*.35),uSun)),24.);}}
 else{vec3 n;float e=.004+.001*t;vec3 al;float g1=nz(p.xz*2.7,t*PXA*2.7).b,g2=nz(p.xz*.8,t*PXA*.8).r;
  if(hit==1){vec2 ex=vec2(.012,0),ez=ex.yx;n=normalize(vec3(Hm(p.xz-ex).r+depo(p.xz-ex)-Hm(p.xz+ex).r-depo(p.xz+ex),.024,Hm(p.xz-ez).r+depo(p.xz-ez)-Hm(p.xz+ez).r-depo(p.xz+ez)));float rp=sin(p.z*75.+g2*12.+p.x*7.);rp*=S(.95,.995,n.y)*S(4.5,1.,t);n=normalize(n+vec3(.03*rp+.35*(g1-.5),0.,.11*rp+.35*(nz(p.xz*2.7+.4,t*PXA*2.7).b-.5)));al=mix(vec3(.38,.34,.27),vec3(.56,.51,.42),g1)*(.82+.4*(g2-.5));al=mix(al,vec3(.17,.155,.14),S(.90,.6,n.y));al=mix(al,vec3(.16,.12,.09),.85*uDeep*S(.55,.15,length(p.xz-vec2(VX,VZ))));al=mix(al,vec3(.98,.80,.46)*(.45+1.1*nz(p.xz*9.,t*PXA*9.).b),S(.003,.030,depo(p.xz)+.016*(g1-.5)*S(.0,.004,depo(p.xz))));}
  else{vec2 q=vec2(e,0);n=normalize(vec3(chim(p+q.xyy)-chim(p-q.xyy),chim(p+q.yxy)-chim(p-q.yxy),chim(p+q.yyx)-chim(p-q.yyx)));float v=textureLod(t3,p*vec3(3.,1.1,3.),0.).r,w=textureLod(t3,p*vec3(11.,5.,11.),0.).r;al=mix(vec3(.040,.038,.042),vec3(.125,.112,.108),S(.3,.7,w));al=mix(al,vec3(.21,.105,.050),.7*S(.54,.68,v)*S(.35,.6,w));}
  float ca=pow(sat(1.-abs(nz(p.xz*.7+vec2(5.,3.)*uT,.001).r-nz(p.xz*.8-vec2(4.,-6.)*uT,.001).g)*5.),4.)*exp(p.y*3.2)*S(7.,1.5,t)*(1.-uDeep);
  vec3 key=normalize(vec3(-.45,.75,.55));c=al*(vec3(.16,.42,.50)*exp(p.y*vec3(1.1,.45,.32))*(.55+.45*n.y)*1.6*uDay*(1.-.8*uDeep)+vec3(.35,.8,.75)*ca*1.3*uDay+lamp*vec3(1.35,1.42,1.4)*(.12+sat(dot(n,key))));
  float ab=0.;if(uDeep>.5&&p.y<-1.4)ab=S(.10,-.01,chim(p+vec3(0,.03,0)+n*.05));c*=1.-.45*ab*float(hit==1);
  if(hit==2)c+=al*vec3(.9,.42,.14)*uVent*1.4*S(-1.80,-1.66,vq(p).y)*S(.13,.05,length(vq(p).xz-VB.xz));}
 vec3 tr=exp(-t*vec3(.62,.30,.22)*(1.+1.1*uDeep));vec3 mid=wcol(p0.y+rd.y*min(t,2.2)*.5);float ry=0.;
 for(int i=0;i<7;i++){float s=min(t,5.)*(float(i)+dz)/7.;vec3 q=p0+rd*s;vec2 k=q.xz-uSun.xz/uSun.y*q.y;ry+=pow(sat(nz(vec2(k.x*.32+2.*uT,k.y*.05+uT),.002).r*1.7-.42),2.)*exp(q.y*.95);}
 c=c*tr+mid*(1.-tr)*(1.55+1.5*ry/7.*S(.1,2.,t)*2.*(1.-uDeep));
 if(uDeep>.5&&abs(p0.x+rd.x*.6-VX)<1.6&&p0.y<.5){float a=1.,dt=1.5/26.,s=dt*dz;vec3 pc=vec3(0);for(int i=0;i<26;i++){if(s>ds)break;vec3 q=p0+rd*s;float d=plume(q);if(d>.003){float e=1.-exp(-d*dt*48.);float l=sat(.55+3.*(plume(q)-plume(q+vec3(-.05,.06,.03)))/(d+.2));
   vec3 k=mix(vec3(.003,.004,.006),vec3(.045,.050,.055),l);k=mix(k,wcol(q.y)*1.2,1.-exp(-s*.22));pc+=a*e*k;a*=1.-e;if(a<.03)break;}s+=dt;}c=c*a+pc;}
 return c;}
vec3 strata(vec3 p,float fl){float d=fl-p.y,w=nz(vec2(p.x*.11,.2),0.).r*.55+nz(vec2(p.x*.5,p.y*.5),.0005).g*.10,y=p.y+w;vec4 g=nz(vec2(p.x,p.y*1.6)*.9,.0008),f=nz(vec2(p.x,p.y)*3.7,.002);
 float b=y*9.,i=floor(b),k=fract(b);vec3 a=mix(vec3(.30,.235,.17),vec3(.47,.39,.29),h1(vec2(i,3.)));a=mix(a,vec3(.20,.175,.16),S(.55,.9,h1(vec2(i,8.))));a*=mix(.72,1.05,S(0.,.14,k)*S(1.,.8,k))*(.62+.55*g.r+.45*(f.b-.4));
 vec3 bas=vec3(.115,.105,.105)*(.5+1.1*f.r+.5*(g.g-.4))*(1.-.6*S(.045,.0,abs(g.r-.5)));a=mix(a,bas,S(.42,.60,d+.3*(g.g-.5)));
 a=mix(vec3(.60,.54,.43)*(.72+.5*f.b),a,S(.03,.085,d+.02*(g.r-.5)));float rel=(nz(vec2(p.x,p.y*1.6)*.9+vec2(.002,-.003),.0008).r-g.r)*22.;
 return a*(.52+.42*rel)*vec3(.92,1.0,1.06)*(.55+.45*uDay)*(1.-.55*uDeep);}
vec3 waterC(vec3 p,vec3 ro,vec3 rd,float t,float dz,out float dep){float fw=t*PXA;vec4 m=Hm(p.xz);bool riv=m.g<.02&&p.z<.4;float rk=S(.5,-.5,p.z);
 vec2 sp=p.xz,rp=vec2(p.x-Rm(p.z),p.z);vec2 e=vec2(.0035+fw*1.5,0.);vec2 g=vec2(0);
 for(int i=0;i<3;i++){float sc=i==0?.16:(i==1?.55:1.7);vec2 o=(i==0?vec2(1.,2.):(i==1?vec2(-3.,5.):vec2(9.,11.)))*uT;float am=i==0?.10:(i==1?.055:.020);vec2 q=sp*sc+o;float c0=nz(q,fw*sc).r;vec2 d=vec2(nz(q+e.xy*sc,fw*sc).r-c0,nz(q+e.yx*sc,fw*sc).r-c0)/e.x;g+=am*d*(1.-rk);
  float rs=i==0?.5:(i==1?1.3:3.1);vec2 ro2=vec2(i==1?2.:0.,-floor(uK*rs+.5))*uT;vec2 rq=rp*vec2(1.,.62)*rs+ro2;c0=nz(rq,fw*rs).g;d=vec2(nz(rq+vec2(e.x,0.)*rs,fw*rs).g-c0,nz(rq+vec2(0.,e.x*.62)*rs,fw*rs).g-c0)/e.x;g+=(i==0?.050:(i==1?.026:.008))*d*rk*(1.+S(-7.,-10.,p.z)*1.5);}
 g*=mix(.30,1.,S(.0,.22,-rd.y))/(1.+t*.05);if(uRo.z<ZC)g/=sqrt(1.+mix(4.,14.,S(-1.,.3,p.z))*dot(g,g));if(uRinse>.01&&p.z<1.5)g+=uRinse*rings(p.xz,.085)*.42*S(7.,2.,t);
 vec3 n=normalize(vec3(-g.x,1.,-g.y));float cs=sat(dot(n,-rd));float fr=.02+.98*pow(1.-cs,5.);
 vec3 rr=reflect(rd,n);rr.y=abs(rr.y)+.01;vec3 R=sky(rr);if(t<14.){float q=march(p+vec3(0,.01,0),rr,.05,14.,34);if(q>0.){vec3 h=p+rr*q,nn;vec4 mm=Hm(h.xz);if(mm.r>lvl(h.z)){vec3 gc=mix(vec3(.10,.135,.05),vec3(.24,.22,.19),S(.7,1.6,h.y));R=mix(gc*(uSunC*.42+vec3(.2,.26,.33)*uDay),R,1.-exp(-q*.05));}}}
 vec4 cl=t<9.?clouds(p,rr,40.,dz):vec4(0,0,0,1);R=R*cl.a+cl.rgb;
 vec3 rf=refract(rd,n,1./1.33);float s=0.;vec3 q=p;for(int i=0;i<16;i++){q=p+rf*s;float h=q.y-Hm(q.xz).r;if(h<.002)break;s+=max(h*.7,.004);if(s>2.5)break;}
 dep=t+s;float fb=nz(q.xz*2.6,fw*2.6).b,f2=nz(q.xz*1.1+.2,fw).r;float seaK=S(-.5,.5,p.z);
 vec3 bed=mix(mix(vec3(.20,.17,.12),vec3(.36,.32,.25),S(.35,.65,fb)),mix(vec3(.40,.34,.24),vec3(.62,.54,.40),f2),seaK*.9+.1);
 float sh=cshad(p)*sho(p+vec3(0,.01,0));float ca=pow(sat(1.-abs(nz(q.xz*.8+vec2(5.,-9.)*uT,fw).r-nz(q.xz*.9-vec2(6.,7.)*uT,fw).g)*6.),4.);
 bed*=uSunC*sh*(.62+.55*ca*S(.0,.05,s))*.62+vec3(.22,.30,.36)*uDay;
 vec3 ab=mix(vec3(3.6,1.35,1.9),vec3(4.4,1.05,.62),seaK),sc=mix(vec3(.016,.120,.118),mix(vec3(.012,.165,.225),vec3(.004,.055,.155),S(.10,.60,s)),seaK)*(uSunC*.40*(.35+.65*sh)+.55*uDay);
 vec3 c=bed*exp(-ab*s*mix(4.6,3.6,seaK))+sc*(1.-exp(-s*mix(9.,10.,seaK)));
 c=mix(c,R,fr);vec3 hv=normalize(uSun-rd);vec3 ns=normalize(vec3(-g.x*2.2,1.,-g.y*2.2));float ndh=sat(dot(ns,hv));c+=uSunC*sh*(4.5*pow(ndh,900.)+.55*pow(ndh,110.))*(.25+fr*3.)*mix(1.,.12,S(-5.,-8.,p.z));      // no glare on the far mountain streams
 float fd=lvl(p.z)-m.r,fn=nz(p.xz*1.9+vec2(3.,-5.)*uT,fw*1.9).b,fo=seaK*S(.026,.0,fd+.006*sin(TAU*11.*uT+p.x*4.)-.012)*S(.42,.62,fn+.35*S(.03,.0,fd));
 float swash=seaK*S(.8,1.,sin(fd*95.+TAU*13.*uT+6.*nz(p.xz*.4,fw).r))*S(.075,.012,fd)*S(.40,.6,fn);
 float rap=S(-6.3,-9.,p.z)*S(.38,.6,nz(vec2(rp.x*2.6,rp.y*.9-floor(uK*.9+.5)*uT*1.),fw*2.).b+.05);
 for(int i=0;i<2;i++)if(p.z<TJ[i]-.15){float o=p.x-Xt(i,p.z),w=wT(i,p.z);rap=max(rap,.8*S(w,w*.5,abs(o))*S(TJ[i]-.1,TJ[i]-1.1,p.z)*S(.55,.72,nz(vec2(o*1.6,p.z*.35-floor(uK*.6+.5)*uT),fw).b));}      // white water tumbling down the side streams
 c=mix(c,vec3(.80,.88,.92)*(uSunC*.42*sh+.42*uDay),sat(fo*.8+swash*.5+rap*.55));return c;}
vec4 shade(vec3 ro,vec3 rd,vec2 v,float dz){float t0=.02,dep=60.;vec3 c;bool done=false;bool cut=ro.z>ZC;float mist0=0.;
 if(cut){if(rd.z<-1e-4){float tp=(ZC-ro.z)/rd.z;vec3 p=ro+rd*tp;float wl=uDeep>.5?50.:waveL(p.x);float fl=Hm(vec2(p.x,ZC-.01)).r+depo(vec2(p.x,ZC-.01))+.02*(nz(vec2(p.x,ZC)*1.3,0.).r-.5);mist0=tp;
   if(p.y<wl){done=true;if(p.y<fl){c=strata(p,fl);dep=tp;}else{float ds;c=seaIn(p,rd,dz,ds);dep=tp+ds;float ed=wl-p.y;c+=vec3(.30,.55,.60)*uDay*(.55*S(.012,.0,abs(ed-.008))+.22*exp(-ed*22.));}
     float pe=wl-p.y;c=mix(c,c*.93+.02,0.);}
   t0=tp;}else t0=1e3;}
 float t=-1.;if(!done){if(t0<100.)t=march(ro,rd,t0,60.,230);
  if(t<0.){c=sky(rd);if(uNight>.01&&rd.y>0.)c+=stars(rd)*uNight;dep=60.;if(rd.y<-1e-4&&t0<100.)t=-ro.y/rd.y;}else if(!cut&&rd.y<-1e-4){float k=-ro.y/rd.y,zz=ro.z+rd.z*k;if(zz>1.5&&ro.z+rd.z*t>1.2)t=k;}
  if(t>0.){vec3 p=ro+rd*t;vec4 m;float h=landH(p.xz,t,m);if(lvl(p.z)>h-.0004*t){p.y=lvl(p.z);c=waterC(p,ro,rd,t,dz,dep);}else{vec3 n;c=landC(p,rd,t,n);dep=t;}c=fogc(c,rd,max(t-mist0,0.)+mist0*.35,p.y);}
  float te=t>0.?t:60.;
  // rain curtains over the mountains and the lower river
  if(uRain+uRinse>.01){for(int i=0;i<5;i++){float zz=-11.6+1.5*float(i),k=(zz-ro.z)/rd.z;if(k<.3||k>te||rd.z>-1e-3)continue;vec3 p=ro+rd*k;if(p.y>2.9)continue;float st=nz(vec2(p.x*.55+p.y*.05+float(i)*.21,p.y*.05+uTime*.10),.002).r*.7+nz(vec2(p.x*1.9+p.y*.17,p.y*.07+uTime*.19+float(i)*.3),.002).g*.5;
    float a=uRain*exp(-pow((p.x-.1)/2.8,2.))*S(2.95,2.2,p.y)*sat((st-.46)*2.6)*.16;c=mix(c,vec3(.44,.51,.58)*uDay,a);}}
  // vapour lifting off the sea
  if(uVap>.01&&uLift>.5){                                      // sun shot: separate plumes standing on the sea, well away from the camera
   vec2 L[7];L[0]=vec2(2.7,-.46);L[1]=vec2(3.3,.52);L[2]=vec2(4.2,-1.02);L[3]=vec2(4.7,.02);L[4]=vec2(5.6,1.25);L[5]=vec2(6.4,-.62);L[6]=vec2(7.2,.75);
   vec2 D=vec2(.8415,.5403),X=vec2(-.5403,.8415);float T=1.,dt=6./34.,s=2.1+dt*dz;vec3 vc=vec3(0);
   for(int i=0;i<34;i++,s+=dt){if(s>te)break;vec3 p=ro+rd*s;if(p.y<0.||p.y>uVapTop+.1)continue;float d=0.;vec2 q=p.xz-vec2(-.75,1.);
    for(int k=0;k<7;k++){float tp=uVapTop*(.62+.38*h1(vec2(k,4.))),w=.055+.085*p.y;vec2 c=D*L[k].x-X*L[k].y+.07*vec2(sin(p.y*3.1-uTime*1.5+float(k)*2.),cos(p.y*2.7-uTime*1.3+float(k)))*S(0.,.6,p.y);float r=length(q-c)/w;d+=exp(-r*r*1.4)*S(tp,tp*.55,p.y);}
    if(d>.01){vec3 w=vec3(p.x,p.y-uTime*1.0,p.z);vec2 n=textureLod(t3,w*vec3(1.5,1.,1.5),0.).rg,m=textureLod(t3,w*vec3(4.1,2.8,4.1),0.).rg;d*=sat((n.r*.5+n.g*.55+m.g*.45-.55)*2.6);float e=1.-exp(-d*dt*6.*uVap*S(-.2,.5,p.y)*(1.-.5*S(.3,2.,p.y)));vc+=T*e*(vec3(.50,.60,.74)*uDay+uSunC*(.22+.35*pow(sat(dot(rd,uSun)),5.))*(.55+.7*m.g));T*=1.-e;if(T<.03)break;}}
   c=c*T+vc;}
  else if(uVap>.01){float a=max(t0,.15),b=min(te,a+7.);if(rd.y>0.)b=min(b,(uVapTop+.2-ro.y)/rd.y);float dt=(b-a)/16.;if(dt>0.){float s=a+dt*dz,T=1.;vec3 vc=vec3(0);float mu=pow(sat(dot(rd,uSun)),4.);
    for(int i=0;i<16;i++){vec3 p=ro+rd*s;float g=S(.5,1.6,p.z)*S(.0,.10,p.y)*S(uVapTop,uVapTop*.35,p.y);if(g>.001){vec2 n=textureLod(t3,p*vec3(.62,.26,.62)-vec3(.05*p.y,uTime*.085,0.),0.).rg,q=textureLod(t3,p*vec3(1.9,.8,1.9)-vec3(0.,uTime*.24,0.),0.).rg;float d=g*sat((n.r*.6+n.g*.45+q.g*.3-.72)*4.6);float e=1.-exp(-d*dt*(uRo.z<ZC&&rd.z>0.?1.7:1.05)*uVap);vc+=T*e*(vec3(.66,.76,.86)*uDay+uSunC*(.16+.42*mu));T*=1.-e;}s+=dt;}c=c*T+vc;}}
  vec4 cl=clouds(ro+rd*0.,rd,te,dz);if(cut){}c=c*cl.a+cl.rgb;}
 float ra=max(uRain*S(1.5,-1.,ro.z)*.8,uRinse);if(ra>.01&&!cut)c=mix(c,vec3(.72,.80,.88)*uDay,rainStreaks(v,ra));
 return vec4(c,dep);}
varying vec2 vUv;
void main(){vec2 n=vUv*2.-1.+uJ;vec4 f=uInv*vec4(n,1.,1.);vec3 rd=normalize(f.xyz/f.w-uRo);float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ.x*911.+.37*uJ.y*1920.);
 vec4 c=shade(uRo,rd,n*vec2(.5625,1.),dz);gl_FragColor=vec4(min(max(c.rgb,0.),vec3(7.)),c.a)*uW;}`;

// ---------- close view of the rock: wet granite, a rivulet, grains coming loose ----------
const ROCKH = `
float ch(float z){return .16*sin(z*1.7+.5)+.10*sin(z*3.9);}
float rlow(vec2 p){vec2 q=p*.10+.13;return -.42*p.y+.50*(textureLod(tN,q,4.).r-.5)*1.3+.20*(textureLod(tN,p*.29+.4,3.).g-.5);}
float carve(vec2 p){float d=(p.x-ch(p.y))/.30;return exp(-d*d);}
float grainT(vec2 id){return h1(id+5.);}                       // 0..1: when this grain comes loose
float loose(vec2 id){return step(h1(id+61.),.48);}
vec2 gwarp(vec2 p){return .6*(textureLod(tN,p*2.,4.5).rg-.5);}
vec2 gpos(vec2 id){vec2 s=(id+.5)/13.;for(int i=0;i<3;i++)s=(id+.5-gwarp(s))/13.;return s;}   // where grain id sits in the rock
float rwater(vec2 p){return rlow(p)-.080-.05*S(.75,.25,carve(p))+.006*(textureLod(tN,vec2(p.x*.9,p.y*.45-floor(uK*.5+.5)*uT*2.),4.).r-.5)*3.;}
float rockH(vec2 p){float c=carve(p);float h=rlow(p)-.135*c+(.036*(textureLod(tN,p*.62,3.).g-.5)+.014*(textureLod(tN,p*1.7,2.).r-.5))*(1.-.5*c);
 h-=.016*(1.-.8*c)*S(.045,.0,abs(textureLod(tN,p*.23+.61,1.).r-.5));
 vec2 q=p*13.+gwarp(p),id=floor(q),f=fract(q)-.5;float e=loose(id)*S(grainT(id)*.86,grainT(id)*.86+.05,uEr);h-=.013*e*S(.21,.08,length(f));return h;}
`;
const MACRO = HEAD + ROCKH + `
varying vec2 vUv;
vec3 msky(vec3 rd){return mix(vec3(.36,.43,.51),vec3(.17,.215,.28),S(-.1,.5,rd.y));}
float mS(vec2 p){return max(rockH(p),rwater(p));}
void main(){vec2 v=vUv*2.-1.+uJ;vec4 f=uInv*vec4(v,1.,1.);vec3 ro=uRo,rd=normalize(f.xyz/f.w-uRo),c;float t=.15,hit=0.;
 for(int i=0;i<120;i++){vec3 p=ro+rd*t;float s=p.y-mS(p.xz);if(s<.0006*t){hit=1.;break;}t+=s*.55;if(t>9.)break;}
 if(hit<.5){c=msky(rd);t=30.;}else{vec3 p=ro+rd*t;float e=.0022+.0007*t;float rh=rockH(p.xz),wh=rwater(p.xz);bool wet=wh>rh-.0006;
  vec3 n=normalize(vec3(rockH(p.xz-vec2(e,0))-rockH(p.xz+vec2(e,0)),2.*e,rockH(p.xz-vec2(0,e))-rockH(p.xz+vec2(0,e))));vec2 bp=p.xz;vec3 rf=rd;float dep=0.;
  vec3 wn=n;if(wet){vec2 g=vec2(0);float fl=floor(uK*1.+.5);for(int i=0;i<2;i++){float sc=i==0?1.3:3.4;vec2 q=p.xz*vec2(1.,.45)*sc-vec2(0.,(i==0?1.:2.)*fl*1.4)*uT;float c0=nz(q,.001).r;g+=(i==0?.024:.007)*vec2(nz(q+vec2(.004,0),.001).r-c0,nz(q+vec2(0,.004),.001).r-c0)/.004;}
   g+=rings(p.xz,.24)*.55*uRain;wn=normalize(vec3(-g.x,1.,.42-g.y));rf=refract(rd,wn,.75);float s=0.;for(int i=0;i<14;i++){vec3 q=p+rf*s;float h=q.y-rockH(q.xz);if(h<.002)break;s+=max(h*.7,.003);}dep=s;vec3 q=p+rf*s;bp=q.xz;n=normalize(vec3(rockH(bp-vec2(e,0))-rockH(bp+vec2(e,0)),2.*e,rockH(bp-vec2(0,e))-rockH(bp+vec2(0,e))));}
  // granite: grey quartz, pale and rosy feldspar, dark mica
  vec2 q=bp*85.+2.*(nz(bp*1.4,.0).rg-.5),ic=floor(q);float d1=9.,d2=9.;vec2 id=ic;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=ic+vec2(x,y);float d=length(q-g-h2(g));if(d<d1){d2=d1;d1=d;id=g;}else d2=min(d2,d);}
  float k=h1(id+9.),gr=nz(bp*3.3,.001).b;vec3 al=k<.34?vec3(.40,.39,.385):(k<.66?vec3(.50,.47,.43):(k<.93?vec3(.47,.385,.335):vec3(.32,.31,.31)));al*=(.72+.55*gr)*mix(.80,1.,S(.0,.16,d2-d1));al*=mix(.88,1.06,nz(bp*.35,.001).g*1.4-.2);
  al=mix(al,vec3(.105,.13,.055),.15*S(.56,.68,nz(bp*.5+.7,.001).r)*S(.75,.95,n.y));
  vec2 gq=bp*13.+gwarp(bp),gi=floor(gq);float er=loose(gi)*S(grainT(gi)*.86,grainT(gi)*.86+.05,uEr)*S(.22,.10,length(fract(gq)-.5));al=mix(al,vec3(.95,.72,.52)*(.7+.5*gr),.85*er);      // fresh rock under the lost grain
  al*=vec3(.42,.375,.335);vec3 L=normalize(vec3(-.62,.62,-.28));float sh=1.,st=.02;vec3 bpos=vec3(bp.x,rockH(bp),bp.y)+n*.006;for(int i=0;i<18;i++){vec3 s=bpos+L*st;float h=s.y-rockH(s.xz);sh=min(sh,9.*h/st);st+=clamp(h,.012,.12);if(sh<0.)break;}sh=S(0.,1.,sh);
  float ao=S(-.075,.03,rockH(bp)-rlow(bp)+.135*carve(bp))*.5+.5;c=al*(vec3(2.5,2.3,2.05)*sat(dot(n,L))*sh+vec3(.42,.50,.60)*(.55+.45*n.y)*ao);
  if(wet){c=c*mix(.8,1.3,S(.0,.06,dep))*exp(-dep*vec3(2.6,.5,.3))+vec3(.010,.055,.070)*(1.-exp(-dep*5.));                          // clear film: the bed shows through, thin bright threads run downhill
   vec2 w=vec2((p.x-ch(p.z))*5.,p.z*.62-floor(uK*2.2+.5)*uT);float th=nz(w*.5+.12*(nz(p.xz*.6,.0).rg-.5),.001).b,t2=nz(vec2(w.x*.23,w.y*.8),.001).r;c+=vec3(.55,.68,.74)*S(.56,.74,th)*S(.35,.62,t2)*S(.004,.03,dep)*.55;}
  vec3 fn=wet?wn:normalize(n+.35*vec3(rings(p.xz,.19).x,0.,rings(p.xz,.19).y)*uRain);float fr=.025+.97*pow(1.-sat(dot(fn,-rd)),5.);vec3 r=reflect(rd,fn);vec3 hv=normalize(L-rd);
  c+=fr*msky(r)*(wet?.8:.6)+vec3(1.9,1.85,1.75)*(sh*.5+.5)*(wet?1.4*pow(sat(dot(fn,hv)),420.)+.13*pow(sat(dot(fn,hv)),40.):.55*pow(sat(dot(fn,hv)),90.))*S(0.,1.,sat(r.y+.4));
  c=mix(c,msky(rd),1.-exp(-max(t-3.2,0.)*.42));}
 c=mix(c,vec3(.74,.81,.88),rainStreaks(v*vec2(.5625,1.)*.62,uRain)*.8);
 gl_FragColor=vec4(min(max(c,0.),vec3(7.)),t)*uW;}`;
const addOpt = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true };
const mk1 = f => { const s = new THREE.Scene(), m = new THREE.Mesh(quadG, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: GL + f, uniforms: U, depthTest: false, depthWrite: false, ...addOpt })); m.frustumCulled = false; s.add(m); return s; };
const world = mk1(WORLD), macro = mk1(MACRO);

// ---------- salt specks: one look everywhere (gold bead, bright heart). Kind: 0 river, 1 sea, 2 settling, 3 vent, 4 rising to the surface and turned back, 5 arriving from the river side ----------
const N_ = { river: 1300, sea: 5200, settle: 1300, vent: 130, hop: 750, arrive: 1100 }, nAll = Object.values(N_).reduce((a, b) => a + b);
const points = (n, kindOf, head, body, seed) => { const r = rng(seed), g = new THREE.BufferGeometry(), A = new Float32Array(n * 4), K = new Float32Array(n * 3); for (let i = 0; i < n; i++) { A.set([r(), r(), r(), r()], i * 4); K[i * 3] = kindOf(i); K[i * 3 + 1] = i; } g.setAttribute('aS', new THREE.BufferAttribute(A, 4)); g.setAttribute('position', new THREE.BufferAttribute(K, 3));
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: GL + head + `attribute vec4 aS;uniform sampler2D uDepth;varying float vA,vTw,vW;void main(){float kd=position.x,a=1.;vW=0.;vec3 p;float sz=1.;` + body + `
     vec4 c=uVP*vec4(p,1.);gl_Position=c;float d=distance(p,uRo);vec2 uv=c.xy/c.w*.5+.5;float dep=textureLod(uDepth,uv,0.).a;if(c.w<=.05||a<.004)a=0.;a*=S(-.05-.012*d,-.005,dep-d)*S(.12,.35,d);
     gl_PointSize=clamp(23./d,6.,15.)*sz*2.;vA=a;vTw=.74+1.1*pow(.5+.5*sin(uTime*(2.+3.*aS.x)+aS.y*40.),9.);if(a<=0.)gl_Position=vec4(9.,9.,9.,1.);}`,
    fragmentShader: `precision highp float;varying float vA,vTw,vW;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),k=1.-smoothstep(.27,.40,r),h=exp(-r*r*5.5)*(1.-smoothstep(.8,1.,r));
     vec3 gold=mix(vec3(1.,.50,.045),vec3(1.5,1.12,.42),smoothstep(.30,.0,length(q-vec2(-.06,-.08))))*vTw*1.15;vec3 c=gold*k+vec3(1.,.55,.10)*h*.42*(1.-k);float a=k*.96+.10*h*(1.-k);
     if(vW<-.5){k=(1.-smoothstep(.04,.17,abs(q.x)))*smoothstep(-1.,.55,q.y)*(1.-smoothstep(.75,.95,q.y));c=vec3(1.35,1.,.48)*k;a=k*.9;}                 // falling salt: bright foot, fading tail
     else if(vW>1.5){float ca=cos(vW),sa=sin(vW);vec2 u=mat2(ca,sa,-sa,ca)*q;float an=atan(u.y,u.x),R=.62/cos(mod(an+.3*sin(an),1.2566)-.6283);k=1.-smoothstep(R-.07,R,r);
      float fc=u.x*.6+u.y>.12?1.:(u.x>.05?.62:.40);vec3 g=mix(vec3(.42,.30,.23),vec3(.60,.49,.40),step(.0,u.y-u.x*.4))*fc*(1.+.25*(-q.y-q.x));c=mix(vec3(.10,.07,.05),g,smoothstep(R,R-.16,r));c*=k;a=k;}
     else if(vW>.5){k=1.-smoothstep(.5,.75,r);c=mix(vec3(.45,.55,.62),vec3(1.3),smoothstep(.5,.0,length(q-vec2(-.2,-.25))))*k*.8;a=k*.65;}
     gl_FragColor=vec4(c*vA,a*vA);}` });
  const o = new THREE.Points(g, m), s = new THREE.Scene(); o.frustumCulled = false; s.add(o); return s; };
const cum = []; { let c = 0; for (const v of Object.values(N_)) cum.push(c += v); }
const saltW = points(nAll, i => cum.findIndex(c => i < c), HEAD, `
 if(kd<.5){                                                   // carried down a stream, into the river, out to sea
  int s=int(floor(aS.x*6.))-1;if(s==2||s==3)s-=2;float f=fract(aS.y+uT*2.),z=mix(-12.8,3.2,f);float o=(aS.z*2.-1.)*.72;
  float x,w;if(s<0||s>3||z>TJ[s]){x=Rm(z);w=wM(z);}else{x=Xt(s,z);w=mix(wT(s,z),wM(z),S(TJ[s]-.5,TJ[s],z));}
  if(s>=0&&s<=3&&z>TJ[s])w=wM(z);w=min(w,1.5);p=vec3(x+o*w*(1.+.06*sin(uTime*1.3+aS.w*30.)),0.,z);
  float sink=S(.2,3.2,z)*aS.w*.7;p.y=lvl(z)-.004-.35*w*(1.-o*o)*.28*aS.w*S(1.,-.2,z)-sink-.012*S(-.2,.4,z);p.y=max(p.y,Hm(p.xz).r+.006);a=S(-12.2,-10.,z)*S(3.2,1.6,z);if(s>=0&&s<=3)a*=S(TJ[s]-3.2,TJ[s]-1.2,z);if(z<-7.)a*=S(.022,.055,w);
  if(uRo.z>ZC&&z>1.2)a*=.7;}
 else if(kd<1.5){                                             // already in the sea: always the same number, only drifting
  float z=mix(.5,ZC-.02,sqrt(aS.x)),x=mix(-3.4,3.4,aS.y);vec2 q=vec2(x,z)+.10*vec2(sin(TAU*(uT*4.+aS.z*7.)),cos(TAU*(uT*3.+aS.w*9.)));q.y=min(q.y,ZC-.01);float b=Hm(q).r;p=vec3(q.x,mix(b+.05,-.035,aS.z)+.03*sin(TAU*(uT*6.+aS.w*5.)),q.y);p.y=clamp(p.y,b+.015,-.03);}
 else if(kd<2.5){                                             // sinking to the floor, resting there, slowly covered
  float f=fract(aS.w+uT*18.),r=.40*aS.y,an=aS.x*TAU;vec2 q=fract(aS.z*13.7)<.6?DP+vec2(cos(an)*r*1.2,sin(an)*r):vec2(mix(-1.7,1.0,aS.x),mix(4.8,ZC-.012,pow(aS.y,.5)));q.y=min(q.y,ZC-.012);   // most land where the layer grows
  float b=Hm(q).r+depo(q)+.014,k=sat(f/.55);p=vec3(q.x,mix(-1.05-.55*aS.z,b,k),q.y);p.x+=.03*sin(f*14.+aS.z*9.)*(1.-k);a=S(0.,.08,f)*S(1.,.90,f)*S(aS.z-.10,aS.z+.02,uSet);if(k<1.&&uSet>.2)vW=-1.;}
 else if(kd<3.5){                                             // brought up by the hot water
  float i=floor(aS.x*3.),f=fract(aS.y+uT*13.);vec3 o=i<.5?vec3(VX,-1.70,VZ):(i<1.5?vec3(VX+.19,-1.92,VZ+.10):vec3(VX-.20,-1.99,VZ+.16));float y=f*(.25+.65*uVent)*(.7+.5*aS.z);float r=(.02+.24*pow(y,.8))*sqrt(aS.w),an=aS.z*50.+y*3.;p=o+vec3(cos(an)*r,y-.03,sin(an)*r)+.05*vec3(sin(y*5.-uTime*1.3+i*2.),0.,cos(y*4.-uTime*1.1))*S(0.,.4,y);p=VB+(p-VB)*VK;p.z=min(p.z,ZC-.01);a=S(0.,.06,f)*S(1.,.7,f)*S(aS.z-.08,aS.z,uVent*1.1-.1)*uDeep;}
 else if(kd>4.5){                                             // new salt drifting in sideways, spreading into the sea
  float f=fract(aS.y+uT*9.),x=mix(-1.75,.75,f),w=.07+.30*f*f,z=mix(5.2,ZC-.02,aS.w);p=vec3(x,-1.60+w*(aS.z*2.-1.)+.035*sin(x*5.-uTime*.9+aS.w*3.),z);a=S(0.,.06,f)*S(1.,.72,f)*S(aS.x-.08,aS.x,uArr*1.1-.1);}
 else{                                                        // drifts up with the rising water, stops under the surface, sinks back
  float x=mix(-1.6,1.2,aS.x),z=mix(5.3,ZC-.02,aS.y);float l=-.55-.5*aS.z,u=S(aS.w*.35,.55+aS.w*.35,uHop);p=vec3(x+.05*sin(uTime*.7+aS.w*20.),mix(l,-.045-.16*aS.z*aS.z,u)+.012*sin(uTime*2.+aS.w*30.)*u,z);}
 if(uRo.z>ZC&&uRo.y<0.&&kd<.5&&p.z<2.)a=0.;
 if(kd<.5)a*=mix(1.,S(-3.5,-1.5,p.z),S(ZC,ZC+4.,uRo.z))*mix(1.,S(-7.5,-5.,p.z),S(-2.2,.5,uRo.z));if(kd>.5&&kd<1.5)a*=1.-.55*uDeep;if(vW<-.5)sz=2.3;    // far streams keep no specks in the wide sea views
 if(uRo.z>ZC){float k=(ZC-uRo.z)/(p.z-uRo.z),y=uRo.y+(p.y-uRo.y)*k;if(p.z>.3){a*=mix(1.,S(.0,-.03,y),S(.3,.9,p.z));a*=mix(1.,exp(-(1.-k)*distance(p,uRo)*.33),step(y,0.));if(kd>3.5&&kd<4.5)a*=S(-.012,-.035,y);}}
 else if(p.z>-.2)a*=exp(-max(-p.y-.03,0.)*1.5);
 a*=mix(1.,.38,S(6.5,15.,distance(p,uRo)));sz*=mix(1.,.8,step(.5,kd)*step(kd,1.5));if(kd>3.5&&kd<4.5){sz=1.15;a*=S(.0,.25,uHop)*S(.2,.6,uVap+uHop*.0);}`, 5);
const NM = 2600, NC = 1110, saltM = points(NM + 420 + NC, i => i < NM ? 0 : i < NM + 420 ? 1 : 2, HEAD + ROCKH, `
 if(kd>1.5){                                                  // the grain itself: breaks out of its pit, tumbles into the water, shrinks away as its minerals dissolve
  float n=position.y-${(NM + 420).toFixed(1)};vec2 id=vec2(mod(n,30.)-15.,floor(n/30.)-25.),s=gpos(id);float ag=uHop-(grainT(id)*.86+.02)*uErT;a=loose(id)*step(0.,ag)*S(1.75,1.2,ag);ag=max(ag,0.);
  float k=1.-exp(-max(ag-.12,0.)*1.0),z=s.y+max(ag-.12,0.)*(.06+.40*k);p=vec3(mix(s.x,ch(z)+(aS.w*2.-1.)*.17,k),0.,z);p.y=max(rockH(p.xz),rwater(p.xz))+.020+.075*S(0.,.16,ag)*S(.55,.2,ag);
  sz=mix(1.5,.8,S(.35,1.6,ag))*(.75+.5*aS.z);vW=2.+aS.x*6.+ag*(3.*aS.y-1.5);}
 else if(kd<.5){vec2 id=floor(vec2(mix(-1.15,1.15,aS.x),mix(-1.9,.95,aS.y))*13.);vec2 s=gpos(id);float e=(grainT(id)*.86+.02)*uErT+.25+aS.z*.6;float now=uHop,ag=now-e;a=loose(id)*S(0.,.22,ag)*S(.0,.5,aS.w+.35)*step(0.,ag);ag=max(ag,0.);
  float k=1.-exp(-ag*1.1),z=s.y+ag*(.10+.62*k);p.z=z;p.x=mix(s.x,ch(z)+(aS.w*2.-1.)*.17,k);p.x+=.02*sin(ag*5.+aS.w*20.)*k;p.y=max(rockH(p.xz),rwater(p.xz))+.012+.03*exp(-pow((ag-.18)*8.,2.));a*=S(2.2,1.6,z);sz=1.35;}
 else{vec2 c=vec2(mix(-1.3,1.3,aS.x),mix(-2.1,1.2,aS.y));float i=floor(aS.w*70.);vec2 b=vec2(mix(-1.2,1.2,h1(vec2(i,1.))),mix(-2.,1.1,h1(vec2(i,2.))));float tt=uTime*1.6+h1(vec2(i,3.)),e=floor(tt),f=fract(tt);b+=.35*(h2(vec2(i,e))-.5);float an=aS.z*TAU,v=.10+.16*aS.x;p=vec3(b.x+cos(an)*v*f*.7,0.,b.y+sin(an)*v*f*.7);p.y=max(rockH(b),rwater(b))+f*(.42+.3*aS.y)*.8-f*f*.75;a=uRain*S(1.,.7,f)*step(f,.98)*.9;sz=.30+.2*aS.y;vW=1.;}`, 9);

// ---------- render one view: AA sub-frames added up, then the specks on top ----------
const acc = rt(W, H, THREE.HalfFloatType, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), views = [rt(W, H, THREE.HalfFloatType), rt(W, H, THREE.HalfFloatType)];
const copyU = { a: { value: acc.texture } }, copy = pass('uniform sampler2D a;void main(){gl_FragColor=vec4(texture2D(a,vUv).rgb,1.);}', copyU);
const mixU = { a: { value: views[0].texture }, b: { value: views[1].texture }, k: { value: 0 } }, final = pass('uniform sampler2D a,b;uniform float k;void main(){vec3 c=mix(texture2D(a,vUv).rgb,texture2D(b,vUv).rgb,k);vec2 q=vUv-.5;c*=1.-.35*dot(q,q)*1.4;gl_FragColor=vec4(c*1.12,1.);}', mixU);
const sunDir = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const setWorld = (t, m, sh) => { const u = U, night = sh === 'years' ? 1 : 0, e = eons(t);
  u.uTime.value = t; u.uT.value = t / DUR; u.uK.value = .55 * DUR; u.uWind.value = t / DUR + night * .5 * e;
  u.uNight.value = night; u.uAge.value = night * (1 - e); u.uSpin.value = 1.5 * e; u.uDeep.value = sh === 'vent' ? 1 : 0; u.uDep.value = Q.deposit(t); u.uGloom.value = Q.gloom(t);
  u.uSun.value = night ? sunDir(1.0 - 1.7 * e, .62) : sunDir(1.0, .43); u.uDay.value = night ? .42 : 1; if (night) u.uSunC.value.setRGB(.62, .80, 1.10); else u.uSunC.value.setRGB(2.35, 1.98, 1.5).multiplyScalar(1 - .3 * Q.storm(t) - .45 * Q.gloom(t));
  u.uStorm.value = Q.storm(t); u.uRain.value = Q.rain(t); u.uRinse.value = Q.rinse(t); u.uVap.value = Q.vapour(t); u.uVapTop.value = Q.vapTop(t); u.uVent.value = Q.vent(t); u.uSet.value = Q.settle(t); u.uEr.value = Q.erode(t);
  u.uArr.value = Q.arrive(t); u.uErT.value = T.streams - T.wears; u.uHop.value = m ? t - T.wears : ss(T.water, T.fly + .3, t); if (m) u.uRain.value = ss(T.rock - .4, T.rock + .1, t); };
const J = [[-.33, .17], [.17, .33], [.33, -.33], [-.17, -.17]];
const draw = (t, sh, pose, target) => { const m = sh === 'rock'; look(pose.p, pose.a, 175, pose.f); setWorld(t, m, sh); U.uLift.value = sh === 'sun' ? 1 : 0; U.uRo.value.copy(cam.position); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uInv.value.copy(U.uVP.value).invert(); U.uW.value = 1 / AA;
  U.uDepth.value = null; const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
  for (let i = 0; i < AA; i++) { U.uJ.value.set(J[i][0] * 2 / W, J[i][1] * 2 / H); paint(m ? macro : world, acc, i === 0); }
  U.uDepth.value = acc.texture; paint(copy, target); paint(m ? saltM : saltW, target, false); renderer.setClearColor(cc, ca); };

// ---------- camera: shots in one world. 'fly' = one unbroken move, 'mix' = short dissolve ----------
const RM = z => { const q = Math.max(-z, 0); return ss(0, 2.2, q) * (.58 * Math.sin(z * 1.05 + .4) + .17 * Math.sin(z * 2.3 + 1)); };
const P = (p, a, f) => ({ p: V(...p), a: V(...a), f }), lerp = (A, B, k) => ({ p: A.p.clone().lerp(B.p, k), a: A.a.clone().lerp(B.a, k), f: mix(A.f, B.f, k) });
const MOUTH = P([.42, .92, 2.55], [.02, .30, -1.0], 50), SUNX = Math.sin(1.0), SUNZ = Math.cos(1.0);
const WIDE = P([-.1, .9, 15.2], [0, -.35, 2], 36);
const SHOTS = [
  ['mouth', 0, 0, '', MOUTH, P([.3, .74, 2.1], [.02, .24, -1.0], 50)],
  ['taste', T.taste - .25, 1.1, 'fly', P([.12, .40, 1.25], [0, .0, -.35], 46), P([.10, .36, 1.05], [0, .0, -.45], 46)],
  ['rain', T.rain - .55, 1.45, 'fly', P([-.05, 1.35, -3.9], [-.05, 1.55, -10], 50), P([-.05, 1.55, -5.2], [-.05, 1.6, -10.5], 50)],
  ['rock', T.rock - .35, .5, 'mix', P([.25, 1.55, 2.35], [.02, .02, -.25], 40), P([.16, .82, 1.22], [.05, -.02, -.12], 38)],
  ['streams', T.streams - .35, .5, 'mix', P([.35, 2.5, -3.4], [-.1, .05, -6.4], 48), P([.35, 1.9, -3.5], [.05, .05, -6.1], 48)],                // above the place where a side stream runs down into the river
  ['billions', T.billions - .35, .5, 'mix', P([-.2, 2.3, -9.6], [.15, .1, -3.6], 46), P([-.1, 1.9, -7.6], [.1, .05, -2.0], 46)],
  ['fresh', T.fresh - .3, .45, 'mix', P([RM(-1.4) + .12, .36, -.75], [RM(-2.2), .03, -2.0], 46), P([RM(-1.6) + .1, .27, -1.0], [RM(-2.4), .03, -2.3], 46)],
  ['rinse', T.rinse - .1, .5, 'mix', P([RM(-2.7), .20, -2.75], [RM(-1.7), .0, -1.75], 50), P([RM(-2.45), .17, -2.5], [RM(-1.5), .0, -1.55], 50)],     // low over the water, looking downstream to the sea
  ['never', T.never - .1, .5, 'mix', P([RM(-1.2) + .05, .55, -.1], [RM(-2), .0, -1.6], 48), P([.1, .7, .7], [0, .0, -1.1], 48)],
  ['ocean', T.ocean - .3, 1.7, 'fly', WIDE, P([-.1, 2.1, 12.6], [0, -.55, 3.2], 36)],                                      // ends high enough to keep the river mouth in view behind the cut sea
  ['sun', T.water + .5, .5, 'mix', P([-.9, .42, .9], [-.9 + 4 * SUNX, 1.12, .9 + 4 * SUNZ], 54), P([-.6, .50, 1.1], [-.6 + 4 * SUNX, 1.25, 1.1 + 4 * SUNZ], 54)],
  ['split', T.but - .05, .5, 'mix', P([-.2, .07, ZC + 2.5], [-.2, .02, ZC - 1], 42), P([-.15, .08, ZC + 2.1], [-.15, .03, ZC - 1], 42)],
  ['cycle', T.then - .15, 1.7, 'fly', P([.0, 1.9, -2.2], [0, 1.75, -9.5], 50), P([.0, 1.75, -3.8], [-.05, 1.15, -9.0], 50)],
  ['vent', T.deep - .35, .5, 'mix', P([.55, -.75, ZC + 3.4], [.75, -1.15, ZC - 1.5], 38), P([VX - .1, -1.25, ZC + 1.95], [VX, -1.38, VZ], 38)],
  ['years', T.years - .3, .5, 'mix', P([.25, .62, 2.7], [.02, .92, -1.5], 54), P([.12, .56, 2.3], [.02, .92, -1.9], 54)],                              // night over the coast: the sky turns, the range wears down
  ['level', T.ever - .3, .5, 'mix',P([-.4, -.92, ZC + 3.3], [-.4, -1.05, ZC - 2], 40), P([-.4, -1.0, ZC + 3.0], [-.4, -1.18, ZC - 2], 40)],
  ['settle', T.settle - .2, 1.6, 'fly', P([-.45, -1.38, ZC + 2.1], [-.45, -2.12, ZC - 1.2], 40), P([-.45, -1.42, ZC + 1.9], [-.45, -2.15, ZC - 1.2], 40)],
  ['passing', T.passing + .35, .5, 'mix', P([RM(-2.0) - .12, .95, -.9], [RM(-3.6) - .22, .10, -4.0], 48), P([.25, .9, .6], [RM(-2.4) * .5, .10, -2.9], 48)],
  ['end', T.left - .2, 1.9, 'fly', MOUTH, MOUTH],
];
const poseIn = (i, t) => { const s = SHOTS[i], n = SHOTS[i + 1], b = n ? n[1] + n[2] : DUR; let k = clamp((t - s[1]) / (b - s[1])); if (s[0] === 'vent') k = ss(T.deep, T.gushes, t); if (s[0] === 'rock') k = ss(T.rock, T.takes, t); if (s[0] === 'ocean') k = ss(T.ocean, T.line, t); return lerp(s[4], s[5], k); };
const smoother = k => k * k * k * (k * (k * 6 - 15) + 10);
const idx = t => { let i = 0; while (i + 1 < SHOTS.length && SHOTS[i + 1][1] <= t) i++; return i; };
// mean subject state for selfCheck: where the camera is
const pose = t => { const i = idx(t), s = SHOTS[i]; let q = poseIn(i, t); if (s[3] === 'fly') { const k = smoother(clamp((t - s[1]) / s[2])); if (k < 1) { const a = poseIn(i - 1, t); q = lerp(a, q, k); } } return { i, q }; };

run({
  duration: DUR,
  shots: SHOTS.map(s => [s[0], +Math.max(0, s[1]).toFixed(2)]),
  events: [[.12, 'shimmer', 'river mouth'], [T.rain - .5, 'whoosh', 'fly up the river'], [T.rainWord, 'rumble', 'rain cloud'], [T.wears, 'tick', 'grains come loose'], [T.minerals, 'shimmer', 'minerals carried off'], [T.streams - .3, 'whoosh', 'down to the streams'], [T.billions, 'rise', 'billions of tonnes'], [T.ocean - .2, 'whoosh', 'pull out to the sea'],
    [T.lifts, 'rise', 'vapour lifts'], [T.fly, 'thud', 'salt stops at the surface'], [T.then, 'whoosh', 'cloud goes inland'], [T.falls, 'rumble', 'rain again'], [T.gushes, 'rumble', 'hot water gushes'], [T.byears, 'whoosh', 'years pass'], [T.settles, 'shimmer', 'specks settle'], [T.passing + .15, 'whoosh', 'back to the river'], [T.leftW, 'chime', 'end']],
  draw3D: t => { const { i, q } = pose(t), s = SHOTS[i], k = s[3] === 'mix' ? ss(s[1], s[1] + s[2], t) : 1; mixU.k.value = 0;
    if (k < 1) { draw(t, SHOTS[i - 1][0], pose1(i - 1, t), views[0]); draw(t, s[0], q, views[1]); mixU.k.value = k; } else draw(t, s[0], q, views[0]);
    return final; },
  overlay: t => { const GOLD = '#ffc545', on = (a, b) => env(t, a, b, .3);
    const riverAt = z => [RM(z), .014 * -z, z];
    label('DISSOLVED SALT', 540, 330, 'center', null, GOLD, on(at('salt'), T.rain - .5));
    label('SLIGHTLY ACIDIC RAIN', 540, 260, 'center', null, '#bfe6ff', on(T.acid - .15, T.wears + .2));
    label('MINERALS', 540, 260, 'center', null, GOLD, on(T.minerals, at('up')));
    text('BILLIONS OF TONNES', 540, 290, 84, '#ffffff', 'center', on(T.billions, T.fresh - .25));
    label('STILL FRESH', 540, 300, 'center', null, '#bfe6ff', on(T.freshW, T.rinsing));
    label('RAIN RINSES IT', 540, 300, 'center', null, '#bfe6ff', on(T.rinsing, at('long')));
    text('END OF THE LINE', 540, 290, 84, '#ffffff', 'center', on(atPhrase('end of the line'), T.water + .8));
    label('WATER LIFTS OFF', 540, 640, 'center', null, '#dff3ff', on(T.lifts, T.but + .5));
    label('WATER LEAVES', 540, 330, 'center', null, '#dff3ff', on(T.leaves, T.then + .2)); label('SALT STAYS', 540, 1330, 'center', null, GOLD, on(T.stays2, T.then + .2));
    label('SAME WATER', 540, 300, 'center', null, '#dff3ff', on(atPhrase('same water'), T.deep - .3));
    label('HOT WATER', 540, 330, 'center', null, '#ffb37a', on(T.hot, T.years - .2));
    text('BILLIONS OF YEARS', 540, 290, 84, '#ffffff', 'center', on(T.byears, T.ever - .2));
    const inA = on(T.arrives - .05, T.passing + .7), out = on(T.settles, T.passing + .7);        // in sideways from the river, out down to the floor
    label('SETTLES', 760, 800, 'center', null, GOLD, out); label('ARRIVES', 240, 430, 'center', null, GOLD, inA);
    arrow(760, 850, 760, 1090, GOLD, out); arrow(90, 510, 400, 510, GOLD, inA); },
  expect: [['DISSOLVED SALT', at('salt') + .5], ['SLIGHTLY ACIDIC RAIN', T.acid + .4], ['MINERALS', T.minerals + .4], ['BILLIONS OF TONNES', T.billions + .5], ['END OF THE LINE', T.lineEnd], ['WATER LEAVES', T.leaves + .5], ['SALT STAYS', T.stays2 + .5], ['HOT WATER', T.gushes + .3], ['BILLIONS OF YEARS', T.byears + .5], ['SETTLES', T.settles + .5], ['ARRIVES', T.arrives + .35]],
  selfCheck: () => { const e = [], ok = (c, m) => c || e.push(m);
    ok(Q.rain(T.rainWord - .05) === 0, 'rain falls before the word rain'); ok(Q.rain(T.rainWord + .5) > .9, 'no rain at "It starts with rain"'); ok(Q.erode(T.wears) === 0 && Q.erode(T.streams) > .99, 'erosion not tied to its words');
    ok(Q.rinse(T.rinsing) > .9, 'no rain on the river at "rinsing"'); ok(Q.vapour(T.lifts + 1) > .9 && Q.vapour(T.water) === 0, 'vapour not tied to "lifts"'); ok(Q.vent(T.gushes) > .5 && Q.vent(T.deep) < .3, 'vent not tied to "hot"'); ok(Q.settle(T.settles + 1) > .9, 'nothing settles at "settles"');
    ok(Q.seaSalt(0) === Q.seaSalt(T.ever), 'amount of salt in the sea changes'); e.push(...grows('deposit', Q.deposit, T.settle, T.passing + .85)); ok(Q.gloom(T.rinse) > .9, 'rain on the lower river without cloud');ok(Q.storm(0) === 0 && Q.storm(DUR) === 0, 'weather differs at the loop'); return e; },
});
function pose1(i, t) { return poseIn(i, t); }
