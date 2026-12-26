import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  RELEASE_AUTHOR,
  bumpVersionFiles,
  nextPatchVersion,
  parseSemver
} from './bump-version.mjs'

export const AUTO_BUMP_SUBJECT_RE = /^chore\(release\): bump version to v(\d+\.\d+\.\d+(?:\.\d+)?)$/

export const ALLOWED_BUMP_FILES = Object.freeze([
  'package.json',
  'package-lock.json',
  'README.md',
  'AGENTS.md',
  'public/about/index.html'
])

const VALID_BRANCH_RE = /^[A-Za-z0-9-]+$/

export function isValidBranchName(branch, base = 'main') {
  if (typeof branch !== 'string' || !branch) return false
  if (branch === 'HEAD' || branch === base) return false
  return VALID_BRANCH_RE.test(branch)
}

export function isAutoBumpCommit(subject, changedFiles) {
  if (typeof subject !== 'string' || !AUTO_BUMP_SUBJECT_RE.test(subject.trim())) {
    return false
  }
  if (!Array.isArray(changedFiles) || changedFiles.length === 0) {
    return false
  }
  return changedFiles.every((file) => ALLOWED_BUMP_FILES.includes(file))
}

export function isNonFastForwardError(output) {
  if (typeof output !== 'string') return false
  return /(non-fast-forward|fetch first|failed to push some refs|stale info|atomic push failed)/i.test(output)
}

export function buildReleaseCommitEnv(baseEnv = process.env) {
  return {
    ...baseEnv,
    GIT_AUTHOR_NAME: RELEASE_AUTHOR.name,
    GIT_AUTHOR_EMAIL: RELEASE_AUTHOR.email,
    GIT_COMMITTER_NAME: RELEASE_AUTHOR.name,
    GIT_COMMITTER_EMAIL: RELEASE_AUTHOR.email
  }
}

export function buildCleanProdEnv(baseEnv = process.env) {
  const env = { ...baseEnv }
  delete env.NODE_ENV
  return env
}

function defaultExec(cmd, args, { cwd, env = process.env, inherit = false } = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe'
  })
  if (res.error) throw res.error
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? ''
  }
}

function runOrThrow(exec, cmd, args, opts = {}) {
  const res = exec(cmd, args, opts)
  if (res.status !== 0) {
    const detail = [res.stdout, res.stderr].filter(Boolean).join('\n').trim()
    throw new Error(`${cmd} ${args.join(' ')} failed (exit ${res.status})${detail ? `:\n${detail}` : ''}`)
  }
  return res
}

function git(exec, cwd, args, opts = {}) {
  return runOrThrow(exec, 'git', args, { cwd, ...opts })
}

function gitStatusOk(exec, cwd, args, opts = {}) {
  return exec('git', args, { cwd, ...opts })
}

