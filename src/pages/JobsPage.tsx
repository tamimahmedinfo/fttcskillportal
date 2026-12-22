import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { JobApplicationDocumentView } from '../components/JobApplicationDocumentView';
import { JobApplicationForm } from '../components/JobApplicationForm';
import { JobDocumentUploader } from '../components/JobDocumentUploader';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  StaggerGrid,
  StaggerItem,
} from '../components/MotionPrimitives';
import { OfficialJobCircularView } from '../components/OfficialJobCircularView';
import { PortalHeader } from '../components/PortalHeader';
import { PortalLoader } from '../components/PortalLoader';
import { SupportFooter } from '../components/SupportFooter';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { loadCloudJobsAndCirculars } from '../services/firebaseBackend';
import { sanitizePhoneInput } from '../utils/bengaliText';
import type {
  EmployerJobRequest,
  JobApplication,
  JobCircularPosition,
  JobCircularRecord,
  JobDocumentAttachment,
  JobPortalStats,
  JobPosting,
} from '../types';

const JOB_CATEGORIES = [
  'সব',
  'শিক্ষক ও প্রশিক্ষক নিয়োগ',
  'ড্রাইভিং ও অটোমোবাইল',
  'ইলেকট্রিক্যাল',
  'ওয়েল্ডিং ও মেকানিক্যাল',
  'বিদেশ / ওভারসিজ',
  'অন্যান্য',
];

const JOB_TYPES = [
  'সব ধরন',
  'ফুল-টাইম',
  'চুক্তিভিত্তিক',
  'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
  'বিদেশ যাত্রা',
];
const SAVED_JOBS_KEY = 'ttc_saved_jobs_v1';

interface JobsPageProps {
  currentPath: string;
  initialJobId?: string;
  initialCircularId?: string;
  initialTab?: 'browse' | 'circulars' | 'track' | 'employer';
  onNavigate: (path: string) => void;
}

