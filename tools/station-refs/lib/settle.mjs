// The game integrates the curvature table of a leg in one go, so each small error of the table moves everything after
// it. This step runs the game's own spline over the table, measures how far it lies from the traced track, and
// corrects the curvature until the two agree.
import { ROOT } from './paths.mjs'

const STEP_M = 8
/** Before this the game keeps its straight platform and the crossover of a terminus. */
const START_M = { through: 400, reversing: 760 }
const ROUNDS = 6
/** Wavelengths well below this stay out of the correction, so corners of the map polyline do not shake the train. */
const SMOOTH_M = 45
const SCALE = 1e6

function offLine(line, x, y, from) {
  let best = { d: Infinity, off: 0, i: from }
  for (let i = Math.max(1, from - 40); i < Math.min(line.length, from + 80); i++) {
    const [x0, y0] = line[i - 1]
    const dx = line[i][0] - x0
    const dy = line[i][1] - y0
    const n = dx * dx + dy * dy
    if (!n) continue
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / n))
    const ex = x - x0 - t * dx
    const ey = y - y0 - t * dy
    const d = Math.hypot(ex, ey)
    if (d < best.d) best = { d, off: -Math.sign(dx * ey - dy * ex) * d, i }
  }
  return best
}

/** Smooth displacement closest to `error` where `weight` is set: penalised third differences, banded Cholesky. */
function smoothDisplacement(error, weight) {
  const n = error.length
  const lambda = (SMOOTH_M / STEP_M) ** 6
  const band = Array.from({ length: 4 }, () => new Float64Array(n))
  for (let i = 0; i < n; i++) band[0][i] = weight[i] + 1e-9
  const c = [-1, 3, -3, 1]
  for (let i = 0; i + 3 < n; i++) for (let a = 0; a < 4; a++) for (let b = 0; b <= a; b++) band[a - b][i + a] += lambda * c[a] * c[b]
  const x = Float64Array.from(error, (e, i) => e * weight[i])
  for (let i = 0; i < n; i++) {
    for (let q = Math.min(3, i); q >= 0; q--) {
      let v = band[q][i]
      for (let r = q + 1; r <= Math.min(3, i); r++) v -= band[r][i] * band[r - q][i - q]
      band[q][i] = q ? v / band[0][i - q] : Math.sqrt(v)
    }
    for (let r = 1; r <= Math.min(3, i); r++) x[i] -= band[r][i] * x[i - r]
    x[i] /= band[0][i]
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let r = 1; r <= 3 && i + r < n; r++) x[i] -= band[r][i + r] * x[i + r]
    x[i] /= band[0][i]
  }
  return x
}

/** Rounds to whole table units and carries the rest on, so neither the heading nor the position drifts. */
function roundTable(kappa) {
  let heading = 0
  let shift = 0
  return kappa.map((k) => {
    const q = Math.round(k - heading - shift * 0.1)
    heading += q - k
    shift += heading
    return q
  })
}

export async function openSettle() {
  const { createServer } = await import('vite')
  const server = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
  const load = (name) => server.ssrLoadModule(`/src/world/${name}.ts`)
  const [net, splineMod, trackMod, terminus] = await Promise.all(['GlobalRailNetwork', 'WorldSpline', 'realTrack', 'terminus'].map(load))
  return { settle: (...args) => settle({ net, splineMod, trackMod, terminus }, ...args), close: () => server.close() }
}

/** Corrects both `kappa` tables of a built line in place. `paths` holds the full traced points of each leg. */
function settle({ net, splineMod, trackMod, terminus }, line, paths, maxCurvature) {
  const index = net.getStationIndexById(line.id)
  const stop = net.getStationStopS(index)
  const fold = terminus.terminusFoldForStop(index, stop)
  const report = {}
  for (const leg of ['inbound', 'outbound']) {
    const reversing = leg === 'outbound' && Boolean(fold)
    if (reversing && !line.terminus) continue
    const from = reversing ? fold.foldS : stop
    const sign = leg === 'inbound' ? -1 : 1
    const startM = fold ? START_M.reversing : START_M.through
    let kappa = [...line[leg].kappa]
    const n = kappa.length + 1
    const errors = () => {
      trackMod.setRealTrackLine(line.id, null)
      const table = (l) => Int16Array.from(l === leg ? roundTable(kappa) : line[l].kappa)
      trackMod.setRealTrackLine(line.id, { terminus: line.terminus, inbound: table('inbound'), outbound: table('outbound') })
      const spline = new splineMod.WorldSpline(stop)
      const o = spline.sampleLocal(stop)
      const len = Math.hypot(o.tangent.x, o.tangent.z)
      let at = 0
      return Array.from({ length: n }, (_, i) => {
        const p = spline.sampleLocal(from + sign * i * STEP_M).worldPos
        const dx = p.x - o.worldPos.x
        const dz = p.z - o.worldPos.z
        const hit = offLine(paths[leg], (dx * o.tangent.x + dz * o.tangent.z) / len, dx * o.flatLeft.x + dz * o.flatLeft.z, at || paths[leg].length >> 1)
        at = hit.i
        return hit.off
      })
    }
    const weight = Array.from({ length: n }, (_, i) => (i * STEP_M < startM ? 0 : (i + 3) * STEP_M > (n - 1) * STEP_M - 400 ? 0 : 1))
    const held = Math.ceil((reversing ? terminus.TERMINUS_STUB_M : startM - 60) / STEP_M) + 1
    for (let i = 0; i < held; i++) weight[i] = 1e7
    const worst = (e) => Math.max(...e.map((v, i) => (weight[i] === 1 && i * STEP_M > startM + 200 ? Math.abs(v) : 0)))
    let error = errors()
    const before = worst(error)
    let bestKappa = [...kappa]
    let bestWorst = before
    for (let round = 0; round < ROUNDS; round++) {
      const shift = smoothDisplacement(error.map((e, i) => (i < held ? 0 : e)), weight)
      const bend = Array.from({ length: n }, (_, i) => (i && i < n - 1 ? ((shift[i + 1] - 2 * shift[i] + shift[i - 1]) / STEP_M ** 2) * SCALE : 0))
      kappa = kappa.map((k, i) => Math.max(-maxCurvature * SCALE, Math.min(maxCurvature * SCALE, k + (bend[i] + bend[i + 1]) / 2)))
      error = errors()
      const w = worst(error)
      if (w < bestWorst) {
        bestWorst = w
        bestKappa = [...kappa]
      } else {
        break
      }
    }
    line[leg].kappa = roundTable(bestKappa)
    report[leg] = { beforeM: +before.toFixed(1), afterM: +bestWorst.toFixed(1) }
  }
  return report
}
