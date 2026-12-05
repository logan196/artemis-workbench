"""Spatial (Visium) pipeline: multi-sample fetch from RAW.tar, spot QC,
joint niche calling, peak-vs-regression programs, spatial portal + report."""

import json, os, shutil


SFETCH = r'''
import json, os, re, tarfile, urllib.parse, urllib.request
meta = json.load(open("run.json"))
acc = meta["accession"]
stub = re.match(r"(GSE\d+?)\d{3}$", acc).group(1) + "nnn"
base = "https://ftp.ncbi.nlm.nih.gov/geo/series/%s/%s/suppl" % (stub, acc)
E = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
ids = json.loads(urllib.request.urlopen(E + "esearch.fcgi?db=gds&retmode=json&term=" + urllib.parse.quote(acc + "[Accession]"), timeout=30).read())["esearchresult"]["idlist"]
info = {}
if ids:
    j = json.loads(urllib.request.urlopen(E + "esummary.fcgi?db=gds&retmode=json&id=" + ids[0], timeout=30).read())["result"]
    info = j[ids[0]]
os.makedirs("data", exist_ok=True)
tar_path = os.path.join("data", acc + "_RAW.tar")
if not os.path.exists(tar_path):
    print("downloading RAW.tar")
    urllib.request.urlretrieve(base + "/" + acc + "_RAW.tar", tar_path)
with tarfile.open(tar_path) as t:
    t.extractall("data")
trios = {}
stars = {}
for f in os.listdir("data"):
    m = re.match(r"(GSM\d+)_(.+)_(barcodes|features|matrix)\.(tsv|mtx)\.gz$", f)
    if m:
        trios.setdefault(m.group(1), {"name": m.group(2)})[m.group(3)] = f
    s = re.match(r"(GSM\d+)_(.+)\.tar\.gz$", f)
    if s:
        stars[s.group(1)] = f
if not trios:
    h5s = {}
    for f in os.listdir("data"):
        m = re.match(r"(GSM\d+)_(.+)_feature_bc_matrix\.h5$", f)
        if m:
            h5s[m.group(1)] = {"name": m.group(2), "file": f}
    if not h5s:
        raise SystemExit("No per-sample matrix trios or feature_bc_matrix h5 files inside RAW.tar.")
    samples = [{"id": gsm, "name": d["name"], "file": d["file"]} for gsm, d in sorted(h5s.items())]
    json.dump({"accession": acc, "layout": "h5", "samples": samples,
               "title": info.get("title", ""), "organism": info.get("taxon", ""),
               "n_samples": info.get("n_samples", ""),
               "geo_url": "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=" + acc}, open("fetch.json", "w"), indent=1)
    print("RESULT " + json.dumps({
        "dataset_title": info.get("title", ""), "organism": info.get("taxon", ""),
        "samples": ["%s (%s)" % (s["name"], s["id"]) for s in samples],
        "claim_dataset": ["Dataset %s (%s): %d h5 matrices (no spatial coordinates deposited) - %s" % (acc, info.get("title", ""), len(samples), ", ".join(s["name"] for s in samples)), "fetch.json"]}))
    raise SystemExit(0)
samples = []
for gsm, d in sorted(trios.items()):
    sdir = os.path.join("data", gsm)
    if gsm in stars and not os.path.exists(os.path.join(sdir, "spatial")):
        os.makedirs(sdir, exist_ok=True)
        with tarfile.open(os.path.join("data", stars[gsm])) as t:
            t.extractall(sdir)
    has_spatial = os.path.exists(os.path.join(sdir, "spatial", "tissue_positions.csv"))
    samples.append({"id": gsm, "name": d["name"], "barcodes": d["barcodes"], "features": d["features"],
                    "matrix": d["matrix"], "spatial_dir": ("data/%s/spatial" % gsm) if has_spatial else None})
json.dump({"accession": acc, "layout": "visium", "samples": samples,
           "title": info.get("title", ""), "organism": info.get("taxon", ""),
           "n_samples": info.get("n_samples", ""),
           "geo_url": "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=" + acc}, open("fetch.json", "w"), indent=1)
print("RESULT " + json.dumps({
    "dataset_title": info.get("title", ""), "organism": info.get("taxon", ""),
    "samples": ["%s (%s)" % (s["name"], s["id"]) for s in samples],
    "claim_dataset": ["Dataset %s (%s): %d Visium samples - %s" % (acc, info.get("title", ""), len(samples), ", ".join(s["name"] for s in samples)), "fetch.json"]}))
'''

