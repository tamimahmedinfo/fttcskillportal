import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import { db } from '../lib/firebase';
import type { SiteSettings } from '../types';

export const SETTINGS_UPDATED_EVENT = 'ramuttc:settings-updated';

// Module-level shared real-time Firestore subscription (1 listener per browser tab)
let sharedCloudSettings: Partial<SiteSettings> | null = null;
let unsubscribeCloudSettings: (() => void) | null = null;
const cloudListeners = new Set<(payload: Partial<SiteSettings>) => void>();

function ensureCloudSettingsSubscription() {
  if (unsubscribeCloudSettings) return;
  try {
    unsubscribeCloudSettings = onSnapshot(
      doc(db, 'portalSettings', 'site'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { payload?: Partial<SiteSettings> };
        if (data?.payload && typeof data.payload === 'object') {
          sharedCloudSettings = data.payload;
          for (const listener of cloudListeners) {
            listener(data.payload);
          }
        }
      },
      () => {
        // Fallback quietly to server/default settings when offline or unavailable
      }
    );
  } catch {
    // Ignore init errors in restricted environments
  }
}

function mergeSettings(
  base: SiteSettings,
  cloud: Partial<SiteSettings> | null
): SiteSettings {
  if (!cloud) return { ...DEFAULT_SITE_SETTINGS, ...base };
  // Preserve inline data: URLs from server when Firestore strips them for quota safety
  const merged: SiteSettings = { ...DEFAULT_SITE_SETTINGS, ...base };
  for (const [key, val] of Object.entries(cloud)) {
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && val === '') continue;
    (merged as unknown as Record<string, unknown>)[key] = val;
  }
  return merged;
}

export function useSiteSettings(override?: SiteSettings): SiteSettings {
  const [serverSettings, setServerSettings] = useState<SiteSettings>(
    override || DEFAULT_SITE_SETTINGS
  );
  const [cloudSettings, setCloudSettings] = useState<Partial<SiteSettings> | null>(
    sharedCloudSettings
  );

  useEffect(() => {
    if (override) {
      setServerSettings({ ...DEFAULT_SITE_SETTINGS, ...override });
    }
  }, [override]);

  useEffect(() => {
    let active = true;

    ensureCloudSettingsSubscription();
    const onCloudUpdate = (payload: Partial<SiteSettings>) => {
      if (active) setCloudSettings(payload);
    };
    cloudListeners.add(onCloudUpdate);
    if (sharedCloudSettings) {
      setCloudSettings(sharedCloudSettings);
    }

    function fetchSettings() {
      fetch('/api/site-settings')
        .then((res) => res.json())
        .then((json: { settings?: SiteSettings }) => {
          if (active && json.settings) {
            setServerSettings({ ...DEFAULT_SITE_SETTINGS, ...json.settings });
          }
        })
        .catch(() => {});
    }

    if (!override) {
      fetchSettings();
    }

    const handleUpdate = (ev: Event) => {
      const custom = ev as CustomEvent<SiteSettings>;
      if (custom.detail) {
        setServerSettings({ ...DEFAULT_SITE_SETTINGS, ...custom.detail });
      } else {
        fetchSettings();
      }
    };

    window.addEventListener(SETTINGS_UPDATED_EVENT, handleUpdate);
    return () => {
      active = false;
      cloudListeners.delete(onCloudUpdate);
      window.removeEventListener(SETTINGS_UPDATED_EVENT, handleUpdate);
    };
  }, [override]);

  // When an explicit local admin override exists (live editing), prefer override over older cloud snapshot
  return override ? { ...DEFAULT_SITE_SETTINGS, ...override } : mergeSettings(serverSettings, cloudSettings);
}
