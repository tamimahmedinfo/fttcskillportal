import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calculator,
  CheckSquare,
  Clock,
  GitCompareArrows,
  Printer,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { AdmissionBatch, CourseItem } from '../types';
import { formatFeeLabelBn, resolveEntityFee, resolveEntityShifts } from '../utils/batchConfig';
import { EASE_SMOOTH, RevealSection } from './MotionPrimitives';

interface PortalSmartToolsHubProps {
  courses: CourseItem[];
  batches: AdmissionBatch[];
  onNavigate: (path: string) => void;
}

type ToolTab = 'compare' | 'countdown' | 'checklist' | 'fee';

const CHECKLIST_STORAGE_KEY = 'fenchuganjttc_doc_checklist_v1';

const ADMISSION_CHECKLIST_ITEMS = [
  { id: 'nid', label: 'জাতীয় পরিচয়পত্র (NID) বা অনলাইন জন্ম নিবন্ধন সনদ', note: 'সঠিক নম্বর ও জন্মতারিখ যাচাই করুন' },
  { id: 'edu', label: 'সর্বশেষ শিক্ষাগত যোগ্যতার সনদ / মার্কশিট', note: 'SSC / অষ্টম শ্রেণি / সমমান' },
  { id: 'photo', label: 'সদ্য তোলা পাসপোর্ট সাইজের রঙিন ছবি', note: 'পরিষ্কার ব্যাকগ্রাউন্ড (JPG/PNG)' },
  { id: 'sig', label: 'আবেদনকারীর স্পষ্ট স্বাক্ষরের ছবি', note: 'সাদা কাগজে কালো কালিতে' },
  { id: 'mobile', label: 'সক্রিয় মোবাইল নম্বর (রোল ও SMS এর জন্য)', note: 'নিজের বা অভিভাবকের চালু নম্বর' },
  { id: 'mfs', label: 'bKash / Nagad / Rocket (যদি কোর্সে ফি থাকে)', note: 'সরকারি ফ্রি কোর্সে প্রয়োজন নেই' },
];

function computeRemaining(deadlineIso: string, nowMs: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(deadlineIso.trim());
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59).getTime();
  const diff = target - nowMs;
  if (diff <= 0) return { expired: true, days: 0, hours: 0, mins: 0, secs: 0 };
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return { expired: false, days, hours, mins, secs };
}