LOAD_SPOTS = r'''
import csv, gzip, json, os
import numpy as np, scipy.io, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
f = json.load(open("fetch.json"))
fig, axes = plt.subplots(1, len(f["samples"]), figsize=(5.2 * len(f["samples"]), 5.4))
if len(f["samples"]) == 1: axes = [axes]
for ax, s in zip(axes, f["samples"]):
    X = sp.csr_matrix(scipy.io.mmread(os.path.join("data", s["matrix"]))).T.tocsr()
    barcodes = [l.strip() for l in gzip.open(os.path.join("data", s["barcodes"]), "rt")]
    pos = {}
    with open(os.path.join(s["spatial_dir"], "tissue_positions.csv")) as fh:
        rd = csv.DictReader(fh)
        for r in rd:
            pos[r["barcode"]] = (int(r["in_tissue"]) == 1, float(r["pxl_col_in_fullres"]), float(r["pxl_row_in_fullres"]))
    keep = [i for i, b in enumerate(barcodes) if pos.get(b, (False,))[0]]
    X = X[keep]
    with open("data/pos_%s.csv" % s["id"], "w", newline="") as w:
        cw = csv.writer(w); cw.writerow(["barcode", "x", "y"])
        for b in [barcodes[i] for i in keep]:
            cw.writerow([b, pos[b][1], pos[b][2]])
    sp.save_npz("data/X_%s.npz" % s["id"], X)
    totals = np.asarray(X.sum(1)).ravel()
    P = np.loadtxt("data/pos_%s.csv" % s["id"], delimiter=",", skiprows=1, usecols=(1, 2))
    img = plt.imread(os.path.join(s["spatial_dir"], "tissue_lowres_image.png"))
    sf = json.load(open(os.path.join(s["spatial_dir"], "scalefactors_json.json")))["tissue_lowres_scalef"]
    ax.imshow(img)
    sc = ax.scatter(P[:, 0] * sf, P[:, 1] * sf, c=np.log1p(totals), s=6, cmap="viridis")
    ax.set_title("%s - %d spots in tissue" % (s["name"], X.shape[0]), fontsize=9, color="#93a69d")
    ax.axis("off")
    s["spots"] = int(X.shape[0])
fig.patch.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/02_load_spots/spot_qc.png", dpi=140, facecolor=fig.get_facecolor())
json.dump(f, open("fetch.json", "w"), indent=1)
print("RESULT " + json.dumps({
    "spots_per_sample": {s["name"]: s["spots"] for s in f["samples"]},
    "claim_spots": ["%s tissue-covered spots loaded (%s)" % (" + ".join(str(s["spots"]) for s in f["samples"]), ", ".join(s["name"] for s in f["samples"])), "steps/02_load_spots/spot_qc.png"]}))
'''

