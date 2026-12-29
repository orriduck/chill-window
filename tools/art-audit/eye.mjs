const finite = Number.isFinite
const vector = (v, n = 3) => Array.isArray(v) && v.length === n && v.every(finite)
const heightOK = h => finite(h) && h > 0 && h < 4
const nonempty = s => typeof s === 'string' && s.trim().length > 0
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0)
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const EPS = 1e-5 // metres, or unit-vector/quaternion numerical error

// Retain the actual inputs so report can revalidate, rather than trust old issues=[].
export function eyeEvidence(frame) {
  const keys = ['seatLabel', 'fov', 'eyeAboveRail', 'eyeAboveCarRail', 'pose', 'eyeWorld', 'carRailWorldPos', 'originOffset', 'tangent', 'carriage', 'seatIndex', 'seat']
  return { ...Object.fromEntries(keys.filter(k => Object.hasOwn(frame, k)).map(k => [k, frame[k]])), activeCarriage: frame.visual?.activeCarriage,
    submitted: { matrixWorld: frame.submitted?.matrixWorld, direction: frame.submitted?.direction } }
}

export function eyePoseProblems(frame) {
  const issues = [], check = (ok, code) => { if (!ok) issues.push(code) }
  check(nonempty(frame.seatLabel) && finite(frame.fov) && frame.fov > 0 && frame.fov < 100, 'eye-pose-missing')
  const native = ['pose', 'eyeWorld', 'carRailWorldPos', 'originOffset', 'eyeAboveCarRail'].some(k => Object.hasOwn(frame, k)) || frame.submitted?.matrixWorld !== undefined
  if (!native) {
    // Historical reference height can prove only the historical (<4 m) rule.
    check(heightOK(frame.eyeAboveRail), 'eye-pose-missing')
    return issues
  }
  if (Object.hasOwn(frame, 'eyeAboveRail')) check(finite(frame.eyeAboveRail), 'eye-reference-invalid')
  const p = frame.pose, m = frame.submitted?.matrixWorld, eye = frame.eyeWorld, rail = frame.carRailWorldPos, origin = frame.originOffset, tangent = frame.tangent
  const complete = Array.isArray(p) && p.length >= 7 && p.every(finite) && vector(m, 16) && [eye, rail, origin, tangent].every(v => vector(v))
    && nonempty(frame.carriage) && Number.isInteger(frame.seatIndex) && frame.seatIndex >= 0
  check(complete, 'eye-proof-incomplete')
  if (!complete) return issues // A partial/invalid new proof cannot fall back to reference height.
  const basis = [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)]
  const cross = [basis[0][1] * basis[1][2] - basis[0][2] * basis[1][1], basis[0][2] * basis[1][0] - basis[0][0] * basis[1][2], basis[0][0] * basis[1][1] - basis[0][1] * basis[1][0]]
  const matrixOK = basis.every(v => Math.abs(dot(v, v) - 1) < EPS) && Math.abs(dot(basis[0], basis[1])) < EPS
    && distance(cross, basis[2]) < EPS && [m[3], m[7], m[11]].every(v => Math.abs(v) < EPS) && Math.abs(m[15] - 1) < EPS
    && vector(frame.submitted.direction) && distance(basis[2].map(v => -v), frame.submitted.direction) < EPS
  check(matrixOK, 'eye-submitted-matrix-invalid')
  check(distance(eye, origin.map((v, i) => v + m[12 + i])) < EPS, 'eye-submitted-position-mismatch')
  check(heightOK(p[1]) && Math.abs(p[0]) < 2 && Math.abs(p[2]) < 20 && Math.abs(dot(p.slice(3, 7), p.slice(3, 7)) - 1) < EPS
    && (frame.activeCarriage === undefined || frame.activeCarriage === frame.carriage)
    && (frame.seat === undefined || frame.seat?.i === frame.seatIndex && frame.seat?.label === frame.seatLabel), 'eye-local-pose-invalid')
  const height = eye[1] - rail[1]
  check(heightOK(height), 'eye-car-height-invalid')
  if (Object.hasOwn(frame, 'eyeAboveCarRail')) check(finite(frame.eyeAboveCarRail) && Math.abs(frame.eyeAboveCarRail - height) < EPS, 'eye-car-height-mismatch')
  // Camera rotation * inverse(local camera rotation) gives the native carriage basis.
  const [qx, qy, qz, qw] = [-p[3], -p[4], -p[5], p[6]]
  const inCarWorld = v => {
    const uv = [qy * v[2] - qz * v[1], qz * v[0] - qx * v[2], qx * v[1] - qy * v[0]]
    const uuv = [qy * uv[2] - qz * uv[1], qz * uv[0] - qx * uv[2], qx * uv[1] - qy * uv[0]]
    const local = v.map((n, i) => n + 2 * (qw * uv[i] + uuv[i]))
    return [0, 1, 2].map(i => basis.reduce((n, axis, j) => n + axis[i] * local[j], 0))
  }
  const offset = inCarWorld(p.slice(0, 3)), carOrigin = eye.map((v, i) => v - offset[i])
  // Native car origin is the bogie chord midpoint, not the spline sample at carRailS.
  // Allow 20 cm spatial / 5 cm vertical chord & suspension difference, not metres of raised eye.
  check(distance(carOrigin, rail) < 0.2 && Math.abs(carOrigin[1] - rail[1]) < 0.05, 'eye-rail-point-mismatch')
  check(inCarWorld([0, 1, 0])[1] > 0.95 && Math.hypot(...tangent) > 0.5
    && Math.abs(dot(inCarWorld([0, 0, 1]), tangent) / Math.hypot(...tangent)) > 0.99, 'eye-car-orientation-mismatch')
  return issues
}
