import numpy as np,pandas as pd,json
from scipy.spatial import cKDTree
K=23;runs=['Xenium_Dataset1_290_Rep1','Xenium_Dataset1_290_Rep2','Xenium_Dataset2_290_Rep1','Xenium_Dataset2_290_Rep2']
def cooc(I,lab):
    nb=lab[I];M=np.zeros((K,K))
    for a in range(K):
        m=lab==a
        if m.any():M[a]=np.bincount(nb[m].ravel(),minlength=K)
    return M
out={}
for r in runs:
    d=pd.read_csv(f'out/{r}_cells.csv.gz');d=d[d.cl>=0];xy=d[['x_centroid','y_centroid']].values;lab=d.cl.values
    I=cKDTree(xy).query(xy,k=11)[1][:,1:]
    obs=cooc(I,lab)
    tile=(np.floor(xy[:,0]/100).astype(np.int64)*100003+np.floor(xy[:,1]/100).astype(np.int64));order=np.argsort(tile,kind='stable');ts=tile[order];starts=np.r_[0,np.where(np.diff(ts)!=0)[0]+1,len(ts)]
    rng=np.random.default_rng(0);nulls=[]
    for _ in range(20):
        pl=lab.copy()
        for s,e in zip(starts[:-1],starts[1:]):
            ix=order[s:e];pl[ix]=lab[rng.permutation(ix)]
        nulls.append(cooc(I,pl))
    N=np.array(nulls);mu=N.mean(0);sd=N.std(0)+1e-9;z=(obs-mu)/sd;ratio=obs/np.maximum(mu,1)
    out[r]=dict(z=z.tolist(),ratio=ratio.tolist())
    print(r[-12:],'IAFcand(15)-neutro/mono(13): ratio %.2f z %.1f | 15-5: %.2f z %.1f | 15-11: %.2f z %.1f | 13-13 %.2f z %.1f'%(ratio[15,13],z[15,13],ratio[15,5],z[15,5],ratio[15,11],z[15,11],ratio[13,13],z[13,13]),flush=True)
json.dump(out,open('out/nbr.json','w'))
