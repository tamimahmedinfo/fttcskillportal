import type {
  ReceiptBorderStyle,
  ReceiptDesignConfig,
  ReceiptFontScale,
  ReceiptHeaderBgStyle,
  ReceiptLogoLayout,
  ReceiptLogoShape,
  ReceiptTemplateStyle,
  SiteSettings,
} from '../types';

export const RECEIPT_DESIGN_STORAGE_KEY = 'ttc_receipt_design_v1';
export const RECEIPT_DESIGN_UPDATED_EVENT = 'ttc-receipt-design-updated';

export const DEFAULT_RECEIPT_DESIGN: ReceiptDesignConfig = {
  defaultTemplate: 'classic',
  primaryColor: '#0c3b2e',
  accentColor: '#f59e0b',
  headerBgStyle: 'white',
  borderStyle: 'solid',
  fontScale: 'normal',
  logoLayout: 'left',
  logoSizePx: 48,
  logoShape: 'rounded',
  primaryLogoUrl: '',
  secondaryLogoUrl: '',
  showSecondaryLogo: false,
  showWatermark: true,
  watermarkType: 'logo',
  watermarkText: 'ফেঞ্চুগঞ্জ টিটিসি',
  watermarkOpacity: 0.06,
  showQrCode: true,
  showAmountInWordsEn: true,
  showStaggeredSignatures: true,
  showPrincipalSignatureImg: true,
  headerTopLine: 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · BMET পরিচালিত',
  footerNote: 'এটি একটি অফিসিয়াল রশিদ। অনুগ্রহ করে সংরক্ষণ করুন।',
  signLeftLabel: 'প্রদানকারীর স্বাক্ষর',
  signMiddleLabel: 'আদায়কারী / হিসাবরক্ষক',
  signRightLabel: 'অধ্যক্ষ / দায়িত্বপ্রাপ্ত কর্মকর্তা',
};

export interface ReceiptTemplateMeta {
  id: ReceiptTemplateStyle;
  label: string;
  desc: string;
  icon: string;
}

export const RECEIPT_TEMPLATE_LIST: ReceiptTemplateMeta[] = [
  { id: 'classic', label: 'অফিশিয়াল একক', desc: 'ক্লাসিক সবুজ বর্ডার ও স্ট্যান্ডার্ড টেবিল', icon: 'bi-file-earmark-text' },
  { id: 'dual_copy', label: 'দ্বৈত কপি', desc: 'এক পাতায় শিক্ষার্থী + অফিস কপি (কাটার দাগসহ)', icon: 'bi-files' },
  { id: 'govt_border', label: 'সরকারি ডাবল বর্ডার', desc: 'ঐতিহ্যবাহী দ্বৈত ফ্রেম ও কেন্দ্রিক সিল হেডার', icon: 'bi-award' },
  { id: 'modern_card', label: 'মডার্ন ব্যানার কার্ড', desc: 'রঙিন টপ ব্যানার ও আধুনিক ক্লিন লেআউট', icon: 'bi-layout-text-window-reverse' },
  { id: 'thermal', label: 'থার্মাল POS', desc: '৮০মিমি সরু রশিদ প্রিন্টার উপযোগী', icon: 'bi-receipt' },
  { id: 'minimal', label: 'মিনিমাল কালো-সাদা', desc: 'কালি সাশ্রয়ী প্রিন্ট লেআউট', icon: 'bi-printer' },
];

export interface ReceiptThemePreset {
  id: string;
  name: string;
  desc: string;
  patch: Partial<ReceiptDesignConfig>;
}

export const RECEIPT_THEME_PRESETS: ReceiptThemePreset[] = [
  {
    id: 'official_green',
    name: 'অফিশিয়াল সবুজ',
    desc: 'টিটিসি স্ট্যান্ডার্ড ক্লাসিক',
    patch: {
      defaultTemplate: 'classic',
      primaryColor: '#0c3b2e',
      accentColor: '#f59e0b',
      headerBgStyle: 'white',
      borderStyle: 'solid',
      logoLayout: 'dual',
      showSecondaryLogo: true,
    },
  },
  {
    id: 'royal_blue',
    name: 'রয়্যাল ব্লু একাডেমিক',
    desc: 'আধুনিক বিশ্ববিদ্যালয় স্টাইল',
    patch: {
      defaultTemplate: 'modern_card',
      primaryColor: '#1e3a8a',
      accentColor: '#0284c7',
      headerBgStyle: 'tinted',
      borderStyle: 'rounded',
      logoLayout: 'left',
      showSecondaryLogo: false,
    },
  },
  {
    id: 'gold_govt',
    name: 'সোনালি সরকারি ফ্রেম',
    desc: 'ডাবল বর্ডার ও সনদ মানের ডিজাইন',
    patch: {
      defaultTemplate: 'govt_border',
      primaryColor: '#064e3b',
      accentColor: '#b45309',
      headerBgStyle: 'tinted',
      borderStyle: 'double',
      logoLayout: 'center',
      showSecondaryLogo: false,
    },
  },
  {
    id: 'maroon_event',
    name: 'মেরুন ইভেন্ট ও পিকনিক',
    desc: 'শিক্ষা সফর ও অনুষ্ঠানের জন্য',
    patch: {
      defaultTemplate: 'modern_card',
      primaryColor: '#881337',
      accentColor: '#d97706',
      headerBgStyle: 'solid',
      borderStyle: 'rounded',
      logoLayout: 'dual',
      showSecondaryLogo: true,
    },
  },
  {
    id: 'ink_saver',
    name: 'কালি সাশ্রয়ী সাদা-কালো',
    desc: 'ডট-ম্যাট্রিক্স ও সাদাকালো প্রিন্টার',
    patch: {
      defaultTemplate: 'minimal',
      primaryColor: '#111827',
      accentColor: '#374151',
      headerBgStyle: 'white',
      borderStyle: 'solid',
      showWatermark: false,
      logoLayout: 'left',
      showSecondaryLogo: false,
    },
  },
];

