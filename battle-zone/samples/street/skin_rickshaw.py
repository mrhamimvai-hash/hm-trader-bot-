r_=load('t-rick'); W_=[Pic(even(swatch(r_,i)) if i!=3 else calm(swatch(r_,i),1.35)) for i in range(8)]; tin=Pic(load('t-tin')); hood=Pic(calm(load('t-hood'),1.12)); bk=Pic(cv2.convertScaleAbs(cv2.addWeighted(load('rick-back'),1.5,cv2.GaussianBlur(load('rick-back'),(0,0),1.6),-.5,0)))
B=lambda i,s,j,turn=0:boxed(W_[i],P[j],N[j],s,turn)
j=sel('black'); col[j]=B(0,.42,j); j=sel('chrome'); col[j]=np.clip(B(1,.4,j)*1.25+18,0,255); j=sel('spoke'); col[j]=B(1,.2,j)*.72; j=sel('iron'); col[j]=B(2,.4,j)*.72
j=sel('tyre'); r=np.hypot(P[j][:,1],P[j][:,2]); an=np.arctan2(P[j][:,1],P[j][:,2]); tr=smooth(r,.346,.351)*((an*46/np.pi%1<.24)|(np.abs(P[j][:,0])<.0022)|(np.abs(np.abs(P[j][:,0])-.007)<.0014)); col[j]=B(6,.5,j)*.62*(1-.55*tr)[:,None]; j=sel('rubber'); col[j]=B(6,.3,j)*.42
j=sel('saddle'); col[j]=grey(B(4,.3,j),(98,55,33)); j=sel('wood'); col[j]=B(5,.42,j)*.62*np.array([.82,.95,1.05]); j=sel('vinyl'); col[j]=B(4,.55,j)*.8; j=sel('quilt'); col[j]=B(3,.30,j)*.86; j=sel('lining'); col[j]=B(4,.7,j)*.5
j=sel('bamboo'); q=P[j]; col[j]=W_[7].at(165+60*(N[j][:,0]*.3+.5+N[j][:,1]*.15),(np.abs(q[:,0])*1.4+q[:,1]*1.6+q[:,2]*.6)*900%540,900/DENS); low_=q[:,1]<1.10; c=B(0,.3,j); w=(low_*smooth(noise(q,38),.35,.5))[:,None]*.75; col[j]=col[j]*(1-w)+grey(c,(196,186,166))*w*(.7+.3*noise(q,90)[:,None])
band=lambda y0,y1,u,v,k:tin.at(8+np.abs((u*k/2032)%2-1)*2032,y0+np.clip(v,0,1)*(y1-y0),k/DENS)
j=sel('mudr'); q=P[j]; a=np.arctan2(q[:,1]-.355,-(q[:,2]-.75)); f=np.where(q[:,0]>0,(q[:,0]-.495),-(q[:,0]+.495)); up=(N[j][:,1]*(q[:,1]-.355)+N[j][:,2]*(q[:,2]-.75))>0; col[j]=band(512,768,a*.392+.35,(f+.085)/.17,1560); i_=np.where(j)[0][~up]; col[i_]=boxed(W_[2],P[i_],N[i_],.5)*.6
j=sel('mudf'); q=P[j]; a=np.arctan2(q[:,1]-.355,-(q[:,2]+1.02)); up=(N[j][:,1]*(q[:,1]-.355)+N[j][:,2]*(q[:,2]+1.02))>0; col[j]=band(1072,1146,a*.383,(q[:,0]+.036)/.072,1000)*1.1; i_=np.where(j)[0][~up]; col[i_]=boxed(W_[2],P[i_],N[i_],.5)*.6
j=sel('sidep'); q=P[j]; z=q[:,1]; two=z>.70; col[j]=np.where(two[:,None],band(514,768,q[:,2]+.31,(1.0-z)/.285,1000),band(514,768,q[:,2]+.1,(.70-z)/.235,1180)); i_=np.where(j)[0][np.abs(N[j][:,0])<.75]; col[i_]=band(1090,1146,P[i_][:,2],np.abs(P[i_][:,0]*40%2-1),900)*.9
j=sel('strip'); q=P[j]; col[j]=band(800,1080,q[:,2],(.4875-q[:,1])/.075,2900)
j=sel('birds'); q=P[j]; col[j]=tin.at(1024+q[:,0]/.375*690,8+(.765-q[:,1])/.27*486,1840/DENS)
j=sel('bump'); q=P[j]; col[j]=bk.at(1026+q[:,0]*688,664+(.6075-q[:,1])/.105*74,700/DENS); i_=np.where(j)[0][N[j][:,2]<.7]; col[i_]=boxed(W_[5],P[i_],N[i_],.42)*.7
j=sel('back'); q=P[j]; col[j]=bk.at(1026+q[:,0]/.385*262,352+(1.10-q[:,1])/.50*306,690/DENS); i_=np.where(j)[0][N[j][:,2]<.7]; col[i_]=boxed(W_[2],P[i_],N[i_],.42)*.7
j=sel('hood'); u=U[j]; col[j]=hood.at(34+u[:,0]*1980,66+u[:,1]*998,1300/DENS)*.92; j=sel('hoodb'); q=P[j]; col[j]=bk.at(1026+q[:,0]*690,18+(1.62-q[:,1])/.51*250,690/DENS)*.92
j=sel('trim'); u=U[j]; col[j]=hood.at(140+(u[:,0])*94.2,1070+u[:,1]*72,1500/DENS)
FINISH=dict(black=(.36,.0),chrome=(.27,.85),spoke=(.4,.7),iron=(.66,.35),tyre=(.88,0),rubber=(.7,0),saddle=(.45,0),wood=(.85,0),vinyl=(.40,0),quilt=(.40,0),lining=(.6,0),bamboo=(.45,0),mudr=(.42,0),mudf=(.45,0),sidep=(.42,0),strip=(.5,0),birds=(.42,0),bump=(.6,0),back=(.38,0),hood=(.62,0),hoodb=(.62,0),trim=(.42,0))
TALL=(1.0,1.13)
INFO=dict(kind='rickshaw',wheels=[['wheelf',0,.355,-1.02,1],['wheel',.495,.355,.75,0],['wheel',-.495,.355,.75,0]],steer=[[0,.90,-.745],[0,.545,.213]],crank=[0,.315,-.32],pedals=[[.095,-.165],[-.095,.165]],pedal_r=.165,seat=[0,.985,-.13],places=[[-.19,.85,.46,.50,.06],[.19,.85,.46,.50,.06]],bars=[.284,1.034,-.45],box=[.58,.90,1.44])
WHEELS=[list(D[0]['grps']).index(x) for x in ('wheelf','wheel')]; GN=[str(x) for x in D[0]['grps']]
def PUT(P_,F_,G_): # parts that turn, moved to their places for the daylight
    o=P_.copy(); v=np.zeros(len(P_),int); v[F_.ravel()]=np.repeat(G_,3)
    for n,w in (('wheelf',(0,.355,-1.02)),('wheel',(.495,.355,.75)),('crank',(0,.315,-.32)),('pedal',(.095,.15,-.32))): o[v==GN.index(n)]+=w
    return o
def PLACE(d): return trimesh.Trimesh(PUT(d['P'],d['F'],d['G']),d['F'][d['go']],process=False)
DUSTY=lambda M:np.where(sel('hood','hoodb','back','birds','chrome','trim'),.45,1.)
