# read the shape out of the saved latents: coarse everywhere, fine only near the skin
import sys,time,numpy as np,torch,trimesh
sys.path.insert(0,'tsg/code'); from triposg.models.autoencoders import TripoSGVAEModel; from skimage import measure
out,depth=sys.argv[1],int(sys.argv[2]); torch.set_num_threads(4); t=time.time(); B=1.005
v=TripoSGVAEModel.from_pretrained('tsg/w/vae',torch_dtype=torch.float32).eval(); z=torch.load(out+'.pt').to(torch.float32)
D=v.decoder
with torch.no_grad(),torch.autocast('cpu',dtype=torch.bfloat16):
  kv=v.post_quant(z)
  for q in D.blocks[:-1]: kv=q(kv)
print('latents',round(time.time()-t),flush=True)
def ask(ijk,n):
  r=[]; t1=time.time()
  with torch.no_grad(),torch.autocast('cpu',dtype=torch.bfloat16):
    for i in range(0,len(ijk),16384):
      p=torch.from_numpy((ijk[i:i+16384].astype(np.float32)/n*2-1)*B)[None]; q=D.proj_query(v.embedder(p)); r.append(-D.proj_out(D.norm_out(D.blocks[-1](q,encoder_hidden_states=kv)))[0,:,0].float().numpy())
      if i==0: print('16k in',round(time.time()-t1,2),flush=True)
  return np.concatenate(r)
n=64; g=np.stack(np.meshgrid(*[np.arange(n+1)]*3,indexing='ij'),-1).reshape(-1,3); f=ask(g,n).reshape(n+1,n+1,n+1); print('coarse',time.time()-t,(f>0).sum(),flush=True)
from scipy.ndimage import zoom,maximum_filter,minimum_filter
while n<2**depth:
  near=(maximum_filter(f,3)>0)&(minimum_filter(f,3)<=0); n*=2; up=np.empty((n+1,)*3,np.float32)
  ax=np.arange(n+1)/2; lo=np.floor(ax).astype(int); hi=np.minimum(lo+1,n//2); w=(ax-lo).astype(np.float32); u=f[lo]*(1-w[:,None,None])+f[hi]*w[:,None,None]; u=u[:,lo]*(1-w[None,:,None])+u[:,hi]*w[None,:,None]; up=u[:,:,lo]*(1-w)+u[:,:,hi]*w
  m=near[np.ix_(lo,lo,lo)]|near[np.ix_(hi,hi,hi)]; q=np.argwhere(m); print(n,len(q),round(time.time()-t),flush=True); up[m]=ask(q,n); f=up
np.save(out+'-f.npy',np.clip(f,-3,3).astype(np.float16))
V,F,_,_=measure.marching_cubes(f,0); V=(V/n*2-1)*B; m=trimesh.Trimesh(V,F,process=False); c=m.split(only_watertight=False); print('parts',len(c)); m=max(c,key=lambda q:len(q.faces)); m.export(out+'.ply'); print(m.bounds,len(m.faces),time.time()-t)
