import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  aggregateSuspectWindows,
  auditHeroMaterials,
  checkApproachTunnels,
  checkLazyLineImports,
  checkPass1Config,
  checkStationBearings,
  extractBlenderPyMaterialNames,
  extractHighwayCrossings,
  formatPass1Report,
  loadHeroMaterialRules,
  mergeHighwayCrossingWindows,
  parseHeroMaterialRules,
  parseUrbanCoverGuards,
  verifyPass1
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/verifyPass1.mjs'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cw-verify-pass1-test-'))
  tempDirs.push(dir)
  return dir
}

function writeMinimalGlb(filePath: string, materialNames: string[]): void {
  const jsonText = JSON.stringify({
    asset: { version: '2.0' },
    materials: materialNames.map((name) => ({ name }))
  })
  const rawJson = Buffer.from(jsonText, 'utf8')
  const pad = (4 - (rawJson.length % 4)) % 4
  const jsonChunk = Buffer.concat([rawJson, Buffer.alloc(pad, 0x20)])
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0) // 'glTF'
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonChunk.length, 8)
  const chunkHeader = Buffer.alloc(8)
  chunkHeader.writeUInt32LE(jsonChunk.length, 0)
  chunkHeader.writeUInt32LE(0x4e4f534a, 4) // 'JSON'
  writeFileSync(filePath, Buffer.concat([header, chunkHeader, jsonChunk]))
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

function encodeCrossingsForTest(entries: Array<{
  kind: 'over' | 'under' | 'level' | 'water'
  cls: number
  halfM?: number
  oneway?: boolean
  pastM: number
  sideM?: number
  hM?: number
}>) {
  const firstM = 0
  const alongM = 0.5
  const sideM = 0.5
  const heightM = 0.1
  const halfMUnit = 0.25
  const kinds = { over: 0, under: 1, level: 2, water: 3 }
  const chunks: Buffer[] = []
  let prevStart = 0
  for (const e of entries) {
    const start = Math.round((e.pastM - firstM) / alongM)
    const dStart = start - prevStart
    prevStart = start
    const head = (kinds[e.kind] & 3) | (e.oneway ? 4 : 0)
    const buf = Buffer.alloc(15 + 3)
    buf[0] = head
    buf[1] = e.cls
    buf[2] = Math.round((e.halfM ?? 3.75) / halfMUnit)
    buf[3] = 2 // 2 points
    buf[4] = 0 // mid
    buf[5] = 0 // lo
    buf[6] = 1 // hi
    buf.writeInt8(0, 7)
    buf.writeInt8(0, 8)
    buf.writeUInt16LE(dStart, 9)
    buf.writeInt16LE(Math.round((e.sideM ?? 0) / sideM), 11)
    buf.writeInt16LE(Math.round((e.hM ?? 7) / heightM), 13)
    buf.writeInt8(0, 15)
    buf.writeInt8(10, 16)
    buf.writeInt8(0, 17)
    chunks.push(buf)
  }
  return {
    firstM,
    alongM,
    sideM,
    heightM,
    halfM: halfMUnit,
    data: Buffer.concat(chunks).toString('base64')
  }
}

