# side picture + thickness -> a closed, mirrored solid; the picture is laid on from the side
import sys,numpy as np,cv2,struct,json,trimesh,fast_simplification as fs
from skimage import measure
from scipy.ndimage import gaussian_filter as G3
from PIL import Image
K=2048/900
# name: length mm, picture offset in the overview, thickest default, grip point, regions (x0,x1,y0,y1, half thickness, rounding) in overview pixels; later ones win
G={'ak':(870,(4,4),9,[(222,392,130,222,19,14),(345,670,120,160,13,9),(345,670,150,236,15.5,3),(350,516,213,412,12.5,3),(516,590,222,266,4.5,2),(586,675,223,345,14.5,9),(667,902,172,306,19,13),(845,870,295,320,3,2),(30,72,118,170,7,3)]),
'm14':(1118,(912,4),9,[(1104,1812,184,335,21,15),(1370,1566,168,222,16,5),(1376,1460,250,366,13,3),(1458,1562,262,295,5,2),(1740,1765,322,346,3,2),(968,996,170,200,6,3)]),
'mp40':(833,(4,518),12,[(192,626,606,662,19,18),(355,626,655,735,16.5,5),(588,656,625,716,19,5),(266,360,660,740,17,4),(270,328,736,970,12.5,3),(486,562,714,768,4.5,2),(560,658,712,856,15,9),(656,872,650,770,6,3),(870,902,636,796,15,4),(24,54,585,624,8,3)]),
'mp5':(690,(912,518),11,[(1002,1222,630,702,23,20),(1208,1548,612,692,18,8),(1216,1482,690,752,14.5,3),(1300,1392,750,806,4.5,2),(1385,1508,738,892,15,9),(1138,1302,728,968,12.5,3),(1540,1762,645,692,15,5),(1750,1812,632,820,17,5),(974,1012,582,668,9,3),(1418,1472,588,622,9,4)]),
'ump':(690,(4,1032),10,[(60,578,1130,1268,20,5),(232,350,1270,1508,13.5,3),(268,366,1212,1280,18,4),(380,488,1262,1324,4.5,2),(478,598,1236,1418,16,9),(574,902,1130,1320,14,4),(70,108,1096,1140,8,3),(494,562,1096,1136,9,4)]),
'skorp':(522,(4,4),4,[(8,68,115,160,9,9),(64,522,98,212,16.5,4),(110,452,80,100,8,3),(138,274,196,436,11,3),(288,390,208,280,4,2),(386,542,206,418,16,10),(495,520,85,190,10,3)]),
'm10':(1010,(912,4),12,[(1068,1312,194,258,21,14),(1304,1542,178,262,18,5),(1312,1500,166,186,10,2),(1430,1522,245,292,5,2),(1504,1610,248,364,15,9),(1535,1614,190,250,16,8),(1608,1812,190,320,18,5),(1748,1780,318,346,4,2),(954,994,156,190,8,3),(1448,1506,150,186,9,4)])}
LEN={'m4':838,'m7':926,'m1887':832,'m590':992}
def rnddt(d,t,b): b=min(b,t); e=np.clip(d,0,b); return t-b+np.sqrt(np.maximum(0,b*b-(b-e)**2))
def thick(name):
    im=np.array(Image.open(f'gun/pic/{name}.png').convert('RGBA')); a=im[...,3]>127
    n,l,st,_=cv2.connectedComponentsWithStats(cv2.dilate(a.astype(np.uint8),np.ones((9,9)))); k=1+np.argmax(st[1:,4]); a&=l==k; ys,xs=np.where(a); x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
    if name in LEN:
        h=np.load(f'gun/pic/{name}-h.npy')*1000; h[~a]=0; s=LEN[name]/(x1-x0); return im,a,h,s,(x0,x1,y0,y1)
    L,(ox,oy),cap,R=G[name]; s=L/(x1-x0); D=cv2.distanceTransform(cv2.copyMakeBorder(a.astype(np.uint8),1,1,1,1,cv2.BORDER_CONSTANT),cv2.DIST_L2,5)[1:-1,1:-1]*s
    h=rnddt(D,cap,cap); h=np.minimum(h,np.sqrt(np.maximum(0,D*2*np.maximum(D,1)))+1.2)
    for r in R:
        X0,X1=[int((v-ox)*K) for v in r[:2]]; Y0,Y1=[int((v-oy)*K) for v in r[2:4]]; X0,Y0=max(X0,0),max(Y0,0); m=np.zeros(a.shape,np.uint8); m[Y0:Y1,X0:X1]=1; h=np.where(m>0,rnddt(D,r[4],r[5]),h)
    h=cv2.GaussianBlur(h.astype(np.float32),(0,0),1.6/s)
    g=cv2.cvtColor(im[...,:3],cv2.COLOR_RGB2GRAY).astype(np.float32)/255; m=a.astype(np.float32); f=lambda q:cv2.GaussianBlur(q*m,(0,0),2.6/s)/(cv2.GaussianBlur(m,(0,0),2.6/s)+1e-3); rel=np.clip(cv2.GaussianBlur(g,(0,0),.5/s)-f(g),-.12,.12)*9        # light parts of the picture stand out a little
    h=np.where(a,np.maximum(.8,np.minimum(h,h+rel)),0); return im,a,h,s,(x0,x1,y0,y1)
