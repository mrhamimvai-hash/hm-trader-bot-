"""Turns a solid shape and three photographs (front, back, left side) into a person of the game.
   python person.py <name> <size of the picture> <folder of shapes and cut-outs> <out folder>"""
import sys,os,json,struct,time,numpy as np,trimesh,cv2,xatlas,fast_simplification as fs
from scipy.spatial import cKDTree
from scipy import sparse
from scipy.sparse.linalg import splu
from trimesh.ray.ray_pyembree import RayMeshIntersector as Ray
T0=time.time(); log=lambda *a:print(*a,round(time.time()-T0,1),flush=True)
NAME=sys.argv[1]; TS=int(sys.argv[2]) if len(sys.argv)>2 else 2048; HERE=os.path.dirname(os.path.abspath(__file__)); PIC,OUT=sys.argv[3].rstrip('/')+'/',sys.argv[4].rstrip('/')+'/'
MAN=dict(
 rahim=dict(cuff=670,nose=(572,226),smooth=132,weave=[(0,1075,(900,1035,450,560),14),(1075,2048,(1300,1500,545,700),90)],h=1.64,coat=1545,skin=('head','arms','legs'),J=dict(neck=(578,372),head=(576,282),top=(576,50),clavR=(554,405),clavL=(600,405),shR=(388,440),shL=(772,440),elR=(345,745),elL=(812,745),wrR=(240,1000),wrL=(908,1000),knR=(222,1078),knL=(932,1078),hipR=(500,985),hipL=(658,985),kneeR=(432,1440),kneeL=(724,1440),anR=(425,1840),anL=(738,1840)),
  sum=1160,pit=640,sep=([620,700,800,900,1000,1180],[396,386,376,356,335,325]),arm=[(640,420),(610,500),(598,600),(590,672),(612,700),(600,800),(594,880),(562,1040),(510,1150),(530,1250),(588,1260),(614,1130),(640,1030),(680,880),(704,780),(700,700),(722,520),(700,440)]),
 tanvir=dict(cuff=770,nose=(572,211),smooth=0,weave=[(0,1050,(600,940,470,560),90),(1050,2048,(1240,1420,560,690),20)],h=1.72,coat=0,skin=('head','arms'),J=dict(neck=(576,368),head=(574,276),top=(572,45),clavR=(554,405),clavL=(598,405),shR=(378,440),shL=(774,440),elR=(328,725),elL=(832,725),wrR=(222,985),wrL=(940,985),knR=(206,1070),knL=(948,1070),hipR=(480,1010),hipL=(672,1010),kneeR=(440,1450),kneeL=(712,1450),anR=(420,1850),anL=(742,1850)),
  sum=1152,pit=640,sep=([600,700,800,900,1000,1180],[398,392,376,342,304,300]),arm=[(620,380),(580,480),(572,620),(566,780),(580,800),(540,990),(494,1090),(510,1200),(584,1200),(592,1030),(650,830),(692,780),(712,600),(712,470),(680,390)]),
 salma=dict(cuff=880,nose=(574,227),smooth=0,weave=[(0,2048,(1160,1360,400,540),60)],h=1.57,coat=1440,skin=('head','hands'),J=dict(neck=(576,380),head=(576,290),top=(578,60),clavR=(556,410),clavL=(598,410),shR=(398,445),shL=(762,445),elR=(318,740),elL=(838,740),wrR=(226,980),wrL=(920,980),knR=(204,1070),knL=(940,1070),hipR=(485,1010),hipL=(670,1010),kneeR=(455,1440),kneeL=(705,1440),anR=(450,1860),anL=(702,1860)),
  sum=1152,pit=680,sep=([600,700,800,900,1000,1180],[400,394,371,342,300,286]),arm=[(636,410),(580,520),(556,620),(552,800),(558,930),(570,945),(540,1040),(512,1150),(540,1244),(594,1236),(606,1080),(640,945),(656,930),(700,760),(702,500),(676,416)]),
 hashem=dict(crown=155,cuff=1020,nose=(577,247),smooth=0,weave=[(0,2048,(820,1000,410,520),40)],h=1.68,coat=1455,skin=('head','hands'),J=dict(neck=(578,382),head=(576,292),top=(576,75),clavR=(556,415),clavL=(598,415),shR=(392,450),shL=(768,450),elR=(292,740),elL=(862,740),wrR=(212,990),wrL=(948,990),knR=(180,1070),knL=(976,1070),hipR=(480,1010),hipL=(672,1010),kneeR=(450,1440),kneeL=(702,1440),anR=(425,1850),anL=(718,1850)),
  sum=1152,pit=650,sep=([600,700,750,800,900,1000,1180],[386,380,376,368,345,318,285]),arm=[(610,425),(588,560),(578,760),(545,930),(535,1030),(498,1110),(502,1210),(590,1214),(606,1060),(640,1000),(690,760),(708,560),(700,460),(670,420)]))[NAME]; MAN['tris']=(24000,8000,2600)
