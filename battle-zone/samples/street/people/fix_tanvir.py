# temples: his hair comes down lower than the solid shape says; the hair above the ear goes on forward
q=P['front'].at(hitP); hz=(1-smooth(q[:,1],150,176))*np.maximum(1-smooth(q[:,0],488,502),smooth(q[:,0],644,658))*(hitP[:,1]>H['Head'][1]); lum=col.mean(1); hz*=smooth(lum,44,66); j=np.where(hz>.01)[0]; ph=P['side']; p_=ph.at(hitP[j]).astype(np.float32); p_[:,0]=600+np.abs((p_[:,0]-p_[:,0].min())%140-70); p_[:,1]=np.clip(116+np.abs(p_[:,1]-116),116,166)
got=np.concatenate([cv2.remap(ph.rgb,z[:,:1],z[:,1:],cv2.INTER_LINEAR).reshape(-1,3) for z in np.array_split(p_,len(p_)//20000+1)]); col[j]=col[j]*(1-hz[j,None])+got*hz[j,None]
# hands left their colour on shirt and jeans
rb=col[:,2]/np.maximum(col[:,0],1); y=FQ[:,1]; mend(flank&(y>620)&(y<1040),(rb>1.02)|(col.mean(1)>165)|((col.mean(1)>118)&(col[:,1]-col[:,2]<16)&(np.abs(hitN[:,0])>.5))|(col[:,1]<col[:,0]*.93)); mend((isarm(hitP,N=hitN)<=0)&(y>1075)&(y<1420),rb>.72)
