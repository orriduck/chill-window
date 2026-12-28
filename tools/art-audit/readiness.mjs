// Validate native, per-submitted-frame evidence; a summary ready flag never overrides contradictions.
export function readinessProblems(frame) {
  const issues = [], p = frame?.submitted?.worldReadyProof
  const check = (ok, name) => { if (!ok) issues.push(name) }
  if (!p || typeof p !== 'object') return ['world-proof-missing']
  const keys = a => Array.isArray(a) && a.length > 0 && a.every(Number.isInteger) && new Set(a).size === a.length
  const empty = a => Array.isArray(a) && a.length === 0
  issues.push(...townStateProblems(p.townStates, { referenceS: frame.motion?.s, sourceState: frame.sourceState, routeLeg: frame.routeLeg, branchD: frame.branchD }))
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

export function townStateProblems(states, context = {}) {
  if (!Array.isArray(states) || states.length !== 2) return ['town-proof-missing']
  const issues = [], keys = a => Array.isArray(a) && a.every(k => Number.isInteger(k) && k >= 0) && new Set(a).size === a.length
  const empty = a => Array.isArray(a) && a.length === 0
  for (const [slot, s] of states.entries()) {
    const fail = reason => issues.push(`town-slot-${slot}:${reason}`)
    if (!s || s.ready !== true || typeof s.active !== 'boolean') { fail('state-unready'); continue }
    if (![s.wantedKeys, s.actualKeys, s.missingKeys, s.pendingKeys].every(keys) || !Array.isArray(s.tiles)) { fail('collections-missing'); continue }
    if (!empty(s.missingKeys) || !empty(s.pendingKeys)) fail('missing-or-pending')
    if (s.active === false) {
      if (![s.wantedKeys, s.actualKeys, s.tiles].every(empty) || s.line !== null) fail('inactive-conflict')
      continue
    }
    if (!(typeof s.line === 'string' && s.line.length || s.line === null && anonymousTownIdentity(s, slot, context)) || !Number.isFinite(s.past) || s.tileM !== 3000 || s.showM !== 5000) { fail('active-location-missing'); continue }
    const here = Math.floor(s.past / s.tileM), reach = Math.ceil(s.showM / s.tileM), wanted = []
    for (let k = here - reach; k <= here + reach; k++) {
      const away = Math.max(0, k * s.tileM - s.past, s.past - (k + 1) * s.tileM)
      if (k >= 0 && away <= s.showM) wanted.push(k)
    }
    if (!wanted.length || wanted.length !== s.wantedKeys.length || !wanted.every(k => s.wantedKeys.includes(k)) || !wanted.every(k => s.actualKeys.includes(k))) fail('target-coverage')
    const tileKeys = s.tiles.map(t => t?.key)
    if (!keys(tileKeys) || tileKeys.length !== s.actualKeys.length || !s.actualKeys.every(k => tileKeys.includes(k))) fail('tile-coverage')
    if (!s.tiles.every(t => t && t.mounted === true && t.job === false && Number.isFinite(t.midS) && Number.isFinite(t.reveal) && t.reveal >= 0.999 && t.reveal <= 1)) fail('tile-not-ready')
  }
  return issues
}


// This descriptor validates the frozen Portland native provider, not a guessed station/heading.
function anonymousTownIdentity(s, slot, context) {
  const southS = 35692130, leadM = 8000 // BostonService.SOUTH_S and portland/towns.LEAD_M in the frozen source
  const p = s.identityProof, source = context.sourceState, sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
  if (!p || p.slot !== slot || p.layer !== ['line', 'fork'][slot] || p.identified !== true || p.linePointerMatchesExpected !== true) return false
  if (source?.readinessContract !== 'native-target-sets-v5-native-town-identity-and-targets' || !sha(source.toolSHA256) || !sha(source.selectedPlanSHA256) || !/^[a-f0-9]{40}$/.test(source.revision ?? '') || !/^[a-f0-9]{40}$/.test(source.tree ?? '') || !sha(source.workingDiffSha256) || !sha(source.packIndexSha256)) return false
  const a = p.actual, e = p.expected, own = p.ownLeg, r = p.route, leg = ['west', 'north'][slot]
  if (!a || !e || a.id !== null || e.id !== null || a.from !== 'boston-south' || e.from !== a.from || a.source !== 'src/world/boston/portland/towns.ts' || e.source !== a.source || e.knownNativeLine !== a.knownNativeLine) return false
  if (p.ownLegMode !== 'custom' || p.placeAtSource !== 'ownLeg.place(s)' || own?.leg !== leg || own.lineMatchesPlaceAt !== true || !Number.isFinite(own.past) || Math.abs(own.past - s.past) > 1e-6) return false
  if (!r || !['west', 'north'].includes(r.leg) || typeof r.nearFork !== 'boolean' || typeof r.atPortlandFork !== 'boolean' || typeof r.coast !== 'boolean' || !Number.isFinite(r.distance) || !Number.isFinite(r.forkS)) return false
  const expectedNative = r.atPortlandFork && leg === 'west' ? 'coast' : leg
  if (a.knownNativeLine !== expectedNative || r.leg !== leg && !r.nearFork) return false
  if (!Number.isFinite(context.referenceS) || Math.abs(context.referenceS - (southS - r.distance)) > 1e-6 || Math.abs(s.past - (context.referenceS - southS + leadM)) > 1e-6) return false
  if (!s.tiles.every(t => t && Number.isFinite(t.midS) && Math.abs(t.midS - (context.referenceS - s.past + (t.key + 0.5) * s.tileM)) <= 1e-6)) return false
  return (context.routeLeg === undefined || context.routeLeg === r.leg) && (context.branchD === undefined || context.branchD === null || Math.abs(context.branchD - r.distance) <= 1e-6)
}
