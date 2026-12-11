export interface Esp32StatusResponse {
  linked: boolean;
  mains_on: boolean;
  voltage: number;
  current: number;
  power: number;
  frequency: number;
  power_factor: number;
  apparent_power: number;
  relay: boolean;
  ai_ready: boolean;
  ml_count: number;
  total_kwh: number;
  today_kwh: number;
  cost: number;
}

export interface Esp32RelayResponse {
  relay: boolean;
}

export interface Esp32ResetEnergyResponse {
  status: string;
}

/** Firmware MQTT payload on `<prefix>/relay/state` (software output, no contact sensor). */
export interface Esp32RelayStateMessage {
  device_id?: string;
  relay_state: 'ON' | 'OFF';
  relay_pin?: number;
  state_source?: string;
  command_source?: string;
  timestamp_ms?: number;
}

/** Firmware MQTT payload on `<prefix>/command/ack`. */
export interface Esp32CommandAck {
  device_id?: string;
  command?: string;
  command_id?: string;
  accepted: boolean;
  relay_state: boolean | null;
  state_source?: string;
  reason?: string;
  timestamp_ms?: number;
}

/** Firmware MQTT payloads on `<prefix>/status` (retained online + LWT offline). */
export interface Esp32AvailabilityMessage {
  device_id?: string;
  status: 'online' | 'offline';
  timestamp_ms?: number;
}

export type TelemetrySource = 'live_rest' | 'live_mqtt' | 'demo';

export interface TelemetrySample {
  id: string;
  /** Local browser reception timestamp (ms since epoch). Firmware does not send a timestamp. */
  receivedAt: number;
  source: TelemetrySource;
  data: Esp32StatusResponse;
  valid: boolean;
}

export type LoadActivityState =
  | 'active_inferred'
  | 'idle_standby'
  | 'relay_off_inferred'
  | 'no_mains'
  | 'unavailable';

export interface MqttTelemetryMessage {
  device_id?: string;
  protocol?: string;
  linked: boolean;
  mains_on: boolean;
  voltage: number;
  current: number;
  power: number;
  frequency: number;
  power_factor: number;
  apparent_power: number;
  relay: boolean;
  ai_ready: boolean;
  ml_count: number;
  total_kwh: number;
  today_kwh: number;
  cost: number;
}

export type DemoFaultScenario =
  | 'nominal'
  | 'high_load'
  | 'hlw_link_lost'
  | 'api_disconnected'
  | 'mains_outage'
  | 'learning_reset';
