// Reviews are private: nobody sees who rated them or what was written.
// People see only the average rating on a profile. Job payloads keep just
// whether each side has left a review, so the screens know what to ask for.
const REVIEW_FIELDS = [
  'customerRating', 'customerReview', 'ratedAt',
  'handymanRating', 'handymanReview', 'handymanRatedAt',
];

function isJob(value) {
  return value && typeof value === 'object' && !Array.isArray(value) && 'status' in value && 'customerId' in value;
}

export function sanitizeJob(job) {
  if (!isJob(job)) return job;
  const clean = { ...job };
  clean.customerHasRated = job.customerRating != null;
  clean.handymanHasRated = job.handymanRating != null;
  for (const field of REVIEW_FIELDS) delete clean[field];
  return clean;
}

export function sanitizeJobs(body) {
  return Array.isArray(body) ? body.map(sanitizeJob) : sanitizeJob(body);
}

/** Express middleware: strip review details from every JSON response. */
export function hideReviews(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => json(sanitizeJobs(body));
  next();
}
