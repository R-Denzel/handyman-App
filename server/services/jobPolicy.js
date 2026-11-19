import { calculateDistance } from './locationService.js';

export const participant = (job, userId) => job.customerId === userId || job.handymanId === userId;
export const coordinatesValid = (latitude, longitude) =>
  typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
  typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;

export function eligible(job, user) {
  return user.role === 'HANDYMAN' && user.isAvailable && job.status === 'PENDING' && !job.handymanId &&
    user.serviceCategories.includes(job.category) && coordinatesValid(user.latitude, user.longitude) &&
    calculateDistance(user.latitude, user.longitude, job.latitude, job.longitude) <= 10;
}
