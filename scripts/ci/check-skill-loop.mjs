import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const WARN_LINES = 220
export const FAIL_LINES = 320
export const DIFF_LINE_THRESHOLD = 15

export const REQUIRED_SECTIONS = [
  { key: 'architecture', label: 'Architecture / File Map', re: /architecture|file\s+map|real-track\s+tracing/i },
  { key: 'commands', label: 'Exact Commands / Recipes', re: /exact\s+commands|recipes/i },
  { key: 'gotchas', label: 'Gotchas / Pitfalls', re: /gotchas?|pitfalls?|socket\s+contracts/i },
  { key: 'iterationLog', label: 'Iteration Log & Open Gaps', re: /iteration\s+log|open\s+gaps/i }
]

export const DOMAIN_SKILLS = [
  {
    id: 'station-surroundings-10km',
    path: '.agents/skills/station-surroundings-10km/SKILL.md',
    prefixes: ['tools/station-packs/', 'docs/landscape/stations/osm/', 'docs/landscape/stations/streets/'],
    files: [
      'StationKitGeometry', 'StationKitMaterials', 'StationSurroundings', 'StationPackLoader',
      'stationKits', 'roadSplat', 'roadMarkingRules', 'streetPropGeometry'
    ].map((n) => `src/world/stations/${n}.ts`).concat([
      'derive', 'rings', 'outer', 'corridor', 'kit', 'streets', 'roadGraph',
      'coastline', 'terrain', 'terrainGrid', 'palette', 'visual', 'qaOverlay'
    ].map((n) => `tools/station-refs/lib/${n}.mjs`)),
    assetRe: /(?:^|\/)kit\.json$|^docs\/landscape\/stations\/(?:osm|streets|palettes|refs)\/.*\.json$/i
  },
  {
    id: 'station-craft',
    path: '.agents/skills/station-craft/SKILL.md',
    prefixes: ['tools/asset-studio/blender/station', 'docs/landscape/stations/arch/'],
    files: [
      'tools/asset-studio/build-station-hero.mjs', 'src/stations/StationBuilder.ts',
      'src/stations/StationDwellCraft.ts', 'scripts/ci/check-station-heroes.mjs',
      'scripts/probe-station-hero.mjs'
    ],
    assetRe: /\.hero\.glb$|\/hero-station\.glb$|\.arch\.json$/i
  },
  {
    id: 'railway-craft',
    path: '.agents/skills/railway-craft/SKILL.md',
    prefixes: ['src/world/trackside/'],
    files: [
      'tools/station-refs/lib/track.mjs', 'tools/station-refs/overrides.json',
      'src/world/realTrack.ts', 'src/world/terminus.ts', 'src/world/trackBedPattern.ts',
      'src/world/WorldStructures.ts', 'src/stations/StationMotion.ts',
      'src/stations/yardTrackGraph.ts', 'src/stations/yardTrackGeometry.ts',
      'src/stations/turnoutHardware.ts', 'src/world/stations/kitTrackGraph.ts'
    ]
  },
  {
    id: 'en-route-scenery',
    path: '.agents/skills/en-route-scenery/SKILL.md',
    prefixes: ['src/world/treejs/', 'src/world/regions/'],
    files: [
      'ForestFraming', 'ForestLodSystem', 'UnifiedWorldSurface', 'ConcentricTerrainSystem',
      'WorldStreamer', 'BladeGrassField', 'GroundCoverRing', 'ReedLod', 'waterOptics',
      'terrainTextureArray', 'terrainCloudShadows'
    ].map((n) => `src/world/${n}.ts`).concat(['src/core/viewpointProfiles.ts'])
  }
]

