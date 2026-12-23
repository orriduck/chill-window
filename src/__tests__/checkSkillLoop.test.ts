import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  checkSkillsStatic,
  checkStaticSkill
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
  return { dir, skill: { id: 'test-domain', path: skillPath } }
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
    expect(res.errors[0]).toContain('Open Gaps')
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
})
