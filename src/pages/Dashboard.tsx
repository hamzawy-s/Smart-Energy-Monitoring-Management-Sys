import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  Cpu,
  DollarSign,
  Gauge,
  Percent,
  Radio,
  ShieldAlert,
  Waves,
  Zap,
} from 'lucide-react';
import { LoadControlWidget } from '../components/LoadControl';
import { MetricCard } from '../components/MetricCard';
import { PowerChart } from '../components/PowerChart';
import { DisconnectedBanner, type IndicatorTone } from '../components/StatusIndicator';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { AppPageId, AppSettings } from '../types/configuration';
import type { OperatingMode, RelayCommandRecord } from '../types/device';
import type { Esp32StatusResponse, TelemetrySample } from '../types/telemetry';
import {
  FIRMWARE_LEARNING_SAMPLES_REQUIRED,
  calculateEstimatedCosts,
  filterHistoryByRange,
  formatMetric,
} from '../utils/telemetryLogic';

interface DashboardPageProps {
  mode: OperatingMode;
  settings: AppSettings;
  current: Esp32StatusResponse | null;
  previous: Esp32StatusResponse | null;
  history: TelemetrySample[];
  connectionSummary: ConnectionSummary;
  relayPending: boolean;
  requestedRelayState: boolean | null;
  lastRelayCommand: RelayCommandRecord | null;
  onExecuteRelay: (targetState: boolean) => Promise<RelayCommandRecord>;
  relayControlBlocked?: boolean;
  relayControlBlockedReason?: string | null;
  onNavigate: (page: AppPageId) => void;
}

