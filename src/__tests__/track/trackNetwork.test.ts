import { describe, expect, it } from 'vitest'
import { TrackNetwork } from '../../world/trackNetwork'
import { SleeperPoses, type TrackPathPoint, trackNodes } from '../../world/trackGeometry'
import { auditTrackNetwork } from '../../world/trackAudit'
import { TRACK_SLEEPER_TOP_Y } from '../../world/trackSection'

/** The steel plate on a shared bearer. */
const PLATE = 0.01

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

  it('supports all four banked rails without lifting a shared bearer through either track', () => {
    const cant = 0.07343, paths = [0, 2.65].map(x => straight(x, 0, 80).map(p => [p[0], p[1], p[2], cant] as const))
    const net = new TrackNetwork(paths.map(p => ({ nodes: trackNodes(p) }))), poses = new SleeperPoses()
    const seats: number[][][] = [], sink = { quad(part: string, v: readonly (readonly number[])[], normals: readonly (readonly number[])[]) { if (part === 'railSeat' && normals[0][1] > 0.9) seats.push(v.map(p => [...p])) } }
    for (const _ of net.lay({ sink: () => null, rails: () => sink, sleepers: () => poses })) void _
    for (const center of [0, 2.65]) for (const rail of [-0.7175, 0.7175]) {
      const x = center + rail, expectedSeat = rail * cant + TRACK_SLEEPER_TOP_Y
      const supporting = []
      for (let k = 0; k < poses.count; k++) {
        const i = k * 8, d = poses.data, across = x - d[i], half = d[i + 5] * 1.3
        if (d[i + 2] < 20 || d[i + 2] > 60 || Math.abs(across) > half - 0.01) continue
        const top = d[i + 1] + across * d[i + 7]
        expect(top).toBeLessThanOrEqual(expectedSeat + 0.001)
        if (Math.abs(top - expectedSeat) < 0.001) supporting.push(d[i + 2])
      }
      for (const v of seats) {
        if (v[0][2] < 20 || v[0][2] > 60 || x < Math.min(...v.map(p => p[0])) || x > Math.max(...v.map(p => p[0]))) continue
        const top = v[0][1] - PLATE + (x - v[0][0]) * cant
        expect(top).toBeLessThanOrEqual(expectedSeat + 0.001)
        if (Math.abs(top - expectedSeat) < 0.001) supporting.push(v[0][2])
      }
      expect(supporting.length).toBeGreaterThan(50)
    }
  })

  it('keeps a converging switch bearer below the rail seats without extrapolating a steep tilt from the centres',()=>{
    const paths=[straight(0,0,80),straight(.04,0,80,.08)]
    const net=new TrackNetwork(paths.map(p=>({nodes:trackNodes(p)}))),poses=new SleeperPoses(),seats:number[][][]=[]
    const sink={quad(part:string,v:readonly(readonly number[])[],normals:readonly(readonly number[])[]){if(part==='railSeat'&&normals[0][1]>.9) seats.push(v.map(p=>[...p]))}}
    for(const _ of net.lay({sink:()=>null,rails:()=>sink,sleepers:()=>poses})) void _
    expect(poses.count).toBeGreaterThan(80)
    for(let i=0;i<poses.count;i++) {
      const p=poses.data.slice(i*8,i*8+8),half=p[5]*1.3
      expect(Math.abs(2*half*p[7])).toBeLessThan(.1)
    }
    for(const v of seats) expect(Math.max(...v.map(p=>p[1]))).toBeLessThanOrEqual(Math.max(...net.tracks.flatMap(t=>t.nodes.map(n=>n.y)))+TRACK_SLEEPER_TOP_Y+PLATE+.001)
    for(const [index,center] of [[0,0],[1,.04]]) for(const offset of [-.7175,.7175]) {
      const railTop=net.tracks[index].nodes[4].y
      const x=center+offset,expected=railTop+TRACK_SLEEPER_TOP_Y
      const supported=seats.some(v=>x>=Math.min(...v.map(p=>p[0]))&&x<=Math.max(...v.map(p=>p[0]))&&Math.abs(v[0][1]-PLATE-expected)<.001)
      const onBearer=Array.from({length:poses.count},(_,k)=>poses.data.slice(k*8,k*8+8)).some(p=>Math.abs(x-p[0])<=p[5]*1.3&&Math.abs(p[1]+(x-p[0])*p[7]-expected)<.001)
      expect(supported||onBearer).toBe(true)
    }
  })
})
