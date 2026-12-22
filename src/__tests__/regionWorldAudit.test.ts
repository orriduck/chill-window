import { readFileSync } from 'node:fs'
import { uniform } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import { StationSurroundingsSystem } from '../world/stations/StationSurroundings'
import { decodeStationKitTerrain, nearestStationKit, setStationKitTerrain, stationKitTerrain } from '../world/stations/stationKits'
import { GLOBAL_LEGS } from '../world/GlobalRailNetwork'
import { auditedRegions, buildRegionTransects } from '../world/regions/RegionTransects'
import {
  MIN_COVER_ABOVE_CROWN_M,
  MIN_DECK_CLEARANCE_M,
  MIN_TREE_TRACK_CLEARANCE_M,
  auditTrees,
  createAuditRig,
  deckClearanceAt,
  settleAuditRig,
  tunnelCoverAt,
  type AuditRig
} from '../world/regions/RegionWorldAudit'
import { RegionAssetStreamer, regionAssetUrls, regionsWantedAt } from '../world/regions/RegionAssetStreamer'
import type { RegionId } from '../world/regions/RegionSpec'
import { stripAssetQuery } from '../core/assetVersion'
import {
  TREE_HANDOFF_RANGE_M,
  classifyTree,
  driveAndCompare,
  indexPlaced,
  placeWindowCamera,
  snapshotInstances
} from './support/vegetationRig'

function structureSamples(startS: number, endS: number): number[] {
  return [startS + 20, (startS + endS) * 0.5, endS - 20]
}

// The bare forest excludes kit cities. At a mapped hub, register the real
// park polygons and elevation grid before checking the original centre sample.
async function auditHubTrees(rig: AuditRig, s: number, id: string) {
  const previous = stationKitTerrain(id)
  const sys = new StationSurroundingsSystem(
    rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
    null, async kitId => readFileSync(`public/stations/${kitId}.json`, 'utf8')
  )
  try {
    setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
    settleAuditRig(rig, s)
    sys.update(s, 1 / 45)
    await new Promise(resolve => setTimeout(resolve, 0))
    const state = () => sys.getDiagnostics().stations.find(st => st.id === id)?.state
    for (let frame = 0; frame < 8000 && state() !== 'ready'; frame++) sys.update(s, 1 / 45)
    expect(state(), id).toBe('ready')
    rig.forest.rebuildAround(s, rig.spline.sampleLocal(s).pos)
    return auditTrees(rig, s)
  } finally {
    sys.dispose()
    setStationKitTerrain(id, previous)
  }
}

describe.each(auditedRegions())('region world audit: %s', (region: RegionId) => {
  const transects = buildRegionTransects(region)

  it('builds a transect with hubs, mid-leg windows, every bridge and tunnel, and both borders', () => {
    const kinds = new Set(transects.map((t) => t.kind))
    for (const k of ['mid-leg', 'bridge', 'border'] as const) expect(kinds.has(k), k).toBe(true)
    expect(transects.filter((t) => t.kind === 'border').length).toBeGreaterThanOrEqual(2)
  })

  it('keeps every tree on the ground and clear of the track', async () => {
    const rig = createAuditRig()
    for (const t of transects.filter((x) => x.kind !== 'tunnel')) {
      const s = (t.startS + t.endS) * 0.5
      const hub = t.kind === 'hub-approach' && nearestStationKit(s, 1)
      if (!hub) settleAuditRig(rig, s)
      const a = hub ? await auditHubTrees(rig, s, hub.id) : auditTrees(rig, s)
      expect(a.checkedTrees, t.label).toBeGreaterThan(0)
      expect(a.floatingTreeCount, `${t.label}: maxGap=${a.maxTreeGapM}`).toBe(0)
      expect(a.outOfTerrainBoundsTrees, t.label).toBe(0)
      expect(a.trackClearanceM, `${t.label}: nearest tree to the track centre`).toBeGreaterThanOrEqual(MIN_TREE_TRACK_CLEARANCE_M)
    }
    rig.dispose()
  }, 120_000)

  it('keeps terrain above tunnel crowns and below bridge decks', () => {
    const rig = createAuditRig()
    for (const t of transects.filter((x) => x.kind === 'tunnel' || x.kind === 'bridge')) {
      settleAuditRig(rig, (t.startS + t.endS) * 0.5)
      for (const s of structureSamples(t.startS, t.endS)) {
        const at = `${t.label} @${Math.round(s - GLOBAL_LEGS[t.legIndex].startS)} m`
        if (t.kind === 'tunnel') expect(tunnelCoverAt(rig, s), `${at}: cover above crown`).toBeGreaterThanOrEqual(MIN_COVER_ABOVE_CROWN_M)
        else expect(deckClearanceAt(rig, s), `${at}: terrain below deck`).toBeGreaterThanOrEqual(MIN_DECK_CLEARANCE_M)
      }
    }
    rig.dispose()
  }, 120_000)

})

