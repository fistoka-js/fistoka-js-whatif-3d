// The bay: hills, forest, mountains and water, drawn per pixel by walking a ray over a height picture (method taken from
// shows/ocean-custom). It writes real depth, so the houses and flowers (ordinary meshes) sit in it. Units: metres. x right, -z into the picture.
import { THREE, renderer, mk, tex } from '/starter/stage.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
renderer.getContext().getExtension('OES_texture_float_linear');
const HASH = `precision highp float;varying vec2 vUv;
#define S smoothstep
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+71.7));}
`;
const bake = (w, h, o, frag, uniforms = {}) => { const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HASH + frag }));
  renderer.setRenderTarget(rt); q.render(renderer); renderer.setRenderTarget(null); return rt; };
// tile: R, G broad fractal noise, B fine grain, A pointed conifer crowns (48 a side)
const tN = bake(3072, 3072, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }, `
vec2 gr(vec2 i,float per,float s){float a=h1(mod(i,per)+s*131.)*6.2832;return vec2(cos(a),sin(a));}
float pn(vec2 p,float per,float s){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(gr(i,per,s),f),dot(gr(i+vec2(1,0),per,s),f-vec2(1,0)),u.x),mix(dot(gr(i+vec2(0,1),per,s),f-vec2(0,1)),dot(gr(i+1.,per,s),f-1.),u.x),u.y);}
float fb(vec2 p,float per,int n,float s){float a=0.,b=.5;for(int i=0;i<n;i++){a+=b*pn(p*per,per,s+float(i));per*=2.;b*=.52;}return a;}
void main(){vec2 p=vUv,q=p*48.,i=floor(q);float c=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=i+vec2(x,y),w=mod(g,48.),o=h2(w+7.);if(h1(w+17.)<.10)continue;float r=.50+.30*h1(w+51.);vec2 v=q-g-o;float an=atan(v.y,v.x+1e-6);
  float d=length(v)/r*(1.+.13*sin(an*7.+o.x*9.)+.08*sin(an*13.+o.y*20.));float k=max(1.-d,0.);k+=.030*sin(k*42.+o.x*6.)*S(0.,.2,k);c=max(c,k*(.50+.50*h1(w+91.)));}
 gl_FragColor=vec4(.5+.85*fb(p,8.,8,1.),.5+.85*fb(p,8.,8,40.),.5+.9*fb(p,64.,5,80.),c);}`);
const X0 = -1000, Z0 = -1900, SZ = 2000;
const HGT = `
vec3 nd(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);float a=h1(i),b=h1(i+vec2(1,0)),c=h1(i+vec2(0,1)),d=h1(i+1.);
 return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
const mat2 R2=mat2(.8,-.6,.6,.8);
float mt(vec2 p){float a=0.,b=1.;vec2 d=vec2(0);for(int i=0;i<9;i++){vec3 n=nd(p);d+=n.yz;a+=b*n.x/(1.+dot(d,d));b*=.5;p=R2*p*2.;}return a;}
float fb(vec2 p,int n){float a=0.,b=.5;for(int i=0;i<n;i++){a+=b*nd(p).x;b*=.5;p=R2*p*2.03;}return a;}
float smx(float a,float b,float k){float h=clamp(.5+.5*(a-b)/k,0.,1.);return mix(b,a,h)+k*h*(1.-h);}
float vill(vec2 p,float n){return length((p-vec2(-10.,-300.))/vec2(86.,42.))+.55*(n-.5);}
float H0(vec2 p){float x=p.x,q=-p.y,n=fb(p*.012+4.,6),m=fb(p*.0042+19.,5);
 float near=-9.+53.*S(182.,-12.,q+50.*(n-.5)-.10*min(x,0.))*S(330.,170.,x)+5.*(n-.5)*S(150.,60.,q);
 float left=-9.+86.*S(0.,270.,-x-58.+90.*(m-.5)+34.*(n-.5))*S(150.,300.,q)+170.*S(300.,800.,-x)*(.3+m)*(.5+n);
 float vil=-9.+13.6*S(1.35,.55,vill(p,n));
 float d=q-590.+170.*(m-.5)+.3*max(x-60.,0.),E=S(430.,170.,x+70.*(n-.5));
 float far=-9.+(13.*S(0.,50.,d)+S(10.,380.,d)*(50.+130.*m)*(.6+.8*n))*E;
 float h=smx(smx(near,left,5.),smx(vil,far,2.),2.);
 return h+S(760.,1420.,q+170.*(m-.5))*S(620.,150.,x)*(340.*mt(p*.0034+vec2(3.7,8.2))-150.);}
`;
const hFrag = HGT + `void main(){gl_FragColor=vec4(H0(vUv*${SZ}.+vec2(${X0}.,${Z0}.)),0.,0.,1.);}`;
const tH = bake(4096, 4096, { type: THREE.FloatType, format: THREE.RedFormat }, hFrag);
// woodland (R), mountain (G), village ground (B)
const tM = bake(2048, 2048, {}, 'uniform sampler2D tH;' + HGT + `void main(){vec2 p=vUv*${SZ}.+vec2(${X0}.,${Z0}.);float x=p.x,q=-p.y,e=.0012,h=texture2D(tH,vUv).r,n=fb(p*.012+4.,6);
 vec2 g=vec2(texture2D(tH,vUv+vec2(e,0)).r-texture2D(tH,vUv-vec2(e,0)).r,texture2D(tH,vUv+vec2(0,e)).r-texture2D(tH,vUv-vec2(0,e)).r)/(2.*e*${SZ}.);float ny=1./sqrt(1.+dot(g,g)),v=S(1.20,.85,vill(p,n));
 float w=S(.40,.50,fb(p*.013+70.,5)+.22*S(430.,640.,q)+.10*S(-60.,-160.,x))*S(2.2,5.,h)*S(215.,150.,h+110.*(n-.5))*S(.60,.74,ny)*(1.-v);
 w*=max(S(135.,190.,q),S(15.,23.,abs(x)+16.*(n-.5))*S(58.,78.,q));
 gl_FragColor=vec4(w,S(720.,1000.,q),v,1.);}`, { tH: { value: tH.texture } });
