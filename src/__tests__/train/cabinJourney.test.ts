import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { CabinInteraction } from '../../train/CabinInteraction'
import { cabinMemory } from '../../train-interior/cabinState'
import { LOUNGE_SEATS, seatLabel } from '../../train-interior/loungeSeats'
import { TrainConsist } from '../../train/TrainConsist'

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
