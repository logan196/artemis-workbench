/* Live code panel: codeview.js from portals/common/codeview plus a generic "pipeline" replay visual (step list built from the script itself). */
/* Code review view + generator replay. Data: window.PKCODE (built from the real scripts and saved result files). */
(function(){
var D=document,C=window.PKCODE;if(!C)return;
var red=matchMedia('(prefers-reduced-motion: reduce)').matches;
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function el(t,c,h){var e=D.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e}
var FILES={};C.files.forEach(function(f){FILES[f.id]=f});
var cache={};
function lines(f){if(cache[f.id])return cache[f.id];var g=window.Prism&&Prism.languages[f.lang];var h=g?Prism.highlight(f.code,g,f.lang):esc(f.code);
 var out=[],cur='',st=[],i=0;while(i<h.length){var ch=h[i];if(ch==='<'){var j=h.indexOf('>',i),tag=h.slice(i,j+1);if(tag[1]==='/')st.pop();else st.push(tag);cur+=tag;i=j+1;continue}
 if(ch==='\n'){for(var q=0;q<st.length;q++)cur+='</span>';out.push(cur);cur=st.join('');i++;continue}cur+=ch;i++}out.push(cur);
 if(out.length&&out[out.length-1].replace(/<[^>]+>/g,'')==='')out.pop();return(cache[f.id]=out)}
function pre(f,noteSet){var L=lines(f),h='';for(var i=0;i<L.length;i++)h+='<span class="ln'+(noteSet&&noteSet[i+1]?' note':'')+'" data-n="'+(i+1)+'">'+(L[i]||' ')+'</span>';return'<pre class="language-'+f.lang+'"><code>'+h+'</code></pre>'}
function scrollToLine(box,n){var ln=box.querySelector('.ln[data-n="'+n+'"]');if(!ln)return;var top=ln.offsetTop-box.clientHeight*.3;box.scrollTo({top:Math.max(0,top),behavior:red?'auto':'smooth'})}

/* ---------------- code review ---------------- */
function review(root){
 root.innerHTML='<div class="cv-shell"><div class="cv-title"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span class="t">'+esc(C.project)+' · analysis · read-only</span></div>'+
 '<div class="cv-body"><nav class="cv-tree" aria-label="Files"></nav><div class="cv-main"><div class="cv-tabs" role="tablist"></div><div class="cv-crumb"></div><div class="cv-ed" tabindex="0" aria-label="Source code"></div>'+
 '<div class="cv-out"><div class="bar"><span>Raw outputs</span></div><pre aria-live="polite"></pre></div></div><aside class="cv-notes"></aside></div><div class="cv-status"><span class="lang"></span><span class="cnt"></span><span>UTF-8</span><span>Read-only copy of the script that produced the results</span></div></div>';
 var tree=root.querySelector('.cv-tree'),tabs=root.querySelector('.cv-tabs'),crumb=root.querySelector('.cv-crumb'),ed=root.querySelector('.cv-ed'),notes=root.querySelector('.cv-notes'),obar=root.querySelector('.cv-out .bar'),opre=root.querySelector('.cv-out pre'),slang=root.querySelector('.cv-status .lang'),scnt=root.querySelector('.cv-status .cnt');
 var open=[],cur=null,groups={};
 C.files.forEach(function(f){(groups[f.group]=groups[f.group]||[]).push(f)});
 var th='<h5>Explorer</h5>';Object.keys(groups).forEach(function(g){th+='<div class="fold">'+esc(g)+'</div>';groups[g].forEach(function(f){th+='<button type="button" data-id="'+f.id+'"><span class="ext '+(f.lang==='r'?'r':'py')+'">'+(f.lang==='r'?'R':'PY')+'</span>'+esc(f.name)+(f.status==='explored'?'<span class="x">explored</span>':'')+'</button>'})});
 tree.innerHTML=th;
 tree.addEventListener('click',function(e){var b=e.target.closest('button[data-id]');if(b)show(b.getAttribute('data-id'))});
 function drawTabs(){tabs.innerHTML=open.map(function(id){var f=FILES[id];return'<button type="button" role="tab" data-id="'+id+'" class="'+(id===cur?'on':'')+'" aria-selected="'+(id===cur)+'"><span class="ext">'+(f.lang==='r'?'R':'py')+'</span>'+esc(f.name)+'<span class="cl" data-x="'+id+'" title="Close">×</span></button>'}).join('')}
 tabs.addEventListener('click',function(e){var x=e.target.getAttribute('data-x');if(x){e.stopPropagation();if(open.length>1){open.splice(open.indexOf(x),1);if(cur===x)show(open[open.length-1]);else drawTabs()}return}var b=e.target.closest('button[data-id]');if(b)show(b.getAttribute('data-id'))});
 function mark(a,b){ed.querySelectorAll('.ln.hl').forEach(function(l){l.classList.remove('hl')});for(var i=a;i<=b;i++){var l=ed.querySelector('.ln[data-n="'+i+'"]');if(l)l.classList.add('hl')}scrollToLine(ed,a)}
 function show(id){var f=FILES[id];if(!f)return;if(open.indexOf(id)<0){open.push(id);if(open.length>6)open.shift()}cur=id;drawTabs();
  tree.querySelectorAll('button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-id')===id)});
  var ns={};f.notes.forEach(function(n){ns[n[0]]=1});ed.innerHTML=pre(f,ns);ed.scrollTop=0;
  crumb.textContent=f.path;slang.textContent=f.lang==='r'?'R':'Python';scnt.textContent=lines(f).length+' lines';
  notes.innerHTML='<h4>What this script does</h4><span class="badge '+f.status+'">'+(f.status==='explored'?'EXPLORED, NOT USED FOR HEADLINE NUMBERS':'USED FOR THE PORTAL RESULTS')+'</span><p class="sum">'+f.summary+'</p><h4>Step by step</h4>'+
   f.notes.map(function(n,i){return'<button type="button" class="n" data-i="'+i+'"><b>L'+n[0]+(n[1]>n[0]?'-'+n[1]:'')+'</b>'+n[2]+'</button>'}).join('');
  obar.innerHTML='<span>Raw outputs</span>'+(f.outputs.length?f.outputs.map(function(o,i){return'<button type="button" data-o="'+i+'" class="'+(i?'':'on')+'">'+esc(o.name)+'</button>'}).join(''):'');
  opre.innerHTML=f.outputs.length?outText(f.outputs[0]):'<span class="m"># This script writes no tabular output; see the notes.</span>';}
 function outText(o){return'<span class="m"># '+esc(o.meta)+'</span>\n'+esc(o.text)}
 notes.addEventListener('click',function(e){var b=e.target.closest('button.n');if(!b)return;var n=FILES[cur].notes[+b.getAttribute('data-i')];notes.querySelectorAll('button.n').forEach(function(x){x.classList.toggle('on',x===b)});mark(n[0],n[1])});
 obar.addEventListener('click',function(e){var b=e.target.closest('button[data-o]');if(!b)return;obar.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b)});opre.innerHTML=outText(FILES[cur].outputs[+b.getAttribute('data-o')])});
 (C.open||[]).forEach(function(id){if(FILES[id]&&open.indexOf(id)<0)open.push(id)});show(C.open&&C.open[0]||C.files[0].id);
 var tl=D.getElementById('cv-tools');if(tl)tl.innerHTML=C.tools.map(function(t){return'<a href="'+t[1]+'" target="_blank" rel="noopener"><b>'+esc(t[0])+'</b><small>'+esc(t[2])+'</small><code>'+esc(t[1].replace('https://',''))+'</code></a>'}).join('');
}

