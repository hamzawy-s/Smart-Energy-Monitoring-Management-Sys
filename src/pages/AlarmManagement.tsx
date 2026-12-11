import { useState } from 'react';
import { AlertCard } from '../components/AlertCard';
import type { DashboardAlert } from '../types/alarms';
import type { AppSettings } from '../types/configuration';

interface AlarmManagementPageProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  alerts: DashboardAlert[];
  onAcknowledge: (id: string) => void;
  onAcknowledgeAll: () => void;
  onClearAlerts: () => void;
}

type AlertFilter = 'all' | 'unacknowledged' | 'critical' | 'warning';

export function AlarmManagementPage({
  settings,
  onUpdateSettings,
  alerts,
  onAcknowledge,
  onAcknowledgeAll,
  onClearAlerts,
}: AlarmManagementPageProps) {
  const [filter, setFilter] = useState<AlertFilter>('all');

  const filtered = alerts.filter((a) => {
    if (filter === 'unacknowledged') return !a.acknowledged;
    if (filter === 'critical') return a.severity === 'critical';
    if (filter === 'warning') return a.severity === 'warning';
    return true;
  });

  const updateAlarm = (patch: Partial<AppSettings['alarms']>) => {
    onUpdateSettings({
      alarms: { ...settings.alarms, ...patch },
    });
  };

  return (
    <div className="space-y-6">
      {/* Threshold Configuration */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
              Dashboard Threshold Rules
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Evaluated client-side strictly on valid, linked readings (never triggered on missing or stale data). Distinct from the ESP32 Z-Score anomaly engine.
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/70 bg-[#EFF6FF]/65 px-3 py-1.5 text-xs font-medium text-[#172554] dark:border-slate-700/60 dark:bg-slate-800/70 dark:text-slate-200">
            <input
              type="checkbox"
              checked={settings.alarms.enabled}
              onChange={(e) => updateAlarm({ enabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-[#3B82F6]"
            />
            <span>Enable Dashboard Alerts</span>
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Max Voltage (V)</span>
            <input
              type="number"
              step="1"
              min="50"
              value={settings.alarms.maxVoltage}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) updateAlarm({ maxVoltage: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Max Current (A)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={settings.alarms.maxCurrent}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) updateAlarm({ maxCurrent: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Max Active Power (W)
            </span>
            <input
              type="number"
              step="50"
              min="10"
              value={settings.alarms.maxPower}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) updateAlarm({ maxPower: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">Min Power Factor</span>
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="1"
              value={settings.alarms.minPowerFactor}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) updateAlarm({ minPowerFactor: v });
              }}
              className="glass-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
        </div>
      </div>

      {/* Alert History */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter dashboard alerts"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/70 bg-[#EFF6FF]/75 p-1 dark:border-slate-700/60 dark:bg-slate-800/75"
          >
            {(
              [
                { id: 'all', label: `All (${alerts.length})` },
                {
                  id: 'unacknowledged',
                  label: `Unacknowledged (${alerts.filter((a) => !a.acknowledged).length})`,
                },
                {
                  id: 'critical',
                  label: `Critical (${alerts.filter((a) => a.severity === 'critical').length})`,
                },
                {
                  id: 'warning',
                  label: `Warning (${alerts.filter((a) => a.severity === 'warning').length})`,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                aria-pressed={filter === item.id}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                  filter === item.id
                    ? 'bg-white text-[#172554] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAcknowledgeAll}
              disabled={!alerts.some((a) => !a.acknowledged)}
              className="rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              Acknowledge All
            </button>
            <button
              type="button"
              onClick={onClearAlerts}
              disabled={alerts.length === 0}
              className="rounded-xl border border-red-200/80 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#EF4444] transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400 whitespace-nowrap"
            >
              Clear Alert History
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="glass-panel p-8 text-center text-xs text-[#64748B] dark:text-slate-400">
            No alerts match the selected filter.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((alert) => (
              <AlertCard key={alert.id} alert={alert} onAcknowledge={onAcknowledge} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
