// Asset classes (docs/ASSET_LOADING.md): shared boot assets, on-demand train fleet, on-demand regional/horizon assets,
// and the assets of each open leg, against their caps.
// Bytes count as the live site sends them: text files compressed (gzip here), models, textures and .bin files as they are.
// Part of `npm run check:budgets`.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const MB = 1024 * 1024
export const ASSET_CLASS_CAPS = {
  sharedBytes: 30 * MB,
  fleetBytes: 12 * MB,
  // #611 adds the polar crossing and Greenland station kits. Both load on demand and stay out of the boot set.
  regionalBytes: 12 * MB,
  legBytes: 120 * MB
}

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

/** Reads wave classification directly from `ASSET_MANIFEST` in `src/core/Assets.ts` so boot vs lazy pools stay authoritative. */
export function readModelManifestWaves(source) {
  const waves = new Map()
  const re = /url:\s*withAssetVersion\(['"](\/models\/[^'"]+)['"]\),\s*wave:\s*('train'|'region'|1|2)/g
  let m
  while ((m = re.exec(source)) !== null) {
    waves.set(m[1], m[2].replace(/'/g, ''))
  }
  return waves
}

/** Open legs with the line files that load by import(). Static imports are in the first script, which has its own limit. */
export function readLegs(source) {
  return source.split(/^ {2}\{$/m).slice(1).map((block) => ({
    id: block.match(/ id: '([^']+)'/)[1],
    from: block.match(/ from: '([^']+)'/)[1],
    to: block.match(/ to: '([^']+)'/)[1],
    alpine: / looks: .*"(zurichsee|vorarlberg|tirol|bavaria)"/.test(block),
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

  const network = readFileSync(join(root, 'src/world/GlobalRailNetwork.ts'), 'utf8')
  const usa = new Set([...network.matchAll(/\{ id: '([^']+)',[^\n]+?country: 'USA'/g)].map(m => m[1]))
  const pilots = JSON.parse(readFileSync(join(root, 'src/world/stations/usHouseLegs.json'), 'utf8'))
  const urban = sum(filesUnder(join(root, 'src/world/stations/usUrbanModels')))
  const residential = sum(filesUnder(join(root, 'src/world/stations/usHouseModels')))
  const alpineHouses = sum(filesUnder(join(root, 'src/world/stations/euHouseModels')))

  const modelWaves = readModelManifestWaves(readFileSync(join(root, 'src/core/Assets.ts'), 'utf8'))
  const allModelFiles = filesUnder(join(root, 'public/models'))
  const allTextureFiles = filesUnder(join(root, 'public/textures'))

  const bootModelFiles = []
  const fleetModelFiles = []
  const regionalModelFiles = []
  const orphanedFiles = []

  for (const file of allModelFiles) {
    const relUrl = '/' + relative(join(root, 'public'), file).split('\\').join('/')
    if (relUrl.startsWith('/models/regions/')) {
      regionalModelFiles.push(file)
      continue
    }
    const wave = modelWaves.get(relUrl)
    if (wave === '1' || wave === '2') bootModelFiles.push(file)
    else if (wave === 'train') fleetModelFiles.push(file)
    else if (wave === 'region') regionalModelFiles.push(file)
    else orphanedFiles.push(relUrl)
  }

  const bootTextureFiles = []
  const regionalTextureFiles = []
  for (const file of allTextureFiles) {
    const relUrl = '/' + relative(join(root, 'public'), file).split('\\').join('/')
    if (relUrl.startsWith('/textures/horizons/') || relUrl.startsWith('/textures/regions/')) {
      regionalTextureFiles.push(file)
    } else if (
      relUrl.startsWith('/textures/pbr/') ||
      relUrl.startsWith('/textures/ground/') ||
      relUrl.startsWith('/textures/foliage/')
    ) {
      bootTextureFiles.push(file)
    } else {
      orphanedFiles.push(relUrl)
    }
  }

  const bootModels = sum(bootModelFiles)
  const bootTextures = sum(bootTextureFiles)
  const sharedBoot = bootModels + bootTextures
  const fleetModels = sum(fleetModelFiles)
  const regionalModels = sum(regionalModelFiles)
  const regionalTextures = sum(regionalTextureFiles)
  const regionalTotal = regionalModels + regionalTextures
  const catalogTotal = sum(allModelFiles) + sum(allTextureFiles)
  const accounted = sharedBoot + fleetModels + regionalTotal === catalogTotal && orphanedFiles.length === 0

  const legs = readLegs(readFileSync(join(root, LINES_DIR, 'index.ts'), 'utf8')).map(({ id, from, to, alpine, lineFiles }) => ({
    id,
    bytes: [from, to].reduce((n, st) => n + (packs.get(st) ?? 0) + art(st), 0) +
      sum(lineFiles.map((f) => join(root, LINES_DIR, f))) +
      sum(filesUnder(join(root, LINES_DIR, id, 'landmarks')).filter((f) => /\.(glb|ktx2|webp)$/.test(f))) +
      (usa.has(from) || usa.has(to) ? urban : 0) +
      (pilots.includes(id) ? residential : 0) +
      (alpine ? alpineHouses : 0) +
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
        name: `Shared boot assets <= ${mb(ASSET_CLASS_CAPS.sharedBytes)}`,
        ok: sharedBoot <= ASSET_CLASS_CAPS.sharedBytes,
        detail: `${mb(sharedBoot)} (boot models ${mb(bootModels)} [${bootModelFiles.length} GLBs], boot textures ${mb(bootTextures)} [${bootTextureFiles.length} KTX2])`
      },
      {
        name: `On-demand train fleet <= ${mb(ASSET_CLASS_CAPS.fleetBytes)}`,
        ok: fleetModels <= ASSET_CLASS_CAPS.fleetBytes,
        detail: `${mb(fleetModels)} (${fleetModelFiles.length} lazy non-Giruno GLBs)`
      },
      {
        name: `On-demand regional & horizon assets <= ${mb(ASSET_CLASS_CAPS.regionalBytes)}`,
        ok: regionalTotal <= ASSET_CLASS_CAPS.regionalBytes,
        detail: `${mb(regionalTotal)} (regional models ${mb(regionalModels)} [${regionalModelFiles.length}], horizons/region textures ${mb(regionalTextures)} [${regionalTextureFiles.length}])`
      },
      {
        name: 'Shared + on-demand catalog accounting',
        ok: accounted,
        detail: accounted
          ? `${mb(catalogTotal)} total across public/models + public/textures (0 unreferenced/unclassified files)`
          : `Unclassified files: ${orphanedFiles.slice(0, 6).join(', ')}`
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