/* ---------------- drawing helpers ---------------- */
var COL={ink:'#e8eeee',ink2:'#9fb0b0',dim:'#4a5656',teal:'#3cc0ad',amber:'#e0a84a',rose:'#e0607e',blue:'#6aa8ff',grid:'#2a3434',green:'#7DC242'};
function fit(cv){var r=cv.getBoundingClientRect(),dp=Math.min(2,window.devicePixelRatio||1);cv.width=Math.max(10,r.width*dp);cv.height=Math.max(10,r.height*dp);var c=cv.getContext('2d');c.setTransform(dp,0,0,dp,0,0);return[c,r.width,r.height]}
function txt(c,s,x,y,o){o=o||{};c.font=(o.w||400)+' '+(o.s||12)+'px '+(o.m?'Consolas,monospace':'system-ui,sans-serif');c.fillStyle=o.c||COL.ink;c.textAlign=o.a||'left';c.textBaseline=o.b||'middle';c.globalAlpha=o.al==null?1:o.al;c.fillText(s,x,y);c.globalAlpha=1}
function dot(c,x,y,r,col,al){c.globalAlpha=al==null?1:al;c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.globalAlpha=1}
function line(c,x1,y1,x2,y2,col,w,al,dash){c.globalAlpha=al==null?1:al;c.strokeStyle=col;c.lineWidth=w||1;c.setLineDash(dash||[]);c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);c.globalAlpha=1}
function curve(c,x1,y1,x2,y2,col,w,al,f){f=f==null?1:f;c.globalAlpha=al;c.strokeStyle=col;c.lineWidth=w;c.beginPath();var mx=(x1+x2)/2;c.moveTo(x1,y1);
 var n=24;for(var i=1;i<=n*f;i++){var t=i/n,a=1-t;var x=a*a*a*x1+3*a*a*t*mx+3*a*t*t*mx+t*t*t*x2,y=a*a*a*y1+3*a*a*t*y1+3*a*t*t*y2+t*t*t*y2;c.lineTo(x,y)}c.stroke();c.globalAlpha=1}
