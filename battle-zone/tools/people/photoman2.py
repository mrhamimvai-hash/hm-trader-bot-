from scipy.optimize import minimize
from scipy.spatial.transform import Rotation as Ro
unit=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
# ------------------------------------------------ bones: borrowed from a person of the game, moved to this body
b0=open(GAME+'rudra.bin','rb').read(); n0=struct.unpack_from('<I',b0,4)[0]; M0=json.loads(b0[8:8+n0]); A0={a[0]:np.frombuffer(b0,dict(u2='<u2',i1='i1',u1='u1')[a[1]],a[3],8+n0+a[2]) for a in M0['arrays']}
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
if MAN["coat"]: exec(open(HERE+"/coat0.py").read())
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
AT=max(atlas.width,atlas.height); Pv,U,IX,g=[],[],[],0
k_=0
for l,parts in enumerate(LV):
  tri=[]
  for pv,pf in parts: vm,ix,uv=atlas[k_]; k_+=1; Pv.append(pv[vm]); U.append(uv*[atlas.width/AT,atlas.height/AT]); tri.append(ix.astype(int)+g); g+=len(vm)
  IX.append(np.concatenate(tri))
Pv,U=np.concatenate(Pv),np.concatenate(U); log('levels',[len(x) for x in IX],'verts',len(Pv))
hk=cKDTree(V); d,i=hk.query(Pv,k=6); w=1/(d+1e-3); Nv=unit((hn[i]*w[...,None]).sum(1))
# ------------------------------------------------ weights: taken from the nearest skin of the game's person, then smoothed along the surface
skin0=trimesh.Trimesh(V1,F0,process=False); n1=np.asarray(skin0.vertex_normals); Wh=np.zeros((len(V),len(BN))); AB=[BN.index(n) for n in BN if n.startswith(('UpperArm','LowerArm','Wrist','Index','Middle','Ring','Pinky','Thumb'))]; a0=W0[:,AB].sum(1)
def isarm(P_): # the gap between sleeve and body, as the front photograph shows it
  q=P['front'].at(P_); x=np.minimum(q[:,0],MAN['sum']-q[:,0]); return np.where(q[:,1]<MAN['pit'],0,np.where((x<np.interp(q[:,1],*MAN['sep']))&(q[:,1]<1150),1,-1))
