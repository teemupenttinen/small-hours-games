# lino and wear. python3 tools/woods/below-surfaces.py (needs numpy, pillow) -> below-lino.webp, below-wear.webp
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
import os;D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/woods/')
rs=np.random.RandomState(4);N=1024
def noise(f,seed,ax=1.0):
  r=np.random.RandomState(seed);F=np.fft.fftfreq(N)*N;X,Y=np.meshgrid(F,F*ax);R=np.hypot(X,Y);A=np.exp(-((R-f)/(f*.55))**2);z=np.fft.ifft2(np.fft.fft2(r.randn(N,N))*A).real;return z/z.std()
u=noise(5,1);v=noise(9,2);w=noise(40,3,3.0);chip=noise(150,5,2.2);fine=noise(330,6)
yy,xx=np.mgrid[0:N,0:N]
def warp(a,k):return a[(yy+(u*k).astype(int))%N,(xx+(v*k).astype(int))%N]
m=.55*warp(w,14)+.35*warp(chip,6)+.12*fine
base=np.array([118,126,112.]);t=np.clip(m,-2.2,2.2)[...,None]
img=base+t*np.array([9,8.5,8.])+np.clip(warp(chip,8)-1.35,0,1)[...,None]*np.array([38,38,34])-np.clip(-warp(chip,8)-1.5,0,1)[...,None]*30+noise(3,8)[...,None]*2.2
sc=Image.new('L',(N,N),0);d=ImageDraw.Draw(sc)
for i in range(46):
  x,y=rs.rand(2)*N;a=rs.rand()*6.28;l=10+rs.rand()*60;b=rs.randn()*.4
  p=[(x+np.cos(a+b*k/6)*l*k/6,y+np.sin(a+b*k/6)*l*k/6) for k in range(7)]
  c=int(50+rs.rand()*120);wd=int(1+rs.rand()*3)
  for ox in(-N,0,N):
    for oy in(-N,0,N): d.line([(q[0]+ox,q[1]+oy) for q in p],fill=c,width=wd)
sc=np.asarray(sc.filter(ImageFilter.GaussianBlur(1.1)),float)[...,None]/255
img=img*(1-sc*.45)
Image.fromarray(np.clip(img,0,255).astype('uint8')).save(D+'below-lino.webp',quality=80,method=6)
R=noise(4,11)+.5*noise(11,12)+.3*noise(29,13);G=noise(120,14)+.5*noise(260,15);B=noise(60,16,.06)*np.clip(noise(3,17)*.6+.5,0,1.4)+.3*noise(140,18,.05)
o=np.stack([128+R*30,128+G*30,128+B*32],-1);Image.fromarray(np.clip(o,0,255).astype('uint8')).save(D+'below-wear.webp',quality=78,method=6)
