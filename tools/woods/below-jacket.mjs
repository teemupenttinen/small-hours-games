// Hangs one wet work jacket on a clothes hanger: a small cloth simulation. nice -n 15 node tools/woods/below-jacket.mjs, then below-bake.mjs -> assets/woods/below-jacket.bin (positions in 0.1 mm from the hook, and how deep in a fold)
import fs from 'fs';import zlib from 'zlib';
export const NU=88,NV=64,NC=6,MU=34,MV=48;                              // round the body, neck to hem (first NC rows are the collar), round a sleeve, down a sleeve
const F=process.argv[2]||new URL('../../assets/woods/below-jacket.bin',import.meta.url);
let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,P=[],PI=Math.PI,mix=(a,b,t)=>a+(b-a)*t;
const bi=(i,j)=>j*(NU+1)+i,nb=(NU+1)*NV,si=(k,i,j)=>nb+k*MU*MV+j*MU+((i%MU)+MU)%MU;
for(let j=0;j<NV;j++)for(let i=0;i<=NU;i++){const f=PI/2+2*PI*i/NU,c=Math.cos(f),n=Math.sin(f),q=n*n;let a,b,y;
  if(j<NC){const t=(NC-j)/NC;a=.078+.012*t;b=.07+.014*t;y=.062*t-(n>0?.03*q*(1-t*.4):0)}
  else{const t=(j-NC)/(NV-1-NC),k=Math.min(1,t/.2),h=Math.max(0,(t-.2)/.8);a=.078+.155*Math.pow(k,.9)+.022*h;b=.07+.046*k+.012*h;y=mix(mix(-.055*k,-.15*k-(n>0?.03*(1-k):0),q),-.73,h)}
  P.push(c*a,y,n*b+.17)}
for(const k of[-1,1])for(let j=0;j<MV;j++)for(let i=0;i<MU;i++){const t=j/(MV-1),f=2*PI*i/MU,e=Math.min(1,t*4),r=mix(.092,.058,t),L=t*.6,y0=-.165+Math.sin(f)*.098,z0=Math.cos(f)*.088,cx=.235+L*.42,cy=-.165-L*.9;
  P.push(k*mix(.215+.02*Math.sin(f),cx+.085+Math.sin(f)*r*.9,e),mix(y0,cy+Math.sin(f)*r*.42,e),mix(z0,Math.cos(f)*r,e)+.17)}
const n=P.length/3,X=Float64Array.from(P),O=X.slice(),V=new Float64Array(n*3),W=new Float64Array(n).fill(1);
const HO=new Uint8Array(n);for(let i=0;i<nb;i++){const x=Math.abs(P[i*3]),y=(P[i*3+1]+.165)/.098,z=(P[i*3+2]-.17)/.088;HO[i]=x>.12&&i>=NC*(NU+1)&&y*y+z*z<.8?1:0}      // armholes
const A=[],B=[],R=[],K=[],D=(a,b)=>Math.hypot(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]),con=(a,b,k,r)=>{if(HO[a]||HO[b])return;A.push(a);B.push(b);R.push(r??D(a,b));K.push(k)};
for(let j=0;j<NV;j++)for(let i=0;i<=NU;i++){const st=j<NC?2e-5:3e-5;if(i<NU)con(bi(i,j),bi(i+1,j),0);if(j<NV-1)con(bi(i,j),bi(i,j+1),0);if(i<NU&&j<NV-1){con(bi(i,j),bi(i+1,j+1),6e-6);con(bi(i+1,j),bi(i,j+1),6e-6)}if(i<NU-1)con(bi(i,j),bi(i+2,j),st);if(j<NV-2)con(bi(i,j),bi(i,j+2),j<NC-1?2e-5:st);if(j<NC&&i<NU-5)con(bi(i,j),bi(i+6,j),1.5e-4)}
for(let j=1;j<NV-1;j++)for(let i=1;i<NU;i++){const q=bi(i,j);if(HO[q]||![1,-1,NU+1,-NU-1].some(d=>HO[q+d]))continue;const k=P[q*3]<0?0:1;let m=-1,d=9;for(let e=0;e<MU;e++){const l=D(si(k,e,0),q);if(l<d){d=l;m=si(k,e,0)}}con(q,m,0,.003)}      // the seam round the armhole, from the other side
for(let j=30;j<NV-3;j++)con(bi(0,j),bi(NU,j),0,.007);for(let i=0;i<=NU;i++)for(let q=0;q<3;q++)con(bi(i,q),bi(i,q+6),4e-5);
for(const k of[0,1])for(let j=0;j<MV;j++)for(let i=0;i<MU;i++){const st=j>MV-6?6e-6:4e-5;con(si(k,i,j),si(k,i+1,j),0);con(si(k,i,j),si(k,i+2,j),st);if(j<MV-1){con(si(k,i,j),si(k,i,j+1),0);con(si(k,i,j),si(k,i+1,j+1),6e-6);con(si(k,i+1,j),si(k,i,j+1),6e-6)}if(j<MV-2)con(si(k,i,j),si(k,i,j+2),st);
  if(!j){let m=-1,d=9;for(let q=0;q<nb;q++){if(HO[q])continue;const l=D(si(k,i,0),q);if(l<d){d=l;m=q}}con(si(k,i,0),m,0,.004)}}
