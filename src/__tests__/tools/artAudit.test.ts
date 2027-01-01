import { afterEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
// @ts-expect-error Node-only offline tool
import { digest, importCaptures, makePlan, makeTask, reviewTemplate, summarize } from '../../../tools/art-audit/audit.mjs'

// @ts-expect-error Node-only import adapter
import { adoptCorrections, adoptReviews, readCSV } from '../../../tools/art-audit/adopt.mjs'

// @ts-expect-error Node-only content-fingerprint bridge
import { mergeCaptureSets } from '../../../tools/art-audit/batches.mjs'

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true })))
const revision = 'a'.repeat(40)
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'cw-art-review-')); dirs.push(root)
  const inventory = { revision, stations: [{ id: 'hub', open: true, tier: 'hub' }, { id: 'end', open: true }], legs: [{ fromStationId: 'hub', toStationId: 'end', lengthM: 20000.4 }], windows: [{ id: 'first', kind: 'main', leg: 'hub', to: 'end', fromM: 0, toM: 20000.4 }] }
  const sample = { id: 'at-end', kind: 'main', leg: 'hub', to: 'end', metres: 20000, heading: 1, windowIds: ['first'] }
  const plan = makePlan(inventory, [sample])
  const townStates = Array.from({ length: 2 }, () => ({ active: false, line: null, past: 0, tileM: 3000, showM: 5000, wantedKeys: [], actualKeys: [], missingKeys: [], pendingKeys: [], tiles: [], ready: true }))
  const frames = ['left', 'right'].map((side, i) => {
    const file = `${side}.jpg`; writeFileSync(join(root, file), `distinct-test-photo-${side}`)
    const direction = side === 'left' ? [1, 0, 0] : [-1, 0, 0]
    const worldReadyProof = { townStates: structuredClone(townStates), ready: true, referenceS: 120, chunkLengthM: 60, centerChunk: 2, windowHeading: 1, motionHeading: 1, expectedChunkKeys: [1, 2, 3], actualChunkKeys: [1, 2, 3], missingChunkKeys: [], unmountedChunkKeys: [], pendingChunkKeys: [], corridorStage: 0, forestCenter: 2, forestTargetKeys: [2], forestMissingKeys: [], forestPending: 0, forestStale: 0, forestNeedsRepack: false, trackWantedKeys: ['120'], trackMissingKeys: [], trackWork: false, trackSleepersStale: false, compilesPending: 0, stationManagerSettled: true, versions: { terrain: true, forestBuiltUp: true, forestHouses: true, nearTrack: true } }
    return { motion: { s: 120 }, hudAfterScreenshot: { text: 'At End · 0 m', station: 'end', distanceM: 0 }, side, file, sha256: digest(readFileSync(join(root, file))), submitted: { frame: 20 + i * 5, serial: 1 + i, camera: 'window-camera', direction, worldReadyProof }, frame: 21 + i * 5,
      kitState: { pending: false, progress: 1 }, profile: { cameraMode: 'window', fadeActive: false }, visual: { cameraMode: 'window' }, cabinOff: true,
      seatLabel: 'Window · Forward', eyeAboveRail: 2.47, fov: 54, readout: 'At End · 0 m', carRailS: 19906, heading: 1, wanted: direction, tangent: [0, 0, 1] }
  })
  const record = { revision, sourceState: { revision, tree: 'b'.repeat(40), workingDiffSha256: 'c'.repeat(64), packIndexSha256: 'd'.repeat(64) }, sample, qualified: true, errors: [], located: { frame: 10 },
    settled: { scene: { ready: true, townStates: structuredClone(townStates) }, frame: 15, backend: 'WebGPU', legReady: true, chunksLoading: false, kits: [{ id: 'hub', state: 'ready', reveal: 1 }], towns: [{ pending: 0, jobs: 0, revealing: 0 }] }, frames }
  const captures = importCaptures(plan, [record], root)
  return { root, inventory, sample, plan, record, captures }
}
function review(f: ReturnType<typeof fixture>, role: string, reviewer = role) {
  const data = reviewTemplate(f.plan, f.captures, makeTask(f.plan, 'segment:first', role, reviewer))
  for (const entry of data.entries) Object.assign(entry, { visuallyInspected: true, checkedAt: '2026-12-28T12:00:00Z', status: role === 'verifier' ? 'decided' : 'reviewed', summary: 'Inspected all quadrants and HUD; no visible issue in this synthetic fixture.' })
  return data
}

