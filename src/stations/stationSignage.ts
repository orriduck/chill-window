/**
 * Chill Window 2.0 — Photo-Backed Station Signage Registry & High-DPI Canvas Renderer.
 *
 * Lazy-loaded from `StationBuilder.ts` so all per-station signage configs, operator templates,
 * and canvas painting routines stay strictly outside the Initial JS bundle (0 KB Initial JS cost).
 *
 * Workflow & verification checklist: `.agents/skills/station-signage/SKILL.md`.
 */
import type { StationDescriptor } from '../world/BiomeRegistry'

export type OperatorSignStyle =
  | 'sbb-cobalt'
  | 'oebb-blue'
  | 'amtrak-nec'
  | 'amtrak-downeaster'
  | 'via-rail-canada'
  | 'mbta-commuter'
  | 'mta-metro-north-hudson'
  | 'mta-metro-north-nh'
  | 'nyc-penn-triband'
  | 'boston-south-hub'
  | 'providence-joint'
  | 'mav-hungary'
  | 'srbija-voz'
  | 'bdz-bulgaria'
  | 'cn-hsr'
  | 'jp-hokkaido'
  | 'sncf-paris'
  | 'tcdd-turkey'
  | 'gr-georgia'
  | 'ady-azerbaijan'
  | 'ktz-kazakhstan'
  | 'uk-lner'
  | 'alpine-halt'
  | 'victorian-iron'
  | 'granite-terminal'

export interface StationSignageConfig {
  /** Station ID (`zurich-hb`, `new-york-penn`, `r2-portland-transportation-center`, etc.). */
  id: string
  /** Authentic operator visual system. */
  style: OperatorSignStyle
  /** Primary station nameplate text as photographed on the platform. */
  primary: string
  /** Optional subtitle / co-operator / station hall wording. */
  secondary?: string
  /** Track / platform numbers shown on the sign (e.g. `Track 1 / 2`, `Gleis 4 / 5`). */
  trackTag?: string
  /** Sector / zone / exit wayfinding cue (e.g. `← Südtiroler Platz`, `← Moynihan Train Hall`). */
  wayfinding?: string
  /** Right-side directional cue for dual-arrow boards (e.g. `7th Avenue →`). */
  wayfindingRight?: string
  /** Sector letters rendered as compact badges where authentic (e.g. SBB `A B C D`). */
  sectors?: readonly string[]
  /** Wikimedia Commons / Panoramax reference file checked for this station. */
  photoRef: string
  /** Whether every colour, stripe, and layout cue was verified against a real platform photo. */
  verified: 'photo' | 'estimated'
  /** Optional note for estimated fields or dual-operator co-branding. */
  note?: string
}

/**
 * Photo references and explicitly marked design estimates for open stations in `src/world/openStations.ts`.
 */
