# GSE282123 (Xenium FFPE colitis), unsupervised first pass

Public data only. Stream-extract cell_feature_matrix.h5 and cells.csv.gz from each GEO sample tar.gz (pull.py), cluster 100k pooled cells from the four 290-gene runs (s1.py, Leiden res 0.8), project all cells (s2.py).
No patient, diagnosis or response labels exist in the deposit, so no response analysis has been run. Cell-type names are marker-based guesses, not validated.
Held-out slide label recovery 0.92 (permuted null 0.08, majority baseline 0.14). Replicate composition Spearman 0.96 and 0.998.
