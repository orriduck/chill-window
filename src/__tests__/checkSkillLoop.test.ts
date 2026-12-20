import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DOMAIN_SKILLS,
  checkSkillsStatic,
  checkStaticSkill,
  evaluateSkillDiff,
  matchSkillForFile
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
} from '../../scripts/ci/check-skill-loop.mjs'

const ROOT = resolve(__dirname, '../..')
const tempDirs: string[] = []

function makeTempSkill(content: string, extraFiles: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'cw-skill-loop-'))
  tempDirs.push(dir)
  const skillPath = '.agents/skills/test-domain/SKILL.md'
  mkdirSync(join(dir, dirname(skillPath)), { recursive: true })
  writeFileSync(join(dir, skillPath), content, 'utf8')
  for (const rel of extraFiles) {
    mkdirSync(join(dir, dirname(rel)), { recursive: true })
    writeFileSync(join(dir, rel), '// ok\n', 'utf8')
  }
  return { dir, skill: { id: 'test-domain', path: skillPath, prefixes: [], files: [] } }
}

function makeDiff(file: string, addedLines: string[], removedLines: string[] = [], startLine = 1) {
  return [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -${startLine},${removedLines.length} +${startLine},${addedLines.length} @@`,
    ...removedLines.map((l) => `-${l}`),
    ...addedLines.map((l) => `+${l}`)
  ].join('\n')
}

afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

describe('check-skill-loop validator', () => {
  it('passes static hygiene across all 4 live domain skills with zero warnings', () => {
    const res = checkSkillsStatic(ROOT) as {
      errors: string[]
      warnings: string[]
      stats: { id: string; lines: number; pathsChecked: number }[]
    }
    expect(res.errors).toEqual([])
    expect(res.warnings).toEqual([])
    expect(res.stats).toHaveLength(4)
    for (const s of res.stats) {
      expect(s.lines).toBeGreaterThan(20)
      expect(s.lines).toBeLessThanOrEqual(220)
      expect(s.pathsChecked).toBeGreaterThan(0)
    }
  })

  it('flags missing core sections', () => {
    const { dir, skill } = makeTempSkill(
      ['## 1. Architecture & File Map', '## 2. Exact Commands', '## 3. Gotchas'].join('\n')
    )
    const res = checkStaticSkill(dir, skill) as { errors: string[] }
    expect(res.errors).toHaveLength(1)
    expect(res.errors[0]).toContain('Iteration Log')
  })

  it('detects dead repo-relative paths while ignoring wildcards and placeholders', () => {
    const { dir, skill } = makeTempSkill(
      [
        '## 1. Architecture & File Map',
        '- real: `src/real.ts`',
        '- wildcards: `src/world/<id>.ts`, `tools/station-refs/*.mjs`, `src/world/{a,b}.ts`, `src/...`',
        '- dead: `src/missing/ghost.ts`',
        '## 2. Exact Commands',
        '## 3. Gotchas',
        '## 4. Iteration Log & Open Gaps'
      ].join('\n'),
      ['src/real.ts']
    )
    const res = checkStaticSkill(dir, skill) as { errors: string[]; pathsChecked: number }
    expect(res.pathsChecked).toBe(2)
    expect(res.errors).toEqual(['test-domain: dead repo path `src/missing/ghost.ts`'])
  })

  it('warns above 220 lines and fails above 320 lines', () => {
    const base = [
      '## 1. Architecture & File Map',
      '## 2. Exact Commands',
      '## 3. Gotchas',
      '## 4. Iteration Log & Open Gaps'
    ]
    const warnCase = makeTempSkill([...base, ...Array.from({ length: 217 }, (_, i) => `- item ${i}`)].join('\n'))
    const warnRes = checkStaticSkill(warnCase.dir, warnCase.skill) as { errors: string[]; warnings: string[]; lines: number }
    expect(warnRes.lines).toBe(221)
    expect(warnRes.errors).toEqual([])
    expect(warnRes.warnings).toHaveLength(1)

    const failCase = makeTempSkill([...base, ...Array.from({ length: 317 }, (_, i) => `- item ${i}`)].join('\n'))
    const failRes = checkStaticSkill(failCase.dir, failCase.skill) as { errors: string[]; lines: number }
    expect(failRes.lines).toBe(321)
    expect(failRes.errors).toHaveLength(1)
    expect(failRes.errors[0]).toContain('exceeds fail cap')
  })

  it('routes representative domain files cleanly', () => {
    expect(matchSkillForFile('src/world/stations/StationKitGeometry.ts')?.id).toBe('station-surroundings-10km')
    expect(matchSkillForFile('src/stations/StationBuilder.ts')?.id).toBe('station-craft')
    expect(matchSkillForFile('src/world/trackside/TracksideSignals.ts')?.id).toBe('railway-craft')
    expect(matchSkillForFile('src/world/regions/RegionRegistry.ts')?.id).toBe('en-route-scenery')
    expect(matchSkillForFile('src/ui/App.tsx')).toBeNull()
  })

  it('ignores test files and diffs below the 15-line threshold', () => {
    const under = makeDiff('src/world/waterOptics.ts', Array.from({ length: 14 }, (_, i) => `const a${i} = ${i}`))
    const testOnly = makeDiff('src/__tests__/waterOptics.test.ts', Array.from({ length: 40 }, (_, i) => `it('${i}', () => {})`))
    const res = evaluateSkillDiff(`${under}\n${testOnly}`) as { errors: string[]; triggered: unknown[] }
    expect(res.triggered).toEqual([])
    expect(res.errors).toEqual([])
  })

  it('triggers at >= 15 non-test lines and on asset triggers', () => {
    const over = makeDiff('src/world/waterOptics.ts', Array.from({ length: 15 }, (_, i) => `const a${i} = ${i}`))
    const res1 = evaluateSkillDiff(over) as { errors: string[]; triggered: { id: string; lines: number }[] }
    expect(res1.triggered).toEqual([{ id: 'en-route-scenery', lines: 15, isAsset: false }])
    expect(res1.errors).toHaveLength(1)

    const archAsset = makeDiff('docs/landscape/stations/arch/york.arch.json', ['  "note": "updated"'])
    const res2 = evaluateSkillDiff(archAsset) as { errors: string[]; triggered: { id: string; isAsset: boolean }[] }
    expect(res2.triggered).toEqual([{ id: 'station-craft', lines: 1, isAsset: true }])
    expect(res2.errors).toHaveLength(1)

    const kitAsset = makeDiff('docs/landscape/stations/streets/york.json', ['{}'])
    const res3 = evaluateSkillDiff(kitAsset) as { errors: string[]; triggered: { id: string; isAsset: boolean }[] }
    expect(res3.triggered).toEqual([{ id: 'station-surroundings-10km', lines: 1, isAsset: true }])
    expect(res3.errors).toHaveLength(1)

    const heroAsset = makeDiff('public/packs/york.hero.glb', ['binary'])
    const res4 = evaluateSkillDiff(heroAsset) as { errors: string[]; triggered: { id: string; isAsset: boolean }[] }
    expect(res4.triggered).toEqual([{ id: 'station-craft', lines: 1, isAsset: true }])
    expect(res4.errors).toHaveLength(1)
  })

  it('requires valid "+" line under Gotchas, Exact Commands, or dated Iteration Log with evidence', () => {
    const skill = DOMAIN_SKILLS.find((s: { id: string }) => s.id === 'en-route-scenery')!
    const codeDiff = makeDiff('src/world/waterOptics.ts', Array.from({ length: 16 }, (_, i) => `const w${i} = ${i}`))
    const skillDoc = [
      '## 1. Architecture & File Map',
      'line 2',
      '## 2. Exact Commands',
      'line 4',
      '## 3. Gotchas',
      'line 6',
      '## 4. Cross-Composition & Handoff Matrix',
      'line 8',
      '## 5. Iteration Log & Open Gaps',
      'line 10'
    ].join('\n')

    const validGotcha = evaluateSkillDiff(
      `${codeDiff}\n${makeDiff(skill.path, ['- new gotcha note'], [], 6)}`,
      '',
      { skillContents: { [skill.path]: skillDoc } }
    ) as { errors: string[] }
    expect(validGotcha.errors).toEqual([])

    const validLog = evaluateSkillDiff(
      `${codeDiff}\n${makeDiff(skill.path, ['- **2026-12-20:** 45.0 fps / 134 draws (docs/perf/evidence/a.webp)'], [], 10)}`,
      '',
      { skillContents: { [skill.path]: skillDoc } }
    ) as { errors: string[] }
    expect(validLog.errors).toEqual([])

    const undatedLog = evaluateSkillDiff(
      `${codeDiff}\n${makeDiff(skill.path, ['- Improved water at 45.0 fps'], [], 10)}`,
      '',
      { skillContents: { [skill.path]: skillDoc } }
    ) as { errors: string[] }
    expect(undatedLog.errors).toHaveLength(1)

    const noEvidenceLog = evaluateSkillDiff(
      `${codeDiff}\n${makeDiff(skill.path, ['- **2026-12-20:** updated wording'], [], 10)}`,
      '',
      { skillContents: { [skill.path]: skillDoc } }
    ) as { errors: string[] }
    expect(noEvidenceLog.errors).toHaveLength(1)

    const wrongSection = evaluateSkillDiff(
      `${codeDiff}\n${makeDiff(skill.path, ['- **2026-12-20:** 45.0 fps'], [], 8)}`,
      '',
      { skillContents: { [skill.path]: skillDoc } }
    ) as { errors: string[] }
    expect(wrongSection.errors).toHaveLength(1)
  })

  it('honors Skill-Loop: skip (<reason>) only when reason is non-empty', () => {
    const codeDiff = makeDiff('src/world/waterOptics.ts', Array.from({ length: 20 }, (_, i) => `const x${i} = ${i}`))
    const ok = evaluateSkillDiff(codeDiff, 'chore: formatting\n\nSkill-Loop: skip (mechanical rename)') as {
      errors: string[]
      skipped: string | null
    }
    expect(ok.errors).toEqual([])
    expect(ok.skipped).toBe('mechanical rename')

    const empty = evaluateSkillDiff(codeDiff, 'Skill-Loop: skip (   )') as {
      errors: string[]
      skipped: string | null
    }
    expect(empty.skipped).toBeNull()
    expect(empty.errors).toHaveLength(1)
  })
})
