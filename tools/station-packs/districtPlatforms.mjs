// Offline Ring A geometry, in metres from railhead. The Blender members are
// closed solids. Use the same flat triangles and quantization as the district.
import { addPennWest } from './pennWest.mjs'
import { addJinghuHall } from './jinghuHall.mjs'
import { readFileSync } from 'node:fs'
const bays = JSON.parse(readFileSync(new URL('./districtBays.json', import.meta.url)))

export function addPlatformBays(source, world, geom, acc, rgb, ground) {
  const { id, districtDeparture, districtDeck } = source
  const solid = (points, tint, surface = geom.SURF_PLAIN) => {
    const vertices = points.map(([l, y, a]) => {
      const [x, z] = world([a, l])
      return [x, y, z]
    })
    const centre = [0, 1, 2].map((i) => vertices.reduce((sum, p) => sum + p[i], 0) / 8)
    const color = rgb(tint)
    for (const [i, j, k, m] of bays.faces) {
      geom.tri(acc, [vertices[i], vertices[j], vertices[k]], color, surface, centre)
      geom.tri(acc, [vertices[i], vertices[k], vertices[m]], color, surface, centre)
    }
  }
  const member = (name, l, a, width = 1) => {
    for (const [tint, points] of bays[name])
      solid(
        points.map(([x, y, z]) => [l + x * width, y, a + z]),
        tint
      )
  }
  // A four-corner section at each end, including soffits visible from below.
  const box = (l0, l1, a0, a1, y0, y1, tint, surface) => {
    const end = (a) => [
      [l0, y0, a],
      [l1, y0, a],
      [l1, y1, a],
      [l0, y1, a]
    ]
    solid([...end(a0), ...end(a1)], tint, surface)
  }
  const kit = { box, solid, member, glass: geom.SURF_GLASS }
  if (id === 'shanghai-hongqiao') hongqiao(kit, districtDeparture, (p) => ground(world(p)))
  addJinghuHall(kit, source)
  if (id === 'paris-gare-de-lyon') lyon(kit)
  if (id === 'new-york-penn') {
    addPennWest(kit, districtDeck, world, geom, acc, ground)
    penn(kit)
  }
}

