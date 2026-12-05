import json,numpy as np,pandas as pd,scipy.sparse as sp,shutil,os
R='/tmp/aw/portals/'
PAL=['#3cc0ad','#8ab4ff','#e0a84a','#d77aa8','#9bd16b','#c792ea','#ff8a65','#4dd0e1','#f4d35e','#a1887f','#7986cb','#81c784','#f06292','#b0bec5']
def pack(df,name,stat_extra,markers,counts_col,extra):
    k=sorted(df.cluster.unique()); xs=df.u1.values; ys=df.u2.values
    labs=[{'name':'C%d'%c,'color':PAL[i%len(PAL)],'n':int((df.cluster==c).sum()),'groups':df[df.cluster==c][counts_col].value_counts().to_dict(),'markers':markers[c]} for i,c in enumerate(k)]
    cells=[[round(float(x),2),round(float(y),2),int(k.index(c)),str(g)] for x,y,c,g in zip(xs,ys,df.cluster,df[counts_col])]
    d={'labs':labs,'cells':cells,**extra}
    os.makedirs(R+name,exist_ok=True); json.dump(d,open(R+name+'/data.json','w'),separators=(',',':'))
    for f in ['house.css','Inter.woff2','JetBrainsMono-400.woff2','SourceSerif4.woff2']: shutil.copy(R+'chronos/'+f,R+name+'/'+f)
# COLONY
c=pd.read_csv('/tmp/col/col_umap.csv'); mk=pd.read_csv('/tmp/col/col_cluster_markers.csv')
M={cl:[(r.feature[-12:]+': '+(r.description if r.description==r.description else '')[:44]) for r in g.head(5).itertuples()] for cl,g in mk.groupby('cluster')}
pack(c,'colony',None,M,'lib',{'title':'Hydractinia colony cell atlas: 12,000-cell first look','acc':'GSE269914','org':'Hydractinia symbiolongicarpus','n':len(c),'total':199113,'ngenes':13263,'pur':[0.879,0.143,0.247,0.083],'grouplabel':'Library (barcode suffix)','status':'first look, not finished',
 'lim':["First look, not finished. A random 12,000 of the 199,113 deposited cells (seed 0), not the whole atlas.","The deposit holds a dense matrix of SCALED values (zero-centred, not counts) and no Seurat object or authors' cell-type labels. I could not use raw counts, normalise myself, or compare to the authors' annotation.","Clusters are my own KMeans (k=14) on 30 PCs of 13,263 genes with scaled sd > 0.9. They are not the paper's cell types and carry no names.","Feature IDs in the deposit are NCBI LOC IDs. Descriptions come from the NCBI RefSeq HSymV2.1 feature table (GCF_029227915.1); 7,546 of 18,061 genes are 'uncharacterized' and the rest are automated homology names ('X-like'). Marker descriptions are suggestive only, not validated cell-type identities.","Cluster kNN purity 0.88 vs 0.14 for a shuffle, so the grouping is real; library kNN purity is 0.25 vs 0.08, a mild library effect. No batch correction was applied.","No novelty claim and no claim about coloniality, polyp versus stolon, or regeneration."]})
# CEPHALON
o=pd.read_csv('/tmp/oct/oct_umap.csv').rename(columns={'leiden':'cluster'}); X=sp.vstack([sp.load_npz('/tmp/oct/cells%s.npz'%k) for k in '12']).tocsr()
feat=pd.read_csv('/tmp/oct/GSE212528_1_features.tsv.gz',sep='\t',header=None)[0].values
tot=np.asarray(X.sum(1)).ravel(); X.data/=np.repeat(tot,np.diff(X.indptr)); X.data*=1e4; np.log1p(X.data,out=X.data); X=X.tocsc()
M={}
for cl in sorted(o.cluster.unique()):
    m=(o.cluster==cl).values; a=np.asarray(X[m].mean(0)).ravel(); b=np.asarray(X[~m].mean(0)).ravel(); dd=a-b
    M[cl]=[feat[i] for i in np.argsort(-dd)[:5]]
o['file']=o['file'].astype(str)
pack(o,'cephalon',None,M,'file',{'title':'Octopus optic lobe: 12,000-cell first look','acc':'GSE212528','org':'Octopus bimaculoides','n':len(o),'total':20193+15442,'ngenes':2000,'pur':[0.924,0.182,0.868,0.501],'grouplabel':'Deposited file (1 or 2)','status':'first look, not finished',
 'lim':["First look, not finished. Octopus only: the cross-species comparison with squid is blocked because no verified E. berryi proteome or annotation is available, so nothing here is a cephalopod comparison.","The deposit is two raw, unfiltered 10x matrices (6.79M barcodes each). I called cells at >= 1,000 UMI (20,193 and 15,442 cells), then sampled 6,000 per file. The cut-off is my choice and not the authors' filter.","Files 1 and 2 are not mapped to GSM sample records (the series has four optic-lobe samples, GSM6534018-21). File identity is strongly structured (kNN purity 0.87 vs 0.50 for a shuffle), so the two files differ by tissue or batch. No region claim.","Clusters are my KMeans (k=12) on 30 PCs of 2,000 high-dispersion genes. They are not the authors' cell types and carry no names. Genes are shown as the deposit's obimac IDs with no annotation.","Cluster kNN purity 0.92 vs 0.18 for a shuffle, so the grouping is real. No batch correction.","No novelty claim and no claim about visual processing, neurotransmitter identity or conservation."]})
print('ok')
