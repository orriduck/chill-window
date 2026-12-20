import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { uniform } from 'three/tsl'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { buildKit } from '../../tools/station-refs/lib/kit.mjs'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { TERMINUS_BUFFER_AHEAD_M, terminusEndAlong, terminusFoldForStop } from '../world/terminus'
import {
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type StationKitData,
  blocked,
  placedBlocked,
  buildRingA,
  buildRingB,
  buildRingBFar,
  buildRingC,
  buildGround,
  buildRingD,
  buildRails,
  buildRoads,
  buildTram,
  buildStreetProps,
  ROAD_ZEBRA_CODE,
  type StreetProps,
  buildTrackside,
  newAcc,
  splitByCorridor
} from '../world/stations/StationKitGeometry'
import { StationSurroundingsSystem, makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { STATION_KIT_GROUND_BELOW_RAIL_M, STATION_KIT_IDS, STATION_KIT_LOAD_M, hasHeroStation, insideStationKitCity, kitDrawsStationHouse, nearestStationKit, stationKitTrees } from '../world/stations/stationKits'

/** docs/landscape/stations/VERIFY.md: P4 default caps and V5 (no pop or swap) for kit stations. */

/** Placer samples allowed between two yields of the kit build job (Zürich worst step: about 5,000). */
const STATION_KIT_STEP_SAMPLE_BUDGET = 8_000
/** Half the car body plus 0.5 m, and the height a hall span must clear above the rails. */
const TRAIN_HALF_WIDTH_M = 2.0
const TRAIN_CLEAR_HEIGHT_M = 6

const readKit = (id: string): StationKitData => JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8'))

const straight: KitPlacer = {
  fx: 0,
  fz: 1,
  lx: 1,
  lz: 0,
  track: (x, z) => [z, x],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (along) => ({ x: 0, z: along, lx: 1, lz: 0 })
}

function drain(g: Generator<void, void, void>): void {
  while (!g.next().done) {
    // run to completion
  }
}

function checkWinding(acc: ReturnType<typeof newAcc>): number {
  let bad = 0
  for (let t = 0; t < acc.idx.length; t += 3) {
    const [a, b, c] = [acc.idx[t], acc.idx[t + 1], acc.idx[t + 2]]
    const P = (i: number) => [acc.pos[i * 3], acc.pos[i * 3 + 1], acc.pos[i * 3 + 2]]
    const [pa, pb, pc] = [P(a), P(b), P(c)]
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const len = Math.hypot(n[0], n[1], n[2])
    if (len < 1e-6) continue
    const dot = n[0] * acc.nrm[a * 3] + n[1] * acc.nrm[a * 3 + 1] + n[2] * acc.nrm[a * 3 + 2]
    if (dot <= 0) bad++
  }
  return bad
}

/** Exact footprint test for the corridor gate: the track band by extent, each reserve box by polygon-rectangle overlap. */
function footprintBlocked(local: [number, number][], ex: ReturnType<typeof stationExclusion>): boolean {
  const a0 = Math.min(...local.map((p) => p[0]))
  const l0 = Math.min(...local.map((p) => p[1]))
  const l1 = Math.max(...local.map((p) => p[1]))
  if (a0 < ex.trackEndAlong && l0 < ex.trackMaxLeft && l1 > ex.trackMinLeft) return true
  const inPoly = (a: number, l: number) => {
    let inside = false
    for (let i = 0, j = local.length - 1; i < local.length; j = i++) {
      const [ai, li] = local[i], [aj, lj] = local[j]
      if (li > l !== lj > l && a < ai + ((l - li) * (aj - ai)) / (lj - li)) inside = !inside
    }
    return inside
  }
  const cross = (p: number[], q: number[], r: number[], t: number[]) => {
    const d = (u: number[], v: number[], w: number[]) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])
    return d(p, q, r) * d(p, q, t) < 0 && d(r, t, p) * d(r, t, q) < 0
  }
  return ex.boxes.some((b0) => {
    const e = 0.01
    const b = { along0: b0.along0 + e, along1: b0.along1 - e, left0: b0.left0 + e, left1: b0.left1 - e }
    const corners = [[b.along0, b.left0], [b.along1, b.left0], [b.along1, b.left1], [b.along0, b.left1]]
    if (local.some(([a, l]) => a > b.along0 && a < b.along1 && l > b.left0 && l < b.left1)) return true
    if (corners.some(([a, l]) => inPoly(a, l))) return true
    return local.some((p, i) => corners.some((c, k) => cross(p, local[(i + 1) % local.length], c, corners[(k + 1) % 4])))
  })
}

