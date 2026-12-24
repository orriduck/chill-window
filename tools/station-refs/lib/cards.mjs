import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_DIR, OSM_DIR, OUT_DIR, REFS_DIR } from './paths.mjs'

const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null)
const pct = (v) => (v == null ? '–' : `${v} %`)
const km2 = (m2) => (m2 / 1e6).toFixed(2)
const md = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
const link = (text, url) => (url ? `[${md(text)}](${url})` : md(text))
const fmt = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'))

function extent(local) {
  const pts = local.flat()
  const as = pts.map((p) => p[0])
  const ls = pts.map((p) => p[1])
  return { along: Math.max(...as) - Math.min(...as), across: Math.max(...ls) - Math.min(...ls) }
}

function committedKb(id) {
  const files = [join(OSM_DIR, `${id}.json`), join(OSM_DIR, `${id}.massing.json.gz`), join(MAP_DIR, `${id}.png`), join(REFS_DIR, `${id}.json`), join(OUT_DIR, `${id}.md`)]
  return Math.round(files.filter(existsSync).reduce((s, f) => s + statSync(f).size, 0) / 1024)
}

const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null)

export function mustShow(st, osm) {
  const out = []
  const sb = osm.station.building
  if (sb) {
    const e = extent(sb.local)
    const t = sb.tags
    out.push(
      `**Station building** (${sb.side} of the track, centre ${Math.round(sb.c[0])} m along): about ${Math.round(e.along)} m along the track × ${Math.round(e.across)} m deep, footprint ${fmt(sb.areaM2)} m², ` +
        `${t.height ? `${t.height} m high` : t['building:levels'] ? `${t['building:levels']} levels` : 'height not in OSM'}, ` +
        `roof ${t['roof:shape'] ?? 'shape not in OSM (take it from photos)'}${t['roof:colour'] ? `, roof colour ${t['roof:colour']}` : ''}${t['building:colour'] ? `, walls ${t['building:colour']}` : ''}${t['building:material'] ? ` ${t['building:material']}` : ''}.`
    )
  } else {
    out.push('**Station building**: not mapped in OSM; take the form from photos and satellite views.')
  }
  const pl = osm.station.platforms
  const covered = pl.filter((p) => p.covered === 'yes' || p.shelter === 'yes').length
  const can = osm.station.canopies
  const canShapes = [...new Set(can.map((c) => c.rs).filter(Boolean))]
  out.push(
    `**Platforms and canopies**: ${pl.length} platform features within 800 m (${covered} tagged covered or sheltered), ${can.length} roof or canopy outlines within 600 m` +
      `${canShapes.length ? ` (roof shapes: ${canShapes.join(', ')})` : ''}. In game the platform is on the ${st.platformSide}.`
  )
  const row = osm.buildings.filter((b) => b.distM <= 150 && b.id !== sb?.id)
  const sides = ['left', 'right'].map((side) => {
    const list = row.filter((b) => b.side === side)
    const types = {}
    for (const b of list) types[b.b] = (types[b.b] ?? 0) + 1
    const topTypes = Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k)
    return `${side}: ${list.length} buildings, median ${median(list.map((b) => b.hEst)) ?? '–'} m (${topTypes.join(', ') || 'none'})`
  })
  out.push(`**First row (within 150 m)**: ${sides.join('; ')}.`)
  const roads = osm.roads.filter((r) => ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(r.cls) && r.local.some(([a, l]) => Math.hypot(a, l) < 600))
  const names = [...new Set(roads.map((r) => r.n).filter(Boolean))].slice(0, 5)
  const dens = osm.summary.roadDensityKmPerKm2
  out.push(
    `**Road pattern**: ${dens} km of road per km² (${dens > 18 ? 'dense urban grid' : dens > 8 ? 'town streets' : 'sparse, rural'}); main roads near the station: ${names.join(', ') || 'none mapped within 600 m'}.`
  )
  const lm = osm.landmarks.filter((l) => l.wd).slice(0, 4)
  if (lm.length) out.push(`**Landmarks**: ${lm.map((l) => `${md(l.n)} (${l.kind}, ${l.distM} m)`).join('; ')}.`)
  const water = [...new Set(osm.water.map((w) => w.n).filter(Boolean))].slice(0, 3)
  if (water.length) out.push(`**Water**: ${water.join(', ')}.`)
  const r = osm.rings
  if (r) {
    const far = r.skyline.far
    const near = r.skyline.near
    const peeks = far.map((v, k) => (v != null && (near[k] == null || v > near[k]) ? k * 2 : null)).filter((v) => v != null)
    out.push(
      `**Far ring (2–5 km)**: ${pct(r.rings.C.visibleFromTrackPct)} of its buildings are seen from the track (${r.farTiles.visibleTiles} of ${r.farTiles.count} tiles); ` +
        `${peeks.length ? `the far skyline rises above the near one in ${peeks.length} of 180 bearings` : 'the near ring hides the far skyline'}. Put the rest in a horizon band.`
    )
    const D = r.D
    if (D) {
      const marks = D.landmarks.filter((l) => l.wd || l.kind === 'peak' || (l.hEst > 0)).slice(0, 4)
      const terr = r.skyline.terrain ?? []
      let tk = -1
      terr.forEach((v, k) => {
        if (v != null && (tk < 0 || v > terr[tk])) tk = k
      })
      out.push(
        `**Horizon (5–10 km)**: ${D.summary.tallSeenFromTrack} of ${D.summary.tallBuildings} buildings of 40 m and taller are seen from the track` +
          `${marks.length ? `; landmarks ${marks.map((l) => `${md(l.n ?? l.kind)} (${l.bearingDeg}°, ${(l.distM / 1000).toFixed(1)} km)`).join(', ')}` : ''}` +
          `${tk >= 0 && terr[tk] > 0.5 ? `; highest terrain silhouette ${terr[tk]}° at bearing ${tk * 2}°` : '; flat horizon'}. This ring is the horizon band's content.`
      )
    }
  }
  return out
}

