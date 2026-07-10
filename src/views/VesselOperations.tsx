import { useEffect, useMemo, useState } from 'react';
import Panel, { PanelState } from '../components/Panel';
import VesselFilterBar from '../components/vessels/VesselFilterBar';
import VesselGrid from '../components/vessels/VesselGrid';
import VesselInspector from '../components/vessels/VesselInspector';
import { EMPTY_FILTERS, buildVesselOpsRows, filterRows } from '../domain/vesselOps';
import { useAppState } from '../state/AppState';
import type { VesselFilters } from '../domain/vesselOps';

// Plan 7.2: searchable, filterable master-detail workspace over the vessel
// call schedule, with a right-side inspector for the selected vessel.
export default function VesselOperations() {
  const { calls, vessels, derived, demo } = useAppState();
  const [filters, setFilters] = useState<VesselFilters>(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The scripted demo focuses the fixture vessel when its step opens.
  useEffect(() => {
    if (demo.focusCallId) setSelectedId(demo.focusCallId);
  }, [demo.focusCallId]);

  const rows = useMemo(
    () => buildVesselOpsRows(calls, vessels, derived.metrics.estimatedWaitHours),
    [calls, vessels, derived.metrics.estimatedWaitHours],
  );
  const filtered = useMemo(() => filterRows(rows, filters), [rows, filters]);
  const selected = filtered.find((r) => r.call.id === selectedId) ?? rows.find((r) => r.call.id === selectedId) ?? null;

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-none flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1">
        <Panel
          title={`Vessel calls (${filtered.length} of ${rows.length})`}
          actions={
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Vessel feed: {vessels.length} simulated vessel{vessels.length === 1 ? '' : 's'} tracked
            </span>
          }
        >
          <div className="space-y-3">
            <VesselFilterBar filters={filters} onChange={setFilters} />
            <VesselGrid rows={filtered} selectedId={selectedId} onSelect={setSelectedId} />
          </div>
        </Panel>
      </div>

      <aside className="w-full shrink-0 xl:w-96 2xl:w-[28rem]">
        <Panel title="Vessel inspector">
          {selected ? (
            <VesselInspector row={selected} />
          ) : (
            <PanelState text="Select a vessel call to inspect its cargo, exposure, and intervention options." />
          )}
        </Panel>
      </aside>
    </div>
  );
}
