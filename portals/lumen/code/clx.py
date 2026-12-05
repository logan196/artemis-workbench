import pyhmmer,gzip,re,pandas as pd,numpy as np
from Bio import SeqIO
hmm=list(pyhmmer.plan7.HMMFile(gzip.open('pf.hmm.gz','rb')))[0]; A=pyhmmer.easel.Alphabet.amino()
rec=[(r.id,str(r.seq).replace('*',''),r.description) for r in SeqIO.parse(gzip.open('xloc.gz','rt'),'fasta')]
print('XLOC proteins',len(rec),'unique XLOC',len({r[0] for r in rec}))
S=[pyhmmer.easel.TextSequence(name=('%d|%s'%(i,a)).encode(),sequence=b).digitize(A) for i,(a,b,c) in enumerate(rec)]
hits=[]
for h in pyhmmer.hmmsearch(hmm,S,E=1e-3,cpus=2):
    for hit in h:
        n=hit.name if isinstance(hit.name,str) else hit.name.decode(); i=int(n.split('|')[0]); hits.append((rec[i][0],hit.evalue,hit.score,len(rec[i][1])))
H=pd.DataFrame(hits,columns=['xloc','evalue','score','len']).sort_values('evalue'); print(H.to_string())
H.to_csv('clytia_xloc_pf01353.csv',index=False)
feat=pd.read_csv('clyf.gz',sep='\t',header=None)[0].values; inf=[x for x in H.xloc.unique() if x in set(feat)]
print('GFP-like XLOC unique',H.xloc.nunique(),'in ch_acme features',len(inf))
