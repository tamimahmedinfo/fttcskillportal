import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { CourseResultTranscriptModal } from '../components/CourseResultTranscriptModal';
import { FacultyProfileModal } from '../components/FacultyProfileModal';
import {
  EASE_SMOOTH,
  RevealSection,
} from '../components/MotionPrimitives';
import { OfficialResultNoticeSheet } from '../components/OfficialResultNoticeSheet';
import { PortalHeader } from '../components/PortalHeader';
import { SupportFooter } from '../components/SupportFooter';
import { getFacultyProfileRichnessCount } from '../data/trainerScope';
import { getAdminAuthToken } from '../utils/adminAuth';
import { getStudentAuthToken } from '../hooks/useStudentSession';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { auth } from '../lib/firebase';
import { loadCloudPublicFaculty, saveCloudTicket } from '../services/firebaseBackend';
import { getSafeInitials, sanitizePhoneInput } from '../utils/bengaliText';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import type {
  AdmissionExamResultRecord,
  AdmissionNoticeSheet,
  PublicFacultyMember,
  StudentMarkRecord,
  SupportTicket,
} from '../types';

interface VerifiedCertInfo {
  certNo: string;
  traineeRef: string;
  traineeNameBn: string;
  traineeNameEn: string;
  fatherNameBn?: string;
  courseName: string;
  batchTitle: string;
  level: string;
  issueDate: string;
  grade: string;
  status: string;
}

interface VerifiedReceiptInfo {
  source: 'custom_receipt' | 'payment';
  receiptNo: string;
  receiptStatus: string;
  issuedDate: string;
  payerNameMasked: string;
  refMasked: string;
  courseName: string;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  method: string;
  itemCount: number;
}

interface SupportPageProps {
  currentPath: string;
  initialVerifyCert?: string;
  initialVerifyReceipt?: string;
  initialTab?: 'verify' | 'ticket' | 'faculty';
  initialFacultyId?: string;
  onNavigate: (path: string) => void;
}

const CATEGORIES = [
  'ভর্তি ও প্রবেশপত্র',
  'তথ্য সংশোধন',
  'সনদপত্র',
  'জব পোর্টাল',
  'অন্যান্য',
];

