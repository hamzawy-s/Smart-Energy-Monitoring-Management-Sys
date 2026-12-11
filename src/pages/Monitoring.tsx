import { useState } from 'react';
import { PowerChart } from '../components/PowerChart';
import { DisconnectedBanner } from '../components/StatusIndicator';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { Esp32StatusResponse, TelemetrySample } from '../types/telemetry';
import { filterHistoryByRange, formatMetric } from '../utils/telemetryLogic';

interface MonitoringPageProps {
  current: Esp32StatusResponse | null;
  history: TelemetrySample[];
  connectionSummary: ConnectionSummary;
}

const TIME_RANGES = [
  { label: 'Last 5 minutes', minutes: 5 },
  { label: 'Last 15 minutes', minutes: 15 },
  { label: 'Last hour', minutes: 60 },
  { label: 'Last 24 hours', minutes: 1440 },
] as const;

export function MonitoringPage({
  current,
  history,
  connectionSummary,
}: MonitoringPageProps) {
  const [rangeMinutes, setRangeMinutes] = useState<number>(15);
  const valid = connectionSummary.isLiveTelemetryValid && current !== null && current.linked;
  const filteredSamples = filterHistoryByRange(history, rangeMinutes);

  return (
    <div className="space-y-6">
      {!connectionSummary.isLiveTelemetryValid && (
        <DisconnectedBanner
          title="Telemetry Stream Unavailable"
          message={
            connectionSummary.lastError?.message ??
            'No active telemetry connection. Live values are paused and shown as N/A; persisted historical readings remain visible below.'
          }
          remediation={connectionSummary.lastError?.remediation}
        />
      )}

      {/* Live Numeric Readout Strip */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
              Instantaneous Electrical Snapshot
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Polled via {connectionSummary.activeTransportLabel} · Failed or unlinked readings are never saved as zero.
            </p>
          </div>

          <div
            role="group"
            aria-label="Chart time range"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/70 bg-[#EFF6FF]/75 p-1 dark:border-slate-700/60 dark:bg-slate-800/75"
          >
            {TIME_RANGES.map((range) => (
              <button
                key={range.minutes}
                type="button"
                onClick={() => setRangeMinutes(range.minutes)}
                aria-pressed={rangeMinutes === range.minutes}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                  rangeMinutes === range.minutes
                    ? 'bg-white text-[#172554] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-slate-200/50 pt-4 sm:grid-cols-4 lg:grid-cols-8 dark:border-slate-800/70">
          {[
            { label: 'Voltage', val: formatMetric(current?.voltage, 2, valid), unit: 'V' },
            { label: 'Current', val: formatMetric(current?.current, 3, valid), unit: 'A' },
            { label: 'Active Power', val: formatMetric(current?.power, 2, valid), unit: 'W' },
            {
              label: 'Apparent Power',
              val: formatMetric(current?.apparent_power, 2, valid),
              unit: 'VA',
            },
            { label: 'Power Factor', val: formatMetric(current?.power_factor, 2, valid), unit: '' },
            { label: 'Frequency', val: formatMetric(current?.frequency, 2, valid), unit: 'Hz' },
            { label: 'Total Energy', val: formatMetric(current?.total_kwh, 3, valid), unit: 'kWh' },
            { label: 'Today Energy', val: formatMetric(current?.today_kwh, 3, valid), unit: 'kWh' },
          ].map((item) => (
            <div key={item.label}>
              <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                {item.label}
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {item.val}{' '}
                {item.val !== 'N/A' && item.unit && (
                  <span className="text-xs font-normal text-[#64748B] dark:text-slate-400">
                    {item.unit}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Time-Series Charts */}
      <div className="space-y-5">
        <PowerChart
          samples={filteredSamples}
          metric="power"
          title="Active Power (W)"
          unit="W"
          color="#3B82F6"
          heightClass="h-72"
        />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <PowerChart
            samples={filteredSamples}
            metric="voltage"
            title="RMS Voltage (V)"
            unit="V"
            color="#0EA5E9"
          />
          <PowerChart
            samples={filteredSamples}
            metric="current"
            title="RMS Current (A)"
            unit="A"
            color="#6366F1"
          />
        </div>
      </div>
    </div>
  );
}
