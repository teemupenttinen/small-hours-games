# what has been on the corridor's floor: red = black smears (drags, wheels), green = water, blue = old brown. python3 tools/woods/below-floor.py (needs numpy, pillow) -> assets/woods/below-floor.webp. 9.8 x 1.7 m, x to the right, z down
from PIL import Image,ImageDraw,ImageFilter
import numpy as np,random,math
import os;D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/woods/');S=2;W,H=3072*S,532*S;K=W/9.8;r=random.Random(12)
px=lambda x,z:((x-3.4)*K,(z-6)*K)
def layer(): i=Image.new('L',(W,H),0);return i,ImageDraw.Draw(i)
def noise(f,fx,seed):
  g=np.random.RandomState(seed).rand(max(2,int(1.7*f)),max(2,int(9.8*fx)));return np.asarray(Image.fromarray((g*255).astype('uint8')).resize((W,H),Image.BICUBIC),float)/255
def bez(p,n=400):
  o=[];
  for s in range(len(p)-1):
    a,b,c,d=p[max(0,s-1)],p[s],p[s+1],p[min(len(p)-1,s+2)]
    for i in range(n//(len(p)-1)):
      t=i/(n//(len(p)-1));o.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t**3) for k in(0,1)))
  return o
dr,d=layer();bl,e=layer()
# from each pane to the foot of the ladder you came by: heels, and what was between them
ways=[[(5.55,7.78),(5.5,7.45),(5.15,7.12),(4.6,6.95),(4.05,6.86)],[(8.2,7.78),(8.05,7.4),(7.4,7.08),(6.2,6.98),(5.1,6.8),(4.1,6.8)],[(10.7,7.78),(10.5,7.42),(9.8,7.1),(8.4,6.78),(6.9,6.86),(5.4,7.0),(4.05,6.92)]]
for w,(p,wd) in enumerate(zip(ways,(.05,.2,.045))):
  q=bez(p)
  for side in(-1,1):
    for hair in range(16):
      off=side*(.075 if w!=1 else .12)+r.gauss(0,wd*.36);on=True;last=None;f0=r.uniform(35,150)
      for i,(x,z) in enumerate(q):
        a=q[min(i+3,len(q)-1)];b=q[max(i-3,0)];l=math.hypot(a[0]-b[0],a[1]-b[1]) or 1;nx,nz=-(a[1]-b[1])/l,(a[0]-b[0])/l;wob=.012*math.sin(i*.07+w*2)+.006*math.sin(i*.31+hair)
        if r.random()<.02: on=not on
        c=px(x+nx*(off+wob),z+nz*(off+wob))
        if last and on: d.line([last,c],fill=int(f0*(.55+.45*math.sin(i*.05+hair)**2)),width=int(r.choice([2,3,5,7])*S*.8))
        last=c
  for i in range(0,len(q),5):   # brown, thinning out on the way
    x,z=q[i];k=(1-i/len(q))**1.2 if w!=0 else .7*(1-i/len(q));R=(wd*1.1+.03)*K*r.uniform(.5,1.1);c=px(x+r.gauss(0,.02),z+r.gauss(0,.03));e.ellipse([c[0]-R*1.6,c[1]-R*.8,c[0]+R*1.6,c[1]+R*.8],fill=int(150*k+12))
# trolley wheels, soles
for _ in range(26):
  x=r.uniform(3.8,12.8);z=r.uniform(6.3,7.5);a=r.gauss(0,.16);l=r.uniform(.15,.9);c=px(x,z);g=px(x+math.cos(a)*l,z+math.sin(a)*l);d.arc([min(c[0],g[0]),min(c[1],g[1])-30*S,max(c[0],g[0])+1,max(c[1],g[1])+30*S],r.uniform(180,250),r.uniform(260,350),fill=r.randint(40,120),width=r.choice([2,3,5])*S)
dr=np.asarray(dr.filter(ImageFilter.GaussianBlur(1.6*S)),float)/255;bl=np.asarray(bl.filter(ImageFilter.GaussianBlur(15*S)),float)/255
n1,n2,n3=noise(60,12,1),noise(18,5,2),noise(130,130,3)
dr=dr*(.6+.9*n1);bl=bl*np.clip(1.7*n1*.6+.7*n2-.15,0,1.3)*(.75+.5*n3)
# bare feet, wet: out of the dark end, one after the other, to the foot of the ladder, and no further
wt,g=layer()
def foot(x,z,a,left,f):
  m=-1 if left else 1;L=.245
  def pt(u,v): X=u*L;Y=v*L*m;return px(x+math.cos(a)*X-math.sin(a)*Y,z+math.sin(a)*X+math.cos(a)*Y)
  def el(u,v,ru,rv,k=1.,rot=0):
    P=[]
    for i in range(28):
      t=i/28*6.2832;c,s=math.cos(t)*ru,math.sin(t)*rv;P.append(pt(u+c*math.cos(rot)-s*math.sin(rot),v+c*math.sin(rot)+s*math.cos(rot)))
    g.polygon(P,fill=int(f*k))
  el(-.375,.0,.12,.118);el(-.2,.045,.2,.085,.92);el(0.0,.08,.25,.085,.9);el(.12,.045,.16,.13,.95);el(.215,-.045,.1,.13,1,.2);el(.2,.09,.1,.1,.95)
  for u,v,R in[(.43,-.105,.058),(.448,-.012,.038),(.428,.055,.034),(.395,.115,.031),(.35,.168,.029)]: el(u,v,R*1.12,R)
x=12.7;i=0
while x>4.35:
  left=i%2==0;foot(x,6.62+.055*math.sin(x*1.1)+(.075 if left else -.075)+r.gauss(0,.01),math.pi+(.10 if left else -.10)+r.gauss(0,.05),left,255-r.uniform(0,60));x-=.50+r.gauss(0,.03);i+=1
foot(4.16,6.93,math.pi+.06,True,255);foot(4.19,6.76,math.pi-.05,False,255)     # side by side, toes to the wall
for _ in range(150): X=r.uniform(4.1,12.7);c=px(X,6.62+r.gauss(0,.12));R=r.uniform(1.2,5)*S;g.ellipse([c[0]-R,c[1]-R,c[0]+R,c[1]+R],fill=r.randint(120,240))
wt=np.asarray(wt.filter(ImageFilter.GaussianBlur(1.5*S)),float)/255;wt=np.clip(wt*(.55+.8*n1)*1.25-.05,0,1)
pd,g=layer()                                                                       # under the jacket
for a,b,R in[(5.52,6.2,.15),(5.42,6.25,.1),(5.63,6.21,.1),(5.55,6.33,.09),(5.7,6.3,.05),(5.36,6.18,.06)]: c=px(a,b);q=R*K;g.ellipse([c[0]-q,c[1]-q*.75,c[0]+q,c[1]+q*.75],fill=255)
pd=np.asarray(pd.filter(ImageFilter.GaussianBlur(9*S)),float)/255;pd=1/(1+np.exp(-(pd-.42+.12*(n1-.5))*40));wt=np.maximum(wt,pd)
o=Image.fromarray(np.clip(np.stack([dr,wt,bl],-1)*255,0,255).astype('uint8')).resize((W//S,H//S),Image.LANCZOS);o.save(D+'below-floor.webp',quality=82,method=6);
import os;print(os.path.getsize(D+'below-floor.webp'))
