# packs the pictures of below-cctv.mjs: python3 tools/woods/below-cctv.py (needs pillow), from the folder that holds cc/
import sys;import os;D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/woods/')
from PIL import Image,ImageOps,ImageFilter,ImageDraw
N=['path','pine','cabin','table','car','bog','hatch','home','figure','trail','lens','path2'];o=Image.new('L',(1280,720),20)
for i,n in enumerate(N):
  f='cc/%s.jpg'%n
  if not os.path.exists(f): continue
  im=Image.open(f).convert('L');W,H=im.size;im=im.crop((40,40,W-40,H-40-0)).resize((320,240),Image.LANCZOS)
  im=im.filter(ImageFilter.GaussianBlur(.7));im=ImageOps.autocontrast(im,cutoff=(1,.6)).point(lambda v:int(10+(v/255)**.85*238));im=im.filter(ImageFilter.UnsharpMask(2,90,2))
  o.paste(im,((i%4)*320,(i//4)*240))
o.convert('RGB').save(D+'below-cctv.webp',quality=72,method=6);o.save('cc/sheet.png');print(os.path.getsize(D+'below-cctv.webp'))
