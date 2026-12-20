#!/usr/bin/env node
// Safely list and prune merged, clean, idle linked git worktrees.
// Defaults to --dry-run. Never passes --force or -D, never removes the main checkout,
// cwd, unmerged/dirty/locked/index.lock worktrees, --keep names, or recent worktrees.
//
// Usage:
//   node scripts/prune-worktrees.mjs [--dry-run | --apply] [--keep <name>]... [--min-age-min 30] [--base origin/main] [--repo <dir>]

import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const DEFAULT_MIN_AGE_MIN = 30
const DEFAULT_BASE_REF = 'origin/main'

function runGit(args, cwd) {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' })
  if (res.error) throw res.error
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? ''
  }
}

function canonicalPath(p) {
  const abs = resolve(p)
  try {
    return realpathSync(abs)
  } catch {
    return abs
  }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  const kib = bytes / 1024
  if (kib < 1024) return `${kib.toFixed(1)} KiB`
  const mib = kib / 1024
  if (mib < 1024) return `${mib.toFixed(1)} MiB`
  return `${(mib / 1024).toFixed(2)} GiB`
}

export function parseArgs(argv) {
  let apply = false
  let minAgeMin = DEFAULT_MIN_AGE_MIN
  let base = DEFAULT_BASE_REF
  let repo = process.cwd()
  const keep = []

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--apply') {
      apply = true
    } else if (arg === '--dry-run') {
      apply = false
    } else if (arg === '--keep') {
      const val = argv[++i]
      if (!val) throw new Error('--keep requires a worktree name, path, or branch')
      keep.push(val)
    } else if (arg.startsWith('--keep=')) {
      const val = arg.slice('--keep='.length)
      if (!val) throw new Error('--keep requires a worktree name, path, or branch')
      keep.push(val)
    } else if (arg === '--min-age-min') {
      const val = argv[++i]
      const n = Number(val)
      if (val === undefined || !Number.isFinite(n) || n < 0) {
        throw new Error('--min-age-min requires a non-negative number')
      }
      minAgeMin = n
    } else if (arg.startsWith('--min-age-min=')) {
      const val = arg.slice('--min-age-min='.length)
      const n = Number(val)
      if (!val || !Number.isFinite(n) || n < 0) {
        throw new Error('--min-age-min requires a non-negative number')
      }
      minAgeMin = n
    } else if (arg === '--base') {
      const val = argv[++i]
      if (!val) throw new Error('--base requires a git ref')
      base = val
    } else if (arg.startsWith('--base=')) {
      const val = arg.slice('--base='.length)
      if (!val) throw new Error('--base requires a git ref')
      base = val
    } else if (arg === '--repo') {
      const val = argv[++i]
      if (!val) throw new Error('--repo requires a directory path')
      repo = resolve(val)
    } else if (arg.startsWith('--repo=')) {
      const val = arg.slice('--repo='.length)
      if (!val) throw new Error('--repo requires a directory path')
      repo = resolve(val)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return { apply, keep, minAgeMin, base, repo }
}

/** Parses `git worktree list --porcelain` output into structured entries. */
export function parseWorktreeList(porcelain) {
  const entries = []
  let current = null

  const flush = () => {
    if (!current) return
    entries.push({ ...current, isMain: entries.length === 0 })
    current = null
  }

  for (const rawLine of porcelain.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (!line) {
      flush()
      continue
    }
    if (line.startsWith('worktree ')) {
      flush()
      current = {
        path: line.slice('worktree '.length),
        head: null,
        branch: null,
        detached: false,
        bare: false,
        locked: false,
        prunable: false
      }
    } else if (!current) {
      continue
    } else if (line.startsWith('HEAD ')) {
      current.head = line.slice('HEAD '.length).trim()
    } else if (line.startsWith('branch ')) {
      const ref = line.slice('branch '.length).trim()
      current.branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref
    } else if (line === 'detached') {
      current.detached = true
    } else if (line === 'bare') {
      current.bare = true
    } else if (line === 'locked' || line.startsWith('locked ')) {
      current.locked = true
    } else if (line === 'prunable' || line.startsWith('prunable ')) {
      current.prunable = true
    }
  }
  flush()
  return entries
}

