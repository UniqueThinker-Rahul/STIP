const IPRF_CRITERIA_WEIGHTS = [
  ['deliveredResults', 0.30],
  ['behaviors', 0.20],
  ['safeWorking', 0.20],
  ['jobCompetence', 0.10],
  ['dependability', 0.10],
  ['adaptability', 0.10],
];

/**
 * Computes the exact weighted IPRF total (Σ rating × weight) from appraisal.scores.
 * Falls back to calculatedResults.finalIprfScore only when criterion ratings are absent.
 */
export function getRawIprfScore(appraisal) {
  if (!appraisal) return null;

  const scores = appraisal.scores;
  let hasRating = false;
  let total = 0;

  if (scores && typeof scores === 'object') {
    for (const [key, defaultWt] of IPRF_CRITERIA_WEIGHTS) {
      const entry = scores[key];
      const rating = entry?.rating;
      if (rating !== undefined && rating !== null && Number.isFinite(Number(rating))) {
        hasRating = true;
        const wt = Number.isFinite(Number(entry?.weight)) ? Number(entry.weight) : defaultWt;
        total += Number(rating) * wt;
      }
    }
  }

  if (hasRating) {
    return Math.round((total + Number.EPSILON) * 1000) / 1000;
  }

  const fallback = appraisal.calculatedResults?.finalIprfScore;
  if (fallback !== undefined && fallback !== null && Number.isFinite(Number(fallback))) {
    return Number(fallback);
  }

  return null;
}
