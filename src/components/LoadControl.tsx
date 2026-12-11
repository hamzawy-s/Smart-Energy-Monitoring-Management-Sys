import { CheckCircle2, Info, Loader2, Power, ShieldCheck, XCircle, Zap } from 'lucide-react';
import { useState } from 'react';
import type { RelayCommandRecord } from '../types/device';
import type { Esp32StatusResponse } from '../types/telemetry';
import { formatMetric, inferLoadActivity } from '../utils/telemetryLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface LoadControlProps {
  current: Esp32StatusResponse | null;
  available: boolean;
  relayPending: boolean;
  requestedRelayState: boolean | null;
  lastRelayCommand: RelayCommandRecord | null;
  onExecuteRelay: (targetState: boolean) => Promise<RelayCommandRecord>;
  relayBlocked?: boolean;
  relayBlockedReason?: string | null;
  compact?: boolean;
}

export function LoadControlWidget({
  current,
  available,
  relayPending,
  requestedRelayState,
  lastRelayCommand,
  onExecuteRelay,
  relayBlocked = false,
  relayBlockedReason = null,
  compact = false,
}: LoadControlProps) {
  const [confirmTarget, setConfirmTarget] = useState<boolean | null>(null);
  const reportedRelay = available && current ? current.relay : null;
  const loadActivity = inferLoadActivity(current, available);

  const handleConfirm = async () => {
    if (confirmTarget === null) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    await onExecuteRelay(target);
  };

  return (
    <div className="glass-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Connected Load Visual Indicator + Title */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200 ${
              relayPending
                ? 'border-[#3B82F6]/40 bg-[#EFF6FF] text-[#3B82F6] shadow-[0_0_0_4px_rgba(59,130,246,0.1)] dark:bg-blue-500/20 dark:text-blue-400'
                : reportedRelay === true
                  ? 'border-[#16A34A]/30 bg-emerald-50 text-[#16A34A] shadow-[0_6px_18px_rgba(22,163,74,0.15)] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'border-slate-200/80 bg-slate-100/80 text-[#64748B] dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-400'
            }`}
          >
            {relayPending ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
              Load Control — GPIO4 Relay Output
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Commands are verified via follow-up status check before updating state. Physical circuit breaker protection has no remote control.
            </p>
          </div>
        </div>

        {/* Large ON/OFF Switch Controls */}
        <div
          className="flex items-center gap-2 rounded-2xl border border-slate-200/70 bg-[#EFF6FF]/60 p-1.5 shrink-0 dark:border-slate-700/60 dark:bg-slate-800/60"
          role="group"
          aria-label="GPIO4 Relay Control Switch"
        >
          <button
            type="button"
            disabled={!available || relayPending || relayBlocked}
            onClick={() => setConfirmTarget(true)}
            aria-pressed={reportedRelay === true}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
              reportedRelay === true
                ? 'bg-[#16A34A] text-white shadow-[0_6px_16px_rgba(22,163,74,0.28)]'
                : 'bg-[#3B82F6] text-white hover:bg-[#2563EB] shadow-[0_4px_12px_rgba(59,130,246,0.2)]'
            }`}
          >
            <Power className="h-4 w-4" aria-hidden="true" />
            <span>Switch Load ON</span>
          </button>

          <button
            type="button"
            disabled={!available || relayPending || relayBlocked}
            onClick={() => setConfirmTarget(false)}
            aria-pressed={reportedRelay === false}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
              reportedRelay === false
                ? 'bg-slate-700 text-white shadow-sm dark:bg-slate-600'
                : 'bg-white/90 text-[#172554] hover:bg-slate-100 border border-slate-200/80 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Power className="h-4 w-4" aria-hidden="true" />
            <span>Switch Load OFF</span>
          </button>
        </div>
      </div>

      {relayBlocked && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs text-[#B45309] dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200"
        >
          <span className="font-semibold">Relay controls disabled.</span>{' '}
          {relayBlockedReason ??
            'Relay commands are not allowed over a public MQTT broker. Use a private broker with ACLs or trusted HTTP REST.'}
        </div>
      )}

      {/* Three distinct state pillars: Requested, Firmware-Reported, Inferred Load Activity */}
      <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200/60 border-t border-slate-200/50 pt-4 md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-slate-800/70 dark:border-slate-800/70">
        <div className="py-2 md:py-0 md:pr-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Requested State
          </div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-sm font-semibold text-[#172554] dark:text-slate-100">
            {relayPending && (
              <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6] dark:text-blue-400" />
            )}
            <span>
              {relayPending
                ? `Pending -> ${requestedRelayState ? 'ON' : 'OFF'}`
                : requestedRelayState === null
                  ? 'No command issued'
                  : requestedRelayState
                    ? 'ON'
                    : 'OFF'}
            </span>
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {lastRelayCommand
              ? `Last: ${lastRelayCommand.status.toUpperCase()} (${lastRelayCommand.protocol.toUpperCase()})`
              : 'Awaiting operator command'}
          </div>
        </div>

        <div className="py-2 md:px-5 md:py-0">
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Relay Software Output (Firmware-Reported)
          </div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-sm font-semibold">
            {reportedRelay === null ? (
              <span className="text-slate-400">N/A (Unavailable)</span>
            ) : reportedRelay ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-emerald-400" />
                <span className="text-[#16A34A] dark:text-emerald-400">ON</span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-[#64748B] dark:text-slate-400" />
                <span className="text-[#64748B] dark:text-slate-300">OFF</span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Software output state only — no physical contact feedback
          </div>
        </div>

        <div className="py-2 md:py-0 md:pl-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Estimated Load Activity (Inferred)
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[#172554] dark:text-slate-100">
            {loadActivity.label}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {available && current
              ? `Current: ${formatMetric(current.current, 3, current.linked)} A · Mains: ${
                  current.mains_on ? 'Detected' : '< 40V'
                }`
              : loadActivity.detail}
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/50 pt-3.5 text-xs text-[#64748B] dark:border-slate-800/70 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#3B82F6] dark:text-blue-400" />
            <span>{loadActivity.detail}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Circuit Breaker: Physical protection only (no remote switch/status)</span>
          </div>
        </div>
      )}

      {lastRelayCommand?.error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200/80 bg-red-50/80 px-3.5 py-2.5 text-xs text-[#EF4444] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          Command Error: {lastRelayCommand.error}
        </div>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title={`Confirm Relay Switch ${confirmTarget ? 'ON' : 'OFF'}`}
        description={`You are about to command ESP32 GPIO4 to switch the connected electrical load ${
          confirmTarget ? 'ON' : 'OFF'
        }.`}
        details={
          <ul className="list-disc space-y-1 pl-4">
            <li>The dashboard will wait for the HTTP/MQTT response and re-verify state.</li>
            <li>
              The firmware reports its software relay output state only; it cannot independently verify physical mechanical contact closure.
            </li>
          </ul>
        }
        confirmLabel={`Confirm Switch ${confirmTarget ? 'ON' : 'OFF'}`}
        tone={confirmTarget ? 'primary' : 'danger'}
        busy={relayPending}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
