import type { TelemetrySource } from './telemetry';

export type AlarmSeverity = 'normal' | 'warning' | 'critical';

export type AlarmMetricType =
  | 'voltage_max'
  | 'current_max'
  | 'power_max'
  | 'power_factor_min';

export interface AlarmThresholdConfig {
  enabled: boolean;
  maxVoltage: number;
  maxCurrent: number;
  maxPower: number;
  minPowerFactor: number;
}

export interface DashboardAlert {
  id: string;
  type: AlarmMetricType;
  label: string;
  currentValue: number;
  unit: string;
  threshold: number;
  timestamp: number;
  severity: Exclude<AlarmSeverity, 'normal'>;
  acknowledged: boolean;
  acknowledgedAt?: number;
  source: TelemetrySource;
}
