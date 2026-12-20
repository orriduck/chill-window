import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO_URL = 'https://github.com/orriduck/chill-window'

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeRepoUrl(meta) {
  if (typeof meta.homepage === 'string' && /^https?:\/\//i.test(meta.homepage)) {
    return meta.homepage.replace(/#readme$/i, '')
  }
  const repo = typeof meta.repository === 'string' ? meta.repository : meta.repository?.url
  if (typeof repo === 'string' && repo.length > 0) {
    if (repo.startsWith('github:')) {
      return `https://github.com/${repo.slice('github:'.length)}`
    }
    const cleaned = repo.replace(/^git\+/, '').replace(/\.git$/, '')
    if (/^https?:\/\//i.test(cleaned)) {
      const dir = typeof meta.repository === 'object' && meta.repository?.directory
      return dir ? `${cleaned}/tree/main/${dir}` : cleaned
    }
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
      return `https://github.com/${repo}`
    }
  }
  return `https://www.npmjs.com/package/${meta.name}`
}

function extractCopyright(pkgDir) {
  if (!existsSync(pkgDir)) return ''
  let files = []
  try {
    files = readdirSync(pkgDir).filter((f) => /^licen[cs]e/i.test(f)).sort()
  } catch {
    return ''
  }
  for (const file of files) {
    try {
      const text = readFileSync(join(pkgDir, file), 'utf8')
      const line = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => /^(?:copyright\b|\(c\)\s*\d|©\s*\d)/i.test(l) && !/licensor|copyright owner/i.test(l))
      if (line) return line
    } catch {
      // ignore unreadable license file
    }
  }
  return ''
}

function readPackageMetadata(root, lock, name, fallbackRange) {
  const pkgDir = join(root, 'node_modules', name)
  const pkgJsonPath = join(pkgDir, 'package.json')
  const lockEntry = lock?.packages?.[`node_modules/${name}`]

  let meta = null
  if (existsSync(pkgJsonPath)) {
    meta = JSON.parse(readFileSync(pkgJsonPath, 'utf8'))
  }
  const version = meta?.version ?? lockEntry?.version ?? fallbackRange.replace(/^[\^~]/, '')
  const license = meta?.license ?? lockEntry?.license ?? 'See package'
  const url = meta ? normalizeRepoUrl({ ...meta, name }) : `https://www.npmjs.com/package/${name}`
  const copyright = extractCopyright(pkgDir)
  const description = typeof meta?.description === 'string' ? meta.description.trim() : ''
  return { name, version, license, url, copyright, description }
}

function countStationKits(root) {
  const dir = join(root, 'public', 'stations')
  if (!existsSync(dir)) return 0
  return readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json')).length
}

function readOpen3dCatalog(root) {
  const p = join(root, 'tools', 'station-refs', 'catalog', 'open-3d.json')
  if (!existsSync(p)) return []
  const parsed = JSON.parse(readFileSync(p, 'utf8'))
  return Array.isArray(parsed.datasets) ? parsed.datasets : []
}

function readHorizonManifest(root) {
  const p = join(root, 'docs', 'landscape', 'horizons', 'pilot-pack', 'manifest.json')
  if (!existsSync(p)) return null
  return JSON.parse(readFileSync(p, 'utf8'))
}

