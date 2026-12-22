import { useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { SHEET_COLGROUPS } from '../../data/bulkDocuments';
import { exportElementToA4Pdf } from '../../utils/pdfExport';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CourseItem,
  ResultGrade,
  SiteSettings,
  StudentMarkRecord,
} from '../../types';

interface AdminResultsSectionProps {
  token: string;
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  marks: StudentMarkRecord[];
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

interface DraftMarkRow {
  traineeRef: string;
  writtenMarks: number;
  practicalMarks: number;
  vivaMarks: number;
  attendanceMarks: number;
  published: boolean;
  remarks: string;
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function clampScore(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.round(value)));
}

function computeOutcome(
  written: number,
  practical: number,
  viva: number,
  attendance: number
): {
  totalMarks: number;
  grade: ResultGrade;
  passed: boolean;
} {
  const totalMarks =
    clampScore(written, 30) +
    clampScore(practical, 50) +
    clampScore(viva, 10) +
    clampScore(attendance, 10);

  if (totalMarks >= 80) return { totalMarks, grade: 'Competent (A+)', passed: true };
  if (totalMarks >= 70) return { totalMarks, grade: 'Competent (A)', passed: true };
  if (totalMarks >= 60) return { totalMarks, grade: 'Competent (B)', passed: true };
  if (totalMarks >= 50) return { totalMarks, grade: 'Pass', passed: true };
  return { totalMarks, grade: 'Not Yet Competent (F)', passed: false };
}

function matchesBatch(app: ApplicationRecord, batch: AdmissionBatch): boolean {
  if (app.batchId && app.batchId === batch.id) return true;
  if (!app.batchId && app.batch && app.batch === batch.title) return true;
  if (!app.batchId && !app.batch && app.courseId === batch.courseId) return true;
  return false;
}