export function SupportPage({
  currentPath,
  initialVerifyCert,
  initialVerifyReceipt,
  initialTab,
  initialFacultyId,
  onNavigate,
}: SupportPageProps) {
  const settings = useSiteSettings();
  const [activeTab, setActiveTab] = useState<'verify' | 'ticket' | 'faculty'>(
    initialVerifyCert || initialVerifyReceipt ? 'verify' : initialFacultyId ? 'faculty' : initialTab || 'verify'
  );

  // Certificate verification state
  const [certQuery, setCertQuery] = useState(initialVerifyCert || '');
  const [verifying, setVerifying] = useState(false);
  const [verifiedCert, setVerifiedCert] = useState<VerifiedCertInfo | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Money receipt verification state
  const [receiptQuery, setReceiptQuery] = useState(initialVerifyReceipt || '');
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedReceiptInfo | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  // Published course result lookup state (requires Roll + Mobile or logged-in token)
  const [resultQuery, setResultQuery] = useState('');
  const [resultMobile, setResultMobile] = useState('');
  const [checkingResult, setCheckingResult] = useState(false);
  const [verifiedResult, setVerifiedResult] = useState<StudentMarkRecord | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [transcriptRecord, setTranscriptRecord] = useState<StudentMarkRecord | null>(null);

  // Admission exam result lookup state (requires Roll + Mobile or logged-in token)
  const [admissionQuery, setAdmissionQuery] = useState('');
  const [admissionMobile, setAdmissionMobile] = useState('');
  const [checkingAdmission, setCheckingAdmission] = useState(false);
  const [verifiedAdmission, setVerifiedAdmission] = useState<AdmissionExamResultRecord | null>(
    null
  );
  const [admissionError, setAdmissionError] = useState<string | null>(null);

  // Published official circular roll notices
  const [publishedNotices, setPublishedNotices] = useState<AdmissionNoticeSheet[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState('');
  const [showOfficialNotice, setShowOfficialNotice] = useState(false);
  const [downloadingNoticePdf, setDownloadingNoticePdf] = useState(false);
  const publicNoticeRef = useRef<HTMLDivElement | null>(null);

  // Public faculty state
  const [faculty, setFaculty] = useState<PublicFacultyMember[]>([]);
  const [loadingFaculty, setLoadingFaculty] = useState(false);
  const [facultyError, setFacultyError] = useState<string | null>(null);
  const [facultySearch, setFacultySearch] = useState('');
  const [facultyDeptFilter, setFacultyDeptFilter] = useState('সব');
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});
  const [selectedFaculty, setSelectedFaculty] = useState<PublicFacultyMember | null>(null);

  // Support ticket submission state
  const [applicantName, setApplicantName] = useState('');
  const [mobile, setMobile] = useState('');
  const [refNo, setRefNo] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [createdTicketNo, setCreatedTicketNo] = useState<string | null>(null);

  // Track tickets state
  const [trackMobile, setTrackMobile] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackedTickets, setTrackedTickets] = useState<SupportTicket[] | null>(null);

  const runVerify = useCallback(async (queryText: string) => {
    const q = queryText.trim();
    if (!q) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifiedCert(null);
    try {
      const res = await fetch(`/api/certificates/verify?cert=${encodeURIComponent(q)}`);
      const json = (await res.json()) as {
        status: string;
        certificate?: VerifiedCertInfo;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.certificate) {
        setVerifiedCert(json.certificate);
      } else {
        setVerifyError(json.message || 'সনদপত্রটি পাওয়া যায়নি।');
      }
    } catch {
      setVerifyError('সার্ভার থেকে যাচাই করা যায়নি।');
    } finally {
      setVerifying(false);
    }
  }, []);

  async function runResultVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = resultQuery.trim();
    const m = resultMobile.replace(/[^0-9]/g, '');
    if (!q) return;
    const authToken = getAdminAuthToken() || getStudentAuthToken();
    if (!authToken && (m.length !== 11 || !m.startsWith('01'))) {
      setResultError('ব্যক্তিগত ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }
    setCheckingResult(true);
    setResultError(null);
    setVerifiedResult(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const qs = `ref=${encodeURIComponent(q)}${m ? `&mobile=${encodeURIComponent(m)}` : ''}`;
      const res = await fetch(`/api/results/verify?${qs}`, { headers });
      const json = (await res.json()) as {
        status: string;
        result?: StudentMarkRecord;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.result) {
        setVerifiedResult(json.result);
      } else {
        setResultError(json.message || 'প্রকাশিত ফলাফল পাওয়া যায়নি।');
      }
    } catch {
      setResultError('সার্ভার থেকে ফলাফল যাচাই করা যায়নি।');
    } finally {
      setCheckingResult(false);
    }
  }

  async function runAdmissionResultVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = admissionQuery.trim();
    const m = admissionMobile.replace(/[^0-9]/g, '');
    if (!q) return;
    const authToken = getAdminAuthToken() || getStudentAuthToken();
    if (!authToken && (m.length !== 11 || !m.startsWith('01'))) {
      setAdmissionError('ব্যক্তিগত ভর্তি ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }
    setCheckingAdmission(true);
    setAdmissionError(null);
    setVerifiedAdmission(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const qs = `ref=${encodeURIComponent(q)}${m ? `&mobile=${encodeURIComponent(m)}` : ''}`;
      const res = await fetch(`/api/admission-results/verify?${qs}`, { headers });
      const json = (await res.json()) as {
        status: string;
        result?: AdmissionExamResultRecord;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.result) {
        setVerifiedAdmission(json.result);
      } else {
        setAdmissionError(
          json.message || 'এই রোল নম্বরের কোনো প্রকাশিত ভর্তি পরীক্ষার ফলাফল পাওয়া যায়নি।'
        );
      }
    } catch {
      setAdmissionError('সার্ভার থেকে ভর্তি পরীক্ষার ফলাফল যাচাই করা যায়নি।');
    } finally {
      setCheckingAdmission(false);
    }
  }

  const runReceiptVerify = useCallback(async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setVerifyingReceipt(true);
    setReceiptError(null);
    setVerifiedReceipt(null);
    try {
      const res = await fetch(`/api/verify/receipt/${encodeURIComponent(code)}`);
      const json = (await res.json()) as {
        status?: string;
        verified?: VerifiedReceiptInfo;
        message?: string;
      };
      if (res.ok && json.verified) {
        setVerifiedReceipt(json.verified);
      } else {
        setReceiptError(json.message || 'এই রিসিট বা ট্রানজেকশন নম্বরের কোনো রেকর্ড পাওয়া যায়নি।');
      }
    } catch {
      setReceiptError('সার্ভার থেকে রিসিট যাচাই করা যায়নি।');
    } finally {
      setVerifyingReceipt(false);
    }
  }, []);

  useEffect(() => {
    if (initialVerifyReceipt) {
      setActiveTab('verify');
      setReceiptQuery(initialVerifyReceipt);
      void runReceiptVerify(initialVerifyReceipt);
    } else if (initialVerifyCert) {
      setActiveTab('verify');
      setCertQuery(initialVerifyCert);
      void runVerify(initialVerifyCert);
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialVerifyCert, initialVerifyReceipt, runVerify, runReceiptVerify]);

  const handleTabChange = useCallback((tab: 'verify' | 'ticket' | 'faculty') => {
    setActiveTab(tab);
    const nextUrl = tab === 'verify' ? '/support' : `/support?tab=${tab}`;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const loadFaculty = useCallback(async () => {
    setLoadingFaculty(true);
    setFacultyError(null);
    try {
      const [localJson, cloudFaculty] = await Promise.all([
        fetch('/api/faculty')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null) as Promise<{ faculty?: PublicFacultyMember[] } | null>,
        loadCloudPublicFaculty(),
      ]);
      const localList = Array.isArray(localJson?.faculty) ? localJson.faculty : [];
      if (cloudFaculty.length > 0) {
        const localMap = new Map(localList.map((f) => [f.id, f]));
        const merged = cloudFaculty.map((cf) => {
          const local = localMap.get(cf.id);
          return (local ? { ...local, ...cf } : cf) as unknown as PublicFacultyMember;
        });
        setFaculty(merged);
      } else if (localList.length > 0 || localJson) {
        setFaculty(localList);
      } else {
        throw new Error('No faculty source reachable');
      }
    } catch {
      setFacultyError('প্রশিক্ষকমণ্ডলীর তথ্য লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setLoadingFaculty(false);
    }
  }, []);

  useEffect(() => {
    void loadFaculty();
  }, [loadFaculty]);

  useEffect(() => {
    if (!initialFacultyId || faculty.length === 0) return;
    const match = faculty.find((f) => f.id === initialFacultyId);
    if (match) {
      setActiveTab('faculty');
      setSelectedFaculty(match);
    }
  }, [initialFacultyId, faculty]);

  const facultyDepartments = useMemo(() => {
    const unique = Array.from(
      new Set(faculty.map((f) => f.department).filter((d): d is string => Boolean(d && d.trim())))
    );
    return ['সব', ...unique];
  }, [faculty]);

  const filteredFaculty = useMemo(() => {
    const q = facultySearch.trim().toLowerCase();
    return faculty.filter((f) => {
      const matchDept = facultyDeptFilter === 'সব' || f.department === facultyDeptFilter;
      if (!matchDept) return false;
      if (!q) return true;
      return (
        f.nameBn.toLowerCase().includes(q) ||
        (f.nameEn || '').toLowerCase().includes(q) ||
        f.designation.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        (f.qualification || '').toLowerCase().includes(q) ||
        (f.specialization || '').toLowerCase().includes(q) ||
        (f.skills || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [faculty, facultyDeptFilter, facultySearch]);

  useEffect(() => {
    fetch('/api/admission-notices/published')
      .then((res) => res.json())
      .then((json: { notices?: AdmissionNoticeSheet[] }) => {
        const list = json.notices || [];
        setPublishedNotices(list);
        if (list.length > 0) {
          setSelectedNoticeId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const activePublicNotice = useMemo(
    () => publishedNotices.find((n) => n.id === selectedNoticeId) || publishedNotices[0] || null,
    [publishedNotices, selectedNoticeId]
  );

  async function handleDownloadPublicNoticePdf() {
    if (!publicNoticeRef.current || !activePublicNotice) return;
    setDownloadingNoticePdf(true);
    try {
      await exportElementToA4Pdf({
        element: publicNoticeRef.current,
        filename: `FenchuganjTTC-Official-Admission-Result-${activePublicNotice.id}.pdf`,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `ভর্তি পরীক্ষার ফলাফল — ${activePublicNotice.courseTitle}`,
      });
    } catch (err) {
      console.error('Public notice PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ ডাউনলোড ব্যর্থ হয়েছে',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloadingNoticePdf(false);
    }
  }

  useEffect(() => {
    if (window.location.hash === '#admissionResultSection') {
      setTimeout(() => {
        document
          .getElementById('admissionResultSection')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, []);

  async function handleSubmitTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanMob = mobile.replace(/[^0-9]/g, '');
    if (cleanMob.length !== 11 || !cleanMob.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক মোবাইল নম্বর দিন',
        text: '১১ ডিজিটের মোবাইল নম্বর (01XXXXXXXXX) লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSubmittingTicket(true);
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          mobile: cleanMob,
          refNo: refNo.trim() || undefined,
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const json = (await res.json()) as {
        status: string;
        ticket?: SupportTicket;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.ticket) {
        if (auth.currentUser?.emailVerified) {
          void saveCloudTicket(json.ticket, auth.currentUser.uid).catch(() => {});
        }
        setCreatedTicketNo(json.ticket.ticketNo);
        setTrackMobile(cleanMob);
        setApplicantName('');
        setSubject('');
        setMessage('');
        await Swal.fire({
          icon: 'success',
          title: 'টিকেট জমা হয়েছে',
          text: `আপনার টিকেট নম্বর: ${json.ticket.ticketNo}। মোবাইল নম্বর দিয়ে উত্তর ট্র্যাক করতে পারবেন।`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'টিকেট জমা দেওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSubmittingTicket(false);
    }
  }

  async function handleTrackTickets(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanMob = trackMobile.replace(/[^0-9]/g, '');
    if (cleanMob.length !== 11 || !cleanMob.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'মোবাইল নম্বর দিন',
        text: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setTracking(true);
    try {
      const res = await fetch(`/api/tickets/track?mobile=${encodeURIComponent(cleanMob)}`);
      const json = (await res.json()) as { status: string; tickets?: SupportTicket[] };
      setTrackedTickets(json.tickets || []);
    } finally {
      setTracking(false);
    }
  }

  const hidePageChromeForPrint = showOfficialNotice || Boolean(transcriptRecord);

  return (
    <>
      <div className={hidePageChromeForPrint ? 'no-print' : undefined}>
        <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />
      </div>

      <main className="portal-container">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, ease: EASE_SMOOTH }}
          className={`intro flex flex-col lg:flex-row lg:items-center justify-between gap-4${
            hidePageChromeForPrint ? ' no-print' : ''
          }`}
        >
          <div className="min-w-0">
            <h1>
              {activeTab === 'faculty'
                ? 'অধ্যক্ষ ও প্রশিক্ষকমণ্ডলী ডিরেক্টরি'
                : activeTab === 'ticket'
                  ? 'অনলাইন সহায়তা ও হেল্পডেস্ক'
                  : 'সনদ, ভর্তি ফলাফল যাচাই ও হেল্পডেস্ক'}
            </h1>
            <p>
              {activeTab === 'faculty'
                ? `${settings.instituteNameBn}-এ কর্মরত অভিজ্ঞ কারিগরি প্রশিক্ষক ও প্রশাসনিক কর্মকর্তাদের সম্পূর্ণ তালিকা`
                : `${settings.instituteNameBn}-এর ভর্তি পরীক্ষার ফলাফল, সনদ যাচাই করুন, প্রশিক্ষকদের পরিচিতি দেখুন এবং যেকোনো সহায়তার জন্য টিকেট জমা দিন`}
            </p>
          </div>
          <div
            role="tablist"
            aria-label="হেল্পডেস্ক ও ডিরেক্টরি বিভাগ"
            className="flex flex-nowrap overflow-x-auto max-w-full min-w-0 shrink-0 gap-1 sm:gap-1.5 bg-white/10 p-1 rounded-xl border border-white/20 self-start lg:self-center"
          >
            {(
              [
                { id: 'verify', label: 'সনদ ও ফলাফল যাচাই' },
                { id: 'ticket', label: 'সহায়তা টিকেট' },
                { id: 'faculty', label: 'প্রশিক্ষকমণ্ডলী' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabChange(tab.id)}
                  className={`relative z-10 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[#2a1d00]'
                      : 'bg-transparent text-white hover:bg-white/15'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="support-main-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-[var(--amber)] rounded-lg -z-10"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </motion.section>

        {/* Tab 1: Certificate Verification */}
        {activeTab === 'verify' && (
          <RevealSection>
          <section
            className={`card-box space-y-5 max-w-3xl w-full mx-auto${
              hidePageChromeForPrint ? ' no-print' : ''
            }`}
          >
            <div>
              <h2 className="card-heading">অনলাইন সনদপত্র যাচাই (Certificate Verification)</h2>
              <p className="card-sub mb-0">
                গোপনীয়তা সুরক্ষার জন্য শুধুমাত্র সঠিক সনদ নম্বর (যেমন: TTC-RMU-2026-001) দিয়ে সনদের সত্যতা যাচাই করা যাবে
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runVerify(certQuery);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                required
                placeholder="সঠিক সনদ নম্বর লিখুন (যেমন: TTC-RMU-2026-001)"
                className="form-control flex-1 min-w-0"
                value={certQuery}
                onChange={(e) => setCertQuery(e.target.value)}
              />
              <button
                type="submit"
                disabled={verifying}
                className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
              >
                <i className="bi bi-patch-check-fill" aria-hidden="true"></i>{' '}
                {verifying ? 'যাচাই হচ্ছে...' : 'সনদ যাচাই করুন'}
              </button>
            </form>

            <AnimatePresence>
            {verifyError && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="status-banner st-danger"
              >
                <i className="bi bi-x-circle-fill" aria-hidden="true"></i>
                <span>{verifyError}</span>
              </motion.div>
            )}

            {verifiedCert && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                className="border border-[#b6dfc7] bg-[#f8fcfa] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ebe1] pb-3">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                      সনদ নম্বর: {verifiedCert.certNo} · রোল: {verifiedCert.traineeRef}
                    </p>
                    <h3 className="text-lg font-extrabold text-[var(--ink)]">
                      {verifiedCert.traineeNameBn} ({verifiedCert.traineeNameEn})
                    </h3>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                      verifiedCert.status === 'সক্রিয়'
                        ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                        : 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                    }`}
                  >
                    অবস্থা: {verifiedCert.status}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-[var(--muted)] block">ট্রেড / কোর্স</span>
                    <strong className="text-[var(--ink)]">{verifiedCert.courseName}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--muted)] block">ব্যাচ ও লেভেল</span>
                    <strong className="text-[var(--ink)]">
                      {verifiedCert.batchTitle} · {verifiedCert.level}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--muted)] block">মূল্যায়ন / গ্রেড</span>
                    <strong className="text-[var(--green-700)]">{verifiedCert.grade}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--muted)] block">ইস্যু তারিখ</span>
                    <strong className="tabular-nums">{verifiedCert.issueDate}</strong>
                  </div>
                </div>
              </motion.div>
            )}
            </AnimatePresence>
          </section>
          </RevealSection>
        )}

        {activeTab === 'verify' && (
          <section
            className={`card-box space-y-5 max-w-3xl w-full mx-auto${
              hidePageChromeForPrint ? ' no-print' : ''
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="card-heading">প্রকাশিত ফলাফল ও নম্বরপত্র যাচাই (Result Verification)</h2>
                <p className="card-sub mb-0">
                  গোপনীয়তার স্বার্থে আপনার রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিয়ে নিজস্ব ফলাফল ও নম্বরপত্র দেখুন
                </p>
              </div>
              <a
                href="/results?tab=course"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/results?tab=course');
                }}
                className="text-xs font-bold text-[var(--green-700)] hover:underline whitespace-nowrap shrink-0"
              >
                ফলাফল ও সনদ সেবা →
              </a>
            </div>

            <form onSubmit={(e) => void runResultVerify(e)} className="grid sm:grid-cols-[1fr_1fr_auto] gap-2.5">
              <input
                type="text"
                required
                placeholder="রোল নম্বর (যেমন: ELW-103)"
                className="form-control min-w-0"
                value={resultQuery}
                onChange={(e) => setResultQuery(e.target.value)}
              />
              <input
                type="tel"
                inputMode="tel"
                maxLength={16}
                placeholder="নিবন্ধিত মোবাইল (01XXXXXXXXX)"
                className="form-control min-w-0 tabular-nums"
                value={resultMobile}
                onChange={(e) => setResultMobile(sanitizePhoneInput(e.target.value))}
              />
              <button
                type="submit"
                disabled={checkingResult}
                className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
              >
                <i className="bi bi-clipboard2-check-fill" aria-hidden="true"></i>{' '}
                {checkingResult ? 'খোঁজা হচ্ছে...' : 'ফলাফল দেখুন'}
              </button>
            </form>

            {resultError && (
              <div className="status-banner st-danger">
                <i className="bi bi-x-circle-fill" aria-hidden="true"></i>
                <span>{resultError}</span>
              </div>
            )}

            {verifiedResult && (
              <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ebe1] pb-3">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                      রোল: {verifiedResult.traineeRef} · {verifiedResult.courseName}
                    </p>
                    <h3 className="text-lg font-extrabold text-[var(--ink)]">
                      {verifiedResult.traineeNameBn} ({verifiedResult.traineeNameEn})
                    </h3>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                      verifiedResult.passed
                        ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                        : 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                    }`}
                  >
                    {verifiedResult.grade}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center tabular-nums">
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">লিখিত (৩০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">{verifiedResult.writtenMarks}</p>
                  </div>
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">প্র্যাকটিক্যাল (৫০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">{verifiedResult.practicalMarks}</p>
                  </div>
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">মৌখিক (১০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">{verifiedResult.vivaMarks}</p>
                  </div>
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">উপস্থিতি (১০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">{verifiedResult.attendanceMarks}</p>
                  </div>
                  <div className="bg-[var(--green-900)] text-white rounded-xl p-2.5 col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-[#cfe3da]">মোট (১০০)</p>
                    <p className="text-base font-extrabold text-[#f2b01e]">{verifiedResult.totalMarks}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {verifiedResult.remarks ? (
                    <p className="text-xs text-[#4b584f] font-medium">
                      মন্তব্য: {verifiedResult.remarks}
                    </p>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setTranscriptRecord(verifiedResult)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap hover:bg-[var(--green-700)] transition-colors"
                  >
                    <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>
                    অফিশিয়াল নম্বরপত্র ও PDF দেখুন
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Admission Exam Result & Published Merit Sheet */}
        {activeTab === 'verify' && (
          <section
            id="admissionResultSection"
            className={`card-box space-y-5 max-w-3xl w-full mx-auto${
              hidePageChromeForPrint ? ' no-print' : ''
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="card-heading">
                  ভর্তি পরীক্ষার ফলাফল যাচাই (Admission Exam Result)
                </h2>
                <p className="card-sub mb-0">
                  ব্যক্তিগত তথ্যের নিরাপত্তায় আপনার আবেদন রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিয়ে ফলাফল দেখুন
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/results?tab=admission"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/results?tab=admission');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-700)] hover:bg-[#f4f7f4] whitespace-nowrap"
                >
                  রোল শীট ও ফলাফল পাতা →
                </a>
              </div>
            </div>

            <form
              onSubmit={(e) => void runAdmissionResultVerify(e)}
              className="grid sm:grid-cols-[1fr_1fr_auto] gap-2.5"
            >
              <input
                type="text"
                required
                placeholder="আবেদন রোল নম্বর (যেমন: DBP-101)"
                className="form-control min-w-0"
                value={admissionQuery}
                onChange={(e) => setAdmissionQuery(e.target.value)}
              />
              <input
                type="tel"
                inputMode="tel"
                maxLength={16}
                placeholder="নিবন্ধিত মোবাইল (01XXXXXXXXX)"
                className="form-control min-w-0 tabular-nums"
                value={admissionMobile}
                onChange={(e) => setAdmissionMobile(sanitizePhoneInput(e.target.value))}
              />
              <button
                type="submit"
                disabled={checkingAdmission}
                className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
              >
                <i className="bi bi-trophy-fill" aria-hidden="true"></i>{' '}
                {checkingAdmission ? 'খোঁজা হচ্ছে...' : 'ভর্তি রেজাল্ট দেখুন'}
              </button>
            </form>

            {admissionError && (
              <div className="status-banner st-danger">
                <i className="bi bi-x-circle-fill" aria-hidden="true"></i>
                <span>{admissionError}</span>
              </div>
            )}

            {verifiedAdmission && (
              <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ebe1] pb-3">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                      রোল: {verifiedAdmission.applicantRef} · {verifiedAdmission.courseName} ·{' '}
                      {verifiedAdmission.batchTitle}
                    </p>
                    <h3 className="text-lg font-extrabold text-[var(--ink)]">
                      {verifiedAdmission.applicantNameBn} ({verifiedAdmission.applicantNameEn})
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {verifiedAdmission.meritRank && (
                      <span className="px-3 py-1 rounded-lg text-xs font-extrabold bg-white border border-[var(--line)] text-[var(--green-900)] tabular-nums">
                        মেধাক্রম: #{verifiedAdmission.meritRank}
                      </span>
                    )}
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                        verifiedAdmission.resultStatus === 'নির্বাচিত (Merit)'
                          ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                          : verifiedAdmission.resultStatus === 'অকৃতকার্য'
                            ? 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                            : 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d19b]'
                      }`}
                    >
                      {verifiedAdmission.resultStatus}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center tabular-nums">
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">লিখিত (৫০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">
                      {verifiedAdmission.writtenScore}
                    </p>
                  </div>
                  <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                    <p className="text-[11px] text-[var(--muted)]">মৌখিক/ব্যবহারিক (৫০)</p>
                    <p className="text-base font-extrabold text-[var(--ink)]">
                      {verifiedAdmission.practicalVivaScore}
                    </p>
                  </div>
                  <div className="bg-[var(--green-900)] text-white rounded-xl p-2.5">
                    <p className="text-[11px] text-[#cfe3da]">মোট (১০০)</p>
                    <p className="text-base font-extrabold text-[#f2b01e]">
                      {verifiedAdmission.totalScore}
                    </p>
                  </div>
                </div>

                {verifiedAdmission.remarks && (
                  <p className="text-xs text-[#4b584f] font-medium">
                    মন্তব্য: {verifiedAdmission.remarks}
                  </p>
                )}

                {verifiedAdmission.resultStatus === 'নির্বাচিত (Merit)' && (
                  <div className="pt-1">
                    <a
                      href={`/download?ref=${encodeURIComponent(verifiedAdmission.applicantRef)}&doc=admit`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(
                          `/download?ref=${encodeURIComponent(verifiedAdmission.applicantRef)}&doc=admit`
                        );
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors"
                    >
                      <i className="bi bi-person-vcard-fill" aria-hidden="true"></i>
                      প্রবেশপত্র (Admit Card) ডাউনলোড করুন
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-[#c5dfd2] bg-[#f8fcfa] px-4 py-3 flex items-start gap-2.5 text-xs text-[#364940]">
              <i className="bi bi-shield-check text-[var(--green-700)] text-base mt-0.5 shrink-0" aria-hidden="true"></i>
              <span>
                প্রার্থীদের গোপনীয়তা সুরক্ষিত রাখতে সম্পূর্ণ নাম-তালিকা পাবলিক পোর্টালে প্রদর্শন করা হয় না। শুধুমাত্র অফিশিয়াল রোল-নম্বর সার্কুলার ও নিজস্ব যাচাইকৃত ফলাফল দেখা যাবে।
              </span>
            </div>
            {publishedNotices.length > 0 && activePublicNotice && (
              <div className="pt-3 border-t border-[var(--line)]">
                <div className="rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--green-900)]">
                      অফিশিয়াল চূড়ান্ত ফলাফল সার্কুলার ({publishedNotices.length}টি প্রকাশিত)
                    </p>
                    <p className="text-xs text-[#3b5748] truncate">
                      {activePublicNotice.courseTitle} · স্মারক নংঃ {activePublicNotice.memoNo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showOfficialNotice;
                      setShowOfficialNotice(next);
                      if (next) {
                        setTimeout(() => {
                          document
                            .getElementById('officialAdmissionNoticeViewer')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 80);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--green-700)] transition-colors"
                  >
                    <i className="bi bi-file-earmark-text-fill" aria-hidden="true"></i>{' '}
                    {showOfficialNotice
                      ? 'অফিশিয়াল নোটিশ বন্ধ করুন'
                      : 'অফিশিয়াল ফলাফল নোটিশ (রোল শীট) দেখুন'}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'verify' && showOfficialNotice && activePublicNotice && (
          <section
            id="officialAdmissionNoticeViewer"
            className="card-box space-y-4 max-w-5xl w-full mx-auto"
          >
            <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[var(--green-900)]">
                  অফিশিয়াল চূড়ান্ত ফলাফল বিজ্ঞপ্তি (A4 প্রিন্ট ও পিডিএফ)
                </h3>
                <p className="text-xs text-[var(--muted)] truncate">
                  {activePublicNotice.courseTitle} · তারিখঃ {activePublicNotice.noticeDateBn}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {publishedNotices.length > 1 && (
                  <select
                    aria-label="প্রকাশিত ফলাফল সার্কুলার নির্বাচন"
                    className="form-select sm:w-64 min-h-[38px] py-1.5 text-xs font-bold"
                    value={activePublicNotice.id}
                    onChange={(e) => setSelectedNoticeId(e.target.value)}
                  >
                    {publishedNotices.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.courseTitle} ({n.noticeDateBn})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={downloadingNoticePdf}
                  onClick={() => void handleDownloadPublicNoticePdf()}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>{' '}
                  {downloadingNoticePdf ? 'তৈরি হচ্ছে...' : 'A4 পিডিএফ ডাউনলোড'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-printer-fill" aria-hidden="true"></i> প্রিন্ট করুন
                </button>
              </div>
            </div>

            <div className="sheet-preview-scroll">
              <OfficialResultNoticeSheet
                ref={publicNoticeRef}
                notice={activePublicNotice}
                settings={settings}
              />
            </div>
          </section>
        )}

        {activeTab === 'verify' && (
          <section className="card-box space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--green-50)] border border-[#b6dfc7] text-[var(--green-900)] flex items-center justify-center text-lg shrink-0">
                <i className="bi bi-receipt-cutoff" aria-hidden="true"></i>
              </div>
              <div>
                <h2 className="card-heading mb-0">মানি রিসিট ও পেমেন্ট যাচাই (QR ভেরিফিকেশন)</h2>
                <p className="card-sub mb-0">
                  ইস্যুকৃত মানি রিসিট নং (MR-...) অথবা পেমেন্ট TrxID লিখে সত্যতা যাচাই করুন।
                </p>
              </div>
            </div>

            <form
              className="flex flex-col sm:flex-row gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                void runReceiptVerify(receiptQuery);
              }}
            >
              <input
                type="text"
                className="form-control flex-1 uppercase tabular-nums"
                placeholder="যেমন: MR-202612-0001 অথবা BK261210A41"
                value={receiptQuery}
                onChange={(e) => setReceiptQuery(e.target.value)}
              />
              <button
                type="submit"
                disabled={verifyingReceipt}
                className="btn-submit-main sm:w-auto px-5 py-2.5 text-xs whitespace-nowrap"
              >
                <i className="bi bi-patch-check-fill mr-1.5" aria-hidden="true"></i>
                {verifyingReceipt ? 'যাচাই হচ্ছে...' : 'রিসিট যাচাই করুন'}
              </button>
            </form>

            {receiptError && (
              <div className="status-banner st-danger">
                <i className="bi bi-x-circle-fill shrink-0" aria-hidden="true"></i>
                <span>{receiptError}</span>
              </div>
            )}

            {verifiedReceipt && (
              <div className="rounded-xl border-2 border-[#0b7a4b] bg-[#f4fbf7] p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0b7a4b] text-sm">
                    <i className="bi bi-patch-check-fill mr-1.5" aria-hidden="true"></i>
                    বৈধ ও যাচাইকৃত রিসিট
                  </span>
                  <span className="px-2.5 py-0.5 rounded bg-white border border-[#9fd4b6] font-extrabold text-[var(--green-900)]">
                    {verifiedReceipt.receiptStatus}
                  </span>
                </div>
                <div className="grid sm:grid-cols-3 gap-2.5 text-[var(--ink)]">
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">রিসিট / TrxID</span>
                    <strong className="tabular-nums">{verifiedReceipt.receiptNo}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">প্রদানকারী (মাস্ককৃত)</span>
                    <strong>{verifiedReceipt.payerNameMasked}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">রোল / আইডি (মাস্ককৃত)</span>
                    <strong className="tabular-nums">{verifiedReceipt.refMasked}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">খাত / কোর্স</span>
                    <strong>{verifiedReceipt.courseName}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">পরিশোধিত / মোট</span>
                    <strong className="tabular-nums text-[#0b7a4b]">
                      ৳{verifiedReceipt.paidAmount.toLocaleString('en-US')} / ৳
                      {verifiedReceipt.netPayable.toLocaleString('en-US')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-[11px]">তারিখ ও মাধ্যম</span>
                    <strong className="tabular-nums">
                      {verifiedReceipt.issuedDate} · {verifiedReceipt.method}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Helpdesk Tickets */}
        {activeTab === 'ticket' && (
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-6 card-box space-y-4">
              <div>
                <h2 className="card-heading">নতুন সহায়তা টিকেট জমা দিন</h2>
                <p className="card-sub mb-0">
                  প্রবেশপত্র, নাম সংশোধন, সনদ বা চাকরির পোর্টাল সংক্রান্ত যেকোনো প্রশ্ন পাঠান
                </p>
              </div>

              {createdTicketNo && (
                <div className="status-banner st-success">
                  <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                  <span>
                    আপনার টিকেট নম্বর <strong>{createdTicketNo}</strong> নিবন্ধিত হয়েছে। পাশের বক্সে মোবাইল নম্বর দিয়ে অবস্থা দেখুন।
                  </span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmitTicket(e)} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="form-label" htmlFor="supName">
                      আপনার নাম <span className="req">*</span>
                    </label>
                    <input
                      id="supName"
                      type="text"
                      required
                      className="form-control"
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="supMobile">
                      মোবাইল নম্বর <span className="req">*</span>
                    </label>
                    <input
                      id="supMobile"
                      type="tel"
                      inputMode="tel"
                      required
                      maxLength={16}
                      placeholder="01XXXXXXXXX"
                      className="form-control"
                      value={mobile}
                      onChange={(e) => setMobile(sanitizePhoneInput(e.target.value))}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="form-label" htmlFor="supRef">
                      টিটিসি রোল নং (যদি থাকে)
                    </label>
                    <input
                      id="supRef"
                      type="text"
                      placeholder="যেমন: DBP-101"
                      className="form-control"
                      value={refNo}
                      onChange={(e) => setRefNo(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="supCat">
                      বিষয়ের ধরন
                    </label>
                    <select
                      id="supCat"
                      className="form-select"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label" htmlFor="supSubject">
                    বিষয় <span className="req">*</span>
                  </label>
                  <input
                    id="supSubject"
                    type="text"
                    required
                    placeholder="যেমন: প্রবেশপত্রে বাবার নামের বানান সংশোধন"
                    className="form-control"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label" htmlFor="supMessage">
                    বিস্তারিত বিবরণ <span className="req">*</span>
                  </label>
                  <textarea
                    id="supMessage"
                    rows={3}
                    required
                    className="form-control"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </div>

                <button type="submit" disabled={submittingTicket} className="btn-submit-main text-sm py-3">
                  {submittingTicket ? 'জমা হচ্ছে...' : 'সহায়তা টিকেট পাঠান'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-6 card-box space-y-4">
              <div>
                <h2 className="card-heading">টিকেটের অবস্থা ও উত্তর ট্র্যাক করুন</h2>
                <p className="card-sub mb-0">
                  টিকেট জমার সময় ব্যবহৃত ১১ ডিজিটের মোবাইল নম্বর দিন
                </p>
              </div>

              <form
                onSubmit={(e) => void handleTrackTickets(e)}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="tel"
                  required
                  maxLength={16}
                  inputMode="tel"
                  placeholder="01XXXXXXXXX"
                  className="form-control flex-1 min-w-0"
                  value={trackMobile}
                  onChange={(e) => setTrackMobile(sanitizePhoneInput(e.target.value))}
                />
                <button
                  type="submit"
                  disabled={tracking}
                  className="btn-search sm:w-auto px-5 whitespace-nowrap shrink-0"
                >
                  {tracking ? 'খুঁজছে...' : 'ট্র্যাক করুন'}
                </button>
              </form>

              {trackedTickets === null ? (
                <div className="p-6 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
                  মোবাইল নম্বর লিখে ট্র্যাক বাটনে ক্লিক করলে আপনার টিকেট ও অফিসের উত্তর দেখা যাবে।
                </div>
              ) : trackedTickets.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
                  এই মোবাইল নম্বরে কোনো টিকেট পাওয়া যায়নি।
                </div>
              ) : (
                <div className="space-y-3">
                  {trackedTickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-extrabold text-[var(--green-900)]">
                          {t.ticketNo} · {t.category}
                        </span>
                        <span
                          className={`font-extrabold ${
                            t.status === 'সমাধানকৃত'
                              ? 'text-[var(--ok)]'
                              : t.status === 'খোলা'
                                ? 'text-[var(--bad)]'
                                : 'text-[var(--warn)]'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-[var(--ink)]">{t.subject}</p>
                      <p className="text-xs text-[#4b584f]">{t.message}</p>
                      {t.adminReply && (
                        <div className="p-3 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-xs space-y-0.5">
                          <p className="font-extrabold text-[var(--green-900)]">
                            টিটিসি অফিসের উত্তর {t.assignedTo ? `(${t.assignedTo})` : ''}:
                          </p>
                          <p className="text-[var(--ink)]">{t.adminReply}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 3: Public Faculty Directory */}
        {activeTab === 'faculty' && (
          <motion.section
            key="faculty-directory"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_SMOOTH }}
            className="card-box space-y-5 min-w-0 max-w-full"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="card-heading">অধ্যক্ষ ও প্রশিক্ষকমণ্ডলী</h2>
                <p className="card-sub mb-0">
                  {settings.instituteNameBn}-এ কর্মরত অভিজ্ঞ কারিগরি প্রশিক্ষক ও প্রশাসনিক কর্মকর্তা
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {!loadingFaculty && !facultyError && faculty.length > 0 && (
                  <span className="text-xs font-bold text-[var(--muted)] tabular-nums whitespace-nowrap">
                    মোট {filteredFaculty.length} জন (প্রদর্শিত) / {faculty.length} জন
                  </span>
                )}
                <a
                  href="/trainer"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/trainer');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold hover:bg-[#d8f0e4] transition-colors whitespace-nowrap shrink-0"
                >
                  <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
                  প্রশিক্ষক লগইন
                </a>
              </div>
            </div>

            {!loadingFaculty && !facultyError && faculty.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <i
                      className="bi bi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] text-sm pointer-events-none"
                      aria-hidden="true"
                    ></i>
                    <input
                      type="search"
                      aria-label="প্রশিক্ষক খুঁজুন"
                      placeholder="নাম, পদবি, বিভাগ বা যোগ্যতা লিখে খুঁজুন..."
                      className="form-control pl-9 min-h-[42px] text-sm"
                      value={facultySearch}
                      onChange={(e) => setFacultySearch(e.target.value)}
                    />
                  </div>
                  {(facultySearch || facultyDeptFilter !== 'সব') && (
                    <button
                      type="button"
                      onClick={() => {
                        setFacultySearch('');
                        setFacultyDeptFilter('সব');
                      }}
                      className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      ফিল্টার রিসেট
                    </button>
                  )}
                </div>

                {facultyDepartments.length > 2 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto max-w-full min-w-0 pb-1">
                    {facultyDepartments.map((dept) => {
                      const active = facultyDeptFilter === dept;
                      return (
                        <button
                          key={dept}
                          type="button"
                          onClick={() => setFacultyDeptFilter(dept)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                              : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {dept}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {loadingFaculty ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 py-2">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] space-y-3 animate-pulse"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-16 rounded-xl bg-[#e3e8e4] shrink-0" />
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-3/4 rounded bg-[#e3e8e4]" />
                        <div className="h-3 w-1/2 rounded bg-[#e3e8e4]" />
                        <div className="h-3 w-2/3 rounded bg-[#e3e8e4]" />
                      </div>
                    </div>
                    <div className="h-3 w-full rounded bg-[#e3e8e4]" />
                    <div className="h-3 w-4/5 rounded bg-[#e3e8e4]" />
                  </div>
                ))}
              </div>
            ) : facultyError ? (
              <div className="status-banner st-danger flex-wrap justify-between gap-3">
                <div className="flex items-center gap-2">
                  <i className="bi bi-exclamation-triangle-fill shrink-0" aria-hidden="true"></i>
                  <span>{facultyError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadFaculty()}
                  className="px-3.5 py-1.5 rounded-lg bg-white border border-[#f4c3bd] text-[#9b1c1c] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  আবার চেষ্টা করুন
                </button>
              </div>
            ) : faculty.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-sm text-[var(--muted)]">
                বর্তমানে কোনো প্রকাশিত প্রশিক্ষকের তথ্য নেই।
              </div>
            ) : filteredFaculty.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl space-y-3">
                <p className="text-sm text-[var(--muted)]">
                  আপনার খোঁজা অনুযায়ী কোনো প্রশিক্ষক বা কর্মকর্তা পাওয়া যায়নি।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFacultySearch('');
                    setFacultyDeptFilter('সব');
                  }}
                  className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer"
                >
                  সকল প্রশিক্ষক দেখুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0 max-w-full">
                {filteredFaculty.map((f) => {
                  const showPhoto = Boolean(f.photoData) && !brokenPhotoIds[f.id];
                  const isActive = f.status === 'কর্মরত';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFaculty(f)}
                      className="text-left border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] hover:border-[var(--green-700)] hover:bg-white flex flex-col justify-between gap-3 h-full card-hover-lift group cursor-pointer transition-colors w-full min-w-0 max-w-full overflow-hidden"
                    >
                      <div className="space-y-3 w-full min-w-0">
                        <div className="flex items-start gap-3 min-w-0">
                          {showPhoto ? (
                            <img
                              src={f.photoData}
                              alt={f.nameBn}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenPhotoIds((prev) => ({ ...prev, [f.id]: true }))
                              }
                              className="w-14 h-16 rounded-xl object-cover border border-[var(--line)] shrink-0 bg-white group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-14 h-16 rounded-xl bg-[var(--green-900)] text-white font-extrabold text-base flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300">
                              {getSafeInitials(f.nameBn)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="font-extrabold text-[15px] text-[var(--ink)] leading-snug break-words">
                              {f.nameBn}
                            </h3>
                            <p className="text-xs font-bold text-[var(--green-700)] mt-0.5 break-words">
                              {f.designation}
                            </p>
                            <p className="text-xs text-[var(--muted)] truncate mt-0.5">
                              {f.department}
                            </p>
                          </div>
                        </div>
                        {f.specialization && (
                          <p className="text-[11.5px] font-bold text-[var(--green-900)] bg-[var(--green-50)] border border-[#d6eadf] rounded-lg px-2.5 py-1 block w-fit max-w-full truncate">
                            {f.specialization}
                          </p>
                        )}
                        {f.qualification && (
                          <p className="text-xs font-semibold text-[#2d3a34] leading-snug">
                            {f.qualification}
                          </p>
                        )}
                        {f.bio && (
                          <p className="text-xs text-[var(--muted)] leading-relaxed line-clamp-3">
                            {f.bio}
                          </p>
                        )}
                        {getFacultyProfileRichnessCount(f) > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-semibold text-[#355446] tabular-nums">
                            {(f.skills?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[var(--line)]">
                                {f.skills!.length} দক্ষতা
                              </span>
                            )}
                            {(f.certifications?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[var(--line)]">
                                {f.certifications!.length} সনদ
                              </span>
                            )}
                            {(f.educationHistory?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[var(--line)]">
                                {f.educationHistory!.length} শিক্ষাগত তথ্য
                              </span>
                            )}
                            {(f.experienceHistory?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[var(--line)]">
                                {f.experienceHistory!.length} অভিজ্ঞতা
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="pt-2.5 border-t border-[#eaeee9] flex items-center justify-between gap-2 w-full text-[11.5px]">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold border ${
                            isActive
                              ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                              : 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d19b]'
                          }`}
                        >
                          {f.status}
                        </span>
                        <span className="font-bold text-[var(--green-700)] group-hover:underline whitespace-nowrap">
                          বিস্তারিত দেখুন →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}

        <div className={hidePageChromeForPrint ? 'no-print' : undefined}>
          <SupportFooter onNavigate={onNavigate} />
        </div>
      </main>

      {selectedFaculty && (
        <FacultyProfileModal
          member={selectedFaculty}
          onClose={() => setSelectedFaculty(null)}
          onNavigate={onNavigate}
        />
      )}

      {transcriptRecord && (
        <CourseResultTranscriptModal
          record={transcriptRecord}
          settings={settings}
          onClose={() => setTranscriptRecord(null)}
        />
      )}
    </>
  );
}
