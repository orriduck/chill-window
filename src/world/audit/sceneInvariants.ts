/**
 * Pure, zero-side-effect geometric audit library & curb-landscape anchor generator.
 *
 * Designed to run both in headless Node CLI scripts (`scripts/audit/scene-check.mjs`),
 * Vitest unit tests, and future in-editor overlays with zero Three.js or filesystem deps.
 */

export interface Vec2 {
  x: number
  z: number
}

export interface Vec3 extends Vec2 {
  y?: number
}

export interface AuditRoad {
  id: string
  cls: number
  halfWidthM: number
  pts: readonly Vec3[]
  bridge?: boolean
  oneway?: boolean
  layer?: number
}

export interface AuditProp extends Vec3 {
  id?: string
  kind: string
}

export interface AuditMarking extends Vec2 {
  kind: string
}

export interface AuditTunnelMouth extends Vec2 {
  radiusM?: number
}

export interface AuditCrossing {
  id: string
  x: number
  z: number
  railY?: number
  roadY?: number
  boomClearanceM?: number
  boomHeightsM?: readonly number[]
  edgeLineGapsM?: readonly number[]
  profile?: readonly { y: number | null; x?: number; z?: number }[]
}

export interface AuditJunctionPoly {
  id: string
  x: number
  z: number
  ring: readonly Vec2[]
  incidentRoadWidthsM: readonly number[]
}

export interface AuditPolygon {
  ring: readonly Vec2[]
}

export interface AuditTrack {
  pts: readonly Vec2[]
  halfWidthM?: number
}

export interface AuditExclusionCircle {
  x: number
  z: number
  radiusM: number
}

export interface SceneAuditInput {
  stationId: string
  roads: readonly AuditRoad[]
  props?: readonly AuditProp[]
  markings?: readonly AuditMarking[]
  mouths?: readonly AuditTunnelMouth[]
  crossings?: readonly AuditCrossing[]
  junctionPolys?: readonly AuditJunctionPoly[]
  tracks?: readonly AuditTrack[]
  water?: readonly AuditPolygon[]
  ramps?: readonly (AuditExclusionCircle | AuditPolygon)[]
  buildings?: readonly AuditPolygon[]
  groundAt?: (x: number, z: number) => number | null
}

// ---------------------------------------------------------------------------
// 1. Grades, Dead-ends & Long Spans
// ---------------------------------------------------------------------------

export interface GradeSpanOptions {
  maxGradePct?: number
  danglingHeightM?: number
  maxSpanM?: number
  endpointSnapM?: number
  mouthSnapM?: number
}

export interface SteepSpanFinding {
  roadId: string
  segIdx: number
  gradePct: number
  dyM: number
  lenM: number
  x: number
  z: number
}

export interface DanglingEndFinding {
  roadId: string
  end: 'start' | 'end'
  x: number
  z: number
  y: number
  groundY: number
  heightAboveGroundM: number
}

export interface LongSpanFinding {
  roadId: string
  segIdx: number
  lenM: number
  x: number
  z: number
}

export interface GradeSpanReport {
  steepSpans: SteepSpanFinding[]
  danglingEnds: DanglingEndFinding[]
  longSpans: LongSpanFinding[]
  evaluatedElevatedSegments: number
}

