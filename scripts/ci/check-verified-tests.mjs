import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { evaluateVerifiedBump } from './check-verified-bump.mjs'

function api(path) {
  const result = spawnSync('gh', ['api', path], { encoding: 'utf8', stdio: 'pipe' })
  if (result.error || result.status !== 0) throw new Error('GitHub evidence unavailable')
  return JSON.parse(result.stdout)
}

/** Reuse tests only for the identical SHA, from the latest completed, same-repo PR CI run. */
export function evaluateVerifiedTests({ env = process.env, readApi = api, checkBump = evaluateVerifiedBump } = {}) {
  const repo = env.GITHUB_REPOSITORY
  const sha = env.GITHUB_SHA
  if (env.GITHUB_EVENT_NAME !== 'push' || env.GITHUB_REF !== 'refs/heads/main') {
    return { verified: false, reason: 'full suite required outside main pushes' }
  }
  try {
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? '') || !/^[a-f0-9]{40}$/i.test(sha ?? '')) {
      return { verified: false, reason: 'missing repository or exact commit SHA' }
    }
    const payload = readApi(`repos/${repo}/actions/workflows/ci.yml/runs?event=pull_request&head_sha=${sha}&per_page=100`)
    if (!Array.isArray(payload?.workflow_runs) || !Number.isSafeInteger(payload.total_count)
      || payload.total_count !== payload.workflow_runs.length) {
      throw new Error('incomplete workflow evidence')
    }
    const runs = [...payload.workflow_runs].sort((a, b) => Number(b.id) - Number(a.id))
    const run = runs[0]
    if (run) {
      if (run.head_sha !== sha || run.head_repository?.full_name !== repo || run.repository?.full_name !== repo
        || run.path !== '.github/workflows/ci.yml' || run.event !== 'pull_request'
        || !Number.isSafeInteger(run.id) || !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1
        || run.status !== 'completed' || run.conclusion !== 'success') {
        return { verified: false, reason: 'latest PR evidence is not a successful same-repo run at HEAD' }
      }
      const jobs = readApi(`repos/${repo}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`)
      if (!Array.isArray(jobs?.jobs) || !Number.isSafeInteger(jobs.total_count) || jobs.total_count !== jobs.jobs.length) {
        throw new Error('incomplete job evidence')
      }
      const passed = name => {
        const [job, ...more] = jobs.jobs.filter(job => job.name === name)
        return job && !more.length && job.head_sha === sha && job.status === 'completed' && job.conclusion === 'success' ? job : null
      }
      const fullTests = passed('tests')?.steps?.filter(step => step.name === 'Run full test suite') ?? []
      if (!passed('release-guard') || fullTests.length !== 1 || fullTests[0].status !== 'completed' || fullTests[0].conclusion !== 'success') {
        return { verified: false, reason: 'no successful full suite in the latest PR attempt' }
      }
      return { verified: true, reason: `identical SHA passed the full PR suite: run ${run.id}, attempt ${run.run_attempt}` }
    }
  } catch (error) {
    return { verified: false, reason: `full suite required: ${error.message}` }
  }
  // Keep the existing, separately tested version-only bump policy.
  return checkBump({ env, eventName: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, repo })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = evaluateVerifiedTests()
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `fast_path=${result.verified ? 'true' : 'false'}\n`)
  console.log(`[verified-tests] fast_path=${result.verified} — ${result.reason}`)
}
