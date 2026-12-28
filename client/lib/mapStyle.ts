import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

// HandyMan's own map look, in a light and a dark version, drawn from vector tiles in the
// OpenMapTiles format. OpenFreeMap serves those free, with no key and no account.
// Any other provider of OpenMapTiles data (MapTiler, or our own server) works too:
// set NEXT_PUBLIC_MAP_TILES_URL to its TileJSON address.
export const MAP_TILES_URL = process.env.NEXT_PUBLIC_MAP_TILES_URL || 'https://tiles.openfreemap.org/planet';

export type MapTheme = 'light' | 'dark';

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">&copy; OpenMapTiles</a> ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">&copy; OpenStreetMap</a>';

const PALETTES = {
  light: {
    land: '#f4f5f1', built: '#eeefea', green: '#d5e8d3', sand: '#f3ead2', campus: '#ebe9e0', hospital: '#f7e6e3',
    water: '#a9d3e6', building: '#e4e4dd', buildingLine: '#d5d5cc',
    casing: '#cdd1c9', road: '#ffffff', main: '#fff3c9', mainCasing: '#e8cf86', highway: '#fbd978', highwayCasing: '#dba93a',
    path: '#c9cbc2', rail: '#c3c6c3', border: '#a5adb0',
    text: '#2b3644', textSoft: '#66717d', textWater: '#3d7891', textGreen: '#4a7a52', halo: '#ffffff', poi: '#7b8794',
  },
  dark: {
    land: '#17212d', built: '#1a2532', green: '#1b3230', sand: '#2a2d30', campus: '#1e2936', hospital: '#2a2632',
    water: '#0d2836', building: '#212d3b', buildingLine: '#2a3747',
    casing: '#121b26', road: '#334252', main: '#46566a', mainCasing: '#141d28', highway: '#7d6a3a', highwayCasing: '#1a1f26',
    path: '#33414f', rail: '#34414e', border: '#566473',
    text: '#e3e9ee', textSoft: '#a0adb9', textWater: '#6fa6bd', textGreen: '#82b095', halo: '#121b26', poi: '#8896a4',
  },
};

// With no glyph server in the style, MapLibre draws labels with the page's own fonts. It reads the
// weight from the first name in the list, so that entry is a weight, not a real font.
const APP_FONT = 'Plus Jakarta Sans Variable';
const MEDIUM = ['Medium', APP_FONT];
const BOLD = ['Bold', APP_FONT];
/** Fonts to load before the map draws its first label. */
export const MAP_FONTS = [`500 24px "${APP_FONT}"`, `700 24px "${APP_FONT}"`];

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];

function byZoom(...stops: number[]): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification;
}

function classIs(...classes: string[]): ExpressionSpecification {
  return ['match', ['get', 'class'], classes, true, false];
}

