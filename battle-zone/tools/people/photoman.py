"""Turns a solid shape and three photographs (front, back, left side) into a person of the game.
   python photoman.py <name> [size of the picture]      -> $OUT/<name>.bin, .webp, _n.webp"""
import sys,os,json,struct,time,numpy as np,trimesh,cv2,xatlas,fast_simplification as fs
from scipy.spatial import cKDTree
from scipy import sparse
from scipy.sparse.linalg import splu
from trimesh.ray.ray_pyembree import RayMeshIntersector as Ray
T0=time.time(); log=lambda *a:print(*a,round(time.time()-T0,1),flush=True)
NAME=sys.argv[1]; TS=int(sys.argv[2]) if len(sys.argv)>2 else 2048; HERE=os.path.dirname(os.path.abspath(__file__)); GAME='/home/user/hm-trader-bot-/battle-zone/public/humans/'; OUT=HERE+'/men/'; os.makedirs(OUT,exist_ok=True)
MAN=dict(
 shuvro=dict(h=1.86,ply='shuvro2',tris=(30000,9500,3400),coat=1262,J=dict(neck=(578,330),head=(578,252),top=(578,32),clavR=(556,388),clavL=(600,388),shR=(385,440),shL=(778,440),elR=(315,690),elL=(850,690),wrR=(245,945),wrL=(920,945),knR=(240,1020),knL=(925,1020),hipR=(505,965),hipL=(655,965),kneeR=(425,1400),kneeL=(745,1400),anR=(382,1850),anL=(795,1850))),
 neel=dict(h=1.83,tris=(30000,9500,3400),coat=0,J=dict(neck=(576,335),head=(576,252),top=(576,32),clavR=(554,400),clavL=(598,400),shR=(372,425),shL=(785,425),elR=(300,700),elL=(865,700),wrR=(195,925),wrL=(970,925),knR=(165,1020),knL=(1000,1020),hipR=(490,980),hipL=(662,980),kneeR=(400,1430),kneeL=(752,1430),anR=(345,1850),anL=(805,1850))))[NAME]
MAN.update(dict(
 neel=dict(sum=1160,pit=612,sep=([600,700,750,830,930,1100],[392,385,380,340,300,290]),arm=[(590,350),(600,480),(598,560),(605,650),(607,720),(600,750),(588,820),(575,900),(565,920),(540,960),(508,1000),(500,1090),(510,1130),(560,1145),(600,1110),(612,1030),(612,970),(632,930),(640,880),(672,820),(700,752),(715,740),(730,730),(735,660),(745,520),(740,400),(715,350)]),
 shuvro=dict(sum=1165,pit=665,sep=([650,700,800,900,1000,1100],[391,385,365,335,318,312]),arm=[(600,430),(605,470),(608,600),(630,700),(620,800),(605,875),(588,960),(553,1080),(556,1110),(580,1140),(640,1135),(655,1060),(662,1000),(683,1003),(758,750),(758,600),(762,480),(750,420)]))[NAME])