export function checkGradesAndSpans(
  roads: readonly AuditRoad[],
  options: GradeSpanOptions = {},
  groundAt?: (x: number, z: number) => number | null,
  mouths: readonly AuditTunnelMouth[] = []
): GradeSpanReport {
  const maxGradePct = options.maxGradePct ?? 8.0
  const danglingHeightM = options.danglingHeightM ?? 0.5
  const maxSpanM = options.maxSpanM ?? 40.0
  const endpointSnapM = options.endpointSnapM ?? 1.5
  const mouthSnapM = options.mouthSnapM ?? 8.0

  const steepSpans: SteepSpanFinding[] = []
  const danglingEnds: DanglingEndFinding[] = []
  const longSpans: LongSpanFinding[] = []
  let evaluatedElevatedSegments = 0

  // Spatial bucket for endpoint neighbor lookup
  const cellM = Math.max(endpointSnapM, 2)
  const bucketKey = (x: number, z: number) => `${Math.floor(x / cellM)},${Math.floor(z / cellM)}`
  const endpointBuckets = new Map<string, { roadId: string; x: number; z: number; y?: number }[]>()
  for (const r of roads) {
    if (r.pts.length < 2) continue
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue
      const k = bucketKey(p.x, p.z)
      let list = endpointBuckets.get(k)
      if (!list) endpointBuckets.set(k, (list = []))
      list.push({ roadId: r.id, x: p.x, z: p.z, y: p.y })
    }
  }

  const hasNeighborEndpoint = (roadId: string, p: Vec3): boolean => {
    const cx = Math.floor(p.x / cellM)
    const cz = Math.floor(p.z / cellM)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = endpointBuckets.get(`${cx + dx},${cz + dz}`)
        if (!list) continue
        for (const e of list) {
          if (e.roadId === roadId) continue
          if (Math.hypot(e.x - p.x, e.z - p.z) <= endpointSnapM) {
            if (p.y !== undefined && e.y !== undefined && Math.abs(p.y - e.y) > 1.5) continue
            return true
          }
        }
      }
    }
    return false
  }

  const nearMouth = (p: Vec2): boolean => {
    for (const m of mouths) {
      const r = m.radiusM ?? mouthSnapM
      if (Math.hypot(m.x - p.x, m.z - p.z) <= r) return true
    }
    return false
  }

  for (const r of roads) {
    const pts = r.pts
    if (pts.length < 2) continue
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (!Number.isFinite(a.x) || !Number.isFinite(a.z) || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue
      const lenM = Math.hypot(b.x - a.x, b.z - a.z)
      if (lenM < 0.05) continue

      const mx = (a.x + b.x) / 2
      const mz = (a.z + b.z) / 2

      if (a.y !== undefined && b.y !== undefined && Number.isFinite(a.y) && Number.isFinite(b.y)) {
        evaluatedElevatedSegments++
        const dyM = b.y - a.y
        const gradePct = (Math.abs(dyM) / lenM) * 100
        if (gradePct > maxGradePct) {
          steepSpans.push({
            roadId: r.id,
            segIdx: i,
            gradePct: round2(gradePct),
            dyM: round2(dyM),
            lenM: round2(lenM),
            x: round2(mx),
            z: round2(mz),
          })
        }
      }

      if (r.bridge && lenM > maxSpanM) {
        longSpans.push({
          roadId: r.id,
          segIdx: i,
          lenM: round2(lenM),
          x: round2(mx),
          z: round2(mz),
        })
      }
    }

    // Dangling elevated endpoints
    for (const end of ['start', 'end'] as const) {
      const p = end === 'start' ? pts[0] : pts[pts.length - 1]
      if (p.y === undefined || !Number.isFinite(p.y)) continue
      const sampledGround = groundAt ? groundAt(p.x, p.z) : 0
      const groundY = sampledGround !== null && Number.isFinite(sampledGround) ? sampledGround : 0
      const heightAboveGroundM = p.y - groundY
      if (heightAboveGroundM <= danglingHeightM) continue
      if (hasNeighborEndpoint(r.id, p) || nearMouth(p)) continue
      danglingEnds.push({
        roadId: r.id,
        end,
        x: round2(p.x),
        z: round2(p.z),
        y: round2(p.y),
        groundY: round2(groundY),
        heightAboveGroundM: round2(heightAboveGroundM),
      })
    }
  }

  return { steepSpans, danglingEnds, longSpans, evaluatedElevatedSegments }
}

// ---------------------------------------------------------------------------
// 2. Intersections (十字路口)
// ---------------------------------------------------------------------------

export interface IntersectionOptions {
  maxRoadCls?: number
  nodeSnapM?: number
  minArms?: number
}

export interface JunctionNode {
  id: string
  x: number
  z: number
  armCount: number
  roadIds: string[]
  maxHalfWidthM: number
  boxRadiusM: number
  incidentWidthsM: number[]
  propsInside: number
  markingsInside: number
}

export interface JunctionClutterFinding {
  nodeId: string
  kind: string
  x: number
  z: number
  distM: number
  boxRadiusM: number
  propId?: string
}

export interface IntersectionReport {
  nodes: JunctionNode[]
  propsInJunctions: JunctionClutterFinding[]
  markingsInJunctions: JunctionClutterFinding[]
}