function hongqiao({ box, solid, member, glass }, departure, grade) {
  // West part of OSM roof 558909171, including its 25 m southern step.
  // Island centres fall in the wide gaps between successive pairs of rails.
  // A paved apron between the existing yard and the mapped islands.
  box(15, 173.4, -255, -77.5, -1.45, -0.18, 0x706f6d)
  const islands = [33.65, 55.5, 76.7, 97, 118.8, 139.1, 161.2]
  box(30.5, 36.5, -217.4, -77.5, 10.45, 11.1, 0x909ea6)
  for (const [i, x] of islands.entries()) {
    const next = islands[i + 1] ?? 173.4
    const edge = i ? x : 36.5
    const start = i ? -242.55 : -217.4
    // Recessed longitudinal daylight strips above the truss chords.
    box(edge, next - 2.6, -242.55, -77.5, 10.45, 11.1, 0x9da9ac)
    box(next - 2.6, next, -242.55, -77.5, 10.63, 10.95, 0xc2d4d8, glass)
    box(x - 2.65, x + 2.65, start, -77.5, -1.25, 0.92, 0x797d7d)
    box(x - 2.72, x + 2.72, start, -77.5, 0.92, 1.04, 0xc1bfb5)
    for (const side of [-1, 1]) {
      const s = x + side * 2.28
      box(s - 0.13, s + 0.13, start, -77.5, 1.04, 1.1, 0xe0ba63)
      box(s - 0.18, s + 0.18, start, -77.5, 9.88, 10.5, 0x68767c)
    }
    for (let a = -232; a < -77.5; a += 24) {
      if (a < start) continue
      box(x - 0.55, x + 0.55, a - 0.58, a + 0.58, 1.04, 9.32, 0xadb6b6)
      box(x - 0.65, x + 0.65, a - 0.66, a + 0.66, 1.04, 1.7, 0x586064)
      member('fork', x, a)
      box(x, next, a - 0.32, a + 0.32, 9, 9.34, 0x768488)
      member('web', x, a, (next - x) / 22)
    }
  }
  // Jianhong elevated departure approach. Mitered strips follow the card
  // centreline to the south entrance. The incline starts west of the shed.
  const line = departure.map((p, i) => [...p, i === 0 || i === departure.length - 1 ? grade(p) + 0.08 : 13.15])
  function strip(d0, d1, bottom, top, color) {
    let last
    for (let i = 0; i < line.length; i++) {
      const [a, l, h] = line[i]
      const angle = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0])
      const u = i ? angle(line[i - 1], line[i]) : angle(line[0], line[1])
      const v = i === line.length - 1 ? u : angle(line[i], line[i + 1])
      const theta = (u + v) / 2
      const at = (d, y) => [
        l + (d * Math.cos(theta)) / Math.cos(theta - u),
        h + y,
        a - (d * Math.sin(theta)) / Math.cos(theta - u)
      ]
      const section = [at(d0, bottom), at(d1, bottom), at(d1, top), at(d0, top)]
      if (last) solid([...last, ...section], color)
      last = section
    }
  }
  strip(-6.4, 6.4, -1.1, 0, 0x626b71)
  for (const d of [-6.4, 6]) strip(d, d + 0.4, 0, 0.92, 0xb5b9b8)
  for (const [from, to, count] of [
    [line[1], line[0], 7],
    [line.at(-2), line.at(-1), 15]
  ]) {
    for (let i = 0; i < count; i++) {
      const [a, l, h] = from.map((v, j) => v + ((to[j] - v) * i) / count)
      box(l - 1, l + 1, a - 1.1, a + 1.1, grade([a, l]) - 1.6, h - 1, 0x949a9a)
      box(l - 4.6, l + 4.6, a - 1.2, a + 1.2, h - 1.85, h - 1.07, 0xafb3b1)
    }
  }
  // Between the mapped east-side track pairs. Clear the playable shed crown.
  for (const x of [-195, -164, -138.6, -117.5, -96, -75, -55]) {
    box(x - 1, x + 1, -113, -110, -1.6, 12.1, 0x9fa5a5)
    box(x - 3.8, x + 3.8, -114, -109, 11.3, 12.09, 0xa7aca9)
  }
  // South curtain wall over the tracks, visible behind the drop-off lanes.
  box(30.5, 188.7, -78.5, -76.5, 8.5, 19.4, 0x47616c, glass)
  box(30.5, 188.7, -84, -76, 18.8, 20.5, 0xbcc8ca)
  box(30.5, 188.7, -89, -78.5, 14.9, 15.5, 0x93a9ad)
  for (let x = 33; x < 188; x += 8) {
    box(x - 0.24, x + 0.24, -79, -78, 9.1, 19, 0xbfc7c7)
    box(x - 0.19, x + 0.19, -88, -87.62, 10.45, 15, 0x89979a)
  }
}

// Hall 1. Shear the whole bay (including its arches) onto the long rail-facing
// return of way 1161318094. The clock tower is a separate, unchanged footprint.
function lyon({ solid, glass }) {
  const left = (a) => -71.6 + ((a + 128) * 4.53) / 201.2
  const adapt = ([l, y, a]) => [left(a) + l, y, a]
  const wall = (l0, l1, a0, a1, y0, y1, tint, surface) => {
    const end = (a) =>
      [
        [l0, y0, a],
        [l1, y0, a],
        [l1, y1, a],
        [l0, y1, a]
      ].map(adapt)
    solid([...end(a0), ...end(a1)], tint, surface)
  }
  const stone = 0xc8b99d,
    iron = 0x46564f
  // Station wing 115948491 backs the clock. The neighbouring mapped block
  // already owns the upper storeys beyond the return at -54 m.
  wall(-24, -1.5, -137.5, -55, -1.4, 28.7, stone)
  wall(-24.5, -1, -137.5, -55, 28.7, 30, 0x61686e)
  for (const y of [15.6, 21.6]) {
    wall(-1.6, -0.8, -137.5, -55, y - 0.4, y, 0xded3bf)
    for (let a = -133; a < -56; a += 5.15) {
      wall(-1.6, -1.15, a - 1.35, a + 1.35, y + 0.2, y + 4.4, 0x58646a, glass)
      wall(-1.2, -1, a - 0.08, a + 0.08, y + 0.2, y + 4.4, stone)
      wall(-1.2, -1, a - 1.35, a + 1.35, y + 3.05, y + 3.25, stone)
    }
  }
  wall(-2, 0, -137.5, 73.2, -1.2, 14.3, stone)
  wall(-2.4, 0.75, -137.5, 73.2, 13.95, 14.55, iron)
  wall(0, 0.55, -137.5, 73.2, 6.8, 7.42, 0xd9cdb6)
  wall(0, 3.6, -137.5, 73.2, -1.15, 0.95, 0xab9d87)
  const pitch = 201.2 / 26
  for (let i = 0; i < 26; i++) {
    const a = -128 + (i + 0.5) * pitch
    wall(0, 0.28, a - 3.42, a + 3.42, 1, 6.7, 0x3f534e, glass)
    wall(0, 0.24, a - 3.42, a + 3.42, 8.2, 11.95, 0x879da0, glass)
    wall(0, 0.58, a - 3.95, a - 3.36, 0.94, 14.1, 0xe0d6bf)
    wall(0.27, 0.51, a - 3.45, a + 3.45, 4.35, 4.78, iron)
    for (let j = -2; j <= 2; j++) {
      const z = a + j * 1.14
      wall(0.27, 0.4, z - 0.07, z + 0.07, 1, 6.8, 0x849384)
      wall(0.23, 0.39, z - 0.06, z + 0.06, 8.2, 11.95, iron)
    }
    for (const [tint, points] of bays.arch)
      solid(
        points.map(([x, y, z]) => adapt([x + 0.35, y, z + a])),
        tint
      )
  }
}

