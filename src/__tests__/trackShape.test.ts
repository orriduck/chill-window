import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { buildStation, type RailRow, type StationPlan } from '../world/boston/portland/stationPlan'
import terminalTracks from '../world/boston/terminalTracks.json'
import { setTrackClearance, trackGrassShare } from '../world/trackClearance'
import { SleeperPoses, TRACK_FOOT_HALF_M, createSleeperField, trackMaterials, trackNodes, type TrackPathPoint } from '../world/trackGeometry'
import { TrackNetwork } from '../world/trackNetwork'
import { buildTrackMeshes } from '../world/trackMeshes'
import { SLEEPER_PITCH_M } from '../world/trackBedPattern'
import { BED_TOE_HALF_M } from '../world/stations/kitTrackGraph'

// @ts-expect-error offline ESM script
import { terminalTracks as fromSurvey } from '../../tools/station-refs/boston-entry/terminal-tracks.mjs'

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === '__tests__' ? [] : files(join(dir, e.name))) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [])

const lay = (paths: TrackPathPoint[][]): SleeperPoses => {
  const poses = new SleeperPoses()
  for (const _ of new TrackNetwork(paths.map((p) => ({ nodes: trackNodes(p) }))).lay({ sink: () => null, sleepers: () => poses })) void _
  return poses
}

describe('one shape for every track', () => {
  it('lets no other file draw sleepers, ballast or rails', () => {
    // The running lines, the material patterns, the switches, and the rails set in a street are the only other places.
    const own = new Set(['trackGeometry.ts', 'trackSection.ts', 'trackNetwork.ts', 'trackMeshes.ts', 'trackAudit.ts', 'trackBedPattern.ts', 'lineTracks.ts'].map((f) => join('src/world', f)))
    const section = /\b(sharedSleeperGeometry|createSleeperMaterial|createTrackBedMaterial|BALLAST_(TROUGH|SHOULDER)_\w+)\b/
    const loops = /\bSLEEPER_PITCH_M\b/
    const bearers = join('src/world/stations', 'StationKitGeometry.ts')
    const wrong = files('src').filter((f) => !own.has(f)).filter((f) => {
      const code = readFileSync(f, 'utf8')
      return section.test(code) || (loops.test(code) && f !== bearers)
    })
    expect(wrong).toEqual([])
    const users = files('src').filter((f) => /\b(new TrackNetwork|buildTrackMeshes|trackMeshSteps)\(/.test(readFileSync(f, 'utf8'))).map((f) => f.split('/').pop()).sort()
    expect(users).toEqual(['StationSurroundings.ts', 'kitTrackLay.ts', 'lineTracks.ts', 'stationPlan.ts', 'trackMeshes.ts', 'yardTrackGeometry.ts'])
    // A layout that maps tracks must hand them to the shared part, not to the painted parts of a station.
    const plan = readFileSync('src/world/boston/portland/stationPlan.ts', 'utf8')
    const block = plan.slice(plan.indexOf('of plan.tracks'), plan.indexOf('function fenceRow('))
    expect(block).not.toMatch(/\bm\.|ribbon\(/)
  })

  it('builds a trough, raised shoulders, rails with a foot and a sleeper every 0.6 m', () => {
    const { ballast, bed, rail, sleepers } = buildTrackMeshes('T', [[[0, 0, 0], [0, 0, 30], [0, 0, 60]]], trackMaterials('timber'))
    const box = (m: THREE.Mesh) => new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute('position') as THREE.BufferAttribute)
    expect(box(ballast).max.x).toBeCloseTo(TRACK_FOOT_HALF_M, 5)
    expect(box(ballast).max.y).toBeGreaterThan(box(bed).max.y)
    expect(box(ballast).min.y).toBeLessThan(box(bed).min.y - 0.2)
    expect(box(rail!).max.y).toBeCloseTo(0, 5)
    expect(sleepers!.count).toBe(Math.round(60 / SLEEPER_PITCH_M))
    const g = bed.geometry, i = g.index!.array, p = g.getAttribute('position')
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i[k]))
    expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0)
    expect(BED_TOE_HALF_M).toBe(TRACK_FOOT_HALF_M)
  })

  it('tilts the ties of a banked track with its bed', () => {
    const poses = lay([[[0, 0, 0, 0.05], [0, 0, 6, 0.05]]]), [p] = trackNodes([[0, 0, 0, 0.05], [0, 0, 6, 0.05]])
    const m = new THREE.Matrix4()
    createSleeperField('T', poses, trackMaterials('timber').sleeper).getMatrixAt(0, m)
    const end = new THREE.Vector3(1, 0, 0).applyMatrix4(m), mid = new THREE.Vector3().applyMatrix4(m)
    expect(end.y - mid.y).toBeCloseTo(0.05, 5)
    expect(end.x - mid.x).toBeCloseTo(p.px, 5)
  })

  it('packs every sleeper within reach of the camera and none behind it', () => {
    const poses = lay(Array.from({ length: 20 }, (_, x) => [[x * 5, 0, -600], [x * 5, 0, 600]]))
    const field = createSleeperField('T', poses, trackMaterials('concrete').sleeper)
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000), lod = field.children[0] as THREE.LOD
    cam.position.set(50, 8, 0)
    cam.lookAt(50, 0, 80)
    cam.updateMatrixWorld(true)
    field.updateMatrixWorld(true)
    lod.update(cam)
    const eye = cam.position, view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    let want = 0
    for (let k = 0; k < poses.count; k++) {
      const v = new THREE.Vector3(...poses.data.slice(k * 8, k * 8 + 3) as [number, number, number])
      if (v.distanceTo(eye) < 90 && view.containsPoint(v)) want++
    }
    const drawn = new Set<string>(), m = new THREE.Matrix4()
    for (let k = 0; k < field.count; k++) { field.getMatrixAt(k, m); drawn.add(`${m.elements[12].toFixed(1)},${m.elements[14].toFixed(1)}`) }
    expect(want).toBeGreaterThan(500)
    expect(drawn.size).toBe(field.count)
    expect(field.count).toBeGreaterThanOrEqual(want)
    expect(field.count).toBeLessThan(poses.count / 3)
    for (let k = 0; k < poses.count; k++) {
      const [x, y, z] = poses.data.slice(k * 8, k * 8 + 3), v = new THREE.Vector3(x, y, z)
      if (v.distanceTo(eye) < 90 && view.containsPoint(v)) expect(drawn.has(`${x.toFixed(1)},${z.toFixed(1)}`)).toBe(true)
    }
  })
})

