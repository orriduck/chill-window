/** Apply a deck-height change over the actual polyline run. The source may
 * run in either lateral direction, and curved ramps need both coordinates. */
export function retargetDeckProfile(points, lo, hi, mid, heightUnitM, targetM) {
  const run = [0]
  for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const deltaM = targetM - points[mid][2] * heightUnitM
  return points.map(([past, lat, height], i) => {
    const weight = i < lo ? (run[i] - run[0]) / Math.max(1e-9, run[lo] - run[0]) : i > hi ? (run.at(-1) - run[i]) / Math.max(1e-9, run.at(-1) - run[hi]) : 1
    return [past, lat, Math.round((height * heightUnitM + deltaM * weight) / heightUnitM)]
  })
}
