/**
 * Lightweight shared GPU-instanced Arctic prop kit baked into Northern Canada station packs
 * (`pangnirtung`, `iqaluit`, `qikiqtarjuaq`, `quaqtaq-portal`, `kimmirut`) via `EXT_mesh_gpu_instancing`.
 *
 * Bake-time only (0 bytes added to client initial JS bundle!). Mounted automatically at runtime by
 * `StationSurroundings.mountBakedScene` using the shared `this.mats.props` material.
 */
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const ARCTIC_PROP_STATIONS = new Set([
  'pangnirtung',
  'iqaluit',
  'qikiqtarjuaq',
  'quaqtaq-portal',
  'kimmirut'
])

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

function srgbToLin(hex) {
  return [
    Math.pow(((hex >> 16) & 255) / 255, 2.2),
    Math.pow(((hex >> 8) & 255) / 255, 2.2),
    Math.pow((hex & 255) / 255, 2.2)
  ]
}

function tint(geo, r, g, b) {
  const src = geo.index ? geo.toNonIndexed() : geo
  if (src.hasAttribute('uv')) src.deleteAttribute('uv')
  const count = src.getAttribute('position').count
  const col = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    col[i * 3] = r
    col[i * 3 + 1] = g
    col[i * 3 + 2] = b
  }
  src.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return src
}

function box(w, h, d, x, y, z, hex) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  const [r, gr, b] = srgbToLin(hex)
  return tint(g, r, gr, b)
}

function cyl(rt, rb, h, seg, x, y, z, hex, rx = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg)
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  const [r, gr, b] = srgbToLin(hex)
  return tint(g, r, gr, b)
}

function merge(parts) {
  const out = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return out
}

