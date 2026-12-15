/**
 * Chill Window 2.0 — Static GLB Interior Socket, Ground-Contact & Duplicate-Mesh CI Gate
 *
 * Pure-Node lightweight glTF 2.0 JSON + quantized accessor bounds reader (zero browser dependency).
 * Fails CI immediately if:
 *   1. Any required `socket_*` node is missing from a carriage or modular interior GLB.
 *   2. Any mounted prop's bottom (`minY`) floats > 5 mm above or penetrates > 20 mm below
 *      its host table/bed/shelf surface, or its resting footprint extends outside host bounds.
 *   3. Any carriage registers duplicate interactable / socket IDs (e.g. 2 journals or 2 tea services).
 *   4. `tea-service.glb` or any prop GLB contains forbidden duplicate sub-meshes (e.g. baked notebook).
 */

import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const MAX_FLOAT_M = 0.005 // 5 mm
const MAX_PENETRATION_M = 0.020 // 20 mm
const FOOTPRINT_TOL_M = 0.015 // 15 mm bevel/rim tolerance

const REQUIRED_COACH_SOCKETS = {
  'train/coach-lounge.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_throw',
    'socket_fern',
    'socket_speaker',
    'socket_laptop'
  ],
  'train/coach-sleeper.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_speaker',
    'socket_throw',
    'socket_fern',
    'socket_laptop',
    'socket_corridor_curtain'
  ],
  'train/coach-deluxe.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_fern',
    'socket_throw',
    'socket_speaker',
    'socket_laptop',
    'socket_corridor_curtain'
  ],
  'train/coach-cafe.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_fern',
    'socket_throw',
    'socket_speaker',
    'socket_laptop'
  ]
}

const REQUIRED_MODULE_SOCKETS = {
  'interior/armchair.glb': ['socket_throw'],
  'interior/lounge-table.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_fern',
    'socket_laptop',
    'socket_speaker'
  ],
  'interior/bistro-bench.glb': ['socket_throw'],
  'interior/sleeper-berth.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_lantern',
    'socket_speaker',
    'socket_throw',
    'socket_fern',
    'socket_laptop',
    'socket_corridor_curtain'
  ],
  'interior/sleeper-deluxe.glb': [
    'socket_tea_service',
    'socket_journal',
    'socket_table_lamp',
    'socket_lantern',
    'socket_fern',
    'socket_throw',
    'socket_speaker',
    'socket_laptop',
    'socket_corridor_curtain'
  ],
  'interior/cafe-counter.glb': ['socket_lantern']
}

const SOCKET_TO_PROP_GLB = {
  socket_tea_service: { file: 'interior/tea-service.glb', draped: false },
  socket_journal: { file: 'interior/prop-sketchbook.glb', draped: false },
  socket_speaker: { file: 'interior/prop-gramophone.glb', draped: false },
  socket_lantern: { file: 'interior/prop-lantern.glb', draped: false },
  socket_fern: { file: 'interior/prop-fern.glb', draped: false, baseMeshFilter: /pot|soil/i },
  socket_laptop: { file: 'interior/prop-spyglass.glb', draped: false },
  socket_throw: { file: 'interior/prop-blanket.glb', draped: true },
  socket_table_lamp: { file: 'interior/table-lamp.glb', draped: false }
}

const FORBIDDEN_PROP_SUBMESH_PATTERNS = {
  'interior/tea-service.glb': [
    /notebook/i,
    /journal/i,
    /sketchbook/i,
    /book_cover/i,
    /book_pages/i,
    /\bpen\b/i,
    /pencil/i
  ],
  'interior/prop-sketchbook.glb': [/mug/i, /carafe/i, /tea_liquid/i, /coaster/i],
  'interior/prop-gramophone.glb': [/notebook/i, /sketchbook/i, /mug/i, /carafe/i]
}

export function readGlbJson(filepath) {
  const buf = readFileSync(filepath)
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    throw new Error(`${filepath}: invalid glTF 2.0 GLB header`)
  }
  const jsonLen = buf.readUInt32LE(12)
  const jsonType = buf.readUInt32LE(16)
  if (jsonType !== 0x4e4f534a) {
    throw new Error(`${filepath}: missing glTF JSON chunk`)
  }
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
}

