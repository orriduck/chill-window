import { abs, dot, float, floor, fract, mix, pow, sin, vec2 } from 'three/tsl'

export function tslHash2(p: any): any {
  return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123))
}

export function tslNoise2D(p: any): any {
  const i: any = floor(p)
  const f: any = fract(p)
  const u: any = f.mul(f).mul(f.mul(-2.0).add(3.0))

  const a = tslHash2(i)
  const b = tslHash2(i.add(vec2(1.0, 0.0)))
  const c = tslHash2(i.add(vec2(0.0, 1.0)))
  const d = tslHash2(i.add(vec2(1.0, 1.0)))

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
}

export function tslFbm3(p: any): any {
  const n1: any = tslNoise2D(p).mul(0.55)
  const p2: any = vec2(
    p.x.mul(1.62).sub(p.y.mul(1.22)),
    p.x.mul(1.22).add(p.y.mul(1.62))
  ).add(vec2(17.3, 9.2))
  const n2: any = tslNoise2D(p2).mul(0.30)

  const p3: any = vec2(
    p2.x.mul(1.64).sub(p2.y.mul(1.20)),
    p2.x.mul(1.20).add(p2.y.mul(1.64))
  ).add(vec2(31.7, 23.1))
  const n3: any = tslNoise2D(p3).mul(0.15)

  return n1.add(n2).add(n3)
}

export function tslRidgedFbm2(p: any): any {
  const r1: any = float(1.0).sub(abs(tslNoise2D(p).mul(2.0).sub(1.0)))
  const p2: any = vec2(
    p.x.mul(1.72).sub(p.y.mul(1.18)),
    p.x.mul(1.18).add(p.y.mul(1.72))
  ).add(vec2(11.4, 27.9))
  const r2: any = float(1.0).sub(abs(tslNoise2D(p2).mul(2.0).sub(1.0)))
  return pow(r1, float(1.5)).mul(0.66).add(pow(r2, float(1.6)).mul(0.34))
}

export function tslTriplanarFbm(worldPos: any, worldNormal: any, scale: number): any {
  const blend: any = abs(worldNormal)
  const wSum: any = blend.x.add(blend.y).add(blend.z).max(float(0.001))
  const wx: any = blend.x.div(wSum)
  const wy: any = blend.y.div(wSum)
  const wz: any = blend.z.div(wSum)

  const s = float(scale)
  const nx = tslFbm3(vec2(worldPos.z.mul(s), worldPos.y.mul(s).mul(2.1)))
  const ny = tslFbm3(worldPos.xz.mul(s))
  const nz = tslFbm3(vec2(worldPos.x.mul(s), worldPos.y.mul(s).mul(2.1)))

  return nx.mul(wx).add(ny.mul(wy)).add(nz.mul(wz))
}
