/** Standard railway track gauge (m) and half-gauge (m). */
export const TURNOUT_GAUGE_M = 1.435
export const TURNOUT_HALF_GAUGE_M = TURNOUT_GAUGE_M * 0.5

/**
 * Exact triangle count emitted per turnout hardware assembly:
 * - 2 tapered switch blades (36 tris)
 * - 2 stretcher bars + 1 drive rod (18 tris)
 * - 1 V-frog wedge + baseplate (14 tris)
 * - 2 flared wing rails (24 tris)
 * - 2 check rails opposite the frog (36 tris)
 * - 1 trackside point-machine box + cap lid + rodding housing (30 tris)
 */
export const TURNOUT_TRIS_PER_SITE = 158

export type TurnoutPartKind = 'blade' | 'frog' | 'plate' | 'wing' | 'check' | 'rod' | 'box' | 'box-lid'

export interface TrackFrame {
  x: number
  y: number
  z: number
  fx: number
  fz: number
  lx: number
  lz: number
}

export interface TurnoutSite {
  /** Switch toe position on parent track centerline (local X, Y at rail top, Z). */
  toeX: number
  toeY: number
  toeZ: number
  /** Ballast/sleeper bed top Y below the switch toe (used to ground the point-machine box & rods). */
  bedY: number
  /** Unit forward vector along parent track entering the turnout at the toe. */
  fx: number
  fz: number
  /** Unit left vector perpendicular to forward at the toe: `(fz, -fx)`. */
  lx: number
  lz: number
  /** Diverging side: `+1` toward `+left`, `-1` toward `-left`. */
  branchSign: 1 | -1
  /** Side of the point machine, 0 where tracks on both sides leave no room for it. By default the diverging side. */
  machineSide?: 1 | -1 | 0
  /** Distance from switch toe to V-frog nose where diverging inner rail crosses parent stock rail (m). */
  frogDistM: number
  /** Switch blade length from toe to heel (m). */
  bladeLenM: number
  /** Unsigned diverging centerline offset magnitude `d(s) >= 0` at distance `s` from toe along parent track. */
  offsetAt(s: number): number
  /** Optional curved parent-track centerline frame at distance `s` from the toe (prevents tangent drift on curved throats). */
  frameAt?(s: number): TrackFrame
}

export interface TurnoutGeometrySink {
  quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    normal: [number, number, number],
    part: TurnoutPartKind
  ): void
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Distance from the toe to the crossing of the two inner rails: `offsetAt(s) === TURNOUT_GAUGE_M`. Null where the tracks do not part that far. */
export function frogDistance(offsetAt: (s: number) => number, maxS: number): number | null {
  if (offsetAt(maxS) < TURNOUT_GAUGE_M) return null
  let lo = 0
  let hi = maxS
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5
    if (offsetAt(mid) >= TURNOUT_GAUGE_M) hi = mid
    else lo = mid
  }
  return (lo + hi) * 0.5
}

/**
 * Emit an authentic low-poly turnout hardware assembly (158 triangles) directly into the caller's rail/steel buffer:
 * - Tapered switch blades (closed through blade + open diverging blade)
 * - Stretcher bars + point-machine drive rod
 * - Precision V-frog (common crossing) + recessed steel baseplate + flared wing rails
 * - Two check rails (guard rails opposite the frog on both outer stock rails)
 * - Grounded trackside point-machine box + motor cap + rodding trunking
 *
 * Uses `site.frameAt(s)` when provided so blades, V-frog, wing rails, and check rails hug curved station throats
 * to millimetre precision with zero tangent drift. All horizontal caps face strictly upward (`[0, 1, 0]`) and all
 * side walls are strictly vertical (`normal.y === 0`), with zero bottom caps (`down === 0`).
 */
