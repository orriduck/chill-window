export type ShortcutAction =
  | 'close-overlay'
  | 'view-window'
  | 'view-exterior'
  | 'seat-prev'
  | 'seat-next'
  | 'cabin-light'
  | 'cabin-cove'
  | 'cabin-tea'
  | 'cabin-shade'
  | 'cabin-journal'
  | 'recenter'
  | 'toggle-sound'
  | 'toggle-developer'

export interface ShortcutKeyEvent {
  key: string
  code?: string
  shiftKey?: boolean
  altKey?: boolean
}

interface KeyBinding {
  action: ShortcutAction
  key: string
  code?: string
  shift?: boolean
  alt?: boolean
}

export interface ShortcutRow {
  keys: string
  effect: string
  bindings: readonly KeyBinding[]
}

export const SHORTCUT_ROWS: readonly ShortcutRow[] = [
  {
    keys: '`1` / `2`',
    effect: 'Switch view: **Window** · **Exterior** (far oblique view; drag or `←` / `→` orbits it)',
    bindings: [
      { action: 'view-window', key: '1' },
      { action: 'view-exterior', key: '2' }
    ]
  },
  {
    keys: '`[` / `]`',
    effect: 'Cycle in-seat / berth / armchair / corridor viewpoints inside active carriage',
    bindings: [
      { action: 'seat-prev', key: '[' },
      { action: 'seat-next', key: ']' }
    ]
  },
  {
    keys: '`L` / `C` / `B` / `T` / `J`',
    effect: 'Window view: cabin lights, ambient cove, blinds, tea, travel journal',
    bindings: [
      { action: 'cabin-light', key: 'l' },
      { action: 'cabin-cove', key: 'c' },
      { action: 'cabin-shade', key: 'b' },
      { action: 'cabin-tea', key: 't' },
      { action: 'cabin-journal', key: 'j' }
    ]
  },
  {
    keys: 'Click interior object (`Window`)',
    effect:
      'Toggle Cabin Lamps, Ambient Cove, Motorized Window Shades, Berth Privacy Curtains, Compartment Sliding Doors, pour fresh Coffee/Tea steam, write in Travel Journal, or switch seats',
    bindings: []
  },
  {
    keys: 'Drag',
    effect: 'Freelook (`Window`) · orbit around the train (`Exterior`)',
    bindings: []
  },
  {
    keys: '`R` / Double-click',
    effect: 'Recenter camera',
    bindings: [{ action: 'recenter', key: 'r' }]
  },
  {
    keys: '`M`',
    effect: 'Toggle Sound',
    bindings: [{ action: 'toggle-sound', key: 'm' }]
  },
  {
    keys: '`Esc`',
    effect: 'Close active popover or modal',
    bindings: [{ action: 'close-overlay', key: 'escape' }]
  },
  {
    keys: '`Shift+Alt+D` / `?debug=1`',
    effect: 'Toggle gated Developer controls (`Display Clarity` & `Cruise Speed`) inside the Cabin Menu',
    bindings: [{ action: 'toggle-developer', key: 'd', code: 'KeyD', shift: true, alt: true }]
  }
]

function matches(b: KeyBinding, e: ShortcutKeyEvent): boolean {
  if (b.shift !== undefined && Boolean(e.shiftKey) !== b.shift) return false
  if (b.alt !== undefined && Boolean(e.altKey) !== b.alt) return false
  if (b.code && e.code === b.code) return true
  return e.key.toLowerCase() === b.key
}

export function resolveShortcutAction(e: ShortcutKeyEvent): ShortcutAction | null {
  for (const row of SHORTCUT_ROWS) {
    for (const b of row.bindings) {
      if (matches(b, e)) return b.action
    }
  }
  return null
}
