import { Download, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { ServerProxyCheckResult } from '../services/esp32RestApi';
import type { DashboardAlert } from '../types/alarms';
import type { AppSettings, CommunicationProtocol, CurrencyCode } from '../types/configuration';
import type { OperatingMode } from '../types/device';
import type { TelemetrySample } from '../types/telemetry';
import { buildCsvReport } from '../utils/telemetryLogic';

interface SettingsPageProps {
  mode: OperatingMode;
  settings: AppSettings;
  mqttUsername: string;
  mqttPassword: string;
  onUpdateMqttCredentials: (username: string, password: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  proxyConfiguredOnServer: boolean;
  proxyIsPrivateLan: boolean;
  proxyCheckResult: ServerProxyCheckResult | null;
  onVerifyServerProxy: () => Promise<ServerProxyCheckResult>;
  onTestConnection: () => Promise<{
    ok: boolean;
    error: { message: string; remediation?: string } | null;
    latencyMs: number;
  }>;
  onLoginEsp32: (password: string) => Promise<{ ok: boolean; error: { message: string } | null }>;
  onResetEnergy: () => Promise<{ ok: boolean; message: string }>;
  resetPending: boolean;
  history: TelemetrySample[];
  alerts: DashboardAlert[];
  onClearHistory: () => Promise<void>;
}

export function SettingsPage({
  mode,
  settings,
  mqttUsername,
  mqttPassword,
  onUpdateMqttCredentials,
  onUpdateSettings,
  proxyConfiguredOnServer,
  proxyIsPrivateLan,
  proxyCheckResult,
  onVerifyServerProxy,
  onTestConnection,
  onLoginEsp32,
  onResetEnergy,
  resetPending,
  history,
  alerts,
  onClearHistory,
}: SettingsPageProps) {
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [checkingProxy, setCheckingProxy] = useState(false);
  const [password, setPassword] = useState('');
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);
  const [confirmResetEnergyOpen, setConfirmResetEnergyOpen] = useState(false);
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false);
  const [resetResult, setResetResult] = useState<string | null>(null);

  const handleTest = async () => {
    setTesting(true);
    const res = await onTestConnection();
    setTesting(false);
    setTestResult(
      res.ok
        ? `Success: /api/status responded in ${res.latencyMs} ms.`
        : `Failed: ${res.error?.message ?? 'Unable to reach ESP32.'}${
            res.error?.remediation ? ` — ${res.error.remediation}` : ''
          }`
    );
  };

  const handleProxyCheck = async () => {
    setCheckingProxy(true);
    await onVerifyServerProxy();
    setCheckingProxy(false);
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    const res = await onLoginEsp32(password);
    setPassword('');
    setAuthFeedback(
      res.ok ? 'Authenticated with ESP32 session cookie.' : res.error?.message ?? 'Login failed.'
    );
  };

  const handleExportCsv = () => {
    const csv = buildCsvReport(history, alerts, settings.tariffPerKwh, settings.currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-systems-telemetry-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Device Connection & Communication Protocol */}
      <section className="glass-panel p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
          Device Connection &amp; Communication Configuration
        </h2>
        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
          Live cloud builds use MQTT over WSS. HTTP REST remains available in local development for LAN diagnostics.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'rest', label: 'Existing ESP32 HTTP REST (Port 80)' },
              { id: 'mqtt', label: 'Assignment MQTT Broker (WebSocket)' },
            ] as Array<{ id: CommunicationProtocol; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={import.meta.env.PROD && opt.id === 'rest'}
              onClick={() => onUpdateSettings({ communicationProtocol: opt.id })}
              aria-pressed={settings.communicationProtocol === opt.id}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                settings.communicationProtocol === opt.id
                  ? 'border-[#3B82F6] bg-[#EFF6FF] text-[#172554] shadow-[0_4px_12px_rgba(59,130,246,0.12)] dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                  : 'border-slate-200/70 bg-white/75 text-[#64748B] hover:bg-white dark:border-slate-700 dark:bg-slate-800/75 dark:text-slate-300'
              } ${import.meta.env.PROD && opt.id === 'rest' ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              ESP32 Base URL (Port 80)
            </span>
            <input
              type="url"
              value={settings.esp32BaseUrl}
              onChange={(e) => onUpdateSettings({ esp32BaseUrl: e.target.value })}
              placeholder="e.g. http://192.168.1.100"
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Connection Timeout (ms)
            </span>
            <input
              type="number"
              min="500"
              max="30000"
              step="500"
              value={settings.connectionTimeoutMs}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v)) onUpdateSettings({ connectionTimeoutMs: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Polling Interval (ms)
            </span>
            <input
              type="number"
              min="500"
              max="60000"
              step="500"
              value={settings.pollingIntervalMs}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isFinite(v)) onUpdateSettings({ pollingIntervalMs: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#172554] dark:text-slate-300">
            <input
              type="checkbox"
              checked={settings.useSameOriginProxy}
              onChange={(e) => onUpdateSettings({ useSameOriginProxy: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-[#3B82F6]"
            />
            <span>
              Use Server-Side REST Proxy (<code className="font-mono">/api/esp32-proxy</code> ·{' '}
              {proxyConfiguredOnServer
                ? proxyIsPrivateLan
                  ? 'ESP32_PROXY_TARGET set (Private LAN — verify server reachability)'
                  : 'ESP32_PROXY_TARGET configured'
                : 'ESP32_PROXY_TARGET not set'}
              )
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleProxyCheck}
              disabled={checkingProxy}
              className="rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              {checkingProxy ? 'Verifying Server...' : 'Verify Server Reachability'}
            </button>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(59,130,246,0.24)] transition-colors hover:bg-[#2563EB] disabled:opacity-50 whitespace-nowrap"
            >
              {testing ? 'Testing...' : 'Run Connection Test'}
            </button>
          </div>
        </div>

        {proxyCheckResult && (
          <div
            className={`mt-3.5 rounded-xl border px-3.5 py-2.5 text-xs ${
              proxyCheckResult.reachable
                ? 'border-emerald-200/80 bg-emerald-50/80 text-[#172554] dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                : 'border-amber-200/80 bg-amber-50/80 text-[#172554] dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200'
            }`}
          >
            <div className="font-semibold">{proxyCheckResult.message}</div>
            {proxyCheckResult.remediation && (
              <div className="mt-1 text-[11px] text-[#64748B] dark:text-slate-300">
                {proxyCheckResult.remediation}
              </div>
            )}
          </div>
        )}

        {testResult && (
          <div className="glass-inset mt-3 px-3.5 py-2.5 font-mono text-xs text-[#172554] dark:text-slate-300">
            {testResult}
          </div>
        )}

        {/* Firmware Cookie Auth */}
        <form
          onSubmit={handleAuthSubmit}
          className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-200/50 pt-4 dark:border-slate-800/70"
        >
          <label
            className="text-xs font-medium text-[#64748B] dark:text-slate-300"
            htmlFor="settings-esp32-pw"
          >
            ESP32 Cookie Login:
          </label>
          <input
            id="settings-esp32-pw"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Firmware password (never stored)"
            className="glass-input w-64 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Authenticate
          </button>
          {authFeedback && (
            <span className="text-xs text-[#64748B] dark:text-slate-300">{authFeedback}</span>
          )}
        </form>

        {/* MQTT Settings */}
        <div className="mt-5 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
          <h3 className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            MQTT Broker Settings
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">
                Broker secure WebSocket URL (wss://)
              </span>
              <input
                type="text"
                value={settings.mqttBrokerUrl}
                onChange={(e) => onUpdateSettings({ mqttBrokerUrl: e.target.value })}
                placeholder="wss://<broker-provided-host>:<port>/<path>"
                className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">Dashboard MQTT username</span>
              <input
                type="text"
                autoComplete="username"
                value={mqttUsername}
                onChange={(e) => onUpdateMqttCredentials(e.target.value, mqttPassword)}
                className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">Dashboard MQTT password</span>
              <input
                type="password"
                autoComplete="off"
                value={mqttPassword}
                onChange={(e) => onUpdateMqttCredentials(mqttUsername, e.target.value)}
                className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
              <span className="mt-1 block text-[11px] text-[#64748B] dark:text-slate-400">Held in memory for this tab only; reload clears it.</span>
            </label>
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">Topic Prefix</span>
              <input
                type="text"
                value={settings.mqttTopicPrefix}
                onChange={(e) => onUpdateSettings({ mqttTopicPrefix: e.target.value })}
                className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="flex items-end gap-2 pb-2 text-xs text-[#172554] dark:text-slate-300">
              <input
                type="checkbox"
                checked={settings.mqttAutoReconnect}
                onChange={(e) => onUpdateSettings({ mqttAutoReconnect: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#3B82F6]"
              />
              <span>Automatic Reconnect ({settings.mqttReconnectPeriodMs} ms)</span>
            </label>
          </div>
        </div>
      </section>

      {/* Energy Settings & Firmware Energy Reset */}
      <section className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
              Energy Tariff &amp; Firmware Counters
            </h2>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              Configure the dashboard tariff independently of the ESP32 internal 1.5 EGP/kWh rate. Energy reset uses local HTTP only; it is disabled in static production builds because MQTT reset is not implemented.
            </p>
          </div>

          <button
            type="button"
            disabled={resetPending || import.meta.env.PROD}
            onClick={() => setConfirmResetEnergyOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200/80 bg-red-50/80 px-3.5 py-2 text-xs font-semibold text-[#EF4444] transition-colors hover:bg-red-100/80 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{import.meta.env.PROD ? 'Energy Reset (Local HTTP Only)' : 'Reset Firmware Energy Counters'}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Dashboard Electricity Tariff ({settings.currency}/kWh)
            </span>
            <input
              type="number"
              step="0.05"
              min="0"
              value={settings.tariffPerKwh}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 0) onUpdateSettings({ tariffPerKwh: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Currency</span>
            <select
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              className="glass-input mt-1.5 w-full px-3 py-2 text-xs"
            >
              <option value="EGP">EGP</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
        </div>

        {resetResult && (
          <div className="glass-inset mt-3 px-3.5 py-2.5 text-xs text-[#172554] dark:text-slate-300">
            {resetResult}
          </div>
        )}
      </section>

      {/* Alarm Settings */}
      <section className="glass-panel p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
          Alarm Threshold Settings
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Max Voltage (V)</span>
            <input
              type="number"
              value={settings.alarms.maxVoltage}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v))
                  onUpdateSettings({ alarms: { ...settings.alarms, maxVoltage: v } });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Max Current (A)</span>
            <input
              type="number"
              step="0.5"
              value={settings.alarms.maxCurrent}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v))
                  onUpdateSettings({ alarms: { ...settings.alarms, maxCurrent: v } });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Max Power (W)</span>
            <input
              type="number"
              step="50"
              value={settings.alarms.maxPower}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v))
                  onUpdateSettings({ alarms: { ...settings.alarms, maxPower: v } });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Min Power Factor
            </span>
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="1"
              value={settings.alarms.minPowerFactor}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v))
                  onUpdateSettings({ alarms: { ...settings.alarms, minPowerFactor: v } });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
        </div>
      </section>

      {/* Data Retention & Appearance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="glass-panel p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Data Retention &amp; Storage
          </h2>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Currently storing {history.length} valid telemetry samples in this browser only.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">
                Retention Window (Hours)
              </span>
              <input
                type="number"
                min="1"
                max="720"
                value={settings.retentionHours}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (Number.isFinite(v) && v >= 1) onUpdateSettings({ retentionHours: v });
                }}
                className="glass-input mt-1.5 w-32 px-3 py-2 font-mono text-xs"
              />
            </label>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#EF4444] transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear History</span>
            </button>
          </div>
        </section>

        <section className="glass-panel p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Appearance Theme
          </h2>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Choose between bright frosted glass light mode or low-glare dark glass mode.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              aria-pressed={settings.theme === 'light'}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-all duration-150 ${
                settings.theme === 'light'
                  ? 'border-[#3B82F6] bg-[#EFF6FF] text-[#172554] shadow-[0_4px_12px_rgba(59,130,246,0.12)] dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                  : 'border-slate-200/70 bg-white/75 text-[#64748B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Sun className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
              <span>Light Theme</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              aria-pressed={settings.theme === 'dark'}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-all duration-150 ${
                settings.theme === 'dark'
                  ? 'border-[#3B82F6] bg-[#EFF6FF] text-[#172554] shadow-[0_4px_12px_rgba(59,130,246,0.12)] dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                  : 'border-slate-200/70 bg-white/75 text-[#64748B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Moon className="h-4 w-4 text-[#64748B] dark:text-blue-400" aria-hidden="true" />
              <span>Dark Theme</span>
            </button>
          </div>
        </section>
      </div>

      {/* Confirm Reset Energy Counters */}
      <ConfirmDialog
        open={confirmResetEnergyOpen}
        title="Reset ESP32 Energy Counters?"
        description={
          mode === 'demo'
            ? 'This will reset the simulated firmware energy counters to zero.'
            : 'This will call GET /reset-energy on the ESP32 firmware.'
        }
        details={
          <ul className="list-disc space-y-1 pl-4">
            <li>Resets firmware <strong>Total Energy (total_kwh)</strong> to 0.000 kWh.</li>
            <li>Resets firmware <strong>Today Energy (today_kwh)</strong> to 0.000 kWh.</li>
            <li>Resets firmware-reported <strong>Electricity Cost (cost)</strong> to 0.000 EGP.</li>
          </ul>
        }
        confirmLabel="Confirm Reset Energy"
        tone="danger"
        busy={resetPending}
        onConfirm={async () => {
          setConfirmResetEnergyOpen(false);
          const res = await onResetEnergy();
          setResetResult(res.message);
        }}
        onCancel={() => setConfirmResetEnergyOpen(false)}
      />

      {/* Confirm Clear Local & Server History */}
      <ConfirmDialog
        open={confirmClearHistoryOpen}
        title="Clear Stored Telemetry History?"
        description="This will remove all telemetry samples stored in this browser."
        confirmLabel="Clear History"
        tone="danger"
        onConfirm={async () => {
          setConfirmClearHistoryOpen(false);
          await onClearHistory();
        }}
        onCancel={() => setConfirmClearHistoryOpen(false)}
      />
    </div>
  );
}