function photoTable(refs) {
  if (!refs.photos.length) return '_No open-licence Commons photos found._\n'
  const order = ['exterior', 'platform', 'interior', 'street', 'aerial', 'skyline', 'landmark', 'area', 'rolling-stock']
  const rows = [...refs.photos].sort((a, b) => order.indexOf(a.shows) - order.indexOf(b.shows))
  return (
    '| Shows (auto) | Photo | Licence | Author | Date | Distance |\n| --- | --- | --- | --- | --- | --- |\n' +
    rows.map((p) => `| ${p.shows} | ${link(p.title, p.page)} | ${md(p.licence)} | ${md(p.author)} | ${p.captured ?? '–'} | ${p.distM != null ? `${p.distM} m` : '–'} |`).join('\n') +
    '\n'
  )
}

function streetTable(refs) {
  const rows = []
  for (const [src, items] of Object.entries(refs.street)) {
    for (const it of items) rows.push(`| ${src} | ${link(it.id.slice(0, 8), it.viewer)} | ${md(it.licence)} | ${it.captured ?? '–'} | ${it.azimuthDeg ?? '–'} | ${it.pano ? 'yes' : '–'} | ${it.distM != null ? `${it.distM} m` : '–'} |`)
  }
  for (const s of refs.manual?.street ?? []) rows.push(`| ${md(s.source)} | ${link(s.title ?? 'view', s.url)} | ${md(s.licence)} | ${s.captured ?? '–'} | – | – | ${md(s.shows)} |`)
  if (!rows.length) return '_No open street-level imagery found near the station._\n'
  return '| Source | Image | Licence | Date | Heading | 360° | Distance / shows |\n| --- | --- | --- | --- | --- | --- | --- |\n' + rows.join('\n') + '\n'
}