export function JobsPage({
  currentPath,
  initialJobId,
  initialCircularId,
  initialTab,
  onNavigate,
}: JobsPageProps) {
  const settings = useSiteSettings();
  const [activeTab, setActiveTab] = useState<'browse' | 'circulars' | 'track' | 'employer'>(
    initialTab || 'browse'
  );
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [jobCirculars, setJobCirculars] = useState<JobCircularRecord[]>([]);
  const [viewingCircular, setViewingCircular] = useState<JobCircularRecord | null>(null);
  const [jobStats, setJobStats] = useState<JobPortalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('সব');
  const [jobTypeFilter, setJobTypeFilter] = useState('সব ধরন');
  const [search, setSearch] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [savedJobIds, setSavedJobIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_JOBS_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });
  const [detailJob, setDetailJob] = useState<JobPosting | null>(null);

  // Post selection -> PDF application form flow
  const [applyStep, setApplyStep] = useState<'select' | 'form' | 'submitted'>('select');
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [activeJobForForm, setActiveJobForForm] = useState<JobPosting | null>(null);
  const [submittedApp, setSubmittedApp] = useState<JobApplication | null>(null);

  // Track applications state
  const [trackMobile, setTrackMobile] = useState('');
  const [trackAppId, setTrackAppId] = useState('');
  const [trackedApps, setTrackedApps] = useState<JobApplication[] | null>(null);
  const [tracking, setTracking] = useState(false);
  const [viewingDocApp, setViewingDocApp] = useState<JobApplication | null>(null);

  // Post-submission document upload modal state
  const [editingDocsApp, setEditingDocsApp] = useState<JobApplication | null>(null);
  const [editPhotoData, setEditPhotoData] = useState('');
  const [editSignatureData, setEditSignatureData] = useState('');
  const [editDocuments, setEditDocuments] = useState<JobDocumentAttachment[]>([]);
  const [savingDocs, setSavingDocs] = useState(false);

  // Employer job request form & tracking state
  const [empCompany, setEmpCompany] = useState('');
  const [empPerson, setEmpPerson] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empTitle, setEmpTitle] = useState('');
  const [empLocation, setEmpLocation] = useState('');
  const [empCategory, setEmpCategory] = useState('ড্রাইভিং ও অটোমোবাইল');
  const [empType, setEmpType] = useState('ফুল-টাইম');
  const [empSalary, setEmpSalary] = useState('');
  const [empVacancies, setEmpVacancies] = useState('3');
  const [empDeadline, setEmpDeadline] = useState('2027-02-28');
  const [empCourse, setEmpCourse] = useState('ড্রাইভিং উইথ অটোমেকানিক্স');
  const [empDesc, setEmpDesc] = useState('');
  const [empSubmitting, setEmpSubmitting] = useState(false);

  const [empTrackMobile, setEmpTrackMobile] = useState('');
  const [empTrackedReqs, setEmpTrackedReqs] = useState<EmployerJobRequest[] | null>(null);
  const [empTracking, setEmpTracking] = useState(false);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const runTrackLookup = useCallback(async (cleanMobile: string, appIdQuery?: string) => {
    setTracking(true);
    try {
      const params = new URLSearchParams({ mobile: cleanMobile });
      if (appIdQuery && appIdQuery.trim()) {
        params.set('appId', appIdQuery.trim());
      }
      const res = await fetch(`/api/jobs/track?${params.toString()}`);
      const json = (await res.json()) as { applications?: JobApplication[] };
      setTrackedApps(json.applications || []);
    } catch {
      setTrackedApps([]);
    } finally {
      setTracking(false);
    }
  }, []);

  useEffect(() => {
    const parsed = new URL(currentPath, window.location.origin);
    const mobileParam = (parsed.searchParams.get('mobile') || '').replace(/[^0-9]/g, '');
    const appIdParam = (parsed.searchParams.get('appId') || '').trim();
    if (mobileParam.length === 11 && mobileParam.startsWith('01')) {
      setTrackMobile(mobileParam);
      setTrackAppId(appIdParam);
      setActiveTab('track');
      void runTrackLookup(mobileParam, appIdParam);
    }
  }, [currentPath, runTrackLookup]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch('/api/jobs').then((res) => res.json()).catch(() => ({})) as Promise<{
        jobs?: JobPosting[];
        jobCirculars?: JobCircularRecord[];
        stats?: JobPortalStats;
      }>,
      loadCloudJobsAndCirculars(),
    ])
      .then(([data, cloud]) => {
        if (!active) return;
        const mergeList = <T extends { id: string }>(local: T[], remote: T[]): T[] => {
          if (remote.length === 0) return local;
          const localMap = new Map(local.map((i) => [i.id, i]));
          return remote.map((r) => (localMap.has(r.id) ? { ...localMap.get(r.id)!, ...r } : r));
        };
        const list = mergeList(data.jobs || [], cloud.jobs.filter((j) => j.active));
        const circList = mergeList(
          data.jobCirculars || [],
          cloud.jobCirculars.filter((c) => c.active)
        );
        setJobs(list);
        setJobCirculars(circList);
        if (data.stats) setJobStats({ ...data.stats, totalJobs: list.length });
        if (list.length > 0) {
          setSelectedPostId((prev) => prev || list[0].id);
        }
        if (initialCircularId) {
          const matchedCirc = circList.find((c) => c.id === initialCircularId);
          if (matchedCirc) {
            setViewingCircular(matchedCirc);
          }
        }
        if (initialJobId) {
          const found = list.find((j) => j.id === initialJobId);
          if (found) {
            setSelectedPostId(found.id);
            setActiveJobForForm(found);
            setApplyStep('form');
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialJobId, initialCircularId]);

  function toggleBookmarkJob(id: string) {
    setSavedJobIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write error
      }
      return next;
    });
  }

  function startApplication(job: JobPosting) {
    setDetailJob(null);
    setViewingCircular(null);
    setSelectedPostId(job.id);
    setActiveJobForForm(job);
    setApplyStep('form');
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyFromCircularPosition(circular: JobCircularRecord, pos: JobCircularPosition) {
    const linked = pos.linkedJobId ? jobs.find((j) => j.id === pos.linkedJobId) : undefined;
    if (linked) {
      startApplication(linked);
      return;
    }
    const fallbackJob: JobPosting = {
      id: pos.linkedJobId || `circjob-${circular.id}-${pos.id}`,
      title: `${pos.postTitle} (${pos.tradeName})`,
      company: circular.issuingOffice,
      location: circular.officeAddress,
      category: pos.category || 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
      jobType: pos.jobType || 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
      salary: pos.honorariumOrSalary || 'বিজ্ঞপ্তি অনুযায়ী',
      vacancies: Number(pos.vacancies) || 1,
      deadline: circular.deadline,
      requiredCourse: pos.tradeName,
      description: `${circular.title} (স্মারক: ${circular.memoNo})। শিক্ষাগত ও কারিগরি যোগ্যতা: ${pos.qualificationLines.join(' ')}`,
      active: true,
      createdAt: circular.createdAt,
      circularId: circular.id,
      memoNo: circular.memoNo,
      qualification: pos.qualificationLines.join(' | '),
      circularPdfUrl: circular.pdfUrl,
      applicationMode: 'অনলাইন ও সরাসরি',
    };
    startApplication(fallbackJob);
  }

  async function handleNextFromPosts() {
    const chosen = jobs.find((j) => j.id === selectedPostId);
    if (!chosen) {
      await Swal.fire({
        icon: 'warning',
        title: 'পদ নির্বাচন করুন',
        text: 'আবেদন ফরম পূরণ করতে তালিকা থেকে একটি পদ নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    startApplication(chosen);
  }

  async function handleTrackSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = trackMobile.replace(/[^0-9]/g, '');
    if (clean.length !== 11 || !clean.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক নম্বর দিন',
        text: 'আবেদনে ব্যবহৃত ১১ ডিজিটের মোবাইল নম্বর দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    await runTrackLookup(clean, trackAppId);
  }

  function openPostDocUploader(app: JobApplication) {
    setEditingDocsApp(app);
    setEditPhotoData(app.photoData || '');
    setEditSignatureData(app.signatureData || '');
    setEditDocuments(app.documents ? [...app.documents] : []);
  }

  async function handleSavePostDocuments() {
    if (!editingDocsApp) return;
    setSavingDocs(true);
    try {
      const res = await fetch(`/api/jobs/track/${encodeURIComponent(editingDocsApp.id)}/documents`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: editingDocsApp.mobile,
          photoData: editPhotoData || undefined,
          signatureData: editSignatureData || undefined,
          documents: editDocuments,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        message?: string;
        application?: JobApplication;
      };
      if (res.ok && json.status === 'success' && json.application) {
        const updatedApp = json.application;
        setTrackedApps((prev) =>
          prev ? prev.map((a) => (a.id === updatedApp.id ? updatedApp : a)) : [updatedApp]
        );
        if (submittedApp && submittedApp.id === updatedApp.id) {
          setSubmittedApp(updatedApp);
        }
        setEditingDocsApp(null);
        await Swal.fire({
          icon: 'success',
          title: 'ডকুমেন্ট আপডেট হয়েছে',
          text: 'আপনার ছবি, স্বাক্ষর ও সংযুক্ত কাগজপত্র সফলভাবে সংরক্ষিত হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'আপডেট ব্যর্থ',
          text: json.message || 'ডকুমেন্ট আপলোড করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'নেটওয়ার্ক সমস্যা',
        text: 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSavingDocs(false);
    }
  }

  async function handleWithdrawApplication(app: JobApplication) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'আবেদন প্রত্যাহার করবেন?',
      text: `${app.jobTitle} (${app.id}) পদের আবেদনটি বাতিল হিসেবে চিহ্নিত হবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, প্রত্যাহার করুন',
      cancelButtonText: 'থাক',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;

    const res = await fetch(`/api/jobs/track/${encodeURIComponent(app.id)}/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: app.mobile }),
    });
    const json = (await res.json()) as {
      status: string;
      message?: string;
      application?: JobApplication;
    };
    if (res.ok && json.status === 'success' && json.application) {
      const updated = json.application;
      setTrackedApps((prev) =>
        prev ? prev.map((a) => (a.id === updated.id ? updated : a)) : prev
      );
      await Swal.fire({
        icon: 'success',
        title: 'আবেদন প্রত্যাহার হয়েছে',
        confirmButtonColor: '#0c3b2e',
      });
    } else {
      await Swal.fire({
        icon: 'error',
        title: 'প্রত্যাহার করা যায়নি',
        text: json.message || 'শুধুমাত্র অপেক্ষমাণ আবেদন প্রত্যাহার করা যায়।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleEmployerTrack(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = empTrackMobile.replace(/[^0-9]/g, '');
    if (clean.length !== 11 || !clean.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক নম্বর দিন',
        text: 'অনুরোধে ব্যবহৃত ১১ ডিজিটের মোবাইল নম্বর দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setEmpTracking(true);
    try {
      const res = await fetch(`/api/employer/track?mobile=${encodeURIComponent(clean)}`);
      const json = (await res.json()) as { requests?: EmployerJobRequest[] };
      setEmpTrackedReqs(json.requests || []);
    } catch {
      setEmpTrackedReqs([]);
    } finally {
      setEmpTracking(false);
    }
  }

  async function handleEmployerSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = empMobile.replace(/[^0-9]/g, '');
    if (clean.length !== 11 || !clean.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'ভুল মোবাইল নম্বর',
        text: 'যোগাযোগের জন্য ১১ ডিজিটের সঠিক মোবাইল নম্বর দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setEmpSubmitting(true);
    try {
      const res = await fetch('/api/employer/job-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: empCompany,
          contactPerson: empPerson,
          contactMobile: clean,
          contactEmail: empEmail,
          title: empTitle,
          location: empLocation,
          category: empCategory,
          jobType: empType,
          salary: empSalary,
          vacancies: Number(empVacancies),
          deadline: empDeadline,
          requiredCourse: empCourse,
          description: empDesc,
        }),
      });
      const json = (await res.json()) as { status: string; message?: string };
      if (res.ok && json.status === 'success') {
        setEmpTrackMobile(clean);
        setEmpCompany('');
        setEmpPerson('');
        setEmpMobile('');
        setEmpEmail('');
        setEmpTitle('');
        setEmpLocation('');
        setEmpSalary('');
        setEmpDesc('');
        await Swal.fire({
          icon: 'success',
          title: 'চাকরির অনুরোধ গৃহীত হয়েছে',
          text: 'টিটিসি প্লেসমেন্ট সেল যাচাই করে বিজ্ঞপ্তিটি পোর্টালে প্রকাশ করবে। নিচে মোবাইল নম্বর দিয়ে অবস্থা ট্র্যাক করতে পারবেন।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'অনুরোধ জমা দেওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setEmpSubmitting(false);
    }
  }

  const filteredJobs = jobs.filter((j) => {
    const matchesCat = category === 'সব' || j.category === category;
    const matchesType = jobTypeFilter === 'সব ধরন' || j.jobType === jobTypeFilter;
    const matchesSaved = !onlySaved || savedJobIds.includes(j.id);
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      j.title.toLowerCase().includes(q) ||
      j.company.toLowerCase().includes(q) ||
      j.location.toLowerCase().includes(q) ||
      j.requiredCourse.toLowerCase().includes(q);
    return matchesCat && matchesType && matchesSaved && matchesQ;
  });

  return (
    <>
      <div className="no-print">
        <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />
      </div>

      <main className="portal-container">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, ease: EASE_SMOOTH }}
          className="intro no-print"
        >
          <h1>{settings.instituteNameBn} — জব ও কর্মসংস্থান সেবা পোর্টাল</h1>
          <p>
            পদ নির্বাচন করে অনলাইন আবেদন ফরম পূরণ, ডকুমেন্ট সংযুক্তি, আবেদনপত্র প্রিন্ট/PDF ডাউনলোড এবং নিয়োগদাতা সেবা
          </p>
        </motion.section>

        {/* Live Job Placement Stats Strip */}
        {jobStats && (
          <section className="no-print" aria-label="জব পোর্টাল পরিসংখ্যান">
            <StaggerGrid className="grid grid-cols-1 sm:grid-cols-3 gap-3" stagger={0.07}>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-xl p-3.5 card-hover-lift">
                <p className="text-[11px] font-semibold text-[var(--muted)]">সক্রিয় চাকরির বিজ্ঞপ্তি</p>
                <p className="text-xl font-extrabold text-[var(--green-900)] tabular-nums mt-0.5">
                  <AnimatedNumber value={jobStats.totalJobs} suffix="টি" /> (
                  <AnimatedNumber value={jobStats.totalVacancies} suffix=" শূন্য পদ" />)
                </p>
              </StaggerItem>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-xl p-3.5 card-hover-lift">
                <p className="text-[11px] font-semibold text-[var(--muted)]">শর্টলিস্ট ও সাক্ষাৎকার</p>
                <p className="text-xl font-extrabold text-[var(--green-700)] tabular-nums mt-0.5">
                  <AnimatedNumber
                    value={jobStats.shortlistedCount + jobStats.interviewCount}
                    suffix=" জন"
                  />
                </p>
              </StaggerItem>
              <StaggerItem className="bg-white border border-[var(--line)] rounded-xl p-3.5 card-hover-lift">
                <p className="text-[11px] font-semibold text-[var(--muted)]">সফল কর্মসংস্থান</p>
                <p className="text-xl font-extrabold text-[var(--ok)] tabular-nums mt-0.5">
                  <AnimatedNumber value={jobStats.placedCount} suffix=" জন" />
                </p>
              </StaggerItem>
            </StaggerGrid>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="inline-flex flex-wrap bg-[#eef1ec] p-1 rounded-xl gap-1">
            {(
              [
                { id: 'browse', label: `পদ নির্বাচন ও আবেদন (${jobs.length})` },
                { id: 'circulars', label: `অফিশিয়াল নিয়োগ বিজ্ঞপ্তি (${jobCirculars.length})` },
                { id: 'track', label: 'আমার জব আবেদন ও ডকুমেন্ট ট্র্যাক' },
                { id: 'employer', label: 'নিয়োগদাতা: চাকরি পোস্ট' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === 'circulars') setApplyStep('select');
                  }}
                  className={`relative z-10 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer border-0 transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[var(--green-900)]' : 'bg-transparent text-[var(--muted)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="jobs-main-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-sm -z-10"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'browse' && applyStep === 'select' && (
            <div className="input-group-custom w-full sm:w-72">
              <span className="prefix-tag">
                <i className="bi bi-search" aria-hidden="true"></i>
              </span>
              <input
                type="text"
                className="input-clean py-2 text-sm"
                placeholder="পদ, কোম্পানি, ট্রেড বা স্থান..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {activeTab === 'browse' && applyStep === 'select' && (
          <>
            {/* Featured Official Circulars Strip */}
            {jobCirculars.length > 0 && (
              <section className="space-y-2.5">
                {jobCirculars.map((circ) => {
                  const totalVac = circ.positions.reduce(
                    (sum, p) => sum + (Number(p.vacancies) || 1),
                    0
                  );
                  return (
                    <div
                      key={circ.id}
                      className="border border-[#b6dfc7] bg-[#f4fbf7] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 card-hover-lift"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-extrabold text-[var(--green-900)] tabular-nums">
                          অফিশিয়াল নিয়োগ বিজ্ঞপ্তি · স্মারক: {circ.memoNo} · প্রকাশ:{' '}
                          {circ.publishDateBn} · শেষ তারিখ: {circ.deadlineBn || circ.deadline}
                        </p>
                        <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink)] leading-snug">
                          {circ.title}
                        </h2>
                        <p className="text-xs text-[#2d3a34] tabular-nums">
                          {circ.issuingOffice} ({circ.officeAddress}) · {circ.positions.length}টি ক্যাটাগরিতে{' '}
                          <strong>{totalVac}টি</strong> শূন্য পদ
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingCircular(circ)}
                          className="px-4 py-2.5 rounded-xl bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <i className="bi bi-file-earmark-richtext-fill" aria-hidden="true"></i>
                          বিজ্ঞপ্তি ও মূল PDF দেখুন ({circ.positions.length} পদ)
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('circulars')}
                          className="px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          সকল সার্কুলার
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Teletalk-Style Available Posts Selector Box */}
            <section className="bg-white border border-[var(--line)] rounded-2xl p-5 sm:p-7 shadow-sm">
              <div className="relative border border-[#9ba69e] rounded-lg pt-7 pb-5 px-4 sm:px-6 mt-2">
                <div className="absolute -top-4 left-4 bg-[#14634a] text-white text-xs sm:text-sm font-bold px-5 py-1.5 rounded-full shadow-xs">
                  Available Posts
                </div>

                {loading ? (
                  <PortalLoader
                    mode="inline"
                    label="পদের তালিকা লোড হচ্ছে..."
                    emblemUrl={settings.faviconUrl || settings.govtSealUrl}
                  />
                ) : jobs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--muted)]">
                    বর্তমানে কোনো সক্রিয় পদ নেই।
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {jobs.map((job, idx) => {
                        const checked = selectedPostId === job.id;
                        return (
                          <label
                            key={job.id}
                            className={`flex items-start sm:items-center gap-3 px-3.5 py-2.5 rounded cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#e3efe8]'
                                : idx % 2 === 0
                                  ? 'bg-[#f1f2f0] hover:bg-[#e8ece9]'
                                  : 'bg-[#f8f9f7] hover:bg-[#e8ece9]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="availableJobPost"
                              value={job.id}
                              checked={checked}
                              onChange={() => setSelectedPostId(job.id)}
                              className="w-4 h-4 mt-1 sm:mt-0 accent-[#1d5bd6] shrink-0 cursor-pointer"
                            />
                            <div className="text-sm font-semibold text-[var(--ink)] leading-snug flex-1">
                              <span>{job.title}</span>{' '}
                              <span className="text-[var(--muted)] font-normal">
                                [{job.company} · {job.location} · পদ: {job.vacancies}টি]
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    <div className="mt-4 bg-[#f1f2f0] py-2.5 flex justify-center rounded">
                      <button
                        type="button"
                        onClick={() => void handleNextFromPosts()}
                        className="min-w-[140px] px-8 py-2 rounded bg-[#14634a] hover:bg-[#0c3b2e] text-white text-sm font-bold border-0 cursor-pointer transition-colors"
                      >
                        Next
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Category, Job Type & Bookmark Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {JOB_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`relative z-10 px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-white border-transparent'
                          : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="jobs-cat-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 bg-[var(--green-900)] rounded-lg -z-10"
                        />
                      )}
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="চাকরির ধরন ফিল্টার"
                  value={jobTypeFilter}
                  onChange={(e) => setJobTypeFilter(e.target.value)}
                  className="border border-[var(--line)] rounded-lg bg-white px-3 py-2 text-xs font-bold text-[var(--ink)]"
                >
                  {JOB_TYPES.map((jt) => (
                    <option key={jt} value={jt}>
                      {jt}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setOnlySaved((s) => !s)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    onlySaved
                      ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                      : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                  }`}
                >
                  <i
                    className={`bi ${onlySaved ? 'bi-bookmark-fill' : 'bi-bookmark'}`}
                    aria-hidden="true"
                  ></i>
                  <span>সংরক্ষিত ({savedJobIds.length})</span>
                </button>
              </div>
            </div>

            {!loading && filteredJobs.length === 0 ? (
              <div className="card-box text-center py-10 space-y-2">
                <p className="font-bold text-[var(--ink)]">কোনো চাকরির বিজ্ঞপ্তি পাওয়া যায়নি</p>
                <p className="text-xs text-[var(--muted)]">অন্য ক্যাটাগরি বা কীওয়ার্ড দিয়ে খুঁজুন।</p>
              </div>
            ) : (
              <StaggerGrid className="grid md:grid-cols-2 gap-4" stagger={0.06}>
                {filteredJobs.map((job) => {
                  const isSaved = savedJobIds.includes(job.id);
                  const linkedCircular = job.circularId
                    ? jobCirculars.find((c) => c.id === job.circularId)
                    : undefined;
                  return (
                    <StaggerItem key={job.id} className="h-full">
                    <article className="card-box flex flex-col justify-between gap-4 h-full card-hover-lift">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--muted)]">
                            {job.category} · {job.jobType} · শেষ তারিখ: {job.deadline}
                          </p>
                          <button
                            type="button"
                            aria-label={isSaved ? 'বুকমার্ক সরান' : 'চাকরি সংরক্ষণ করুন'}
                            onClick={() => toggleBookmarkJob(job.id)}
                            className={`px-2 py-1 rounded-lg border text-xs font-bold cursor-pointer shrink-0 ${
                              isSaved
                                ? 'border-[var(--green-700)] bg-[var(--green-50)] text-[var(--green-900)]'
                                : 'border-[var(--line)] bg-white text-[var(--muted)]'
                            }`}
                          >
                            <i
                              className={`bi ${isSaved ? 'bi-bookmark-fill' : 'bi-bookmark'}`}
                              aria-hidden="true"
                            ></i>
                          </button>
                        </div>
                        <h2 className="text-lg font-extrabold text-[var(--ink)] leading-snug">
                          {job.title}
                        </h2>
                        <p className="text-sm font-bold text-[var(--green-700)]">
                          {job.company} · {job.location}
                        </p>
                        {job.memoNo && (
                          <p className="text-[11px] font-bold text-[var(--green-900)] tabular-nums">
                            স্মারক নং: {job.memoNo}
                          </p>
                        )}
                        <p className="text-sm text-[#2d3a34] leading-relaxed">{job.description}</p>
                        {job.qualification && (
                          <p className="text-xs text-[#2d3a34] bg-[#f8faf7] border border-[var(--line)] rounded-lg px-3 py-2">
                            <strong className="text-[var(--green-900)]">শিক্ষাগত যোগ্যতা:</strong>{' '}
                            {job.qualification}
                          </p>
                        )}

                        <div className="pt-2 border-t border-[#eef1ec] grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-[var(--muted)] block">বেতন ও ভাতা</span>
                            <span className="font-bold text-[var(--ink)] tabular-nums">
                              {job.salary}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--muted)] block">খালি পদ ও যোগ্যতা</span>
                            <span className="font-bold text-[var(--ink)] tabular-nums">
                              {job.vacancies}টি · {job.requiredCourse}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {linkedCircular && (
                          <button
                            type="button"
                            onClick={() => setViewingCircular(linkedCircular)}
                            className="px-3.5 py-2.5 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                          >
                            <i className="bi bi-file-earmark-pdf-fill mr-1 text-[var(--bad)]" aria-hidden="true"></i>
                            মূল সার্কুলার
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailJob(job)}
                          className="px-4 py-3 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap"
                        >
                          বিস্তারিত দেখুন
                        </button>
                        <button
                          type="button"
                          onClick={() => startApplication(job)}
                          className="btn-search py-3 text-sm flex-1"
                        >
                          <i className="bi bi-file-earmark-text-fill" aria-hidden="true"></i> এই পদে আবেদন ফরম পূরণ করুন
                        </button>
                      </div>
                    </article>
                    </StaggerItem>
                  );
                })}
              </StaggerGrid>
            )}
          </>
        )}

        {activeTab === 'browse' && applyStep === 'form' && activeJobForForm && (
          <JobApplicationForm
            job={activeJobForForm}
            onBack={() => setApplyStep('select')}
            onSubmitted={(app) => {
              setSubmittedApp(app);
              setTrackMobile(app.mobile);
              setApplyStep('submitted');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeTab === 'browse' && applyStep === 'submitted' && submittedApp && (
          <section className="space-y-4">
            <div className="no-print bg-[var(--ok-bg)] border border-[#b6dfc7] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[var(--ok)] uppercase">
                  আবেদন সফলভাবে গৃহীত হয়েছে · Applicant&apos;s Copy প্রস্তুত
                </p>
                <p className="text-sm font-bold text-[var(--ink)] mt-0.5">
                  আবেদন আইডি: <span className="tabular-nums">{submittedApp.id}</span> · ট্র্যাকিং পিন:{' '}
                  <span className="tabular-nums">{submittedApp.trackingPin || '—'}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('track');
                    void runTrackLookup(submittedApp.mobile, submittedApp.id);
                  }}
                  className="px-4 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                >
                  আবেদন ট্র্যাক ও ডকুমেন্ট আপলোডে যান
                </button>
                <button
                  type="button"
                  onClick={() => setApplyStep('select')}
                  className="px-4 py-2 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  অন্য পদে যান
                </button>
              </div>
            </div>

            <JobApplicationDocumentView application={submittedApp} titlePrefix="Applicant's Copy" />
          </section>
        )}

        {activeTab === 'circulars' && (
          <section className="space-y-4">
            <div className="card-box">
              <h2 className="card-heading">অফিশিয়াল নিয়োগ বিজ্ঞপ্তি ও সার্কুলার বোর্ড</h2>
              <p className="card-sub mb-0">
                সরকারি / টিটিসি কর্তৃক প্রকাশিত পূর্ণাঙ্গ নিয়োগ বিজ্ঞপ্তি (স্মারক নম্বর, শর্তাবলী ও মূল PDF সংযুক্তিসহ) দেখুন এবং যেকোনো পদের সরাসরি আবেদন করুন।
              </p>
            </div>

            {loading ? (
              <div className="card-box">
                <PortalLoader
                  mode="section"
                  label="অফিশিয়াল নিয়োগ বিজ্ঞপ্তি লোড হচ্ছে..."
                  emblemUrl={settings.faviconUrl || settings.govtSealUrl}
                  instituteName={settings.instituteNameBn}
                />
              </div>
            ) : jobCirculars.length === 0 ? (
              <div className="card-box py-10 text-center space-y-2">
                <p className="font-bold text-[var(--ink)]">বর্তমানে কোনো অফিশিয়াল নিয়োগ বিজ্ঞপ্তি নেই</p>
                <p className="text-xs text-[var(--muted)]">
                  নতুন সার্কুলার প্রকাশিত হলে এখানে স্মারক ও আবেদনযোগ্য পদসহ দেখা যাবে।
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {jobCirculars.map((circ) => {
                  const totalVacancies = circ.positions.reduce(
                    (sum, p) => sum + (Number(p.vacancies) || 1),
                    0
                  );
                  const hasSafePdf = Boolean(
                    circ.pdfUrl &&
                      ((circ.pdfUrl.startsWith('/assets/') && !circ.pdfUrl.includes('..')) ||
                        circ.pdfUrl.startsWith('data:application/pdf') ||
                        circ.pdfUrl.startsWith('data:image/'))
                  );
                  return (
                    <article key={circ.id} className="card-box space-y-4 card-hover-lift">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
                        <div className="space-y-1">
                          <p className="text-xs font-extrabold text-[var(--green-900)]">
                            {circ.issuingAuthority} · {circ.issuingOffice}
                          </p>
                          <h3 className="text-lg sm:text-xl font-extrabold text-[var(--ink)]">
                            {circ.title}
                          </h3>
                          <p className="text-xs text-[var(--muted)] tabular-nums">
                            স্মারক নং: <strong>{circ.memoNo}</strong> · প্রকাশ: {circ.publishDateBn} · শেষ তারিখ:{' '}
                            <strong className="text-[var(--bad)]">{circ.deadlineBn || circ.deadline}</strong>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {hasSafePdf && (
                            <a
                              href={circ.pdfUrl}
                              download={circ.pdfFileName || `${circ.id}.pdf`}
                              className="px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <i className="bi bi-file-earmark-pdf-fill text-[var(--bad)]" aria-hidden="true"></i>
                              মূল PDF ডাউনলোড
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setViewingCircular(circ)}
                            className="px-4 py-2.5 rounded-xl bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <i className="bi bi-eye-fill" aria-hidden="true"></i>
                            পূর্ণাঙ্গ বিজ্ঞপ্তি ও আবেদন ({circ.positions.length} পদ / {totalVacancies} শূন্য পদ)
                          </button>
                        </div>
                      </div>

                      <p className="text-sm text-[#2d3a34] leading-relaxed">{circ.introText}</p>

                      <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                        <table className="w-full text-xs text-left border-collapse">
                          <thead className="bg-[#f4fbf7] text-[var(--green-900)] border-b border-[var(--line)]">
                            <tr>
                              <th className="py-2.5 px-3 font-extrabold">ক্রমিক</th>
                              <th className="py-2.5 px-3 font-extrabold">পদের নাম ও ট্রেড</th>
                              <th className="py-2.5 px-3 font-extrabold text-center">পদ সংখ্যা</th>
                              <th className="py-2.5 px-3 font-extrabold">সম্মানী / বেতন</th>
                              <th className="py-2.5 px-3 font-extrabold text-right">আবেদন</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#eef1ec]">
                            {circ.positions.map((pos) => (
                              <tr key={pos.id} className="hover:bg-[#fafbf9]">
                                <td className="py-2.5 px-3 font-bold tabular-nums">{pos.slNo}</td>
                                <td className="py-2.5 px-3">
                                  <p className="font-bold text-[var(--ink)]">{pos.postTitle}</p>
                                  <p className="text-[11px] text-[var(--muted)]">{pos.tradeName}</p>
                                </td>
                                <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                                  {pos.vacancies}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums">
                                  {pos.honorariumOrSalary || 'বিজ্ঞপ্তি অনুযায়ী'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => applyFromCircularPosition(circ, pos)}
                                    className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap"
                                  >
                                    আবেদন করুন
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'track' && (
          <section className="card-box space-y-5">
            <div className="no-print">
              <h2 className="card-heading">জব আবেদনের অবস্থা, আবেদনপত্র ও ডকুমেন্ট ট্র্যাক</h2>
              <p className="card-sub mb-0">
                চাকরির আবেদনের সময় ব্যবহৃত ১১ ডিজিটের মোবাইল নম্বর দিন। এখান থেকে আপনার সম্পূর্ণ আবেদনপত্র দেখতে, PDF ডাউনলোড করতে এবং নতুন বা বাদ পড়া ডকুমেন্ট আপলোড করতে পারবেন।
              </p>
            </div>

            <form
              onSubmit={(e) => void handleTrackSearch(e)}
              className="no-print flex flex-col sm:flex-row gap-3"
            >
              <div className="input-group-custom min-w-0 flex-1">
                <span className="prefix-tag">
                  <i className="bi bi-telephone-fill" aria-hidden="true"></i>
                </span>
                <input
                  type="tel"
                  className="input-clean min-w-0"
                  placeholder="মোবাইল নম্বর (01XXXXXXXXX)"
                  maxLength={16}
                  inputMode="tel"
                  value={trackMobile}
                  onChange={(e) => setTrackMobile(sanitizePhoneInput(e.target.value))}
                />
              </div>
              <input
                type="text"
                className="form-control sm:w-52 text-sm"
                placeholder="আবেদন আইডি (ঐচ্ছিক: ja-...)"
                value={trackAppId}
                onChange={(e) => setTrackAppId(e.target.value)}
              />
              <button
                type="submit"
                disabled={tracking}
                className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
              >
                {tracking ? 'খোঁজা হচ্ছে...' : 'অবস্থা ও আবেদনপত্র দেখুন'}
              </button>
            </form>

            {trackedApps !== null && (
              <div className="space-y-4 pt-2 border-t border-[var(--line)] no-print">
                {trackedApps.length === 0 ? (
                  <p className="text-sm text-[var(--muted)] py-4 text-center">
                    এই মোবাইল নম্বরে কোনো চাকরির আবেদন পাওয়া যায়নি।
                  </p>
                ) : (
                  trackedApps.map((app) => {
                    const docsCount = app.documents?.length || 0;
                    return (
                      <div
                        key={app.id}
                        className="border border-[var(--line)] rounded-xl p-4 sm:p-5 bg-[#fafbf9] space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div>
                            <h3 className="font-extrabold text-base text-[var(--ink)]">{app.jobTitle}</h3>
                            <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                              {app.company} · আবেদনকারী: {app.applicantNameBn || app.applicantName}{' '}
                              {app.ttcRoll ? `· রোল: ${app.ttcRoll}` : ''} · আইডি: {app.id} · তারিখ: {app.appliedAt}
                            </p>
                            <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                              সংযুক্ত ডকুমেন্ট: <strong>{docsCount}টি</strong>
                              {app.photoData ? ' · ছবি সংযুক্ত' : ''}
                              {app.signatureData ? ' · স্বাক্ষর সংযুক্ত' : ''}
                              {app.trackingPin ? ` · ট্র্যাকিং পিন: ${app.trackingPin}` : ''}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-extrabold whitespace-nowrap shrink-0 ${
                              app.status === 'নিয়োগপ্রাপ্ত'
                                ? 'text-[var(--ok)]'
                                : app.status === 'বাতিল'
                                  ? 'text-[var(--bad)]'
                                  : 'text-[var(--green-900)]'
                            }`}
                          >
                            অবস্থা: {app.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-bold text-center pt-1">
                          {(['আবেদন গৃহীত', 'শর্টলিস্টেড', 'সাক্ষাৎকার', 'নিয়োগপ্রাপ্ত'] as const).map(
                            (step, idx) => {
                              const order = ['আবেদন গৃহীত', 'শর্টলিস্টেড', 'সাক্ষাৎকার', 'নিয়োগপ্রাপ্ত'];
                              const curIdx = order.indexOf(app.status);
                              const active = app.status !== 'বাতিল' && curIdx >= idx;
                              return (
                                <div
                                  key={step}
                                  className={`py-1.5 rounded border ${
                                    active
                                      ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                                      : 'bg-white text-[var(--muted)] border-[var(--line)]'
                                  }`}
                                >
                                  {step}
                                </div>
                              );
                            }
                          )}
                        </div>

                        {(app.interviewDate || app.interviewVenue || app.adminRemarks) && (
                          <div className="border border-dashed border-[var(--green-700)] bg-[#eef7f2] rounded-lg p-3 text-xs space-y-1">
                            <p className="font-extrabold text-[var(--green-900)]">
                              <i className="bi bi-calendar-check-fill mr-1.5" aria-hidden="true"></i>
                              সাক্ষাৎকার ও প্রশাসনিক নির্দেশনা
                            </p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                              {app.interviewDate && <span>তারিখ: <strong>{app.interviewDate}</strong></span>}
                              {app.interviewTime && <span>সময়: <strong>{app.interviewTime}</strong></span>}
                              {app.interviewVenue && <span>স্থান: <strong>{app.interviewVenue}</strong></span>}
                            </div>
                            {app.adminRemarks && (
                              <p className="text-[#2d3a34]">মন্তব্য: {app.adminRemarks}</p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setViewingDocApp(app)}
                            className="px-4 py-2 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <i className="bi bi-file-earmark-richtext-fill" aria-hidden="true"></i>
                            পূর্ণাঙ্গ আবেদনপত্র দেখুন ও PDF ডাউনলোড করুন
                          </button>

                          <button
                            type="button"
                            onClick={() => openPostDocUploader(app)}
                            className="px-4 py-2 rounded-lg border border-[var(--green-700)] bg-white hover:bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <i className="bi bi-cloud-arrow-up-fill" aria-hidden="true"></i>
                            ডকুমেন্ট আপলোড / আপডেট করুন
                          </button>

                          {app.status === 'আবেদন গৃহীত' && (
                            <button
                              type="button"
                              onClick={() => void handleWithdrawApplication(app)}
                              className="px-3.5 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <i className="bi bi-x-circle" aria-hidden="true"></i>
                              আবেদন প্রত্যাহার
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        )}

        {activeTab === 'employer' && (
          <div className="space-y-5">
            <section className="card-box space-y-4">
              <div>
                <h2 className="card-heading">নিয়োগদাতা কর্নার — কর্মী নিয়োগের বিজ্ঞপ্তি দিন</h2>
                <p className="card-sub mb-0">
                  ফেঞ্চুগঞ্জ টিটিসি’র দক্ষ চালক, মেকানিক, ইলেকট্রিশিয়ান ও ওয়েল্ডার নিয়োগ দিতে তথ্য পূরণ করুন। প্লেসমেন্ট সেল যাচাই করে বিজ্ঞপ্তিটি প্রকাশ করবে।
                </p>
              </div>

              <form onSubmit={(e) => void handleEmployerSubmit(e)} className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="form-label" htmlFor="eComp">
                    প্রতিষ্ঠানের নাম <span className="req">*</span>
                  </label>
                  <input
                    id="eComp"
                    type="text"
                    required
                    className="form-control"
                    value={empCompany}
                    onChange={(e) => setEmpCompany(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="ePerson">
                    যোগাযোগকারীর নাম ও পদবী <span className="req">*</span>
                  </label>
                  <input
                    id="ePerson"
                    type="text"
                    required
                    className="form-control"
                    value={empPerson}
                    onChange={(e) => setEmpPerson(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="eMob">
                    মোবাইল নম্বর <span className="req">*</span>
                  </label>
                  <input
                    id="eMob"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={16}
                    placeholder="01XXXXXXXXX"
                    className="form-control"
                    value={empMobile}
                    onChange={(e) => setEmpMobile(sanitizePhoneInput(e.target.value))}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="eEmail">
                    ইমেইল (যদি থাকে)
                  </label>
                  <input
                    id="eEmail"
                    type="email"
                    className="form-control"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="eTitle">
                    পদের নাম <span className="req">*</span>
                  </label>
                  <input
                    id="eTitle"
                    type="text"
                    required
                    className="form-control"
                    value={empTitle}
                    onChange={(e) => setEmpTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="eLoc">
                    কর্মস্থল <span className="req">*</span>
                  </label>
                  <input
                    id="eLoc"
                    type="text"
                    required
                    className="form-control"
                    value={empLocation}
                    onChange={(e) => setEmpLocation(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="eCat">
                    ক্যাটাগরি
                  </label>
                  <select
                    id="eCat"
                    className="form-select"
                    value={empCategory}
                    onChange={(e) => setEmpCategory(e.target.value)}
                  >
                    <option value="ড্রাইভিং ও অটোমোবাইল">ড্রাইভিং ও অটোমোবাইল</option>
                    <option value="ইলেকট্রিক্যাল">ইলেকট্রিক্যাল</option>
                    <option value="ওয়েল্ডিং ও মেকানিক্যাল">ওয়েল্ডিং ও মেকানিক্যাল</option>
                    <option value="বিদেশ / ওভারসিজ">বিদেশ / ওভারসিজ</option>
                    <option value="অন্যান্য">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="eType">
                    চাকরির ধরন
                  </label>
                  <select
                    id="eType"
                    className="form-select"
                    value={empType}
                    onChange={(e) => setEmpType(e.target.value)}
                  >
                    <option value="ফুল-টাইম">ফুল-টাইম</option>
                    <option value="চুক্তিভিত্তিক">চুক্তিভিত্তিক</option>
                    <option value="বিদেশ যাত্রা">বিদেশ যাত্রা</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="eSal">
                    বেতন ও ভাতা
                  </label>
                  <input
                    id="eSal"
                    type="text"
                    placeholder="যেমন: ২০,০০০ – ২৫,০০০ টাকা"
                    className="form-control"
                    value={empSalary}
                    onChange={(e) => setEmpSalary(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="form-label" htmlFor="eVac">
                      পদ সংখ্যা
                    </label>
                    <input
                      id="eVac"
                      type="number"
                      className="form-control"
                      value={empVacancies}
                      onChange={(e) => setEmpVacancies(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="eDead">
                      আবেদনের শেষ তারিখ
                    </label>
                    <input
                      id="eDead"
                      type="date"
                      className="form-control"
                      value={empDeadline}
                      onChange={(e) => setEmpDeadline(e.target.value)}
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="form-label" htmlFor="eCourse">
                    প্রয়োজনীয় ট্রেড / দক্ষতা
                  </label>
                  <input
                    id="eCourse"
                    type="text"
                    className="form-control"
                    value={empCourse}
                    onChange={(e) => setEmpCourse(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="form-label" htmlFor="eDesc">
                    কাজের বিবরণ ও শর্তাবলী
                  </label>
                  <textarea
                    id="eDesc"
                    rows={3}
                    className="form-control"
                    value={empDesc}
                    onChange={(e) => setEmpDesc(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <button type="submit" disabled={empSubmitting} className="btn-search">
                    {empSubmitting ? 'পাঠানো হচ্ছে...' : 'চাকরির বিজ্ঞপ্তি অনুমোদনের জন্য পাঠান'}
                  </button>
                </div>
              </form>
            </section>

            {/* Employer Request Status Tracker */}
            <section className="card-box space-y-4">
              <div>
                <h3 className="card-heading">নিয়োগদাতার পাঠানো অনুরোধের অবস্থা ট্র্যাক করুন</h3>
                <p className="card-sub mb-0">
                  বিজ্ঞপ্তি জমার সময় দেওয়া ১১ ডিজিটের মোবাইল নম্বর দিয়ে অনুমোদন অবস্থা দেখুন
                </p>
              </div>
              <form onSubmit={(e) => void handleEmployerTrack(e)} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  placeholder="মোবাইল নম্বর (01XXXXXXXXX)"
                  className="form-control flex-1"
                  value={empTrackMobile}
                  onChange={(e) => setEmpTrackMobile(sanitizePhoneInput(e.target.value))}
                />
                <button
                  type="submit"
                  disabled={empTracking}
                  className="btn-search sm:w-auto px-6 whitespace-nowrap shrink-0"
                >
                  {empTracking ? 'খোঁজা হচ্ছে...' : 'অনুরোধ অবস্থা দেখুন'}
                </button>
              </form>

              {empTrackedReqs !== null && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--line)]">
                  {empTrackedReqs.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] py-3 text-center">
                      এই নম্বরে কোনো অপেক্ষমাণ অনুরোধ পাওয়া যায়নি। (অনুমোদিত হলে বিজ্ঞপ্তিটি মূল জব তালিকায় প্রকাশিত হয়।)
                    </p>
                  ) : (
                    empTrackedReqs.map((r) => (
                      <div
                        key={r.id}
                        className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-extrabold text-[var(--ink)]">{r.title}</p>
                          <p className="text-[var(--muted)]">
                            {r.company} · {r.location} · পদ: {r.vacancies}টি · জমা: {r.submittedAt}
                          </p>
                        </div>
                        <span className="font-extrabold text-[var(--green-900)]">
                          অবস্থা: {r.status || 'অপেক্ষমাণ'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        <div className="no-print">
          <SupportFooter onNavigate={onNavigate} />
        </div>
      </main>

      {/* Job Circular Details Modal */}
      <AnimatePresence>
      {detailJob && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-xl w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-bold text-[var(--green-700)]">
                  {detailJob.category} · {detailJob.jobType}
                </p>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">{detailJob.title}</h3>
                <p className="text-xs font-semibold text-[var(--muted)]">
                  {detailJob.company} · {detailJob.location}
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setDetailJob(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-[#fafbf9] border border-[var(--line)] rounded-xl p-4">
              <div>
                <span className="text-[var(--muted)] block">বেতন ও সুবিধাদি</span>
                <strong className="tabular-nums">{detailJob.salary}</strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">খালি পদ</span>
                <strong className="tabular-nums">{detailJob.vacancies}টি</strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">প্রয়োজনীয় ট্রেড / কোর্স</span>
                <strong>{detailJob.requiredCourse}</strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">আবেদনের শেষ তারিখ</span>
                <strong className="tabular-nums text-[var(--bad)]">{detailJob.deadline}</strong>
              </div>
            </div>

            <div className="text-sm text-[#2d3a34] leading-relaxed space-y-2">
              <p className="text-xs font-extrabold text-[var(--green-900)]">
                কাজের বিবরণ ও শর্তাবলী
              </p>
              <p>{detailJob.description}</p>
              {detailJob.memoNo && (
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  অফিশিয়াল স্মারক নং: <strong>{detailJob.memoNo}</strong>
                </p>
              )}
              {detailJob.qualification && (
                <p className="text-xs bg-[#f8faf7] border border-[var(--line)] rounded-lg p-3">
                  <strong className="text-[var(--green-900)]">শিক্ষাগত ও অভিজ্ঞতা যোগ্যতা:</strong>{' '}
                  {detailJob.qualification}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--line)]">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleBookmarkJob(detailJob.id)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                >
                  <i
                    className={`bi ${savedJobIds.includes(detailJob.id) ? 'bi-bookmark-fill' : 'bi-bookmark'} mr-1`}
                    aria-hidden="true"
                  ></i>
                  {savedJobIds.includes(detailJob.id) ? 'সংরক্ষিত আছে' : 'বুকমার্ক করুন'}
                </button>
                {detailJob.circularId &&
                  (() => {
                    const matched = jobCirculars.find((c) => c.id === detailJob.circularId);
                    return matched ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailJob(null);
                          setViewingCircular(matched);
                        }}
                        className="px-4 py-2 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] text-[var(--green-900)] text-xs font-bold cursor-pointer"
                      >
                        <i className="bi bi-file-earmark-pdf-fill mr-1 text-[var(--bad)]" aria-hidden="true"></i>
                        মূল সার্কুলার / PDF দেখুন
                      </button>
                    ) : null;
                  })()}
              </div>
              <button
                type="button"
                onClick={() => startApplication(detailJob)}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer"
              >
                এই পদে আবেদন ফরম পূরণ করুন →
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Official Job Circular Notice & PDF Viewer Modal */}
      <AnimatePresence>
      {viewingCircular && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6"
          >
            <OfficialJobCircularView
              circular={viewingCircular}
              govtSealUrl={settings.govtSealUrl}
              onApplyPosition={applyFromCircularPosition}
              onClose={() => setViewingCircular(null)}
            />
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Full Applicant's Copy Document Viewer Modal */}
      <AnimatePresence>
      {viewingDocApp && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6"
          >
            <JobApplicationDocumentView
              application={viewingDocApp}
              onClose={() => setViewingDocApp(null)}
              titlePrefix="Applicant's Copy"
            />
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Post-Submission Document Upload & Update Modal */}
      <AnimatePresence>
      {editingDocsApp && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-bold text-[var(--green-700)]">
                  আবেদন আইডি: {editingDocsApp.id} · {editingDocsApp.jobTitle}
                </p>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">
                  ডকুমেন্ট আপলোড ও হালনাগাদ করুন
                </h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditingDocsApp(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <JobDocumentUploader
              photoData={editPhotoData}
              onPhotoChange={setEditPhotoData}
              signatureData={editSignatureData}
              onSignatureChange={setEditSignatureData}
              documents={editDocuments}
              onDocumentsChange={setEditDocuments}
              compactMode
            />

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setEditingDocsApp(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={savingDocs}
                onClick={() => void handleSavePostDocuments()}
                className="px-5 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer"
              >
                {savingDocs ? 'সংরক্ষণ হচ্ছে...' : 'ডকুমেন্ট সংরক্ষণ করুন'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
}
