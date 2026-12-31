import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Line3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as alignment } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { loadScapes } from '../../world/legScape'
import { southOrigin } from '../../world/boston/ProvidenceApproach'
import { levelAt } from '../../world/stations/levelGround'
import tracks from '../../world/boston/terminalTracks.json'
import { PortlandStationScenes } from '../../world/boston/portland/StationScenes'
import { legHousesVersion, stopGroundNear } from '../../world/stations/houseFootprints'
import { corridorSteps } from '../../world/boston/portland/stationPlan'
import tiles from '../../world/boston/portland/westCorridor.json'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeStationKitTerrain, sampleStationKitTerrain, setStationKitTerrain, stationKitTerrain } from '../../world/stations/stationKits'
import { decodeRoads } from '../../world/stations/legRoads'
import { ROADS as WEST_ROADS } from '../../world/boston/portland/towns/westRoads'
import { portlandTowns } from '../../world/boston/portland/towns'
import westGround from '../../world/boston/portland/westGround.json'

const district = async () => {
  const data = Uint8Array.from(readFileSync('src/world/boston/boston-district.glb'))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')
  scene.updateMatrixWorld(true)
  scene.traverse(obj => { if (obj instanceof Mesh) for (const m of [obj.material].flat()) m.side = DoubleSide })
  return scene as unknown as Group
}

/** The triangles that touch the box of each track: a ray through the whole city is slow. */
const nearTracks = (scene: Group, fan: number[][][]) => {
  const boxes = fan.map(rows => new Box3().setFromPoints(rows.map(row => new Vector3().fromArray(row))).expandByScalar(2))
  const found: Mesh[] = []
  scene.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const { position } = obj.geometry.attributes, index = obj.geometry.getIndex()
    const corners = [new Vector3(), new Vector3(), new Vector3()], kept: number[][] = boxes.map(() => [])
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(obj.matrixWorld))
      const box = new Box3().setFromPoints(corners)
      boxes.forEach((b, j) => { if (b.intersectsBox(box)) kept[j].push(...corners.flatMap(c => c.toArray())) })
    }
    for (const points of kept) if (points.length) {
      found.push(new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)), new MeshBasicMaterial({ side: DoubleSide })))
    }
  })
  return found
}

it('puts the two Pike decks above the train and neither on the stopping plan', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const point = (d: number) => alignment.position('west', d)
  const meshes = await Promise.all(tiles.map(async ({ pack, d, at }) => {
    expect(portlandStationSites.some(site => site.pack === pack)).toBe(false)
    const folder = 'src/world/boston/portland/'
    const load = async () => {
      if (pack === 'r2-allston-viaduct') {
        const data = readFileSync(folder + 'stationModels/' + pack + '.hero.glb')
        return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, '')).scene
      }
      const plan = JSON.parse(readFileSync(folder + 'stationPlans/' + pack + '.json', 'utf8'))
      const steps = corridorSteps(pack, plan)
      let step = steps.next()
      while (!step.done) step = steps.next()
      return step.value
    }
    const scene = await load()
    scene.position.copy(at ? new Vector3(at[0], point(d).y, at[1]) : point(d))
    scene.rotation.y = 20.321733 * Math.PI / 180
    scene.updateMatrixWorld(true)
    scene.traverse(obj => {
      if (obj instanceof Mesh) {
        expect(obj.geometry.getAttribute('color')).toBeDefined()
      }
    })
    return scene
  }))
  // An upward ray starting above the footing can miss the inside of a solid
  // column. Sweep across the carriage at eye height, finer than a pier width.
  const bridge = meshes[tiles.findIndex(t => t.pack === 'r2-allston-viaduct')]
  const across = new Raycaster(undefined, undefined, 0, 3.1)
  for (let d = 5220; d <= 5730; d += .5) {
    const p = point(d), f = point(d + 1).sub(point(d - 1))
    across.ray.direction.set(-f.z, 0, f.x).normalize()
    across.ray.origin.copy(p).addScaledVector(across.ray.direction, -1.55)
    across.ray.origin.y += 2.4
    expect(across.intersectObject(bridge).length, `Pike pier at ${d} m`).toBe(0)
  }
  // Up to Back Bay the district of South Station draws the surveyed bridges for both lines.
  const city = await district()
  city.position.y = point(0).y
  city.updateMatrixWorld(true)
  meshes.push(city)
  const ray = new Raycaster(undefined, new Vector3(0, 1, 0), 0, 16)
  function cast(d: number, side = 0, down = false) {
    ray.ray.direction.y = down ? -1 : 1
    const p = point(d), f = point(d + 1).sub(point(d - 1)).normalize()
    ray.ray.origin.copy(p).addScaledVector(new Vector3(-f.z, 0, f.x), side)
    ray.ray.origin.y += .2
    return ray.intersectObjects(meshes).map(h => h.point.y - p.y)
  }
  for (const d of [989, 1217, 1677, 3030, 3410, 3882, 4127, 4617, 4837, 5029, 5595, 5629]) {
    expect(cast(d)[0], String(d)).toBeGreaterThan(6.25)
  }
  for (const d of [900, 3500, 4470, 5150, 5760]) expect(cast(d), String(d)).toEqual([])
  for (let d = 5220; d <= 5730; d += 5) for (const side of [-1.55, 0, 1.55]) {
    expect(cast(d, side).some(y => y < 6.25), String(d)).toBe(false)
  }
})

