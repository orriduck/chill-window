import * as THREE from 'three/webgpu'

/**
 * Room variants across, room faces down: back wall, side wall, floor, ceiling.
 * Row 0 is v = 0 (the floor end of a wall).
 * Slots 0..4 are residential/office upper-floor rooms (OFFICE_VARIANT = 1).
 * Slots 5..7 are distinct neutral commercial/lobby/storefront interiors (no repeating cloned signage or menu boards).
 */
export const INTERIOR_VARIANTS = 8
export const INTERIOR_UPPER_VARIANTS = 5
export const INTERIOR_SHOP_FIRST = 5
export const INTERIOR_SHOP_VARIANTS = 3
export const INTERIOR_FACES = 4
const CELL = 128
const WIDTH = CELL * INTERIOR_VARIANTS
const HEIGHT = CELL * INTERIOR_FACES

type Rgb = [number, number, number]

const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255]

interface Room {
  kind: 'living' | 'office' | 'study' | 'loft' | 'library' | 'boutique' | 'market' | 'lobby'
  wall: number
  floor: number
  floorKind: 'planks' | 'carpet' | 'tiles'
  ceiling: number
  lamp: number
  back: [number, number, number, number, number][]
  side: [number, number, number, number, number][]
}

const ROOMS: Room[] = [
  {
    // 0: Warm living room: framed art, oak credenza, warm lamp shade, soft curtain edges
    kind: 'living',
    wall: 0xd8c6a6, floor: 0x7a5536, floorKind: 'planks', ceiling: 0xe8e2d4, lamp: 0xfff1cf,
    back: [[0.0, 0.0, 0.09, 1.0, 0xc7bba8], [0.91, 0.0, 1.0, 1.0, 0xc7bba8], [0.12, 0.04, 0.72, 0.3, 0x6b4a3a], [0.14, 0.3, 0.7, 0.36, 0x5a3d30], [0.28, 0.48, 0.58, 0.74, 0x3c5a6e], [0.31, 0.51, 0.55, 0.71, 0x8fa7a0], [0.76, 0.04, 0.9, 0.62, 0x4d3527], [0.78, 0.62, 0.88, 0.76, 0xf2dfc0]],
    side: [[0.42, 0.0, 0.86, 0.8, 0x5e4433], [0.45, 0.2, 0.83, 0.22, 0x3a2a20], [0.45, 0.42, 0.83, 0.44, 0x3a2a20], [0.45, 0.62, 0.83, 0.64, 0x3a2a20], [0.5, 0.44, 0.62, 0.6, 0x8a4638], [0.66, 0.22, 0.78, 0.4, 0x3e5668]]
  },
  {
    // 1: Modern office: desk monitors, acoustic divider, cool ceiling troffers & filing shelves
    kind: 'office',
    wall: 0xe2e4e1, floor: 0x5b616a, floorKind: 'carpet', ceiling: 0xf0f0ec, lamp: 0xf4f8ff,
    back: [[0.05, 0.22, 0.95, 0.26, 0xc9c2b5], [0.15, 0.26, 0.34, 0.42, 0x1e2226], [0.17, 0.28, 0.32, 0.4, 0x3e5e7a], [0.58, 0.26, 0.78, 0.42, 0x1e2226], [0.6, 0.28, 0.76, 0.4, 0x466375], [0.08, 0.0, 0.1, 0.22, 0x8a8f94], [0.9, 0.0, 0.92, 0.22, 0x8a8f94], [0.0, 0.55, 1.0, 0.57, 0xc6cacc], [0.38, 0.58, 0.64, 0.82, 0xd4dbe0]],
    side: [[0.18, 0.0, 0.9, 0.42, 0x9aa3ab], [0.18, 0.42, 0.9, 0.44, 0x6f777e], [0.58, 0.5, 0.82, 0.82, 0x2f6b8a], [0.24, 0.5, 0.5, 0.78, 0xc8cfd4]]
  },
  {
    // 2: Residential apartment / brownstone study: soft drapes, sofa, indoor plant, warm artwork
    kind: 'study',
    wall: 0xb8c5c8, floor: 0x9a7b58, floorKind: 'planks', ceiling: 0xebe8e0, lamp: 0xffe9c4,
    back: [[0.0, 0.0, 0.08, 1.0, 0xe4dfd3], [0.92, 0.0, 1.0, 1.0, 0xe4dfd3], [0.1, 0.04, 0.62, 0.24, 0xe8e2d6], [0.1, 0.24, 0.18, 0.42, 0x7a6450], [0.7, 0.04, 0.86, 0.3, 0x6e5a48], [0.74, 0.3, 0.83, 0.54, 0x4d6b3a], [0.22, 0.5, 0.52, 0.72, 0xc89a5a], [0.25, 0.53, 0.49, 0.69, 0x9e5940]],
    side: [[0.3, 0.0, 0.7, 0.85, 0xe9e4da], [0.495, 0.0, 0.505, 0.85, 0x9a948a], [0.76, 0.0, 0.92, 0.52, 0x6a5543]]
  },
  {
    // 3: Warm putty loft studio: floating timber shelves, low sofa, muted abstract print
    kind: 'loft',
    wall: 0xcbc0b2, floor: 0x69503d, floorKind: 'planks', ceiling: 0xe6e0d6, lamp: 0xfff0d4,
    back: [[0.14, 0.04, 0.76, 0.26, 0x4c4a47], [0.16, 0.26, 0.26, 0.38, 0x5c5854], [0.64, 0.26, 0.74, 0.38, 0x5c5854], [0.18, 0.56, 0.82, 0.59, 0x6b4e38], [0.24, 0.59, 0.33, 0.72, 0x8e928d], [0.42, 0.59, 0.58, 0.76, 0xb8afa2], [0.66, 0.59, 0.76, 0.7, 0x6d747a]],
    side: [[0.2, 0.0, 0.82, 0.32, 0x5e4635], [0.22, 0.48, 0.72, 0.76, 0x8d857b], [0.26, 0.52, 0.68, 0.72, 0xc9c2b8]]
  },
  {
    // 4: Calm drafting room / library: muted sage-grey wall, low bookcase credenza, desk lamp
    kind: 'library',
    wall: 0xc7cec6, floor: 0x6d6a64, floorKind: 'carpet', ceiling: 0xecebe6, lamp: 0xfff3d9,
    back: [[0.0, 0.0, 0.07, 1.0, 0xdedad0], [0.93, 0.0, 1.0, 1.0, 0xdedad0], [0.1, 0.04, 0.9, 0.38, 0x564638], [0.13, 0.09, 0.87, 0.19, 0x3b3129], [0.13, 0.24, 0.87, 0.34, 0x3b3129], [0.18, 0.1, 0.28, 0.18, 0x7b6552], [0.34, 0.1, 0.48, 0.18, 0x5d6e78], [0.58, 0.25, 0.74, 0.33, 0x8b6f56], [0.38, 0.52, 0.62, 0.78, 0xe0dcd2]],
    side: [[0.14, 0.0, 0.72, 0.82, 0x58483b], [0.18, 0.22, 0.68, 0.25, 0x382e26], [0.18, 0.46, 0.68, 0.49, 0x382e26], [0.18, 0.68, 0.68, 0.71, 0x382e26]]
  },
  {
    // 5: Neutral gallery / boutique storefront: limestone plaster, recessed display niches, oak counter
    kind: 'boutique',
    wall: 0xe6e1d7, floor: 0xc8c3ba, floorKind: 'tiles', ceiling: 0xf2f0eb, lamp: 0xfff5e4,
    back: [[0.0, 0.0, 1.0, 0.28, 0xa89278], [0.0, 0.28, 1.0, 0.31, 0xd8d2c7], [0.14, 0.42, 0.36, 0.78, 0xc9c3b8], [0.16, 0.44, 0.34, 0.76, 0x6f6960], [0.42, 0.42, 0.62, 0.78, 0xc9c3b8], [0.44, 0.44, 0.6, 0.76, 0x837b71], [0.68, 0.42, 0.88, 0.78, 0xc9c3b8], [0.7, 0.44, 0.86, 0.76, 0x5e5952]],
    side: [[0.12, 0.0, 0.92, 0.28, 0xa89278], [0.22, 0.42, 0.76, 0.78, 0xd4cfc5], [0.28, 0.48, 0.7, 0.72, 0x8f8a80]]
  },
  {
    // 6: Clean storefront market / pharmacy: crisp off-white wall, neutral shelving bays, pale counter
    kind: 'market',
    wall: 0xeaece9, floor: 0xd0d2ce, floorKind: 'tiles', ceiling: 0xf5f6f3, lamp: 0xf6f8fb,
    back: [[0.0, 0.0, 1.0, 0.3, 0x8c9296], [0.0, 0.3, 1.0, 0.33, 0xdce0de], [0.08, 0.42, 0.44, 0.82, 0xcfd4d2], [0.11, 0.52, 0.41, 0.55, 0x9aa2a6], [0.11, 0.66, 0.41, 0.69, 0x9aa2a6], [0.56, 0.42, 0.92, 0.82, 0xcfd4d2], [0.59, 0.52, 0.89, 0.55, 0x9aa2a6], [0.59, 0.66, 0.89, 0.69, 0x9aa2a6]],
    side: [[0.1, 0.0, 0.9, 0.3, 0x8c9296], [0.15, 0.42, 0.84, 0.8, 0xd2d6d4], [0.18, 0.58, 0.81, 0.61, 0x9aa2a6]]
  },
  {
    // 7: Warm lobby / bistro: dark walnut wainscot below cream plaster, brushed brass accent, slate floor
    kind: 'lobby',
    wall: 0xdfd6c7, floor: 0x626568, floorKind: 'tiles', ceiling: 0xebe6dd, lamp: 0xffe8c2,
    back: [[0.0, 0.0, 1.0, 0.34, 0x4c4036], [0.0, 0.34, 1.0, 0.37, 0x8a7254], [0.18, 0.48, 0.82, 0.82, 0x5c4f44], [0.21, 0.51, 0.79, 0.79, 0x3b3530], [0.25, 0.56, 0.75, 0.58, 0xb69c72]],
    side: [[0.1, 0.0, 0.92, 0.34, 0x4c4036], [0.1, 0.34, 0.92, 0.37, 0x8a7254], [0.3, 0.48, 0.74, 0.76, 0x70645a]]
  }
]

