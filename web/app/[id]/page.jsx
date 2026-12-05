import fs from 'fs';import path from 'path';import Portal from '../../components/Portal';
export function generateStaticParams(){return JSON.parse(fs.readFileSync(path.join(process.cwd(),'public/data/index.json'),'utf8')).map(p=>({id:p.id}))}
export default async function Page({params}){const {id}=await params;return <Portal id={id}/>}
