'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader } from '@googlemaps/js-api-loader';

interface MapProps {
  center: { lat: number; lng: number };
  markers?: Array<{ lat: number; lng: number; label?: string }>;
  onLocationSelect?: (location: { lat: number; lng: number }) => void;
  height?: string;
}

export default function Map({ center, markers = [], onLocationSelect, height = '400px' }: MapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const markerInstances = useRef<google.maps.Marker[]>([]);
  const onLocationSelectRef = useRef(onLocationSelect);
  const [mapUnavailable, setMapUnavailable] = useState(false);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    const initMap = async () => {
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
      if (!apiKey) {
        setMapUnavailable(true);
        return;
      }

      const loader = new Loader({
        apiKey,
        version: 'weekly',
      });

      try {
        const { Map: GoogleMap } = await loader.importLibrary('maps');

        if (mapRef.current) {
          const mapInstance = new GoogleMap(mapRef.current, {
            center,
            zoom: 15,
          });

          setMap(mapInstance);
          if (onLocationSelectRef.current) {
            mapInstance.addListener('click', (event: google.maps.MapMouseEvent) => {
              if (event.latLng && onLocationSelectRef.current) {
                onLocationSelectRef.current({
                  lat: event.latLng.lat(),
                  lng: event.latLng.lng(),
                });
              }
            });
          }
        }
      } catch (error) {
        console.error('Google Maps failed to load:', error);
        setMapUnavailable(true);
      }
    };

    void initMap();
  }, []);

  // Update center when it changes
  useEffect(() => {
    if (map) {
      map.setCenter(center);
    }
  }, [map, center]);

  // Update markers
  useEffect(() => {
    markerInstances.current.forEach((marker) => marker.setMap(null));
    const newMarkers: google.maps.Marker[] = [];

    if (map) {
      markers.forEach((markerData) => {
        const marker = new google.maps.Marker({
          position: { lat: markerData.lat, lng: markerData.lng },
          map,
          label: markerData.label,
        });
        newMarkers.push(marker);
      });
    }

    markerInstances.current = newMarkers;
  }, [map, markers]);

  return (
    <>
      <div
        ref={mapRef}
        style={{ height, width: '100%', display: mapUnavailable ? 'none' : undefined }}
        className="rounded-xl"
      />
      {mapUnavailable && (
        <div
          style={{ height }}
          className="relative grid place-items-center overflow-hidden rounded-xl border border-slate-200 bg-[#e8eee8]"
        >
          <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'linear-gradient(35deg, #d2ded2 25%, transparent 25%), linear-gradient(145deg, #d2ded2 25%, transparent 25%)', backgroundSize: '48px 48px' }} />
          <div className="relative max-w-xs rounded-xl border border-white/80 bg-white/95 p-4 text-center shadow-lg">
            <p className="font-extrabold text-slate-900">Map preview</p>
            <p className="mt-1 text-xs text-slate-500">
              {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Add a Google Maps API key to enable interactive maps.
            </p>
          </div>
        </div>
      )}
    </>
  );
}


