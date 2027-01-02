import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'

it('rebakes a road-free wilderness corridor and lets its building pass continue', () => {
  const script = `
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, 'tools/station-refs')
import line, legroads, legtowns
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    line.ROOT = legroads.ROOT = legtowns.ROOT = root
    def put(name, value):
        p = root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(value))
        return str(p)
    cfg = json.loads(Path('tools/station-refs/lines/oreway-emeril-junction.json').read_text())
    put('tools/station-refs/lines/empty.json', cfg)
    for stop in (cfg['from'], cfg['to']):
        put('docs/landscape/stations/osm/' + stop + '.json', {'frame': {'origin': [53, -66]}})
    line.output('empty', 'profile').write_text('export const TUNNELS = []\\nexport const BRIDGES = []\\n')
    line.output('empty', 'crossings').write_text("export const CROSSINGS = {firstM: 0, alongM: 0.5, sideM: 0.5, heightM: 0.1, halfM: 0.25, data: ''}")
    profile = put('profile.json', {'points': [{'s': 0, 'e': 300000, 'n': 5850000}, {'s': 2000, 'e': 300000, 'n': 5852000}]})
    roads = root / 'roads.jsonl'
    roads.write_text('')
    legroads.main('empty', profile, str(roads))
    assert "data: ''" in line.output('empty', 'roads').read_text()
    assert legtowns.drawn_streets('empty') == {}
    print('empty corridor ok')
`
  const result = execFileSync('uv', ['run', '--with', 'numpy', '--with', 'pillow', '--with', 'pyproj', 'python', '-c', script], { encoding: 'utf8', timeout: 30_000 })
  expect(result).toContain('empty corridor ok')
}, 35_000)
