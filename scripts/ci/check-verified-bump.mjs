import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isAutoBumpCommit } from '../merge-pr.mjs'

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SHA_RE = /^[0-9a-f]{40}$/i

function defaultExec(cmd, args, { env = process.env } = {}) {
  const res = spawnSync(cmd, args, {
    env,
    encoding: 'utf8',
    stdio: 'pipe'
  })
  if (res.error) {
    return { status: 1, stdout: '', stderr: res.error.message }
  }
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? ''
  }
}

export function hasPassingReleaseGuard(payload) {
  const runs = payload?.check_runs
  if (!Array.isArray(runs)) {
    return { ok: false, reason: 'invalid check-runs response' }
  }
  if (typeof payload.total_count === 'number' && payload.total_count > runs.length) {
    return { ok: false, reason: `truncated check-runs response (${runs.length}/${payload.total_count})` }
  }
  const matching = runs.filter(
    (r) => r && r.name === 'release-guard' && r.app?.slug === 'github-actions'
  )
  if (matching.length === 0) {
    return { ok: false, reason: 'no github-actions release-guard check-run on parent' }
  }
  matching.sort((a, b) => {
    const ta = a.completed_at ?? a.started_at ?? ''
    const tb = b.completed_at ?? b.started_at ?? ''
    if (ta !== tb) return ta < tb ? 1 : -1
    return (Number(b.id) || 0) - (Number(a.id) || 0)
  })
  const latest = matching[0]
  if (latest.status === 'completed' && latest.conclusion === 'success') {
    return { ok: true, reason: `parent release-guard succeeded (id=${latest.id ?? 'unknown'})` }
  }
  return {
    ok: false,
    reason: `latest parent release-guard not green (status=${latest.status}, conclusion=${latest.conclusion})`
  }
}

export function evaluateVerifiedBump({
  eventName = process.env.GITHUB_EVENT_NAME,
  ref = process.env.GITHUB_REF,
  repo = process.env.GITHUB_REPOSITORY,
  env = process.env,
  exec = defaultExec
} = {}) {
  try {
    if (eventName !== 'push' || ref !== 'refs/heads/main') {
      return { verified: false, reason: `event is ${eventName ?? 'unknown'} on ${ref ?? 'unknown'}, not push to main` }
    }
    if (typeof repo !== 'string' || !REPO_RE.test(repo)) {
      return { verified: false, reason: 'missing or invalid GITHUB_REPOSITORY' }
    }

    const parentsRes = exec('git', ['rev-list', '--parents', '-n', '1', 'HEAD'], { env })
    if (parentsRes.status !== 0) {
      return { verified: false, reason: `git rev-list failed: ${parentsRes.stderr.trim() || parentsRes.status}` }
    }
    const tokens = parentsRes.stdout.trim().split(/\s+/).filter(Boolean)
    if (tokens.length !== 2 || !SHA_RE.test(tokens[0]) || !SHA_RE.test(tokens[1])) {
      return { verified: false, reason: `HEAD is not a single-parent commit (${tokens.length - 1} parent(s))` }
    }
    const parentSha = tokens[1]

    const subjectRes = exec('git', ['log', '-1', '--format=%s', 'HEAD'], { env })
    if (subjectRes.status !== 0) {
      return { verified: false, reason: `git log failed: ${subjectRes.stderr.trim() || subjectRes.status}` }
    }
    const subject = subjectRes.stdout.trim()

    const diffRes = exec('git', ['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', 'HEAD'], { env })
    if (diffRes.status !== 0) {
      return { verified: false, reason: `git diff-tree failed: ${diffRes.stderr.trim() || diffRes.status}` }
    }
    const changedFiles = diffRes.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    if (!isAutoBumpCommit(subject, changedFiles)) {
      return { verified: false, reason: `HEAD is not an allowed auto-bump commit (subject=${JSON.stringify(subject)}, files=${changedFiles.length})` }
    }

    const apiRes = exec('gh', ['api', `repos/${repo}/commits/${parentSha}/check-runs?per_page=100`], { env })
    if (apiRes.status !== 0) {
      return { verified: false, reason: `gh api check-runs failed: ${apiRes.stderr.trim() || apiRes.status}` }
    }
    let payload
    try {
      payload = JSON.parse(apiRes.stdout)
    } catch {
      return { verified: false, reason: 'gh api check-runs returned invalid JSON' }
    }

    const check = hasPassingReleaseGuard(payload)
    if (!check.ok) {
      return { verified: false, reason: `${parentSha.slice(0, 7)}: ${check.reason}` }
    }
    return {
      verified: true,
      parentSha,
      subject,
      changedFiles,
      reason: `verified auto-bump on top of green ${parentSha.slice(0, 7)} (${check.reason})`
    }
  } catch (err) {
    return {
      verified: false,
      reason: `fail-closed on unexpected error: ${err instanceof Error ? err.message : String(err)}`
    }
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const result = evaluateVerifiedBump()
  const outPath = process.env.GITHUB_OUTPUT
  if (outPath) {
    appendFileSync(outPath, `fast_path=${result.verified ? 'true' : 'false'}\n`)
  }
  console.log(`[verified-bump] fast_path=${result.verified} — ${result.reason}`)
}
