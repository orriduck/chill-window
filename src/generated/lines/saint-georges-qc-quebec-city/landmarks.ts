// Generated assets from tools/asset-studio/blender/landmarks/saint_georges_qc_quebec_city.py.
// All distances are EPSG:32619 metres along the mapped alignment.
import type { LegLandmark } from '../../../world/measuredLine'

import beauceChaudiere from './landmarks/beauce-chaudiere.glb?url'
import valleeJonction from './landmarks/vallee-jonction.glb?url'
import chateauBeauce from './landmarks/chateau-beauce.glb?url'
import levisChaudiere from './landmarks/levis-chaudiere.glb?url'
import pontDeQuebec from './landmarks/pont-de-quebec.glb?url'
import pontPierreLaporte from './landmarks/pont-pierre-laporte.glb?url'
import saintCharles from './landmarks/saint-charles.glb?url'
import bassinLouiseSilos from './landmarks/bassin-louise-silos.glb?url'
import chateauFrontenac from './landmarks/chateau-frontenac.glb?url'
import beauceWhitewashAlbedo from './landmarks/beauce_whitewash_albedo.ktx2?url'
import beauceWhitewashNormal from './landmarks/beauce_whitewash_normal.ktx2?url'
import beauceWhitewashRoughness from './landmarks/beauce_whitewash_roughness.ktx2?url'
import capDiamantAlbedo from './landmarks/cap_diamant_albedo.ktx2?url'
import capDiamantNormal from './landmarks/cap_diamant_normal.ktx2?url'
import capDiamantRoughness from './landmarks/cap_diamant_roughness.ktx2?url'
import levisPierAlbedo from './landmarks/levis_pier_albedo.ktx2?url'
import levisPierNormal from './landmarks/levis_pier_normal.ktx2?url'
import levisPierRoughness from './landmarks/levis_pier_roughness.ktx2?url'
import palaisOchreAlbedo from './landmarks/palais_ochre_albedo.ktx2?url'
import palaisOchreNormal from './landmarks/palais_ochre_normal.ktx2?url'
import palaisOchreRoughness from './landmarks/palais_ochre_roughness.ktx2?url'
import pontGraphiteAlbedo from './landmarks/pont_graphite_albedo.ktx2?url'
import pontGraphiteNormal from './landmarks/pont_graphite_normal.ktx2?url'
import pontGraphiteRoughness from './landmarks/pont_graphite_roughness.ktx2?url'
import quayTimberAlbedo from './landmarks/quay_timber_albedo.ktx2?url'
import quayTimberNormal from './landmarks/quay_timber_normal.ktx2?url'
import quayTimberRoughness from './landmarks/quay_timber_roughness.ktx2?url'
import sillerySandstoneAlbedo from './landmarks/sillery_sandstone_albedo.ktx2?url'
import sillerySandstoneNormal from './landmarks/sillery_sandstone_normal.ktx2?url'
import sillerySandstoneRoughness from './landmarks/sillery_sandstone_roughness.ktx2?url'
import vertDeGrisAlbedo from './landmarks/vert_de_gris_albedo.ktx2?url'
import vertDeGrisNormal from './landmarks/vert_de_gris_normal.ktx2?url'
import vertDeGrisRoughness from './landmarks/vert_de_gris_roughness.ktx2?url'
import citadelleSlateAlbedo from './landmarks/citadelle_granite_slate_albedo.ktx2?url'
import citadelleSlateNormal from './landmarks/citadelle_granite_slate_normal.ktx2?url'
import citadelleSlateRoughness from './landmarks/citadelle_granite_slate_roughness.ktx2?url'
import stLawrenceRiprapAlbedo from './landmarks/saint_lawrence_riprap_albedo.ktx2?url'
import stLawrenceRiprapNormal from './landmarks/saint_lawrence_riprap_normal.ktx2?url'
import stLawrenceRiprapRoughness from './landmarks/saint_lawrence_riprap_roughness.ktx2?url'