// the same heights for the houses and plants
const NC = 1024, rc = bake(NC, NC, { type: THREE.FloatType }, hFrag), HC = new Float32Array(NC * NC * 4); renderer.readRenderTargetPixels(rc, 0, 0, NC, NC, HC); rc.dispose();
export function hgt(x, z) { const u = Math.min(NC - 1.001, Math.max(0, (x - X0) / SZ * NC - .5)), v = Math.min(NC - 1.001, Math.max(0, (z - Z0) / SZ * NC - .5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p, q) => HC[(q * NC + p) * 4];
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }
// ground picture of the village: R = shade beside each house, G = trodden earth
export const VB = [-120, -360, 220];
export function houseMap(hs, sun) { const N = 1024, c = mk(N, N), x = c.getContext('2d'), s = N / VB[2]; x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'lighter';
  for (const q of hs) { const L = (q.t + 2) * sun, X = (q.x - VB[0]) * s, Y = (q.z - VB[1]) * s; x.filter = `blur(${1.0 * s}px)`; x.fillStyle = 'rgba(0,150,0,1)'; x.beginPath(); x.ellipse(X, Y, q.w * 1.0 * s, q.d * 1.0 * s, 0, 0, 7); x.fill();
    x.filter = `blur(${.5 * s}px)`; x.fillStyle = 'rgba(230,0,0,1)'; x.save(); x.translate(X, Y); x.rotate(-q.a); x.fillRect(-q.w / 2 * s - 2, -q.d / 2 * s - 2, (q.w + L) * s, q.d * s + 4); x.restore(); }
  const t = tex(c, false); t.flipY = false; return t; }
export function makeLand({ cU, SKY, MILKY, NOISE, houses, safe }) {
  const u = { ...cU, tN: { value: tN.texture }, tH: { value: tH.texture }, tM: { value: tM.texture }, tV: { value: houses }, uInv: { value: new THREE.Matrix4() }, uPV: { value: new THREE.Matrix4() }, uRo: { value: new THREE.Vector3() }, uPx: { value: .0004 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vC;void main(){vC=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: safe(NOISE +'#define S smoothstep\nvarying vec2 vC;uniform mat4 uInv,uPV;uniform vec3 uRo;uniform float uPx,uFrost,uIce,uT,uTown,uSt,uHaze;uniform sampler2D tN,tH,tM,tV;uniform vec3 uTL[14];' + SKY + MILKY + `
const vec3 STAR=normalize(vec3(-.62,.62,.48));
vec4 nz(vec2 uv,float w){return textureLod(tN,uv,log2(max(w*3072.,1.)));}
vec2 uvH(vec2 p){return (p-vec2(${X0}.,${Z0}.))/${SZ}.;}
float Hb(vec2 p){return textureLod(tH,uvH(p),0.).r;}
vec4 Mk(vec2 p){return textureLod(tM,uvH(p),0.);}
float crown(vec2 p,float t){return nz(p/226.,t*uPx/226.).a;}
float tuft(vec2 p,float t){return S(.34,.62,nz(p/70.+.37,t*uPx/70.).r)*nz(p/15.,t*uPx/15.).a;}          // low tufts of grass on the open meadow
float landH(vec2 p,float t){float h=Hb(p);vec4 m=Mk(p);float k=S(.2,4.,h)*(1.-m.b);h+=k*((nz(p/60.,t*uPx/60.).g-.5)*2.+m.g*(nz(p/140.,t*uPx/140.).r-.5)*26.);
 if(m.r>.02)h+=16.*S(.0,.5,m.r)*crown(p,t);else if(k>0.&&t<260.)h+=k*.11*tuft(p,t);return h;}
vec3 landN(vec2 p,float t){float e=max(.22,t*uPx*1.6);return normalize(vec3(landH(p-vec2(e,0),t)-landH(p+vec2(e,0),t),2.*e,landH(p-vec2(0,e),t)-landH(p+vec2(0,e),t)));}
float sho(vec3 p,vec3 L){float r=1.,t=.6;for(int i=0;i<30;i++){vec3 q=p+L*t;float h=q.y-landH(q.xz,60.+t);r=min(r,9.*h/t);t+=clamp(h*.6,.5+.03*t,40.);if(r<0.||t>700.)break;}return S(0.,1.,r);}
float march(vec3 ro,vec3 rd,float t,float tm,int n){float pt=t;for(int i=0;i<n;i++){vec3 p=ro+rd*t;if(t>tm||(p.y>560.&&rd.y>=0.))return -1.;float s=p.y-max(landH(p.xz,t),0.);
  if(s<.0004*t){float a=pt,b=t;for(int k=0;k<7;k++){float c=.5*(a+b);vec3 q=ro+rd*c;if(q.y<max(landH(q.xz,c),0.))b=c;else a=c;}return b;}pt=t;t+=max(s*.34,.0009*t+.03);}return t;}
float frostAt(vec3 p){float o=clamp((p.z+1000.)/1050.,0.,1.),n=.6*nz(p.xz/110.,.001).r+.4*nz(p.xz/13.,.002).g;return S(0.,.16,uFrost*1.2-(.55*o+.45*n))*step(.001,uFrost);}
vec3 lightAt(vec3 p,vec3 n,float sh){vec3 L=vec3(1.,.90,.74)*5.0*max(dot(n,uSunD),0.)*sh*uDay+(vec3(.34,.48,.72)*(.55+.45*n.y)+vec3(.12,.11,.07)*(1.-n.y))*mix(.04,1.,uDim)*uDay;
 L+=(vec3(.17,.25,.40)*(.35+.65*n.y)+vec3(.20,.27,.40)*max(dot(n,STAR),0.))*uNi*(1.-uDay);vec2 v=(p.xz-vec2(-10.,-300.))/vec2(60.,34.);return L+vec3(1.,.42,.12)*uTown*.55*exp(-dot(v,v))*(.4+.6*nz(p.xz/40.,.001).r);}
vec3 landC(vec3 p,vec3 rd,float t){vec4 m=Mk(p.xz);vec3 n=landN(p.xz,t);float fw=t*uPx;vec4 a=nz(p.xz/95.,fw/95.),b=nz(p.xz/21.+.3,fw/21.),c=nz(p.xz/420.,fw/420.),f=nz(p.xz/4.7+.6,fw/4.7);
 float tr=m.r>.02?crown(p.xz,t)*S(.0,.4,m.r):0.,woody=S(.03,.16,tr);float rough=1.-woody;
 n=normalize(n-rough*vec3(f.r-.5,0.,f.g-.5)*.55*S(500.,60.,t));
 float str=sin(p.y*.55+a.r*9.+c.g*14.)*.5+.5;vec3 rock=mix(vec3(.15,.14,.135),vec3(.37,.345,.32),clamp(.25+.5*str*b.r+.9*(b.b-.4)+.5*(a.g-.5),0.,1.));
 vec3 grass=mix(vec3(.075,.135,.028),vec3(.185,.225,.060),clamp(a.r*1.5-.25+.9*(b.b-.5)+1.1*(f.b-.5)+.8*(f.r-.5),0.,1.));grass=mix(grass,vec3(.27,.25,.10),S(.52,.72,c.g+.3*(a.g-.5))*.6);if(t<260.)grass*=mix(1.,.55+1.5*tuft(p.xz,t),S(260.,120.,t));
 vec3 sand=mix(vec3(.33,.29,.22),vec3(.52,.46,.35),b.r)*(.8+.4*f.b);
 vec3 col=mix(grass,rock,clamp(S(.84,.66,n.y+.14*(a.r-.5))*rough+S(150.,250.,p.y+60.*(a.r-.5)),0.,1.));col=mix(col,sand,S(1.9,.9,p.y+1.4*(a.g-.5)));
 vec4 hv=vec4(0);vec2 vu=(p.xz-vec2(${VB[0]}.,${VB[1]}.))/${VB[2]}.;if(vu.x>0.&&vu.x<1.&&vu.y>0.&&vu.y<1.)hv=texture2D(tV,vu);col=mix(col,vec3(.27,.225,.16)*(.7+.6*b.b),hv.g*S(.3,.6,b.r+.2));
 vec3 lf=mix(vec3(.018,.046,.020),vec3(.075,.115,.034),clamp(tr*.8+1.2*(a.r-.5)+.9*(b.b-.5),0.,1.));col=mix(col,lf*(.30+1.0*tr),woody);
 float sn=S(150.,215.,p.y+80.*(a.r-.5)+30.*(b.g-.5))*S(.46,.66,n.y);col=mix(col,vec3(.82,.87,.94),sn);
 float fr=frostAt(p);vec3 ice=vec3(.66,.77,.90)*(.70+.34*b.b+.25*(f.b-.5));col=mix(col,ice*mix(1.,.45+.75*tr,woody),fr*mix(.93,.55+.35*S(.2,.8,n.y+.4*(b.r-.5)),woody));
 col*=mix(1.,.5,S(1.2,.15,p.y)*(1.-fr));
 float sh=sho(p+n*.5,mix(STAR,uSunD,uDay));sh*=1.-.8*hv.r*uDay;float ao=mix(1.,.45+.8*tr,woody);return col*lightAt(p,n,sh)*ao*(uDay>.5?1.:mix(.55,1.,sh));}
float wsl(vec2 p,float s,vec2 o,float fw){return nz(p/s+o*uT/s,fw/s).r;}
vec3 waterC(vec3 p,vec3 rd,float t){vec2 q=p.xz;float fw=t*uPx,e=.10+fw*1.5;vec2 g=vec2(0);
 for(int i=0;i<4;i++){float s=i==0?90.:i==1?31.:i==2?9.:2.7;vec2 o=i==0?vec2(1.1,.8):i==1?vec2(-.9,1.1):i==2?vec2(.7,-.8):vec2(-.5,-.6);float am=i==0?.75:i==1?.34:i==2?.10:.028;float c=wsl(q,s,o,fw);g+=am*vec2(wsl(q+vec2(e,0),s,o,fw)-c,wsl(q+vec2(0,e),s,o,fw)-c)/e;}
 g*=mix(.35,1.,S(.0,.20,-rd.y))/(1.+t*.0022);vec3 n=normalize(vec3(-g.x,1.,-g.y));float cs=clamp(dot(n,-rd),0.,1.),F=.02+.98*pow(1.-cs,5.);vec3 r=reflect(rd,n);r.y=abs(r.y)+.01;
 vec3 R=skyBase(r)+milky(r)*uSt*1.6*(1.-uDay);if(t<1500.){float k=march(p+vec3(0,.4,0),normalize(r),3.,1400.,44);if(k>0.){vec3 h=p+r*k;float w=Mk(h.xz).r;vec3 c=mix(mix(vec3(.16,.19,.08),vec3(.30,.29,.28),S(60.,220.,h.y)),vec3(.045,.080,.030),w);c=mix(c,vec3(.62,.72,.84),frostAt(h)*.75);c*=lightAt(h,normalize(vec3(-.2,.8,.3)),.55)*mix(.55,1.,uDay);R=mix(c,skyBase(normalize(vec3(rd.x,.03,rd.z))),1.-exp(-(t+k)*.00036));}}
 float d=-Hb(q);if(abs(q.x)>995.||q.y<-1895.)d=9.;vec3 deep=mix(vec3(.010,.028,.046)*uNi,vec3(.006,.092,.120),uDay),sha=mix(vec3(.020,.060,.075)*uNi,vec3(.050,.330,.300),uDay);vec3 c=mix(deep,sha,exp(-max(d,0.)*.33));
 c=mix(mix(vec3(.20,.17,.12)*mix(.10,1.,uDay),c,1.-exp(-max(d,0.)*1.1)),R,min(F,.9));
 vec3 hv=normalize(uSunD-rd);c+=vec3(1.,.9,.7)*3.*pow(max(dot(normalize(vec3(-g.x*2.,1.,-g.y*2.)),hv),0.),260.)*uDay;
 float glit=pow(max(dot(normalize(vec3(-g.x*2.5,1.,-g.y*2.5)),normalize(STAR-rd)),0.),90.);c+=vec3(.10,.15,.24)*glit*uNi*(1.-uDay);
 vec2 v=normalize(q-uRo.xz+1e-4);float dd=length(q-uRo.xz);for(int i=0;i<14;i++){vec2 l=uTL[i].xz-uRo.xz;float L=max(length(l),1.);l/=L;float az=v.x*l.y-v.y*l.x+n.x*.010;c+=vec3(1.5,.68,.20)*exp(-sq(az/.0022))*step(dd,L)*S(L*.45,L*.95,dd)*(.35+1.3*S(-.02,.05,n.z))*uTown*.5;}
 float lap=S(.75,.05,d+.35*sin(uT*1.1+q.x*.2)+.3*(nz(q/7.,fw/7.).b-.5));c=mix(c,vec3(.78,.85,.88)*mix(.12*uNi,.85,uDay),lap*.7*S(.42,.6,nz(q/5.+uT*.03,fw/5.).b)*(1.-uIce));
 float iz=S(-2.5,.8,uIce*4.6-d-6.*(nz(q/70.,.001).g-.5)-1.)*S(0.,.3,uIce);if(iz>.001){vec3 cp=vec3(q*.16+.4*vec2(nz(q/30.,.001).r,nz(q/30.,.001).g),2.);vec2 cl=cell(cp);float pk=S(.03,.10,cl.y-cl.x);vec3 ic=vec3(.62,.74,.86)*(.7+.5*nz(q/11.,fw/11.).b)*lightAt(p,vec3(0,1,0),1.)*.9;c=mix(c,ic,iz*pk);}
 return c;}
void main(){vec4 fa=uInv*vec4(vC,1.,1.);vec3 rd=normalize(fa.xyz/fa.w-uRo),ro=uRo;float t=march(ro,rd,.3,3200.,330);if(t<0.){if(rd.y>-1e-4)discard;t=-ro.y/rd.y;}vec3 p=ro+rd*t,c;bool wet=landH(p.xz,t)<=.0006*t+.01||p.y<0.;
 if(wet&&rd.y<-1e-4){t=min(-ro.y/rd.y,2.5e4);p=ro+rd*t;c=waterC(p,rd,t);}else c=landC(p,rd,t);
 float fog=1.-exp(-t*.00027*exp(-max(p.y,0.)*.0016));fog=max(fog,S(2600.,9000.,t));fog=mix(fog,1.,uHaze*.62*S(10.,320.,t));vec3 hz=skyBase(normalize(vec3(rd.x,.03,rd.z)));c=mix(c,hz*mix(1.,.95,uDay),fog);
 vec4 cp=uPV*vec4(ro+rd*min(t,5500.),1.);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,.999999);gl_FragColor=vec4(c,1.);}`) });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; m.renderOrder = -1;
  m.onBeforeRender = (r, s, c) => { u.uPV.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u.uInv.value.copy(u.uPV.value).invert(); u.uRo.value.setFromMatrixPosition(c.matrixWorld); u.uPx.value = 2 * Math.tan(c.fov * Math.PI / 360) / 1920; mat.uniformsNeedUpdate = true; };
  return m; }
