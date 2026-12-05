import re, gzip, json, numpy as np, pandas as pd, itertools
from scipy import stats
gsm=open('gsm.txt').read().split('^SAMPLE = ')[1:]
meta=[]
for b in gsm:
    acc=b.split('\n')[0].strip()
    title=re.search(r'!Sample_title = (.*)',b).group(1)
    col=re.search(r'Column name in .*?: (\S+)',b).group(1)
    line=re.search(r'cell line: (\S+)',b).group(1)
    meta.append((acc,title,col,line))
m=pd.DataFrame(meta,columns=['gsm','title','col','line'])
m['patient']=m.line.str.extract(r'(FA\d)')[0]; m['dis']=(~m.line.str.endswith('ic')).astype(int)
df=pd.read_csv('GSE305638_Lees_FRDA_CM_RNAseq_GeneCounts_AllSamples.tsv.gz',sep='\t',index_col=0)
assert set(m.col)==set(df.columns), 'column map mismatch'
df=df[m.col]; df.index=[i.split('__')[1] for i in df.index]
df=df.groupby(level=0).sum()
lib=df.sum(); keep=(df>=10).sum(1)>=6; X=df[keep]
cpm=X/ lib*1e6; L=np.log2(cpm+1).values.astype(float)
print('samples',len(m),'genes kept',keep.sum(),'lib sizes M',(lib/1e6).round(1).min(),(lib/1e6).round(1).max())
# paired model: logCPM ~ patient + disease
D=np.column_stack([np.ones(18),(m.patient=='FA2').astype(float),(m.patient=='FA3').astype(float),m.dis.values.astype(float)])
beta,res,rk,_=np.linalg.lstsq(D,L.T,rcond=None)
r=L.T-D@beta; dfree=18-4; s2=(r**2).sum(0)/dfree
cov=np.linalg.inv(D.T@D)[3,3]; lfc=beta[3]; se=np.sqrt(s2*cov); t=lfc/se; p=2*stats.t.sf(abs(t),dfree)
# BH
o=np.argsort(p); q=np.empty_like(p); q[o]=np.minimum.accumulate((p[o]*len(p)/np.arange(1,len(p)+1))[::-1])[::-1]; q=np.minimum(q,1)
# per-patient lfc and sign consistency
pp=[]
for pt in ['FA1','FA2','FA3']:
    i1=((m.patient==pt)&(m.dis==1)).values; i0=((m.patient==pt)&(m.dis==0)).values
    pp.append(L[:,i1].mean(1)-L[:,i0].mean(1))
pp=np.array(pp); cons=(np.sign(pp)==np.sign(pp[0])).all(0)&(np.sign(pp)!=0).all(0)
out=pd.DataFrame({'gene':X.index,'log2FC_disease_vs_corrected':lfc,'t':t,'p':p,'fdr':q,'fc_FA1':pp[0],'fc_FA2':pp[1],'fc_FA3':pp[2],'sign_consistent':cons,'mean_cpm':cpm.mean(1).values})
out.to_csv('de.csv',index=False)
for g in ['MEG3','PCDHGA10','FXN']:
    print(out[out.gene==g].round(4).to_string(header=False))
print('FDR<0.05:',(q<0.05).sum(),' FDR<0.05 & |lfc|>1 & consistent:',((q<0.05)&(abs(lfc)>1)&cons).sum())
# permutation null: shuffle disease labels within patient (6 choose 3 = 20 per patient) -> 8000 combos
combos=list(itertools.combinations(range(6),3))
idx={pt:np.where((m.patient==pt).values)[0] for pt in ['FA1','FA2','FA3']}
def tstat(dis):
    D2=D.copy(); D2[:,3]=dis
    b=np.linalg.lstsq(D2,L.T,rcond=None)[0]; rr=L.T-D2@b; v=(rr**2).sum(0)/dfree
    return b[3]/np.sqrt(v*np.linalg.inv(D2.T@D2)[3,3])
rng=np.random.RandomState(5); mx=[]
allc=[(a,b,c) for a in combos for b in combos for c in combos]
sel=rng.choice(len(allc),500,replace=False)
for k in sel:
    dis=np.zeros(18)
    for pt,cm in zip(['FA1','FA2','FA3'],allc[k]):
        dis[idx[pt][list(cm)]]=1
    mx.append(np.abs(tstat(dis)).max())
thr=float(np.percentile(mx,95))
out['beats_max_t_null']=abs(out.t)>thr
out.to_csv('de.csv',index=False)
print('max|t| null p95',round(thr,2),'genes beating:',int(out.beats_max_t_null.sum()))
for g in ['MEG3','PCDHGA10']:
    print(g,'|t|=',round(float(abs(out[out.gene==g].t.iloc[0])),2),'rank by p:',int(out.p.rank().loc[out.gene==g].iloc[0]))
print(out[out.sign_consistent].sort_values('p').head(15)[['gene','log2FC_disease_vs_corrected','fdr','mean_cpm']].round(3).to_string())
