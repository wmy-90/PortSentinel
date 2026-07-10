import SourceTag from '../SourceTag';
import type { VesselOpsRow } from '../../domain/vesselOps';
import type { RiskLevel } from '../../domain/types';

interface VesselGridProps {
  rows: VesselOpsRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const RISK_CLASSES: Record<RiskLevel, string> = {
  Low: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
  Medium: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-300',
  High: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
  Critical: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
};

function formatEta(iso: string): string {
  return new Date(iso).toLocaleString('en-SG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function VesselGrid({ rows, selectedId, onSelect }: VesselGridProps) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">No vessel calls match the current filters.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="py-2 pr-3 font-medium">
              Vessel <SourceTag variant="simulated" className="ml-1" />
            </th>
            <th className="py-2 pr-3 font-medium">ETA</th>
            <th className="py-2 pr-3 font-medium">Berth</th>
            <th className="py-2 pr-3 font-medium">Cargo</th>
            <th className="py-2 pr-3 text-right font-medium">Containers</th>
            <th className="py-2 pr-3 text-right font-medium">
              Delay <SourceTag variant="computed" className="ml-1" />
            </th>
            <th className="py-2 pr-3 font-medium">
              Risk <SourceTag variant="computed" className="ml-1" />
            </th>
            <th className="py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const selected = row.call.id === selectedId;
            return (
              <tr
                key={row.call.id}
                onClick={() => onSelect(row.call.id)}
                aria-selected={selected}
                className={`cursor-pointer border-b border-slate-100 transition-colors dark:border-slate-800/60 ${
                  selected
                    ? 'bg-slate-100 dark:bg-slate-800'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <td className="py-2 pr-3 font-medium">{row.call.vesselName}</td>
                <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-400">{formatEta(row.call.eta)}</td>
                <td className="py-2 pr-3 tabular-nums">{row.call.assignedBerth ?? 'Unassigned'}</td>
                <td className="max-w-[180px] truncate py-2 pr-3 text-slate-600 dark:text-slate-400" title={row.call.cargo.description}>
                  {row.call.cargo.description ?? 'General cargo'}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.call.cargo.containers.toLocaleString()}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.predictedDelayHours}h</td>
                <td className="py-2 pr-3">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${RISK_CLASSES[row.cargoRisk.level]}`}>
                    {row.cargoRisk.level}
                  </span>
                </td>
                <td className="py-2 capitalize text-slate-600 dark:text-slate-400">{row.call.status}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
