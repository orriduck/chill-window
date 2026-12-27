// Pack kits store each point of the long outline rows as the step from the point before it: the same integers, about 40 % less gzip.
// `unpackKitRows` in src/world/stations/kitRows.ts reads them back in the browser.

/** Row key -> count of leading values that are not coordinates. */
export const DELTA_ROWS = { b: 1, bf: 1, e: 1, ef: 1, rails: 0, green: 0, ha: 5, hr: 1 }

export function packKitRows(kit) {
  const out = { ...kit, delta: 1 }
  for (const [key, head] of Object.entries(DELTA_ROWS)) {
    if (!kit[key]) continue
    let x = 0
    let y = 0
    out[key] = kit[key].map((row) => row.map((v, i) => {
      if (i < head) return v
      const even = (i - head) % 2 === 0
      const step = v - (even ? x : y)
      if (even) x = v
      else y = v
      return step
    }))
  }
  return out
}

export function unpackKitRows(kit) {
  if (!kit.delta) return kit
  const { delta: _delta, ...out } = kit
  for (const [key, head] of Object.entries(DELTA_ROWS)) {
    if (!kit[key]) continue
    let x = 0
    let y = 0
    out[key] = kit[key].map((row) => row.map((v, i) => (i < head ? v : (i - head) % 2 === 0 ? (x += v) : (y += v))))
  }
  return out
}