function headIsAutoBumpCommit(exec, root) {
  const subject = git(exec, root, ['log', '-1', '--format=%s']).stdout.trim()
  const files = git(exec, root, ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'])
    .stdout.split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return isAutoBumpCommit(subject, files)
}

function readBaseVersion(exec, root, baseRef) {
  const raw = git(exec, root, ['show', `${baseRef}:package.json`]).stdout
  const pkg = JSON.parse(raw)
  parseSemver(pkg.version)
  return pkg.version
}

export async function mergePr(options = {}) {
  const {
    root: rawRoot = process.cwd(),
    remote = 'origin',
    base = 'main',
    dryRun = false,
    push = true,
    rebase = true,
    fetch = true,
    maxRetries = 2,
    fullVerify = false,
    skipBuild = false,
    skipChecks = false,
    skipDocsSync = false,
    syncDocsFn,
    exec = defaultExec,
    log = console.log
  } = options

  const root = resolve(rawRoot)
  const baseRef = `${remote}/${base}`
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

  // 1. Validate branch name
  const branch = git(exec, root, ['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim()
  if (!isValidBranchName(branch, base)) {
    throw new Error(
      `Invalid branch "${branch}". Must be a feature branch (not "${base}" or detached HEAD) named with letters, digits, and dashes only.`
    )
  }

  // 2. Require clean working tree
  const porcelain = git(exec, root, ['status', '--porcelain']).stdout.trim()
  if (porcelain.length > 0) {
    throw new Error(`Working tree is not clean. Commit or stash changes before running merge:pr:\n${porcelain}`)
  }

  // 3. Enforce .npmrc hygiene (never tracked)
  const trackedNpmrc = git(exec, root, ['ls-files', '.npmrc']).stdout.trim()
  if (trackedNpmrc.length > 0) {
    throw new Error('.npmrc is tracked in git; remove it from tracking before merging.')
  }

  const totalAttempts = push ? Math.max(1, maxRetries + 1) : 1

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    if (fetch) {
      log(`[merge:pr] Fetching ${remote}/${base}...`)
      git(exec, root, ['fetch', remote, base])
      // Best-effort refresh of remote feature branch ref for --force-with-lease
      gitStatusOk(exec, root, ['fetch', remote, branch])
    }

    const baseVersion = readBaseVersion(exec, root, baseRef)
    const nextVersion = nextPatchVersion(baseVersion)
    const hasStaleAutoBump = headIsAutoBumpCommit(exec, root)
    const countRef = hasStaleAutoBump ? 'HEAD~1' : 'HEAD'
    const aheadCount = Number(git(exec, root, ['rev-list', '--count', `${baseRef}..${countRef}`]).stdout.trim())

    if (aheadCount <= 0) {
      throw new Error(`Branch "${branch}" has no feature commits ahead of ${baseRef}.`)
    }

    const headPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const mergeBaseRes = gitStatusOk(exec, root, ['merge-base', baseRef, countRef])
    let forkVersion = baseVersion
    if (mergeBaseRes.status === 0) {
      try {
        forkVersion = readBaseVersion(exec, root, mergeBaseRes.stdout.trim())
      } catch {
        forkVersion = baseVersion
      }
    }
    if (!hasStaleAutoBump && headPkg.version !== forkVersion) {
      log(
        `[merge:pr] Note: branch package.json changed from ${forkVersion} to ${headPkg.version}; ` +
          `feature PRs should leave the version untouched. Normalizing to ${nextVersion}.`
      )
    }

    if (dryRun) {
      const preview = await bumpVersionFiles(root, {
        to: nextVersion,
        dryRun: true,
        skipDocsSync
      })
      const remoteBranchRef = `refs/remotes/${remote}/${branch}`
      const remoteBranchExists = gitStatusOk(exec, root, ['rev-parse', '--verify', remoteBranchRef]).status === 0
      const baseAlreadyMerged = gitStatusOk(exec, root, ['merge-base', '--is-ancestor', baseRef, countRef]).status === 0
      const remoteBranchIsAncestor =
        remoteBranchExists &&
        baseAlreadyMerged &&
        gitStatusOk(exec, root, ['merge-base', '--is-ancestor', remoteBranchRef, countRef]).status === 0
      const needsBranchSync = remoteBranchExists && !remoteBranchIsAncestor

      log(`[merge:pr --dry-run] Branch: ${branch} (${aheadCount} feature commit${aheadCount === 1 ? '' : 's'} ahead of ${baseRef})`)
      if (hasStaleAutoBump) {
        log('[merge:pr --dry-run] Existing auto-bump commit on HEAD would be replaced cleanly')
      }
      log(`[merge:pr --dry-run] Version: ${baseVersion} -> ${nextVersion}`)
      log(`[merge:pr --dry-run] Files: ${preview.changedFiles.join(', ')}`)
      log(`[merge:pr --dry-run] Author/Committer: ${RELEASE_AUTHOR.name} <${RELEASE_AUTHOR.email}>`)
      log(
        `[merge:pr --dry-run] Steps: ${[
          rebase ? `git rebase ${baseRef}` : null,
          `bump version -> ${nextVersion}`,
          skipDocsSync ? null : 'npm run docs:sync',
          skipChecks || skipBuild ? null : 'npm run build',
          skipChecks ? null : 'npm run check:release',
          skipChecks ? null : 'npm run docs:check',
          fullVerify && !skipChecks ? 'npm run typecheck && npm test && npm run check:budgets' : null,
          `git commit -m "chore(release): bump version to v${nextVersion}"`,
          push
            ? needsBranchSync
              ? `git push --atomic --force-with-lease ${remote} +HEAD:refs/heads/${branch} HEAD:refs/heads/${base}`
              : `git push ${remote} HEAD:refs/heads/${base}`
            : '(push skipped via --no-push)'
        ]
          .filter(Boolean)
          .join(' -> ')}`
      )
      return {
        dryRun: true,
        pushed: false,
        branch,
        base,
        remote,
        aheadCount,
        from: baseVersion,
        to: nextVersion,
        changedFiles: preview.changedFiles
      }
    }

    // Drop any previous auto-bump commit so rebasing onto moved origin/main never collides
    if (hasStaleAutoBump) {
      log('[merge:pr] Dropping previous auto-bump commit before rebasing...')
      git(exec, root, ['reset', '--hard', 'HEAD~1'])
    }

    // 4. Rebase onto latest origin/main
    if (rebase) {
      log(`[merge:pr] Rebasing ${branch} onto ${baseRef}...`)
      const rebaseRes = gitStatusOk(exec, root, ['rebase', baseRef], { env: buildReleaseCommitEnv() })
      if (rebaseRes.status !== 0) {
        gitStatusOk(exec, root, ['rebase', '--abort'])
        const detail = [rebaseRes.stdout, rebaseRes.stderr].filter(Boolean).join('\n').trim()
        throw new Error(
          `Rebase onto ${baseRef} conflicted and was aborted. Resolve conflicts manually, then re-run merge:pr.\n${detail}`
        )
      }
    } else {
      const anc = gitStatusOk(exec, root, ['merge-base', '--is-ancestor', baseRef, 'HEAD'])
      if (anc.status !== 0) {
        throw new Error(`${baseRef} is not an ancestor of HEAD; cannot fast-forward without rebasing.`)
      }
    }

    // 5. Bump version + lockfile + docs:sync
    log(`[merge:pr] Assigning patch version ${baseVersion} -> ${nextVersion}...`)
    const bumped = await bumpVersionFiles(root, {
      to: nextVersion,
      dryRun: false,
      skipDocsSync,
      syncDocsFn
    })

    // 6. Run build & release checks before committing
    if (!skipChecks) {
      const prodEnv = buildCleanProdEnv()
      if (!skipBuild) {
        log('[merge:pr] Running npm run build...')
        runOrThrow(exec, npmCmd, ['run', 'build'], { cwd: root, env: prodEnv, inherit: true })
      }
      log('[merge:pr] Running npm run check:release...')
      runOrThrow(exec, npmCmd, ['run', 'check:release'], { cwd: root, env: prodEnv, inherit: true })
      log('[merge:pr] Running npm run docs:check...')
      runOrThrow(exec, npmCmd, ['run', 'docs:check'], { cwd: root, env: prodEnv, inherit: true })
      if (fullVerify) {
        log('[merge:pr] Running full verification (typecheck, test, check:budgets)...')
        runOrThrow(exec, npmCmd, ['run', 'typecheck'], { cwd: root, env: prodEnv, inherit: true })
        runOrThrow(exec, npmCmd, ['test'], { cwd: root, env: prodEnv, inherit: true })
        runOrThrow(exec, npmCmd, ['run', 'check:budgets'], { cwd: root, env: prodEnv, inherit: true })
      }
    }

    // 7. Stage only allowed version/doc files and commit with mandatory author/committer
    const unexpectedBumpFiles = (bumped.changedFiles ?? []).filter((file) => !ALLOWED_BUMP_FILES.includes(file))
    if (unexpectedBumpFiles.length > 0) {
      throw new Error(
        `Refusing to omit synced file(s) outside ALLOWED_BUMP_FILES: ${unexpectedBumpFiles.join(', ')}. Update ALLOWED_BUMP_FILES in scripts/merge-pr.mjs.`
      )
    }
    const toStage = ALLOWED_BUMP_FILES.filter((file) => existsSync(join(root, file)))
    git(exec, root, ['add', '--', ...toStage])

    const stagedFiles = git(exec, root, ['diff', '--cached', '--name-only'])
      .stdout.split('\n')
      .map((s) => s.trim())
      .filter(Boolean)

    if (stagedFiles.includes('.npmrc')) {
      throw new Error('Refusing to commit .npmrc.')
    }
    if (stagedFiles.length === 0) {
      throw new Error(`No version files changed when bumping to ${nextVersion}.`)
    }

    const commitMsg = `chore(release): bump version to v${nextVersion}`
    log(`[merge:pr] Committing "${commitMsg}" as ${RELEASE_AUTHOR.name} <${RELEASE_AUTHOR.email}>...`)
    git(exec, root, ['commit', '-m', commitMsg], { env: buildReleaseCommitEnv() })

    const sha = git(exec, root, ['rev-parse', 'HEAD']).stdout.trim()

    // Ensure strict fast-forwardability relative to local remote-tracking baseRef
    git(exec, root, ['merge-base', '--is-ancestor', baseRef, 'HEAD'])

    if (!push) {
      log(`[merge:pr] Ready to fast-forward push ${sha.slice(0, 7)} (v${nextVersion}) to ${remote}/${base} (--no-push set).`)
      return {
        dryRun: false,
        pushed: false,
        branch,
        base,
        remote,
        from: baseVersion,
        to: nextVersion,
        sha,
        changedFiles: bumped.changedFiles,
        attempts: attempt + 1
      }
    }

    // 8. Strictly fast-forward push HEAD -> remote/base.
    // Only sync remote/branch when HEAD no longer contains it (i.e. after a rebase), so a
    // non-rebased PR avoids triggering a redundant pull_request workflow run.
    const remoteBranchRef = `refs/remotes/${remote}/${branch}`
    const remoteBranchCheck = gitStatusOk(exec, root, ['rev-parse', '--verify', remoteBranchRef])
    const remoteBranchAlreadyAncestor =
      remoteBranchCheck.status === 0 &&
      gitStatusOk(exec, root, ['merge-base', '--is-ancestor', remoteBranchRef, 'HEAD']).status === 0
    let pushArgs
    if (remoteBranchCheck.status === 0 && !remoteBranchAlreadyAncestor) {
      const oldBranchSha = remoteBranchCheck.stdout.trim()
      pushArgs = [
        'push',
        '--atomic',
        `--force-with-lease=refs/heads/${branch}:${oldBranchSha}`,
        remote,
        `+HEAD:refs/heads/${branch}`,
        `HEAD:refs/heads/${base}`
      ]
    } else {
      pushArgs = ['push', remote, `HEAD:refs/heads/${base}`]
    }

    log(`[merge:pr] Pushing fast-forward to ${remote}/${base} (v${nextVersion}, ${sha.slice(0, 7)})...`)
    const pushRes = gitStatusOk(exec, root, pushArgs)
    if (pushRes.status === 0) {
      log(`[merge:pr] Merged ${branch} -> ${remote}/${base} at ${sha} (v${nextVersion}).`)
      return {
        dryRun: false,
        pushed: true,
        branch,
        base,
        remote,
        from: baseVersion,
        to: nextVersion,
        sha,
        changedFiles: bumped.changedFiles,
        attempts: attempt + 1
      }
    }

    const pushOutput = [pushRes.stdout, pushRes.stderr].filter(Boolean).join('\n').trim()
    const canRetry = attempt < totalAttempts - 1 && isNonFastForwardError(pushOutput) && headIsAutoBumpCommit(exec, root)
    if (canRetry) {
      log(
        `[merge:pr] ${remote}/${base} moved concurrently; resetting auto-bump commit and retrying (${attempt + 2}/${totalAttempts})...`
      )
      git(exec, root, ['reset', '--hard', 'HEAD~1'])
      continue
    }

    throw new Error(`Fast-forward push to ${remote}/${base} failed:\n${pushOutput}`)
  }

  throw new Error(`Exceeded maximum retries (${maxRetries}) pushing to ${remote}/${base}.`)
}

export function parseMergeArgs(argv = process.argv.slice(2)) {
  const opts = {
    dryRun: false,
    push: true,
    rebase: true,
    fetch: true,
    fullVerify: false,
    skipBuild: false,
    skipChecks: false,
    skipDocsSync: false,
    remote: 'origin',
    base: 'main',
    maxRetries: 2,
    root: process.cwd(),
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--no-push') opts.push = false
    else if (arg === '--no-rebase') opts.rebase = false
    else if (arg === '--no-fetch') opts.fetch = false
    else if (arg === '--full-verify') opts.fullVerify = true
    else if (arg === '--skip-build') opts.skipBuild = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--remote' && argv[i + 1]) opts.remote = argv[++i]
    else if (arg.startsWith('--remote=')) opts.remote = arg.slice('--remote='.length)
    else if (arg === '--base' && argv[i + 1]) opts.base = argv[++i]
    else if (arg.startsWith('--base=')) opts.base = arg.slice('--base='.length)
    else if (arg === '--max-retries' && argv[i + 1]) opts.maxRetries = Number(argv[++i])
    else if (arg.startsWith('--max-retries=')) opts.maxRetries = Number(arg.slice('--max-retries='.length))
    else if (arg === '--root' && argv[i + 1]) opts.root = resolve(argv[++i])
    else if (arg.startsWith('--root=')) opts.root = resolve(arg.slice('--root='.length))
    else throw new Error(`Unknown argument: ${arg}`)
  }
  if (!Number.isInteger(opts.maxRetries) || opts.maxRetries < 0) {
    throw new Error(`Invalid --max-retries value: ${opts.maxRetries}`)
  }
  return opts
}

function printHelp() {
  console.log(`Usage: npm run merge:pr -- [options]

Rebases the current feature branch onto origin/main, auto-increments the patch
version in package.json and package-lock.json, runs docs:sync, verifies
build + check:release + docs:check, commits as ${RELEASE_AUTHOR.name} <${RELEASE_AUTHOR.email}>,
and fast-forward pushes to main (retrying automatically if origin/main moves).

Options:
  --dry-run            Preview rebase, version bump, checks and push without changing anything
  --no-push            Rebase, bump, verify and commit locally without pushing to remote
  --no-rebase          Skip git rebase (still requires origin/main to be an ancestor of HEAD)
  --no-fetch           Skip git fetch before reading origin/main
  --full-verify        Also run typecheck, npm test and check:budgets before committing
  --remote <name>      Git remote name (default: origin)
  --base <branch>      Base branch name (default: main)
  --max-retries <n>    Retries on concurrent main push rejection (default: 2)
  --root <dir>         Repository root directory (default: cwd)
  -h, --help           Show this help`)
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  try {
    const opts = parseMergeArgs()
    if (opts.help) {
      printHelp()
      process.exit(0)
    }
    await mergePr(opts)
  } catch (err) {
    console.error(`[merge:pr] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
}
