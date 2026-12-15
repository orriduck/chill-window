// Image measures for the landscape scorer (.agents/skills/landscape-acceptance/SKILL.md).
// Images are { w, h, data } with RGBA bytes. Every function is pure so it can be tested without a GPU.

const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
const r3 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 1000) / 1000)

/** 1 where two renders of the same camera differ (mean channel difference above `t`). */
export function diffMask(a, b, t = 6) {
  const n = a.w * a.h
  const m = new Uint8Array(n)
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const d = (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2])) / 3
    if (d > t) m[p] = 1
  }
  return m
}

/**
 * Like diffMask against a sky render, but robust to frame-to-frame noise: a pixel counts only when it differs from
 * two separate sky renders and those two agree with each other there (moving clouds and temporal dither drop out).
 */
export function stableDiff(img, sky1, sky2, t = 3) {
  const a = diffMask(img, sky1, t)
  const b = diffMask(img, sky2, t)
  const noise = diffMask(sky1, sky2, 2)
  for (let i = 0; i < a.length; i++) a[i] = a[i] && b[i] && !noise[i] ? 1 : 0
  return a
}

/** Pixels that a layer-only render shows and the full render shows the same way (the layer is not hidden there). */
export function visibleLayerMask(full, layer, sky, t = 6, same = 14) {
  const inLayer = diffMask(layer, sky, t)
  const n = full.w * full.h
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (!inLayer[p]) continue
    const d = (Math.abs(full.data[i] - layer.data[i]) + Math.abs(full.data[i + 1] - layer.data[i + 1]) + Math.abs(full.data[i + 2] - layer.data[i + 2])) / 3
    if (d > same) inLayer[p] = 0
  }
  return inLayer
}

/** Keep a mask pixel only when at least 5 of its 3 × 3 neighbourhood is set (drops dither and haze speckle). */
export function denoise(mask, w, h) {
  const out = new Uint8Array(mask.length)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      let n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += mask[(y + dy) * w + x + dx]
      if (n >= 5) out[y * w + x] = 1
    }
  return out
}

export function maskShare(mask) {
  let c = 0
  for (let i = 0; i < mask.length; i++) c += mask[i]
  return mask.length ? c / mask.length : 0
}

