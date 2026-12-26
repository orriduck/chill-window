import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const RELEASE_AUTHOR = Object.freeze({
  name: 'orriduck',
  email: '31749673+orriduck@users.noreply.github.com'
})

export const NPM_REGISTRY_PREFIX = 'https://registry.npmjs.org/'

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/

export function parseSemver(version) {
  if (typeof version !== 'string') {
    throw new Error(`Invalid version "${String(version)}": expected X.Y.S.P (or legacy X.Y.Z) string`)
  }
  const match = SEMVER_RE.exec(version.trim())
  if (!match) {
    throw new Error(`Invalid version "${version}": expected X.Y.S.P (or legacy X.Y.Z, digits only)`)
  }
  if (match[4] !== undefined) {
    return {
      major: Number(match[1]),
      minor: Number(match[2]),
      stations: Number(match[3]),
      patch: Number(match[4])
    }
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  }
}

export function nextPatchVersion(version) {
  const { major, minor, stations, patch } = parseSemver(version)
  if (stations !== undefined) {
    return `${major}.${minor}.${stations}.${patch + 1}`
  }
  return `${major}.${minor}.${patch + 1}`
}

function collectLegacyDepRegistries(deps, prefix, out) {
  if (!deps || typeof deps !== 'object') return
  for (const [name, entry] of Object.entries(deps)) {
    if (!entry || typeof entry !== 'object') continue
    const key = prefix ? `${prefix} > ${name}` : name
    if (typeof entry.resolved === 'string' && !entry.resolved.startsWith(NPM_REGISTRY_PREFIX)) {
      out.push({ pkg: key, resolved: entry.resolved })
    }
    if (entry.dependencies) {
      collectLegacyDepRegistries(entry.dependencies, key, out)
    }
  }
}

export function findInvalidLockfileRegistries(lockfile) {
  const bad = []
  if (lockfile?.packages && typeof lockfile.packages === 'object') {
    for (const [pkgPath, entry] of Object.entries(lockfile.packages)) {
      if (entry && typeof entry.resolved === 'string' && !entry.resolved.startsWith(NPM_REGISTRY_PREFIX)) {
        bad.push({ pkg: pkgPath || '<root>', resolved: entry.resolved })
      }
    }
  }
  if (lockfile?.dependencies && typeof lockfile.dependencies === 'object') {
    collectLegacyDepRegistries(lockfile.dependencies, '', bad)
  }
  return bad
}

export function assertCleanLockfileRegistries(lockfile) {
  const bad = findInvalidLockfileRegistries(lockfile)
  if (bad.length > 0) {
    const sample = bad
      .slice(0, 5)
      .map((item) => `${item.pkg} -> ${item.resolved}`)
      .join('; ')
    throw new Error(
      `package-lock.json contains ${bad.length} resolved URL(s) outside ${NPM_REGISTRY_PREFIX}: ${sample}`
    )
  }
}

