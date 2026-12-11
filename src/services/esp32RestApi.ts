import type { DeviceErrorDetail } from '../types/device';
import type {
  Esp32RelayResponse,
  Esp32ResetEnergyResponse,
  Esp32StatusResponse,
} from '../types/telemetry';
import {
  normalizeEsp32BaseUrl,
  parseEsp32RelayResponse,
  parseEsp32ResetEnergyResponse,
  parseEsp32Status,
} from '../utils/telemetryLogic';

export interface RestApiConfig {
  baseUrl: string;
  useSameOriginProxy: boolean;
  timeoutMs: number;
}

export interface RestResult<T> {
  ok: boolean;
  data: T | null;
  error: DeviceErrorDetail | null;
  latencyMs: number;
}

function resolveEndpointUrl(config: RestApiConfig, path: string): string {
  if (config.useSameOriginProxy) {
    return `/api/esp32-proxy${path}`;
  }
  const base = normalizeEsp32BaseUrl(config.baseUrl);
  return `${base}${path}`;
}

function classifyFetchError(err: unknown, url: string): DeviceErrorDetail {
  const now = Date.now();
  if (err instanceof DOMException && err.name === 'AbortError') {
    return {
      kind: 'timeout',
      message: `Request timed out waiting for ESP32 response at ${url}.`,
      remediation: 'Verify ESP32 Wi-Fi connectivity, power supply, and configured timeout.',
      timestamp: now,
    };
  }
  const msg = err instanceof Error ? err.message : String(err);
  const isCrossOrigin =
    typeof window !== 'undefined' &&
    /^https?:\/\//i.test(url) &&
    !url.startsWith(window.location.origin);

  if (isCrossOrigin && /failed to fetch|networkerror|load failed/i.test(msg)) {
    return {
      kind: 'cors',
      message: `Browser blocked or could not reach ${url} (likely CORS policy, mixed HTTPS->HTTP block, or unreachable LAN host).`,
      remediation:
        'Deploy the dashboard on the same origin, enable the trusted LAN reverse proxy (ESP32_PROXY_TARGET), or add Access-Control-Allow-Origin headers to the ESP32 WebServer.',
      timestamp: now,
    };
  }

  return {
    kind: 'network',
    message: `Network error contacting ESP32 (${msg}).`,
    remediation: 'Check ESP32 Base URL, port 80 availability, and LAN/SoftAP reachability.',
    timestamp: now,
  };
}

export interface ServerProxyCheckResult {
  configured: boolean;
  isPrivateLan: boolean;
  reachable: boolean;
  httpStatus?: number;
  latencyMs?: number;
  errorKind?: string;
  message: string;
  remediation: string;
}

export async function verifyServerProxyReachability(): Promise<ServerProxyCheckResult> {
  try {
    const res = await fetch('/api/esp32-proxy-check', { cache: 'no-store' });
    if (!res.ok) {
      return {
        configured: false,
        isPrivateLan: false,
        reachable: false,
        message: `Server reachability check returned HTTP ${res.status}.`,
        remediation: 'Verify the dashboard Express server is running.',
      };
    }
    return (await res.json()) as ServerProxyCheckResult;
  } catch (err) {
    return {
      configured: false,
      isPrivateLan: false,
      reachable: false,
      message: `Unable to query /api/esp32-proxy-check (${
        err instanceof Error ? err.message : String(err)
      }).`,
      remediation: 'Ensure the backend Express server is running.',
    };
  }
}

