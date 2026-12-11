import type { AlarmSeverity, AlarmThresholdConfig, DashboardAlert } from '../types/alarms';
import type {
  Esp32AvailabilityMessage,
  Esp32CommandAck,
  Esp32RelayResponse,
  Esp32ResetEnergyResponse,
  Esp32StatusResponse,
  LoadActivityState,
  TelemetrySample,
  TelemetrySource,
} from '../types/telemetry';

export const FIRMWARE_COST_PER_KWH_EGP = 1.5;
export const FIRMWARE_MAINS_THRESHOLD_V = 40;
export const FIRMWARE_ANOMALY_BUFFER_SIZE = 100;
export const FIRMWARE_LEARNING_SAMPLES_REQUIRED = 30;
export const FIRMWARE_ZSCORE_THRESHOLD = 2.5;
export const FIRMWARE_SEVERE_THRESHOLD = 3.0;

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates the common required measurement fields used by REST and MQTT telemetry.
 */
export function parseEsp32Status(raw: unknown): Esp32StatusResponse | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.message_type !== undefined && obj.message_type !== 'telemetry') return null;
  if (obj.device_id !== undefined && obj.device_id !== DEFAULT_DEVICE_ID) return null;
  const boolFields = ['linked', 'mains_on', 'relay', 'ai_ready'] as const;
  const numFields = [
    'voltage',
    'current',
    'power',
    'frequency',
    'power_factor',
    'apparent_power',
    'ml_count',
    'total_kwh',
    'today_kwh',
    'cost',
  ] as const;

  for (const key of boolFields) {
    if (typeof obj[key] !== 'boolean') {
      return null;
    }
  }
  for (const key of numFields) {
    if (!isFiniteNumber(obj[key])) {
      return null;
    }
  }

  return {
    linked: obj.linked as boolean,
    mains_on: obj.mains_on as boolean,
    voltage: obj.voltage as number,
    current: obj.current as number,
    power: obj.power as number,
    frequency: obj.frequency as number,
    power_factor: obj.power_factor as number,
    apparent_power: obj.apparent_power as number,
    relay: obj.relay as boolean,
    ai_ready: obj.ai_ready as boolean,
    ml_count: obj.ml_count as number,
    total_kwh: obj.total_kwh as number,
    today_kwh: obj.today_kwh as number,
    cost: obj.cost as number,
  };
}

export function parseEsp32RelayResponse(raw: unknown): Esp32RelayResponse | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.relay !== 'boolean') {
    return null;
  }
  return { relay: obj.relay };
}

export function parseEsp32ResetEnergyResponse(raw: unknown): Esp32ResetEnergyResponse | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.status !== 'string') {
    return null;
  }
  return { status: obj.status };
}

function relayFlagFromState(raw: unknown): boolean | null {
  if (raw === 'ON' || raw === 'on') return true;
  if (raw === 'OFF' || raw === 'off') return false;
  return null;
}

/**
 * Parses the firmware MQTT `<prefix>/relay/state` payload.
 * The firmware publishes a `relay_state` string ("ON"/"OFF"); legacy boolean `relay` is accepted too.
 */
export function parseEsp32RelayState(raw: unknown): boolean | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.device_id !== undefined && obj.device_id !== DEFAULT_DEVICE_ID) return null;
  if (typeof obj.relay === 'boolean') {
    return obj.relay;
  }
  return relayFlagFromState(obj.relay_state);
}

/** Parses the firmware MQTT `<prefix>/command/ack` payload. */
export function parseEsp32CommandAck(raw: unknown): Esp32CommandAck | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.device_id !== undefined && obj.device_id !== DEFAULT_DEVICE_ID) return null;
  if (typeof obj.accepted !== 'boolean') {
    return null;
  }
  return {
    device_id: typeof obj.device_id === 'string' ? obj.device_id : undefined,
    command: typeof obj.command === 'string' ? obj.command : undefined,
    command_id: typeof obj.command_id === 'string' ? obj.command_id : undefined,
    accepted: obj.accepted,
    relay_state: relayFlagFromState(obj.relay_state),
    state_source: typeof obj.state_source === 'string' ? obj.state_source : undefined,
    reason: typeof obj.reason === 'string' ? obj.reason : undefined,
    timestamp_ms: typeof obj.timestamp_ms === 'number' ? obj.timestamp_ms : undefined,
  };
}

