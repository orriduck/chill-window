import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  NPM_REGISTRY_PREFIX,
  RELEASE_AUTHOR,
  assertCleanLockfileRegistries,
  bumpVersionFiles,
  findInvalidLockfileRegistries,
  updateLockfileVersionText,
  updatePackageVersionText
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../scripts/bump-version.mjs'
import {
  buildReleaseCommitEnv,
  isAutoBumpCommit,
  isNonFastForwardError,
  isValidBranchName  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../scripts/merge-pr.mjs'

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

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('version bump helpers (scripts/bump-version.mjs)', () => {
  it('rejects any package-lock.json resolved URL outside https://registry.npmjs.org/', () => {
    const clean = JSON.parse(makeFixtureLock('2.4.119'))
    expect(findInvalidLockfileRegistries(clean)).toEqual([])
    expect(() => assertCleanLockfileRegistries(clean)).not.toThrow()

    const dirty = JSON.parse(makeFixtureLock('2.4.119', 'https://private.codeartifact.example/npm/three.tgz'))
    expect(findInvalidLockfileRegistries(dirty)).toHaveLength(1)
    expect(() => assertCleanLockfileRegistries(dirty)).toThrow(/https:\/\/registry\.npmjs\.org\//)
  })

  it('updates package.json and package-lock.json with minimal diff for 4-part major.feature.openStations.patch versions', () => {
    const pkgBefore = makeFixturePkg('2.4.23.0')
    const pkgAfter = updatePackageVersionText(pkgBefore, '2.4.23.1') as string
    expect(JSON.parse(pkgAfter).version).toBe('2.4.23.1')
    expect(pkgAfter.split('\n').filter((line: string, i: number) => line !== pkgBefore.split('\n')[i])).toEqual([
      '  "version": "2.4.23.1",'
    ])

    const lockBefore = makeFixtureLock('2.4.23.0')
    const lockAfter = updateLockfileVersionText(lockBefore, '2.4.23.1') as string
    const parsedLock = JSON.parse(lockAfter)
    expect(parsedLock.version).toBe('2.4.23.1')
    expect(parsedLock.packages[''].version).toBe('2.4.23.1')
    expect(parsedLock.packages['node_modules/three'].version).toBe('0.187.0')
    expect(lockAfter.split('\n').filter((line: string, i: number) => line !== lockBefore.split('\n')[i])).toHaveLength(2)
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
      isAutoBumpCommit('chore(release): bump version to v2.4.23.1', [
        'package.json',
        'package-lock.json',
        'README.md',
        'public/about/index.html'
      ])
    ).toBe(true)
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
})
