import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INITIAL_TRAIN_STATE } from '../store/trainStore'
import { computeTrainSoundMix } from '../audio/Soundscape'
import {
  CARRIAGE_OPTIONS,
  formatClock12,
  formatSolarWeatherReadout,
  formatStationStatus
} from '../ui/nordicFormat'

const ROOT = resolve(process.cwd())

describe('Nordic Editorial UI, Zero-Switch UX & Audio hygiene invariants', () => {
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
    expect(CARRIAGE_OPTIONS).toEqual([
      { id: 'lounge', label: 'Car 02 · 1st Class' },
      { id: 'sleeper', label: 'Car 04 · Nightjet Sleeper' },
      { id: 'bistro', label: 'Car 07 · SBB Restaurant' }
    ])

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

  it('strictly enforces ZERO manual biome, station-jump, time, or weather switch controls in the UI', () => {
    const uiFiles = [
      'src/ui/App.tsx',
      'src/ui/NordicDrawers.tsx',
      'src/ui/RouteAtlasModal.tsx'
    ]
    const forbiddenUiPatterns = [
      /\bjumpToBiome\b/,
      /\bjumpToStation\b/,
      /\bapproachNextStation\b/,
      /\bsetTimeOfDay\b/,
      /\bsetWeather\b/,
      /\bsetAutoTimeCycle\b/,
      /aria-label="Time of Day"/,
      />Approach Next Stop</,
      />Cruise</,
      /onClick=\{\(\)\s*=>\s*setWeather/,
      /onClick=\{\(\)\s*=>\s*setTimeOfDay/
    ]

    for (const rel of uiFiles) {
      const content = readFileSync(resolve(ROOT, rel), 'utf8')
      for (const pat of forbiddenUiPatterns) {
        expect(content, `${rel} must not contain manual switch pattern ${pat}`).not.toMatch(pat)
      }
    }

    // RouteAtlasModal must be 100% read-only (zero station click handlers!)
    const atlasSrc = readFileSync(resolve(ROOT, 'src/ui/RouteAtlasModal.tsx'), 'utf8')
    expect(atlasSrc).not.toMatch(/atlas-row-actions/)
    // Only the backdrop dismiss and close button have onClick in RouteAtlasModal
    const onClickCount = (atlasSrc.match(/onClick=/g) ?? []).length
    expect(onClickCount).toBe(2)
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
    expect(formatSolarWeatherReadout(16.7, 1, 'snow', -3)).toBe('4:42 PM UTC+1 · SNOW -3°C')
    expect(
      formatStationStatus({
        phase: 'dwelling',
        hold: false,
        dwellRemainingSec: 24,
        nextStationName: 'Zurich Alpenbahnhof',
        nextStationDistanceM: 0,
        currentStationName: 'Zurich Alpenbahnhof'
      }).detail
    ).toBe('DWELLING · 0:24')
  })
})
