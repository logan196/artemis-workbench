(function(){
const $=s=>document.querySelector(s),dpr=Math.min(window.devicePixelRatio||1,2);
// ---- dodecahedron welcome
const PHI=(1+Math.sqrt(5))/2;let V=[];[[1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1],[-1,1,1],[-1,1,-1],[-1,-1,1],[-1,-1,-1],[0,1/PHI,PHI],[0,1/PHI,-PHI],[0,-1/PHI,PHI],[0,-1/PHI,-PHI],[1/PHI,PHI,0],[1/PHI,-PHI,0],[-1/PHI,PHI,0],[-1/PHI,-PHI,0],[PHI,0,1/PHI],[PHI,0,-1/PHI],[-PHI,0,1/PHI],[-PHI,0,-1/PHI]].forEach(v=>V.push(v));
const E=[];const el=2/PHI;for(let i=0;i<20;i++)for(let j=i+1;j<20;j++){const d=Math.hypot(V[i][0]-V[j][0],V[i][1]-V[j][1],V[i][2]-V[j][2]);if(Math.abs(d-el)<.01)E.push([i,j])}
let wt0=performance.now(),wdone=false,dataReady=false,minShown=false;
function dod(t){const c=$('#dod'),x=c.getContext('2d');x.clearRect(0,0,520,520);const a=t*.0006,b=t*.0004;const P=V.map(v=>{let [X,Y,Z]=v;let c1=Math.cos(a),s1=Math.sin(a);[X,Z]=[X*c1+Z*s1,-X*s1+Z*c1];c1=Math.cos(b);s1=Math.sin(b);[Y,Z]=[Y*c1-Z*s1,Y*s1+Z*c1];const k=300/(4+Z);return[260+X*k*.85,260+Y*k*.85,Z]});
 const p=Math.min(1,(t-wt0)/1200);E.forEach(([i,j],n)=>{const q=Math.min(1,Math.max(0,p*1.6-n/E.length*.6));if(q<=0)return;const A=P[i],B=P[j];x.strokeStyle=`rgba(20,128,138,${.25+.6*((A[2]+B[2])/2+2)/4})`;x.lineWidth=2;x.beginPath();x.moveTo(A[0],A[1]);x.lineTo(A[0]+(B[0]-A[0])*q,A[1]+(B[1]-A[1])*q);x.stroke()});
 P.forEach(p0=>{x.fillStyle='#14808A';x.beginPath();x.arc(p0[0],p0[1],3.2,0,6.3);x.fill()})}
function wloop(t){if(wdone)return;dod(t);requestAnimationFrame(wloop)}requestAnimationFrame(wloop);
function closeWel(){if(wdone)return;wdone=true;$('#wel').classList.add('out');setTimeout(()=>$('#wel').remove(),800)}
$('#skip').onclick=closeWel;setTimeout(()=>{minShown=true;if(dataReady)closeWel()},2300);
// ---- data
fetch('data.json').then(r=>r.json()).then(D=>{
const M=D.meta;document.title='Artemis Biolabs x '+M.audience_short+': '+M.name;$('#wt').textContent=M.name+': '+M.subtitle;$('#brs').textContent='Custom portal, '+M.name;$('#ld').textContent='';
$('#chap').textContent=M.chapter;$('#h1').textContent=M.h1;$('#lede').textContent=M.lede;$('#forl').innerHTML=M.for_html;$('#herotag').textContent=M.herotag;$('#foot').textContent='Artemis Biolabs, artemislabs.bio. Analysis of public data. Not a validated result.';
$('#stats').innerHTML=M.stats.map(s=>`<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');
$('#qh').textContent=M.qh;$('#qg').innerHTML=M.q.map(c=>`<div class="card"><span class="tagline">${c.tag}</span><h3>${c.h}</h3><ul class="clean">${c.li.map(l=>`<li>${l}</li>`).join('')}</ul></div>`).join('');
$('#ih').textContent=M.ih;
$('#meth').innerHTML='<div>'+M.methods.map((m,i)=>`<details${i==0?' open':''}><summary>${m[0]}</summary><p>${m[1]}</p></details>`).join('')+'</div>';
$('#lim').innerHTML=M.limits.map(l=>`<li>${l}</li>`).join('');
if(M.fnote)$('#fnote').textContent=M.fnote;
$('#pipes').innerHTML=(M.further||[]).map((p,i)=>`<div class="pipe"><span class="lab">Proposed ${i+1}</span><h3>${p[0]}</h3><span class="tl">${p[1]}</span><p>${p[2]}</p><p class="need"><b>Needs:</b> ${p[3]}</p></div>`).join('');
$('#nx').innerHTML=M.next.map(n=>`<div><b>${n[0]}</b><span>${n[1]}</span></div>`).join('');
const U=D.umap,n=U.x.length,COL=D.colorings,names=Object.keys(COL);
let cur=names[0],hl=null,hlText='',gene=null,ox0=0,oy0=0,sc=1,view={k:1,tx:0,ty:0};
const GN=D.genes||{};const G={};Object.keys(GN).forEach(g=>{const s=atob(GN[g]);const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);G[g]=a});
function colOf(i){if(gene){const v=G[gene][i]/255;const r=Math.round(235-v*215),g=Math.round(232-v*104),b=Math.round(222-v*84);return`rgb(${r},${g},${b})`}const c=COL[cur];return c.pal[c.idx[i]%c.pal.length]}
function fit(c,h){const w=c.parentElement.clientWidth||600;const H=h||(c.getAttribute('height')|0)||400;c.style.width=w+'px';c.style.height=H+'px';c.width=w*dpr;c.height=H*dpr;const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);return{x,w,h:H}}
let prog=0;const scatter=[];for(let i=0;i<n;i++)scatter.push([Math.random(),Math.random()]);
const explorerHeight=($('#ex').getAttribute('height')|0)||400;
function draw(c,o){o=o||{};const hh=o.fullh||explorerHeight;const{x,w,h}=fit(c,c.id=='hero'?c.parentElement.clientHeight:hh);const p=18,s0=Math.min(w-2*p,h-2*p),ox=(w-s0)/2,oy=(h-s0)/2;const V2=c.id=='ex'?view:{k:1,tx:0,ty:0};
 const e=o.ease==null?1:o.ease;const r=c.id=='hero'?1.5:1.7*Math.min(2.2,Math.sqrt(V2.k));
 for(let pass=0;pass<2;pass++){for(let i=0;i<n;i++){const inh=!hl||hl[i];if((pass==0)==inh)continue;let X=U.x[i],Y=U.y[i];if(e<1){X=scatter[i][0]+(X-scatter[i][0])*e;Y=scatter[i][1]+(Y-scatter[i][1])*e}
  const px=ox+X*s0,py=oy+Y*s0;const qx=(px-w/2)*V2.k+w/2+V2.tx,qy=(py-h/2)*V2.k+h/2+V2.ty;if(qx<-5||qy<-5||qx>w+5||qy>h+5)continue;
  x.globalAlpha=inh?.85:.1;x.fillStyle=c.id=='hero'?COL[names[0]].pal[COL[names[0]].idx[i]%COL[names[0]].pal.length]:colOf(i);x.beginPath();x.arc(qx,qy,inh?r:r*.8,0,6.3);x.fill()}}x.globalAlpha=1;c._m={ox,oy,s0,w,h}}
let actI=null;function leg(){const el=$('#exleg');if(gene){el.innerHTML=`<div class="li" style="cursor:default"><i style="background:rgb(20,128,138)"></i>${gene}: higher expression</div><div class="li" style="cursor:default"><i style="background:#ebe8de"></i>none detected</div>`;return}const c=COL[cur];el.innerHTML=c.labels.map((l,i)=>`<div class="li${actI===i?' act':''}${actI!=null&&actI!==i?' dim':''}" data-i="${i}"><i style="background:${c.pal[i%c.pal.length]}"></i>${l}</div>`).join('')}
function ex(){if(!hl||!hlText.startsWith('Showing only: '))actI=null;draw($('#ex'));leg();$('#hln').textContent=hlText}
// hero scatter-settle
const hero=$('#hero');let t0=null;function hl_anim(t){if(!t0)t0=t;const e=Math.min(1,(t-t0)/1800),k=1-Math.pow(1-e,3);draw(hero,{ease:k});if(e<1)requestAnimationFrame(hl_anim)}
// modes UI
function modesUI(){const gs=$('#gs');if(gs)gs.value=gene||'';$('#modes').innerHTML=names.map(k=>`<button class="chip${k==cur&&!gene?' on':''}" data-k="${k}">${COL[k].title}</button>`).join('')+(hl?'<button class="chip" id="clr">Clear highlight</button>':'')}
$('#modes').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id=='clr'){hl=null;hlText='';modesUI();ex();return}cur=b.dataset.k;gene=null;($('#gs')&&($('#gs').value=''));modesUI();ex()};
const gk=Object.keys(G).sort();$('#gsel').innerHTML=gk.length?`<select id="gs"><option value="">Color by gene...</option>${gk.map(g=>`<option>${g}</option>`).join('')}</select><span class="fine">${gk.length} marker genes, log expression</span>`:'';
if(gk.length)$('#gs').onchange=e=>{gene=e.target.value||null;modesUI();ex()};
$('#exleg').onclick=e=>{const li=e.target.closest('.li');if(!li||gene||li.dataset.i==null)return;const i=+li.dataset.i,c=COL[cur];if(actI===i){actI=null;hl=null;hlText='';modesUI();ex();return}actI=i;const m=new Array(n);for(let j=0;j<n;j++)m[j]=c.idx[j]==i;hl=m;hlText='Showing only: '+c.labels[i];modesUI();ex()};
// cards
function chart(ch){if(!ch)return'';if(ch.type=='stack'){return`<div class="ch">`+ch.rows.map(r=>`<div class="sr"><span class="l" title="${r[0]}">${r[0]}</span><span class="b">${r[1].map((v,i)=>`<i style="width:${v*100}%;background:${ch.pal[i]}"></i>`).join('')}</span><span class="v">${r[2]||''}</span></div>`).join('')+`<div class="cl">${ch.cats.map((c,i)=>`<span><i style="background:${ch.pal[i]}"></i>${c}</span>`).join('')}</div></div>`}
 if(ch.type=='bars'){const mx=Math.max(...ch.rows.map(r=>r[1]));return`<div class="ch">`+ch.rows.map(r=>`<div class="sr"><span class="l" title="${r[0]}">${r[0]}</span><span class="b"><i style="width:${r[1]/mx*100}%;background:${r[3]||'#14808A'}"></i></span><span class="v">${r[2]||r[1]}</span></div>`).join('')+(ch.note?`<div class="cl">${ch.note}</div>`:'')+`</div>`}return''}
$('#cards').innerHTML=D.cards.map((c,i)=>`<div class="ic"><span class="lab">Insight ${i+1}</span><h3>${c.h}</h3><p>${c.p}</p>${chart(c.chart)}${c.show?`<button type="button" class="btn ghost" data-c="${i}">Show me the cells</button>`:''}</div>`).join('');
$('#cards').onclick=e=>{const a=e.target.closest('[data-c]');if(!a)return;const c=D.cards[+a.dataset.c].show;cur=c.color||cur;gene=c.gene||null;if(gene&&G[gene]){}else gene=null;if(c.hl){const cc=COL[c.hl[0]],set=new Set(c.hl[1].map(v=>cc.labels.indexOf(v)));const m=new Array(n);for(let j=0;j<n;j++)m[j]=set.has(cc.idx[j]);hl=m;hlText=c.note||''}else{hl=null;hlText=c.note||''}modesUI();ex();$('#explorer').scrollIntoView({behavior:'smooth',block:'start'})};
// interaction
window.__view=()=>view;const exc=$('#ex');let drag=null;const ptrs=new Map();let pd=0;
function zoomAt(mx,my,f){const nk=Math.min(12,Math.max(1,view.k*f)),k2=nk/view.k;view.tx=(mx-exc.clientWidth/2)*(1-k2)+view.tx*k2;view.ty=(my-exc.clientHeight/2)*(1-k2)+view.ty*k2;view.k=nk;if(nk==1){view.tx=0;view.ty=0}ex()}
exc.addEventListener('pointerdown',e=>{ptrs.set(e.pointerId,[e.clientX,e.clientY]);if(ptrs.size==2){const p=[...ptrs.values()];pd=Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]);drag=null}else drag={x:e.clientX,y:e.clientY,tx:view.tx,ty:view.ty};exc.setPointerCapture(e.pointerId)});
exc.addEventListener('pointermove',e=>{if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,[e.clientX,e.clientY]);if(ptrs.size==2){const p=[...ptrs.values()],d=Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]);if(pd>0){const r=exc.getBoundingClientRect();zoomAt((p[0][0]+p[1][0])/2-r.left,(p[0][1]+p[1][1])/2-r.top,d/pd)}pd=d;$('#tip').style.display='none';return}if(drag){view.tx=drag.tx+e.clientX-drag.x;view.ty=drag.ty+e.clientY-drag.y;ex();$('#tip').style.display='none';return}tipf(e)});
const pend=e=>{ptrs.delete(e.pointerId);pd=0;drag=null};exc.addEventListener('pointerup',pend);exc.addEventListener('pointercancel',pend);
const zb=document.createElement('div');zb.className='zb';zb.innerHTML='<button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">&minus;</button><button type="button" data-z="reset">Reset zoom</button>';exc.parentElement.appendChild(zb);
zb.onclick=e=>{const b=e.target.closest('button');if(!b)return;const z=b.dataset.z;if(z=='reset'){view={k:1,tx:0,ty:0};ex()}else zoomAt(exc.clientWidth/2,exc.clientHeight/2,z=='in'?1.5:1/1.5)};
exc.addEventListener('wheel',e=>{e.preventDefault();const r=exc.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,f=e.deltaY<0?1.18:1/1.18,nk=Math.min(12,Math.max(1,view.k*f)),k2=nk/view.k;view.tx=(mx-exc.clientWidth/2)*(1-k2)+view.tx*k2;view.ty=(my-exc.clientHeight/2)*(1-k2)+view.ty*k2;view.k=nk;if(nk==1){view.tx=0;view.ty=0}ex()},{passive:false});
exc.addEventListener('dblclick',()=>{view={k:1,tx:0,ty:0};ex()});
function tipf(e){const m=exc._m;if(!m)return;const r=exc.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;let best=-1,bd=100;for(let i=0;i<n;i+=1){if(hl&&!hl[i])continue;const X=(m.ox+U.x[i]*m.s0-m.w/2)*view.k+m.w/2+view.tx,Y=(m.oy+U.y[i]*m.s0-m.h/2)*view.k+m.h/2+view.ty;const d=(X-px)*(X-px)+(Y-py)*(Y-py);if(d<bd){bd=d;best=i}}
 const t=$('#tip');if(best<0){t.style.display='none';return}t.style.display='block';t.innerHTML=names.map(k=>`${COL[k].title}: <b>${COL[k].labels[COL[k].idx[best]]}</b>`).join('<br>')+(gene?`<br>${gene}: ${(G[gene][best]/255).toFixed(2)} of max`:'');const tw=t.offsetWidth,th=t.offsetHeight;t.style.left=Math.max(4,Math.min(e.clientX+12,innerWidth-tw-4))+'px';t.style.top=Math.max(4,Math.min(e.clientY+12,innerHeight-th-4))+'px'}
exc.addEventListener('pointerleave',()=>$('#tip').style.display='none');
function all(){hero_static();modesUI();ex()}function hero_static(){draw(hero)}
modesUI();dataReady=true;if(minShown)closeWel();requestAnimationFrame(t=>{hl_anim(t)});setTimeout(()=>{ex()},50);
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(all,150)});
});})();
