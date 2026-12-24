import type * as THREE from 'three/webgpu'
import type { KitExclusion } from './StationKitGeometry'
import { type KitTrackGraph, type KitTrackRun, RAIL_STACK_M, gameTracksAt } from './kitTrackGraph'

/** A standing car in kit coordinates: rail-top centre, heading (radians about Y, nose along +Z at 0). */
export interface YardTrainCar {
  x: number
  y: number
  z: number
  yaw: number
  part: 'lead' | 'coach' | 'rear'
}

/** Draws the standing trains of a kit into its group and returns the cleanup. */
export type YardTrainBinder = (stationId: string, cars: readonly YardTrainCar[], group: THREE.Group) => () => void

export const YARD_CAR_PITCH_M = 18.85
const MIN_CARS = 3
const MAX_CARS = 7
const MAX_TRAINS = 6
const MAX_LATERAL_M = 95
/** Kept free towards each end of the track, where the switches are. */
const END_CLEAR_M = 8
const TRACK_CLEAR_M = 3.7
const TRAIN_SPACING_M = 9
/** Trains spread along the line first; a second one in the same stretch comes only when others are left over. */
const STRETCH_M = 260

function at(run: KitTrackRun, along: number): { x: number; y: number; z: number; ga: number; gl: number } {
  let k = 1
  while (k < run.pts.length - 1 && run.pts[k].along < along) k++
  const a = run.pts[k - 1], b = run.pts[k]
  const t = (along - a.along) / (b.along - a.along || 1)
  const mix = (p: number, q: number) => p + (q - p) * t
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), ga: mix(a.ga, b.ga), gl: mix(a.gl, b.gl) }
}

const gameAlong = (run: KitTrackRun): number => run.pts[run.pts.length >> 1].ga

/**
 * Trains stand only on mapped yard and siding tracks (`railUse` 1), clear of the switches and of every other track.
 * Tracks next to the game line fill first: those are the ones a passenger sees.
 */
export function* placeYardTrains(railUse: readonly number[], graph: KitTrackGraph, ex: KitExclusion): Generator<void, YardTrainCar[], void> {
  const cars: YardTrainCar[] = []
  const need = MIN_CARS * YARD_CAR_PITCH_M + 2 * END_CLEAR_M
  const candidates = graph.runs
    .filter((r) => railUse[r.way] === 1 && r.pts[r.pts.length - 1].along >= need)
    .map((run) => ({ run, l: Math.min(...run.pts.map((p) => Math.abs(p.gl))) }))
    .filter((c) => c.l <= MAX_LATERAL_M && c.l > TRACK_CLEAR_M)
    .sort((a, b) => a.l - b.l)
  let trains = 0
  const stretches = new Set<number>()
  for (const spread of [true, false]) for (const { run } of candidates) {
    if (trains >= MAX_TRAINS) break
    yield
    const total = run.pts[run.pts.length - 1].along
    const near = graph.runs.filter((r) => r !== run && r.pts.some((p, i) => i % 4 === 0 && Math.hypot(p.x - run.pts[0].x, p.z - run.pts[0].z) < total + 60))
    const clear = (p: ReturnType<typeof at>) =>
      gameTracksAt(ex, p.ga).every((t) => Math.abs(p.gl - t) > TRACK_CLEAR_M) &&
      near.every((r) => r.pts.every((q, i) => i === 0 || segmentDistance(p, r.pts[i - 1], q) > TRACK_CLEAR_M))
    const train: YardTrainCar[] = []
    for (let s = END_CLEAR_M + YARD_CAR_PITCH_M / 2; s <= total - END_CLEAR_M - YARD_CAR_PITCH_M / 2 && train.length < MAX_CARS; s += YARD_CAR_PITCH_M) {
      const p = at(run, s)
      if (!clear(p) || cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < TRAIN_SPACING_M)) {
        if (train.length >= MIN_CARS) break
        train.length = 0
        continue
      }
      const a = at(run, s - 7), b = at(run, s + 7)
      train.push({ x: p.x, y: p.y + RAIL_STACK_M, z: p.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), part: 'coach' })
    }
    if (train.length < MIN_CARS) continue
    const stretch = Math.floor(gameAlong(run) / STRETCH_M)
    if (spread && stretches.has(stretch)) continue
    stretches.add(stretch)
    train[0].part = 'rear'
    train[0].yaw += Math.PI
    train[train.length - 1].part = 'lead'
    cars.push(...train)
    trains++
  }
  return cars
}

function segmentDistance(p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const ux = b.x - a.x, uz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ux + (p.z - a.z) * uz) / (ux * ux + uz * uz || 1)))
  return Math.hypot(p.x - a.x - ux * t, p.z - a.z - uz * t)
}
