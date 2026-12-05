# GSE314531 (Baker lab, Xenium 5k mouse salivary gland): FIRST LOOK, NOT FINISHED
Internal only. Free compute, streamed; nothing client-facing.

Group mapping: treatment labels from GEO sample records (Sham x3, Irradiated x3, Hydrogel x3; paper calls Hydrogel "Ep-FH"). Whether the 9 samples are 9 animals or sections of fewer animals is UNVERIFIED. n = sections.
Panel: 5,006 gene-expression probes only. Classic markers (Krt5/8/14/18, Acta2, Dcn, Col3a1, Lyz2, Cd74...) are NOT on the panel. Typing uses 8 coarse classes from available markers (see analyze.py), argmax with margin 0.1. Not validated against the authors' annotation.
QC: >=100 counts and >=20 detected genes. Typing is a rough marker-score call.
Part (a): pseudobulk CPM per section x class (summed counts / summed counts). log2FC = log2((mean CPM a +1)/(mean CPM b +1)). Exact permutation test on 3 v 3 sections: smallest possible two-sided p = 0.1. No FDR claims, no multiple-testing correction. Headline genes only (5).
Part (b): SHAM_CONTROL only. qv>=20, gene probes only, cell_id != UNASSIGNED. A = default cell_id transcripts; B = overlaps_nucleus==1 only. Option C (nearest nucleus) NOT done. No re-segmentation. B is a harsh sensitivity bound (nuclear transcripts only), not a better segmentation. The >=20 genes filter was not applied in part (b).
Files: section_composition.csv, headline_gene_sample_level.csv, pseudobulk_headline_genes_by_section_type.csv, partb_summary.csv, partb_class_transition_matrix.csv, partb_composition_A_vs_B.csv, scripts.
Concordance: paper directions taken from the text of PMC13594895 (Figs 3, 4, 6). Effect sizes and Adgrg1/Stat6 were not checked (heatmaps not read). Adgrg1/Stat6 not extracted here.
JSONs: composition.json, deg.json for the portal; deg padj = exact permutation p, not FDR.
