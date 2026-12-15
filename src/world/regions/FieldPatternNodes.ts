import { abs, color, dot, float, floor, fract, max, min, mix, sin, smoothstep, vec2 } from 'three/tsl'

type Node = any

const CELL_X_M = 36
const CELL_Z_M = 24
const CELLS_PER_BLOCK = 6
const ROT = 0.41

function hash(id: Node, salt: number): Node {
  return fract(sin(dot(id, vec2(12.9898 + salt, 78.233 - salt))).mul(43758.5453))
}

/**
 * Jiangnan paddy grid (docs/landscape/jiangnan/README.md): rectangular cells split by earth bunds, an
 * irrigation ditch every few cells, and a mix of flooded, young, ripening and vegetable plots.
 * Colours are the measured samples in docs/landscape/jiangnan/palette.json. `camDist` fades the fine
 * lines out with distance so the grid does not shimmer.
 */
export function paddyFieldNodes(xz: Node, camDist: Node): { color: Node; roughness: Node } {
  const c = Math.cos(ROT)
  const s = Math.sin(ROT)
  const p = vec2(xz.x.mul(c).sub(xz.y.mul(s)), xz.x.mul(s).add(xz.y.mul(c)))
  const blockRow = floor(p.y.div(CELL_Z_M * CELLS_PER_BLOCK))
  const shifted = vec2(p.x.add(hash(vec2(blockRow, blockRow.mul(0.37)), 3.1).mul(CELL_X_M)), p.y)
  const cell = vec2(shifted.x.div(CELL_X_M), shifted.y.div(CELL_Z_M))
  const id = floor(cell)
  const local = fract(cell)
  const dx = min(local.x, float(1).sub(local.x)).mul(CELL_X_M)
  const dz = min(local.y, float(1).sub(local.y)).mul(CELL_Z_M)
  const edge = min(dx, dz)

  const fade = float(1).sub(smoothstep(float(220), float(900), camDist))
  const bund = float(1).sub(smoothstep(float(0.5), float(1.3), edge)).mul(fade)
  const ditchLine = abs(fract(cell.x.div(CELLS_PER_BLOCK)).sub(0.5)).mul(CELL_X_M * CELLS_PER_BLOCK)
  const ditch = float(1)
    .sub(smoothstep(float(0.9), float(1.8), abs(ditchLine.sub(CELL_X_M * CELLS_PER_BLOCK * 0.5))))
    .mul(fade)

  const h = hash(id, 0)
  const h2 = hash(id, 7.7)
  const young = mix(color('#4c5b1a'), color('#5f7124'), h2)
  const ripe = mix(color('#6f7428'), color('#7c7330'), h2)
  const flooded = mix(color('#7d8679'), color('#a3a993'), h2)
  const plot = mix(color('#6b5434'), color('#55652a'), smoothstep(float(0.45), float(0.55), fract(local.x.mul(9))))
  const isFlooded = float(1).sub(smoothstep(float(0.15), float(0.17), h))
  const isRipe = smoothstep(float(0.67), float(0.69), h).mul(float(1).sub(smoothstep(float(0.87), float(0.89), h)))
  const isPlot = smoothstep(float(0.87), float(0.89), h)
  let cellCol: Node = mix(young, ripe, isRipe)
  cellCol = mix(cellCol, plot, isPlot)
  cellCol = mix(cellCol, flooded, isFlooded)
  cellCol = mix(young, cellCol, max(fade, float(0.55)))

  const bundCol = mix(color('#8a7448'), color('#6c6a33'), h2)
  const ditchCol = color('#3f4a3f')
  let col: Node = mix(cellCol, bundCol, bund)
  col = mix(col, ditchCol, ditch.mul(0.85))

  const rough = mix(mix(float(0.86), float(0.14), isFlooded.mul(max(fade, float(0.4)))), float(0.9), bund)
  return { color: col, roughness: mix(rough, float(0.18), ditch.mul(0.85)) }
}
