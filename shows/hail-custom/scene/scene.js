// How hail forms on a hot day. One custom scene. Every frame is a pure function of t.
// Two worlds: "macro" (1 unit = 1 cm: ice, drops, grass, hair dryer) and "km" (1 unit = 1 km: fields, warm air, storm cloud).
import { THREE, renderer, cam, run, look, bloom, V, ss, mix, clamp, curve, rng, envMap, label, arrow, proj, g, words, W, H, TAU, PI } from '/starter/stage.js';

// ---------- the story in numbers ----------
const DUR = +(words[words.length - 1].end + 2.5).toFixed(2);
const word = (s, from = 0) => words.find(w => w.start >= from && w.text.toLowerCase().replace(/[^a-z]/g, '') === s).start;
const SHOT = { open: 0, rise: 2.62, top: 12.5, drops: 14.88, grow: 19.42, hang: 24.42, dryer: 31.16, cut: 33.4, bigger: 41.86, fall: 46.95, land: 50.74, storm: 51.8 };
const HITS = [22.19, 22.5, 22.78, 22.98, 23.14, 23.3, 23.44, 23.58, 23.7, 23.8, 23.9, 24.0, 24.1, 24.2, 24.3];   // a drop touches the ice
const R0 = .27, RHIT = .036;                                                                                     // cm: first ice ball, growth per drop
const R1 = R0 + RHIT * HITS.length, RHELD = .9, RBIG = 2.2, RLAND = 2.15;
const SLOW = [[24.5, R1], [31, RHELD], [42.12, RHELD], [44.2, RBIG], [47.6, RBIG], [49.6, RLAND]];               // cm, after the hits
const size = t => t < 3 ? RLAND : t < 24.45 ? R0 + RHIT * HITS.reduce((a, h) => a + ss(h, h + .2, t), 0) : t > 53 ? RLAND : curve(SLOW, t);
const WIND = [[14, .22], [26.9, .28], [27.5, .7], [28.96, 1.15], [31.2, 1.1], [42.12, 1], [44.2, 2.2], [47, 2.2], [47.1, 3], [49.9, 3]];
const windAt = t => curve(WIND, t);
const PHASE = [0]; for (let i = 1; i <= DUR * 100; i++) PHASE.push(PHASE[i - 1] + windAt(i / 100) * .01);        // integral of the wind, so streaks never jump
const phase = t => { const x = clamp(t * 100, 0, PHASE.length - 1.001), i = Math.floor(x); return mix(PHASE[i], PHASE[i + 1], x - i); };
// ice layers from the middle (0) to the skin (1): cloudy between each pair, clear elsewhere
const LAYERS = [[-1, .17], [.36, .53], [.66, .76]];
const LAND = 50.92;                       // second landing ("not")
const FELL = 1.03;                        // first landing ("fell")
const REST = 1.75;                        // height of the stone's centre when it lies in the grass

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
const solo = m => { const s = new THREE.Scene(); s.add(m); return s; };

// ---------- km world: sky, fields, warm air, storm cloud ----------
const kcam = new THREE.PerspectiveCamera(38, W / H, .001, 400), KS = .9;
const rtK = new THREE.WebGLRenderTarget(Math.round(W * KS), Math.round(H * KS), { type: THREE.HalfFloatType, depthBuffer: false });
const skyU = { uKC: { value: V() }, uKI: { value: new THREE.Matrix4() }, uTop: { value: 11 }, uAnv: { value: 1 }, uPl: { value: 0 }, uFlash: { value: 0 }, uCold: { value: 0 } };
const skyQ = solo(quad(NOISE + `varying vec2 vUv; uniform vec3 uKC; uniform mat4 uKI; uniform float uT,uTop,uAnv,uPl,uFlash,uCold;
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
  gl_FragColor=vec4(col,1.); }`, skyU));

