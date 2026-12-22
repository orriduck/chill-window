import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node helper script without TypeScript declaration file
import { evaluateWorktrees, parseArgs, parseWorktreeList, pruneWorktrees } from '../../scripts/prune-worktrees.mjs'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com'
    }
  }).trim()
}

function resolveGitDir(worktreePath: string): string {
  const text = readFileSync(join(worktreePath, '.git'), 'utf8')
  const match = /^gitdir:\s*(.+)$/m.exec(text)
  if (!match) throw new Error(`No gitdir in ${worktreePath}/.git`)
  return resolve(worktreePath, match[1].trim())
}

function setupFixture() {
  const root = makeTempDir('cw-prune-test-')
  const mainRepo = join(root, 'main')

  mkdirSync(mainRepo)
  git(['init', '-b', 'main'], mainRepo)
  writeFileSync(join(mainRepo, 'README.md'), 'hello\n')
  git(['add', 'README.md'], mainRepo)
  git(['commit', '-m', 'init'], mainRepo)

  // Add a merged branch commit to main.
  git(['checkout', '-b', 'feat-merged-clean'], mainRepo)
  writeFileSync(join(mainRepo, 'merged.txt'), 'done\n')
  git(['add', 'merged.txt'], mainRepo)
  git(['commit', '-m', 'merged work'], mainRepo)
  git(['checkout', 'main'], mainRepo)
  git(['merge', '--ff-only', 'feat-merged-clean'], mainRepo)
  // The pruner reads this base ref; no remote, clone or push is needed.
  git(['update-ref', 'refs/remotes/origin/main', 'HEAD'], mainRepo)

  const addWt = (name: string, branch?: string, detach = false) => {
    const wtPath = join(root, name)
    if (detach) {
      git(['worktree', 'add', '--detach', wtPath, 'origin/main'], mainRepo)
    } else if (branch) {
      git(['worktree', 'add', wtPath, '-b', branch, 'origin/main'], mainRepo)
    } else {
      git(['worktree', 'add', wtPath, 'feat-merged-clean'], mainRepo)
    }
    return wtPath
  }

  const mergedClean = addWt('wt-merged-clean')
  const mergedCwd = addWt('wt-cwd', 'feat-cwd')
  const mergedKeep = addWt('wt-keep', 'feat-keep')
  const mergedDetached = addWt('wt-detached', undefined, true)

  const unmerged = addWt('wt-unmerged', 'feat-unmerged')
  writeFileSync(join(unmerged, 'wip.txt'), 'unmerged\n')
  git(['add', 'wip.txt'], unmerged)
  git(['commit', '-m', 'unmerged work'], unmerged)

  const dirtyTracked = addWt('wt-dirty-tracked', 'feat-dirty-tracked')
  writeFileSync(join(dirtyTracked, 'README.md'), 'modified\n')

  const dirtyUntracked = addWt('wt-dirty-untracked', 'feat-dirty-untracked')
  writeFileSync(join(dirtyUntracked, 'scratch.txt'), 'untracked\n')

  const gitLocked = addWt('wt-locked', 'feat-locked')
  git(['worktree', 'lock', gitLocked], mainRepo)

  const indexLocked = addWt('wt-index-lock', 'feat-index-lock')
  writeFileSync(join(resolveGitDir(indexLocked), 'index.lock'), '')

  return {
    root,
    mainRepo,
    mergedClean,
    mergedCwd,
    mergedKeep,
    mergedDetached,
    unmerged,
    dirtyTracked,
    dirtyUntracked,
    gitLocked,
    indexLocked
  }
}

