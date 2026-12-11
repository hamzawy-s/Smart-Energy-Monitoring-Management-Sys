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
