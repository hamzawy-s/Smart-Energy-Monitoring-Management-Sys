import { AlertTriangle, CheckCircle2, CircleSlash, Loader2, WifiOff, XCircle } from 'lucide-react';
import type { ConnectionStatus } from '../types/device';

export type IndicatorTone = 'nominal' | 'warning' | 'critical' | 'neutral' | 'connecting';

interface StatusIndicatorProps {
  label: string;
  valueText: string;
  tone: IndicatorTone;
  compact?: boolean;
}

const TONE_TEXT: Record<IndicatorTone, string> = {
  nominal: 'text-[#16A34A] dark:text-emerald-400',
  warning: 'text-[#D97706] dark:text-amber-400',
  critical: 'text-[#EF4444] dark:text-red-400',
  neutral: 'text-[#64748B] dark:text-slate-400',
  connecting: 'text-[#3B82F6] dark:text-blue-400',
};

const TONE_DOT: Record<IndicatorTone, string> = {
  nominal: 'bg-[#16A34A]',
  warning: 'bg-[#F59E0B]',
  critical: 'bg-[#EF4444]',
  neutral: 'bg-slate-400 dark:bg-slate-500',
  connecting: 'bg-[#3B82F6]',
};

const TONE_BG: Record<IndicatorTone, string> = {
  nominal: 'bg-emerald-500/8 border-emerald-500/20',
  warning: 'bg-amber-500/8 border-amber-500/20',
  critical: 'bg-red-500/8 border-red-500/20',
  neutral: 'bg-slate-500/6 border-slate-400/20',
  connecting: 'bg-blue-500/8 border-blue-500/20',
};

export function connectionStatusToTone(status: ConnectionStatus): IndicatorTone {
  switch (status) {
    case 'connected':
      return 'nominal';
    case 'connecting':
      return 'connecting';
    case 'not_configured':
      return 'neutral';
    case 'timeout':
    case 'auth_required':
      return 'warning';
    case 'disconnected':
    case 'cors_blocked':
    case 'error':
      return 'critical';
  }
}

export function formatConnectionStatusLabel(status: ConnectionStatus): string {
  switch (status) {
    case 'connected':
      return 'Connected';
    case 'connecting':
      return 'Connecting';
    case 'disconnected':
      return 'Disconnected';
    case 'auth_required':
      return 'Auth Required';
    case 'cors_blocked':
      return 'CORS Blocked';
    case 'timeout':
      return 'Timeout';
    case 'not_configured':
      return 'Not Configured';
    case 'error':
      return 'Error';
  }
}

export function StatusIndicator({ label, valueText, tone, compact = false }: StatusIndicatorProps) {
  const Icon =
    tone === 'nominal'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'critical'
          ? XCircle
          : tone === 'connecting'
            ? Loader2
            : CircleSlash;

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 ${TONE_BG[tone]}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${TONE_DOT[tone]}`} aria-hidden="true" />
        <span className="text-[#64748B] dark:text-slate-400">{label}</span>
        <span className={`font-medium ${TONE_TEXT[tone]}`}>{valueText}</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs">
      {tone === 'connecting' ? (
        <Icon className={`h-3.5 w-3.5 shrink-0 animate-spin ${TONE_TEXT[tone]}`} aria-hidden="true" />
      ) : (
        <span className={`h-2 w-2 rounded-full shrink-0 ${TONE_DOT[tone]}`} aria-hidden="true" />
      )}
      <span className="text-[#64748B] dark:text-slate-400">{label}:</span>
      <span className={`font-medium ${TONE_TEXT[tone]}`}>{valueText}</span>
    </div>
  );
}

export function DisconnectedBanner({
  title,
  message,
  remediation,
}: {
  title: string;
  message: string;
  remediation?: string;
}) {
  return (
    <div
      role="alert"
      className="glass-panel flex items-start gap-3.5 border-red-200/80 bg-red-50/75 px-5 py-4 text-sm text-[#172554] dark:border-red-500/30 dark:bg-red-950/35 dark:text-red-100"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/12 text-[#EF4444] dark:bg-red-500/20 dark:text-red-400">
        <WifiOff className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#EF4444] dark:text-red-400">Critical</span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <p className="text-sm font-semibold text-[#172554] dark:text-red-100">{title}</p>
        </div>
        <p className="text-xs leading-relaxed text-[#64748B] dark:text-red-200/85">{message}</p>
        {remediation && (
          <p className="text-xs leading-relaxed text-[#172554]/80 dark:text-red-200/75">
            Resolution: {remediation}
          </p>
        )}
      </div>
    </div>
  );
}
