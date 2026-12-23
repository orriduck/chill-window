import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  return {
    ...actual,
    create: <T,>(createState: import('zustand').StateCreator<T, [], []>) => {
      const store = actual.create<T>(createState)
      const wrapped = ((selector?: (s: T) => unknown) =>
        selector ? selector(store.getState()) : store.getState()) as typeof store
      Object.assign(wrapped, store)
      return wrapped
    }
  }
})
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { collectAboutData, renderAboutHtml } from '../../scripts/generate-about-page.mjs'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { parseHeadersFile } from '../../scripts/ci/check-release.mjs'
import { INITIAL_TRAIN_STATE, useTrainStore } from '../store/trainStore'
import { App } from '../ui/App'
import { MenuSheet } from '../ui/NordicDrawers'

const ROOT = resolve(__dirname, '../..')

describe('standalone /about licenses & attributions page', () => {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
    version: string
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
  }
  const aboutPath = resolve(ROOT, 'public/about/index.html')

  it('keeps public/about/index.html in sync with the deterministic generator', () => {
    expect(existsSync(aboutPath)).toBe(true)
    const onDisk = readFileSync(aboutPath, 'utf8')
    expect(onDisk).toBe(renderAboutHtml(ROOT))
  })

  it('includes the live package version, GitHub link, back link, all runtime deps, and dev deps', () => {
    const html = readFileSync(aboutPath, 'utf8')
    const data = collectAboutData(ROOT) as {
      runtimeDeps: { name: string; version: string; license: string }[]
      devDeps: { name: string; version: string; license: string }[]
    }

    expect(html).toContain(`v${pkg.version}`)
    expect(html).toContain('href="https://github.com/orriduck/chill-window"')
    expect(html).toContain('href="/"')

    expect(data.runtimeDeps.length).toBe(Object.keys(pkg.dependencies).length)
    for (const dep of data.runtimeDeps) {
      expect(html).toContain(dep.name)
      expect(html).toContain(`v${dep.version}`)
      expect(html).toContain(dep.license)
    }

    expect(data.devDeps.length).toBe(Object.keys(pkg.devDependencies).length)
    for (const dep of data.devDeps) {
      expect(html).toContain(dep.name)
      expect(html).toContain(dep.license)
    }
  })

  it('includes repo-verified open geodata, imagery, texture, and bundled component attributions', () => {
    const html = readFileSync(aboutPath, 'utf8')
    for (const needle of [
      'OpenStreetMap',
      'Geofabrik',
      'ODbL 1.0',
      'AWS Open Data Terrain Tiles',
      'USGS 3D Elevation Program',
      'U.S. Geological Survey',
      'TIGER/Line® 2025 Area Water',
      'U.S. Census Bureau',
      'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2025.html',
      'MassGIS (Bureau of Geographic Information)',
      'https://www.mass.gov/info-details/massgis-data-lidar-terrain-data',
      'GEDTM30 v1.2',
      'Suzhou North, Shanghai Hongqiao and Beijing South terrain and horizon',
      'href="https://doi.org/10.5069/G9BV7DT1"',
      'href="https://creativecommons.org/licenses/by/4.0/"',
      'Global Surface Water v1.4 (1984–2021)',
      'Source: EC JRC/Google',
      'thresholded above 20% for Suzhou North, Shanghai Hongqiao and Beijing South',
      'At Beijing South the pixels span about 21 × 28 m',
      'doi:10.1038/nature20584',
      'Natural Earth',
      'Poly Haven',
      'ambientCG',
      'Wikimedia Commons',
      'Panoramax',
      'Basis Universal Transcoder',
      'Three.js Grassworks (v1.3.0)',
      'included in the deployed build, source not in this repo',
      'WateryJS',
      'maxliebscher/WateryJS',
      'Copyright (c) 2026 Max Liebscher and WateryJS contributors',
      'https://github.com/maxliebscher/WateryJS',
      'CC0 1.0',
      'Apache-2.0'
    ]) {
      expect(html).toContain(needle)
    }
    expect(html).not.toContain('optional, not bundled')
  })

  it('contains zero placeholders, zero scripts, and zero external font CDN requests', () => {
    const html = readFileSync(aboutPath, 'utf8')
    expect(html).not.toMatch(/\b(TODO|TBD|FIXME|lorem ipsum)\b/i)
    expect(html).not.toMatch(/<script\b/i)
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/i)
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"[^>]+href="https?:\/\//i)
    expect(html).not.toMatch(/https?:\/\/(?!github\.com|react\.dev|threejs\.org|gltf-transform\.dev|vite\.dev|vitest\.dev|playwright\.dev|number-flow\.barvian\.me(?=[/"\s<])|www\.typescriptlang\.org|www\.npmjs\.com|www\.openstreetmap\.org|registry\.opendata\.aws|doi\.org\/10\.5069\/G9BV7DT1(?=")|creativecommons\.org\/licenses\/by\/4\.0\/(?=")|global-surface-water\.appspot\.com\/download(?=")|www\.naturalearthdata\.com|polyhaven\.com|docs\.ambientcg\.com|commons\.wikimedia\.org|panoramax\.fr|ckan\.opendata\.swiss|www\.swisstopo\.admin\.ch|www\.wien\.gv\.at|www\.tirol\.gv\.at\/als(?=")|data\.cityofnewyork\.us|www\.asg\.ed\.tum\.de|www\.geospatial\.jp|geoservices\.ign\.fr|environment\.data\.gov\.uk|www\.usgs\.gov|www\.census\.gov\/geographies\/mapping-files\/time-series\/geo\/tiger-line-file\.2025\.html(?=")|www\.mass\.gov\/info-details\/massgis-data-lidar-terrain-data(?=")|open\.canada\.ca|docs\.overturemaps\.org)/i)
  })

  it('configures must-revalidate headers for /about, /about/, and /about/index.html', () => {
    const rawHeaders = readFileSync(resolve(ROOT, 'public/_headers'), 'utf8')
    const rules = parseHeadersFile(rawHeaders)
    for (const path of ['/about', '/about/', '/about/index.html']) {
      const cc = (rules.get(path)?.['cache-control'] ?? '').toLowerCase()
      expect(cc, path).toContain('max-age=0')
      expect(cc, path).toContain('must-revalidate')
    }
  })

  it('exposes /about links from the start screen version badge and the Options menu', () => {
    useTrainStore.setState({
      ...INITIAL_TRAIN_STATE,
      ready: true,
      debugMode: false,
      activeDrawer: 'menu'
    })
    const appHtml = renderToStaticMarkup(React.createElement(App))
    const menuHtml = renderToStaticMarkup(React.createElement(MenuSheet, { onClose: () => {} }))

    expect(appHtml).toMatch(/<a\b[^>]*href="\/about"[^>]*>v/)
    expect(menuHtml).toMatch(/<a\b[^>]*href="\/about"[^>]*>v/)
    expect(menuHtml).toMatch(/<a[^>]*href="\/about"[^>]*>About &amp; Licenses<\/a>/)
  })
})
