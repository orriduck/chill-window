import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import framing from '../ui/art/station-framing.json'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { StationBoarding } from '../ui/StationBoarding'
import { App } from '../ui/App'
import { StationScene, stationPortrait } from '../ui/StationScene'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'

// Server rendering uses the store's initial snapshot even after setState.
vi.mock('../store/trainStore', async (importOriginal) => {
  const original = await importOriginal<typeof import('../store/trainStore')>()
  const { create } = await import('zustand')
  const initial = original.useTrainStore.getInitialState()
  const useTrainStore = create<typeof initial>(() => ({
    ...initial, bootStationName: 'Sofia Central', loadingProgress: 47, ready: false
  }))
  return { ...original, useTrainStore }
})

describe('station illustrations', () => {
  it('offers a separate boarding action only when preparation has reached 100%', () => {
    const onBoard = vi.fn()
    const onCancel = vi.fn()
    const render = (progress: number) => renderToStaticMarkup(createElement(StationBoarding, {
      selection: { request: 1, stationName: 'Sargans', progress, stage: 'Preparing' }, onBoard, onCancel
    }))
    expect(render(99)).toContain('data-entry-action="board" disabled=""')
    const ready = render(100)
    expect(ready).toContain('Sargans')
    expect(ready).toContain('Board train')
    expect(ready).toContain('boarding-conditions')
    expect(ready).not.toContain('disabled')
    expect(onBoard).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('gives every stop a unique illustration, a focal point and its own credit', () => {
    const credits = readFileSync('public/station-photos/index.html', 'utf8')
    const files = readdirSync('src/ui/art/stations').filter(file => file.endsWith('.webp'))
    const ids = files.map(file => file.slice(0, -5))
    expect(ids.sort()).toEqual(GLOBAL_STATIONS.map(stop => stop.id).sort())
    expect(Object.keys(framing).sort()).toEqual(ids)
    const hashes = files.map(file => createHash('sha256').update(readFileSync(`src/ui/art/stations/${file}`)).digest('hex'))
    expect(new Set(hashes).size).toBe(ids.length)
    expect([...credits.matchAll(/<article id="([^"]+)"/g)].map(m => m[1]).sort()).toEqual(ids.sort())
    for (const id of ids) {
      const stop = GLOBAL_STATIONS.find(stop => stop.id === id)
      const portrait = stationPortrait(stop?.name)
      expect(portrait?.id).toBe(id)
      expect(portrait?.x).toBeGreaterThanOrEqual(0)
      expect(portrait?.x).toBeLessThanOrEqual(100)
    }
  })

  it('shows the resolved stop during loading before telemetry replaces the default station', () => {
    const html = renderToStaticMarkup(createElement(App))
    expect(html).toContain('data-station="sofia-central"')
    expect(html).toContain('aria-valuenow="47"')
    expect(html).not.toContain('data-entry-action')
  })

  it('starts with the same depot for known, unknown and unresolved stations', () => {
    for (const name of ['Sofia Central', 'Unknown', undefined]) {
      const html = renderToStaticMarkup(createElement(StationScene, { name }))
      expect(html.match(/<img /g)).toHaveLength(1)
      expect(html).toContain('class="station-depot"')
      expect(html).toContain('data-ready="false"')
      expect(html).toContain('class="station-blackout"')
      expect(html).not.toContain('photo-byline')
    }
  })
})
