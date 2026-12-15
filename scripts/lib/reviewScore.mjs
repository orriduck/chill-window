export const MIN_REVIEW_ACCURACY = 0.8
export const CONFUSABLE_REGION = 'alps'
export const NOT_SURE = 'not-sure'

/**
 * Scores a blind region review. `key` maps image id to its true region, `answers` maps image id to the
 * picked region. Only images of `targets` count toward accuracy; any target read as alps, or alps read
 * as a target, is a confusion.
 */
export function scoreReview(key, answers, targets) {
  const perRegion = {}
  const confusions = []
  const missing = []
  let targetTotal = 0
  let targetCorrect = 0
  let allCorrect = 0
  const ids = Object.keys(key)
  for (const id of ids) {
    const truth = key[id]
    const pick = answers[id]
    if (!pick) missing.push(id)
    const ok = pick === truth
    if (ok) allCorrect++
    const row = (perRegion[truth] ??= { total: 0, correct: 0 })
    row.total++
    if (ok) row.correct++
    if (targets.includes(truth)) {
      targetTotal++
      if (ok) targetCorrect++
      if (pick === CONFUSABLE_REGION && truth !== CONFUSABLE_REGION) confusions.push({ id, truth, pick })
    }
    if (truth === CONFUSABLE_REGION && targets.includes(pick) && pick !== CONFUSABLE_REGION) {
      confusions.push({ id, truth, pick })
    }
  }
  const accuracy = targetTotal ? targetCorrect / targetTotal : 0
  return {
    images: ids.length,
    answered: ids.length - missing.length,
    missing,
    targetImages: targetTotal,
    targetCorrect,
    accuracy: Math.round(accuracy * 1000) / 1000,
    overallAccuracy: ids.length ? Math.round((allCorrect / ids.length) * 1000) / 1000 : 0,
    perRegion,
    confusions,
    passed: missing.length === 0 && targetTotal > 0 && accuracy >= MIN_REVIEW_ACCURACY && confusions.length === 0
  }
}
