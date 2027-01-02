/**
 * Lerwick FO ↔ UK Border Signage, Flag Heraldry & Subsea Mosaic Variant Spec
 * (Item 208, Issue #611 · PR #983 follow-up).
 *
 * Strictly additive specification and variant config. Does NOT mutate
 * `public/models/world/polar-checkpoint.glb` or `polar-border.glb` from
 * PR #953 / #967 on disk. Those shared Davis Strait GLBs remain byte-for-byte
 * intact; runtime localization or variant builds consume this spec to overlay
 * Faroe Islands (Merkið) ↔ UK Union / Scottish Saltire heraldry, trilingual
 * en / fo / da border signage, and the neutral-section maritime tunnel mosaic.
 */

import { withAssetVersion } from '../../core/assetVersion'

export interface FlagHeraldrySpec {
  readonly id: 'faroe-merkid' | 'uk-union-flag' | 'scottish-saltire'
  readonly name: string
  readonly aspectRatio: readonly [number, number]
  readonly paletteHex: Readonly<Record<string, string>>
  readonly proportionNotes: string
}

export interface LerwickPlaqueCellSpec {
  readonly id: string
  readonly replacesPart: 'CanadaFlag' | 'GreenlandFlag' | 'BorderNames' | 'CustomsGantry'
  readonly label: string
  readonly languages: readonly ('en' | 'fo' | 'da')[]
  readonly primaryText: string
  readonly secondaryText: string
  /** Atlas UV cell rectangle `[u0, v0, u1, v1]` in top-left origin (`flipY = false`). */
  readonly uvRect: readonly [number, number, number, number]
  readonly backgroundHex: string
  readonly borderHex: string
  readonly accentHex: string
  readonly textHex: string
  /** Clamped <= 0.56 under AgX so light enamel boards avoid bloom blowout. */
  readonly nightEmissiveMax: number
}

export interface MosaicBandStop {
  /** Signed axial offset from neutral seam `Z = 0` (metres; `+Z` Faroe / `-Z` UK). */
  readonly zM: number
  readonly glazeName: string
  readonly hex: string
  readonly roughness: number
  readonly metallic: number
}

/** Read-only checksums pinning the shared Davis Strait GLBs that must stay untouched. */
export const LERWICK_READONLY_SOURCE_GLBS = {
  checkpoint: {
    manifestKey: 'polar-checkpoint',
    path: withAssetVersion('/models/world/polar-checkpoint.glb'),
    sha256Prefix: 'c853a734',
    mutatesOnDisk: false
  },
  border: {
    manifestKey: 'polar-border',
    path: withAssetVersion('/models/world/polar-border.glb'),
    sha256Prefix: '14d0660a',
    mutatesOnDisk: false
  }
} as const

/** Exact heraldic flag specifications for Faroe Islands ↔ United Kingdom / Scotland. */
export const LERWICK_FLAG_SPECS: Readonly<Record<FlagHeraldrySpec['id'], FlagHeraldrySpec>> = {
  'faroe-merkid': {
    id: 'faroe-merkid',
    name: 'Merkið (Flag of the Faroe Islands)',
    aspectRatio: [11, 8],
    paletteHex: {
      fieldWhite: '#FFFFFF',
      outerCrossNordicBlue: '#0065BD',
      innerCrossNordicRed: '#ED2939'
    },
    proportionNotes: 'Horizontal 6:1:2:1:12 (hoist-offset Nordic cross), vertical 6:1:2:1:6 (16 units high × 22 wide).'
  },
  'uk-union-flag': {
    id: 'uk-union-flag',
    name: 'Union Flag (United Kingdom)',
    aspectRatio: [2, 1],
    paletteHex: {
      fieldNavy: '#012169',
      fimbriationWhite: '#FFFFFF',
      crossAndSaltireRed: '#C8102E'
    },
    proportionNotes: '30 units wide × 15 high; counterchanged red St Patrick saltire offset clockwise toward the hoist.'
  },
  'scottish-saltire': {
    id: 'scottish-saltire',
    name: 'Saltire (Flag of Scotland)',
    aspectRatio: [5, 3],
    paletteHex: {
      fieldAzure: '#005EB8',
      saltireWhite: '#FFFFFF'
    },
    proportionNotes: 'Diagonal white cross stroke width equals 1/5 of flag hoist height; paired with Union Flag at Lerwick landing.'
  }
} as const

