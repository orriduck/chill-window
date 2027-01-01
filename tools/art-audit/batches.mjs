import { digest } from './audit.mjs'

const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const assert = (ok, message) => { if (!ok) throw new Error(message) }
const identity = state => [state.revision, state.tree, state.workingDiffSha256]

// Opt-in bridge between exactly two content fingerprints; ordinary import stays strict.
export function mergeCaptureSets(plan, sets, indexProof, byteProof) {
  assert(sets.length === 2, 'Merge requires exactly two fingerprint-isolated capture sets')
  assert(indexProof.revision === plan.revision && byteProof.revision === plan.revision, 'Comparison proof revision mismatch')
  assert(sha(indexProof.oldIndexSHA256) && sha(indexProof.newIndexSHA256) && indexProof.oldIndexSHA256 !== indexProof.newIndexSHA256, 'Expected distinct full index hashes')
  assert(indexProof.filesCompared > 0 && indexProof.filesCompared === byteProof.filesPerVersion && byteProof.totalBytesRead > 0 && byteProof.invalidIndexEntries?.length === 0, 'Incomplete byte comparison proof')
  assert(Array.isArray(indexProof.changed) && Array.isArray(byteProof.actualDifferences) && indexProof.changed.length === byteProof.actualDifferences.length, 'Index/byte comparison disagree')
  assert(new Set(indexProof.changed.map(d => `${d.id}/${d.kind}`)).size === indexProof.changed.length && new Set(byteProof.actualDifferences.map(d => `${d.id}/${d.k}`)).size === byteProof.actualDifferences.length, 'Duplicate comparison entries')
  for (const d of byteProof.actualDifferences) {
    const indexed = indexProof.changed.find(c => c.id === d.id && c.kind === d.k)
    assert(d.k === 'scene' && sha(d.oldSHA256) && sha(d.newSHA256) && d.oldSHA256 !== d.newSHA256 && indexed && d.oldSHA256.startsWith(indexed.old) && d.newSHA256.startsWith(indexed.new), 'Only fully evidenced scene-only differences can be bridged')
  }
  const old = sets.find(s => s.sourceState?.packIndexSha256 === indexProof.oldIndexSHA256)
  const fresh = sets.find(s => s.sourceState?.packIndexSha256 === indexProof.newIndexSHA256)
  assert(old && fresh && digest(identity(old.sourceState)) === digest(identity(fresh.sourceState)), 'Unknown source or changed code/tree/diff cannot be bridged')
  for (const set of sets) {
    assert(set.planDigest === digest(plan) && set.revision === plan.revision, 'Capture plan/revision mismatch')
    assert(set.captures.every(c => digest(identity(c.sourceState)) === digest(identity(set.sourceState)) && c.sourceState.packIndexSha256 === set.sourceState.packIndexSha256), 'Capture set mixes content fingerprints')
  }
  const changed = new Set(byteProof.actualDifferences.map(d => d.id)), captures = new Map()
  for (const set of [old, fresh]) for (const input of set.captures) {
    const c = structuredClone(input)
    if (set === old) {
      if (!Array.isArray(c.usedPackIds) || !c.usedPackIds.every(id => typeof id === 'string' && id.length > 0)) c.issues.push('unknown-asset-use')
      else if (c.usedPackIds.some(id => changed.has(id))) c.issues.push('incompatible-asset-use')
    }
    const key = `${c.sampleId}/${c.side}`, previous = captures.get(key)
    if (!previous || previous.issues.length || !c.issues.length) captures.set(key, c)
  }
  const byImage = new Map()
  for (const c of captures.values()) if (!c.issues.length) { const poses = byImage.get(c.imageSha256) ?? new Set(); poses.add(c.poseKey); byImage.set(c.imageSha256, poses) }
  for (const c of captures.values()) if (byImage.get(c.imageSha256)?.size > 1) c.issues.push('duplicate-image')
  return { schemaVersion: 1, revision: plan.revision, planDigest: digest(plan), sourceState: fresh.sourceState, captures: [...captures.values()],
    rejected: sets.flatMap(s => s.rejected), invalidations: sets.flatMap(s => s.invalidations),
    compatibility: { indexProofDigest: digest(indexProof), byteProofDigest: digest(byteProof), indexProof, byteProof, scope: 'Same code/tree/diff; scene packs only; old frames excluded when a changed scene kit was active or usage is unknown.' } }
}