const textures: NonNullable<LegLandmark['textures']> = {
  beauce_whitewash: { albedo: beauceWhitewashAlbedo, normal: beauceWhitewashNormal, roughness: beauceWhitewashRoughness },
  cap_diamant: { albedo: capDiamantAlbedo, normal: capDiamantNormal, roughness: capDiamantRoughness },
  levis_pier: { albedo: levisPierAlbedo, normal: levisPierNormal, roughness: levisPierRoughness },
  palais_ochre: { albedo: palaisOchreAlbedo, normal: palaisOchreNormal, roughness: palaisOchreRoughness },
  pont_graphite: { albedo: pontGraphiteAlbedo, normal: pontGraphiteNormal, roughness: pontGraphiteRoughness },
  quay_timber: { albedo: quayTimberAlbedo, normal: quayTimberNormal, roughness: quayTimberRoughness },
  sillery_sandstone: { albedo: sillerySandstoneAlbedo, normal: sillerySandstoneNormal, roughness: sillerySandstoneRoughness },
  vert_de_gris: { albedo: vertDeGrisAlbedo, normal: vertDeGrisNormal, roughness: vertDeGrisRoughness },
  citadelle_granite_slate: { albedo: citadelleSlateAlbedo, normal: citadelleSlateNormal, roughness: citadelleSlateRoughness },
  saint_lawrence_riprap: { albedo: stLawrenceRiprapAlbedo, normal: stLawrenceRiprapNormal, roughness: stLawrenceRiprapRoughness },
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'beauce-chaudiere', url: beauceChaudiere, textures,
    pastM: 5250, lateralM: 0, yawDeg: 0, anchor: 'rail', followTrack: true, excludePiers: true,
    excludeAlongHalfM: 80, excludeSideHalfM: 10
  },
  {
    id: 'vallee-jonction', url: valleeJonction, textures,
    pastM: 39999, lateralM: 22, yawDeg: 90, anchor: 'ground',
    excludeAlongHalfM: 20, excludeSideHalfM: 10
  },
  {
    id: 'chateau-beauce', url: chateauBeauce, textures,
    pastM: 50866, lateralM: -143, yawDeg: 0, anchor: 'ground',
    excludeAlongHalfM: 18, excludeSideHalfM: 15
  },
  {
    id: 'levis-chaudiere', url: levisChaudiere, textures,
    pastM: 93893.5, lateralM: 0, yawDeg: 0, anchor: 'rail', followTrack: true, excludePiers: true,
    excludeAlongHalfM: 117, excludeSideHalfM: 12
  },
  {
    id: 'pont-de-quebec', url: pontDeQuebec, textures,
    pastM: 95021, lateralM: 0, yawDeg: 0, anchor: 'rail', followTrack: true, excludePiers: true,
    excludeAlongHalfM: 495, excludeSideHalfM: 18
  },
  {
    id: 'pont-pierre-laporte', url: pontPierreLaporte, textures,
    pastM: 95021, lateralM: -192, yawDeg: 0, anchor: 'rail', excludePiers: true,
    excludeAlongHalfM: 560, excludeSideHalfM: 22
  },
  {
    id: 'saint-charles', url: saintCharles, textures,
    pastM: 115836, lateralM: 0, yawDeg: 0, anchor: 'rail', followTrack: true, excludePiers: true,
    excludeAlongHalfM: 75, excludeSideHalfM: 12
  },
  {
    id: 'bassin-louise-silos', url: bassinLouiseSilos, textures,
    pastM: 116034, lateralM: -838, yawDeg: 0, anchor: 'ground',
    excludeAlongHalfM: 60, excludeSideHalfM: 20
  },
  {
    id: 'chateau-frontenac', url: chateauFrontenac, textures,
    pastM: 116159, beyondM: 897, lateralM: -511, yawDeg: 0, anchor: 'ground',
    excludeAlongHalfM: 58, excludeSideHalfM: 56
  },
]
