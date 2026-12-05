import os
"""Full-depth layer for spatial runs: annotated single-cell reference (marker-validated),
cell2location spot deconvolution, LIANA+ crosstalk with permutation p-values, niche naming,
and anatomical-permutation adversarial flags. Each step is a real script on disk."""

MARKER_SETS = {
    "Hepatocyte": ["Alb", "Ttr", "Apoa1", "Serpina1c"],
    "Endothelial": ["Pecam1", "Kdr", "Stab2", "Lyve1", "Vwf"],
    "Stellate": ["Acta2", "Col1a1", "Col3a1", "Pdgfrb", "Lrat", "Des"],
    "Macrophage": ["Marco", "Clec4f", "Adgre1", "Cd68", "C1qa"],
    "Cholangiocyte": ["Krt19", "Epcam", "Sox9"],
    "T/NK": ["Cd3e", "Nkg7", "Cd8a", "Cd3d"],
    "B cell": ["Cd79a", "Ms4a1", "Cd19"],
    "Dendritic": ["Xcr1", "Clec9a", "Itgax"],
    "Mesothelial": ["Msln", "Upk3b", "Wt1"],
}

REFBUILD = r'''
import json, os, re, glob, gzip, subprocess, tarfile
import numpy as np, scipy.io, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
meta = json.load(open("run.json"))
MARKERS = json.load(open("data/marker_sets.json"))
os.makedirs("data/ref", exist_ok=True)
STUBS = {"GSE305330": "scRNA", "GSE305331": "snRNA"}
def ensure(acc):
    tar = os.path.join("data/ref", acc + "_RAW.tar")
    url = "https://ftp.ncbi.nlm.nih.gov/geo/series/%s/%s/suppl/%s_RAW.tar" % (re.match(r"(GSE\d+?)\d{3}$", acc).group(1) + "nnn", acc, acc)
    import time as _t
    want = 0
    for _ in range(10):
        h = subprocess.run(["curl", "-sI", "-m", "30", url], capture_output=True, text=True).stdout
        m = re.search(r"content-length:\s*(\d+)", h, re.I)
        if m:
            want = int(m.group(1)); break
        _t.sleep(3)
    if not want:
        raise SystemExit("cannot read size of " + url)
    for attempt in range(400):  # NCBI resets long transfers; resume until the file is exactly the advertised size
        have = os.path.getsize(tar) if os.path.exists(tar) else 0
        if have == want:
            break
        print("downloading", acc, have, "/", want, flush=True)
        subprocess.run(["curl", "-s", "-C", "-", "--connect-timeout", "20", "-o", tar, url])
        _t.sleep(1)
    else:
        raise SystemExit("download did not complete: " + acc)
    outdir = os.path.join("data/ref", acc)
    if not os.path.isdir(outdir):
        os.makedirs(outdir)
        with tarfile.open(tar) as t:
            t.extractall(outdir)
    return outdir
Xs, genes_ref, labels_src, pre_labels = [], None, [], []
import pandas as pd
CAP = 4000  # cells read per sample, then stratified by cell type (this box has 2 GB RAM and 2 CPUs)
PER_TYPE = 150  # max cells kept per type per sample, so rare stellate/endothelial cells are not drowned by hepatocytes
types_all = sorted(MARKERS)
def annotate(Xr, g):
    gi = {}
    for j, gn in enumerate(g): gi.setdefault(gn, j)
    n = np.asarray(Xr.sum(1)).ravel(); n[n == 0] = 1
    Nn = (sp.diags((1e4 / n).astype(np.float32)) @ Xr).tocsr(); Nn.data = np.log1p(Nn.data)
    S = np.zeros((Xr.shape[0], len(types_all)), dtype=np.float32)
    for t, ms in MARKERS.items():
        jj = [gi[m] for m in ms if m in gi]
        if jj: S[:, types_all.index(t)] = np.asarray(Nn[:, jj].mean(1)).ravel()
    top = np.argsort(S, axis=1)[:, -2:]
    mar = S[np.arange(len(S)), top[:, 1]] - S[np.arange(len(S)), top[:, 0]]
    return [types_all[a] if m > 0.15 else "Other" for a, m in zip(top[:, 1], mar)]
rng = np.random.default_rng(7)
def lean_mtx(mz, g):
    """Stream a gz MatrixMarket file twice. Pass 1: per-barcode detected genes, total counts and marker-gene counts,
    so every barcode is typed by canonical markers (not just a random few thousand). Then keep up to PER_TYPE cells per
    type (random within type). Pass 2: collect only those cells. Memory stays small on a 2 GB box."""
    nskip = 0
    with gzip.open(mz, "rt") as f:
        line = f.readline(); nskip = 1
        while line.startswith("%"):
            line = f.readline(); nskip += 1
        ng, nb, nnz = [int(x) for x in line.split()]
    gi = {}
    for j, gn in enumerate(g): gi.setdefault(gn, j)
    mk_rows = {}
    for t, ms in MARKERS.items():
        for m in ms:
            if m in gi: mk_rows.setdefault(gi[m], set()).add(types_all.index(t))
    mk_idx = np.array(sorted(mk_rows)); mk_pos = -np.ones(ng, dtype=np.int64); mk_pos[mk_idx] = np.arange(len(mk_idx))
    nd = np.zeros(nb, dtype=np.int32); tot = np.zeros(nb, dtype=np.float64)
    mr, mc, mv = [], [], []
    for ch in pd.read_csv(mz, sep=" ", skiprows=nskip, header=None, chunksize=4_000_000, dtype=np.float32):
        gg = ch[0].values.astype(np.int64) - 1; bb = ch[1].values.astype(np.int64) - 1; vv = ch[2].values
        nd += np.bincount(bb, minlength=nb).astype(np.int32); tot += np.bincount(bb, weights=vv, minlength=nb)
        m = mk_pos[gg] >= 0
        mr.append(mk_pos[gg][m].astype(np.int32)); mc.append(bb[m].astype(np.int32)); mv.append(vv[m])
    M = sp.csr_matrix((np.concatenate(mv), (np.concatenate(mc), np.concatenate(mr))), shape=(nb, len(mk_idx)))
    t_safe = np.maximum(tot, 1.0)
    Mn = sp.diags((1e4 / t_safe).astype(np.float32)) @ M; Mn = Mn.tocsr(); Mn.data = np.log1p(Mn.data)
    S = np.zeros((nb, len(types_all)), dtype=np.float32)
    for t_i in range(len(types_all)):
        cols = [k for k, j in enumerate(mk_idx) if t_i in mk_rows[j]]
        if cols: S[:, t_i] = np.asarray(Mn[:, cols].mean(1)).ravel()
    gd = nd >= 500
    Z = (S - S[gd].mean(0)) / (S[gd].std(0) + 1e-6)  # per-type z-score: ambient RNA from abundant types no longer wins by default
    zt = np.argmax(Z, axis=1); zmax = Z[np.arange(nb), zt]
    RARE = {"Mesothelial", "Cholangiocyte", "Dendritic"}
    Mb = (M > 0).tocsr()
    nmk = np.zeros((nb, len(types_all)), dtype=np.int16)
    for t_i in range(len(types_all)):
        cols = [k for k, j in enumerate(mk_idx) if t_i in mk_rows[j]]
        if cols: nmk[:, t_i] = np.asarray(Mb[:, cols].sum(1)).ravel()
    hep = types_all.index("Hepatocyte")
    def _ok(i, a, zv):
        t = types_all[a]
        if zv <= (3.0 if t in RARE else 1.5) or S[i, a] < 0.25: return False
        if t != "Hepatocyte":
            if nmk[i, a] < 2: return False          # at least two distinct markers detected
            if Z[i, hep] > 1.5: return False        # hepatocyte-high barcodes are ambient-contaminated, not a second type
        return True
    lab_all = np.array([types_all[a] if _ok(i, a, zv) else "Other" for i, (a, zv) in enumerate(zip(zt, zmax))])
    good = nd >= 500
    sel = []
    for t in sorted(set(lab_all)):
        ii = np.where((lab_all == t) & good)[0]
        rng.shuffle(ii); sel += list(ii[:(60 if t == "Other" else PER_TYPE)])
    sel = np.sort(np.array(sel, dtype=np.int64))
    remap = -np.ones(nb, dtype=np.int64); remap[sel] = np.arange(len(sel))
    rows, cols, vals = [], [], []
    for ch in pd.read_csv(mz, sep=" ", skiprows=nskip, header=None, chunksize=4_000_000, dtype=np.float32):
        c = remap[ch[1].values.astype(np.int64) - 1]
        m = c >= 0
        rows.append(ch[0].values[m].astype(np.int32) - 1); cols.append(c[m].astype(np.int32)); vals.append(ch[2].values[m])
    r = np.concatenate(rows); c = np.concatenate(cols); v = np.concatenate(vals)
    return sp.csr_matrix((v, (c, r)), shape=(len(sel), ng)), int(nb), int(good.sum()), list(lab_all[sel])
for acc, kind in STUBS.items():
    d = ensure(acc)
    feats = sorted(glob.glob(os.path.join(d, "**", "*_features.tsv.gz"), recursive=True))
    for fz in feats:
        pref = fz[:-len("_features.tsv.gz")]
        mz = pref + "_matrix.mtx.gz"
        if not os.path.exists(mz):
            continue
        g = [l.split("\t")[1] if len(l.split("\t")) > 1 else l.split("\t")[0] for l in gzip.open(fz, "rt")]
        X, nbar, ngood, lab = lean_mtx(mz, g)
        if genes_ref is None:
            genes_ref = g
        elif len(g) != len(genes_ref):
            print("skip (gene count differs)", pref); continue
        pre_labels += lab
        Xs.append(X); labels_src += [os.path.basename(pref)] * X.shape[0]
        print(acc, kind, os.path.basename(pref), "kept", X.shape[0], "of", ngood, "barcodes with >=500 genes (", nbar, "total )", flush=True)
X = sp.vstack(Xs).tocsr()
genes = genes_ref
seen, keepj = set(), []
for j, gname in enumerate(genes):
    if gname not in seen:
        seen.add(gname); keepj.append(j)
X = X[:, keepj]; genes = [genes[j] for j in keepj]
tot = np.asarray(X.sum(1)).ravel(); tot[tot == 0] = 1
ndet = np.asarray((X > 0).sum(1)).ravel()
ok = ndet >= 200
X = X[ok]; labels_src = [s for s, k in zip(labels_src, ok) if k]; pre_labels = [l for l, k in zip(pre_labels, ok) if k]
Xraw = X.copy()
N = (sp.diags((1e4 / np.asarray(X.sum(1)).ravel()).astype(np.float32)) @ X.astype(np.float32)).tocsr()
N.data = np.log1p(N.data)
gidx = {g: i for i, g in enumerate(genes)}
types = sorted(MARKERS)
S = np.zeros((X.shape[0], len(types)))
for t, ms in MARKERS.items():
    jj = [gidx[m] for m in ms if m in gidx]
    if jj:
        S[:, types.index(t)] = np.asarray(N[:, jj].mean(1)).ravel()
assign = S.argmax(1)
margin = np.partition(S, -2, axis=1)[:, -1] - np.partition(S, -2, axis=1)[:, -2]
labels = list(pre_labels)  # annotated per sample before stratified subsampling
counts = {t: labels.count(t) for t in sorted(set(labels))}
allm = []
for t in types:
    for m in MARKERS[t]:
        if m not in allm: allm.append(m)
E = np.zeros((len(types), len(allm)))
for i, t in enumerate(types):
    rows = np.array([l == t for l in labels])
    if rows.sum() == 0: continue
    for k, m in enumerate(allm):
        if m in gidx:
            E[i, k] = np.asarray(N[rows][:, gidx[m]].mean(0)).ravel()[0]
E = E / (E.max(0, keepdims=True) + 1e-9)
fig, ax = plt.subplots(figsize=(7.4, 4.6))
ax.imshow(E, aspect="auto", cmap="viridis")
ax.set_xticks(range(len(allm))); ax.set_xticklabels(allm, rotation=90, fontsize=6)
ax.set_yticks(range(len(types))); ax.set_yticklabels(types, fontsize=8)
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d")
fig.tight_layout(); fig.savefig("steps/08_reference/marker_validation.png", dpi=140, facecolor=fig.get_facecolor())
sp.save_npz("data/ref_N.npz", N)
sp.save_npz("data/ref_X.npz", Xraw.astype(np.float32))
json.dump(labels, open("data/ref_labels.json", "w"))
json.dump(genes, open("data/ref_genes.json", "w"))
json.dump({"types": types, "counts": counts}, open("data/ref_meta.json", "w"), indent=1)
print("RESULT " + json.dumps({
    "ref_cells": int(X.shape[0]), "ref_genes": int(X.shape[1]), "type_counts": counts,
    "typing_method": "ambient-aware: per-type z-scored marker score; non-hepatocyte labels also need >=2 distinct markers detected and hepatocyte z<=1.5; score over barcodes with >=500 genes; label if z>1.5 (z>3 for Mesothelial/Cholangiocyte/Dendritic) and mean log1p marker score >=0.25; else Other. Up to 150 cells per type per sample, seeded random.",
    "claim_reference": ["Annotated reference built from the paper's own scRNA+snRNA (%d cells, %d genes); cell types assigned by canonical marker scores, validation matrix in figure" % (X.shape[0], X.shape[1]), "steps/08_reference/marker_validation.png"]}))
'''

