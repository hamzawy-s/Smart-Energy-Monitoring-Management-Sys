import { Cpu, FlaskConical, KeyRound, Network, Power, Radio, ShieldCheck, Wifi } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  StatusIndicator,
  connectionStatusToTone,
  formatConnectionStatusLabel,
} from '../components/StatusIndicator';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { ServerProxyCheckResult } from '../services/esp32RestApi';
import type { AppSettings } from '../types/configuration';
import type {
  MqttConnectionMeta,
  NetworkMode,
  OperatingMode,
  RelayCommandRecord,
} from '../types/device';
import type { DemoFaultScenario, Esp32StatusResponse } from '../types/telemetry';
import { buildMqttTopics, inferLoadActivity } from '../utils/telemetryLogic';

interface DeviceManagementPageProps {
  mode: OperatingMode;
  onSwitchMode: (mode: OperatingMode) => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  current: Esp32StatusResponse | null;
  lastUpdatedAt: number | null;
  lastLatencyMs: number | null;
  isAuthenticated: boolean | null;
  proxyConfiguredOnServer: boolean;
  proxyIsPrivateLan: boolean;
  proxyCheckResult: ServerProxyCheckResult | null;
  onVerifyServerProxy: () => Promise<ServerProxyCheckResult>;
  mqttMeta: MqttConnectionMeta;
  connectionSummary: ConnectionSummary;
  lastRelayCommand: RelayCommandRecord | null;
  onTestConnection: () => Promise<unknown>;
  onLoginEsp32: (password: string) => Promise<{ ok: boolean; error: { message: string } | null }>;
  demoScenario: DemoFaultScenario;
  onSelectDemoScenario: (scenario: DemoFaultScenario) => void;
  onExecuteRelay: (targetState: boolean) => Promise<RelayCommandRecord>;
  relayControlBlocked?: boolean;
  relayControlBlockedReason?: string | null;
}

const TEST_SCENARIOS: Array<{
  id: DemoFaultScenario;
  label: string;
  description: string;
}> = [
  {
    id: 'nominal',
    label: 'Nominal AC Load (~220V / ~1.3A)',
    description: 'Restores steady mains voltage, healthy HLW8110 link, and normal load draw.',
  },
  {
    id: 'high_load',
    label: 'High Load & Threshold Breach (>245V / >12A)',
    description: 'Simulates overvoltage, overcurrent, and low PF to verify Dashboard Alert triggers.',
  },
  {
    id: 'hlw_link_lost',
    label: 'HLW8110 UART Interruption (linked=false)',
    description: 'Simulates ESP32 online while HLW8110 Serial2 communication drops (measurements become N/A).',
  },
  {
    id: 'api_disconnected',
    label: 'ESP32 Communication Interruption',
    description: 'Simulates HTTP REST API timeout/disconnect; switch back to Nominal to test recovery.',
  },
  {
    id: 'mains_outage',
    label: 'Mains Outage / Breaker Open (<40V)',
    description: 'Simulates mains voltage dropping below 40V (mains_on=false).',
  },
  {
    id: 'learning_reset',
    label: 'Reset Anomaly Learning (0 / 30)',
    description: 'Resets ml_count to 0 and ai_ready to false to observe statistical learning progress.',
  },
];

