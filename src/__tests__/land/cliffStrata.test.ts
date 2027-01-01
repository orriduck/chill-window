import { float } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { expect, it } from 'vitest'
import { getSharedTslNoiseTexture } from '../../core/tslNoise'
import { cliffStrata } from '../../world/WorldStreamer'

// Evaluate scalar TSL arithmetic on the CPU so this exercises the actual material expressions.
function scalar(node: Node): number {
  const n = node as Node & { value?: number; op: string; aNode: Node; bNode: Node }
  if (typeof n.value === 'number') return n.value
  switch (n.op) {
    case '+': return scalar(n.aNode) + scalar(n.bNode)
    case '-': return scalar(n.aNode) - scalar(n.bNode)
    case '*': return scalar(n.aNode) * scalar(n.bNode)
    default: throw new Error(`Unsupported scalar node: ${node.type}`)
  }
}

it('keeps cliff pigment and relief varied without repeating every six vertical metres', () => {
  // A vertical face samples a column of the triplanar fBM lookup. On a sheer wall
  // XZ stays fixed, so every elevation has the same fracture sample.
  const { data, width, height } = getSharedTslNoiseTexture().image
  if (!data) throw new Error('Missing cliff noise texture')
  // 16 noise cells per tile, projected vertically at 0.085 * 2.1 cells/m.
  const lag = Math.round(6 * 0.085 * 2.1 * height / 16)
  const columns = Array.from({ length: 16 }, (_, x) => Array.from({ length: height }, (_, row) => {
    const grain = data[4 * (row * width + x * width / 16) + 1] / 255
    const { band, tilt } = cliffStrata(float(grain), float(0.5))
    return { band: scalar(band), tilt: scalar(tilt) }
  }))
  for (const key of ['band', 'tilt'] as const) {
    let variance = 0, difference = 0
    for (const column of columns) {
      const mean = column.reduce((sum, p) => sum + p[key], 0) / height
      for (const [i, p] of column.entries()) {
        variance += (p[key] - mean) ** 2
        difference += (p[key] - column[(i + lag) % height][key]) ** 2
      }
    }
    // An identical repeat gives zero difference, unrelated samples give twice the variance.
    expect(difference, key).toBeGreaterThan(variance)
  }
})