export function checkIntersections(
  roads: readonly AuditRoad[],
  props: readonly AuditProp[] = [],
  markings: readonly AuditMarking[] = [],
  options: IntersectionOptions = {}
): IntersectionReport {
  const maxRoadCls = options.maxRoadCls ?? 4
  const nodeSnapM = options.nodeSnapM ?? 1.5
  const minArms = options.minArms ?? 3

  const eligible = roads.filter((r) => r.cls <= maxRoadCls && r.pts.length >= 2)
  const cellM = Math.max(nodeSnapM * 2, 3)
  const keyOf = (ix: number, iz: number) => `${ix},${iz}`

  interface Cluster {
    id: string
    sumX: number
    sumZ: number
    count: number
    arms: Set<string>
    roadIds: Set<string>
    widths: number[]
    maxHalf: number
  }
  const clusters: Cluster[] = []
  const grid = new Map<string, Cluster[]>()

  const addEndpoint = (r: AuditRoad, endTag: string, p: Vec3) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return
    const ix = Math.floor(p.x / cellM)
    const iz = Math.floor(p.z / cellM)
    let matched: Cluster | null = null
    for (let dx = -1; dx <= 1 && !matched; dx++) {
      for (let dz = -1; dz <= 1 && !matched; dz++) {
        const list = grid.get(keyOf(ix + dx, iz + dz))
        if (!list) continue
        for (const c of list) {
          const cx = c.sumX / c.count
          const cz = c.sumZ / c.count
          if (Math.hypot(p.x - cx, p.z - cz) <= nodeSnapM) {
            matched = c
            break
          }
        }
      }
    }
    if (!matched) {
      matched = {
        id: `j-${clusters.length}`,
        sumX: p.x,
        sumZ: p.z,
        count: 1,
        arms: new Set([`${r.id}:${endTag}`]),
        roadIds: new Set([r.id]),
        widths: [r.halfWidthM * 2],
        maxHalf: r.halfWidthM,
      }
      clusters.push(matched)
      const k = keyOf(ix, iz)
      let list = grid.get(k)
      if (!list) grid.set(k, (list = []))
      list.push(matched)
    } else {
      matched.sumX += p.x
      matched.sumZ += p.z
      matched.count++
      const armKey = `${r.id}:${endTag}`
      if (!matched.arms.has(armKey)) {
        matched.arms.add(armKey)
        matched.roadIds.add(r.id)
        matched.widths.push(r.halfWidthM * 2)
      }
      if (r.halfWidthM > matched.maxHalf) matched.maxHalf = r.halfWidthM
    }
  }

  for (const r of eligible) {
    addEndpoint(r, 's', r.pts[0])
    addEndpoint(r, 'e', r.pts[r.pts.length - 1])
  }

  const nodes: JunctionNode[] = []
  for (const c of clusters) {
    if (c.arms.size < minArms) continue
    const x = c.sumX / c.count
    const z = c.sumZ / c.count
    const boxRadiusM = Math.max(3.0, c.maxHalf)
    nodes.push({
      id: c.id,
      x: round2(x),
      z: round2(z),
      armCount: c.arms.size,
      roadIds: [...c.roadIds],
      maxHalfWidthM: round2(c.maxHalf),
      boxRadiusM: round2(boxRadiusM),
      incidentWidthsM: c.widths.map(round2),
      propsInside: 0,
      markingsInside: 0,
    })
  }

  // Build spatial grid over junction boxes for fast prop/marking checks
  const maxBox = nodes.reduce((m, n) => Math.max(m, n.boxRadiusM), 8)
  const jCell = Math.max(maxBox, 12)
  const jGrid = new Map<string, JunctionNode[]>()
  for (const n of nodes) {
    const i0 = Math.floor((n.x - n.boxRadiusM) / jCell)
    const i1 = Math.floor((n.x + n.boxRadiusM) / jCell)
    const k0 = Math.floor((n.z - n.boxRadiusM) / jCell)
    const k1 = Math.floor((n.z + n.boxRadiusM) / jCell)
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const key = keyOf(i, k)
        let list = jGrid.get(key)
        if (!list) jGrid.set(key, (list = []))
        list.push(n)
      }
    }
  }

  const propsInJunctions: JunctionClutterFinding[] = []
  for (const p of props) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue
    const list = jGrid.get(keyOf(Math.floor(p.x / jCell), Math.floor(p.z / jCell)))
    if (!list) continue
    for (const n of list) {
      const d = Math.hypot(p.x - n.x, p.z - n.z)
      if (d < n.boxRadiusM) {
        n.propsInside++
        propsInJunctions.push({
          nodeId: n.id,
          kind: p.kind,
          x: round2(p.x),
          z: round2(p.z),
          distM: round2(d),
          boxRadiusM: n.boxRadiusM,
          propId: p.id,
        })
        break
      }
    }
  }

  const markingsInJunctions: JunctionClutterFinding[] = []
  for (const m of markings) {
    if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) continue
    const list = jGrid.get(keyOf(Math.floor(m.x / jCell), Math.floor(m.z / jCell)))
    if (!list) continue
    for (const n of list) {
      const innerR = n.boxRadiusM * 0.75
      const d = Math.hypot(m.x - n.x, m.z - n.z)
      if (d < innerR) {
        n.markingsInside++
        markingsInJunctions.push({
          nodeId: n.id,
          kind: m.kind,
          x: round2(m.x),
          z: round2(m.z),
          distM: round2(d),
          boxRadiusM: round2(innerR),
        })
        break
      }
    }
  }

  return { nodes, propsInJunctions, markingsInJunctions }
}

// ---------------------------------------------------------------------------
// 3. Rail-Road Crossings (公铁交叉口)
// ---------------------------------------------------------------------------

export interface CrossingOptions {
  maxEdgeGapM?: number
  minBoomClearanceM?: number
}

export interface CrossingIssue {
  crossingId: string
  kind: 'non_finite' | 'isolated_null' | 'edge_gap' | 'low_boom'
  detail: string
  value?: number
}

export interface CrossingReport {
  totalCrossings: number
  issues: CrossingIssue[]
}

