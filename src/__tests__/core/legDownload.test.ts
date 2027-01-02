import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { PortlandMotion } from '../../stations/PortlandMotion'
import { LEG_WAIT_COUNT_SEC, LEG_WAIT_LIMIT_SEC, StationMotion } from '../../stations/StationMotion'
import { getStationDescriptor } from '../../world/BiomeRegistry'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { LegDownload } from '../../world/legDownload'

const settle = () => new Promise((resolve) => setTimeout(resolve))

function ride(motion: StationMotion, leg: LegDownload, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.1) {
    leg.update('', motion.getNextStation().stationId, getStationDescriptor(motion.stopAfterNext()).stationId, motion.phase === 'dwelling')
    motion.legReady = leg.ready
    motion.step(0.1)
  }
}

describe('the download of the next leg', () => {
  it.each([
    ['Zürich HB', () => { const m = new StationMotion(); m.startAtStationDwell(1); return m }],
    ['Portland', () => new PortlandMotion(getStationStopS(getStationIndexById('portland-me')), 192)]
  ])('keeps the train at %s until the files are here', async (_name, start) => {
    let arrive = () => {}
    const leg = new LegDownload(async () => [new Promise<void>((resolve) => { arrive = resolve })])
    const motion = start()
    ride(motion, leg, LEG_WAIT_LIMIT_SEC - 5)
    await settle()
    expect(motion.departNow()).toEqual({})
    expect(motion.phase).toBe('dwelling')
    arrive()
    await settle()
    ride(motion, leg, LEG_WAIT_COUNT_SEC + 1)
    expect(motion.phase).toBe('departing')
  })

  it('lets the train go when the download hangs', () => {
    const motion = new StationMotion()
    motion.startAtStationDwell(1)
    ride(motion, new LegDownload(() => new Promise(() => {})), LEG_WAIT_LIMIT_SEC + 6)
    expect(motion.phase).toBe('departing')
  })

  it('lets the train go when a file fails, and tries again at the next platform', async () => {
    const asked: string[] = []
    const leg = new LegDownload(async (from, to) => { asked.push(`${from}>${to}`); throw new Error('offline') })
    leg.update('', 'zurich-hb', 'sargans', true)
    asked.length = 0
    leg.update('zurich-hb', 'sargans', 'innsbruck-hbf', false)
    await settle()
    expect(leg.ready).toBe(true)
    leg.update('zurich-hb', 'sargans', 'innsbruck-hbf', true)
    expect(asked).toEqual(['sargans>innsbruck-hbf', 'sargans>innsbruck-hbf'])
    await settle()
    leg.update('zurich-hb', 'sargans', 'innsbruck-hbf', true)
    expect(leg.ready).toBe(true)
    expect(asked).toHaveLength(2)
  })

  it('loads the leg it is on and the leg ahead when a saved ride continues between two stops', () => {
    const asked: string[] = []
    const leg = new LegDownload(async (from, to) => { asked.push(`${from}>${to}`); return [] })
    leg.update('zurich-hb', 'sargans', 'innsbruck-hbf', false)
    leg.update('zurich-hb', 'sargans', 'innsbruck-hbf', false)
    expect(asked.sort()).toEqual(['sargans>innsbruck-hbf', 'zurich-hb>sargans'])
    leg.update('innsbruck-hbf', 'sargans', 'zurich-hb', true)
    expect(asked).toHaveLength(3)
  })

  it('names the leg the train then runs, over the whole Northeast line and back', () => {
    const motion = new PortlandMotion(getStationStopS(getStationIndexById('new-york-penn')), 192)
    motion.resumeAtDistance(motion.s)
    const planned: string[] = [], run: string[] = [], cameFrom: string[] = []
    let at = ''
    for (let i = 0; i < 360_000 && run.length < 82; i++) {
      const next = motion.getNextStation().stationId
      if (next !== at) {
        if (at) {
          run.push(next)
          cameFrom.push(getStationDescriptor(motion.stopBefore()).stationId)
        }
        at = next
        planned.push(getStationDescriptor(motion.stopAfterNext()).stationId)
      }
      advanceMotionInBackground(motion, 5)
    }
    expect(run).toEqual([
      'new-haven-union', 'providence', 'boston-south', 'portland-me', 'freeport', 'brunswick', 'waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie', 'tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway', 'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq', 'reykjavik', 'hofn', 'torshavn', 'lerwick', 'thurso', 'lerwick', 'torshavn', 'hofn', 'reykjavik', 'tasiilaq', 'skjoldungen-halt', 'prins-christian-sund', 'qaqortoq', 'paamiut', 'nuuk-greenland', 'maniitsoq', 'kangerlussuaq', 'sisimiut', 'qikiqtarjuaq', 'pangnirtung', 'iqaluit', 'kimmirut', 'quaqtaq-portal', 'kangirsuk', 'kuujjuaq', 'schefferville', 'menihek', 'emeril-junction', 'oreway', 'sept-iles', 'port-cartier', 'baie-comeau', 'tadoussac', 'la-malbaie', 'quebec-city', 'saint-georges-qc', 'jackman-me',
      'waterville-me', 'brunswick', 'freeport', 'portland-me', 'boston-south', 'providence', 'new-haven-union', 'new-york-penn', 'poughkeepsie', 'albany-rensselaer'
    ])
    expect(planned.slice(0, run.length)).toEqual(run)
    expect(cameFrom).toEqual(['new-york-penn', ...run.slice(0, -1)])
  }, 240_000)
})
