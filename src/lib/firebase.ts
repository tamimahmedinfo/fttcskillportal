import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const FIREBASE_CONFIG = firebaseConfig;
export const ADMIN_EMAIL = 'tamimahmed139mm@gmail.com';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreErrorMessage(
  error: unknown,
  fallback = 'Firestore অনুরোধ ব্যর্থ হয়েছে।'
): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
      const base = parsed.error || fallback;
      const op = parsed.operationType ? String(parsed.operationType) : '';
      const path = parsed.path ? String(parsed.path) : '';
      const email = parsed.authInfo?.email ? String(parsed.authInfo.email) : '';
      const details = [
        op && path ? `${op}: ${path}` : path || op,
        email ? `account: ${email}` : '',
      ].filter(Boolean);
      return details.length > 0 ? `${base} (${details.join(' | ')})` : base;
    } catch {
      return raw.slice(0, 260);
    }
  }
  return raw.slice(0, 260);
}

export type ConnectionCheckStatus = 'checking' | 'connected' | 'offline' | 'error';

let connectionCheckPromise: Promise<ConnectionCheckStatus> | null = null;

export function testConnection(): Promise<ConnectionCheckStatus> {
  if (!connectionCheckPromise) {
    connectionCheckPromise = (async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        return 'connected';
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
          return 'offline';
        }
        return 'connected';
      }
    })();
  }
  return connectionCheckPromise;
}

export function recheckConnection(): Promise<ConnectionCheckStatus> {
  connectionCheckPromise = null;
  return testConnection();
}

export function toSafeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  if (cleaned.length > 0 && /^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function truncStr(val: unknown, maxLen: number): string {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
}

export function safeUrl(val: unknown, maxLen = 500): string | undefined {
  const raw = String(val || '').trim();
  if (!raw || raw.length > maxLen) return undefined;
  if (/^data:/i.test(raw)) return undefined;
  if (/^(https?:\/\/|\/)/i.test(raw)) return raw;
  return undefined;
}

export function safeNum(val: unknown, minVal: number, maxVal: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(minVal, Math.min(maxVal, num));
}

export function cleanUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}
