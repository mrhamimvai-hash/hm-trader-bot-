r_=load('t-auto'); W_=[Pic(even(swatch(r_,i),70) if i!=1 else swatch(r_,i)[:380]) for i in range(8)]; rr=load('t-rick'); CH=Pic(even(swatch(rr,1))); RB=Pic(even(swatch(rr,6))); IR=Pic(even(swatch(rr,2)))
sharp=lambda n:Pic(cv2.addWeighted(load(n),1.45,cv2.GaussianBlur(load(n),(0,0),1.6),-.45,0)); fr,si,ba=sharp('auto-front'),sharp('auto-side'),sharp('auto-back')
sm=np.zeros(si.L[0].shape[:2],np.uint8); cv2.ellipse(sm,(330,575),(40,64),0,0,360,1,-1); si=Pic(cv2.inpaint(si.L[0].astype(np.uint8),sm,7,cv2.INPAINT_TELEA)) # the lamp is a solid of its own
blue=si.L[0][720:860,860:1060].mean((0,1)); W_[0]=Pic(np.clip(W_[0].L[0]*.55*blue.mean()/W_[0].L[0].mean()+.45*blue+(W_[0].L[0]-W_[0].L[0].mean((0,1)))*.45,0,255)); bb=ba.L[0][700:800,850:1200].mean((0,1)); ba=Pic(np.clip(ba.L[0],0,255)); BK=blue-bb; print('blue',blue,bb)
B=lambda pic,s,j,turn=0:boxed(pic,P[j],N[j],s,turn)
sidepx=lambda q:(1000+q[:,2]*640,1095-q[:,1]*640); frontpx=lambda q:(1024+q[:,0]*663,1113-q[:,1]*663); backpx=lambda q:(1024+q[:,0]*708,1110-q[:,1]*664)
def lay(j,pic,px,q,d): i=np.where(j)[0]; x,y=px(q); return pic.at(x,y,d/DENS)
j=sel('bodypl','roof'); col[j]=B(W_[0],.8,j)*.95; j=sel('chrome'); col[j]=np.clip(B(CH,.4,j)*1.25+20,0,255); j=sel('under'); col[j]=B(W_[7],.5,j)*.75; j=sel('iron'); col[j]=B(IR,.4,j)*.7; j=sel('plastic'); col[j]=B(W_[6],.4,j)*.62; j=sel('rubber'); col[j]=B(W_[6],.3,j)*.42; j=sel('dseat'); col[j]=B(W_[6],.4,j)*.55
j=sel('seat'); col[j]=B(W_[2],.75,j)*.95; j=sel('check'); col[j]=B(W_[3],.34,j)*.92; j=sel('sill'); col[j]=lay(j,si,sidepx,P[j],640); j=sel('lining'); col[j]=B(W_[5],.9,j)*.6; j=sel('pipe'); col[j]=B(W_[0],.6,j)*.8
j=sel('roof'); q=P[j]; col[j]=B(W_[4],1.1,j)*np.array([.98,.86,.80]); side=smooth(np.abs(N[j][:,0]),.35,.7)[:,None]; s_=si.at(1000+q[:,2]*640,np.clip(1095-q[:,1]*640,44,97),640/DENS); col[j]=col[j]*(1-side)+s_*side
# the front: photograph from ahead, and on the cheeks the photograph from the side
j=sel('front'); q=P[j]; n=N[j]; inner=(n[:,0]*q[:,0]*3+n[:,2]*(q[:,2]+.72)-.0)<-.02; qf=q.copy(); ax=np.abs(q[:,0]); qf[:,0]=np.sign(q[:,0])*np.where(ax<.35,ax,.35+(ax-.35)*.60); fm=np.zeros(fr.L[0].shape[:2],np.uint8); [cv2.circle(fm,(x_,552),62,1,-1) for x_ in (804,1240)]; f=lay(j,Pic(cv2.inpaint(fr.L[0].astype(np.uint8),fm,7,cv2.INPAINT_TELEA)),frontpx,qf,663); q2=q.copy(); s_=lay(j,si,sidepx,q2,640); w=smooth(np.abs(n[:,0])-np.maximum(-n[:,2],0),.45,.8)[:,None]*(1-smooth(q[:,1],.98,1.04))[:,None]; c=f*(1-w)+s_*w; pil=(smooth(q[:,1],.97,1.03)*smooth(np.abs(n[:,0]),.35,.6))[:,None]; c=c*(1-pil)+B(W_[0],.8,j)*.95*pil; base=B(W_[0],.8,j)*.62; bad=(np.abs(n[:,1])>.8)|inner; col[j]=np.where(bad[:,None],base,c)
for nm in ('ring','lamp'):
    j=sel(nm); q=P[j]; qx=np.where(q[:,0]>0,(q[:,0]-.330)*1.0+(1246-1024)/663,(q[:,0]+.330)*1.0+(806-1024)/663); rad=(.0745/.0735) ; y=q[:,1]; col[j]=fr.at(1024+qx*663,561-(y-(1113-562)/663)*663,663/DENS)
