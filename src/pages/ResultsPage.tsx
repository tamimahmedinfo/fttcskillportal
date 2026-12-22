import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { CourseResultTranscriptModal } from '../components/CourseResultTranscriptModal';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  StaggerGrid,
  StaggerItem,
} from '../components/MotionPrimitives';
import { OfficialResultNoticeSheet } from '../components/OfficialResultNoticeSheet';
import { PortalHeader } from '../components/PortalHeader';
import { SupportFooter } from '../components/SupportFooter';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { getStudentAuthToken } from '../hooks/useStudentSession';
import { getAdminAuthToken } from '../utils/adminAuth';
import { verifyPublicCertificateInCloud } from '../services/firebaseBackend';
import { sanitizePhoneInput } from '../utils/bengaliText';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import type {
  AdmissionExamResultRecord,
  AdmissionNoticeSheet,
  StudentMarkRecord,
} from '../types';

interface VerifiedCertificate {
  certNo: string;
  traineeRef: string;
  traineeNameBn: string;
  traineeNameEn: string;
  courseName: string;
  batchTitle: string;
  level: string;
  issueDate: string;
  grade: string;
  status: string;
}

interface ResultsPageProps {
  currentPath: string;
  initialTab?: 'admission' | 'course' | 'certificates';
  initialRef?: string;
  onNavigate: (path: string) => void;
}