C2L = r'''
import json, os
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
import anndata as ad
import cell2location
import csv
N = sp.load_npz("data/ref_X.npz").tocsr()  # RAW counts: cell2location regression needs counts, not log data
genes = json.load(open("data/ref_genes.json"))
labels = json.load(open("data/ref_labels.json"))
types = sorted(set(labels) - {"Other"})
rng = np.random.RandomState(7)
keep = []
for t in types:
    ii = [i for i, l in enumerate(labels) if l == t]
    rng.shuffle(ii)
    keep += ii[:300]
keep = sorted(keep)
ref = ad.AnnData(X=N[keep], obs={"cell_type": [labels[i] for i in keep]}, var={"gene": genes})
ref.var_names = genes
ref.var_names_make_unique()
import pandas as pd, re as _re
from scipy.optimize import nnls
AMBIENT = _re.compile(r"^(Alb|Apo[a-z0-9]+|Mup[0-9]+|Fabp1|Ttr|Serpina[0-9a-z]+|Cyp[0-9a-z]+|Ahsg|Fgb|Fga|Fgg|Rbp4|Trf|Gm[0-9]+|mt-.*)$", _re.I)
# NNLS DECONVOLUTION (not cell2location): cell2location's spatial model needs about 2 h and more than the 2 GB RAM of this
# build machine, so spots are deconvolved by non-negative least squares against type signatures from the paper's own reference.
types_k = sorted(set(labels[i] for i in keep))
Rs = sp.csr_matrix(N[keep]).astype(np.float32)
lab_k = np.array([labels[i] for i in keep])
ref_genes = genes
lib = np.asarray(Rs.sum(1)).ravel(); lib[lib == 0] = 1
Rn = (sp.diags((1e4 / lib).astype(np.float32)) @ Rs).tocsr()
sig = np.stack([np.asarray(Rn[lab_k == t].mean(0)).ravel() for t in types_k], 1)  # genes x types
# informative genes: top 60 by specificity (type mean over mean of other types) per type, minimum mean 1
sel_g = set()
for k in range(sig.shape[1]):
    oth = np.delete(sig, k, 1).mean(1) + 0.5
    sc = sig[:, k] / oth
    cand = np.array([j for j in np.where(sig[:, k] > 1.0)[0] if not AMBIENT.match(genes[j])], dtype=int)  # ambient/hepatocyte genes excluded as signatures
    sel_g |= set(cand[np.argsort(sc[cand])[::-1][:60]].tolist())
sel_g = sorted(sel_g)
sig_g = [ref_genes[j] for j in sel_g]
rows = list(csv.DictReader(open("data/spots.csv")))
_fx = json.load(open("fetch.json"))["samples"]
sid2gsm = {x["name"]: x["id"] for x in _fx}
sids = [x["name"] for x in _fx]
assert [r["sample"] for r in rows] == sorted([r["sample"] for r in rows], key=lambda v: sids.index(v)), "spots.csv order differs from sample order"
sp_genes = json.load(open("data/genes.json"))
Xs = []
obs_sample = []
for sid in sids:
    Xs.append(sp.load_npz("data/X_%s.npz" % sid2gsm[sid]).tocsr())
    obs_sample += [sid] * Xs[-1].shape[0]
Xs = sp.vstack(Xs).tocsr()
seen, kj = set(), []
for j, g in enumerate(sp_genes):
    if g not in seen:
        seen.add(g); kj.append(j)
Xs = Xs[:, kj]; sp_genes = [sp_genes[j] for j in kj]
sp_pos = {g: j for j, g in enumerate(sp_genes)}
use = [(k, sp_pos[g]) for k, g in enumerate(sig_g) if g in sp_pos]
A = sig[[sel_g[k] for k, _ in use]]
Xd = Xs[:, [j for _, j in use]].toarray().astype(np.float64)
tots = np.asarray(Xs.sum(1)).ravel(); tots[tots == 0] = 1
Xn = Xd / tots[:, None] * 1e4
coef = np.zeros((Xn.shape[0], len(types_k)))
for i in range(Xn.shape[0]):
    coef[i], _ = nnls(A, Xn[i])
frac_spot = coef / (coef.sum(1, keepdims=True) + 1e-9)
cells_est = 12 * frac_spot  # relative abundance scaled to the nominal 12 cells per spot; NOT a cell2location posterior
ab = pd.DataFrame(cells_est, columns=types_k)
print("NNLS deconvolution: %d informative genes, %d types, %d spots" % (len(use), len(types_k), Xn.shape[0]), flush=True)
ab.to_csv("data/c2l_abundance.csv")
cl = np.array([int(r["niche"]) for r in rows])
comp = np.zeros((8, ab.shape[1]))
for c in range(8):
    m = cl == c
    if m.sum():
        comp[c] = ab.values[m].mean(0)
frac = comp / (comp.sum(1, keepdims=True) + 1e-9)
names = {}
for c in range(8):
    o = np.argsort(frac[c])[::-1]
    t0, t1 = ab.columns[o[0]], ab.columns[o[1]]
    if frac[c, o[0]] >= 0.35 and frac[c, o[0]] > 1.5 * max(frac[c, o[1]], 1e-9):
        names[str(c)] = str(t0)
    else:
        names[str(c)] = "N%d" % c
json.dump(names, open("data/niche_names.json", "w"), indent=1)
json.dump({t: [round(float(frac[c, i]), 4) for c in range(8)] for i, t in enumerate(ab.columns)}, open("data/niche_composition.json", "w"), indent=1)
fig, ax = plt.subplots(figsize=(7.6, 4.4))
bottom = np.zeros(8)
cmap = plt.cm.tab20
for i, t in enumerate(ab.columns):
    ax.bar(range(8), frac[:, i], bottom=bottom, color=cmap(i % 20), label=t, width=0.75)
    bottom += frac[:, i]
ax.set_xticks(range(8)); ax.set_xticklabels([names[str(c)] for c in range(8)], rotation=30, ha="right", fontsize=8)
ax.legend(fontsize=6, frameon=False, bbox_to_anchor=(1.01, 1), loc="upper left")
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d"); ax.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/09_deconvolve/niche_composition.png", dpi=140, facecolor=fig.get_facecolor())
print("RESULT " + json.dumps({
    "niche_names": names,
    "claim_deconvolution": ["NNLS deconvolution (NOT cell2location; the spatial model did not fit this 2 GB machine) mapped the paper's marker-typed reference cells onto both Visium slides; niches named from estimated composition where one type dominates (>=35%% and 1.5x margin), else kept as N-labels: %s" % ", ".join("%s:%s" % (k, v) for k, v in names.items()), "steps/09_deconvolve/niche_composition.png"]}))
'''

