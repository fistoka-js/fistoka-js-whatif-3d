// VOLCANO: a whole snow-topped mountain at dusk. It can be cut open to show the rock layers, the magma chamber and the climbing magma; lava can pour down it; it can blow up with an ash cloud and flying rocks.
// From: volcano-custom. A whole backdrop (sky included) that fills the picture, not an object to put in another scene. The mountain is about 3.2 high, centre at 0,0,0; the cut face lies in the plane z = 0.
// Use:  const M = makeVolcano(); scene.add(M.obj);
//       each frame:  look(V(0, .2, 25.5), V(0, -.7, 0)); M.update(t, { uCut: 0, uCreep: -5.6, uChamber: 1, uFront: -3 });      // cut open, chamber full
// update(t, o): call it after look(). It also sets the exposure and the bloom. o may hold (default when left out):
//   uCut 9 = whole, slide to 0 = cut open     uChamber 0..1 magma chamber fills     uCreep height of the magma fingers from below (-13.5 up to -5.6, -20 = none)
//   uFront top of the magma in the pipe (-3.75 up to 2.45, -20 = none)     uPlug 0 = rock cap sits in the vent, 0 to 5 = cap flies off, -1 = no cap
//   uLava 0..1 lava runs down     uGlow light at the crater     uCrack, uBulge 0..1 just before it blows     uNight 0..1 darker sky
//   uTau seconds since the blast (also throws rocks), uTop height of the ash cloud, uFlash light of the blast     fountain 0..1 sparks at the crater
// Weak points: the first frame takes about 15 s to get ready; after that it is quick. Hard edges are a little jagged: add the FXAA pass (see README). Captions and objects can sit on top; nothing can stand behind the mountain.
import { THREE, V, ss, clamp, rng, cam, renderer, bloom, TAU } from '/starter/stage.js';


const COMMON = `precision highp float;
uniform float T,uCut,uChamber,uCreep,uFront,uPlug,uLava,uCrack,uBulge,uTop,uTau,uGlow,uFlash,uSource,uNight;uniform mat4 IPV;uniform vec3 CP;
varying vec2 vUv;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}
const mat2 M2=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=M2*p+7.3;a*=.5;}return s/w;}
float fbm3(vec3 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<6;i++){if(i>=o)break;s+=a*n3(p);w+=a;p=p.yzx*2.03+3.1;a*=.5;}return s/w;}
vec4 vorE(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr,id;float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 id=h22(n+mg+17.);float f1=sqrt(md);md=8.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)*.86+.07-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(md,id,f1);}
vec3 ramp(float h){vec3 c=mix(vec3(.13,.008,.002),vec3(1.15,.135,.006),smoothstep(0.,.62,h));return mix(c,vec3(2.7,.98,.12),smoothstep(.55,1.12,h));}
float heat(vec2 p,float t){vec2 q=vec2(fbm(p+vec2(0.,-t*.16),4),fbm(p*1.1+vec2(5.2,t*.12),4));
 float f=fbm(p*1.2+2.6*q+vec2(0.,-t*.22),5),r=1.-abs(2.*fbm(p*1.7+3.2*q+9.,4)-1.);return smoothstep(.28,.78,f)*.72+pow(r,7.)*.42;}
float rockH(vec2 p){vec2 w=p+.5*vec2(fbm(p*1.1,3),fbm(p*1.1+4.,3));float cr=abs(2.*fbm(w*vec2(1.5,1.1)+2.,4)-1.),bed=n2(vec2(w.y*9.,w.x*.7));return fbm(w*vec2(1.9,6.),4)*.40+bed*.16+smoothstep(0.,.045,cr)*.10+fbm(p*17.,4)*.16;}
vec3 rockN(vec2 p,out float h){float e=.012;h=rockH(p);return normalize(vec3(h-rockH(p+vec2(e,0.)),h-rockH(p+vec2(0.,e)),e*2.2));}
vec3 ray(){vec4 q=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(q.xyz/q.w-CP);}
vec2 plane(vec3 rd){return CP.xy-rd.xy*CP.z/rd.z;}
vec3 dusk(vec3 rd){float y=rd.y;vec3 c=mix(vec3(1.05,.42,.17),vec3(.46,.17,.30),smoothstep(-.02,.13,y));c=mix(c,vec3(.13,.11,.30),smoothstep(.10,.30,y));c=mix(c,vec3(.045,.06,.18),smoothstep(.28,.65,y));
 vec2 q=rd.xy/max(.15,-rd.z);float cl=fbm(vec2(q.x*2.2+T*.012,q.y*8.)+fbm(q*3.,3),6);c=mix(c,mix(vec3(1.25,.45,.28),vec3(.30,.16,.32),smoothstep(.05,.45,y)),smoothstep(.52,.78,cl)*.75);
 vec2 s=floor(q*190.);float st=h21(s);c+=vec3(.8,.85,1.)*step(.9965,st)*smoothstep(.12,.45,y)*(.5+.5*sin(T*3.+st*900.))*smoothstep(.6,.45,cl);return c*mix(vec3(1.),vec3(.26,.24,.42),uNight);}
`;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

