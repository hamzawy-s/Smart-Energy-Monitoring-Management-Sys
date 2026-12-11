import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { NotificationDrawer } from './components/NotificationDrawer';
import { Sidebar } from './components/Sidebar';
import { useEsp32Status } from './hooks/useEsp32Status';
import { AlarmManagementPage } from './pages/AlarmManagement';
import { AnalyticsPage } from './pages/Analytics';
import { AnomalyDetectionPage } from './pages/AnomalyDetection';
import { DashboardPage } from './pages/Dashboard';
import { DeviceManagementPage } from './pages/DeviceManagement';
import { HardwareArchitecturePage } from './pages/HardwareArchitecture';
import { LoadControlPage } from './pages/LoadControl';
import { MonitoringPage } from './pages/Monitoring';
import { ReportsPage } from './pages/Reports';
import { SettingsPage } from './pages/Settings';
import type { AppPageId } from './types/configuration';

export default function App() {
  const [activePage, setActivePage] = useState<AppPageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const energy = useEsp32Status();
  const unacknowledgedAlerts = energy.alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="app-ambient-bg flex min-h-screen overflow-x-hidden text-[#172554] dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        unacknowledgedAlerts={unacknowledgedAlerts}
        mode={energy.mode}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          activePage={activePage}
          mode={energy.mode}
          protocol={energy.settings.communicationProtocol}
          onSwitchMode={energy.switchMode}
          connectionSummary={energy.connectionSummary}
          current={energy.current}
          lastUpdatedAt={energy.lastUpdatedAt}
          unacknowledgedAlerts={unacknowledgedAlerts}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenSettings={() => setActivePage('settings')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6">
          <div key={activePage} className="animate-page-enter mx-auto max-w-[1440px]">
            <ErrorBoundary resetKey={activePage}>
              {activePage === 'overview' && (
                <DashboardPage
                  mode={energy.mode}
                  settings={energy.settings}
                  current={energy.current}
                  previous={energy.previous}
                  history={energy.history}
                  connectionSummary={energy.connectionSummary}
                  relayPending={energy.relayPending}
                  requestedRelayState={energy.requestedRelayState}
                  lastRelayCommand={energy.lastRelayCommand}
                  onExecuteRelay={energy.executeRelayCommand}
                  relayControlBlocked={energy.relayControlBlocked}
                  relayControlBlockedReason={energy.relayControlBlockedReason}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'monitoring' && (
                <MonitoringPage
                  current={energy.current}
                  history={energy.history}
                  connectionSummary={energy.connectionSummary}
                />
              )}

              {activePage === 'analytics' && (
                <AnalyticsPage
                  current={energy.current}
                  history={energy.history}
                  settings={energy.settings}
                  connectionSummary={energy.connectionSummary}
                  onUpdateSettings={energy.updateSettings}
                />
              )}

              {activePage === 'load-control' && (
                <LoadControlPage
                  current={energy.current}
                  connectionSummary={energy.connectionSummary}
                  relayPending={energy.relayPending}
                  requestedRelayState={energy.requestedRelayState}
                  lastRelayCommand={energy.lastRelayCommand}
                  relayHistory={energy.relayHistory}
                  onExecuteRelay={energy.executeRelayCommand}
                  relayControlBlocked={energy.relayControlBlocked}
                  relayControlBlockedReason={energy.relayControlBlockedReason}
                />
              )}

              {activePage === 'anomaly-detection' && (
                <AnomalyDetectionPage
                  current={energy.current}
                  connectionSummary={energy.connectionSummary}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'alarms' && (
                <AlarmManagementPage
                  settings={energy.settings}
                  onUpdateSettings={energy.updateSettings}
                  alerts={energy.alerts}
                  onAcknowledge={energy.acknowledgeAlert}
                  onAcknowledgeAll={energy.acknowledgeAllAlerts}
                  onClearAlerts={energy.clearAlerts}
                />
              )}

              {activePage === 'devices' && (
                <DeviceManagementPage
                  mode={energy.mode}
                  onSwitchMode={energy.switchMode}
                  settings={energy.settings}
                  onUpdateSettings={energy.updateSettings}
                  current={energy.current}
                  lastUpdatedAt={energy.lastUpdatedAt}
                  lastLatencyMs={energy.lastLatencyMs}
                  isAuthenticated={energy.isAuthenticated}
                  proxyConfiguredOnServer={energy.proxyConfiguredOnServer}
                  proxyIsPrivateLan={energy.proxyIsPrivateLan}
                  proxyCheckResult={energy.proxyCheckResult}
                  onVerifyServerProxy={energy.checkServerProxyReachability}
                  mqttMeta={energy.mqttMeta}
                  connectionSummary={energy.connectionSummary}
                  lastRelayCommand={energy.lastRelayCommand}
                  onTestConnection={energy.testRestConnection}
                  onLoginEsp32={energy.loginToEsp32}
                  demoScenario={energy.demoScenario}
                  onSelectDemoScenario={energy.setDemoFaultScenario}
                  onExecuteRelay={energy.executeRelayCommand}
                  relayControlBlocked={energy.relayControlBlocked}
                  relayControlBlockedReason={energy.relayControlBlockedReason}
                />
              )}

              {activePage === 'architecture' && (
                <HardwareArchitecturePage
                  current={energy.current}
                  settings={energy.settings}
                  connectionSummary={energy.connectionSummary}
                />
              )}

              {activePage === 'reports' && (
                <ReportsPage
                  history={energy.history}
                  alerts={energy.alerts}
                  settings={energy.settings}
                />
              )}

              {activePage === 'settings' && (
                <SettingsPage
                  mode={energy.mode}
                  settings={energy.settings}
                  mqttUsername={energy.mqttUsername}
                  mqttPassword={energy.mqttPassword}
                  onUpdateMqttCredentials={energy.updateMqttCredentials}
                  onUpdateSettings={energy.updateSettings}
                  proxyConfiguredOnServer={energy.proxyConfiguredOnServer}
                  proxyIsPrivateLan={energy.proxyIsPrivateLan}
                  proxyCheckResult={energy.proxyCheckResult}
                  onVerifyServerProxy={energy.checkServerProxyReachability}
                  onTestConnection={energy.testRestConnection}
                  onLoginEsp32={energy.loginToEsp32}
                  onResetEnergy={energy.executeResetEnergy}
                  resetPending={energy.resetPending}
                  history={energy.history}
                  alerts={energy.alerts}
                  onClearHistory={energy.clearHistory}
                />
              )}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <NotificationDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        alerts={energy.alerts}
        onAcknowledge={energy.acknowledgeAlert}
        onAcknowledgeAll={energy.acknowledgeAllAlerts}
        onGoToAlarms={() => setActivePage('alarms')}
      />
    </div>
  );
}
