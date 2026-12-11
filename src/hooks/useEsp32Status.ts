import { useCallback, useEffect, useRef, useState } from 'react';
import { processThresholdAlerts } from '../services/alertService';
import {
  createInitialDemoState,
  stepDemoSimulation,
  type DemoSimulationState,
} from '../services/demoService';
import {
  authenticateEsp32Session,
  fetchEsp32Status,
  resetEsp32Energy,
  setEsp32RelayVerified,
  verifyServerProxyReachability,
  type RestApiConfig,
  type ServerProxyCheckResult,
} from '../services/esp32RestApi';
import {
  fetchServerPersistedState,
  loadLocalAlerts,
  loadLocalSettings,
  saveLocalAlerts,
  saveLocalSettings,
  syncAlertsToServer,
  syncSettingsToServer,
} from '../services/historyService';
import { Esp32MqttAdapter } from '../services/mqttAdapter';
import type { DashboardAlert } from '../types/alarms';
import type { AppSettings } from '../types/configuration';
import type {
  ConnectionStatus,
  DeviceErrorDetail,
  MqttConnectionMeta,
  OperatingMode,
  RelayCommandRecord,
} from '../types/device';
import type {
  DemoFaultScenario,
  Esp32StatusResponse,
  TelemetrySample,
} from '../types/telemetry';
import { buildMqttTopics } from '../utils/telemetryLogic';
import { useConnectionStatus } from './useConnectionStatus';
import { useTelemetryHistory } from './useTelemetryHistory';