function median(values) {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

const DEG = Math.PI / 180

/**
 * Fold a 360° sweep into 2° compass bins. Each frame holds the band-only render's mask (`band`), the full render's
 * non-sky mask (`nonSky`), the compass heading of its centre and a level camera (pitch 0) with vertical field of view
 * `vfovDeg`. Per bin (median over its columns): band top and bottom elevation, scene top elevation, and the share of
 * band columns with sky inside the band (holes). Elevations are degrees above the camera's level line.
 */
export function sweepBins(frames, { vfovDeg, binDeg = 2 }) {
  const n = Math.round(360 / binDeg)
  const cols = Array.from({ length: n }, () => ({ bandTop: [], bandBottom: [], sceneTop: [], holes: 0, cols: 0 }))
  for (const f of frames) {
    const { w, h, band, nonSky, headingDeg } = f
    const tv = Math.tan((vfovDeg / 2) * DEG)
    const th = tv * (w / h)
    const elev = (y) => Math.atan((0.5 - (y + 0.5) / h) * 2 * tv) / DEG
    for (let x = 0; x < w; x++) {
      const bearing = headingDeg + Math.atan((((x + 0.5) / w) - 0.5) * 2 * th) / DEG
      const b = cols[Math.floor((((bearing % 360) + 360) % 360) / binDeg) % n]
      let top = -1
      let bottom = -1
      let gap = 0
      let holes = 0
      let scene = -1
      for (let y = 0; y < h; y++) {
        const p = y * w + x
        if (band[p]) {
          if (top < 0) top = y
          else holes += gap
          gap = 0
          bottom = y
        } else if (top >= 0) gap++
        if (scene < 0 && nonSky[p]) scene = y
      }
      b.cols++
      if (top >= 0) {
        b.bandTop.push(elev(top))
        b.bandBottom.push(elev(bottom))
        if (holes > Math.max(2, h * 0.01)) b.holes++
      }
      b.sceneTop.push(scene >= 0 ? elev(scene) : -90)
    }
  }
  return cols.map((c, i) => ({
    bearingDeg: i * binDeg,
    cols: c.cols,
    band: c.cols ? c.bandTop.length / c.cols : 0,
    bandTopDeg: c.bandTop.length ? median(c.bandTop) : null,
    bandBottomDeg: c.bandBottom.length ? median(c.bandBottom) : null,
    sceneTopDeg: c.sceneTop.length ? median(c.sceneTop) : null,
    holeShare: c.bandTop.length ? c.holes / c.bandTop.length : 0
  }))
}

/**
 * Compare the sweep with the OSM skyline profiles of the station card (`rings.skyline`: 2° bins, elevation in degrees).
 * The band should rise to the far skyline and terrain silhouette (`terrain`, `outer`, `far`) and no higher.
 * - gap: OSM has hills or a skyline here (≥ 0.5°) but the frame shows open sky ≥ 1° below it, and no band reaches it
 * - floating: band columns whose bottom sits ≥ 1° above the level line (the band hangs in the sky)
 * - overshoot: band top ≥ 1.5° above the highest OSM profile (a picture standing in the sky)
 * - holes: sky inside the band in ≥ 30 % of a bin's band columns
 */
export function horizonAudit(bins, skyline) {
  const at = (k, i) => {
    const v = skyline?.[k]?.[i]
    return typeof v === 'number' ? v : 0
  }
  const rows = bins.map((b, i) => {
    const want = Math.max(at('terrain', i), at('outer', i), at('far', i))
    const kind = []
    const hasBand = b.band >= 0.5 && b.bandTopDeg !== null
    if (want >= 0.5 && (b.sceneTopDeg ?? -90) < want - 1 && (!hasBand || b.bandTopDeg < want - 1)) kind.push('gap')
    if (hasBand && b.bandBottomDeg >= 1) kind.push('floating')
    if (hasBand && b.bandTopDeg > Math.max(want, 0.5) + 1.5) kind.push('overshoot')
    if (hasBand && b.holeShare >= 0.3) kind.push('holes')
    return { bearingDeg: b.bearingDeg, want, hasBand, kind, bottom: b.bandBottomDeg, err: hasBand ? b.bandTopDeg - want : null, over: hasBand ? b.bandTopDeg - Math.max(want, 0.5) : null }
  })
  const n = rows.length || 1
  const share = (k) => r3((rows.filter((r) => r.kind.includes(k)).length / n) * 100)
  const errs = rows.filter((r) => r.err !== null && r.want >= 0.5).map((r) => r.err)
  const runs = []
  for (const k of ['gap', 'floating', 'overshoot', 'holes']) {
    let run = null
    for (const r of [...rows, { kind: [] }]) {
      if (r.kind.includes(k)) {
        if (!run) run = { kind: k, from: r.bearingDeg, to: r.bearingDeg + 2, worstDeg: 0 }
        run.to = r.bearingDeg + 2
        run.worstDeg = Math.max(run.worstDeg, k === 'overshoot' ? r.over : k === 'gap' ? r.want : 0)
      } else if (run) {
        runs.push({ ...run, widthDeg: run.to - run.from, worstDeg: r3(run.worstDeg) })
        run = null
      }
    }
  }
  return {
    bins: rows.length,
    bandCoveragePct: r3((rows.filter((r) => r.hasBand).length / n) * 100),
    visibleGapPct: share('gap'),
    floatingPct: share('floating'),
    overshootPct: share('overshoot'),
    holePct: share('holes'),
    bandRmsDeg: errs.length ? r3(Math.sqrt(errs.reduce((a, e) => a + e * e, 0) / errs.length)) : null,
    worst: runs.sort((a, b) => b.widthDeg - a.widthDeg).slice(0, 8),
    profile: rows.map((r) => [r.bearingDeg, r3(r.want), r.hasBand ? r3(r.want + r.err) : null, r.hasBand ? r3(r.bottom) : null, r.kind.join('+') || null])
  }
}

/** 8 hue × 3 saturation × 4 value bins, normalised. Pixels outside `mask` are skipped. */
export function colourHistogram(img, mask = null) {
  const bins = new Float64Array(96)
  let n = 0
  const d = img.data
  for (let p = 0, i = 0; p < img.w * img.h; p++, i += 4) {
    if (mask && !mask[p]) continue
    const r = d[i] / 255
    const g = d[i + 1] / 255
    const b = d[i + 2] / 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const c = max - min
    let hue = 0
    if (c > 1e-6) {
      if (max === r) hue = ((g - b) / c + 6) % 6
      else if (max === g) hue = (b - r) / c + 2
      else hue = (r - g) / c + 4
    }
    const s = max > 0 ? c / max : 0
    const hb = Math.min(7, Math.floor((hue / 6) * 8))
    const sb = s < 0.12 ? 0 : s < 0.35 ? 1 : 2
    const vb = Math.min(3, Math.floor(max * 4))
    bins[(sb === 0 ? 0 : hb) * 12 + sb * 4 + vb]++
    n++
  }
  if (n) for (let i = 0; i < bins.length; i++) bins[i] /= n
  return { bins, pixels: n }
}

/** Total variation distance of two histograms: 0 same palette, 1 no overlap. */
export function histogramDistance(a, b) {
  let s = 0
  for (let i = 0; i < a.bins.length; i++) s += Math.abs(a.bins[i] - b.bins[i])
  return r3(s / 2)
}

/** Bins holding at least 1 % of the pixels, and the palette entropy in bits. */
export function paletteRichness(hist) {
  let bins = 0
  let entropy = 0
  for (const p of hist.bins) {
    if (p >= 0.01) bins++
    if (p > 0) entropy -= p * Math.log2(p)
  }
  return { bins, entropyBits: r3(entropy) }
}

function lumaPlane(img) {
  const out = new Float32Array(img.w * img.h)
  for (let p = 0, i = 0; p < out.length; p++, i += 4) out[p] = luma(img.data, i)
  return out
}

/** Share of masked pixels on a strong edge (Sobel magnitude over `t`): a proxy for surface detail at this view size. */
export function edgeDensity(img, mask = null, t = 48) {
  const { w, h } = img
  const L = lumaPlane(img)
  let edges = 0
  let n = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x
      if (mask && !mask[p]) continue
      const gx = L[p - w + 1] + 2 * L[p + 1] + L[p + w + 1] - L[p - w - 1] - 2 * L[p - 1] - L[p + w - 1]
      const gy = L[p + w - 1] + 2 * L[p + w] + L[p + w + 1] - L[p - w - 1] - 2 * L[p - w] - L[p - w + 1]
      n++
      if (Math.hypot(gx, gy) > t) edges++
    }
  }
  return n ? r3(edges / n) : null
}

