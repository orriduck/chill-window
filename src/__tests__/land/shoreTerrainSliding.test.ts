import {expect,it} from 'vitest'
import {shoreGridMesh} from '../../world/stations/shoreTerrainGrid'
import {coarsenShoreCell} from '../../world/stations/shoreTerrainCoarsen'
import {sampleShoreGridTriangle} from '../../world/stations/shoreTerrainGrid'
import {refineTerrainAttributes,terrainRefinementCache} from '../../world/stations/shoreTerrainAttributes'
function hit(m:{positions:ArrayLike<number>;indices:ArrayLike<number>},x:number,z:number):number|null{
 for(let k=0;k<m.indices.length;k+=3){const p=[0,1,2].map(j=>Array.from({length:3},(_,a)=>m.positions[m.indices[k+j]*3+a])),[a,b,c]=p,den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(den)<1e-12)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den;if(Math.min(u,v,1-u-v)>=-1e-8)return u*a[1]+v*b[1]+(1-u-v)*c[1]}return null
}
it('keeps a narrow channel and both banks, with one shared renderer and grounding topology',()=>{
 const at=(x:number,z:number)=>12+.002*x-Math.max(0,8-Math.abs(z-26)*2),near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r
 const mesh=shoreGridMesh(0,0,2,52,at,near),cache=new Map()
 for(let i=0;i<200;i++){const x=(i*.61803398875%1)*104,z=(i*.38196601125%1)*104;expect(hit(mesh,x,z)).toBeCloseTo(sampleShoreGridTriangle(x,z,52,at,near,cache)!.y,9)}
 expect(hit(mesh,26,26)).toBeLessThan(5)
 expect(hit(mesh,26,18)).toBeGreaterThan(11)
 expect(hit(mesh,26,34)).toBeGreaterThan(11)
 // Coarse/fine joins share edge nodes, including the cell immediately outside the shoreline band.
 const boundary=(x0:number)=>{const m=shoreGridMesh(x0,0,1,52,at,near);return m.positions.filter((_,k)=>k%3===2&&m.positions[k-2]===52).sort((a,b)=>a-b)}
 expect(boundary(0)).toEqual(boundary(52))
 const dry=shoreGridMesh(1000,1000,1,52,at,near)
 expect(dry.indices.length).toBe(6)
})
it('reuses a shifted world cell and matches a same-position cold build',()=>{
 let reads=0;const at=(x:number,z:number)=>{reads++;return 12+.002*x-Math.max(0,8-Math.abs(z-26)*2)},near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r,cache=terrainRefinementCache()
 const run=(x0:number,state=cache)=>{const cells=3,n=4,p=new Float32Array(n*n*3),raw=new Float32Array(n*n),idx:number[]=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,x=x0+i*52,z=j*52;raw[k]=at(x,z);p.set([x,raw[k],z],k*3)}for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const k=j*n+i;idx.push(k,k+n,k+1,k+1,k+n,k+n+1)}return refineTerrainAttributes(x0,0,cells,52,0,0,p,raw,idx,{},at,near,state,'stable')!}
 run(0);const first=reads;reads=0;const warm=run(52),hotReads=reads;reads=0;const cold=run(52,terrainRefinementCache()),coldReads=reads
 expect(hotReads).toBeLessThan(coldReads)
 expect(first).toBeGreaterThan(0)
 for(let i=0;i<100;i++){const x=52+(i*.618033%1)*150,z=(i*.381966%1)*150;expect(hit(warm,x,z)).toBeCloseTo(hit(cold,x,z)!,6)}
 reads=0;run(52);expect(reads).toBe(16) // Only the harness rebuilding the native base; refinement asks for no height.
})

it('reduces redundant sampled triangles without moving either shore by more than one millimetre',()=>{
 const at=(x:number,z:number)=>12+.002*x-Math.max(0,8-Math.abs(z-26)*2),near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r
 const old=shoreGridMesh(0,0,1,52,at,near),next=coarsenShoreCell(Float64Array.from(old.positions),Uint32Array.from(old.indices),0,0,52)
 expect(next.indices.length).toBeLessThan(old.indices.length)
 for(let i=0;i<400;i++){const x=(i*.61803398875%1)*52,z=(i*.38196601125%1)*52;expect(Math.abs(hit(old,x,z)!-hit(next,x,z)!)).toBeLessThanOrEqual(.001001)}
 const edge=(m:typeof next|typeof old)=>Array.from({length:m.positions.length/3},(_,k)=>[m.positions[k*3],m.positions[k*3+2]]).filter(([x,z])=>x===0||x===52||z===0||z===52).map(p=>p.join(',')).sort()
 expect(edge(next)).toEqual(edge(old))
})

