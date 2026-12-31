import { STEEL_HEAD_SIDE, STEEL_PAINTED, STEEL_PLATE, STEEL_RED, STEEL_WHITE } from '../world/trackSection'

/** Standard railway track gauge (m) and half-gauge (m). */
export const TURNOUT_GAUGE_M = 1.435
export const TURNOUT_HALF_GAUGE_M = TURNOUT_GAUGE_M * 0.5

export type TurnoutPartKind = 'blade' | 'frog' | 'plate' | 'wing' | 'check' | 'rod' | 'box' | 'box-lid' | 'timber' | 'red' | 'white'

/** `uv[0]` of a face for the rail material. Wheels polish blades, frog and wing rails, but no check rail. */
export function turnoutSteel(part: TurnoutPartKind, normalY: number): number {
  if (part === 'box' || part === 'box-lid') return STEEL_PAINTED
  if (part === 'plate' || part === 'rod' || part === 'timber') return STEEL_PLATE
  if (part === 'red') return STEEL_RED
  if (part === 'white') return STEEL_WHITE
  if (normalY < 0.5) return STEEL_HEAD_SIDE
  return part === 'check' ? STEEL_HEAD_SIDE : 0
}

/** How a switch is worked: by a machine or by a hand stand, and what keeps snow out of it. */
export interface SwitchGear { drive: 'machine' | 'stand'; heat?: 'electric' | 'gas' }

/**
 * Switches of the line have a machine. Side tracks in North America have a hand stand, and in the Alps a machine too.
 * Heating: electric rods in the Alps and on the electric corridor, a gas blower on the other main lines of North America.
 * Shares per place: docs/research/trackside-by-country.md.
 */
export function switchGear(country: string, wired: boolean, onLine: boolean): SwitchGear {
  if (country === 'USA' || country === 'Canada') return onLine ? { drive: 'machine', heat: wired ? 'electric' : 'gas' } : { drive: 'stand' }
  return { drive: 'machine', heat: country === 'Switzerland' || country === 'Austria' ? 'electric' : undefined }
}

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
  gear?: SwitchGear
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

