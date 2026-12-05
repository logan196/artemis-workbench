import hashlib, hmac, html, json, os, queue, re, threading, time
from fastapi import FastAPI, Form, Request
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse, RedirectResponse, StreamingResponse

from workbench import engine
from workbench.steps import run_all

PASS = os.environ.get("WORKBENCH_PASSPHRASE", "artemis-local")
HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("WORKBENCH_HOME", os.path.dirname(HERE))

app = FastAPI(title="Artemis Analysis Workbench")

def token():
    return hmac.new(PASS.encode(), b"awb-session", hashlib.sha256).hexdigest()

def authed(req):
    return req.cookies.get("awb") == token()

def guard(req):
    return None if authed(req) else RedirectResponse("/login")

def page(title, body):
    return """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>%s</title><link rel=stylesheet href=/static/house.css></head><body><div class=wrap>%s</div></body></html>""" % (title, body)

@app.get("/static/house.css")
def css():
    return FileResponse(os.path.join(HERE, "house.css"), media_type="text/css")

@app.get("/static/live.js")
def livejs():
    return FileResponse(os.path.join(HERE, "live.js"), media_type="application/javascript")

@app.get("/login", response_class=HTMLResponse)
def login_get():
    return page("Artemis Workbench - sign in", """
<div class=panel style="max-width:380px;margin:14vh auto 0">
<div class=eyebrow>Artemis Analysis Workbench</div><h1 style="font-size:24px">Sign in</h1>
<form method=post action=/login><input type=password name=pw placeholder="Passphrase" autofocus>
<button style="width:100%;margin-top:12px">Enter</button></form></div>""")

@app.post("/login")
def login_post(pw: str = Form(...)):
    if not hmac.compare_digest(pw, PASS):
        return RedirectResponse("/login", 303)
    r = RedirectResponse("/", 303)
    r.set_cookie("awb", token(), httponly=True, samesite="lax")
    return r

@app.get("/", response_class=HTMLResponse)
def home(req: Request):
    g = guard(req)
    if g: return g
    rows = "".join("<tr><td><a href='/runs/%s'>%s</a></td><td>%s</td><td><span class='pill %s'>%s</span></td><td class=slate>%s</td></tr>" % (
        r["id"], html.escape(r["id"]), html.escape(r["accession"]),
        "live" if r["status"] in ("running", "queued") else ("err" if r["status"] == "failed" else ""),
        r["status"], time.strftime("%b %d %H:%M", time.localtime(r["created"]))) for r in engine.all_runs())
    return page("Artemis Workbench", """
<div class=eyebrow>Artemis Analysis Workbench</div>
<h1>What should we analyze?</h1>
<p class=slate>Paste a GEO accession. Get a run with figures, code, a cited report, and a live cell explorer.</p>
<div class=panel><form method=post action=/runs>
<div class="grid two"><div><label class=eyebrow>GEO accession</label><input name=accession placeholder="GSE288936" required pattern="GSE[0-9]+"></div>
<div><label class=eyebrow>Sample prefix (optional)</label><input name=prefix placeholder="ch_acme"></div></div>
<label class=eyebrow style="margin-top:12px;display:block">What are we looking for? (optional)</label>
<textarea name=prompt rows=2 placeholder="e.g. regeneration stem cell states"></textarea>
<label class=eyebrow style="margin-top:12px;display:block">Depth</label>
<select name=depth><option value=sketch>Sketch - fastest, no audit</option><option value=standard selected>Standard</option><option value=audited>Audited - adds an independent re-check step</option></select>
<button style="margin-top:14px">Start run</button></form></div>
<h2>Runs</h2><table><thead><tr><th>Run</th><th>Dataset</th><th>Status</th><th>Started</th></tr></thead><tbody>%s</tbody></table>""" % (rows or "<tr><td colspan=4 class=slate>No runs yet.</td></tr>"))

@app.post("/runs")
def create_run(req: Request, accession: str = Form(...), prefix: str = Form(""), prompt: str = Form(""), depth: str = Form("standard")):
    g = guard(req)
    if g: return g
    if not re.fullmatch(r"GSE\d+", accession):
        return HTMLResponse("Bad accession", 400)
    run = engine.new_run(accession, prompt.strip(), depth, prefix.strip() or None)
    def go():
        try:
            run_all(run)
        except Exception:
            pass
    threading.Thread(target=go, daemon=True).start()
    return RedirectResponse("/runs/" + run.id, 303)

