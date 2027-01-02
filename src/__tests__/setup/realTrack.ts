import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { decodeRealTrackBin, hasRealTrackLine, setRealTrackLine } from '../../world/realTrack'

function undelta(text: string): number[] {
  const out: number[] = []
  let v = 0
  for (const d of text.split(',')) out.push((v += Number(d)))
  return out
}

const packsDir = resolve(process.cwd(), 'public/packs')
const indexPath = join(packsDir, 'index.json')

if (existsSync(indexPath)) {
  const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
    packs: { id: string; path: string; files: { track?: { file: string; terminus?: boolean; inbound?: number; outbound?: number } } }[]
  }
  for (const p of index.packs) {
    const f = p.files.track
    if (!f || typeof f.inbound !== 'number' || typeof f.outbound !== 'number') continue
    const full = join(packsDir, p.path, f.file)
    if (!existsSync(full)) continue
    setRealTrackLine(p.id, decodeRealTrackBin(readFileSync(full), { terminus: Boolean(f.terminus), inbound: f.inbound, outbound: f.outbound }))
  }
}

for (const [id, l] of Object.entries(REAL_TRACK_LINE_DELTAS)) {
  if (!hasRealTrackLine(id)) {
    setRealTrackLine(id, { terminus: l.terminus, inbound: undelta(l.inbound), outbound: undelta(l.outbound) })
  }
}
