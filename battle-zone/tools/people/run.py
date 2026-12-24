import sys,time,numpy as np,torch,cv2,trimesh
sys.path.insert(0,'tsg/code'); from PIL import Image
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
img,out,steps,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); torch.set_num_threads(4); t=time.time()
im=np.array(Image.open(img).convert('RGBA')).astype(float); a=im[...,3:]/255; rgb=im[...,:3]*a+255*(1-a); ys,xs=np.where(a[...,0]>.5); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; h,w=y1-y0,x1-x0
if len(sys.argv)>5: y1=y0+int(h*float(sys.argv[5])); sub=a[y0:y1,:,0]>.5; xs=np.where(sub.any(0))[0]; x0,x1=xs.min(),xs.max()+1; h,w=y1-y0,x1-x0
s=max(h,w); S=int(s*1.2); c=np.full((S,S,3),255.); oy,ox=(S-h)//2,(S-w)//2; c[oy:oy+h,ox:ox+w]=rgb[y0:y1,x0:x1]; pic=Image.fromarray(c.astype(np.uint8)); pic.save(out+'-in.png')
from triposg.models.transformers import TripoSGDiTModel; from triposg.models.autoencoders import TripoSGVAEModel; from triposg.schedulers import RectifiedFlowScheduler; from transformers import Dinov2Model,BitImageProcessor
D=torch.bfloat16; p=TripoSGPipeline(vae=TripoSGVAEModel.from_pretrained('tsg/w/vae',torch_dtype=D),transformer=TripoSGDiTModel.from_pretrained('tsg/w/transformer',torch_dtype=D),scheduler=RectifiedFlowScheduler.from_pretrained('tsg/w/scheduler'),image_encoder_dinov2=Dinov2Model.from_pretrained('tsg/w/image_encoder_dinov2',torch_dtype=D),feature_extractor_dinov2=BitImageProcessor.from_pretrained('tsg/w/feature_extractor_dinov2')); print('loaded',time.time()-t,flush=True)
with torch.no_grad():
  g={}
  def cb(pipe,i,ts,k):
    print('step',i,round(time.time()-t),flush=True); g['l']=k['latents']; return k
  orig=p.vae.decode
  r=p(image=pic,generator=torch.Generator().manual_seed(seed),num_inference_steps=steps,guidance_scale=7.0,use_flash_decoder=False,dense_octree_depth=1,hierarchical_octree_depth=1,callback_on_step_end=cb) if False else None
  # stop before the decoder: the field is read in a separate step
  import triposg.pipelines.pipeline_triposg as M
  M.hierarchical_extract_geometry=lambda f,*q,**k:[(np.zeros((3,3)),np.array([[0,1,2]]))]
  p(image=pic,generator=torch.Generator().manual_seed(seed),num_inference_steps=steps,guidance_scale=7.0,use_flash_decoder=False,callback_on_step_end=cb)
  torch.save(g['l'],out+'.pt'); print('done',time.time()-t)
