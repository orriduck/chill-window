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
  'nordic-birch': {
    id: 'nordic-birch',
    label: 'Nordic Oak',
    subtitle: 'Pale Scandinavian oak, oat linen & fjord wool',
    woodDark: '#ad8f6b',
    woodLight: '#d8be98',
    wainscot: '#cbb28c',
    floorDark: '#856e52',
    floorLight: '#ad9474',
    upholsteryPrimary: '#4d5d66',
    upholsterySecondary: '#6d7a72',
    metalTrim: '#c9b288',
    rugDark: '#5b636b',
    rugLight: '#7b848c',
    curtain: '#f2ece2'
  },
  'orient-walnut': {
    id: 'orient-walnut',
    label: 'Smoked Walnut',
    subtitle: 'Smoked walnut, warm terracotta wool & champagne',
    woodDark: '#4d3322',
    woodLight: '#735038',
    wainscot: '#61412c',
    floorDark: '#694a32',
    floorLight: '#8c6a4d',
    upholsteryPrimary: '#9d533f',
    upholsterySecondary: '#3b5950',
    metalTrim: '#c8a872',
    rugDark: '#6e3c32',
    rugLight: '#9c6250',
    curtain: '#ebe2d4'
  },
  'alpine-slate': {
    id: 'alpine-slate',
    label: 'Charcoal Ash',
    subtitle: 'Charcoal smoked ash, cognac wool & brushed alloy',
    woodDark: '#262c34',
    woodLight: '#404852',
    wainscot: '#333a44',
    floorDark: '#3f3832',
    floorLight: '#5a5047',
    upholsteryPrimary: '#985c36',
    upholsterySecondary: '#544a42',
    metalTrim: '#b4bcc4',
    rugDark: '#2b393c',
    rugLight: '#44575b',
    curtain: '#dad3c7'
  }
}

export const CABIN_THEME_LIST: readonly CabinThemeSpec[] = [
  CABIN_THEMES['nordic-birch'],
  CABIN_THEMES['orient-walnut'],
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
    theme: 'nordic-birch',
    enabledProps: [...DEFAULT_ENABLED_PROPS]
  }
  if (!store) return fallback
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedCabinPrefs>
    const theme: CabinThemeId =
      parsed.theme && parsed.theme in CABIN_THEMES ? parsed.theme : 'nordic-birch'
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
