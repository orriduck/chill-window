import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { decodeCrossings } from '../../world/crossings'

it('preserves the northern Menihek crossing when a southern window is rebaked', () => {
  const source = readFileSync('src/generated/lines/emeril-junction-menihek/crossings.ts', 'utf8')
  const script = 'import sys;sys.path.insert(0,"tools/station-refs");from crossing_windows import merge_windows;s=sys.stdin.read();print(merge_windows(s,s,"1900:2000"))'
  const merged = execFileSync('python3', ['-c', script], { input: source, encoding: 'utf8' })
  const data = {
    firstM: Number(/firstM: ([\d.]+)/.exec(merged)![1]),
    alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25,
    data: /data: '([^']+)'/.exec(merged)![1],
    starts: JSON.parse(/  starts: (\[[^\n]*\]),/.exec(merged)![1]) as [number, number][]
  }
  const crossings = decodeCrossings(data, m => m, true)
  expect(crossings).toHaveLength(4)
  expect(Math.abs(crossings[2].points[crossings[2].mid].past - 97_517)).toBeLessThan(1)
})