it('keeps the surveyed Boston ground outside the rail cut and the yard level with the rails', () => {
  const id = 'boston-south', previous = stationKitTerrain(id)
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8')))
  setStationKitTerrain(id, dem)
  try {
    const spline = new WorldSpline(SOUTH_S - 5500)
    spline.bostonDeparture = true
    spline.portland = new PortlandRoute()
    const surface = new UnifiedWorldSurface(spline)
    const datum = spline.sampleLocal(SOUTH_S).worldPos.y - .4
    for (const d of [3280, 4400, 5700, 6100]) {
      const s = SOUTH_S - d
      surface.ensureCacheAround(s)
      const q = spline.sampleLocal(s)
      for (const side of [-195, 195]) {
        const p = q.worldPos.clone().addScaledVector(q.flatRight, side)
        const kit = datum + sampleStationKitTerrain(dem, p.z, p.x), height = surface.evaluateCorridorPoint(q, side).height
        expect(Math.abs(height - kit), `${d} m from Boston South, ${side} m beside the line`).toBeLessThan(1.5)
      }
      if (d === 6100) for (const side of [-24, -12, 0, 12]) {
        expect(surface.evaluateCorridorPoint(q, side).height - q.worldPos.y).toBeCloseTo(-.22, 3)
      }
    }
  } finally {
    setStationKitTerrain(id, previous)
  }
})

it('keeps the South Station fan on the apron on both approaches', async () => {
  await loadScapes()
  const id = 'boston-south', previous = stationKitTerrain(id)
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8')))
  setStationKitTerrain(id, dem)
  try {
    const fan = tracks.slice(13), ray = new Raycaster()
    expect(fan).toHaveLength(24)
    const city = nearTracks(await district(), fan)
    for (const west of [false, true]) {
      const spline = new WorldSpline(SOUTH_S - 700)
      if (west) {
        spline.bostonDeparture = true
        spline.portland = new PortlandRoute()
      }
      const at = spline.sampleLocal(SOUTH_S)
      const origin = west ? new Vector3(0, at.worldPos.y, 0) : southOrigin(at.worldPos, at.flatLeft)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(SOUTH_S - 700)
      const ground = (local: Vector3, p: Vector3) => {
        const land = surface.sampleTerrainHeight(p.x, p.z)
        if (levelAt(dem.levels!, local.z, local.x) === null) return land
        ray.set(local.clone().setY(local.y + .1), new Vector3(0, -1, 0))
        return Math.max(land, origin.y + (ray.intersectObjects(city)[0]?.point.y ?? -Infinity))
      }
      for (const rows of fan) {
        let lowest = Infinity, highest = -Infinity
        for (let i = 1; i < rows.length; i++) {
          const a = new Vector3().fromArray(rows[i - 1]), b = new Vector3().fromArray(rows[i])
          const count = Math.ceil(a.distanceTo(b) / 4)
          for (let j = 0; j <= count; j++) {
            const local = a.clone().lerp(b, j / count)
            const p = west ? origin.clone().add(local)
              : origin.clone().addScaledVector(at.tangent, local.z).addScaledVector(at.flatLeft, local.x)
            const clearance = origin.y + local.y - ground(local, p)
            lowest = Math.min(lowest, clearance)
            highest = Math.max(highest, clearance)
          }
        }
        expect(lowest).toBeGreaterThan(.17)
        expect(highest).toBeLessThan(.45)
      }
    }
  } finally {
    setStationKitTerrain(id, previous)
  }
})

