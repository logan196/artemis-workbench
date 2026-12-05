"""House-styled run report. Every claim links to the artifact that proves it.
LLM narration is optional and labeled; numbers come only from step results."""
import html, json, os, sys

def build(run_dir):
    meta = json.load(open(os.path.join(run_dir, "run.json")))
    fetch = json.load(open(os.path.join(run_dir, "fetch.json")))
    markers = json.load(open(os.path.join(run_dir, "data", "markers.json")))
    here = os.path.dirname(os.path.abspath(__file__))
    css = open(os.path.join(here, "house.css")).read()
    res = {s["name"]: s.get("result", {}) for s in meta["steps"]}
    qc, emb = res.get("load_qc", {}), res.get("embed", {})

    home = os.environ.get("WORKBENCH_HOME", os.path.dirname(here))
    sys.path.insert(0, os.path.join(home, "scripts"))
    narrative = None
    try:
        import llm
        p = ("Write 3 short paragraphs for a lab-facing analysis report on this real run. "
             "Only use these facts, never invent numbers: dataset %s (%s), organism %s, %s cells x %s genes, "
             "median %s genes/cell, %s embedding into 8 clusters, lead markers %s. Tone: direct, scientific, no hype. "
             "Mark anything uncertain as uncertain.") % (
             meta["accession"], fetch.get("title", ""), fetch.get("organism", ""),
             qc.get("n_cells"), qc.get("n_genes"), qc.get("median_genes_per_cell"),
             emb.get("embedding", ""), json.dumps(emb.get("result", emb.get("lead_markers", res.get("markers", {}).get("lead_markers", {})))))
        narrative = llm.chat(p, lane="artemis-standard")
    except Exception:
        narrative = None

    e = html.escape
    rows = "".join("<tr><td>%s</td><td><a href='%s'>%s</a></td></tr>" % (e(c["claim"]), e(c["artifact"]), e(c["artifact"])) for c in meta.get("evidence", []))
    mrows = "".join("<tr><td>C%d</td><td class=mono>%s</td></tr>" % (c, e(", ".join(m["gene"] for m in ms[:8]))) for c, ms in ((int(k), v) for k, v in sorted(markers.items(), key=lambda kv: int(kv[0]))))
    steps_html = "".join("<li><b>%02d %s</b> - %s - <a href='%s/step.py'>code</a> <a href='%s/stdout.txt'>log</a></li>" % (s["n"], e(s["name"]), s["status"], e(s["dir"]), e(s["dir"])) for s in meta["steps"] if s["name"] not in ("portal", "report"))
    nav = "" if narrative is None else "<div class=panel><div class=eyebrow>Narrative - written by the model, labeled as such</div><p>" + e(narrative).replace("\n\n", "</p><p>") + "</p></div>"

    doc = """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Run report - __ACC__</title><style>__CSS__</style></head><body><div class=wrap>
<div class=eyebrow>Artemis Analysis Workbench · Run report</div>
<h1>__TITLE__</h1>
<p class=slate>__ACC__ · __ORG__ · run __RID__ · depth __DEPTH__ · <a href="__GEO__">source at NCBI GEO</a> · <a href="portal/index.html">open the cell explorer</a></p>
<div class="grid two">
<div class=panel><div class=stat>__CELLS__<small>cells after QC</small></div></div>
<div class=panel><div class=stat>__MEDG__<small>median genes per cell (raw)</small></div></div>
</div>
__NAV__
<h2>Embedding</h2><div class=fig><img src="steps/03_embed/embedding.png" alt="embedding"></div>
<div class="grid two">
<div class=panel><h2 style="margin-top:0">QC</h2><div class=fig><img src="steps/02_load_qc/qc.png" alt="qc"></div></div>
<div class=panel><h2 style="margin-top:0">Markers</h2><div class=fig><img src="steps/04_markers/markers.png" alt="markers"></div></div>
</div>
<h2>Top markers per cluster</h2><table><thead><tr><th>Cluster</th><th>Markers</th></tr></thead><tbody>__MROWS__</tbody></table>
<h2>Evidence</h2><p class=slate>Every claim this run makes, and the artifact behind it.</p>
<table><thead><tr><th>Claim</th><th>Artifact</th></tr></thead><tbody>__ROWS__</tbody></table>
<h2>Methods</h2><ol>__STEPS__</ol>
<p class=slate style="font-size:12px">All steps ran as written on disk; the code links above are the executed files. Figures: Artemis house theme. Generated locally by the Artemis Analysis Workbench.</p>
</div></body></html>"""
    doc = (doc.replace("__CSS__", css).replace("__TITLE__", e(fetch.get("title", meta["accession"])))
              .replace("__ACC__", e(meta["accession"])).replace("__ORG__", e(fetch.get("organism", "")))
              .replace("__RID__", e(meta["id"])).replace("__DEPTH__", e(meta.get("depth", "standard")))
              .replace("__GEO__", e(fetch.get("geo_url", "")))
              .replace("__CELLS__", str(emb.get("cells_after_qc", "?")))
              .replace("__MEDG__", str(int(qc.get("median_genes_per_cell", 0)) or "?"))
              .replace("__NAV__", nav).replace("__ROWS__", rows).replace("__MROWS__", mrows).replace("__STEPS__", steps_html))
    open(os.path.join(run_dir, "report.html"), "w").write(doc)
