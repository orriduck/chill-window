import { ShapeUtils, Vector2 } from 'three/webgpu'

// The DEM misses the vertical separation between the streets and the train.
// Blend the whole junction and its side streets into the surrounding grid.
// Two 20 m parabolic transitions flank a 200 m tangent (max ~6.1%).
const top = 13, roadLift = 0.201, crown = top + 0.08
const run = 240, curve = 20, effectiveRun = run - curve
const distance = (l, a) => Math.hypot(Math.max(0, Math.abs(l) - 46), Math.max(0, Math.abs(a + 430) - 10))
function blend(d) {
  if (d >= run) return 0
  if (d < curve) return 1 - d ** 2 / (2 * curve * effectiveRun)
  if (d > run - curve) return (run - d) ** 2 / (2 * curve * effectiveRun)
  return (run - curve / 2 - d) / effectiveRun
}

export function pennStreetLevel(placer) {
  return { ...placer, ground(x, z) {
    const g = placer.ground(x, z)
    const w = blend(distance(placer.lx * x + placer.lz * z, placer.fx * x + placer.fz * z))
    if (!w) return g
    const rise = (crown - roadLift - g.mid) * w
    return { low: g.low + rise, mid: g.mid + rise, high: g.high + rise }
  } }
}

// Use the road material's world-space stone joints, scanned aggregate,
// roughness and seasonal grass. Ring A owns only the supporting structures.
export function addPennPaving(kit, placer, geom, streets) {
  const point = (l, a, height, lift = 0) => {
    const x = placer.lx * l + placer.fx * a, z = placer.lz * l + placer.fz * a
    return [x, (height ?? placer.ground(x, z).mid) + lift, z]
  }
  const terraceCode = 4 // StationKitRoad surface above the railway, independent of the yard mask
  const face = (pts, tint, inside = [pts[0][0], -3, pts[0][2]]) =>
    geom.tri(streets, pts, geom.rgb(tint), terraceCode, inside)
  const quad = (p, q, r, s, tint) => {
    face([p, q, r], tint)
    face([p, r, s], tint)
  }
  // Cut the mapped garden out of the plaza itself, so no overlapping
  // coplanar ground or depth bias is needed along its irregular boundary.
  const gardens = kit.green.filter(row => row.every((v, i) =>
    i % 2 ? v > -680 && v < 810 : v > -6000 && v < -4370
  )).map(row => Array.from({ length: row.length / 2 }, (_, i) => new Vector2(row[i * 2 + 1] / 10, row[i * 2] / 10)))
  const surface = (outline, holes, tint) => {
    const points = [...outline, ...holes.flat()].map(v => point(v.x, v.y, top))
    for (const tri of ShapeUtils.triangulateShape(outline, holes)) face(tri.map(i => points[i]), tint)
  }
  const plaza = [[-68, -600], [81, -600], [81, -437], [46, -437], [46, -430],
    [-46, -430], [-46, -437], [-68, -437]].map(([l, a]) => new Vector2(l, a))
  surface(plaza, gardens, geom.PAVING[0])
  for (const garden of gardens) surface(garden, [], geom.GRASS[0])

  // Retain the grass beneath and around the approach streets. Only the
  // sidewalk ribbons below receive hardscape outside the actual plaza.
  const vertex = (l, a) => {
    const p = point(l, a, undefined, -0.04)
    // Beyond the western retaining wall, roll the bank down to the
    // underlying park over 20 m, before the first street at 70 m.
    if (a <= -600 && Math.abs(l) < 65 && placer.openGround) {
      const toe = placer.openGround(p[0], p[2]).mid - 0.04
      p[1] = toe + (p[1] - toe) * (Math.abs(l) - 45) / 20
    }
    return p
  }
  for (const side of [-1, 1]) {
    for (let l = 45; l < 46 + run; l += 10) for (let a = -440 - run; a < -420 + run; a += 10) {
      if (distance(l, a + 5) > run + 5) continue
      const p = vertex(side * l, a), q = vertex(side * l, a + 10)
      const r = vertex(side * (l + 10), a + 10), s = vertex(side * (l + 10), a)
      quad(p, q, r, s, geom.GRASS[0])
      if (l === 45 && a >= -600) {
        const u = [p[0], -2, p[2]], v = [q[0], -2, q[2]]
        face([p, q, v], 0x928e84, s)
        face([p, v, u], 0x928e84, s)
      }
    }
  }

  // Sidewalks use the surveyed Ninth Avenue widths. Stop short of every
  // intersecting carriageway, including asymmetric cross streets.
  const setback = new Map(), avenue = [], west = []
  for (const row of kit.roads) {
    const { cls, halfWidthM, coordOffset } = geom.decodeKitRoad(row)
    if (cls > 6) continue
    const [a, l, b, m] = row.slice(coordOffset)
    // The two westbound block edges beside the park. Reserve the Dyer
    // ramps and Tenth Avenue crossings, and break the walk at the driveway.
    if (a >= -6000 && a < -5900 && b < -7000 && b > -7040 && l < -650 && l > -1300) {
      west.push([l / 10, a / 10, m / 10, b / 10, halfWidthM])
    }
    if (Math.max(Math.abs(a + 4300), Math.abs(b + 4300)) < 45 && Math.max(Math.abs(l), Math.abs(m)) < 3200) {
      avenue.push([l / 10, a / 10, m / 10, b / 10, halfWidthM])
    } else {
      for (let i = coordOffset; i < row.length; i += 2) {
        if (Math.abs(row[i] + 4300) > 45) continue
        const at = row[i + 1] / 10
        setback.set(at, Math.max(setback.get(at) ?? 0, halfWidthM + 1))
      }
    }
  }
  const walk = ([l, a, m, b, half], start, stop) => {
    const length = Math.hypot(m - l, b - a), dl = (m - l) / length, da = (b - a) / length
    const end = stop ?? length - (setback.get(m) ?? 0)
    for (const side of [-1, 1]) {
      const edge = (d, offset, lift) => point(l + dl * d - side * da * (half + offset),
        a + da * d + side * dl * (half + offset), undefined, lift)
      for (let d = start; d < end; d += 4) {
        const e = Math.min(d + 4, end)
        const strip = (i, j, y, h, tint) => quad(edge(d, i, y), edge(e, i, y), edge(e, j, h), edge(d, j, h), tint)
        strip(0, 0.22, 0.32, 0.32, 0xb2aca0)
        strip(0.22, 2.8, 0.32, 0.28, geom.PAVING[1])
        strip(0, -0.03, 0.32, -0.12, 0x787369)
        strip(2.8, 2.83, 0.28, -0.12, 0x787369)
      }
    }
  }
  for (const row of avenue) walk(row, setback.get(row[0]) ?? 0)
  for (const row of west) {
    const stop = Math.hypot(row[2] - row[0], row[3] - row[1]) - 17
    if (row[0] > -80) {
      const drive = Math.abs(-639.3 - row[1])
      walk(row, 13, drive - 2.5)
      walk(row, drive + 2.5, stop)
    } else walk(row, 6, stop)
  }
}

