const CELL_M = 16

/** Default shoulder margin beyond road half-width so trackside fences stay clear of white edge lines. */
export const ROAD_FENCE_MARGIN_M = 0.6
/** Default curb clearance buffer beyond carriageway half-width so trees and shrubs never grow inside asphalt. */
export const ROAD_GREENERY_MARGIN_M = 0.85

export interface RoadClearanceSegment {
  ax: number
  az: number
  bx: number
  bz: number
  yA: number
  yB: number
  halfM: number
}

const key = (i: number, j: number) => (i + 4_194_304) * 8_388_608 + (j + 4_194_304)

class RoadIndex {
  private readonly cells = new Map<number, RoadClearanceSegment[]>()

  constructor(segments: readonly RoadClearanceSegment[], maxMarginM: number) {
    for (const seg of segments) {
      const reach = seg.halfM + maxMarginM
      const i0 = Math.floor((Math.min(seg.ax, seg.bx) - reach) / CELL_M)
      const i1 = Math.floor((Math.max(seg.ax, seg.bx) + reach) / CELL_M)
      const j0 = Math.floor((Math.min(seg.az, seg.bz) - reach) / CELL_M)
      const j1 = Math.floor((Math.max(seg.az, seg.bz) + reach) / CELL_M)
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const k = key(i, j)
          const list = this.cells.get(k)
          if (list) list.push(seg)
          else this.cells.set(k, [seg])
        }
      }
    }
  }

  blocksFence(wx: number, wz: number, baseY: number, topY: number, marginM: number): boolean {
    const list = this.cells.get(key(Math.floor(wx / CELL_M), Math.floor(wz / CELL_M)))
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const s = list[i]
      const dx = s.bx - s.ax
      const dz = s.bz - s.az
      const len2 = dx * dx + dz * dz
      const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((wx - s.ax) * dx + (wz - s.az) * dz) / len2)) : 0
      const dist = Math.hypot(wx - (s.ax + dx * t), wz - (s.az + dz * t))
      if (dist > s.halfM + marginM) continue
      const roadY = s.yA + (s.yB - s.yA) * t
      if (!Number.isFinite(roadY)) continue
      // Ignore elevated viaducts/overpasses passing well above the fence top and deep tunnels well below.
      if (roadY >= baseY - 1.4 && roadY <= topY + 0.5) return true
    }
    return false
  }

  blocksGreenery(wx: number, wz: number, groundY: number, marginM: number, aboveM = 2.5): boolean {
    const list = this.cells.get(key(Math.floor(wx / CELL_M), Math.floor(wz / CELL_M)))
    if (!list) return false
    const checkY = Number.isFinite(groundY)
    for (let i = 0; i < list.length; i++) {
      const s = list[i]
      const dx = s.bx - s.ax
      const dz = s.bz - s.az
      const len2 = dx * dx + dz * dz
      const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((wx - s.ax) * dx + (wz - s.az) * dz) / len2)) : 0
      const dist = Math.hypot(wx - (s.ax + dx * t), wz - (s.az + dz * t))
      if (dist > s.halfM + marginM) continue
      if (!checkY) return true
      const roadY = s.yA + (s.yB - s.yA) * t
      if (!Number.isFinite(roadY)) return true
      // Ignore elevated viaducts/overpasses above the plant's clearance ceiling and deep tunnels below.
      if (roadY >= groundY - 2.2 && roadY <= groundY + aboveM) return true
    }
    return false
  }
}

const sets = new Map<string, RoadIndex>()
let version = 0

/** Registers or removes drawn road segments for a tile so trackside fences never cut across pavement. */
export function setRoadClearance(id: string, segments: readonly RoadClearanceSegment[] | null): void {
  if (segments && segments.length > 0) {
    sets.set(id, new RoadIndex(segments, Math.max(ROAD_FENCE_MARGIN_M, ROAD_GREENERY_MARGIN_M)))
    version++
  } else if (sets.delete(id)) {
    version++
  }
}

/** Removes all registered road clearance tiles matching the given instance prefix. */
export function clearRoadClearancePrefix(prefix: string): void {
  let changed = false
  for (const k of sets.keys()) {
    if (k.startsWith(prefix)) {
      sets.delete(k)
      changed = true
    }
  }
  if (changed) version++
}

export const roadClearanceVersion = (): number => version

/**
 * True when a drawn paved road deck intersects or hugs the vertical span `[baseY, topY]`
 * of a trackside fence at `(wx, wz)`.
 */
export function roadBlocksFence(
  wx: number,
  wz: number,
  baseY: number,
  topY: number,
  marginM = ROAD_FENCE_MARGIN_M
): boolean {
  for (const idx of sets.values()) {
    if (idx.blocksFence(wx, wz, baseY, topY, marginM)) return true
  }
  return false
}

/**
 * True when a tree or shrub trunk at `(wx, wz)` falls inside a surface road carriageway
 * half-width plus curb clearance (`ROAD_GREENERY_MARGIN_M`).
 */
export function roadBlocksGreenery(
  wx: number,
  wz: number,
  groundY = Number.NaN,
  marginM = ROAD_GREENERY_MARGIN_M,
  aboveM = 2.5
): boolean {
  for (const idx of sets.values()) {
    if (idx.blocksGreenery(wx, wz, groundY, marginM, aboveM)) return true
  }
  return false
}
