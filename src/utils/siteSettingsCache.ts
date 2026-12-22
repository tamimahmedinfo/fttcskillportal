import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import type { SiteSettings } from '../types';

export const SETTINGS_UPDATED_EVENT = 'fenchuganjttc:settings-updated';
export const SITE_SETTINGS_CACHE_KEY = 'ttc_portal_site_settings_v1';
const CACHE_SCHEMA_VERSION = 1;
const MAX_INLINE_DATA_URL_LEN = 200_000;

export type SiteSettingsSource = 'default' | 'cache' | 'server' | 'cloud' | 'local';

interface CachedSettingsEnvelope {
  version: number;
  projectId: string;
  databaseId: string;
  updatedAt: number;
  source: SiteSettingsSource;
  settings: Partial<SiteSettings>;
}

export interface SiteSettingsCacheResult {
  settings: Partial<SiteSettings> | null;
  source: SiteSettingsSource;
  updatedAt: number | null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeLegacyInstituteText(val: string): string {
  return val
    .replaceAll('কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু, কক্সবাজার-৪৭৩০', 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র, ফেঞ্চুগঞ্জ, সিলেট-৩১১৬')
    .replaceAll('কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু, কক্সবাজার', 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র, ফেঞ্চুগঞ্জ, সিলেট-৩১১৬')
    .replaceAll('জোয়ারিয়ানালা, রামু, কক্সবাজার-৪৭৩০', 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬')
    .replaceAll('কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু', 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র')
    .replaceAll('সরকারি কারিগরি প্রশিক্ষণ কেন্দ্র, রামুতে', 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্রে')
    .replaceAll('টিটিসি রামু পোর্টাল', 'ফেঞ্চুগঞ্জ টিটিসি পোর্টাল')
    .replaceAll('টিটিসি রামু', 'ফেঞ্চুগঞ্জ টিটিসি')
    .replaceAll('রামু টিটিসি', 'ফেঞ্চুগঞ্জ টিটিসি')
    .replaceAll("Joarianala, Ramu, Cox's Bazar-4730", 'Fenchuganj, Sylhet-3116')
    .replaceAll('Technical Training Center (TTC), Ramu', 'Fenchuganj Technical Training Center')
    .replaceAll('Ramu TTC', 'Fenchuganj TTC')
    .replaceAll('ramuttc.cefbd.org', 'fenchuganjttc.gov.bd');
}

function sanitizeSettingsObject(raw: Record<string, unknown>): Partial<SiteSettings> {
  const allowedKeys = new Set<string>(Object.keys(DEFAULT_SITE_SETTINGS));
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!allowedKeys.has(key)) continue;
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') {
      cleaned[key] = normalizeLegacyInstituteText(val);
    } else if (typeof val === 'boolean' || typeof val === 'number') {
      cleaned[key] = val;
    }
  }
  return cleaned as Partial<SiteSettings>;
}

export function mergeSiteSettings(
  base: SiteSettings,
  patch: Partial<SiteSettings> | null | undefined,
  skipEmptyStrings = false
): SiteSettings {
  if (!patch) return { ...base };
  const merged: SiteSettings = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (val === undefined || val === null) continue;
    if (skipEmptyStrings && typeof val === 'string' && val === '') continue;
    (merged as unknown as Record<string, unknown>)[key] = val;
  }
  return merged;
}

export function stripInlineDataUrls(settings: Partial<SiteSettings>): Partial<SiteSettings> {
  const compact: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(settings)) {
    if (typeof val === 'string' && /^data:/i.test(val)) continue;
    compact[key] = val;
  }
  return compact as Partial<SiteSettings>;
}

export function readSiteSettingsCache(
  expectedProjectId: string,
  expectedDatabaseId: string
): SiteSettingsCacheResult {
  if (typeof window === 'undefined') {
    return { settings: null, source: 'default', updatedAt: null };
  }
  try {
    const raw = window.localStorage.getItem(SITE_SETTINGS_CACHE_KEY);
    if (!raw) {
      return { settings: null, source: 'default', updatedAt: null };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      return { settings: null, source: 'default', updatedAt: null };
    }

    // Versioned envelope format
    if ('version' in parsed && 'settings' in parsed && isPlainObject(parsed.settings)) {
      const env = parsed as unknown as Partial<CachedSettingsEnvelope>;
      if (env.version !== CACHE_SCHEMA_VERSION) {
        return { settings: null, source: 'default', updatedAt: null };
      }
      // Invalidate cache automatically if the app switches Firebase project or database
      if (
        (env.projectId && env.projectId !== expectedProjectId) ||
        (env.databaseId && env.databaseId !== expectedDatabaseId)
      ) {
        return { settings: null, source: 'default', updatedAt: null };
      }
      const cleaned = sanitizeSettingsObject(env.settings as Record<string, unknown>);
      if (Object.keys(cleaned).length === 0) {
        return { settings: null, source: 'default', updatedAt: null };
      }
      return {
        settings: cleaned,
        source: env.source || 'cache',
        updatedAt: typeof env.updatedAt === 'number' ? env.updatedAt : null,
      };
    }

    // Legacy un-enveloped plain object cache compatibility
    const legacy = sanitizeSettingsObject(parsed);
    if (Object.keys(legacy).length === 0) {
      return { settings: null, source: 'default', updatedAt: null };
    }
    return { settings: legacy, source: 'cache', updatedAt: null };
  } catch {
    return { settings: null, source: 'default', updatedAt: null };
  }
}

export function writeSiteSettingsCache(
  settings: Partial<SiteSettings>,
  projectId: string,
  databaseId: string,
  source: SiteSettingsSource = 'cloud'
): void {
  if (typeof window === 'undefined') return;
  const envelope: CachedSettingsEnvelope = {
    version: CACHE_SCHEMA_VERSION,
    projectId,
    databaseId,
    updatedAt: Date.now(),
    source,
    settings,
  };
  try {
    window.localStorage.setItem(SITE_SETTINGS_CACHE_KEY, JSON.stringify(envelope));
  } catch {
    // QuotaExceededError (often large base64 images/favicons) — retry without oversized data URLs
    try {
      const compactSettings: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(settings)) {
        if (typeof val === 'string' && /^data:/i.test(val) && val.length > MAX_INLINE_DATA_URL_LEN) {
          continue;
        }
        compactSettings[key] = val;
      }
      const compactEnvelope: CachedSettingsEnvelope = {
        ...envelope,
        settings: compactSettings as Partial<SiteSettings>,
      };
      window.localStorage.setItem(SITE_SETTINGS_CACHE_KEY, JSON.stringify(compactEnvelope));
    } catch {
      // Ignore storage unavailable errors
    }
  }
}

export function removeSiteSettingsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SITE_SETTINGS_CACHE_KEY);
  } catch {
    // Ignore storage unavailable errors
  }
}
