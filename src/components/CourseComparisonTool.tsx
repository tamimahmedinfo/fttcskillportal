import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { AdmissionBatch, CourseItem, JobPosting } from '../types';
import { EASE_SMOOTH } from './MotionPrimitives';

interface CourseComparisonToolProps {
  courses: CourseItem[];
  batches: AdmissionBatch[];
  selectedIds: string[];
  onChangeSelectedIds: (next: string[]) => void;
  onNavigate: (path: string) => void;
  onClose?: () => void;
}

interface TradeProspectProfile {
  demandLevel: 'অতি উচ্চ' | 'উচ্চ' | 'ক্রমবর্ধমান';
  demandScore: number; // 1–100
  localSalaryMin: number;
  localSalaryMax: number;
  localSalaryLabel: string;
  overseasSalaryLabel: string;
  overseasCountries: string;
  careerRoles: string[];
  certification: string;
  selfEmployment: string;
  jobKeywords: string[];
  accentColor: string;
}

const MAX_COMPARE = 4;

function bnToEnDigits(str: string): string {
  const map: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return str.replace(/[০-৯]/g, (ch) => map[ch] ?? ch);
}

function parseDurationMonths(duration?: string): number {
  const raw = bnToEnDigits(String(duration || '')).toLowerCase();
  const numMatch = raw.match(/(\d+(?:\.\d+)?)/);
  const value = numMatch ? Number(numMatch[1]) : 3;
  if (raw.includes('বছর') || raw.includes('year')) return Math.round(value * 12);
  if (raw.includes('সপ্তাহ') || raw.includes('week')) return Math.max(1, Math.round((value / 4) * 10) / 10);
  if (raw.includes('দিন') || raw.includes('day')) return Math.max(0.5, Math.round((value / 30) * 10) / 10);
  return Math.max(0.5, value);
}

