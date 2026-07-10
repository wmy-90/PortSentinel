import Panel from './Panel';
import ScenarioBuilder from './ScenarioBuilder';
import SourceTag from './SourceTag';
import { useAppState } from '../state/AppState';
import type { CargoUrgency, WeatherRisk } from '../domain/types';

const URGENCIES: CargoUrgency[] = ['Normal', 'High', 'Critical'];
const WEATHER_RISKS: WeatherRisk[] = ['Low', 'Medium', 'High'];

const selectClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800';

// Scenario switcher and simulation sliders. Scenario baselines are authored
// fixtures, so the whole control set carries a Simulated tag.
export default function ScenarioControls() {
  const { scenario, disruptions } = useAppState();
  const activeEvent =
    disruptions.find((d) => d.severity === 'red' || d.severity === 'orange') ?? disruptions[0];

  return (
    <Panel title="Scenario and simulation" actions={<SourceTag variant="simulated" />}>
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">Scenario</span>
          <select
            value={scenario.activeName}
            onChange={(e) => scenario.selectScenario(e.target.value)}
            className={selectClass}
          >
            {scenario.scenarios.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
                {s.custom ? ' (custom)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Berth wait override: {scenario.sim.berthWaitHours ?? scenario.active.berthWait}h
          </span>
          <input
            type="range"
            min={0}
            max={48}
            step={1}
            value={scenario.sim.berthWaitHours ?? scenario.active.berthWait}
            onChange={(e) => scenario.updateSim({ berthWaitHours: Number(e.target.value) })}
            className="mt-1 w-full"
            aria-label="Berth wait hours override"
          />
        </label>
        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Inventory days override: {scenario.sim.inventoryDays ?? scenario.active.inventoryDays}
          </span>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={scenario.sim.inventoryDays ?? scenario.active.inventoryDays}
            onChange={(e) => scenario.updateSim({ inventoryDays: Number(e.target.value) })}
            className="mt-1 w-full"
            aria-label="Inventory days override"
          />
        </label>
        <div className="flex gap-3">
          <label className="block flex-1 text-sm">
            <span className="text-slate-600 dark:text-slate-400">Cargo urgency</span>
            <select
              value={scenario.sim.cargoUrgency ?? ''}
              onChange={(e) =>
                scenario.updateSim({ cargoUrgency: e.target.value === '' ? null : (e.target.value as CargoUrgency) })
              }
              className={selectClass}
            >
              <option value="">Scenario default</option>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label className="block flex-1 text-sm">
            <span className="text-slate-600 dark:text-slate-400">Weather risk</span>
            <select
              value={scenario.sim.weatherRisk ?? ''}
              onChange={(e) =>
                scenario.updateSim({ weatherRisk: e.target.value === '' ? null : (e.target.value as WeatherRisk) })
              }
              className={selectClass}
            >
              <option value="">Scenario default</option>
              {WEATHER_RISKS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={scenario.resetSim}
            disabled={!scenario.simActive}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-slate-700"
          >
            Reset overrides
          </button>
          <button
            type="button"
            onClick={() => activeEvent && scenario.loadDisruptionAsScenario(activeEvent)}
            disabled={!activeEvent}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-slate-700"
          >
            Load live event as scenario
          </button>
        </div>
        <ScenarioBuilder />
      </div>
    </Panel>
  );
}