describe('the tracks of the stops', () => {
  it('lays ballast, rails and solid ties at every stop to Portland that has side tracks', () => {
    const rail: RailRow[] = Array.from({ length: 661 }, (_, i) => [0, i - 330, 1, 0])
    const dir = 'src/world/boston/portland/stationPlans'
    let stops = 0
    for (const file of readdirSync(dir)) {
      const plan = JSON.parse(readFileSync(join(dir, file), 'utf8')) as StationPlan
      const root = buildStation(file, { ...plan, buildings: [], roads: [], paths: [], parking: [], fences: [], water: [], platforms: [], parts: [] }, rail, -330)
      const names = root.children.map((c) => c.name.replace(file, ''))
      if (!names.includes('Sleepers')) continue
      stops++
      expect(names, file).toEqual(expect.arrayContaining(['TrackShoulders', 'TrackBeds', 'TrackRails']))
    }
    expect(stops).toBeGreaterThan(25)
  })

  it('has the 13 surveyed tracks of Boston South', () => {
    expect(terminalTracks).toEqual(fromSurvey)
    expect(terminalTracks).toHaveLength(13)
  })
})

describe('grass beside tracks', () => {
  it('stays off the ballast of a registered track, out to its foot', () => {
    const origin = { x: 1_000_000, z: -2_000_000 }
    setTrackClearance('t', origin, [[[0, 0], [100, 0]]])
    for (const d of [0, 0.7, 1.5, TRACK_FOOT_HALF_M]) expect(trackGrassShare(origin.x + 50, origin.z + d)).toBe(0)
    expect(trackGrassShare(origin.x + 50, origin.z + 5)).toBe(1)
    setTrackClearance('t', null)
    expect(trackGrassShare(origin.x + 50, origin.z)).toBe(1)
  })
})
