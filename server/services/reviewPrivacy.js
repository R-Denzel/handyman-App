// Reviews are private: nobody sees who rated them or what was written.
// People see only the average rating on a profile. Job payloads keep just
// whether each side has left a review, so the screens know what to ask for.
const REVIEW_FIELDS = [
  'customerRating', 'customerReview', 'ratedAt',
  'handymanRating', 'handymanReview', 'handymanRatedAt',
];

// An average is only shown once at least this many people have rated, so a
// single rating can't be traced back to one job.
export const MIN_RATINGS_TO_SHOW = 3;

/** Recursively blank average scores that rest on too few ratings. */
export function maskLowCounts(value) {
  if (Array.isArray(value)) return value.map(maskLowCounts);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const out = {};
  for (const [key, v] of Object.entries(value)) out[key] = maskLowCounts(v);
  if (typeof out.rating === 'number' && !(out.ratingCount >= MIN_RATINGS_TO_SHOW)) out.rating = null;
  if (typeof out.customerScore === 'number' && !(out.customerScoreCount >= MIN_RATINGS_TO_SHOW)) out.customerScore = null;
  return out;
}

function isJob(value) {
  return value && typeof value === 'object' && !Array.isArray(value) && 'status' in value && 'customerId' in value;
}

export function sanitizeJob(job) {
  if (!isJob(job)) return job;
  job = maskLowCounts(job);
  const clean = { ...job };
  clean.customerHasRated = job.customerRating != null;
  clean.handymanHasRated = job.handymanRating != null;
  for (const field of REVIEW_FIELDS) delete clean[field];
  return clean;
}

export function sanitizeJobs(body) {
  return maskLowCounts(Array.isArray(body) ? body.map(sanitizeJob) : sanitizeJob(body));
}

/** Express middleware: strip review details from every JSON response. */
export function hideReviews(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => json(sanitizeJobs(body));
  next();
}
