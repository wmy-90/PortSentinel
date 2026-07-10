import { useMemo } from 'react';
import KpiCard from '../components/KpiCard';
import OptimizerPanel from '../components/OptimizerPanel';
import ResilienceCockpit from '../components/ResilienceCockpit';
import ScenarioControls from '../components/ScenarioControls';
import TerminalSchematic from '../components/TerminalSchematic';
import { buildVesselOpsRows, containersAtRisk } from '../domain/vesselOps';
import { useAppState } from '../state/AppState';

// Plan 7.1: KPI summary, resilience cockpit, schematic terminal overview,
// and the deterministic decision optimizer, all fed by the shared app state.
export default function Overview() {
  const { derived, telemetry, calls, vessels, dark } = useAppState();
  const metrics = derived.metrics;

  const atRisk = useMemo(
    () => containersAtRisk(buildVesselOpsRows(calls, vessels, metrics.estimatedWaitHours)),
    [calls, vessels, metrics.estimatedWaitHours],
  );

  return (
    <div className="mx-auto max-w-7xl 2xl:max-w-none space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <KpiCard label="Resilience" value={String(metrics.resilience)} detail={derived.resilience.level} source="computed" />
        <KpiCard label="Berth occupancy" value={`${metrics.avgBerthOccupancyPct}%`} detail="5-terminal average" source="simulated" />
        <KpiCard
          label="Vessels waiting"
          value={String(metrics.waitingCount)}
          detail="Western anchorage (simulated)"
          source="simulated"
        />
        <KpiCard
          label="Avg berth wait"
          value={`${metrics.estimatedWaitHours}h`}
          detail="From simulated anchorage queue"
          source="computed"
        />
        <KpiCard label="Yard utilisation" value={`${telemetry.yardUtilisationPct}%`} detail="All yard blocks" source="simulated" />
        <KpiCard
          label="Active disruptions"
          value={String(metrics.activeDisruptions)}
          detail="Simulated regional events (red + orange)"
          source="simulated"
        />
        <KpiCard label="Containers at risk" value={atRisk.toLocaleString()} detail="High/Critical cargo exposure" source="computed" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ResilienceCockpit darkMode={dark} />
        <div className="xl:col-span-2">
          <TerminalSchematic />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ScenarioControls />
        <OptimizerPanel />
      </div>
    </div>
  );
}
