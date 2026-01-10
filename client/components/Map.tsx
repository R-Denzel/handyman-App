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
  const [markerInstances, setMarkerInstances] = useState<google.maps.Marker[]>([]);

  useEffect(() => {
    const initMap = async () => {
      const loader = new Loader({
        apiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        version: 'weekly',
      });

      const { Map } = await loader.importLibrary('maps');

      if (mapRef.current) {
        const mapInstance = new Map(mapRef.current, {
          center,
          zoom: 15,
        });

        setMap(mapInstance);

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

    initMap();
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
    markerInstances.forEach((marker) => marker.setMap(null));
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

    setMarkerInstances(newMarkers);
  }, [map, markers]);

  return <div ref={mapRef} style={{ height, width: '100%' }} className="rounded-lg" />;
}