export const OPEN_STATION_SIGNAGE: Readonly<Record<string, StationSignageConfig>> = {
  'zurich-hb': {
    id: 'zurich-hb',
    style: 'sbb-cobalt',
    primary: 'Zürich HB',
    trackTag: 'Gleis 8–15',
    wayfinding: '↓ ShopVille',
    sectors: ['A', 'B', 'C', 'D'],
    photoRef: 'https://commons.wikimedia.org/wiki/File:Z%C3%BCrich_HB,_sign_in_2018.jpg',
    verified: 'photo',
    note: 'Borderless SBB cobalt #193670, left-aligned Helvetica; lower atlas carries Gleis 8-15, Sektor A-D, ShopVille & SBB CFF FFS.'
  },
  sargans: {
    id: 'sargans',
    style: 'sbb-cobalt',
    primary: 'Sargans',
    trackTag: 'Gleis 4 / 5',
    sectors: ['A', 'B', 'C', 'D'],
    photoRef: 'https://commons.wikimedia.org/wiki/File:Stazione_di_Sargans_piazzale_6-7_Gonzen_20250813.jpg',
    verified: 'photo',
    note: 'Borderless SBB cobalt #193670, left-aligned bold Helvetica with SBB Gleis 4/5 & Sektor A-D indicator.'
  },
  'innsbruck-hbf': {
    id: 'innsbruck-hbf',
    style: 'oebb-blue',
    primary: 'Innsbruck Hbf',
    trackTag: 'Bahnsteig 2 / 3',
    wayfinding: '← Ausgang Südtiroler Platz',
    sectors: ['A', 'B', 'C', 'D', 'E'],
    photoRef: 'https://commons.wikimedia.org/wiki/File:Innsbruck_Hbf_-_Bahnsteig_(2026-07-08).jpg',
    verified: 'photo',
    note: 'Deep ÖBB blue with thin white rule, centered bold white ÖBB Sans & lower exit/platform bar.'
  },
  'salzburg-hbf': {
    id: 'salzburg-hbf',
    style: 'oebb-blue',
    primary: 'Salzburg Hbf.',
    trackTag: 'Bahnsteig 4 / 5',
    wayfinding: '← Südtiroler Platz',
    sectors: ['A', 'B', 'C', 'D', 'E'],
    photoRef: 'https://commons.wikimedia.org/wiki/File:11-12-23-bahnhof-salzburg-by-RalfR-08.jpg',
    verified: 'photo',
    note: 'ÖBB blue board with thin horizontal white divider, centered "Salzburg Hbf." and lower "← Südtiroler Platz" + Bahnsteig 4/5.'
  },
  'denver-union': {
    id: 'denver-union',
    style: 'amtrak-nec',
    primary: 'Denver, CO',
    secondary: 'UNION STATION · MILE HIGH CITY (1914)',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · FORT MORGAN · CHICAGO · SAN FRANCISCO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Denver_union_station.jpg',
    verified: 'photo',
    note: '1914 Gove & Walsh Beaux-Arts Denver Union Station headhouse on Wynkoop St paired with the 2014 SOM swooping white PTFE Train Hall canopy and Amtrak Denver, CO platform signage.'
  },
  'fort-morgan': {
    id: 'fort-morgan',
    style: 'amtrak-nec',
    primary: 'Fort Morgan, CO',
    secondary: 'FT. MORGAN · BURLINGTON DEPOT (1923)',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · MCCOOK · DENVER · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Amtrak_Station_(Fort_Morgan,_Colorado).JPG',
    verified: 'photo',
    note: 'Classic CB&Q "FT. MORGAN" under-eave nameboards and twin-post brushed-aluminum Amtrak "Fort Morgan, CO" platform signs beside the 1923 Prairie/Craftsman brick-and-stucco Fort Morgan Depot.'
  },
  mccook: {
    id: 'mccook',
    style: 'amtrak-nec',
    primary: 'McCook, NE',
    secondary: 'MCCOOK · BURLINGTON DEPOT (1926)',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · HASTINGS · DENVER · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:McCook_station,_June_2022.jpg',
    verified: 'photo',
    note: 'Amtrak twin-post brushed-aluminum "McCook, NE" platform signs on concrete pedestals and entrance canopy signs beside the 1926 Tudor Revival red-brick CB&Q McCook Depot.'
  },
  'hastings-ne': {
    id: 'hastings-ne',
    style: 'amtrak-nec',
    primary: 'Hastings, NE',
    secondary: 'HASTINGS · BURLINGTON STATION',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · LINCOLN · DENVER · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Burlington_Station_(Hastings,_Nebraska)_from_SW_1.JPG',
    verified: 'photo',
    note: 'Amtrak "Hastings, NE" platform boards and HASTINGS canopy gable signage beneath the Y-braced Spanish-tile canopy beside Thomas Rogers Kimball\'s 1902 Spanish Colonial Revival Burlington Station.'
  },
  'lincoln-ne': {
    id: 'lincoln-ne',
    style: 'amtrak-nec',
    primary: 'Lincoln, NE',
    secondary: 'LINCOLN · HAYMARKET',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · OMAHA · DENVER · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Lincoln,_Nebraska_Amtrak_station_from_NE_1.JPG',
    verified: 'photo',
    note: 'Amtrak twin-post brushed-aluminum "Lincoln, NE" platform boards beneath the 800-ft Y-strut steel butterfly canopy paired with the 2012 Sinclair Hille West Haymarket reddish-terracotta brick, curved-skylight & V-brace colonnade station.'
  },
  'omaha': {
    id: 'omaha',
    style: 'amtrak-nec',
    primary: 'Omaha, NE',
    secondary: 'OMAHA · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · CRESTON · OSCEOLA · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Omaha_Amtrak_Station_Platform_2024.jpg',
    verified: 'photo',
    note: 'Amtrak twin-post brushed-aluminum "Omaha, NE" platform boards beneath the long curved-knee-brace steel canopy paired with the 1983 Amtrak Type 50C variegated buff-brick & clerestory-glass depot south of historic Omaha Union Station (Durham Museum).'
  },
  'osceola': {
    id: 'osceola',
    style: 'amtrak-nec',
    primary: 'Osceola, IA',
    secondary: 'OSCEOLA · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · OTTUMWA · GALESBURG',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Osceola_station,_July_2016.jpg',
    verified: 'photo',
    note: 'Amtrak twin-post brushed-aluminum "Osceola, IA" platform boards and route-map kiosk paired with the historic 1907 CB&Q Prairie/Craftsman brick depot.'
  },
  'galesburg': {
    id: 'galesburg',
    style: 'amtrak-nec',
    primary: 'Galesburg, IL',
    secondary: 'GALESBURG · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'CALIFORNIA ZEPHYR · NAPERVILLE · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:GalesburgStation3.JPG',
    verified: 'photo',
    note: 'Amtrak "Galesburg, IL" platform boards and trackside gable nameplate paired with the 1984/2015 Purington brick-wainscot and steep-gable Galesburg Amtrak depot.'
  },
  'chicago-union': {
    id: 'chicago-union',
    style: 'amtrak-nec',
    primary: 'Chicago, IL',
    secondary: 'UNION STATION · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LAKE SHORE LIMITED · SOUTH BEND · NEW YORK',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Chicago_(ILL)_Union_Station_1925,_South_Canal_St._(4788473859).jpg',
    verified: 'photo',
    note: 'Amtrak royal-blue/white "Chicago · Union Station" hanging nameplates paired with the 1925 Graham, Anderson, Probst & White Beaux-Arts Bedford limestone headhouse and Great Hall clerestory.'
  },
  'south-bend': {
    id: 'south-bend',
    style: 'amtrak-nec',
    primary: 'South Bend, IN',
    secondary: 'AMTRAK · LAKE SHORE LIMITED',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'TOLEDO · CLEVELAND · CHICAGO',
    photoRef: 'https://commons.wikimedia.org/wiki/File:South_Bend_(13551299765).jpg',
    verified: 'photo',
    note: 'Amtrak navy/brushed-silver twin-post freestanding platform sign and blue fascia boards verified against Wikimedia File:South_Bend_(13551299765).jpg & File:South_Bend_Station_(23822027504)_(1).jpg for 1970 CSS&SB cobalt-blue concrete-block depot.'
  },
  toledo: {
    id: 'toledo',
    style: 'amtrak-nec',
    primary: 'Toledo, OH',
    secondary: 'MARTIN LUTHER KING JR. PLAZA · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LAKE SHORE LIMITED',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Toledo_Amtrak_station_(20).png',
    verified: 'photo',
    note: 'Amtrak royal-blue/white "TOLEDO" / "Toledo, Ohio" platform nameplates verified against Wikimedia File:Toledo_Amtrak_station_(20).png & File:Toledo_Amtrak_Sign.JPG for 1950 Streamline Moderne Martin Luther King Jr. Plaza.'
  },
  cleveland: {
    id: 'cleveland',
    style: 'amtrak-nec',
    primary: 'Cleveland, OH',
    secondary: 'LAKEFRONT STATION · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LAKE SHORE LIMITED',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Cleveland_Lakefront_Amtrak.jpg',
    verified: 'photo',
    note: 'Amtrak royal-blue/white "Cleveland, OH" nameplate with Amtrak travelmark badge for 1977 Lakefront Station.'
  },
  erie: {
    id: 'erie',
    style: 'amtrak-nec',
    primary: 'Erie, PA',
    secondary: 'UNION STATION · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LAKE SHORE LIMITED',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Erie_Union_Station_platforms,_May_2015.jpg',
    verified: 'photo',
    note: 'Amtrak navy/white nameplate with 3-stripe travelmark bar for historic 1927 Union Station.'
  },
  'buffalo-depew': {
    id: 'buffalo-depew',
    style: 'amtrak-nec',
    primary: 'Buffalo–Depew, NY',
    secondary: 'AMTRAK EMPIRE / LAKE SHORE',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '← STATION CONCOURSE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Buffalo-Depew_station_platform,_December_2014.jpg',
    verified: 'photo',
    note: 'Amtrak blue-navy platform nameplate matching Depew brick headhouse & bronze canopy.'
  },
  rochester: {
    id: 'rochester',
    style: 'amtrak-nec',
    primary: 'Rochester, NY',
    secondary: 'LOUISE M. SLAUGHTER STATION · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'ZONE B · ← CONCOURSE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Rochester_platform_2019.jpg',
    verified: 'photo',
    note: 'Amtrak navy platform sign with crisp white "Rochester, NY" and Zone B / Track 1-2 callout.'
  },
  syracuse: {
    id: 'syracuse',
    style: 'amtrak-nec',
    primary: 'Syracuse, NY',
    secondary: 'WALSH REGIONAL TRANSP. CENTER · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '← SKYBRIDGE & TERMINAL',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Syracuse_station_platform,_July_2016.jpg',
    verified: 'photo',
    note: 'Amtrak navy platform nameplate + Walsh RTC subtitle and Track 1/2 callout.'
  },
  'albany-rensselaer': {
    id: 'albany-rensselaer',
    style: 'amtrak-nec',
    primary: 'Albany–Rensselaer, NY',
    secondary: 'AMTRAK EMPIRE SERVICE',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LOCATION 1 · ← SKYBRIDGE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Albany-Rensselaer_Rail_Station_-_Platforms_From_the_North.jpg',
    verified: 'photo',
    note: 'Amtrak navy hanging canopy nameplate with Location 1 & Track 1/2 marker.'
  },
  poughkeepsie: {
    id: 'poughkeepsie',
    style: 'mta-metro-north-hudson',
    primary: 'Poughkeepsie',
    secondary: 'MTA METRO-NORTH · HUDSON LINE · AMTRAK',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '← MAIN ST / OVERPASS',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Metro-North_train_at_Poughkeepsie_station,_September_2016.jpg',
    verified: 'photo',
    note: 'Off-white enamel board with MTA Hudson Line forest-green header band & dark charcoal station name.'
  },
  'new-york-penn': {
    id: 'new-york-penn',
    style: 'nyc-penn-triband',
    primary: 'New York · Penn Station',
    secondary: 'Track 9 / 10  ·  Amtrak · NJT · LIRR',
    trackTag: 'TRACK 9 / 10',
    wayfinding: '← 8th Avenue',
    wayfindingRight: '7th Avenue →',
    photoRef: 'https://commons.wikimedia.org/wiki/File:2026-11-18_14_58_41_Sign_on_one_of_the_NJ_Transit_platforms_within_Pennsylvania_Station_in_Manhattan,_New_York_City,_New_York.jpg',
    verified: 'photo',
    note: 'Iconic 3-band Penn board: black header, royal blue avenues/track band, Moynihan ochre-gold bottom bar.'
  },
  'new-haven-union': {
    id: 'new-haven-union',
    style: 'mta-metro-north-nh',
    primary: 'New Haven',
    secondary: 'UNION STATION · METRO-NORTH · AMTRAK · CTrail',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '↙ ELEVATOR & CONCOURSE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Tracks_and_Platforms_at_New_Haven_Union_Station.jpg',
    verified: 'photo',
    note: 'Off-white MTA board with New Haven Line crimson-red stripe, bold dark "New Haven" and Track 1/2 badge.'
  },
  providence: {
    id: 'providence',
    style: 'providence-joint',
    primary: 'Providence',
    secondary: 'AMTRAK NEC · MBTA COMMUTER RAIL',
    trackTag: 'TRACK 1 / 2',
    wayfinding: 'LOCATION D · ↑ CONCOURSE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Platforms_at_Providence_Station_August_2022.jpg',
    verified: 'photo',
    note: 'Amtrak cobalt + MBTA Commuter Rail purple accent, Location D marker & Track 1/2 callout.'
  },
  'boston-south': {
    id: 'boston-south',
    style: 'boston-south-hub',
    primary: 'Boston · South Station',
    secondary: 'AMTRAK NEC · DOWNEASTER · MBTA COMMUTER RAIL',
    trackTag: 'TRACK 4 / 5',
    wayfinding: '← CONCOURSE & ATLANTIC AVE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:2017_South_Station_platform.jpg',
    verified: 'photo',
    note: 'Amtrak navy + MBTA Commuter Rail purple band with Track 4/5 and Atlantic Ave concourse arrow.'
  },
  'portland-me': {
    id: 'portland-me',
    style: 'amtrak-downeaster',
    primary: 'Portland, ME',
    secondary: 'PORTLAND TRANSPORTATION CENTER · AMTRAK DOWNEASTER',
    trackTag: 'TRACK 1',
    wayfinding: '← TERMINAL & COACH',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Portland_Transportation_Center_sign.jpg',
    verified: 'photo',
    note: 'Amtrak Downeaster deep marine navy with red/white accent bar & Portland Transportation Center wording.'
  },
  freeport: {
    id: 'freeport',
    style: 'amtrak-downeaster',
    primary: 'Freeport, ME',
    secondary: 'AMTRAK DOWNEASTER · BOW STREET',
    trackTag: 'TRACK 1',
    wayfinding: '← DEPOT ST / TOWN CENTER',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Freeport_station_platform,_January_2013.jpg',
    verified: 'photo',
    note: 'Amtrak Downeaster deep marine navy board with red/white accent bar.'
  },
  brunswick: {
    id: 'brunswick',
    style: 'amtrak-downeaster',
    primary: 'Brunswick, ME',
    secondary: 'MAINE STREET STATION · AMTRAK DOWNEASTER',
    trackTag: 'TRACK 1',
    wayfinding: '← MAINE STREET / VISITOR CENTER',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Brunswick_Maine_Amtrak.jpg',
    verified: 'photo',
    note: 'Amtrak Downeaster marine navy terminus nameplate for Brunswick Maine Street Station.'
  },
  'waterville-me': {
    id: 'waterville-me',
    style: 'amtrak-downeaster',
    primary: 'Waterville, ME',
    secondary: 'COLLEGE AVENUE · AMTRAK DOWNEASTER',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '← COLLEGE AVE / DOWNTOWN WATERVILLE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Maine_Central_S1_958_at_Waterville,_ME_yards_on_February_7,_1970_(25948409644).jpg',
    verified: 'photo',
    note: 'Amtrak Downeaster marine navy nameplate with red/white accent bar paired with the College Avenue Maine Central red-brick station site beside Waterville Yard.'
  },
  'jackman-me': {
    id: 'jackman-me',
    style: 'amtrak-downeaster',
    primary: 'Jackman, ME',
    secondary: 'MOOSEHEAD SUBDIVISION · NORTH WOODS HALT',
    trackTag: 'TRACK 1 / 2',
    wayfinding: '→ MAIN STREET (US 201) / MOOSE RIVER',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Jackman,_Maine_-_panoramio.jpg',
    verified: 'photo',
    note: 'Amtrak Downeaster marine navy nameplate paired with the 1910 Canadian Pacific / Moosehead Subdivision northern Maine timber-and-granite halt station beside US 201 and Wood Pond.'
  },
  'port-cartier': {
    id: 'port-cartier',
    style: 'via-rail-canada',
    primary: 'Port-Cartier, QC',
    secondary: 'CÔTE-NORD',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'PASSERELLE / FOOTBRIDGE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Port_Cartier_2.jpg',
    verified: 'estimated',
    note: 'The local landscape reference shows the setting. The passenger stop and bilingual board are proposed.'
  },
  'quebec-city': {
    id: 'quebec-city',
    style: 'via-rail-canada',
    primary: 'Québec, QC',
    secondary: 'GARE DU PALAIS · VIA RAIL CANADA',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'VIEUX-QUÉBEC / OLD QUÉBEC →',
    photoRef: 'https://commons.wikimedia.org/wiki/File:GarePalaisQuebec.JPG',
    verified: 'photo',
    note: 'VIA gold on the clock entrance. Platform and bilingual wayfinding text adapted for the game.'
  },
  'la-malbaie': {
    id: 'la-malbaie',
    style: 'via-rail-canada',
    primary: 'La Malbaie, QC',
    secondary: 'POINTE-AU-PIC · TRAIN DE CHARLEVOIX',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'QUAI / WHARF →',
    photoRef: 'https://commons.wikimedia.org/wiki/File:25.08.24_La_Malbaie_2195_and_2198_(54057020474).jpg',
    verified: 'photo',
    note: 'Pointe-au-Pic timber platform shelter. The bilingual sign uses the game’s Canadian palette.'
  },
  tadoussac: {
    id: 'tadoussac',
    style: 'via-rail-canada',
    primary: 'Tadoussac, QC',
    secondary: 'SAGUENAY · CÔTE-NORD',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'RUE DES PIONNIERS · VILLAGE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:GarePalaisQuebec.JPG',
    verified: 'estimated',
    note: 'Proposed bay platform. Bilingual board adapted from the Québec City station.'
  },
  'baie-comeau': {
    id: 'baie-comeau',
    style: 'via-rail-canada',
    primary: 'Baie-Comeau, QC',
    secondary: 'MANICOUAGAN · CÔTE-NORD',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'AVENUE DE MAISONNEUVE · PORT',
    photoRef: 'https://commons.wikimedia.org/wiki/File:GarePalaisQuebec.JPG',
    verified: 'estimated',
    note: 'Proposed passenger pavilion on the SOPOR freight branch. Board based on Québec City.'
  },
  oreway: {
    id: 'oreway',
    style: 'via-rail-canada',
    primary: 'Oreway',
    secondary: 'TRANSPORT FERROVIAIRE TSHIUETIN',
    trackTag: 'VOIE 1',
    wayfinding: 'QNS&L · WACOUNA',
    photoRef: 'https://museevirtuel.schefferville.ca/en/sujet/mining-and-rail/',
    verified: 'estimated',
    note: 'The historical camp source does not establish the current board. Lettering and furniture are estimates.'
  },
  menihek: {
    id: 'menihek',
    style: 'via-rail-canada',
    primary: 'Menihek',
    secondary: 'TRANSPORT FERROVIAIRE TSHIUETIN',
    trackTag: 'VOIE 1',
    wayfinding: 'MENIHEK · LABRADOR',
    photoRef: 'https://nlhydro.com/good-to-know/menihek-hydroelectric-generating-station-marks-70-years/',
    verified: 'estimated',
    note: 'Site aerial only. Nameplate, shelters and island boarding layout are game adaptations pending platform photographs.'
  },
  kuujjuaq: {
    id: 'kuujjuaq', style: 'via-rail-canada', primary: 'Kuujjuaq, QC',
    secondary: 'NUNAVIK', trackTag: 'VOIE 1 / TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Kuujjuaq_vue_generale.jpg',
    verified: 'estimated',
    note: 'Proposed stop. The village panorama informs the palette. The platform board is a design estimate.'
  },
  'kangirsuk': {
    id: 'kangirsuk', style: 'via-rail-canada', primary: 'Kangirsuk',
    secondary: 'NUNAVIK', trackTag: 'VOIE 1 / TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Kangirsuk_at_dawn_or_dusk_-b.jpg',
    verified: 'estimated',
    note: 'Proposed station. The inlet faces the village side of the platform.'
  },
  'quaqtaq-portal': {
    id: 'quaqtaq-portal', style: 'via-rail-canada', primary: 'Quaqtaq Portal',
    secondary: 'NUNAVIK', trackTag: 'VOIE 1 / TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Quaqtaq001.JPG',
    verified: 'estimated',
    note: 'Proposed station. A low board marks the approach to Hudson Strait.'
  },
  'kimmirut': {
    id: 'kimmirut', style: 'alpine-halt', primary: 'Kimmirut',
    secondary: 'NUNAVUT', trackTag: 'TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Kimmirut-2006.jpg',
    verified: 'estimated',
    note: 'Proposed station. The board faces the harbour settlement.'
  },
  'iqaluit': {
    id: 'iqaluit', style: 'alpine-halt', primary: 'Iqaluit',
    secondary: 'ᐃᖃᓗᐃᑦ', trackTag: 'TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Iqlauit_waterfront.JPG',
    verified: 'estimated',
    note: 'Proposed station. The hub uses the waterfront town name in both scripts.'
  },
  'pangnirtung': {
    id: 'pangnirtung', style: 'alpine-halt', primary: 'Pangnirtung',
    secondary: 'ᐸᖕᓂᖅᑑᖅ', trackTag: 'TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Pangnirtung_Nu_1.jpg',
    verified: 'estimated',
    note: 'Proposed station. The halt takes its name from the settlement beside the fjord.'
  },
  'qikiqtarjuaq': {
    id: 'qikiqtarjuaq', style: 'alpine-halt', primary: 'Qikiqtarjuaq',
    secondary: 'NUNAVUT', trackTag: 'TRACK 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Qikiqtarjuaq_aka_Broughton_Island.jpg',
    verified: 'estimated',
    note: 'Proposed station. The board identifies the Canadian customs stop.'
  },
  'sisimiut': {
    id: 'sisimiut', style: 'granite-terminal', primary: 'Sisimiut',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Sisimiut_panorama_in_summer_2010_(1).jpg',
    verified: 'estimated',
    note: 'Proposed station. The board identifies the elevated Greenland terminal.'
  },
  'kangerlussuaq': {
    id: 'kangerlussuaq', style: 'granite-terminal', primary: 'Kangerlussuaq',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Kangerlussuaq,_Greenland.jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'maniitsoq': {
    id: 'maniitsoq', style: 'granite-terminal', primary: 'Maniitsoq',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Maniitsoq_(52675689990).jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'nuuk-greenland': {
    id: 'nuuk-greenland', style: 'granite-terminal', primary: 'Nuuk',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Cathedrale_Nuuk_2023_(cropped).jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'paamiut': {
    id: 'paamiut', style: 'granite-terminal', primary: 'Paamiut',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Paamiut_Zentrum.jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'qaqortoq': {
    id: 'qaqortoq', style: 'granite-terminal', primary: 'Qaqortoq',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Qaqortoq_Market_Square.jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'prins-christian-sund': {
    id: 'prins-christian-sund', style: 'alpine-halt', primary: 'Prins Christian Sund',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Prins_Christian_Sund.jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'skjoldungen-halt': {
    id: 'skjoldungen-halt', style: 'alpine-halt', primary: 'Skjoldungen',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:20190627_Tini_Havn_1882_(48493664857).jpg',
    verified: 'estimated',
    note: 'Proposed elevated stop. The reference shows the regional setting.'
  },
  'tasiilaq': {
    id: 'tasiilaq', style: 'alpine-halt', primary: 'Tasiilaq',
    secondary: 'KALAALLIT NUNAAT', trackTag: 'SPOR 1',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Tasiilaq,_Greenland_(51787876912).jpg',
    verified: 'estimated',
    note: 'Elevated stop. The reference shows the regional setting.'
  },
  'reykjavik': {
    id: 'reykjavik', style: 'granite-terminal', primary: 'Reykjavík',
    secondary: 'ÍSLAND · NORTH ATLANTIC RAIL', trackTag: 'BRAUT 1 / 2',
    wayfinding: '← MIKLABRAUT / KLAMBRATÚN',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Reykjav%C3%ADk,_view_from_Hallgr%C3%ADmskirkja_(2).jpg',
    verified: 'estimated',
    note: 'Icelandic regional station nameplate on Faxaflói blue-slate enamel.'
  },
  'hofn': {
    id: 'hofn', style: 'alpine-halt', primary: 'Höfn',
    secondary: 'HORNAFJÖRÐUR · ÍSLAND', trackTag: 'BRAUT 1',
    wayfinding: 'HAFNARVEGUR →',
    photoRef: 'https://commons.wikimedia.org/wiki/File:20160627_020_021_Panorama_IJsland_H%C3%B6fn_(27608762323).jpg',
    verified: 'estimated',
    note: 'South Iceland coastal halt beside Hafnarvegur.'
  },
  'torshavn': {
    id: 'torshavn', style: 'granite-terminal', primary: 'Tórshavn',
    secondary: 'FØROYAR · NORTH ATLANTIC RAIL', trackTag: 'SPOR 1 / 2',
    wayfinding: '← YVIRI VIÐ STROND',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Is03002-Torshavn.jpg',
    verified: 'estimated',
    note: 'Faroe Islands regional terminal nameplate overlooking Nólsoyarfjørður.'
  },
  'lerwick': {
    id: 'lerwick', style: 'uk-lner', primary: 'LERWICK',
    secondary: 'SHETLAND · UK BORDER FORCE · SCOTRAIL', trackTag: 'PLATFORM 1 / 2',
    wayfinding: '← CUSTOMS & IMMIGRATION · NORGAET',
    photoRef: 'https://commons.wikimedia.org/wiki/File:LERWICK_HARBOUR_SHETLAND_ISLANDS_SEP_2011_(6200938627).jpg',
    verified: 'estimated',
    note: 'First UK customs and immigration landing checkpoint on Shetland.'
  },
  'thurso': {
    id: 'thurso', style: 'uk-lner', primary: 'THURSO',
    secondary: 'INBHIR THEÒRSA · FAR NORTH LINE · SCOTRAIL', trackTag: 'PLATFORM 1',
    wayfinding: '← STATION SQUARE / LOVERS LANE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Thurso_railway_station_(geograph_6173895).jpg',
    verified: 'photo',
    note: 'Real northern terminus of the Far North Line (CRS THS, est. 1874).'
  },
  schefferville: {
    id: 'schefferville', style: 'via-rail-canada', primary: 'Schefferville, QC',
    secondary: 'TRANSPORT FERROVIAIRE TSHIUETIN', trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: 'CHEMIN DE LA GARE →',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Schefferville_Railway_Station._-_49894669637.jpg',
    verified: 'estimated',
    note: 'Board layout and text adapted; the 2011 photo confirms blue and cream station cladding, not a legible nameplate.'
  },
  'sept-iles': {
    id: 'sept-iles',
    style: 'via-rail-canada',
    primary: 'Sept-Îles',
    secondary: 'TRANSPORT FERROVIAIRE TSHIUETIN',
    trackTag: 'VOIE 1',
    wayfinding: 'SORTIE · RUE RETTY',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Tshiuetin_at_Sept_Iles.jpg',
    verified: 'estimated',
    note: 'The departure photo shows the train and yard. The lettering and Canadian board layout are estimates.'
  },
  'emeril-junction': {
    id: 'emeril-junction',
    style: 'via-rail-canada',
    primary: 'Emeril Junction',
    secondary: 'TRANSPORT FERROVIAIRE TSHIUETIN',
    trackTag: 'VOIE 1',
    wayfinding: 'QNS&L · TSHIUETIN',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Emeril_station,_Labrador.jpg',
    verified: 'estimated',
    note: 'Proposed boarding island at the real junction. The photographed passenger cabin is 2.3 km north; board layout is estimated.'
  },
  'saint-georges-qc': {
    id: 'saint-georges-qc',
    style: 'via-rail-canada',
    primary: 'Saint-Georges, QC',
    secondary: 'GARE DE SAINT-GEORGES · BEAUCE / CHAUDIÈRE',
    trackTag: 'VOIE 1 / TRACK 1',
    wayfinding: '← CENTRE-VILLE / RIVIÈRE CHAUDIÈRE',
    photoRef: 'https://commons.wikimedia.org/wiki/File:Saint-George-de-Beauce_centre-ville_en_2022.jpg',
    verified: 'photo',
    note: 'VIA Rail Canada charcoal-black and gold bilingual station nameplate paired with the chateauesque Beauce brick-and-greystone Gare de Saint-Georges beside the Chaudiere River.'
  }
}

/**
 * Boston–Portland–Brunswick corridor pack IDs (`r2-*` from `src/world/boston/portland/sites.json`).
 * Maine/NH stops use Amtrak Downeaster marine navy; Massachusetts stops use MBTA Commuter Rail purple.
 */
const CORRIDOR_PACK_SIGNAGE: Readonly<Record<string, StationSignageConfig>> = {
  'r2-portland-transportation-center': OPEN_STATION_SIGNAGE['portland-me'],
  'r2-freeport': OPEN_STATION_SIGNAGE.freeport,
  'r2-brunswick': OPEN_STATION_SIGNAGE.brunswick,
  'r2-back-bay-7': {
    id: 'r2-back-bay-7',
    style: 'mbta-commuter',
    primary: 'Back Bay',
    secondary: 'MBTA COMMUTER RAIL · AMTRAK',
    trackTag: 'TRACK 7',
    photoRef: 'https://commons.wikimedia.org/wiki/Category:Back_Bay_station',
    verified: 'estimated',
    note: 'MBTA Commuter Rail purple board with white (T) roundel & Track 7.'
  },
  'r2-lansdowne': { id: 'r2-lansdowne', style: 'mbta-commuter', primary: 'Lansdowne', secondary: 'MBTA COMMUTER RAIL · FRAMINGHAM / WORCESTER', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-malden-center': { id: 'r2-malden-center', style: 'mbta-commuter', primary: 'Malden Center', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-wyoming-hill': { id: 'r2-wyoming-hill', style: 'mbta-commuter', primary: 'Wyoming Hill', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-melrose-cedar-park': { id: 'r2-melrose-cedar-park', style: 'mbta-commuter', primary: 'Melrose / Cedar Park', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-melrose-highlands': { id: 'r2-melrose-highlands', style: 'mbta-commuter', primary: 'Melrose Highlands', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-greenwood': { id: 'r2-greenwood', style: 'mbta-commuter', primary: 'Greenwood', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-wakefield': { id: 'r2-wakefield', style: 'mbta-commuter', primary: 'Wakefield', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-reading': { id: 'r2-reading', style: 'mbta-commuter', primary: 'Reading', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-north-wilmington': { id: 'r2-north-wilmington', style: 'mbta-commuter', primary: 'North Wilmington', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-ballardvale': { id: 'r2-ballardvale', style: 'mbta-commuter', primary: 'Ballardvale', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-andover': { id: 'r2-andover', style: 'mbta-commuter', primary: 'Andover', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-lawrence': { id: 'r2-lawrence', style: 'mbta-commuter', primary: 'Lawrence', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-bradford': { id: 'r2-bradford', style: 'mbta-commuter', primary: 'Bradford', secondary: 'MBTA COMMUTER RAIL · HAVERHILL LINE', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-haverhill': { id: 'r2-haverhill', style: 'mbta-commuter', primary: 'Haverhill', secondary: 'MBTA COMMUTER RAIL · AMTRAK DOWNEASTER', photoRef: 'MBTA standard', verified: 'estimated' },
  'r2-exeter': { id: 'r2-exeter', style: 'amtrak-downeaster', primary: 'Exeter, NH', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' },
  'r2-durham-unh': { id: 'r2-durham-unh', style: 'amtrak-downeaster', primary: 'Durham–UNH, NH', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' },
  'r2-dover': { id: 'r2-dover', style: 'amtrak-downeaster', primary: 'Dover, NH', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' },
  'r2-wells': { id: 'r2-wells', style: 'amtrak-downeaster', primary: 'Wells, ME', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' },
  'r2-saco': { id: 'r2-saco', style: 'amtrak-downeaster', primary: 'Saco–Biddeford, ME', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' },
  'r2-old-orchard-beach': { id: 'r2-old-orchard-beach', style: 'amtrak-downeaster', primary: 'Old Orchard Beach, ME', secondary: 'AMTRAK DOWNEASTER', trackTag: 'TRACK 1', photoRef: 'Downeaster standard', verified: 'estimated' }
}

/** Look up an explicit photo-backed config by station ID or Boston–Portland `r2-*` pack ID. */
export function resolveStationSignageConfig(
  stationId: string,
  desc?: StationDescriptor | null
): StationSignageConfig | null {
  const explicit = OPEN_STATION_SIGNAGE[stationId] ?? CORRIDOR_PACK_SIGNAGE[stationId]
  if (explicit) return explicit
  if (!desc) return null
  return inferFallbackSignageConfig(desc)
}

function inferFallbackSignageConfig(desc: StationDescriptor): StationSignageConfig {
  const title = desc.signTitle || desc.name.toUpperCase()
  const sub = `${desc.operator} · ${desc.country}`.toUpperCase()
  if (desc.country === 'Switzerland') {
    return { id: desc.stationId, style: 'sbb-cobalt', primary: desc.name, photoRef: 'SBB standard', verified: 'estimated' }
  }
  if (desc.country === 'Austria') {
    return { id: desc.stationId, style: 'oebb-blue', primary: desc.name, photoRef: 'ÖBB standard', verified: 'estimated' }
  }
  if (desc.country === 'Hungary') {
    return { id: desc.stationId, style: 'mav-hungary', primary: desc.name, photoRef: 'MÁV standard', verified: 'estimated' }
  }
  if (desc.country === 'Serbia') {
    const cyr = desc.stationId === 'belgrade-centar' ? 'БЕОГРАД ЦЕНТАР' : desc.stationId === 'nis' ? 'НИШ' : desc.name.toUpperCase()
    const lat = desc.stationId === 'belgrade-centar' ? 'BEOGRAD CENTAR · PROKOP' : `${desc.name.toUpperCase()} · SRBIJA VOZ`
    return { id: desc.stationId, style: 'srbija-voz', primary: cyr, secondary: lat, photoRef: 'Srbija Voz standard', verified: 'estimated' }
  }
  if (desc.country === 'Bulgaria') {
    const cyr = desc.stationId === 'sofia-central' ? 'СОФИЯ ЦЕНТРАЛНА' : desc.stationId === 'plovdiv' ? 'ПЛОВДИВ' : desc.name.toUpperCase()
    const lat = desc.stationId === 'sofia-central' ? 'SOFIA CENTRAL · BDŽ' : desc.stationId === 'plovdiv' ? 'PLOVDIV · BDŽ' : `${desc.name.toUpperCase()} · BDŽ`
    return { id: desc.stationId, style: 'bdz-bulgaria', primary: cyr, secondary: lat, photoRef: 'BDŽ standard', verified: 'estimated' }
  }
  if (desc.stationStyle === 'cn-hsr-canopy') {
    return { id: desc.stationId, style: 'cn-hsr', primary: desc.localName, secondary: title, photoRef: 'China Railway HSR standard', verified: 'estimated' }
  }
  if (desc.stationStyle === 'jp-concourse') {
    return { id: desc.stationId, style: 'jp-hokkaido', primary: title, secondary: 'JR HOKKAIDO · PLATFORM 1 / 2 · 札幌駅', photoRef: 'JR Hokkaido standard', verified: 'estimated' }
  }
  if (desc.stationStyle === 'paris-vault') {
    return { id: desc.stationId, style: 'sncf-paris', primary: title, secondary: 'HALL 1 · SNCF · TGV LYRIA', photoRef: 'SNCF standard', verified: 'estimated' }
  }
  if (desc.country === 'Türkiye') {
    const trTitle = desc.stationId === 'istanbul-marmaray' ? 'İSTANBUL · SİRKECİ' : desc.name.toLocaleUpperCase('tr-TR')
    const trSub = desc.stationId === 'istanbul-marmaray' ? 'TCDD · MARMARAY' : `${desc.operator.toLocaleUpperCase('tr-TR')} · TÜRKİYE`
    return { id: desc.stationId, style: 'tcdd-turkey', primary: trTitle, secondary: trSub, photoRef: 'TCDD standard', verified: 'estimated' }
  }
  if (desc.country === 'Georgia') {
    const geTitle = desc.stationId === 'tbilisi-central' ? 'თბილისი ცენტრალი' : desc.stationId === 'akhalkalaki' ? 'ახალქალაქი' : desc.name.toUpperCase()
    const geSub = desc.stationId === 'tbilisi-central' ? 'TBILISI CENTRAL · საქართველოს რკინიგზა' : `${desc.name.toUpperCase()} · საქართველოს რკინიგზა`
    return { id: desc.stationId, style: 'gr-georgia', primary: geTitle, secondary: geSub, photoRef: 'GR standard', verified: 'estimated' }
  }
  if (desc.country === 'Azerbaijan') {
    const azTitle = desc.stationId === 'baku-central' ? 'BAKI DƏMİRYOL VAĞZALI' : desc.stationId === 'ganja' ? 'GƏNCƏ' : desc.stationId === 'kurdamir' ? 'KÜRDƏMİR' : desc.name.toUpperCase()
    const azSub = desc.stationId === 'baku-central' ? 'BAKU CENTRAL · AZƏRBAYCAN DƏMİR YOLLARI · ADY' : `${desc.name.toUpperCase()} · AZƏRBAYCAN DƏMİR YOLLARI · ADY`
    return { id: desc.stationId, style: 'ady-azerbaijan', primary: azTitle, secondary: azSub, photoRef: 'ADY standard', verified: 'estimated' }
  }
  if (desc.country === 'Kazakhstan') {
    const kzTitle = desc.stationId === 'aktau-port' ? 'МАҢҒЫСТАУ' : desc.stationId === 'beyneu' ? 'БЕЙНЕУ' : desc.stationId === 'shalkar' ? 'ШАЛҚАР' : desc.name.toUpperCase()
    const kzSub = desc.stationId === 'aktau-port' ? 'MANGISTAU · AKTAU PORT · ҚТЖ / KTZ' : `${desc.name.toUpperCase()} · ҚТЖ / KTZ`
    return { id: desc.stationId, style: 'ktz-kazakhstan', primary: kzTitle, secondary: kzSub, photoRef: 'KTZ standard', verified: 'estimated' }
  }
  if (desc.country === 'UK') {
    const ukSub = desc.stationId === 'york' ? 'LNER · EAST COAST MAIN LINE · NATIONAL RAIL' : `${desc.operator.toUpperCase()} · NATIONAL RAIL`
    return { id: desc.stationId, style: 'uk-lner', primary: desc.name.toUpperCase(), secondary: ukSub, photoRef: 'LNER standard', verified: 'estimated' }
  }
  if (desc.country === 'USA') {
    return { id: desc.stationId, style: 'amtrak-nec', primary: desc.name, secondary: sub, trackTag: 'TRACK 1 / 2', photoRef: 'Amtrak standard', verified: 'estimated' }
  }
  if (desc.stationStyle === 'alpine-halt') {
    return { id: desc.stationId, style: 'alpine-halt', primary: title, secondary: desc.subtitle.toUpperCase(), photoRef: 'Alpine halt standard', verified: 'estimated' }
  }
  if (desc.stationStyle === 'victorian-iron') {
    return { id: desc.stationId, style: 'victorian-iron', primary: title, secondary: sub, photoRef: 'Victorian standard', verified: 'estimated' }
  }
  return { id: desc.stationId, style: 'granite-terminal', primary: title, secondary: sub, photoRef: 'Regional standard', verified: 'estimated' }
}

const SANS = '"Helvetica Neue", Helvetica, -apple-system, BlinkMacSystemFont, Arial, sans-serif'
const SERIF = '"Iowan Old Style", Georgia, "PingFang SC", serif'

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startPx: number,
  minPx: number,
  maxWidth: number,
  weight = 700,
  family = SANS
): number {
  let px = startPx
  ctx.font = `${weight} ${px}px ${family}`
  while (px > minPx && ctx.measureText(text).width > maxWidth) {
    px -= 2
    ctx.font = `${weight} ${px}px ${family}`
  }
  return px
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const cr = Math.min(r, w * 0.5, h * 0.5)
  ctx.beginPath()
  ctx.moveTo(x + cr, y)
  ctx.lineTo(x + w - cr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr)
  ctx.lineTo(x + w, y + h - cr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h)
  ctx.lineTo(x + cr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr)
  ctx.lineTo(x, y + cr)
  ctx.quadraticCurveTo(x, y, x + cr, y)
  ctx.closePath()
}

/** Paint a 1024×256 single nameplate board into `ctx` (or top half of a 1024×512 atlas). */
export function paintStationSignBoard(
  ctx: CanvasRenderingContext2D,
  cfg: StationSignageConfig,
  atlasMode = false
): void {
  const W = 1024
  const H = 256
  ctx.save()
  ctx.clearRect(0, 0, W, atlasMode ? 512 : H)

  switch (cfg.style) {
    case 'sbb-cobalt': {
      // Photo ref: Zürich HB & Sargans — pure borderless SBB cobalt (#193670), bold left-aligned Helvetica white.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#1d3e7e')
      grad.addColorStop(1, '#152f63')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      const hasRightMeta = !atlasMode && Boolean(cfg.trackTag || cfg.sectors?.length)
      ctx.fillStyle = '#f5f7fa'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, atlasMode ? 126 : 114, 56, hasRightMeta ? 580 : 880, 700, SANS)
      ctx.fillText(cfg.primary, 64, atlasMode ? 148 : 132)

      if (hasRightMeta) {
        // Subtle SBB vertical divider + right-side Gleis & Sektor badges (keeps borderless cobalt aesthetic!)
        ctx.fillStyle = 'rgba(245, 247, 250, 0.28)'
        ctx.fillRect(674, 42, 3, 172)

        if (cfg.trackTag) {
          ctx.fillStyle = '#f5f7fa'
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          fitText(ctx, cfg.trackTag, 46, 30, 290, 700, SANS)
          ctx.fillText(cfg.trackTag, 706, 94)
        }
        if (cfg.sectors?.length) {
          const sx0 = 706
          const sy = 152
          const box = 46
          const gap = 10
          cfg.sectors.slice(0, 5).forEach((sec, idx) => {
            const x = sx0 + idx * (box + gap)
            ctx.fillStyle = '#f5f7fa'
            drawRoundedRect(ctx, x, sy, box, box, 5)
            ctx.fill()
            ctx.fillStyle = '#193670'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.font = `700 30px ${SANS}`
            ctx.fillText(sec, x + box * 0.5, sy + box * 0.52)
          })
        }
      }
      break
    }

    case 'oebb-blue': {
      // Photo ref: Salzburg Hbf & Innsbruck Hbf — deep ÖBB blue, crisp white rule, centered bold ÖBB Sans + lower exit/platform strip.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#19458f')
      grad.addColorStop(1, '#0e2f69')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // Crisp thin ÖBB outer trim & horizontal divider rule matching Salzburg Hbf photo
      ctx.strokeStyle = 'rgba(244, 247, 251, 0.85)'
      ctx.lineWidth = 6
      ctx.strokeRect(14, 14, W - 28, H - 28)

      const hasLowerBar = Boolean(cfg.wayfinding || cfg.trackTag)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, hasLowerBar ? 96 : 112, 48, 900, 700, SANS)
      ctx.fillText(cfg.primary, W * 0.5, hasLowerBar ? 96 : 130)

      if (hasLowerBar) {
        ctx.fillStyle = 'rgba(244, 247, 251, 0.72)'
        ctx.fillRect(42, 158, W - 84, 3)

        if (cfg.wayfinding) {
          ctx.fillStyle = '#f2f6fc'
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          fitText(ctx, cfg.wayfinding, 36, 24, 520, 600, SANS)
          ctx.fillText(cfg.wayfinding, 46, 200)
        }
        if (cfg.trackTag) {
          // Crisp right-side Bahnsteig pill
          ctx.fillStyle = '#f5f8fc'
          drawRoundedRect(ctx, 646, 174, 332, 52, 6)
          ctx.fill()
          ctx.fillStyle = '#0e2f69'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          fitText(ctx, cfg.trackTag, 32, 22, 312, 700, SANS)
          ctx.fillText(cfg.trackTag, 812, 201)
        }
      }
      break
    }

    case 'nyc-penn-triband': {
      // Photo ref: New York Penn Station 3-band board (black header / royal blue avenues+tracks / Moynihan gold bar).
      // Band 1: Matte black header
      ctx.fillStyle = '#14181f'
      ctx.fillRect(0, 0, W, 108)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 66, 40, 940, 600, SANS)
      ctx.fillText(cfg.primary, W * 0.5, 56)

      // Band 2: Penn Royal Blue wayfinding & track band
      ctx.fillStyle = '#0d4a94'
      ctx.fillRect(0, 108, W, 88)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 108, W, 3)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
      ctx.fillRect(28, 152, W - 56, 2)

      ctx.fillStyle = '#ffffff'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.font = `600 28px ${SANS}`
      ctx.fillText(cfg.wayfinding || '← 8th Avenue', 34, 130)
      ctx.textAlign = 'right'
      ctx.fillText(cfg.wayfindingRight || '7th Avenue →', W - 34, 130)

      ctx.textAlign = 'center'
      fitText(ctx, cfg.secondary || 'Track 9 / 10  ·  Amtrak · NJT · LIRR', 27, 20, 940, 600, SANS)
      ctx.fillText(cfg.secondary || 'Track 9 / 10  ·  Amtrak · NJT · LIRR', W * 0.5, 174)

      // Band 3: Moynihan Train Hall ochre-gold lower bar
      ctx.fillStyle = '#e6b119'
      ctx.fillRect(0, 196, W, 60)
      ctx.fillStyle = '#14181f'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = `700 32px ${SANS}`
      ctx.fillText('← Moynihan Train Hall', 34, 227)
      if (cfg.trackTag) {
        ctx.fillStyle = '#14181f'
        drawRoundedRect(ctx, 770, 205, 220, 42, 5)
        ctx.fill()
        ctx.fillStyle = '#f6c838'
        ctx.textAlign = 'center'
        ctx.font = `700 26px ${SANS}`
        ctx.fillText(cfg.trackTag, 880, 227)
      }
      break
    }

    case 'mta-metro-north-hudson':
    case 'mta-metro-north-nh': {
      // Photo ref: New Haven Union (red stripe) & Poughkeepsie (Hudson green stripe) — crisp white enamel + line color band + bold charcoal text.
      const lineColor = cfg.style === 'mta-metro-north-hudson' ? '#008c3a' : '#d21b2c'
      const lineLabel =
        cfg.style === 'mta-metro-north-hudson'
          ? 'MTA METRO-NORTH  ·  HUDSON LINE'
          : 'MTA METRO-NORTH  ·  NEW HAVEN LINE'

      // Crisp off-white enamel field
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#f7f7f4')
      grad.addColorStop(1, '#eaebe6')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // Top MTA Line identity stripe
      ctx.fillStyle = lineColor
      ctx.fillRect(0, 0, W, 54)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = `700 25px ${SANS}`
      ctx.fillText(lineLabel, 36, 28)

      // Amtrak co-operator pill on right side of top stripe
      ctx.fillStyle = '#0d356b'
      drawRoundedRect(ctx, 792, 10, 198, 34, 4)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.font = `700 22px ${SANS}`
      ctx.fillText('AMTRAK', 891, 28)

      // Main bold dark station nameplate
      ctx.fillStyle = '#141920'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 92, 48, 690, 700, SANS)
      ctx.fillText(cfg.primary, 38, 134)

      // Right-side square Track badge matching New Haven platform hanging markers
      if (cfg.trackTag) {
        ctx.fillStyle = '#1b2430'
        drawRoundedRect(ctx, 764, 76, 226, 108, 8)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.font = `700 34px ${SANS}`
        ctx.fillText(cfg.trackTag, 877, 132)
      }

      // Bottom dark wayfinding bar
      ctx.fillStyle = '#1c232d'
      ctx.fillRect(0, 204, W, 52)
      ctx.fillStyle = '#e8edf2'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const bottomTxt = [cfg.wayfinding, cfg.secondary].filter(Boolean).join('   ·   ')
      fitText(ctx, bottomTxt, 25, 18, 952, 600, SANS)
      ctx.fillText(bottomTxt, 36, 231)

      ctx.strokeStyle = '#252c36'
      ctx.lineWidth = 6
      ctx.strokeRect(3, 3, W - 6, H - 6)
      break
    }

    case 'amtrak-nec': {
      // Photo ref: Rochester, Buffalo-Depew, Albany-Rensselaer, Syracuse, Erie — Amtrak deep navy + 3-stripe travelmark bar + crisp track pill.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0f3870')
      grad.addColorStop(1, '#08224a')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // Signature Amtrak 3-band red / white / cyan top stripe
      ctx.fillStyle = '#d22630'
      ctx.fillRect(0, 0, W, 14)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 14, W, 6)
      ctx.fillStyle = '#0082ba'
      ctx.fillRect(0, 20, W, 10)

      // Subtle silver-white frame
      ctx.strokeStyle = 'rgba(220, 232, 246, 0.55)'
      ctx.lineWidth = 4
      ctx.strokeRect(10, 36, W - 20, H - 46)

      // Bold left-aligned white station nameplate
      const hasTrack = Boolean(cfg.trackTag)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 84, 44, hasTrack ? 680 : 920, 700, SANS)
      ctx.fillText(cfg.primary, 40, 118)

      // Crisp secondary station & corridor line
      const subLine = [cfg.secondary, cfg.wayfinding].filter(Boolean).join('  ·  ')
      if (subLine) {
        ctx.fillStyle = '#cfe2f8'
        fitText(ctx, subLine, 27, 19, hasTrack ? 680 : 920, 600, SANS)
        ctx.fillText(subLine, 40, 194)
      }

      // High-contrast right-side Track / Zone callout box
      if (cfg.trackTag) {
        ctx.fillStyle = '#ffffff'
        drawRoundedRect(ctx, 748, 66, 240, 144, 8)
        ctx.fill()
        ctx.fillStyle = '#0a2a57'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = `700 22px ${SANS}`
        ctx.fillText('AMTRAK', 868, 96)
        ctx.fillStyle = '#0082ba'
        ctx.fillRect(776, 114, 184, 4)
        ctx.fillStyle = '#0a2a57'
        fitText(ctx, cfg.trackTag, 38, 26, 216, 700, SANS)
        ctx.fillText(cfg.trackTag, 868, 162)
      }
      break
    }

    case 'providence-joint': {
      // Photo ref: Providence Station — Amtrak cobalt blue + MBTA Commuter Rail purple stripe + Location D & Track 1/2.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0e3c78')
      grad.addColorStop(1, '#08254d')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // MBTA Commuter Rail purple lower accent bar + crisp white separator
      ctx.fillStyle = '#7a2582'
      ctx.fillRect(0, 194, W, 62)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 190, W, 4)

      // Amtrak cyan top edge
      ctx.fillStyle = '#0082ba'
      ctx.fillRect(0, 0, W, 12)

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 96, 52, 650, 700, SANS)
      ctx.fillText(cfg.primary, 42, 102)

      // Right-side Track 1/2 white pill
      if (cfg.trackTag) {
        ctx.fillStyle = '#ffffff'
        drawRoundedRect(ctx, 738, 44, 246, 114, 8)
        ctx.fill()
        ctx.fillStyle = '#0c366b'
        ctx.textAlign = 'center'
        fitText(ctx, cfg.trackTag, 38, 26, 224, 700, SANS)
        ctx.fillText(cfg.trackTag, 861, 86)
        ctx.fillStyle = '#7a2582'
        ctx.font = `700 22px ${SANS}`
        ctx.fillText('LOCATION D', 861, 132)
      }

      // Lower purple MBTA / Amtrak wayfinding row
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = `700 28px ${SANS}`
      ctx.fillText(cfg.secondary || 'AMTRAK NEC · MBTA COMMUTER RAIL', 42, 226)
      ctx.textAlign = 'right'
      ctx.fillText('↑ CONCOURSE', W - 42, 226)
      break
    }

    case 'boston-south-hub': {
      // Photo ref: Boston South Station — Amtrak dark navy-slate + MBTA Commuter Rail purple band + Track 4/5 callout.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#18273b')
      grad.addColorStop(1, '#0f1a29')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      ctx.fillStyle = '#0e529a'
      ctx.fillRect(0, 0, W, 16)
      ctx.fillStyle = '#7a2582'
      ctx.fillRect(0, 198, W, 58)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 194, W, 4)

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 74, 42, 680, 700, SANS)
      ctx.fillText(cfg.primary, 40, 88)

      ctx.fillStyle = '#d4e2f4'
      ctx.font = `600 26px ${SANS}`
      ctx.fillText(cfg.wayfinding || '← CONCOURSE & ATLANTIC AVE', 40, 154)

      // Prominent Track 4 / 5 badge
      ctx.fillStyle = '#f5f7fa'
      drawRoundedRect(ctx, 748, 38, 240, 132, 8)
      ctx.fill()
      ctx.fillStyle = '#142030'
      ctx.textAlign = 'center'
      ctx.font = `700 22px ${SANS}`
      ctx.fillText('PLATFORM', 868, 70)
      fitText(ctx, cfg.trackTag || 'TRACK 4 / 5', 40, 26, 218, 700, SANS)
      ctx.fillText(cfg.trackTag || 'TRACK 4 / 5', 868, 126)

      // Bottom MBTA + Amtrak bar
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.font = `700 26px ${SANS}`
      ctx.fillText(cfg.secondary || 'AMTRAK NEC · DOWNEASTER · MBTA COMMUTER RAIL', W * 0.5, 228)
      break
    }

    case 'amtrak-downeaster': {
      // Photo ref: Portland Transportation Center & Brunswick Maine Street Station — marine navy + Downeaster red/white stripe.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#12366e')
      grad.addColorStop(1, '#0a224a')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // Classic Downeaster white / crimson / white top header bar
      ctx.fillStyle = '#f4f6f8'
      ctx.fillRect(0, 0, W, 48)
      ctx.fillStyle = '#c4202b'
      ctx.fillRect(0, 48, W, 12)

      ctx.fillStyle = '#12366e'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = `700 28px ${SERIF}`
      ctx.fillText('Amtrak Downeaster', 36, 25)

      if (cfg.trackTag) {
        ctx.fillStyle = '#12366e'
        ctx.textAlign = 'right'
        ctx.font = `700 24px ${SANS}`
        ctx.fillText(cfg.trackTag, W - 36, 25)
      }

      // Main crisp white station name
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 90, 46, 940, 700, SANS)
      ctx.fillText(cfg.primary, 38, 136)

      const lower = [cfg.secondary, cfg.wayfinding].filter(Boolean).join('   ·   ')
      if (lower) {
        ctx.fillStyle = '#d4e6fc'
        fitText(ctx, lower, 25, 18, 948, 600, SANS)
        ctx.fillText(lower, 38, 212)
      }
      break
    }

    case 'via-rail-canada': {
      // VIA Rail Canada charcoal-black board with signature VIA gold top bar & crisp white bilingual lettering.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#1a1e24')
      grad.addColorStop(1, '#0f1216')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // Signature VIA Rail gold header bar + thin crimson Canadian accent rule
      ctx.fillStyle = '#f2b705'
      ctx.fillRect(0, 0, W, 52)
      ctx.fillStyle = '#c8102e'
      ctx.fillRect(0, 52, W, 8)

      ctx.fillStyle = '#14171c'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = `800 28px ${SANS}`
      ctx.fillText('VIA Rail Canada', 36, 27)

      if (cfg.trackTag) {
        ctx.fillStyle = '#14171c'
        ctx.textAlign = 'right'
        ctx.font = `700 22px ${SANS}`
        ctx.fillText(cfg.trackTag, W - 36, 27)
      }

      // Main crisp white station name
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 86, 44, 940, 700, SANS)
      ctx.fillText(cfg.primary, 38, 138)

      const lower = [cfg.secondary, cfg.wayfinding].filter(Boolean).join('   ·   ')
      if (lower) {
        ctx.fillStyle = '#f3d87a'
        fitText(ctx, lower, 24, 17, 948, 600, SANS)
        ctx.fillText(lower, 38, 214)
      }
      break
    }

    case 'mbta-commuter': {
      // Official MBTA Commuter Rail purple (#7a2582) with crisp white (T) circle badge + bold white Helvetica.
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#802888')
      grad.addColorStop(1, '#5e1a66')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)

      // White bottom hairline
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.fillRect(28, 186, W - 56, 4)

      // Classic MBTA (T) roundel on left
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(98, 100, 56, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#14171a'
      ctx.lineWidth = 7
      ctx.stroke()
      ctx.fillStyle = '#14171a'
      ctx.fillRect(66, 72, 64, 18)
      ctx.fillRect(88, 72, 20, 62)

      // Bold left-aligned white Helvetica station name
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 84, 42, 810, 700, SANS)
      ctx.fillText(cfg.primary, 180, 102)

      const sub = [cfg.secondary || 'MBTA COMMUTER RAIL', cfg.trackTag].filter(Boolean).join('   ·   ')
      ctx.fillStyle = '#f0dcf5'
      fitText(ctx, sub, 26, 18, 960, 600, SANS)
      ctx.fillText(sub, 34, 222)
      break
    }

    case 'mav-hungary': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0d3f88')
      grad.addColorStop(1, '#072a60')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#f2c41a'
      ctx.fillRect(18, 214, 988, 24)
      ctx.strokeStyle = '#f5f8fc'
      ctx.lineWidth = 8
      ctx.strokeRect(18, 18, 988, 220)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 104, 48, 880, 700, SANS)
      ctx.fillText(cfg.primary, 512, 118)
      break
    }

    case 'srbija-voz': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0f3d7d')
      grad.addColorStop(1, '#08234d')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#4ea3e8'
      ctx.fillRect(18, 218, 988, 18)
      ctx.strokeStyle = '#f4f7fb'
      ctx.lineWidth = 8
      ctx.strokeRect(18, 18, 988, 220)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 82, 44, 880, 700, SANS)
      ctx.fillText(cfg.primary, 512, 98)
      if (cfg.secondary) {
        ctx.fillStyle = '#d8e8fa'
        ctx.font = `600 34px ${SANS}`
        ctx.fillText(cfg.secondary, 512, 174)
      }
      break
    }

    case 'bdz-bulgaria': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0c3876')
      grad.addColorStop(1, '#07234d')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#f5f8fc'
      ctx.lineWidth = 8
      ctx.strokeRect(18, 18, 988, 220)
      ctx.fillStyle = 'rgba(245, 248, 252, 0.35)'
      ctx.fillRect(96, 138, 832, 3)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 80, 44, 880, 700, SANS)
      ctx.fillText(cfg.primary, 512, 88)
      if (cfg.secondary) {
        ctx.fillStyle = '#dcebfb'
        ctx.font = `600 36px ${SANS}`
        ctx.fillText(cfg.secondary, 512, 182)
      }
      break
    }

    case 'cn-hsr': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#224f9c')
      grad.addColorStop(0.5, '#1b4182')
      grad.addColorStop(1, '#15346b')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#d7e2f0'
      ctx.lineWidth = 6
      ctx.strokeRect(10, 10, 1004, 236)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 84px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif'
      ctx.fillText(cfg.primary, 512, 96)
      if (cfg.secondary) {
        ctx.fillStyle = '#e2eefc'
        fitText(ctx, cfg.secondary, 38, 24, 920, 600, '"PingFang SC", sans-serif')
        ctx.fillText(cfg.secondary, 512, 186)
      }
      break
    }

    case 'jp-hokkaido': {
      ctx.fillStyle = '#132238'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#3ba64a'
      ctx.fillRect(14, 14, 996, 18)
      ctx.strokeStyle = '#6b87ae'
      ctx.lineWidth = 4
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 72px "Hiragino Sans", "Yu Gothic", -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillText(cfg.primary, 512, 114)
      ctx.fillStyle = '#f2c938'
      ctx.font = `700 28px ${SANS}`
      ctx.fillText(cfg.secondary || 'JR HOKKAIDO · PLATFORM 1 / 2', 512, 192)
      break
    }

    case 'sncf-paris': {
      ctx.fillStyle = '#14233d'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#eab238'
      ctx.fillRect(14, 212, 996, 30)
      ctx.strokeStyle = '#c8d4e6'
      ctx.lineWidth = 5
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 68, 36, 900, 700, SANS)
      ctx.fillText(cfg.primary, 512, 96)
      ctx.fillStyle = '#d4e2f4'
      ctx.font = `600 26px ${SANS}`
      ctx.fillText(cfg.secondary || 'HALL 1 · SNCF · TGV LYRIA', 512, 168)
      break
    }

    case 'tcdd-turkey': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#edf1f5')
      grad.addColorStop(1, '#dce3ec')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#b91c24'
      ctx.fillRect(0, 0, W, 30)
      ctx.fillStyle = '#0d5c9e'
      ctx.fillRect(0, 224, W, 32)
      ctx.strokeStyle = '#1b2736'
      ctx.lineWidth = 6
      ctx.strokeRect(10, 10, 1004, 236)
      ctx.fillStyle = '#141d29'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 86, 42, 900, 700, SANS)
      ctx.fillText(cfg.primary, 512, 108)
      if (cfg.secondary) {
        ctx.fillStyle = '#0d5c9e'
        ctx.font = `700 32px ${SANS}`
        ctx.fillText(cfg.secondary, 512, 184)
      }
      break
    }

    case 'gr-georgia': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#10346b')
      grad.addColorStop(1, '#081d3f')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#c41e3a'
      ctx.fillRect(14, 14, 996, 22)
      ctx.strokeStyle = '#f4f7fb'
      ctx.lineWidth = 7
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 74, 38, 900, 700, SANS)
      ctx.fillText(cfg.primary, 512, 106)
      if (cfg.secondary) {
        ctx.fillStyle = '#dcebfb'
        fitText(ctx, cfg.secondary, 30, 20, 920, 600, SANS)
        ctx.fillText(cfg.secondary, 512, 184)
      }
      break
    }

    case 'ady-azerbaijan': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0b3d7a')
      grad.addColorStop(1, '#06254d')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#0099d8'
      ctx.fillRect(14, 14, 996, 22)
      ctx.strokeStyle = '#f4f7fb'
      ctx.lineWidth = 7
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 68, 36, 910, 700, SANS)
      ctx.fillText(cfg.primary, 512, 108)
      if (cfg.secondary) {
        ctx.fillStyle = '#d4ecfa'
        fitText(ctx, cfg.secondary, 28, 20, 920, 600, SANS)
        ctx.fillText(cfg.secondary, 512, 184)
      }
      break
    }

    case 'ktz-kazakhstan': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#0a3670')
      grad.addColorStop(1, '#06244d')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#f0c030'
      ctx.fillRect(14, 14, 996, 18)
      ctx.fillRect(14, 224, 996, 18)
      ctx.strokeStyle = '#f5f8fc'
      ctx.lineWidth = 6
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 82, 40, 900, 700, SANS)
      ctx.fillText(cfg.primary, 512, 106)
      if (cfg.secondary) {
        ctx.fillStyle = '#f5dc86'
        fitText(ctx, cfg.secondary, 28, 18, 920, 600, SANS)
        ctx.fillText(cfg.secondary, 512, 182)
      }
      break
    }

    case 'uk-lner': {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#222830')
      grad.addColorStop(1, '#14181e')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#b5121b'
      ctx.fillRect(14, 14, 996, 24)
      ctx.strokeStyle = '#f4f2ec'
      ctx.lineWidth = 7
      ctx.strokeRect(14, 14, 996, 228)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 92, 44, 900, 700, SANS)
      ctx.fillText(cfg.primary, 512, 114)
      if (cfg.secondary) {
        ctx.fillStyle = '#e6e2d8'
        fitText(ctx, cfg.secondary, 28, 18, 920, 600, SANS)
        ctx.fillText(cfg.secondary, 512, 188)
      }
      break
    }

    case 'alpine-halt': {
      ctx.fillStyle = '#0e1b33'
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#f4f7fb'
      ctx.lineWidth = 8
      ctx.strokeRect(14, 14, 996, 228)
      ctx.strokeStyle = 'rgba(244, 247, 251, 0.55)'
      ctx.lineWidth = 3
      ctx.strokeRect(28, 28, 968, 200)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 68, 34, 900, 700, SERIF)
      ctx.fillText(cfg.primary, 512, 108)
      if (cfg.secondary) {
        ctx.fillStyle = '#c8d6eb'
        ctx.font = `600 25px ${SANS}`
        ctx.fillText(cfg.secondary, 512, 184)
      }
      break
    }

    default: {
      const isVictorian = cfg.style === 'victorian-iron'
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, isVictorian ? '#192b27' : '#182a3a')
      grad.addColorStop(0.5, isVictorian ? '#13221f' : '#12202d')
      grad.addColorStop(1, isVictorian ? '#0d1917' : '#0e1924')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = isVictorian ? '#e5dec9' : '#d9ae63'
      ctx.lineWidth = 7
      ctx.strokeRect(14, 14, 996, 228)
      ctx.strokeStyle = isVictorian ? 'rgba(229, 222, 201, 0.5)' : 'rgba(217, 174, 99, 0.55)'
      ctx.lineWidth = 2.5
      ctx.strokeRect(26, 26, 972, 204)
      ctx.fillStyle = '#fbf7ee'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, cfg.primary, 66, 32, 910, 600, SERIF)
      ctx.fillText(cfg.primary, 512, 108)
      if (cfg.secondary) {
        ctx.fillStyle = isVictorian ? '#d6d0be' : '#e3b366'
        ctx.font = `600 26px ${SANS}`
        ctx.fillText(cfg.secondary, 512, 184)
      }
      break
    }
  }

  // Lower atlas cells for Zürich HB (1024×512 layout expected by `zurich_hb.py`)
  if (atlasMode && cfg.id === 'zurich-hb') {
    ctx.fillStyle = '#193670'
    ctx.fillRect(0, 256, 1024, 256)
    ctx.fillStyle = '#f5f7fa'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const cells = ['9', '8', '10', '11', '12', '13', '14', '15', 'A', 'B', 'C', 'D']
    cells.forEach((label, i) => {
      ctx.font = `700 ${i < 8 ? 84 : 72}px ${SANS}`
      ctx.fillText(label, (i % 8) * 128 + 64, 256 + Math.floor(i / 8) * 128 + 68)
    })
    ctx.font = `700 40px ${SANS}`
    ctx.fillText('↓ ShopVille', 896, 450)
    ctx.fillStyle = '#6f675b'
    ctx.fillRect(512, 384, 256, 128)
    ctx.fillStyle = '#d8232a'
    ctx.fillRect(520, 420, 70, 56)
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 34px ${SANS}`
    ctx.fillText('⇄', 555, 449)
    ctx.font = `700 25px ${SANS}`
    ctx.fillText('SBB CFF FFS', 681, 450)
  }

  ctx.restore()
}

/** Paint a station's sign texture into an existing canvas (1024×256 or 1024×512 for Zürich HB). */
export function renderStationSignToCanvas(
  canvas: HTMLCanvasElement,
  stationId: string,
  desc?: StationDescriptor | null
): boolean {
  const cfg = resolveStationSignageConfig(stationId, desc)
  if (!cfg) return false
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  paintStationSignBoard(ctx, cfg, stationId === 'zurich-hb' && canvas.height >= 512)
  return true
}