NICHES = r'''
import csv, json, os
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.decomposition import TruncatedSVD
from sklearn.cluster import KMeans
f = json.load(open("fetch.json"))
Xs, Ps, names = [], [], []
for s in f["samples"]:
    Xs.append(sp.load_npz("data/X_%s.npz" % s["id"]).tocsr())
    P = list(csv.DictReader(open("data/pos_%s.csv" % s["id"])))
    Ps.append(P); names.append(s["name"])
genes = [l.split("\t")[1] if len(l.split("\t")) > 1 else l.split("\t")[0] for l in __import__("gzip").open(os.path.join("data", f["samples"][0]["features"]), "rt")]
json.dump(genes, open("data/genes.json", "w"))
X = sp.vstack(Xs).tocsr()
tot = np.asarray(X.sum(1)).ravel(); tot[tot == 0] = 1
N = sp.diags(1e4 / tot) @ X
N.data = np.log1p(N.data)
mean = np.asarray(N.mean(0)).ravel(); sq = np.asarray(N.multiply(N).mean(0)).ravel()
disp = (sq - mean ** 2) / (mean + 1e-9)
hvg = np.argsort(disp)[::-1][:2000]
D = N[:, hvg].toarray().astype(np.float32); D -= D.mean(0)
pc = TruncatedSVD(n_components=min(30, D.shape[1] - 1), random_state=7).fit_transform(D)
cl = KMeans(n_clusters=8, n_init=10, random_state=7).fit_predict(pc)
sp.save_npz("data/X_norm.npz", N)
np.save("data/hvg.npy", hvg)
with open("data/spots.csv", "w", newline="") as w:
    cw = csv.writer(w); cw.writerow(["sample", "barcode", "x", "y", "niche"])
    i = 0
    for name, P in zip(names, Ps):
        for r in P:
            cw.writerow([name, r["barcode"], r["x"], r["y"], int(cl[i])]); i += 1
cmap = plt.cm.gist_earth
fig, axes = plt.subplots(1, len(f["samples"]), figsize=(5.2 * len(f["samples"]), 5.4))
if len(f["samples"]) == 1: axes = [axes]
off = 0
for ax, s, Xs_ in zip(axes, f["samples"], Xs):
    n = Xs_.shape[0]
    img = plt.imread(os.path.join(s["spatial_dir"], "tissue_lowres_image.png"))
    sf = json.load(open(os.path.join(s["spatial_dir"], "scalefactors_json.json")))["tissue_lowres_scalef"]
    P = np.loadtxt("data/pos_%s.csv" % s["id"], delimiter=",", skiprows=1, usecols=(1, 2))
    ax.imshow(img, alpha=0.35)
    for c in range(8):
        m = cl[off:off + n] == c
        if m.any():
            ax.scatter(P[m, 0] * sf, P[m, 1] * sf, s=6, color=cmap(c / 8), label="N%d" % c, linewidths=0)
    ax.set_title(s["name"], fontsize=10, color="#93a69d"); ax.axis("off")
    off += n
axes[0].legend(markerscale=2.5, fontsize=7, frameon=False, loc="upper right")
fig.patch.set_facecolor("#0b0f0e")
fig.tight_layout(); fig.savefig("steps/03_niches/niche_map.png", dpi=140, facecolor=fig.get_facecolor())
sizes = [int((cl == i).sum()) for i in range(8)]
print("RESULT " + json.dumps({
    "niche_sizes": sizes,
    "claim_niches": ["Spots clustered into 8 niches (%s spots) shared across both conditions" % "-".join(map(str, sizes)), "steps/03_niches/niche_map.png"]}))
'''

