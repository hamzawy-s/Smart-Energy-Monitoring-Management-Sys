import type { DashboardAlert } from '../types/alarms';
import type { AlarmThresholdConfig } from '../types/alarms';
import type { Esp32StatusResponse, TelemetrySource } from '../types/telemetry';
import { evaluateDashboardThresholds } from '../utils/telemetryLogic';

const ALERT_DEDUP_WINDOW_MS = 15_000;

export function processThresholdAlerts(
  existingAlerts: DashboardAlert[],
  status: Esp32StatusResponse | null,
  config: AlarmThresholdConfig,
  source: TelemetrySource,
  now = Date.now()
): {
  nextAlerts: DashboardAlert[];
  newlyAdded: DashboardAlert[];
  overallSeverity: 'normal' | 'warning' | 'critical';
} {
  const { overallSeverity, triggered } = evaluateDashboardThresholds(
    status,
    config,
    source,
    now
  );

  if (triggered.length === 0) {
    return { nextAlerts: existingAlerts, newlyAdded: [], overallSeverity };
  }

  const newlyAdded: DashboardAlert[] = [];
  for (const candidate of triggered) {
    const recentSame = existingAlerts.find(
      (a) =>
        a.type === candidate.type &&
        a.severity === candidate.severity &&
        !a.acknowledged &&
        now - a.timestamp < ALERT_DEDUP_WINDOW_MS
    );
    if (!recentSame) {
      newlyAdded.push({
        ...candidate,
        id: `alt-${now}-${candidate.type}-${Math.random().toString(36).slice(2, 6)}`,
        acknowledged: false,
      });
    }
  }

  if (newlyAdded.length === 0) {
    return { nextAlerts: existingAlerts, newlyAdded: [], overallSeverity };
  }

  const nextAlerts = [...newlyAdded, ...existingAlerts].slice(0, 500);
  return { nextAlerts, newlyAdded, overallSeverity };
}
