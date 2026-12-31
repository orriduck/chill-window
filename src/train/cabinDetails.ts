import * as THREE from 'three/webgpu'
import { abs, cameraPosition, color, float, mix, normalWorld, positionWorld, reflect, smoothstep } from 'three/tsl'
import { applyCabinCeilingFill, type TrainMaterialPalette } from './TrainMaterials'

const SHELL_TO_INTERIOR_Y = -1.08
const RACK_SLAT_TOP_Y = 2.952 + SHELL_TO_INTERIOR_Y
const RACK_CENTER_ABS_X = 1.185
const RACK_SEAT_NUM_FACE_ABS_X = 0.9815
const RACK_SEAT_NUM_Y = 2.93 + SHELL_TO_INTERIOR_Y
const PARTITION_Z = 7.74
const PARTITION_SLIDE_TOP_BOTTOM_Y = 2.963 + SHELL_TO_INTERIOR_Y
const PIER_FACE_ABS_X = 1.3665

const kettleSteelMaterials = new WeakMap<TrainMaterialPalette, THREE.MeshStandardNodeMaterial>()

function getKettleSteel(palette: TrainMaterialPalette): THREE.MeshStandardNodeMaterial {
  let mat = kettleSteelMaterials.get(palette)
  if (!mat) {
    mat = new THREE.MeshStandardNodeMaterial({
      color: '#6c7177',
      normalMap: palette.brass.normalMap,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughness: 0.24,
      metalness: 0.9
    })
    mat.name = 'KettleSteel'
    const viewDir = positionWorld.sub(cameraPosition).normalize()
    const refl = reflect(viewDir, normalWorld)
    const ceilingBand = smoothstep(float(0.05), float(0.55), refl.y)
    const windowBand = smoothstep(float(0.35), float(0.9), abs(refl.x)).mul(float(1.0).sub(ceilingBand)).mul(0.55)
    const floorDark = smoothstep(float(-0.1), float(-0.6), refl.y)
    const strength = mix(palette.shared.uInteriorGlow.mul(0.4), float(0.9), palette.shared.uDaylight.clamp(0.0, 1.0))
    mat.emissiveNode = mix(color('#5a5e63'), color('#e6e3dc'), ceilingBand.add(windowBand).clamp(0.0, 1.0))
      .mul(float(1.0).sub(floorDark.mul(0.75)))
      .mul(strength)
      .mul(0.62)
    kettleSteelMaterials.set(palette, mat)
  }
  return mat
}

/** Drops the GLB stoneware carafe (body, spout, lid, handle) so the kettle can take its place. */
export function removeTeaServiceCarafe(teaGroup: THREE.Object3D): void {
  teaGroup.updateMatrixWorld(true)
  const inv = teaGroup.matrixWorld.clone().invert()
  const stale: THREE.Object3D[] = []
  const rel = new THREE.Matrix4()
  const v = new THREE.Vector3()
  teaGroup.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (/stoneware/i.test(o.name)) {
      stale.push(o)
      return
    }
    if (!/matte_slate|theme_brass/i.test(o.name)) return
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    rel.multiplyMatrices(inv, o.matrixWorld)
    const pos = src.getAttribute('position')
    const keep: number[] = []
    for (let t = 0; t < pos.count; t += 3) {
      let y = 0
      for (let k = 0; k < 3; k++) y += v.fromBufferAttribute(pos, t + k).applyMatrix4(rel).y
      if (y / 3 < 0.02) keep.push(t)
    }
    const out = new THREE.BufferGeometry()
    for (const name of Object.keys(src.attributes)) {
      const a = src.getAttribute(name)
      const arr = new Float32Array(keep.length * 3 * a.itemSize)
      keep.forEach((t, i) => {
        for (let k = 0; k < 3; k++) for (let c = 0; c < a.itemSize; c++) arr[(i * 3 + k) * a.itemSize + c] = a.getComponent(t + k, c)
      })
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize))
    }
    src.dispose()
    o.geometry = out
  })
  for (const o of stale) o.parent?.remove(o)
}