/** Parses the firmware MQTT `<prefix>/status` online/LWT payload. */
export function parseEsp32Availability(raw: unknown): Esp32AvailabilityMessage | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.device_id !== undefined && obj.device_id !== DEFAULT_DEVICE_ID) return null;
  if (obj.status !== 'online' && obj.status !== 'offline') {
    return null;
  }
  return {
    device_id: typeof obj.device_id === 'string' ? obj.device_id : undefined,
    status: obj.status,
    timestamp_ms: typeof obj.timestamp_ms === 'number' ? obj.timestamp_ms : undefined,
  };
}

export function formatMetric(
  value: number | null | undefined,
  decimals: number,
  valid = true
): string {
  if (!valid || value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return value.toFixed(decimals);
}

/**
 * Infers load activity strictly from available electrical measurements and firmware relay flag.
 * Never claims physical relay contact closure feedback.
 */
export function inferLoadActivity(
  status: Esp32StatusResponse | null,
  available: boolean
): {
  state: LoadActivityState;
  label: string;
  detail: string;
} {
  if (!available || !status || !status.linked) {
    return {
      state: 'unavailable',
      label: 'Unavailable',
      detail: 'HLW8110 meter communication is not linked; load activity cannot be inferred.',
    };
  }
  if (!status.mains_on || status.voltage < FIRMWARE_MAINS_THRESHOLD_V) {
    return {
      state: 'no_mains',
      label: 'No Mains Detected',
      detail: `Measured RMS voltage (${status.voltage.toFixed(2)} V) is below the ${FIRMWARE_MAINS_THRESHOLD_V} V mains threshold.`,
    };
  }
  if (!status.relay) {
    if (status.current >= 0.05) {
      return {
        state: 'active_inferred',
        label: 'Current Detected (Relay Flag OFF)',
        detail: `Inferred current draw (${status.current.toFixed(3)} A) while firmware relay state is OFF. Inspect wiring or hardware state.`,
      };
    }
    return {
      state: 'relay_off_inferred',
      label: 'Load Inactive (Inferred)',
      detail: `Relay output flag is OFF and current (${status.current.toFixed(3)} A) is negligible.`,
    };
  }
  if (status.current >= 0.05 && status.power >= 5) {
    return {
      state: 'active_inferred',
      label: 'Active Load (Inferred)',
      detail: `Inferred from ${status.current.toFixed(3)} A current and ${status.power.toFixed(2)} W active power with mains present.`,
    };
  }
  return {
    state: 'idle_standby',
    label: 'Standby / No Load Draw (Inferred)',
    detail: `Relay flag is ON with mains present (${status.voltage.toFixed(2)} V), but current is ${status.current.toFixed(3)} A.`,
  };
}

export function calculateEstimatedCosts(
  totalKwh: number | null,
  todayKwh: number | null,
  tariffPerKwh: number
): {
  estimatedTodayCost: number | null;
  estimatedMonthlyProjectedCost: number | null;
  estimatedTotalCost: number | null;
} {
  if (
    totalKwh === null ||
    todayKwh === null ||
    !Number.isFinite(totalKwh) ||
    !Number.isFinite(todayKwh) ||
    !Number.isFinite(tariffPerKwh) ||
    tariffPerKwh < 0
  ) {
    return {
      estimatedTodayCost: null,
      estimatedMonthlyProjectedCost: null,
      estimatedTotalCost: null,
    };
  }
  const estimatedTodayCost = todayKwh * tariffPerKwh;
  const estimatedTotalCost = totalKwh * tariffPerKwh;
  // Monthly estimate scales today's energy counter over 30 days as a dashboard projection
  const estimatedMonthlyProjectedCost = todayKwh * 30 * tariffPerKwh;
  return {
    estimatedTodayCost,
    estimatedMonthlyProjectedCost,
    estimatedTotalCost,
  };
}

/**
 * Circular buffer append with retention cutoff and duplicate-invalid guard.
 */
export function appendCircularTelemetry(
  existing: TelemetrySample[],
  sample: TelemetrySample,
  maxPoints: number,
  retentionMs: number
): TelemetrySample[] {
  if (!sample.valid || !sample.data.linked) {
    return existing;
  }
  const last = existing[existing.length - 1];
  if (last && sample.receivedAt <= last.receivedAt) {
    return existing;
  }

  const cutoff = sample.receivedAt - retentionMs;
  const next = existing.filter((item) => item.receivedAt >= cutoff);
  next.push(sample);

  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
}

export function filterHistoryByRange(
  samples: TelemetrySample[],
  rangeMinutes: number,
  now = Date.now()
): TelemetrySample[] {
  const cutoff = now - rangeMinutes * 60_000;
  return samples.filter((s) => s.receivedAt >= cutoff && s.valid);
}

/**
 * Evaluates user-configured dashboard thresholds against valid linked measurements.
 * Explicitly distinct from ESP32 firmware Z-Score statistical anomaly detection.
 */
export function evaluateDashboardThresholds(
  status: Esp32StatusResponse | null,
  config: AlarmThresholdConfig,
  source: TelemetrySource,
  now = Date.now()
): {
  overallSeverity: AlarmSeverity;
  triggered: Omit<DashboardAlert, 'id' | 'acknowledged'>[];
} {
  if (!config.enabled || !status || !status.linked) {
    return { overallSeverity: 'normal', triggered: [] };
  }

  const triggered: Omit<DashboardAlert, 'id' | 'acknowledged'>[] = [];

  if (status.voltage > config.maxVoltage) {
    const ratio = status.voltage / Math.max(config.maxVoltage, 1);
    triggered.push({
      type: 'voltage_max',
      label: 'Overvoltage Threshold Exceeded',
      currentValue: status.voltage,
      unit: 'V',
      threshold: config.maxVoltage,
      timestamp: now,
      severity: ratio >= 1.05 ? 'critical' : 'warning',
      source,
    });
  }

  if (status.current > config.maxCurrent) {
    const ratio = status.current / Math.max(config.maxCurrent, 0.1);
    triggered.push({
      type: 'current_max',
      label: 'Overcurrent Threshold Exceeded',
      currentValue: status.current,
      unit: 'A',
      threshold: config.maxCurrent,
      timestamp: now,
      severity: ratio >= 1.15 ? 'critical' : 'warning',
      source,
    });
  }

  if (status.power > config.maxPower) {
    const ratio = status.power / Math.max(config.maxPower, 1);
    triggered.push({
      type: 'power_max',
      label: 'Active Power Limit Exceeded',
      currentValue: status.power,
      unit: 'W',
      threshold: config.maxPower,
      timestamp: now,
      severity: ratio >= 1.15 ? 'critical' : 'warning',
      source,
    });
  }

  if (status.mains_on && status.current >= 0.05 && status.power_factor < config.minPowerFactor) {
    triggered.push({
      type: 'power_factor_min',
      label: 'Low Power Factor Warning',
      currentValue: status.power_factor,
      unit: 'PF',
      threshold: config.minPowerFactor,
      timestamp: now,
      severity: status.power_factor < config.minPowerFactor - 0.1 ? 'critical' : 'warning',
      source,
    });
  }

  let overallSeverity: AlarmSeverity = 'normal';
  if (triggered.some((t) => t.severity === 'critical')) {
    overallSeverity = 'critical';
  } else if (triggered.length > 0) {
    overallSeverity = 'warning';
  }

  return { overallSeverity, triggered };
}

export function summarizeTelemetrySamples(
  samples: TelemetrySample[],
  tariffPerKwh: number
): {
  sampleCount: number;
  avgPowerW: number | null;
  maxPowerW: number | null;
  avgVoltageV: number | null;
  totalEnergyKwh: number | null;
  todayEnergyKwh: number | null;
  estimatedCost: number | null;
} {
  const validSamples = samples.filter((s) => s.valid && s.data.linked);
  if (validSamples.length === 0) {
    return {
      sampleCount: 0,
      avgPowerW: null,
      maxPowerW: null,
      avgVoltageV: null,
      totalEnergyKwh: null,
      todayEnergyKwh: null,
      estimatedCost: null,
    };
  }

  let sumPower = 0;
  let sumVoltage = 0;
  let maxPower = -Infinity;
  for (const s of validSamples) {
    sumPower += s.data.power;
    sumVoltage += s.data.voltage;
    if (s.data.power > maxPower) {
      maxPower = s.data.power;
    }
  }
  const latest = validSamples[validSamples.length - 1];
  return {
    sampleCount: validSamples.length,
    avgPowerW: sumPower / validSamples.length,
    maxPowerW: maxPower,
    avgVoltageV: sumVoltage / validSamples.length,
    totalEnergyKwh: latest.data.total_kwh,
    todayEnergyKwh: latest.data.today_kwh,
    estimatedCost: latest.data.total_kwh * tariffPerKwh,
  };
}

export function buildCsvReport(
  samples: TelemetrySample[],
  alerts: DashboardAlert[],
  tariffPerKwh: number,
  currency: string
): string {
  const header = [
    'dashboard_reception_iso',
    'source',
    'linked',
    'mains_on',
    'voltage_v',
    'current_a',
    'power_w',
    'apparent_power_va',
    'power_factor',
    'frequency_hz',
    'relay_reported',
    'total_kwh',
    'today_kwh',
    'firmware_cost_egp',
    `dashboard_est_cost_${currency.toLowerCase()}`,
    'ai_ready',
    'ml_count',
  ].join(',');

  const rows = samples.map((s) => {
    const d = s.data;
    const estCost = (d.total_kwh * tariffPerKwh).toFixed(3);
    return [
      new Date(s.receivedAt).toISOString(),
      s.source,
      d.linked,
      d.mains_on,
      d.voltage.toFixed(2),
      d.current.toFixed(3),
      d.power.toFixed(2),
      d.apparent_power.toFixed(2),
      d.power_factor.toFixed(2),
      d.frequency.toFixed(2),
      d.relay,
      d.total_kwh.toFixed(3),
      d.today_kwh.toFixed(3),
      d.cost.toFixed(3),
      estCost,
      d.ai_ready,
      d.ml_count,
    ].join(',');
  });

  const alertHeader = '\n\n# DASHBOARD THRESHOLD ALERTS\nalert_timestamp_iso,type,severity,current_value,unit,threshold,acknowledged,source';
  const alertRows = alerts.map((a) =>
    [
      new Date(a.timestamp).toISOString(),
      a.type,
      a.severity,
      a.currentValue.toFixed(3),
      a.unit,
      a.threshold,
      a.acknowledged,
      a.source,
    ].join(',')
  );

  return [header, ...rows, alertHeader, ...alertRows].join('\n');
}

export function normalizeEsp32BaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export const DEFAULT_MQTT_TOPIC_PREFIX = 'uge/smart-energy/esp32-hlw8110-185e64';
export const DEFAULT_DEVICE_ID = 'esp32-hlw8110-185e64';

/**
 * Builds the firmware <-> dashboard topic map. Must stay identical to the
 * MQTT_TOPIC_* constants in the ESP32 firmware (prefix + fixed suffixes).
 */
export function buildMqttTopics(prefix: string) {
  const clean = prefix.trim().replace(/^\/+|\/+$/g, '') || DEFAULT_MQTT_TOPIC_PREFIX;
  const deviceId = clean.split('/').filter(Boolean).pop() ?? '';
  return {
    deviceId,
    telemetry: `${clean}/telemetry`,
    status: `${clean}/status`,
    relayState: `${clean}/relay/state`,
    command: `${clean}/command`,
    commandAck: `${clean}/command/ack`,
    events: `${clean}/events`,
  };
}

/** Blocks the explicitly shared EMQX development broker from relay actuation. */
export function isPublicBrokerUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
      return false;
    }
    return parsed.hostname.toLowerCase() === 'broker.emqx.io';
  } catch {
    return false;
  }
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h === '::1' || h.endsWith('.local')) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  if (/^192\.168\./.test(h)) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(h);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }
  return false;
}

export function validateProxyTargetUrl(raw: string | undefined): {
  url: URL | null;
  isPrivateLan: boolean;
  reason?: string;
} {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return {
      url: null,
      isPrivateLan: false,
      reason: 'ESP32_PROXY_TARGET is not set.',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        url: null,
        isPrivateLan: false,
        reason: 'ESP32_PROXY_TARGET must use http:// or https://.',
      };
    }
    if (parsed.hostname === '169.254.169.254') {
      return {
        url: null,
        isPrivateLan: true,
        reason: 'Cloud metadata address 169.254.169.254 is blocked.',
      };
    }
    return {
      url: parsed,
      isPrivateLan: isPrivateOrLocalHostname(parsed.hostname),
    };
  } catch {
    return {
      url: null,
      isPrivateLan: false,
      reason: 'ESP32_PROXY_TARGET is not a valid URL.',
    };
  }
}

