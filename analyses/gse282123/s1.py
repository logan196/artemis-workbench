import h5py,numpy as np,scipy.sparse as sp,gzip,pandas as pd,scanpy as sc,anndata as ad,pickle
runs=['Xenium_Dataset1_290_Rep1','Xenium_Dataset1_290_Rep2','Xenium_Dataset2_290_Rep1','Xenium_Dataset2_290_Rep2']
def load(r):
    f=h5py.File(f'{r}/cell_feature_matrix.h5','r');m=f['matrix']
    X=sp.csc_matrix((m['data'][:],m['indices'][:],m['indptr'][:]),shape=tuple(m['shape'][:])).T.tocsr()
    ft=m['features'];names=np.array([x.decode() for x in ft['name'][:]]);typ=np.array([x.decode() for x in ft['feature_type'][:]])
    k=typ=='Gene Expression';cells=pd.read_csv(f'{r}/cells.csv.gz')
    return X[:,k].astype(np.float32),names[k],cells
rng=np.random.default_rng(0);parts=[];qc=[]
for r in runs:
    X,g,c=load(r);tot=np.asarray(X.sum(1)).ravel();ng=np.asarray((X>0).sum(1)).ravel()
    keep=(tot>=15)&(ng>=5);qc.append((r,X.shape[0],int(keep.sum()),float(np.median(tot[keep])),float(np.median(ng[keep])),len(g)))
    idx=np.where(keep)[0];s=rng.choice(idx,25000,replace=False)
    a=ad.AnnData(X[s]);a.var_names=g;a.obs['run']=r;a.obs['i']=s;parts.append(a)
    print(qc[-1],flush=True)
A=ad.concat(parts,join='inner');A.obs_names_make_unique()
sc.pp.normalize_total(A,target_sum=100);sc.pp.log1p(A);A.raw=A
sc.pp.scale(A,max_value=10);sc.tl.pca(A,n_comps=30,random_state=0)
sc.pp.neighbors(A,n_neighbors=15,random_state=0,transformer='sklearn');sc.tl.leiden(A,resolution=0.8,flavor='leidenalg',random_state=0,n_iterations=2)
print(A.obs.leiden.value_counts().sort_index().to_dict())
sc.tl.rank_genes_groups(A,'leiden',method='wilcoxon',use_raw=True,n_genes=8)
mk={c:list(A.uns['rank_genes_groups']['names'][c]) for c in A.obs.leiden.cat.categories}
pickle.dump(dict(qc=qc,mk=mk,genes=list(A.var_names)),open('out/s1.pkl','wb'))
A.write('out/pool.h5ad')
for c,v in mk.items():print(c,v)
