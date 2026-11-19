'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader } from '@googlemaps/js-api-loader';
import { mapsKeyConfigured, subscribeMapsAuthFailure } from '@/lib/maps';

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
    let failed = false;
    let instance: google.maps.Map | undefined;
    const unavailable = () => {
      failed = true;
      if (active) {
        setMap(null);
        setError('Map unavailable. You can still use the service location coordinates.');
      }
    };
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
    if (!mapsKeyConfigured(apiKey)) {
      unavailable();
      return () => { active = false; };
    }
    const unsubscribe = subscribeMapsAuthFailure(unavailable);
    const initMap = async () => {
      const loader = new Loader({
        apiKey: apiKey!,
        version: 'weekly',
      });

      const { Map } = await loader.importLibrary('maps');
      await loader.importLibrary('marker');

      if (active && !failed && mapRef.current) {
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

    initMap().catch(unavailable);
    return () => { active = false; unsubscribe(); if (instance) google.maps.event.clearInstanceListeners(instance); };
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

  return <div>{!error && <div ref={mapRef} style={{ height, width: '100%' }} className="rounded-lg" />}{error && <p role="status" className="rounded-lg bg-gray-100 p-4 text-gray-700">{error}</p>}</div>;
}


