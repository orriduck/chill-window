/** Captions, contact sheets, marks and pairs for the pictures of the scenery tools. */
import sharp from 'sharp'

export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Helvetica, Arial, sans-serif">${body}</svg>`)

const BAR_H = 22

/** The picture with one line of text over its top edge. */
export async function captioned(input, text, w, h) {
  const image = sharp(input).resize(w, h, { fit: 'cover' })
  return image.composite([{ input: svg(w, BAR_H, `<rect width="100%" height="100%" fill="#000" fill-opacity=".65"/><text x="7" y="15" font-size="13" fill="#fff">${esc(text)}</text>`), left: 0, top: 0 }]).jpeg({ quality: 86 }).toBuffer()
}

/** `cells` are { input, text }, in rows of `cols`. */
export async function sheet(cells, cols, w, h, path) {
  const tiles = await Promise.all(cells.map(({ input, text }) => (text ? captioned(input, text, w, h) : sharp(input).resize(w, h, { fit: 'cover' }).toBuffer())))
  await sharp({ create: { width: cols * w, height: Math.ceil(cells.length / cols) * h, channels: 3, background: '#1b1b1b' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h }))).jpeg({ quality: 84 }).toFile(path)
}

/** Red boxes with labels: `boxes` are [x, y, width, height, label] in pixels of the picture. */
export async function marked(input, boxes, path) {
  const { width, height } = await sharp(input).metadata(), size = Math.max(14, Math.round(width / 60))
  const body = boxes.map(([x, y, w, h, label]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#f22" stroke-width="${size / 5}"/>${label ? `<text x="${x + 4}" y="${Math.max(size, y - size / 3)}" font-size="${size}" font-weight="bold" fill="#f22" stroke="#fff" stroke-width="${size / 5}" paint-order="stroke">${esc(label)}</text>` : ''}`).join('')
  await sharp(input).composite([{ input: svg(width, height, body) }]).jpeg({ quality: 88 }).toFile(path)
}
