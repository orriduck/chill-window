import { coarsenShoreCell } from './shoreTerrainCoarsen'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { shoreGridMeshSteps, shoreGridVertex, type HeightAt, type ShoreNear } from './shoreTerrainGrid'
export interface TerrainAttribute { array:ArrayLike<number>;itemSize:number }
export interface TerrainRefinement {positions:Float32Array;indices:Uint32Array;attributes:Record<string,{array:Float32Array;itemSize:number}>;refinedCells:number[];normalChanges?:Uint32Array;topology?:Uint32Array}
type Cell={x:number;z:number;heights:[number,number,number,number];positions:Float64Array|null;indices:Uint32Array|null;weights:Float64Array|null;corners:Uint8Array|null;collapsed:boolean}
type LayoutCell={i:number;j:number;cell:Cell;remap:Uint32Array;indexStart:number;active:boolean}
type Layout={x0:number;z0:number;cells:number;step:number;centerX:number;centerZ:number;raw:Float64Array;base:Float32Array;nativeIndex:Uint32Array;attributes:Record<string,{array:Float32Array;itemSize:number}>;changed:Uint8Array;cellsByWorld:Map<string,LayoutCell>;vertexCount:number;indexCount:number}
export interface TerrainRefinementCache {
  layout?:Layout
  frame:string
  cells:Map<string,Cell>
  positions:Float32Array
  indices:Uint32Array
  attributes:Record<string,Float32Array>
  stats:{builtCells:number;reusedCells:number;collapsedCells:number;maximumCollapseErrorM:number;maximumCoarsenErrorM:number;heightQueries:number;nativeHeightReuses:number;layoutReused:boolean;updatedVertices:number;maskChanges:number}
}
export function terrainRefinementCache():TerrainRefinementCache {return{frame:'',cells:new Map(),positions:new Float32Array(),indices:new Uint32Array(),attributes:{},stats:{builtCells:0,reusedCells:0,collapsedCells:0,maximumCollapseErrorM:0,maximumCoarsenErrorM:0,heightQueries:0,nativeHeightReuses:0,layoutReused:false,updatedVertices:0,maskChanges:0}}}
const grow=(a:Float32Array,n:number)=>a.length>=n?a:new Float32Array(Math.ceil(n/16384)*16384)
const growIndex=(a:Uint32Array,n:number)=>a.length>=n?a:new Uint32Array(Math.ceil(n/16384)*16384)

/**
 * Retains world-cell topology and source heights across native ring slides. Only newly entering/changed
 * cells sample the field. Existing recess and masks remain native inputs, never cached as raw heights.
 */
export function refineTerrainAttributes(...args:Parameters<typeof refineTerrainSteps>):TerrainRefinement|null {
 return finishSteps(refineTerrainSteps(...args))
}

/** New cells in one step. Each group reads its neighbours too, so the result does not depend on the grouping. */
const CELLS_PER_STEP=8
/** Rows of the ring, or cells that are already built, in one step. */
const ROWS_PER_STEP=16
const LAID_CELLS_PER_STEP=64
const HEIGHTS_PER_STEP=128