/** Distance of the two rail centres where the solid nose of the frog ends. */
const NOSE_GAP_M = 0.09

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
 * Emit a low-poly turnout hardware assembly directly into the caller's rail/steel buffer:
 * - Tapered switch blades (closed through blade + open diverging blade)
 * - Stretcher bars + point-machine drive rod
 * - Precision V-frog (common crossing) + recessed steel baseplate + flared wing rails
 * - Two check rails (guard rails opposite the frog on both outer stock rails)
 * - Point machine on two bars, with a sloped cover, its drive and detection rods, and a cable cabinet
 *
 * Uses `site.frameAt(s)` when provided so blades, V-frog, wing rails, and check rails hug curved station throats
 * to millimetre precision with zero tangent drift. No face looks down.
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

  /** Emit a sheet-metal cover: four sloped sides and a smaller top (10 tris). */
  const emitCover = (s0: number, s1: number, a0: number, a1: number, dyBot: number, dyTop: number, inset: number) => {
    const fm = frameOf((s0 + s1) * 0.5), l = Math.hypot(dyTop - dyBot, inset), out = (dyTop - dyBot) / l, up = inset / l
    const corner = (s: number, a: number, top: boolean) => P(s + (top ? (s === s0 ? inset : -inset) : 0), a + (top ? (a === a0 ? inset : -inset) : 0), top ? dyTop : dyBot)
    const side = (from: [number, number], to: [number, number], x: number, z: number) =>
      emitQuad(corner(...from, false), corner(...to, false), corner(...to, true), corner(...from, true), [x * out, up, z * out], 'box-lid')
    emitQuad(corner(s0, a0, true), corner(s0, a1, true), corner(s1, a1, true), corner(s1, a0, true), [0, 1, 0], 'box-lid')
    side([s0, a1], [s1, a1], fm.lx, fm.lz)
    side([s1, a0], [s0, a0], -fm.lx, -fm.lz)
    side([s1, a1], [s1, a0], fm.fx, fm.fz)
    side([s0, a0], [s0, a1], -fm.fx, -fm.fz)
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
  // Solid only until the two rails stand free of each other.
  const fS1 = sf + clamp(NOSE_GAP_M / ((offsetAt(sf + 1.85) - offsetAt(sf)) / 1.85 || 1), 0.5, 2.6)
  const frogSpan = clamp(offsetAt(sf + 1.85) - offsetAt(sf) + 0.04, 0.16, 0.28)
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

  const heat = site.gear?.heat, side = ms || bs
  if (heat === 'electric') {
    for (const a of [-1, 1]) emitCrossBar(bladeLenM * 0.45, bladeLenM * 0.42, a * (hg - 0.082), a * (hg - 0.058), railBotDy, -0.118, 'rod')
    if (ms) for (const s of [1.62, 2.82]) emitCrossBar(s, 0.022, -ms * (hg - 0.08), ms * (hg + 1.02), bedRelY - 0.02, bedRelY + 0.024, 'rod')
  }
  if (site.gear?.drive === 'stand') {
    // Low yard stand on two long ties: a cast base, the lever laid down along the track, and a small target on its mast.
    const c = side * (hg + 1.15), top = bedRelY + 0.03
    for (const s of [0.45, 0.95]) emitBox(s - 0.115, s + 0.115, side * (hg + 0.5), side * (hg + 1.5), bedRelY - 0.1, bedRelY, 'timber')
    emitBox(0.36, 1.04, c - 0.16, c + 0.16, bedRelY - 0.02, top, 'rod')
    emitBox(0.58, 0.82, c - 0.12, c + 0.12, top, top + 0.3, 'rod')
    emitBox(0.8, 1.7, c - 0.02, c + 0.02, top + 0.1, top + 0.145, 'white')
    emitBox(0.683, 0.717, c - 0.017, c + 0.017, top + 0.3, top + 0.86, 'rod')
    emitBox(0.69, 0.71, c - 0.15, c + 0.15, top + 0.62, top + 0.84, 'red')
    emitBox(0.59, 0.81, c - 0.009, c + 0.009, top + 0.42, top + 0.6, 'white')
    return tris
  }

  // 5. Point machine, low beside the sleeper ends, with a cable cabinet behind it
  if (!ms) return tris
  if (heat === 'gas') {
    // Hot air blower with its duct between the ties, under both rails.
    const c = ms * (hg + 1.35)
    emitBox(-3.1, -2, c - 0.36, c + 0.36, bedRelY - 0.2, 0.72, 'box')
    emitCover(-3.16, -1.94, c - 0.42, c + 0.42, 0.72, 0.82, 0.1)
    emitBox(-2.72, -2.56, c - 0.08, c + 0.08, 0.8, 1.12, 'box')
    emitBox(-2.02, -0.1, c - 0.13, c + 0.13, bedRelY - 0.1, bedRelY + 0.16, 'box')
    emitCrossBar(-0.22, 0.11, -ms * (hg + 0.25), ms * (hg + 1.35), bedRelY - 0.06, bedRelY + 0.035, 'box')
  }
  if (heat === 'electric') {
    const c = ms * (hg + 1.15)
    emitBox(2.62, 3.02, c - 0.14, c + 0.14, bedRelY - 0.1, 0.12, 'box')
    emitCover(2.59, 3.05, c - 0.17, c + 0.17, 0.12, 0.16, 0.05)
  }
  const boxCenterA = ms * (hg + 1.15), boxBotDy = bedRelY - 0.02, boxTopDy = 0.0
  for (const s of [0.34, 1.06]) emitBox(s - 0.045, s + 0.045, ms * (hg + 0.1), ms * (hg + 1.42), bedRelY - 0.03, bedRelY + 0.02, 'rod')
  emitBox(0.25, 1.15, boxCenterA - 0.22, boxCenterA + 0.22, boxBotDy, boxTopDy, 'box')
  emitCover(0.22, 1.18, boxCenterA - 0.25, boxCenterA + 0.25, boxTopDy, boxTopDy + 0.075, 0.07)
  emitCrossBar(0.92, 0.018, ms * (hg - 0.04), ms * (hg + 0.94), bedRelY + 0.05, bedRelY + 0.085, 'rod')
  emitBox(1.95, 2.3, boxCenterA - 0.13, boxCenterA + 0.13, bedRelY - 0.12, 0.42, 'box')
  emitCover(1.92, 2.33, boxCenterA - 0.17, boxCenterA + 0.17, 0.42, 0.47, 0.06)

  return tris
}
