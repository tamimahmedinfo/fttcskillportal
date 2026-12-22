import type { AttendanceSessionRecord } from '../types';
import { toEnglishDigits } from './bengaliText';

export type AttendanceDateColumnMode = 'range' | 'custom' | 'sessions' | 'numbered';

export interface AttendanceDateColumn {
  key: string;
  isoDate?: string;
  label: string;
  subLabel?: string;
  sessionIndex?: number;
}

const BN_WEEKDAYS_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseIsoDateLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

function formatDateLocalIso(dt: Date): string {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function formatShortDateHeader(iso: string): { label: string; subLabel: string } {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return { label: iso, subLabel: '' };
  return {
    label: `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}`,
    subLabel: BN_WEEKDAYS_SHORT[dt.getDay()] || '',
  };
}

export function parseCustomDateToken(token: string): AttendanceDateColumn | null {
  const cleaned = toEnglishDigits(token).trim();
  if (!cleaned) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(cleaned);
  if (ymd) {
    const iso = `${ymd[1]}-${pad2(Number(ymd[2]))}-${pad2(Number(ymd[3]))}`;
    const dt = parseIsoDateLocal(iso);
    if (dt) {
      const { label, subLabel } = formatShortDateHeader(iso);
      return { key: `iso-${iso}`, isoDate: iso, label, subLabel };
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(cleaned);
  if (dmy) {
    const iso = `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
    const dt = parseIsoDateLocal(iso);
    if (dt) {
      const { label, subLabel } = formatShortDateHeader(iso);
      return { key: `iso-${iso}`, isoDate: iso, label, subLabel };
    }
  }

  // Short label such as DD/MM or custom text
  return {
    key: `lbl-${cleaned}`,
    label: cleaned,
    subLabel: '',
  };
}

export function clampAttendanceDayCount(raw: string | number, fallback = 15): number {
  const normalized = toEnglishDigits(String(raw ?? '')).replace(/[^0-9]/g, '');
  if (!normalized) return fallback;
  const num = Number(normalized);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(31, Math.round(num)));
}

export interface BuildDateColumnsOptions {
  mode: AttendanceDateColumnMode;
  startDate: string;
  dayCount: number;
  skipFriday: boolean;
  skipSaturday: boolean;
  customDates: string[];
  recordedSessions: AttendanceSessionRecord[];
}

export function buildAttendanceDateColumns(opts: BuildDateColumnsOptions): AttendanceDateColumn[] {
  const safeCount = Math.max(1, Math.min(31, Math.round(opts.dayCount || 15)));

  if (opts.mode === 'sessions') {
    const sorted = [...opts.recordedSessions].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.slice(-31).map((s, idx) => {
      const { label, subLabel } = formatShortDateHeader(s.date);
      return {
        key: `sess-${s.date}-${idx}`,
        isoDate: s.date,
        label,
        subLabel,
        sessionIndex: idx,
      };
    });
  }

  if (opts.mode === 'custom') {
    const out: AttendanceDateColumn[] = [];
    const seen = new Set<string>();
    opts.customDates.forEach((raw, idx) => {
      const parsed = parseCustomDateToken(raw);
      if (!parsed) return;
      const dedupeKey = parsed.isoDate || parsed.label;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      out.push({ ...parsed, key: `${parsed.key}-${idx}` });
    });
    return out.slice(0, 31);
  }

  if (opts.mode === 'range') {
    const start = parseIsoDateLocal(opts.startDate) || new Date();
    const skipDays = new Set<number>();
    if (opts.skipFriday) skipDays.add(5);
    if (opts.skipSaturday) skipDays.add(6);

    const cols: AttendanceDateColumn[] = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    let guard = 0;
    while (cols.length < safeCount && guard < 120) {
      guard += 1;
      if (!skipDays.has(cursor.getDay())) {
        const iso = formatDateLocalIso(cursor);
        const { label, subLabel } = formatShortDateHeader(iso);
        cols.push({
          key: `rng-${iso}`,
          isoDate: iso,
          label,
          subLabel,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return cols;
  }

  // 'numbered' mode
  return Array.from({ length: safeCount }, (_, idx) => ({
    key: `num-${idx + 1}`,
    label: String(idx + 1),
    subLabel: '',
    sessionIndex: idx,
  }));
}

export function resolveSessionForColumn(
  col: AttendanceDateColumn,
  sessions: AttendanceSessionRecord[],
  mode: AttendanceDateColumnMode
): AttendanceSessionRecord | undefined {
  if (col.isoDate) {
    return sessions.find((s) => s.date === col.isoDate);
  }
  if (mode === 'numbered' && typeof col.sessionIndex === 'number') {
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
    return sorted[col.sessionIndex];
  }
  return undefined;
}
