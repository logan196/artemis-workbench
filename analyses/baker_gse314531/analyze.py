import json,numpy as np,pandas as pd,itertools
M=json.load(open('sample_map.json'))
CL={'acinar':'Amy1 Aqp5 Bhlha15 Smgc Pip','ductal_epithelial':'Cdh1 Epcam Sox9 Cftr Aqp3 Kit','myoepi_pericyte_SMC':'Pdgfrb Myh11 Actg2 Tagln Cnn1 Nes',
'fibroblast':'Col1a1 Col1a2 Pdgfra Lum Fn1','endothelial':'Pecam1 Cdh5 Kdr Flt1','myeloid':'Cd68 Csf1r Adgre1 Itgam Cd14',
'lymphoid_T_B_NK':'Cd3e Cd79a Cd19 Il7r Cd8a Cd4 Foxp3 Ncr1 Klrb1c Gzma','neural_glia':'S100b Sox10 Gfap Tubb3'}
HEAD=['Ccn1','Sphk1','Kremen2','Robo2','Wfdc18']
rows=[];fr=[];pb=[]
for gsm,(t,grp) in M.items():
    d=np.load(f'out/{gsm}.npz',allow_pickle=True); g=list(d['genes']); cnt=d['cnt']; tot=d['tot']; ng=d['ng']
    keep=(tot>=100)&(ng>=20); n0=len(tot); c=cnt[keep]; tt=tot[keep]
    S=np.zeros((len(c),len(CL)))
    for j,(k,v) in enumerate(CL.items()):
        idx=[g.index(x) for x in v.split()]
        S[:,j]=np.log1p(c[:,idx]/tt[:,None]*1000).mean(1)   # mean log1p per-1000 over markers
    srt=np.sort(S,1); top=S.argmax(1); ok=(srt[:,-1]>0)&((srt[:,-1]-srt[:,-2])>=0.1)
    names=np.array(list(CL)); typ=np.where(ok,names[top],'unassigned')
    r={'gsm':gsm,'sample':t,'group':grp,'cells_raw':n0,'cells_QC':int(keep.sum()),'median_counts_QC':float(np.median(tt)),'pct_typed':float(ok.mean()*100)}
    for k in list(CL)+['unassigned']: r['frac_'+k]=float((typ==k).mean())
    fr.append(r)
    for k in list(CL):
        m=typ==k
        for h in HEAD:
            pb.append({'gsm':gsm,'group':grp,'type':k,'gene':h,'n_cells':int(m.sum()),'counts':int(c[m,g.index(h)].sum()),'total':int(tt[m].sum())})
fr=pd.DataFrame(fr); fr.to_csv('section_composition.csv',index=False)
pb=pd.DataFrame(pb); pb['cpm']=pb.counts/pb.total.clip(lower=1)*1e6; pb.to_csv('pseudobulk_headline_genes_by_section_type.csv',index=False)
# group comparisons
def perm_p(a,b):  # exact permutation, difference in means of log2(cpm+1) ; a,b arrays len3
    x=np.concatenate([a,b]);obs=abs(a.mean()-b.mean());ps=[]
    for comb in itertools.combinations(range(6),3):
        i=list(comb);j=[k for k in range(6) if k not in i]
        ps.append(abs(x[i].mean()-x[j].mean()))
    return float(np.mean(np.array(ps)>=obs-1e-12))
out=[]
for k in CL:
  for h in HEAD:
    s=pb[(pb.type==k)&(pb.gene==h)]
    def v(gr): return np.log2(s[s.group==gr].sort_values('gsm').cpm.values+1)
    nc={gr:s[s.group==gr].n_cells.values.tolist() for gr in ['Sham','Irradiated','Hydrogel']}
    for a,b in [('Irradiated','Sham'),('Hydrogel','Irradiated')]:
        va,vb=v(a),v(b)
        out.append({'type':k,'gene':h,'contrast':f'{a}_vs_{b}','mean_cpm_a':float(np.mean(2**va-1)),'mean_cpm_b':float(np.mean(2**vb-1)),'log2FC_of_group_mean_cpm':float(np.log2((np.mean(2**va-1)+1)/(np.mean(2**vb-1)+1))),'perm_p_exact':perm_p(va,vb),'min_possible_p':0.1,'n_cells_a':nc[a],'n_cells_b':nc[b],'min_cells_any_section':int(min(nc[a]+nc[b]))})
o=pd.DataFrame(out); o.to_csv('headline_gene_sample_level.csv',index=False)
pd.set_option('display.width',250,'display.max_columns',30,'display.max_rows',200)
print(fr.drop(columns=['cells_raw']).round(3).to_string())
print(o.round(3).to_string())
