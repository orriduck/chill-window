import { Color } from 'three/webgpu'
import { float, uniform } from 'three/tsl'
import { expect, it, vi } from 'vitest'
import { createStationKitMaterials } from '../../world/stations/StationKitMaterials'

// With no train alongside and no lamp placement supplied, only ambient sky sheen is justified.
vi.mock('../../world/trainWindowSpill', () => ({ trainWindowSpillNode: () => float(0) }))

it('gives unlit asphalt no warm lamp emission, while physical streetlamp heads still glow at night', () => {
  const kit = createStationKitMaterials(uniform(0), uniform(1), uniform(0))
  const colors = (root: NonNullable<typeof kit.road.emissiveNode>) => {
    const found: Color[] = []
    root.traverse(node => {
      const value = (node as unknown as { value?: unknown }).value
      if (value instanceof Color) found.push(value)
    })
    return found
  }
  try {
    const asphalt = colors(kit.road.emissiveNode!)
    expect(asphalt.length).toBeGreaterThan(0) // Keep the wet road's cool sky sheen.
    expect(asphalt.some(c => c.r > c.b)).toBe(false)
    expect(colors(kit.props.emissiveNode!).some(c => c.r > c.b)).toBe(true)
  } finally {
    kit.dispose()
  }
})
