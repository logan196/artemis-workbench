'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {BASE,Banner,Stats,Dodeca,ClusterMap,Volcano,Table,Limits,Bench,Results,Reveal} from './Anim';
export default function Portal({id}){const[d,setD]=useState(null);const[err,setErr]=useState(null);
 useEffect(()=>{fetch(BASE+'/data/'+id+'.json').then(r=>r.json()).then(setD).catch(e=>setErr(String(e)))},[id]);
 if(err)return <div className="pg">Could not load data: {err}</div>;if(!d)return <div className="pg"><div className="eyebrow">Loading</div></div>;
 return <div className="pg"><Link href="/" className="muted" style={{fontSize:12}}>← all portals</Link>
  <div className="hero"><div><div className="eyebrow">Artemis {d.page} · {d.org} · {d.acc}</div><h1>{d.title}</h1><div className="muted">{d.sub}</div></div><Dodeca size={160}/></div>
  <Banner/><Stats stats={d.stats}/>
  {d.type==='volcano'?<Volcano d={d}/>:<ClusterMap d={d}/>}
  {d.type==='volcano'?<Reveal><Bench bench={d.bench}/></Reveal>:null}
  {d.results?<Reveal><Results rows={d.results}/></Reveal>:null}
  {d.table?<Reveal><div className="eyebrow" style={{marginTop:18}}>Clusters in this embedding</div><Table {...d.table}/></Reveal>:null}
  <Reveal><Limits lim={d.lim}/></Reveal>
  <p className="dim" style={{fontSize:12.5}}>Drag to pan, scroll to zoom, hover for details. Real data from the GEO deposit {d.acc}. Same numbers as the static page; this view adds motion only.</p></div>}