LIANA_LR = r'''
import json
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
import anndata as ad
import liana as li
N = sp.load_npz("data/ref_N.npz").tocsr()
genes = json.load(open("data/ref_genes.json"))
labels = json.load(open("data/ref_labels.json"))
rng = np.random.RandomState(7)
keep = []
for t in sorted(set(labels)):
    ii = [i for i, l in enumerate(labels) if l == t]
    rng.shuffle(ii)
    keep += ii[:2500]
keep = sorted(keep)
adata = ad.AnnData(X=N[keep], obs={"cell_type": [labels[i] for i in keep]})
adata.var_names = genes
adata.var_names_make_unique()
import re as _re
_amb = _re.compile(r"^(Alb|Apo[a-z0-9]+|Mup[0-9]+|Fabp1|Ttr|Serpina[0-9a-z]+|Cyp[0-9a-z]+|Ahsg|Fgb|Fga|Fgg|Rbp4|Trf)$", _re.I)
adata = adata[:, [g for g in adata.var_names if not _amb.match(g)]].copy()  # ambient hepatocyte RNA is not signaling
li.mt.cellphonedb(adata, groupby="cell_type", resource_name="mouseconsensus", expr_prop=0.1, n_perms=100, use_raw=False, inplace=True, verbose=False)
res = adata.uns["liana_res"]
foc = ["Endothelial", "Stellate"]
m = res[(res.source.isin(foc)) | (res.target.isin(foc))]
m = m[(m.cellphone_pvals <= 0.05)].sort_values("lr_means", ascending=False)
both = m[m.source.isin(foc) & m.target.isin(foc)].head(30)
cols = ["source", "target", "ligand", "receptor", "lr_means", "cellphone_pvals"]
rows_out = both[cols].to_dict("records")
for r in rows_out:
    r["lr_means"] = round(float(r["lr_means"]), 3); r["cellphone_pvals"] = float(r["cellphone_pvals"])
json.dump(rows_out, open("data/lr_pairs.json", "w"), indent=1)
wnt = m[((m.ligand.str.lower() == "wnt9b") | (m.receptor.str.lower().isin(["sfrp2", "wnt9b"])) | (m.ligand.str.lower() == "sfrp2"))]
wnt_note = "Wnt9b/Sfrp2-axis pairs in recomputation: " + ("; ".join("%s>%s %s-%s (p=%.3g)" % (r.source, r.target, r.ligand, r.receptor, r.cellphone_pvals) for r in wnt[cols].head(6).itertuples()) if len(wnt) else "none at p<=0.05")
top = both.head(20)
fig, ax = plt.subplots(figsize=(7.8, 5.2))
labels_y = ["%s>%s | %s-%s" % (r.source, r.target, r.ligand, r.receptor) for r in top.itertuples()]
pv = np.clip(top.cellphone_pvals.values, 1e-3, 1)
sz = -np.log10(pv + 1e-9)
ax.scatter(top.lr_means.values, list(range(len(top)))[::-1], s=30 + 90 * sz / sz.max(), c=top.lr_means.values, cmap="viridis")
ax.set_yticks(list(range(len(top)))[::-1]); ax.set_yticklabels(labels_y, fontsize=7)
ax.set_xlabel("LIANA/CellPhoneDB lr_means (size: -log10 permutation p)", fontsize=8, color="#93a69d")
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d"); ax.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/10_crosstalk/lr_top.png", dpi=140, facecolor=fig.get_facecolor())
print("RESULT " + json.dumps({
    "n_pairs_sig": int(len(m)), "top_pair": rows_out[0] if rows_out else None, "wnt_note": wnt_note,
    "claim_crosstalk": ["Endothelial-stellate crosstalk recomputed with LIANA+ (mouseconsensus, 100 label permutations): %d significant pairs; top: %s>%s %s-%s. %s" % (len(m), rows_out[0]["source"], rows_out[0]["target"], rows_out[0]["ligand"], rows_out[0]["receptor"], wnt_note) if rows_out else "no pairs passed filters", "steps/10_crosstalk/lr_top.png"]}))
'''

