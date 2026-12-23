import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyTrackside, cutRiver, riverAt, tracksideFromJson, viaductTracks } from '../world/stations/trackside'
import { openUnderViaduct, viaductBays } from '../world/stations/viaduct'

const side = tracksideFromJson(JSON.parse(readFileSync('public/stations/innsbruck-hbf.terrain.json', 'utf8')).trackside)
const v = side.viaduct!

describe('viaduct of Innsbruck', () => {
  it('covers its whole length with bays that touch and never overlap', () => {
    const bays = viaductBays(v)
    for (let i = 1; i < bays.length; i++) expect(bays[i].from).toBeCloseTo(bays[i - 1].to)
    expect(bays[0].to).toBe(v.fromM)
    expect(bays.at(-1)!.from).toBe(v.toM)
    expect(bays.filter((b) => b.kind === 'river')).toHaveLength(3)
  })

  it('leaves an open arch over every street', () => {
    const bays = viaductBays(v)
    for (const s of v.streets) expect(bays.find((b) => b.from <= s && b.to >= s)!.kind).toBe(s >= v.river![0] && s <= v.river![1] ? 'river' : 'street')
  })

  it('carries both game tracks', () => {
    for (let a = v.fromM; a <= v.toM; a += 25) {
      const [left, right] = viaductTracks(side, a)!
      expect(left).toBeGreaterThanOrEqual(0)
      expect(right).toBeGreaterThanOrEqual(4.1)
    }
    expect(viaductTracks(side, v.fromM - 1)).toBeNull()
  })

  it('stands on the street level and lets the streets go on under it', () => {
    for (const a of [600, 1_000, 1_500, 1_900]) expect(applyTrackside(side, 0, a, 6, 0, 0, 0)).toBeLessThan(-4)
    const strip = { along0: 0, along1: 3_000, left0: -8, left1: 4 }
    const ex = openUnderViaduct({ ballast: [strip], rails: [strip] } as unknown as Parameters<typeof openUnderViaduct>[0], side)
    expect(ex.ballast.map((b) => [b.along0, b.along1])).toEqual([[0, v.fromM], [v.toM, 3_000]])
  })

  it('cuts the bed of the river under its water and leaves the land beyond the banks', () => {
    const [a, l, half, y] = side.rivers!.at(-1)![60]
    const mid = riverAt(side, a, l)!
    expect(mid.level).toBeCloseTo(y / 10)
    expect(cutRiver(5, mid, 0)).toBeLessThan(mid.level - 1)
    expect(cutRiver(5, { edge: 14, level: -10 }, 0)).toBe(5)
    expect(riverAt(side, a, l + half * 40)).toBeNull()
  })
})
