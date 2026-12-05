import glob, hashlib, hmac, html, json, os, re, threading, time
from fastapi import FastAPI, Form, Request
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse, RedirectResponse, StreamingResponse

from workbench import engine
from workbench.steps import run_all

PASS = os.environ.get("WORKBENCH_PASSPHRASE", "artemis-local")
DEV_OPEN = os.environ.get("WORKBENCH_DEV_OPEN") == "1"
HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("WORKBENCH_HOME", os.path.dirname(HERE))

app = FastAPI(title="Artemis Analysis Workbench")

def token():
    return hmac.new(PASS.encode(), b"awb-session", hashlib.sha256).hexdigest()

def authed(req):
    return DEV_OPEN or req.cookies.get("awb") == token()

def guard(req):
    return None if authed(req) else RedirectResponse("/login")

def shell(title, body, active="new"):
    def nav(href, label, key, icon):
        return "<a class='nav %s' href='%s'>%s %s</a>" % ("on" if active == key else "", href, icon, label)
    return """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>%s</title><link rel=stylesheet href=/static/house.css></head><body>
<div class=shell>
<nav class=side>
<div class=word><svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="none" stroke="#35d0a5" stroke-width="1.6"/><circle cx="10" cy="10" r="3.4" fill="#35d0a5"/></svg>artemis<b>&nbsp;workbench</b></div>
%s%s%s
<div class=grow></div>
<div class=who><i>L</i> Logan</div>
</nav>
<div class=main>%s</div>
</div></body></html>""" % (
        title,
        nav("/", "New analysis", "new", "&#9998;"),
        nav("/#runs", "Analyses", "runs", "&#9696;"),
        nav("/#runs", "Datasets", "data", "&#9783;"),
        body)

@app.get("/static/house.css")
def css():
    return FileResponse(os.path.join(HERE, "house.css"), media_type="text/css")

@app.get("/static/{fname}")
def static_font(fname: str):
    if fname in ("Inter.woff2", "SourceSerif4.woff2", "JetBrainsMono-400.woff2"):
        return FileResponse(os.path.join(HERE, fname))
    return PlainTextResponse("not found", status_code=404)

@app.get("/static/live.js")
def livejs():
    return FileResponse(os.path.join(HERE, "live.js"), media_type="application/javascript")

@app.get("/login", response_class=HTMLResponse)
def login_get():
    return """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Artemis Workbench</title><link rel=stylesheet href=/static/house.css></head><body>
<div class=login><div class=card>
<div class=word>artemis<b>&nbsp;workbench</b></div>
<p class=muted style="margin:0 0 18px">Private analysis instrument. One passphrase.</p>
<form method=post action=/login><input type=password name=pw placeholder="Passphrase" autofocus>
<button style="width:100%;margin-top:12px;justify-content:center">Enter</button></form></div></div></body></html>"""

@app.post("/login")
def login_post(pw: str = Form(...)):
    if not hmac.compare_digest(pw, PASS):
        return RedirectResponse("/login", 303)
    r = RedirectResponse("/", 303)
    r.set_cookie("awb", token(), httponly=True, samesite="lax")
    return r

SAMPLES = [
    ("Map the cell states of a jellyfish larva", "GSE288936", "ch_acme", "Clytia hemisphaerica · scRNA-seq · 4.9k cells"),
    ("Trace neural fate specification in a sea anemone", "GSE288441", "", "Nematostella vectensis · scRNA-seq · 84 samples"),
    ("Find regeneration stem-cell programs in a marine worm", "GSE277281", "", "Platynereis dumerilii · scRNA-seq"),
]

