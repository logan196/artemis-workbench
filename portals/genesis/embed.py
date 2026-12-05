import scanpy as sc, numpy as np, pandas as pd, json, warnings, umap
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score as ari
warnings.filterwarnings('ignore')
a=sc.read_h5ad('genesis_raw.h5ad')
sc.pp.filter_genes(a,min_cells=10)
a.obs['n_genes']=np.asarray((a.X>0).sum(1)).ravel()
sc.pp.normalize_total(a,1e4); sc.pp.log1p(a)
sc.pp.highly_variable_genes(a,n_top_genes=3000,flavor='seurat')
sc.pp.pca(a,n_comps=30,use_highly_variable=True,random_state=0)
pc=np.ascontiguousarray(a.obsm['X_pca'],dtype=np.float32)
xy=umap.UMAP(n_neighbors=20,min_dist=0.3,random_state=0).fit_transform(pc)
a.obsm['X_umap']=xy
km=KMeans(13,n_init=10,random_state=0).fit_predict(pc)
a.obs['km13']=km.astype(str)
print('ARI KMeans13 vs author broad_cluster',round(ari(a.obs.broad_cluster,km),3),' vs author cluster',round(ari(a.obs.cluster_annotation,km),3))
a.write_h5ad('genesis_emb.h5ad')
print(pd.crosstab([a.obs.Reporter_line,a.obs.Day_post_photoconversion],a.obs.reporter_color_status).to_string())
print(pd.crosstab(a.obs.broad_cluster,a.obs.reporter_color_status,normalize='index').round(2).to_string())
