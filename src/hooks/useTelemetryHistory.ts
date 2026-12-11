import { useCallback, useEffect, useState } from 'react';
import {
  clearPersistedHistory,
  fetchServerPersistedState,
  loadLocalHistory,
  saveLocalHistory,
  syncSampleToServer,
} from '../services/historyService';
import type { TelemetrySample } from '../types/telemetry';
import { appendCircularTelemetry } from '../utils/telemetryLogic';

export function useTelemetryHistory(maxPoints: number, retentionHours: number) {
  const [history, setHistory] = useState<TelemetrySample[]>(() => loadLocalHistory());
  const [hydratedFromServer, setHydratedFromServer] = useState(false);

  useEffect(() => {
    let active = true;
    fetchServerPersistedState().then(({ history: serverHistory }) => {
      if (!active) return;
      if (serverHistory && serverHistory.length > 0) {
        setHistory((prev) => {
          const merged = new Map<string, TelemetrySample>();
          for (const item of [...serverHistory, ...prev]) {
            if (item && typeof item.receivedAt === 'number' && item.valid) {
              merged.set(`${item.receivedAt}-${item.id}`, item);
            }
          }
          const sorted = Array.from(merged.values())
            .sort((a, b) => a.receivedAt - b.receivedAt)
            .slice(-maxPoints);
          saveLocalHistory(sorted);
          return sorted;
        });
      }
      setHydratedFromServer(true);
    });
    return () => {
      active = false;
    };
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
          void syncSampleToServer(sample);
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
    hydratedFromServer,
    recordSample,
    clearHistory,
  };
}
