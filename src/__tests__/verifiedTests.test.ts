import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM CI helper without a declaration file
import { evaluateVerifiedTests } from '../../scripts/ci/check-verified-tests.mjs'

const sha = 'a'.repeat(40)
const repo = 'orriduck/chill-window'
const env = { GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', GITHUB_REPOSITORY: repo, GITHUB_SHA: sha }
const run = {
  id: 101, run_attempt: 2, head_sha: sha, head_repository: { full_name: repo }, repository: { full_name: repo },
  path: '.github/workflows/ci.yml', event: 'pull_request', status: 'completed', conclusion: 'success'
}
const guard = { name: 'release-guard', head_sha: sha, status: 'completed', conclusion: 'success', steps: [] }
const job = {
  name: 'tests', head_sha: sha, status: 'completed', conclusion: 'success',
  steps: [{ name: 'Run full test suite', status: 'completed', conclusion: 'success' }]
}
const bump = () => ({ verified: false, reason: 'not a version bump' })
const evidence = (runs: unknown[] = [run], jobs: unknown[] = [job, guard]) => (path: string) =>
  path.includes('/attempts/') ? { total_count: jobs.length, jobs } : { total_count: runs.length, workflow_runs: runs }

describe('reuse of a full CI suite at the identical commit', () => {
  it('accepts a successful same-repository PR run only after the full suite finished', () => {
    expect(evaluateVerifiedTests({ env, readApi: evidence(), checkBump: bump }).verified).toBe(true)
  })

  it('requires the full suite for every PR, other branch, missing SHA or unavailable evidence', () => {
    for (const override of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_REF: 'refs/heads/feature' }, { GITHUB_SHA: '' }, { GITHUB_REPOSITORY: '' }]) {
      expect(evaluateVerifiedTests({ env: { ...env, ...override }, readApi: evidence(), checkBump: bump }).verified).toBe(false)
    }
    for (const readApi of [() => { throw new Error('403') }, () => { throw new SyntaxError('JSON') }, () => ({ total_count: 101, workflow_runs: [run] })]) {
      expect(evaluateVerifiedTests({ env, readApi, checkBump: bump }).verified).toBe(false)
    }
  })

  it('rejects a different commit, fork, workflow, pending run or failed latest attempt', () => {
    for (const override of [
      { head_sha: 'b'.repeat(40) }, { head_repository: { full_name: 'fork/chill-window' } }, { repository: { full_name: 'fork/chill-window' } },
      { path: '.github/workflows/other.yml' }, { event: 'push' }, { status: 'in_progress' }, { conclusion: 'failure' }, { run_attempt: 0 }, { id: '101' }
    ]) expect(evaluateVerifiedTests({ env, readApi: evidence([{ ...run, ...override }]), checkBump: bump }).verified).toBe(false)
    expect(evaluateVerifiedTests({ env, readApi: evidence([run, { ...run, id: 102, conclusion: 'failure' }]), checkBump: bump }).verified).toBe(false)
  })

  it('rejects skipped tests, a failed guard, wrong job SHA, duplicates and truncated jobs', () => {
    for (const jobs of [[], [guard], [job], [job, job, guard], [job, { ...guard, conclusion: 'failure' }], ...[
      { ...job, conclusion: 'failure' }, { ...job, head_sha: 'b'.repeat(40) }, { ...job, steps: [] },
      { ...job, steps: [{ ...job.steps[0], conclusion: 'skipped' }] }, { ...job, steps: [job.steps[0], job.steps[0]] }
    ].map((bad) => [bad, guard])]) {
      expect(evaluateVerifiedTests({ env, readApi: evidence([run], jobs), checkBump: bump }).verified).toBe(false)
    }
    const readApi = (path: string) => path.includes('/attempts/') ? { total_count: 3, jobs: [job, guard] } : { total_count: 1, workflow_runs: [run] }
    expect(evaluateVerifiedTests({ env, readApi, checkBump: bump }).verified).toBe(false)
  })

  it('retains the existing verified version-bump policy when there is no PR run at HEAD', () => {
    expect(evaluateVerifiedTests({ env, readApi: evidence([]), checkBump: () => ({ verified: true, reason: 'verified version-only bump' }) }).verified).toBe(true)
    expect(evaluateVerifiedTests({ env, readApi: evidence([]), checkBump: bump }).verified).toBe(false)
  })
})
