#!/usr/bin/env node
/**
 * Render a self-contained tabbed dark-card three-way comparison HTML
 * (Real Satellite Ref + Before North-Up + After North-Up + optional Oblique Closeups),
 * ready for Orca inline visuals (`::orca-visual`).
 *
 * Usage:
 *   node tools/audit/render3wayHtml.mjs --manifest compare.json --out compare.html [--no-embed]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Validates an image `src` URL/path. Blocks `javascript:`, `vbscript:`, `data:text/html`, etc.
 * Returns empty string if unsafe.
 */
export function sanitizeImageSrc(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  const lower = s.toLowerCase()
  if (lower.startsWith('data:')) {
    return lower.startsWith('data:image/') ? s : ''
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) {
    return /^https?:/i.test(s) ? s : ''
  }
  return s
}

/** Serializes JSON safely for embedding inside a `<script>` tag. */
function safeJsonForScript(data) {
  return JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026')
}

function resolveImageSrc(rawSrc, { embedImages = false, baseDir = process.cwd() } = {}) {
  const safe = sanitizeImageSrc(rawSrc)
  if (!safe) return ''
  if (!embedImages || safe.startsWith('data:') || /^https?:/i.test(safe)) return safe
  const abs = resolve(baseDir, safe)
  if (!existsSync(abs)) return safe
  const mime = MIME_BY_EXT[extname(abs).toLowerCase()]
  if (!mime) return safe
  const b64 = readFileSync(abs).toString('base64')
  return `data:${mime};base64,${b64}`
}

function normalizeImageEntry(entry, opts) {
  if (!entry) return null
  if (typeof entry === 'string') return { src: resolveImageSrc(entry, opts), caption: '', label: '' }
  return {
    src: resolveImageSrc(entry.src ?? entry.path ?? entry.url ?? '', opts),
    caption: String(entry.caption ?? entry.note ?? ''),
    label: String(entry.label ?? ''),
    meta: entry.meta && typeof entry.meta === 'object' ? entry.meta : null
  }
}

function normalizeTabs(manifest, opts) {
  const rawTabs = Array.isArray(manifest?.tabs)
    ? manifest.tabs
    : Array.isArray(manifest?.views)
      ? manifest.views
      : manifest && (manifest.real || manifest.ref || manifest.before || manifest.after)
        ? [manifest]
        : []

  if (!rawTabs.length) {
    throw new Error('Manifest must contain at least one tab (`tabs[]` or `real`/`before`/`after` fields)')
  }

  return rawTabs.map((t, idx) => {
    const id = String(t.id ?? `tab-${idx + 1}`)
    const title = String(t.title ?? t.label ?? t.name ?? id)
    const ref = normalizeImageEntry(t.real ?? t.ref ?? t.satellite, opts)
    const before = normalizeImageEntry(t.before ?? t.beforeNorthUp, opts)
    const after = normalizeImageEntry(t.after ?? t.afterNorthUp, opts)
    const obliques = Array.isArray(t.obliques ?? t.closeups)
      ? (t.obliques ?? t.closeups)
          .map((o, j) => {
            const n = normalizeImageEntry(o, opts)
            if (!n) return null
            return { ...n, label: n.label || `Oblique ${j + 1}` }
          })
          .filter(Boolean)
      : []

    let meta = t.meta && typeof t.meta === 'object' ? t.meta : ref?.meta ?? null
    if (!meta && t.metaPath && opts.baseDir) {
      const mp = resolve(opts.baseDir, String(t.metaPath))
      if (existsSync(mp)) meta = JSON.parse(readFileSync(mp, 'utf8'))
    }

    const metrics = Array.isArray(t.metrics)
      ? t.metrics.map((m) => ({ label: String(m.label ?? ''), value: String(m.value ?? '') }))
      : []

    return {
      id,
      title,
      subtitle: String(t.subtitle ?? t.coords ?? ''),
      note: String(t.note ?? ''),
      ref,
      before,
      after,
      obliques,
      meta,
      metrics
    }
  })
}

function formatMetaBadges(meta) {
  if (!meta) return []
  const badges = []
  if (Number.isFinite(meta.zoom)) badges.push(`z${meta.zoom}`)
  if (Array.isArray(meta.bbox) && meta.bbox.length === 4) {
    badges.push(`bbox ${meta.bbox.map((v) => Number(v).toFixed(5)).join(', ')}`)
  }
  if (Number.isFinite(meta.groundWidthM) && Number.isFinite(meta.groundHeightM)) {
    badges.push(`${Math.round(meta.groundWidthM)} × ${Math.round(meta.groundHeightM)} m`)
  }
  if (meta.pixelSize?.width && meta.pixelSize?.height) {
    badges.push(`${meta.pixelSize.width}×${meta.pixelSize.height}px`)
  }
  if (Number.isFinite(meta.metersPerPixel)) {
    badges.push(`${Number(meta.metersPerPixel).toFixed(3)} m/px`)
  }
  if (meta.retrievedAtUtc) {
    badges.push(`fetched ${String(meta.retrievedAtUtc).slice(0, 10)}`)
  }
  return badges
}