/** Electric kettle on a power base: brushed steel body, black handle, lid knob, base and water gauge. */
export function buildTableKettle(palette: TrainMaterialPalette): THREE.Group {
  const kettle = new THREE.Group()
  kettle.name = 'TableKettle'
  const steel = getKettleSteel(palette)
  const black = palette.matteSlate

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.016, 28), black)
  base.position.y = 0.008
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.016),
        new THREE.Vector2(0.074, 0.016),
        new THREE.Vector2(0.078, 0.024),
        new THREE.Vector2(0.077, 0.07),
        new THREE.Vector2(0.071, 0.15),
        new THREE.Vector2(0.063, 0.198),
        new THREE.Vector2(0.06, 0.204),
        new THREE.Vector2(0.0, 0.204)
      ],
      32
    ),
    steel
  )
  const footBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0785, 0.0785, 0.012, 32, 1, true), black)
  footBand.position.y = 0.024
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.26), black)
  lid.scale.y = 0.55
  lid.position.y = 0.187
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.016, 14), steel)
  knob.position.y = 0.222

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.062, 16, 1, true), steel)
  spout.position.set(-0.074, 0.178, 0)
  spout.rotation.z = 0.72
  const spoutLip = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0028, 6, 16), steel)
  spoutLip.position.set(-0.097, 0.2, 0)
  spoutLip.rotation.set(Math.PI / 2, 0.72, 0)

  const handlePath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.062, 0.19, 0),
    new THREE.Vector3(0.112, 0.18, 0),
    new THREE.Vector3(0.122, 0.11, 0),
    new THREE.Vector3(0.11, 0.05, 0),
    new THREE.Vector3(0.074, 0.04, 0)
  ])
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handlePath, 24, 0.011, 10, false), black)
  const switchRocker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, 0.018), black)
  switchRocker.position.set(0.084, 0.034, 0)
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.1, 0.016), black)
  gauge.position.set(0.0, 0.1, 0.074)
  gauge.rotation.x = -0.07

  kettle.add(base, body, footBand, lid, knob, spout, spoutLip, handle, switchRocker, gauge)
  return kettle
}

const luggageMaterials = new WeakMap<TrainMaterialPalette, { fabric: THREE.MeshStandardNodeMaterial; shell: THREE.MeshStandardNodeMaterial }>()

function getLuggageMaterials(palette: TrainMaterialPalette) {
  let mats = luggageMaterials.get(palette)
  if (!mats) {
    const fabric = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      normalMap: palette.matteSlate.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.86,
      metalness: 0.0
    })
    fabric.name = 'LuggageFabric'
    const shell = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      normalMap: palette.walnut.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.34,
      metalness: 0.12
    })
    shell.name = 'LuggageShell'
    applyCabinCeilingFill(fabric, palette.shared)
    applyCabinCeilingFill(shell, palette.shared)
    mats = { fabric, shell }
    luggageMaterials.set(palette, mats)
  }
  return mats
}

function tint(source: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const geom = source.index ? source.toNonIndexed() : source
  if (geom !== source) source.dispose()
  geom.clearGroups()
  const c = new THREE.Color(hex)
  const n = geom.getAttribute('position').count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  geom.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geom
}

function roundedBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const b = r * 0.5
  const iw = w / 2 - b
  const ih = h / 2 - b
  const ir = Math.max(0.001, r - b)
  const shape = new THREE.Shape()
  shape.moveTo(-iw + ir, -ih)
  shape.lineTo(iw - ir, -ih)
  shape.quadraticCurveTo(iw, -ih, iw, -ih + ir)
  shape.lineTo(iw, ih - ir)
  shape.quadraticCurveTo(iw, ih, iw - ir, ih)
  shape.lineTo(-iw + ir, ih)
  shape.quadraticCurveTo(-iw, ih, -iw, ih - ir)
  shape.lineTo(-iw, -ih + ir)
  shape.quadraticCurveTo(-iw, -ih, -iw + ir, -ih)
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: d - r,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 2,
    curveSegments: 3
  })
  g.translate(0, 0, -(d - r) / 2)
  g.computeVertexNormals()
  return g
}

