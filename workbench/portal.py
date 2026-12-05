"""Portal generator: a standalone interactive explorer per run (house style).
Output: <run>/portal/{index.html, app.js, data.json, house.css} - hostable anywhere."""
import csv, json, os, shutil

COLORS = ["#35d0a5", "#7db8ff", "#e0b45f", "#d97ab1", "#8fd977", "#c79bff", "#6fd3d9", "#e08a6d"]

APP_JS = r'''
let D=null, sel=new Set(), view={x:0,y:0,s:1}, drag=null;
const cv=document.getElementById("cv"), cx=cv.getContext("2d");
function fit(){cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;draw();}
function draw(){
  if(!D)return;
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);
  cx.save();cx.scale(devicePixelRatio,devicePixelRatio);
  const w=cv.clientWidth,h=cv.clientHeight,pad=40;
  const s=Math.min(w,h)-pad*2;
  const ox=(w-s)/2-view.x*s, oy=(h-s)/2-view.y*s;
  for(let c=0;c<D.clusters.length;c++){
    if(!sel.has(c))continue;
    cx.fillStyle=D.clusters[c].color;
    for(const p of D.cells){if(p[2]!==c)continue;
      cx.fillRect(ox+(p[0]-D.minx)*view.s*s/D.span, oy+(p[1]-D.miny)*view.s*s/D.span, 2, 2);}
  }
  cx.restore();
}
fetch("data.json").then(r=>r.json()).then(d=>{
  D=d;
  const xs=d.cells.map(p=>p[0]),ys=d.cells.map(p=>p[1]);
  d.minx=Math.min(...xs);d.maxx=Math.max(...xs);d.miny=Math.min(...ys);d.maxy=Math.max(...ys);
  d.span=Math.max(d.maxx-d.minx,d.maxy-d.miny);
  d.clusters.forEach(c=>sel.add(c.id));
  document.getElementById("title").textContent=d.title;
  document.getElementById("meta").textContent=d.accession+" · "+d.organism+" · "+d.cells.length.toLocaleString()+" cells · "+d.embedding;
  if(d.limitations&&d.limitations.length){document.getElementById("lim").style.display="";document.getElementById("limlist").innerHTML=d.limitations.map(t=>"<li>"+t.replace(/&/g,"&amp;").replace(/</g,"&lt;")+"</li>").join("")}
  const lg=document.getElementById("legend");
  d.clusters.forEach(c=>{
    const el=document.createElement("label");el.className="cl";
    el.innerHTML=`<input type=checkbox checked data-c="${c.id}"> <i style="background:${c.color}"></i> C${c.id} <span class=slate>${c.size.toLocaleString()} cells · ${c.markers.slice(0,3).map(m=>m.gene).join(", ")}</span>`;
    el.querySelector("input").onchange=e=>{e.target.checked?sel.add(c.id):sel.delete(c.id);draw();};
    lg.appendChild(el);
  });
  const tb=document.getElementById("markers");
  d.clusters.forEach(c=>{
    const tr=document.createElement("tr");
    tr.innerHTML=`<td><i class=dot style="background:${c.color}"></i>C${c.id}</td><td>${c.size.toLocaleString()}</td><td class=mono>${c.markers.map(m=>m.gene).join(", ")}</td>`;
    tb.appendChild(tr);
  });
  fit();
});
cv.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId);});
cv.addEventListener("pointermove",e=>{if(!drag)return;const s=(Math.min(cv.clientWidth,cv.clientHeight)-80);
  view.x-=(e.clientX-drag.x)/s*view.s;view.y-=(e.clientY-drag.y)/s*view.s;drag={x:e.clientX,y:e.clientY};draw();});
cv.addEventListener("pointerup",()=>drag=null);
cv.addEventListener("wheel",e=>{e.preventDefault();view.s*=e.deltaY<0?1.2:0.83;view.s=Math.min(Math.max(view.s,0.5),20);draw();},{passive:false});
addEventListener("resize",fit);
'''

