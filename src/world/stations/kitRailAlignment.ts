/** Source centre-line cross sections paired with the existing running line.
 * Source branching and side order stay intact; the running spline never moves.
 * Rows are [source along, source left, game along from the station]. */
export type KitRailGuide = readonly (readonly [number, number, number])[]
import { stationSourceMapping } from './kitSourceMapping'

export function alignKitRailPoint(a: number, l: number, guide: KitRailGuide, line: (s: number) => { x: number; z: number; lx: number; lz: number }): { x: number; z: number } | null {
  return guide.length>1 ? stationSourceMapping(guide,line).fromSource(a,l) : null
}
