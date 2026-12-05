'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';

export interface MapHandyman {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

interface HandymenMapProps {
  center: { lat: number; lng: number };
  handymen: MapHandyman[];
  /** Label for the center marker, e.g. "You" or "Job". */
  centerLabel?: string;
  /** Gently move the icons around their approximate positions. */
  animate?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  height?: string;
  zoom?: number;
  /** Tap the map to move the center pin (e.g. the job location). */
  onMapClick?: (location: { lat: number; lng: number }) => void;
}

// How far (km) an icon may wander from its approximate position.
const WANDER_KM = 0.15;

const wrenchSvg =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>';

function handymanIcon(L: typeof Leaflet, selected: boolean) {
  const size = selected ? 40 : 32;
  return L.divIcon({
    className: 'hm-marker',
    html: `<div class="hm-pin${selected ? ' hm-pin-selected' : ''}" style="width:${size}px;height:${size}px">${wrenchSvg}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function randomNear(base: Leaflet.LatLngLiteral): Leaflet.LatLngLiteral {
  const angle = Math.random() * Math.PI * 2;
  const distance = Math.random() * WANDER_KM;
  return {
    lat: base.lat + (distance / 111.32) * Math.cos(angle),
    lng: base.lng + (distance / (111.32 * Math.cos((base.lat * Math.PI) / 180))) * Math.sin(angle),
  };
}

export default function HandymenMap({
  center,
  handymen,
  centerLabel = 'You',
  animate = false,
  selectedId = null,
  onSelect,
  height = '320px',
  zoom = 14,
  onMapClick,
}: HandymenMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const centerMarkerRef = useRef<Leaflet.Marker | null>(null);
  const markersRef = useRef(new Map<string, { marker: Leaflet.Marker; base: Leaflet.LatLngLiteral }>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  // Create the map once (Leaflet needs the browser, so it is loaded here).
  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true }).setView(
        [center.lat, center.lng],
        zoom
      );
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      centerMarkerRef.current = L.marker([center.lat, center.lng], {
        icon: L.divIcon({
          className: 'hm-marker',
          html: `<div class="hm-you"><span></span></div><div class="hm-you-label">${centerLabel}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        zIndexOffset: 1000,
        keyboard: false,
      }).addTo(map);
      // Icons glide between positions, but must jump instantly on zoom.
      const container = map.getContainer();
      map.on('zoomstart', () => container.classList.add('hm-no-glide'));
      map.on('zoomend', () => setTimeout(() => container.classList.remove('hm-no-glide'), 50));
      map.on('click', (event: Leaflet.LeafletMouseEvent) => {
        onMapClickRef.current?.({ lat: event.latlng.lat, lng: event.latlng.lng });
      });
      mapRef.current = map;
      syncMarkers();
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the center marker and view in step with the center prop.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    centerMarkerRef.current?.setLatLng([center.lat, center.lng]);
    map.setView([center.lat, center.lng], map.getZoom());
  }, [center.lat, center.lng]);

  function syncMarkers() {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const markers = markersRef.current;
    const wanted = new Set(handymen.map((h) => h.id));

    markers.forEach((entry, id) => {
      if (!wanted.has(id)) {
        entry.marker.remove();
        markers.delete(id);
      }
    });

    handymen.forEach((handyman) => {
      const base = { lat: handyman.latitude, lng: handyman.longitude };
      const selected = handyman.id === selectedId;
      const existing = markers.get(handyman.id);
      if (existing) {
        existing.base = base;
        existing.marker.setIcon(handymanIcon(L, selected));
        existing.marker.setZIndexOffset(selected ? 500 : 0);
        return;
      }
      const marker = L.marker(base, {
        icon: handymanIcon(L, selected),
        title: handyman.name,
        alt: `${handyman.name}, approximate location`,
      })
        .addTo(map)
        .on('click', () => onSelectRef.current?.(handyman.id));
      marker.bindTooltip(handyman.name, { direction: 'top', offset: [0, -16] });
      markers.set(handyman.id, { marker, base });
    });
  }

  useEffect(syncMarkers, [handymen, selectedId]);

  // Wander: every few seconds each icon glides to a nearby point.
  useEffect(() => {
    if (!animate) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      markersRef.current.forEach(({ marker, base }) => {
        if (Math.random() < 0.6) marker.setLatLng(randomNear(base));
      });
    }, 2500);
    return () => clearInterval(timer);
  }, [animate]);

  return <div ref={containerRef} style={{ height, width: '100%' }} className="hm-map z-0 rounded-xl" />;
}
