import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { useTrainStore } from '../store/trainStore'
import { moveToCarriage } from '../ui/cabinMove'
import { CabinInteraction } from '../train/CabinInteraction'
import { cabinMemory } from '../train-interior/cabinState'
import { LOUNGE_SEATS, seatLabel } from '../train-interior/loungeSeats'
import { TrainConsist } from '../train/TrainConsist'
import { resolveShortcutAction } from '../ui/keyboardShortcuts'

describe('Cabin journey', () => {
  it('labels opposing physical seats by travel direction without moving them on reversal', () => {
    const train = new TrainConsist()
    const seats = train.getCarriageSeats('lounge')
    expect(seats.length).toBe(4)
    for (const [i, seat] of seats.entries()) {
      const direction = Math.sign(seat.look.z - seat.eye.z)
      expect(direction).toBe(LOUNGE_SEATS[i].facingZ)
      expect(Math.sign(seat.eye.z)).toBe(-direction)
      expect(seatLabel(seat, false)).toContain(direction === 1 ? 'Forward' : 'Backward')
      expect(seatLabel(seat, true)).toContain(direction === 1 ? 'Backward' : 'Forward')
    }
    expect(seats[2].eye.x).toBe(seats[0].eye.x)
    expect(seats[2].eye.z).toBe(-seats[0].eye.z)
    train.dispose()
  })

  it('lets a ray reach the journal through the transparent steam over the cup', () => {
    const train = new TrainConsist()
    const seats = train.getCarriageSeats('lounge')
    const camera = new THREE.PerspectiveCamera(54, 1280 / 800, 0.14, 300)
    const floor = train.getActiveCarriageRoot('lounge')
    camera.position.copy(seats[0].eye)
    camera.lookAt(seats[0].look)
    camera.updateMatrixWorld()
    floor.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    const page = new THREE.Vector3(0.91, 1.08 + 0.75, 0.14).project(camera)
    ray.setFromCamera(new THREE.Vector2(page.x, page.y), camera)
    const service = floor.getObjectByName('InteractiveTeaService')!
    const steam = service.children.find(o => o instanceof THREE.Mesh && o.material === train.palette.steamMat)!
    const bounds = new THREE.Box3().setFromObject(steam)
    expect(ray.ray.intersectsBox(bounds)).toBe(true)
    expect(ray.intersectObject(steam)).toHaveLength(0)
    train.dispose()
  })

  it('remembers physical seat and fixture state separately per coach, including reload', () => {
    let value = ''
    const storage = { getItem: () => value, setItem: (_: string, v: string) => { value = v } }
    const first = cabinMemory(storage)
    const seat = { activeSeatIndex: 2, cabinLampsOn: false, stoveLit: false, curtainsClosed: true }
    first.write('lounge', seat)
    first.write('sleeper', { compartmentDoorOpen: true })
    const next = cabinMemory(storage)
    expect(next.read('lounge')).toMatchObject({ ...seat, compartmentDoorOpen: false })
    expect(next.read('sleeper')).toMatchObject({ cabinLampsOn: true, activeSeatIndex: 0, compartmentDoorOpen: true })
    value = JSON.stringify({ bistro: { activeSeatIndex: 2, cabinLampsOn: 'no', stoveLit: false } })
    expect(cabinMemory(storage).read('bistro')).toMatchObject({ activeSeatIndex: 0, cabinLampsOn: true, stoveLit: false })
    value = '{'
    expect(cabinMemory(storage).read('lounge').activeSeatIndex).toBe(0)
  })

  it('leaves the controls outside the scene transition and keeps the latest coach choice', () => {
    const callbacks: (() => void)[] = []
    const before = useTrainStore.getState()
    const current = () => useTrainStore.getState().activeCarriage
    const scene = {
      activeViewTransition: null as object | null,
      startViewTransition: (move: () => void) => callbacks.push(move)
    }
    const pageTransition = vi.fn()
    vi.stubGlobal('document', {
      getElementById: (id: string) => id === 'scene-canvas' ? scene : null,
      startViewTransition: pageTransition
    })
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
    try {
      moveToCarriage('sleeper')
      moveToCarriage('lounge')
      expect(callbacks).toHaveLength(1)
      callbacks.splice(0).forEach(move => move())
      expect(current()).toBe('lounge')

      moveToCarriage('deluxe')
      moveToCarriage('bistro')
      callbacks.splice(0).reverse().forEach(move => move())
      expect(current()).toBe('bistro')

      moveToCarriage('deluxe')
      scene.activeViewTransition = {}
      moveToCarriage('lounge')
      expect(current()).toBe('lounge')
      expect(callbacks).toHaveLength(1)
      callbacks.splice(0).forEach(move => move())
      expect(current()).toBe('lounge')
      scene.activeViewTransition = null

      moveToCarriage('sleeper')
      vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
      moveToCarriage('deluxe')
      expect(current()).toBe('deluxe')
      callbacks.splice(0).forEach(move => move())
      expect(current()).toBe('deluxe')

      vi.stubGlobal('document', { getElementById: () => ({}), startViewTransition: pageTransition })
      vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
      moveToCarriage('lounge')
      expect(current()).toBe('lounge')
      expect(pageTransition).not.toHaveBeenCalled()
    } finally {
      useTrainStore.setState(before, true)
      vi.unstubAllGlobals()
    }
  })

  it('keeps each coach in memory when storage reads and writes are denied', () => {
    const denied = () => { throw new Error('denied') }
    const cabins = cabinMemory({ getItem: denied, setItem: denied })
    cabins.write('sleeper', { activeSeatIndex: 3, berthCurtainsClosed: true, compartmentDoorOpen: true })
    cabins.write('deluxe', { activeSeatIndex: 1, cabinLampsOn: false })
    expect(cabins.read('sleeper')).toMatchObject({
      activeSeatIndex: 3, berthCurtainsClosed: true, compartmentDoorOpen: true, cabinLampsOn: true
    })
    expect(cabins.read('deluxe')).toMatchObject({
      activeSeatIndex: 1, berthCurtainsClosed: false, compartmentDoorOpen: false, cabinLampsOn: false
    })
  })

  it('exposes the switch, cove, shade, tea and journal through keyboard bindings', () => {
    expect(['L', 'c', 'b', 'T', 'j'].map(key => resolveShortcutAction({ key }))).toEqual([
      'cabin-light', 'cabin-cove', 'cabin-shade', 'cabin-tea', 'cabin-journal'
    ])
  })

  it('accepts a single tap, rejects cancelled touches, drag returns and taps through opaque surfaces', () => {
    const canvas = Object.assign(new EventTarget(), {
      style: { cursor: '' },
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 })
    }) as unknown as HTMLCanvasElement
    const root = new THREE.Group()
    const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 10)
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    lamp.userData.interactiveKind = 'lamp'
    lamp.position.z = -3
    const wall = lamp.clone()
    wall.userData = {}
    wall.position.z = -1.5
    wall.visible = false
    root.add(lamp, wall)
    root.updateMatrixWorld()
    const onInteract = vi.fn()
    const interaction = new CabinInteraction(canvas, camera, root, { getCameraMode: () => 'window', onInteract })
    const send = (type: string, x = 50, id = 1) => canvas.dispatchEvent(Object.assign(new Event(type), {
      pointerType: 'touch', pointerId: id, isPrimary: id === 1, clientX: x, clientY: 50, button: 0
    }))
    for (const event of ['pointerleave', 'pointercancel', 'lostpointercapture', 'pointermove', 'pointerdown']) {
      send('pointerdown')
      send(event, 66, event === 'pointerdown' ? 2 : 1)
      send('pointerup')
    }
    wall.visible = true
    send('pointerdown')
    send('pointerup')
    expect(onInteract).not.toHaveBeenCalled()
    wall.visible = false
    send('pointerdown')
    send('pointerup')
    expect(onInteract).toHaveBeenCalledExactlyOnceWith('lamp', undefined)
    expect(interaction.getHoveredInteractable()).toBeNull()
    interaction.dispose()
    lamp.geometry.dispose()
    lamp.material.dispose()
  })
})
