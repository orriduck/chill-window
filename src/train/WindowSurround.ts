import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { TrainMaterialPalette } from './TrainMaterials'

const REVEAL_DEPTH_M = 0.092
const CORNER_SEGMENTS = 6

interface Ring {
  depth: number
  offset: number
  shade: number
}

const LINER_RINGS: Ring[] = [
  { depth: 0.004, offset: -0.006, shade: 0.58 },
  { depth: 0.022, offset: 0.004, shade: 0.74 },
  { depth: 0.06, offset: 0.016, shade: 0.9 },
  { depth: REVEAL_DEPTH_M - 0.004, offset: 0.026, shade: 1.0 },
  { depth: REVEAL_DEPTH_M + 0.002, offset: 0.038, shade: 1.0 }
]

const GASKET_RINGS: Ring[] = [
  { depth: 0.001, offset: -0.002, shade: 1 },
  { depth: 0.006, offset: -0.005, shade: 1 },
  { depth: 0.009, offset: -0.011, shade: 1 },
  { depth: 0.007, offset: -0.016, shade: 1 },
  { depth: 0.001, offset: -0.019, shade: 1 }
]

function roundedRect(
  cz: number,
  hz: number,
  yTop: number,
  yBot: number,
  off: number,
  rTop: number,
  rBot: number
): Array<[number, number]> {
  const h = hz + off
  const top = yTop + off
  const bot = yBot - Math.min(off, 0.002)
  const rt = Math.max(0.004, rTop + off)
  const rb = Math.max(0.003, rBot + Math.min(off, 0.002))
  const corners: Array<[number, number, number, number]> = [
    [cz + h - rt, top - rt, rt, 0],
    [cz - h + rt, top - rt, rt, 90],
    [cz - h + rb, bot + rb, rb, 180],
    [cz + h - rb, bot + rb, rb, 270]
  ]
  const pts: Array<[number, number]> = []
  for (const [ccz, ccy, r, start] of corners) {
    for (let k = 0; k <= CORNER_SEGMENTS; k++) {
      const a = THREE.MathUtils.degToRad(start + (90 * k) / CORNER_SEGMENTS)
      pts.push([ccz + Math.cos(a) * r, ccy + Math.sin(a) * r])
    }
  }
  return pts
}

