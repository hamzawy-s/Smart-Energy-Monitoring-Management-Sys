import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { validateProxyTargetUrl } from './src/utils/telemetryLogic';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'energy-store.json');

interface PersistedStore {
  history: unknown[];
  alerts: unknown[];
  settings: Record<string, unknown> | null;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): PersistedStore {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    return { history: [], alerts: [], settings: null };
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : null,
    };
  } catch {
    return { history: [], alerts: [], settings: null };
  }
}

function writeStore(store: PersistedStore): void {
  ensureDataDir();
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

function classifyServerFetchFailure(err: unknown, isPrivateLan: boolean): {
  errorKind: 'private_lan_unreachable' | 'timeout' | 'dns_or_network';
  message: string;
  remediation: string;
} {
  const isTimeout = err instanceof DOMException && err.name === 'AbortError';
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (isPrivateLan) {
    return {
      errorKind: 'private_lan_unreachable',
      message: isTimeout
        ? 'Timed out attempting to reach configured private LAN ESP32_PROXY_TARGET from the server runtime.'
        : `Server runtime cannot reach configured private LAN ESP32_PROXY_TARGET (${rawMessage}).`,
      remediation:
        'A private LAN IP (e.g., 192.168.x.x / 10.x.x.x) is not reachable from a hosted cloud backend. Run the dashboard server on the same local network, use a private tunnel/VPN, or connect directly from a browser on the ESP32 LAN.',
    };
  }

  if (isTimeout) {
    return {
      errorKind: 'timeout',
      message: 'Timed out waiting for ESP32_PROXY_TARGET to respond.',
      remediation: 'Verify the ESP32 is powered on, connected to Wi-Fi, and listening on port 80.',
    };
  }

  return {
    errorKind: 'dns_or_network',
    message: `Server proxy could not reach ESP32_PROXY_TARGET (${rawMessage}).`,
    remediation: 'Verify ESP32_PROXY_TARGET hostname, port 80 reachability, and firewall rules.',
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  let store = readStore();

  app.get('/api/health', (_req: Request, res: Response) => {
    const proxy = validateProxyTargetUrl(process.env.ESP32_PROXY_TARGET);
    res.json({
      ok: true,
      communicationMethod: 'http_rest',
      proxyConfigured: Boolean(proxy.url),
      proxyIsPrivateLan: proxy.isPrivateLan,
      proxyConfigReason: proxy.reason ?? null,
      mqttConfigured: Boolean(process.env.MQTT_BROKER_URL?.trim()),
    });
  });

  app.get('/api/esp32-proxy-check', async (_req: Request, res: Response) => {
    const proxy = validateProxyTargetUrl(process.env.ESP32_PROXY_TARGET);
    if (!proxy.url) {
      res.json({
        configured: false,
        isPrivateLan: proxy.isPrivateLan,
        reachable: false,
        errorKind: 'not_configured',
        message: proxy.reason ?? 'ESP32_PROXY_TARGET is not configured on the server.',
        remediation:
          'Set ESP32_PROXY_TARGET in the server environment only when the backend runtime has network routing to your ESP32.',
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const start = Date.now();
    try {
      const probeUrl = new URL('/api/status', proxy.url);
      const upstream = await fetch(probeUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;
      if (upstream.status === 401 || upstream.status === 403) {
        res.json({
          configured: true,
          isPrivateLan: proxy.isPrivateLan,
          reachable: true,
          httpStatus: upstream.status,
          latencyMs,
          errorKind: 'auth_required',
          message: `Server runtime reached ESP32_PROXY_TARGET (HTTP ${upstream.status}, cookie login required).`,
          remediation: 'Sign in with the ESP32 firmware password in Settings or Device Management.',
        });
        return;
      }
      res.json({
        configured: true,
        isPrivateLan: proxy.isPrivateLan,
        reachable: upstream.ok,
        httpStatus: upstream.status,
        latencyMs,
        message: upstream.ok
          ? `Server runtime reached ESP32_PROXY_TARGET (/api/status HTTP ${upstream.status} in ${latencyMs} ms).`
          : `Server runtime connected to ESP32_PROXY_TARGET, but /api/status returned HTTP ${upstream.status}.`,
        remediation: upstream.ok ? '' : 'Check ESP32 firmware WebServer route /api/status.',
      });
    } catch (err) {
      const classified = classifyServerFetchFailure(err, proxy.isPrivateLan);
      res.json({
        configured: true,
        isPrivateLan: proxy.isPrivateLan,
        reachable: false,
        latencyMs: Date.now() - start,
        ...classified,
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.get('/api/storage/state', (_req: Request, res: Response) => {
    res.json(store);
  });

  app.post('/api/storage/history', (req: Request, res: Response) => {
    const sample = req.body?.sample;
    if (!sample || typeof sample !== 'object' || typeof sample.receivedAt !== 'number') {
      res.status(400).json({ error: 'Invalid sample payload' });
      return;
    }
    store.history.push(sample);
    if (store.history.length > 3600) {
      store.history = store.history.slice(store.history.length - 3600);
    }
    writeStore(store);
    res.json({ ok: true, count: store.history.length });
  });

  app.delete('/api/storage/history', (_req: Request, res: Response) => {
    store.history = [];
    writeStore(store);
    res.json({ ok: true });
  });

  app.put('/api/storage/alerts', (req: Request, res: Response) => {
    const alerts = req.body?.alerts;
    if (!Array.isArray(alerts)) {
      res.status(400).json({ error: 'alerts must be an array' });
      return;
    }
    store.alerts = alerts.slice(0, 500);
    writeStore(store);
    res.json({ ok: true, count: store.alerts.length });
  });

  app.put('/api/storage/settings', (req: Request, res: Response) => {
    const settings = req.body?.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      res.status(400).json({ error: 'settings must be an object' });
      return;
    }
    // Never persist credentials in settings store
    const sanitized = { ...(settings as Record<string, unknown>) };
    delete sanitized.password;
    delete sanitized.esp32Password;
    store.settings = sanitized;
    writeStore(store);
    res.json({ ok: true });
  });

  // Trusted reverse proxy for ESP32 endpoints when ESP32_PROXY_TARGET is configured on the server
  const allowedProxyPaths = new Set(['/api/status', '/relay', '/reset-energy', '/login']);
  app.all('/api/esp32-proxy/*', async (req: Request, res: Response) => {
    const proxy = validateProxyTargetUrl(process.env.ESP32_PROXY_TARGET);
    if (!proxy.url) {
      res.status(503).json({
        errorKind: 'not_configured',
        isPrivateLan: proxy.isPrivateLan,
        error:
          proxy.reason ||
          'Same-origin ESP32 reverse proxy is not configured. Set ESP32_PROXY_TARGET on the server.',
        remediation:
          'Configure ESP32_PROXY_TARGET in server environment if the backend can reach the ESP32, or disable same-origin proxy to connect directly on the same LAN.',
      });
      return;
    }

    const subPath = '/' + String(req.params[0] ?? '').replace(/^\/+/, '');
    if (!allowedProxyPaths.has(subPath)) {
      res.status(404).json({ error: 'Unsupported ESP32 proxy endpoint' });
      return;
    }

    const queryIndex = req.originalUrl.indexOf('?');
    const queryString = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    const upstreamUrl = new URL(`${subPath}${queryString}`, proxy.url);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
      const headers: Record<string, string> = {};
      if (req.headers.cookie) {
        headers.cookie = req.headers.cookie;
      }
      if (req.headers['content-type']) {
        headers['content-type'] = String(req.headers['content-type']);
      }

      const upstream = await fetch(upstreamUrl.toString(), {
        method: req.method,
        headers,
        body:
          req.method === 'POST' && req.body
            ? new URLSearchParams(req.body as Record<string, string>).toString()
            : undefined,
        signal: controller.signal,
      });

      const setCookie = upstream.headers.get('set-cookie');
      if (setCookie) {
        res.setHeader('set-cookie', setCookie);
      }
      const contentType = upstream.headers.get('content-type') || 'application/json';
      res.status(upstream.status).setHeader('content-type', contentType);
      const bodyText = await upstream.text();
      res.send(bodyText);
    } catch (err) {
      const classified = classifyServerFetchFailure(err, proxy.isPrivateLan);
      const status = classified.errorKind === 'timeout' ? 504 : 502;
      res.status(status).json({
        errorKind: classified.errorKind,
        isPrivateLan: proxy.isPrivateLan,
        error: classified.message,
        remediation: classified.remediation,
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMART SYSTEMS Energy Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
