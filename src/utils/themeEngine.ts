import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import type { SiteSettings } from '../types';

export interface ThemePreset {
  id: string;
  nameBn: string;
  descBn: string;
  preview: [string, string, string];
  values: Partial<SiteSettings>;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'govt-green',
    nameBn: 'সরকারি সবুজ',
    descBn: 'মূল ক্ল্যাসিক সবুজ ও সোনালী থিম',
    preview: ['#0b4334', '#0f766e', '#f59e0b'],
    values: {
      themePrimaryColor: '#0b4334',
      themeSecondaryColor: '#0f766e',
      themeAccentColor: '#f59e0b',
      themeAccentDarkColor: '#d97706',
      themeAccentBrightColor: '#fbbf24',
      themeSoftBgColor: '#e8f8f2',
      themePageBgColor: '#f3f7f5',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#11211c',
      themeMutedTextColor: '#50635c',
      themeBorderColor: '#d6e2dc',
      themeHeroStartColor: '#073b2d',
      themeHeroEndColor: '#0b4f6c',
    },
  },
  {
    id: 'royal-navy',
    nameBn: 'রয়্যাল নেভি',
    descBn: 'প্রাতিষ্ঠানিক নীল ও অ্যাম্বার গোল্ড',
    preview: ['#0f294a', '#1d4ed8', '#eab308'],
    values: {
      themePrimaryColor: '#0f294a',
      themeSecondaryColor: '#1d4ed8',
      themeAccentColor: '#eab308',
      themeAccentDarkColor: '#ca8a04',
      themeAccentBrightColor: '#facc15',
      themeSoftBgColor: '#eff6ff',
      themePageBgColor: '#f4f6fa',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#0f172a',
      themeMutedTextColor: '#475569',
      themeBorderColor: '#d5dfed',
      themeHeroStartColor: '#0a1d36',
      themeHeroEndColor: '#1e3a8a',
    },
  },
  {
    id: 'ocean-teal',
    nameBn: 'ওশান টিল',
    descBn: 'আধুনিক সমুদ্র-সবুজ ও প্রবাল কমলা',
    preview: ['#115e59', '#0284c7', '#f97316'],
    values: {
      themePrimaryColor: '#115e59',
      themeSecondaryColor: '#0284c7',
      themeAccentColor: '#f97316',
      themeAccentDarkColor: '#ea580c',
      themeAccentBrightColor: '#fb923c',
      themeSoftBgColor: '#ecfeff',
      themePageBgColor: '#f2f9fa',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#0f1f21',
      themeMutedTextColor: '#476166',
      themeBorderColor: '#cde2e5',
      themeHeroStartColor: '#0c4a48',
      themeHeroEndColor: '#0369a1',
    },
  },
  {
    id: 'burgundy-gold',
    nameBn: 'বার্গান্ডি ও গোল্ড',
    descBn: 'অভিজাত মেরুন ও উষ্ণ সোনালী',
    preview: ['#5b1b2b', '#9f1239', '#d97706'],
    values: {
      themePrimaryColor: '#5b1b2b',
      themeSecondaryColor: '#9f1239',
      themeAccentColor: '#d97706',
      themeAccentDarkColor: '#b45309',
      themeAccentBrightColor: '#f59e0b',
      themeSoftBgColor: '#fff1f2',
      themePageBgColor: '#faf5f6',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#231418',
      themeMutedTextColor: '#664d54',
      themeBorderColor: '#e8d5da',
      themeHeroStartColor: '#461220',
      themeHeroEndColor: '#881337',
    },
  },
  {
    id: 'indigo-slate',
    nameBn: 'ইন্ডিগো মডার্ন',
    descBn: 'ডিজিটাল টেক ইন্ডিগো ও সায়ান',
    preview: ['#312e81', '#4f46e5', '#06b6d4'],
    values: {
      themePrimaryColor: '#312e81',
      themeSecondaryColor: '#4f46e5',
      themeAccentColor: '#0ea5e9',
      themeAccentDarkColor: '#0284c7',
      themeAccentBrightColor: '#38bdf8',
      themeSoftBgColor: '#eef2ff',
      themePageBgColor: '#f5f6fc',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#1e1b4b',
      themeMutedTextColor: '#55527a',
      themeBorderColor: '#d7daf0',
      themeHeroStartColor: '#1e1b4b',
      themeHeroEndColor: '#3730a3',
    },
  },
  {
    id: 'charcoal-emerald',
    nameBn: 'চারকোল এলিগ্যান্ট',
    descBn: 'ডার্ক স্লেট ও এমারেল্ড হাইলাইট',
    preview: ['#1f2937', '#047857', '#10b981'],
    values: {
      themePrimaryColor: '#1f2937',
      themeSecondaryColor: '#047857',
      themeAccentColor: '#10b981',
      themeAccentDarkColor: '#059669',
      themeAccentBrightColor: '#34d399',
      themeSoftBgColor: '#ecfdf5',
      themePageBgColor: '#f4f5f6',
      themeCardBgColor: '#ffffff',
      themeTextColor: '#111827',
      themeMutedTextColor: '#4b5563',
      themeBorderColor: '#d1d5db',
      themeHeroStartColor: '#111827',
      themeHeroEndColor: '#065f46',
    },
  },
];