function threeDTable(refs) {
  const rows = refs.threeD.openData.map((d) => `| open data | ${link(d.name, d.url)} | ${md(d.licence)} | ${md(d.lod)} | ${md(d.use)} |`)
  for (const m of refs.threeD.sketchfab) rows.push(`| Sketchfab ${m.kind} | ${link(m.name, m.url)} | ${md(m.licence)} | ${m.published ?? '–'} | reference only unless the licence is CC |`)
  for (const s of [...(refs.manual?.threeD ?? []), ...(refs.manual?.splats ?? [])])
    rows.push(`| ${md(s.kind ?? s.source)} | ${link(s.title, s.url)} | ${md(s.licence)} | ${s.captured ?? '–'} | ${md(s.shows)} |`)
  return '| Kind | Source | Licence | LOD / date | Use |\n| --- | --- | --- | --- | --- |\n' + rows.join('\n') + '\n'
}

function videoTable(refs) {
  const v = [...(refs.videos ?? []), ...(refs.manual?.videos ?? [])]
  if (!v.length) return `_No video found. Search: ${link('cab ride', refs.links.youtubeCabRide)}, ${link('walking tour', refs.links.youtubeWalk)}, ${link('drone', refs.links.youtubeDrone)}._\n`
  const ts = (x) => (x.timestamps ?? []).map((t) => `${t.url ? link(t.t, t.url) : t.t} ${md(t.shows)}`).join('; ') || md(x.shows) || '–'
  return (
    '| Kind | Video | Station timestamps | Length | Licence | Published |\n| --- | --- | --- | --- | --- | --- |\n' +
    v.map((x) => `| ${md(x.kind)} | ${link(x.title, x.url)} | ${ts(x)} | ${x.length ?? '–'} | ${md(x.licence)} | ${md(x.published ?? x.captured ?? '–')} |`).join('\n') +
    '\n_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._\n'
  )
}

function ringTable(r) {
  const c = r.cost
  const row = (k, label, tris, dc) =>
    `| ${label} | ${fmt(r.rings[k].buildings)} | ${km2(r.rings[k].footprintM2)} | ${pct(r.rings[k].heightTaggedPct)} | ${pct(r.rings[k].visibleFromTrackPct)} | ${fmt(tris)} | ${dc} |`
  return [
    '| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    row('A', 'A 0–0.5 km detail', c.triangles.A, c.drawCalls.A),
    row('B', 'B 0.5–2 km massing', c.triangles.B, c.drawCalls.B),
    row('C', 'C 2–5 km tiles (seen tiles only)', c.triangles.CVisibleOnly, c.drawCalls.C),
    ...(r.rings.D ? [row('D', `D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band)`, c.triangles.DVisibleOnly, c.drawCalls.D)] : []),
    `| **Total** | | | | | **${fmt(c.total.triangles)}** (${c.total.trianglesPctOfHeadroom} % of the ${fmt(c.triangleHeadroom)} headroom) | **${c.total.drawCalls}** (${c.total.drawCallsPctOfBudget} % of ${c.budget.drawCalls}) |`
  ].join('\n')
}

