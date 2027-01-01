import type { RoadData, TownRoads } from './legRoads'
import { roadsKey } from './roadMarks'

/** Streets and paint as the aerial photo shows them, from tools/station-refs/photoMarks.mjs. Places are decimetres along and right of the line, each after the first from the one before. */
export interface RoadPhotoData {
  /** `roadsKey` of the streets that the rows count. */
  roads: string
  /** Number of the street, half width in 1/8 m, 1 where the photo shows its paint, and its points. */
  streets: readonly (readonly number[])[]
  /** Streets that open or close: number of the street, then how far along it in dm and the half width there in 1/20 m, in turn. */
  widths?: readonly (readonly number[])[]
  /** Colour (0 white, 1 yellow), width in cm, dash and gap in dm (0 for an unbroken line), and the points. */
  lines: readonly (readonly number[])[]
  /** Yellow or not, depth in dm, and the middle of both ends. */
  crossings: readonly (readonly number[])[]
  /** Turn (an index of PHOTO_TURNS), and the tail and the tip. */
  arrows: readonly (readonly number[])[]
}
export const PHOTO_TURNS = ['', 'through', 'left', 'right'] as const

type Place = readonly [past: number, lateralM: number]
export interface PhotoPaint {
  lines: { from: number; to: number; yellow: boolean; widthM: number; dashM: number; gapM: number; points: Place[] }[]
  crossings: { from: number; to: number; yellow: boolean; deepM: number; ends: readonly [Place, Place] }[]
  arrows: { from: number; to: number; turn: (typeof PHOTO_TURNS)[number]; tail: Place; tip: Place }[]
}

function places(row: readonly number[], first: number, toGame: (m: number) => number): Place[] {
  const out: Place[] = []
  for (let i = first, past = 0, right = 0; i + 1 < row.length; i += 2) { past += row[i]; right += row[i + 1]; out.push([toGame(past / 10), right / 10]) }
  return out
}
const span = (points: readonly Place[]): { from: number; to: number } => ({ from: Math.min(...points.map((p) => p[0])), to: Math.max(...points.map((p) => p[0])) })

/** Brings the streets to their place in the photo. Rows of other streets count for nothing. */
export function withRoadPhoto(town: TownRoads, data: RoadData, photo: RoadPhotoData, toGame: (m: number) => number): TownRoads {
  if (photo.roads !== roadsKey(data)) return town
  const rows = new Map(photo.streets.map((r) => [r[0], r])), widths = new Map(photo.widths?.map((r) => [r[0], r]))
  const roads = town.roads.map((road) => {
    const row = road.id === undefined ? undefined : rows.get(road.id)
    if (!row) return road
    const points = row.length > 3 ? places(row, 3, toGame).map(([p, r]): [number, number] => [p, r]) : road.points
    const open = widths.get(road.id!), wide = open && Array.from({ length: open.length >> 1 }, (_, i): [number, number] => [open[2 * i + 1] / 10, open[2 * i + 2] / 20])
    return { ...road, halfM: row[1] / 8, photo: row[2] === 1, ...(wide ? { wide } : {}), points, ...span(points) }
  }).sort((a, b) => a.from - b.from)
  const paint: PhotoPaint = {
    lines: photo.lines.map((r) => { const points = places(r, 4, toGame); return { ...span(points), yellow: r[0] === 1, widthM: r[1] / 100, dashM: r[2] / 10, gapM: r[3] / 10, points } }),
    crossings: photo.crossings.map((r) => { const [a, b] = places(r, 2, toGame); return { ...span([a, b]), yellow: r[0] === 1, deepM: r[1] / 10, ends: [a, b] as const } }),
    arrows: photo.arrows.map((r) => { const [tail, tip] = places(r, 1, toGame); return { ...span([tail, tip]), turn: PHOTO_TURNS[r[0]], tail, tip } })
  }
  return { ...town, roads, longestM: roads.reduce((m, r) => Math.max(m, r.to - r.from), 0), photo: paint }
}

/** The paint between two distances along the line. */
export function photoNear(paint: PhotoPaint | undefined, from: number, to: number): PhotoPaint | undefined {
  const near = <T extends { from: number; to: number }>(list: readonly T[]): T[] => list.filter((p) => p.to > from && p.from < to)
  return paint && { lines: near(paint.lines), crossings: near(paint.crossings), arrows: near(paint.arrows) }
}
