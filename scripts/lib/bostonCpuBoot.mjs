import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bostonGeo, SOUTH, SOUTH_S, BUFFER_S } from '../../src/world/boston/BostonDeparture'
import { PORTLAND_S, PROVIDENCE_S } from '../../src/world/boston/BostonService'
import { sceneryShift } from '../../src/world/GlobalRailNetwork'
import { projectLonLat } from '../../src/ui/worldMapData'
import { AssetRegistry } from '../../src/core/Assets'
import { TrainConsist } from '../../src/train/TrainConsist'
import { PassingTrainSystem } from '../../src/train/PassingTrainSystem'
import { TrainExteriors } from '../../src/train/TrainExteriors'
import { StationManager } from '../../src/stations/StationBuilder'
import { CameraRig } from '../../src/camera/CameraRig'
import { Soundscape } from '../../src/audio/Soundscape'
import { createEngineAudioController } from '../../src/audio/audioEntryControl'
import { WorldStreamer } from '../../src/world/WorldStreamer'
import { useTrainStore, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../src/store/trainStore'
import { Atmosphere } from '../../src/atmosphere/Atmosphere'
import { ContactAOSystem } from '../../src/atmosphere/ContactAO'
import { ValleyMistSystem } from '../../src/atmosphere/ValleyMist'
import { stationPacks } from '../../src/world/stations/stationKits'

export async function boot(e) {
  const store = useTrainStore.getState
  const saved = loadPersistedJourneyProgress()
  const origin = saved?.routeDistanceM ?? SOUTH_S
  e.assets = new AssetRegistry()
  await Promise.all(['giruno-power','coach-lounge','coach-sleeper','coach-deluxe','coach-cafe',
    'avelia-coach','avelia-power'].map(k => e.assets.loadModel(k)))
  await (await stationPacks()).ensureWindow(origin)
  e.scene = new T.Scene()
  e.renderer = new T.WebGPURenderer({ canvas: e.canvas })
  e.renderFrame = () => {}
  e.atmosphere = new Atmosphere(e.scene, e.renderFoundation.uniforms)
  e.initializeJourney(saved, origin)
  const bootSnap = e.stationMotion.getSnapshot()
  const initial = { s: bootSnap.s, speed: bootSnap.speedMs, local: e.spline.bostonDeparture,
    station: bootSnap.currentStation?.stationId, next: bootSnap.nextStation.stationId }
  e.contactAo = new ContactAOSystem()
  e.valleyMist = new ValleyMistSystem(e.spline)
  const w = e.worldStreamer = new WorldStreamer(e.spline, null, e.renderFoundation.uniforms)
  e.consist = new TrainConsist(e.assets)
  const exteriors = new TrainExteriors(e.consist.palette, e.assets)
  const manager = e.stationManager = new StationManager(e.spline, e.assets, exteriors)
  w.setHeroStationBinder((id, root) => manager.bindHeroStationGlb(id, root))
  e.cameraRig = new CameraRig(e.canvas, 1.6)
  e.atmosphere.setShadowCamera(e.cameraRig.camera)
  e.soundscape = new Soundscape()
  e.audioControl = createEngineAudioController({ soundscape: e.soundscape, getStore: store,
    persistJourneySnapshot: () => e.persistJourneySnapshot(), search: '?mute=1' })
  e.passingTrain = new PassingTrainSystem(exteriors)
  e.registerStoreActionsAndSubscriptions()
  e.bootStartMs = performance.now()
  w.setStationKitBooting(true)
  e.syncAfterJump()
  e.lastFrameMs = performance.now()
  e.frameLimiter.reset()
  // Hold one real parser result across a cancel and a second selection of
  // the same key. Do not substitute a fixture or change asset bytes.
  let release, disposed = false, mixed = false
  const inspect = () => {
    const kits = w.getStationSurroundingsForTest()?.group.children ?? []
    const roots = kits.filter(o => o.name === 'StationKit_boston-south')
    if (roots.length > 1 || roots.some(o => !!o.getObjectByName('socket_buffer_4') !== e.spline.bostonDeparture)) mixed = true
    requestAnimationFrame(inspect)
  }
  inspect()
  window.boarding = {
    delayDecode: () => {
      const parse = GLTFLoader.prototype.parseAsync
      GLTFLoader.prototype.parseAsync = async function (...args) {
        const result = await parse.apply(this, args)
        if (result.scene.getObjectByName('socket_buffer_4')) {
          GLTFLoader.prototype.parseAsync = parse
          result.scene.getObjectByName('Boston_headhouse_plinth').geometry.addEventListener('dispose', () => { disposed = true })
          await new Promise(resolve => { release = resolve })
        }
        return result
      }
    },
    held: () => !!release,
    release: () => release(),
    disposed: () => disposed,
    mixed: () => mixed,
    ready: () => !w.getStationKitBootState(e.stationMotion.s).pending && manager.isSettled(),
    committed: () => e.rideActive,
    prefs: () => ({ seat: store().activeSeatIndex, rails: store().railsVolume, radio: store().radioVolume }),
    adjustVolume: () => { store().setRailsVolume(.42); store().setRadioVolume(.37) },
    initial, limits: { south: SOUTH_S, savedSouth: SOUTH_S - sceneryShift(SOUTH_S), portland: PORTLAND_S, providence: PROVIDENCE_S },
    seedLegacy: routeDistanceM => savePersistedJourneyProgress({ routeDistanceM,
      visitedStationIds: ['zurich-hb', 'boston-south'], backgroundTrack: 'alpine-rhodes' }),
    state: () => {
      const snap = e.stationMotion.getSnapshot()
      const objects = w.group.getObjectsByProperty('name', 'StationHero_boston-south')
      const hero = objects[0]
      hero?.updateWorldMatrix(true, true)
      const socket = name => hero?.getObjectByName(name)?.getWorldPosition(new T.Vector3())
      const end = socket('socket_buffer_4')
      const pin = end?.distanceTo(e.spline.sampleLocal(BUFFER_S).pos)
      const clearance = end ? end.distanceTo(e.consist.getCarWorldPose(0).position) - 9.84 : undefined
      const lamp = socket('socket_canopy_light_0')?.distanceTo(manager.canopyLightPool[0].position)
      const traveler = socket('socket_traveler_0')?.distanceTo(manager.travelerPool[0].group.position)
      const block = hero?.getObjectByName('Boston_headhouse_plinth')
      const roofRay = hero && new T.Raycaster(hero.localToWorld(new T.Vector3(0,40,225)), new T.Vector3(0,-1,0))
      const roof = block && roofRay.intersectObject(block)[0]
      const closedHall = !!roof && Math.abs(40 - roof.distance - 29.2) < .02
      const rail = e.spline.sampleLocal(SOUTH_S)
      const tracks = !!hero && [-.7525,.7525].every(x => {
        const start = rail.pos.clone().addScaledVector(rail.left,x).addScaledVector(rail.up,.25)
        const hit = new T.Raycaster(start, rail.up.clone().negate(), 0, .3).intersectObject(hero)[0]
        return hit && Math.abs(hit.distance - .25) < .02
      })
      const { lat, lon } = bostonGeo(e.spline.sampleLocal(snap.s).worldPos)
      const point = projectLonLat(lon, lat)
      const beacon = document.querySelector('.atlas-train-beacon')?.getAttribute('transform')
      const mapOK = beacon === `translate(${point.x.toFixed(1)}, ${point.y.toFixed(1)})`
      const system = w.getStationSurroundingsForTest()
      const road = w.group.getObjectByName('StationKit_boston-south_roads')
      const corridor = !!hero?.getObjectByName('NEC_Terrace_40') && !!hero.getObjectByName('NEC_Lamartine_edge')
      let buffers = 0
      hero?.traverse(o => { if (o.name.startsWith('socket_buffer_')) ++buffers })
      return { name: store().currentStationName, next: store().nextStationName, local: e.spline.bostonDeparture,
        pidLocal: e.pidRouteScratch.bostonDeparture, pidBackBay: e.pidRouteScratch.nextStationIndex === SOUTH + 1,
        tag: store().bostonDeparture, count: objects.length, buffers, pin, clearance, lamp, traveler,
        negative: e.consist.carArcS(snap.s, 15) < e.consist.carArcS(snap.s, 0),
        closedHall, elevation: roof && 40 - roof.distance, mapOK, tracks, corridor, roadsBound: !!road && !system.getActiveRoadSplat() && !w.activeRoadSplatTex, sign: !!hero?.getObjectByName('PlatformPidBoard_boston-south'),
        ended: store().serviceEnded, travel: SOUTH_S - snap.s, doors: snap.doorsOpen, save: loadPersistedJourneyProgress(),
        district: !!w.group.getObjectByName('StationKit_boston-south_D') }
    }
  }
  e.rafId = requestAnimationFrame(e.tick)
}