export const THEME_FONT_OPTIONS = [
  { id: 'Anek Bangla', label: 'Anek Bangla (ডিফল্ট)' },
  { id: 'Hind Siliguri', label: 'Hind Siliguri' },
  { id: 'Noto Sans Bengali', label: 'Noto Sans Bengali' },
  { id: 'system-ui', label: 'সিস্টেম ফন্ট' },
] as const;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  const val = String(raw || '').trim();
  return HEX_COLOR_RE.test(val) ? val : fallback;
}

export function applySiteThemeToDocument(settings: Partial<SiteSettings>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const d = DEFAULT_SITE_SETTINGS;

  const setColor = (cssVar: string, val: unknown, fallback: string) => {
    root.style.setProperty(cssVar, sanitizeHexColor(val, fallback));
  };

  setColor('--green-900', settings.themePrimaryColor, d.themePrimaryColor || '#0b4334');
  setColor('--green-700', settings.themeSecondaryColor, d.themeSecondaryColor || '#0f766e');
  setColor('--green-600', settings.themeSecondaryColor, '#059669');
  setColor('--green-50', settings.themeSoftBgColor, d.themeSoftBgColor || '#e8f8f2');
  setColor('--amber', settings.themeAccentColor, d.themeAccentColor || '#f59e0b');
  setColor('--amber-dark', settings.themeAccentDarkColor, d.themeAccentDarkColor || '#d97706');
  setColor('--amber-bright', settings.themeAccentBrightColor, d.themeAccentBrightColor || '#fbbf24');
  setColor('--paper', settings.themePageBgColor, d.themePageBgColor || '#f3f7f5');
  setColor('--card', settings.themeCardBgColor, d.themeCardBgColor || '#ffffff');
  setColor('--ink', settings.themeTextColor, d.themeTextColor || '#11211c');
  setColor('--muted', settings.themeMutedTextColor, d.themeMutedTextColor || '#50635c');
  setColor('--line', settings.themeBorderColor, d.themeBorderColor || '#d6e2dc');
  setColor('--hero-start', settings.themeHeroStartColor, d.themeHeroStartColor || '#073b2d');
  setColor('--hero-end', settings.themeHeroEndColor, d.themeHeroEndColor || '#0b4f6c');

  const rawRadius = Number(settings.themeCardRadius);
  const radius = Number.isFinite(rawRadius) ? Math.max(4, Math.min(32, Math.round(rawRadius))) : 16;
  root.style.setProperty('--r', `${radius}px`);

  const rawFont = String(settings.themeFontFamily || 'Anek Bangla').trim();
  const allowedFonts = new Set(['Anek Bangla', 'Hind Siliguri', 'Noto Sans Bengali', 'system-ui']);
  const fontChoice = allowedFonts.has(rawFont) ? rawFont : 'Anek Bangla';
  const fontStack =
    fontChoice === 'system-ui'
      ? 'system-ui, -apple-system, sans-serif'
      : `'${fontChoice}', 'Anek Bangla', system-ui, sans-serif`;
  root.style.setProperty('--portal-font', fontStack);

  const rawSize = Number(settings.themeFontSize);
  const fontSize = Number.isFinite(rawSize) ? Math.max(13, Math.min(18, Math.round(rawSize))) : 15;
  root.style.setProperty('--portal-font-size', `${fontSize}px`);

  applyFaviconToDocument(settings);
}

export function sanitizeFaviconUrl(raw: unknown): string | null {
  const val = String(raw || '').trim();
  if (!val || val.length > 3_000_000) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val;
  }
  if (/^(\/(?!\/)|https?:\/\/)/i.test(val)) {
    return val;
  }
  return null;
}

function detectFaviconMimeType(href: string): string {
  const lower = href.toLowerCase();
  if (lower.startsWith('data:image/svg+xml') || /\.svg(\?|$)/.test(lower)) return 'image/svg+xml';
  if (lower.startsWith('data:image/x-icon') || lower.startsWith('data:image/vnd.microsoft.icon') || /\.ico(\?|$)/.test(lower)) {
    return 'image/x-icon';
  }
  if (lower.startsWith('data:image/webp') || /\.webp(\?|$)/.test(lower)) return 'image/webp';
  if (lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg') || /\.jpe?g(\?|$)/.test(lower)) {
    return 'image/jpeg';
  }
  return 'image/png';
}

function upsertHeadLink(id: string, rel: string, href: string, type?: string): void {
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = rel;
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
  }
  if (type && link.getAttribute('type') !== type) {
    link.setAttribute('type', type);
  }
}

export function applyFaviconToDocument(settings: Partial<SiteSettings>): void {
  if (typeof document === 'undefined') return;
  const href =
    sanitizeFaviconUrl(settings.faviconUrl) ||
    sanitizeFaviconUrl(settings.govtSealUrl) ||
    '/images/bd-seal.svg';
  const mimeType = detectFaviconMimeType(href);
  upsertHeadLink('site-favicon', 'icon', href, mimeType);
  upsertHeadLink('site-shortcut-icon', 'shortcut icon', href, mimeType);
  upsertHeadLink('site-apple-touch-icon', 'apple-touch-icon', href);
}
