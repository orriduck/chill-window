import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const WARN_LINES = 220
export const FAIL_LINES = 320

export const REQUIRED_SECTIONS = [
  { key: 'architecture', label: 'Architecture / File Map', re: /architecture|file\s+map|real-track\s+tracing/i },
  { key: 'commands', label: 'Exact Commands / Recipes', re: /exact\s+commands|recipes/i },
  { key: 'gotchas', label: 'Gotchas / Pitfalls', re: /gotchas?|pitfalls?|socket\s+contracts/i },
  { key: 'openGaps', label: 'Open Gaps', re: /iteration\s+log|open\s+gaps/i }
]

export const DOMAIN_SKILLS = ['station-surroundings-10km', 'station-craft', 'station-signage', 'railway-craft', 'en-route-scenery', 'corridor-segment-refine'].map((id) => ({
  id,
  path: `.agents/skills/${id}/SKILL.md`
}))

const PATH_RE = /`((?:src|tools|scripts|docs)\/[^`\s]+)`/g
const countLines = (text) => (text ? text.replace(/\r?\n$/, '').split(/\r?\n/).length : 0)
const cleanPath = (p) => p.replace(/[:#].*$/, '').replace(/[,;)]+$/, '')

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

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), argVal = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] ?? null : null)
  const root = resolve(argVal('--root') ?? process.cwd())
  const staticRes = checkSkillsStatic(root), { errors, warnings } = staticRes
  for (const w of warnings) console.warn(`[skills] warn: ${w}`)
  for (const e of errors) console.error(`[skills] ${e}`)
  if (errors.length > 0) process.exit(1)
  console.log(`[skills] ok (${staticRes.stats.map((s) => `${s.id}:${s.lines}L/${s.pathsChecked}p`).join(' ')})`)
}
