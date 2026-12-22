import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CornerDownLeft, Search, Type, X } from 'lucide-react';
import type { AdmissionBatch, CourseItem, JobPosting, NoticeItem } from '../types';
import { EASE_SMOOTH } from './MotionPrimitives';

export const OPEN_COMMAND_PALETTE_EVENT = 'fenchuganjttc:open-palette';
const FONT_PREF_KEY = 'fenchuganjttc_font_scale_v1';

export function openPortalCommandPalette() {
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
}

interface PaletteEntry {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  path: string;
  icon: string;
  keywords?: string;
}

interface PortalCommandPaletteProps {
  onNavigate: (path: string) => void;
}

const STATIC_ACTIONS: PaletteEntry[] = [
  { id: 'pg-home', group: 'পোর্টাল পেজ', title: 'হোম পেজ', subtitle: 'মূল ড্যাশবোর্ড, কোর্স ও নোটিশ', path: '/', icon: 'bi-house-door-fill', keywords: 'home main' },
  { id: 'pg-apply', group: 'পোর্টাল পেজ', title: 'অনলাইন ভর্তি আবেদন', subtitle: 'নতুন কোর্সে অনলাইনে আবেদন করুন', path: '/apply', icon: 'bi-pencil-square', keywords: 'admission apply form' },
  { id: 'pg-profile', group: 'পোর্টাল পেজ', title: 'স্টুডেন্ট প্রোফাইল ও মেইল', subtitle: 'নিজের আবেদন, পেমেন্ট ও ইনবক্স', path: '/profile', icon: 'bi-person-circle', keywords: 'student login mail' },
  { id: 'pg-results', group: 'পোর্টাল পেজ', title: 'ফলাফল ও মেধাতালিকা বোর্ড', subtitle: 'ভর্তি পরীক্ষার ফল, ট্রান্সক্রিপ্ট ও সনদ', path: '/results', icon: 'bi-trophy-fill', keywords: 'result merit transcript' },
  { id: 'pg-trainees', group: 'পোর্টাল পেজ', title: 'প্রশিক্ষণার্থী তালিকা', subtitle: 'নির্বাচিত ও চাকরি-প্রস্তুত প্রশিক্ষণার্থী', path: '/trainees', icon: 'bi-people-fill', keywords: 'trainees alumni' },
  { id: 'pg-jobs', group: 'পোর্টাল পেজ', title: 'জব সেবা ও নিয়োগ পোর্টাল', subtitle: 'দেশি-বিদেশি চাকরির বিজ্ঞপ্তি ও আবেদন', path: '/jobs', icon: 'bi-briefcase-fill', keywords: 'job circular career' },
  { id: 'pg-verify', group: 'পোর্টাল পেজ', title: 'সনদ ও রসিদ যাচাই', subtitle: 'QR বা সিরিয়াল দিয়ে তাৎক্ষণিক যাচাই', path: '/support?tab=verify', icon: 'bi-patch-check-fill', keywords: 'verify certificate receipt' },
  { id: 'pg-faculty', group: 'পোর্টাল পেজ', title: 'প্রশিক্ষক ও কর্মকর্তা ডিরেক্টরি', subtitle: 'অধ্যক্ষ, ইনস্ট্রাক্টর ও স্টাফ তালিকা', path: '/support?tab=faculty', icon: 'bi-person-lines-fill', keywords: 'faculty teachers staff' },
  { id: 'pg-ticket', group: 'পোর্টাল পেজ', title: 'হেল্পডেস্ক ও সাপোর্ট টিকেট', subtitle: 'সমস্যা বা জিজ্ঞাসা পাঠান', path: '/support?tab=ticket', icon: 'bi-headset', keywords: 'help support ticket' },
  { id: 'pg-trainer', group: 'পোর্টাল পেজ', title: 'প্রশিক্ষক পোর্টাল', subtitle: 'হাজিরা ও নম্বর ব্যবস্থাপনা', path: '/trainer', icon: 'bi-easel2-fill', keywords: 'trainer login attendance' },
  { id: 'pg-admin', group: 'পোর্টাল পেজ', title: 'অ্যাডমিন প্যানেল', subtitle: 'প্রতিষ্ঠান, ব্যাচ, কোর্স ও রিপোর্ট কন্ট্রোল', path: '/admin', icon: 'bi-shield-lock-fill', keywords: 'admin panel dashboard' },
  { id: 'pg-dev', group: 'পোর্টাল পেজ', title: 'ডেভেলপার সম্পর্কে (Tamim)', subtitle: 'সিভি, দক্ষতা, QR ও যোগাযোগের তথ্য', path: '/developer', icon: 'bi-code-slash', keywords: 'developer about tamim cv' },
];

type FontScale = 'sm' | 'md' | 'lg';
const FONT_SCALES: Record<FontScale, { label: string; px: string }> = {
  sm: { label: 'A-', px: '14px' },
  md: { label: 'A', px: '16px' },
  lg: { label: 'A+', px: '17.5px' },
};

