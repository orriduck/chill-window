/**
 * Configurable cross-ocean subsea tunnel dive pacing.
 *
 * Cross-ocean crossings depart the coast across a brief scenic approach bridge & artificial island
 * (~10 km from either shore) and dive early into a high-speed subsea bore so riders are not stuck
 * cruising hundreds of kilometres over monotonous open water.
 */

export const DEFAULT_OCEAN_APPROACH_BRIDGE_M = 10_000
export const DEFAULT_OCEAN_GENERIC_APPROACH_M = 12_000
export const DEFAULT_OCEAN_BORE_DIVE_M = 10_000
export const MIN_OCEAN_SUBSEA_BORE_M = 2_200

export interface OceanCrossingDiveConfig {
  /** Total runtime leg length in metres. */
  readonly legLengthM: number
  /** Exact leg-local international border chainage (m), or leg midpoint when domestic. */
  readonly borderLocalS?: number
  /** Length of each coastal artificial island transition (m). */
  readonly islandLengthM?: number
  /** Enclosed portal vault length inside each island (m). */
  readonly vaultLengthM?: number
  /** Repeating tunnel ring pitch (m); when set, each bore half snaps to an exact integer ring count. */
  readonly ringPitchM?: number
  /** Total length of the central border mosaic seam module (m). */
  readonly borderSpanM?: number
  /** Desired scenic open-water bridge approach from each shore to its island tip (m). */
  readonly approachBridgeM?: number
  /** Minimum clear yard pad from either station (m). */
  readonly minPadM?: number
}

export interface OceanCrossingDivePlan {
  readonly borderLocalS: number
  readonly westTipM: number
  readonly westPortalM: number
  readonly westMouthM: number
  readonly eastMouthM: number
  readonly eastPortalM: number
  readonly eastTipM: number
  readonly westHalfBoreM: number
  readonly eastHalfBoreM: number
  readonly westRings: number
  readonly eastRings: number
  readonly boreLengthM: number
  readonly portalLengthM: number
}

/**
 * Computes clean, non-overlapping early-dive portal, island, and ring counts for a cross-ocean leg
 * while preserving the exact international border chainage inside the subsea bore.
 */
export function planOceanCrossingDive(config: OceanCrossingDiveConfig): OceanCrossingDivePlan {
  const {
    legLengthM,
    borderLocalS = legLengthM * 0.5,
    islandLengthM = 1950,
    vaultLengthM = 690,
    ringPitchM = 6,
    borderSpanM = 24,
    approachBridgeM = DEFAULT_OCEAN_APPROACH_BRIDGE_M,
    minPadM = 5200
  } = config

  const halfBorder = borderSpanM * 0.5
  const minTip = Math.max(minPadM, approachBridgeM)
  const targetWestMouth = Math.min(borderLocalS - halfBorder - ringPitchM, minTip + islandLengthM)
  const targetEastMouth = Math.max(borderLocalS + halfBorder + ringPitchM, legLengthM - minTip - islandLengthM)

  const westRings = Math.max(1, Math.round((borderLocalS - targetWestMouth - halfBorder) / ringPitchM))
  const eastRings = Math.max(1, Math.round((targetEastMouth - borderLocalS - halfBorder) / ringPitchM))

  const westHalfBoreM = halfBorder + ringPitchM * westRings
  const eastHalfBoreM = halfBorder + ringPitchM * eastRings

  const westMouthM = borderLocalS - westHalfBoreM
  const eastMouthM = borderLocalS + eastHalfBoreM
  const westPortalM = westMouthM - vaultLengthM
  const eastPortalM = eastMouthM + vaultLengthM
  const westTipM = westMouthM - islandLengthM
  const eastTipM = eastMouthM + islandLengthM

  return {
    borderLocalS,
    westTipM,
    westPortalM,
    westMouthM,
    eastMouthM,
    eastPortalM,
    eastTipM,
    westHalfBoreM,
    eastHalfBoreM,
    westRings,
    eastRings,
    boreLengthM: eastMouthM - westMouthM,
    portalLengthM: eastPortalM - westPortalM
  }
}

/**
 * Early-dive portal and approach-viaduct layout for generic (non-surveyed) cross-ocean legs such as
 * Denmark Strait, Iceland–Faroe, Faroe–Scotland, Bering Strait, Caspian Sea, and Channel Tunnel.
 */
export function planGenericOceanCrossing(
  lengthM: number,
  safePadM: number,
  approachM = DEFAULT_OCEAN_GENERIC_APPROACH_M
): { viaductRangeInLeg: [number, number]; tunnelRangeInLeg: [number, number] } {
  const minPortal = safePadM + 1600
  const maxPortal = Math.max(minPortal, Math.floor((lengthM - MIN_OCEAN_SUBSEA_BORE_M) * 0.5))
  const t0 = Math.max(minPortal, Math.min(maxPortal, Math.round(Math.min(approachM, lengthM * 0.22))))
  const t1 = Math.max(t0 + MIN_OCEAN_SUBSEA_BORE_M, lengthM - t0)
  const vLen = Math.min(820, Math.max(460, Math.round(lengthM * 0.006)))
  const vStart = safePadM
  const vEnd = Math.max(vStart + 200, Math.min(vStart + vLen, t0 - 800))
  return {
    viaductRangeInLeg: [vStart, vEnd],
    tunnelRangeInLeg: [t0, Math.min(lengthM - safePadM, t1)]
  }
}
