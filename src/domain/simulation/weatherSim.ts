import { diurnal } from '../../data/terminalOps';
import type { WeatherPoint } from '../types';

// Deterministic weather model replacing the Open-Meteo / NEA feeds. Values
// vary diurnally around calm-monsoon baselines chosen so mapWeatherRisk
// always grades Low: the baseline resilience score stays stable and scenario
// weather (Typhoon Yagi etc.) remains the only source of elevated risk.

export interface WeatherPointDef {
  id: 'strait' | 'sgStrait' | 'sg';
  name: string;
  lat: number;
  lon: number;
}

// Same sample points the live integration used.
export const WEATHER_POINTS: WeatherPointDef[] = [
  { id: 'strait', name: 'Malacca Strait', lat: 4.0, lon: 100.0 },
  { id: 'sgStrait', name: 'Singapore Strait', lat: 1.15, lon: 104.0 },
  { id: 'sg', name: 'Singapore', lat: 1.3521, lon: 103.8198 },
];

export interface WeatherPayload {
  strait: (WeatherPoint & { swell_m: number }) | null;
  sg: { wind_kmh: number; precipitation: number; weatherCode: number } | null;
  sgStrait: (WeatherPoint & { swell_m: number }) | null;
  stale: boolean;
  fetchedAt: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function simulateWeather(at: Date): WeatherPayload {
  return {
    strait: {
      wind_kmh: round1(diurnal(at, 22, 6, 3)),
      wave_m: round1(diurnal(at, 0.9, 0.3, 6)),
      swell_m: round1(diurnal(at, 0.6, 0.2, 9)),
    },
    sgStrait: {
      wind_kmh: round1(diurnal(at, 18, 5, 5)),
      wave_m: round1(diurnal(at, 0.7, 0.25, 8)),
      swell_m: round1(diurnal(at, 0.4, 0.15, 11)),
    },
    sg: {
      wind_kmh: round1(diurnal(at, 14, 6, 4)),
      precipitation: round1(Math.max(0, diurnal(at, 0.2, 0.9, 14))),
      weatherCode: 2,
    },
    stale: false,
    fetchedAt: at.toISOString(),
  };
}

export interface WeatherMarkerReading {
  point: WeatherPointDef;
  wind_kmh: number;
  wave_m: number | null;
  precipitation: number | null;
}

// Per-point readings with coordinates for the map's weather-marker layer.
export function weatherMarkerReadings(at: Date): WeatherMarkerReading[] {
  const weather = simulateWeather(at);
  return WEATHER_POINTS.map((point) => {
    if (point.id === 'sg') {
      return { point, wind_kmh: weather.sg?.wind_kmh ?? 0, wave_m: null, precipitation: weather.sg?.precipitation ?? null };
    }
    const reading = point.id === 'strait' ? weather.strait : weather.sgStrait;
    return { point, wind_kmh: reading?.wind_kmh ?? 0, wave_m: reading?.wave_m ?? null, precipitation: null };
  });
}
