# Guns drawn from measures (mm): every part has an outline, a thickness and a material; light, wear and shade come from the resulting relief.
import numpy as np, cv2, sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G0
cv2.setNumThreads(1)
def G(a,s):
    sy,sx=(s if isinstance(s,tuple) else (s,s)); return cv2.GaussianBlur(np.asarray(a,np.float32),(0,0),sigmaX=sx,sigmaY=sy,borderType=cv2.BORDER_REFLECT)
def DT(m):
    m=m.astype(np.uint8); return cv2.distanceTransform(cv2.copyMakeBorder(m,1,1,1,1,cv2.BORDER_CONSTANT,value=0),cv2.DIST_L2,5)[1:-1,1:-1]
P=2.4; W,H=2480,1000; Y0=440; X0=20; T='gun/tex/'
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); MX=(xx-X0)/P; MY=(Y0-yy)/P
rng=np.random.default_rng(3)
def noise(s,sx=None,seed=0):
    n=G(np.random.default_rng(seed).standard_normal((H,W)).astype(np.float32),(s,sx or s)); return n/n.std()
def sm(p,n=10):
    p=np.array(p,float); q=[]
    for i in range(len(p)):
        a,b,c,d=p[i-1],p[i],p[(i+1)%len(p)],p[(i+2)%len(p)]
        for t in np.linspace(0,1,n,endpoint=False): q.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(q)
def rnd(p,r,n=6):
    """corners rounded with radius r"""
    p=np.array(p,float); q=[]
    for i in range(len(p)):
        a,b,c=p[i-1],p[i],p[(i+1)%len(p)]; u=a-b; v=c-b; lu,lv=np.hypot(*u),np.hypot(*v); k=min(r,lu*.45,lv*.45); s=b+u/lu*k; e=b+v/lv*k
        for t in np.linspace(0,1,n): q.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    return np.array(q)
def box(x0,x1,y0,y1,r=1.5): return rnd([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],r)
def disc(x,y,r): a=np.linspace(0,2*np.pi,28,endpoint=False); return np.stack([x+r*np.cos(a),y+r*np.sin(a)],1)
class Gun:
    def __init__(s): s.h=np.zeros((H,W),np.float32); s.m=np.zeros((H,W),np.uint8); s.id=np.zeros((H,W),np.int32); s.n=0; s.mats=['none']
    def mask(s,p):
        k=8; q=np.stack([X0+p[:,0]*P,Y0-p[:,1]*P],1); m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.round(q*256).astype(np.int32)],255,cv2.LINE_8,8); return m>0
    def lay(s,m,h,mat):
        if mat not in s.mats: s.mats.append(mat)
        w=m&(h>s.h); s.n+=1; s.h[w]=h[w]; s.m[w]=s.mats.index(mat); s.id[w]=s.n
    def part(s,p,t,mat,b=2.0,over=False):
        m=s.mask(p); d=DT(m)/P; e=np.clip(d,0,b); h=(t-b+np.sqrt(np.maximum(0,b*b-(b-e)**2))).astype(np.float32)
        if over: h=np.where(m,np.maximum(h,s.h+.01),h)
        s.lay(m,h,mat)
    def cyl(s,x0,x1,y,r,mat,r2=None,b=.8):
        r2=r if r2 is None else r2; k=np.clip((MX-x0)/(x1-x0),0,1); R=r+(r2-r)*k; e=np.minimum(MX-x0,x1-MX); R=R-np.where(e<b,b-e,0)*.7; q=R*R-(MY-y)**2; m=(e>=0)&(q>0); s.lay(m,np.sqrt(np.maximum(q,0)).astype(np.float32),mat)
    def cut(s,p,depth,b=.8,mat=None):
        m=s.mask(p)&(s.h>0); d=np.clip(DT(m)/P/b,0,1); s.h=np.where(m,np.maximum(.6,s.h-depth*d),s.h).astype(np.float32)
        if mat:
            if mat not in s.mats: s.mats.append(mat)
            s.m[m]=s.mats.index(mat)
    def hole(s,p): m=s.mask(p); s.h[m]=0; s.m[m]=0
    def rise(s,p,up,b=.8,mat=None):
        m=s.mask(p)&(s.h>0); d=np.clip(DT(m)/P/b,0,1); s.h=np.where(m,s.h+up*np.sqrt(d),s.h).astype(np.float32)
        if mat:
            if mat not in s.mats: s.mats.append(mat)
            s.m[m]=s.mats.index(mat)
    def pin(s,x,y,r=3,up=.6): s.cut(disc(x,y,r+.7),.7,.5); s.rise(disc(x,y,r),up+.7,.8); s.cut(disc(x,y,r*.4),.5,.4)
    def screw(s,x,y,r=4,a=.5):
        s.cut(disc(x,y,r+.8),.8,.5); s.rise(disc(x,y,r),1.4,1); c,n=np.cos(a),np.sin(a); w=r*.16; l=r*.8; s.cut(np.array([(x+c*l-n*w,y+n*l+c*w),(x-c*l-n*w,y-n*l+c*w),(x-c*l+n*w,y-n*l-c*w),(x+c*l+n*w,y+n*l-c*w)]),1.1,.3)
    def ribs(s,poly,xs,w,depth,slant=0):
        lo,hi=poly[:,1].min(),poly[:,1].max(); mm=s.mask(poly)
        for x in xs:
            q=s.mask(np.array([(x,lo),(x+w,lo),(x+w+slant,hi),(x+slant,hi)]))&mm&(s.h>0); d=np.clip(DT(q)/P/(w*.45),0,1); s.h=np.where(q,s.h-depth*d,s.h).astype(np.float32)
    def rail(s,x0,x1,y,mat,t=10.5,h=9):
        s.part(box(x0,x1,y,y+h*.55,.4),t,mat,1); x=x0+2
        while x<x1-5: s.part(rnd([(x,y+h*.4),(x+5.2,y+h*.4),(x+5.2,y+h),(x,y+h)],.6),t,mat,1.2); x+=10
        s.cut(box(x0,x1,y+h*.12,y+h*.42,.2),3,1.2)
