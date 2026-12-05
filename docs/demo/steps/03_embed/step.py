
import json, os
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.decomposition import TruncatedSVD
from sklearn.cluster import KMeans
X = sp.load_npz("data/X_raw.npz").tocsr()
genes = json.load(open("data/genes.json")); barcodes = json.load(open("data/barcodes.json"))
ndet = np.asarray((X > 0).sum(1)).ravel()
keep = ndet >= 200
X = X[keep]; barcodes = [b for b, k in zip(barcodes, keep) if k]
tot = np.asarray(X.sum(1)).ravel(); tot[tot == 0] = 1
N = sp.diags(1e4 / tot) @ X
N.data = np.log1p(N.data)
mean = np.asarray(N.mean(0)).ravel()
sq = np.asarray(N.multiply(N).mean(0)).ravel()
var = sq - mean ** 2
disp = var / (mean + 1e-9)
hvg = np.argsort(disp)[::-1][:2000]
D = N[:, hvg].toarray().astype(np.float32)
D -= D.mean(0)
pc = TruncatedSVD(n_components=min(30, D.shape[1] - 1), random_state=7).fit_transform(D)
try:
    import umap
    xy = umap.UMAP(n_neighbors=15, min_dist=0.3, random_state=7).fit_transform(pc)
    method = "UMAP"
except Exception:
    xy = pc[:, :2]; method = "PCA"
km = KMeans(n_clusters=8, n_init=10, random_state=7).fit(pc)
cl = km.labels_
sp.save_npz("data/X_norm.npz", N)
np.save("data/hvg.npy", hvg)
import csv
with open("data/cells.csv", "w", newline="") as w:
    cw = csv.writer(w); cw.writerow(["barcode", "x", "y", "cluster"])
    for b, (x, y), c in zip(barcodes, xy, cl): cw.writerow([b, round(float(x), 4), round(float(y), 4), int(c)])
sizes = [int((cl == i).sum()) for i in range(8)]
cmap = plt.cm.gist_earth
fig, ax = plt.subplots(figsize=(6.4, 5.6))
for i in range(8):
    m = cl == i
    ax.scatter(xy[m, 0], xy[m, 1], s=3, color=cmap(i / 8), label="C%d (%d)" % (i, m.sum()), linewidths=0)
ax.legend(markerscale=3, fontsize=7, frameon=False, loc="upper right")
ax.set_xticks([]); ax.set_yticks([])
ax.set_title("%s, 8 clusters, %d cells" % (method, len(cl)), fontsize=10, color="#93a69d")
fig.patch.set_facecolor("#0b0f0e"); ax.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/03_embed/embedding.png", dpi=140, facecolor=fig.get_facecolor())
print("RESULT " + json.dumps({
    "cells_after_qc": int(X.shape[0]), "hvg": 2000, "embedding": method, "cluster_sizes": sizes,
    "claim_embed": ["%d cells after QC embedded with %s into 8 clusters (%s cells)" % (X.shape[0], method, "-".join(map(str, sizes))), "steps/03_embed/embedding.png"]}))
