import numpy as np,pandas as pd,scipy.sparse as sp,subprocess,sys,os
for k in ['1','2']:
    if os.path.exists(f'cells{k}.npz'): continue
    b=f'GSE212528_{k}_'; u='https://ftp.ncbi.nlm.nih.gov/geo/series/GSE212nnn/GSE212528/suppl/'
    for t in ['barcodes.tsv.gz','features.tsv.gz','matrix.mtx.gz']:
        if not os.path.exists(b+t): subprocess.run(['curl','-s','-o',b+t,u+b+t],check=True)
    nb=sum(1 for _ in __import__('gzip').open(b+'barcodes.tsv.gz')); ng=sum(1 for _ in __import__('gzip').open(b+'features.tsv.gz'))
    tot=np.zeros(nb,dtype=np.int64); I=[];J=[];V=[]
    # pass 1 totals
    for ch in pd.read_csv(b+'matrix.mtx.gz',sep=' ',skiprows=3,header=None,chunksize=10_000_000,dtype=np.int32):
        np.add.at(tot,ch[1].values-1,ch[2].values)
    cells=np.where(tot>=1000)[0]; print(k,'barcodes',nb,'genes',ng,'cells>=1000 UMI',len(cells),flush=True)
    rng=np.random.default_rng(0); sub=np.sort(rng.choice(cells,min(6000,len(cells)),replace=False)); m=-np.ones(nb,dtype=np.int32); m[sub]=np.arange(len(sub))
    for ch in pd.read_csv(b+'matrix.mtx.gz',sep=' ',skiprows=3,header=None,chunksize=10_000_000,dtype=np.int32):
        c=m[ch[1].values-1]; s=c>=0
        I.append(c[s]);J.append(ch[0].values[s]-1);V.append(ch[2].values[s])
    X=sp.csr_matrix((np.concatenate(V).astype(np.float32),(np.concatenate(I),np.concatenate(J))),shape=(len(sub),ng))
    sp.save_npz(f'cells{k}.npz',X); np.save(f'sub{k}.npy',sub); np.save(f'ncells{k}.npy',len(cells))
    print(k,'saved',X.shape,X.nnz,flush=True)
    os.remove(b+'matrix.mtx.gz')
print('DONE')
