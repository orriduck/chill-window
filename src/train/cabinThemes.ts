export type CabinThemeId = 'alpine-glacier' | 'fjord-graphite' | 'nordic-sand'

export type CabinPropId =
  | 'gramophone'
  | 'sketchbook'
  | 'blanket'
  | 'lantern'
  | 'fern'
  | 'spyglass'

export interface CabinThemeSpec {
  id: CabinThemeId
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
  metalTrim: string
  rugDark: string
  rugLight: string
  shade: string
  coveGlow: string
}

export const DEFAULT_CABIN_THEME_ID: CabinThemeId = 'alpine-glacier'

/**
 * Legacy saved theme ID migration table so existing users with persisted wood-theme IDs
 * (`nordic-birch`, `nordic-oak`, `orient-walnut`, `mahogany-velvet`, `alpine-slate`, `midnight-slate`)
 * seamlessly upgrade into the corresponding Contemporary Swiss / Nordic non-wood palette.
 */
const LEGACY_THEME_MIGRATION: Readonly<Record<string, CabinThemeId>> = {
  'nordic-birch': 'alpine-glacier',
  'nordic-oak': 'alpine-glacier',
  'alpine-slate': 'fjord-graphite',
  'midnight-slate': 'fjord-graphite',
  'orient-walnut': 'nordic-sand',
  'mahogany-velvet': 'nordic-sand'
}

export const CABIN_THEMES: Record<CabinThemeId, CabinThemeSpec> = {
  'alpine-glacier': {
    id: 'alpine-glacier',
    label: 'Alpine Glacier',
    subtitle: 'Glacier-white mineral composite, satin brushed aluminum & heather wool',
    mineralDark: '#cfd6de',
    mineralLight: '#eef2f6',
    wallComposite: '#e7ecf1',
    acousticPanel: '#626d78',
    ceilingPanel: '#e3e8ee',
    floorDark: '#2c323a',
    floorLight: '#434b56',
    upholsteryPrimary: '#6a747f',
    upholsterySecondary: '#475461',
    metalTrim: '#cdd5de',
    rugDark: '#363f49',
    rugLight: '#4f5a67',
    shade: '#e2e6eb',
    coveGlow: '#ffd496'
  },
  'fjord-graphite': {
    id: 'fjord-graphite',
    label: 'Fjord Graphite',
    subtitle: 'Matte charcoal-graphite composite, satin titanium & petrol-slate wool',
    mineralDark: '#2a313a',
    mineralLight: '#3f4854',
    wallComposite: '#323a44',
    acousticPanel: '#283640',
    ceilingPanel: '#48525e',
    floorDark: '#1f242a',
    floorLight: '#323942',
    upholsteryPrimary: '#365664',
    upholsterySecondary: '#47535e',
    metalTrim: '#9ea8b4',
    rugDark: '#24343c',
    rugLight: '#374c56',
    shade: '#4a535e',
    coveGlow: '#ffc274'
  },
  'nordic-sand': {
    id: 'nordic-sand',
    label: 'Nordic Sand',
    subtitle: 'Architectural limestone-greige composite, champagne aluminum & oatmeal boucle',
    mineralDark: '#c7c0b4',
    mineralLight: '#e3ddd2',
    wallComposite: '#dad3c7',
    acousticPanel: '#867e72',
    ceilingPanel: '#e2dcd2',
    floorDark: '#3c3935',
    floorLight: '#54504a',
    upholsteryPrimary: '#a99f8e',
    upholsterySecondary: '#746f66',
    metalTrim: '#cfc2a8',
    rugDark: '#4f4a43',
    rugLight: '#6b645b',
    shade: '#e6e0d5',
    coveGlow: '#ffcf88'
  }
}

export const CABIN_THEME_LIST: readonly CabinThemeSpec[] = [
  CABIN_THEMES['alpine-glacier'],
  CABIN_THEMES['fjord-graphite'],
  CABIN_THEMES['nordic-sand']
]

export const DEFAULT_ENABLED_PROPS: readonly CabinPropId[] = [
  'gramophone',
  'sketchbook',
  'blanket',
  'fern'
]

export function resolveCabinThemeId(raw: unknown): CabinThemeId {
  if (typeof raw === 'string') {
    if (raw in CABIN_THEMES) return raw as CabinThemeId
    if (raw in LEGACY_THEME_MIGRATION) return LEGACY_THEME_MIGRATION[raw]
  }
  return DEFAULT_CABIN_THEME_ID
}

export interface PersistedCabinPrefs {
  theme: CabinThemeId
  enabledProps: CabinPropId[]
}

const STORAGE_KEY = 'chill-window:cabin-prefs:v1'

export function loadPersistedCabinPrefs(storage?: Pick<Storage, 'getItem'> | null): PersistedCabinPrefs {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  const fallback: PersistedCabinPrefs = {
    theme: DEFAULT_CABIN_THEME_ID,
    enabledProps: [...DEFAULT_ENABLED_PROPS]
  }
  if (!store) return fallback
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as { theme?: unknown; enabledProps?: unknown }
    const theme = resolveCabinThemeId(parsed.theme)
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
    return { theme, enabledProps }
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
    store.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}
