from scipy.optimize import minimize
from scipy.spatial.transform import Rotation as Ro
unit=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
# ------------------------------------------------ bones: borrowed from a person of the game, moved to this body
b0=open(PIC+'rudra.bin','rb').read(); n0=struct.unpack_from('<I',b0,4)[0]; M0=json.loads(b0[8:8+n0]); A0={a[0]:np.frombuffer(b0,dict(u2='<u2',i1='i1',u1='u1')[a[1]],a[3],8+n0+a[2]) for a in M0['arrays']}
BN=[x[0] for x in M0['bones']]; PAR={x[0]:x[1] for x in M0['bones']}; H0={x[0]:np.array(x[2]) for x in M0['bones']}; E0={x[0]:np.array(x[3]) for x in M0['bones']}; lo0,hi0=map(np.array,(M0['lo'],M0['hi'])); V0=lo0+A0['position'].reshape(-1,3)/65535*(hi0-lo0); F0=A0['index0'].reshape(-1,3).astype(int); W0=np.zeros((len(V0),len(BN))); np.put_along_axis(W0,A0['skinIndex'].reshape(-1,4).astype(int),A0['skinWeight'].reshape(-1,4)/255.,1)
def deep(xy,part='all'): # the middle of the body behind a point of the picture
  o=np.array([[xy[0],xy[1],3.]]); loc,_,_=ray.intersects_location(o,[[0,0,-1.]],multiple_hits=True); z=np.sort(loc[:,2]) if len(loc) else np.array([0.]); return (z[0]+z[-1])/2
