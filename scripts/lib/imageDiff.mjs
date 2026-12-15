export async function diffImages(page, a, b, { width = 0 } = {}) {
  return page.evaluate(
    async ({ a, b, width }) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const img = new Image()
          img.onload = () => res(img)
          img.onerror = rej
          img.src = src
        })
      const [ia, ib] = await Promise.all([load(a), load(b)])
      const w = width > 0 ? width : Math.min(ia.width, ib.width)
      const h = width > 0 ? Math.round((width * ia.height) / ia.width) : Math.min(ia.height, ib.height)
      const px = (img) => {
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        return ctx.getImageData(0, 0, w, h).data
      }
      const da = px(ia)
      const db = px(ib)
      let sum = 0
      let changed = 0
      let lumA = 0
      let lumB = 0
      for (let i = 0; i < da.length; i += 4) {
        const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3
        sum += d
        if (d > 16) changed++
        lumA += 0.2126 * da[i] + 0.7152 * da[i + 1] + 0.0722 * da[i + 2]
        lumB += 0.2126 * db[i] + 0.7152 * db[i + 1] + 0.0722 * db[i + 2]
      }
      const n = da.length / 4
      const r = (v) => Math.round(v * 100) / 100
      return { meanAbsDiff: r(sum / n), changedPixelsPct: r((changed / n) * 100), meanLumaBefore: r(lumA / n), meanLumaAfter: r(lumB / n) }
    },
    { a, b, width }
  )
}

export async function encodeWebp(page, src, { width, quality = 0.82 } = {}) {
  return page.evaluate(
    async ({ src, width, quality }) => {
      const img = await new Promise((res, rej) => {
        const i = new Image()
        i.onload = () => res(i)
        i.onerror = rej
        i.src = src
      })
      const w = width ?? img.width
      const h = Math.round((w * img.height) / img.width)
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d').drawImage(img, 0, 0, w, h)
      return c.toDataURL('image/webp', quality)
    },
    { src, width, quality }
  )
}

export const dataUrl = (mime, buf) => `data:${mime};base64,${buf.toString('base64')}`
export const dataUrlBytes = (url) => Buffer.from(url.split(',')[1], 'base64')