export function card(st, osm, refs) {
  const s = osm.summary
  const L = []
  L.push(`# ${String(st.number).padStart(3, '0')} · ${st.name}${st.localName && st.localName !== st.name ? ` (${st.localName})` : ''}`)
  L.push('')
  L.push(
    `${st.country} · region \`${st.region}\` · tier ${st.tier} · style \`${st.stationStyle}\` · platform ${st.platformSide} in game · travel bearing ${osm.frame.travelBearingDeg}° (${osm.frame.axisSource.split(',')[0]})`
  )
  L.push('')
  const res = osm.resolved
  L.push(
    `OSM station: ${res.osm ? link(`${res.osmName ?? st.name} (${res.osm})`, `https://www.openstreetmap.org/${res.osm}`) : 'not found'} at ${res.snap ? res.snap.from.join(', ') : `${res.lat}, ${res.lon}`}; ${res.method}, ${res.offsetFromTableM} m from the route-table point.${res.snap ? ` The stop sits on the ${st.id === 'providence' ? 'covered Amtrak platform track' : 'nearest open-air track'}, ${Math.abs(res.snap.leftM)} m to the ${res.snap.leftM > 0 ? 'left' : 'right'} (${res.snap.track}).` : ''}` +
      ` Views: ${link('OSM', refs?.links?.osm ?? `https://www.openstreetmap.org/#map=16/${res.lat}/${res.lon}`)}` +
      (refs ? `, ${link('Google Earth 3D', refs.links.googleEarth3d)}, ${link('Overture', refs.links.overture)}, ${link('Mapillary', refs.links.mapillary)}, ${link('Commons map', refs.links.commonsMap)}` : '')
  )
  L.push('')
  L.push(`![2 km OSM map of ${md(st.name)}](maps/${st.id}.png)`)
  L.push('')
  L.push('_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._')
  L.push('')
  L.push('## What the scene must show')
  L.push('')
  for (const m of mustShow(st, osm)) L.push(`- ${m}`)
  L.push('')
  L.push('## OSM summary (0–2 km)')
  L.push('')
  L.push('| Measure | Value |\n| --- | --- |')
  L.push(`| Buildings (within 500 m) | ${fmt(s.buildingCount)} (${fmt(s.buildingsWithin500m)}) |`)
  L.push(`| Building cover | ${pct(s.buildingCoverPct)} |`)
  L.push(`| Height or levels tagged | ${pct(s.withHeightOrLevelsPct)} (median ${s.medianLevels ?? '–'} levels, median ${s.medianHeightM ?? '–'} m, max ${s.maxHeightM ?? '–'} m) |`)
  L.push(`| Height spread | ${s.heightHistogram.map((h) => `${h.range}: ${h.count}`).join(', ')} |`)
  L.push(`| Roof shapes (${pct(s.roofShapeTaggedPct)} tagged) | ${s.roofShapes.map((r) => `${r.value} ${r.pct} %`).join(', ') || '–'} |`)
  L.push(`| Building types | ${s.buildingTypes.map((r) => `${r.value} ${r.pct} %`).join(', ') || '–'} |`)
  L.push(`| Materials / colours | ${[...s.materials, ...s.colours].map((r) => `${r.value} (${r.count})`).join(', ') || '–'} |`)
  L.push(`| Roads | ${s.roadKm} km, ${s.roadDensityKmPerKm2} km/km² (main roads ${s.majorRoadDensityKmPerKm2} km/km²) |`)
  L.push(`| Rail | ${Object.entries(s.railKmByKind).slice(0, 5).map(([k, v]) => `${k} ${v} km`).join(', ') || '–'} |`)
  L.push(`| Land use | ${Object.entries(s.landuseMixPct).slice(0, 7).map(([k, v]) => `${k} ${v} %`).join(', ')} |`)
  L.push(`| Platforms / canopies / landmarks | ${s.platformCount} / ${s.canopyCount} / ${s.landmarkCount} |`)
  L.push('')
  if (osm.rings) {
    L.push(`## Rings to ${osm.rings.D ? 10 : 5} km: size, visibility and cost`)
    L.push('')
    L.push(ringTable(osm.rings))
    L.push('')
    L.push(`_Visibility: ${osm.rings.method}. Viewpoints at ${osm.rings.viewpoints.map((v) => v.along).join(', ')} m along the track${osm.rings.skippedViewpoints?.length ? ` (no surface track at ${osm.rings.skippedViewpoints.join(', ')} m)` : ''}. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._`)
    L.push('')
    if (osm.rings.D) {
      const D = osm.rings.D
      L.push(`Ring D (5–10 km): ${D.summary.majorRoadKm} km of main road and ${D.summary.railKm} km of main line within 10 km; land use ${Object.entries(D.summary.landuseMixPct).slice(0, 5).map(([k, v]) => `${k} ${v} %`).join(', ')}.`)
      L.push('')
    }
    const fl = osm.rings.farLandmarks.slice(0, 6)
    if (fl.length) L.push(`Far landmarks: ${fl.map((l) => `${md(l.n ?? l.kind)} (${l.kind}, ${(l.distM / 1000).toFixed(1)} km)`).join('; ')}.`)
    L.push('')
  }
  L.push('## Gaps in OSM')
  L.push('')
  for (const g of s.gaps.length ? s.gaps : ['None flagged.']) L.push(`- ${g}`)
  L.push('')
  L.push('## References')
  L.push('')
  if (refs) {
    const ss = refs.sourceStatus
    L.push(`Collected ${refs.generated}. Sources: ${Object.entries(ss).map(([k, v]) => `${k} ${v.status}${v.count != null ? ` (${v.count})` : ''}`).join(', ')}. Links only; nothing is copied into the repo.`)
    L.push('')
    if (refs.wikidata) L.push(`Wikidata ${link(refs.wikidata.qid, refs.wikidata.url)}${refs.wikidata.enwiki ? `, ${link('Wikipedia', refs.wikidata.enwiki)}` : ''}${refs.wikidata.inception ? `, opened ${refs.wikidata.inception}` : ''}.`)
    L.push('')
    L.push('### Photos (Wikimedia Commons)\n')
    L.push(photoTable(refs))
    L.push('### Street level\n')
    L.push(streetTable(refs))
    L.push('### Videos\n')
    L.push(videoTable(refs))
    L.push('### 3D data, photogrammetry and splats\n')
    L.push(threeDTable(refs))
    if (refs.manual?.notes) L.push(`\n${refs.manual.notes}\n`)
  } else {
    L.push('Visual references not collected yet: `npm run refs:stations -- visual --only ' + st.id + '`. See [COLLECTING.md](COLLECTING.md).')
    L.push('')
  }
  L.push('---')
  L.push(`Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data ${osm.osmDataTimestamp ?? osm.fetched}). Terrain: AWS Terrain Tiles. Data: [osm/${st.id}.json](osm/${st.id}.json), [ring B massing](osm/${st.id}.massing.json.gz).`)
  return L.join('\n') + '\n'
}

