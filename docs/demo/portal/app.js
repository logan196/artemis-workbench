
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
