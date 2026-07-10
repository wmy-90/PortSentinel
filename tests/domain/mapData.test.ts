import { describe, expect, it } from 'vitest';
import { PORT_ZONES, anchorageFillOpacity, occupancyStyle, resolveHeading } from '../../src/domain/mapData';
import { chartColors } from '../../src/domain/palette';

describe('resolveHeading', () => {
  it('prefers true heading when broadcast', () => {
    expect(resolveHeading(45, 90)).toBe(45);
    expect(resolveHeading(0, 90)).toBe(0);
  });

  it('falls back to COG when heading is the 511 sentinel or missing', () => {
    expect(resolveHeading(511, 90)).toBe(90);
    expect(resolveHeading(undefined, 123.4)).toBe(123.4);
  });

  it('returns null when neither is usable (COG 360 sentinel counts as unavailable)', () => {
    expect(resolveHeading(511, 360)).toBeNull();
    expect(resolveHeading(undefined, undefined)).toBeNull();
    expect(resolveHeading(511, undefined)).toBeNull();
  });
});

describe('anchorageFillOpacity', () => {
  it('steps with the queue-pressure bands', () => {
    expect(anchorageFillOpacity(0)).toBe(0);
    expect(anchorageFillOpacity(1)).toBe(0.06);
    expect(anchorageFillOpacity(3)).toBe(0.06);
    expect(anchorageFillOpacity(4)).toBe(0.12);
    expect(anchorageFillOpacity(6)).toBe(0.12);
    expect(anchorageFillOpacity(7)).toBe(0.2);
    expect(anchorageFillOpacity(20)).toBe(0.2);
  });
});

describe('occupancyStyle', () => {
  it('maps the KB occupancy bands to palette colors at the boundaries', () => {
    const colors = chartColors(false);
    expect(occupancyStyle(69, colors).color).toBe(colors.primary);
    expect(occupancyStyle(70, colors).color).toBe(colors.warning);
    expect(occupancyStyle(84, colors).color).toBe(colors.warning);
    expect(occupancyStyle(85, colors).color).toBe(colors.danger);
  });

  it('resolves dark-mode hex through the same palette', () => {
    const colors = chartColors(true);
    expect(occupancyStyle(90, colors).fillColor).toBe(colors.danger);
    expect(occupancyStyle(90, colors).fillOpacity).toBe(0.3);
  });
});

describe('PORT_ZONES', () => {
  it('parses polygons and points from the curated GeoJSON', () => {
    expect(PORT_ZONES.polygons.length).toBeGreaterThan(0);
    expect(PORT_ZONES.polygons.every((z) => z.positions.length >= 3)).toBe(true);
  });
});
