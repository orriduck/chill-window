// countPlaces.mjs DIR [n]: right, wrong and not sure of DIR/west and DIR/north; with n the wrong places too
import {readFileSync} from 'node:fs'
const [dir,mode]=process.argv.slice(2)
for(const leg of ['west','north']){let j;try{j=JSON.parse(readFileSync(`${dir}/${leg}/layers.json`))}catch{continue}
const c={};for(const r of j.levels)c[r.state]=(c[r.state]||0)+1
console.log('==',leg,JSON.stringify(c),JSON.stringify(j.groundShare),'pieces',j.pieces.length)
const w=j.levels.filter(r=>r.state==='wrong'),f={};for(const r of w){const k=r.fault+' | '+r.upper.replace(/\d+/g,'')+' / '+r.lower;(f[k]??=[]).push(r)}
const g={};for(const r of w)g[r.fault]=(g[r.fault]||0)+1;console.log(JSON.stringify(g))
if(mode)for(const [k,v] of Object.entries(f).sort((a,b)=>b[1].length-a[1].length).slice(0,+mode))console.log(v.length,k,'|',v.slice(0,3).map(r=>`${r.km},${r.left} real ${r.realM??r.gapM} game ${r.gameM}`).join(' ; '))
const p={};for(const q of j.pieces){const k=(p[q.fault]??=[0,0]);k[0]++;k[1]+=q.areaM2}console.log(JSON.stringify(p))}
