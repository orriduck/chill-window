// Offline only. Add relief to the *accepted* footprint in the same quantized
// Ring A primitive. No second scene object, LOD boundary, texture or draw call.
import { addPlatformBays } from './districtPlatforms.mjs'

const rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255].map((n) => n / 255)
const limestone = 0xd9cbb2,
  slate = 0x465462,
  steel = 0xa8b5bb,
  ink = 0x29313b

export function addDistrictDetails(kit, placements, placer, geom, acc) {
  if (!kit.districtWays && kit.id !== 'zurich-hb') return
  const { SURF_PLAIN: plain, SURF_GLASS: glass, SURF_WALL: wall } = geom
  const world = ([a, l]) => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  const block = ([x, z], [u, v], width, depth, lo, hi, tint, surface = plain) =>
    geom.box(acc, x, z, u, v, width / 2, depth / 2, lo, hi, rgb(tint), surface)
  const horizontal = (p, q) => {
    const dx = q[0] - p[0],
      dz = q[1] - p[1],
      len = Math.hypot(dx, dz)
    return {
      len,
      axis: [dx / len, dz / len],
      at: (t, d = 0) => [p[0] + dx * t - (dz * d) / len, p[1] + dz * t + (dx * d) / len]
    }
  }
  // All the detailed districts lie on the inner station terrace. Sample the same
  // local ground as the parent, never derive a base from the camera or line grade.
  const ground = (p) => placer.ground(...p).mid
  addPlatformBays(kit, world, geom, acc, rgb, ground)
  const placed = new Map(placements.filter((p) => p.ring === 'A').map((p) => [p.index, p.local]))
  const ways = new Map(Object.entries(kit.districtWays ?? {}).map(([key, index]) => [index, key]))
  // Zürich predates the district manifest. Match the Gleisarena and Gleistribüne
  // outlines by their OSM coordinates, independent of Ring A row order.
  if (kit.id === 'zurich-hb')
    for (const [index, row] of kit.a.entries()) {
      const ids = {
        '-2980,667,-2734,666': 'way/637954773',
        '-3974,670,-3040,666': 'way/637954774',
        '-4400,762,-4276,721': 'way/637954775',
        '-4901,744,-4755,705': 'way/637954776'
      }
      const id = ids[row.slice(5, 9).join(',')]
      if (id) ways.set(index, id)
    }
  for (const [index, way] of ways) {
    const outline = placed.get(index)
    if (!outline) throw new Error(kit.id + ' missing district footprint ' + way)
    const pts = outline.map(world)
    const centre = [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length)
    const y = ground(centre)
    const axis = horizontal(pts[0], pts[1]).axis
    const slab = (width, depth, lo, hi, tint, surface) => block(centre, axis, width, depth, y + lo, y + hi, tint, surface)
    if (way === 'way/115948339') {
      slab(10.6, 11.5, 42.6, 44.1, limestone)
      slab(9.7, 10.6, 44, 53.4, 0xbda98d)
      slab(11.1, 12, 53.2, 54.1, limestone)
      slab(10.4, 11.3, 54.1, 55, slate)
      for (let i = 0; i < 9; i++) slab(10 - i * 0.78, 10.8 - i * 0.85, 55 + i * 0.9, 55.9 + i * 0.9, slate)
      slab(2.6, 2.8, 63, 64.8, limestone)
      slab(0.42, 0.42, 64.8, 67, slate)
      for (let i = 0; i < 4; i++) {
        const [nx, nz] = [axis, [-axis[1], axis[0]], [-axis[0], -axis[1]], [axis[1], -axis[0]]][i]
        const point = (u, v, d) => [centre[0] + nx * d + nz * u, y + 48.8 + v, centre[1] + nz * d - nx * u]
        const disk = (radius, d, tint) => {
          const start = acc.pos.length / 3
          for (let j = -1; j < 32; j++) {
            const a = (j * Math.PI) / 16
            acc.pos.push(...point(j < 0 ? 0 : radius * Math.cos(a), j < 0 ? 0 : radius * Math.sin(a), d))
            acc.nrm.push(nx, 0, nz)
            acc.span.push(0, 0)
            acc.tint.push(...rgb(tint), plain / 255)
            if (j >= 0) acc.idx.push(start, start + 1 + j, start + 1 + ((j + 1) % 32))
          }
        }
        const d = i % 2 ? 5.3 : 4.85
        disk(3.65, d + 0.09, ink)
        disk(3.25, d + 0.16, 0xfff4d8)
        for (let j = 0; j < 12; j++) {
          const a = (j * Math.PI) / 6,
            [x, h, z] = point(2.83 * Math.sin(a), 2.83 * Math.cos(a), d + 0.24)
          block([x, z], [nx, nz], 0.13, 0.22, h - 0.17, h + 0.17, ink)
        }
        for (const [a, len] of [
          [-0.95, 1.85],
          [1.05, 2.68]
        ]) {
          const k = acc.pos.length / 3
          for (const [u, v] of [
            [-0.12, 0],
            [0.12, 0],
            [0.07, len],
            [-0.07, len]
          ]) {
            acc.pos.push(...point(u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a), d + 0.34))
            acc.nrm.push(nx, 0, nz)
            acc.span.push(0, 0)
            acc.tint.push(...rgb(ink), plain / 255)
          }
          acc.idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
      }
      continue
    }
    if (way === 'way/265258287') {
      for (const [w, l, low, high] of [
        [52, 44, 62.6, 83],
        [46, 35, 83, 98],
        [42, 26, 98, 116],
        [33, 20, 116, 124],
        [22, 15, 124, 128]
      ]) {
        slab(w, l, low, high - 0.7, 0xc3af91, wall)
        slab(w + 0.5, l + 0.5, high - 0.7, high, 0xe1cdb2)
      }
      continue
    }
    const zurich = kit.id === 'zurich-hb',
      boston = kit.id === 'boston-south'
    const high = kit.a[index][0] / 10
    for (let i = 0; i < pts.length; i++) {
      const next = (i + 1) % pts.length
      if (zurich && Math.max(outline[i][1], outline[next][1]) > 87) continue
      const { len, at, axis } = horizontal(pts[i], pts[next])
      if (len < 5) continue
      const rail = at(0.5)
      if (zurich && kit.a[index][4] === 2 && Math.abs(outline[i][0] - outline[next][0]) > 20) {
        block(rail, axis, len, 0.42, y - 0.4, y + high - 0.1, 0x81969d, glass)
      }
      const storeys = boston ? 46 : zurich ? (way === 'way/637954774' ? 6 : Math.round(high / 3.2)) : Math.round(high / 3.5)
      for (let n = 1; n <= storeys; n++) {
        const top = y + (high * n) / storeys
        block(
          rail,
          axis,
          len + 0.08,
          boston ? 0.45 : 0.7,
          top - (boston ? 1.35 : 0.46),
          top,
          boston ? 0xb1ada1 : zurich ? 0xc3bfb3 : steel
        )
      }
      if (!boston) {
        const bays = Math.max(1, Math.round(len / (zurich ? 3.6 : 6)))
        for (let n = 0; n < bays; n++)
          block(at(n / bays), axis, 0.38, 0.88, y - 0.65, y + high - 0.08, zurich ? 0x918d82 : 0x859096)
      }
    }
  }
  // Open-sided terminal wings on the mapped perimeter. Keep the central
  // throat clear for the existing playable platforms, train shed and wires.
  if (kit.districtHall) {
    const bj = kit.id === 'beijing-south'
    const ring = kit.districtHall
    // A box has no underside. Loft a closed eave between shared sections so
    // the view from below sees the soffit all the way around the bend.
    const roof = (a, b, capA = false, capB = false) => {
      const inside = [0, 1, 2].map(i => [...a, ...b].reduce((s, v) => s + v[i], 0) / 8)
      const quad = (p, q, r, s, tint) => {
        geom.tri(acc, [p, q, r], rgb(tint), plain, inside)
        geom.tri(acc, [p, r, s], rgb(tint), plain, inside)
      }
      if (capA) quad(...a, steel)
      if (capB) quad(...b, steel)
      quad(a[0], a[1], b[1], b[0], 0x81919a)
      quad(a[1], a[2], b[2], b[1], 0xdbe3e4)
      quad(a[2], a[3], b[3], b[2], 0xb5c1c6)
      quad(a[3], a[0], b[0], b[3], 0xdbe3e4)
    }
    const heightAt = ([, l]) => bj ? 14 + Math.abs(l) * 0.055 : 20
    const section = (p) => {
      const [along, left] = p
      const base = ground(world(p)) + heightAt(p)
      const corner = (scale, height) => {
        const [x, z] = world([40 + (along - 40) * scale, -12 + (left + 12) * scale])
        return [x, base + height, z]
      }
      // The Beijing oval slopes up toward the concourse. Each lip is shared
      // by its adjacent bays, including the higher inner ring.
      return [corner(1.045, -2.1), corner(0.79, 1.8), corner(0.79, 3.5), corner(1.045, -0.7)]
    }
    if (!bj) {
      // Hongqiao's straight roof bridges the two recessed entrance bays.
      for (const sign of [-1, 1]) {
        const end = (a) => [[222, 18.6], [175, 18.6], [175, 20.5], [222, 20.5]].map(([l, h]) => {
          const [x, z] = world([a, sign * l])
          return [x, ground([x, z]) + h, z]
        })
        roof(end(-79), end(90), true, true)
      }
    }
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1],
        q = ring[i]
      if (p[1] * q[1] <= 0 || Math.min(Math.abs(p[1]), Math.abs(q[1])) < 50) continue
      const { axis, at, len } = horizontal(world(p), world(q))
      const y = ground(at(0.5)), h = (heightAt(p) + heightAt(q)) / 2
      if (bj) {
        const edge = (r, s) => r[1] * s[1] <= 0 || Math.abs(r[1]) < 50
        roof(section(p), section(q), edge(ring[i === 1 ? ring.length - 2 : i - 2], p), edge(ring[i + 1] ?? ring[1], q))
      }
      block(at(0.5), axis, len + 0.1, 2.8, y + 3, y + h - 0.85, 0x668591, glass)
      block(at(0.5), axis, len + 0.25, 6, y + 3, y + 4, slate)
      const bays = Math.ceil(len / 8)
      for (let j = 0; j < bays; j++) block(at(j / bays), axis, 0.9, 3.7, y - 1.2, y + h - 0.5, steel)
    }
  }
}
