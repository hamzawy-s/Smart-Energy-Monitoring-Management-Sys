import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import type { IndicatorTone } from './StatusIndicator';

export type MetricVisualization = 'sparkline' | 'gauge' | 'bar' | 'minimal';

interface MetricCardProps {
  name: string;
  value: string;
  unit: string;
  icon: LucideIcon;
  statusText: string;
  statusTone: IndicatorTone;
  previousValue?: number | null;
  currentNumeric?: number | null;
  decimals?: number;
  trendHint?: string;
  visualization?: MetricVisualization;
  sparklineValues?: number[];
  gaugePercent?: number;
  gaugeLabel?: string;
}

const STATUS_TEXT_COLOR: Record<IndicatorTone, string> = {
  nominal: 'text-[#16A34A] dark:text-emerald-400',
  warning: 'text-[#D97706] dark:text-amber-400',
  critical: 'text-[#EF4444] dark:text-red-400',
  neutral: 'text-[#64748B] dark:text-slate-400',
  connecting: 'text-[#3B82F6] dark:text-blue-400',
};

const STATUS_DOT_COLOR: Record<IndicatorTone, string> = {
  nominal: 'bg-[#16A34A]',
  warning: 'bg-[#F59E0B]',
  critical: 'bg-[#EF4444]',
  neutral: 'bg-slate-400 dark:bg-slate-500',
  connecting: 'bg-[#3B82F6]',
};

function MiniSparkline({ values }: { values: number[] }) {
  const gradId = useId();
  if (values.length < 2) {
    return (
      <div className="flex h-9 items-center">
        <div className="h-[2px] w-full rounded-full bg-[#EFF6FF] dark:bg-slate-800" />
      </div>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 140;
  const height = 34;

  const coords = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const y = height - 4 - ((v - min) / span) * (height - 8);
    return { x, y };
  });

  const linePath = coords.reduce((acc, point, idx, arr) => {
    if (idx === 0) return `M ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    const prev = arr[idx - 1];
    const midX = ((prev.x + point.x) / 2).toFixed(1);
    const midY = ((prev.y + point.y) / 2).toFixed(1);
    if (idx === arr.length - 1) {
      return `${acc} Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    }
    return `${acc} Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${midX} ${midY}`;
  }, '');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-9 w-full overflow-visible"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="#3B82F6"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MetricCard({
  name,
  value,
  unit,
  icon: Icon,
  statusText,
  statusTone,
  previousValue,
  currentNumeric,
  decimals = 2,
  trendHint,
  visualization = 'sparkline',
  sparklineValues = [],
  gaugePercent,
  gaugeLabel,
}: MetricCardProps) {
  const isAvailable = value !== 'N/A';
  let deltaText: string | null = null;
  let deltaDirection: 'up' | 'down' | 'flat' = 'flat';

  if (
    isAvailable &&
    currentNumeric !== null &&
    currentNumeric !== undefined &&
    previousValue !== null &&
    previousValue !== undefined &&
    Number.isFinite(currentNumeric) &&
    Number.isFinite(previousValue)
  ) {
    const diff = currentNumeric - previousValue;
    const threshold = Math.pow(10, -decimals) * 0.5;
    if (Math.abs(diff) > threshold) {
      deltaDirection = diff > 0 ? 'up' : 'down';
      deltaText = `${diff > 0 ? '+' : ''}${diff.toFixed(decimals)} ${unit}`;
    } else {
      deltaText = 'Steady';
    }
  }

  const clampedPct = Math.max(0, Math.min(100, gaugePercent ?? 0));

  return (
    <div className="glass-card flex flex-col justify-between p-5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[13px] font-medium leading-snug text-[#64748B] dark:text-slate-300">
            {name}
          </span>
        </div>

        <span
          className={`mt-1 inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${STATUS_TEXT_COLOR[statusTone]}`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_COLOR[statusTone]}`}
            aria-hidden="true"
          />
          <span>{statusText}</span>
        </span>
      </div>

      {/* Primary Numeric Focus */}
      <div className="mt-4 flex items-baseline gap-1.5">
        <span
          className={`font-mono text-[30px] leading-none font-semibold tracking-tight tabular-nums ${
            isAvailable
              ? 'text-[#172554] dark:text-slate-50'
              : 'text-slate-400 dark:text-slate-600'
          }`}
        >
          {value}
        </span>
        {isAvailable && (
          <span className="font-mono text-xs font-medium text-[#64748B] dark:text-slate-400">
            {unit}
          </span>
        )}
      </div>

      {/* Subtle Visualization Zone */}
      <div className="mt-3.5">
        {visualization === 'sparkline' && <MiniSparkline values={isAvailable ? sparklineValues : []} />}
        {(visualization === 'gauge' || visualization === 'bar') && (
          <div className="space-y-1.5 py-1">
            <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-slate-400">
              <span>{gaugeLabel ?? 'Operating range'}</span>
              <span className="font-mono tabular-nums">
                {isAvailable ? `${Math.round(clampedPct)}%` : 'N/A'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#60A5FA] to-[#3B82F6] transition-all duration-300"
                style={{ width: `${isAvailable ? clampedPct : 0}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer Comparison Row */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/50 pt-2.5 text-xs text-[#64748B] dark:border-slate-800/70 dark:text-slate-400">
        {deltaText ? (
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            {deltaDirection === 'up' && (
              <ArrowUpRight className="h-3.5 w-3.5 text-[#3B82F6] dark:text-blue-400" aria-hidden="true" />
            )}
            {deltaDirection === 'down' && (
              <ArrowDownRight className="h-3.5 w-3.5 text-[#64748B] dark:text-slate-400" aria-hidden="true" />
            )}
            {deltaDirection === 'flat' && (
              <Minus className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{deltaText}</span>
          </span>
        ) : (
          <span className="whitespace-nowrap">{isAvailable ? 'Current sample' : 'No reading'}</span>
        )}
        {trendHint && <span className="truncate text-right text-[11px] opacity-80">{trendHint}</span>}
      </div>
    </div>
  );
}
