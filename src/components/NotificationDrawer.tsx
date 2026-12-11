import { Bell, X } from 'lucide-react';
import type { DashboardAlert } from '../types/alarms';
import { AlertCard } from './AlertCard';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: DashboardAlert[];
  onAcknowledge: (id: string) => void;
  onAcknowledgeAll: () => void;
  onGoToAlarms: () => void;
}

export function NotificationDrawer({
  open,
  onClose,
  alerts,
  onAcknowledge,
  onAcknowledgeAll,
  onGoToAlarms,
}: NotificationDrawerProps) {
  if (!open) return null;
  const recent = alerts.slice(0, 12);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
    >
      <div className="glass-panel flex h-full w-full max-w-md flex-col overflow-hidden shadow-[0_24px_60px_rgba(23,37,84,0.22)]">
        <div className="flex items-center justify-between border-b border-slate-200/60 px-5 py-4 dark:border-slate-800/70">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/20 dark:text-blue-400">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
              Dashboard Notification Center
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification center"
            className="rounded-xl p-1.5 text-[#64748B] transition-colors hover:bg-[#EFF6FF] hover:text-[#172554] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-slate-200/50 bg-[#EFF6FF]/45 px-5 py-2.5 text-xs dark:border-slate-800/70 dark:bg-slate-900/50">
          <span className="text-[#64748B] dark:text-slate-400">
            Dashboard Threshold Alerts (separate from ESP32 Z-Score engine)
          </span>
          {alerts.some((a) => !a.acknowledged) && (
            <button
              type="button"
              onClick={onAcknowledgeAll}
              className="font-semibold text-[#3B82F6] hover:underline dark:text-blue-400 whitespace-nowrap"
            >
              Acknowledge All
            </button>
          )}
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {recent.length === 0 ? (
            <div className="glass-inset p-6 text-center text-xs text-[#64748B] dark:text-slate-400">
              No dashboard threshold alerts recorded.
            </div>
          ) : (
            recent.map((alert) => (
              <AlertCard key={alert.id} alert={alert} onAcknowledge={onAcknowledge} />
            ))
          )}
        </div>

        <div className="border-t border-slate-200/50 px-5 py-3.5 dark:border-slate-800/70">
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToAlarms();
            }}
            className="w-full rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(59,130,246,0.25)] transition-colors hover:bg-[#2563EB]"
          >
            Open Alarm Management
          </button>
        </div>
      </div>
    </div>
  );
}