def wood(name,scale,tint):
    im=cv2.imread(T+name+'.jpg')[...,::-1].astype(np.float32)/255; im=cv2.resize(im,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA); k=(W//im.shape[1]+1,H//im.shape[0]+1); im=np.tile(im,(k[1],k[0],1))[:H,:W]; g=im.mean(2,keepdims=True); return np.clip((im/im.mean((0,1))*.7+g/g.mean()*.3)*np.array(tint),0,1)
def finish(s,MAT,out):
    a=s.h>0; h=s.h; hh=np.where(a,h,0); sc=P
    k=G(hh,.7)*sc; gy,gx=np.gradient(k); g=1/np.sqrt(1+gx**2+gy**2); nx,ny,nz=-gx*g,gy*g,g            # ny up
    col=np.zeros((H,W,3),np.float32); spec=np.zeros((H,W),np.float32)
    big,mid,fine,scr=noise(40,seed=1),noise(6,seed=2),noise(.8,seed=3),noise(.7,14,seed=4); wearn=np.clip(noise(1.6,4,seed=5)*.6+noise(9,seed=6)*.5,0,2)
    af=G(a.astype(np.float32),2.2)+1e-3; av=G(hh,2.2)/af; av2=G(hh,7)/(G(a.astype(np.float32),7)+1e-3); convex=np.clip((h-av)*1.9-.05,0,1.1); cav=np.clip((av-h)*.7,0,1)+np.clip((av2-h)*.12,0,.6)
    # seams between the parts
    e=np.zeros_like(a); i=s.id; e[:,1:]|=i[:,1:]!=i[:,:-1]; e[1:]|=i[1:]!=i[:-1]; seam=G((e&a).astype(np.float32),.8)
    for n,name in enumerate(s.mats):
        if not n: continue
        c,rough,wear,edge=MAT[name]; m=s.m==n; base=c if isinstance(c,np.ndarray) and c.ndim==3 else np.array(c,np.float32)[None,None]
        v=1+.05*big+.05*mid+(.055 if rough>.6 else .035)*fine+.022*np.clip(scr,-2,2); q=base*v[...,None]; w=np.clip(convex*(.22+.8*wearn)*wear,0,1)[...,None]; q=q*(1-w)+np.array(edge)*w
        sx=np.clip(noise(.5,22,seed=9)-2.1,0,1)*wear*.5; q=q+sx[...,None]*np.array(edge)*.7; col=np.where(m[...,None],q,col); spec=np.where(m,1-rough,spec)
    up=ny; lit=.60+.50*np.clip(up*.85+nz*.5,-.55,1.25)-.10*nx; hz=np.array([0,.55,.83]); sp=np.clip(ny*hz[1]+nz*hz[2],0,1)**22*.35+np.clip(ny*.9+nz*.43,0,1)**10*.28
    o=col*(lit*(1-.62*np.clip(cav,0,1)))[...,None]*(1-.55*np.clip(seam*1.5,0,1))[...,None]+(spec*sp*(1-.7*np.clip(cav,0,1)))[...,None]*.55
    o=np.clip(o,0,1); L=o.mean(2); o=np.clip(o+(L-G(L,1.4))[...,None]*.9,0,1); al=G(a.astype(np.float32),.6); o=np.where(a[...,None],o,0); f=G(a.astype(np.float32),1.2)[...,None]; fill=np.stack([G(o[...,c],1.2) for c in range(3)],-1)/np.maximum(f,1e-3); o=np.where(a[...,None],o,fill)
    ys,xs=np.where(a); b=(max(0,xs.min()-6),max(0,ys.min()-6),xs.max()+7,ys.max()+7); im=Image.fromarray((np.dstack([o,np.clip(al*1.6-.3,0,1)])*255).astype(np.uint8),'RGBA'); im.crop(b).save(out+'.png'); np.save(out+'-h.npy',(h/1000)[b[1]:b[3],b[0]:b[2]]); print(out,im.crop(b).size)
