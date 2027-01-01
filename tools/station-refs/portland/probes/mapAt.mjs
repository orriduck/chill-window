// mapAt.mjs leg km a l r : ways of the map near a cell
import {openScene,openPlace} from '../../../scene/place.mjs';import {nearest} from '../../../station-refs/portland/deckHeights.mjs';import {waysOf} from '../../../scene/layers.mjs'
const [leg,km,a,l,R]=process.argv.slice(2),s=await openScene(leg==='west'?'boston-south-allston':'boston-south-portland-me'),p=await openPlace(s,+km,0,300)
for(const x of waysOf(p)){const m=nearest(x.points,[+a,+l]);if(m&&m.d<+R)console.log(x.id,x.cls,x.name??'','lv',x.level,x.bridge?'bridge':'',x.foot?'foot':'','w',x.widthM?.toFixed(1),'d',m.d.toFixed(1),x.points.map(v=>v.map(Math.round).join('/')).join(' ').slice(0,160))}
process.exit(0)