// A separate, load-bearing surface above the running railway. Use the same
// facade generator as the surrounding district, with the plaza as its ground.
export function addPennWest({ box, solid }, deck, world, geom, acc, ground) {
  const [fx, fz] = world([1, 0]), [lx, lz] = world([0, 1])
  const plaza = { fx, fz, lx, lz, ground: () => ({ low: top, mid: top }), track: (x, z) => [x * fx + z * fz, x * lx + z * lz] }
  const upper = { a: deck.buildings, canopies: [] }
  const start = acc.pos.length
  for (const _ of geom.buildRingA(upper, plaza, { trackEndAlong: -Infinity, boxes: [] }, acc, [], { stationBuilding: false })) {}
  for (let i = start + 1; i < acc.pos.length; i += 3)
    if (acc.pos[i] < top - 1.21) throw new Error('Penn plaza foundation below deck')

  box(-68, 81, -600, -437, 11.5, top - 0.08, 0x99948c)
  box(-46, 46, -437, -430, 11.5, top - 0.08, 0x99948c)
  // Protect the exposed plaza perimeter. Return along the narrower neck
  // to Ninth, keeping the full level frontage open to the sidewalk.
  const parapet = (l0, l1, a0, a1) => {
    box(l0, l1, a0, a1, top - 0.04, top + 0.99, 0x888681)
    box(l0, l1, a0, a1, top + 0.99, top + 1.12, 0x394348)
  }
  parapet(-68, 81, -600, -599.6)
  parapet(-68, -67.6, -599.6, -437)
  parapet(80.6, 81, -599.6, -437)
  parapet(-67.6, -46, -437.4, -437)
  parapet(46, 80.6, -437.4, -437)
  // The reversed lounge looks towards this return on departure. Carry the
  // existing wall services past the last passenger bay to the Ninth join.
  box(-44, -40.6, -430, -306, -1.7, 0.74, 0x33383a)
  box(-44, -40.5, -430, -306, 0.74, 0.86, 0x807769)
  for (let a = -426; a < -306; a += 12) {
    for (const z of [a - 0.45, a + 0.45]) box(-39.72, -38.28, z - 0.08, z + 0.08, 1.04, 8.32, 0x525b5c)
    box(-39.75, -38.25, a - 0.55, a + 0.55, 1.13, 1.48, 0xb49152)
    for (const z of [a + 1, a + 6]) box(-41.12, -40.98, z - 0.08, z + 0.08, 4.52, 9.16, 0x37444a)
    box(-41.36, -40.74, a + 0.7, a + 6.3, 4.49, 4.69, 0x22282c)
    box(-41.29, -40.81, a + 0.82, a + 6.18, 4.34, 4.5, 0xffefd2)
  }
  // Seventh Avenue to the last mapped JO connection. Carry the platform
  // enclosure under the street, then step it in at the narrower east roof.
  // The existing game bore owns the opening and the two running tracks.
  const steel = 0x0c0f11, concrete = 0x201e1c
  box(-44, 14, 120.94, 320, 9.15, 9.65, concrete)
  box(-14, 14, 320, 371.1, 9.15, 9.65, concrete)
  // The nearest street facade reaches 11 m left of the station axis.
  // Return the lining behind the bore jambs, leaving both tracks clear.
  const left = 10
  box(left, 44, 120, 121, -1.5, 9.2, concrete)
  box(6.6, left, 369.8, 371.1, -1.5, 9.2, concrete)
  box(-14, -10.6, 369.8, 371.1, -1.5, 9.2, concrete)
  box(-10.6, 6.6, 369.8, 371.1, 7.6, 9.2, concrete)
  box(-44, -13.4, 319.2, 320, -1.5, 9.2, concrete)
  for (const [start, end, right] of [[121, 320, -44], [320, 371.1, -14]]) {
    for (const [edge, inward] of [[left, -1], [right, 1]]) {
      const run = (d, width, bottom, top, tint) => {
        const x = edge + inward * d
        box(x - width / 2, x + width / 2, start, end, bottom, top, tint)
      }
      run(0.22, 0.64, -1.6, 9.22, 0x464648)
      run(1.75, 3.2, -1.1, 0.63, 0x33383a)
      run(1.78, 3.24, 0.63, 0.76, 0x78736a)
      for (const h of [1.92, 2.3, 2.56, 4.6]) run(0.69, 0.34, h, h + 0.16, h === 2.3 ? 0x78412c : steel)
    }
    // Concrete service walks stay outside both running tracks and masts.
    // The wide east throat (right < -20) also carries yard sidings and the track 7 turnout,
    // so keep that floor below ballast instead of raising a slab 8 cm above railhead.
    box(4.4, left - 3, start, end, -1.4, 0.08, 0x393f43)
    box(right + 3, -9, start, end, -1.4, right < -20 ? -0.55 : 0.08, 0x393f43)
  }
  for (let a = 126; a < 371.1; a += 12) {
    const right = a < 320 ? -42 : -12.8
    box(right - 1, 13, a - 0.43, a + 0.43, 8.32, 9.16, steel)
    box(right - 1, 13, a - 0.57, a + 0.57, 8.18, 8.38, concrete)
    for (const l of [right, left - 2]) {
      box(l - 0.78, l + 0.78, a - 0.78, a + 0.78, -1.6, 1.05, concrete)
      box(l - 0.48, l + 0.48, a - 0.48, a + 0.48, 1.05, 8.32, steel)
      for (const z of [a - 0.46, a + 0.46]) box(l - 0.65, l + 0.65, z - 0.07, z + 0.07, 1.05, 8.32, 0x525b5c)
      box(l - 0.68, l + 0.68, a - 0.55, a + 0.55, 1.2, 1.5, 0xb49152)
      if (a + 7 > (l === -42 ? 320 : 371)) continue
      const x = l - Math.sign(l) * 1.5
      for (const z of [a + 1, a + 6]) box(x - 0.08, x + 0.08, z - 0.08, z + 0.08, 4.6, 9.18, steel)
      box(x - 0.32, x + 0.32, a + 0.7, a + 6.3, 4.49, 4.69, 0x22282c)
      box(x - 0.25, x + 0.25, a + 0.82, a + 6.18, 4.34, 4.5, 0xffefd2)
    }
  }
  const [, , halfDm, a0, l0, a1, l1] = deck.ninth
  const section = (l) => {
    const a = (a0 + (a1 - a0) * (l * 10 - l0) / (l1 - l0)) / 10
    const y = Math.abs(l) <= 46 ? crown : ground(world([a, l])) + roadLift
    const half = halfDm / 10
    return [[l, y - 1.7, a - half], [l, y - 1.7, a + half], [l, y, a + half], [l, y, a - half]]
  }
  const ramp = end => {
    const start = Math.sign(end) * 46, count = Math.ceil(Math.abs(end - start) / 6)
    return Array.from({ length: count + 1 }, (_, i) => section(start + (end - start) * i / count))
  }
  // Carry the guards up to the cross streets. Leave the last few metres
  // of pavement open at the flush W 33rd and W 31st Street intersections
  // (1.6 m and 4.9 m half-widths, plus clearance at the kerb).
  const north = ramp(l0 / 10 - 2.5), south = ramp(l1 / 10 + 5.8)
  solid([...north.at(-1), ...section(l0 / 10)], 0x505254)
  solid([...south.at(-1), ...section(l1 / 10)], 0x505254)
  const road = [...north.slice().reverse(), ...south]
  for (let i = 1; i < road.length; i++) solid([...road[i - 1], ...road[i]], 0x505254)
  // Use the actual sloping edge sections, so both ramp barriers land on
  // the deck and meet the plaza returns without a gap or a step.
  const barrier = ([l, y, a], sign) => [
    [l, y - 0.05, a], [l, y - 0.05, a + sign * 0.32],
    [l, y + 1.04, a + sign * 0.32], [l, y + 1.04, a]
  ]
  for (let i = 1; i < road.length; i++) {
    const from = road[i - 1], to = road[i]
    solid([...barrier(from[2], -1), ...barrier(to[2], -1)], 0x85847f)
    if (i !== north.length) solid([...barrier(from[3], 1), ...barrier(to[3], 1)], 0x85847f)
  }
  for (const [l, , a] of [north[0][3], south[0][3]]) {
    parapet(Math.min(l, l - Math.sign(l) * 0.4), Math.max(l, l - Math.sign(l) * 0.4), -437.4, a + 0.32)
  }
  // A low granite kerb follows the skew of Ninth. Leave level openings
  // at the central walk and at the two ends of the plaza frontage.
  const kerb = l => {
    const a = section(l)[3][2]
    return [[l, top - 0.02, a - 0.28], [l, top - 0.02, a],
      [l, top + 0.15, a], [l, top + 0.15, a - 0.28]]
  }
  for (const side of [-1, 1]) solid([...kerb(side * 5), ...kerb(side * 42)], 0x69665e)

  // Keep every mapped tree centre. Shallow beds fit between the closely
  // spaced west row and the parapet, with a darker soil reveal inside.
  for (const [aDm, lDm] of deck.trees) {
    const a = aDm / 10, l = lDm / 10
    const seed = Math.abs(aDm + lDm)
    const half = 1.16 + seed % 5 * 0.09, back = Math.max(a - 0.95, -599.5), front = a + 0.95
    const left = l - half, right = l + half
    box(left, right, back, front, top - 0.04, top + 0.13, 0x373a33)
    const rim = (l0, l1, a0, a1) => box(l0, l1, a0, a1, top + 0.13, top + 0.32, 0x777466)
    rim(left, right, back, back + 0.13)
    rim(left, right, front - 0.13, front)
    rim(left, left + 0.13, back + 0.13, front - 0.13)
    rim(right - 0.13, right, back + 0.13, front - 0.13)
    box(left + 0.13, right - 0.13, back + 0.13, front - 0.13, top + 0.13, top + 0.25, 0x241c14)
    const tuft = (x, y, z, r) => [[x - r, y, z], [x, y, z - r], [x + r, y, z], [x, y, z + r]]
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = l + side * (half - 0.5 - (i % 2) * 0.22)
      const z = back + 0.47 + (front - back - 0.94) * i / 2
      const h = 0.52 + (seed + i * 3 + side) % 7 * 0.04
      solid([...tuft(x, top + 0.23, z, 0.39), ...tuft(x, top + h, z, 0.2)], i === 1 ? 0x324d22 : 0x425a2c)
    }
    const height = 4.5 + seed % 17 / 10
    box(l - 0.12, l + 0.12, a - 0.12, a + 0.12, top + 0.23, top + height * 0.72, 0x423329)
    const crown = (h, r) => tuft(l, top + h * height, a, r * height)
    const mid = crown(0.72, 0.36)
    solid([...crown(0.41, 0.11), ...mid], 0x263e24)
    solid([...mid, ...crown(1, 0.1)], 0x496532)
  }

  // Sixteen transverse box girders. The west opening flares to clear the
  // different approach curves on successive laps. No pier between tracks.
  const west = -600, east = -430, pitch = (east - west) / 16
  const width = a => 44 + 42 * ((east - a) / (east - west)) ** 2
  for (let i = 0; i < 16; i++) {
    const a = west + i * pitch, b = a + pitch
    const w = width(a), v = width(b)
    const shade = [0x726f67, 0x585754, 0x464748, 0x393c3e][Math.min(i, 3)]
    const soffit = 9.15 + 1.65 * (east - a) / (east - west)
    box(-w, w, a, b, soffit, 11.55, 0x262a2d)
    box(-w, w, a + 0.12, b - 0.12, soffit - 0.46, soffit + 0.04, shade)
    for (const side of [-1, 1]) {
      // Where the plaza projects beyond the flared railway enclosure,
      // carry its outer bays on columns inside the block, clear of the streets.
      const outer = side < 0 ? 62 : 75
      if (outer > w + 3) {
        const l = side * outer
        box(l - 1, l + 1, a - 1, a + 1, -2.5, 10.2, 0x747575)
        box(Math.min(side * w, l) - 1.6, Math.max(side * w, l) + 1.6, a - 1.1, a + 1.1, 10.2, 11.55, 0x52585a)
      }
      const panel = (z, x, offset, depth, low, high) => [
        [side * (x + offset), low, z], [side * (x + offset + depth), low, z],
        [side * (x + offset + depth), high, z], [side * (x + offset), high, z]
      ]
      const run = (offset, depth, low, high, color) =>
        solid([...panel(a, w, offset, depth, low, high), ...panel(b, v, offset, depth, low, high)], color)
      run(0, 1.2, -2.5, 11.55, shade)
      run(-2.8, 2.9, -2.5, 0.68, 0x373939)
      run(-2.84, 2.9, 0.68, 0.86, 0x807769)
      for (const y of [1.8, 2.2, 2.5, 6.5]) run(-0.48, 0.52, y, y + 0.18, 0x1b2023)
      const x = side * (w - 0.5)
      box(x - 0.8, x + 0.8, a - 0.4, a + 0.4, -2.5, soffit, 0x4d5153)
      box(x - 1.3, x + 1.3, a - 0.66, a + 0.66, soffit - 1.4, soffit, 0x666769)
      box(x - 0.84, x + 0.84, a - 0.44, a + 0.44, 1.12, 1.58, 0xb49152)
    }
  }
}
