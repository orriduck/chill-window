import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cachedJson } from './http.mjs'
import { ROOT } from './paths.mjs'

const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const OPEN_LICENCE = /^(cc|public domain|pd|cc0|gfdl|attribution|copyrighted free use|no restrictions|ogl|fal)/i
export const TRAIN_REFS_DIR = join(ROOT, 'docs/landscape/train/refs')

const qs = (o) => new URLSearchParams({ format: 'json', formatversion: '2', ...o }).toString()
const stripHtml = (s) => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()

async function categoryFiles(cat) {
  const r = await cachedJson('commons', `train-cm-${cat}`, `${COMMONS}?${qs({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmtype: 'file', cmlimit: '500' })}`)
  return (r.json?.query?.categorymembers ?? []).map((m) => m.title).filter((t) => /\.(jpe?g|png|webp)$/i.test(t))
}

async function imageInfo(titles) {
  const out = []
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50)
    const r = await cachedJson(
      'commons',
      `train-ii-${batch.join('|')}`,
      `${COMMONS}?${qs({ action: 'query', titles: batch.join('|'), prop: 'imageinfo', iiprop: 'extmetadata|url|size', iiurlwidth: '1280', iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|ImageDescription' })}`
    )
    for (const p of r.json?.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (!ii) continue
      const md = ii.extmetadata ?? {}
      const licence = stripHtml(md.LicenseShortName?.value)
      out.push({
        title: p.title,
        page: ii.descriptionurl,
        image: ii.thumburl ?? ii.url,
        width: ii.width,
        height: ii.height,
        licence,
        licenceUrl: md.LicenseUrl?.value,
        open: OPEN_LICENCE.test(licence),
        author: stripHtml(md.Artist?.value).slice(0, 80),
        captured: stripHtml(md.DateTimeOriginal?.value).slice(0, 10) || undefined,
        description: stripHtml(md.ImageDescription?.value).slice(0, 160) || undefined
      })
    }
  }
  return out
}

/**
 * Train reference photos (train-acceptance skill). `manual.json` names the Commons categories of the train type and,
 * per fixed shot, the picked files. Writes `candidates.json` (every open-licence file in the categories) and
 * `refs.json` (the picks with page, licence and author) for `npm run score:landscape -- --train`.
 */
export async function collectTrainRefs() {
  const manualPath = join(TRAIN_REFS_DIR, 'manual.json')
  if (!existsSync(manualPath)) throw new Error(`missing ${manualPath}`)
  const manual = JSON.parse(readFileSync(manualPath, 'utf8'))
  const titles = new Set()
  for (const cat of manual.categories ?? []) for (const t of await categoryFiles(cat)) titles.add(t)
  for (const picks of Object.values(manual.shots ?? {})) for (const t of picks) titles.add(t.startsWith('File:') ? t : `File:${t}`)
  const info = await imageInfo([...titles])
  const byTitle = new Map(info.map((x) => [x.title, x]))
  mkdirSync(TRAIN_REFS_DIR, { recursive: true })
  writeFileSync(join(TRAIN_REFS_DIR, 'candidates.json'), JSON.stringify({ model: manual.model, categories: manual.categories, files: info.filter((x) => x.open).sort((a, b) => a.title.localeCompare(b.title)) }, null, 1) + '\n')
  const shots = {}
  const problems = []
  for (const [shot, picks] of Object.entries(manual.shots ?? {})) {
    shots[shot] = []
    for (const t of picks) {
      const x = byTitle.get(t.startsWith('File:') ? t : `File:${t}`)
      if (!x) problems.push(`${shot}: ${t} not found on Commons`)
      else if (!x.open) problems.push(`${shot}: ${t} is not open-licence (${x.licence})`)
      else shots[shot].push({ title: x.title.replace(/^File:/, ''), page: x.page, image: x.image, licence: x.licence, licenceUrl: x.licenceUrl, author: x.author, captured: x.captured })
    }
  }
  const missing = Object.entries(shots).filter(([, v]) => !v.length).map(([k]) => k)
  writeFileSync(join(TRAIN_REFS_DIR, 'refs.json'), JSON.stringify({ model: manual.model, generated: new Date().toISOString().slice(0, 10), shots, missing, problems }, null, 1) + '\n')
  return { candidates: info.filter((x) => x.open).length, notOpen: info.filter((x) => !x.open).length, shots: Object.keys(shots).length, missing, problems }
}