it('keeps the same vegetation exclusions when the road tiles change beside the Pike', async () => {
  const spline = new WorldSpline(SOUTH_S - 3700)
  spline.bostonDeparture = true
  const route = spline.portland = new PortlandRoute()
  const parent = new Group(), scenes = new PortlandStationScenes()
  const move = (d: number) => {
    route.distance = d
    scenes.update(parent, spline, () => () => {})
  }
  try {
    move(3700)
    await vi.waitFor(() => expect(parent.children.map(c => c.name)).toEqual(expect.arrayContaining([
      'StationHero_r2-pike-3080', 'StationHero_r2-pike-3660', 'StationHero_r2-pike-4240'
    ])), { timeout: 3000 })
    const before = legHousesVersion()
    const at = SOUTH_S - 4400, q = spline.sampleLocal(at)
    const ballast = q.worldPos.clone().addScaledVector(q.flatRight, -12)
    const covered = () => stopGroundNear(at - 1, at + 1)?.near(ballast.x, ballast.z, 0)
    expect(covered()).toBe(true)
    move(4000)
    expect(parent.getObjectByName('StationHero_r2-pike-3080')).toBeUndefined()
    move(4700)
    await vi.waitFor(() => expect(parent.getObjectByName('StationHero_r2-pike-5400')).toBeDefined())
    expect(legHousesVersion()).toBe(before)
    expect(covered()).toBe(true)

    // A point on the surveyed deck, visible from both legs at Allston.
    const deck = spline.fromSurvey(4618.53, -1457.58, new Vector3()).add(spline.originOffset)
    const bend = spline.fromSurvey(4697, -1454.27, new Vector3()).add(spline.originOffset)
    for (const leg of ['west', 'north'] as const) {
      route.leg = leg
      const block = SOUTH_S - (leg === 'west' ? 5400 : 4900)
      const ground = stopGroundNear(block - 1, block + 1)
      expect(ground?.near(deck.x, deck.z, 0), leg).toBe(true)
      expect(ground?.near(bend.x, bend.z, 0), leg).toBe(true)
    }
  } finally {
    scenes.dispose()
  }
  expect(stopGroundNear(SOUTH_S - 4410, SOUTH_S - 4390)).toBeNull()
})

it('keeps every Pike lane clear under the skew Beacon, Carlton and Commonwealth bridges', () => {
  const ray = new Raycaster()
  for (const pack of ['r2-pike-4240', 'r2-pike-4820']) {
    const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/' + pack + '.json', 'utf8'))
    const steps = corridorSteps(pack, plan)
    let step = steps.next()
    while (!step.done) step = steps.next()
    const road = step.value
    road.updateMatrixWorld(true)
    let metres = 0
    for (const [, x, z, u, v, y, endY, width, height] of plan.beams) {
      if (width !== 15000 || height !== 380) continue
      const forward = new Vector3(u - x, endY - y, v - z)
      ray.far = forward.length() / 1000
      metres += ray.far
      forward.normalize()
      const across = new Vector3(-forward.z, 0, forward.x)
      // Follow all four lanes at windscreen height, including the outside lanes.
      for (const lane of [-1.5, -.5, .5, 1.5]) {
        const eye = new Vector3(x, y + height / 2, z).multiplyScalar(.001).addScaledVector(across, lane * 3.55)
        eye.y += 1.5
        ray.set(eye, forward)
        expect(ray.intersectObject(road).length, `${pack} at ${x},${z}, lane ${lane}`).toBe(0)
      }
    }
    expect(metres).toBeGreaterThan(900)
  }
})