describe('station kits', () => {
  it.each(STATION_KIT_IDS)('ships a kit for %s that matches its OSM data', (id) => {
    const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8'))
    const massing = JSON.parse(gunzipSync(readFileSync(resolve('docs/landscape/stations/osm', `${id}.massing.json.gz`))).toString('utf8'))
    const sPath = resolve('docs/landscape/stations/streets', `${id}.json`)
    const streets = existsSync(sPath) ? JSON.parse(readFileSync(sPath, 'utf8')) : null
    const cPath = resolve('docs/landscape/stations/osm', `${id}.corridor.json.gz`)
    const corridor = existsSync(cPath) ? JSON.parse(gunzipSync(readFileSync(cPath)).toString('utf8')) : null
    const pPath = resolve('docs/landscape/stations/palettes', `${id}.json`)
    const palette = existsSync(pPath) ? JSON.parse(readFileSync(pPath, 'utf8')) : null
    expect(readKit(id)).toEqual(JSON.parse(JSON.stringify(buildKit(osm, massing, streets, palette, corridor))))
  }, 15_000)

  it('replaces forest and settlements only inside the city radius', () => {
    const stop = getStationStopS(getStationIndexById('zurich-hb'))
    const at = () => ({ x: 1000, y: 0, z: 500 })
    expect(insideStationKitCity(stop + 300, 1000 + 1200, 500 + 900, at)).toBe(true)
    expect(insideStationKitCity(stop + 300, 1000 + 2400, 500, at)).toBe(false)
    expect(insideStationKitCity(stop + 300, 1000 + 2150, 500, at, 0.99)).toBe(true)
    expect(insideStationKitCity(stop + 300, 1000 + 2150, 500, at, 0.01)).toBe(false)
    expect(insideStationKitCity(stop + 30_000, 1000, 500, at)).toBe(false)
    expect(nearestStationKit(stop + GLOBAL_LOOP_LENGTH_M - 20_000, STATION_KIT_LOAD_M)?.stopS).toBeCloseTo(stop + GLOBAL_LOOP_LENGTH_M, 3)
    expect(nearestStationKit(stop + 40_000, STATION_KIT_LOAD_M)).toBeNull()
  })

  it('cuts a footprint into the parts outside the track corridor', () => {
    const parts = splitByCorridor([[0, -50], [20, -50], [20, 50], [0, 50]], -10, 10)
    expect(parts).toHaveLength(2)
    for (const p of parts) for (const [, l] of p) expect(Math.abs(l)).toBeGreaterThanOrEqual(10 - 1e-9)
  })

  it('excludes building=roof duplicates from zurich-hb kit.a and exports compact platforms', () => {
    const kit = readKit('zurich-hb')
    const KIND_ROOF = 11
    expect(kit.a.filter((row) => row[4] === KIND_ROOF)).toHaveLength(0)
    expect(Array.isArray(kit.platforms)).toBe(true)
    expect(kit.platforms!.length).toBeGreaterThan(0)
  })

  it('filters building=roof and building=no from kit.a and packs near platforms in buildKit', async () => {
    // @ts-expect-error ESM build tool helper without TS declaration
    const { buildKit } = await import('../../tools/station-refs/lib/kit.mjs')
    const sq = (x: number, y: number) => [[x, y], [x + 10, y], [x + 10, y + 6], [x, y + 6], [x, y]]
    const kit = buildKit({
      id: 'test-station',
      name: 'Test Station',
      attribution: 'test',
      license: 'ODbL',
      osmDataTimestamp: '2026-01-01',
      frame: { travelBearingDeg: 0, platformSideInGame: 'right' },
      station: {
        building: null,
        canopies: [{ h: 7, local: [sq(0, 10)] }],
        platforms: [
          { form: 'area', surface: 'asphalt', covered: 'yes', ref: '3;4', local: [sq(0, 8)] },
          { form: 'area', surface: 'asphalt', covered: 'no', ref: 'far', local: [sq(500, 0)] }
        ]
      },
      buildings: [
        { b: 'roof', hEst: 7, local: [sq(0, 10)] },
        { b: 'no', hEst: 10, local: [sq(20, 10)] },
        { b: 'commercial', hEst: 18, local: [sq(40, 20)] }
      ]
    })
    expect(kit.a).toHaveLength(1)
    expect(kit.a[0][4]).not.toBe(11)
    expect(kit.platforms).toHaveLength(1)
    expect(kit.platforms[0].slice(0, 3)).toEqual([1, 1, '3;4'])
  })

  it('ships zurich-hb as a Pack v2 sculpted hero station without HAND_TUNED double-rendering', () => {
    expect(hasHeroStation('zurich-hb')).toBe(true)
    expect(kitDrawsStationHouse('zurich-hb')).toBe(true)
    const indexPath = resolve('public/packs/index.json')
    if (!existsSync(indexPath)) return
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      packs: { id: string; path: string; files: { hero?: { file: string; bytes: number; hash: string } } }[]
    }
    const zh = index.packs.find((p) => p.id === 'zurich-hb')
    expect(zh?.files.hero?.file).toBe('hero-station.glb')
    expect(zh?.files.hero?.bytes).toBeGreaterThan(10_000)
    const manifest = JSON.parse(readFileSync(resolve('public/packs', zh!.path, 'manifest.json'), 'utf8')) as {
      files: { hero?: { file: string; bytes: number; hash: string } }
    }
    expect(manifest.files.hero).toEqual(zh!.files.hero)
  })

  it('ships linz-hbf as a Tier 2 Pack v2 hero without a[10] overlap and preserves neighboring towers', async () => {
    const linzKit = readKit('linz-hbf')
    const stop = getStationStopS(getStationIndexById('linz-hbf'))
    const ex: KitExclusion = stationExclusion('linz-hbf', stop)

    // 1. Even with stationBuilding: true, duplicate kind=10 a[10] matching kit.station.pts must never double-draw
    const outWithStation: KitPlacement[] = []
    drain(buildRingA(linzKit, straight, ex, newAcc(), outWithStation, { stationBuilding: true }))
    expect(outWithStation.some((p) => p.ring === 'A' && p.index === 10)).toBe(false)

    // 2. With hero multi-box exclusion (socket_exclude_*), a[10] & platform elevators are skipped while
    //    adjacent Terminal Tower (a[28]) and LDZ (a[59]) remain intact!
    // @ts-expect-error ESM pack bake helper without TS declaration
    const { heroFootprintBoxes } = await import('../../tools/station-packs/bake.mjs')
    const heroBoxes = heroFootprintBoxes(readFileSync(resolve('public/stations/linz-hbf.hero.glb')))
    expect(Array.isArray(heroBoxes)).toBe(true)
    const outHero: KitPlacement[] = []
    drain(buildRingA(linzKit, straight, ex, newAcc(), outHero, { stationBuilding: false, skipCanopiesInBox: heroBoxes }))
    expect(outHero.some((p) => p.ring === 'A' && p.index === 10)).toBe(false)
    expect(outHero.some((p) => p.ring === 'A' && p.index === 28)).toBe(true)
    expect(outHero.some((p) => p.ring === 'A' && p.index === 59)).toBe(true)

    const indexPath = resolve('public/packs/index.json')
    if (!existsSync(indexPath)) return
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      packs: { id: string; path: string; files: { hero?: { file: string; bytes: number; hash: string } } }[]
    }
    const linz = index.packs.find((p) => p.id === 'linz-hbf')
    expect(linz?.files.hero?.file).toBe('hero-station.glb')
    expect(linz?.files.hero?.bytes).toBeGreaterThan(10_000)
  })

  it.each([
    { id: 'innsbruck-hbf', preserveIdx: [1, 41], skipIdx: [0] },
    { id: 'salzburg-hbf', preserveIdx: [0, 15], skipIdx: [38, 73] },
    { id: 'sargans', preserveIdx: [2, 14], skipIdx: [0] },
    { id: 'wien-hbf', preserveIdx: [0, 11, 45, 58], skipIdx: [33] },
    { id: 'budapest-keleti', preserveIdx: [1, 5, 11, 16, 39], skipIdx: [0, 7] },
    { id: 'gyor', preserveIdx: [1, 2, 5, 9, 14], skipIdx: [0, 3] },
    { id: 'szeged', preserveIdx: [1, 2, 9, 13, 15], skipIdx: [0, 14] },
    { id: 'belgrade-centar', preserveIdx: [5, 7, 8, 9, 15], skipIdx: [0, 1] },
    { id: 'nis', preserveIdx: [1, 2, 3, 5, 7], skipIdx: [0] },
    { id: 'sofia-central', preserveIdx: [0, 2, 3, 24, 32], skipIdx: [1] },
    { id: 'plovdiv', preserveIdx: [1, 2, 3, 6], skipIdx: [0] },
    { id: 'edirne', preserveIdx: [1, 2, 3, 4, 13], skipIdx: [0] },
    { id: 'izmit', preserveIdx: [1, 3, 4, 5, 6], skipIdx: [0, 2] },
    { id: 'eskisehir', preserveIdx: [0, 1, 2, 6, 11], skipIdx: [7, 8, 9, 10, 32, 45] },
    { id: 'yozgat', preserveIdx: [1, 2, 3, 4, 5], skipIdx: [0] },
    { id: 'sivas', preserveIdx: [2, 3, 4, 5, 6], skipIdx: [0, 1] },
    { id: 'erzincan', preserveIdx: [2, 4, 5, 8, 10], skipIdx: [0] },
    { id: 'erzurum', preserveIdx: [1, 2, 3, 4, 5], skipIdx: [0] },
    { id: 'kars', preserveIdx: [1, 2, 3, 4, 5, 6], skipIdx: [0] },
    { id: 'akhalkalaki', preserveIdx: [1, 2, 3, 4, 5], skipIdx: [0] },
    { id: 'ganja', preserveIdx: [1, 2, 3, 4, 6], skipIdx: [0] },
    { id: 'kurdamir', preserveIdx: [1, 2, 8], skipIdx: [0] },
    { id: 'aktau-port', preserveIdx: [1, 2, 3, 4, 6], skipIdx: [0] },
    { id: 'beyneu', preserveIdx: [1, 2, 3, 6, 23], skipIdx: [0] },
    { id: 'shalkar', preserveIdx: [9, 10, 12, 13, 14, 18], skipIdx: [1, 5] },
    { id: 'york', preserveIdx: [3, 5, 22, 29, 31, 44], skipIdx: [0, 2, 4, 6, 9] },
    { id: 'basel-sbb', preserveIdx: [8, 9, 17, 20, 36, 38], skipIdx: [0, 1, 2, 4, 6] }
  ])('ships %s as a Pack v2 hero with tight multi-box OSM exclusion', async ({ id, preserveIdx, skipIdx }) => {
    const kit = readKit(id)
    const stop = getStationStopS(getStationIndexById(id))
    const ex: KitExclusion = stationExclusion(id, stop)
    // @ts-expect-error ESM pack bake helper without TS declaration
    const { heroFootprintBoxes } = await import('../../tools/station-packs/bake.mjs')
    const heroBoxes = heroFootprintBoxes(readFileSync(resolve(`public/stations/${id}.hero.glb`)))
    expect(Array.isArray(heroBoxes)).toBe(true)
    expect(heroBoxes.length).toBeGreaterThanOrEqual(2)

    const outHero: KitPlacement[] = []
    drain(buildRingA(kit, straight, ex, newAcc(), outHero, { stationBuilding: false, skipCanopiesInBox: heroBoxes }))
    for (const idx of skipIdx) expect(outHero.some((p) => p.ring === 'A' && p.index === idx)).toBe(false)
    for (const idx of preserveIdx) expect(outHero.some((p) => p.ring === 'A' && p.index === idx)).toBe(true)

    const indexPath = resolve('public/packs/index.json')
    if (!existsSync(indexPath)) return
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      packs: { id: string; path: string; files: { hero?: { file: string; bytes: number; hash: string } } }[]
    }
    const entry = index.packs.find((p) => p.id === id)
    expect(entry?.files.hero?.file).toBe('hero-station.glb')
    expect(entry?.files.hero?.bytes).toBeGreaterThan(10_000)
  })
})

