import { describe, expect, it } from 'vitest'
// @ts-expect-error Node-only offline proof validator
import { eyeEvidence, eyePoseProblems } from '../../../tools/art-audit/eye.mjs'

function nativeEye() {
  return { seatLabel: 'Window', fov: 54, eyeAboveRail: 4.4, carriage: 'lounge', seatIndex: 0, seat: { i: 0, label: 'Window' },
    visual: { activeCarriage: 'lounge' }, pose: [.75, 2.47, -.8, 0, 0, 0, 1, 0, 100], eyeWorld: [100.75, 12.47, 199.2],
    carRailWorldPos: [100, 10, 200], originOffset: [90, 0, 180], tangent: [0, 0, 1],
    submitted: { direction: [0, 0, -1], matrixWorld: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10.75, 12.47, 19.2, 1] } }
}

describe('actual carriage eye proof', () => {
  it('accepts the real eye below 4m despite a higher historical reference, without inventing an explicit height', () => {
    const f = nativeEye(), saved = eyeEvidence(f)
    expect(eyePoseProblems(saved)).toEqual([])
    expect(saved).not.toHaveProperty('eyeAboveCarRail')
    expect(eyePoseProblems({ ...saved, eyeAboveCarRail: 2.47 })).toEqual([])
  })

  it('accepts a pitched carriage with a normalized local camera quaternion and nonzero floating origin', () => {
    const f = nativeEye(), angle = .03, c = Math.cos(angle), s = Math.sin(angle)
    f.eyeWorld = [100.75, 10 + c * 2.47 + s * .8, 200 + s * 2.47 - c * .8]
    f.submitted.matrixWorld = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, ...f.eyeWorld.map((v, i) => v - f.originOffset[i]), 1]
    f.submitted.direction = [0, s, -c]
    f.tangent = [0, s, c]
    expect(eyePoseProblems(eyeEvidence(f))).toEqual([])
    f.tangent = f.tangent.map(v => -v)
    expect(eyePoseProblems(eyeEvidence(f))).toEqual([])
  })

  it('retains the historical rule for an entirely legacy proof, but reference alone cannot bypass it', () => {
    expect(eyePoseProblems({ seatLabel: 'Window', fov: 54, eyeAboveRail: 2.47 })).toEqual([])
    expect(eyePoseProblems({ seatLabel: 'Window', fov: 54, eyeAboveRail: 4.4 })).toContain('eye-pose-missing')
    expect(eyePoseProblems({ eyeAboveRail: 2.47 })).toContain('eye-pose-missing')
    expect(eyePoseProblems({ seatLabel: 'Window', fov: 54, eyeAboveRail: 2.47, eyeAboveCarRail: 2.47 })).toContain('eye-proof-incomplete')
  })

  it.each(['pose', 'eyeWorld', 'carRailWorldPos', 'originOffset', 'tangent', 'carriage', 'seatIndex', 'matrixWorld'])('rejects partial native evidence missing %s rather than falling back', key => {
    const f = eyeEvidence(nativeEye()); f.eyeAboveRail = 2.47
    if (key === 'matrixWorld') delete f.submitted.matrixWorld
    else delete f[key]
    expect(eyePoseProblems(f)).toContain('eye-proof-incomplete')
  })

  it.each(['pose', 'rail', 'submitted eye', 'world eye', 'origin', 'quaternion', 'matrix', 'carriage', 'seat'])('rejects forged %s', fault => {
    const f = nativeEye()
    if (fault === 'pose') f.pose[1] += 1
    if (fault === 'rail') f.carRailWorldPos[0] += 1
    if (fault === 'submitted eye') f.submitted.matrixWorld[12] += 1
    if (fault === 'world eye') f.eyeWorld[0] += 1
    if (fault === 'origin') f.originOffset[0] += 1
    if (fault === 'quaternion') f.pose[6] = 2
    if (fault === 'matrix') f.submitted.matrixWorld[0] = -1
    if (fault === 'carriage') f.visual.activeCarriage = 'sleeper'
    if (fault === 'seat') f.seat.i = 1
    expect(eyePoseProblems(eyeEvidence(f)).length).toBeGreaterThan(0)
  })

  it.each([null, '2.47', NaN, Infinity, -Infinity, 0, -1, 4, 4.01])('rejects explicit carriage height %s inconsistent with measured height', h => {
    expect(eyePoseProblems({ ...eyeEvidence(nativeEye()), eyeAboveCarRail: h })).toContain('eye-car-height-mismatch')
  })

  it.each([null, '2.47', NaN, Infinity, -Infinity, 0, -1, 4, 4.01])('rejects local eye height %s', h => {
    const f = eyeEvidence(nativeEye()); f.pose[1] = h
    expect(eyePoseProblems(f).length).toBeGreaterThan(0)
  })

  it.each([null, '0', NaN, Infinity, -Infinity])('rejects nonnumeric original geometry and reference %s', value => {
    for (const key of ['eyeWorld', 'carRailWorldPos', 'originOffset']) {
      const f = eyeEvidence(nativeEye()); f[key][0] = value
      expect(eyePoseProblems(f)).toContain('eye-proof-incomplete')
    }
    expect(eyePoseProblems({ ...eyeEvidence(nativeEye()), eyeAboveRail: value })).toContain('eye-reference-invalid')
  })

  it('bounds both actual world height and bogie-chord tolerance, retaining the original 4m ceiling', () => {
    const f = eyeEvidence(nativeEye())
    f.carRailWorldPos[0] += .12; f.carRailWorldPos[1] += .01
    expect(eyePoseProblems(f)).toEqual([])
    f.carRailWorldPos[0] += .1
    expect(eyePoseProblems(f)).toContain('eye-rail-point-mismatch')
    const vertical = eyeEvidence(nativeEye()); vertical.carRailWorldPos[1] += .051
    expect(eyePoseProblems(vertical)).toContain('eye-rail-point-mismatch')
    for (const h of [0, 4]) {
      const raised = eyeEvidence(nativeEye()); raised.eyeWorld[1] = raised.carRailWorldPos[1] + h
      expect(eyePoseProblems(raised)).toContain('eye-car-height-invalid')
    }
  })
})
