import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { resolveEntityFee } from '../utils/batchConfig';
import { CourseComparisonTool } from '../components/CourseComparisonTool';
import { CourseResultTranscriptModal } from '../components/CourseResultTranscriptModal';
import { FaqSection } from '../components/FaqSection';
import {
  AmbientGlowBackdrop,
  AnimatedNumber,
  EASE_SMOOTH,
  RevealSection,
  StaggerGrid,
  StaggerItem,
} from '../components/MotionPrimitives';
import { OfficialResultNoticeSheet } from '../components/OfficialResultNoticeSheet';
import { PaymentSimulationModal } from '../components/PaymentSimulationModal';
import { PortalHeader } from '../components/PortalHeader';
import { PortalSmartToolsHub } from '../components/PortalSmartToolsHub';
import { SimulatedSmsCard, SimulatedSmsModal } from '../components/SimulatedSmsPreview';
import { SupportFooter } from '../components/SupportFooter';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { db } from '../lib/firebase';
import { loadPublicPortalOverlay } from '../services/firebaseBackend';
import {
  getSafeInitials,
  sanitizeDigitsInput,
  sanitizePhoneInput,
  toEnglishDigits,
} from '../utils/bengaliText';
import type {
  AdmissionBatch,
  AdmissionExamResultRecord,
  AdmissionNoticeSheet,
  ApplicationRecord,
  CourseItem,
  JobCircularRecord,
  JobPosting,
  NoticeItem,
  PaymentRecord,
  PortalStats,
  PortalSummaryResponse,
  PublicFacultyMember,
  SearchResponse,
  SmsNotificationRecord,
  StudentMarkRecord,
} from '../types';

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

const HERO_IMAGE = '/src/assets/images/hero_ttc_campus_1797271323573.jpg';

const PLACEHOLDER_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 90"><rect width="74" height="90" fill="#eef1ec"/><circle cx="37" cy="34" r="14" fill="#c8d1c9"/><path d="M8 90c2-22 14-30 29-30s27 8 29 30z" fill="#c8d1c9"/></svg>'
  );

function normalizePhone(phone: string | undefined): string {
  let digits = toEnglishDigits(String(phone || '')).replace(/[^0-9]/g, '');
  if (digits.startsWith('880')) digits = digits.substring(2);
  if (digits.length === 10 && digits.startsWith('1')) digits = '0' + digits;
  return digits;
}

interface HomePageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const HOME_SUMMARY_CACHE_KEY = 'ttc_portal_home_summary_v1';

function readHomeSummaryCache(): PortalSummaryResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HOME_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as PortalSummaryResponse;
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

function writeHomeSummaryCache(summary: PortalSummaryResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HOME_SUMMARY_CACHE_KEY, JSON.stringify(summary));
  } catch {
    // Ignore storage quota errors
  }
}

