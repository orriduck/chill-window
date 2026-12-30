import * as THREE from 'three/webgpu'
import { LOUNGE_SEATS } from '../train-interior/loungeSeats'
import type { CarriageSeatPose } from './CarriageBuilder'
import { tagSeat } from './seatSurfaces'

/** Register the same chair that will be rendered, after row omissions and rotation.
 * Only the central table's four original shortcuts have reserved indices. */
export function saloonDeck(columns: readonly number[], floor: number, deck = '') {
  const seats = new Array<CarriageSeatPose>(LOUNGE_SEATS.length)
  function register(chair: THREE.Group, bay: number, row: number, facingZ: 1 | -1) {
    const { x, z } = chair.position
    const column = columns.indexOf(x)
    const window = x === columns[0] || x === Math.min(...columns)
    const shortcut = bay === 0 ? LOUNGE_SEATS.findIndex(s =>
      (s.x > 0 ? columns[0] : columns[columns.length - 1]) === x && s.facingZ === facingZ) : -1
    const index = shortcut < 0 ? seats.length : shortcut
    const position = window ? 'Window' : column === 3 && columns.length === 5 ? 'Middle' : 'Aisle'
    const place = row + String.fromCharCode(65 + column)
    const preset = LOUNGE_SEATS[shortcut]
    const eye = new THREE.Vector3(x, floor + 1.32, z + facingZ * .14)
    const look = eye.clone()
    look.z += facingZ * 4
    if (preset && window) {
      // Keep the original framing of the window, table, journal and tea.
      eye.set(x - .25, floor + 1.39, z + facingZ * .02)
      look.set(1.93, floor + .77, facingZ * 1.02)
    } else if (preset) {
      eye.set(x + .12, floor + 1.32, z + facingZ * .34)
      look.set(eye.x, eye.y, facingZ * 4.4)
    }
    seats[index] = {
      id: (preset?.id ?? 'seat-' + place) + (deck ? '-other' : ''),
      label: deck + (preset?.label ?? place + ' · ' + position), facingZ,
      side: x > 0 ? 'left' : 'right', eye, look, maxYawDeg: 78, maxPitchDeg: 22,
      directOnly: !preset, aim: new THREE.Vector3(x, floor + 1.04, z)
    }
    tagSeat(chair, index)
  }
  return { seats, register }
}

export function shiftedSeat(source: CarriageSeatPose, id: string, label: string, dz: number, dy = 0): CarriageSeatPose {
  const delta = new THREE.Vector3(0, dy, dz)
  return { ...source, id, label, eye: source.eye.clone().add(delta), look: source.look.clone().add(delta),
    aim: source.aim?.clone().add(delta), directOnly: true }
}

/** Keep both corridor ends fixed. Only the forward one occupies a menu slot. */
export function addCorridorViews(seats: CarriageSeatPose[]): void {
  const corridor = seats[3]
  corridor.forwardShortcut = true
  corridor.facingZ = -1
  seats.push({
    ...corridor, id: corridor.id + '-opposite', facingZ: 1,
    eye: new THREE.Vector3(corridor.eye.x, corridor.eye.y, -corridor.eye.z),
    look: corridor.look.clone()
  })
}
