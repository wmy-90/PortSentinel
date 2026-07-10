import SourceTag from './SourceTag';
import type { SourceVariant } from './SourceTag';

interface KpiCardProps {
  label: string;
  value: string;
  detail?: string;
  source: SourceVariant;
}

export default function KpiCard({ label, value, detail, source }: KpiCardProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="truncate text-xs text-slate-500 dark:text-slate-400" title={label}>
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        {detail ? (
          <p className="truncate text-xs text-slate-500 dark:text-slate-400" title={detail}>
            {detail}
          </p>
        ) : (
          <span />
        )}
        <SourceTag variant={source} />
      </div>
    </div>
  );
}
