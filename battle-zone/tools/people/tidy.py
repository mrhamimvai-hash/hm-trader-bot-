# hair that stands out before Neel's forehead is cut back to the line of the brow, inside the field itself; the photograph paints the strands on it
import numpy as np,trimesh; from skimage import measure; from scipy.ndimage import gaussian_filter
f=np.load('tsg/neel-f.npy').astype(np.float32); n=512; y1,H,xc=497.1,484.6,255.8; a,b=430,500; g=f[200:312,a:b,200:330]; X,Y,Z=[q.astype(np.float32) for q in np.indices(g.shape)]; X=np.abs(X+200-xc); t=(y1-Y-a)/H; Z+=200; st=lambda q,u,v:np.clip((q-u)/(v-u),0,1)**2*(3-2*np.clip((q-u)/(v-u),0,1))
dx=[0,9,17,22,27,32]; brow=np.interp(X,dx,[288.5,287,281,273.5,266,258]); eye=np.interp(X,dx,[288,283.5,276.5,262,254,250]); k=st(t,.080,.096); cap=brow*(1-k)+eye*k; cap+=9*(1-st(t,.022,.062))+60*st(t,.104,.112)+st(X,22,30)*4
g[:]=np.maximum(g,np.clip((Z-cap)*.4,-3,3)); g[:]=np.where((cap-Z<2.5)&(cap<300),gaussian_filter(g,.8),g)
V,F,_,_=measure.marching_cubes(f,0); m=trimesh.Trimesh((V/n*2-1)*1.005,F,process=False); m=max(m.split(only_watertight=False),key=lambda q:len(q.faces)); m.export('tsg/neel.ply'); print(len(m.faces))