export const HEADER_BG_OPTIONS: Array<{ id: ReceiptHeaderBgStyle; label: string }> = [
  { id: 'white', label: 'সাদা (ক্লাসিক)' },
  { id: 'tinted', label: 'হালকা রঙিন' },
  { id: 'solid', label: 'গাঢ় ব্যানার' },
];

export const BORDER_STYLE_OPTIONS: Array<{ id: ReceiptBorderStyle; label: string }> = [
  { id: 'solid', label: 'সাধারণ সলিড' },
  { id: 'double', label: 'ডাবল ফ্রেম' },
  { id: 'rounded', label: 'রাউন্ডেড কার্ড' },
  { id: 'dashed', label: 'ড্যাশড বর্ডার' },
  { id: 'minimal', label: 'মিনিমাল লাইন' },
];

export const FONT_SCALE_OPTIONS: Array<{ id: ReceiptFontScale; label: string }> = [
  { id: 'compact', label: 'ছোট (কম্প্যাক্ট)' },
  { id: 'normal', label: 'মাঝারি (স্ট্যান্ডার্ড)' },
  { id: 'large', label: 'বড় (সহজে পড়া যায়)' },
];

export const LOGO_LAYOUT_OPTIONS: Array<{ id: ReceiptLogoLayout; label: string; icon: string }> = [
  { id: 'left', label: 'বাম পাশে একক', icon: 'bi-align-start' },
  { id: 'dual', label: 'দুই পাশে দুটি', icon: 'bi-layout-split' },
  { id: 'center', label: 'মাঝখানে (সেন্টার)', icon: 'bi-align-center' },
  { id: 'right', label: 'ডান পাশে একক', icon: 'bi-align-end' },
];

export const LOGO_SHAPE_OPTIONS: Array<{ id: ReceiptLogoShape; label: string }> = [
  { id: 'rounded', label: 'রাউন্ডেড' },
  { id: 'circle', label: 'বৃত্তাকার' },
  { id: 'square', label: 'বর্গাকার' },
];

export function mergeReceiptDesign(partial?: Partial<ReceiptDesignConfig> | null): ReceiptDesignConfig {
  if (!partial || typeof partial !== 'object') return { ...DEFAULT_RECEIPT_DESIGN };
  return {
    ...DEFAULT_RECEIPT_DESIGN,
    ...partial,
    logoSizePx: Math.max(36, Math.min(76, Number(partial.logoSizePx) || DEFAULT_RECEIPT_DESIGN.logoSizePx)),
    watermarkOpacity: Math.max(
      0.03,
      Math.min(0.2, Number(partial.watermarkOpacity) || DEFAULT_RECEIPT_DESIGN.watermarkOpacity)
    ),
  };
}

export function loadReceiptDesign(settings?: SiteSettings | null): ReceiptDesignConfig {
  if (settings?.receiptDesign) {
    return mergeReceiptDesign(settings.receiptDesign);
  }
  try {
    const raw = window.localStorage.getItem(RECEIPT_DESIGN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReceiptDesignConfig>;
      return mergeReceiptDesign(parsed);
    }
  } catch {
    // ignore corrupted localStorage
  }
  return { ...DEFAULT_RECEIPT_DESIGN };
}

export function saveLocalReceiptDesign(config: ReceiptDesignConfig): void {
  try {
    window.localStorage.setItem(RECEIPT_DESIGN_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // quota exceeded or disabled storage — server copy remains authoritative
  }
  window.dispatchEvent(new CustomEvent<ReceiptDesignConfig>(RECEIPT_DESIGN_UPDATED_EVENT, { detail: config }));
}

export function resolveReceiptLogos(
  design: ReceiptDesignConfig,
  settings: SiteSettings
): { primary: string; secondary: string } {
  const primary =
    design.primaryLogoUrl ||
    settings.govtSealUrl ||
    settings.ttcLogoUrl ||
    '/images/bd-seal.svg';
  const secondary =
    design.secondaryLogoUrl ||
    settings.ttcLogoUrl ||
    settings.projectLogoUrl ||
    '';
  return { primary, secondary };
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#0c3b2e').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(12, 59, 46, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getLogoRadius(shape: ReceiptLogoShape): string {
  if (shape === 'circle') return '9999px';
  if (shape === 'rounded') return '10px';
  return '2px';
}
