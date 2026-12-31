from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,subprocess
import imageio_ffmpeg as ff
labs=json.loads(subprocess.check_output(['node','-e',"const l=require('./miniprogram/labs');console.log(JSON.stringify(l.topics.map((t,k)=>[t,l.trace(k)])))"]).decode())
def font(s):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',s)
for k,(t,frames) in enumerate(labs):
 path=Path('miniprogram/assets')/('unit%d.mp4'%k)
 writer=ff.write_frames(str(path),(640,360),fps=4,codec='libx264',quality=6,output_params=['-movflags','+faststart'])
 writer.send(None)
 for i,fr in enumerate(frames+[dict(msg=t[3],values=frames[-1]['values'],hot=[])]):
  im=Image.new('RGB',(640,360),'#121e45');d=ImageDraw.Draw(im)
  def txt(x,y,msg,s=20,c='white',anchor='mm'):d.text((x,y),msg,font=font(s),fill=c,anchor=anchor)
  txt(30,38,'AstraLab   /   %02d    '%(k+1)+t[0],24,'white','lm')
  txt(604,38,'%02d / %02d'%(i+1,len(frames)+1),17,'#8adcff','rm')
  vals=fr['values'];width=min(85,570//max(1,len(vals)))
  if fr.get('edges'):
   pts=[(320,91),(174,164),(466,164),(320,236)] if k==8 else [(320,93),(184,152),(456,152),(110,222),(244,222),(396,222),(530,222)]
   for u,v,*w in fr['edges']:
    a,b=pts[u],pts[v];d.line([a,b],fill='#83a3f4',width=3)
    if w:txt((a[0]+b[0])/2,(a[1]+b[1])/2-14,str(w[0]),17,'#fff6aa')
  for j,x in enumerate(vals):
   color='#ff975f' if j in fr['hot'] else '#4865df'
   if fr.get('edges'):
    u,v=pts[j];d.rounded_rectangle((u-34,v-20,u+34,v+20),15,fill=color);txt(u,v,str(x))
   else:
    u=320+(j-(len(vals)-1)/2)*width
    h=54 if k>=4 else 38+int(x)*15
    d.rounded_rectangle((u-width*.41,225-h,u+width*.41,225),9,fill=color);txt(u,245,str(j),14,'#aabafa');txt(u,205-h/3,str(x))
  txt(320,292,fr['msg'],min(20,560//len(fr['msg'])))
  txt(320,333,t[2],16,'#9abfff')
  for _ in range(9):writer.send(im.tobytes())
 writer.close();print(k,path.stat().st_size)
