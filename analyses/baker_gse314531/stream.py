import json, os, subprocess, numpy as np, pandas as pd, gzip, sys
M=json.load(open('sample_map.json'))
WANT="Amy1 Aqp5 Bhlha15 Smgc Pip Cdh1 Epcam Sox9 Cftr Aqp3 Kit Ptprc Cd3e Cd79a Cd19 Cd68 Csf1r Adgre1 Itgam Cd14 Cxcr4 Il7r Cd8a Cd4 Foxp3 Ncr1 Klrb1c Gzma Pecam1 Cdh5 Kdr Flt1 Col1a1 Col1a2 Pdgfra Lum Fn1 Pdgfrb Myh11 Actg2 Tagln Cnn1 Nes S100b Sox10 Gfap Tubb3 Ccn1 Sphk1 Kremen2 Robo2 Wfdc18 Mki67 Top2a".split()
os.makedirs('out',exist_ok=True)
for gsm,(title,grp) in M.items():
    if os.path.exists(f'out/{gsm}.npz'): continue
    base=f'https://ftp.ncbi.nlm.nih.gov/geo/samples/GSM9401nnn/{gsm}/suppl/{gsm}_{title}_cell_feature_matrix_'
    for t in ['features.tsv.gz','barcodes.tsv.gz','matrix.mtx.gz']:
        subprocess.run(['curl','-s','-o',f'{gsm}_{t}',base+t],check=True)
    f=pd.read_csv(f'{gsm}_features.tsv.gz',sep='\t',header=None); names=f[1].tolist(); isge=(f[2]=='Gene Expression').values
    pos={g:i for i,g in enumerate(names)}; miss=[g for g in WANT if g not in pos]
    sel=[g for g in WANT if g in pos]; selidx=np.array([pos[g] for g in sel])
    bc=pd.read_csv(f'{gsm}_barcodes.tsv.gz',sep='\t',header=None)[0].values; nc=len(bc)
    lut=-np.ones(len(names),dtype=np.int32); lut[selidx]=np.arange(len(sel))
    tot=np.zeros(nc,dtype=np.int64); ng=np.zeros(nc,dtype=np.int32); cnt=np.zeros((nc,len(sel)),dtype=np.int32)
    for ch in pd.read_csv(f'{gsm}_matrix.mtx.gz',sep=' ',skiprows=3,header=None,names=['g','c','v'],chunksize=8_000_000,dtype=np.int32):
        g=ch.g.values-1; c=ch.c.values-1; v=ch.v.values; m=isge[g]; g=g[m]; c=c[m]; v=v[m]
        np.add.at(tot,c,v); np.add.at(ng,c,1)
        k=lut[g]; s=k>=0
        np.add.at(cnt,(c[s],k[s]),v[s])
    np.savez_compressed(f'out/{gsm}.npz',barcodes=bc,tot=tot,ng=ng,cnt=cnt,genes=np.array(sel))
    print(gsm,title,grp,'cells',nc,'genes',len(names),'missing',miss,'median tot',float(np.median(tot)),flush=True)
    for t in ['features.tsv.gz','barcodes.tsv.gz','matrix.mtx.gz']: os.remove(f'{gsm}_{t}')
print('ALL DONE',flush=True)
