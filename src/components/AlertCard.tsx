import { AlertTriangle, Check, CheckCircle2, XCircle } from 'lucide-react';
import type { DashboardAlert } from '../types/alarms';

interface AlertCardProps {
  alert: DashboardAlert;
  onAcknowledge: (id: string) => void;
}

export function AlertCard({ alert, onAcknowledge }: AlertCardProps) {
  const isCritical = alert.severity === 'critical';

  return (
    <div
      className={`glass-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${
        isCritical && !alert.acknowledged
          ? 'border-red-300/70 dark:border-red-500/35'
          : ''
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            isCritical
              ? 'bg-red-500/12 text-[#EF4444] dark:bg-red-500/20 dark:text-red-400'
              : 'bg-amber-500/12 text-[#F59E0B] dark:bg-amber-500/20 dark:text-amber-400'
          }`}
        >
          {isCritical ? (
            <XCircle className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`font-semibold ${
                isCritical
                  ? 'text-[#EF4444] dark:text-red-400'
                  : 'text-[#D97706] dark:text-amber-400'
              }`}
            >
              {isCritical ? 'Critical' : 'Warning'}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold text-[#172554] dark:text-slate-100">{alert.label}</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-[#64748B] tabular-nums dark:text-slate-400">
              {new Date(alert.timestamp).toLocaleString()}
            </span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums dark:text-slate-300">
            Measured: {alert.currentValue.toFixed(2)} {alert.unit} · Threshold:{' '}
            {alert.threshold} {alert.unit} · Source: {alert.source}
          </div>
        </div>
      </div>

      {alert.acknowledged ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A] dark:text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Acknowledged</span>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => onAcknowledge(alert.id)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-1.5 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] hover:border-[#3B82F6]/30 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <Check className="h-3.5 w-3.5 text-[#3B82F6] dark:text-blue-400" aria-hidden="true" />
          <span>Acknowledge</span>
        </button>
      )}
    </div>
  );
}
