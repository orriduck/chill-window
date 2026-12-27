import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { decodeRoads } from '../../world/stations/legRoads'

it('keeps a real cul-de-sac and level crossing when only service streets are rebaked', () => {
  const packed = (classes: number[]) => {
    const bytes = classes.flatMap((cls, i) => [cls, 2, i ? 20 : 0, 0, 40, 0, 10, 0])
    return `export const ROADS = { firstM: 100, alongM: 0.5, sideM: 0.5, data: '${Buffer.from(bytes).toString('base64')}', levelM: [105] } as const`
  }
  const before = packed([6, 9, 6]), after = packed([9])
  const script = 'import json,sys;sys.path.insert(0,"tools/station-refs");from crossing_windows import merge_road_windows;a,b=json.load(sys.stdin);print(merge_road_windows(a,b,"service"))'
  const result = execFileSync('python3', ['-c', script], { input: JSON.stringify([before, after]), encoding: 'utf8' })
  const read = (text: string) => decodeRoads({ firstM: Number(/firstM: ([\d.]+)/.exec(text)![1]), alongM: 0.5, sideM: 0.5, data: /data: '([^']+)'/.exec(text)![1] }).roads
  expect(read(result).filter((r) => r.cls !== 9)).toEqual(read(before).filter((r) => r.cls !== 9))
  expect(read(result).filter((r) => r.cls === 9)).toHaveLength(1)
  expect(result).toContain('levelM: [105]')
})
