import { describe, expect, it } from 'vitest'
// @ts-expect-error Node-only native proof validator
import { townStateProblems } from '../../../tools/art-audit/readiness.mjs'
const inactive = () => ({ active: false, line: null, past: 0, tileM: 3000, showM: 5000, wantedKeys: [], actualKeys: [], missingKeys: [], pendingKeys: [], tiles: [], ready: true })
const active = () => ({ active: true, line: 'native-branch-line', past: 59968, tileM: 3000, showM: 5000, wantedKeys: [18, 19, 20, 21], actualKeys: [17, 18, 19, 20, 21], missingKeys: [], pendingKeys: [], tiles: [17, 18, 19, 20, 21].map(key => ({ key, midS: key * 3000 + 1500, mounted: true, job: false, reveal: 0.999875 })), ready: true })
describe('native town slots', () => {
  it('accepts two explicitly inactive empty slots, including Zürich at zero', () => expect(townStateProblems([inactive(), inactive()])).toEqual([]))
  it('accepts active native branch placement, extra cached tiles and fractional ready reveals', () => expect(townStateProblems([active(), inactive()])).toEqual([]))
  it('accepts two active slots on different native lines without a global-s inference', () => {
    const second = active(); second.line = 'another-native-provider'
    expect(townStateProblems([active(), second])).toEqual([])
  })
  it('requires both explicit slot collections rather than a ready flag or null old line', () => {
    expect(townStateProblems(undefined)).toEqual(['town-proof-missing'])
    expect(townStateProblems([{ ready: true, line: null }, inactive()])).toContain('town-slot-0:state-unready')
    expect(townStateProblems([inactive()])).toEqual(['town-proof-missing'])
  })
  it.each(['wanted', 'actual', 'missing', 'pending', 'mounted', 'job', 'reveal', 'cached', 'active-line', 'inactive'])('blocks %s contradictions without trusting ready=true', fault => {
    const a = active(), b = inactive()
    if (fault === 'wanted') a.wantedKeys.pop()
    if (fault === 'actual') a.actualKeys.pop()
    if (fault === 'missing') (a.missingKeys as number[]).push(18)
    if (fault === 'pending') (a.pendingKeys as number[]).push(18)
    if (fault === 'mounted') a.tiles[0].mounted = false
    if (fault === 'job') a.tiles[0].job = true
    if (fault === 'reveal') a.tiles[0].reveal = 0.99899
    if (fault === 'cached') a.tiles.pop()
    if (fault === 'active-line') a.line = ''
    if (fault === 'inactive') (b.actualKeys as number[]).push(1)
    expect(townStateProblems([a, b]).length).toBeGreaterThan(0)
  })
})