const PATH_RE = /`((?:src|tools|scripts|docs)\/[^`\s]+)`/g
const TEST_FILE_RE = /(?:^|\/)__tests__\/|\.test\.[cm]?[jt]sx?$/i
const SKIP_TRAILER_RE = /^\s*Skill-Loop:\s*skip\s*\(([^)\n]*\S[^)\n]*)\)/im
const DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/
const EVIDENCE_RE = /\d+(?:\.\d+)?\s*(?:ms|s|fps|kb|mb|mib|px|m|km|%|tris?|draws?|dc|x|\/)\b|docs\/|\.webp|\.md|#\d+|\b[0-9a-f]{7,}\b/i

const countLines = (text) => (text ? text.replace(/\r?\n$/, '').split(/\r?\n/).length : 0)
const cleanPath = (p) => p.replace(/[:#].*$/, '').replace(/[,;)]+$/, '')
const sectionKey = (text) => REQUIRED_SECTIONS.find((s) => s.re.test(text))?.key ?? null

export function checkStaticSkill(root, skill, { warnLines = WARN_LINES, failLines = FAIL_LINES } = {}) {
  const fullPath = join(root, skill.path)
  if (!existsSync(fullPath)) return { errors: [`${skill.id}: missing ${skill.path}`], warnings: [], lines: 0, pathsChecked: 0 }
  const text = readFileSync(fullPath, 'utf8')
  const lines = countLines(text)
  const errors = lines > failLines ? [`${skill.id}: ${lines} lines exceeds fail cap (${failLines}); trim or archive old logs`] : []
  const warnings = lines <= failLines && lines > warnLines ? [`${skill.id}: ${lines} lines exceeds warn cap (${warnLines})`] : []
  const headings = text.split(/\r?\n/).filter((l) => /^##\s+/.test(l))
  for (const sec of REQUIRED_SECTIONS) {
    if (!headings.some((h) => sec.re.test(h))) errors.push(`${skill.id}: missing core section "${sec.label}"`)
  }
  const seen = new Set()
  for (const m of text.matchAll(PATH_RE)) {
    const raw = cleanPath(m[1])
    if (!raw || /[<>*{}]|\.\.\./.test(raw) || seen.has(raw)) continue
    seen.add(raw)
    if (!existsSync(join(root, raw))) errors.push(`${skill.id}: dead repo path \`${raw}\``)
  }
  return { errors, warnings, lines, pathsChecked: seen.size }
}

export function checkSkillsStatic(root = process.cwd(), opts = {}) {
  const errors = [], warnings = [], stats = []
  for (const skill of DOMAIN_SKILLS) {
    const res = checkStaticSkill(root, skill, opts)
    errors.push(...res.errors); warnings.push(...res.warnings)
    stats.push({ id: skill.id, lines: res.lines, pathsChecked: res.pathsChecked })
  }
  return { errors, warnings, stats }
}

export const matchSkillForFile = (filePath) => {
  const p = filePath.replace(/\\/g, '/')
  return DOMAIN_SKILLS.find((s) => s.files.includes(p) || s.prefixes.some((pre) => p.startsWith(pre)) || s.assetRe?.test(p)) ?? null
}

function parseUnifiedDiff(diffText) {
  const files = new Map()
  let cur = null, newLine = 0
  for (const line of diffText.split(/\r?\n/)) {
    const hdr = line.match(/^diff --git a\/.+ b\/(.+)$/)
    if (hdr) { cur = hdr[1]; if (!files.has(cur)) files.set(cur, { changed: 0, added: [] }); continue }
    if (!cur) continue
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunk) { newLine = Number(hunk[1]); continue }
    if (line.startsWith('+++') || line.startsWith('---')) continue
    if (line.startsWith('+')) { const e = files.get(cur); e.changed++; e.added.push({ line: newLine++, text: line.slice(1) }) }
    else if (line.startsWith('-')) files.get(cur).changed++
    else if (line.startsWith(' ')) newLine++
  }
  return files
}

