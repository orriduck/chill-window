import { box, newAcc, SURF_PLAIN, tri, type Acc, type KitPlacer } from './StationKitGeometry'

// The station axis is fixed, but a lap can take the running line to either
// side of it. Fit the gallery to the live approach once, as part of Ring A.
export function* pennWestGallery(placer: KitPlacer): Generator<void, Acc, void> {
  const acc = newAcc()
  type Colour = [number, number, number]
  const steel: Colour = [0.034, 0.043, 0.055]
  const shadow: Colour = [0.013, 0.016, 0.02]
  const stone: Colour = [0.105, 0.103, 0.098]
  const rust: Colour = [0.18, 0.079, 0.043]
  const amber: Colour = [0.64, 0.36, 0.08]
  const lamp: Colour = [1, 0.89, 0.68]

  // 24 bays. The last one opens onto the existing platform at -306.
  let p = placer.line(-594)
  for (let i = 0; i < 24; i++) {
    const q = placer.line(-582 + 12 * i)
    const y = ((p.y ?? 0) + (q.y ?? 0)) / 2
    const len = Math.hypot(q.x - p.x, q.z - p.z)
    const ux = (q.x - p.x) / len, uz = (q.z - p.z) / len
    const pier = (l: number, s: number, w: number, d: number, bottom: number, top: number, c: Colour) =>
      box(acc, p.x + uz * l + ux * s, p.z - ux * l + uz * s, ux, uz, d / 2, w / 2, bottom, top, c, SURF_PLAIN)

    // Share the end sections across bay joints, including on the curve.
    const strip = (left: number, right: number, bottom: number, top: number, c: Colour, followGrade = false) => {
      const section = (r: typeof p) => [[left, bottom], [right, bottom], [right, top], [left, top]]
        .map(([l, h]) => [r.x + r.lx * l, h + (followGrade ? r.y ?? 0 : 0), r.z + r.lz * l])
      const v = [...section(p), ...section(q)]
      const inside = [0, 1, 2].map(k => (v[0][k] + v[2][k] + v[4][k] + v[6][k]) / 4)
      for (const [a, b, d, e] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
        tri(acc, [v[a], v[b], v[d]], c, SURF_PLAIN, inside)
        tri(acc, [v[a], v[d], v[e]], c, SURF_PLAIN, inside)
      }
    }
    const deck = y + 0.74
    // Stay clear of the 2.85 m mast and its footing. Turn the concrete
    // shoulder out into the wider throat as the gallery wall opens up.
    strip(3.5, 5.4, -1, 0.08, steel, true)
    strip(5.4, 14, -2, 0.74, shadow, true)
    strip(5.35, 5.78, 0.74, 0.86, stone, true)
    strip(6.2, 6.55, 0.74, 1.06, steel, true)
    if (i >= 12) strip(14, 32, -1.4, 0.28, steel, true)
    const ceiling = i < 13 ? 11 : 9.16
    if (i < 12 || i % 4 === 0) {
      strip(12.6, 13, deck - 0.12, ceiling, i < 2 ? stone : steel)
      for (const h of [1.92, 2.3, 2.56, 4.6]) strip(12.18, 12.65, h, h + 0.16, h === 2.3 ? rust : shadow)
      for (const s of [3, 9]) pier(12.06, s, 0.14, 0.12, 1.7, 4.95, stone)
    }
    if (i >= 12 && i % 4 !== 0) {
      for (const h of [1.35, 1.84]) strip(13.2, 13.29, h, h + 0.08, rust, true)
      for (const s of [0.06, 3, 6, 9, 11.94]) pier(13.24, s, 0.12, 0.12, deck - 0.1, deck + 1.2, steel)
    }
    // A steel bent with a concrete foot and a painted warning band.
    pier(9.6, 0.72, 1.24, 1.3, deck - 0.12, deck + 0.8, stone)
    pier(9.6, 0.72, 0.64, 0.52, deck + 0.8, ceiling, steel)
    for (const s of [0.42, 1.02]) pier(9.6, s, 0.95, 0.12, deck + 0.8, ceiling, shadow)
    pier(9.6, 0.72, 1, 0.78, deck + 0.95, deck + 1.16, amber)
    strip(8.95, 10.25, 6.55, 7.28, steel)
    strip(8.82, 10.38, 6.46, 6.61, shadow)
    // Suspended fittings use reflected colour only. No dynamic light or shadow pass.
    for (const s of [3.5, 8.5]) pier(9, s, 0.1, 0.1, 4.47, 6.5, steel)
    pier(9, 6, 0.62, 5.6, 4.34, 4.58, shadow)
    pier(8.99, 6, 0.55, 5.35, 4.15, 4.35, lamp)
    if (i % 3 === 1) {
      pier(10.8, 4.2, 1.1, 2.1, deck - 0.1, deck + 2.34, stone)
      pier(10.2, 4.2, 0.14, 1.85, deck + 0.22, deck + 2.15, steel)
      for (const s of [3.8, 4.6]) pier(10.1, s, 0.08, 0.46, deck + 1.65, deck + 1.88, amber)
    }
    p = q
    if (i % 4 === 3) yield
  }
  return acc
}