describe('offline passenger review coverage', () => {
  it('revalidates native eye inputs in reports and asks for raw reimport of an old height rejection', () => {
    const f = fixture()
    for (const frame of f.record.frames) {
      const left = frame.side === 'left', sign = left ? 1 : -1
      Object.assign(frame, { eyeAboveRail: 4.4, pose: [.75, 2.47, -.8, 0, -sign * Math.SQRT1_2, 0, Math.SQRT1_2],
        eyeWorld: [.75, 2.47, -.8], carRailWorldPos: [0, 0, 0], originOffset: [1000, 0, 2000], carriage: 'lounge', seatIndex: 0 })
      Object.assign(frame.submitted, { matrixWorld: [0, 0, sign, 0, 0, 1, 0, 0, -sign, 0, 0, 0, -999.25, 2.47, -2000.8, 1] })
    }
    const captures = importCaptures(f.plan, [f.record], f.root)
    expect(summarize(f.plan, captures, [], f.root).metrics.captured).toBe(2)
    // An older empty issues array is not sufficient when preserved native inputs disagree.
    captures.captures[0].eyeProof.carRailWorldPos[1] += 1
    expect(summarize(f.plan, captures, [], f.root).metrics.captured).toBe(1)
    delete captures.captures[0].eyeProof
    captures.captures[0].issues = ['eye-pose-missing']
    const report = summarize(f.plan, captures, [], f.root)
    expect(report.gaps[0].reasons).toContain('eye-proof-reimport-required')
    expect(report.gaps[0].reasons).not.toContain('eye-pose-missing')
    expect(report.metrics.captured).toBe(1)
  })

  it('accepts a rounded endpoint, prioritizes a hub, and counts the same image once across station/window tasks', () => {
    const f = fixture()
    expect(f.plan.packages[0].id).toBe('station:hub')
    expect(f.plan.packages.find((p: { id: string }) => p.id === 'segment:first').sampleIds).toEqual(['at-end'])
    const reviews = ['finder', 'ref', 'verifier'].map(role => review(f, role))
    const overlap = structuredClone(reviews[0]); overlap.task = makeTask(f.plan, 'station:end', 'finder', 'finder')
    const report = summarize(f.plan, f.captures, [...reviews, overlap], f.root)
    expect(report.metrics).toMatchObject({ planned: 2, captured: 2, reviewed: 2, needsRecheck: 0, decided: 2 })
    // The empty departure package remains a visible coverage gap, even though both available sides are decided.
    expect(report.complete).toBe(false)
    expect(report.packages.find((p: { id: string }) => p.id === 'station:hub').planned).toBe(0)
  })

  it('does not call capture or an untouched template an inspection, and reports a missing right side', () => {
    const f = fixture(); f.record.frames.pop()
    const captures = importCaptures(f.plan, [f.record], f.root)
    const template = reviewTemplate(f.plan, captures, makeTask(f.plan, 'segment:first', 'finder', 'alice'))
    const report = summarize(f.plan, captures, [template], f.root)
    expect(report.metrics).toMatchObject({ captured: 1, reviewed: 0, decided: 0 })
    expect(report.badReviews).toEqual([])
    expect(report.gaps.find((g: { side: string }) => g.side === 'right').reasons).toContain('missing-side')
  })

  it('collapses overlapping sample aliases and keeps both window memberships without doubling coverage', () => {
    const f = fixture()
    const plan = makePlan(f.inventory, [f.sample, { ...f.sample, id: 'other-window', windowIds: ['second'] }])
    expect(plan.samples).toHaveLength(1)
    expect(plan.samples[0].aliases).toEqual(['at-end', 'other-window'])
    expect(plan.samples[0].windowIds).toEqual(['first', 'second'])
  })

  it.each(['old frame', 'old side', 'wrong direction', 'unready', 'wrong version', 'duplicate', 'hash changed'])('rejects %s evidence instead of calling it captured', fault => {
    const f = fixture()
    if (fault === 'old frame') f.record.frames[0].submitted.frame = 10
    if (fault === 'old side') f.record.frames[1].submitted.serial = 1
    if (fault === 'wrong direction') f.record.frames[1].submitted.direction = [1, 0, 0]
    if (fault === 'unready') f.record.settled.kits[0].reveal = 0.5
    if (fault === 'wrong version') f.record.revision = 'f'.repeat(40)
    if (fault === 'duplicate') { f.record.frames[1].file = f.record.frames[0].file; f.record.frames[1].sha256 = f.record.frames[0].sha256 }
    if (fault === 'hash changed') writeFileSync(join(f.root, 'left.jpg'), 'changed')
    const captures = importCaptures(f.plan, [f.record], f.root)
    const report = summarize(f.plan, captures, [], f.root)
    expect(report.metrics.captured).toBeLessThan(2)
    expect(report.complete).toBe(false)
  })

  it('invalidates changed images and explicit retakes even after a completed inspection', () => {
    const f = fixture(), reviews = ['finder', 'ref', 'verifier'].map(role => review(f, role))
    f.captures.invalidations.push({ sampleId: f.sample.id, side: 'right', reason: 'pack rebuilt' })
    writeFileSync(join(f.root, 'left.jpg'), 'replaced')
    const report = summarize(f.plan, f.captures, reviews, f.root)
    expect(report.metrics.decided).toBe(0)
    expect(report.gaps.flatMap((g: { reasons: string[] }) => g.reasons)).toContain('image-changed')
    expect(report.gaps.flatMap((g: { reasons: string[] }) => g.reasons)).toContain('invalidated-retake')
  })

  it('requires independent roles and explicit visual inspection for a decision', () => {
    const f = fixture(), reviews = ['finder', 'ref', 'verifier'].map(role => review(f, role, 'same-person'))
    expect(summarize(f.plan, f.captures, reviews, f.root).metrics.decided).toBe(0)
    const independent = ['finder', 'ref', 'verifier'].map(role => review(f, role))
    independent[2].entries[0].visuallyInspected = false
    expect(summarize(f.plan, f.captures, independent, f.root).metrics.decided).toBe(1)
  })

  it('does not merge physical conflicts with projection suspicions, and needs neighbor/side evidence to decide a cause', () => {
    const f = fixture(), r = review(f, 'verifier')
    const others = [review(f, 'finder'), review(f, 'ref')]
    const finding = { id: 'wall', category: 'physical-conflict', severity: 'P1', confidence: 'medium', causeKey: 'retaining-wall', object: 'wall-123', impact: 'Possible rail obstruction', recommendation: 'Check clearance against measured data', evidence: 'Visible overlap in the lower left', box: [0.1, 0.2, 0.3, 0.4], verdict: 'confirmed', crossChecks: [] }
    r.entries[0].findings.push(finding)
    let report = summarize(f.plan, f.captures, [...others, r], f.root)
    expect(report.findings[0].verdict).toBe('needs-recheck')
    finding.crossChecks = [{ sampleId: f.sample.id, side: 'right', imageSha256: f.record.frames[1].sha256, note: 'Opposite side shows clear space under the deck' }] as never[]
    r.entries[1].findings.push({ ...finding, id: 'illusion', category: 'projection-illusion', verdict: 'dismissed' })
    report = summarize(f.plan, f.captures, [...others, r], f.root)
    expect(report.findings).toHaveLength(2)
    expect(report.findings.find((g: { category: string }) => g.category === 'physical-conflict').verdict).toBe('confirmed')
    r.entries[0].findings[0].box = [0.9, 0.5, 0.5, 0.4]
    expect(summarize(f.plan, f.captures, [...others, r], f.root).badReviews).toHaveLength(1)
  })

  it('can complete a fully covered small package without treating bad reviews as approvals', () => {
    const f = fixture()
    f.inventory.stations[0].open = false
    f.plan = makePlan(f.inventory, [f.sample])
    f.captures = importCaptures(f.plan, [f.record], f.root)
    const reviews = ['finder', 'ref', 'verifier'].map(role => review(f, role))
    expect(summarize(f.plan, f.captures, reviews, f.root).complete).toBe(true)
    reviews[2].task.revision = 'f'.repeat(40)
    const bad = summarize(f.plan, f.captures, reviews, f.root)
    expect(bad.complete).toBe(false)
    expect(bad.badReviews).toHaveLength(1)
  })

  it('preserves one-frame HUD lag and allows an image-bound visual reread without rewriting the record', () => {
    const f = fixture()
    f.record.frames[0].readout = 'To End · 2.969 km'
    f.record.frames[1].readout = 'To End · 2.919 km'
    f.record.frames[0].hudAfterScreenshot.text = f.record.frames[0].readout
    f.record.frames[1].hudAfterScreenshot.text = f.record.frames[1].readout
    const captures = importCaptures(f.plan, [f.record], f.root)
    expect(summarize(f.plan, captures, [], f.root).gaps[0].reasons).toContain('hud-disagreement')
    const corrections = captures.captures.map((c: { sampleId: string; side: string; imageSha256: string; hud: string }) => ({ sampleId: c.sampleId, side: c.side, imageSha256: c.imageSha256, anomaly: 'hud-disagreement', recorded: c.hud, observed: 'To End · 2.919 km', expected: 'To End · 2.919 km', pixelStatus: 'correct', visuallyVerified: true, reviewer: 'rereader', checkedAt: '2026-12-28T18:00:00Z', note: 'Original image read by eye; the left record lags one frame' }))
    const report = summarize(f.plan, captures, [], f.root, corrections)
    expect(report.metrics.captured).toBe(2)
    expect(report.anomalies[0].hud).toBe('To End · 2.969 km')
    corrections[0].imageSha256 = 'f'.repeat(64)
    expect(summarize(f.plan, captures, [], f.root, corrections).metrics.captured).toBe(1)
  })

  it('keeps planned traversal separate from actual standing direction and counts repeated poses once', () => {
    const f = fixture()
    const back = { ...f.sample, id: 'return-at-end', heading: -1 }
    const plan = makePlan(f.inventory, [f.sample, back])
    const second = structuredClone(f.record); second.sample = back
    for (const frame of second.frames) {
      frame.file = `return-${frame.file}`; writeFileSync(join(f.root, frame.file), frame.file)
      frame.sha256 = digest(readFileSync(join(f.root, frame.file)))
    }
    const captures = importCaptures(plan, [f.record, second], f.root)
    const report = summarize(plan, captures, [], f.root)
    expect(captures.captures[2]).toMatchObject({ heading: 1, plannedHeading: -1 })
    expect(report.anomalies.some((a: { anomalies: string[] }) => a.anomalies.includes('repeated-standing-pose'))).toBe(true)
    expect(report.metrics).toMatchObject({ plannedIds: 4, planned: 4, captured: 2, independentViews: 2 })
    expect(report.gaps.flatMap((g: { reasons: string[] }) => g.reasons)).toContain('planned-direction-normalized')
  })

  it('carries invalidated evidence into a reimport until a different original is captured', () => {
    const f = fixture()
    f.captures.invalidations.push({ sampleId: f.sample.id, side: 'left', imageSha256: f.record.frames[0].sha256, reason: 'retake required' })
    let captures = importCaptures(f.plan, [f.record], f.root, f.captures)
    expect(summarize(f.plan, captures, [], f.root).metrics.captured).toBe(1)
    writeFileSync(join(f.root, 'left.jpg'), 'genuinely new synthetic capture')
    f.record.frames[0].sha256 = digest(readFileSync(join(f.root, 'left.jpg')))
    captures = importCaptures(f.plan, [f.record], f.root, f.captures)
    expect(summarize(f.plan, captures, [], f.root).metrics.captured).toBe(2)
  })

  it('adopts quoted CSV and both bbox forms without upgrading external findings to decisions', () => {
    const f = fixture()
    const csv = `sampleId,side,originalImage,sha256,revision,method,conclusion,reviewedAt\n${f.sample.id},left,left.jpg,${f.record.frames[0].sha256},${revision},原图展开,"看过,仍待复核",2026-12-28T18:00:00Z\n`
    const rows = readCSV(csv)
    expect(rows[0].conclusion).toBe('看过,仍待复核')
    const source = { id: 'external-1', sampleId: f.sample.id, side: 'left', category: '材质 / 美术质感', severity: 'P3', confidence: { visible: 0.9 }, title: 'flat surface', bbox: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, passengerImpact: 'Visible material mismatch', recommendation: 'Compare source photo', visibleEvidence: 'Flat area', evidence: [] }
    const bundle = adoptReviews(f.plan, f.captures, rows, [source], 'finder', 'external-team')
    const entry = bundle.reviews[0].entries[0]
    expect(entry.findings[0]).toMatchObject({ box: [0.1, 0.2, 0.3, 0.4], severity: 'P2', verdict: 'needs-recheck', external: { severity: 'P3' } })
    source.bbox = [0.1, 0.2, 0.3, 0.4] as never
    expect(adoptReviews(f.plan, f.captures, rows, [source], 'ref', 'other-team').reviews[0].entries[0].findings[0].box).toEqual(entry.findings[0].box)
    const report = summarize(f.plan, f.captures, bundle.reviews, f.root)
    expect(report.metrics.declaredReviewed).toBe(1)
    expect(report.metrics.decided).toBe(0)
  })

  it('keeps stale HUD pixels blocked even with a reassuring explanation, while preserving the unaffected side', () => {
    const f = fixture()
    const source = [{ id: f.sample.id, side: 'left', expected: 'At End · 0 m', pixelReadout: 'To End · 50 m', pixelStatus: 'HUD pixels stale; scenery pose valid; supplemental pair pending', verifiedBy: 'manual review', evidence: f.record.frames.map(c => ({ side: c.side, file: c.file })) }]
    const corrections = adoptCorrections(f.captures, source, '2026-12-28T18:00:00Z', 'rereader')
    const report = summarize(f.plan, f.captures, [], f.root, corrections)
    expect(report.metrics.captured).toBe(1)
    expect(report.gaps.find((g: { side: string }) => g.side === 'left').reasons).toContain('hud-pixels-stale')
    expect(report.gaps.find((g: { side: string }) => g.side === 'right').reasons).not.toContain('hud-pixels-stale')
  })

  it('keeps conflicting reviewer severities visible instead of choosing the favorable one', () => {
    const f = fixture(), a = review(f, 'finder'), b = review(f, 'ref')
    const finding = { id: 'first', category: 'physical-conflict', severity: 'P1', confidence: 'low', causeKey: 'wall', object: 'wall', impact: 'Visible overlap', recommendation: 'Check geometry', evidence: 'Lower left', box: [0.1, 0.2, 0.3, 0.4], verdict: 'needs-recheck', crossChecks: [] }
    a.entries[0].findings.push(finding)
    b.entries[0].findings.push({ ...finding, id: 'second', severity: 'P2' })
    const report = summarize(f.plan, f.captures, [a, b], f.root)
    expect(report.reviewConflicts).toHaveLength(1)
    expect(report.metrics.reviewOverlap).toBe(2)
    expect(report.complete).toBe(false)
  })

  it('splits special turnback samples into their existing windows without inventing a main-loop coordinate', () => {
    const f = fixture()
    const plan = makePlan({ ...f.inventory, sections: [['hub', 'end']], branches: [{ id: 'turnback', anchor: 'hub', direction: -1, minD: -50.4, maxD: 0 }], windows: [{ id: 'branch-window', kind: 'branch', leg: 'turnback', fromM: -50.4, toM: 0 }] }, [{ id: 'branch-end', kind: 'branch', leg: 'turnback', metres: 50, back: false, d: -1200, anchorStation: 'hub', anchorDistanceM: 1234, windowIds: ['branch-window'] }])
    expect(plan.packages.find((p: { id: string }) => p.id === 'segment:branch-window').sampleIds).toEqual(['branch-end'])
    expect(plan.samples[0]).toMatchObject({ pathOffsetM: 50, d: -1200, anchorDistanceM: 1234, heading: null })
  })

  it('assigns branch approaches by named route endpoints and path distance, independent of geographic order', () => {
    const stations = ['waterville', 'freeport', 'boston', 'brunswick', 'portland'].map(id => ({ id, open: true }))
    const branches = [
      { id: 'allston-west', anchor: 'boston', minD: 0, maxD: 6000, direction: 1, next: 1 },
      { id: 'allston-north', anchor: 'boston', minD: -24000, maxD: 0, direction: -1, next: 1 },
      { id: 'portland-spur', anchor: 'portland', minD: -1000, maxD: 0, direction: 1, next: 3 },
      { id: 'mountain-coast', anchor: 'portland', minD: -9000, maxD: 0, direction: -1, next: 3 },
      { id: 'coast-extension', anchor: 'freeport', minD: -15000, maxD: 0, direction: -1, next: 0 }
    ]
    const windows = branches.map(b => ({ id: b.id, kind: 'branch', leg: b.id, fromM: b.minD, toM: b.maxD }))
    const point = (id: string, leg: string, anchorDistanceM: number, pathOffsetM: number, back = false) => ({ id, kind: 'branch', leg, d: -999999, s: 999999999, metres: pathOffsetM, pathOffsetM, anchorStation: branches.find(b => b.id === leg)!.anchor, anchorDistanceM, back, windowIds: [leg] })
    const samples = [point('bos-out', 'allston-west', 5000, 1000), point('bos-return', 'allston-west', 5000, 1000, true), point('outside', 'allston-north', 5000.000001, 1), point('ptc-in', 'allston-north', 30000, 24000), point('ptc-out', 'portland-spur', 0, 1000), point('free-in', 'mountain-coast', 10000, 9000), point('free-out', 'coast-extension', 0, 0), point('bru-in', 'coast-extension', 15000, 15000)]
    const plan = makePlan({ revision, stations, branches, windows, legs: [], sections: [['boston', 'portland', 'freeport', 'brunswick'], ['waterville']] }, samples)
    const ids = (station: string) => plan.packages.find((p: { id: string }) => p.id === `station:${station}`).sampleIds
    expect(ids('boston')).toEqual(['bos-out', 'bos-return'])
    expect(ids('portland')).toEqual(['ptc-in', 'ptc-out'])
    expect(ids('freeport')).toEqual(['free-in', 'free-out'])
    expect(ids('brunswick')).toEqual(['bru-in'])
    expect(ids('waterville')).toEqual([])
    const assigned = plan.packages.filter((p: { kind: string }) => p.kind === 'special').flatMap((p: { sampleIds: string[] }) => p.sampleIds)
    expect(new Set(assigned).size).toBe(samples.length)
    expect(assigned).toHaveLength(samples.length)
    const disconnected = makePlan({ revision, stations, branches, windows, legs: [], sections: [['boston'], ['portland', 'freeport', 'brunswick']] }, samples)
    expect(disconnected.branchCoverageGaps).toHaveLength(1)
    expect(disconnected.packages.find((p: { id: string }) => p.id === 'station:portland').sampleIds).not.toContain('ptc-in')
  })

  it('uses captureRunId only as a frame namespace while still detecting changed content hashes', () => {
    const f = fixture(), later = structuredClone(f.record)
    Object.assign(f.record.sourceState, { captureRunId: 'first' }); Object.assign(later.sourceState, { captureRunId: 'second' })
    const captures = importCaptures(f.plan, [f.record, later], f.root)
    expect(captures.captures.every((c: { issues: string[] }) => c.issues.length === 0)).toBe(true)
    later.sourceState.packIndexSha256 = 'e'.repeat(64)
    expect(importCaptures(f.plan, [f.record, later], f.root).rejected.some((r: { issues: string[] }) => r.issues.includes('wrong-source-state'))).toBe(true)
  })

  it('shares the identical Chicago stop pose across adjoining legs without fabricating a second view', () => {
    const f = fixture(), other = { ...f.sample, id: 'other-leg-stop', leg: 'end', to: 'next', metres: 0 }
    const plan = makePlan({ ...f.inventory, stations: [{ id: 'end', open: true }], legs: [...f.inventory.legs, { fromStationId: 'end', toStationId: 'next', lengthM: 10000 }] }, [f.sample, other])
    const second = structuredClone({ ...f.record, sample: other })
    for (const frame of second.frames) frame.seatLabel = 'Window · Backward'
    const captures = importCaptures(plan, [f.record, second], f.root)
    const report = summarize(plan, captures, [], f.root)
    expect(report.metrics).toMatchObject({ plannedIds: 4, captured: 4, independentImages: 2, independentViews: 2 })
    expect(captures.captures.every((c: { anomalies: string[] }) => c.anomalies.includes('shared-identical-view'))).toBe(true)
  })

  it('bridges only evidenced scene-index differences and preserves unrelated frames', () => {
    const f = fixture(), freshRecord = structuredClone(f.record)
    freshRecord.sourceState.packIndexSha256 = 'e'.repeat(64)
    const old = importCaptures(f.plan, [f.record], f.root), fresh = importCaptures(f.plan, [freshRecord], f.root)
    const indexProof = { revision, filesCompared: 359, oldIndexSHA256: old.sourceState.packIndexSha256, newIndexSHA256: fresh.sourceState.packIndexSha256, changed: [{ id: 'unrelated-station', kind: 'scene', old: '1'.repeat(12), new: '2'.repeat(12) }] }
    const byteProof = { revision, filesPerVersion: 359, totalBytesRead: 1000, invalidIndexEntries: [], actualDifferences: [{ id: 'unrelated-station', k: 'scene', oldSHA256: '1'.repeat(64), newSHA256: '2'.repeat(64) }] }
    const merged = mergeCaptureSets(f.plan, [old, fresh], indexProof, byteProof)
    expect(merged.captures).toHaveLength(2)
    expect(merged.captures.every((c: { issues: string[] }) => !c.issues.length)).toBe(true)
    expect(merged.compatibility.indexProofDigest).toBe(digest(indexProof))
    const emptyFresh = { ...fresh, captures: [] }
    old.captures[0].usedPackIds = ['unrelated-station']
    old.captures[1].usedPackIds = null
    const blocked = mergeCaptureSets(f.plan, [old, emptyFresh], indexProof, byteProof)
    expect(blocked.captures[0].issues).toContain('incompatible-asset-use')
    expect(blocked.captures[1].issues).toContain('unknown-asset-use')
    expect(() => mergeCaptureSets(f.plan, [old, fresh], indexProof, { ...byteProof, actualDifferences: [] })).toThrow()
    expect(() => mergeCaptureSets(f.plan, [old, { ...fresh, sourceState: { ...fresh.sourceState, tree: 'f'.repeat(40) } }], indexProof, byteProof)).toThrow()
  })

  it('rechecks legacy ledgers and keeps supplemental diagnostic rows outside planned totals', () => {
    const f = fixture()
    delete f.captures.captures[0].readiness
    expect(summarize(f.plan, f.captures, [], f.root).metrics.captured).toBe(1)
    const extra = { ...f.record, sample: { ...f.sample, id: 'diagnostic-only' } }
    const imported = importCaptures(f.plan, [f.record, extra], f.root)
    expect(imported.rejected[0]).toMatchObject({ scope: 'supplemental-not-in-plan', sampleId: 'diagnostic-only' })
    expect(summarize(f.plan, imported, [], f.root).metrics.planned).toBe(2)
  })

  it.each(['scene', 'left', 'right'])('revalidates %s town proof in an existing ledger instead of trusting empty issues', scope => {
    const f = fixture()
    const c = f.captures.captures.find((c: { side: string }) => c.side === (scope === 'right' ? 'right' : 'left'))
    if (scope === 'scene') delete c.sceneTownStates
    else delete c.readiness.submitted.worldReadyProof.townStates
    const report = summarize(f.plan, f.captures, [], f.root)
    expect(report.metrics.captured).toBe(1)
    expect(report.gaps.some((g: { reasons: string[] }) => g.reasons.some(i => i.includes('town-proof-missing')))).toBe(true)
  })

  it('runs the local CLI offline, emits a readable gap report, rejects overwrite and returns 2 for incomplete coverage', () => {
    const f = fixture(), cli = 'tools/art-audit/cli.mjs'
    for (const [file, data] of [['plan.json', f.plan], ['captures.json', f.captures]] as const) writeFileSync(join(f.root, file), JSON.stringify(data))
    mkdirSync(join(f.root, 'reviews'))
    const result = spawnSync(process.execPath, [cli, 'report', '--plan', join(f.root, 'plan.json'), '--captures', join(f.root, 'captures.json'), '--images', f.root, '--reviews', join(f.root, 'reviews'), '--out', join(f.root, 'report.md'), '--check'], { encoding: 'utf8' })
    expect(result.status).toBe(2)
    expect(readFileSync(join(f.root, 'report.md'), 'utf8')).toContain('INCOMPLETE')
    expect(() => execFileSync(process.execPath, [cli, 'plan', '--out', join(f.root, 'plan.json')], { stdio: 'pipe' })).toThrow()
  })
})