it('keeps the ground fences of Lansdowne off the travel lanes below the road bridges', () => {
  const site = portlandStationSites.find(s => s.pack === 'r2-lansdowne')!
  const origin = alignment.position('west', site.d)
  const read = (pack: string) => JSON.parse(readFileSync('src/world/boston/portland/stationPlans/' + pack + '.json', 'utf8'))
  const angle = 20.321733 * Math.PI / 180
  const fences: number[][] = read(site.pack!).fences
  for (const d of [3660, 4240]) {
    const offset = origin.clone().sub(alignment.position('west', d)).applyAxisAngle(new Vector3(0, 1, 0), -angle)
    const roads = read('r2-pike-' + d).beams
    for (const [, x, z, u, v, , , w, h] of roads) {
      if (w !== 15000 || h !== 380) continue
      const lane = new Line3(new Vector3(x / 1000, 0, z / 1000), new Vector3(u / 1000, 0, v / 1000))
      for (const points of fences) for (let i = 2; i < points.length; i += 2) {
        const a = new Vector3(points[i - 2] + offset.x, 0, points[i - 1] + offset.z)
        const b = new Vector3(points[i] + offset.x, 0, points[i + 1] + offset.z)
        const edge = new Line3(a, b)
        const foot = edge.closestPointToPoint(lane.getCenter(new Vector3()), true, new Vector3())
        const distance = lane.closestPointToPoint(foot, true, new Vector3()).distanceTo(foot)
        expect(distance, `Pike fence at ${points[i]},${points[i + 1]}`).toBeGreaterThan(6.5)
      }
    }
  }
})

it('keeps Allston viaduct piers clear of all four diverging west and north fork tracks', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const data = readFileSync('src/world/boston/portland/stationModels/r2-allston-viaduct.hero.glb')
  const { scene: bridge } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
    ''
  )
  bridge.position.copy(alignment.position('west', 5500))
  bridge.rotation.y = 20.321733 * Math.PI / 180
  bridge.updateMatrixWorld(true)

  const across = new Raycaster(undefined, undefined, 0, 3.1)
  for (const leg of ['west', 'north'] as const) {
    const dEnd = leg === 'west' ? 5730 : 5620
    for (let d = 5220; d <= dEnd; d += 0.5) {
      const p = alignment.position(leg, d)
      const f = alignment.position(leg, d + 1).sub(alignment.position(leg, d - 1)).setY(0).normalize()
      // Right-of-way tangent for decreasing s has Track 2 offset +4.2 m toward (f.z, 0, -f.x).
      const t2Dir = new Vector3(f.z, 0, -f.x)
      for (const trackOffset of [0, 4.2]) {
        across.ray.direction.set(-f.z, 0, f.x).normalize()
        across.ray.origin.copy(p).addScaledVector(t2Dir, trackOffset).addScaledVector(across.ray.direction, -1.55)
        across.ray.origin.y += 2.4
        expect(across.intersectObject(bridge).length, `${leg} track@${trackOffset}m pier at d=${d}m`).toBe(0)
      }
    }
  }
})