export function ResultsPage({
  currentPath,
  initialTab,
  initialRef,
  onNavigate,
}: ResultsPageProps) {
  const settings = useSiteSettings();
  const [activeTab, setActiveTab] = useState<'admission' | 'course' | 'certificates'>(
    initialTab || 'admission'
  );

  // Anonymous aggregate KPI stats
  const [admSummary, setAdmSummary] = useState({ totalPublished: 0, meritCount: 0, waitingCount: 0 });
  const [courseSummary, setCourseSummary] = useState({ totalPublished: 0, passedCount: 0, passRate: 0 });
  const [activeCertCount, setActiveCertCount] = useState(0);

  // Published Official Circulars (roll-number-only govt notice sheets)
  const [notices, setNotices] = useState<AdmissionNoticeSheet[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState('');
  const [showNoticeSheet, setShowNoticeSheet] = useState(true);
  const [downloadingNoticePdf, setDownloadingNoticePdf] = useState(false);
  const noticeSheetRef = useRef<HTMLDivElement | null>(null);

  // Verified Admission Result lookup (Roll + Mobile or logged-in token)
  const [admRef, setAdmRef] = useState(initialRef || '');
  const [admMobile, setAdmMobile] = useState('');
  const [admChecking, setAdmChecking] = useState(false);
  const [admError, setAdmError] = useState<string | null>(null);
  const [verifiedAdm, setVerifiedAdm] = useState<AdmissionExamResultRecord | null>(null);

  // Verified Course Evaluation Result lookup (Roll + Mobile or logged-in token)
  const [courseRef, setCourseRef] = useState(initialRef || '');
  const [courseMobile, setCourseMobile] = useState('');
  const [courseChecking, setCourseChecking] = useState(false);
  const [courseError, setCourseError] = useState<string | null>(null);
  const [verifiedCourse, setVerifiedCourse] = useState<StudentMarkRecord | null>(null);
  const [selectedTranscript, setSelectedTranscript] = useState<StudentMarkRecord | null>(null);

  // Verified Certificate lookup (exact Certificate No only)
  const [certNo, setCertNo] = useState('');
  const [certChecking, setCertChecking] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [verifiedCert, setVerifiedCert] = useState<VerifiedCertificate | null>(null);
  const [selectedCert, setSelectedCert] = useState<VerifiedCertificate | null>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch('/api/admission-results/published')
      .then((res) => res.json())
      .then((json: { summary?: { totalPublished: number; meritCount: number; waitingCount: number } }) => {
        if (json.summary) setAdmSummary(json.summary);
      })
      .catch(() => {});

    fetch('/api/admission-notices/published')
      .then((res) => res.json())
      .then((json: { notices?: AdmissionNoticeSheet[] }) => {
        const list = json.notices || [];
        setNotices(list);
        if (list.length > 0) setSelectedNoticeId(list[0].id);
      })
      .catch(() => {});

    fetch('/api/results/published')
      .then((res) => res.json())
      .then((json: { summary?: { totalPublished: number; passedCount: number; passRate: number } }) => {
        if (json.summary) setCourseSummary(json.summary);
      })
      .catch(() => {});

    fetch('/api/certificates/published')
      .then((res) => res.json())
      .then((json: { totalActive?: number; certificates?: unknown[] }) => {
        if (typeof json.totalActive === 'number') setActiveCertCount(json.totalActive);
        else if (Array.isArray(json.certificates)) setActiveCertCount(json.certificates.length);
      })
      .catch(() => {});
  }, []);

  const activeNotice = useMemo(
    () => notices.find((n) => n.id === selectedNoticeId) || notices[0] || null,
    [notices, selectedNoticeId]
  );

  async function handleVerifyAdmission(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ref = admRef.trim();
    const mob = admMobile.replace(/[^0-9]/g, '');
    if (!ref) return;
    const authToken = getAdminAuthToken() || getStudentAuthToken();
    if (!authToken && (mob.length !== 11 || !mob.startsWith('01'))) {
      setAdmError('ব্যক্তিগত ভর্তি ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }
    setAdmChecking(true);
    setAdmError(null);
    setVerifiedAdm(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const qs = `ref=${encodeURIComponent(ref)}${mob ? `&mobile=${encodeURIComponent(mob)}` : ''}`;
      const res = await fetch(`/api/admission-results/verify?${qs}`, { headers });
      const json = (await res.json()) as {
        status: string;
        result?: AdmissionExamResultRecord;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.result) {
        setVerifiedAdm(json.result);
      } else {
        setAdmError(json.message || 'ভর্তি পরীক্ষার ফলাফল পাওয়া যায়নি।');
      }
    } catch {
      setAdmError('সার্ভার থেকে ফলাফল যাচাই করা যায়নি।');
    } finally {
      setAdmChecking(false);
    }
  }

  async function handleVerifyCourse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ref = courseRef.trim();
    const mob = courseMobile.replace(/[^0-9]/g, '');
    if (!ref) return;
    const authToken = getAdminAuthToken() || getStudentAuthToken();
    if (!authToken && (mob.length !== 11 || !mob.startsWith('01'))) {
      setCourseError('ব্যক্তিগত ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }
    setCourseChecking(true);
    setCourseError(null);
    setVerifiedCourse(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const qs = `ref=${encodeURIComponent(ref)}${mob ? `&mobile=${encodeURIComponent(mob)}` : ''}`;
      const res = await fetch(`/api/results/verify?${qs}`, { headers });
      const json = (await res.json()) as {
        status: string;
        result?: StudentMarkRecord;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.result) {
        setVerifiedCourse(json.result);
      } else {
        setCourseError(json.message || 'প্রকাশিত কোর্স ফলাফল পাওয়া যায়নি।');
      }
    } catch {
      setCourseError('সার্ভার থেকে ফলাফল যাচাই করা যায়নি।');
    } finally {
      setCourseChecking(false);
    }
  }

  async function handleVerifyCertificate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = certNo.trim();
    if (!q) return;
    setCertChecking(true);
    setCertError(null);
    setVerifiedCert(null);
    try {
      const res = await fetch(`/api/certificates/verify?cert=${encodeURIComponent(q)}`).catch(() => null);
      const json = res
        ? ((await res.json().catch(() => ({}))) as {
            status?: string;
            certificate?: VerifiedCertificate;
            message?: string;
          })
        : null;
      if (res?.ok && json?.status === 'success' && json.certificate) {
        setVerifiedCert(json.certificate);
        return;
      }
      // Cross-device fallback: verify directly against publicCertificates in Firestore
      const cloudCert = await verifyPublicCertificateInCloud(q).catch(() => null);
      if (cloudCert) {
        setVerifiedCert({
          certNo: String(cloudCert.certNo || q),
          traineeRef: String(cloudCert.traineeRef || '—'),
          traineeNameBn: String(cloudCert.traineeNameBn || '—'),
          traineeNameEn: String(cloudCert.traineeNameEn || ''),
          courseName: String(cloudCert.courseName || '—'),
          batchTitle: String(cloudCert.batchTitle || '—'),
          level: String(cloudCert.level || '—'),
          issueDate: String(cloudCert.issueDate || '—'),
          grade: String(cloudCert.grade || '—'),
          status: String(cloudCert.status || 'সক্রিয়'),
        });
      } else {
        setCertError(json?.message || 'এই সনদ নম্বরের কোনো সনদপত্র পাওয়া যায়নি।');
      }
    } catch {
      setCertError('সার্ভার থেকে সনদপত্র যাচাই করা যায়নি।');
    } finally {
      setCertChecking(false);
    }
  }

  async function handleDownloadNoticePdf() {
    if (!noticeSheetRef.current || !activeNotice) return;
    setDownloadingNoticePdf(true);
    try {
      await exportElementToA4Pdf({
        element: noticeSheetRef.current,
        filename: `FenchuganjTTC-Admission-Result-${activeNotice.id}.pdf`,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `ভর্তি পরীক্ষার ফলাফল — ${activeNotice.courseTitle}`,
      });
    } catch (err) {
      console.error('Result notice PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ ডাউনলোড ব্যর্থ হয়েছে',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloadingNoticePdf(false);
    }
  }

  const hideOuterOnPrint = Boolean(selectedTranscript || selectedCert);

  return (
    <>
      <div className={hideOuterOnPrint ? 'no-print' : undefined}>
        <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />
      </div>

      <main className={`portal-container ${hideOuterOnPrint ? 'no-print' : ''}`}>
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, ease: EASE_SMOOTH }}
          className="intro no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div>
            <h1>নিরাপদ ফলাফল ও সনদ যাচাই কেন্দ্র</h1>
            <p>
              {settings.instituteNameBn}-এর প্রশিক্ষণার্থীদের গোপনীয়তা সুরক্ষিত রেখে নিজস্ব রোল ও নিবন্ধিত মোবাইল নম্বর দিয়ে ফলাফল এবং সঠিক সনদ নম্বর দিয়ে সনদ যাচাই করুন
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-white/10 p-1 rounded-xl border border-white/20 self-start lg:self-center">
            {(
              [
                { id: 'admission', label: 'ভর্তি ফলাফল ও রোল শীট' },
                { id: 'course', label: 'কোর্স মূল্যায়ন ও নম্বরপত্র' },
                { id: 'certificates', label: 'সনদপত্র যাচাই' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-[#2a1d00]' : 'bg-transparent text-white hover:bg-white/15'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="results-main-tab"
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

        {/* Anonymous Summary KPI Strip */}
        <section className="no-print">
          <StaggerGrid className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" stagger={0.07}>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">প্রকাশিত ভর্তি ফলাফল</p>
              <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                <AnimatedNumber value={admSummary.totalPublished} suffix=" জন" />
              </p>
              <p className="text-[11px] text-[var(--ok)] font-bold mt-0.5 tabular-nums">
                নির্বাচিত: {admSummary.meritCount} জন · অপেক্ষমাণ: {admSummary.waitingCount}
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">অফিশিয়াল রোল শীট</p>
              <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
                <AnimatedNumber value={notices.length} suffix="টি" />
              </p>
              <p className="text-[11px] text-[var(--muted)] font-semibold mt-0.5">
                A4 প্রিন্ট ও PDF ডাউনলোডযোগ্য
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">কোর্স চূড়ান্ত ফলাফল</p>
              <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                <AnimatedNumber value={courseSummary.totalPublished} suffix=" জন" />
              </p>
              <p className="text-[11px] text-[var(--ok)] font-bold mt-0.5 tabular-nums">
                উত্তীর্ণের হার: {courseSummary.passRate}%
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">সক্রিয় ডিজিটাল সনদ</p>
              <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
                <AnimatedNumber value={activeCertCount} suffix="টি" />
              </p>
              <p className="text-[11px] text-[var(--muted)] font-semibold mt-0.5">
                সঠিক সনদ নম্বরে যাচাইযোগ্য
              </p>
            </StaggerItem>
          </StaggerGrid>
        </section>

        <AnimatePresence mode="wait">
          {/* TAB 1: ADMISSION RESULTS & OFFICIAL CIRCULARS */}
          {activeTab === 'admission' && (
            <motion.div
              key="tab-admission"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_SMOOTH }}
              className="space-y-5"
            >
              {/* Verified Self-Service Admission Result Lookup */}
              <section className="no-print card-box space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] grid place-items-center shrink-0">
                    <i className="bi bi-shield-lock-fill text-lg" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 className="card-heading">নিজস্ব ভর্তি পরীক্ষার ফলাফল যাচাই</h2>
                    <p className="card-sub mb-0">
                      ব্যক্তিগত তথ্য সুরক্ষার জন্য আবেদন রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন। অন্য কারো তথ্য পাবলিক পোর্টালে প্রদর্শন করা হয় না।
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleVerifyAdmission(e)}
                  className="grid sm:grid-cols-[1fr_1fr_auto] gap-2.5"
                >
                  <input
                    type="text"
                    required
                    className="form-control min-w-0"
                    placeholder="আবেদন রোল নম্বর (যেমন: DBP-101)"
                    value={admRef}
                    onChange={(e) => setAdmRef(e.target.value)}
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    className="form-control min-w-0 tabular-nums"
                    placeholder="নিবন্ধিত মোবাইল (01XXXXXXXXX)"
                    value={admMobile}
                    onChange={(e) => setAdmMobile(sanitizePhoneInput(e.target.value))}
                  />
                  <button
                    type="submit"
                    disabled={admChecking}
                    className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
                  >
                    <i className="bi bi-trophy-fill" aria-hidden="true"></i>{' '}
                    {admChecking ? 'যাচাই হচ্ছে...' : 'ফলাফল দেখুন'}
                  </button>
                </form>

                {admError && (
                  <div className="status-banner st-danger">
                    <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                    <span>{admError}</span>
                  </div>
                )}

                {verifiedAdm && (
                  <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ebe1] pb-3">
                      <div>
                        <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                          রোল: {verifiedAdm.applicantRef} · {verifiedAdm.courseName} · {verifiedAdm.batchTitle}
                        </p>
                        <h3 className="text-lg font-extrabold text-[var(--ink)]">
                          {verifiedAdm.applicantNameBn} ({verifiedAdm.applicantNameEn})
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {verifiedAdm.meritRank && (
                          <span className="px-3 py-1 rounded-lg text-xs font-extrabold bg-white border border-[var(--line)] text-[var(--green-900)] tabular-nums">
                            মেধাক্রম: #{verifiedAdm.meritRank}
                          </span>
                        )}
                        <span
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                            verifiedAdm.resultStatus === 'নির্বাচিত (Merit)'
                              ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                              : verifiedAdm.resultStatus === 'অকৃতকার্য'
                                ? 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                                : 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d19b]'
                          }`}
                        >
                          {verifiedAdm.resultStatus}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center tabular-nums">
                      <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                        <p className="text-[11px] text-[var(--muted)]">লিখিত (৫০)</p>
                        <p className="text-base font-extrabold text-[var(--ink)]">{verifiedAdm.writtenScore}</p>
                      </div>
                      <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                        <p className="text-[11px] text-[var(--muted)]">মৌখিক/ব্যবহারিক (৫০)</p>
                        <p className="text-base font-extrabold text-[var(--ink)]">{verifiedAdm.practicalVivaScore}</p>
                      </div>
                      <div className="bg-[var(--green-900)] text-white rounded-xl p-2.5">
                        <p className="text-[11px] text-[#cfe3da]">মোট (১০০)</p>
                        <p className="text-base font-extrabold text-[#f2b01e]">{verifiedAdm.totalScore}</p>
                      </div>
                    </div>

                    {verifiedAdm.resultStatus === 'নির্বাচিত (Merit)' && (
                      <div className="pt-1">
                        <a
                          href={`/download?ref=${encodeURIComponent(verifiedAdm.applicantRef)}&doc=admit`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(
                              `/download?ref=${encodeURIComponent(verifiedAdm.applicantRef)}&doc=admit`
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
              </section>

              {notices.length > 0 && activeNotice && (
                <section className="card-box space-y-4">
                  <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                    <div>
                      <h2 className="card-heading">প্রকাশিত অফিশিয়াল ভর্তি ফলাফল রোল শীট</h2>
                      <p className="card-sub mb-0">
                        {activeNotice.courseTitle} · স্মারক নংঃ {activeNotice.memoNo} · তারিখঃ{' '}
                        {activeNotice.noticeDateBn} (শুধুমাত্র রোল নম্বর তালিকা)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {notices.length > 1 && (
                        <select
                          aria-label="প্রকাশিত নোটিশ বাছাই করুন"
                          className="form-select sm:w-64 py-2 text-xs font-bold"
                          value={activeNotice.id}
                          onChange={(e) => setSelectedNoticeId(e.target.value)}
                        >
                          {notices.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.courseTitle} ({n.noticeDateBn})
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNoticeSheet((p) => !p)}
                        className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {showNoticeSheet ? 'রোল শীট ভাঁজ করুন' : 'রোল শীট দেখুন'}
                      </button>
                      <button
                        type="button"
                        disabled={downloadingNoticePdf}
                        onClick={() => void handleDownloadNoticePdf()}
                        className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                        {downloadingNoticePdf ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট
                      </button>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {showNoticeSheet && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                        className="overflow-hidden"
                      >
                        <div className="sheet-preview-scroll">
                          <OfficialResultNoticeSheet
                            ref={noticeSheetRef}
                            notice={activeNotice}
                            settings={settings}
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              )}
            </motion.div>
          )}

          {/* TAB 2: COURSE ASSESSMENT & FINAL RESULTS */}
          {activeTab === 'course' && (
            <motion.section
              key="tab-course"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_SMOOTH }}
              className="no-print card-box space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] grid place-items-center shrink-0">
                  <i className="bi bi-clipboard2-check-fill text-lg" aria-hidden="true"></i>
                </div>
                <div>
                  <h2 className="card-heading">নিজস্ব কোর্স চূড়ান্ত ফলাফল ও নম্বরপত্র যাচাই</h2>
                  <p className="card-sub mb-0">
                    প্রশিক্ষণার্থীদের ব্যক্তিগত নম্বর সুরক্ষিত রাখতে আপনার রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর যাচাই করে নম্বরপত্র ও PDF দেখুন।
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleVerifyCourse(e)}
                className="grid sm:grid-cols-[1fr_1fr_auto] gap-2.5"
              >
                <input
                  type="text"
                  required
                  className="form-control min-w-0"
                  placeholder="রোল নম্বর (যেমন: ELW-103)"
                  value={courseRef}
                  onChange={(e) => setCourseRef(e.target.value)}
                />
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  className="form-control min-w-0 tabular-nums"
                  placeholder="নিবন্ধিত মোবাইল (01XXXXXXXXX)"
                  value={courseMobile}
                  onChange={(e) => setCourseMobile(sanitizePhoneInput(e.target.value))}
                />
                <button
                  type="submit"
                  disabled={courseChecking}
                  className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
                >
                  <i className="bi bi-search" aria-hidden="true"></i>{' '}
                  {courseChecking ? 'যাচাই হচ্ছে...' : 'নম্বরপত্র দেখুন'}
                </button>
              </form>

              {courseError && (
                <div className="status-banner st-danger">
                  <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                  <span>{courseError}</span>
                </div>
              )}

              {verifiedCourse && (
                <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ebe1] pb-3">
                    <div>
                      <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                        রোল: {verifiedCourse.traineeRef} · {verifiedCourse.courseName} · {verifiedCourse.batchTitle}
                      </p>
                      <h3 className="text-lg font-extrabold text-[var(--ink)]">
                        {verifiedCourse.traineeNameBn} ({verifiedCourse.traineeNameEn})
                      </h3>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                        verifiedCourse.passed
                          ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                          : 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                      }`}
                    >
                      {verifiedCourse.grade}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center tabular-nums">
                    <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                      <p className="text-[11px] text-[var(--muted)]">লিখিত (৩০)</p>
                      <p className="text-base font-extrabold text-[var(--ink)]">{verifiedCourse.writtenMarks}</p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                      <p className="text-[11px] text-[var(--muted)]">ব্যবহারিক (৫০)</p>
                      <p className="text-base font-extrabold text-[var(--ink)]">{verifiedCourse.practicalMarks}</p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                      <p className="text-[11px] text-[var(--muted)]">মৌখিক (১০)</p>
                      <p className="text-base font-extrabold text-[var(--ink)]">{verifiedCourse.vivaMarks}</p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-xl p-2.5">
                      <p className="text-[11px] text-[var(--muted)]">উপস্থিতি (১০)</p>
                      <p className="text-base font-extrabold text-[var(--ink)]">{verifiedCourse.attendanceMarks}</p>
                    </div>
                    <div className="bg-[var(--green-900)] text-white rounded-xl p-2.5 col-span-2 sm:col-span-1">
                      <p className="text-[11px] text-[#cfe3da]">মোট (১০০)</p>
                      <p className="text-base font-extrabold text-[#f2b01e]">{verifiedCourse.totalMarks}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-[#4b584f] font-medium">
                      {verifiedCourse.remarks ? `মন্তব্য: ${verifiedCourse.remarks}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTranscript(verifiedCourse)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap hover:bg-[var(--green-700)] transition-colors"
                    >
                      <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>
                      অফিশিয়াল নম্বরপত্র ও PDF দেখুন
                    </button>
                  </div>
                </div>
              )}
            </motion.section>
          )}

          {/* TAB 3: CERTIFICATE VERIFICATION (EXACT CERT NO ONLY) */}
          {activeTab === 'certificates' && (
            <motion.section
              key="tab-certificates"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_SMOOTH }}
              className="no-print card-box space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] grid place-items-center shrink-0">
                    <i className="bi bi-patch-check-fill text-lg" aria-hidden="true"></i>
                  </div>
                  <div>
                    <h2 className="card-heading">সনদপত্র সত্যতা যাচাই (Exact Certificate No)</h2>
                    <p className="card-sub mb-0">
                      গোপনীয়তার স্বার্থে সম্পূর্ণ সনদ তালিকা পাবলিক করা হয় না। কেবলমাত্র সঠিক সনদ নম্বর দিয়ে সত্যতা যাচাই ও প্রিন্টযোগ্য স্লিপ দেখা যাবে।
                    </p>
                  </div>
                </div>
                <a
                  href="/profile"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/profile');
                  }}
                  className="text-xs font-bold text-[var(--green-700)] hover:underline whitespace-nowrap shrink-0"
                >
                  নিজস্ব প্রোফাইলে সব সনদ দেখুন →
                </a>
              </div>

              <form
                onSubmit={(e) => void handleVerifyCertificate(e)}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  required
                  className="form-control flex-1 min-w-0"
                  placeholder="সঠিক সনদ নম্বর লিখুন (যেমন: TTC-RMU-2026-001)"
                  value={certNo}
                  onChange={(e) => setCertNo(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={certChecking}
                  className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
                >
                  <i className="bi bi-patch-check-fill" aria-hidden="true"></i>{' '}
                  {certChecking ? 'যাচাই হচ্ছে...' : 'সনদ যাচাই করুন'}
                </button>
              </form>

              {certError && (
                <div className="status-banner st-danger">
                  <i className="bi bi-x-circle-fill" aria-hidden="true"></i>
                  <span>{certError}</span>
                </div>
              )}

              {verifiedCert && (
                <div className="border border-[#b6dfc7] bg-[#f8fcfa] rounded-2xl p-5 space-y-4">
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

                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[var(--muted)] block">ট্রেড / কোর্স</span>
                      <strong className="text-[var(--ink)]">{verifiedCert.courseName}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">ব্যাচ ও লেভেল</span>
                      <strong className="text-[var(--ink)]">
                        {verifiedCert.batchTitle} · {verifiedCert.level}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">মূল্যায়ন / গ্রেড</span>
                      <strong className="text-[var(--green-700)]">{verifiedCert.grade}</strong>
                    </div>
                    <div>
                      <span className="text-[var(--muted)] block">ইস্যু তারিখ</span>
                      <strong className="tabular-nums">{verifiedCert.issueDate}</strong>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCert(verifiedCert)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:bg-[var(--green-700)] transition-colors"
                    >
                      <i className="bi bi-printer-fill" aria-hidden="true"></i>
                      যাচাই স্লিপ প্রিন্ট করুন
                    </button>
                  </div>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        <div className="no-print">
          <SupportFooter onNavigate={onNavigate} />
        </div>
      </main>

      {selectedTranscript && (
        <CourseResultTranscriptModal
          record={selectedTranscript}
          settings={settings}
          onClose={() => setSelectedTranscript(null)}
        />
      )}

      <AnimatePresence>
        {selectedCert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 print:static print:bg-white print:p-0"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.24, ease: EASE_SMOOTH }}
              className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full p-6 space-y-4 print:border-0"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                <div>
                  <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                    {selectedCert.certNo}
                  </p>
                  <h3 className="text-lg font-extrabold text-[var(--ink)]">
                    সনদপত্র যাচাই স্লিপ (Certificate Verification)
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="বন্ধ করুন"
                  onClick={() => setSelectedCert(null)}
                  className="no-print w-8 h-8 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
                >
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>

              <div className="bg-[var(--paper)] border border-[var(--line)] rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">প্রশিক্ষণার্থীর নাম</span>
                  <strong className="text-right">
                    {selectedCert.traineeNameBn} ({selectedCert.traineeNameEn})
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">রোল নম্বর</span>
                  <strong className="tabular-nums">{selectedCert.traineeRef}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">ট্রেড / কোর্স</span>
                  <strong className="text-right">{selectedCert.courseName}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">ব্যাচ ও লেভেল</span>
                  <strong className="text-right">
                    {selectedCert.batchTitle} · {selectedCert.level}
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">মূল্যায়ন গ্রেড ও ইস্যু</span>
                  <strong className="tabular-nums text-[var(--ok)]">
                    {selectedCert.grade} · {selectedCert.issueDate}
                  </strong>
                </div>
              </div>

              <div className="no-print flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCert(null)}
                  className="btn-outline w-auto px-4 cursor-pointer bg-white"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-submit-main text-xs py-2.5 flex-1 whitespace-nowrap"
                >
                  <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> সনদ যাচাই স্লিপ প্রিন্ট
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
