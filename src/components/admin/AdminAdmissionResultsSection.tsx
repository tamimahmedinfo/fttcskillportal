import { useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { SHEET_COLGROUPS } from '../../data/bulkDocuments';
import { exportElementToA4Pdf } from '../../utils/pdfExport';
import {
  OfficialResultNoticeSheet,
  toBnNumberPadded,
} from '../OfficialResultNoticeSheet';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type {
  AdmissionBatch,
  AdmissionExamResultRecord,
  AdmissionExamResultStatus,
  AdmissionNoticeInstruction,
  AdmissionNoticeSheet,
  ApplicationRecord,
  CourseItem,
  SiteSettings,
} from '../../types';

interface AdminAdmissionResultsSectionProps {
  token: string;
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  admissionResults: AdmissionExamResultRecord[];
  admissionNotices: AdmissionNoticeSheet[];
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

interface DraftAdmissionRow {
  applicantRef: string;
  writtenScore: number;
  practicalVivaScore: number;
  resultStatus: AdmissionExamResultStatus;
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

function autoStatusFromTotal(total: number): AdmissionExamResultStatus {
  if (total >= 60) return 'নির্বাচিত (Merit)';
  if (total >= 40) return 'অপেক্ষমাণ (Waiting)';
  return 'অকৃতকার্য';
}

function matchesBatch(app: ApplicationRecord, batch: AdmissionBatch): boolean {
  if (app.batchId && app.batchId === batch.id) return true;
  if (!app.batchId && app.batch && app.batch === batch.title) return true;
  if (!app.batchId && !app.batch && app.courseId === batch.courseId) return true;
  return false;
}

function matchesResultBatch(rec: AdmissionExamResultRecord, batch: AdmissionBatch): boolean {
  if (rec.batchId && rec.batchId === batch.id) return true;
  if (!rec.batchId && rec.batchTitle && rec.batchTitle === batch.title) return true;
  if (!rec.batchId && !rec.batchTitle && rec.courseId === batch.courseId) return true;
  return false;
}

function parseRollList(text: string): string[] {
  return text
    .split(/[\s,;\n\r]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

const DEFAULT_INSTRUCTIONS: AdmissionNoticeInstruction[] = [
  {
    label: '১. ভর্তির সময়সীমা:',
    text: 'আগামী ২৭ অক্টোবর ২০২৬ খ্রি. দুপুর ০৪:০০ ঘটিকার মধ্যে ভর্তি প্রক্রিয়া সম্পন্ন করতে হবে।',
  },
  {
    label: '২. রেজিস্ট্রেশন:',
    text: 'ভর্তি-ইচ্ছুক নির্বাচিত প্রশিক্ষণার্থীদের আবশ্যিকভাবে BMET-OEP পোর্টালে (https://employee.oep.gov.bd) রেজিস্ট্রেশন সম্পন্ন করতে হবে।',
  },
  {
    label: '৩. প্রয়োজনীয় কাগজপত্র:',
    text: 'ভর্তির সময় মূল বিজ্ঞপ্তিতে উল্লেখিত এবং ভাইভা বোর্ডে প্রদর্শিত সকল মূল কাগজপত্র প্রদর্শন করতে হবে।',
  },
  {
    label: '৪. ক্লাস শুরু:',
    text: 'আগামী ২৮ অক্টোবর ২০২৬ খ্রি. হতে যথারীতি ক্লাস শুরু হবে।',
  },
];

const DEFAULT_CC_TEXT = [
  '১. পরিচালক, প্রশিক্ষণ পরিচালনা, বিএমইটি, ঢাকা।',
  '২. প্রকল্প পরিচালক, “দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান” শীর্ষক প্রকল্প, বিএমইটি, ঢাকা।',
  '৩. ইনচার্জ, অত্র প্রতিষ্ঠান।',
  '৪. নোটিশ বোর্ড / আইটি শাখা, অত্র প্রতিষ্ঠান (ওয়েবসাইট ও ফেসবুক পেজে প্রকাশের অনুরোধসহ)।',
  '৫. অফিস নথি।',
].join('\n');

export function AdminAdmissionResultsSection({
  token,
  applications,
  courses,
  batches,
  admissionResults,
  admissionNotices,
  settings,
  onRefresh,
  onDownloadCsv,
}: AdminAdmissionResultsSectionProps) {
  const [subTab, setSubTab] = useState<'entry' | 'notice' | 'sheet'>('notice');

  // Entry filters & drafts
  const [entryBatchFilter, setEntryBatchFilter] = useState('all');
  const [entryCourseFilter, setEntryCourseFilter] = useState('all');
  const [entryScope, setEntryScope] = useState<'all' | 'অপেক্ষমাণ' | 'নির্বাচিত'>('all');
  const [entrySearch, setEntrySearch] = useState('');
  const [syncAppStatus, setSyncAppStatus] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, DraftAdmissionRow>>({});
  const [savingBulk, setSavingBulk] = useState(false);
  const [bulkDeletingResults, setBulkDeletingResults] = useState(false);
  const [bulkDeletingNotices, setBulkDeletingNotices] = useState(false);

  // Single-applicant quick entry
  const [showSingleForm, setShowSingleForm] = useState(false);
  const [singleRef, setSingleRef] = useState('');
  const [singleWritten, setSingleWritten] = useState('38');
  const [singleViva, setSingleViva] = useState('36');
  const [singleStatus, setSingleStatus] =
    useState<AdmissionExamResultStatus>('নির্বাচিত (Merit)');
  const [singlePublished, setSinglePublished] = useState(true);
  const [singleRemarks, setSingleRemarks] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  // Official Roll Result Notice Builder state
  const [noticeId, setNoticeId] = useState<string>(admissionNotices[0]?.id || '');
  const [noticeBatchId, setNoticeBatchId] = useState<string>(
    admissionNotices[0]?.batchId || batches[0]?.id || 'all'
  );
  const [noticeCourseId, setNoticeCourseId] = useState<string>(
    admissionNotices[0]?.courseId || courses[0]?.id || 'driving-auto'
  );
  const [noticeCourseTitle, setNoticeCourseTitle] = useState(
    admissionNotices[0]?.courseTitle || 'ড্রাইভিং উইথ অটোমেকানিক্স'
  );
  const [noticeProjectTitle, setNoticeProjectTitle] = useState(
    admissionNotices[0]?.projectTitle ||
      'দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান'
  );
  const [noticeMemoNo, setNoticeMemoNo] = useState(
    admissionNotices[0]?.memoNo || '৪৯.০১.২২৬৬.০০৩.১৮.২৬/৫১৫'
  );
  const [noticeDateBn, setNoticeDateBn] = useState(
    admissionNotices[0]?.noticeDateBn || '২৬-১০-২০২৬ খ্রি.'
  );
  const [noticeOfficeHeadline, setNoticeOfficeHeadline] = useState(
    admissionNotices[0]?.officeHeadline || 'অধ্যক্ষের কার্যালয়'
  );
  const [noticeContactLine, setNoticeContactLine] = useState(
    admissionNotices[0]?.officeContactLine ||
      'ওয়েব: www.fenchuganjttc.gov.bd, ফেসবুক: fb.com/fenchuganjttc'
  );
  const [noticeSlogan1, setNoticeSlogan1] = useState(
    admissionNotices[0]?.leftSloganLine1 || 'দক্ষতা নিয়ে যাবো বিদেশ'
  );
  const [noticeSlogan2, setNoticeSlogan2] = useState(
    admissionNotices[0]?.leftSloganLine2 || 'রেমিটেন্স দিয়ে গড়ব স্বদেশ'
  );
  const [noticeIntroText, setNoticeIntroText] = useState(
    admissionNotices[0]?.introText ||
      'অদ্য ২৬-১০-২০২৬ খ্রি. তারিখে “দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান” শীর্ষক প্রকল্পের আওতায় অত্র প্রতিষ্ঠানে "ড্রাইভিং উইথ অটোমেকানিক্স" কোর্সে ভর্তির লক্ষ্যে অনুষ্ঠিত ভর্তি পরীক্ষা ও ভর্তি কমিটির সুপারিশের ভিত্তিতে নিম্নলিখিত রোল নম্বরধারী প্রার্থীদের চূড়ান্তভাবে নির্বাচিত ঘোষণা করা হলোঃ'
  );
  const [morningMeritText, setMorningMeritText] = useState(
    (admissionNotices[0]?.morningMeritRolls || []).join(', ')
  );
  const [morningWaitText, setMorningWaitText] = useState(
    (admissionNotices[0]?.morningWaitingRolls || []).join(', ')
  );
  const [afternoonMeritText, setAfternoonMeritText] = useState(
    (admissionNotices[0]?.afternoonMeritRolls || []).join(', ')
  );
  const [afternoonWaitText, setAfternoonWaitText] = useState(
    (admissionNotices[0]?.afternoonWaitingRolls || []).join(', ')
  );
  const [noticeInstructions, setNoticeInstructions] = useState<AdmissionNoticeInstruction[]>(
    admissionNotices[0]?.instructions || DEFAULT_INSTRUCTIONS
  );
  const [noticePrincipalName, setNoticePrincipalName] = useState(
    admissionNotices[0]?.principalName || 'মোঃ শাহ জালাল'
  );
  const [noticePrincipalDesig, setNoticePrincipalDesig] = useState(
    admissionNotices[0]?.principalDesignation || 'অধ্যক্ষ'
  );
  const [noticeCcText, setNoticeCcText] = useState(
    admissionNotices[0]?.ccList ? admissionNotices[0].ccList.join('\n') : DEFAULT_CC_TEXT
  );
  const [noticePublished, setNoticePublished] = useState(
    admissionNotices[0]?.published ?? true
  );
  const [savingNotice, setSavingNotice] = useState(false);
  const [generatingNoticePdf, setGeneratingNoticePdf] = useState(false);
  const noticeSheetRef = useRef<HTMLDivElement | null>(null);

  // Printable A4 Result Sheet controls
  const [sheetBatchFilter, setSheetBatchFilter] = useState('all');
  const [sheetCourseFilter, setSheetCourseFilter] = useState('all');
  const [sheetScope, setSheetScope] = useState<
    'all' | 'published' | 'merit' | 'merit_waiting'
  >('all');
  const [sheetOrientation, setSheetOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [sheetTitle, setSheetTitle] = useState('');
  const [sheetDate, setSheetDate] = useState(() => getTodayDateISO());
  const [sheetCommittee, setSheetCommittee] = useState('ভর্তি পরীক্ষা ও বাছাই কমিটি, ফেঞ্চুগঞ্জ টিটিসি');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const resultSheetRef = useRef<HTMLDivElement | null>(null);

  const resultsByRef = useMemo(() => {
    const map = new Map<string, AdmissionExamResultRecord>();
    for (const r of admissionResults) {
      map.set(r.applicantRef.toUpperCase(), r);
    }
    return map;
  }, [admissionResults]);

  const selectedEntryBatch = useMemo(
    () => batches.find((b) => b.id === entryBatchFilter) || null,
    [batches, entryBatchFilter]
  );

  const filteredApplicants = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (entryScope !== 'all' && a.appStatus !== entryScope) return false;
      if (selectedEntryBatch && !matchesBatch(a, selectedEntryBatch)) return false;
      if (
        !selectedEntryBatch &&
        entryCourseFilter !== 'all' &&
        a.courseId !== entryCourseFilter
      ) {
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

  const visibleResultIds = useMemo(
    () =>
      filteredApplicants
        .map((a) => resultsByRef.get(a.ref.toUpperCase())?.id)
        .filter((id): id is string => Boolean(id)),
    [filteredApplicants, resultsByRef]
  );
  const resultSelection = useBulkSelection(visibleResultIds);

  const visibleNoticeIds = useMemo(() => admissionNotices.map((n) => n.id), [admissionNotices]);
  const noticeSelection = useBulkSelection(visibleNoticeIds);

  useEffect(() => {
    const initial: Record<string, DraftAdmissionRow> = {};
    for (const app of applications) {
      const key = app.ref.toUpperCase();
      const existing = resultsByRef.get(key);
      initial[key] = {
        applicantRef: app.ref,
        writtenScore: existing?.writtenScore ?? 0,
        practicalVivaScore: existing?.practicalVivaScore ?? 0,
        resultStatus:
          existing?.resultStatus ??
          (app.appStatus === 'নির্বাচিত'
            ? 'নির্বাচিত (Merit)'
            : app.appStatus === 'বাতিল' || app.appStatus === 'রিজেক্ট তালিকায় স্থান প্রাপ্ত'
              ? 'অকৃতকার্য'
              : 'অপেক্ষমাণ (Waiting)'),
        published: existing?.published ?? false,
        remarks: existing?.remarks ?? '',
      };
    }
    setDrafts(initial);
  }, [applications, resultsByRef]);

  function getDraft(app: ApplicationRecord): DraftAdmissionRow {
    const key = app.ref.toUpperCase();
    if (drafts[key]) return drafts[key];
    const existing = resultsByRef.get(key);
    return {
      applicantRef: app.ref,
      writtenScore: existing?.writtenScore ?? 0,
      practicalVivaScore: existing?.practicalVivaScore ?? 0,
      resultStatus: existing?.resultStatus ?? 'অপেক্ষমাণ (Waiting)',
      published: existing?.published ?? false,
      remarks: existing?.remarks ?? '',
    };
  }

  function updateDraft(ref: string, patch: Partial<DraftAdmissionRow>) {
    const key = ref.toUpperCase();
    setDrafts((prev) => {
      const curr = prev[key] || {
        applicantRef: ref,
        writtenScore: 0,
        practicalVivaScore: 0,
        resultStatus: 'অপেক্ষমাণ (Waiting)' as AdmissionExamResultStatus,
        published: false,
        remarks: '',
      };
      return {
        ...prev,
        [key]: { ...curr, ...patch },
      };
    });
  }

  // Live merit preview rank for visible filtered rows
  const liveMeritPreviewByRef = useMemo(() => {
    const map = new Map<string, number>();
    const passing = filteredApplicants
      .map((app) => {
        const d = getDraft(app);
        const total =
          clampScore(d.writtenScore, 50) + clampScore(d.practicalVivaScore, 50);
        return {
          refKey: app.ref.toUpperCase(),
          written: clampScore(d.writtenScore, 50),
          total,
          status: d.resultStatus,
        };
      })
      .filter((x) => x.status !== 'অকৃতকার্য' && x.total >= 40)
      .sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        if (b.written !== a.written) return b.written - a.written;
        return a.refKey.localeCompare(b.refKey);
      });
    passing.forEach((item, idx) => {
      map.set(item.refKey, idx + 1);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredApplicants, drafts]);

  async function handleAutoRankFiltered() {
    if (filteredApplicants.length === 0) return;

    const targetCourse = courses.find((c) => c.id === entryCourseFilter);
    const seatCap = selectedEntryBatch?.seats || targetCourse?.seats || 30;

    const scored = filteredApplicants
      .map((app) => {
        const d = getDraft(app);
        const w = clampScore(d.writtenScore, 50);
        const v = clampScore(d.practicalVivaScore, 50);
        return {
          app,
          w,
          v,
          total: w + v,
        };
      })
      .sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        if (b.w !== a.w) return b.w - a.w;
        return a.app.ref.localeCompare(b.app.ref);
      });

    let meritAssigned = 0;
    let waitingAssigned = 0;
    let failedAssigned = 0;

    setDrafts((prev) => {
      const next = { ...prev };
      for (const row of scored) {
        const key = row.app.ref.toUpperCase();
        const curr = next[key] || getDraft(row.app);
        let status: AdmissionExamResultStatus;
        if (row.total < 40) {
          status = 'অকৃতকার্য';
          failedAssigned++;
        } else if (meritAssigned < seatCap) {
          status = 'নির্বাচিত (Merit)';
          meritAssigned++;
        } else {
          status = 'অপেক্ষমাণ (Waiting)';
          waitingAssigned++;
        }
        next[key] = { ...curr, resultStatus: status };
      }
      return next;
    });

    await Swal.fire({
      icon: 'info',
      title: 'স্বয়ংক্রিয় মেধাতালিকা প্রস্তুত',
      text: `আসন ক্ষমতা (${seatCap}টি) ও পাসের নম্বর (৪০+) অনুযায়ী নির্বাচিত: ${meritAssigned} জন, অপেক্ষমাণ: ${waitingAssigned} জন, অকৃতকার্য: ${failedAssigned} জন নির্ধারণ করা হয়েছে। সংরক্ষণ করতে "সব সংরক্ষণ করুন" বাটনে ক্লিক করুন।`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  async function handleSaveBulk(forcePublish?: boolean) {
    if (filteredApplicants.length === 0) return;
    setSavingBulk(true);
    try {
      const entries = filteredApplicants.map((app) => {
        const d = getDraft(app);
        return {
          applicantRef: app.ref,
          applicantNameBn: app.nameBn,
          applicantNameEn: app.nameEn,
          fatherNameBn: app.fnameBn,
          courseId: app.courseId,
          courseName: app.courseName,
          batchId: app.batchId,
          batchTitle: app.batch,
          shift: app.shift,
          writtenScore: clampScore(d.writtenScore, 50),
          practicalVivaScore: clampScore(d.practicalVivaScore, 50),
          resultStatus: d.resultStatus,
          published: typeof forcePublish === 'boolean' ? forcePublish : d.published,
          remarks: d.remarks,
        };
      });

      const res = await fetch('/api/admin/admission-results/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ entries, syncAppStatus }),
      });

      const json = (await res.json()) as {
        status: string;
        savedCount?: number;
        smsSentCount?: number;
        message?: string;
      };

      if (res.ok && json.status === 'success') {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: forcePublish
            ? 'ভর্তি পরীক্ষার ফলাফল প্রকাশিত হয়েছে'
            : 'ভর্তি পরীক্ষার নম্বর সংরক্ষিত হয়েছে',
          text: `${json.savedCount ?? entries.length} জন পরীক্ষার্থীর ফলাফল ও মেধাক্রম হালনাগাদ করা হয়েছে।${
            json.smsSentCount && json.smsSentCount > 0
              ? ` (${json.smsSentCount} জন নির্বাচিত পরীক্ষার্থীকে স্বয়ংক্রিয় SMS পাঠানো হয়েছে।)`
              : ''
          }`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'ফলাফল সংরক্ষণ করা যায়নি।',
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
      const res = await fetch('/api/admin/admission-results', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          applicantRef: singleRef.trim().toUpperCase(),
          applicantNameBn: matched?.nameBn,
          applicantNameEn: matched?.nameEn,
          fatherNameBn: matched?.fnameBn,
          courseId: matched?.courseId,
          courseName: matched?.courseName,
          batchId: matched?.batchId,
          batchTitle: matched?.batch,
          shift: matched?.shift,
          writtenScore: clampScore(Number(singleWritten), 50),
          practicalVivaScore: clampScore(Number(singleViva), 50),
          resultStatus: singleStatus,
          published: singlePublished,
          remarks: singleRemarks.trim(),
          syncAppStatus,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        autoSms?: { mobile: string; status: string } | null;
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        setShowSingleForm(false);
        setSingleRef('');
        setSingleRemarks('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'ভর্তি পরীক্ষার ফলাফল সংরক্ষিত হয়েছে',
          text: json.autoSms
            ? `${json.autoSms.mobile} নম্বরে স্বয়ংক্রিয় মেধাতালিকা SMS (${json.autoSms.status}) পাঠানো হয়েছে।`
            : undefined,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'ফলাফল সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingSingle(false);
    }
  }

  async function handleDeleteRecord(record: AdmissionExamResultRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${record.applicantRef}-এর ভর্তি পরীক্ষার ফলাফল মুছবেন?`,
      text: `${record.applicantNameBn}-এর সংরক্ষিত ভর্তি পরীক্ষার নম্বর ও মেধাক্রম মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/admission-results/${encodeURIComponent(record.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await onRefresh();
  }

  async function handleBulkDeleteResults() {
    if (resultSelection.selectedCount === 0) return;
    setBulkDeletingResults(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: resultSelection.selectedIds,
        labelBn: 'ভর্তি পরীক্ষার ফলাফল',
        getUrl: (id) => `/api/admin/admission-results/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        resultSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeletingResults(false);
    }
  }

  // Printable sheet dataset
  const selectedSheetBatch = useMemo(
    () => batches.find((b) => b.id === sheetBatchFilter) || null,
    [batches, sheetBatchFilter]
  );

  const sheetRows = useMemo(() => {
    return admissionResults
      .filter((r) => {
        if (selectedSheetBatch && !matchesResultBatch(r, selectedSheetBatch)) return false;
        if (
          !selectedSheetBatch &&
          sheetCourseFilter !== 'all' &&
          r.courseId !== sheetCourseFilter
        ) {
          return false;
        }
        if (sheetScope === 'published' && !r.published) return false;
        if (sheetScope === 'merit' && r.resultStatus !== 'নির্বাচিত (Merit)') return false;
        if (
          sheetScope === 'merit_waiting' &&
          r.resultStatus !== 'নির্বাচিত (Merit)' &&
          r.resultStatus !== 'অপেক্ষমাণ (Waiting)'
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rankA = a.meritRank ?? 99999;
        const rankB = b.meritRank ?? 99999;
        if (rankA !== rankB) return rankA - rankB;
        return b.totalScore - a.totalScore;
      });
  }, [admissionResults, selectedSheetBatch, sheetCourseFilter, sheetScope]);

  const sheetMeritCount = sheetRows.filter(
    (r) => r.resultStatus === 'নির্বাচিত (Merit)'
  ).length;
  const sheetWaitingCount = sheetRows.filter(
    (r) => r.resultStatus === 'অপেক্ষমাণ (Waiting)'
  ).length;
  const sheetHighest =
    sheetRows.length > 0 ? Math.max(...sheetRows.map((r) => r.totalScore)) : 0;

  // Overall KPI metrics
  const meritCount = admissionResults.filter(
    (r) => r.resultStatus === 'নির্বাচিত (Merit)'
  ).length;
  const waitingCount = admissionResults.filter(
    (r) => r.resultStatus === 'অপেক্ষমাণ (Waiting)'
  ).length;
  const publishedCount = admissionResults.filter((r) => r.published).length;

  async function handleDownloadResultPdf() {
    if (!resultSheetRef.current) return;
    setGeneratingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: resultSheetRef.current,
        filename: `FenchuganjTTC-Admission-Result-Sheet-${sheetDate}.pdf`,
        orientation: sheetOrientation,
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `ভর্তি পরীক্ষার ফলাফল ও মেধাতালিকা — ${sheetDate}`,
      });
    } catch (err) {
      console.error('Admission result sheet PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  function exportCsv(list: AdmissionExamResultRecord[], prefix: string) {
    onDownloadCsv(
      `${prefix}-${getTodayDateISO()}.csv`,
      [
        'Merit Rank',
        'Applicant Roll',
        'Name (Bn)',
        'Name (En)',
        'Father Name',
        'Course',
        'Batch',
        'Shift',
        'Written (50)',
        'Viva/Practical (50)',
        'Total (100)',
        'Status',
        'Published',
        'Remarks',
      ],
      list.map((r) => [
        r.meritRank ?? '-',
        r.applicantRef,
        r.applicantNameBn,
        r.applicantNameEn,
        r.fatherNameBn,
        r.courseName,
        r.batchTitle,
        r.shift,
        r.writtenScore,
        r.practicalVivaScore,
        r.totalScore,
        r.resultStatus,
        r.published ? 'Yes' : 'No',
        r.remarks || '',
      ])
    );
  }

  function loadNoticeIntoEditor(n: AdmissionNoticeSheet) {
    setNoticeId(n.id);
    setNoticeBatchId(n.batchId || 'all');
    setNoticeCourseId(n.courseId || 'driving-auto');
    setNoticeCourseTitle(n.courseTitle);
    setNoticeProjectTitle(n.projectTitle);
    setNoticeMemoNo(n.memoNo);
    setNoticeDateBn(n.noticeDateBn);
    setNoticeOfficeHeadline(n.officeHeadline);
    setNoticeContactLine(n.officeContactLine);
    setNoticeSlogan1(n.leftSloganLine1);
    setNoticeSlogan2(n.leftSloganLine2);
    setNoticeIntroText(n.introText);
    setMorningMeritText(n.morningMeritRolls.join(', '));
    setMorningWaitText(n.morningWaitingRolls.join(', '));
    setAfternoonMeritText(n.afternoonMeritRolls.join(', '));
    setAfternoonWaitText(n.afternoonWaitingRolls.join(', '));
    setNoticeInstructions(n.instructions.length > 0 ? n.instructions : DEFAULT_INSTRUCTIONS);
    setNoticePrincipalName(n.principalName);
    setNoticePrincipalDesig(n.principalDesignation);
    setNoticeCcText(n.ccList.join('\n'));
    setNoticePublished(n.published);
  }

  function startNewNoticeDraft() {
    const chosenBatch = batches.find((b) => b.id === noticeBatchId);
    const chosenCourse =
      courses.find((c) => c.id === (chosenBatch?.courseId || noticeCourseId)) || courses[0];
    const courseName = chosenBatch?.courseName || chosenCourse?.titleBn || 'ড্রাইভিং উইথ অটোমেকানিক্স';
    setNoticeId('');
    setNoticeCourseTitle(courseName);
    setNoticeIntroText(
      `অদ্য ${noticeDateBn} তারিখে “${noticeProjectTitle}” শীর্ষক প্রকল্পের আওতায় অত্র প্রতিষ্ঠানে "${courseName}" কোর্সে ভর্তির লক্ষ্যে অনুষ্ঠিত ভর্তি পরীক্ষা ও ভর্তি কমিটির সুপারিশের ভিত্তিতে নিম্নলিখিত রোল নম্বরধারী প্রার্থীদের চূড়ান্তভাবে নির্বাচিত ঘোষণা করা হলোঃ`
    );
  }

  function handleSyncRollsFromDb() {
    const targetBatch = batches.find((b) => b.id === noticeBatchId) || null;
    const targetCourse = courses.find((c) => c.id === noticeCourseId) || null;
    const courseName =
      targetBatch?.courseName || targetCourse?.titleBn || noticeCourseTitle;
    setNoticeCourseTitle(courseName);

    const matchingResults = admissionResults.filter((r) => {
      if (targetBatch) return matchesResultBatch(r, targetBatch);
      if (noticeCourseId !== 'all') return r.courseId === noticeCourseId;
      return true;
    });

    const mMerit: string[] = [];
    const mWait: string[] = [];
    const aMerit: string[] = [];
    const aWait: string[] = [];

    if (matchingResults.length > 0) {
      const sorted = [...matchingResults].sort((a, b) => {
        const ra = a.meritRank ?? 99999;
        const rb = b.meritRank ?? 99999;
        if (ra !== rb) return ra - rb;
        return b.totalScore - a.totalScore;
      });
      for (const r of sorted) {
        const isAfternoon =
          r.shift.includes('বিকাল') ||
          r.shift.toLowerCase().includes('afternoon') ||
          r.shift.toLowerCase().includes('evening');
        if (r.resultStatus === 'নির্বাচিত (Merit)') {
          if (isAfternoon) aMerit.push(r.applicantRef);
          else mMerit.push(r.applicantRef);
        } else if (r.resultStatus === 'অপেক্ষমাণ (Waiting)') {
          if (isAfternoon) aWait.push(r.applicantRef);
          else mWait.push(r.applicantRef);
        }
      }
    } else {
      // Fall back to applications matching the batch/course
      const matchingApps = applications.filter((a) => {
        if (targetBatch) return matchesBatch(a, targetBatch);
        if (noticeCourseId !== 'all') return a.courseId === noticeCourseId;
        return true;
      });
      for (const a of matchingApps) {
        const isAfternoon =
          a.shift.includes('বিকাল') ||
          a.shift.toLowerCase().includes('afternoon') ||
          a.shift.toLowerCase().includes('evening');
        if (a.appStatus === 'নির্বাচিত') {
          if (isAfternoon) aMerit.push(a.ref);
          else mMerit.push(a.ref);
        } else if (a.appStatus === 'অপেক্ষমাণ') {
          if (isAfternoon) aWait.push(a.ref);
          else mWait.push(a.ref);
        }
      }
    }

    setMorningMeritText(mMerit.join(', '));
    setMorningWaitText(mWait.join(', '));
    setAfternoonMeritText(aMerit.join(', '));
    setAfternoonWaitText(aWait.join(', '));

    void Swal.fire({
      icon: 'success',
      title: 'ডাটাবেস থেকে রোল নম্বর লোড হয়েছে',
      text: `সকাল (নির্বাচিত ${mMerit.length}, অপেক্ষমাণ ${mWait.length}) ও বিকাল (নির্বাচিত ${aMerit.length}, অপেক্ষমাণ ${aWait.length}) রোল লোড করা হয়েছে।`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  function handleLoadSampleCircularRolls() {
    setNoticeCourseTitle('ড্রাইভিং উইথ অটোমেকানিক্স');
    setNoticeProjectTitle('দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান');
    setMorningMeritText(
      'DBP-008, DBP-050, DBP-103, DBP-174, DBP-216, DBP-034, DBP-094, DBP-025, DBP-036, DBP-085, DBP-117, DBP-132, DBP-144, DBP-147, DBP-157, DBP-164, DBP-210, DBP-229, DBP-232, DBP-233'
    );
    setMorningWaitText('DBP-299, DBP-102, DBP-161, DBP-181, DBP-121');
    setAfternoonMeritText(
      'DBP-028, DBP-096, DBP-163, DBP-165, DBP-188, DBP-037, DBP-099, DBP-112, DBP-151, DBP-191, DBP-205, DBP-220, DBP-259, DBP-265, DBP-287, DBP-293, DBP-294, DBP-298, DBP-322, DBP-323'
    );
    setAfternoonWaitText('DBP-224, DBP-005, DBP-018, DBP-071, DBP-075');
  }

  const currentNoticeDraft: AdmissionNoticeSheet = useMemo(
    () => ({
      id: noticeId || 'preview',
      batchId: noticeBatchId !== 'all' ? noticeBatchId : undefined,
      courseId: noticeCourseId !== 'all' ? noticeCourseId : undefined,
      courseTitle: noticeCourseTitle,
      projectTitle: noticeProjectTitle,
      memoNo: noticeMemoNo,
      noticeDateBn,
      officeHeadline: noticeOfficeHeadline,
      officeContactLine: noticeContactLine,
      leftSloganLine1: noticeSlogan1,
      leftSloganLine2: noticeSlogan2,
      introText: noticeIntroText,
      morningMeritRolls: parseRollList(morningMeritText),
      morningWaitingRolls: parseRollList(morningWaitText),
      afternoonMeritRolls: parseRollList(afternoonMeritText),
      afternoonWaitingRolls: parseRollList(afternoonWaitText),
      instructions: noticeInstructions,
      principalName: noticePrincipalName,
      principalDesignation: noticePrincipalDesig,
      ccList: noticeCcText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      published: noticePublished,
      updatedAt: '',
    }),
    [
      noticeId,
      noticeBatchId,
      noticeCourseId,
      noticeCourseTitle,
      noticeProjectTitle,
      noticeMemoNo,
      noticeDateBn,
      noticeOfficeHeadline,
      noticeContactLine,
      noticeSlogan1,
      noticeSlogan2,
      noticeIntroText,
      morningMeritText,
      morningWaitText,
      afternoonMeritText,
      afternoonWaitText,
      noticeInstructions,
      noticePrincipalName,
      noticePrincipalDesig,
      noticeCcText,
      noticePublished,
    ]
  );

  async function handleSaveOfficialNotice() {
    if (!noticeCourseTitle.trim() || !noticeMemoNo.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'কোর্সের নাম এবং স্মারক নং লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSavingNotice(true);
    try {
      const res = await fetch('/api/admin/admission-notices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...currentNoticeDraft,
          id: noticeId || undefined,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        notice?: AdmissionNoticeSheet;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.notice) {
        setNoticeId(json.notice.id);
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: noticePublished
            ? 'অফিশিয়াল ফলাফল নোটিশ সংরক্ষিত ও প্রকাশিত হয়েছে'
            : 'অফিশিয়াল ফলাফল নোটিশ সংরক্ষিত হয়েছে',
          text: 'এখন প্রিন্ট/পিডিএফ ডাউনলোড করতে পারবেন অথবা পাবলিক পোর্টালে সবাই দেখতে পারবে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'নোটিশ সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingNotice(false);
    }
  }

  async function handleDeleteOfficialNotice(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'সংরক্ষিত ফলাফল নোটিশ মুছবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/admission-notices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setNoticeId('');
    await onRefresh();
  }

  async function handleBulkDeleteNotices() {
    if (noticeSelection.selectedCount === 0) return;
    setBulkDeletingNotices(true);
    try {
      const deletedSet = new Set(noticeSelection.selectedIds);
      const result = await confirmAndRunBulkDelete({
        token,
        ids: noticeSelection.selectedIds,
        labelBn: 'ফলাফল নোটিশ',
        getUrl: (id) => `/api/admin/admission-notices/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (noticeId && deletedSet.has(noticeId)) setNoticeId('');
        noticeSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeletingNotices(false);
    }
  }

  async function handleDownloadNoticePdf() {
    if (!noticeSheetRef.current) return;
    setGeneratingNoticePdf(true);
    try {
      await exportElementToA4Pdf({
        element: noticeSheetRef.current,
        filename: `FenchuganjTTC-Official-Admission-Result-${getTodayDateISO()}.pdf`,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `অফিশিয়াল ভর্তি ফলাফল নোটিশ — ${noticeCourseTitle}`,
      });
    } catch (err) {
      console.error('Official notice PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingNoticePdf(false);
    }
  }

  const singleTotal =
    clampScore(Number(singleWritten), 50) + clampScore(Number(singleViva), 50);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট ভর্তি পরীক্ষার্থী</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {admissionResults.length} জন
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">নির্বাচিত (Merit)</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {meritCount} জন
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">অপেক্ষমাণ (Waiting)</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {waitingCount} জন
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">প্রকাশিত ফলাফল</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {publishedCount} জন
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('notice')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
              subTab === 'notice'
                ? 'bg-white text-[var(--green-900)] shadow-sm'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            <i className="bi bi-file-earmark-text-fill mr-1.5" aria-hidden="true"></i>
            অফিশিয়াল চূড়ান্ত ফলাফল নোটিশ (রোল শীট)
          </button>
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
            নম্বর এন্ট্রি ও মেধাতালিকা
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
            নম্বরসহ ট্যাবুলেশন শীট (PDF / প্রিন্ট)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/results?tab=admission"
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

      {/* Single-applicant Quick Entry */}
      {showSingleForm && (
        <section className="card-box space-y-3 border-[#c5dfd2] bg-[#f8fcfa] no-print">
          <div>
            <h3 className="card-heading text-base">একক ভর্তি পরীক্ষার নম্বর এন্ট্রি / হালনাগাদ</h3>
            <p className="text-xs text-[var(--muted)]">
              লিখিত ভর্তি পরীক্ষা (৫০) ও সাক্ষাৎকার/ব্যবহারিক (৫০) — মোট ১০০ নম্বরের ভিত্তিতে মেধাক্রম ও নির্বাচন নির্ধারণ করুন
            </p>
          </div>
          <form onSubmit={(e) => void handleSaveSingle(e)} className="space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="lg:col-span-2">
                <label className="form-label" htmlFor="admSgRef">
                  আবেদনকারী নির্বাচন করুন <span className="req">*</span>
                </label>
                <select
                  id="admSgRef"
                  className="form-select"
                  required
                  value={singleRef}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSingleRef(val);
                    const ex = resultsByRef.get(val.toUpperCase());
                    if (ex) {
                      setSingleWritten(String(ex.writtenScore));
                      setSingleViva(String(ex.practicalVivaScore));
                      setSingleStatus(ex.resultStatus);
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
                <label className="form-label" htmlFor="admSgW">
                  লিখিত (০–৫০)
                </label>
                <input
                  id="admSgW"
                  type="number"
                  min={0}
                  max={50}
                  className="form-control tabular-nums"
                  value={singleWritten}
                  onChange={(e) => {
                    const w = clampScore(Number(e.target.value), 50);
                    setSingleWritten(String(w));
                    setSingleStatus(
                      autoStatusFromTotal(w + clampScore(Number(singleViva), 50))
                    );
                  }}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="admSgV">
                  মৌখিক / ব্যবহারিক (০–৫০)
                </label>
                <input
                  id="admSgV"
                  type="number"
                  min={0}
                  max={50}
                  className="form-control tabular-nums"
                  value={singleViva}
                  onChange={(e) => {
                    const v = clampScore(Number(e.target.value), 50);
                    setSingleViva(String(v));
                    setSingleStatus(
                      autoStatusFromTotal(clampScore(Number(singleWritten), 50) + v)
                    );
                  }}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="admSgSt">
                  ফলাফলের অবস্থা
                </label>
                <select
                  id="admSgSt"
                  className="form-select"
                  value={singleStatus}
                  onChange={(e) =>
                    setSingleStatus(e.target.value as AdmissionExamResultStatus)
                  }
                >
                  <option value="নির্বাচিত (Merit)">নির্বাচিত (Merit)</option>
                  <option value="অপেক্ষমাণ (Waiting)">অপেক্ষমাণ (Waiting)</option>
                  <option value="অকৃতকার্য">অকৃতকার্য</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="form-label" htmlFor="admSgRem">
                  মন্তব্য (ঐচ্ছিক)
                </label>
                <input
                  id="admSgRem"
                  type="text"
                  className="form-control"
                  placeholder="যেমন: মেধাক্রম অনুযায়ী নির্বাচিত"
                  value={singleRemarks}
                  onChange={(e) => setSingleRemarks(e.target.value)}
                />
              </div>
              <div className="sm:col-span-4 flex flex-wrap items-center gap-3 pb-2 text-xs font-bold">
                <span className="tabular-nums text-[var(--green-900)]">
                  মোট নম্বর: {singleTotal}/100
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
                  {savingSingle ? 'সংরক্ষণ হচ্ছে...' : 'ফলাফল সংরক্ষণ করুন'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* ---------------- SUB-TAB 1: MARK ENTRY & MERIT LIST ---------------- */}
      {subTab === 'entry' && (
        <section className="card-box space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="card-heading">ভর্তি পরীক্ষার নম্বর এন্ট্রি ও মেধাতালিকা নির্ধারণ</h2>
              <p className="text-xs text-[var(--muted)]">
                লিখিত (৫০) ও সাক্ষাৎকার/ব্যবহারিক (৫০) নম্বর এন্ট্রি করে আসন অনুযায়ী নির্বাচিত ও অপেক্ষমাণ মেধাতালিকা তৈরি করুন
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredApplicants.length === 0}
                onClick={() => void handleAutoRankFiltered()}
                className="px-3.5 py-2 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] text-[var(--green-900)] text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-sort-numeric-down mr-1" aria-hidden="true"></i>
                স্বয়ংক্রিয় মেধা তালিকা
              </button>
              <button
                type="button"
                disabled={savingBulk || filteredApplicants.length === 0}
                onClick={() => void handleSaveBulk()}
                className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-check2-circle mr-1" aria-hidden="true"></i>
                {savingBulk ? 'সংরক্ষণ হচ্ছে...' : 'সব সংরক্ষণ করুন'}
              </button>
              <button
                type="button"
                disabled={savingBulk || filteredApplicants.length === 0}
                onClick={() => void handleSaveBulk(true)}
                className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
              >
                সংরক্ষণ ও প্রকাশ করুন
              </button>
              <button
                type="button"
                onClick={() => exportCsv(admissionResults, 'fenchuganjttc-admission-results')}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-filetype-csv" aria-hidden="true"></i> CSV
              </button>
            </div>
          </div>

          {/* Filter & Sync Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="form-label" htmlFor="admBatch">
                ভর্তি ব্যাচ
              </label>
              <select
                id="admBatch"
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
              <label className="form-label" htmlFor="admCourse">
                কোর্স / ট্রেড
              </label>
              <select
                id="admCourse"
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
              <label className="form-label" htmlFor="admScope">
                আবেদনকারীর অবস্থা
              </label>
              <select
                id="admScope"
                className="form-select"
                value={entryScope}
                onChange={(e) =>
                  setEntryScope(e.target.value as 'all' | 'অপেক্ষমাণ' | 'নির্বাচিত')
                }
              >
                <option value="all">সকল আবেদনকারী</option>
                <option value="অপেক্ষমাণ">শুধু অপেক্ষমাণ (যাচাইাধীন)</option>
                <option value="নির্বাচিত">শুধু নির্বাচিত</option>
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="admSearch">
                অনুসন্ধান
              </label>
              <input
                id="admSearch"
                type="text"
                className="form-control min-w-0"
                placeholder="রোল, নাম বা মোবাইল..."
                value={entrySearch}
                onChange={(e) => setEntrySearch(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f8faf7] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-xs">
            <label className="inline-flex items-center gap-2 font-bold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncAppStatus}
                onChange={(e) => setSyncAppStatus(e.target.checked)}
              />
              <span>
                সংরক্ষণের সাথে সাথে আবেদনকারীর মূল স্ট্যাটাস (নির্বাচিত / অপেক্ষমাণ / বাতিল) ও প্রবেশপত্র অনুমতি স্বয়ংক্রিয় আপডেট করুন
              </span>
            </label>
            <span className="text-[var(--muted)] tabular-nums">
              তালিকায়: {filteredApplicants.length} জন
            </span>
          </div>

          <BulkSelectBar
            totalCount={visibleResultIds.length}
            selectedCount={resultSelection.selectedCount}
            allSelected={resultSelection.allSelected}
            onToggleAll={resultSelection.toggleAll}
            onClear={resultSelection.clear}
            onDeleteSelected={() => void handleBulkDeleteResults()}
            deleting={bulkDeletingResults}
            labelBn="ভর্তি পরীক্ষার ফলাফল"
            compact
          />

          {filteredApplicants.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-xl">
              নির্বাচিত ফিল্টারে কোনো আবেদনকারী পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সকল সংরক্ষিত ফলাফল নির্বাচন"
                        disabled={visibleResultIds.length === 0}
                        checked={resultSelection.allSelected}
                        onChange={resultSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer disabled:opacity-40"
                      />
                    </th>
                    <th className="py-2 pr-2 whitespace-nowrap">রোল</th>
                    <th className="py-2 px-2">আবেদনকারী</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">লিখিত (৫০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">মৌখিক/ব্যবহারিক (৫০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">মোট (১০০)</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">মেধাক্রম</th>
                    <th className="py-2 px-2 whitespace-nowrap">নির্বাচন অবস্থা</th>
                    <th className="py-2 px-2 text-center whitespace-nowrap">প্রকাশ</th>
                    <th className="py-2 px-2">মন্তব্য</th>
                    <th className="py-2 pl-2 text-right">মুছুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredApplicants.map((app) => {
                    const d = getDraft(app);
                    const savedRecord = resultsByRef.get(app.ref.toUpperCase());
                    const isSelected = Boolean(savedRecord && resultSelection.selectedSet.has(savedRecord.id));
                    const total =
                      clampScore(d.writtenScore, 50) +
                      clampScore(d.practicalVivaScore, 50);
                    const meritRank = liveMeritPreviewByRef.get(app.ref.toUpperCase());

                    return (
                      <tr key={app.ref} className={isSelected ? 'bg-[#fff5f4]' : 'hover:bg-[#fafbf9]'}>
                        <td className="py-2.5 pr-2">
                          {savedRecord ? (
                            <input
                              type="checkbox"
                              aria-label={`${app.ref} ফলাফল নির্বাচন`}
                              checked={isSelected}
                              onChange={() => resultSelection.toggleOne(savedRecord.id)}
                              className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                            />
                          ) : (
                            <span className="inline-block w-4" />
                          )}
                        </td>
                        <td className="py-2.5 pr-2 font-extrabold text-[var(--green-900)] tabular-nums whitespace-nowrap">
                          {app.ref}
                        </td>
                        <td className="py-2.5 px-2 min-w-[165px]">
                          <p className="font-bold text-[var(--ink)] leading-snug">{app.nameBn}</p>
                          <p className="text-[11px] text-[var(--muted)] truncate max-w-[195px]">
                            {app.courseName} · {app.batch || app.shift}
                          </p>
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} ভর্তি লিখিত নম্বর`}
                            min={0}
                            max={50}
                            className="w-16 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.writtenScore}
                            onChange={(e) => {
                              const w = clampScore(Number(e.target.value), 50);
                              const nextTotal = w + clampScore(d.practicalVivaScore, 50);
                              updateDraft(app.ref, {
                                writtenScore: w,
                                resultStatus: autoStatusFromTotal(nextTotal),
                              });
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <input
                            type="number"
                            aria-label={`${app.ref} ভর্তি মৌখিক ও ব্যবহারিক নম্বর`}
                            min={0}
                            max={50}
                            className="w-16 border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums bg-white"
                            value={d.practicalVivaScore}
                            onChange={(e) => {
                              const v = clampScore(Number(e.target.value), 50);
                              const nextTotal = clampScore(d.writtenScore, 50) + v;
                              updateDraft(app.ref, {
                                practicalVivaScore: v,
                                resultStatus: autoStatusFromTotal(nextTotal),
                              });
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center font-extrabold tabular-nums text-sm text-[var(--green-900)]">
                          {total}
                        </td>
                        <td className="py-2.5 px-2 text-center font-extrabold tabular-nums text-xs">
                          {meritRank ? (
                            <span className="text-[var(--green-700)]">#{meritRank}</span>
                          ) : (
                            <span className="text-[var(--muted)]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <select
                            aria-label={`${app.ref} ফলাফল অবস্থা`}
                            className={`border border-[#c8d1c9] rounded-lg px-2 py-1.5 text-xs font-bold bg-white ${
                              d.resultStatus === 'নির্বাচিত (Merit)'
                                ? 'text-[var(--ok)]'
                                : d.resultStatus === 'অকৃতকার্য'
                                  ? 'text-[var(--bad)]'
                                  : 'text-[var(--warn)]'
                            }`}
                            value={d.resultStatus}
                            onChange={(e) =>
                              updateDraft(app.ref, {
                                resultStatus: e.target.value as AdmissionExamResultStatus,
                              })
                            }
                          >
                            <option value="নির্বাচিত (Merit)">নির্বাচিত (Merit)</option>
                            <option value="অপেক্ষমাণ (Waiting)">অপেক্ষমাণ (Waiting)</option>
                            <option value="অকৃতকার্য">অকৃতকার্য</option>
                          </select>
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
                              aria-label={`${app.ref} ফলাফল মুছুন`}
                              onClick={() => void handleDeleteRecord(savedRecord)}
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

      {/* ---------------- SUB-TAB 2: ADMISSION RESULT SHEET GENERATOR ---------------- */}
      {subTab === 'sheet' && (
        <div className="space-y-4">
          <section className="card-box space-y-4 no-print">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="card-heading">ভর্তি পরীক্ষার অফিশিয়াল রেজাল্ট ও মেধাতালিকা শীট</h2>
                <p className="text-xs text-[var(--muted)]">
                  সরকারি সিল ও কমিটির স্বাক্ষরসহ ভর্তি পরীক্ষার চূড়ান্ত মেধাতালিকা (Merit & Waiting Result Sheet) A4 PDF এবং প্রিন্ট করুন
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
                  onClick={() => exportCsv(sheetRows, 'fenchuganjttc-admission-merit-sheet')}
                  className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-filetype-csv" aria-hidden="true"></i> CSV
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="arsBatch">
                  ভর্তি ব্যাচ
                </label>
                <select
                  id="arsBatch"
                  className="form-select"
                  value={sheetBatchFilter}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSheetBatchFilter(id);
                    const b = batches.find((x) => x.id === id);
                    if (b?.examDate && b.examDate !== 'To Be Announced') {
                      setSheetDate(b.examDate);
                    }
                  }}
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
                <label className="form-label" htmlFor="arsCourse">
                  ট্রেড / কোর্স
                </label>
                <select
                  id="arsCourse"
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
                <label className="form-label" htmlFor="arsScope">
                  তালিকার আওতা
                </label>
                <select
                  id="arsScope"
                  className="form-select"
                  value={sheetScope}
                  onChange={(e) =>
                    setSheetScope(
                      e.target.value as 'all' | 'published' | 'merit' | 'merit_waiting'
                    )
                  }
                >
                  <option value="all">সকল পরীক্ষার্থী ({admissionResults.length})</option>
                  <option value="published">শুধু প্রকাশিত ফলাফল</option>
                  <option value="merit">শুধু নির্বাচিত (Merit)</option>
                  <option value="merit_waiting">নির্বাচিত ও অপেক্ষমাণ</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="arsOrient">
                  কাগজের মাপ (Orientation)
                </label>
                <select
                  id="arsOrient"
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
                <label className="form-label" htmlFor="arsTitle">
                  রেজাল্ট শীটের শিরোনাম (ঐচ্ছিক)
                </label>
                <input
                  id="arsTitle"
                  type="text"
                  className="form-control"
                  placeholder="স্বয়ংক্রিয় শিরোনাম"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="arsDate">
                  পরীক্ষা / প্রকাশের তারিখ
                </label>
                <input
                  id="arsDate"
                  type="text"
                  className="form-control"
                  value={sheetDate}
                  onChange={(e) => setSheetDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="arsBoard">
                  নির্বাচন / ভর্তি কমিটি
                </label>
                <input
                  id="arsBoard"
                  type="text"
                  className="form-control"
                  value={sheetCommittee}
                  onChange={(e) => setSheetCommittee(e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Live A4 Admission Exam Result & Merit Sheet */}
          <div className="sheet-preview-scroll">
            <div
              id="admissionResultSheetA4"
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
                      'ভর্তি পরীক্ষার ফলাফল ও মেধাতালিকা বিবরণী (ADMISSION EXAM RESULT & MERIT SHEET)'}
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
                <div>কমিটি: {sheetCommittee}</div>
                <div>
                  মোট পরীক্ষার্থী: {sheetRows.length} জন (নির্বাচিত: {sheetMeritCount} · অপেক্ষমাণ:{' '}
                  {sheetWaitingCount})
                </div>
                <div>সর্বোচ্চ নম্বর: {sheetHighest}/100</div>
              </div>

              {sheetRows.length === 0 ? (
                <div className="text-center py-12 text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-lg">
                  নির্বাচিত ফিল্টারে কোনো ভর্তি পরীক্ষার ফলাফল পাওয়া যায়নি।
                </div>
              ) : (
                <table className="sheet-table">
                  <colgroup>
                    {SHEET_COLGROUPS.admission_results.map((col) => (
                      <col key={col.key} style={{ width: `${col.widthPct}%` }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th>মেধাক্রম</th>
                      <th>রোল নং</th>
                      <th>আবেদনকারীর নাম</th>
                      <th>পিতার নাম</th>
                      <th>শিফট / কোর্স</th>
                      <th>লিখিত (৫০)</th>
                      <th>মৌখিক/ব্যবহারিক (৫০)</th>
                      <th>মোট (১০০)</th>
                      <th>ফলাফল ও অবস্থান</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheetRows.map((r) => (
                      <tr key={r.id}>
                        <td className="text-center tabular-nums font-extrabold">
                          {r.meritRank ? `#${r.meritRank}` : '—'}
                        </td>
                        <td className="text-center font-extrabold tabular-nums">
                          {r.applicantRef}
                        </td>
                        <td>
                          <div className="font-bold">{r.applicantNameBn}</div>
                          <div className="text-[9.5px] text-[#5b6b63]">{r.applicantNameEn}</div>
                        </td>
                        <td>{r.fatherNameBn || '—'}</td>
                        <td>
                          <div>{r.shift || '—'}</div>
                          <div className="text-[9.5px] text-[#5b6b63]">{r.courseName}</div>
                        </td>
                        <td className="text-center tabular-nums">{r.writtenScore}</td>
                        <td className="text-center tabular-nums">{r.practicalVivaScore}</td>
                        <td className="text-center tabular-nums font-extrabold">
                          {r.totalScore}
                        </td>
                        <td
                          className={`text-center font-extrabold ${
                            r.resultStatus === 'নির্বাচিত (Merit)'
                              ? 'text-[#157347]'
                              : r.resultStatus === 'অকৃতকার্য'
                                ? 'text-[#b42318]'
                                : 'text-[#9a6700]'
                          }`}
                        >
                          {r.resultStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="mt-3 p-2.5 rounded border border-[#cbd5d0] bg-[#fafbf9] text-[10.5px] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span>
                  নির্দেশনা: নির্বাচিত (Merit) প্রার্থীদের মূল কাগজপত্রসহ নির্ধারিত তারিখের মধ্যে ভর্তি সম্পন্ন করতে হবে। অপেক্ষমাণ তালিকা থেকে আসন শূন্য সাপেক্ষে ডাকা হবে।
                </span>
                <span>অনলাইন ফলাফল: {settings.websiteUrl}/support?tab=verify</span>
              </div>

              <div className="sheet-sigs">
                <div className="sheet-sig-item">
                  {settings.instructorSignatureUrl ? (
                    <img
                      src={settings.instructorSignatureUrl}
                      alt="সদস্য / ট্রেড ইনস্ট্রাক্টরের স্বাক্ষর"
                      className="sig-slot-img"
                    />
                  ) : (
                    <div className="sig-slot-spacer"></div>
                  )}
                  <span>সদস্য, ভর্তি পরীক্ষা কমিটি</span>
                </div>
                <div className="sheet-sig-item">
                  {settings.invigilatorSignatureUrl ? (
                    <img
                      src={settings.invigilatorSignatureUrl}
                      alt="আহ্বায়ক / পরীক্ষকের স্বাক্ষর"
                      className="sig-slot-img"
                    />
                  ) : (
                    <div className="sig-slot-spacer"></div>
                  )}
                  <span>আহ্বায়ক, ভর্তি ও বাছাই কমিটি</span>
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
                  <span>অধ্যক্ষের অনুমোদন ও সিল</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 3: OFFICIAL GOVT CIRCULAR RESULT NOTICE SHEET ---------------- */}
      {subTab === 'notice' && (
        <div className="space-y-4">
          <section className="card-box space-y-4 no-print">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="card-heading">
                  সরকারি ফরম্যাটে ভর্তি পরীক্ষার চূড়ান্ত ফলাফল নোটিশ জেনারেটর
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  স্মারক নং, সকাল/বিকাল শিফট নির্বাচিত ও অপেক্ষমাণ রোল গ্রিড, নির্দেশনাবলী ও অনুলিপিসহ হুবহু অফিশিয়াল A4 রেজাল্ট শীট তৈরি করুন
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingNotice}
                  onClick={() => void handleSaveOfficialNotice()}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-cloud-check-fill mr-1" aria-hidden="true"></i>
                  {savingNotice ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও প্রকাশ করুন'}
                </button>
                <button
                  type="button"
                  disabled={generatingNoticePdf}
                  onClick={() => void handleDownloadNoticePdf()}
                  className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {generatingNoticePdf ? 'PDF তৈরি হচ্ছে...' : 'A4 পিডিএফ ডাউনলোড'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট করুন
                </button>
              </div>
            </div>

            {/* Saved Notices & Auto-Sync Bar */}
            <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#f8faf7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[var(--green-900)]">
                    সংরক্ষিত নোটিশ:
                  </span>
                  {admissionNotices.map((n) => (
                    <div
                      key={n.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap ${
                        noticeId === n.id
                          ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                          : 'bg-white text-[var(--ink)] border-[var(--line)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`${n.courseTitle} নোটিশ নির্বাচন`}
                        checked={noticeSelection.selectedSet.has(n.id)}
                        onChange={() => noticeSelection.toggleOne(n.id)}
                        className="w-3.5 h-3.5 accent-[var(--green-900)] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => loadNoticeIntoEditor(n)}
                        className="bg-transparent border-0 p-0 font-bold text-inherit cursor-pointer"
                      >
                        {n.courseTitle} ({n.noticeDateBn})
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={startNewNoticeDraft}
                    className="px-3 py-1.5 rounded-lg border border-dashed border-[var(--green-700)] bg-white text-[var(--green-700)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    + নতুন সার্কুলার
                  </button>
                  {noticeId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteOfficialNotice(noticeId)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      মুছুন
                    </button>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noticePublished}
                    onChange={(e) => setNoticePublished(e.target.checked)}
                  />
                  <span>পাবলিক পোর্টালে দেখান</span>
                </label>
              </div>
              {admissionNotices.length > 0 && (
                <BulkSelectBar
                  totalCount={admissionNotices.length}
                  selectedCount={noticeSelection.selectedCount}
                  allSelected={noticeSelection.allSelected}
                  onToggleAll={noticeSelection.toggleAll}
                  onClear={noticeSelection.clear}
                  onDeleteSelected={() => void handleBulkDeleteNotices()}
                  deleting={bulkDeletingNotices}
                  labelBn="ফলাফল নোটিশ"
                  compact
                />
              )}

              <div className="grid sm:grid-cols-12 gap-2.5 items-end pt-2 border-t border-[#e3e9e4]">
                <div className="sm:col-span-4">
                  <label className="form-label" htmlFor="onBatch">
                    ব্যাচ থেকে রোল লোড
                  </label>
                  <select
                    id="onBatch"
                    className="form-select min-h-[40px] py-1.5 text-xs"
                    value={noticeBatchId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNoticeBatchId(val);
                      const b = batches.find((x) => x.id === val);
                      if (b) {
                        setNoticeCourseId(b.courseId);
                        setNoticeCourseTitle(b.courseName);
                      }
                    }}
                  >
                    <option value="all">সব ব্যাচ (কোর্স অনুযায়ী)</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.batchCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="form-label" htmlFor="onCourseSel">
                    ট্রেড / কোর্স
                  </label>
                  <select
                    id="onCourseSel"
                    className="form-select min-h-[40px] py-1.5 text-xs"
                    disabled={noticeBatchId !== 'all'}
                    value={noticeCourseId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setNoticeCourseId(cid);
                      const c = courses.find((x) => x.id === cid);
                      if (c) setNoticeCourseTitle(c.titleBn);
                    }}
                  >
                    <option value="all">সকল কোর্স</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.titleBn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSyncRollsFromDb}
                    className="px-3.5 py-2 rounded-xl bg-[var(--green-700)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                  >
                    <i className="bi bi-arrow-repeat mr-1" aria-hidden="true"></i>
                    ডাটাবেস থেকে রোল লোড করুন
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleCircularRolls}
                    className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    নমুনা (২০+২০) রোল দেখুন
                  </button>
                </div>
              </div>
            </div>

            {/* Header & Meta Fields */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="onMemo">
                  স্মারক নং <span className="req">*</span>
                </label>
                <input
                  id="onMemo"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeMemoNo}
                  onChange={(e) => setNoticeMemoNo(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onDate">
                  তারিখ (বাংলা ফরম্যাট)
                </label>
                <input
                  id="onDate"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeDateBn}
                  onChange={(e) => setNoticeDateBn(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onCourseTitle">
                  শিরোনামের কোর্স নাম <span className="req">*</span>
                </label>
                <input
                  id="onCourseTitle"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeCourseTitle}
                  onChange={(e) => setNoticeCourseTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onProjectTitle">
                  প্রকল্পের নাম
                </label>
                <input
                  id="onProjectTitle"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeProjectTitle}
                  onChange={(e) => setNoticeProjectTitle(e.target.value)}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="onOfficeHead">
                  দপ্তর শিরোনাম
                </label>
                <input
                  id="onOfficeHead"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeOfficeHeadline}
                  onChange={(e) => setNoticeOfficeHeadline(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onContact">
                  ওয়েব ও ফেসবুক লাইন
                </label>
                <input
                  id="onContact"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticeContactLine}
                  onChange={(e) => setNoticeContactLine(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onPrincName">
                  অধ্যক্ষের নাম
                </label>
                <input
                  id="onPrincName"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticePrincipalName}
                  onChange={(e) => setNoticePrincipalName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onPrincDesig">
                  পদবি
                </label>
                <input
                  id="onPrincDesig"
                  type="text"
                  className="form-control min-h-[40px] py-1.5 text-sm"
                  value={noticePrincipalDesig}
                  onChange={(e) => setNoticePrincipalDesig(e.target.value)}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="form-label mb-0" htmlFor="onIntro">
                  প্রারম্ভিক ঘোষণাপত্র (Intro Paragraph)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setNoticeIntroText(
                      `অদ্য ${noticeDateBn} তারিখে “${noticeProjectTitle}” শীর্ষক প্রকল্পের আওতায় অত্র প্রতিষ্ঠানে "${noticeCourseTitle}" কোর্সে ভর্তির লক্ষ্যে অনুষ্ঠিত ভর্তি পরীক্ষা ও ভর্তি কমিটির সুপারিশের ভিত্তিতে নিম্নলিখিত রোল নম্বরধারী প্রার্থীদের চূড়ান্তভাবে নির্বাচিত ঘোষণা করা হলোঃ`
                    )
                  }
                  className="text-[11px] font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
                >
                  স্বয়ংক্রিয় টেক্সট তৈরি করুন
                </button>
              </div>
              <textarea
                id="onIntro"
                rows={2}
                className="form-control text-xs"
                value={noticeIntroText}
                onChange={(e) => setNoticeIntroText(e.target.value)}
              />
            </div>

            {/* 4 Shift Roll Number Input Boxes */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="onMMerit">
                  সকাল শিফট চূড়ান্ত নির্বাচিত রোলসমূহ (মোট{' '}
                  {toBnNumberPadded(parseRollList(morningMeritText).length)} জন)
                </label>
                <textarea
                  id="onMMerit"
                  rows={3}
                  placeholder="যেমন: DBP-008, DBP-050, DBP-103..."
                  className="form-control text-xs tabular-nums uppercase"
                  value={morningMeritText}
                  onChange={(e) => setMorningMeritText(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onMWait">
                  সকাল শিফট অপেক্ষমান রোলসমূহ (মোট{' '}
                  {toBnNumberPadded(parseRollList(morningWaitText).length)} জন)
                </label>
                <textarea
                  id="onMWait"
                  rows={3}
                  placeholder="যেমন: DBP-299, DBP-102, DBP-161..."
                  className="form-control text-xs tabular-nums uppercase"
                  value={morningWaitText}
                  onChange={(e) => setMorningWaitText(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onAMerit">
                  বিকাল শিফট চূড়ান্ত নির্বাচিত রোলসমূহ (মোট{' '}
                  {toBnNumberPadded(parseRollList(afternoonMeritText).length)} জন)
                </label>
                <textarea
                  id="onAMerit"
                  rows={3}
                  placeholder="যেমন: DBP-028, DBP-096, DBP-163..."
                  className="form-control text-xs tabular-nums uppercase"
                  value={afternoonMeritText}
                  onChange={(e) => setAfternoonMeritText(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="onAWait">
                  বিকাল শিফট অপেক্ষমান রোলসমূহ (মোট{' '}
                  {toBnNumberPadded(parseRollList(afternoonWaitText).length)} জন)
                </label>
                <textarea
                  id="onAWait"
                  rows={3}
                  placeholder="যেমন: DBP-224, DBP-005, DBP-018..."
                  className="form-control text-xs tabular-nums uppercase"
                  value={afternoonWaitText}
                  onChange={(e) => setAfternoonWaitText(e.target.value)}
                />
              </div>
            </div>

            {/* Instructions & CC */}
            <div className="grid lg:grid-cols-12 gap-3">
              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="form-label mb-0">ভর্তি সংক্রান্ত জরুরি নির্দেশনাবলী</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNoticeInstructions((prev) => [
                        ...prev,
                        { label: `${toBnNumberPadded(prev.length + 1)}. নির্দেশনা:`, text: '' },
                      ])
                    }
                    className="text-[11px] font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer"
                  >
                    + পয়েন্ট যোগ করুন
                  </button>
                </div>
                {noticeInstructions.map((inst, idx) => (
                  <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      aria-label={`নির্দেশনা ${idx + 1} শিরোনাম`}
                      className="sm:col-span-4 form-control min-h-[36px] py-1 text-xs font-bold"
                      value={inst.label}
                      onChange={(e) =>
                        setNoticeInstructions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                    />
                    <input
                      type="text"
                      aria-label={`নির্দেশনা ${idx + 1} বিবরণ`}
                      className="sm:col-span-7 form-control min-h-[36px] py-1 text-xs"
                      value={inst.text}
                      onChange={(e) =>
                        setNoticeInstructions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label="পয়েন্ট মুছুন"
                      onClick={() =>
                        setNoticeInstructions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <div className="lg:col-span-5 space-y-2">
                <label className="form-label mb-0" htmlFor="onCc">
                  অনুলিপি তালিকা (প্রতি লাইনে ১টি)
                </label>
                <textarea
                  id="onCc"
                  rows={5}
                  className="form-control text-xs"
                  value={noticeCcText}
                  onChange={(e) => setNoticeCcText(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="স্লোগান ১ম লাইন"
                    className="form-control min-h-[36px] py-1 text-xs"
                    value={noticeSlogan1}
                    onChange={(e) => setNoticeSlogan1(e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label="স্লোগান ২য় লাইন"
                    className="form-control min-h-[36px] py-1 text-xs"
                    value={noticeSlogan2}
                    onChange={(e) => setNoticeSlogan2(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Live A4 Official Result Circular Preview */}
          <div className="sheet-preview-scroll">
            <OfficialResultNoticeSheet
              ref={noticeSheetRef}
              notice={currentNoticeDraft}
              settings={settings}
            />
          </div>
        </div>
      )}
    </div>
  );
}