it('keeps Pike corridor fences capped with flush footings and mitered motorway wall/slab seams', () => {
  const pointInQuad = (px: number, pz: number, b: number[]) => {
    const [, x, z, u, v, , , width, , ex, ez, eu, ev] = b
    const scale = width / (2 * Math.hypot(u - x, v - z))
    const nx = (z - v) * scale, nz = (u - x) * scale
    const ax = (ex ?? x + nx) - x, az = (ez ?? z + nz) - z
    const bx = (eu ?? u + nx) - u, bz = (ev ?? v + nz) - v
    const poly = [[x - ax, z - az], [x + ax, z + az], [u + bx, v + bz], [u - bx, v - bz]]
    let inside = false
    for (let i = 0, j = 3; i < 4; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j]
      if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) inside = !inside
    }
    return inside
  }

  for (const { pack } of tiles) {
    if (!pack.startsWith('r2-pike-')) continue
    const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/' + pack + '.json', 'utf8')) as { colours: string[]; beams: number[][] }
    const { colours, beams } = plan
    const asphalt = colours.indexOf('#47494a')
    const cement = colours.indexOf('#a09e97')
    const girder = colours.indexOf('#414342')

    const slabs = beams
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => b[0] === asphalt && b.length === 13 && b[7] > 10000)

    // 1. Same-width adjacent motorway slabs and their dividing walls meet without wedge gaps.
    for (let a = 0; a < slabs.length; a++) {
      for (let b = a + 1; b < slabs.length; b++) {
        const A = slabs[a], B = slabs[b]
        if (A.b[7] !== B.b[7] || Math.abs(A.b[5] - B.b[5]) >= 100) continue
        for (const endA of [0, 1]) {
          for (const endB of [0, 1]) {
            const cxA = endA ? A.b[3] : A.b[1], czA = endA ? A.b[4] : A.b[2]
            const cxB = endB ? B.b[3] : B.b[1], czB = endB ? B.b[4] : B.b[2]
            if (Math.hypot(cxA - cxB, czA - czB) >= 50) continue
            const exA = endA ? A.b[11] : A.b[9], ezA = endA ? A.b[12] : A.b[10]
            const exB = endB ? B.b[11] : B.b[9], ezB = endB ? B.b[12] : B.b[10]
            const half = A.b[7] / 2
            const dot = ((exA - cxA) * (exB - cxB) + (ezA - czA) * (ezB - czB)) / (half * half)
            if (dot <= 0.5) continue
            expect(Math.hypot(exA - exB, ezA - ezB), `${pack} slab ${A.i}<->${B.i} outer corner gap`).toBeLessThanOrEqual(5)
            for (const offset of [1, 3]) {
              const wa = beams[A.i + offset], wb = beams[B.i + offset]
              if (wa?.[0] !== cement || wb?.[0] !== cement) continue
              const wxA = endA ? wa[3] : wa[1], wzA = endA ? wa[4] : wa[2]
              const wxB = endB ? wb[3] : wb[1], wzB = endB ? wb[4] : wb[2]
              expect(Math.hypot(wxA - wxB, wzA - wzB), `${pack} wall ${A.i + offset}<->${B.i + offset} gap`).toBeLessThanOrEqual(5)
            }
          }
        }
      }
    }

    // 2. Every fence rail terminates at a post, and no post footing sinks into a surface asphalt slab.
    const posts = beams.filter(b => b[0] === girder && b[7] === 75 && b[8] >= 1000 && b[8] <= 2000)
    const rails = beams.filter(b => b[0] === girder && b[7] === 60 && b[8] === 75)
    for (const r of rails) {
      const hasEnd = posts.some(p => Math.hypot((p[1] + p[3]) / 2 - r[3], (p[2] + p[4]) / 2 - r[4]) < 120)
      expect(hasEnd, `${pack} overhanging rail ending at ${r[3]},${r[4]}`).toBe(true)
    }
    const surfaceSlabs = slabs.map(({ b }) => b).filter(b => b[5] + b[8] / 2 < 160)
    for (const p of posts) {
      const cx = (p[1] + p[3]) / 2, cz = (p[2] + p[4]) / 2
      const bottom = p[5] - p[8] / 2
      for (const s of surfaceSlabs) {
        if (pointInQuad(cx, cz, s)) {
          const slabTop = s[5] + s[8] / 2
          expect(bottom, `${pack} post at ${cx},${cz} sunk below slab top`).toBeGreaterThanOrEqual(slabTop)
        }
      }
    }

    // 3. No fence rail or post overlaps a surface I-90 motorway carriageway (B16).
    const isFence = (b: number[]) =>
      b[0] === girder && ((b[7] === 75 && b[8] >= 1000 && b[8] <= 2000) || (b[7] === 60 && b[8] === 75) || (b[7] === 50 && b[8] === 60))
    for (const f of beams.filter(isFence)) {
      const mx = (f[1] + f[3]) / 2, mz = (f[2] + f[4]) / 2
      for (const s of surfaceSlabs) {
        expect(pointInQuad(f[1], f[2], s) || pointInQuad(f[3], f[4], s) || pointInQuad(mx, mz, s),
          `${pack} fence beam overlapping motorway carriageway at ${Math.round(mx)},${Math.round(mz)}`).toBe(false)
      }
    }

    // 4. Every overpass/skew-bridge abutment has a graded approach ramp sloping down to street level <= 8% (B15, B17, B19, B20, B22, B24, B25).
    const abutments = beams.filter(b => b[0] === cement && b[7] === 1800 && b[8] === 8270 && Math.hypot(b[3] - b[1], b[4] - b[2]) >= 10000)
    const slopedDecks = beams.filter(b => b[0] === asphalt && Math.abs(b[5] - b[6]) > 200 && b[7] >= 10000)
    for (const ab of abutments) {
      const cx = (ab[1] + ab[3]) / 2, cz = (ab[2] + ab[4]) / 2
      const width = Math.hypot(ab[3] - ab[1], ab[4] - ab[2])
      const first = slopedDecks.find(d => Math.abs(d[7] - width) < 500 && Math.hypot(d[1] - cx, d[2] - cz) < 1000)
      expect(first, `${pack} abutment at ${Math.round(cx)},${Math.round(cz)} missing approach ramp`).toBeDefined()
      const segLen = Math.hypot(first![3] - first![1], first![4] - first![2])
      const grade = Math.abs(first![6] - first![5]) / segLen
      expect(grade, `${pack} ramp grade exceeds 8%`).toBeLessThanOrEqual(0.081)
      expect(first![5]).toBe(7980)
    }

    // 5. N02: Every ramp embankment fill is a continuous sloped trapezoidal prism
    // (row.length === 14, h === 0, baseY === -440) with fillTop === deckBottom at both ends.
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i]
      if (b[0] !== asphalt || b[8] !== 460 || b[7] < 10000 || Math.abs(b[5] - b[6]) <= 200) continue
      const segLen = Math.hypot(b[3] - b[1], b[4] - b[2])
      expect(Math.abs(b[6] - b[5]) / segLen, `${pack} ramp seg at ${i} exceeds 8%`).toBeLessThanOrEqual(0.081)
      let j = i + 1
      while (j < beams.length && beams[j][0] === cement && beams[j][7] === 1200 && beams[j][8] === 880) j++
      const fill = beams[j]
      expect(fill, `${pack} ramp at ${i} missing trapezoidal fill`).toBeDefined()
      expect(fill.length, `${pack} ramp fill at ${j} must be trapezoidal (14 cols)`).toBe(14)
      expect(fill[8], `${pack} ramp fill at ${j} must have h=0`).toBe(0)
      expect(fill[13], `${pack} ramp fill at ${j} baseY`).toBeLessThanOrEqual(-440)
      expect(fill[13], `${pack} ramp fill at ${j} baseY below deck bottom`).toBeLessThanOrEqual(fill[6])
      expect(fill[5], `${pack} ramp fill start top <= deck bottom`).toBe(b[5] - 230)
      expect(fill[6], `${pack} ramp fill end top <= deck bottom`).toBe(b[6] - 230)
    }

    // 6. B24/B25: Zero pairwise transverse XY ramp-to-ramp intersections inside the same tile.
    const tileRamps = beams.filter(b => b[0] === asphalt && b[8] === 460 && b[7] >= 10000 && Math.abs(b[5] - b[6]) > 200)
    const cross2 = (ax: number, az: number, bx: number, bz: number) => ax * bz - az * bx
    for (let a = 0; a < tileRamps.length; a++) {
      for (let b = a + 1; b < tileRamps.length; b++) {
        const A = tileRamps[a], B = tileRamps[b]
        const ax = A[3] - A[1], az = A[4] - A[2], bx = B[3] - B[1], bz = B[4] - B[2]
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz)
        if (Math.abs((ax * bx + az * bz) / (la * lb)) > 0.85) continue
        const denom = cross2(ax, az, bx, bz)
        if (Math.abs(denom) < 1e-6) continue
        const t = cross2(B[1] - A[1], B[2] - A[2], bx, bz) / denom
        const u = cross2(B[1] - A[1], B[2] - A[2], ax, az) / denom
        expect(t > 0 && t < 1 && u > 0 && u < 1, `${pack} transverse ramp collision between ${a} and ${b}`).toBe(false)
      }
    }

    // 7. B17/B25: Every ramp deck midpoint is covered by a westGround.json tree exclusion ring.
    const rings = (westGround as Record<string, number[][]>)[pack] ?? []
    const inRing = (px: number, pz: number, ring: number[]) => {
      let inside = false
      const n = ring.length / 2
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = ring[2 * i], zi = ring[2 * i + 1]
        const xj = ring[2 * j], zj = ring[2 * j + 1]
        if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) inside = !inside
      }
      return inside
    }
    for (const r of tileRamps) {
      const mx = (r[1] + r[3]) / 2000, mz = (r[2] + r[4]) / 2000
      expect(rings.some(ring => inRing(mx, mz, ring)), `${pack} ramp midpoint (${mx.toFixed(1)},${mz.toFixed(1)}) missing westGround tree exclusion`).toBe(true)
    }
  }
})

