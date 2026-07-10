import type { WeatherRisk } from './types';

// Beaufort bands: force 8+ is High, force 5-7 is Medium.
export function mapWeatherRisk(wind_kmh: number, wave_m: number): WeatherRisk {
  if (wind_kmh > 62 || wave_m > 3.0) return 'High';
  if (wind_kmh > 38 || wave_m > 1.5) return 'Medium';
  return 'Low';
}