export function parseThirdPartyNotices(markdown) {
  if (!markdown) return []
  const sections = []
  const headingRe = /^##\s+(.+)$/gm
  const matches = [...markdown.matchAll(headingRe)]
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i][0].length
    const end = i + 1 < matches.length ? matches[i + 1].index : markdown.length
    const title = matches[i][1].replace(/`/g, '').trim()
    const body = markdown.slice(start, end)
    const upstreamMatch = body.match(/^-\s*Upstream:\s*(\S+)/m)
    const refMatch = body.match(/^-\s*Referenced in:\s*(.+)$/m)
    const codeMatch = body.match(/```(?:text)?\r?\n([\s\S]*?)```/)
    const licenseText = codeMatch ? codeMatch[1].trim() : ''
    const firstLine = licenseText.split(/\r?\n/)[0]?.trim() ?? ''
    const license = /^MIT License\b/i.test(firstLine)
      ? 'MIT'
      : /^Apache License/i.test(firstLine)
        ? 'Apache-2.0'
        : /^BSD/i.test(firstLine)
          ? 'BSD'
          : 'Notice'
    const copyright =
      licenseText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => /^copyright\b/i.test(l)) ?? ''
    sections.push({
      title,
      url: upstreamMatch && /^https?:\/\//i.test(upstreamMatch[1]) ? upstreamMatch[1] : null,
      detail: refMatch ? refMatch[1].replace(/`/g, '').trim() : '',
      license,
      copyright,
      licenseText
    })
  }
  return sections
}

function readThirdPartyNotices(root) {
  const p = join(root, 'THIRD_PARTY_NOTICES.md')
  if (!existsSync(p)) return []
  return parseThirdPartyNotices(readFileSync(p, 'utf8'))
}

export function collectAboutData(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const lockPath = join(root, 'package-lock.json')
  const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null

  const runtimeDeps = Object.keys(pkg.dependencies ?? {})
    .sort()
    .map((name) => readPackageMetadata(root, lock, name, pkg.dependencies[name]))

  const devDeps = Object.keys(pkg.devDependencies ?? {})
    .sort()
    .map((name) => readPackageMetadata(root, lock, name, pkg.devDependencies[name]))

  const stationKitCount = countStationKits(root)
  const open3dDatasets = readOpen3dCatalog(root)
  const horizonManifest = readHorizonManifest(root)
  const thirdPartyNotices = readThirdPartyNotices(root)

  const dataAttributions = [
    {
      name: 'OpenStreetMap & Geofabrik',
      license: 'ODbL 1.0',
      url: 'https://www.openstreetmap.org/copyright',
      detail: `© OpenStreetMap contributors. Used for the global rail corridor, Lujiazui skyline positions, and ${stationKitCount} station surroundings kits built from Geofabrik regional extracts and public Overpass mirrors.`
    },
    {
      name: 'AWS Open Data Terrain Tiles (Mapzen Terrarium)',
      license: 'Open Data',
      url: 'https://registry.opendata.aws/terrain-tiles/',
      detail: 'Zoom-12 elevation tiles used offline in the station reference pipeline to estimate terrain silhouettes and visibility from the track.'
    },
    {
      name: 'Natural Earth (110m)',
      license: 'Public Domain',
      url: 'https://www.naturalearthdata.com/about/terms-of-use/',
      detail: 'Simplified equirectangular world land silhouettes rendered inside the Global Rail Atlas.'
    },
    {
      name: 'Poly Haven',
      license: 'CC0 1.0',
      url: 'https://polyhaven.com/license',
      detail: 'Photo-scanned KTX2 ground textures (Gray Rocks by Dimitrios Savva; Gravel Ground 01 and Forrest Ground 01 by Rob Tuytel), plus Fir Tree 01 twig atlas, Pine Bark, and Trident Maple Bark.'
    },
    {
      name: 'ambientCG',
      license: 'CC0 1.0',
      url: 'https://docs.ambientcg.com/license/',
      detail: 'Leaf photo atlases LeafSet024 (birch) and LeafSet027 (maple), composited onto botanical foliage cards.'
    },
    {
      name: 'Wikimedia Commons',
      license: 'Per file (CC0 / CC BY / CC BY-SA)',
      url: 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia',
      detail: 'Used strictly as visual reference for rolling-stock proportions, station architecture, and regional scenery; photos are linked in repository docs and not redistributed in the app.'
    },
    {
      name: 'Panoramax',
      license: 'Open licence (per picture)',
      url: 'https://panoramax.fr/',
      detail: 'Street-level open photography linked as visual reference in station reference notes; not redistributed in the app.'
    }
  ]

  const bundledComponents = [
    {
      name: 'Basis Universal Transcoder',
      license: 'Apache-2.0',
      url: 'https://github.com/BinomialLLC/basis_universal',
      detail: 'WebAssembly KTX2 texture transcoder (basis_transcoder.js & basis_transcoder.wasm) served from three/examples/jsm/libs/basis at /basis/.'
    },
    {
      name: 'Three.js Grassworks (v1.3.0)',
      license: 'Commercial',
      url: null,
      detail: 'Commercial license, included in the deployed build, source not in this repo. Checked out at build time by CI via private deploy key; local checkouts and forks without vendor/grassworks fall back to the built-in GroundCoverRing grass.'
    }
  ]

  return {
    name: 'Chill Window',
    version: pkg.version,
    repoUrl: REPO_URL,
    runtimeDeps,
    devDeps,
    bundledComponents,
    thirdPartyNotices,
    dataAttributions,
    open3dDatasets,
    horizonItemCount: Array.isArray(horizonManifest?.items) ? horizonManifest.items.length : 0
  }
}

