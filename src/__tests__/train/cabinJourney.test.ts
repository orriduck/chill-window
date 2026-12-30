import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { mergeFurniture, tagSeat } from '../../train/seatSurfaces'
import { CabinInteraction } from '../../train/CabinInteraction'
import { cabinMemory } from '../../train-interior/cabinState'
import { LOUNGE_SEATS, seatLabel, seatMenuIndices } from '../../train-interior/loungeSeats'
import { TrainConsist } from '../../train/TrainConsist'

describe('Cabin journey', () => {
  it('labels opposing physical seats by travel direction without moving them on reversal', () => {
    const train = new TrainConsist()
    const seats = train.getCarriageSeats('lounge')
    expect(seats.length).toBe(42)
    expect(seatMenuIndices(seats)).toEqual([0, 1, 2, 3])
    for (const i of seatMenuIndices(seats)) {
      const seat = seats[i]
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
    first.write('second', { activeSeatIndex: 69 }, 70)
    first.write('lounge', seat)
    first.write('sleeper', { compartmentDoorOpen: true })
    const next = cabinMemory(storage)
    expect(next.read('second').activeSeatIndex).toBe(69)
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

it.each([['second', 5], ['lounge', 4]] as const)('boards every CR220J %s row, including same-facing end rows', (role, width) => {
  const train = new TrainConsist()
  train.changeTrain('cr220j-fuxing')
  const seats = train.getCarriageSeats(role)
  expect(seats).toHaveLength(14 * width)
  const rows = groupByPosition(seats, seat => seat.aim!.z)
  expect(rows.size).toBe(14)
  for (const [z, row] of rows) {
    expect(new Set(row.map(s => s.aim!.x)).size).toBe(width)
    for (const seat of row) {
      const facing = Math.abs(z) > 3.5 ? -Math.sign(z) : Math.sign(Math.round(z / 2.2) * 2.2 - z)
      expect(Math.sign(seat.look.z - seat.eye.z)).toBe(facing)
      expect(seat.facingZ).toBe(facing)
    }
  }
  const menu = seatMenuIndices(seats).map(i => seats[i])
  expect(menu).toHaveLength(4)
  expect(menu.every(s => Math.abs(s.aim!.z) < 1)).toBe(true)
  for (const reversed of [false, true]) {
    const forward = menu.find(s => seatLabel(s, reversed) === 'Aisle · Forward')!
    expect(forward.look.x).toBe(forward.eye.x)
    expect(Math.sign(forward.look.z - forward.eye.z)).toBe(reversed ? -1 : 1)
  }
  expect(train.getCarriageSeats('family')).toHaveLength(52)
  train.dispose()
})

it('keeps both stacks in every room and both tiers in every pod, with four shortcuts', () => {
  const train = new TrainConsist()
  const sleeper = train.getCarriageSeats('sleeper')
  expect(sleeper.filter(s => s.id.startsWith('pod-'))).toHaveLength(6)
  expect(sleeper).toHaveLength(3 * 4 + 6 + 2)
  train.changeTrain('cr220j-fuxing')
  for (const [role, tiers] of [['sleeper', 2], ['couchette', 3]] as const) {
    const seats = train.getCarriageSeats(role)
    const stacks = groupByPosition(seats.filter(s => s.aim), s => s.aim!.z)
    expect(stacks.size).toBe(14)
    for (const stack of stacks.values()) expect(new Set(stack.map(s => s.eye.y)).size).toBe(tiers)
    for (const reversed of [true, false]) {
      const menu = seatMenuIndices(seats, reversed)
      expect(menu).toHaveLength(4)
      const corridor = seats[menu[3]]
      expect(seatLabel(corridor, reversed)).toBe('Sleeper Corridor · Forward')
      expect(Math.sign(corridor.look.z - corridor.eye.z)).toBe(reversed ? -1 : 1)
    }
  }
  train.dispose()
})

it('uses the nearest rendered triangle even when the divider, occupied back and far seat are batched together', () => {
  const canvas = Object.assign(new EventTarget(), {
    style: { cursor: '' }, getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 })
  }) as unknown as HTMLCanvasElement
  const camera = new THREE.PerspectiveCamera(60, 1, .01, 10)
  const root = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial()
  const far = new THREE.Mesh(new THREE.BoxGeometry(4, 2, .1), mat)
  far.position.z = -3
  tagSeat(far, 23)
  const back = new THREE.Mesh(new THREE.BoxGeometry(.4, 1, .1), mat)
  back.position.set(-.4, 0, -2)
  tagSeat(back, 1)
  // Only two pixels wide. The old neighbouring-pixel probe could select the far seat.
  const divider = new THREE.Mesh(new THREE.BoxGeometry(.025, 1, .1), mat)
  divider.position.z = -1
  root.add(far, back, divider)
  mergeFurniture(root)
  root.updateMatrixWorld()
  const onSelectSeat = vi.fn()
  let occupied = 1
  let overlay = false
  const interaction = new CabinInteraction(canvas, camera, root, {
    getCameraMode: () => 'window', getActiveSeatIndex: () => occupied, isOverlayOpen: () => overlay,
    onInteract: vi.fn(), onSelectSeat
  })
  function send(type: string, x: number) {
    canvas.dispatchEvent(Object.assign(new Event(type), {
      pointerType: 'mouse', pointerId: 1, clientX: x, clientY: 50, button: 0
    }))
  }
  const click = (x: number) => { send('pointerdown', x); send('pointerup', x) }
  send('pointermove', 70)
  expect(canvas.style.cursor).toBe('pointer')
  vi.useFakeTimers()
  try {
    send('pointermove', 50)
    vi.runOnlyPendingTimers()
    expect(canvas.style.cursor).toBe('')
  } finally {
    vi.useRealTimers()
  }
  click(50)
  click(32)
  overlay = true
  click(70)
  overlay = false
  send('pointerdown', 70)
  send('pointermove', 90)
  send('pointerup', 70)
  expect(onSelectSeat).not.toHaveBeenCalled()
  occupied = 0
  click(32)
  click(70)
  expect(onSelectSeat.mock.calls).toEqual([[1], [23]])
  interaction.dispose()
  mat.dispose()
})

function groupByPosition<T>(seats: readonly T[], key: (seat: T) => number) {
  const groups = new Map<number, T[]>()
  for (const seat of seats) {
    const position = key(seat)
    if (!groups.has(position)) groups.set(position, [])
    groups.get(position)!.push(seat)
  }
  return groups
}
