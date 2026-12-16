#!/usr/bin/env node
/**
 * Giruno livery decals: the SBB logo and "SBB CFF FFS" lettering that sit on the white
 * lower body under the window band. Rendered from SVG in headless Chrome, encoded with cwebp.
 *   node tools/asset-studio/build-livery-decals.mjs
 */
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findChromeExecutable } from '../../scripts/lib/browser.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT_DIR = join(ROOT, 'public/textures/livery')
const W = 1664
const H = 192

const LOGO_W = 560
const LOGO_H = 168
const arrow = (cx, cy) => {
  const s = LOGO_H / 78
  const p = [
    [-30, -8], [-16, -8], [-30, -26], [-12, -26], [8, 0], [-12, 26], [-30, 26], [-16, 8], [-30, 8]
  ]
  const half = (sign) => p.map(([x, y]) => `${cx + sign * (x + 36) * s},${cy + y * s}`).join(' ')
  return `<polygon points="${half(1)}" fill="#fff"/><polygon points="${half(-1)}" fill="#fff"/>
    <rect x="${cx - 14 * s}" y="${cy - 8 * s}" width="${28 * s}" height="${16 * s}" fill="#fff"/>`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="12" y="${(H - LOGO_H) / 2}" width="${LOGO_W}" height="${LOGO_H}" fill="#eb0000"/>
  ${arrow(12 + LOGO_W / 2, H / 2)}
  <text x="${12 + LOGO_W + 70}" y="${H / 2 + 52}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
    font-weight="700" font-size="150" letter-spacing="2" fill="#141414">SBB CFF FFS</text>
</svg>`

export async function buildLiveryDecals() {
  mkdirSync(OUT_DIR, { recursive: true })
  const browser = await chromium.launch({ executablePath: findChromeExecutable(), headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`)
    const png = join(OUT_DIR, '.sbb-lettering.png')
    writeFileSync(png, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } }))
    const out = join(OUT_DIR, 'giruno-sbb-lettering.webp')
    execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-exact', png, '-o', out])
    rmSync(png)
    console.log(`  [livery] giruno-sbb-lettering ${W}x${H} | ${(statSync(out).size / 1024).toFixed(1)} KB`)
  } finally {
    await browser.close()
  }
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? '')}`) {
  await buildLiveryDecals()
}
