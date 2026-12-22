// Sweep the actual banked NEC spline. GLBs share the empty at x=z=0, y=station datum.
// Clip each decoded triangle at the two station planes before applying the lateral
// and vertical limits. A triangle spanning several metres cannot be judged by its centroid.
import { loadNetworkFacts } from '../../tools/station-packs/bake.mjs'

function clip(poly, distance) {
  const out = []
  let a = poly.at(-1)
  for (const b of poly) {
    const da = distance(a), db = distance(b)
    if ((da >= 0) !== (db >= 0)) out.push(a.map((v, i) => v + (b[i] - v) * da / (da - db)))
    if (db >= 0) out.push(b)
    a = b
  }
  return out
}

function project(frame, axis, [x,y,z]) {
  return (x-frame.x)*axis.x + (y-frame.y)*axis.y + (z-frame.z)*axis.z
}

export async function bostonSweep(root) {
  const facts = await loadNetworkFacts(root, { withBakeModules: true })
  try {
    const { net, splineMod } = facts.mods
    const s = net.getStationStopS(net.getStationIndexById('boston-south'))
    const spline = new splineMod.WorldSpline(s)
    spline.bostonDeparture = true
    const y0 = spline.sampleLocal(s).worldPos.y
    function frame(d) {
      const { worldPos: p, tangent, left, up } = spline.sampleLocal(s + 34 - d)
      return { x: p.x, y: p.y - y0, z: p.z, tangent, left, up, d }
    }
    // The stopped cab extends 9.84 m beyond car 1, which is one pitch closer
    // to the buffers than the simulation origin. Continue beyond the last NEC mesh.
    const grid = new Map()
    let a = frame(34 - 18.85 - 9.84)
    for (let d = 5.5; d <= 7100; d += d < 466 ? .25 : 1) {
      const b = frame(d)
      const mid = frame((a.d + d) / 2)
      const section = { a, b, mid }
      for (let k = Math.floor((mid.z - 8)/10); k <= Math.floor((mid.z + 8)/10); k++) {
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(section)
      }
      a = b
    }
    return (ax,ay,az,bx,by,bz,cx,cy,cz) => {
      const x0 = Math.min(ax,bx,cx), x1 = Math.max(ax,bx,cx)
      const z0 = Math.min(az,bz,cz), z1 = Math.max(az,bz,cz)
      const y0 = Math.min(ay,by,cy), y1 = Math.max(ay,by,cy)
      let hit = null
      for (let k = Math.floor(z0/10); k <= Math.floor(z1/10); k++) {
        for (const { a, b, mid } of grid.get(k) ?? []) {
          if (x0 > mid.x+8 || x1 < mid.x-8 || z0 > mid.z+8 || z1 < mid.z-8 || y0 > mid.y+8 || y1 < mid.y-8) continue
          let poly = clip([[ax,ay,az],[bx,by,bz],[cx,cy,cz]], p => -project(a,a.tangent,p))
          if (!poly.length) continue
          poly = clip(poly, p => project(b,b.tangent,p))
          if (!poly.length) continue
          poly = poly.map(p => [project(mid,mid.left,p),project(mid,mid.up,p)])
          poly = clip(clip(poly, p => p[0]+1.62), p => 1.62-p[0])
          poly = clip(clip(poly, p => p[1]-.05), p => 5.8-p[1])
          if (poly.length) {
            hit ??= { first: Infinity, last: 0, height: 0 }
            hit.first = Math.min(hit.first, a.d)
            hit.last = Math.max(hit.last, b.d)
            hit.height = Math.max(hit.height, ...poly.map(p => p[1]))
          }
        }
      }
      return hit
    }
  } finally {
    await facts.close()
  }
}