describe.each(STATION_KIT_IDS)('station kit %s geometry', (id) => {
  const kit = readKit(id)
  const stop = getStationStopS(getStationIndexById(id))
  const ex: KitExclusion = stationExclusion(id, stop)

  it('draws the station building whole beyond the terminus buffers, cut only beside the tracks', () => {
    const out: KitPlacement[] = []
    drain(buildRingA(kit, straight, ex, newAcc(), out, { stationBuilding: true }))
    const area = (pts: [number, number][]) => Math.abs(pts.reduce((s, [a, l], i) => { const [a2, l2] = pts[(i + 1) % pts.length]; return s + a * l2 - a2 * l }, 0)) / 2
    const drawn = out.filter((p) => p.index === -1).reduce((s, p) => s + area(p.local), 0)
    const ref: [number, number][] = []
    for (let i = 0; i + 1 < kit.station!.pts.length; i += 2) ref.push([kit.station!.pts[i] / 10, kit.station!.pts[i + 1] / 10])
    if (Number.isFinite(ex.trackEndAlong)) expect(drawn / area(ref)).toBeGreaterThan(0.9)
  })

  it('keeps every ring inside the default budget caps with outward faces and nothing in the corridor', () => {
    const out: KitPlacement[] = []
    const a = newAcc()
    drain(buildRingA(kit, straight, ex, a, out, { stationBuilding: true }))
    const bChunks = new Map<string, ReturnType<typeof newAcc>>()
    drain(buildRingB(kit, straight, ex, 1000, bChunks, out))
    const c = newAcc()
    drain(buildRingC(kit, straight, ex, c, out))
    const d = newAcc()
    drain(buildRingD(kit, straight, ex, d, out))
    const roads = newAcc()
    drain(buildRoads(kit, straight, ex, roads, 2000))
    const tris = (x: ReturnType<typeof newAcc>) => x.idx.length / 3
    const bTris = [...bChunks.values()].reduce((s, x) => s + tris(x), 0)
    expect(tris(a)).toBeLessThanOrEqual(150_000)
    expect(bTris).toBeLessThanOrEqual(250_000)
    expect(tris(c)).toBeLessThanOrEqual(40_000)
    expect(tris(d)).toBeLessThanOrEqual(5_000)
    expect(bChunks.size).toBeLessThanOrEqual(20)
    expect(checkWinding(a)).toBe(0)
    expect(checkWinding(c)).toBe(0)
    expect(checkWinding(d)).toBe(0)
    for (const acc of bChunks.values()) expect(checkWinding(acc)).toBe(0)
    for (const p of out) expect(footprintBlocked(p.local, ex) && !(p.clearM && p.clearM > TRAIN_CLEAR_HEIGHT_M)).toBe(false)
    const ringA = out.filter((p) => p.ring === 'A' && p.index >= 0)
    expect(ringA.length).toBeGreaterThan(kit.a.length * (kit.a.length <= 25 ? 0.75 : 0.85)) // tiny rural halts (akhalkalaki: 16/20)
    expect(out.filter((p) => p.ring === 'B').length).toBeGreaterThan(kit.b.length * (kit.b.length <= 50 ? 0.8 : 0.95)) // tiny rural halts near wide yards (akhalkalaki: 32/39)
  })

  it('marks streets, sets zebra crossings at junctions and places street props inside their caps', () => {
    const roads = newAcc()
    drain(buildRoads(kit, straight, ex, roads, 2000))
    const codes = new Map<number, number>()
    for (let i = 3; i < roads.tint.length; i += 4) {
      const code = Math.round(roads.tint[i] * 255)
      codes.set(code, (codes.get(code) ?? 0) + 1)
    }
    const zebraTris = (codes.get(ROAD_ZEBRA_CODE) ?? 0) / 2
    expect(zebraTris).toBeGreaterThan(4) // rural halts/HSR stations with few crosswalks (yozgat: 24, akhalkalaki: 6 zebra tris)
    expect(zebraTris).toBeLessThan(6000)
    const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [] }
    drain(buildStreetProps(kit, straight, ex, props))
    expect(props.lamps.length / 4).toBeGreaterThan(100)
    expect(props.lamps.length / 4).toBeLessThanOrEqual(602)
    expect(props.cars.length / 4).toBeGreaterThan(30) // coastal/park stations with few curb streets < 600 m (izmit: 42 cars)
    expect(props.cars.length / 4).toBeLessThanOrEqual(352)
    if (id === 'zurich-hb') expect(props.signals.length / 4).toBeGreaterThanOrEqual(168)
    expect(props.signals.length / 4).toBeLessThanOrEqual(700)
    console.log('street', { roadTris: roads.idx.length / 3, zebraTris, lamps: props.lamps.length / 4, cars: props.cars.length / 4, bollards: props.bollards.length / 4, signals: props.signals.length / 4 })
  })

  it('gives every wall vertex its street level and eave so the facade shader can place the ground floor and cornice', () => {
    const a = newAcc()
    drain(buildRingA(kit, straight, ex, a, [], { stationBuilding: true }))
    expect(a.span.length).toBe((a.pos.length / 3) * 2)
    let walls = 0
    for (let i = 0; i < a.pos.length / 3; i++) {
      if (a.nrm[i * 3 + 1] !== 0) continue
      const [street, eave] = [a.span[i * 2], a.span[i * 2 + 1]]
      if (eave - street < 2) continue
      walls++
      expect(a.pos[i * 3 + 1]).toBeLessThanOrEqual(eave + 1e-3)
    }
    expect(walls).toBeGreaterThan(Math.min(1000, kit.a.length * 12)) // proportional floor for sparse rural halts (akhalkalaki: 20/304, kurdamir: 38/616)
  })

  it('lays streets and paving facing up so the camera above them sees them', () => {
    const paved = newAcc()
    drain(buildTrackside(straight, ex, paved, 2000))
    drain(buildGround(straight, ex, paved, 2000))
    const groundTris = paved.idx.length / 3
    const beforeRails = paved.idx.length / 3
    const railStats = { bedM: 0, rail3dM: 0, sleepers3d: 0 }
    drain(buildRails(kit, straight, ex, paved, 2000, railStats))
    if (id === 'zurich-hb') expect(railStats.bedM).toBeGreaterThan(20_000)
    expect(railStats.rail3dM).toBeLessThanOrEqual(railStats.bedM)
    expect(paved.idx.length / 3 - beforeRails).toBeLessThan(260_000)
    const afterRails = paved.idx.length / 3
    drain(buildRoads(kit, straight, ex, paved, 2000))
    const beforeTram = paved.idx.length / 3
    drain(buildTram(kit, straight, ex, paved, 2000))
    if (id === 'zurich-hb') expect(paved.idx.length / 3 - beforeTram).toBeGreaterThan(5_000)
    expect(paved.idx.length / 3 - beforeTram).toBeLessThan(60_000)
    expect(groundTris).toBeGreaterThan(1000)
    expect(paved.idx.length / 3 - groundTris).toBeGreaterThan(5_000) // rural HSR stations with sparse roads (yozgat: 7,292 tris)
    let down = 0
    for (let t = 0; t < paved.idx.length; t += 3) {
      const [i0, i1, i2] = [paved.idx[t] * 3, paved.idx[t + 1] * 3, paved.idx[t + 2] * 3]
      const ax = paved.pos[i1] - paved.pos[i0], az = paved.pos[i1 + 2] - paved.pos[i0 + 2]
      const bx = paved.pos[i2] - paved.pos[i0], bz = paved.pos[i2 + 2] - paved.pos[i0 + 2]
      if (az * bx - ax * bz < -1e-6) down++
    }
    expect(down).toBe(0)
    let onBed = 0
    for (let t = 0; t < paved.idx.length; t += 3) {
      if (t / 3 >= beforeRails && t / 3 < afterRails) continue
      let x = 0, z = 0
      for (let k = 0; k < 3; k++) { x += paved.pos[paved.idx[t + k] * 3] / 3; z += paved.pos[paved.idx[t + k] * 3 + 2] / 3 }
      if (ex.rails.some((r) => z > r.along0 && z < r.along1 && Math.abs(x - r.left) < 2)) onBed++
    }
    expect(onBed).toBe(0)
  })

  it('draws each building once, at its own footprint and height (no ring switches, so nothing can pop)', () => {
    const out: KitPlacement[] = []
    drain(buildRingA(kit, straight, ex, newAcc(), out, { stationBuilding: false }))
    drain(buildRingB(kit, straight, ex, 1000, new Map(), out))
    const seen = new Set(out.map((p) => `${p.ring}:${p.index}`))
    expect(seen.size).toBe(out.length)
    for (const p of out.filter((x) => x.ring === 'B').slice(0, 500)) {
      const row = kit.b[p.index]
      expect(p.heightM).toBeCloseTo(Math.max(2.5, row[0] / 10), 5)
      expect(p.local[0]).toEqual([row[1], row[2]])
    }
  })
})

