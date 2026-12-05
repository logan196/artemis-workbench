const B=process.env.NEXT_PUBLIC_BASE;
export const metadata={title:'Artemis portals, first looks',robots:{index:false,follow:false}};
export default function Root({children}){return(<html lang="en"><head><link rel="stylesheet" href={B+'/house.css'}/><link rel="stylesheet" href={B+'/explore.css'}/></head><body>{children}</body></html>)}