export function DeviceManagementPage({
  mode,
  onSwitchMode,
  settings,
  onUpdateSettings,
  current,
  lastUpdatedAt,
  lastLatencyMs,
  isAuthenticated,
  proxyConfiguredOnServer,
  proxyIsPrivateLan,
  proxyCheckResult,
  onVerifyServerProxy,
  mqttMeta,
  connectionSummary,
  lastRelayCommand,
  onTestConnection,
  onLoginEsp32,
  demoScenario,
  onSelectDemoScenario,
  onExecuteRelay,
  relayControlBlocked = false,
  relayControlBlockedReason = null,
}: DeviceManagementPageProps) {
  const [passwordInput, setPasswordInput] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [checkingProxy, setCheckingProxy] = useState(false);
  const [relayTestStatus, setRelayTestStatus] = useState<string | null>(null);

  const topics = buildMqttTopics(settings.mqttTopicPrefix);
  const loadActivity = inferLoadActivity(
    current,
    connectionSummary.isLiveTelemetryValid && current !== null
  );

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordInput) {
      setAuthMessage('Enter the ESP32 firmware password to test cookie login.');
      return;
    }
    const res = await onLoginEsp32(passwordInput);
    setPasswordInput('');
    setAuthMessage(
      res.ok
        ? 'Cookie authentication succeeded against ESP32.'
        : res.error?.message ?? 'Authentication failed.'
    );
  };

  const handleConnectionTest = async () => {
    setTestingConn(true);
    await onTestConnection();
    setTestingConn(false);
  };

  const handleRelayTest = async (target: boolean) => {
    setRelayTestStatus(`Sending verified ${target ? 'ON' : 'OFF'} test command...`);
    const rec = await onExecuteRelay(target);
    setRelayTestStatus(
      rec.status === 'verified'
        ? `Relay ${target ? 'ON' : 'OFF'} verified via follow-up status check.`
        : rec.error ?? `Relay command ended with status: ${rec.status}`
    );
  };

  return (
    <div className="space-y-6">
      {/* 4 Hardware Subsystems Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* ESP32 Card */}
        <div className="glass-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                <Cpu className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                ESP32 Main Controller
              </h2>
            </div>
            <StatusIndicator
              compact
              label="HTTP REST"
              valueText={
                mode === 'demo' && settings.communicationProtocol === 'rest'
                  ? 'Simulated'
                  : formatConnectionStatusLabel(connectionSummary.restStatus)
              }
              tone={
                mode === 'demo' && settings.communicationProtocol === 'rest'
                  ? 'warning'
                  : connectionStatusToTone(connectionSummary.restStatus)
              }
            />
          </div>

          <dl className="mt-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Configured Base URL</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                {settings.useSameOriginProxy
                  ? 'Same-Origin Proxy (/api/esp32-proxy)'
                  : settings.esp32BaseUrl || 'Not Set'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Last Successful Response</dt>
              <dd className="font-mono text-[#172554] tabular-nums dark:text-slate-100">
                {lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString() : 'Never'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Device Online (MQTT LWT)</dt>
              <dd className="font-medium text-[#172554] dark:text-slate-100">
                {mode === 'demo'
                  ? 'Simulated'
                  : settings.communicationProtocol === 'mqtt'
                    ? connectionSummary.deviceOnline === true
                      ? 'Online'
                      : connectionSummary.deviceOnline === false
                        ? 'Offline (LWT)'
                        : 'Unknown (no status yet)'
                    : connectionSummary.isLiveTelemetryValid
                      ? 'Online'
                      : 'Offline'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Round-Trip Latency</dt>
              <dd className="font-mono text-[#172554] tabular-nums dark:text-slate-100">
                {lastLatencyMs !== null ? `${lastLatencyMs} ms` : 'N/A'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Server-Side Proxy (ESP32_PROXY_TARGET)</dt>
              <dd className="font-medium text-[#172554] dark:text-slate-100">
                {proxyConfiguredOnServer
                  ? proxyIsPrivateLan
                    ? 'Configured (Private LAN)'
                    : 'Configured'
                  : 'Not Configured'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B] dark:text-slate-400">Cookie Auth Status</dt>
              <dd className="font-medium text-[#172554] dark:text-slate-100">
                {isAuthenticated === null
                  ? 'Unverified'
                  : isAuthenticated
                    ? 'Authenticated'
                    : 'Login Required'}
              </dd>
            </div>
          </dl>

          {proxyCheckResult && (
            <div
              className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs ${
                proxyCheckResult.reachable
                  ? 'border-emerald-200/80 bg-emerald-50/80 text-[#172554] dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                  : 'border-amber-200/80 bg-amber-50/80 text-[#172554] dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200'
              }`}
            >
              <p className="font-semibold">{proxyCheckResult.message}</p>
              {proxyCheckResult.remediation && (
                <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-300">
                  {proxyCheckResult.remediation}
                </p>
              )}
            </div>
          )}

          {connectionSummary.lastError && mode === 'live' && (
            <div className="mt-3 rounded-xl border border-red-200/80 bg-red-50/80 px-3.5 py-2.5 text-xs text-[#EF4444] dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300">
              <p className="font-medium">{connectionSummary.lastError.message}</p>
              {connectionSummary.lastError.remediation && (
                <p className="mt-1 text-[11px] opacity-90">
                  {connectionSummary.lastError.remediation}
                </p>
              )}
            </div>
          )}

          {/* Cookie Login & Connection Test */}
          <div className="mt-4 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
            <form onSubmit={handleLogin} className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="esp32-device-password">
                ESP32 Firmware Password
              </label>
              <div className="relative flex-1 min-w-[160px]">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  id="esp32-device-password"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="ESP32 firmware password (not stored)"
                  className="glass-input w-full py-2 pl-8.5 pr-3 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={async () => {
                  setCheckingProxy(true);
                  await onVerifyServerProxy();
                  setCheckingProxy(false);
                }}
                disabled={checkingProxy}
                className="rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                {checkingProxy ? 'Checking...' : 'Check Server Proxy'}
              </button>
              <button
                type="button"
                onClick={handleConnectionTest}
                disabled={testingConn}
                className="rounded-xl bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(59,130,246,0.24)] transition-colors hover:bg-[#2563EB] disabled:opacity-50 whitespace-nowrap"
              >
                {testingConn ? 'Testing...' : 'Test REST API'}
              </button>
            </form>
            {authMessage && (
              <p className="mt-2 text-xs text-[#64748B] dark:text-slate-300">{authMessage}</p>
            )}
          </div>
        </div>

        {/* HLW8110 Meter Card */}
        <div className="glass-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                <Radio className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                HLW8110 Metrology Module
              </h2>
            </div>
            <StatusIndicator
              compact
              label="Meter"
              valueText={
                connectionSummary.hlwStatus === 'linked'
                  ? 'Linked'
                  : connectionSummary.hlwStatus === 'unlinked'
                    ? 'Unlinked'
                    : 'Unavailable'
              }
              tone={
                connectionSummary.hlwStatus === 'linked'
                  ? 'nominal'
                  : connectionSummary.hlwStatus === 'unlinked'
                    ? 'critical'
                    : 'neutral'
              }
            />
          </div>

          <dl className="mt-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">UART Interface</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                Serial2 · 9600 baud · 8E1
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">ESP32 GPIO Wiring</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                TX-&gt;GPIO16 (RX2) · RX-&gt;GPIO17 (TX2)
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Mains Detection (&gt;40V)</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                {connectionSummary.isLiveTelemetryValid && current
                  ? current.mains_on
                    ? 'Detected'
                    : 'Absent (<40V)'
                  : 'N/A'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B] dark:text-slate-400">Measurement Validity</dt>
              <dd className="font-medium text-[#172554] dark:text-slate-100">
                {connectionSummary.isLiveTelemetryValid && current?.linked
                  ? 'Valid'
                  : 'Invalid / Unavailable'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Relay & Circuit Breaker Card */}
        <div className="glass-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                <Power className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                Relay Module (GPIO4) &amp; Circuit Breaker
              </h2>
            </div>
            <StatusIndicator
              compact
              label="Relay"
              valueText={
                connectionSummary.isLiveTelemetryValid && current
                  ? current.relay
                    ? 'ON'
                    : 'OFF'
                  : 'Unavailable'
              }
              tone={
                connectionSummary.isLiveTelemetryValid && current
                  ? current.relay
                    ? 'nominal'
                    : 'neutral'
                  : 'neutral'
              }
            />
          </div>

          <dl className="mt-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Relay Pin</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                GPIO4 (VCC 5V / GND)
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Relay Software Output</dt>
              <dd className="font-mono font-semibold text-[#172554] dark:text-slate-100">
                {connectionSummary.isLiveTelemetryValid && current
                  ? current.relay
                    ? 'ON'
                    : 'OFF'
                  : 'N/A'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Latest Confirmed Command</dt>
              <dd className="font-mono text-[#172554] dark:text-slate-100">
                {lastRelayCommand
                  ? `${lastRelayCommand.requestedState ? 'ON' : 'OFF'} (${lastRelayCommand.status})`
                  : 'None'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-slate-200/40 pb-2 dark:border-slate-800/60">
              <dt className="text-[#64748B] dark:text-slate-400">Estimated Load Activity</dt>
              <dd className="font-medium text-[#172554] dark:text-slate-100">
                {loadActivity.label}
              </dd>
            </div>
            <div className="flex justify-between gap-2 pt-1">
              <dt className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>Circuit Breaker</span>
              </dt>
              <dd className="text-[#64748B] dark:text-slate-300">
                Physical protection only · Trip status unavailable
              </dd>
            </div>
          </dl>
        </div>

        {/* Network Mode & MQTT Broker Card */}
        <div className="glass-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                <Network className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                Network Modes &amp; MQTT Integration
              </h2>
            </div>
            <StatusIndicator
              compact
              label="MQTT"
              valueText={
                mode === 'demo' && settings.communicationProtocol === 'mqtt'
                  ? 'Simulated'
                  : formatConnectionStatusLabel(mqttMeta.status)
              }
              tone={
                mode === 'demo' && settings.communicationProtocol === 'mqtt'
                  ? 'warning'
                  : connectionStatusToTone(mqttMeta.status)
              }
            />
          </div>

          <div className="mt-4 space-y-3.5 text-xs">
            <label className="block">
              <span className="font-medium text-[#64748B] dark:text-slate-300">
                Observed Wi-Fi Operating Mode (ESP32 does not expose SSID/RSSI via API)
              </span>
              <select
                value={settings.networkMode}
                onChange={(e) => onUpdateSettings({ networkMode: e.target.value as NetworkMode })}
                className="glass-input mt-1.5 w-full px-3 py-2 text-xs"
              >
                <option value="unknown">Unknown (Cannot be established from API)</option>
                <option value="station">Wi-Fi Station Mode (Router LAN)</option>
                <option value="soft_ap">Soft Access Point Fallback (AP Mode)</option>
              </select>
            </label>

            <div className="glass-inset p-3.5">
              <div className="flex items-center justify-between font-medium text-[#172554] dark:text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Wifi className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>MQTT Topic Mapping</span>
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">
                  Reconnects: {mqttMeta.reconnectAttempts}
                </span>
              </div>
              <div className="mt-2 space-y-1 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                <div>Device ID: {topics.deviceId || '—'}</div>
                <div>Telemetry Sub: {topics.telemetry}</div>
                <div>Command Pub: {topics.command}</div>
                <div>Command Ack Sub: {topics.commandAck}</div>
                <div>Relay State Sub: {topics.relayState}</div>
                <div>Availability Sub: {topics.status}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Testing & Fault Injection Lab */}
      <section className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
              <FlaskConical className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
                System Testing &amp; Fault Simulation Lab
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Demonstrates different load conditions, HLW8110/HTTP communication interruptions, reconnection recovery, and verified relay commands in DEMO MODE.
              </p>
            </div>
          </div>

          {mode !== 'demo' && (
            <button
              type="button"
              onClick={() => onSwitchMode('demo')}
              className="rounded-xl bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 whitespace-nowrap"
            >
              Switch to DEMO MODE to Run Fault Tests
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {TEST_SCENARIOS.map((sc) => {
            const active = mode === 'demo' && demoScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                disabled={mode !== 'demo'}
                onClick={() => onSelectDemoScenario(sc.id)}
                className={`rounded-2xl border p-3.5 text-left transition-all duration-150 disabled:opacity-50 ${
                  active
                    ? 'border-[#3B82F6] bg-[#EFF6FF]/90 shadow-[0_6px_18px_rgba(59,130,246,0.12)] dark:border-blue-500 dark:bg-blue-950/45'
                    : 'border-slate-200/70 bg-white/60 hover:bg-white/90 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="text-xs font-semibold text-[#172554] dark:text-slate-100">
                  {sc.label}
                </div>
                <div className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
                  {sc.description}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRelayTest(true)}
              disabled={relayControlBlocked}
              className="rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Test Relay ON Verification
            </button>
            <button
              type="button"
              onClick={() => handleRelayTest(false)}
              disabled={relayControlBlocked}
              className="rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Test Relay OFF Verification
            </button>
          </div>
          {relayTestStatus && (
            <span className="font-mono text-xs text-[#64748B] dark:text-slate-300">
              {relayTestStatus}
            </span>
          )}
        </div>
        {relayControlBlocked && (
          <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs text-[#B45309] dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
            {relayControlBlockedReason ??
              'Relay test commands are disabled while connected to a public MQTT broker.'}
          </div>
        )}
      </section>
    </div>
  );
}
