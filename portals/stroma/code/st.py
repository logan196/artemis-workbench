import numpy as np,pandas as pd,scanpy as sc,anndata as ad,scipy.sparse as sp,umap,json
from sklearn.cluster import KMeans
from sklearn.neighbors import NearestNeighbors
A=[]
for f,c in [('GSM7914974_PRN.h5','PRN tumor'),('GSM7914975_WT.h5','WT')]:
    a=sc.read_10x_h5(f); a.var_names_make_unique(); a.obs['cond']=c; a.obs['umi']=np.asarray(a.X.sum(1)).ravel(); a.obs['ng']=np.asarray(a.X.getnnz(axis=1)).ravel(); print(c,'spots',a.n_obs,flush=True); a.raw_n=a.n_obs; A.append(a)
raw={a.obs.cond.iloc[0]:a.n_obs for a in A}
A=[b[(b.obs.umi>=500)&(b.obs.ng>=250)].copy() for b in A]; print([b.n_obs for b in A],flush=True); print('raw spots',raw)
for b in A: b.var_names_make_unique()
a=ad.concat(A,join='inner',index_unique='-'); a.X=a.X.tocsr(); del A
import gc; gc.collect()
print(a.obs.groupby('cond')[['umi','ng']].median())
kept=a.obs.cond.value_counts().to_dict(); print('kept',kept,a.n_vars)
tot=a.obs.umi.values[a.obs_names.isin(a.obs_names)]; 
X=a.X.tocsr().astype(np.float32); t=np.asarray(X.sum(1)).ravel(); X.data/=np.repeat(t,np.diff(X.indptr)); X.data*=1e4; np.log1p(X.data,out=X.data); a.X=X
n_=X.shape[0]; mu=np.asarray(X.sum(0)).ravel()/n_; Q=X.copy(); Q.data**=2; m2=np.asarray(Q.sum(0)).ravel()/n_; del Q; var=m2-mu**2; ok=mu>0.05
# dispersion z-score within mean bins
disp=np.where(ok,var/np.maximum(mu,1e-9),-1); bins=pd.qcut(mu[ok],20,labels=False,duplicates='drop'); z=np.full(len(mu),-9.0); idxs=np.where(ok)[0]
for b in np.unique(bins):
    ii=idxs[bins==b]; z[ii]=(disp[ii]-disp[ii].mean())/(disp[ii].std()+1e-9)
hv=np.argsort(-z)[:2000]; a.var['highly_variable']=False; a.var.iloc[hv,a.var.columns.get_loc('highly_variable')]=True
h=a[:,a.var.highly_variable].copy(); sc.pp.scale(h,max_value=10); sc.tl.pca(h,n_comps=30)
P=h.obsm['X_pca']; U=umap.UMAP(n_neighbors=15,random_state=0).fit_transform(P); lab=KMeans(8,n_init=3,random_state=0).fit_predict(P)
idx=NearestNeighbors(n_neighbors=16).fit(P).kneighbors(P)[1][:,1:]; rng=np.random.default_rng(0)
pur=lambda l:round(float((np.asarray(l)[idx]==np.asarray(l)[:,None]).mean()),3)
cond=a.obs.cond.values; pu=[pur(lab),pur(rng.permutation(lab)),pur(cond),pur(rng.permutation(cond))]; print('purity',pu)
SETS={'stroma/fibroblast':['Col1a1','Col1a2','Pdgfra','Dcn','Lum','Col3a1'],'epithelial':['Epcam','Krt8','Krt18','Cdh1','Krt5','Krt19'],'smooth muscle':['Acta2','Myh11','Tagln','Des'],'immune':['Ptprc','Cd74','Lyz2','Cd3e'],'endothelial':['Pecam1','Cdh5','Kdr'],'hepatocyte-like (non-prostate)':['Alb','Mup3','Apoa1'],'adipocyte-like (non-prostate)':['Plin1','Cidec','Adipoq'],'neuroendocrine/MYCN-like':['Chga','Syp','Mycn']}
sc_=a.copy(); 
rows=[]
for k,g in SETS.items():
    g=[x for x in g if x in a.var_names]; v=np.asarray(a.X[:,[a.var_names.get_loc(x) for x in g]].mean(1)).ravel() if g else np.zeros(a.n_obs); a.obs['s_'+k]=v; rows.append((k,g))
M={}
Xr=a.X.tocsr(); OH=sp.csr_matrix((np.ones(len(lab),dtype=np.float32),(lab,np.arange(len(lab)))),shape=(8,len(lab))); CM=np.asarray((OH@Xr).todense())/np.bincount(lab,minlength=8)[:,None]
for c in range(8):
    m=lab==c; d=CM[c]-((CM*np.bincount(lab,minlength=8)[:,None]).sum(0)-CM[c]*m.sum())/(len(lab)-m.sum()); M[c]=[a.var_names[i] for i in np.argsort(-d)[:6]]
labs=[]
for c in range(8):
    m=lab==c; s={k:float(a.obs['s_'+k].values[m].mean()) for k,_ in rows}; top=sorted(s,key=lambda k:-s[k]/max(1e-9,a.obs['s_'+k].values.mean()))[:2]
    labs.append({'name':'C%d'%c,'n':int(m.sum()),'groups':{k:int((cond[m]==k).sum()) for k in kept},'markers':M[c],'enriched_sets':top,'umi_median':float(np.median(a.obs.umi.values[m]))})
    print(c,int(m.sum()),labs[-1]['groups'],M[c][:4],top)
pd.DataFrame({'cond':cond,'cluster':lab,'u1':U[:,0],'u2':U[:,1]}).to_csv('stroma_umap.csv',index=False)
json.dump({'labs':labs,'raw':raw,'kept':kept,'ngenes':2000,'pur':pu,'sets':{k:g for k,g in rows}},open('st_meta.json','w'))
