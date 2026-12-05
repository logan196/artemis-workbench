"""The pipeline. Each step is written to disk as step.py and executed, so the
Code view shows exactly what ran. Steps read run.json from the run dir (cwd)."""

FETCH = r'''
import json, os, re, urllib.request, gzip, shutil
meta = json.load(open("run.json"))
acc = meta["accession"]
stub = re.match(r"(GSE\d+?)\d{3}$", acc).group(1) + "nnn"
base = "https://ftp.ncbi.nlm.nih.gov/geo/series/%s/%s" % (stub, acc)
E = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
import urllib.parse
ids = json.loads(urllib.request.urlopen(E + "esearch.fcgi?db=gds&retmode=json&term=" + urllib.parse.quote(acc + "[Accession]"), timeout=30).read())["esearchresult"]["idlist"]
info = {}
if ids:
    j = json.loads(urllib.request.urlopen(E + "esummary.fcgi?db=gds&retmode=json&id=" + ids[0], timeout=30).read())["result"]
    info = j[ids[0]]
listing = urllib.request.urlopen(base + "/suppl/", timeout=30).read().decode()
files = re.findall(r'href="([^"?][^"]*)"', listing)
files = [f for f in files if not f.startswith("/") and not f.startswith("http")]
pref = meta.get("prefix")
trios = {}
for f in files:
    m = re.match(r"(.+)_(barcodes|features|matrix)\.(tsv|mtx)\.gz$", f)
    if m:
        trios.setdefault(m.group(1), {})[m.group(2)] = f
if not trios:
    raise SystemExit("No 10x-style matrix trios in this accession. Unsupported layout for the MVP.")
chosen = pref if pref in trios else (next((t for t in sorted(trios) if pref and pref in t), None) or sorted(trios)[0])
os.makedirs("data", exist_ok=True)
got = {}
for kind in ("barcodes", "features", "matrix"):
    fn = trios[chosen][kind]
    out = os.path.join("data", fn)
    if not os.path.exists(out):
        print("downloading", fn)
        with urllib.request.urlopen(base + "/suppl/" + fn, timeout=300) as r, open(out, "wb") as w:
            shutil.copyfileobj(r, w)
    got[kind] = fn
json.dump({"accession": acc, "prefix": chosen, "files": got, "available_prefixes": sorted(trios),
           "title": info.get("title", ""), "organism": info.get("taxon", ""),
           "n_samples": info.get("n_samples", ""), "geo_url": "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=" + acc,
           "ftp_base": base + "/suppl/"}, open("fetch.json", "w"), indent=1)
print("RESULT " + json.dumps({
    "dataset_title": info.get("title", ""),
    "organism": info.get("taxon", ""),
    "sample_prefix": chosen,
    "claim_dataset": ["Dataset %s (%s), prefix %s, %s samples" % (acc, info.get("title", ""), chosen, info.get("n_samples", "")), "fetch.json"]}))
'''

LOAD_QC = r'''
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
'''

EMBED = r'''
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
X = X[keep]
cell_sample = None
if os.path.exists("data/cell_sample.json"):
    cell_sample = [v for v, k in zip(json.load(open("data/cell_sample.json")), keep) if k]
barcodes = [b for b, k in zip(barcodes, keep) if k]
tot = np.asarray(X.sum(1)).ravel(); tot[tot == 0] = 1
N = (sp.diags((1e4 / tot).astype(np.float32)) @ X.astype(np.float32)).tocsr()
N.data = np.log1p(N.data)
mean = np.asarray(N.mean(0)).ravel()
sq = np.asarray(N.power(2).mean(0)).ravel()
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
    cw = csv.writer(w); cw.writerow(["barcode", "x", "y", "cluster"] + (["sample"] if cell_sample else []))
    for i, (b, (x, y), c) in enumerate(zip(barcodes, xy, cl)):
        cw.writerow([b, round(float(x), 4), round(float(y), 4), int(c)] + ([cell_sample[i]] if cell_sample else []))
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
'''

MARKERS = r'''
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
if rows and "sample" in rows[0]:
    sa = np.array([r["sample"] for r in rows])
    ss = sorted(set(sa))
    if len(ss) == 2:
        s0, s1 = ss
        programs = {}
        for c in range(8):
            m = cl == c
            i0 = m & (sa == s0); i1 = m & (sa == s1)
            a = np.asarray(N[i0].mean(0)).ravel() if i0.any() else np.zeros(N.shape[1])
            b = np.asarray(N[i1].mean(0)).ravel() if i1.any() else np.zeros(N.shape[1])
            fc = np.log1p(a * 100) - np.log1p(b * 100)
            up0 = np.argsort(fc)[::-1][:8]; up1 = np.argsort(fc)[::-1][:0:-1][:8]
            programs[str(c)] = {"up_in_" + s0: [genes[i] for i in up0], "up_in_" + s1: [genes[i] for i in up1]}
        json.dump(programs, open("data/programs.json", "w"), indent=1)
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
'''

AUDIT = r'''
import csv, json
meta = json.load(open("run.json"))
rows = list(csv.DictReader(open("data/cells.csv")))
sizes = sorted([sum(1 for r in rows if r["cluster"] == str(c)) for c in range(8)], reverse=True)
expect = sorted([s for st in meta["steps"] if st["name"] == "embed" for s in st["result"]["cluster_sizes"]], reverse=True)
ok = sizes == expect
if not ok:
    raise SystemExit("audit mismatch: %s vs %s" % (sizes, expect))
print("RESULT " + json.dumps({
    "audit": "passed",
    "claim_audit": ["Independent re-check: cluster sizes recomputed from cells.csv match the embed step (%s)" % sizes, "steps/05_audit/step.py"]}))
'''

def run_all(run):
    from workbench import portal, report, spatial
    if spatial.looks_spatial(run.meta["accession"]):
        return spatial.run_spatial(run)
    run.meta["status"] = "running"; run.save()
    run.emit("run", "Run started. Depth: %s" % run.meta.get("depth", "standard"))
    steps = [(1, "fetch", FETCH), (2, "load_qc", LOAD_QC), (3, "embed", EMBED), (4, "markers", MARKERS)]
    if run.meta.get("depth") == "audited":
        steps.append((5, "audit", AUDIT))
    for n, name, code in steps:
        run.run_step(n, name, code)
    n = steps[-1][0] + 1
    run.emit("step", "Step %d: portal" % n, step="portal", status="running")
    portal.build(run.dir)
    run.meta.setdefault("steps", []).append({"n": n, "name": "portal", "dir": "portal", "status": "done"})
    run.save(); run.emit("step", "Portal built.", step="portal", status="done")
    run.emit("step", "Step %d: report" % (n + 1), step="report", status="running")
    report.build(run.dir)
    run.meta["steps"].append({"n": n + 1, "name": "report", "dir": ".", "status": "done"})
    run.meta["status"] = "done"; run.save()
    run.emit("run", "Run complete. Report and portal ready.", status="done")
