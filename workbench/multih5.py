"""Multi-sample 10x h5 path (no spatial coordinates deposited, e.g. GSE248466).
Loads each feature_bc_matrix.h5, merges on shared genes, then runs the same
embed / markers / audit steps as the generic single-cell path. Samples are carried
through so condition composition is reported. Limitation is printed, not hidden."""
import json, os

LOAD_H5 = r'''
import json, numpy as np, scipy.sparse as sp, h5py
fx = json.load(open("fetch.json"))
mats, gene_sets, bcs, samp = [], [], [], []
for s in fx["samples"]:
    with h5py.File("data/" + s["file"], "r") as f:
        g = f["matrix"]
        shape = tuple(g["shape"][:])
        X = sp.csc_matrix((g["data"][:], g["indices"][:], g["indptr"][:]), shape=shape).T.tocsr()  # cells x genes
        feats = [x.decode() for x in g["features"]["name"][:]]
        ftype = [x.decode() for x in g["features"]["feature_type"][:]] if "feature_type" in g["features"] else ["Gene Expression"] * len(feats)
        b = [x.decode() for x in g["barcodes"][:]]
    keepg = [i for i, t in enumerate(ftype) if t == "Gene Expression"]
    X = X[:, keepg]; feats = [feats[i] for i in keepg]
    CAP = 8000  # 2 GB RAM box: seeded subsample per sample, disclosed on the portal
    if X.shape[0] > CAP:
        pick = np.sort(np.random.default_rng(7).choice(X.shape[0], CAP, replace=False)); X = X[pick]; b = [b[i] for i in pick]
    mats.append(X); gene_sets.append(feats); bcs += ["%s_%s" % (s["name"], x) for x in b]; samp += [s["name"]] * len(b)
    print("loaded", s["name"], X.shape, flush=True)
shared = [g for g in gene_sets[0] if all(g in set(gs) for gs in gene_sets[1:])]
shared = list(dict.fromkeys(shared))
mm = []
for X, gs in zip(mats, gene_sets):
    idx = {}
    for i, g in enumerate(gs): idx.setdefault(g, i)
    mm.append(X[:, [idx[g] for g in shared]])
X = sp.vstack(mm).tocsr()
sp.save_npz("data/X_raw.npz", X)
json.dump(shared, open("data/genes.json", "w")); json.dump(bcs, open("data/barcodes.json", "w"))
json.dump(samp, open("data/cell_sample.json", "w"))
print("RESULT " + json.dumps({"cells": int(X.shape[0]), "genes": len(shared), "per_sample": {s["name"]: int(m.shape[0]) for s, m in zip(fx["samples"], mats)},
  "claim_load": ["Merged %d samples, %d cells x %d shared genes; no spot coordinates in this deposit, so there is no spatial view" % (len(mats), X.shape[0], len(shared)), "data/genes.json"]}))
'''

def finish(run, fetch):
    from workbench import steps, portal, report
    run.run_step(2, "load_h5", LOAD_H5)
    todo = [(3, "embed", steps.EMBED), (4, "markers", steps.MARKERS)]
    if run.meta.get("depth") == "audited":
        todo.append((5, "audit", steps.AUDIT))
    for n, name, code in todo:
        run.run_step(n, name, code)
    n = todo[-1][0] + 1
    run.meta["limitations"] = ["No spot coordinates were deposited for this accession (h5 count matrices only), so this is a single-nucleus explorer, not a spatial map.",
                               "Each sample is a seeded random subsample of up to 8,000 nuclei (memory limit of the build machine).",
                               "Clusters are KMeans on PCA of 2,000 high-dispersion genes; names are not assigned."]
    run.save()
    run.emit("step", "Step %d: portal" % n, step="portal", status="running")
    portal.build(run.dir)
    run.meta.setdefault("steps", []).append({"n": n, "name": "portal", "dir": "portal", "status": "done"}); run.save()
    report.build(run.dir)
    run.meta["steps"].append({"n": n + 1, "name": "report", "dir": ".", "status": "done"})
    run.meta["status"] = "done"; run.save()
    run.emit("run", "Run complete. Report and portal ready.", status="done")
