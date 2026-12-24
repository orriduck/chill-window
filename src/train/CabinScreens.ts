import * as THREE from 'three/webgpu'
import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import { pidItinerary, type SbbPidRouteState } from './SbbPidDisplay'

interface Page {
  stop: string
  terminus: string
  after: string[]
  clock: string
  minutes: number
  dwelling: boolean
  speed: number
}

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, page: Page) => void

const SANS = '"Helvetica Neue", Arial, sans-serif'
const HAN = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
const KANA = '"Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", sans-serif'

function line(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, fill: string, width: number): void {
  ctx.font = font
  ctx.fillStyle = fill
  ctx.fillText(text, x, y, width)
}

/** A text sign: small letters on a coarse grid, one lamp for each point. */
function lamps(rows: number, lines: (page: Page) => { text: string; fill: string; font: string }[]): Painter {
  return (ctx, w, h, page) => {
    ctx.fillStyle = '#070808'
    ctx.fillRect(0, 0, w, h)
    const pitch = h / rows
    const columns = Math.floor(w / pitch)
    const grid = document.createElement('canvas')
    grid.width = columns
    grid.height = rows
    const g = grid.getContext('2d', { willReadFrequently: true })!
    g.textBaseline = 'middle'
    const entries = lines(page)
    entries.forEach(({ text, fill, font }, i) => line(g, text, 2, (rows * (i + 0.5)) / entries.length + 0.5, font, fill, columns - 4))
    const { data } = g.getImageData(0, 0, columns, rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = (y * columns + x) * 4
        const lit = data[i + 3] > 105
        ctx.fillStyle = lit ? `rgb(${data[i]},${data[i + 1]},${data[i + 2]})` : '#15171a'
        ctx.beginPath()
        ctx.arc((x + 0.5) * pitch, (y + 0.5) * pitch, pitch * 0.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}

/** Dark blue page with a light blue title bar. */
const amtrak: Painter = (ctx, w, h, page) => {
  ctx.fillStyle = '#12395c'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#3f9fcb'
  ctx.fillRect(0, 0, w, 52)
  line(ctx, page.dwelling ? 'Now at' : 'Next Stop', 26, 27, `600 28px ${SANS}`, '#ffffff', 300)
  ctx.textAlign = 'right'
  line(ctx, page.clock, w - 24, 27, `600 28px ${SANS}`, '#ffffff', 140)
  ctx.textAlign = 'left'
  line(ctx, page.stop, 26, 112, `700 48px ${SANS}`, '#ffffff', w - 52)
  line(ctx, page.dwelling ? 'Please watch your step.' : `Arriving in ${page.minutes} min`, 26, 162, `400 26px ${SANS}`, '#cfe3f0', w - 52)
  line(ctx, `Acela to ${page.terminus}`, 26, 232, `400 24px ${SANS}`, '#8fc3dd', w - 52)
}

/** White page, a large pale rose disc and thin plum letters. */
const inoui: Painter = (ctx, w, h, page) => {
  ctx.fillStyle = '#f7eef0'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#f3c9d0'
  ctx.beginPath()
  ctx.arc(w * 0.5, h * 0.55, h * 0.47, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8c1d3f'
  ctx.fillRect(0, h - 14, w * 0.3, 14)
  ctx.fillStyle = '#2f7fb5'
  ctx.fillRect(w * 0.7, h - 14, w * 0.3, 14)
  line(ctx, 'TGV INOUI', 22, 28, `600 20px ${SANS}`, '#8c1d3f', 140)
  ctx.textAlign = 'right'
  line(ctx, page.clock, w - 22, 28, `500 24px ${SANS}`, '#4b2a38', 120)
  ctx.textAlign = 'center'
  line(ctx, page.dwelling ? 'BIENVENUE À' : 'PROCHAIN ARRÊT', w / 2, 92, `400 24px ${SANS}`, '#8c1d3f', w - 60)
  line(ctx, page.stop, w / 2, 142, `300 48px ${SANS}`, '#4b2a38', w - 50)
  line(ctx, page.dwelling ? `Direction ${page.terminus}` : `dans ${page.minutes} min`, w / 2, 194, `400 24px ${SANS}`, '#8c1d3f', w - 80)
  ctx.textAlign = 'left'
}

/** Pale page in two languages, with the ring of the journey in the corner. */
const lyria: Painter = (ctx, w, h, page) => {
  ctx.fillStyle = '#eef3f5'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#d2203c'
  ctx.fillRect(0, 0, w, 8)
  line(ctx, 'Prochain arrêt · Nächster Halt', 24, 42, `400 24px ${SANS}`, '#5b6b77', w - 48)
  line(ctx, page.stop, 24, 96, `600 44px ${SANS}`, '#1d2b36', w - 48)
  page.after.slice(0, 2).forEach((name, i) => line(ctx, name, 24, 152 + i * 32, `400 23px ${SANS}`, '#5b6b77', w - 190))
  line(ctx, page.terminus, 24, 226, `600 26px ${SANS}`, '#1d2b36', w - 190)
  ctx.lineWidth = 9
  ctx.strokeStyle = '#c4d6de'
  ctx.beginPath()
  ctx.arc(w - 80, h - 72, 50, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#2d87a8'
  ctx.beginPath()
  ctx.arc(w - 80, h - 72, 50, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (page.dwelling ? 1 : Math.max(0.06, 1 - page.minutes / 40)))
  ctx.stroke()
  ctx.textAlign = 'center'
  line(ctx, page.clock, w - 80, h - 70, `600 25px ${SANS}`, '#1d2b36', 84)
  ctx.textAlign = 'left'
}

/** Television page: sky, green hills, and the data strip along the foot. */
const fuxing: Painter = (ctx, w, h, page) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#2f86c9')
  sky.addColorStop(1, '#cfe9f3')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  for (const [base, height, fill, phase] of [[168, 40, '#7fae9c', 0.4], [186, 30, '#4f8f5c', 2.1], [204, 16, '#6fb04b', 4]] as const) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, base - height * (0.5 + 0.5 * Math.sin(x / 67 + phase) * Math.cos(x / 131 + phase)))
    ctx.lineTo(w, h)
    ctx.fill()
  }
  ctx.shadowColor = '#12406a'
  ctx.shadowBlur = 5
  line(ctx, page.dwelling ? '到达 Now at' : '下一站 Next', 22, 34, `600 25px ${HAN}`, '#ffffff', 300)
  line(ctx, page.stop, 22, 82, `700 44px ${HAN}`, '#ffffff', w - 44)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#0d3b6e'
  ctx.fillRect(0, 212, w, 44)
  line(ctx, page.clock, 22, 235, `600 25px ${SANS}`, '#ffffff', 110)
  line(ctx, `时速 ${page.speed} km/h`, 146, 235, `500 23px ${HAN}`, '#ffffff', 190)
  line(ctx, `开往 ${page.terminus}`, 340, 235, `500 23px ${HAN}`, '#ffffff', 156)
}

const RED = '#ff3b1f'
const SCREENS: Partial<Record<TrainModelId, { main?: Painter; sign?: Painter; signSize?: [number, number] }>> = {
  'amtrak-avelia-liberty': { main: amtrak },
  'sncf-tgv-m': { main: inoui },
  'tgv-lyria': { main: lyria },
  'cr400bf-fuxing': {
    main: fuxing,
    signSize: [256, 128],
    sign: (ctx, w, h, page) => {
      ctx.fillStyle = '#0d3b6e'
      ctx.fillRect(0, 0, w, h)
      line(ctx, page.dwelling ? '到达' : '下一站', 14, 36, `600 30px ${HAN}`, '#ffffff', w - 28)
      line(ctx, page.stop, 14, 86, `700 34px ${HAN}`, '#ffe27a', w - 28)
    }
  },
  'cr220j-fuxing': {
    signSize: [768, 126],
    sign: lamps(16, (p) => [{ text: p.dwelling ? `到达 ${p.stop}` : `下一站 ${p.stop}  ${p.speed}km/h`, fill: RED, font: `13px ${HAN}` }])
  },
  'e5-shinkansen': {
    signSize: [1024, 119],
    sign: lamps(24, (p) => [
      { text: p.dwelling ? `ただいま ${p.stop}` : `次は ${p.stop}   Next ${p.stop}`, fill: '#ffb347', font: `600 12px ${KANA}` },
      { text: `${p.terminus} ゆき   For ${p.terminus}`, fill: '#58e08a', font: `10px ${KANA}` }
    ])
  },
  'amtrak-acela': {
    signSize: [512, 128],
    sign: lamps(20, (p) => [
      { text: p.dwelling ? 'Now at' : `Next stop, ${p.minutes} min`, fill: '#d8e83a', font: `9px ${SANS}` },
      { text: p.stop, fill: '#d8e83a', font: `9px ${SANS}` }
    ])
  }
}

/** The live screens of the end walls. Each train has its own hardware (`cabin_ends.py`) and its own pages. */
export class CabinScreens {
  private readonly faces: { ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture; material: THREE.MeshBasicNodeMaterial; paint: Painter }[] = []
  private lastKey = ''

  constructor(walls: THREE.Object3D, model: TrainModelId) {
    const design = SCREENS[model]
    for (const [name, paint, size] of [['screen_main', design?.main, [512, 256]], ['screen_sign', design?.sign, design?.signSize]] as const) {
      const meshes: THREE.Mesh[] = []
      walls.traverse((o) => { if (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.name === name) meshes.push(o) })
      if (!meshes.length || !paint || !size || typeof document === 'undefined') continue
      const canvas = document.createElement('canvas')
      canvas.width = size[0]
      canvas.height = size[1]
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.textBaseline = 'middle'
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 8
      texture.flipY = false
      const material = new THREE.MeshBasicNodeMaterial({ map: texture })
      for (const mesh of meshes) mesh.material = material
      this.faces.push({ ctx, texture, material, paint })
    }
    this.update({ currentStationIndex: 1, nextStationIndex: 1, nextStationDistanceM: 0, speedMs: 0, localSolarTime: 16.48, phase: 'dwelling' })
  }

  public update(state: SbbPidRouteState): void {
    if (!this.faces.length) return
    const dwelling = state.phase === 'dwelling'
    const anchor = dwelling && state.currentStationIndex !== null ? state.currentStationIndex : state.nextStationIndex
    const now = Math.floor((((state.localSolarTime % 24) + 24) % 24) * 60)
    const minutes = state.rideMin ?? Math.max(1, Math.round(state.nextStationDistanceM / Math.max(18, state.speedMs) / 60))
    const speed = Math.round((state.speedMs * 3.6) / 10) * 10
    const key = [anchor, state.bostonDeparture, state.heading, dwelling, now, minutes, speed].join('|')
    if (key === this.lastKey) return
    this.lastKey = key
    const { headerStation, stops, terminus } = pidItinerary(anchor, state.bostonDeparture ?? false, state.heading)
    const page: Page = {
      stop: headerStation.name,
      terminus: terminus.name,
      after: stops.map((s) => s.name),
      clock: `${String(Math.floor(now / 60)).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`,
      minutes,
      dwelling,
      speed
    }
    for (const face of this.faces) {
      face.paint(face.ctx, face.ctx.canvas.width, face.ctx.canvas.height, page)
      face.texture.needsUpdate = true
    }
  }

  public dispose(): void {
    for (const face of this.faces) {
      face.texture.dispose()
      face.material.dispose()
    }
  }
}
