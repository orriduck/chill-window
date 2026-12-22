// Only the four outer terminal tracks fit beside the six-track playable yard.
// Keep the short buffer ways and the two approach branches for kitTrackGraph.
const railIds = new Set([
  27112679, 50117515, 50117526, 321773616, 321807297, 321807301, 749953338,
  947132364, 947132365, 947132366, 947132367, 1205904890, 1205904891, 1205904892, 1207301038
])

// The card omits road IDs. Match BOTH endpoints in aligned decimetres.
// The hero owns the decks, ramps and rooftop aisles. Do not draw them again at grade.
const elevated = [
  [-3814,166,-2893,132], [-2893,132,-1976,143], [-2775,1422,-2405,491],
  [-2610,2053,-1976,143], [-1948,243,-2499,2057], [-1976,143,-1219,140],
  [-1269,204,-1948,243], [-1976,143,-662,-601], [-781,289,-1948,243],
  [-624,-423,-626,90], [-411,91,-419,-423], [18,95,19,-422], [19,-422,18,95],
  [-80,95,-781,289], [-185,-423,-179,94], [-662,-601,19,-422], [-179,94,-311,292],
  [451,-71,402,78], [19,-422,18,95] // the loop and its cross aisle share both endpoints
]

export function southStation(card, shift) {
  const pending = elevated.map(row => row.join(','))
  card.roads = card.roads.filter(r => {
    if (r.tunnel || !['motorway_link', 'service'].includes(r.cls)) return true
    const key = [...shift(r.local[0]), ...shift(r.local.at(-1))].map(v => Math.round(v * 10)).join(',')
    const index = pending.indexOf(key)
    if (index === -1) return true
    pending.splice(index, 1)
    return false
  })
  card.rails = card.rails.filter(r => railIds.has(Number(r.id.split('/')[1])))
  if (pending.length || card.rails.length !== railIds.size) throw new Error('Review South Station decks and terminal ways against the refreshed card')
  for (const r of card.rails) r.local = r.local.map(shift)
  // The hero carries two elevated volumes and the lidar-stepped Postal Annex.
  card.buildings = card.buildings.filter(b => !['relation/19995843', 'way/1253315804', 'way/29621359'].includes(b.id))
}