export function buildMapStyle(theme: MapTheme): StyleSpecification {
  const c = PALETTES[theme];
  const source = 'tiles';
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;

  const road = (id: string, classes: string[], minzoom: number, color: string, casing: string, width: number[]): LayerSpecification[] => {
    const filter = classIs(...classes);
    const outer = width.map((value, i) => (i % 2 ? value + (value > 3 ? 2 : 1) : value));
    return [
      { id: `${id}-casing`, type: 'line', source, 'source-layer': 'transportation', minzoom, filter, layout: round, paint: { 'line-color': casing, 'line-width': byZoom(...outer) } },
      { id, type: 'line', source, 'source-layer': 'transportation', minzoom, filter, layout: round, paint: { 'line-color': color, 'line-width': byZoom(...width) } },
    ];
  };
  const roads = [
    road('road-small', ['minor', 'service', 'track'], 12.5, c.road, c.casing, [12.5, 0.5, 14, 1.8, 16, 6, 19, 22]),
    road('road-tertiary', ['tertiary'], 10.5, c.road, c.casing, [10.5, 0.6, 14, 3, 16, 9, 19, 28]),
    road('road-main', ['primary', 'secondary'], 8, c.main, c.mainCasing, [8, 0.6, 12, 2, 14, 4, 16, 11, 19, 32]),
    road('road-highway', ['motorway', 'trunk'], 5, c.highway, c.highwayCasing, [5, 0.6, 10, 2, 14, 5, 16, 13, 19, 36]),
  ];
  const label = { 'text-field': NAME, 'text-font': MEDIUM };
  const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.4 };

  return {
    version: 8,
    name: `HandyMan ${theme}`,
    sources: { [source]: { type: 'vector', url: MAP_TILES_URL, attribution: ATTRIBUTION } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      { id: 'built-up', type: 'fill', source, 'source-layer': 'landuse', filter: classIs('residential', 'commercial', 'industrial', 'retail'), paint: { 'fill-color': c.built } },
      { id: 'green', type: 'fill', source, 'source-layer': 'landcover', filter: classIs('wood', 'grass', 'wetland'), paint: { 'fill-color': c.green, 'fill-opacity': 0.75 } },
      { id: 'sand', type: 'fill', source, 'source-layer': 'landcover', filter: classIs('sand'), paint: { 'fill-color': c.sand } },
      { id: 'park', type: 'fill', source, 'source-layer': 'park', paint: { 'fill-color': c.green, 'fill-opacity': 0.75 } },
      { id: 'campus', type: 'fill', source, 'source-layer': 'landuse', filter: classIs('school', 'university', 'college', 'kindergarten', 'stadium'), paint: { 'fill-color': c.campus } },
      { id: 'hospital', type: 'fill', source, 'source-layer': 'landuse', filter: classIs('hospital'), paint: { 'fill-color': c.hospital } },
      { id: 'waterway', type: 'line', source, 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': byZoom(9, 0.6, 14, 1.6, 18, 6) } },
      { id: 'water', type: 'fill', source, 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'building', type: 'fill', source, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.building, 'fill-outline-color': c.buildingLine, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
      { id: 'path', type: 'line', source, 'source-layer': 'transportation', minzoom: 15, filter: classIs('path'), layout: round, paint: { 'line-color': c.path, 'line-width': 1.4, 'line-dasharray': [2, 2] } },
      { id: 'rail', type: 'line', source, 'source-layer': 'transportation', minzoom: 11, filter: classIs('rail'), paint: { 'line-color': c.rail, 'line-width': byZoom(11, 0.6, 16, 2) } },
      // All outlines first, then all surfaces, so junctions join up cleanly.
      ...roads.map(([casing]) => casing),
      ...roads.map(([, surface]) => surface),
      { id: 'border', type: 'line', source, 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 4], paint: { 'line-color': c.border, 'line-width': ['match', ['get', 'admin_level'], 2, 1.4, 0.7], 'line-dasharray': [4, 2] } },

      // Labels. The trip route is drawn just under the first of these (see FIRST_LABEL_LAYER).
      { id: 'road-label', type: 'symbol', source, 'source-layer': 'transportation_name', minzoom: 13, filter: classIs('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'), layout: { ...label, 'symbol-placement': 'line', 'text-size': byZoom(13, 10, 18, 14), 'text-max-angle': 35 }, paint: { ...halo, 'text-color': c.textSoft } },
      { id: 'water-label', type: 'symbol', source, 'source-layer': 'water_name', layout: { ...label, 'text-size': 12, 'text-max-width': 7 }, paint: { ...halo, 'text-color': c.textWater } },
      {
        id: 'poi', type: 'symbol', source, 'source-layer': 'poi', minzoom: 14.5,
        // Fewer, better-known places first; more appear as you zoom in.
        filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], ['step', ['zoom'], 8, 16, 20, 17, 60]]],
        layout: { ...label, 'text-size': 11, 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] },
        paint: { ...halo, 'text-color': ['match', ['get', 'class'], ['park', 'garden', 'golf'], c.textGreen, c.poi] },
      },
      { id: 'area-label', type: 'symbol', source, 'source-layer': 'place', minzoom: 11, filter: classIs('suburb', 'quarter', 'neighbourhood', 'village', 'hamlet'), layout: { ...label, 'text-font': BOLD, 'text-size': byZoom(11, 11, 16, 14), 'text-max-width': 7, 'text-padding': 8 }, paint: { ...halo, 'text-color': c.textSoft } },
      { id: 'town-label', type: 'symbol', source, 'source-layer': 'place', minzoom: 6, maxzoom: 15, filter: classIs('town'), layout: { ...label, 'text-font': BOLD, 'text-size': byZoom(6, 11, 14, 16) }, paint: { ...halo, 'text-color': c.text } },
      { id: 'city-label', type: 'symbol', source, 'source-layer': 'place', minzoom: 4, maxzoom: 14, filter: classIs('city'), layout: { ...label, 'text-font': BOLD, 'text-size': byZoom(4, 12, 12, 20) }, paint: { ...halo, 'text-color': c.text } },
      { id: 'country-label', type: 'symbol', source, 'source-layer': 'place', maxzoom: 7, filter: classIs('country'), layout: { ...label, 'text-font': BOLD, 'text-size': 13, 'text-max-width': 7 }, paint: { ...halo, 'text-color': c.text } },
    ],
  };
}

export const FIRST_LABEL_LAYER = 'road-label';
