import { gamePast, surveyedLines } from '../surveyedRail'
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

  type Section = ReturnType<KitPlacer['line']>
  // Share the end sections across bay joints, including on the curve.
  const span = (p: Section, q: Section) => (left: number, right: number, bottom: number, top: number, c: Colour, followGrade = false) => {
    const section = (r: Section) => [[left, bottom], [right, bottom], [right, top], [left, top]]
      .map(([l, h]) => [r.x + r.lx * l, h + (followGrade ? r.y ?? 0 : 0), r.z + r.lz * l])
    const v = [...section(p), ...section(q)]
    const inside = [0, 1, 2].map(k => (v[0][k] + v[2][k] + v[4][k] + v[6][k]) / 4)
    for (const [a, b, d, e] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      tri(acc, [v[a], v[b], v[d]], c, SURF_PLAIN, inside)
      tri(acc, [v[a], v[d], v[e]], c, SURF_PLAIN, inside)
    }
  }

  // JO joins a fixed-width station box to the moving bore frame. Land
  // both returns inside the 0.9 m concrete shell, outside its 5.35 m
  // clear half-width, even when the curve changes on the next lap.
  const jo = span(placer.line(369.5), placer.line(371))
  jo(3.65, 8.65, -1.5, 9.2, steel)
  jo(-12.85, -7.85, -1.5, 9.2, steel)
  jo(-7.85, 3.65, 7.2, 9.2, steel)

  // The Empire Connection runs in an open cut between successive covers.
  // Fit the lining to the live spline, independent of the rigid Hudson quay.
  // Extend behind each headwall so the sampled bore and the cut overlap.
  const hudson = surveyedLines().find(l => l.line.to === 'new-york-penn')
  if (hudson?.profile) {
    const covers = hudson.profile.tunnels
    for (let i = 1; i < covers.length; i++) {
      const from = gamePast(hudson, covers[i - 1][1]) - hudson.lengthM
      const to = gamePast(hudson, covers[i][0]) - hudson.lengthM
      if (from < -2300 || to > -600) continue
      const bays = Math.ceil((to - from + 12) / 8)
      let start = placer.line(from - 6)
      for (let j = 1; j <= bays; j++) {
        const end = placer.line(from - 6 + (to - from + 12) * j / bays)
        const strip = span(start, end)
        strip(-15.6, 11.4, -6, -0.42, shadow, true)
        for (const sign of [-1, 1]) {
          const edge = (d: number) => -2.1 + sign * d
          const wall = (a: number, b: number, low: number, high: number, c: Colour) =>
            strip(edge(a), edge(b), low, high, c, true)
          wall(7.8, 13.5, -0.48, 6.55, stone)
          wall(7.65, 13.55, 6.55, 6.85, steel)
          wall(6.3, 7.85, -0.48, 0.55, steel)
          wall(6.25, 7.85, 0.55, 0.68, stone)
          for (const h of [1.35, 1.62, 4.15]) wall(7.52, 7.82, h, h + 0.12, shadow)
          const l = edge(7.57), y = end.y ?? 0
          box(acc, end.x + end.lx * l, end.z + end.lz * l, end.lx, end.lz, 0.32, 0.22, y + 0.65, y + 6.55, steel, SURF_PLAIN)
        }
        start = end
        if (j % 4 === 0) yield
      }
    }
  }

  // 24 bays. The last one opens onto the existing platform at -306.
  let p = placer.line(-594)
  // Tie the angled walls back to the tunnel jambs under the first girder.
  const throat = placer.line(-602), tie = span(throat, p)
  tie(-16.55, -16, -1, 11, stone)
  tie(12.6, 13, -1, 11, stone)
  const back = span(throat, placer.line(-600))
  back(-16.55, -9.6, -1, 11, stone)
  back(5.4, 13, -1, 11, stone)
  back(-9.6, 5.4, 7.8, 11, stone)
  for (let i = 0; i < 24; i++) {
    const q = placer.line(-582 + 12 * i)
    const y = ((p.y ?? 0) + (q.y ?? 0)) / 2
    const len = Math.hypot(q.x - p.x, q.z - p.z)
    const ux = (q.x - p.x) / len, uz = (q.z - p.z) / len
    const pier = (l: number, s: number, w: number, d: number, bottom: number, top: number, c: Colour) =>
      box(acc, p.x + uz * l + ux * s, p.z - ux * l + uz * s, ux, uz, d / 2, w / 2, bottom, top, c, SURF_PLAIN)

    const strip = span(p, q)
    const deck = y + 0.74
    // Stay clear of the 2.85 m mast and its footing. Turn the concrete
    // shoulder out into the wider throat as the gallery wall opens up.
    strip(3.5, 5.4, -1, 0.08, steel, true)
    strip(5.4, 14, -2, 0.74, shadow, true)
    strip(5.35, 5.78, 0.74, 0.86, stone, true)
    strip(6.2, 6.55, 0.74, 1.06, steel, true)
    if (i >= 12) strip(14, 32, -1.4, 0.28, steel, true)
    const ceiling = i < 13 ? 11 : 9.16
    // The plaza spans the wider approach envelope of every lap. Close
    // the right side under its girders up to the Ninth Avenue return.
    if (i < 14) {
      strip(-16.55, -16, -1, ceiling, stone)
      strip(-16.1, -8.95, -1, 0.22, steel, true)
      strip(-16.1, -13.5, 0.22, 0.72, shadow, true)
      strip(-16.1, -13.45, 0.72, 0.86, stone, true)
      for (const h of [1.9, 2.25, 4.6]) strip(-16.1, -15.72, h, h + 0.14, shadow, true)
      pier(-15.3, 1, 1.2, 1.45, deck, deck + 0.72, stone)
      pier(-15.3, 1, 0.85, 0.85, deck + 0.72, ceiling, steel)
      pier(-15.3, 1, 0.94, 0.94, deck + 0.9, deck + 1.16, amber)
    }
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