function resolveWorktreeGitDir(wtPath) {
  const dotGit = join(wtPath, '.git')
  if (!existsSync(dotGit)) return null
  try {
    const st = statSync(dotGit)
    if (st.isDirectory()) return dotGit
    if (st.isFile()) {
      const text = readFileSync(dotGit, 'utf8')
      const m = /^gitdir:\s*(.+)$/m.exec(text)
      if (m) return resolve(wtPath, m[1].trim())
    }
  } catch {
    return null
  }
  return null
}

function hasIndexLock(wtPath, gitDir) {
  if (gitDir && existsSync(join(gitDir, 'index.lock'))) return true
  if (existsSync(join(wtPath, '.git', 'index.lock'))) return true
  return false
}

function latestWorktreeMtimeMs(wtPath, gitDir) {
  // Check worktree root and real state files only — not gitDir itself, since
  // background git/IDE tools can bump the directory mtime during read-only probes.
  const targets = [wtPath]
  if (gitDir) {
    targets.push(join(gitDir, 'index'), join(gitDir, 'HEAD'), join(gitDir, 'logs', 'HEAD'))
  }
  let latest = 0
  for (const t of targets) {
    try {
      const m = lstatSync(t).mtimeMs
      if (m > latest) latest = m
    } catch {
      // Optional file may not exist yet.
    }
  }
  return latest
}

function measureDirBytes(dirPath) {
  const res = spawnSync('du', ['-sk', dirPath], { encoding: 'utf8', stdio: 'pipe' })
  if (!res.error && res.status === 0) {
    const match = /^(\d+)/.exec(res.stdout.trim())
    if (match) return Number(match[1]) * 1024
  }
  return 0
}

/** Classifies every linked worktree into `eligible` or `skipped` with a reason. */
export function evaluateWorktrees({
  repo,
  cwd = process.cwd(),
  keep = [],
  minAgeMin = DEFAULT_MIN_AGE_MIN,
  base = DEFAULT_BASE_REF,
  nowMs = Date.now(),
  measureBytes = measureDirBytes
}) {
  const baseCheck = runGit(['rev-parse', '--verify', base], repo)
  if (baseCheck.status !== 0) {
    throw new Error(`Base ref "${base}" not found in ${repo}`)
  }

  const listRes = runGit(['worktree', 'list', '--porcelain'], repo)
  if (listRes.status !== 0) {
    throw new Error(`git worktree list failed: ${listRes.stderr.trim() || listRes.stdout.trim()}`)
  }

  const worktrees = parseWorktreeList(listRes.stdout)
  const keepSet = new Set(keep)
  const cwdCanon = canonicalPath(cwd)
  const minAgeMs = minAgeMin * 60_000

  const eligible = []
  const skipped = []

  for (const wt of worktrees) {
    const name = basename(wt.path)
    const wtCanon = canonicalPath(wt.path)
    const skip = (reason) => skipped.push({ ...wt, name, reason })

    if (wt.isMain) {
      skip('main')
      continue
    }
    if (wt.bare) {
      skip('bare')
      continue
    }
    if (wtCanon === cwdCanon) {
      skip('cwd')
      continue
    }
    if (keepSet.has(name) || keepSet.has(wt.path) || keepSet.has(wtCanon) || (wt.branch && keepSet.has(wt.branch))) {
      skip('keep')
      continue
    }
    if (!existsSync(wt.path)) {
      skip('missing')
      continue
    }

    const gitDir = resolveWorktreeGitDir(wt.path)
    if (wt.locked || hasIndexLock(wt.path, gitDir)) {
      skip('locked')
      continue
    }

    const mtimeMs = latestWorktreeMtimeMs(wt.path, gitDir)
    const ageMin = mtimeMs > 0 ? Math.max(0, (nowMs - mtimeMs) / 60_000) : Infinity
    if (minAgeMin > 0 && nowMs - mtimeMs < minAgeMs) {
      skip(`recent (${ageMin.toFixed(1)}m < ${minAgeMin}m)`)
      continue
    }

    if (!wt.head) {
      skip('unmerged')
      continue
    }
    const mergedRes = runGit(['merge-base', '--is-ancestor', wt.head, base], repo)
    if (mergedRes.status !== 0) {
      skip('unmerged')
      continue
    }

    const statusRes = runGit(['status', '--porcelain'], wt.path)
    if (statusRes.status !== 0) {
      skip('status-error')
      continue
    }
    if (statusRes.stdout.trim().length > 0) {
      skip('dirty')
      continue
    }

    eligible.push({
      ...wt,
      name,
      ageMin,
      bytes: measureBytes(wt.path)
    })
  }

  const reclaimableBytes = eligible.reduce((sum, wt) => sum + wt.bytes, 0)
  return { eligible, skipped, reclaimableBytes, totalWorktrees: worktrees.length }
}

