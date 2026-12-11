import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import type { DashboardAlert } from '../types/alarms';
import type { AppSettings } from '../types/configuration';
import type { TelemetrySample } from '../types/telemetry';
import {
  buildCsvReport,
  filterHistoryByRange,
  summarizeTelemetrySamples,
} from '../utils/telemetryLogic';

interface ReportsPageProps {
  history: TelemetrySample[];
  alerts: DashboardAlert[];
  settings: AppSettings;
}

const REPORT_RANGES = [
  { id: '15m', label: 'Last 15 minutes', minutes: 15 },
  { id: '1h', label: 'Last 1 hour', minutes: 60 },
  { id: '24h', label: 'Last 24 hours', minutes: 1440 },
  { id: 'all', label: 'All stored samples', minutes: 0 },
] as const;

export function ReportsPage({ history, alerts, settings }: ReportsPageProps) {
  const [rangeId, setRangeId] = useState<'15m' | '1h' | '24h' | 'all'>('24h');
  const rangeObj = REPORT_RANGES.find((r) => r.id === rangeId) ?? REPORT_RANGES[2];

  const scopedSamples =
    rangeObj.minutes === 0 ? history : filterHistoryByRange(history, rangeObj.minutes);

  const summary = summarizeTelemetrySamples(scopedSamples, settings.tariffPerKwh);
  const generatedAt = new Date();

  const handleExportCsv = () => {
    const csv = buildCsvReport(scopedSamples, alerts, settings.tariffPerKwh, settings.currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-systems-energy-report-${generatedAt.toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
                Energy Telemetry &amp; Cost Reports
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Generated strictly from valid collected measurements persisted in browser and server storage.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={scopedSamples.length === 0 && alerts.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(59,130,246,0.24)] transition-colors hover:bg-[#2563EB] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV Report</span>
          </button>
        </div>

        {/* Date Range Filter */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/50 pt-4 dark:border-slate-800/70">
          <div
            role="group"
            aria-label="Report date range"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/70 bg-[#EFF6FF]/75 p-1 dark:border-slate-700/60 dark:bg-slate-800/75"
          >
            {REPORT_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRangeId(r.id)}
                aria-pressed={rangeId === r.id}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                  rangeId === r.id
                    ? 'bg-white text-[#172554] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="font-mono text-xs text-[#64748B] tabular-nums dark:text-slate-400">
            Generated: {generatedAt.toLocaleString()}
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="glass-inset p-4">
            <div className="text-xs text-[#64748B] dark:text-slate-400">Valid Samples</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-[#172554] tabular-nums dark:text-slate-100">
              {summary.sampleCount}
            </div>
          </div>

          <div className="glass-inset p-4">
            <div className="text-xs text-[#64748B] dark:text-slate-400">Latest Total Energy</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-[#172554] tabular-nums dark:text-slate-100">
              {summary.totalEnergyKwh !== null ? `${summary.totalEnergyKwh.toFixed(3)} kWh` : 'N/A'}
            </div>
          </div>

          <div className="glass-inset p-4">
            <div className="text-xs text-[#64748B] dark:text-slate-400">
              Estimated Cost ({settings.tariffPerKwh} {settings.currency}/kWh)
            </div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
              {summary.estimatedCost !== null
                ? `${summary.estimatedCost.toFixed(3)} ${settings.currency}`
                : 'N/A'}
            </div>
          </div>

          <div className="glass-inset p-4">
            <div className="text-xs text-[#64748B] dark:text-slate-400">Average Power</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-[#172554] tabular-nums dark:text-slate-100">
              {summary.avgPowerW !== null ? `${summary.avgPowerW.toFixed(2)} W` : 'N/A'}
            </div>
          </div>

          <div className="glass-inset p-4">
            <div className="text-xs text-[#64748B] dark:text-slate-400">Maximum Recorded Power</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-[#172554] tabular-nums dark:text-slate-100">
              {summary.maxPowerW !== null ? `${summary.maxPowerW.toFixed(2)} W` : 'N/A'}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Collected Rows Preview */}
      <div className="glass-panel p-5 sm:p-6">
        <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
          Recent Persisted Telemetry Records (Latest 15)
        </h3>
        {scopedSamples.length === 0 ? (
          <div className="glass-inset mt-4 p-6 text-center text-xs text-[#64748B] dark:text-slate-400">
            No valid telemetry samples recorded in the selected range.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 text-[#64748B] dark:border-slate-800/70 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Reception Time</th>
                  <th className="py-2.5 pr-3 font-medium">Source</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Voltage (V)</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Current (A)</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Power (W)</th>
                  <th className="py-2.5 pr-3 text-right font-medium">PF</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Total (kWh)</th>
                  <th className="py-2.5 text-right font-medium">Relay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 font-mono tabular-nums dark:divide-slate-800/60">
                {scopedSamples
                  .slice(-15)
                  .reverse()
                  .map((s) => (
                    <tr
                      key={s.id}
                      className="text-[#172554] transition-colors hover:bg-[#EFF6FF]/45 dark:text-slate-300 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 pr-3">{new Date(s.receivedAt).toLocaleTimeString()}</td>
                      <td className="py-2.5 pr-3 font-sans">{s.source}</td>
                      <td className="py-2.5 pr-3 text-right">{s.data.voltage.toFixed(2)}</td>
                      <td className="py-2.5 pr-3 text-right">{s.data.current.toFixed(3)}</td>
                      <td className="py-2.5 pr-3 text-right">{s.data.power.toFixed(2)}</td>
                      <td className="py-2.5 pr-3 text-right">{s.data.power_factor.toFixed(2)}</td>
                      <td className="py-2.5 pr-3 text-right">{s.data.total_kwh.toFixed(3)}</td>
                      <td className="py-2.5 text-right">{s.data.relay ? 'ON' : 'OFF'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
