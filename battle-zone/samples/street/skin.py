"""Gives a vehicle its colours: every spot of its sheet looks itself up in photographs.  python skin.py <kind> <near.npz> <far.npz> <pictures> <out folder> [size]"""
import sys,json,struct,time,numpy as np,cv2,xatlas,trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector as Ray
T0=time.time(); log=lambda *a:print(*a,round(time.time()-T0,1),flush=True)
KIND,NEAR,FAR,PIC,OUT=sys.argv[1:6]; TS=int(sys.argv[6]) if len(sys.argv)>6 else 2048
unit=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9); D=[dict(np.load(f,allow_pickle=False)) for f in (NEAR,FAR)]
# ---------------------------------------------- pictures, each with smaller copies of itself
class Pic:
    def __init__(s,im): s.L=[im.astype(np.float32)]; 
    def lev(s,k):
        while len(s.L)<=k: s.L.append(cv2.resize(s.L[-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
        return s.L[k]
    def at(s,x,y,k=0,wrap=cv2.BORDER_REPLICATE):
        """x, y in pixels of the full picture; k: how many of them fall on one spot of the sheet"""
        k=int(np.clip(round(np.log2(max(1,k))),0,5)); im=s.lev(k); x,y=np.asarray(x,np.float32)/2**k-.5,np.asarray(y,np.float32)/2**k-.5; o=[]
        for a,b in zip(np.array_split(x,len(x)//30000+1),np.array_split(y,len(x)//30000+1)): o.append(cv2.remap(im,a.reshape(-1,1),b.reshape(-1,1),cv2.INTER_CUBIC if k==0 else cv2.INTER_LINEAR,borderMode=wrap).reshape(-1,3))
        return np.clip(np.concatenate(o),0,255)
load=lambda n:cv2.imread(f'{PIC}/{n}.jpg'); calm=lambda im,k:(lambda f:np.clip(f*np.minimum(1,(k*np.median(f.max(2))/np.maximum(f.max(2),1))**.7)[...,None],0,255))(im.astype(np.float32))
def swatch(im,i): h,w=im.shape[0]//2,im.shape[1]//4; return im[(i//4)*h+8:(i//4+1)*h-8,(i%4)*w+8:(i%4+1)*w-8]
def even(im,s=90): # takes the broad light and shade out of a swatch, so that it can be repeated
    f=im.astype(np.float32); b=cv2.GaussianBlur(f,(0,0),s); return np.clip(f*(b.mean((0,1))/np.maximum(b,1))**.8,0,255)
# ---------------------------------------------- one sheet for the near and the far copy
ATL=xatlas.Atlas()
for d,sc in zip(D,(1.,.45)):
    glass=np.isin(d['M'],[i for i,m in enumerate(d['mats']) if m=='glass']); d['go']=np.where(~glass)[0]; d['gl']=np.where(glass)[0]
    k=np.ones(len(d['mats'])); 
    for i,m in enumerate(d['mats']): k[i]=dict(back=1.9,birds=1.5,hood=1.3,front=1.8,bump=1.5,bodyside=1.3,tail=1.5,rearp=1.5,lining=.45,under=.4,disc=1.2,roof=.8,wood=.7,iron=.7,spoke=.5,black=.9).get(str(m),1.)
    vm=np.zeros(len(d['P'])); vm[d['F'].ravel()]=np.repeat(k[d['M']],3); ATL.add_mesh((d['P']*sc*vm[:,None]).astype(np.float32),d['F'][d['go']].astype(np.uint32),d['N'].astype(np.float32))
co=xatlas.ChartOptions(); co.max_cost=5; co.max_iterations=1; po=xatlas.PackOptions(); po.resolution=TS; po.padding=3; po.bilinear=True; po.create_image=False; po.bruteForce=False; ATL.generate(co,po); AT=max(ATL.width,ATL.height); log('sheet',ATL.width,ATL.height,ATL.chart_count)
Pv,Nv,Uv,Q,MF,IX,GR=[],[],[],[],[],[],[]; g=0
for i,d in enumerate(D):
    vm,ix,uv=ATL[i]; Pv.append(d['P'][vm]); Nv.append(d['N'][vm]); Q.append(d['U'][vm]); Uv.append(uv*[ATL.width/AT,ATL.height/AT]); IX.append(ix.astype(int)+g); MF.append(d['M'][d['go']]); GR.append(d['G'][d['go']]); g+=len(vm)
allP,allN,allQ,allU=map(np.concatenate,(Pv,Nv,Q,Uv)); allF=np.concatenate(IX); names=[str(m) for m in D[0]['mats']]; allM=np.concatenate([MF[0],[names.index(str(D[1]['mats'][m])) for m in MF[1]]]).astype(int); allG=np.concatenate([GR[0],[list(D[0]['grps']).index(D[1]['grps'][q]) for q in GR[1]]]).astype(int)
idm=np.zeros((TS,TS),np.int32); uvp=allU*TS
for t,q in enumerate((uvp[allF]*16-8).round().astype(np.int32)): cv2.fillConvexPoly(idm,q,t+1,shift=4)
yy,xx=np.where(idm>0); t=idm[yy,xx]-1; a,b,c=(uvp[allF[t,i]] for i in range(3)); p=np.stack([xx+.5,yy+.5],1); v0,v1,v2=b-a,c-a,p-a; den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1]; den=np.where(np.abs(den)<1e-9,1e-9,den); w1=(v2[:,0]*v1[:,1]-v1[:,0]*v2[:,1])/den; w2=(v0[:,0]*v2[:,1]-v2[:,0]*v0[:,1])/den; bc=np.clip(np.stack([1-w1-w2,w1,w2],1),0,1); bc/=bc.sum(1,keepdims=True)
P,N,U=((A[allF[t]]*bc[...,None]).sum(1) for A in (allP,allN,allQ)); N=unit(N); M=allM[t]; G=allG[t]
e=np.linalg.norm(allP[allF[:,1]]-allP[allF[:,0]],axis=1).sum()/max(1e-6,np.linalg.norm(uvp[allF[:,1]]-uvp[allF[:,0]],axis=1).sum()); DENS=1/e; log('spots',len(P),'spots per metre %.0f'%DENS)
rng=np.random.default_rng(5); lat=[rng.random((64,64,64)).astype(np.float32) for _ in range(3)]
def noise(P,f,i=0): # smooth noise 0..1
    q=P*f; j=np.floor(q).astype(int); w=q-j; w=w*w*(3-2*w); L=lat[i]; o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): o=o+L[(j[:,0]+a)&63,(j[:,1]+b)&63,(j[:,2]+c)&63]*(w[:,0] if a else 1-w[:,0])*(w[:,1] if b else 1-w[:,1])*(w[:,2] if c else 1-w[:,2])
    return o
def boxed(pic,P,N,size,turn=0):
    """a swatch laid on from the side a spot faces; size: metres of its height"""
    h,w=pic.lev(0).shape[:2]; k=np.abs(N).argmax(1); u=np.where(k==0,P[:,2],P[:,0]); v=np.where(k==1,P[:,2],-P[:,1]); u,v=(v,u) if turn else (u,v); tri=lambda x,n:n*(1-np.abs((x/ (2*n))%1*2-1)); s=h/size; return pic.at(tri(u*s+7919,w),tri(v*s+4231,h),s/DENS)
def grey(c,to): g=c.mean(1,keepdims=True); return np.clip(g/np.median(g)*np.array(to[::-1],float),0,255)
smooth=lambda a,x,y:(lambda t:t*t*(3-2*t))(np.clip((a-x)/(y-x),0,1))
col=np.full((len(P),3),128.); sel=lambda *n:np.isin(M,[names.index(x) for x in n if x in names])
exec(open(__file__.replace('skin.py',f'skin_{KIND}.py')).read())
# ---------------------------------------------- daylight that gets to each corner, dust and dirt
near=trimesh.Trimesh(D[0]['P'],D[0]['F'][D[0]['go']],process=False); BIG=PLACE(D[0]); ray=Ray(BIG)
rs=np.random.default_rng(3); dirs=unit(rs.normal(size=(40,3))+[0,.45,0]); ao=np.zeros(len(allP)); wa=np.zeros(len(allP)); Pa=PUT(allP,allF,allG); vg=np.zeros(len(allP),int); vg[allF.ravel()]=np.repeat(allG,3)
for d_ in dirs:
    c=allN@d_; j=np.where(c>.05)[0]; o=Pa[j]+allN[j]*.006; h,i_,_=ray.intersects_location(o,np.tile(d_,(len(j),1)),multiple_hits=False); far=np.full(len(j),9.); far[i_]=np.linalg.norm(h-o[i_],axis=1); ao[j]+=c[j]*np.clip(far/.8,0,1); wa[j]+=c[j]
ao=ao/np.maximum(wa,1e-6); fT=Pa[allF]; fC=fT.mean(1); fA=np.linalg.norm(np.cross(fT[:,1]-fT[:,0],fT[:,2]-fT[:,0]),axis=1); fN=unit(allN[allF].mean(1)); fa=np.zeros(len(fC)); fw=np.zeros(len(fC)) # a corner may stick in its neighbour: then the middle of the face knows better
for d_ in dirs:
    c=fN@d_; j=np.where(c>.05)[0]; o=fC[j]+fN[j]*.006; h,i_,_=ray.intersects_location(o,np.tile(d_,(len(j),1)),multiple_hits=False); far=np.full(len(j),9.); far[i_]=np.linalg.norm(h-o[i_],axis=1); fa[j]+=c[j]*np.clip(far/.8,0,1); fw[j]+=c[j]
fa/=np.maximum(fw,1e-6); s1=np.zeros(len(allP)); s2=np.zeros(len(allP))
for k_ in range(3): np.add.at(s1,allF[:,k_],fa*fA); np.add.at(s2,allF[:,k_],fA)
ao=np.maximum(ao,s1/np.maximum(s2,1e-12)*.85); ao=np.clip(ao,0,1)**.75*.92+.08; log('daylight')
A=(ao[allF[t]]*bc).sum(1); n1=noise(P,5)*.5+noise(P,17,1)*.3+noise(P,60,2)*.2; low=smooth(.75-P[:,1]+(n1-.5)*.5,.05,.75) if len(P) else 0
wh=np.isin(G,WHEELS); dust=np.clip(low*smooth(n1,.3,.75)*.55*(~wh)+np.maximum(N[:,1],0)*(.25+.75*n1)*.20+(1-smooth(A,.1,.6))*.28*n1+wh*smooth(n1,.35,.8)*.35,0,.8)*DUSTY(M)
col=col*(.92+.16*noise(P,2.3,1))[:,None]; col=col*(1-dust[:,None])+np.array([96,124,148.])*(.75+.5*noise(P,33))[:,None]*dust[:,None]; col=np.clip(col*(.62+.38*A)[:,None],0,255)
im=np.zeros((TS,TS,3),np.float32); im[yy,xx]=col; _,lb=cv2.distanceTransformWithLabels((idm==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros((lb.max()+1,3),np.float32); lut[lb[yy,xx]]=im[yy,xx]; im=lut[lb]; cv2.imwrite(f'{OUT}/{KIND}.webp',im.round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,86])
# ---------------------------------------------- shape file: near and far, part by part, glass apart
rm=np.array([FINISH.get(n,(.7,0.)) for n in names]); vm=np.zeros(len(allP),int); vm[allF.ravel()]=np.repeat(allM,3); GP=[]; raw=b''; heads=dict(parts=[],**INFO); lo,hi=allP.min(0)-.001,allP.max(0)+.001
gp=[(d['P'][np.unique(d['F'][d['gl']])],d['N'][np.unique(d['F'][d['gl']])]) for d in D]; b0=len(allP); lo=np.minimum(lo,min([x[0].min(0) for x in gp if len(x[0])],key=lambda q:q.sum(),default=lo)); hi=np.maximum(hi,max([x[0].max(0) for x in gp if len(x[0])],key=lambda q:q.sum(),default=hi))
VP=np.concatenate([allP]+[x[0] for x in gp]); VN=np.concatenate([allN]+[x[1] for x in gp]); VU=np.concatenate([allU]+[x[0][:,:2]*0 for x in gp]); R=np.concatenate([rm[vm]]+[np.tile([.05,0.],(len(x[0]),1)) for x in gp]); AO=np.concatenate([ao,np.ones(len(VP)-len(allP))]); y0_,k_=globals().get('TALL',(9,1)); bd=np.zeros(len(VP),bool); bd[allF[allG==[str(x) for x in D[0]['grps']].index('body')].ravel()]=True; bd[len(allP):]=True; VP[bd,1]=np.where(VP[bd,1]>y0_,y0_+(VP[bd,1]-y0_)*k_,VP[bd,1]); lo,hi=np.minimum(lo,VP.min(0)),np.maximum(hi,VP.max(0)); idx=[]; at=0; grps=[str(x) for x in D[0]['grps']]; n0=len(IX[0])
for l in (0,1):
    F_,G_=(allF[:n0],allG[:n0]) if l==0 else (allF[n0:],allG[n0:])
    for i,gn in enumerate(grps): f=F_[G_==i]; heads['parts'].append([gn,l,'solid',at,f.size]); idx.append(f.ravel()); at+=f.size
    d=D[l]; u=np.unique(d['F'][d['gl']]); f=np.searchsorted(u,d['F'][d['gl']])+b0; b0+=len(u); heads['parts'].append(['body',l,'glass',at,f.size]); idx.append(f.ravel()); at+=f.size
assert len(VP)<65536; arr=[('position',np.round((VP-lo)/(hi-lo)*65535).astype('<u2')),('uv',np.round(np.clip(VU,0,1)*65535).astype('<u2')),('normal',np.round(unit(VN)*127).astype('i1')),('light',np.round(np.c_[R,AO]*255).astype('u1')),('index',np.concatenate(idx).astype('<u2'))]; heads.update(count=len(VP),lo=lo.tolist(),hi=hi.tolist(),arrays=[])
for n,x in arr: raw+=b'\0'*(-len(raw)%4); heads['arrays'].append([n,x.dtype.str[1:],len(raw),x.size]); raw+=x.tobytes()
j=json.dumps(heads,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(f'{OUT}/{KIND}.bin','wb').write(struct.pack('<4sI',b'DWS1',len(j))+j+raw); log('written',len(raw)//1024,'KB, corners',len(VP))