async function requestJson<T>(
  config: RestApiConfig,
  path: string,
  parser: (raw: unknown) => T | null,
  init?: RequestInit
): Promise<RestResult<T>> {
  const url = resolveEndpointUrl(config, path);
  if (!config.useSameOriginProxy && !normalizeEsp32BaseUrl(config.baseUrl)) {
    return {
      ok: false,
      data: null,
      latencyMs: 0,
      error: {
        kind: 'not_configured',
        message: 'ESP32 Base URL is not configured.',
        remediation:
          'Enter your ESP32 WebServer URL in Settings (or enable the server-side proxy when ESP32_PROXY_TARGET is reachable from the backend).',
        timestamp: Date.now(),
      },
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(500, config.timeoutMs));
  const start = performance.now();

  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      ...init,
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        data: null,
        latencyMs,
        error: {
          kind: 'auth',
          httpStatus: response.status,
          message: `ESP32 authentication required or session cookie rejected (HTTP ${response.status}).`,
          remediation:
            'Authenticate with the ESP32 firmware password in Connection Settings. Cross-origin cookies also require SameSite=None/CORS credentials or a same-origin proxy.',
          timestamp: Date.now(),
        },
      };
    }

    if (!response.ok) {
      if (
        config.useSameOriginProxy &&
        (response.status === 502 || response.status === 503 || response.status === 504)
      ) {
        try {
          const proxyErr = (await response.json()) as {
            errorKind?: string;
            error?: string;
            remediation?: string;
          };
          return {
            ok: false,
            data: null,
            latencyMs,
            error: {
              kind:
                proxyErr.errorKind === 'not_configured'
                  ? 'not_configured'
                  : proxyErr.errorKind === 'timeout'
                    ? 'timeout'
                    : 'network',
              httpStatus: response.status,
              message:
                proxyErr.error ??
                `Server-side proxy could not reach ESP32_PROXY_TARGET (HTTP ${response.status}).`,
              remediation: proxyErr.remediation,
              timestamp: Date.now(),
            },
          };
        } catch {
          // fall through to generic HTTP error
        }
      }
      return {
        ok: false,
        data: null,
        latencyMs,
        error: {
          kind: 'network',
          httpStatus: response.status,
          message: `ESP32 returned HTTP ${response.status} ${response.statusText} for ${path}.`,
          timestamp: Date.now(),
        },
      };
    }

    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    if (contentType.includes('text/html') || text.trim().startsWith('<')) {
      return {
        ok: false,
        data: null,
        latencyMs,
        error: {
          kind: 'auth',
          httpStatus: response.status,
          message:
            'ESP32 returned an HTML page (likely the firmware login redirect) instead of JSON.',
          remediation:
            'Sign in using the firmware password so the session cookie is established, or verify same-origin cookie forwarding.',
          timestamp: Date.now(),
        },
      };
    }

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        data: null,
        latencyMs,
        error: {
          kind: 'invalid_json',
          message: `Invalid JSON received from ${path}.`,
          timestamp: Date.now(),
        },
      };
    }

    const parsed = parser(json);
    if (!parsed) {
      return {
        ok: false,
        data: null,
        latencyMs,
        error: {
          kind: 'invalid_json',
          message: `JSON payload from ${path} did not match the expected ESP32 firmware schema.`,
          timestamp: Date.now(),
        },
      };
    }

    return { ok: true, data: parsed, error: null, latencyMs };
  } catch (err) {
    return {
      ok: false,
      data: null,
      latencyMs: Math.round(performance.now() - start),
      error: classifyFetchError(err, url),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchEsp32Status(
  config: RestApiConfig
): Promise<RestResult<Esp32StatusResponse>> {
  return requestJson(config, '/api/status', parseEsp32Status);
}

/**
 * Sends /relay?state=on|off, then re-queries /api/status to verify the firmware-reported relay state.
 */
export async function setEsp32RelayVerified(
  config: RestApiConfig,
  targetState: boolean
): Promise<{
  ok: boolean;
  verifiedRelay: boolean | null;
  statusAfter: Esp32StatusResponse | null;
  error: DeviceErrorDetail | null;
}> {
  const cmdPath = `/relay?state=${targetState ? 'on' : 'off'}`;
  const cmdRes = await requestJson<Esp32RelayResponse>(
    config,
    cmdPath,
    parseEsp32RelayResponse
  );

  if (!cmdRes.ok || !cmdRes.data) {
    return {
      ok: false,
      verifiedRelay: null,
      statusAfter: null,
      error: cmdRes.error,
    };
  }

  // Mandatory step 4-5: re-request /api/status and verify returned relay state
  const verifyRes = await fetchEsp32Status(config);
  if (!verifyRes.ok || !verifyRes.data) {
    return {
      ok: false,
      verifiedRelay: cmdRes.data.relay,
      statusAfter: null,
      error: {
        kind: 'unconfirmed',
        message:
          'Relay HTTP command returned a response, but follow-up /api/status verification failed.',
        remediation: verifyRes.error?.message,
        timestamp: Date.now(),
      },
    };
  }

  if (verifyRes.data.relay !== targetState) {
    return {
      ok: false,
      verifiedRelay: verifyRes.data.relay,
      statusAfter: verifyRes.data,
      error: {
        kind: 'unconfirmed',
        message: `Relay state unconfirmed: requested ${targetState ? 'ON' : 'OFF'}, but /api/status reported ${verifyRes.data.relay ? 'ON' : 'OFF'}.`,
        remediation:
          'Firmware may have blocked switching (e.g., severe anomaly shutdown) or rejected the command.',
        timestamp: Date.now(),
      },
    };
  }

  return {
    ok: true,
    verifiedRelay: verifyRes.data.relay,
    statusAfter: verifyRes.data,
    error: null,
  };
}

export async function resetEsp32Energy(
  config: RestApiConfig
): Promise<RestResult<Esp32ResetEnergyResponse>> {
  return requestJson(config, '/reset-energy', parseEsp32ResetEnergyResponse);
}

/**
 * Attempts cookie-based login against the ESP32 firmware /login endpoint.
 * Never persists or exposes the password.
 */
export async function authenticateEsp32Session(
  config: RestApiConfig,
  password: string
): Promise<{ ok: boolean; error: DeviceErrorDetail | null }> {
  const url = resolveEndpointUrl(config, '/login');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(500, config.timeoutMs));

  try {
    const body = new URLSearchParams({ password });
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        error: {
          kind: 'auth',
          httpStatus: response.status,
          message: `Firmware rejected the login credentials (HTTP ${response.status}).`,
          timestamp: Date.now(),
        },
      };
    }

    // Verify if /api/status now succeeds with the cookie
    const statusCheck = await fetchEsp32Status(config);
    if (!statusCheck.ok) {
      return {
        ok: false,
        error:
          statusCheck.error ?? {
            kind: 'auth',
            message: 'Login completed, but /api/status is still unauthorized or blocked.',
            timestamp: Date.now(),
          },
      };
    }

    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: classifyFetchError(err, url),
    };
  } finally {
    clearTimeout(timeout);
  }
}
