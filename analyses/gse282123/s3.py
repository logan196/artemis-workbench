import h5py,numpy as np,scipy.sparse as sp,scanpy as sc,json
from sklearn.decomposition import PCA
from pynndescent import NNDescent
A=sc.read_h5ad('out/pool.h5ad',backed='r');genes=list(A.var_names);y=A.obs.leiden.astype(int).values
Xl=A.raw.X[:] if hasattr(A.raw.X,'__getitem__') else None
Xl=Xl.toarray() if sp.issparse(Xl) else np.asarray(Xl)  # log1p norm on 290 genes
A.file.close()
f=h5py.File('Xenium_Dataset2_5k/cell_feature_matrix.h5','r');m=f['matrix']
names=np.array([x.decode() for x in m['features']['name'][:]]);typ=np.array([x.decode() for x in m['features']['feature_type'][:]])
k=typ=='Gene Expression';names=list(names[k])
sh=[g for g in genes if g in set(names)];print('shared genes',len(sh),'of',len(genes),flush=True)
gi=[genes.index(g) for g in sh]
# pool: raw counts not kept; approximate by re-normalizing exp(log1p)-1 restricted to shared genes
C=np.expm1(Xl[:,gi]);C=C/np.maximum(C.sum(1,keepdims=True),1e-9)*100;L=np.log1p(C)
mu=L.mean(0);sd=L.std(0)+1e-6;Z=np.clip((L-mu)/sd,-10,10);pca=PCA(30,random_state=0).fit(Z);P=pca.transform(Z)
idx=NNDescent(P,n_neighbors=15,random_state=0);idx.prepare()
# self-consistency of shared-gene space: how well does it recover full-gene clusters (held-out half)
rng=np.random.default_rng(0);msk=rng.random(len(y))<0.5
i2=NNDescent(P[msk],n_neighbors=15,random_state=0);i2.prepare();I,_=i2.query(P[~msk],k=15)
pr=np.array([np.bincount(r,minlength=23).argmax() for r in y[msk][I]]);print('shared-gene space held-out recovery',round((pr==y[~msk]).mean(),3),flush=True)
X=sp.csc_matrix((m['data'][:],m['indices'][:],m['indptr'][:]),shape=tuple(m['shape'][:])).T.tocsr()[:,np.where(k)[0]]
X=X[:,[names.index(g) for g in sh]].astype(np.float32)
tot=np.asarray(X.sum(1)).ravel();ng=np.asarray((X>0).sum(1)).ravel();keep=(tot>=15)&(ng>=5);print('5k cells pass',int(keep.sum()),'of',X.shape[0],'median shared counts',float(np.median(tot[keep])))
lab=np.full(X.shape[0],-1)
for s in range(0,X.shape[0],20000):
    B=X[s:s+20000].toarray();B=B/np.maximum(B.sum(1,keepdims=True),1)*100;B=np.log1p(B);B=np.clip((B-mu)/sd,-10,10)
    I,_=idx.query(pca.transform(B).astype(np.float32),k=15,epsilon=0.1);lab[s:s+20000]=[np.bincount(y[r],minlength=23).argmax() for r in I]
lab[~keep]=-1
cnt=np.bincount(lab[lab>=0],minlength=23);c5=cnt/cnt.sum()
c=json.load(open('out/counts.json'));from scipy.stats import spearmanr
for r,v in c.items():
    v=np.array(v)/sum(v);print(r[-12:],'spearman vs 5k',round(spearmanr(v,c5)[0],3),'max abs share diff pp',round(100*np.abs(v-c5).max(),1))
json.dump(cnt.tolist(),open('out/counts_5k.json','w'))
print('5k shares',[round(100*x,1) for x in c5])