export function checkCrossings(
  crossings: readonly AuditCrossing[],
  options: CrossingOptions = {}
): CrossingReport {
  const maxEdgeGapM = options.maxEdgeGapM ?? 0.05
  const minBoomClearanceM = options.minBoomClearanceM ?? 0.60
  const issues: CrossingIssue[] = []

  for (const c of crossings) {
    const checkFinite = (label: string, v: number | undefined) => {
      if (v !== undefined && !Number.isFinite(v)) {
        issues.push({ crossingId: c.id, kind: 'non_finite', detail: `${label} is ${String(v)}` })
      }
    }
    checkFinite('x', c.x)
    checkFinite('z', c.z)
    checkFinite('railY', c.railY)
    checkFinite('roadY', c.roadY)
    checkFinite('boomClearanceM', c.boomClearanceM)

    if (c.boomClearanceM !== undefined && Number.isFinite(c.boomClearanceM) && c.boomClearanceM < minBoomClearanceM) {
      issues.push({
        crossingId: c.id,
        kind: 'low_boom',
        detail: `boom clearance ${round2(c.boomClearanceM)} m < ${minBoomClearanceM.toFixed(2)} m`,
        value: round2(c.boomClearanceM),
      })
    }

    if (c.boomHeightsM) {
      for (let i = 0; i < c.boomHeightsM.length; i++) {
        const h = c.boomHeightsM[i]
        if (!Number.isFinite(h)) {
          issues.push({ crossingId: c.id, kind: 'non_finite', detail: `boomHeightsM[${i}] is ${String(h)}` })
        } else if (h < minBoomClearanceM) {
          issues.push({
            crossingId: c.id,
            kind: 'low_boom',
            detail: `boomHeightsM[${i}] = ${round2(h)} m < ${minBoomClearanceM.toFixed(2)} m`,
            value: round2(h),
          })
        }
      }
    }

    if (c.edgeLineGapsM) {
      for (let i = 0; i < c.edgeLineGapsM.length; i++) {
        const g = c.edgeLineGapsM[i]
        if (!Number.isFinite(g)) {
          issues.push({ crossingId: c.id, kind: 'non_finite', detail: `edgeLineGapsM[${i}] is ${String(g)}` })
        } else if (g > maxEdgeGapM) {
          issues.push({
            crossingId: c.id,
            kind: 'edge_gap',
            detail: `white edge-line gap ${g.toFixed(3)} m > ${maxEdgeGapM.toFixed(2)} m`,
            value: round2(g),
          })
        }
      }
    }

    if (c.profile && c.profile.length > 0) {
      for (let i = 0; i < c.profile.length; i++) {
        const row = c.profile[i]
        if (row.x !== undefined && !Number.isFinite(row.x)) {
          issues.push({ crossingId: c.id, kind: 'non_finite', detail: `profile[${i}].x is ${String(row.x)}` })
        }
        if (row.z !== undefined && !Number.isFinite(row.z)) {
          issues.push({ crossingId: c.id, kind: 'non_finite', detail: `profile[${i}].z is ${String(row.z)}` })
        }
        if (row.y === null) {
          const prevOk = i > 0 && c.profile[i - 1].y !== null && Number.isFinite(c.profile[i - 1].y as number)
          const nextOk =
            i < c.profile.length - 1 && c.profile[i + 1].y !== null && Number.isFinite(c.profile[i + 1].y as number)
          if (prevOk && nextOk) {
            issues.push({
              crossingId: c.id,
              kind: 'isolated_null',
              detail: `isolated null row at profile[${i}] between valid heights`,
              value: i,
            })
          }
        } else if (!Number.isFinite(row.y)) {
          issues.push({ crossingId: c.id, kind: 'non_finite', detail: `profile[${i}].y is ${String(row.y)}` })
        }
      }
    }
  }

  return { totalCrossings: crossings.length, issues }
}

// ---------------------------------------------------------------------------
// 4. Circular / Blobbed / Flattened Junctions (交叉口或立交变圆形)
// ---------------------------------------------------------------------------

export interface JunctionShapeOptions {
  maxCircularity?: number
  maxFlareRatio?: number
  minLayerSepM?: number
  highwayMaxCls?: number
  minCrossSin?: number
}

export interface CircularJunctionFinding {
  id: string
  x: number
  z: number
  circularity: number
  areaM2: number
  perimeterM: number
  flareRatio: number
  reasons: ('circular_blob' | 'oversized_flare')[]
}

export interface FlattenedInterchangeFinding {
  roadA: string
  roadB: string
  x: number
  z: number
  sinAngle: number
  layerA: number
  layerB: number
  heightSepM: number | null
  kind: 'missing_layer_separation_3d' | 'same_layer_crossing_2d'
}

export interface JunctionShapeReport {
  circularJunctions: CircularJunctionFinding[]
  flattenedInterchanges: FlattenedInterchangeFinding[]
}

