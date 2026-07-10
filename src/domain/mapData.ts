import portZonesJson from '../data/port-zones.json';
import type { ChartColors } from './palette';

// Static geographic reference data for the map view. Zone polygons are the
// GeoJSON carried from v1 (port-zones.json, plan 10); shipping lanes are an
// indicative sketch of the Singapore Strait traffic separation scheme, not a
// nautical chart.

export interface ZonePolygon {
  id: string;
  name: string;
  positions: [number, number][];
}

export interface ZonePoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

interface GeoFeature {
  properties: { id: string; name: string };
  geometry: { type: string; coordinates: unknown };
}

function toLatLngRing(coordinates: number[][]): [number, number][] {
  return coordinates
    .filter((pair): pair is [number, number] => Array.isArray(pair) && pair.length >= 2)
    .map(([lon, lat]) => [lat, lon]);
}

export function parsePortZones(): { polygons: ZonePolygon[]; points: ZonePoint[] } {
  const polygons: ZonePolygon[] = [];
  const points: ZonePoint[] = [];
  for (const feature of (portZonesJson as { features: GeoFeature[] }).features) {
    if (feature.geometry.type === 'Polygon') {
      const rings = feature.geometry.coordinates as number[][][];
      const ring = rings[0];
      if (ring) {
        polygons.push({ id: feature.properties.id, name: feature.properties.name, positions: toLatLngRing(ring) });
      }
    } else if (feature.geometry.type === 'Point') {
      const [lon, lat] = feature.geometry.coordinates as [number, number];
      points.push({ id: feature.properties.id, name: feature.properties.name, lat, lon });
    }
  }
  return { polygons, points };
}

export const PORT_ZONES = parsePortZones();

export const TUAS_CENTER: [number, number] = [1.245, 103.635];

// AIS "not available" sentinels: TrueHeading 511, COG 360.
const HEADING_UNAVAILABLE = 511;
const COG_UNAVAILABLE = 360;

// Direction to render a vessel marker: true heading when broadcast, else
// course over ground, else null (render a plain dot, not a chevron).
export function resolveHeading(heading: number | undefined, cog: number | undefined): number | null {
  if (heading !== undefined && heading >= 0 && heading < HEADING_UNAVAILABLE) return heading;
  if (cog !== undefined && cog >= 0 && cog < COG_UNAVAILABLE) return cog;
  return null;
}

// Stepped fill for the western-anchorage congestion overlay; thresholds match
// the queue-pressure bands used elsewhere (7+ waiting = congested multiplier).
export function anchorageFillOpacity(waitingCount: number): number {
  if (waitingCount >= 7) return 0.2;
  if (waitingCount >= 4) return 0.12;
  if (waitingCount >= 1) return 0.06;
  return 0;
}

// Fill style for the terminal-zone occupancy overlay. Thresholds match the
// knowledge-base occupancy bands (<70 Normal, 70-84 High, >=85 Critical);
// colors come from the validated palette resolved per mode via chartColors.
export function occupancyStyle(pct: number, colors: ChartColors): { color: string; fillColor: string; fillOpacity: number } {
  if (pct >= 85) return { color: colors.danger, fillColor: colors.danger, fillOpacity: 0.3 };
  if (pct >= 70) return { color: colors.warning, fillColor: colors.warning, fillOpacity: 0.22 };
  return { color: colors.primary, fillColor: colors.primary, fillOpacity: 0.12 };
}

// Indicative Singapore Strait TSS lanes (westbound north of eastbound).
export const SHIPPING_LANES: { id: string; name: string; positions: [number, number][] }[] = [
  {
    id: 'tss-westbound',
    name: 'Singapore Strait TSS (westbound, indicative)',
    positions: [
      [1.155, 103.5],
      [1.185, 103.65],
      [1.21, 103.78],
      [1.24, 103.9],
    ],
  },
  {
    id: 'tss-eastbound',
    name: 'Singapore Strait TSS (eastbound, indicative)',
    positions: [
      [1.21, 103.9],
      [1.175, 103.78],
      [1.15, 103.65],
      [1.12, 103.5],
    ],
  },
];
