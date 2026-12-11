import { Bell, Clock, Menu, Settings, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { AppPageId, CommunicationProtocol } from '../types/configuration';
import type { OperatingMode } from '../types/device';
import type { Esp32StatusResponse } from '../types/telemetry';
import { NAV_ITEMS } from './Sidebar';
import {
  StatusIndicator,
  connectionStatusToTone,
  formatConnectionStatusLabel,
} from './StatusIndicator';

interface HeaderProps {
  activePage: AppPageId;
  mode: OperatingMode;
  protocol: CommunicationProtocol;
  onSwitchMode: (mode: OperatingMode) => void;
  connectionSummary: ConnectionSummary;
  current: Esp32StatusResponse | null;
  lastUpdatedAt: number | null;
  unacknowledgedAlerts: number;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenMobileMenu: () => void;
}

export function Header({
  activePage,
  mode,
  protocol,
  onSwitchMode,
  connectionSummary,
  current,
  lastUpdatedAt,
  unacknowledgedAlerts,
  onOpenNotifications,
  onOpenSettings,
  onOpenMobileMenu,
}: HeaderProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const activeNav = NAV_ITEMS.find((n) => n.id === activePage);
  const lastUpdatedText = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Never';

  const currentDateTimeText = now.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const restTone = connectionStatusToTone(connectionSummary.restStatus);
  const mqttTone = connectionStatusToTone(connectionSummary.mqttStatus);
  const hlwTone =
    connectionSummary.hlwStatus === 'linked'
      ? 'nominal'
      : connectionSummary.hlwStatus === 'unlinked'
        ? 'critical'
        : 'neutral';

  const relayStateLabel =
    connectionSummary.isLiveTelemetryValid && current
      ? current.relay
        ? 'ON (Reported)'
        : 'OFF (Reported)'
      : 'Unavailable';

  const relayTone =
    connectionSummary.isLiveTelemetryValid && current
      ? current.relay
        ? 'nominal'
        : 'neutral'
      : 'neutral';

  return (
    <header className="mx-4 mt-4 lg:sticky lg:top-4 lg:z-30 lg:mx-6">
      <div className="glass-panel px-4 py-3 sm:px-5">
        {/* Top Row: Title + Breadcrumb | Controls + Profile + Clock */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200/70 bg-white/80 p-2 text-[#172554] hover:bg-[#EFF6FF] lg:hidden dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-200 shrink-0"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <div className="hidden items-center gap-1.5 text-[11px] font-medium text-[#64748B] sm:flex dark:text-slate-400">
                <span className="whitespace-nowrap">SMART SYSTEMS</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeNav?.label ?? 'Overview'}</span>
              </div>
              <h1 className="truncate font-display text-lg font-semibold tracking-tight text-[#172554] sm:text-xl dark:text-slate-100">
                {activeNav?.label ?? 'Overview'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Live Date & Time */}
            <div className="hidden items-center gap-1.5 rounded-xl bg-[#EFF6FF]/80 px-2.5 py-1.5 text-xs text-[#64748B] xl:inline-flex dark:bg-slate-800/70 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-[#3B82F6] dark:text-blue-400" aria-hidden="true" />
              <span className="font-mono tabular-nums whitespace-nowrap">{currentDateTimeText}</span>
            </div>

            {/* Operating Mode Segmented Control */}
            <div
              role="group"
              aria-label="Operating mode selector"
              className="flex items-center rounded-xl border border-slate-200/70 bg-[#EFF6FF]/75 p-0.5 dark:border-slate-700/60 dark:bg-slate-800/75"
            >
              <button
                type="button"
                onClick={() => onSwitchMode('demo')}
                aria-pressed={mode === 'demo'}
                className={`rounded-[10px] px-2.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                  mode === 'demo'
                    ? 'bg-[#F59E0B] text-white shadow-[0_2px_8px_rgba(245,158,11,0.28)]'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">DEMO</span>
                <span className="hidden sm:inline">DEMO MODE</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('live')}
                aria-pressed={mode === 'live'}
                className={`rounded-[10px] px-2.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                  mode === 'live'
                    ? 'bg-[#16A34A] text-white shadow-[0_2px_8px_rgba(22,163,74,0.28)]'
                    : 'text-[#64748B] hover:text-[#172554] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">LIVE</span>
                <span className="hidden sm:inline">LIVE MODE</span>
              </button>
            </div>

            {/* Notifications */}
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Open notification center (${unacknowledgedAlerts} unacknowledged alerts)`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/70 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5 text-[#3B82F6] dark:text-blue-400" aria-hidden="true" />
              <span className="hidden sm:inline">Alerts</span>
              {unacknowledgedAlerts > 0 && (
                <span className="font-mono font-semibold text-[#EF4444] tabular-nums dark:text-red-400">
                  ({unacknowledgedAlerts})
                </span>
              )}
            </button>

            {/* Quick Settings */}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open Settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/70 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#172554] transition-colors hover:bg-[#EFF6FF] dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5 text-[#64748B] dark:text-slate-400" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            {/* Operator Profile */}
            <div
              className="hidden items-center gap-2 rounded-xl border border-slate-200/60 bg-white/70 px-2.5 py-1 md:inline-flex dark:border-slate-700/60 dark:bg-slate-800/70"
              title="SMART SYSTEMS Engineering Operator"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/20 dark:text-blue-400">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#172554] dark:text-slate-200 whitespace-nowrap">
                Operator
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Telemetry & Connectivity Strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-200/50 pt-2.5 text-xs dark:border-slate-800/70">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusIndicator
              label="HTTP REST"
              valueText={
                mode === 'demo' && protocol === 'rest'
                  ? 'Simulated'
                  : formatConnectionStatusLabel(connectionSummary.restStatus)
              }
              tone={mode === 'demo' && protocol === 'rest' ? 'warning' : restTone}
            />
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <StatusIndicator
              label="MQTT"
              valueText={
                mode === 'demo' && protocol === 'mqtt'
                  ? 'Simulated'
                  : formatConnectionStatusLabel(connectionSummary.mqttStatus)
              }
              tone={mode === 'demo' && protocol === 'mqtt' ? 'warning' : mqttTone}
            />
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <StatusIndicator
              label="Device"
              valueText={
                mode === 'demo'
                  ? 'Simulated'
                  : protocol === 'mqtt'
                    ? connectionSummary.deviceOnline === true
                      ? 'Online'
                      : connectionSummary.deviceOnline === false
                        ? 'Offline'
                        : 'Unknown'
                    : connectionSummary.isLiveTelemetryValid
                      ? 'Online'
                      : 'Offline'
              }
              tone={
                (protocol === 'mqtt'
                  ? connectionSummary.deviceOnline === true
                  : connectionSummary.isLiveTelemetryValid)
                  ? 'nominal'
                  : connectionSummary.deviceOnline === false
                    ? 'critical'
                    : 'neutral'
              }
            />
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <StatusIndicator
              label="HLW8110"
              valueText={
                connectionSummary.hlwStatus === 'linked'
                  ? 'Linked'
                  : connectionSummary.hlwStatus === 'unlinked'
                    ? 'Link Lost'
                    : 'Unavailable'
              }
              tone={hlwTone}
            />
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <StatusIndicator label="Relay" valueText={relayStateLabel} tone={relayTone} />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[#64748B] dark:text-slate-400">
            <span className="whitespace-nowrap">
              Channel:{' '}
              <strong className="font-medium text-[#172554] dark:text-slate-200">
                {connectionSummary.activeTransportLabel}
              </strong>
            </span>
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              Updated: {lastUpdatedText}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