// Ninth Avenue → Farley → Seventh Avenue. This is an enclosure around the
// existing railway, never a vertical offset of the train or a route change.
function penn({ box, solid, member }) {
  const iron = 0x37444a,
    concrete = 0x676969,
    edge = 0xc79f4c
  const width = 44
  box(-width, width, -430, 121, 9.15, 11.4, 0x393f43)
  for (const side of [-1, 1]) {
    const panel = (a, h) => [
      [side * width, -2, a],
      [side * (width + 1.1), -2, a],
      [side * (width + 1.1), h, a],
      [side * width, h, a]
    ]
    solid([...panel(-430, 9.2), ...panel(121, 9.2)], 0x34383c)
    for (const y of [1.85, 2.45, 6.15]) {
      box(side * 43.6 - 0.22, side * 43.6 + 0.22, -430, 121, y, y + 0.16, 0x22282c)
    }
  }
  box(-44, 44, -430, -428.4, 8.1, 11.5, 0x77797b)
  for (let a = -426; a < 121; a += 12) {
    box(-width, width, a - 0.43, a + 0.43, 8.32, 9.16, iron)
    box(-width, width, a - 0.57, a + 0.57, 8.18, 8.38, 0x52595c)
    for (const x of [width - 0.5, -width + 0.5]) {
      box(x - 0.64, x + 0.64, a - 0.74, a + 0.74, -1.65, 8.42, 0x4a5254)
    }
    // Widening throat, then the side platforms below the concourses.
    for (const x of [35, -39]) {
      box(x - 0.48, x + 0.48, a - 0.48, a + 0.48, -1.6, 8.32, iron)
      box(x - 0.78, x + 0.78, a - 0.78, a + 0.78, -1.6, 1.05, concrete)
    }
    if (a < -300) continue
    // Repeated columns, I-section flanges and haunches across the platform.
    for (const x of [12, 29]) {
      member('haunch', x, a)
      box(x - 0.18, x + 0.18, a - 0.46, a + 0.46, 0.94, 8.32, iron)
      for (const z of [a - 0.43, a + 0.43]) box(x - 0.48, x + 0.48, z - 0.08, z + 0.08, 0.94, 8.32, 0x525b5c)
      box(x - 0.58, x + 0.58, a - 0.59, a + 0.59, 0.96, 1.58, 0x37393a)
      box(x - 0.52, x + 0.52, a - 0.54, a + 0.54, 3.45, 3.78, 0x526782)
    }
  }
  for (const x of [12, 29]) {
    // Deep-toned platform edges and ceiling rails under the street deck.
    box(x - 4, x + 4, -306, 121, -1.3, 0.84, 0x292f32)
    box(x - 4.04, x + 4.04, -306, 121, 0.84, 0.96, 0x555352)
    for (const side of [-1, 1]) {
      const s = x + side * 3.73
      box(s - 0.22, s + 0.22, -306, 121, 0.96, 1.015, edge)
      const c = x + side * 2.75
      box(c - 0.12, c + 0.12, -306, 121, 4.5, 4.7, iron)
      for (let a = -300; a < 114; a += 6) {
        box(c - 0.07, c + 0.07, a - 0.06, a + 0.06, 4.7, 9.16, iron)
        box(c - 0.16, c + 0.16, a + 0.28, a + 5.72, 4.39, 4.53, 0xffefd2)
      }
    }
  }
}
