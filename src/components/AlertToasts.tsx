import { X } from 'lucide-react';
import { alertOriginLabel } from '../domain/alerts';
import { useAppState } from '../state/AppState';

// Global risk-threshold toasts, rendered once at the shell level so alerts
// surface on every view.
export default function AlertToasts() {
  const { alerts, dismissAlert, scenario } = useAppState();
  if (alerts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 space-y-2" aria-live="polite">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          role="alert"
          className="pointer-events-auto flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm shadow-lg dark:border-amber-700 dark:bg-amber-950"
        >
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
              Risk threshold: {alert.level}
              {alertOriginLabel(alert, scenario.active.name) && (
                <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium dark:bg-amber-900">
                  {alertOriginLabel(alert, scenario.active.name)}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-amber-700 dark:text-amber-400">{alert.message}</p>
          </div>
          <button
            type="button"
            onClick={() => dismissAlert(alert.id)}
            aria-label="Dismiss alert"
            className="mt-0.5 text-amber-700 dark:text-amber-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