/**
 * How strongly the masked area repeats one horizontal pattern: the highest normalised autocorrelation of the
 * row gradient at a lag of 6–80 px, averaged over rows that are mostly masked. A single window grid on every
 * facade scores high (≥ 0.5); varied facades and photos score lower.
 */
export function periodicity(img, mask = null) {
  const { w, h } = img
  const L = lumaPlane(img)
  const acc = new Float64Array(81)
  let rows = 0
  for (let y = 0; y < h; y += 2) {
    let inMask = 0
    for (let x = 0; x < w; x++) inMask += mask ? mask[y * w + x] : 1
    if (inMask < w * 0.5) continue
    const g = new Float32Array(w - 1)
    let mean = 0
    for (let x = 0; x < w - 1; x++) {
      const p = y * w + x
      g[x] = mask && !(mask[p] && mask[p + 1]) ? 0 : L[p + 1] - L[p]
      mean += g[x]
    }
    mean /= g.length
    let v0 = 0
    for (let x = 0; x < g.length; x++) {
      g[x] -= mean
      v0 += g[x] * g[x]
    }
    if (v0 < 1e-3) continue
    rows++
    for (let lag = 6; lag <= 80; lag++) {
      let s = 0
      for (let x = 0; x + lag < g.length; x++) s += g[x] * g[x + lag]
      acc[lag] += s / v0
    }
  }
  if (!rows) return null
  let best = 0
  for (let lag = 6; lag <= 80; lag++) best = Math.max(best, acc[lag] / rows)
  return r3(best)
}

