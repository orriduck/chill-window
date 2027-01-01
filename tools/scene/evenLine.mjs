/** Points every `step` metres along a line, with its kinks rounded off over `smooth` metres, and its direction there. The ends stay. */
export function evenLine(points, step, smooth) {
  const len = [0]
  for (let i = 1; i < points.length; i++) len.push(len[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const total = len.at(-1), n = Math.max(2, Math.round(total / step) + 1), sx = [0], sy = [0]
  for (let i = 0, k = 1; i < n; i++) {
    const d = (total * i) / (n - 1)
    while (k < len.length - 1 && len[k] < d) k++
    const t = (d - len[k - 1]) / (len[k] - len[k - 1] || 1)
    sx.push(sx.at(-1) + points[k - 1][0] + (points[k][0] - points[k - 1][0]) * t)
    sy.push(sy.at(-1) + points[k - 1][1] + (points[k][1] - points[k - 1][1]) * t)
  }
  const most = Math.round(smooth / step), p = Array.from({ length: n }, (_, i) => { const r = Math.min(most, i, n - 1 - i); return [(sx[i + r + 1] - sx[i - r]) / (2 * r + 1), (sy[i + r + 1] - sy[i - r]) / (2 * r + 1)] })
  return p.map((q, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: q[0], y: q[1], ux: (b[0] - a[0]) / l, uy: (b[1] - a[1]) / l, d: (total * i) / (n - 1) } })
}
