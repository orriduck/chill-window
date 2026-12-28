// Validate native, per-submitted-frame evidence; a summary ready flag never overrides contradictions.
export function readinessProblems(frame) {
  const issues = [], p = frame?.submitted?.worldReadyProof
  const check = (ok, name) => { if (!ok) issues.push(name) }
  if (!p || typeof p !== 'object') return ['world-proof-missing']
  const keys = a => Array.isArray(a) && a.length > 0 && a.every(Number.isInteger) && new Set(a).size === a.length
  const empty = a => Array.isArray(a) && a.length === 0
  check(p.ready === true, 'world-explicitly-unready')
  check(keys(p.expectedChunkKeys) && keys(p.actualChunkKeys) && p.expectedChunkKeys.every(k => p.actualChunkKeys.includes(k)) && p.expectedChunkKeys.includes(p.centerChunk), 'world-target-coverage')
  check(Number.isFinite(frame.motion?.s) && Math.abs(frame.motion.s - p.referenceS) <= 0.001 && Number.isFinite(p.referenceS) && Number.isFinite(p.chunkLengthM) && p.chunkLengthM > 0 && Math.floor(p.referenceS / p.chunkLengthM) === p.centerChunk && p.windowHeading === frame.heading && p.motionHeading === frame.heading, 'world-target-location')
  for (const name of ['missingChunkKeys', 'unmountedChunkKeys', 'pendingChunkKeys', 'forestMissingKeys', 'trackMissingKeys']) check(empty(p[name]), `world-${name}`)
  check(keys(p.forestTargetKeys) && p.forestCenter === p.centerChunk, 'world-forest-targets')
  check(Array.isArray(p.trackWantedKeys) && p.trackWantedKeys.length > 0 && p.trackWantedKeys.every(k => typeof k === 'string' && k.length > 0) && new Set(p.trackWantedKeys).size === p.trackWantedKeys.length, 'world-track-targets')
  check(p.forestPending === 0 && p.forestNeedsRepack === false && p.trackWork === false && p.trackSleepersStale === false && p.compilesPending === 0 && p.stationManagerSettled === true && p.corridorStage === 0, 'world-native-work-pending')
  const registered = p.realTrackVersion !== undefined || p.registeredRealTrackVersion !== undefined
  check(registered ? Number.isInteger(p.realTrackVersion) && Number.isInteger(p.registeredRealTrackVersion) && p.realTrackVersion === p.registeredRealTrackVersion : p.versions?.nearTrack === true, 'world-real-track-version')
  check(['terrain', 'forestBuiltUp', 'forestHouses'].every(k => p.versions?.[k] === true) && Object.entries(p.versions ?? {}).every(([k, v]) => registered && k === 'nearTrack' || v === true), 'world-version-mismatch')
  const mounted = p.forestStaleMountedKeys, unloaded = p.forestStaleUnloadedKeys, fresh = p.forestFreshRebuiltTaggedKeys ?? []
  if (mounted !== undefined || unloaded !== undefined || p.forestFreshRebuiltTaggedKeys !== undefined) {
    const lists = [mounted, unloaded, fresh].every(a => Array.isArray(a) && a.every(Number.isInteger) && new Set(a).size === a.length)
    check(lists && Number.isInteger(p.forestStale) && p.forestStale >= 0 && new Set([...mounted ?? [], ...unloaded ?? [], ...fresh]).size === p.forestStale, 'world-stale-accounting')
    check(lists && !fresh.some(k => mounted.includes(k) || unloaded.includes(k)), 'world-stale-classification-conflict')
    check(lists && Array.isArray(p.forestTargetKeys) && ![...mounted, ...unloaded].some(k => p.forestTargetKeys.includes(k)), 'world-visible-forest-stale')
  } else check(p.forestStale === 0, 'world-stale-scope-unknown')
  const hud = frame.hudAfterScreenshot, text = v => String(v ?? '').replace(/\s+/g, ' ').trim()
  check(hud && typeof hud.text === 'string' && hud.text.length > 0 && text(hud.text) === text(frame.readout) && typeof hud.station === 'string' && hud.station.length > 0 && Number.isFinite(hud.distanceM) && hud.distanceM >= 0, 'post-screenshot-hud-missing-or-inconsistent')
  return issues
}
