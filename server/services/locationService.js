/**
 * Calculate distance between two coordinates using Haversine formula
 * Returns distance in kilometers
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(degrees) {
  return (degrees * Math.PI) / 180;
}

// Ranking: a smoothed average rating (few reviews count less, so one 5-star
// review doesn't beat a long record), minus a small penalty for distance.
const PRIOR_RATING = 3.5;   // what a handyman with no reviews is assumed to be
const PRIOR_WEIGHT = 3;     // reviews' worth of that assumption
const DISTANCE_PENALTY = 0.08; // stars lost per km

export function smoothedRating(rating, count) {
  const n = count || 0;
  return ((rating || 0) * n + PRIOR_RATING * PRIOR_WEIGHT) / (n + PRIOR_WEIGHT);
}

function rankScore(h) {
  return smoothedRating(h.rating, h.ratingCount) - h.distance * DISTANCE_PENALTY;
}

/**
 * Find nearby handymen within radius (in km)
 */
export async function findNearbyHandymen(
  prisma,
  latitude,
  longitude,
  category,
  radiusKm = 10
) {
  // Get all available handymen with the required service category
  const handymen = await prisma.user.findMany({
    where: {
      role: 'HANDYMAN',
      isAvailable: true,
      deletedAt: null,
      // No category: any handyman who offers at least one service.
      serviceCategories: category ? { has: category } : { isEmpty: false },
      latitude: { not: null },
      longitude: { not: null },
    },
    select: {
      id: true,
      name: true,
      phone: true,
      avatar: true,
      bio: true,
      rating: true,
      ratingCount: true,
      totalJobs: true,
      latitude: true,
      longitude: true,
      address: true,
      serviceCategories: true,
    },
  });

  // Filter by distance
  const nearbyHandymen = handymen
    .map((handyman) => {
      const distance = calculateDistance(
        latitude,
        longitude,
        handyman.latitude,
        handyman.longitude
      );
      return { ...handyman, distance };
    })
    .filter((h) => h.distance <= radiusKm)
    .map((h) => ({ ...h, rankScore: rankScore(h) }))
    .sort((a, b) => b.rankScore - a.rankScore || a.distance - b.distance);

  return nearbyHandymen;
}



/**
 * Approximate a provider's position for public display.
 * Moves the point 300-600 m in a direction derived from the provider's id,
 * so it is stable between requests but never reveals the exact location.
 */
export function approximateLocation(id, latitude, longitude) {
  let hash = 0;
  for (const char of String(id)) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  const angle = ((hash % 360) * Math.PI) / 180;
  const distanceKm = 0.3 + ((hash >>> 9) % 300) / 1000;
  const dLat = (distanceKm / 111.32) * Math.cos(angle);
  const dLng = (distanceKm / (111.32 * Math.cos(toRad(latitude)) || 1)) * Math.sin(angle);
  return {
    latitude: Math.round((latitude + dLat) * 10000) / 10000,
    longitude: Math.round((longitude + dLng) * 10000) / 10000,
  };
}

/** Public view of a nearby provider: no address, approximate position. */
export function toPublicProvider(handyman) {
  const { latitude, longitude, address, phone, rankScore, ...rest } = handyman;
  return {
    ...rest,
    // Shown as "Top rated" only with enough reviews to mean something.
    topRated: (handyman.ratingCount || 0) >= 3 && (handyman.rating || 0) >= 4.5,
    // Rounded to the nearest 0.5 km (at least 0.5) so it can't pinpoint anyone.
    distance: Math.max(0.5, Math.round(handyman.distance * 2) / 2),
    approximateLocation: approximateLocation(handyman.id, latitude, longitude),
  };
}