async function kitPathHits(rig: ReturnType<typeof createAuditRig>, id: string, stop: number): Promise<string[]> {
  settleAuditRig(rig, stop - 200)
  const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) =>
    readFileSync(resolve('public/stations', `${kitId}.json`), 'utf8')
  )
  sys.update(stop - 200, 0.02)
  await Promise.resolve()
  await new Promise((r) => setTimeout(r, 0))
  for (let f = 0; f < 8000 && sys.getDiagnostics().stations[0]?.state !== 'ready'; f++) sys.update(stop - 200, 1 / 45)
  const layout = sys.getLayout(id)!
  const o = rig.spline.sampleLocal(stop)
  const fl = Math.hypot(o.tangent.x, o.tangent.z)
  const fx = o.tangent.x / fl, fz = o.tangent.z / fl
  const toLocal = (x: number, z: number): [number, number] => {
    const dx = x - o.worldPos.x, dz = z - o.worldPos.z
    return [dx * fx + dz * fz, dx * o.flatLeft.x + dz * o.flatLeft.z]
  }
  const footprints = layout.placements.filter((p) => !(p.clearM && p.clearM > TRAIN_CLEAR_HEIGHT_M)).map((p) => {
    const as = p.local.map((q) => q[0]), ls = p.local.map((q) => q[1])
    return { p, a0: Math.min(...as), a1: Math.max(...as), l0: Math.min(...ls), l1: Math.max(...ls) }
  })
  const inside = (q: (typeof footprints)[number], a: number, l: number): boolean => {
    if (a < q.a0 || a > q.a1 || l < q.l0 || l > q.l1) return false
    let c = false
    const r = q.p.local
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > l !== r[j][1] > l && a < ((r[j][0] - r[i][0]) * (l - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c
    return c
  }
  const fold = terminusFoldForStop(getStationIndexById(id), stop)
  const hits = new Set<string>()
  for (let s = stop - 10_500; s <= (fold ? fold.foldS : stop) + 10_500; s += 2) {
    const smp = rig.spline.sampleLocal(s)
    for (const off of [-TRAIN_HALF_WIDTH_M, 0, TRAIN_HALF_WIDTH_M]) {
      const [a, l] = toLocal(smp.worldPos.x + smp.flatLeft.x * off, smp.worldPos.z + smp.flatLeft.z * off)
      for (const q of footprints) if (inside(q, a, l)) hits.add(`${q.p.ring}#${q.p.index} at ${Math.round(s - stop)} m`)
    }
  }
  sys.dispose()
  return [...hits]
}

describe('station surroundings system', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const id = STATION_KIT_IDS[0]
  const stop = getStationStopS(getStationIndexById(id))

  it('reads game-line coordinates with left positive to the left of the line', () => {
    settleAuditRig(rig, stop)
    const smp = rig.spline.sampleLocal(stop - 120)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    const [along, left] = placer.track(smp.worldPos.x - anchor.x + smp.flatLeft.x * 25, smp.worldPos.z - anchor.z + smp.flatLeft.z * 25)
    expect(along).toBeCloseTo(-120, 0)
    expect(left).toBeCloseTo(25, 0)
  })

  it('ends the game line at the terminus buffers: the city beyond them is free to build', () => {
    settleAuditRig(rig, stop)
    const end = terminusEndAlong(stop)
    expect(end).toBeGreaterThanOrEqual(TERMINUS_BUFFER_AHEAD_M)
    expect(end).toBeLessThan(TERMINUS_BUFFER_AHEAD_M + 4)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    const [along, left] = placer.track(placer.fx * 150 + placer.lx * 10, placer.fz * 150 + placer.lz * 10)
    expect(along).toBeCloseTo(150, 0)
    expect(left).toBeCloseTo(10, 0)
    const ex = stationExclusion(id, stop)
    expect(blocked([[140, 2], [160, 2], [160, 12], [140, 12]], ex)).toBe(false)
    expect(blocked([[-160, 2], [-140, 2], [-140, 12], [-160, 12]], ex)).toBe(true)
  })

  it('keeps corridors untruncated at Sargans (forward through-run)', () => {
    const sStop = getStationStopS(getStationIndexById('sargans'))
    settleAuditRig(rig, sStop)
    expect(terminusEndAlong(sStop)).toBe(Infinity)
    const anchor = rig.spline.sampleLocal(sStop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, sStop, anchor)
    const [along, left] = placer.track(placer.fx * 150 + placer.lx * 0, placer.fz * 150 + placer.lz * 0)
    expect(along).toBeCloseTo(150, 0)
    expect(Math.abs(left)).toBeLessThan(3)
    const ex = stationExclusion('sargans', sStop)
    expect(ex.trackEndAlong).toBe(Infinity)
    expect(blocked([[140, -2], [160, -2], [160, 2], [140, 2]], ex)).toBe(true)
    expect(blocked([[-160, -2], [-140, -2], [-140, 2], [-160, 2]], ex)).toBe(true)
  })

  it('levels the land of the kit city to the local track height, right up to the rail bed', () => {
    settleAuditRig(rig, stop)
    const p = rig.spline.sampleLocal(stop).worldPos
    const smp = rig.spline.sampleLocal(stop)
    for (const [d, angle] of [[600, 1.2], [1200, -1.4], [1800, 2.6]] as const) {
      const wx = p.x + Math.cos(angle) * d * smp.flatLeft.x - Math.sin(angle) * d * smp.tangent.x
      const wz = p.z + Math.cos(angle) * d * smp.flatLeft.z - Math.sin(angle) * d * smp.tangent.z
      const s = rig.surface.evaluateWorldSurface(wx, wz)
      expect(Math.abs(s.height - (s.trackElev - STATION_KIT_GROUND_BELOW_RAIL_M))).toBeLessThan(0.05)
      expect(Math.abs(rig.surface.sampleTerrainHeight(wx, wz) - s.height)).toBeLessThan(0.05)
    }
    for (const along of [-1500, -600, 900, 1700]) {
      const at = rig.spline.sampleLocal(stop + along)
      for (const lat of [-60, -20, 30, 120]) {
        const w = rig.surface.evaluateCorridorPoint(at, lat)
        expect(Math.abs(w.height - (at.worldPos.y - STATION_KIT_GROUND_BELOW_RAIL_M))).toBeLessThan(0.3)
      }
    }
  })

  it('loads near the stop, builds within the frame budget, reveals, and frees far away', async () => {
    settleAuditRig(rig, stop - 1500)
    const urls: string[] = []
    const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) => {
      urls.push(kitId)
      return readFileSync(resolve('public/stations', `${kitId}.json`), 'utf8')
    })
    sys.update(stop - 40_000, 0.02)
    expect(urls).toHaveLength(0)
    sys.update(stop - 1500, 0.02)
    expect(urls).toHaveLength(1)
    await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(sys.bootState(stop - 1500)).toEqual({ pending: true, progress: 0 })
    let frames = 0
    while (sys.getDiagnostics().stations[0]?.state !== 'ready' && frames < 5000) {
      sys.update(stop - 1500, 1 / 45)
      frames++
    }
    const d = sys.getDiagnostics().stations[0]
    expect(d.state).toBe('ready')
    expect(sys.bootState(stop - 1500)).toEqual({ pending: false, progress: 1 })
    expect(sys.bootState(stop + 60_000).pending).toBe(false)
    expect(d.worstStepSamples).toBeGreaterThan(0)
    expect(d.worstStepSamples).toBeLessThan(STATION_KIT_STEP_SAMPLE_BUDGET)
    for (let i = 0; i < 200; i++) sys.update(stop - 1500, 1 / 45)
    expect(sys.getDiagnostics().stations[0].reveal).toBe(1)
    const layout = sys.getLayout(id)!
    expect(layout.placements.length).toBeGreaterThan(10_000)
    expect(d.rings.A.triangles + d.rings.B.triangles + d.rings.C.triangles + d.rings.D.triangles).toBeLessThan(450_000)
    const trees = stationKitTrees()!
    expect(trees.length / 4).toBeGreaterThan(1_000)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    for (let i = 0; i < trees.length; i += 4) {
      expect(Math.abs(trees[i + 2] - stop)).toBeLessThan(3_000)
      const [ta, tl] = placer.track(trees[i] - anchor.x, trees[i + 1] - anchor.z)
      if (ta < terminusEndAlong(stop)) expect(Math.abs(tl)).toBeGreaterThan(4.4)
    }
    sys.update(stop + 40_000, 1 / 45)
    for (let i = 0; i < 200; i++) sys.update(stop + 40_000, 1 / 45)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(stationKitTrees()).toBeNull()
    sys.dispose()
  }, { timeout: 120_000 })

  it('keeps every kit building off the whole game path through the station: inbound, return and outbound', async () => {
    expect(await kitPathHits(rig, id, stop)).toEqual([])
  }, { timeout: 120_000 })

  it('drops the kit at once on a jump away from it or when the spline frame moves, instead of fading it out', () => {
    settleAuditRig(rig, stop - 1500)
    const urls: string[] = []
    const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) => {
      urls.push(kitId)
      return new Promise<string>(() => {})
    })
    sys.update(stop - 1500, 1 / 45)
    sys.dropUnlessNear(stop + 1500)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    sys.dropUnlessNear(stop + 5_000_000)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(sys.group.children).toHaveLength(0)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(2)
    rig.spline.rebaseToS(stop + 20_000)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(3)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    // Rebasing at the exact same anchorS (e.g. when streamed track.bin arrives after a jump) must still rebuild the kit.
    const sameAnchor = rig.spline.getAnchorS()
    rig.spline.rebaseToS(sameAnchor)
    expect(rig.spline.getAnchorS()).toBe(sameAnchor)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(4)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    sys.dispose()
  })

  it('holds multiple close station kits simultaneously with independent reveal and clean per-kit eviction', async () => {
    const stopA = stop
    const stopB = stop + 25_000
    const closeStops = [
      { id: 'zurich-hb', stopS: stopA },
      { id: 'sargans', stopS: stopB }
    ]
    const lookup = (s: number, rangeM: number) =>
      closeStops
        .map((k) => ({ id: k.id, stopS: k.stopS, along: s - k.stopS }))
        .filter((k) => Math.abs(k.along) <= rangeM)
        .sort((a, b) => Math.abs(a.along) - Math.abs(b.along))

    settleAuditRig(rig, stopA + 10_000)
    const sys = new StationSurroundingsSystem(
      rig.spline,
      rig.surface,
      { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null,
      async (kitId) => readFileSync(resolve('public/stations', `${kitId}.json`), 'utf8'),
      async () => {},
      lookup
    )
    sys.update(stopA + 10_000, 1 / 45)
    await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    for (let f = 0; f < 10_000; f++) {
      sys.update(stopA + 10_000, 1 / 45)
      const st = sys.getDiagnostics().stations
      if (st.length === 2 && st.every((k) => k.state === 'ready' && k.reveal >= 1)) break
    }
    const both = sys.getDiagnostics().stations
    expect(both).toHaveLength(2)
    expect(both[0].id).toBe('zurich-hb')
    expect(both[1].id).toBe('sargans')
    expect(both[0].reveal).toBe(1)
    expect(both[1].reveal).toBe(1)
    expect(sys.group.children).toHaveLength(2)
    const combinedTrees = stationKitTrees()!
    expect(combinedTrees.length).toBeGreaterThan(0)

    // Move beyond STATION_KIT_RELEASE_M of stopA (35 km > 32 km) while staying 10 km past stopB.
    sys.update(stopA + 35_000, 0.5)
    const fading = sys.getDiagnostics().stations
    expect(fading).toHaveLength(2)
    expect(fading[0].id).toBe('sargans')
    expect(fading[0].reveal).toBe(1)
    expect(fading[1].id).toBe('zurich-hb')
    expect(fading[1].reveal).toBeLessThan(1)
    expect(fading[1].reveal).toBeGreaterThan(0)

    // Finish fade-out of stopA: only sargans stays mounted, and its trees stay intact.
    for (let i = 0; i < 160; i++) sys.update(stopA + 35_000, 1 / 45)
    const afterEvict = sys.getDiagnostics().stations
    expect(afterEvict).toHaveLength(1)
    expect(afterEvict[0].id).toBe('sargans')
    expect(afterEvict[0].reveal).toBe(1)
    expect(sys.group.children).toHaveLength(1)
    expect(stationKitTrees()!.length).toBeLessThan(combinedTrees.length)
    expect(stationKitTrees()!.length).toBeGreaterThan(0)

    // Jump far away drops the remaining kit immediately with zero leaked trees.
    sys.dropUnlessNear(stopA + 500_000)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(sys.group.children).toHaveLength(0)
    expect(stationKitTrees()).toBeNull()
    sys.dispose()
  }, { timeout: 120_000 })

  it('mounts baked meshopt scene.glb with EXT_mesh_gpu_instancing props and skips baked rings in buildJob', async () => {
    const indexPath = resolve('public/packs/index.json')
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as { packs: { id: string; path: string; files: { scene?: { file: string }; kit: { file: string } } }[] }
    const pack = index.packs.find((p) => p.id === 'sargans')!
    expect(pack?.files.scene?.file).toBe('scene.glb')
    const sargansStop = getStationStopS(getStationIndexById('sargans'))
    settleAuditRig(rig, sargansStop - 1000)
    const sys = new StationSurroundingsSystem(
      rig.spline,
      rig.surface,
      { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null,
      async () => readFileSync(resolve('public/packs', pack.path, pack.files.kit.file), 'utf8'),
      async () => {},
      undefined,
      async () => {
        const b = readFileSync(resolve('public/packs', pack.path, pack.files.scene!.file))
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
      }
    )
    sys.update(sargansStop - 1000, 1 / 45)
    for (let f = 0; f < 5000; f++) {
      await new Promise((r) => setTimeout(r, 0))
      sys.update(sargansStop - 1000, 1 / 45)
      if (sys.getDiagnostics().stations[0]?.state === 'ready') break
    }
    const diag = sys.getDiagnostics().stations[0]
    expect(diag.id).toBe('sargans')
    expect(diag.state).toBe('ready')
    expect(diag.rings.A.triangles).toBeGreaterThan(500)
    expect(diag.rings.roads.triangles).toBeGreaterThan(1000)
    expect(diag.rings.B.triangles).toBeGreaterThan(1000)
    const props = sys.streetPropsForTest('sargans')
    expect((props.lamps ?? 0) + (props.cars ?? 0) + (props.signals ?? 0)).toBeGreaterThan(200)
    sys.dropUnlessNear(sargansStop + 500_000)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(sys.group.children).toHaveLength(0)
    sys.dispose()
  }, { timeout: 120_000 })
})