const FRAG = COMMON + `
const vec3 SUN=vec3(-.78,.36,.51);
float HT(vec2 q,int o){float r=length(q)+1e-4;vec2 c=q/r;float h=3.25*exp(-r/3.3)-.62*smoothstep(.44,.10,r);
 float g=n3(vec3(c*3.4+11.3,r*.5)),g2=n3(vec3(c*8.,r*1.1+4.));float k=smoothstep(.28,1.7,r);
 h+=((1.-abs(2.*g-1.))-.6)*.40*k*exp(-r*.10)+((1.-abs(2.*g2-1.))-.6)*.20*k;
 h+=(fbm(q*1.6+3.,o)-.5)*(.15+.13*smoothstep(.5,3.,r)+.5*smoothstep(3.,6.,r));h+=uBulge*.34*exp(-(r-.55)*(r-.55)*2.2);return h;}
vec3 lavaCh(vec2 q){float r=length(q),a=atan(q.x,q.y),best=9.,al=0.,on=0.;
 for(int i=0;i<3;i++){float f=float(i),a0=i==0?-.10:i==1?.42:-.58,rm=i==0?1.:i==1?.80:.66;
  float c=a0+.07*sin(r*2.1+f*2.)*smoothstep(.4,1.4,r)+.03*sin(r*6.+f*3.),w=(.07+.05*r)*(1.+.2*sin(r*7.+f)),rf=.3+uLava*rm*4.6;
  float d=abs(a-c)*r-w;d=max(d,(r-rf)*.8);if(d<best){best=d;al=rf-r;}}
 return vec3(best,al,r);}
// ---- the cut face: one distance field for everything that is magma ----
float wob(float y){return .10*sin(y*1.7)+.05*sin(y*4.3+1.);}
float chamD(vec2 p){float s=.12+.88*uChamber;return (length((p-vec2(0.,-6.35+1.45*s))/vec2(1.9,1.45))-s)*1.45;}      // a smooth oval that swells up from its floor
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float magD(vec2 p){float n=(fbm(p*2.2,4)-.5);float d=9.;
 if(uChamber>.002)d=chamD(p)+n*.16+.10*sin(p.x*1.7+.6)*sin(p.y*2.1+1.)+.3*(1.-smoothstep(0.,.12,uChamber));      // starts hidden inside the merged finger tips
 if(uCreep>-13.4)for(int i=0;i<5;i++){float f=float(i),X=(f-2.)*1.15,k=smoothstep(-5.,-13.5,p.y);float a=mix(.08,.42,uChamber),x=X*(a+(1.05-a)*k)+.22*sin(p.y*1.15+f*2.1)*k+.09*sin(p.y*3.1+f*4.);
  float hd=uCreep-.55*abs(sin(f*2.3)),w=.13+.07*sin(p.y*2.+f)+.13*exp(-(hd-p.y)*(hd-p.y)*3.);w*=sqrt(clamp((hd-p.y)/.85,0.,1.));
  if(i==0||i==3)w*=mix(1.,i==0?.45:.7,uChamber);      // two thin feeders stay open
  else{float tail=mix(-12.5,-5.,smoothstep(0.,.6,uChamber));w*=sqrt(clamp((p.y-tail)/1.5,0.,1.));if(p.y<tail)w=-(tail-p.y)*.6;}      // the other three drain up into the chamber
  d=smin(d,max(abs(p.x-x)-w+n*.10,(p.y-hd)*.6),.02+.5*smoothstep(-8.,-6.6,p.y)*(1.-smoothstep(.45,1.,uChamber)));}
 if(uFront>-4.15){float w=.15+.07*smoothstep(-2.4,-4.,p.y)*3.+.05*smoothstep(2.,2.7,p.y);float e=abs(p.x-wob(p.y)*smoothstep(2.6,1.6,p.y))-w+n*.10;e=max(e,p.y-uFront+e*.6);e=max(e,-4.8-p.y);d=min(d,e);}
 return d;}
float plugD(vec2 p){p.y-=uPlug;p.x-=uPlug*.10;float a=uPlug*.35;p-=vec2(0.,2.66);p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;vec2 q=abs(p)-vec2(.27+.10*p.y,.17);return length(max(q,0.))+min(max(q.x,q.y),0.)-.05+(fbm(p*6.,3)-.5)*.10;}
vec3 lit(vec2 p,vec3 base,float amp){float h;vec3 n=rockN(p,h);n=normalize(vec3(n.xy*amp,n.z));float l=max(dot(n,normalize(vec3(-.55,.62,.56))),0.);return base*(.38+1.25*l)*(.62+.75*h);}
vec3 sec(vec2 p,float hh){
 float bs=.10*sin(p.x*1.3)+(fbm(p*1.2,3)-.5)*.3;bool cone=p.y>bs;      // the cone's own layers follow its slope; older flat beds lie below
 float sl=3.25*exp(-sqrt(p.x*p.x+.12)/3.3);float L=cone?(p.y-sl*.9)*2.6+40.:p.y*1.15+.35*sin(p.x*.5);L+=(fbm(p*vec2(.7,1.1),4)-.5)*(cone?.5:.8);
 float li=floor(L),lf=fract(L),b=h21(vec2(li,3.)),b2=n2(vec2(L*7.,7.));
 vec3 c=b<.25?vec3(.34,.125,.06):b<.45?vec3(.42,.30,.19):b<.65?vec3(.14,.135,.15):b<.82?vec3(.27,.185,.135):vec3(.40,.235,.115);
 c*=.80+.40*n2(vec2(L*38.,p.x*.8));if(b>=.25&&b<.45||b>=.82&&b<.9){vec4 pb=vorE(p*vec2(4.6,6.)+fbm(p*3.,3));c=mix(c*.62,c*(.45+.70*pb.y)*mix(vec3(1.),vec3(1.1,.85,.7),pb.z),smoothstep(.05,.11,pb.x)*step(.25,pb.z));}      // pebble beds
 float dp=smoothstep(-3.,-11.,p.y);c=mix(c,mix(vec3(.17,.13,.16),vec3(.33,.19,.17),b),dp*.75);c*=.72+.5*b2;
 float ed=min(lf,1.-lf);c*=.45+.55*smoothstep(0.,.07,ed);c*=1.+.5*smoothstep(.16,.05,1.-lf)*smoothstep(.0,.04,1.-lf);
 if(abs(p.y-bs)<.05)c*=.45;
 vec3 col=lit(p*1.25,c*c*2.6+c*.75,.72);
 col*=.55+.45*smoothstep(0.,.10,hh-p.y);col+=vec3(.55,.30,.16)*smoothstep(.05,.0,hh-p.y);
 float so=smoothstep(-11.2,-13.4,p.y)*uSource;if(so>0.){vec4 v=vorE(p*2.4+.5*fbm(p*2.,3));float m=smoothstep(.13,.02,v.x)*so*smoothstep(.35,.6,fbm(p*1.1+3.,3)+so*.18);col=mix(col,ramp(.35+.6*heat(p*1.5,T)),m);col+=vec3(.65,.10,.012)*so*(.25+.55*exp(-v.x*7.));}
 float d=magD(p);col+=vec3(1.15,.22,.025)*(exp(-max(d,0.)*5.)*.75+exp(-max(d,0.)*1.5)*.18)*(.5+col*2.2);col*=1.-.7*exp(-abs(d)*38.);
 if(d<0.){float ch=uChamber>.002?smoothstep(.05,-.15,chamD(p))*smoothstep(.05,.5,uChamber):0.;vec3 m=ramp(mix(.18+.85*heat(p*1.9,T),.40+.42*heat(p*.7,T*.7),ch));m*=.45+.75*smoothstep(0.,-.22,d);m+=vec3(1.4,.5,.07)*exp(-abs(d+.03)*42.)*.6;col=m;}
 return col;}
float bil(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*abs(2.*n3(p)-1.);p=p.yzx*2.04+1.7;a*=.5;}return s;}
float dens(vec3 p,out float bl){float k=p.y-2.55;bl=0.;if(k<0.||p.y>uTop+.7)return 0.;p.x-=.035*k*k;float rl=length(p.xz);
 float R=.20+.25*k+.95*smoothstep(uTop-2.4,uTop-.6,p.y)*smoothstep(3.2,5.5,uTop);R=min(R,.35+2.2*uTau);float d=min(R-rl,(uTop-p.y)*.8-rl*.45*exp(-uTau*.8))/max(R,.3);if(d<-.75)return 0.;
 bl=bil(vec3(p.x,p.y-1.35*uTau-1.2*(1.-exp(-uTau)),p.z)*(1.55)+vec3(0.,rl*.5,0.));return clamp((d*1.1+(.36-bl)*1.9)*7.,0.,1.);}
void main(){vec3 ro=CP,rd=ray();float t0=.1;bool hitS=false;vec3 col;vec2 sp;float tS=1e5;
 if(uCut<8.&&ro.z>uCut&&rd.z<0.){t0=(uCut-ro.z)/rd.z;vec3 p=ro+rd*t0;float hh=HT(p.xz,5);if(uPlug>-.5){float pd=plugD(p.xy);if(pd<0.){col=lit(p.xy*2.5+vec2(3.,-uPlug*2.5),vec3(.62,.50,.45),1.2);col*=.35+.65*smoothstep(0.,-.05,pd);col+=vec3(1.1,.25,.03)*exp((2.42+uPlug-p.y)*7.)*.8;hitS=true;tS=t0;}}
  if(!hitS&&p.y<hh){float rl=length(p.xz);
   hitS=true;tS=t0;col=sec(p.xy,hh);col*=1.-.75*exp(-max(plugD(p.xy),0.)*22.)*step(-.5,uPlug)*step(uPlug,.02);}}
 if(!hitS){float t=t0,h=0.;bool hit=false;for(int i=0;i<150;i++){vec3 p=ro+rd*t;h=p.y-HT(p.xz,4);if(h<.0015*t){hit=true;break;}t+=max(h*.48,.004*t*.5);if(t>60.||(p.y>4.2&&rd.y>0.))break;}
  if(hit){tS=t;vec3 p=ro+rd*t;float e=.0016*t;float hc=HT(p.xz,8);vec3 n=normalize(vec3(hc-HT(p.xz+vec2(e,0.),8),e,hc-HT(p.xz+vec2(0.,e),8)));float r=length(p.xz);
   float tx=fbm(p.xz*9.,5);vec3 c=mix(vec3(.13,.105,.11),vec3(.33,.235,.205),tx);c=mix(c,vec3(.36,.19,.13),smoothstep(.5,.75,fbm(p.xz*2.3+8.,4))*.6);
   float sn=smoothstep(1.35,2.3,p.y+(fbm(p.xz*4.,4)-.5)*1.6)*smoothstep(.50,.72,n.y)*(1.-smoothstep(.0,.3,uCrack+uTau*.3))*(1.-.85*step(.01,uLava));c=mix(c,vec3(.72,.72,.80),sn*.85);
   if(uLava>0.)c=mix(c,vec3(.060,.052,.056)*(.4+1.4*tx),.88);          // dark basalt, so the flows stand out
   float tr=smoothstep(.75,.35,p.y+(fbm(p.xz*3.,4)-.5)*.7);c=mix(c,vec3(.035,.055,.045)*(.5+1.4*n2(p.xz*38.)),tr);
   float di=max(dot(n,SUN),0.),sh=1.;for(int i=1;i<9;i++){vec3 q=p+SUN*(.05+.13*float(i));sh=min(sh,clamp(1.+(q.y-HT(q.xz,3))*7.,0.,1.));}
   col=c*(vec3(2.9,1.25,.60)*di*sh*(1.-.72*uNight)+vec3(.30,.30,.62)*(.45+.55*n.y)+vec3(.35,.12,.10)*max(n.z,0.)*.5);
   float ew=max(uGlow,uTau>0.?1.6*exp(-uTau*.3):0.);col+=c*vec3(6.,1.5,.22)*ew*exp(-r*1.5)*(.35+.65*max(dot(n,normalize(vec3(0.,3.5,0.)-p)),0.));col+=vec3(2.6,.7,.08)*ew*smoothstep(.36,.10,r)*.9;
   if(uCrack>0.){float w=abs(fbm(p.xz*2.7+vec2(3.,7.),5)-.5)+.03*r-.03;float cm=smoothstep(.013,.002,w)*uCrack*smoothstep(1.9*uCrack+.2,.2,r);col+=vec3(3.2,.8,.10)*cm+vec3(1.1,.18,.02)*exp(-max(w,0.)*34.)*uCrack*smoothstep(2.,.2,r)*.8;}
   if(uLava>0.){vec3 lv=lavaCh(p.xz);float gl=exp(-max(lv.x,0.)*7.);col+=c*vec3(4.,.62,.05)*gl;
    if(lv.x<0.){vec2 fp=vec2(atan(p.x,p.z)*lv.z*9.,lv.z*5.-T*1.5);float w=fbm(fp*.8,4),v=1.-abs(2.*fbm(fp*vec2(1.6,.8)+2.*w,5)-1.);float hot=.36+pow(v,3.)*.6+.40*exp(-lv.z*.7)+.3*smoothstep(.3,0.,lv.y);hot*=smoothstep(.0,-.03,lv.x)*.45+.55;col=mix(vec3(.055,.025,.02),ramp(hot*.92),smoothstep(.12,.42,hot));}}
   float fg=1.-exp(-max(t-9.,0.)*.026);col=mix(col,vec3(.36,.21,.30)*(1.-.68*uNight),fg);col=mix(col,vec3(.50,.27,.30)*(1.-.68*uNight),exp(-max(p.y+.1,0.)*4.2)*.62*smoothstep(3.,9.,t));
  }else col=dusk(rd);
  col+=vec3(1.5,.36,.05)*max(uGlow,0.)*exp(-length(ro+rd*dot(vec3(0.,3.05,0.)-ro,rd)-vec3(0.,3.05,0.))*2.6)*.55;}
 if(uTau>0.){vec3 o=ro,q=ro+rd*dot(-ro,rd);float b=dot(vec3(0.,4.,0.)-ro,rd);float a=1.;vec3 acc=vec3(0.);float st=.105,s=b-3.2+st*h21(gl_FragCoord.xy);
  for(int i=0;i<62;i++){if(s>tS||a<.02)break;vec3 p=ro+rd*s;float bl,d=dens(p,bl);if(d>.01){float b2,dl=dens(p+SUN*.34,b2);float li=clamp(1.-dl*.9,0.,1.);float k=p.y-2.7;
    vec3 c=mix(vec3(.13,.108,.11),vec3(.23,.195,.19),smoothstep(.05,.5,bl))*(vec3(2.7,1.45,.95)*li*(1.-.45*uNight)+vec3(.46,.42,.66));
    float fire=exp(-max(k,0.)*(.55+.38*uTau))*(.6+1.5*exp(-uTau*1.6));c+=vec3(2.6,.40,.025)*fire*(.10+1.7*smoothstep(.34,.04,bl));
    float al=1.-exp(-d*st*11.);acc+=a*al*c;a*=1.-al;}s+=st;}
  col=col*a+acc;}
 float cr=length(ro+rd*dot(vec3(0.,3.3,0.)-ro,rd)-vec3(0.,3.3,0.));col+=uFlash*(vec3(5.,2.0,.5)*exp(-cr*2.0)+vec3(.20,.06,.02));
 gl_FragColor=vec4(clamp(col,0.,30.),1.);}`;

