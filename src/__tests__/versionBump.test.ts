import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  NPM_REGISTRY_PREFIX,
  RELEASE_AUTHOR,
  assertCleanLockfileRegistries,
  bumpVersionFiles,
  findInvalidLockfileRegistries,
  nextPatchVersion,
  parseSemver,
  updateLockfileVersionText,
  updatePackageVersionText
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../scripts/bump-version.mjs'
import {
  buildReleaseCommitEnv,
  isAutoBumpCommit,
  isNonFastForwardError,
  isValidBranchName,
  mergePr
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../scripts/merge-pr.mjs'

const ROOT = resolve(process.cwd())
const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function makeFixturePkg(version: string): string {
  return `${JSON.stringify(
    {
      name: 'chill-window',
      private: true,
      version,
      type: 'module'
    },
    null,
    2
  )}\n`
}

function makeFixtureLock(version: string, resolved = `${NPM_REGISTRY_PREFIX}three/-/three-0.187.0.tgz`): string {
  return `${JSON.stringify(
    {
      name: 'chill-window',
      version,
      lockfileVersion: 3,
      requires: true,
      packages: {
        '': {
          name: 'chill-window',
          version,
          dependencies: {
            three: '^0.187.0'
          }
        },
        'node_modules/three': {
          version: '0.187.0',
          resolved,
          integrity: 'sha512-example'
        }
      }
    },
    null,
    2
  )}\n`
}

function makeFixtureReadme(version: string): string {
  return `# Chill Window\n\nVersion <!-- docs:begin version -->${version}<!-- docs:end version -->\n`
}

function makeFixtureAbout(version: string): string {
  return `<!DOCTYPE html><html><body><span class="version-badge">v${version}</span></body></html>\n`
}

function syncFixtureDocs(rootDir: string) {
  const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8')) as { version: string }
  const changed: string[] = []
  const readmePath = join(rootDir, 'README.md')
  const before = readFileSync(readmePath, 'utf8')
  const after = before.replace(
    /<!-- docs:begin version -->.*?<!-- docs:end version -->/,
    `<!-- docs:begin version -->${pkg.version}<!-- docs:end version -->`
  )
  if (after !== before) {
    writeFileSync(readmePath, after, 'utf8')
    changed.push('README.md')
  }
  const aboutPath = join(rootDir, 'public/about/index.html')
  if (existsSync(aboutPath)) {
    const aboutBefore = readFileSync(aboutPath, 'utf8')
    const aboutAfter = makeFixtureAbout(pkg.version)
    if (aboutAfter !== aboutBefore) {
      writeFileSync(aboutPath, aboutAfter, 'utf8')
      changed.push('public/about/index.html')
    }
  }
  return Promise.resolve({ changed, problems: [] })
}

function runGit(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: buildReleaseCommitEnv()
  })
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('version bump helpers (scripts/bump-version.mjs)', () => {
  it('parses semver and increments patch version cleanly', () => {
    expect(parseSemver('2.4.119')).toEqual({ major: 2, minor: 4, patch: 119 })
    expect(nextPatchVersion('2.4.119')).toBe('2.4.120')
    expect(nextPatchVersion('0.0.0')).toBe('0.0.1')
    expect(() => parseSemver('2.4')).toThrow(/Invalid semver/)
    expect(() => parseSemver('v2.4.119')).toThrow(/Invalid semver/)
    expect(() => parseSemver('2.4.119-beta.1')).toThrow(/Invalid semver/)
  })

  it('rejects any package-lock.json resolved URL outside https://registry.npmjs.org/', () => {
    const clean = JSON.parse(makeFixtureLock('2.4.119'))
    expect(findInvalidLockfileRegistries(clean)).toEqual([])
    expect(() => assertCleanLockfileRegistries(clean)).not.toThrow()

    const dirty = JSON.parse(makeFixtureLock('2.4.119', 'https://private.codeartifact.example/npm/three.tgz'))
    expect(findInvalidLockfileRegistries(dirty)).toHaveLength(1)
    expect(() => assertCleanLockfileRegistries(dirty)).toThrow(/https:\/\/registry\.npmjs\.org\//)
  })

  it('updates package.json and package-lock.json with minimal diff and untouched dependency versions', () => {
    const pkgBefore = makeFixturePkg('2.4.119')
    const pkgAfter = updatePackageVersionText(pkgBefore, '2.4.120') as string
    expect(JSON.parse(pkgAfter).version).toBe('2.4.120')
    expect(pkgAfter.split('\n').filter((line: string, i: number) => line !== pkgBefore.split('\n')[i])).toEqual([
      '  "version": "2.4.120",'
    ])

    const lockBefore = makeFixtureLock('2.4.119')
    const lockAfter = updateLockfileVersionText(lockBefore, '2.4.120') as string
    const parsedLock = JSON.parse(lockAfter)
    expect(parsedLock.version).toBe('2.4.120')
    expect(parsedLock.packages[''].version).toBe('2.4.120')
    expect(parsedLock.packages['node_modules/three'].version).toBe('0.187.0')
    expect(parsedLock.packages['node_modules/three'].resolved).toBe(
      `${NPM_REGISTRY_PREFIX}three/-/three-0.187.0.tgz`
    )
    expect(lockAfter.split('\n').filter((line: string, i: number) => line !== lockBefore.split('\n')[i])).toHaveLength(2)
  })

  it('supports dry-run and real bumps in a temp directory without touching .npmrc', async () => {
    const dir = makeTempDir('cw-bump-')
    const pkgBefore = makeFixturePkg('2.4.119')
    const lockBefore = makeFixtureLock('2.4.119')
    const readmeBefore = makeFixtureReadme('2.4.119')
    writeFileSync(join(dir, 'package.json'), pkgBefore)
    writeFileSync(join(dir, 'package-lock.json'), lockBefore)
    writeFileSync(join(dir, 'README.md'), readmeBefore)

    const dry = await bumpVersionFiles(dir, { dryRun: true })
    expect(dry).toEqual({
      from: '2.4.119',
      to: '2.4.120',
      dryRun: true,
      changedFiles: ['package.json', 'package-lock.json', 'README.md']
    })
    expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe(pkgBefore)
    expect(readFileSync(join(dir, 'package-lock.json'), 'utf8')).toBe(lockBefore)
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe(readmeBefore)

    const prevNodeEnv = process.env.NODE_ENV
    const live = await bumpVersionFiles(dir, {
      dryRun: false,
      syncDocsFn: async (rootDir: string) => {
        // Simulate Vite createServer() mutating NODE_ENV to development during docs:sync
        process.env.NODE_ENV = 'development'
        return syncFixtureDocs(rootDir)
      }
    })
    expect(process.env.NODE_ENV).toBe(prevNodeEnv)
    expect(live.from).toBe('2.4.119')
    expect(live.to).toBe('2.4.120')
    expect(live.dryRun).toBe(false)
    expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version).toBe('2.4.120')
    const lockAfter = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'))
    expect(lockAfter.version).toBe('2.4.120')
    expect(lockAfter.packages[''].version).toBe('2.4.120')
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toContain('<!-- docs:begin version -->2.4.120<!-- docs:end version -->')
    expect(existsSync(join(dir, '.npmrc'))).toBe(false)
  })

  it('aborts without modifying package.json when lockfile has a non-npmjs registry', async () => {
    const dir = makeTempDir('cw-bad-lock-')
    const pkgBefore = makeFixturePkg('2.4.119')
    writeFileSync(join(dir, 'package.json'), pkgBefore)
    writeFileSync(join(dir, 'package-lock.json'), makeFixtureLock('2.4.119', 'https://mirror.internal/three.tgz'))

    await expect(bumpVersionFiles(dir, { dryRun: false, skipDocsSync: true })).rejects.toThrow(
      /registry\.npmjs\.org/
    )
    expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe(pkgBefore)
  })

  it('passes a real CLI --dry-run against the live repository without mutating files', () => {
    const pkgBefore = readFileSync(join(ROOT, 'package.json'), 'utf8')
    const lockBefore = readFileSync(join(ROOT, 'package-lock.json'), 'utf8')
    const current = (JSON.parse(pkgBefore) as { version: string }).version
    const expectedNext = nextPatchVersion(current)

    const res = spawnSync(process.execPath, [join(ROOT, 'scripts/bump-version.mjs'), '--dry-run'], {
      cwd: ROOT,
      encoding: 'utf8'
    })
    expect(res.status).toBe(0)
    expect(res.stdout).toContain(`${current} -> ${expectedNext}`)
    expect(readFileSync(join(ROOT, 'package.json'), 'utf8')).toBe(pkgBefore)
    expect(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')).toBe(lockBefore)
  }, 15_000)
})

describe('fast-forward merge helper (scripts/merge-pr.mjs)', () => {
  it('validates branch names, auto-bump commits, push errors and release author identity', () => {
    expect(isValidBranchName('tool-auto-patch-version')).toBe(true)
    expect(isValidBranchName('station-2-sargans')).toBe(true)
    expect(isValidBranchName('main')).toBe(false)
    expect(isValidBranchName('HEAD')).toBe(false)
    expect(isValidBranchName('orriduck/cw-tool-autoversion')).toBe(false)
    expect(isValidBranchName('feat_underscore')).toBe(false)

    expect(
      isAutoBumpCommit('chore(release): bump version to v2.4.120', [
        'package.json',
        'package-lock.json',
        'README.md',
        'public/about/index.html'
      ])
    ).toBe(true)
    expect(isAutoBumpCommit('chore(release): bump version to v2.4.120', ['package.json', 'src/index.ts'])).toBe(false)
    expect(isAutoBumpCommit('feat(stations): add kit', ['package.json'])).toBe(false)

    expect(isNonFastForwardError('! [rejected] HEAD -> main (fetch first)')).toBe(true)
    expect(isNonFastForwardError('error: atomic push failed for ref refs/heads/main')).toBe(true)
    expect(isNonFastForwardError('Permission denied (publickey)')).toBe(false)

    const env = buildReleaseCommitEnv({})
    expect(env.GIT_AUTHOR_NAME).toBe(RELEASE_AUTHOR.name)
    expect(env.GIT_AUTHOR_EMAIL).toBe(RELEASE_AUTHOR.email)
    expect(env.GIT_COMMITTER_NAME).toBe(RELEASE_AUTHOR.name)
    expect(env.GIT_COMMITTER_EMAIL).toBe(RELEASE_AUTHOR.email)
  })

  it('rebases parallel PR branches, assigns sequential patch versions, handles stale bump retries and rejects .npmrc', async () => {
    const sandbox = makeTempDir('cw-merge-git-')
    const bare = join(sandbox, 'origin.git')
    const workerA = join(sandbox, 'worker-a')
    const workerB = join(sandbox, 'worker-b')

    execFileSync('git', ['init', '--bare', bare], { stdio: 'pipe' })
    execFileSync('git', ['clone', bare, workerA], { stdio: 'pipe' })
    runGit(workerA, ['checkout', '-b', 'main'])
    writeFileSync(join(workerA, 'package.json'), makeFixturePkg('2.4.119'))
    writeFileSync(join(workerA, 'package-lock.json'), makeFixtureLock('2.4.119'))
    writeFileSync(join(workerA, 'README.md'), makeFixtureReadme('2.4.119'))
    mkdirSync(join(workerA, 'public/about'), { recursive: true })
    writeFileSync(join(workerA, 'public/about/index.html'), makeFixtureAbout('2.4.119'))
    runGit(workerA, ['add', 'package.json', 'package-lock.json', 'README.md', 'public/about/index.html'])
    runGit(workerA, ['commit', '-m', 'chore: initial baseline v2.4.119'])
    runGit(workerA, ['push', '-u', 'origin', 'main'])

    // Clone second parallel worker off v2.4.119
    execFileSync('git', ['clone', bare, workerB], { stdio: 'pipe' })
    runGit(workerB, ['checkout', 'main'])

    // Worker A and Worker B make parallel feature branches WITHOUT touching versions
    runGit(workerA, ['checkout', '-b', 'station-alpha'])
    writeFileSync(join(workerA, 'alpha.txt'), 'station alpha\n')
    runGit(workerA, ['add', 'alpha.txt'])
    runGit(workerA, ['commit', '-m', 'feat(alpha): add station alpha'])
    runGit(workerA, ['push', '-u', 'origin', 'station-alpha'])

    runGit(workerB, ['checkout', '-b', 'station-beta'])
    writeFileSync(join(workerB, 'beta.txt'), 'station beta\n')
    runGit(workerB, ['add', 'beta.txt'])
    runGit(workerB, ['commit', '-m', 'feat(beta): add station beta'])
    runGit(workerB, ['push', '-u', 'origin', 'station-beta'])

    // 1. Dry-run on Worker A leaves repo untouched
    const dryLogs: string[] = []
    const dry = await mergePr({
      root: workerA,
      dryRun: true,
      skipChecks: true,
      log: (msg: string) => dryLogs.push(msg)
    })
    expect(dry.dryRun).toBe(true)
    expect(dry.from).toBe('2.4.119')
    expect(dry.to).toBe('2.4.120')
    expect(JSON.parse(readFileSync(join(workerA, 'package.json'), 'utf8')).version).toBe('2.4.119')
    expect(dry.changedFiles).toContain('public/about/index.html')
    expect(dryLogs.some((l) => l.includes('2.4.119 -> 2.4.120'))).toBe(true)

    // 2. Real merge on Worker A (not rebased -> pushes HEAD:main directly without redundant branch force-push)
    const resA = await mergePr({
      root: workerA,
      skipChecks: true,
      syncDocsFn: syncFixtureDocs,
      log: () => {}
    })
    expect(resA.pushed).toBe(true)
    expect(resA.from).toBe('2.4.119')
    expect(resA.to).toBe('2.4.120')
    expect(runGit(workerA, ['log', '-1', '--format=%an <%ae> | %cn <%ce> | %s']).trim()).toBe(
      `${RELEASE_AUTHOR.name} <${RELEASE_AUTHOR.email}> | ${RELEASE_AUTHOR.name} <${RELEASE_AUTHOR.email}> | chore(release): bump version to v2.4.120`
    )
    expect(runGit(workerA, ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD']).trim().split('\n').sort()).toEqual([
      'README.md',
      'package-lock.json',
      'package.json',
      'public/about/index.html'
    ])
    expect(runGit(workerA, ['status', '--porcelain']).trim()).toBe('')
    expect(readFileSync(join(workerA, 'public/about/index.html'), 'utf8')).toContain('v2.4.120')
    expect(runGit(workerA, ['rev-parse', 'origin/main']).trim()).toBe(resA.sha)
    // origin/station-alpha is an ancestor of origin/main so GitHub marks the PR merged without re-triggering PR CI
    runGit(workerA, ['merge-base', '--is-ancestor', 'origin/station-alpha', 'origin/main'])

    // 3. Real merge on parallel Worker B (which started on 2.4.119) -> cleanly rebases onto 2.4.120 and assigns 2.4.121
    const resB = await mergePr({
      root: workerB,
      skipChecks: true,
      syncDocsFn: syncFixtureDocs,
      log: () => {}
    })
    expect(resB.pushed).toBe(true)
    expect(resB.from).toBe('2.4.120')
    expect(resB.to).toBe('2.4.121')
    expect(JSON.parse(readFileSync(join(workerB, 'package.json'), 'utf8')).version).toBe('2.4.121')
    expect(readFileSync(join(workerB, 'README.md'), 'utf8')).toContain('2.4.121')
    expect(readFileSync(join(workerB, 'public/about/index.html'), 'utf8')).toContain('v2.4.121')
    expect(runGit(workerB, ['status', '--porcelain']).trim()).toBe('')
    expect(existsSync(join(workerB, 'alpha.txt'))).toBe(true)
    expect(existsSync(join(workerB, 'beta.txt'))).toBe(true)
    expect(runGit(workerB, ['rev-parse', 'origin/main']).trim()).toBe(resB.sha)
    expect(runGit(workerB, ['rev-parse', 'origin/station-beta']).trim()).toBe(resB.sha)

    // 4. Stale auto-bump commit recovery (simulates a previous rejected push on a moved origin/main)
    runGit(workerA, ['checkout', '-b', 'station-gamma', 'origin/station-alpha'])
    writeFileSync(join(workerA, 'gamma.txt'), 'station gamma\n')
    runGit(workerA, ['add', 'gamma.txt'])
    runGit(workerA, ['commit', '-m', 'feat(gamma): add station gamma'])
    // Create a local bump with --no-push based on stale 2.4.120 before fetching 2.4.121
    const pre = await mergePr({
      root: workerA,
      fetch: false,
      push: false,
      skipChecks: true,
      syncDocsFn: syncFixtureDocs,
      log: () => {}
    })
    expect(pre.to).toBe('2.4.121')
    // Now run full mergePr with fetch: true -> drops stale 2.4.121 bump, rebases on 2.4.121, assigns 2.4.122
    const resC = await mergePr({
      root: workerA,
      skipChecks: true,
      syncDocsFn: syncFixtureDocs,
      log: () => {}
    })
    expect(resC.pushed).toBe(true)
    expect(resC.from).toBe('2.4.121')
    expect(resC.to).toBe('2.4.122')
    expect(runGit(workerA, ['rev-parse', 'origin/main']).trim()).toBe(resC.sha)

    // 5. Mid-flight concurrent push to origin/main triggers automatic rebase + re-bump + retry
    runGit(workerB, ['checkout', '-b', 'station-delta', 'origin/main'])
    writeFileSync(join(workerB, 'delta.txt'), 'station delta\n')
    runGit(workerB, ['add', 'delta.txt'])
    runGit(workerB, ['commit', '-m', 'feat(delta): add station delta'])
    runGit(workerB, ['push', '-u', 'origin', 'station-delta'])

    let injectedRace = false
    const raceExec = (cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; inherit?: boolean } = {}) => {
      if (!injectedRace && cmd === 'git' && args[0] === 'push') {
        injectedRace = true
        // Another worker lands v2.4.123 on origin/main right before workerB pushes!
        runGit(workerA, ['fetch', 'origin', 'main'])
        runGit(workerA, ['checkout', '-b', 'racer-1', 'origin/main'])
        writeFileSync(join(workerA, 'racer.txt'), 'racer\n')
        writeFileSync(join(workerA, 'package.json'), makeFixturePkg('2.4.123'))
        writeFileSync(join(workerA, 'package-lock.json'), makeFixtureLock('2.4.123'))
        writeFileSync(join(workerA, 'README.md'), makeFixtureReadme('2.4.123'))
        writeFileSync(join(workerA, 'public/about/index.html'), makeFixtureAbout('2.4.123'))
        runGit(workerA, ['add', 'racer.txt', 'package.json', 'package-lock.json', 'README.md', 'public/about/index.html'])
        runGit(workerA, ['commit', '-m', 'chore(release): concurrent landing v2.4.123'])
        runGit(workerA, ['push', 'origin', 'HEAD:refs/heads/main'])
      }
      const res = spawnSync(cmd, args, {
        cwd: opts.cwd,
        env: opts.env ?? process.env,
        encoding: 'utf8',
        stdio: 'pipe'
      })
      if (res.error) throw res.error
      return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' }
    }

    const resDelta = await mergePr({
      root: workerB,
      skipChecks: true,
      syncDocsFn: syncFixtureDocs,
      exec: raceExec,
      log: () => {}
    })
    expect(injectedRace).toBe(true)
    expect(resDelta.pushed).toBe(true)
    expect(resDelta.attempts).toBe(2)
    expect(resDelta.from).toBe('2.4.123')
    expect(resDelta.to).toBe('2.4.124')
    expect(readFileSync(join(workerB, 'public/about/index.html'), 'utf8')).toContain('v2.4.124')
    expect(runGit(workerB, ['status', '--porcelain']).trim()).toBe('')
    expect(existsSync(join(workerB, 'racer.txt'))).toBe(true)
    expect(existsSync(join(workerB, 'delta.txt'))).toBe(true)
    expect(runGit(workerB, ['rev-parse', 'origin/main']).trim()).toBe(resDelta.sha)

    // 6. Tracked .npmrc is rejected cleanly
    runGit(workerA, ['checkout', '-b', 'bad-npmrc', 'origin/main'])
    writeFileSync(join(workerA, '.npmrc'), 'registry=https://bad.example/\n')
    runGit(workerA, ['add', '.npmrc'])
    runGit(workerA, ['commit', '-m', 'chore: add npmrc'])
    await expect(mergePr({ root: workerA, dryRun: true, skipChecks: true, log: () => {} })).rejects.toThrow(
      /\.npmrc is tracked/
    )
  }, 30_000)
})
