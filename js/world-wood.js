// The wood of the house: 32 lengths of hewn pine, 8 m each, drawn once at the start by the graphics card, so that every log and board has a stretch of its own.
// A trunk is a bundle of growth rings round a pith that wanders; the axe cuts it flat. Where the cut runs close to a ring the grain opens in long tongues, and it parts round
// the knots. Two photographed woods lie over that, mixed by noise. R: how light, against an average of .5. G: height, 0-1 for 5 mm.
import * as THREE from 'three';

export const STRIPS = 32, LONG = 8, WIDE = 0.36; // metres along a strip and across it
const SIZE = [4096, 8192];

const FRAG = `
precision highp float; varying vec2 vUv; uniform sampler2D tA,tB; uniform float uS;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)+uS*.0137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y*3.7); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+vec2(71.3,19.7))); }
// value noise that closes on itself along the strip: n cells to its length
float vn(float l,float n,float w){ vec2 p=vec2(l*n,w),i=floor(p),f=p-i; f=f*f*(3.-2.*f); float a=mod(i.x,n),b=mod(i.x+1.,n); return mix(mix(h1(vec2(a,i.y)),h1(vec2(b,i.y)),f.x),mix(h1(vec2(a,i.y+1.)),h1(vec2(b,i.y+1.)),f.x),f.y); }
float fb(float l,float n,float w){ return vn(l,n,w)*.55+vn(l,n*2.,w*2.1+7.)*.3+vn(l,n*4.,w*4.3+3.)*.15; }
float lumi(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
// a photographed wood against its own average, so that it brings texture and no patches of its own. It starts again somewhere else every metre or so
float scan(sampler2D s,float L,float w,float T,vec2 win,float id){ float k=L/1.33+id*.37,i=floor(k),f=k-i,o=0.; for(int q=0;q<2;q++){ float j=mod(i+float(q),6.); vec2 r=h2(vec2(j,id*7.+3.)),r2=h2(vec2(j+9.,id*5.+1.)); vec2 uv=vec2(win.x+win.y*r.x+(r2.x<.5?-w:w)/T,L/T*(r2.y<.5?-1.:1.)+r.y*5.); float v=lumi(texture2D(s,uv).rgb)/max(.004,lumi(textureLod(s,uv,5.).rgb)); o+=v*(q==0?1.-smoothstep(.38,.62,f):smoothstep(.38,.62,f)); } return o; }
void main(){
  float L=vUv.x*${LONG}.,l=vUv.x,w=(vUv.y-.5)*${WIDE},s=uS; vec2 a=h2(vec2(3.,1.)),b=h2(vec2(5.,2.)),c0=h2(vec2(8.,4.));
  // the trunk
  float d=mix(.035,.095,a.x)+(vn(l,5.,1.)-.5)*.055+(vn(l,17.,2.)-.5)*.014, pw=(a.y-.5)*.09+(vn(l,4.,5.)-.5)*.1;
  float wx=w+(vn(l,26.,w*9.)-.5)*.009+(vn(l,90.,w*40.)-.5)*.0022;
  // knots come in whorls, a hand or two apart; dead ones are ringed with black
  float bulge=0.,kn=0.,kr=0.,kc=0.,kd=9.; for(int q=-1;q<=1;q++) for(int e=0;e<3;e++){
    float ci=floor(l*15.)+float(q), cm=mod(ci,15.); vec2 r=h2(vec2(cm,40.+float(e))),u=h2(vec2(cm,60.+float(e))),g=h2(vec2(cm,90.)); if(r.x>(e==0?.62:e==1?.34:.16)) continue;
    float R=mix(.0045,.0155,u.x*u.x)+(u.x>.93?.008:0.), kL=(ci+.25+.5*g.x)/15.*${LONG}.+(u.y-.5)*.09, kw=(r.y-.5)*.3, el=1.1+1.5*g.y*u.y; vec2 v=vec2((L-kL)/el,w-kw); float an=atan(v.y,v.x), m=length(v)*(1.+.13*sin(an*2.+u.y*9.)+.09*sin(an*3.+r.y*20.)+.05*sin(an*7.+u.x*30.))/R;
    vec2 z=vec2((L-kL)/(R*6.),(w-kw)/(R*2.)); bulge+=R*1.5*exp(-dot(z,z)); if(m<kd){ kd=m; kr=R; kc=u.y; } kn=max(kn,smoothstep(1.06,.94,m)); }
  float r=sqrt(d*d+(wx-pw)*(wx-pw))+bulge;
  float c=r*mix(300.,470.,b.x)+2.6*vn(l,3.,r*70.)+.5*vn(l,40.,w*50.), fr=fract(c), hr=h1(vec2(floor(c),77.)), fw=clamp(fwidth(c)*1.1,0.,1.);
  float late=smoothstep(.3,.86,fr)*(1.-smoothstep(.9,1.,fr)); late=mix(late,.36,smoothstep(.35,.95,fw))*(.45+.75*hr);
  // old silver fibres, long and thin
  float f1=vn(l,34.,w*420.),f2=vn(l,120.,w*760.),f3=vn(l,11.,w*130.),pa=fb(l,9.,w*11.),pb=fb(l,31.,w*34.);
  float show=smoothstep(.25,.62,pa+.22*b.y-.05); // where dirt and damp have not covered the rings
  float lum=1.+(.36-late)*mix(.5,1.05,c0.x*c0.x)*show+(f1-.5)*.36+(f2-.5)*.22+(f3-.5)*.3+(pb-.5)*.6+(fb(l,5.,w*4.+40.)-.5)*.55;
  float hgt=.5+.1*late*show+(f1-.5)*.13+(f2-.5)*.05+(f3-.5)*.08;
  float mA=smoothstep(.4,.6,fb(l,13.,w*8.+20.)+(vn(l,60.,w*60.)-.5)*.25), sa=clamp(scan(tA,L,w,1.15,vec2(.63,.05),s),.35,1.7), sb=clamp(scan(tB,L,w,.9,vec2(.2,.6),s+40.),.4,1.6);
  lum*=mix(1.,sa,.8*mA)*mix(1.,sb,.85*(1.-mA)); hgt+=(mix(sb,sa,mA)-1.)*.14;
  // the broadaxe: shallow scoops across the grain, each with a crisp lip, only where nobody planed them away
  float axe=0.; { float hew=smoothstep(.42,.6,vn(l,7.,31.)+(c0.x-.5)*.55), tl=(c0.y<.5?-1.:1.)*mix(.25,.75,a.y), n=floor(mix(34.,66.,b.x)); float bq=w/.085+c0.x*3.+(vn(l,12.,51.)-.5)*1.6, bw=floor(bq), bf=bq-bw-.5, k=l*n+w*tl*7.+bf*bf*mix(-1.6,1.6,h1(vec2(bw,33.)))+h1(vec2(bw,31.))*3.+(vn(l,17.,w*6.+60.)-.5)*2.6+(vn(l,70.,w*50.+20.)-.5)*.22, i=floor(k), f=k-i, on=step(.45,h1(vec2(mod(i,n),bw+90.)))*(.45+.55*h1(vec2(mod(i,n),bw+130.)));
    hgt+=hew*on*(.24*(f*f-.33)-.05*smoothstep(.93,1.,f)); axe=hew*on*smoothstep(.86,.985,f)*(1.-smoothstep(.985,1.,f)); lum*=1.+hew*on*(.09*(f-.5)); lum*=1.-.17*axe*(.3+f1*1.3); }
  // drying checks: they follow the grain, start and end in nothing
  float ck=0.; for(int e=0;e<4;e++){ float fe=float(e),n=e==0?7.:e==1?13.:e==2?23.:41.,rows=e==0?.09:e==1?.05:e==2?.03:.014, wr=(w+(vn(l,19.,w*7.+fe*9.)-.5)*.012+(vn(l,150.,fe*5.+w*30.)-.5)*.0014)/rows+fe*.4, i=floor(l*n), j=floor(wr); vec2 r1=h2(vec2(i,j+100.+fe*37.)),r2=h2(vec2(i,j+300.+fe*37.)); if(r1.x>(e==0?.3:e==1?.3:.26)) continue;
    float f=l*n-i,x0=.05+.35*r1.y,x1=.95-.35*r2.x,t=clamp((f-x0)*(x1-f)*4./((x1-x0)*(x1-x0)),0.,1.),hw=(e==0?.0015:e==1?.0011:.0006)*(.4+r2.y)*sqrt(t),dw=abs((wr-j-.5+(r2.x-.5)*.4+(f-.5)*(r2.y-.5)*.25)*rows); float px=.00005+fwidth(w)*.7; ck=max(ck,clamp((hw+px*.5-dw)/px,0.,1.)*min(1.,2.*hw/px)*step(.0001,t)); }
  lum*=1.-.88*ck; hgt-=.4*ck;
  // the knots themselves
  if(kd<3.){ float dead=step(.55,kc); lum*=1.-.42*smoothstep(2.3,1.,kd)*(1.-kn); float in0=.34+.09*sin(kd*19.+f2*3.)+.24*(f1-.5)+.16*kc; lum=mix(lum,in0,kn*.93); lum*=1.-dead*.8*smoothstep(.2,.02,abs(kd-1.-.12*(f1-.5)))*smoothstep(.25,.6,vn(l,600.,w*160.+kc*30.)); hgt+=kn*(dead>.5?-.12:.08)*smoothstep(1.,.6,kd)-dead*.12*smoothstep(.14,.03,abs(kd-1.)); }
  // woodworm, in colonies
  { vec2 p=vec2(L,w)/.013,i=floor(p),q=h2(i+vec2(7.,500.)); float wm=smoothstep(.66,.76,fb(l,10.,w*7.+80.))*step(.72,q.x),m=length((fract(p)-.25-.5*h2(i+vec2(1.,700.)))*.013); float hole=wm*smoothstep(.0013,.0007,m); lum*=1.-.85*hole; hgt-=.3*hole; }
  gl_FragColor=vec4(clamp(lum*.5,.02,1.),clamp(hgt,0.,1.),0.,1.);
}`;

export function bakeWood(renderer, tex) {
  const small = renderer.capabilities.maxTextureSize < SIZE[1] ? 2 : 1, W = SIZE[0] / small, HT = SIZE[1] / small;
  const rt = new THREE.WebGLRenderTarget(W, HT, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const m = new THREE.ShaderMaterial({ uniforms: { tA: { value: tex.rough_wood_d }, tB: { value: tex.fine_grained_wood_d }, uS: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), S = new THREE.Scene(), C = new THREE.Camera(), was = renderer.getRenderTarget(), clear = renderer.autoClear; q.frustumCulled = false; S.add(q); renderer.autoClear = false; rt.scissorTest = true;
  for (let i = 0; i < STRIPS; i++) { if (i === STRIPS - 1) rt.texture.generateMipmaps = true; m.uniforms.uS.value = i + 1; const h = HT / STRIPS; rt.viewport.set(0, i * h, W, h); rt.scissor.set(0, i * h, W, h); renderer.setRenderTarget(rt); renderer.render(S, C); } // strip by strip, so no single draw is long
  renderer.setRenderTarget(was); renderer.autoClear = clear; q.geometry.dispose(); m.dispose(); return rt.texture;
}
