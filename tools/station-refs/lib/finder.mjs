import { verifyPass1 } from '../verifyPass1.mjs'

/** Scan once without range limits; only the displayed/diffed rows may be sliced. */
export async function inspectLeg({ leg, inspect, fromKm = 0, toKm = Infinity }) {
  const fullRows = await inspect()
  const checks = await verifyPass1({ leg, strict: true, suspectsRows: fullRows })
  return { checks, fullRows, rows: fullRows.filter((r) => r.km >= fromKm && r.km <= toKm) }
}