/** Shared low-poly vertex-colored Arctic prop geometries (per-instance tint multiplies COLOR_0). */
export function createArcticPropGeometries() {
  // 1. 20-ft corrugated Arctic sea-can shipping container with corner castings & rooftop snow cap (white body -> per-instance tint!)
  const container = merge([
    box(2.44, 0.32, 6.06, 0, -0.02, 0, 0x2a2f35), // grounded gravel/cribbing skirt
    box(2.44, 2.52, 6.06, 0, 1.38, 0, 0xe8e8e6), // main body (tinted per instance)
    box(2.50, 0.14, 6.12, 0, 2.66, 0, 0x454a50), // roof rail frame
    box(2.26, 0.16, 5.80, 0, 2.78, 0, 0xd8e2ec), // snow drift cap
    ...[-2.4, -1.2, 0, 1.2, 2.4].map(z => box(2.52, 2.24, 0.16, 0, 1.38, z, 0xc8c8c6))
  ])

  // 2. Heating-oil horizontal fuel tank on timber cribbing + pair of 200 L steel drums
  const fuelTank = merge([
    box(1.55, 0.42, 0.24, 0, 0.12, -0.92, 0x4d3f32),
    box(1.55, 0.42, 0.24, 0, 0.12, 0.92, 0x4d3f32),
    cyl(0.68, 0.68, 2.55, 10, 0, 0.95, 0, 0x72787e, Math.PI / 2),
    cyl(0.10, 0.10, 0.22, 6, 0, 1.66, -0.65, 0x3b4046),
    cyl(0.29, 0.29, 0.88, 8, 1.15, 0.40, 0.45, 0x4a5f72),
    cyl(0.29, 0.29, 0.88, 8, 1.20, 0.40, -0.22, 0x7a4236)
  ])

  // 3. Creosote wooden Arctic utility pole with twin crossarms & ceramic insulators
  const utilityPole = merge([
    cyl(0.11, 0.17, 9.4, 8, 0, 4.1, 0, 0x4a3d30),
    box(2.35, 0.14, 0.14, 0, 8.25, 0.12, 0x544538),
    box(1.65, 0.11, 0.11, 0, 7.45, 0.12, 0x544538),
    ...[-0.95, 0, 0.95].map(x => cyl(0.06, 0.08, 0.20, 6, x, 8.42, 0.12, 0x8ea0ab))
  ])

  // 4. Elevated timber entry porch & stairs for permafrost-stilted Arctic houses
  const porch = merge([
    box(2.5, 0.16, 1.65, 0, 0.95, 0, 0x7c6a56),
    box(0.14, 1.45, 0.14, -1.12, 0.28, 0.72, 0x4a3e33),
    box(0.14, 1.45, 0.14, 1.12, 0.28, 0.72, 0x4a3e33),
    box(2.5, 0.08, 0.08, 0, 1.88, 0.76, 0x6b5b4a),
    box(1.15, 0.12, 0.34, 0, 0.68, 1.05, 0x736351),
    box(1.15, 0.12, 0.34, 0, 0.40, 1.38, 0x736351),
    box(1.15, 0.12, 0.34, 0, 0.12, 1.71, 0x736351)
  ])

  // 5. Arctic 4x4 crew-cab pickup truck (white body -> muted per-instance fleet tint)
  const pickup = merge([
    box(1.96, 0.62, 5.25, 0, 0.68, 0, 0xe8e8e6), // lower body
    box(1.86, 0.72, 2.25, 0, 1.34, 0.55, 0xe8e8e6), // crew cab
    box(1.88, 0.54, 1.92, 0, 1.32, 0.55, 0x1c2530), // glazed greenhouse
    box(1.74, 0.12, 2.05, 0, 0.96, -1.45, 0x22262b), // dark open cargo bed
    ...[-1.55, 1.55].flatMap(z => [-0.94, 0.94].map(x => cyl(0.40, 0.40, 0.28, 8, x, 0.38, z, 0x1b1d20, 0, Math.PI / 2)))
  ])

  // 6. Angular fractured Precambrian granite boulder / talus block
  const rockGeo = new THREE.IcosahedronGeometry(1.15, 1)
  const rp = rockGeo.getAttribute('position')
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i)
    const s = 0.80 + 0.32 * (Math.sin(x * 3.7 + y * 2.9) * Math.cos(z * 4.1 - x * 2.1) * 0.5 + 0.5)
    rp.setXYZ(i, x * s * 1.15, y * s * (y > 0.2 ? 0.58 : 0.78) + 0.22, z * s * 0.95)
  }
  rockGeo.computeVertexNormals()
  const [rr, rg, rb] = srgbToLin(0x636c74)
  const boulder = tint(rockGeo, rr, rg, rb)

  // 7. Wind-packed snowdrift bank mound
  const driftGeo = new THREE.IcosahedronGeometry(1.6, 1)
  const dp = driftGeo.getAttribute('position')
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i), z = dp.getZ(i)
    dp.setXYZ(i, x * 1.85, Math.max(-0.22, y * 0.34 + 0.14), z * 0.92)
  }
  driftGeo.computeVertexNormals()
  const [sr, sg, sb] = srgbToLin(0xd4dfe9)
  const snowdrift = tint(driftGeo, sr, sg, sb)

  return { container, fuelTank, utilityPole, porch, pickup, boulder, snowdrift }
}

const CONTAINER_COLORS = [0x6e3a32, 0x3f5568, 0x8e7246, 0x4b5c54, 0x5d646b]
const PICKUP_COLORS = [0xc2c5c2, 0x3d4c5c, 0x5c3430, 0x4f555b, 0x8d867a, 0x354740]

/**
 * Generates deterministic, terrain-grounded Arctic village & station-yard prop placements
 * for Northern Canada station packs (`pangnirtung`, `iqaluit`, `qikiqtarjuaq`, `quaqtaq-portal`, `kimmirut`).
 * Returns `{ kind: { list: [x,y,z,yaw,...], colors: [hex,...] } }`.
 */
