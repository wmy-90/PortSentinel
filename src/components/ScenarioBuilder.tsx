import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BUILT_IN_SCENARIOS } from '../data/scenarios';
import { draftToScenario, validateScenarioDraft } from '../domain/scenario';
import { useAppState } from '../state/AppState';
import type { ScenarioDraft } from '../domain/scenario';
import type { CargoUrgency, WeatherRisk } from '../domain/types';

const EMPTY_DRAFT: ScenarioDraft = {
  name: '',
  berthWait: 12,
  inventoryDays: 5,
  cargoUrgency: 'Normal',
  weatherRisk: 'Low',
  cargoType: '',
  alternatePort: '',
};

const RESERVED_NAMES = BUILT_IN_SCENARIOS.map((s) => s.name);
const URGENCIES: CargoUrgency[] = ['Normal', 'High', 'Critical'];
const WEATHER_RISKS: WeatherRisk[] = ['Low', 'Medium', 'High'];

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800';

// Scenario builder (plan 5.4): authors custom scenarios that persist locally
// and appear in the switcher. Built-in names are reserved so the scripted
// demo scenario can never be shadowed by a custom one.
export default function ScenarioBuilder() {
  const { scenario } = useAppState();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ScenarioDraft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  const customScenarios = scenario.scenarios.filter((s) => s.custom);

  function submit() {
    const problem = validateScenarioDraft(draft, RESERVED_NAMES);
    if (problem) {
      setError(problem);
      return;
    }
    const created = draftToScenario(draft);
    scenario.saveCustomScenario(created);
    scenario.selectScenario(created.name);
    setDraft(EMPTY_DRAFT);
    setError(null);
    setOpen(false);
  }

  return (
    <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? 'Close scenario builder' : 'New custom scenario'}
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="text-slate-600 dark:text-slate-400">Name</span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. Monsoon Drill"
              aria-label="Scenario name"
              className={inputClass}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Berth wait (h)</span>
              <input
                type="number"
                min={0}
                max={72}
                value={draft.berthWait}
                onChange={(e) => setDraft({ ...draft, berthWait: Number(e.target.value) })}
                aria-label="Berth wait hours"
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Inventory (days)</span>
              <input
                type="number"
                min={0}
                max={14}
                step={0.5}
                value={draft.inventoryDays}
                onChange={(e) => setDraft({ ...draft, inventoryDays: Number(e.target.value) })}
                aria-label="Inventory days"
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Cargo urgency</span>
              <select
                value={draft.cargoUrgency}
                onChange={(e) => setDraft({ ...draft, cargoUrgency: e.target.value as CargoUrgency })}
                className={inputClass}
              >
                {URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Weather risk</span>
              <select
                value={draft.weatherRisk}
                onChange={(e) => setDraft({ ...draft, weatherRisk: e.target.value as WeatherRisk })}
                className={inputClass}
              >
                {WEATHER_RISKS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Cargo type</span>
              <input
                type="text"
                value={draft.cargoType}
                onChange={(e) => setDraft({ ...draft, cargoType: e.target.value })}
                placeholder="Mixed containerised cargo"
                aria-label="Cargo type"
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-600 dark:text-slate-400">Alternate port</span>
              <input
                type="text"
                value={draft.alternatePort}
                onChange={(e) => setDraft({ ...draft, alternatePort: e.target.value })}
                placeholder="Port Klang"
                aria-label="Alternate port"
                className={inputClass}
              />
            </label>
          </div>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <button
            type="button"
            onClick={submit}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900"
          >
            Save scenario
          </button>
        </div>
      )}

      {customScenarios.length > 0 && (
        <ul className="mt-3 space-y-1">
          {customScenarios.map((s) => (
            <li key={s.name} className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="truncate" title={s.name}>
                {s.name}
              </span>
              <button
                type="button"
                onClick={() => scenario.deleteCustomScenario(s.name)}
                aria-label={`Delete scenario ${s.name}`}
                className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