export function PortalSmartToolsHub({ courses, batches, onNavigate }: PortalSmartToolsHubProps) {
  const [tab, setTab] = useState<ToolTab>('countdown');
  const [compareIds, setCompareIds] = useState<string[]>(() => courses.slice(0, 2).map((c) => c.id));
  const [selectedFeeIds, setSelectedFeeIds] = useState<string[]>(() =>
    courses.slice(0, 1).map((c) => c.id)
  );
  const [includeExtras, setIncludeExtras] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (courses.length > 0 && compareIds.length === 0) {
      setCompareIds(courses.slice(0, Math.min(2, courses.length)).map((c) => c.id));
    }
    if (courses.length > 0 && selectedFeeIds.length === 0) {
      setSelectedFeeIds([courses[0].id]);
    }
  }, [courses, compareIds.length, selectedFeeIds.length]);

  useEffect(() => {
    if (tab !== 'countdown') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // ignore storage errors
    }
  }, [checkedIds]);

  const activeCompareCourses = useMemo(
    () => courses.filter((c) => compareIds.includes(c.id)).slice(0, 3),
    [courses, compareIds]
  );

  const openBatchesWithTimer = useMemo(
    () =>
      batches
        .filter((b) => b.status === 'ভর্তি খোলা' && b.applicationDeadline)
        .sort((a, b) => a.applicationDeadline.localeCompare(b.applicationDeadline))
        .slice(0, 6),
    [batches]
  );

  const feeEstimate = useMemo(() => {
    const selected = courses.filter((c) => selectedFeeIds.includes(c.id));
    const totalCourseFee = selected.reduce((sum, c) => sum + Math.max(0, c.admissionFee ?? 0), 0);
    const extrasCost = includeExtras ? selected.length * 60 : 0; // photo/print rough estimate
    return {
      selected,
      totalCourseFee,
      extrasCost,
      grandTotal: totalCourseFee + extrasCost,
    };
  }, [courses, selectedFeeIds, includeExtras]);

  const checklistPct = Math.round((checkedIds.length / ADMISSION_CHECKLIST_ITEMS.length) * 100);

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  function toggleFeeCourse(id: string) {
    setSelectedFeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleCheck(id: string) {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const tabs: Array<{ id: ToolTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'compare', label: 'কোর্স তুলনা', icon: GitCompareArrows },
    { id: 'countdown', label: `ব্যাচ কাউন্টডাউন (${openBatchesWithTimer.length})`, icon: Clock },
    { id: 'checklist', label: `কাগজপত্র চেকলিস্ট (${checklistPct}%)`, icon: CheckSquare },
    { id: 'fee', label: 'ফি ক্যালকুলেটর', icon: Calculator },
  ];

  return (
    <RevealSection id="portalToolsHub">
      <section className="card-box space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="card-heading mb-0">স্মার্ট পোর্টাল টুলস ও শিক্ষার্থী হেল্পার</h2>
            <p className="card-sub mb-0">
              ভর্তির আগে কোর্স তুলনা করুন, ব্যাচের শেষ সময় দেখুন, কাগজপত্র প্রস্তুত করুন ও ফি হিসাব করুন
            </p>
          </div>
          <div className="inline-flex flex-wrap bg-[#eef1ec] p-1 rounded-xl gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    active ? 'text-white' : 'text-[var(--ink)] bg-transparent'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="smart-tools-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[var(--green-900)]"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
          >
            {/* 1. Side-by-Side Course Comparator */}
            {tab === 'compare' && (
              <div className="space-y-4">
                {courses.length === 0 ? (
                  <p className="text-xs text-[var(--muted)] py-6 text-center">
                    তুলনা করার মতো কোর্স এখনো লোড হয়নি।
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--muted)] mr-1">
                        সর্বোচ্চ ৩টি কোর্স বাছাই করুন:
                      </span>
                      {courses.map((c) => {
                        const selected = compareIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleCompare(c.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                                : 'bg-white border-[var(--line)] text-[var(--ink)] hover:border-[var(--green-700)]'
                            }`}
                          >
                            {c.titleBn}
                          </button>
                        );
                      })}
                    </div>

                    <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[540px]">
                        <thead>
                          <tr className="bg-[#f4f7f5] border-b border-[var(--line)]">
                            <th className="p-3 text-[var(--muted)] font-bold w-36">বৈশিষ্ট্য</th>
                            {activeCompareCourses.map((c) => (
                              <th key={c.id} className="p-3 font-extrabold text-[var(--green-900)]">
                                {c.titleBn}
                                <span className="block text-[11px] font-semibold text-[var(--muted)]">
                                  কোড: {c.codePrefix}
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef1ec]">
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">মেয়াদ</td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3 font-semibold">{c.duration}</td>
                            ))}
                          </tr>
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">আবেদন ফি</td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3 font-extrabold text-[var(--green-900)] tabular-nums">
                                {formatFeeLabelBn(resolveEntityFee(undefined, c))}
                              </td>
                            ))}
                          </tr>
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">আসন সংখ্যা</td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3 tabular-nums font-semibold">{c.seats} জন</td>
                            ))}
                          </tr>
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">বয়স সীমা</td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3 tabular-nums">{c.minAge} – {c.maxAge} বছর</td>
                            ))}
                          </tr>
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">শিফট সংখ্যা</td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3">
                                {resolveEntityShifts(undefined, c).length}টি শিফট
                              </td>
                            ))}
                          </tr>
                          <tr>
                            <td className="p-3 font-bold text-[var(--muted)]">খোলা ব্যাচ</td>
                            {activeCompareCourses.map((c) => {
                              const openCount = batches.filter(
                                (b) => b.courseId === c.id && b.status === 'ভর্তি খোলা'
                              ).length;
                              return (
                                <td key={c.id} className="p-3 font-bold text-[var(--ok)] tabular-nums">
                                  {openCount > 0 ? `${openCount}টি চালু` : 'শীঘ্রই'}
                                </td>
                              );
                            })}
                          </tr>
                          <tr>
                            <td className="p-3"></td>
                            {activeCompareCourses.map((c) => (
                              <td key={c.id} className="p-3">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/apply?course=${encodeURIComponent(c.id)}`)}
                                  className="px-3.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:opacity-95"
                                >
                                  আবেদন করুন →
                                </button>
                              </td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 2. Live Batch Deadline Countdown */}
            {tab === 'countdown' && (
              openBatchesWithTimer.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-6 text-center">
                  বর্তমানে চলমান কোনো ভর্তির ডেডলাইন পাওয়া যায়নি।
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {openBatchesWithTimer.map((batch) => {
                    const rem = computeRemaining(batch.applicationDeadline, nowMs);
                    const courseObj = courses.find((c) => c.id === batch.courseId);
                    const fee = resolveEntityFee(batch, courseObj);
                    return (
                      <div
                        key={batch.id}
                        className="rounded-xl border border-[var(--line)] bg-[#fafbf9] p-4 flex flex-col justify-between gap-3 hover:border-[var(--green-700)] transition-colors"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] text-[10.5px] font-bold">
                              {batch.batchCode}
                            </span>
                            <span className="text-[11px] font-bold text-[var(--green-700)] tabular-nums">
                              {formatFeeLabelBn(fee)}
                            </span>
                          </div>
                          <h3 className="text-sm font-extrabold text-[var(--ink)] mt-2">
                            {batch.courseName}
                          </h3>
                          <p className="text-xs text-[var(--muted)]">{batch.title}</p>
                        </div>

                        {rem && !rem.expired ? (
                          <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                            {[
                              { v: rem.days, l: 'দিন' },
                              { v: rem.hours, l: 'ঘণ্টা' },
                              { v: rem.mins, l: 'মিনিট' },
                              { v: rem.secs, l: 'সেকেন্ড' },
                            ].map((box) => (
                              <div
                                key={box.l}
                                className="rounded-lg bg-white border border-[var(--line)] py-1.5"
                              >
                                <p className="text-sm font-extrabold text-[var(--green-900)]">
                                  {String(box.v).padStart(2, '0')}
                                </p>
                                <p className="text-[9.5px] text-[var(--muted)]">{box.l}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-lg bg-[var(--bad-bg)] border border-[#f4c3bd] py-2 text-center text-xs font-bold text-[var(--bad)]">
                            আবেদনের সময় শেষ হয়েছে
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-xs">
                          <span className="text-[var(--muted)] tabular-nums">
                            শেষ: {batch.applicationDeadline}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(
                                `/apply?course=${encodeURIComponent(batch.courseId)}&batch=${encodeURIComponent(batch.id)}`
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                          >
                            ভর্তি হোন →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* 3. Interactive Document Readiness Checklist */}
            {tab === 'checklist' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[var(--ink)]">
                      প্রস্তুতির অগ্রগতি: {checkedIds.length} / {ADMISSION_CHECKLIST_ITEMS.length} সম্পন্ন
                    </span>
                    <span className="text-[var(--green-900)] tabular-nums">{checklistPct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#e6eeea] overflow-hidden">
                    <motion.div
                      animate={{ width: `${checklistPct}%` }}
                      transition={{ duration: 0.35, ease: EASE_SMOOTH }}
                      className="h-full rounded-full bg-gradient-to-r from-[var(--green-900)] to-[#10b981]"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {ADMISSION_CHECKLIST_ITEMS.map((item) => {
                    const checked = checkedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheck(item.id)}
                        className={`text-left rounded-xl border p-3.5 flex items-start gap-3 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[var(--green-700)] bg-[var(--green-50)]/70'
                            : 'border-[var(--line)] bg-white hover:border-[var(--green-700)]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4.5 h-4.5 text-[var(--green-900)] shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Square className="w-4.5 h-4.5 text-[var(--muted)] shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <div>
                          <p
                            className={`text-xs sm:text-sm font-bold ${
                              checked ? 'line-through text-[var(--green-900)]/80' : 'text-[var(--ink)]'
                            }`}
                          >
                            {item.label}
                          </p>
                          <p className="text-[11px] text-[var(--muted)] mt-0.5">{item.note}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] no-print">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer hover:bg-[var(--green-50)]"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>প্রিন্ট করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckedIds([])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>রিসেট</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/apply')}
                    className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                  >
                    {checklistPct === 100 ? 'সব প্রস্তুত! আবেদন করুন →' : 'এখনই আবেদন করুন →'}
                  </button>
                </div>
              </div>
            )}

            {/* 4. Interactive Fee Calculator */}
            {tab === 'fee' && (
              <div className="grid lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 space-y-2.5">
                  <p className="text-xs font-bold text-[var(--muted)]">
                    যে কোর্স(গুলো)তে আবেদন করতে চান নির্বাচন করুন:
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {courses.map((c) => {
                      const active = selectedFeeIds.includes(c.id);
                      const fee = resolveEntityFee(undefined, c);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleFeeCourse(c.id)}
                          className={`text-left rounded-xl border px-3.5 py-2.5 cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'border-[var(--green-900)] bg-[var(--green-50)]'
                              : 'border-[var(--line)] bg-white hover:border-[var(--green-700)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--ink)] truncate">{c.titleBn}</p>
                            <p className="text-[10.5px] text-[var(--muted)]">{c.duration}</p>
                          </div>
                          <span className="text-xs font-extrabold text-[var(--green-900)] shrink-0 tabular-nums">
                            {formatFeeLabelBn(fee)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--ink)] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeExtras}
                      onChange={(e) => setIncludeExtras(e.target.checked)}
                    />
                    <span>ছবি, প্রিন্ট ও ফটোকপির আনুমানিক খরচ (প্রতি কোর্স ৳৬০) যোগ করুন</span>
                  </label>
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-[#c5dfd2] bg-[#f4faf7] p-4 space-y-3">
                  <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                    আনুমানিক খরচের হিসাব ({feeEstimate.selected.length}টি কোর্স)
                  </h3>
                  <div className="space-y-1.5 text-xs border-b border-[#d5e7de] pb-3">
                    <div className="flex justify-between">
                      <span className="text-[var(--muted)]">মোট আবেদন ফি</span>
                      <span className="font-bold tabular-nums">
                        {feeEstimate.totalCourseFee === 0 ? 'ফ্রি (৳০)' : `৳${feeEstimate.totalCourseFee}`}
                      </span>
                    </div>
                    {includeExtras && (
                      <div className="flex justify-between">
                        <span className="text-[var(--muted)]">প্রিন্ট / ফটোকপি (আনুমানিক)</span>
                        <span className="font-bold tabular-nums">৳{feeEstimate.extrasCost}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[var(--ink)]">সর্বমোট</span>
                    <span className="text-xl font-extrabold text-[var(--green-900)] tabular-nums">
                      {feeEstimate.grandTotal === 0 ? '৳০ (ফ্রি)' : `৳${feeEstimate.grandTotal}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        feeEstimate.selected[0]
                          ? `/apply?course=${encodeURIComponent(feeEstimate.selected[0].id)}`
                          : '/apply'
                      )
                    }
                    className="w-full py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                  >
                    আবেদন শুরু করুন →
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </RevealSection>
  );
}
