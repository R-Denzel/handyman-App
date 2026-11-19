'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader } from '@googlemaps/js-api-loader';

interface MapProps {
  center: { lat: number; lng: number };
  markers?: Array<{ lat: number; lng: number; label?: string }>;
  onLocationSelect?: (location: { lat: number; lng: number }) => void;
  height?: string;
}
const EMPTY_MARKERS: NonNullable<MapProps['markers']> = [];

export default function Map({ center, markers = EMPTY_MARKERS, onLocationSelect, height = '400px' }: MapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let instance: google.maps.Map | undefined;
    const initMap = async () => {
      const loader = new Loader({
        apiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        version: 'weekly',
      });

      const { Map } = await loader.importLibrary('maps');
      await loader.importLibrary('marker');

      if (active && mapRef.current) {
        const mapInstance = new Map(mapRef.current, {
          center,
          zoom: 15,
        });

        setMap(mapInstance);
        instance = mapInstance;

        // Add click handler if onLocationSelect is provided
        if (onLocationSelect) {
          mapInstance.addListener('click', (e: google.maps.MapMouseEvent) => {
            if (e.latLng) {
              onLocationSelect({
                lat: e.latLng.lat(),
                lng: e.latLng.lng(),
              });
            }
          });
        }
      }
    };

    initMap().catch(() => { if (active) setError('Map unavailable. Check your connection or maps configuration.'); });
    return () => { active = false; if (instance) google.maps.event.clearInstanceListeners(instance); };
  }, []);

  // Update center when it changes
  useEffect(() => {
    if (map) {
      map.setCenter(center);
    }
  }, [map, center]);

  // Update markers
  useEffect(() => {
    // Clear existing markers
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

    return () => newMarkers.forEach(marker => marker.setMap(null));
  }, [map, markers]);

  return <div><div ref={mapRef} style={{ height, width: '100%' }} className="rounded-lg" />{error && <p role="alert" className="text-red-600">{error}</p>}</div>;
}


