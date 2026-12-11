import type { DashboardAlert } from '../types/alarms';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../types/configuration';
import type { TelemetrySample } from '../types/telemetry';

const LS_HISTORY_KEY = 'smart_systems_telemetry_history_v1';
const LS_ALERTS_KEY = 'smart_systems_alerts_history_v1';
const LS_SETTINGS_KEY = 'smart_systems_app_settings_v1';

export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
      alarms: {
        ...DEFAULT_APP_SETTINGS.alarms,
        ...(parsed.alarms ?? {}),
      },
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalHistory(): TelemetrySample[] {
  try {
    const raw = localStorage.getItem(LS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalHistory(samples: TelemetrySample[]): void {
  try {
    localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(samples.slice(-3600)));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalAlerts(): DashboardAlert[] {
  try {
    const raw = localStorage.getItem(LS_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalAlerts(alerts: DashboardAlert[]): void {
  try {
    localStorage.setItem(LS_ALERTS_KEY, JSON.stringify(alerts.slice(-500)));
  } catch {
    // ignore quota errors
  }
}

export async function clearPersistedHistory(): Promise<void> {
  try {
    localStorage.removeItem(LS_HISTORY_KEY);
  } catch {
    // ignore
  }
}
