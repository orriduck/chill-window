/** Rail heights of the open legs in the game, beside the real ground of tools/station-refs/openLegGround.json. */
export const STEP_M = 2_000
export const GROUND_FILE = 'tools/station-refs/openLegGround.json'
/** The middle error may be this large, and a little more where the line climbs: on a slope the map is not exact enough. */
const MIDDLE_M = 6, MIDDLE_PER_RISE = 0.02
/** A line that is not at the place of the map has no real ground here. */
const NOT_CHECKED = { 'innsbruck-hbf – salzburg-hbf': 'not checked: the map draws the way by Zell am See, the game goes by Rosenheim' }

export const HEIGHT_MODULES = [
  '/src/world/openStations.ts', '/src/world/GlobalRailNetwork.ts', '/src/ui/worldMapData.ts', '/src/world/WorldSpline.ts',
  '/src/world/boston/BostonService.ts', '/src/world/boston/portland/route.ts', '/src/world/boston/portland/geometry.ts', '/src/generated/lines/index.ts'
]

const middleOf = (list) => [...list].sort((a, b) => a - b)[list.length >> 1]
const metres = ([lon, lat], [x, y]) => 111_195 * Math.hypot(lat - y, (lon - x) * Math.cos((lat * Math.PI) / 180))

/** Places every 2 km of each open leg: the real position and the height of the rail that the game draws. */
export function gameHeights([{ OPEN_SECTIONS }, { GLOBAL_LEGS, getStationStopS }, { WORLD_LEG_WAYPOINTS }, { WorldSpline }, { SOUTH_S }, { PortlandRoute }, { portlandGeometry: rail }, { MEASURED_LINES }]) {
  const branch = (id, from, to, leg) => {
    const route = new PortlandRoute(), rows = []
    for (let d = from; d > to; d -= STEP_M) {
      route.distance = d
      route.leg = leg
      const { lat, lon } = route.place({ x: 0, z: 0 })
      rows.push({ lat, lon, rail: route.position(SOUTH_S - d, new WorldSpline(0).sampleLocal(0).pos.clone()).y })
    }
    return { id, rows }
  }
  return OPEN_SECTIONS.flatMap((section) => section.slice(1).flatMap((to, i) => {
    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === section[i]), id = `${section[i]} – ${to}`
    if (section[i] === 'boston-south') return branch(id, rail.toe, rail.end, 'north')
    if (section[i] === 'portland-me') return branch(id, rail.junction, rail.freeport, 'west')
    if (section[i] === 'freeport') return branch(id, rail.freeport, rail.brunswick, 'west')
    const way = WORLD_LEG_WAYPOINTS[leg.index], at = way.reduce((sum, p, k) => [...sum, k ? sum[k - 1] + metres(p, way[k - 1]) : 0], [])
    const line = MEASURED_LINES.find((l) => l.from === section[i] && l.to === to), tunnels = line?.profile?.tunnels ?? []
    const from = getStationStopS(leg.fromStationIndex + 1), count = Math.ceil(leg.lengthM / STEP_M)
    const rows = Array.from({ length: count + 1 }, (_, n) => {
      const along = (at.at(-1) * n) / count, k = Math.max(1, at.findIndex((m) => m >= along)), u = (along - at[k - 1]) / (at[k] - at[k - 1] || 1), past = (leg.lengthM * n) / count, s = from + past
      return {
        lon: way[k - 1][0] + (way[k][0] - way[k - 1][0]) * u, lat: way[k - 1][1] + (way[k][1] - way[k - 1][1]) * u,
        rail: new WorldSpline(s).sampleWorldPosition(s).y,
        tunnel: tunnels.some(([a, b]) => past > a + line.leadM - 300 && past < b + line.leadM + 300)
      }
    })
    return { id, rows }
  }))
}

/** The game may put the zero of its heights anywhere: only the shape counts. */
export function judgeHeights(legs, ground) {
  return legs.map(({ id, rows }) => {
    const real = ground[id], open = rows.map((row, i) => [row.rail, real?.[i]?.[2] ?? NaN]).filter((_, i) => !rows[i].tunnel)
    const off = open.map(([rail, land]) => rail - land), zero = middleOf(off), away = off.map((o) => Math.abs(o - zero))
    const spread = (list) => Math.max(...list) - Math.min(...list), railRiseM = spread(open.map((p) => p[0])), middleM = middleOf(away)
    const moved = rows.some((row, i) => !real?.[i] || metres([row.lon, row.lat], [real[i][1], real[i][0]]) > 60)
    return {
      id, places: open.length, railRiseM, groundRiseM: spread(open.map((p) => p[1])), middleM, worstM: Math.max(...away), note: NOT_CHECKED[id],
      fault: NOT_CHECKED[id] ? null : moved ? 'the line moved: run with --fetch' : middleM > MIDDLE_M + MIDDLE_PER_RISE * railRiseM ? 'the rail does not follow the real ground' : null
    }
  })
}