PERM = r'''
import csv, json
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
N = sp.load_npz("data/X_norm.npz").tocsr()
genes = json.load(open("data/genes.json"))
rows = list(csv.DictReader(open("data/spots.csv")))
cl = np.array([int(r["niche"]) for r in rows])
sa = np.array([r["sample"] for r in rows])
ss = sorted(set(sa))
rng = np.random.RandomState(11)
B = 100
def fc_of(m, s0, s1):
    i0 = m & (sa == s0); i1 = m & (sa == s1)
    a = np.asarray(N[i0].mean(0)).ravel() if i0.any() else np.zeros(N.shape[1])
    b = np.asarray(N[i1].mean(0)).ravel() if i1.any() else np.zeros(N.shape[1])
    return np.log1p(a * 100) - np.log1p(b * 100)
null = np.zeros(B)
for b in range(B):
    perm = np.zeros(len(cl), dtype=int)
    for s in ss:
        idx = np.where(sa == s)[0]
        perm[idx] = rng.permutation(cl[idx])
    mx = 0
    for c in range(8):
        fc = fc_of(perm == c, ss[0], ss[1])
        mx = max(mx, np.abs(fc).max())
    null[b] = mx
thr = np.percentile(null, 95)
flags, real_top = [], {}
for c in range(8):
    fc = fc_of(cl == c, ss[0], ss[1])
    j = np.argmax(np.abs(fc))
    real_top[c] = (genes[j], float(fc[j]))
    if abs(fc[j]) < thr:
        flags.append("N%d top program %s (|fc|=%.2f) does NOT exceed the anatomical-permutation null (p95=%.2f) - flagged" % (c, genes[j], abs(fc[j]), thr))
fig, ax = plt.subplots(figsize=(6.6, 3.6))
ax.hist(null, bins=24, color="#87918f", edgecolor="none", label="permuted null")
for c, (g, v) in real_top.items():
    ax.axvline(abs(v), color="#3cc0ad", alpha=0.5, lw=1)
ax.axvline(thr, color="#e0a84a", lw=2, label="p95 threshold")
ax.legend(fontsize=7, frameon=False)
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d"); ax.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/11_adversarial/permutation_null.png", dpi=140, facecolor=fig.get_facecolor())
print("RESULT " + json.dumps({
    "n_flagged": len(flags), "flags": flags, "null_p95": round(float(thr), 3),
    "claim_adversarial": ["Anatomical permutation check (100 within-slide shuffles): %d of 8 niche programs fall under the p95 null and are flagged: %s" % (len(flags), "; ".join(flags) if flags else "none"), "steps/11_adversarial/permutation_null.png"]}))
'''


