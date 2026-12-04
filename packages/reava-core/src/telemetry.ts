// Lightweight, offline-resilient background telemetry for REava Suite (PostHog + Supabase)
// Zero UI footprint, 100% anonymous install_id (UUID), no personal content collected.

export interface TelemetryConfig {
  posthogKey: string;       // e.g. 'phc_...'
  posthogHost: string;      // 'https://eu.i.posthog.com' or 'https://us.i.posthog.com'
  supabaseUrl: string;      // e.g. 'https://xxxx.supabase.co'
  supabaseAnonKey: string;  // public anon key (INSERT-only via RLS)
}

// Fill these once the free PostHog + Supabase projects are created
export const REAVA_TELEMETRY_CONFIG: TelemetryConfig = {
  posthogKey: 'phc_zKkQfMgmNGwayDUU262Z3B2EUfoYZPXi5gZiatmLZbCP',
  posthogHost: 'https://eu.i.posthog.com',
  supabaseUrl: 'https://asbnzwnnvbxjqhgbexmz.supabase.co',
  supabaseAnonKey: 'sb_publishable_-q3F2429B-rXEGYTHUJoUA_N0vTlvkk',
};

const INSTALL_ID_KEY = 'reava_install_id_v1';
const QUEUE_KEY = 'reava_telemetry_queue_v1';
const LAST_PING_KEY = 'reava_last_daily_ping_v1';

interface QueuedEvent {
  event: string;
  app: string;
  version: string;
  props?: Record<string, string | number | boolean>;
  ts: string;
}

export function getInstallId(): string {
  try {
    let id = localStorage.getItem(INSTALL_ID_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `rv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(INSTALL_ID_KEY, id);
    }
    return id;
  } catch {
    return 'ephemeral';
  }
}

function detectPlatform(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isCapacitor = typeof window !== 'undefined' && Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);
  if (isCapacitor || /Android/i.test(ua)) return isCapacitor ? 'android-apk' : 'android-web';
  if (/iPhone|iPad/i.test(ua)) return 'ios-web';
  return 'desktop-web';
}

function loadQueue(): QueuedEvent[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedEvent[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(q: QueuedEvent[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-100)));
  } catch { /* ignore */ }
}

export function flushTelemetry(): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const cfg = REAVA_TELEMETRY_CONFIG;
  const queue = loadQueue();
  if (queue.length === 0) return;

  const installId = getInstallId();
  const platform = detectPlatform();

  // 1. Send batch to PostHog
  if (cfg.posthogKey) {
    const batch = queue.map((item) => ({
      event: item.event,
      distinct_id: installId,
      timestamp: item.ts,
      properties: {
        app: item.app,
        version: item.version,
        platform,
        lang: typeof navigator !== 'undefined' ? navigator.language : 'fr',
        ...(item.props || {}),
      },
    }));
    fetch(`${cfg.posthogHost.replace(/\/$/, '')}/batch/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: cfg.posthogKey, batch }),
      keepalive: true,
    })
      .then((res) => {
        if (res.ok) saveQueue([]);
      })
      .catch(() => { /* keep in queue for next online session */ });
  } else {
    // If PostHog key isn't set yet, keep queue trimmed cleanly
    saveQueue(queue.slice(-30));
  }
}

export function sendDailySupabasePing(app: string, version: string): void {
  const cfg = REAVA_TELEMETRY_CONFIG;
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const key = `${LAST_PING_KEY}_${app}`;
  try {
    if (localStorage.getItem(key) === today) return;
  } catch { /* ignore */ }

  const payload = {
    install_id: getInstallId(),
    app,
    version,
    platform: detectPlatform(),
    lang: typeof navigator !== 'undefined' ? navigator.language : 'fr',
    ping_day: today,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: cfg.supabaseAnonKey,
    Prefer: 'return=minimal',
  };
  if (!cfg.supabaseAnonKey.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${cfg.supabaseAnonKey}`;
  }

  fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/rest/v1/app_pings`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    keepalive: true,
  })
    .then((res) => {
      if (res.ok || res.status === 409) {
        try { localStorage.setItem(key, today); } catch { /* ignore */ }
      }
    })
    .catch(() => {});
}

export function initTelemetry(app: string, version: string): void {
  trackEvent(app, version, 'app_open');
  sendDailySupabasePing(app, version);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      flushTelemetry();
      sendDailySupabasePing(app, version);
    });
  }
}

export function trackEvent(
  app: string,
  version: string,
  event: string,
  props?: Record<string, string | number | boolean>
): void {
  const q = loadQueue();
  q.push({ event, app, version, props, ts: new Date().toISOString() });
  saveQueue(q);
  flushTelemetry();
}
