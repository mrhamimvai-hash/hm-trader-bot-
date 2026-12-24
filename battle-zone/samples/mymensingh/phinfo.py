import json,subprocess,concurrent.futures as F
D='/tmp/claude-0/s/869700923247/scratchpad/ph/api/'
M=['tree_small_02','jacaranda_tree','island_tree_01','island_tree_02','island_tree_03','searsia_lucida','searsia_burchellii','pachira_aquatica_01','shrub_01','shrub_02','shrub_03','shrub_04','fern_02','grass_medium_01','grass_bermuda_01','street_lamp_01','wild_rooibos_bush','nettle_plant']
a=json.load(open(D+'models.json'))
def g(n):
    j=json.loads(subprocess.run(['curl','-s','-m','30','-A','asset-fetch/1.0','https://api.polyhaven.com/files/'+n],capture_output=True).stdout or b'{}'); json.dump(j,open(D+'f_'+n+'.json','w'))
    q=j.get('gltf',{}).get('1k',{}).get('gltf',{}); return n,a.get(n,{}).get('polycount'),a.get(n,{}).get('dimensions'),round((q.get('size',0)+sum(v['size'] for v in q.get('include',{}).values()))/1e6,1)
for r in F.ThreadPoolExecutor(6).map(g,M): print(*r)