export function useEsp32Status() {
  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [mode, setMode] = useState<OperatingMode>('demo');
  const [current, setCurrent] = useState<Esp32StatusResponse | null>(null);
  const [previous, setPrevious] = useState<Esp32StatusResponse | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);

  const [restStatus, setRestStatus] = useState<ConnectionStatus>('connected');
  const [restError, setRestError] = useState<DeviceErrorDetail | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [proxyConfiguredOnServer, setProxyConfiguredOnServer] = useState(false);
  const [proxyIsPrivateLan, setProxyIsPrivateLan] = useState(false);
  const [proxyCheckResult, setProxyCheckResult] = useState<ServerProxyCheckResult | null>(null);

  const [mqttMeta, setMqttMeta] = useState<MqttConnectionMeta>({
    status: 'not_configured',
    brokerUrl: settings.mqttBrokerUrl,
    lastMessageAt: null,
    reconnectAttempts: 0,
    error: null,
    subscribedTopics: [],
    publishedCommands: 0,
  });

  const [demoState, setDemoState] = useState<DemoSimulationState>(() =>
    createInitialDemoState()
  );
  const demoStateRef = useRef(demoState);
  demoStateRef.current = demoState;

  const [alerts, setAlerts] = useState<DashboardAlert[]>(() => loadLocalAlerts());
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;

  const [relayPending, setRelayPending] = useState(false);
  const [requestedRelayState, setRequestedRelayState] = useState<boolean | null>(null);
  const [lastRelayCommand, setLastRelayCommand] = useState<RelayCommandRecord | null>(null);
  const [relayHistory, setRelayHistory] = useState<RelayCommandRecord[]>([]);
  const [resetPending, setResetPending] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  const mqttAdapterRef = useRef<Esp32MqttAdapter | null>(null);

  const { history, clearHistory, recordSample } = useTelemetryHistory(
    settings.maxHistoryPoints,
    settings.retentionHours
  );

  // Sync theme to document.documentElement
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Hydrate alerts, settings, and server proxy capability
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            proxyConfigured?: boolean;
            proxyIsPrivateLan?: boolean;
          } | null
        ) => {
          if (!active || !data) return;
          setProxyConfiguredOnServer(Boolean(data.proxyConfigured));
          setProxyIsPrivateLan(Boolean(data.proxyIsPrivateLan));
        }
      )
      .catch(() => {});

    fetchServerPersistedState().then(({ alerts: serverAlerts, settings: serverSettings }) => {
      if (!active) return;
      if (serverAlerts && serverAlerts.length > 0 && alertsRef.current.length === 0) {
        setAlerts(serverAlerts);
        saveLocalAlerts(serverAlerts);
      }
      if (serverSettings) {
        setSettings((prev) => {
          const merged = {
            ...prev,
            ...serverSettings,
            alarms: { ...prev.alarms, ...((serverSettings as Partial<AppSettings>).alarms ?? {}) },
          };
          saveLocalSettings(merged);
          return merged;
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Track tab visibility to pause/reduce background polling
  useEffect(() => {
    const onVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        alarms: patch.alarms ? { ...prev.alarms, ...patch.alarms } : prev.alarms,
      };
      saveLocalSettings(next);
      void syncSettingsToServer(next);
      return next;
    });
  }, []);

  const ingestMeasurement = useCallback(
    (
      status: Esp32StatusResponse,
      source: TelemetrySample['source'],
      receivedAt = Date.now()
    ) => {
      setCurrent((prev) => {
        if (prev) setPrevious(prev);
        return status;
      });
      setLastUpdatedAt(receivedAt);

      const sample: TelemetrySample = {
        id: `${receivedAt}-${Math.random().toString(36).slice(2, 6)}`,
        receivedAt,
        source,
        data: status,
        valid: status.linked,
      };
      recordSample(sample);

      const { nextAlerts, newlyAdded } = processThresholdAlerts(
        alertsRef.current,
        status,
        settings.alarms,
        source,
        receivedAt
      );
      if (newlyAdded.length > 0) {
        setAlerts(nextAlerts);
        saveLocalAlerts(nextAlerts);
        void syncAlertsToServer(nextAlerts);
      }
    },
    [recordSample, settings.alarms]
  );

  const restConfig: RestApiConfig = {
    baseUrl: settings.esp32BaseUrl,
    useSameOriginProxy: settings.useSameOriginProxy,
    timeoutMs: settings.connectionTimeoutMs,
  };

  // Poll loop for DEMO MODE and LIVE REST MODE
  useEffect(() => {
    let cancelled = false;

    if (mode === 'demo') {
      const runDemoTick = () => {
        if (cancelled) return;
        const { nextState, status, apiOk, errorText } = stepDemoSimulation(
          demoStateRef.current,
          settings.pollingIntervalMs
        );
        setDemoState(nextState);
        if (!apiOk || !status) {
          setRestStatus('disconnected');
          setRestError({
            kind: 'network',
            message: errorText ?? 'Simulated API failure',
            timestamp: Date.now(),
          });
          setCurrent(null);
          return;
        }
        setRestStatus('connected');
        setRestError(null);
        setLastLatencyMs(12);
        ingestMeasurement(status, 'demo', Date.now());
      };

      runDemoTick();
      const intervalMs = isPageVisible
        ? Math.max(500, settings.pollingIntervalMs)
        : Math.max(5000, settings.pollingIntervalMs * 4);
      const timer = setInterval(runDemoTick, intervalMs);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }

    // LIVE MODE with HTTP REST
    if (settings.communicationProtocol === 'rest') {
      const pollRest = async () => {
        if (cancelled) return;
        const res = await fetchEsp32Status(restConfig);
        if (cancelled) return;
        setLastLatencyMs(res.latencyMs);

        if (!res.ok || !res.data) {
          const kind = res.error?.kind ?? 'network';
          setRestStatus(
            kind === 'cors'
              ? 'cors_blocked'
              : kind === 'auth'
                ? 'auth_required'
                : kind === 'timeout'
                  ? 'timeout'
                  : kind === 'not_configured'
                    ? 'not_configured'
                    : 'disconnected'
          );
          if (kind === 'auth') setIsAuthenticated(false);
          setRestError(res.error);
          // Never display 0 as a valid measurement when API fails
          setCurrent(null);
          return;
        }

        setRestStatus('connected');
        setRestError(null);
        setIsAuthenticated(true);
        ingestMeasurement(res.data, 'live_rest', Date.now());
      };

      setRestStatus('connecting');
      void pollRest();
      const intervalMs = isPageVisible
        ? Math.max(500, settings.pollingIntervalMs)
        : Math.max(5000, settings.pollingIntervalMs * 4);
      const timer = setInterval(() => {
        void pollRest();
      }, intervalMs);

      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [
    mode,
    settings.communicationProtocol,
    settings.esp32BaseUrl,
    settings.useSameOriginProxy,
    settings.connectionTimeoutMs,
    settings.pollingIntervalMs,
    isPageVisible,
    ingestMeasurement,
  ]);

  // MQTT Adapter lifecycle (active in LIVE MODE when protocol === 'mqtt', or when broker URL configured)
  useEffect(() => {
    if (!mqttAdapterRef.current) {
      mqttAdapterRef.current = new Esp32MqttAdapter();
    }
    const adapter = mqttAdapterRef.current;
    const topics = buildMqttTopics(settings.mqttTopicPrefix);

    if (mode !== 'live' || settings.communicationProtocol !== 'mqtt') {
      adapter.disconnect();
      setMqttMeta({
        status: settings.mqttBrokerUrl.trim() ? 'disconnected' : 'not_configured',
        brokerUrl: settings.mqttBrokerUrl,
        lastMessageAt: null,
        reconnectAttempts: 0,
        error: null,
        subscribedTopics: [topics.telemetry, topics.relayState],
        publishedCommands: 0,
      });
      return;
    }

    if (!settings.mqttBrokerUrl.trim()) {
      adapter.disconnect();
      setMqttMeta({
        status: 'not_configured',
        brokerUrl: '',
        lastMessageAt: null,
        reconnectAttempts: 0,
        error: {
          kind: 'not_configured',
          message: 'MQTT Broker WebSocket URL is not configured.',
          remediation: 'Enter a ws:// or wss:// MQTT broker URL in Settings -> Device Connection.',
          timestamp: Date.now(),
        },
        subscribedTopics: [topics.telemetry, topics.relayState],
        publishedCommands: 0,
      });
      return;
    }

    adapter.connect(
      {
        brokerUrl: settings.mqttBrokerUrl,
        clientId: settings.mqttClientId,
        topicPrefix: settings.mqttTopicPrefix,
        autoReconnect: settings.mqttAutoReconnect,
        reconnectPeriodMs: settings.mqttReconnectPeriodMs,
      },
      {
        onStatusChange: (status, error) => {
          setMqttMeta((prev) => ({
            ...prev,
            status,
            brokerUrl: settings.mqttBrokerUrl,
            error,
            subscribedTopics: [topics.telemetry, topics.relayState],
          }));
          if (status === 'disconnected' || status === 'error') {
            setCurrent(null);
          }
        },
        onTelemetry: (status, receivedAt) => {
          setMqttMeta((prev) => ({ ...prev, lastMessageAt: receivedAt, error: null }));
          ingestMeasurement(status, 'live_mqtt', receivedAt);
        },
        onRelayStateFeedback: (relay, receivedAt) => {
          setMqttMeta((prev) => ({ ...prev, lastMessageAt: receivedAt }));
          setCurrent((prev) => (prev ? { ...prev, relay } : prev));
        },
        onReconnectAttempt: () => {
          setMqttMeta((prev) => ({ ...prev, reconnectAttempts: prev.reconnectAttempts + 1 }));
        },
      }
    );

    return () => {
      adapter.disconnect();
    };
  }, [
    mode,
    settings.communicationProtocol,
    settings.mqttBrokerUrl,
    settings.mqttClientId,
    settings.mqttTopicPrefix,
    settings.mqttAutoReconnect,
    settings.mqttReconnectPeriodMs,
    ingestMeasurement,
  ]);

  const switchMode = useCallback((nextMode: OperatingMode) => {
    setMode(nextMode);
    setCurrent(null);
    setPrevious(null);
    setRestError(null);
    if (nextMode === 'live') {
      setRestStatus('connecting');
    } else {
      setRestStatus('connected');
    }
  }, []);

  const testRestConnection = useCallback(async () => {
    setRestStatus('connecting');
    const res = await fetchEsp32Status(restConfig);
    setLastLatencyMs(res.latencyMs);
    if (!res.ok || !res.data) {
      const kind = res.error?.kind ?? 'network';
      setRestStatus(
        kind === 'cors'
          ? 'cors_blocked'
          : kind === 'auth'
            ? 'auth_required'
            : kind === 'timeout'
              ? 'timeout'
              : kind === 'not_configured'
                ? 'not_configured'
                : 'disconnected'
      );
      setRestError(res.error);
      return res;
    }
    setRestStatus('connected');
    setRestError(null);
    setIsAuthenticated(true);
    if (mode === 'live') {
      ingestMeasurement(res.data, 'live_rest', Date.now());
    }
    return res;
  }, [restConfig, mode, ingestMeasurement]);

  const loginToEsp32 = useCallback(
    async (password: string) => {
      const res = await authenticateEsp32Session(restConfig, password);
      if (res.ok) {
        setIsAuthenticated(true);
        setRestError(null);
        setRestStatus('connected');
      } else {
        setIsAuthenticated(false);
        setRestError(res.error);
      }
      return res;
    },
    [restConfig]
  );

  const executeRelayCommand = useCallback(
    async (targetState: boolean): Promise<RelayCommandRecord> => {
      const cmdId = `cmd-${Date.now()}`;
      const protocol = mode === 'demo' ? 'demo' : settings.communicationProtocol;
      const pendingRecord: RelayCommandRecord = {
        id: cmdId,
        requestedState: targetState,
        protocol,
        status: 'pending',
        requestedAt: Date.now(),
      };
      setRelayPending(true);
      setRequestedRelayState(targetState);
      setLastRelayCommand(pendingRecord);

      if (mode === 'demo') {
        await new Promise((r) => setTimeout(r, 320));
        if (demoStateRef.current.scenario === 'api_disconnected') {
          const failed: RelayCommandRecord = {
            ...pendingRecord,
            status: 'failed',
            error: 'Simulated HTTP API disconnection prevented relay command verification.',
          };
          setRelayPending(false);
          setLastRelayCommand(failed);
          setRelayHistory((h) => [failed, ...h].slice(0, 25));
          return failed;
        }
        setDemoState((prev) => ({ ...prev, relay: targetState }));
        const { status } = stepDemoSimulation(
          { ...demoStateRef.current, relay: targetState },
          settings.pollingIntervalMs
        );
        if (status) {
          ingestMeasurement(status, 'demo', Date.now());
        }
        const verified: RelayCommandRecord = {
          ...pendingRecord,
          status: 'verified',
          verifiedAt: Date.now(),
          reportedRelay: targetState,
        };
        setRelayPending(false);
        setLastRelayCommand(verified);
        setRelayHistory((h) => [verified, ...h].slice(0, 25));
        return verified;
      }

      if (settings.communicationProtocol === 'mqtt') {
        const res = await mqttAdapterRef.current?.publishRelayCommand(
          targetState,
          settings.connectionTimeoutMs
        );
        setMqttMeta((prev) => ({ ...prev, publishedCommands: prev.publishedCommands + 1 }));
        const record: RelayCommandRecord =
          res && res.ok
            ? {
                ...pendingRecord,
                status: 'verified',
                verifiedAt: Date.now(),
                reportedRelay: targetState,
              }
            : {
                ...pendingRecord,
                status: res?.error?.kind === 'unconfirmed' ? 'unconfirmed' : 'failed',
                error: res?.error?.message ?? 'MQTT relay command failed.',
              };
        setRelayPending(false);
        setLastRelayCommand(record);
        setRelayHistory((h) => [record, ...h].slice(0, 25));
        return record;
      }

      // HTTP REST Relay Control + mandatory /api/status verification
      const result = await setEsp32RelayVerified(restConfig, targetState);
      if (result.statusAfter) {
        ingestMeasurement(result.statusAfter, 'live_rest', Date.now());
      }
      const record: RelayCommandRecord = result.ok
        ? {
            ...pendingRecord,
            status: 'verified',
            verifiedAt: Date.now(),
            reportedRelay: result.verifiedRelay ?? targetState,
          }
        : {
            ...pendingRecord,
            status: result.error?.kind === 'unconfirmed' ? 'unconfirmed' : 'failed',
            reportedRelay: result.verifiedRelay ?? undefined,
            error: result.error?.message ?? 'Relay command failed.',
          };
      setRelayPending(false);
      setLastRelayCommand(record);
      setRelayHistory((h) => [record, ...h].slice(0, 25));
      return record;
    },
    [mode, settings.communicationProtocol, settings.pollingIntervalMs, settings.connectionTimeoutMs, restConfig, ingestMeasurement]
  );

  const executeResetEnergy = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setResetPending(true);
    try {
      if (mode === 'demo') {
        await new Promise((r) => setTimeout(r, 250));
        setDemoState((prev) => ({
          ...prev,
          totalKwh: 0,
          todayKwh: 0,
        }));
        const nextStatus = current
          ? { ...current, total_kwh: 0, today_kwh: 0, cost: 0 }
          : null;
        if (nextStatus) {
          setCurrent(nextStatus);
        }
        return {
          ok: true,
          message: 'Simulated firmware total_kwh, today_kwh, and cost counters reset to 0.',
        };
      }

      if (settings.communicationProtocol === 'mqtt') {
        const sent = mqttAdapterRef.current?.publishResetEnergy();
        return sent
          ? {
              ok: true,
              message: 'Published energy reset command to MQTT topic.',
            }
          : {
              ok: false,
              message: 'MQTT broker is not connected.',
            };
      }

      const res = await resetEsp32Energy(restConfig);
      if (!res.ok || res.data?.status !== 'ok') {
        return {
          ok: false,
          message: res.error?.message ?? 'ESP32 /reset-energy endpoint failed.',
        };
      }
      const statusCheck = await fetchEsp32Status(restConfig);
      if (statusCheck.ok && statusCheck.data) {
        ingestMeasurement(statusCheck.data, 'live_rest', Date.now());
      }
      return {
        ok: true,
        message: 'ESP32 firmware confirmed energy counters reset (/reset-energy -> status: ok).',
      };
    } finally {
      setResetPending(false);
    }
  }, [mode, settings.communicationProtocol, restConfig, current, ingestMeasurement]);

  const setDemoFaultScenario = useCallback((scenario: DemoFaultScenario) => {
    setDemoState((prev) => {
      if (scenario === 'learning_reset') {
        return { ...prev, scenario: 'nominal', mlCount: 0, aiReady: false };
      }
      return { ...prev, scenario };
    });
  }, []);

  const acknowledgeAlert = useCallback((alertId: string) => {
    setAlerts((prev) => {
      const next = prev.map((a) =>
        a.id === alertId ? { ...a, acknowledged: true, acknowledgedAt: Date.now() } : a
      );
      saveLocalAlerts(next);
      void syncAlertsToServer(next);
      return next;
    });
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    const now = Date.now();
    setAlerts((prev) => {
      const next = prev.map((a) =>
        a.acknowledged ? a : { ...a, acknowledged: true, acknowledgedAt: now }
      );
      saveLocalAlerts(next);
      void syncAlertsToServer(next);
      return next;
    });
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
    saveLocalAlerts([]);
    void syncAlertsToServer([]);
  }, []);

  const checkServerProxyReachability = useCallback(async () => {
    const res = await verifyServerProxyReachability();
    setProxyCheckResult(res);
    setProxyConfiguredOnServer(res.configured);
    setProxyIsPrivateLan(res.isPrivateLan);
    return res;
  }, []);

  const connectionSummary = useConnectionStatus({
    mode,
    protocol: settings.communicationProtocol,
    restStatus,
    restError,
    mqttMeta,
    currentTelemetry: current,
  });

  return {
    settings,
    updateSettings,
    mode,
    switchMode,
    current,
    previous,
    lastUpdatedAt,
    lastLatencyMs,
    history,
    clearHistory,
    restStatus,
    restError,
    isAuthenticated,
    proxyConfiguredOnServer,
    proxyIsPrivateLan,
    proxyCheckResult,
    checkServerProxyReachability,
    mqttMeta,
    connectionSummary,
    demoScenario: demoState.scenario,
    setDemoFaultScenario,
    testRestConnection,
    loginToEsp32,
    relayPending,
    requestedRelayState,
    lastRelayCommand,
    relayHistory,
    executeRelayCommand,
    resetPending,
    executeResetEnergy,
    alerts,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearAlerts,
  };
}
