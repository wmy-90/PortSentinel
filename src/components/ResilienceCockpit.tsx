import Gauge from './Gauge';
import Panel, { PanelState } from './Panel';
import Sparkline from './Sparkline';
import SourceTag from './SourceTag';
import { filterLiveHistory } from '../domain/history';
import { useNarration } from '../hooks/useNarration';
import { useAppState } from '../state/AppState';

interface ResilienceCockpitProps {
  darkMode: boolean;
}

// Flagship 1 (plan 8): deterministic resilience index with trend and a
// one-line AI narration of the last move. The gauge and sparkline are
// Computed; only the narration line is AI-generated and labelled as such.
export default function ResilienceCockpit({ darkMode }: ResilienceCockpitProps) {
  const { derived, history } = useAppState();
  const narration = useNarration(derived.resilience, derived.metrics.riskTotal);
  // Baseline snapshots only: the sparkline is a baseline trend, not a drill
  // replay of scenario-overridden values.
  const trend = filterLiveHistory(history).slice(-48).map((s) => s.resilience);

  return (
    <Panel title="Port resilience" actions={<SourceTag variant="computed" />}>
      <div className="flex flex-col items-center">
        <Gauge value={derived.resilience.total} level={derived.resilience.level} darkMode={darkMode} />
        <div className="mt-1 grid w-full grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>Risk pressure: {derived.resilience.components.riskPressure}</span>
          <span>Occupancy: {derived.resilience.components.occupancyPressure}</span>
          <span>Queue: {derived.resilience.components.queuePressure}</span>
          <span>Disruptions: {derived.resilience.components.disruptionPressure}</span>
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Trend (baseline snapshots)</p>
        <Sparkline values={trend} darkMode={darkMode} />
      </div>

      <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Last move{narration.move ? ` (${narration.move})` : ''}
          </p>
          <SourceTag variant="ai" />
        </div>
        <div className="mt-1 text-sm">
          {narration.status === 'ready' && narration.text ? (
            <p>{narration.text}</p>
          ) : narration.status === 'loading' ? (
            <PanelState text="Narrating the last move..." />
          ) : narration.status === 'unavailable' ? (
            <PanelState text="AI narration unavailable; deterministic values above are unaffected." />
          ) : (
            <PanelState text="Waiting for the next index move." />
          )}
        </div>
      </div>
    </Panel>
  );
}
