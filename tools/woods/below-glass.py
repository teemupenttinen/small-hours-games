# python3 tools/woods/below-glass.py (needs pillow) -> assets/woods/below-glass.webp
# what has been done to the inside of the glass: three panes side by side, white = scratched, soft grey = greasy smears
from PIL import Image,ImageDraw,ImageFilter,ImageFont
import random,math
import os;D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/woods/')
S=2;w,h=512*S,768*S;out=Image.new('L',(w*3,h),0)
for p in range(3):
  r=random.Random(70+p);sm=Image.new('L',(w,h),0);d=ImageDraw.Draw(sm)
  def hand(x,y,k,a,drag):   # a palm and five fingers, dragged down
    for j in range(drag):
      f=int(120*(1-j/drag)**1.5);yy=y+j*3*S
      d.ellipse([x-20*k,yy-18*k,x+20*k,yy+24*k],fill=f)
      for i,(ang,l) in enumerate([(-1.0,34),(-.45,52),(-.1,58),(.25,54),(.62,44)]):
        for t in range(5):
          q=.55+t*.11;X=x+math.sin(ang+a)*l*k*q*1.15;Y=yy-math.cos(ang+a)*l*k*q*1.15;R=(6.5-t*.5)*k;d.ellipse([X-R,Y-R,X+R,Y+R],fill=f)
  if p==0: hand(330*S/1,300*S,S*.8,.1,40);hand(180*S,330*S,S*.8,-.15,14)
  if p==1:
    for i in range(7): x=r.uniform(120,400)*S;y=r.uniform(180,380)*S;R=r.uniform(18,46)*S;d.ellipse([x-R,y-R*.7,x+R,y+R*.7],fill=int(r.uniform(40,95)))   # a wet muzzle
  if p==2: hand(256*S,420*S,S*.62,0,6);hand(150*S,250*S,S*.62,-.2,60)
  sm=sm.filter(ImageFilter.GaussianBlur(5*S)).point(lambda v:v*.55)
  sc=Image.new('L',(w,h),0);d=ImageDraw.Draw(sc)
  def stroke(x,y,a,l,wd,f,bend=.0):
    n=26;px,py=x,y
    for i in range(n):
      a2=a+bend*i/n+r.gauss(0,.012);X=px+math.cos(a2)*l/n;Y=py+math.sin(a2)*l/n;t=i/n
      if r.random()>.1: d.line([px,py,X,Y],fill=int(f*(math.sin(math.pi*min(1,t*1.6+.12))**.6 if t<.6 else 1-(t-.6)*1.6)),width=max(1,int(wd)))
      px,py=X,Y
  def claw(x,y,a,l,n,gap,f):
    for i in range(n): stroke(x+math.cos(a+1.57)*gap*i,y+math.sin(a+1.57)*gap*i+r.uniform(-1,1)*14*S,a+r.gauss(0,.03),l*r.uniform(.7,1.1),r.uniform(1,3)*S*.7,f*r.uniform(.6,1),r.gauss(0,.12))
  for i in range([9,14,7][p]): claw(r.uniform(60,430)*S,r.uniform([140,240,120][p],[520,640,430][p])*S,1.57+r.gauss(0,.35),r.uniform(40,170)*S,r.choice([4,4,5,3]) if p!=1 else 2,r.uniform(9,15)*S*(1 if p!=1 else 2.6),r.uniform(90,235))
  for i in range(90): stroke(r.uniform(0,512)*S,r.uniform(0,768)*S,r.uniform(0,6.3),r.uniform(8,60)*S,1,r.uniform(20,80),r.gauss(0,.6))
  if p==0:   # days, counted
    for k in range(13):
      x=(58+(k%7)*30)*S;y=(560+(k//7)*44)*S
      for j in range(4): stroke(x+j*5*S,y+r.uniform(-2,2)*S,1.57,26*S,1.6*S,200)
      stroke(x-3*S,y+20*S,-.75,30*S,1.6*S,210)
  if p==2:   # written from inside, so it stands mirrored
    t=Image.new('L',(300*S,110*S),0);e=ImageDraw.Draw(t);pts={'K':[[(0,0),(0,1)],[(.7,0),(0,.55)],[(.2,.42),(.75,1)]],'O':[[(.35,0),(.02,.35),(.05,.8),(.4,1),(.7,.7),(.68,.25),(.35,0)]],'T':[[(0,.05),(.8,0)],[(.4,0),(.36,1)]],'I':[[(.2,0),(.24,1)]]}
    for i,c in enumerate('KOTI'):
      for pl in pts[c]:
        for rep in range(3): e.line([((14+i*70+x*58+r.uniform(-1.6,1.6))*S,(12+y*82+r.uniform(-1.6,1.6))*S) for x,y in pl],fill=int(r.uniform(150,240)),width=int(1.3*S))
    t=t.transpose(Image.FLIP_LEFT_RIGHT);sc.paste(Image.new('L',t.size,235),(110*S,470*S),t)
  a=Image.new('L',(w,h));a.putdata([min(255,x+y) for x,y in zip(sm.get_flattened_data() if hasattr(sm,'get_flattened_data') else sm.getdata(),sc.getdata())]);out.paste(a,(p*w,0))
o=out.resize((1536,768),Image.LANCZOS);o.convert('RGB').save(D+'below-glass.webp',quality=80,method=6);