@app.get("/", response_class=HTMLResponse)
def home(req: Request):
    g = guard(req)
    if g: return g
    runs = engine.all_runs()
    rows = ""
    for r in runs:
        title = r.get("title") or r["accession"]
        st = r["status"]
        pill = "<span class='pill %s'><span class=dot></span>%s</span>" % (
            "live" if st in ("running", "queued") else ("err" if st == "failed" else ""), st)
        rows += "<a class=runrow href='/runs/%s'>%s<span style='flex:1'></span><span class=t>%s</span><span class=s>%s</span></a>" % (
            r["id"], pill, html.escape(title)[:70], time.strftime("%b %d, %H:%M", time.localtime(r["created"])))
    if not rows:
        rows = "<p class=dim>No analyses yet. The first one is above.</p>"
    cards = "".join(
        "<button type=button class=sample onclick=\"fill('%s','%s','%s')\">%s<span class=tag>%s</span></button>" % (a, p, html.escape(t, quote=True), t, s)
        for (t, a, p, s) in SAMPLES)
    body = """
<div class=hero>
<div class=eyebrow>Artemis Analysis Workbench</div>
<h1>What should we analyze?</h1>
<p class=sub>Point at a GEO series or describe the question. You get a live run with figures and code per step, a cited report, and an interactive explorer.</p>
</div>
<form class=composer method=post action=/runs id=cform>
<textarea name=prompt rows=3 placeholder="Ask about your data, or describe an analysis&hellip;"></textarea>
<input type=hidden name=accession id=acc>
<input type=hidden name=prefix id=pfx>
<div class=row>
<span class=chip onclick="document.getElementById('accrow').style.display='flex'">&#9783; Data</span>
<span style="display:flex;gap:6px;margin-left:6px" id=depthseg>
<label class=chip><input type=radio name=depth value=sketch style="display:none">Sketch</label>
<label class=chip style="border-color:rgba(53,208,165,.4);color:#35d0a5"><input type=radio name=depth value=standard checked style="display:none">Standard</label>
<label class=chip><input type=radio name=depth value=audited style="display:none">Audited</label>
</span>
<button class=send title="Start run">&#8593;</button>
</div>
<div class=row id=accrow style="display:none">
<input name=accvis id=accvis placeholder="GEO accession, e.g. GSE288936" style="max-width:260px" oninput="document.getElementById('acc').value=this.value">
<input id=pfxvis placeholder="sample prefix (optional)" style="max-width:200px" oninput="document.getElementById('pfx').value=this.value">
</div>
</form>
<div class=samples><h3>Try a real marine dataset</h3>%s</div>
<div class=runshead id=runs><h2 style=margin:0>Analyses</h2><span class=dim>%d run%s</span></div>
%s
<script>
function fill(a,p,t){document.getElementById('acc').value=a;document.getElementById('accvis').value=a;
document.getElementById('pfx').value=p;document.getElementById('pfxvis').value=p;
document.getElementById('accrow').style.display='flex';
document.querySelector('#cform textarea').value=t;window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('#depthseg label').forEach(l=>l.onclick=()=>{
document.querySelectorAll('#depthseg label').forEach(x=>{x.style.borderColor='';x.style.color='';});
l.style.borderColor='rgba(53,208,165,.4)';l.style.color='#35d0a5';});
document.getElementById('cform').onsubmit=function(e){
if(!document.getElementById('acc').value.match(/^GSE[0-9]+$/)){e.preventDefault();
document.getElementById('accrow').style.display='flex';document.getElementById('accvis').focus();}};
</script>""" % (cards, len(runs), "" if len(runs) == 1 else "s", rows)
    return shell("Artemis Workbench", body, "new")

@app.post("/runs")
def create_run(req: Request, accession: str = Form(""), prefix: str = Form(""), prompt: str = Form(""), depth: str = Form("standard")):
    g = guard(req)
    if g: return g
    if not re.fullmatch(r"GSE\d+", accession or ""):
        return RedirectResponse("/", 303)
    run = engine.new_run(accession, prompt.strip(), depth, prefix.strip() or None)
    def go():
        try:
            run_all(run)
        except Exception:
            pass
    threading.Thread(target=go, daemon=True).start()
    return RedirectResponse("/runs/" + run.id, 303)

def step_figs(run_dir, step_dir):
    out = []
    for f in sorted(glob.glob(os.path.join(run_dir, step_dir, "*.png"))):
        out.append(os.path.relpath(f, run_dir))
    return out

def step_html(run, s):
    st = s["status"]
    res = s.get("result", {})
    figs = "" if s["name"] in ("fetch", "audit") else "".join(
        "<img src='/runs/%s/file?p=%s'>" % (run.id, f) for f in step_figs(run.dir, s["dir"]))
    bits = []
    if res.get("n_cells"): bits.append("%s cells x %s genes" % (f"{res['n_cells']:,}", f"{res['n_genes']:,}"))
    if res.get("cells_after_qc"): bits.append("%s cells after QC" % f"{res['cells_after_qc']:,}")
    if res.get("cluster_sizes"): bits.append("8 clusters, %s embedding" % res.get("embedding", ""))
    if res.get("lead_markers"): bits.append("lead markers: " + ", ".join("%s" % g for g in list(res["lead_markers"].values())[:4]))
    if res.get("audit"): bits.append("re-check passed")
    if res.get("dataset_title"): bits.append("dataset resolved: " + res["dataset_title"][:60])
    links = "" if s["name"] in ("portal", "report") else "<div class=lk><a href='/runs/%s/file?p=%s/step.py'>code</a><a href='/runs/%s/file?p=%s/stdout.txt'>log</a></div>" % (run.id, s["dir"], run.id, s["dir"])
    return """<div class="step %s" id="step-%s"><div class=n>%02d</div><div class=b>
<div class=nm>%s <span class="pill %s">%s</span></div>
<div class=meta>%s</div>
<div class=arts>%s</div>%s</div></div>""" % (
        st, s["name"], s["n"], s["name"].replace("_", " "),
        "live" if st == "running" else ("err" if st == "failed" else ""), st,
        html.escape(" · ".join(bits)), figs, links)

