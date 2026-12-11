import { useCallback, useEffect, useState } from 'react';
import {
  clearPersistedHistory,
  loadLocalHistory,
  saveLocalHistory,
} from '../services/historyService';
import type { TelemetrySample } from '../types/telemetry';
import { appendCircularTelemetry } from '../utils/telemetryLogic';

export function useTelemetryHistory(maxPoints: number, retentionHours: number) {
  const [history, setHistory] = useState<TelemetrySample[]>(() => loadLocalHistory());
  useEffect(() => {
    setHistory((prev) => prev.slice(-maxPoints));
  }, [maxPoints]);

  const recordSample = useCallback(
    (sample: TelemetrySample) => {
      if (!sample.valid || !sample.data.linked) {
        return;
      }
      const retentionMs = Math.max(1, retentionHours) * 3600 * 1000;
      setHistory((prev) => {
        const next = appendCircularTelemetry(prev, sample, maxPoints, retentionMs);
        if (next !== prev) {
          saveLocalHistory(next);
        }
        return next;
      });
    },
    [maxPoints, retentionHours]
  );

  const clearHistory = useCallback(async () => {
    setHistory([]);
    await clearPersistedHistory();
  }, []);

  return {
    history,
    hydratedFromServer: true,
    recordSample,
    clearHistory,
  };
}
