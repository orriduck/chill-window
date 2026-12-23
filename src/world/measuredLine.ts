/** Survey data of one open line, from `from` to `to` (tools/station-refs/lines/<id>.json). Distances count from the stop or the fold of `from`. */
export interface MeasuredLine {
  id: string
  from: string
  to: string
  /** Side with the open view, seen from the train: -1 left, 1 right, 0 none. */
  openSide: -1 | 1 | 0
  /** Distance past the fold minus surveyed distance. */
  leadM: number
  profile?: {
    sharedM: number
    partM: number
    releaseM: readonly [number, number]
    lowM: number
    cm: readonly number[]
    tunnels: readonly (readonly [number, number])[]
    bridges: readonly (readonly [number, number])[]
  }
  scape?: {
    startM: number
    stepM: number
    unitM: number
    offsets: readonly number[]
    heights: string
    cover: string
    /** [from, to, level over the rail at the stop]: where the water plane shows a lake. It would flood lower land outside. */
    lakes: readonly (readonly [number, number, number])[]
  }
  towns?: () => Promise<TownData>
}

export interface TownData {
  firstM: number
  alongM: number
  sideM: number
  sizeM: number
  heightM: number
  count: number
  data: string
}
