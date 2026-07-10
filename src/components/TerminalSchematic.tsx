import { Anchor, Construction, Ship } from 'lucide-react';
import Panel from './Panel';
import SourceTag from './SourceTag';
import { TERMINAL_IDS } from '../domain/types';
import { useAppState } from '../state/AppState';
import type { BerthStatus, TerminalId } from '../domain/types';

const CONGESTION_THRESHOLD_PCT = 85;
const CRANE_WARNING_MOVES_PER_HOUR = 27;

function shortName(vessel: string): string {
  return vessel.replace(/^MV\s+/, '');
}

function BerthCell({ berth }: { berth: BerthStatus }) {
  if (!berth.available) {
    return (
      <div
        title={`${berth.id} unavailable${berth.unavailableUntil ? ` until ${berth.unavailableUntil}` : ''}`}
        className="flex h-12 flex-col items-center justify-center rounded border border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
      >
        <Construction className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-[10px] font-medium">{berth.id}</span>
      </div>
    );
  }
  if (berth.occupied && berth.assignedVessel) {
    return (
      <div
        title={`${berth.id}: ${berth.assignedVessel} (${berth.craneCount} cranes)`}
        className="flex h-12 flex-col items-center justify-center overflow-hidden rounded border border-sky-300 bg-sky-50 px-1 text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300"
      >
        <Ship className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="w-full truncate text-center text-[10px] font-medium">{shortName(berth.assignedVessel)}</span>
      </div>
    );
  }
  return (
    <div
      title={`${berth.id}: open (${berth.craneCount} cranes)`}
      className="flex h-12 flex-col items-center justify-center rounded border border-dashed border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500"
    >
      <span className="text-[10px] font-medium">{berth.id}</span>
      <span className="text-[10px]">open</span>
    </div>
  );
}

// Simplified operational schematic of the five Tuas terminals (plan 7.1):
// berth strip per terminal with occupancy and congestion, yard blocks, crane
// status, waiting vessels, and the disruption overlay count.
export default function TerminalSchematic() {
  const { berths, telemetry, derived, scenario } = useAppState();
  const occupancy = derived.metrics.berthOccupancyPct;
  const waitingNames = scenario.active.defaultWaitingVesselNames;
  const activeDisruptions = derived.metrics.activeDisruptions;

  return (
    <Panel title="Terminal overview" actions={<SourceTag variant="simulated" />}>
      <div className="space-y-2">
        {TERMINAL_IDS.map((terminal: TerminalId) => {
          const pct = occupancy[terminal];
          const congested = pct >= CONGESTION_THRESHOLD_PCT;
          const terminalBerths = berths.filter((b) => b.terminal === terminal);
          return (
            <div
              key={terminal}
              className={`rounded-md border p-2 ${
                congested
                  ? 'border-amber-400 bg-amber-50/50 dark:border-amber-600 dark:bg-amber-950/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold">{terminal}</span>
                <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  {congested && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                      Congested
                    </span>
                  )}
                  {pct}% occupied
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {terminalBerths.map((berth) => (
                  <BerthCell key={berth.id} berth={berth} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-md border border-slate-200 p-2 dark:border-slate-800">
          <p className="font-medium text-slate-600 dark:text-slate-400">Yard blocks</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            {TERMINAL_IDS.map((t, i) => (
              <div key={t} className="h-3 flex-1 overflow-hidden rounded-sm bg-slate-200 dark:bg-slate-800" title={`Yard block ${i + 1}`}>
                <div
                  className="h-full bg-slate-500 dark:bg-slate-400"
                  style={{ width: `${Math.min(100, telemetry.yardUtilisationPct + (i - 2) * 4)}%` }}
                />
              </div>
            ))}
            <span className="ml-1 tabular-nums text-slate-600 dark:text-slate-400">{telemetry.yardUtilisationPct}%</span>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            Cranes: {telemetry.craneProductivityMovesPerHour} moves/h
            {telemetry.craneProductivityMovesPerHour < CRANE_WARNING_MOVES_PER_HOUR && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                Below plan
              </span>
            )}
          </p>
        </div>
        <div className="rounded-md border border-slate-200 p-2 dark:border-slate-800">
          <p className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
            <Anchor className="h-3.5 w-3.5" aria-hidden="true" />
            Waiting at anchorage: {derived.metrics.waitingCount}
          </p>
          {waitingNames.length > 0 ? (
            <p className="mt-1 truncate text-slate-500 dark:text-slate-500" title={waitingNames.join(', ')}>
              {waitingNames.map(shortName).join(', ')}
            </p>
          ) : (
            <p className="mt-1 text-slate-500 dark:text-slate-500">No named waiting vessels in this scenario.</p>
          )}
          <div className="mt-1.5 text-slate-600 dark:text-slate-400">
            <span>
              Disruption overlay: {activeDisruptions} active event{activeDisruptions === 1 ? '' : 's'} tracked{' '}
              <SourceTag variant="simulated" className="ml-1" />
            </span>
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
        Berth and yard state is simulated -- operational confirmation required before acting on it.
      </p>
    </Panel>
  );
}