// ---------- layer A: background plus solid things (grass, hair dryer) ----------
const mkRT = (o = {}) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, ...o });
const rtA = mkRT({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rtA.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
const rtB = mkRT(), rtC = mkRT({ depthBuffer: false }); U.tA.value = rtA.texture;
const sA = new THREE.Scene(); sA.environment = envMap;
const bgU = { tK: { value: rtK.texture }, uKVP: { value: new THREE.Matrix4() }, uMode: { value: 0 }, uS: { value: 0 }, uW: { value: 0 }, uPan: { value: new THREE.Vector2() } };
const bgQ = quad(NOISE + `varying vec2 vUv; uniform sampler2D tK; uniform mat4 uInv,uKVP; uniform vec3 uCam; uniform float uMode,uS,uW,uT; uniform vec2 uPan;
void main(){ vec3 col; vec2 u=(vUv-.5)*vec2(1.125,2.);
  if(uMode<.5){ vec4 q=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); vec4 c=uKVP*vec4(d,1.); col=textureLod(tK,clamp(c.xy/c.w*.5+.5,.001,.999),0.).rgb; }
  else if(uMode<1.5){ // inside the cloud: drifting walls of mist, bright above, deep below
    float g=smoothstep(-1.15,1.2,u.y*.9-u.x*.55); col=mix(vec3(.018,.036,.075),vec3(.30,.43,.60),g*g);
    for(int i=0;i<5;i++){ float f=float(i); vec2 p=(u+uPan*(.25+.2*f))*(.34-.035*f); p.y*=1.-.45*clamp(uW,0.,1.); p.y-=uS*(.028+.014*f); vec4 n=Ns(vec3(p,f*.217+uT*.006)); vec4 m=Ns(vec3(p*2.9,f*.13+.5));
      float b=n.g*.62+n.b*.33+m.g*.16+m.b*.1; float a=smoothstep(.50,.86,b)*.62; float lit=smoothstep(.45,.95,b+.18*(Ns(vec3(p+vec2(.03,-.035),f*.217+uT*.006)).g-n.g)*-3.);
      col=mix(col,mix(vec3(.05,.085,.15),vec3(.60,.74,.92),g*(.35+.65*lit)),a); } }
  else { float g=smoothstep(1.3,-.9,length(u-vec2(-.1,.35))); col=mix(vec3(.02,.055,.075),vec3(.16,.36,.40),g);
    for(int i=0;i<9;i++){ float f=float(i); vec2 c=vec2(h1(vec2(f,1.))-.5,h1(vec2(f,2.))-.35)*vec2(1.3,1.7)+uPan; float r=.07+.09*h1(vec2(f,3.)); float l=length(u-c); col+=smoothstep(r,r-.02,l)*(.6+.4*smoothstep(r-.05,r,l))*mix(vec3(.10,.07,.03),vec3(.03,.09,.10),h1(vec2(f,4.))); } }
  gl_FragColor=vec4(col,1.); }`, bgU); bgQ.renderOrder = -10; sA.add(bgQ);
const keyL = new THREE.DirectionalLight('#fff4e6', 3); keyL.position.set(-6, 9, 8); sA.add(keyL, new THREE.HemisphereLight('#cfe6ff', '#3a4a52', .9));

// grass: curved blades, pushed aside where the stone lands
const grass = new THREE.Group(); sA.add(grass);
const grU = { uFlat: { value: 0 }, uStone: { value: V() }, uShock: { value: 0 } };
{ const r = rng(11), n = 34000, seg = 5, base = new THREE.PlaneGeometry(1, 1, 2, seg).translate(0, .5, 0), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const far = r() < .45, z = far ? -14 - 95 * r() ** 1.4 : 10.5 - 26 * r(), x = (r() - .5) * (22 + Math.max(0, 14 - z) * 1.15); const near = Math.hypot(x, z) < 5.5 && z > -1.5, hgt = near ? .8 + 1.1 * r() : z > 4 ? .7 + 1.1 * r() : 3.0 + 1.9 * r(); a.set([x, z, hgt, r() * TAU], i * 4); b.set([.3 + .7 * r(), r() * TAU, r(), .15 + .15 * r()], i * 4); }
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); geo.instanceCount = n;
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, ...grU }, vertexShader: `attribute vec4 iA,iB; uniform float uT,uFlat,uShock; uniform vec3 uStone; varying float vH,vS,vTint,vAcross; varying vec3 vNo,vP;
    void main(){ float k=position.y; vec2 root=iA.xy; float hgt=iA.z,az=iB.y; vec2 dir=vec2(cos(az),sin(az)); vec2 away=root-uStone.xz; float ds=length(away)+.001; away/=ds;
      float push=uFlat*smoothstep(3.6,1.2,ds); vec2 lean=mix(dir*iB.x*.75,away*1.25,push); lean+=vec2(.13,.05)*sin(uT*1.9+root.x*.22+root.y*.13+iB.z*2.)+away*uShock*exp(-ds*.16)*.8*sin(ds*.9-uT*16.);
      vec3 p=vec3(root.x,0.,root.y); float up=1.-.62*push; p.y+=hgt*k*up*(1.-.22*dot(lean,lean)*k); p.xz+=lean*hgt*k*k*.75;
      float fa=iA.w; vec3 side=vec3(cos(fa),0.,sin(fa)); float w=iB.w*(1.-pow(k,2.2))*(.75+.6*k); p+=side*position.x*2.*w*.8; p.y+=abs(position.x)*w*.5;
      vNo=normalize(vec3(-side.z,.35+k*.5,side.x)); vH=k; vTint=iB.z; vAcross=position.x; vP=p; vS=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying float vH,vS,vTint,vAcross; varying vec3 vNo,vP; uniform vec3 uStone,uCam,eSun; uniform float uFlat;
    void main(){ vec3 n=normalize(vNo); if(!gl_FrontFacing) n=-n; vec3 v=normalize(uCam-vP); vec3 c=mix(vec3(.085,.21,.022),vec3(.21,.36,.05),vTint); if(vTint>.93) c=vec3(.42,.36,.13);
      float ao=mix(.10,1.,smoothstep(0.,.85,vH)); float nl=dot(n,eSun); float li=max(nl,0.)*1.5+max(-nl,0.)*.95*vH; vec3 col=c*(li*vec3(2.1,1.95,1.5)+vec3(.35,.5,.6))*ao;
      col*=1.-.25*smoothstep(.06,.0,abs(vAcross)); float sp=pow(max(dot(n,normalize(eSun+v)),0.),40.); col+=sp*vec3(.6,.62,.5)*ao*.6;
      vec2 sh=vP.xz-uStone.xz-vec2(1.9,-1.7)*max(uStone.y,0.)*.75; float s=smoothstep(3.2,1.1,length(sh*vec2(.95,1.1)))*clamp(1.-uStone.y*.07,0.,1.); col*=1.-.72*s;
      gl_FragColor=vec4(col,1.); }` })); m.frustumCulled = false; grass.add(m);
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(400, 160).rotateX(-PI / 2).translate(0, .02, -60), new THREE.MeshBasicMaterial({ color: new THREE.Color(.018, .04, .008) })); grass.add(soil);
  // a few daisies, so it reads as a summer meadow
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6).scale(.42, .06, .16).translate(.5, 0, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, emissive: '#8d95a0', emissiveIntensity: .1 }), 26 * 13), eye = new THREE.InstancedMesh(new THREE.SphereGeometry(.24, 14, 8).scale(1, .6, 1), new THREE.MeshStandardMaterial({ color: '#ffb400', roughness: .8 }), 26), q = new THREE.Object3D(), fl = new THREE.Object3D(); fl.add(q);
  for (let i = 0; i < 26; i++) { const near = i < 5, z = near ? [-3.5, -5.5, -2.6, -8, -4.4][i] : -10 - 45 * r(), x = near ? [-3.7, 3.6, 3.9, -1.2, -5.2][i] : (r() - .5) * (14 - z * .55); fl.position.set(x, 4.3 + 1.5 * r(), z); fl.rotation.set(.35 + .5 * r(), r() * TAU, .3 * (r() - .5)); fl.scale.setScalar(.75 + .3 * r()); fl.updateMatrix();
    for (let j = 0; j < 13; j++) { q.rotation.set(.12, j / 13 * TAU, .12); q.updateMatrix(); petals.setMatrixAt(i * 13 + j, fl.matrix.clone().multiply(q.matrix)); } eye.setMatrixAt(i, fl.matrix); } petals.frustumCulled = eye.frustumCulled = false; grass.add(petals, eye); }

// hair dryer pointing up, ping pong ball above it (ball at the origin, 2 cm radius)
const dryer = new THREE.Group(); sA.add(dryer); let ball;
{ const shell = new THREE.MeshPhysicalMaterial({ color: '#c92f3f', roughness: .32, clearcoat: 1, clearcoatRoughness: .12 }), dark = new THREE.MeshPhysicalMaterial({ color: '#17191f', roughness: .45, clearcoat: .5 }), metal = new THREE.MeshStandardMaterial({ color: '#c8ccd4', metalness: 1, roughness: .28 });
  const lathe = (pts, m) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 72), m), body = new THREE.Group(); body.position.y = -8.6; dryer.add(body);   // nozzle mouth at y -8.6
  body.add(lathe([[1.75, -.6], [1.95, 0], [2.15, 0], [2.3, -.25], [2.5, -3.1], [2.62, -3.3]], dark), lathe([[2.6, -3.2], [2.85, -3.3], [2.95, -3.6], [2.95, -4], [2.85, -4.2]], metal), lathe([[2.8, -4.1], [3.05, -4.6], [3.5, -7], [3.75, -9.2], [3.75, -10.8], [3.55, -12], [3.2, -12.6]], shell), lathe([[3.25, -12.5], [3.2, -13], [2.8, -13.5], [0, -13.7]], dark));
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.6 + i * .55, .07, 8, 48).rotateX(PI / 2), metal); r.position.y = -13.75 + i * .05; body.add(r); }
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.CapsuleGeometry(.12, 1.5, 4, 10), dark); const a = PI / 2 + (i - 3) * .19; s.position.set(Math.cos(a) * 3.72, -10.6, Math.sin(a) * 3.72); body.add(s); }
  const glowIn = new THREE.Mesh(new THREE.CircleGeometry(1.8, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .7, .18) })); glowIn.position.y = -.9; body.add(glowIn);
  const hs = new THREE.Shape(); hs.absarc(0, 0, 1.5, 0, TAU); const path = new THREE.CatmullRomCurve3([V(2.4, -9.4, 0), V(5, -9.7, 0), V(8.5, -10.6, 0), V(12, -12, 0)]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 1.5, 28), shell); handle.scale.z = 1.05; body.add(handle); const cap = new THREE.Mesh(new THREE.SphereGeometry(1.5, 28, 16), dark); cap.position.set(12, -12, 0); body.add(cap);
  const grip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(6.6, -10.1, 0), V(8.5, -10.6, 0), V(10.8, -11.55, 0)]), 20, 1.68, 28), dark); body.add(grip);
  const sw = new THREE.Mesh(new THREE.CapsuleGeometry(.32, .9, 6, 14), metal); sw.position.set(5.2, -9.4, 1.45); sw.rotation.z = PI / 2 - .15; body.add(sw);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(12.6, -12.3, 0), V(13.9, -13.2, 0), V(13.6, -16, 0), V(11, -20, 0), V(9, -32, 0)]), 50, .38, 12), dark); body.add(cord);
  ball = new THREE.Group(); ball.add(new THREE.Mesh(new THREE.SphereGeometry(2, 64, 40), new THREE.MeshPhysicalMaterial({ color: '#ff7a1c', roughness: .5, clearcoat: .25, clearcoatRoughness: .5, sheen: .4 })), new THREE.Mesh(new THREE.TorusGeometry(2, .022, 6, 90), new THREE.MeshStandardMaterial({ color: '#b84f0c', roughness: .8 }))); dryer.add(ball); }