/** Evaluates and optionally removes eligible worktrees and their merged local branches. */
export function pruneWorktrees(options) {
  const { apply = false, repo, base = DEFAULT_BASE_REF } = options
  const plan = evaluateWorktrees(options)
  const baseShort = base.startsWith('origin/') ? base.slice('origin/'.length) : base

  const removed = []
  const deletedBranches = []
  const branchSkipped = []
  const failed = []

  if (apply) {
    for (const wt of plan.eligible) {
      const rmRes = runGit(['worktree', 'remove', wt.path], repo)
      if (rmRes.status !== 0) {
        failed.push({
          name: wt.name,
          path: wt.path,
          error: (rmRes.stderr || rmRes.stdout).trim() || `exit ${rmRes.status}`
        })
        continue
      }
      removed.push(wt)

      if (wt.branch && wt.branch !== 'main' && wt.branch !== baseShort) {
        const brRes = runGit(['branch', '-d', wt.branch], repo)
        if (brRes.status === 0) {
          deletedBranches.push(wt.branch)
        } else {
          const msg = (brRes.stderr || brRes.stdout).trim()
          if (!/not found/i.test(msg)) {
            branchSkipped.push({ branch: wt.branch, reason: msg || `exit ${brRes.status}` })
          }
        }
      }
    }
  }

  return { ...plan, apply, removed, deletedBranches, branchSkipped, failed }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const mode = opts.apply ? 'APPLY' : 'DRY-RUN'
  const res = pruneWorktrees(opts)

  console.log(`prune-worktrees [${mode}] base=${opts.base} min-age-min=${opts.minAgeMin}`)
  console.log(`total=${res.totalWorktrees} eligible=${res.eligible.length} skipped=${res.skipped.length} reclaimable=${formatBytes(res.reclaimableBytes)}`)

  if (res.eligible.length > 0) {
    console.log('\nEligible:')
    for (const wt of res.eligible) {
      console.log(`  - ${wt.name}  ${formatBytes(wt.bytes).padStart(9)}  [${wt.branch ?? 'detached'}]  ${wt.path}`)
    }
  }

  if (res.skipped.length > 0) {
    console.log('\nSkipped:')
    for (const wt of res.skipped) {
      console.log(`  - ${wt.name}  (${wt.reason})  [${wt.branch ?? 'detached'}]`)
    }
  }

  if (opts.apply) {
    console.log(`\nRemoved worktrees: ${res.removed.length}/${res.eligible.length}`)
    console.log(`Deleted branches:  ${res.deletedBranches.length}`)
    if (res.branchSkipped.length > 0) {
      console.log('Branches kept:')
      for (const b of res.branchSkipped) console.log(`  - ${b.branch}: ${b.reason}`)
    }
    if (res.failed.length > 0) {
      console.log('Failed removals:')
      for (const f of res.failed) console.log(`  - ${f.name}: ${f.error}`)
      process.exitCode = 1
    }
  } else if (res.eligible.length > 0) {
    console.log('\nDry-run only. Pass --apply to remove eligible worktrees.')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
