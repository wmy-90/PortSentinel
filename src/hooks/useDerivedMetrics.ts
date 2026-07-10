import { useMemo } from 'react';
import { deriveMetrics } from '../domain/metrics';
import type { DerivedMetrics, MetricsInputs } from '../domain/metrics';

// Pure memoised derivation -- no effects, no setState (plan 4.1: v1 derived
// metrics via effect+setState and hit ordering bugs).
export function useDerivedMetrics(inputs: MetricsInputs): DerivedMetrics {
  const { scenario, sim, liveStrait, telemetry, disruptions, calls, berths } = inputs;
  return useMemo(
    () => deriveMetrics({ scenario, sim, liveStrait, telemetry, disruptions, calls, berths }),
    [scenario, sim, liveStrait, telemetry, disruptions, calls, berths],
  );
}