it('excludes B26 non-bridge duplicate westRoads slabs 618, 623, and 688 under B25', () => {
  const place = portlandTowns('west')(SOUTH_S)
  const decoded = decodeRoads(WEST_ROADS, place.toGame)
  expect(decoded.roads.length).toBe(2368)
  const filtered = place.line.filterRoads!(decoded)
  // Exact three offending segments removed (indices 618, 623, and 688).
  const remaining = filtered.roads.filter(r => {
    if (r.cls !== 2 || r.bridge || !r.oneway) return false
    const fromD = 8000 - r.to, toD = 8000 - r.from
    return fromD >= 5060 && toD <= 5235 && r.points.every(([, lat]) => lat >= 14 && lat <= 90)
  })
  expect(remaining).toHaveLength(0)
  // Verify neighboring roads 559, 600, 619 beyond d=5210.5 remain untouched.
  expect(filtered.roads.some(r => r.cls === 2 && !r.bridge && r.oneway && Math.abs((8000 - r.to) - 5232) < 0.5)).toBe(true)
  expect(filtered.roads.some(r => r.cls === 2 && !r.bridge && r.oneway && Math.abs((8000 - r.to) - 5231) < 0.5)).toBe(true)
  expect(filtered.roads.some(r => r.cls === 2 && !r.bridge && r.oneway && Math.abs((8000 - r.to) - 5210.5) < 0.5)).toBe(true)
  expect(decoded.roads.length - filtered.roads.length).toBe(23)
})