export function normalizeQuantizedScale(accessor) {
  if (!accessor?.normalized) return 1
  switch (accessor.componentType) {
    case 5120:
      return 1 / 127
    case 5121:
      return 1 / 255
    case 5122:
      return 1 / 32767
    case 5123:
      return 1 / 65535
    default:
      return 1
  }
}

function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

function mat4Multiply(a, b) {
  const out = new Array(16)
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4]
    const b1 = b[col * 4 + 1]
    const b2 = b[col * 4 + 2]
    const b3 = b[col * 4 + 3]
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
  }
  return out
}

function mat4FromNode(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    return node.matrix.slice()
  }
  const [tx, ty, tz] = node.translation ?? [0, 0, 0]
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1]
  const [sx, sy, sz] = node.scale ?? [1, 1, 1]

  const x2 = qx + qx
  const y2 = qy + qy
  const z2 = qz + qz
  const xx = qx * x2
  const xy = qx * y2
  const xz = qx * z2
  const yy = qy * y2
  const yz = qy * z2
  const zz = qz * z2
  const wx = qw * x2
  const wy = qw * y2
  const wz = qw * z2

  return [
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1
  ]
}

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ]
}

export function computeNodeWorldMatrices(gltf) {
  const nodes = gltf.nodes || []
  const parentOf = new Array(nodes.length).fill(-1)
  for (let i = 0; i < nodes.length; i++) {
    for (const childIdx of nodes[i].children || []) {
      parentOf[childIdx] = i
    }
  }
  const world = new Array(nodes.length).fill(null)
  const compute = (idx) => {
    if (world[idx]) return world[idx]
    const local = mat4FromNode(nodes[idx])
    const p = parentOf[idx]
    world[idx] = p >= 0 ? mat4Multiply(compute(p), local) : local
    return world[idx]
  }
  for (let i = 0; i < nodes.length; i++) compute(i)
  return { world, parentOf }
}

/**
 * Compute metric world bounding box `[minX, maxX, minY, maxY, minZ, maxZ]` of a GLB
 * directly from its glTF JSON `POSITION` accessor min/max + node world matrices.
 */
export function computeGlbBounds(filepath, meshFilter = null) {
  const gltf = readGlbJson(filepath)
  const nodes = gltf.nodes || []
  const meshes = gltf.meshes || []
  const accessors = gltf.accessors || []
  const { world } = computeNodeWorldMatrices(gltf)

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  let matched = 0

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    if (node.mesh === undefined) continue
    const mesh = meshes[node.mesh]
    if (!mesh) continue
    const label = `${node.name || ''} ${mesh.name || ''}`
    if (meshFilter && !meshFilter.test(label)) continue

    const m = world[i] || mat4Identity()
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION
      if (posIdx === undefined) continue
      const acc = accessors[posIdx]
      if (!acc || !Array.isArray(acc.min) || !Array.isArray(acc.max)) continue
      const qScale = normalizeQuantizedScale(acc)
      const xs = [acc.min[0] * qScale, acc.max[0] * qScale]
      const ys = [acc.min[1] * qScale, acc.max[1] * qScale]
      const zs = [acc.min[2] * qScale, acc.max[2] * qScale]
      for (const x of xs) {
        for (const y of ys) {
          for (const z of zs) {
            const [wx, wy, wz] = transformPoint(m, x, y, z)
            if (wx < minX) minX = wx
            if (wx > maxX) maxX = wx
            if (wy < minY) minY = wy
            if (wy > maxY) maxY = wy
            if (wz < minZ) minZ = wz
            if (wz > maxZ) maxZ = wz
          }
        }
      }
      matched++
    }
  }

  return matched > 0 ? { minX, maxX, minY, maxY, minZ, maxZ } : null
}