export function AdminResultsSection({
  token,
  applications,
  courses,
  batches,
  marks,
  settings,
  onRefresh,
  onDownloadCsv,
}: AdminResultsSectionProps) {
  const [subTab, setSubTab] = useState<'entry' | 'sheet'>('entry');

  // Mark entry filters & drafts
  const [entryBatchFilter, setEntryBatchFilter] = useState('all');
  const [entryCourseFilter, setEntryCourseFilter] = useState('all');
  const [entryScope, setEntryScope] = useState<'নির্বাচিত' | 'all'>('নির্বাচিত');
  const [entrySearch, setEntrySearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftMarkRow>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Quick single-student modal/collapsible entry
  const [showSingleForm, setShowSingleForm] = useState(false);
  const [singleRef, setSingleRef] = useState('');
  const [singleWritten, setSingleWritten] = useState('22');
  const [singlePractical, setSinglePractical] = useState('40');
  const [singleViva, setSingleViva] = useState('8');
  const [singleAttendance, setSingleAttendance] = useState('9');
  const [singlePublished, setSinglePublished] = useState(true);
  const [singleRemarks, setSingleRemarks] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);
  const [bulkDeletingMarks, setBulkDeletingMarks] = useState(false);

  // Result sheet generator controls
  const [sheetBatchFilter, setSheetBatchFilter] = useState('all');
  const [sheetCourseFilter, setSheetCourseFilter] = useState('all');
  const [sheetScope, setSheetScope] = useState<'all' | 'published' | 'passed'>('all');
  const [sheetOrientation, setSheetOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [sheetTitle, setSheetTitle] = useState('');
  const [sheetDate, setSheetDate] = useState(() => getTodayDateISO());
  const [sheetExaminer, setSheetExaminer] = useState('বিটিইবি / টিটিসি মূল্যায়ন বোর্ড');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const resultSheetRef = useRef<HTMLDivElement | null>(null);

  const marksByRef = useMemo(() => {
    const map = new Map<string, StudentMarkRecord>();
    for (const m of marks) {
      map.set(m.traineeRef.toUpperCase(), m);
    }
    return map;
  }, [marks]);

  const selectedEntryBatch = useMemo(
    () => batches.find((b) => b.id === entryBatchFilter) || null,
    [batches, entryBatchFilter]
  );

  const filteredTrainees = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (entryScope === 'নির্বাচিত' && a.appStatus !== 'নির্বাচিত') return false;
      if (selectedEntryBatch && !matchesBatch(a, selectedEntryBatch)) return false;
      if (!selectedEntryBatch && entryCourseFilter !== 'all' && a.courseId !== entryCourseFilter) {
        return false;
      }
      if (
        q &&
        !a.ref.toLowerCase().includes(q) &&
        !a.nameBn.toLowerCase().includes(q) &&
        !a.nameEn.toLowerCase().includes(q) &&
        !a.mobile.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applications, entryScope, selectedEntryBatch, entryCourseFilter, entrySearch]);

  const visibleSavedMarkIds = useMemo(
    () =>
      filteredTrainees
        .map((a) => marksByRef.get(a.ref.toUpperCase())?.id)
        .filter((id): id is string => Boolean(id)),
    [filteredTrainees, marksByRef]
  );
  const markSelection = useBulkSelection(visibleSavedMarkIds);

  useEffect(() => {
    const initial: Record<string, DraftMarkRow> = {};
    for (const app of applications) {
      const existing = marksByRef.get(app.ref.toUpperCase());
      initial[app.ref.toUpperCase()] = {
        traineeRef: app.ref,
        writtenMarks: existing?.writtenMarks ?? 0,
        practicalMarks: existing?.practicalMarks ?? 0,
        vivaMarks: existing?.vivaMarks ?? 0,
        attendanceMarks: existing?.attendanceMarks ?? 0,
        published: existing?.published ?? false,
        remarks: existing?.remarks ?? '',
      };
    }
    setDrafts(initial);
  }, [applications, marksByRef]);

  function getDraft(app: ApplicationRecord): DraftMarkRow {
    const key = app.ref.toUpperCase();
    if (drafts[key]) return drafts[key];
    const existing = marksByRef.get(key);
    return {
      traineeRef: app.ref,
      writtenMarks: existing?.writtenMarks ?? 0,
      practicalMarks: existing?.practicalMarks ?? 0,
      vivaMarks: existing?.vivaMarks ?? 0,
      attendanceMarks: existing?.attendanceMarks ?? 0,
      published: existing?.published ?? false,
      remarks: existing?.remarks ?? '',
    };
  }

  function updateDraft(ref: string, patch: Partial<DraftMarkRow>) {
    const key = ref.toUpperCase();
    setDrafts((prev) => {
      const curr = prev[key] || {
        traineeRef: ref,
        writtenMarks: 0,
        practicalMarks: 0,
        vivaMarks: 0,
        attendanceMarks: 0,
        published: false,
        remarks: '',
      };
      return {
        ...prev,
        [key]: { ...curr, ...patch },
      };
    });
  }

  async function handleSaveBulk(forcePublish?: boolean) {
    if (filteredTrainees.length === 0) return;
    setSavingBulk(true);
    try {
      const entries = filteredTrainees.map((app) => {
        const d = getDraft(app);
        return {
          traineeRef: app.ref,
          traineeNameBn: app.nameBn,
          traineeNameEn: app.nameEn,
          fatherNameBn: app.fnameBn,
          courseId: app.courseId,
          courseName: app.courseName,
          batchId: app.batchId,
          batchTitle: app.batch,
          shift: app.shift,
          writtenMarks: clampScore(d.writtenMarks, 30),
          practicalMarks: clampScore(d.practicalMarks, 50),
          vivaMarks: clampScore(d.vivaMarks, 10),
          attendanceMarks: clampScore(d.attendanceMarks, 10),
          published: typeof forcePublish === 'boolean' ? forcePublish : d.published,
          remarks: d.remarks,
        };
      });

      const res = await fetch('/api/admin/marks/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ entries }),
      });

      const json = (await res.json()) as { status: string; savedCount?: number; message?: string };
      if (res.ok && json.status === 'success') {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: forcePublish
            ? 'ফলাফল প্রকাশিত ও সংরক্ষিত হয়েছে'
            : 'সকল নম্বর সংরক্ষিত হয়েছে',
          text: `${json.savedCount ?? entries.length} জন প্রশিক্ষণার্থীর নম্বর হালনাগাদ করা হয়েছে।`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'নম্বর সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleSaveSingle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!singleRef.trim()) return;
    setSavingSingle(true);
    try {
      const matched = applications.find(
        (a) => a.ref.toUpperCase() === singleRef.trim().toUpperCase()
      );
      const res = await fetch('/api/admin/marks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          traineeRef: singleRef.trim().toUpperCase(),
          traineeNameBn: matched?.nameBn,
          traineeNameEn: matched?.nameEn,
          fatherNameBn: matched?.fnameBn,
          courseId: matched?.courseId,
          courseName: matched?.courseName,
          batchId: matched?.batchId,
          batchTitle: matched?.batch,
          shift: matched?.shift,
          writtenMarks: clampScore(Number(singleWritten), 30),
          practicalMarks: clampScore(Number(singlePractical), 50),
          vivaMarks: clampScore(Number(singleViva), 10),
          attendanceMarks: clampScore(Number(singleAttendance), 10),
          published: singlePublished,
          remarks: singleRemarks.trim(),
        }),
      });
      const json = (await res.json()) as { status: string; message?: string };
      if (res.ok && json.status === 'success') {
        setShowSingleForm(false);
        setSingleRef('');
        setSingleRemarks('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'নম্বর সংরক্ষিত হয়েছে',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'নম্বর সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingSingle(false);
    }
  }

  async function handleDeleteMark(record: StudentMarkRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${record.traineeRef}-এর নম্বর মুছে ফেলবেন?`,
      text: `${record.traineeNameBn}-এর সংরক্ষিত মূল্যায়ন নম্বর মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/marks/${encodeURIComponent(record.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await onRefresh();
  }

  async function handleBulkDeleteMarks() {
    if (markSelection.selectedCount === 0) return;
    setBulkDeletingMarks(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: markSelection.selectedIds,
        labelBn: 'নম্বর রেকর্ড',
        getUrl: (id) => `/api/admin/marks/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        markSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeletingMarks(false);
    }
  }

  // Result sheet rows
  const selectedSheetBatch = useMemo(
    () => batches.find((b) => b.id === sheetBatchFilter) || null,
    [batches, sheetBatchFilter]
  );

  const sheetMarks = useMemo(() => {
    return marks
      .filter((m) => {
        if (selectedSheetBatch) {
          const sameBatch =
            m.batchId === selectedSheetBatch.id ||
            m.batchTitle === selectedSheetBatch.title ||
            (!m.batchId && m.courseId === selectedSheetBatch.courseId);
          if (!sameBatch) return false;
        } else if (sheetCourseFilter !== 'all' && m.courseId !== sheetCourseFilter) {
          return false;
        }
        if (sheetScope === 'published' && !m.published) return false;
        if (sheetScope === 'passed' && !m.passed) return false;
        return true;
      })
      .sort((a, b) => b.totalMarks - a.totalMarks);
  }, [marks, selectedSheetBatch, sheetCourseFilter, sheetScope]);

  const sheetPassedCount = sheetMarks.filter((m) => m.passed).length;
  const sheetPassRate =
    sheetMarks.length > 0 ? Math.round((sheetPassedCount / sheetMarks.length) * 100) : 0;
  const sheetHighest =
    sheetMarks.length > 0 ? Math.max(...sheetMarks.map((m) => m.totalMarks)) : 0;

  // Overall KPI metrics
  const publishedCount = marks.filter((m) => m.published).length;
  const passedCount = marks.filter((m) => m.passed).length;
  const passRate = marks.length > 0 ? Math.round((passedCount / marks.length) * 100) : 0;
  const avgMarks =
    marks.length > 0
      ? Math.round(marks.reduce((acc, item) => acc + item.totalMarks, 0) / marks.length)
      : 0;
  const topMarks = marks.length > 0 ? Math.max(...marks.map((m) => m.totalMarks)) : 0;

  async function handleDownloadResultPdf() {
    if (!resultSheetRef.current) return;
    setGeneratingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: resultSheetRef.current,
        filename: `FenchuganjTTC-ResultSheet-${sheetDate}.pdf`,
        orientation: sheetOrientation,
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `চূড়ান্ত ফলাফল বিবরণী — ${sheetDate}`,
      });
    } catch (err) {
      console.error('Course result sheet PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  function exportMarksCsv(list: StudentMarkRecord[], prefix: string) {
    onDownloadCsv(
      `${prefix}-${getTodayDateISO()}.csv`,
      [
        'Sl',
        'Roll',
        'Name (Bn)',
        'Name (En)',
        'Father Name',
        'Course',
        'Batch',
        'Written (30)',
        'Practical (50)',
        'Viva (10)',
        'Attendance (10)',
        'Total (100)',
        'Grade',
        'Result',
        'Published',
        'Remarks',
      ],
      list.map((m, idx) => [
        idx + 1,
        m.traineeRef,
        m.traineeNameBn,
        m.traineeNameEn,
        m.fatherNameBn,
        m.courseName,
        m.batchTitle,
        m.writtenMarks,
        m.practicalMarks,
        m.vivaMarks,
        m.attendanceMarks,
        m.totalMarks,
        m.grade,
        m.passed ? 'Passed' : 'Failed',
        m.published ? 'Yes' : 'No',
        m.remarks || '',
      ])
    );
  }

  const singleOutcome = computeOutcome(
    Number(singleWritten),
    Number(singlePractical),
    Number(singleViva),
    Number(singleAttendance)
  );

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট মূল্যায়িত প্রশিক্ষণার্থী</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {marks.length} জন
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">প্রকাশিত ফলাফল</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {publishedCount} জন
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">উত্তীর্ণ ও পাসের হার</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {passedCount} ({passRate}%)
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">গড় / সর্বোচ্চ নম্বর</p>
          <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
            {avgMarks} / {topMarks}
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex gap-1.5 bg-[#eef1ec] p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('entry')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
              subTab === 'entry'
                ? 'bg-white text-[var(--green-900)] shadow-sm'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            <i className="bi bi-pencil-square mr-1.5" aria-hidden="true"></i>
            মার্ক এন্ট্রি (Mark Entry)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sheet')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
              subTab === 'sheet'
                ? 'bg-white text-[var(--green-900)] shadow-sm'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            <i className="bi bi-file-earmark-spreadsheet-fill mr-1.5" aria-hidden="true"></i>
            রেজাল্ট শীট জেনারেটর (PDF / প্রিন্ট)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/results?tab=course"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] text-xs font-bold text-[var(--green-900)] hover:bg-[#e5f5ec] whitespace-nowrap inline-flex items-center gap-1.5"
          >
            <i className="bi bi-box-arrow-up-right" aria-hidden="true"></i>
            পাবলিক ফলাফল বোর্ড দেখুন
          </a>
          <button
            type="button"
            onClick={() => setShowSingleForm((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
          >
            <i className="bi bi-plus-lg mr-1" aria-hidden="true"></i>
            {showSingleForm ? 'একক এন্ট্রি ফর্ম বন্ধ করুন' : 'একক রোল নম্বর এন্ট্রি'}
          </button>
        </div>
      </div>

      {/* Optional Quick Single-Student Entry */}
      {showSingleForm && (
        <section className="card-box space-y-3 border-[#c5dfd2] bg-[#f8fcfa] no-print">
          <div>
            <h3 className="card-heading text-base">একক প্রশিক্ষণার্থীর নম্বর এন্ট্রি / হালনাগাদ</h3>
            <p className="text-xs text-[var(--muted)]">
              লিখিত (৩০), প্র্যাকটিক্যাল (৫০), মৌখিক (১০) এবং উপস্থিতি (১০) — মোট ১০০ নম্বরের মধ্যে মূল্যায়ন করুন
            </p>
          </div>
          <form onSubmit={(e) => void handleSaveSingle(e)} className="space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="lg:col-span-2">
                <label className="form-label" htmlFor="sgRef">
                  প্রশিক্ষণার্থী নির্বাচন করুন <span className="req">*</span>
                </label>
                <select
                  id="sgRef"
                  className="form-select"
                  required
                  value={singleRef}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSingleRef(val);
                    const ex = marksByRef.get(val.toUpperCase());
                    if (ex) {
                      setSingleWritten(String(ex.writtenMarks));
                      setSinglePractical(String(ex.practicalMarks));
                      setSingleViva(String(ex.vivaMarks));
                      setSingleAttendance(String(ex.attendanceMarks));
                      setSinglePublished(ex.published);
                      setSingleRemarks(ex.remarks || '');
                    }
                  }}
                >
                  <option value="">-- রোল বাছাই করুন --</option>
                  {applications.map((a) => (
                    <option key={a.ref} value={a.ref}>
                      {a.ref} — {a.nameBn} ({a.courseName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="sgW">
                  লিখিত (০–৩০)
                </label>
                <input
                  id="sgW"
                  type="number"
                  min={0}
                  max={30}
                  className="form-control tabular-nums"
                  value={singleWritten}
                  onChange={(e) => setSingleWritten(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="sgP">
                  প্র্যাকটিক্যাল (০–৫০)
                </label>
                <input
                  id="sgP"
                  type="number"
                  min={0}
                  max={50}
                  className="form-control tabular-nums"
                  value={singlePractical}
                  onChange={(e) => setSinglePractical(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="sgV">
                  মৌখিক (০–১০)
                </label>
                <input
                  id="sgV"
                  type="number"
                  min={0}
                  max={10}
                  className="form-control tabular-nums"
                  value={singleViva}
                  onChange={(e) => setSingleViva(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="sgA">
                  উপস্থিতি (০–১০)
                </label>
                <input
                  id="sgA"
                  type="number"
                  min={0}
                  max={10}
                  className="form-control tabular-nums"
                  value={singleAttendance}
                  onChange={(e) => setSingleAttendance(e.target.value)}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="form-label" htmlFor="sgRem">
                  মন্তব্য (ঐচ্ছিক)
                </label>
                <input
                  id="sgRem"
                  type="text"
                  className="form-control"
                  placeholder="যেমন: প্র্যাকটিক্যাল দক্ষতা সন্তোষজনক"
                  value={singleRemarks}
                  onChange={(e) => setSingleRemarks(e.target.value)}
                />
              </div>
              <div className="sm:col-span-4 flex flex-wrap items-center gap-3 pb-2 text-xs font-bold">
                <span className="tabular-nums text-[var(--green-900)]">
                  মোট: {singleOutcome.totalMarks}/100 · {singleOutcome.grade}
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={singlePublished}
                    onChange={(e) => setSinglePublished(e.target.checked)}
                  />
                  <span>প্রকাশিত</span>
                </label>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={savingSingle}
                  className="btn-search py-2.5 text-xs"
                >
                  {savingSingle ? 'সংরক্ষণ হচ্ছে...' : 'নম্বর সংরক্ষণ করুন'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* ---------------- SUB-TAB 1: MARK ENTRY GRID ---------------- */}
      {subTab === 'entry' && (
        <section className="card-box space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="card-heading">ব্যাচভিত্তিক স্টুডেন্ট মার্ক এন্ট্রি ও মূল্যায়ন</h2>
              <p className="text-xs text-[var(--muted)]">
                লিখিত (৩০), প্র্যাকটিক্যাল (৫০), মৌখিক (১০) ও উপস্থিতি (১০) নম্বর বসিয়ে সরাসরি গ্রেড ও ফলাফল তৈরি করুন
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingBulk || filteredTrainees.length === 0}
                onClick={() => void handleSaveBulk()}
                className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-check2-circle mr-1" aria-hidden="true"></i>
                {savingBulk ? 'সংরক্ষণ হচ্ছে...' : 'সব নম্বর সংরক্ষণ করুন'}
              </button>
              <button
                type="button"
                disabled={savingBulk || filteredTrainees.length === 0}
                onClick={() => void handleSaveBulk(true)}
                className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
              >
                সংরক্ষণ ও ফলাফল প্রকাশ করুন
              </button>
              <button
                type="button"
                onClick={() => exportMarksCsv(marks, 'fenchuganjttc-marks')}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-filetype-csv" aria-hidden="true"></i> CSV
              </button>
            </div>
          </div>

          {/* Filter Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="form-label" htmlFor="mkBatch">
                ভর্তি ব্যাচ
              </label>
              <select
                id="mkBatch"
                className="form-select"
                value={entryBatchFilter}
                onChange={(e) => setEntryBatchFilter(e.target.value)}
              >
                <option value="all">সকল ব্যাচ</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.batchCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="mkCourse">
                কোর্স / ট্রেড
              </label>
              <select
                id="mkCourse"
                className="form-select"
                disabled={entryBatchFilter !== 'all'}
                value={entryCourseFilter}
                onChange={(e) => setEntryCourseFilter(e.target.value)}
              >
                <option value="all">সকল কোর্স</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titleBn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="mkScope">
                প্রশিক্ষণার্থী তালিকা
              </label>
              <select
                id="mkScope"
                className="form-select"
                value={entryScope}
                onChange={(e) => setEntryScope(e.target.value as 'নির্বাচিত' | 'all')}
              >
                <option value="নির্বাচিত">শুধু নির্বাচিত প্রশিক্ষণার্থী</option>
                <option value="all">সকল আবেদনকারী</option>
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="mkSearch">
                অনুসন্ধান
              </label>
              <input
                id="mkSearch"
                type="text"
                className="form-control"
                placeholder="রোল, নাম বা মোবাইল..."
                value={entrySearch}
                onChange={(e) => setEntrySearch(e.target.value)}
              />
            </div>
          </div>

          <BulkSelectBar
            totalCount={visibleSavedMarkIds.length}
            selectedCount={markSelection.selectedCount}
            allSelected={markSelection.allSelected}
            onToggleAll={markSelection.toggleAll}
            onClear={markSelection.clear}
            onDeleteSelected={() => void handleBulkDeleteMarks()}
            deleting={bulkDeletingMarks}
            labelBn="নম্বর রেকর্ড"
            compact
          />

          {/* Spreadsheet Mark Entry Table */}
          {filteredTrainees.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-xl">
              নির্বাচিত ফিল্টারে কোনো প্রশিক্ষণার্থী পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সকল সংরক্ষিত নম্বর নির্বাচন"
                        disabled={visibleSavedMarkIds.length === 0}
                        checked={markSelection.allSelected}
                        onChange={markSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer disabled:opacity-40"
                      />
                    </th>
                    <th className="py-2 pr-2 whitespace-nowrap">রোল</th>
                    <th className="py-2 px-2">প্রশিক্ষণার্থী</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">লিখিত (৩০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">প্র্যাকটিক্যাল (৫০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">মৌখিক (১০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">উপস্থিতি (১০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">মোট (১০০)</th>
                    <th className="py-2 px-2 whitespace-nowrap">গ্রেড ও ফলাফল</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">প্রকাশ</th>
                    <th className="py-2 px-2">মন্তব্য</th>
                    <th className="py-2 pl-2 text-right">মুছুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredTrainees.map((app) => {
                    const d = getDraft(app);
                    const savedRecord = marksByRef.get(app.ref.toUpperCase());
                    const isSelected = Boolean(savedRecord && markSelection.selectedSet.has(savedRecord.id));
                    const outcome = computeOutcome(
                      d.writtenMarks,
                      d.practicalMarks,
                      d.vivaMarks,
                      d.attendanceMarks
                    );

                    return (
                      <tr key={app.ref} className={isSelected ? 'bg-[#fff5f4]' : 'hover:bg-[#fafbf9]'}>
                        <td className="py-2.5 pr-2">
                          {savedRecord ? (
                            <input
                              type="checkbox"
                              aria-label={`${app.ref} নম্বর নির্বাচন`}
                              checked={isSelected}
                              onChange={() => markSelection.toggleOne(savedRecord.id)}
                              className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                            />
                          ) : (
                            <span className="inline-block w-4" />
                          )}
                        </td>
                        <td className="py-2.5 pr-2 font-extrabold text-[var(--green-900)] tabular-nums whitespace-nowrap">
                          {app.ref}
                        </td>
                        <td className="py-2.5 px-2 min-w-[160px]">
                          <p className="font-bold text-[var(--ink)] leading-snug">{app.nameBn}</p>
                          <p className="text-[11px] text-[var(--muted)] truncate max-w-[190px]">
                            {app.courseName} · {app.batch || app.shift}
                          </p>
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} লিখিত নম্বর`}
                            min={0}
                            max={30}
                            className="w-16 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.writtenMarks}
                            onChange={(e) =>
                              updateDraft(app.ref, {
                                writtenMarks: clampScore(Number(e.target.value), 30),
                              })
                            }
                          />
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} প্র্যাকটিক্যাল নম্বর`}
                            min={0}
                            max={50}
                            className="w-16 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.practicalMarks}
                            onChange={(e) =>
                              updateDraft(app.ref, {
                                practicalMarks: clampScore(Number(e.target.value), 50),
                              })
                            }
                          />
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} মৌখিক নম্বর`}
                            min={0}
                            max={10}
                            className="w-14 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.vivaMarks}
                            onChange={(e) =>
                              updateDraft(app.ref, {
                                vivaMarks: clampScore(Number(e.target.value), 10),
                              })
                            }
                          />
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} উপস্থিতি নম্বর`}
                            min={0}
                            max={10}
                            className="w-14 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.attendanceMarks}
                            onChange={(e) =>
                              updateDraft(app.ref, {
                                attendanceMarks: clampScore(Number(e.target.value), 10),
                              })
                            }
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center font-extrabold tabular-nums text-sm text-[var(--green-900)]">
                          {outcome.totalMarks}
                        </td>
                        <td className="py-2.5 px-2 text-xs whitespace-nowrap">
                          <p
                            className={`font-extrabold ${
                              outcome.passed ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                            }`}
                          >
                            {outcome.grade}
                          </p>
                          <p className="text-[11px] text-[var(--muted)]">
                            {outcome.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'}
                            {savedRecord ? ' · সংরক্ষিত' : ' · নতুন'}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${app.ref} ফলাফল প্রকাশ`}
                            checked={d.published}
                            onChange={(e) =>
                              updateDraft(app.ref, { published: e.target.checked })
                            }
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="text"
                            aria-label={`${app.ref} মন্তব্য`}
                            placeholder="মন্তব্য..."
                            className="w-36 border border-[var(--line)] rounded-lg px-2 py-1.5 text-xs bg-white"
                            value={d.remarks}
                            onChange={(e) => updateDraft(app.ref, { remarks: e.target.value })}
                          />
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          {savedRecord ? (
                            <button
                              type="button"
                              aria-label={`${app.ref} নম্বর মুছুন`}
                              onClick={() => void handleDeleteMark(savedRecord)}
                              className="px-2 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                            >
                              মুছুন
                            </button>
                          ) : (
                            <span className="text-[11px] text-[var(--muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ---------------- SUB-TAB 2: OFFICIAL RESULT SHEET GENERATOR ---------------- */}
      {subTab === 'sheet' && (
        <div className="space-y-4">
          <section className="card-box space-y-4 no-print">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="card-heading">অফিশিয়াল রেজাল্ট ও ট্যাবুলেশন শীট জেনারেটর</h2>
                <p className="text-xs text-[var(--muted)]">
                  সংরক্ষিত নম্বর ও গ্রেড থেকে সরকারি সিল ও স্বাক্ষরযুক্ত A4 রেজাল্ট শীট PDF এবং প্রিন্ট করুন
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={generatingPdf}
                  onClick={() => void handleDownloadResultPdf()}
                  className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {generatingPdf ? 'PDF তৈরি হচ্ছে...' : 'A4 পিডিএফ ডাউনলোড'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট করুন
                </button>
                <button
                  type="button"
                  onClick={() => exportMarksCsv(sheetMarks, 'fenchuganjttc-result-sheet')}
                  className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-filetype-csv" aria-hidden="true"></i> CSV
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="rsBatch">
                  ভর্তি ব্যাচ
                </label>
                <select
                  id="rsBatch"
                  className="form-select"
                  value={sheetBatchFilter}
                  onChange={(e) => setSheetBatchFilter(e.target.value)}
                >
                  <option value="all">সকল ব্যাচ</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.batchCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="rsCourse">
                  ট্রেড / কোর্স
                </label>
                <select
                  id="rsCourse"
                  className="form-select"
                  disabled={sheetBatchFilter !== 'all'}
                  value={sheetCourseFilter}
                  onChange={(e) => setSheetCourseFilter(e.target.value)}
                >
                  <option value="all">সকল কোর্স</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleBn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="rsScope">
                  ফলাফলের আওতা
                </label>
                <select
                  id="rsScope"
                  className="form-select"
                  value={sheetScope}
                  onChange={(e) =>
                    setSheetScope(e.target.value as 'all' | 'published' | 'passed')
                  }
                >
                  <option value="all">সকল মূল্যায়িত ({marks.length})</option>
                  <option value="published">শুধু প্রকাশিত ফলাফল</option>
                  <option value="passed">শুধু উত্তীর্ণ প্রশিক্ষণার্থী</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="rsOrient">
                  কাগজের মাপ (Orientation)
                </label>
                <select
                  id="rsOrient"
                  className="form-select"
                  value={sheetOrientation}
                  onChange={(e) =>
                    setSheetOrientation(e.target.value as 'portrait' | 'landscape')
                  }
                >
                  <option value="portrait">A4 পোর্ট্রেট (Portrait)</option>
                  <option value="landscape">A4 ল্যান্ডস্কেপ (Landscape)</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="form-label" htmlFor="rsTitle">
                  রেজাল্ট শীটের শিরোনাম (ঐচ্ছিক)
                </label>
                <input
                  id="rsTitle"
                  type="text"
                  className="form-control"
                  placeholder="স্বয়ংক্রিয় শিরোনাম"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="rsDate">
                  ফলাফল প্রকাশের তারিখ
                </label>
                <input
                  id="rsDate"
                  type="text"
                  className="form-control"
                  value={sheetDate}
                  onChange={(e) => setSheetDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="rsBoard">
                  মূল্যায়ন বোর্ড / কেন্দ্র
                </label>
                <input
                  id="rsBoard"
                  type="text"
                  className="form-control"
                  value={sheetExaminer}
                  onChange={(e) => setSheetExaminer(e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Live Printable A4 Result Tabulation Sheet */}
          <div className="sheet-preview-scroll">
            <div
              id="attendanceSheetA4"
              ref={resultSheetRef}
              className={
                sheetOrientation === 'landscape'
                  ? 'attendance-sheet-a4-landscape'
                  : 'attendance-sheet-a4'
              }
            >
              <div className="sheet-header">
                <img
                  src={settings.govtSealUrl || '/images/bd-seal.svg'}
                  alt="Govt Seal"
                  className="sheet-header-logo"
                />
                <div className="sheet-header-center">
                  <h3>{settings.govtHeaderLine1}</h3>
                  <h3>{settings.govtHeaderLine2}</h3>
                  <h2>{settings.instituteNameBn}</h2>
                  <p>
                    {settings.addressBn} · {settings.websiteUrl}
                  </p>
                  <div className="sheet-banner-title">
                    {sheetTitle.trim() ||
                      'চূড়ান্ত দক্ষতা মূল্যায়ন ও ফলাফল বিবরণী (RESULT TABULATION SHEET)'}
                  </div>
                </div>
                <img
                  src={settings.ttcLogoUrl || settings.govtSealUrl || '/images/bd-seal.svg'}
                  alt="Institute Logo"
                  className="sheet-header-logo"
                />
              </div>

              <div className="sheet-meta-bar tabular-nums">
                <div>
                  কোর্স:{' '}
                  {selectedSheetBatch?.courseName ||
                    courses.find((c) => c.id === sheetCourseFilter)?.titleBn ||
                    'সকল ট্রেড'}
                </div>
                <div>
                  ব্যাচ: {selectedSheetBatch?.title || 'সকল ব্যাচ'} (
                  {selectedSheetBatch?.batchCode || 'ALL'})
                </div>
                <div>তারিখ: {sheetDate}</div>
                <div>মূল্যায়ন বোর্ড: {sheetExaminer}</div>
                <div>
                  মোট পরীক্ষার্থী: {sheetMarks.length} জন (উত্তীর্ণ: {sheetPassedCount} জন)
                </div>
                <div>
                  পাসের হার: {sheetPassRate}% · সর্বোচ্চ নম্বর: {sheetHighest}/100
                </div>
              </div>

              {sheetMarks.length === 0 ? (
                <div className="text-center py-12 text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-lg">
                  নির্বাচিত ফিল্টারে কোনো ফলাফল রেকর্ড পাওয়া যায়নি। প্রথমে মার্ক এন্ট্রি ট্যাব থেকে নম্বর সংরক্ষণ করুন।
                </div>
              ) : (
                <table className="sheet-table">
                  <colgroup>
                    {SHEET_COLGROUPS.course_results.map((col) => (
                      <col key={col.key} style={{ width: `${col.widthPct}%` }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th>মেধা/ক্রম</th>
                      <th>রোল নং</th>
                      <th>প্রশিক্ষণার্থীর নাম</th>
                      <th>পিতার নাম</th>
                      <th>লিখিত (৩০)</th>
                      <th>প্র্যাকটিক্যাল (৫০)</th>
                      <th>মৌখিক (১০)</th>
                      <th>উপস্থিতি (১০)</th>
                      <th>মোট (১০০)</th>
                      <th>গ্রেড</th>
                      <th>ফলাফল</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheetMarks.map((m, idx) => (
                      <tr key={m.id}>
                        <td className="text-center tabular-nums font-bold">{idx + 1}</td>
                        <td className="text-center font-extrabold tabular-nums">
                          {m.traineeRef}
                        </td>
                        <td>
                          <div className="font-bold">{m.traineeNameBn}</div>
                          <div className="text-[9.5px] text-[#5b6b63]">{m.traineeNameEn}</div>
                        </td>
                        <td>{m.fatherNameBn || '—'}</td>
                        <td className="text-center tabular-nums">{m.writtenMarks}</td>
                        <td className="text-center tabular-nums">{m.practicalMarks}</td>
                        <td className="text-center tabular-nums">{m.vivaMarks}</td>
                        <td className="text-center tabular-nums">{m.attendanceMarks}</td>
                        <td className="text-center tabular-nums font-extrabold">
                          {m.totalMarks}
                        </td>
                        <td className="text-center font-bold">{m.grade}</td>
                        <td
                          className={`text-center font-extrabold ${
                            m.passed ? 'text-[#157347]' : 'text-[#b42318]'
                          }`}
                        >
                          {m.passed ? 'উত্তীর্ণ (Passed)' : 'অনুত্তীর্ণ'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="mt-3 p-2.5 rounded border border-[#cbd5d0] bg-[#fafbf9] text-[10.5px] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span>
                  গ্রেডিং নীতি: ৮০+ (A+), ৭০–৭৯ (A), ৬০–৬৯ (B), ৫০–৫৯ (Pass), ৫০-এর নিচে (F)
                </span>
                <span>
                  অনলাইন যাচাই: {settings.websiteUrl}/support?tab=verify
                </span>
              </div>

              <div className="sheet-sigs">
                <div className="sheet-sig-item">
                  {settings.instructorSignatureUrl ? (
                    <img
                      src={settings.instructorSignatureUrl}
                      alt="ট্রেড ইনস্ট্রাক্টরের স্বাক্ষর"
                      className="sig-slot-img"
                    />
                  ) : (
                    <div className="sig-slot-spacer"></div>
                  )}
                  <span>ট্রেড ইনস্ট্রাক্টরের স্বাক্ষর</span>
                </div>
                <div className="sheet-sig-item">
                  {settings.invigilatorSignatureUrl ? (
                    <img
                      src={settings.invigilatorSignatureUrl}
                      alt="পরীক্ষক / অ্যাসেসরের স্বাক্ষর"
                      className="sig-slot-img"
                    />
                  ) : (
                    <div className="sig-slot-spacer"></div>
                  )}
                  <span>অ্যাসেসর / পরীক্ষকের স্বাক্ষর</span>
                </div>
                <div className="sheet-sig-item">
                  {settings.principalSignatureUrl ? (
                    <img
                      src={settings.principalSignatureUrl}
                      alt="অধ্যক্ষের স্বাক্ষর ও সিল"
                      className="sig-slot-img"
                    />
                  ) : (
                    <div className="sig-slot-spacer"></div>
                  )}
                  <span>অধ্যক্ষের স্বাক্ষর ও সিল</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