j=sel('side1'); q=P[j]; n=N[j]; s_=lay(j,si,sidepx,q,640); col[j]=np.where((np.abs(n[:,0])>.6)[:,None],s_,B(W_[0],.8,j)*.85)
j=sel('bodyside'); q=P[j]; n=N[j]; s_=lay(j,si,sidepx,q,640); col[j]=np.where((np.abs(n[:,0])>.35)[:,None],s_,B(W_[0],.8,j)*.8)
j=sel('rear'); i=np.where(j)[0]; q=P[i]; n=N[i]; px=1024+q[:,0]*713; py=632+(.730-q[:,1])*615; hid=(py>764)&(py<878)&(np.abs(px-1024)>232); px=np.where(hid,1024+(px-1024)*.55,px); c=ba.at(px,py,664/DENS); bl=smooth(c[:,0]-c[:,2],20,70)[:,None]; c=c+BK*bl; col[i]=np.where((n[:,2]>.5)[:,None],c,B(W_[0],.8,j)*.95)
i=np.where(sel('tail'))[0]; q=P[i]; sd=np.sign(q[:,0]); z0=(1095-757)/640; py=759-(q[:,1]-z0)/.092*60; px=1024+sd*312+(q[:,0]-sd*.440)*690; c=ba.at(px,py,664/DENS); col[i]=c; gry=c[:,2]<c[:,0]+40; col[i[gry]]=np.where((q[:,1]<z0-.01)[gry][:,None],[30,110,215.],[40,25,170.])
j=sel('tyre'); r=np.hypot(P[j][:,1],P[j][:,2]); an=np.arctan2(P[j][:,1],P[j][:,2]); x=P[j][:,0]; R0=np.where(G[j]==list(D[0]['grps']).index('wheel'),.238,.234); zz=np.abs(((an*30/np.pi+np.abs(x)*30)%1)-.5)*.004; tr=(r>R0-.016)&((np.abs(x-zz*2)<.0022)|(np.abs(np.abs(x)-.024-zz*2)<.0022)|((np.abs(x)>.036)&((an*34/np.pi)%1<.2))); col[j]=B(RB,.5,j)*.60*(1-.6*tr)[:,None]
j=sel('disc'); q=P[j]; back_=G[j]==list(D[0]['grps']).index('wheel'); c1=si.at(1668+q[:,2]*640*1.02,945-q[:,1]*640*1.02,640/DENS); c2=si.at(1668+q[:,2]*640*1.02,945-q[:,1]*640*1.02,640/DENS); col[j]=np.clip(np.where(back_[:,None],c1,c2)*1.5+18,0,255)
FINISH=dict(bodypl=(.34,.1),front=(.34,.1),side1=(.34,.1),bodyside=(.34,.1),rear=(.34,.1),tail=(.12,0),ring=(.2,.8),lamp=(.10,.0),chrome=(.22,.92),under=(.8,.2),iron=(.6,.4),plastic=(.6,0),rubber=(.75,0),tyre=(.88,0),dseat=(.5,0),seat=(.42,0),check=(.45,.55),sill=(.5,.3),lining=(.75,0),roof=(.55,0),pipe=(.4,.1),disc=(.42,.25))
TALL=(1.02,1.16) # what stands above this height is stretched so much
INFO=dict(kind='auto',wheels=[['wheelf',0,.234,-1.2156,1],['wheel',.462,.238,1.0438,0],['wheel',-.462,.238,1.0438,0]],steer=[[0,.5625,-1.0656],[0,.5,.14]],seat=[0,.73,-.43],floor=.40,places=[[-.27,.83,.78,.40,.36],[.27,.83,.78,.40,.36],[-.33,.815,-.15,.40,-.50],[.33,.815,-.15,.40,-.50]],bars=[.25,1.03,-.77],box=[.6,.88,1.6])
GN=[str(x) for x in D[0]['grps']]; WHEELS=[GN.index(x) for x in ('wheelf','wheel')]
def PUT(P_,F_,G_):
    o=P_.copy(); v=np.zeros(len(P_),int); v[F_.ravel()]=np.repeat(G_,3)
    for n,w in (('wheelf',(0,.234,-1.2156)),('wheel',(.462,.238,1.0438))): o[v==GN.index(n)]+=w
    return o
def PLACE(d): return trimesh.Trimesh(PUT(d['P'],d['F'],d['G']),d['F'][d['go']],process=False)
DUSTY=lambda M:np.where(sel('front','side1','bodyside','rear','chrome','tail','lamp','ring'),.45,1.)
