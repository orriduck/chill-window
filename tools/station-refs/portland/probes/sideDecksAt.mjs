// sideDecksAt.mjs leg km a l : rows of sideDecks/lots/roads near a cell
import {readFileSync} from 'node:fs';import {openScene,openPlace} from '../../../scene/place.mjs';import {toSurvey} from '../../../station-refs/portland/drawn.mjs'
const [leg,km,a,l]=process.argv.slice(2),s=await openScene(leg==='west'?'boston-south-allston':'boston-south-portland-me'),p=await openPlace(s,+km,0,300),g=p.toLatLon(p.plan.fromPicture([+a,+l])),q=toSurvey([g.lon,g.lat]);console.log('survey',q)
const D=JSON.parse(readFileSync('src/world/boston/portland/sideDecks.json'))
for(const k in D)for(const r of D[k]){let c=[0,0,0],b=1e9,P=[];for(let i=4;i<r.length;i+=3){c=c.map((v,j)=>v+r[i+j]);P.push(c.map(v=>v/10))}for(let i=1;i<P.length;i++)for(let t=0;t<=1;t+=.05)b=Math.min(b,Math.hypot(P[i-1][0]+(P[i][0]-P[i-1][0])*t-q[0],P[i-1][1]+(P[i][1]-P[i-1][1])*t-q[1]));if(b<5)console.log(k,r.slice(0,4),b.toFixed(1),JSON.stringify(P))}
process.exit(0)
