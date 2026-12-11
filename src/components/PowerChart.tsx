import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TelemetrySample } from '../types/telemetry';

export type ChartMetricKey = 'power' | 'voltage' | 'current';

interface PowerChartProps {
  samples: TelemetrySample[];
  metric: ChartMetricKey;
  title: string;
  unit: string;
  color: string;
  heightClass?: string;
}

interface GlassTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string }>;
  label?: string;
  unit: string;
  title: string;
  color: string;
}

function GlassChartTooltip({ active, payload, label, unit, title, color }: GlassTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const val = payload[0]?.value;

  return (
    <div className="rounded-2xl border border-white/80 bg-white/85 px-3.5 py-2.5 text-xs shadow-[0_12px_32px_rgba(59,130,246,0.14)] backdrop-blur-xl dark:border-slate-700/70 dark:bg-slate-900/90">
      <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
        Reception: {label}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span className="text-[#172554] dark:text-slate-200">{title}:</span>
        <span className="font-mono font-semibold text-[#172554] tabular-nums dark:text-white">
          {val ?? 'N/A'} {unit}
        </span>
      </div>
    </div>
  );
}

export function PowerChart({
  samples,
  metric,
  title,
  unit,
  color,
  heightClass = 'h-64',
}: PowerChartProps) {
  const gradId = useId();
  const chartData = samples.map((s) => ({
    time: new Date(s.receivedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    value: Number(s.data[metric].toFixed(metric === 'current' ? 3 : 2)),
    source: s.source,
  }));

  return (
    <div className="glass-panel p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">{title}</h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Dashboard reception timestamps · Persisted samples ({chartData.length})
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-[#64748B] dark:text-slate-400">
          Unit: {unit}
        </span>
      </div>

      {chartData.length === 0 ? (
        <div
          className={`glass-inset flex ${heightClass} items-center justify-center text-xs text-[#64748B] dark:text-slate-400`}
        >
          No valid samples collected in this time window yet.
        </div>
      ) : (
        <div className={heightClass}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.24} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="4 4"
                stroke="#94a3b8"
                strokeOpacity={0.18}
                vertical={false}
              />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 11, fill: '#64748B' }}
                minTickGap={30}
                tickLine={false}
                axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                tickLine={false}
                axisLine={false}
                width={52}
              />
              <Tooltip
                content={<GlassChartTooltip unit={unit} title={title} color={color} />}
                cursor={{ stroke: color, strokeOpacity: 0.35, strokeWidth: 1 }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', color: '#64748B', paddingBottom: '6px' }}
                formatter={() => `${title} (${unit})`}
              />
              <Area
                type="monotone"
                dataKey="value"
                name={title}
                stroke={color}
                strokeWidth={2}
                fill={`url(#${gradId})`}
                activeDot={{ r: 4, fill: color, stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
