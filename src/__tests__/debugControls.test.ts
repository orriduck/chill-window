import { describe, expect, it } from 'vitest'
import { createDebugControls, type DebugControlsContext, type DebugState } from '../debug/debugControls'

function fixture() {
  const display = { forest: true, terrain: true, groundCover: true, train: true, stations: true, valleyMist: true, shadows: true, postProcess: true }
  const initial: DebugState = {
    ready: true, view: 'window', carriage: 'lounge',
    seat: { index: 0, label: 'Forward', available: ['Forward', 'Backward'] }, display,
    time: { solarHour: 10, civilHour: 10, label: '10 AM', zone: 'Europe/Zurich', override: null },
    weather: { current: 'clear', override: null }
  }
  let state = structuredClone(initial)
  const ctx: DebugControlsContext = {
    read: () => structuredClone(state),
    seats: (carriage) => carriage === 'bistro' ? ['Table'] : ['Forward', 'Backward'],
    view: (view) => { state.view = view },
    carriage: (carriage) => { state.carriage = carriage; state.seat.available = ctx.seats(carriage) },
    seat: (index) => { state.seat.index = index; state.seat.label = ctx.seats(state.carriage)[index] },
    display: (flags) => { Object.assign(state.display, flags) },
    time: (hour) => { state.time.override = hour },
    weather: (weather) => { state.weather.override = weather },
    reset: () => { state = structuredClone(initial) }
  }
  return createDebugControls(ctx)
}

describe('local debug commands', () => {
  it('composes view, carriage, seat, visibility and climate, returning a snapshot for each step', () => {
    const api = fixture()
    const states = api.run([
      { op: 'view', value: 'exterior' }, { op: 'view', value: 'platform' },
      { op: 'view', value: 'window' }, { op: 'carriage', value: 'sleeper' },
      { op: 'seat', value: 1 }, { op: 'display', value: { train: false, forest: false } },
      { op: 'time', value: 'evening' }, { op: 'weather', value: 'mist' }
    ])
    expect(states.map((s) => s.view).slice(0, 3)).toEqual(['exterior', 'platform', 'window'])
    expect(states[0].display.train).toBe(true)
    expect(api.get()).toMatchObject({
      carriage: 'sleeper', seat: { index: 1, label: 'Backward' },
      display: { train: false, forest: false }, time: { override: 18 }, weather: { override: 'mist' }
    })
    api.run({ op: 'time', value: 'live' })
    expect(api.get().weather.override).toBe('mist')
    api.run({ op: 'weather', value: 'auto' })
    expect(api.get().time.override).toBeNull()
    expect(api.get().weather.override).toBeNull()
    api.run({ op: 'reset' })
    expect(api.get()).toMatchObject({ view: 'window', carriage: 'lounge', seat: { index: 0 }, display: { train: true } })
  })

  it('rejects a bad later command before any earlier command can mutate the scene', () => {
    const api = fixture()
    const before = api.get()
    expect(() => api.run(JSON.parse('[{"op":"display","value":{"train":false}},{"op":"weather","value":"storm"}]')))
      .toThrow('weather: available values: clear, snow, rain, mist, auto')
    expect(api.get()).toEqual(before)
  })

  it('validates seats against preceding view, carriage and reset commands', () => {
    const api = fixture()
    expect(() => api.run([{ op: 'view', value: 'platform' }, { op: 'seat', value: 0 }])).toThrow('seat requires view')
    expect(() => api.run([{ op: 'carriage', value: 'bistro' }, { op: 'seat', value: 1 }])).toThrow('0 (Table)')
    expect(api.get().carriage).toBe('lounge')
    api.run([{ op: 'view', value: 'exterior' }, { op: 'reset' }, { op: 'seat', value: 1 }])
    expect(api.get().seat.index).toBe(1)
  })

  it.each([
    [{ op: 'display', value: { water: false } }, 'forest, terrain'],
    [{ op: 'display', value: { train: 'false' } }, 'true, false'],
    [{ op: 'time', value: 24 }, '[0, 24)'],
    [{ op: 'time', value: { toString: () => 'noon' } }, '[0, 24)'],
    [{ op: 'seat', value: -1 }, 'Forward'],
    [{ op: 'view', value: 'cabin' }, 'window, exterior, platform'],
    [{ op: 'read', source: 'script' }, 'op, value'],
    [{ op: 'eval', value: 'alert(1)' }, 'available values']
  ])('lists valid values for invalid input %j', (command, message) => {
    expect(() => fixture().run(command as never)).toThrow(message)
  })

  it('discovers valid commands and current seats without mutation', () => {
    const api = fixture()
    expect(api.help().seats.bistro).toEqual(['Table'])
    expect(api.run({ op: 'read' })).toEqual([api.get()])
  })
})
