import { ShieldAlert, Zap } from 'lucide-react';
import { LoadControlWidget } from '../components/LoadControl';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { RelayCommandRecord } from '../types/device';
import type { Esp32StatusResponse } from '../types/telemetry';
import { formatMetric } from '../utils/telemetryLogic';

interface LoadControlPageProps {
  current: Esp32StatusResponse | null;
  connectionSummary: ConnectionSummary;
  relayPending: boolean;
  requestedRelayState: boolean | null;
  lastRelayCommand: RelayCommandRecord | null;
  relayHistory: RelayCommandRecord[];
  onExecuteRelay: (targetState: boolean) => Promise<RelayCommandRecord>;
  relayControlBlocked?: boolean;
  relayControlBlockedReason?: string | null;
}

export function LoadControlPage({
  current,
  connectionSummary,
  relayPending,
  requestedRelayState,
  lastRelayCommand,
  relayHistory,
  onExecuteRelay,
  relayControlBlocked = false,
  relayControlBlockedReason = null,
}: LoadControlPageProps) {
  const valid = connectionSummary.isLiveTelemetryValid && current !== null && current.linked;

  return (
    <div className="space-y-6">
      <LoadControlWidget
        current={current}
        available={connectionSummary.isLiveTelemetryValid && current !== null}
        relayPending={relayPending}
        requestedRelayState={requestedRelayState}
        lastRelayCommand={lastRelayCommand}
        onExecuteRelay={onExecuteRelay}
        relayBlocked={relayControlBlocked}
        relayBlockedReason={relayControlBlockedReason}
      />

      {/* Load Electrical Summary + Physical Circuit Breaker Boundary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-panel p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
              <Zap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                Connected Load Electrical Measurements
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Used to infer load activity alongside the firmware relay output flag.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-200/50 pt-4 sm:grid-cols-4 dark:border-slate-800/70">
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Mains (&gt;40V)</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#172554] dark:text-slate-100">
                {valid ? (current.mains_on ? 'Detected' : 'Absent') : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Voltage</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.voltage, 2, valid)} V
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Current</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.current, 3, valid)} A
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Active Power</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#172554] tabular-nums dark:text-slate-100">
                {formatMetric(current?.power, 2, valid)} W
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/12 text-[#F59E0B] dark:bg-amber-500/20 dark:text-amber-400">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
              Circuit Breaker — Physical Protection Boundary
            </h3>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#64748B] dark:text-slate-300">
            The circuit breaker provides passive hardware overcurrent protection inline before the relay and load. It is not wired to an ESP32 GPIO and exposes neither remote switching nor trip-state telemetry.
          </p>
          <div className="glass-inset mt-3.5 px-3.5 py-2.5 text-xs text-[#64748B] dark:text-slate-300">
            Trip Feedback Status: <strong className="text-[#172554] dark:text-slate-100">Unavailable in current firmware</strong>
          </div>
        </div>
      </div>

      {/* Command Verification History */}
      <div className="glass-panel p-5 sm:p-6">
        <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
          Relay Command Verification Log
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
          Tracks each relay command from request through follow-up verification.
        </p>

        {relayHistory.length === 0 ? (
          <div className="glass-inset mt-4 p-6 text-center text-xs text-[#64748B] dark:text-slate-400">
            No relay commands have been executed during this session yet.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 text-[#64748B] dark:border-slate-800/70 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Requested Time</th>
                  <th className="py-2.5 pr-4 font-medium">Target</th>
                  <th className="py-2.5 pr-4 font-medium">Protocol</th>
                  <th className="py-2.5 pr-4 font-medium">Verification Result</th>
                  <th className="py-2.5 pr-4 font-medium">Reported State</th>
                  <th className="py-2.5 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/60">
                {relayHistory.map((cmd) => (
                  <tr
                    key={cmd.id}
                    className="text-[#172554] transition-colors hover:bg-[#EFF6FF]/45 dark:text-slate-300 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-4 font-mono tabular-nums">
                      {new Date(cmd.requestedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold">
                      {cmd.requestedState ? 'ON' : 'OFF'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono uppercase">{cmd.protocol}</td>
                    <td className="py-2.5 pr-4 font-semibold">
                      <span
                        className={
                          cmd.status === 'verified'
                            ? 'text-[#16A34A] dark:text-emerald-400'
                            : cmd.status === 'pending'
                              ? 'text-[#3B82F6] dark:text-blue-400'
                              : 'text-[#EF4444] dark:text-red-400'
                        }
                      >
                        {cmd.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono">
                      {cmd.reportedRelay === undefined ? 'N/A' : cmd.reportedRelay ? 'ON' : 'OFF'}
                    </td>
                    <td className="py-2.5 text-[#64748B] dark:text-slate-400">
                      {cmd.error ??
                        (cmd.verifiedAt
                          ? `Confirmed in ${cmd.verifiedAt - cmd.requestedAt} ms`
                          : 'Waiting for confirmation')}
                    </td>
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
