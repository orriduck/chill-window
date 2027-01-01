import { describe, expect, it } from 'vitest'
// @ts-expect-error Node-only evidence validator
import { readinessProblems } from '../../../tools/art-audit/readiness.mjs'
function frame() {
  return { motion: { s: 120 }, heading: 1, readout: 'To End · 1.000 km', hudAfterScreenshot: { text: 'To End · 1.000 km', station: 'end', distanceM: 1000 }, submitted: { worldReadyProof: {
    townStates: Array.from({ length: 2 }, () => ({ active: false, line: null, past: 0, tileM: 3000, showM: 5000, wantedKeys: [], actualKeys: [], missingKeys: [], pendingKeys: [], tiles: [], ready: true })), ready: true, referenceS: 120, chunkLengthM: 60, centerChunk: 2, windowHeading: 1, motionHeading: 1,
    expectedChunkKeys: [1, 2, 3], actualChunkKeys: [1, 2, 3, 4], missingChunkKeys: [], unmountedChunkKeys: [], pendingChunkKeys: [] as number[], corridorStage: 0,
    forestCenter: 2, forestTargetKeys: [2, 3], forestMissingKeys: [], forestPending: 0, forestStale: 0, forestNeedsRepack: false,
    trackWantedKeys: ['120'], trackMissingKeys: [], trackWork: false, trackSleepersStale: false, compilesPending: 0, stationManagerSettled: true,
    versions: { terrain: true, forestBuiltUp: true, forestHouses: true, nearTrack: true }
  } } }
}
describe('submitted native world readiness', () => {
  it('accepts a complete dynamic target set without requiring 49 chunks', () => expect(readinessProblems(frame())).toEqual([]))
  it('keeps legacy photographs ineligible when their proof collection is missing', () => expect(readinessProblems({})).toEqual(['world-proof-missing']))
  it.each(['ready', 'coverage', 'queue', 'version', 'repack', 'HUD'])('rejects explicit %s contradictions even with a positive summary', fault => {
    const f = frame(), p = f.submitted.worldReadyProof
    if (fault === 'ready') p.ready = false
    if (fault === 'coverage') p.actualChunkKeys = [2, 3]
    if (fault === 'queue') p.pendingChunkKeys = [2]
    if (fault === 'version') p.versions.terrain = false
    if (fault === 'repack') p.forestNeedsRepack = true
    if (fault === 'HUD') f.hudAfterScreenshot.text = 'To End · 2.000 km'
    expect(readinessProblems(f).length).toBeGreaterThan(0)
  })
  it('allows only accounted stale keys outside the current visible target', () => {
    const f = frame(), p = f.submitted.worldReadyProof as typeof f.submitted.worldReadyProof & { forestStaleMountedKeys: number[]; forestStaleUnloadedKeys: number[] }
    p.forestStale = 2; p.forestStaleMountedKeys = []; p.forestStaleUnloadedKeys = [80, 81]
    expect(readinessProblems(f)).toEqual([])
    p.forestStaleMountedKeys = [2]; p.forestStaleUnloadedKeys = [80]
    expect(readinessProblems(f)).toContain('world-visible-forest-stale')
    p.forestStaleMountedKeys = []; p.forestStaleUnloadedKeys = [2, 80]
    expect(readinessProblems(f)).toContain('world-visible-forest-stale')
  })
  it('accepts same-object freshly rebuilt tags separately from genuinely stale mounted keys', () => {
    const f = frame(), p = f.submitted.worldReadyProof as typeof f.submitted.worldReadyProof & { forestFreshRebuiltTaggedKeys: number[]; forestStaleMountedKeys: number[]; forestStaleUnloadedKeys: number[] }
    p.forestStale = 2; p.forestFreshRebuiltTaggedKeys = [2]; p.forestStaleMountedKeys = []; p.forestStaleUnloadedKeys = [80]
    expect(readinessProblems(f)).toEqual([])
    p.forestStaleMountedKeys = [2]
    expect(readinessProblems(f)).toContain('world-stale-classification-conflict')
    p.forestStaleMountedKeys = []; p.versions.forestBuiltUp = false
    expect(readinessProblems(f)).toContain('world-version-mismatch')
  })
  it('uses processed native track versions instead of a historical neighbor-key flag', () => {
    const f = frame(), p = f.submitted.worldReadyProof as typeof f.submitted.worldReadyProof & { realTrackVersion: number; registeredRealTrackVersion: number }
    p.realTrackVersion = 7; p.registeredRealTrackVersion = 7; p.versions.nearTrack = false
    expect(readinessProblems(f)).toEqual([])
    p.registeredRealTrackVersion = 6
    expect(readinessProblems(f)).toContain('world-real-track-version')
  })
  it('rejects unscoped stale counts and missing native collections', () => {
    const f = frame(); f.submitted.worldReadyProof.forestStale = 1
    expect(readinessProblems(f)).toContain('world-stale-scope-unknown')
    delete (f.submitted.worldReadyProof as Partial<typeof f.submitted.worldReadyProof>).forestTargetKeys
    expect(readinessProblems(f)).toContain('world-forest-targets')
  })
})