it('skips empty or malformed source inventories while keeping terrain identity and valid shore qualification',async()=>{
 const {setStationKitTerrain,setStationKitTerrainSourceWater,stationKitTerrain,hasStationKitTerrainSourceWater}=await import('../../world/stations/stationKits')
 const terrain={cellM:150,n:3,h:new Int16Array(9)}
 setStationKitTerrain('quebec-city',terrain)
 expect(hasStationKitTerrainSourceWater()).toBe(false)
 setStationKitTerrainSourceWater('quebec-city',[],200)
 expect(stationKitTerrain('quebec-city')).toBe(terrain)
 expect(hasStationKitTerrainSourceWater()).toBe(false)
 setStationKitTerrainSourceWater('quebec-city',[[[0,0,1000,0,1000,1000,0,1000]]],200)
 expect(hasStationKitTerrainSourceWater()).toBe(true)
 setStationKitTerrain('quebec-city',null)
})

it('patches a retained ring after masks and recess change, and restores exposed cells without source queries',()=>{
 const cells=3,n=4,step=52,at=(x:number,z:number)=>12+.002*x-Math.max(0,8-Math.abs(z-26)*2),near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r
 const raw=new Float32Array(n*n),p=new Float32Array(n*n*3),uv=new Float32Array(n*n*2),idx=new Uint32Array(cells*cells*6)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,x=i*step,z=j*step;raw[k]=at(x,z);p.set([x,raw[k],z],k*3);uv.set([x/10,z/20],k*2)}
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const k=j*n+i;idx.set([k,k+n,k+1,k+1,k+n,k+n+1],(j*cells+i)*6)}
 const state=terrainRefinementCache();let queries=0
 const run=(cache=state,frame='same')=>refineTerrainAttributes(0,0,cells,step,0,0,p,raw,idx,{uv:{array:uv,itemSize:2}},(x,z)=>{queries++;return at(x,z)},near,cache,frame)!
 const emitted=(m:ReturnType<typeof run>)=>{const out:number[]=[];for(let k=0;k<m.indices.length;k+=3){const ids=[m.indices[k],m.indices[k+1],m.indices[k+2]];if(ids.every(v=>v===ids[0]))continue;for(const v of ids)out.push(...m.positions.subarray(v*3,v*3+3),...m.attributes.uv.array.subarray(v*2,v*2+2))}return out}
 run();queries=0
 const original=idx.slice();idx.fill(0,6,12);p[5*3+1]+=.25;uv[5*2+1]+=.17
 const moved=run();expect(queries).toBe(0);expect(state.stats.layoutReused).toBe(true);expect(state.stats.maskChanges).toBe(1);expect(state.stats.updatedVertices).toBeGreaterThan(0)
 expect(emitted(moved)).toEqual(emitted(run(terrainRefinementCache())))
 idx.set(original);queries=0;const exposed=run();expect(queries).toBe(0);expect(state.stats.layoutReused).toBe(true);expect(emitted(exposed)).toEqual(emitted(run(terrainRefinementCache())))
 queries=0;run(state,'new-version');expect(state.stats.layoutReused).toBe(false);expect(queries).toBeGreaterThan(0)
})

it('reuses only exact native observations, preserving the sampled mesh and falling back for unknown values',()=>{
 const cells=2,n=3,step=52,at=(x:number,z:number)=>12.123456789+.002*x-Math.max(0,8-Math.abs(z-26)*2),near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r
 const p=new Float32Array(n*n*3),raw=new Float32Array(n*n),exact=new Float64Array(n*n),idx:number[]=[]
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,x=i*step,z=j*step;exact[k]=at(x,z);raw[k]=exact[k];p.set([x,raw[k],z],k*3)}
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const k=j*n+i;idx.push(k,k+n,k+1,k+1,k+n,k+n+1)}
 const a=terrainRefinementCache(),b=terrainRefinementCache(),run=(c:typeof a,observations?:Float64Array)=>refineTerrainAttributes(0,0,cells,step,0,0,p,raw,idx,{},at,near,c,'same',observations)!
 const before=run(a),after=run(b,exact);expect(after.positions).toEqual(before.positions);expect(after.indices).toEqual(before.indices);expect(b.stats.nativeHeightReuses).toBeGreaterThan(0);expect(b.stats.heightQueries).toBeLessThan(a.stats.heightQueries)
 exact.fill(Number.NaN);const unknown=terrainRefinementCache();expect(run(unknown,exact).positions).toEqual(before.positions);expect(unknown.stats.nativeHeightReuses).toBe(0)
})