export function checkJunctionShapes(
  roads: readonly AuditRoad[],
  junctionPolys: readonly AuditJunctionPoly[] = [],
  options: JunctionShapeOptions = {}
): JunctionShapeReport {
  const maxCircularity = options.maxCircularity ?? 0.86
  const maxFlareRatio = options.maxFlareRatio ?? 2.2
  const minLayerSepM = options.minLayerSepM ?? 4.0
  const highwayMaxCls = options.highwayMaxCls ?? 2
  const minCrossSin = options.minCrossSin ?? 0.35

  const circularJunctions: CircularJunctionFinding[] = []
  for (const jp of junctionPolys) {
    if (jp.ring.length < 3) continue
    const areaM2 = Math.abs(polygonSignedArea(jp.ring))
    const perimeterM = polygonPerimeter(jp.ring)
    if (areaM2 < 1 || perimeterM < 1) continue
    const circularity = (4 * Math.PI * areaM2) / (perimeterM * perimeterM)
    const maxRoadHalf = jp.incidentRoadWidthsM.length > 0 ? Math.max(...jp.incidentRoadWidthsM) / 2 : 3.5
    const equivRadius = Math.sqrt(areaM2 / Math.PI)
    const flareRatio = equivRadius / Math.max(maxRoadHalf, 1.0)

    const reasons: ('circular_blob' | 'oversized_flare')[] = []
    if (jp.ring.length >= 6 && circularity >= maxCircularity) reasons.push('circular_blob')
    if (flareRatio >= maxFlareRatio) reasons.push('oversized_flare')

    if (reasons.length > 0) {
      circularJunctions.push({
        id: jp.id,
        x: round2(jp.x),
        z: round2(jp.z),
        circularity: round3(circularity),
        areaM2: round2(areaM2),
        perimeterM: round2(perimeterM),
        flareRatio: round2(flareRatio),
        reasons,
      })
    }
  }

  // Detect crossing highway segments lacking layer separation
  interface HwySeg {
    roadId: string
    ax: number
    az: number
    bx: number
    bz: number
    ay?: number
    by?: number
    ux: number
    uz: number
    layer: number
    minX: number
    maxX: number
    minZ: number
    maxZ: number
  }
  const segs: HwySeg[] = []
  for (const r of roads) {
    if (r.cls > highwayMaxCls || r.pts.length < 2) continue
    const layer = r.layer ?? (r.bridge ? 1 : 0)
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i]
      const b = r.pts[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const len = Math.hypot(dx, dz)
      if (len < 1.0) continue
      segs.push({
        roadId: r.id,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        ay: a.y,
        by: b.y,
        ux: dx / len,
        uz: dz / len,
        layer,
        minX: Math.min(a.x, b.x),
        maxX: Math.max(a.x, b.x),
        minZ: Math.min(a.z, b.z),
        maxZ: Math.max(a.z, b.z),
      })
    }
  }

  // Spatial grid for segment crossing checks
  const cellM = 60
  const grid = new Map<string, number[]>()
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    const i0 = Math.floor(s.minX / cellM)
    const i1 = Math.floor(s.maxX / cellM)
    const k0 = Math.floor(s.minZ / cellM)
    const k1 = Math.floor(s.maxZ / cellM)
    for (let ix = i0; ix <= i1; ix++) {
      for (let iz = k0; iz <= k1; iz++) {
        const key = `${ix},${iz}`
        let list = grid.get(key)
        if (!list) grid.set(key, (list = []))
        list.push(i)
      }
    }
  }

  const seenPairs = new Set<string>()
  const flattenedInterchanges: FlattenedInterchangeFinding[] = []

  for (const list of grid.values()) {
    for (let ii = 0; ii < list.length; ii++) {
      const i = list[ii]
      const s1 = segs[i]
      for (let jj = ii + 1; jj < list.length; jj++) {
        const j = list[jj]
        const s2 = segs[j]
        if (s1.roadId === s2.roadId) continue
        if (s1.maxX < s2.minX || s2.maxX < s1.minX || s1.maxZ < s2.minZ || s2.maxZ < s1.minZ) continue
        const pairKey = s1.roadId < s2.roadId ? `${s1.roadId}|${s2.roadId}` : `${s2.roadId}|${s1.roadId}`
        if (seenPairs.has(pairKey)) continue

        const hit = segmentIntersection2D(s1.ax, s1.az, s1.bx, s1.bz, s2.ax, s2.az, s2.bx, s2.bz)
        if (!hit) continue
        // Ignore pure endpoint joins (normal splits/merges)
        if (hit.t < 0.08 || hit.t > 0.92 || hit.u < 0.08 || hit.u > 0.92) continue
        const sinAngle = Math.abs(s1.ux * s2.uz - s1.uz * s2.ux)
        if (sinAngle < minCrossSin) continue

        const has3D =
          s1.ay !== undefined && s1.by !== undefined && s2.ay !== undefined && s2.by !== undefined &&
          Number.isFinite(s1.ay) && Number.isFinite(s1.by) && Number.isFinite(s2.ay) && Number.isFinite(s2.by)

        if (has3D) {
          const y1 = s1.ay! + (s1.by! - s1.ay!) * hit.t
          const y2 = s2.ay! + (s2.by! - s2.ay!) * hit.u
          const sep = Math.abs(y1 - y2)
          if (sep < minLayerSepM) {
            seenPairs.add(pairKey)
            flattenedInterchanges.push({
              roadA: s1.roadId,
              roadB: s2.roadId,
              x: round2(hit.x),
              z: round2(hit.z),
              sinAngle: round3(sinAngle),
              layerA: s1.layer,
              layerB: s2.layer,
              heightSepM: round2(sep),
              kind: 'missing_layer_separation_3d',
            })
          }
        } else if (s1.layer === s2.layer) {
          seenPairs.add(pairKey)
          flattenedInterchanges.push({
            roadA: s1.roadId,
            roadB: s2.roadId,
            x: round2(hit.x),
            z: round2(hit.z),
            sinAngle: round3(sinAngle),
            layerA: s1.layer,
            layerB: s2.layer,
            heightSepM: null,
            kind: 'same_layer_crossing_2d',
          })
        }
      }
    }
  }

  return { circularJunctions, flattenedInterchanges }
}

// ---------------------------------------------------------------------------
// 5. Curb Landscape Anchor Generator (路沿景观辅助)
// ---------------------------------------------------------------------------

export type CurbAnchorKind = 'lamp' | 'tree' | 'planter' | 'bench'

export interface CurbAnchor {
  x: number
  z: number
  y?: number
  /** Radians around +Y where local +Z points directly INTO the road centerline. */
  yawFacingRoad: number
  kind: CurbAnchorKind
  roadId: string
  side: 'left' | 'right'
  curbClearanceM: number
  alongM: number
}

