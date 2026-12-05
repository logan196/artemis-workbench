import numpy as np,pandas as pd,scipy.sparse as sp,scipy.io as sio,umap,json
from sklearn.decomposition import TruncatedSVD
from sklearn.cluster import KMeans
from sklearn.neighbors import NearestNeighbors
feat=pd.read_csv('clyf.gz',sep='\t',header=None)[0].values; bc=pd.read_csv('ch_barcodes.gz',sep='\t',header=None)[0].values
M=sio.mmread('ch_matrix.gz').tocsr().T.tocsr().astype(np.float32)  # cells x genes
print('raw',M.shape)
umi=np.asarray(M.sum(1)).ravel(); ng=M.getnnz(axis=1); print('umi median',np.median(umi),'ng median',np.median(ng))
keep=(umi>=300)&(ng>=200); X=M[keep]; print('kept',X.shape[0])
t=np.asarray(X.sum(1)).ravel(); X.data/=np.repeat(t,np.diff(X.indptr)); X.data*=1e4; np.log1p(X.data,out=X.data)
n=X.shape[0]; mu=np.asarray(X.sum(0)).ravel()/n; Q=X.copy(); Q.data**=2; var=np.asarray(Q.sum(0)).ravel()/n-mu**2; del Q
ok=mu>0.02; disp=np.where(ok,var/np.maximum(mu,1e-9),-1); idx=np.where(ok)[0]; bins=pd.qcut(mu[ok],20,labels=False,duplicates='drop'); z=np.full(len(mu),-9.)
for b in np.unique(bins):
    ii=idx[bins==b]; z[ii]=(disp[ii]-disp[ii].mean())/(disp[ii].std()+1e-9)
hv=np.argsort(-z)[:2000]; H=X[:,hv].toarray(); H=(H-H.mean(0))/(H.std(0)+1e-6); H=np.clip(H,-10,10)
from sklearn.decomposition import PCA
P=PCA(30,random_state=0).fit_transform(H); U=umap.UMAP(n_neighbors=15,random_state=0).fit_transform(P); lab=KMeans(12,n_init=3,random_state=0).fit_predict(P)
nn=NearestNeighbors(n_neighbors=16).fit(P).kneighbors(P)[1][:,1:]; rng=np.random.default_rng(0)
pur=lambda l:round(float((np.asarray(l)[nn]==np.asarray(l)[:,None]).mean()),3); print('purity',pur(lab),pur(rng.permutation(lab)))
G=pd.read_csv('clytia_xloc_pf01353.csv'); gl=[g for g in G.xloc if g in set(feat)]; gi=[int(np.where(feat==g)[0][0]) for g in gl]
Xc=X[:,gi].toarray(); Rc=M[keep][:,gi].toarray()
rows=[]
for c in range(12):
    m=lab==c
    for j,g in enumerate(gl): rows.append((c,int(m.sum()),g,round(float((Rc[m,j]>0).mean()),4),round(float(Xc[m,j].mean()),3)))
R=pd.DataFrame(rows,columns=['cluster','n_cells','xloc','frac_cells_detected','mean_lognorm']); R.to_csv('clytia_gfplike_by_cluster.csv',index=False)
tot=pd.DataFrame({'xloc':gl,'cells_detected':(Rc>0).sum(0),'frac_all':(Rc>0).mean(0).round(4),'total_umi':Rc.sum(0).astype(int)}); print(tot.to_string()); tot.to_csv('clytia_gfplike_totals.csv',index=False)
print(R.sort_values('frac_cells_detected',ascending=False).head(12).to_string())
pd.DataFrame({'cluster':lab,'u1':U[:,0],'u2':U[:,1],'any_gfplike':(Rc>0).any(1)}).to_csv('clytia_umap.csv',index=False)
print('cells with any GFP-like detected',(Rc>0).any(1).mean())