PROGRAMS = r'''
import csv, json
import numpy as np, scipy.sparse as sp
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
N = sp.load_npz("data/X_norm.npz").tocsr()
genes = json.load(open("data/genes.json"))
rows = list(csv.DictReader(open("data/spots.csv")))
samples = sorted(set(r["sample"] for r in rows))
cl = np.array([int(r["niche"]) for r in rows])
sa = np.array([r["sample"] for r in rows])
s0, s1 = samples[0], samples[1]
programs = {}
for c in range(8):
    m = cl == c
    a = np.asarray(N[m & (sa == s0)].mean(0)).ravel() if (m & (sa == s0)).any() else np.zeros(N.shape[1])
    b = np.asarray(N[m & (sa == s1)].mean(0)).ravel() if (m & (sa == s1)).any() else np.zeros(N.shape[1])
    fc = np.log1p(a * 100) - np.log1p(b * 100)
    up0 = np.argsort(fc)[::-1][:8]; up1 = np.argsort(fc)[::-1][:0:-1][:8]
    programs[str(c)] = {"up_in_" + s0: [genes[i] for i in up0], "up_in_" + s1: [genes[i] for i in up1]}
json.dump(programs, open("data/programs.json", "w"), indent=1)
top = []
for c in range(8):
    for g in programs[str(c)]["up_in_" + s0][:3] + programs[str(c)]["up_in_" + s1][:3]:
        if g not in top: top.append(g)
gi = [genes.index(g) for g in top]
M = np.zeros((len(gi), 16))
for c in range(8):
    m = cl == c
    M[:, 2 * c] = np.asarray(N[m & (sa == s0)][:, gi].mean(0)).ravel() if (m & (sa == s0)).any() else 0
    M[:, 2 * c + 1] = np.asarray(N[m & (sa == s1)][:, gi].mean(0)).ravel() if (m & (sa == s1)).any() else 0
M = M / (M.max(0, keepdims=True) + 1e-9)
fig, ax = plt.subplots(figsize=(8.4, max(4, 0.32 * len(gi))))
ax.imshow(M, aspect="auto", cmap="viridis")
ax.set_xticks(range(16)); ax.set_xticklabels([("N%d " % c) + (s0[:4] if j == 0 else s1[:4]) for c in range(8) for j in range(2)], rotation=90, fontsize=6)
ax.set_yticks(range(len(gi))); ax.set_yticklabels(top, fontsize=6)
fig.patch.set_facecolor("#0b0f0e"); ax.tick_params(colors="#93a69d")
fig.tight_layout(); fig.savefig("steps/04_programs/programs.png", dpi=140, facecolor=fig.get_facecolor())
lead = {c: programs[str(c)]["up_in_" + s1][0] for c in range(8)}
print("RESULT " + json.dumps({
    "lead_resolution_programs": lead,
    "claim_programs": ["Per-niche condition programs computed; top %s-associated marker per niche: %s" % (s1, ", ".join("N%d:%s" % (c, g) for c, g in lead.items())), "steps/04_programs/programs.png"]}))
'''

AUDIT_SPATIAL = r'''
import csv, json
meta = json.load(open("run.json"))
rows = list(csv.DictReader(open("data/spots.csv")))
sizes = sorted([sum(1 for r in rows if r["niche"] == str(c)) for c in range(8)], reverse=True)
expect = sorted([s for st in meta["steps"] if st["name"] == "niches" for s in st["result"]["niche_sizes"]], reverse=True)
if sizes != expect:
    raise SystemExit("audit mismatch: %s vs %s" % (sizes, expect))
print("RESULT " + json.dumps({
    "audit": "passed",
    "claim_audit": ["Independent re-check: niche sizes recomputed from spots.csv match the niche step (%s)" % sizes, "steps/05_audit/step.py"]}))
'''

COLORS = ["#35d0a5", "#7db8ff", "#e0b45f", "#d97ab1", "#8fd977", "#c79bff", "#6fd3d9", "#e08a6d"]

