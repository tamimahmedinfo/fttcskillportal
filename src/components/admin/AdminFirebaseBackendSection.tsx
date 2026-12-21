import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { useFirebase } from '../../contexts/FirebaseContext';
import {
  ADMIN_MANAGED_COLLECTIONS,
  addCloudAdmin,
  clearAllCloudCollections,
  clearCloudCollection,
  deleteCloudDocument,
  exportCloudBackup,
  fetchCloudCollectionCounts,
  listCloudAdmins,
  listCloudCollection,
  pullCloudSnapshotForRestore,
  saveCloudNotice,
  syncPortalBundleToCloud,
  type CloudAdminRecord,
  type CloudCollectionKey,
} from '../../services/firebaseBackend';
import type {
  AdminRoleType,
  AdmissionBatch,
  AdmissionExamResultRecord,
  ApplicationRecord,
  CertificateRecord,
  CourseItem,
  FacultyMember,
  JobApplication,
  JobCircularRecord,
  JobPosting,
  NoticeItem,
  PaymentRecord,
  SiteSettings,
  StudentMarkRecord,
  SupportTicket,
} from '../../types';

import type { UseAdminAutoCloudSyncResult } from '../../services/autoCloudSync';

interface AdminFirebaseBackendSectionProps {
  token: string;
  settings: SiteSettings;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  notices: NoticeItem[];
  jobs: JobPosting[];
  jobCirculars: JobCircularRecord[];
  faculty: FacultyMember[];
  applications: ApplicationRecord[];
  payments: PaymentRecord[];
  certificates: CertificateRecord[];
  tickets: SupportTicket[];
  jobApplications: JobApplication[];
  admissionResults: AdmissionExamResultRecord[];
  courseResults: StudentMarkRecord[];
  autoSync?: UseAdminAutoCloudSyncResult;
  onRefreshDashboard?: () => Promise<void> | void;
}

const COLLECTION_LABELS: Record<CloudCollectionKey, string> = {
  courses: 'কোর্স / ট্রেড',
  batches: 'ভর্তি ব্যাচ',
  notices: 'নোটিশ বোর্ড',
  events: 'ইভেন্ট ক্যালেন্ডার',
  jobs: 'জব পোস্টিং',
  jobCirculars: 'জব সার্কুলার',
  faculty: 'প্রশিক্ষক (পাবলিক)',
  routines: 'ক্লাস রুটিন',
  exams: 'পরীক্ষার সময়সূচি',
  results: 'প্রকাশিত ফলাফল',
  publicCertificates: 'পাবলিক সনদ যাচাই',
  applications: 'ভর্তি আবেদন (PII)',
  payments: 'পেমেন্ট রেকর্ড',
  certificates: 'সনদপত্র (পূর্ণ)',
  tickets: 'হেল্পডেস্ক টিকেট',
  jobApplications: 'চাকরির আবেদন',
  studentProfiles: 'স্টুডেন্ট প্রোফাইল',
  feedback: 'মতামত ও অভিযোগ',
  activityLogs: 'অডিট লগ',
  admins: 'ক্লাউড অ্যাডমিন',
};

function formatPreviewValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'object') {
    if ('toDate' in (val as Record<string, unknown>) && typeof (val as { toDate: () => Date }).toDate === 'function') {
      try {
        return (val as { toDate: () => Date }).toDate().toLocaleString('bn-BD');
      } catch {
        return '[timestamp]';
      }
    }
    return JSON.stringify(val).slice(0, 100);
  }
  return String(val).slice(0, 120);
}