export function* refineTerrainSteps(
 x0:number,z0:number,cells:number,step:number,centerX:number,centerZ:number,
 baseY:ArrayLike<number>,rawY:ArrayLike<number>,baseIndex:ArrayLike<number>,attributes:Record<string,TerrainAttribute>,
 at:HeightAt,near:ShoreNear,state=terrainRefinementCache(),frame='',knownNativeHeights?:ArrayLike<number>,
 /** Also lay the cells that the mask hides, so that they can show later without a new layout. */
 spares=false
):Steps<TerrainRefinement|null> {
 if(state.frame!==frame){state.cells.clear();state.frame=frame;delete state.layout}
 state.stats={builtCells:0,reusedCells:0,collapsedCells:0,maximumCollapseErrorM:0,maximumCoarsenErrorM:0,heightQueries:0,nativeHeightReuses:0,layoutReused:false,updatedVertices:0,maskChanges:0}
 const reused=reuseLayout(x0,z0,cells,step,centerX,centerZ,baseY,rawY,baseIndex,attributes,state)
 if(reused)return reused
 state.stats.reusedCells=0
 const stats=state.stats,n=cells+1,baseVertices=n*n,baseIndexCount=cells*cells*6,chosen:{i:number;j:number;k:number;cell:Cell;masked:boolean}[]=[]
 const masks=Uint32Array.from(baseIndex)
 const nearMemo=new Map<string,boolean>(),heightMemo=new Map<string,number>()
 const localNear:ShoreNear=(x,z,r)=>{const k=x+','+z+','+r;let v=nearMemo.get(k);if(v===undefined){v=near(x,z,r);nearMemo.set(k,v)}return v}
 const height:HeightAt=(x,z)=>{
  const key=x+','+z;let value=heightMemo.get(key)
  if(value===undefined){
   const i=(x-x0)/step,j=(z-z0)/step,n=cells+1
   if(knownNativeHeights&&Number.isInteger(i)&&Number.isInteger(j)&&i>=0&&j>=0&&i<n&&j<n&&Number.isFinite(knownNativeHeights[j*n+i])){value=knownNativeHeights[j*n+i];stats.nativeHeightReuses++}
   else{value=at(x,z);stats.heightQueries++}
   heightMemo.set(key,value)
  }
  return value
 }
 let extraVertices=0,extraIndices=0
 const pending:{i:number;j:number;k:number;cell:Cell}[]=[]
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
  if(i===0&&j%ROWS_PER_STEP===0)yield
  const k=(j*cells+i)*6,masked=masks[k]===masks[k+1]&&masks[k]===masks[k+2]
  if(masked&&!spares)continue
  const x=x0+i*step,z=z0+j*step,key=x+','+z,ids=[j*n+i,j*n+i+1,(j+1)*n+i,(j+1)*n+i+1]
  const old=state.cells.get(key)
  let cell=old
  if(!cell||ids.some((k,a)=>rawY[k]!==cell!.heights[a])){
   stats.builtCells++
   cell={x,z,heights:ids.map(k=>rawY[k]) as [number,number,number,number],positions:null,indices:null,weights:null,corners:null,collapsed:false}
   pending.push({i,j,k,cell})
  }else stats.reusedCells++
  chosen.push({i,j,k,cell,masked})
 }
 for(let first=0;first<pending.length;first+=CELLS_PER_STEP){
  const group=pending.slice(first,first+CELLS_PER_STEP),requested=group.map(q=>q.j*cells+q.i),selected=new Set(requested)
  const mesh=yield* shoreGridMeshSteps(x0,z0,cells,step,()=>0,localNear,(i,j)=>selected.has(j*cells+i),requested)
  for(const q of group){
   yield
   const c=q.cell,range=mesh.cellRanges.get(q.j*cells+q.i)!,vertices=new Map<number,number>(),positions:number[]=[],indices:number[]=[]
   for(let k=range[0];k<range[0]+range[1];k++){
    const id=mesh.indices[k];let v=vertices.get(id)
    if(v===undefined){v=vertices.size;vertices.set(id,v);positions.push(mesh.positions[id*3],0,mesh.positions[id*3+2])}
    indices.push(v)
   }
   if(positions.length===12&&indices.length===6){c.collapsed=true;state.cells.set(c.x+','+c.z,c);continue}
   c.positions=Float64Array.from(positions);c.indices=Uint32Array.from(indices)
   for(let v=0;v<positions.length/3;v++){
    if(v%HEIGHTS_PER_STEP===0)yield
    const wx=positions[v*3],wz=positions[v*3+2]
    c.positions[v*3+1]=shoreGridVertex(wx,wz,step,height,localNear)
   }
   yield
   const reduced=coarsenShoreCell(c.positions,c.indices,c.x,c.z,step)
   stats.maximumCoarsenErrorM=Math.max(stats.maximumCoarsenErrorM,reduced.errorBoundM)
   c.positions=reduced.positions;c.indices=reduced.indices;c.weights=new Float64Array(c.positions.length);c.corners=new Uint8Array(c.positions.length)
   for(let v=0;v<c.positions.length/3;v++){
    const u=(c.positions[v*3]-c.x)/step,t=(c.positions[v*3+2]-c.z)/step,cs=u+t<=1?[0,1,2]:[1,2,3],ws=u+t<=1?[1-u-t,u,t]:[1-t,1-u,u+t-1]
    for(let a=0;a<3;a++){c.corners[v*3+a]=cs[a];c.weights[v*3+a]=ws[a]}

   }
   state.cells.set(c.x+','+c.z,c)
  }
  yield
 }
 let kept=0;for(const q of chosen){const c=q.cell;if(c.collapsed)stats.collapsedCells++;if(!c.positions)continue;chosen[kept++]=q;extraVertices+=c.positions.length/3;extraIndices+=c.indices!.length}chosen.length=kept
 // An active-window cell cache, not an unbounded history of world coordinates.
 for(const[key,c]of state.cells)if(c.x<x0||c.z<z0||c.x>=x0+cells*step||c.z>=z0+cells*step)state.cells.delete(key)
 Object.assign(stats,{uniqueHeightPoints:heightMemo.size,retainedFineCells:chosen.length})
 if(!chosen.length){delete state.layout;return null}
 state.positions=grow(state.positions,(baseVertices+extraVertices)*3);state.indices=growIndex(state.indices,baseIndexCount+extraIndices)
 const attributeEntries=Object.entries(attributes)
 const pos=state.positions,idx=state.indices;pos.set(baseY);idx.set(baseIndex)
 for(const[name,a]of attributeEntries){
  const dst=state.attributes[name]=grow(state.attributes[name]??new Float32Array(),(baseVertices+extraVertices)*a.itemSize)
  dst.set(a.array)
 }
 let vertexCount=baseVertices,indexCount=baseIndexCount
 const boundary=new Map<string,number>(),layoutCells=new Map<string,LayoutCell>()
 const hidden:LayoutCell[]=[]
 for(const[laid,q]of chosen.entries()){
  if(laid%LAID_CELLS_PER_STEP===0)yield
  const c=q.cell,ps=c.positions!,weights=c.weights!,corners=c.corners!,base=[q.j*n+q.i,q.j*n+q.i+1,(q.j+1)*n+q.i,(q.j+1)*n+q.i+1],remap=new Uint32Array(ps.length/3)
  for(let v=0;v<remap.length;v++){
   const x=ps[v*3],z=ps[v*3+2],u=(x-c.x)/step,t=(z-c.z)/step,onX=u===0||u===1,onZ=t===0||t===1
   let k:number|undefined
   if(onX&&onZ)k=base[(t===1?2:0)+(u===1?1:0)]
   const key=onX||onZ?x+','+z:''
   if(k===undefined&&key)k=boundary.get(key)
   if(k===undefined){
    k=vertexCount++;if(key)boundary.set(key,k)
    let dy=0;for(let a=0;a<3;a++){const b=base[corners[v*3+a]];dy+=(baseY[b*3+1]-rawY[b])*weights[v*3+a]}
    pos[k*3]=x-centerX;pos[k*3+1]=ps[v*3+1]+dy;pos[k*3+2]=z-centerZ
    for(const[name,a]of attributeEntries){const dst=state.attributes[name];for(let b=0;b<a.itemSize;b++){let h=0;for(let t=0;t<3;t++)h+=a.array[base[corners[v*3+t]]*a.itemSize+b]*weights[v*3+t];dst[k*a.itemSize+b]=h}}
   }
   remap[v]=k
  }
  const own:LayoutCell={i:q.i,j:q.j,cell:c,remap,indexStart:indexCount,active:!q.masked}
  layoutCells.set(c.x+','+c.z,own)
  if(q.masked)hidden.push(own)
  for(let i=0;i<6;i++)idx[q.k+i]=0
  for(const v of c.indices!)idx[indexCount++]=remap[v]
 }
 const out:TerrainRefinement={positions:pos.subarray(0,vertexCount*3),indices:idx.subarray(0,indexCount),attributes:{},refinedCells:chosen.filter(v=>!v.masked).map(v=>v.j*cells+v.i)}
 if(hidden.length){out.topology=out.indices.slice();for(const c of hidden)idx.fill(0,c.indexStart,c.indexStart+c.cell.indices!.length)}
 yield
 for(const[name,a]of attributeEntries)out.attributes[name]={array:state.attributes[name].subarray(0,vertexCount*a.itemSize),itemSize:a.itemSize}
 state.layout={x0,z0,cells,step,centerX,centerZ,raw:Float64Array.from(rawY),base:Float32Array.from(baseY),nativeIndex:Uint32Array.from(baseIndex),attributes:Object.fromEntries(attributeEntries.map(([name,a])=>[name,{array:Float32Array.from(a.array),itemSize:a.itemSize}])),changed:new Uint8Array(baseVertices),cellsByWorld:layoutCells,vertexCount,indexCount}
 return out
}

