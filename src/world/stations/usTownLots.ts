import * as THREE from 'three/webgpu'
import { castFromAbove, highView } from '../../atmosphere/castFromAbove'
import { accToGeometry, buildTownHouse, newAcc, pick, SURF_PLAIN, type Acc, type TownLook } from './StationKitGeometry'
import type { TownHouse } from './LegTowns'
import { matchUsUrbanSlot, type FootprintObb2D as Box, type UsUrbanSlot } from './usUrbanMatch'
import { grade, Obstacles, planLot, type Sample, type Slot } from './usYards'
import { buildUsUrbanInstancedMeshes } from './usUrbanKit'
import type { StationSurfaceLike } from './StationSurroundings'
import type { Leg } from '../boston/portland/track'
import type { LegLandmark } from '../measuredLine'
import { legScapeCover } from '../legScape'
import { roadsBetween, type TownRoads } from './legRoads'
import houseLegs from './usHouseLegs.json'

// LegTowns loads this module only for US lines. Boston–Brunswick is the one US
// service with unnamed town streams, shared across the forks and all three legs.
const coastEnabled = ['boston-portland', 'portland-freeport', 'freeport-brunswick'].every((id) => houseLegs.includes(id))
export const hasHousing = (legId?: string) => legId === undefined ? coastEnabled : houseLegs.includes(legId)

export function ground(
  surface: StationSurfaceLike,
  x: number,
  z: number,
  start: number,
  length: number,
  leg: Leg | undefined,
  clearance: number,
  dryM: number,
  lakeY: (s: number) => number,
  originY: number
) {
  const land = surface.evaluateWorldSurface(x, z)
  if (
    land.nearestS <= start ||
    land.nearestS >= start + length ||
    (land.leg && land.leg !== leg) ||
    Math.abs(land.lateralM) < clearance ||
    land.height === undefined ||
    land.height < Math.max(dryM, lakeY(land.nearestS)) + 0.3 ||
    legScapeCover(land.nearestS, land.lateralM)?.lake ||
    (surface.riverNear?.(x, z)?.out ?? Infinity) < 0.5
  )
    return null
  return land.height - originY
}

interface Piece {
  slots: Slot[]
  fallback: Acc
  shells: Acc
  nearShell?: THREE.Mesh
  far?: THREE.Mesh
  models?: THREE.InstancedMesh[]
  loading?: boolean
  attempts: number
  retryAt: number
  x: number
  z: number
}

export class UsTownLots {
  readonly grid = new Obstacles()
  private readonly urban: UsUrbanSlot[] = []
  private readonly pieces = new Map<string, Piece>()
  private gone = false

  constructor(
    private group: THREE.Group,
    private name: string,
    private day: THREE.Node<'float'> | undefined,
    private ground?: Sample
  ) {}

  boundaries(
    roads: TownRoads,
    world: (at: number, side: number) => { x: number; z: number },
    anchor: THREE.Vector3,
    houses: TownHouse[],
    first: number,
    start: number,
    end: number,
    from: number,
    to: number,
    place: (h: TownHouse) => Omit<Box, 'hu' | 'hv'>,
    parents: Set<number>,
    landmarks: (LegLandmark & { past: number })[]
  ) {
    const local = (at: number, side: number) => {
      const p = world(at, side)
      return { x: p.x - anchor.x, z: p.z - anchor.z }
    }
    this.grid.roads(roadsBetween(roads, from - 150, to + 150), local)
    // Include neighbouring tiles before they stream in. The grade test confines props to their own tile.
    for (let i = first; i < houses.length && houses[i].past < to + 150; i++) {
      const h = houses[i]
      if (h.wingOf !== undefined) parents.add(h.wingOf)
      if ((i >= start && i < end) || !h.lengthM || Math.abs(h.lateralM) > 340) continue
      const p = place(h)
      this.grid.add({ ...p, x: p.x - anchor.x, z: p.z - anchor.z, hu: h.lengthM / 2, hv: h.widthM / 2 })
    }
    for (const lm of landmarks) {
      if (lm.past < from - 150 || lm.past > to + 150) continue
      const p = local(lm.past, lm.lateralM),
        q = local(lm.past, lm.lateralM + 1)
      this.grid.add({ ...p, ux: q.z - p.z, uz: p.x - q.x, hu: lm.excludeAlongHalfM, hv: lm.excludeSideHalfM })
    }
  }

