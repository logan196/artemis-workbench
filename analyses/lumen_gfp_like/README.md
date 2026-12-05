# LUMEN first look: GFP-like (PF01353) homolog search. NOT FINISHED.
- 10 Aequorea FP coding sequences (GenBank MN114103-MN114112, Lambert et al. 2020 PLoS Biol) translated; all 10 hit Pfam PF01353.29 (E 1e-54 to 1e-65): the domain call is valid for the known FPs.
- Hydractinia symbiolongicarpus RefSeq HSymV2.1 proteome (GCF_029227915.1, 28,497 proteins): 0 PF01353 hits at E<=1e-3; 1 weak hit at E<=10 (HDAC8-like, E 0.06, not GFP-like). phmmer with the 10 FPs: 0 hits.
- Clytia hemisphaerica RefSeq proteome (GCF_902728285.1, 26,999 proteins): 15 PF01353 hits, all annotated GFP-like (some are isoforms of the same gene). See clytia_pf01353_hits.tsv.
- Limits: RefSeq annotation only (a gene missing from the assembly or annotation would be missed); no genome-level tblastn; no alignment, no tree (no free MAFFT/IQ-TREE in this environment), so no conserved/unique claim; no photoprotein (aequorin, EF-hand) analysis; no expression analysis.
