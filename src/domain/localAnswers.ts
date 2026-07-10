import type { DerivedMetrics } from './metrics';

// Deterministic answers for 'local'-routed questions: composed entirely from
// already-derived state, zero AI calls. Every answer names its provenance so
// the chat stays as honest as the dashboards.

export interface LocalAnswerInputs {
  derived: DerivedMetrics;
  scenarioName: string;
  liveMode: boolean;
  waitingVesselNames: string[];
  vesselCount: number;
  yardUtilisationPct: number;
  craneProductivityMovesPerHour: number;
  trackedDisruptions: number;
}

interface TopicRule {
  pattern: RegExp;
  answer: (i: LocalAnswerInputs) => string;
}

const occupancySource = (i: LocalAnswerInputs) => (i.liveMode ? 'simulated telemetry' : `the "${i.scenarioName}" scenario baseline`);

const RULES: TopicRule[] = [
  {
    pattern: /berth wait|waiting time|wait time/,
    answer: (i) =>
      `Effective berth wait is ${i.derived.metrics.estimatedWaitHours}h (computed from ${occupancySource(i)} plus any slider overrides).`,
  },
  {
    pattern: /risk score|risk level|\brisk\b/,
    answer: (i) =>
      `Composite risk is ${i.derived.metrics.riskTotal}/100 (${i.derived.metrics.riskLevel}), computed from berth wait ${i.derived.effectiveInputs.berthWait}h, weather ${i.derived.effectiveInputs.weatherRisk}, inventory ${i.derived.effectiveInputs.inventoryDays} days, and ${i.derived.effectiveInputs.cargoUrgency} urgency.`,
  },
  {
    pattern: /resilience/,
    answer: (i) =>
      `Port resilience is ${i.derived.metrics.resilience}/100 (${i.derived.resilience.level}). Pressures: risk ${i.derived.resilience.components.riskPressure}, occupancy ${i.derived.resilience.components.occupancyPressure}, queue ${i.derived.resilience.components.queuePressure}, disruptions ${i.derived.resilience.components.disruptionPressure}.`,
  },
  {
    pattern: /occupancy/,
    answer: (i) => {
      const o = i.derived.metrics.berthOccupancyPct;
      return `Average berth occupancy is ${i.derived.metrics.avgBerthOccupancyPct}% (T1 ${o.T1}%, T2 ${o.T2}%, T3 ${o.T3}%, T4 ${o.T4}%, T5 ${o.T5}%), from ${occupancySource(i)} -- simulated data, not a live terminal feed.`;
    },
  },
  {
    pattern: /vessels waiting|waiting vessels|queue/,
    answer: (i) =>
      `${i.derived.metrics.waitingCount} vessel${i.derived.metrics.waitingCount === 1 ? '' : 's'} waiting at the western anchorage${
        i.waitingVesselNames.length > 0 ? ` (${i.waitingVesselNames.join(', ')})` : ''
      } -- from ${occupancySource(i)}.`,
  },
  {
    pattern: /vessels tracked|ais/,
    answer: (i) =>
      `PortSentinel runs on deterministic simulated data; ${i.vesselCount} simulated vessel${i.vesselCount === 1 ? '' : 's'} are tracked around Tuas.`,
  },
  {
    pattern: /disruption/,
    answer: (i) =>
      `${i.derived.metrics.activeDisruptions} operationally active disruption${i.derived.metrics.activeDisruptions === 1 ? '' : 's'} (red or orange severity) of ${i.trackedDisruptions} tracked events in the simulated regional fixture.`,
  },
  {
    pattern: /weather|wind|wave/,
    answer: (i) => `Effective weather risk is ${i.derived.effectiveInputs.weatherRisk} (worst case across the straits, after any scenario or slider override).`,
  },
  {
    pattern: /yard/,
    answer: (i) => `Yard utilisation is ${i.yardUtilisationPct}% (simulated telemetry -- no public source exposes internal Tuas yard data).`,
  },
  {
    pattern: /crane/,
    answer: (i) => `Crane productivity is ${i.craneProductivityMovesPerHour} moves/h (simulated telemetry).`,
  },
  {
    pattern: /inventory|coverage/,
    answer: (i) => `Inventory coverage is ${i.derived.effectiveInputs.inventoryDays} days (scenario input, simulated -- no live inventory source).`,
  },
  {
    pattern: /scenario/,
    answer: (i) => `Active scenario: "${i.scenarioName}"${i.liveMode ? ' (baseline mode -- no scripted incident)' : ''}.`,
  },
];

export function answerLocally(question: string, inputs: LocalAnswerInputs): string {
  const q = question.toLowerCase();
  for (const rule of RULES) {
    if (rule.pattern.test(q)) return rule.answer(inputs);
  }
  // Generic snapshot when the lookup topic is unrecognised.
  return `Current snapshot: risk ${inputs.derived.metrics.riskTotal}/100 (${inputs.derived.metrics.riskLevel}), resilience ${inputs.derived.metrics.resilience}/100, berth wait ${inputs.derived.metrics.estimatedWaitHours}h, ${inputs.derived.metrics.waitingCount} vessels waiting, ${inputs.derived.metrics.activeDisruptions} active disruptions. Scenario: "${inputs.scenarioName}".`;
}
