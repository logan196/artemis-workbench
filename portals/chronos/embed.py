import numpy as np, scipy.sparse as sp, pandas as pd, json, umap, warnings
from sklearn.decomposition import TruncatedSVD
from sklearn.neighbors import NearestNeighbors
warnings.filterwarnings('ignore')
fs=[('Hpf8','GSE322501_Hpf8.rds'),('Hpf10','GSE322501_Hpf10.rds'),('Hpf12','GSM9553326_Hpf12.rds'),('Hpf24','GSM9553327_Hpf24.rds')]
G=[pd.read_csv(f+'.genes.csv').iloc[:,0].tolist() for _,f in fs]
shared=sorted(set(G[0]).intersection(*G[1:])); print('shared genes',len(shared),[len(g) for g in G])
Xs,lab,stg,cross=[],[],[],[]
for (s,f),g in zip(fs,G):
    M=sp.load_npz(f+'.counts.npz').tocsr().T.tocsr(); pos={x:i for i,x in enumerate(g)}
    Xs.append(M[:,[pos[x] for x in shared]]); m=pd.read_csv(f+'.meta.csv',index_col=0)
    lab+=m.Reclustered.astype(str).tolist(); stg+=[s]*M.shape[0]
X=sp.vstack(Xs).tocsr(); n=X.shape[0]; print('cells',n)
tot=np.asarray(X.sum(1)).ravel(); X=sp.diags(1e4/np.maximum(tot,1))@X; X.data=np.log1p(X.data)
mu=np.asarray(X.mean(0)).ravel(); v=np.asarray(X.multiply(X).mean(0)).ravel()-mu**2
top=np.argsort(v/(mu+1e-6))[::-1][:2000]
D=X[:,top].toarray().astype(np.float32); D-=D.mean(0)
pc=TruncatedSVD(30,random_state=0).fit_transform(D).astype(np.float32)
xy=umap.UMAP(n_neighbors=20,min_dist=0.3,random_state=0).fit_transform(np.ascontiguousarray(pc))
idx=NearestNeighbors(n_neighbors=16).fit(pc).kneighbors(pc,return_distance=False)[:,1:]
lab=np.array(lab); stg=np.array(stg); rng=np.random.RandomState(0)
def pur(a): return float((a[idx]==a[:,None]).mean())
p_lab,p_stg=pur(lab),pur(stg); p_lab0=pur(rng.permutation(lab)); p_stg0=pur(rng.permutation(stg))
print('purity label',p_lab,'shuffled',p_lab0,'stage',p_stg,'shuffled',p_stg0)
stages=[s for s,_ in fs]; labs=sorted(set(lab)); 
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; pal=[matplotlib.colors.to_hex(plt.cm.tab20(i%20)) for i in range(60)]
tab=pd.crosstab(lab,stg)[stages]
cells=[[round(float(x),2),round(float(y),2),labs.index(l),stages.index(s)] for (x,y),l,s in zip(xy,lab,stg)]
out={"acc":"GSE322501","title":"The establishment of cell-type specific gene regulation in the sea urchin embryo","n":n,"shared":len(shared),"stages":stages,"labs":[{"name":l,"color":pal[i],"counts":[int(tab.loc[l,s]) for s in stages],"purity":round(float(((lab[idx]==lab[:,None]).mean(1))[lab==l].mean()),3)} for i,l in enumerate(labs)],"cells":cells,"pur":[round(p_lab,3),round(p_lab0,3),round(p_stg,3),round(p_stg0,3)]}
import os; os.makedirs('/tmp/awb/portals/chronos',exist_ok=True); json.dump(out,open('/tmp/awb/portals/chronos/data.json','w'),separators=(',',':'))
print(tab.to_string())
