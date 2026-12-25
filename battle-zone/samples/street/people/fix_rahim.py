# under the arm: the scarf's red and the dark of the skin do not belong on the blue shirt
rb=col[:,2]/np.maximum(col[:,0],1); y=FQ[:,1]; out=np.abs(FQ[:,0]-580); mend(flank&(np.abs(hitN[:,0])>.55)&(y>600)&(y<985)&(out>150),(rb>.9)|(col.mean(1)<62)); ca_=isarm(hitP,True,hitN); mend((np.abs(FQ[:,0]-580)>150)&(((ca_>0)&(y>560)&(y<668))|((ca_<=0)&(y>600)&(y<800)&(hitN[:,2]<.35))),(rb>.9)|(col.mean(1)<55))
mend(flank&(y>985)&(y<1100)&(out>90),(np.abs(hitN[:,0])>.6)&(y<1030)&(rb>.8))
