import numpy as np,pandas as pd,umap
from sklearn.decomposition import PCA
from sklearn.cluster import KMeans
from sklearn.neighbors import NearestNeighbors
X=np.load('X.npy',mmap_mode='r'); sub=np.load('sub.npy')
sd=np.array([float(np.std(X[i].astype(np.float32))) for i in range(X.shape[0])])
print('gene sd quantiles',np.quantile(sd,[.1,.5,.9,1]).round(3))
keep=np.where(sd>0.9)[0]; print('genes sd>0.9',len(keep))
A=np.clip(np.asarray(X[keep]).astype(np.float32).T,-10,10)
P=PCA(30,random_state=0).fit_transform(A)
U=umap.UMAP(n_neighbors=15,random_state=0).fit_transform(P)
lab=KMeans(14,n_init=3,random_state=0).fit_predict(P)
bc=pd.read_csv('barcodes.tsv.gz',sep='\t',header=None)[1].values[sub]
lib=np.array([b.split('-',1)[1] for b in bc]); print('lib values',pd.Series(lib).value_counts().head(8).to_dict())
idx=NearestNeighbors(n_neighbors=16).fit(P).kneighbors(P)[1][:,1:]
rng=np.random.default_rng(0)
def pur(l): l=np.asarray(l); return round(float((l[idx]==l[:,None]).mean()),3)
print('cluster purity',pur(lab),'shuf',pur(rng.permutation(lab)));print('library purity',pur(lib),'shuf',pur(rng.permutation(lib)))
pd.DataFrame({'barcode':bc,'lib':lib,'cluster':lab,'u1':U[:,0],'u2':U[:,1]}).to_csv('col_umap.csv',index=False)
feat=pd.read_csv('features.tsv.gz',sep='\t',header=None)[1].values
rows=[]
for c in range(14):
    m=lab==c; d=A[m].mean(0)-A[~m].mean(0); o=np.argsort(-d)[:5]
    rows.append((c,int(m.sum()),[feat[keep[i]] for i in o]))
for r in rows: print(r)
