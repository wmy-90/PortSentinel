import { useEffect, useMemo, useState } from 'react';
import { SIM_TICK_MS, simulateVessels } from '../domain/simulation/vesselSim';
import type { Vessel } from '../domain/types';

// Animates the deterministic vessel simulation: a 5s clock plus a pure
// derive. No accumulated refs or sockets, so StrictMode double-mounts are
// trivially safe, and no AI call ever runs in this tick (hard constraint 1).
export function useSimulatedVessels(): Vessel[] {
  const [atMs, setAtMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setAtMs(Date.now()), SIM_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return useMemo(() => simulateVessels(atMs), [atMs]);
}
