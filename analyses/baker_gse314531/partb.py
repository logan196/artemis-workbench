import pyarrow.parquet as pq, pyarrow.compute as pc, pandas as pd, numpy as np
CL={'acinar':'Amy1 Aqp5 Bhlha15 Smgc Pip','ductal_epithelial':'Cdh1 Epcam Sox9 Cftr Aqp3 Kit','myoepi_pericyte_SMC':'Pdgfrb Myh11 Actg2 Tagln Cnn1 Nes',
'fibroblast':'Col1a1 Col1a2 Pdgfra Lum Fn1','endothelial':'Pecam1 Cdh5 Kdr Flt1','myeloid':'Cd68 Csf1r Adgre1 Itgam Cd14',
'lymphoid_T_B_NK':'Cd3e Cd79a Cd19 Il7r Cd8a Cd4 Foxp3 Ncr1 Klrb1c Gzma','neural_glia':'S100b Sox10 Gfap Tubb3'}
mk=set(sum([v.split() for v in CL.values()],[]))
f=pq.ParquetFile('tx.parquet'); M=[];T=[]; n_in=0;n_keep=0
for i in range(f.metadata.num_row_groups):
    t=f.read_row_group(i,columns=['cell_id','overlaps_nucleus','feature_name','qv','is_gene','nucleus_distance']).to_pandas()
    n_in+=len(t)
    t=t[(t.qv>=20)&t.is_gene&(t.cell_id!='UNASSIGNED')&~t.feature_name.str.startswith(('NegControl','BLANK_','Unassigned','Deprecated','antisense'))]
    n_keep+=len(t)
    T.append(t.groupby(['cell_id','overlaps_nucleus']).size().rename('n').reset_index())
    M.append(t[t.feature_name.isin(mk)].groupby(['cell_id','overlaps_nucleus','feature_name']).size().rename('n').reset_index())
    if i%20==0: print(i,flush=True)
T=pd.concat(T).groupby(['cell_id','overlaps_nucleus']).n.sum().unstack(fill_value=0)
M=pd.concat(M).groupby(['cell_id','overlaps_nucleus','feature_name']).n.sum().reset_index()
T.to_pickle('T.pkl'); M.to_pickle('M.pkl'); print('rows in',n_in,'kept',n_keep,'cells',len(T))
