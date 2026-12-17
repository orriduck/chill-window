export type FrameClassId =
  | 'sky'
  | 'far-terrain'
  | 'near-ground'
  | 'track'
  | 'trees'
  | 'buildings'
  | 'roads'
  | 'water'
  | 'station'
  | 'train-exterior'
  | 'cabin-shell'
  | 'seats'
  | 'table-props'
  | 'window-frame'
  | 'glass'
  | 'other'

/** Flat sRGB colour per class in the object-ID render; far apart so MSAA edge blends still snap to the right class. */
export const FRAME_CLASSES: { id: FrameClassId; hex: string }[] = [
  { id: 'sky', hex: '#0000ff' },
  { id: 'far-terrain', hex: '#00ffff' },
  { id: 'near-ground', hex: '#00ff00' },
  { id: 'track', hex: '#808080' },
  { id: 'trees', hex: '#008000' },
  { id: 'buildings', hex: '#ff0000' },
  { id: 'roads', hex: '#000000' },
  { id: 'water', hex: '#000080' },
  { id: 'station', hex: '#ff8000' },
  { id: 'train-exterior', hex: '#800000' },
  { id: 'cabin-shell', hex: '#ffffff' },
  { id: 'seats', hex: '#ff00ff' },
  { id: 'table-props', hex: '#800080' },
  { id: 'window-frame', hex: '#ffff00' },
  { id: 'glass', hex: '#80ff80' },
  { id: 'other', hex: '#808000' }
]

const RULES: [FrameClassId, RegExp][] = [
  ['water', /WaterTown_canals|water|lake|river|sea\b|ocean/i],
  ['buildings', /WaterTown|StationKitFacade/i],
  ['roads', /road|street|zebra|asphalt|crossing/i],
  ['trees', /tree|forest|foliage|leaf|bush|shrub|hedge|conifer|birch|palm/i],
  ['track', /rail|sleeper|ballast|catenary|mast|cantilever|ohle|wire/i],
  ['station', /platform|canopy|shelter|concourse/i],
  ['far-terrain', /horizon|band|far_|distant|backdrop/i],
  ['buildings', /building|facade|house|roof|skyline|town|city|block|tower|church|barn|warehouse/i],
  ['near-ground', /terrain|ground|grass|field|meadow|soil|rock|crag|cover|reed/i]
]

const CABIN_RULES: [FrameClassId, RegExp][] = [
  ['window-frame', /window|sill|gasket|liner|reveal|surround|blind|frame/i],
  ['seats', /seat|chair|cushion|fabric|headrest|armrest|upholster/i],
  ['table-props', /table|cup|mug|kettle|TeaService|journal|book|laptop|bottle|prop|lamp_shade|tray/i]
]

/** Class of one visible mesh from its root tag (which scene group it sits under) and its path and material names. */
export function classifyMesh(rootTag: string, text: string): FrameClassId {
  if (rootTag === 'cabin') {
    for (const [id, re] of CABIN_RULES) if (re.test(text)) return id
    return 'cabin-shell'
  }
  if (rootTag === 'train') return 'train-exterior'
  if (rootTag === 'station') return 'station'
  for (const [id, re] of RULES) if (re.test(text)) return id
  if (rootTag === 'terrain') return 'near-ground'
  return 'other'
}
