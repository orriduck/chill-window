import * as THREE from 'three/webgpu'

export interface TrainFramePoint {
  /** Metres along the track from the train's reference point (positive = ahead). */
  along?: number
  /** Metres to the left of the track centre line (negative = right). */
  left?: number
  /** Metres above the rail at that point, or above the terrain when `aboveGround` is set. */
  up?: number
  aboveGround?: boolean
}

export type WorldPoint = [number, number, number]

export interface DebugCameraPose {
  position: TrainFramePoint | WorldPoint
  lookAt: TrainFramePoint | WorldPoint
  fov?: number
  /** Keep the offset to the moving train (default: true for train-frame points, false for world points). */
  follow?: boolean
}

export type DebugCameraPreset = 'chase' | 'ground' | 'opposite' | 'high' | 'window'

export interface DebugCameraContext {
  trainS: () => number
  originOffset: () => THREE.Vector3
  sampleLocal: (s: number) => { pos: THREE.Vector3; tangent: THREE.Vector3; flatLeft: THREE.Vector3 }
  /** Terrain height at local x/z. */
  terrainY: (x: number, z: number) => number
  apply: (eye: THREE.Vector3, target: THREE.Vector3, fov: number, follow: boolean) => void
  toWindow: () => void
  read: () => { eye: THREE.Vector3; target: THREE.Vector3; fov: number; mode: string }
}

export const DEBUG_CAMERA_PRESETS: Record<Exclude<DebugCameraPreset, 'window'>, DebugCameraPose> = {
  chase: { position: { along: -46, left: 16, up: 11 }, lookAt: { along: 30, up: 2.5 }, fov: 44 },
  ground: { position: { along: 40, left: 9, up: 1.7, aboveGround: true }, lookAt: { along: 160, left: -6, up: 1.2 }, fov: 50 },
  opposite: { position: { along: 0, left: -2.6, up: 3.4 }, lookAt: { along: 60, left: -4.6, up: 0 }, fov: 50 },
  high: { position: { along: -300, left: 260, up: 220, aboveGround: true }, lookAt: { along: 900, left: -400, up: 0 }, fov: 50 }
}

export interface ChillDebugCamera {
  set: (pose: DebugCameraPose) => ReturnType<ChillDebugCamera['get']>
  preset: (name: DebugCameraPreset) => ReturnType<ChillDebugCamera['get']>
  window: () => void
  get: () => { mode: string; fov: number; position: WorldPoint; lookAt: WorldPoint; local: WorldPoint; trainS: number }
  /** Terrain height under a point (metres, the same frame as `get().position[1]`). */
  groundY: (p: TrainFramePoint | WorldPoint) => number
}

const isWorld = (p: TrainFramePoint | WorldPoint): p is WorldPoint => Array.isArray(p)

export function resolveDebugPoint(ctx: DebugCameraContext, p: TrainFramePoint | WorldPoint, out: THREE.Vector3): THREE.Vector3 {
  if (isWorld(p)) return out.set(p[0], p[1], p[2]).sub(ctx.originOffset())
  const smp = ctx.sampleLocal(ctx.trainS() + (p.along ?? 0))
  out.copy(smp.pos).addScaledVector(smp.flatLeft, p.left ?? 0)
  out.y = (p.aboveGround ? ctx.terrainY(out.x, out.z) : smp.pos.y) + (p.up ?? 0)
  return out
}

export function createDebugCamera(ctx: DebugCameraContext): ChillDebugCamera {
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  const round = (v: THREE.Vector3): WorldPoint => [+(v.x.toFixed(2)), +(v.y.toFixed(2)), +(v.z.toFixed(2))]
  const api: ChillDebugCamera = {
    set: (pose) => {
      resolveDebugPoint(ctx, pose.position, eye)
      resolveDebugPoint(ctx, pose.lookAt, target)
      ctx.apply(eye, target, pose.fov ?? 50, pose.follow ?? !isWorld(pose.position))
      return api.get()
    },
    preset: (name) => {
      if (name === 'window') {
        ctx.toWindow()
        return api.get()
      }
      return api.set(DEBUG_CAMERA_PRESETS[name])
    },
    window: () => ctx.toWindow(),
    groundY: (p) => {
      resolveDebugPoint(ctx, p, eye)
      return +ctx.terrainY(eye.x, eye.z).toFixed(2)
    },
    get: () => {
      const r = ctx.read()
      const o = ctx.originOffset()
      return {
        mode: r.mode,
        fov: r.fov,
        position: round(r.eye.clone().add(o)),
        lookAt: round(r.target.clone().add(o)),
        local: round(r.eye),
        trainS: Math.round(ctx.trainS())
      }
    }
  }
  return api
}

export function debugCameraRequested(search: string): boolean {
  return new URLSearchParams(search).get('debugCamera') === '1'
}

declare global {
  interface Window {
    __chillDebug?: { camera: ChillDebugCamera }
  }
}
