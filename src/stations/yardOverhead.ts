/** Baked bridge soffit triangles in the station frame: x=left, y=height,
 * z=along. They version with the pack whose road geometry generated them. */
export type YardCeilings = readonly (readonly number[])[]

export function yardCeilingAt(faces: YardCeilings, x: number, z: number): number | null {
  let y: number | null = null
  for (const p of faces) {
    const d = (p[5] - p[8]) * (p[0] - p[6]) + (p[6] - p[3]) * (p[2] - p[8])
    if (Math.abs(d) < 1e-8) continue
    const u = ((p[5] - p[8]) * (x - p[6]) + (p[6] - p[3]) * (z - p[8])) / d
    const v = ((p[8] - p[2]) * (x - p[6]) + (p[0] - p[6]) * (z - p[8])) / d
    if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue
    const h = p[1] * u + p[4] * v + p[7] * (1 - u - v)
    y = Math.min(y ?? Infinity, h)
  }
  return y
}

/** Keep the original row and every supported wire. Covered tracks attach to
 * the bridge; open groups retain portals with feet clear of the road deck. */
export function yardOverheadPlan(faces: YardCeilings, z: number, tracks: readonly number[], minX: number, maxX: number): { hangers: { x: number; anchorX: number; ceiling: number }[]; portals: { minX: number; maxX: number; tracks: number[] }[] } | null {
  const roof = (x: number, dz = 0) => yardCeilingAt(faces, x, z + dz) ?? Infinity
  let obstructed = false
  for (let x = minX - 0.4; x <= maxX + 0.4; x += 0.4) if (roof(x) < 8.2) obstructed = true
  if (!obstructed) return null
  const hangers: { x: number; anchorX: number; ceiling: number }[] = [], groups: number[][] = []
  let open: number[] = []
  for (const x of [...tracks].sort((a, b) => a - b)) {
    const ceiling = roof(x)
    if (ceiling < 8.2) {
      if (ceiling < 5.95) throw new Error(`Yard contact line has insufficient bridge clearance at ${x},${z}: ${ceiling}`)
      hangers.push({ x, anchorX: x, ceiling }); if (open.length) groups.push(open); open = []
    } else {
      if (open.length && roof((open.at(-1)! + x) / 2) < 8.2) { groups.push(open); open = [] }
      open.push(x)
    }
  }
  if (open.length) groups.push(open)
  const foot = (x: number) => tracks.every(t => Math.abs(t - x) >= 2.2) && [-0.4, 0, 0.4].every(dx => [-0.4, 0, 0.4].every(dz => roof(x + dx, dz) >= 8.2))
  const mast = (edge: number, dir: number, original: number, other: number) => {
    if ((original - edge) * dir >= 2.2 && Math.abs(original - edge) < 14 && foot(original)) return original
    for (const d of [2.9, 3.2, 2.5, 3.8, 4.5, 5.5, 7, 9, 12]) if (foot(edge + dir * d)) return edge + dir * d
    // A portal may overhang its column in a wide inter-track gap. Its beam
    // still reaches the outer wire, while its foot stays outside every gauge.
    for (const d of [2.9, 3.2, 2.5, 3.8, 4.5]) {
      const x = edge - dir * d
      if ((other - x) * dir < -2.2 && foot(x)) return x
    }
    return null
  }
  const portals: { minX: number; maxX: number; tracks: number[] }[] = []
  for (const t of groups) {
    const a = mast(t[0], -1, minX, t.at(-1)!), b = mast(t.at(-1)!, 1, maxX, t[0])
    if (a !== null && b !== null) { portals.push({ minX: a, maxX: b, tracks: t }); continue }
    // A narrow open slot beside the bridge has no ground footing. Carry its
    // wire on a short steel outrigger anchored to the actual bridge soffit.
    for (const x of t) {
      let found = false
      for (let d = 0.25; d <= 6 && !found; d += 0.25) for (const side of [-1, 1]) {
        const anchorX = x + side * d, ceiling = roof(anchorX)
        if (ceiling < 6.05 || ceiling >= 8.2) continue
        if (![-0.2, 0, 0.2].every(dx => [-0.1, 0, 0.1].every(dz => roof(anchorX + dx, dz) >= 6.05 && roof(anchorX + dx, dz) < 8.2))) continue
        if (!Array.from({ length: Math.ceil(d / 0.2) + 1 }, (_, i) => roof(x + side * Math.min(d, i * 0.2))).every(y => y >= 6.05)) continue
        hangers.push({ x, anchorX, ceiling }); found = true; break
      }
      if (!found) throw new Error(`No bridge or ground support for yard wire at ${x},${z}`)
    }
  }
  return { hangers, portals }
}
