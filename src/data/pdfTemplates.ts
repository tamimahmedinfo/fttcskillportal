import type { PdfTemplateId, SiteSettings } from '../types';

export interface PdfTemplateMeta {
  id: PdfTemplateId;
  nameBn: string;
  nameEn: string;
  taglineBn: string;
  primary: string;
  secondary: string;
  accent: string;
  tintBg: string;
  tableHeaderBg: string;
  tableBorder: string;
  rollBorder: string;
  rollText: string;
  headerText: string;
  headerSub: string;
  bannerBg: string;
  bannerText: string;
  borderStyle: 'double' | 'solid' | 'clean' | 'ornate' | 'mono';
  swatchGradient: string;
}

export const PDF_TEMPLATES: readonly PdfTemplateMeta[] = [
  {
    id: 'classic',
    nameBn: 'ক্লাসিক সরকারি',
    nameEn: 'Classic Govt',
    taglineBn: 'ঐতিহ্যবাহী গাঢ় সবুজ ও সোনালি ফ্রেম',
    primary: '#0c3b2e',
    secondary: '#14634a',
    accent: '#f2b01e',
    tintBg: '#eaf4ef',
    tableHeaderBg: '#f1f6f3',
    tableBorder: '#94a39c',
    rollBorder: '#b42318',
    rollText: '#b42318',
    headerText: '#0c3b2e',
    headerSub: '#14634a',
    bannerBg: '#eaf4ef',
    bannerText: '#0c3b2e',
    borderStyle: 'double',
    swatchGradient: 'linear-gradient(135deg,#0c3b2e 0%,#14634a 65%,#f2b01e 100%)',
  },
  {
    id: 'royal',
    nameBn: 'রয়্যাল নেভি ও গোল্ড',
    nameEn: 'Royal Navy',
    taglineBn: 'এক্সিকিউটিভ নেভি ব্যানার ও সোনালি বর্ডার',
    primary: '#1e3a5f',
    secondary: '#2b5485',
    accent: '#c9971d',
    tintBg: '#eef3f9',
    tableHeaderBg: '#e8eff7',
    tableBorder: '#8da2ba',
    rollBorder: '#1e3a5f',
    rollText: '#1e3a5f',
    headerText: '#ffffff',
    headerSub: '#dce8f6',
    bannerBg: '#1e3a5f',
    bannerText: '#ffffff',
    borderStyle: 'solid',
    swatchGradient: 'linear-gradient(135deg,#172e4c 0%,#1e3a5f 65%,#c9971d 100%)',
  },
  {
    id: 'modern',
    nameBn: 'মডার্ন টিল',
    nameEn: 'Modern Teal',
    taglineBn: 'পরিচ্ছন্ন আধুনিক লেআউট ও টিল অ্যাকসেন্ট',
    primary: '#0f766e',
    secondary: '#0d9488',
    accent: '#0284c7',
    tintBg: '#ecfaf8',
    tableHeaderBg: '#e6f6f4',
    tableBorder: '#8ec7bf',
    rollBorder: '#0284c7',
    rollText: '#0369a1',
    headerText: '#0f4c46',
    headerSub: '#0f766e',
    bannerBg: '#0f766e',
    bannerText: '#ffffff',
    borderStyle: 'clean',
    swatchGradient: 'linear-gradient(135deg,#0f766e 0%,#14b8a6 55%,#0284c7 100%)',
  },
  {
    id: 'heritage',
    nameBn: 'হেরিটেজ বারগান্ডি',
    nameEn: 'Heritage Crimson',
    taglineBn: 'মর্যাদাপূর্ণ মেরুন ও ক্রিম একাডেমিক শৈলী',
    primary: '#7f1d1d',
    secondary: '#991b1b',
    accent: '#b45309',
    tintBg: '#fdf6ee',
    tableHeaderBg: '#f9efe6',
    tableBorder: '#bda292',
    rollBorder: '#7f1d1d',
    rollText: '#7f1d1d',
    headerText: '#7f1d1d',
    headerSub: '#92400e',
    bannerBg: '#fdf1e6',
    bannerText: '#7f1d1d',
    borderStyle: 'ornate',
    swatchGradient: 'linear-gradient(135deg,#7f1d1d 0%,#b91c1c 58%,#b45309 100%)',
  },
  {
    id: 'monochrome',
    nameBn: 'সাদা-কালো প্রিন্ট সেভার',
    nameEn: 'Crisp B&W',
    taglineBn: 'ফটোকপি ও অফিস প্রিন্টারের জন্য কালি-সাশ্রয়ী',
    primary: '#111111',
    secondary: '#374151',
    accent: '#111111',
    tintBg: '#f3f4f6',
    tableHeaderBg: '#efefef',
    tableBorder: '#555555',
    rollBorder: '#111111',
    rollText: '#111111',
    headerText: '#111111',
    headerSub: '#333333',
    bannerBg: '#ffffff',
    bannerText: '#111111',
    borderStyle: 'mono',
    swatchGradient: 'linear-gradient(135deg,#111111 0%,#4b5563 60%,#9ca3af 100%)',
  },
] as const;

