import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
export const CACHE_DIR = join(ROOT, '.cache/station-refs')
export const OUT_DIR = join(ROOT, 'docs/landscape/stations')
export const MANIFEST_PATH = join(OUT_DIR, 'manifest.json')
export const OSM_DIR = join(OUT_DIR, 'osm')
export const MAP_DIR = join(OUT_DIR, 'maps')
export const REFS_DIR = join(OUT_DIR, 'refs')
export const TOOL_DIR = join(ROOT, 'tools/station-refs')
export const STREETS_DIR = join(OUT_DIR, 'streets')
