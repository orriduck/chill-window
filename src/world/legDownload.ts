import { MEASURED_LINES } from '../generated/lines'
import { GLOBAL_STATIONS, getStationIndexById } from './GlobalRailNetwork'
import { stationPacks } from './stations/stationKits'
import type { TownLookName } from './stations/townLooks'

const EUROPE_LOOKS = new Set<TownLookName>(['tirol', 'vorarlberg', 'bavaria', 'zurichsee'])
const COAST_STATIONS = ['portland-me', 'freeport', 'brunswick']

function isUsStation(id: string): boolean {
  const idx = getStationIndexById(id)
  return idx > 0 && GLOBAL_STATIONS[idx - 1]?.country === 'USA'
}

/** Every file that only the leg `from` - `to` needs: the pack of the stop it runs to, and the land along its line. */
async function legFiles(from: string, to: string): Promise<Promise<unknown>[]> {
  const line = MEASURED_LINES.find((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from))
  const packs = await stationPacks()
  const files = [...packs.downloads(to)]
  if (line?.towns) files.push(line.towns())
  if (line?.roads) files.push(line.roads())
  if (isUsStation(from) || isUsStation(to)) {
    files.push(import('./stations/usUrbanKit').then((m) => Promise.all(m.prefetchUsUrbanKit(line?.id))))
  }
  if (line?.looks?.some(([, look]) => EUROPE_LOOKS.has(look))) {
    files.push(import('./stations/euHouseKit').then((m) => Promise.all(m.prefetchEuHouseKit())))
  }
  if (line?.landmarks) {
    files.push(
      line.landmarks().then((list) => {
        const urls = new Set<string>()
        for (const lm of list) {
          urls.add(lm.url)
          if (lm.textures) {
            for (const mat of Object.values(lm.textures)) {
              if (mat.albedo) urls.add(mat.albedo)
              if (mat.normal) urls.add(mat.normal)
              if (mat.roughness) urls.add(mat.roughness)
            }
          }
        }
        return Promise.all([...urls].map((u) => fetch(u).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          return r.arrayBuffer()
        })))
      })
    )
  }
  if (COAST_STATIONS.includes(from) || COAST_STATIONS.includes(to)) {
    files.push(...(await import('./boston/portland/legFiles')).coastFiles())
  }
  return files
}

/**
 * Downloads one leg ahead: the leg that starts at the next stop, while the train runs to that stop and stands there.
 * The files go to the browser cache. The loaders take them from there near the place and release them behind it.
 */
export class LegDownload {
  private leg = ''
  private run = 0
  private done = 0
  private total = 0
  private state: 'loading' | 'ready' | 'failed' = 'ready'
  private standing = false

  constructor(private readonly filesOf = legFiles) {}

  /** A failed leg counts as ready: the train then runs with the simple models. */
  get ready(): boolean {
    return this.state !== 'loading'
  }

  get percent(): number {
    return this.total ? Math.floor((100 * this.done) / this.total) : 0
  }

  /**
   * Call it every frame. A leg that failed on the way gets one more try at the platform. `before` is the stop the train
   * comes from: a ride that starts between two stops needs that leg too.
   */
  update(before: string, from: string, to: string, standing: boolean): void {
    const leg = `${from}>${to}`
    const retry = this.state === 'failed' && standing && !this.standing
    this.standing = standing
    if (leg === this.leg && !retry) return
    if (!standing && !retry && this.leg !== `${before}>${from}`) {
      void this.filesOf(before, from).then((files) => Promise.allSettled(files)).catch(() => {})
    }
    this.leg = leg
    this.state = 'loading'
    this.done = this.total = 0
    const run = ++this.run
    void this.filesOf(from, to).then((files) => {
      if (run === this.run) this.total = files.length
      return Promise.all(files.map((file) => file.then(() => { if (run === this.run) this.done++ })))
    }).then(
      () => { if (run === this.run) this.state = 'ready' },
      () => { if (run === this.run) this.state = 'failed' }
    )
  }
}
