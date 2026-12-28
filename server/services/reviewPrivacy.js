// Reviews are private: nobody sees who rated them or what was written.
// People see only the average rating on a profile. Job payloads keep just
// whether each side has left a review, so the screens know what to ask for.
//
// Contact details and the exact job location are limited here too, for every
// response: phone numbers only while a job is accepted or under way, emails
// never, and the exact place only for the customer and the handyman who accepted.
import { approximateLocation } from './locationService.js';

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

function hideContact(person, phoneVisible) {
  if (!person || typeof person !== 'object') return person;
  const { email, phone, ...rest } = person;
  return phoneVisible ? { ...rest, phone } : rest;
}

/** A job as `viewerId` may see it. Without a viewer, the exact place is hidden. */
export function sanitizeJob(job, viewerId) {
  if (!isJob(job)) return job;
  job = maskLowCounts(job);
  const clean = { ...job };
  clean.customerHasRated = job.customerRating != null;
  clean.handymanHasRated = job.handymanRating != null;
  for (const field of REVIEW_FIELDS) delete clean[field];

  const phoneVisible = ['ACCEPTED', 'IN_PROGRESS'].includes(job.status);
  if ('customer' in clean) clean.customer = hideContact(clean.customer, phoneVisible);
  if ('handyman' in clean) clean.handyman = hideContact(clean.handyman, phoneVisible);

  const seesPlace = Boolean(viewerId) &&
    (viewerId === job.customerId || (viewerId === job.handymanId && job.status !== 'PENDING'));
  if (!seesPlace && Number.isFinite(job.latitude) && Number.isFinite(job.longitude)) {
    Object.assign(clean, approximateLocation(job.id, job.latitude, job.longitude), { address: '' });
  }
  return clean;
}

export function sanitizeJobs(body, viewerId) {
  return maskLowCounts(Array.isArray(body) ? body.map((job) => sanitizeJob(job, viewerId)) : sanitizeJob(body, viewerId));
}

/** Express middleware: apply the rules above to every JSON response. */
export function hideReviews(req, res, next) {
  // Some routers add this too; a second pass would undo the review flags and
  // blur the location twice.
  if (res.locals.hidesReviews) return next();
  res.locals.hidesReviews = true;
  const json = res.json.bind(res);
  res.json = (body) => json(sanitizeJobs(body, req.user?.id));
  next();
}