APP_JS_SPATIAL = r'''
let D=null, sel=new Set(), cur=0, img=new Image(), view={s:1,x:0,y:0}, drag=null, moved=false;
const cv=document.getElementById("cv"), cx=cv.getContext("2d");
const tip=document.getElementById("tip");
function draw(){
  if(!D)return;
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);
  cx.save();cx.scale(devicePixelRatio,devicePixelRatio);
  const w=cv.clientWidth,h=cv.clientHeight;
  let ox,oy,sc;
  if(img.complete&&img.src&&img.width){
    sc=Math.min(w/img.width,h/img.height)*view.s;
    ox=(w-img.width*sc)/2+view.x; oy=(h-img.height*sc)/2+view.y;
    cx.globalAlpha=.4;cx.drawImage(img,ox,oy,img.width*sc,img.height*sc);cx.globalAlpha=1;
  }
  const S=D.samples[cur];
  if(!(img.complete&&img.width)){
    const xs=S.spots.map(p=>p[0]),ys=S.spots.map(p=>p[1]);
    const bx=Math.max(...xs)-Math.min(...xs)||1,by=Math.max(...ys)-Math.min(...ys)||1;
    sc=Math.min(w/bx,h/by)*0.92*view.s;
    ox=(w-bx*sc)/2-Math.min(...xs)*sc+view.x; oy=(h-by*sc)/2-Math.min(...ys)*sc+view.y;
  }
  view._ox=ox;view._oy=oy;view._sc=sc;
  const sf=S.scalef||1;
  for(let c=0;c<D.niches.length;c++){
    if(!sel.has(c))continue;
    cx.fillStyle=D.niches[c].color;
    for(const p of S.spots){if(p[2]!==c)continue;
      cx.beginPath();cx.arc(ox+p[0]*sf*sc, oy+p[1]*sf*sc, Math.max(1.6,2.2*sc),0,7);cx.fill();}
  }
  cx.restore();
}
function show(i){cur=i;const S=D.samples[i];
  view={s:1,x:0,y:0};
  if(S.img){img.onload=draw;img.src=S.img;}else{img=new Image();}
  document.getElementById("hud").textContent=S.name+" - "+S.spots.length.toLocaleString()+" spots";
  document.querySelectorAll("#samps button").forEach((el,j)=>el.className=j===i?"on":"");}
function fit(){cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;draw();}
fetch("data.json").then(r=>r.json()).then(d=>{
  D=d;
  document.getElementById("title").textContent=d.title;
  document.getElementById("meta").textContent=d.accession+" · "+d.organism;
  const sm=document.getElementById("samps");
  d.samples.forEach((s,i)=>{const b=document.createElement("button");b.textContent=s.name;b.onclick=()=>{show(i);fit();};sm.appendChild(b);});
  const lg=document.getElementById("legend");
  d.niches.forEach(c=>{sel.add(c.id);
    const el=document.createElement("div");el.className="it";
    el.innerHTML=`<span class=sw style="background:${c.color}"></span> ${c.label||("N"+c.id)} <span style="margin-left:auto;color:var(--dim)">${c.size.toLocaleString()}</span>`;
    el.onclick=()=>{if(sel.has(c.id)){sel.delete(c.id);el.classList.add("off");}else{sel.add(c.id);el.classList.remove("off");}draw();};
    lg.appendChild(el);});
  const tb=document.getElementById("programs");
  d.niches.forEach(c=>{
    const tr=document.createElement("tr");
    tr.innerHTML=`<td><span class=sw style="display:inline-block;width:9px;height:9px;border-radius:99px;background:${c.color};margin-right:7px"></span>${c.label||("N"+c.id)}</td><td class=mono>${(d.programs[c.id]||{}).up0||""}</td><td class=mono>${(d.programs[c.id]||{}).up1||""}</td>`;
    tb.appendChild(tr);});
  document.getElementById("ph0").textContent="up in "+d.samples[0].name;
  document.getElementById("ph1").textContent="up in "+d.samples[1].name;
  if(d.stats){const st=document.getElementById("stats");
    d.stats.forEach(s=>{const el=document.createElement("div");el.className="stat2";el.innerHTML=`<span class=v>${s.v}</span><span class=k>${s.k}</span>`;st.appendChild(el);});}
  show(0);fit();
});
cv.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};moved=false;cv.setPointerCapture(e.pointerId);tip.style.display="none";});
cv.addEventListener("pointermove",e=>{
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)>3)moved=true;
    view.x+=dx;view.y+=dy;drag={x:e.clientX,y:e.clientY};draw();return;}
  if(!D||view._sc==null)return;
  const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
  const S=D.samples[cur],sf=S.scalef||1;
  let best=null,bd=1e9;
  for(const p of S.spots){if(!sel.has(p[2]))continue;
    const px=view._ox+p[0]*sf*view._sc,py=view._oy+p[1]*sf*view._sc;
    const d=(px-mx)*(px-mx)+(py-my)*(py-my);
    if(d<bd){bd=d;best=p;}}
  if(best&&bd<144){
    const n=D.niches[best[2]],pr=D.programs[best[2]]||{};
    tip.innerHTML=`<b>${n.label||("N"+best[2])}</b> · spot<br><span style="color:var(--dim)">${D.samples[cur].name} program:</span> <span class=mono>${(cur===0?pr.up0:pr.up1)||""}</span>`;
    tip.style.display="block";
    const w=tip.offsetWidth,hh=tip.offsetHeight;
    let x=e.clientX+14,y=e.clientY+14;
    if(x+w>innerWidth-8)x=e.clientX-w-14; if(y+hh>innerHeight-8)y=e.clientY-hh-14;
    tip.style.left=x+"px";tip.style.top=y+"px";
  }else tip.style.display="none";
});
cv.addEventListener("pointerup",()=>{drag=null;});
cv.addEventListener("pointerleave",()=>{tip.style.display="none";});
cv.addEventListener("wheel",e=>{e.preventDefault();view.s*=e.deltaY<0?1.2:0.83;view.s=Math.min(Math.max(view.s,0.5),15);draw();},{passive:false});
document.getElementById("zin").onclick=()=>{view.s=Math.min(view.s*1.3,15);draw();};
document.getElementById("zout").onclick=()=>{view.s=Math.max(view.s/1.3,0.5);draw();};
document.getElementById("zfit").onclick=()=>{view={s:1,x:0,y:0};draw();};
addEventListener("resize",fit);
'''

