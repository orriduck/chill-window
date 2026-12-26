import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_TRAIN_STATE, useTrainStore } from '../../store/trainStore'
import { CarriageChips } from '../../ui/CarriageChips'
import { SoundPopover } from '../../ui/SoundPopover'
import { TravelJournalModal } from '../../ui/TravelJournalModal'
import { ViewPopover } from '../../ui/ViewPopover'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  return {
    ...actual,
    create: <T,>(createState: import('zustand').StateCreator<T, [], []>) => {
      const store = actual.create<T>(createState)
      const wrapped = ((selector?: (s: T) => unknown) => selector ? selector(store.getState()) : store.getState()) as typeof store
      Object.assign(wrapped, store)
      return wrapped
    }
  }
})

afterEach(() => useTrainStore.setState({ ...INITIAL_TRAIN_STATE, actions: {} }))

describe('interior interaction UX polish', () => {
  it('themes Travel Journal with day/night data-light matching daylightFactor', () => {
    useTrainStore.setState({ daylightFactor: 0.9 })
    expect(renderToStaticMarkup(createElement(TravelJournalModal, { onClose: () => {} }))).toContain('data-light="day"')

    useTrainStore.setState({ daylightFactor: 0.1 })
    expect(renderToStaticMarkup(createElement(TravelJournalModal, { onClose: () => {} }))).toContain('data-light="night"')
  })

  it('shows orbit guidance in Exterior mode and hides carriage chips with inert', () => {
    useTrainStore.setState({ cameraMode: 'window', activeDrawer: 'view' })
    const win = renderToStaticMarkup(createElement(ViewPopover, { onClose: () => {} }))
    expect(win).toContain('data-camera-mode="window"')
    expect(win).toContain('data-dialog-initial-focus="true"')

    useTrainStore.setState({ cameraMode: 'exterior', activeDrawer: 'view' })
    const ext = renderToStaticMarkup(createElement(ViewPopover, { onClose: () => {} }))
    expect(ext).toContain('Drag or ← / → to orbit')
    expect(ext).toContain('data-open="false" inert=""')
  })

  it('labels Rails and Music sliders visibly inside SoundPopover', () => {
    const html = renderToStaticMarkup(createElement(SoundPopover, { onClose: () => {} }))
    expect(html).toContain('>Rails<')
    expect(html).toContain('>Music<')
    expect(html).toContain('data-dialog-initial-focus="true"')
  })

  it('explains variant asterisks and uses roving tabindex across carriage radio chips', () => {
    useTrainStore.setState({ activeCarriage: 'lounge' })
    const html = renderToStaticMarkup(createElement(CarriageChips))
    expect(html).toContain('* Variant')
    const zeroTabs = html.match(/tabindex="0"/gi) ?? []
    expect(zeroTabs).toHaveLength(1)
    expect(html).toMatch(/tabindex="0"[^>]*data-carriage="lounge"/i)
  })
})