export interface CurbExclusions {
  tracks?: readonly AuditTrack[]
  water?: readonly AuditPolygon[]
  junctionBoxes?: readonly AuditExclusionCircle[]
  ramps?: readonly (AuditExclusionCircle | AuditPolygon)[]
  buildings?: readonly AuditPolygon[]
}

export interface CurbAnchorOptions {
  /** Minimum clearance from white edge line for trees (matches ROAD_GREENERY_MARGIN_M = 0.85 m). */
  treeClearanceM?: number
  lampOffsetM?: number
  planterOffsetM?: number
  benchOffsetM?: number
  spacingM?: Partial<Record<CurbAnchorKind, number>>
  kinds?: readonly CurbAnchorKind[]
  skipBridges?: boolean
  maxRoadCls?: number
  trackClearanceM?: number
  junctionPaddingM?: number
}

export function generateCurbAnchors(
  roads: readonly AuditRoad[],
  exclusions: CurbExclusions = {},
  options: CurbAnchorOptions = {}
): CurbAnchor[] {
  const treeClearanceM = options.treeClearanceM ?? 0.85
  const lampOffsetM = options.lampOffsetM ?? 0.55
  const planterOffsetM = options.planterOffsetM ?? 0.65
  const benchOffsetM = options.benchOffsetM ?? 0.90
  const skipBridges = options.skipBridges ?? true
  const maxRoadCls = options.maxRoadCls ?? 6
  const trackClearanceM = options.trackClearanceM ?? 2.9
  const junctionPaddingM = options.junctionPaddingM ?? 2.5
  const kinds: readonly CurbAnchorKind[] = options.kinds ?? ['lamp', 'tree', 'planter', 'bench']

  const spacing: Record<CurbAnchorKind, number> = {
    lamp: options.spacingM?.lamp ?? 28,
    tree: options.spacingM?.tree ?? 14,
    planter: options.spacingM?.planter ?? 18,
    bench: options.spacingM?.bench ?? 24,
  }
  const offsetOf: Record<CurbAnchorKind, number> = {
    lamp: lampOffsetM,
    tree: treeClearanceM,
    planter: planterOffsetM,
    bench: benchOffsetM,
  }

  // Derive junction boxes automatically when omitted
  const junctionBoxes =
    exclusions.junctionBoxes ??
    checkIntersections(roads, [], [], { maxRoadCls: Math.min(maxRoadCls, 4) }).nodes.map((n) => ({
      x: n.x,
      z: n.z,
      radiusM: n.boxRadiusM,
    }))

  // Build spatial grid of all road segments for cross-road carriageway clearance checks
  const roadSegs: { roadId: string; ax: number; az: number; bx: number; bz: number; halfWidthM: number }[] = []
  const rCellM = 32
  const rGrid = new Map<string, number[]>()
  for (const r of roads) {
    if (r.pts.length < 2) continue
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i]
      const b = r.pts[i + 1]
      const idx = roadSegs.length
      roadSegs.push({ roadId: r.id, ax: a.x, az: a.z, bx: b.x, bz: b.z, halfWidthM: r.halfWidthM })
      const pad = r.halfWidthM + Math.max(treeClearanceM, benchOffsetM) + 2
      const i0 = Math.floor((Math.min(a.x, b.x) - pad) / rCellM)
      const i1 = Math.floor((Math.max(a.x, b.x) + pad) / rCellM)
      const k0 = Math.floor((Math.min(a.z, b.z) - pad) / rCellM)
      const k1 = Math.floor((Math.max(a.z, b.z) + pad) / rCellM)
      for (let ix = i0; ix <= i1; ix++) {
        for (let iz = k0; iz <= k1; iz++) {
          const key = `${ix},${iz}`
          let list = rGrid.get(key)
          if (!list) rGrid.set(key, (list = []))
          list.push(idx)
        }
      }
    }
  }

  const hitsAnyCarriageway = (x: number, z: number, minMarginM: number): boolean => {
    const list = rGrid.get(`${Math.floor(x / rCellM)},${Math.floor(z / rCellM)}`)
    if (!list) return false
    for (const idx of list) {
      const s = roadSegs[idx]
      const d = pointToSegmentDist2D(x, z, s.ax, s.az, s.bx, s.bz)
      if (d < s.halfWidthM + minMarginM - 1e-4) return true
    }
    return false
  }

  // Precompute spatial grid for tracks and AABBs for polygons/ramps so 63-station scans finish in seconds.
  const tCellM = 40
  const trackSegs: { ax: number; az: number; bx: number; bz: number; half: number }[] = []
  const tGrid = new Map<string, number[]>()
  if (exclusions.tracks) {
    for (const t of exclusions.tracks) {
      const half = t.halfWidthM ?? trackClearanceM
      for (let i = 0; i < t.pts.length - 1; i++) {
        const a = t.pts[i]
        const b = t.pts[i + 1]
        const idx = trackSegs.length
        trackSegs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, half })
        const i0 = Math.floor((Math.min(a.x, b.x) - half) / tCellM)
        const i1 = Math.floor((Math.max(a.x, b.x) + half) / tCellM)
        const k0 = Math.floor((Math.min(a.z, b.z) - half) / tCellM)
        const k1 = Math.floor((Math.max(a.z, b.z) + half) / tCellM)
        for (let ix = i0; ix <= i1; ix++) {
          for (let iz = k0; iz <= k1; iz++) {
            const key = `${ix},${iz}`
            let list = tGrid.get(key)
            if (!list) tGrid.set(key, (list = []))
            list.push(idx)
          }
        }
      }
    }
  }

  const hitsTracks = (x: number, z: number): boolean => {
    if (trackSegs.length === 0) return false
    const list = tGrid.get(`${Math.floor(x / tCellM)},${Math.floor(z / tCellM)}`)
    if (!list) return false
    for (const idx of list) {
      const s = trackSegs[idx]
      if (pointToSegmentDist2D(x, z, s.ax, s.az, s.bx, s.bz) < s.half) return true
    }
    return false
  }

  const jCellM = 32
  const jGrid = new Map<string, AuditExclusionCircle[]>()
  for (const j of junctionBoxes) {
    const r = j.radiusM + junctionPaddingM
    const i0 = Math.floor((j.x - r) / jCellM)
    const i1 = Math.floor((j.x + r) / jCellM)
    const k0 = Math.floor((j.z - r) / jCellM)
    const k1 = Math.floor((j.z + r) / jCellM)
    for (let ix = i0; ix <= i1; ix++) {
      for (let iz = k0; iz <= k1; iz++) {
        const key = `${ix},${iz}`
        let list = jGrid.get(key)
        if (!list) jGrid.set(key, (list = []))
        list.push(j)
      }
    }
  }

  const hitsJunction = (x: number, z: number): boolean => {
    if (junctionBoxes.length === 0) return false
    const list = jGrid.get(`${Math.floor(x / jCellM)},${Math.floor(z / jCellM)}`)
    if (!list) return false
    for (const j of list) {
      if (Math.hypot(x - j.x, z - j.z) < j.radiusM + junctionPaddingM) return true
    }
    return false
  }

  const hitsRamps = (x: number, z: number): boolean => {
    if (!exclusions.ramps) return false
    for (const rm of exclusions.ramps) {
      if ('ring' in rm) {
        if (pointInPolygon2D(x, z, rm.ring)) return true
      } else {
        if (Math.hypot(x - rm.x, z - rm.z) < rm.radiusM) return true
      }
    }
    return false
  }

  const pCellM = 64
  const indexPolys = (polys: readonly AuditPolygon[] | undefined) => {
    if (!polys || polys.length === 0) return null
    const grid = new Map<string, { ring: readonly Vec2[]; minX: number; maxX: number; minZ: number; maxZ: number }[]>()
    for (const p of polys) {
      if (p.ring.length < 3) continue
      let minX = Infinity
      let maxX = -Infinity
      let minZ = Infinity
      let maxZ = -Infinity
      for (const v of p.ring) {
        if (v.x < minX) minX = v.x
        if (v.x > maxX) maxX = v.x
        if (v.z < minZ) minZ = v.z
        if (v.z > maxZ) maxZ = v.z
      }
      const entry = { ring: p.ring, minX, maxX, minZ, maxZ }
      const i0 = Math.floor(minX / pCellM)
      const i1 = Math.floor(maxX / pCellM)
      const k0 = Math.floor(minZ / pCellM)
      const k1 = Math.floor(maxZ / pCellM)
      for (let ix = i0; ix <= i1; ix++) {
        for (let iz = k0; iz <= k1; iz++) {
          const key = `${ix},${iz}`
          let list = grid.get(key)
          if (!list) grid.set(key, (list = []))
          list.push(entry)
        }
      }
    }
    return grid
  }

  const waterGrid = indexPolys(exclusions.water)
  const buildingGrid = indexPolys(exclusions.buildings)

  const hitsPolyGrid = (
    x: number,
    z: number,
    grid: Map<string, { ring: readonly Vec2[]; minX: number; maxX: number; minZ: number; maxZ: number }[]> | null
  ): boolean => {
    if (!grid) return false
    const list = grid.get(`${Math.floor(x / pCellM)},${Math.floor(z / pCellM)}`)
    if (!list) return false
    for (const p of list) {
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue
      if (pointInPolygon2D(x, z, p.ring)) return true
    }
    return false
  }

  const anchors: CurbAnchor[] = []

  for (const r of roads) {
    if (r.cls > maxRoadCls || r.pts.length < 2) continue
    if (skipBridges && r.bridge) continue

    const stepState: Record<CurbAnchorKind, number> = {
      lamp: spacing.lamp * 0.5,
      tree: spacing.tree * 0.5,
      planter: spacing.planter * 0.65,
      bench: spacing.bench * 0.75,
    }
    let along = 0

    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i]
      const b = r.pts[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const len = Math.hypot(dx, dz)
      if (len < 0.5) continue
      const ux = dx / len
      const uz = dz / len
      // Left normal in right-handed (x, z) XZ plane
      const lx = -uz
      const lz = ux

      const nextAlong = along + len
      for (const kind of kinds) {
        const sp = spacing[kind]
        const offset = offsetOf[kind]
        while (stepState[kind] <= nextAlong) {
          const localS = stepState[kind] - along
          const t = Math.max(0, Math.min(1, localS / len))
          const cx = a.x + dx * t
          const cz = a.z + dz * t
          const cy = a.y !== undefined && b.y !== undefined ? a.y + (b.y - a.y) * t : undefined

          for (const side of ['left', 'right'] as const) {
            const sign = side === 'left' ? 1 : -1
            // Outward normal points away from road centerline; inward faces INTO the road.
            const ox = lx * sign
            const oz = lz * sign
            const distFromCenter = r.halfWidthM + offset
            const px = cx + ox * distFromCenter
            const pz = cz + oz * distFromCenter

            if (
              hitsAnyCarriageway(px, pz, offset) ||
              hitsJunction(px, pz) ||
              hitsTracks(px, pz) ||
              hitsRamps(px, pz) ||
              hitsPolyGrid(px, pz, waterGrid) ||
              hitsPolyGrid(px, pz, buildingGrid)
            ) {
              continue
            }

            const inwardX = -ox
            const inwardZ = -oz
            const yawFacingRoad = Math.atan2(inwardX, inwardZ)

            anchors.push({
              x: round2(px),
              z: round2(pz),
              ...(cy !== undefined ? { y: round2(cy) } : {}),
              yawFacingRoad: round4(yawFacingRoad),
              kind,
              roadId: r.id,
              side,
              curbClearanceM: round2(offset),
              alongM: round2(stepState[kind]),
            })
          }

          stepState[kind] += sp
        }
      }
      along = nextAlong
    }
  }

  return anchors
}

