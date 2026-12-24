import json,subprocess,concurrent.futures as F,os
B='/tmp/claude-0/s/869700923247/scratchpad/ph/';D=B+'api/'
UA=['-A','asset-fetch/1.0']
jobs=[]
def files(n):
    r=subprocess.run(['curl','-s','-m','30',*UA,'https://api.polyhaven.com/files/'+n],capture_output=True).stdout
    return json.loads(r or b'{}')
T='white_plaster_rough_01 painted_plaster_wall blue_plaster_weathered beige_wall_001 plastered_wall_04 concrete_wall_007 worn_shutter park_dirt brown_mud_leaves_01 leafy_grass sparse_grass forest_ground_04 damp_sand coast_sand_01 palm_bark jolcham_oak_bark_01'.split()
os.makedirs(B+'tex',exist_ok=True);os.makedirs(B+'mt',exist_ok=True)
with F.ThreadPoolExecutor(8) as ex:
    for n,j in zip(T,ex.map(files,T)):
        for k,s in(('Diffuse','d'),('nor_gl','n')):
            q=j.get(k,{}).get('1k',{}).get('jpg')
            if q: jobs.append((q['url'],B+f'tex/{n}_{s}.jpg'))
            else: print('no',n,k,list(j)[:12])
    for n in ['tree_small_02','jacaranda_tree','island_tree_01','island_tree_02','searsia_lucida','pachira_aquatica_01','shrub_01','shrub_02','shrub_04','fern_02']:
        j=json.load(open(D+'f_'+n+'.json'))
        inc=j['gltf']['1k']['gltf']['include']
        print(n,[k for k in j if k not in('blend','gltf','fbx','usd')][:14])
        for p,v in inc.items():
            if p.endswith(('.jpg','.png')) and 'diff' in p: jobs.append((v['url'],B+'mt/'+os.path.basename(p)))
        for k,v in j.items():
            if 'alpha' in k.lower() or 'opacity' in k.lower() or 'mask' in k.lower():
                q=v.get('1k',{}); q=q.get('png') or q.get('jpg'); 
                if q: jobs.append((q['url'],B+'mt/'+os.path.basename(q['url'])))
    h=files('kloofendal_48d_partly_cloudy_puresky')['hdri']['2k']['hdr'];jobs.append((h['url'],B+'sky.hdr'))
    def dl(a): return subprocess.run(['curl','-s','-f','-m','60',*UA,a[0],'-o',a[1]]).returncode
    print(len(jobs),'bad',sum(map(bool,ex.map(dl,jobs))))
