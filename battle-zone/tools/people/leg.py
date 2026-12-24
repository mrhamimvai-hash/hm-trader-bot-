# Shuvro's right leg came out rough: below the coat it becomes the mirror of the left one
import numpy as np,trimesh; from skimage import measure
f=np.load('tsg/shuvro-f.npy').astype(np.float32); n=512; bd=trimesh.load('tsg/shuvro.ply',process=False); q=(np.asarray(bd.vertices)/1.005+1)/2*n; y0,y1=q[:,1].min(),q[:,1].max(); H=y1-y0; lo=q[q[:,1]<y0+.3*H]; L,R=lo[lo[:,0]>lo[:,0].mean()],lo[lo[:,0]<lo[:,0].mean()]; hem=y1-.625*H; band=lambda s,t:q[(q[:,1]>y1-(t+.01)*H)&(q[:,1]<y1-t*H)&((q[:,0]>256)==s)][:,0].mean()
c1=(band(True,.67)+band(False,.67))/2; c2=(band(True,.9)+band(False,.9))/2; print('middle',c1,c2,'hem',hem)
Y=np.arange(n+1); t=(y1-Y)/H; c=np.clip(c1+(c2-c1)*(t-.67)/.23,min(c1,c2)-3,max(c1,c2)+3); w=np.clip((t-.640)/.03,0,1); X=np.arange(n+1)
for y in range(0,int(hem)+1):
  if w[y]<=0: continue
  xm=2*c[y]-X; i=np.clip(np.floor(xm).astype(int),0,n-1); a=np.clip(xm-i,0,1)[:,None]; g=f[i,y]*(1-a)+f[np.minimum(i+1,n),y]*a; side=(X<c[y])[:,None]; f[:,y]=np.where(side,f[:,y]*(1-w[y])+g*w[y],f[:,y])
V,F,_,_=measure.marching_cubes(f,0); m=trimesh.Trimesh((V/n*2-1)*1.005,F,process=False); m=max(m.split(only_watertight=False),key=lambda q:len(q.faces)); m.export('tsg/shuvro2.ply'); print(len(m.faces))