function lineSections(content) {
  const map = new Map()
  let active = null
  content.split(/\r?\n/).forEach((l, i) => {
    const m = l.match(/^##\s+(.+)$/)
    if (m) active = sectionKey(m[1])
    map.set(i + 1, active)
  })
  return map
}

export function evaluateSkillDiff(diffText, commitMessage = '', { skillContents = {}, threshold = DIFF_LINE_THRESHOLD } = {}) {
  const skip = commitMessage.match(SKIP_TRAILER_RE)
  if (skip) return { errors: [], warnings: [], triggered: [], skipped: skip[1].trim() }
  const parsed = parseUnifiedDiff(diffText)
  const counts = new Map(), assetHits = new Map()
  for (const [file, info] of parsed) {
    if (TEST_FILE_RE.test(file) || file.endsWith('/SKILL.md')) continue
    const skill = matchSkillForFile(file)
    if (!skill) continue
    counts.set(skill.id, (counts.get(skill.id) ?? 0) + info.changed)
    if (skill.assetRe?.test(file)) assetHits.set(skill.id, true)
  }
  const errors = [], triggered = []
  for (const skill of DOMAIN_SKILLS) {
    const lines = counts.get(skill.id) ?? 0, isAsset = Boolean(assetHits.get(skill.id))
    if (lines < threshold && !isAsset) continue
    triggered.push({ id: skill.id, lines, isAsset })
    const added = parsed.get(skill.path)?.added.filter((a) => a.text.trim().length > 0) ?? []
    if (added.length === 0) {
      errors.push(`${skill.id}: ${lines} non-test lines changed${isAsset ? ' (asset trigger)' : ''}; add entry to ${skill.path} or use "Skill-Loop: skip (<reason>)"`)
      continue
    }
    const secs = skillContents[skill.path] ? lineSections(skillContents[skill.path]) : null
    let inlineSec = null
    const valid = added.some((a) => {
      const hm = a.text.match(/^##\s+(.+)$/)
      if (hm) { inlineSec = sectionKey(hm[1]); return false }
      const sec = secs?.get(a.line) ?? inlineSec
      return sec === 'gotchas' || sec === 'commands' || (sec === 'iterationLog' && DATE_RE.test(a.text) && EVIDENCE_RE.test(a.text.replace(DATE_RE, '')))
    })
    if (!valid) errors.push(`${skill.id}: ${skill.path} changed, but needs a "+" line under Gotchas, Exact Commands, or dated Iteration Log with metric/evidence`)
  }
  return { errors, warnings: [], triggered, skipped: null }
}

export function checkSkillsDiff(root, range, { messageFile = null } = {}) {
  const diffText = execFileSync('git', ['diff', '-U0', '--no-color', range], { cwd: root, encoding: 'utf8' })
  const logText = execFileSync('git', ['log', '--format=%B', range], { cwd: root, encoding: 'utf8' })
  const extraMsg = messageFile && existsSync(messageFile) ? readFileSync(messageFile, 'utf8') : ''
  const skillContents = Object.fromEntries(DOMAIN_SKILLS.filter((s) => existsSync(join(root, s.path))).map((s) => [s.path, readFileSync(join(root, s.path), 'utf8')]))
  return evaluateSkillDiff(diffText, `${extraMsg}\n${logText}`, { skillContents })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), argVal = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] ?? null : null)
  const root = resolve(argVal('--root') ?? process.cwd()), diffRange = argVal('--diff')
  const staticRes = checkSkillsStatic(root), errors = [...staticRes.errors], warnings = [...staticRes.warnings]
  if (diffRange) {
    const diffRes = checkSkillsDiff(root, diffRange, { messageFile: argVal('--message-file') })
    errors.push(...diffRes.errors); warnings.push(...diffRes.warnings)
    if (diffRes.skipped) console.log(`[skills] diff gate skipped: ${diffRes.skipped}`)
    else if (diffRes.triggered.length) console.log(`[skills] diff triggered: ${diffRes.triggered.map((t) => `${t.id}(${t.lines})`).join(', ')}`)
  }
  for (const w of warnings) console.warn(`[skills] warn: ${w}`)
  for (const e of errors) console.error(`[skills] ${e}`)
  if (errors.length > 0) process.exit(1)
  console.log(`[skills] ok (${staticRes.stats.map((s) => `${s.id}:${s.lines}L/${s.pathsChecked}p`).join(' ')})`)
}
