import { PartMesher, type Point } from './stationParts'
import { crossingPoint, portlandGeometry as rail } from './geometry'
import { pondGeometry, waterMesh } from '../../water/waterMaterial'
import type features from './coastFeatures.json'

/** Water below this height is a tidal cove, above it a pond. */
const TIDAL_BELOW_M = 7

/** Local x points west, z north. Dimensions other than span and road heading are estimates. */
export function buildCoastStructure(id: string, d: number, feature: typeof features[number]) {
  const m = new PartMesher(), clear: number[][] = []
  if (feature.water) {
    const ring = feature.water.map(([x, z]): Point => [x, z]), root = m.build(id)
    root.add(waterMesh(pondGeometry(ring, feature.level - rail.altitude(d)), feature.level < TIDAL_BELOW_M ? 'sea' : 'still', `${id}_water`))
    clear.push(ring.flat())
    return { root, clear }
  }
  if (feature.span) {
    const a = rail.coastPosition(d + feature.span / 2), b = rail.coastPosition(d - feature.span / 2)
    const delta = b.sub(a), angle = Math.atan2(delta.z, delta.x) + 20.321733 * Math.PI / 180
    const u: Point = [Math.cos(angle), Math.sin(angle)]
    m.box('paint', 0, -1.3, 0, u, feature.span, .86, 5.4, '#746f68')
    for (const side of [-1, 1]) {
      const x = u[1] * side * 2.6, z = -u[0] * side * 2.6
      m.box('paint', x, -1.4, z, u, feature.span, 1.35, .24, '#525653')
      for (const y of [.48, .99]) m.box('paint', x, y, z, u, feature.span, .06, .06, '#737975')
      const n = Math.ceil(feature.span / 2.4)
      for (let k = 0; k <= n; k++) {
        const t = (k / n - .5) * feature.span
        m.box('paint', x + u[0] * t, -.1, z + u[1] * t, u, .07, 1.1, .07, '#666a65')
      }
    }
  } else if (feature.width) {
    const at = crossingPoint(feature.angle), half = feature.width / 2
    // Keep the running surfaces exposed. Approach slabs drop to meet the street.
    for (const side of [-1, 1]) {
      const edge = (l: number, w: number, y: number): [number, number, number] => {
        const [x, z] = at(side * l, side * w)
        return [x, y, z]
      }
      for (const [a, b, low, high] of [[0, 5, -.035, -.035], [5, 24, -.035, -.14]]) {
        m.quad('paint', edge(a, -half, low), edge(a, half, low), edge(b, half, high), edge(b, -half, high), '#626364')
      }
    }
  }
  return { root: m.build(id), clear }
}