# ------------------------------------------------ the shape, standing on the ground, facing +z
m=trimesh.load(PIC+f'{NAME}-front.ply',process=False); m.invert() if m.volume<0 else None; v,f=np.asarray(m.vertices,float),np.asarray(m.faces)
b=v.min(0),v.max(0); k=MAN['h']/(b[1][1]-b[0][1]); v=(v-[(b[0][0]+b[1][0])/2,b[0][1],(b[0][2]+b[1][2])/2])*k
v2,f2=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=400000) if len(f)>450000 else (v,f); hi=trimesh.Trimesh(v2,f2,process=False); hi.vertices; V=np.asarray(hi.vertices,float); ray=Ray(hi); log('shape',len(f),'->',len(f2))
# ------------------------------------------------ photographs: where does a point of the body fall in the picture?
def cut(n): return cv2.imread(PIC+f'{NAME}-{n}-cut.png',cv2.IMREAD_UNCHANGED)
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
    bg=np.median(lb_[cv2.dilate(a,np.ones((61,61),np.uint8))>cv2.dilate(a,np.ones((25,25),np.uint8))],0); off=np.linalg.norm((lb_-bg)*[.6,1,1],axis=2); edge=(Yg<330)&(de<16)|(Yg>930)&(Yg<1180)&(np.abs(Xg-576)>215)&(view!='side'); bad=edge&(off<13); ins[cv2.dilate(bad.astype(np.uint8),np.ones((5,5)))>0]=0 # the wall between fingers and hairs is not the person
    s.arm=cv2.fillPoly(np.zeros_like(a),[np.array(MAN['arm'])],1) if view=='side' else None; _,lb=cv2.distanceTransformWithLabels(1-ins,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); yy,xx=np.where(ins>0); lut=np.zeros((lb.max()+1,3),np.uint8); lut[lb[yy,xx]]=im[yy,xx,:3]; s.rgb=np.where(ins[...,None]>0,im[...,:3],lut[lb]); s.dist=cv2.distanceTransform(a,cv2.DIST_L2,5)
    if view=='side': # what the arm hides, guessed from round about
      c_=s.rgb.astype(int); sk=((c_[...,2]>c_[...,1]*1.12)&(c_[...,1]>c_[...,0]*1.02)&(c_[...,2]>c_[...,0]*1.33)).astype(np.uint8); sk[:930]=0; sk[1330:]=0; sk&=cv2.dilate(s.arm,np.ones((121,121),np.uint8)); s.hide=np.maximum(s.arm,cv2.dilate(sk,np.ones((15,15),np.uint8)))
      h_=cv2.resize(s.rgb,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA); mk=cv2.dilate(cv2.resize(s.hide,(h_.shape[1],h_.shape[0])),np.ones((9,9),np.uint8)); mk[:100]=0; s.bare=cv2.resize(cv2.GaussianBlur(cv2.inpaint(h_,mk,4,cv2.INPAINT_TELEA),(0,0),4),(1152,2048),interpolation=cv2.INTER_CUBIC).astype(np.float32)
      for y0_,y1_,(ya,yb,xa,xb),sg in MAN['weave']: # the weave of the cloth beside it, laid over what was guessed
        c=im[ya:yb,xa:xb,:3].astype(np.float32); c=c-cv2.GaussianBlur(c,(0,0),sg)*(1 if sg<80 else 0)-(c.mean((0,1)) if sg>=80 else 0); t_=np.concatenate([np.concatenate([c,c[:,::-1]],1),np.concatenate([c,c[:,::-1]],1)[::-1]],0); Y_,X_=np.mgrid[y0_:y1_,0:1152]; base=s.bare[y0_:y1_] if sg<80 else np.broadcast_to(im[ya:yb,xa:xb,:3].mean((0,1)),(y1_-y0_,1152,3)); s.bare[y0_:y1_]=base+t_[(Y_-ya)%t_.shape[0],(X_-xa)%t_.shape[1]]
      s.bare=np.clip(s.bare,0,255).astype(np.uint8); s.soft_=cv2.GaussianBlur(cv2.dilate(s.hide,np.ones((25,25),np.uint8)).astype(np.float32),(0,0),9); s.rim=np.clip(cv2.distanceTransform(s.arm,cv2.DIST_L2,5)/14,0,1)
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
q_=P['front'].at(V); f_=(V[:,2]>np.median(V[:,2]))&(np.abs(q_[:,0]-MAN['nose'][0])<22)&(np.abs(q_[:,1]-MAN['nose'][1])<34); tip=np.where(f_)[0]; tip=tip[V[tip,2].argmax()]; mv_=(np.array(MAN['nose'])-q_[tip])/P['front'].S; print('nose off by',(np.array(MAN['nose'])-q_[tip]).round(1)); w_=np.exp(-(((V[:,:2]-V[tip,:2])/[.022,.026])**2).sum(1)/2)*np.exp(-((V[:,2]-V[tip,2])/.05)**2/2); V=V+np.stack([w_*mv_[0],-w_*mv_[1]*.7,0*w_],1) # the tip of the nose where the photograph has it
if MAN['smooth']: # lumps of hair over the forehead
  e_=hi.edges_unique; A_=sparse.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(len(V),)*2); A_=sparse.diags(1/np.maximum(np.asarray(A_.sum(1)).ravel(),1))@A_; w_=np.clip((MAN['smooth']-q_[:,1])/14,0,1)[:,None]
  for _ in range(140): V=V+(A_@V-V)*w_*.63; V=V-(A_@V-V)*w_*.60*(_>40)
V[:,1]-=np.quantile(V[:,1],.0005); hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); ray=Ray(hi); P={n:Photo(n) for n in ('front','back','side')}; log('photos')
if os.environ.get('LOOK'):
  o=[]
  for n,q in P.items(): im=q.im[...,:3].copy(); im[q.a==0]=128; c,_=cv2.findContours(q.m,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); [cv2.polylines(im,[x],True,(0,0,255),2) for x in c]; [cv2.polylines(im,[(x[:,0]+q.shift(x[:,0].astype(float))).round().astype(np.int32)],True,(0,255,0),2) for x in c if len(x)>60]; o.append(im)
  cv2.imwrite(OUT+NAME+'-look.jpg',cv2.resize(np.hstack(o),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)); sys.exit()
if os.environ.get('SAVE'): hi.export(OUT+NAME+'-hi.ply')
exec(open(HERE+'/person2.py').read())
