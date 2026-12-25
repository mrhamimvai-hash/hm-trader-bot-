# cloth that hangs below the waist: it goes with both thighs, less at the top and more at the hem, and only half with the shin where it covers the knee
hy=H['UpperLegL'][1]; hem=P['front'].back((600,MAN['coat']))[0][1]; ky_=E['UpperLegL'][1]; st=lambda a,x,y:np.clip((a-x)/(y-x),0,1)**2*(3-2*np.clip((a-x)/(y-x),0,1))
on=st(V[:,1],hem-.05,hem+.015)*(cl<=0); down=st(hy+.05-V[:,1],0,.30)*.90; lr=st(V[:,0]-cx,-.13,.13); shin=st(ky_+.05-V[:,1],0,.16)*.55; C=np.zeros_like(Wh); C[:,ix('Body')]=1-down
for q,w_ in (('L',lr),('R',1-lr)): C[:,ix('UpperLeg'+q)]=down*w_*(1-shin); C[:,ix('LowerLeg'+q)]=down*w_*shin
up_=st(V[:,1],hy-.02,hy+.12); on=(on*(1-up_))[:,None]; Wh=Wh*(1-on)+C*on; print('skirt',int((on>.5).sum()),'hem %.2f knee %.2f hip %.2f'%(hem,ky_,hy))