export function HomePage({ currentPath, onNavigate }: HomePageProps) {
  const [summary, setSummary] = useState<PortalSummaryResponse | null>(() => readHomeSummaryCache());
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedCourseImgs, setFailedCourseImgs] = useState<Record<string, boolean>>({});

  const [searchType, setSearchType] = useState<'ref' | 'nid'>('ref');
  const [searchRef, setSearchRef] = useState('');
  const [searchNid, setSearchNid] = useState('');
  const [searchMobile, setSearchMobile] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<ApplicationRecord | null>(null);
  const [searchAdmResult, setSearchAdmResult] = useState<AdmissionExamResultRecord | null>(null);
  const [searchCourseResult, setSearchCourseResult] = useState<StudentMarkRecord | null>(null);
  const [searchPayments, setSearchPayments] = useState<PaymentRecord[]>([]);
  const [searchSmsList, setSearchSmsList] = useState<SmsNotificationRecord[]>([]);
  const [searchSuggestedFee, setSearchSuggestedFee] = useState<number | null>(null);
  const [showPayModal, setShowPayModal] = useState(false);
  const [inspectSms, setInspectSms] = useState<SmsNotificationRecord | null>(null);
  const [photoSrc, setPhotoSrc] = useState<string>(PLACEHOLDER_PHOTO);
  const [facultyDeptFilter, setFacultyDeptFilter] = useState<string>('সব');
  const [brokenFacultyPhotoIds, setBrokenFacultyPhotoIds] = useState<Record<string, boolean>>({});

  // Auto-synced Public Results Board state
  const [resultBoardTab, setResultBoardTab] = useState<'admission' | 'notices' | 'course'>(
    'notices'
  );
  const [modalNotice, setModalNotice] = useState<AdmissionNoticeSheet | null>(null);
  const [downloadingNoticePdf, setDownloadingNoticePdf] = useState(false);
  const [modalTranscript, setModalTranscript] = useState<StudentMarkRecord | null>(null);
  const modalNoticeRef = useRef<HTMLDivElement | null>(null);

  // Quick Eligibility & Age Checker state
  const [showEligibilityTool, setShowEligibilityTool] = useState(false);
  const [checkDob, setCheckDob] = useState('');
  const [noticeSearch, setNoticeSearch] = useState('');
  const [compareCourseIds, setCompareCourseIds] = useState<string[]>([]);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const compareSectionRef = useRef<HTMLDivElement | null>(null);

  function toggleCompareCourse(courseId: string) {
    setCompareCourseIds((prev) => {
      if (prev.includes(courseId)) {
        return prev.length > 1 ? prev.filter((id) => id !== courseId) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), courseId];
      }
      return [...prev, courseId];
    });
  }

  function scrollToCompare() {
    compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  useEffect(() => {
    let active = true;
    const mergeById = <T extends { id: string }>(baseList: T[], cloudList?: T[]): T[] => {
      if (!cloudList || cloudList.length === 0) return baseList;
      const baseMap = new Map(baseList.map((item) => [item.id, item]));
      return cloudList.map((cloudItem) => {
        const local = baseMap.get(cloudItem.id);
        return local ? { ...local, ...cloudItem } : cloudItem;
      });
    };

    Promise.all([
      fetch('/api/portal-summary').then((res) => res.json()).catch(() => null) as Promise<PortalSummaryResponse | null>,
      loadPublicPortalOverlay(),
    ]).then(([localData, cloud]) => {
      if (!active) return;
      if (!localData && !cloud.hasCloudData) return;

      const base: PortalSummaryResponse = localData || {
        stats: {
          selectedTrainees: 0,
          activeJobs: cloud.jobs?.filter((j) => j.active).length || 0,
          placedTrainees: 0,
        },
        courses: [],
        batches: [],
        notices: [],
        featuredJobs: [],
        placedHighlights: [],
      };

      if (!cloud.hasCloudData) {
        setSummary(base);
        writeHomeSummaryCache(base);
        return;
      }

      const courses = cloud.courses ? mergeById(base.courses || [], cloud.courses) : base.courses;
      const batches = cloud.batches ? mergeById(base.batches || [], cloud.batches) : base.batches;
      const notices = cloud.notices ? cloud.notices : base.notices;
      const featuredJobs = cloud.jobs
        ? mergeById(base.featuredJobs || [], cloud.jobs.filter((j) => j.active))
        : base.featuredJobs;
      const featuredCirculars = cloud.jobCirculars
        ? mergeById(base.featuredCirculars || [], cloud.jobCirculars.filter((c) => c.active))
        : base.featuredCirculars;
      const faculty = cloud.faculty
        ? mergeById(
            (base.faculty || []) as unknown as Array<Record<string, unknown> & { id: string }>,
            cloud.faculty as unknown as Array<Record<string, unknown> & { id: string }>
          ) as unknown as PublicFacultyMember[]
        : base.faculty;

      const mergedSettings =
        cloud.settings && base.settings
          ? {
              ...base.settings,
              ...Object.fromEntries(
                Object.entries(cloud.settings).filter(([, v]) => v !== undefined && v !== null && v !== '')
              ),
            }
          : base.settings || cloud.settings;

      const nextSummary: PortalSummaryResponse = {
        ...base,
        settings: mergedSettings as PortalSummaryResponse['settings'],
        courses,
        batches,
        notices,
        featuredJobs,
        featuredCirculars,
        faculty,
        stats: {
          ...base.stats,
          activeJobs: featuredJobs.length || base.stats.activeJobs,
        },
      };
      setSummary(nextSummary);
      writeHomeSummaryCache(nextSummary);
    });

    return () => {
      active = false;
    };
  }, []);

  // Real-time live notices stream (updates ticker/board across all devices instantly)
  useEffect(() => {
    let unsub: (() => void) | null = null;
    try {
      unsub = onSnapshot(
        query(collection(db, 'notices'), limit(40)),
        (snap) => {
          if (snap.empty) return;
          const liveNotices = snap.docs.map(
            (d) => ({ ...d.data(), id: (d.data().id as string) || d.id }) as NoticeItem
          );
          setSummary((prev) => (prev ? { ...prev, notices: liveNotices } : prev));
        },
        () => {
          // Quiet fallback when offline
        }
      );
    } catch {
      // Ignore init errors
    }
    return () => {
      unsub?.();
    };
  }, []);

  async function handleSearch() {
    const query = toEnglishDigits((searchType === 'ref' ? searchRef : searchNid).trim());
    const inputMobile = normalizePhone(searchMobile.trim());

    if (!query) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য দিন',
        text: 'অনুসন্ধানের জন্য রোল বা NID নম্বর লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'মোবাইল নম্বর দিন',
        text: 'আবেদনে ব্যবহৃত ১১ ডিজিটের সঠিক মোবাইল নম্বর (01XXXXXXXXX) লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setSearching(true);
    setResult(null);
    setSearchAdmResult(null);
    setSearchCourseResult(null);
    setSearchPayments([]);
    setSearchSmsList([]);

    void Swal.fire({
      title: 'যাচাই ও অনুসন্ধান চলছে...',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading(),
    });

    try {
      const res = await fetch(
        `/api/search?type=${encodeURIComponent(searchType)}&query=${encodeURIComponent(query)}&mobile=${encodeURIComponent(inputMobile)}`
      );
      const response = (await res.json()) as SearchResponse;
      Swal.close();

      if (response.status !== 'success' || !response.data) {
        await Swal.fire({
          icon: 'error',
          title: 'পাওয়া যায়নি',
          text: response.message || 'এই নম্বরে কোনো আবেদন পাওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }

      const data = response.data;
      const savedMobile = normalizePhone(data.mobile);
      if (savedMobile !== inputMobile) {
        await Swal.fire({
          icon: 'error',
          title: 'তথ্য মেলেনি!',
          text: 'আপনার দেওয়া মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না। সঠিক মোবাইল নম্বর দিয়ে চেষ্টা করুন।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }

      setPhotoSrc(data.photoData || PLACEHOLDER_PHOTO);
      setResult({ ...data, mobile: savedMobile });
      setSearchAdmResult(response.admissionResult || null);
      setSearchCourseResult(response.courseResult || null);
      setSearchPayments(response.payments || []);
      setSearchSmsList(response.smsNotifications || []);
      setSearchSuggestedFee(response.suggestedFee ?? null);

      setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch {
      Swal.close();
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'ইন্টারনেট কানেকশন চেক করে আবার চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSearching(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      void handleSearch();
    }
  }

  const stats: PortalStats = summary?.stats || {
    selectedTrainees: 0,
    activeJobs: 0,
    placedTrainees: 0,
  };
  const courses: CourseItem[] = summary?.courses || [];
  const batches: AdmissionBatch[] = summary?.batches || [];
  const notices: NoticeItem[] = summary?.notices || [];
  const featuredJobs: JobPosting[] = summary?.featuredJobs || [];
  const featuredCirculars: JobCircularRecord[] = summary?.featuredCirculars || [];
  const publicFaculty: PublicFacultyMember[] = summary?.faculty || [];
  const facultyDepartments = ['সব', ...Array.from(new Set(publicFaculty.map((f) => f.department)))];
  const visibleFaculty =
    facultyDeptFilter === 'সব'
      ? publicFaculty
      : publicFaculty.filter((f) => f.department === facultyDeptFilter);
  const settings = useSiteSettings();
  const todayISO = getTodayDateISO();

  const pubAdmNotices = summary?.publishedResults?.admissionNotices || [];
  const pubAdmTotalCount =
    summary?.publishedResults?.admissionTotalCount ??
    summary?.publishedResults?.admissionResults.length ??
    0;
  const pubAdmMeritCount = summary?.publishedResults?.admissionMeritCount ?? 0;
  const pubAdmWaitingCount = summary?.publishedResults?.admissionWaitingCount ?? 0;
  const pubCourseTotalCount =
    summary?.publishedResults?.courseTotalCount ??
    summary?.publishedResults?.courseResults.length ??
    0;
  const pubCoursePassedCount = summary?.publishedResults?.coursePassedCount ?? 0;
  const pubCoursePassRate = summary?.publishedResults?.coursePassRate ?? 0;
  const activeCertCount = summary?.publishedResults?.activeCertificatesCount ?? 0;

  const upcomingBatches = batches.filter(
    (b) => b.status === 'ভর্তি খোলা' || b.status === 'চলমান'
  );

  const computedCheckerAge = (() => {
    if (!checkDob) return null;
    const d = new Date(checkDob);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
    return age;
  })();

  const filteredNotices = notices.filter(
    (n) => !noticeSearch.trim() || n.text.toLowerCase().includes(noticeSearch.trim().toLowerCase())
  );

  async function handleDownloadModalNoticePdf() {
    if (!modalNoticeRef.current || !modalNotice) return;
    setDownloadingNoticePdf(true);
    try {
      await exportElementToA4Pdf({
        element: modalNoticeRef.current,
        filename: `FenchuganjTTC-Admission-Result-${modalNotice.id}.pdf`,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `ভর্তি পরীক্ষার ফলাফল — ${modalNotice.courseTitle}`,
      });
    } catch (err) {
      console.error('Notice PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ ডাউনলোড ব্যর্থ হয়েছে',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloadingNoticePdf(false);
    }
  }

  const status = result?.appStatus || 'অপেক্ষমাণ';
  const steps = ['আবেদন জমা', 'যাচাই-বাছাই', 'প্রবেশপত্র'];
  let stepClasses: [string, string, string];
  if (status === 'নির্বাচিত') {
    stepClasses = ['done', 'done', 'done'];
  } else if (status === 'বাতিল' || status === 'রিজেক্ট তালিকায় স্থান প্রাপ্ত') {
    stepClasses = ['done', 'stop', ''];
  } else {
    stepClasses = ['done', 'now', ''];
  }

  const hideOuterOnPrint = Boolean(modalNotice || modalTranscript || showPayModal || inspectSms);

  return (
    <>
      <div className={hideOuterOnPrint ? 'no-print' : undefined}>
        <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />
      </div>

      <main className={`portal-container ${hideOuterOnPrint ? 'no-print' : ''}`}>
        {/* Executive Split Hero */}
        {settings.showHeroSection !== false && (
        <motion.section
          className="hero p-0 overflow-hidden"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.52, ease: EASE_SMOOTH }}
        >
          <AmbientGlowBackdrop variant="hero" />
          <div className="relative z-10 grid lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-9 pb-12 lg:pb-12 flex flex-col justify-center">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.08, ease: EASE_SMOOTH }}
                className="mb-3 space-y-0.5 text-xs font-semibold text-[#cfe3da]"
              >
                <p>{settings.govtHeaderLine1}</p>
                <p>{settings.govtHeaderLine2}</p>
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.14, ease: EASE_SMOOTH }}
                className="session self-start"
              >
                <i className="bi bi-calendar-event" aria-hidden="true"></i> {settings.instituteNameBn} · সেশন: {settings.sessionLabel}
              </motion.div>
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.46, delay: 0.2, ease: EASE_SMOOTH }}
              >
                {settings.heroTitle}
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.46, delay: 0.26, ease: EASE_SMOOTH }}
              >
                {settings.heroSubtitle}
              </motion.p>
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.46, delay: 0.32, ease: EASE_SMOOTH }}
                className="flex flex-wrap items-center gap-3"
              >
                <a
                  href="/apply"
                  className="btn-apply"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/apply');
                  }}
                >
                  <i className="bi bi-pencil-square" aria-hidden="true"></i>{' '}
                  {settings.heroPrimaryBtnText?.trim() || 'অনলাইনে আবেদন করুন'}
                </a>
                <a
                  href="/profile"
                  className="btn-hero-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/profile');
                  }}
                >
                  <i className="bi bi-person-badge-fill" aria-hidden="true"></i>{' '}
                  {settings.heroSecondaryBtnText?.trim() || 'স্টুডেন্ট প্রোফাইল'}
                </a>
                <a
                  href="/results"
                  className="btn-hero-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/results');
                  }}
                >
                  <i className="bi bi-trophy-fill" aria-hidden="true"></i>{' '}
                  {settings.heroResultsBtnText?.trim() || 'প্রকাশিত ফলাফল দেখুন'}
                </a>
                <a
                  href="/jobs"
                  className="btn-hero-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/jobs');
                  }}
                >
                  <i className="bi bi-briefcase-fill" aria-hidden="true"></i>{' '}
                  {settings.heroJobsBtnText?.trim() || 'জব পোর্টাল'}
                </a>
              </motion.div>
            </div>

            <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#092d23] overflow-hidden">
              {!heroImgFailed ? (
                <img
                  src={settings.heroImageUrl || HERO_IMAGE}
                  alt={settings.instituteNameBn}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover lg:absolute lg:inset-0 hero-ken-burns"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#cfe3da]">
                  <i className="bi bi-building text-4xl mb-2" aria-hidden="true"></i>
                  <span className="text-sm font-semibold">ফেঞ্চুগঞ্জ টিটিসি প্র্যাকটিক্যাল ওয়ার্কশপ</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none"></div>
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.34, ease: EASE_SMOOTH }}
                className="absolute bottom-7 left-5 right-5 text-white"
              >
                <p className="text-xs font-semibold text-[#f2b01e]">বাস্তবমুখী কারিগরি প্রশিক্ষণ</p>
                <p className="text-sm font-bold leading-snug mt-0.5">
                  আধুনিক ওয়ার্কশপ ও অভিজ্ঞ প্রশিক্ষক দ্বারা পরিচালিত
                </p>
              </motion.div>
            </div>
          </div>
        </motion.section>
        )}

        {/* Full-width 4-column Colorful Animated KPI Strip */}
        <section aria-label="পোর্টালের পরিসংখ্যান">
          <StaggerGrid className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" stagger={0.07}>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-hover-lift">
              <div className="h-1 bg-[linear-gradient(90deg,#059669,#14b8a6)]" aria-hidden="true" />
              <div className="p-4 flex items-center gap-3.5">
                <span className="w-11 h-11 rounded-2xl bg-[#e6f9f0] text-[#059669] grid place-items-center shrink-0">
                  <i className="bi bi-journal-bookmark-fill text-xl" aria-hidden="true"></i>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--muted)] truncate">চলমান প্রশিক্ষণ কোর্স</p>
                  <p className="text-2xl font-extrabold text-[#0b4334] tabular-nums mt-0.5 leading-tight">
                    <AnimatedNumber value={courses.length} />
                  </p>
                </div>
              </div>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-blue transition-all duration-200">
              <div className="h-1 bg-[linear-gradient(90deg,#0284c7,#1d4ed8)]" aria-hidden="true" />
              <div className="p-4 flex items-center gap-3.5">
                <span className="w-11 h-11 rounded-2xl bg-[#eaf3ff] text-[#1d4ed8] grid place-items-center shrink-0">
                  <i className="bi bi-mortarboard-fill text-xl" aria-hidden="true"></i>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--muted)] truncate">নির্বাচিত প্রশিক্ষণার্থী</p>
                  <p className="text-2xl font-extrabold text-[#1e3a8a] tabular-nums mt-0.5 leading-tight">
                    <AnimatedNumber value={stats.selectedTrainees} />
                  </p>
                </div>
              </div>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-amber transition-all duration-200">
              <div className="h-1 bg-[linear-gradient(90deg,#f59e0b,#ea580c)]" aria-hidden="true" />
              <div className="p-4 flex items-center gap-3.5">
                <span className="w-11 h-11 rounded-2xl bg-[#fff8e6] text-[#d97706] grid place-items-center shrink-0">
                  <i className="bi bi-briefcase-fill text-xl" aria-hidden="true"></i>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--muted)] truncate">সক্রিয় চাকরির বিজ্ঞপ্তি</p>
                  <p className="text-2xl font-extrabold text-[#b45309] tabular-nums mt-0.5 leading-tight">
                    <AnimatedNumber value={stats.activeJobs} />
                  </p>
                </div>
              </div>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-rose transition-all duration-200">
              <div className="h-1 bg-[linear-gradient(90deg,#e11d48,#f97316)]" aria-hidden="true" />
              <div className="p-4 flex items-center gap-3.5">
                <span className="w-11 h-11 rounded-2xl bg-[#fff0f4] text-[#e11d48] grid place-items-center shrink-0">
                  <i className="bi bi-trophy-fill text-xl" aria-hidden="true"></i>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--muted)] truncate">চাকরিতে প্লেসমেন্ট</p>
                  <p className="text-2xl font-extrabold text-[#be123c] tabular-nums mt-0.5 leading-tight">
                    <AnimatedNumber value={stats.placedTrainees} />
                  </p>
                </div>
              </div>
            </StaggerItem>
          </StaggerGrid>
        </section>

        {/* Auto-Synced Public Results Board */}
        {settings.showResultsSection !== false && (
        <RevealSection>
        <section id="liveResultsBoard" className="card-box space-y-4 overflow-hidden relative">
          <div className="rainbow-divider -mx-[18px] -mt-5 sm:-mx-6 sm:-mt-6 mb-1" aria-hidden="true" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="card-heading">ফলাফল সারসংক্ষেপ ও নিরাপদ যাচাই বোর্ড</h2>
              <p className="card-sub mb-0 tabular-nums">
                ভর্তি ফলাফল: {pubAdmTotalCount} জন (নির্বাচিত {pubAdmMeritCount}, অপেক্ষমাণ {pubAdmWaitingCount}) · কোর্স মূল্যায়ন: {pubCourseTotalCount} জন (উত্তীর্ণ {pubCoursePassRate}%) · সক্রিয় সনদ: {activeCertCount}টি
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/results"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/results');
                }}
                className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors whitespace-nowrap shrink-0"
              >
                নিজস্ব ফলাফল ও সনদ যাচাই করুন →
              </a>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1 rounded-xl w-fit">
              {(
                [
                  { id: 'notices', label: `অফিশিয়াল রোল শীট (${pubAdmNotices.length})` },
                  { id: 'admission', label: `ভর্তি ফলাফল (${pubAdmTotalCount})` },
                  { id: 'course', label: `কোর্স মূল্যায়ন (${pubCourseTotalCount})` },
                ] as const
              ).map((tab) => {
                const active = resultBoardTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setResultBoardTab(tab.id)}
                    className={`relative z-10 px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap transition-colors ${
                      active
                        ? 'text-white'
                        : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-result-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        className="absolute inset-0 bg-[linear-gradient(135deg,#0b4334,#0f766e,#0284c7)] rounded-lg shadow-sm -z-10"
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--green-900)] bg-[var(--green-50)] border border-[#c5dfd2] px-3 py-1.5 rounded-lg w-fit">
              <i className="bi bi-shield-check" aria-hidden="true"></i>
              ব্যক্তিগত তথ্য সুরক্ষিত
            </span>
          </div>

          <AnimatePresence mode="wait">
          <motion.div
            key={resultBoardTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
          >
          {resultBoardTab === 'admission' && (
            <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-extrabold text-[var(--green-900)] flex items-center gap-1.5">
                  <i className="bi bi-shield-lock-fill text-[var(--green-700)]" aria-hidden="true"></i>
                  গোপনীয়তার স্বার্থে ব্যক্তিগত নাম ও নম্বর তালিকা পাবলিক করা হয় না
                </p>
                <p className="text-xs text-[#3b5246] leading-relaxed tabular-nums">
                  মোট প্রকাশিত ভর্তি ফলাফল: <strong>{pubAdmTotalCount} জন</strong> (মেধাতালিকা: <strong>{pubAdmMeritCount}</strong>, অপেক্ষমাণ: <strong>{pubAdmWaitingCount}</strong>)। শুধুমাত্র আপনার নিজস্ব আবেদন রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর যাচাই করে ফলাফল ও প্রবেশপত্র দেখুন।
                </p>
              </div>
              <a
                href="/results?tab=admission"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/results?tab=admission');
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors whitespace-nowrap shrink-0 text-center"
              >
                রোল ও মোবাইল দিয়ে যাচাই →
              </a>
            </div>
          )}

          {resultBoardTab === 'notices' &&
            (pubAdmNotices.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
                এখনো কোনো অফিশিয়াল ফলাফল রোল শীট প্রকাশিত হয়নি।
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-3.5">
                {pubAdmNotices.map((notice) => {
                  const totalSelected =
                    notice.morningMeritRolls.length + notice.afternoonMeritRolls.length;
                  const totalWait =
                    notice.morningWaitingRolls.length + notice.afternoonWaitingRolls.length;
                  return (
                    <article
                      key={notice.id}
                      className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-xl p-4 flex flex-col justify-between gap-3 card-hover-lift"
                    >
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold text-[var(--green-700)] tabular-nums">
                          স্মারক নংঃ {notice.memoNo} · তারিখঃ {notice.noticeDateBn}
                        </p>
                        <h3 className="text-sm font-extrabold text-[var(--ink)]">
                          ভর্তি পরীক্ষার চূড়ান্ত ফলাফল — {notice.courseTitle}
                        </h3>
                        <p className="text-xs text-[var(--muted)] tabular-nums">
                          নির্বাচিত: {totalSelected} জন · অপেক্ষমাণ: {totalWait} জন (শুধু রোল নম্বর)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setModalNotice(notice)}
                          className="px-3.5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-file-earmark-text-fill mr-1" aria-hidden="true"></i>
                          রোল শীট ও PDF দেখুন
                        </button>
                        <a
                          href="/results?tab=admission"
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate('/results?tab=admission');
                          }}
                          className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] whitespace-nowrap"
                        >
                          নিজস্ব ফলাফল যাচাই
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            ))}

          {resultBoardTab === 'course' && (
            <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-extrabold text-[var(--green-900)] flex items-center gap-1.5">
                  <i className="bi bi-shield-lock-fill text-[var(--green-700)]" aria-hidden="true"></i>
                  গোপনীয়তার স্বার্থে প্রশিক্ষণার্থীদের ব্যক্তিগত নম্বরপত্র পাবলিক করা হয় না
                </p>
                <p className="text-xs text-[#3b5246] leading-relaxed tabular-nums">
                  প্রকাশিত কোর্স মূল্যায়ন: <strong>{pubCourseTotalCount} জন</strong> (উত্তীর্ণ: <strong>{pubCoursePassedCount} জন</strong>, পাসের হার: <strong>{pubCoursePassRate}%</strong>)। আপনার নিজস্ব রোল নম্বর ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর যাচাই করে ট্রান্সক্রিপ্ট ও PDF ডাউনলোড করুন।
                </p>
              </div>
              <a
                href="/results?tab=course"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/results?tab=course');
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors whitespace-nowrap shrink-0 text-center"
              >
                নিজস্ব নম্বরপত্র দেখুন →
              </a>
            </div>
          )}
          </motion.div>
          </AnimatePresence>
        </section>
        </RevealSection>
        )}

        {/* Course Catalog Grid */}
        {settings.showCoursesSection !== false && (
        <RevealSection className="space-y-3">
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[var(--ink)]">চলমান প্রশিক্ষণ কোর্সসমূহ</h2>
              <p className="text-sm text-[var(--muted)]">
                পছন্দের কারিগরি ট্রেড বেছে নিয়ে সরাসরি অনলাইনে আবেদন করুন
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={scrollToCompare}
                className="px-3 py-1.5 rounded-lg border border-[#8ed7bc] bg-[#eaf8f2] text-xs font-extrabold text-[var(--green-900)] hover:bg-[#d8f3e8] cursor-pointer whitespace-nowrap transition-colors"
              >
                <i className="bi bi-columns-gap mr-1" aria-hidden="true"></i>
                ট্রেড তুলনা করুন
              </button>
              <button
                type="button"
                onClick={() => setShowEligibilityTool((p) => !p)}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap transition-colors"
              >
                <i className="bi bi-sliders2 mr-1" aria-hidden="true"></i>
                {showEligibilityTool ? 'যোগ্যতা যাচাই বন্ধ' : 'যোগ্য কোর্স খুঁজুন (বয়স যাচাই)'}
              </button>
              <a
                href="/trainees"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/trainees');
                }}
                className="text-xs font-bold text-[var(--green-700)] hover:underline whitespace-nowrap"
              >
                প্রশিক্ষণার্থী তালিকা দেখুন →
              </a>
            </div>
          </div>

          <AnimatePresence initial={false}>
          {showEligibilityTool && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="overflow-hidden"
            >
            <div className="card-box border-[#c5dfd2] bg-[#f8fcfa] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                    তাৎক্ষণিক ভর্তি যোগ্যতা ও বয়স যাচাই (Eligibility Checker)
                  </h3>
                  <p className="text-xs text-[var(--muted)]">
                    আপনার জন্মতারিখ দিলে আপনি ফেঞ্চুগঞ্জ টিটিসির কোন কোন চলমান কোর্সে আবেদন করতে পারবেন তা সাথে সাথে দেখা যাবে
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="eligDob" className="text-xs font-bold whitespace-nowrap">
                    জন্মতারিখ:
                  </label>
                  <input
                    id="eligDob"
                    type="date"
                    className="form-control py-1.5 text-xs tabular-nums"
                    value={checkDob}
                    onChange={(e) => setCheckDob(e.target.value)}
                  />
                </div>
              </div>

              {computedCheckerAge !== null && (
                <div className="space-y-2 pt-2 border-t border-[#d9ebe1]">
                  <p className="text-xs font-extrabold text-[var(--ink)] tabular-nums">
                    আপনার বর্তমান বয়স: {computedCheckerAge} বছর
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {courses.map((c) => {
                      const eligible =
                        computedCheckerAge >= c.minAge && computedCheckerAge <= c.maxAge;
                      return (
                        <div
                          key={c.id}
                          className={`p-3 rounded-xl border text-xs space-y-1 ${
                            eligible
                              ? 'bg-white border-[#9fd4b6]'
                              : 'bg-[#f4f5f3] border-[var(--line)] opacity-75'
                          }`}
                        >
                          <p className="font-extrabold text-[var(--ink)] leading-snug">
                            {c.titleBn}
                          </p>
                          <p className="text-[11px] text-[var(--muted)] tabular-nums">
                            সীমা: {c.minAge}–{c.maxAge} বছর
                          </p>
                          {eligible ? (
                            <a
                              href={`/apply?course=${encodeURIComponent(c.id)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(`/apply?course=${encodeURIComponent(c.id)}`);
                              }}
                              className="inline-flex items-center gap-1 font-extrabold text-[var(--ok)] hover:underline"
                            >
                              আবেদনযোগ্য · আবেদন করুন →
                            </a>
                          ) : (
                            <p className="font-bold text-[var(--bad)]">বয়সসীমার বাইরে</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            </motion.div>
          )}
          </AnimatePresence>

          <StaggerGrid className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4" stagger={0.07}>
            {courses.map((course) => {
              const showImg = course.imageUrl && !failedCourseImgs[course.id];
              const courseBatches = batches.filter((b) => b.courseId === course.id);
              const activeBatch =
                courseBatches.find(
                  (b) =>
                    b.status === 'ভর্তি খোলা' &&
                    (!b.applicationDeadline || todayISO <= b.applicationDeadline)
                ) || courseBatches[0];

              const isOpen = Boolean(
                activeBatch
                  ? activeBatch.status === 'ভর্তি খোলা' &&
                      (!activeBatch.applicationDeadline ||
                        todayISO <= activeBatch.applicationDeadline) &&
                      (!activeBatch.applicationStart || todayISO >= activeBatch.applicationStart)
                  : course.active
              );

              const applyHref = activeBatch
                ? `/apply?course=${encodeURIComponent(course.id)}&batch=${encodeURIComponent(activeBatch.id)}`
                : `/apply?course=${encodeURIComponent(course.id)}`;
              const totalSeats = activeBatch?.seats || course.seats || 0;
              const activeBatchFee = resolveEntityFee(activeBatch, course);

              return (
                <StaggerItem key={course.id} className="h-full">
                <article
                  className="bg-white border border-[var(--line)] rounded-[var(--r)] overflow-hidden flex flex-col justify-between h-full card-hover-lift group"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[var(--green-50)] relative overflow-hidden border-b border-[var(--line)]">
                      {showImg ? (
                        <img
                          src={course.imageUrl}
                          alt={course.titleBn}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedCourseImgs((prev) => ({ ...prev, [course.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#eaf4ef] to-[#ddeae3]">
                          <i
                            className="bi bi-laptop text-4xl text-[var(--green-900)] mb-1.5"
                            aria-hidden="true"
                          ></i>
                          <span className="text-xs font-extrabold text-[var(--green-900)]">
                            {course.codePrefix} · {course.duration}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                        কোড: {course.codePrefix} · মেয়াদ: {course.duration} · আসন: {totalSeats}টি · ফি:{' '}
                        <strong className="text-[var(--green-900)]">
                          {activeBatchFee === 0 ? 'বিনামূল্যে' : `৳${activeBatchFee}`}
                        </strong>
                      </p>
                      <h3 className="font-extrabold text-[15.5px] text-[var(--ink)] leading-snug">
                        {course.titleBn}
                      </h3>
                      <p className="text-xs text-[var(--muted)] leading-relaxed">
                        {course.description ||
                          `বয়সসীমা ${course.minAge}–${course.maxAge} বছর · সেশন: ${course.session}`}
                      </p>
                      {activeBatch && (
                        <div className="pt-1 space-y-1.5">
                          <p
                            className={`text-xs font-bold tabular-nums ${
                              isOpen ? 'text-[var(--green-700)]' : 'text-[var(--bad)]'
                            }`}
                          >
                            {activeBatch.title} · শেষ তারিখ: {activeBatch.applicationDeadline} ·{' '}
                            {isOpen ? 'ভর্তি খোলা' : 'আবেদন বন্ধ'}
                          </p>
                          {totalSeats > 0 && (
                            <p className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                              মোট আসন: {totalSeats}টি
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="px-4 pb-4 space-y-2">
                    {isOpen ? (
                      <a
                        href={applyHref}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(applyHref);
                        }}
                        className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl text-xs font-bold bg-[var(--green-900)] text-white hover:bg-[var(--green-700)] active:scale-[0.98] transition-all"
                      >
                        <i className="bi bi-pencil-square" aria-hidden="true"></i> আবেদন করুন
                      </a>
                    ) : (
                      <a
                        href={applyHref}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(applyHref);
                        }}
                        className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl text-xs font-bold bg-[#eef1ec] text-[var(--muted)] border border-[var(--line)] hover:bg-[#e4e9e2] active:scale-[0.98] transition-all"
                      >
                        <i className="bi bi-clock-history" aria-hidden="true"></i> সময় শেষ / বিস্তারিত
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        toggleCompareCourse(course.id);
                        if (!compareCourseIds.includes(course.id)) {
                          setTimeout(scrollToCompare, 80);
                        }
                      }}
                      className={`flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        compareCourseIds.includes(course.id)
                          ? 'bg-[#e8f8f2] text-[var(--green-900)] border-[#8ed7bc]'
                          : 'bg-white text-[var(--muted)] border-[var(--line)] hover:bg-[#f5f8f6] hover:text-[var(--green-900)]'
                      }`}
                    >
                      <i
                        className={`bi ${
                          compareCourseIds.includes(course.id) ? 'bi-check2-square text-[#059669]' : 'bi-columns-gap'
                        }`}
                        aria-hidden="true"
                      ></i>
                      {compareCourseIds.includes(course.id) ? 'তুলনায় যুক্ত আছে' : 'তুলনায় যোগ করুন'}
                    </button>
                  </div>
                </article>
                </StaggerItem>
              );
            })}
          </StaggerGrid>

          {courses.length > 0 && (
            <div ref={compareSectionRef} className="pt-3 scroll-mt-20">
              <CourseComparisonTool
                courses={courses}
                batches={batches}
                selectedIds={compareCourseIds}
                onChangeSelectedIds={setCompareCourseIds}
                onNavigate={onNavigate}
              />
            </div>
          )}
        </section>
        </RevealSection>
        )}

        {/* Main 2-column grid: Search & Admission Steps + Placements */}
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left column: Search & Download */}
          <RevealSection className="lg:col-span-7">
            <section className="card-box" id="searchCard">
              <h3 className="card-heading">আবেদনপত্র ও প্রবেশপত্র ডাউনলোড</h3>
              <p className="card-sub">রোল বা NID এবং আবেদনে দেওয়া মোবাইল নম্বর দিয়ে অনুসন্ধান করুন</p>

              <div className="seg-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchType === 'ref'}
                  className={`seg-btn relative z-10 !bg-transparent !shadow-none ${
                    searchType === 'ref' ? 'text-[var(--green-900)]' : ''
                  }`}
                  onClick={() => setSearchType('ref')}
                >
                  {searchType === 'ref' && (
                    <motion.span
                      layoutId="home-search-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-[8px] shadow-[0_1px_4px_rgba(12,59,46,0.15)] -z-10"
                    />
                  )}
                  রোল / রেফারেন্স
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchType === 'nid'}
                  className={`seg-btn relative z-10 !bg-transparent !shadow-none ${
                    searchType === 'nid' ? 'text-[var(--green-900)]' : ''
                  }`}
                  onClick={() => setSearchType('nid')}
                >
                  {searchType === 'nid' && (
                    <motion.span
                      layoutId="home-search-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-[8px] shadow-[0_1px_4px_rgba(12,59,46,0.15)] -z-10"
                    />
                  )}
                  NID নম্বর
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {searchType === 'ref' ? (
                  <div className="field mb-0">
                    <label className="field-label" htmlFor="searchRef">
                      রোল / সিরিয়াল নম্বর
                    </label>
                    <div className="input-group-custom">
                      <span className="prefix-tag">DBP-</span>
                      <input
                        type="text"
                        id="searchRef"
                        className="input-clean"
                        placeholder="যেমন: 101 বা ELW-103"
                        maxLength={12}
                        autoComplete="off"
                        value={searchRef}
                        onChange={(e) => setSearchRef(e.target.value)}
                        onKeyDown={handleKeyDown}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="field mb-0">
                    <label className="field-label" htmlFor="searchNid">
                      জাতীয় পরিচয়পত্র (NID) নম্বর
                    </label>
                    <div className="input-group-custom">
                      <input
                        type="text"
                        id="searchNid"
                        className="input-clean"
                        placeholder="১০ বা ১৭ ডিজিটের NID নম্বর"
                        maxLength={17}
                        inputMode="numeric"
                        autoComplete="off"
                        value={searchNid}
                        onChange={(e) => setSearchNid(sanitizeDigitsInput(e.target.value, 17))}
                        onKeyDown={handleKeyDown}
                      />
                    </div>
                  </div>
                )}

                <div className="field mb-0">
                  <label className="field-label" htmlFor="searchMobile">
                    আপনার মোবাইল নম্বর
                  </label>
                  <div className="input-group-custom">
                    <span className="prefix-tag">
                      <i className="bi bi-telephone-fill" aria-hidden="true"></i>
                    </span>
                    <input
                      type="tel"
                      id="searchMobile"
                      className="input-clean"
                      placeholder="01XXXXXXXXX"
                      maxLength={16}
                      inputMode="tel"
                      autoComplete="tel"
                      value={searchMobile}
                      onChange={(e) => setSearchMobile(sanitizePhoneInput(e.target.value))}
                      onKeyDown={handleKeyDown}
                    />
                  </div>
                </div>
              </div>
              <p className="hint mb-4">আবেদনের সময় যে নম্বর দিয়েছিলেন, সেটিই দিন।</p>

              <button
                type="button"
                className="btn-search"
                disabled={searching}
                onClick={() => void handleSearch()}
              >
                <i className="bi bi-search" aria-hidden="true"></i> তথ্য অনুসন্ধান করুন
              </button>

              <div className="mt-3 pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)] font-semibold">
                  ভর্তি পরীক্ষার মেধাতালিকা বা সনদ যাচাই করতে চান?
                </span>
                <a
                  href="/support?tab=verify#admissionResultSection"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/support?tab=verify#admissionResultSection');
                  }}
                  className="font-extrabold text-[var(--green-700)] hover:underline whitespace-nowrap"
                >
                  <i className="bi bi-trophy-fill mr-1" aria-hidden="true"></i>
                  ভর্তি পরীক্ষার ফলাফল ও মেধাতালিকা দেখুন →
                </a>
              </div>

              <AnimatePresence>
              {result && (
                <motion.div
                  key={result.ref}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: EASE_SMOOTH }}
                  className="preview-area"
                  ref={previewRef}
                >
                  <div className="profile-top">
                    <img
                      className="profile-img"
                      src={photoSrc}
                      alt="আবেদনকারীর ছবি"
                      onError={() => setPhotoSrc(PLACEHOLDER_PHOTO)}
                    />
                    <div className="profile-meta">
                      <h4>{result.nameBn}</h4>
                      <span className="roll-chip">{result.ref}</span>
                    </div>
                  </div>

                  <div>
                    <div className="progress-track">
                      {steps.map((label, idx) => (
                        <div key={label} className={`pg ${stepClasses[idx]}`}>
                          {label}
                        </div>
                      ))}
                    </div>

                    {status === 'নির্বাচিত' ? (
                      <div className="status-banner st-success">
                        <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                        <span>প্রাথমিকভাবে নির্বাচিত। আপনার প্রবেশপত্র ডাউনলোডের জন্য প্রস্তুত।</span>
                      </div>
                    ) : status === 'বাতিল' || status === 'রিজেক্ট তালিকায় স্থান প্রাপ্ত' ? (
                      <div className="status-banner st-danger">
                        <i className="bi bi-x-circle-fill" aria-hidden="true"></i>
                        <span>দুঃখিত, আপনার আবেদনটি গৃহীত হয়নি।</span>
                      </div>
                    ) : (
                      <div className="status-banner st-pending">
                        <i className="bi bi-clock-fill" aria-hidden="true"></i>
                        <span>আবেদনটি যাচাই-বাছাইয়ের অপেক্ষায় রয়েছে। পরে আবার দেখুন।</span>
                      </div>
                    )}
                  </div>

                  <div className="info-list">
                    <div className="info-item">
                      <span>কোর্স</span>
                      <span>{result.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স'}</span>
                    </div>
                    <div className="info-item">
                      <span>পিতার নাম</span>
                      <span>{result.fnameBn || result.fnameEn}</span>
                    </div>
                    <div className="info-item">
                      <span>NID নম্বর</span>
                      <span className="tabular-nums">{result.nid}</span>
                    </div>
                    <div className="info-item">
                      <span>মোবাইল নম্বর</span>
                      <span className="tabular-nums">{result.mobile}</span>
                    </div>
                    <div className="info-item">
                      <span>শিফট পছন্দ</span>
                      <span>{result.shift}</span>
                    </div>
                  </div>

                  {(searchAdmResult || searchCourseResult) && (
                    <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[var(--green-900)]">
                          প্রকাশিত পরীক্ষার ফলাফলসমূহ
                        </p>
                        <a
                          href={`/results?ref=${encodeURIComponent(result.ref)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/results?ref=${encodeURIComponent(result.ref)}`);
                          }}
                          className="text-[11px] font-bold text-[var(--green-700)] hover:underline"
                        >
                          ফলাফল বোর্ডে দেখুন →
                        </a>
                      </div>
                      {searchAdmResult && (
                        <div className="p-3 rounded-lg bg-white border border-[var(--line)] text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[var(--ink)]">ভর্তি পরীক্ষা</span>
                            <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                              {searchAdmResult.resultStatus} · মোট {searchAdmResult.totalScore}/100
                              {searchAdmResult.meritRank ? ` (মেধাক্রম #${searchAdmResult.meritRank})` : ''}
                            </span>
                          </div>
                        </div>
                      )}
                      {searchCourseResult && (
                        <div className="p-3 rounded-lg bg-white border border-[var(--line)] text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[var(--ink)] block">কোর্স চূড়ান্ত ফলাফল</span>
                            <span className="text-[var(--muted)] tabular-nums">
                              মোট: {searchCourseResult.totalMarks}/100 · {searchCourseResult.grade}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setModalTranscript(searchCourseResult)}
                            className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap"
                          >
                            নম্বরপত্র / PDF
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment Confirmation Status & Simulation Trigger */}
                  {(() => {
                    const matchedBatch = batches.find(
                      (b) =>
                        b.id === result.batchId ||
                        (b.title === result.batch && b.courseId === result.courseId)
                    );
                    const resolvedResultFee =
                      searchSuggestedFee ??
                      resolveEntityFee(
                        matchedBatch,
                        courses.find((c) => c.id === result.courseId)
                      );
                    const isPaid = searchPayments.length > 0 || result.paymentStatus === 'পরিশোধিত';
                    return (
                      <div className="border border-[var(--line)] bg-[#fafbf9] rounded-xl p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-extrabold text-[var(--ink)]">
                              ভর্তি ও নিবন্ধন ফি অবস্থা
                            </p>
                            {isPaid ? (
                              <p className="text-xs font-bold text-[var(--ok)] tabular-nums">
                                পরিশোধিত · ৳{searchPayments[0]?.amount ?? result.paymentAmount ?? resolvedResultFee} (
                                {searchPayments[0]?.method || result.paymentMethod || 'Gateway'}) · TrxID:{' '}
                                {searchPayments[0]?.trxId || result.paymentTrxId}
                              </p>
                            ) : resolvedResultFee === 0 ? (
                              <p className="text-xs text-[var(--ok)] font-bold">
                                বিনামূল্যে (৳০) — সরকারি / বৃত্তি ব্যাচের জন্য আবেদন ফি মওকুফ
                              </p>
                            ) : (
                              <p className="text-xs text-[var(--warn)] font-semibold tabular-nums">
                                অপরিশোধিত (নির্ধারিত ফি: ৳{resolvedResultFee}) — অনলাইনে ফি পরিশোধ করে SMS কনফার্মেশন নিন
                              </p>
                            )}
                          </div>
                          {!isPaid && resolvedResultFee > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowPayModal(true)}
                              className="px-3.5 py-2 rounded-xl bg-[#3668b8] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap hover:bg-[#2a5599]"
                            >
                              <i className="bi bi-credit-card-2-front-fill mr-1.5" aria-hidden="true"></i>
                              অনলাইন পেমেন্ট গেটওয়ে (৳{resolvedResultFee})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Automated SMS Notification Inbox */}
                  <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[var(--green-900)]">
                        স্বয়ংক্রিয় SMS নোটিফিকেশন ইনবক্স ({searchSmsList.length}টি)
                      </p>
                      <span className="text-[11px] text-[var(--muted)] tabular-nums">
                        নম্বর: {result.mobile}
                      </span>
                    </div>
                    {searchSmsList.length === 0 ? (
                      <p className="text-xs text-[var(--muted)]">
                        এই নম্বরে এখনো কোনো স্বয়ংক্রিয় SMS পাঠানো হয়নি।
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {searchSmsList.slice(0, 4).map((sms) => (
                          <SimulatedSmsCard
                            key={sms.id}
                            sms={sms}
                            compact
                            onInspect={(item) => setInspectSms(item)}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="action-stack">
                    <a
                      href={`/download?ref=${encodeURIComponent(result.ref)}&doc=app`}
                      className="btn-doc btn-doc-app"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/download?ref=${encodeURIComponent(result.ref)}&doc=app`);
                      }}
                    >
                      <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i> আবেদনপত্র ডাউনলোড করুন
                    </a>

                    {status === 'নির্বাচিত' && (
                      <a
                        href={`/download?ref=${encodeURIComponent(result.ref)}&doc=admit`}
                        className="btn-doc btn-doc-admit"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/download?ref=${encodeURIComponent(result.ref)}&doc=admit`);
                        }}
                      >
                        <i className="bi bi-person-vcard-fill" aria-hidden="true"></i> প্রবেশপত্র (Admit Card) ডাউনলোড করুন
                      </a>
                    )}
                  </div>
                </motion.div>
              )}
              </AnimatePresence>
            </section>
          </RevealSection>

          {/* Right column: Steps + Success Placements */}
          <RevealSection className="lg:col-span-5 space-y-5" delay={0.1}>
            <section className="card-box">
              <h3 className="card-heading">ভর্তির ধাপ</h3>
              <p className="card-sub">তিনটি ধাপে ভর্তি প্রক্রিয়া সম্পন্ন হয়</p>
              <ol className="steps">
                {[
                  {
                    no: '১',
                    title: 'অনলাইনে আবেদন করুন',
                    sub: 'ফর্ম পূরণ করে আবেদনপত্র ডাউনলোড করুন',
                  },
                  {
                    no: '২',
                    title: 'প্রিন্ট করে কাগজপত্র জমা দিন',
                    sub: 'একাডেমিক ভবনের নিচতলা, তথ্য কেন্দ্রে',
                  },
                  {
                    no: '৩',
                    title: 'প্রবেশপত্র ও চাকরি সেবা',
                    sub: 'নির্বাচিত হলে প্রবেশপত্র সংগ্রহ ও জব পোর্টালে আবেদন',
                  },
                ].map((step, idx) => (
                  <motion.li
                    key={step.no}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.38, delay: idx * 0.1, ease: EASE_SMOOTH }}
                    whileHover={{ x: 4 }}
                  >
                    <span className="step-no">{step.no}</span>
                    <div>
                      <b>{step.title}</b>
                      <span>{step.sub}</span>
                    </div>
                  </motion.li>
                ))}
              </ol>
            </section>
          </RevealSection>
        </div>

        {/* Featured Jobs Preview */}
        {settings.showJobsSection !== false && (
        <RevealSection>
        <section className="card-box">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="card-heading">অফিশিয়াল নিয়োগ বিজ্ঞপ্তি ও সাম্প্রতিক চাকরির সুযোগ</h3>
              <p className="card-sub mb-0">
                সরকারি/টিটিসি অফিশিয়াল সার্কুলার ও প্রশিক্ষণার্থীদের কর্মসংস্থান পোর্টাল
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/jobs?tab=circulars"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/jobs?tab=circulars');
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-bold border border-[#b6dfc7] bg-[#f4fbf7] text-[var(--green-900)] hover:bg-[var(--green-50)] transition-colors whitespace-nowrap shrink-0"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                অফিশিয়াল সার্কুলার ({featuredCirculars.length})
              </a>
              <a
                href="/jobs?tab=track"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/jobs?tab=track');
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-bold border border-[var(--line)] bg-[#fafbf9] text-[var(--ink)] hover:bg-[var(--paper)] transition-colors whitespace-nowrap shrink-0"
              >
                <i className="bi bi-file-earmark-check mr-1" aria-hidden="true"></i>
                আবেদন ও ডকুমেন্ট ট্র্যাক
              </a>
              <a
                href="/jobs?tab=employer"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/jobs?tab=employer');
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-bold border border-[var(--green-700)] text-[var(--green-900)] hover:bg-[var(--green-50)] transition-colors whitespace-nowrap shrink-0"
              >
                নিয়োগদাতা: চাকরি পোস্ট করুন
              </a>
              <a
                href="/jobs"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/jobs');
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-[var(--green-900)] text-white hover:bg-[var(--green-700)] transition-colors whitespace-nowrap shrink-0"
              >
                সকল চাকরি দেখুন
              </a>
            </div>
          </div>

          {featuredCirculars.length > 0 && (
            <div className="mb-4 space-y-2.5">
              {featuredCirculars.map((circ) => {
                const totalVac = circ.positions.reduce(
                  (sum, p) => sum + (Number(p.vacancies) || 1),
                  0
                );
                return (
                  <div
                    key={circ.id}
                    className="border border-[#b6dfc7] bg-[#f4fbf7] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 card-hover-lift"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-[11px] font-extrabold text-[var(--green-900)] tabular-nums">
                        অফিশিয়াল নিয়োগ বিজ্ঞপ্তি · স্মারক: {circ.memoNo} · শেষ তারিখ:{' '}
                        {circ.deadlineBn || circ.deadline}
                      </p>
                      <h4 className="font-extrabold text-sm sm:text-base text-[var(--ink)]">
                        {circ.title}
                      </h4>
                      <p className="text-xs text-[#2d3a34] tabular-nums">
                        {circ.issuingOffice} ({circ.officeAddress}) · {circ.positions.length}টি পদে{' '}
                        <strong>{totalVac}টি</strong> শূন্য পদ
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={`/jobs?circular=${encodeURIComponent(circ.id)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/jobs?circular=${encodeURIComponent(circ.id)}`);
                        }}
                        className="px-4 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors whitespace-nowrap"
                      >
                        বিজ্ঞপ্তি ও মূল PDF দেখুন →
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <StaggerGrid className="grid md:grid-cols-3 gap-4" stagger={0.07}>
            {featuredJobs.slice(0, 3).map((job) => (
              <StaggerItem key={job.id} className="h-full">
              <div
                className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] flex flex-col justify-between gap-3 h-full card-hover-lift"
              >
                <div>
                  <p className="text-xs text-[var(--muted)] font-semibold">
                    {job.category} · {job.jobType}
                  </p>
                  <h4 className="font-bold text-[15.5px] text-[var(--ink)] mt-1 leading-snug">
                    {job.title}
                  </h4>
                  <p className="text-xs font-semibold text-[var(--green-700)] mt-1">
                    {job.company}
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-2 tabular-nums">
                    বেতন: {job.salary} · পদ: {job.vacancies}টি
                  </p>
                </div>
                <a
                  href={`/jobs?job=${encodeURIComponent(job.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/jobs?job=${encodeURIComponent(job.id)}`);
                  }}
                  className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg text-xs font-bold bg-white border border-[var(--green-700)] text-[var(--green-900)] hover:bg-[var(--green-50)] transition-colors"
                >
                  বিস্তারিত ও আবেদন
                </a>
              </div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </section>
        </RevealSection>
        )}

        {/* Faculty & Staff Showcase (Synced from Admin) */}
        {settings.showFacultySection !== false && (
        <RevealSection id="facultySection">
        <section className="card-box space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[var(--ink)]">
                অভিজ্ঞ প্রশিক্ষক ও কর্মকর্তা পরিচিতি
              </h2>
              <p className="text-sm text-[var(--muted)] mt-0.5">
                {settings.instituteNameBn}-এর দক্ষ প্রশিক্ষকমণ্ডলী ও প্রশাসনিক কর্মকর্তাবৃন্দ
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/trainer"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/trainer');
                }}
                className="text-xs font-bold text-[var(--green-900)] hover:underline whitespace-nowrap shrink-0"
              >
                প্রশিক্ষক লগইন
              </a>
              <a
                href="/support?tab=faculty"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/support?tab=faculty');
                }}
                className="text-xs font-bold text-[var(--green-700)] hover:underline whitespace-nowrap shrink-0"
              >
                সম্পূর্ণ ডিরেক্টরি দেখুন →
              </a>
            </div>
          </div>

          {facultyDepartments.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {facultyDepartments.map((dept) => {
                const active = facultyDeptFilter === dept;
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setFacultyDeptFilter(dept)}
                    className={`relative z-10 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-white border-transparent'
                        : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-faculty-dept"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 bg-[var(--green-900)] rounded-lg -z-10"
                      />
                    )}
                    {dept}
                  </button>
                );
              })}
            </div>
          )}

          {visibleFaculty.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
              বর্তমানে কোনো প্রশিক্ষক বা কর্মকর্তা প্রদর্শনের জন্য যুক্ত নেই।
            </div>
          ) : (
            <motion.div layout className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <AnimatePresence mode="popLayout">
              {visibleFaculty.map((member) => {
                const initials = getSafeInitials(member.nameBn);
                const showPhoto = Boolean(member.photoData) && !brokenFacultyPhotoIds[member.id];
                return (
                  <motion.article
                    layout
                    key={member.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                    className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] flex flex-col justify-between gap-3 card-hover-lift group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        {showPhoto ? (
                          <img
                            src={member.photoData}
                            alt={member.nameBn}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenFacultyPhotoIds((prev) => ({
                                ...prev,
                                [member.id]: true,
                              }))
                            }
                            className="w-14 h-16 rounded-xl object-cover border border-[var(--line)] shrink-0 bg-white group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-14 h-16 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] font-extrabold text-base flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-extrabold text-[15px] text-[var(--ink)] leading-snug">
                            {member.nameBn}
                          </h3>
                          <p className="text-xs font-bold text-[var(--green-700)] mt-0.5">
                            {member.designation}
                          </p>
                          <p className="text-[11.5px] text-[var(--muted)] truncate">
                            {member.department}
                          </p>
                        </div>
                      </div>

                      {member.qualification && (
                        <p className="text-xs font-semibold text-[#2d3a34] leading-snug">
                          {member.qualification}
                        </p>
                      )}
                      {member.bio && (
                        <p className="text-xs text-[var(--muted)] leading-relaxed">
                          {member.bio}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[#eaeee9] flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[var(--muted)]">
                      <span>অবস্থা: {member.status}</span>
                      <a
                        href={`/support?tab=faculty&member=${encodeURIComponent(member.id)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/support?tab=faculty&member=${encodeURIComponent(member.id)}`);
                        }}
                        className="font-bold text-[var(--green-700)] hover:underline whitespace-nowrap"
                      >
                        বিস্তারিত →
                      </a>
                    </div>
                  </motion.article>
                );
              })}
              </AnimatePresence>
            </motion.div>
          )}
        </section>
        </RevealSection>
        )}

        {/* Upcoming Batches & Admission Exam Schedule */}
        {upcomingBatches.length > 0 && (
          <RevealSection>
          <section className="card-box space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="card-heading">চলমান ও আসন্ন ব্যাচ এবং ভর্তি পরীক্ষার সময়সূচী</h3>
                <p className="card-sub mb-0">
                  আবেদনের শেষ তারিখ, ভর্তি পরীক্ষার তারিখ ও পরীক্ষা কেন্দ্রের বিবরণ
                </p>
              </div>
            </div>
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f4f7f4] border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2.5 px-3">কোর্স ও ব্যাচ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">আবেদনের শেষ তারিখ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">ভর্তি পরীক্ষার তারিখ ও সময়</th>
                    <th className="py-2.5 px-3">পরীক্ষা কেন্দ্র</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">মোট আসন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec] bg-white">
                  {upcomingBatches.map((b) => {
                    return (
                      <tr key={b.id} className="hover:bg-[#fafbf9]">
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-[var(--ink)]">{b.courseName}</p>
                          <p className="text-[11px] text-[var(--muted)]">
                            {b.title} · {b.batchCode}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-bold tabular-nums text-[var(--green-900)] whitespace-nowrap">
                          {b.applicationDeadline}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                          {b.examDate} ({b.examTime})
                        </td>
                        <td className="py-2.5 px-3">{b.examVenue}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-bold text-[var(--ink)] mr-2">
                            {b.seats}টি
                          </span>
                          {b.status === 'ভর্তি খোলা' && (
                            <a
                              href={`/apply?course=${encodeURIComponent(b.courseId)}&batch=${encodeURIComponent(b.id)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(
                                  `/apply?course=${encodeURIComponent(b.courseId)}&batch=${encodeURIComponent(b.id)}`
                                );
                              }}
                              className="inline-flex px-2.5 py-1 rounded-lg bg-[var(--green-900)] text-white font-bold"
                            >
                              আবেদন
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          </RevealSection>
        )}

        {/* Notices */}
        {settings.showNoticesSection !== false && (
        <RevealSection>
        <section className="card-box space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="card-heading">জরুরি নির্দেশনা ও নোটিশ</h3>
              <p className="card-sub mb-0">আবেদন ও ভর্তি সংক্রান্ত প্রয়োজনীয় তথ্য</p>
            </div>
            <input
              type="text"
              className="form-control sm:w-64 py-1.5 text-xs"
              placeholder="নোটিশ খুঁজুন..."
              value={noticeSearch}
              onChange={(e) => setNoticeSearch(e.target.value)}
            />
          </div>
          {filteredNotices.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-4 text-center">কোনো নোটিশ পাওয়া যায়নি।</p>
          ) : (
            <AnimatePresence initial={false}>
              {filteredNotices.map((notice) => (
                <motion.div
                  layout
                  key={notice.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                  className="notice-item"
                >
                  <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                  <div>
                    <p>{notice.text}</p>
                    {notice.createdAt && (
                      <span className="text-[11px] text-[var(--muted)] tabular-nums">
                        প্রকাশিত: {notice.createdAt}
                      </span>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </section>
        </RevealSection>
        )}

        {/* Interactive Smart Portal Tools Hub */}
        {courses.length > 0 && (
          <PortalSmartToolsHub
            courses={courses}
            batches={batches}
            onNavigate={onNavigate}
          />
        )}

        {/* Comprehensive FAQ Accordion */}
        {settings.showFaqSection !== false && (
          <FaqSection courses={courses} onNavigate={onNavigate} />
        )}

        <SupportFooter onNavigate={onNavigate} />
      </main>

      {modalTranscript && (
        <CourseResultTranscriptModal
          record={modalTranscript}
          settings={settings}
          onClose={() => setModalTranscript(null)}
        />
      )}

      <AnimatePresence>
      {modalNotice && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.26, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden print:border-0 print:max-h-none"
          >
            <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--line)] bg-[#f8faf8]">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                  অফিশিয়াল ভর্তি ফলাফল বিজ্ঞপ্তি ({modalNotice.courseTitle})
                </h3>
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  স্মারক নংঃ {modalNotice.memoNo} · তারিখঃ {modalNotice.noticeDateBn}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingNoticePdf}
                  onClick={() => void handleDownloadModalNoticePdf()}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[var(--green-900)] text-white border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {downloadingNoticePdf ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold border border-[var(--line)] bg-white text-[var(--ink)] cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট
                </button>
                <button
                  type="button"
                  aria-label="বন্ধ করুন"
                  onClick={() => setModalNotice(null)}
                  className="w-8 h-8 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
                >
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto bg-[#f5f6f2] print:p-0 print:bg-white">
              <div className="sheet-preview-scroll">
                <OfficialResultNoticeSheet
                  ref={modalNoticeRef}
                  notice={modalNotice}
                  settings={settings}
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {showPayModal && result && (
        <PaymentSimulationModal
          refNo={result.ref}
          applicantName={result.nameBn}
          courseName={result.courseName}
          mobile={result.mobile}
          instituteName={settings.instituteNameBn}
          govtSealUrl={settings.govtSealUrl}
          defaultAmount={
            searchSuggestedFee ??
            resolveEntityFee(
              batches.find(
                (b) =>
                  b.id === result.batchId ||
                  (b.title === result.batch && b.courseId === result.courseId)
              ),
              courses.find((c) => c.id === result.courseId)
            )
          }
          onClose={() => setShowPayModal(false)}
          onSuccess={({ payment, sms, application }) => {
            setSearchPayments((prev) => [payment, ...prev]);
            if (sms) {
              setSearchSmsList((prev) => [sms, ...prev]);
            }
            if (application) {
              setResult((prev) => (prev ? { ...prev, ...application } : prev));
            }
          }}
        />
      )}

      {inspectSms && (
        <SimulatedSmsModal sms={inspectSms} onClose={() => setInspectSms(null)} />
      )}
    </>
  );
}
