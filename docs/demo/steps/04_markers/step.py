
import json
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
N = sp.load_npz("data/X_norm.npz").tocsr()
genes = json.load(open("data/genes.json"))
import csv
rows = list(csv.DictReader(open("data/cells.csv")))
cl = np.array([int(r["cluster"]) for r in rows])
markers = {}
for c in range(8):
    m = cl == c
    a = np.asarray(N[m].mean(0)).ravel()
    b = np.asarray(N[~m].mean(0)).ravel()
    fc = np.log1p(a * 100) - np.log1p(b * 100)
    top = np.argsort(fc)[::-1][:10]
    markers[str(c)] = [{"gene": genes[i], "score": round(float(fc[i]), 3)} for i in top]
json.dump(markers, open("data/markers.json", "w"), indent=1)
topg = []
for c in range(8):
    for mk in markers[str(c)][:5]:
        if mk["gene"] not in topg: topg.append(mk["gene"])
gi = [genes.index(g) for g in topg]
M = np.zeros((len(gi), 8))
for c in range(8):
    M[:, c] = np.asarray(N[cl == c][:, gi].mean(0)).ravel()
M = M / (M.max(0, keepdims=True) + 1e-9)
fig, ax = plt.subplots(figsize=(6.4, 7.2))
ax.imshow(M, aspect="auto", cmap="viridis")
ax.set_xticks(range(8)); ax.set_xticklabels(["C%d" % c for c in range(8)])
ax.set_yticks(range(len(gi))); ax.set_yticklabels(topg, fontsize=6)
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d")
fig.tight_layout(); fig.savefig("steps/04_markers/markers.png", dpi=140, facecolor=fig.get_facecolor())
lead = {c: markers[str(c)][0]["gene"] for c in range(8)}
print("RESULT " + json.dumps({
    "lead_markers": lead,
    "claim_markers": ["Top markers per cluster computed (lead: %s)" % ", ".join("C%d:%s" % (c, g) for c, g in lead.items()), "steps/04_markers/markers.png"]}))