describe('Pass-1 v3 implementation gate (verifyPass1.mjs)', () => {
  it('validates Pass-1 v3 pre-bake config flags and enforces skipDeadEndService under --strict', () => {
    const goodCfg = {
      from: 'osceola',
      to: 'galesburg',
      legM: 220_000,
      profile: { lazy: true },
      scape: { lazy: true },
      roads: { widths: 'mapped', skipDeadEndService: true },
      crossings: { gradeSeparatedRoadsOnly: true, mappedRiverBridges: true },
      towns: { buildingTags: true }
    }
    const passRes = checkPass1Config({ legId: 'osceola-galesburg', lineCfg: goodCfg, strict: true })
    expect(passRes.status).toBe('PASS')
    expect(passRes.failures).toEqual([])

    const missingAdvisory = { ...goodCfg, roads: { widths: 'mapped' } }
    const warnRes = checkPass1Config({ legId: 'osceola-galesburg', lineCfg: missingAdvisory, strict: false })
    expect(warnRes.status).toBe('WARN')
    expect(warnRes.warnings.some((w: string) => w.includes('skipDeadEndService'))).toBe(true)

    const strictFail = checkPass1Config({ legId: 'osceola-galesburg', lineCfg: missingAdvisory, strict: true })
    expect(strictFail.status).toBe('FAIL')
    expect(strictFail.failures.some((f: string) => f.includes('skipDeadEndService'))).toBe(true)

    const brokenCfg = {
      roads: { widths: 'class' },
      crossings: { gradeSeparatedRoadsOnly: false, mappedRiverBridges: false },
      towns: { buildingTags: false }
    }
    const failRes = checkPass1Config({ legId: 'broken-leg', lineCfg: brokenCfg, strict: false })
    expect(failRes.status).toBe('FAIL')
    expect(failRes.failures).toHaveLength(4)
  })

  it('detects unmapped hero GLB and Blender .py material keys against StationBuilder.ts bindHeroStationGlb', () => {
    const rules = loadHeroMaterialRules()
    expect(rules.isMapped('asphalt_platform')).toBe(true)
    expect(rules.isMapped('roof_slate.002')).toBe(true)
    expect(rules.isMapped('osceola_brick')).toBe(true)
    expect(rules.isMapped('osceola_trim_stone')).toBe(true)
    expect(rules.isMapped('osceola_glass_block')).toBe(true)
    expect(rules.isMapped('playdoh_plastic')).toBe(false)
    expect(rules.isMapped('unmapped_cobalt_trim')).toBe(false)
    expect(rules.isMapped('chi_amtrak_blue')).toBe(true)
    expect(rules.isMapped('chi_dark_steel')).toBe(true)

    // Real Galesburg & Chicago Union hero GLB + Blender scripts pass 100%.
    const galesburg = auditHeroMaterials({ stationId: 'galesburg', rules })
    expect(galesburg.status).toBe('PASS')
    expect(galesburg.unmapped).toEqual([])
    const chicago = auditHeroMaterials({ stationId: 'chicago-union', rules })
    expect(chicago.status).toBe('PASS')
    expect(chicago.unmapped).toEqual([])

    // Synthetic GLB + .py with unmapped material names fails loudly.
    const dir = makeTempDir()
    const glbPath = join(dir, 'fake-stop.hero.glb')
    const pyPath = join(dir, 'fake_stop.py')
    writeMinimalGlb(glbPath, ['asphalt_platform', 'fake_brick', 'unmapped_terracotta'])
    writeFileSync(
      pyPath,
      [
        'mats["fake_brick"] = make_pbr_material("fake_brick", "#884433")',
        'mats["playdoh_blue"] = make_pbr_material("playdoh_blue", "#0055aa")',
        'finish_bm_mesh("m", bm, mats["asphalt_platform"], root)'
      ].join('\n')
    )
    expect(extractBlenderPyMaterialNames(
      'mats["a"] = make_pbr_material("a", "#fff")\nfinish(mats["iron_dark"])'
    )).toEqual(['a', 'iron_dark'])

    const fakeAudit = auditHeroMaterials({ stationId: 'fake-stop', glbPath, pyPath, rules })
    expect(fakeAudit.status).toBe('FAIL')
    expect(fakeAudit.unmappedGlb).toEqual(['unmapped_terracotta'])
    expect(fakeAudit.unmappedPy).toEqual(['playdoh_blue'])
    expect(fakeAudit.unmapped).toEqual(['playdoh_blue', 'unmapped_terracotta'])

    // Verify parseHeroMaterialRules tracks custom synthetic rules cleanly.
    const customRules = parseHeroMaterialRules(`
      public bindHeroStationGlb(id: string, root: any) {
        const key = (src?.name || '').toLowerCase().replace(/\\.\\d+$/, '')
        let bound = null
        if (key === 'custom_stone') bound = this.a
        else if (/_copper$/.test(key)) bound = this.b
        if (bound) obj.material = bound
      }
    `)
    expect(customRules.isMapped('custom_stone')).toBe(true)
    expect(customRules.isMapped('roof_copper')).toBe(true)
    expect(customRules.isMapped('roof_slate')).toBe(false)
  })

  it('catches 180-degree reversed station bearings, arch parity mismatches, and near-perpendicular chord traps', () => {
    const dir = makeTempDir()
    mkdirSync(join(dir, 'public/stations'), { recursive: true })
    mkdirSync(join(dir, 'docs/landscape/stations/osm'), { recursive: true })
    mkdirSync(join(dir, 'docs/landscape/stations/arch'), { recursive: true })

    // Departure heads due south (~180°), but kit is 180°-reversed at 0° and chord is ~90° (perpendicular trap!).
    writeFileSync(join(dir, 'public/stations/test-hub.json'), JSON.stringify({ travelBearingDeg: 0, platformSideInGame: 'left' }))
    writeFileSync(join(dir, 'docs/landscape/stations/osm/test-hub.json'), JSON.stringify({ frame: { travelBearingDeg: 0, routeBearingDeg: 88 } }))
    writeFileSync(join(dir, 'docs/landscape/stations/arch/test-hub.arch.json'), JSON.stringify({ travelBearingDeg: 0, platformSideInGame: -1 }))

    const res = checkStationBearings({
      root: dir,
      legId: 'test-hub-next',
      fromStation: 'test-hub',
      toStation: null,
      rideWays: {
        'test-hub-next': [
          [41.880, -87.640],
          [41.870, -87.640]
        ]
      },
      reversalStations: new Set()
    })
    expect(res.status).toBe('FAIL')
    expect(res.failures.some((f: string) => f.includes('diverges'))).toBe(true)
    expect(res.failures.some((f: string) => f.includes('platformSideInGame'))).toBe(true)
    expect(res.warnings.some((w: string) => w.includes('perpendicular'))).toBe(true)
  })

  it('flags long (> 800 m) station-approach tunnels lacking bidirectional isCityCover + rockBoreFactor guards', () => {
    // 1. Completely unguarded 1.5 km tunnel starting 400 m from station -> FAIL
    const unguarded = checkApproachTunnels({
      legId: 'flatcity-east',
      fromStation: 'flatcity',
      toStation: 'easttown',
      legM: 120_000,
      tunnels: [[400, 1_900]],
      urbanGuards: { cityCoverReachM: 4_500, guards: [], terminusStations: new Set(), reversalStations: new Set() }
    })
    expect(unguarded.status).toBe('FAIL')
    expect(unguarded.unguarded).toHaveLength(1)

    // 2. Half-guarded (in isCityCover only, missing rockBoreFactor) -> FAIL
    const halfGuarded = checkApproachTunnels({
      legId: 'flatcity-east',
      fromStation: 'flatcity',
      toStation: 'easttown',
      legM: 120_000,
      tunnels: [[400, 1_900]],
      urbanGuards: {
        cityCoverReachM: 4_500,
        guards: [{ fnName: 'onFlatCityEastApproach', stationId: 'flatcity', side: 'departure', reachM: 3_000, inIsCityCover: true, inRockBoreFactor: false }],
        terminusStations: new Set(),
        reversalStations: new Set()
      }
    })
    expect(halfGuarded.status).toBe('FAIL')
    expect(halfGuarded.unguarded[0].reason).toContain('rockBoreFactor')

    // 3. Fully guarded in both isCityCover & rockBoreFactor -> PASS
    const fullyGuarded = checkApproachTunnels({
      legId: 'flatcity-east',
      fromStation: 'flatcity',
      toStation: 'easttown',
      legM: 120_000,
      tunnels: [
        [400, 1_900],        // long near departure -> guarded
        [50_000, 52_500],    // long mid-leg mountain tunnel -> ignored (not near station)
        [118_000, 118_500]   // short <= 800 m near arrival -> ignored
      ],
      urbanGuards: {
        cityCoverReachM: 4_500,
        guards: [{ fnName: 'onFlatCityEastApproach', stationId: 'flatcity', side: 'departure', reachM: 3_000, inIsCityCover: true, inRockBoreFactor: true }],
        terminusStations: new Set(),
        reversalStations: new Set()
      }
    })
    expect(fullyGuarded.status).toBe('PASS')
    expect(fullyGuarded.guarded).toHaveLength(1)

    // 4. Real repo guards cover Penn East & West approaches cleanly.
    const repoGuards = parseUrbanCoverGuards()
    expect(repoGuards.guards.some((g: { fnName: string; inIsCityCover: boolean; inRockBoreFactor: boolean }) =>
      g.fnName === 'onPennEastApproach' && g.inIsCityCover && g.inRockBoreFactor
    )).toBe(true)
    const pennEast = checkApproachTunnels({
      legId: 'penn-new-haven',
      fromStation: 'new-york-penn',
      toStation: 'new-haven-union',
      legM: 120_774,
      urbanGuards: repoGuards
    })
    expect(pennEast.status).toBe('PASS')
    expect(pennEast.guarded).toHaveLength(1)
  })

  it('slices suspects across global blockers, 2-min dep/arr windows (0-5 km & last 5 km), and landmark ±1 km windows', () => {
    const landmarks = [
      { id: 'fox-river-bridge', pastM: 100_000, lateralM: 0, glbExists: true },
      { id: 'des-plaines-bridge', pastM: 180_000, lateralM: 0, glbExists: true }
    ]
    const suspects = [
      { km: 2.4, right: 15, kind: 'bridge-as-bank', size: 40, what: 'dep bridge' },
      { km: 55.0, right: 20, kind: 'street-too-steep', size: 2, what: 'mid-leg outside windows' },
      { km: 99.4, right: -30, kind: 'house-in-water', size: 3, what: 'fox river bank house' },
      { km: 100.8, right: 12, kind: 'street-in-water', size: 18, what: 'fox river street' },
      { km: 101.5, right: 10, kind: 'street-gap', size: 15, what: 'just outside ±1 km' },
      { km: 197.2, right: 8, kind: 'street-cut-by-line', size: 9, what: 'arrival street cut' }
    ]

    const res = aggregateSuspectWindows({ suspects, legKm: 200, landmarks })
    expect(res.status).toBe('WARN')
    expect(res.thingInTrain).toBe(0)
    expect(res.landOverRail).toBe(0)
    expect(res.windows).toHaveLength(4)

    const dep = res.windows.find((w: { id: string }) => w.id === 'dep-2min')
    const arr = res.windows.find((w: { id: string }) => w.id === 'arr-2min')
    const fox = res.windows.find((w: { id: string }) => w.id === 'lm:fox-river-bridge')
    const desp = res.windows.find((w: { id: string }) => w.id === 'lm:des-plaines-bridge')
    expect(dep?.total).toBe(1)
    expect(dep?.highSeverityCount).toBe(1)
    expect(arr?.total).toBe(1)
    expect(arr?.highSeverityCount).toBe(1)
    expect(fox?.total).toBe(2)
    expect(fox?.highSeverityCount).toBe(2)
    expect(fox?.byKind).toEqual({ 'house-in-water': 1, 'street-in-water': 1 })
    expect(desp?.total).toBe(0)

    // Any thing-in-train or land-over-rail or missing landmark GLB is a hard FAIL.
    const blocked = aggregateSuspectWindows({
      suspects: [...suspects, { km: 12.0, right: 0, kind: 'thing-in-train', size: 2, what: 'pier' }],
      legKm: 200,
      landmarks: [{ id: 'missing-bridge', pastM: 50_000, lateralM: 0, glbExists: false }]
    })
    expect(blocked.status).toBe('FAIL')
    expect(blocked.thingInTrain).toBe(1)
    expect(blocked.missingLandmarkGlbs).toEqual(['missing-bridge'])
  })

  it('rejects static line module imports in src/generated/lines/index.ts and verifies lazy dynamic imports', () => {
    const badIndex = `
      import { CM } from './osceola-galesburg/profile'
      import { ROADS } from './osceola-galesburg/roads'
      export const MEASURED_LINES = []
    `
    const bad = checkLazyLineImports({
      legId: 'osceola-galesburg',
      indexSource: badIndex,
      presentModules: ['profile', 'roads']
    })
    expect(bad.status).toBe('FAIL')
    expect(bad.staticImports).toHaveLength(2)

    const goodIndex = `
      export const MEASURED_LINES = [{
        id: 'osceola-galesburg',
        loadProfile: () => import('./osceola-galesburg/profile'),
        roads: () => import('./osceola-galesburg/roads')
      }]
    `
    const good = checkLazyLineImports({
      legId: 'osceola-galesburg',
      indexSource: goodIndex,
      presentModules: ['profile', 'roads']
    })
    expect(good.status).toBe('PASS')
    expect(good.staticImports).toEqual([])
    expect(good.unwiredModules).toEqual([])

    // Real repo galesburg-chicago-union check.
    const real = checkLazyLineImports({ legId: 'galesburg-chicago-union' })
    expect(real.status).toBe('PASS')
  })

  it('extracts and merges cls <= 1 highway crossing windows and renders them in the breakdown and checklist', () => {
    const encoded = encodeCrossingsForTest([
      { kind: 'level', cls: 2, pastM: 5_000, hM: 0 },                  // ignored: level + cls 2
      { kind: 'water', cls: 0, pastM: 8_000, hM: -3 },                 // ignored: water
      { kind: 'over', cls: 2, pastM: 12_000, hM: 7 },                  // ignored: cls 2
      { kind: 'over', cls: 0, oneway: true, pastM: 20_000, hM: 7.5 },  // twin carriageway A -> merged
      { kind: 'over', cls: 0, oneway: true, pastM: 20_030, hM: 7.8 },  // twin carriageway B -> merged
      { kind: 'under', cls: 1, oneway: false, pastM: 30_000, hM: -5.5 } // distinct trunk underpass
    ])
    const extracted = extractHighwayCrossings(encoded)
    expect(extracted).toHaveLength(3)
    expect(extracted.map((c: { cls: number; kind: string; km: number }) => [c.cls, c.kind, c.km])).toEqual([
      [0, 'over', 20],
      [0, 'over', 20.03],
      [1, 'under', 30]
    ])

    const windows = mergeHighwayCrossingWindows(extracted, { legKm: 40 })
    expect(windows).toHaveLength(2)
    expect(windows[0].count).toBe(2)
    expect(windows[0].minCls).toBe(0)
    expect(windows[0].kinds).toEqual(['over'])
    expect(windows[1].count).toBe(1)
    expect(windows[1].minCls).toBe(1)
    expect(windows[1].kinds).toEqual(['under'])

    const agg = aggregateSuspectWindows({
      legKm: 40,
      highwayWindows: windows,
      suspects: [
        { km: 20.2, right: 12, kind: 'street-in-air', size: 2.5, what: 'overpass ramp' },
        { km: 25.0, right: 8, kind: 'street-gap', size: 5, what: 'outside highway window' }
      ]
    })
    expect(agg.highwayWindowCount).toBe(2)
    const hwy0 = agg.windows.find((w: { id: string }) => w.id === windows[0].id)
    const hwy1 = agg.windows.find((w: { id: string }) => w.id === windows[1].id)
    expect(hwy0?.total).toBe(1)
    expect(hwy0?.highSeverityCount).toBe(1)
    expect(hwy1?.total).toBe(0)

    const md = formatPass1Report({
      leg: 'test-a-b',
      fromStation: 'test-a',
      toStation: 'test-b',
      legKm: 40,
      strict: true,
      overallStatus: 'WARN',
      rows: [{ check: 'Windowed suspects', status: 'WARN', summary: agg.summary }],
      failures: [],
      warnings: [],
      checks: { suspects: agg }
    })
    expect(md).toContain('Highway cls0 over')
    expect(md).toContain('Highway cls1 under')
    expect(md).toContain('Real-world reference BEFORE fixing')
    expect(md).toContain("bird's-eye top-down overview")
    expect(md).toContain('tight road-level close-up')
    expect(md).toContain('dense town/station road intersections')
    expect(md).toContain('moving `INTERIOR` / seated `WINDOW` progression')
    expect(md).toContain('pop-ins, window shadows/spills, eye-height clipping/floating, and smooth motion')
    expect(md).toContain('NO "better than before" PASS')
    expect(md).toContain('hollow tented deck')
  })

  it('runs verifyPass1 cleanly on galesburg-chicago-union (non-suspects fast smoke)', async () => {
    const report = await verifyPass1({ leg: 'galesburg-chicago-union', strict: true, skipSuspects: true })
    expect(report.leg).toBe('galesburg-chicago-union')
    expect(report.checks.config?.status).toBe('PASS')
    expect(report.checks.tunnels?.status).toBe('PASS')
    expect(report.checks.terrain?.status).toBe('PASS')
    expect(report.checks.terrain?.voidCells).toBe(0)
    expect(report.checks.lazyImports?.status).toBe('PASS')
    expect(report.overallStatus).not.toBe('FAIL')
  })
})
