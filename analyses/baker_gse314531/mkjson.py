import pandas as pd,json
fr=pd.read_csv('section_composition.csv'); o=pd.read_csv('headline_gene_sample_level.csv')
mp={'acinar':'acinar','ductal_epithelial':'ductal','endothelial':'endothelial','neural_glia':'glial','myeloid':'macrophage','myoepi_pericyte_SMC':'myoepithelial','lymphoid_T_B_NK':'nk','fibroblast':'stromal'}
gm={'Sham':'SHAM','Irradiated':'IR','Hydrogel':'EPFH'}
samples=[{'id':r.gsm,'label':r['sample'],'group':gm[r.group],'fractions':{v:round(float(r['frac_'+k]),5) for k,v in mp.items()},'unassigned':round(float(r.frac_unassigned),5)} for _,r in fr.iterrows()]
json.dump({'note':'FIRST LOOK, NOT FINISHED. Fractions are shares of QC-passing cells (>=100 counts, >=20 genes) per section, typed by marker-score argmax on the 5,006-gene Xenium panel; the "unassigned" share is not shown in the 8 classes. Typing is unvalidated against the authors\' annotation. Approximations: myeloid is shown as macrophage; lymphoid T/B/NK is shown as nk; fibroblast as stromal. Group labels come from GEO treatment fields; whether sections are separate animals is unverified.','samples':samples},open('composition.json','w'),indent=1)
cn={'acinar':'Acinar','ductal_epithelial':'Ductal','endothelial':'Endothelial','neural_glia':'Glial','myeloid':'Macrophage','myoepi_pericyte_SMC':'Myoepithelial','lymphoid_T_B_NK':'NK','fibroblast':'Stromal'}
cm={'Irradiated_vs_Sham':'IR vs SHAM','Hydrogel_vs_Irradiated':'IR+Ep-FH vs IR'}
cons=[]
for (t,c),g in o.groupby(['type','contrast']):
    g=g.sort_values('perm_p_exact')
    cons.append({'cls':cn[t],'name':cm[c],'note':'Section-level pseudobulk (3 v 3 sections), headline genes only. lfc = log2 of group-mean CPM (+1). padj field holds the exact permutation p, NOT an FDR; smallest achievable value is 0.1. First look, not finished.','genes':[{'g':r.gene,'lfc':round(float(r.log2FC_of_group_mean_cpm),3),'padj':float(r.perm_p_exact),'p_type':'exact permutation p (min 0.1), not FDR'} for r in g.itertuples()]})
json.dump({'contrasts':cons},open('deg.json','w'),indent=1)
# concordance
paper=[('acinar','Ccn1','IR up, Ep-FH down'),('acinar','Sphk1','IR up, Ep-FH down'),('ductal_epithelial','Kremen2','IR down, Ep-FH up'),('ductal_epithelial','Robo2','IR down, Ep-FH up'),('myeloid','Wfdc18','IR up, Ep-FH reverses (macrophage)')]
rows=[]
for t,g,d in paper:
    a=o[(o.type==t)&(o.gene==g)].set_index('contrast')
    ir=a.loc['Irradiated_vs_Sham'];hy=a.loc['Hydrogel_vs_Irradiated']
    up='up' in d.split(',')[0]
    c1=(ir.log2FC_of_group_mean_cpm>0)==up; c2=(hy.log2FC_of_group_mean_cpm<0)==up
    rows.append({'class':t,'gene':g,'paper_direction':d,'IR_vs_Sham_log2FC':round(ir.log2FC_of_group_mean_cpm,3),'IR_perm_p':ir.perm_p_exact,'EpFH_vs_IR_log2FC':round(hy.log2FC_of_group_mean_cpm,3),'EpFH_perm_p':hy.perm_p_exact,'IR_direction_concordant':bool(c1),'EpFH_direction_concordant':bool(c2),'paper_effect_size':'not stated in text; Fig 3/4/6 heatmaps and Fig S8/S9 not checked'})
r=pd.DataFrame(rows);r.to_csv('concordance_vs_paper.csv',index=False);print(r.drop(columns='paper_effect_size').to_string())
