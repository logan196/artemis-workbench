'use client';
import {useEffect,useRef,useState} from 'react';
export const BASE=process.env.NEXT_PUBLIC_BASE;
const reduce=()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease=t=>1-Math.pow(1-t,3);
export function Reveal({children,className='',style}){const r=useRef();const[on,setOn]=useState(false);
 useEffect(()=>{const io=new IntersectionObserver(e=>{if(e[0].isIntersecting){setOn(true);io.disconnect()}},{threshold:.08});io.observe(r.current);return()=>io.disconnect()},[]);
 return <div ref={r} className={'reveal '+(on?'in ':'')+className} style={style}>{children}</div>}
export function Banner(){return <div className="card warn" style={{padding:'10px 16px'}}><span className="eyebrow warnE">First look, not finished</span> <span className="muted" style={{fontSize:13}}>Real public data, my own analysis. Read the limitations below before the figures.</span></div>}
export function Count({v}){const[x,setX]=useState(typeof v==='number'?0:v);
 useEffect(()=>{if(typeof v!=='number'||reduce()){setX(v);return}const dec=Number.isInteger(v)?0:3;const t0=performance.now();let id;
  const f=t=>{const k=Math.min(1,(t-t0)/1100);setX(+(v*ease(k)).toFixed(dec));if(k<1)id=requestAnimationFrame(f)};id=requestAnimationFrame(f);return()=>cancelAnimationFrame(id)},[v]);
 return typeof x==='number'?x.toLocaleString(undefined,{minimumFractionDigits:Number.isInteger(v)?0:3,maximumFractionDigits:Number.isInteger(v)?0:3}):x}
