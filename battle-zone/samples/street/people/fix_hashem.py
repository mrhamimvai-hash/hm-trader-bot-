# the flanks of the panjabi, where the hand hung before them; the end of the sleeve; the shins
rb=col[:,2]/np.maximum(col[:,0],1); y=FQ[:,1]; lum=col.mean(1); ca_=isarm(hitP,N=hitN); white=(rb>1.32)|(lum<178)
mend((ca_<=0)&(np.abs(hitN[:,0])>.2)&(y>560)&(y<1420),white); mend((ca_<=0)&(y>1480)&(y<1790),(rb>1.32)|(lum<150)); mend((ca_>0)&(y>800)&(y<992),white); mend((ca_>0)&(y>1012),(rb<1.28)&(lum>120))