export function AdminFirebaseBackendSection({
  token,
  settings,
  courses,
  batches,
  notices,
  jobs,
  jobCirculars,
  faculty,
  applications,
  payments,
  certificates,
  tickets,
  jobApplications,
  admissionResults,
  courseResults,
  autoSync,
  onRefreshDashboard,
}: AdminFirebaseBackendSectionProps) {
  const {
    user,
    authReady,
    isAdmin,
    adminRole,
    authBusy,
    authError,
    connectionStatus,
    projectId,
    databaseId,
    signInWithGoogle,
    signOutUser,
    refreshConnection,
  } = useFirebase();

  const [subTab, setSubTab] = useState<'overview' | 'explorer' | 'admins'>('overview');
  const [counts, setCounts] = useState<Partial<Record<CloudCollectionKey, number>>>({});
  const [loadingCounts, setLoadingCounts] = useState(false);

  // Sync controls
  const [syncCatalog, setSyncCatalog] = useState(true);
  const [syncPrivate, setSyncPrivate] = useState(false);
  const [appSyncLimit, setAppSyncLimit] = useState(50);
  const [syncing, setSyncing] = useState(false);
  const [restoringFromCloud, setRestoringFromCloud] = useState(false);
  const [clearingCloud, setClearingCloud] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ label: string; done: number; total: number } | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<Record<string, number> | null>(null);

  // Explorer state
  const [selectedCol, setSelectedCol] = useState<CloudCollectionKey>('notices');
  const [explorerDocs, setExplorerDocs] = useState<Array<Record<string, unknown> & { _docId: string }>>([]);
  const [explorerSearch, setExplorerSearch] = useState('');
  const [loadingExplorer, setLoadingExplorer] = useState(false);
  const [newNoticeText, setNewNoticeText] = useState('');
  const [newNoticeImportant, setNewNoticeImportant] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const [inspectedDoc, setInspectedDoc] = useState<Record<string, unknown> | null>(null);

  // Admins registry state
  const [cloudAdmins, setCloudAdmins] = useState<CloudAdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRoleType>('operator');
  const [savingAdmin, setSavingAdmin] = useState(false);

  const localCounts: Partial<Record<CloudCollectionKey, number>> = useMemo(
    () => ({
      courses: courses.length,
      batches: batches.length,
      notices: notices.length,
      jobs: jobs.length,
      jobCirculars: jobCirculars.length,
      faculty: faculty.length,
      results: admissionResults.length + courseResults.length,
      publicCertificates: certificates.length,
      applications: applications.length,
      payments: payments.length,
      certificates: certificates.length,
      tickets: tickets.length,
      jobApplications: jobApplications.length,
    }),
    [
      courses.length,
      batches.length,
      notices.length,
      jobs.length,
      jobCirculars.length,
      faculty.length,
      admissionResults.length,
      courseResults.length,
      certificates.length,
      applications.length,
      payments.length,
      tickets.length,
      jobApplications.length,
    ]
  );

  const loadCounts = useCallback(async () => {
    setLoadingCounts(true);
    try {
      const next = await fetchCloudCollectionCounts(isAdmin);
      setCounts(next);
    } finally {
      setLoadingCounts(false);
    }
  }, [isAdmin]);

  const loadExplorer = useCallback(async (col: CloudCollectionKey) => {
    setLoadingExplorer(true);
    try {
      const docs = await listCloudCollection(col, 50);
      setExplorerDocs(docs);
    } catch (err) {
      setExplorerDocs([]);
      void Swal.fire({
        icon: 'error',
        title: 'ডেটা লোড করা যায়নি',
        text: err instanceof Error ? err.message.slice(0, 220) : 'অনুমতি নেই বা সংযোগ সমস্যা।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setLoadingExplorer(false);
    }
  }, []);

  const loadAdmins = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdmins(true);
    try {
      const rows = await listCloudAdmins();
      setCloudAdmins(rows);
    } catch {
      setCloudAdmins([]);
    } finally {
      setLoadingAdmins(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void loadCounts();
  }, [authReady, isAdmin, loadCounts]);

  useEffect(() => {
    if (subTab === 'explorer' && authReady) {
      void loadExplorer(selectedCol);
    }
    if (subTab === 'admins' && isAdmin) {
      void loadAdmins();
    }
  }, [subTab, selectedCol, authReady, isAdmin, loadExplorer, loadAdmins]);

  async function handleRunSync() {
    if (!user || !isAdmin) {
      void Swal.fire({
        icon: 'warning',
        title: 'অ্যাডমিন Google লগইন প্রয়োজন',
        text: 'Firestore-এ সিঙ্ক করতে অনুগ্রহ করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (!syncCatalog && !syncPrivate) {
      void Swal.fire({
        icon: 'info',
        title: 'সিঙ্ক করার ধরন নির্বাচন করুন',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'Firestore-এ ডেটা সিঙ্ক করবেন?',
      text: syncPrivate
        ? `পাবলিক ক্যাটালগ এবং সর্বোচ্চ ${appSyncLimit}টি আবেদনসহ প্রাইভেট রেকর্ড ক্লাউড Firestore-এ আপলোড হবে (ফাইল/ছবি বাদে)।`
        : 'পাবলিক ক্যাটালগ, কোর্স, ব্যাচ, নোটিশ, জব ও সেটিংস ক্লাউড Firestore-এ আপডেট হবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, সিঙ্ক করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#0c3b2e',
    });
    if (!confirm.isConfirmed) return;

    setSyncing(true);
    setSyncProgress({ label: 'প্রস্তুত হচ্ছে…', done: 0, total: 1 });
    try {
      // Fetch extra catalog items (events, routines, exams) from local API if available
      let events = [] as NonNullable<Parameters<typeof syncPortalBundleToCloud>[0]['events']>;
      let routines = [] as NonNullable<Parameters<typeof syncPortalBundleToCloud>[0]['routines']>;
      let exams = [] as NonNullable<Parameters<typeof syncPortalBundleToCloud>[0]['exams']>;

      const headers = { Authorization: `Bearer ${token}` };
      const [evRes, rtRes, exRes] = await Promise.all([
        fetch('/api/admin/events', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/admin/routines', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/admin/exams', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (evRes?.events) events = evRes.events;
      if (rtRes?.routines) routines = rtRes.routines;
      if (exRes?.exams) exams = exRes.exams;

      const summary = await syncPortalBundleToCloud(
        {
          settings,
          courses,
          batches,
          notices,
          events,
          jobs,
          jobCirculars,
          faculty,
          routines,
          exams,
          admissionResults,
          courseResults,
          applications,
          payments,
          certificates,
          tickets,
          jobApplications,
        },
        user.uid,
        {
          includeCatalog: syncCatalog,
          includePrivate: syncPrivate,
          maxApplications: appSyncLimit,
          onProgress: (label, done, total) => setSyncProgress({ label, done, total }),
        }
      );
      setLastSyncSummary(summary);
      await loadCounts();
      void Swal.fire({
        icon: 'success',
        title: 'ক্লাউড সিঙ্ক সম্পন্ন হয়েছে',
        text: `মোট ${Object.values(summary).reduce((a, b) => a + b, 0)}টি ডকুমেন্ট সফলভাবে Firestore-এ সংরক্ষিত হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'সিঙ্ক ব্যর্থ হয়েছে',
        text: error instanceof Error ? error.message.slice(0, 240) : 'Firestore সংযোগ বা অনুমতি পরীক্ষা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  }

  async function handleExportBackup() {
    try {
      const targetCols = isAdmin
        ? (['courses', 'batches', 'notices', 'events', 'jobs', 'jobCirculars', 'faculty', 'routines', 'exams', 'results', 'applications', 'payments', 'certificates', 'tickets', 'jobApplications'] as CloudCollectionKey[])
        : undefined;
      const backup = await exportCloudBackup(targetCols);
      const blob = new Blob([JSON.stringify({ projectId, databaseId, exportedAt: new Date().toISOString(), collections: backup }, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ramu-ttc-firestore-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      void Swal.fire({
        icon: 'success',
        title: 'ব্যাকআপ ডাউনলোড হয়েছে',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'ব্যাকআপ নেওয়া যায়নি',
        text: error instanceof Error ? error.message.slice(0, 220) : 'ত্রুটি হয়েছে।',
      });
    }
  }

  async function handleQuickAddNotice(e: React.FormEvent) {
    e.preventDefault();
    if (!newNoticeText.trim() || !isAdmin) return;
    setSavingNotice(true);
    try {
      const id = `n-cloud-${Date.now()}`;
      await saveCloudNotice({
        id,
        text: newNoticeText.trim(),
        important: newNoticeImportant,
        createdAt: new Date().toLocaleDateString('bn-BD'),
      });
      setNewNoticeText('');
      setNewNoticeImportant(false);
      await loadExplorer('notices');
      await loadCounts();
      void Swal.fire({
        icon: 'success',
        title: 'ক্লাউড নোটিশ যোগ হয়েছে',
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'সংরক্ষণ ব্যর্থ',
        text: error instanceof Error ? error.message.slice(0, 220) : 'ত্রুটি হয়েছে।',
      });
    } finally {
      setSavingNotice(false);
    }
  }

  async function handleDeleteDoc(docId: string) {
    if (!isAdmin) return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ডকুমেন্ট মুছে ফেলবেন?',
      text: `${selectedCol}/${docId} স্থায়ীভাবে মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    try {
      await deleteCloudDocument(selectedCol, docId);
      await loadExplorer(selectedCol);
      await loadCounts();
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'মুছে ফেলা যায়নি',
        text: error instanceof Error ? error.message.slice(0, 220) : 'ত্রুটি হয়েছে।',
      });
    }
  }

  async function handleClearSelectedCloudCollection() {
    if (!isAdmin || selectedCol === 'admins') return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `"${COLLECTION_LABELS[selectedCol]}" এর সব ক্লাউড ডকুমেন্ট মুছবেন?`,
      text: `Firestore কালেকশন "${selectedCol}" সম্পূর্ণ খালি হয়ে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, সম্পূর্ণ খালি করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    setClearingCloud(true);
    try {
      const deleted = await clearCloudCollection(selectedCol);
      await loadExplorer(selectedCol);
      await loadCounts();
      void Swal.fire({
        icon: 'success',
        title: 'কালেকশন খালি হয়েছে',
        text: `${deleted}টি ডকুমেন্ট মুছে ফেলা হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'মুছে ফেলা যায়নি',
        text: error instanceof Error ? error.message.slice(0, 220) : 'ত্রুটি হয়েছে।',
      });
    } finally {
      setClearingCloud(false);
    }
  }

  async function handleWipeAllCloudData() {
    if (!isAdmin) return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ক্লাউড Firestore-এর সকল ডেটা মুছে ফেলবেন?',
      text: 'ক্লাউড অ্যাডমিন তালিকা বাদে বাকি সকল কালেকশন (ডেমো/আবেদন/পেমেন্ট/নোটিশ/ফলাফল) সম্পূর্ণ খালি করা হবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, সব ক্লাউড ডেটা মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    setClearingCloud(true);
    try {
      const targets = ADMIN_MANAGED_COLLECTIONS.filter((c) => c !== 'admins');
      const summary = await clearAllCloudCollections(targets);
      await loadCounts();
      if (subTab === 'explorer') {
        await loadExplorer(selectedCol);
      }
      const total = Object.values(summary).reduce((a, b) => a + b, 0);
      void Swal.fire({
        icon: 'success',
        title: 'ক্লাউড Firestore ফ্রেশ হয়েছে',
        text: `মোট ${total}টি ডকুমেন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'রিসেট ব্যর্থ',
        text: error instanceof Error ? error.message.slice(0, 220) : 'ত্রুটি হয়েছে।',
      });
    } finally {
      setClearingCloud(false);
    }
  }

  async function handlePullCloudToLocal() {
    if (!isAdmin) return;
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'Firestore থেকে লোকালে রিস্টোর করবেন?',
      text: syncPrivate
        ? 'ক্লাউড Firestore-এ থাকা পাবলিক ক্যাটালগ, সেটিংস ও প্রাইভেট রেকর্ডগুলো লোকাল সার্ভারে রিস্টোর হবে (যেসব কালেকশন ক্লাউডে খালি সেগুলো অপরিবর্তিত থাকবে)।'
        : 'ক্লাউড Firestore-এ থাকা কোর্স, ব্যাচ, নোটিশ, জব, সার্কুলার, শিক্ষক ও সেটিংস লোকাল সার্ভারে রিস্টোর হবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, রিস্টোর করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#0c3b2e',
    });
    if (!confirm.isConfirmed) return;

    setRestoringFromCloud(true);
    try {
      const { data: snapshot, counts: restoredCounts } =
        await pullCloudSnapshotForRestore(syncPrivate);
      const totalDocs = Object.values(restoredCounts).reduce((a, b) => a + b, 0);
      if (totalDocs === 0) {
        void Swal.fire({
          icon: 'info',
          title: 'ক্লাউডে কোনো ডেটা নেই',
          text: 'রিস্টোর করার মতো কোনো ডকুমেন্ট Firestore-এ পাওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }

      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ data: snapshot }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        restoredKeys?: number;
        message?: string;
      };
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'লোকাল সার্ভারে রিস্টোর করা যায়নি।');
      }
      await onRefreshDashboard?.();
      void Swal.fire({
        icon: 'success',
        title: 'ক্লাউড থেকে রিস্টোর সম্পন্ন',
        text: `${json.restoredKeys || 0}টি সংগ্রহের মোট ${totalDocs}টি ডকুমেন্ট লোকাল সার্ভারে পুনরুদ্ধার হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'রিস্টোর ব্যর্থ',
        text: error instanceof Error ? error.message.slice(0, 220) : 'অনুমতি বা সংযোগ পরীক্ষা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setRestoringFromCloud(false);
    }
  }

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !isAdmin || !newAdminUid.trim()) return;
    setSavingAdmin(true);
    try {
      await addCloudAdmin({
        uid: newAdminUid.trim(),
        email: newAdminEmail.trim(),
        displayName: newAdminName.trim(),
        role: newAdminRole,
        addedBy: user.uid,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      await loadAdmins();
      await loadCounts();
      void Swal.fire({
        icon: 'success',
        title: 'ক্লাউড অ্যাডমিন যুক্ত হয়েছে',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'যুক্ত করা যায়নি',
        text: error instanceof Error ? error.message.slice(0, 220) : 'UID ফরম্যাট পরীক্ষা করুন।',
      });
    } finally {
      setSavingAdmin(false);
    }
  }

  async function handleRemoveAdmin(uid: string) {
    if (!isAdmin) return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'অ্যাডমিন অ্যাক্সেস প্রত্যাহার করবেন?',
      text: `UID: ${uid}`,
      showCancelButton: true,
      confirmButtonText: 'প্রত্যাহার করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    try {
      await deleteCloudDocument('admins', uid);
      await loadAdmins();
      await loadCounts();
    } catch (error) {
      void Swal.fire({
        icon: 'error',
        title: 'অপসারণ ব্যর্থ',
        text: error instanceof Error ? error.message.slice(0, 200) : 'ত্রুটি হয়েছে।',
      });
    }
  }

  const filteredDocs = useMemo(() => {
    const q = explorerSearch.trim().toLowerCase();
    if (!q) return explorerDocs;
    return explorerDocs.filter((d) => JSON.stringify(d).toLowerCase().includes(q));
  }, [explorerDocs, explorerSearch]);

  const statusColor =
    connectionStatus === 'connected'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : connectionStatus === 'offline'
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <div className="space-y-5">
      {/* Header & Auth Card */}
      <section className="card-box grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="card-heading flex items-center gap-2">
              <i className="bi bi-cloud-check-fill text-emerald-700" aria-hidden="true"></i>
              Firebase ক্লাউড ব্যাকএন্ড (Firestore & Auth)
            </h2>
            <p className="card-sub mb-0">
              রিয়েল-টাইম ক্লাউড ডাটাবেস সংযোগ, নিরাপদ সিঙ্ক, ব্যাকআপ ও ক্লাউড অ্যাডমিন অ্যাক্সেস নিয়ন্ত্রণ।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusColor}`}>
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500'
                    : connectionStatus === 'offline'
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                }`}
              />
              {connectionStatus === 'connected'
                ? 'Firestore সংযুক্ত'
                : connectionStatus === 'offline'
                  ? 'অফলাইন'
                  : 'সংযোগ পরীক্ষা হচ্ছে'}
            </span>
            <button
              type="button"
              onClick={() => void refreshConnection()}
              className="px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer"
            >
              <i className="bi bi-arrow-repeat mr-1" aria-hidden="true"></i>
              পুনরায় পরীক্ষা
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3">
            <div className="text-[var(--muted)] font-semibold mb-1">Firebase প্রোজেক্ট ID</div>
            <div className="font-mono font-bold text-[var(--ink)] break-all">{projectId}</div>
          </div>
          <div className="rounded-xl bg-[var(--paper)] border border-[var(--line)] p-3">
            <div className="text-[var(--muted)] font-semibold mb-1">Firestore ডাটাবেস ID</div>
            <div className="font-mono font-bold text-[var(--ink)] break-all">{databaseId}</div>
          </div>
        </div>

        {/* Google Auth Gate */}
        <div className="rounded-xl border border-[var(--line)] bg-gradient-to-r from-[#f2fbf6] to-[#f4f8ff] p-4 flex flex-wrap items-center justify-between gap-3">
          {!authReady ? (
            <div className="text-sm text-[var(--muted)]">অথেনটিকেশন যাচাই হচ্ছে…</div>
          ) : user ? (
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  className="w-10 h-10 rounded-full object-cover border border-emerald-200 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-[var(--ink)] truncate">
                    {user.displayName || 'Google ব্যবহারকারী'}
                  </span>
                  {isAdmin ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                      ক্লাউড অ্যাডমিন ({adminRole || 'super_admin'})
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      সীমিত অ্যাক্সেস
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--muted)] truncate">{user.email}</div>
                <div className="text-[11px] font-mono text-[var(--muted)] truncate">UID: {user.uid}</div>
              </div>
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="font-bold text-sm text-[var(--ink)]">
                ক্লাউড ডাটাবেস ব্যবস্থাপনার জন্য Google সাইন-ইন করুন
              </div>
              <div className="text-xs text-[var(--muted)]">
                ডেটা সিঙ্ক, সম্পাদনা ও প্রাইভেট কালেকশন দেখার জন্য যাচাইকৃত অ্যাডমিন Google অ্যাকাউন্ট প্রয়োজন।
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-rose-700 text-xs font-bold hover:bg-rose-50 cursor-pointer disabled:opacity-60"
              >
                <i className="bi bi-box-arrow-right mr-1.5" aria-hidden="true"></i>
                সাইন-আউট
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:opacity-95 cursor-pointer disabled:opacity-60"
              >
                <i className="bi bi-google" aria-hidden="true"></i>
                {authBusy ? 'সাইন-ইন হচ্ছে…' : 'Google দিয়ে সাইন-ইন'}
              </button>
            )}
          </div>
        </div>
        {authError && (
          <p className="text-xs text-rose-700 font-semibold">{authError}</p>
        )}
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', icon: 'bi-arrow-left-right', label: 'সিঙ্ক ও পরিসংখ্যান' },
            { id: 'explorer', icon: 'bi-database', label: 'কালেকশন এক্সপ্লোরার' },
            { id: 'admins', icon: 'bi-shield-check', label: 'ক্লাউড অ্যাডমিন' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--paper)]'
            }`}
          >
            <i className={`bi ${t.icon}`} aria-hidden="true"></i>
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW & SYNC */}
      {subTab === 'overview' && (
        <div className="grid gap-5">
          {autoSync && (
            <section className="card-box flex flex-wrap items-center justify-between gap-4 border-emerald-200 bg-gradient-to-r from-[#f2fbf6] to-white">
              <div className="space-y-1">
                <h3 className="font-extrabold text-sm sm:text-base text-[var(--ink)] flex items-center gap-2">
                  <i
                    className={`bi ${
                      autoSync.status === 'syncing'
                        ? 'bi-arrow-repeat animate-spin text-emerald-700'
                        : autoSync.enabled && isAdmin
                          ? 'bi-cloud-check-fill text-emerald-700'
                          : 'bi-cloud-slash text-amber-700'
                    }`}
                    aria-hidden="true"
                  ></i>
                  স্বয়ংক্রিয় রিয়েল-টাইম ক্লাউড সিঙ্ক (সব ডিভাইসে সেম ডাটা)
                </h3>
                <p className="text-xs text-[var(--muted)] max-w-2xl">
                  চালু থাকলে অ্যাডমিন প্যানেলে প্রতিটি পরিবর্তন (কোর্স, ব্যাচ, নোটিশ, জব, শিক্ষক, ফলাফল, পেমেন্ট, সনদ ও সেটিংস) স্বয়ংক্রিয়ভাবে Firestore-এ সেভ হয় এবং অন্য ব্রাউজার বা ডিভাইসে তাৎক্ষণিক আপডেট দেখায়।
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-bold">
                  {!isAdmin ? (
                    <span className="text-amber-800">
                      অটো-সিঙ্ক চালু করতে উপরে অ্যাডমিন Google অ্যাকাউন্টে সাইন-ইন করুন।
                    </span>
                  ) : autoSync.status === 'syncing' ? (
                    <span className="text-emerald-800">পরিবর্তনগুলো Firestore-এ সিঙ্ক হচ্ছে…</span>
                  ) : autoSync.status === 'error' ? (
                    <span className="text-rose-700">ত্রুটি: {autoSync.lastError || 'সিঙ্ক করা যায়নি'}</span>
                  ) : autoSync.enabled ? (
                    <span className="text-emerald-800">
                      সক্রিয়
                      {autoSync.lastSyncedAt
                        ? ` · সর্বশেষ সিঙ্ক: ${autoSync.lastSyncedAt} (${autoSync.lastSyncedOps}টি পরিবর্তন)`
                        : ' · নতুন পরিবর্তন হলেই স্বয়ংক্রিয়ভাবে সেভ হবে'}
                    </span>
                  ) : (
                    <span className="text-amber-800">অটো-সিঙ্ক সাময়িকভাবে বন্ধ আছে</span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    disabled={autoSync.status === 'syncing'}
                    onClick={() => void autoSync.triggerSyncNow()}
                    className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
                  >
                    <i className="bi bi-arrow-repeat mr-1.5" aria-hidden="true"></i>
                    এখনই সিঙ্ক
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => autoSync.setEnabled(!autoSync.enabled)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                    autoSync.enabled
                      ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                      : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--paper)]'
                  }`}
                >
                  {autoSync.enabled ? 'চালু আছে ✓' : 'চালু করুন'}
                </button>
              </div>
            </section>
          )}

          {/* Sync Controls */}
          <section className="card-box grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-base text-[var(--ink)]">
                  ম্যানুয়াল ফুল সিঙ্ক (লোকাল → ক্লাউড Firestore)
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  ক্লাউড কোটা সুরক্ষিত রাখতে শুধুমাত্র প্রয়োজনে ফুল সিঙ্ক করুন। বড় ফাইল/ছবি (base64) স্বয়ংক্রিয়ভাবে বাদ দেওয়া হয়।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void loadCounts()}
                  disabled={loadingCounts}
                  className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer disabled:opacity-60"
                >
                  <i className="bi bi-arrow-clockwise mr-1.5" aria-hidden="true"></i>
                  {loadingCounts ? 'গণনা হচ্ছে…' : 'সংখ্যা রিফ্রেশ'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportBackup()}
                  className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer"
                >
                  <i className="bi bi-download mr-1.5" aria-hidden="true"></i>
                  JSON ব্যাকআপ
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncCatalog}
                  onChange={(e) => setSyncCatalog(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-xs">
                  <strong className="block text-[var(--ink)]">পাবলিক ক্যাটালগ ও সেটিংস</strong>
                  <span className="text-[var(--muted)]">
                    কোর্স, ব্যাচ, নোটিশ, ইভেন্ট, জব, সার্কুলার, প্রশিক্ষক, রুটিন, পরীক্ষা, ফলাফল, পাবলিক সনদ যাচাই ও সেটিংস।
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncPrivate}
                  onChange={(e) => setSyncPrivate(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-xs">
                  <strong className="block text-[var(--ink)]">প্রাইভেট রেকর্ড (শুধু অ্যাডমিন/মালিক)</strong>
                  <span className="text-[var(--muted)]">
                    ভর্তি আবেদন, পেমেন্ট, পূর্ণ সনদ, টিকেট ও চাকরির আবেদন (PII সুরক্ষিত নিয়মসহ)।
                  </span>
                </span>
              </label>
            </div>

            {syncPrivate && (
              <div className="flex flex-wrap items-center gap-3 text-xs bg-amber-50/70 border border-amber-200 rounded-xl p-3">
                <span className="font-bold text-amber-900">সর্বোচ্চ আবেদন সিঙ্ক সীমা:</span>
                <select
                  value={appSyncLimit}
                  onChange={(e) => setAppSyncLimit(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-bold text-xs"
                >
                  <option value={25}>২৫টি আবেদন</option>
                  <option value={50}>৫০টি আবেদন</option>
                  <option value={100}>১০০টি আবেদন</option>
                  <option value={200}>২০০টি আবেদন</option>
                </select>
                <span className="text-amber-800">
                  (মোট লোকাল আবেদন: {applications.length}টি)
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={syncing || clearingCloud || restoringFromCloud || !isAdmin}
                onClick={() => void handleRunSync()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-sm font-bold hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                <i className="bi bi-cloud-upload-fill" aria-hidden="true"></i>
                {syncing ? 'সিঙ্ক হচ্ছে…' : 'এখনই Firestore-এ সিঙ্ক করুন'}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={syncing || clearingCloud || restoringFromCloud}
                  onClick={() => void handlePullCloudToLocal()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                >
                  <i className="bi bi-cloud-download-fill" aria-hidden="true"></i>
                  {restoringFromCloud ? 'রিস্টোর হচ্ছে…' : 'Firestore → লোকালে রিস্টোর'}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  disabled={syncing || clearingCloud || restoringFromCloud}
                  onClick={() => void handleWipeAllCloudData()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 cursor-pointer disabled:opacity-50"
                >
                  <i className="bi bi-trash3-fill" aria-hidden="true"></i>
                  {clearingCloud ? 'মুছে ফেলা হচ্ছে…' : 'ক্লাউড Firestore ফ্রেশ করুন'}
                </button>
              )}
              {!isAdmin && (
                <span className="text-xs text-[var(--muted)]">
                  সিঙ্ক করতে উপরে অ্যাডমিন Google অ্যাকাউন্টে সাইন-ইন করুন।
                </span>
              )}
            </div>

            {syncProgress && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-[var(--muted)]">
                  <span>{syncProgress.label}</span>
                  <span>
                    {syncProgress.done} / {syncProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((syncProgress.done / Math.max(1, syncProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {lastSyncSummary && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <strong className="block mb-1">সর্বশেষ সিঙ্ক সারাংশ:</strong>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {Object.entries(lastSyncSummary).map(([key, count]) => (
                    <span key={key} className="font-semibold">
                      {key}: <span className="tabular-nums">{count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Collection Counts Grid */}
          <section className="card-box grid gap-3">
            <h3 className="font-extrabold text-base text-[var(--ink)]">
              কালেকশন ভিত্তিক রেকর্ড সংখ্যা (Firestore vs লোকাল)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(isAdmin ? ADMIN_MANAGED_COLLECTIONS : ADMIN_MANAGED_COLLECTIONS.slice(0, 10)).map(
                (colKey) => {
                  const cloudCount = counts[colKey];
                  const localCount = localCounts[colKey];
                  return (
                    <div
                      key={colKey}
                      className="rounded-xl border border-[var(--line)] bg-white p-3 flex flex-col justify-between gap-2"
                    >
                      <div className="text-xs font-bold text-[var(--ink)]">
                        {COLLECTION_LABELS[colKey]}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--muted)]">{colKey}</div>
                      <div className="flex items-end justify-between pt-1 border-t border-[var(--line)]">
                        <div>
                          <div className="text-[10px] text-[var(--muted)]">Firestore</div>
                          <div className="text-lg font-extrabold text-emerald-800 tabular-nums">
                            {loadingCounts
                              ? '…'
                              : cloudCount === undefined
                                ? '—'
                                : cloudCount < 0
                                  ? '🔒'
                                  : cloudCount}
                          </div>
                        </div>
                        {localCount !== undefined && (
                          <div className="text-right">
                            <div className="text-[10px] text-[var(--muted)]">লোকাল</div>
                            <div className="text-sm font-bold text-[var(--ink)] tabular-nums">
                              {localCount}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </section>

          <p className="text-xs text-[var(--muted)] px-1">
            নিরাপত্তা পরামর্শ: অ্যাপটি বড় পরিসরে শেয়ার করার আগে <code>firestore.rules</code> নিয়মগুলো পর্যালোচনা করে নিন।
          </p>
        </div>
      )}

      {/* EXPLORER */}
      {subTab === 'explorer' && (
        <section className="card-box grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCol}
                onChange={(e) => setSelectedCol(e.target.value as CloudCollectionKey)}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-sm font-bold text-[var(--ink)]"
              >
                {ADMIN_MANAGED_COLLECTIONS.map((col) => (
                  <option key={col} value={col}>
                    {COLLECTION_LABELS[col]} ({col})
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={explorerSearch}
                onChange={(e) => setExplorerSearch(e.target.value)}
                placeholder="ডকুমেন্ট খুঁজুন…"
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-sm min-w-[200px]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void loadExplorer(selectedCol)}
                disabled={loadingExplorer || clearingCloud}
                className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold hover:bg-[var(--paper)] cursor-pointer disabled:opacity-50"
              >
                <i className="bi bi-arrow-clockwise mr-1.5" aria-hidden="true"></i>
                রিফ্রেশ
              </button>
              {isAdmin && selectedCol !== 'admins' && (
                <button
                  type="button"
                  onClick={() => void handleClearSelectedCloudCollection()}
                  disabled={loadingExplorer || clearingCloud || explorerDocs.length === 0}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                >
                  <i className="bi bi-trash3-fill mr-1.5" aria-hidden="true"></i>
                  {clearingCloud ? 'মুছে ফেলা হচ্ছে…' : 'সব ডকুমেন্ট মুছুন'}
                </button>
              )}
            </div>
          </div>

          {selectedCol === 'notices' && isAdmin && (
            <form
              onSubmit={(e) => void handleQuickAddNotice(e)}
              className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 grid gap-2"
            >
              <div className="text-xs font-bold text-emerald-900">
                সরাসরি Firestore-এ নতুন নোটিশ যোগ করুন
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newNoticeText}
                  onChange={(e) => setNewNoticeText(e.target.value)}
                  maxLength={2000}
                  placeholder="নোটিশের বিস্তারিত লিখুন…"
                  className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900 px-2">
                  <input
                    type="checkbox"
                    checked={newNoticeImportant}
                    onChange={(e) => setNewNoticeImportant(e.target.checked)}
                  />
                  গুরুত্বপূর্ণ
                </label>
                <button
                  type="submit"
                  disabled={savingNotice || !newNoticeText.trim()}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingNotice ? 'যোগ হচ্ছে…' : 'সংরক্ষণ'}
                </button>
              </div>
            </form>
          )}

          {loadingExplorer ? (
            <div className="text-sm text-[var(--muted)] py-6 text-center">Firestore থেকে লোড হচ্ছে…</div>
          ) : filteredDocs.length === 0 ? (
            <div className="text-sm text-[var(--muted)] py-8 text-center border border-dashed border-[var(--line)] rounded-xl">
              এই কালেকশনে কোনো ডকুমেন্ট পাওয়া যায়নি। ওভারভিউ ট্যাব থেকে সিঙ্ক করুন।
            </div>
          ) : (
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[var(--paper)] text-[var(--muted)]">
                  <tr>
                    <th className="p-2.5 font-bold border-b border-[var(--line)]">Doc ID</th>
                    <th className="p-2.5 font-bold border-b border-[var(--line)]">সারাংশ</th>
                    <th className="p-2.5 font-bold border-b border-[var(--line)]">আপডেট</th>
                    <th className="p-2.5 font-bold border-b border-[var(--line)] text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filteredDocs.map((row) => {
                    const summary =
                      row.titleBn ||
                      row.title ||
                      row.nameBn ||
                      row.text ||
                      row.subject ||
                      row.certNo ||
                      row.trxId ||
                      row.applicantName ||
                      row.email ||
                      row._docId;
                    return (
                      <tr key={row._docId} className="hover:bg-[var(--paper)]/50">
                        <td className="p-2.5 font-mono font-bold text-[var(--ink)]">{row._docId}</td>
                        <td className="p-2.5 text-[var(--ink)] max-w-md truncate">
                          {formatPreviewValue(summary)}
                        </td>
                        <td className="p-2.5 text-[var(--muted)] whitespace-nowrap">
                          {formatPreviewValue(row.updatedAt || row.createdAt)}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setInspectedDoc(row)}
                            className="px-2 py-1 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold mr-1 cursor-pointer hover:bg-[var(--paper)]"
                          >
                            JSON
                          </button>
                          {isAdmin && selectedCol !== 'admins' && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteDoc(row._docId)}
                              className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer hover:bg-rose-100"
                            >
                              মুছুন
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {inspectedDoc && (
            <div className="rounded-xl border border-[var(--line)] bg-[#0f1f1a] text-emerald-100 p-4 grid gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold">ডকুমেন্ট প্রিভিউ</span>
                <button
                  type="button"
                  onClick={() => setInspectedDoc(null)}
                  className="text-xs text-emerald-200 hover:text-white cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
              <pre className="text-xs overflow-auto max-h-64 whitespace-pre-wrap break-all">
                {JSON.stringify(inspectedDoc, null, 2)}
              </pre>
            </div>
          )}
        </section>
      )}

      {/* CLOUD ADMINS */}
      {subTab === 'admins' && (
        <section className="card-box grid gap-4">
          <div>
            <h3 className="font-extrabold text-base text-[var(--ink)]">ক্লাউড অ্যাডমিন রেজিস্ট্রি</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              অতিরিক্ত Google ব্যবহারকারীদের Firestore অ্যাডমিন অ্যাক্সেস দিতে তাদের Firebase UID নিচে যোগ করুন।
            </p>
          </div>

          {!isAdmin ? (
            <div className="text-sm text-[var(--muted)] py-6 text-center border border-dashed border-[var(--line)] rounded-xl">
              ক্লাউড অ্যাডমিন তালিকা দেখতে অনুমোদিত Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleAddAdmin(e)}
                className="grid grid-cols-1 md:grid-cols-5 gap-2.5 p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]"
              >
                <input
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Firebase UID"
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-mono"
                />
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Google ইমেইল"
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs"
                />
                <input
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="নাম"
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs"
                />
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as AdminRoleType)}
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold"
                >
                  <option value="super_admin">Super Admin</option>
                  <option value="accountant">Accountant</option>
                  <option value="trainer">Trainer</option>
                  <option value="operator">Operator</option>
                </select>
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingAdmin ? 'যোগ হচ্ছে…' : 'অ্যাডমিন যোগ করুন'}
                </button>
              </form>

              {loadingAdmins ? (
                <div className="text-sm text-[var(--muted)] py-4 text-center">লোড হচ্ছে…</div>
              ) : cloudAdmins.length === 0 ? (
                <div className="text-xs text-[var(--muted)] py-5 text-center border border-dashed border-[var(--line)] rounded-xl">
                  এখনো কোনো অতিরিক্ত অ্যাডমিন যুক্ত করা হয়নি (প্রধান অ্যাডমিন ইমেইল সর্বদা সক্রিয় থাকে)।
                </div>
              ) : (
                <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[var(--paper)] text-[var(--muted)]">
                      <tr>
                        <th className="p-2.5 font-bold border-b border-[var(--line)]">UID</th>
                        <th className="p-2.5 font-bold border-b border-[var(--line)]">নাম ও ইমেইল</th>
                        <th className="p-2.5 font-bold border-b border-[var(--line)]">রোল</th>
                        <th className="p-2.5 font-bold border-b border-[var(--line)] text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {cloudAdmins.map((adm) => (
                        <tr key={adm.uid}>
                          <td className="p-2.5 font-mono font-bold">{adm.uid}</td>
                          <td className="p-2.5">
                            <div className="font-bold text-[var(--ink)]">{adm.displayName || '—'}</div>
                            <div className="text-[var(--muted)]">{adm.email || '—'}</div>
                          </td>
                          <td className="p-2.5 font-bold text-emerald-800">{adm.role}</td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void handleRemoveAdmin(adm.uid)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold cursor-pointer hover:bg-rose-100"
                            >
                              প্রত্যাহার
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
