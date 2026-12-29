#!/usr/bin/env node
/**
 * Builds and Meshopt-optimizes dedicated per-leg landmark GLBs for a leg (default: poughkeepsie-penn).
 * Outputs strictly to `src/generated/lines/<leg>/landmarks/*.glb` (Leg asset class, never in `public/models/`).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const ROOT = resolve(import.meta.dirname, '../..')
const BLENDER = process.env.BLENDER_BIN || '/opt/homebrew/bin/blender'
const legIdx = process.argv.indexOf('--leg')
const leg = legIdx >= 0 ? process.argv[legIdx + 1] : 'poughkeepsie-penn'

const LEGS = {
  'saint-georges-qc-quebec-city': {
    script: 'tools/asset-studio/blender/landmarks/saint_georges_qc_quebec_city.py',
    names: [
      'pont-de-quebec', 'pont-pierre-laporte', 'beauce-chaudiere', 'levis-chaudiere', 'saint-charles',
      'vallee-jonction', 'chateau-beauce', 'chateau-frontenac', 'bassin-louise-silos',
    ],
  },
  'poughkeepsie-penn': {
    script: 'tools/asset-studio/blender/landmarks/hudson_landmarks.py',
    names: ['north-river-riverbank', 'dia-beacon', 'bannerman-castle', 'bear-mountain-bridge'],
  },
  'albany-poughkeepsie': {
    script: 'tools/asset-studio/blender/landmarks/albany_poughkeepsie_landmarks.py',
    names: [
      'walkway-over-the-hudson',
      'rip-van-winkle-bridge',
      'hudson-athens-lighthouse',
      'saugerties-lighthouse',
      'rondout-lighthouse',
      'esopus-meadows-lighthouse',
      'rhinecliff-station',
    ],
  },
  'syracuse-albany': {
    script: 'tools/asset-studio/blender/landmarks/syracuse_albany_landmarks.py',
    names: [
      'livingston-avenue-bridge',
      'mohawk-river-bridge-schenectady',
      'utica-union-station',
      'lock-e10-cranesville-dam',
    ],
  },
  'rochester-syracuse': {
    script: 'tools/asset-studio/blender/landmarks/rochester_syracuse_landmarks.py',
    names: [
      'seneca-river-bridge',
      'erie-canal-bridge-montezuma',
      'fairport-lift-bridge',
      'nys-fairgrounds-colonnade',
    ],
  },
  'buffalo-rochester': {
    script: 'tools/asset-studio/blender/landmarks/buffalo_rochester_landmarks.py',
    names: [
      'genesee-river-high-falls-bridge',
      'erie-canal-bridge-chili',
      'tonawanda-creek-bridge-batavia',
    ],
  },
  'erie-buffalo': {
    script: 'tools/asset-studio/blender/landmarks/erie_buffalo_landmarks.py',
    names: [
      'buffalo-river-bascule-bridge',
      'cattaraugus-creek-bridge-irving',
      'lake-shore-railway-museum-northeast',
    ],
  },
  'cleveland-erie': {
    script: 'tools/asset-studio/blender/landmarks/cleveland_erie_landmarks.py',
    names: [
      'chagrin-river-bridge-willoughby',
      'grand-river-viaduct-painesville',
      'ashtabula-river-arch-bridge',
    ],
  },
  'toledo-cleveland': {
    script: 'tools/asset-studio/blender/landmarks/toledo_cleveland_landmarks.py',
    names: [
      'maumee-river-swing-bridge',
      'sandusky-bay-bascule-bridge',
      'cuyahoga-river-iron-curtain',
    ],
  },
  'south-bend-toledo': {
    script: 'tools/asset-studio/blender/landmarks/south_bend_toledo_landmarks.py',
    names: [
      'st-joseph-river-bridge-south-bend',
      'elkhart-river-bridge-elkhart',
      'tiffin-river-bridge-stryker',
    ],
  },
  'chicago-south-bend': {
    script: 'tools/asset-studio/blender/landmarks/chicago_south_bend_landmarks.py',
    names: [
      'south-branch-chicago-river-bridge',
      'englewood-corridor-viaduct',
      'calumet-river-lift-bridge',
    ],
  },
  'galesburg-chicago-union': {
    script: 'tools/asset-studio/blender/landmarks/galesburg_chicago_union_landmarks.py',
    names: [
      'big-bureau-creek-viaduct',
      'fox-river-aurora-bridge',
      'des-plaines-river-bridge',
    ],
  },
  'osceola-galesburg': {
    script: 'tools/asset-studio/blender/landmarks/osceola_galesburg_landmarks.py',
    names: [
      'des-moines-river-viaduct',
      'skunk-river-bridge',
      'burlington-mississippi-lift-bridge',
    ],
  },
  'omaha-osceola': {
    script: 'tools/asset-studio/blender/landmarks/omaha_osceola_landmarks.py',
    names: [
      'platte-river-rail-bridge',
      'plattsmouth-missouri-river-bridge',
      'plattsmouth-highway-bridge',
      'east-nishnabotna-river-bridge',
      'west-nodaway-river-bridge',
    ],
  },
  'lincoln-ne-omaha': {
    script: 'tools/asset-studio/blender/landmarks/lincoln_ne_omaha_landmarks.py',
    names: [
      'platte-river-ashland-bridge',
      'salt-creek-ashland-bridge',
      'west-papillion-creek-bridge',
      'big-papillion-creek-bridge',
    ],
  },
  'denver-union-fort-morgan': {
    script: 'tools/asset-studio/blender/landmarks/denver_union_fort_morgan_landmarks.py',
    names: [
      'south-platte-i25-viaduct',
      'globeville-i70-rail-bridge',
      'sand-creek-commerce-city-viaduct',
      'i76-commerce-city-bridge',
      'barr-lake-canal-bridge',
      'box-elder-creek-hudson-bridge',
      'kiowa-creek-wiggins-bridge',
      'bijou-creek-viaduct',
      'denver-lodo-brick-warehouse',
      'commerce-city-refinery-complex',
      'front-range-bnsf-yard-shop',
      'front-range-grain-terminal',
      'front-range-coop-silos',
      'front-range-brick-main-st',
      'front-range-cattle-ranch',
      'front-range-water-tower',
    ],
  },
  'fort-morgan-mccook': {
    script: 'tools/asset-studio/blender/landmarks/fort_morgan_mccook_landmarks.py',
    names: [
      'beaver-creek-fort-morgan-bridge',
      'brush-beaver-creek-bridge',
      'akron-arroyo-viaduct',
      'haigler-republican-river-bridge',
      'parks-republican-river-viaduct',
      'trenton-republican-river-bridge',
      'frenchman-creek-culbertson-bridge',
      'colorado-sugar-mill-warehouse',
      'high-plains-grain-terminal',
      'high-plains-coop-silos',
      'colorado-brick-main-st-block',
      'high-plains-bnsf-yard-shop',
      'high-plains-cattle-ranch',
      'high-plains-water-tower',
      'high-plains-substation',
    ],
  },
  'mccook-hastings-ne': {
    script: 'tools/asset-studio/blender/landmarks/mccook_hastings_ne_landmarks.py',
    names: [
      'red-willow-creek-bridge',
      'coon-creek-indianola-bridge',
      'medicine-creek-cambridge-bridge',
      'muddy-creek-arapahoe-bridge',
      'turkey-creek-oxford-bridge',
      'sand-creek-kenesaw-bridge',
      'concrete-grain-elevator-complex',
      'coop-steel-silo-battery',
      'nebraska-brick-main-st-block',
      'bnsf-yard-shop-and-hoppers',
      'plains-ranch-farmstead',
      'plains-water-tower',
      'plains-utility-substation',
    ],
  },
  'hastings-ne-lincoln-ne': {
    script: 'tools/asset-studio/blender/landmarks/hastings_ne_lincoln_ne_landmarks.py',
    names: [
      'big-blue-river-crete-bridge',
      'salt-creek-lincoln-bridge',
      'school-creek-sutton-bridge',
    ],
  },
  'brunswick-waterville-me': {
    script: 'tools/asset-studio/blender/landmarks/brunswick_waterville_me_landmarks.py',
    names: [
      'androscoggin-river-brunswick-bridge',
      'augusta-kennebec-rail-bridge',
      'sebasticook-river-winslow-bridge',
      'ticonic-kennebec-waterville-bridge',
      'cabot-mill-brunswick',
      'bowdoinham-cathance-wharf',
      'rural-maine-barn-farmstead',
      'gardiner-cobbossee-paper-mill',
      'hallowell-granite-wharf-block',
      'edwards-mill-augusta',
      'kennebec-arsenal-augusta',
      'winslow-paper-mill-complex',
      'two-cent-footbridge-waterville',
      'maine-central-freight-house-waterville',
    ],
  },
  'portland-freeport': {
    script: 'tools/asset-studio/blender/landmarks/portland_freeport_landmarks.py',
    names: [
      'portland-back-cove-approach-trestle',
      'presumpscot-river-falmouth-bridge',
      'falmouth-cumberland-creek-bridge',
      'yarmouth-royal-river-trestle',
      'cousins-river-yarmouth-trestle',
      'portland-industrial-brick-mill',
      'yarmouth-sparrows-mill-barn',
      'maine-coastal-lobster-shack',
      'freeport-llbean-flagship-block',
      'maine-coastal-pine-groves',
    ],
  },
  'freeport-brunswick': {
    script: 'tools/asset-studio/blender/landmarks/freeport_brunswick_landmarks.py',
    names: [
      'freeport-downtown-retail-block',
      'freeport-granite-outcrop-cut',
      'brunswick-coastal-salt-barn',
      'downeaster-lobster-coop-shack',
      'brunswick-bowdoin-chapel-hall',
      'brunswick-maine-street-block',
      'brunswick-cabot-mill-complex',
      'brunswick-station-approach-furniture',
    ],
  },
  'boston-portland': {
    script: 'tools/asset-studio/blender/landmarks/boston_portland_landmarks.py',
    names: [
      'lawrence-brick-mill-complex',
      'merrimack-river-haverhill-bridge',
      'haverhill-brick-depot-block',
      'exeter-phillips-brick-hall',
      'durham-unh-clock-tower',
      'dover-cocheco-mill-complex',
      'dover-salmon-falls-bridge',
      'wells-coastal-saltbox-barns',
      'saco-pepperell-mill-complex',
      'saco-river-rail-bridge',
      'old-orchard-beach-pier',
      'portland-fore-river-warehouse',
    ],
  },
  'waterville-me-jackman-me': {
    script: 'tools/asset-studio/blender/landmarks/waterville_me_jackman_me_landmarks.py',
    names: [
      'shawmut-kennebec-bridge',
      'skowhegan-lumber-mill',
      'madison-kennebec-mill-bridge',
      'solon-slate-granite-quarry',
      'bingham-logging-yard',
      'wyman-dam-hydro-powerhouse',
      'the-forks-kennebec-trestle',
      'appalachian-pass-south-portal',
      'appalachian-pass-north-portal',
      'appalachian-pass-snow-shed',
      'moose-river-appalachian-viaduct',
      'jackman-logging-camp-cabins',
    ],
  },
  'jackman-me-saint-georges-qc': {
    script: 'tools/asset-studio/blender/landmarks/jackman_me_saint_georges_qc_landmarks.py',
    names: [
      'jackman-moose-river-bridge',
      'boundary-mountains-south-portal',
      'boundary-mountains-north-portal',
      'sandy-bay-snow-shed',
      'us-cbp-jackman-customs-post',
      'cbsa-armstrong-customs-station',
      'saint-theophile-spruce-mill',
      'beauce-sugar-shack-and-barn',
      'riviere-du-loup-liniere-bridge',
      'saint-come-timber-depot',
      'saint-georges-chaudiere-bridge',
      'beauce-brick-textile-mill',
    ],
  },
  'penn-new-haven': {
    script: 'tools/asset-studio/blender/landmarks/penn_new_haven_landmarks.py',
    names: [
      'hell-gate-bridge',
      'devon-housatonic-bridge',
      'bronx-river-bridge',
      'cos-cob-bascule-bridge',
      'norwalk-swing-bridge',
      'saugatuck-bascule-bridge',
      'bridgeport-pequonnock-bridge',
      'milford-wepawaug-bridge',
      'new-rochelle-depot',
      'stamford-depot',
      'ct-shoreline-boathouse',
      'fairfield-brick-mill',
    ],
  },
  'new-haven-providence': {
    script: 'tools/asset-studio/blender/landmarks/new_haven_providence_landmarks.py',
    names: [
      'connecticut-river-bridge',
      'thames-river-bridge',
      'gold-star-bridge',
      'mystic-river-bascule',
      'new-london-union-station',
      'westerly-depot',
      'kingston-depot',
      'coastal-mill-complex',
      'coastal-church-steeple',
      'coastal-marina-boathouse',
    ],
  },
  'providence-boston': {
    script: 'tools/asset-studio/blender/landmarks/providence_boston_landmarks.py',
    names: [
      'canton-viaduct',
      'pawtucket-central-falls-mill',
      'attleboro-depot',
      'mansfield-mill-warehouse',
      'hyde-park-neponset-bridge',
      'route-128-garage-complex',
      'sw-corridor-headhouse',
      'back-bay-brownstone-row',
    ],
  },
}
const spec = LEGS[leg]
if (!spec) throw new Error(`Unknown leg: ${leg}`)

const outDir = join(ROOT, `src/generated/lines/${leg}/landmarks`)
mkdirSync(outDir, { recursive: true })

execFileSync(BLENDER, [
  '--background',
  '--factory-startup',
  '--python-exit-code', '1',
  '--python', join(ROOT, spec.script),
  '--', outDir
], { stdio: 'inherit' })

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

for (const name of spec.names) {
  const rawPath = join(outDir, `${name}.raw.glb`)
  const finalPath = join(outDir, `${name}.glb`)
  if (!existsSync(rawPath)) throw new Error(`Missing raw landmark GLB: ${rawPath}`)
  const doc = await io.read(rawPath)
  await doc.transform(
    dedup(),
    prune({ keepAttributes: true }),
    weld({ overwrite: true }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }),
    reorder({ encoder: MeshoptEncoder, target: 'size' })
  )
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await io.write(finalPath, doc)
  unlinkSync(rawPath)
  const buf = readFileSync(finalPath)
  const gz = gzipSync(buf).length
  const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0)
  const draws = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().length, 0)
  const imgs = doc.getRoot().listTextures().length
  console.log(`[leg-landmark] ${name}.glb: ${(buf.length / 1024).toFixed(1)} KB raw / ${(gz / 1024).toFixed(1)} KB gz | ${Math.round(tris)} tris | ${draws} draws | ${imgs} images`)
}