function extractSocketNodes(gltf) {
  const nodes = gltf.nodes || []
  const sockets = []
  const counts = new Map()
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    const name = n.name || ''
    if (!/^socket_/i.test(name)) continue
    counts.set(name, (counts.get(name) || 0) + 1)
    const [tx, ty, tz] = n.translation ?? [0, 0, 0]
    const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1]
    const [sx, sy, sz] = n.scale ?? [1, 1, 1]
    // Extract Y yaw from quaternion
    const rotY = Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qy * qy + qz * qz))
    const scale = (sx + sy + sz) / 3
    sockets.push({
      name,
      pos: [tx, ty, tz],
      rotY,
      scale,
      extras: n.extras || {}
    })
  }
  const duplicates = [...counts.entries()].filter(([, c]) => c > 1).map(([k]) => k)
  return { sockets, duplicates }
}

function transformHorizontalBounds(bounds, pos, rotY, scale) {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const x of [bounds.minX * scale, bounds.maxX * scale]) {
    for (const z of [bounds.minZ * scale, bounds.maxZ * scale]) {
      const rx = pos[0] + x * c + z * s
      const rz = pos[2] - x * s + z * c
      if (rx < minX) minX = rx
      if (rx > maxX) maxX = rx
      if (rz < minZ) minZ = rz
      if (rz > maxZ) maxZ = rz
    }
  }
  return { minX, maxX, minZ, maxZ }
}