function renderCardHtml(title, badge, entry, kind) {
  const safeTitle = escapeHtml(title)
  const safeBadge = escapeHtml(badge)
  const body =
    entry && entry.src
      ? `<img src="${escapeHtml(entry.src)}" alt="${safeTitle}" loading="lazy" />`
      : `<div class="missing">No ${safeTitle.toLowerCase()} image provided</div>`
  const cap = entry?.caption ? `<div class="caption">${escapeHtml(entry.caption)}</div>` : ''
  return `<figure class="card" data-pane="${escapeHtml(kind)}">
    <div class="card-head">
      <span class="card-title">${safeTitle}</span>
      <span class="pill">${safeBadge}</span>
    </div>
    <div class="frame">${body}</div>
    ${cap}
  </figure>`
}

/** Pure HTML generator for a tabbed dark-card three-way comparison page. */
export function render3wayHtml(manifest, { embedImages = false, baseDir = process.cwd() } = {}) {
  const tabs = normalizeTabs(manifest, { embedImages, baseDir })
  const docTitle = escapeHtml(manifest.title ?? 'Three-Way Satellite Comparison')
  const docSubtitle = escapeHtml(manifest.subtitle ?? 'Real Satellite Ref · Before (North-Up) · After (North-Up)')
  const generatedAt = escapeHtml(manifest.generatedAt ?? new Date().toISOString().slice(0, 19) + 'Z')
  const attribution = escapeHtml(manifest.attribution ?? 'Tiles © Esri — World Imagery')

  const tabButtonsHtml = tabs
    .map(
      (t, i) =>
        `<button type="button" class="tab-btn${i === 0 ? ' active' : ''}" data-tab-index="${i}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}">${escapeHtml(t.title)}</button>`
    )
    .join('\n      ')

  const tabPanelsHtml = tabs
    .map((t, i) => {
      const metaBadges = formatMetaBadges(t.meta)
        .map((b) => `<span class="meta-chip">${escapeHtml(b)}</span>`)
        .join('')
      const metricChips = t.metrics
        .map((m) => `<span class="metric-chip"><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.value)}</span>`)
        .join('')
      const sourceNote = t.meta?.attribution ? `<span class="meta-chip source">${escapeHtml(t.meta.attribution)}</span>` : ''

      const refCard = renderCardHtml('Real Satellite Ref', 'NORTH-UP', t.ref, 'real')
      const beforeCard = renderCardHtml('Before (North-Up)', 'BEFORE', t.before, 'before')
      const afterCard = renderCardHtml('After (North-Up)', 'AFTER', t.after, 'after')

      const obliquesHtml = t.obliques.length
        ? `<section class="obliques" aria-label="Oblique closeups">
      <div class="section-label">Oblique Closeups (${t.obliques.length})</div>
      <div class="oblique-grid">
        ${t.obliques.map((o, j) => renderCardHtml(o.label, `OBLIQUE ${j + 1}`, o, 'oblique')).join('\n        ')}
      </div>
    </section>`
        : ''

      const sliderHtml =
        t.before?.src && t.after?.src
          ? `<div class="curtain-wrap" data-curtain hidden>
      <div class="curtain-stage">
        <img class="curtain-after" src="${escapeHtml(t.after.src)}" alt="After (North-Up)" />
        <div class="curtain-before-clip" style="width: 50%">
          <img class="curtain-before" src="${escapeHtml(t.before.src)}" alt="Before (North-Up)" />
        </div>
        <span class="curtain-tag left">BEFORE</span>
        <span class="curtain-tag right">AFTER</span>
        <div class="curtain-line" style="left: 50%"></div>
      </div>
      <input type="range" class="curtain-range" min="0" max="100" value="50" aria-label="Before and after split" />
    </div>`
          : `<div class="curtain-wrap missing" data-curtain hidden>Both Before and After images are required for split view.</div>`

      return `<section class="tab-panel${i === 0 ? ' active' : ''}" data-panel-index="${i}" role="tabpanel"${i === 0 ? '' : ' hidden'}>
    <div class="panel-header">
      <div>
        <h2>${escapeHtml(t.title)}</h2>
        ${t.subtitle ? `<p class="subtitle">${escapeHtml(t.subtitle)}</p>` : ''}
      </div>
      <div class="chip-row">${metricChips}${metaBadges}${sourceNote}</div>
    </div>
    ${t.note ? `<p class="note">${escapeHtml(t.note)}</p>` : ''}
    <div class="three-up" data-grid>
      ${refCard}
      ${beforeCard}
      ${afterCard}
    </div>
    ${sliderHtml}
    ${obliquesHtml}
  </section>`
    })
    .join('\n  ')

  const metaState = safeJsonForScript(tabs.map((t) => ({ id: t.id, title: t.title })))

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${docTitle}</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0c0f14;
      --surface: #141922;
      --surface-2: #1b2230;
      --border: #2a3345;
      --text: #e8edf5;
      --muted: #93a0b5;
      --accent: #f5b942;
      --accent-soft: rgba(245, 185, 66, 0.14);
      --radius: 12px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 18px 20px 32px;
      background: var(--bg);
      color: var(--text);
      font: 13px/1.45 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 12px;
    }
    h1 { margin: 0; font-size: 18px; letter-spacing: -0.01em; }
    .head-sub { margin: 3px 0 0; color: var(--muted); font-size: 12px; }
    .controls { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .tab-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 14px;
    }
    button {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      padding: 6px 11px;
      border-radius: 8px;
      font: 600 12px/1.2 inherit;
    }
    button:hover { background: var(--surface-2); }
    button.active {
      border-color: var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
    }
    .panel-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 10px;
    }
    h2 { margin: 0; font-size: 15px; }
    .subtitle { margin: 2px 0 0; color: var(--muted); font-size: 12px; }
    .note {
      margin: 0 0 12px;
      padding: 8px 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 3px solid var(--accent);
      border-radius: 8px;
      color: var(--text);
    }
    .chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .meta-chip, .metric-chip {
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--muted);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .metric-chip strong { color: var(--text); font-weight: 600; }
    .meta-chip.source { color: var(--text); }
    .three-up {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    .three-up.single-focus .card { display: none; }
    .three-up.single-focus .card.focused { display: flex; grid-column: 1 / -1; }
    .card {
      margin: 0;
      display: flex;
      flex-direction: column;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 8px 11px;
      border-bottom: 1px solid var(--border);
      background: var(--surface-2);
    }
    .card-title { font-weight: 600; font-size: 12px; }
    .pill {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.07);
      color: var(--muted);
    }
    .frame {
      position: relative;
      background: #07090d;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 220px;
    }
    .frame img {
      display: block;
      width: 100%;
      height: auto;
      max-height: 70vh;
      object-fit: contain;
    }
    .caption {
      padding: 7px 11px;
      color: var(--muted);
      font-size: 11px;
      border-top: 1px solid var(--border);
    }
    .missing {
      padding: 36px 16px;
      color: var(--muted);
      text-align: center;
      font-size: 12px;
    }
    .obliques { margin-top: 16px; }
    .section-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 8px;
    }
    .oblique-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .curtain-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 10px;
    }
    .curtain-stage {
      position: relative;
      width: 100%;
      max-width: 900px;
      margin: 0 auto;
      overflow: hidden;
      border-radius: 8px;
      background: #07090d;
    }
    .curtain-after { display: block; width: 100%; height: auto; }
    .curtain-before-clip {
      position: absolute;
      inset: 0 auto 0 0;
      overflow: hidden;
    }
    .curtain-before {
      display: block;
      height: 100%;
      width: auto;
      max-width: none;
    }
    .curtain-line {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--accent);
      pointer-events: none;
    }
    .curtain-tag {
      position: absolute;
      top: 10px;
      padding: 3px 7px;
      border-radius: 5px;
      background: rgba(12, 15, 20, 0.8);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .curtain-tag.left { left: 10px; }
    .curtain-tag.right { right: 10px; }
    .curtain-range {
      display: block;
      width: 100%;
      max-width: 900px;
      margin: 10px auto 2px;
      accent-color: var(--accent);
    }
    footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 11px;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media (max-width: 900px) {
      .three-up { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${docTitle}</h1>
      <p class="head-sub">${docSubtitle}</p>
    </div>
    <div class="controls" role="group" aria-label="View mode">
      <button type="button" data-mode="grid" class="active">3-Up</button>
      <button type="button" data-mode="real">Ref</button>
      <button type="button" data-mode="before">Before</button>
      <button type="button" data-mode="after">After</button>
      <button type="button" data-mode="split">Before/After Split</button>
    </div>
  </header>
  ${tabs.length > 1 ? `<nav class="tab-bar" role="tablist" aria-label="Comparison scenes">\n      ${tabButtonsHtml}\n    </nav>` : ''}
  <main>
  ${tabPanelsHtml}
  </main>
  <footer>
    <span>${attribution}</span>
    <span>Generated ${generatedAt}</span>
  </footer>
  <script>
    (() => {
      const TABS = ${metaState};
      const tabBtns = [...document.querySelectorAll('.tab-btn')];
      const panels = [...document.querySelectorAll('.tab-panel')];
      const modeBtns = [...document.querySelectorAll('[data-mode]')];
      let activeTab = 0;
      let activeMode = 'grid';

      function syncCurtainSizes(panel) {
        const afterImg = panel.querySelector('.curtain-after');
        const beforeImg = panel.querySelector('.curtain-before');
        if (afterImg && beforeImg && afterImg.clientWidth > 0) {
          beforeImg.style.width = afterImg.clientWidth + 'px';
          beforeImg.style.height = afterImg.clientHeight + 'px';
        }
      }

      function applyMode(mode) {
        activeMode = mode;
        modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
        panels.forEach((panel) => {
          const grid = panel.querySelector('[data-grid]');
          const curtain = panel.querySelector('[data-curtain]');
          if (mode === 'split') {
            grid.hidden = true;
            curtain.hidden = false;
            syncCurtainSizes(panel);
          } else {
            grid.hidden = false;
            curtain.hidden = true;
            const single = mode !== 'grid';
            grid.classList.toggle('single-focus', single);
            grid.querySelectorAll('.card').forEach((c) => c.classList.toggle('focused', c.dataset.pane === mode));
          }
        });
      }

      function selectTab(index) {
        activeTab = Math.max(0, Math.min(TABS.length - 1, index));
        tabBtns.forEach((b, i) => {
          b.classList.toggle('active', i === activeTab);
          b.setAttribute('aria-selected', i === activeTab ? 'true' : 'false');
        });
        panels.forEach((p, i) => {
          p.classList.toggle('active', i === activeTab);
          p.hidden = i !== activeTab;
        });
        if (activeMode === 'split') syncCurtainSizes(panels[activeTab]);
      }

      tabBtns.forEach((b) => b.addEventListener('click', () => selectTab(Number(b.dataset.tabIndex))));
      modeBtns.forEach((b) => b.addEventListener('click', () => applyMode(b.dataset.mode)));

      document.querySelectorAll('.curtain-wrap').forEach((wrap) => {
        const range = wrap.querySelector('.curtain-range');
        const clip = wrap.querySelector('.curtain-before-clip');
        const line = wrap.querySelector('.curtain-line');
        if (!range || !clip || !line) return;
        range.addEventListener('input', () => {
          const pct = range.value + '%';
          clip.style.width = pct;
          line.style.left = pct;
        });
        const afterImg = wrap.querySelector('.curtain-after');
        if (afterImg) afterImg.addEventListener('load', () => syncCurtainSizes(wrap.closest('.tab-panel')));
      });

      window.addEventListener('resize', () => {
        if (activeMode === 'split' && panels[activeTab]) syncCurtainSizes(panels[activeTab]);
      });

      window.addEventListener('keydown', (ev) => {
        if (ev.target && /input|textarea|select/i.test(ev.target.tagName)) return;
        if (ev.key === '1') applyMode('grid');
        else if (ev.key === '2') applyMode('real');
        else if (ev.key === '3') applyMode('before');
        else if (ev.key === '4') applyMode('after');
        else if (ev.key === '5') applyMode('split');
        else if (ev.key === 'ArrowRight' && TABS.length > 1) selectTab(activeTab + 1);
        else if (ev.key === 'ArrowLeft' && TABS.length > 1) selectTab(activeTab - 1);
      });
    })();
  </script>
</body>
</html>
`
}

export function parseArgs(argv) {
  const args = { manifest: null, out: null, embed: true, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--manifest' || a === '-m') args.manifest = argv[++i]
    else if (a === '--out' || a === '-o') args.out = argv[++i]
    else if (a === '--embed') args.embed = true
    else if (a === '--no-embed') args.embed = false
    else if (a === '--help' || a === '-h') args.help = true
    else throw new Error(`Unknown flag: ${a}`)
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log('Usage: node tools/audit/render3wayHtml.mjs --manifest <json> --out <file.html> [--no-embed]')
    return
  }
  if (!args.manifest) throw new Error('Missing --manifest <json>')
  if (!args.out) throw new Error('Missing --out <file.html>')

  const manifestPath = resolve(args.manifest)
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const html = render3wayHtml(manifest, { embedImages: args.embed, baseDir: dirname(manifestPath) })

  const outPath = resolve(args.out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, html, 'utf8')
  console.log(JSON.stringify({ out: outPath, bytes: Buffer.byteLength(html, 'utf8'), embedded: args.embed }))
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isDirectRun) {
  try {
    main()
  } catch (err) {
    console.error(`[ref:compare] ${err.message}`)
    process.exit(1)
  }
}
