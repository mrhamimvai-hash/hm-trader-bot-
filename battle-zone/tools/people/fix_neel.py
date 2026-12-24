# where the three photographs disagree: the black shoulders of the jacket, and wall between the hairs
B_,G_,R_=col.T; fp=P['front'].at(Q); xm=np.minimum(fp[:,0],MAN['sum']-fp[:,0]); blue=(B_>R_*1.45)&(B_>30); sy=H['UpperArmL'][1]; armw=Wh[hk.query(Q)[1]]; ua=armw[:,[ix('UpperArmL'),ix('UpperArmR'),ix('ShoulderL'),ix('ShoulderR')]].sum(1)
top_=(Nq[:,1]>.7)&(np.abs(hitN[:,2])<.5)&(Q[:,1]>sy-.03)&(Q[:,1]<sy+.115)&(np.abs(Q[:,0]-cx)>.115); cap=(np.abs(Nq[:,0])>.55)&(fp[:,1]>392)&(fp[:,1]<528)&(xm<355); m_=blue&(top_|cap)&(Q[:,1]<H['Neck'][1]+.02)
g_=(B_/150*.8+.2)[:,None]*np.array([36,35,34.]); col=np.where(m_[:,None],g_,col)
hx_=(Q[:,1]>H['Head'][1]+.06); mx_,mn_=col.max(1),col.min(1); wall=hx_&(mx_-mn_<34)&(mx_>88)&(hitN[:,2]<.4)&(fp[:,1]<150); col=np.where(wall[:,None],mx_[:,None]*np.array([.62,.33,.09]),col); print('shoulders',m_.sum(),'wall',wall.sum())
