import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INVENTORY_SKUS } from '../data/cargoInventory';
import { BERTHS, getTerminalTelemetry } from '../data/terminalOps';
import { getVesselCalls } from '../data/vesselCalls';
import { buildContext } from '../domain/contextBuilder';
import { estimateOptions } from '../domain/costModel';
import { calcInventoryImpacts } from '../domain/inventoryImpact';
import { optimize } from '../domain/optimizer';
import { buildVesselOpsRows } from '../domain/vesselOps';
import { applyBerthOutage } from '../domain/demoScript';
import { MOCK_DISRUPTIONS } from '../data/mockDisruptions';
import { simulateWeather } from '../domain/simulation/weatherSim';
import { useAlerts } from '../hooks/useAlerts';
import { useChat } from '../hooks/useChat';
import { useDarkMode } from '../hooks/useDarkMode';
import { useDecisions } from '../hooks/useDecisions';
import { useDemoEngine } from '../hooks/useDemoEngine';
import { useDerivedMetrics } from '../hooks/useDerivedMetrics';
import { useHistory } from '../hooks/useHistory';
import { useScenario } from '../hooks/useScenario';
import { useSimulatedVessels } from '../hooks/useSimulatedVessels';
import { useView } from '../hooks/useView';
import type { ViewId } from '../hooks/useView';
import type { WeatherPayload } from '../domain/simulation/weatherSim';
import type { DerivedMetrics } from '../domain/metrics';
import type { OptimizerResult } from '../domain/optimizer';
import type { SkuImpact } from '../domain/inventoryImpact';
import type { ThresholdAlert } from '../domain/alerts';
import type { CostModelInputs } from '../domain/costModel';
import type { DecisionDraft, TransitionPatch } from '../domain/decisions';
import type { VesselOpsRow } from '../domain/vesselOps';
import type {
  ApprovalStatus,
  BerthStatus,
  DataFreshness,
  Disruption,
  HistorySnapshot,
  InterventionDecision,
  OptionEstimates,
  TerminalTelemetry,
  Vessel,
  VesselCall,
} from '../domain/types';
import type { Feed } from '../hooks/useFeed';

const CLOCK_TICK_MS = 60_000;

export interface MpaPayload {
  available: boolean;
  fetchedAt: string;
}

export interface DisruptionsPayload {
  disruptions: Disruption[];
  fetchedAt: string;
}

export type { WeatherPayload };

// All data feeds are synthesized from the deterministic simulation; the Feed
// shape is kept so freshness assessment and panel status handling downstream
// stay unchanged.
const noop = (): void => {};
function readyFeed<T extends { fetchedAt: string }>(data: T): Feed<T> {
  return { status: 'ready', data, fetchedAt: data.fetchedAt, refresh: noop };
}

export interface AppState {
  now: Date;
  dark: boolean;
  toggleDark: () => void;
  view: ViewId;
  setView: (view: ViewId) => void;
  mpa: Feed<MpaPayload>;
  // Freshness for the simulated vessel-movements feed, kept as a distinct
  // record so the approval gate still inspects three named sources.
  mpaFreshness: DataFreshness;
  demo: ReturnType<typeof useDemoEngine>;
  scenario: ReturnType<typeof useScenario>;
  weather: Feed<WeatherPayload>;
  disruptionsFeed: Feed<DisruptionsPayload>;
  disruptions: Disruption[];
  vessels: Vessel[];
  telemetry: TerminalTelemetry;
  calls: VesselCall[];
  berths: BerthStatus[];
  derived: DerivedMetrics;
  history: HistorySnapshot[];
  alerts: ThresholdAlert[];
  dismissAlert: (id: string) => void;
  decisions: InterventionDecision[];
  proposeDecision: (draft: DecisionDraft) => InterventionDecision;
  transitionDecision: (id: string, to: ApprovalStatus, patch?: TransitionPatch) => void;
  rows: VesselOpsRow[];
  costInputs: CostModelInputs;
  optionEstimates: OptionEstimates;
  optimizer: OptimizerResult;
  skuImpacts: SkuImpact[];
  chat: ReturnType<typeof useChat>;
}

