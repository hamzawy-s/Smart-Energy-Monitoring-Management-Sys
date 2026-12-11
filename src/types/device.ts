export type OperatingMode = 'demo' | 'live';

export type CommunicationProtocol = 'rest' | 'mqtt';

export type ConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'disconnected'
  | 'error'
  | 'auth_required'
  | 'cors_blocked'
  | 'timeout'
  | 'not_configured';

export type NetworkMode = 'unknown' | 'station' | 'soft_ap';

export type DeviceErrorKind =
  | 'none'
  | 'cors'
  | 'auth'
  | 'timeout'
  | 'network'
  | 'invalid_json'
  | 'unconfirmed'
  | 'mqtt_error'
  | 'not_configured';

export interface DeviceErrorDetail {
  kind: DeviceErrorKind;
  message: string;
  remediation?: string;
  httpStatus?: number;
  timestamp: number;
}

export interface RelayCommandRecord {
  id: string;
  requestedState: boolean;
  protocol: CommunicationProtocol | 'demo';
  status: 'pending' | 'verified' | 'unconfirmed' | 'failed';
  requestedAt: number;
  verifiedAt?: number;
  reportedRelay?: boolean;
  error?: string;
}

export interface MqttConnectionMeta {
  status: ConnectionStatus;
  brokerUrl: string;
  lastMessageAt: number | null;
  reconnectAttempts: number;
  error: DeviceErrorDetail | null;
  subscribedTopics: string[];
  publishedCommands: number;
}
