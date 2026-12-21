// Create an isolated compiler input, without rewriting canonical kits or pack manifests.
// Usage: node tools/station-refs/apartment-fronts.mjs CARD KIT CUT.opl NEW_DIR A0 A1 L0 L1
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { apartmentFronts, frontageInput, joinFrontages, readStreetOpl } from './lib/streetEvidence.mjs'

const [cardPath, kitPath, oplPath, out, ...bounds] = process.argv.slice(2)
const [a0, a1, l0, l1] = bounds.map(Number)
if (!out || bounds.length !== 4 || !bounds.every(v => Number.isFinite(Number(v))) || a0 >= a1 || l0 >= l1) {
  throw Error('Expected CARD KIT CUT.opl NEW_DIR A0 A1 L0 L1 in track-local metres')
}
const hashes = {}
function input(path, role) {
  const bytes = readFileSync(path)
  hashes[role] = createHash('sha256').update(bytes).digest('hex')
  return bytes.toString('utf8')
}
const card = JSON.parse(input(cardPath, 'card'))
const kit = JSON.parse(input(kitPath, 'kit'))
const source = readStreetOpl(input(oplPath, 'opl'), card.frame)
const { fronts, rows } = apartmentFronts(card, kit, source, ({ c: [a, l] }) => a > a0 && a <= a1 && l > l0 && l <= l1)
const evidence = {
  schema: 1, station: card.id, attribution: card.attribution, license: card.license,
  cardTimestamp: card.osmDataTimestamp, hashes, frame: card.frame, bounds: [a0, a1, l0, l1], rows
}
mkdirSync(out)
writeFileSync(join(out, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n')
const sidecar = frontageInput(evidence, { ...kit, apartmentFronts: fronts })
writeFileSync(join(out, 'frontages.json'), JSON.stringify(sidecar, null, 2) + '\n')
writeFileSync(join(out, 'kit.json'), JSON.stringify(joinFrontages(card, kit, sidecar)))
console.log(JSON.stringify({ examined: rows.length, tagged: Object.keys(fronts).length }))