export function PortalCommandPalette({ onNavigate }: PortalCommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [fontScale, setFontScale] = useState<FontScale>(() => {
    try {
      const saved = window.localStorage.getItem(FONT_PREF_KEY) as FontScale | null;
      return saved && saved in FONT_SCALES ? saved : 'md';
    } catch {
      return 'md';
    }
  });
  const [summaryData, setSummaryData] = useState<{
    courses: CourseItem[];
    batches: AdmissionBatch[];
    notices: NoticeItem[];
    jobs: JobPosting[];
  } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (fontScale === 'md') {
      document.documentElement.style.removeProperty('font-size');
    } else {
      document.documentElement.style.fontSize = FONT_SCALES[fontScale].px;
    }
    try {
      window.localStorage.setItem(FONT_PREF_KEY, fontScale);
    } catch {
      // ignore storage errors
    }
  }, [fontScale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    window.setTimeout(() => inputRef.current?.focus(), 40);
    if (!summaryData) {
      fetch('/api/portal-summary')
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            json: {
              courses?: CourseItem[];
              batches?: AdmissionBatch[];
              notices?: NoticeItem[];
              jobs?: JobPosting[];
            } | null
          ) => {
            if (!json) return;
            setSummaryData({
              courses: json.courses || [],
              batches: json.batches || [],
              notices: json.notices || [],
              jobs: json.jobs || [],
            });
          }
        )
        .catch(() => {});
    }
  }, [open, summaryData]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [...STATIC_ACTIONS];
    if (summaryData) {
      summaryData.courses.forEach((c) => {
        list.push({
          id: `course-${c.id}`,
          group: 'চলমান কোর্স ও ট্রেড',
          title: c.titleBn,
          subtitle: `${c.codePrefix} · ${c.duration} · আসন ${c.seats}`,
          path: `/apply?course=${encodeURIComponent(c.id)}`,
          icon: 'bi-mortarboard-fill',
          keywords: `${c.titleEn} ${c.codePrefix}`,
        });
      });
      summaryData.batches
        .filter((b) => b.status === 'ভর্তি খোলা')
        .slice(0, 12)
        .forEach((b) => {
          list.push({
            id: `batch-${b.id}`,
            group: 'ভর্তি খোলা ব্যাচ',
            title: `${b.title} (${b.batchCode})`,
            subtitle: `${b.courseName} · শেষ তারিখ: ${b.applicationDeadline}`,
            path: `/apply?course=${encodeURIComponent(b.courseId)}&batch=${encodeURIComponent(b.id)}`,
            icon: 'bi-calendar-check-fill',
            keywords: `${b.batchCode} ${b.courseName}`,
          });
        });
      summaryData.jobs.slice(0, 10).forEach((j) => {
        list.push({
          id: `job-${j.id}`,
          group: 'চাকরির বিজ্ঞপ্তি',
          title: j.title,
          subtitle: `${j.company} · ${j.location}`,
          path: `/jobs?job=${encodeURIComponent(j.id)}`,
          icon: 'bi-building-check',
          keywords: `${j.company} ${j.location}`,
        });
      });
      summaryData.notices.slice(0, 6).forEach((n) => {
        list.push({
          id: `notice-${n.id}`,
          group: 'জরুরি নোটিশ',
          title: n.text.slice(0, 72) + (n.text.length > 72 ? '...' : ''),
          subtitle: n.createdAt ? `প্রকাশিত: ${n.createdAt}` : 'নোটিশ বোর্ড',
          path: '/',
          icon: 'bi-megaphone-fill',
        });
      });
    }
    return list;
  }, [summaryData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    return entries
      .filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.subtitle.toLowerCase().includes(q) ||
          e.group.toLowerCase().includes(q) ||
          (e.keywords || '').toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [entries, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  function selectEntry(entry: PaletteEntry) {
    setOpen(false);
    onNavigate(entry.path);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      selectEntry(filtered[activeIdx]);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-start justify-center p-3 sm:pt-20 no-print"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -12 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white border border-[var(--line)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
            role="dialog"
            aria-modal="true"
            aria-label="দ্রুত অনুসন্ধান ও নেভিগেশন"
          >
            {/* Search Header */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--line)] bg-[#fafbf9]">
              <Search className="w-4.5 h-4.5 text-[var(--green-700)] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="কোর্স, ব্যাচ, ফলাফল, জব বা পেজ খুঁজুন..."
                className="flex-1 bg-transparent border-0 outline-none text-sm font-semibold text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-lg border border-[var(--line)] bg-white grid place-items-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Results List */}
            <div className="overflow-y-auto flex-1 p-2 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--muted)]">
                  &ldquo;{query}&rdquo; এর সাথে মিলে এমন কিছু পাওয়া যায়নি।
                </div>
              ) : (
                filtered.map((entry, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => selectEntry(entry)}
                      className={`w-full text-left flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border-0 cursor-pointer transition-colors ${
                        isActive ? 'bg-[var(--green-50)] text-[var(--green-900)]' : 'bg-transparent text-[var(--ink)] hover:bg-[#fafbf9]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-[var(--green-900)] text-white'
                              : 'bg-[#f1f5f3] text-[var(--green-900)]'
                          }`}
                        >
                          <i className={`bi ${entry.icon} text-sm`} aria-hidden="true"></i>
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold truncate">{entry.title}</p>
                          <p className="text-[11px] text-[var(--muted)] truncate">
                            {entry.group} · {entry.subtitle}
                          </p>
                        </div>
                      </div>
                      {isActive ? (
                        <CornerDownLeft className="w-4 h-4 shrink-0 text-[var(--green-700)]" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]/50" aria-hidden="true" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer with Font Size Accessibility Control */}
            <div className="px-4 py-2.5 border-t border-[var(--line)] bg-[#fafbf9] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
              <div className="flex items-center gap-2">
                <Type className="w-3.5 h-3.5 text-[var(--green-700)]" aria-hidden="true" />
                <span className="font-semibold">ফন্ট সাইজ:</span>
                <div className="inline-flex bg-white border border-[var(--line)] rounded-lg p-0.5 gap-0.5">
                  {(['sm', 'md', 'lg'] as FontScale[]).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setFontScale(sc)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold border-0 cursor-pointer ${
                        fontScale === sc ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
                      }`}
                    >
                      {FONT_SCALES[sc].label}
                    </button>
                  ))}
                </div>
              </div>
              <span className="hidden sm:inline">↑↓ নির্বাচন · Enter খুলুন · Esc বন্ধ</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
