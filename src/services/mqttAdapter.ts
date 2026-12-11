import mqtt, { type MqttClient } from 'mqtt';
import type { ConnectionStatus, DeviceErrorDetail } from '../types/device';
import type { Esp32StatusResponse } from '../types/telemetry';
import { buildMqttTopics, parseEsp32Status } from '../utils/telemetryLogic';

export interface MqttAdapterConfig {
  brokerUrl: string;
  clientId: string;
  topicPrefix: string;
  autoReconnect: boolean;
  reconnectPeriodMs: number;
}

export interface MqttAdapterCallbacks {
  onStatusChange: (status: ConnectionStatus, error: DeviceErrorDetail | null) => void;
  onTelemetry: (status: Esp32StatusResponse, receivedAt: number) => void;
  onRelayStateFeedback: (relay: boolean, receivedAt: number) => void;
  onReconnectAttempt: () => void;
}

export class Esp32MqttAdapter {
  private client: MqttClient | null = null;
  private config: MqttAdapterConfig | null = null;
  private callbacks: MqttAdapterCallbacks | null = null;
  private pendingRelayResolvers: Array<{
    target: boolean;
    resolve: (verified: boolean) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  connect(config: MqttAdapterConfig, callbacks: MqttAdapterCallbacks): void {
    this.disconnect();
    this.config = config;
    this.callbacks = callbacks;

    const trimmedUrl = config.brokerUrl.trim();
    if (!trimmedUrl) {
      callbacks.onStatusChange('not_configured', null);
      return;
    }

    if (!/^wss?:\/\//i.test(trimmedUrl)) {
      callbacks.onStatusChange('error', {
        kind: 'mqtt_error',
        message:
          'Browser MQTT clients require a WebSocket broker URL (ws:// or wss://). Standard TCP mqtt:// brokers require an MQTT-over-WebSocket listener.',
        remediation:
          'Use a WebSocket-enabled broker endpoint such as wss://broker.example.com:8084/mqtt, or use HTTP REST mode for direct ESP32 Port 80 polling.',
        timestamp: Date.now(),
      });
      return;
    }

    callbacks.onStatusChange('connecting', null);
    const topics = buildMqttTopics(config.topicPrefix);

    try {
      const client = mqtt.connect(trimmedUrl, {
        clientId: `${config.clientId || 'smart-systems'}-${Math.random().toString(16).slice(2, 6)}`,
        clean: true,
        reconnectPeriod: config.autoReconnect ? config.reconnectPeriodMs : 0,
        connectTimeout: 5000,
      });

      this.client = client;

      client.on('connect', () => {
        callbacks.onStatusChange('connected', null);
        client.subscribe([topics.telemetry, topics.relayState, topics.availability], {
          qos: 1,
        });
      });

      client.on('reconnect', () => {
        callbacks.onReconnectAttempt();
        callbacks.onStatusChange('connecting', null);
      });

      client.on('close', () => {
        callbacks.onStatusChange('disconnected', null);
      });

      client.on('offline', () => {
        callbacks.onStatusChange('disconnected', {
          kind: 'mqtt_error',
          message: 'MQTT broker connection went offline.',
          timestamp: Date.now(),
        });
      });

      client.on('error', (err) => {
        callbacks.onStatusChange('error', {
          kind: 'mqtt_error',
          message: `MQTT error: ${err.message}`,
          remediation: 'Verify WebSocket broker URL, TLS certificate, and broker availability.',
          timestamp: Date.now(),
        });
      });

      client.on('message', (topic, payload) => {
        const now = Date.now();
        const text = payload.toString();
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(text);
        } catch {
          return;
        }

        if (topic === topics.telemetry) {
          const status = parseEsp32Status(parsedJson);
          if (status) {
            callbacks.onTelemetry(status, now);
            this.resolvePendingRelay(status.relay);
          }
        } else if (topic === topics.relayState) {
          if (
            parsedJson &&
            typeof parsedJson === 'object' &&
            typeof (parsedJson as { relay?: unknown }).relay === 'boolean'
          ) {
            const relay = (parsedJson as { relay: boolean }).relay;
            callbacks.onRelayStateFeedback(relay, now);
            this.resolvePendingRelay(relay);
          }
        }
      });
    } catch (err) {
      callbacks.onStatusChange('error', {
        kind: 'mqtt_error',
        message: err instanceof Error ? err.message : 'Failed to initialize MQTT client.',
        timestamp: Date.now(),
      });
    }
  }

  private resolvePendingRelay(reportedRelay: boolean) {
    const remaining: typeof this.pendingRelayResolvers = [];
    for (const waiter of this.pendingRelayResolvers) {
      if (waiter.target === reportedRelay) {
        clearTimeout(waiter.timer);
        waiter.resolve(true);
      } else {
        remaining.push(waiter);
      }
    }
    this.pendingRelayResolvers = remaining;
  }

  async publishRelayCommand(
    targetState: boolean,
    timeoutMs = 5000
  ): Promise<{ ok: boolean; error: DeviceErrorDetail | null }> {
    if (!this.client || !this.client.connected || !this.config) {
      return {
        ok: false,
        error: {
          kind: 'mqtt_error',
          message: 'Cannot publish MQTT relay command: broker is not connected.',
          timestamp: Date.now(),
        },
      };
    }

    const topics = buildMqttTopics(this.config.topicPrefix);
    const payload = JSON.stringify({
      state: targetState ? 'ON' : 'OFF',
      relay: targetState,
    });

    await new Promise<void>((resolve, reject) => {
      this.client!.publish(topics.relayCommand, payload, { qos: 1 }, (err) => {
        if (err) reject(err);
        else resolve();
      });
    }).catch((err) => {
      return {
        ok: false,
        error: {
          kind: 'mqtt_error',
          message: `Failed to publish MQTT relay command: ${String(err)}`,
          timestamp: Date.now(),
        },
      };
    });

    // Wait for firmware relay state feedback on relay/state or telemetry
    const verified = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingRelayResolvers = this.pendingRelayResolvers.filter(
          (w) => w.timer !== timer
        );
        resolve(false);
      }, timeoutMs);
      this.pendingRelayResolvers.push({ target: targetState, resolve, timer });
    });

    if (!verified) {
      return {
        ok: false,
        error: {
          kind: 'unconfirmed',
          message: `Published MQTT relay ${targetState ? 'ON' : 'OFF'} command, but did not receive confirmed feedback on ${topics.relayState} within ${timeoutMs}ms.`,
          timestamp: Date.now(),
        },
      };
    }

    return { ok: true, error: null };
  }

  publishResetEnergy(): boolean {
    if (!this.client || !this.client.connected || !this.config) {
      return false;
    }
    const topics = buildMqttTopics(this.config.topicPrefix);
    this.client.publish(topics.resetEnergy, JSON.stringify({ action: 'reset' }), { qos: 1 });
    return true;
  }

  disconnect(): void {
    for (const w of this.pendingRelayResolvers) {
      clearTimeout(w.timer);
      w.resolve(false);
    }
    this.pendingRelayResolvers = [];
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // ignore cleanup error
      }
      this.client = null;
    }
    if (this.callbacks) {
      this.callbacks.onStatusChange('disconnected', null);
    }
  }
}