const AppStateContext = createContext<AppState | null>(null);

// Composes every shared hook exactly once so scenario, feeds, metrics, and
// the decision audit survive view switches (plan 4.1: views consume shared
// hooks; no per-view state silos).
export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const { dark, toggle: toggleDark } = useDarkMode();
  const { view, setView } = useView();
  const scenario = useScenario();
  const vessels = useSimulatedVessels();
  // Synthetic feeds advance with the 60s clock; the deterministic generators
  // make the payloads a pure function of `now`.
  const weather = useMemo(() => readyFeed(simulateWeather(now)), [now]);
  const disruptionsFeed = useMemo(
    () => readyFeed<DisruptionsPayload>({ disruptions: MOCK_DISRUPTIONS, fetchedAt: now.toISOString() }),
    [now],
  );
  const mpa = useMemo(() => readyFeed<MpaPayload>({ available: true, fetchedAt: now.toISOString() }), [now]);

  // Demo overlay: the scripted Berth 03 outage (plan 13) applies on top of
  // the simulated berth set while the demo runs.
  const [outageStartedAt, setOutageStartedAt] = useState<Date | null>(null);
  const setBerthOutage = useCallback((active: boolean) => {
    setOutageStartedAt(active ? new Date() : null);
  }, []);
  const berths = useMemo(
    () => (outageStartedAt ? applyBerthOutage(BERTHS, outageStartedAt) : BERTHS),
    [outageStartedAt],
  );

  const disruptions = useMemo(() => disruptionsFeed.data?.disruptions ?? [], [disruptionsFeed.data]);
  const liveStrait = useMemo(
    () => (weather.data?.strait ? { wind_kmh: weather.data.strait.wind_kmh, wave_m: weather.data.strait.wave_m } : null),
    [weather.data],
  );
  const telemetry = useMemo(() => getTerminalTelemetry(now), [now]);
  const calls = useMemo(() => getVesselCalls(now), [now]);

  const derived = useDerivedMetrics({
    scenario: scenario.active,
    sim: scenario.sim,
    liveStrait,
    telemetry,
    disruptions,
    calls,
    berths,
  });

  const { history, record } = useHistory(() => ({
    at: new Date().toISOString(),
    resilience: derived.metrics.resilience,
    riskTotal: derived.metrics.riskTotal,
    berthWaitHours: derived.metrics.estimatedWaitHours,
    weatherRisk: derived.effectiveInputs.weatherRisk,
    avgBerthOccupancyPct: derived.metrics.avgBerthOccupancyPct,
    disruptionCount: derived.metrics.activeDisruptions,
    scenario: scenario.active.name,
    // `live` stamp: baseline simulation active, no scenario overlay.
    live: scenario.active.liveMode === true,
  }));

  // Snapshot on change as well as on the interval; shouldSnapshot dedupes.
  const { resilience, riskTotal, estimatedWaitHours, avgBerthOccupancyPct, activeDisruptions } = derived.metrics;
  useEffect(() => {
    record();
  }, [record, resilience, riskTotal, estimatedWaitHours, avgBerthOccupancyPct, activeDisruptions]);

  const { alerts, dismiss } = useAlerts(derived.metrics.riskLevel, derived.metrics.riskTotal, {
    name: scenario.active.name,
    live: scenario.active.liveMode === true,
  });
  const { decisions, propose, transition } = useDecisions();

  // Deterministic decision models shared by Overview, Advisor, Interventions,
  // and the chat context.
  const rows = useMemo(
    () => buildVesselOpsRows(calls, vessels, derived.metrics.estimatedWaitHours),
    [calls, vessels, derived.metrics.estimatedWaitHours],
  );
  const costInputs: CostModelInputs = useMemo(
    () => ({
      effectiveBerthWait: derived.effectiveInputs.berthWait,
      effectiveWeatherRisk: derived.effectiveInputs.weatherRisk,
      inventoryDays: derived.effectiveInputs.inventoryDays,
      rerouteCost: scenario.active.rerouteCost,
      alternatePort: scenario.active.alternatePort,
    }),
    [derived.effectiveInputs, scenario.active.rerouteCost, scenario.active.alternatePort],
  );
  const optionEstimates = useMemo(() => estimateOptions(costInputs), [costInputs]);
  const optimizerResult = useMemo(() => optimize(costInputs), [costInputs]);
  const skuImpacts = useMemo(() => calcInventoryImpacts(rows, INVENTORY_SKUS), [rows]);

  // The chat instance is created below with this snapshot builder; history is
  // read through a ref to avoid a circular dependency between the two.
  const chatRef = useRef<ReturnType<typeof useChat> | null>(null);
  const buildChatSnapshot = useCallback(
    () => ({
      contextWithRetrieval: (retrievedCount: number, retrievalWeak: boolean) =>
        buildContext({
          derived,
          scenario: scenario.active,
          sim: scenario.sim,
          weather: weather.data,
          vesselCount: vessels.length,
          optionEstimates,
          optimizer: optimizerResult,
          skuImpacts,
          chatHistory: (chatRef.current?.messages ?? [])
            .filter((m) => m.status === 'done')
            .map((m) => ({ role: m.role, text: m.text })),
          retrievedCount,
          retrievalWeak,
        }),
      costInputs,
      metricsSnapshot: {
        metrics: derived.metrics,
        effectiveInputs: derived.effectiveInputs,
        resilience: derived.resilience,
        conflictFlags: derived.conflictFlags,
        feeds: {
          mode: 'deterministic-simulation',
          weather: weather.status,
          weatherFetchedAt: weather.fetchedAt,
          disruptions: disruptionsFeed.status,
          disruptionsFetchedAt: disruptionsFeed.fetchedAt,
        },
      },
      localInputs: {
        derived,
        scenarioName: scenario.active.name,
        liveMode: scenario.active.liveMode === true,
        waitingVesselNames: scenario.active.defaultWaitingVesselNames,
        vesselCount: vessels.length,
        yardUtilisationPct: telemetry.yardUtilisationPct,
        craneProductivityMovesPerHour: telemetry.craneProductivityMovesPerHour,
        trackedDisruptions: disruptions.length,
      },
    }),
    [derived, scenario.active, scenario.sim, weather, vessels.length, optionEstimates, optimizerResult, skuImpacts, costInputs, telemetry, disruptions.length, disruptionsFeed],
  );
  const chat = useChat(buildChatSnapshot);
  chatRef.current = chat;

  const mpaFreshness: DataFreshness = useMemo(
    () => ({
      source: 'Vessel movements (simulated)',
      lastUpdated: mpa.fetchedAt,
      staleAfterMinutes: 60,
      available: mpa.data?.available === true,
    }),
    [mpa.fetchedAt, mpa.data],
  );

  const demo = useDemoEngine({
    selectScenario: scenario.selectScenario,
    resetSim: scenario.resetSim,
    setView,
    setBerthOutage,
    sendQuestion: chat.send,
  });

  const value: AppState = {
    now,
    dark,
    toggleDark,
    view,
    setView,
    mpa,
    mpaFreshness,
    demo,
    scenario,
    weather,
    disruptionsFeed,
    disruptions,
    vessels,
    telemetry,
    calls,
    berths,
    derived,
    history,
    alerts,
    dismissAlert: dismiss,
    decisions,
    proposeDecision: propose,
    transitionDecision: transition,
    rows,
    costInputs,
    optionEstimates,
    optimizer: optimizerResult,
    skuImpacts,
    chat,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppState {
  const state = useContext(AppStateContext);
  if (!state) throw new Error('useAppState must be used inside AppStateProvider');
  return state;
}
