import rdata, warnings, numpy as np, scipy.sparse as sp, pandas as pd, sys
warnings.filterwarnings('ignore')
f=sys.argv[1]
o=rdata.read_rds(f)
md=getattr(o,'meta.data'); print(f, 'meta',md.shape); print(md.columns.tolist()); print(md.head(2).to_string()[:900])
r=o.assays['RNA']; c=r.counts; print(type(c).__name__, list(vars(c).keys()) if hasattr(c,'__dict__') else '')
print('Dim',list(c.Dim)); dn=c.Dimnames; print(len(dn[0]),len(dn[1]),list(dn[0][:3]),list(dn[1][:2]))
print('reductions',list(o.reductions.keys()))
for k,v in o.reductions.items(): print(k, [ (kk,getattr(vv,'shape','')) for kk,vv in vars(v).items()][:5])
M=sp.csc_matrix((np.asarray(c.x,dtype=np.float32),np.asarray(c.i),np.asarray(c.p)),shape=list(c.Dim))
for k,v in o.reductions.items():
    pd.DataFrame(np.asarray(v.__dict__['cell.embeddings'])).to_csv(f+'.'+k+'.csv',index=False)
sp.save_npz(f+'.counts.npz',M); pd.Series(list(dn[0])).to_csv(f+'.genes.csv',index=False); pd.Series(list(dn[1])).to_csv(f+'.cells.csv',index=False); md.to_csv(f+'.meta.csv')
