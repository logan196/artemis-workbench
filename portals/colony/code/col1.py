import numpy as np,pandas as pd,time
NC,NG=199113,18061; rng=np.random.default_rng(0); sub=np.sort(rng.choice(NC,12000,replace=False)); np.save('sub.npy',sub)
out=np.lib.format.open_memmap('X.npy',mode='w+',dtype=np.float16,shape=(NG,12000))
CH=NC*50; pos=0; t0=time.time()
for ch in pd.read_csv('matrix.mtx.gz',header=None,skiprows=3,dtype=np.float32,chunksize=CH):
    v=ch[0].values; g0=pos//NC; ng=len(v)//NC; assert pos%NC==0 and len(v)%NC==0 or len(v)<CH
    M=v[:ng*NC].reshape(ng,NC)[:,sub]; out[g0:g0+ng]=M.astype(np.float16); pos+=len(v)
    print(g0+ng,'genes',round(time.time()-t0),'s',flush=True)
out.flush(); print('DONE',flush=True)