INDEX = """<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>__TITLE__</title><link rel=stylesheet href=house.css>
<style>
body{padding:0}.pg{max-width:1060px;margin:0 auto;padding:26px 22px 70px}
h1{font-size:24px;margin:.2em 0 .3em}
#cv{width:100%;height:52vh;min-height:320px;background:rgba(255,255,255,.02);border:1px solid var(--line2);border-radius:14px;touch-action:none;cursor:grab}
.cl{display:block;padding:5px 0;font-size:13.5px;cursor:pointer;color:var(--slate)}
.cl:hover{color:var(--text)}
.cl i{display:inline-block;width:11px;height:11px;border-radius:3px;margin:0 6px 0 4px;vertical-align:-1px}
.dot{display:inline-block;width:9px;height:9px;border-radius:99px;margin-right:7px}
input[type=checkbox]{width:auto;accent-color:var(--teal)}
.hdr{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px}
.card{background:var(--panel);border:1px solid var(--line2);border-radius:16px;padding:16px 18px;margin:14px 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:720px){.grid2{grid-template-columns:1fr}}
</style></head><body><div class=pg>
<div class=hdr><div><div class=eyebrow>Artemis Analysis Workbench · Cell explorer</div>
<h1 id=title>Loading&hellip;</h1><div class=muted id=meta></div></div>
<a class="btn ghost" href="../report.html">Run report</a></div>
<div class=card style="padding:10px"><canvas id=cv></canvas></div>
<div class=grid2><div class=card><h2>Clusters</h2><div id=legend></div></div>
<div class=card><h2>Markers</h2><table><thead><tr><th>Cluster</th><th>Cells</th><th>Top markers</th></tr></thead><tbody id=markers></tbody></table></div></div>
<div class=card id=lim style="display:none;border-color:rgba(224,168,74,.4)"><div class=eyebrow style="color:#e0a84a">Limitations</div><ul id=limlist style="margin:.4em 0 0 1.1em;font-size:13.5px;line-height:1.55"></ul></div>
<p class=dim style="font-size:12.5px">Drag to pan, scroll to zoom. Every figure and number here was computed by this run; code and data are in the run's Files view.</p>
</div><script src=app.js></script></body></html>"""

def build(run_dir):
    meta = json.load(open(os.path.join(run_dir, "run.json")))
    fetch = json.load(open(os.path.join(run_dir, "fetch.json")))
    rows = list(csv.DictReader(open(os.path.join(run_dir, "data", "cells.csv"))))
    markers = json.load(open(os.path.join(run_dir, "data", "markers.json")))
    cells = [[float(r["x"]), float(r["y"]), int(r["cluster"])] for r in rows]
    embed = next((s["result"].get("embedding", "UMAP") for s in meta["steps"] if s["name"] == "embed"), "UMAP")
    clusters = []
    for c in range(8):
        clusters.append({"id": c, "color": COLORS[c % len(COLORS)],
                         "size": sum(1 for p in cells if p[2] == c),
                         "markers": markers.get(str(c), [])[:10]})
    out = os.path.join(run_dir, "portal")
    os.makedirs(out, exist_ok=True)
    json.dump({"accession": meta["accession"], "title": fetch.get("title", meta["accession"]),
               "organism": fetch.get("organism", ""), "embedding": embed, "limitations": meta.get("limitations", []),
               "cells": cells, "clusters": clusters}, open(os.path.join(out, "data.json"), "w"), separators=(",", ":"))
    open(os.path.join(out, "app.js"), "w").write(APP_JS)
    open(os.path.join(out, "index.html"), "w").write(INDEX.replace("__TITLE__", fetch.get("title", meta["accession"])))
    here = os.path.dirname(os.path.abspath(__file__))
    for fn in ("house.css", "Inter.woff2", "SourceSerif4.woff2", "JetBrainsMono-400.woff2"):
        shutil.copy(os.path.join(here, fn), os.path.join(out, fn))
