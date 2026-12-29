'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import 'maplibre-gl/dist/maplibre-gl.css';
import type * as MapLibre from 'maplibre-gl';
import Icon from '@/components/ui/Icon';
import { buildMapStyle, FIRST_LABEL_LAYER, MAP_FONTS, type MapTheme } from '@/lib/mapStyle';

export interface MapHandyman {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

interface LatLng {
  lat: number;
  lng: number;
}

interface HandymenMapProps {
  center: LatLng;
  handymen: MapHandyman[];
  /** Label for the center marker. "You" is drawn as a location dot, anything else as a pin. */
  centerLabel?: string;
  /** Gently move the icons around their approximate positions. */
  animate?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  height?: string;
  zoom?: number;
  /** Tap the map or drag the center pin to move it (e.g. the job location). */
  onMapClick?: (location: LatLng) => void;
  /** Draw a line from this point (e.g. a handyman on the way) to the center (the job). */
  routeFrom?: LatLng | null;
  /** Road route as [lat, lng] pairs. When given, it is drawn instead of the straight line. */
  routePath?: Array<[number, number]> | null;
  /** Used until the person picks light or dark with the map's own button. */
  defaultTheme?: MapTheme;
  /** Shown on top of the map, also when it fills the screen. Keep the bottom 24px free: the map credits must stay visible. */
  children?: ReactNode;
}

// How far (km) an icon may wander from its approximate position, and how long one glide takes.
const WANDER_KM = 0.15;
const GLIDE_MS = 2400;
// Pins closer together than this on screen are shown as one numbered group.
const GROUP_PX = 44;
const GROUP_MAX_ZOOM = 16;
const THEME_KEY = 'handyman-map-theme';
const ROUTE = 'trip-route';
// During a trip a label with the time left sits along the top of the map (its bottom edge is about
// 42px down). A pin is 42px tall and stands on its point, so its point must stay below both.
const TRIP_PIN_TOP = 90;

const WRENCH_PATH = 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z';
const HOUSE_PATH = 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z';

function pinSvg(fill: string, stroke: string, path: string) {
  return `<svg viewBox="0 0 32 42" width="32" height="42" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M16 41C16 41 3 26.5 3 15.5a13 13 0 0 1 26 0C29 26.5 16 41 16 41z" fill="${fill}" stroke="#fff" stroke-width="2"/>
    <g transform="translate(8.5 8) scale(.625)" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></g>
  </svg>`;
}

function centerElement(label: string) {
  const element = document.createElement('div');
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', label === 'You' ? 'Your location' : `${label} location`);
  if (label === 'You') {
    element.className = 'hm-you';
    element.innerHTML = '<span class="hm-you-pulse"></span><span class="hm-you-dot"></span>';
  } else {
    element.className = 'hm-pin hm-pin-center';
    element.innerHTML = pinSvg('#121c2a', '#fbbf24', HOUSE_PATH);
  }
  return element;
}

function handymanElement(name: string, onClick?: () => void) {
  const element = document.createElement(onClick ? 'button' : 'div');
  element.className = 'hm-pin';
  element.setAttribute('aria-label', `${name}, approximate location`);
  element.innerHTML = pinSvg('#fbbf24', '#261a00', WRENCH_PATH);
  const label = document.createElement('span');
  label.className = 'hm-pin-label';
  label.textContent = name;
  element.appendChild(label);
  if (onClick) {
    (element as HTMLButtonElement).type = 'button';
    element.addEventListener('click', (event) => {
      event.stopPropagation(); // not a tap on the map underneath
      onClick();
    });
  } else {
    element.setAttribute('role', 'img');
  }
  return element;
}

function randomNear(base: LatLng): LatLng {
  const angle = Math.random() * Math.PI * 2;
  const distance = Math.random() * WANDER_KM;
  return {
    lat: base.lat + (distance / 111.32) * Math.cos(angle),
    lng: base.lng + (distance / (111.32 * Math.cos((base.lat * Math.PI) / 180))) * Math.sin(angle),
  };
}

/** The part of a road route still ahead of a position, so the line never doubles back behind the traveller. */
function routeAhead(path: Array<[number, number]>, from: LatLng) {
  const scale = Math.cos((from.lat * Math.PI) / 180);
  const distances = path.map(([lat, lng]) => Math.hypot(lat - from.lat, (lng - from.lng) * scale));
  return path.slice(distances.indexOf(Math.min(...distances)));
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function savedTheme(): MapTheme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

interface Pin {
  marker: MapLibre.Marker;
  base: LatLng;
  /** Stops the glide in progress, if any. */
  stop?: () => void;
}

/** Loaded with `ssr: false`: it needs the browser from the first render. */
export default function HandymenMap(props: HandymenMapProps) {
  const {
    center, handymen, centerLabel = 'You', animate = false, selectedId = null, height = '320px', zoom = 14,
    onMapClick, routeFrom = null, routePath = null, defaultTheme = 'light', children,
  } = props;
  // The map is created once; its event handlers read the current props from here.
  const latest = useRef(props);
  latest.current = props;

  // Everything is rendered into one element that moves between its place in the page and the
  // full screen. This works where browsers have no fullscreen for pages, such as iPhones.
  const [host] = useState(() => {
    const element = document.createElement('div');
    element.className = 'hm-map';
    return element;
  });
  const slotRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const libRef = useRef<typeof MapLibre | null>(null);
  const mapRef = useRef<MapLibre.Map | null>(null);
  const centerMarkerRef = useRef<MapLibre.Marker | null>(null);
  const pinsRef = useRef(new Map<string, Pin>());
  const groupsRef = useRef<MapLibre.Marker[]>([]);
  // Once the person moves the map, it stops re-framing itself until they press recentre.
  const movedByUser = useRef(false);
  const framedHandymen = useRef(false);

  const [theme, setTheme] = useState<MapTheme>(() => savedTheme() ?? defaultTheme);
  const themeRef = useRef(theme);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline' | 'unsupported'>('loading');
  const [full, setFull] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let map: MapLibre.Map | undefined;
    const pins = pinsRef.current;
    const fonts = Promise.all(MAP_FONTS.map((font) => document.fonts.load(font))).catch(() => undefined);

    void Promise.all([import('maplibre-gl'), fonts]).then(([lib]) => {
      if (cancelled || !canvasRef.current) return;
      const start = latest.current;
      try {
        map = new lib.Map({
          container: canvasRef.current,
          style: buildMapStyle(themeRef.current),
          center: start.center,
          zoom,
          minZoom: 3,
          maxZoom: 19,
          attributionControl: false,
          // North stays up: people read this like a street map.
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          // Inside a page, one finger or the wheel scrolls the page and two fingers move the map.
          cooperativeGestures: true,
        });
      } catch (error) {
        console.error('The map could not start:', error);
        setStatus('unsupported');
        return;
      }
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new lib.AttributionControl({ compact: false }), 'bottom-right');

      const movable = Boolean(start.onMapClick);
      const marker = new lib.Marker({
        element: centerElement(centerLabel),
        anchor: centerLabel === 'You' ? 'center' : 'bottom',
        draggable: movable,
      }).setLngLat(start.center).addTo(map);
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat().wrap();
        latest.current.onMapClick?.({ lat, lng });
      });
      centerMarkerRef.current = marker;

      map.on('click', (event) => {
        const { lat, lng } = event.lngLat.wrap();
        latest.current.onMapClick?.({ lat, lng });
      });
      map.on('movestart', (event) => {
        if (event.originalEvent) movedByUser.current = true;
      });
      map.on('zoomend', syncPins);
      map.on('style.load', syncRoute);
      map.on('sourcedata', (event) => {
        if (event.tile && event.sourceId === 'tiles') setStatus('ready');
      });
      map.on('error', (event) => {
        console.warn('Map:', event.error?.message);
        // A single missing tile is harmless; having none at all is worth telling the person.
        setStatus((previous) => (previous === 'loading' ? 'offline' : previous));
      });

      libRef.current = lib;
      mapRef.current = map;
      syncPins();
      syncRoute();
    }).catch((error) => {
      console.error('The map could not load:', error);
      if (!cancelled) setStatus('unsupported');
    });

    return () => {
      cancelled = true;
      pins.forEach((pin) => pin.stop?.());
      pins.clear();
      groupsRef.current = [];
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function moveCenter() {
    const map = mapRef.current;
    if (!map) return;
    centerMarkerRef.current?.setLngLat(center);
    if (!routeFrom) map.easeTo({ center });
  }
  useEffect(moveCenter, [center.lat, center.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Shows what matters: the whole trip, or the center with the nearest handymen around it. */
  function frame(animated = true) {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!map || !lib) return;
    const now = latest.current;
    const options = { padding: { top: 60, bottom: 68, left: 40, right: 60 }, animate: animated };
    if (now.routeFrom) {
      const bounds = new lib.LngLatBounds(now.routeFrom, now.routeFrom).extend(now.center);
      now.routePath?.forEach(([lat, lng]) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, { ...options, padding: { ...options.padding, top: TRIP_PIN_TOP + 6, right: 68 }, maxZoom: 16 });
      return;
    }
    if (now.handymen.length === 0) {
      map.easeTo({ center: now.center, zoom, animate: animated });
      return;
    }
    const offsets = now.handymen
      .map((h) => ({ lat: Math.abs(h.latitude - now.center.lat), lng: Math.abs(h.longitude - now.center.lng) }))
      .sort((a, b) => Math.hypot(a.lat, a.lng) - Math.hypot(b.lat, b.lng))
      .slice(0, 8);
    const lat = Math.max(...offsets.map((offset) => offset.lat));
    const lng = Math.max(...offsets.map((offset) => offset.lng));
    // The same distance on every side keeps the center in the middle.
    const camera = map.cameraForBounds(
      [[now.center.lng - lng, now.center.lat - lat], [now.center.lng + lng, now.center.lat + lat]],
      { padding: { top: 54, bottom: 30, left: 44, right: 56 }, maxZoom: 15 }
    );
    map.easeTo({ center: now.center, zoom: camera?.zoom ?? zoom, animate: animated });
  }

  function glide(pin: Pin, to: LatLng) {
    pin.stop?.();
    if (prefersReducedMotion()) {
      pin.marker.setLngLat(to);
      return;
    }
    const from = pin.marker.getLngLat();
    const started = performance.now();
    let request = requestAnimationFrame(function step(time) {
      const t = Math.min(1, Math.max(0, (time - started) / GLIDE_MS));
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      pin.marker.setLngLat([from.lng + (to.lng - from.lng) * eased, from.lat + (to.lat - from.lat) * eased]);
      if (t < 1) request = requestAnimationFrame(step);
    });
    pin.stop = () => cancelAnimationFrame(request);
  }

  function syncPins() {
    const lib = libRef.current;
    const map = mapRef.current;
    if (!lib || !map) return;
    const pins = pinsRef.current;
    const { handymen: people, selectedId: chosen, onSelect } = latest.current;
    const wanted = new Set(people.map((h) => h.id));

    pins.forEach((pin, id) => {
      if (wanted.has(id)) return;
      pin.stop?.();
      pin.marker.remove();
      pins.delete(id);
    });

    people.forEach((person) => {
      const base = { lat: person.latitude, lng: person.longitude };
      let pin = pins.get(person.id);
      if (!pin) {
        const element = handymanElement(person.name, onSelect && (() => latest.current.onSelect?.(person.id)));
        pin = { base, marker: new lib.Marker({ element, anchor: 'bottom' }).setLngLat(base).addTo(map) };
        pins.set(person.id, pin);
      } else if (pin.base.lat !== base.lat || pin.base.lng !== base.lng) {
        // A handyman who really moved (for example while travelling) glides to the new position.
        pin.base = base;
        glide(pin, base);
      }
      const selected = person.id === chosen;
      pin.marker.getElement().classList.toggle('hm-pin-selected', selected);
      if (onSelect) pin.marker.getElement().setAttribute('aria-pressed', String(selected));
    });

    // Group pins that would sit on top of each other. The selected one always stands alone.
    groupsRef.current.forEach((marker) => marker.remove());
    groupsRef.current = [];
    const groups: Array<{ x: number; y: number; members: Pin[] }> = [];
    people.forEach((person) => {
      const pin = pins.get(person.id)!;
      pin.marker.getElement().classList.remove('hm-pin-grouped');
      if (person.id === chosen || map.getZoom() >= GROUP_MAX_ZOOM) return;
      const { x, y } = map.project(pin.base);
      const near = groups.find((group) => Math.hypot(group.x - x, group.y - y) < GROUP_PX);
      if (near) near.members.push(pin);
      else groups.push({ x, y, members: [pin] });
    });
    groups.filter((group) => group.members.length > 1).forEach(({ members }) => {
      const bounds = new lib.LngLatBounds();
      members.forEach((pin) => {
        pin.marker.getElement().classList.add('hm-pin-grouped');
        bounds.extend(pin.base);
      });
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'hm-group';
      element.textContent = String(members.length);
      element.setAttribute('aria-label', `${members.length} handymen here. Zoom in to see them.`);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        movedByUser.current = true;
        const target = map.cameraForBounds(bounds, { padding: 70, maxZoom: GROUP_MAX_ZOOM + 0.5 });
        // Always zoom in by at least one step, so a press never seems to do nothing.
        map.easeTo({ center: bounds.getCenter(), zoom: Math.max(target?.zoom ?? 0, map.getZoom() + 1) });
      });
      groupsRef.current.push(new lib.Marker({ element }).setLngLat(bounds.getCenter()).addTo(map));
    });

    if (people.length > 0 && !framedHandymen.current && !latest.current.routeFrom) {
      framedHandymen.current = true;
      if (!movedByUser.current) frame();
    }
  }
  useEffect(syncPins, [handymen, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bring the chosen handyman out from under the map's buttons and the details card.
  useEffect(() => {
    const map = mapRef.current;
    const pin = selectedId ? pinsRef.current.get(selectedId) : undefined;
    if (!map || !pin) return;
    const { x, y } = map.project(pin.base);
    const { clientWidth, clientHeight } = map.getContainer();
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    const dx = x - clamp(x, 50, clientWidth - 70);
    const dy = y - clamp(y, 90, Math.max(90, clientHeight - 130));
    if (dx || dy) map.panBy([dx, dy]);
  }, [selectedId]);

  const framedRoute = useRef(false);
  /** Draws the trip and keeps it in view. Also runs after a theme change, which clears the map's layers. */
  function syncRoute() {
    const lib = libRef.current;
    const map = mapRef.current;
    if (!lib || !map || !map.getLayer(FIRST_LABEL_LAYER)) return;
    const { routeFrom: from, routePath: path, center: to } = latest.current;
    const road = from && path && path.length > 1 ? routeAhead(path, from) : null;
    const line: Array<[number, number]> = from
      ? [[from.lng, from.lat], ...(road ?? []).map(([lat, lng]): [number, number] => [lng, lat]), [to.lng, to.lat]]
      : [];
    const data: GeoJSON.Feature = { type: 'Feature', properties: { road: Boolean(road) }, geometry: { type: 'LineString', coordinates: line } };

    const source = map.getSource<MapLibre.GeoJSONSource>(ROUTE);
    if (source) {
      source.setData(data);
    } else {
      map.addSource(ROUTE, { type: 'geojson', data });
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
      map.addLayer({ id: `${ROUTE}-edge`, type: 'line', source: ROUTE, filter: ['get', 'road'], layout, paint: { 'line-color': '#92400e', 'line-width': 8 } }, FIRST_LABEL_LAYER);
      map.addLayer({ id: ROUTE, type: 'line', source: ROUTE, filter: ['get', 'road'], layout, paint: { 'line-color': '#fbbf24', 'line-width': 5 } }, FIRST_LABEL_LAYER);
      // No road route yet: a dashed straight line, so it doesn't look like directions.
      map.addLayer({ id: `${ROUTE}-direct`, type: 'line', source: ROUTE, filter: ['!', ['get', 'road']], layout, paint: { 'line-color': '#d97706', 'line-width': 4, 'line-dasharray': [0.1, 2] } }, FIRST_LABEL_LAYER);
    }

    if (!from) {
      framedRoute.current = false;
      return;
    }
    const inView = line.every((point, index) => {
      const { x, y } = map.project(point);
      const isPin = index === 0 || index === line.length - 1;
      const { clientWidth, clientHeight } = map.getContainer();
      return x > 20 && y > (isPin ? TRIP_PIN_TOP : 44) && x < clientWidth - 20 && y < clientHeight - 24;
    });
    if (!framedRoute.current || (!inView && !movedByUser.current)) {
      framedRoute.current = true;
      frame();
    }
  }
  useEffect(syncRoute, [routeFrom?.lat, routeFrom?.lng, center.lat, center.lng, routePath]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wander: every few seconds some icons glide to a nearby point.
  useEffect(() => {
    if (!animate || prefersReducedMotion()) return;
    const pins = pinsRef.current;
    const timer = setInterval(() => {
      pins.forEach((pin) => {
        if (Math.random() < 0.6) glide(pin, randomNear(pin.base));
      });
    }, GLIDE_MS + 100);
    return () => {
      clearInterval(timer);
      pins.forEach((pin) => glide(pin, pin.base));
    };
  }, [animate]);

  function reloadStyle() {
    mapRef.current?.setStyle(buildMapStyle(themeRef.current), { diff: false });
  }

  function retry() {
    setStatus('loading');
    reloadStyle();
  }
  useEffect(() => {
    if (status !== 'offline') return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function switchTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    themeRef.current = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    reloadStyle();
  }

  // Place the map in the page, or over it.
  useEffect(() => {
    if (!full) {
      slotRef.current?.appendChild(host);
      mapRef.current?.cooperativeGestures.enable();
      return () => host.remove();
    }
    document.body.appendChild(host);
    host.classList.add('hm-map-full');
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', 'Map');
    mapRef.current?.cooperativeGestures.disable();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    host.querySelector<HTMLButtonElement>('[data-fullscreen]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFull(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      ['role', 'aria-modal', 'aria-label'].forEach((name) => host.removeAttribute(name));
      host.classList.remove('hm-map-full');
      host.remove();
    };
  }, [full, host]);

  const zoomBy = (step: number) => {
    movedByUser.current = true;
    mapRef.current?.easeTo({ zoom: mapRef.current.getZoom() + step });
  };
  const recentre = () => {
    movedByUser.current = false;
    frame();
  };

  return (
    <>
      <div ref={slotRef} style={{ height, width: '100%' }} />
      {createPortal(
        <div className={`hm-map-inner hm-map-${theme}`}>
          <div ref={canvasRef} className="h-full w-full" />
          {status !== 'unsupported' && (
            <div className="hm-controls">
              <button type="button" data-fullscreen onClick={() => setFull(!full)} aria-label={full ? 'Close full screen map' : 'Open full screen map'}>
                <Icon name={full ? 'close' : 'expand'} />
              </button>
              <button type="button" onClick={recentre} aria-label="Recentre map"><Icon name="target" /></button>
              <div>
                <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in"><Icon name="plus" /></button>
                <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out"><Icon name="minus" /></button>
              </div>
            </div>
          )}
          {status !== 'unsupported' && (
            <div className="hm-controls hm-controls-left">
              <button type="button" onClick={switchTheme} aria-label={theme === 'dark' ? 'Use light map' : 'Use dark map'}>
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
              </button>
            </div>
          )}
          {status === 'offline' && (
            <div role="status" className="hm-notice">
              Streets couldn&apos;t load. Check your connection.
              <button type="button" onClick={retry}>Try again</button>
            </div>
          )}
          {status === 'unsupported' && (
            <div role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold">
              This device can&apos;t show the map. Everything else on this page still works.
            </div>
          )}
          {children}
        </div>,
        host
      )}
    </>
  );
}
