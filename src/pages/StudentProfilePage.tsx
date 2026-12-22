import { useEffect, useState } from 'react';
import { sanitizeDigitsInput, sanitizePhoneInput } from '../utils/bengaliText';
import {
  DEFAULT_FALLBACK_SHIFTS,
  formatFeeLabelBn,
  normalizeShiftsList,
  resolveEntityFee,
  resolveEntityShifts,
} from '../utils/batchConfig';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { InternalMailClient } from '../components/InternalMailClient';
import { JobDocumentUploader } from '../components/JobDocumentUploader';
import {
  AmbientGlowBackdrop,
  AnimatedNumber,
  AnimatedProgressRing,
  EASE_SMOOTH,
  StaggerGrid,
  StaggerItem,
  TabSlideContent,
} from '../components/MotionPrimitives';
import { StudentDashboardHub } from '../components/StudentDashboardHub';
import { PaymentSimulationModal } from '../components/PaymentSimulationModal';
import { PortalHeader } from '../components/PortalHeader';
import { PushNotificationBanner } from '../components/PushNotificationBanner';
import { SignatureInput } from '../components/SignatureInput';
import { SupportFooter } from '../components/SupportFooter';
import {
  ALL_DISTRICTS,
  BD_DIVISIONS,
  getDistrictEn,
  getDistrictsByDivision,
  getUpazilaEn,
  getUpazilasByDistrict,
} from '../data/bdLocations';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { useStudentSession } from '../hooks/useStudentSession';
import type {
  AdmissionBatch,
  CourseItem,
  JobEducationInfo,
  JobExperienceItem,
  JobPosting,
  PortalSummaryResponse,
  StudentProfile,
} from '../types';

interface StudentProfilePageProps {
  currentPath: string;
  initialTab?: 'apply' | 'personal' | 'address' | 'education' | 'documents' | 'history' | 'mail';
  onNavigate: (path: string) => void;
}

type ProfileSectionTab =
  | 'dashboard'
  | 'apply'
  | 'personal'
  | 'address'
  | 'education'
  | 'documents'
  | 'history'
  | 'mail';

const PLACEHOLDER_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 96"><rect width="80" height="96" fill="#eef1ec"/><circle cx="40" cy="36" r="15" fill="#c3cec5"/><path d="M10 96c2-24 15-32 30-32s28 8 30 32z" fill="#c3cec5"/></svg>'
  );

const EMPTY_EDU: JobEducationInfo = {
  examination: '',
  boardOrUniversity: '',
  rollOrSubject: '',
  result: '',
  resultValue: '',
  groupOrDuration: '',
  passingYear: '',
};

