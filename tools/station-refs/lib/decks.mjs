// Mapped outlines of wide road bridges (OSM man_made=bridge), for a deck that a strip along the road centre line cannot draw.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { alignDistrict, districtIds } from './districts.mjs'
import { makeFrame } from './geo.mjs'
import { ATTRIBUTION, overpass } from './osm.mjs'

const file = (id, osmDir) => join(osmDir, `${id}.decks.json`)

const flat = (points) => points.flatMap(([a, l]) => [Math.round(a * 10), Math.round(l * 10)])

/** Kit fields of the mapped decks of a station: outlines, and the towers of a cable-stayed bridge. */
export function deckFields(id, osmDir) {
  if (!existsSync(file(id, osmDir))) return {}
  const { decks, stays } = JSON.parse(readFileSync(file(id, osmDir), 'utf8'))
  return {
    decks: decks.map((d) => flat(d.local)),
    ...(stays ? { stays: { aboveM: stays.aboveM, cables: stays.cables, reachM: stays.reachM, towers: flat(stays.rows.flat()) } } : {})
  }
}

/** Fetches the named bridge outlines, keeps them beside the station card and puts them into the kit. No other kit row changes. */
export async function writeDecks(st, ways, osmDir, kitDir) {
  const card = JSON.parse(readFileSync(join(osmDir, `${st.id}.json`), 'utf8'))
  if (districtIds.includes(st.id)) alignDistrict(card, null)
  const { origin, travelBearingDeg } = card.frame
  const frame = makeFrame(origin[0], origin[1], travelBearingDeg)
  const { json } = await overpass(`[out:json][timeout:60];way(id:${ways.join(',')});out tags geom;`, st.country)
  const decks = ways.map((id) => {
    const way = json.elements.find((w) => String(w.id) === String(id))
    if (way?.tags?.man_made !== 'bridge') throw new Error(`way/${id} is no man_made=bridge outline`)
    const local = way.geometry.map((p) => frame.toTrack(p.lat, p.lon).map((v) => Math.round(v * 10) / 10))
    return { id: `way/${id}`, ...(way.tags.name ? { name: way.tags.name } : {}), layer: Number(way.tags.layer ?? 1), local: local.slice(0, -1) }
  })
  // The towers are measured by hand: a new fetch keeps them.
  const { stays } = existsSync(file(st.id, osmDir)) ? JSON.parse(readFileSync(file(st.id, osmDir), 'utf8')) : {}
  writeFileSync(file(st.id, osmDir), JSON.stringify({ id: st.id, ...ATTRIBUTION, frame: { origin, travelBearingDeg }, decks, stays }, null, 1) + '\n')
  const out = join(kitDir, `${st.id}.json`)
  writeFileSync(out, JSON.stringify({ ...JSON.parse(readFileSync(out, 'utf8')), ...deckFields(st.id, osmDir) }) + '\n')
  return { id: st.id, decks: decks.map((d) => d.id) }
}