export const VALID_PDF_TEMPLATE_IDS = new Set<PdfTemplateId>(PDF_TEMPLATES.map((t) => t.id));

export function isValidPdfTemplateId(value: unknown): value is PdfTemplateId {
  return typeof value === 'string' && VALID_PDF_TEMPLATE_IDS.has(value as PdfTemplateId);
}

export function normalizePdfTemplateId(value: unknown): PdfTemplateId {
  return isValidPdfTemplateId(value) ? value : 'classic';
}

export function getPdfTemplateMeta(value?: PdfTemplateId | string): PdfTemplateMeta {
  const id = normalizePdfTemplateId(value);
  return PDF_TEMPLATES.find((t) => t.id === id) || PDF_TEMPLATES[0];
}

export type PdfTemplateSettingKey =
  | 'admitCardTemplate'
  | 'applicationFormTemplate'
  | 'transcriptTemplate'
  | 'resultNoticeTemplate'
  | 'idCardTemplate'
  | 'attendanceSheetTemplate'
  | 'jobApplicationTemplate'
  | 'jobCircularTemplate';

export interface PdfDocumentSettingField {
  key: PdfTemplateSettingKey;
  labelBn: string;
  descBn: string;
  icon: string;
}

export const PDF_DOCUMENT_SETTING_FIELDS: readonly PdfDocumentSettingField[] = [
  {
    key: 'admitCardTemplate',
    labelBn: 'প্রবেশপত্র (Admit Card)',
    descBn: 'ভর্তি পরীক্ষার A4 প্রবেশপত্র PDF ডিজাইন',
    icon: 'bi-person-badge-fill',
  },
  {
    key: 'applicationFormTemplate',
    labelBn: 'ভর্তি আবেদন ফরম (Application Sheet)',
    descBn: 'অনলাইন ভর্তি আবেদন কপি ও অফিস ফরম PDF',
    icon: 'bi-file-earmark-text-fill',
  },
  {
    key: 'transcriptTemplate',
    labelBn: 'ফলাফল বিবরণী / নম্বরপত্র (Transcript)',
    descBn: 'প্রশিক্ষণ মূল্যায়ন ট্রান্সক্রিপ্ট ও মার্কশীট PDF',
    icon: 'bi-file-earmark-spreadsheet-fill',
  },
  {
    key: 'resultNoticeTemplate',
    labelBn: 'অফিশিয়াল ফলাফল রোল শীট (Notice Sheet)',
    descBn: 'মেধাতালিকা ও অপেক্ষমাণ রোল শীট A4 নোটিশ PDF',
    icon: 'bi-megaphone-fill',
  },
  {
    key: 'idCardTemplate',
    labelBn: 'প্রশিক্ষণার্থী আইডি কার্ড (ID Cards)',
    descBn: 'CR80 প্রিন্টযোগ্য আইডি কার্ড শীট ও ব্যাজ রঙ',
    icon: 'bi-credit-card-2-front-fill',
  },
  {
    key: 'attendanceSheetTemplate',
    labelBn: 'হাজিরা ও আসন বিন্যাস শীট (Attendance)',
    descBn: 'পরীক্ষা ও ১৫ দিনের ক্লাস হাজিরা রেজিস্টার PDF',
    icon: 'bi-clipboard2-check-fill',
  },
  {
    key: 'jobApplicationTemplate',
    labelBn: 'চাকরির আবেদন কপি (Job Application)',
    descBn: 'জব পোর্টালের Applicant Copy ও ইন্টারভিউ শিট PDF',
    icon: 'bi-briefcase-fill',
  },
  {
    key: 'jobCircularTemplate',
    labelBn: 'নিয়োগ বিজ্ঞপ্তি (Job Circular)',
    descBn: 'অফিশিয়াল নিয়োগ বিজ্ঞপ্তি A4 PDF লেআউট',
    icon: 'bi-newspaper',
  },
] as const;

export function resolveSettingTemplate(
  settings: SiteSettings | undefined,
  key: PdfTemplateSettingKey
): PdfTemplateId {
  return normalizePdfTemplateId(settings?.[key]);
}
