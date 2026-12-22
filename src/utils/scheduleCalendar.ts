import type { ClassRoutineItem } from '../types';

export const WORK_DAYS_BN = [
  'শনিবার',
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
] as const;

export const ALL_DAYS_BN = [
  'শনিবার',
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
] as const;

export const JS_DAY_TO_BN: Record<number, string> = {
  0: 'রবিবার',
  1: 'সোমবার',
  2: 'মঙ্গলবার',
  3: 'বুধবার',
  4: 'বৃহস্পতিবার',
  5: 'শুক্রবার',
  6: 'শনিবার',
};

export const MONTH_NAMES_BN = [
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

export interface ShiftSlotPreset {
  id: string;
  label: string;
  defaultStart: string;
  defaultEnd: string;
  rangeLabel: string;
  badgeClass: string;
  borderClass: string;
}

export const SHIFT_PRESETS: ShiftSlotPreset[] = [
  {
    id: 'সকাল',
    label: 'সকাল শিফট',
    defaultStart: '09:00',
    defaultEnd: '12:00',
    rangeLabel: '০৮:০০ – ১২:৩০',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    borderClass: 'border-l-emerald-700',
  },
  {
    id: 'দুপুর',
    label: 'দুপুর শিফট',
    defaultStart: '12:30',
    defaultEnd: '15:00',
    rangeLabel: '১২:৩০ – ১৫:০০',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    borderClass: 'border-l-amber-600',
  },
  {
    id: 'বিকাল',
    label: 'বিকাল শিফট',
    defaultStart: '14:30',
    defaultEnd: '17:30',
    rangeLabel: '১৫:০০ – ১৭:৩০',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    borderClass: 'border-l-sky-700',
  },
  {
    id: 'সন্ধ্যা',
    label: 'সন্ধ্যা শিফট',
    defaultStart: '17:30',
    defaultEnd: '20:30',
    rangeLabel: '১৭:৩০ – ২০:৩০',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    borderClass: 'border-l-indigo-700',
  },
];

export const DEFAULT_SHIFT_NAMES = ['সকাল', 'দুপুর', 'বিকাল', 'সন্ধ্যা'];

export function toBnDigits(input: string | number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(input).replace(/[0-9]/g, (d) => digits[Number(d)]);
}

export function normalizeShiftKey(rawShift?: string): string {
  const s = String(rawShift || '').trim();
  if (!s) return 'সকাল';
  if (s.includes('সন্ধ্যা') || /evening/i.test(s)) return 'সন্ধ্যা';
  if (s.includes('বিকাল') || s.includes('বিকেল') || /afternoon/i.test(s)) return 'বিকাল';
  if (s.includes('দুপুর') || /noon|mid/i.test(s)) return 'দুপুর';
  if (s.includes('সকাল') || /morning/i.test(s)) return 'সকাল';
  return s;
}

export function getShiftStyle(rawShift?: string): {
  badgeClass: string;
  borderClass: string;
} {
  const key = normalizeShiftKey(rawShift);
  const found = SHIFT_PRESETS.find((p) => p.id === key);
  if (found) {
    return { badgeClass: found.badgeClass, borderClass: found.borderClass };
  }
  return {
    badgeClass: 'bg-stone-100 text-stone-800 border-stone-200',
    borderClass: 'border-l-[var(--green-900)]',
  };
}

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

export function inferShiftFromTime(startTime?: string): string {
  const mins = parseTimeToMinutes(startTime);
  if (mins === null) return 'সকাল';
  if (mins < 12 * 60 + 15) return 'সকাল';
  if (mins < 14 * 60 + 30) return 'দুপুর';
  if (mins < 17 * 60 + 15) return 'বিকাল';
  return 'সন্ধ্যা';
}

export function timesOverlap(
  aStart?: string,
  aEnd?: string,
  bStart?: string,
  bEnd?: string
): boolean {
  const s1 = parseTimeToMinutes(aStart);
  const s2 = parseTimeToMinutes(bStart);
  if (s1 === null || s2 === null) return false;
  const e1 = parseTimeToMinutes(aEnd) ?? s1 + 60;
  const e2 = parseTimeToMinutes(bEnd) ?? s2 + 60;
  const end1 = e1 > s1 ? e1 : s1 + 60;
  const end2 = e2 > s2 ? e2 : s2 + 60;
  return s1 < end2 && s2 < end1;
}

export interface ScheduleConflict {
  id: string;
  dayOfWeek: string;
  kind: 'room' | 'instructor' | 'batch';
  reasonBn: string;
  first: ClassRoutineItem;
  second: ClassRoutineItem;
}

export function detectScheduleConflicts(routines: ClassRoutineItem[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < routines.length; i++) {
    const a = routines[i];
    for (let j = i + 1; j < routines.length; j++) {
      const b = routines[j];
      if (a.dayOfWeek !== b.dayOfWeek) continue;
      if (!timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;

      const roomA = (a.room || '').trim().toLowerCase();
      const roomB = (b.room || '').trim().toLowerCase();
      if (roomA && roomB && roomA === roomB) {
        conflicts.push({
          id: `${a.id}-${b.id}-room`,
          dayOfWeek: a.dayOfWeek,
          kind: 'room',
          reasonBn: `একই রুম/ওয়ার্কশপ "${a.room}"`,
          first: a,
          second: b,
        });
      }

      const instA = (a.instructorName || '').trim().toLowerCase();
      const instB = (b.instructorName || '').trim().toLowerCase();
      if (instA && instB && instA === instB) {
        conflicts.push({
          id: `${a.id}-${b.id}-inst`,
          dayOfWeek: a.dayOfWeek,
          kind: 'instructor',
          reasonBn: `একই প্রশিক্ষক "${a.instructorName}"`,
          first: a,
          second: b,
        });
      }

      const batchKeyA = `${a.courseId}::${(a.batchId || a.batchTitle || '').trim().toLowerCase()}::${normalizeShiftKey(a.shift)}`;
      const batchKeyB = `${b.courseId}::${(b.batchId || b.batchTitle || '').trim().toLowerCase()}::${normalizeShiftKey(b.shift)}`;
      if (batchKeyA === batchKeyB) {
        conflicts.push({
          id: `${a.id}-${b.id}-batch`,
          dayOfWeek: a.dayOfWeek,
          kind: 'batch',
          reasonBn: `একই ব্যাচ ও শিফট (${a.batchTitle} · ${normalizeShiftKey(a.shift)})`,
          first: a,
          second: b,
        });
      }
    }
  }
  return conflicts;
}

export function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeDateIso(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmy) {
    return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getLocalIsoDate(parsed);
  }
  return '';
}

export interface CalendarDayCell {
  iso: string;
  date: Date;
  dayNum: number;
  dayNameBn: string;
  inMonth: boolean;
  isToday: boolean;
  isFriday: boolean;
}

/**
 * Generates a 6-week (42-cell) or 5-week (35-cell) calendar grid starting Saturday (BD week).
 */
export function buildMonthGrid(year: number, monthIndex: number): CalendarDayCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Saturday=0, Sunday=1, ..., Friday=6
  const startOffset = (firstOfMonth.getDay() + 1) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const todayIso = getLocalIsoDate(new Date());

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, monthIndex, 1 - startOffset + i);
    const iso = getLocalIsoDate(d);
    const jsDay = d.getDay();
    cells.push({
      iso,
      date: d,
      dayNum: d.getDate(),
      dayNameBn: JS_DAY_TO_BN[jsDay] || 'রবিবার',
      inMonth: d.getMonth() === monthIndex,
      isToday: iso === todayIso,
      isFriday: jsDay === 5,
    });
  }
  return cells;
}

export function sortRoutinesByTime(list: ClassRoutineItem[]): ClassRoutineItem[] {
  return list.slice().sort((a, b) => {
    const ta = parseTimeToMinutes(a.startTime) ?? 0;
    const tb = parseTimeToMinutes(b.startTime) ?? 0;
    if (ta !== tb) return ta - tb;
    return a.subject.localeCompare(b.subject, 'bn');
  });
}

export function downloadScheduleCsv(filename: string, routines: ClassRoutineItem[]): void {
  const headers = [
    'বার',
    'শিফট',
    'শুরু',
    'শেষ',
    'কোর্স',
    'ব্যাচ',
    'বিষয় / মডিউল',
    'রুম / ওয়ার্কশপ',
    'প্রশিক্ষক',
    'নোট',
  ];
  const rows = routines.map((r) => [
    r.dayOfWeek,
    r.shift,
    r.startTime,
    r.endTime,
    r.courseName,
    r.batchTitle,
    r.subject,
    r.room || '',
    r.instructorName || '',
    r.notes || '',
  ]);
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join('\n');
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
