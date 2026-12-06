/* Spot lens: the four real Visium sections from GSE322883, one dot per real spot, recoloured on demand. Data: data/spots.json (computed in analysis). */
(function(){"use strict";
var cv=document.getElementById("lens"); if(!cv)return; var cx=cv.getContext("2d"),D=null,mode="cls",cur=null,tgt=null,t0=0,hover=-1;
var PAL=["#1F6F78","#0072B2","#009E73","#E69F00","#56B4E9","#D55E00","#CC79A7","#0B1F2A"];
function hex(h){return[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
function ramp(v,lo,hi){var t=Math.max(0,Math.min(1,(v-lo)/(hi-lo))),a=[228,238,239],b=[20,128,138];return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function col(r){var i;if(mode==="cls")return hex(PAL[r[3]]);if(mode==="imm")return ramp(r[4],0,0.8);if(mode==="fib")return ramp(r[5],0,1);
 i=D.cols.indexOf(mode);var mx=D.max[mode];return ramp(r[i],0,mx);}
function fit(){var dpr=Math.min(2,devicePixelRatio||1);cv.width=cv.clientWidth*dpr;cv.height=cv.clientHeight*dpr;draw(1);}
function lay(){var w=cv.clientWidth,h=cv.clientHeight,narrow=w<620,cols=narrow?2:4,rows=narrow?2:1,cw=w/cols,ch=(h-22*rows-6)/rows,s=Math.min(cw/(D.w*1.04),ch/(D.h*1.04));return{cols:cols,cw:cw,ch:ch,s:s};}
function draw(){if(!D)return;var dpr=cv.width/cv.clientWidth,L=lay();cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,cv.clientWidth,cv.clientHeight);
 cx.font="600 11px JetBrains Mono, monospace";cx.fillStyle="#6b665c";
 for(var i=0;i<4;i++){var gx=(i%L.cols)*L.cw,gy=Math.floor(i/L.cols)*(L.ch+22)+20;cx.fillText(D.samples[i].toUpperCase(),gx+8,gy-6);}
 var r=Math.max(1.4,70*L.s);var n=D.rows.length;
 for(var k=0;k<n;k++){var q=D.rows[k],i2=q[0],gx2=(i2%L.cols)*L.cw+(L.cw-D.w*L.s)/2,gy2=Math.floor(i2/L.cols)*(L.ch+22)+20+(L.ch-D.h*L.s)/2;
  var c=cur[k];cx.fillStyle="rgb("+(c[0]|0)+","+(c[1]|0)+","+(c[2]|0)+")";var px=gx2+q[1]*L.s,py=gy2+q[2]*L.s;
  cx.beginPath();cx.arc(px,py,r,0,6.2832);cx.fill();}
}
function step(t){var done=true;for(var k=0;k<cur.length;k++){var a=cur[k],b=tgt[k];for(var j=0;j<3;j++){var d=b[j]-a[j];if(Math.abs(d)>0.8){a[j]+=d*0.14;done=false;}else a[j]=b[j];}}draw();if(!done)requestAnimationFrame(step);}
function set(m,instant){mode=m;tgt=D.rows.map(col);if(instant){cur=tgt.map(function(c){return c.slice();});draw();}else requestAnimationFrame(step);
 document.querySelectorAll("[data-lens]").forEach(function(b){b.classList.toggle("on",b.dataset.lens===m);});
 var lg=document.getElementById("lensleg");if(lg){if(m==="cls"){lg.innerHTML=D.cts.map(function(c,i){return'<span><i style="background:'+PAL[i]+'"></i>'+c+'</span>';}).join("");}else{var lab=m==="imm"?"Immune share of spot RNA (0 to 0.8)":m==="fib"?"Fibroblast share of spot RNA (0 to 1)":m+" (log-normalised, 0 to "+D.max[m].toFixed(1)+")";lg.innerHTML='<span><i style="background:#E4EEEF"></i>low</span><span><i style="background:#14808A"></i>high</span><span class="mono" style="margin-left:6px">'+lab+'</span>';}}}
fetch("data/spots.json").then(function(r){return r.json();}).then(function(j){D=j;D.max={};D.genes.forEach(function(g){var i=D.cols.indexOf(g),m=0;D.rows.forEach(function(r){if(r[i]>m)m=r[i];});D.max[g]=Math.max(1,Math.ceil(m*10)/10*0.8);});
 var N=D.rows.length;cur=[];for(var k=0;k<N;k++)cur.push([228,238,239]);fit();set("cls",false);document.getElementById("lensmeta").textContent=N.toLocaleString()+" real spots";
 cv.setAttribute("data-ready","1");});
document.querySelectorAll("[data-lens]").forEach(function(b){b.addEventListener("click",function(){if(D)set(b.dataset.lens,false);});});
addEventListener("resize",function(){if(D)fit();});
})();