function loftAroundPane(pane: THREE.Box3, rings: Ring[], rTop: number, rBot: number, yShift: number): THREE.BufferGeometry {
  const c = pane.getCenter(new THREE.Vector3())
  const side = Math.sign(c.x) || 1
  const paneX = Math.abs(c.x)
  const hz = (pane.max.z - pane.min.z) / 2
  const loops = rings.map((r) => roundedRect(c.z, hz, pane.max.y, pane.min.y, r.offset, rTop, rBot))
  const n = loops[0].length
  const pos: number[] = []
  const col: number[] = []
  const uvs: number[] = []
  rings.forEach((ring, i) => {
    let along = 0
    loops[i].forEach(([z, y], k) => {
      if (k > 0) along += Math.hypot(z - loops[i][k - 1][0], y - loops[i][k - 1][1])
      pos.push(side * (paneX - ring.depth), y + yShift, z)
      col.push(ring.shade, ring.shade, ring.shade)
      uvs.push(along, ring.depth * 4 + i * 0.02)
    })
  })
  const idx: number[] = []
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n
      const a = i * n + k
      const b = i * n + k2
      const d = (i + 1) * n + k
      const e = (i + 1) * n + k2
      if (side > 0) idx.push(a, d, b, b, d, e)
      else idx.push(a, b, d, b, e, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function sillGrille(pane: THREE.Box3, yShift: number): THREE.BufferGeometry {
  const c = pane.getCenter(new THREE.Vector3())
  const side = Math.sign(c.x) || 1
  const width = pane.max.z - pane.min.z - 0.12
  const inner = Math.abs(c.x) - REVEAL_DEPTH_M - 0.016
  const depth = 0.052
  const top = pane.min.y + 0.0122 + yShift
  const pieces: THREE.BufferGeometry[] = []
  const anodizedFaces = (g: THREE.BufferGeometry) => {
    const normals = g.getAttribute('normal')
    const shades = new Float32Array(normals.count * 3)
    for (let i = 0; i < normals.count; i++) {
      // Dark anodized flanks and a bright cut lip remain legible at a grazing eye.
      const shade = .10 + .90 * Math.max(0, normals.getY(i))
      shades.fill(shade, i * 3, i * 3 + 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(shades, 3))
    return g
  }
  const box = (w: number, h: number, length: number, x: number, y: number, z: number) => {
    const indexed = new THREE.BoxGeometry(w, h, length)
    const g = indexed.toNonIndexed()
    indexed.dispose()
    g.translate(x, y, z)
    pieces.push(anodizedFaces(g))
  }
  // Eleven real folded fins, 8 mm high, with open slots over a dark plenum.
  // Two sloping shoulders catch light independently of the recessed channel.
  const pitch = depth / 11
  for (let i = 0; i < 11; i++) {
    const x = side * (inner - (i + 0.5) * pitch)
    const shape = new THREE.Shape()
    shape.moveTo(-0.00085, -0.008)
    shape.lineTo(-0.00085, -0.0006)
    shape.lineTo(-0.00055, 0)
    shape.lineTo(0.00055, 0)
    shape.lineTo(0.00085, -0.0006)
    shape.lineTo(0.00085, -0.008)
    shape.closePath()
    const fin = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 })
    fin.translate(x, top, c.z - width / 2)
    pieces.push(anodizedFaces(fin))
  }
  for (const z of [c.z - width / 2, c.z + width / 2]) {
    box(depth, 0.009, 0.002, side * (inner - depth / 2), top - 0.0045, z)
  }
  const merged = mergeGeometries(pieces)!
  pieces.forEach((g) => g.dispose())
  return merged
}

function sillPlenum(pane: THREE.Box3, yShift: number): THREE.BufferGeometry {
  const c = pane.getCenter(new THREE.Vector3())
  const side = Math.sign(c.x) || 1
  const inner = Math.abs(c.x) - REVEAL_DEPTH_M - 0.016
  // Keep the dark tray above the existing opaque sill, with the fins above it.
  const g = new THREE.BoxGeometry(0.052, 0.001, pane.max.z - pane.min.z - 0.12)
  g.translate(side * (inner - 0.026), pane.min.y + yShift + 0.0027, c.z)
  return g
}

/**
 * Inner window surround for every pane: a rounded reveal liner from the wall face to the glass (darker toward the
 * glass for the contact shade), a rounded rubber gasket bead on the glass edge, and the slotted sill air grille.
 * Four merged meshes for the whole car, including the recessed grille plenum.
 */
export function buildWindowSurrounds(panes: THREE.Box3[], palette: TrainMaterialPalette, yShift: number): THREE.Group {
  const group = new THREE.Group()
  group.name = 'WindowSurrounds'
  const liner = mergeGeometries(panes.map((p) => loftAroundPane(p, LINER_RINGS, 0.07, 0.02, yShift)))
  const gasket = mergeGeometries(panes.map((p) => loftAroundPane(p, GASKET_RINGS, 0.07, 0.02, yShift)))
  const grille = mergeGeometries(panes.map((p) => sillGrille(p, yShift)))
  const plenum = mergeGeometries(panes.map((p) => sillPlenum(p, yShift)))
  const parts: Array<[string, THREE.BufferGeometry | null, THREE.Material]> = [
    ['window_reveal_liner', liner, palette.windowLiner],
    ['window_gasket', gasket, palette.windowGasket],
    ['window_sill_grille', grille, palette.sillGrille],
    ['window_sill_plenum', plenum, palette.sillPlenum]
  ]
  for (const [name, geom, mat] of parts) {
    if (!geom) continue
    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = name
    mesh.castShadow = false
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
