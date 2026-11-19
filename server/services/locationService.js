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
      serviceCategories: {
        has: category,
      },
      latitude: { not: null },
      longitude: { not: null },
    },
    select: {
      id: true,
      name: true,
      avatar: true,
      bio: true,
      rating: true,
      totalJobs: true,
      latitude: true,
      longitude: true,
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
    .sort((a, b) => a.distance - b.distance)
    .map(({ latitude, longitude, ...profile }) => profile);

  return nearbyHandymen;
}


