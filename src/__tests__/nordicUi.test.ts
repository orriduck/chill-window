import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INITIAL_TRAIN_STATE } from '../store/trainStore'
import { computeTrainSoundMix } from '../audio/Soundscape'
import { formatClock12, formatStationStatus } from '../ui/nordicFormat'

const ROOT = resolve(process.cwd())

describe('Nordic Editorial UI & Audio hygiene invariants', () => {
  it('contains zero Google Fonts CDN references in index.html or CSS', () => {
    const files = [
      'index.html',
      'src/styles/tokens.css',
      'src/styles/base.css',
      'src/styles/hud.css',
      'src/styles/overlays.css'
    ]
    for (const rel of files) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8')
      expect(content).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/i)
    }
  })

  it('boots strictly muted with all drawers closed, Focus off, and lean UI component files (<= 800 lines)', () => {
    expect(INITIAL_TRAIN_STATE.audioMuted).toBe(true)
    expect(INITIAL_TRAIN_STATE.activeDrawer).toBe('none')
    expect(INITIAL_TRAIN_STATE.cameraMode).toBe('window')
    expect(INITIAL_TRAIN_STATE.focusJourney.active).toBe(false)

    for (const rel of [
      'src/ui/App.tsx',
      'src/ui/NordicDrawers.tsx',
      'src/ui/RouteAtlasModal.tsx',
      'src/ui/nordicFormat.ts'
    ]) {
      const lines = readFileSync(resolve(ROOT, rel), 'utf8').split('\n').length
      expect(lines).toBeLessThanOrEqual(800)
    }
  })

  it('muffles cabin interior audio while opening exterior/platform views to crisp air', () => {
    const interior = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window'
    })
    const exterior = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'exterior'
    })
    const inTunnel = computeTrainSoundMix({
      speedRatio: 0.7,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window',
      tunnelFactor: 1.0
    })
    expect(interior.cabinCutoffHz).toBeLessThan(1200)
    expect(exterior.cabinCutoffHz).toBeGreaterThan(10000)
    expect(inTunnel.rollingGain).toBeGreaterThan(interior.rollingGain)
    expect(inTunnel.cabinCutoffHz).toBeLessThan(interior.cabinCutoffHz)
    expect(formatClock12(16.67)).toBe('4:40 PM')
    expect(
      formatStationStatus({
        phase: 'dwelling',
        hold: false,
        dwellRemainingSec: 24,
        nextStationName: 'Nordlys Glacier',
        nextStationDistanceM: 0,
        currentStationName: 'Nordlys Glacier'
      }).detail
    ).toBe('DWELLING · 0:24')
  })
})