/** Skyline per column (row of the first non-sky pixel, 0 top .. 1 bottom) from a non-sky mask. */
export function skylineFromMask(mask, w, h) {
  const out = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    let y = 0
    while (y < h && !mask[y * w + x]) y++
    out[x] = y / h
  }
  return out
}

/**
 * Sky mask of a photo with no sky render: walk down each column from the top while the colour stays close to the
 * pixel above and bright. Holds for clear or evenly overcast skies; returns null when the top row is not sky-like.
 */
export function photoNonSkyMask(img) {
  const { w, h, data: d } = img
  let topBright = 0
  for (let x = 0; x < w; x++) topBright += luma(d, x * 4)
  if (topBright / w < 110) return null
  const m = new Uint8Array(w * h).fill(1)
  for (let x = 0; x < w; x++) {
    let prev = x * 4
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4
      const step = (Math.abs(d[i] - d[prev]) + Math.abs(d[i + 1] - d[prev + 1]) + Math.abs(d[i + 2] - d[prev + 2])) / 3
      if (luma(d, i) < 95 || step > 14) break
      m[y * w + x] = 0
      prev = i
    }
  }
  return m
}

/**
 * Whether a photo can stand for an outdoor daylight view: at least 5 % open sky that is blue (b − r ≥ 8) or bright
 * overcast (luma ≥ 185). Tunnels, halls and night shots fail and are left out of the measures and the judge pack.
 */
export function photoUsable(img, nonSky) {
  if (!nonSky) return { ok: false, why: 'no sky at the top of the frame (indoor, tunnel or night)' }
  let n = 0
  let r = 0
  let b = 0
  let l = 0
  const d = img.data
  for (let p = 0; p < nonSky.length; p++) {
    if (nonSky[p]) continue
    n++
    r += d[p * 4]
    b += d[p * 4 + 2]
    l += luma(d, p * 4)
  }
  const share = n / nonSky.length
  if (share < 0.05) return { ok: false, why: `only ${Math.round(share * 100)} % open sky` }
  if ((b - r) / n < 8 && l / n < 185) return { ok: false, why: 'the "sky" is grey and dim (a ceiling or tunnel, not sky)' }
  return { ok: true, why: null }
}

/** IoU of the areas below two skylines (both 0..1 per column, resampled to the shorter one). */
export function skylineIoU(a, b) {
  const n = Math.min(a.length, b.length)
  let inter = 0
  let uni = 0
  for (let i = 0; i < n; i++) {
    const ya = 1 - a[Math.floor((i / n) * a.length)]
    const yb = 1 - b[Math.floor((i / n) * b.length)]
    inter += Math.min(ya, yb)
    uni += Math.max(ya, yb)
  }
  return uni ? r3(inter / uni) : null
}

/** The image measures that one shot contributes, over `mask` (the visible station kit, or all non-sky pixels). */
export function shotMeasures(img, mask) {
  const hist = colourHistogram(img, mask)
  const pal = paletteRichness(hist)
  return {
    maskPct: r3(maskShare(mask) * 100),
    edgeDensity: edgeDensity(img, mask),
    periodicity: periodicity(img, mask),
    paletteBins: pal.bins,
    paletteEntropyBits: pal.entropyBits,
    hist
  }
}
