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
  // The OSM card is centred in Chinatown. Follow the curb into the terminal frame.
  for (const lot of card.parking ?? []) lot.local = lot.local.map(ring => ring.map(shift))
  for (const walk of card.footways ?? []) walk.local = walk.local.map(shift)
  const pending = elevated.map(row => row.join(','))
  card.roads = card.roads.filter(r => {
    if (r.tunnel || !['motorway_link', 'service'].includes(r.cls)) return true
    const key = [...shift(r.local[0]), ...shift(r.local.at(-1))].map(v => Math.round(v * 10)).join(',')
    const index = pending.indexOf(key)
    if (index === -1) return true
    pending.splice(index, 1)
    return false
  })
  if (pending.length) throw new Error('Review South Station decks against the refreshed card')
  // The hero carries two elevated volumes and the lidar-stepped Postal Annex.
  card.buildings = card.buildings.filter(b => !['relation/19995843', 'way/1253315804', 'way/29621359'].includes(b.id))
}