describe.each(auditedRegions())('region world audit: %s, stability', (region: RegionId) => {
  const transects = buildRegionTransects(region)
  const hub = transects.find((t) => t.kind === 'hub-approach') ?? transects[0]
  const startS = hub.startS + 1_500

  function withRig<T>(fn: (rig: AuditRig) => T): T {
    const rig = createAuditRig()
    try {
      return fn(rig)
    } finally {
      rig.dispose()
    }
  }

  it('keeps on-screen trees fixed and cross-fading between LOD tiers at cruise speed', () => {
    const report = withRig((rig) =>
      driveAndCompare(rig, rig.forest, classifyTree, {
        startS,
        distanceM: 600,
        stepM: 2,
        maxFocusDistM: TREE_HANDOFF_RANGE_M,
        camera: (cam, s) => placeWindowCamera(cam, rig.spline, s)
      })
    )
    expect(report.onScreenChecked).toBeGreaterThan(5_000)
    expect(report.popped, 'on-screen trees vanished').toEqual([])
    expect(report.moved, 'on-screen trees moved').toEqual([])
    expect(report.hardSwaps, 'on-screen trees swapped LOD tier without a cross-fade frame').toEqual([])
  }, 60_000)

  it('rebuilds the same trees after streaming 2 km away and back', () => {
    withRig((rig) => {
      settleAuditRig(rig, startS)
      const before = snapshotInstances(rig.forest.group, rig.spline, classifyTree)
      expect(before.length).toBeGreaterThan(200)
      settleAuditRig(rig, startS + 2_000)
      settleAuditRig(rig, startS)
      const after = snapshotInstances(rig.forest.group, rig.spline, classifyTree)
      expect(after.length).toBe(before.length)
      const find = indexPlaced(after)
      expect(before.filter((p) => !find(p)).slice(0, 5).map((p) => p.key)).toEqual([])
    })
  }, 60_000)
})

describe('region assets: lazy loading', () => {
  const hashes = {
    '/models/regions/jiangnan/building-house-a.glb': 'aaaaaaaa',
    '/textures/regions/jiangnan/roof-tile_normal.webp': 'bbbbbbbb',
    '/models/regions/hokkaido/building-house-b.glb': 'cccccccc'
  }
  const hongqiao = GLOBAL_LEGS.find((l) => l.toStationId === 'shanghai-hongqiao')!

  it('wants the regions on the stretch ahead and just behind the train', () => {
    expect(regionsWantedAt(hongqiao.endS)).toContain('jiangnan')
    expect(regionsWantedAt(hongqiao.endS)).not.toContain('hokkaido')
    expect(regionsWantedAt(0)).toEqual(expect.arrayContaining(['alps']))
  })

  it('loads a region before the train reaches it and releases every asset after it leaves', async () => {
    const live = new Set<string>()
    const loads: string[] = []
    const streamer = new RegionAssetStreamer(
      {
        load: async (url) => {
          loads.push(url)
          live.add(url)
        },
        release: (url) => void live.delete(url)
      },
      hashes
    )
    const firstJiangnanLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'wuhu')!
    streamer.update(firstJiangnanLeg.startS - 30_000, true)
    await Promise.resolve()
    expect([...live].map(stripAssetQuery).sort()).toEqual([
      '/models/regions/jiangnan/building-house-a.glb',
      '/textures/regions/jiangnan/roof-tile_normal.webp'
    ])
    expect(streamer.isRegionReady('jiangnan')).toBe(true)
    streamer.update(hongqiao.endS, true)
    expect(loads.length).toBe(2)
    streamer.update(hongqiao.endS + 3_000_000, true)
    expect(live.size).toBe(0)
    expect(streamer.getStats().loadedUrls).toBe(0)
    streamer.dispose()
  })

  it('releases a load that finishes after the region was left', async () => {
    const pending: (() => void)[] = []
    const released: string[] = []
    const streamer = new RegionAssetStreamer(
      { load: () => new Promise<void>((r) => void pending.push(r)), release: (url) => void released.push(url) },
      hashes
    )
    streamer.update(hongqiao.endS, true)
    expect(pending.length).toBe(2)
    streamer.update(hongqiao.endS + 3_000_000, true)
    expect(released).toEqual([])
    for (const finish of pending) finish()
    await new Promise((r) => setTimeout(r, 0))
    expect(released.map(stripAssetQuery).sort()).toEqual([
      '/models/regions/jiangnan/building-house-a.glb',
      '/textures/regions/jiangnan/roof-tile_normal.webp'
    ])
  })

  it('ships no region kit files yet; only horizon bands load through the streamer', () => {
    for (const id of auditedRegions()) expect(regionAssetUrls(id).filter((u) => !u.startsWith('/textures/horizons/'))).toEqual([])
  })
})