export function DashboardPage({
  mode,
  settings,
  current,
  previous,
  history,
  connectionSummary,
  relayPending,
  requestedRelayState,
  lastRelayCommand,
  onExecuteRelay,
  relayControlBlocked = false,
  relayControlBlockedReason = null,
  onNavigate,
}: DashboardPageProps) {
  const valid = connectionSummary.isLiveTelemetryValid && current !== null && current.linked;
  const recentSamples = filterHistoryByRange(history, 5);
  const sparkSamples = recentSamples.slice(-24);
  const prevValid = previous !== null && previous.linked;

  const voltageSeries = sparkSamples.map((s) => s.data.voltage);
  const currentSeries = sparkSamples.map((s) => s.data.current);
  const powerSeries = sparkSamples.map((s) => s.data.power);
  const apparentSeries = sparkSamples.map((s) => s.data.apparent_power);

  const voltageTone: IndicatorTone = !valid
    ? 'neutral'
    : !current.mains_on
      ? 'critical'
      : current.voltage > settings.alarms.maxVoltage
        ? 'warning'
        : 'nominal';

  const pfTone: IndicatorTone = !valid
    ? 'neutral'
    : current.mains_on && current.current >= 0.05 && current.power_factor < settings.alarms.minPowerFactor
      ? 'warning'
      : 'nominal';

  const costs = calculateEstimatedCosts(
    valid ? current.total_kwh : null,
    valid ? current.today_kwh : null,
    settings.tariffPerKwh
  );

  const todayEnergySharePct =
    valid && current.total_kwh > 0
      ? Math.min(100, (current.today_kwh / current.total_kwh) * 100)
      : 0;

  const frequencyLockPct =
    valid && current.mains_on
      ? Math.max(0, Math.min(100, ((current.frequency - 48) / 4) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Mode & Connection Status Notice */}
      {mode === 'demo' ? (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 border-amber-200/80 bg-amber-50/75 px-5 py-3.5 text-xs text-[#172554] dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[#F59E0B] dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <span>
              <strong>DEMO MODE Active:</strong> Displaying electrically consistent simulated telemetry. Switch to <strong>LIVE MODE</strong> in the header to query actual ESP32 hardware.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('devices')}
            className="rounded-xl border border-amber-300/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100/70 dark:border-amber-500/40 dark:bg-slate-900/60 dark:text-amber-300 whitespace-nowrap"
          >
            Open Testing Lab
          </button>
        </div>
      ) : !connectionSummary.isLiveTelemetryValid ? (
        <DisconnectedBanner
          title={`LIVE MODE — ${
            settings.communicationProtocol === 'rest'
              ? 'ESP32 HTTP REST Disconnected'
              : 'MQTT Broker Not Receiving Telemetry'
          }`}
          message={
            connectionSummary.lastError?.message ??
            'No live telemetry response has been received from the ESP32.'
          }
          remediation={connectionSummary.lastError?.remediation}
        />
      ) : current && !current.linked ? (
        <DisconnectedBanner
          title="ESP32 Connected — HLW8110 Meter Communication Lost (linked = false)"
          message="The ESP32 controller responded, but UART Serial2 communication with the HLW8110 module is unlinked. Measurement values are shown as N/A."
          remediation="Check HLW8110 TX->GPIO16 (RX2), RX->GPIO17 (TX2), 5V power, and 9600 8E1 wiring."
        />
      ) : null}

      {/* 8 Electrical KPI Cards */}
      <section aria-label="Electrical Measurements">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
            Live Electrical Telemetry (HLW8110)
          </h2>
          <span className="text-xs text-[#64748B] dark:text-slate-400">
            Mains Threshold: 40.00 V · Units: RMS
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            name="Voltage"
            icon={Zap}
            value={formatMetric(current?.voltage, 2, valid)}
            unit="V"
            statusText={
              !valid
                ? 'Unavailable'
                : !current.mains_on
                  ? 'Mains < 40V'
                  : current.voltage > settings.alarms.maxVoltage
                    ? 'Overvoltage'
                    : 'Mains Normal'
            }
            statusTone={voltageTone}
            currentNumeric={valid ? current.voltage : null}
            previousValue={prevValid ? previous.voltage : null}
            decimals={2}
            trendHint="RMS Line"
            visualization="sparkline"
            sparklineValues={voltageSeries}
          />
          <MetricCard
            name="Current"
            icon={Activity}
            value={formatMetric(current?.current, 3, valid)}
            unit="A"
            statusText={
              !valid
                ? 'Unavailable'
                : current.current > settings.alarms.maxCurrent
                  ? 'Overcurrent'
                  : current.current < 0.05
                    ? 'No Current'
                    : 'Nominal'
            }
            statusTone={
              !valid
                ? 'neutral'
                : current.current > settings.alarms.maxCurrent
                  ? 'critical'
                  : current.current < 0.05
                    ? 'neutral'
                    : 'nominal'
            }
            currentNumeric={valid ? current.current : null}
            previousValue={prevValid ? previous.current : null}
            decimals={3}
            trendHint="RMS Load"
            visualization="sparkline"
            sparklineValues={currentSeries}
          />
          <MetricCard
            name="Active Power"
            icon={Gauge}
            value={formatMetric(current?.power, 2, valid)}
            unit="W"
            statusText={
              !valid
                ? 'Unavailable'
                : current.power > settings.alarms.maxPower
                  ? 'High Power'
                  : !current.relay || current.power < 1
                    ? 'No Draw'
                    : 'Active'
            }
            statusTone={
              !valid
                ? 'neutral'
                : current.power > settings.alarms.maxPower
                  ? 'critical'
                  : !current.relay || current.power < 1
                    ? 'neutral'
                    : 'nominal'
            }
            currentNumeric={valid ? current.power : null}
            previousValue={prevValid ? previous.power : null}
            decimals={2}
            trendHint="Real Power"
            visualization="sparkline"
            sparklineValues={powerSeries}
          />
          <MetricCard
            name="Apparent Power"
            icon={Waves}
            value={formatMetric(current?.apparent_power, 2, valid)}
            unit="VA"
            statusText={!valid ? 'Unavailable' : 'V × I'}
            statusTone={valid ? 'nominal' : 'neutral'}
            currentNumeric={valid ? current.apparent_power : null}
            previousValue={prevValid ? previous.apparent_power : null}
            decimals={2}
            trendHint="Total VA"
            visualization="sparkline"
            sparklineValues={apparentSeries}
          />
          <MetricCard
            name="Energy Consumption"
            icon={BatteryCharging}
            value={formatMetric(current?.total_kwh, 3, valid)}
            unit="kWh"
            statusText={!valid ? 'Unavailable' : 'Firmware Total'}
            statusTone={valid ? 'nominal' : 'neutral'}
            currentNumeric={valid ? current.total_kwh : null}
            previousValue={prevValid ? previous.total_kwh : null}
            decimals={3}
            trendHint="In-Memory Counter"
            visualization="bar"
            gaugePercent={valid ? Math.min(100, (current.total_kwh / 10) * 100) : 0}
            gaugeLabel="Session scale (0–10 kWh)"
          />
          <MetricCard
            name="Today's Energy"
            icon={CalendarClock}
            value={formatMetric(current?.today_kwh, 3, valid)}
            unit="kWh"
            statusText={!valid ? 'Unavailable' : 'Daily Counter'}
            statusTone={valid ? 'nominal' : 'neutral'}
            currentNumeric={valid ? current.today_kwh : null}
            previousValue={prevValid ? previous.today_kwh : null}
            decimals={3}
            trendHint="Firmware Counter"
            visualization="bar"
            gaugePercent={todayEnergySharePct}
            gaugeLabel="Share of total counter"
          />
          <MetricCard
            name="Power Factor"
            icon={Percent}
            value={formatMetric(current?.power_factor, 2, valid)}
            unit="PF"
            statusText={
              !valid
                ? 'Unavailable'
                : current.mains_on && current.current >= 0.05 && current.power_factor < settings.alarms.minPowerFactor
                  ? 'Low PF'
                  : 'Nominal'
            }
            statusTone={pfTone}
            currentNumeric={valid ? current.power_factor : null}
            previousValue={prevValid ? previous.power_factor : null}
            decimals={2}
            trendHint="cos(φ)"
            visualization="gauge"
            gaugePercent={valid ? current.power_factor * 100 : 0}
            gaugeLabel="Efficiency ratio"
          />
          <MetricCard
            name="Frequency"
            icon={Radio}
            value={formatMetric(current?.frequency, 2, valid)}
            unit="Hz"
            statusText={!valid ? 'Unavailable' : current.mains_on ? 'Locked' : 'No Signal'}
            statusTone={!valid ? 'neutral' : current.mains_on ? 'nominal' : 'warning'}
            currentNumeric={valid ? current.frequency : null}
            previousValue={prevValid ? previous.frequency : null}
            decimals={2}
            trendHint="AC Mains"
            visualization="gauge"
            gaugePercent={frequencyLockPct}
            gaugeLabel="Grid band (48–52 Hz)"
          />
        </div>
      </section>

      {/* Prominent Load Control */}
      <LoadControlWidget
        current={current}
        available={connectionSummary.isLiveTelemetryValid && current !== null}
        relayPending={relayPending}
        requestedRelayState={requestedRelayState}
        lastRelayCommand={lastRelayCommand}
        onExecuteRelay={onExecuteRelay}
        relayBlocked={relayControlBlocked}
        relayBlockedReason={relayControlBlockedReason}
        compact
      />

      {/* Chart + Anomaly & Cost Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <PowerChart
            samples={recentSamples}
            metric="power"
            title="Active Power Trend (Last 5 Minutes)"
            unit="W"
            color="#3B82F6"
          />
        </div>

        <div className="space-y-4">
          {/* Firmware Statistical Anomaly Status */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
                  Firmware Anomaly Engine
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('anomaly-detection')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline dark:text-blue-400"
              >
                Details
              </button>
            </div>
            <div className="mt-3.5 text-xs text-[#64748B] dark:text-slate-300">
              {!connectionSummary.isLiveTelemetryValid || !current ? (
                <span className="font-mono text-slate-400">N/A (Disconnected)</span>
              ) : current.ai_ready ? (
                <div className="space-y-1">
                  <div className="font-semibold text-[#16A34A] dark:text-emerald-400">
                    Detection Engine Ready
                  </div>
                  <div className="font-mono text-[#64748B] tabular-nums dark:text-slate-400">
                    Samples: {current.ml_count} / 100 (Z-Score |Z| &gt; 2.5)
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#D97706] dark:text-amber-400">
                      Learning
                    </span>
                    <span className="font-mono tabular-nums text-[#172554] dark:text-slate-200">
                      {current.ml_count} / {FIRMWARE_LEARNING_SAMPLES_REQUIRED}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          (current.ml_count / FIRMWARE_LEARNING_SAMPLES_REQUIRED) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dual Cost Comparison */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                  <DollarSign className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
                  Electricity Cost
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline dark:text-blue-400"
              >
                Analytics
              </button>
            </div>
            <div className="mt-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200/50 pb-2 dark:border-slate-800/70">
                <span className="text-[#64748B] dark:text-slate-400">
                  ESP32 Reported (1.5 EGP/kWh)
                </span>
                <span className="font-mono font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                  {valid ? `${current.cost.toFixed(3)} EGP` : 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-slate-400">
                  Dashboard Est. ({settings.tariffPerKwh.toFixed(2)} {settings.currency}/kWh)
                </span>
                <span className="font-mono font-semibold text-[#3B82F6] tabular-nums dark:text-blue-400">
                  {costs.estimatedTotalCost !== null
                    ? `${costs.estimatedTotalCost.toFixed(3)} ${settings.currency}`
                    : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* Hardware Summary Link */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
                  Hardware Interfaces
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('architecture')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline dark:text-blue-400"
              >
                Diagram
              </button>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-[#64748B] dark:text-slate-400">
              <div>HLW8110: UART Serial2 (9600 8E1 · GPIO16/17)</div>
              <div>Relay Output: ESP32 GPIO4</div>
              <div>Breaker: Physical protection (no remote API)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