function formatNumberBn(num: number): string {
  return num.toLocaleString('bn-BD');
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function getTradeProspect(course: CourseItem): TradeProspectProfile {
  const haystack = `${course.id} ${course.codePrefix} ${course.titleBn} ${course.titleEn}`.toLowerCase();

  if (
    haystack.includes('driving') ||
    haystack.includes('ড্রাইভিং') ||
    haystack.includes('auto') ||
    haystack.includes('অটো') ||
    course.codePrefix.toUpperCase() === 'DBP'
  ) {
    return {
      demandLevel: 'অতি উচ্চ',
      demandScore: 96,
      localSalaryMin: 18000,
      localSalaryMax: 35000,
      localSalaryLabel: '৳১৮,০০০ – ৩৫,০০০ / মাস',
      overseasSalaryLabel: '৳৭০,০০০ – ১,৪০,০০০+ / মাস',
      overseasCountries: 'সৌদি আরব, দুবাই, কাতার, ওমান, ইউরোপ',
      careerRoles: ['পেশাদার ড্রাইভার', 'অটোমোবাইল মেকানিক', 'কর্পোরেট ফ্লিট ড্রাইভার', 'ড্রাইভিং ইন্সট্রাক্টর'],
      certification: 'বিআরটিএ লাইসেন্স প্রস্তুতি + BMET/NSDA সনদ',
      selfEmployment: 'রাইড-শেয়ার, রেন্ট-এ-কার ও অটো ওয়ার্কশপ',
      jobKeywords: ['ড্রাইভিং', 'ড্রাইভার', 'অটো', 'driving', 'auto', 'vehicle', 'মোটর'],
      accentColor: '#0f766e',
    };
  }

  if (
    haystack.includes('electrical') ||
    haystack.includes('ইলেকট্রিক্যাল') ||
    haystack.includes('solar') ||
    haystack.includes('সোলার') ||
    haystack.includes('wiring') ||
    course.codePrefix.toUpperCase() === 'ELW'
  ) {
    return {
      demandLevel: 'অতি উচ্চ',
      demandScore: 92,
      localSalaryMin: 15000,
      localSalaryMax: 32000,
      localSalaryLabel: '৳১৫,০০০ – ৩২,০০০ / মাস',
      overseasSalaryLabel: '৳৬৫,০০০ – ১,২৫,০০০+ / মাস',
      overseasCountries: 'মধ্যপ্রাচ্য, মালয়েশিয়া, সিঙ্গাপুর, কাতার',
      careerRoles: ['ইলেকট্রিশিয়ান', 'সোলার টেকনিশিয়ান', 'মেইনটেন্যান্স টেকনিশিয়ান', 'EIM ইন্সট্রাক্টর'],
      certification: 'BTEB/NSDA ইলেকট্রিক্যাল ও সোলার সনদ',
      selfEmployment: 'হাউস ওয়্যারিং কন্ট্রাক্টিং ও সোলার সার্ভিসিং',
      jobKeywords: ['ইলেকট্রিক্যাল', 'eim', 'সোলার', 'ইলেকট্রিশিয়ান', 'electrical', 'solar', 'ইলেকট্রনিক্স'],
      accentColor: '#0284c7',
    };
  }

  if (
    haystack.includes('welding') ||
    haystack.includes('ওয়েল্ডিং') ||
    haystack.includes('fabric') ||
    haystack.includes('ফেব্রিকেশন') ||
    course.codePrefix.toUpperCase() === 'WLD'
  ) {
    return {
      demandLevel: 'অতি উচ্চ',
      demandScore: 94,
      localSalaryMin: 16000,
      localSalaryMax: 38000,
      localSalaryLabel: '৳১৬,০০০ – ৩৮,০০০ / মাস',
      overseasSalaryLabel: '৳৮০,০০০ – ১,৬০,০০০+ / মাস',
      overseasCountries: 'সিঙ্গাপুর, সৌদি আরব, দক্ষিণ কোরিয়া, ইউরোপ',
      careerRoles: ['4G/6G ওয়েল্ডার', 'পাইপ ফিটার', 'স্টিল ফেব্রিকেটর', 'শিপইয়ার্ড টেকনিশিয়ান'],
      certification: 'BTEB/BMET আন্তর্জাতিক ওয়েল্ডিং মান সনদ',
      selfEmployment: 'গ্রিল ও স্টিল ওয়ার্কশপ, কনস্ট্রাকশন ফেব্রিকেশন',
      jobKeywords: ['ওয়েল্ডিং', 'ওয়েল্ডার', 'মেকানিক্যাল', 'ফেব্রিকেশন', 'welding', 'metal', 'steel'],
      accentColor: '#d97706',
    };
  }

  if (
    haystack.includes('computer') ||
    haystack.includes('কম্পিউটার') ||
    haystack.includes('office') ||
    haystack.includes('অফিস') ||
    course.codePrefix.toUpperCase() === 'COA'
  ) {
    return {
      demandLevel: 'উচ্চ',
      demandScore: 86,
      localSalaryMin: 12000,
      localSalaryMax: 28000,
      localSalaryLabel: '৳১২,০০০ – ২৮,০০০ / মাস',
      overseasSalaryLabel: '৳৪৫,০০০ – ৯০,০০০ / মাস',
      overseasCountries: 'রিমোট কাজ, মধ্যপ্রাচ্য ও অফিস সাপোর্ট জব',
      careerRoles: ['কম্পিউটার অপারেটর', 'অফিস সহকারী', 'ডাটা এন্ট্রি স্পেশালিস্ট', 'আইটি সাপোর্ট সহকারী'],
      certification: 'BTEB/NSDA কম্পিউটার অফিস অ্যাপ্লিকেশন সনদ',
      selfEmployment: 'অনলাইন সেবা কেন্দ্র, ফ্রিল্যান্স ডাটা এন্ট্রি ও প্রিন্ট ব্যবসা',
      jobKeywords: ['কম্পিউটার', 'আইটি', 'অফিস', 'it', 'computer', 'office', 'সাপোর্ট'],
      accentColor: '#6d28d9',
    };
  }

  if (
    haystack.includes('graphic') ||
    haystack.includes('গ্রাফিক্স') ||
    haystack.includes('design') ||
    haystack.includes('ডিজাইন') ||
    course.codePrefix.toUpperCase() === 'GD'
  ) {
    return {
      demandLevel: 'ক্রমবর্ধমান',
      demandScore: 88,
      localSalaryMin: 15000,
      localSalaryMax: 45000,
      localSalaryLabel: '৳১৫,০০০ – ৪৫,০০০ / মাস',
      overseasSalaryLabel: 'ফ্রিল্যান্স আয় $৩০০ – $১,২০০+ / মাস',
      overseasCountries: 'গ্লোবাল ফ্রিল্যান্সিং (Fiverr, Upwork, Remote)',
      careerRoles: ['গ্রাফিক ডিজাইনার', 'ব্র্যান্ড ও সোশ্যাল মিডিয়া ডিজাইনার', 'প্রিন্ট মিডিয়া এক্সিকিউটিভ'],
      certification: 'NSDA/টিটিসি গ্রাফিক্স ডিজাইন সনদ',
      selfEmployment: 'ডিজাইন এজেন্সি, প্রিন্টিং প্রেস ও ফ্রিল্যান্সিং',
      jobKeywords: ['গ্রাফিক্স', 'ডিজাইন', 'graphic', 'design', 'আইটি', 'মিডিয়া'],
      accentColor: '#db2777',
    };
  }

  return {
    demandLevel: 'উচ্চ',
    demandScore: 80,
    localSalaryMin: 12000,
    localSalaryMax: 26000,
    localSalaryLabel: '৳১২,০০০ – ২৬,০০০ / মাস',
    overseasSalaryLabel: '৳৫০,০০০ – ৯৫,০০০ / মাস',
    overseasCountries: 'মধ্যপ্রাচ্য ও দেশীয় কারিগরি খাত',
    careerRoles: [`${course.titleBn} টেকনিশিয়ান`, 'জুনিয়র ইন্সট্রাক্টর', 'মাঠপর্যায়ের সহকারী'],
    certification: 'টিটিসি ও সরকারি কারিগরি প্রশিক্ষণ সনদ',
    selfEmployment: 'নিজস্ব কারিগরি সার্ভিস ও ক্ষুদ্র উদ্যোক্তা',
    jobKeywords: [course.titleBn.toLowerCase(), course.titleEn.toLowerCase(), course.codePrefix.toLowerCase()].filter(Boolean),
    accentColor: '#059669',
  };
}

function getCourseComputed(
  course: CourseItem,
  batches: AdmissionBatch[],
  jobs: JobPosting[],
  todayISO: string
) {
  const courseBatches = batches.filter((b) => b.courseId === course.id);
  const activeBatch =
    courseBatches.find(
      (b) => b.status === 'ভর্তি খোলা' && (!b.applicationDeadline || todayISO <= b.applicationDeadline)
    ) || courseBatches[0];

  const isOpen = Boolean(
    activeBatch
      ? activeBatch.status === 'ভর্তি খোলা' &&
          (!activeBatch.applicationDeadline || todayISO <= activeBatch.applicationDeadline) &&
          (!activeBatch.applicationStart || todayISO >= activeBatch.applicationStart)
      : course.active
  );

  const fee = activeBatch?.applicationFee ?? course.admissionFee ?? 500;
  const seats = activeBatch?.seats || course.seats || 0;
  const months = parseDurationMonths(course.duration);
  const prospect = getTradeProspect(course);

  const matchingJobs = jobs.filter((job) => {
    if (!job.active) return false;
    const blob = `${job.title} ${job.category} ${job.requiredCourse} ${job.description}`.toLowerCase();
    return prospect.jobKeywords.some((kw) => kw && blob.includes(kw.toLowerCase()));
  });

  const applyHref = activeBatch
    ? `/apply?course=${encodeURIComponent(course.id)}&batch=${encodeURIComponent(activeBatch.id)}`
    : `/apply?course=${encodeURIComponent(course.id)}`;

  return {
    course,
    activeBatch,
    isOpen,
    fee,
    seats,
    months,
    prospect,
    matchingJobs,
    applyHref,
  };
}

export function CourseComparisonTool({
  courses,
  batches,
  selectedIds,
  onChangeSelectedIds,
  onNavigate,
  onClose,
}: CourseComparisonToolProps) {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [onlyOpenFilter, setOnlyOpenFilter] = useState(false);
  const [highlightDiffs, setHighlightDiffs] = useState(true);
  const [userAge, setUserAge] = useState('');
  const [limitNote, setLimitNote] = useState(false);

  const todayISO = getTodayDateISO();

  useEffect(() => {
    let active = true;
    fetch('/api/jobs')
      .then((res) => res.json())
      .then((data: { jobs?: JobPosting[] }) => {
        if (active && Array.isArray(data.jobs)) {
          setJobs(data.jobs);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Ensure sensible initial selection if empty
  useEffect(() => {
    if (courses.length === 0) return;
    const valid = selectedIds.filter((id) => courses.some((c) => c.id === id));
    if (valid.length === 0) {
      onChangeSelectedIds(courses.slice(0, Math.min(3, courses.length)).map((c) => c.id));
    } else if (valid.length !== selectedIds.length) {
      onChangeSelectedIds(valid);
    }
  }, [courses, selectedIds, onChangeSelectedIds]);

  const enrichedAll = useMemo(
    () => courses.map((c) => getCourseComputed(c, batches, jobs, todayISO)),
    [courses, batches, jobs, todayISO]
  );

  const availableChips = useMemo(
    () => (onlyOpenFilter ? enrichedAll.filter((item) => item.isOpen) : enrichedAll),
    [enrichedAll, onlyOpenFilter]
  );

  const comparedItems = useMemo(() => {
    const picked = selectedIds
      .map((id) => enrichedAll.find((item) => item.course.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return picked;
  }, [selectedIds, enrichedAll]);

  const ageNum = userAge.trim() ? Number(userAge) : null;
  const hasValidAge = ageNum !== null && Number.isFinite(ageNum) && ageNum >= 10 && ageNum <= 80;

  // Smart highlights across compared trades
  const highlights = useMemo(() => {
    if (comparedItems.length < 2) return null;
    const minFee = Math.min(...comparedItems.map((i) => i.fee));
    const minMonths = Math.min(...comparedItems.map((i) => i.months));
    const maxSeats = Math.max(...comparedItems.map((i) => i.seats));
    const maxSalary = Math.max(...comparedItems.map((i) => i.prospect.localSalaryMax));
    const maxJobs = Math.max(...comparedItems.map((i) => i.matchingJobs.length));

    return {
      minFee,
      minMonths,
      maxSeats,
      maxSalary,
      maxJobs,
      maxFeeForBar: Math.max(...comparedItems.map((i) => i.fee), 500),
      maxMonthsForBar: Math.max(...comparedItems.map((i) => i.months), 6),
      feeDiffers: new Set(comparedItems.map((i) => i.fee)).size > 1,
      durationDiffers: new Set(comparedItems.map((i) => i.course.duration)).size > 1,
      seatsDiffers: new Set(comparedItems.map((i) => i.seats)).size > 1,
      ageDiffers:
        new Set(comparedItems.map((i) => `${i.course.minAge}-${i.course.maxAge}`)).size > 1,
      salaryDiffers:
        new Set(comparedItems.map((i) => i.prospect.localSalaryLabel)).size > 1,
      demandDiffers:
        new Set(comparedItems.map((i) => i.prospect.demandLevel)).size > 1,
      shiftDiffers:
        new Set(comparedItems.map((i) => (i.course.shifts || []).join(', '))).size > 1,
      statusDiffers: new Set(comparedItems.map((i) => i.isOpen)).size > 1,
    };
  }, [comparedItems]);

  function toggleCourse(id: string) {
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 1) return;
      onChangeSelectedIds(selectedIds.filter((x) => x !== id));
      setLimitNote(false);
    } else {
      if (selectedIds.length >= MAX_COMPARE) {
        setLimitNote(true);
        return;
      }
      onChangeSelectedIds([...selectedIds, id]);
      setLimitNote(false);
    }
  }

  function rowHighlightClass(differs?: boolean) {
    if (!highlightDiffs || !differs) return '';
    return 'bg-[#fffbeb]/70';
  }

  if (courses.length === 0) return null;

  return (
    <motion.section
      id="courseComparisonSection"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_SMOOTH }}
      className="card-box border-[#b9e1d0] bg-white space-y-5 overflow-hidden relative"
    >
      <div
        className="rainbow-divider -mx-[15px] -mt-[15px] sm:-mx-6 sm:-mt-6 mb-1"
        aria-hidden="true"
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e8f8f2] border border-[#b2e2cf] text-[11px] font-extrabold text-[var(--green-900)]">
            <i className="bi bi-columns-gap" aria-hidden="true" />
            ইন্টারেক্টিভ ট্রেড তুলনা টুল
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[var(--ink)] leading-snug">
            পাশাপাশি তুলনা করুন: মেয়াদ, ফি ও চাকরির সম্ভাবনা
          </h3>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            সর্বোচ্চ ৪টি ট্রেড নির্বাচন করে ভর্তি ফি, কোর্সের মেয়াদ, বয়সসীমা এবং দেশ-বিদেশে কর্মসংস্থানের সুযোগ একসাথে যাচাই করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#eef3f0] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)]'
              }`}
            >
              <i className="bi bi-table mr-1" aria-hidden="true" />
              টেবিল ভিউ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)]'
              }`}
            >
              <i className="bi bi-grid-fill mr-1" aria-hidden="true" />
              কার্ড ভিউ
            </button>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="তুলনা প্যানেল বন্ধ করুন"
              className="w-9 h-9 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--paper)] text-[var(--ink)] cursor-pointer inline-flex items-center justify-center"
            >
              <i className="bi bi-x-lg text-sm" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Course Selector Chips + Smart Controls */}
      <div className="rounded-2xl border border-[var(--line)] bg-[#f7faf8] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-[var(--green-900)]">
            তুলনার জন্য ট্রেড বেছে নিন ({comparedItems.length}/{MAX_COMPARE}টি নির্বাচিত)
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOpenFilter}
                onChange={(e) => setOnlyOpenFilter(e.target.checked)}
              />
              শুধু ভর্তি খোলা
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={highlightDiffs}
                onChange={(e) => setHighlightDiffs(e.target.checked)}
              />
              পার্থক্য হাইলাইট
            </label>
            <div className="inline-flex items-center gap-1.5 bg-white border border-[var(--line)] rounded-lg px-2 py-1">
              <label htmlFor="cmpAgeInput" className="text-[11px] font-bold text-[var(--muted)] whitespace-nowrap">
                আপনার বয়স:
              </label>
              <input
                id="cmpAgeInput"
                type="number"
                min={14}
                max={65}
                placeholder="২২"
                value={userAge}
                onChange={(e) => setUserAge(e.target.value)}
                className="w-12 text-xs font-extrabold text-[var(--ink)] border-0 outline-none bg-transparent tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {availableChips.map((item) => {
            const picked = selectedIds.includes(item.course.id);
            return (
              <button
                key={item.course.id}
                type="button"
                onClick={() => toggleCourse(item.course.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                  picked
                    ? 'bg-[var(--green-900)] text-white border-[var(--green-900)] shadow-xs'
                    : 'bg-white text-[var(--ink)] border-[var(--line)] hover:border-[var(--green-700)] hover:bg-[var(--green-50)]'
                }`}
              >
                <i
                  className={`bi ${picked ? 'bi-check-circle-fill text-[var(--amber)]' : 'bi-plus-circle'}`}
                  aria-hidden="true"
                />
                <span>{item.course.titleBn}</span>
                <span
                  className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                    picked ? 'bg-white/15 text-white' : 'bg-[#eef2ef] text-[var(--muted)]'
                  }`}
                >
                  {item.fee === 0 ? 'ফ্রি' : `৳${item.fee}`}
                </span>
              </button>
            );
          })}
        </div>

        {limitNote && (
          <p className="text-[11.5px] font-bold text-[#9a3412]">
            একসাথে সর্বোচ্চ {MAX_COMPARE}টি ট্রেড তুলনা করা যায়। নতুন একটি যোগ করতে প্রথমে একটি বাদ দিন।
          </p>
        )}
      </div>

      {/* Visual Quick-Comparison Bar Charts */}
      {comparedItems.length > 0 && highlights && (
        <div className="grid md:grid-cols-3 gap-3.5">
          {/* Fee Bars */}
          <div className="rounded-2xl border border-[var(--line)] bg-[#fafcfb] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-[var(--ink)]">
                <i className="bi bi-cash-stack text-[#059669] mr-1.5" aria-hidden="true" />
                ভর্তি ফি তুলনা
              </h4>
              <span className="text-[10.5px] font-bold text-[#059669]">কম ফি = সেরা সাশ্রয়</span>
            </div>
            <div className="space-y-2">
              {comparedItems.map((item) => {
                const isLowest = item.fee === highlights.minFee;
                const widthPct = Math.max(10, Math.round((item.fee / highlights.maxFeeForBar) * 100));
                return (
                  <div key={item.course.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[var(--ink)] truncate">
                        {item.course.codePrefix} · {item.course.titleBn}
                      </span>
                      <span className={`font-extrabold tabular-nums shrink-0 ${isLowest ? 'text-[#059669]' : 'text-[var(--ink)]'}`}>
                        {item.fee === 0 ? 'বিনামূল্যে' : `৳${item.fee}`}
                        {isLowest && ' ★'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#e6eeea] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, ease: EASE_SMOOTH }}
                        className="h-full rounded-full origin-left"
                        style={{
                          width: `${item.fee === 0 ? 6 : widthPct}%`,
                          background: isLowest ? '#059669' : '#64748b',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Duration Bars */}
          <div className="rounded-2xl border border-[var(--line)] bg-[#fafcfb] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-[var(--ink)]">
                <i className="bi bi-clock-history text-[#0284c7] mr-1.5" aria-hidden="true" />
                কোর্সের মেয়াদ তুলনা
              </h4>
              <span className="text-[10.5px] font-bold text-[#0284c7]">দ্রুত সম্পন্ন</span>
            </div>
            <div className="space-y-2">
              {comparedItems.map((item) => {
                const isShortest = item.months === highlights.minMonths;
                const widthPct = Math.max(15, Math.round((item.months / highlights.maxMonthsForBar) * 100));
                return (
                  <div key={item.course.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[var(--ink)] truncate">
                        {item.course.codePrefix} · {item.course.titleBn}
                      </span>
                      <span className={`font-extrabold tabular-nums shrink-0 ${isShortest ? 'text-[#0284c7]' : 'text-[var(--ink)]'}`}>
                        {item.course.duration}
                        {isShortest && ' ★'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#e6eeea] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, ease: EASE_SMOOTH }}
                        className="h-full rounded-full origin-left"
                        style={{
                          width: `${widthPct}%`,
                          background: isShortest ? '#0284c7' : '#94a3b8',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Earnings Potential Bars */}
          <div className="rounded-2xl border border-[var(--line)] bg-[#fafcfb] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-[var(--ink)]">
                <i className="bi bi-graph-up-arrow text-[#d97706] mr-1.5" aria-hidden="true" />
                সম্ভাব্য আয় (দেশীয় বাজার)
              </h4>
              <span className="text-[10.5px] font-bold text-[#d97706]">আনুমানিক/মাস</span>
            </div>
            <div className="space-y-2">
              {comparedItems.map((item) => {
                const isHighest = item.prospect.localSalaryMax === highlights.maxSalary;
                const widthPct = Math.max(
                  20,
                  Math.round((item.prospect.localSalaryMax / Math.max(highlights.maxSalary, 1)) * 100)
                );
                return (
                  <div key={item.course.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[var(--ink)] truncate">
                        {item.course.codePrefix} · {item.course.titleBn}
                      </span>
                      <span className={`font-extrabold tabular-nums shrink-0 ${isHighest ? 'text-[#b45309]' : 'text-[var(--ink)]'}`}>
                        ৳{formatNumberBn(item.prospect.localSalaryMax)}
                        {isHighest && ' ★'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#e6eeea] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, ease: EASE_SMOOTH }}
                        className="h-full rounded-full origin-left"
                        style={{
                          width: `${widthPct}%`,
                          background: isHighest ? '#f59e0b' : '#cbd5e1',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TABLE VIEW: Side-by-side matrix with sticky left metric column */}
      {viewMode === 'table' ? (
        <div className="overflow-x-auto border border-[var(--line)] rounded-2xl">
          <table className="w-full border-collapse text-left text-xs min-w-[680px]">
            <thead>
              <tr className="bg-[#f2f7f4] border-b border-[var(--line)]">
                <th className="sticky left-0 z-10 bg-[#f2f7f4] p-3 font-extrabold text-[var(--green-900)] w-44 min-w-[150px] border-r border-[var(--line)]">
                  তুলনার বিষয়
                </th>
                {comparedItems.map((item) => (
                  <th
                    key={item.course.id}
                    className="p-3 align-top border-r last:border-r-0 border-[var(--line)] min-w-[190px]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="inline-block px-2 py-0.5 rounded-md text-[10.5px] font-extrabold text-white"
                          style={{ background: item.prospect.accentColor }}
                        >
                          {item.course.codePrefix}
                        </span>
                        {selectedIds.length > 1 && (
                          <button
                            type="button"
                            onClick={() => toggleCourse(item.course.id)}
                            aria-label={`${item.course.titleBn} বাদ দিন`}
                            className="w-6 h-6 rounded-md border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer inline-flex items-center justify-center"
                          >
                            <i className="bi bi-x text-sm" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <p className="font-extrabold text-[13.5px] text-[var(--ink)] leading-snug">
                        {item.course.titleBn}
                      </p>
                      <p className="text-[11px] font-semibold text-[var(--muted)]">
                        {item.course.titleEn}
                      </p>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {/* Admission Status */}
              <tr className={rowHighlightClass(highlights?.statusDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  ভর্তি অবস্থা ও শেষ তারিখ
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                        item.isOpen
                          ? 'bg-[var(--ok-bg)] text-[var(--ok)] border border-[#b6dfc7]'
                          : 'bg-[#f4f5f3] text-[var(--muted)] border border-[var(--line)]'
                      }`}
                    >
                      <i
                        className={`bi ${item.isOpen ? 'bi-check-circle-fill' : 'bi-clock-history'}`}
                        aria-hidden="true"
                      />
                      {item.isOpen ? 'ভর্তি খোলা' : 'আবেদন বন্ধ'}
                    </span>
                    {item.activeBatch?.applicationDeadline && (
                      <p className="text-[11px] text-[var(--muted)] mt-1 tabular-nums">
                        শেষ: {item.activeBatch.applicationDeadline}
                      </p>
                    )}
                  </td>
                ))}
              </tr>

              {/* Duration */}
              <tr className={rowHighlightClass(highlights?.durationDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  কোর্সের মেয়াদ
                </td>
                {comparedItems.map((item) => {
                  const isBest = highlights && item.months === highlights.minMonths && highlights.durationDiffers;
                  return (
                    <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                      <p className="font-extrabold text-sm text-[var(--ink)] tabular-nums">
                        {item.course.duration}
                      </p>
                      {isBest && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#e0f2fe] text-[#0369a1] text-[10.5px] font-extrabold">
                          সবচেয়ে দ্রুত সম্পন্ন
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Fees */}
              <tr className={rowHighlightClass(highlights?.feeDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  ভর্তি / আবেদন ফি
                </td>
                {comparedItems.map((item) => {
                  const isBest = highlights && item.fee === highlights.minFee && highlights.feeDiffers;
                  return (
                    <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                      <p className="font-extrabold text-sm text-[var(--green-900)] tabular-nums">
                        {item.fee === 0 ? 'বিনামূল্যে' : `৳${formatNumberBn(item.fee)}`}
                      </p>
                      {isBest && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] text-[10.5px] font-extrabold">
                          সবচেয়ে সাশ্রয়ী
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Seats */}
              <tr className={rowHighlightClass(highlights?.seatsDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  মোট আসন সংখ্যা
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <p className="font-extrabold text-[var(--ink)] tabular-nums">
                      {item.seats}টি আসন
                    </p>
                  </td>
                ))}
              </tr>

              {/* Age Limit */}
              <tr className={rowHighlightClass(highlights?.ageDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  বয়সসীমা ও যোগ্যতা
                </td>
                {comparedItems.map((item) => {
                  const ageMatch =
                    hasValidAge && ageNum !== null
                      ? ageNum >= item.course.minAge && ageNum <= item.course.maxAge
                      : null;
                  return (
                    <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                      <p className="font-bold text-[var(--ink)] tabular-nums">
                        {item.course.minAge}–{item.course.maxAge} বছর
                      </p>
                      {ageMatch === true && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[var(--ok-bg)] text-[var(--ok)] text-[10.5px] font-extrabold">
                          আপনার বয়স উপযুক্ত ✓
                        </span>
                      )}
                      {ageMatch === false && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[var(--bad-bg)] text-[var(--bad)] text-[10.5px] font-extrabold">
                          বয়সসীমার বাইরে
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Shifts */}
              <tr className={rowHighlightClass(highlights?.shiftDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  ক্লাস শিফট
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <div className="flex flex-wrap gap-1">
                      {(item.course.shifts || ['সকাল', 'দুপুর']).map((sh) => (
                        <span
                          key={sh}
                          className="px-2 py-0.5 rounded bg-[#f1f5f3] text-[var(--ink)] font-semibold text-[11px]"
                        >
                          {sh}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>

              {/* Demand Level */}
              <tr className={rowHighlightClass(highlights?.demandDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  চাকরির বাজার চাহিদা
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)] space-y-1">
                    <span
                      className="inline-block px-2 py-0.5 rounded-md text-[11px] font-extrabold text-white"
                      style={{ background: item.prospect.accentColor }}
                    >
                      {item.prospect.demandLevel}
                    </span>
                    <p className="text-[11px] text-[var(--muted)]">{item.prospect.certification}</p>
                  </td>
                ))}
              </tr>

              {/* Local Salary */}
              <tr className={rowHighlightClass(highlights?.salaryDiffers)}>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  দেশে সম্ভাব্য বেতন
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <p className="font-extrabold text-[var(--ink)] tabular-nums">
                      {item.prospect.localSalaryLabel}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">
                      প্রারম্ভিক / দক্ষতা অনুযায়ী পরিবর্তনশীল
                    </p>
                  </td>
                ))}
              </tr>

              {/* Overseas Prospects */}
              <tr>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  বিদেশে / ওভারসিজ সম্ভাবনা
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)] space-y-1">
                    <p className="font-extrabold text-[#0369a1] tabular-nums">
                      {item.prospect.overseasSalaryLabel}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] leading-snug">
                      {item.prospect.overseasCountries}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Career Roles */}
              <tr>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  সম্ভাব্য পদবি ও স্বকর্মসংস্থান
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)] space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {item.prospect.careerRoles.map((role) => (
                        <span
                          key={role}
                          className="px-2 py-0.5 rounded bg-[#f5f8f6] border border-[#dce6e0] text-[10.5px] font-semibold text-[var(--ink)]"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      উদ্যোক্তা সুযোগ: {item.prospect.selfEmployment}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Live Jobs on Portal */}
              <tr>
                <td className="sticky left-0 z-10 bg-white p-3 font-bold text-[var(--ink)] border-r border-[var(--line)]">
                  পোর্টালে চলমান চাকরি
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <p className="font-extrabold text-[var(--green-900)] tabular-nums">
                      {item.matchingJobs.length}টি সংশ্লিষ্ট নিয়োগ বিজ্ঞপ্তি
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/jobs')}
                      className="mt-1 text-[11px] font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      জব পোর্টালে দেখুন →
                    </button>
                  </td>
                ))}
              </tr>

              {/* Direct Action Row */}
              <tr className="bg-[#f8fbf9]">
                <td className="sticky left-0 z-10 bg-[#f8fbf9] p-3 font-extrabold text-[var(--green-900)] border-r border-[var(--line)]">
                  সরাসরি আবেদন
                </td>
                {comparedItems.map((item) => (
                  <td key={item.course.id} className="p-3 border-r last:border-r-0 border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => onNavigate(item.applyHref)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold border-0 cursor-pointer transition-all ${
                        item.isOpen
                          ? 'bg-[var(--green-900)] text-white hover:bg-[var(--green-700)]'
                          : 'bg-[#e7ece9] text-[var(--muted)] hover:bg-[#dce3df]'
                      }`}
                    >
                      {item.isOpen ? 'আবেদন করুন →' : 'বিস্তারিত দেখুন'}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        /* CARD VIEW: Clean stacked cards for effortless mobile scanning */
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {comparedItems.map((item) => {
            const ageMatch =
              hasValidAge && ageNum !== null
                ? ageNum >= item.course.minAge && ageNum <= item.course.maxAge
                : null;
            return (
              <div
                key={item.course.id}
                className="rounded-2xl border border-[var(--line)] bg-white p-4 space-y-3 flex flex-col justify-between shadow-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="px-2 py-0.5 rounded-md text-[10.5px] font-extrabold text-white"
                      style={{ background: item.prospect.accentColor }}
                    >
                      {item.course.codePrefix} · {item.prospect.demandLevel}
                    </span>
                    <span
                      className={`text-[10.5px] font-extrabold ${
                        item.isOpen ? 'text-[var(--ok)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      {item.isOpen ? 'ভর্তি খোলা' : 'বন্ধ'}
                    </span>
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[15px] text-[var(--ink)] leading-snug">
                      {item.course.titleBn}
                    </h4>
                    <p className="text-[11px] text-[var(--muted)]">{item.course.titleEn}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs bg-[#f7faf8] rounded-xl p-2.5 border border-[#e3ece7]">
                    <div>
                      <p className="text-[10.5px] text-[var(--muted)]">মেয়াদ</p>
                      <p className="font-extrabold text-[var(--ink)]">{item.course.duration}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[var(--muted)]">ভর্তি ফি</p>
                      <p className="font-extrabold text-[var(--green-900)] tabular-nums">
                        {item.fee === 0 ? 'ফ্রি' : `৳${formatNumberBn(item.fee)}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[var(--muted)]">আসন</p>
                      <p className="font-extrabold tabular-nums">{item.seats}টি</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[var(--muted)]">বয়সসীমা</p>
                      <p className="font-extrabold tabular-nums">
                        {item.course.minAge}–{item.course.maxAge}
                      </p>
                    </div>
                  </div>
                  {ageMatch !== null && (
                    <p
                      className={`text-[11px] font-extrabold ${
                        ageMatch ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                      }`}
                    >
                      {ageMatch ? '✓ আপনার বয়স এই ট্রেডের উপযুক্ত' : '✕ বয়সসীমার বাইরে'}
                    </p>
                  )}
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-[var(--ink)]">
                      দেশে বেতন: <span className="text-[var(--green-900)]">{item.prospect.localSalaryLabel}</span>
                    </p>
                    <p className="font-bold text-[#0369a1]">
                      বিদেশে: {item.prospect.overseasSalaryLabel}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      পোর্টালে চলমান চাকরি: <strong>{item.matchingJobs.length}টি</strong>
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.applyHref)}
                    className="w-full py-2.5 rounded-xl bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-extrabold border-0 cursor-pointer"
                  >
                    {item.isOpen ? 'আবেদন করুন →' : 'বিস্তারিত দেখুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/jobs')}
                    className="w-full py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--green-900)] text-[11px] font-bold cursor-pointer"
                  >
                    সংশ্লিষ্ট চাকরি দেখুন ({item.matchingJobs.length})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-[var(--muted)] leading-relaxed">
        * দ্রষ্টব্য: সম্ভাব্য বেতনের পরিসীমা শ্রমবাজার ও টিটিসি/বিএমইটি প্রশিক্ষণপ্রাপ্ত কর্মীদের সাধারণ অভিজ্ঞতার ভিত্তিতে আনুমানিক। পোর্টালের চলমান শূন্যপদ ও ভর্তি ফি সরাসরি অ্যাডমিন প্যানেল থেকে রিয়েল-টাইমে হালনাগাদ হয়।
      </p>
    </motion.section>
  );
}
