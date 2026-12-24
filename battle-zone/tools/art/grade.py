from PIL import Image,ImageFilter
import numpy as np
def load(n):return np.asarray(Image.open(f'art/{n}.jpg').convert('RGB')).astype(np.float32)/255
def grade(a,warm=1.,dark=.0):
    h,w,_=a.shape;l=a.mean(2,keepdims=True)
    a=a**(1/1.12); a=a+(a-l)*.05
    a=a*(1+np.array([.12,.02,-.12])*warm); a=a+(1-l)*np.array([-.005,.008,.03])*warm
    y,x=np.mgrid[0:h,0:w];g=np.exp(-(((x-w*.72)/(w*.42))**2+((y-h*.12)/(h*.62))**2))[...,None]
    a=1-(1-np.clip(a,0,1))*(1-g*np.array([.42,.25,.08])*warm)
    v=1-np.clip(np.hypot((x/w-.5)*1.15,(y/h-.5)*1.05)-.42,0,1)[...,None]*1.25
    a=a*v; b=np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(w/90))).astype(np.float32)/255
    a=a+np.clip(b-.62,0,1)*.55; a=np.clip(a,0,1); return a*a*(3-2*a)*.45+a*.55
def out(a,f,q):
    Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f,quality=q,method=6)
P='public/ui/'
out(grade(load('stage'),.55),P+'stage.webp',82)