J={k:P['front'].back(p)[0] for k,p in MAN['J'].items()}; J={k:np.array([*p,deep(p)]) for k,p in J.items()}
S3=[]; H,E={},{}
hipm=(J['hipL']+J['hipR'])/2; h0=(H0['UpperLegL']+H0['UpperLegR'])/2; n0_=H0['Neck']; ky=(J['neck'][1]-hipm[1])/(n0_[1]-h0[1])
zc=lambda y:deep((0.,y)); cx=(hipm[0]+J['neck'][0])/2
def spine(p): y=hipm[1]+(p[1]-h0[1])*ky; t=np.clip((y-hipm[1])/(J['neck'][1]-hipm[1]),0,1); zz=(1-t)*zz0+t*zz1; return np.array([cx,y,zz+(p[2]-(h0[2]*(1-t)+n0_[2]*t))*ky])
zz0=(J['hipL'][2]+J['hipR'][2])/2; zz1=J['neck'][2]-.015
for n in ('Body','Hips','Abdomen','Torso','Chest'): H[n],E[n]=spine(H0[n]),spine(E0[n])
E['Chest']=H['Neck']=np.array([cx,J['neck'][1],zz1]); E['Neck']=H['Head']=np.array([J['head'][0],J['head'][1],zz1+.012]); E['Head']=np.array([J['top'][0],J['top'][1],zz1+.004])
def frame(d,s): y=unit(d); z=unit(np.cross(s,y)); return np.stack([np.cross(y,z),y,z],1)
X={} # bone -> (rotation*scale, moved from, moved to)
for s in 'LR':
  sg=1 if s=='L' else -1; H['Shoulder'+s]=np.array([*J['clav'+s][:2],zz1+.055]); E['Shoulder'+s]=H['UpperArm'+s]=J['sh'+s]; E['UpperArm'+s]=H['LowerArm'+s]=J['el'+s]; E['LowerArm'+s]=H['Wrist'+s]=J['wr'+s]
  H['UpperLeg'+s]=np.array([*J['hip'+s][:2],zz0]); E['UpperLeg'+s]=H['LowerLeg'+s]=J['knee'+s]+[0,0,.012]; E['LowerLeg'+s]=H['Foot'+s]=J['an'+s]-[0,0,.012]
  # foot: turned the way the shoe points
  an=H['Foot'+s]; q=V[(V[:,1]<an[1]*.55)&(np.sign(V[:,0]-cx)==sg)]; c=q[:,[0,2]].mean(0); w_,u_=np.linalg.eigh(np.cov((q[:,[0,2]]-c).T)); d=u_[:,1]*np.sign(u_[1,1]); L=np.ptp((q[:,[0,2]]-c)@d); q0=V0[(V0[:,1]<.05)&(np.sign(V0[:,0])==sg)]; c0=q0[:,[0,2]].mean(0); w_,u0=np.linalg.eigh(np.cov((q0[:,[0,2]]-c0).T)); d0=u0[:,1]*np.sign(u0[1,1]); L0=np.ptp((q0[:,[0,2]]-c0)@d0)
  a=np.arctan2(d[0],d[1])-np.arctan2(d0[0],d0[1]); R=Ro.from_euler('y',a).as_matrix()*(L/L0); ft=lambda p:np.array([c[0],0,c[1]])+R@(p-[c0[0],0,c0[1]]); H['Foot'+s]=np.array([*an[:2],ft(H0['Foot'+s])[2]]); E['LowerLeg'+s]=H['Foot'+s]; E['Foot'+s]=ft(E0['Foot'+s]); H['PT'+s],E['PT'+s]=ft(H0['PT'+s]),ft(E0['PT'+s])
  for n in ('Foot'+s,'PT'+s): X[n]=(R,np.array([c0[0],0,c0[1]]),np.array([c[0],0,c[1]]))
  # hand: turn, size and closing of the fingers are looked for until the two hands cover each other
  hb=[n for n in BN if n.endswith(s) and n.startswith(('Wrist','Index','Middle','Ring','Pinky','Thumb'))]; hi_=[BN.index(n) for n in hb]; pick=np.where(W0[:,hi_].sum(1)>.6)[0]; pick=pick[::max(1,len(pick)//700)]; wr=J['wr'+s]; ax=unit(J['kn'+s]-wr); T_=V[((V-wr)@ax>.0)&(np.linalg.norm(V-wr,axis=1)<.26)&((V[:,0]-cx)*sg>abs(wr[0]-cx)-.13)]; lab=T_; lk=lambda p:p
  if len(T_)>4000: T_=T_[::len(T_)//4000]
  tr=cKDTree(T_); across=unit(H0['Index2'+s]-H0['Pinky2'+s]); B0=frame(H0['Middle2'+s]-H0['Wrist'+s],across); B1=frame(ax,np.array([sg*-.25,0,1.])-ax*(ax@np.array([sg*-.25,0,1.]))); base=B1@B0.T; wp=W0[np.ix_(pick,hi_)]; wp=wp/wp.sum(1,keepdims=True)
  def pose(x):
    R=Ro.from_rotvec(x[:3]).as_matrix()@base*x[3]; t=wr+x[4:7]; G={'Wrist'+s:(R,t-R@H0['Wrist'+s])}; bend=across # closing turns round the line across the hand
    for n in hb[1:]:
      Rp,tp=G[PAR[n]]; k=int(n[-2]); a=x[8] if n.startswith('Thumb') else 0 if k==1 else x[7]*(.6 if k==2 else 1); ax_=bend if not n.startswith('Thumb') else unit(np.cross(bend,E0[n]-H0[n])); r=Ro.from_rotvec(ax_*a).as_matrix(); G[n]=(Rp@r,Rp@(H0[n]-r@H0[n])+tp)
    return G
  def cost(x):
    G=pose(x); Q=sum(wp[:,[i]]*(V0[pick]@G[n][0].T+G[n][1]) for i,n in enumerate(hb)); a=tr.query(Q)[0]; b=cKDTree(Q).query(T_[::4])[0]; return np.minimum(a,.04).mean()+np.minimum(b,.04).mean()+.004*np.abs(x[[7,8]]).sum()+.002*np.linalg.norm(x[:3])+.02*np.linalg.norm(x[4:7])
  best=min((minimize(cost,np.r_[0,r,0,1.,0,0,0,c1,0],method='Powell',options=dict(maxiter=6,maxfev=1400)) for r in (0,) for c1 in (.3,-.3)),key=lambda r:r.fun); G=pose(best.x); print('hand',s,'fit %.4f'%best.fun,'size %.2f'%best.x[3],'closed %.2f'%best.x[7],'turned',best.x[:3].round(2))
  for n in hb: R,t=G[n]; H[n]=R@H0[n]+t; E[n]=R@E0[n]+t; X[n]=(R,np.zeros(3),t)
  E['LowerArm'+s]=H['Wrist'+s]
for n in BN:
  if n in X: continue
  d0,d1=E0[n]-H0[n],E[n]-H[n]; k=np.linalg.norm(d1)/np.linalg.norm(d0)
  if n in ('Body','Hips','Abdomen','Torso','Chest','Neck','Head'): R=np.diag([1.12*ky]*3) if n not in('Neck','Head') else np.diag([k]*3)
  else: c=np.cross(unit(d0),unit(d1)); an_=np.arctan2(np.linalg.norm(c),unit(d0)@unit(d1)); r=Ro.from_rotvec(unit(c)*an_).as_matrix(); u=unit(d0); R=r@(1.12*np.eye(3)+(k-1.12)*np.outer(u,u))
  X[n]=(R,H0[n],H[n])
V1=sum(W0[:,[i]]*((V0-X[n][1])@X[n][0].T+X[n][2]) for i,n in enumerate(BN)); log('bones')
def sep0(P_): # the gap between sleeve and body, as the front photograph shows it: how far a point lies outside it, in photo pixels
  q=P['front'].at(P_); x=np.minimum(q[:,0],MAN['sum']-q[:,0]); return np.interp(q[:,1],*MAN['sep'])-x,q[:,1]
def o_out(o,m_): return o[np.where(m_)[1]].mean()>0
BODY={}
def slices(st=.006,g=.004): # level by level: a piece of its own beyond that gap is arm; where sleeve and body are one, the arm is what lies round its bone
  ys=np.arange(.35,1.4,st)*MAN['h']/1.64; x0,z0=V[:,0].min()-.02,V[:,2].min()-.02; nx,nz=int((V[:,0].max()+.02-x0)/g)+1,int((V[:,2].max()+.02-z0)/g)+1; G=np.zeros((len(ys),nz,nx),np.int8); X_,Z_=np.meshgrid(np.arange(nx)*g+x0,np.arange(nz)*g+z0); R=.066*MAN['h']/1.64
  low=min(H['Wrist'+q][1] for q in 'LR')-.24
  for i,y in enumerate(ys):
    t=trimesh.intersections.mesh_plane(hi,(0,1,0),(0,y,0)); G[i]=-1
    if not len(t) or y<low: continue
    pt=((t[:,:,[0,2]]-[x0,z0])/g*16).round().astype(np.int32); im=np.zeros((nz,nx),np.uint8)
    for p_ in pt: cv2.line(im,tuple(map(int,p_[0])),tuple(map(int,p_[1])),1,1,shift=4)
    im=np.pad(im,1); im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((2,2),np.uint8))[1:-1,1:-1].copy(); c_,_=cv2.findContours(im,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); cv2.drawContours(im,c_,-1,1,-1)
    o,_y=sep0(np.stack([X_[0],np.full(nx,y),np.zeros(nx)],1)); w=np.zeros_like(im,np.int32); kc,lc=cv2.connectedComponents(im); near_=np.zeros(im.shape,bool)
    if _y[nx//2]<MAN['pit']-150: continue
    for q in 'LR':
      ks=sorted([H['UpperArm'+q],H['LowerArm'+q],H['Wrist'+q]],key=lambda v_:v_[1]); a_=[np.interp(y,[v_[1] for v_ in ks],[v_[k__] for v_ in ks]) for k__ in (0,2)]; near_|=np.hypot(X_-a_[0],Z_-a_[1])<R
    free={np.sign(np.where(lc==c)[1].mean()*g+x0-cx) for c in range(1,kc) if (lc==c).sum()*g*g>.0012 and o_out(o,lc==c)}
    for sd_ in (1,-1):
      if sd_ in free: near_[np.sign(X_-cx)==sd_]=False
    if _y[nx//2]>MAN['pit']+15: near_&=o[None]>-10
    for c in range(1,kc):
      m_=lc==c; xs=np.where(m_.any(0))[0]; w[m_]=2
      if o[xs].max()<=0: continue
      if o[np.where(m_)[1]].mean()>0: w[m_]=1
      elif y>H['WristR'][1]+.05: w[m_&near_]=1
    BODY[i]=w==2; _,lb=cv2.distanceTransformWithLabels((w==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros(lb.max()+1,np.int8); lut[lb[w>0]]=np.where(w[w>0]==1,1,-1); G[i]=lut[lb]
  return G,ys[0],st,x0,z0,g
SL=slices(); log('slices')
def off(P_): # from the bones of the nearer arm to a point
  o_=np.full((len(P_),3),9.)
  for q in 'LR':
    for a_,b_ in (('UpperArm','LowerArm'),('LowerArm','Wrist')): a_,b_=H[a_+q],H[b_+q]; t_=np.clip((P_-a_)@(b_-a_)/((b_-a_)@(b_-a_)),0,1); d_=P_-a_-t_[:,None]*(b_-a_); k_=np.linalg.norm(d_,axis=1)<np.linalg.norm(o_,axis=1); o_[k_]=d_[k_]
  return o_
def isarm(P_,raw=False,N=None):
  G,y0,st,x0,z0,g=SL; o,qy=sep0(P_); i=np.clip(((P_[:,1]-y0)/st).round().astype(int),0,len(G)-1); c=G[i,np.clip(((P_[:,2]-z0)/g).round().astype(int),0,G.shape[1]-1),np.clip(((P_[:,0]-x0)/g).round().astype(int),0,G.shape[2]-1)]; fing=(o>40)&(P_[:,1]<H['WristR'][1]); r_=np.where((c>0)|fing,1,-1)
  if N is not None: d_=off(P_); l_=np.linalg.norm(d_,axis=1); r_[(r_>0)&(l_>.03)&((d_*N).sum(1)<-.35*l_)&(P_[:,1]>H['WristR'][1]+.05)]=-1 # what looks at the arm is not the arm
  if NAME=='salma': # the ends of the scarf hang before and behind the arm and stay with the body
    for v_,m_ in (('front',P_[:,2]>H['LowerArmR'][2]),('back',P_[:,2]<=H['LowerArmR'][2])):
      j=np.where(m_&(r_>0))[0]; q=P[v_].at(P_[j]) if len(j) else np.zeros((0,2)); k_=P[v_].rgb[np.clip(q[:,1].astype(int),0,2047),np.clip(q[:,0].astype(int),0,1151)].astype(int); r_[j[(k_[:,2]>k_[:,0]*2)&(k_[:,2]>90)&(np.abs(q[:,0]-576)<215)]]=-1
  return np.where((qy<MAN['pit'])&(not raw),0,r_)
# ------------------------------------------------ what no eye can reach (the inside of a sleeve) goes, and arm and body are cut apart below the armpit
fc=hi.triangles_center; fn_=hi.face_normals; rs=np.random.default_rng(5); hidden=(fc[:,1]>H['LowerArmR'][1]-.05)&(fc[:,1]<H['UpperArmR'][1]); n_t=np.zeros(len(fc)); n_o=np.zeros(len(fc))
for d_ in unit(rs.normal(size=(40,3))):
  j=np.where(hidden&((fn_@d_)>.1))[0]; o_=fc[j]+fn_[j]*.0008; t_=ray.intersects_first(o_,np.tile(d_,(len(j),1))); ds_=np.full(len(j),9.); k=t_>=0; tr_=hi.triangles[t_[k]]; nn=np.cross(tr_[:,1]-tr_[:,0],tr_[:,2]-tr_[:,0]); ds_[k]=((tr_[:,0]-o_[k])*nn).sum(1)/np.where(np.abs(nn@d_)<1e-12,1e-12,nn@d_); n_t[j]+=1; n_o[j]+=ds_>.09
hidden&=n_o<=.12*np.maximum(n_t,1); F_=np.asarray(hi.faces)[~hidden]; ca_=isarm(V,N=np.asarray(hi.vertex_normals)); stray=((ca_>0)&(V[:,1]>H['WristR'][1]+.05)&(np.linalg.norm(off(V),axis=1)>.09))[F_].any(1); 
_,py0=sep0(V); hip_=(V[:,1]<H['WristR'][1]-.02)&(V[:,1]>H['WristR'][1]-.10)&(ca_<0); wide=np.quantile(np.abs(V[hip_,0]-cx),.97)+.006; up_=np.clip((V[:,1]-H['WristR'][1])/(H['UpperArmR'][1]-.1-H['WristR'][1]),0,1); flap=(ca_<0)&(V[:,1]>H['WristR'][1]+.01)&(py0>MAN['pit']-20)&(np.abs(V[:,0]-cx)>wide*(1-.08*up_)) # flaps of the sleeve that were taken for the body
stray|=flap[F_].any(1); print('stray',stray.sum(),'wide',wide.round(3)); F_=F_[~stray]; cq=ca_[F_]; br=(cq.max(1)==1)&(cq.min(1)==-1); keep=F_[~br]; print('inside',hidden.sum(),'bridges',br.sum())
de=np.concatenate([keep[:,[0,1]],keep[:,[1,2]],keep[:,[2,0]]]); key=lambda x:x[:,0].astype(np.int64)*len(V)+x[:,1]; open_=de[~np.isin(key(de),key(de[:,::-1]))]; bb=np.zeros(len(V),bool); bb[F_[br]]=True; open_=open_[bb[open_].all(1)]; cv_=ca_; newV,newF,newC=[],[],[]
# a smooth lining, a little inside the cloth, so that nothing gapes under a lifted arm
G_,ly0,lst,lx0,lz0,lg=SL; rows=[]; an=np.arange(56)/56*2*np.pi; top_,low_=(P['front'].back((576,q_))[0][1] for q_ in (MAN['pit']-95,MAN['pit']+260)); I_=[i for i in sorted(BODY) if low_<ly0+i*lst<top_]
for i in I_:
  p_=np.argwhere(BODY[i])[:,::-1].astype(np.int32); h_=cv2.convexHull(p_)[:,0].astype(float); c_=(h_.min(0)+h_.max(0))/2; d_=np.stack([np.cos(an),np.sin(an)],1); a_,b_=h_-c_,np.roll(h_,-1,0)-c_; e_=b_-a_; dn=d_[:,None,0]*e_[None,:,1]-d_[:,None,1]*e_[None,:,0]; dn=np.where(np.abs(dn)<1e-9,1e-9,dn); t_=(a_[None,:,0]*e_[None,:,1]-a_[None,:,1]*e_[None,:,0])/dn; u_=(a_[None,:,0]*d_[:,None,1]-a_[None,:,1]*d_[:,None,0])/dn; t_=np.where((t_>0)&(u_>=-1e-6)&(u_<=1+1e-6),t_,0).max(1); rows.append(np.r_[c_,t_])
rows=np.array(rows); from scipy.ndimage import gaussian_filter1d as gf; rows=gf(rows,2.5,axis=0,mode='nearest'); rows=rows[::3]; I_=I_[::3]; R_=gf(rows[:,2:],.8,axis=1,mode='wrap')*lg-.007; Lx=lx0+rows[:,:1]*lg+R_*np.cos(an); Lz=lz0+rows[:,1:2]*lg+R_*np.sin(an); Ly=np.repeat((ly0+np.array(I_)*lst)[:,None],56,1); Lx=np.clip(Lx,cx-wide*.95,cx+wide*.95); LV_=np.stack([Lx,Ly,Lz],2).reshape(-1,3); id_=np.arange(len(LV_)).reshape(-1,56); a_,b_,c_,d_=id_[:-1],np.roll(id_[:-1],-1,1),id_[1:],np.roll(id_[1:],-1,1); LF=np.concatenate([np.stack([a_,c_,b_],2).reshape(-1,3),np.stack([b_,c_,d_],2).reshape(-1,3)]); print('lining',len(LV_),LV_.min(0).round(2),LV_.max(0).round(2))
nn_=np.cross(LV_[LF[0,1]]-LV_[LF[0,0]],LV_[LF[0,2]]-LV_[LF[0,0]]); LF=LF if nn_@(LV_[LF[0,0]]*[1,0,1]-[cx,0,LV_[:,2].mean()])>0 else LF[:,::-1]; newV=list(LV_); newC=[-1]*len(LV_); newF=[LF+len(V)]
if newV: V=np.r_[V,np.array(newV)]; keep=np.r_[keep,np.concatenate(newF)]
hi=trimesh.Trimesh(V,keep,process=False); ray=Ray(hi); log('cut')
# ------------------------------------------------ three levels of detail, one sheet of texture
hn=np.asarray(hi.vertex_normals); hf=np.asarray(hi.faces); neck=H['Neck'][1]-.02
def level(n):
  parts=[]
  for sel,share in ((V[hf][:,:,1].min(1)>neck-.014,.30),(V[hf][:,:,1].max(1)<neck+.014,.70)): # the two overlap a little, so no crack shows
    ff=hf[sel]; u,ii=np.unique(ff,return_inverse=True); pv,pf=fs.simplify(V[u].astype(np.float32),ii.reshape(-1,3).astype(np.int32),target_count=int(n*share),agg=4); parts.append((pv.astype(float),pf))
  return parts
LV=[level(n) for n in MAN['tris']]; atlas=xatlas.Atlas(); SC=(1.,.36,.2)
for l,parts in enumerate(LV):
  for h_,(pv,pf) in enumerate(parts): atlas.add_mesh((pv*SC[l]*(2.1 if h_==0 else 1)).astype(np.float32),pf.astype(np.uint32))
co=xatlas.ChartOptions(); co.max_cost=6; co.normal_deviation_weight=1.2; co.max_iterations=2; po=xatlas.PackOptions(); po.resolution=TS; po.padding=3; po.bilinear=True; po.create_image=False; atlas.generate(co,po); print('sheet',atlas.width,atlas.height,'charts',atlas.chart_count)
AT=max(atlas.width,atlas.height); Pv,U,IX,g=[],[],[],0; Ng=[]
k_=0
for l,parts in enumerate(LV):
  tri=[]
  for pv,pf in parts: vm,ix,uv=atlas[k_]; k_+=1; Pv.append(pv[vm]); Ng.append(np.asarray(trimesh.Trimesh(pv,pf,process=False).vertex_normals)[vm]); U.append(uv*[atlas.width/AT,atlas.height/AT]); tri.append(ix.astype(int)+g); g+=len(vm)
  IX.append(np.concatenate(tri))
Pv,U=np.concatenate(Pv),np.concatenate(U); log('levels',[len(x) for x in IX],'verts',len(Pv))
hk=cKDTree(V); Ng=np.concatenate(Ng); hk6=cKDTree(np.c_[V,hn*.035]); d,i=hk6.query(np.c_[Pv,Ng*.035],k=6); # by place and by the way it looks, so that sleeve and flank, close together, are not mixed
w=1/(d+1e-3); Nv=unit((hn[i]*w[...,None]).sum(1))
# ------------------------------------------------ weights: taken from the nearest skin of the game's person, then smoothed along the surface
skin0=trimesh.Trimesh(V1,F0,process=False); n1=np.asarray(skin0.vertex_normals); Wh=np.zeros((len(V),len(BN))); AB=[BN.index(n) for n in BN if n.startswith(('UpperArm','LowerArm','Wrist','Index','Middle','Ring','Pinky','Thumb'))]; a0=W0[:,AB].sum(1)
cl=isarm(V,N=hn); rawc=isarm(V,True,hn)
if newC: cl[-len(newC):]=newC; rawc[-len(newC):]=newC
for want,ok in ((0,np.ones(len(V1),bool)),(1,a0>.6),(-1,a0<.02)):
  id0=np.where(ok)[0]; s0=cKDTree(V1[id0]); jj=np.where(cl==want)[0]
  for i in np.array_split(jj,max(1,len(jj)//20000)):
    d,j=s0.query(V[i],k=12); j=id0[j]; al=np.clip((n1[j]*hn[i][:,None]).sum(2),0,1); w=(np.exp(-(d/(d[:,:1]+.012))**2)*(al+.02)); Wh[i]=(W0[j]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
e=hi.edges_unique; n=len(V); Ad=sparse.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)); Ad=sparse.diags(1/np.maximum(np.asarray(Ad.sum(1)).ravel(),1))@Ad
_,py_=sep0(V); r_=np.clip((py_-MAN['pit']+130)/130,0,1); r_=np.where(rawc>0,r_*r_*(3-2*r_),0); ot=[i for i in range(len(BN)) if i not in AB]; r_=np.where(Wh[:,AB].sum(1)>.02,r_,0); Wh[:,ot]*=1-r_[:,None]; Wh/=np.maximum(Wh.sum(1,keepdims=True),1e-9) # below the armpit a sleeve goes with the arm alone
cut_=(cl[e[:,0]]*cl[e[:,1]])>=0; e2=e[cut_]; Ad2=sparse.csr_matrix((np.ones(len(e2)*2),(np.r_[e2[:,0],e2[:,1]],np.r_[e2[:,1],e2[:,0]])),(n,n)); Ad2=sparse.diags(1/np.maximum(np.asarray(Ad2.sum(1)).ravel(),1))@Ad2
ix=BN.index; side=np.sign(V[:,0]-cx)
if MAN['coat']: exec(open(HERE+'/skirt.py').read())
hand=Wh[:,[ix(n) for n in BN if n.startswith(('Index','Middle','Ring','Pinky','Thumb'))]].sum(1)>.4
for _ in range(14): Wh=np.where(hand[:,None],Wh,Ad2@Wh)
for _ in range(2): Wh=Ad@Wh
d,i=hk6.query(np.c_[Pv,Ng*.035],k=3); w=1/(d+1e-4); Wv=(Wh[i]*w[...,None]).sum(1); armw=Wv[:,AB].sum(1)/np.maximum(Wv.sum(1),1e-9); hang=P['front'].at(Pv)[:,1]>MAN['pit']-60; IX=[x[~((np.ptp(armw[x],axis=1)>.45)&hang[x].all(1))] for x in IX]; top=np.argsort(-Wv,1)[:,:4]; ww=np.take_along_axis(Wv,top,1); ww/=ww.sum(1,keepdims=True); w8=np.round(ww*255).astype(int); w8[:,0]+=255-w8.sum(1); log('weights')
# ------------------------------------------------ colours: every spot of the sheet looks for itself in the photographs
idm=np.zeros((TS,TS),np.int32); allf=np.concatenate(IX); uvp=U*TS
for t,q in enumerate((uvp[allf]*16-8).round().astype(np.int32)): cv2.fillConvexPoly(idm,q,t+1,shift=4)
yy,xx=np.where(idm>0); t=idm[yy,xx]-1; a,b,c=(uvp[allf[t,i]] for i in range(3)); p=np.stack([xx+.5,yy+.5],1); v0,v1,v2_=b-a,c-a,p-a; den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1]; den=np.where(np.abs(den)<1e-9,1e-9,den); w1=(v2_[:,0]*v1[:,1]-v1[:,0]*v2_[:,1])/den; w2=(v0[:,0]*v2_[:,1]-v2_[:,0]*v0[:,1])/den; bc=np.clip(np.stack([1-w1-w2,w1,w2],1),0,1); bc/=bc.sum(1,keepdims=True)
Q=(Pv[allf[t]]*bc[...,None]).sum(1); Nq=unit((Nv[allf[t]]*bc[...,None]).sum(1)); log('spots',len(Q))
hitP=Q.copy(); hitN=Nq.copy(); fn=np.asarray(hi.faces)
for j in np.array_split(np.arange(len(Q)),12): # from the simple shape to the fine one
  best=np.full(len(j),.02)
  for s_ in (1,-1):
    o=Q[j]-Nq[j]*s_*.0005; h=ray.intersects_first(o,Nq[j]*s_); ok=h>=0; T=V[fn[h[ok]]]; nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); D=Nq[j][ok]*s_; tt=((T[:,0]-o[ok])*nn).sum(1)/np.where(np.abs((D*nn).sum(1))<1e-12,1e-12,(D*nn).sum(1)); good=(tt>=0)&(tt<best[ok])&((nn*Nq[j][ok]).sum(1)>0); k=np.where(ok)[0][good]; X_=o[k]+D[good]*tt[good,None]; u_=unit(nn[good]); o2=X_+u_*.002; h2=ray.intersects_first(o2,u_); far=np.full(len(k),9.); f_=h2>=0; far[f_]=np.abs(((V[fn[h2[f_]]][:,0]-o2[f_])*u_[f_]).sum(1)); open_=far>.03; good[np.where(good)[0][~open_]]=False; k,X_=k[open_],X_[open_]; best[k]=tt[good]; hitP[j[k]]=X_; fT=fn[h[k]]; TT=V[fT]; ar=np.stack([np.linalg.norm(np.cross(TT[:,1]-X_,TT[:,2]-X_),axis=1),np.linalg.norm(np.cross(TT[:,2]-X_,TT[:,0]-X_),axis=1),np.linalg.norm(np.cross(TT[:,0]-X_,TT[:,1]-X_),axis=1)],1); hitN[j[k]]=unit((hn[fT]*ar[...,None]).sum(1))
log('fine')
col=np.zeros((len(Q),3)); wt=np.zeros(len(Q)); VW=dict(front=(0,0,1),back=(0,0,-1),side=(1,0,0),side2=(-1,0,0)); smooth=lambda a,x,y:np.clip((a-x)/(y-x),0,1)**2*(3-2*np.clip((a-x)/(y-x),0,1))
for n,dv in VW.items():
  dv=np.array(dv,float); cs=hitN@dv; j=np.where(cs>.12)[0]; hid=np.zeros(len(j),int)
  for tilt in ((0,0,0),(.06,.04,.05),(-.06,-.04,-.05),*(((.0,.0,.22),(.0,.0,-.22),(0,.2,0),(0,-.2,0)) if n.startswith('side') else ((.12,0,0),(-.12,0,0),(0,.1,0),(0,-.1,0)))): hid=hid+(3 if tilt==(0,0,0) else 1)*ray.intersects_any(hitP[j]+hitN[j]*.004+dv*.002,np.tile(unit(dv+tilt),(len(j),1)))
  j=j[hid<3]; ph=P['side' if n=='side2' else n]; q=hitP[j]; px=np.concatenate([ph.at(z) for z in np.array_split(q,16)]).astype(np.float32); got=cv2.remap(ph.rgb,px[:,0].reshape(-1,1)[:32000*0+len(px)][:, :].reshape(-1,1) if len(px)<32000 else px[:len(px)//1000*1000,0].reshape(-1,1000),px[:,1].reshape(-1,1) if len(px)<32000 else px[:len(px)//1000*1000,1].reshape(-1,1000),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).reshape(-1,3).astype(float); j=j[:len(got)]; px=px[:len(got)]
  ds=ph.dist[np.clip(px[:,1].astype(int),0,ph.dist.shape[0]-1),np.clip(px[:,0].astype(int),0,ph.dist.shape[1]-1)]; ar=1.
  if ph.arm is not None: ca=isarm(hitP[j],N=hitN[j]); pa=np.where(ca==0,Wh[hk.query(hitP[j])[1]][:,AB].sum(1)>.5,ca>0); iy,ix_=np.clip(px[:,1].astype(int),0,2047),np.clip(px[:,0].astype(int),0,1151); on=ph.soft_[iy,ix_]*(ca!=0); cl_=np.where(px[:,1]<MAN['cuff'],.15 if NAME=='salma' else .6,0); ar=np.where(ca==0,1.,np.where(pa,np.maximum(ph.rim[iy,ix_],cl_),1-on*.45)); k_=np.where(~pa&(on>.01))[0]; bare=np.concatenate([cv2.remap(ph.bare,z[:,:1],z[:,1:],cv2.INTER_LINEAR).reshape(-1,3) for z in np.array_split(px[k_],len(k_)//20000+1)]); got[k_]=got[k_]*(1-on[k_,None])+bare*on[k_,None]
  bad_=((~pa)&(px[:,1]>max(760,MAN['cuff']))&(px[:,1]<1330)&(got[:,2]>got[:,1]*1.12)&(got[:,1]>got[:,0]*1.02)&(got[:,2]>got[:,0]*1.33)) if ph.arm is not None else np.zeros(len(j),bool); bad_|=pa&(ca>0)&(P['front'].at(hitP[j])[:,1]>MAN['cuff']+45)&(got[:,2]<got[:,0]*1.12) if ph.arm is not None else bad_; w=np.where(bad_,1e-4,1)*ar*np.maximum(hitN[j]@dv-.1,0)**4*(np.where((not n.startswith('side'))&(px[:,1]>MAN['pit']-60)&(px[:,1]<1300)&(isarm(hitP[j],N=hitN[j])<=0),smooth(ds,4,30),smooth(ds,1,12))*.97+.03)*dict(front=1.6,back=1.,side=.8,side2=.8)[n]; hw=Wh[hk.query(hitP[j])[1]][:,[i for i in AB if not BN[i].startswith('UpperArm')]].sum(1)>.5; hw&=np.minimum(*(np.linalg.norm(hitP[j]-H['Middle1'+q],axis=1) for q in 'LR'))<.19; w=np.where(hw&(got[:,2]<got[:,0]*1.22),w*1e-3,w); col[j]+=got*w[:,None]; wt[j]+=w
seen=wt>2e-4; col[seen]/=wt[seen][:,None]; log('photo covers %.1f%%'%(seen.mean()*100))
s_=np.where(wt>.02)[0]; s_=s_[::max(1,len(s_)//400000)]; un=np.where(~seen)[0]; kind=(Wh[hk.query(hitP,workers=4)[1]][:,AB].sum(1)>.5)*.3; d,i=cKDTree(np.c_[hitP[s_],hitN[s_]*.03,kind[s_]]).query(np.c_[hitP[un],hitN[un]*.03,kind[un]],k=6,workers=4); w=1/(d+.0015)**4; col[un]=(col[s_][i]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
j=un[(np.abs(hitN[un,0])>.25)&(isarm(hitP[un],N=hitN[un])<0)&(hitP[un,1]>H['Body'][1])]; ph=P['side']; q=ph.at(hitP[j]).astype(np.float32)
if len(j): got=np.concatenate([cv2.remap(ph.bare,z[:,:1],z[:,1:],cv2.INTER_LINEAR).reshape(-1,3) for z in np.array_split(q,len(q)//20000+1)]); ok=(P['front'].at(hitP[j])[:,1]<1330); col[j[ok]]=got[ok]*.92
# the crown of the head, which no photograph shows: its stuff as the back of the head has it
tp=smooth(hitN[:,1],.25,.55)*(1-smooth(hitN[:,2],.35,.6))*smooth(hitP[:,1],MAN['h']-.105,MAN['h']-.075); j=np.where(tp>.01)[0]; ph=P['back']; q=ph.at(np.c_[cx+(hitP[j,0]-cx)*.55,np.full(len(j),MAN['h']-.10),hitP[j,2]]).astype(np.float32); q[:,1]+=(hitP[j,2]-hitP[j,2].min())*ph.S*.42; q[:,1]=np.where(q[:,1]>MAN.get('crown',9999),2*MAN.get('crown',9999)-q[:,1],q[:,1]); got=np.concatenate([cv2.remap(ph.rgb,z[:,:1],z[:,1:],cv2.INTER_LINEAR).reshape(-1,3) for z in np.array_split(q,len(q)//20000+1)]); col[j]=col[j]*(1-tp[j,None])+got*tp[j,None]
# the face from ahead is the front photograph alone; what lies above the nostrils does not get their dark
q=P['front'].at(hitP); nx_,ny_=MAN['nose']; fa=smooth(hitN[:,2],.30,.58)*(1-smooth(np.abs(q[:,0]-nx_),62,78))*smooth(q[:,1],88,104)*(1-smooth(q[:,1],300,325)); j=np.where(fa>.01)[0]; q=q[j]; over=(np.abs(q[:,0]-nx_)<26)&(q[:,1]>ny_+2)&(q[:,1]<ny_+24)&(hitN[j,1]>-.08)&(hitP[j,2]>V[tip,2]-.02); q[over,1]=ny_+2-(q[over,1]-ny_-2)*.3; q=q.astype(np.float32)
got=np.concatenate([cv2.remap(P['front'].rgb,z[:,:1],z[:,1:],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).reshape(-1,3) for z in np.array_split(q,len(q)//20000+1)]); col[j]=col[j]*(1-fa[j,None])+got*fa[j,None]
FQ=P['front'].at(hitP); flank=(isarm(hitP,N=hitN)<=0)&(np.abs(hitN[:,0])>.25) # the flanks of the body, where hands and scarf left their colours
def mend(where,bad,k=8): # spots of a wrong colour take that of the nearest right ones
  g=np.where(where&~bad)[0]; b_=np.where(where&bad)[0]; print('mended',len(b_),'of',where.sum())
  if len(b_) and len(g): g=g[::max(1,len(g)//200000)]; d,i=cKDTree(hitP[g]).query(hitP[b_],k=k,workers=4); w=1/(d+.004)**2; col[b_]=(col[g][i]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
if os.path.exists(HERE+f'/fix_{NAME}.py'): exec(open(HERE+f'/fix_{NAME}.py').read())
# normal map in the frame the game uses: along u, along v (down in the sheet), out
A,Bv,C=(Pv[allf[:,i]] for i in range(3)); ua,ub,uc=(U[allf[:,i]] for i in range(3)); du1,du2=ub-ua,uc-ua; r=du1[:,0]*du2[:,1]-du2[:,0]*du1[:,1]; r=np.where(np.abs(r)<1e-14,1e-14,r)[:,None]; Tt=((Bv-A)*du2[:,1:]-(C-A)*du1[:,1:])/r; Bt=((C-A)*du1[:,:1]-(Bv-A)*du2[:,:1])/r; Tq,Bq=unit(Tt[t]),unit(Bt[t]); Tq=unit(Tq-Nq*(Tq*Nq).sum(1,keepdims=True)); Bq=unit(Bq-Nq*(Bq*Nq).sum(1,keepdims=True)); nt=np.stack([(hitN*Tq).sum(1),(hitN*Bq).sum(1),np.maximum((hitN*Nq).sum(1),.2)],1); nt=unit(nt)
def sheet(x,bg): # spread the edge colours into the gaps
  im=np.zeros((TS,TS,3),np.float32)+np.array(bg,np.float32); im[yy,xx]=x; _,lb=cv2.distanceTransformWithLabels((idm==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros((lb.max()+1,3),np.float32); lut[lb[yy,xx]]=im[yy,xx]; return lut[lb]
cm=np.clip(sheet(col,(0,0,0)),0,255); nm=(sheet(nt,(0,0,1))*.5+.5)*255
# ------------------------------------------------ shine and daylight per corner of the mesh
vc=cm[np.clip((uvp[:,1]).astype(int),0,TS-1),np.clip(uvp[:,0].astype(int),0,TS-1)][:,::-1]/255; mx,mn=vc.max(1),vc.min(1); sat=(mx-mn)/np.maximum(mx,.01); red=(vc[:,0]>vc[:,1])&(vc[:,1]>vc[:,2]*1.02); skin=red&(sat>.24)&(mx>.22)&((mx>.36)|(Pv[:,1]<H['Head'][1]+.02)); rough=np.where(skin,.502,np.where(mx<.2,.62,.84)); an_y=max(H['FootL'][1],H['FootR'][1])
zone=np.zeros(len(Pv),bool); far_=np.minimum(*(np.linalg.norm(Pv-H['Middle1'+q],axis=1) for q in 'LR')); lowarm=np.minimum(*(np.abs(Pv[:,0]-cx)*0+np.where((Pv[:,1]<E['UpperArm'+q][1]+.06)&(isarm(Pv,N=Nv)>0),0,9) for q in 'LR'))
if 'head' in MAN['skin']: zone|=(Pv[:,1]>H['Neck'][1]-.05)&(vc[:,0]<vc[:,2]*2.6)
if 'hands' in MAN['skin']: zone|=far_<.17
if 'arms' in MAN['skin']: zone|=lowarm<1
if 'legs' in MAN['skin']: zone|=Pv[:,1]<P['front'].back((600,MAN['coat']))[0][1]
zone|=Pv[:,1]<an_y+.03; rough=np.where((rough==.502)&~zone,.84,rough); rough=np.where((Pv[:,1]<an_y*.6)&~skin,.6,rough); rough=np.where((Pv[:,1]>H['Head'][1])&(rough==.62),.95,rough)
rs=np.random.default_rng(3); dirs=unit(rs.normal(size=(48,3))+[0,.5,0]); ao=np.zeros(len(Pv)); wa=np.zeros(len(Pv))
for d_ in dirs:
  c=Nv@d_; j=np.where(c>.05)[0]; o=Pv[j]+Nv[j]*.012; h,_i,_=ray.intersects_location(o,np.tile(d_,(len(j),1)),multiple_hits=False); far=np.full(len(j),9.); far[_i]=np.linalg.norm(h-o[_i],axis=1); ao[j]+=c[j]*np.clip(far/.5,0,1); wa[j]+=c[j]
ao=np.clip(ao/np.maximum(wa,1e-6),0,1)**.8*.95+.05
lo,hi_b=Pv.min(0),Pv.max(0); arr=[('position',np.round((Pv-lo)/(hi_b-lo)*65535).astype('<u2')),('uv',np.round(np.clip(U,0,1)*65535).astype('<u2')),('normal',np.round(Nv*127).astype('i1')),('skinIndex',top.astype('u1')),('skinWeight',w8.astype('u1')),('rough',np.round(rough*255).astype('u1')),('ao',np.round(ao*255).astype('u1'))]+[(f'index{i}',x.astype('<u2').ravel()) for i,x in enumerate(IX)]
raw=b''; meta=dict(count=len(Pv),lo=lo.tolist(),hi=hi_b.tolist(),bones=[[n,PAR[n],H[n].round(5).tolist(),E[n].round(5).tolist()] for n in BN],arrays=[])
for n,x in arr: raw+=b'\0'*(-len(raw)%4); meta['arrays'].append([n,x.dtype.str[1:],len(raw),x.size]); raw+=x.tobytes()
assert len(Pv)<65536; j=json.dumps(meta,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(OUT+NAME+'.bin','wb').write(struct.pack('<4sI',b'DWH1',len(j))+j+raw)
cv2.imwrite(OUT+NAME+'.webp',cm.round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88]); cv2.imwrite(OUT+NAME+'_n.webp',cv2.resize(nm[...,::-1],(TS//2,TS//2),interpolation=cv2.INTER_AREA).round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,84])
log('written',[os.path.getsize(OUT+NAME+e)//1024 for e in('.bin','.webp','_n.webp')],'KB')
