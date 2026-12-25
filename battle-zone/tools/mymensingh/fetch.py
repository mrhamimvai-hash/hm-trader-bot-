"""python fetch.py THEME TYPE OUT W S E N [column,column..]   gets one part of the open Overture map into OUT.parquet"""
import sys,os,time,json,concurrent.futures as cf, pyarrow.parquet as pq, pyarrow.fs as fs, pyarrow as pa, pyarrow.compute as pc
from urllib.parse import urlparse
theme,typ,out=sys.argv[1:4]; X0,Y0,X1,Y1=map(float,sys.argv[4:8]); COLS=sys.argv[8].split(',') if len(sys.argv)>8 else None; R='overturemaps-us-west-2/release/2026-12-16.0'
fs_=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ['HTTPS_PROXY'],tls_ca_file_path='/root/.ccr/ca-bundle.crt',connect_timeout=20,request_timeout=60)
t=time.time(); files=[f.path for f in fs_.get_file_info(fs.FileSelector(f'{R}/theme={theme}/type={typ}'))]
def scan(p):
    for k in range(4):
        try:
            f=pq.ParquetFile(p,filesystem=fs_); md=f.metadata; names=[md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]; ix=[names.index('bbox.'+q) for q in('xmin','xmax','ymin','ymax')]; hit=[]
            for g in range(md.num_row_groups):
                s=[md.row_group(g).column(i).statistics for i in ix]
                if s[0].min<=X1 and s[1].max>=X0 and s[2].min<=Y1 and s[3].max>=Y0: hit.append(g)
            if not hit: return []
            r=[]
            for g in hit:
                T=f.read_row_group(g,columns=COLS and COLS+['bbox']); b=T['bbox'].combine_chunks(); m=pc.and_(pc.and_(pc.less_equal(b.field('xmin'),X1),pc.greater_equal(b.field('xmax'),X0)),pc.and_(pc.less_equal(b.field('ymin'),Y1),pc.greater_equal(b.field('ymax'),Y0))); r.append(T.filter(m).drop(['bbox']))
            return r
        except Exception as e: err=e; time.sleep(2)
    print('FAIL',p,repr(err)[:200]); return []
with cf.ThreadPoolExecutor(12) as ex: P=[t for r in ex.map(scan,files) for t in r]
T=pa.concat_tables(P,promote_options='permissive') if P else None; print(typ,len(files),'files',T and T.num_rows,round(time.time()-t),'s'); T and pq.write_table(T,out+'.parquet')