type LuggageItem = 'suitcase' | 'duffel' | 'backpack' | 'coat'

const LUGGAGE_LAYOUT: { side: 1 | -1; z: number; item: LuggageItem; hex: string; yaw: number }[] = [
  { side: 1, z: 1.55, item: 'duffel', hex: '#3d4a3a', yaw: 0.04 },
  { side: 1, z: 3.0, item: 'suitcase', hex: '#8e9aa4', yaw: -0.03 },
  { side: 1, z: 4.9, item: 'coat', hex: '#6d5a48', yaw: 0.06 },
  { side: 1, z: 6.0, item: 'backpack', hex: '#22324a', yaw: -0.12 },
  { side: -1, z: 0.9, item: 'backpack', hex: '#7a2a2a', yaw: 0.15 },
  { side: -1, z: 2.5, item: 'suitcase', hex: '#2c5560', yaw: 0.02 },
  { side: -1, z: 3.6, item: 'coat', hex: '#2b2f36', yaw: -0.05 },
  { side: -1, z: 5.2, item: 'duffel', hex: '#1f2530', yaw: -0.03 },
  { side: -1, z: -1.4, item: 'suitcase', hex: '#b7b1a5', yaw: 0.03 },
  { side: 1, z: -2.6, item: 'backpack', hex: '#4a4f57', yaw: 0.1 }
]

/** A few bags, cases and folded coats resting on the overhead racks, merged into two draw calls by the caller. */
export function buildRackLuggage(palette: TrainMaterialPalette): THREE.Group {
  const { fabric, shell } = getLuggageMaterials(palette)
  const group = new THREE.Group()
  group.name = 'RackLuggage'
  const strapHex = '#15181c'
  for (const spec of LUGGAGE_LAYOUT) {
    const item = new THREE.Group()
    item.position.set(spec.side * RACK_CENTER_ABS_X, RACK_SLAT_TOP_Y, spec.z)
    item.rotation.y = spec.yaw
    if (spec.item === 'suitcase') {
      const body = new THREE.Mesh(tint(roundedBox(0.3, 0.17, 0.54, 0.03), spec.hex), shell)
      body.position.y = 0.085
      const ribs = new THREE.Group()
      for (const dz of [-0.13, 0, 0.13]) {
        const rib = new THREE.Mesh(tint(new THREE.BoxGeometry(0.302, 0.012, 0.018), spec.hex), shell)
        rib.position.set(0, 0.171, dz)
        ribs.add(rib)
      }
      const zip = new THREE.Mesh(tint(new THREE.BoxGeometry(0.31, 0.012, 0.55), strapHex), fabric)
      zip.position.y = 0.085
      const handle = new THREE.Mesh(tint(new THREE.BoxGeometry(0.09, 0.016, 0.02), strapHex), fabric)
      handle.position.set(0, 0.085, 0.282)
      item.add(body, ribs, zip, handle)
    } else if (spec.item === 'duffel') {
      const body = new THREE.Mesh(tint(new THREE.CapsuleGeometry(0.085, 0.38, 4, 14), spec.hex), fabric)
      body.rotation.x = Math.PI / 2
      body.scale.set(1.25, 1.0, 1.0)
      body.position.y = 0.083
      const strap = new THREE.Mesh(tint(new THREE.TorusGeometry(0.1, 0.008, 6, 20, Math.PI), strapHex), fabric)
      strap.position.set(0, 0.15, 0)
      strap.rotation.y = Math.PI / 2
      strap.scale.set(1.0, 0.35, 1.0)
      const endA = new THREE.Mesh(tint(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14), strapHex), fabric)
      endA.rotation.x = Math.PI / 2
      endA.position.set(0, 0.083, 0.276)
      item.add(body, strap, endA)
    } else if (spec.item === 'backpack') {
      const body = new THREE.Mesh(tint(roundedBox(0.28, 0.14, 0.38, 0.05), spec.hex), fabric)
      body.position.y = 0.07
      const pocket = new THREE.Mesh(tint(roundedBox(0.2, 0.05, 0.18, 0.025), spec.hex), fabric)
      pocket.position.set(0, 0.155, -0.06)
      const top = new THREE.Mesh(tint(new THREE.TorusGeometry(0.035, 0.007, 6, 14, Math.PI), strapHex), fabric)
      top.position.set(0, 0.07, 0.19)
      top.rotation.y = Math.PI / 2
      item.add(body, pocket, top)
    } else {
      const coat = new THREE.Mesh(tint(roundedBox(0.3, 0.05, 0.46, 0.022), spec.hex), fabric)
      coat.position.y = 0.025
      const fold = new THREE.Mesh(tint(roundedBox(0.28, 0.035, 0.2, 0.017), spec.hex), fabric)
      fold.position.set(0.0, 0.065, -0.1)
      fold.rotation.z = 0.05
      item.add(coat, fold)
    }
    group.add(item)
  }
  return group
}

