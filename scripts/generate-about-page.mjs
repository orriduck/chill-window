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
      name: 'Plus Jakarta Sans',
      license: 'SIL OFL 1.1',
      url: 'https://github.com/tokotype/PlusJakartaSans',
      detail: 'Copyright 2020 The Plus Jakarta Sans Project Authors. Self-hosted Latin and extended Latin variable fonts for the interface.'
    },
    {
      name: 'Arimo',
      license: 'SIL OFL 1.1',
      url: 'https://github.com/googlefonts/arimo',
      detail: 'Copyright The Arimo Project Authors. Self-hosted fallback for the interface and timetable.'
    },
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
      name: 'Global Ensemble Digital Terrain Model (GEDTM30 v1.2)',
      license: 'CC BY 4.0',
      url: 'https://doi.org/10.5069/G9BV7DT1',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      detail: 'Y.-F. Ho & T. Hengl (2025), distributed by OpenTopography. Suzhou North, Shanghai Hongqiao and Beijing South terrain and horizon use predicted bare-earth heights (2006–2015, 1 arc-second, about 24 × 31 m at Beijing South, EGM2008), filtered and blended on a 150 m grid with Mapzen Terrain Tiles (SRTM and GMTED2010 courtesy of the U.S. Geological Survey). Ho et al. (2025), PeerJ 13, e19673. doi:10.7717/peerj.19673.'
    },
    {
      name: 'Global Surface Water v1.4 (1984–2021)',
      license: 'Copernicus',
      url: 'https://global-surface-water.appspot.com/download',
      detail: 'Source: EC JRC/Google. Contains modified Copernicus data (1984–2021). Historical water occurrence (0.00025°, nominally 30 m) was resampled and thresholded above 20% for Suzhou North, Shanghai Hongqiao and Beijing South. At Beijing South the pixels span about 21 × 28 m. The data do not measure depth or current shorelines. Jean-Francois Pekel, Andrew Cottam, Noel Gorelick, Alan S. Belward, High-resolution mapping of global surface water and its long-term changes. Nature 540, 418–422 (2016). doi:10.1038/nature20584.'
    },
    {
      name: 'swissALTI3D',
      license: 'Open Government Data',
      url: 'https://www.swisstopo.admin.ch/en/height-model-swissalti3d',
      detail: '© swisstopo. Bare-earth elevation grid and horizon around Zürich HB, resampled from the 2 m LV95/LN02 terrain model.'
    },
    {
      name: 'Digitales Geländemodell Tirol',
      license: 'CC BY 4.0',
      url: 'https://www.tirol.gv.at/als',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      detail: 'Datenquelle: Land Tirol - data.tirol.gv.at. Ground and rail height around Innsbruck Hbf, averaged and resampled from the laser scan models (EPSG:31254, Adria heights).'
    },
    {
      name: 'IGN LiDAR HD MNT and BD TOPO',
      license: 'Licence Ouverte 2.0',
      detail: '© IGN. Paris Gare de Lyon terrain and horizon derived from the 0.5 m Lambert-93 / NGF-IGN69 terrain model (6 June 2025) and BD TOPO surface water (latest feature update 29 May 2026, retrieved 22 December 2026).'
    },
    {
      name: 'USGS 3D Elevation Program',
      license: 'Public Domain',
      url: 'https://www.usgs.gov/3d-elevation-program',
      detail: 'U.S. Geological Survey. New York Penn terrain and horizon use 1/3 arc-second bare-earth elevations, resampled relative to the stop with a shared estuary level.'
    },
    {
      name: 'TIGER/Line® 2025 Area Water',
      license: 'Public Domain',
      url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2025.html',
      detail: 'U.S. Census Bureau. Water polygons distinguish land and water during terrain sampling around New York Penn.'
    },
    {
      name: 'MassGIS',
      license: 'Public Domain',
      url: 'https://www.mass.gov/info-details/massgis-data-lidar-terrain-data',
      detail: 'MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS. Boston South terrain and horizon use 2021 lidar, the lidar coastline mask and MassDEP hydrography. No water depths are inferred.'
    },
    {
      name: 'Natural Earth (50m)',
      license: 'Public Domain',
      url: 'https://www.naturalearthdata.com/about/terms-of-use/',
      detail: 'Simplified land and country borders on the map of the Itinerary.'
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
  const license = item.licenseUrl
    ? `<a class="license-pill" href="${escapeHtml(item.licenseUrl)}" rel="noopener noreferrer" target="_blank">${escapeHtml(item.license)}</a>`
    : `<span class="license-pill">${escapeHtml(item.license)}</span>`
  return `          <li class="row row-stack">
            <div class="row-top">
              ${titleHtml}
              ${license}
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
    <meta name="theme-color" content="#e7e9ea" />
    <title>About &amp; Licenses — Chill Window</title>
    <meta name="description" content="About Chill Window, open-source software licenses, and open geodata and asset attributions." />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="stylesheet" href="/fonts/interface.css" />
    <style>
      :root {
        --paper: #fff;
        --ink: #000;
        --quiet: #50575b;
        --seam: 1px solid #0000001f;
        --hover: #ededed;
        --radius: 3px;
        --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      *, *::before, *::after { box-sizing: border-box; }

      html {
        background: #e7e9ea;
        color: var(--ink);
        font: 400 14px/1.55 var(--font-sans);
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        scroll-behavior: smooth;
        scroll-padding-top: 96px;
      }

      body { margin: 0; min-height: 100vh; overflow-wrap: anywhere; }
      a { color: inherit; text-decoration-color: #0000004d; text-underline-offset: 3px; }
      a:hover { text-decoration-color: currentColor; }
      a:focus-visible, summary:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
      .row a:focus-visible, footer a:focus-visible { outline-offset: 2px; }

      .page { max-width: 860px; margin: 0 auto; padding: 16px 16px 64px; }

      .bar {
        position: sticky;
        z-index: 1;
        top: 16px;
        display: flex;
        width: max-content;
        max-width: 100%;
        margin-inline: auto;
        border-radius: var(--radius);
        background: var(--paper);
        box-shadow: 0 4px 24px #0002;
        overflow: clip;
      }
      .bar > * {
        display: flex;
        flex: 1 0 auto;
        align-items: center;
        justify-content: center;
        min-height: 52px;
        padding: 0 13px;
        text-decoration: none;
        white-space: nowrap;
        transition: background-color 160ms ease-out;
      }
      .bar > * + * { border-left: var(--seam); }
      .bar a:hover { background: var(--hover); }
      .bar .back-link {
        padding: 0 18px 0 14px;
        background: var(--ink);
        color: var(--paper);
        font: 500 21px/1.15 var(--font-display);
        letter-spacing: -0.01em;
      }
      .bar .back-link:hover { background: #272727; }
      .version-badge { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--quiet); }

      .hero { padding: 56px 14px 4px; }
      h1 { margin: 0 0 6px; font: 500 clamp(30px, 4vw, 40px)/1.1 var(--font-display); letter-spacing: -0.03em; }
      .lead { margin: 0; font-size: 16px; }

      section { margin-top: 40px; }
      .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 0 14px 10px; }
      .sub-head { margin-top: 24px; }
      h2 { margin: 0; font: 500 21px/1.15 var(--font-display); letter-spacing: -0.01em; }
      .sub-heading { margin: 0; font-size: 15px; font-weight: 500; }
      .section-count { font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--quiet); }

      .list, .compact-list { list-style: none; margin: 0; padding: 0; }
      .list, details { border-radius: var(--radius); background: var(--paper); overflow: hidden; }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px; }
      .row + .row, .compact-item + .compact-item { border-top: var(--seam); }
      .row-stack { flex-direction: column; align-items: stretch; gap: 5px; }
      .row-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; width: 100%; }
      .row-main { min-width: 0; }
      .row-title { font-size: 15px; font-weight: 500; text-decoration: none; }
      a.row-title:hover { text-decoration: underline; }
      .row-version { margin-left: 8px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--quiet); }
      .item-meta, .compact-meta { margin-top: 2px; font-size: 12px; color: var(--quiet); }
      .row-desc { margin: 0; max-width: 74ch; font-size: 13px; color: var(--quiet); }
      .license-pill {
        flex: none;
        padding: 4px 9px;
        border-radius: 5px;
        background: var(--hover);
        font-size: 12px;
        line-height: 1.3;
        text-decoration: none;
        white-space: nowrap;
      }
      a.license-pill:hover { background: var(--ink); color: var(--paper); }
      .section-note { margin: 12px 14px 0; font-size: 12px; color: var(--quiet); }
      code { font-family: var(--font-mono); font-size: 0.92em; }

      details { margin-top: 12px; }
      summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 46px;
        padding: 8px 14px;
        font-weight: 500;
        list-style: none;
        cursor: pointer;
        transition: background-color 160ms ease-out;
      }
      summary:hover { background: var(--hover); }
      summary::-webkit-details-marker { display: none; }
      summary::after { content: '+'; font-size: 18px; font-weight: 400; }
      details[open] > summary { border-bottom: var(--seam); }
      details[open] > summary::after { content: '−'; }
      details .list { border-radius: 0; }
      .notice-license { margin-top: 4px; border-radius: 5px; background: var(--hover); }
      .notice-license summary { font-size: 12px; }
      .license-pre {
        margin: 0;
        padding: 12px 14px;
        font: 11px/1.58 var(--font-mono);
        white-space: pre-wrap;
        overflow-x: auto;
      }
      .compact-item { display: flex; flex-direction: column; padding: 10px 14px; }
      .compact-item .row-title { font-size: 13px; }

      .plain-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-radius: var(--radius); background: var(--paper); }
      .plain-card { padding: 14px; }
      .plain-card + .plain-card { border-left: var(--seam); }
      .plain-card h3 { margin: 0 0 5px; font-size: 15px; font-weight: 500; }
      .plain-card p { margin: 0; font-size: 13px; color: var(--quiet); }

      footer {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 12px;
        margin-top: 40px;
        padding: 0 14px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .footer-links { display: flex; gap: 18px; }

      @media (max-width: 860px) {
        html { scroll-padding-top: 160px; }
        .page { padding: 8px 8px 48px; }
        .bar { top: 8px; display: grid; grid-template-columns: repeat(3, 1fr); width: min(440px, 100%); }
        .bar > * { min-height: 44px; padding: 0 4px; font-size: 13px; }
        .bar > * + * { border-left: 0; }
        .bar .back-link { grid-column: 1 / -1; justify-content: flex-start; min-height: 48px; font-size: 18px; }
        .hero { padding-top: 36px; }
      }
      @media (max-width: 560px) {
        .row, .row-top { flex-wrap: wrap; gap: 6px 12px; }
        .plain-grid { grid-template-columns: 1fr; }
        .plain-card + .plain-card { border-left: 0; border-top: var(--seam); }
      }
      @media (prefers-reduced-motion: reduce) {
        html { scroll-behavior: auto; }
        .bar > *, summary { transition: none; }
      }
    </style>
  </head>
  <body>
    <div class="page">
      <nav class="bar" aria-label="Page navigation">
        <a class="back-link" href="/">← Back to train</a>
        <a href="#software">Software</a>
        <a href="#data">Data &amp; Assets</a>
        <a href="#audio-type">Audio &amp; Type</a>
        <a href="#build-tools">Build Tools</a>
        <a href="${escapeHtml(data.repoUrl)}" rel="noopener noreferrer" target="_blank">GitHub</a>
        <span class="version-badge">v${escapeHtml(data.version)}</span>
      </nav>

      <header class="hero">
        <h1>Chill Window</h1>
        <p class="lead">
          The railway, its sources and licenses.
        </p>
      </header>

      <main>
        <section id="railway" aria-labelledby="railway-heading">
          <div class="section-head">
            <h2 id="railway-heading">Trains &amp; routes</h2>
          </div>
          <div class="list">
            <div class="row row-stack">
              <p class="row-desc"><strong>*</strong> An asterisk marks a room imagined for Chill Window. These include the suites, the night coaches on Giruno, Avelia Liberty and TGV inOUI, and the CR220J family room. The CR220J sleeping compartments follow the four- and six-berth layouts of the CR200J.</p>
              <p class="row-desc">Real trains, stations and maps inspired this railway. We adapted train lengths and interiors for the ride, and imagined parts of the route and scenery. Some trains run on lines they do not serve in real life.</p>
            </div>
          </div>
        </section>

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
              <h3>Interface type</h3>
              <p>The interface uses Avenir or Avenir Next when installed, with self-hosted Plus Jakarta Sans and Arimo as fallbacks.</p>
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
