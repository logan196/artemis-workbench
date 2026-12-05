import pyhmmer,gzip
from Bio import SeqIO
hmm=list(pyhmmer.plan7.HMMFile(gzip.open('pf.hmm.gz','rb')))[0]; A=pyhmmer.easel.Alphabet.amino()
rec=[(r.id,str(r.seq).replace('*',''),r.description) for r in SeqIO.parse(gzip.open('cly.faa.gz','rt'),'fasta')]
S=[pyhmmer.easel.TextSequence(name=a.encode(),sequence=b).digitize(A) for a,b,c in rec]; D={a:c for a,b,c in rec}
print('Clytia proteins',len(rec))
for h in pyhmmer.hmmsearch(hmm,S,E=1e-3,cpus=2):
    for hit in h:
        n=hit.name if isinstance(hit.name,str) else hit.name.decode(); print(n,'%.1e'%hit.evalue,round(hit.score,1),D[n][:100])
