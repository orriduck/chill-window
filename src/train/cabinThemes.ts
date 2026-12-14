export type CabinThemeId = 'sbb-giruno' | 'nightjet-midnight' | 'glacier-sand'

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
  headrestAccent: string
  metalTrim: string
  rugDark: string
  rugLight: string
  shade: string
  coveGlow: string
}

export const DEFAULT_CABIN_THEME_ID: CabinThemeId = 'sbb-giruno'

/**
 * Legacy saved theme ID migration table so existing users with persisted theme IDs
 * (`alpine-glacier`, `fjord-graphite`, `nordic-sand`, `nordic-birch`, `nordic-oak`,
 * `orient-walnut`, `mahogany-velvet`, `alpine-slate`, `midnight-slate`)
 * seamlessly upgrade into the corresponding authentic Swiss / European non-wood rail palette.
 */
const LEGACY_THEME_MIGRATION: Readonly<Record<string, CabinThemeId>> = {
  'alpine-glacier': 'sbb-giruno',
  'nordic-birch': 'sbb-giruno',
  'nordic-oak': 'sbb-giruno',
  'fjord-graphite': 'nightjet-midnight',
  'alpine-slate': 'nightjet-midnight',
  'midnight-slate': 'nightjet-midnight',
  'nordic-sand': 'glacier-sand',
  'orient-walnut': 'glacier-sand',
  'mahogany-velvet': 'glacier-sand'
}

export const CABIN_THEMES: Record<CabinThemeId, CabinThemeSpec> = {
  'sbb-giruno': {
    id: 'sbb-giruno',
    label: 'SBB Giruno',
    subtitle: 'Glacier-white composite, anthracite dotted wool, SBB signal-red headrests & brushed aluminum',
    mineralDark: '#d8dfe6',
    mineralLight: '#f1f4f8',
    wallComposite: '#edf1f5',
    acousticPanel: '#56606b',
    ceilingPanel: '#e6ebf0',
    floorDark: '#20242b',
    floorLight: '#313741',
    upholsteryPrimary: '#464e5a',
    upholsterySecondary: '#38404b',
    headrestAccent: '#d60b22',
    metalTrim: '#d0d8e0',
    rugDark: '#262b33',
    rugLight: '#363d47',
    shade: '#e4e8ed',
    coveGlow: '#ffe0b4'
  },
  'nightjet-midnight': {
    id: 'nightjet-midnight',
    label: 'Nightjet Midnight',
    subtitle: 'Deep navy-slate dotted rail fabric, matte graphite composite & brushed titanium',
    mineralDark: '#2a313b',
    mineralLight: '#3f4855',
    wallComposite: '#323a46',
    acousticPanel: '#253547',
    ceilingPanel: '#4a5462',
    floorDark: '#1b2028',
    floorLight: '#2c3440',
    upholsteryPrimary: '#3c5674',
    upholsterySecondary: '#2d445f',
    headrestAccent: '#3c628c',
    metalTrim: '#a4aeb9',
    rugDark: '#1f2b3a',
    rugLight: '#304156',
    shade: '#4b5562',
    coveGlow: '#ffc578'
  },
  'glacier-sand': {
    id: 'glacier-sand',
    label: 'Glacier Sand',
    subtitle: 'Warm alpine stone composite, satin champagne aluminum & oatmeal woven wool',
    mineralDark: '#c9c1b5',
    mineralLight: '#e6e0d6',
    wallComposite: '#ddd6ca',
    acousticPanel: '#867e72',
    ceilingPanel: '#e5dfd5',
    floorDark: '#383531',
    floorLight: '#504c46',
    upholsteryPrimary: '#9f9584',
    upholsterySecondary: '#736c62',
    headrestAccent: '#a9483b',
    metalTrim: '#d2c5ab',
    rugDark: '#4a453e',
    rugLight: '#665f56',
    shade: '#e8e2d7',
    coveGlow: '#ffd088'
  }
}

export const CABIN_THEME_LIST: readonly CabinThemeSpec[] = [
  CABIN_THEMES['sbb-giruno'],
  CABIN_THEMES['nightjet-midnight'],
  CABIN_THEMES['glacier-sand']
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