function jitter(x: number, y: number): number {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return h - Math.floor(h)
}

/**
 * Small procedural room atlas for interior mapping behind station-kit windows (no asset download).
 * Each 128 px cell is one face of one room type; the facade shader ray-casts a box room and picks the cell.
 */
export function createFacadeInteriorAtlas(): THREE.DataTexture {
  const data = new Uint8Array(WIDTH * HEIGHT * 4)
  const put = (px: number, py: number, c: Rgb, k = 1) => {
    const i = (py * WIDTH + px) * 4
    data[i] = Math.min(255, c[0] * k)
    data[i + 1] = Math.min(255, c[1] * k)
    data[i + 2] = Math.min(255, c[2] * k)
    data[i + 3] = 255
  }
  const cell = (v: number, face: number, paint: (x: number, y: number) => [Rgb, number]) => {
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const [c, k] = paint((x + 0.5) / CELL, (y + 0.5) / CELL)
        put(v * CELL + x, face * CELL + y, c, k * (0.96 + 0.08 * jitter(x + v * 131, y + face * 71)))
      }
    }
  }
  const rects = (list: Room['back'], x: number, y: number): Rgb | null => {
    let hit: Rgb | null = null
    for (const [x0, y0, x1, y1, c] of list) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) hit = hex(c)
    return hit
  }
  ROOMS.forEach((room, v) => {
    const wall = hex(room.wall)
    const lampCol = hex(room.lamp)
    const isLinearLight = room.kind === 'office' || room.kind === 'market'
    cell(v, 0, (x, y) => {
      const r = rects(room.back, x, y)
      // Soft corner & ceiling-cove AO + warm radial downward pool from the room's ceiling lamp
      const edgeAo = 0.74 + 0.26 * Math.sin(Math.min(1, Math.max(0, x)) * Math.PI)
      const vertGrad = 0.68 + 0.34 * Math.pow(y, 0.75) - 0.14 * Math.max(0, y - 0.86) / 0.14
      const lampDist = Math.hypot((x - 0.52) * 1.15, (y - 0.84) * 1.35)
      const lampPool = Math.exp(-lampDist * lampDist * 3.2) * (isLinearLight ? 0.22 : 0.34)
      const shade = edgeAo * vertGrad + lampPool
      if (r) {
        // Soft drape folds on side curtains & warm lamp shade glow
        const isDrape = x < 0.095 || x > 0.905
        const fold = isDrape ? 0.80 + 0.20 * Math.sin(x * Math.PI * 36) : 1.0
        return [r, Math.min(1.22, (0.78 + 0.24 * vertGrad + lampPool * 0.5) * fold)]
      }
      if (y < 0.045) return [wall, 0.55 * edgeAo]
      const tinted: Rgb = [
        Math.min(255, wall[0] * (1 - lampPool * 0.35) + lampCol[0] * lampPool * 0.35),
        Math.min(255, wall[1] * (1 - lampPool * 0.35) + lampCol[1] * lampPool * 0.35),
        Math.min(255, wall[2] * (1 - lampPool * 0.35) + lampCol[2] * lampPool * 0.35)
      ]
      return [tinted, Math.min(1.18, shade)]
    })
    cell(v, 1, (x, y) => {
      const r = rects(room.side, x, y)
      const depthFade = 0.62 + 0.38 * (1 - x * 0.55)
      const vertGrad = 0.66 + 0.32 * Math.pow(y, 0.8)
      if (r) return [r, Math.min(1.12, depthFade * (0.82 + 0.18 * y))]
      if (y < 0.045) return [wall, 0.52 * depthFade]
      return [wall, depthFade * vertGrad]
    })
    const floor = hex(room.floor)
    cell(v, 2, (x, y) => {
      const floorAo = 0.68 + 0.32 * Math.sin(Math.min(1, Math.max(0, x)) * Math.PI) * (0.75 + 0.25 * (1 - y))
      if (room.floorKind === 'planks') {
        const plank = Math.floor(x * 9)
        const seam = (x * 9) % 1 < 0.06 ? 0.68 : 1
        return [floor, floorAo * seam * (0.84 + 0.28 * jitter(plank, Math.floor(y * 3 + plank * 0.37)))]
      }
      if (room.floorKind === 'tiles') {
        const odd = (Math.floor(x * 8) + Math.floor(y * 8)) & 1
        const grout = (x * 8) % 1 < 0.06 || (y * 8) % 1 < 0.06 ? 0.72 : 1
        const alt = room.kind === 'lobby' ? 0x4c4f52 : 0xb5b3ac
        return [odd ? floor : hex(alt), floorAo * grout]
      }
      return [floor, floorAo * (0.88 + 0.12 * jitter(Math.floor(x * 40), Math.floor(y * 40)))]
    })
    const ceiling = hex(room.ceiling)
    cell(v, 3, (x, y) => {
      const d = Math.hypot(x - 0.5, y - 0.45)
      if (isLinearLight) {
        // Recessed office/market fluorescent troffer bars instead of a single dot
        const inTroffer = Math.abs(y - 0.46) < 0.10 && (Math.abs(x - 0.28) < 0.16 || Math.abs(x - 0.72) < 0.16)
        if (inTroffer) return [lampCol, 1.24]
        const glow = Math.exp(-Math.pow((y - 0.46) * 4.2, 2)) * 0.22
        return [ceiling, 0.78 + glow]
      }
      if (d < 0.09) return [lampCol, 1.22]
      const halo = Math.exp(-d * d * 8.5) * 0.28
      return [ceiling, 0.74 + halo - 0.18 * Math.min(1, d * 1.4)]
    })
  })
  const tex = new THREE.DataTexture(data, WIDTH, HEIGHT, THREE.RGBAFormat)
  tex.name = 'StationKitInteriorAtlas'
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}
