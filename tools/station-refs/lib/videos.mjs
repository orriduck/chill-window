import { cachePath, readCache, writeCache } from './http.mjs'
import { cityOf } from './visual.mjs'

// YouTube has no keyless API: read the public search and watch pages once per query (cached),
// keep links, titles, lengths and chapter marks only. Nothing is downloaded.
const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function page(kind, key, url) {
  const path = cachePath(kind, key, 'json')
  const hit = readCache(path)
  if (hit) return hit
  await sleep(2500)
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const html = await res.text()
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s)
  const data = m ? JSON.parse(m[1]) : null
  writeCache(path, data)
  return data
}

function collect(o, key, out = []) {
  if (Array.isArray(o)) for (const x of o) collect(x, key, out)
  else if (o && typeof o === 'object') {
    if (o[key]) out.push(o[key])
    for (const v of Object.values(o)) collect(v, key, out)
  }
  return out
}

const text = (t) => t?.simpleText ?? t?.runs?.map((r) => r.text).join('') ?? ''
const toSec = (s) => (s ? s.split(':').reduce((a, v) => a * 60 + Number(v), 0) : 0)
const fmt = (sec) => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`
}

export function videoKind(title) {
  if (/cab ?ride|cab ?view|f(ü|ue)hrerstand|driver'?s (eye )?view|前面展望|驾驶室|司机室|cabine de conduite|кабин/i.test(title)) return 'cab-ride'
  if (/drone|aerial|dji|from above|航拍|空撮/i.test(title)) return 'drone'
  if (/walk|walking|tour|散歩|步行|漫步/i.test(title)) return 'walking'
  return null
}

/** Timestamps for the station: chapter marks naming it, else start or end of a cab ride by title order. */
export function stationTimestamps(v, tokens) {
  const hits = (v.chapters ?? []).filter((c) => tokens.some((t) => c.title.toLowerCase().includes(t)))
  if (hits.length) return hits.slice(0, 3).map((c) => ({ t: fmt(c.startSec), shows: `chapter: ${c.title}`, source: 'chapter' }))
  if (v.kind !== 'cab-ride') return [{ t: '0:00', shows: 'whole video (no chapter names the station)', source: 'none' }]
  const title = v.title.toLowerCase()
  const pos = Math.min(...tokens.map((t) => title.indexOf(t)).filter((i) => i >= 0))
  const arrow = title.search(/→|->|–| - | to |nach/)
  if (arrow < 0 || !Number.isFinite(pos)) return [{ t: '0:00', shows: 'station position in the video not known', source: 'none' }]
  return pos < arrow
    ? [{ t: '0:00', shows: 'departure: platform, station throat and first kilometres (inferred from the title)', source: 'title' }]
    : [{ t: fmt(Math.max(0, v.lengthSec - 300)), shows: 'arrival: last 5 minutes into the station (inferred from the title)', source: 'title' }]
}

export async function findVideos(st, osm) {
  const city = cityOf(st)
  const name = osm?.resolved?.osmNameEn ?? st.name
  const tokens = [...new Set([city, ...st.name.split(/[\s/]+/), osm?.resolved?.osmName, st.localName?.replace(/[駅站]$/u, '')].filter((t) => t && t.length >= 2).map((t) => t.toLowerCase()))].filter(
    (t) => !['hb', 'station', 'hbf', 'central', 'north', 'south', 'east', 'west'].includes(t)
  )
  const queries = [`${name} cab ride`, `${city} station walking tour`, `${name} drone`]
  const next = st.nextStationId?.split('-')[0]
  if (next) queries.push(`${city} ${next} cab ride`)
  queries.push(`${city} skyline drone 4K`)
  const seen = new Map()
  for (const q of queries) {
    const data = await page('youtube-search', q, `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`)
    for (const v of collect(data, 'videoRenderer').slice(0, 20)) {
      const title = text(v.title)
      const kind = videoKind(title)
      if (!kind || seen.has(v.videoId)) continue
      if (!tokens.some((t) => title.toLowerCase().includes(t))) continue
      seen.set(v.videoId, { id: v.videoId, title, kind, length: text(v.lengthText), lengthSec: toSec(text(v.lengthText)), published: text(v.publishedTimeText), channel: text(v.ownerText) })
    }
  }
  const neighbours = [st.prevStationId, st.nextStationId].filter(Boolean).map((id) => id.split('-')[0])
  const onRoute = (v) => (neighbours.some((n) => v.title.toLowerCase().includes(n)) ? 0 : 1)
  const picked = []
  for (const kind of ['cab-ride', 'walking', 'drone']) {
    for (const v of [...seen.values()].filter((x) => x.kind === kind).sort((a, b) => onRoute(a) - onRoute(b)).slice(0, 2)) {
      const watch = await page('youtube-watch', v.id, `https://www.youtube.com/watch?v=${v.id}`)
      v.chapters = collect(watch, 'chapterRenderer').map((c) => ({ title: text(c.title), startSec: Math.round(c.timeRangeStartMillis / 1000) }))
      picked.push({
        kind,
        title: v.title,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        channel: v.channel,
        length: v.length,
        published: v.published,
        licence: 'YouTube standard licence (link only)',
        onRoute: onRoute(v) === 0 || undefined,
        timestamps: stationTimestamps(v, tokens).map((t) => ({ ...t, url: `https://www.youtube.com/watch?v=${v.id}&t=${toSec(t.t)}s` }))
      })
    }
  }
  return { status: picked.length ? 'ok' : 'empty', count: picked.length, queries, videos: picked }
}
