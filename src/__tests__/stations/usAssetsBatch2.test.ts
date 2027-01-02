import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { LANDMARKS as NHP_LANDMARKS } from '../../generated/lines/new-haven-providence/landmarks'
import { LANDMARKS as PNH_LANDMARKS } from '../../generated/lines/penn-new-haven/landmarks'
import { LANDMARKS as PB_LANDMARKS } from '../../generated/lines/providence-boston/landmarks'
import { buildTownHouse, newAcc } from '../../world/stations/StationKitGeometry'
import { TOWN_LOOKS } from '../../world/stations/townLooks'

describe('US Assets Batch 2: NEC flagship leg landmarks', () => {
  const NEC_LEGS = [
    { id: 'penn-new-haven', landmarks: PNH_LANDMARKS, expectedIds: ['hell-gate-bridge', 'devon-housatonic-bridge'] },
    { id: 'new-haven-providence', landmarks: NHP_LANDMARKS, expectedIds: ['connecticut-river-bridge', 'thames-river-bridge'] },
    { id: 'providence-boston', landmarks: PB_LANDMARKS, expectedIds: ['canton-viaduct'] },
  ] as const

  it('wires lazy landmarks loaders on all three NEC legs without static GLB imports', () => {
    for (const { id, landmarks, expectedIds } of NEC_LEGS) {
      const line = MEASURED_LINES.find((l) => l.id === id)
      expect(line, `missing measured line ${id}`).toBeDefined()
      expect(typeof line?.landmarks).toBe('function')
      for (const flagship of expectedIds) {
        const lm = landmarks.find((l) => l.id === flagship)!
        expect(lm, flagship).toBeDefined()
        expect(lm.anchor).toBe('rail')
        expect(lm.followTrack).toBe(true)
        expect(lm.lateralM).toBe(0)
        expect(lm.pastM).toBeGreaterThan(0)
        expect(lm.pastM).toBeLessThan(line!.legM ?? Infinity)
        expect(lm.excludeAlongHalfM).toBeGreaterThanOrEqual(100)
      }
    }
  })

  it('ships compact Meshopt-compressed GLB binaries for every NEC flagship landmark', () => {
    for (const { id, landmarks, expectedIds } of NEC_LEGS) {
      for (const lm of landmarks.filter((l) => (expectedIds as readonly string[]).includes(l.id))) {
        const glbPath = resolve(process.cwd(), `src/generated/lines/${id}/landmarks/${lm.id}.glb`)
        expect(existsSync(glbPath), `missing GLB ${glbPath}`).toBe(true)
        const buf = readFileSync(glbPath)
        expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF')
        expect(buf.length).toBeGreaterThan(10_000)
        expect(buf.length).toBeLessThan(500_000)
        expect(buf.includes(Buffer.from('EXT_meshopt_compression'))).toBe(true)
      }
    }
  })
})

describe('US Assets Batch 2: regional Midwest & Plains TOWN_LOOKS', () => {
  it('defines authentic Midwest and Plains palettes without altering existing NE/Europe looks', () => {
    for (const key of ['tirol', 'bavaria', 'zurichsee', 'nec_metro', 'new_england'] as const) {
      expect(TOWN_LOOKS[key]).toBeDefined()
    }
    for (const key of ['midwest_metro', 'midwest_town', 'plains_town'] as const) {
      const look = TOWN_LOOKS[key]
      expect(look.walls.length).toBeGreaterThanOrEqual(6)
      expect(look.brickWalls?.length ?? 0).toBeGreaterThanOrEqual(4)
      expect(look.clapboardWalls?.length ?? 0).toBeGreaterThanOrEqual(6)
      expect(look.industrialWalls?.length ?? 0).toBeGreaterThanOrEqual(5)
      expect(look.roofs.length).toBeGreaterThanOrEqual(5)
      expect(look.flatRoofs?.length ?? 0).toBeGreaterThanOrEqual(3)
      const acc = newAcc()
      buildTownHouse(acc, 11, 0, 0, 1, 0, 6, 4.5, -1, 0, 7.5, look, true, 2 | (1 << 2))
      expect(acc.idx.length).toBeGreaterThan(0)
    }
  })

  it('assigns Midwest/Plains TOWN_LOOKS across the Chicago <-> Lincoln Zephyr corridor', () => {
    const expected: Record<string, string[]> = {
      'galesburg-chicago-union': ['midwest_town', 'midwest_metro'],
      'osceola-galesburg': ['plains_town', 'midwest_town'],
      'omaha-osceola': ['midwest_metro', 'plains_town'],
      'lincoln-ne-omaha': ['plains_town', 'midwest_metro'],
      'chicago-south-bend': ['midwest_metro', 'midwest_town'],
      'south-bend-toledo': ['midwest_town'],
      'toledo-cleveland': ['midwest_metro', 'midwest_town'],
    }
    for (const [legId, names] of Object.entries(expected)) {
      const line = MEASURED_LINES.find((l) => l.id === legId)
      const used = new Set((line?.looks ?? []).map(([, look]) => look))
      for (const name of names) {
        expect(used.has(name as keyof typeof TOWN_LOOKS), `${legId} missing look ${name}`).toBe(true)
      }
      expect(used.has('new_england')).toBe(false)
      expect(used.has('nec_metro')).toBe(false)
    }
  })
})