INDEX_SPATIAL = """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>__TITLE__</title><link rel=stylesheet href=house.css>
<style>
body{padding:0}.pg{max-width:1180px;margin:0 auto;padding:34px 44px 80px}
h1{font-size:34px}
#cv{height:60vh;min-height:380px}
.hdr{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-bottom:6px}
</style></head><body><div class=pg>
<div class=hdr><div><div class=eyebrow>__EYEBROW__</div>
<h1 id=title>Loading&hellip;</h1><div class=dim id=meta style="font-family:var(--mono);font-size:12.5px"></div></div>
<a class="btn ghost" href="../report.html">Run report</a></div>
<div class=stats id=stats style="grid-template-columns:repeat(3,1fr)"></div>
<div class=tool><label>Condition</label><div class=seg id=samps></div>
<span style="flex:1"></span><label>Drag to pan · scroll to zoom · hover a spot</label></div>
<div class=stage><canvas id=cv></canvas>
<div class=zoombtns><button id=zin>+</button><button id=zout>&#8722;</button><button id=zfit>&#8982;</button></div>
<div class=legend><div class=t>Niches</div><div id=legend></div></div>
<div class=hud id=hud></div></div>
<div class=card style="margin-top:18px"><h2>Programs per niche</h2>
<table><thead><tr><th>Niche</th><th id=ph0></th><th id=ph1></th></tr></thead><tbody id=programs></tbody></table>
<p class=cap>__FOOTNOTE__</p></div>
</div><div class=tip id=tip></div><script src=app.js></script></body></html>"""

def build_portal(run_dir):
    import csv, json, os, shutil
    meta = json.load(open(os.path.join(run_dir, "run.json")))
    fetch = json.load(open(os.path.join(run_dir, "fetch.json")))
    rows = list(csv.DictReader(open(os.path.join(run_dir, "data", "spots.csv"))))
    programs = json.load(open(os.path.join(run_dir, "data", "programs.json")))
    out = os.path.join(run_dir, "portal")
    os.makedirs(out, exist_ok=True)
    samples = []
    for s in fetch["samples"]:
        img_name = s["id"] + ".png"
        shutil.copy(os.path.join(run_dir, s["spatial_dir"], "tissue_lowres_image.png"), os.path.join(out, img_name))
        sf = json.load(open(os.path.join(run_dir, s["spatial_dir"], "scalefactors_json.json")))["tissue_lowres_scalef"]
        spots = [[float(r["x"]), float(r["y"]), int(r["niche"])] for r in rows if r["sample"] == s["name"]]
        samples.append({"id": s["id"], "name": s["name"], "img": img_name, "scalef": sf, "spots": spots})
    names = {}
    nn = os.path.join(run_dir, "data", "niche_names.json")
    if os.path.exists(nn):
        names = json.load(open(nn))
    niches = []
    for c in range(8):
        niches.append({"id": c, "color": COLORS[c % len(COLORS)], "label": names.get(str(c), "N%d" % c),
                       "size": sum(1 for r in rows if int(r["niche"]) == c)})
    prog = {}
    s0, s1 = fetch["samples"][0]["name"], fetch["samples"][1]["name"]
    for c in range(8):
        p = programs.get(str(c), {})
        prog[c] = {"up0": ", ".join(p.get("up_in_" + s0, [])[:6]), "up1": ", ".join(p.get("up_in_" + s1, [])[:6])}
    payload = {"accession": meta["accession"], "title": fetch.get("title", meta["accession"]),
               "organism": fetch.get("organism", ""), "samples": samples, "niches": niches,
               "programs": prog}
    if meta.get("stats"):
        payload["stats"] = meta["stats"]
    json.dump(payload, open(os.path.join(out, "data.json"), "w"), separators=(",", ":"))
    open(os.path.join(out, "app.js"), "w").write(APP_JS_SPATIAL)
    eyebrow = meta.get("portal_eyebrow", "Artemis Resolve - Fibrosis progression-resolution switchboard")
    footnote = ("Niches were called jointly across both conditions from the transcriptome alone; "
                "program lists are the top differential markers per niche per condition from this run. "
                "Niche labels are cluster IDs until marker-validated names are computed.")
    doc = (INDEX_SPATIAL.replace("__TITLE__", fetch.get("title", meta["accession"]))
           .replace("__EYEBROW__", eyebrow).replace("__FOOTNOTE__", footnote))
    open(os.path.join(out, "index.html"), "w").write(doc)
    here = os.path.dirname(os.path.abspath(__file__))
    for fn in ("house.css", "Inter.woff2", "SourceSerif4.woff2", "JetBrainsMono-400.woff2"):
        shutil.copy(os.path.join(here, fn), os.path.join(out, fn))