/** Same origin + same raw field: patch only mask spans and native vertices whose recess/attributes changed. */
function reuseLayout(
 x0:number,z0:number,cells:number,step:number,centerX:number,centerZ:number,
 baseY:ArrayLike<number>,rawY:ArrayLike<number>,baseIndex:ArrayLike<number>,attributes:Record<string,TerrainAttribute>,state:TerrainRefinementCache
):TerrainRefinement|undefined {
 const normalDirty=new Set<number>()
 const l=state.layout,n=cells+1,entries=Object.entries(attributes)
 if(!l||l.x0!==x0||l.z0!==z0||l.cells!==cells||l.step!==step||l.centerX!==centerX||l.centerZ!==centerZ||rawY.length!==l.raw.length)return
 if(entries.length!==Object.keys(l.attributes).length||entries.some(([name,a])=>!l.attributes[name]||l.attributes[name].itemSize!==a.itemSize))return
 for(let i=0;i<rawY.length;i++)if(rawY[i]!==l.raw[i])return
 // A newly exposed cell must already have both its exact source samples and a retained output slot.
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
  const k=(j*cells+i)*6,active=baseIndex[k]!==baseIndex[k+1]||baseIndex[k]!==baseIndex[k+2]
  const wasActive=l.nativeIndex[k]!==l.nativeIndex[k+1]||l.nativeIndex[k]!==l.nativeIndex[k+2]
  if(active!==wasActive)for(const v of[j*n+i,j*n+i+1,(j+1)*n+i,(j+1)*n+i+1])normalDirty.add(v)
  if(!active)continue
  state.stats.reusedCells++
  if(l.nativeIndex[k]===l.nativeIndex[k+1]&&l.nativeIndex[k]===l.nativeIndex[k+2]){
   const key=(x0+i*step)+','+(z0+j*step),cell=state.cells.get(key)
   if(!cell||(cell.positions&&!l.cellsByWorld.has(key)))return
  }
 }
 const changed=l.changed;changed.fill(0)
 for(let i=0;i<rawY.length;i++){
  if(baseY[i*3]!==l.base[i*3]||baseY[i*3+2]!==l.base[i*3+2])return
  if(baseY[i*3+1]!==l.base[i*3+1]){changed[i]=1;normalDirty.add(i)}
  for(const[name,a]of entries){const old=l.attributes[name].array;for(let k=0;k<a.itemSize;k++)if(a.array[i*a.itemSize+k]!==old[i*a.itemSize+k])changed[i]=1}
 }
 state.positions.set(baseY);state.indices.set(baseIndex)
 for(const[name,a]of entries)state.attributes[name].set(a.array)
 const refined:number[]=[]
 for(const q of l.cellsByWorld.values()){
  const k=(q.j*cells+q.i)*6,active=baseIndex[k]!==baseIndex[k+1]||baseIndex[k]!==baseIndex[k+2],wasActive=q.active
  state.indices.fill(0,k,k+6)
  if(active!==wasActive){for(const v of q.remap)normalDirty.add(v);state.stats.maskChanges++;if(active){const source=q.cell.indices!;for(let t=0;t<source.length;t++)state.indices[q.indexStart+t]=q.remap[source[t]]}else state.indices.fill(0,q.indexStart,q.indexStart+q.cell.indices!.length)}
  q.active=active
  if(!active)continue
  refined.push(q.j*cells+q.i)
  const base=[q.j*n+q.i,q.j*n+q.i+1,(q.j+1)*n+q.i,(q.j+1)*n+q.i+1]
  if(wasActive&&!base.some(k=>changed[k]))continue
  const c=q.cell,ps=c.positions!,weights=c.weights!,corners=c.corners!
  for(let v=0;v<q.remap.length;v++){
   const dst=q.remap[v];if(dst<rawY.length)continue
   let dy=0;for(let a=0;a<3;a++){const id=base[corners[v*3+a]];dy+=(baseY[id*3+1]-rawY[id])*weights[v*3+a]}
   const y=ps[v*3+1]+dy;if(Math.fround(y)!==state.positions[dst*3+1])normalDirty.add(dst)
   state.positions[dst*3+1]=y
   for(const[name,a]of entries){const array=state.attributes[name];for(let b=0;b<a.itemSize;b++){let h=0;for(let t=0;t<3;t++)h+=a.array[base[corners[v*3+t]]*a.itemSize+b]*weights[v*3+t];array[dst*a.itemSize+b]=h}}
   state.stats.updatedVertices++
  }
 }
 l.base.set(baseY);l.nativeIndex.set(baseIndex)
 for(const[name,a]of entries)l.attributes[name].array.set(a.array)
 state.stats.layoutReused=true
 const result:TerrainRefinement={positions:state.positions.subarray(0,l.vertexCount*3),indices:state.indices.subarray(0,l.indexCount),attributes:{},refinedCells:refined,normalChanges:Uint32Array.from(normalDirty)}
 for(const[name,a]of entries)result.attributes[name]={array:state.attributes[name].subarray(0,l.vertexCount*a.itemSize),itemSize:a.itemSize}
 return result
}


