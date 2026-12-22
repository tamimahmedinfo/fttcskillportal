export interface PushNotificationPrefs {
  internalMail: boolean;
  admissionStatus: boolean;
}

export interface StoredPushSubscription {
  id: string;
  userId: string;
  userKind: 'admin' | 'trainer' | 'student';
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  prefs: PushNotificationPrefs;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PushPayloadData {
  title: string;
  body: string;
  url: string;
  tag: string;
  category: 'internalMail' | 'admissionStatus' | 'test';
  timestamp: number;
}

const DEFAULT_PREFS: PushNotificationPrefs = {
  internalMail: true,
  admissionStatus: true,
};

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\./,
  /^10\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
];

export function isSafePushEndpoint(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  for (const pat of PRIVATE_HOST_PATTERNS) {
    if (pat.test(host)) return false;
  }
  return true;
}

function isValidPushKey(value: unknown, minLen: number, maxLen: number): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) return false;
  return /^[A-Za-z0-9\-_+=]+$/.test(trimmed);
}

export function sanitizePushPrefs(raw: unknown, fallback: PushNotificationPrefs = DEFAULT_PREFS): PushNotificationPrefs {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    internalMail: typeof obj.internalMail === 'boolean' ? obj.internalMail : fallback.internalMail,
    admissionStatus:
      typeof obj.admissionStatus === 'boolean' ? obj.admissionStatus : fallback.admissionStatus,
  };
}

export function sanitizePushSubscriptionPayload(raw: unknown): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  prefs: PushNotificationPrefs;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  if (!isSafePushEndpoint(endpoint)) return null;

  const keysRaw = obj.keys as Record<string, unknown> | undefined;
  if (!keysRaw || typeof keysRaw !== 'object') return null;
  const p256dh = keysRaw.p256dh;
  const auth = keysRaw.auth;
  if (!isValidPushKey(p256dh, 20, 200) || !isValidPushKey(auth, 10, 100)) return null;

  return {
    endpoint,
    keys: {
      p256dh: p256dh.trim(),
      auth: auth.trim(),
    },
    prefs: sanitizePushPrefs(obj.prefs),
  };
}

export function sanitizeRelativeAppUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  if (/[\r\n]/.test(trimmed)) return '/';
  return trimmed.slice(0, 200);
}

export function buildPushNotificationPayload(input: {
  title: string;
  body: string;
  url: string;
  tag: string;
  category: PushPayloadData['category'];
  timestamp?: number;
}): PushPayloadData {
  return {
    title: String(input.title || 'ফেঞ্চুগঞ্জ টিটিসি পোর্টাল').trim().slice(0, 120),
    body: String(input.body || '').trim().slice(0, 280),
    url: sanitizeRelativeAppUrl(input.url),
    tag: String(input.tag || input.category).trim().slice(0, 80),
    category: input.category,
    timestamp: typeof input.timestamp === 'number' ? input.timestamp : Date.now(),
  };
}

export function getMailDestinationUrlForUserKind(kind: 'admin' | 'trainer' | 'student'): string {
  if (kind === 'admin') return '/admin';
  if (kind === 'trainer') return '/trainer';
  return '/profile?tab=mail';
}