it('updates only the changed one-ring normals with the same ordered sums as a full recomputation',async()=>{
 const THREE=await import('three/webgpu'),{terrainNormalAdjacency,updateTerrainNormals}=await import('../../world/stations/shoreTerrainAttributes')
 const cells=3,n=4,step=52,raw=new Float32Array(n*n),p=new Float32Array(n*n*3),idx=new Uint32Array(cells*cells*6),at=(x:number,z:number)=>12+.002*x-Math.max(0,8-Math.abs(z-26)*2),near=(x:number,z:number,r:number)=>Math.abs(z-22)<r||Math.abs(z-30)<r
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;raw[k]=at(i*step,j*step);p.set([i*step,raw[k],j*step],k*3)}
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const k=j*n+i;idx.set([k,k+n,k+1,k+1,k+n,k+n+1],(j*cells+i)*6)}
 const cache=terrainRefinementCache(),run=()=>refineTerrainAttributes(0,0,cells,step,0,0,p,raw,idx,{},at,near,cache,'stable')!,first=run(),g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(first.positions,3));g.setIndex(new THREE.BufferAttribute(first.indices,1));g.computeVertexNormals()
 const adjacency=terrainNormalAdjacency(cells,first.positions.length/3,first.indices),normal=g.getAttribute('normal').array as Float32Array,original=idx.slice()
 const check=()=>{const next=run(),stats=updateTerrainNormals(next.positions,next.indices,normal,next.normalChanges!,adjacency),cold=new THREE.BufferGeometry();cold.setAttribute('position',new THREE.BufferAttribute(next.positions.slice(),3));cold.setIndex(new THREE.BufferAttribute(next.indices.slice(),1));cold.computeVertexNormals();const exact=cold.getAttribute('normal').array;let error=0;for(let i=0;i<normal.length;i++)error=Math.max(error,Math.abs(normal[i]-exact[i]));expect(error).toBeLessThanOrEqual(1.2e-7);expect(stats.vertices).toBeLessThan(next.positions.length/3);cold.dispose()}
 idx.fill(0,6,12);p[5*3+1]+=.25;check();idx.set(original);check();g.dispose()
})

it('invalidates exact native observations on source-frame changes and keeps unknown inventories allocation-free',async()=>{
 const {ConcentricTerrainSystem}=await import('../../world/ConcentricTerrainSystem'),{setStationKitTerrain,setStationKitTerrainSourceWater}=await import('../../world/stations/stationKits')
 const terrain={cellM:150,n:3,h:new Int16Array(9)},ring={rawHeights:new Float32Array(9),rawExactHeights:new Float64Array(0),tmpRawExactHeights:new Float64Array(0)}
 let frame='source-version-1';const context={mappedShoreFrame:()=>frame,nativeExactFrames:new WeakMap()},ensure=(ConcentricTerrainSystem.prototype as any).ensureNativeExactFrame.bind(context)
 setStationKitTerrain('quebec-city',terrain);ensure(ring);expect(ring.rawExactHeights.length).toBe(0)
 setStationKitTerrainSourceWater('quebec-city',[[[0,0,1000,0,1000,1000,0,1000]]],200)
 ensure(ring);expect(ring.rawExactHeights.length).toBe(9);expect(Number.isNaN(ring.rawExactHeights[0])).toBe(true)
 ring.rawExactHeights[0]=12.123456789;ensure(ring);expect(ring.rawExactHeights[0]).toBe(12.123456789)
 frame='source-version-2-rebase';ensure(ring);expect(Number.isNaN(ring.rawExactHeights[0])).toBe(true)
 setStationKitTerrainSourceWater('quebec-city',[],200);ensure(ring);expect(ring.rawExactHeights.length).toBe(0);expect(context.nativeExactFrames.has(ring)).toBe(false)
 setStationKitTerrain('quebec-city',null)
})
