import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DepartureBoard } from '../../ui/DepartureBoard'
import framing from '../../ui/art/station-framing.json'
import { StationBoarding } from '../../ui/StationBoarding'
import { stationPortrait } from '../../ui/stationPortraits'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

describe('station illustrations', () => {
  it('takes an early boarding click once and keeps Cancel until the station is ready', () => {
    const onBoard = vi.fn()
    const onCancel = vi.fn()
    const render = (progress: number, boarding = false, stage = 'Preparing') => renderToStaticMarkup(createElement(StationBoarding, {
      selection: { request: 1, stationName: 'Sargans', progress, stage }, boarding, onBoard, onCancel
    }))
    const boardButton = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
      .find(([, , body]) => body.replace(/<[^>]*>/g, '') === 'Board train')?.[1]
    expect(boardButton(render(40))).not.toMatch(/\bdisabled/)
    expect(boardButton(render(40, true))).toMatch(/\bdisabled/)
    expect(render(40, true)).toContain('Cancel')
    expect(boardButton(render(0, false, 'Terminal unavailable'))).toMatch(/\bdisabled/)
    const ready = render(100)
    expect(ready).toContain('Sargans')
    expect(ready).toContain('Board train')
    expect(boardButton(ready)).toBeDefined()
    expect(boardButton(ready)).not.toMatch(/\bdisabled/)
    expect(ready).toContain('Cancel')
  })

  it('gives every stop a unique illustration, a focal point and its own credit', () => {
    const credits = readFileSync('public/station-photos/index.html', 'utf8')
    const files = readdirSync('src/ui/art/stations').filter(file => file.endsWith('.webp'))
    const ids = files.map(file => file.slice(0, -5))
    expect(ids.sort()).toEqual(GLOBAL_STATIONS.map(stop => stop.id).sort())
    expect(Object.keys(framing).sort()).toEqual(ids)
    const hashes = files.map(file => createHash('sha256').update(readFileSync(`src/ui/art/stations/${file}`)).digest('hex'))
    expect(new Set(hashes).size).toBe(ids.length)
    for (const id of ids) expect(credits).toContain(`id="${id}"`)
    for (const id of ids) {
      const stop = GLOBAL_STATIONS.find(stop => stop.id === id)
      const portrait = stationPortrait(stop?.name)
      expect(portrait?.id).toBe(id)
      expect(portrait?.x).toBeGreaterThanOrEqual(0)
      expect(portrait?.x).toBeLessThanOrEqual(100)
    }
  })

  it('shows loading inside the menu bar, with the station and no ride buttons', () => {
    const html = renderToStaticMarkup(createElement(DepartureBoard, {
      station: 'Sofia Central', atStation: true, country: 'Bulgaria', regionId: 'alps', primary: 'Continue ride',
      loading: 47, onContinue: vi.fn()
    }))
    expect(html).toContain('aria-valuenow="47"')
    expect(html).toContain('Sofia Central')
    expect(html).not.toContain('Continue ride')
  })
})
