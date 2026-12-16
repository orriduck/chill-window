// Helpers shared by the landscape and train scorecards (scripts/score-landscape.mjs, scripts/score-train.mjs).
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { dataUrl, dataUrlBytes } from './imageDiff.mjs'

const USER_AGENT = 'chill-window-landscape-score/1.0 (open-source scenic railway art reference tool)'

/** First port from `start` that nothing listens on: another worktree's preview on the same port would serve its build. */
export async function freePort(start) {
  for (let p = start; p < start + 200; p++) {
    const ok = await new Promise((res) => {
      const srv = createServer()
      srv.once('error', () => res(false))
      srv.listen(p, '127.0.0.1', () => srv.close(() => res(true)))
    })
    if (ok) return p
  }
  throw new Error(`no free port from ${start}`)
}

export const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null)

/** Decode an image in the page, centre-crop it to w × h and return RGBA pixels. */
export async function pixels(page, src, w, h, crop = null) {
  const b64 = await page.evaluate(
    async ({ src, w, h, crop }) => {
      const img = await new Promise((res, rej) => {
        const i = new Image()
        i.onload = () => res(i)
        i.onerror = rej
        i.src = src
      })
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      let sx = 0
      let sy = 0
      let sw = img.width
      let sh = img.height
      if (crop) {
        sw = img.width * crop.wFrac
        sh = sw * (h / w)
        sx = img.width * crop.cxFrac - sw / 2
        sy = img.height * crop.cyFrac - sh / 2
      } else if (sw / sh > w / h) {
        sw = sh * (w / h)
        sx = (img.width - sw) / 2
      } else {
        sh = sw * (h / w)
        sy = (img.height - sh) / 2
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      let s = ''
      for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000))
      return btoa(s)
    },
    { src, w, h, crop }
  )
  return { w, h, data: new Uint8Array(Buffer.from(b64, 'base64')) }
}

/** Side-by-side or strip of images, labelled, as WebP. `marks` paints red columns under a strip (gaps). */
export async function compose(page, images, { width, labels = [], marks = null, quality = 0.72, cropFrac = 1 }) {
  const url = await page.evaluate(
    async ({ images, width, labels, marks, quality, cropFrac }) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const i = new Image()
          i.onload = () => res(i)
          i.onerror = rej
          i.src = src
        })
      const imgs = await Promise.all(images.map(load))
      const cw = Math.floor(width / imgs.length)
      const ch = Math.round((cw * imgs[0].height) / (imgs[0].width * cropFrac))
      const bar = marks ? 10 : 0
      const c = document.createElement('canvas')
      c.width = cw * imgs.length
      c.height = ch + bar
      const ctx = c.getContext('2d')
      imgs.forEach((img, i) => {
        const s = Math.max(cw / (img.width * cropFrac), ch / img.height)
        const sw = cw / s
        const sh = ch / s
        ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, i * cw, 0, cw, ch)
        if (labels[i]) {
          ctx.font = `${Math.max(11, Math.round(cw / 40))}px system-ui, sans-serif`
          const tw = ctx.measureText(labels[i]).width
          ctx.fillStyle = 'rgba(0,0,0,0.6)'
          ctx.fillRect(i * cw + 6, 6, tw + 10, Math.max(16, Math.round(cw / 28)))
          ctx.fillStyle = '#fff'
          ctx.fillText(labels[i], i * cw + 11, 6 + Math.max(12, Math.round(cw / 36)))
        }
      })
      if (marks) {
        ctx.fillStyle = '#3a3a3a'
        ctx.fillRect(0, ch, c.width, bar)
        ctx.fillStyle = '#e53935'
        const lo = (1 - cropFrac) / 2
        for (const [frame, x0, x1, n] of marks) {
          const a = Math.max(0, (x0 / n - lo) / cropFrac)
          const b = Math.min(1, ((x1 + 1) / n - lo) / cropFrac)
          if (b > a) ctx.fillRect(frame * cw + a * cw, ch, Math.max(1, (b - a) * cw), bar)
        }
      }
      return c.toDataURL('image/webp', quality)
    },
    { images, width, labels, marks, quality, cropFrac }
  )
  return dataUrlBytes(url)
}

export async function fetchImage(url, cacheDir) {
  mkdirSync(cacheDir, { recursive: true })
  const name = url.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120)
  const path = resolve(cacheDir, name)
  if (!existsSync(path)) {
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
    if (!res.ok) throw new Error(`${res.status} for ${url}`)
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  }
  const mime = /\.png$/i.test(url) ? 'image/png' : /\.webp$/i.test(url) ? 'image/webp' : 'image/jpeg'
  return dataUrl(mime, readFileSync(path))
}

export function shuffle(a) {
  const out = [...a]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

