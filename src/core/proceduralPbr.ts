import * as THREE from 'three/webgpu'

export interface ProceduralPbrSet {
  albedo: THREE.CanvasTexture
  normal: THREE.CanvasTexture
  roughness: THREE.CanvasTexture
}

export interface ProceduralTextureLibrary {
  ashlarStone: ProceduralPbrSet
  timberClapboard: ProceduralPbrSet
  timberDeck: ProceduralPbrSet
  snowMicro: ProceduralPbrSet
  barkConifer: ProceduralPbrSet
  barkBirch: ProceduralPbrSet
  windowMuntin: THREE.CanvasTexture
  foliageSpruce: THREE.CanvasTexture
  foliageMaple: THREE.CanvasTexture
  foliageBirch: THREE.CanvasTexture
}

let cachedLibrary: ProceduralTextureLibrary | null = null

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

function wrapTexture(canvas: HTMLCanvasElement, isColor: boolean, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/**
 * Derive a clean tangent-space normal map from a tileable grayscale height buffer [0..1].
 */
function buildNormalFromHeight(height: Float32Array, size: number, strength = 2.6): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const data = img.data

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size
    const yp = (y + 1) % size
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size
      const xp = (x + 1) % size

      const hL = height[y * size + xm]
      const hR = height[y * size + xp]
      const hD = height[ym * size + x]
      const hU = height[yp * size + x]

      const dx = (hL - hR) * strength
      const dy = (hD - hU) * strength
      const dz = 1.0
      const invLen = 1 / Math.hypot(dx, dy, dz)

      const idx = (y * size + x) * 4
      data[idx + 0] = Math.round((dx * invLen * 0.5 + 0.5) * 255)
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255)
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255)
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function buildRoughnessCanvas(rough: Float32Array, size: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size)
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)))
    d[i * 4 + 0] = v
    d[i * 4 + 1] = v
    d[i * 4 + 2] = v
    d[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/**
 * 1. Weathered Ashlar Stone Masonry PBR (stone-arch viaducts, bridge piers, tunnel portals, station plinths)
 */
function buildAshlarStonePbr(size = 256): ProceduralPbrSet {
  const rand = seededRand(104729)
  const [albedoC, aCtx] = makeCanvas(size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  // Base mortar bed
  aCtx.fillStyle = '#474c52'
  aCtx.fillRect(0, 0, size, size)
  height.fill(0.18)
  rough.fill(0.95)

  const rows = 8
  const rowH = size / rows
  const mortar = 3

  for (let r = 0; r < rows; r++) {
    const cols = 4
    const colW = size / cols
    const offset = (r % 2) * (colW * 0.5)

    for (let c = -1; c <= cols; c++) {
      const x0 = Math.floor(c * colW + offset + mortar * 0.5)
      const y0 = Math.floor(r * rowH + mortar * 0.5)
      const w = Math.floor(colW - mortar)
      const h = Math.floor(rowH - mortar)

      const shade = 116 + Math.floor((rand() - 0.5) * 34)
      const warmShift = Math.floor((rand() - 0.45) * 14)
      const rr = Math.max(60, Math.min(200, shade + warmShift))
      const gg = Math.max(62, Math.min(200, shade + Math.floor(warmShift * 0.5)))
      const bb = Math.max(68, Math.min(210, shade + 6))

      aCtx.fillStyle = `rgb(${rr},${gg},${bb})`
      aCtx.fillRect(x0, y0, w, h)

      // Subtle bevel & chisel highlight along upper block face
      aCtx.fillStyle = `rgba(235, 240, 246, 0.14)`
      aCtx.fillRect(x0, y0, w, 3)
      aCtx.fillStyle = `rgba(18, 22, 28, 0.22)`
      aCtx.fillRect(x0, y0 + h - 3, w, 3)

      const blockH = 0.72 + rand() * 0.24
      const blockR = 0.76 + rand() * 0.18
      for (let py = y0; py < y0 + h; py++) {
        const wy = ((py % size) + size) % size
        const edgeY = Math.min(py - y0, y0 + h - 1 - py)
        const bevY = Math.min(1, edgeY / 4)
        for (let px = x0; px < x0 + w; px++) {
          const wx = ((px % size) + size) % size
          const edgeX = Math.min(px - x0, x0 + w - 1 - px)
          const bev = Math.min(bevY, Math.min(1, edgeX / 4))
          const grain = (Math.sin(wx * 0.45 + wy * 0.25) * 0.5 + 0.5) * 0.08
          height[wy * size + wx] = 0.22 + (blockH - 0.22) * bev + grain
          rough[wy * size + wx] = blockR - grain * 0.3
        }
      }
    }
  }

  // Subtle mineral speckles & weathering streaks
  for (let i = 0; i < 650; i++) {
    const sx = rand() * size
    const sy = rand() * size
    const sr = 0.8 + rand() * 2.2
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(25,30,36,0.16)' : 'rgba(218,226,232,0.12)'
    aCtx.fillRect(sx, sy, sr, sr)
  }

  return {
    albedo: wrapTexture(albedoC, true),
    normal: wrapTexture(buildNormalFromHeight(height, size, 3.8), false),
    roughness: wrapTexture(buildRoughnessCanvas(rough, size), false)
  }
}

/**
 * 2. Vertical Nordic Timber Clapboard Siding PBR (station houses & hillside village chalets)
 */
function buildTimberClapboardPbr(size = 256): ProceduralPbrSet {
  const rand = seededRand(22911)
  const [albedoC, aCtx] = makeCanvas(size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  const boards = 12
  const bw = size / boards

  for (let b = 0; b < boards; b++) {
    const x0 = Math.floor(b * bw)
    const w = Math.ceil(bw)
    const lum = 224 + Math.floor((rand() - 0.5) * 26)
    aCtx.fillStyle = `rgb(${lum},${lum - 3},${lum - 7})`
    aCtx.fillRect(x0, 0, w, size)

    // Vertical groove shadow line between clapboard battens
    aCtx.fillStyle = 'rgba(20, 16, 14, 0.42)'
    aCtx.fillRect(x0, 0, 2, size)
    aCtx.fillStyle = 'rgba(255, 252, 245, 0.16)'
    aCtx.fillRect(x0 + 2, 0, 2, size)

    // Subtle vertical wood grain fibers
    for (let f = 0; f < 16; f++) {
      const fx = x0 + 3 + rand() * Math.max(1, w - 5)
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(30,22,16,0.08)' : 'rgba(255,250,242,0.06)'
      aCtx.fillRect(fx, 0, 1, size)
    }

    for (let y = 0; y < size; y++) {
      for (let x = x0; x < Math.min(size, x0 + w); x++) {
        const localX = (x - x0) / bw
        const seam = localX < 0.11 ? 0.15 : 0.72 + Math.sin(localX * Math.PI) * 0.16
        const grain = Math.sin(x * 1.4 + y * 0.08 + b * 2.1) * 0.04
        height[y * size + x] = seam + grain
        rough[y * size + x] = localX < 0.11 ? 0.94 : 0.76 + grain
      }
    }
  }

  return {
    albedo: wrapTexture(albedoC, true),
    normal: wrapTexture(buildNormalFromHeight(height, size, 3.2), false),
    roughness: wrapTexture(buildRoughnessCanvas(rough, size), false)
  }
}

/**
 * 3. Weathered Platform Timber Deck Planks PBR
 */
function buildTimberDeckPbr(size = 256): ProceduralPbrSet {
  const rand = seededRand(88173)
  const [albedoC, aCtx] = makeCanvas(size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  const planks = 10
  const ph = size / planks

  for (let p = 0; p < planks; p++) {
    const y0 = Math.floor(p * ph)
    const h = Math.ceil(ph)
    const baseR = 132 + Math.floor((rand() - 0.5) * 28)
    const baseG = 94 + Math.floor((rand() - 0.5) * 20)
    const baseB = 64 + Math.floor((rand() - 0.5) * 16)
    aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`
    aCtx.fillRect(0, y0, size, h)

    aCtx.fillStyle = 'rgba(18, 13, 10, 0.45)'
    aCtx.fillRect(0, y0, size, 2)

    for (let g = 0; g < 18; g++) {
      const gy = y0 + 2 + rand() * Math.max(1, h - 3)
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(32,20,12,0.11)' : 'rgba(225,205,180,0.08)'
      aCtx.fillRect(0, gy, size, 1)
    }

    for (let y = y0; y < Math.min(size, y0 + h); y++) {
      const ly = (y - y0) / ph
      for (let x = 0; x < size; x++) {
        const seam = ly < 0.09 ? 0.12 : 0.76
        const grain = Math.sin(x * 0.09 + y * 1.1 + p * 3.7) * 0.05
        height[y * size + x] = seam + grain
        rough[y * size + x] = ly < 0.09 ? 0.94 : 0.72 + grain
      }
    }
  }

  return {
    albedo: wrapTexture(albedoC, true),
    normal: wrapTexture(buildNormalFromHeight(height, size, 2.8), false),
    roughness: wrapTexture(buildRoughnessCanvas(rough, size), false)
  }
}

/**
 * 4. Wind-Rippled Alpine Snow Micro-Normal & Sparkle Roughness PBR
 */
function buildSnowMicroPbr(size = 256): ProceduralPbrSet {
  const rand = seededRand(55109)
  const [albedoC, aCtx] = makeCanvas(size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  const img = aCtx.createImageData(size, size)
  const d = img.data

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2
      // Isotropic fine granular snow / soil micro-texture (zero directional diagonal striping!)
      const micro =
        (Math.sin(u * 4.0 + v * 3.0) * Math.cos(u * 3.0 - v * 5.0)) * 0.22 +
        (Math.sin(u * 9.0 - v * 7.0) * 0.14) +
        ((rand() - 0.5) * 0.28)
      const sparkle = rand() > 0.985 ? 1.0 : 0.0
      height[y * size + x] = 0.5 + micro * 0.42
      rough[y * size + x] = sparkle > 0.5 ? 0.12 : 0.72 + (rand() - 0.5) * 0.12

      const lum = Math.max(222, Math.min(255, Math.round(240 + micro * 12 + sparkle * 16)))
      const idx = (y * size + x) * 4
      d[idx + 0] = lum - 2
      d[idx + 1] = lum
      d[idx + 2] = Math.min(255, lum + 4)
      d[idx + 3] = 255
    }
  }
  aCtx.putImageData(img, 0, 0)

  return {
    albedo: wrapTexture(albedoC, true),
    normal: wrapTexture(buildNormalFromHeight(height, size, 1.45), false),
    roughness: wrapTexture(buildRoughnessCanvas(rough, size), false)
  }
}

/**
 * 5. Furrowed Conifer Bark & Speckled White Silver Birch Bark PBR
 */
function buildBarkPbr(kind: 'conifer' | 'birch', size = 128): ProceduralPbrSet {
  const rand = seededRand(kind === 'conifer' ? 7711 : 9931)
  const [albedoC, aCtx] = makeCanvas(size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  if (kind === 'conifer') {
    aCtx.fillStyle = '#473324'
    aCtx.fillRect(0, 0, size, size)
    for (let i = 0; i < 90; i++) {
      const x = rand() * size
      const w = 2 + rand() * 5
      aCtx.fillStyle = rand() > 0.45 ? '#342318' : '#5e4431'
      aCtx.fillRect(x, 0, w, size)
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ridge = Math.sin((x / size) * Math.PI * 18 + Math.sin((y / size) * Math.PI * 4) * 1.4)
        height[y * size + x] = 0.5 + ridge * 0.38
        rough[y * size + x] = 0.88 + (rand() - 0.5) * 0.08
      }
    }
  } else {
    // Iconic Nordic Silver Birch: pale chalk-white bark with dark horizontal lenticels
    aCtx.fillStyle = '#e5e2db'
    aCtx.fillRect(0, 0, size, size)
    for (let i = 0; i < 85; i++) {
      const x = rand() * size
      const y = rand() * size
      const w = 6 + rand() * 22
      const h = 1.2 + rand() * 2.4
      aCtx.fillStyle = rand() > 0.3 ? '#343230' : '#8a8278'
      aCtx.fillRect(x, y, w, h)
    }
    for (let i = 0; i < size * size; i++) {
      height[i] = 0.65 + (rand() - 0.5) * 0.14
      rough[i] = 0.78 + (rand() - 0.5) * 0.1
    }
  }

  return {
    albedo: wrapTexture(albedoC, true),
    normal: wrapTexture(buildNormalFromHeight(height, size, 2.6), false),
    roughness: wrapTexture(buildRoughnessCanvas(rough, size), false)
  }
}

/**
 * 6. Framed Multi-Pane Glowing Nordic Cottage Window Texture (with wooden muntins & warm interior glow)
 */
function buildWindowMuntinTexture(size = 128): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size)
  // Warm amber interior glow gradient (brighter warm lamp center, softly shaded upper curtain hint)
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.56, 8, size * 0.5, size * 0.5, size * 0.68)
  grad.addColorStop(0, '#fff2cb')
  grad.addColorStop(0.55, '#f6be68')
  grad.addColorStop(1, '#c87f35')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // Subtle upper drape silhouette
  ctx.fillStyle = 'rgba(72, 42, 22, 0.25)'
  ctx.fillRect(0, 0, size, size * 0.16)

  // Crisp ivory wooden outer frame & 2x3 pane muntin bars
  ctx.strokeStyle = '#efe8db'
  ctx.lineWidth = 10
  ctx.strokeRect(5, 5, size - 10, size - 10)

  ctx.fillStyle = '#e8e0d0'
  ctx.fillRect(size * 0.5 - 3, 4, 6, size - 8)
  ctx.fillRect(4, size * 0.36 - 2, size - 8, 5)
  ctx.fillRect(4, size * 0.68 - 2, size - 8, 5)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * 7. Crisp Alpha-Cutout Botanical Foliage Spray Textures (Spruce needle bough, Autumn Maple cluster, Birch sprig)
 * Anchored at bottom-center (v=1 -> stem base) radiating outward toward tip (v=0).
 */
function buildFoliageSprayTexture(kind: 'spruce' | 'maple' | 'birch', size = 256): THREE.CanvasTexture {
  const rand = seededRand(kind === 'spruce' ? 31415 : kind === 'maple' ? 27182 : 16180)
  const [c, ctx] = makeCanvas(size)
  ctx.clearRect(0, 0, size, size)

  if (kind === 'spruce') {
    // Central woody twig spine + dense feathered radiating pine needle sprays
    ctx.strokeStyle = '#3b2b1e'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(size * 0.5, size * 0.98)
    ctx.lineTo(size * 0.5, size * 0.12)
    ctx.stroke()

    // Lateral sub-twigs with lush needle tufts
    for (let row = 0; row < 28; row++) {
      const t = row / 27 // 0 = base, 1 = tip
      const y = size * (0.94 - t * 0.84)
      const spread = size * (0.44 * (1 - t * 0.72) + 0.06)

      for (const side of [-1, 1]) {
        const subX = size * 0.5 + side * spread * (0.65 + rand() * 0.35)
        const subY = y - size * (0.04 + rand() * 0.05)

        // Needle plumes along each sub-shoot
        const needles = 14
        for (let n = 0; n < needles; n++) {
          const nt = n / (needles - 1)
          const nx = size * 0.5 + (subX - size * 0.5) * nt
          const ny = y + (subY - y) * nt
          const nAng = Math.atan2(subY - y, subX - size * 0.5) + (rand() - 0.5) * 1.15
          const nLen = size * (0.065 + (1 - t * 0.4) * 0.045)
          const shade = Math.floor(20 + (1 - nt) * 16 + t * 22 + rand() * 14)
          ctx.strokeStyle = `rgb(${24 + shade}, ${48 + shade + 14}, ${36 + shade})`
          ctx.lineWidth = 3.2
          ctx.beginPath()
          ctx.moveTo(nx, ny)
          ctx.lineTo(nx + Math.cos(nAng) * nLen, ny + Math.sin(nAng) * nLen)
          ctx.stroke()
        }
      }
    }
  } else if (kind === 'maple') {
    // Organic cluster of overlapping broad autumn maple leaves (white-to-warm tinted so TSL colors crimson/amber/gold!)
    ctx.strokeStyle = '#4a3222'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(size * 0.5, size * 0.96)
    ctx.lineTo(size * 0.5, size * 0.25)
    ctx.stroke()

    const leafCount = 58
    for (let i = 0; i < leafCount; i++) {
      const ang = (i / leafCount) * Math.PI * 2 + rand() * 0.45
      const rad = Math.sqrt(rand()) * size * 0.42
      const lx = size * 0.5 + Math.cos(ang) * rad
      const ly = size * 0.5 + Math.sin(ang) * rad * 0.92
      const lr = size * (0.095 + rand() * 0.068)
      const rot = rand() * Math.PI * 2

      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(rot)
      const luma = 195 + Math.floor(rand() * 60)
      ctx.fillStyle = `rgb(${luma}, ${Math.floor(luma * 0.92)}, ${Math.floor(luma * 0.82)})`

      // 5-lobed maple leaf silhouette
      ctx.beginPath()
      ctx.moveTo(0, lr * 0.75)
      ctx.lineTo(-lr * 0.85, lr * 0.15)
      ctx.lineTo(-lr * 0.42, -lr * 0.05)
      ctx.lineTo(-lr * 0.72, -lr * 0.65)
      ctx.lineTo(-lr * 0.22, -lr * 0.38)
      ctx.lineTo(0, -lr)
      ctx.lineTo(lr * 0.22, -lr * 0.38)
      ctx.lineTo(lr * 0.72, -lr * 0.65)
      ctx.lineTo(lr * 0.42, -lr * 0.05)
      ctx.lineTo(lr * 0.85, lr * 0.15)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  } else {
    // Airy Nordic Silver Birch leafy spray (delicate diamond/ovate leaves along fine branches)
    ctx.strokeStyle = '#5a4e42'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(size * 0.5, size * 0.95)
    ctx.lineTo(size * 0.5, size * 0.16)
    ctx.stroke()

    const leafCount = 46
    for (let i = 0; i < leafCount; i++) {
      const ang = rand() * Math.PI * 2
      const rad = Math.sqrt(rand()) * size * 0.40
      const lx = size * 0.5 + Math.cos(ang) * rad
      const ly = size * 0.48 + Math.sin(ang) * rad * 0.95
      const lw = size * (0.045 + rand() * 0.03)
      const lh = lw * 1.45
      const rot = rand() * Math.PI * 2

      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(rot)
      const luma = 205 + Math.floor(rand() * 50)
      ctx.fillStyle = `rgb(${luma}, ${luma}, ${Math.floor(luma * 0.86)})`
      ctx.beginPath()
      ctx.moveTo(0, -lh)
      ctx.quadraticCurveTo(lw, 0, 0, lh * 0.75)
      ctx.quadraticCurveTo(-lw, 0, 0, -lh)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/**
 * Build (and cache) the complete procedural PBR texture library once at boot (< 20ms).
 * Returns `null` safely in headless Node/Vitest environments where `document` is absent.
 */
export function getProceduralTextureLibrary(): ProceduralTextureLibrary | null {
  if (typeof document === 'undefined') return null
  if (cachedLibrary) return cachedLibrary

  cachedLibrary = {
    ashlarStone: buildAshlarStonePbr(256),
    timberClapboard: buildTimberClapboardPbr(256),
    timberDeck: buildTimberDeckPbr(256),
    snowMicro: buildSnowMicroPbr(256),
    barkConifer: buildBarkPbr('conifer', 128),
    barkBirch: buildBarkPbr('birch', 128),
    windowMuntin: buildWindowMuntinTexture(128),
    foliageSpruce: buildFoliageSprayTexture('spruce', 256),
    foliageMaple: buildFoliageSprayTexture('maple', 256),
    foliageBirch: buildFoliageSprayTexture('birch', 256)
  }
  return cachedLibrary
}