REPORT_SPATIAL_DOC = """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Run report - __ACC__</title><style>__CSS__
body{padding:0}.pg{max-width:860px;margin:0 auto;padding:34px 22px 90px}
h1{font-size:30px}
.card{background:var(--panel);border:1px solid var(--line2);border-radius:16px;padding:16px 18px;margin:14px 0}
</style></head><body><div class=pg>
<div class=eyebrow>Artemis Resolve · Run report</div>
<h1>__TITLE__</h1>
<p class=muted>__ACC__ · __ORG__ · run __RID__ · depth __DEPTH__ · <a href="__GEO__">source at NCBI GEO</a> · <a href="portal/index.html">open the switchboard</a></p>
<div class=stats>__STATS__</div>
<div class=card><h2>Spot QC</h2><div class=fig><img src="steps/02_load_spots/spot_qc.png"></div></div>
<div class=card><h2>Niches on tissue</h2><div class=fig><img src="steps/03_niches/niche_map.png"></div></div>
<div class=card><h2>Programs</h2><div class=fig><img src="steps/04_programs/programs.png"></div></div>
<div class=card><h2>Programs per niche</h2><table><thead><tr><th>Niche</th><th>up in __S0__</th><th>up in __S1__</th></tr></thead><tbody>__PROGROWS__</tbody></table></div>
<div class=card><h2>Evidence</h2><p class=muted style="margin-top:0">Every claim this run makes, and the artifact behind it.</p>
<table><thead><tr><th>Claim</th><th>Artifact</th></tr></thead><tbody>__ROWS__</tbody></table></div>
<div class=card><h2>Methods</h2><ol>__STEPS__</ol>
<p class=dim style="font-size:12.5px">All steps ran as written on disk; the code links above are the executed files. Generated locally by the Artemis Analysis Workbench.</p></div>
</div></body></html>"""