export function makeVolcano() {
const D0 = { T: 0, uNight: 0, uCut: 9, uChamber: 0, uCreep: -20, uFront: -20, uPlug: -1, uLava: 0, uCrack: 0, uBulge: 0, uTop: 3, uTau: 0, uGlow: .25, uFlash: 0, uSource: 1 };
const U = Object.fromEntries(Object.keys(D0).map(k => [k, { value: D0[k] }]));
U.IPV = { value: new THREE.Matrix4() }; U.CP = { value: V(0, 0, 0) };
const set = o => { for (const k in D0) U[k].value = o[k] ?? D0[k]; };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.CP.value.copy(cam.position); };
const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -10;

// instanced solids; instanceColor carries (heat or brightness, spare, spare)
const IV = 'varying vec3 vN,vP,vC;void main(){vec4 p=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vP=p.xyz;vC=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*p;}';
function inst(geo, frag, n) { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: IV, fragmentShader: frag }), n); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; return m; }
const HEAD = COMMON.replace('varying vec2 vUv;', 'varying vec3 vN,vP,vC;const vec2 vUv=vec2(.5);');
const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + .22 * Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 - x) + .14 * Math.sin(y * 7 + z * 5); p.setXYZ(i, x * k, y * k * .8, z * k); } g.computeVertexNormals(); return g; })();
const rocks = inst(rockGeo, HEAD + `void main(){vec3 n=normalize(vN);float k=fbm3(n*3.+vC.y*9.,4);vec3 b=vec3(.16,.125,.12)*(.5+k)*(vec3(2.7,1.3,.7)*max(dot(n,vec3(-.78,.36,.51)),0.)+vec3(.3,.26,.4)+vec3(2.,.5,.07)*max(-n.y,0.));gl_FragColor=vec4(b+ramp(.35+.65*vC.x)*vC.x*smoothstep(.75-.6*vC.x,.95-.6*vC.x,k+.35*vC.x)*1.5,1.);}`, 420);
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), CO = new THREE.Color();
const put = (m, x, y, z, sx, sy = sx, a = 0, c = 1, d = 0, spin = null) => { if (sx <= 0) return; QT.setFromEuler(spin ? EU.set(...spin) : EU.set(0, 0, a)); m.setMatrixAt(m.count, M4.compose(V(x, y, z), QT, V(sx, sy, spin ? sx * .85 : sx))); m.setColorAt(m.count++, CO.setRGB(c, d, 0)); };
const done = m => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };
const R = (seed, n, f) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => f(r, i)); };

