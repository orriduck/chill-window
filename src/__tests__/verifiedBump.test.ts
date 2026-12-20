import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { evaluateVerifiedBump, hasPassingReleaseGuard } from '../../scripts/ci/check-verified-bump.mjs'

const HEAD_SHA = '1'.repeat(40)
const PARENT_SHA = '2'.repeat(40)
const OTHER_SHA = '3'.repeat(40)

function makeExec({
  parents = `${HEAD_SHA} ${PARENT_SHA}\n`,
  subject = 'chore(release): bump version to v2.4.203\n',
  files = 'package.json\npackage-lock.json\nREADME.md\nAGENTS.md\npublic/about/index.html\n',
  apiStatus = 0,
  apiStdout = JSON.stringify({
    total_count: 1,
    check_runs: [
      {
        id: 101,
        name: 'release-guard',
        status: 'completed',
        conclusion: 'success',
        completed_at: '2026-12-20T16:37:38Z',
        app: { slug: 'github-actions' }
      }
    ]
  }),
  apiStderr = '',
  failCmd = null
}: {
  parents?: string
  subject?: string
  files?: string
  apiStatus?: number
  apiStdout?: string
  apiStderr?: string
  failCmd?: string | null
} = {}) {
  const calls: string[] = []
  const exec = (cmd: string, args: string[]) => {
    const key = `${cmd} ${args.join(' ')}`
    calls.push(key)
    if (failCmd && key.includes(failCmd)) {
      return { status: 1, stdout: '', stderr: 'simulated failure' }
    }
    if (cmd === 'git' && args[0] === 'rev-list') return { status: 0, stdout: parents, stderr: '' }
    if (cmd === 'git' && args[0] === 'log') return { status: 0, stdout: subject, stderr: '' }
    if (cmd === 'git' && args[0] === 'diff-tree') return { status: 0, stdout: files, stderr: '' }
    if (cmd === 'gh' && args[0] === 'api') return { status: apiStatus, stdout: apiStdout, stderr: apiStderr }
    throw new Error(`unexpected command: ${key}`)
  }
  return { exec, calls }
}

const baseOpts = {
  eventName: 'push',
  ref: 'refs/heads/main',
  repo: 'orriduck/chill-window'
}

describe('hasPassingReleaseGuard', () => {
  it('accepts a completed successful github-actions release-guard run', () => {
    const res = hasPassingReleaseGuard({
      total_count: 2,
      check_runs: [
        { id: 10, name: 'deploy', status: 'completed', conclusion: 'skipped', app: { slug: 'github-actions' } },
        { id: 11, name: 'release-guard', status: 'completed', conclusion: 'success', completed_at: '2026-12-20T10:00:00Z', app: { slug: 'github-actions' } }
      ]
    })
    expect(res.ok).toBe(true)
  })

  it('rejects non-github-actions check-runs, missing runs, or non-success conclusions', () => {
    expect(
      hasPassingReleaseGuard({
        total_count: 1,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'completed', conclusion: 'success', app: { slug: 'other-app' } }
        ]
      }).ok
    ).toBe(false)
    expect(hasPassingReleaseGuard({ total_count: 0, check_runs: [] }).ok).toBe(false)
    expect(
      hasPassingReleaseGuard({
        total_count: 1,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'in_progress', conclusion: null, app: { slug: 'github-actions' } }
        ]
      }).ok
    ).toBe(false)
    expect(
      hasPassingReleaseGuard({
        total_count: 1,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'completed', conclusion: 'failure', app: { slug: 'github-actions' } }
        ]
      }).ok
    ).toBe(false)
  })

  it('uses the latest release-guard run when reruns exist', () => {
    expect(
      hasPassingReleaseGuard({
        total_count: 2,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'completed', conclusion: 'failure', completed_at: '2026-12-20T10:00:00Z', app: { slug: 'github-actions' } },
          { id: 2, name: 'release-guard', status: 'completed', conclusion: 'success', completed_at: '2026-12-20T10:05:00Z', app: { slug: 'github-actions' } }
        ]
      }).ok
    ).toBe(true)

    expect(
      hasPassingReleaseGuard({
        total_count: 2,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'completed', conclusion: 'success', completed_at: '2026-12-20T10:00:00Z', app: { slug: 'github-actions' } },
          { id: 2, name: 'release-guard', status: 'completed', conclusion: 'failure', completed_at: '2026-12-20T10:05:00Z', app: { slug: 'github-actions' } }
        ]
      }).ok
    ).toBe(false)
  })

  it('fails closed on truncated check-runs payloads', () => {
    expect(
      hasPassingReleaseGuard({
        total_count: 150,
        check_runs: [
          { id: 1, name: 'release-guard', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }
        ]
      }).ok
    ).toBe(false)
  })
})

describe('evaluateVerifiedBump', () => {
  it('verifies a pure auto-bump commit on top of a green parent release-guard', () => {
    const { exec } = makeExec()
    const res = evaluateVerifiedBump({ ...baseOpts, exec })
    expect(res.verified).toBe(true)
    expect(res.parentSha).toBe(PARENT_SHA)
  })

  it('skips fast-path for pull_request events and non-main branches', () => {
    const { exec, calls } = makeExec()
    expect(evaluateVerifiedBump({ ...baseOpts, eventName: 'pull_request', exec }).verified).toBe(false)
    expect(evaluateVerifiedBump({ ...baseOpts, ref: 'refs/heads/feature', exec }).verified).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('fails closed on merge commits and root commits', () => {
    expect(
      evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ parents: `${HEAD_SHA} ${PARENT_SHA} ${OTHER_SHA}\n` }).exec }).verified
    ).toBe(false)
    expect(
      evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ parents: `${HEAD_SHA}\n` }).exec }).verified
    ).toBe(false)
  })

  it('fails closed when commit subject or changed files fall outside auto-bump allowlist', () => {
    expect(
      evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ subject: 'feat: add something\n' }).exec }).verified
    ).toBe(false)
    expect(
      evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ files: 'package.json\nsrc/index.ts\n' }).exec }).verified
    ).toBe(false)
    expect(
      evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ files: '\n' }).exec }).verified
    ).toBe(false)
  })

  it('fails closed on gh api errors, invalid JSON, or missing repo', () => {
    expect(evaluateVerifiedBump({ ...baseOpts, repo: '', exec: makeExec().exec }).verified).toBe(false)
    expect(evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ apiStatus: 1, apiStderr: 'HTTP 403' }).exec }).verified).toBe(false)
    expect(evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ apiStdout: 'not-json' }).exec }).verified).toBe(false)
    expect(evaluateVerifiedBump({ ...baseOpts, exec: makeExec({ failCmd: 'git diff-tree' }).exec }).verified).toBe(false)
  })
})
