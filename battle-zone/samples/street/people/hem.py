# closes the holes a thin long shirt has in the field: slice by slice between hem and hip the shirt becomes solid.  hem.py name y0 y1 (parts of the height)
import sys,numpy as np,cv2,trimesh,gc
from skimage import measure
from scipy.ndimage import gaussian_filter
n,a,b=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); m0=trimesh.load(n+'-front.ply',process=False); lo,hi=m0.bounds; f=np.load(n+'-front-f.npy').astype(np.float32); N=f.shape[0]-1
B=1.005 if len(sys.argv)<5 else float(sys.argv[4]); idx=lambda v:(v/B+1)/2*N
y0,y1=idx(lo[1]+(hi[1]-lo[1])*a),idx(lo[1]+(hi[1]-lo[1])*b); j0,j1=int(round(y0)),int(round(y1)); cxi=idx((lo[0]+hi[0])/2); sd=np.zeros((N+1,j1-j0+1,N+1),np.float32); prev=None
hulls=[]
for j in range(j0,j1+1):
  im=(f[:,j,:]<0).astype(np.uint8); im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); k,l,st,ce=cv2.connectedComponentsWithStats(im); 
  keep=np.zeros_like(im)
  for c in range(1,k):
    if abs(ce[c][1]-cxi)<N*.135 and st[c,4]>12: keep[l==c]=1
  p=np.argwhere(keep)[:,::-1].astype(np.int32); h=np.zeros_like(im); 
  if len(p)>3: cv2.fillConvexPoly(h,cv2.convexHull(p),1)
  hulls.append(cv2.distanceTransform(h,cv2.DIST_L2,5)-cv2.distanceTransform(1-h,cv2.DIST_L2,5))
H=np.stack(hulls,1); H=gaussian_filter(H,(1,5,1)); 
fade=np.clip((np.arange(H.shape[1])[None,:,None]-(H.shape[1]-1-22))/22,0,1); H=H-1.4-fade*40; H[:,0]=-9 # a flat hem below, melts into the shirt above
g=np.clip(-H*.6,-3,3); f[:,j0:j1+1,:]=np.minimum(f[:,j0:j1+1,:],g); V,F,_,_=measure.marching_cubes(f,0); V=(V/N*2-1)*B; m=trimesh.Trimesh(V,F,process=False); m=max(m.split(only_watertight=False),key=lambda q:len(q.faces)); m.export(n+'-solid.ply'); print(m.bounds,lo,hi,len(m.faces))
