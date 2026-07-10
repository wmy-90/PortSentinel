import { describe, expect, it } from 'vitest';
import { mapWeatherRisk } from '../../src/domain/weatherMapper';

describe('mapWeatherRisk', () => {
  it('maps storm conditions to High on wind or wave alone', () => {
    expect(mapWeatherRisk(95, 4.5)).toBe('High');
    expect(mapWeatherRisk(70, 0.5)).toBe('High');
    expect(mapWeatherRisk(10, 3.5)).toBe('High');
  });

  it('maps moderate conditions to Medium', () => {
    expect(mapWeatherRisk(40, 1.0)).toBe('Medium');
    expect(mapWeatherRisk(10, 2.0)).toBe('Medium');
  });

  it('maps calm conditions to Low', () => {
    expect(mapWeatherRisk(20, 0.5)).toBe('Low');
  });

  it('treats band boundaries as exclusive', () => {
    expect(mapWeatherRisk(62, 3.0)).toBe('Medium'); // exactly Beaufort 8 boundary stays Medium
    expect(mapWeatherRisk(38, 1.5)).toBe('Low');
  });
});
