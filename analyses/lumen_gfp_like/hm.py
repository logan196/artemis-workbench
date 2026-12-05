import pyhmmer,gzip,re,json
from Bio import SeqIO
hmm=list(pyhmmer.plan7.HMMFile(gzip.open('pf.hmm.gz','rb')))[0]
A=pyhmmer.easel.Alphabet.amino()
def seqs(recs): return [pyhmmer.easel.TextSequence(name=n.encode(),sequence=s).digitize(A) for n,s in recs]
nm=lambda x: x.decode() if isinstance(x,bytes) else x
def search(recs,label):
    out=[]
    for h in pyhmmer.hmmsearch(hmm,seqs(recs),E=1e-3,cpus=2):
        for hit in h:
            d=hit.best_domain; out.append((nm(hit.name),hit.evalue,hit.score,d.i_evalue,d.alignment.hmm_from,d.alignment.hmm_to,len(hit.hits) if hasattr(hit,'hits') else 1))
    print(label,'hits',len(out)); return out
fp=[(r.id.split(' ')[0],str(r.seq)) for r in SeqIO.parse('fp_prot.fa','fasta')]
fd={r.id.split(' ')[0]:r.description for r in SeqIO.parse('fp_prot.fa','fasta')}
for r in search(fp,'GenBank FPs vs PF01353'): print(' ',r[0],'%.1e'%r[1],round(r[2],1),'hmm',r[4],'-',r[5],fd[r[0]][-45:])
prot=[];hd={}
for r in SeqIO.parse(gzip.open('prot.faa.gz','rt'),'fasta'): prot.append((r.id,str(r.seq).replace('*',''))); hd[r.id]=r.description
print('Hydractinia proteins',len(prot))
r2=search(prot,'Hydractinia proteome vs PF01353')
json.dump([list(x)+[hd[x[0]][:110]] for x in r2],open('hyd_hits.json','w'))
for r in sorted(r2,key=lambda x:x[1]): print(' ',r[0],'%.1e'%r[1],round(r[2],1),'hmm',r[4],'-',r[5],hd[r[0]][:90])
print('--- relaxed PF01353 E<=10')
hm2=[]
for h in pyhmmer.hmmsearch(hmm,seqs(prot),E=10,cpus=2):
    for hit in h: hm2.append((nm(hit.name),hit.evalue,hit.score))
print(len(hm2)); 
for x in sorted(hm2,key=lambda x:x[1])[:6]: print(' ',x[0],'%.2g'%x[1],round(x[2],1),hd[x[0]][:80])
print('--- phmmer, 10 FP queries vs proteome, E<=1e-3')
n=0;best={}
for res in pyhmmer.phmmer(seqs(fp),seqs(prot),E=1e-3,cpus=2):
    for hit in res:
        n+=1; best[nm(hit.name)]=min(best.get(nm(hit.name),9),hit.evalue)
print('hits',n,'unique',len(best))
for k,v in sorted(best.items(),key=lambda x:x[1])[:6]: print(' ',k,'%.1e'%v,hd[k][:80])