function ease(t){return t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2}
function fmt(n){return Math.round(n).toLocaleString('en-US')}
function table(c,x,y,w,cols,rows,shown,o){o=o||{};var rh=o.rh||20,cw=cols.map(function(k){return k[1]*w});var xx=x;cols.forEach(function(k,i){txt(c,k[0],xx+(k[2]==='r'?cw[i]-4:0),y,{s:11,c:COL.ink2,w:600,a:k[2]==='r'?'right':'left'});xx+=cw[i]});
 line(c,x,y+10,x+w,y+10,COL.grid,1);for(var r=0;r<rows.length;r++){var al=Math.max(0,Math.min(1,shown-r));if(al<=0)break;xx=x;for(var i=0;i<cols.length;i++){txt(c,String(rows[r][i]),xx+(cols[i][2]==='r'?cw[i]-4:0),y+rh*(r+1)+2,{s:12,m:i>0,c:(o.hl&&o.hl(r,i))||COL.ink,a:cols[i][2]==='r'?'right':'left',al:al});xx+=cw[i]}}}
function axes(c,x,y,w,h,xr,yr,xl,yl,ticks){c.strokeStyle=COL.grid;c.lineWidth=1;c.strokeRect(x,y,w,h);txt(c,xl,x+w/2,y+h+26,{s:11,c:COL.ink2,a:'center'});c.save();c.translate(x-34,y+h/2);c.rotate(-Math.PI/2);txt(c,yl,0,0,{s:11,c:COL.ink2,a:'center'});c.restore();
 (ticks||[]).forEach(function(tk){var px=x+(tk-xr[0])/(xr[1]-xr[0])*w;if(px>=x-1&&px<=x+w+1)txt(c,String(tk),px,y+h+11,{s:10,c:COL.ink2,a:'center',m:1});var py=y+h-(tk-yr[0])/(yr[1]-yr[0])*h;if(py>=y-1&&py<=y+h+1)txt(c,String(tk),x-5,py,{s:10,c:COL.ink2,a:'right',m:1})})}

