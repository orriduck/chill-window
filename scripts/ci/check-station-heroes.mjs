#!/usr/bin/env node
/**
 * Chill Window 2.0 — Static Station Hero GLB CI Gate (`check-station-heroes.mjs`)
 *
 * Pure-Node validation of all station heroes and the Boston NEC corridor (zero browser dependency).
 * Wired into `npm run check:budgets` and runnable standalone via `npm run check:station-heroes`.
 *
 * Checks:
 *   1. Valid GLB v2 with `EXT_meshopt_compression` + `KHR_mesh_quantization` and 0 embedded images.
 *   2. Required `socket_*` Empties present (`socket_sign_0`, `socket_clock_0`, `socket_canopy_light_0`,
 *      `socket_traveler_0..3`) and `<= 2` canopy lights (matching the permanent 2-PointLight pool).
 *   3. Exact decoded triangle check against Track 1 (`x in [-1.62, +1.62]`) and Track 2
 *      (`x in [-5.82, -2.58]`) kinematic swept envelope (`y in [0.05, 5.80]`, `z in [-300, terminusEndZ - 0.5]`).
 *      Boston uses the actual banked track 4 spline with the same width and height limits.
 *   4. Platform furniture meshes (`/bench|shelter|kiosk|totem|furniture/i`) rest within
 *      `[-20 mm, +5 mm]` of `PLATFORM_TOP_Y = 0.96 m`.
 *   5. Headhouse/plinth masonry plunges `<= -1.0 m` below railhead `y = 0`.
 *   6. Raw/gzip size & draw-call caps (`<= 400 KB` raw, `<= 160 KB` gzip, `<= 12` draw calls).
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { bostonSweep } from './boston-clearance.mjs'
import { MeshoptDecoder } from 'meshoptimizer'

export const STATION_HERO_LIMITS = {
  maxRawBytes: 400 * 1024,
  maxGzipBytes: 160 * 1024,
  maxDrawCalls: 12,
  platformTopY: 0.96,
  maxFloatM: 0.005,
  maxPenetrationM: 0.020,
  minPlinthPlungeY: -1.0
}

const REQUIRED_SOCKETS = [
  'socket_sign_0',
  'socket_clock_0',
  'socket_canopy_light_0',
  'socket_traveler_0',
  'socket_traveler_1',
  'socket_traveler_2',
  'socket_traveler_3'
]

function triOverlapsAabb(ax, ay, az, bx, by, bz, cx, cy, cz, box) {
  const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx)
  if (maxX < box.x0 || minX > box.x1) return false
  const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy)
  if (maxY < box.y0 || minY > box.y1) return false
  const minZ = Math.min(az, bz, cz), maxZ = Math.max(az, bz, cz)
  if (maxZ < box.z0 || minZ > box.z1) return false
  return true
}

function applyMat4(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ]
}

export async function evaluateStationHeroes(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const stationsDir = join(root, 'public/stations')
  const archDir = join(root, 'docs/landscape/stations/arch')
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })

  const heroFiles = existsSync(stationsDir)
    ? readdirSync(stationsDir)
        .filter((f) => f.endsWith('.hero.glb'))
        .sort()
    : []

  const boston = existsSync(join(stationsDir, 'boston-south.json'))
  const sweep = boston ? await bostonSweep(root) : null
  if (boston) {
    add('Unique Boston terminal', !heroFiles.includes('boston-south.hero.glb'), 'Boston station and approach must use only the NEC pack')
    heroFiles.push('boston-terminal.glb', 'boston-corridor.glb')
  }

  if (heroFiles.length === 0) {
    add('Station hero GLBs present', true, '0 station hero GLBs authored')
    return { ok: true, checks }
  }

  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

  const headerBad = []
  const socketBad = []
  const clearanceBad = []
  const contactBad = []
  const budgetBad = []
  const summary = []

  for (const file of heroFiles) {
    const id = file.replace(/\.hero\.glb$/, '')
    const corridor = file === 'boston-corridor.glb'
    const nec = corridor || file === 'boston-terminal.glb'
    const full = join(nec ? join(root, 'src/world/boston') : stationsDir, file)
    if (!existsSync(full)) {
      headerBad.push(`${id}: missing GLB`)
      continue
    }
    const buf = readFileSync(full)
    if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
      headerBad.push(`${id}: invalid GLB v2 header`)
      continue
    }
    const jsonLen = buf.readUInt32LE(12)
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
    const used = new Set(gltf.extensionsUsed ?? [])
    const req = new Set(gltf.extensionsRequired ?? [])
    if (!used.has('EXT_meshopt_compression') || !req.has('EXT_meshopt_compression')) {
      headerBad.push(`${id}: missing EXT_meshopt_compression`)
    }
    if (!used.has('KHR_mesh_quantization')) {
      headerBad.push(`${id}: missing KHR_mesh_quantization`)
    }
    if ((gltf.images?.length ?? 0) > 0) {
      headerBad.push(`${id}: contains ${gltf.images.length} embedded images (must be 0)`)
    }

    const gz = gzipSync(buf, { level: 6 }).length
    const archPath = join(archDir, `${id}.arch.json`)
    const arch = existsSync(archPath) ? JSON.parse(readFileSync(archPath, 'utf8')) : null
    const terminusEndZ = typeof arch?.terminusEndZM === 'number' ? arch.terminusEndZM : 300
    const track2X = arch?.platformSideInGame === -1 ? -8.76 : -4.20

    const envelopes = [
      { label: 'Track 1', x0: -1.62, x1: 1.62, y0: 0.05, y1: 5.80, z0: -300, z1: terminusEndZ - 0.5 },
      { label: 'Track 2', x0: track2X - 1.62, x1: track2X + 1.62, y0: 0.05, y1: 5.80, z0: -300, z1: terminusEndZ - 0.5 }
    ]

    const doc = await io.read(full)
    const nodes = doc.getRoot().listNodes()
    const socketNames = new Set()
    let canopyLightCount = 0
    for (const n of nodes) {
      const name = n.getName() || ''
      if (/^socket_/i.test(name)) {
        socketNames.add(name)
        if (/^socket_canopy_light_/i.test(name)) canopyLightCount++
      }
    }
    const required = corridor ? [] : [...REQUIRED_SOCKETS]
    if (nec && !corridor) {
      for (let i = 1; i <= 13; i++) required.push(`socket_buffer_${i}`)
    }
    if (corridor && socketNames.size) socketBad.push('Unexpected corridor sockets')
    if (corridor) {
      const meshes = nodes.filter(node => node.getMesh()).map(node => node.getName()).sort()
      const expected = ['Frontage_Road', 'NEC_Campus_edge', 'NEC_Lamartine_edge', 'NEC_Snell_screen', 'NEC_Terrace_40']
      if (JSON.stringify(meshes) !== JSON.stringify(expected)) headerBad.push('Boston corridor mesh inventory changed')
    }
    const missingSockets = required.filter((s) => !socketNames.has(s))
    if (missingSockets.length > 0) socketBad.push(`${id}: missing [${missingSockets.join(', ')}]`)
    if (canopyLightCount > 2) socketBad.push(`${id}: ${canopyLightCount} canopy lights > 2 pool cap`)

    let drawCalls = 0
    let furnitureChecked = 0
    let headhouseMinY = Infinity
    let totalTris = 0

    for (const node of nodes) {
      const mesh = node.getMesh()
      if (!mesh) continue
      const m = node.getWorldMatrix()
      let hits = 0, first = Infinity, last = 0, highest = 0
      const label = `${node.getName() || ''} ${mesh.getName() || ''}`
      const isFurniture = /bench|shelter|kiosk|totem|furniture/i.test(label)
      const isHeadhouse = /headhouse|plinth|stone/i.test(label)
      let meshMinY = Infinity

      for (const prim of mesh.listPrimitives()) {
        drawCalls++
        const posAcc = prim.getAttribute('POSITION')
        if (!posAcc) continue
        const vertCount = posAcc.getCount()
        const idx = prim.getIndices()?.getArray()
        const count = idx ? idx.length : vertCount
        totalTris += Math.floor(count / 3)

        const rawV = [0, 0, 0]
        const worldPos = new Float32Array(vertCount * 3)
        for (let vi = 0; vi < vertCount; vi++) {
          posAcc.getElement(vi, rawV)
          const [wx, wy, wz] = applyMat4(m, rawV[0], rawV[1], rawV[2])
          worldPos[vi * 3] = wx
          worldPos[vi * 3 + 1] = wy
          worldPos[vi * 3 + 2] = wz
          if (wy < meshMinY) meshMinY = wy
        }
        for (let k = 0; k + 2 < count; k += 3) {
          const i0 = (idx ? idx[k] : k) * 3
          const i1 = (idx ? idx[k + 1] : k + 1) * 3
          const i2 = (idx ? idx[k + 2] : k + 2) * 3
          const ax = worldPos[i0], ay = worldPos[i0 + 1], az = worldPos[i0 + 2]
          const bx = worldPos[i1], by = worldPos[i1 + 1], bz = worldPos[i1 + 2]
          const cx = worldPos[i2], cy = worldPos[i2 + 1], cz = worldPos[i2 + 2]
          if (nec) {
            const hit = sweep(ax, ay, az, bx, by, bz, cx, cy, cz)
            if (hit) {
              if (process.env.CW_TRACE_CLEARANCE) console.log(node.getName(), k/3, hit, [ax,ay,az,bx,by,bz,cx,cy,cz].map(n => n.toFixed(4)).join(' '))
              hits++
              first = Math.min(first, hit.first)
              last = Math.max(last, hit.last)
              highest = Math.max(highest, hit.height)
            }
            continue
          }
          for (const env of envelopes) {
            if (triOverlapsAabb(ax, ay, az, bx, by, bz, cx, cy, cz, env)) {
              clearanceBad.push(
                `${id}/${node.getName()} intrudes ${env.label} envelope at (${((ax + bx + cx) / 3).toFixed(2)}, ${((ay + by + cy) / 3).toFixed(2)}, ${((az + bz + cz) / 3).toFixed(2)})`
              )
              break
            }
          }
          if (clearanceBad.length >= 6) break
        }
      }

      if (hits) clearanceBad.push(`${id}/${node.getName()} ${hits} triangles in track 4/NEC envelope at ${first.toFixed(2)}–${last.toFixed(2)} m from buffer, up to ${(highest*1000).toFixed(1)} mm`)
      if (isFurniture && Number.isFinite(meshMinY)) {
        furnitureChecked++
        const delta = meshMinY - STATION_HERO_LIMITS.platformTopY
        if (delta > STATION_HERO_LIMITS.maxFloatM) {
          contactBad.push(`${id}/${node.getName()} floats +${(delta * 1000).toFixed(1)}mm above PLATFORM_TOP_Y`)
        } else if (delta < -STATION_HERO_LIMITS.maxPenetrationM) {
          contactBad.push(`${id}/${node.getName()} penetrates ${(Math.abs(delta) * 1000).toFixed(1)}mm below PLATFORM_TOP_Y`)
        }
      }
      if (isHeadhouse && meshMinY < headhouseMinY) headhouseMinY = meshMinY
    }

    if (!corridor && furnitureChecked === 0) contactBad.push(`${id}: no platform furniture mesh found for contact check`)
    if (!corridor && !(headhouseMinY <= STATION_HERO_LIMITS.minPlinthPlungeY)) {
      contactBad.push(`${id}: headhouse plinth minY=${headhouseMinY.toFixed(2)}m must plunge <= ${STATION_HERO_LIMITS.minPlinthPlungeY}m`)
    }
    if (buf.length > STATION_HERO_LIMITS.maxRawBytes || gz > STATION_HERO_LIMITS.maxGzipBytes || drawCalls > STATION_HERO_LIMITS.maxDrawCalls || (corridor && drawCalls !== 5)) {
      budgetBad.push(`${id}: ${(buf.length / 1024).toFixed(1)} KB raw / ${(gz / 1024).toFixed(1)} KB gzip / ${drawCalls} draws`)
    }
    summary.push(`${id} ${(buf.length / 1024).toFixed(1)} KB (${(gz / 1024).toFixed(1)} KB gz, ${totalTris} tris, ${drawCalls} draws)`)
  }

  add('Hero GLB meshopt/quantization & 0 embedded textures', headerBad.length === 0, headerBad.length ? headerBad.join('; ') : `${heroFiles.length - Number(boston)} hero GLB(s)${boston ? ' and one NEC corridor' : ''} valid with 0 embedded images`)
  add('Hero GLB required socket_* Empties & 2-light cap', socketBad.length === 0, socketBad.length ? socketBad.join('; ') : `all ${REQUIRED_SOCKETS.length} required sockets verified`)
  add('Hero GLB kinematic clearance (Track 1/2 or Boston track 4/NEC)', clearanceBad.length === 0, clearanceBad.length ? clearanceBad.slice(0, 4).join('; ') : '0 intruding triangles')
  add('Hero GLB platform contact (0.96m) & headhouse plunge (-1.0m)', contactBad.length === 0, contactBad.length ? contactBad.join('; ') : 'furniture flush within [-20mm, +5mm]; plinth plunges <= -1.0m')
  add('Hero GLB raw/gzip size & draw-call budgets', budgetBad.length === 0, budgetBad.length ? budgetBad.join('; ') : summary.join(', '))

  return { ok: checks.every((c) => c.ok), checks }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = await evaluateStationHeroes(process.cwd())
  console.log('\nChill Window 2.0 Static Station Hero GLB CI Gate')
  console.log('================================================')
  for (const c of report.checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`)
  if (!report.ok) {
    console.error('\nStation hero GLB gate FAILED.')
    process.exit(1)
  }
  console.log('\nAll station hero GLB checks PASSED.')
}
