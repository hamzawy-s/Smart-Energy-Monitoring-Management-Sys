import type { AlarmThresholdConfig } from './alarms';
import type { CommunicationProtocol, NetworkMode } from './device';
export type { CommunicationProtocol };

export type AppPageId =
  | 'overview'
  | 'monitoring'
  | 'analytics'
  | 'load-control'
  | 'anomaly-detection'
  | 'alarms'
  | 'devices'
  | 'architecture'
  | 'reports'
  | 'settings';

export type CurrencyCode = 'EGP' | 'USD' | 'EUR';

export interface AppSettings {
  esp32BaseUrl: string;
  useSameOriginProxy: boolean;
  connectionTimeoutMs: number;
  pollingIntervalMs: number;
  communicationProtocol: CommunicationProtocol;
  mqttBrokerUrl: string;
  mqttClientId: string;
  mqttTopicPrefix: string;
  mqttAutoReconnect: boolean;
  mqttReconnectPeriodMs: number;
  tariffPerKwh: number;
  currency: CurrencyCode;
  retentionHours: number;
  maxHistoryPoints: number;
  theme: 'light' | 'dark';
  networkMode: NetworkMode;
  alarms: AlarmThresholdConfig;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  esp32BaseUrl: '',
  useSameOriginProxy: false,
  connectionTimeoutMs: 4000,
  pollingIntervalMs: 1000,
  communicationProtocol: 'mqtt',
  mqttBrokerUrl: '',
  mqttClientId: 'smart-systems-dashboard',
  mqttTopicPrefix: 'uge/smart-energy/esp32-hlw8110-185e64',
  mqttAutoReconnect: true,
  mqttReconnectPeriodMs: 3000,
  tariffPerKwh: 1.5,
  currency: 'EGP',
  retentionHours: 24,
  maxHistoryPoints: 3600,
  theme: 'light',
  networkMode: 'unknown',
  alarms: {
    enabled: true,
    maxVoltage: 245,
    maxCurrent: 12,
    maxPower: 2500,
    minPowerFactor: 0.75,
  },
};
