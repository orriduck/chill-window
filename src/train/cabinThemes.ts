export type CabinThemeId = 'orient-walnut' | 'nordic-birch' | 'alpine-slate'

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
  woodDark: string
  woodLight: string
  wainscot: string
  floorDark: string
  floorLight: string
  upholsteryPrimary: string
  upholsterySecondary: string
  metalTrim: string
  rugDark: string
  rugLight: string
  curtain: string
}

export const CABIN_THEMES: Record<CabinThemeId, CabinThemeSpec> = {
  'orient-walnut': {
    id: 'orient-walnut',
    label: 'Orient Walnut',
    subtitle: 'Deep walnut, burgundy velvet & brushed brass',
    woodDark: '#472a18',
    woodLight: '#6e462c',
    wainscot: '#5c3923',
    floorDark: '#6b472b',
    floorLight: '#8d6542',
    upholsteryPrimary: '#9c4c38',
    upholsterySecondary: '#2c4f44',
    metalTrim: '#d1a65e',
    rugDark: '#7b3429',
    rugLight: '#b56c4c',
    curtain: '#e8decb'
  },
  'nordic-birch': {
    id: 'nordic-birch',
    label: 'Nordic Birch',
    subtitle: 'Pale Scandinavian birch, oat linen & smoked oak',
    woodDark: '#b89f78',
    woodLight: '#dfcba8',
    wainscot: '#d4be98',
    floorDark: '#8c7458',
    floorLight: '#b49a79',
    upholsteryPrimary: '#d8ceb9',
    upholsterySecondary: '#8fa094',
    metalTrim: '#d8be85',
    rugDark: '#9d8c73',
    rugLight: '#c8baa2',
    curtain: '#f4efe6'
  },
  'alpine-slate': {
    id: 'alpine-slate',
    label: 'Alpine Slate',
    subtitle: 'Smoked charcoal timber, cognac leather & copper',
    woodDark: '#232830',
    woodLight: '#3c434d',
    wainscot: '#313740',
    floorDark: '#3c342e',
    floorLight: '#584c42',
    upholsteryPrimary: '#9c5930',
    upholsterySecondary: '#584132',
    metalTrim: '#c77a52',
    rugDark: '#223b32',
    rugLight: '#3b5d50',
    curtain: '#cfc6b8'
  }
}

export const CABIN_THEME_LIST: readonly CabinThemeSpec[] = [
  CABIN_THEMES['orient-walnut'],
  CABIN_THEMES['nordic-birch'],
  CABIN_THEMES['alpine-slate']
]

export const DEFAULT_ENABLED_PROPS: readonly CabinPropId[] = [
  'gramophone',
  'sketchbook',
  'blanket',
  'fern'
]

export interface PersistedCabinPrefs {
  theme: CabinThemeId
  enabledProps: CabinPropId[]
}

const STORAGE_KEY = 'chill-window:cabin-prefs:v1'

export function loadPersistedCabinPrefs(storage?: Pick<Storage, 'getItem'> | null): PersistedCabinPrefs {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  const fallback: PersistedCabinPrefs = {
    theme: 'orient-walnut',
    enabledProps: [...DEFAULT_ENABLED_PROPS]
  }
  if (!store) return fallback
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedCabinPrefs>
    const theme: CabinThemeId =
      parsed.theme && parsed.theme in CABIN_THEMES ? parsed.theme : 'orient-walnut'
    const validProps = new Set<CabinPropId>([
      'gramophone',
      'sketchbook',
      'blanket',
      'lantern',
      'fern',
      'spyglass'
    ])
    const enabledProps = Array.isArray(parsed.enabledProps)
      ? parsed.enabledProps.filter((p): p is CabinPropId => validProps.has(p as CabinPropId))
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