@app.get("/runs/{rid}", response_class=HTMLResponse)
def run_page(req: Request, rid: str, tab: str = "live"):
    g = guard(req)
    if g: return g
    run = engine.get(rid)
    if not run: return HTMLResponse("No such run", 404)
    m = run.meta
    fetch = {}
    fp = os.path.join(run.dir, "fetch.json")
    if os.path.exists(fp): fetch = json.load(open(fp))
    title = fetch.get("title") or m["accession"]
    tabs = "".join("<a href='?tab=%s' class='%s'>%s</a>" % (t, "on" if t == tab else "", t.capitalize())
                   for t in ("live", "figures", "report", "portal", "files", "evidence"))
    status = m.get("status", "?")
    head = """<div class=eyebrow>Artemis Analysis Workbench</div>
<h1 style="font-size:24px">%s</h1>
<p class=slate>%s · run %s · <span class="pill %s" id=run-status>%s</span></p>
<div class=tabs>%s</div><div class=panel style="border-top-left-radius:0">""" % (
        html.escape(title), html.escape(m["accession"]), html.escape(rid),
        "live" if status in ("running", "queued") else ("err" if status == "failed" else ""), status, tabs)

    if tab == "live":
        msgs = "".join("<p class=slate>you: %s</p>" % html.escape(x) for x in m.get("messages", []))
        body = """<div id=live-log class=mono style="max-height:46vh;overflow:auto;white-space:pre-wrap">%s</div>
<form id=msg-form style="display:flex;gap:8px;margin-top:12px"><input id=msg-in placeholder="Message the run..."><button>Send</button></form>
<script>const RID="%s";</script><script src=/static/live.js></script>""" % (msgs, rid)
    elif tab == "figures":
        figs = []
        for root, _, files in os.walk(run.dir):
            for f in files:
                if f.endswith((".png", ".jpg", ".svg")):
                    rel = os.path.relpath(os.path.join(root, f), run.dir)
                    figs.append("<div class=fig><div class='slate mono'>%s</div><img src='/runs/%s/file?p=%s'></div>" % (rel, rid, rel))
        body = "".join(figs) or "<p class=slate>Figures land here as steps finish.</p>"
    elif tab == "report":
        body = ("<iframe src='/runs/%s/file?p=report.html' style='width:100%%;height:72vh;border:1px solid #1f2b26;border-radius:10px;background:#0b0f0e'></iframe>" % rid) if os.path.exists(os.path.join(run.dir, "report.html")) else "<p class=slate>The report is written when the run completes.</p>"
    elif tab == "portal":
        body = ("<p><a class=btn href='/runs/%s/file?p=portal/index.html'>Open the cell explorer</a></p><iframe src='/runs/%s/file?p=portal/index.html' style='width:100%%;height:72vh;border:1px solid #1f2b26;border-radius:10px;background:#0b0f0e'></iframe>" % (rid, rid)) if os.path.exists(os.path.join(run.dir, "portal", "index.html")) else "<p class=slate>The portal is built when the analysis steps finish.</p>"
    elif tab == "files":
        items = []
        for root, _, files in os.walk(run.dir):
            for f in sorted(files):
                rel = os.path.relpath(os.path.join(root, f), run.dir)
                sz = os.path.getsize(os.path.join(root, f))
                items.append("<tr><td class=mono><a href='/runs/%s/file?p=%s'>%s</a></td><td class=slate>%s</td></tr>" % (rid, rel, rel, fmt_size(sz)))
        body = "<table><thead><tr><th>File</th><th>Size</th></tr></thead><tbody>%s</tbody></table>" % "".join(sorted(items))
    else:
        ev = m.get("evidence", [])
        body = ("<table><thead><tr><th>Claim</th><th>Artifact</th></tr></thead><tbody>%s</tbody></table>"
                % "".join("<tr><td>%s</td><td class=mono><a href='/runs/%s/file?p=%s'>%s</a></td></tr>" % (html.escape(c["claim"]), rid, html.escape(c["artifact"]), html.escape(c["artifact"])) for c in ev)) or "<p class=slate>Claims appear as steps record them.</p>"
    return page("Run " + rid, head + body + "</div>")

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