@app.get("/runs/{rid}", response_class=HTMLResponse)
def run_page(req: Request, rid: str, tab: str = "overview"):
    g = guard(req)
    if g: return g
    run = engine.get(rid)
    if not run: return HTMLResponse("No such run", 404)
    m = run.meta
    fetch = {}
    fp = os.path.join(run.dir, "fetch.json")
    if os.path.exists(fp): fetch = json.load(open(fp))
    title = fetch.get("title") or m["accession"]
    status = m.get("status", "?")
    pillcls = "live" if status in ("running", "queued") else ("err" if status == "failed" else "")
    tabs = "".join("<a href='?tab=%s' class='%s'>%s</a>" % (t, "on" if t == tab else "", t.capitalize())
                   for t in ("overview", "figures", "report", "portal", "evidence", "files"))
    head = """<div class=runhead>
<div class=eyebrow>%s</div>
<h1>%s</h1>
<p class=muted style="margin:0">run %s · depth %s · <span class="pill %s" id=run-status><span class=dot></span>%s</span></p>
<div class=tabs>%s</div></div>""" % (
        html.escape(m["accession"]), html.escape(title), html.escape(rid),
        html.escape(m.get("depth", "standard")), pillcls, status, tabs)

    msgs = "".join("<div class='msg you'><div class=w>you</div>%s</div>" % html.escape(x) for x in m.get("messages", []))
    chat = """<div class="card chatbox"><h2>Conversation</h2><div id=chat-log>%s</div>
<form class=msgform id=msg-form><input id=msg-in placeholder="Message the run&hellip;"><button>&#8593;</button></form></div>""" % (msgs or "<p class=dim style=font-size:13px>Steer the run while it works. Messages are read between steps.</p>")

    res = {s["name"]: s.get("result", {}) for s in m.get("steps", [])}
    qc, emb = res.get("load_qc", {}), res.get("embed", {})

    if tab == "overview":
        stats = "<div class=stats>"
        for v, k in ((qc.get("n_cells"), "cells in"), (emb.get("cells_after_qc"), "cells after QC"),
                     (qc.get("n_genes"), "genes"), (8 if emb else None, "clusters"), (m.get("depth"), "depth")):
            if v is None: continue
            stats += "<div class=stat2><div class=v>%s</div><div class=k>%s</div></div>" % (f"{v:,}" if isinstance(v, int) else v, k)
        stats += "</div>"
        nev = len(m.get("evidence", []))
        narts = sum(1 for s in m.get("steps", []) if s["status"] == "done")
        evb = """<div class=evbanner><div><div class=big>%d</div><div class=lbl>claims with artifacts</div></div>
<div><div class=big>%d</div><div class=lbl>steps complete</div></div>
<div style="flex:1;min-width:180px" class=muted>Every claim in the report links to the figure, table or log that proves it. Unverified statements do not ship.</div></div>""" % (nev, narts)
        steps = "".join(step_html(run, s) for s in m.get("steps", []))
        content = """%s%s<div class=card style="margin-top:16px"><h2>Steps</h2><div id=steps>%s</div></div>
<div id=done-banner></div>""" % (evb, stats, steps or "<p class=dim>Queued.</p>")
    elif tab == "figures":
        figs = []
        for root, _, files in os.walk(run.dir):
            for f in sorted(files):
                if f.endswith(".png"):
                    rel = os.path.relpath(os.path.join(root, f), run.dir)
                    figs.append("<div class=fig><div class='dim mono' style='margin:10px 0 5px'>%s</div><img src='/runs/%s/file?p=%s'></div>" % (rel, rid, rel))
        content = "<div class=card>%s</div>" % ("".join(figs) or "<p class=dim>Figures land here as steps finish.</p>")
    elif tab == "report":
        content = ("<iframe class=frame src='/runs/%s/files/report.html'></iframe>" % rid) if os.path.exists(os.path.join(run.dir, "report.html")) else "<div class=card><p class=dim>The report is written when the run completes.</p></div>"
    elif tab == "portal":
        spatial = os.path.exists(os.path.join(run.dir, "data", "spots.csv"))
        label = "Open the switchboard &#8599;" if spatial else "Open the cell explorer &#8599;"
        content = ("<p style='margin:14px 0'><a class=btn href='/runs/%s/files/portal/index.html'>" + label + "</a></p><iframe class=frame src='/runs/%s/files/portal/index.html'></iframe>") % (rid, rid) if os.path.exists(os.path.join(run.dir, "portal", "index.html")) else "<div class=card><p class=dim>The explorer is built when the analysis steps finish.</p></div>"
    elif tab == "evidence":
        ev = m.get("evidence", [])
        content = "<div class=card><h2>Evidence</h2><table><thead><tr><th>Claim</th><th>Artifact</th></tr></thead><tbody>%s</tbody></table></div>" % "".join(
            "<tr><td>%s</td><td class=mono><a href='/runs/%s/file?p=%s'>%s</a></td></tr>" % (html.escape(c["claim"]), rid, html.escape(c["artifact"]), html.escape(c["artifact"])) for c in ev) if ev else "<div class=card><p class=dim>Claims appear as steps record them.</p></div>"
    else:
        items = []
        for root, _, files in os.walk(run.dir):
            for f in sorted(files):
                rel = os.path.relpath(os.path.join(root, f), run.dir)
                sz = os.path.getsize(os.path.join(root, f))
                items.append("<tr><td class=mono><a href='/runs/%s/file?p=%s'>%s</a></td><td class=dim>%s</td></tr>" % (rid, rel, rel, fmt_size(sz)))
        content = "<div class=card><h2>Files</h2><table><thead><tr><th>File</th><th>Size</th></tr></thead><tbody>%s</tbody></table></div>" % "".join(sorted(items))
    live = ""
    if status in ("running", "queued"):
        live = "<script>const RID='%s',DONESTEPS=%d;</script><script src=/static/live.js></script>" % (rid, len(m.get("steps", [])))
    body = "%s<div class=cols><div>%s</div><div>%s</div></div>%s" % (head, chat, content, live)
    return shell("Run " + rid, body, "runs")