interface SignCell {
  u0: number
  v0: number
  u1: number
  v1: number
}

const ATLAS_W = 1024
const ATLAS_H = 256

function drawSignAtlas(seatLabels: string[]): { canvas: HTMLCanvasElement; cells: SignCell[]; exit: SignCell; noSmoking: SignCell } | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = ATLAS_W
  canvas.height = ATLAS_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const font = 'system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'
  const cell = (x: number, y: number, w: number, h: number): SignCell => ({
    u0: x / ATLAS_W,
    v0: 1 - (y + h) / ATLAS_H,
    u1: (x + w) / ATLAS_W,
    v1: 1 - y / ATLAS_H
  })

  const cells: SignCell[] = []
  const cw = 256
  const ch = 40
  seatLabels.forEach((label, i) => {
    const x = (i % 4) * cw
    const y = Math.floor(i / 4) * ch
    ctx.fillStyle = '#1b1d20'
    ctx.fillRect(x, y, cw, ch)
    ctx.fillStyle = '#f2f2ee'
    ctx.font = `600 28px ${font}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(label, x + cw / 2, y + ch / 2 + 1)
    cells.push(cell(x + 2, y + 2, cw - 4, ch - 4))
  })

  const ex = 0
  const ey = 164
  ctx.fillStyle = '#0a8a4a'
  ctx.fillRect(ex, ey, 256, 88)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(ex + 8, ey + 8, 72, 72)
  ctx.fillStyle = '#0a8a4a'
  ctx.fillRect(ex + 16, ey + 14, 40, 60)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(ex + 44, ey + 24, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(ex + 42, ey + 32)
  ctx.lineTo(ex + 36, ey + 52)
  ctx.lineTo(ex + 46, ey + 64)
  ctx.moveTo(ex + 36, ey + 52)
  ctx.lineTo(ex + 26, ey + 66)
  ctx.moveTo(ex + 28, ey + 40)
  ctx.lineTo(ex + 40, ey + 36)
  ctx.lineTo(ex + 50, ey + 44)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(ex + 100, ey + 44)
  ctx.lineTo(ex + 160, ey + 44)
  ctx.moveTo(ex + 144, ey + 30)
  ctx.lineTo(ex + 162, ey + 44)
  ctx.lineTo(ex + 144, ey + 58)
  ctx.stroke()
  ctx.font = `700 30px ${font}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('EXIT', ex + 172, ey + 45)
  const exit = cell(ex, ey, 256, 88)

  const nx = 272
  const ny = 160
  ctx.fillStyle = '#f4f4f0'
  ctx.fillRect(nx, ny, 96, 96)
  ctx.fillStyle = '#2a2c30'
  ctx.fillRect(nx + 22, ny + 52, 46, 9)
  ctx.fillStyle = '#c8c2b4'
  ctx.fillRect(nx + 60, ny + 52, 8, 9)
  ctx.strokeStyle = '#2a2c30'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(nx + 72, ny + 48)
  ctx.bezierCurveTo(nx + 78, ny + 40, nx + 70, ny + 34, nx + 76, ny + 26)
  ctx.stroke()
  ctx.strokeStyle = '#d0101e'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.arc(nx + 48, ny + 48, 38, 0, Math.PI * 2)
  ctx.moveTo(nx + 21, ny + 21)
  ctx.lineTo(nx + 75, ny + 75)
  ctx.stroke()
  const noSmoking = cell(nx, ny, 96, 96)

  return { canvas, cells, exit, noSmoking }
}

function signQuad(w: number, h: number, c: SignCell, radius = 0): THREE.BufferGeometry {
  let g: THREE.BufferGeometry
  if (radius > 0) {
    const shape = new THREE.Shape()
    const x = w / 2, y = h / 2, r = radius
    shape.moveTo(-x + r, -y)
    shape.lineTo(x - r, -y)
    shape.quadraticCurveTo(x, -y, x, -y + r)
    shape.lineTo(x, y - r)
    shape.quadraticCurveTo(x, y, x - r, y)
    shape.lineTo(-x + r, y)
    shape.quadraticCurveTo(-x, y, -x, y - r)
    shape.lineTo(-x, -y + r)
    shape.quadraticCurveTo(-x, -y, -x + r, -y)
    g = new THREE.ShapeGeometry(shape, 4)
    const pos = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + .5, pos.getY(i) / h + .5)
  } else {
    g = new THREE.PlaneGeometry(w, h)
  }
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, THREE.MathUtils.lerp(c.u0, c.u1, uv.getX(i)), THREE.MathUtils.lerp(c.v0, c.v1, uv.getY(i)))
  }
  return g
}