// ---------------------------------------------------------------------------
// Unified station audit runner & scoring
// ---------------------------------------------------------------------------

export interface SceneAuditSummary {
  stationId: string
  defectScore: number
  counts: {
    steepSpans: number
    danglingEnds: number
    longSpans: number
    junctionNodes: number
    propsInJunctions: number
    markingsInJunctions: number
    crossingIssues: number
    circularJunctions: number
    flattenedInterchanges: number
    curbAnchors: number
  }
}

export interface SceneAuditReport {
  summary: SceneAuditSummary
  gradesAndSpans: GradeSpanReport
  intersections: IntersectionReport
  crossings: CrossingReport
  junctionShapes: JunctionShapeReport
  curbAnchorsSample: CurbAnchor[]
}

export function auditScene(input: SceneAuditInput): SceneAuditReport {
  const gradesAndSpans = checkGradesAndSpans(input.roads, undefined, input.groundAt, input.mouths)
  const intersections = checkIntersections(input.roads, input.props, input.markings)
  const crossings = checkCrossings(input.crossings ?? [])
  const junctionShapes = checkJunctionShapes(input.roads, input.junctionPolys ?? [])
  const junctionBoxes = intersections.nodes.map((n) => ({ x: n.x, z: n.z, radiusM: n.boxRadiusM }))
  const curbAnchors = generateCurbAnchors(input.roads, {
    tracks: input.tracks,
    water: input.water,
    junctionBoxes,
    ramps: input.ramps,
    buildings: input.buildings,
  })

  const counts = {
    steepSpans: gradesAndSpans.steepSpans.length,
    danglingEnds: gradesAndSpans.danglingEnds.length,
    longSpans: gradesAndSpans.longSpans.length,
    junctionNodes: intersections.nodes.length,
    propsInJunctions: intersections.propsInJunctions.length,
    markingsInJunctions: intersections.markingsInJunctions.length,
    crossingIssues: crossings.issues.length,
    circularJunctions: junctionShapes.circularJunctions.length,
    flattenedInterchanges: junctionShapes.flattenedInterchanges.length,
    curbAnchors: curbAnchors.length,
  }

  // Weighted defect score for prioritizing remediation waves
  const defectScore =
    counts.steepSpans * 5 +
    counts.danglingEnds * 8 +
    counts.longSpans * 3 +
    counts.propsInJunctions * 2 +
    counts.markingsInJunctions * 1 +
    counts.crossingIssues * 6 +
    counts.circularJunctions * 4 +
    counts.flattenedInterchanges * 5

  return {
    summary: {
      stationId: input.stationId,
      defectScore,
      counts,
    },
    gradesAndSpans,
    intersections,
    crossings,
    junctionShapes,
    curbAnchorsSample: curbAnchors.slice(0, 20),
  }
}

// ---------------------------------------------------------------------------
// Pure 2D geometry helpers
// ---------------------------------------------------------------------------

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

export function polygonSignedArea(ring: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    sum += a.x * b.z - b.x * a.z
  }
  return sum / 2
}

export function polygonPerimeter(ring: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    sum += Math.hypot(b.x - a.x, b.z - a.z)
  }
  return sum
}

export function pointToSegmentDist2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-9) return Math.hypot(px - ax, pz - az)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2))
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

export function segmentIntersection2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): { x: number; z: number; t: number; u: number } | null {
  const rx = bx - ax
  const rz = bz - az
  const sx = dx - cx
  const sz = dz - cz
  const denom = rx * sz - rz * sx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((cx - ax) * sz - (cz - az) * sx) / denom
  const u = ((cx - ax) * rz - (cz - az) * rx) / denom
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: ax + t * rx, z: az + t * rz, t, u }
}

export function pointInPolygon2D(x: number, z: number, ring: readonly Vec2[]): boolean {
  if (ring.length < 3) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x
    const zi = ring[i].z
    const xj = ring[j].x
    const zj = ring[j].z
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}
