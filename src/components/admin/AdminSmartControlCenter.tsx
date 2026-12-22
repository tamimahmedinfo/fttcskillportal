import { useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CertificateRecord,
  CourseItem,
  FacultyMember,
  JobApplication,
  JobPosting,
  PaymentRecord,
  SiteSettings,
  SupportTicket,
} from '../../types';
import type { AdminSectionId } from '../../data/rbac';
import { exportElementToA4Pdf } from '../../utils/pdfExport';

interface AdminSmartControlCenterProps {
  settings: SiteSettings;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  jobApplications: JobApplication[];
  jobs: JobPosting[];
  payments: PaymentRecord[];
  certificates: CertificateRecord[];
  faculty: FacultyMember[];
  tickets: SupportTicket[];
  onNavigateSection: (section: AdminSectionId) => void;
}

type HubTab = 'finder' | 'audit' | 'seat_plan' | 'reports' | 'deadlines';

interface AdminTodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

const TODO_STORAGE_KEY = 'ttc_fenchuganj_admin_todos_v1';

function sanitizeCsvCell(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadSafeCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getDaysUntil(isoDate: string): number | null {
  const clean = (isoDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const target = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function normalizeText(raw: string | undefined): string {
  return (raw || '').toLowerCase().trim();
}

export function AdminSmartControlCenter({
  settings,
  courses,
  batches,
  applications,
  jobApplications,
  jobs,
  payments,
  certificates,
  faculty,
  tickets,
  onNavigateSection,
}: AdminSmartControlCenterProps) {
  const [activeTab, setActiveTab] = useState<HubTab>('finder');

  // 1. Global Quick Finder state
  const [searchQuery, setSearchQuery] = useState('');

  // 2. Seat Plan Generator state
  const [seatCourseId, setSeatCourseId] = useState<string>('all');
  const [seatBatchId, setSeatBatchId] = useState<string>('all');
  const [seatStatusFilter, setSeatStatusFilter] = useState<'all' | 'নির্বাচিত' | 'অপেক্ষমাণ'>('all');
  const [roomPrefix, setRoomPrefix] = useState<string>('কক্ষ');
  const [startRoomNo, setStartRoomNo] = useState<number>(101);
  const [seatsPerRoom, setSeatsPerRoom] = useState<number>(25);
  const [exportingSeatPdf, setExportingSeatPdf] = useState(false);
  const seatSheetRef = useRef<HTMLDivElement | null>(null);

  // 3. Report Exporter filter state
  const [exportCourseId, setExportCourseId] = useState<string>('all');
  const [exportStatus, setExportStatus] = useState<string>('all');

  // 4. Personal Admin Todo Scratchpad (localStorage)
  const [todos, setTodos] = useState<AdminTodoItem[]>(() => {
    try {
      const raw = localStorage.getItem(TODO_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as AdminTodoItem[]).slice(0, 100) : [];
    } catch {
      return [];
    }
  });
  const [newTodoText, setNewTodoText] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(TODO_STORAGE_KEY, JSON.stringify(todos));
    } catch {
      // ignore storage quota errors
    }
  }, [todos]);

  // Global Quick Finder Results
  const finderResults = useMemo(() => {
    const q = normalizeText(searchQuery);
    if (!q) return null;
    const matchedApps = applications
      .filter((a) =>
        [a.ref, a.nameBn, a.nameEn, a.mobile, a.nid, a.courseName, a.batch, a.paymentTrxId]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 20);
    const matchedJobs = jobApplications
      .filter((j) =>
        [j.id, j.ttcRoll, j.applicantName, j.applicantNameBn, j.mobile, j.nidNumber, j.jobTitle, j.company]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 15);
    const matchedCerts = certificates
      .filter((c) =>
        [c.certNo, c.traineeRef, c.traineeNameBn, c.traineeNameEn, c.courseName]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 15);
    const matchedFaculty = faculty
      .filter((f) =>
        [f.employeeId, f.nameBn, f.nameEn, f.phone, f.email, f.department, f.designation]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 15);
    const matchedTickets = tickets
      .filter((t) =>
        [t.ticketNo, t.applicantName, t.mobile, t.refNo, t.subject, t.category]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 15);
    const matchedPayments = payments
      .filter((p) =>
        [p.trxId, p.applicantRef, p.applicantNameBn, p.mobile, p.courseName]
          .map(normalizeText)
          .some((v) => v.includes(q))
      )
      .slice(0, 15);

    const total =
      matchedApps.length +
      matchedJobs.length +
      matchedCerts.length +
      matchedFaculty.length +
      matchedTickets.length +
      matchedPayments.length;

    return {
      total,
      matchedApps,
      matchedJobs,
      matchedCerts,
      matchedFaculty,
      matchedTickets,
      matchedPayments,
    };
  }, [searchQuery, applications, jobApplications, certificates, faculty, tickets, payments]);

  // Smart Data Quality & Duplicate Audit
  const auditReport = useMemo(() => {
    const mobileMap = new Map<string, ApplicationRecord[]>();
    const nidMap = new Map<string, ApplicationRecord[]>();
    const missingPhotoOrSign: ApplicationRecord[] = [];
    const unpaidApps: ApplicationRecord[] = [];

    for (const app of applications) {
      const m = (app.mobile || '').replace(/[^0-9]/g, '');
      if (m.length >= 10) {
        const list = mobileMap.get(m) || [];
        list.push(app);
        mobileMap.set(m, list);
      }
      const n = (app.nid || '').replace(/[^0-9]/g, '');
      if (n.length >= 10) {
        const list = nidMap.get(n) || [];
        list.push(app);
        nidMap.set(n, list);
      }
      if (!app.photoData || !app.signatureData) {
        missingPhotoOrSign.push(app);
      }
      if (app.paymentStatus !== 'পরিশোধিত' && app.appStatus !== 'বাতিল') {
        unpaidApps.push(app);
      }
    }

    const duplicateMobiles = Array.from(mobileMap.entries())
      .filter(([, list]) => list.length > 1)
      .map(([mobile, list]) => ({ mobile, list }));

    const duplicateNids = Array.from(nidMap.entries())
      .filter(([, list]) => list.length > 1)
      .map(([nid, list]) => ({ nid, list }));

    const expiredOpenBatches = batches.filter((b) => {
      if (b.status !== 'ভর্তি খোলা') return false;
      const days = getDaysUntil(b.applicationDeadline);
      return days !== null && days < 0;
    });

    const overdueTickets = tickets.filter((t) => t.status === 'খোলা' || t.status === 'প্রক্রিয়াধীন');

    const totalIssues =
      duplicateMobiles.length +
      duplicateNids.length +
      missingPhotoOrSign.length +
      expiredOpenBatches.length;

    return {
      duplicateMobiles,
      duplicateNids,
      missingPhotoOrSign,
      unpaidApps,
      expiredOpenBatches,
      overdueTickets,
      totalIssues,
    };
  }, [applications, batches, tickets]);

  // Exam Seat Plan Rooms
  const seatBatchesForCourse = useMemo(
    () => (seatCourseId === 'all' ? batches : batches.filter((b) => b.courseId === seatCourseId)),
    [batches, seatCourseId]
  );

  const seatCandidates = useMemo(() => {
    return applications
      .filter((a) => {
        if (seatCourseId !== 'all' && a.courseId !== seatCourseId) return false;
        if (seatBatchId !== 'all' && a.batchId !== seatBatchId) return false;
        if (seatStatusFilter !== 'all' && a.appStatus !== seatStatusFilter) return false;
        return a.appStatus !== 'বাতিল';
      })
      .slice()
      .sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));
  }, [applications, seatCourseId, seatBatchId, seatStatusFilter]);

  const seatRooms = useMemo(() => {
    const cap = Math.max(5, Math.min(100, Number(seatsPerRoom) || 25));
    const rooms: Array<{
      roomLabel: string;
      fromRef: string;
      toRef: string;
      candidates: ApplicationRecord[];
    }> = [];
    for (let i = 0; i < seatCandidates.length; i += cap) {
      const slice = seatCandidates.slice(i, i + cap);
      const roomIndex = Math.floor(i / cap);
      const roomNo = (Number(startRoomNo) || 101) + roomIndex;
      rooms.push({
        roomLabel: `${roomPrefix.trim() || 'কক্ষ'}-${roomNo}`,
        fromRef: slice[0]?.ref || '',
        toRef: slice[slice.length - 1]?.ref || '',
        candidates: slice,
      });
    }
    return rooms;
  }, [seatCandidates, seatsPerRoom, startRoomNo, roomPrefix]);

  // Deadlines Radar
  const deadlineItems = useMemo(() => {
    const list: Array<{
      id: string;
      type: 'ভর্তি ব্যাচ' | 'ভর্তি পরীক্ষা' | 'চাকরির বিজ্ঞপ্তি';
      title: string;
      subtitle: string;
      date: string;
      daysLeft: number;
      targetSection: AdminSectionId;
    }> = [];

    for (const b of batches) {
      const d1 = getDaysUntil(b.applicationDeadline);
      if (d1 !== null && d1 >= -7) {
        list.push({
          id: `batch-dl-${b.id}`,
          type: 'ভর্তি ব্যাচ',
          title: `${b.courseName} — ${b.title}`,
          subtitle: `স্ট্যাটাস: ${b.status} · আসন: ${b.seats}টি`,
          date: b.applicationDeadline,
          daysLeft: d1,
          targetSection: 'batches',
        });
      }
      const d2 = getDaysUntil(b.examDate);
      if (d2 !== null && d2 >= -3) {
        list.push({
          id: `batch-exam-${b.id}`,
          type: 'ভর্তি পরীক্ষা',
          title: `${b.courseName} (${b.batchCode}) ভর্তি পরীক্ষা`,
          subtitle: `সময়: ${b.examTime} · স্থান: ${b.examVenue}`,
          date: b.examDate,
          daysLeft: d2,
          targetSection: 'batches',
        });
      }
    }

    for (const j of jobs) {
      if (!j.active) continue;
      const d = getDaysUntil(j.deadline);
      if (d !== null && d >= -7) {
        list.push({
          id: `job-dl-${j.id}`,
          type: 'চাকরির বিজ্ঞপ্তি',
          title: j.title,
          subtitle: `${j.company} · শূন্য পদ: ${j.vacancies}টি`,
          date: j.deadline,
          daysLeft: d,
          targetSection: 'jobs',
        });
      }
    }

    return list.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [batches, jobs]);

  // CSV Export handlers
  function handleExportApplications() {
    const filtered = applications.filter((a) => {
      if (exportCourseId !== 'all' && a.courseId !== exportCourseId) return false;
      if (exportStatus !== 'all' && a.appStatus !== exportStatus) return false;
      return true;
    });
    if (filtered.length === 0) {
      void Swal.fire({
        icon: 'info',
        title: 'কোনো রেকর্ড নেই',
        text: 'নির্বাচিত ফিল্টারে কোনো ভর্তি আবেদন পাওয়া যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Admissions_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'রোল/রেফ',
        'নাম (বাংলা)',
        'নাম (ইংরেজি)',
        'পিতার নাম',
        'কোর্স',
        'ব্যাচ',
        'শিফট',
        'মোবাইল',
        'NID',
        'শিক্ষাগত যোগ্যতা',
        'আবেদনের অবস্থা',
        'পেমেন্ট অবস্থা',
        'TrxID',
        'আবেদনের তারিখ',
      ],
      filtered.map((a) => [
        a.ref,
        a.nameBn,
        a.nameEn,
        a.fnameBn,
        a.courseName || a.courseId || '',
        a.batch || '',
        a.shift,
        a.mobile,
        a.nid,
        a.edu,
        a.appStatus,
        a.paymentStatus || 'অপরিশোধিত',
        a.paymentTrxId || '',
        a.timestamp,
      ])
    );
  }

  function handleExportSelectedTrainees() {
    const filtered = applications.filter((a) => a.appStatus === 'নির্বাচিত');
    if (filtered.length === 0) {
      void Swal.fire({ icon: 'info', title: 'কোনো নির্বাচিত প্রশিক্ষণার্থী নেই', confirmButtonColor: '#0c3b2e' });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Selected_Trainees_${new Date().toISOString().slice(0, 10)}.csv`,
      ['রোল', 'নাম (বাংলা)', 'পিতার নাম', 'কোর্স', 'ব্যাচ', 'মোবাইল', 'প্রশিক্ষণ অবস্থা', 'কর্মস্থল'],
      filtered.map((a) => [
        a.ref,
        a.nameBn,
        a.fnameBn,
        a.courseName || '',
        a.batch || '',
        a.mobile,
        a.traineeStatus || '',
        a.placedCompany || '',
      ])
    );
  }

  function handleExportJobApps() {
    if (jobApplications.length === 0) {
      void Swal.fire({ icon: 'info', title: 'কোনো জব আবেদন নেই', confirmButtonColor: '#0c3b2e' });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Job_Applications_${new Date().toISOString().slice(0, 10)}.csv`,
      ['আবেদন আইডি', 'পদবী', 'প্রতিষ্ঠান', 'প্রার্থীর নাম', 'টিটিসি রোল', 'মোবাইল', 'ট্রেড', 'অবস্থা', 'তারিখ'],
      jobApplications.map((j) => [
        j.id,
        j.jobTitle,
        j.company,
        j.applicantNameBn || j.applicantName,
        j.ttcRoll || '',
        j.mobile,
        j.trade,
        j.status,
        j.appliedAt,
      ])
    );
  }

  function handleExportPayments() {
    if (payments.length === 0) {
      void Swal.fire({ icon: 'info', title: 'কোনো পেমেন্ট রেকর্ড নেই', confirmButtonColor: '#0c3b2e' });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Payments_${new Date().toISOString().slice(0, 10)}.csv`,
      ['TrxID', 'রোল', 'প্রার্থীর নাম', 'কোর্স', 'মোবাইল', 'মাধ্যম', 'টাকার পরিমাণ', 'অবস্থা', 'রিকনসাইল', 'তারিখ'],
      payments.map((p) => [
        p.trxId,
        p.applicantRef,
        p.applicantNameBn,
        p.courseName,
        p.mobile,
        p.method,
        p.amount,
        p.status,
        p.reconciliationStatus || '',
        p.paidAt,
      ])
    );
  }

  function handleExportFaculty() {
    if (faculty.length === 0) {
      void Swal.fire({ icon: 'info', title: 'কোনো প্রশিক্ষক বা স্টাফ নেই', confirmButtonColor: '#0c3b2e' });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Faculty_Staff_${new Date().toISOString().slice(0, 10)}.csv`,
      ['আইডি', 'নাম (বাংলা)', 'পদবী', 'বিভাগ', 'যোগ্যতা', 'মোবাইল', 'ইমেইল', 'অবস্থা'],
      faculty.map((f) => [
        f.employeeId || f.id,
        f.nameBn,
        f.designation,
        f.department,
        f.qualification,
        f.phone,
        f.email || '',
        f.status,
      ])
    );
  }

  function handleExportTickets() {
    if (tickets.length === 0) {
      void Swal.fire({ icon: 'info', title: 'কোনো হেল্পডেস্ক টিকেট নেই', confirmButtonColor: '#0c3b2e' });
      return;
    }
    downloadSafeCsv(
      `Fenchuganj_TTC_Support_Tickets_${new Date().toISOString().slice(0, 10)}.csv`,
      ['টিকেট নং', 'নাম', 'মোবাইল', 'রোল', 'ক্যাটাগরি', 'বিষয়', 'অগ্রাধিকার', 'অবস্থা', 'তারিখ'],
      tickets.map((t) => [
        t.ticketNo,
        t.applicantName,
        t.mobile,
        t.refNo || '',
        t.category,
        t.subject,
        t.priority,
        t.status,
        t.createdAt,
      ])
    );
  }

  async function handleExportSeatPlanPdf() {
    if (!seatSheetRef.current || seatRooms.length === 0) return;
    setExportingSeatPdf(true);
    try {
      await exportElementToA4Pdf({
        element: seatSheetRef.current,
        filename: `Fenchuganj_TTC_Exam_Seat_Plan_${new Date().toISOString().slice(0, 10)}.pdf`,
        orientation: 'portrait',
        marginMm: 8,
      });
    } catch {
      void Swal.fire({
        icon: 'error',
        title: 'PDF তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে পুনরায় চেষ্টা করুন অথবা প্রিন্ট বাটন ব্যবহার করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setExportingSeatPdf(false);
    }
  }

  async function handleCopyAuditSummary() {
    const text = [
      `${settings.instituteNameBn} — ডাটা অডিট রিপোর্ট (${new Date().toLocaleDateString('bn-BD')})`,
      `মোট ভর্তি আবেদন: ${applications.length} জন`,
      `ডুপ্লিকেট মোবাইল নম্বর গ্রুপ: ${auditReport.duplicateMobiles.length}টি`,
      `ডুপ্লিকেট NID গ্রুপ: ${auditReport.duplicateNids.length}টি`,
      `ছবি/স্বাক্ষর অসম্পূর্ণ আবেদন: ${auditReport.missingPhotoOrSign.length}টি`,
      `পেমেন্ট অমীমাংসিত আবেদন: ${auditReport.unpaidApps.length}টি`,
      `মেয়াদোত্তীর্ণ খোলা ব্যাচ: ${auditReport.expiredOpenBatches.length}টি`,
      `অমীমাংসিত হেল্পডেস্ক টিকেট: ${auditReport.overdueTickets.length}টি`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      void Swal.fire({
        icon: 'success',
        title: 'অডিট সারাংশ কপি হয়েছে',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch {
      void Swal.fire({ icon: 'info', title: 'অডিট সারাংশ', text, confirmButtonColor: '#0c3b2e' });
    }
  }

  function handleAddTodo(e: React.FormEvent) {
    e.preventDefault();
    const clean = newTodoText.trim();
    if (!clean) return;
    setTodos((prev) => [
      {
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean.slice(0, 180),
        done: false,
        createdAt: new Date().toLocaleDateString('bn-BD'),
      },
      ...prev,
    ]);
    setNewTodoText('');
  }

  const tabs: Array<{ id: HubTab; icon: string; label: string; badge?: number }> = [
    { id: 'finder', icon: 'bi-search', label: 'গ্লোবাল কুইক সার্চ' },
    { id: 'audit', icon: 'bi-shield-check', label: 'ডাটা অডিট ও ডুপ্লিকেট চেকার', badge: auditReport.totalIssues },
    { id: 'seat_plan', icon: 'bi-grid-3x3-gap-fill', label: 'পরীক্ষার সিট প্ল্যান জেনারেটর' },
    { id: 'reports', icon: 'bi-file-earmark-spreadsheet-fill', label: 'এক্সেল/CSV রিপোর্ট এক্সপোর্ট' },
    { id: 'deadlines', icon: 'bi-calendar-check-fill', label: 'ডেডলাইন রাডার ও টাস্ক লিস্ট', badge: todos.filter((t) => !t.done).length },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="card-box bg-gradient-to-r from-[var(--green-900)] to-[var(--green-700)] text-white border-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <i className="bi bi-lightning-charge-fill text-[var(--amber-bright)]" aria-hidden="true"></i>
              স্মার্ট অ্যাকশন ও মেইনটেন্যান্স সেন্টার
            </h2>
            <p className="text-xs sm:text-sm text-white/85 max-w-2xl">
              এক জায়গা থেকেই যেকোনো তথ্য তাৎক্ষণিক খুঁজুন, ডুপ্লিকেট ও অসম্পূর্ণ আবেদন শনাক্ত করুন, পরীক্ষার রুমভিত্তিক সিট প্ল্যান ও A4 PDF তৈরি করুন এবং নিরাপদ Excel/CSV রিপোর্ট ডাউনলোড করুন।
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <div className="bg-white/12 border border-white/15 rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-extrabold tabular-nums">{applications.length}</p>
              <p className="text-[11px] text-white/80">ভর্তি আবেদন</p>
            </div>
            <div className="bg-white/12 border border-white/15 rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-extrabold tabular-nums">{auditReport.totalIssues}</p>
              <p className="text-[11px] text-white/80">অডিট সতর্কতা</p>
            </div>
            <div className="bg-white/12 border border-white/15 rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-extrabold tabular-nums">{deadlineItems.length}</p>
              <p className="text-[11px] text-white/80">আসন্ন তারিখ</p>
            </div>
            <div className="bg-white/12 border border-white/15 rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-extrabold tabular-nums">{todos.filter((t) => !t.done).length}</p>
              <p className="text-[11px] text-white/80">বাকি কাজ</p>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 no-print" role="tablist" aria-label="স্মার্ট টুলস মেনু">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
              }`}
            >
              <i className={`bi ${tab.icon}`} aria-hidden="true"></i>
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-extrabold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--amber)]/20 text-[var(--amber-dark)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GLOBAL QUICK FINDER */}
      {activeTab === 'finder' && (
        <section className="card-box space-y-4">
          <div className="space-y-1">
            <h3 className="card-heading">সকল মডিউলে একসাথে দ্রুত অনুসন্ধান</h3>
            <p className="card-sub mb-0">
              যেকোনো রোল নম্বর, নাম, মোবাইল নম্বর, NID, সনদ নম্বর, TrxID বা টিকেট নম্বর লিখুন—সব রেকর্ড একসাথে দেখাবে।
            </p>
          </div>
          <div className="relative">
            <i
              className="bi bi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              aria-hidden="true"
            ></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="উদাহরণ: DBP-101, 018XXXXXXXX, নাম, সনদ নম্বর বা TrxID..."
              className="w-full pl-10 pr-24 py-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm font-semibold focus:outline-none focus:border-[var(--green-700)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                মুছুন
              </button>
            )}
          </div>

          {!finderResults ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {[
                { label: 'ভর্তি আবেদন', count: applications.length, icon: 'bi-people-fill', sec: 'admissions' as AdminSectionId },
                { label: 'জব আবেদন', count: jobApplications.length, icon: 'bi-briefcase-fill', sec: 'jobs' as AdminSectionId },
                { label: 'সনদপত্র', count: certificates.length, icon: 'bi-award-fill', sec: 'certificates' as AdminSectionId },
                { label: 'পেমেন্ট রেকর্ড', count: payments.length, icon: 'bi-credit-card-fill', sec: 'sms_payments' as AdminSectionId },
                { label: 'প্রশিক্ষক ও স্টাফ', count: faculty.length, icon: 'bi-person-badge-fill', sec: 'faculty' as AdminSectionId },
                { label: 'হেল্পডেস্ক টিকেট', count: tickets.length, icon: 'bi-chat-square-dots-fill', sec: 'tickets' as AdminSectionId },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigateSection(item.sec)}
                  className="p-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--green-50)] flex items-center justify-between text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-white border border-[var(--line)] text-[var(--green-900)] grid place-items-center">
                      <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    </span>
                    <span className="text-sm font-bold text-[var(--ink)]">{item.label}</span>
                  </div>
                  <span className="text-sm font-extrabold text-[var(--green-900)] tabular-nums">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          ) : finderResults.total === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[var(--line)] text-center text-sm text-[var(--muted)]">
              &ldquo;{searchQuery}&rdquo; দিয়ে কোনো রেকর্ড খুঁজে পাওয়া যায়নি।
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-bold text-[var(--green-900)]">
                মোট {finderResults.total}টি মিল পাওয়া গেছে
              </p>

              {finderResults.matchedApps.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>ভর্তি আবেদন ({finderResults.matchedApps.length})</span>
                    <button type="button" onClick={() => onNavigateSection('admissions')} className="hover:underline cursor-pointer">
                      আবেদন সেকশনে যান →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedApps.map((a) => (
                      <div key={a.ref} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-extrabold text-[var(--green-900)] mr-2">{a.ref}</span>
                          <span className="font-bold text-[var(--ink)]">{a.nameBn}</span>
                          <span className="text-[var(--muted)] ml-2">· {a.courseName || a.courseId} · {a.mobile}</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{a.appStatus} · {a.paymentStatus || 'অপরিশোধিত'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {finderResults.matchedPayments.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>পেমেন্ট ও TrxID ({finderResults.matchedPayments.length})</span>
                    <button type="button" onClick={() => onNavigateSection('sms_payments')} className="hover:underline cursor-pointer">
                      পেমেন্ট সেকশনে যান →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedPayments.map((p) => (
                      <div key={p.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-extrabold text-[var(--green-900)] mr-2">{p.trxId}</span>
                          <span className="font-bold text-[var(--ink)]">{p.applicantNameBn} ({p.applicantRef})</span>
                          <span className="text-[var(--muted)] ml-2">· {p.method} · ৳{p.amount}</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{p.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {finderResults.matchedJobs.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>জব আবেদন ({finderResults.matchedJobs.length})</span>
                    <button type="button" onClick={() => onNavigateSection('jobs')} className="hover:underline cursor-pointer">
                      জব পোর্টালে যান →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedJobs.map((j) => (
                      <div key={j.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-extrabold text-[var(--green-900)] mr-2">{j.id}</span>
                          <span className="font-bold text-[var(--ink)]">{j.applicantNameBn || j.applicantName}</span>
                          <span className="text-[var(--muted)] ml-2">· {j.jobTitle} ({j.company})</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{j.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {finderResults.matchedCerts.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>সনদপত্র ({finderResults.matchedCerts.length})</span>
                    <button type="button" onClick={() => onNavigateSection('certificates')} className="hover:underline cursor-pointer">
                      সনদ সেকশনে যান →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedCerts.map((c) => (
                      <div key={c.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-extrabold text-[var(--green-900)] mr-2">{c.certNo}</span>
                          <span className="font-bold text-[var(--ink)]">{c.traineeNameBn}</span>
                          <span className="text-[var(--muted)] ml-2">· {c.courseName} ({c.traineeRef})</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{c.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {finderResults.matchedFaculty.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>প্রশিক্ষক ও স্টাফ ({finderResults.matchedFaculty.length})</span>
                    <button type="button" onClick={() => onNavigateSection('faculty')} className="hover:underline cursor-pointer">
                      স্টাফ ডিরেক্টরি →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedFaculty.map((f) => (
                      <div key={f.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-[var(--ink)]">{f.nameBn}</span>
                          <span className="text-[var(--muted)] ml-2">· {f.designation}, {f.department} · {f.phone}</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{f.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {finderResults.matchedTickets.length > 0 && (
                <div className="border border-[var(--line)] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--green-50)] flex items-center justify-between text-xs font-extrabold text-[var(--green-900)]">
                    <span>হেল্পডেস্ক টিকেট ({finderResults.matchedTickets.length})</span>
                    <button type="button" onClick={() => onNavigateSection('tickets')} className="hover:underline cursor-pointer">
                      টিকেট সেকশন →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-white">
                    {finderResults.matchedTickets.map((t) => (
                      <div key={t.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-extrabold text-[var(--green-900)] mr-2">{t.ticketNo}</span>
                          <span className="font-bold text-[var(--ink)]">{t.subject}</span>
                          <span className="text-[var(--muted)] ml-2">· {t.applicantName} ({t.mobile})</span>
                        </div>
                        <span className="font-bold text-[var(--muted)]">{t.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: SMART DATA AUDIT & DUPLICATE CHECKER */}
      {activeTab === 'audit' && (
        <section className="card-box space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="card-heading">ডাটা কোয়ালিটি ও ডুপ্লিকেট চেকার</h3>
              <p className="card-sub mb-0">
                ডুপ্লিকেট মোবাইল, ডুপ্লিকেট NID, ছবি/স্বাক্ষরহীন আবেদন ও মেয়াদোত্তীর্ণ খোলা ব্যাচ স্বয়ংক্রিয়ভাবে শনাক্ত করে।
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyAuditSummary()}
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <i className="bi bi-clipboard-check" aria-hidden="true"></i>
              অডিট সারাংশ কপি করুন
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fff8e6]">
              <p className="text-xs font-semibold text-[#92400e]">ডুপ্লিকেট মোবাইল</p>
              <p className="text-2xl font-extrabold text-[#92400e] tabular-nums mt-0.5">
                {auditReport.duplicateMobiles.length} গ্রুপ
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fff1f2]">
              <p className="text-xs font-semibold text-[#9f1239]">ডুপ্লিকেট NID</p>
              <p className="text-2xl font-extrabold text-[#9f1239] tabular-nums mt-0.5">
                {auditReport.duplicateNids.length} গ্রুপ
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#eff6ff]">
              <p className="text-xs font-semibold text-[#1e40af]">ছবি/স্বাক্ষর নেই</p>
              <p className="text-2xl font-extrabold text-[#1e40af] tabular-nums mt-0.5">
                {auditReport.missingPhotoOrSign.length} জন
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#f4f5f7]">
              <p className="text-xs font-semibold text-[var(--ink)]">পেমেন্ট বাকি</p>
              <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-0.5">
                {auditReport.unpaidApps.length} জন
              </p>
            </div>
          </div>

          {auditReport.expiredOpenBatches.length > 0 && (
            <div className="border border-amber-300 bg-amber-50/70 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-amber-900">
                  মেয়াদোত্তীর্ণ কিন্তু এখনো &lsquo;ভর্তি খোলা&rsquo; আছে ({auditReport.expiredOpenBatches.length}টি)
                </p>
                <button type="button" onClick={() => onNavigateSection('batches')} className="text-xs font-bold text-amber-900 underline cursor-pointer">
                  ব্যাচ বন্ধ করুন →
                </button>
              </div>
              <ul className="space-y-1 text-xs text-amber-950">
                {auditReport.expiredOpenBatches.map((b) => (
                  <li key={b.id}>
                    • <strong>{b.courseName}</strong> ({b.title}) — শেষ তারিখ: {b.applicationDeadline}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {auditReport.duplicateMobiles.length > 0 && (
            <div className="border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#fff8e6] text-xs font-extrabold text-[#92400e]">
                একই মোবাইল নম্বরে একাধিক আবেদন
              </div>
              <div className="divide-y divide-[var(--line)] bg-white text-xs">
                {auditReport.duplicateMobiles.map((group) => (
                  <div key={group.mobile} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-[var(--ink)] tabular-nums">{group.mobile}</span>
                      <span className="text-[var(--muted)] ml-2">({group.list.length}টি আবেদন)</span>
                    </div>
                    <div className="text-[var(--green-900)] font-semibold">
                      {group.list.map((a) => `${a.ref} (${a.nameBn})`).join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {auditReport.duplicateNids.length > 0 && (
            <div className="border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#fff1f2] text-xs font-extrabold text-[#9f1239]">
                একই NID নম্বরে একাধিক আবেদন
              </div>
              <div className="divide-y divide-[var(--line)] bg-white text-xs">
                {auditReport.duplicateNids.map((group) => (
                  <div key={group.nid} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-[var(--ink)] tabular-nums">{group.nid}</span>
                      <span className="text-[var(--muted)] ml-2">({group.list.length}টি আবেদন)</span>
                    </div>
                    <div className="text-[var(--green-900)] font-semibold">
                      {group.list.map((a) => `${a.ref} (${a.nameBn})`).join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {auditReport.missingPhotoOrSign.length > 0 && (
            <div className="border border-[var(--line)] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#eff6ff] flex items-center justify-between text-xs font-extrabold text-[#1e40af]">
                <span>ছবি অথবা স্বাক্ষর অনুপস্থিত ({auditReport.missingPhotoOrSign.length}টি)</span>
                <button type="button" onClick={() => onNavigateSection('admissions')} className="hover:underline cursor-pointer">
                  যাচাই করুন →
                </button>
              </div>
              <div className="divide-y divide-[var(--line)] bg-white text-xs max-h-60 overflow-y-auto">
                {auditReport.missingPhotoOrSign.slice(0, 30).map((a) => (
                  <div key={a.ref} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-[var(--green-900)] mr-2">{a.ref}</strong>
                      {a.nameBn} · {a.mobile}
                    </span>
                    <span className="text-[#9f1239] font-bold">
                      {!a.photoData && !a.signatureData ? 'ছবি ও স্বাক্ষর নেই' : !a.photoData ? 'ছবি নেই' : 'স্বাক্ষর নেই'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {auditReport.totalIssues === 0 && (
            <div className="p-6 rounded-xl border border-emerald-200 bg-emerald-50 text-center text-sm font-bold text-emerald-900">
              <i className="bi bi-check-circle-fill mr-1.5" aria-hidden="true"></i>
              চমৎকার! কোনো ডুপ্লিকেট বা অসম্পূর্ণ আবেদন পাওয়া যায়নি।
            </div>
          )}
        </section>
      )}

      {/* TAB 3: EXAM SEAT PLAN GENERATOR */}
      {activeTab === 'seat_plan' && (
        <section className="card-box space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <h3 className="card-heading">পরীক্ষার সিট প্ল্যান ও রুম ম্যাট্রিক্স জেনারেটর</h3>
              <p className="card-sub mb-0">
                কক্ষপ্রতি আসন সংখ্যা নির্ধারণ করলেই স্বয়ংক্রিয়ভাবে রুমভিত্তিক রোল রেঞ্জ ও আসন বিন্যাস তৈরি হয়ে যাবে।
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={seatRooms.length === 0 || exportingSeatPdf}
                onClick={() => void handleExportSeatPlanPdf()}
                className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>
                {exportingSeatPdf ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
              </button>
              <button
                type="button"
                disabled={seatRooms.length === 0}
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <i className="bi bi-printer-fill" aria-hidden="true"></i>
                প্রিন্ট
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
            <label className="space-y-1 text-xs font-bold text-[var(--ink)]">
              <span>কোর্স / ট্রেড</span>
              <select
                value={seatCourseId}
                onChange={(e) => {
                  setSeatCourseId(e.target.value);
                  setSeatBatchId('all');
                }}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
              >
                <option value="all">সকল কোর্স</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titleBn}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold text-[var(--ink)]">
              <span>ব্যাচ</span>
              <select
                value={seatBatchId}
                onChange={(e) => setSeatBatchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
              >
                <option value="all">সকল ব্যাচ</option>
                {seatBatchesForCourse.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold text-[var(--ink)]">
              <span>আবেদনের অবস্থা</span>
              <select
                value={seatStatusFilter}
                onChange={(e) => setSeatStatusFilter(e.target.value as 'all' | 'নির্বাচিত' | 'অপেক্ষমাণ')}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
              >
                <option value="all">সকল বৈধ প্রার্থী</option>
                <option value="নির্বাচিত">শুধু নির্বাচিত</option>
                <option value="অপেক্ষমাণ">শুধু অপেক্ষমাণ</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold text-[var(--ink)]">
              <span>কক্ষ নাম ও শুরু নং</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={roomPrefix}
                  onChange={(e) => setRoomPrefix(e.target.value)}
                  className="w-1/2 px-2.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
                  placeholder="কক্ষ"
                />
                <input
                  type="number"
                  min={1}
                  max={9999}
                  value={startRoomNo}
                  onChange={(e) => setStartRoomNo(Number(e.target.value) || 101)}
                  className="w-1/2 px-2.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold tabular-nums"
                />
              </div>
            </label>
            <label className="space-y-1 text-xs font-bold text-[var(--ink)]">
              <span>প্রতি কক্ষে আসন</span>
              <input
                type="number"
                min={5}
                max={100}
                value={seatsPerRoom}
                onChange={(e) => setSeatsPerRoom(Number(e.target.value) || 25)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold tabular-nums"
              />
            </label>
          </div>

          {seatRooms.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-[var(--line)] text-center text-sm text-[var(--muted)]">
              নির্বাচিত ফিল্টারে কোনো পরীক্ষার্থী পাওয়া যায়নি।
            </div>
          ) : (
            <div ref={seatSheetRef} className="bg-white border border-[var(--line)] rounded-xl p-5 space-y-5">
              <div className="text-center border-b border-[var(--line)] pb-3 space-y-0.5">
                <p className="text-xs font-bold text-[var(--muted)]">{settings.govtHeaderLine1}</p>
                <p className="text-base font-extrabold text-[var(--green-900)]">{settings.instituteNameBn}</p>
                <p className="text-sm font-bold text-[var(--ink)]">
                  পরীক্ষার আসন বিন্যাস (Exam Seat Plan) · মোট পরীক্ষার্থী: {seatCandidates.length} জন · মোট কক্ষ: {seatRooms.length}টি
                </p>
              </div>

              <div className="overflow-x-auto border border-[var(--line)] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f4f7f4] border-b border-[var(--line)]">
                      <th className="py-2 px-3">কক্ষ নং</th>
                      <th className="py-2 px-3">শুরুর রোল</th>
                      <th className="py-2 px-3">শেষের রোল</th>
                      <th className="py-2 px-3 text-right">মোট পরীক্ষার্থী</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {seatRooms.map((r) => (
                      <tr key={r.roomLabel}>
                        <td className="py-2 px-3 font-extrabold text-[var(--green-900)]">{r.roomLabel}</td>
                        <td className="py-2 px-3 font-semibold tabular-nums">{r.fromRef}</td>
                        <td className="py-2 px-3 font-semibold tabular-nums">{r.toRef}</td>
                        <td className="py-2 px-3 text-right font-extrabold tabular-nums">{r.candidates.length} জন</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-4">
                {seatRooms.map((r) => (
                  <div key={`grid-${r.roomLabel}`} className="border border-[var(--line)] rounded-lg p-3 space-y-2 break-inside-avoid">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-1.5">
                      <span className="text-xs font-extrabold text-[var(--green-900)]">
                        {r.roomLabel} ({r.fromRef} – {r.toRef})
                      </span>
                      <span className="text-[11px] font-bold text-[var(--muted)] tabular-nums">
                        {r.candidates.length} আসন
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-1.5">
                      {r.candidates.map((cand, idx) => (
                        <div key={cand.ref} className="border border-[var(--line)] rounded px-2 py-1.5 bg-[var(--paper)]">
                          <p className="text-[10.5px] font-extrabold text-[var(--green-900)] tabular-nums">
                            আসন {idx + 1}: {cand.ref}
                          </p>
                          <p className="text-[10px] text-[var(--ink)] truncate">{cand.nameBn}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: ONE-CLICK CSV / EXCEL REPORT EXPORTER */}
      {activeTab === 'reports' && (
        <section className="card-box space-y-5">
          <div>
            <h3 className="card-heading">নিরাপদ Excel / CSV রিপোর্ট এক্সপোর্ট সেন্টার</h3>
            <p className="card-sub mb-0">
              বাংলা ইউনিকোড (UTF-8 BOM) সমর্থন ও এক্সেল ফর্মুলা সুরক্ষাসহ যেকোনো ডেটা এক-ক্লিকে ডাউনলোড করুন।
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[var(--line)] bg-[var(--paper)] space-y-3">
            <p className="text-xs font-extrabold text-[var(--green-900)]">ফিল্টারসহ ভর্তি আবেদন এক্সপোর্ট</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={exportCourseId}
                onChange={(e) => setExportCourseId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
              >
                <option value="all">সকল কোর্স / ট্রেড</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titleBn}
                  </option>
                ))}
              </select>
              <select
                value={exportStatus}
                onChange={(e) => setExportStatus(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-semibold"
              >
                <option value="all">সকল অবস্থা</option>
                <option value="অপেক্ষমাণ">অপেক্ষমাণ</option>
                <option value="নির্বাচিত">নির্বাচিত</option>
                <option value="অপেক্ষমাণ তালিকা">অপেক্ষমাণ তালিকা</option>
                <option value="বাতিল">বাতিল</option>
              </select>
              <button
                type="button"
                onClick={handleExportApplications}
                className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <i className="bi bi-download" aria-hidden="true"></i>
                ভর্তি আবেদন CSV ডাউনলোড
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              {
                title: 'নির্বাচিত প্রশিক্ষণার্থী তালিকা',
                count: applications.filter((a) => a.appStatus === 'নির্বাচিত').length,
                icon: 'bi-mortarboard-fill',
                action: handleExportSelectedTrainees,
              },
              {
                title: 'জব পোর্টাল আবেদন তালিকা',
                count: jobApplications.length,
                icon: 'bi-briefcase-fill',
                action: handleExportJobApps,
              },
              {
                title: 'পেমেন্ট ও TrxID রিপোর্ট',
                count: payments.length,
                icon: 'bi-credit-card-fill',
                action: handleExportPayments,
              },
              {
                title: 'প্রশিক্ষক ও স্টাফ ডিরেক্টরি',
                count: faculty.length,
                icon: 'bi-person-badge-fill',
                action: handleExportFaculty,
              },
              {
                title: 'হেল্পডেস্ক টিকেট রিপোর্ট',
                count: tickets.length,
                icon: 'bi-chat-square-dots-fill',
                action: handleExportTickets,
              },
            ].map((card) => (
              <div
                key={card.title}
                className="p-4 rounded-xl border border-[var(--line)] bg-white flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-[var(--green-50)] text-[var(--green-900)] grid place-items-center shrink-0">
                      <i className={`bi ${card.icon}`} aria-hidden="true"></i>
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-[var(--ink)]">{card.title}</p>
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">{card.count}টি রেকর্ড</p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={card.action}
                  className="w-full py-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <i className="bi bi-file-earmark-arrow-down-fill" aria-hidden="true"></i>
                  CSV ডাউনলোড
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 5: DEADLINE RADAR & ADMIN TODO SCRATCHPAD */}
      {activeTab === 'deadlines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 card-box space-y-4">
            <div>
              <h3 className="card-heading">আসন্ন ডেডলাইন ও পরীক্ষার রাডার</h3>
              <p className="card-sub mb-0">
                ভর্তি আবেদনের শেষ তারিখ, ভর্তি পরীক্ষা ও চাকরির সার্কুলারের সময়সীমা স্বয়ংক্রিয়ভাবে ট্র্যাক করে।
              </p>
            </div>

            {deadlineItems.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[var(--line)] text-center text-sm text-[var(--muted)]">
                কোনো আসন্ন ডেডলাইন পাওয়া যায়নি।
              </div>
            ) : (
              <div className="space-y-2">
                {deadlineItems.map((item) => {
                  const badgeText =
                    item.daysLeft < 0
                      ? `${Math.abs(item.daysLeft)} দিন আগে শেষ`
                      : item.daysLeft === 0
                        ? 'আজই শেষ দিন!'
                        : `${item.daysLeft} দিন বাকি`;
                  const badgeClass =
                    item.daysLeft < 0
                      ? 'bg-[#fee2e2] text-[#991b1b]'
                      : item.daysLeft <= 3
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'bg-[#dcfce7] text-[#166534]';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateSection(item.targetSection)}
                      className="w-full text-left p-3.5 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--green-50)] flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[var(--muted)]">
                          {item.type} · {item.date}
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold text-[var(--ink)] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">{item.subtitle}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 tabular-nums ${badgeClass}`}>
                        {badgeText}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 card-box space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="card-heading">অ্যাডমিন কুইক টাস্ক লিস্ট</h3>
                <p className="card-sub mb-0">দৈনন্দিন কাজের নোট (শুধু এই ব্রাউজারে সংরক্ষিত থাকে)।</p>
              </div>
              {todos.some((t) => t.done) && (
                <button
                  type="button"
                  onClick={() => setTodos((prev) => prev.filter((t) => !t.done))}
                  className="text-[11px] font-bold text-[#9f1239] hover:underline shrink-0 cursor-pointer"
                >
                  সম্পন্নগুলো মুছুন
                </button>
              )}
            </div>

            <form onSubmit={handleAddTodo} className="flex gap-2">
              <input
                type="text"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                placeholder="নতুন কাজের নোট লিখুন..."
                maxLength={180}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-semibold focus:outline-none focus:border-[var(--green-700)]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold shrink-0 cursor-pointer"
              >
                যোগ করুন
              </button>
            </form>

            {todos.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[var(--line)] text-center text-xs text-[var(--muted)]">
                এখনো কোনো টাস্ক যোগ করা হয়নি।
              </div>
            ) : (
              <ul className="space-y-2 max-h-[380px] overflow-y-auto">
                {todos.map((todo) => (
                  <li
                    key={todo.id}
                    className="p-2.5 rounded-xl border border-[var(--line)] bg-white flex items-start justify-between gap-2"
                  >
                    <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={todo.done}
                        onChange={() =>
                          setTodos((prev) =>
                            prev.map((item) =>
                              item.id === todo.id ? { ...item, done: !item.done } : item
                            )
                          )
                        }
                        className="mt-0.5 accent-[var(--green-900)]"
                      />
                      <span
                        className={`text-xs font-semibold break-words ${
                          todo.done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'
                        }`}
                      >
                        {todo.text}
                        <span className="block text-[10px] text-[var(--muted)] mt-0.5 font-normal">
                          {todo.createdAt}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label="মুছে ফেলুন"
                      onClick={() => setTodos((prev) => prev.filter((item) => item.id !== todo.id))}
                      className="text-[var(--muted)] hover:text-[#9f1239] p-1 cursor-pointer"
                    >
                      <i className="bi bi-trash3-fill text-xs" aria-hidden="true"></i>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
