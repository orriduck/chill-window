import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { findChunkRefs, findScriptUrls, normalizeHeader } from '../../scripts/ci/smoke-deploy.mjs'

describe('deploy smoke check parsing', () => {
  it('finds entry scripts and modulepreload chunks in index.html', () => {
    const html =
      '<script type="module" crossorigin src="/assets/index-BAvxfkGo.js"></script>' +
      '<link rel="modulepreload" crossorigin href="/assets/vendor-TfsKbSb4.js">' +
      '<link rel="stylesheet" href="/assets/index-Cx1_ab2Z.css">'
    expect(findScriptUrls(html)).toEqual(['/assets/index-BAvxfkGo.js', '/assets/vendor-TfsKbSb4.js'])
  })

  it('follows lazy chunk references inside JS', () => {
    const js = 'import("./RouteAtlasModal-CYr1Drt0.js");const m=["assets/three-BWj1bobY.js"];from"./vendor-TfsKbSb4.js"'
    expect(findChunkRefs(js).sort()).toEqual([
      '/assets/RouteAtlasModal-CYr1Drt0.js',
      '/assets/three-BWj1bobY.js',
      '/assets/vendor-TfsKbSb4.js'
    ])
  })

  it('compares Cache-Control values case- and space-insensitively', () => {
    expect(normalizeHeader('public,  max-age=31536000, Immutable')).toBe('public, max-age=31536000, immutable')
    expect(normalizeHeader(null)).toBe('')
  })
})
