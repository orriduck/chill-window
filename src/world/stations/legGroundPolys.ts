import * as THREE from 'three/webgpu'

/**
 * Reusable lazy-loaded renderer for open-leg OSM ground polygons (`GROUND_POLYS`).
 * Renders real parking lots, commercial plazas, industrial aprons, and parks
 * strictly beneath roads (`liftM = 0.03–0.055 m` < `ROAD_LIFT_M`) and outside the
 * active railbed (`|lat| >= 11 m`).
 */
export interface GroundPolyEntry {
  kind: number
  minP: number
  maxP: number
  pts: [number, number][]
}

const KIND_STYLE: Record<number, { color: number; liftM: number }> = {
  // Parking lots: weathered urban asphalt (slightly lighter/cooler than fresh road stripe asphalt)
  0: { color: 0x4b4e52, liftM: 0.06 },
  // Commercial / retail aprons: muted concrete-grey paving
  1: { color: 0x76746f, liftM: 0.035 },
  // Industrial aprons: gritty concrete / gravel yard
  2: { color: 0x6c6860, liftM: 0.03 },
  // Parks / pitches / playgrounds: manicured park turf
  3: { color: 0x4d6b3d, liftM: 0.045 },
}

const RAIL_CLEAR_M = 11.0
const MAX_SUBDIV_M = 28

/** Optional lazy loaders per open leg (keeps Shared boot flat at 11.46 MB). */
const LOADERS: Record<string, () => Promise<readonly (readonly number[])[]>> = {
  'new-haven-providence': () => import('../../generated/lines/new-haven-providence/groundPolys').then((m) => m.GROUND_POLYS),
}

export async function loadLegGroundPolys(legId: string | undefined): Promise<GroundPolyEntry[]> {
  if (!legId || !LOADERS[legId]) return []
  const raw = await LOADERS[legId]()
  const out: GroundPolyEntry[] = []
  for (const row of raw) {
    if (row.length < 7) continue
    const kind = row[0]
    if (!(kind in KIND_STYLE)) continue
    const pts: [number, number][] = []
    let minP = Infinity, maxP = -Infinity
    for (let i = 1; i + 1 < row.length; i += 2) {
      const p = row[i], l = row[i + 1]
      if (p < minP) minP = p
      if (p > maxP) maxP = p
      pts.push([p, l])
    }
    out.push({ kind, minP, maxP, pts })
  }
  return out
}

export function createGroundPolyMaterial(): THREE.MeshStandardNodeMaterial {
  return new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}

/** Build a single vertex-colored terrain-draped mesh for all ground polygons overlapping `[from, to]`. */
export function buildGroundPolyMesh(
  polys: readonly GroundPolyEntry[],
  from: number,
  to: number,
  world: (past: number, lat: number) => { x: number; z: number },
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number },
  dryM: number,
  material: THREE.Material,
  name: string,
): THREE.Mesh | null {
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const tmpColor = new THREE.Color()

  for (const poly of polys) {
    if (poly.maxP < from || poly.minP >= to) continue
    // Assign each polygon uniquely to the tile holding its start (matches `road.from >= from`).
    if (poly.minP < from) continue
    const style = KIND_STYLE[poly.kind]
    if (!style) continue
    tmpColor.setHex(style.color)
    // Tiny deterministic tint jitter per polygon so adjacent lots don't fuse into a flat slab.
    const jitter = ((Math.sin(poly.minP * 0.137 + poly.pts[0][1] * 0.313) * 0.5) * 0.06)
    const r = Math.min(1, Math.max(0, tmpColor.r + jitter))
    const g = Math.min(1, Math.max(0, tmpColor.g + jitter))
    const b = Math.min(1, Math.max(0, tmpColor.b + jitter))

    const shape = poly.pts.map(([p, l]) => new THREE.Vector2(p, l))
    const tris = THREE.ShapeUtils.triangulateShape(shape, [])
    if (tris.length === 0) continue

    for (const [i0, i1, i2] of tris) {
      const a = poly.pts[i0], bPt = poly.pts[i1], c = poly.pts[i2]
      // Skip any triangle intruding onto the active railbed.
      const cx = (a[0] + bPt[0] + c[0]) / 3
      const cl = (a[1] + bPt[1] + c[1]) / 3
      if (Math.abs(cl) < RAIL_CLEAR_M) continue
      const maxEdge = Math.max(
        Math.hypot(a[0] - bPt[0], a[1] - bPt[1]),
        Math.hypot(bPt[0] - c[0], bPt[1] - c[1]),
        Math.hypot(c[0] - a[0], c[1] - a[1]),
      )
      const subTris: [[number, number], [number, number], [number, number]][] =
        maxEdge > MAX_SUBDIV_M
          ? (() => {
              const mid = (u: [number, number], v: [number, number]): [number, number] => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]
              const ab = mid(a, bPt), bc = mid(bPt, c), ca = mid(c, a)
              return [[a, ab, ca], [ab, bPt, bc], [ca, bc, c], [ab, bc, ca]]
            })()
          : [[a, bPt, c]]

      for (const t of subTris) {
        const ws = t.map(([p, l]) => {
          const w = world(p, l)
          const gy = ground(w.x, w.z)
          return { x: w.x - anchor.x, y: gy - anchor.y + style.liftM, z: w.z - anchor.z, gy }
        })
        if (ws.some((v) => !Number.isFinite(v.gy) || v.gy < dryM)) continue
        // Ensure upward (+Y) winding regardless of OSM ring CW/CCW orientation.
        const ax = ws[1].x - ws[0].x, az = ws[1].z - ws[0].z
        const bx = ws[2].x - ws[0].x, bz = ws[2].z - ws[0].z
        const ny = az * bx - ax * bz
        const order = ny >= 0 ? [0, 1, 2] : [0, 2, 1]
        for (const k of order) {
          pos.push(ws[k].x, ws[k].y, ws[k].z)
          nrm.push(0, 1, 0)
          col.push(r, g, b)
        }
        // Suppress unused warning on cx.
        void cx
      }
    }
  }

  if (pos.length === 0) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = name
  mesh.receiveShadow = true
  return mesh
}
