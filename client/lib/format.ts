// Distances to providers are approximate (rounded by the server).
export const formatApproxDistance = (km: number) =>
  km < 1 ? 'under 1 km away' : `about ${km % 1 === 0 ? km.toFixed(0) : km.toFixed(1)} km away`;

// Straight-line distance in km between two points (haversine).
export const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

export const formatLiveDistance = (km: number) =>
  km < 0.1 ? 'arriving now' : km < 1 ? `${Math.round(km * 10) * 100} m away` : `${km.toFixed(1)} km away`;
