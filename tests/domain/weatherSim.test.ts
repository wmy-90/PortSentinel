import { describe, expect, it } from 'vitest';
import { WEATHER_POINTS, simulateWeather, weatherMarkerReadings } from '../../src/domain/simulation/weatherSim';
import { mapWeatherRisk } from '../../src/domain/weatherMapper';

describe('simulateWeather', () => {
  it('is deterministic: same timestamp produces identical payloads', () => {
    const at = new Date('2026-07-10T06:30:00Z');
    expect(simulateWeather(at)).toEqual(simulateWeather(new Date(at)));
  });

  it('grades Low at every hour of the day so scenarios stay the only source of weather risk', () => {
    for (let hour = 0; hour < 24; hour++) {
      const weather = simulateWeather(new Date(Date.UTC(2026, 6, 10, hour)));
      expect(weather.strait).not.toBeNull();
      expect(weather.sgStrait).not.toBeNull();
      expect(mapWeatherRisk(weather.strait!.wind_kmh, weather.strait!.wave_m)).toBe('Low');
      expect(mapWeatherRisk(weather.sgStrait!.wind_kmh, weather.sgStrait!.wave_m)).toBe('Low');
      expect(weather.sg!.precipitation).toBeGreaterThanOrEqual(0);
    }
  });

  it('is never stale and stamps fetchedAt from the input clock', () => {
    const at = new Date('2026-07-10T12:00:00Z');
    const weather = simulateWeather(at);
    expect(weather.stale).toBe(false);
    expect(weather.fetchedAt).toBe(at.toISOString());
  });
});

describe('weatherMarkerReadings', () => {
  it('returns one reading per sample point with the pinned coordinates', () => {
    const readings = weatherMarkerReadings(new Date('2026-07-10T09:00:00Z'));
    expect(readings).toHaveLength(3);
    expect(readings.map((r) => r.point)).toEqual(WEATHER_POINTS);
    const strait = readings.find((r) => r.point.id === 'strait')!;
    expect(strait.point.lat).toBe(4.0);
    expect(strait.point.lon).toBe(100.0);
    expect(strait.wave_m).not.toBeNull();
    const sg = readings.find((r) => r.point.id === 'sg')!;
    expect(sg.wave_m).toBeNull();
    expect(sg.precipitation).not.toBeNull();
  });
});