function renderDepRow(dep) {
  const copyright = dep.copyright
    ? `<div class="item-meta">${escapeHtml(dep.copyright)}</div>`
    : ''
  return `          <li class="row">
            <div class="row-main">
              <a class="row-title" href="${escapeHtml(dep.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(dep.name)}</a>
              <span class="row-version">v${escapeHtml(dep.version)}</span>
              ${copyright}
            </div>
            <span class="license-pill">${escapeHtml(dep.license)}</span>
          </li>`
}

function renderAttributionRow(item) {
  const titleHtml = item.url
    ? `<a class="row-title" href="${escapeHtml(item.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(item.name)}</a>`
    : `<span class="row-title">${escapeHtml(item.name)}</span>`
  return `          <li class="row row-stack">
            <div class="row-top">
              ${titleHtml}
              <span class="license-pill">${escapeHtml(item.license)}</span>
            </div>
            <p class="row-desc">${escapeHtml(item.detail)}</p>
          </li>`
}

function renderThirdPartyNoticeRow(item) {
  const titleHtml = item.url
    ? `<a class="row-title" href="${escapeHtml(item.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(item.title)}</a>`
    : `<span class="row-title">${escapeHtml(item.title)}</span>`
  const copyrightHtml = item.copyright
    ? `<div class="item-meta">${escapeHtml(item.copyright)}</div>`
    : ''
  const detailHtml = item.detail
    ? `<p class="row-desc">${escapeHtml(item.detail)}</p>`
    : ''
  const licenseDetails = item.licenseText
    ? `\n            <details class="notice-license">\n              <summary>View ${escapeHtml(item.license)} license text</summary>\n              <pre class="license-pre">${escapeHtml(item.licenseText)}</pre>\n            </details>`
    : ''
  return `          <li class="row row-stack">
            <div class="row-top">
              <div class="row-main">
                ${titleHtml}
                ${copyrightHtml}
              </div>
              <span class="license-pill">${escapeHtml(item.license)}</span>
            </div>
            ${detailHtml}${licenseDetails}
          </li>`
}

