import { PartMesher, type Point } from './stationParts'
import { coastLand, crossingPoint, northLand, portlandGeometry as rail } from './geometry'
import { pondGeometry, waterMesh } from '../../water/waterMaterial'

/** A level crossing (`width`), a bridge of the line (`span`) or a piece of water, `at` metres after the start of its line. */
export interface LineFeature { at: number; node?: number; way?: number; angle?: number; width?: number; span?: number; water?: number[][]; level?: number; /** Height of the water over the rail, where the rail of the game is not at its real height. */ overRailM?: number }

/** Water below this height is a tidal cove, above it a pond or a river. */
const TIDAL_BELOW_M = 1
/** Vertical datum offset aligning north-161..163 Charles River sheets (y=6.383 m) with StationKit_boston-south_roads_water (y=5.142 m, B27). */
const CHARLES_BASIN_WATER_DROP_M = 1.2414
const AZIMUTH = 20.321733 * Math.PI / 180
/** The deck carries both tracks: metres to the left of the travelled one. */
const DECK = { left: 2.7, right: -6.9 }
const PIER_GAP_M = 28

/** Local x points west, z north. Dimensions other than span and road heading are estimates. */
export function buildLineStructure(id: string, d: number, feature: LineFeature, coast: boolean) {
  const m = new PartMesher()
  const land = coast ? coastLand : northLand, start = coast ? rail.junction : rail.toe
  if (feature.water) {
    const ring = feature.water.map(([x, z]): Point => [x, z]), root = m.build(id), level = feature.level!
    // Match FjordWaterPlane's water look on the Charles River basin ('sea' on this coastal leg)
    // so north-161..163 share identical body colour, murk, ripple, swell and flow uniforms with zero seam (B27).
    const charlesBasin = !coast && feature.at < 900 && level < TIDAL_BELOW_M
    const kind = level < TIDAL_BELOW_M ? 'sea' : 'still'
    // Stagger overlapping Charles River basin polygons by sub-cm offsets to prevent coplanar
    // z-fighting against sibling tiles, without setting 'laid' (which forces opaque = 1.0 and
    // creates a razor-sharp light-cyan rectangular seam against FjordWaterPlane at x=4679.5 m, B27).
    const slotNum = Number(id.split('-').pop() ?? 0) || 0
    const yOff = charlesBasin ? (slotNum % 3) * 0.004 : 0
    const waterY = feature.overRailM ?? level - land.altitude(start - d) - (charlesBasin ? CHARLES_BASIN_WATER_DROP_M : 0) + yOff
    root.add(waterMesh(pondGeometry(ring, waterY), kind, `${id}_water`))
    return root
  }
  if (feature.span) {
    const atD = (at: number) => coast ? rail.coastPosition(at) : rail.position('north', at)
    // Two contiguous three-span sections of the Grand Junction bridge.
    // The middle plate girder is shared by the two track beds.
    const south = feature.way === 150052475, north = feature.way === 1501638159
    const charles = south || north
    const origin = atD(d), n = charles ? 3 : Math.ceil(feature.span / PIER_GAP_M), c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH)
    const at = (k: number) => {
      const here = d + feature.span! * (0.5 - k / n), p = atD(here).sub(origin)
      return { d: here, x: p.x * c - p.z * s, y: p.y, z: p.x * s + p.z * c }
    }
    const middle = (DECK.left + DECK.right) / 2, width = DECK.left - DECK.right
    for (let k = 0; k < n; k++) {
      const a = at(k), b = at(k + 1), length = Math.hypot(b.x - a.x, b.z - a.z), u: Point = [(b.x - a.x) / length, (b.z - a.z) / length]
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
      const beside = (left: number): Point => [x + u[1] * left, z - u[0] * left]
      const [mx, mz] = beside(middle)
      m.box('paint', mx, y - 1.3, mz, u, length, .86, width, '#746f68')
      if (charles) {
        for (const left of [DECK.left - .1, middle, DECK.right + .1]) {
          const [gx, gz] = beside(left)
          m.box('paint', gx, y - 1.3, gz, u, length - .04, 2.45, .16, '#764d42')
          for (const h of [-1.29, 1.12]) m.box('paint', gx, y + h, gz, u, length - .02, .09, .44, '#93594a')
          const bays = Math.ceil(length / 2.6)
          for (let i = 0; i <= bays; i++) {
            const t = (i / bays - .5) * (length - .22)
            m.box('paint', gx + u[0] * t, y - 1.23, gz + u[1] * t, u, .1, 2.37, .35, '#603d36')
          }
        }
      } else for (const left of [DECK.left - .1, DECK.right + .1]) {
        const [gx, gz] = beside(left)
        m.box('paint', gx, y - 1.4, gz, u, length, 1.35, .24, '#525653')
        for (const h of [.48, .99]) m.box('paint', gx, y + h, gz, u, length, .06, .06, '#737975')
        const posts = Math.ceil(length / 2.4)
        for (let i = 0; i <= posts; i++) {
          const t = (i / posts - .5) * length
          m.box('paint', gx + u[0] * t, y - .1, gz + u[1] * t, u, .07, 1.1, .07, '#666a65')
        }
      }
      for (const [end, side] of k === n - 1 ? [[a, 1], [b, -1]] as const : [[a, 1]] as const) {
        if (south && end === b) continue // One river pier at the join, owned by the northern section.
        const abutment = end === b || (k === 0 && !north), from = start - end.d
        const foot = abutment ? -5.5 : land.ground(from, middle) - land.altitude(from) - 1
        const long = abutment ? 1.2 : 2, shift = abutment ? side * long / 2 : 0
        m.box('paint', end.x + u[1] * middle + u[0] * shift, end.y + foot, end.z - u[0] * middle + u[1] * shift, u, long, -1.3 - foot, width - (abutment ? 0 : 1.4), '#9a948a')
      }
    }
  } else if (feature.width) {
    const point = crossingPoint(feature.angle!), half = feature.width / 2
    // Keep the running surfaces exposed. Approach slabs drop to meet the street.
    for (const side of [-1, 1]) {
      const edge = (l: number, w: number, y: number): [number, number, number] => {
        const [x, z] = point(side * l, side * w)
        return [x, y, z]
      }
      for (const [a, b, low, high] of [[0, 5, -.035, -.035], [5, 24, -.035, -.14]]) {
        m.quad('paint', edge(a, -half, low), edge(a, half, low), edge(b, half, high), edge(b, -half, high), '#626364')
      }
    }
  }
  return m.build(id)
}
