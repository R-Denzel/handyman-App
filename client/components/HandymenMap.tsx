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
  /** Draw a dashed line from this point (e.g. a handyman on the way) to the center (the job). */
  routeFrom?: { lat: number; lng: number } | null;
  /** Road route as [lat, lng] pairs. When given, it is drawn instead of the straight line. */
  routePath?: Array<[number, number]> | null;
}

// How far (km) an icon may wander from its approximate position.
const WANDER_KM = 0.15;

// Teardrop pins in the style of ride-hailing maps. The tip of the pin sits on the position.
const WRENCH_PATH = 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z';

function pinSvg(fill: string, inner: string, w: number, h: number) {
  return `<svg viewBox="0 0 32 42" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M16 41C16 41 3 26.5 3 15.5a13 13 0 0 1 26 0C29 26.5 16 41 16 41z" fill="${fill}" stroke="#fff" stroke-width="2"/>
    ${inner}
  </svg>`;
}

function handymanIcon(L: typeof Leaflet, selected: boolean) {
  const w = selected ? 40 : 32;
  const h = selected ? 52 : 42;
  const fill = selected ? '#c5ebdd' : '#fbbf24';
  const stroke = selected ? '#2b4d43' : '#261a00';
  const inner = `<g transform="translate(8.5 8) scale(.6)" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${WRENCH_PATH}"/></g>`;
  return L.divIcon({
    className: 'hm-marker',
    html: `<div class="hm-pin${selected ? ' hm-pin-selected' : ''}">${pinSvg(fill, inner, w, h)}</div>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h - 2],
    tooltipAnchor: [0, -h + 6],
  });
}

function youIcon(L: typeof Leaflet, label: string) {
  const inner = '<circle cx="16" cy="15.5" r="5.5" fill="#121c2a"/>';
  return L.divIcon({
    className: 'hm-marker',
    html: `<div class="hm-you-wrap"><div class="hm-halo"></div><div class="hm-halo hm-halo-2"></div>${pinSvg('#ffffff', inner, 34, 44)}<div class="hm-you-label">${label}</div></div>`,
    iconSize: [34, 44],
    iconAnchor: [17, 42],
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
  routeFrom = null,
  routePath = null,
}: HandymenMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const centerMarkerRef = useRef<Leaflet.Marker | null>(null);
  const markersRef = useRef(new Map<string, { marker: Leaflet.Marker; base: Leaflet.LatLngLiteral }>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const routeRef = useRef<Leaflet.Polyline | null>(null);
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
        icon: youIcon(L, centerLabel),
        zIndexOffset: 1000,
        keyboard: false,
        interactive: false,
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
      syncRoute();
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
        // A handyman who really moved (for example while travelling) glides to the new position.
        if (existing.base.lat !== base.lat || existing.base.lng !== base.lng) existing.marker.setLatLng(base);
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
      marker.bindTooltip(handyman.name, { direction: 'top', offset: [0, 0] });
      markers.set(handyman.id, { marker, base });
    });
  }

  useEffect(syncMarkers, [handymen, selectedId]);

  // Route line from the travelling handyman to the job, kept in view as they move.
  // Reads refs so it also works right after the map has been created.
  const routeFromRef = useRef(routeFrom);
  routeFromRef.current = routeFrom;
  const routePathRef = useRef(routePath);
  routePathRef.current = routePath;
  const centerRef = useRef(center);
  centerRef.current = center;

  function syncRoute() {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const from = routeFromRef.current;
    const to = centerRef.current;
    if (!from) {
      routeRef.current?.remove();
      routeRef.current = null;
      return;
    }
    const road = routePathRef.current && routePathRef.current.length > 1 ? routePathRef.current : null;
    // Road route: solid line from the handyman's real position along the roads to the job.
    const points: Leaflet.LatLngTuple[] = road
      ? [[from.lat, from.lng], ...road, [to.lat, to.lng]]
      : [[from.lat, from.lng], [to.lat, to.lng]];
    routeRef.current?.remove();
    routeRef.current = L.polyline(points, road
      ? { color: '#fbbf24', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }
      : { color: '#fbbf24', weight: 4, opacity: 0.95, dashArray: '2 10', lineCap: 'round' }).addTo(map);
    const bounds = L.latLngBounds(points);
    if (!map.getBounds().pad(-0.12).contains(bounds)) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16, animate: false });
    }
  }

  useEffect(syncRoute, [routeFrom?.lat, routeFrom?.lng, center.lat, center.lng, routePath]);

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

  return <div ref={containerRef} style={{ height, width: '100%' }} className="hm-map hm-night z-0 rounded-xl" />;
}
