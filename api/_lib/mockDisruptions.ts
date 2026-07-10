// Deterministic regional disruption fixture. Replaces the live GDACS/EONET
// feeds so the resilience index and the map carry stable, demo-relevant
// events near Singapore instead of an unpredictable global list.
//
// Self-contained (no imports) so the agents endpoint bundles it trivially and
// the client can re-export it across the api/ boundary (src/data/
// mockDisruptions.ts). Exactly one orange event keeps countActiveDisruptions
// at 1, giving the resilience disruption pressure a stable non-zero baseline.

export type MockDisruptionSeverity = 'green' | 'orange' | 'red' | 'unknown';

export interface MockDisruption {
  id: string;
  source: 'Simulated';
  category: string;
  title: string;
  severity: MockDisruptionSeverity;
  lat: number;
  lon: number;
  startedAt: string | null;
  link?: string;
}

export const MOCK_DISRUPTIONS: MockDisruption[] = [
  {
    // severe_storm matches the WEATHER_CATEGORY preset in scenario.ts, so
    // "Load as scenario" on this event yields the weather-driven orange preset.
    id: 'SIM-001',
    source: 'Simulated',
    category: 'severe_storm',
    title: 'Squall line over Singapore Strait',
    severity: 'orange',
    lat: 1.2,
    lon: 103.85,
    startedAt: '2026-07-09T21:30:00Z',
  },
  {
    id: 'SIM-002',
    source: 'Simulated',
    category: 'marine_incident',
    title: 'Small-craft collision, Tuas western approach',
    severity: 'green',
    lat: 1.19,
    lon: 103.58,
    startedAt: '2026-07-10T02:10:00Z',
  },
  {
    id: 'SIM-003',
    source: 'Simulated',
    category: 'wildfire',
    title: 'Haze plume from Riau reducing visibility',
    severity: 'green',
    lat: 0.5,
    lon: 101.45,
    startedAt: '2026-07-07T08:00:00Z',
  },
  {
    id: 'SIM-004',
    source: 'Simulated',
    category: 'severe_storm',
    title: 'Monsoon surge advisory, Malacca Strait',
    severity: 'unknown',
    lat: 2.6,
    lon: 100.9,
    startedAt: '2026-07-08T12:00:00Z',
  },
];

export interface MockDisruptionsResult {
  disruptions: MockDisruption[];
  trackedCount: number;
  activeCount: number;
}

export function getMockDisruptionsResult(): MockDisruptionsResult {
  const active = MOCK_DISRUPTIONS.filter((d) => d.severity === 'red' || d.severity === 'orange');
  return {
    disruptions: MOCK_DISRUPTIONS,
    trackedCount: MOCK_DISRUPTIONS.length,
    activeCount: active.length,
  };
}