afterAll(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('prune-worktrees', () => {
  let fx: ReturnType<typeof setupFixture>
  // Classification is read-only. Share one real Git fixture until the final apply test.
  beforeAll(() => { fx = setupFixture() })
  it('parses CLI arguments and defaults to dry-run with 30m min age', () => {
    expect(parseArgs([])).toMatchObject({ apply: false, keep: [], minAgeMin: 30, base: 'origin/main' })
    expect(parseArgs(['--apply', '--keep', 'cw-a', '--keep=cw-b', '--min-age-min', '15'])).toMatchObject({
      apply: true,
      keep: ['cw-a', 'cw-b'],
      minAgeMin: 15
    })
  })

  it('parses git worktree list --porcelain output', () => {
    const parsed = parseWorktreeList([
      'worktree /repo/main',
      'HEAD 1111111',
      'branch refs/heads/main',
      '',
      'worktree /repo/wt-1',
      'HEAD 2222222',
      'branch refs/heads/feat-1',
      'locked active worker',
      '',
      'worktree /repo/wt-2',
      'HEAD 3333333',
      'detached',
      ''
    ].join('\n'))
    expect(parsed).toEqual([
      { path: '/repo/main', head: '1111111', branch: 'main', detached: false, bare: false, locked: false, prunable: false, isMain: true },
      { path: '/repo/wt-1', head: '2222222', branch: 'feat-1', detached: false, bare: false, locked: true, prunable: false, isMain: false },
      { path: '/repo/wt-2', head: '3333333', branch: null, detached: true, bare: false, locked: false, prunable: false, isMain: false }
    ])
  })

  it('skips recent worktrees when age is below minAgeMin', () => {
    const plan = evaluateWorktrees({
      repo: fx.mainRepo,
      cwd: fx.mergedCwd,
      keep: ['wt-keep'],
      minAgeMin: 30,
      measureBytes: () => 0
    })
    expect(plan.eligible).toHaveLength(0)
    const reasons = new Map<string, string>(plan.skipped.map((s: { name: string; reason: string }) => [s.name, s.reason]))
    expect(reasons.get('wt-merged-clean')).toMatch(/^recent /)
    expect(reasons.get('main')).toBe('main')
    expect(reasons.get('wt-cwd')).toBe('cwd')
    expect(reasons.get('wt-keep')).toBe('keep')
    expect(reasons.get('wt-locked')).toBe('locked')
    expect(reasons.get('wt-index-lock')).toBe('locked')
  })

  it('classifies merged/clean vs unmerged/dirty/locked/keep and applies safely without touching skipped worktrees', () => {
    const dryRun = pruneWorktrees({
      repo: fx.mainRepo,
      cwd: fx.mergedCwd,
      keep: ['wt-keep'],
      minAgeMin: 0,
      apply: false,
      measureBytes: () => 1024
    })

    expect(dryRun.eligible.map((w: { name: string }) => w.name).sort()).toEqual(['wt-detached', 'wt-merged-clean'])
    expect(dryRun.reclaimableBytes).toBe(2048)
    expect(dryRun.removed).toHaveLength(0)
    expect(existsSync(fx.mergedClean)).toBe(true)

    const reasons = new Map<string, string>(dryRun.skipped.map((s: { name: string; reason: string }) => [s.name, s.reason]))
    expect(reasons.get('main')).toBe('main')
    expect(reasons.get('wt-cwd')).toBe('cwd')
    expect(reasons.get('wt-keep')).toBe('keep')
    expect(reasons.get('wt-unmerged')).toBe('unmerged')
    expect(reasons.get('wt-dirty-tracked')).toBe('dirty')
    expect(reasons.get('wt-dirty-untracked')).toBe('dirty')
    expect(reasons.get('wt-locked')).toBe('locked')
    expect(reasons.get('wt-index-lock')).toBe('locked')

    const applied = pruneWorktrees({
      repo: fx.mainRepo,
      cwd: fx.mergedCwd,
      keep: ['wt-keep'],
      minAgeMin: 0,
      apply: true,
      measureBytes: () => 0
    })

    expect(applied.failed).toHaveLength(0)
    expect(applied.removed.map((w: { name: string }) => w.name).sort()).toEqual(['wt-detached', 'wt-merged-clean'])
    expect(applied.deletedBranches).toEqual(['feat-merged-clean'])
    expect(existsSync(fx.mergedClean)).toBe(false)
    expect(existsSync(fx.mergedDetached)).toBe(false)

    // All protected worktrees must remain intact.
    for (const p of [fx.mainRepo, fx.mergedCwd, fx.mergedKeep, fx.unmerged, fx.dirtyTracked, fx.dirtyUntracked, fx.gitLocked, fx.indexLocked]) {
      expect(existsSync(p)).toBe(true)
    }

    // Merged branch was deleted; unmerged branch still exists.
    const branches = git(['branch', '--list'], fx.mainRepo)
    expect(branches).not.toContain('feat-merged-clean')
    expect(branches).toContain('feat-unmerged')
    expect(branches).toContain('feat-keep')
  })
})