export function Stats({stats}){return <div className="card stats">{stats.map((s,i)=><div key={i}><Count v={s[0]}/><span>{s[1]}</span></div>)}</div>}
export function Dodeca({size=220}){const c=useRef();
 useEffect(()=>{const cv=c.current,cx=cv.getContext('2d'),r=devicePixelRatio||1;cv.width=size*r;cv.height=size*r;cx.setTransform(r,0,0,r,0,0);
  const p=(1+Math.sqrt(5))/2,V=[];for(const a of[-1,1])for(const b of[-1,1])for(const d of[-1,1])V.push([a,b,d]);
  for(const a of[-1,1])for(const b of[-1,1]){V.push([0,a/p,b*p]);V.push([a/p,b*p,0]);V.push([a*p,0,b/p])}
  const E=[];let m=9;for(let i=0;i<V.length;i++)for(let j=i+1;j<V.length;j++){const d=Math.hypot(V[i][0]-V[j][0],V[i][1]-V[j][1],V[i][2]-V[j][2]);if(d<m)m=d}
  for(let i=0;i<V.length;i++)for(let j=i+1;j<V.length;j++){if(Math.abs(Math.hypot(V[i][0]-V[j][0],V[i][1]-V[j][1],V[i][2]-V[j][2])-m)<1e-6)E.push([i,j])}
  let id,t0=performance.now();const R=reduce();
  const f=t=>{const a=R?.6:(t-t0)/3600,b=R?.4:(t-t0)/5200;const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
   const P=V.map(([x,y,z])=>{let X=x*ca+z*sa,Z=-x*sa+z*ca,Y=y*cb-Z*sb;Z=y*sb+Z*cb;const s=size*.17*(1+Z*.12);return[size/2+X*s,size/2+Y*s,Z]});
   cx.clearRect(0,0,size,size);cx.lineWidth=1.2;
   for(const[i,j]of E){const z=(P[i][2]+P[j][2])/2;cx.strokeStyle=`rgba(60,192,173,${.35+.3*(z+2)/4})`;cx.beginPath();cx.moveTo(P[i][0],P[i][1]);cx.lineTo(P[j][0],P[j][1]);cx.stroke()}
   for(const q of P){cx.fillStyle=`rgba(233,241,238,${.5+.4*(q[2]+2)/4})`;cx.beginPath();cx.arc(q[0],q[1],2.1,0,7);cx.fill()}
   if(!R)id=requestAnimationFrame(f)};id=requestAnimationFrame(f);return()=>cancelAnimationFrame(id)},[size]);
 return <canvas ref={c} style={{width:size,height:size}} aria-hidden="true"/>}
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
export function ClusterMap({d}){const cv=useRef(),tip=useRef();const[mode,setMode]=useState(0);const S=useRef({});
 useEffect(()=>{S.current.mode=mode;S.current.t=performance.now();S.current.from=S.current.cur},[mode]);
 useEffect(()=>{const el=cv.current,cx=el.getContext('2d'),cells=d.cells,N=cells.length,R=reduce();
  const xs=cells.map(c=>c[0]),ys=cells.map(c=>c[1]);const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const delay=new Float32Array(N),ph=new Float32Array(N);for(let i=0;i<N;i++){delay[i]=Math.random()*.55;ph[i]=Math.random()*6.28}
  const modes=d.modes.map((m,mi)=>({cols:m.labels.map(l=>hex(l[1])),idx:cells.map(c=>Math.min(c[2+mi],m.labels.length-1))}));
  const buckets=modes.map(m=>{const b=m.cols.map(()=>[]);m.idx.forEach((k,i)=>b[k].push(i));return b});
  const s=S.current;s.mode=0;s.t=-1e9;s.cur=modes[0].cols.map(c=>c.slice());s.from=s.cur;s.hover=-1;let sc=1,ox=0,oy=0,W,H,drag=null,tstart=performance.now(),id,hov=null;
  const px=x=>(20+(x-x0)/(x1-x0)*(W-40))*sc+ox,py=y=>(H-20-(y-y0)/(y1-y0)*(H-40))*sc+oy;
  function size(){const r=devicePixelRatio||1;W=el.clientWidth;H=el.clientHeight;el.width=W*r;el.height=H*r;cx.setTransform(r,0,0,r,0,0)}
  size();const ro=new ResizeObserver(size);ro.observe(el);
  const frame=t=>{const el_=(t-tstart)/1000;cx.clearRect(0,0,W,H);
   const m=modes[s.mode],k=R?1:Math.min(1,(t-s.t)/550),e=ease(k);const tgt=m.cols;
   s.cur=tgt.map((c,i)=>{const f=(s.from&&s.from[i])||c;return[f[0]+(c[0]-f[0])*e,f[1]+(c[1]-f[1])*e,f[2]+(c[2]-f[2])*e]});
   const cxm=W/2,cym=H/2;
   buckets[s.mode].forEach((list,li)=>{const c=s.cur[li];const dim=hov!==null&&hov!==li;cx.fillStyle=`rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;cx.globalAlpha=dim?.12:.8;
    for(const i of list){const q=R?1:Math.min(1,Math.max(0,(el_/1.5-delay[i])/.9)),qe=ease(q);let X=px(cells[i][0]),Y=py(cells[i][1]);
     X=cxm+(X-cxm)*qe;Y=cym+(Y-cym)*qe;if(!R){X+=Math.sin(el_*.8+ph[i])*.7;Y+=Math.cos(el_*.7+ph[i])*.7}cx.fillRect(X,Y,2.2,2.2)}});
   cx.globalAlpha=1;id=requestAnimationFrame(frame)};
  id=requestAnimationFrame(frame);
  const near=e=>{const b=el.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best=-1,bd=40;for(let i=0;i<N;i++){const dd=(px(cells[i][0])-x)**2+(py(cells[i][1])-y)**2;if(dd<bd){bd=dd;best=i}}return best};
  el.onmousedown=e=>{drag=[e.clientX-ox,e.clientY-oy];el.style.cursor='grabbing'};const up=()=>{drag=null;el.style.cursor='grab'};addEventListener('mouseup',up);
  el.onmousemove=e=>{if(drag){ox=e.clientX-drag[0];oy=e.clientY-drag[1];return}const i=near(e),T=tip.current;
   if(i>=0){const mi=s.mode;hov=modes[mi].idx[i];T.style.display='block';T.style.left=e.clientX+12+'px';T.style.top=e.clientY+12+'px';T.textContent=d.modes[mi].labels[hov][0]+(mi?'':' · '+d.modes[1].labels[Math.min(cells[i][3],d.modes[1].labels.length-1)][0])}else{hov=null;T.style.display='none'}};
  el.onmouseleave=()=>{hov=null;tip.current.style.display='none'};
  el.onwheel=e=>{e.preventDefault();const f=e.deltaY<0?1.15:.87,b=el.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;ox=x-(x-ox)*f;oy=y-(y-oy)*f;sc*=f};
  return()=>{cancelAnimationFrame(id);ro.disconnect();removeEventListener('mouseup',up)}},[d]);
 const m=d.modes[mode];
 return <div className="card" style={{padding:10}}><div className="tabs">{d.modes.map((x,i)=><button key={i} className={i===mode?'on':''} onClick={()=>setMode(i)}>{x.name}</button>)}</div>
  <canvas ref={cv} className="cv"/><div className="leg">{m.labels.map((l,i)=><span key={l[0]+i}><i className="dot" style={{background:l[1]}}/>{l[0]}</span>)}</div><div ref={tip} className="tip" style={{display:'none'}}/></div>}
export function Volcano({d}){const cv=useRef(),tip=useRef();
 useEffect(()=>{const el=cv.current,cx=el.getContext('2d'),P=d.pts,R=reduce();let W,H,id;const xs=[-4,6],mx=Math.ceil(Math.max(...P.map(p=>p[2]))/5)*5,m=[46,16,30,40];
  const X=v=>m[0]+(v-xs[0])/(xs[1]-xs[0])*(W-m[0]-m[1]),Y=v=>H-m[3]-v/mx*(H-m[2]-m[3]);
  const dl=new Float32Array(P.length);for(let i=0;i<P.length;i++)dl[i]=Math.random()*.6;const t0=performance.now();
  function size(){const r=devicePixelRatio||1;W=el.clientWidth;H=el.clientHeight;el.width=W*r;el.height=H*r;cx.setTransform(r,0,0,r,0,0)}size();const ro=new ResizeObserver(size);ro.observe(el);
  const fr=t=>{const s=(t-t0)/1000;cx.clearRect(0,0,W,H);cx.strokeStyle='rgba(255,255,255,.07)';cx.fillStyle='#93a69d';cx.font='11px JetBrains Mono';
   for(let v=-4;v<=6;v+=2){cx.beginPath();cx.moveTo(X(v),m[2]);cx.lineTo(X(v),H-m[3]);cx.stroke();cx.fillText(v,X(v)-4,H-m[3]+16)}
   for(let v=0;v<=mx;v+=5){cx.beginPath();cx.moveTo(m[0],Y(v));cx.lineTo(W-m[1],Y(v));cx.stroke();cx.fillText(v,12,Y(v)+4)}
   cx.fillText('log2 fold change, FRDA vs corrected',W/2-90,H-8);
   let busy=false;for(let i=0;i<P.length;i++){const p=P[i];const q=R?1:ease(Math.min(1,Math.max(0,(s/1.3-dl[i])/.8)));if(q<1)busy=true;
    cx.fillStyle=p[3]&&p[4]?'#3cc0ad':p[3]?'rgba(60,192,173,.35)':'rgba(147,166,157,.28)';
    if(p[5]){cx.beginPath();cx.arc(X(p[1]),Y(p[2]*q),3.2,0,7);cx.fill();cx.strokeStyle='#e0a84a';cx.lineWidth=1;cx.stroke()}else cx.fillRect(X(p[1])-1,Y(p[2]*q)-1,2,2)}
   if(s>1.6)for(const g of['MEG3','PCDHGA10','FXN']){const p=P.find(q=>q[0]===g);cx.fillStyle='#e9f1ee';cx.font='12px JetBrains Mono';cx.globalAlpha=Math.min(1,(s-1.6)*2);cx.fillText(g,X(p[1])+6,Y(p[2])-5);cx.globalAlpha=1}
   if(busy||s<2.4)id=requestAnimationFrame(fr)};id=requestAnimationFrame(fr);
  el.onmousemove=e=>{const b=el.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best=null,bd=100;for(const p of P){const dd=(X(p[1])-x)**2+(Y(p[2])-y)**2;if(dd<bd){bd=dd;best=p}}const T=tip.current;
   if(best){T.style.display='block';T.style.left=e.clientX+12+'px';T.style.top=e.clientY+12+'px';T.textContent=best[0]+' · log2FC '+best[1]+' · -log10p '+best[2]}else T.style.display='none'};
  return()=>{cancelAnimationFrame(id);ro.disconnect()}},[d]);
 return <div className="card" style={{padding:10}}><canvas ref={cv} className="cv"/><div ref={tip} className="tip" style={{display:'none'}}/></div>}
export function Table({head,rows,colors}){return <div className="card"><table><thead><tr>{head.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i} className="tr" style={{animationDelay:i*45+'ms'}}>{r.map((c,j)=><td key={j} className={j?'mono':''} style={j?{fontSize:12}:null}>{j===0&&colors?<i className="dot" style={{background:colors[i]}}/>:null}{c}</td>)}</tr>)}</tbody></table></div>}
export function Limits({lim}){return <div className="card warn"><div className="eyebrow warnE">Limitations</div><ul style={{margin:'.4em 0 0 1.1em',fontSize:13.5,lineHeight:1.55}}>{lim.map((t,i)=><li key={i}>{t}</li>)}</ul></div>}
export function Bench({bench}){return <div className="card"><h2>Benchmark against the paper</h2><table><thead><tr><th>Gene</th><th>log2FC</th><th>FDR</th><th>FA1 / FA2 / FA3</th><th>|t| beats permutation null</th><th>Rank by p</th></tr></thead><tbody>{bench.map((b,i)=><tr key={i} className="tr" style={{animationDelay:i*80+'ms'}}><td className="mono">{b.g}</td><td>{b.log2FC_disease_vs_corrected.toFixed(2)}</td><td>&lt;0.001</td><td className="mono">{b.fc_FA1.toFixed(2)} / {b.fc_FA2.toFixed(2)} / {b.fc_FA3.toFixed(2)}</td><td>{b.null?'yes (|t|='+Math.abs(b.t).toFixed(1)+')':'no'}</td><td>{b.rank}</td></tr>)}</tbody></table></div>}
export function Results({rows}){return <div className="card"><h2>PF01353 (GFP-like) search results</h2><table><tbody>{rows.map((r,i)=><tr key={i}><td>{r.k}</td><td className="mono" style={{fontSize:12}}>{r.v}</td></tr>)}</tbody></table></div>}