describe('steep-hillside Ring B grounding and diagonal reserve-box clipping', () => {
  it('grounds every Ring B and Ring B Far building corner on steep hillsides with 0 floating > 0.5 m', () => {
    // Steep hillside + sharp cut-slope (60..240 m lateral rising from 0 m to 75 m, mimicking Üsküdar tunnel cut)
    const steepPlacer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: (x) => {
        const absX = Math.abs(x)
        const h = absX <= 60 ? 0 : absX >= 240 ? 75 : ((absX - 60) / 180) * 75
        // Add a local 8 m cliff step at x = 120 to stress-test multi-corner drop across a single footprint
        const step = absX > 120 ? 8 : 0
        const y = h + step
        return { low: y, mid: y, high: y }
      },
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0 })
    }
    const ex: KitExclusion = { trackMinLeft: -12, trackMaxLeft: 8, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
    const bRows: number[][] = [
      // Straddles the steep 60..240 m slope and the x=120 cliff step at various angles/sizes
      [120, 100, 95, 130, 95, 130, 135, 100, 135],
      [90, 200, 62, 224, 70, 214, 118, 190, 110],
      [150, 300, 115, 340, 125, 330, 175, 290, 165],
      [80, 400, -145, 425, -135, 420, -90, 395, -100]
    ]
    const synthKit: StationKitData = {
      v: 1,
      id: 'synth-steep',
      name: 'Synth Steep',
      attribution: 'test',
      license: 'ODbL',
      travelBearingDeg: 0,
      platformSideInGame: 'right',
      tileM: 250,
      station: null,
      canopies: [],
      a: [],
      b: bRows,
      bf: bRows,
      c: [],
      d: [],
      roads: [],
      skyline: { far: [], outer: [], terrain: [] }
    }

    const bChunks = new Map<string, ReturnType<typeof newAcc>>()
    const out: KitPlacement[] = []
    drain(buildRingB(synthKit, steepPlacer, ex, 1000, bChunks, out))
    expect(out).toHaveLength(bRows.length)

    const farChunks = new Map<string, ReturnType<typeof newAcc>>()
    drain(buildRingBFar(synthKit, steepPlacer, ex, 1000, farChunks))

    const countFloating = (chunks: Map<string, ReturnType<typeof newAcc>>) => {
      let floating = 0
      let maxGap = -Infinity
      for (const acc of chunks.values()) {
        for (let i = 0; i < acc.pos.length / 3; i++) {
          if (acc.nrm[i * 3 + 1] !== 0) continue
          const y = acc.pos[i * 3 + 1]
          const top = acc.span[i * 2 + 1]
          if (y >= top - 0.1) continue
          const g = steepPlacer.ground(acc.pos[i * 3], acc.pos[i * 3 + 2])
          const gap = y - g.low
          if (gap > maxGap) maxGap = gap
          if (gap > 0.5) floating++
        }
      }
      return { floating, maxGap }
    }

    const nearRes = countFloating(bChunks)
    const farRes = countFloating(farChunks)
    expect(nearRes.floating).toBe(0)
    expect(nearRes.maxGap).toBeLessThan(0)
    expect(farRes.floating).toBe(0)
    expect(farRes.maxGap).toBeLessThan(0)
  })

  it('catches angled buildings whose diagonal edges clip a reserve box corner while keeping clear/tangent outlines', () => {
    const box = { along0: -100, along1: 100, left0: -20, left1: 20 }
    const ex: KitExclusion = { trackMinLeft: -12, trackMaxLeft: 8, trackEndAlong: Infinity, boxes: [box], rails: [], ballast: [] }
    const testPlaced = (local: [number, number][]) => {
      const xs = local.map(([, l]) => l)
      const zs = local.map(([a]) => a)
      const cx = xs.reduce((s, v) => s + v, 0) / xs.length
      const cz = zs.reduce((s, v) => s + v, 0) / zs.length
      return placedBlocked(straight, xs, zs, cx, cz, ex)
    }

    // Diamond/angled footprint outside all 4 corners of the box, but its edge (94, 24) -> (106, 14) cuts right through corner (100, 20)
    // Edge length is ~15.6 m so even 10 m sampling puts midpoint at (100, 19) -> wait: test a SHORT 8 m edge so trackOutline takes ONLY the endpoints!
    const shortDiagonalClip: [number, number][] = [
      [96, 22],   // outside: left = 22 > 20
      [102, 16],  // outside: along = 102 > 100
      [108, 22],  // outside
      [102, 28]   // outside
    ]
    // Verify none of the 4 vertices are inside the box, yet the segment (96,22)->(102,16) passes through (99,19) strictly inside the box!
    expect(shortDiagonalClip.every(([a, l]) => !(a > box.along0 && a < box.along1 && l > box.left0 && l < box.left1))).toBe(true)
    expect(testPlaced(shortDiagonalClip)).toBe(true)

    // Same building placed safely outside the box corner (shifted +4 m along, +4 m left) must NOT be blocked
    const clearDiagonal: [number, number][] = shortDiagonalClip.map(([a, l]) => [a + 4, l + 4])
    expect(testPlaced(clearDiagonal)).toBe(false)

    // A station wing clipped cleanly along the exact boundary l = 20 must NOT be blocked
    const tangentWing: [number, number][] = [
      [-50, 20],
      [50, 20],
      [50, 40],
      [-50, 40]
    ]
    expect(testPlaced(tangentWing)).toBe(false)
  })
})

