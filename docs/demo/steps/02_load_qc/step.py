
import json, os, glob
import numpy as np, scipy.io, scipy.sparse as sp
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
f = json.load(open("fetch.json"))
pref = f["prefix"]
def find(kind):
    return glob.glob("data/%s_%s.*.gz" % (pref, kind))[0]
X = sp.csr_matrix(scipy.io.mmread(find("matrix"))).T.tocsr()  # cells x genes
genes = [l.split("\t")[1] if len(l.split("\t")) > 1 else l.split("\t")[0] for l in __import__("gzip").open(find("features"), "rt")]
barcodes = [l.strip() for l in __import__("gzip").open(find("barcodes"), "rt")]
totals = np.asarray(X.sum(1)).ravel()
ndet = np.asarray((X > 0).sum(1)).ravel()
fig, ax = plt.subplots(1, 2, figsize=(9, 3.6))
for a, v, t in ((ax[0], totals, "UMIs per cell"), (ax[1], ndet, "Genes detected per cell")):
    a.hist(v[v > 0], bins=60, color="#35d0a5", edgecolor="none")
    a.set_title(t, fontsize=10); a.set_facecolor("#0d1311")
fig.patch.set_facecolor("#0b0f0e")
for a in ax: a.tick_params(colors="#93a69d"); [s.set_color("#1f2b26") for s in a.spines.values()]
fig.tight_layout(); fig.savefig("steps/02_load_qc/qc.png", dpi=130, facecolor=fig.get_facecolor())
sp.save_npz("data/X_raw.npz", X)
json.dump(barcodes, open("data/barcodes.json", "w")); json.dump(genes, open("data/genes.json", "w"))
print("RESULT " + json.dumps({
    "n_cells": int(X.shape[0]), "n_genes": int(X.shape[1]),
    "median_genes_per_cell": float(np.median(ndet)), "median_umis_per_cell": float(np.median(totals)),
    "claim_cells": ["%d cells x %d genes loaded; median %.0f genes/cell" % (X.shape[0], X.shape[1], np.median(ndet)), "steps/02_load_qc/qc.png"]}))
