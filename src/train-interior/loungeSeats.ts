// Car-local +Z points to Car 01. The train can reverse at a terminus without turning the furniture.
export const LOUNGE_SEATS = [
  { id: 'lounge-window-armchair', label: 'Window', x: 1, facingZ: 1 },
  { id: 'lounge-fireside-armchair', label: 'Aisle', x: -0.5, facingZ: 1 },
  { id: 'lounge-window-reverse', label: 'Window', x: 1, facingZ: -1 },
  { id: 'lounge-aisle-reverse', label: 'Aisle', x: -0.5, facingZ: -1 }
] as const

export function seatLabel(seat: { label: string; facingZ?: 1 | -1 }, reversed: boolean): string {
  if (!seat.facingZ) return seat.label
  const forward = (seat.facingZ === 1) !== reversed
  return `${seat.label} · ${forward ? 'Forward' : 'Backward'}`
}

export function seatMenuIndices(
  seats: readonly { directOnly?: boolean; forwardShortcut?: boolean; facingZ?: 1 | -1 }[],
  reversed = false
): number[] {
  const forward = reversed ? -1 : 1
  return seats.flatMap((seat, index) =>
    seat.directOnly || (seat.forwardShortcut && seat.facingZ !== forward) ? [] : [index])
}