function mkData(g){var st=(g.steps||[]).map(function(sp){var t=String(sp.note||'').replace(/^[\s"'#]+|[\s"'#]+$/g,'');if(t.length<3)t='run block';return['L'+sp.lines[0]+(sp.lines[1]>sp.lines[0]?'-'+sp.lines[1]:''),t]});return{file:g.file,steps:st,outs:[]}}
/* ---------------- generator visuals (all values from saved result files) ---------------- */
var VZ={};
VZ.pipeline=function(c,W,H,P,d){
 var n=d.steps.length,top=34,bot=d.outs.length?40:14,rh=Math.max(16,Math.min(30,(H-top-bot)/Math.max(1,n)));
 txt(c,d.file,20,16,{s:12,m:1,c:'#dcdcaa'});txt(c,n+' steps, replayed in order',W-20,16,{s:11,c:COL.ink2,a:'right'});
 for(var i=0;i<n;i++){var p=P(i),y=top+i*rh+rh/2,s=d.steps[i];
  line(c,20,y,W-20,y,COL.grid,1,.6);
  txt(c,s[0],20,y-1,{s:11,m:1,c:p>0?COL.teal:COL.dim});
  var bw=(W-20-W*.30)*Math.max(0,Math.min(1,p));c.globalAlpha=p>0?.22:0;c.fillStyle=COL.teal;c.fillRect(W*.30-6,y-rh*.36,bw,rh*.72);c.globalAlpha=1;
  var mx=Math.max(12,Math.floor((W*.70-46)/6.6)),tt=s[1].length>mx?s[1].slice(0,mx-1)+'\u2026':s[1];txt(c,tt,W*.30,y-1,{s:12,c:p>=1?COL.ink:p>0?'#ffffff':COL.dim,al:p>0?1:.55});
  if(p>=1)txt(c,'\u2713',W-24,y-1,{s:12,c:COL.green,a:'right'})}
 if(d.outs.length){var a=P(n-1);if(a>0)txt(c,'\u2192 '+d.outs.join('   '),20,H-18,{s:11,m:1,c:COL.green,al:a})}
};

VZ.network=function(c,W,H,P,d){
 var top=P(5)>0?H*.58:H-20,F=d.factors,R=d.receptors,HB=d.hubs;
 var fx=W*.16,rx=W*.52,hx=W*.86,y0=26,fy=function(i){return y0+(top-y0-10)*i/(F.length-1)},ry=function(i){return y0+(top-y0-10)*i/Math.max(1,R.length-1)},hy=function(i){return y0+12+(top-y0-34)*i/(HB.length-1)};
 txt(c,'ST266 factors ('+F.length+')',fx,10,{s:10,c:COL.ink2,a:'right',w:600});
 var p0=P(0),p1=P(1),p2=P(2),p3=P(3),p4=P(4);
 if(p1>0){txt(c,'receptors ('+R.length+')',rx,10,{s:10,c:COL.ink2,a:'center',w:600,al:p1});
  txt(c,'LIANA consensus rows: '+fmt(d.liana*ease(p1))+'   OmniPath directed edges: '+fmt(d.omni*ease(p1)),W*.5,top+2,{s:11,c:COL.ink2,a:'center',m:1,al:p4>0?0:1})}
 var rIdx={};R.forEach(function(r,i){rIdx[r[0]]=i});
 if(p1>0)R.forEach(function(r,i){dot(c,rx,ry(i),r[1]>1?3.2:2.2,r[1]>1?COL.blue:'#56708a',p1*.9);if(r[1]>1&&p2>0)txt(c,r[0]+' ('+r[1]+')',rx+7,ry(i),{s:9,c:COL.blue,al:p2})});
 var nm=F.filter(function(f){return f[1]}).length,mi=0;
 F.forEach(function(f,i){var a=Math.max(0,Math.min(1,p0*F.length-i));if(a<=0)return;var mapped=f[1];var my=mi;if(mapped)mi++;
  var y=fy(i),k=Math.max(0,Math.min(1,p2*nm-my));
  if(mapped&&k>0)f[2].forEach(function(r){var j=rIdx[r];if(j!=null)curve(c,fx+4,y,rx-3,ry(j),COL.teal,1,.22,k)});
  var hk=Math.max(0,Math.min(1,p3*nm-my));
  if(mapped&&hk>0)f[3].forEach(function(h){var j=HB.indexOf(h);if(j>=0)curve(c,rx+70,(y+hy(j))/2,hx-4,hy(j),COL.amber,1,.3*hk,hk)});
  var col=COL.ink;if(!mapped&&p2>=1)col=COL.dim;if(p4>0&&mapped)col=f[3].length?COL.teal:COL.rose;
  dot(c,fx+2,y,3.4,col,a);txt(c,f[0],fx-6,y,{s:11,a:'right',c:col,al:a,m:1});
  if(!mapped&&p2>=1)txt(c,'no LIANA receptor',fx+10,y,{s:9,c:COL.dim});
  if(p4>0&&mapped)txt(c,f[3].length?'\u2713':'\u00d7',fx+10,y,{s:11,c:col,al:p4,w:700})});
 if(p3>0)HB.forEach(function(h,i){var hit=d.hit_nodes.indexOf(h)>=0;dot(c,hx,hy(i),4,hit?COL.amber:COL.dim,p3);txt(c,h,hx+8,hy(i),{s:10,m:1,c:hit?COL.amber:COL.ink2,al:p3})});
 if(p3>0)txt(c,'TLR4 / NF-kB nodes',hx,10,{s:10,c:COL.ink2,a:'center',w:600,al:p3});
 if(p4>0)txt(c,d.obs+' of '+nm+' factors reach a TLR4 / NF-kB node within two steps',W*.5,top+4,{s:13,w:600,c:COL.teal,a:'center',al:p4});
 var p5=P(5),p6=P(6);if(p5>0){var bx=60,by=top+30,bw=W-90,bh=H-by-36,n=Math.floor(d.null.length*(p5>=1?1:ease(p5))),cnt=new Array(15).fill(0);for(var i=0;i<n;i++)cnt[d.null[i]]++;
  var mx=d.null_max;axes(c,bx,by,bw,bh,[-.5,14.5],[0,mx],'factors (of '+nm+') reaching a node, per random ligand set','sets',[0,2,4,6,8,10,12,14]);
  for(var b=0;b<15;b++){var hgt=cnt[b]/mx*bh;c.fillStyle='#5f8f96';c.fillRect(bx+(b/15)*bw+3,by+bh-hgt,bw/15-6,hgt)}
  txt(c,'random draws: '+fmt(n)+' / '+fmt(d.null.length),bx+8,by+10,{s:11,m:1,c:COL.ink2});
  if(p6>0){var ox=bx+((d.obs+.5)/15)*bw;line(c,ox,by,ox,by+bh,COL.rose,2,p6);txt(c,'observed '+d.obs,ox-6,by+12,{s:11,c:COL.rose,a:'right',w:700,al:p6});txt(c,'random mean '+d.mean+'   p = '+d.p,bx+bw-6,by+28,{s:12,m:1,c:COL.ink,a:'right',al:p6})}}
};
VZ.geomx=function(c,W,H,P,d){
 var p0=P(0),p1=P(1),p2=P(2),p3=P(3),p4=P(4),p5=P(5),p6=P(6),R=d.rois;
 if(p3<1){var a=1-p3,cols=14,cw=Math.min(34,(W-60)/cols),gx=(W-cw*cols)/2,gy=60;
  txt(c,fmt(d.genes*ease(p0))+' genes  x  '+Math.round(R.length*ease(p0))+' regions (SCT counts, log2)',W/2,28,{s:13,m:1,a:'center',al:a});
  var order=R.map(function(r,i){return i});if(p1>0)order.sort(function(i,j){return(R[i][2]-R[j][2])||(R[i][1]<R[j][1]?-1:1)});
  order.forEach(function(ri,k){if(k>=R.length*p0)return;var r=R[ri],x=gx+(k%cols)*cw,y=gy+Math.floor(k/cols)*cw;c.globalAlpha=a;c.fillStyle=p1>0?(r[1]==='Epi'?COL.teal:COL.amber):'#4b5a5a';c.fillRect(x+2,y+2,cw-4,cw-4);c.globalAlpha=1;
   if(p1>0)txt(c,String(r[2]),x+cw/2,y+cw/2,{s:9,c:'#0d1414',a:'center',al:a*p1,w:700})});
  if(p1>0){txt(c,'\u25a0 PanCK+ epithelial ('+d.n_epi+')',gx,gy+cw*4+22,{s:12,c:COL.teal,al:a*p1});txt(c,'\u25a0 CD45+ immune ('+d.n_imm+')',gx+190,gy+cw*4+22,{s:12,c:COL.amber,al:a*p1});txt(c,'number = patient',gx+360,gy+cw*4+22,{s:11,c:COL.ink2,al:a*p1})}
  if(p2>0)d.sets.forEach(function(s,i){var x=gx+i*(cw*cols/4);txt(c,s.label,x,gy+cw*4+60,{s:11,c:COL.ink2,al:a*Math.min(1,p2*4-i)});txt(c,s.n_genes+' genes',x,gy+cw*4+80,{s:14,m:1,w:700,al:a*Math.min(1,p2*4-i)})});
  if(p3<=0)return}
 var px=50,py=36,pw=(p5>0?W*.52:W-80)-px,ph=H-py-56,lo=d.ylim[0],hi=d.ylim[1],Y=function(v){return py+ph-(v-lo)/(hi-lo)*ph},X=function(s){return px+pw*(s==='Epi'?.28:.72)};
 axes(c,px,py,pw,ph,[0,1],[lo,hi],'','shared NEC core score (mean z)',[-1,-.5,0,.5,1]);
 txt(c,'PanCK+ epithelial',X('Epi'),py+ph+14,{s:11,a:'center',c:COL.teal});txt(c,'CD45+ immune',X('Imm'),py+ph+14,{s:11,a:'center',c:COL.amber});
 R.forEach(function(r,i){var a=Math.max(0,Math.min(1,p3*R.length-i));if(a<=0)return;var j=((i*37)%17)/17-.5;dot(c,X(r[1])+j*pw*.16,Y(r[0]),2.6,r[1]==='Epi'?COL.teal:COL.amber,.55*a)});
 var pr=d.sets[0].pairs;pr.forEach(function(q,i){var a=Math.max(0,Math.min(1,p4*pr.length-i));if(a<=0)return;line(c,X('Epi'),Y(q[1]),X('Epi')+(X('Imm')-X('Epi'))*a,Y(q[1])+(Y(q[2])-Y(q[1]))*a,COL.ink,2,.9);dot(c,X('Epi'),Y(q[1]),4,COL.ink);if(a>=1){dot(c,X('Imm'),Y(q[2]),4,COL.ink);txt(c,'patient '+q[0],X('Imm')+8,Y(q[2]),{s:10,c:COL.ink2})}});
 if(p5>0){var tx=W*.56,tw=W*.42;txt(c,'Within-patient test, epithelial minus immune',tx,py+4,{s:12,w:600,c:COL.ink});
  table(c,tx,py+30,tw,[['gene set',.42],['epi higher',.2,'r'],['median',.18,'r'],['p',.2,'r']],d.sets.map(function(s){return[s.short,s.test.patients_epi_higher+' of '+s.test.n_patients,(s.test.epi_minus_imm_median>0?'+':'')+s.test.epi_minus_imm_median.toFixed(2),s.test.wilcoxon_p.toFixed(3)]}),p5*d.sets.length,{rh:24,hl:function(r,i){return i===3&&d.sets[r].test.wilcoxon_p<.05?COL.teal:null}});
  txt(c,'0.031 is the smallest two-sided p possible with 6 patients',tx,py+30+24*5+8,{s:11,c:COL.ink2,al:p5});
  if(p6>0)d.written.forEach(function(w,i){txt(c,'\u2192 '+w,tx,py+30+24*5+40+i*18,{s:11,m:1,c:COL.green,al:Math.min(1,p6*d.written.length-i)})})}
};
VZ.retest=function(c,W,H,P,d){
 var p0=P(0),p1=P(1),p2=P(2),p3=P(3),p4=P(4);
 var ph=H*.46,py=30,gap=60,pw=(W-90-gap)/2;
 if(p1<=0){txt(c,'Subjects with both week 0 and week 6 biopsies, by arm',W/2,24,{s:13,a:'center'});var k=0;d.arms.forEach(function(a,ai){txt(c,a[0]+' ('+a[1]+')',40,62+ai*90,{s:12,c:ai?COL.blue:COL.amber,w:600});for(var i=0;i<a[1];i++){var al=Math.max(0,Math.min(1,p0*(d.arms[0][1]+d.arms[1][1])-k));k++;c.globalAlpha=al;c.fillStyle=ai?COL.blue:COL.amber;c.fillRect(40+(i%30)*((W-80)/30),76+ai*90+Math.floor(i/30)*16,(W-80)/30-4,12);c.globalAlpha=1}});return}
 [['TIPARP',p1,0],['CYP1A1',p2,1]].forEach(function(g){var gene=g[0],pp=g[1],x=60+g[2]*(pw+gap),pr=d.pairs[gene],lo=d.lim[gene][0],hi=d.lim[gene][1];
  var X=function(v){return x+(v-lo)/(hi-lo)*pw},Y=function(v){return py+ph-(v-lo)/(hi-lo)*ph};
  c.strokeStyle=COL.grid;c.strokeRect(x,py,pw,ph);line(c,X(lo),Y(lo),X(hi),Y(hi),COL.dim,1,1,[4,4]);
  txt(c,gene+', placebo pairs',x,py-12,{s:12,w:600});txt(c,'week 0 (log2)',x+pw/2,py+ph+14,{s:10,c:COL.ink2,a:'center'});
  [lo,hi].forEach(function(v){txt(c,v.toFixed(1),X(v),py+ph+4,{s:9,c:COL.ink2,a:'center',m:1,b:'top'});txt(c,v.toFixed(1),x-4,Y(v),{s:9,c:COL.ink2,a:'right',m:1})});
  var n=Math.floor(pr.length*Math.min(1,pp*1.25));for(var i=0;i<n;i++)dot(c,X(pr[i][0]),Y(pr[i][1]),3.4,gene==='TIPARP'?COL.teal:COL.amber,.85);
  var row=d.rows.filter(function(r){return r[0]===gene})[0];
  var sa=g[2]===0?p2:Math.max(0,pp*1.6-.6);if(sa>0)txt(c,'r = '+row[2]+'   SD of change = '+row[1]+' log2',x+6,py+12,{s:12,m:1,al:Math.min(1,sa)});
  if(p3>0)txt(c,'rho with inflammation '+row[3]+'   above lower quartile '+row[4],x+6,py+30,{s:11,m:1,c:COL.ink2,al:p3})});
 if(p4>0)table(c,40,py+ph+50,W-80,[['gene',.22],['SD of change',.2,'r'],['retest r',.18,'r'],['rho, inflammation',.2,'r'],['above q25',.2,'r']],d.rows,p4*d.rows.length,{rh:19,hl:function(r,i){return d.rows[r][0]==='TIPARP'?COL.teal:d.rows[r][0]==='CYP1A1'?COL.amber:null}});
};
VZ.forest=function(c,W,H,P,d){
 var p0=P(0),p1=P(1),p2=P(2),p3=P(3),p4=P(4),p5=P(5),p6=P(6);
 txt(c,'d = mean(healed) - mean(healthy);  SE = sqrt(va/na + vb/nb);  Welch df',20,18,{s:12,m:1,c:'#dcdcaa',al:p0});
 if(p1>0)d.cohorts.forEach(function(k,i){var a=Math.max(0,Math.min(1,p1*3-i));txt(c,k[0],20,44+i*18,{s:12,al:a,c:i===2?COL.ink2:COL.ink});txt(c,'n = '+k[1]+' healed, '+k[2]+' healthy',W*.62,44+i*18,{s:12,m:1,al:a,c:i===2?COL.ink2:COL.ink})});
 var fx=W*.42,fw=W*.5,fy=118,lo=-.3,hi=1,X=function(v){return fx+(v-lo)/(hi-lo)*fw};
 if(p2>0){txt(c,'TIPARP, log2 difference from healthy (95% CI)',20,fy,{s:12,w:600});line(c,X(0),fy+10,X(0),fy+104,COL.dim,1,1,[3,3]);[0,.5,1].forEach(function(t){txt(c,String(t),X(t),fy+112,{s:10,m:1,c:COL.ink2,a:'center'})});
  d.tiparp.forEach(function(r,i){var a=Math.max(0,Math.min(1,p2*3-i));if(a<=0)return;var y=fy+24+i*22;txt(c,r[0],20,y,{s:11,c:i===2?COL.ink2:COL.ink,al:a});line(c,X(r[2]),y,X(r[2])+(X(r[3])-X(r[2]))*a,y,i===2?COL.ink2:COL.teal,2);dot(c,X(r[1]),y,4.5,i===2?COL.ink2:COL.teal,a);txt(c,(r[1]>0?'+':'')+r[1].toFixed(2),X(hi)+6,y,{s:11,m:1,al:a,c:COL.ink2})})}
 if(p3>0){var y=fy+24+3*22,pl=d.pooled,e=ease(p3);txt(c,'Pooled, two independent cohorts',20,y,{s:11,w:700,c:COL.amber,al:p3});c.globalAlpha=p3;c.fillStyle=COL.amber;c.beginPath();c.moveTo(X(pl[1]),y);c.lineTo(X(pl[0]),y-7*e);c.lineTo(X(pl[2]),y);c.lineTo(X(pl[0]),y+7*e);c.closePath();c.fill();c.globalAlpha=1;
  txt(c,'+'+pl[0].toFixed(2)+' ('+pl[1].toFixed(2)+' to '+pl[2].toFixed(2)+'), p = '+pl[3]+', '+(Math.pow(2,pl[0])).toFixed(2)+'x',X(hi)+6,y,{s:11,m:1,c:COL.amber,al:p3})}
 var ty=fy+150;if(p4>0){txt(c,'Same pooling for the other genes',20,ty,{s:12,w:600});table(c,20,ty+22,W*.56,[['gene',.3],['pooled log2',.26,'r'],['95% CI',.28,'r'],['p',.16,'r']],d.genes,p4*d.genes.length,{rh:19,hl:function(r,i){return i===3&&parseFloat(d.genes[r][3])<.05?COL.teal:null}})}
 if(p5>0){txt(c,'Paired subjects for 80% power',W*.62,ty,{s:12,w:600});table(c,W*.62,ty+22,W*.35,[['gene',.4],['1.5x',.3,'r'],['2x',.3,'r']],d.power,p5*d.power.length,{rh:19})}
 if(p6>0)txt(c,'\u2192 out/eq_meta_independent.json',20,H-16,{s:11,m:1,c:COL.green,al:p6});
};

/* ---------------- generator engine ---------------- */
function gen(root){
 var gs=C.gens;root.innerHTML='<div class="cv-shell"><div class="cv-title"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span class="t">generator · replay of the actual run</span></div>'+
 '<div class="cv-body"><div class="cv-ed" tabindex="0" aria-label="Script being replayed"></div><div class="cv-gpanel"><div class="cv-ghead"><span class="rp">REPLAY OF THE ACTUAL RUN</span><select aria-label="Choose a script">'+gs.map(function(g,i){return'<option value="'+i+'">'+esc(g.title)+'</option>'}).join('')+'</select>'+
 '<div class="cv-ctl"><button type="button" class="lc-play">Play</button><button type="button" class="g lc-pause">Pause</button><button type="button" class="g lc-step">Step</button><button type="button" class="g lc-reset">Reset</button></div></div><div class="cv-prog"><i></i></div>'+
 '<div class="cv-gviz"><canvas aria-label="Result built from the saved output files"></canvas></div><div class="cv-gstep" aria-live="polite"></div><pre class="cv-glog" aria-label="Run log"></pre></div></div>'+
 '<div class="cv-status"><span class="fn"></span><span class="sn"></span><span>Values come from the saved result files, not recomputed in the browser</span></div></div>';
 var ed=root.querySelector('.cv-ed'),cv=root.querySelector('canvas'),stepEl=root.querySelector('.cv-gstep'),log=root.querySelector('.cv-glog'),bar=root.querySelector('.cv-prog i'),sel=root.querySelector('select'),fn=root.querySelector('.fn'),sn=root.querySelector('.sn');
 var g,k=-1,t=1,playing=false,hold=0,last=0,raf=0,lastLine=0;
 function load(i){g=gs[i];var f=FILES[g.file];ed.innerHTML=pre(f);ed.scrollTop=0;fn.textContent=f.path;k=-1;t=1;playing=false;log.innerHTML='<span class="c"># '+esc(g.lede)+'</span>\n';stepEl.innerHTML='Press Play to replay <b>'+esc(f.name)+'</b> step by step, or Step through it.';lastLine=0;paint();btns()}
 function P(i){return i<k?1:i===k?t:0}
 function paint(){var r=fit(cv);r[0].clearRect(0,0,r[1],r[2]);VZ[g.kind](r[0],r[1],r[2],P,g.data||(g.data=mkData(g)));
  var s=g.steps[k];ed.querySelectorAll('.ln.run,.ln.cur').forEach(function(l){l.classList.remove('run');l.classList.remove('cur')});
  var cr=ed.querySelector('.cv-caret');if(cr)cr.remove();
  if(s){var a=s.lines[0],b=s.lines[1],c=Math.min(b,a+Math.floor(t*(b-a+1)));for(var n=a;n<=c;n++){var l=ed.querySelector('.ln[data-n="'+n+'"]');if(l)l.classList.add(n===c?'cur':'run')}
   var cl=ed.querySelector('.ln[data-n="'+c+'"]');if(cl&&!red&&t<1)cl.appendChild(el('span','cv-caret'));if(c!==lastLine){lastLine=c;var ln=ed.querySelector('.ln[data-n="'+c+'"]');if(ln){var tp=ln.offsetTop-ed.clientHeight*.35;ed.scrollTop=Math.max(0,tp)}}}
  bar.style.width=(g.steps.length?((k+(k>=0?t:0))/g.steps.length*100):0)+'%';sn.textContent=k<0?'ready':'step '+(k+1)+' of '+g.steps.length}
 function enter(i){k=i;t=red?1:0;var s=g.steps[k];stepEl.innerHTML='<b>L'+s.lines[0]+(s.lines[1]>s.lines[0]?'-'+s.lines[1]:'')+'</b>'+s.note;log.innerHTML+=s.log.map(function(x){return x.charAt(0)==='#'?'<span class="c">'+esc(x)+'</span>':esc(x)}).join('\n')+'\n';log.scrollTop=log.scrollHeight;btns()}
 function btns(){root.querySelector('.lc-play').disabled=playing;root.querySelector('.lc-pause').disabled=!playing;root.querySelector('.lc-step').disabled=k>=g.steps.length-1&&t>=1}
 function tick(now){raf=0;var dt=Math.min(64,now-(last||now));last=now;var busy=false;
  if(k>=0&&t<1&&(playing||g._finish)){t=Math.min(1,t+dt/(g.steps[k].dur||1800));busy=true;if(t>=1)g._finish=false}
  else if(playing&&t>=1){hold+=dt;busy=true;if(hold>(red?1300:650)){hold=0;if(k<g.steps.length-1)enter(k+1);else{playing=false;btns()}}}
  paint();if(busy||playing)raf=requestAnimationFrame(tick)}
 function run(){if(!raf){last=0;raf=requestAnimationFrame(tick)}}
 root.querySelector('.lc-play').onclick=function(){if(k>=g.steps.length-1&&t>=1)load(sel.value);playing=true;if(k<0)enter(0);btns();run()};
 root.querySelector('.lc-pause').onclick=function(){playing=false;btns()};
 root.querySelector('.lc-step').onclick=function(){playing=false;if(k>=0&&t<1){t=1}else if(k<g.steps.length-1){enter(k+1);if(!red)g._finish=true}btns();run();paint()};
 root.querySelector('.lc-reset').onclick=function(){load(sel.value)};
 sel.onchange=function(){load(sel.value)};
 addEventListener('resize',function(){if(g)paint()});
 load(0);
 window.PKGEN={play:function(i){if(i!=null&&String(i)!==sel.value){sel.value=String(i);load(i)}root.querySelector('.lc-play').click()},root:root};
 if('IntersectionObserver'in window&&!red){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&k<0){root.querySelector('.lc-play').click();io.disconnect()}})},{threshold:.45});io.observe(root)}
 var v=root.closest('.view');if(v)new MutationObserver(function(){if(g)paint()}).observe(v,{attributes:true,attributeFilter:['class','style','hidden']});
}

