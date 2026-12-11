import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TelemetrySample } from '../types/telemetry';

export type EnergyBucketMode = 'daily' | 'weekly' | 'monthly';

interface EnergyChartProps {
  samples: TelemetrySample[];
  bucketMode: EnergyBucketMode;
}

function getBucketKey(ts: number, mode: EnergyBucketMode): string {
  const d = new Date(ts);
  if (mode === 'daily') {
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  }
  if (mode === 'weekly') {
    return d.toLocaleDateString([], { weekday: 'short', month: 'numeric', day: 'numeric' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

interface EnergyTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number | string; payload?: { kwh: number; avgPowerW: number } }>;
  label?: string;
}

function GlassEnergyTooltip({ active, payload, label }: EnergyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-2xl border border-white/80 bg-white/88 px-3.5 py-2.5 text-xs shadow-[0_12px_32px_rgba(59,130,246,0.14)] backdrop-blur-xl dark:border-slate-700/70 dark:bg-slate-900/90">
      <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">{label}</div>
      <div className="mt-1 space-y-0.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#64748B] dark:text-slate-400">Energy</span>
          <span className="font-semibold text-[#172554] dark:text-white">
            {Number(row?.kwh ?? 0).toFixed(4)} kWh
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#64748B] dark:text-slate-400">Avg Power</span>
          <span className="font-medium text-[#3B82F6] dark:text-blue-400">
            {row?.avgPowerW ?? 0} W
          </span>
        </div>
      </div>
    </div>
  );
}

export function EnergyChart({ samples, bucketMode }: EnergyChartProps) {
  const barGradId = useId();
  const buckets = new Map<string, { energyDelta: number; avgPowerSum: number; count: number }>();

  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i];
    if (!cur.valid || !cur.data.linked) continue;
    const key = getBucketKey(cur.receivedAt, bucketMode);
    const entry = buckets.get(key) ?? { energyDelta: 0, avgPowerSum: 0, count: 0 };
    entry.avgPowerSum += cur.data.power;
    entry.count += 1;

    if (i > 0) {
      const prev = samples[i - 1];
      const diff = cur.data.total_kwh - prev.data.total_kwh;
      if (diff >= 0 && diff < 50) {
        entry.energyDelta += diff;
      } else {
        const dtHours = Math.max(0, (cur.receivedAt - prev.receivedAt) / 3_600_000);
        entry.energyDelta += (cur.data.power / 1000) * dtHours;
      }
    }
    buckets.set(key, entry);
  }

  const data = Array.from(buckets.entries()).map(([label, v]) => ({
    label,
    kwh: Number(v.energyDelta.toFixed(4)),
    avgPowerW: Number((v.avgPowerSum / Math.max(1, v.count)).toFixed(1)),
  }));

  return (
    <div className="glass-panel p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Reconstructed Energy Consumption (
            {bucketMode === 'daily'
              ? 'Hourly Bins'
              : bucketMode === 'weekly'
                ? 'Daily Bins'
                : 'Monthly Bins'}
            )
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Reconstructed strictly from locally &amp; server-persisted dashboard samples (ESP32 keeps counters in volatile RAM).
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-[#64748B] dark:text-slate-400">
          Unit: kWh
        </span>
      </div>

      {data.length === 0 ? (
        <div className="glass-inset flex h-64 items-center justify-center text-xs text-[#64748B] dark:text-slate-400">
          Accumulating telemetry samples to build reconstructed energy intervals.
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#60A5FA" stopOpacity={0.65} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="4 4"
                stroke="#94a3b8"
                strokeOpacity={0.18}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
              <Tooltip
                content={<GlassEnergyTooltip />}
                cursor={{ fill: 'rgba(59,130,246,0.06)' }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', color: '#64748B', paddingBottom: '6px' }}
                formatter={() => 'Reconstructed Energy (kWh)'}
              />
              <Bar
                dataKey="kwh"
                fill={`url(#${barGradId})`}
                radius={[8, 8, 2, 2]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