export function updatePackageVersionText(rawText, nextVersion) {
  parseSemver(nextVersion)
  const parsed = JSON.parse(rawText)
  parseSemver(parsed.version)

  const replaced = rawText.replace(/^([ \t]*"version"\s*:\s*")([^"]+)(")/m, `$1${nextVersion}$3`)
  let out = replaced
  try {
    const reparsed = JSON.parse(replaced)
    if (reparsed.version !== nextVersion) {
      parsed.version = nextVersion
      out = `${JSON.stringify(parsed, null, 2)}\n`
    }
  } catch {
    parsed.version = nextVersion
    out = `${JSON.stringify(parsed, null, 2)}\n`
  }

  const verify = JSON.parse(out)
  if (verify.version !== nextVersion) {
    throw new Error(`Failed to update package.json version to ${nextVersion}`)
  }
  return out
}

export function updateLockfileVersionText(rawText, nextVersion) {
  parseSemver(nextVersion)
  const parsed = JSON.parse(rawText)
  parseSemver(parsed.version)
  assertCleanLockfileRegistries(parsed)

  let out = rawText
  // 1. Update top-level "version" (first 2-space-indented "version" field)
  let topMatched = false
  out = out.replace(/^( {2}"version"\s*:\s*")([^"]+)(")/m, (_m, p1, _old, p3) => {
    topMatched = true
    return `${p1}${nextVersion}${p3}`
  })

  // 2. Update packages[""].version if present
  const hasRootPkg = Boolean(parsed.packages && parsed.packages[''] && typeof parsed.packages[''].version === 'string')
  let rootPkgMatched = !hasRootPkg
  if (hasRootPkg) {
    out = out.replace(
      /(^[ \t]*"packages"\s*:\s*\{\r?\n[ \t]*""\s*:\s*\{[\s\S]*?^[ \t]*"version"\s*:\s*")([^"]+)(")/m,
      (_m, p1, _old, p3) => {
        rootPkgMatched = true
        return `${p1}${nextVersion}${p3}`
      }
    )
  }

  let needsFallback = !topMatched || !rootPkgMatched
  if (!needsFallback) {
    try {
      const check = JSON.parse(out)
      if (check.version !== nextVersion || (hasRootPkg && check.packages[''].version !== nextVersion)) {
        needsFallback = true
      }
    } catch {
      needsFallback = true
    }
  }

  if (needsFallback) {
    parsed.version = nextVersion
    if (hasRootPkg) parsed.packages[''].version = nextVersion
    out = `${JSON.stringify(parsed, null, 2)}\n`
  }

  const verified = JSON.parse(out)
  if (verified.version !== nextVersion || (hasRootPkg && verified.packages[''].version !== nextVersion)) {
    throw new Error(`Failed to update package-lock.json version to ${nextVersion}`)
  }
  assertCleanLockfileRegistries(verified)
  return out
}

export async function bumpVersionFiles(rootDir = process.cwd(), options = {}) {
  const root = resolve(rootDir)
  const { to, baseVersion, dryRun = false, skipDocsSync = false, syncDocsFn } = options

  const pkgPath = join(root, 'package.json')
  const lockPath = join(root, 'package-lock.json')

  if (!existsSync(pkgPath)) {
    throw new Error(`package.json not found in ${root}`)
  }
  const pkgRaw = readFileSync(pkgPath, 'utf8')
  const pkg = JSON.parse(pkgRaw)
  const from = pkg.version
  parseSemver(from)

  const target = to ? (parseSemver(to), to) : nextPatchVersion(baseVersion ?? from)
  const nextPkgRaw = updatePackageVersionText(pkgRaw, target)

  const hasLockfile = existsSync(lockPath)
  const lockRaw = hasLockfile ? readFileSync(lockPath, 'utf8') : null
  const nextLockRaw = hasLockfile ? updateLockfileVersionText(lockRaw, target) : null

  const changedFiles = []
  if (nextPkgRaw !== pkgRaw) changedFiles.push('package.json')
  if (hasLockfile && nextLockRaw !== lockRaw) changedFiles.push('package-lock.json')

  if (dryRun) {
    if (!skipDocsSync && existsSync(join(root, 'README.md'))) {
      changedFiles.push('README.md')
    }
    if (!skipDocsSync && existsSync(join(root, 'public/about/index.html'))) {
      changedFiles.push('public/about/index.html')
    }
    return { from, to: target, dryRun: true, changedFiles }
  }

  if (nextPkgRaw !== pkgRaw) writeFileSync(pkgPath, nextPkgRaw, 'utf8')
  if (hasLockfile && nextLockRaw !== lockRaw) writeFileSync(lockPath, nextLockRaw, 'utf8')

  if (!skipDocsSync) {
    const syncFn = syncDocsFn ?? (await import('./docs-sync.mjs')).syncDocs
    const prevNodeEnv = process.env.NODE_ENV
    let result
    try {
      result = await syncFn(root, { check: false })
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = prevNodeEnv
    }
    if (result?.problems?.length) {
      throw new Error(`docs:sync reported problems:\n- ${result.problems.join('\n- ')}`)
    }
    for (const file of result?.changed ?? []) {
      if (!changedFiles.includes(file)) changedFiles.push(file)
    }
  }

  return { from, to: target, dryRun: false, changedFiles }
}

export function parseBumpArgs(argv = process.argv.slice(2)) {
  const opts = {
    dryRun: false,
    skipDocsSync: false,
    to: undefined,
    baseVersion: undefined,
    root: process.cwd(),
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--skip-docs') opts.skipDocsSync = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--to' && argv[i + 1]) opts.to = argv[++i]
    else if (arg.startsWith('--to=')) opts.to = arg.slice('--to='.length)
    else if (arg === '--base' && argv[i + 1]) opts.baseVersion = argv[++i]
    else if (arg.startsWith('--base=')) opts.baseVersion = arg.slice('--base='.length)
    else if (arg === '--root' && argv[i + 1]) opts.root = resolve(argv[++i])
    else if (arg.startsWith('--root=')) opts.root = resolve(arg.slice('--root='.length))
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return opts
}

function printHelp() {
  console.log(`Usage: npm run version:bump -- [options]

Auto-increments the patch version in package.json and package-lock.json
(verifying every lockfile resolved URL uses ${NPM_REGISTRY_PREFIX}),
then runs docs:sync to keep README.md, AGENTS.md, and public/about/index.html in sync.

Options:
  --dry-run        Preview version bump and validate lockfile without editing files
  --to <version>   Set an explicit X.Y.S.P (or X.Y.Z) version instead of patch + 1
  --base <version> Compute next patch from <version> instead of current package.json
  --skip-docs      Skip running docs:sync
  --root <dir>     Repository root directory (default: cwd)
  -h, --help       Show this help`)
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  try {
    const opts = parseBumpArgs()
    if (opts.help) {
      printHelp()
      process.exit(0)
    }
    const result = await bumpVersionFiles(opts.root, opts)
    const mode = result.dryRun ? '[version:bump --dry-run]' : '[version:bump]'
    console.log(`${mode} ${result.from} -> ${result.to}`)
    console.log(`${mode} files: ${result.changedFiles.length ? result.changedFiles.join(', ') : '(unchanged)'}`)
  } catch (err) {
    console.error(`[version:bump] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
}
