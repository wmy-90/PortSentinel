import { describe, expect, it } from 'vitest';
import { ALERTS_MAX, alertOriginLabel, appendAlert, thresholdAlert } from '../../src/domain/alerts';
import type { ThresholdAlert } from '../../src/domain/alerts';

const NOW = new Date('2026-07-05T04:00:00Z');

describe('thresholdAlert', () => {
  it('fires on the first evaluation when risk is already High or Critical', () => {
    expect(thresholdAlert(null, 'High', 81, NOW)?.level).toBe('High');
    expect(thresholdAlert(null, 'Critical', 98, NOW)?.level).toBe('Critical');
  });

  it('stays silent below High', () => {
    expect(thresholdAlert(null, 'Medium', 55, NOW)).toBeNull();
    expect(thresholdAlert('Low', 'Medium', 55, NOW)).toBeNull();
  });

  it('fires when risk escalates into a higher band', () => {
    const alert = thresholdAlert('Medium', 'Critical', 98, NOW);
    expect(alert?.level).toBe('Critical');
    expect(alert?.message).toContain('98/100');
  });

  it('stays silent on same-level moves and de-escalation', () => {
    expect(thresholdAlert('High', 'High', 84, NOW)).toBeNull();
    expect(thresholdAlert('Critical', 'High', 80, NOW)).toBeNull();
  });

  it('carries the scenario active when it fired', () => {
    const alert = thresholdAlert(null, 'High', 81, NOW, { name: 'Typhoon Yagi', live: false });
    expect(alert?.scenarioContext).toEqual({ name: 'Typhoon Yagi', live: false });
    expect(thresholdAlert(null, 'High', 81, NOW)?.scenarioContext).toBeUndefined();
  });
});

describe('alertOriginLabel', () => {
  const fired = thresholdAlert(null, 'High', 81, NOW, { name: 'Typhoon Yagi', live: false }) as ThresholdAlert;

  it('labels a toast once its origin scenario is no longer active', () => {
    expect(alertOriginLabel(fired, 'Baseline Operations')).toBe('from scenario: Typhoon Yagi');
  });

  it('stays silent while the origin scenario is still active or the alert is unstamped', () => {
    expect(alertOriginLabel(fired, 'Typhoon Yagi')).toBeNull();
    const unstamped = thresholdAlert(null, 'High', 81, NOW) as ThresholdAlert;
    expect(alertOriginLabel(unstamped, 'Baseline Operations')).toBeNull();
  });
});

describe('appendAlert', () => {
  it('bounds the alert list', () => {
    let alerts: ThresholdAlert[] = [];
    for (let i = 0; i < ALERTS_MAX + 5; i++) {
      alerts = appendAlert(alerts, {
        id: `a-${i}`,
        level: 'High',
        riskTotal: 75,
        message: 'test',
        at: NOW.toISOString(),
      });
    }
    expect(alerts).toHaveLength(ALERTS_MAX);
    expect(alerts[0]?.id).toBe('a-5');
  });
});
