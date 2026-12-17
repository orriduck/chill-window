export type CabinPropId =
  | 'gramophone'
  | 'sketchbook'
  | 'blanket'
  | 'lantern'
  | 'fern'
  | 'spyglass'

export interface CabinPropCatalogItem {
  id: CabinPropId
  label: string
}

export const CABIN_PROP_CATALOG: readonly CabinPropCatalogItem[] = [
  { id: 'gramophone', label: 'Hi-Fi Speaker' },
  { id: 'sketchbook', label: 'Travel Journal' },
  { id: 'blanket', label: 'Merino Throw' },
  { id: 'lantern', label: 'Opal Lantern' },
  { id: 'fern', label: 'Nordic Fern' },
  { id: 'spyglass', label: 'Laptop' }
] as const

export interface CabinStyleSpec {
  id: 'sbb-giruno'
  label: string
  subtitle: string
  mineralDark: string
  mineralLight: string
  wallComposite: string
  acousticPanel: string
  ceilingPanel: string
  floorDark: string
  floorLight: string
  upholsteryPrimary: string
  upholsterySecondary: string
  headrestAccent: string
  metalTrim: string
  rugDark: string
  rugLight: string
  shade: string
  privacyLinen: string
  coveGlow: string
}

/**
 * Single Canonical Modern Swiss / Nordic Non-Wood Interior Architecture (`SBB Giruno`):
 * Brushed anodized aluminum, matte glacier mineral composite walls, anthracite Kvadrat
 * dotted rail wool seating, SBB signal-red headrests, and 2700K warm indirect lighting.
 */
export const CANONICAL_CABIN_STYLE: Readonly<CabinStyleSpec> = {
  id: 'sbb-giruno',
  label: 'SBB Giruno',
  subtitle: 'Glacier-white mineral composite, anthracite Kvadrat wool, SBB signal-red headrests & brushed aluminum',
  mineralDark: '#d8dfe6',
  mineralLight: '#f1f4f8',
  wallComposite: '#edf1f5',
  acousticPanel: '#56606b',
  ceilingPanel: '#e6ebf0',
  floorDark: '#323232',
  floorLight: '#444443',
  upholsteryPrimary: '#666d7b',
  upholsterySecondary: '#585e6b',
  headrestAccent: '#d60b22',
  metalTrim: '#d0d8e0',
  rugDark: '#2e2f31',
  rugLight: '#404143',
  shade: '#e4e8ed',
  privacyLinen: '#cfd6de',
  coveGlow: '#ffe0b4'
} as const

export const DEFAULT_ENABLED_PROPS: readonly CabinPropId[] = [
  'gramophone',
  'sketchbook',
  'blanket',
  'fern'
]

export interface PersistedCabinPrefs {
  enabledProps: CabinPropId[]
}

const STORAGE_KEY = 'chill-window:cabin-prefs:v1'

export function loadPersistedCabinPrefs(storage?: Pick<Storage, 'getItem'> | null): PersistedCabinPrefs {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  const fallback: PersistedCabinPrefs = {
    enabledProps: [...DEFAULT_ENABLED_PROPS]
  }
  if (!store) return fallback
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as { enabledProps?: unknown }
    const validProps = new Set<CabinPropId>([
      'gramophone',
      'sketchbook',
      'blanket',
      'lantern',
      'fern',
      'spyglass'
    ])
    const enabledProps = Array.isArray(parsed.enabledProps)
      ? Array.from(
          new Set(parsed.enabledProps.filter((p): p is CabinPropId => validProps.has(p as CabinPropId)))
        )
      : [...DEFAULT_ENABLED_PROPS]
    return { enabledProps }
  } catch {
    return fallback
  }
}

export function savePersistedCabinPrefs(
  prefs: PersistedCabinPrefs,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!store) return
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ enabledProps: prefs.enabledProps }))
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}
