import { useCallback, useEffect, useState } from 'react';
import type { PushNotificationPrefs } from '../data/webPush';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface UsePushNotificationsResult {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  serverEnabled: boolean;
  subscribed: boolean;
  deviceCount: number;
  prefs: PushNotificationPrefs;
  busy: boolean;
  error: string | null;
  statusMessage: string | null;
  subscribe: () => Promise<boolean>;
  unsubscribe: () => Promise<boolean>;
  updatePrefs: (next: Partial<PushNotificationPrefs>) => Promise<boolean>;
  sendTestPush: () => Promise<boolean>;
}

const DEFAULT_PREFS: PushNotificationPrefs = {
  internalMail: true,
  admissionStatus: true,
};

export function usePushNotifications(token: string): UsePushNotificationsResult {
  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    supported ? Notification.permission : 'unsupported'
  );
  const [serverEnabled, setServerEnabled] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [prefs, setPrefs] = useState<PushNotificationPrefs>(DEFAULT_PREFS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!supported || !token) return;
    try {
      const keyRes = await fetch('/api/push/vapid-public-key');
      if (keyRes.ok) {
        const keyJson = (await keyRes.json()) as { enabled?: boolean; publicKey?: string };
        setServerEnabled(Boolean(keyJson.enabled && keyJson.publicKey));
        setVapidPublicKey(keyJson.publicKey || '');
      }

      let currentEndpoint = '';
      const reg = await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined);
      if (reg) {
        const sub = await reg.pushManager.getSubscription().catch(() => null);
        if (sub) {
          currentEndpoint = sub.endpoint;
        }
      }

      const qs = currentEndpoint ? `?endpoint=${encodeURIComponent(currentEndpoint)}` : '';
      const statusRes = await fetch(`/api/push/status${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (statusRes.ok) {
        const json = (await statusRes.json()) as {
          subscribed?: boolean;
          deviceCount?: number;
          prefs?: PushNotificationPrefs;
        };
        setSubscribed(Boolean(json.subscribed));
        setDeviceCount(typeof json.deviceCount === 'number' ? json.deviceCount : 0);
        if (json.prefs) setPrefs(json.prefs);
      }
      setPermission(Notification.permission);
    } catch {
      // Non-fatal on initial status check
    }
  }, [supported, token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const subscribe = useCallback(async () => {
    if (!supported || !token) {
      setError('এই ব্রাউজারে পুশ নোটিফিকেশন সমর্থিত নয়।');
      return false;
    }
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      let pubKey = vapidPublicKey;
      if (!pubKey) {
        const keyRes = await fetch('/api/push/vapid-public-key');
        const keyJson = (await keyRes.json()) as { enabled?: boolean; publicKey?: string };
        if (!keyJson.enabled || !keyJson.publicKey) {
          setError('সার্ভারে পুশ নোটিফিকেশন সেবা বর্তমানে প্রস্তুত নয়।');
          return false;
        }
        pubKey = keyJson.publicKey;
        setVapidPublicKey(pubKey);
        setServerEnabled(true);
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setError('ব্রাউজার নোটিফিকেশন অনুমতি দেওয়া হয়নি।');
        return false;
      }

      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pubKey),
        });
      }

      const subJson = sub.toJSON();
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          prefs,
        }),
      });
      const json = (await res.json()) as {
        status?: string;
        message?: string;
        deviceCount?: number;
        prefs?: PushNotificationPrefs;
      };
      if (!res.ok) {
        setError(json.message || 'পুশ সাবস্ক্রিপশন সংরক্ষণ করা যায়নি।');
        return false;
      }
      setSubscribed(true);
      if (typeof json.deviceCount === 'number') setDeviceCount(json.deviceCount);
      if (json.prefs) setPrefs(json.prefs);
      setStatusMessage('এই ডিভাইসে রিয়েল-টাইম ব্রাউজার পুশ নোটিফিকেশন চালু হয়েছে।');
      return true;
    } catch {
      setError('ব্রাউজার পুশ চালু করতে সমস্যা হয়েছে। নিরাপদ HTTPS সংযোগ নিশ্চিত করুন।');
      return false;
    } finally {
      setBusy(false);
    }
  }, [supported, token, vapidPublicKey, prefs]);

  const unsubscribe = useCallback(async () => {
    if (!supported || !token) return false;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined);
      let endpoint = '';
      if (reg) {
        const sub = await reg.pushManager.getSubscription().catch(() => null);
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
      const res = await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint, allDevices: !endpoint }),
      });
      const json = (await res.json()) as { deviceCount?: number };
      setSubscribed(false);
      setDeviceCount(typeof json.deviceCount === 'number' ? json.deviceCount : 0);
      setStatusMessage('এই ডিভাইস থেকে পুশ নোটিফিকেশন বন্ধ করা হয়েছে।');
      return true;
    } catch {
      setError('পুশ নোটিফিকেশন বন্ধ করতে সমস্যা হয়েছে।');
      return false;
    } finally {
      setBusy(false);
    }
  }, [supported, token]);

  const updatePrefs = useCallback(
    async (nextPatch: Partial<PushNotificationPrefs>) => {
      if (!token) return false;
      const merged: PushNotificationPrefs = { ...prefs, ...nextPatch };
      setPrefs(merged);
      setBusy(true);
      setError(null);
      try {
        const res = await fetch('/api/push/preferences', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(merged),
        });
        const json = (await res.json()) as { prefs?: PushNotificationPrefs; message?: string };
        if (!res.ok) {
          setError(json.message || 'পছন্দ আপডেট করা যায়নি।');
          return false;
        }
        if (json.prefs) setPrefs(json.prefs);
        return true;
      } catch {
        setError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [token, prefs]
  );

  const sendTestPush = useCallback(async () => {
    if (!token) return false;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { message?: string; delivered?: number };
      if (!res.ok) {
        setError(json.message || 'টেস্ট নোটিফিকেশন পাঠানো যায়নি।');
        return false;
      }
      setStatusMessage(json.message || 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে।');
      return true;
    } catch {
      setError('টেস্ট নোটিফিকেশন পাঠাতে সমস্যা হয়েছে।');
      return false;
    } finally {
      setBusy(false);
    }
  }, [token]);

  return {
    supported,
    permission,
    serverEnabled,
    subscribed,
    deviceCount,
    prefs,
    busy,
    error,
    statusMessage,
    subscribe,
    unsubscribe,
    updatePrefs,
    sendTestPush,
  };
}
