import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { SCENERY_REGISTRATION } from '../../generated/lines/saint-georges-qc-quebec-city/registration'
import { ROADS } from '../../generated/lines/saint-georges-qc-quebec-city/roads'
import { decodeRoads } from '../../world/stations/legRoads'
import { loadScapes } from '../../world/legScape'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { setRealTrackLine } from '../../world/realTrack'
import { registerSceneryPoint } from '../../world/sceneryRegistration'
import { gamePast, surveyedLines } from '../../world/surveyedRail'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { makePlacer } from '../../world/stations/StationSurroundings'
import { stationSourceMapping } from '../../world/stations/kitSourceMapping'

beforeAll(async () => {
  await loadScapes()
  const track = JSON.parse(readFileSync('docs/landscape/stations/osm/quebec-city.line.json', 'utf8'))
  setRealTrackLine('quebec-city', { terminus: track.terminus, inbound: track.inbound.kappa, outbound: track.outbound.kappa })
})

it('keeps Cardinal-Villeneuve and 21e Rue on their source streets across a change of nearest railway arm', () => {
  const stop = getStationStopS(getStationIndexById('quebec-city')), spline = new WorldSpline(stop), anchor = spline.sampleLocal(stop)
  const origin = anchor.worldPos.clone(), forward = anchor.tangent.clone().setY(0).normalize(), left = anchor.flatLeft.clone()
  const line = surveyedLines().find(l => l.line.id === 'saint-georges-qc-quebec-city')!
  const roads = decodeRoads(ROADS, p => line.startS + gamePast(line, p)).roads
  const world = (p: readonly number[]) => {
    const at = spline.sampleLocal(p[0]), delta = at.worldPos.clone().addScaledVector(at.flatLeft, -p[1]).sub(origin)
    return [delta.dot(forward), delta.dot(left)]
  }
  const controls = JSON.parse(readFileSync('docs/landscape/stations/road-registration/quebec-city-road-paths.json', 'utf8')).ways as { way: number; name: string; points: number[][] }[]
  const distance = (p: number[], a: number[], b: number[]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
  }
  for (const source of controls) {
    const last = source.points.at(-1)!
    const road = roads.find(r => r.cls === 6 && Math.hypot(...world(r.points.at(-1)!).map((v, i) => v - last[i])) < 0.8)
    expect(road, source.name).toBeDefined()
    const drawn = road!.points.map(world)
    for (const p of drawn) expect(Math.min(...source.points.slice(1).map((b, i) => distance(p, source.points[i], b))), source.name).toBeLessThan(0.8)
    // Both sides of the 779 m route-coordinate jump remain in this same
    // street. Their physical separation stays a normal four-metre edge.
    if (source.way === 26320256) {
      const jump = road!.points.findIndex((p, i, all) => i > 0 && Math.abs(p[0] - all[i - 1][0]) > 700)
      expect(jump).toBeGreaterThan(0)
      expect(Math.hypot(drawn[jump][0] - drawn[jump - 1][0], drawn[jump][1] - drawn[jump - 1][1])).toBeLessThan(5)
    }
  }
})

it('puts road nodes beside the same source buildings through the station throat and city curves', () => {
  const controls = JSON.parse(readFileSync('docs/landscape/stations/road-registration/quebec-city.json', 'utf8')).controls
  const stop = getStationStopS(getStationIndexById('quebec-city')), spline = new WorldSpline(stop), anchor = spline.sampleLocal(stop)
  const origin = anchor.worldPos.clone(), forward = anchor.tangent.clone().setY(0).normalize(), left = anchor.flatLeft.clone()
  const line = surveyedLines().find(l => l.line.id === 'saint-georges-qc-quebec-city')!
  const kit=JSON.parse(readFileSync('public/stations/quebec-city.json','utf8')),surface=new UnifiedWorldSurface(spline)
  const placer=makePlacer(spline,surface,stop,origin),mapping=stationSourceMapping(kit.railGuide,placer.line)
  for (const q of controls) {
    const p = registerSceneryPoint(SCENERY_REGISTRATION, q.surveyM, q.rightM), at = spline.sampleLocal(line.startS + gamePast(line, p.past))
    const world = at.worldPos.clone().addScaledVector(at.flatLeft, -p.right).sub(origin)
    const expected=mapping.fromSourceAL(q.along,q.left)
    expect(Math.hypot(world.dot(forward) - expected.along, world.dot(left) - expected.left), `OSM ${q.way}/${q.node}`).toBeLessThan(0.8)
  }
  // Outside the actual station overlap the independent tail network retains
  // its original chainage and lateral placement, including both 13.1 km decks.
  expect(registerSceneryPoint(SCENERY_REGISTRATION, 103030, 25)).toEqual({ past: 103030, right: 25, turn: 0, dy: 0 })
  expect(registerSceneryPoint(undefined, 110000, 15)).toEqual({ past: 110000, right: 15, turn: 0, dy: 0 })
})


it('registers station-side roads and water in the same local frame as their original shore and buildings',()=>{
  const r=SCENERY_REGISTRATION,source=new Float32Array(Uint8Array.from(atob(r.source),c=>c.charCodeAt(0)).buffer)
  const stop=getStationStopS(getStationIndexById('quebec-city')),spline=new WorldSpline(stop),anchor=spline.sampleLocal(stop),origin=anchor.worldPos.clone()
  const forward=anchor.tangent.clone().setY(0).normalize(),left=anchor.flatLeft.clone(),surface=new UnifiedWorldSurface(spline)
  const kit=JSON.parse(readFileSync('public/stations/quebec-city.json','utf8')),placer=makePlacer(spline,surface,stop,origin),mapping=stationSourceMapping(kit.railGuide,placer.line)
  const route=surveyedLines().find(l=>l.line.id==='saint-georges-qc-quebec-city')!
  for(const past of [116059,115959,115659,115159]) for(const right of [-100,-30,0,40,100]) {
    const i=Math.round((past-r.firstM)/r.stepM),a=source[i*4]+source[i*4+2]*right,l=source[i*4+1]+source[i*4+3]*right
    const target=mapping.fromSourceAL(a,l),p=registerSceneryPoint(r,past,right),native=spline.sampleLocal(route.startS+gamePast(route,p.past))
    const actual=native.worldPos.clone().addScaledVector(native.flatRight,p.right).sub(origin)
    expect(Math.hypot(actual.dot(forward)-target.along,actual.dot(left)-target.left),`${past}/${right}`).toBeLessThan(.01)
  }
})