/* ---------------- tour panels ---------------- */
window.PKEXTRA={
 codepeek:function(el){var g=C.gens[0],f=FILES[g.file],L=lines(f),s=g.steps[Math.min(2,g.steps.length-1)],a=Math.max(1,s.lines[0]-3),b=Math.min(L.length,a+13),h='';
  for(var i=a;i<=b;i++)h+='<span class="ln'+(i>=s.lines[0]&&i<=s.lines[1]?' cur':'')+'" data-n="'+i+'">'+(L[i-1]||' ')+'</span>';
  el.innerHTML='<div class="pk-codepeek"><pre class="language-'+f.lang+'"><code>'+h+'</code></pre></div><p style="margin:12px 0 0;display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="#code">Open the code view</a><a class="btn ghost" href="#code" data-gen="1">Watch the generator</a></p>';
  var gb=el.querySelector('[data-gen]');gb.addEventListener('click',function(){setTimeout(function(){var r=D.getElementById('cv-gen');if(r)r.scrollIntoView({behavior:red?'auto':'smooth',block:'start'})},350)})},
 implpeek:function(el){el.innerHTML='<div class="pk-implpeek">'+C.claims.map(function(x,i){return'<div><i>'+(i<9?'0':'')+(i+1)+'</i>'+x+'</div>'}).join('')+'</div><p style="margin:12px 0 0"><a class="btn" href="#impl">Read what this means</a></p>'}
};
function init(){var r=D.getElementById('cv-review');if(r)review(r);var g=D.getElementById('cv-gen');if(g)gen(g)}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',init);else init();
})();