/** Seat-number strips on the rack fascia, exit pictograms over both end doors and no-smoking stickers on the piers. */
export function buildCabinSigns(palette: TrainMaterialPalette, bayCenters: readonly number[]): THREE.Group | null {
  const labels: string[] = []
  for (let i = 0; i < bayCenters.length; i++) {
    labels.push(`${11 + i * 2}  ${12 + i * 2}`)
    labels.push(`${31 + i * 4}  ${32 + i * 4}  ${33 + i * 4}  ${34 + i * 4}`)
  }
  const atlas = drawSignAtlas(labels)
  if (!atlas) return null
  const tex = new THREE.CanvasTexture(atlas.canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  const mat = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.68, metalness: 0.0 })
  mat.name = 'CabinSignage'
  applyCabinCeilingFill(mat, palette.shared)

  const group = new THREE.Group()
  group.name = 'CabinSignage'
  bayCenters.forEach((bz, i) => {
    for (const side of [1, -1] as const) {
      const strip = new THREE.Mesh(signQuad(0.17, 0.024, atlas.cells[i * 2 + (side > 0 ? 0 : 1)]), mat)
      strip.position.set(side * RACK_SEAT_NUM_FACE_ABS_X, RACK_SEAT_NUM_Y, bz)
      strip.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      group.add(strip)
    }
  })
  for (const zDir of [1, -1] as const) {
    const exit = new THREE.Mesh(signQuad(0.3, 0.103, atlas.exit), mat)
    exit.position.set(0.18, PARTITION_SLIDE_TOP_BOTTOM_Y - 0.056, zDir * (PARTITION_Z - 0.0175))
    exit.rotation.y = zDir > 0 ? Math.PI : 0
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.11, 0.012), palette.matteSlate)
    backing.position.set(0.18, PARTITION_SLIDE_TOP_BOTTOM_Y - 0.056, zDir * (PARTITION_Z - 0.0105))
    group.add(exit, backing)
  }
  for (const side of [1, -1] as const) {
    for (const pz of [-3.3, -1.1, 1.1, 3.3]) {
      const backing = new THREE.Mesh(roundedBox(.071, .071, .0018, .0012), palette.bistroTableWhite)
      backing.name = 'no_smoking_plaque_edge'
      backing.position.set(side * (PIER_FACE_ABS_X - .0009), 1.34, pz)
      backing.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      const sticker = new THREE.Mesh(signQuad(0.07, 0.07, atlas.noSmoking, .003), mat)
      sticker.position.set(side * (PIER_FACE_ABS_X - .0019), 1.34, pz)
      sticker.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
      group.add(backing, sticker)
    }
  }
  return group
}
