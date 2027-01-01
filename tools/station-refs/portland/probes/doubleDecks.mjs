// doubleDecks.mjs DIR leg: cells where a road deck lies 0.6-2.8 m under another deck of a different mesh
import {readFileSync,readdirSync} from 'node:fs';import {gunzipSync} from 'node:zlib'
const [dir,leg]=process.argv.slice(2)
for(const f of readdirSync(`${dir}/${leg}`).filter(f=>f.endsWith('surfaces.json.gz'))){const j=JSON.parse(gunzipSync(readFileSync(`${dir}/${leg}/${f}`))),n=j.side,c=new Map(),nm=j.surfaces.map(s=>s.mesh.split('/').slice(-1)[0]),ok=j.surfaces.map(s=>/Road|paint/.test(s.material))
for(let k=0;k<j.hits.length;k+=3)if(ok[j.hits[k+2]]){const a=c.get(j.hits[k])??[];a.push([j.hits[k+1]/100-j.railY,nm[j.hits[k+2]]]);c.set(j.hits[k],a)}
const g={};for(const [i,s] of c){for(const a of s)for(const b of s)if(/Hero|pike|paint/.test(a[1])&&!/pike|paint|Hero/.test(b[1])&&a[0]>4&&b[0]>3.5&&a[0]-b[0]>.6&&a[0]-b[0]<2.8){const q=[Math.round((300-(Math.floor(i/n)+.5)*1.5)/20)*20,Math.round((300-((i%n)+.5)*1.5)/20)*20].join();(g[q]??=new Set()).add(i)}}
const r=Object.entries(g).map(([k,v])=>[k,v.size]).filter(v=>v[1]>8).sort((a,b)=>b[1]-a[1]);if(r.length)console.log(f.split('-')[1],JSON.stringify(r.slice(0,20)))}
