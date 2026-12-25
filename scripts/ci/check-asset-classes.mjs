// Asset classes (docs/ASSET_LOADING.md): shared assets and the assets of each open leg, against their caps.
// Bytes count as the live site sends them: text files compressed (gzip here), models, textures and .bin files as they are.
// Part of `npm run check:budgets`.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const MB = 1024 * 1024
export const ASSET_CLASS_CAPS = { sharedBytes: 20 * MB, legBytes: 40 * MB }

const COAST_STATIONS = ['portland-me', 'freeport', 'brunswick']
const COAST_DIR = 'src/world/boston/portland'
const LINES_DIR = 'src/generated/lines'
const ART_DIR = 'src/ui/art/stations'

const mb = (bytes) => `${(bytes / MB).toFixed(2)} MB`

function transferred(file) {
  return /\.(json|ts|js)$/.test(file) ? gzipSync(readFileSync(file)).length : statSync(file).size
}

function filesUnder(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
}

const sum = (files) => files.reduce((n, f) => n + transferred(f), 0)

/** Open legs with the line files that load by import(). Static imports are in the first script, which has its own limit. */
export function readLegs(source) {
  return source.split(/^ {2}\{$/m).slice(1).map((block) => ({
    id: block.match(/ id: '([^']+)'/)[1],
    from: block.match(/ from: '([^']+)'/)[1],
    to: block.match(/ to: '([^']+)'/)[1],
    lineFiles: [...block.matchAll(/import\('\.\/([^']+)'\)/g)].map((m) => `${m[1]}.ts`)
  }))
}

export function evaluateAssetClasses(root) {
  const packIndex = join(root, 'public/packs/index.json')
  if (!existsSync(packIndex)) return { checks: [{ name: 'Station packs present', ok: false, detail: 'run `npm run packs:bake`' }] }
  const packs = new Map(JSON.parse(readFileSync(packIndex, 'utf8')).packs.map((p) => [
    p.id, sum(Object.values(p.files).map((f) => join(root, 'public/packs', p.path, f.file)))
  ]))
  const art = (id) => {
    const file = join(root, ART_DIR, `${id}.webp`)
    return existsSync(file) ? transferred(file) : 0
  }
  const coast = sum(filesUnder(join(root, COAST_DIR)).filter((f) => /\.(glb|json)$/.test(f) || f.includes('/towns/')))

  const models = sum(filesUnder(join(root, 'public/models')))
  const textures = sum(filesUnder(join(root, 'public/textures')))
  const shared = models + textures

  const legs = readLegs(readFileSync(join(root, LINES_DIR, 'index.ts'), 'utf8')).map(({ id, from, to, lineFiles }) => ({
    id,
    bytes: [from, to].reduce((n, st) => n + (packs.get(st) ?? 0) + art(st), 0) +
      sum(lineFiles.map((f) => join(root, LINES_DIR, f))) +
      sum(filesUnder(join(root, LINES_DIR, id, 'landmarks')).filter((f) => /\.(glb|ktx2|webp)$/.test(f))) +
      ([from, to].some((st) => COAST_STATIONS.includes(st)) ? coast : 0),
    stations: [from, to]
  }))
  const over = legs.filter((l) => l.bytes > ASSET_CLASS_CAPS.legBytes)
  const open = new Set(legs.flatMap((l) => l.stations))
  const closed = [...packs].filter(([id]) => !open.has(id)).map(([id, bytes]) => ({ id, bytes: bytes + art(id) })).sort((a, b) => b.bytes - a.bytes)
  const twoLargest = closed.slice(0, 2).reduce((n, p) => n + p.bytes, 0)
  const unclassed = ['public/fonts', 'public/about', 'public/station-photos'].map((d) => `${d} ${mb(sum(filesUnder(join(root, d))))}`)

  return {
    checks: [
      {
        name: `Shared assets <= ${mb(ASSET_CLASS_CAPS.sharedBytes)}`,
        ok: shared <= ASSET_CLASS_CAPS.sharedBytes,
        detail: `${mb(shared)} (models ${mb(models)}, textures ${mb(textures)})`
      },
      {
        name: `Each open leg <= ${mb(ASSET_CLASS_CAPS.legBytes)}`,
        ok: legs.length > 0 && over.length === 0,
        detail: (over.length ? over : legs).map((l) => `${l.id} ${mb(l.bytes)}`).join(', ')
      },
      {
        name: 'Stations on no open leg',
        ok: twoLargest <= ASSET_CLASS_CAPS.legBytes,
        detail: `${closed.length} packs; the two largest together ${mb(twoLargest)}, without line data`
      },
      { name: 'In no class (no cap)', ok: true, detail: `${unclassed.join(', ')}; code outside the first script` }
    ]
  }
}