// ---------- layer B: ice, water drops, streaks ----------
const sB = new THREE.Scene();
const blit = quad('varying vec2 vUv; uniform sampler2D tA,tD; void main(){ gl_FragColor=textureLod(tA,vUv,0.); gl_FragDepth=textureLod(tD,vUv,0.).r; }', { tD: { value: rtA.depthTexture } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }); blit.renderOrder = -10; sB.add(blit);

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
  vec3 wp=transpose(uRot)*p*uR+uPos; vec4 c=uVP*vec4(wp,1.); gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.); gl_FragColor=vec4(col,1.); }`;
const mkIce = () => { const u = { uPos: { value: V() }, uRot: { value: new THREE.Matrix3() }, uR: { value: 1 }, uRel: { value: 1 }, uHi: { value: 0 }, uLod: { value: 3.5 }, uAmb: { value: 1 }, uWet: { value: 0 }, uBub: { value: 1 }, uL: { value: lumps.map(() => new THREE.Vector4()) }, uFr: { value: new Array(NL).fill(0) }, uCut: { value: new THREE.Vector4(0, 0, 1, 9) } };
  const m = quad(ICE, u, { depthTest: true, depthWrite: true }); m.u = u; sB.add(m); return m; };
const ice = mkIce(), ice2 = mkIce(); ice2.renderOrder = 1;

// lump i of the stone at time t: full size except while the drops are still arriving
const rotAt = t => new THREE.Quaternion().setFromEuler(new THREE.Euler(.35 + .16 * Math.sin(t * .5), t * .42, .1 * Math.sin(t * .7)));
const hitLump = (() => { const free = new Set(lumps.keys()); return HITS.map((h, i) => { const want = V([-.75, .8, -.25, .45, -.9, .7, 0][i % 7], [-.45, -.3, -.8, .5, .25, .1, -.2][i % 7], .55).normalize(), q = rotAt(h); let b = -1, bd = -9; for (const j of free) { const k = lumps[j].d.clone().applyQuaternion(q).dot(want); if (k > bd) { bd = k; b = j; } } free.delete(b); return b; }); })();
const lumpAge = lumps.map((_, i) => { const k = hitLump.indexOf(i); return k < 0 ? null : HITS[k]; });
function setLumps(u, t, growing) { lumps.forEach((l, i) => { const h = lumpAge[i], k = !growing ? 1 : h === null ? ss(22.4, 27, t) : ss(h - .03, h + .28, t); const c = mix(CORE - .1, l.c, k); u.uL.value[i].set(l.d.x * c, l.d.y * c, l.d.z * c, Math.max(.001, l.w * mix(.25, 1, k) * Math.min(1, k * 4))); u.uFr.value[i] = growing && h !== null ? ss(h, h + .1, t) * (1 - .8 * ss(h + .3, h + 1, t)) * (1 - ss(h + 1.2, h + 3, t)) : 0; }); }
function setIce(m, pos, R, quat, o = {}) { m.visible = true; const u = m.u; u.uPos.value.copy(pos); u.uR.value = R; u.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(quat.clone().invert())); u.uRel.value = o.rel ?? 1; u.uHi.value = o.hi ?? 0; u.uLod.value = o.lod ?? 3.5; u.uAmb.value = o.amb ?? 1; u.uWet.value = o.wet ?? 0; u.uBub.value = o.bub ?? 1; u.uCut.value.set(...(o.cut ?? [0, 0, 1, 9])); setLumps(u, o.t ?? 0, !!o.growing); }

// water drops: round, clear, wobbling; they show the scene behind them upside down
const ND = 90, dGeo = new THREE.InstancedBufferGeometry(), sph = new THREE.SphereGeometry(1, 48, 32); dGeo.index = sph.index; dGeo.setAttribute('position', sph.attributes.position);
const dA = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4), dB = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4); dGeo.setAttribute('iA', dA); dGeo.setAttribute('iB', dB);
const drops = new THREE.Mesh(dGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec4 iA,iB; varying vec3 vN,vP; varying vec4 vC; void main(){ vec3 n=position,ax=normalize(iB.xyz); float c=dot(n,ax),h=iB.w*(1.5*c*c-.5); vec3 g=iB.w*3.*c*(ax-n*c); vN=normalize(n*(1.+h)-g); vP=iA.xyz+n*(1.+h)*iA.w; vC=iA; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
  fragmentShader: NOISE + ENV + `varying vec3 vN,vP; varying vec4 vC; uniform vec3 uCam; uniform sampler2D tA; uniform mat4 uVP;
  void main(){ vec3 n=normalize(vN),v=normalize(vP-uCam); float cs=max(dot(-v,n),0.),F=.02+.98*pow(1.-cs,5.); vec3 r=refract(v,n,.752); vec3 p2=n-2.*dot(n,r)*r; vec3 o=refract(r,-p2,1.33); if(dot(o,o)<.01) o=reflect(r,-p2);
    vec4 c=uVP*vec4(vC.xyz+o*vC.w*9.,1.); vec2 u=clamp(c.xy/c.w*.5+.5,.02,.98); vec3 bg=mix(textureLod(tA,u,3.).rgb,env(o),.62); vec3 col=bg*mix(vec3(.46,.68,.74),vec3(.84,.95,.96),cs); col+=env(reflect(v,n))*F*.4;   // water: a little green-blue, dull rim, small glint
    float hi=pow(max(dot(n,normalize(eSun-v)),0.),260.); col+=eSunC*hi*3.; float ca=pow(max(dot(normalize(p2*vec3(1.,1.,-1.)),-eSun),0.),14.); col+=eSunC*ca*.2; gl_FragColor=vec4(col,1.); }` })); drops.frustumCulled = false; sB.add(drops);
let dn = 0; const putDrop = (x, y, z, r, amp = 0, ax = V(0, 1, 0)) => { if (dn >= ND || r <= 0) return; dA.setXYZW(dn, x, y, z, r); dB.setXYZW(dn++, ax.x, ax.y, ax.z, amp); };
// air bubbles leaving the clear ring
const NB = 60, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN; varying float vA; void main(){ vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*position); vA=1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vN; void main(){ vec3 n=normalize(vN); float r=pow(1.-abs(n.z),2.); float h=pow(max(dot(n,normalize(vec3(-.5,.6,.62))),0.),40.); gl_FragColor=vec4(vec3(.75,.93,1.)*(r*1.25+h*2.4+.05),1.); }' }), NB); bub.frustumCulled = false; bub.renderOrder = 5; sB.add(bub);
// streaks of mist and droplets carried by the wind; they part around the stone
const NQ = 900, sGeo = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); sGeo.index = pl.index; sGeo.setAttribute('position', pl.attributes.position); { const r = rng(5), a = new Float32Array(NQ * 4); for (let i = 0; i < a.length; i++) a[i] = r(); sGeo.setAttribute('iS', new THREE.InstancedBufferAttribute(a, 4)); }
const stU = { uPh: { value: 0 }, uV: { value: 0 }, uBox: { value: V(8, 14, 10) }, uC: { value: V() }, uObs: { value: new THREE.Vector4(0, 0, 0, 1) }, uCol: { value: V(1, 1, 1) }, uWid: { value: .03 }, uCone: { value: 0 } };
const streaks = new THREE.Mesh(sGeo, new THREE.ShaderMaterial({ uniforms: { ...U, ...stU }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 iS; uniform float uPh,uV,uWid,uCone; uniform vec3 uBox,uC,uCam; uniform vec4 uObs; varying vec2 vQ; varying float vA;
  void main(){ float sp=.65+.7*iS.w; float y=fract(iS.y+uPh*sp/uBox.y)-.5; vec3 p=uC+vec3((iS.x-.5)*uBox.x*mix(1.,1.+y,uCone),y*uBox.y,(iS.z-.5)*uBox.z*mix(1.,1.+y,uCone)); float len=(.10+.34*uV)*(.6+.8*iS.w)*uWid*22.; p.y+=position.y*len;
    vec3 q=p-uObs.xyz; float rr=length(q.xz)+.0001,R=uObs.w*1.12; float bl=exp(-q.y*q.y/(R*R)*.8); float r2=sqrt(rr*rr+R*R*bl); p.xz=uObs.xz+q.xz/rr*r2;
    vec3 side=normalize(cross(p-uCam,vec3(0.,1.,0.))); p+=side*position.x*uWid*(.5+iS.x); vQ=position.xy*2.; vA=smoothstep(.5,.36,abs(y))*(.25+.75*iS.z)*smoothstep(1.,4.,length(p-uCam)/uWid*.03); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  fragmentShader: 'varying vec2 vQ; varying float vA; uniform vec3 uCol; void main(){ float a=exp(-vQ.x*vQ.x*5.)*pow(max(1.-vQ.y*vQ.y,0.),1.5)*(.45+1.1*smoothstep(-.6,.8,vQ.y)); gl_FragColor=vec4(uCol*a*vA,1.); }' })); streaks.frustumCulled = false; streaks.renderOrder = 4; sB.add(streaks);
function setStreaks(t, o) { streaks.visible = o.amt > 0; stU.uPh.value = o.ph ?? phase(t) * (o.k ?? 4); stU.uV.value = o.v ?? windAt(t); stU.uBox.value.copy(o.box); stU.uC.value.copy(o.c ?? V(0, 0, 0)); stU.uObs.value.set(...(o.obs ?? [0, 0, 0, .001])); stU.uWid.value = o.w ?? .03; stU.uCone.value = o.cone ?? 0; stU.uCol.value.set(...(o.col ?? [.55, .7, .9])).multiplyScalar(o.amt); sGeo.instanceCount = o.n ?? NQ; }

// ---------- accumulation of sub-frames: smooth edges, motion blur, depth of field ----------
const addM = quad('varying vec2 vUv; uniform sampler2D tB; uniform float uK; void main(){ gl_FragColor=vec4(min(textureLod(tB,vUv,0.).rgb,vec3(14.))*uK,1.); }', { tB: { value: rtB.texture }, uK: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true }), addS = solo(addM);
// window frost, drawn once: red = ice, green = how early it grows (1 first). Ferns start at the picture's edges and reach inward.
const frostTex = (() => { const FW = 540, FH = 960, c = document.createElement('canvas'); c.width = FW; c.height = FH; const x = c.getContext('2d'), r = rng(23), red = []; x.fillStyle = '#000'; x.fillRect(0, 0, FW, FH); x.lineCap = 'round'; x.globalCompositeOperation = 'lighten';
  const seg = (a, b, u, v, w, d, k) => { x.strokeStyle = `rgb(0,${Math.round(255 * clamp(1 - d / 330))},0)`; x.lineWidth = w + 5; x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); red.push([a, b, u, v, w, k]); };
  const fern = (px, py, ang, len, w, d, lvl) => { const n = Math.max(2, Math.round(len / 5)), bend = (r() - .5) * .9 / n; for (let i = 0; i < n; i++) { const f = i / n, st = len / n, nx = px + Math.cos(ang) * st, ny = py + Math.sin(ang) * st; seg(px, py, nx, ny, w * (1 - .75 * f), d, lvl ? .5 + .3 * r() : .95); px = nx; py = ny; ang += bend; d += st;
    if (lvl < 2 && i > 0 && r() < (lvl ? .7 : .92)) for (const s of [-1, 1]) fern(px, py, ang + s * (1.0 + .1 * r()), len * (lvl ? .24 : .34) * (1 - .8 * f) * (.6 + .6 * r()), w * .6, d, lvl + 1); } };
  for (let i = 0; i < 74; i++) { const e = i % 4, u = r(), big = 60 + 150 * r() ** 2; if (e < 2) fern(e ? FW + 4 : -4, u * FH, (e ? PI : 0) + (r() - .5) * 1.1, big, 3, 40 * r(), 0); else fern(u * FW, e > 2 ? FH + 4 : -4, (e > 2 ? -1 : 1) * PI / 2 + (r() - .5) * 1.1, big * 1.15, 3, 40 * r(), 0); }
  for (const [a, b, u, v, w, k] of red) { x.strokeStyle = `rgb(${Math.round(255 * k)},0,0)`; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t; })();
const finU = { tC: { value: rtC.texture }, tF: { value: frostTex }, uFrost: { value: 0 }, uVeil: { value: 0 }, uVC: { value: V(.10, .15, .24) }, uCool: { value: 0 }, uExp: { value: 1 } };
const fin = solo(quad(NOISE + `varying vec2 vUv; uniform sampler2D tC,tF; uniform float uVeil,uCool,uExp,uT,uFrost; uniform vec3 uVC;
float ice(vec2 p){ vec2 f=textureLod(tF,p,0.).rg; return f.r*smoothstep(1.02-uFrost*1.02,1.08-uFrost*1.02,f.g); }
void main(){ float fr=0.,haze=0.; vec2 sl=vec2(0.);
  if(uFrost>0.){ vec2 px=vec2(1./540.,1./960.); fr=ice(vUv); sl=vec2(ice(vUv+vec2(px.x,0.))-ice(vUv-vec2(px.x,0.)),ice(vUv+vec2(0.,px.y))-ice(vUv-vec2(0.,px.y))); vec2 e=min(vUv,1.-vUv)*vec2(1.,1.78); haze=uFrost*smoothstep(.20,.0,min(e.x,e.y)-.12*(N(vec3(vUv*vec2(1.,1.78)*.9,.4)).g-.5)); }
  vec3 c=textureLod(tC,vUv+sl*.012,0.).rgb*uExp; c=mix(c,c*vec3(.72,.92,1.18),uCool); float n=Ns(vec3(vUv*vec2(.3,.5),uT*.06)).g; c=mix(c,uVC*(.75+.5*n),smoothstep(0.,1.,uVeil*(.75+.5*n)));
  c=mix(c,vec3(.42,.60,.80),haze*.45); c=c*(1.-.35*fr)+fr*vec3(.40,.52,.62)+max(dot(sl,vec2(-.7,.7)),0.)*vec3(.75,.9,1.); vec2 u=vUv-.5; c*=1.-.45*dot(u,u); gl_FragColor=vec4(c,1.); }`, finU)); fin.background = new THREE.Color(0);

const ENVS = { day: [[.20, .46, 1.0], [1.0, 1.12, 1.2], [.12, .22, .035], [-.50, .66, .56], [2.6, 2.4, 2.0]], mist: [[1.15, 1.35, 1.6], [.42, .54, .70], [.015, .035, .075], [-.52, .72, .46], [1.7, 1.85, 2.1]] };
const setEnv = k => { const [a, b, c, s, d] = ENVS[k]; U.eUp.value.set(...a); U.eMid.value.set(...b); U.eDn.value.set(...c); U.eSun.value.set(...s).normalize(); U.eSunC.value.set(...d); };

// ---------- the falling stone of the loop: one function for the opening (tau >= 0) and the ending (tau < 0) ----------
const P0 = V(0, 7.6, 0);
const bounce = (x, h = .75, d = .34) => x <= 0 ? 0 : x < d ? 4 * h * (x / d) * (1 - x / d) : x < d * 1.6 ? h * .18 * 4 * ((x - d) / (d * .6)) * (1 - (x - d) / (d * .6)) : 0;
function drop(tau) { if (tau < 0) { const s = -tau; return V(P0.x + 5.6 * s ** 2, P0.y + 5 * s + 15 * s ** 2.2, P0.z - 30 * s - 50 * s ** 2.2); }
  return tau < FELL ? V(0, mix(P0.y, REST, .42 * (tau / FELL) + .58 * (tau / FELL) ** 2), 0) : V(0, REST + bounce(tau - FELL), 0); }
const dropRot = tau => new THREE.Quaternion().setFromEuler(new THREE.Euler(.5 + 1.1 * Math.min(tau, FELL) + .35 * (1 - Math.exp(-3 * Math.max(0, tau - FELL))), .7 + .5 * Math.min(tau, FELL + .5), .25));

// ---------- cameras ----------
const G0 = { p: V(0, 5.0, 12.8), a: V(0, 6.7, 0), fov: 36 };                              // frame 0 and last frame
const KB = V(-6.2, 0, 1);                                                                // where the meadow lies in the km world
const kLook = (pos, yaw, pitch, fov) => { look(pos, V(pos.x + Math.sin(yaw) * Math.cos(pitch), pos.y + Math.sin(pitch), pos.z - Math.cos(yaw) * Math.cos(pitch)), 175, fov); };
const keys3 = (K, t) => V(curve(K.map(k => [k[0], k[1]]), t), curve(K.map(k => [k[0], k[2]]), t), curve(K.map(k => [k[0], k[3]]), t));
const smooth = (K, t, w = .45) => { let s = V(), n = 0; for (let i = -4; i <= 4; i++) { const g = 1 - Math.abs(i) / 5; s.addScaledVector(keys3(K, t + i * w / 4), g); n += g; } return s.multiplyScalar(1 / n); };   // no stop at each key
const RISE = [[2.6, KB.x, 0, KB.z], [3.6, KB.x, 0, KB.z], [5.7, 1.9, .27, -14.6],[6.7, 2.3, .4, -14.8], [8.7, 2.2, 2.0, -14.2],[10.6, .6, 3.4, 3], [12.2, .4, 3.8, 4], [13.6, 9.0, 7.4, -12.4], [15.1, 8.2, 7.8, -13.2]];   // stays outside the cloud, so its shape shows behind the frost
const AIM = [[2.6, .27, .47, 42], [4.0, .27, .47, 42], [4.8, .16, .18, 47], [5.6, -.22, .06, 50], [6.7, -.27, -.02, 52], [8.7, -.24, -.27, 52], [10.5, .01, .07, 44], [12.2, .0, .085, 44], [13.6, -.80, -.06, 46], [15.1, -.76, -.04, 44]];

const AP = .13;                                                                           // lens opening in the meadow, cm
const shotAt = t => Object.keys(SHOT).reduce((a, k) => t >= SHOT[k] ? k : a, 'open');
const hide = () => { ice.visible = ice2.visible = drops.visible = bub.visible = streaks.visible = grass.visible = dryer.visible = false; dn = 0; grass.position.y = 0; bgU.uMode.value = 1; finU.uVeil.value = 0; finU.uFrost.value = 0; finU.uCool.value = 0; finU.uExp.value = 1; skyU.uPl.value = 0; skyU.uTop.value = 11; skyU.uAnv.value = 1; skyU.uFlash.value = 0; skyU.uCold.value = 0; grU.uFlat.value = 0; grU.uShock.value = 0; grU.uStone.value.set(0, 60, 0); bgU.uPan.value.set(0, 0); keyL.intensity = 3; };
let kpos = V(), info = { n: 3, ap: 0, km: false, focus: 15 };
const meadow = (g) => { look(g.p, g.a, 175, g.fov); kpos.copy(KB); kpos.y = Math.max(g.p.y, 1) * 2e-5; };
const dropField = (() => { const r = rng(77); return Array.from({ length: 60 }, () => ({ x: (r() - .5), y: r(), z: r(), r: .07 + .2 * r() ** 2, s: r() * TAU, a: V(r() - .5, r() - .5, r() - .5).normalize() })); })();
const fieldDrops = (t, R, o = {}) => { for (const d of dropField.slice(0, o.n ?? 60)) { const z = mix(o.z0 ?? -16, o.z1 ?? -1.2, d.z), wide = (o.cz ?? 9) - z; const x = d.x * wide * .42, hh = wide * .8, y = ((d.y * hh + phase(t) * (o.k ?? 1.2) * (.7 + .5 * d.x)) % hh + hh) % hh - hh / 2; if (Math.hypot(x, y) < R && z > -3) continue; putDrop(x, y, z, d.r * (o.s ?? 1), .07 * Math.sin(t * 7 + d.s) , d.a); } };

// ---------- one state of the world at time t (sets everything) ----------
function setup(t) {
  hide(); const id = shotAt(t); U.uT.value = t >= SHOT.land ? t - DUR : t; /* cloud and grass drift match at the loop */ info = { n: 3, ap: 0, km: false, focus: 15 }; const R = size(t);
  if (id === 'open' || id === 'land') { setEnv('day'); bgU.uMode.value = 0; info.km = true; grass.visible = true; info.n = 12; info.ap = AP;
    let pos, q, k; if (id === 'open') { pos = drop(t); q = dropRot(t); const f = ss(.25, 1.25, t), push = ss(1.0, 2.7, t); k = { p: V(-.5 * push, mix(5.0, 4.7, f), mix(12.8, 11.4, push)), a: V(0, mix(6.7, 1.75, f), 0), fov: mix(36, 33, push) }; grU.uFlat.value = ss(FELL - .12, FELL + .05, t); grU.uShock.value = t > FELL ? Math.exp(-4 * (t - FELL)) : 0; }
    else { const u = t - LAND; pos = V(.1, u < 0 ? REST + 34 * -u : REST + bounce(u, .6, .3), 0); q = dropRot(Math.max(0, FELL + u)); const e = ss(49.9, 52, t); k = { p: V(1.6 - 1.0 * e, 4.4, mix(13.5, 12, e)), a: V(0, mix(3.5, 2.1, e), 0), fov: 36 }; grU.uFlat.value = ss(LAND - .1, LAND + .05, t); grU.uShock.value = u > 0 ? Math.exp(-4 * u) : 0; finU.uVeil.value = 0; skyU.uPl.value = .9; }
    meadow(k); info.focus = k.p.distanceTo(V(0, pos.y > 9 ? REST : pos.y, 0)) - 1; grU.uStone.value.copy(pos); setIce(ice, pos, R, q, { wet: 1, lod: 3.2 }); drops.visible = true;
    const t0 = id === 'open' ? FELL : LAND, w = t - t0; if (w > 0 && w < .9) { const r = rng(9); for (let i = 0; i < 22; i++) { const a = r() * TAU, v = 3 + 5 * r(), y = 1 + (6 + 8 * r()) * w - 20 * w * w; if (y > .5) putDrop(pos.x + Math.cos(a) * (1.9 + v * w), y, Math.sin(a) * (1.9 + v * w), .05 + .08 * r(), .1); } }
    // melt water running off the lower edge
    if (w > .3) for (let i = 0; i < 3; i++) { const c = ((w * .7 + i * .37) % 1), a = [.35, -.5, .05][i]; putDrop(pos.x + Math.sin(a) * 1.75, pos.y - .55 - .75 * c * c - .25 * i % .4, Math.cos(a) * 2.0, .10 * ss(0, .15, c), .12, V(0, 1, 0)); }
  } else if (id === 'rise' || id === 'top' || id === 'storm') { setEnv('day'); bgU.uMode.value = 0; info.km = true; info.n = 1;
    if (id !== 'storm') { kpos.copy(smooth(RISE, t)); kpos.y = Math.max(kpos.y, 6e-5); const A = smooth(AIM, t); kLook(V(0, 0, 0), A.x, A.y, A.z);
      skyU.uTop.value = curve([[5.9, 11], [8.6, 3.5], [8.9, 3.6], [11.9, 11]], t); skyU.uAnv.value = t < 8 ? 1 - ss(5.9, 7.5, t) : ss(10.9, 12.4, t); /* the top is out of the picture while it resets */ skyU.uPl.value = ss(3.3, 4.6, t) * 1.15 * (1 - .5 * ss(9.5, 12, t)); skyU.uCold.value = finU.uCool.value = ss(12.6, 14.2, t) * .75; finU.uVeil.value = ss(14.6, 14.87, t) * 1.35;
      if (t > 12.9) { finU.uCool.value = ss(12.6, 14.2, t); finU.uExp.value = 1 - .38 * ss(13.2, 14.6, t); finU.uFrost.value = curve([[13.0, 0], [14.0, .72], [14.8, 1]], t); }   // it gets darker and frost grows in from the edges
      if (t < 3.6) { const b = ss(2.62, 3.4, t), g = { p: V(-.5, 4.7, 11.4) }; info.n = 8; info.ap = AP * (1 - b); info.focus = 10.4; const A0 = Math.atan2(1.75 - 4.7, 11.4), pitch = mix(A0, .47, b), yaw = mix(Math.atan2(.5, 11.4), .27, b); kLook(g.p, yaw, pitch, mix(33, 42, b)); grass.visible = true; grass.position.y = -9 * ss(3.2, 3.58, t); grU.uFlat.value = 1; const p = drop(t); grU.uStone.value.copy(p); setIce(ice, p, RLAND, dropRot(t), { wet: 1, lod: 3.2 }); kpos.copy(KB); kpos.y = 1e-4; } }
    else { const tau = t - DUR, b = ss(51.8, 52.7, t), e = ss(54.5, 55.7, t), e2 = ss(53.4, 54.6, t), pitch0 = Math.atan2(2.1 - 4.4, 12), pE = Math.atan2(G0.a.y - G0.p.y, G0.p.z), up = V(.6, 4.4, 12).lerp(G0.p, ss(52.2, 53, t));
      const pitch = mix(mix(mix(pitch0, .235, b), .46, e2), pE, e) + .45 * ss(51.8, 52.1, t) * (1 - ss(52.2, 52.95, t)), yaw = mix(mix(mix(-.05, .30, b), .16, e2), 0, e), fov = mix(mix(mix(36, 58, b), 44, e2), G0.fov, e); kLook(up, yaw, pitch, fov);
      const dol = ss(52.02, 53.2, t) * (1 - ss(53.45, 54.9, t)); kpos.set(mix(KB.x, -3.3, dol), mix(1e-4, .85, dol * dol), mix(KB.z, -9.4, dol)); skyU.uPl.value = .9 + .6 * dol - .9 * ss(54.4, 55.6, t); skyU.uTop.value = 11 + .55 * ss(52.1, 53.3, t) * (1 - ss(53.8, 55.4, t));
      skyU.uFlash.value = [52.62, 52.74, 53.3].reduce((a, h) => a + (t > h ? Math.exp(-(t - h) * 13) : 0), 0) * .9; const low = dol < .05; grass.visible = low; grass.position.y = -900 * dol;   // the camera climbs, so the meadow drops away
 info.n = low ? 12 : 3; info.ap = low ? AP * (t < 53 ? 1 - b : ss(54.9, 55.5, t)) : 0; info.focus = mix(11, G0.p.distanceTo(P0) - 1, e);
      if (t > 53.6) { const p = drop(tau); grU.uStone.value.set(p.x, Math.max(p.y, 7), p.z); setIce(ice, p, RLAND, dropRot(tau), { wet: 1, lod: 3.2 }); info.n = Math.max(info.n, 5); }
      else if (t < 52.6) { const p = V(.1, REST - 900 * dol, 0); grU.uFlat.value = 1; grU.uStone.value.copy(p); setIce(ice, p, RLAND, dropRot(FELL + t - LAND), { wet: 1, lod: 3.2 }); } }
  } else if (id === 'dryer') { setEnv('mist'); bgU.uMode.value = 2; dryer.visible = true; const e = ss(SHOT.dryer, SHOT.cut, t); look(V(3.3, -6.2, mix(84, 76, e)), V(3.3, -9.6, 0), 175, 30); bgU.uPan.value.set(-.02 * t + .6, .1);   // opens wide on dryer and ball, slow push in
    const y = .55 * Math.sin((t - 31) * 5.2) + .22 * Math.sin((t - 31) * 8.3); ball.position.set(.28 * Math.sin((t - 31) * 3.7), y, 0); ball.rotation.set(t * 3.1, t * 2.2, .5); setStreaks(t, { amt: .34, v: 1.3, k: 26, box: V(5.0, 15, 4), c: V(0, -1.6, 0), obs: [ball.position.x, y, 0, 2.0], w: .13, col: [1, .74, .5], cone: .5, n: 520 }); info.n = 3;
  } else if (id === 'cut') { setEnv('mist'); const u = t - SHOT.cut, open = ss(34.02, 34.85, t) * (1 - ss(41.45, 41.84, t)), z1 = ss(36.0, 37.4, t) * (1 - ss(41.2, 41.8, t));
    bgU.uS.value = phase(t) * .8; bgU.uW.value = .3; look(V(0, mix(0, .05, z1), mix(mix(8.2, 9.8, ss(41.3, 41.86, t)), 7.4, z1)), V(0, mix(0, .02, z1), 0), 175, 30);   // centred; ends at the size the next shot starts with
    const hi = ss(36.05, 36.4, t) * (1 - ss(38.95, 39.25, t)) - ss(39.2, 39.6, t) * (1 - ss(41.3, 41.7, t)); const sway = new THREE.Quaternion().setFromEuler(new THREE.Euler(.13 * Math.sin(u * .9) - .05, .22 * Math.sin(u * .7) - .12, 0)), base = rotAt(33);
    // the cut plane faces the camera; in stone coordinates
    const n = V(0, 0, 1).applyQuaternion(base.clone().invert()), q = sway.clone().multiply(base), split = ss(33.44, 33.62, t);
    setIce(ice, V(0, 0, -.02 * split), 1, q, { hi, amb: 1.1, cut: [n.x, n.y, n.z, open > 0 ? .02 : 9], lod: 3.5 });
    if (open > 0 && open < 1) { const s2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(.2 * open, 1.5 * open, -.25 * open)); setIce(ice2, V(2.7 * open, -.15 * open, .06 + 1.5 * Math.sin(open * PI / 2)), 1, s2.multiply(q), { amb: 1.1, cut: [-n.x, -n.y, -n.z, -.02], lod: 3.5 }); }
    // bubbles slip out of the clear outer ring and away
    if (t > 39.25 && t < 42) { bub.visible = true; const r = rng(41), m = new THREE.Matrix4(); for (let i = 0; i < NB; i++) { const a = -.9 + 2.3 * r(), s = r(), st = 40.72 + .55 * r(), k = clamp((t - st) / .85), rr = mix(.72 + .1 * s, 1.42 + .2 * s, k * k * .6 + k * .4), sz = (.011 + .017 * r()) * ss(39.25, 39.7, t) * (1 - ss(.75, 1, k)); const v = V(Math.cos(a) * rr, Math.sin(a) * rr + .05 * Math.sin(9 * k + s * 6), .06).applyQuaternion(sway); m.makeScale(sz, sz, sz).setPosition(v); bub.setMatrixAt(i, m); } bub.instanceMatrix.needsUpdate = true; }
    setStreaks(t, { amt: .10, box: V(7, 10, 5), c: V(0, 0, -4), w: .02, n: 300 }); info.n = 3;
  } else if (id === 'fall') { setEnv('day'); bgU.uMode.value = 0; info.km = true; const s = t - SHOT.fall; kLook(V(0, 0, 14.6), .02 * Math.sin(t * 2), -.42, 36); kpos.set(-.6, 2.4 * (.012 / 2.4) ** (s / (SHOT.land - SHOT.fall)), -13); skyU.uPl.value = 0; skyU.uTop.value = 11;   // height shrinks by the same factor every second: the fields rush up at a steady pace
    const c = V(0, -6.2 + .22 * Math.sin(t * 3.1) + mix(5.5, 0, ss(0, .5, s)), 0); cam.updateMatrixWorld(); setIce(ice, c, R, new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 1.9, t * .8, .3)), { wet: 1.6, lod: 3 }); finU.uVeil.value = .9 * (1 - ss(SHOT.fall, SHOT.fall + .14, t)); drops.visible = true;
    const r = rng(15); for (let i = 0; i < 34; i++) { const a = r() * TAU, k = (t * (1.3 + .9 * r()) + r()) % 1, sp = r(); if (t < 48.0) { r(); continue; } const rad = R * mix(.92, .6 + .6 * sp, k); putDrop(c.x + Math.cos(a) * rad + .1 * Math.sin(k * 9 + sp * 6), c.y + R * .45 + k * 7.5, Math.sin(a) * rad, (.03 + .07 * r()) * ss(0, .1, k) * ss(48, 48.5, t), .18); }
    setStreaks(t, { amt: .34, k: 18, box: V(12, 22, 12), c: V(0, -4, 0), obs: [c.x, c.y, c.z, R], w: .035, n: 700, col: [.8, .9, 1] }); info.n = 4;
  } else { // inside the cloud
    setEnv('mist'); bgU.uS.value = phase(t) * 2.2; bgU.uW.value = windAt(t); drops.visible = true;
    if (id === 'drops') { finU.uVeil.value = 1.35 * (1 - ss(14.88, 15.15, t)); finU.uFrost.value = 1 - ss(14.95, 15.8, t);   // the frost carries over the cut, then draws back
 const p = ss(17.5, 19.4, t); look(V(.5 * Math.sin((t - 15) * .35), .1, mix(9.4, 8.6, p)), V(0, 0, 0), 175, 30); bgU.uPan.value.set(-.03 * (t - 15), 0);
      // two big drops meet, bounce and stay liquid
      const hit = 18.87, g = t - hit, sep = g < 0 ? 1.02 + .35 * Math.min(1, -g / 1.6) ** 1.2 : 1.02 + .25 * (1 - Math.exp(-1.6 * g)), wob = .07 * Math.sin(t * 6.5) + (g > 0 ? .26 * Math.exp(-2.2 * g) * Math.cos(g * 21) : 0); const bob = .07 * Math.sin(t * 1.7);
      putDrop(-sep * .52, -.12 + bob, 0, .60, -wob, V(1, .25, .1).normalize()); putDrop(sep * .56, .2 - bob, .05, .47, -wob * 1.2 + .02, V(1, .25, -.1).normalize()); fieldDrops(t, 1.5, { s: 1.5, z1: -.8, cz: 9 });
      setStreaks(t, { amt: .13, box: V(9, 13, 12), c: V(0, 0, -3), w: .02, n: 420 }); info.n = 4; info.ap = .05; info.focus = mix(9.4, 8.6, p); if (t > 18.95) { setIce(ice, V(1.7, 2.6, -13).lerp(V(1.2, 1.9, -8), ss(18.95, 19.42, t)), R0, rotAt(t), { rel: R0 / RBIG, growing: true, t, bub: .4 }); } }
    else if (id === 'grow') { look(V(.12 * Math.sin(t), .05, mix(6.9, 8, ss(22.9, 24.42, t))), V(0, 0, 0), 175, 30); const e = ss(19.42, 21.1, t), p = V(1.2, 1.9, -8).lerp(V(0, 0, 0), e); p.y += .05 * Math.sin(t * 2.3) * e; const q = rotAt(t);
      setIce(ice, p, R, q, { rel: R / RBIG, growing: true, t, lod: 3.6, bub: .5 });
      HITS.forEach((h, i) => { const l = lumps[hitLump[i]], n = l.d.clone().applyQuaternion(rotAt(h)), rr = .105 + .03 * ((i * 7) % 3) / 2, s = h - t; if (s < -.12) return; const end = n.clone().multiplyScalar(size(h) * CORE + rr * .7).add(V(0, .05 * Math.sin(h * 2.3), 0)); const far = Math.max(0, s), pos = end.addScaledVector(n, far * 1.15).add(V(Math.sin(i * 2.1) * .22 * far, -.62 * far - .1 * far * far, .25 * far)); const f = s < 0 ? 1 - ss(0, .12, -s) : 1; putDrop(pos.x, pos.y, pos.z, rr * f * ss(3.3, 2.8, s), s < 0 ? -.45 : .06 * Math.sin(t * 9 + i), n); });
      fieldDrops(t, 1.4, { s: .55, n: 46, z0: -12, z1: -1.4, cz: 7 }); setStreaks(t, { amt: .13, box: V(6, 9, 8), c: V(0, 0, -2), obs: [p.x, p.y, p.z, R], w: .014, n: 420 }); info.n = 4; }
    else if (id === 'hang') { const back = ss(24.42, 26.2, t), cz = 8 * (Math.max(R, R1) / R1) ** .9;   // pull back only as fast as the stone grows, so it never looks smaller
      const y = curve([[24.42, 0], [24.9, 0], [26.75, -.85], [27.06, -.9], [28.9, .15], [29.6, 0]], t) + .06 * Math.sin(t * 2.6) * ss(29, 30, t), p = V(.05 * Math.sin(t * 1.9), y, 0), fy = .6 * y - .12 * back;   // the camera follows part of the dip
      look(V(.12 * Math.sin(t) * (1 - back), mix(.05, .1, back) + fy, cz), V(0, fy, 0), 175, 30); setIce(ice, p, R, rotAt(t), { rel: R / RBIG, growing: true, t, lod: 3.6, bub: .7 });
      fieldDrops(t, 1.4, { s: .55, n: 46, z0: -12, z1: -1.4, cz: cz + .1 }); const w = windAt(t); setStreaks(t, { amt: .12 + .24 * ss(27.06, 28.6, t), k: 7, box: V(8, 12, 9), obs: [p.x, p.y, p.z, R], w: .026, n: Math.round(340 + 460 * ss(27.06, 28.9, t)) }); info.n = 4; }
    else { const w = ss(42.12, 44.2, t), D = mix(8.8, 18.3, w), fy = -.1 - .38 * ss(44.9, 46.5, t); look(V(0, fy, D), V(0, fy, 0), 175, 30);   // pulls back slower than the stone grows: it grows on screen
      const s = Math.max(0, t - 46.57), y = -.55 * ss(44.9, 46.5, t) - 30 * s * s + .09 * Math.sin(t * 2.6), p = V(.1 * Math.sin(t * 2.1) + .12 * Math.sin(t * 9) * ss(45, 46.4, t), y, 0); setIce(ice, p, R, rotAt(t), { rel: R / RBIG, lod: 3.6 });
      fieldDrops(t, 3, { s: .42, n: 40, z0: -14, z1: -1.5, cz: 18.3, k: 7 }); setStreaks(t, { amt: .24 + .2 * w, k: 8, box: V(9, 16, 10), obs: [p.x, p.y, p.z, R], w: .03 + .012 * w, n: Math.round(420 + 480 * w) }); info.n = 4; finU.uVeil.value = .8 * ss(SHOT.fall - .1, SHOT.fall, t); } }
  if (Math.abs(t - SHOT.grow) < .5) finU.uVeil.value = .5 * Math.exp(-(((t - SHOT.grow) / .13) ** 2));   // a puff of mist hides the change of scale
  dGeo.instanceCount = dn; dA.needsUpdate = dB.needsUpdate = true; if (!dn) drops.visible = false;
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, blank = new THREE.Camera();
const syncCam = () => { cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uInv.value.copy(U.uVP.value).invert(); };
function draw3D(t) {
  setup(t); const { ap, km, focus } = info, n = Math.min(16, info.n * (shotAt(t) === 'fall' ? 4 : 2)); renderer.autoClear = true;
  if (km) { kcam.projectionMatrix.copy(cam.projectionMatrix); kcam.position.copy(kpos); kcam.quaternion.copy(cam.quaternion); kcam.updateMatrixWorld(); const vp = new THREE.Matrix4().multiplyMatrices(kcam.projectionMatrix, kcam.matrixWorldInverse); skyU.uKC.value.copy(kpos); skyU.uKI.value.copy(vp).invert(); bgU.uKVP.value.multiplyMatrices(kcam.projectionMatrix, new THREE.Matrix4().extractRotation(kcam.matrixWorldInverse)); renderer.setRenderTarget(rtK); renderer.render(skyQ, blank); }
  renderer.setRenderTarget(rtC); renderer.setClearColor(0, 1); renderer.clear(); addM.material.uniforms.uK.value = 1 / n;
  for (let i = 0; i < n; i++) { if (n > 1) setup(t + (i / n - .5) * .5 / 30);
    const jx = halton(i + 1, 2) - .5, jy = halton(i + 1, 3) - .5, pm = cam.projectionMatrix;
    if (ap > 0) { const r = ap * Math.sqrt((i + .5) / n), a = i * 2.39996, right = V(1, 0, 0).applyQuaternion(cam.quaternion), up = V(0, 1, 0).applyQuaternion(cam.quaternion), sx = r * Math.cos(a), sy = r * Math.sin(a); cam.position.addScaledVector(right, sx).addScaledVector(up, sy); pm.elements[8] -= sx / focus * pm.elements[0]; pm.elements[9] -= sy / focus * pm.elements[5]; }
    pm.elements[8] += 2 * jx / W; pm.elements[9] += 2 * jy / H; cam.projectionMatrixInverse.copy(pm).invert(); syncCam();
    renderer.setRenderTarget(rtA); renderer.render(sA, cam); renderer.setRenderTarget(rtB); renderer.render(sB, cam);
    renderer.autoClear = false; renderer.setRenderTarget(rtC); renderer.render(addS, blank); renderer.autoClear = true; }
  setup(t); renderer.setRenderTarget(null); bloom.strength = km ? .10 : .22; return fin; }

// ---------- words and arrows on the picture ----------
const fade = (t, a, b) => ss(a, a + .25, t) * (1 - ss(b - .25, b, t)), COLD = '#8fd8ff', AIR = '#ffd27a';
function overlay(t) {
  label('WARM, DAMP AIR', 540, 300, 'center', null, AIR, fade(t, 4.5, 8.75));
  label('STORM CLOUD', 540, 250, 'center', null, '#ffffff', fade(t, 10.8, 12.5));
  label('BELOW FREEZING', 540, 260, 'center', null, COLD, fade(t, 13.96, 17.5));
  label('STILL LIQUID', 540, 420, 'center', null, '#ffffff', fade(t, 16.62, 19.3));
  label('TINY BALL OF ICE', 540, 260, 'center', null, COLD, fade(t, 20.18, 21.9));
  const up = fade(t, 28.61, 31.1); for (const x of [118, 962]) { g.save(); g.translate(x, 1160); g.scale(1.5, 1.5); arrow(0, 0, 0, (mix(1080, 500, ss(28.61, 29.3, t)) - 1160) / 1.5, COLD, up * .95); g.restore(); }   // 1.5x thicker; head stays 40 px from the edge
  label('WIND', 540, 260, 'center', null, COLD, up);
  label('CLOUDY: FROZE FAST', 540, 250, 'center', [.14, .27, .02], '#ffffff', fade(t, 36.7, 39.0)); label('CLEAR: FROZE SLOWLY', 540, 250, 'center', [.36, .78, .02], COLD, fade(t, 39.75, 41.7));
  const w = fade(t, 42.12, 46.4), k = ss(42.12, 44.2, t); for (const x of [88, 992]) arrow(x, mix(880, 1080, k), x, mix(700, 420, k), COLD, w * .95); label(t < 44.6 ? 'STRONGER WIND, BIGGER STONE' : 'TOO HEAVY', 540, 250, 'center', null, '#ffffff', t < 44.6 ? fade(t, 43.16, 44.6) : fade(t, 45.51, SHOT.fall - .05));
  label('HEAT FEEDS THE STORM', 540, 250, 'center', null, AIR, fade(t, 52.14, 54.1));
}

// ---------- the story must agree with the words ----------
function selfCheck() { const bad = [], R = t => size(t); let last = 0;
  for (let t = 19.5; t <= 46.5; t += .02) { if (R(t) < last - 1e-9) bad.push(`stone shrinks at ${t.toFixed(2)}`); last = R(t); }
  if (R(49.9) < .96 * RBIG) bad.push('a big stone loses more than a thin skin'); if (Math.abs(R(24.44) - R(24.46)) > .01) bad.push('stone size jumps after the drops');
  if (HITS[0] < word('hits') - .01) bad.push('first drop lands before "hits"'); if (HITS[HITS.length - 1] > 24.4) bad.push('drops land after the shot');
  if (windAt(44.2) <= windAt(42) || R(44.2) <= R(42)) bad.push('wind and stone do not grow together'); if (R(42.1) > RHELD + .01) bad.push('stone grows before "stronger"');
  if (word('down') > 46.571 || word('down') < 46.56) bad.push('fall does not start on "down"'); if (Math.abs(FELL - word('fell')) > .02) bad.push('landing not on "fell"');
  if (drop(0).distanceTo(drop(-1e-6)) > .01 || dropRot(0).angleTo(dropRot(-1e-6)) > .01) bad.push('loop: last pose differs from the first');
  const cl = q => LAYERS.some(([a, b]) => q > a && q < b); if (!cl(.05) || cl(.27) || !cl(.45) || cl(.6) || !cl(.71) || cl(.9)) bad.push('ring table is not cloudy, clear, cloudy, clear, cloudy, clear');
  if (DUR < 55.8 || DUR > 56) bad.push('length is ' + DUR);
  // on screen, camera included: from the first tiny ball until it falls the stone never looks smaller (the cut-open close-up is skipped)
  // shortcut: width from the radius, not the lumpy outline, so 3% slack; measure the outline if a lump-driven shrink ever shows
  const shown = t => { setup(t); if (!ice.visible) return 0; const p = ice.u.uPos.value, r = V(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(ice.u.uR.value); return proj(p.x + r.x, p.y + r.y, p.z + r.z)[0] - proj(p.x - r.x, p.y - r.y, p.z - r.z)[0]; };
  let top = 0; for (const [a, b] of [[18.96, SHOT.dryer], [SHOT.bigger - .02, 46.56]]) for (let t = a; t < b; t += .02) { const w = shown(t); if (w < .97 * top) { bad.push(`stone looks smaller at ${t.toFixed(2)} s: ${w.toFixed(0)} px, was ${top.toFixed(0)} px`); break; } top = Math.max(top, w); }
  if (top > 900) bad.push(`stone up to ${top.toFixed(0)} px wide: crowds the arrows`); setup(0); return bad; }

run({ duration: DUR, shots: Object.entries(SHOT), overlay, draw3D, selfCheck, events: [
  [0, 'whoosh', 'stone falls'], [FELL, 'thud', 'lands in the grass'], [4.6, 'rise', 'follow the air up'], [9.2, 'whoosh', 'pull back'], [11.15, 'rumble', 'storm towers'], [14.5, 'whoosh', 'into the cloud'], [18.87, 'pop', 'drops touch'], [20.2, 'shimmer', 'tiny ice ball'],
  [HITS[0], 'tick', 'first drop freezes'], [HITS[2], 'tick', 'freeze'], [HITS[5], 'tick', 'freeze'], [HITS[8], 'tick', 'freeze'], [HITS[11], 'tick', 'freeze'], [27.2, 'rise', 'wind blows up'], [31.2, 'buzz', 'hair dryer'], [33.6, 'pop', 'stone splits'], [36.1, 'shimmer', 'cloudy rings'], [39.3, 'shimmer', 'clear rings'], [40.9, 'pop', 'bubbles leave'],
  [42.2, 'rise', 'stronger wind'], [46.6, 'whoosh', 'stone drops'], [LAND, 'thud', 'lands'], [52.6, 'rumble', 'storm'], [55.2, 'whoosh', 'next stone']] });