cl=isarm(V)
for want,ok in ((0,np.ones(len(V1),bool)),(1,a0>.6),(-1,a0<.02)):
  id0=np.where(ok)[0]; s0=cKDTree(V1[id0]); jj=np.where(cl==want)[0]
  for i in np.array_split(jj,max(1,len(jj)//20000)):
    d,j=s0.query(V[i],k=12); j=id0[j]; al=np.clip((n1[j]*hn[i][:,None]).sum(2),0,1); w=(np.exp(-(d/(d[:,:1]+.012))**2)*(al+.02)); Wh[i]=(W0[j]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
e=hi.edges_unique; n=len(V); Ad=sparse.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)); Ad=sparse.diags(1/np.maximum(np.asarray(Ad.sum(1)).ravel(),1))@Ad
ix=BN.index; side=np.sign(V[:,0]-cx)
if MAN['coat']: exec(open(HERE+'/coat.py').read())
hand=Wh[:,[ix(n) for n in BN if n.startswith(('Index','Middle','Ring','Pinky','Thumb'))]].sum(1)>.4
for _ in range(14): Wh=np.where(hand[:,None],Wh,Ad@Wh)
for _ in range(2): Wh=Ad@Wh
d,i=hk.query(Pv,k=3); w=1/(d+1e-4); Wv=(Wh[i]*w[...,None]).sum(1); top=np.argsort(-Wv,1)[:,:4]; ww=np.take_along_axis(Wv,top,1); ww/=ww.sum(1,keepdims=True); w8=np.round(ww*255).astype(int); w8[:,0]+=255-w8.sum(1); log('weights')
# ------------------------------------------------ colours: every spot of the sheet looks for itself in the photographs
idm=np.zeros((TS,TS),np.int32); allf=np.concatenate(IX); uvp=U*TS
for t,q in enumerate((uvp[allf]*16-8).round().astype(np.int32)): cv2.fillConvexPoly(idm,q,t+1,shift=4)
yy,xx=np.where(idm>0); t=idm[yy,xx]-1; a,b,c=(uvp[allf[t,i]] for i in range(3)); p=np.stack([xx+.5,yy+.5],1); v0,v1,v2_=b-a,c-a,p-a; den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1]; den=np.where(np.abs(den)<1e-9,1e-9,den); w1=(v2_[:,0]*v1[:,1]-v1[:,0]*v2_[:,1])/den; w2=(v0[:,0]*v2_[:,1]-v2_[:,0]*v0[:,1])/den; bc=np.clip(np.stack([1-w1-w2,w1,w2],1),0,1); bc/=bc.sum(1,keepdims=True)
Q=(Pv[allf[t]]*bc[...,None]).sum(1); Nq=unit((Nv[allf[t]]*bc[...,None]).sum(1)); log('spots',len(Q))
hitP=Q.copy(); hitN=Nq.copy(); fn=np.asarray(hi.faces)
for j in np.array_split(np.arange(len(Q)),12): # from the simple shape to the fine one
  best=np.full(len(j),.02)
  for s_ in (1,-1):
    o=Q[j]-Nq[j]*s_*.0005; h=ray.intersects_first(o,Nq[j]*s_); ok=h>=0; T=V[fn[h[ok]]]; nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); D=Nq[j][ok]*s_; tt=((T[:,0]-o[ok])*nn).sum(1)/np.where(np.abs((D*nn).sum(1))<1e-12,1e-12,(D*nn).sum(1)); good=(tt>=0)&(tt<best[ok])&((nn*Nq[j][ok]).sum(1)>0); k=np.where(ok)[0][good]; X_=o[k]+D[good]*tt[good,None]; best[k]=tt[good]; hitP[j[k]]=X_; fT=fn[h[k]]; TT=V[fT]; ar=np.stack([np.linalg.norm(np.cross(TT[:,1]-X_,TT[:,2]-X_),axis=1),np.linalg.norm(np.cross(TT[:,2]-X_,TT[:,0]-X_),axis=1),np.linalg.norm(np.cross(TT[:,0]-X_,TT[:,1]-X_),axis=1)],1); hitN[j[k]]=unit((hn[fT]*ar[...,None]).sum(1))
