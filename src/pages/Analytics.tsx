import { Info } from 'lucide-react';
import { useState } from 'react';
import { EnergyChart, type EnergyBucketMode } from '../components/EnergyChart';
import { PowerChart } from '../components/PowerChart';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { AppSettings, CurrencyCode } from '../types/configuration';
import type { Esp32StatusResponse, TelemetrySample } from '../types/telemetry';
import {
  FIRMWARE_COST_PER_KWH_EGP,
  calculateEstimatedCosts,
  filterHistoryByRange,
  formatMetric,
} from '../utils/telemetryLogic';

interface AnalyticsPageProps {
  current: Esp32StatusResponse | null;
  history: TelemetrySample[];
  settings: AppSettings;
  connectionSummary: ConnectionSummary;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function AnalyticsPage({
  current,
  history,
  settings,
  connectionSummary,
  onUpdateSettings,
}: AnalyticsPageProps) {
  const [bucketMode, setBucketMode] = useState<EnergyBucketMode>('daily');
  const valid = connectionSummary.isLiveTelemetryValid && current !== null && current.linked;

  const costs = calculateEstimatedCosts(
    valid ? current.total_kwh : null,
    valid ? current.today_kwh : null,
    settings.tariffPerKwh
  );

  const hourSamples = filterHistoryByRange(history, 60);

  return (
    <div className="space-y-6">
      {/* Architecture Boundary Notice */}
      <div className="glass-panel flex items-start gap-3 px-5 py-3.5 text-xs text-[#64748B] dark:text-slate-300">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
          <Info className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="leading-relaxed">
          <span className="font-semibold text-[#172554] dark:text-slate-100">
            Firmware Counter vs Reconstructed History:
          </span>{' '}
          The ESP32 firmware stores <code className="font-mono">total_kwh</code>,{' '}
          <code className="font-mono">today_kwh</code>, and <code className="font-mono">cost</code>{' '}
          in volatile RAM without an onboard historical database. Historical charts below are reconstructed exclusively from samples collected and persisted by this dashboard.
        </div>
      </div>

      {/* Firmware Energy Counters + Dual Cost Calculator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Firmware-Reported Values */}
        <div className="glass-panel p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
              A. ESP32 Firmware-Reported Energy &amp; Cost
            </h2>
            <span className="font-mono text-xs text-[#64748B] dark:text-slate-400">
              Fixed {FIRMWARE_COST_PER_KWH_EGP.toFixed(1)} EGP/kWh
            </span>
          </div>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Direct values returned by the ESP32 firmware (<code className="font-mono">cost = total_kwh × 1.5</code>).
          </p>

          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Total Energy</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.total_kwh, 3, valid)}{' '}
                <span className="text-xs font-normal text-[#64748B]">kWh</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Today Energy</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.today_kwh, 3, valid)}{' '}
                <span className="text-xs font-normal text-[#64748B]">kWh</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Firmware Cost</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.cost, 3, valid)}{' '}
                <span className="text-xs font-normal text-[#64748B]">EGP</span>
              </div>
            </div>
          </div>
        </div>

        {/* B. Configurable Dashboard Cost Calculator */}
        <div className="glass-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100">
              B. Dashboard Estimated Cost Calculator
            </h2>
            <span className="text-xs font-medium text-[#3B82F6] dark:text-blue-400">
              Independent of firmware tariff
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">
                Configured Tariff ({settings.currency}/kWh)
              </span>
              <input
                type="number"
                step="0.05"
                min="0"
                value={settings.tariffPerKwh}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    onUpdateSettings({ tariffPerKwh: val });
                  }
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
                <option value="EGP">EGP (Egyptian Pound)</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="EUR">EUR (Euro)</option>
              </select>
            </label>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Est. Daily Cost</div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
                {costs.estimatedTodayCost !== null
                  ? `${costs.estimatedTodayCost.toFixed(3)} ${settings.currency}`
                  : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Est. Monthly (30d)</div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
                {costs.estimatedMonthlyProjectedCost !== null
                  ? `${costs.estimatedMonthlyProjectedCost.toFixed(2)} ${settings.currency}`
                  : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Est. Total Cost</div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
                {costs.estimatedTotalCost !== null
                  ? `${costs.estimatedTotalCost.toFixed(3)} ${settings.currency}`
                  : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Historical Consumption Buckets */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
            Locally Reconstructed Consumption History
          </h2>
          <div
            role="group"
            aria-label="Energy history aggregation"
            className="flex items-center gap-1 rounded-xl border border-slate-200/70 bg-[#EFF6FF]/75 p-1 dark:border-slate-700/60 dark:bg-slate-800/75"
          >
            {(['daily', 'weekly', 'monthly'] as const).map((modeOption) => (
              <button
                key={modeOption}
                type="button"
                onClick={() => setBucketMode(modeOption)}
                aria-pressed={bucketMode === modeOption}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-all duration-150 whitespace-nowrap shrink-0 ${
                  bucketMode === modeOption
                    ? 'bg-white text-[#172554] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {modeOption}
              </button>
            ))}
          </div>
        </div>

        <EnergyChart samples={history} bucketMode={bucketMode} />
      </div>

      <PowerChart
        samples={hourSamples}
        metric="power"
        title="Active Power Trend (Last 60 Minutes)"
        unit="W"
        color="#3B82F6"
      />
    </div>
  );
}