for(let i=0;i<n;i++)for(let c=0;c<3;c++)X[i*3+c]+=(rnd()-.5)*.004;
for(let i=0;i<nb;i++)if(HO[i])W[i]=0;const pin=[];for(const c of[NU/4,NU*3/4])for(let j=NC+1;j<NC+9;j++)for(let i=-1;i<=1;i++){const q=bi(c+i,j);pin.push([q,X[q*3]*.97,X[q*3+1]-.068-.05*Math.abs(X[q*3]/.23)**1.5+(c<30?.004:-.004),(X[q*3+2]-.17)]);W[q]=0}
for(let i=0;i<=NU;i++)for(let j=NV-3;j<NV;j++)W[bi(i,j)]=.55;          // hem: heavier, and full of water
for(const k of[0,1])for(let i=0;i<MU;i++)for(let j=MV-4;j<MV;j++)W[si(k,i,j)]=.6;
const FR=520,SUB=14,h=1/60/SUB,rad=.0078,cell=.0095,H=new Map(),grid=()=>{H.clear();for(let i=NC*(NU+1);i<n;i++){if(HO[i])continue;const k=(Math.floor(X[i*3]/cell)+400)*1e6+(Math.floor(X[i*3+1]/cell)+400)*1e3+Math.floor(X[i*3+2]/cell)+400;let l=H.get(k);if(!l)H.set(k,l=[]);l.push(i)}};
const AV=new Float64Array(n*3),T=performance.now();for(let f=0;f<FR;f++){const pull=(q=>q*q*(3-2*q))(Math.min(1,f/160)),damp=f<160?.985:f<440?.97:.9;
  for(let u=0;u<SUB;u++){for(let i=0;i<n;i++){if(!W[i])continue;V[i*3+1]-=9.8*h;for(let c=0;c<3;c++){V[i*3+c]*=damp;O[i*3+c]=X[i*3+c];X[i*3+c]+=V[i*3+c]*h}}
    for(const[q,x,y,z]of pin){X[q*3]=x;X[q*3+1]=mix(P[q*3+1],y,pull);X[q*3+2]=z+mix(.17,.066,pull)}
    for(let m=0;m<A.length;m++){const a=A[m]*3,b=B[m]*3,wa=W[A[m]],wb=W[B[m]],x=X[a]-X[b],y=X[a+1]-X[b+1],z=X[a+2]-X[b+2],l=Math.sqrt(x*x+y*y+z*z)||1e-9,g=(l-R[m])/(wa+wb+K[m]/(h*h)*.05+1e-9)/l;if(wa){X[a]-=x*g*wa;X[a+1]-=y*g*wa;X[a+2]-=z*g*wa}if(wb){X[b]+=x*g*wb;X[b+1]+=y*g*wb;X[b+2]+=z*g*wb}}
    if(u%3===2){grid();for(let i=NC*(NU+1);i<n;i++){if(HO[i])continue;const a=i*3,ix=Math.floor(X[a]/cell)+400,iy=Math.floor(X[a+1]/cell)+400,iz=Math.floor(X[a+2]/cell)+400;for(let p=-1;p<2;p++)for(let q=-1;q<2;q++)for(let r=-1;r<2;r++){const l=H.get((ix+p)*1e6+(iy+q)*1e3+iz+r);if(l)for(const j of l){if(j<=i)continue;const b=j*3,x=X[a]-X[b],y=X[a+1]-X[b+1],z=X[a+2]-X[b+2],d=x*x+y*y+z*z;if(d>=rad*rad||d<1e-12)continue;if(D(i,j)<rad*1.6||j>=nb&&(j-nb)%(MU*MV)<MU*9&&i<nb)continue;const w=W[i]+W[j];if(!w)continue;const e=Math.sqrt(d),g=(rad-e)/e/w*.35;X[a]+=x*g*W[i];X[a+1]+=y*g*W[i];X[a+2]+=z*g*W[i];X[b]-=x*g*W[j];X[b+1]-=y*g*W[j];X[b+2]-=z*g*W[j]}}}}
    for(let i=0;i<n;i++){const a=i*3,w=X[a+1]>-.075&&X[a+1]<.04?.03:.007;if(X[a+2]<w&&W[i]){X[a+2]=w;X[a]=mix(X[a],O[a],.5);X[a+1]=mix(X[a+1],O[a+1],.35)}}
    for(let i=0;i<n*3;i++)V[i]=Math.max(-4,Math.min(4,(X[i]-O[i])/h))}
  if(f>=FR-50)for(let i=0;i<n*3;i++)AV[i]+=X[i]/50;
  if(f%130===129){let v=0,m=0,q=0;for(let i=0;i<n*3;i++)if(W[i/3|0]){const a=Math.abs(V[i]);v+=a*a;if(a>m){m=a;q=i/3|0}}console.log('frame',f,'rms',Math.sqrt(v/n/3).toFixed(4),'max',m.toFixed(2),'at',q<nb?`body ${q%(NU+1)},${q/(NU+1)|0}`:`sleeve ${(q-nb)%MU},${((q-nb)%(MU*MV))/MU|0}`)}}