log('fine')
col=np.zeros((len(Q),3)); wt=np.zeros(len(Q)); VW=dict(front=(0,0,1),back=(0,0,-1),side=(1,0,0),side2=(-1,0,0)); smooth=lambda a,x,y:np.clip((a-x)/(y-x),0,1)**2*(3-2*np.clip((a-x)/(y-x),0,1))
for n,dv in VW.items():
  dv=np.array(dv,float); cs=hitN@dv; j=np.where(cs>.12)[0]; hid=np.zeros(len(j),bool)
  for tilt in ((0,0,0),(.06,.04,.05),(-.06,-.04,-.05),*(((.0,.0,.22),(.0,.0,-.22),(0,.2,0),(0,-.2,0)) if n.startswith('side') else ((.12,0,0),(-.12,0,0),(0,.1,0),(0,-.1,0)))): hid|=ray.intersects_any(hitP[j]+hitN[j]*.004+dv*.002,np.tile(unit(dv+tilt),(len(j),1)))
  j=j[~hid]; ph=P['side' if n=='side2' else n]; q=hitP[j]; px=np.concatenate([ph.at(z) for z in np.array_split(q,16)]).astype(np.float32); got=cv2.remap(ph.rgb,px[:,0].reshape(-1,1)[:32000*0+len(px)][:, :].reshape(-1,1) if len(px)<32000 else px[:len(px)//1000*1000,0].reshape(-1,1000),px[:,1].reshape(-1,1) if len(px)<32000 else px[:len(px)//1000*1000,1].reshape(-1,1000),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).reshape(-1,3).astype(float); j=j[:len(got)]; px=px[:len(got)]
  ds=ph.dist[np.clip(px[:,1].astype(int),0,ph.dist.shape[0]-1),np.clip(px[:,0].astype(int),0,ph.dist.shape[1]-1)]; ar=1.
  if ph.arm is not None: ca=isarm(hitP[j]); pa=np.where(ca==0,Wh[hk.query(hitP[j])[1]][:,AB].sum(1)>.5,ca>0); on=cv2.dilate(ph.arm,np.ones((33,33),np.uint8))[np.clip(px[:,1].astype(int),0,2047),np.clip(px[:,0].astype(int),0,1151)]>0; inn=cv2.erode(ph.arm,np.ones((5,5),np.uint8))[np.clip(px[:,1].astype(int),0,2047),np.clip(px[:,0].astype(int),0,1151)]>0; ar=np.where(pa,inn,np.where(on,.3,1.)); got[on&~pa]=cv2.remap(ph.bare,px[:,0].reshape(-1,1)[on&~pa][:30000],px[:,1].reshape(-1,1)[on&~pa][:30000],cv2.INTER_LINEAR).reshape(-1,3) if (on&~pa).sum()<30000 else np.concatenate([cv2.remap(ph.bare,z[:,:1],z[:,1:],cv2.INTER_LINEAR).reshape(-1,3) for z in np.array_split(px[on&~pa],(on&~pa).sum()//20000+1)])
  w=ar*np.maximum(hitN[j]@dv-.1,0)**4*(smooth(ds,1,12)*.97+.03)*dict(front=1.6,back=1.,side=.8,side2=.8)[n]; col[j]+=got*w[:,None]; wt[j]+=w
seen=wt>2e-4; col[seen]/=wt[seen][:,None]; log('photo covers %.1f%%'%(seen.mean()*100))
s_=np.where(wt>.02)[0]; s_=s_[::max(1,len(s_)//400000)]; un=np.where(~seen)[0]; kind=(Wh[hk.query(hitP,workers=4)[1]][:,AB].sum(1)>.5)*.3; d,i=cKDTree(np.c_[hitP[s_],hitN[s_]*.03,kind[s_]]).query(np.c_[hitP[un],hitN[un]*.03,kind[un]],k=10,workers=4); w=1/(d+.004)**2; col[un]=(col[s_][i]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
if os.path.exists(HERE+f'/fix_{NAME}.py'): exec(open(HERE+f'/fix_{NAME}.py').read())
# normal map in the frame the game uses: along u, along v (down in the sheet), out
A,Bv,C=(Pv[allf[:,i]] for i in range(3)); ua,ub,uc=(U[allf[:,i]] for i in range(3)); du1,du2=ub-ua,uc-ua; r=du1[:,0]*du2[:,1]-du2[:,0]*du1[:,1]; r=np.where(np.abs(r)<1e-14,1e-14,r)[:,None]; Tt=((Bv-A)*du2[:,1:]-(C-A)*du1[:,1:])/r; Bt=((C-A)*du1[:,:1]-(Bv-A)*du2[:,:1])/r; Tq,Bq=unit(Tt[t]),unit(Bt[t]); Tq=unit(Tq-Nq*(Tq*Nq).sum(1,keepdims=True)); Bq=unit(Bq-Nq*(Bq*Nq).sum(1,keepdims=True)); nt=np.stack([(hitN*Tq).sum(1),(hitN*Bq).sum(1),np.maximum((hitN*Nq).sum(1),.2)],1); nt=unit(nt)
def sheet(x,bg): # spread the edge colours into the gaps
  im=np.zeros((TS,TS,3),np.float32)+np.array(bg,np.float32); im[yy,xx]=x; _,lb=cv2.distanceTransformWithLabels((idm==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros((lb.max()+1,3),np.float32); lut[lb[yy,xx]]=im[yy,xx]; return lut[lb]
cm=np.clip(sheet(col,(0,0,0)),0,255); nm=(sheet(nt,(0,0,1))*.5+.5)*255
# ------------------------------------------------ shine and daylight per corner of the mesh
vc=cm[np.clip((uvp[:,1]).astype(int),0,TS-1),np.clip(uvp[:,0].astype(int),0,TS-1)][:,::-1]/255; mx,mn=vc.max(1),vc.min(1); sat=(mx-mn)/np.maximum(mx,.01); red=(vc[:,0]>vc[:,1])&(vc[:,1]>vc[:,2]*1.02); skin=red&(sat>.24)&(mx>.22); rough=np.where(skin,.502,np.where(mx<.2,.62,.84)); an_y=max(H['FootL'][1],H['FootR'][1])
rough=np.where((Pv[:,1]<an_y*1.0)&(mx<.35),.42,rough)
if NAME=='shuvro': rough=np.where((np.abs(Pv[:,0])>abs(H['WristL'][0])-.05)&(mx<.4)&(Pv[:,1]<H['WristL'][1]+.05)&(Pv[:,1]>.6),.42,rough); rough=np.where((Pv[:,1]>H['Head'][1]+.05)&~skin,.45,rough)
else: rough=np.where((vc[:,2]>vc[:,0]*1.5)&(vc[:,2]>.18),.5,rough); rough=np.where((Pv[:,1]>H['Head'][1]+.02)&(rough==.5),.62,rough)
rs=np.random.default_rng(3); dirs=unit(rs.normal(size=(48,3))+[0,.5,0]); ao=np.zeros(len(Pv)); wa=np.zeros(len(Pv))
for d_ in dirs:
  c=Nv@d_; j=np.where(c>.05)[0]; o=Pv[j]+Nv[j]*.012; h,_i,_=ray.intersects_location(o,np.tile(d_,(len(j),1)),multiple_hits=False); far=np.full(len(j),9.); far[_i]=np.linalg.norm(h-o[_i],axis=1); ao[j]+=c[j]*np.clip(far/.5,0,1); wa[j]+=c[j]
ao=np.clip(ao/np.maximum(wa,1e-6),0,1)**.8*.95+.05
if MAN['coat']: ao=np.where((vc.mean(1)>.4),np.maximum(ao,.5),ao)
lo,hi_b=Pv.min(0),Pv.max(0); arr=[('position',np.round((Pv-lo)/(hi_b-lo)*65535).astype('<u2')),('uv',np.round(np.clip(U,0,1)*65535).astype('<u2')),('normal',np.round(Nv*127).astype('i1')),('skinIndex',top.astype('u1')),('skinWeight',w8.astype('u1')),('rough',np.round(rough*255).astype('u1')),('ao',np.round(ao*255).astype('u1'))]+[(f'index{i}',x.astype('<u2').ravel()) for i,x in enumerate(IX)]
raw=b''; meta=dict(count=len(Pv),lo=lo.tolist(),hi=hi_b.tolist(),bones=[[n,PAR[n],H[n].round(5).tolist(),E[n].round(5).tolist()] for n in BN],arrays=[])
for n,x in arr: raw+=b'\0'*(-len(raw)%4); meta['arrays'].append([n,x.dtype.str[1:],len(raw),x.size]); raw+=x.tobytes()
assert len(Pv)<65536; j=json.dumps(meta,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(OUT+NAME+'.bin','wb').write(struct.pack('<4sI',b'DWH1',len(j))+j+raw)
cv2.imwrite(OUT+NAME+'.webp',cm.round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88]); cv2.imwrite(OUT+NAME+'_n.webp',cv2.resize(nm[...,::-1],(TS//2,TS//2),interpolation=cv2.INTER_AREA).round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,84])
log('written',[os.path.getsize(OUT+NAME+e)//1024 for e in('.bin','.webp','_n.webp')],'KB')
