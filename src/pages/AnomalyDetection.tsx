import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { AppPageId } from '../types/configuration';
import type { Esp32StatusResponse } from '../types/telemetry';
import {
  FIRMWARE_ANOMALY_BUFFER_SIZE,
  FIRMWARE_LEARNING_SAMPLES_REQUIRED,
  FIRMWARE_SEVERE_THRESHOLD,
  FIRMWARE_ZSCORE_THRESHOLD,
} from '../utils/telemetryLogic';

interface AnomalyDetectionPageProps {
  current: Esp32StatusResponse | null;
  connectionSummary: ConnectionSummary;
  onNavigate: (page: AppPageId) => void;
}

export function AnomalyDetectionPage({
  current,
  connectionSummary,
  onNavigate,
}: AnomalyDetectionPageProps) {
  const available = connectionSummary.isLiveTelemetryValid && current !== null;
  const mlCount = available ? current.ml_count : null;
  const aiReady = available ? current.ai_ready : null;
  const progressPct =
    mlCount !== null
      ? Math.min(100, Math.round((mlCount / FIRMWARE_LEARNING_SAMPLES_REQUIRED) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
                ESP32 Statistical Z-Score Anomaly Detection
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                On-device rolling statistical analysis using mean and standard deviation across Voltage, Current, and Active Power.
              </p>
            </div>
          </div>

          <div className="text-right">
            {!available ? (
              <span className="font-mono text-sm font-semibold text-slate-400">Unavailable</span>
            ) : aiReady ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16A34A] dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Detection Engine Ready</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D97706] dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>
                  Learning ({mlCount} / {FIRMWARE_LEARNING_SAMPLES_REQUIRED})
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Learning Progress Bar */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-[#64748B] dark:text-slate-300">
              Baseline Learning Progress (Minimum {FIRMWARE_LEARNING_SAMPLES_REQUIRED} samples)
            </span>
            <span className="font-mono font-semibold text-[#172554] tabular-nums dark:text-slate-100">
              {mlCount !== null
                ? `${Math.min(mlCount, FIRMWARE_LEARNING_SAMPLES_REQUIRED)} / ${FIRMWARE_LEARNING_SAMPLES_REQUIRED} (${progressPct}%)`
                : 'N/A'}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                aiReady ? 'bg-[#16A34A]' : 'bg-[#F59E0B]'
              }`}
              style={{ width: `${aiReady ? 100 : progressPct}%` }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Total Collected Samples (ml_count): {mlCount !== null ? mlCount : 'N/A'} /{' '}
              {FIRMWARE_ANOMALY_BUFFER_SIZE} rolling window
            </span>
            <span>
              Firmware field <code className="font-mono">ai_ready</code>:{' '}
              {aiReady === null ? 'N/A' : aiReady ? 'true' : 'false'}
            </span>
          </div>
        </div>
      </div>

      {/* Algorithm Specifications */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card p-5">
          <div className="text-xs text-[#64748B] dark:text-slate-400">Statistical Method</div>
          <div className="mt-1.5 text-sm font-semibold text-[#172554] dark:text-slate-100">
            Mean, Std Dev &amp; Z-Score
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            Z = (x - μ) / σ over rolling history. No neural network or external LLM is used.
          </p>
        </div>

        <div className="glass-card p-5">
          <div className="text-xs text-[#64748B] dark:text-slate-400">History Buffer &amp; Learning</div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[#172554] tabular-nums dark:text-slate-100">
            {FIRMWARE_ANOMALY_BUFFER_SIZE} samples ({FIRMWARE_LEARNING_SAMPLES_REQUIRED} req.)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            Tracks Voltage, Current, and Active Power histories on the ESP32.
          </p>
        </div>

        <div className="glass-card p-5">
          <div className="text-xs text-[#64748B] dark:text-slate-400">Detection Threshold</div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
            |Z-Score| &gt; {FIRMWARE_ZSCORE_THRESHOLD.toFixed(1)}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            Flags statistical deviation from learned baseline across monitored metrics.
          </p>
        </div>

        <div className="glass-card p-5">
          <div className="text-xs text-[#64748B] dark:text-slate-400">Severe Protection Action</div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[#EF4444] tabular-nums dark:text-red-400">
            Severity &gt; {FIRMWARE_SEVERE_THRESHOLD.toFixed(1)} -&gt; Relay OFF
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            Automatically switches GPIO4 relay OFF if a severe anomaly occurs while ON.
          </p>
        </div>
      </div>

      {/* Firmware API Transparency & Boundaries */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
            <Info className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Firmware Telemetry Boundaries &amp; Notification Scope
          </h3>
        </div>
        <ul className="mt-3.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#64748B] dark:text-slate-300">
          <li>
            The ESP32 <code className="font-mono">/api/status</code> JSON contract exposes{' '}
            <code className="font-mono">ai_ready</code> and <code className="font-mono">ml_count</code> only. It does not transmit individual Z-score magnitudes, anomaly categories, or a historical anomaly event log, so those fields are never fabricated.
          </li>
          <li>
            The firmware Telegram notification stub outputs to Serial only and does not deliver live Telegram messages.
          </li>
          <li>
            For user-configurable overvoltage, overcurrent, power, and power factor rules with persistent logging, use{' '}
            <button
              type="button"
              onClick={() => onNavigate('alarms')}
              className="font-semibold text-[#3B82F6] underline dark:text-blue-400"
            >
              Dashboard Alarm Management
            </button>
            .
          </li>
        </ul>
      </div>
    </div>
  );
}
