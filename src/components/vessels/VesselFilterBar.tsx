import { Search } from 'lucide-react';
import type { AttributeFilter, StatusFilter, VesselFilters } from '../../domain/vesselOps';

const STATUS_CHIPS: { id: StatusFilter; label: string }[] = [
  { id: 'arriving', label: 'Arriving' },
  { id: 'berthed', label: 'Berthed' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'delayed', label: 'Delayed' },
];

const ATTRIBUTE_CHIPS: { id: AttributeFilter; label: string }[] = [
  { id: 'medical', label: 'Medical cargo' },
  { id: 'reefer', label: 'Reefer cargo' },
  { id: 'highPriority', label: 'High priority' },
];

interface VesselFilterBarProps {
  filters: VesselFilters;
  onChange: (filters: VesselFilters) => void;
}

function chipClass(active: boolean): string {
  return `rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
    active
      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
      : 'border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-400'
  }`;
}

export default function VesselFilterBar({ filters, onChange }: VesselFilterBarProps) {
  function toggle<T>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  }

  return (
    <div className="space-y-2">
      <label className="relative block">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
          placeholder="Search vessel, cargo, or berth"
          aria-label="Search vessels"
          className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
        />
      </label>
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_CHIPS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filters.statuses.includes(id)}
            onClick={() => onChange({ ...filters, statuses: toggle(filters.statuses, id) })}
            className={chipClass(filters.statuses.includes(id))}
          >
            {label}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
        {ATTRIBUTE_CHIPS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filters.attributes.includes(id)}
            onClick={() => onChange({ ...filters, attributes: toggle(filters.attributes, id) })}
            className={chipClass(filters.attributes.includes(id))}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
