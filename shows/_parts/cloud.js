// STORM CLOUD: a tall, puffy storm cloud with a flat top over sunny farm fields, with blue sky. It can grow from a small cloud, light up from inside, and have warm golden air rising into it.
// From: hail-custom. A whole backdrop (sky and fields included) that fills the picture, not an object. Units: 1 = 1 km. The cloud stands at x 0, z -22, from 2 km up to 11 km; the ground is y = 0.
// Use:  const K = makeCloud(); scene.add(K.obj);
//       each frame:  look(V(-3.3, .85, -9.4), V(-3.0, 1.1, -10.3), 175, 58); K.update(t);
// update(t, o): call it after look(). It also sets the exposure and the bloom. o may hold (default when left out):
//   top 11 = height in km (3.5 = small cloud)     anvil 0..1 the wide flat top (1)     warm 0..1.5 warm air rising from the fields (0)     flash 0..1 lightning inside (0)     cold 0..1 bluer light (0)
// Weak points: stay outside the cloud: inside it is only grey. The place and shape of the cloud are fixed; move the camera instead.
import { THREE, V, cam, renderer, bloom } from '/starter/stage.js';

export function makeCloud() {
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
const skyU = { uN: { value: noiseTex }, uT: { value: 0 }, uKC: { value: V() }, uKI: { value: new THREE.Matrix4() }, uTop: { value: 11 }, uAnv: { value: 1 }, uPl: { value: 0 }, uFlash: { value: 0 }, uCold: { value: 0 } };
const FRAG = NOISE + `varying vec2 vUv; uniform vec3 uKC; uniform mat4 uKI; uniform float uT,uTop,uAnv,uPl,uFlash,uCold;
const vec3 S=vec3(-.63,.53,.567); const vec2 CC=vec2(0.,-22.);
float shape(vec3 p){                                   // km inside (+) or outside (-) the smooth storm outline
  float k=clamp((p.y-2.)/(uTop-2.),0.,1.2); vec2 q=p.xz-CC; q.x-=.9*k*k;
  float r=mix(3.5,2.55,smoothstep(0.,.4,k))+.35*sin(p.y*1.5+1.)+.25*sin(p.y*3.1);
  r*=sqrt(max(0.,1.-pow(min(k,1.),7.)));
  float a=uAnv*smoothstep(.74,.9,k)*smoothstep(1.03,.97,k); q.x-=a*1.2; r=mix(r,6.2,a);
  float d=r-length(q*mix(vec2(1.),vec2(1.,1.15),a)); d=min(d,(uTop*1.02-p.y)*1.4);
  // smaller clouds standing around it
  d=max(d,.9-length((p-vec3(-3.9,2.4,-24.5))/vec3(1.4,1.,1.5))); d=max(d,1.25-length((p-vec3(4.7,2.7,-24.))/vec3(1.5,1.35,1.5)));
  return d; }
float dens(vec3 p,float s,bool fine){
  vec3 q=p-vec3(0.,uT*.035,0.); vec4 a=N(q*.105); float an=uAnv*smoothstep(uTop*.76,uTop*.9,p.y);
  float d=s+((a.g-.45)*2.3+(a.b-.45)*1.15)*(1.-.6*an);
  if(fine){ vec4 b=N(q*.37+.3); d+=((b.g-.5)*.55+(b.b-.5)*.36+(b.a-.5)*.2)*(1.-.4*an); }
  d=min(d,(p.y-2.02-.12*a.r)*2.6); return smoothstep(0.,.32,d)*mix(1.,.45,an); }
vec3 sky(vec3 d){ vec3 c=mix(vec3(.50,.70,.92),vec3(.055,.20,.55),smoothstep(0.,.62,d.y)); c=mix(c,vec3(.80,.86,.88),exp(-max(d.y,0.)*13.)*.75);
  float hz=.001+.012*Ns(vec3(d.x*.35,.3,.1)).r+.004*Ns(vec3(d.x*2.1,.7,.4)).r; return mix(c,vec3(.55,.68,.76),smoothstep(hz+.0012,hz-.0012,d.y)); }
vec3 ground(vec3 p,float dist){
  vec2 q=mat2(.92,-.39,.39,.92)*p.xz; q+=.05*sin(q.yx*2.3); vec2 g=q*vec2(1.0,1.5); g.x+=.5*h1(vec2(floor(g.y),3.)); vec2 c=floor(g),f=fract(g); float h=h1(c);
  vec3 col=h<.3?vec3(.10,.21,.035):h<.52?vec3(.17,.29,.055):h<.72?vec3(.46,.36,.11):h<.86?vec3(.27,.31,.08):vec3(.33,.25,.13);
  col*=.82+.36*h1(c+7.); float fine=exp(-dist*.35);
  col*=1.+.22*fine*sin((h<.5?q.x:q.y)*330.)+.35*(N(vec3(q*.9,.2)).r-.5)+.8*fine*(N(vec3(q*9.,.6)).r-.5);
  vec2 e=min(f,1.-f)/vec2(1.0,1.5); float hed=min(e.x,e.y); float tr=N(vec3(q*3.1,.5)).a; col=mix(col,vec3(.028,.07,.018)*(1.+tr),smoothstep(.016+.02*tr,.008+.012*tr,hed));
  float wood=smoothstep(.63,.66,Ns(vec3(q*.085,.9)).r+.12*(Ns(vec3(q*.6,.3)).r-.5)); col=mix(col,vec3(.03,.085,.02)*(.6+1.6*N(vec3(q*2.7,.1)).b),wood);
  float near=smoothstep(.05,.0,uKC.y); col=mix(col,vec3(.13,.25,.035)*(.7+.6*N(vec3(p.xz*90.,.3)).r),near);
  float sh=smoothstep(5.5,2.,length(p.xz-CC-vec2(1.5,-1.4)))*smoothstep(2.,8.,uTop); col*=1.-.5*sh;
  return mix(col*1.75,vec3(.58,.72,.82),1.-exp(-dist/38.)); }
void main(){ vec4 q=uKI*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uKC),o=uKC; float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float tg=d.y<-1e-4?-o.y/d.y:1e4; vec3 back=tg<300.?ground(o+d*tg,tg):sky(d);
  // storm cloud
  vec2 oc=o.xz-CC; float A=dot(d.xz,d.xz),B=dot(oc,d.xz),D=B*B-A*(dot(oc,oc)-90.); vec3 col=vec3(0.); float T=1.,first=60.;
  if(D>0.){ float s=sqrt(D),t0=max((-B-s)/A,0.),t1=min((-B+s)/A,tg); float ya=(1.75-o.y)/d.y,yb=(uTop+.4-o.y)/d.y; t0=max(t0,min(ya,yb)); t1=min(t1,max(ya,yb));
    float t=t0+jit*.08; float cs=dot(d,S),ph=.75+.55*pow(max(cs,0.),6.)+.25*pow(max(-cs,0.),2.);
    for(int i=0;i<120;i++){ if(t>t1||T<.015) break; vec3 p=o+d*t; float sh=shape(p);
      if(sh<-1.9){ t+=max(-sh-1.75,.1)*.8; continue; }
      float st=clamp(t*.0062,.035,.17); float de=dens(p,sh,true);
      if(de>.004){ if(T>.98) first=t; float tau=0.,sl=.16; vec3 lp=p; for(int j=0;j<5;j++){ lp+=S*sl; tau+=dens(lp,shape(lp),j<2)*sl; sl*=1.75; }
        float hh=clamp((p.y-2.)/8.,0.,1.); float li=max(exp(-tau*2.6),.42*exp(-tau*.55)); float pw=1.-.55*exp(-de*4.5);
        vec3 sunc=mix(vec3(1.,.93,.80),vec3(.86,.95,1.1),uCold)*2.15; vec3 amb=mix(vec3(.10,.125,.18),vec3(.20,.29,.46),hh);
        vec3 c=sunc*li*ph*pw+amb; c+=vec3(.7,.75,1.2)*uFlash*3.*exp(-dot(p-vec3(.6,4.6,-20.),p-vec3(.6,4.6,-20.))*.35);
        float a=1.-exp(-de*st*8.5); col+=T*a*c; T*=1.-a; }
      t+=de>.004?st:st*1.7; } }
  float hz=1.-exp(-first/130.); col=mix(col,vec3(.56,.71,.86)*(1.-T),hz); col+=back*T;
  // warm damp air rising from the fields into the cloud base: golden when warm, pale as it cools
  if(uPl>0.){ D=B*B-A*(dot(oc,oc)-32.); if(D>0.){ float s=sqrt(D),t0=max((-B-s)/A,.0),t1=min((-B+s)/A,tg); float yb=(2.35-o.y)/d.y; if(d.y>0.) t1=min(t1,yb); else t0=max(t0,yb);
    if(t1>t0){ float ds=(t1-t0)/72.,t=t0+ds*jit; vec3 pc=vec3(0.); float PT=1.;
      // six soft plumes over a low golden haze: they sway and lean inward, their puffs travel up, and they pale to mist at the cloud base
      for(int i=0;i<72;i++){ vec3 p=o+d*t; vec2 q2=p.xz-CC; float up=p.y-uT*.55; vec4 w=N(vec3(q2*.22,up*.2)); vec2 q3=q2+(w.gb-.5)*mix(1.3,.6,smoothstep(0.,1.2,p.y));   // curls most near the ground
        vec4 n=N(vec3(q3.x*.62,up*.5,q3.y*.62)); float body=0.;
        for(int j=0;j<6;j++){ float f=float(j),an=f*2.4+.25*p.y,rb=(.5+.42*f)*mix(1.,.72,smoothstep(0.,2.,p.y)); vec2 ax=rb*vec2(cos(an),sin(an))+.13*vec2(sin(up*3.4+f*1.7),cos(up*2.9+f*2.9)); float rad=.42+.2*p.y+.7*exp(-p.y*4.); body+=pow(max(1.-length(q3-ax)/rad,0.),1.6); }
        float puff=smoothstep(.34,.72,n.g*.7+n.b*.3); float de=min(body,1.)*mix(.28,1.25,puff)*smoothstep(2.35,1.7,p.y)*mix(1.,.6,smoothstep(.6,1.9,p.y))+.30*exp(-p.y*6.)*smoothstep(4.6,1.5,length(q2))*puff;
        float a=1.-exp(-de*smoothstep(0.,.15,p.y)*min(ds,.3)*1.7*uPl); vec3 c=mix(vec3(1.75,1.25,.62),vec3(1.12,1.12,1.14),smoothstep(.7,1.9,p.y)); pc+=PT*a*c; PT*=1.-a; t+=ds; }
      float vis=first<t0?0.:1.; col=mix(col,col*PT+pc,mix(vis,1.,step(.5,1.-0.*vis))*step(t0,first+2.)); } } }
  vec2 u=vUv-.5; gl_FragColor=vec4(col*(1.-.45*dot(u,u)),1.); }`;   // slightly darker corners, as in the show
const obj = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG, uniforms: skyU, depthTest: false, depthWrite: false })); obj.frustumCulled = false; obj.renderOrder = -10;
function update(t, { top = 11, anvil = 1, warm = 0, flash = 0, cold = 0 } = {}) { skyU.uT.value = t; skyU.uTop.value = top; skyU.uAnv.value = anvil; skyU.uPl.value = warm; skyU.uFlash.value = flash; skyU.uCold.value = cold;
  skyU.uKC.value.copy(cam.position); skyU.uKI.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); renderer.toneMappingExposure = 1; bloom.strength = .10; }
return { obj, update };
}
