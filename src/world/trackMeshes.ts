import * as THREE from 'three/webgpu'
import { SleeperPoses, createSleeperField, facesNormal, trackNodes, type TrackMaterials, type TrackPathPoint, type TrackSink } from './trackGeometry'
import type { LineJoins } from './lineJoins'
import { SLEEPER_PITCH_M } from './trackBedPattern'
import { countryAtS } from './GlobalRailNetwork'
import { trackJoints } from './railJoints'
import { sleeperPitch } from './trackSection'
import type { SleeperKind } from './trackside/sleepers'
import { networkSwitches } from '../stations/trackSwitches'
import { emitTurnoutHardware, switchGear, turnoutSteel } from '../stations/turnoutHardware'
import { TrackNetwork } from './trackNetwork'

interface Buf { pos: number[]; nrm: number[]; uv: number[]; idx: number[] }
export interface TrackMeshes { ballast: THREE.Mesh; bed: THREE.Mesh; rail: THREE.Mesh | null; sleepers: THREE.InstancedMesh | null }

export interface TrackMeshOptions { rails?: boolean; rangeM?: number; /** Tracks drawn elsewhere that these join or run beside. */ fixed?: readonly (readonly TrackPathPoint[])[]; /** Route distance of the first point of the fixed tracks: their sleepers stand at its multiples of the pitch. */ fixedFromS?: number; /** Takes the places where these tracks join the fixed ones: the first is the line, the second its parallel track. */ joins?: LineJoins }

/** Meshes of all `paths` (rail-top points in the frame of the parent). */
export function buildTrackMeshes(name: string, paths: readonly (readonly TrackPathPoint[])[], mats: TrackMaterials, options?: TrackMeshOptions): TrackMeshes {
  const steps = trackMeshSteps(name, paths, mats, options)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** The same work in small steps, so that a moving train keeps its frame rate. */
export function* trackMeshSteps(name: string, paths: readonly (readonly TrackPathPoint[])[], mats: TrackMaterials, options: TrackMeshOptions = {}): Generator<void, TrackMeshes, void> {
  const bufs: Record<'ballast' | 'bed' | 'rail', Buf> = { ballast: { pos: [], nrm: [], uv: [], idx: [] }, bed: { pos: [], nrm: [], uv: [], idx: [] }, rail: { pos: [], nrm: [], uv: [], idx: [] } }
  const sink: TrackSink = {
    quad(part, v, n, uv) {
      const g = bufs[part === 'bed' ? 'bed' : part === 'shoulder' ? 'ballast' : 'rail'], base = g.pos.length / 3
      for (let i = 0; i < 4; i++) { g.pos.push(...v[i]); g.nrm.push(...n[i]); g.uv.push(...uv[i]) }
      if (facesNormal(v[0], v[1], v[2], n[0])) g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      else g.idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
    }
  }
  const poses = new SleeperPoses()
  const phase = (options.fixedFromS ?? 0) % SLEEPER_PITCH_M, fromS = (options.fixedFromS ?? 0) - phase
  const kind: SleeperKind = mats.sleeper.userData.sleeperKind ?? 'concrete', pitchM = sleeperPitch(kind)
  const net = new TrackNetwork([...(options.fixed ?? []).map((path) => ({ nodes: trackNodes(path).map((n) => ({ ...n, along: n.along + phase })), fixed: true, pitchM, fromS })), ...paths.map((path) => { const nodes = trackNodes(path); return { nodes, pitchM, joints: trackJoints(kind === 'timber' ? 'jointed' : 'welded', kind, 0, nodes[nodes.length - 1].along) } })])
  yield* net.lay({ sink: () => sink, rails: () => (options.rails === false ? null : sink), sleepers: () => poses, joined: (track, along, left) => options.joins?.add(along - phase + (options.fixedFromS ?? 0), track > 0, left) })
  if (options.rails !== false) for (const site of networkSwitches(net, undefined, (on) => switchGear(countryAtS(fromS), kind === 'concrete', on < (options.fixed?.length ?? 0)))) {
    if (options.fixed?.length && site.on === 0) options.joins?.switches.push({ s: site.onAlong - phase + (options.fixedFromS ?? 0), side: site.branchSign })
    emitTurnoutHardware(site, { quad: (a, b, c, d, n, part) => { const steel = turnoutSteel(part, n[1]); sink.quad('railSide', [a, b, c, d], [n, n, n, n], [[steel, 0], [steel, 0], [steel, 0], [steel, 0]]) } })
    yield
  }
  yield
  const mesh = (g: Buf, material: THREE.Material, suffix: string): THREE.Mesh => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2))
    geometry.setIndex(g.idx)
    const out = new THREE.Mesh(geometry, material)
    out.name = `${name}${suffix}`
    out.receiveShadow = true
    out.userData.track = true
    return out
  }
  return {
    ballast: mesh(bufs.ballast, mats.ballast, 'TrackShoulders'),
    bed: mesh(bufs.bed, mats.bed, 'TrackBeds'),
    rail: bufs.rail.pos.length ? mesh(bufs.rail, mats.rail, 'TrackRails') : null,
    sleepers: poses.count ? createSleeperField(`${name}Sleepers`, poses, mats.sleeper, options.rangeM) : null
  }
}
