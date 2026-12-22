import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import { useFirebase } from '../contexts/FirebaseContext';
import type { SiteSettings } from '../types';
import { SETTINGS_UPDATED_EVENT, mergeSiteSettings } from '../utils/siteSettingsCache';

export { SETTINGS_UPDATED_EVENT };

export interface UseSiteSettingsOptions {
  preferOverride?: boolean;
}

export interface SiteSettingsState {
  settings: SiteSettings;
  ready: boolean;
}

export function useSiteSettingsState(
  override?: SiteSettings,
  options?: UseSiteSettingsOptions
): SiteSettingsState {
  const { siteSettings, siteSettingsReady } = useFirebase();
  const preferOverride = Boolean(options?.preferOverride);

  if (override && preferOverride) {
    return {
      settings: mergeSiteSettings(DEFAULT_SITE_SETTINGS, override),
      ready: true,
    };
  }

  if (override) {
    return {
      settings: mergeSiteSettings(mergeSiteSettings(DEFAULT_SITE_SETTINGS, override), siteSettings, true),
      ready: siteSettingsReady,
    };
  }

  return {
    settings: siteSettings,
    ready: siteSettingsReady,
  };
}

export function useSiteSettings(
  override?: SiteSettings,
  options?: UseSiteSettingsOptions
): SiteSettings {
  return useSiteSettingsState(override, options).settings;
}