it('matches B24/B25 T-junction branch end edge to trunk landing plateau within <= 10 mm at all 5 stations', () => {
  const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/r2-pike-4820.json', 'utf8')) as {
    beams: number[][]
  }
  const plateau = plan.beams.find(b => b[0] === 0 && b[7] > 30000 && Math.abs(b[5] - 7000) <= 10 && Math.abs(b[6] - 7000) <= 10)
  const branch = plan.beams.find(b => b[0] === 0 && b[7] === 16000 && Math.abs(b[6] - 7000) <= 10)
  expect(plateau, 'missing level landing plateau on B25 trunk').toBeDefined()
  expect(branch, 'missing B24 branch ramp ending at yMeet≈7000').toBeDefined()
  const bEndL = [2 * branch![3] - branch![11], 2 * branch![4] - branch![12]]
  const bEndR = [branch![11], branch![12]]
  const pLen = Math.hypot(plateau![3] - plateau![1], plateau![4] - plateau![2])
  const pOx = (plateau![3] - plateau![1]) / pLen, pOz = (plateau![4] - plateau![2]) / pLen
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const px = bEndL[0] + (bEndR[0] - bEndL[0]) * t
    const pz = bEndL[1] + (bEndR[1] - bEndL[1]) * t
    const u = Math.max(0, Math.min(1, ((px - plateau![1]) * pOx + (pz - plateau![2]) * pOz) / pLen))
    const yTrunkTop = plateau![5] + (plateau![6] - plateau![5]) * u + plateau![8] / 2
    const yBranchTop = branch![6] + branch![8] / 2
    expect(Math.abs(yTrunkTop - yBranchTop), `station t=${t} step > 10 mm`).toBeLessThanOrEqual(10)
  }

  // R10: Both B24/B25 T-junction side parapets must seal flush to the trunk parapets (<= 50 mm horizontal & vertical).
  const curbCorners = (r: number[]) => {
    const [, x0, z0, x1, z1, , , , , ex0, ez0, ex1, ez1] = r
    const hx0 = ex0 - x0, hz0 = ez0 - z0
    const hx1 = ex1 - x1, hz1 = ez1 - z1
    return { sPos: [x0 + hx0, z0 + hz0], sNeg: [x0 - hx0, z0 - hz0], ePos: [x1 + hx1, z1 + hz1], eNeg: [x1 - hx1, z1 - hz1] }
  }
  const trunkCurbA = plan.beams.find(b => b[0] === 1 && b[7] === 1200 && b[8] === 880 && Math.hypot(b[3] - 44060, b[4] - 88580) < 100)!
  const trunkCurbB = plan.beams.find(b => b[0] === 1 && b[7] === 1200 && b[8] === 880 && Math.hypot(b[1] - 26776, b[2] - 85873) < 100)!
  const branchCurbL = plan.beams.find(b => b[0] === 1 && b[7] === 1200 && b[8] === 880 && Math.hypot(b[1] - 39444, b[2] - 72687) < 100)!
  const branchCurbR = plan.beams.find(b => b[0] === 1 && b[7] === 1200 && b[8] === 880 && Math.hypot(b[1] - 25146, b[2] - 76507) < 100)!
  expect(trunkCurbA && trunkCurbB && branchCurbL && branchCurbR, 'missing B24/B25 T-junction curbs').toBeTruthy()
  const gapL = Math.hypot(
    curbCorners(trunkCurbA).ePos[0] - curbCorners(branchCurbL).eNeg[0],
    curbCorners(trunkCurbA).ePos[1] - curbCorners(branchCurbL).eNeg[1]
  )
  const gapR = Math.hypot(
    curbCorners(trunkCurbB).sPos[0] - curbCorners(branchCurbR).ePos[0],
    curbCorners(trunkCurbB).sPos[1] - curbCorners(branchCurbR).ePos[1]
  )
  expect(gapL, `B24/B25 left parapet gap ${gapL.toFixed(1)} mm > 50 mm`).toBeLessThanOrEqual(50)
  expect(gapR, `B24/B25 right parapet gap ${gapR.toFixed(1)} mm > 50 mm`).toBeLessThanOrEqual(50)
  expect(Math.abs(trunkCurbA[6] - branchCurbL[6]), 'B24/B25 left parapet dy').toBeLessThanOrEqual(50)
  expect(Math.abs(trunkCurbB[5] - branchCurbR[6]), 'B24/B25 right parapet dy').toBeLessThanOrEqual(50)
})