export function renderAboutHtml(rootDir = process.cwd()) {
  const data = collectAboutData(rootDir)
  const runtimeRows = data.runtimeDeps.map(renderDepRow).join('\n')
  const bundledRows = data.bundledComponents.map(renderAttributionRow).join('\n')
  const noticeRows = data.thirdPartyNotices.map(renderThirdPartyNoticeRow).join('\n')
  const dataRows = data.dataAttributions.map(renderAttributionRow).join('\n')
  const devRows = data.devDeps.map(renderDepRow).join('\n')

  const noticesBlock = data.thirdPartyNotices.length
    ? `\n          <div class="section-head sub-head">\n            <h3 class="sub-heading">Third-Party Notices</h3>\n            <span class="section-count">${data.thirdPartyNotices.length} ${data.thirdPartyNotices.length === 1 ? 'notice' : 'notices'}</span>\n          </div>\n          <ul class="list">\n${noticeRows}\n          </ul>`
    : ''

  const open3dRows = data.open3dDatasets
    .map(
      (ds) => `              <li class="compact-item">
                <a class="row-title" href="${escapeHtml(ds.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(ds.name)}</a>
                <span class="compact-meta">${escapeHtml(ds.licence ?? '')}</span>
              </li>`
    )
    .join('\n')

  const horizonNote = data.horizonItemCount
    ? `        <p class="section-note">Far horizon and skyline pilot bands (${data.horizonItemCount} textures in <code>docs/landscape/horizons/pilot-pack/manifest.json</code>) were generated offline with an image model and cut out with Pillow and cwebp.</p>`
    : ''

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0e0f11" />
    <title>About &amp; Licenses — Chill Window</title>
    <meta name="description" content="About Chill Window, open-source software licenses, and open geodata and asset attributions." />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <style>
      :root {
        --bg: #0e1014;
        --panel-bg: linear-gradient(180deg, #1b2029 0%, #151920 56%, #12151b 100%);
        --panel-well: #101318;
        --ink: #f4f4f0;
        --ink-secondary: #a2a8b2;
        --ink-muted: #7b828d;
        --hairline: rgba(255, 255, 255, 0.13);
        --hairline-subtle: rgba(255, 255, 255, 0.08);
        --specular: rgba(255, 255, 255, 0.14);
        --signal-amber: #f0c445;
        --signal-amber-bg: radial-gradient(110% 135% at 50% 12%, #f8db7a 0%, #f0c445 58%, #dfa826 100%);
        --signal-ink: #111317;
        --font-display: 'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Inter', sans-serif;
        --font-sans: 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', 'Inter', sans-serif;
        --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      *,
      *::before,
      *::after {
        box-sizing: border-box;
      }

      html {
        background: var(--bg);
        color: var(--ink);
        font-family: var(--font-sans);
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        scroll-behavior: smooth;
      }

      body {
        margin: 0;
        min-height: 100vh;
        background:
          radial-gradient(900px 440px at 50% -140px, rgba(255, 255, 255, 0.06), transparent 72%),
          radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px),
          linear-gradient(180deg, #121417 0%, #0d0e10 56%, #0b0c0e 100%);
        background-size: auto, 8px 8px, auto;
        color: var(--ink);
        line-height: 1.6;
      }

      a {
        color: inherit;
        text-decoration-color: rgba(255, 255, 255, 0.26);
        text-underline-offset: 3px;
        transition: color 160ms ease, border-color 160ms ease, background-color 160ms ease, text-decoration-color 160ms ease;
      }

      a:hover {
        color: var(--signal-amber);
        text-decoration-color: var(--signal-amber);
      }

      a:focus-visible,
      summary:focus-visible {
        outline: 2px solid var(--signal-amber);
        outline-offset: 3px;
        border-radius: 6px;
      }

      .page {
        max-width: 760px;
        margin: 0 auto;
        padding: 36px 24px 72px;
      }

      .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding-bottom: 24px;
      }

      .back-link {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 15px;
        border-radius: 999px;
        border: 1px solid rgba(255, 240, 185, 0.45);
        background: var(--signal-amber-bg);
        box-shadow:
          0 0 18px rgba(240, 196, 69, 0.20),
          inset 0 1px 0 rgba(255, 255, 255, 0.48);
        font-size: 13px;
        font-weight: 600;
        color: var(--signal-ink);
        text-decoration: none;
        letter-spacing: -0.005em;
      }

      .back-link:hover {
        color: var(--signal-ink);
        background: radial-gradient(110% 135% at 50% 12%, #fce48f 0%, #f5cb4f 58%, #e5b12e 100%);
        border-color: rgba(255, 246, 205, 0.72);
      }

      .version-badge {
        display: inline-flex;
        align-items: center;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1px solid var(--hairline);
        background: var(--panel-bg);
        box-shadow: inset 0 1px 0 var(--specular);
        font-family: var(--font-sans);
        font-size: 12px;
        font-weight: 500;
        color: var(--ink-secondary);
        letter-spacing: 0.03em;
        font-variant-numeric: tabular-nums;
      }

      header.hero {
        padding: 40px 0 34px;
      }

      h1 {
        font-family: var(--font-display);
        font-weight: 600;
        font-size: clamp(34px, 4.6vw, 44px);
        line-height: 1.06;
        letter-spacing: -0.03em;
        margin: 0 0 16px;
        color: var(--ink);
      }

      .lead {
        margin: 0 0 26px;
        max-width: 58ch;
        font-size: 15.5px;
        font-weight: 400;
        color: var(--ink-secondary);
        line-height: 1.65;
      }

      .meta-links {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 13px;
      }

      .meta-links a {
        display: inline-flex;
        align-items: center;
        padding: 6px 13px;
        border-radius: 999px;
        border: 1px solid var(--hairline);
        background: var(--panel-bg);
        box-shadow: inset 0 1px 0 var(--specular);
        color: var(--ink-secondary);
        text-decoration: none;
        font-weight: 500;
      }

      .meta-links a:hover {
        color: var(--signal-amber);
        background: #202630;
        border-color: rgba(240, 196, 69, 0.44);
      }

      section {
        margin-top: 44px;
        padding-top: 24px;
        border-top: 1px solid var(--hairline-subtle);
      }

      .section-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
        padding: 0 2px;
      }

      .sub-head {
        margin-top: 28px;
      }

      h2 {
        font-family: var(--font-display);
        font-weight: 600;
        font-size: 18px;
        letter-spacing: -0.02em;
        margin: 0;
        color: var(--ink);
      }

      .sub-heading {
        font-family: var(--font-sans);
        font-weight: 500;
        font-size: 14px;
        letter-spacing: -0.005em;
        margin: 0;
        color: var(--ink-secondary);
      }

      .section-count {
        font-family: var(--font-sans);
        font-size: 12px;
        font-weight: 400;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }

      .list {
        list-style: none;
        margin: 0;
        padding: 0;
        border: 1px solid var(--hairline);
        border-radius: 18px;
        background:
          radial-gradient(88% 120% at 50% 0%, rgba(244, 245, 240, 0.06) 0%, transparent 56%),
          var(--panel-bg);
        box-shadow:
          0 12px 34px rgba(0, 0, 0, 0.36),
          inset 0 1px 0 var(--specular),
          inset 0 -1px 0 rgba(0, 0, 0, 0.40);
        overflow: hidden;
      }

      .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 15px 20px;
        border-bottom: 1px solid var(--hairline-subtle);
      }

      .row:last-child {
        border-bottom: none;
      }

      .row-stack {
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
      }

      .row-top {
        width: 100%;
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }

      .row-main {
        min-width: 0;
      }

      .row-title {
        font-size: 14px;
        font-weight: 500;
        color: var(--ink);
        text-decoration: none;
        word-break: break-word;
      }

      .row-version {
        font-family: var(--font-sans);
        font-size: 12px;
        font-weight: 400;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
        margin-left: 8px;
      }

      .item-meta {
        font-size: 12px;
        color: var(--ink-muted);
        margin-top: 3px;
      }

      .row-desc {
        margin: 0;
        max-width: 66ch;
        font-size: 13.5px;
        color: var(--ink-secondary);
        line-height: 1.58;
      }

      .license-pill {
        flex: none;
        font-family: var(--font-sans);
        font-size: 11px;
        font-weight: 500;
        letter-spacing: 0.01em;
        color: var(--ink-secondary);
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid var(--hairline-subtle);
        border-radius: 999px;
        padding: 3px 10px;
        white-space: nowrap;
      }

      .section-note {
        margin: 14px 4px 0;
        font-size: 13px;
        color: var(--ink-muted);
        line-height: 1.6;
      }

      code {
        font-family: var(--font-mono);
        font-size: 0.88em;
        color: var(--ink-secondary);
      }

      details {
        margin-top: 14px;
        border: 1px solid var(--hairline);
        border-radius: 16px;
        background: var(--panel-bg);
        box-shadow: inset 0 1px 0 var(--specular);
        overflow: hidden;
      }

      summary {
        cursor: pointer;
        padding: 13px 20px;
        font-size: 13.5px;
        font-weight: 500;
        color: var(--ink-secondary);
        list-style: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      summary::-webkit-details-marker {
        display: none;
      }

      summary::after {
        content: '+';
        font-size: 15px;
        font-weight: 400;
        color: var(--ink-muted);
      }

      details[open] summary::after {
        content: '−';
      }

      details[open] summary {
        border-bottom: 1px solid var(--hairline-subtle);
        color: var(--ink);
      }

      details .list {
        border: none;
        border-radius: 0;
        background: transparent;
        box-shadow: none;
      }

      .notice-license {
        width: 100%;
        margin-top: 6px;
        border-radius: 12px;
      }

      .notice-license summary {
        padding: 9px 14px;
        font-size: 12.5px;
      }

      .license-pre {
        margin: 0;
        padding: 14px 16px;
        font-family: var(--font-mono);
        font-size: 11px;
        line-height: 1.58;
        color: var(--ink-secondary);
        white-space: pre-wrap;
        word-break: break-word;
        overflow-x: auto;
      }

      .compact-list {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      .compact-item {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 12px 20px;
        border-bottom: 1px solid var(--hairline-subtle);
      }

      .compact-item:last-child {
        border-bottom: none;
      }

      .compact-item .row-title {
        font-size: 13.5px;
      }

      .compact-meta {
        font-size: 12px;
        color: var(--ink-muted);
      }

      .plain-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      .plain-card {
        padding: 18px 20px;
        border: 1px solid var(--hairline);
        border-radius: 18px;
        background:
          radial-gradient(88% 120% at 50% 0%, rgba(244, 245, 240, 0.06) 0%, transparent 60%),
          var(--panel-bg);
        box-shadow:
          0 12px 32px rgba(0, 0, 0, 0.34),
          inset 0 1px 0 var(--specular);
      }

      .plain-card h3 {
        margin: 0 0 8px;
        font-size: 14px;
        font-weight: 500;
        color: var(--ink);
      }

      .plain-card p {
        margin: 0;
        font-size: 13px;
        color: var(--ink-secondary);
        line-height: 1.6;
      }

      footer {
        margin-top: 56px;
        padding-top: 24px;
        border-top: 1px solid var(--hairline-subtle);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 12.5px;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }

      .footer-links {
        display: flex;
        align-items: center;
        gap: 18px;
      }

      @media (max-width: 640px) {
        .page {
          padding: 24px 16px 52px;
        }

        header.hero {
          padding: 28px 0 24px;
        }

        .row {
          padding: 13px 16px;
          align-items: flex-start;
        }

        .row,
        .row-top {
          flex-wrap: wrap;
          gap: 8px;
        }

        .plain-grid {
          grid-template-columns: 1fr;
        }
      }
    </style>
  </head>
  <body>
    <div class="page">
      <nav class="topbar" aria-label="Page navigation">
        <a class="back-link" href="/">← Back to train</a>
        <span class="version-badge">v${escapeHtml(data.version)}</span>
      </nav>

      <header class="hero">
        <h1>Chill Window</h1>
        <p class="lead">
          A quiet 3D scenic railway built with Three.js WebGPU, React, and pure native Web Audio.
          It glides along a continuous 1:1 real-distance global route lit by live astronomical solar time, with zero trackers or external font requests.
        </p>
        <div class="meta-links">
          <a href="${escapeHtml(data.repoUrl)}" rel="noopener noreferrer" target="_blank">GitHub</a>
          <a href="#software">Software</a>
          <a href="#data">Data &amp; Assets</a>
          <a href="#audio-type">Audio &amp; Type</a>
          <a href="#build-tools">Build Tools</a>
        </div>
      </header>

      <main>
        <section id="software" aria-labelledby="software-heading">
          <div class="section-head">
            <h2 id="software-heading">Runtime Software</h2>
            <span class="section-count">${data.runtimeDeps.length} packages</span>
          </div>
          <ul class="list">
${runtimeRows}
          </ul>

          <div class="section-head sub-head">
            <h3 class="sub-heading">Bundled &amp; Optional Components</h3>
            <span class="section-count">${data.bundledComponents.length} items</span>
          </div>
          <ul class="list">
${bundledRows}
          </ul>${noticesBlock}
        </section>

        <section id="data" aria-labelledby="data-heading">
          <div class="section-head">
            <h2 id="data-heading">Open Geodata &amp; Asset Attributions</h2>
            <span class="section-count">${data.dataAttributions.length} sources</span>
          </div>
          <ul class="list">
${dataRows}
          </ul>
${horizonNote}

          <details>
            <summary>Open 3D &amp; Elevation Reference Catalogue (${data.open3dDatasets.length} datasets)</summary>
            <ul class="compact-list">
${open3dRows}
            </ul>
          </details>
        </section>

        <section id="audio-type" aria-labelledby="audio-type-heading">
          <div class="section-head">
            <h2 id="audio-type-heading">Audio &amp; Typography</h2>
          </div>
          <div class="plain-grid">
            <div class="plain-card">
              <h3>Procedural Web Audio</h3>
              <p>All train ambience, rail acoustics, station chimes, and optional background tracks are synthesized in real time with the native Web Audio API. No third-party music recordings or sound sample packs are bundled.</p>
            </div>
            <div class="plain-card">
              <h3>System Typography</h3>
              <p>The interface uses local neo-grotesque system sans-serif fonts only. No Google Fonts CDN calls or embedded web-font binaries are shipped or requested.</p>
            </div>
          </div>
        </section>

        <section id="build-tools" aria-labelledby="build-tools-heading">
          <div class="section-head">
            <h2 id="build-tools-heading">Build &amp; Development Tools</h2>
            <span class="section-count">${data.devDeps.length} packages</span>
          </div>
          <details>
            <summary>Show build, test, and asset-pipeline dependencies</summary>
            <ul class="list">
${devRows}
            </ul>
          </details>
        </section>
      </main>

      <footer>
        <span>Chill Window · v${escapeHtml(data.version)}</span>
        <div class="footer-links">
          <a href="${escapeHtml(data.repoUrl)}" rel="noopener noreferrer" target="_blank">Source on GitHub</a>
          <a href="/">← Back to train</a>
        </div>
      </footer>
    </div>
  </body>
</html>
`
}

export function syncAboutPage(rootDir = process.cwd(), { check = false } = {}) {
  const root = resolve(rootDir)
  const outPath = join(root, 'public', 'about', 'index.html')
  const next = renderAboutHtml(root)
  const prev = existsSync(outPath) ? readFileSync(outPath, 'utf8') : null
  const changed = next !== prev
  if (changed && !check) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, next, 'utf8')
  }
  return { outPath, changed }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const check = process.argv.includes('--check')
  const { changed } = syncAboutPage(process.cwd(), { check })
  if (check && changed) {
    console.error('[about] public/about/index.html is out of date. Run: node scripts/generate-about-page.mjs')
    process.exit(1)
  }
  console.log(changed ? '[about] updated public/about/index.html' : '[about] public/about/index.html is up to date')
}
