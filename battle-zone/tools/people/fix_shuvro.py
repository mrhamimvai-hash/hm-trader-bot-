# the coat and trousers are white everywhere: marks of gloves and of shadows that a photograph left on them are taken out
fp=P['front'].at(Q); near_=Wh[hk.query(Q,workers=4)[1]]; arm_=near_[:,AB].sum(1)>.5; wr_y=(H['WristL'][1]+H['WristR'][1])/2; foot_y=max(H['FootL'][1],H['FootR'][1])
shirt=(fp[:,0]>500)&(fp[:,0]<664)&(fp[:,1]<856)&(hitN[:,2]>-.2); neck_=fp[:,1]<362; nv_=hk.query(Q,workers=4)[1]; hand_=arm_&(coat[nv_]<.2)&(Q[:,1]<wr_y+.035); shoe=fp[:,1]>1836; hit_=(coat[nv_]>.5); shirt&=~hit_; white=~(shirt|neck_|hand_|shoe)
L_=col.mean(1); low_=np.clip((178-L_)/60,0,1)[:,None]*white[:,None]; tone=np.clip(168+(L_-60)*.28,150,225)[:,None]*np.array([.985,1.,1.012]); col=col*(1-low_)+tone*low_
g_=col.mean(1,keepdims=True); col=np.where(white[:,None],g_*np.array([.985,1.,1.012])*.6+col*.4,col); print('cleaned',int((low_[:,0]>.3).sum()))