def solid(name):
    im,a,h,s,b=thick(name); big,size=mesh(a,h,s,b,1.7,1.0,5600); far,_=mesh(a,h,s,b,2.6,1.6,1500); return im,[big,far],size,b
def mesh(a,h,s,b,cell,soft,tris):
    x0,x1,y0,y1=b; m=a.astype(np.float32); h=np.where(a,cv2.GaussianBlur(h.astype(np.float32),(0,0),soft/s)/(cv2.GaussianBlur(m,(0,0),soft/s)+1e-3),0); c=cell/s; W=int(np.ceil((x1-x0)/c)); H=int(np.ceil((y1-y0)/c)); crop=lambda q:q[y0:y1,x0:x1]
    A=cv2.resize(crop(a).astype(np.float32),(W,H),interpolation=cv2.INTER_AREA); hh=cv2.resize(crop(h).astype(np.float32),(W,H),interpolation=cv2.INTER_AREA)/np.maximum(A,.2)
    A=np.pad(A,2); hh=np.pad(hh,2); dz=.95*cell/1.15; nz=int(27/dz); Z=np.arange(-nz,nz+1)*dz; vol=np.minimum((hh[None]-np.abs(Z)[:,None,None]),(A-.32)[None]*2*cell*1.5)
    vol=G3(vol,.75); V,F,_,_=measure.marching_cubes(vol,0); V=np.stack([(V[:,2]-1.5)*cell,H*cell-(V[:,1]-1.5)*cell,(V[:,0]-nz)*dz],1)
    v,f=V.astype(np.float32),F.astype(np.int32)
    for _ in range(14):
        if len(f)<=tris*1.05: break
        t=max(tris,len(f)*(.35 if len(f)>40000 else .62)); v,f=fs.simplify(v,f,target_reduction=1-t/len(f),agg=6); q=trimesh.Trimesh(v,f,process=True); v,f=np.array(q.vertices,np.float32),np.array(q.faces,np.int32)
    q=trimesh.Trimesh(v,f); c=q.split(only_watertight=False); q=trimesh.util.concatenate([k for k in c if len(k.faces)>30]); v,f=q.vertices,q.faces
    q=trimesh.Trimesh(v,f,process=True); q.fix_normals(); return q,(W*cell,H*cell)
if __name__=='__main__':
    name=sys.argv[1]; im,ms,(L,Hh),(x0,x1,y0,y1)=solid(name); im=im.copy(); a=im[...,3]>200; f=cv2.dilate(a.astype(np.uint8),None); rgb=im[...,:3].astype(np.float32)
    e=cv2.erode(a.astype(np.uint8),None,iterations=2)>0; w=e.astype(np.float32); o=np.where(e[...,None],rgb,0)       # colour bled outwards over the soft edge
    acc,ww=o.copy(),w.copy()
    for sg in (2,5,14): b=cv2.GaussianBlur(o,(0,0),sg)/(cv2.GaussianBlur(w,(0,0),sg)[...,None]+1e-4); k=(ww<.5)&(cv2.GaussianBlur(w,(0,0),sg)>.01); acc[k]=b[k]; ww[k]=1
    t=acc[y0:y1,x0:x1]; TW=1536; TH=int(round(TW*(y1-y0)/(x1-x0))); t=cv2.resize(t,(TW,TH),interpolation=cv2.INTER_AREA); Image.fromarray(np.clip(t,0,255).astype(np.uint8)).save(f'gun/out/{name}.webp',quality=86,method=6)
    d=b''; head=[]
    for m in ms:
        nn=m.vertex_normals; uv=m.vertices[:,:2]-nn[:,:2]*(1-np.abs(nn[:,2:3]))*3.2; uv=np.clip(np.round(uv/[L,Hh]*65535),0,65535).astype('<u2'); v=np.round((m.vertices-[L/2,Hh/2,0])*50).astype('<i2'); n=np.round(m.vertex_normals*127).astype('i1'); n=np.pad(n,((0,0),(0,1))); fz=m.faces.astype('<u2'); head.append((len(v),len(fz))); d+=np.pad(v,((0,0),(0,1))).tobytes()+n.tobytes()+uv.tobytes()+fz.tobytes()+(b'\0\0' if len(fz)%2 else b'')
    open(f'gun/out/{name}.bin','wb').write(struct.pack('<2f4I',L,Hh,*head[0],*head[1])+d); print(name,L,Hh,head,len(d))
