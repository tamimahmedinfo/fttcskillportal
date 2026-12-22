import type { AdmissionBatch, CourseItem } from '../types';
import { toEnglishDigits } from './bengaliText';

export const DEFAULT_FALLBACK_SHIFTS = [
  'সকাল শিফট (৯টা থেকে ১টা)',
  'বিকাল শিফট (২টা থেকে ৬টা)',
];

export const SHIFT_PRESET_TEMPLATES = [
  'সকাল শিফট (৯টা থেকে ১টা)',
  'বিকাল শিফট (২টা থেকে ৬টা)',
  'সন্ধ্যা শিফট (৫টা থেকে ৯টা)',
  'দুপুর শিফট (১২টা থেকে ৪টা)',
  'পূর্ণদিবস শিফট (৯টা থেকে ৫টা)',
  'সাপ্তাহিক ছুটির শিফট (শুক্র–শনি)',
];

export function normalizeShiftsList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? '').trim().slice(0, 100);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

export function buildShiftSlots(count: number, existing: string[]): string[] {
  const safeCount = Math.max(1, Math.min(10, Math.round(count) || 1));
  const next: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const current = existing[i];
    if (typeof current === 'string' && current.trim().length > 0) {
      next.push(current);
    } else if (SHIFT_PRESET_TEMPLATES[i]) {
      next.push(SHIFT_PRESET_TEMPLATES[i]);
    } else {
      next.push(`শিফট-${i + 1}`);
    }
  }
  return next;
}

export function resolveEntityShifts(
  batch?: Pick<AdmissionBatch, 'shifts'> | null,
  course?: Pick<CourseItem, 'shifts'> | null
): string[] {
  const batchShifts = normalizeShiftsList(batch?.shifts);
  if (batchShifts.length > 0) return batchShifts;
  const courseShifts = normalizeShiftsList(course?.shifts);
  if (courseShifts.length > 0) return courseShifts;
  return [...DEFAULT_FALLBACK_SHIFTS];
}

export function parseFeeInput(raw: string | number | null | undefined): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = toEnglishDigits(String(raw)).replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(0, Math.min(50000, Math.round(parsed)));
}

export function parseSeatsInput(raw: string | number | null | undefined): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = toEnglishDigits(String(raw)).replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(1, Math.min(5000, Math.round(parsed)));
}

export function resolveEntityFee(
  batch?: Pick<AdmissionBatch, 'applicationFee'> | null,
  course?: Pick<CourseItem, 'admissionFee'> | null
): number {
  if (
    batch &&
    batch.applicationFee !== undefined &&
    batch.applicationFee !== null &&
    Number.isFinite(Number(batch.applicationFee))
  ) {
    return Math.max(0, Math.min(50000, Math.round(Number(batch.applicationFee))));
  }
  if (
    course &&
    course.admissionFee !== undefined &&
    course.admissionFee !== null &&
    Number.isFinite(Number(course.admissionFee))
  ) {
    return Math.max(0, Math.min(50000, Math.round(Number(course.admissionFee))));
  }
  return 0;
}

export function formatFeeLabelBn(fee: number): string {
  if (fee <= 0) return 'বিনামূল্যে (৳০)';
  return `৳${fee}`;
}
