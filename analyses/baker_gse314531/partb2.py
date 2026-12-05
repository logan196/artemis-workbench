import pandas as pd,numpy as np
CL={'acinar':'Amy1 Aqp5 Bhlha15 Smgc Pip','ductal_epithelial':'Cdh1 Epcam Sox9 Cftr Aqp3 Kit','myoepi_pericyte_SMC':'Pdgfrb Myh11 Actg2 Tagln Cnn1 Nes',
'fibroblast':'Col1a1 Col1a2 Pdgfra Lum Fn1','endothelial':'Pecam1 Cdh5 Kdr Flt1','myeloid':'Cd68 Csf1r Adgre1 Itgam Cd14',
'lymphoid_T_B_NK':'Cd3e Cd79a Cd19 Il7r Cd8a Cd4 Foxp3 Ncr1 Klrb1c Gzma','neural_glia':'S100b Sox10 Gfap Tubb3'}
T=pd.read_pickle('T.pkl');M=pd.read_pickle('M.pkl')
T.columns=[int(c) for c in T.columns]
totA=T.sum(1); totB=T[1]
cells=totA.index; cat=pd.Categorical(M.cell_id,categories=cells)
M['ci']=cat.codes
genes=sorted(set(sum([v.split() for v in CL.values()],[])))
def mat(mask):
    m=M[mask]; P=m.pivot_table(index='ci',columns='feature_name',values='n',aggfunc='sum',fill_value=0).reindex(range(len(cells)),fill_value=0)
    return P.reindex(columns=genes,fill_value=0)
CA=mat(M.overlaps_nucleus>=0); CB=mat(M.overlaps_nucleus==1)
def typ(C,tot):
    S=np.zeros((len(C),len(CL)))
    for j,v in enumerate(CL.values()):
        S[:,j]=np.log1p(C[v.split()].values/np.maximum(tot.values,1)[:,None]*1000).mean(1)
    s=np.sort(S,1); ok=(s[:,-1]>0)&((s[:,-1]-s[:,-2])>=0.1)
    return np.where(ok,np.array(list(CL))[S.argmax(1)],'unassigned')
tA=typ(CA,totA); tB=typ(CB,totB)
qcA=totA.values>=100; qcB=totB.values>=100
d=pd.DataFrame({'A':tA,'B':tB,'qcA':qcA,'qcB':qcB})
both=d[d.qcA&d.qcB]; 
res={'cells_with_assigned_transcripts':len(d),'cells_QC_A(>=100 tx)':int(qcA.sum()),'cells_QC_B(>=100 nuclear tx)':int(qcB.sum()),
'pct_QC_A_cells_lost_under_B':float((qcA&~qcB).sum()/qcA.sum()*100),'median_tx_per_cell_A':float(np.median(totA[qcA])),'median_tx_per_cell_B_among_QC_A':float(np.median(totB[qcA])),
'frac_transcripts_overlapping_nucleus':float(totB.sum()/totA.sum()),
'pct_class_changed_among_cells_QC_both':float((both.A!=both.B).mean()*100),
'pct_class_changed_among_typed_in_both':float((both[(both.A!='unassigned')&(both.B!='unassigned')].A!=both[(both.A!='unassigned')&(both.B!='unassigned')].B).mean()*100),
'pct_typed_A':float((d[d.qcA].A!='unassigned').mean()*100),'pct_typed_B':float((d[d.qcB].B!='unassigned').mean()*100)}
pd.Series(res).to_csv('partb_summary.csv',header=['value'])
ct=pd.crosstab(both.A,both.B); ct.to_csv('partb_class_transition_matrix.csv'); 
comp=pd.DataFrame({'A_frac':d[d.qcA].A.value_counts(normalize=True),'B_frac':d[d.qcB].B.value_counts(normalize=True)}).fillna(0); comp.to_csv('partb_composition_A_vs_B.csv')
pd.set_option('display.width',200)
print(pd.Series(res).round(3));print(ct);print(comp.round(4))