/** Proposed 2048×1024 runtime overlay atlas layout (zero static PNG/WebP weight added to boot). */
export const LERWICK_BORDER_ATLAS_SPEC = {
  widthPx: 2048,
  heightPx: 1024,
  flipY: false,
  format: 'webp' as const,
  maxEncodedBytes: 48 * 1024,
  uiPopup: false as const,
  forbiddenLegacyTerms: ['canada', 'greenland', 'maple', 'nuuk', 'ottawa', 'iqaluit'] as const,
  cells: [
    {
      id: 'fo-flag-panel',
      replacesPart: 'CanadaFlag',
      label: 'Faroe Islands Merkið Ensign (North / Inbound Approach)',
      languages: ['fo', 'da'],
      primaryText: 'FØROYAR',
      secondaryText: 'FÆRØERNE · KONGSRÍKI DANMARK',
      uvRect: [0.0, 0.0, 0.25, 0.5],
      backgroundHex: '#FFFFFF',
      borderHex: '#0065BD',
      accentHex: '#ED2939',
      textHex: '#012169',
      nightEmissiveMax: 0.42
    },
    {
      id: 'uk-flag-paired-panel',
      replacesPart: 'GreenlandFlag',
      label: 'UK Union Flag & Scottish Saltire Paired Ensign (South / UK Landing)',
      languages: ['en'],
      primaryText: 'UNITED KINGDOM',
      secondaryText: 'SCOTLAND · SHETLAND',
      uvRect: [0.25, 0.0, 0.5, 0.5],
      backgroundHex: '#012169',
      borderHex: '#FFFFFF',
      accentHex: '#C8102E',
      textHex: '#FFFFFF',
      nightEmissiveMax: 0.44
    },
    {
      id: 'border-names-plaque',
      replacesPart: 'BorderNames',
      label: 'Trilingual Border Jurisdiction Plaque',
      languages: ['en', 'fo', 'da'],
      primaryText: 'LERWICK  ·  UK  ↔  FØROYAR  ·  TVØROYRI',
      secondaryText: 'SCOTLAND  /  COMMON TRAVEL AREA  ↔  NORDIC PASSPORT UNION  /  FÆRØERNE',
      uvRect: [0.5, 0.0, 1.0, 0.5],
      backgroundHex: '#0B2440',
      borderHex: '#F2F5F8',
      accentHex: '#005EB8',
      textHex: '#FFFFFF',
      nightEmissiveMax: 0.54
    },
    {
      id: 'customs-gantry-sign',
      replacesPart: 'CustomsGantry',
      label: 'UK Border Force & HM Revenue & Customs Overhead Gantry Board',
      languages: ['en', 'fo', 'da'],
      primaryText: 'UK BORDER FORCE  ·  HM REVENUE & CUSTOMS',
      secondaryText: 'CUSTOMS & IMMIGRATION   |   TOLLUR & PASSKONTROL   |   TOLD & PAS',
      uvRect: [0.0, 0.5, 1.0, 1.0],
      backgroundHex: '#0A2038',
      borderHex: '#FFFFFF',
      accentHex: '#C8102E',
      textHex: '#FFFFFF',
      nightEmissiveMax: 0.56
    }
  ] as readonly LerwickPlaqueCellSpec[]
} as const

/**
 * 24 m subsea tunnel border mosaic variant replacing the Davis Strait aurora transition
 * inside a future standalone `polar-border-fo-uk.glb` variant (NEVER overwriting `polar-border.glb`).
 * Seam center at `Z = 0` aligns with the 45 km/h neutral coasting section inside the
 * Wyville–Thomson Ridge subsea tunnel.
 */
export const LERWICK_BORDER_MOSAIC_VARIANT_SPEC = {
  variantId: 'polar-border-fo-uk',
  baseTemplateAsset: withAssetVersion('/models/world/polar-border.glb'),
  baseTemplateSha256Prefix: '14d0660a',
  mutatesBaseTemplate: false,
  ringLengthM: 24,
  liningJoinOffsetM: 15,
  semiAxesM: { horizontal: 6.75, vertical: 5.4 },
  neutralSectionSpeedKmh: 45,
  tilePitchM: 0.2,
  groutHex: '#3A4046',
  groutRoughness: 0.85,
  /** Transitions cleanly from Faroe Nordic blue/red (+Z) through brushed silver seam (0) to UK Saltire/Union navy (-Z). */
  bands: [
    { zM: 12.0, glazeName: 'nordic-atlantic-slate', hex: '#1E4E79', roughness: 0.16, metallic: 0.0 },
    { zM: 7.5, glazeName: 'merkid-nordic-blue', hex: '#0065BD', roughness: 0.14, metallic: 0.0 },
    { zM: 4.5, glazeName: 'merkid-nordic-red-band', hex: '#C82838', roughness: 0.18, metallic: 0.0 },
    { zM: 2.0, glazeName: 'merkid-white-pearl', hex: '#F2F5F8', roughness: 0.14, metallic: 0.0 },
    { zM: 0.0, glazeName: 'neutral-seam-brushed-steel', hex: '#C9D0D8', roughness: 0.28, metallic: 0.82 },
    { zM: -2.0, glazeName: 'saltire-white-pearl', hex: '#F0F4F8', roughness: 0.14, metallic: 0.0 },
    { zM: -4.5, glazeName: 'union-crimson-pinstripe', hex: '#C8102E', roughness: 0.18, metallic: 0.0 },
    { zM: -7.5, glazeName: 'scottish-saltire-azure', hex: '#005EB8', roughness: 0.14, metallic: 0.0 },
    { zM: -12.0, glazeName: 'union-deep-navy', hex: '#012169', roughness: 0.16, metallic: 0.0 }
  ] as readonly MosaicBandStop[]
} as const
