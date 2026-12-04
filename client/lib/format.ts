// Distances to providers are approximate (rounded by the server).
export const formatApproxDistance = (km: number) =>
  km < 1 ? 'under 1 km away' : `about ${km % 1 === 0 ? km.toFixed(0) : km.toFixed(1)} km away`;