// ---------- rocks thrown out: closed-form flight ----------
const BOMB = R(83, 230, (r, i) => { const a = TAU * r(), sp = .35 + 1.25 * r(); return { t0: i < 110 ? .25 * r() : 2.8 * r(), vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * .9 + (i % 9 === 0 ? 2.2 : 0), vy: 2.3 + 3.2 * r(), s: i % 9 === 0 ? .055 + .05 * r() : .016 + .032 * r() ** 2, k: r() }; });
const SPARK = R(97, 170, r => ({ a: TAU * r(), s: .12 + .38 * r(), vy: .9 + 1.0 * r(), p: r(), z: .010 + .012 * r() }));
function throwRocks(tau) { if (tau <= 0) return; for (const b of BOMB) { const a = tau - b.t0; if (a <= 0) continue; const y = 2.85 + b.vy * a - .85 * a * a; if (y < .6) continue; put(rocks, b.vx * a, y, b.vz * a, b.s * ss(0, .1, a), b.s, 0, clamp(1.15 * Math.exp(-a * .75)), b.k, [a * 3 * b.k + b.k * 6, a * 4, a * 2.2]); } }
function fountain(t, k) { if (k <= 0) return; for (const b of SPARK) { const a = ((t * .9 + b.p) % 1) * 1.15, vy = b.vy * k * 1.35, vx = Math.cos(b.a) * b.s * k, y = 2.75 + vy * a - 1.0 * a * a; if (y < 2.6) continue; put(rocks, vx * a, y, Math.sin(b.a) * b.s * a, b.z * .7, b.z * 2.3, Math.atan2(-vx, vy - 2 * a), 1.2 - .5 * a, .5); } }

const obj = new THREE.Group(); obj.add(m, rocks);
function update(t, o = {}) { rocks.count = 0; fountain(t, o.fountain ?? 0); throwRocks(o.uTau ?? 0); done(rocks); set({ ...o, T: t }); sync(); renderer.toneMappingExposure = .62; bloom.strength = .32; }
return { obj, update };
}
