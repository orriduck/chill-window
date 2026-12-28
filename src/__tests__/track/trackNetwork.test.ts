import { describe, expect, it } from 'vitest'
import { TrackNetwork } from '../../world/trackNetwork'
import { SleeperPoses, type TrackPathPoint, trackNodes } from '../../world/trackGeometry'
import { auditTrackNetwork } from '../../world/trackAudit'

const straight = (x: number, z0 = 0, z1 = 160, y = 0): TrackPathPoint[] => Array.from({ length: (z1 - z0) / 8 + 1 }, (_, i) => [x, y, z0 + i * 8])
/** Leaves x = 0 at z = 40 and runs `apart` metres beside it from z = 100. */
const branch = (apart: number, y = 0, x0 = 0, z0 = 40): TrackPathPoint[] => Array.from({ length: 16 }, (_, i) => {
  const t = Math.min(1, (i * 8) / 60)
  return [x0 + apart * t * t * (3 - 2 * t), y * Math.min(1, Math.max(0, (i - 6) / 6)), z0 + i * 8]
})

describe('one surface for all tracks', () => {
  it.each([
    ['two tracks side by side', [straight(0), straight(4.5)], []],
    ['a switch', [straight(0), branch(4.5)], []],
    ['a switch into the running line', [branch(4.5)], [straight(0), straight(-4.2)]],
    ['tracks that part', [straight(0), branch(9)], []],
    ['a track that sinks', [straight(0), branch(6, -1.5)], []],
    ['a ladder', [straight(0), branch(4.5), branch(4.5, 0, 4.5, 84)], []]
  ])('has no hole, no double bed and no crossed sleepers: %s', (_, paths, fixed) => {
    const net = new TrackNetwork([...fixed.map((p) => ({ nodes: trackNodes(p), fixed: true })), ...paths.map((p) => ({ nodes: trackNodes(p) }))])
    const report = auditTrackNetwork(net)
    expect(report.crossedSleepers).toEqual([])
    expect(report.steps).toEqual([])
    expect(report.holes).toEqual([])
    expect(report.bedOverRail).toEqual([])
  })

  it('carries both tracks of a switch on long sleepers and then goes on in two rows', () => {
    const net = new TrackNetwork([straight(0), branch(4.5)].map((p) => ({ nodes: trackNodes(p) }))), poses = new SleeperPoses()
    for (const _ of net.lay({ sink: () => null, sleepers: () => poses })) void _
    const rows = Array.from({ length: poses.count }, (_, k) => ({ x: poses.data[k * 8], z: poses.data[k * 8 + 2], half: poses.data[k * 8 + 5] * 1.3 }))
    const long = rows.filter((r) => r.half > 1.35)
    expect(long.length).toBeGreaterThan(20)
    expect(Math.max(...long.map((r) => r.half * 2))).toBeLessThan(5.35)
    const second = rows.filter((r) => r.x > 2).sort((a, b) => a.z - b.z)
    expect(second[0].z - Math.max(...long.map((r) => r.z))).toBeGreaterThan(0.45)
    expect(second[0].z - Math.max(...long.map((r) => r.z))).toBeLessThan(0.75)
  })

  it('never bridges a rigid shared sleeper across adjacent tracks separated vertically', () => {
    const upper = straight(0, 0, 80, 0)
    // Lower track stays ~0.65 m below upper (within LEVEL_MAX_M=0.8 but far above SHARED_SLEEPER_MAX_DY_M=0.12).
    const lower = straight(2.1, 0, 80, -0.65)
    const net = new TrackNetwork([
      { nodes: trackNodes(upper), fixed: true },
      { nodes: trackNodes(lower), fixed: true }
    ])
    const poses = new SleeperPoses()
    for (const _ of net.lay({ sink: () => null, sleepers: () => poses })) void _
    // Neither track should emit a long rigid shared sleeper spanning across the 0.65 m vertical gap.
    for (let k = 0; k < poses.count; k++) {
      const half = poses.data[k * 8 + 5] * 1.3
      expect(half).toBeLessThanOrEqual(1.31)
    }
    // Verify the lower group stayed independent from the upper group.
    const lowNode = trackNodes(lower)[4]
    const g = net.group(1, lowNode)
    expect(g.all).toHaveLength(1)
    expect(g.owner.track).toBe(1)
  })
})