describe('station kit roof material filtering', () => {
  it('filters pitched roof courses by pixel footprint across albedo, roughness, and normals with a monotonic crown cutoff', () => {
    const matSrc = readFileSync(resolve('src/world/stations/StationKitMaterials.ts'), 'utf8')
    expect(matSrc).toMatch(/const pitched = isRoof\.mul\(float\(1\)\.sub\(smoothstep\(0\.93,\s*0\.985,\s*n\.y\)\)\)/)
    expect(matSrc).not.toMatch(/step\(n\.y,\s*0\.97\)/)
    expect(matSrc).toMatch(/const coursePx = fwidth\(along\)\.div\(course\)\.max\(fwidth\(across\)\.div\(colW\)\)/)
    expect(matSrc).toMatch(/const tileDetail = float\(1\)\.sub\(smoothstep\(0\.15,\s*0\.4,\s*coursePx\)\)\.mul\(float\(1\)\.sub\(farFade\)\)/)
    expect(matSrc).toMatch(/const tileJit = .*\.mul\(tileDetail\)/)
    expect(matSrc).toMatch(/const gap = mix\(gapMean,\s*rawGap,\s*tileDetail\)/)
    expect(matSrc).toMatch(/const roofN = n\.add\(upS\.mul\(.*\)\.mul\(tileDetail\)\)/)
  })
})

describe.each(STATION_KIT_IDS.slice(1))('station kit %s path', (id) => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it('keeps every kit building off the whole game path through the station', async () => {
    expect(await kitPathHits(rig, id, getStationStopS(getStationIndexById(id)))).toEqual([])
  }, { timeout: 120_000 })
})