RESID = r'''
import csv, json, re
import numpy as np, scipy.sparse as sp, pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
AMB = re.compile(r"^(Alb|Apo[a-z0-9]+|Mup[0-9]+|Fabp1|Ttr|Serpina[0-9a-z]+|Cyp[0-9a-z]+|Ahsg|Fgb|Fga|Fgg|Rbp4|Trf|Gm[0-9]+|mt-.*)$", re.I)
N = sp.load_npz("data/X_norm.npz").tocsr()
genes = json.load(open("data/genes.json"))
rows = list(csv.DictReader(open("data/spots.csv")))
sa = np.array([r["sample"] for r in rows]); ss = sorted(set(sa))
ab = pd.read_csv("data/c2l_abundance.csv", index_col=0)
h = (ab["Hepatocyte"] / ab.sum(1).clip(lower=1e-9)).values
# (a) bookkeeping: collinearity of the NNLS signature matrix (reference type means over specificity genes)
Nr = sp.load_npz("data/ref_N.npz").tocsr(); rg = json.load(open("data/ref_genes.json")); rl = np.array(json.load(open("data/ref_labels.json")))
ts = sorted(set(rl)); lib = np.asarray(Nr.sum(1)).ravel(); lib[lib == 0] = 1
Rn = (sp.diags(1e4 / lib) @ Nr).tocsr()
sig = np.stack([np.asarray(Rn[rl == t].mean(0)).ravel() for t in ts], 1)
sel = set()
for k in range(sig.shape[1]):
    sc = sig[:, k] / (np.delete(sig, k, 1).mean(1) + 0.5)
    cand = np.array([j for j in np.where(sig[:, k] > 1.0)[0] if not AMB.match(rg[j])])
    sel |= set(cand[np.argsort(sc[cand])[::-1][:60]].tolist())
A = sig[sorted(sel)]
An = A / np.linalg.norm(A, axis=0)
cond = float(np.linalg.cond(An))
C = np.corrcoef(A.T); np.fill_diagonal(C, 0)
iu = np.dstack(np.unravel_index(np.argsort(-np.abs(C).ravel()), C.shape))[0]
pairs = []
for i, j in iu:
    if i < j and len(pairs) < 3: pairs.append("%s~%s r=%.2f" % (ts[i], ts[j], C[i, j]))
# (b) residual niches: log expression with hepatocyte fraction (+ sample) regressed out
keepg = [j for j, g in enumerate(genes) if not AMB.match(g)]
Ns = N[:, keepg].tocsc(); Ns.data = np.log1p(Ns.data * 100).astype(np.float32)
mu = np.asarray(Ns.mean(0)).ravel(); m2 = np.asarray(Ns.multiply(Ns).mean(0)).ravel()
top = np.argsort(m2 - mu ** 2)[::-1][:2000]
Xl = Ns[:, top].toarray().astype(np.float64); del Ns
gk = [genes[keepg[j]] for j in top]
D = np.column_stack([np.ones(len(h)), h, h ** 2] + [(sa == s).astype(float) for s in ss[1:]])
beta, *_ = np.linalg.lstsq(D, Xl, rcond=None)
R = Xl - D @ beta
Z = PCA(15, random_state=0).fit_transform(R)
rc = KMeans(6, n_init=10, random_state=0).fit_predict(Z)
# (c) stratified null: shuffle residual-niche labels within (sample x hepatocyte-fraction quintile) strata
q = np.digitize(h, np.quantile(h, [0.2, 0.4, 0.6, 0.8]))
strata = [np.where((sa == s) & (q == k))[0] for s in ss for k in range(5)]
def fc_of(m):
    i0 = m & (sa == ss[0]); i1 = m & (sa == ss[1])
    a = np.asarray(N[i0][:, keepg].mean(0)).ravel() if i0.sum() > 2 else np.zeros(len(keepg))
    b = np.asarray(N[i1][:, keepg].mean(0)).ravel() if i1.sum() > 2 else np.zeros(len(keepg))
    return np.log1p(a * 100) - np.log1p(b * 100)
rng = np.random.RandomState(13); B = 100; null = np.zeros(B)
for b in range(B):
    perm = rc.copy()
    for idx in strata:
        if len(idx): perm[idx] = rc[rng.permutation(idx)]
    null[b] = max(np.abs(fc_of(perm == c)).max() for c in range(6))
thr = float(np.percentile(null, 95))
kg = [genes[j] for j in keepg]
flags, tops, passed = [], [], 0
for c in range(6):
    fc = fc_of(rc == c); j = int(np.argmax(np.abs(fc)))
    ok = abs(fc[j]) > thr; passed += ok
    tops.append({"niche": c, "n_spots": int((rc == c).sum()), "hep_frac_mean": round(float(h[rc == c].mean()), 3), "top_gene": kg[j], "abs_fc": round(float(abs(fc[j])), 2), "beats_null": bool(ok)})
wn = [g for g in ["Wnt9b", "Sfrp2", "Rspo3", "Wnt2"] if g in genes]
# LIANA bookkeeping: effect size = lr_means, p floored at 1/(n_perms+1)
lp = json.load(open("data/lr_pairs.json"))
for r in lp:
    r["effect_lr_means"] = r["lr_means"]; r["p_floored"] = max(r["cellphone_pvals"], 1 / 101.0); r["at_permutation_floor"] = r["cellphone_pvals"] == 0
json.dump(lp, open("data/lr_pairs.json", "w"), indent=1)
out = {"decontamination": {"ambient_regex_excluded_from_nnls_signatures_liana_and_residual_niches": AMB.pattern, "typing": "2+ distinct markers, hepatocyte z<=1.5 for non-hepatocyte labels, rare types z>3, mean log1p marker score>=0.25, <=150 cells/type/sample seeded"},
       "nnls_collinearity": {"signature_genes": int(A.shape[0]), "types": len(ts), "condition_number_unit_norm_columns": round(cond, 1), "most_correlated_signature_pairs": pairs, "stellate_reference_cells": int((rl == "Stellate").sum())},
       "residual_niches": tops, "null_p95": round(thr, 3), "n_niches_beating_null": int(passed), "wnt_axis_genes_in_spatial_matrix": wn,
       "liana": "effect=lr_means, p floored at 1/101 (100 perms); pairs at the floor flagged"}
json.dump(out, open("data/residual_niche.json", "w"), indent=1)
fig, ax = plt.subplots(figsize=(6.6, 3.6))
ax.hist(null, bins=24, color="#87918f", edgecolor="none", label="stratified null")
for t in tops: ax.axvline(t["abs_fc"], color="#3cc0ad", alpha=0.6, lw=1)
ax.axvline(thr, color="#e0a84a", lw=2, label="p95"); ax.legend(fontsize=7, frameon=False)
fig.patch.set_facecolor("#0b0f0e"); ax.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d")
fig.tight_layout(); fig.savefig("steps/12_residual/residual_null.png", dpi=140, facecolor="#0b0f0e")
msg = "Residual-niche attempt (hepatocyte fraction regressed out, null shuffled within sample x hepatocyte-quintile strata, 100 shuffles): %d of 6 residual niches exceed the p95 null (%.2f). NNLS signature condition number %.1f." % (passed, thr, cond)
print("RESULT " + json.dumps({"passed": int(passed), "null_p95": thr, "cond": cond, "claim_residual": [msg, "steps/12_residual/residual_null.png"]}))
'''

