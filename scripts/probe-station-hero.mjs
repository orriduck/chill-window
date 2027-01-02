#!/usr/bin/env node
/**
 * Muted 8-shot station-hero visual acceptance probe (`probe-station-hero.mjs`).
 *
 * Captures 8 fixed-seed WebGPU viewpoints (day, dusk, night; window seat, platform eye-level,
 * Bahnhofplatz 3/4 facade, high aerial, approach throat, west concourse) via `?debugCamera=1`
 * without ever clicking the entry screen (audio stays 100% locked & muted).
 *
 * Usage:
 *   node scripts/probe-station-hero.mjs --station zurich-hb [--out docs/landscape/stations/evidence/<ver>/zurich-hb-hero]
 */

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { launchWebGpuBrowser, readAudioMuteState, startPreview, waitFrames, withMutedQuery } from './lib/browser.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
import { LIMITS } from './verify-stations.mjs'

function parseArgs(argv) {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const o = {
    station: 'zurich-hb',
    out: null,
    contactFile: null,
    verifyDir: '.verify/station-hero',
    url: null,
    port: 4247,
    width: 1280,
    height: 720,
    cellW: 640,
    cellH: 360,
    version: pkg.version
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station') o.station = argv[++i]
    else if (a === '--out') o.out = argv[++i]
    else if (a === '--contact-file') o.contactFile = argv[++i]
    else if (a === '--verify-dir') o.verifyDir = argv[++i]
    else if (a === '--url') o.url = argv[++i]
    else if (a === '--port') o.port = Number(argv[++i])
  }
  o.out ??= `docs/landscape/stations/evidence/${o.version}/${o.station}-hero`
  return o
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const makeLabelSvg = (text, w) =>
  Buffer.from(
    `<svg width="${w}" height="32"><rect width="100%" height="100%" fill="black" fill-opacity="0.62"/><text x="12" y="21" font-family="Helvetica, Arial, sans-serif" font-size="16" font-weight="600" fill="white">${escapeXml(text)}</text></svg>`
  )

/** 8 deterministic viewpoints matching §3.3 Stage 5 of the station-hero acceptance spec. */
function shotsForStation(id) {
  if (id === 'zurich-hb') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -26.0, left: 4.1, up: 2.61 },
        straightLookAt: { along: 24.0, left: 3.8, up: 4.2 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Bahnhofplatz Facade 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 224.0, left: 54.0, up: 18.0 },
        straightLookAt: { along: 148.0, left: 4.0, up: 12.0 },
        fov: 44
      },
      {
        name: 'shed-aerial-day',
        label: '4. Gleishalle & Headhouse Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -175.0, left: -125.0, up: 76.0 },
        straightLookAt: { along: 25.0, left: 2.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Approach Throat Portal (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -3.0, up: 5.0 },
        straightLookAt: { along: -120.0, left: 0.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Bahnhofplatz Facade 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 224.0, left: 54.0, up: 18.0 },
        straightLookAt: { along: 148.0, left: 4.0, up: 12.0 },
        fov: 44
      },
      {
        name: 'west-concourse-dusk',
        label: '8. Querbahnsteig & Buffers (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -14.0, left: -7.5, up: 3.2 },
        straightLookAt: { along: 34.0, left: 1.5, up: 6.0 },
        fov: 50
      }
    ]
  }
  if (id === 'linz-hbf') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform 5/6 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 5/6 Eye-Level (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -28.0, left: 4.1, up: 2.55 },
        straightLookAt: { along: 36.0, left: 5.2, up: 3.65 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Bahnhofplatz Holzbauer Facade 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -42.0, left: 148.0, up: 16.0 },
        straightLookAt: { along: 22.0, left: 74.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Platforms & Headhouse Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -110.0, up: 72.0 },
        straightLookAt: { along: 12.0, left: 26.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Approach Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -315.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -110.0, left: 4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform 5/6 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Bahnhofplatz Facade 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -42.0, left: 148.0, up: 16.0 },
        straightLookAt: { along: 22.0, left: 74.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'underpass-kiosks-dusk',
        label: '8. Underpass Lifts & Wave Canopies (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 22.0, left: -9.5, up: 3.4 },
        straightLookAt: { along: 64.0, left: 12.0, up: 5.5 },
        fov: 50
      }
    ]
  }
  if (id === 'innsbruck-hbf') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Bahnsteig 2/3 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Bahnsteig 2/3 Eye-Level (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: 4.5, up: 2.55 },
        straightLookAt: { along: 24.0, left: 5.5, up: 3.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Südtiroler Platz 2004 Hall 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -78.0, left: 96.0, up: 14.0 },
        straightLookAt: { along: -24.0, left: 40.0, up: 8.0 },
        fov: 48
      },
      {
        name: 'nordkette-aerial-day',
        label: '4. Station & Nordkette Snow Backdrop (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -235.0, left: -88.0, up: 48.0 },
        straightLookAt: { along: 85.0, left: 12.0, up: 22.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. Approach Throat & Nordkette (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -295.0, left: -3.0, up: 5.5 },
        straightLookAt: { along: -60.0, left: 4.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Bahnsteig 2/3 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Südtiroler Platz Hall 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -78.0, left: 96.0, up: 14.0 },
        straightLookAt: { along: -24.0, left: 40.0, up: 8.0 },
        fov: 48
      },
      {
        name: 'underpass-kiosks-dusk',
        label: '8. Underpass Lifts & Canopies (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -62.0, left: -9.5, up: 3.4 },
        straightLookAt: { along: -18.0, left: 12.0, up: 5.2 },
        fov: 50
      }
    ]
  }
  if (id === 'salzburg-hbf') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Bahnsteig 4/5 Historic Arch Eye-Level (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -48.0, left: -2.75, up: 2.55 },
        straightLookAt: { along: 16.0, left: -4.3, up: 4.1 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Historic Pavilion Headhouse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -258.0, left: 84.0, up: 14.0 },
        straightLookAt: { along: -184.0, left: 46.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Arched Canopies & Pavilion Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 45.0, left: -98.0, up: 64.0 },
        straightLookAt: { along: -165.0, left: 12.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Approach Throat & Arched Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -315.0, left: -4.0, up: 5.5 },
        straightLookAt: { along: -140.0, left: 0.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Historic Pavilion Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -258.0, left: 84.0, up: 14.0 },
        straightLookAt: { along: -184.0, left: 46.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'canopy-island-dusk',
        label: '8. Arched Canopies & Pavilion (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -136.0, left: 16.5, up: 5.2 },
        straightLookAt: { along: -190.0, left: 42.0, up: 8.5 },
        fov: 50
      }
    ]
  }
  if (id === 'sargans') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> SBB Platform (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Perron 4/5 Eye-Level & SBB Signs (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: -2.75, up: 2.55 },
        straightLookAt: { along: 24.0, left: -4.4, up: 3.6 },
        fov: 50
      },
      {
        name: 'through-track-clear-day',
        label: '3. Through-Reverse Track (No Buffer Wall!)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 12.0, left: 0.0, up: 4.2 },
        straightLookAt: { along: 110.0, left: 0.0, up: 2.0 },
        fov: 48
      },
      {
        name: 'wedge-aerial-day',
        label: '4. Keilbahnhof Wedge & Alps Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: -82.0, up: 56.0 },
        straightLookAt: { along: 24.0, left: 16.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'facade-3q-day',
        label: '5. Max Vogt Wedge Headhouse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -26.0, left: 96.0, up: 13.0 },
        straightLookAt: { along: 26.0, left: 34.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> SBB Platform (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Max Vogt Wedge Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -26.0, left: 96.0, up: 13.0 },
        straightLookAt: { along: 26.0, left: 34.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'perron5-dusk',
        label: '8. Perron 5 Ost Butterfly Canopy (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -24.0, left: 3.3, up: 2.7 },
        straightLookAt: { along: 36.0, left: 5.5, up: 3.8 },
        fov: 50
      }
    ]
  }
  if (id === 'wien-hbf') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Bahnsteig 5/6 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Bahnsteig 5/6 Eye-Level & Rautendach (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: 3.1, up: 2.6 },
        straightLookAt: { along: 16.0, left: 4.5, up: 4.5 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Am Hauptbahnhof Concourse & Rautendach 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -108.0, up: 16.0 },
        straightLookAt: { along: -285.0, left: -45.0, up: 11.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Rautendach Diamond Mosaic Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -78.0, left: -115.0, up: 86.0 },
        straightLookAt: { along: -232.0, left: 2.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Rautendach Silhouette (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -420.0, left: -8.0, up: 14.0 },
        straightLookAt: { along: -255.0, left: 4.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Bahnsteig 5/6 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Am Hauptbahnhof Concourse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -108.0, up: 16.0 },
        straightLookAt: { along: -285.0, left: -45.0, up: 11.0 },
        fov: 46
      },
      {
        name: 'rautendach-under-dusk',
        label: '8. Under Rautendach & Skylights (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -202.0, left: -4.2, up: 3.4 },
        straightLookAt: { along: -78.0, left: 2.0, up: 7.5 },
        fov: 52
      }
    ]
  }
  if (id === 'budapest-keleti') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Vagany 7/8 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Vagany 7/8 Eye-Level & Barrel Vault (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -30.0, left: 6.4, up: 2.6 },
        straightLookAt: { along: 42.0, left: 3.5, up: 7.5 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. Baross ter Triumphal-Arch Facade 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 142.0, left: 48.0, up: 18.0 },
        straightLookAt: { along: 66.0, left: 4.0, up: 17.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. 31m Barrel Vault & Wings Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -120.0, up: 82.0 },
        straightLookAt: { along: -10.0, left: 3.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. East Throat & Glazed Portal (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -2.0, up: 6.5 },
        straightLookAt: { along: -95.0, left: 3.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Vagany 7/8 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Baross ter Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 142.0, left: 48.0, up: 18.0 },
        straightLookAt: { along: 66.0, left: 4.0, up: 17.5 },
        fov: 46
      },
      {
        name: 'buffers-concourse-dusk',
        label: '8. Terminus Buffers & Keresztperon (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 15.0, left: 6.4, up: 2.9 },
        straightLookAt: { along: 46.0, left: 0.5, up: 6.5 },
        fov: 54
      }
    ]
  }
  if (id === 'gyor') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Peron MAV (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Butterfly Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -32.0, left: 4.5, up: 2.55 },
        straightLookAt: { along: 28.0, left: 5.8, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Habsburg Yellow Headhouse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 74.0, left: 68.0, up: 16.0 },
        straightLookAt: { along: 2.0, left: 22.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Platforms & Habsburg Headhouse Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -102.0, up: 68.0 },
        straightLookAt: { along: -6.0, left: 4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -290.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -85.0, left: 4.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Peron MAV (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Habsburg Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 74.0, left: 68.0, up: 16.0 },
        straightLookAt: { along: 2.0, left: 22.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'underpass-kiosks-dusk',
        label: '8. Underpass Lifts & Butterfly Canopies (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: -9.0, up: 3.4 },
        straightLookAt: { along: 4.0, left: 8.0, up: 5.2 },
        fov: 50
      }
    ]
  }
  if (id === 'szeged') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Vagany MAV (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Vagany Eye-Level & Historic Arch (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: 4.6, up: 2.55 },
        straightLookAt: { along: 28.0, left: 5.6, up: 4.1 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. 1902 Pfaff Brick-Stucco Nagyallomas 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 68.0, up: 15.0 },
        straightLookAt: { along: -14.0, left: 24.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Terminus & 1902 Headhouse Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -165.0, left: -92.0, up: 66.0 },
        straightLookAt: { along: -12.0, left: 8.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. SW Throat & Historic Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -265.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -70.0, left: 5.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Vagany MAV (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1902 Pfaff Nagyallomas 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 68.0, up: 15.0 },
        straightLookAt: { along: -14.0, left: 24.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'terminus-buffers-dusk',
        label: '8. Terminus Buffers & Headhouse Clearance (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 19.0, left: 2.9, up: 2.35 },
        straightLookAt: { along: 33.5, left: -1.8, up: 1.45 },
        fov: 54
      }
    ]
  }
  if (id === 'belgrade-centar') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Prokop Peron 2 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Peron 3/4 Under Prokop Deck & Signs (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -18.5, left: -2.8, up: 2.55 },
        straightLookAt: { along: 26.0, left: -4.4, up: 3.85 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. Prokop 2023 Concourse & Deck 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -102.0, left: 68.0, up: 24.0 },
        straightLookAt: { along: 4.0, left: 6.0, up: 13.5 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Prokop Slab & Canopy Bays Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -175.0, left: -96.0, up: 72.0 },
        straightLookAt: { along: 0.0, left: 0.0, up: 10.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Sava Throat & Prokop Portal (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -3.0, up: 6.5 },
        straightLookAt: { along: -35.0, left: 0.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Prokop Peron 2 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Prokop 2023 Concourse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -102.0, left: 68.0, up: 24.0 },
        straightLookAt: { along: 4.0, left: 6.0, up: 13.5 },
        fov: 48
      },
      {
        name: 'prokop-deck-clearance-dusk',
        label: '8. Prokop Deck Soffit & Track Clearance (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: 0.0, up: 4.4 },
        straightLookAt: { along: 24.0, left: -2.0, up: 5.5 },
        fov: 54
      }
    ]
  }
  if (id === 'istanbul-marmaray') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Peron 1 & Sirkeci Facade (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Peron 1 Eye-Level & Marmaray Hall (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: 4.6, up: 2.55 },
        straightLookAt: { along: 26.0, left: 5.2, up: 4.4 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. Sirkeci Orientalist Facade & Turrets 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: 58.0, up: 15.5 },
        straightLookAt: { along: 4.0, left: 22.0, up: 11.5 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Sirkeci Hub, Marmaray Hall & Bosphorus Aerial',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -92.0, up: 72.0 },
        straightLookAt: { along: 16.0, left: 10.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Through-Hall Portal (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -230.0, left: -2.0, up: 6.2 },
        straightLookAt: { along: -60.0, left: 2.0, up: 8.5 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Peron 1 & Sirkeci (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Sirkeci Orientalist Facade 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: 58.0, up: 15.5 },
        straightLookAt: { along: 4.0, left: 22.0, up: 11.5 },
        fov: 48
      },
      {
        name: 'through-track-bosphorus-dusk',
        label: '8. East Through-Track & Bosphorus Clearance (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 32.0, left: -1.5, up: 4.0 },
        straightLookAt: { along: 160.0, left: -1.0, up: 3.2 },
        fov: 52
      }
    ]
  }
  if (id === 'nis') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Peron 2 Srbija Voz (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Peron 2 Eye-Level & Bilingual Signs (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -31.0, left: 2.30, up: 2.55 },
        straightLookAt: { along: 24.0, left: 3.30, up: 3.70 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Nis Regional Headhouse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: -116.0, up: 14.0 },
        straightLookAt: { along: 2.0, left: -54.0, up: 7.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Platforms & Headhouse Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -155.0, left: 82.0, up: 66.0 },
        straightLookAt: { along: 0.0, left: -24.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -60.0, left: 2.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Peron 2 Srbija Voz (Dusk)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Nis Regional Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: -116.0, up: 14.0 },
        straightLookAt: { along: 2.0, left: -54.0, up: 7.0 },
        fov: 48
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Peron 1 & Headhouse Trackside (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -54.0, left: -12.5, up: 4.0 },
        straightLookAt: { along: 6.0, left: -34.0, up: 6.5 },
        fov: 50
      }
    ]
  }
  if (id === 'sofia-central') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Peron II BDZ (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Peron I Eye-Level & Arched Bays (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 22.0, left: -4.4, up: 4.1 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Sofia 1974 White-Marble Hall 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -118.0, left: -124.0, up: 22.0 },
        straightLookAt: { along: 34.0, left: -42.0, up: 10.5 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Central Hall & 5 Canopy Bays Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -215.0, left: 118.0, up: 86.0 },
        straightLookAt: { along: 16.0, left: 8.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Arched Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -320.0, left: 4.0, up: 7.5 },
        straightLookAt: { along: -95.0, left: 12.0, up: 7.5 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Peron II BDZ (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Sofia 1974 White-Marble Hall 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -118.0, left: -124.0, up: 22.0 },
        straightLookAt: { along: 34.0, left: -42.0, up: 10.5 },
        fov: 48
      },
      {
        name: 'island-canopies-dusk',
        label: '8. Peron II Arched Bays & BDZ Signs (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -38.0, left: 13.5, up: 3.0 },
        straightLookAt: { along: 28.0, left: 16.8, up: 4.5 },
        fov: 50
      }
    ]
  }
  if (id === 'plovdiv') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Peron BDZ (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Viennese Arches (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -31.0, left: 2.30, up: 2.55 },
        straightLookAt: { along: 26.0, left: 3.30, up: 3.90 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. 1908 Pernigoni Pavilion 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 74.0, up: 15.0 },
        straightLookAt: { along: -12.0, left: 25.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. 1908 Headhouse & Platforms Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -175.0, left: -94.0, up: 66.0 },
        straightLookAt: { along: -10.0, left: 4.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Arched Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -275.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -85.0, left: 4.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Peron BDZ (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1908 Pernigoni Pavilion 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 74.0, up: 15.0 },
        straightLookAt: { along: -12.0, left: 25.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'trackside-pavilion-dusk',
        label: '8. 2. Peron & 1908 Headhouse Trackside (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: -8.5, up: 3.8 },
        straightLookAt: { along: -4.0, left: 18.0, up: 8.0 },
        fov: 50
      }
    ]
  }
  if (id === 'ankara-yht') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Peron 1 & 1937 Ankara Gari (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Peron 2/3 Eye-Level & ATG Spanning Bridge (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -44.0, left: -2.85, up: 2.55 },
        straightLookAt: { along: 16.0, left: -4.2, up: 5.5 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. ATG Curved Hall & Diagrid 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -172.0, left: -178.0, up: 22.0 },
        straightLookAt: { along: 28.0, left: -78.0, up: 12.5 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. ATG Curved Hall, Bridge & 1937 Wing Aerial',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -205.0, left: 105.0, up: 86.0 },
        straightLookAt: { along: 35.0, left: -42.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Spanning Bridge Portal (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -235.0, left: -3.5, up: 6.5 },
        straightLookAt: { along: -20.0, left: -2.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Peron 1 & 1937 Wing (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. ATG Curved Hall & Diagrid 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -172.0, left: -178.0, up: 22.0 },
        straightLookAt: { along: 28.0, left: -78.0, up: 12.5 },
        fov: 48
      },
      {
        name: 'overhead-clearance-dusk',
        label: '8. Under Spanning Bridge & Through-Tracks (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -54.0, left: -0.5, up: 4.3 },
        straightLookAt: { along: 55.0, left: -1.5, up: 5.5 },
        fov: 54
      }
    ]
  }
  if (id === 'edirne') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Peron TCDD (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: 3.4, up: 2.55 },
        straightLookAt: { along: 28.0, left: 5.5, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Edirne Gari Pavilion 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 46.0, left: 82.0, up: 14.0 },
        straightLookAt: { along: -26.0, left: 28.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Edirne Gari & Platforms Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -155.0, left: -88.0, up: 62.0 },
        straightLookAt: { along: -18.0, left: 10.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -240.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -60.0, left: 4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Peron TCDD (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Edirne Gari Pavilion 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 46.0, left: 82.0, up: 14.0 },
        straightLookAt: { along: -26.0, left: 28.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'trackside-pavilion-dusk',
        label: '8. Edirne Gari Trackside Glazing (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: -7.5, up: 3.6 },
        straightLookAt: { along: -18.0, left: 22.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'izmit') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Peron YHT TCDD (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Cantilever (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: 3.3, up: 2.55 },
        straightLookAt: { along: 28.0, left: 5.2, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Izmit Gari Coastal YHT Hall 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 102.0, up: 15.0 },
        straightLookAt: { along: -6.0, left: 48.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'coastal-bay-aerial-day',
        label: '4. Station & Gulf of Izmit Sea Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: 118.0, up: 58.0 },
        straightLookAt: { along: 10.0, left: -140.0, up: 2.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -255.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -70.0, left: 2.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Peron YHT TCDD (Dusk)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Izmit Gari Coastal YHT Hall 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 102.0, up: 15.0 },
        straightLookAt: { along: -6.0, left: 48.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'headhouse-bay-dusk',
        label: '8. Canopies & Izmit Gari Trackside (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: -10.5, up: 4.0 },
        straightLookAt: { along: -4.0, left: 38.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'eskisehir') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 2./3. Peron YHT (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 3. Peron Eye-Level & Track 1/2 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -32.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 26.0, left: -4.4, up: 3.9 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Eskisehir YHT Gari Hall 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 118.0, left: -146.0, up: 18.0 },
        straightLookAt: { along: 232.0, left: -72.0, up: 8.5 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. YHT Platforms & Headhouse Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: 95.0, up: 76.0 },
        straightLookAt: { along: 55.0, left: -12.0, up: 7.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & YHT Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -310.0, left: -2.0, up: 6.5 },
        straightLookAt: { along: -80.0, left: 2.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 2./3. Peron YHT (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Eskisehir YHT Gari Hall 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 118.0, left: -146.0, up: 18.0 },
        straightLookAt: { along: 232.0, left: -72.0, up: 8.5 },
        fov: 48
      },
      {
        name: 'island-canopies-dusk',
        label: '8. 2. Peron YHT Wave Canopies (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -26.0, left: 19.5, up: 2.8 },
        straightLookAt: { along: 34.0, left: 20.5, up: 4.3 },
        fov: 50
      }
    ]
  }
  if (id === 'yozgat') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1. Peron YHT TCDD (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: 3.1, up: 2.55 },
        straightLookAt: { along: 28.0, left: 4.5, up: 3.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Yozgat YHT Gari Concourse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 96.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 36.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Yozgat YHT Platforms & Hall Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -155.0, left: -88.0, up: 62.0 },
        straightLookAt: { along: 4.0, left: 16.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West YHT Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -60.0, left: 4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1. Peron YHT TCDD (Dusk)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Yozgat YHT Gari Concourse 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 64.0, left: 96.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 36.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'trackside-concourse-dusk',
        label: '8. Yozgat YHT Trackside Concourse (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: -7.5, up: 3.8 },
        straightLookAt: { along: 4.0, left: 26.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'sivas') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1./2. Peron TCDD (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Historic Arch (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -30.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 26.0, left: -4.4, up: 3.9 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. 1930 Sivas Gari Masonry Pavilion 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 58.0, left: 118.0, up: 15.0 },
        straightLookAt: { along: 0.0, left: 60.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Sivas Gari & Through Canopies Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -165.0, left: -92.0, up: 66.0 },
        straightLookAt: { along: 0.0, left: 24.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Throat & Historic Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -3.0, up: 5.8 },
        straightLookAt: { along: -65.0, left: 4.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1./2. Peron TCDD (Dusk)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1930 Sivas Gari Pavilion 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 58.0, left: 118.0, up: 15.0 },
        straightLookAt: { along: 0.0, left: 60.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'trackside-pavilion-dusk',
        label: '8. Sivas Gari Trackside Arches (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -62.0, left: 14.0, up: 4.2 },
        straightLookAt: { along: 0.0, left: 54.0, up: 8.0 },
        fov: 50
      }
    ]
  }
  if (id === 'erzincan') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 2. Peron TCDD (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 2. Peron Eye-Level & Canopy (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -32.0, left: 2.8, up: 2.55 },
        straightLookAt: { along: 26.0, left: 3.3, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Erzincan Gari Valley Headhouse 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: -88.0, up: 14.0 },
        straightLookAt: { along: -2.0, left: -34.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Erzincan Gari & Valley Backdrop Aerial',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -148.0, left: 82.0, up: 58.0 },
        straightLookAt: { along: -4.0, left: -14.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Valley Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -205.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -45.0, left: -4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 2. Peron TCDD (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Erzincan Gari Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: -88.0, up: 14.0 },
        straightLookAt: { along: -2.0, left: -34.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Erzincan Gari Trackside Glazing (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: -12.5, up: 3.6 },
        straightLookAt: { along: -2.0, left: -30.0, up: 7.0 },
        fov: 50
      }
    ]
  }
  if (id === 'tbilisi-central') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform 1 & GR Sign (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level & Bridge (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -64.0, left: 3.15, up: 2.50 },
        straightLookAt: { along: 14.0, left: 4.85, up: 4.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Sadguris Moedani Terminal 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -120.0, left: -148.0, up: 24.0 },
        straightLookAt: { along: 22.0, left: -66.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Tbilisi Central & Kura Canyon Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -195.0, left: 118.0, up: 76.0 },
        straightLookAt: { along: 14.0, left: -18.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. NW Approach Throat & Bridge (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -230.0, left: -2.0, up: 6.0 },
        straightLookAt: { along: -25.0, left: -2.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform 1 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Sadguris Moedani Terminal 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -120.0, left: -148.0, up: 24.0 },
        straightLookAt: { along: 22.0, left: -66.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'bridge-dadiani-dusk',
        label: '8. Concourse Bridge & 24m Crown (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 52.0, left: -6.5, up: 4.0 },
        straightLookAt: { along: -22.0, left: 26.0, up: 12.5 },
        fov: 50
      }
    ]
  }
  if (id === 'erzurum') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 2. Peron TCDD (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1. Peron Eye-Level & Winter Arch (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -28.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 26.0, left: -4.4, up: 3.9 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. 1939 Erzurum Gari Basalt Headhouse 3/4',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -72.0, left: -86.0, up: 14.5 },
        straightLookAt: { along: -2.0, left: -30.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Erzurum Gari & Snow Plateau Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -155.0, left: 88.0, up: 62.0 },
        straightLookAt: { along: -4.0, left: -12.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Highland Throat & Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -230.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -55.0, left: -4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 2. Peron TCDD (Dusk 20:15)',
        hour: 20.25,
        weather: 'snow',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1939 Erzurum Gari Basalt 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -72.0, left: -86.0, up: 14.5 },
        straightLookAt: { along: -2.0, left: -30.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Erzurum Gari Trackside Arches (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -58.0, left: -10.5, up: 3.6 },
        straightLookAt: { along: -2.0, left: -24.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'kars') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 2. Peron TCDD (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 2. Peron Eye-Level & Winter Arch (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -32.0, left: 2.8, up: 2.55 },
        straightLookAt: { along: 28.0, left: 3.3, up: 3.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. 1899 Kars Gari Basalt Pavilion 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 74.0, left: 86.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 31.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Kars Gari & BTK Eastern Yard Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: -85.0, up: 60.0 },
        straightLookAt: { along: 4.0, left: 14.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. SW Dogu Ekspresi Throat & Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -195.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -40.0, left: 2.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 2. Peron TCDD (Dusk 20:15)',
        hour: 20.25,
        weather: 'snow',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1899 Kars Gari Basalt 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 74.0, left: 86.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 31.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Kars Gari Trackside Arches (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: 9.5, up: 3.6 },
        straightLookAt: { along: 4.0, left: 26.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'akhalkalaki') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform 2 & BTK Hall',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level & Cantilever Canopy',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -30.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 24.0, left: -4.4, up: 3.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Akhalkalaki Folded Cantilever Hall 3/4',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 94.0, left: 98.0, up: 16.0 },
        straightLookAt: { along: 12.0, left: 36.0, up: 9.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Akhalkalaki Gauge-Change & Plateau Aerial',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: -88.0, up: 60.0 },
        straightLookAt: { along: 10.0, left: 18.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. 1435mm BTK Approach & Cantilever Profile',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -190.0, left: -2.0, up: 6.0 },
        straightLookAt: { along: 0.0, left: 16.0, up: 8.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform 2 & BTK (Dusk)',
        hour: 20.25,
        weather: 'snow',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Akhalkalaki Folded Cantilever 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 94.0, left: 98.0, up: 16.0 },
        straightLookAt: { along: 12.0, left: 36.0, up: 9.0 },
        fov: 46
      },
      {
        name: 'trackside-cantilever-dusk',
        label: '8. Trackside Folded Concrete Wing (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -68.0, left: 4.5, up: 4.2 },
        straightLookAt: { along: 12.0, left: 22.0, up: 10.5 },
        fov: 50
      }
    ]
  }
  if (id === 'baku-central') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Platform 1 & ADY Sign (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level & Arched Shed (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -34.0, left: -3.2, up: 2.65 },
        straightLookAt: { along: 44.0, left: -5.5, up: 6.2 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. Moorish-Azeri Sabunchu & 40m Tower 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 248.0, left: -72.0, up: 28.0 },
        straightLookAt: { along: 152.0, left: 4.0, up: 14.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Terminus, Headhouse & Baku Bay Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -195.0, left: -125.0, up: 78.0 },
        straightLookAt: { along: 68.0, left: 10.0, up: 12.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. NE Throat & Arched Shed Portal (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -2.0, up: 6.5 },
        straightLookAt: { along: -95.0, left: -4.0, up: 9.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Platform 1 (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Moorish-Azeri Sabunchu & Tower 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 248.0, left: -72.0, up: 28.0 },
        straightLookAt: { along: 152.0, left: 4.0, up: 14.0 },
        fov: 48
      },
      {
        name: 'buffers-concourse-dusk',
        label: '8. Terminus Buffers & Concourse Portal (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 10.0, left: -3.2, up: 2.7 },
        straightLookAt: { along: 46.0, left: -2.0, up: 5.5 },
        fov: 54
      }
    ]
  }
  if (id === 'ganja') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 2-ci Peron ADY (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1-ci Peron Eye-Level & Arch Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 24.0, left: -4.4, up: 3.9 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Ganja Aghlay Limestone Headhouse 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -12.0, left: -112.0, up: 16.0 },
        straightLookAt: { along: 8.0, left: -50.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Ganja Platforms & Headhouse Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: 78.0, up: 64.0 },
        straightLookAt: { along: 2.0, left: -24.0, up: 7.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Approach Throat & Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -315.0, left: -2.0, up: 6.0 },
        straightLookAt: { along: -110.0, left: -6.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 2-ci Peron ADY (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Ganja Aghlay Headhouse 3/4 (Night 22:30)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -12.0, left: -112.0, up: 16.0 },
        straightLookAt: { along: 8.0, left: -50.0, up: 8.5 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Ganja Trackside Arches & Portico (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -54.0, left: -16.0, up: 3.8 },
        straightLookAt: { along: 8.0, left: -40.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'kurdamir') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> 1-ci Peron ADY (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. 1-ci Peron Eye-Level & Steel Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: 4.1, up: 2.55 },
        straightLookAt: { along: 26.0, left: 5.2, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Kurdamir Steppe Headhouse 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 52.0, left: 84.0, up: 13.5 },
        straightLookAt: { along: -1.0, left: 32.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Kurdamir Steppe Station Aerial (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -135.0, left: -76.0, up: 56.0 },
        straightLookAt: { along: -4.0, left: 16.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. West Steppe Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -315.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -115.0, left: 4.0, up: 5.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> 1-ci Peron ADY (Dusk 20:15)',
        hour: 20.25,
        weather: 'rain',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Kurdamir Steppe Headhouse 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 52.0, left: 84.0, up: 13.5 },
        straightLookAt: { along: -1.0, left: 32.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Kurdamir Trackside & Canopies (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: 11.0, up: 3.6 },
        straightLookAt: { along: 2.0, left: 26.0, up: 6.5 },
        fov: 50
      }
    ]
  }
  if (id === 'aktau-port') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Mangistau KTZ (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level & Wave Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -30.0, left: 4.1, up: 2.55 },
        straightLookAt: { along: 34.0, left: 5.3, up: 3.8 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Mangistau Steppe Terminal 3/4 (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 66.0, left: 78.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 26.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Mangistau & Caspian Steppe Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: -82.0, up: 60.0 },
        straightLookAt: { along: 6.0, left: 14.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Aktau Port Approach & Wave Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -185.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -25.0, left: 4.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Mangistau KTZ (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Mangistau Steppe Terminal 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 66.0, left: 78.0, up: 15.0 },
        straightLookAt: { along: 4.0, left: 26.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Mangistau Trackside & Terrace (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -52.0, left: 11.5, up: 3.8 },
        straightLookAt: { along: 8.0, left: 24.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'beyneu') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Beyneu KTZ (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 1 Eye-Level & Wave Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: -3.2, up: 2.55 },
        straightLookAt: { along: 30.0, left: -4.4, up: 3.8 },
        fov: 50
      },
      {
        name: 'through-track-clear-day',
        label: '3. Through-Reverse SE Throat (No Buffer Wall!)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 12.0, left: 0.0, up: 4.2 },
        straightLookAt: { along: 110.0, left: 0.0, up: 2.0 },
        fov: 48
      },
      {
        name: 'shed-aerial-day',
        label: '4. Beyneu Junction & Steppe Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -145.0, left: -78.0, up: 58.0 },
        straightLookAt: { along: -18.0, left: 22.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'facade-3q-day',
        label: '5. Beyneu Headhouse 3/4 Facade (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 48.0, left: 102.0, up: 14.0 },
        straightLookAt: { along: -24.0, left: 42.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Beyneu KTZ (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Beyneu Headhouse 3/4 Facade (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 48.0, left: 102.0, up: 14.0 },
        straightLookAt: { along: -24.0, left: 42.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Platform 2 & Trackside Headhouse (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -62.0, left: 11.5, up: 3.6 },
        straightLookAt: { along: -10.0, left: 32.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'shalkar') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Shalkar KTZ (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Platform 2 Eye-Level & Canopy (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -36.0, left: -9.8, up: 2.55 },
        straightLookAt: { along: 24.0, left: -11.0, up: 3.7 },
        fov: 50
      },
      {
        name: 'facade-3q-day',
        label: '3. Shalkar Pavilion Headhouse 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 66.0, left: -82.0, up: 14.0 },
        straightLookAt: { along: 4.0, left: -30.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. Shalkar & Trans-Aral Steppe Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -150.0, left: 76.0, up: 60.0 },
        straightLookAt: { along: -10.0, left: -12.0, up: 6.5 },
        fov: 46
      },
      {
        name: 'approach-throat-day',
        label: '5. Approach Throat & Canopies (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -195.0, left: -2.0, up: 5.5 },
        straightLookAt: { along: -40.0, left: -6.0, up: 6.0 },
        fov: 46
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Shalkar KTZ (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Shalkar Pavilion Headhouse 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 66.0, left: -82.0, up: 14.0 },
        straightLookAt: { along: 4.0, left: -30.0, up: 7.5 },
        fov: 46
      },
      {
        name: 'trackside-headhouse-dusk',
        label: '8. Trackside Headhouse & Platforms (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -56.0, left: -13.5, up: 3.8 },
        straightLookAt: { along: 10.0, left: -28.0, up: 7.5 },
        fov: 50
      }
    ]
  }
  if (id === 'york') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> York LNER (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. ECML Platform & Curved-Rib Shed (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -32.0, left: -3.2, up: 2.6 },
        straightLookAt: { along: 34.0, left: -4.2, up: 6.5 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. Victorian Yellow-Brick Headhouse 3/4 (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 78.0, left: 108.0, up: 16.0 },
        straightLookAt: { along: -20.0, left: 50.0, up: 9.5 },
        fov: 46
      },
      {
        name: 'shed-aerial-day',
        label: '4. 3-Bay Curved-Rib Train Shed Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -235.0, left: -95.0, up: 68.0 },
        straightLookAt: { along: -40.0, left: 8.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. North Shed Portal & Fanlight (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -245.0, left: -3.0, up: 6.5 },
        straightLookAt: { along: -120.0, left: 0.0, up: 10.0 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> York LNER (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. Victorian Yellow-Brick Headhouse 3/4 (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: 78.0, left: 108.0, up: 16.0 },
        straightLookAt: { along: -20.0, left: 50.0, up: 9.5 },
        fov: 46
      },
      {
        name: 'shed-interior-dusk',
        label: '8. Under Curved-Rib Arches & LNER Signs (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -74.0, left: 4.5, up: 3.2 },
        straightLookAt: { along: 24.0, left: 2.0, up: 8.5 },
        fov: 52
      }
    ]
  }
  if (id === 'basel-sbb') {
    return [
      {
        name: 'window-platform-day',
        label: '1. Window Seat -> Basel SBB (Day 14:00)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'platform-eye-day',
        label: '2. Perron Gleis 3/4 & SBB Perronhalle (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -24.0, left: -3.2, up: 2.6 },
        straightLookAt: { along: 42.0, left: -4.2, up: 6.5 },
        fov: 52
      },
      {
        name: 'facade-3q-day',
        label: '3. 1907 Neo-Baroque Headhouse & Twin Domes (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -24.0, left: 80.0, up: 15.0 },
        straightLookAt: { along: 46.0, left: 32.0, up: 12.0 },
        fov: 54
      },
      {
        name: 'shed-aerial-day',
        label: '4. Twin Domes & Swiss Perronhalle Aerial (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -165.0, left: -102.0, up: 76.0 },
        straightLookAt: { along: 45.0, left: -4.0, up: 11.0 },
        fov: 48
      },
      {
        name: 'approach-throat-day',
        label: '5. West Perronhalle Portal & Canopies (Day)',
        hour: 14.0,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -120.0, left: -3.0, up: 6.5 },
        straightLookAt: { along: 20.0, left: -2.0, up: 9.5 },
        fov: 48
      },
      {
        name: 'window-platform-dusk',
        label: '6. Window Seat -> Basel SBB (Dusk 20:15)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        windowSeat: true
      },
      {
        name: 'facade-3q-night',
        label: '7. 1907 Neo-Baroque Headhouse & Domes (Night)',
        hour: 22.5,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -24.0, left: 80.0, up: 15.0 },
        straightLookAt: { along: 46.0, left: 32.0, up: 12.0 },
        fov: 54
      },
      {
        name: 'perronhalle-dusk',
        label: '8. Gleis 1/2 SBB Signs & Mondaine Clocks (Dusk)',
        hour: 20.25,
        weather: 'clear',
        at: 0,
        straightPosition: { along: -16.0, left: 4.8, up: 3.0 },
        straightLookAt: { along: 76.0, left: 5.5, up: 6.8 },
        fov: 52
      }
    ]
  }
  return [
    { name: 'platform-eye-day', label: '1. Platform Eye (Day)', hour: 14.0, weather: 'clear', at: 0, straightPosition: { along: -25, left: 4.2, up: 2.6 }, straightLookAt: { along: 25, left: 4.0, up: 4.0 }, fov: 50 },
    { name: 'shed-aerial-day', label: '2. Aerial (Day)', hour: 14.0, weather: 'clear', at: 0, straightPosition: { along: -150, left: -110, up: 70 }, straightLookAt: { along: 0, left: 0, up: 8 }, fov: 46 }
  ]
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const outDir = resolve(o.out)
  const verifyDir = resolve(o.verifyDir, o.station)
  mkdirSync(outDir, { recursive: true })
  mkdirSync(verifyDir, { recursive: true })

  const ssr = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
  const [net] = ssr.modules
  await ssr.server.close()
  const stop = net.getStationStopS(net.getStationIndexById(o.station))
  const loop = net.GLOBAL_LOOP_LENGTH_M
  const routeS = (along) => (((stop + along) % loop) + loop) % loop

  const preview = o.url ? null : await startPreview(o.port)
  const base = withMutedQuery(o.url ?? preview.url)
  const url = base + (base.includes('?') ? '&' : '?') + 'debugCamera=1'
  const { browser, context } = await launchWebGpuBrowser({
    width: o.width,
    height: o.height,
    dpr: 1,
    extraArgs: ['--mute-audio']
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(
      () => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')),
      null,
      { timeout: 120_000 }
    )
    await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })

    const shots = shotsForStation(o.station)
    const cells = []
    const shotStats = []
    const hashes = new Set()

    for (const shot of shots) {
      await page.evaluate(
        async ({ s, hour, weather, stationId }) => {
          const e = window.__CHILL_WINDOW_ENGINE__
          e.setActiveDrawer('none')
          e.setRouteDistanceForTest(s)
          e.setClimateForTest({ localSolarTime: hour, weather, freezeClock: true })
          const t0 = performance.now()
          while (performance.now() - t0 < 30_000) {
            await new Promise((r) => setTimeout(r, 200))
            const st = e.getStationSurroundingsDiagnostics?.().stations ?? []
            if (st.some((k) => k.id === stationId && k.state === 'ready' && (k.reveal ?? 1) >= 1)) break
          }
          // Re-pin exact stop distance after async pack streaming so Shot 1 matches docked train position
          e.setRouteDistanceForTest(s)
        },
        { s: routeS(shot.at ?? 0), hour: shot.hour, weather: shot.weather, stationId: o.station }
      )
      await waitFrames(page, 25)
      if (shot.windowSeat) {
        await page.evaluate(() => {
          window.__chillDebug.camera.window()
          window.__CHILL_WINDOW_ENGINE__.setCameraMode?.('window')
        })
      } else if (shot.straightPosition && shot.straightLookAt) {
        await page.evaluate((p) => {
          const cam = window.__chillDebug.camera
          // Measure canonical straight track basis at the stop (unaffected by terminus fold past +32 m!)
          const o = cam.set({ position: { along: 0, left: 0, up: 0 }, lookAt: { along: 10, left: 0, up: 0 } }).position
          const pf = cam.set({ position: { along: 10, left: 0, up: 0 }, lookAt: { along: 20, left: 0, up: 0 } }).position
          const pl = cam.set({ position: { along: 0, left: 10, up: 0 }, lookAt: { along: 10, left: 10, up: 0 } }).position
          const fx = (pf[0] - o[0]) / 10, fz = (pf[2] - o[2]) / 10
          const lx = (pl[0] - o[0]) / 10, lz = (pl[2] - o[2]) / 10
          const toW = (q) => [
            o[0] + fx * q.along + lx * q.left,
            o[1] + q.up,
            o[2] + fz * q.along + lz * q.left
          ]
          cam.set({ position: toW(p.straightPosition), lookAt: toW(p.straightLookAt), fov: p.fov ?? 48, follow: false })
        }, shot)
      } else {
        await page.evaluate(
          (p) => window.__chillDebug.camera.set({ position: p.position, lookAt: p.lookAt, fov: p.fov ?? 48 }),
          shot
        )
      }
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.resetPerfProfile())
      await waitFrames(page, 35)
      const { dataUrl, perf, diag } = await page.evaluate(() => {
        const e = window.__CHILL_WINDOW_ENGINE__
        return {
          dataUrl: e.captureFrame(),
          perf: e.getPerfProfile(),
          diag: e.getStationSurroundingsDiagnostics?.()?.stations?.[0] ?? null
        }
      })
      const rawPng = Buffer.from(dataUrl.split(',')[1], 'base64')
      const hash = createHash('sha1').update(rawPng).digest('hex').slice(0, 12)
      hashes.add(hash)

      const indivPath = resolve(verifyDir, `${shot.name}.webp`)
      await sharp(rawPng).webp({ quality: 86 }).toFile(indivPath)

      const resized = await sharp(rawPng).resize({ width: o.cellW, height: o.cellH, fit: 'cover' }).toBuffer()
      const labeled = await sharp(resized)
        .composite([{ input: makeLabelSvg(shot.label, o.cellW), top: 0, left: 0 }])
        .webp({ quality: 84 })
        .toBuffer()
      cells.push(labeled)

      const drawCalls = perf?.phases?.drawCalls?.max ?? 0
      const p95Ms = perf?.phases?.frameDeltaMs?.p95 ?? 0
      const avgDeltaMs = perf?.phases?.frameDeltaMs?.avg ?? 0
      const fps = avgDeltaMs > 0 ? Number((1000 / avgDeltaMs).toFixed(1)) : 0
      shotStats.push({ name: shot.name, hash, fps, drawCalls, avgMs: avgDeltaMs, p95Ms, tris: diag ? Object.values(diag.rings).reduce((s, r) => s + r.triangles, 0) : 0 })
      console.log(`[hero-probe] ${o.station} ${shot.name}: hash=${hash} fps=${fps} draws=${drawCalls} p95=${p95Ms.toFixed(1)}ms`)
    }

    const cols = 4
    const rows = Math.ceil(cells.length / cols)
    const comps = cells.map((input, i) => ({
      input,
      top: Math.floor(i / cols) * o.cellH,
      left: (i % cols) * o.cellW
    }))
    const contactPath = o.contactFile ? resolve(o.contactFile) : resolve(outDir, 'contact.webp')
    mkdirSync(resolve(contactPath, '..'), { recursive: true })
    await sharp({
      create: { width: cols * o.cellW, height: rows * o.cellH, channels: 3, background: '#10141a' }
    })
      .composite(comps)
      .webp({ quality: 86 })
      .toFile(contactPath)

    const audio = await readAudioMuteState(page).catch(() => null)
    const maxDrawCalls = Math.max(0, ...shotStats.map((s) => s.drawCalls))
    const report = {
      station: o.station,
      version: o.version,
      contactPath,
      uniqueHashes: hashes.size,
      totalShots: shots.length,
      maxDrawCalls,
      audio,
      errors,
      shots: shotStats
    }
    writeFileSync(resolve(verifyDir, 'report.json'), JSON.stringify(report, null, 2) + '\n')
    console.log(`[hero-probe] wrote ${contactPath} | unique=${hashes.size}/${shots.length} | maxDrawCalls=${maxDrawCalls} | errors=${errors.length}`)
    if (errors.length > 0) throw new Error(`hero probe saw ${errors.length} errors: ${errors[0]}`)
    if (hashes.size < shots.length) throw new Error(`frozen/duplicate frames detected (${hashes.size}/${shots.length} unique)`)
    // The frame rate decides. A high draw count is only a reason to look for the cause.
    if (maxDrawCalls > LIMITS.drawCalls) console.log(`[hero-probe] note: ${maxDrawCalls} draw calls, above the guide of ${LIMITS.drawCalls}`)
    const slow = shotStats.filter((s) => s.avgMs > LIMITS.avgMs || s.p95Ms > LIMITS.p95Ms)
    if (slow.length) throw new Error(`below ${Math.round(1000 / LIMITS.avgMs)} fps: ${slow.map((s) => `${s.name} ${s.fps} fps, p95 ${s.p95Ms.toFixed(1)} ms`).join('; ')}`)
  } finally {
    await browser.close()
    preview?.stop()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