function computeAge(dobStr: string): number | null {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

export function StudentProfilePage({
  currentPath,
  initialTab,
  onNavigate,
}: StudentProfilePageProps) {
  const settings = useSiteSettings();
  const session = useStudentSession();

  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authMobile, setAuthMobile] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authNameBn, setAuthNameBn] = useState('');
  const [authNameEn, setAuthNameEn] = useState('');
  const [authImportRef, setAuthImportRef] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetMobile, setResetMobile] = useState('');
  const [resetVerify, setResetVerify] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<ProfileSectionTab>(initialTab || 'apply');
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [draft, setDraft] = useState<StudentProfile | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [importRollInput, setImportRollInput] = useState('');

  // Catalog data for direct apply from profile
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batches, setBatches] = useState<AdmissionBatch[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedShift, setSelectedShift] = useState('');
  const [courseDeclAccepted, setCourseDeclAccepted] = useState(false);
  const [applyingCourse, setApplyingCourse] = useState(false);

  const [jobSearch, setJobSearch] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const [jobApplyNotes, setJobApplyNotes] = useState('');
  const [jobDeclAccepted, setJobDeclAccepted] = useState(false);
  const [applyingJob, setApplyingJob] = useState(false);

  // Payment trigger from profile activity list
  const [payModalData, setPayModalData] = useState<{
    refNo: string;
    nameBn: string;
    mobile: string;
    courseName: string;
    courseId?: string;
    amount: number;
  } | null>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (session.profile) {
      setDraft({ ...session.profile });
    } else {
      setDraft(null);
    }
  }, [session.profile]);

  useEffect(() => {
    if (!session.token) {
      setMailUnreadCount(0);
      return;
    }
    let cancelled = false;
    const fetchMailCount = () => {
      fetch('/api/mail/summary', {
        headers: { Authorization: `Bearer ${session.token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json: { counts?: { unreadInbox?: number } } | null) => {
          if (!cancelled && json?.counts && typeof json.counts.unreadInbox === 'number') {
            setMailUnreadCount(json.counts.unreadInbox);
          }
        })
        .catch(() => {});
    };
    fetchMailCount();
    const timer = window.setInterval(fetchMailCount, 15000);
    window.addEventListener('focus', fetchMailCount);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', fetchMailCount);
    };
  }, [session.token]);

  useEffect(() => {
    Promise.all([
      fetch('/api/portal-summary').then((r) => r.json()) as Promise<PortalSummaryResponse>,
      fetch('/api/jobs').then((r) => r.json()) as Promise<{ jobs?: JobPosting[] }>,
    ])
      .then(([summary, jobRes]) => {
        const activeCourses = (summary.courses || []).filter((c) => c.active);
        setCourses(activeCourses);
        setBatches(summary.batches || []);
        if (activeCourses.length > 0 && !selectedCourseId) {
          const firstCourse = activeCourses[0];
          setSelectedCourseId(firstCourse.id);
          const openBatch = (summary.batches || []).find(
            (b) => b.courseId === firstCourse.id && b.status === 'ভর্তি খোলা'
          );
          if (openBatch) setSelectedBatchId(openBatch.id);
          if (firstCourse.shifts[0]) setSelectedShift(firstCourse.shifts[0]);
        }
        const activeJobs = (jobRes.jobs || []).filter((j) => j.active);
        setJobs(activeJobs);
        if (activeJobs.length > 0 && !selectedJobId) {
          setSelectedJobId(activeJobs[0].id);
        }
      })
      .catch(() => {});
  }, []);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const cleanMobile = authMobile.replace(/[^0-9]/g, '');
    if (cleanMobile.length !== 11 || !cleanMobile.startsWith('01')) {
      void Swal.fire({
        icon: 'warning',
        title: 'সঠিক মোবাইল নম্বর দিন',
        text: '১১ ডিজিটের সঠিক মোবাইল নম্বর (01XXXXXXXXX) দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (authPassword.length < 6) {
      void Swal.fire({
        icon: 'warning',
        title: 'পাসওয়ার্ড সংক্ষিপ্ত',
        text: 'ন্যূনতম ৬ অক্ষরের পাসওয়ার্ড/পিন দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (!authNameBn.trim() && !authImportRef.trim()) {
      void Swal.fire({
        icon: 'warning',
        title: 'নাম প্রয়োজন',
        text: 'আপনার বাংলা নাম লিখুন অথবা পূর্বের আবেদনের রোল নম্বর দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setAuthSubmitting(true);
    const res = await session.register({
      mobile: cleanMobile,
      password: authPassword,
      nameBn: authNameBn.trim(),
      nameEn: authNameEn.trim(),
      importRef: authImportRef.trim() || undefined,
    });
    setAuthSubmitting(false);

    if (res.status === 'success') {
      setAuthPassword('');
      void Swal.fire({
        icon: 'success',
        title: 'স্টুডেন্ট প্রোফাইল তৈরি সম্পন্ন',
        text: 'এখন আপনার বিস্তারিত তথ্য, ছবি-স্বাক্ষর ও ডকুমেন্ট সংরক্ষণ করে প্রোফাইল থেকেই আবেদন করতে পারবেন।',
        confirmButtonColor: '#0c3b2e',
      });
    } else if (res.status === 'duplicate') {
      void Swal.fire({
        icon: 'info',
        title: 'প্রোফাইল ইতিমধ্যে আছে',
        text: res.message,
        confirmButtonColor: '#0c3b2e',
      });
      setAuthMode('login');
    } else {
      void Swal.fire({
        icon: 'error',
        title: 'প্রোফাইল তৈরি ব্যর্থ',
        text: res.message,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const cleanMobile = authMobile.replace(/[^0-9]/g, '');
    if (cleanMobile.length !== 11 || !authPassword) {
      void Swal.fire({
        icon: 'warning',
        title: 'তথ্য দিন',
        text: 'মোবাইল নম্বর এবং পাসওয়ার্ড দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setAuthSubmitting(true);
    const res = await session.login(cleanMobile, authPassword);
    setAuthSubmitting(false);

    if (res.status === 'success') {
      setAuthPassword('');
    } else {
      void Swal.fire({
        icon: 'error',
        title: 'লগইন ব্যর্থ',
        text: res.message || 'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleSaveDraft(extraUpdates?: Partial<StudentProfile> & { importRef?: string }) {
    if (!draft) return;
    setSavingProfile(true);
    const payload = extraUpdates ? { ...draft, ...extraUpdates } : draft;
    const res = await session.saveProfile(payload);
    setSavingProfile(false);
    if (res.status === 'success') {
      void Swal.fire({
        icon: 'success',
        title: 'প্রোফাইল তথ্য সংরক্ষিত হয়েছে',
        text: 'ভর্তি ও চাকরির আবেদনে এখন এই তথ্যগুলো সরাসরি ব্যবহৃত হবে।',
        timer: 1800,
        showConfirmButton: false,
      });
    } else {
      void Swal.fire({
        icon: 'error',
        title: 'সংরক্ষণ ব্যর্থ',
        text: res.message || 'তথ্য সংরক্ষণ করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleImportFromRoll() {
    const cleanRef = importRollInput.trim().toUpperCase();
    if (!cleanRef || !draft) return;
    setSavingProfile(true);
    const lookupRes = await fetch(
      `/api/roll-lookup?ref=${encodeURIComponent(cleanRef)}&mobile=${encodeURIComponent(draft.mobile)}`
    )
      .then((r) => r.json())
      .catch(() => ({ status: 'error' }));

    if (lookupRes.status !== 'success' || !lookupRes.data) {
      setSavingProfile(false);
      void Swal.fire({
        icon: 'warning',
        title: 'রোল ও মোবাইল মেলেনি',
        text: 'আপনার প্রোফাইলের মোবাইল নম্বরের সাথে মিল থাকা রোল নম্বর দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    const d = lookupRes.data as Record<string, unknown>;
    const updates: Partial<StudentProfile> & { importRef?: string } = {
      importRef: cleanRef,
      linkedRoll: cleanRef,
      nameBn: String(d.nameBn || draft.nameBn),
      nameEn: String(d.nameEn || draft.nameEn),
      fatherNameBn: String(d.fnameBn || draft.fatherNameBn),
      fatherNameEn: String(d.fnameEn || draft.fatherNameEn),
      motherNameBn: String(d.mnameBn || draft.motherNameBn),
      motherNameEn: String(d.mnameEn || draft.motherNameEn),
      dob: String(d.dob || draft.dob),
      nid: String(d.nid || draft.nid),
      maritalStatus: String(d.maritalStatus || draft.maritalStatus),
      religion: String(d.religion || draft.religion),
      nationality: String(d.nationality || draft.nationality),
      email: String(d.email || draft.email || ''),
      district: String(d.district || draft.district),
      upazila: String(d.upazila || draft.upazila),
      postOffice: String(d.postOffice || draft.postOffice),
      area: String(d.area || draft.area),
      sameAsPresent: typeof d.sameAsPresent === 'boolean' ? d.sameAsPresent : draft.sameAsPresent,
      permanentDistrictBn: String(d.permanentDistrictBn || draft.permanentDistrictBn || ''),
      permanentUpazilaBn: String(d.permanentUpazilaBn || draft.permanentUpazilaBn || ''),
      permanentPostBn: String(d.permanentPostBn || draft.permanentPostBn || ''),
      permanentVillageBn: String(d.permanentVillageBn || draft.permanentVillageBn || ''),
      photoData: typeof d.photoData === 'string' ? d.photoData : draft.photoData,
      signatureData: typeof d.signatureData === 'string' ? d.signatureData : draft.signatureData,
    };

    const res = await session.saveProfile(updates);
    setSavingProfile(false);
    if (res.status === 'success') {
      setImportRollInput('');
      void Swal.fire({
        icon: 'success',
        title: `রোল ${cleanRef} থেকে তথ্য যুক্ত হয়েছে`,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  function handleFileUploadToProfile(
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'photoData' | 'nidDocData' | 'certDocData',
    nameField?: 'nidDocName' | 'certDocName',
    allowPdf = false
  ) {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    const okType = allowPdf
      ? /^image\/(png|jpeg|jpg|webp)$|^application\/pdf$/.test(file.type)
      : /^image\/(png|jpeg|jpg|webp)$/.test(file.type);
    if (!okType) {
      void Swal.fire({
        icon: 'warning',
        title: 'অসমর্থিত ফাইল ফরম্যাট',
        text: allowPdf ? 'JPG, PNG, WEBP বা PDF ফাইল দিন।' : 'শুধুমাত্র JPG, PNG বা WEBP ছবি দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'সর্বোচ্চ ২ মেগাবাইটের ফাইল আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              [field]: dataUrl,
              ...(nameField ? { [nameField]: file.name } : {}),
            }
          : prev
      );
    };
    reader.readAsDataURL(file);
  }

  function handleCourseChange(nextId: string) {
    setSelectedCourseId(nextId);
    const matchingBatches = batches.filter((b) => b.courseId === nextId);
    const open = matchingBatches.find((b) => b.status === 'ভর্তি খোলা') || matchingBatches[0];
    setSelectedBatchId(open ? open.id : '');
    const course = courses.find((c) => c.id === nextId);
    const shiftsForSelection = resolveEntityShifts(open, course);
    setSelectedShift(shiftsForSelection[0] || '');
  }

  async function handleDirectCourseApply(e: React.FormEvent) {
    e.preventDefault();
    if (!courseDeclAccepted) {
      void Swal.fire({
        icon: 'warning',
        title: 'সম্মতি প্রয়োজন',
        text: 'অঙ্গীকারনামার ঘরে টিক চিহ্ন দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setApplyingCourse(true);
    const res = await session.applyCourseFromProfile({
      courseId: selectedCourseId,
      batchId: selectedBatchId || undefined,
      shift: selectedShift || undefined,
      declarationAccepted: courseDeclAccepted,
    });
    setApplyingCourse(false);

    if (res.status === 'success' && res.refNo) {
      setCourseDeclAccepted(false);
      await Swal.fire({
        icon: 'success',
        title: `ভর্তি আবেদন সফল! রোল: ${res.refNo}`,
        text: 'আপনার প্রোফাইলের তথ্য ও ডকুমেন্টসহ আবেদন জমা হয়েছে। এখন ফরম বা প্রবেশপত্র ডাউনলোড করতে পারবেন।',
        confirmButtonColor: '#0c3b2e',
      });
      setActiveTab('history');
    } else {
      void Swal.fire({
        icon: res.status === 'duplicate' ? 'info' : 'warning',
        title: res.status === 'duplicate' ? 'ডুপ্লিকেট আবেদন' : 'আবেদন সম্পন্ন হয়নি',
        text: res.message,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleDirectJobApply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedJobId) return;
    if (!jobDeclAccepted) {
      void Swal.fire({
        icon: 'warning',
        title: 'সম্মতি প্রয়োজন',
        text: 'চাকরির আবেদনের ঘোষণাপত্রে টিক চিহ্ন দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setApplyingJob(true);
    const res = await session.applyJobFromProfile({
      jobId: selectedJobId,
      notes: jobApplyNotes.trim(),
      declarationAccepted: jobDeclAccepted,
    });
    setApplyingJob(false);

    if (res.status === 'success' && res.application) {
      setJobDeclAccepted(false);
      setJobApplyNotes('');
      await Swal.fire({
        icon: 'success',
        title: 'চাকরির আবেদন সফল!',
        text: `আবেদন আইডি: ${res.application.id} · ট্র্যাকিং পিন: ${res.application.trackingPin || '—'}`,
        confirmButtonColor: '#0c3b2e',
      });
      setActiveTab('history');
    } else {
      void Swal.fire({
        icon: res.status === 'duplicate' ? 'info' : 'warning',
        title: res.status === 'duplicate' ? 'ইতিমধ্যে আবেদন করা হয়েছে' : 'আবেদন ব্যর্থ',
        text: res.message,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  const activeCourse = courses.find((c) => c.id === selectedCourseId);
  const courseBatches = batches.filter((b) => b.courseId === selectedCourseId);
  const selectedBatch =
    courseBatches.find((b) => b.id === selectedBatchId) ||
    courseBatches.find((b) => b.status === 'ভর্তি খোলা') ||
    courseBatches[0];
  const todayISO = getTodayDateISO();
  const isBatchClosed = Boolean(
    selectedBatch &&
      (selectedBatch.status !== 'ভর্তি খোলা' ||
        (selectedBatch.applicationDeadline && todayISO > selectedBatch.applicationDeadline) ||
        (selectedBatch.applicationStart && todayISO < selectedBatch.applicationStart))
  );
  const profileAge = draft?.dob ? computeAge(draft.dob) : null;
  const ageOk =
    profileAge !== null &&
    activeCourse &&
    profileAge >= activeCourse.minAge &&
    profileAge <= activeCourse.maxAge;

  const filteredJobs = jobs.filter((j) => {
    const q = jobSearch.trim().toLowerCase();
    if (!q) return true;
    return `${j.title} ${j.company} ${j.requiredCourse} ${j.location}`.toLowerCase().includes(q);
  });
  const selectedJob = jobs.find((j) => j.id === selectedJobId) || filteredJobs[0];

  const presentDistricts = getDistrictsByDivision(draft?.division || '');
  const presentUpazilas = getUpazilasByDistrict(draft?.district || '');
  const permDistricts = getDistrictsByDivision(draft?.permanentDivisionBn || '');
  const permUpazilas = getUpazilasByDistrict(draft?.permanentDistrictBn || '');

  return (
    <>
      <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />

      <main className="portal-container space-y-6">
        {!session.isLoggedIn || !draft ? (
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_SMOOTH }}
            className="grid lg:grid-cols-12 gap-6 items-stretch"
          >
            {/* Info Column */}
            <div className="lg:col-span-6 relative overflow-hidden bg-[linear-gradient(135deg,#073b2d_0%,#0f766e_48%,#0369a1_100%)] animate-gradient-bg text-white rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-7 shadow-[0_18px_42px_rgba(7,59,45,0.22)]">
              <AmbientGlowBackdrop variant="ocean" />
              <div className="relative z-10 space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#fde68a] tracking-wide">
                  <i className="bi bi-mortarboard-fill text-base" aria-hidden="true"></i>
                  <span>{settings.instituteNameBn} · ডিজিটাল শিক্ষার্থী পোর্টাল</span>
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold leading-[1.28] text-white [text-wrap:balance]">
                  একটি স্টুডেন্ট প্রোফাইল থেকেই ভর্তি ও চাকরির সকল আবেদন করুন
                </h1>
                <p className="text-sm text-[#e0f5ee] leading-relaxed">
                  আপনার ব্যক্তিগত তথ্য, বর্তমান ও স্থায়ী ঠিকানা, শিক্ষাগত সনদ, পাসপোর্ট ছবি, স্বাক্ষর এবং ডকুমেন্ট একবার সংরক্ষণ করুন। এরপর প্রোফাইল থেকেই যেকোনো শর্ট কোর্স বা চাকরিতে এক ক্লিকে আবেদন করতে পারবেন।
                </p>

                <StaggerGrid className="grid sm:grid-cols-2 gap-3 pt-2" stagger={0.08}>
                  <StaggerItem className="bg-white/10 backdrop-blur-sm border border-white/18 rounded-2xl p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-emerald-400/25 text-emerald-200 grid place-items-center shrink-0">
                      <i className="bi bi-person-lines-fill text-base" aria-hidden="true"></i>
                    </span>
                    <span className="text-xs leading-relaxed text-white/95">
                      ব্যক্তিগত, পারিবারিক ও শিক্ষাগত তথ্য (SSC–Masters) এক জায়গায় সংরক্ষণ
                    </span>
                  </StaggerItem>
                  <StaggerItem className="bg-white/10 backdrop-blur-sm border border-white/18 rounded-2xl p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-amber-400/25 text-amber-200 grid place-items-center shrink-0">
                      <i className="bi bi-folder-check text-base" aria-hidden="true"></i>
                    </span>
                    <span className="text-xs leading-relaxed text-white/95">
                      ছবি, স্বাক্ষর, NID, সনদ ও সিভি ডকুমেন্ট ভল্টে সুরক্ষিত রাখা
                    </span>
                  </StaggerItem>
                  <StaggerItem className="bg-white/10 backdrop-blur-sm border border-white/18 rounded-2xl p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-sky-400/25 text-sky-200 grid place-items-center shrink-0">
                      <i className="bi bi-lightning-charge-fill text-base" aria-hidden="true"></i>
                    </span>
                    <span className="text-xs leading-relaxed text-white/95">
                      আগের ভর্তি রোল নম্বর দিয়েই পুরোনো তথ্য প্রোফাইলে অটো ইমপোর্ট
                    </span>
                  </StaggerItem>
                  <StaggerItem className="bg-white/10 backdrop-blur-sm border border-white/18 rounded-2xl p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-rose-400/25 text-rose-200 grid place-items-center shrink-0">
                      <i className="bi bi-patch-check-fill text-base" aria-hidden="true"></i>
                    </span>
                    <span className="text-xs leading-relaxed text-white/95">
                      এক ক্লিকে ভর্তি, চাকরির আবেদন, প্রবেশপত্র ও ফলাফল ট্র্যাকিং
                    </span>
                  </StaggerItem>
                </StaggerGrid>
              </div>

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#ccebe2] border-t border-white/20 pt-4">
                <span>
                  <i className="bi bi-headset mr-1.5 text-[#fde68a]" aria-hidden="true"></i>
                  সহায়তা: <strong className="text-white tabular-nums">{settings.supportPhone}</strong>
                </span>
                <span>{settings.officeHours}</span>
              </div>
            </div>

            {/* Auth Column */}
            <div className="lg:col-span-6 bg-white border border-[var(--line)] rounded-3xl overflow-hidden flex flex-col justify-between shadow-[0_14px_34px_rgba(11,67,52,0.08)]">
              <div className="rainbow-divider" aria-hidden="true" />
              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div className="space-y-5">
                <div className="grid grid-cols-2 p-1.5 bg-[#edf4f1] rounded-2xl gap-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`relative z-10 py-2.5 px-3 rounded-xl text-sm font-extrabold border-0 cursor-pointer transition-colors whitespace-nowrap ${
                      authMode === 'register'
                        ? 'text-white'
                        : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {authMode === 'register' && (
                      <motion.span
                        layoutId="stu-auth-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        className="absolute inset-0 rounded-xl bg-[linear-gradient(135deg,#0b4334,#0f766e,#0284c7)] shadow-md -z-10"
                      />
                    )}
                    <i className="bi bi-person-plus-fill mr-1.5" aria-hidden="true"></i>
                    নতুন প্রোফাইল তৈরি
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`relative z-10 py-2.5 px-3 rounded-xl text-sm font-extrabold border-0 cursor-pointer transition-colors whitespace-nowrap ${
                      authMode === 'login'
                        ? 'text-white'
                        : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {authMode === 'login' && (
                      <motion.span
                        layoutId="stu-auth-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        className="absolute inset-0 rounded-xl bg-[linear-gradient(135deg,#0b4334,#0f766e,#0284c7)] shadow-md -z-10"
                      />
                    )}
                    <i className="bi bi-box-arrow-in-right mr-1.5" aria-hidden="true"></i>
                    প্রোফাইল লগইন
                  </button>
                </div>

                <AnimatePresence mode="wait">
                  {authMode === 'register' ? (
                    <motion.form
                      key="stu-reg-form"
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 12 }}
                      transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                      className="space-y-3.5"
                      onSubmit={(e) => void handleRegister(e)}
                    >
                    <div>
                      <h2 className="text-lg font-extrabold text-[var(--green-900)]">
                        স্টুডেন্ট অ্যাকাউন্ট খুলুন
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        মোবাইল নম্বর এবং পাসওয়ার্ড দিয়ে প্রোফাইল তৈরি করুন। পরবর্তীতে যেকোনো সময় লগইন করতে পারবেন।
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="field-group">
                        <label htmlFor="stuRegNameBn">
                          পূর্ণ নাম (বাংলায়) <span className="req">*</span>
                        </label>
                        <input
                          id="stuRegNameBn"
                          type="text"
                          className="form-control"
                          placeholder="যেমন: তারেকুল ইসলাম"
                          value={authNameBn}
                          onChange={(e) => setAuthNameBn(e.target.value)}
                          required={!authImportRef.trim()}
                        />
                      </div>
                      <div className="field-group">
                        <label htmlFor="stuRegNameEn">পূর্ণ নাম (ইংরেজিতে)</label>
                        <input
                          id="stuRegNameEn"
                          type="text"
                          className="form-control"
                          placeholder="TAREKUL ISLAM"
                          value={authNameEn}
                          onChange={(e) => setAuthNameEn(e.target.value.toUpperCase())}
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="field-group">
                        <label htmlFor="stuRegMobile">
                          মোবাইল নম্বর (১১ ডিজিট) <span className="req">*</span>
                        </label>
                        <input
                          id="stuRegMobile"
                          type="tel"
                          inputMode="tel"
                          maxLength={16}
                          className="form-control tabular-nums"
                          placeholder="01XXXXXXXXX"
                          value={authMobile}
                          onChange={(e) => setAuthMobile(sanitizePhoneInput(e.target.value))}
                          required
                        />
                      </div>
                      <div className="field-group">
                        <label htmlFor="stuRegPass">
                          পাসওয়ার্ড / পিন (ন্যূনতম ৬ অক্ষর) <span className="req">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="stuRegPass"
                            type={showAuthPassword ? 'text' : 'password'}
                            minLength={6}
                            className="form-control pr-10"
                            placeholder="******"
                            value={authPassword}
                            onChange={(e) => setAuthPassword(e.target.value)}
                            required
                          />
                          <button
                            type="button"
                            aria-label={showAuthPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                            onClick={() => setShowAuthPassword((p) => !p)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)] bg-transparent border-0 cursor-pointer p-1"
                          >
                            <i className={`bi ${showAuthPassword ? 'bi-eye-slash-fill' : 'bi-eye-fill'}`} aria-hidden="true"></i>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="field-group">
                      <label htmlFor="stuRegImportRoll">
                        পূর্বের ভর্তি রোল (ঐচ্ছিক — থাকলে আগের তথ্য অটো আসবে)
                      </label>
                      <input
                        id="stuRegImportRoll"
                        type="text"
                        className="form-control tabular-nums"
                        placeholder="যেমন: DBP-101 (আগে আবেদন না করলে খালি রাখুন)"
                        value={authImportRef}
                        onChange={(e) => setAuthImportRef(e.target.value.toUpperCase())}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="w-full py-3 px-4 rounded-xl btn-vibrant-emerald font-extrabold text-sm cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <i className="bi bi-rocket-takeoff-fill" aria-hidden="true"></i>
                      <span>{authSubmitting ? 'প্রোফাইল তৈরি হচ্ছে...' : 'প্রোফাইল তৈরি করুন ও প্রবেশ করুন'}</span>
                    </button>
                  </motion.form>
                ) : (
                  <motion.form
                    key="stu-login-form"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                    className="space-y-4"
                    onSubmit={(e) => void handleLogin(e)}
                  >
                    <div>
                      <h2 className="text-lg font-extrabold text-[var(--green-900)]">
                        আপনার স্টুডেন্ট প্রোফাইলে লগইন করুন
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        প্রোফাইল তৈরি করার সময় দেওয়া মোবাইল নম্বর ও পাসওয়ার্ড দিন।
                      </p>
                    </div>

                    <div className="field-group">
                      <label htmlFor="stuLoginMobile">
                        নিবন্ধিত মোবাইল নম্বর <span className="req">*</span>
                      </label>
                      <input
                        id="stuLoginMobile"
                        type="tel"
                        inputMode="tel"
                        maxLength={16}
                        className="form-control tabular-nums"
                        placeholder="01XXXXXXXXX"
                        value={authMobile}
                        onChange={(e) => setAuthMobile(sanitizePhoneInput(e.target.value))}
                        required
                      />
                    </div>

                    <div className="field-group">
                      <label htmlFor="stuLoginPass">
                        পাসওয়ার্ড / পিন <span className="req">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="stuLoginPass"
                          type={showAuthPassword ? 'text' : 'password'}
                          className="form-control pr-10"
                          placeholder="আপনার পাসওয়ার্ড"
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          aria-label={showAuthPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                          onClick={() => setShowAuthPassword((p) => !p)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)] bg-transparent border-0 cursor-pointer p-1"
                        >
                          <i className={`bi ${showAuthPassword ? 'bi-eye-slash-fill' : 'bi-eye-fill'}`} aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setResetMobile(authMobile);
                          setResetOpen((prev) => !prev);
                        }}
                        className="text-xs font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer p-0"
                      >
                        পাসওয়ার্ড ভুলে গেছেন?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="w-full py-3 px-4 rounded-xl btn-vibrant-blue font-extrabold text-sm cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <i className="bi bi-box-arrow-in-right" aria-hidden="true"></i>
                      <span>{authSubmitting ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}</span>
                    </button>

                    {resetOpen && (
                      <div className="p-4 rounded-xl bg-[#f4fbf7] border border-[#b6dfc7] space-y-3 mt-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                              পাসওয়ার্ড রিসেট করুন
                            </h3>
                            <p className="text-[11px] text-[var(--muted)] mt-0.5">
                              নিবন্ধিত মোবাইল নম্বর এবং আপনার পূর্বের ভর্তি রোল / NID-এর শেষ ৪ ডিজিট / জন্ম সাল দিয়ে নতুন পাসওয়ার্ড সেট করুন।
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="বন্ধ করুন"
                            onClick={() => setResetOpen(false)}
                            className="bg-transparent border-0 text-[var(--muted)] cursor-pointer p-1"
                          >
                            <i className="bi bi-x-lg text-xs" aria-hidden="true"></i>
                          </button>
                        </div>
                        <div className="field-group">
                          <label htmlFor="stuResetMobile">নিবন্ধিত মোবাইল নম্বর</label>
                          <input
                            id="stuResetMobile"
                            type="tel"
                            inputMode="tel"
                            maxLength={16}
                            className="form-control tabular-nums"
                            placeholder="01XXXXXXXXX"
                            value={resetMobile}
                            onChange={(e) => setResetMobile(sanitizePhoneInput(e.target.value))}
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor="stuResetVerify">
                            যাচাই তথ্য (পূর্বের রোল / NID শেষ ৪ ডিজিট / জন্ম সাল)
                          </label>
                          <input
                            id="stuResetVerify"
                            type="text"
                            className="form-control"
                            placeholder="যেমন: DBP-101 অথবা 4567 অথবা 2003"
                            value={resetVerify}
                            onChange={(e) => setResetVerify(e.target.value)}
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor="stuResetPass">নতুন পাসওয়ার্ড (ন্যূনতম ৬ অক্ষর)</label>
                          <input
                            id="stuResetPass"
                            type="password"
                            className="form-control"
                            placeholder="নতুন পাসওয়ার্ড লিখুন"
                            value={resetNewPass}
                            onChange={(e) => setResetNewPass(e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={resetSubmitting}
                          onClick={async () => {
                            if (resetMobile.length !== 11 || !resetVerify.trim() || resetNewPass.trim().length < 6) {
                              void Swal.fire({
                                icon: 'warning',
                                title: 'তথ্য অসম্পূর্ণ',
                                text: '১১ ডিজিটের মোবাইল নম্বর, যাচাই তথ্য এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।',
                                confirmButtonColor: '#0c3b2e',
                              });
                              return;
                            }
                            setResetSubmitting(true);
                            try {
                              const res = await fetch('/api/student/reset-password', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  mobile: resetMobile,
                                  verification: resetVerify.trim(),
                                  newPassword: resetNewPass.trim(),
                                }),
                              });
                              const json = (await res.json()) as { status?: string; message?: string };
                              if (res.ok && json.status === 'success') {
                                setAuthMobile(resetMobile);
                                setAuthPassword('');
                                setResetOpen(false);
                                setResetVerify('');
                                setResetNewPass('');
                                void Swal.fire({
                                  icon: 'success',
                                  title: 'পাসওয়ার্ড পরিবর্তন হয়েছে',
                                  text: json.message || 'এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
                                  confirmButtonColor: '#0c3b2e',
                                });
                              } else {
                                void Swal.fire({
                                  icon: 'error',
                                  title: 'যাচাই ব্যর্থ',
                                  text: json.message || 'প্রদত্ত তথ্য মেলেনি।',
                                  confirmButtonColor: '#0c3b2e',
                                });
                              }
                            } catch {
                              void Swal.fire({
                                icon: 'error',
                                title: 'সংযোগ ত্রুটি',
                                text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।',
                                confirmButtonColor: '#0c3b2e',
                              });
                            } finally {
                              setResetSubmitting(false);
                            }
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
                        >
                          {resetSubmitting ? 'যাচাই ও পরিবর্তন হচ্ছে...' : 'পাসওয়ার্ড রিসেট সম্পন্ন করুন'}
                        </button>
                      </div>
                    )}
                  </motion.form>
                )}
                </AnimatePresence>
              </div>

              <p className="text-[11px] text-[var(--muted)] mt-5 pt-4 border-t border-[var(--line)]">
                অথবা প্রোফাইল ছাড়াই সরাসরি ফরম পূরণ করতে চাইলে{' '}
                <a
                  href="/apply"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/apply');
                  }}
                  className="font-bold text-[var(--teal-700)] underline"
                >
                  অনলাইন ভর্তি ফরম
                </a>{' '}
                বা{' '}
                <a
                  href="/jobs"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/jobs');
                  }}
                  className="font-bold text-[var(--blue-700)] underline"
                >
                  জব পোর্টালে
                </a>{' '}
                যান।
              </p>
              </div>
            </div>
          </motion.section>
        ) : (
          <div className="space-y-6">
            {/* Vibrant Signed-in Student Hero Banner */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: EASE_SMOOTH }}
              className="relative overflow-hidden bg-[linear-gradient(125deg,#073b2d_0%,#0f766e_45%,#0369a1_100%)] animate-gradient-bg text-white rounded-3xl p-5 sm:p-7 shadow-[0_18px_40px_rgba(7,59,45,0.2)]"
            >
              <AmbientGlowBackdrop variant="hero" />
              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                  <motion.div
                    whileHover={{ scale: 1.04, rotate: -1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    className="p-1 rounded-2xl bg-[linear-gradient(135deg,#fbbf24,#34d399,#38bdf8)] shrink-0 shadow-lg"
                  >
                    <img
                      src={draft.photoData || PLACEHOLDER_AVATAR}
                      alt={draft.nameBn}
                      referrerPolicy="no-referrer"
                      className="w-18 h-22 sm:w-20 sm:h-24 object-cover rounded-[13px] bg-white block"
                    />
                  </motion.div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#fde68a]">
                      <i className="bi bi-stars" aria-hidden="true"></i>
                      <span>স্বাগতম, ডিজিটাল স্টুডেন্ট পোর্টাল</span>
                      <span aria-hidden="true" className="text-white/50">·</span>
                      <span className="tabular-nums text-white font-bold">{draft.mobile}</span>
                      {draft.linkedRoll && (
                        <>
                          <span aria-hidden="true" className="text-white/50">·</span>
                          <span className="text-[#a7f3d0] font-extrabold tabular-nums">
                            রোল: {draft.linkedRoll}
                          </span>
                        </>
                      )}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white truncate">
                      {draft.nameBn}
                    </h1>
                    {draft.nameEn && (
                      <p className="text-xs font-semibold text-[#d3eee5] truncate tracking-wide">
                        {draft.nameEn}
                      </p>
                    )}
                    <p className="text-[11px] text-white/80 pt-0.5">
                      প্রোফাইল প্রস্তুতি: {session.readiness.completedCount}/{session.readiness.totalCount} ধাপ সম্পন্ন
                      {session.readiness.missingForAdmission.length === 0 ? ' · ভর্তির জন্য প্রস্তুত' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 shrink-0">
                  <AnimatedProgressRing
                    percent={session.readiness.percent}
                    size={84}
                    strokeWidth={7}
                    label="সম্পূর্ণ"
                  />

                  <div className="flex flex-col gap-2 min-w-[140px]">
                    <button
                      type="button"
                      disabled={savingProfile}
                      onClick={() => void handleSaveDraft()}
                      className="px-4 py-2.5 rounded-xl btn-vibrant-amber text-xs font-extrabold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                    >
                      <i className="bi bi-cloud-check-fill" aria-hidden="true"></i>
                      <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => session.logout()}
                      className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 backdrop-blur-sm transition-colors"
                    >
                      <i className="bi bi-box-arrow-right" aria-hidden="true"></i>
                      <span>লগআউট</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.section>

            {/* 4-Column Colorful Animated KPI Strip */}
            <StaggerGrid className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" stagger={0.06}>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-hover-lift">
                <div className="h-1 bg-[linear-gradient(90deg,#059669,#14b8a6)]" aria-hidden="true" />
                <div className="p-4 flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#e6f9f0] text-[#059669] grid place-items-center shrink-0">
                    <i className="bi bi-journal-check text-xl" aria-hidden="true"></i>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--muted)] truncate">ভর্তি আবেদন</p>
                    <p className="text-2xl font-extrabold text-[#0b4334] tabular-nums leading-tight mt-0.5">
                      <AnimatedNumber value={session.applications.length} />
                    </p>
                  </div>
                </div>
              </StaggerItem>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-blue transition-all duration-200">
                <div className="h-1 bg-[linear-gradient(90deg,#1d4ed8,#0ea5e9)]" aria-hidden="true" />
                <div className="p-4 flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#eaf3ff] text-[#1d4ed8] grid place-items-center shrink-0">
                    <i className="bi bi-briefcase-fill text-xl" aria-hidden="true"></i>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--muted)] truncate">চাকরির আবেদন</p>
                    <p className="text-2xl font-extrabold text-[#1e3a8a] tabular-nums leading-tight mt-0.5">
                      <AnimatedNumber value={session.jobApplications.length} />
                    </p>
                  </div>
                </div>
              </StaggerItem>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-amber transition-all duration-200">
                <div className="h-1 bg-[linear-gradient(90deg,#f59e0b,#ea580c)]" aria-hidden="true" />
                <div className="p-4 flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#fff8e6] text-[#d97706] grid place-items-center shrink-0">
                    <i className="bi bi-file-earmark-richtext-fill text-xl" aria-hidden="true"></i>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--muted)] truncate">সংরক্ষিত ডকুমেন্ট</p>
                    <p className="text-2xl font-extrabold text-[#b45309] tabular-nums leading-tight mt-0.5">
                      <AnimatedNumber
                        value={
                          (draft.photoData ? 1 : 0) +
                          (draft.signatureData ? 1 : 0) +
                          (draft.nidDocData ? 1 : 0) +
                          (draft.certDocData ? 1 : 0) +
                          (draft.documents?.length || 0)
                        }
                      />
                    </p>
                  </div>
                </div>
              </StaggerItem>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-rose transition-all duration-200">
                <div className="h-1 bg-[linear-gradient(90deg,#e11d48,#f97316)]" aria-hidden="true" />
                <div className="p-4 flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#fff0f4] text-[#e11d48] grid place-items-center shrink-0">
                    <i className="bi bi-award-fill text-xl" aria-hidden="true"></i>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--muted)] truncate">অর্জিত সনদপত্র</p>
                    <p className="text-2xl font-extrabold text-[#be123c] tabular-nums leading-tight mt-0.5">
                      <AnimatedNumber value={session.certificates.length} />
                    </p>
                  </div>
                </div>
              </StaggerItem>
            </StaggerGrid>

            {/* Professional SaaS Workspace: Sidebar + Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start min-w-0 max-w-full">
              <aside className="bg-white border border-[var(--line)] rounded-2xl p-2.5 lg:sticky lg:top-20 shadow-[0_6px_20px_rgba(11,67,52,0.05)] min-w-0 max-w-full overflow-hidden">
                <nav
                  aria-label="প্রোফাইল বিভাগ"
                  className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 min-w-0 max-w-full"
                >
                  {(
                    [
                      { id: 'dashboard', label: 'ড্যাশবোর্ড, রুটিন ও বকেয়া', icon: 'bi-grid-1x2-fill', accent: 'text-emerald-700' },
                      { id: 'apply', label: 'সরাসরি আবেদন করুন', icon: 'bi-lightning-charge-fill', accent: 'text-emerald-600' },
                      { id: 'personal', label: 'ব্যক্তিগত ও পারিবারিক', icon: 'bi-person-vcard-fill', accent: 'text-teal-600' },
                      { id: 'address', label: 'বর্তমান ও স্থায়ী ঠিকানা', icon: 'bi-geo-alt-fill', accent: 'text-sky-600' },
                      { id: 'education', label: 'শিক্ষা, দক্ষতা ও অভিজ্ঞতা', icon: 'bi-mortarboard-fill', accent: 'text-indigo-600' },
                      { id: 'documents', label: 'ছবি, স্বাক্ষর ও ডকুমেন্ট', icon: 'bi-folder2-open', accent: 'text-amber-600' },
                      {
                        id: 'mail',
                        label: mailUnreadCount > 0 ? `ইনবক্স ও মেইল (${mailUnreadCount})` : 'ইনবক্স ও মেইল',
                        icon: 'bi-envelope-paper-fill',
                        accent: 'text-emerald-700',
                      },
                      {
                        id: 'history',
                        label: `আবেদন ও ফলাফল (${session.applications.length + session.jobApplications.length})`,
                        icon: 'bi-clock-history',
                        accent: 'text-rose-600',
                      },
                    ] as const
                  ).map((t) => {
                    const active = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`relative z-10 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap transition-colors text-left shrink-0 lg:w-full ${
                          active
                            ? 'text-white'
                            : 'bg-transparent text-[var(--ink)] hover:bg-[#f1f7f5]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="stu-workspace-tab"
                            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                            className="absolute inset-0 rounded-xl bg-[linear-gradient(135deg,#0b4334_0%,#0f766e_58%,#0284c7_100%)] shadow-md -z-10"
                          />
                        )}
                        <i
                          className={`bi ${t.icon} text-sm ${active ? 'text-[#fde68a]' : t.accent}`}
                          aria-hidden="true"
                        ></i>
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>

              <div className="min-w-0">
              <AnimatePresence mode="wait">
            {/* TAB 0: STUDENT DASHBOARD HUB */}
            {activeTab === 'dashboard' && (
              <TabSlideContent tabKey="dashboard">
                <StudentDashboardHub settings={settings} onNavigate={onNavigate} />
              </TabSlideContent>
            )}

            {/* TAB 1: ONE-CLICK DIRECT APPLY FROM PROFILE */}
            {activeTab === 'apply' && (
              <TabSlideContent tabKey="apply">
              <div className="grid xl:grid-cols-2 gap-5 items-start">
                {/* Course Admission Apply Panel */}
                <section className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-hover-lift">
                  <div className="h-1.5 bg-[linear-gradient(90deg,#059669,#14b8a6,#fbbf24)]" aria-hidden="true" />
                  <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3 pb-3 border-b border-[var(--line)]">
                    <span className="w-10 h-10 rounded-xl bg-[#e6f9f0] text-[#059669] grid place-items-center shrink-0">
                      <i className="bi bi-mortarboard-fill text-lg" aria-hidden="true"></i>
                    </span>
                    <div>
                      <h2 className="text-base font-extrabold text-[#0b4334]">
                        প্রোফাইল থেকেই কোর্স ভর্তি আবেদন
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        সংরক্ষিত তথ্য, ছবি ও স্বাক্ষর দিয়ে সরাসরি নির্বাচিত কোর্সে আবেদন জমা দিন
                      </p>
                    </div>
                  </div>

                  {session.readiness.missingForAdmission.length > 0 && (
                    <div className="border border-[#f1d59c] bg-[#fff9ec] rounded-xl p-3.5 text-xs space-y-2">
                      <p className="font-bold text-[#8a5700]">
                        সরাসরি ভর্তি আবেদনের আগে প্রোফাইলে এই তথ্যগুলো যুক্ত করুন:
                      </p>
                      <p className="text-[#5c4314] leading-relaxed">
                        {session.readiness.missingForAdmission.join(', ')}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveTab('personal')}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#e3c27a] text-[#7a4b00] font-bold cursor-pointer"
                        >
                          ব্যক্তিগত তথ্য দিন
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('address')}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#e3c27a] text-[#7a4b00] font-bold cursor-pointer"
                        >
                          ঠিকানা দিন
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('documents')}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#e3c27a] text-[#7a4b00] font-bold cursor-pointer"
                        >
                          ছবি ও স্বাক্ষর দিন
                        </button>
                      </div>
                    </div>
                  )}

                  <form className="space-y-3.5" onSubmit={(e) => void handleDirectCourseApply(e)}>
                    <div className="field-group">
                      <label htmlFor="profCourseSel">ট্রেড / কোর্স বাছাই করুন</label>
                      <select
                        id="profCourseSel"
                        className="form-select"
                        value={selectedCourseId}
                        onChange={(e) => handleCourseChange(e.target.value)}
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.titleBn} ({c.duration} · আসন: {c.seats})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="field-group">
                        <label htmlFor="profBatchSel">ব্যাচ নির্বাচন</label>
                        <select
                          id="profBatchSel"
                          className="form-select"
                          value={selectedBatch?.id || ''}
                          onChange={(e) => {
                            const nextBatchId = e.target.value;
                            setSelectedBatchId(nextBatchId);
                            const nextBatch = courseBatches.find((b) => b.id === nextBatchId);
                            const nextShifts = resolveEntityShifts(nextBatch, activeCourse);
                            if (nextShifts.length > 0 && !nextShifts.includes(selectedShift)) {
                              setSelectedShift(nextShifts[0]);
                            }
                          }}
                        >
                          {courseBatches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title} ({b.status})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor="profShiftSel">শিফট নির্বাচন</label>
                        <select
                          id="profShiftSel"
                          className="form-select"
                          value={selectedShift}
                          onChange={(e) => setSelectedShift(e.target.value)}
                        >
                          {resolveEntityShifts(selectedBatch, activeCourse).map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {activeCourse && (
                      <div className="text-xs text-[var(--muted)] border border-[var(--line)] bg-[#fafbf9] rounded-xl p-3 space-y-1 tabular-nums">
                        <p>
                          বয়সসীমা: <strong className="text-[var(--ink)]">{activeCourse.minAge}–{activeCourse.maxAge} বছর</strong>
                          {profileAge !== null && (
                            <>
                              {' '}· আপনার বয়স:{' '}
                              <strong className={ageOk ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}>
                                {profileAge} বছর ({ageOk ? 'যোগ্য' : 'সীমার বাইরে'})
                              </strong>
                            </>
                          )}
                        </p>
                        {selectedBatch && (
                          <p>
                            আবেদনের শেষ তারিখ:{' '}
                            <strong className="text-[var(--ink)]">{selectedBatch.applicationDeadline}</strong> · ফি:{' '}
                            <strong className="text-[var(--ink)]">
                              {formatFeeLabelBn(resolveEntityFee(selectedBatch, activeCourse))}
                            </strong>
                          </p>
                        )}
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 text-xs text-[var(--ink)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={courseDeclAccepted}
                        onChange={(e) => setCourseDeclAccepted(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        আমি নিশ্চিত করছি যে প্রোফাইলে সংরক্ষিত সকল তথ্য, ছবি ও স্বাক্ষর সত্য এবং নিয়মিত ক্লাসে উপস্থিত থাকব।
                      </span>
                    </label>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={
                          applyingCourse ||
                          isBatchClosed ||
                          session.readiness.missingForAdmission.length > 0
                        }
                        className="flex-1 py-2.5 px-4 rounded-xl btn-vibrant-emerald disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                      >
                        <i className="bi bi-send-check-fill" aria-hidden="true"></i>
                        <span>
                          {applyingCourse
                            ? 'আবেদন জমা হচ্ছে...'
                            : isBatchClosed
                              ? 'নির্বাচিত ব্যাচের ভর্তি বন্ধ'
                              : 'প্রোফাইল থেকে ভর্তি আবেদন জমা দিন'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(
                            `/apply?course=${encodeURIComponent(selectedCourseId)}&batch=${encodeURIComponent(selectedBatch?.id || '')}`
                          )
                        }
                        className="py-2.5 px-4 rounded-xl border border-[var(--line)] bg-[#f4faf8] hover:bg-[#e8f8f2] text-[#0b4334] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                      >
                        পূর্ণ ফরম এডিট করে আবেদন
                      </button>
                    </div>
                  </form>
                  </div>
                </section>

                {/* Job Apply Panel */}
                <section className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden card-glow-blue transition-all duration-200">
                  <div className="h-1.5 bg-[linear-gradient(90deg,#1d4ed8,#0ea5e9,#f59e0b)]" aria-hidden="true" />
                  <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3 pb-3 border-b border-[var(--line)]">
                    <span className="w-10 h-10 rounded-xl bg-[#eaf3ff] text-[#1d4ed8] grid place-items-center shrink-0">
                      <i className="bi bi-briefcase-fill text-lg" aria-hidden="true"></i>
                    </span>
                    <div>
                      <h2 className="text-base font-extrabold text-[#1e3a8a]">
                        প্রোফাইল থেকেই চাকরিতে সরাসরি আবেদন
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        সংরক্ষিত শিক্ষাগত তথ্য (SSC–Masters), অভিজ্ঞতা, সিভি ও ছবি দিয়ে এক ক্লিকে আবেদন করুন
                      </p>
                    </div>
                  </div>

                  {session.readiness.missingForJob.length > 0 && (
                    <div className="border border-[#f1d59c] bg-[#fff9ec] rounded-xl p-3 text-xs text-[#7a4b00] flex items-center justify-between gap-2">
                      <span>সুপারিশকৃত তথ্য বাকি: {session.readiness.missingForJob.join(', ')}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('documents')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#e3c27a] font-bold cursor-pointer shrink-0"
                      >
                        ছবি/স্বাক্ষর দিন
                      </button>
                    </div>
                  )}

                  <form className="space-y-3.5" onSubmit={(e) => void handleDirectJobApply(e)}>
                    <div className="field-group">
                      <label htmlFor="profJobSearch">পদ খুঁজুন ও নির্বাচন করুন</label>
                      <input
                        id="profJobSearch"
                        type="text"
                        className="form-control mb-2"
                        placeholder="পদের নাম, প্রতিষ্ঠান বা ট্রেড লিখুন..."
                        value={jobSearch}
                        onChange={(e) => setJobSearch(e.target.value)}
                      />
                      <select
                        aria-label="চাকরির পদ নির্বাচন"
                        className="form-select"
                        value={selectedJob?.id || ''}
                        onChange={(e) => setSelectedJobId(e.target.value)}
                      >
                        {filteredJobs.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.title} — {j.company} ({j.salary})
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedJob && (
                      <div className="border border-[var(--line)] bg-[#fafbf9] rounded-xl p-3.5 text-xs space-y-1">
                        <p className="font-extrabold text-sm text-[var(--ink)]">{selectedJob.title}</p>
                        <p className="text-[var(--muted)]">
                          {selectedJob.company} · {selectedJob.location} · {selectedJob.jobType}
                        </p>
                        <p className="tabular-nums text-[var(--ink)]">
                          বেতন/সম্মানী: <strong>{selectedJob.salary}</strong> · শূন্য পদ:{' '}
                          <strong>{selectedJob.vacancies}</strong> · শেষ তারিখ:{' '}
                          <strong>{selectedJob.deadline}</strong>
                        </p>
                        <p className="text-[var(--muted)] pt-1">
                          প্রোফাইল থেকে সংযুক্ত হবে: ছবি {draft.photoData ? 'আছে' : 'নেই'} · স্বাক্ষর{' '}
                          {draft.signatureData ? 'আছে' : 'নেই'} · সংযুক্ত ডকুমেন্ট{' '}
                          {draft.documents?.length || 0}টি
                        </p>
                      </div>
                    )}

                    <div className="field-group">
                      <label htmlFor="profJobNote">অতিরিক্ত নোট / দক্ষতা বার্তা (ঐচ্ছিক)</label>
                      <textarea
                        id="profJobNote"
                        rows={2}
                        className="form-control"
                        placeholder="আপনার দক্ষতা বা অভিজ্ঞতা সম্পর্কে সংক্ষিপ্ত নোট..."
                        value={jobApplyNotes}
                        onChange={(e) => setJobApplyNotes(e.target.value)}
                      />
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-[var(--ink)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={jobDeclAccepted}
                        onChange={(e) => setJobDeclAccepted(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        প্রোফাইলে প্রদত্ত শিক্ষা, অভিজ্ঞতা ও সংযুক্ত ডকুমেন্ট এই চাকরির আবেদনে ব্যবহারের সম্মতি দিচ্ছি।
                      </span>
                    </label>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={applyingJob || !selectedJob}
                        className="flex-1 py-2.5 px-4 rounded-xl btn-vibrant-blue disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                      >
                        <i className="bi bi-rocket-takeoff-fill" aria-hidden="true"></i>
                        <span>{applyingJob ? 'জমা হচ্ছে...' : 'প্রোফাইল থেকে চাকরির আবেদন জমা দিন'}</span>
                      </button>
                      {selectedJob && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/jobs?job=${encodeURIComponent(selectedJob.id)}`)}
                          className="py-2.5 px-4 rounded-xl border border-[var(--line)] bg-[#f4f8ff] hover:bg-[#eaf3ff] text-[#1e3a8a] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                        >
                          পূর্ণ জব ফর্মে যান
                        </button>
                      )}
                    </div>
                  </form>
                  </div>
                </section>
              </div>
              </TabSlideContent>
            )}

            {/* TAB 2: PERSONAL & FAMILY */}
            {activeTab === 'personal' && (
              <TabSlideContent tabKey="personal">
              <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_6px_20px_rgba(11,67,52,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--green-900)]">
                      ব্যক্তিগত ও পারিবারিক তথ্য
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      ভর্তি ফরম ও চাকরির আবেদন ফরমে স্বয়ংক্রিয়ভাবে এই তথ্যগুলো পূরণ হবে
                    </p>
                  </div>

                  {/* Quick Import from existing Roll */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      className="form-control w-40 py-1.5 text-xs tabular-nums"
                      placeholder="পূর্বের রোল (যেমন DBP-101)"
                      value={importRollInput}
                      onChange={(e) => setImportRollInput(e.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      disabled={savingProfile || !importRollInput.trim()}
                      onClick={() => void handleImportFromRoll()}
                      className="px-3 py-2 rounded-lg bg-[#eef4f0] text-[var(--green-900)] border border-[#c5dfd2] text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      রোল থেকে তথ্য আনুন
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="field-group">
                    <label>প্রার্থীর নাম (বাংলায়) *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.nameBn}
                      onChange={(e) => setDraft({ ...draft, nameBn: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>প্রার্থীর নাম (ইংরেজিতে - বড় অক্ষরে) *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.nameEn}
                      onChange={(e) =>
                        setDraft({ ...draft, nameEn: e.target.value.toUpperCase() })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>জন্ম তারিখ *</label>
                    <input
                      type="date"
                      className="form-control tabular-nums"
                      value={draft.dob}
                      onChange={(e) => setDraft({ ...draft, dob: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>পিতার নাম (বাংলায়) *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.fatherNameBn}
                      onChange={(e) => setDraft({ ...draft, fatherNameBn: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>পিতার নাম (ইংরেজিতে)</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.fatherNameEn}
                      onChange={(e) =>
                        setDraft({ ...draft, fatherNameEn: e.target.value.toUpperCase() })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>পিতার পেশা</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.fatherProfession}
                      onChange={(e) => setDraft({ ...draft, fatherProfession: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>মাতার নাম (বাংলায়) *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.motherNameBn}
                      onChange={(e) => setDraft({ ...draft, motherNameBn: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>মাতার নাম (ইংরেজিতে)</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.motherNameEn}
                      onChange={(e) =>
                        setDraft({ ...draft, motherNameEn: e.target.value.toUpperCase() })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>প্রার্থীর পেশা</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="ছাত্র / কর্মজীবী"
                      value={draft.profession}
                      onChange={(e) => setDraft({ ...draft, profession: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>জাতীয় পরিচয়পত্র (NID) নম্বর *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-control tabular-nums"
                      value={draft.nid}
                      onChange={(e) =>
                        setDraft({ ...draft, nid: sanitizeDigitsInput(e.target.value, 17) })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>জন্ম নিবন্ধন নম্বর (যদি থাকে)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-control tabular-nums"
                      value={draft.birthRegNumber || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          birthRegNumber: sanitizeDigitsInput(e.target.value, 17),
                        })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>অভিভাবকের মোবাইল (১১ ডিজিট) *</label>
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={16}
                      className="form-control tabular-nums"
                      placeholder="01XXXXXXXXX"
                      value={draft.guardianMobile}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          guardianMobile: sanitizePhoneInput(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="field-group">
                    <label>ই-মেইল</label>
                    <input
                      type="email"
                      className="form-control"
                      value={draft.email || ''}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>লিঙ্গ (Gender)</label>
                    <select
                      className="form-select"
                      value={draft.gender || ''}
                      onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                    >
                      <option value="">বাছাই করুন</option>
                      <option value="Male">পুরুষ (Male)</option>
                      <option value="Female">নারী (Female)</option>
                      <option value="Other">অন্যান্য</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>বৈবাহিক অবস্থা</label>
                    <select
                      className="form-select"
                      value={draft.maritalStatus}
                      onChange={(e) => setDraft({ ...draft, maritalStatus: e.target.value })}
                    >
                      <option value="">বাছাই করুন</option>
                      <option value="অবিবাহিত">অবিবাহিত</option>
                      <option value="বিবাহিত">বিবাহিত</option>
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>ধর্ম</label>
                    <select
                      className="form-select"
                      value={draft.religion}
                      onChange={(e) => setDraft({ ...draft, religion: e.target.value })}
                    >
                      <option value="ইসলাম">ইসলাম</option>
                      <option value="হিন্দু">হিন্দু</option>
                      <option value="বৌদ্ধ">বৌদ্ধ</option>
                      <option value="খ্রিস্টান">খ্রিস্টান</option>
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>জাতীয়তা</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.nationality}
                      onChange={(e) => setDraft({ ...draft, nationality: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>কোটা (জব আবেদনের জন্য)</label>
                    <select
                      className="form-select"
                      value={draft.quota || 'Non-Quota'}
                      onChange={(e) => setDraft({ ...draft, quota: e.target.value })}
                    >
                      <option value="Non-Quota">সাধারণ (Non-Quota)</option>
                      <option value="Freedom Fighter">মুক্তিযোদ্ধা কোটা</option>
                      <option value="Disabled">প্রতিবন্ধী কোটা</option>
                      <option value="Ethnic Minority">ক্ষুদ্র নৃ-গোষ্ঠী</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[var(--line)]">
                  <div className="field-group">
                    <label>পাসপোর্ট আছে কি না?</label>
                    <select
                      className="form-select"
                      value={draft.hasPassport}
                      onChange={(e) => setDraft({ ...draft, hasPassport: e.target.value })}
                    >
                      <option value="না">না</option>
                      <option value="হ্যাঁ">হ্যাঁ</option>
                    </select>
                  </div>
                  {draft.hasPassport === 'হ্যাঁ' && (
                    <div className="field-group">
                      <label>পাসপোর্ট নম্বর</label>
                      <input
                        type="text"
                        className="form-control tabular-nums"
                        value={draft.passportNo || ''}
                        onChange={(e) => setDraft({ ...draft, passportNo: e.target.value })}
                      />
                    </div>
                  )}
                  <div className="field-group">
                    <label>বিআরটিএ ড্রাইভিং লাইসেন্স</label>
                    <select
                      className="form-select"
                      value={draft.brtaLicense}
                      onChange={(e) => setDraft({ ...draft, brtaLicense: e.target.value })}
                    >
                      <option value="না">না</option>
                      <option value="হ্যাঁ">হ্যাঁ</option>
                      <option value="শিক্ষানবিশ">শিক্ষানবিশ (Learner)</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>পূর্বে টিটিসি প্রশিক্ষণ নিয়েছেন?</label>
                    <select
                      className="form-select"
                      value={draft.prevTraining}
                      onChange={(e) => setDraft({ ...draft, prevTraining: e.target.value })}
                    >
                      <option value="না">না</option>
                      <option value="হ্যাঁ">হ্যাঁ</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => void handleSaveDraft()}
                    className="px-5 py-2.5 rounded-xl btn-vibrant-emerald text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <i className="bi bi-check2-circle" aria-hidden="true"></i>
                    <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'ব্যক্তিগত তথ্য সংরক্ষণ করুন'}</span>
                  </button>
                </div>
              </section>
              </TabSlideContent>
            )}

            {/* TAB 3: PRESENT & PERMANENT ADDRESS */}
            {activeTab === 'address' && (
              <TabSlideContent tabKey="address">
              <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_6px_20px_rgba(11,67,52,0.04)]">
                <div className="pb-3 border-b border-[var(--line)]">
                  <h2 className="text-base font-extrabold text-[var(--green-900)]">
                    বর্তমান ও স্থায়ী ঠিকানা (বাংলা এবং ইংরেজি)
                  </h2>
                  <p className="text-xs text-[var(--muted)]">
                    জেলা ও উপজেলা বাছাই করলে ইংরেজি নাম স্বয়ংক্রিয়ভাবে পূরণ হবে
                  </p>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">বর্তমান ঠিকানা</h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="field-group">
                      <label>বিভাগ</label>
                      <select
                        className="form-select"
                        value={draft.division || ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            division: e.target.value,
                            district: '',
                            upazila: '',
                            presentDistrictEn: '',
                            presentUpazilaEn: '',
                          })
                        }
                      >
                        <option value="">বাছাই করুন</option>
                        {BD_DIVISIONS.map((d) => (
                          <option key={d.divisionBn} value={d.divisionBn}>
                            {d.divisionBn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label>জেলা (বাংলা) *</label>
                      <select
                        className="form-select"
                        value={draft.district}
                        onChange={(e) => {
                          const dist = e.target.value;
                          setDraft({
                            ...draft,
                            district: dist,
                            upazila: '',
                            presentDistrictEn: getDistrictEn(dist),
                            presentUpazilaEn: '',
                          });
                        }}
                      >
                        <option value="">বাছাই করুন</option>
                        {(presentDistricts.length > 0 ? presentDistricts : ALL_DISTRICTS).map((d) => (
                          <option key={d.bn} value={d.bn}>
                            {d.bn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label>উপজেলা / থানা (বাংলা) *</label>
                      <select
                        className="form-select"
                        value={draft.upazila}
                        onChange={(e) => {
                          const upa = e.target.value;
                          setDraft({
                            ...draft,
                            upazila: upa,
                            presentUpazilaEn: getUpazilaEn(draft.district, upa),
                          });
                        }}
                      >
                        <option value="">বাছাই করুন</option>
                        {presentUpazilas.map((u) => (
                          <option key={u.bn} value={u.bn}>
                            {u.bn}
                          </option>
                        ))}
                        <option value="অন্যান্য">অন্যান্য</option>
                      </select>
                    </div>
                    <div className="field-group">
                      <label>ডাকঘর (বাংলা)</label>
                      <input
                        type="text"
                        className="form-control"
                        value={draft.postOffice}
                        onChange={(e) => setDraft({ ...draft, postOffice: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>গ্রাম / রোড / বাড়ি (বাংলা) *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={draft.area}
                        onChange={(e) => setDraft({ ...draft, area: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>পোস্ট কোড</label>
                      <input
                        type="text"
                        className="form-control tabular-nums"
                        value={draft.postCode || ''}
                        onChange={(e) => setDraft({ ...draft, postCode: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>গ্রাম / বাড়ি (ইংরেজিতে)</label>
                      <input
                        type="text"
                        className="form-control"
                        value={draft.presentVillageEn || ''}
                        onChange={(e) =>
                          setDraft({ ...draft, presentVillageEn: e.target.value })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label>ডাকঘর (ইংরেজিতে)</label>
                      <input
                        type="text"
                        className="form-control"
                        value={draft.presentPostEn || ''}
                        onChange={(e) => setDraft({ ...draft, presentPostEn: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>জেলা ও উপজেলা (ইংরেজি)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Upazila"
                          value={draft.presentUpazilaEn || ''}
                          onChange={(e) =>
                            setDraft({ ...draft, presentUpazilaEn: e.target.value })
                          }
                        />
                        <input
                          type="text"
                          className="form-control"
                          placeholder="District"
                          value={draft.presentDistrictEn || ''}
                          onChange={(e) =>
                            setDraft({ ...draft, presentDistrictEn: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--line)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">স্থায়ী ঠিকানা</h3>
                    <label className="flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.sameAsPresent}
                        onChange={(e) => setDraft({ ...draft, sameAsPresent: e.target.checked })}
                      />
                      বর্তমান ও স্থায়ী ঠিকানা একই
                    </label>
                  </div>

                  {!draft.sameAsPresent && (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div className="field-group">
                        <label>স্থায়ী বিভাগ</label>
                        <select
                          className="form-select"
                          value={draft.permanentDivisionBn || ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              permanentDivisionBn: e.target.value,
                              permanentDistrictBn: '',
                              permanentUpazilaBn: '',
                            })
                          }
                        >
                          <option value="">বাছাই করুন</option>
                          {BD_DIVISIONS.map((d) => (
                            <option key={d.divisionBn} value={d.divisionBn}>
                              {d.divisionBn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field-group">
                        <label>স্থায়ী জেলা (বাংলা)</label>
                        <select
                          className="form-select"
                          value={draft.permanentDistrictBn || ''}
                          onChange={(e) => {
                            const dist = e.target.value;
                            setDraft({
                              ...draft,
                              permanentDistrictBn: dist,
                              permanentUpazilaBn: '',
                              permanentDistrictEn: getDistrictEn(dist),
                            });
                          }}
                        >
                          <option value="">বাছাই করুন</option>
                          {(permDistricts.length > 0 ? permDistricts : ALL_DISTRICTS).map((d) => (
                            <option key={d.bn} value={d.bn}>
                              {d.bn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field-group">
                        <label>স্থায়ী উপজেলা (বাংলা)</label>
                        <select
                          className="form-select"
                          value={draft.permanentUpazilaBn || ''}
                          onChange={(e) => {
                            const upa = e.target.value;
                            setDraft({
                              ...draft,
                              permanentUpazilaBn: upa,
                              permanentUpazilaEn: getUpazilaEn(
                                draft.permanentDistrictBn || '',
                                upa
                              ),
                            });
                          }}
                        >
                          <option value="">বাছাই করুন</option>
                          {permUpazilas.map((u) => (
                            <option key={u.bn} value={u.bn}>
                              {u.bn}
                            </option>
                          ))}
                          <option value="অন্যান্য">অন্যান্য</option>
                        </select>
                      </div>
                      <div className="field-group">
                        <label>স্থায়ী ডাকঘর (বাংলা)</label>
                        <input
                          type="text"
                          className="form-control"
                          value={draft.permanentPostBn || ''}
                          onChange={(e) =>
                            setDraft({ ...draft, permanentPostBn: e.target.value })
                          }
                        />
                      </div>
                      <div className="field-group">
                        <label>স্থায়ী গ্রাম (বাংলা)</label>
                        <input
                          type="text"
                          className="form-control"
                          value={draft.permanentVillageBn || ''}
                          onChange={(e) =>
                            setDraft({ ...draft, permanentVillageBn: e.target.value })
                          }
                        />
                      </div>
                      <div className="field-group">
                        <label>স্থায়ী গ্রাম (ইংরেজি)</label>
                        <input
                          type="text"
                          className="form-control"
                          value={draft.permanentVillageEn || ''}
                          onChange={(e) =>
                            setDraft({ ...draft, permanentVillageEn: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => void handleSaveDraft()}
                    className="px-5 py-2.5 rounded-xl btn-vibrant-blue text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <i className="bi bi-geo-alt-fill" aria-hidden="true"></i>
                    <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'ঠিকানা সংরক্ষণ করুন'}</span>
                  </button>
                </div>
              </section>
              </TabSlideContent>
            )}

            {/* TAB 4: EDUCATION, SKILLS & WORK EXPERIENCE */}
            {activeTab === 'education' && (
              <TabSlideContent tabKey="education">
              <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-6 shadow-[0_6px_20px_rgba(11,67,52,0.04)]">
                <div className="pb-3 border-b border-[var(--line)]">
                  <h2 className="text-base font-extrabold text-[var(--green-900)]">
                    শিক্ষাগত যোগ্যতা, কারিগরি দক্ষতা ও পূর্ব কাজের অভিজ্ঞতা
                  </h2>
                  <p className="text-xs text-[var(--muted)]">
                    ভর্তি ও চাকরির উভয় আবেদনেই এই একাডেমিক ও অভিজ্ঞতা রেকর্ড ব্যবহার করা যাবে
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="field-group">
                    <label>সর্বশেষ শিক্ষাগত যোগ্যতা (ভর্তির জন্য) *</label>
                    <select
                      className="form-select"
                      value={draft.education}
                      onChange={(e) => setDraft({ ...draft, education: e.target.value })}
                    >
                      <option value="">বাছাই করুন</option>
                      <option value="৮ম শ্রেণি পাস">৮ম শ্রেণি পাস / JSC</option>
                      <option value="এসএসসি/সমমান">এসএসসি / দাখিল / সমমান</option>
                      <option value="এইচএসসি/সমমান">এইচএসসি / আলিম / সমমান</option>
                      <option value="ডিপ্লোমা">ডিপ্লোমা-ইন-ইঞ্জিনিয়ারিং</option>
                      <option value="স্নাতক/সমমান">স্নাতক (Honors/Degree)</option>
                      <option value="স্নাতকোত্তর">স্নাতকোত্তর (Masters)</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>শিক্ষা প্রতিষ্ঠানের নাম</label>
                    <input
                      type="text"
                      className="form-control"
                      value={draft.institution}
                      onChange={(e) => setDraft({ ...draft, institution: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>পছন্দের প্রশিক্ষণ শিফট</label>
                    <select
                      className="form-select"
                      value={draft.preferredShift || ''}
                      onChange={(e) => setDraft({ ...draft, preferredShift: e.target.value })}
                    >
                      <option value="">বাছাই করুন</option>
                      {normalizeShiftsList([
                        ...batches.flatMap((b) => b.shifts || []),
                        ...courses.flatMap((c) => c.shifts || []),
                        ...(draft.preferredShift ? [draft.preferredShift] : []),
                        ...DEFAULT_FALLBACK_SHIFTS,
                      ]).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Structured SSC / HSC / Graduation / Masters */}
                <div className="space-y-4 pt-3 border-t border-[var(--line)]">
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">
                    বিস্তারিত একাডেমিক রেকর্ড (চাকরির আবেদনের জন্য)
                  </h3>
                  {(
                    [
                      { key: 'ssc', label: 'SSC / Dakhil / Equivalent' },
                      { key: 'hsc', label: 'HSC / Alim / Diploma' },
                      { key: 'graduation', label: 'Graduation / B.Sc / Honors' },
                      { key: 'masters', label: 'Masters / Equivalent' },
                    ] as const
                  ).map(({ key, label }) => {
                    const item = draft[key] || EMPTY_EDU;
                    const updateEdu = (patch: Partial<JobEducationInfo>) => {
                      setDraft({
                        ...draft,
                        [key]: { ...item, ...patch },
                      });
                    };
                    return (
                      <div
                        key={key}
                        className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] space-y-3"
                      >
                        <p className="text-xs font-extrabold text-[var(--green-900)]">{label}</p>
                        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                          <input
                            type="text"
                            className="form-control text-xs"
                            placeholder="Examination"
                            value={item.examination}
                            onChange={(e) => updateEdu({ examination: e.target.value })}
                          />
                          <input
                            type="text"
                            className="form-control text-xs"
                            placeholder="Board / University"
                            value={item.boardOrUniversity}
                            onChange={(e) => updateEdu({ boardOrUniversity: e.target.value })}
                          />
                          <input
                            type="text"
                            className="form-control text-xs tabular-nums"
                            placeholder="Roll / Subject"
                            value={item.rollOrSubject}
                            onChange={(e) => updateEdu({ rollOrSubject: e.target.value })}
                          />
                          <input
                            type="text"
                            className="form-control text-xs"
                            placeholder="Group / Duration"
                            value={item.groupOrDuration}
                            onChange={(e) => updateEdu({ groupOrDuration: e.target.value })}
                          />
                          <input
                            type="text"
                            className="form-control text-xs tabular-nums"
                            placeholder="Result / GPA"
                            value={item.resultValue || item.result}
                            onChange={(e) =>
                              updateEdu({ result: e.target.value, resultValue: e.target.value })
                            }
                          />
                          <input
                            type="text"
                            className="form-control text-xs tabular-nums"
                            placeholder="Passing Year"
                            value={item.passingYear}
                            onChange={(e) => updateEdu({ passingYear: e.target.value })}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Experience & Skills */}
                <div className="space-y-4 pt-3 border-t border-[var(--line)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">
                      পূর্ব কাজের অভিজ্ঞতা ও দক্ষতা
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const nextExp: JobExperienceItem = {
                          employedOn: 'Private',
                          organization: '',
                          designation: '',
                          address: '',
                          serviceFrom: '',
                          serviceTo: '',
                          currentlyWorking: false,
                          jobDescription: '',
                        };
                        setDraft({
                          ...draft,
                          hasJobExperience: true,
                          jobExperiences: [...(draft.jobExperiences || []), nextExp],
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#eef4f0] border border-[#c5dfd2] text-[var(--green-900)] text-xs font-bold cursor-pointer"
                    >
                      + কাজের অভিজ্ঞতা যোগ করুন
                    </button>
                  </div>

                  {(draft.jobExperiences || []).map((exp, idx) => (
                    <div
                      key={idx}
                      className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-extrabold text-[var(--green-900)]">
                          অভিজ্ঞতা #{idx + 1}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (draft.jobExperiences || []).filter((_, i) => i !== idx);
                            setDraft({
                              ...draft,
                              hasJobExperience: next.length > 0,
                              jobExperiences: next,
                            });
                          }}
                          className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                        >
                          মুছে ফেলুন
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <input
                          type="text"
                          className="form-control text-xs"
                          placeholder="প্রতিষ্ঠানের নাম"
                          value={exp.organization}
                          onChange={(e) => {
                            const next = [...(draft.jobExperiences || [])];
                            next[idx] = { ...exp, organization: e.target.value };
                            setDraft({ ...draft, jobExperiences: next });
                          }}
                        />
                        <input
                          type="text"
                          className="form-control text-xs"
                          placeholder="পদবি (Designation)"
                          value={exp.designation}
                          onChange={(e) => {
                            const next = [...(draft.jobExperiences || [])];
                            next[idx] = { ...exp, designation: e.target.value };
                            setDraft({ ...draft, jobExperiences: next });
                          }}
                        />
                        <input
                          type="date"
                          className="form-control text-xs tabular-nums"
                          value={exp.serviceFrom}
                          onChange={(e) => {
                            const next = [...(draft.jobExperiences || [])];
                            next[idx] = { ...exp, serviceFrom: e.target.value };
                            setDraft({ ...draft, jobExperiences: next });
                          }}
                        />
                        <input
                          type="date"
                          className="form-control text-xs tabular-nums"
                          disabled={exp.currentlyWorking}
                          value={exp.serviceTo}
                          onChange={(e) => {
                            const next = [...(draft.jobExperiences || [])];
                            next[idx] = { ...exp, serviceTo: e.target.value };
                            setDraft({ ...draft, jobExperiences: next });
                          }}
                        />
                      </div>
                    </div>
                  ))}

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="field-group sm:col-span-2">
                      <label>কারিগরি দক্ষতার সারসংক্ষেপ</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="যেমন: অটোমেকানিক্স, সোলার ওয়্যারিং, এমএস অফিস, 4G ওয়েল্ডিং"
                        value={draft.skillsSummary || ''}
                        onChange={(e) => setDraft({ ...draft, skillsSummary: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>পছন্দের কর্মক্ষেত্র / জেলা</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="যেমন: সিলেট / ঢাকা / বিদেশ"
                        value={draft.preferredWorkArea || ''}
                        onChange={(e) =>
                          setDraft({ ...draft, preferredWorkArea: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => void handleSaveDraft()}
                    className="px-5 py-2.5 rounded-xl btn-vibrant-emerald text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <i className="bi bi-mortarboard-fill" aria-hidden="true"></i>
                    <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'শিক্ষা ও অভিজ্ঞতা সংরক্ষণ করুন'}</span>
                  </button>
                </div>
              </section>
              </TabSlideContent>
            )}

            {/* TAB 5: PHOTO, SIGNATURES & DOCUMENTS VAULT */}
            {activeTab === 'documents' && (
              <TabSlideContent tabKey="documents">
              <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-6 shadow-[0_6px_20px_rgba(11,67,52,0.04)]">
                <div className="pb-3 border-b border-[var(--line)]">
                  <h2 className="text-base font-extrabold text-[var(--green-900)]">
                    ছবি, স্বাক্ষর ও ডকুমেন্ট ভল্ট
                  </h2>
                  <p className="text-xs text-[var(--muted)]">
                    একবার আপলোড করে সংরক্ষণ করলে প্রতি আবেদনে নতুন করে ফাইল আপলোড করতে হবে না
                  </p>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  {/* Photo */}
                  <div className="border border-[var(--line)] rounded-xl p-4 space-y-3 bg-[#fafbf9]">
                    <p className="text-xs font-extrabold text-[var(--ink)]">পাসপোর্ট সাইজ ছবি *</p>
                    <img
                      src={draft.photoData || PLACEHOLDER_AVATAR}
                      alt="Profile Photo"
                      referrerPolicy="no-referrer"
                      className="w-24 h-28 object-cover rounded-lg border border-[var(--line)] bg-white"
                    />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="text-xs w-full"
                      onChange={(e) => handleFileUploadToProfile(e, 'photoData')}
                    />
                  </div>

                  {/* NID Scan */}
                  <div className="border border-[var(--line)] rounded-xl p-4 space-y-3 bg-[#fafbf9]">
                    <p className="text-xs font-extrabold text-[var(--ink)]">NID / জন্ম নিবন্ধন কপি</p>
                    <p className="text-xs text-[var(--muted)]">
                      {draft.nidDocData
                        ? `সংযুক্ত: ${draft.nidDocName || 'NID Document'}`
                        : 'কোনো ফাইল সংযুক্ত নেই'}
                    </p>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="text-xs w-full"
                      onChange={(e) =>
                        handleFileUploadToProfile(e, 'nidDocData', 'nidDocName', true)
                      }
                    />
                  </div>

                  {/* Education Certificate Scan */}
                  <div className="border border-[var(--line)] rounded-xl p-4 space-y-3 bg-[#fafbf9]">
                    <p className="text-xs font-extrabold text-[var(--ink)]">শিক্ষাগত সনদপত্র</p>
                    <p className="text-xs text-[var(--muted)]">
                      {draft.certDocData
                        ? `সংযুক্ত: ${draft.certDocName || 'Certificate'}`
                        : 'কোনো ফাইল সংযুক্ত নেই'}
                    </p>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="text-xs w-full"
                      onChange={(e) =>
                        handleFileUploadToProfile(e, 'certDocData', 'certDocName', true)
                      }
                    />
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid md:grid-cols-2 gap-5 pt-3 border-t border-[var(--line)]">
                  <SignatureInput
                    id="stuProfileCandidateSig"
                    label="প্রার্থীর ডিজিটাল স্বাক্ষর"
                    required
                    value={draft.signatureData || ''}
                    onChange={(val) => setDraft({ ...draft, signatureData: val })}
                  />
                  <SignatureInput
                    id="stuProfileGuardianSig"
                    label="অভিভাবকের ডিজিটাল স্বাক্ষর (ঐচ্ছিক)"
                    value={draft.guardianSignatureData || ''}
                    onChange={(val) => setDraft({ ...draft, guardianSignatureData: val })}
                  />
                </div>

                {/* Extra Job Documents Vault */}
                <div className="pt-3 border-t border-[var(--line)]">
                  <JobDocumentUploader
                    compactMode
                    photoData={draft.photoData || ''}
                    onPhotoChange={(val) => setDraft({ ...draft, photoData: val })}
                    signatureData={draft.signatureData || ''}
                    onSignatureChange={(val) => setDraft({ ...draft, signatureData: val })}
                    documents={draft.documents || []}
                    onDocumentsChange={(docs) => setDraft({ ...draft, documents: docs })}
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => void handleSaveDraft()}
                    className="px-5 py-2.5 rounded-xl btn-vibrant-amber text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <i className="bi bi-folder-check" aria-hidden="true"></i>
                    <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'ছবি, স্বাক্ষর ও ডকুমেন্ট সংরক্ষণ করুন'}</span>
                  </button>
                </div>
              </section>
              </TabSlideContent>
            )}

            {/* TAB 6: APPLICATION HISTORY, PAYMENTS, CERTIFICATES */}
            {activeTab === 'history' && (
              <TabSlideContent tabKey="history">
              <div className="space-y-5">
                <PushNotificationBanner token={session.token} showAdmissionToggle={true} />

                {/* Course Applications */}
                <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
                    <h2 className="text-base font-extrabold text-[var(--green-900)]">
                      আমার ভর্তি আবেদনসমূহ ({session.applications.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('apply')}
                      className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                    >
                      + নতুন কোর্সে আবেদন
                    </button>
                  </div>

                  {session.applications.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] py-6 text-center">
                      আপনার প্রোফাইল থেকে এখনো কোনো ভর্তি আবেদন জমা দেওয়া হয়নি।
                    </p>
                  ) : (
                    <div className="divide-y divide-[#eef1ec]">
                      {session.applications.map((app) => (
                        <div
                          key={app.ref}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <p className="text-sm font-extrabold text-[var(--ink)]">
                              <span className="text-[var(--green-900)] tabular-nums">{app.ref}</span>{' '}
                              · {app.courseName}
                            </p>
                            <p className="text-xs text-[var(--muted)] tabular-nums">
                              {app.batch || 'চলমান ব্যাচ'} · {app.shift} · আবেদন অবস্থা:{' '}
                              <strong className="text-[var(--ink)]">{app.appStatus}</strong> · ফি:{' '}
                              <strong className="text-[var(--ink)]">
                                {app.paymentStatus || 'অপেক্ষমাণ'}
                              </strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {app.paymentStatus !== 'পরিশোধিত' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const matchedCourse = courses.find((c) => c.id === app.courseId);
                                  setPayModalData({
                                    refNo: app.ref,
                                    nameBn: app.nameBn,
                                    mobile: app.mobile,
                                    courseName: app.courseName || 'প্রশিক্ষণ কোর্স',
                                    courseId: app.courseId,
                                    amount: matchedCourse?.admissionFee || 500,
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[var(--amber)] text-[#2a1d00] text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                              >
                                ফি পেমেন্ট করুন
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(`/download?ref=${encodeURIComponent(app.ref)}&doc=app`)
                              }
                              className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              আবেদন কপি / PDF
                            </button>
                            {app.appStatus === 'নির্বাচিত' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate(
                                    `/download?ref=${encodeURIComponent(app.ref)}&doc=admit`
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                              >
                                প্রবেশপত্র / PDF
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Job Applications */}
                <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
                    <h2 className="text-base font-extrabold text-[var(--green-900)]">
                      আমার চাকরির আবেদনসমূহ ({session.jobApplications.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('apply')}
                      className="px-3 py-1.5 rounded-lg bg-[#eef4f0] border border-[#c5dfd2] text-[var(--green-900)] text-xs font-bold cursor-pointer"
                    >
                      + নতুন চাকরিতে আবেদন
                    </button>
                  </div>

                  {session.jobApplications.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] py-6 text-center">
                      এখনো কোনো চাকরির আবেদন জমা দেওয়া হয়নি।
                    </p>
                  ) : (
                    <div className="divide-y divide-[#eef1ec]">
                      {session.jobApplications.map((ja) => (
                        <div
                          key={ja.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <p className="text-sm font-extrabold text-[var(--ink)]">
                              {ja.jobTitle} — {ja.company}
                            </p>
                            <p className="text-xs text-[var(--muted)] tabular-nums">
                              আইডি: <strong className="text-[var(--ink)]">{ja.id}</strong>
                              {ja.trackingPin ? ` · পিন: ${ja.trackingPin}` : ''} · অবস্থা:{' '}
                              <strong className="text-[var(--green-900)]">{ja.status}</strong> · তারিখ:{' '}
                              {ja.appliedAt}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigate('/jobs?tab=track')}
                            className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap self-start sm:self-center"
                          >
                            আবেদনপত্র দেখুন / ডাউনলোড
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Certificates */}
                {session.certificates.length > 0 && (
                  <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-3">
                    <h2 className="text-base font-extrabold text-[var(--green-900)]">
                      আমার সনদপত্রসমূহ ({session.certificates.length})
                    </h2>
                    <div className="divide-y divide-[#eef1ec]">
                      {session.certificates.map((c) => (
                        <div
                          key={c.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-extrabold text-[var(--ink)]">
                              {c.certNo} · {c.courseName}
                            </p>
                            <p className="text-[var(--muted)] tabular-nums">
                              গ্রেড: {c.grade} · ইস্যু তারিখ: {c.issueDate}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(
                                `/support?tab=verify&verify=${encodeURIComponent(c.certNo)}`
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#eef4f0] border border-[#c5dfd2] text-[var(--green-900)] font-bold cursor-pointer"
                          >
                            সনদ যাচাই করুন
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
              </TabSlideContent>
            )}

            {/* TAB 7: INTERNAL MAIL */}
            {activeTab === 'mail' && session.token && (
              <TabSlideContent tabKey="mail">
                <InternalMailClient
                  token={session.token}
                  mode="student"
                  onUnreadCountChange={setMailUnreadCount}
                />
              </TabSlideContent>
            )}
              </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </main>

      {payModalData && (
        <PaymentSimulationModal
          refNo={payModalData.refNo}
          applicantName={payModalData.nameBn}
          mobile={payModalData.mobile}
          courseName={payModalData.courseName}
          defaultAmount={payModalData.amount}
          instituteName={settings.instituteNameBn}
          govtSealUrl={settings.govtSealUrl}
          onClose={() => setPayModalData(null)}
          onSuccess={() => {
            setPayModalData(null);
            void session.refresh();
          }}
        />
      )}

      <SupportFooter onNavigate={onNavigate} />
    </>
  );
}
