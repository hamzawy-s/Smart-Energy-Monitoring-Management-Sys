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

/**
 * Fetches server-persisted telemetry history so measurements survive restarts as well as page refreshes.
 */
export async function fetchServerPersistedState(): Promise<{
  history: TelemetrySample[] | null;
  alerts: DashboardAlert[] | null;
  settings: Partial<AppSettings> | null;
}> {
  try {
    const res = await fetch('/api/storage/state', { cache: 'no-store' });
    if (!res.ok) return { history: null, alerts: null, settings: null };
    const json = (await res.json()) as {
      history?: TelemetrySample[];
      alerts?: DashboardAlert[];
      settings?: Partial<AppSettings>;
    };
    return {
      history: Array.isArray(json.history) ? json.history : null,
      alerts: Array.isArray(json.alerts) ? json.alerts : null,
      settings: json.settings ?? null,
    };
  } catch {
    return { history: null, alerts: null, settings: null };
  }
}

export async function syncSampleToServer(sample: TelemetrySample): Promise<void> {
  try {
    await fetch('/api/storage/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample }),
    });
  } catch {
    // non-fatal if offline; localStorage still persists locally
  }
}

export async function syncAlertsToServer(alerts: DashboardAlert[]): Promise<void> {
  try {
    await fetch('/api/storage/alerts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alerts }),
    });
  } catch {
    // ignore
  }
}

export async function syncSettingsToServer(settings: AppSettings): Promise<void> {
  try {
    await fetch('/api/storage/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings }),
    });
  } catch {
    // ignore
  }
}

export async function clearPersistedHistory(): Promise<void> {
  try {
    localStorage.removeItem(LS_HISTORY_KEY);
    await fetch('/api/storage/history', { method: 'DELETE' });
  } catch {
    // ignore
  }
}
