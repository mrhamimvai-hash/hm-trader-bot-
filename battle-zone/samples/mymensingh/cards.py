from PIL import Image,ImageDraw,ImageFilter
import numpy as np,math,random
B='/tmp/claude-0/s/869700923247/scratchpad/ph/';random.seed(5)
def rgba(n):
    a=Image.open(B+'mt/'+n+'_diff_1k.jpg').convert('RGB');m=Image.open(B+'mt/'+n+'_alpha_1k.png').convert('L');m=np.asarray(m.resize(a.size))*(np.asarray(a).max(2)>34);a.putalpha(Image.fromarray(m.astype('uint8')).filter(ImageFilter.MinFilter(3)));return a
L=rgba('island_tree_01_leaves');lv=[L.crop(b) for b in[(15,0,178,470),(172,0,362,400),(486,0,612,380),(15,600,175,1024),(178,590,318,1024)]]
lv=[l.crop(l.getchannel('A').point(lambda v:255*(v>90)).getbbox()) for l in lv]
def bleed(im):
    a=np.asarray(im).astype(float);al=a[...,3:]/255;rgb=a[...,:3]*al;w=al.copy()
    for r in(2,5,12,30,80):
        f=lambda x:np.asarray(Image.fromarray(np.clip(x,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)
        c=f(rgb);k=f(np.repeat(w*255,3,2))/255;fill=c/np.maximum(k,1e-3);mask=(w<.05)&(k[...,:1]>.02);rgb=np.where(mask,fill,rgb);w=np.where(mask,1,w)
    o=np.where(al>.05,a[...,:3],np.where(w>0,rgb,[60,75,30]));return Image.fromarray(np.dstack([np.clip(o,0,255),a[...,3]]).astype('uint8'),'RGBA')
def put(S,sp,x,y,ang,l,br,wk):# base at x,y pointing ang from up, clockwise
    s=l/sp.height;t=sp.resize((max(2,int(sp.width*s*wk)),int(l)),Image.LANCZOS)
    c=t.getchannel('A');rgb=t.convert('RGB').point(lambda v:min(255,int(v*br)));t=rgb.convert('RGBA');t.putalpha(c)
    q=Image.new('RGBA',(int(l*2),)*2);q.paste(t,(int(l-t.width/2),0));q=q.rotate(-math.degrees(ang),Image.BICUBIC);S.alpha_composite(q,(int(x-l),int(y-l))) if x-l>=0 and y-l>=0 and x+l<=S.width and y+l<=S.height else S.paste(Image.alpha_composite(S.crop((int(x-l),int(y-l),int(x-l)+q.width,int(y-l)+q.height)),q),(int(x-l),int(y-l)))
S=Image.new('RGBA',(1024,1024));items=[]
def twig(x,y,a,l,d):
    ex,ey=x+math.sin(a)*l,y-math.cos(a)*l;ImageDraw.Draw(S).line([(x,y),((x+ex)/2+8,(y+ey)/2),(ex,ey)],fill=(74,60,42,255),width=2+3*d)
    if d:
        for i in range(6): t=.22+i*.15;twig(x+(ex-x)*t,y+(ey-y)*t,a+(1 if i%2 else -1)*random.uniform(.45,1.),l*random.uniform(.4,.6),d-1)
    n=7 if d else 8
    for i in range(n): t=.25+.75*i/(n-1);items.append((x+(ex-x)*t,y+(ey-y)*t,a+(1 if i%2 else -1)*random.uniform(.25,1.15)*(1 if i<n-1 else .2),random.uniform(80,120)))
twig(512,1010,0,640,2);random.shuffle(items)
for k,(x,y,a,l) in enumerate(items): put(S,random.choice(lv),x,y,a,l,.5+.75*k/len(items)*random.uniform(.85,1.1),random.uniform(.7,1.))
bleed(S).save(B+'leafA.png')
J=rgba('jacaranda_tree_leaves');fr=J.crop((160,10,1024,490)).rotate(90,expand=True);fr=fr.crop(fr.getchannel('A').getbbox());f2=J.crop((230,560,1024,930)).rotate(-90,expand=True);f2=f2.crop(f2.getchannel('A').getbbox())
S=Image.new('RGBA',(1024,1024));it=[]
ImageDraw.Draw(S).line([(512,1010),(520,560),(512,300)],fill=(84,66,44,255),width=9)
for i in range(22): t=i/21;it.append((514,960-t*640,(1 if i%2 else -1)*random.uniform(.5,1.35)*(1.05-.7*t),random.uniform(330,470)*(1-.2*t)))
random.shuffle(it)
for k,(x,y,a,l) in enumerate(it): put(S,random.choice([fr,fr.transpose(0),fr]),x,y,a,l,.75+.65*k/len(it),1)
bleed(S).save(B+'leafB.png')
im=Image.new('RGB',(1536,512),(150,170,190))
for i,n in enumerate(['leafA','leafB']): a=Image.open(B+n+'.png').resize((512,512));im.paste(a,(512*i,0),a)
im.paste(fr.resize((250,500)),(1100,0));im.save(B+'t.png')
