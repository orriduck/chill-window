import { expect, test, vi } from 'vitest'

// Evaluate the production TSL expression as scalar arithmetic, without a
// renderer. The oracle below independently integrates the original brick shape.
const { Scalar } = vi.hoisted(() => {
  class Scalar {
    constructor(readonly value: number) {}
    add(x: number | Scalar) { return new Scalar(this.value + Number(x)) }
    sub(x: number | Scalar) { return new Scalar(this.value - Number(x)) }
    mul(x: number | Scalar) { return new Scalar(this.value * Number(x)) }
    div(x: number | Scalar) { return new Scalar(this.value / Number(x)) }
    max(x: number) { return new Scalar(Math.max(this.value, x)) }
    clamp(a: number, b: number) { return new Scalar(Math.max(a, Math.min(b, this.value))) }
    valueOf() { return this.value }
  }
  return { Scalar }
})
vi.mock('three/tsl', () => ({
  float: (x: number) => new Scalar(x),
  floor: (x: number | InstanceType<typeof Scalar>) => new Scalar(Math.floor(Number(x))),
  fract: (x: number | InstanceType<typeof Scalar>) => new Scalar(Number(x) - Math.floor(Number(x)))
}))
import { float } from 'three/tsl'
import { facadeBrickCoverage } from '../../world/stations/facadeBrickFilter'

const fract = (x: number) => x - Math.floor(x)
const hardBrick = (u: number, y: number) => Number(fract(y / 0.08) >= 0.12 && fract(u / 0.24 + Math.floor(y / 0.08) * 0.5) >= 0.06)

test('brick colour and recess coverage follow the pixel area through course boundaries without losing resolved brick detail', () => {
  let oldError = 0, filteredError = 0
  for (let i = 0; i < 120; i++) {
    const u = -0.48 + i * 0.0131, y = -0.16 + i * 0.0073
    const du = [0.001, 0.017, 0.053, 0.24, 0.47][i % 5]
    const dy = [0.001, 0.009, 0.029, 0.08, 0.19][(i * 3) % 5]
    let reference = 0
    for (let a = 0; a < 128; a++) for (let b = 0; b < 128; b++) {
      reference += hardBrick(u + ((a + 0.5) / 128 - 0.5) * du, y + ((b + 0.5) / 128 - 0.5) * dy)
    }
    reference /= 128 * 128
    const got = Number(facadeBrickCoverage(float(u), float(y), float(du), float(dy)))
    expect(got).toBeGreaterThanOrEqual(0)
    expect(got).toBeLessThanOrEqual(1)
    expect(Math.abs(got - reference)).toBeLessThan(0.025)
    oldError += (hardBrick(u, y) - reference) ** 2
    filteredError += (got - reference) ** 2
  }
  expect(filteredError).toBeLessThan(oldError * 0.002)
  expect(Number(facadeBrickCoverage(float(0.12), float(0.04), float(0.001), float(0.001)))).toBeCloseTo(1, 8)
  expect(Number(facadeBrickCoverage(float(0.12), float(0.003), float(0.001), float(0.001)))).toBeCloseTo(0, 8)
})
