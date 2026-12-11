import { useMemo } from 'react';
import type {
  CommunicationProtocol,
  ConnectionStatus,
  DeviceErrorDetail,
  MqttConnectionMeta,
  OperatingMode,
} from '../types/device';
import type { Esp32StatusResponse } from '../types/telemetry';

export interface ConnectionSummary {
  restStatus: ConnectionStatus;
  mqttStatus: ConnectionStatus;
  deviceOnline: boolean | null;
  hlwStatus: 'linked' | 'unlinked' | 'unavailable';
  activeTransportLabel: string;
  isLiveTelemetryValid: boolean;
  lastError: DeviceErrorDetail | null;
}

export function useConnectionStatus(params: {
  mode: OperatingMode;
  protocol: CommunicationProtocol;
  restStatus: ConnectionStatus;
  restError: DeviceErrorDetail | null;
  mqttMeta: MqttConnectionMeta;
  currentTelemetry: Esp32StatusResponse | null;
  deviceOnline: boolean | null;
  telemetryStale?: boolean;
}): ConnectionSummary {
  const { mode, protocol, restStatus, restError, mqttMeta, currentTelemetry, deviceOnline } =
    params;
  const telemetryStale = params.telemetryStale ?? false;

  return useMemo(() => {
    const activeTransportStatus = protocol === 'rest' ? restStatus : mqttMeta.status;
    const isLiveTelemetryValid =
      (mode === 'demo' ? restStatus === 'connected' : activeTransportStatus === 'connected') &&
      currentTelemetry !== null &&
      deviceOnline !== false &&
      !(mode === 'live' && protocol === 'mqtt' && telemetryStale);

    let hlwStatus: 'linked' | 'unlinked' | 'unavailable' = 'unavailable';
    if (isLiveTelemetryValid && currentTelemetry) {
      hlwStatus = currentTelemetry.linked ? 'linked' : 'unlinked';
    }

    const activeTransportLabel =
      mode === 'demo'
        ? protocol === 'rest'
          ? 'DEMO (Simulated HTTP REST)'
          : 'DEMO (Simulated MQTT)'
        : protocol === 'rest'
          ? 'LIVE HTTP REST (Port 80)'
          : 'LIVE MQTT Broker';

    const lastError = protocol === 'rest' ? restError : mqttMeta.error;

    return {
      restStatus,
      mqttStatus: mqttMeta.status,
      deviceOnline,
      hlwStatus,
      activeTransportLabel,
      isLiveTelemetryValid,
      lastError,
    };
  }, [mode, protocol, restStatus, restError, mqttMeta, currentTelemetry, deviceOnline]);
}
