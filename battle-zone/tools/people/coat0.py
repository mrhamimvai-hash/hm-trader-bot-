# the thighs under the coat are made a little thinner, so that they never come through it
hy=H['UpperLegL'][1]; hem=P['front'].back((600,MAN['coat']))[0][1]-.02
def bone_way(q):
  ch=np.where(q[:,0]>cx,0,1); A_=np.stack([H['UpperLegL'],H['UpperLegR']])[ch]; B_=np.stack([E['UpperLegL'],E['UpperLegR']])[ch]; tt=np.clip((q[:,1]-A_[:,1])/(B_[:,1]-A_[:,1]),-.3,1)[:,None]; ax_=A_+(B_-A_)*tt; ax_[:,1]=q[:,1]; d_=ax_-q; L_=np.linalg.norm(d_,axis=1); return d_/np.maximum(L_,1e-6)[:,None],L_
j=np.where((V[:,1]<hy+.06)&(V[:,1]>hem))[0]; j=j[P['front'].at(V[j])[:,1]>0]; d_,L_=bone_way(V[j]); keep=(L_<.17)&(np.abs(V[j,0]-cx)<.30); j,d_,L_=j[keep],d_[keep],L_[keep]
loc,i,_=ray.intersects_location(V[j]+d_*.0025,d_,multiple_hits=True); inn=np.zeros(len(j),bool); inn[i[np.linalg.norm(loc-V[j][i],axis=1)<L_[i]-.03]]=True
loc,i,_=ray.intersects_location(V[j]-d_*.0025,-d_,multiple_hits=True); out=np.zeros(len(j),bool); out[i[np.linalg.norm(loc-V[j][i],axis=1)<.10]]=True
leg=j[~inn&out]; sh=np.zeros(len(V)); sh[leg]=1; el=hi.edges_unique; Am=sparse.csr_matrix((np.ones(len(el)*2),(np.r_[el[:,0],el[:,1]],np.r_[el[:,1],el[:,0]])),(len(V),len(V))); Am=sparse.diags(1/np.maximum(np.asarray(Am.sum(1)).ravel(),1))@Am
for _ in range(10): sh=Am@sh
sh[j[inn]]=0; dd=np.zeros_like(V); dd[j]=d_; V=V+dd*(sh*np.where(hi.vertex_normals[:,2]<.35,.046,.024))[:,None]; hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); ray=Ray(hi); print('thigh under the coat',len(leg))
# where the hand lay on the coat the surface is torn: smooth it out; and hold the lining clear of the outside
q_=V.copy(); near_h=np.min([np.linalg.norm((q_-(H['Wrist'+k]*.35+H['Middle2'+k]*.65))*[1,.62,.8],axis=1) for k in 'LR'],axis=0); isc=isarm_(q_) if 'isarm_' in globals() else None
fx=P['front'].at(q_); xm_=np.minimum(fx[:,0],MAN['sum']-fx[:,0]); body_=(xm_>np.interp(fx[:,1],*MAN['sep']))&(q_[:,1]<H['WristL'][1]+.10)&(q_[:,1]>hem+.05)&(np.abs(q_[:,0]-cx)>.13); m0=body_*np.clip((.17-near_h)/.05,0,1); print('torn',int((m0>0).sum()))
m1=m0.copy()
for _ in range(60): V=V+(Am@V-V)*(m1*.9)[:,None]
hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); ray=Ray(hi); nn_=np.asarray(hi.vertex_normals); cc=np.where((V[:,1]>hem-.02)&(V[:,1]<1.45)&~((xm_<np.interp(fx[:,1],*MAN['sep']))&(fx[:,1]<1150)))[0]; ax2=np.stack([np.full(len(cc),cx),V[cc,1],np.full(len(cc),V[cc,2].mean())],1); outw=V[cc]-ax2; outw/=np.maximum(np.linalg.norm(outw,axis=1),1e-6)[:,None]; inside=(nn_[cc]*outw).sum(1)<-.35
o_=V[cc]-nn_[cc]*.002; loc,i,_=ray.intersects_location(o_,-nn_[cc],multiple_hits=False); th=np.full(len(cc),9.); th[i]=np.linalg.norm(loc-o_[i],axis=1); li=np.zeros(len(V)); li[cc[inside&(th<.03)]]=1; print('lining',int(li.sum()))
for _ in range(4): li=Am@li
V=V+nn_*(li*.006)[:,None]; hi=trimesh.Trimesh(V,np.asarray(hi.faces),process=False); ray=Ray(hi)
