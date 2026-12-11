import mqtt, { type MqttClient } from 'mqtt';
import type { ConnectionStatus, DeviceErrorDetail } from '../types/device';
import type { Esp32CommandAck, Esp32StatusResponse } from '../types/telemetry';
import {
  buildMqttTopics,
  parseEsp32Availability,
  parseEsp32CommandAck,
  parseEsp32RelayState,
  parseEsp32Status,
} from '../utils/telemetryLogic';

export interface MqttAdapterConfig {
  brokerUrl: string;
  clientId: string;
  topicPrefix: string;
  deviceId?: string;
  username?: string;
  password?: string;
  autoReconnect: boolean;
  reconnectPeriodMs: number;
}

export interface MqttAdapterCallbacks {
  onStatusChange: (status: ConnectionStatus, error: DeviceErrorDetail | null) => void;
  onTelemetry: (status: Esp32StatusResponse, receivedAt: number) => void;
  onRelayStateFeedback: (relay: boolean, receivedAt: number) => void;
  onAvailability?: (online: boolean, receivedAt: number) => void;
  onCommandAck?: (ack: Esp32CommandAck, receivedAt: number) => void;
  onEvent?: (event: unknown, receivedAt: number) => void;
  onReconnectAttempt: () => void;
}

interface PendingRelayWaiter {
  target: boolean;
  commandId: string;
  resolve: (verified: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class Esp32MqttAdapter {
  private client: MqttClient | null = null;
  private config: MqttAdapterConfig | null = null;
  private callbacks: MqttAdapterCallbacks | null = null;
  private pendingRelayResolvers: PendingRelayWaiter[] = [];

  connect(config: MqttAdapterConfig, callbacks: MqttAdapterCallbacks): void {
    this.disconnect();
    this.config = config;
    this.callbacks = callbacks;

    const trimmedUrl = config.brokerUrl.trim();
    if (!trimmedUrl) {
      callbacks.onStatusChange('not_configured', null);
      return;
    }

    const localDevelopment = /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(trimmedUrl);
    if (!/^wss:\/\//i.test(trimmedUrl) && !localDevelopment) {
      callbacks.onStatusChange('error', {
        kind: 'mqtt_error',
        message:
          'Cloud dashboard MQTT requires a secure WSS broker URL. Standard TCP mqtt:// brokers require a WSS listener.',
        remediation:
          'Enter the WSS endpoint and path supplied by the broker deployment.',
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
        username: config.username?.trim() ? config.username.trim() : undefined,
        password: config.password ? config.password : undefined,
      });

      this.client = client;

      client.on('connect', () => {
        client.subscribe(
          [topics.telemetry, topics.status, topics.relayState, topics.commandAck, topics.events],
          { qos: 1 },
          (err, grants) => {
            if (err || grants?.some((grant) => grant.qos === 128)) {
              callbacks.onStatusChange('error', {
                kind: 'mqtt_error',
                message: 'The broker rejected one or more dashboard topic subscriptions.',
                remediation: 'Check the dashboard identity topic-level subscribe ACLs.',
                timestamp: Date.now(),
              });
              return;
            }
            callbacks.onStatusChange('connected', null);
          }
        );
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
          message: 'MQTT broker connection went offline. Showing the last received values.',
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
            callbacks.onAvailability?.(true, now);
          }
          return;
        }

        if (topic === topics.relayState) {
          const relay = parseEsp32RelayState(parsedJson);
          if (relay !== null) {
            callbacks.onRelayStateFeedback(relay, now);
          }
          return;
        }

        if (topic === topics.commandAck) {
          const ack = parseEsp32CommandAck(parsedJson);
          if (ack) {
            callbacks.onCommandAck?.(ack, now);
            this.resolvePendingCommandAck(ack);
          }
          return;
        }

        if (topic === topics.status) {
          const availability = parseEsp32Availability(parsedJson);
          if (availability) {
            callbacks.onAvailability?.(availability.status === 'online', now);
          }
          return;
        }

        if (topic === topics.events) {
          callbacks.onEvent?.(parsedJson, now);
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

  private resolvePendingCommandAck(ack: Esp32CommandAck) {
    const remaining: PendingRelayWaiter[] = [];
    for (const waiter of this.pendingRelayResolvers) {
      const matchesCommand = ack.command_id === waiter.commandId;
      const verified =
        ack.accepted && ack.relay_state !== null && ack.relay_state === waiter.target;
      const rejected = !ack.accepted && matchesCommand;
      if (matchesCommand && (verified || rejected)) {
        clearTimeout(waiter.timer);
        waiter.resolve(verified);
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
    const commandId = `cmd-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    // Exact firmware contract: { device_id, command: "ON"|"OFF", command_id? }
    const issuedAtMs = Date.now();
    const payload = JSON.stringify({
      device_id: this.config.deviceId?.trim() || topics.deviceId,
      command: targetState ? 'ON' : 'OFF',
      command_id: commandId,
      issued_at_ms: issuedAtMs,
      expires_at_ms: issuedAtMs + 15_000,
    });

    let resolveAck!: (verified: boolean) => void;
    const ackResult = new Promise<boolean>((resolve) => {
      resolveAck = resolve;
    });
    const timer = setTimeout(() => {
      this.pendingRelayResolvers = this.pendingRelayResolvers.filter((w) => w.timer !== timer);
      resolveAck(false);
    }, timeoutMs);
    this.pendingRelayResolvers.push({ target: targetState, commandId, resolve: resolveAck, timer });

    const published = await new Promise<DeviceErrorDetail | null>((resolve) => {
      this.client!.publish(topics.command, payload, { qos: 1 }, (err) => {
        if (err) {
          resolve({
            kind: 'mqtt_error',
            message: `Failed to publish MQTT relay command: ${String(err)}`,
            timestamp: Date.now(),
          });
        } else {
          resolve(null);
        }
      });
    });

    if (published) {
      clearTimeout(timer);
      this.pendingRelayResolvers = this.pendingRelayResolvers.filter((w) => w.timer !== timer);
      return { ok: false, error: published };
    }

    // Only a matching command/ack may confirm the requested software output state.
    const verified = await ackResult;

    if (!verified) {
      return {
        ok: false,
        error: {
          kind: 'unconfirmed',
          message: `Published MQTT relay ${targetState ? 'ON' : 'OFF'} to ${topics.command}, but no accepted confirmation arrived on ${topics.commandAck} within ${timeoutMs}ms. The firmware refuses relay ON while RELAY_POLARITY_VERIFIED is false.`,
          timestamp: Date.now(),
        },
      };
    }

    return { ok: true, error: null };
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
