import fs from 'fs';import path from 'path';import Link from 'next/link';
import {Dodeca,Banner,Reveal} from '../components/Anim';
export default function Home(){const items=JSON.parse(fs.readFileSync(path.join(process.cwd(),'public/data/index.json'),'utf8'));
 return <div className="pg"><div className="hero"><div><div className="eyebrow">Artemis · computed first looks · animated view</div><h1>Portal set</h1><div className="muted">Seven public datasets, my own analysis, each page prints its limitations.</div></div><Dodeca/></div><Banner/>
  <div className="grid">{items.map((p,i)=><Reveal key={p.id} style={{transitionDelay:i*70+'ms'}}><Link href={'/'+p.id+'/'} className="card pc"><div className="eyebrow">{p.page} · {p.acc}</div><div style={{font:'18px Source Serif 4,serif',margin:'.2em 0'}}>{p.title}</div><div className="muted" style={{fontSize:12.5}}>{p.org} · first look, not finished</div></Link></Reveal>)}</div>
  <p className="dim" style={{fontSize:12.5}}>Static versions: <a href="../portals/">../portals/</a>. The numbers are identical; this view only adds motion.</p></div>}