/** The sums of `BufferGeometry.computeVertexNormals`, in the same order, in steps. */
const FACES_PER_STEP=16_000
export function* terrainNormalSteps(position:Float32Array,index:Uint32Array,normal:Float32Array):Steps {
 normal.fill(0)
 for(let k=0;k<index.length;k+=3){
  if(k%(FACES_PER_STEP*3)===0)yield
  const ai=index[k],bi=index[k+1],ci=index[k+2];if(ai===bi&&bi===ci)continue
  const a=ai*3,b=bi*3,c=ci*3,cbx=position[c]-position[b],cby=position[c+1]-position[b+1],cbz=position[c+2]-position[b+2],abx=position[a]-position[b],aby=position[a+1]-position[b+1],abz=position[a+2]-position[b+2]
  const x=cby*abz-cbz*aby,y=cbz*abx-cbx*abz,z=cbx*aby-cby*abx
  for(const v of[a,b,c]){normal[v]+=x;normal[v+1]+=y;normal[v+2]+=z}
 }
 yield
 for(let v=0;v<normal.length;v+=3){const x=normal[v],y=normal[v+1],z=normal[v+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1);normal[v]=x*scale;normal[v+1]=y*scale;normal[v+2]=z*scale}
}

export interface TerrainNormalAdjacency {offsets:Uint32Array;faces:Uint32Array;marks:Uint32Array;affected:Uint32Array;epoch:number}
/** Include all native quad slots even when currently masked; retained fine slots keep their topology. */
export function terrainNormalAdjacency(cells:number,vertexCount:number,index:ArrayLike<number>):TerrainNormalAdjacency {
 const n=cells+1,counts=new Uint32Array(vertexCount),visit=(put:(v:number,face:number)=>void)=>{
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const v=j*n+i,k=(j*cells+i)*6;put(v,k);put(v+n,k);put(v+1,k);put(v+1,k+3);put(v+n,k+3);put(v+n+1,k+3)}
  for(let k=cells*cells*6;k<index.length;k+=3)for(let a=0;a<3;a++)put(index[k+a],k)
 }
 visit(v=>counts[v]++)
 const offsets=new Uint32Array(vertexCount+1);for(let i=0;i<vertexCount;i++)offsets[i+1]=offsets[i]+counts[i]
 const faces=new Uint32Array(offsets[vertexCount]),cursor=offsets.slice(0,vertexCount);visit((v,f)=>faces[cursor[v]++]=f)
 return{offsets,faces,marks:new Uint32Array(vertexCount),affected:new Uint32Array(vertexCount),epoch:0}
}
/** Reproduce Three's ordered Float32 area-weighted sums, only for the changed one-ring. */
export function updateTerrainNormals(position:Float32Array,index:Uint32Array,normal:Float32Array,dirty:Uint32Array,adj:TerrainNormalAdjacency):{vertices:number;faceVisits:number} {
 adj.epoch=(adj.epoch+1)>>>0;if(!adj.epoch){adj.marks.fill(0);adj.epoch=1}
 let count=0,visits=0
 const add=(v:number)=>{if(v<adj.marks.length&&adj.marks[v]!==adj.epoch){adj.marks[v]=adj.epoch;adj.affected[count++]=v}}
 for(const v of dirty){add(v);for(let p=adj.offsets[v];p<adj.offsets[v+1];p++){const k=adj.faces[p],a=index[k],b=index[k+1],c=index[k+2];if(a===b&&b===c)continue;add(a);add(b);add(c)}}
 for(let q=0;q<count;q++){
  const v=adj.affected[q];let nx=0,ny=0,nz=0
  for(let j=adj.offsets[v];j<adj.offsets[v+1];j++){
   const k=adj.faces[j],ai=index[k],bi=index[k+1],ci=index[k+2];if(ai===bi&&bi===ci)continue
   if(ai!==v&&bi!==v&&ci!==v)continue
   const a=ai*3,b=bi*3,c=ci*3,cbx=position[c]-position[b],cby=position[c+1]-position[b+1],cbz=position[c+2]-position[b+2],abx=position[a]-position[b],aby=position[a+1]-position[b+1],abz=position[a+2]-position[b+2]
   nx=Math.fround(nx+(cby*abz-cbz*aby));ny=Math.fround(ny+(cbz*abx-cbx*abz));nz=Math.fround(nz+(cbx*aby-cby*abx));visits++
  }
  const scale=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);normal[v*3]=nx*scale;normal[v*3+1]=ny*scale;normal[v*3+2]=nz*scale
 }
 return{vertices:count,faceVisits:visits}
}