// how deep in a fold: the mean of the neighbours, along the normal, at two sizes
const I=[];for(let j=0;j<NV-1;j++)for(let i=0;i<NU;i++){const a=bi(i,j),b=bi(i,j+1);if(!(HO[a]||HO[b]||HO[a+1]||HO[b+1]))I.push(a,b,a+1,a+1,b,b+1)}for(const k of[0,1])for(let j=0;j<MV-1;j++)for(let i=0;i<MU;i++){const a=si(k,i,j),b=si(k,i,j+1),c=si(k,i+1,j),d=si(k,i+1,j+1);k?I.push(a,c,b,c,d,b):I.push(a,b,c,c,b,d)}
X.set(AV);{const L=Array.from({length:n},()=>[]);for(let t=0;t<I.length;t+=3)for(let k=0;k<3;k++)L[I[t+k]].push(I[t+(k+1)%3]);for(let r=0;r<2;r++){const Q=X.slice();for(let i=0;i<n;i++)if(L[i].length>5)for(let c=0;c<3;c++){let v=0;for(const j of L[i])v+=Q[j*3+c];X[i*3+c]=mix(Q[i*3+c],v/L[i].length,.5)}}}
const N=new Float64Array(n*3);for(let t=0;t<I.length;t+=3){const[a,b,c]=[I[t]*3,I[t+1]*3,I[t+2]*3],u=[0,1,2].map(k=>X[b+k]-X[a+k]),v=[0,1,2].map(k=>X[c+k]-X[a+k]),m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const q of[a,b,c])for(let k=0;k<3;k++)N[q+k]+=m[k]}
const nb8=Array.from({length:n},()=>[]);for(let t=0;t<I.length;t+=3)for(let k=0;k<3;k++)nb8[I[t+k]].push(I[t+(k+1)%3]);let S=X.slice();for(let r=0;r<10;r++){const Q=S.slice();for(let i=0;i<n;i++){const l=nb8[i];for(let c=0;c<3;c++){let v=S[i*3+c];for(const j of l)v+=S[j*3+c];Q[i*3+c]=v/(l.length+1)}}S=Q}
const o=new Int16Array(n*4);let lo=9,hi=-9;for(let i=0;i<n;i++){const a=i*3,l=Math.hypot(N[a],N[a+1],N[a+2])||1,c=((S[a]-X[a])*N[a]+(S[a+1]-X[a+1])*N[a+1]+(S[a+2]-X[a+2])*N[a+2])/l;lo=Math.min(lo,c);hi=Math.max(hi,c);for(let k=0;k<3;k++)o[i*4+k]=Math.round(X[a+k]*1e4);o[i*4+3]=HO[i]?-32768:Math.round(c*1e5)}
let b=[9,-9,9,-9,9,-9];for(let i=0;i<n;i++)for(let k=0;k<3;k++){b[k*2]=Math.min(b[k*2],X[i*3+k]);b[k*2+1]=Math.max(b[k*2+1],X[i*3+k])}
fs.writeFileSync(F,zlib.gzipSync(Buffer.from(o.buffer),{level:9}));console.log('verts',n,'tris',I.length/3,'box',b.map(v=>v.toFixed(2)).join(' '),'fold',lo.toFixed(4),hi.toFixed(4),'bytes',fs.statSync(F).size,'s',((performance.now()-T)/1000).toFixed(0));
