import h5py,numpy as np,scipy.sparse as sp,pandas as pd,scanpy as sc,pickle,json
from sklearn.neighbors import KNeighborsClassifier
A=sc.read_h5ad('out/pool.h5ad',backed='r');genes=list(A.var_names)
mean=np.asarray(A.var['mean']);std=np.asarray(A.var['std']);W=np.asarray(A.varm['PCs']);P=np.asarray(A.obsm['X_pca']);y=A.obs.leiden.astype(int).values
A.file.close();del A
from pynndescent import NNDescent
idx=NNDescent(P,n_neighbors=15,random_state=0);idx.prepare()
def pred(Q):
    I,_=idx.query(Q,k=15,epsilon=0.1);v=y[I];return np.array([np.bincount(r,minlength=23).argmax() for r in v])
runs=['Xenium_Dataset1_290_Rep1','Xenium_Dataset1_290_Rep2','Xenium_Dataset2_290_Rep1','Xenium_Dataset2_290_Rep2']
res={}
for r in runs:
    f=h5py.File(f'{r}/cell_feature_matrix.h5','r');m=f['matrix']
    X=sp.csc_matrix((m['data'][:],m['indices'][:],m['indptr'][:]),shape=tuple(m['shape'][:])).T.tocsr()
    ft=m['features'];names=np.array([x.decode() for x in ft['name'][:]]);k=np.array([x.decode() for x in ft['feature_type'][:]])=='Gene Expression'
    X=X[:,k].astype(np.float32);names=list(names[k]);X=X[:,[names.index(g) for g in genes]]
    tot=np.asarray(X.sum(1)).ravel();ng=np.asarray((X>0).sum(1)).ravel();keep=(tot>=15)&(ng>=5)
    lab=np.full(X.shape[0],-1)
    cells=pd.read_csv(f'{r}/cells.csv.gz',usecols=['cell_id','x_centroid','y_centroid'])
    for s in range(0,X.shape[0],20000):
        sl=slice(s,s+20000);B=X[sl].toarray();B=B/np.maximum(B.sum(1,keepdims=True),1)*100;B=np.log1p(B)
        B=np.clip((B-mean)/std,-10,10);lab[sl]=pred((B@W).astype(np.float32))
    lab[~keep]=-1
    cells['cl']=lab;cells['n']=tot;cells[['x_centroid','y_centroid','cl','n']].to_csv(f'out/{r}_cells.csv.gz',index=False)
    res[r]=np.bincount(lab[lab>=0],minlength=23).tolist();print(r,sum(res[r]),flush=True)
json.dump(res,open('out/counts.json','w'))