export function emitTurnoutHardware(site: TurnoutSite, sink: TurnoutGeometrySink): number {
  const { toeX, toeY, toeZ, bedY, fx, fz, lx, lz, branchSign: bs, frogDistM, bladeLenM, offsetAt, frameAt } = site
  const hg = TURNOUT_HALF_GAUGE_M
  const bedRelY = bedY - toeY
  let tris = 0

  const frameOf = (s: number): TrackFrame =>
    frameAt ? frameAt(s) : { x: toeX + fx * s, y: toeY, z: toeZ + fz * s, fx, fz, lx, lz }

  const P = (s: number, across: number, dyFromRailTop: number): [number, number, number] => {
    const f = frameOf(s)
    return [f.x + f.lx * across, f.y + dyFromRailTop, f.z + f.lz * across]
  }

  const emitQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
    part: TurnoutPartKind
  ) => {
    sink.quad(a, b, c, d, n, part)
    tris += 2
  }

  /** Emit a rail-like segmented beam (top + left side + right side, 3 quads = 6 tris per segment). */
  const emitRailBeam = (
    ss: readonly number[],
    centers: readonly number[],
    halfWidths: readonly number[],
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    for (let i = 0; i + 1 < ss.length; i++) {
      const s0 = ss[i], s1 = ss[i + 1]
      const c0 = centers[i], c1 = centers[i + 1]
      const w0 = halfWidths[i], w1 = halfWidths[i + 1]

      const tl0 = P(s0, c0 + w0, dyTop), tr0 = P(s0, c0 - w0, dyTop)
      const tl1 = P(s1, c1 + w1, dyTop), tr1 = P(s1, c1 - w1, dyTop)
      const bl0 = P(s0, c0 + w0, dyBot), br0 = P(s0, c0 - w0, dyBot)
      const bl1 = P(s1, c1 + w1, dyBot), br1 = P(s1, c1 - w1, dyBot)

      emitQuad(tr0, tl0, tl1, tr1, [0, 1, 0], part)

      const dlx = tl1[0] - tl0[0], dlz = tl1[2] - tl0[2]
      const dll = Math.hypot(dlx, dlz) || 1
      emitQuad(bl0, bl1, tl1, tl0, [dlz / dll, 0, -dlx / dll], part)

      const drx = tr1[0] - tr0[0], drz = tr1[2] - tr0[2]
      const drl = Math.hypot(drx, drz) || 1
      emitQuad(br1, br0, tr0, tr1, [-drz / drl, 0, drx / drl], part)
    }
  }

  /** Emit a grounded open-bottom box aligned to `(fwd, left)` at `sMid`: top + 4 vertical walls (5 quads = 10 tris). */
  const emitBox = (
    s0: number,
    s1: number,
    a0: number,
    a1: number,
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    const loA = Math.min(a0, a1), hiA = Math.max(a0, a1)
    const loS = Math.min(s0, s1), hiS = Math.max(s0, s1)
    const fm = frameOf((loS + hiS) * 0.5)
    const t00 = P(loS, loA, dyTop), t01 = P(loS, hiA, dyTop), t11 = P(hiS, hiA, dyTop), t10 = P(hiS, loA, dyTop)
    const b00 = P(loS, loA, dyBot), b01 = P(loS, hiA, dyBot), b11 = P(hiS, hiA, dyBot), b10 = P(hiS, loA, dyBot)

    emitQuad(t00, t01, t11, t10, [0, 1, 0], part)
    emitQuad(b01, b11, t11, t01, [fm.lx, 0, fm.lz], part)
    emitQuad(b10, b00, t00, t10, [-fm.lx, 0, -fm.lz], part)
    emitQuad(b11, b10, t10, t11, [fm.fx, 0, fm.fz], part)
    emitQuad(b00, b01, t01, t00, [-fm.fx, 0, -fm.fz], part)
  }

  /** Emit a slim 3-face lateral bar (top + front wall + back wall, 6 tris). */
  const emitCrossBar = (
    sCenter: number,
    halfS: number,
    a0: number,
    a1: number,
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    const loA = Math.min(a0, a1), hiA = Math.max(a0, a1)
    const loS = sCenter - halfS, hiS = sCenter + halfS
    const fm = frameOf(sCenter)
    const t00 = P(loS, loA, dyTop), t01 = P(loS, hiA, dyTop), t11 = P(hiS, hiA, dyTop), t10 = P(hiS, loA, dyTop)
    const b00 = P(loS, loA, dyBot), b01 = P(loS, hiA, dyBot), b11 = P(hiS, hiA, dyBot), b10 = P(hiS, loA, dyBot)

    emitQuad(t00, t01, t11, t10, [0, 1, 0], part)
    emitQuad(b11, b10, t10, t11, [fm.fx, 0, fm.fz], part)
    emitQuad(b00, b01, t01, t00, [-fm.fx, 0, -fm.fz], part)
  }

  const railBotDy = Math.min(bedRelY + 0.01, -0.14)

  // 1. Two tapered switch blades (36 tris)
  const bladeSs = [0, bladeLenM * 0.33, bladeLenM * 0.67, bladeLenM]
  const bladeHalfW = [0.014, 0.022, 0.030, 0.034]
  const closedCenters = bladeSs.map((_, i) => {
    const t = i / 3
    return bs * (hg - 0.044 * (1 - t) - 0.012 * t)
  })
  emitRailBeam(bladeSs, closedCenters, bladeHalfW, railBotDy, -0.002, 'blade')

  const openCenters = bladeSs.map((s, i) => {
    const t = i / 3
    const openToe = -bs * (hg - 0.115)
    const target = bs * (offsetAt(s) - hg)
    return openToe * (1 - t) + target * t
  })
  emitRailBeam(bladeSs, openCenters, bladeHalfW, railBotDy, -0.002, 'blade')

  // 2. Stretcher bars & drive rod between blades and point machine (18 tris)
  const rodBotDy = bedRelY + 0.01
  const rodTopDy = bedRelY + 0.062
  emitCrossBar(0.55, 0.045, -bs * (hg - 0.08), bs * (hg - 0.04), rodBotDy, rodTopDy, 'rod')
  emitCrossBar(1.95, 0.045, -bs * (hg - 0.08), bs * (hg - 0.04), rodBotDy, rodTopDy, 'rod')
  const ms = site.machineSide ?? bs
  if (ms) emitCrossBar(0.70, 0.04, ms * (hg - 0.04), ms * (hg + 0.96), rodBotDy, rodTopDy + 0.008, 'rod')

  // 3. Precision V-frog (common crossing) + recessed steel baseplate + flared wing rails (38 tris)
  const sf = frogDistM
  const fS0 = sf - 0.10
  const fS1 = sf + 1.85
  const frogSpan = clamp(offsetAt(fS1) - offsetAt(sf) + 0.04, 0.16, 0.28)
  const frogTopDy = 0.003
  const frogBotDy = railBotDy

  const hOuter = bs * (offsetAt(fS1) - hg + 0.032)
  const hInner = bs * (hg - 0.032)
  const hLo = Math.min(hOuter, hInner), hHi = Math.max(hOuter, hInner)
  const nLo = Math.min(bs * (hg + 0.018), bs * (hg - 0.018)), nHi = Math.max(bs * (hg + 0.018), bs * (hg - 0.018))
  const ft00 = P(fS0, nLo, frogTopDy), ft01 = P(fS0, nHi, frogTopDy)
  const ft11 = P(fS1, hHi, frogTopDy), ft10 = P(fS1, hLo, frogTopDy)
  const fb00 = P(fS0, nLo, frogBotDy), fb01 = P(fS0, nHi, frogBotDy)
  const fb11 = P(fS1, hHi, frogBotDy), fb10 = P(fS1, hLo, frogBotDy)
  const fFrog = frameOf(fS1)
  emitQuad(ft00, ft01, ft11, ft10, [0, 1, 0], 'frog')
  const fwlx = ft11[0] - ft01[0], fwlz = ft11[2] - ft01[2], fwll = Math.hypot(fwlx, fwlz) || 1
  emitQuad(fb01, fb11, ft11, ft01, [fwlz / fwll, 0, -fwlx / fwll], 'frog')
  const fwrx = ft10[0] - ft00[0], fwrz = ft10[2] - ft00[2], fwrl = Math.hypot(fwrx, fwrz) || 1
  emitQuad(fb10, fb00, ft00, ft10, [-fwrz / fwrl, 0, fwrx / fwrl], 'frog')
  emitQuad(fb11, fb10, ft10, ft11, [fFrog.fx, 0, fFrog.fz], 'frog')

  // Steel baseplate that follows the V on the sleepers (top + 2 long sides = 6 tris)
  const plate = (s: number): [number, number] => [bs * (hg - 0.1), bs * (Math.max(hg, offsetAt(s) - hg) + 0.1)]
  const pS0 = sf - 0.5, pS1 = fS1 + 0.05
  const [p0, p1] = [plate(pS0), plate(pS1)].map(([a, b]) => [Math.min(a, b), Math.max(a, b)])
  const fBp = frameOf(sf + 0.6)
  const plateTop = bedRelY + 0.012, plateBot = bedRelY - 0.015
  const bpt00 = P(pS0, p0[0], plateTop), bpt01 = P(pS0, p0[1], plateTop), bpt11 = P(pS1, p1[1], plateTop), bpt10 = P(pS1, p1[0], plateTop)
  const bpb00 = P(pS0, p0[0], plateBot), bpb01 = P(pS0, p0[1], plateBot), bpb11 = P(pS1, p1[1], plateBot), bpb10 = P(pS1, p1[0], plateBot)
  emitQuad(bpt00, bpt01, bpt11, bpt10, [0, 1, 0], 'plate')
  emitQuad(bpb01, bpb11, bpt11, bpt01, [fBp.lx, 0, fBp.lz], 'plate')
  emitQuad(bpb10, bpb00, bpt00, bpt10, [-fBp.lx, 0, -fBp.lz], 'plate')

  // Two slim flared wing rails flanking the V-frog throat (24 tris)
  const wingSs = [sf - 1.35, sf - 0.10, sf + 0.85]
  const wingW = [0.028, 0.028, 0.028]
  const wingInner = [bs * (hg - 0.085), bs * (hg - 0.085), bs * (hg - 0.175)]
  const wingOuter = [bs * (offsetAt(wingSs[0]) - hg + 0.085), bs * (hg + 0.085), bs * (hg + frogSpan * 0.55 + 0.13)]
  emitRailBeam(wingSs, wingInner, wingW, railBotDy, 0.004, 'wing')
  emitRailBeam(wingSs, wingOuter, wingW, railBotDy, 0.004, 'wing')

  // 4. Two check rails (guard rails directly opposite the V-frog, raised +24 mm, 36 tris)
  const chkSs = [sf - 1.85, sf - 1.45, sf + 1.45, sf + 1.85]
  const chkW = [0.027, 0.027, 0.027, 0.027]
  const chkTopDy = 0.024
  // Opposite straight-side outer stock rail (-bs * hg)
  const chkStraight = [
    -bs * (hg - 0.175),
    -bs * (hg - 0.105),
    -bs * (hg - 0.105),
    -bs * (hg - 0.175)
  ]
  emitRailBeam(chkSs, chkStraight, chkW, railBotDy, chkTopDy, 'check')

  // Opposite diverging-side outer stock rail (bs * (d(s) + hg))
  const chkDiv = [
    bs * (offsetAt(chkSs[0]) + hg - 0.175),
    bs * (offsetAt(chkSs[1]) + hg - 0.105),
    bs * (offsetAt(chkSs[2]) + hg - 0.105),
    bs * (offsetAt(chkSs[3]) + hg - 0.175)
  ]
  emitRailBeam(chkSs, chkDiv, chkW, railBotDy, chkTopDy, 'check')

  // 5. Trackside point-machine box (Weichenantrieb) + motor cap lid + rodding trunk (30 tris)
  if (!ms) return tris
  const boxCenterA = ms * (hg + 1.15)
  const boxBotDy = bedRelY - 0.06
  const boxTopDy = 0.04
  emitBox(0.25, 1.15, boxCenterA - 0.24, boxCenterA + 0.24, boxBotDy, boxTopDy, 'box')
  emitBox(0.43, 0.97, boxCenterA - 0.16, boxCenterA + 0.16, boxTopDy, boxTopDy + 0.055, 'box-lid')
  emitBox(0.60, 0.80, ms * (hg + 0.10), ms * (hg + 0.94), bedRelY - 0.03, -0.025, 'box')

  return tris
}