# ------------------------------------------------ the shape, standing on the ground, facing +z
m=trimesh.load(HERE+f'/tsg/{MAN.get('ply',NAME)}.ply',process=False); m.invert() if m.volume<0 else None; v,f=np.asarray(m.vertices,float),np.asarray(m.faces)
b=v.min(0),v.max(0); k=MAN['h']/(b[1][1]-b[0][1]); v=(v-[(b[0][0]+b[1][0])/2,b[0][1],(b[0][2]+b[1][2])/2])*k
v2,f2=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=400000) if len(f)>450000 else (v,f); hi=trimesh.Trimesh(v2,f2,process=False); hi.vertices; V=np.asarray(hi.vertices,float); ray=Ray(hi); log('shape',len(f),'->',len(f2))
# ------------------------------------------------ photographs: where does a point of the body fall in the picture?
def cut(n): return cv2.imread(HERE+f'/concept/{NAME}-{n}-cut.png',cv2.IMREAD_UNCHANGED)
def lay(P,view): return np.stack([{'front':P[:,0],'back':-P[:,0],'side':-P[:,2],'side2':-P[:,2]}[view],P[:,1]],1) # photo of the left side: the face looks to the left
class Photo:
  def __init__(s,view):
    s.view=view; im=cut(view); s.im=im; a=(im[...,3]>127).astype(np.uint8); k_,lab,st,_=cv2.connectedComponentsWithStats(a); a=(lab==st[1:,4].argmax()+1).astype(np.uint8) if view!='side' else a; s.a=a; ys,xs=np.where(a); y0,y1=ys.min(),ys.max()+1
    # outline of the solid, drawn at the size of the photo
    q=lay(V,view); S=(y1-y0)/MAN['h']; s.S=S; cx=(xs.min()+xs.max()+1)/2; mx=(q[:,0].min()+q[:,0].max())/2; s.o=np.array([cx-mx*S,y1]); p=s.flat(V); mask=np.zeros(a.shape,np.uint8); tri=p[np.asarray(hi.faces)].round(2)
    cv2.fillPoly(mask,[],1)
    for t in np.array_split((tri*16).astype(np.int32),200):
      for u in t: cv2.fillConvexPoly(mask,u,1,shift=4)
    s.m=mask; inter=(mask&a).sum()/(mask|a).sum()
    def rim(x): c,_=cv2.findContours(x,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); c=[q[:,0] for q in c if len(q)>60]; pts=[];nr=[]; g=cv2.GaussianBlur(x.astype(np.float32),(0,0),4); gx,gy=cv2.Sobel(g,cv2.CV_32F,1,0),cv2.Sobel(g,cv2.CV_32F,0,1); q=np.concatenate(c)[::6]; n=np.stack([gx[q[:,1],q[:,0]],gy[q[:,1],q[:,0]]],1); return q.astype(float),n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
    A,nA=rim(mask); B,nB=rim(a); s.shift=lambda p:0*p; W=60.
    for it in range(12): # pull the outline of the solid softly onto the outline of the photo
      cur=A+s.shift(A); d,i=cKDTree(np.c_[B,nB*W]).query(np.c_[cur,nA*W]); ok=d<(110 if it<4 else 70); src,mv=A[ok],(B[i]+0.-A)[ok]; tr=cKDTree(src); sig=(70 if it<4 else 40 if it<8 else 24)
      s.shift=(lambda tr,mv,sig:lambda p:s.soft(tr,mv,sig,p))(tr,mv,sig)
    s.even(A,s.shift(A)); e=np.abs(A+s.shift(A)-B[cKDTree(B).query(A+s.shift(A))[1]]).max(1); print(view,'overlap %.3f'%inter,'edge error px median %.1f 90%% %.1f'%(np.median(e),np.quantile(e,.9)))
    # colours past the edge: carry the nearest inside colour outward
    ins=cv2.erode(a,np.ones((7,7),np.uint8)); lb_=cv2.cvtColor(im[...,:3],cv2.COLOR_BGR2LAB).astype(int); ch=np.hypot(lb_[...,1]-128,lb_[...,2]-128); Yg,Xg=np.mgrid[0:a.shape[0],0:a.shape[1]]; de=cv2.distanceTransform(a,cv2.DIST_L2,5)
    if view!='side': hb_=(Yg>930)&(Yg<1125)&((Xg<300)|(Xg>860)); bad=hb_&(((ch<13)&(lb_[...,0]>105)) if NAME=='neel' else (Yg>955)&(lb_[...,0]>110)); ins[cv2.dilate(bad.astype(np.uint8),np.ones((5,5)))>0]=0 # what shows between the fingers is not the hand
    if NAME=='neel': ins[(Yg<330)&(ch<14)&(lb_[...,0]>95)&(de<45)]=0 # nor is the wall between the hairs
    else: ins[(Yg<235)&(de<14)&(lb_[...,0]>95)&(ch<12)]=0
    s.arm=cv2.fillPoly(np.zeros_like(a),[np.array(MAN['arm'])],1) if view=='side' else None; _,lb=cv2.distanceTransformWithLabels(1-ins,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); yy,xx=np.where(ins>0); lut=np.zeros((lb.max()+1,3),np.uint8); lut[lb[yy,xx]]=im[yy,xx,:3]; s.rgb=np.where(ins[...,None]>0,im[...,:3],lut[lb]); s.dist=cv2.distanceTransform(a,cv2.DIST_L2,5)
    if view=='side': # what the arm hides, guessed from round about
      h_=cv2.resize(s.rgb,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA); mk=cv2.dilate(cv2.resize(s.arm,(h_.shape[1],h_.shape[0])),np.ones((9,9),np.uint8)); mk[:100]=0; s.bare=cv2.resize(cv2.inpaint(h_,mk,4,cv2.INPAINT_TELEA),(1152,2048),interpolation=cv2.INTER_CUBIC)
  def even(s,A,mv): # what the rim does, spread evenly over everything between (Laplace)
    q=4; h,w=s.a.shape[0]//q,s.a.shape[1]//q; ij=np.clip((A/q).astype(int),0,[w-1,h-1]); fx=np.zeros((h,w)); acc=np.zeros((h,w,2)); np.add.at(fx,(ij[:,1],ij[:,0]),1); np.add.at(acc,(ij[:,1],ij[:,0]),mv); fixed=fx>0; val=acc[fixed]/fx[fixed][:,None]
    N=h*w; id_=np.arange(N).reshape(h,w); rows=[];cols=[]
    for a_,b_ in ((id_[:,1:],id_[:,:-1]),(id_[1:],id_[:-1])): rows+=[a_.ravel(),b_.ravel()]; cols+=[b_.ravel(),a_.ravel()]
    r_,c_=np.concatenate(rows),np.concatenate(cols); Lp=sparse.csr_matrix((np.ones(len(r_)),(r_,c_)),(N,N)); Lp=sparse.diags(np.asarray(Lp.sum(1)).ravel())-Lp; fr=~fixed.ravel(); A_=Lp[fr][:,fr].tocsc(); Bm=Lp[fr][:,~fr]; lu=splu(A_); g_=np.zeros((N,2)); g_[~fr]=val
    for k in (0,1): g_[fr,k]=lu.solve(-(Bm@val[:,k]))
    s.g=cv2.GaussianBlur(g_.reshape(h,w,2),(0,0),2.5).astype(np.float32); s.shift=lambda p:cv2.remap(s.g,(np.asarray(p)[:,:1]/q-.5).astype(np.float32),(np.asarray(p)[:,1:]/q-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).reshape(-1,2).astype(float) if len(p)<32000 else np.concatenate([s.shift(z) for z in np.array_split(p,len(p)//30000+1)])
  def soft(s,tr,mv,sig,p):
    d,i=tr.query(p,k=24); w=np.exp(-(d/sig)**2/2+(d[:,:1]/sig)**2/2); return (mv[i]*w[...,None]).sum(1)/w.sum(1,keepdims=True)*np.exp(-np.maximum(d[:,:1]-60,0)/160)
  def flat(s,P): q=lay(P,s.view)*s.S; return np.stack([q[:,0],-q[:,1]],1)+s.o
  def at(s,P): p=s.flat(P); return p+s.shift(p)
  def back(s,px): # pixel -> flat place on the solid
    px=np.atleast_2d(np.asarray(px,float)); p=px.copy()
    for _ in range(20): p=px-s.shift(p)
    return np.stack([p[:,0]-s.o[0],-(p[:,1]-s.o[1])],1)/s.S
for turn in range(2): # the solid itself is drawn to the measure of the photographs
  P={n:Photo(n) for n in ('front','back','side')}; d=P['front'].shift(P['front'].flat(V))/P['front'].S; e=P['side'].shift(P['side'].flat(V))/P['side'].S; V=V+np.stack([d[:,0],-d[:,1]*.6-e[:,1]*.4,-e[:,0]*np.clip(1-np.maximum(np.abs(V[:,0])-.24,0)/.05,0,1)],1); hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); log('drawn',turn)
V[:,1]-=np.quantile(V[:,1],.0005); hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); ray=Ray(hi); P={n:Photo(n) for n in ('front','back','side')}; log('photos')
if os.environ.get('LOOK'):
  o=[]
  for n,q in P.items(): im=q.im[...,:3].copy(); im[q.a==0]=128; c,_=cv2.findContours(q.m,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); [cv2.polylines(im,[x],True,(0,0,255),2) for x in c]; [cv2.polylines(im,[(x[:,0]+q.shift(x[:,0].astype(float))).round().astype(np.int32)],True,(0,255,0),2) for x in c if len(x)>60]; o.append(im)
  cv2.imwrite(OUT+NAME+'-look.jpg',cv2.resize(np.hstack(o),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)); sys.exit()
if os.environ.get('SAVE'): hi.export(OUT+NAME+'-hi.ply')
exec(open(HERE+'/photoman2.py').read())
