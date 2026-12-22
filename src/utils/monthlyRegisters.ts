import type { AttendanceSessionRecord, StaffAttendanceRecord } from '../types';

export interface HolidayItem {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface MonthDayMeta {
  day: number;
  iso: string;
  weekdayIdx: number; // 0=Sun..6=Sat
  weekdayShortBn: string;
  isFriday: boolean;
  isSaturday: boolean;
  holidayLabel?: string;
  isOffDay: boolean;
}

export interface MonthSheetMeta {
  year: number;
  monthIndex: number; // 0..11
  monthKey: string; // YYYY-MM
  monthNameBn: string;
  days: MonthDayMeta[];
  workingDaysCount: number;
}

export const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const WEEKDAYS_SHORT_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnNum(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function parseMonthKey(monthKey: string): { year: number; monthIndex: number } {
  const m = /^(\d{4})-(\d{1,2})$/.exec(monthKey.trim());
  if (!m) {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }
  const year = Math.max(2020, Math.min(2099, Number(m[1])));
  const monthIndex = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return { year, monthIndex };
}

export function buildConsecutiveMonths(
  startMonthKey: string,
  monthCount: number,
  opts: {
    skipFriday: boolean;
    skipSaturday: boolean;
    holidays: HolidayItem[];
  }
): MonthSheetMeta[] {
  const { year: startY, monthIndex: startM } = parseMonthKey(startMonthKey);
  const holidayMap = new Map<string, string>();
  for (const h of opts.holidays) {
    if (h.date) holidayMap.set(h.date.trim(), h.label.trim() || 'ছুটি');
  }

  const safeCount = Math.max(1, Math.min(12, Math.round(monthCount || 3)));
  const result: MonthSheetMeta[] = [];

  for (let offset = 0; offset < safeCount; offset++) {
    const first = new Date(startY, startM + offset, 1);
    const year = first.getFullYear();
    const monthIndex = first.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const days: MonthDayMeta[] = [];
    let workingDaysCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, monthIndex, d);
      const iso = `${year}-${pad2(monthIndex + 1)}-${pad2(d)}`;
      const weekdayIdx = dt.getDay();
      const isFriday = weekdayIdx === 5;
      const isSaturday = weekdayIdx === 6;
      const holidayLabel = holidayMap.get(iso);
      const isOffDay =
        Boolean(holidayLabel) ||
        (opts.skipFriday && isFriday) ||
        (opts.skipSaturday && isSaturday);
      if (!isOffDay) workingDaysCount += 1;

      days.push({
        day: d,
        iso,
        weekdayIdx,
        weekdayShortBn: WEEKDAYS_SHORT_BN[weekdayIdx] || '',
        isFriday,
        isSaturday,
        holidayLabel,
        isOffDay,
      });
    }

    result.push({
      year,
      monthIndex,
      monthKey: `${year}-${pad2(monthIndex + 1)}`,
      monthNameBn: MONTHS_BN[monthIndex],
      days,
      workingDaysCount,
    });
  }

  return result;
}

export function getDefaultBdHolidays(year: number): HolidayItem[] {
  return [
    { date: `${year}-02-21`, label: 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস' },
    { date: `${year}-03-26`, label: 'স্বাধীনতা ও জাতীয় দিবস' },
    { date: `${year}-04-14`, label: 'পহেলা বৈশাখ' },
    { date: `${year}-05-01`, label: 'মে দিবস' },
    { date: `${year}-12-16`, label: 'মহান বিজয় দিবস' },
    { date: `${year}-12-25`, label: 'বড়দিন' },
  ];
}

export const HOLIDAY_STORAGE_KEY = 'ttc_register_holidays_v1';

export function loadSavedHolidays(): HolidayItem[] {
  try {
    const raw = localStorage.getItem(HOLIDAY_STORAGE_KEY);
    if (!raw) return getDefaultBdHolidays(new Date().getFullYear());
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return getDefaultBdHolidays(new Date().getFullYear());
    return parsed
      .filter(
        (item): item is HolidayItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as HolidayItem).date === 'string' &&
          typeof (item as HolidayItem).label === 'string'
      )
      .slice(0, 120);
  } catch {
    return getDefaultBdHolidays(new Date().getFullYear());
  }
}

export function saveHolidays(list: HolidayItem[]): void {
  try {
    localStorage.setItem(HOLIDAY_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota failures
  }
}

export function resolveTraineeDayMark(
  refNo: string,
  iso: string,
  batchLogs: AttendanceSessionRecord[]
): 'P' | 'A' | 'L' | '' {
  const session = batchLogs.find((s) => s.date === iso);
  if (!session) return '';
  const target = refNo.trim().toUpperCase();
  if (session.entries && session.entries.length > 0) {
    const found = session.entries.find((e) => e.ref.trim().toUpperCase() === target);
    if (found) {
      if (found.status === 'উপস্থিত') return 'P';
      if (found.status === 'বিলম্ব') return 'L';
      return 'A';
    }
  }
  if (session.presentRefs?.some((r) => r.trim().toUpperCase() === target)) return 'P';
  if (session.lateRefs?.some((r) => r.trim().toUpperCase() === target)) return 'L';
  if (session.absentRefs?.some((r) => r.trim().toUpperCase() === target)) return 'A';
  return '';
}

export function resolveStaffDayMark(
  staffId: string,
  iso: string,
  records: StaffAttendanceRecord[]
): 'P' | 'A' | 'L' | 'CL' | '' {
  const rec = records.find((r) => r.staffId === staffId && r.date === iso);
  if (!rec) return '';
  if (rec.status === 'উপস্থিত') return 'P';
  if (rec.status === 'বিলম্ব') return 'L';
  if (rec.status === 'ছুটি') return 'CL';
  return 'A';
}

export function downloadUtf8Csv(filename: string, headers: string[], rows: unknown[][]): void {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