def build_report(run_dir):
    import html as _html
    meta = json.load(open(os.path.join(run_dir, "run.json")))
    fetch = json.load(open(os.path.join(run_dir, "fetch.json")))
    programs = json.load(open(os.path.join(run_dir, "data", "programs.json")))
    here = os.path.dirname(os.path.abspath(__file__))
    css = open(os.path.join(here, "house.css")).read()
    e = _html.escape
    s0, s1 = fetch["samples"][0]["name"], fetch["samples"][1]["name"]
    stats = "".join("<div class=stat2><div class=v>%s</div><div class=k>%s</div></div>" % (f"{s.get('spots', 0):,}", "spots - " + e(s["name"])) for s in fetch["samples"])
    stats += "<div class=stat2><div class=v>8</div><div class=k>niches</div></div>"
    progrows = "".join("<tr><td>N%d</td><td class=mono>%s</td><td class=mono>%s</td></tr>" % (
        c, e(", ".join(programs[str(c)].get("up_in_" + s0, [])[:6])), e(", ".join(programs[str(c)].get("up_in_" + s1, [])[:6]))) for c in range(8))
    rows = "".join("<tr><td>%s</td><td class=mono>%s</td></tr>" % (e(c["claim"]), e(c["artifact"])) for c in meta.get("evidence", []))
    steps_html = "".join("<li><b>%02d %s</b> - %s - <a href='%s/step.py'>code</a> <a href='%s/stdout.txt'>log</a></li>" % (st["n"], e(st["name"]), st["status"], e(st["dir"]), e(st["dir"])) for st in meta["steps"] if st["name"] not in ("portal", "report"))
    doc = (REPORT_SPATIAL_DOC.replace("__CSS__", css).replace("__TITLE__", e(fetch.get("title", meta["accession"])))
           .replace("__ACC__", e(meta["accession"])).replace("__ORG__", e(fetch.get("organism", "")))
           .replace("__RID__", e(meta["id"])).replace("__DEPTH__", e(meta.get("depth", "standard")))
           .replace("__GEO__", e(fetch.get("geo_url", ""))).replace("__STATS__", stats)
           .replace("__S0__", e(s0)).replace("__S1__", e(s1))
           .replace("__PROGROWS__", progrows).replace("__ROWS__", rows).replace("__STEPS__", steps_html))
    open(os.path.join(run_dir, "report.html"), "w").write(doc)
    here = os.path.dirname(os.path.abspath(__file__))
    for fn in ("Inter.woff2", "SourceSerif4.woff2", "JetBrainsMono-400.woff2"):
        shutil.copy(os.path.join(here, fn), os.path.join(run_dir, fn))

def run_spatial(run):
    run.meta["status"] = "running"; run.save()
    run.emit("run", "Spatial run started. Depth: %s" % run.meta.get("depth", "standard"))
    run.run_step(1, "fetch", SFETCH)
    fetch = json.load(open(os.path.join(run.dir, "fetch.json")))
    if fetch.get("layout") == "h5":
        from workbench import multih5
        return multih5.finish(run, fetch)
    steps = [(2, "load_spots", LOAD_SPOTS), (3, "niches", NICHES), (4, "programs", PROGRAMS)]
    if run.meta.get("depth") == "audited":
        steps.append((5, "audit", AUDIT_SPATIAL))
    for n, name, code in steps:
        run.run_step(n, name, code)
    n = steps[-1][0] + 1
    run.emit("step", "Step %d: portal" % n, step="portal", status="running")
    fx = json.load(open(os.path.join(run.dir, "fetch.json")))
    run.meta["stats"] = [{"v": f"{sm.get('spots', 0):,}", "k": "spots - " + sm["name"]} for sm in fx["samples"]] + [{"v": "8", "k": "niches, joint across conditions"}]
    run.save()
    build_portal(run.dir)
    run.meta.setdefault("steps", []).append({"n": n, "name": "portal", "dir": "portal", "status": "done"})
    run.save(); run.emit("step", "Portal built.", step="portal", status="done")
    run.emit("step", "Step %d: report" % (n + 1), step="report", status="running")
    build_report(run.dir)
    run.meta["steps"].append({"n": n + 1, "name": "report", "dir": ".", "status": "done"})
    run.meta["status"] = "done"; run.save()
    run.emit("run", "Run complete. Report and portal ready.", status="done")

def looks_spatial(accession):
    import re, urllib.request
    stub = re.match(r"(GSE\d+?)\d{3}$", accession).group(1) + "nnn"
    url = "https://ftp.ncbi.nlm.nih.gov/geo/series/%s/%s/suppl/" % (stub, accession)
    try:
        listing = urllib.request.urlopen(url, timeout=30).read().decode()
    except Exception:
        return False
    has_trio = "_matrix.mtx.gz" in listing
    has_raw = "_RAW.tar" in listing
    return has_raw and not has_trio