STEPS = [(8, "reference", REFBUILD), (9, "deconvolve", C2L), (10, "crosstalk", LIANA_LR), (11, "adversarial", PERM), (12, "residual", RESID)]

def run_deep(run):
    import json as _json
    _json.dump(MARKER_SETS, open(run.dir + "/data/marker_sets.json", "w"), indent=1)
    run.emit("run", "Full-depth layer started: reference, deconvolution, crosstalk, adversarial.")
    for n, name, code in STEPS:
        if n < int(os.environ.get("DEEP_FROM", "8")):
            continue
        run.run_step(n, name, code)
    from workbench import spatial
    meta = run.meta
    fx = _json.load(open(run.dir + "/fetch.json"))
    meta["stats"] = [{"v": f"{s.get('spots', 0):,}", "k": "spots - " + s["name"]} for s in fx["samples"]]
    names = _json.load(open(run.dir + "/data/niche_names.json"))
    named = sum(1 for v in names.values() if not v.startswith("N"))
    meta["stats"] += [{"v": "8", "k": "niches (%d marker-validated names)" % named},
                      {"v": str(len(_json.load(open(run.dir + "/data/lr_pairs.json")))), "k": "top E-S ligand-receptor pairs (permutation-tested)"}]
    run.save()
    spatial.build_portal(run.dir)
    spatial.build_report(run.dir)
    run.meta["status"] = "done"; run.save()
    run.emit("run", "Full-depth layer complete.", status="done")