export function evaluateInteriors(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const modelsDir = join(root, 'public', 'models')
  const checks = []
  const violations = []
  const addCheck = (name, ok, detail) => checks.push({ name, ok, detail })

  // 1. Pre-read all prop GLB real geometry bounds & inspect for forbidden duplicate sub-meshes
  const propBoundsCache = new Map()
  const propBaseBoundsCache = new Map()
  const submeshIssues = []

  for (const [sockName, cfg] of Object.entries(SOCKET_TO_PROP_GLB)) {
    const fp = join(modelsDir, cfg.file)
    if (!existsSync(fp)) {
      submeshIssues.push(`Missing prop GLB: ${cfg.file} (for ${sockName})`)
      continue
    }
    const fullBounds = computeGlbBounds(fp)
    if (!fullBounds) {
      submeshIssues.push(`${cfg.file}: empty geometry bounds`)
      continue
    }
    propBoundsCache.set(sockName, fullBounds)
    const baseBounds = cfg.baseMeshFilter ? computeGlbBounds(fp, cfg.baseMeshFilter) ?? fullBounds : fullBounds
    propBaseBoundsCache.set(sockName, baseBounds)

    const gltf = readGlbJson(fp)
    const names = [
      ...(gltf.nodes || []).map((n) => n.name || ''),
      ...(gltf.meshes || []).map((m) => m.name || ''),
      ...(gltf.materials || []).map((m) => m.name || '')
    ].filter(Boolean)

    const forbidden = FORBIDDEN_PROP_SUBMESH_PATTERNS[cfg.file] || []
    for (const pat of forbidden) {
      const hit = names.find((n) => pat.test(n))
      if (hit) {
        submeshIssues.push(`${cfg.file}: forbidden duplicate sub-mesh/material '${hit}' matching ${pat}`)
      }
    }
    if (cfg.file === 'interior/prop-gramophone.glb' && !names.includes('turntable')) {
      submeshIssues.push(`${cfg.file}: missing required animated node 'turntable'`)
    }
  }

  addCheck(
    'Prop GLB geometry & forbidden duplicate sub-mesh scan',
    submeshIssues.length === 0,
    submeshIssues.length === 0
      ? `0 forbidden duplicate sub-meshes across ${Object.keys(SOCKET_TO_PROP_GLB).length} prop GLBs`
      : submeshIssues.join('; ')
  )
  violations.push(...submeshIssues)

  // 2. Verify required Blender socket_* Empty nodes & zero duplicate IDs in all 4 coach GLBs + modular interiors
  const socketPresenceIssues = []
  let totalCoachSockets = 0
  let totalModuleSockets = 0
  const coachParsed = new Map()

  for (const [relPath, reqSockets] of Object.entries(REQUIRED_COACH_SOCKETS)) {
    const fp = join(modelsDir, relPath)
    if (!existsSync(fp)) {
      socketPresenceIssues.push(`Missing coach GLB: ${relPath}`)
      continue
    }
    const gltf = readGlbJson(fp)
    const hasContainer = (gltf.nodes || []).some((n) => n.name === 'interior_sockets')
    if (!hasContainer) {
      socketPresenceIssues.push(`${relPath}: missing 'interior_sockets' Empty group`)
    }
    const { sockets, duplicates } = extractSocketNodes(gltf)
    totalCoachSockets += sockets.length
    coachParsed.set(relPath, sockets)
    const present = new Set(sockets.map((s) => s.name))
    const missing = reqSockets.filter((r) => !present.has(r))
    if (missing.length > 0) {
      socketPresenceIssues.push(`${relPath}: missing sockets [${missing.join(', ')}]`)
    }
    if (duplicates.length > 0) {
      socketPresenceIssues.push(`${relPath}: duplicate socket IDs [${duplicates.join(', ')}]`)
    }
  }

  for (const [relPath, reqSockets] of Object.entries(REQUIRED_MODULE_SOCKETS)) {
    const fp = join(modelsDir, relPath)
    if (!existsSync(fp)) {
      socketPresenceIssues.push(`Missing module GLB: ${relPath}`)
      continue
    }
    const gltf = readGlbJson(fp)
    const { sockets, duplicates } = extractSocketNodes(gltf)
    totalModuleSockets += sockets.length
    const present = new Set(sockets.map((s) => s.name))
    const missing = reqSockets.filter((r) => !present.has(r))
    if (missing.length > 0) {
      socketPresenceIssues.push(`${relPath}: missing sockets [${missing.join(', ')}]`)
    }
    if (duplicates.length > 0) {
      socketPresenceIssues.push(`${relPath}: duplicate socket IDs [${duplicates.join(', ')}]`)
    }
  }

  addCheck(
    'Blender socket_* Empty contract & duplicate-ID check',
    socketPresenceIssues.length === 0,
    socketPresenceIssues.length === 0
      ? `All 4 coach GLBs (${totalCoachSockets} sockets) + 6 interior module GLBs (${totalModuleSockets} sockets) verified with 0 duplicates`
      : socketPresenceIssues.join('; ')
  )
  violations.push(...socketPresenceIssues)

  // 3. Real GLB geometry contact (`-20 mm <= minY - topY <= +5 mm`) & horizontal surface footprint audit
  const contactIssues = []
  let checkedMounts = 0

  for (const [relPath, sockets] of coachParsed.entries()) {
    for (const sock of sockets) {
      if (sock.name === 'socket_corridor_curtain') {
        // Verify corridor curtain rails stay strictly on corridor partition (never perpendicular across beds!)
        if (relPath === 'train/coach-sleeper.glb' && sock.pos[0] <= 0.45) {
          contactIssues.push(`${relPath} ${sock.name}: corridor rail x=${sock.pos[0].toFixed(3)} must be > 0.45`)
        }
        if (relPath === 'train/coach-deluxe.glb' && sock.pos[0] >= -0.48) {
          contactIssues.push(`${relPath} ${sock.name}: corridor rail x=${sock.pos[0].toFixed(3)} must be < -0.48`)
        }
        continue
      }

      const cfg = SOCKET_TO_PROP_GLB[sock.name]
      if (!cfg) continue
      const bounds = propBoundsCache.get(sock.name)
      const baseBounds = propBaseBoundsCache.get(sock.name)
      const sb = sock.extras?.surfaceBounds
      if (!bounds || !baseBounds || !Array.isArray(sb) || sb.length !== 5) {
        contactIssues.push(`${relPath} ${sock.name}: missing surfaceBounds metadata or prop geometry bounds`)
        continue
      }
      const [sMinX, sMaxX, sMinZ, sMaxZ, topY] = sb
      checkedMounts++

      // Verify Car 04 speaker is mounted on the dedicated curved alcove shelf (never perched on a bed cushion!)
      if (relPath === 'train/coach-sleeper.glb' && sock.name === 'socket_speaker') {
        if (sock.extras?.hostSurface !== 'Car04_HeroAlcoveShelf' || sock.pos[1] < 1.65) {
          contactIssues.push(
            `${relPath} ${sock.name}: speaker must sit on Car04_HeroAlcoveShelf (got ${sock.extras?.hostSurface}, y=${sock.pos[1].toFixed(3)})`
          )
        }
      }

      if (cfg.draped) {
        const deltaY = sock.pos[1] - topY
        if (deltaY > MAX_FLOAT_M) {
          contactIssues.push(`${relPath} ${sock.name}: draped throw floats +${(deltaY * 1000).toFixed(1)}mm above ${sock.extras?.hostSurface}`)
        } else if (deltaY < -MAX_PENETRATION_M) {
          contactIssues.push(`${relPath} ${sock.name}: draped throw penetrates ${(Math.abs(deltaY) * 1000).toFixed(1)}mm below ${sock.extras?.hostSurface}`)
        }
        if (sock.pos[0] < sMinX || sock.pos[0] > sMaxX || sock.pos[2] < sMinZ || sock.pos[2] > sMaxZ) {
          contactIssues.push(`${relPath} ${sock.name}: draped throw anchor (${sock.pos[0].toFixed(2)}, ${sock.pos[2].toFixed(2)}) outside ${sock.extras?.hostSurface}`)
        }
      } else {
        const worldMinY = sock.pos[1] + bounds.minY * sock.scale
        const deltaY = worldMinY - topY
        if (deltaY > MAX_FLOAT_M) {
          contactIssues.push(
            `${relPath} ${sock.name}: prop minY floats +${(deltaY * 1000).toFixed(1)}mm (> 5mm) above ${sock.extras?.hostSurface}`
          )
        } else if (deltaY < -MAX_PENETRATION_M) {
          contactIssues.push(
            `${relPath} ${sock.name}: prop minY penetrates ${(Math.abs(deltaY) * 1000).toFixed(1)}mm (> 20mm) below ${sock.extras?.hostSurface}`
          )
        }
        const fpBox = transformHorizontalBounds(baseBounds, sock.pos, sock.rotY, sock.scale)
        if (fpBox.minX < sMinX - FOOTPRINT_TOL_M || fpBox.maxX > sMaxX + FOOTPRINT_TOL_M) {
          contactIssues.push(
            `${relPath} ${sock.name}: X footprint [${fpBox.minX.toFixed(3)}, ${fpBox.maxX.toFixed(3)}] exceeds ${sock.extras?.hostSurface} [${sMinX}, ${sMaxX}]`
          )
        }
        if (fpBox.minZ < sMinZ - FOOTPRINT_TOL_M || fpBox.maxZ > sMaxZ + FOOTPRINT_TOL_M) {
          contactIssues.push(
            `${relPath} ${sock.name}: Z footprint [${fpBox.minZ.toFixed(3)}, ${fpBox.maxZ.toFixed(3)}] exceeds ${sock.extras?.hostSurface} [${sMinZ}, ${sMaxZ}]`
          )
        }
      }
    }
  }

  addCheck(
    'GLB prop ground-contact (-20mm..+5mm) & host surface footprint audit',
    contactIssues.length === 0,
    contactIssues.length === 0
      ? `${checkedMounts} mounted props across all 4 carriages verified flush inside host surface bounds`
      : contactIssues.join('; ')
  )
  violations.push(...contactIssues)

  return {
    ok: checks.every((c) => c.ok),
    checks,
    violations,
    metrics: {
      totalCoachSockets,
      totalModuleSockets,
      checkedMounts
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = evaluateInteriors(process.cwd())
  console.log('\nChill Window 2.0 Static GLB Interior Socket & Contact Gate')
  console.log('==========================================================')
  for (const check of report.checks) {
    console.log(`[${check.ok ? 'PASS' : 'FAIL'}] ${check.name}: ${check.detail}`)
  }
  console.log('')
  if (!report.ok) {
    console.error('Interior GLB gate FAILED.')
    process.exit(1)
  }
  console.log('All static GLB interior socket & ground-contact checks PASSED.')
}
