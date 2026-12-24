import cv2,numpy as np,sys
LEG={'shuvro-front':([[(1250,365),(1500,345),(1842,334)],[(1300,520),(1400,490),(1550,455),(1842,426)]],[[(1300,655),(1400,672),(1550,705),(1842,742)],[(1250,800),(1500,828),(1842,846)]]),'shuvro-back':([[(1270,378),(1550,352),(1868,337)],[(1265,525),(1500,480),(1868,428)]],[[(1265,650),(1500,705),(1868,757)],[(1265,798),(1550,828),(1868,848)]]),'shuvro-side':([[(1275,505),(1480,555),(1836,563),(1874,576)],[(1275,692),(1550,715),(1874,693)]],)}
def trace(G,pts,sg):
  ys=np.arange(pts[0][0],pts[-1][0]); c=np.interp(ys,[q[0] for q in pts],[q[1] for q in pts]).round().astype(int); K=20; off=np.arange(-K,K+1); E=np.stack([sg*G[y,c[i]+off] for i,y in enumerate(ys)]); D=-E.copy(); B=np.zeros(D.shape,int)
  for i in range(1,len(ys)):
    sh=c[i]-c[i-1]; P=np.stack([np.roll(np.pad(D[i-1],8,constant_values=1e9),-(sh+d))[8:-8]+abs(d)*16 for d in (-1,0,1)]); B[i]=P.argmin(0)-1+sh; D[i]+=P.min(0)
  j=D[-1].argmin(); r=np.empty(len(ys),int)
  for i in range(len(ys)-1,-1,-1): r[i]=c[i]+off[j]; j=np.clip(j+B[i][j],0,2*K)
  return dict(zip(ys,r))
for n in sys.argv[1:]:
  im=cv2.imread(f'concept/{n}.jpg'); H,W=im.shape[:2]; L=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(float)
  y,x=np.mgrid[0:H,0:W]; X=x/W-.5; Y=y/H-.5; A=np.stack([X**i*Y**j for i in range(4) for j in range(6-i)],-1)
  bg=np.zeros((H,W),bool); bg[:,:130]=bg[:,-130:]=1; bg[:20]=1
  for it in range(4):
    C=np.stack([np.linalg.lstsq(A[bg][::7],L[bg][::7,k],rcond=None)[0] for k in range(3)],-1); d=np.linalg.norm((L-A@C)*[1,1.5,1.5],axis=-1); far=cv2.distanceTransform((d>7).astype(np.uint8)*0+(cv2.dilate((d>7).astype(np.uint8),np.ones((25,25)))==0).astype(np.uint8),cv2.DIST_L2,3); bg=(far>0)
  m=np.full((H,W),cv2.GC_PR_BGD,np.uint8); s=(d>9).astype(np.uint8); s=cv2.morphologyEx(s,cv2.MORPH_CLOSE,np.ones((7,7))); m[s>0]=cv2.GC_PR_FGD; m[cv2.erode(s,np.ones((15,15)))>0]=cv2.GC_FGD; m[cv2.dilate(s,np.ones((31,31)))==0]=cv2.GC_BGD
  low=y>H*(.74 if 'shuvro' in n else .8); bl=cv2.GaussianBlur(L,(0,0),1.2); lum=bl[...,0]*100/255; chroma=np.hypot(bl[...,1]-128,bl[...,2]-128); fg=(lum<46)|(chroma>12)|((lum>(84 if n.endswith('front') else 85.5))&('shuvro' in n)&(y<H*.925)); m[low]=np.where(fg[low],cv2.GC_FGD,cv2.GC_BGD)
  cv2.grabCut(im,m,None,np.zeros((1,65)),np.zeros((1,65)),3,cv2.GC_INIT_WITH_MASK); a=((m==1)|(m==3)).astype(np.uint8); o=cv2.morphologyEx(cv2.morphologyEx(a,cv2.MORPH_CLOSE,np.ones((9,9))),cv2.MORPH_OPEN,np.ones((5,5))); a[low]=o[low]
  k,lab,st,_=cv2.connectedComponentsWithStats(a); a=(lab==1+st[1:,4].argmax()).astype(np.uint8); k,lab,st,_=cv2.connectedComponentsWithStats(1-a)
  for i in range(1,k):
    if st[i,4]<1500: a[lab==i]=1
  if n in LEG:
    G=cv2.Sobel(cv2.GaussianBlur(L[...,0],(0,0),1.6),cv2.CV_64F,1,0); HEM={'front':1258,'back':1262,'side':1274}[n.split('-')[1]]; a[(y>HEM)]=0; LG=[[[(HEM-14,e[0][1])]+e for e in q] for q in LEG[n]]; dark=(bl[...,0]<105)&(y>1780); k,lab,st,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(dark.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((21,21))))
    for i in range(1,k):
      if st[i,4]>3000: a[lab==i]=1
    for lo,hi in LG:
      e,f=trace(G,lo,1),trace(G,hi,-1)
      for yy in e:
        if yy in f: a[yy,e[yy]:f[yy]]=1
  a=cv2.GaussianBlur(a*255.,(0,0),1.2); cv2.imwrite(f'concept/{n}-cut.png',np.dstack([im,a.astype(np.uint8)])); g=a[...,None]/255; cv2.imwrite(f'concept/{n}-chk.jpg',cv2.resize((im*g+np.array([200,40,200])*(1-g)).astype(np.uint8),(576,1024)))
a=np.hstack([cv2.imread(f'concept/{n}-chk.jpg') for n in sys.argv[1:]]); cv2.imwrite('concept/chk.jpg',a)