function sizeLine(manifest) {
  const kb = manifest.stations.map((st) => committedKb(st.id)).filter((v) => v > 0).sort((a, b) => a - b)
  if (!kb.length) return ''
  const total = kb.reduce((a, b) => a + b, 0)
  return `Committed size per station (OSM JSON + ring B massing + map + refs + card): median ${kb[Math.floor(kb.length / 2)]} KB, max ${kb[kb.length - 1]} KB, total ${(total / 1024).toFixed(1)} MB over ${kb.length} stations.`
}

export function writeCards(manifest) {
  let n = 0
  const rows = []
  for (const st of manifest.stations) {
    const osm = read(join(OSM_DIR, `${st.id}.json`))
    const refs = read(join(REFS_DIR, `${st.id}.json`))
    if (!osm) {
      rows.push(`| ${st.number} | ${st.name} | ${st.region} | – | – | – | – | – | – | – | OSM not fetched |`)
      continue
    }
    writeFileSync(join(OUT_DIR, `${st.id}.md`), card(st, osm, refs))
    n++
    const r = osm.rings
    rows.push(
      `| ${st.number} | [${md(st.name)}](${st.id}.md) | ${st.region} | ${fmt(osm.summary.buildingCount)} | ${pct(osm.summary.withHeightOrLevelsPct)} | ${r ? `${fmt(r.rings.A.buildings)} / ${fmt(r.rings.B.buildings)} / ${fmt(r.rings.C.buildings)} / ${r.rings.D ? fmt(r.rings.D.buildings) : '–'}` : '–'} | ${r ? pct(r.rings.C.visibleFromTrackPct) : '–'} | ${r ? fmt(r.cost.total.triangles) : '–'} | ${r ? r.cost.total.drawCalls : '–'} | ${committedKb(st.id)} | ${osm.summary.gaps.length}${refs ? ' · refs' : ''}${st.pilot ? ' · pilot' : ''} |`
    )
  }
  const idx = [
    '# Station reference index',
    '',
    'Generated by `npm run refs:stations -- cards`. One row per station; see [README.md](README.md) for the pipeline.',
    '',
    '| # | Station | Region | Buildings 0–2 km | Height tagged | Rings A / B / C / D | C seen | Triangles (est.) | Draw calls (est.) | Committed KB | Gaps |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    sizeLine(manifest),
    '',
    'Map data © OpenStreetMap contributors, ODbL 1.0.',
    ''
  ]
  writeFileSync(join(OUT_DIR, 'INDEX.md'), idx.join('\n'))
  return n
}