  take(
    b: Box,
    h: TownHouse,
    seed: number,
    height: number,
    base: number,
    top: number,
    wing: boolean,
    look: TownLook | undefined,
    plains: boolean,
    foot: number
  ): boolean | undefined {
    if (Math.abs(h.lateralM) > 220) return
    if (this.ground && look) {
      const plan = planLot(
        {
          ...b,
          seed,
          height,
          wing,
          plains,
          flags: h.flags ?? 0,
          yard: Math.abs(h.lateralM) <= 120,
          wall: pick(look.clapboardWalls ?? look.walls, seed * 7 + 3),
          brick: pick(look.brickWalls ?? look.walls, seed * 7 + 3),
          roof: pick(look.roofs, seed * 3 + 1)
        },
        b,
        this.grid,
        this.ground
      )
      if (plan) {
        const key = String(Math.floor(h.past / 360))
        let part = this.pieces.get(key)
        if (!part) {
          part = { x: b.x, z: b.z, slots: [], fallback: newAcc(), shells: newAcc(), attempts: 0, retryAt: 0 }
          this.pieces.set(key, part)
        }
        part.slots.push(...plan.slots)
        const draw = (acc: Acc) =>
          buildTownHouse(acc, h.wingOf ?? seed, b.x, b.z, b.ux, b.uz, b.hu, b.hv, base - foot, top, height, look, true, h.flags)
        draw(part.fallback)
        if (!plan.replace) {
          // Preserve packed wings. Remove the procedural window grid only while loose frames are visible.
          const acc = part.shells,
            start = acc.tint.length
          draw(acc)
          for (let i = start + 3; i < acc.tint.length; i += 4) {
            if (Math.round(acc.tint[i] * 255) % 4 === 0) acc.tint[i] = SURF_PLAIN / 255
          }
        }
        return true
      }
    }
    if (wing || this.grid.blocked(b, 0.75) || (this.ground && !grade(b, this.ground))) return
    const slot = matchUsUrbanSlot({
      ...b,
      seed,
      lengthM: b.hu * 2,
      widthM: b.hv * 2,
      heightM: height,
      baseY: base,
      groundY: top,
      flags: h.flags
    })
    if (slot) {
      this.urban.push(slot)
      return true
    }
  }

  build(material: THREE.Material) {
    if (this.urban.length)
      void buildUsUrbanInstancedMeshes(this.urban, this.day, this.name).then(
        (meshes) => {
          for (const m of meshes) {
            if (this.gone) m.dispose()
            else this.group.add(m)
          }
        },
        (err) => console.warn('[LegTowns] usUrbanKit failed:', err)
      )
    for (const p of this.pieces.values()) {
      if (p.shells.idx.length) {
        const shell = (p.nearShell = new THREE.Mesh(accToGeometry(p.shells), material))
        shell.name = this.name + '_wings'
        shell.visible = false
        shell.userData.kitBrickShare = 1
        this.group.add(shell)
        p.shells = newAcc()
      }
      // One instanced batch per type along the line, even where the strip straddles four map cells.
      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity
      for (const s of p.slots) {
        minX = Math.min(minX, s.x)
        maxX = Math.max(maxX, s.x)
        minZ = Math.min(minZ, s.z)
        maxZ = Math.max(maxZ, s.z)
      }
      p.x = (minX + maxX) / 2
      p.z = (minZ + maxZ) / 2
      if (!p.fallback.idx.length) continue
      const m = (p.far = new THREE.Mesh(accToGeometry(p.fallback), material))
      m.name = this.name + '_far'
      m.userData.kitBrickShare = 1
      castFromAbove(m)
      this.group.add(m)
      p.fallback = newAcc()
    }
  }

  show(x: number, z: number) {
    for (const [key, p] of this.pieces) {
      const away = Math.hypot(x - p.x, z - p.z)
      if (away > 1800 && p.models) {
        for (const m of p.models) {
          m.removeFromParent()
          m.geometry.dispose()
          m.dispose()
        }
        p.models = undefined
        p.attempts = 0
      }
      if (away < 800 && !p.models && !p.loading && p.attempts < 2 && performance.now() >= p.retryAt) {
        p.loading = true
        p.attempts++
        void import('./usHouseKit')
          .then((kit) => kit.buildHouses(p.slots, this.day, this.name + '_' + key))
          .then(
            (meshes) => {
              if (this.gone) {
                for (const m of meshes) {
                  m.geometry.dispose()
                  m.dispose()
                }
                return
              }
              p.models = meshes
              for (const m of meshes) {
                m.visible = false
                this.group.add(m)
              }
            },
            (err) => {
              p.retryAt = performance.now() + 3000
              console.warn('[US homes] retaining simple houses', err)
            }
          )
          .finally(() => {
            p.loading = false
          })
      }
      const near = away < 540 && !!p.models
      if (p.far) p.far.visible = !near
      const cast = near && (away < 340 || highView.on)
      // Loose frames and the wall behind them must enter the shadow map together.
      if (p.nearShell) {
        p.nearShell.visible = near
        p.nearShell.castShadow = cast
      }
      for (const m of p.models ?? []) {
        m.visible = near
        m.castShadow = cast
      }
    }
  }

  // Tile disposal owns all meshes already mounted in the group.
  dispose() {
    this.gone = true
  }
}
