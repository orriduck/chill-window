import { describe, expect, it } from 'vitest'
// @ts-expect-error Offline native proof validator
import { townStateProblems } from '../../../tools/art-audit/readiness.mjs'
const south = 35692130
function fixture(coast = false) {
  const distance = coast ? -226516.70563495765 : 0, referenceS = south - distance, past = referenceS - south + 8000
  const context = { referenceS, routeLeg: 'west', branchD: distance, sourceState: { revision: 'a'.repeat(40), tree: 'b'.repeat(40), workingDiffSha256: 'c'.repeat(64), packIndexSha256: 'd'.repeat(64), toolSHA256: 'e'.repeat(64), selectedPlanSHA256: 'f'.repeat(64), readinessContract: 'native-target-sets-v5-native-town-identity-and-targets' } }
  const slots = [0, 1].map(slot => {
    const active = !coast || slot === 0, leg = slot === 0 ? 'west' : 'north', native = coast && slot === 0 ? 'coast' : leg
    const descriptor = { id: null, from: 'boston-south', source: 'src/world/boston/portland/towns.ts', knownNativeLine: native }
    const here = Math.floor(past / 3000), wanted = []
    for (let k = here - 2; k <= here + 2; k++) if (k >= 0 && Math.max(0, k * 3000 - past, past - (k + 1) * 3000) <= 5000) wanted.push(k)
    return { active, line: null, past: active ? past : 0, tileM: 3000, showM: 5000, wantedKeys: active ? wanted : [], actualKeys: active ? wanted : [], missingKeys: [], pendingKeys: [], ready: true,
      tiles: active ? wanted.map(key => ({ key, midS: referenceS - past + (key + 0.5) * 3000, job: false, mounted: true, reveal: 0.999875 })) : [],
      identityProof: { slot, layer: slot === 0 ? 'line' : 'fork', identified: active, linePointerMatchesExpected: active,
        actual: active ? { ...descriptor } : null, expected: active ? { ...descriptor } : null,
        ownLegMode: active ? 'custom' : 'disabled', ownLeg: active ? { leg, past, lineMatchesPlaceAt: true } : null, placeAtSource: active ? 'ownLeg.place(s)' : 'disabled',
        route: { leg: 'west', distance, nearFork: !coast, atPortlandFork: coast, coast, forkS: south - 5454.66462918 } }
    }
  })
  return { slots, context }
}
describe('anonymous native Portland town identity', () => {
  it('accepts Boston west/north slots while their shared route leg is west', () => {
    const { slots, context } = fixture()
    expect(townStateProblems(slots, context)).toEqual([])
  })
  it('accepts coast TownLine with ownLeg west plus a disabled empty fork slot', () => {
    const { slots, context } = fixture(true)
    expect(townStateProblems(slots, context)).toEqual([])
  })
  it('does not accept legacy anonymous active slots by flipping just identified', () => {
    const { slots, context } = fixture()
    for (const s of slots) s.identityProof = { identified: true } as typeof s.identityProof
    expect(townStateProblems(slots, context)).toHaveLength(2)
  })
  it.each(['source', 'slot', 'layer', 'pointer', 'actual', 'expected', 'leg', 'past', 'place-pointer', 'route', 'distance', 'projection', 'mount', 'second-slot'])('rejects incomplete or inconsistent %s evidence', fault => {
    const { slots, context } = fixture(), p = slots[0].identityProof
    if (fault === 'source') context.sourceState.toolSHA256 = ''
    if (fault === 'slot') p.slot = 1
    if (fault === 'layer') p.layer = 'fork'
    if (fault === 'pointer') p.linePointerMatchesExpected = false
    if (fault === 'actual') p.actual!.source = 'unknown-source'
    if (fault === 'expected') p.expected!.knownNativeLine = 'coast'
    if (fault === 'leg') p.ownLeg!.leg = 'north'
    if (fault === 'past') p.ownLeg!.past += 10
    if (fault === 'place-pointer') p.ownLeg!.lineMatchesPlaceAt = false
    if (fault === 'route') context.routeLeg = 'north'
    if (fault === 'distance') context.branchD += 100
    if (fault === 'projection') slots[0].tiles[0].midS += 10
    if (fault === 'mount') slots[0].tiles[0].mounted = false
    if (fault === 'second-slot') slots[1].identityProof.identified = false
    expect(townStateProblems(slots, context).length).toBeGreaterThan(0)
  })
})