export function buildArcticStationProps(id, kit, placer, ex) {
  if (!ARCTIC_PROP_STATIONS.has(id)) return null
  const out = {
    arcticContainers: { list: [], colors: [] },
    arcticFuelTanks: { list: [], colors: [] },
    arcticPoles: { list: [], colors: [] },
    arcticPorches: { list: [], colors: [] },
    arcticPickups: { list: [], colors: [] },
    arcticBoulders: { list: [], colors: [] },
    arcticDrifts: { list: [], colors: [] }
  }
  const toXZ = (a, l) => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  const yawAlong = Math.atan2(placer.fx, placer.fz)
  const clearTrack = (a, l, pad = 9) =>
    !ex.ballast.some(b => a > b.along0 - pad && a < b.along1 + pad && l > b.left0 - pad && l < b.left1 + pad)
  const push = (bucket, a, l, yaw, hex = 0xffffff, dy = 0) => {
    if (!clearTrack(a, l, 8.5)) return
    const [x, z] = toXZ(a, l)
    const g = placer.ground(x, z)
    const y = typeof g === 'number' ? g : g?.mid
    if (!Number.isFinite(y) || y < -20) return
    bucket.list.push(x, y + dy, z, yaw)
    bucket.colors.push(hex)
  }

  // Place porches, fuel tanks, and pickups neatly beside Ring A village buildings
  const buildings = kit.a ?? []
  for (let i = 0; i < buildings.length; i++) {
    const row = buildings[i]
    if (!row || row.length < 11) continue
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (let k = 5; k + 1 < row.length; k += 2) {
      const a = row[k] * 0.1, l = row[k + 1] * 0.1
      if (a < a0) a0 = a; if (a > a1) a1 = a
      if (l < l0) l0 = l; if (l > l1) l1 = l
    }
    const ca = (a0 + a1) * 0.5, cl = (l0 + l1) * 0.5
    const da = a1 - a0, dl = l1 - l0
    if (Math.hypot(ca, cl) > 360 || da > 28 || dl > 28) continue
    const h = hash(i * 17 + id.length * 31)
    // Entry porch on track-facing or road-facing side
    const sideSign = cl >= 0 ? -1 : 1
    push(out.arcticPorches, ca + (h - 0.5) * Math.min(2.5, da * 0.3), cl + sideSign * (dl * 0.5 + 0.9), yawAlong + (sideSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 0xffffff, -0.08)
    // Heating-oil tank & drum cluster tucked at gable end
    if (i % 2 === 0) {
      push(out.arcticFuelTanks, a1 + 1.85, cl + (h - 0.5) * 1.4, yawAlong, 0xffffff, -0.05)
    }
    // Parked 4x4 pickup on gravel pad
    if (i % 3 === 1) {
      const pCol = PICKUP_COLORS[i % PICKUP_COLORS.length]
      push(out.arcticPickups, a0 - 3.2, cl + sideSign * (dl * 0.25), yawAlong + (h - 0.5) * 0.22, pCol, -0.02)
    }
    // Shipping container storage beside larger/end-lot buildings
    if (i % 5 === 2) {
      const cCol = CONTAINER_COLORS[i % CONTAINER_COLORS.length]
      push(out.arcticContainers, a1 + 3.6, cl - sideSign * (dl * 0.45), yawAlong + (h > 0.5 ? 0 : Math.PI * 0.5), cCol, -0.06)
    }
  }

  // Station-specific utility poles, sea-can yard stacks, pickups, boulders & snowdrifts
  if (id === 'iqaluit') {
    for (const l of [-82, -149, -219]) {
      for (const a of [-148, -110, -72, -34, 6, 46, 86, 126]) {
        push(out.arcticPoles, a, l, yawAlong, 0xffffff, -0.25)
      }
    }
    // Station forecourt pickups & sea-can utility cluster
    for (const [a, l, yw, c] of [
      [-42, -55, 0.05, 0x3f5568], [-32, -55, -0.08, 0x6e3a32], [18, -56, 0.1, 0x8e7246],
      [-140, -68, 0.0, 0x4b5c54], [-132, -68, 0.04, 0x5d646b]
    ]) push(out.arcticContainers, a, l, yawAlong + yw, c, -0.06)
    for (const [a, l, yw] of [[-24, -44, 0.0], [-4, -44, 0.12], [22, -44, -0.06], [42, -92, 1.55], [-92, -158, 1.52]]) {
      push(out.arcticPickups, a, l, yawAlong + yw, PICKUP_COLORS[Math.abs(Math.round(a)) % PICKUP_COLORS.length], -0.02)
    }
    // Perimeter boulders & wind-packed snowdrifts along village edge
    for (let k = 0; k < 28; k++) {
      const h1 = hash(k * 23 + 7), h2 = hash(k * 41 + 19)
      const a = -175 + k * 13 + (h1 - 0.5) * 6
      const l = k % 2 === 0 ? -238 - h2 * 22 : -62 - h2 * 14
      push(k % 3 === 0 ? out.arcticBoulders : out.arcticDrifts, a, l, h1 * Math.PI * 2, 0xffffff, -0.15)
    }
  } else if (id === 'pangnirtung') {
    for (let a = -120; a <= 180; a += 34) {
      push(out.arcticPoles, a, 52 + (a + 120) * 0.04, yawAlong, 0xffffff, -0.25)
    }
    for (const [a, l, yw, c] of [[-18, 28, 0.08, 0x6e3a32], [-10, 29, -0.04, 0x3f5568], [32, 42, 0.25, 0x8e7246]]) {
      push(out.arcticContainers, a, l, yawAlong + yw, c, -0.06)
    }
    for (const [a, l, yw] of [[-14, 17, 0.05], [4, 17, -0.1], [-6, 36, 1.48]]) {
      push(out.arcticPickups, a, l, yawAlong + yw, PICKUP_COLORS[Math.abs(Math.round(a + l)) % PICKUP_COLORS.length], -0.02)
    }
    for (let k = 0; k < 26; k++) {
      const h1 = hash(k * 29 + 11), h2 = hash(k * 53 + 5)
      const a = -130 + k * 14 + (h1 - 0.5) * 5
      const l = k % 2 === 0 ? 78 + h2 * 38 : 26 + h2 * 18
      push(k % 2 === 0 ? out.arcticBoulders : out.arcticDrifts, a, l, h2 * Math.PI * 2, 0xffffff, -0.15)
    }
  } else if (id === 'qikiqtarjuaq') {
    for (let l = -48; l >= -196; l -= 34) {
      push(out.arcticPoles, -68 + hash(l) * 8, l, yawAlong + Math.PI * 0.5, 0xffffff, -0.25)
    }
    for (const [a, l, yw, c] of [[-116, -42, 0.0, 0x3f5568], [-108, -42, 0.05, 0x6e3a32], [-76, -44, -0.08, 0x8e7246]]) {
      push(out.arcticContainers, a, l, yawAlong + yw, c, -0.06)
    }
    for (const [a, l, yw] of [[-102, -32, 0.0], [-88, -32, 0.06], [-72, -32, -0.05]]) {
      push(out.arcticPickups, a, l, yawAlong + yw, PICKUP_COLORS[Math.abs(Math.round(a)) % PICKUP_COLORS.length], -0.02)
    }
    for (let k = 0; k < 24; k++) {
      const h1 = hash(k * 31 + 3), h2 = hash(k * 47 + 13)
      const a = -150 + k * 12 + (h1 - 0.5) * 6
      const l = k % 2 === 0 ? 34 + h2 * 22 : -46 - h2 * 34
      push(k % 2 === 0 ? out.arcticBoulders : out.arcticDrifts, a, l, h1 * Math.PI * 2, 0xffffff, -0.15)
    }
  } else {
    // quaqtaq-portal & kimmirut service yards: containers, fuel tank, pickup, utility poles & Shield talus boulders
    for (const [a, l, c] of [[-26, 30, 0x3f5568], [-18, 30, 0x6e3a32]]) push(out.arcticContainers, a, l, yawAlong, c, -0.06)
    push(out.arcticFuelTanks, -28, 24, yawAlong, 0xffffff, -0.05)
    push(out.arcticPickups, 14, 24, yawAlong + 0.08, 0xc2c5c2, -0.02)
    for (const a of [-45, -15, 15, 45]) push(out.arcticPoles, a, 28, yawAlong, 0xffffff, -0.25)
    for (let k = 0; k < 18; k++) {
      const h1 = hash(k * 19 + 7), h2 = hash(k * 37 + 11)
      push(k % 2 === 0 ? out.arcticBoulders : out.arcticDrifts, -70 + k * 9, 26 + h2 * 26, h1 * Math.PI * 2, 0xffffff, -0.15)
    }
  }

  return out
}
