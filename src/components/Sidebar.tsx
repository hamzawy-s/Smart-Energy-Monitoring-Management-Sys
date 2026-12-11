import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  FileSpreadsheet,
  LayoutDashboard,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  Settings,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import type { AppPageId } from '../types/configuration';
import type { OperatingMode } from '../types/device';

export interface NavItem {
  id: AppPageId;
  label: string;
  icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Real-Time Monitoring', icon: Activity },
  { id: 'analytics', label: 'Energy Analytics', icon: BarChart3 },
  { id: 'load-control', label: 'Load Control', icon: Power },
  { id: 'anomaly-detection', label: 'Anomaly Detection', icon: ShieldAlert },
  { id: 'alarms', label: 'Alarm Management', icon: Bell },
  { id: 'devices', label: 'Device Management', icon: Cpu },
  { id: 'architecture', label: 'Hardware Architecture', icon: Network },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activePage: AppPageId;
  onNavigate: (page: AppPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  unacknowledgedAlerts: number;
  mode: OperatingMode;
}

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  unacknowledgedAlerts,
  mode,
}: SidebarProps) {
  const renderNavContent = (isCollapsedDesktop: boolean) => (
    <div className="flex h-full flex-col border-r border-slate-200/60 bg-white/75 backdrop-blur-2xl transition-all duration-200 dark:border-slate-800/70 dark:bg-slate-900/75">
      {/* Brand Header */}
      <div
        className={`flex items-center border-b border-slate-200/50 py-4 dark:border-slate-800/70 ${
          isCollapsedDesktop ? 'justify-center px-3' : 'justify-between px-4'
        }`}
      >
        <div className={`flex items-center gap-3 min-w-0 ${isCollapsedDesktop ? 'justify-center' : ''}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#2563EB] text-white shadow-[0_6px_16px_rgba(59,130,246,0.28)]">
            <Zap className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          {!isCollapsedDesktop && (
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold tracking-tight text-[#172554] dark:text-slate-100">
                Smart Energy
              </div>
              <div className="truncate text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                SMART SYSTEMS
              </div>
            </div>
          )}
        </div>

        {!isCollapsedDesktop && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden rounded-xl p-1.5 text-[#64748B] transition-colors hover:bg-[#EFF6FF] hover:text-[#3B82F6] lg:inline-flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-xl p-1.5 text-[#64748B] hover:bg-[#EFF6FF] lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Expand toggle when collapsed */}
      {isCollapsedDesktop && (
        <div className="flex justify-center border-b border-slate-200/40 py-2 dark:border-slate-800/60">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="rounded-xl p-2 text-[#64748B] transition-colors hover:bg-[#EFF6FF] hover:text-[#3B82F6] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation Links */}
      <nav
        aria-label="Primary Navigation"
        className={`flex-1 space-y-1 overflow-y-auto py-3 ${isCollapsedDesktop ? 'px-2.5' : 'px-3'}`}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              title={isCollapsedDesktop ? item.label : undefined}
              aria-label={isCollapsedDesktop ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center rounded-xl text-left text-[13px] font-medium transition-all duration-150 whitespace-nowrap ${
                isCollapsedDesktop ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-[#EFF6FF]/95 text-[#172554] ring-1 ring-[#3B82F6]/20 shadow-[0_4px_14px_rgba(59,130,246,0.08)] dark:bg-blue-500/15 dark:text-blue-100 dark:ring-blue-400/25'
                  : 'text-[#64748B] hover:bg-white/80 hover:text-[#172554] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
              }`}
            >
              <span className={`flex items-center min-w-0 ${isCollapsedDesktop ? '' : 'gap-2.5'}`}>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? 'bg-[#3B82F6] text-white shadow-[0_2px_8px_rgba(59,130,246,0.28)]'
                      : 'bg-transparent text-[#64748B] group-hover:bg-[#EFF6FF] group-hover:text-[#3B82F6] dark:text-slate-400 dark:group-hover:bg-slate-800 dark:group-hover:text-blue-400'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                {!isCollapsedDesktop && <span className="truncate">{item.label}</span>}
              </span>
              {!isCollapsedDesktop && item.id === 'alarms' && unacknowledgedAlerts > 0 && (
                <span className="font-mono text-xs font-semibold text-[#EF4444] tabular-nums dark:text-red-400">
                  {unacknowledgedAlerts}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Mode Summary */}
      <div
        className={`border-t border-slate-200/50 py-3.5 text-xs dark:border-slate-800/70 ${
          isCollapsedDesktop ? 'px-2 text-center' : 'px-4'
        }`}
      >
        {isCollapsedDesktop ? (
          <div
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[10px] font-semibold text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-300"
            title={mode === 'live' ? 'LIVE HARDWARE' : 'DEMO SIMULATION'}
          >
            {mode === 'live' ? 'LIVE' : 'DEMO'}
          </div>
        ) : (
          <div className="glass-inset px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">Mode</span>
              <span
                className={`text-[11px] font-semibold ${
                  mode === 'live'
                    ? 'text-[#16A34A] dark:text-emerald-400'
                    : 'text-[#D97706] dark:text-amber-400'
                }`}
              >
                {mode === 'live' ? 'LIVE HARDWARE' : 'DEMO SIMULATION'}
              </span>
            </div>
            <div className="mt-1 truncate text-[11px] text-[#64748B] dark:text-slate-400">
              ESP32 + HLW8110 · GPIO4 Relay
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(collapsed)}</div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw]">{renderNavContent(false)}</aside>
        </div>
      )}
    </>
  );
}