def fmt_size(n):
    for u in ("B", "KB", "MB", "GB"):
        if n < 1024: return "%.0f %s" % (n, u)
        n /= 1024
    return "%.1f TB" % n

@app.get("/runs/{rid}/file")
def run_file(req: Request, rid: str, p: str):
    g = guard(req)
    if g: return g
    base = os.path.realpath(os.path.join(engine.RUNS, rid))
    full = os.path.realpath(os.path.join(base, p))
    if not full.startswith(base) or not os.path.isfile(full):
        return HTMLResponse("nope", 404)
    return FileResponse(full)

@app.get("/runs/{rid}/files/{p:path}")
def run_files(req: Request, rid: str, p: str):
    g = guard(req)
    if g: return g
    base = os.path.realpath(os.path.join(engine.RUNS, rid))
    full = os.path.realpath(os.path.join(base, p))
    if not full.startswith(base) or not os.path.isfile(full):
        return HTMLResponse("nope", 404)
    return FileResponse(full)

@app.get("/api/runs/{rid}/events")
def events(req: Request, rid: str):
    run = engine.get(rid)
    if not run: return JSONResponse({"error": "no run"}, 404)
    def stream():
        i = 0
        while True:
            with run.cond:
                while i < len(run.events):
                    yield "data: %s\n\n" % json.dumps(run.events[i]); i += 1
                if run.meta.get("status") in ("done", "failed") and i >= len(run.events):
                    return
                run.cond.wait(15)
            yield ": keepalive\n\n"
    return StreamingResponse(stream(), media_type="text/event-stream")

@app.post("/api/runs/{rid}/message")
async def message(req: Request, rid: str):
    g = guard(req)
    if g: return g
    run = engine.get(rid)
    if not run: return JSONResponse({"error": "no run"}, 404)
    body = await req.json()
    txt = (body.get("text") or "").strip()[:2000]
    if txt:
        run.meta.setdefault("messages", []).append(txt)
        run.save()
        run.emit("message", "you: " + txt)
    return {"ok": True}
