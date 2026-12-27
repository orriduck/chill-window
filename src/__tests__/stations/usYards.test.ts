import { expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { readFileSync } from 'node:fs'
import { grade, Obstacles, planLot, type Home } from '../../world/stations/usYards'
import { matchUsUrbanSlot, obbsOverlap2D } from '../../world/stations/usUrbanMatch'
import dims from '../../world/stations/usHouseModels/dimensions.json'
import { MEASURED_LINES } from '../../generated/lines'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { OPEN_SECTIONS } from '../../world/openStations'
import { portlandTowns } from '../../world/boston/portland/towns'
import { hasHousing } from '../../world/stations/usTownLots'
import houseLegs from '../../world/stations/usHouseLegs.json'

it('loads homes only for open US legs, including the shared Boston–Brunswick town streams', () => {
  const openUS = OPEN_SECTIONS.flatMap((section) =>
    section.slice(1).flatMap((to, i) => {
      const from = section[i]
      if ([from, to].some((id) => getGlobalStationById(id).country !== 'USA')) return []
      return [MEASURED_LINES.find((line) => line.from === from && line.to === to)?.id]
    })
  )
  expect([...houseLegs].sort()).toEqual(openUS.sort())
  for (const line of MEASURED_LINES) expect(hasHousing(line.id), line.id).toBe(openUS.includes(line.id))
  for (const arm of ['west', 'north', 'coast'] as const) expect(hasHousing(portlandTowns(arm)(0).line.id), arm).toBe(true)
})

const home: Home = {
  x: 0,
  z: 0,
  ux: 1,
  uz: 0,
  hu: 6.5,
  hv: 4.9,
  seed: 13,
  height: 7.8,
  flags: 6,
  yard: true,
  plains: true,
  roof: 1,
  wall: 2,
  brick: 3,
  wing: false
}
const street = { x: 0, z: -17, hu: 40, hv: 3, ux: 1, uz: 0, street: true }

// Penn–New Haven km 60.543, in the untagged corner building's local frame.
const corner = { ...home, seed: 37738, hu: 7.25, hv: 4.75, height: 8, flags: 0, plains: false }
it('keeps the upper-storey storefront on an untagged corner without overriding a tagged house', () => {
  const grid = new Obstacles()
  grid.add(corner)
  const urban = matchUsUrbanSlot({
    ...corner,
    lengthM: 14.5,
    widthM: 9.5,
    heightM: 8,
    baseY: 0,
    groundY: 0
  })
  expect(urban?.archetype).toBe('commercial-corner')
  expect(planLot(corner, corner, grid, () => 0)).toBeNull()
  expect(planLot({ ...corner, flags: 6 }, corner, grid, () => 0)?.replace).toBe(true)
})
it('leaves a window setback when the neighbouring privacy fence is built before the shop', () => {
  const grid = new Obstacles()
  const house = { ...corner, seed: 37724, hu: 9, hv: 4.25, x: 1.81, z: 14.82, ux: 0.999962, uz: -0.008727 }
  grid.add(corner)
  grid.add(house)
  const panels = planLot(house, house, grid, () => 0)!.slots.filter((s) => s.id === 'privacy')
  expect(panels.length).toBeGreaterThan(0)
  expect(panels.some((p) => obbsOverlap2D(p, corner, 2))).toBe(false)
  expect(grid.blocked(corner, 0.75)).toBe(false)
})

function testBlock() {
  const grid = new Obstacles()
  grid.add(home)
  grid.add(street)
  return grid
}
it('faces the residential street and leaves an unobstructed path through the gate from the steps to the kerb', () => {
  const { slots } = planLot(home, home, testBlock(), () => 0)!
  const [house] = slots
  expect(house.ux).toBe(-1)
  expect(house.hu).toBeCloseTo(home.hu * 0.97)
  expect(house.hv).toBeCloseTo(home.hv * 0.97)
  const slabs = slots.filter((s) => s.id === 'walk'),
    walk = slabs[0],
    end = slabs.at(-1)!,
    steps = slots.find((s) => s.id === 'steps')!
  expect(Math.abs(end.z - end.hv + 14)).toBeLessThan(0.02)
  expect(Math.abs(walk.z + walk.hv - steps.z + steps.hv)).toBeLessThan(0.02)
  for (let i = 1; i < slabs.length; i++) {
    expect(slabs[i - 1].z - slabs[i - 1].hv).toBeCloseTo(slabs[i].z + slabs[i].hv)
  }
  expect(slots.some((s) => ['picket', 'hedge'].includes(s.id) && s.z < -home.hv)).toBe(true)
  for (const s of slots) {
    expect(obbsOverlap2D(s, street), s.id).toBe(false)
    if (s.id !== 'walk')
      expect(
        slabs.some((slab) => obbsOverlap2D(s, slab)),
        s.id
      ).toBe(false)
  }
})
it('reserves the whole rotated neighbour envelope and refuses a route across wet ground', () => {
  const grid = testBlock()
  const neighbour = { x: 9.9, z: 6, ux: 0.8, uz: 0.6, hu: 3, hv: 1 }
  grid.add(neighbour)
  const { slots } = planLot(home, home, grid, (_, z) => (z < -8 ? null : 0))!
  expect(slots.some((s) => s.id === 'walk')).toBe(false)
  expect(slots.some((s) => obbsOverlap2D(s, neighbour))).toBe(false)
})
it('buries the entire plinth on a slope and rejects a wet corner or post centre', () => {
  const h = planLot(home, home, testBlock(), (x, z) => x * 0.08 + z * 0.05)!.slots[0]
  expect(h.y).toBeCloseTo(0.765)
  expect(h.y - dims[h.id][3] * h.sy).toBeLessThan(-0.765)
  expect(planLot(home, home, testBlock(), (x, z) => (x > 6 && z > 4 ? null : 0))).toBeNull()
  expect(grade({ ...home, hu: 1.27, hv: 0.07 }, (x, z) => (Math.abs(x - 1.2) < 0.001 && z === 0 ? null : 0), true)).toBeNull()
})
it('keeps the wing shell and attaches frames only on exposed faces', () => {
  const grid = testBlock(),
    wing = { ...home, z: 6 }
  grid.add(wing)
  const result = planLot({ ...home, wing: true }, home, grid, () => 0)!
  expect(result.replace).toBe(false)
  expect(result.slots.some((s) => s.id === 'window')).toBe(true)
  expect(result.slots.some((s) => obbsOverlap2D(s, wing))).toBe(false)
})
it('decodes every instance template with metric UVs, part colours and a matching envelope', async () => {
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const dir = 'src/world/stations/usHouseModels/'
  expect(Object.keys(dims)).toHaveLength(26)
  for (const [id, [width, depth, height, foot]] of Object.entries(dims)) {
    const root = (await io.read(dir + id + '.glb')).getRoot()
    const [node] = root.listNodes().filter((n) => n.getMesh())
    const primitives = node.getMesh()!.listPrimitives()
    expect(primitives).toHaveLength(1)
    const [p] = primitives,
      positions = p.getAttribute('POSITION')!
    expect(p.getAttribute('TEXCOORD_0')?.getCount(), id).toBe(positions.getCount())
    expect(p.getAttribute('COLOR_0')?.getCount(), id).toBe(positions.getCount())
    const min = positions.getMinNormalized([]),
      max = positions.getMaxNormalized([])
    const scale = node.getWorldScale(),
      at = node.getWorldTranslation()
    expect((max[0] - min[0]) * scale[0], id).toBeCloseTo(width, 2)
    expect((max[2] - min[2]) * scale[2], id).toBeCloseTo(depth, 2)
    expect(max[1] * scale[1] + at[1], id).toBeCloseTo(height, 2)
    expect(min[1] * scale[1] + at[1], id).toBeCloseTo(-foot, 2)
  }
  const atlas = readFileSync(dir + 'us-grain.ktx2')
  expect(atlas.readUInt32LE(40)).toBeGreaterThan(1)
  expect(atlas[atlas.readUInt32LE(48) + 14]).toBe(1)
})
