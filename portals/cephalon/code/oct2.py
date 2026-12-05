import numpy as np,scipy.sparse as sp,scanpy as sc,anndata as ad,pandas as pd
Xs=[sp.load_npz(f'cells{k}.npz') for k in '12']; X=sp.vstack(Xs).tocsr()
feat=pd.read_csv('GSE212528_1_features.tsv.gz',sep='\t',header=None)[0].values
tot=np.asarray(X.sum(1)).ravel(); X.data/=np.repeat(tot,np.diff(X.indptr)); X.data*=1e4; np.log1p(X.data,out=X.data)
a=ad.AnnData(X); a.var_names=feat; a.obs['file']=['1']*6000+['2']*6000; a.obs['umi']=tot
sc.pp.highly_variable_genes(a,n_top_genes=2000); a=a[:,a.var.highly_variable].copy()
sc.pp.scale(a,max_value=10); sc.tl.pca(a,n_comps=30)
import umap; a.obsm['X_umap']=umap.UMAP(n_neighbors=15,random_state=0).fit_transform(a.obsm['X_pca'])
from sklearn.cluster import KMeans
a.obs['leiden']=KMeans(12,n_init=3,random_state=0).fit_predict(a.obsm['X_pca']).astype(str)
from sklearn.neighbors import NearestNeighbors
P=a.obsm['X_pca']; nn=NearestNeighbors(n_neighbors=16).fit(P); idx=nn.kneighbors(P)[1][:,1:]
def pur(l): l=np.asarray(l); return float((l[idx]==l[:,None]).mean())
rng=np.random.default_rng(0)
print('clusters',a.obs.leiden.nunique(),'cluster kNN purity',pur(a.obs.leiden),'shuffled',pur(rng.permutation(a.obs.leiden.values)))
print('file kNN purity',pur(a.obs.file),'shuffled',pur(rng.permutation(a.obs.file.values)))
a.obs[['file','umi','leiden']].assign(u1=a.obsm['X_umap'][:,0],u2=a.obsm['X_umap'][:,1]).to_csv('oct_umap.csv')
print(a.obs.groupby('leiden').file.value_counts().unstack().fillna(0).astype(int).T)
