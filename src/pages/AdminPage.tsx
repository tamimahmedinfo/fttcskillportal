import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { setAdminAuthToken } from '../utils/adminAuth';
import { AdminAdmissionResultsSection } from '../components/admin/AdminAdmissionResultsSection';
import { AdminAnalyticsSection } from '../components/admin/AdminAnalyticsSection';
import { AdminCertificatesSection } from '../components/admin/AdminCertificatesSection';
import { AdminExtendedHubSection } from '../components/admin/AdminExtendedHubSection';
import { AdminFacultySection } from '../components/admin/AdminFacultySection';
import { AdminFinanceAdvancedSection } from '../components/admin/AdminFinanceAdvancedSection';
import { AdminIdCardsSection } from '../components/admin/AdminIdCardsSection';
import { AdminJobCircularsSection } from '../components/admin/AdminJobCircularsSection';
import { AdminMonthlyRegistersSection } from '../components/admin/AdminMonthlyRegistersSection';
import { AdminOperationsSection } from '../components/admin/AdminOperationsSection';
import { AdminPdfTemplatesSection } from '../components/admin/AdminPdfTemplatesSection';
import { AdminReceiptGeneratorSection } from '../components/admin/AdminReceiptGeneratorSection';
import { AdminResultsSection } from '../components/admin/AdminResultsSection';
import { AdminSmartControlCenter } from '../components/admin/AdminSmartControlCenter';
import { AdminThemeControlSection } from '../components/admin/AdminThemeControlSection';
import { AdminSmsPaymentSection } from '../components/admin/AdminSmsPaymentSection';
import { AdminStaffHrSection } from '../components/admin/AdminStaffHrSection';
import { AdminStudentUsersSection } from '../components/admin/AdminStudentUsersSection';
import { AdminSystemToolsSection } from '../components/admin/AdminSystemToolsSection';
import { AdminFirebaseBackendSection } from '../components/admin/AdminFirebaseBackendSection';
import { AdminTicketsSection } from '../components/admin/AdminTicketsSection';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from '../components/admin/BulkSelectBar';
import { CourseEnrollmentTrendsChart } from '../components/admin/CourseEnrollmentTrendsChart';
import { PaymentReconciliationWidget } from '../components/admin/PaymentReconciliationWidget';
import { ShiftCountEditor } from '../components/admin/ShiftCountEditor';
import {
  AdminBulkEntryModal,
  type BulkEntityKind,
  type BulkEntryMode,
} from '../components/admin/AdminBulkEntryModal';
import {
  buildAttendanceDateColumns,
  clampAttendanceDayCount,
  resolveSessionForColumn,
  type AttendanceDateColumnMode,
} from '../utils/attendanceDates';
import { sanitizeDigitsInput } from '../utils/bengaliText';
import {
  DEFAULT_FALLBACK_SHIFTS,
  formatFeeLabelBn,
  normalizeShiftsList,
  parseFeeInput,
  parseSeatsInput,
  resolveEntityFee,
  resolveEntityShifts,
} from '../utils/batchConfig';
import { BulkDocumentsPanel } from '../components/BulkDocumentsPanel';
import { InternalMailClient } from '../components/InternalMailClient';
import { JobApplicationDocumentView } from '../components/JobApplicationDocumentView';
import { PdfTemplateSelectorBar } from '../components/PdfTemplateSelectorBar';
import { PortalLoader } from '../components/PortalLoader';
import { SignatureInput } from '../components/SignatureInput';
import { SHEET_COLGROUPS } from '../data/bulkDocuments';
import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import { resolveSettingTemplate } from '../data/pdfTemplates';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_METADATA,
  getFirstAllowedSection,
  getRoleLabelBn,
  type AdminActionPermission,
  type AdminSectionId,
  type RolePermissionConfig,
  type RolePermissionsMatrix,
} from '../data/rbac';
import { SETTINGS_UPDATED_EVENT, useSiteSettings } from '../hooks/useSiteSettings';
import { useFirebase } from '../contexts/FirebaseContext';
import { useAdminAutoCloudSync } from '../services/autoCloudSync';
import { syncSiteSettingsToCloud } from '../services/firebaseBackend';
import type {
  AdminRoleType,
  AdminSessionInfo,
  AdmissionBatch,
  AdmissionExamResultRecord,
  AdmissionNoticeSheet,
  ApplicationRecord,
  AttendanceSessionRecord,
  BatchStatus,
  CertificateRecord,
  CourseItem,
  EmployerJobRequest,
  FacultyMember,
  JobApplication,
  JobCircularRecord,
  JobPosting,
  MoneyReceiptRecord,
  NoticeItem,
  PaymentRecord,
  PdfTemplateId,
  SiteSettings,
  SmsAutomationConfig,
  SmsNotificationRecord,
  StudentMarkRecord,
  SupportTicket,
} from '../types';

const DEFAULT_ADMIN_SMS_CONFIG: SmsAutomationConfig = {
  enabled: true,
  senderId: 'FENCHUGANJ-TTC',
  autoOnApply: true,
  autoOnAdmissionSelected: true,
  autoOnMeritPublished: true,
  autoOnPaymentConfirmed: true,
  applyTemplate:
    'অভিনন্দন {name}! ফেঞ্চুগঞ্জ টিটিসি-তে {course} ({batch}) কোর্সে আপনার ভর্তি আবেদন গৃহীত হয়েছে। রোল নং: {ref}। পোর্টালে ফর্ম/স্ট্যাটাস দেখুন।',
  selectedTemplate:
    'সুখবর {name}! ফেঞ্চুগঞ্জ টিটিসি-তে {course} ({batch}) কোর্সে আপনি প্রাথমিকভাবে নির্বাচিত হয়েছেন। রোল: {ref}। প্রবেশপত্র পোর্টাল থেকে ডাউনলোড করুন।',
  meritTemplate:
    'অভিনন্দন {name}! {course} ভর্তি পরীক্ষার মেধাতালিকায় আপনি নির্বাচিত (মেধাক্রম #{meritRank}) হয়েছেন। রোল: {ref}। দ্রুত ভর্তি প্রক্রিয়া সম্পন্ন করুন।',
  paymentTemplate:
    'ফেঞ্চুগঞ্জ টিটিসি পেমেন্ট নিশ্চিত: {name} (রোল: {ref}), {course}-এর ফি ৳{amount} ({method}) সফলভাবে পরিশোধিত হয়েছে। TrxID: {trxId}।',
};

type AdminSection =
  | 'overview'
  | 'batches'
  | 'admissions'
  | 'student_users'
  | 'admission_results'
  | 'attendance_sheets'
  | 'monthly_registers'
  | 'bulk_docs'
  | 'results'
  | 'id_cards'
  | 'certificates'
  | 'faculty'
  | 'tickets'
  | 'internal_mail'
  | 'sms_payments'
  | 'finance_advanced'
  | 'receipt_hub'
  | 'operations'
  | 'staff_hr'
  | 'extended_hub'
  | 'analytics'
  | 'smart_tools'
  | 'courses_notices'
  | 'jobs'
  | 'system_tools'
  | 'firebase_backend'
  | 'site_settings';

type SheetTemplateType = 'exam' | 'class15' | 'merit';

interface AdminDashboardData {
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  attendanceLogs: AttendanceSessionRecord[];
  notices: NoticeItem[];
  jobs: JobPosting[];
  jobCirculars?: JobCircularRecord[];
  jobApplications: JobApplication[];
  employerRequests: EmployerJobRequest[];
  certificates?: CertificateRecord[];
  faculty?: FacultyMember[];
  tickets?: SupportTicket[];
  marks?: StudentMarkRecord[];
  admissionResults?: AdmissionExamResultRecord[];
  admissionNotices?: AdmissionNoticeSheet[];
  smsLogs?: SmsNotificationRecord[];
  payments?: PaymentRecord[];
  smsConfig?: SmsAutomationConfig;
  settings?: SiteSettings;
  session?: AdminSessionInfo;
  myPermissions?: RolePermissionConfig;
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function matchesBatch(app: ApplicationRecord, batch: AdmissionBatch): boolean {
  if (app.batchId && app.batchId === batch.id) return true;
  if (!app.batchId && app.batch && app.batch === batch.title) return true;
  if (!app.batchId && !app.batch && app.courseId === batch.courseId) return true;
  return false;
}

function downloadDataUrlFile(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName || 'document';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface AdminPageProps {
  onNavigate: (path: string) => void;
}

const PLACEHOLDER_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 90"><rect width="74" height="90" fill="#eef1ec"/><circle cx="37" cy="34" r="14" fill="#c8d1c9"/><path d="M8 90c2-22 14-30 29-30s27 8 29 30z" fill="#c8d1c9"/></svg>'
  );

export function AdminPage({ onNavigate }: AdminPageProps) {
  const [token, setToken] = useState<string | null>(null);
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [studentUsersCount, setStudentUsersCount] = useState(0);
  useEffect(() => {
    setAdminAuthToken(token);
  }, [token]);
  useEffect(() => {
    if (!token) {
      setMailUnreadCount(0);
      return;
    }
    let cancelled = false;
    const fetchMailCount = () => {
      fetch('/api/mail/summary', {
        headers: { Authorization: `Bearer ${token}` },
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
  }, [token]);

  const [bulkReceipts, setBulkReceipts] = useState<MoneyReceiptRecord[]>([]);
  const [loadingBulkReceipts, setLoadingBulkReceipts] = useState(false);
  const loadBulkReceipts = useCallback(async (authToken: string) => {
    setLoadingBulkReceipts(true);
    try {
      const res = await fetch('/api/admin/money-receipts', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { receipts?: MoneyReceiptRecord[] };
        if (Array.isArray(json.receipts)) {
          setBulkReceipts(json.receipts);
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingBulkReceipts(false);
    }
  }, []);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  // Login / setup form state
  const [loginMode, setLoginMode] = useState<'email' | 'password'>('email');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [setupDisplayName, setSetupDisplayName] = useState('');
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupEmail, setSetupEmail] = useState('');
  const [adminRoleLabel, setAdminRoleLabel] = useState('প্রধান অ্যাডমিন');
  const [currentSession, setCurrentSession] = useState<AdminSessionInfo | null>(null);
  const [myPermissions, setMyPermissions] = useState<RolePermissionConfig | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [section, setSection] = useState<AdminSection>('overview');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Admissions filters, bulk selection & detail modal
  const [appSearch, setAppSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('সব');
  const [appBatchFilter, setAppBatchFilter] = useState('সব');
  const [appPage, setAppPage] = useState(1);
  const APP_PAGE_SIZE = 25;
  const [selectedRefs, setSelectedRefs] = useState<string[]>([]);
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [detailApp, setDetailApp] = useState<ApplicationRecord | null>(null);
  const [editAppStatus, setEditAppStatus] = useState('');
  const [editTraineeStatus, setEditTraineeStatus] = useState('');
  const [editPlacedCompany, setEditPlacedCompany] = useState('');
  const [editBatchId, setEditBatchId] = useState('');
  const [editBatch, setEditBatch] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editCycleNo, setEditCycleNo] = useState('');
  const [editExamDate, setEditExamDate] = useState('');
  const [editExamTime, setEditExamTime] = useState('');
  const [savingApp, setSavingApp] = useState(false);
  const [confirmingAppPay, setConfirmingAppPay] = useState(false);

  // Batches create & workspace state
  const [batchTitle, setBatchTitle] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchCourseId, setBatchCourseId] = useState('driving-auto');
  const [batchLevel, setBatchLevel] = useState('NTVQF Level-1');
  const [batchCycleNo, setBatchCycleNo] = useState('Cycle-05');
  const [batchSeats, setBatchSeats] = useState('30');
  const [batchFee, setBatchFee] = useState('');
  const [batchShifts, setBatchShifts] = useState<string[]>([...DEFAULT_FALLBACK_SHIFTS]);
  const [batchStart, setBatchStart] = useState(() => getTodayDateISO());
  const [batchDeadline, setBatchDeadline] = useState('2027-02-28');
  const [batchExamDate, setBatchExamDate] = useState('To Be Announced');
  const [batchExamTime, setBatchExamTime] = useState('10:00 AM');
  const [batchExamVenue, setBatchExamVenue] = useState('Academic Building, Fenchuganj TTC.');
  const [batchStatus, setBatchStatus] = useState<BatchStatus>('ভর্তি খোলা');
  const [editingBatch, setEditingBatch] = useState<AdmissionBatch | null>(null);
  const [ebTitle, setEbTitle] = useState('');
  const [ebCode, setEbCode] = useState('');
  const [ebCourseId, setEbCourseId] = useState('');
  const [ebLevel, setEbLevel] = useState('');
  const [ebCycleNo, setEbCycleNo] = useState('');
  const [ebSeats, setEbSeats] = useState('');
  const [ebFee, setEbFee] = useState('');
  const [ebShifts, setEbShifts] = useState<string[]>([...DEFAULT_FALLBACK_SHIFTS]);
  const [ebStart, setEbStart] = useState('');
  const [ebDeadline, setEbDeadline] = useState('');
  const [ebExamDate, setEbExamDate] = useState('');
  const [ebExamTime, setEbExamTime] = useState('');
  const [ebExamVenue, setEbExamVenue] = useState('');
  const [ebStatus, setEbStatus] = useState<BatchStatus>('ভর্তি খোলা');
  const [ebSyncApps, setEbSyncApps] = useState(true);
  const [savingBatchEdit, setSavingBatchEdit] = useState(false);
  const [bulkModalKind, setBulkModalKind] = useState<BulkEntityKind | null>(null);
  const [bulkModalInitialMode, setBulkModalInitialMode] = useState<BulkEntryMode>('table');

  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [batchTab, setBatchTab] = useState<'data' | 'attendance'>('data');
  const [batchDataSearch, setBatchDataSearch] = useState('');
  const [batchDataStatus, setBatchDataStatus] = useState('সব');
  const [batchSelectedRefs, setBatchSelectedRefs] = useState<string[]>([]);
  const [showBatchSettings, setShowBatchSettings] = useState(false);

  // Batch edit settings inside workspace
  const [wbTitle, setWbTitle] = useState('');
  const [wbBatchCode, setWbBatchCode] = useState('');
  const [wbCourseId, setWbCourseId] = useState('');
  const [wbShifts, setWbShifts] = useState<string[]>([...DEFAULT_FALLBACK_SHIFTS]);
  const [wbDeadline, setWbDeadline] = useState('');
  const [wbStart, setWbStart] = useState('');
  const [wbStatus, setWbStatus] = useState<BatchStatus>('ভর্তি খোলা');
  const [wbSeats, setWbSeats] = useState('30');
  const [wbFee, setWbFee] = useState('0');
  const [wbLevel, setWbLevel] = useState('');
  const [wbCycleNo, setWbCycleNo] = useState('');
  const [wbExamDate, setWbExamDate] = useState('');
  const [wbExamTime, setWbExamTime] = useState('');
  const [wbExamVenue, setWbExamVenue] = useState('');
  const [wbSyncApps, setWbSyncApps] = useState(true);

  // Daily Attendance Roll Call state inside Batch Workspace
  const [attDate, setAttDate] = useState(() => getTodayDateISO());
  const [attPresentRefs, setAttPresentRefs] = useState<string[]>([]);
  const [attShowAllApplicants, setAttShowAllApplicants] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);

  // Attendance Sheet Generator state
  const [sheetBatchFilter, setSheetBatchFilter] = useState('all');
  const [sheetCourseFilter, setSheetCourseFilter] = useState('all');
  const [sheetStatusScope, setSheetStatusScope] = useState<'all' | 'নির্বাচিত' | 'অপেক্ষমাণ'>('all');
  const [sheetType, setSheetType] = useState<SheetTemplateType>('exam');
  const [sheetCustomTitle, setSheetCustomTitle] = useState('');
  const [sheetRoom, setSheetRoom] = useState('হল-০১, একাডেমিক ভবন (নিচতলা)');
  const [sheetDateLabel, setSheetDateLabel] = useState(() => getTodayDateISO());
  const [sheetDateMode, setSheetDateMode] = useState<AttendanceDateColumnMode>('range');
  const [sheetStartDate, setSheetStartDate] = useState(() => getTodayDateISO());
  const [sheetDayCount, setSheetDayCount] = useState('15');
  const [sheetSkipFriday, setSheetSkipFriday] = useState(true);
  const [sheetSkipSaturday, setSheetSkipSaturday] = useState(false);
  const [sheetCustomDates, setSheetCustomDates] = useState<string[]>([]);
  const [sheetCustomDateDraft, setSheetCustomDateDraft] = useState(() => getTodayDateISO());
  const [sheetCustomDatesPaste, setSheetCustomDatesPaste] = useState('');
  const [sheetFillSavedMarks, setSheetFillSavedMarks] = useState(true);
  const [sheetShowPercent, setSheetShowPercent] = useState(true);
  const [sheetShowSignCol, setSheetShowSignCol] = useState(false);
  const [generatingSheetPdf, setGeneratingSheetPdf] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Course/Trade create & edit state
  const [courseTitleBn, setCourseTitleBn] = useState('');
  const [courseTitleEn, setCourseTitleEn] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseDuration, setCourseDuration] = useState('৩ মাস');
  const [courseSeats, setCourseSeats] = useState('30');
  const [courseAdmissionFee, setCourseAdmissionFee] = useState('');
  const [courseShifts, setCourseShifts] = useState<string[]>([...DEFAULT_FALLBACK_SHIFTS]);
  const [courseMinAge, setCourseMinAge] = useState('18');
  const [courseMaxAge, setCourseMaxAge] = useState('45');
  const [courseSession, setCourseSession] = useState('জানুয়ারি–মার্চ ২০২৭');
  const [courseVenue, setCourseVenue] = useState('Academic Building, Fenchuganj TTC.');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseImageUrl, setCourseImageUrl] = useState('');
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);

  // Site branding, logos & institute settings
  const [settingsForm, setSettingsForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sheetTemplateOverride, setSheetTemplateOverride] = useState<PdfTemplateId | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // New Notice form
  const [noticeText, setNoticeText] = useState('');

  // Jobs form, edit modal & filter state
  const [jobTitle, setJobTitle] = useState('');
  const [jobCompany, setJobCompany] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobCategory, setJobCategory] = useState('ড্রাইভিং ও অটোমোবাইল');
  const [jobType, setJobType] = useState('ফুল-টাইম');
  const [jobSalary, setJobSalary] = useState('');
  const [jobVacancies, setJobVacancies] = useState('5');
  const [jobDeadline, setJobDeadline] = useState('2027-02-28');
  const [jobCourse, setJobCourse] = useState('ড্রাইভিং উইথ অটোমেকানিক্স');
  const [jobDesc, setJobDesc] = useState('');
  const [jobMemoNo, setJobMemoNo] = useState('');
  const [jobQualification, setJobQualification] = useState('');
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null);
  const [detailJobApp, setDetailJobApp] = useState<JobApplication | null>(null);
  const [detailJobTab, setDetailJobTab] = useState<'manage' | 'document'>('manage');
  const [editJobAppStatus, setEditJobAppStatus] = useState<JobApplication['status']>('আবেদন গৃহীত');
  const [editInterviewDate, setEditInterviewDate] = useState('');
  const [editInterviewTime, setEditInterviewTime] = useState('');
  const [editInterviewVenue, setEditInterviewVenue] = useState('');
  const [editAdminRemarks, setEditAdminRemarks] = useState('');
  const [savingJobApp, setSavingJobApp] = useState(false);

  const [jobAppStatusFilter, setJobAppStatusFilter] = useState('সব');
  const [jobAppJobFilter, setJobAppJobFilter] = useState('সব');
  const [jobAppSearch, setJobAppSearch] = useState('');
  const [selectedJobAppIds, setSelectedJobAppIds] = useState<string[]>([]);
  const [bulkJobStatus, setBulkJobStatus] = useState<JobApplication['status']>('শর্টলিস্টেড');
  const [bulkInterviewDate, setBulkInterviewDate] = useState('');
  const [bulkInterviewTime, setBulkInterviewTime] = useState('10:00 AM');
  const [bulkInterviewVenue, setBulkInterviewVenue] = useState('ফেঞ্চুগঞ্জ টিটিসি সম্মেলন কক্ষ');

  useEffect(() => {
    fetch('/api/admin/auth-status')
      .then((res) => res.json())
      .then((st: { needsSetup: boolean }) => {
        setNeedsSetup(Boolean(st.needsSetup));
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  const loadDashboard = useCallback(async (authToken: string) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        let errMsg = 'সেশন মেয়াদোত্তীর্ণ হয়েছে। পুনরায় লগইন করুন।';
        try {
          const errJson = (await res.json()) as { message?: string };
          if (errJson?.message) errMsg = errJson.message;
        } catch {
          // keep default message
        }
        setToken(null);
        setCurrentSession(null);
        setMyPermissions(null);
        setLoginError(errMsg);
        return;
      }
      if (!res.ok) {
        setLoginError(`ড্যাশবোর্ড লোড করা যায়নি (HTTP ${res.status})।`);
        return;
      }
      const json = (await res.json()) as AdminDashboardData;
      setData(json);
      if (json.settings) {
        setSettingsForm({ ...DEFAULT_SITE_SETTINGS, ...json.settings });
      }
      if (json.session) {
        setCurrentSession(json.session);
        setAdminRoleLabel(
          `${json.session.displayName} (${getRoleLabelBn(json.session.role)})`
        );
      }
      if (json.myPermissions) {
        setMyPermissions(json.myPermissions);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingData(false);
    }
  }, []);

  const settings = useSiteSettings(data?.settings, { preferOverride: true });
  const firebase = useFirebase();
  const autoSync = useAdminAutoCloudSync({
    token,
    data,
    firebaseUid: firebase.user?.uid || null,
    isCloudAdmin: firebase.isAdmin,
  });

  useEffect(() => {
    if (token) {
      void loadDashboard(token);
    }
  }, [token, loadDashboard]);

  useEffect(() => {
    if (token && section === 'bulk_docs') {
      void loadBulkReceipts(token);
    }
  }, [token, section, loadBulkReceipts]);

  const currentRole: AdminRoleType = currentSession?.role || 'super_admin';
  const effectivePermissions: RolePermissionConfig = useMemo(() => {
    if (currentRole === 'super_admin') return DEFAULT_ROLE_PERMISSIONS.super_admin;
    return myPermissions || DEFAULT_ROLE_PERMISSIONS[currentRole];
  }, [currentRole, myPermissions]);

  const canAccessSection = useCallback(
    (sec: AdminSectionId) =>
      currentRole === 'super_admin' || effectivePermissions.sections.includes(sec),
    [currentRole, effectivePermissions]
  );

  const canAction = useCallback(
    (act: AdminActionPermission) =>
      currentRole === 'super_admin' || effectivePermissions.actions.includes(act),
    [currentRole, effectivePermissions]
  );

  const handleLogout = useCallback(() => {
    setToken(null);
    setCurrentSession(null);
    setMyPermissions(null);
    setData(null);
    setActiveBatchId(null);
    setSection('overview');
  }, []);

  // Automatically jump to the first allowed section if current section is forbidden for the active role
  useEffect(() => {
    if (!token || currentRole === 'super_admin') return;
    if (!effectivePermissions.sections.includes(section)) {
      const fakeMatrix = {
        ...DEFAULT_ROLE_PERMISSIONS,
        [currentRole]: effectivePermissions,
      } as RolePermissionsMatrix;
      const next = getFirstAllowedSection(fakeMatrix, currentRole);
      if (next && next !== section) {
        setSection(next);
      }
    }
  }, [token, currentRole, effectivePermissions, section]);

  const apps = useMemo(() => data?.applications || [], [data]);
  const courses = useMemo(() => data?.courses || [], [data]);
  const batches = useMemo(() => data?.batches || [], [data]);
  const attendanceLogs = useMemo(() => data?.attendanceLogs || [], [data]);
  const notices = useMemo(() => data?.notices || [], [data]);
  const jobs = useMemo(() => data?.jobs || [], [data]);
  const jobCirculars = useMemo(() => data?.jobCirculars || [], [data]);
  const jobApps = useMemo(() => data?.jobApplications || [], [data]);
  const employerRequests = useMemo(() => data?.employerRequests || [], [data]);
  const certificates = useMemo(() => data?.certificates || [], [data]);
  const faculty = useMemo(() => data?.faculty || [], [data]);
  const tickets = useMemo(() => data?.tickets || [], [data]);
  const marks = useMemo(() => data?.marks || [], [data]);
  const admissionResults = useMemo(() => data?.admissionResults || [], [data]);
  const admissionNotices = useMemo(() => data?.admissionNotices || [], [data]);
  const smsLogs = useMemo(() => data?.smsLogs || [], [data]);
  const payments = useMemo(() => data?.payments || [], [data]);
  const smsConfig = useMemo(
    () => (data?.smsConfig ? { ...DEFAULT_ADMIN_SMS_CONFIG, ...data.smsConfig } : DEFAULT_ADMIN_SMS_CONFIG),
    [data]
  );
  const openTicketsCount = useMemo(
    () => tickets.filter((t) => t.status === 'খোলা' || t.status === 'প্রক্রিয়াধীন').length,
    [tickets]
  );

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === activeBatchId) || null,
    [batches, activeBatchId]
  );

  const [bulkDeletingKey, setBulkDeletingKey] = useState<string | null>(null);
  const batchIds = useMemo(() => batches.map((b) => b.id), [batches]);
  const courseIds = useMemo(() => courses.map((c) => c.id), [courses]);
  const noticeIds = useMemo(() => notices.map((n) => n.id), [notices]);
  const jobIds = useMemo(() => jobs.map((j) => j.id), [jobs]);
  const employerReqIds = useMemo(() => employerRequests.map((er) => er.id), [employerRequests]);

  const batchSelection = useBulkSelection(batchIds);
  const courseSelection = useBulkSelection(courseIds);
  const noticeSelection = useBulkSelection(noticeIds);
  const jobSelection = useBulkSelection(jobIds);
  const employerReqSelection = useBulkSelection(employerReqIds);

  // Sync workspace edit fields & roll call present refs when activeBatch or attDate changes
  useEffect(() => {
    if (!activeBatch) return;
    const matchedCourse = courses.find((c) => c.id === activeBatch.courseId);
    const resolvedFee = resolveEntityFee(activeBatch, matchedCourse);
    setWbTitle(activeBatch.title);
    setWbBatchCode(activeBatch.batchCode);
    setWbCourseId(activeBatch.courseId);
    setWbShifts(resolveEntityShifts(activeBatch, matchedCourse));
    setWbStart(activeBatch.applicationStart);
    setWbDeadline(activeBatch.applicationDeadline);
    setWbStatus(activeBatch.status);
    setWbSeats(String(activeBatch.seats));
    setWbFee(String(resolvedFee));
    setWbLevel(activeBatch.level);
    setWbCycleNo(activeBatch.cycleNo);
    setWbExamDate(activeBatch.examDate);
    setWbExamTime(activeBatch.examTime);
    setWbExamVenue(activeBatch.examVenue);
  }, [activeBatch, courses]);

  useEffect(() => {
    if (!activeBatch) return;
    const saved = attendanceLogs.find(
      (l) => l.batchId === activeBatch.id && l.date === attDate
    );
    if (saved) {
      setAttPresentRefs(saved.presentRefs);
    } else {
      setAttPresentRefs([]);
    }
  }, [activeBatch, attDate, attendanceLogs]);

  async function handleClaim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanName = setupDisplayName.trim();
    const cleanUser = setupUsername.trim().toLowerCase();
    const cleanEmail = setupEmail.trim().toLowerCase();
    if (cleanName.length < 2) {
      await Swal.fire({
        icon: 'warning',
        title: 'নাম প্রয়োজন',
        text: 'প্রধান অ্যাডমিনের পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক ইউজারনেম দিন',
        text: 'ইউজারনেম ৩–৩২ অক্ষরের ইংরেজি ছোট হাতের অক্ষর, সংখ্যা বা . _ - হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (password.length < 6) {
      await Swal.fire({
        icon: 'warning',
        title: 'পাসওয়ার্ড ছোট',
        text: 'ন্যূনতম ৬ অক্ষরের পাসওয়ার্ড দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (password !== confirmPassword) {
      await Swal.fire({
        icon: 'warning',
        title: 'মিলছে না',
        text: 'পাসওয়ার্ড দুটি এক রকম হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: cleanName,
          username: cleanUser,
          email: cleanEmail || undefined,
          password,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        code?: string;
        token?: string;
        session?: AdminSessionInfo;
        myPermissions?: RolePermissionConfig;
        message?: string;
      };
      if (json.status === 'success' && json.token) {
        setNeedsSetup(false);
        setPassword('');
        setConfirmPassword('');
        setSetupEmail('');
        if (json.session) {
          setCurrentSession(json.session);
          setAdminRoleLabel(`${json.session.displayName} (${getRoleLabelBn(json.session.role)})`);
        }
        if (json.myPermissions) {
          setMyPermissions(json.myPermissions);
        }
        setToken(json.token);
        await Swal.fire({
          icon: 'success',
          title: 'প্রধান অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে',
          text: 'এককালীন সেটআপ সম্পন্ন ও স্থায়ীভাবে লক করা হয়েছে। এখন অন্য কোনো ডিভাইস থেকেও নতুন অ্যাকাউন্ট তৈরির অপশন দেখা যাবে না।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        if (res.status === 403 || json.code === 'ALREADY_CLAIMED') {
          setNeedsSetup(false);
        }
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'সেটআপ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function exchangeFirebaseUserForSession(fbUser: { getIdToken: (forceRefresh?: boolean) => Promise<string> }) {
    setLoginError(null);
    const attemptExchange = async (forceRefresh: boolean) => {
      let idToken = '';
      try {
        idToken = await fbUser.getIdToken(forceRefresh);
      } catch (tokErr) {
        const code =
          typeof tokErr === 'object' && tokErr !== null && 'code' in tokErr
            ? String((tokErr as { code?: unknown }).code || '')
            : '';
        return {
          ok: false as const,
          retryable: false,
          title: 'Google টোকেন পাওয়া যায়নি',
          text:
            code === 'auth/network-request-failed'
              ? 'Google অথ সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট চেক করে পুনরায় চেষ্টা করুন।'
              : `Firebase টোকেন সংগ্রহ করা যায়নি${code ? ` (${code})` : ''}। পুনরায় Google দিয়ে লগইন করুন।`,
        };
      }

      let res: Response;
      try {
        res = await fetch('/api/admin/firebase-login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          credentials: 'same-origin',
          body: JSON.stringify({ idToken }),
        });
      } catch (fetchErr) {
        console.error('firebase-login network error:', fetchErr);
        return {
          ok: false as const,
          retryable: false,
          title: 'লগইন সংযোগে সমস্যা',
          text: 'সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট বা ব্রাউজার রিলোড করে পুনরায় চেষ্টা করুন।',
        };
      }

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text().catch(() => '');
      let json: {
        status?: string;
        token?: string;
        session?: AdminSessionInfo;
        myPermissions?: RolePermissionConfig;
        message?: string;
        code?: string;
      } | null = null;
      if (rawText) {
        try {
          json = JSON.parse(rawText) as {
            status?: string;
            token?: string;
            session?: AdminSessionInfo;
            myPermissions?: RolePermissionConfig;
            message?: string;
            code?: string;
          };
        } catch {
          json = null;
        }
      }

      if (!json) {
        console.error('firebase-login non-JSON response:', res.status, contentType, rawText.slice(0, 200));
        return {
          ok: false as const,
          retryable: false,
          title: 'সার্ভার যাচাইকরণ ব্যর্থ',
          text:
            res.redirected || res.status === 302 || res.status === 404
              ? `সার্ভার থেকে সঠিক লগইন উত্তর পাওয়া যায়নি (HTTP ${res.status})। অনুগ্রহ করে পেজটি রিফ্রেশ করুন অথবা মূল ডেভ/পাবলিশড লিংক থেকে খুলুন।`
              : `সার্ভার অপ্রত্যাশিত উত্তর দিয়েছে (HTTP ${res.status})। পেজটি রিলোড করে আবার চেষ্টা করুন।`,
        };
      }

      if (res.ok && json.status === 'success' && json.token) {
        return { ok: true as const, json };
      }

      return {
        ok: false as const,
        retryable: res.status === 401 && !forceRefresh,
        title: 'অ্যাডমিন অনুমোদন ব্যর্থ',
        text: json.message || 'এই ইমেইলটি অ্যাডমিন হিসেবে অনুমোদিত নয়।',
      };
    };

    let outcome = await attemptExchange(false);
    if (!outcome.ok && outcome.retryable) {
      outcome = await attemptExchange(true);
    }

    if (outcome.ok) {
      const { json } = outcome;
      setPassword('');
      setLoginError(null);
      if (json.session) {
        setCurrentSession(json.session);
        setAdminRoleLabel(`${json.session.displayName} (${getRoleLabelBn(json.session.role)})`);
      } else {
        setAdminRoleLabel('প্রধান অ্যাডমিন');
      }
      setMyPermissions(json.myPermissions || null);
      setSection('overview');
      setToken(json.token!);
      return true;
    }

    setLoginError(outcome.text);
    await Swal.fire({
      icon: 'error',
      title: outcome.title,
      text: outcome.text,
      confirmButtonColor: '#0c3b2e',
    });
    return false;
  }

  async function handleGoogleAdminLogin() {
    setLoginError(null);
    setAuthSubmitting(true);
    try {
      const res = await firebase.signInWithGoogleResult();
      if (!res.user) {
        if (!res.cancelled && res.error) {
          setLoginError(res.error);
          await Swal.fire({
            icon: 'error',
            title: 'Google সাইন-ইন ব্যর্থ',
            text: res.error,
            confirmButtonColor: '#0c3b2e',
          });
        }
        return;
      }
      await exchangeFirebaseUserForSession(res.user);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleResumeFirebaseAdminLogin() {
    if (!firebase.user) return;
    setLoginError(null);
    setAuthSubmitting(true);
    try {
      await exchangeFirebaseUserForSession(firebase.user);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleEmailAdminLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !password) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য দিন',
        text: 'ইমেইল এবং পাসওয়ার্ড উভয়ই লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setAuthSubmitting(true);
    try {
      const result = await firebase.signInWithEmail(cleanEmail, password);
      if (!result.user) {
        await Swal.fire({
          icon: 'error',
          title: 'লগইন ব্যর্থ',
          text: result.error || 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      await exchangeFirebaseUserForSession(result.user);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handlePasswordReset() {
    const { value: targetEmail } = await Swal.fire({
      title: 'পাসওয়ার্ড রিকভার ও রিসেট',
      text: 'আপনার অ্যাডমিন ইমেইল ঠিকানা লিখুন। ইনবক্সে একটি পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।',
      input: 'email',
      inputValue: loginEmail.trim() || firebase.user?.email || '',
      inputPlaceholder: 'admin@example.com',
      showCancelButton: true,
      confirmButtonColor: '#0c3b2e',
      confirmButtonText: 'রিসেট লিংক পাঠান',
      cancelButtonText: 'বাতিল',
      inputValidator: (val) => {
        if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
          return 'একটি সঠিক ইমেইল ঠিকানা লিখুন।';
        }
        return null;
      },
    });
    if (!targetEmail) return;
    setAuthSubmitting(true);
    try {
      const res = await firebase.sendPasswordReset(String(targetEmail));
      await Swal.fire({
        icon: res.ok ? 'success' : 'error',
        title: res.ok ? 'রিসেট লিংক পাঠানো হয়েছে' : 'পাঠানো যায়নি',
        text: res.message,
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername.trim() || undefined, password }),
      });
      const json = (await res.json()) as {
        status: string;
        token?: string;
        session?: AdminSessionInfo;
        myPermissions?: RolePermissionConfig;
        code?: string;
        message?: string;
      };
      if (json.status === 'success' && json.token) {
        setPassword('');
        if (json.session) {
          setCurrentSession(json.session);
          setAdminRoleLabel(`${json.session.displayName} (${getRoleLabelBn(json.session.role)})`);
        } else {
          setAdminRoleLabel('প্রধান অ্যাডমিন');
        }
        setMyPermissions(json.myPermissions || null);
        setSection('overview');
        setToken(json.token);
      } else if (res.status === 403 && json.code === 'TWO_FACTOR_REQUIRED') {
        const { value: pin } = await Swal.fire({
          title: '২-ফ্যাক্টর নিরাপত্তা PIN',
          input: 'password',
          inputPlaceholder: '৬ ডিজিটের PIN দিন',
          inputAttributes: { maxlength: '6', inputmode: 'numeric' },
          showCancelButton: true,
          confirmButtonColor: '#0c3b2e',
          confirmButtonText: 'যাচাই ও প্রবেশ',
          cancelButtonText: 'বাতিল',
        });
        if (pin) {
          const retry = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: loginUsername.trim() || undefined,
              password,
              twoFactorPin: pin,
            }),
          });
          const retryJson = (await retry.json()) as {
            status: string;
            token?: string;
            session?: AdminSessionInfo;
            myPermissions?: RolePermissionConfig;
            message?: string;
          };
          if (retryJson.status === 'success' && retryJson.token) {
            setPassword('');
            if (retryJson.session) {
              setCurrentSession(retryJson.session);
              setAdminRoleLabel(
                `${retryJson.session.displayName} (${getRoleLabelBn(retryJson.session.role)})`
              );
            } else {
              setAdminRoleLabel('প্রধান অ্যাডমিন');
            }
            setMyPermissions(retryJson.myPermissions || null);
            setSection('overview');
            setToken(retryJson.token);
          } else {
            await Swal.fire({
              icon: 'error',
              title: 'যাচাই ব্যর্থ',
              text: retryJson.message || 'PIN সঠিক নয়।',
              confirmButtonColor: '#0c3b2e',
            });
          }
        }
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'লগইন ব্যর্থ',
          text: json.message || 'সঠিক পাসওয়ার্ড দিন।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  function openDetail(app: ApplicationRecord) {
    setDetailApp(app);
    setEditAppStatus(app.appStatus || 'অপেক্ষমাণ');
    setEditTraineeStatus(app.traineeStatus || 'প্রক্রিয়াধীন');
    setEditPlacedCompany(app.placedCompany || '');
    setEditBatchId(app.batchId || '');
    setEditBatch(app.batch || '');
    setEditLevel(app.level || '');
    setEditCycleNo(app.cycleNo || '');
    setEditExamDate(app.examDate || '');
    setEditExamTime(app.examTime || '');
  }

  async function handleSaveApplication() {
    if (!token || !detailApp) return;
    setSavingApp(true);
    try {
      const res = await fetch(`/api/admin/applications/${encodeURIComponent(detailApp.ref)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appStatus: editAppStatus,
          traineeStatus: editTraineeStatus,
          placedCompany: editPlacedCompany,
          batchId: editBatchId,
          batch: editBatch,
          level: editLevel,
          cycleNo: editCycleNo,
          examDate: editExamDate,
          examTime: editExamTime,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          status: string;
          autoSms?: SmsNotificationRecord | null;
        };
        setDetailApp(null);
        await loadDashboard(token);
        await Swal.fire({
          icon: 'success',
          title: 'আপডেট সম্পন্ন',
          text: json.autoSms
            ? `আবেদনকারীর তথ্য সংরক্ষিত হয়েছে এবং ${json.autoSms.mobile} নম্বরে স্বয়ংক্রিয় SMS (${json.autoSms.status}) পাঠানো হয়েছে।`
            : 'আবেদনকারীর তথ্য সংরক্ষিত হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        await Swal.fire({
          icon: 'error',
          title: res.status === 403 ? 'অনুমতি সীমাবদ্ধ' : 'ত্রুটি',
          text: err.message || 'তথ্য সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingApp(false);
    }
  }

  async function handleConfirmCounterPaymentFromModal(app: ApplicationRecord) {
    if (!token) return;
    setConfirmingAppPay(true);
    try {
      const matchedCourse = courses.find((c) => c.id === app.courseId);
      const matchedBatch = batches.find(
        (b) => b.id === app.batchId || (b.title === app.batch && b.courseId === app.courseId)
      );
      const resolvedBatchFee = resolveEntityFee(matchedBatch, matchedCourse);
      if (resolvedBatchFee <= 0) {
        await Swal.fire({
          icon: 'info',
          title: 'আবেদন ফি বিনামূল্যে (৳০)',
          text: 'এই ব্যাচে আবেদন ফি ০ টাকা নির্ধারিত আছে। পেমেন্ট গ্রহণ করার প্রয়োজন নেই।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      const feeAmount = resolvedBatchFee;
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          refNo: app.ref,
          method: 'Office Counter',
          amount: feeAmount,
          payerMobile: app.mobile,
          purpose: 'ভর্তি ও নিবন্ধন ফি (অ্যাডমিন কাউন্টার)',
          sendSms: true,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        payment?: PaymentRecord;
        autoSms?: SmsNotificationRecord | null;
        message?: string;
      };
      if (res.ok && json.status === 'success' && json.payment) {
        await loadDashboard(token);
        setDetailApp((prev) =>
          prev && prev.ref === app.ref
            ? {
                ...prev,
                paymentStatus: 'পরিশোধিত',
                paymentAmount: json.payment!.amount,
                paymentTrxId: json.payment!.trxId,
                paymentMethod: json.payment!.method,
                paidAt: json.payment!.paidAt,
              }
            : prev
        );
        await Swal.fire({
          icon: 'success',
          title: 'পেমেন্ট কনফার্ম ও SMS প্রেরিত',
          text: `TrxID: ${json.payment.trxId} (৳${json.payment.amount})${
            json.autoSms ? ` — ${json.autoSms.mobile} নম্বরে নিশ্চিতকরণ SMS পাঠানো হয়েছে।` : ''
          }`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'পেমেন্ট কনফার্ম করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setConfirmingAppPay(false);
    }
  }

  async function handleQuickStatus(ref: string, newStatus: string) {
    if (!token) return;
    const traineeStatus = newStatus === 'নির্বাচিত' ? 'প্রশিক্ষণরত' : 'প্রক্রিয়াধীন';
    const res = await fetch(`/api/admin/applications/${encodeURIComponent(ref)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ appStatus: newStatus, traineeStatus }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      autoSms?: SmsNotificationRecord | null;
      message?: string;
    };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: res.status === 403 ? 'অনুমতি সীমাবদ্ধ' : 'ত্রুটি',
        text: json.message || 'অবস্থা আপডেট করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    await loadDashboard(token);
    if (json.autoSms) {
      await Swal.fire({
        icon: 'success',
        title: `${ref} নির্বাচিত হয়েছে`,
        text: `${json.autoSms.mobile} নম্বরে স্বয়ংক্রিয় নির্বাচন SMS (${json.autoSms.status}) পাঠানো হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleBulkUpdate(
    refs: string[],
    payload: {
      appStatus?: string;
      traineeStatus?: string;
      batchId?: string;
      batch?: string;
      level?: string;
      cycleNo?: string;
      examDate?: string;
      examTime?: string;
    },
    clearSelection: () => void
  ) {
    if (!token || refs.length === 0) return;
    const res = await fetch('/api/admin/applications/bulk-update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ refs, ...payload }),
    });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as {
        smsSentCount?: number;
      };
      clearSelection();
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: `${refs.length} জন আবেদনকারীর তথ্য আপডেট হয়েছে`,
        text:
          json.smsSentCount && json.smsSentCount > 0
            ? `স্বয়ংক্রিয়ভাবে ${json.smsSentCount} জনকে SMS নোটিফিকেশন পাঠানো হয়েছে।`
            : undefined,
        confirmButtonColor: '#0c3b2e',
      });
    }
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({
        icon: 'error',
        title: res.status === 403 ? 'অনুমতি সীমাবদ্ধ' : 'ত্রুটি',
        text: err.message || 'বাল্ক আপডেট করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleDeleteApp(ref: string) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য রেকর্ড মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${ref} মুছে ফেলবেন?`,
      text: 'আবেদনটি স্থায়ীভাবে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/applications/${encodeURIComponent(ref)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({
        icon: 'error',
        title: 'মুছে ফেলা যায়নি',
        text: err.message || 'আপনার রোলের জন্য এই কাজের অনুমতি নেই।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setDetailApp(null);
    setSelectedRefs((prev) => prev.filter((r) => r !== ref));
    setBatchSelectedRefs((prev) => prev.filter((r) => r !== ref));
    await loadDashboard(token);
  }

  async function handleBulkDeleteApps(refs: string[], clearSelection: () => void) {
    if (!token || refs.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য রেকর্ড মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${refs.length}টি আবেদন স্থায়ীভাবে মুছবেন?`,
      text: 'নির্বাচিত আবেদনগুলো স্থায়ীভাবে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।',
      showCancelButton: true,
      confirmButtonText: `হ্যাঁ, ${refs.length}টি মুছুন`,
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;

    const res = await fetch('/api/admin/applications/bulk-delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ refs }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      deletedCount?: number;
      message?: string;
    };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'মুছে ফেলা যায়নি',
        text: json.message || 'নির্বাচিত আবেদনগুলো মুছে ফেলা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    clearSelection();
    await loadDashboard(token);
    await Swal.fire({
      icon: 'success',
      title: `${json.deletedCount || refs.length}টি আবেদন মুছে ফেলা হয়েছে`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  // Batch CRUD handlers
  function openEditBatchModal(batch: AdmissionBatch) {
    const matchedCourse = courses.find((c) => c.id === batch.courseId);
    setEditingBatch(batch);
    setEbTitle(batch.title);
    setEbCode(batch.batchCode);
    setEbCourseId(batch.courseId);
    setEbLevel(batch.level);
    setEbCycleNo(batch.cycleNo);
    setEbSeats(String(batch.seats));
    setEbFee(String(resolveEntityFee(batch, matchedCourse)));
    setEbShifts(resolveEntityShifts(batch, matchedCourse));
    setEbStart(batch.applicationStart);
    setEbDeadline(batch.applicationDeadline);
    setEbExamDate(batch.examDate);
    setEbExamTime(batch.examTime);
    setEbExamVenue(batch.examVenue);
    setEbStatus(batch.status);
    setEbSyncApps(true);
  }

  async function handleSaveEditedBatch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !editingBatch) return;
    const parsedFee = parseFeeInput(ebFee);
    if (parsedFee === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'আবেদন ফি দিন',
        text: 'ফি অবশ্যই একটি বৈধ সংখ্যা হতে হবে (ফ্রি হলে 0 লিখুন)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const parsedSeats = parseSeatsInput(ebSeats);
    if (parsedSeats === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক আসন সংখ্যা দিন',
        text: 'আসন সংখ্যা ১ থেকে ৫০০০ এর মধ্যে হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const cleanedShifts = normalizeShiftsList(ebShifts);
    if (cleanedShifts.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'কমপক্ষে একটি শিফট দিন',
        text: 'ব্যাচে অন্তত ১টি শিফটের নাম/সময় লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSavingBatchEdit(true);
    try {
      const res = await fetch(`/api/admin/batches/${encodeURIComponent(editingBatch.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: ebTitle.trim(),
          batchCode: ebCode.trim().toUpperCase(),
          courseId: ebCourseId,
          level: ebLevel.trim(),
          cycleNo: ebCycleNo.trim(),
          seats: parsedSeats,
          applicationFee: parsedFee,
          shifts: cleanedShifts,
          applicationStart: ebStart,
          applicationDeadline: ebDeadline,
          examDate: ebExamDate.trim(),
          examTime: ebExamTime.trim(),
          examVenue: ebExamVenue.trim(),
          status: ebStatus,
          syncToApplications: ebSyncApps,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'ব্যাচ আপডেট হয়নি',
          text: json.message || 'তথ্য সংরক্ষণ করতে সমস্যা হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      setEditingBatch(null);
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: 'ব্যাচের তথ্য হালনাগাদ হয়েছে',
        text: `ফি: ${formatFeeLabelBn(parsedFee)} · শিফট: ${cleanedShifts.length}টি`,
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSavingBatchEdit(false);
    }
  }

  async function handleCreateBatch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    const selectedCourse = courses.find((c) => c.id === batchCourseId);
    const parsedBatchFee = parseFeeInput(batchFee);
    if (parsedBatchFee === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'আবেদন ফি উল্লেখ করুন',
        text: 'আপনি যেই ফি নির্ধারণ করতে চান তা লিখুন (বিনামূল্যে হলে 0 লিখুন)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const parsedSeats = parseSeatsInput(batchSeats) ?? selectedCourse?.seats ?? 30;
    const cleanedShifts = normalizeShiftsList(batchShifts);
    if (cleanedShifts.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'শিফটের নাম লিখুন',
        text: 'ব্যাচে কমপক্ষে ১টি শিফট নির্ধারণ করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const res = await fetch('/api/admin/batches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: batchTitle.trim(),
        batchCode: batchCode.trim().toUpperCase(),
        courseId: batchCourseId,
        level: batchLevel.trim(),
        cycleNo: batchCycleNo.trim(),
        seats: parsedSeats,
        applicationFee: parsedBatchFee,
        shifts: cleanedShifts,
        applicationStart: batchStart,
        applicationDeadline: batchDeadline,
        examDate: batchExamDate.trim(),
        examTime: batchExamTime.trim(),
        examVenue: batchExamVenue.trim(),
        status: batchStatus,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'ব্যাচ তৈরি করা যায়নি',
        text: json.message || 'সঠিক তথ্য দিয়ে আবার চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBatchTitle('');
    setBatchCode('');
    await loadDashboard(token);
    await Swal.fire({
      icon: 'success',
      title: 'নতুন ভর্তি ব্যাচ তৈরি হয়েছে',
      text: `আবেদন ফি: ${formatFeeLabelBn(parsedBatchFee)} · শিফট: ${cleanedShifts.length}টি`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  async function handleUpdateBatchStatus(batch: AdmissionBatch, nextStatus: BatchStatus) {
    if (!token) return;
    await fetch(`/api/admin/batches/${encodeURIComponent(batch.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadDashboard(token);
  }

  async function handleSaveBatchWorkspaceSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !activeBatch) return;
    const parsedWbFee = parseFeeInput(wbFee);
    if (parsedWbFee === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'আবেদন ফি দিন',
        text: 'বৈধ ফি লিখুন (বিনামূল্যে হলে 0 লিখুন)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const parsedWbSeats = parseSeatsInput(wbSeats);
    if (parsedWbSeats === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক আসন সংখ্যা দিন',
        text: 'আসন সংখ্যা ১ থেকে ৫০০০ এর মধ্যে হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const cleanedShifts = normalizeShiftsList(wbShifts);
    if (cleanedShifts.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'কমপক্ষে একটি শিফট দিন',
        text: 'ব্যাচে অন্তত ১টি শিফটের নাম/সময় লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const res = await fetch(`/api/admin/batches/${encodeURIComponent(activeBatch.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: wbTitle.trim() || activeBatch.title,
        batchCode: wbBatchCode.trim().toUpperCase() || activeBatch.batchCode,
        courseId: wbCourseId || activeBatch.courseId,
        applicationStart: wbStart,
        applicationDeadline: wbDeadline,
        status: wbStatus,
        seats: parsedWbSeats,
        applicationFee: parsedWbFee,
        shifts: cleanedShifts,
        level: wbLevel.trim(),
        cycleNo: wbCycleNo.trim(),
        examDate: wbExamDate.trim(),
        examTime: wbExamTime.trim(),
        examVenue: wbExamVenue.trim(),
        syncToApplications: wbSyncApps,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'আপডেট ব্যর্থ হয়েছে',
        text: json.message || 'ব্যাচের তথ্য সংরক্ষণ করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setShowBatchSettings(false);
    await loadDashboard(token);
    await Swal.fire({
      icon: 'success',
      title: 'ব্যাচের তথ্য, ফি ও শিফট সংরক্ষিত হয়েছে',
      text: `ফি: ${formatFeeLabelBn(parsedWbFee)} · শিফট: ${cleanedShifts.length}টি`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  async function handleDeleteBatch(batch: AdmissionBatch) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য ব্যাচ মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${batch.title} মুছে ফেলবেন?`,
      text: 'ব্যাচটি তালিকা থেকে মুছে যাবে (আবেদনসমূহ সংরক্ষিত থাকবে)।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'থাক',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/batches/${encodeURIComponent(batch.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    if (activeBatchId === batch.id) setActiveBatchId(null);
    await loadDashboard(token);
  }

  async function handleBulkDeleteBatches() {
    if (!token || batchSelection.selectedIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য ব্যাচ মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBulkDeletingKey('batches');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: batchSelection.selectedIds,
        labelBn: 'ব্যাচ',
        getUrl: (id) => `/api/admin/batches/${encodeURIComponent(id)}`,
        warningText: 'নির্বাচিত ব্যাচগুলো তালিকা থেকে মুছে যাবে (আবেদনসমূহ সংরক্ষিত থাকবে)।',
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (activeBatchId && batchSelection.selectedSet.has(activeBatchId)) {
          setActiveBatchId(null);
        }
        batchSelection.clear();
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function handlePublishBatchNotice(batch: AdmissionBatch) {
    if (!token) return;
    const noticeMsg = `${batch.courseName} (${batch.title}) ব্যাচে অনলাইনে আবেদনের শেষ তারিখ ${batch.applicationDeadline}। সম্ভাব্য ভর্তি পরীক্ষা: ${batch.examDate} (${batch.examTime}), স্থান: ${batch.examVenue}।`;
    const res = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text: noticeMsg, important: true }),
    });
    if (res.ok) {
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: 'ব্যাচ নোটিশ প্রকাশিত হয়েছে',
        text: 'মূল পোর্টালের নোটিশ বোর্ডে এটি যুক্ত হয়েছে।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleSaveAttendanceSession() {
    if (!token || !activeBatch) return;
    setSavingAtt(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          batchId: activeBatch.id,
          date: attDate,
          presentRefs: attPresentRefs,
        }),
      });
      if (res.ok) {
        await loadDashboard(token);
        await Swal.fire({
          icon: 'success',
          title: 'দৈনিক হাজিরা সংরক্ষিত হয়েছে',
          text: `${attDate} তারিখে ${attPresentRefs.length} জন উপস্থিত চিহ্নিত হয়েছেন।`,
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingAtt(false);
    }
  }

  function handleImageUpload(file: File | null, onLoad: (dataUrl: string) => void) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'অনুগ্রহ করে ২ মেগাবাইটের কম সাইজের ছবি (PNG/JPG/SVG/WEBP) আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result) onLoad(result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAddCourse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    const parsedFee = parseFeeInput(courseAdmissionFee);
    if (parsedFee === undefined) {
      await Swal.fire({
        icon: 'warning',
        title: 'কোর্সের আবেদন ফি দিন',
        text: 'ফি লিখুন (বিনামূল্যে হলে 0 লিখুন)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const cleanedShifts = normalizeShiftsList(courseShifts);
    if (cleanedShifts.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'শিফটের নাম লিখুন',
        text: 'কমপক্ষে ১টি শিফট নির্ধারণ করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const res = await fetch('/api/admin/courses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        titleBn: courseTitleBn.trim(),
        titleEn: (courseTitleEn || courseTitleBn).trim(),
        codePrefix: courseCode.trim().toUpperCase(),
        duration: courseDuration.trim(),
        seats: parseSeatsInput(courseSeats) ?? 30,
        admissionFee: parsedFee,
        shifts: cleanedShifts,
        minAge: Number(sanitizeDigitsInput(courseMinAge, 2)) || 18,
        maxAge: Number(sanitizeDigitsInput(courseMaxAge, 2)) || 45,
        session: courseSession.trim(),
        examVenue: courseVenue.trim(),
        description: courseDesc.trim(),
        imageUrl: courseImageUrl.trim(),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'ট্রেড যোগ করা যায়নি',
        text: json.message || 'সঠিক তথ্য দিয়ে পুনরায় চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setCourseTitleBn('');
    setCourseTitleEn('');
    setCourseCode('');
    setCourseAdmissionFee('');
    setCourseDesc('');
    setCourseImageUrl('');
    await loadDashboard(token);
    await Swal.fire({
      icon: 'success',
      title: 'নতুন ট্রেড / কোর্স যোগ হয়েছে',
      text: `আবেদন ফি: ${formatFeeLabelBn(parsedFee)} · শিফট: ${cleanedShifts.length}টি`,
      confirmButtonColor: '#0c3b2e',
    });
  }

  async function handleSaveEditedCourse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !editingCourse) return;
    const cleanedShifts = normalizeShiftsList(editingCourse.shifts);
    if (cleanedShifts.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'শিফটের নাম লিখুন',
        text: 'কমপক্ষে ১টি শিফট নির্ধারণ করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const res = await fetch(`/api/admin/courses/${encodeURIComponent(editingCourse.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...editingCourse,
        admissionFee: parseFeeInput(editingCourse.admissionFee ?? 0) ?? 0,
        shifts: cleanedShifts,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'ট্রেড আপডেট হয়নি',
        text: json.message || 'তথ্য সংরক্ষণে সমস্যা হয়েছে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setEditingCourse(null);
    await loadDashboard(token);
    await Swal.fire({
      icon: 'success',
      title: 'ট্রেড তথ্য আপডেট হয়েছে',
      confirmButtonColor: '#0c3b2e',
    });
  }

  async function handleToggleCourse(course: CourseItem) {
    if (!token) return;
    await fetch(`/api/admin/courses/${encodeURIComponent(course.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: !course.active }),
    });
    await loadDashboard(token);
  }

  async function handleDeleteCourse(course: CourseItem) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য কোর্স মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${course.titleBn} মুছে ফেলবেন?`,
      text: 'কোর্সটি তালিকা থেকে মুছে যাবে (পূর্ববর্তী আবেদনসমূহ সংরক্ষিত থাকবে)।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/courses/${encodeURIComponent(course.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    await loadDashboard(token);
  }

  async function handleBulkDeleteCourses() {
    if (!token || courseSelection.selectedIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য কোর্স মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBulkDeletingKey('courses');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: courseSelection.selectedIds,
        labelBn: 'কোর্স / ট্রেড',
        getUrl: (id) => `/api/admin/courses/${encodeURIComponent(id)}`,
        warningText: 'নির্বাচিত কোর্সগুলো তালিকা থেকে মুছে যাবে (পূর্ববর্তী আবেদনসমূহ সংরক্ষিত থাকবে)।',
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (editingCourse && courseSelection.selectedSet.has(editingCourse.id)) {
          setEditingCourse(null);
        }
        courseSelection.clear();
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function handleSaveSiteSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settingsForm),
      });
      const json = (await res.json()) as { status: string; settings?: SiteSettings; message?: string };
      if (res.ok && json.settings) {
        setSettingsForm({ ...DEFAULT_SITE_SETTINGS, ...json.settings });
        window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail: json.settings }));
        if (firebase.user && firebase.isAdmin) {
          void syncSiteSettingsToCloud(json.settings, firebase.user.uid)
            .then(() => autoSync.markSettingsSynced(json.settings!))
            .catch(() => {});
        }
        await loadDashboard(token);
        await Swal.fire({
          icon: 'success',
          title: 'প্রতিষ্ঠান ও লোগো সেটিংস সংরক্ষিত হয়েছে',
          text: 'সকল পেজ, পিডিএফ ও হাজিরা শীটে নতুন তথ্য কার্যকর হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'সেটিংস সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAddNotice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !noticeText.trim()) return;
    const res = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text: noticeText.trim(), important: true }),
    });
    if (res.ok) {
      setNoticeText('');
      await loadDashboard(token);
    }
  }

  async function handleDeleteNotice(id: string) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য নোটিশ মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'নোটিশটি মুছে ফেলবেন?',
      text: 'নোটিশটি হোম পোর্টাল থেকে স্থায়ীভাবে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/notices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    await loadDashboard(token);
  }

  async function handleBulkDeleteNotices() {
    if (!token || noticeSelection.selectedIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য নোটিশ মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBulkDeletingKey('notices');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: noticeSelection.selectedIds,
        labelBn: 'নোটিশ',
        getUrl: (id) => `/api/admin/notices/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        noticeSelection.clear();
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function submitNewJob(publishActive: boolean) {
    if (!token) return;
    if (!jobTitle.trim() || !jobCompany.trim() || !jobLocation.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'পদের নাম, প্রতিষ্ঠান ও কর্মস্থল লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const res = await fetch('/api/admin/jobs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: jobTitle,
        company: jobCompany,
        location: jobLocation,
        category: jobCategory,
        jobType,
        salary: jobSalary,
        vacancies: Number(jobVacancies),
        deadline: jobDeadline,
        requiredCourse: jobCourse,
        memoNo: jobMemoNo.trim() || undefined,
        qualification: jobQualification.trim() || undefined,
        description: jobDesc,
        active: publishActive,
      }),
    });
    if (res.ok) {
      setJobTitle('');
      setJobCompany('');
      setJobLocation('');
      setJobSalary('');
      setJobMemoNo('');
      setJobQualification('');
      setJobDesc('');
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: publishActive ? 'চাকরির বিজ্ঞপ্তি প্রকাশিত' : 'ড্রাফট হিসেবে সংরক্ষিত',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleSaveEditedJob(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !editingJob) return;
    const res = await fetch(`/api/admin/jobs/${encodeURIComponent(editingJob.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(editingJob),
    });
    if (res.ok) {
      setEditingJob(null);
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: 'বিজ্ঞপ্তি আপডেট হয়েছে',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleToggleJob(job: JobPosting) {
    if (!token) return;
    await fetch(`/api/admin/jobs/${encodeURIComponent(job.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: !job.active }),
    });
    await loadDashboard(token);
  }

  async function handleDeleteJob(id: string) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য জব সার্কুলার মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'জব সার্কুলারটি মুছে ফেলবেন?',
      text: 'সার্কুলারটি স্থায়ীভাবে তালিকা থেকে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/jobs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    await loadDashboard(token);
  }

  async function handleBulkDeleteJobs() {
    if (!token || jobSelection.selectedIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য জব সার্কুলার মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBulkDeletingKey('jobs');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: jobSelection.selectedIds,
        labelBn: 'জব সার্কুলার',
        getUrl: (id) => `/api/admin/jobs/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (editingJob && jobSelection.selectedSet.has(editingJob.id)) {
          setEditingJob(null);
        }
        jobSelection.clear();
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function handleJobAppStatus(id: string, status: JobApplication['status']) {
    if (!token) return;
    await fetch(`/api/admin/job-applications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    await loadDashboard(token);
  }

  function openJobAppDetail(ja: JobApplication) {
    setDetailJobApp(ja);
    setDetailJobTab('manage');
    setEditJobAppStatus(ja.status);
    setEditInterviewDate(ja.interviewDate || '');
    setEditInterviewTime(ja.interviewTime || '');
    setEditInterviewVenue(ja.interviewVenue || 'ফেঞ্চুগঞ্জ টিটিসি সম্মেলন কক্ষ');
    setEditAdminRemarks(ja.adminRemarks || '');
  }

  async function handleSaveJobAppDetail() {
    if (!token || !detailJobApp) return;
    setSavingJobApp(true);
    try {
      const res = await fetch(`/api/admin/job-applications/${encodeURIComponent(detailJobApp.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: editJobAppStatus,
          interviewDate: editInterviewDate,
          interviewTime: editInterviewTime,
          interviewVenue: editInterviewVenue,
          adminRemarks: editAdminRemarks,
        }),
      });
      const json = (await res.json()) as { status: string; application?: JobApplication };
      if (res.ok && json.application) {
        setDetailJobApp(json.application);
        await loadDashboard(token);
        await Swal.fire({
          icon: 'success',
          title: 'জব আবেদন আপডেট হয়েছে',
          text: 'অবস্থা, সাক্ষাৎকারের সময়সূচি ও মন্তব্য সংরক্ষিত হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingJobApp(false);
    }
  }

  async function handleBulkJobAppUpdate() {
    if (!token || selectedJobAppIds.length === 0) return;
    const res = await fetch('/api/admin/job-applications/bulk-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ids: selectedJobAppIds,
        status: bulkJobStatus,
        interviewDate: bulkInterviewDate || undefined,
        interviewTime: bulkInterviewDate ? bulkInterviewTime : undefined,
        interviewVenue: bulkInterviewDate ? bulkInterviewVenue : undefined,
      }),
    });
    if (res.ok) {
      const count = selectedJobAppIds.length;
      setSelectedJobAppIds([]);
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: `${count}টি আবেদন আপডেট হয়েছে`,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleDeleteJobApp(id: string) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য জব আবেদন মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'জব আবেদনটি মুছে ফেলবেন?',
      text: 'আবেদন ও সংযুক্ত ডকুমেন্ট স্থায়ীভাবে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/job-applications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    if (detailJobApp?.id === id) setDetailJobApp(null);
    setSelectedJobAppIds((prev) => prev.filter((item) => item !== id));
    await loadDashboard(token);
  }

  async function handleBulkDeleteJobApps() {
    if (!token || selectedJobAppIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য জব আবেদন মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const deletingIds = [...selectedJobAppIds];
    setBulkDeletingKey('jobApps');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: deletingIds,
        labelBn: 'জব আবেদন',
        getUrl: (id) => `/api/admin/job-applications/${encodeURIComponent(id)}`,
        warningText: 'নির্বাচিত আবেদন ও সংযুক্ত ডকুমেন্ট স্থায়ীভাবে মুছে যাবে।',
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (detailJobApp && deletingIds.includes(detailJobApp.id)) {
          setDetailJobApp(null);
        }
        setSelectedJobAppIds([]);
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function handleApproveEmployerReq(reqItem: EmployerJobRequest) {
    if (!token) return;
    const res = await fetch(
      `/api/admin/employer-requests/${encodeURIComponent(reqItem.id)}/approve`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok) {
      await loadDashboard(token);
      await Swal.fire({
        icon: 'success',
        title: 'চাকরি অনুমোদিত ও প্রকাশিত',
        text: `${reqItem.company} — ${reqItem.title} এখন জব পোর্টালে সক্রিয়।`,
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleRejectEmployerReq(id: string) {
    if (!token) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য অনুরোধ বাতিল বা মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'অনুরোধ বাতিল করবেন?',
      text: 'নিয়োগদাতার এই অনুরোধটি তালিকা থেকে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, বাতিল করুন',
      cancelButtonText: 'থাক',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/employer-requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({ icon: 'error', title: 'বাতিল করা যায়নি', text: err.message || 'অনুমতি নেই।', confirmButtonColor: '#0c3b2e' });
      return;
    }
    await loadDashboard(token);
  }

  async function handleBulkDeleteEmployerReqs() {
    if (!token || employerReqSelection.selectedIds.length === 0) return;
    if (!canAction('delete_records')) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য অনুরোধ মুছে ফেলার অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setBulkDeletingKey('employerReqs');
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: employerReqSelection.selectedIds,
        labelBn: 'নিয়োগদাতার অনুরোধ',
        getUrl: (id) => `/api/admin/employer-requests/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        employerReqSelection.clear();
        await loadDashboard(token);
      }
    } finally {
      setBulkDeletingKey(null);
    }
  }

  async function handleDownloadAttendancePdf() {
    if (!sheetRef.current) return;
    setGeneratingSheetPdf(true);
    try {
      const orientation = sheetType === 'class15' ? 'landscape' : 'portrait';
      const fileTag =
        sheetType === 'exam'
          ? 'Exam-Attendance'
          : sheetType === 'class15'
            ? `Class-Register-${sheetDateColumns.length}Day`
            : 'Merit-Seat-Plan';
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `FenchuganjTTC-${fileTag}-${sheetDateLabel}.pdf`,
        orientation,
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: `ফেঞ্চুগঞ্জ টিটিসি — ${fileTag} (${sheetDateLabel})`,
      });
    } catch (err) {
      console.error('Attendance sheet PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'তালিকাটি অনেক বড় হলে বা কোনো ত্রুটি হলে অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingSheetPdf(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--paper)] p-4">
        <p className="text-sm font-semibold text-[var(--muted)]">অ্যাডমিন পোর্টাল যাচাই হচ্ছে...</p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-[var(--paper)] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[var(--line)] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[var(--line)]">
            <img
              src={settings.govtSealUrl || '/images/bd-seal.svg'}
              alt="Govt Seal"
              className="w-10 h-10 object-contain"
            />
            <div>
              <h1 className="text-lg font-extrabold text-[var(--green-900)]">
                {settings.portalShortName} — অ্যাডমিন প্যানেল
              </h1>
              <p className="text-xs text-[var(--muted)]">
                {settings.instituteNameBn} · {settings.addressBn}
              </p>
            </div>
          </div>

          {needsSetup ? (
            <form onSubmit={(e) => void handleClaim(e)} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[var(--green-50)] border border-[var(--line)] space-y-1">
                <h2 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-1.5">
                  <i className="bi bi-person-plus-fill" aria-hidden="true"></i>
                  এককালীন প্রধান অ্যাডমিন অ্যাকাউন্ট তৈরি
                </h2>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  এই অপশনটি শুধুমাত্র প্রথমবারই দেখাবে। একবার অ্যাকাউন্ট তৈরি হয়ে গেলে অন্য যেকোনো ব্রাউজার বা ডিভাইস থেকেও আর কখনো এই ফর্ম আসবে না।
                </p>
              </div>
              <div>
                <label className="form-label" htmlFor="setupDisplayName">
                  পূর্ণ নাম
                </label>
                <input
                  id="setupDisplayName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  className="form-control"
                  placeholder="যেমন: তামীম আহমেদ"
                  value={setupDisplayName}
                  onChange={(e) => setSetupDisplayName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="setupUsername">
                  অ্যাডমিন ইউজারনেম (ইংরেজি ছোট হাতের অক্ষর)
                </label>
                <input
                  id="setupUsername"
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  className="form-control"
                  placeholder="admin"
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="setupEmail">
                  ইমেইল (ঐচ্ছিক)
                </label>
                <input
                  id="setupEmail"
                  type="email"
                  maxLength={120}
                  className="form-control"
                  placeholder="admin@example.com"
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="setupPass">
                  নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                </label>
                <input
                  id="setupPass"
                  type="password"
                  required
                  minLength={6}
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="confirmSetupPass">
                  পাসওয়ার্ড নিশ্চিত করুন
                </label>
                <input
                  id="confirmSetupPass"
                  type="password"
                  required
                  minLength={6}
                  className="form-control"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              <button type="submit" disabled={authSubmitting} className="btn-search">
                {authSubmitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'অ্যাডমিন অ্যাকাউন্ট তৈরি ও প্রবেশ করুন'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Mode Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setLoginMode('email')}
                  className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    loginMode === 'email'
                      ? 'bg-[var(--green-900)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <i className="bi bi-envelope-fill mr-1" aria-hidden="true"></i>
                  ইমেইল ও Google
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMode('password')}
                  className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    loginMode === 'password'
                      ? 'bg-[var(--green-900)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <i className="bi bi-key-fill mr-1" aria-hidden="true"></i>
                  স্টাফ / পাসকোড
                </button>
              </div>

              {loginMode === 'email' ? (
                <div className="space-y-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink)]">ইমেইল ও Google অ্যাডমিন লগইন</h2>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      পাসকোড ছাড়াই আপনার অনুমোদিত ইমেইল বা Google অ্যাকাউন্ট দিয়ে যেকোনো ডিভাইস থেকে নিরাপদে প্রবেশ করুন।
                    </p>
                  </div>

                  {(loginError || firebase.authError) && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold leading-relaxed">
                      <i className="bi bi-exclamation-circle-fill mr-1.5" aria-hidden="true"></i>
                      {loginError || firebase.authError}
                    </div>
                  )}

                  {firebase.user?.email && firebase.isAdmin && (
                    <button
                      type="button"
                      disabled={authSubmitting}
                      onClick={() => void handleResumeFirebaseAdminLogin()}
                      className="w-full py-3 px-4 rounded-xl bg-[var(--green-900)] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer disabled:opacity-60 shadow-sm"
                    >
                      <i className="bi bi-shield-check text-base" aria-hidden="true"></i>
                      <span className="truncate">
                        {authSubmitting ? 'প্রবেশ করা হচ্ছে...' : `${firebase.user.email} হিসেবে সরাসরি প্রবেশ করুন`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={authSubmitting || firebase.authBusy}
                    onClick={() => void handleGoogleAdminLogin()}
                    className="w-full py-2.5 px-4 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--paper)] text-[var(--ink)] text-sm font-extrabold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <i className="bi bi-google text-[#ea4335]" aria-hidden="true"></i>
                    <span>{authSubmitting ? 'যাচাই হচ্ছে...' : 'Google দিয়ে লগইন করুন'}</span>
                  </button>

                  <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--muted)]">
                    <span className="flex-1 h-px bg-[var(--line)]"></span>
                    <span>অথবা ইমেইল ও পাসওয়ার্ড</span>
                    <span className="flex-1 h-px bg-[var(--line)]"></span>
                  </div>

                  <form onSubmit={(e) => void handleEmailAdminLogin(e)} className="space-y-3">
                    <div>
                      <label className="form-label" htmlFor="adminEmailLogin">
                        অ্যাডমিন ইমেইল
                      </label>
                      <input
                        id="adminEmailLogin"
                        type="email"
                        required
                        className="form-control"
                        placeholder="admin@example.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="form-label mb-0" htmlFor="adminEmailPass">
                          পাসওয়ার্ড
                        </label>
                        <button
                          type="button"
                          onClick={() => void handlePasswordReset()}
                          className="text-[11px] font-bold text-[var(--green-700)] hover:underline cursor-pointer"
                        >
                          পাসওয়ার্ড ভুলে গেছেন?
                        </button>
                      </div>
                      <input
                        id="adminEmailPass"
                        type="password"
                        required
                        className="form-control"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                    <button type="submit" disabled={authSubmitting || firebase.authBusy} className="btn-search">
                      {authSubmitting ? 'যাচাই হচ্ছে...' : 'ইমেইল দিয়ে লগইন করুন'}
                    </button>
                  </form>

                  <button
                    type="button"
                    disabled={authSubmitting || firebase.authBusy}
                    onClick={() => void handlePasswordReset()}
                    className="w-full py-2 px-3 rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="bi bi-envelope-arrow-up-fill" aria-hidden="true"></i>
                    ইমেইলে পাসওয়ার্ড রিসেট / রিকভার লিংক পাঠান
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink)]">স্টাফ / পাসকোড লগইন</h2>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      প্রশিক্ষক, হিসাবরক্ষক বা অপারেটর অ্যাকাউন্ট অথবা Secrets পাসকোড দিয়ে প্রবেশ করুন।
                    </p>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="adminUser">
                      ইউজারনেম বা ইমেইল (ঐচ্ছিক)
                    </label>
                    <input
                      id="adminUser"
                      type="text"
                      className="form-control"
                      placeholder="খালি রাখলে প্রধান অ্যাডমিন হিসেবে লগইন হবে"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="adminPass">
                      পাসওয়ার্ড / পাসকোড
                    </label>
                    <input
                      id="adminPass"
                      type="password"
                      required
                      className="form-control"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <button type="submit" disabled={authSubmitting} className="btn-search">
                    {authSubmitting ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
                  </button>
                  <p className="text-[11px] text-[var(--muted)] text-center flex items-center justify-center gap-1.5">
                    <i className="bi bi-lock-fill text-[var(--green-700)]" aria-hidden="true"></i>
                    পাসকোড না জানলে &lsquo;ইমেইল ও Google&rsquo; ট্যাব ব্যবহার করুন।
                  </p>
                </form>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-[var(--line)] text-center">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="text-xs font-bold text-[var(--green-700)] hover:underline"
            >
              <i className="bi bi-arrow-left" aria-hidden="true"></i> মূল পোর্টালে ফিরে যান
            </a>
          </div>
        </div>
      </div>
    );
  }

  const todayISO = getTodayDateISO();
  const selectedCount = apps.filter((a) => a.appStatus === 'নির্বাচিত').length;
  const pendingCount = apps.filter((a) => a.appStatus === 'অপেক্ষমাণ').length;
  const placedCount = apps.filter((a) => a.traineeStatus === 'চাকরিতে নিযুক্ত').length;
  const openBatchesCount = batches.filter((b) => b.status === 'ভর্তি খোলা').length;
  const jobReadyTrainees = apps.filter((a) => a.appStatus === 'নির্বাচিত' && a.jobReady);

  // Admissions tab filtering
  const filteredApps = apps.filter((a) => {
    const matchesStatus =
      appStatusFilter === 'সব' ||
      (appStatusFilter === 'চাকরি-প্রস্তুত'
        ? a.appStatus === 'নির্বাচিত' && Boolean(a.jobReady)
        : a.appStatus === appStatusFilter);
    const chosenBatch = batches.find((b) => b.id === appBatchFilter);
    const matchesB = appBatchFilter === 'সব' || (chosenBatch ? matchesBatch(a, chosenBatch) : true);
    const q = appSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      a.ref.toLowerCase().includes(q) ||
      a.nameBn.toLowerCase().includes(q) ||
      a.nameEn.toLowerCase().includes(q) ||
      a.mobile.includes(q) ||
      a.nid.includes(q);
    return matchesStatus && matchesB && matchesSearch;
  });

  const totalAppPages = Math.max(1, Math.ceil(filteredApps.length / APP_PAGE_SIZE));
  const safeAppPage = Math.min(appPage, totalAppPages);
  const pagedApps = filteredApps.slice(
    (safeAppPage - 1) * APP_PAGE_SIZE,
    safeAppPage * APP_PAGE_SIZE
  );

  // Inside-Batch Workspace data
  const activeBatchApps = activeBatch ? apps.filter((a) => matchesBatch(a, activeBatch)) : [];
  const activeBatchFilteredApps = activeBatchApps.filter((a) => {
    const okSt = batchDataStatus === 'সব' || a.appStatus === batchDataStatus;
    const q = batchDataSearch.trim().toLowerCase();
    const okQ =
      !q ||
      a.ref.toLowerCase().includes(q) ||
      a.nameBn.toLowerCase().includes(q) ||
      a.nameEn.toLowerCase().includes(q) ||
      a.mobile.includes(q);
    return okSt && okQ;
  });
  const activeBatchAttendanceSessions = activeBatch
    ? attendanceLogs.filter((l) => l.batchId === activeBatch.id)
    : [];
  const rollCallCandidates = activeBatchApps.filter((a) =>
    attShowAllApplicants ? true : a.appStatus === 'নির্বাচিত'
  );

  // Attendance Sheet Generator data
  const sheetSelectedBatchObj = batches.find((b) => b.id === sheetBatchFilter) || null;
  const sheetRows = apps.filter((a) => {
    if (sheetSelectedBatchObj && !matchesBatch(a, sheetSelectedBatchObj)) return false;
    if (!sheetSelectedBatchObj && sheetCourseFilter !== 'all' && a.courseId !== sheetCourseFilter) {
      return false;
    }
    if (sheetStatusScope !== 'all' && a.appStatus !== sheetStatusScope) return false;
    return true;
  });

  const sheetBatchSessions = sheetSelectedBatchObj
    ? attendanceLogs.filter((l) => l.batchId === sheetSelectedBatchObj.id)
    : [];

  const sheetDateColumns = buildAttendanceDateColumns({
    mode: sheetDateMode,
    startDate: sheetStartDate,
    dayCount: clampAttendanceDayCount(sheetDayCount, 15),
    skipFriday: sheetSkipFriday,
    skipSaturday: sheetSkipSaturday,
    customDates: sheetCustomDates,
    recordedSessions: sheetBatchSessions,
  });

  // Filtered job applications
  const filteredJobApps = jobApps.filter((ja) => {
    const okStatus = jobAppStatusFilter === 'সব' || ja.status === jobAppStatusFilter;
    const okJob = jobAppJobFilter === 'সব' || ja.jobId === jobAppJobFilter;
    const q = jobAppSearch.trim().toLowerCase();
    const okSearch =
      !q ||
      ja.applicantName.toLowerCase().includes(q) ||
      (ja.applicantNameBn || '').toLowerCase().includes(q) ||
      ja.mobile.includes(q) ||
      ja.id.toLowerCase().includes(q) ||
      (ja.ttcRoll || '').toLowerCase().includes(q);
    return okStatus && okJob && okSearch;
  });

  function guardedDownloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
    if (!canAction('export_data')) {
      void Swal.fire({
        icon: 'warning',
        title: 'এক্সপোর্ট সীমাবদ্ধ',
        text: `আপনার রোল (${getRoleLabelBn(currentRole)}) এর জন্য CSV/রিপোর্ট এক্সপোর্ট অনুমতি নেই।`,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    downloadCsv(filename, headers, rows);
  }

  function exportApplicationsCsv(list: ApplicationRecord[], prefix: string) {
    guardedDownloadCsv(
      `${prefix}-${todayISO}.csv`,
      [
        'Roll',
        'Batch',
        'Level',
        'Cycle',
        'Name (Bn)',
        'Name (En)',
        'Course',
        'Shift',
        'Mobile',
        'Email',
        'NID',
        'Religion',
        'Nationality',
        'Present Address',
        'Permanent Address',
        'App Status',
        'Trainee Status',
        'Job Ready',
        'Placed Company',
      ],
      list.map((a) => [
        a.ref,
        a.batch || '',
        a.level || '',
        a.cycleNo || '',
        a.nameBn,
        a.nameEn,
        a.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স',
        a.shift,
        a.mobile,
        a.email || '',
        a.nid,
        a.religion || '',
        a.nationality || '',
        [a.area, a.postOffice, a.upazila, a.district].filter(Boolean).join(', '),
        [a.permanentVillageBn, a.permanentPostBn, a.permanentUpazilaBn, a.permanentDistrictBn]
          .filter(Boolean)
          .join(', '),
        a.appStatus,
        a.traineeStatus || 'প্রক্রিয়াধীন',
        a.jobReady ? 'Yes' : 'No',
        a.placedCompany || '',
      ])
    );
  }

  function exportAttendanceSheetCsv() {
    const dayHeaders =
      sheetType === 'class15'
        ? sheetDateColumns.map((col) =>
            col.isoDate ? `${col.isoDate}${col.subLabel ? ` (${col.subLabel})` : ''}` : col.label
          )
        : [];
    const headers =
      sheetType === 'class15'
        ? [
            'Sl',
            'Roll',
            'Name (Bn)',
            'Name (En)',
            'Mobile',
            'Batch',
            ...dayHeaders,
            'Present Days',
            ...(sheetShowPercent ? ['Attendance %'] : []),
            ...(sheetShowSignCol ? ['Signature'] : []),
          ]
        : ['Sl', 'Roll', 'Name (Bn)', 'Name (En)', 'Father Name', 'Course', 'Shift', 'Mobile', 'Status', 'Signature/Remarks'];

    const rows = sheetRows.map((a, idx) => {
      if (sheetType === 'class15') {
        let presentCount = 0;
        let recordedColCount = 0;
        const marks = sheetDateColumns.map((col) => {
          if (!sheetFillSavedMarks) return '';
          const session = resolveSessionForColumn(col, sheetBatchSessions, sheetDateMode);
          if (!session) return '';
          recordedColCount += 1;
          const isPresent = session.presentRefs.includes(a.ref);
          if (isPresent) presentCount += 1;
          return isPresent ? 'P' : 'A';
        });
        const pct = recordedColCount > 0 ? `${Math.round((presentCount / recordedColCount) * 100)}%` : '';
        return [
          idx + 1,
          a.ref,
          a.nameBn,
          a.nameEn,
          a.mobile,
          a.batch || '',
          ...marks,
          recordedColCount > 0 ? presentCount : '',
          ...(sheetShowPercent ? [pct] : []),
          ...(sheetShowSignCol ? [''] : []),
        ];
      }
      return [
        idx + 1,
        a.ref,
        a.nameBn,
        a.nameEn,
        a.fnameBn,
        a.courseName || '',
        a.shift,
        a.mobile,
        a.appStatus,
        '',
      ];
    });
    guardedDownloadCsv(`fenchuganjttc-attendance-sheet-${sheetType}-${todayISO}.csv`, headers, rows);
  }

  function exportJobAppsCsv() {
    guardedDownloadCsv(
      `fenchuganjttc-job-applications-${todayISO}.csv`,
      [
        'Applicant (En)',
        'Applicant (Bn)',
        'Father Name',
        'Mother Name',
        'DOB',
        'Gender',
        'NID',
        'Mobile',
        'Email',
        'Present District',
        'Quota',
        'SSC',
        'HSC',
        'IT Proficiency',
        'TTC Roll',
        'Job Title',
        'Company',
        'Trade',
        'Experience',
        'Status',
        'Applied At',
      ],
      filteredJobApps.map((ja) => [
        ja.applicantName,
        ja.applicantNameBn || '',
        ja.fatherName || '',
        ja.motherName || '',
        ja.dob || '',
        ja.gender || '',
        ja.nidNumber || '',
        ja.mobile,
        ja.email || '',
        ja.presentAddress?.district || '',
        ja.quota || '',
        ja.ssc?.examination
          ? `${ja.ssc.examination} (${ja.ssc.boardOrUniversity} ${ja.ssc.passingYear})`
          : '',
        ja.hsc?.examination
          ? `${ja.hsc.examination} (${ja.hsc.boardOrUniversity} ${ja.hsc.passingYear})`
          : '',
        ja.itProficiency || '',
        ja.ttcRoll || 'General',
        ja.jobTitle,
        ja.company,
        ja.trade,
        ja.experience,
        ja.status,
        ja.appliedAt,
      ])
    );
  }

  const sectionLabels: Record<AdminSection, string> = {
    overview: 'ড্যাশবোর্ড ওভারভিউ',
    batches: activeBatch ? `ভর্তি ব্যাচ · ${activeBatch.title}` : 'ভর্তি ব্যাচ ও সময়সীমা',
    admissions: 'ভর্তি আবেদন ব্যবস্থাপনা',
    student_users: 'স্টুডেন্ট অ্যাকাউন্ট ও ইউজার ব্যবস্থাপনা',
    admission_results: 'ভর্তি পরীক্ষার রেজাল্ট ও মেধাতালিকা শীট',
    attendance_sheets: 'অটোমেটিক হাজিরা শীট ও রিপোর্ট',
    monthly_registers: '৩ মাসের হাজিরা শীট, স্টাফ রেজিস্টার ও প্রিন্ট টুলস',
    bulk_docs: 'বাল্ক ডকুমেন্ট ডাউনলোড ও ব্যাচ প্রিন্ট (A4)',
    results: 'কোর্স মার্ক এন্ট্রি ও রেজাল্ট শীট',
    id_cards: 'প্রশিক্ষণার্থী আইডি কার্ড জেনারেটর',
    certificates: 'সনদপত্র ও যাচাই ব্যবস্থাপনা',
    faculty: 'প্রশিক্ষক ও স্টাফ ডিরেক্টরি',
    tickets: 'হেল্পডেস্ক ও সহায়তা টিকেট',
    internal_mail: 'অভ্যন্তরীণ মেইল ও ইনবক্স',
    sms_payments: 'স্বয়ংক্রিয় SMS ও পেমেন্ট সিমুলেশন',
    finance_advanced: 'আর্থিক বিবরণী, বৃত্তি, রিফান্ড ও রিসিট',
    receipt_hub: 'রশিদ ও অন্যান্য ডকুমেন্ট জেনারেটর (২৬ ধরন)',
    operations: 'রুটিন, পরীক্ষা, ডুপ্লিকেট সনদ ও মতামত',
    staff_hr: 'স্টাফ হাজিরা ও মাসিক বেতন',
    extended_hub: 'উন্নত হাজিরা, টার্গেটেড নোটিশ, ইভেন্ট, অ্যালামনাই ও ইমেইল',
    analytics: 'অ্যানালিটিক্স ও পরিসংখ্যান',
    smart_tools: 'স্মার্ট অ্যাকশন, অডিট, সিট প্ল্যান ও রিপোর্ট হাব',
    courses_notices: 'প্রশিক্ষণ কোর্স / ট্রেড ও নোটিশ',
    jobs: 'জব সার্কুলার ও চাকরিপ্রার্থী',
    system_tools: 'বাল্ক ইমপোর্ট, ব্যাকআপ, RBAC ও ২FA',
    firebase_backend: 'Firebase ক্লাউড ব্যাকএন্ড ও Firestore সিঙ্ক',
    site_settings: 'প্রতিষ্ঠান, লোগো ও স্বাক্ষর কন্ট্রোল',
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto bg-[var(--green-900)] text-white shrink-0 flex flex-col justify-between no-print">
        <div>
          <div className="px-5 py-4 border-b border-white/15 flex items-center gap-2.5">
            <img
              src={settings.govtSealUrl || '/images/bd-seal.svg'}
              alt="Govt Seal"
              className="w-8 h-8 object-contain"
            />
            <div className="min-w-0">
              <p className="font-extrabold text-sm leading-tight truncate">{settings.portalShortName}</p>
              <p className="text-[11px] text-[#cfe3da] truncate">অ্যাডমিন কন্ট্রোল প্যানেল</p>
            </div>
          </div>

          <nav className="p-2.5 sm:p-3 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar" aria-label="অ্যাডমিন নেভিগেশন">
            {(
              [
                { id: 'overview', icon: 'bi-grid-1x2-fill', label: 'ওভারভিউ', count: 0 },
                { id: 'batches', icon: 'bi-layers-fill', label: 'ভর্তি ব্যাচ ও ডেটা', count: openBatchesCount },
                { id: 'admissions', icon: 'bi-people-fill', label: 'ভর্তি আবেদন', count: pendingCount },
                { id: 'student_users', icon: 'bi-person-lines-fill', label: 'স্টুডেন্ট অ্যাকাউন্ট', count: studentUsersCount },
                { id: 'admission_results', icon: 'bi-trophy-fill', label: 'ভর্তি পরীক্ষার রেজাল্ট শীট', count: admissionResults.length },
                { id: 'attendance_sheets', icon: 'bi-file-earmark-check-fill', label: 'হাজিরা শীট জেনারেটর', count: 0 },
                { id: 'monthly_registers', icon: 'bi-journal-check', label: '৩ মাসের হাজিরা ও রেজিস্টার', count: 0 },
                { id: 'bulk_docs', icon: 'bi-printer-fill', label: 'বাল্ক প্রিন্ট ও PDF', count: 0 },
                { id: 'results', icon: 'bi-clipboard2-data-fill', label: 'কোর্স মার্ক ও রেজাল্ট শীট', count: marks.length },
                { id: 'id_cards', icon: 'bi-person-vcard-fill', label: 'আইডি কার্ড জেনারেটর', count: selectedCount },
                { id: 'certificates', icon: 'bi-award-fill', label: 'সনদপত্র (Certificates)', count: certificates.length },
                { id: 'faculty', icon: 'bi-person-badge-fill', label: 'প্রশিক্ষক ও স্টাফ', count: faculty.length },
                { id: 'tickets', icon: 'bi-chat-square-dots-fill', label: 'হেল্পডেস্ক টিকেট', count: openTicketsCount },
                { id: 'internal_mail', icon: 'bi-envelope-paper-fill', label: 'অভ্যন্তরীণ মেইল', count: mailUnreadCount },
                { id: 'sms_payments', icon: 'bi-chat-dots-fill', label: 'SMS ও পেমেন্ট সিমুলেশন', count: smsLogs.length },
                { id: 'finance_advanced', icon: 'bi-receipt-cutoff', label: 'আয়-ব্যয়, বৃত্তি ও রিসিট', count: 0 },
                { id: 'receipt_hub', icon: 'bi-receipt', label: 'রশিদ ও ভাউচার জেনারেটর', count: 0 },
                { id: 'operations', icon: 'bi-calendar2-week-fill', label: 'রুটিন, পরীক্ষা ও মতামত', count: 0 },
                { id: 'staff_hr', icon: 'bi-person-workspace', label: 'স্টাফ হাজিরা ও বেতন', count: 0 },
                { id: 'extended_hub', icon: 'bi-calendar2-event-fill', label: 'হাজিরা+, ইভেন্ট ও অ্যালামনাই', count: 0 },
                { id: 'analytics', icon: 'bi-bar-chart-line-fill', label: 'অ্যানালিটিক্স ও রিপোর্ট', count: 0 },
                { id: 'smart_tools', icon: 'bi-lightning-charge-fill', label: 'স্মার্ট টুলস ও সিট প্ল্যান', count: 0 },
                { id: 'courses_notices', icon: 'bi-journal-text', label: 'কোর্স / ট্রেড ও নোটিশ', count: courses.length },
                { id: 'jobs', icon: 'bi-briefcase-fill', label: 'জব পোর্টাল', count: employerRequests.length },
                { id: 'system_tools', icon: 'bi-shield-lock-fill', label: 'ব্যাকআপ, ইমপোর্ট ও RBAC', count: 0 },
                { id: 'firebase_backend', icon: 'bi-cloud-check-fill', label: 'Firebase ক্লাউড ব্যাকএন্ড', count: 0 },
                { id: 'site_settings', icon: 'bi-gear-fill', label: 'লোগো, তথ্য ও স্বাক্ষর', count: 0 },
              ] as const
            )
              .filter((item) => canAccessSection(item.id))
              .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  if (item.id !== 'batches') setActiveBatchId(null);
                }}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer border-0 text-left transition-colors ${
                  section === item.id
                    ? 'bg-[var(--amber)] text-[#2a1d00] font-bold'
                    : 'bg-transparent text-white/85 hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                  <span>{item.label}</span>
                </span>
                {item.count > 0 && (
                  <span
                    className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                      section === item.id
                        ? 'bg-[#2a1d00]/15 text-[#2a1d00]'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-white/15 space-y-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 text-white hover:bg-white/20"
          >
            <i className="bi bi-box-arrow-up-right" aria-hidden="true"></i> পাবলিক পোর্টাল দেখুন
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-transparent border border-white/20 text-white hover:bg-white/10 cursor-pointer"
          >
            <i className="bi bi-box-arrow-right" aria-hidden="true"></i> লগ আউট
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[var(--line)] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print">
          <div className="text-sm font-bold text-[var(--ink)] truncate">
            {settings.portalShortName} /{' '}
            <span className="text-[var(--green-700)]">{sectionLabels[section]}</span>
            <span
              className={`ml-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                ROLE_METADATA[currentRole]?.badgeClass || 'bg-[#edf4eb] text-[var(--green-900)] border-[#cfe3da]'
              }`}
              title={`সক্রিয় রোল: ${getRoleLabelBn(currentRole)}`}
            >
              <i className="bi bi-shield-check" aria-hidden="true"></i>
              {adminRoleLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canAccessSection('firebase_backend') && (
              firebase.isAdmin ? (
                <button
                  type="button"
                  onClick={() => setSection('firebase_backend')}
                  title={
                    autoSync.status === 'syncing'
                      ? 'ক্লাউড Firestore-এ সিঙ্ক হচ্ছে…'
                      : autoSync.enabled
                        ? `অটো-সিঙ্ক চালু${autoSync.lastSyncedAt ? ` (সর্বশেষ: ${autoSync.lastSyncedAt})` : ''}`
                        : 'অটো-সিঙ্ক বন্ধ'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    autoSync.status === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : !autoSync.enabled
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  }`}
                >
                  <i
                    className={`bi ${
                      autoSync.status === 'syncing'
                        ? 'bi-arrow-repeat animate-spin'
                        : autoSync.status === 'error'
                          ? 'bi-cloud-slash'
                          : !autoSync.enabled
                            ? 'bi-cloud-minus'
                            : 'bi-cloud-check-fill'
                    }`}
                    aria-hidden="true"
                  ></i>
                  <span className="hidden sm:inline">
                    {autoSync.status === 'syncing'
                      ? 'সিঙ্ক হচ্ছে…'
                      : autoSync.status === 'error'
                        ? 'সিঙ্ক ত্রুটি'
                        : !autoSync.enabled
                          ? 'অটো-সিঙ্ক বন্ধ'
                          : 'অটো-সিঙ্ক চালু'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void firebase.signInWithGoogle()}
                  disabled={firebase.authBusy}
                  title="ক্লাউড সিঙ্ক চালু করুন"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <i className="bi bi-cloud-arrow-up-fill" aria-hidden="true"></i>
                  <span className="hidden sm:inline">
                    {firebase.authBusy ? 'সংযোগ হচ্ছে…' : 'ক্লাউড সিঙ্ক চালু করুন'}
                  </span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => void loadDashboard(token)}
              className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs font-bold text-[var(--ink)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-arrow-clockwise" aria-hidden="true"></i> রিফ্রেশ
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="lg:hidden px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] whitespace-nowrap"
            >
              পোর্টাল
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
            >
              লগ আউট
            </button>
          </div>
        </header>

        <main className="p-3 sm:p-6 space-y-5 max-w-[1400px] w-full mx-auto">
          {loadingData && !data ? (
            <div className="card-box">
              <PortalLoader
                mode="section"
                label="ড্যাশবোর্ড তথ্য লোড হচ্ছে..."
                subtitle="অনুগ্রহ করে একটু অপেক্ষা করুন"
                emblemUrl={settings.faviconUrl || settings.govtSealUrl}
                instituteName={settings.instituteNameBn}
              />
            </div>
          ) : effectivePermissions.sections.length === 0 ? (
            <div className="card-box text-center py-14 space-y-3">
              <i className="bi bi-shield-lock text-4xl text-amber-600" aria-hidden="true"></i>
              <h2 className="text-base font-extrabold text-[var(--green-900)]">
                প্রবেশাধিকার সীমাবদ্ধ
              </h2>
              <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                আপনার রোল ({getRoleLabelBn(currentRole)}) এর জন্য বর্তমানে কোনো মডিউলের অনুমতি চালু নেই। অনুগ্রহ করে প্রধান অ্যাডমিনের সাথে যোগাযোগ করুন।
              </p>
            </div>
          ) : !canAccessSection(section) ? (
            <div className="card-box text-center py-14 space-y-3">
              <i className="bi bi-shield-exclamation text-4xl text-red-600" aria-hidden="true"></i>
              <h2 className="text-base font-extrabold text-[var(--green-900)]">
                এই মডিউলে প্রবেশের অনুমতি নেই
              </h2>
              <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                আপনার রোল ({getRoleLabelBn(currentRole)}) এর জন্য &ldquo;{sectionLabels[section]}&rdquo; সীমাবদ্ধ করা হয়েছে।
              </p>
            </div>
          ) : (
            <>
              {/* ---------------- OVERVIEW ---------------- */}
              {section === 'overview' && (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
                      <p className="text-xs font-semibold text-[var(--muted)]">মোট ভর্তি আবেদন</p>
                      <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                        {apps.length}
                      </p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
                      <p className="text-xs font-semibold text-[var(--muted)]">অপেক্ষমাণ যাচাই</p>
                      <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
                        {pendingCount}
                      </p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
                      <p className="text-xs font-semibold text-[var(--muted)]">চালু ভর্তি ব্যাচ / নির্বাচিত</p>
                      <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
                        {openBatchesCount} / {selectedCount}
                      </p>
                    </div>
                    <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
                      <p className="text-xs font-semibold text-[var(--muted)]">জব আবেদন / প্লেসমেন্ট</p>
                      <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
                        {jobApps.length} / {placedCount}
                      </p>
                    </div>
                  </div>

                  {/* Course-wise Enrollment Trends Visual Analytics (Recharts) */}
                  {canAccessSection('analytics') && (
                    <CourseEnrollmentTrendsChart
                      applications={apps}
                      courses={courses}
                      batches={batches}
                      compact
                      onOpenFullAnalytics={() => setSection('analytics')}
                    />
                  )}

                  {/* bKash, Nagad & Rocket Payment Verification Breakdown & Reconciliation */}
                  {(canAccessSection('sms_payments') || canAccessSection('finance_advanced')) && (
                    <PaymentReconciliationWidget
                      token={token}
                      payments={payments}
                      compact
                      onRefresh={() => loadDashboard(token)}
                      onOpenFullPayments={() =>
                        setSection(canAccessSection('sms_payments') ? 'sms_payments' : 'finance_advanced')
                      }
                      onDownloadCsv={guardedDownloadCsv}
                    />
                  )}

                  {/* Active Batches Summary */}
                  <section className="card-box space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="card-heading">চলমান ভর্তি ব্যাচ ও আবেদনের শেষ তারিখ</h2>
                        <p className="text-xs text-[var(--muted)]">
                          আপনার রোলের অনুমতি অনুযায়ী দ্রুত মডিউল ও ব্যাচ পরিচালনা করুন
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canAccessSection('admission_results') && (
                          <button
                            type="button"
                            onClick={() => setSection('admission_results')}
                            className="px-3.5 py-2 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            ভর্তি পরীক্ষার রেজাল্ট শীট
                          </button>
                        )}
                        {canAccessSection('results') && (
                          <button
                            type="button"
                            onClick={() => setSection('results')}
                            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            কোর্স মার্ক ও রেজাল্ট শীট
                          </button>
                        )}
                        {canAccessSection('sms_payments') && (
                          <button
                            type="button"
                            onClick={() => setSection('sms_payments')}
                            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            SMS ও পেমেন্ট সিমুলেশন
                          </button>
                        )}
                        {canAccessSection('id_cards') && (
                          <button
                            type="button"
                            onClick={() => setSection('id_cards')}
                            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            আইডি কার্ড জেনারেটর
                          </button>
                        )}
                        {canAccessSection('batches') && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveBatchId(null);
                              setSection('batches');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                          >
                            নতুন ব্যাচ তৈরি / পরিচালনা
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {batches.map((b) => {
                        const bApps = apps.filter((a) => matchesBatch(a, b));
                        const bSelected = bApps.filter((a) => a.appStatus === 'নির্বাচিত').length;
                        const expired = b.applicationDeadline && todayISO > b.applicationDeadline;
                        return (
                          <div
                            key={b.id}
                            className="p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9] flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-[var(--green-900)] tabular-nums">
                                  {b.batchCode} · {b.level}
                                </span>
                                <span
                                  className={`text-xs font-bold ${
                                    b.status === 'ভর্তি খোলা' && !expired
                                      ? 'text-[var(--ok)]'
                                      : 'text-[var(--bad)]'
                                  }`}
                                >
                                  {expired && b.status === 'ভর্তি খোলা' ? 'সময় শেষ' : b.status}
                                </span>
                              </div>
                              <p className="font-extrabold text-sm text-[var(--ink)]">{b.title}</p>
                              <p className="text-xs text-[var(--muted)]">{b.courseName}</p>
                              <p className="text-xs text-[var(--muted)] tabular-nums">
                                আবেদন: <strong>{bApps.length}</strong> জন · নির্বাচিত:{' '}
                                <strong>{bSelected}</strong>/{b.seats}টি আসন · শেষ তারিখ:{' '}
                                <strong>{b.applicationDeadline}</strong> · আবেদন ফি:{' '}
                                <strong className="text-[var(--green-900)]">
                                  {formatFeeLabelBn(
                                    resolveEntityFee(
                                      b,
                                      courses.find((c) => c.id === b.courseId)
                                    )
                                  )}
                                </strong>
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {canAccessSection('batches') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveBatchId(b.id);
                                    setBatchTab('data');
                                    setSection('batches');
                                  }}
                                  className="flex-1 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                                >
                                  ব্যাচ ডেটা ও হাজিরা
                                </button>
                              )}
                              {canAccessSection('attendance_sheets') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSheetBatchFilter(b.id);
                                    setSection('attendance_sheets');
                                  }}
                                  className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                                >
                                  হাজিরা শীট
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="card-box space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="card-heading">সাম্প্রতিক ভর্তি আবেদনসমূহ</h2>
                      {canAccessSection('admissions') && (
                        <button
                          type="button"
                          onClick={() => setSection('admissions')}
                          className="text-xs font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
                        >
                          সব দেখুন
                        </button>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                            <th className="py-2 pr-3">রোল</th>
                            <th className="py-2 px-3">নাম</th>
                            <th className="py-2 px-3">কোর্স ও ব্যাচ</th>
                            <th className="py-2 px-3">মোবাইল</th>
                            <th className="py-2 px-3">অবস্থা</th>
                            <th className="py-2 pl-3 text-right">পদক্ষেপ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef1ec]">
                          {apps.slice(0, 6).map((a) => (
                            <tr key={a.ref} className="hover:bg-[#fafbf9]">
                              <td className="py-2.5 pr-3 font-bold text-[var(--green-900)] tabular-nums">
                                {a.ref}
                              </td>
                              <td className="py-2.5 px-3 font-semibold">{a.nameBn}</td>
                              <td className="py-2.5 px-3 text-xs text-[var(--muted)]">
                                {a.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স'} · {a.batch || '—'}
                              </td>
                              <td className="py-2.5 px-3 tabular-nums text-xs">{a.mobile}</td>
                              <td className="py-2.5 px-3 text-xs font-bold">{a.appStatus}</td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => openDetail(a)}
                                  className="px-3 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold hover:bg-[var(--green-50)] cursor-pointer"
                                >
                                  বিস্তারিত
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {/* ---------------- BATCHES & WORKSPACE ---------------- */}
              {section === 'batches' && !activeBatch && (
                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <section className="lg:col-span-5 card-box space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="card-heading">নতুন ভর্তি ব্যাচ তৈরি করুন</h2>
                        <p className="card-sub mb-0">
                          ব্যাচ অনুযায়ী আবেদনের শুরু, শেষ তারিখ (ডেডলাইন) ও পরীক্ষার সূচি নির্ধারণ করুন
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBulkModalKind('batches')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--green-700)] bg-[var(--green-50)] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white transition-colors text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <i className="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i>
                        <span>বাল্ক ব্যাচ এন্ট্রি</span>
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleCreateBatch(e)} className="space-y-3">
                      <div>
                        <label className="form-label" htmlFor="bCourse">
                          প্রশিক্ষণ কোর্স / ট্রেড
                        </label>
                        <select
                          id="bCourse"
                          className="form-select"
                          value={batchCourseId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setBatchCourseId(nextId);
                            const nextCourse = courses.find((c) => c.id === nextId);
                            if (nextCourse) {
                              if (batchFee.trim() === '' && nextCourse.admissionFee !== undefined) {
                                setBatchFee(String(nextCourse.admissionFee));
                              }
                              setBatchShifts(resolveEntityShifts(undefined, nextCourse));
                            }
                          }}
                        >
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.titleBn} (ফি: {formatFeeLabelBn(c.admissionFee ?? 0)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="col-span-2">
                          <label className="form-label" htmlFor="bTitle">
                            ব্যাচের নাম / সেশন
                          </label>
                          <input
                            id="bTitle"
                            type="text"
                            required
                            className="form-control"
                            placeholder="যেমন: এপ্রিল–জুন ২০২৭ (ব্যাচ-০৫)"
                            value={batchTitle}
                            onChange={(e) => setBatchTitle(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bCode">
                            ব্যাচ কোড
                          </label>
                          <input
                            id="bCode"
                            type="text"
                            className="form-control"
                            placeholder="DBP-05"
                            value={batchCode}
                            onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="bLevel">
                            লেভেল
                          </label>
                          <input
                            id="bLevel"
                            type="text"
                            className="form-control"
                            value={batchLevel}
                            onChange={(e) => setBatchLevel(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bCycle">
                            সাইকেল নং
                          </label>
                          <input
                            id="bCycle"
                            type="text"
                            className="form-control"
                            value={batchCycleNo}
                            onChange={(e) => setBatchCycleNo(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bSeats">
                            আসন সংখ্যা
                          </label>
                          <input
                            id="bSeats"
                            type="text"
                            inputMode="numeric"
                            required
                            className="form-control tabular-nums"
                            value={batchSeats}
                            onChange={(e) => setBatchSeats(sanitizeDigitsInput(e.target.value, 4))}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bFee">
                            আবেদন ফি (৳) <span className="req">*</span>
                          </label>
                          <input
                            id="bFee"
                            type="text"
                            inputMode="numeric"
                            required
                            className="form-control tabular-nums"
                            value={batchFee}
                            onChange={(e) => setBatchFee(sanitizeDigitsInput(e.target.value, 5))}
                            placeholder="ফ্রি হলে 0"
                          />
                        </div>
                      </div>
                      <ShiftCountEditor
                        idPrefix="newBatchShift"
                        shifts={batchShifts}
                        onChange={setBatchShifts}
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="bStart">
                            আবেদন শুরু
                          </label>
                          <input
                            id="bStart"
                            type="date"
                            required
                            className="form-control"
                            value={batchStart}
                            onChange={(e) => setBatchStart(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bDead">
                            আবেদনের শেষ তারিখ <span className="req">*</span>
                          </label>
                          <input
                            id="bDead"
                            type="date"
                            required
                            className="form-control"
                            value={batchDeadline}
                            onChange={(e) => setBatchDeadline(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="bExDate">
                            পরীক্ষার তারিখ
                          </label>
                          <input
                            id="bExDate"
                            type="text"
                            className="form-control"
                            value={batchExamDate}
                            onChange={(e) => setBatchExamDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bExTime">
                            পরীক্ষার সময়
                          </label>
                          <input
                            id="bExTime"
                            type="text"
                            className="form-control"
                            value={batchExamTime}
                            onChange={(e) => setBatchExamTime(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="bExVenue">
                            পরীক্ষার স্থান
                          </label>
                          <input
                            id="bExVenue"
                            type="text"
                            className="form-control"
                            value={batchExamVenue}
                            onChange={(e) => setBatchExamVenue(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="bStatus">
                            ব্যাচের অবস্থা
                          </label>
                          <select
                            id="bStatus"
                            className="form-select"
                            value={batchStatus}
                            onChange={(e) => setBatchStatus(e.target.value as BatchStatus)}
                          >
                            <option value="ভর্তি খোলা">ভর্তি খোলা</option>
                            <option value="চলমান">চলমান</option>
                            <option value="ভর্তি বন্ধ">ভর্তি বন্ধ</option>
                            <option value="সমাপ্ত">সমাপ্ত</option>
                          </select>
                        </div>
                      </div>
                      <button type="submit" className="btn-search py-2.5 text-sm">
                        নতুন ভর্তি ব্যাচ তৈরি করুন
                      </button>
                    </form>
                  </section>

                  <section className="lg:col-span-7 card-box space-y-4">
                    <div>
                      <h2 className="card-heading">সকল ভর্তি ব্যাচসমূহ ({batches.length})</h2>
                      <p className="text-xs text-[var(--muted)]">
                        ব্যাচের ভেতরের সব ডেটা, দৈনিক হাজিরা এবং সময়সীমা এখান থেকে নিয়ন্ত্রণ করুন
                      </p>
                    </div>
                    {canAction('delete_records') && (
                      <BulkSelectBar
                        totalCount={batches.length}
                        selectedCount={batchSelection.selectedCount}
                        allSelected={batchSelection.allSelected}
                        onToggleAll={batchSelection.toggleAll}
                        onClear={batchSelection.clear}
                        onDeleteSelected={() => void handleBulkDeleteBatches()}
                        deleting={bulkDeletingKey === 'batches'}
                        labelBn="ব্যাচ"
                        compact
                      />
                    )}
                    <div className="space-y-3">
                      {batches.map((b) => {
                        const bApps = apps.filter((a) => matchesBatch(a, b));
                        const bSelected = bApps.filter((a) => a.appStatus === 'নির্বাচিত').length;
                        const expired = b.applicationDeadline && todayISO > b.applicationDeadline;
                        return (
                          <div
                            key={b.id}
                            className={`border rounded-xl p-4 space-y-3 ${
                              batchSelection.selectedSet.has(b.id)
                                ? 'border-[#f4c3bd] bg-[#fffaf9]'
                                : 'border-[var(--line)] bg-[#fafbf9]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {canAction('delete_records') && (
                                  <input
                                    type="checkbox"
                                    aria-label={`${b.title} নির্বাচন করুন`}
                                    checked={batchSelection.selectedSet.has(b.id)}
                                    onChange={() => batchSelection.toggleOne(b.id)}
                                    className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                                    {b.batchCode} · {b.level} · {b.cycleNo || 'Cycle'}
                                  </p>
                                  <h3 className="font-extrabold text-base text-[var(--ink)]">{b.title}</h3>
                                  <p className="text-xs font-semibold text-[var(--muted)]">{b.courseName}</p>
                                </div>
                              </div>
                              <select
                                aria-label={`${b.title} স্ট্যাটাস`}
                                value={b.status}
                                onChange={(e) =>
                                  void handleUpdateBatchStatus(b, e.target.value as BatchStatus)
                                }
                                className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] self-start"
                              >
                                <option value="ভর্তি খোলা">ভর্তি খোলা</option>
                                <option value="চলমান">চলমান</option>
                                <option value="ভর্তি বন্ধ">ভর্তি বন্ধ</option>
                                <option value="সমাপ্ত">সমাপ্ত</option>
                              </select>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[var(--muted)] tabular-nums bg-white p-2.5 rounded-lg border border-[var(--line)]">
                              <div>
                                আবেদনকারী: <strong className="text-[var(--ink)]">{bApps.length} জন</strong>
                              </div>
                              <div>
                                নির্বাচিত / আসন:{' '}
                                <strong className="text-[var(--ok)]">
                                  {bSelected} / {b.seats}
                                </strong>
                              </div>
                              <div>
                                আবেদন ফি:{' '}
                                <strong className="text-[var(--green-900)]">
                                  {formatFeeLabelBn(
                                    resolveEntityFee(
                                      b,
                                      courses.find((c) => c.id === b.courseId)
                                    )
                                  )}
                                </strong>
                              </div>
                              <div>
                                শেষ তারিখ:{' '}
                                <strong className={expired ? 'text-[var(--bad)]' : 'text-[var(--ink)]'}>
                                  {b.applicationDeadline}
                                </strong>
                              </div>
                              <div className="col-span-2 sm:col-span-4 text-[11px] pt-1 border-t border-[#eef1ec]">
                                শিফট ({resolveEntityShifts(b, courses.find((c) => c.id === b.courseId)).length}টি):{' '}
                                <strong className="text-[var(--ink)]">
                                  {resolveEntityShifts(b, courses.find((c) => c.id === b.courseId)).join(' · ')}
                                </strong>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBatchId(b.id);
                                  setBatchTab('data');
                                  setBatchSelectedRefs([]);
                                }}
                                className="px-3.5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                              >
                                <i className="bi bi-folder2-open" aria-hidden="true"></i> ব্যাচ বিস্তারিত ও সব ডেটা
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditBatchModal(b)}
                                className="px-3 py-2 rounded-lg border border-[#c5dfd2] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap hover:bg-[var(--green-50)]"
                              >
                                <i className="bi bi-pencil-square mr-1" aria-hidden="true"></i>এডিট করুন
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBatchId(b.id);
                                  setBatchTab('attendance');
                                }}
                                className="px-3 py-2 rounded-lg bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                দৈনিক হাজিরা
                              </button>
                              <button
                                type="button"
                                onClick={() => void handlePublishBatchNotice(b)}
                                className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                নোটিশ প্রকাশ
                              </button>
                              {canAction('delete_records') && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBatch(b)}
                                  className="px-2.5 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer ml-auto"
                                >
                                  মুছুন
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {/* ---------------- INSIDE-BATCH WORKSPACE ---------------- */}
              {section === 'batches' && activeBatch && (
                <div className="space-y-4">
                  <section className="card-box space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setActiveBatchId(null)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--green-700)] bg-transparent border-0 p-0 cursor-pointer hover:underline"
                        >
                          <i className="bi bi-arrow-left" aria-hidden="true"></i> সকল ব্যাচে ফিরে যান
                        </button>
                        <h2 className="text-xl font-extrabold text-[var(--ink)]">
                          {activeBatch.title}{' '}
                          <span className="text-sm font-bold text-[var(--green-700)]">
                            ({activeBatch.batchCode})
                          </span>
                        </h2>
                        <p className="text-xs text-[var(--muted)] tabular-nums">
                          {activeBatch.courseName} · {activeBatch.level} · আবেদন ফি:{' '}
                          <strong className="text-[var(--green-900)]">
                            {formatFeeLabelBn(
                              resolveEntityFee(
                                activeBatch,
                                courses.find((c) => c.id === activeBatch.courseId)
                              )
                            )}
                          </strong>{' '}
                          · শিফট: {resolveEntityShifts(activeBatch, courses.find((c) => c.id === activeBatch.courseId)).length}টি · আবেদন শেষ: {activeBatch.applicationDeadline} · পরীক্ষা: {activeBatch.examDate} (
                          {activeBatch.examTime})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowBatchSettings((prev) => !prev)}
                          className="px-3.5 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-sliders" aria-hidden="true"></i> সময়সীমা ও ব্যাচ সেটিংস
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSheetBatchFilter(activeBatch.id);
                            setSection('attendance_sheets');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-printer-fill" aria-hidden="true"></i> হাজিরা শীট জেনারেট
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                        <p className="text-xs text-[var(--muted)]">মোট আবেদন</p>
                        <p className="text-xl font-extrabold text-[var(--green-900)] tabular-nums">
                          {activeBatchApps.length} জন
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                        <p className="text-xs text-[var(--muted)]">নির্বাচিত / আসন</p>
                        <p className="text-xl font-extrabold text-[var(--ok)] tabular-nums">
                          {activeBatchApps.filter((a) => a.appStatus === 'নির্বাচিত').length} /{' '}
                          {activeBatch.seats}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                        <p className="text-xs text-[var(--muted)]">অপেক্ষমাণ</p>
                        <p className="text-xl font-extrabold text-[var(--warn)] tabular-nums">
                          {activeBatchApps.filter((a) => a.appStatus === 'অপেক্ষমাণ').length} জন
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                        <p className="text-xs text-[var(--muted)]">সংরক্ষিত ক্লাস হাজিরা</p>
                        <p className="text-xl font-extrabold text-[var(--green-700)] tabular-nums">
                          {activeBatchAttendanceSessions.length} দিন
                        </p>
                      </div>
                    </div>

                    {showBatchSettings && (
                      <form
                        onSubmit={(e) => void handleSaveBatchWorkspaceSettings(e)}
                        className="p-4 rounded-xl border border-[#c5dfd2] bg-[var(--green-50)] space-y-3"
                      >
                        <p className="font-extrabold text-sm text-[var(--green-900)]">
                          ব্যাচের নাম, কোড, শিফট, ফি, সময়সীমা ও পরীক্ষার তথ্য সম্পাদনা
                        </p>
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="wbTitle">
                              ব্যাচের নাম / সেশন
                            </label>
                            <input
                              id="wbTitle"
                              type="text"
                              required
                              className="form-control"
                              value={wbTitle}
                              onChange={(e) => setWbTitle(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbCode">
                              ব্যাচ কোড
                            </label>
                            <input
                              id="wbCode"
                              type="text"
                              required
                              className="form-control"
                              value={wbBatchCode}
                              onChange={(e) => setWbBatchCode(e.target.value.toUpperCase())}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbCourse">
                              প্রশিক্ষণ কোর্স / ট্রেড
                            </label>
                            <select
                              id="wbCourse"
                              className="form-select"
                              value={wbCourseId}
                              onChange={(e) => setWbCourseId(e.target.value)}
                            >
                              {courses.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.titleBn}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-5 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="wbStart">
                              আবেদন শুরু
                            </label>
                            <input
                              id="wbStart"
                              type="date"
                              className="form-control"
                              value={wbStart}
                              onChange={(e) => setWbStart(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbDead">
                              আবেদনের শেষ তারিখ
                            </label>
                            <input
                              id="wbDead"
                              type="date"
                              className="form-control"
                              value={wbDeadline}
                              onChange={(e) => setWbDeadline(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbSt">
                              ব্যাচের অবস্থা
                            </label>
                            <select
                              id="wbSt"
                              className="form-select"
                              value={wbStatus}
                              onChange={(e) => setWbStatus(e.target.value as BatchStatus)}
                            >
                              <option value="ভর্তি খোলা">ভর্তি খোলা</option>
                              <option value="চলমান">চলমান</option>
                              <option value="ভর্তি বন্ধ">ভর্তি বন্ধ</option>
                              <option value="সমাপ্ত">সমাপ্ত</option>
                            </select>
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbSeats">
                              আসন সংখ্যা
                            </label>
                            <input
                              id="wbSeats"
                              type="text"
                              inputMode="numeric"
                              className="form-control tabular-nums"
                              value={wbSeats}
                              onChange={(e) => setWbSeats(sanitizeDigitsInput(e.target.value, 4))}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbFee">
                              আবেদন ফি (৳)
                            </label>
                            <input
                              id="wbFee"
                              type="text"
                              inputMode="numeric"
                              required
                              className="form-control tabular-nums"
                              placeholder="ফ্রি হলে 0"
                              value={wbFee}
                              onChange={(e) => setWbFee(sanitizeDigitsInput(e.target.value, 5))}
                            />
                          </div>
                        </div>
                        <ShiftCountEditor
                          idPrefix="wbShift"
                          shifts={wbShifts}
                          onChange={setWbShifts}
                        />
                        <div className="grid sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="wbLvl">
                              লেভেল
                            </label>
                            <input
                              id="wbLvl"
                              type="text"
                              className="form-control"
                              value={wbLevel}
                              onChange={(e) => setWbLevel(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbCycle">
                              সাইকেল নং
                            </label>
                            <input
                              id="wbCycle"
                              type="text"
                              className="form-control"
                              value={wbCycleNo}
                              onChange={(e) => setWbCycleNo(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbExD">
                              পরীক্ষার তারিখ
                            </label>
                            <input
                              id="wbExD"
                              type="text"
                              className="form-control"
                              value={wbExamDate}
                              onChange={(e) => setWbExamDate(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="wbExT">
                              পরীক্ষার সময়
                            </label>
                            <input
                              id="wbExT"
                              type="text"
                              className="form-control"
                              value={wbExamTime}
                              onChange={(e) => setWbExamTime(e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="form-label" htmlFor="wbVenue">
                            পরীক্ষার স্থান
                          </label>
                          <input
                            id="wbVenue"
                            type="text"
                            className="form-control"
                            value={wbExamVenue}
                            onChange={(e) => setWbExamVenue(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={wbSyncApps}
                              onChange={(e) => setWbSyncApps(e.target.checked)}
                            />
                            <span>ব্যাচের সকল আবেদনকারী/প্রশিক্ষণার্থীর প্রবেশপত্রে এই সূচি সিঙ্ক করুন</span>
                          </label>
                          <button
                            type="submit"
                            className="px-5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                          >
                            সংরক্ষণ ও সিঙ্ক করুন
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="flex gap-2 bg-[#eef1ec] p-1 rounded-xl w-fit">
                      <button
                        type="button"
                        onClick={() => setBatchTab('data')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                          batchTab === 'data'
                            ? 'bg-white text-[var(--green-900)] shadow-sm'
                            : 'bg-transparent text-[var(--muted)]'
                        }`}
                      >
                        সকল ব্যাচ ডেটা ({activeBatchApps.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchTab('attendance')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                          batchTab === 'attendance'
                            ? 'bg-white text-[var(--green-900)] shadow-sm'
                            : 'bg-transparent text-[var(--muted)]'
                        }`}
                      >
                        দৈনিক হাজিরা গ্রহণ ({activeBatchAttendanceSessions.length} দিন)
                      </button>
                    </div>
                  </section>

                  {batchTab === 'data' && (
                    <section className="card-box space-y-4">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1 rounded-xl">
                          {['সব', 'অপেক্ষমাণ', 'নির্বাচিত', 'বাতিল'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setBatchDataStatus(st)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                                batchDataStatus === st
                                  ? 'bg-white text-[var(--green-900)] shadow-sm'
                                  : 'bg-transparent text-[var(--muted)]'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            className="form-control py-2 text-sm w-56 min-h-0"
                            placeholder="রোল, নাম বা মোবাইল..."
                            value={batchDataSearch}
                            onChange={(e) => setBatchDataSearch(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              exportApplicationsCsv(
                                activeBatchFilteredApps,
                                `batch-${activeBatch.batchCode}`
                              )
                            }
                            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                          >
                            <i className="bi bi-filetype-csv" aria-hidden="true"></i> ব্যাচ CSV
                          </button>
                        </div>
                      </div>

                      {batchSelectedRefs.length > 0 && (
                        <div className="p-3 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[var(--green-900)]">
                            {batchSelectedRefs.length} জন নির্বাচিত
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleBulkUpdate(
                                  batchSelectedRefs,
                                  { appStatus: 'নির্বাচিত', traineeStatus: 'প্রশিক্ষণরত' },
                                  () => setBatchSelectedRefs([])
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-[var(--ok)] text-white text-xs font-bold border-0 cursor-pointer"
                            >
                              নির্বাচিত করুন
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleBulkUpdate(
                                  batchSelectedRefs,
                                  { appStatus: 'অপেক্ষমাণ', traineeStatus: 'প্রক্রিয়াধীন' },
                                  () => setBatchSelectedRefs([])
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-[var(--amber)] text-[#2a1d00] text-xs font-bold border-0 cursor-pointer"
                            >
                              অপেক্ষমাণ রাখুন
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleBulkUpdate(
                                  batchSelectedRefs,
                                  { appStatus: 'বাতিল' },
                                  () => setBatchSelectedRefs([])
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-[var(--bad)] text-white text-xs font-bold border-0 cursor-pointer"
                            >
                              বাতিল করুন
                            </button>
                            {canAction('delete_records') && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleBulkDeleteApps(batchSelectedRefs, () =>
                                    setBatchSelectedRefs([])
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                              >
                                <i className="bi bi-trash3" aria-hidden="true"></i>
                                <span>একসাথে মুছুন</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                              <th className="py-2 pr-2">
                                <input
                                  type="checkbox"
                                  aria-label="সব নির্বাচন করুন"
                                  checked={
                                    activeBatchFilteredApps.length > 0 &&
                                    activeBatchFilteredApps.every((a) =>
                                      batchSelectedRefs.includes(a.ref)
                                    )
                                  }
                                  onChange={(e) =>
                                    setBatchSelectedRefs(
                                      e.target.checked
                                        ? activeBatchFilteredApps.map((a) => a.ref)
                                        : []
                                    )
                                  }
                                />
                              </th>
                              <th className="py-2 pr-3">রোল</th>
                              <th className="py-2 px-3">প্রশিক্ষণার্থী</th>
                              <th className="py-2 px-3">মোবাইল ও NID</th>
                              <th className="py-2 px-3">শিফট ও অবস্থা</th>
                              <th className="py-2 px-3">ক্লাস উপস্থিতি</th>
                              <th className="py-2 pl-3 text-right">পদক্ষেপ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#eef1ec]">
                            {activeBatchFilteredApps.map((a) => {
                              const presentDays = activeBatchAttendanceSessions.filter((s) =>
                                s.presentRefs.includes(a.ref)
                              ).length;
                              return (
                                <tr key={a.ref} className="hover:bg-[#fafbf9]">
                                  <td className="py-2.5 pr-2">
                                    <input
                                      type="checkbox"
                                      aria-label={`${a.ref} নির্বাচন`}
                                      checked={batchSelectedRefs.includes(a.ref)}
                                      onChange={(e) =>
                                        setBatchSelectedRefs((prev) =>
                                          e.target.checked
                                            ? [...prev, a.ref]
                                            : prev.filter((r) => r !== a.ref)
                                        )
                                      }
                                    />
                                  </td>
                                  <td className="py-2.5 pr-3 font-extrabold text-[var(--green-900)] tabular-nums">
                                    {a.ref}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <p className="font-bold text-[var(--ink)]">{a.nameBn}</p>
                                    <p className="text-xs text-[var(--muted)]">{a.nameEn}</p>
                                  </td>
                                  <td className="py-2.5 px-3 text-xs tabular-nums">
                                    <p className="font-bold">{a.mobile}</p>
                                    <p className="text-[var(--muted)]">NID: {a.nid}</p>
                                  </td>
                                  <td className="py-2.5 px-3 text-xs">
                                    <p className="font-bold">{a.appStatus}</p>
                                    <p className="text-[var(--muted)]">{a.shift}</p>
                                  </td>
                                  <td className="py-2.5 px-3 text-xs tabular-nums font-bold text-[var(--green-700)]">
                                    {presentDays} / {activeBatchAttendanceSessions.length} দিন
                                  </td>
                                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openDetail(a)}
                                      className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] text-xs font-bold cursor-pointer"
                                    >
                                      আপডেট
                                    </button>
                                    <a
                                      href={`/download?ref=${encodeURIComponent(a.ref)}&doc=app`}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        onNavigate(`/download?ref=${encodeURIComponent(a.ref)}&doc=app`);
                                      }}
                                      className="inline-block px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold"
                                    >
                                      PDF
                                    </a>
                                    {canAction('delete_records') && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteApp(a.ref)}
                                        title={`${a.ref} মুছুন`}
                                        aria-label={`${a.ref} আবেদন মুছুন`}
                                        className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer hover:bg-[#fee2e2]"
                                      >
                                        <i className="bi bi-trash3" aria-hidden="true"></i>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {batchTab === 'attendance' && (
                    <section className="card-box space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <div>
                            <label className="form-label" htmlFor="attDateInput">
                              হাজিরার তারিখ
                            </label>
                            <input
                              id="attDateInput"
                              type="date"
                              className="form-control py-2 min-h-0"
                              value={attDate}
                              onChange={(e) => setAttDate(e.target.value)}
                            />
                          </div>
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--ink)] pb-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={attShowAllApplicants}
                              onChange={(e) => setAttShowAllApplicants(e.target.checked)}
                            />
                            <span>অপেক্ষমাণ আবেদনকারীসহ দেখান</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAttPresentRefs(rollCallCandidates.map((a) => a.ref))}
                            className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                          >
                            সবাইকে উপস্থিত দিন
                          </button>
                          <button
                            type="button"
                            onClick={() => setAttPresentRefs([])}
                            className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                          >
                            সব মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSheetBatchFilter(activeBatch.id);
                              setSheetType('class15');
                              setSection('attendance_sheets');
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                          >
                            <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i>
                            প্রিন্টযোগ্য হাজিরা শীট
                          </button>
                          <button
                            type="button"
                            disabled={savingAtt}
                            onClick={() => void handleSaveAttendanceSession()}
                            className="px-4 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                          >
                            {savingAtt ? 'সংরক্ষণ হচ্ছে...' : 'দৈনিক হাজিরা সংরক্ষণ করুন'}
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                              <th className="py-2 pr-3">উপস্থিতি</th>
                              <th className="py-2 px-3">রোল</th>
                              <th className="py-2 px-3">প্রশিক্ষণার্থীর নাম</th>
                              <th className="py-2 px-3">মোবাইল</th>
                              <th className="py-2 px-3">মোট উপস্থিতি</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#eef1ec]">
                            {rollCallCandidates.map((c) => {
                              const isPresent = attPresentRefs.includes(c.ref);
                              const totalPresent = activeBatchAttendanceSessions.filter((s) =>
                                s.presentRefs.includes(c.ref)
                              ).length;
                              return (
                                <tr key={c.ref} className="hover:bg-[#fafbf9]">
                                  <td className="py-2.5 pr-3">
                                    <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs">
                                      <input
                                        type="checkbox"
                                        checked={isPresent}
                                        onChange={(e) =>
                                          setAttPresentRefs((prev) =>
                                            e.target.checked
                                              ? [...prev, c.ref]
                                              : prev.filter((r) => r !== c.ref)
                                          )
                                        }
                                      />
                                      <span className={isPresent ? 'text-[var(--ok)]' : 'text-[var(--muted)]'}>
                                        {isPresent ? 'উপস্থিত (P)' : 'অনুপস্থিত'}
                                      </span>
                                    </label>
                                  </td>
                                  <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)] tabular-nums">
                                    {c.ref}
                                  </td>
                                  <td className="py-2.5 px-3 font-bold">{c.nameBn}</td>
                                  <td className="py-2.5 px-3 tabular-nums text-xs">{c.mobile}</td>
                                  <td className="py-2.5 px-3 tabular-nums text-xs font-bold">
                                    {totalPresent} / {activeBatchAttendanceSessions.length} দিন
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* ---------------- ADMISSIONS ---------------- */}
              {section === 'admissions' && (
                <section className="card-box space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1 rounded-xl">
                      {['সব', 'অপেক্ষমাণ', 'নির্বাচিত', 'চাকরি-প্রস্তুত', 'বাতিল'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setAppStatusFilter(st);
                            setAppPage(1);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
                            appStatusFilter === st
                              ? 'bg-white text-[var(--green-900)] shadow-sm'
                              : 'bg-transparent text-[var(--muted)]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="ব্যাচ ফিল্টার"
                        className="border border-[var(--line)] rounded-xl bg-white px-3 py-2 text-xs font-bold text-[var(--ink)]"
                        value={appBatchFilter}
                        onChange={(e) => {
                          setAppBatchFilter(e.target.value);
                          setAppPage(1);
                        }}
                      >
                        <option value="সব">সব ব্যাচ</option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))}
                      </select>

                      <div className="input-group-custom w-full sm:w-56">
                        <span className="prefix-tag">
                          <i className="bi bi-search" aria-hidden="true"></i>
                        </span>
                        <input
                          type="text"
                          className="input-clean py-2 text-sm"
                          placeholder="রোল, নাম, মোবাইল..."
                          value={appSearch}
                          onChange={(e) => {
                            setAppSearch(e.target.value);
                            setAppPage(1);
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => exportApplicationsCsv(filteredApps, 'fenchuganjttc-admissions')}
                        className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                      >
                        <i className="bi bi-filetype-csv" aria-hidden="true"></i>
                        <span>CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (appBatchFilter !== 'সব') setSheetBatchFilter(appBatchFilter);
                          setSection('attendance_sheets');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        হাজিরা শীট
                      </button>
                    </div>
                  </div>

                  {selectedRefs.length > 0 && (
                    <div className="p-3 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] flex flex-wrap items-center justify-between gap-2.5">
                      <span className="text-xs font-extrabold text-[var(--green-900)]">
                        {selectedRefs.length}টি আবেদন নির্বাচিত হয়েছে
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleBulkUpdate(
                              selectedRefs,
                              { appStatus: 'নির্বাচিত', traineeStatus: 'প্রশিক্ষণরত' },
                              () => setSelectedRefs([])
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[var(--ok)] text-white text-xs font-bold border-0 cursor-pointer"
                        >
                          একসাথে নির্বাচিত করুন
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleBulkUpdate(
                              selectedRefs,
                              { appStatus: 'অপেক্ষমাণ', traineeStatus: 'প্রক্রিয়াধীন' },
                              () => setSelectedRefs([])
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[var(--amber)] text-[#2a1d00] text-xs font-bold border-0 cursor-pointer"
                        >
                          অপেক্ষমাণ
                        </button>
                        <select
                          aria-label="ব্যাচে স্থানান্তর"
                          value={bulkBatchId}
                          onChange={(e) => setBulkBatchId(e.target.value)}
                          className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold"
                        >
                          <option value="">ব্যাচে যুক্ত করুন...</option>
                          {batches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>
                        {bulkBatchId && (
                          <button
                            type="button"
                            onClick={() => {
                              const b = batches.find((item) => item.id === bulkBatchId);
                              if (!b) return;
                              void handleBulkUpdate(
                                selectedRefs,
                                {
                                  batchId: b.id,
                                  batch: b.title,
                                  level: b.level,
                                  cycleNo: b.cycleNo,
                                  examDate: b.examDate,
                                  examTime: b.examTime,
                                },
                                () => {
                                  setSelectedRefs([]);
                                  setBulkBatchId('');
                                }
                              );
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                          >
                            ব্যাচ অ্যাসাইন করুন
                          </button>
                        )}
                        {canAction('delete_records') && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleBulkDeleteApps(selectedRefs, () => setSelectedRefs([]))
                            }
                            className="px-3 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <i className="bi bi-trash3" aria-hidden="true"></i>
                            <span>একসাথে মুছুন</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                          <th className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              aria-label="সব নির্বাচন"
                              checked={
                                filteredApps.length > 0 &&
                                filteredApps.every((a) => selectedRefs.includes(a.ref))
                              }
                              onChange={(e) =>
                                setSelectedRefs(
                                  e.target.checked ? filteredApps.map((a) => a.ref) : []
                                )
                              }
                            />
                          </th>
                          <th className="py-2.5 pr-3">রোল</th>
                          <th className="py-2.5 px-3">আবেদনকারী</th>
                          <th className="py-2.5 px-3">মোবাইল ও NID</th>
                          <th className="py-2.5 px-3">কোর্স ও ব্যাচ</th>
                          <th className="py-2.5 px-3">ভর্তি স্ট্যাটাস</th>
                          <th className="py-2.5 pl-3 text-right">ব্যবস্থাপনা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef1ec]">
                        {pagedApps.map((app) => (
                          <tr key={app.ref} className="hover:bg-[#fafbf9]">
                            <td className="py-3 pr-2">
                              <input
                                type="checkbox"
                                aria-label={`${app.ref} নির্বাচন`}
                                checked={selectedRefs.includes(app.ref)}
                                onChange={(e) =>
                                  setSelectedRefs((prev) =>
                                    e.target.checked
                                      ? [...prev, app.ref]
                                      : prev.filter((r) => r !== app.ref)
                                  )
                                }
                              />
                            </td>
                            <td className="py-3 pr-3 font-extrabold text-[var(--green-900)] tabular-nums whitespace-nowrap">
                              {app.ref}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-bold text-[var(--ink)]">{app.nameBn}</p>
                              <p className="text-xs text-[var(--muted)]">{app.nameEn}</p>
                            </td>
                            <td className="py-3 px-3 tabular-nums text-xs">
                              <p className="font-bold text-[var(--ink)]">{app.mobile}</p>
                              <p className="text-[var(--muted)]">NID: {app.nid}</p>
                            </td>
                            <td className="py-3 px-3 text-xs">
                              <p className="font-semibold text-[var(--ink)]">
                                {app.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স'}
                              </p>
                              <p className="text-[var(--muted)]">
                                {app.batch || app.shift}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                aria-label={`${app.ref} স্ট্যাটাস`}
                                value={app.appStatus}
                                disabled={!canAction('approve_admission')}
                                title={
                                  canAction('approve_admission')
                                    ? undefined
                                    : 'আপনার রোলের জন্য ভর্তি নির্বাচন/বাতিল সীমাবদ্ধ'
                                }
                                onChange={(e) => void handleQuickStatus(app.ref, e.target.value)}
                                className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                <option value="অপেক্ষমাণ">অপেক্ষমাণ</option>
                                <option value="নির্বাচিত">নির্বাচিত</option>
                                <option value="বাতিল">বাতিল</option>
                              </select>
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => openDetail(app)}
                                className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] text-xs font-bold cursor-pointer"
                              >
                                যাচাই ও আপডেট
                              </button>
                              <a
                                href={`/download?ref=${encodeURIComponent(app.ref)}&doc=app`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  onNavigate(`/download?ref=${encodeURIComponent(app.ref)}&doc=app`);
                                }}
                                className="inline-block px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold"
                              >
                                PDF
                              </a>
                              {canAction('delete_records') && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteApp(app.ref)}
                                  title={`${app.ref} মুছুন`}
                                  aria-label={`${app.ref} আবেদন মুছুন`}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer hover:bg-[#fee2e2]"
                                >
                                  <i className="bi bi-trash3" aria-hidden="true"></i>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalAppPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)] text-xs">
                      <span className="text-[var(--muted)] font-semibold tabular-nums">
                        দেখানো হচ্ছে {(safeAppPage - 1) * APP_PAGE_SIZE + 1}–
                        {Math.min(safeAppPage * APP_PAGE_SIZE, filteredApps.length)} (মোট{' '}
                        {filteredApps.length} জন)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeAppPage <= 1}
                          onClick={() => setAppPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold disabled:opacity-40 cursor-pointer"
                        >
                          আগের পৃষ্ঠা
                        </button>
                        <span className="px-2.5 py-1.5 font-extrabold text-[var(--green-900)] tabular-nums">
                          পৃষ্ঠা {safeAppPage} / {totalAppPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeAppPage >= totalAppPages}
                          onClick={() => setAppPage((p) => Math.min(totalAppPages, p + 1))}
                          className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold disabled:opacity-40 cursor-pointer"
                        >
                          পরের পৃষ্ঠা
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* ---------------- STUDENT ACCOUNTS / USERS ---------------- */}
              {section === 'student_users' && (
                <AdminStudentUsersSection
                  token={token}
                  canDelete={canAction('delete_records')}
                  onNavigate={onNavigate}
                  onRefreshDashboard={() => void loadDashboard(token)}
                  onCountChange={setStudentUsersCount}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- 3-MONTH CLASS & STAFF REGISTERS ---------------- */}
              {section === 'monthly_registers' && (
                <AdminMonthlyRegistersSection
                  token={token}
                  settings={settings}
                  courses={courses}
                  batches={batches}
                  applications={apps}
                  attendanceLogs={attendanceLogs}
                  faculty={faculty}
                />
              )}

              {/* ---------------- AUTOMATIC ATTENDANCE SHEET GENERATOR ---------------- */}
              {section === 'attendance_sheets' && (
                <div className="space-y-4">
                  <section className="card-box space-y-4 no-print">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="card-heading">
                          অটোমেটিক হাজিরা শীট ও পরীক্ষা তালিকা জেনারেটর
                        </h2>
                        <p className="text-xs text-[var(--muted)]">
                          সকল আবেদন ও ব্যাচের তথ্যের ওপর ভিত্তি করে স্বয়ংক্রিয়ভাবে প্রিন্টযোগ্য A4 হাজিরা শীট ও পিডিএফ তৈরি করুন
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={generatingSheetPdf}
                          onClick={() => void handleDownloadAttendancePdf()}
                          className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>{' '}
                          {generatingSheetPdf ? 'PDF তৈরি হচ্ছে...' : 'A4 পিডিএফ ডাউনলোড'}
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-printer-fill" aria-hidden="true"></i> প্রিন্ট করুন
                        </button>
                        <button
                          type="button"
                          onClick={exportAttendanceSheetCsv}
                          className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-filetype-csv" aria-hidden="true"></i> CSV
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="form-label" htmlFor="shType">
                          শীটের ধরন (টেমপ্লেট)
                        </label>
                        <select
                          id="shType"
                          className="form-select"
                          value={sheetType}
                          onChange={(e) => setSheetType(e.target.value as SheetTemplateType)}
                        >
                          <option value="exam">ভর্তি পরীক্ষার হাজিরা শীট (ছবিসহ)</option>
                          <option value="class15">কাস্টম তারিখ ক্লাস হাজিরা রেজিস্টার (প্রিন্টযোগ্য)</option>
                          <option value="merit">নির্বাচিত তালিকা ও আসন বিন্যাস</option>
                        </select>
                      </div>
                      <div>
                        <label className="form-label" htmlFor="shBatch">
                          ভর্তি ব্যাচ
                        </label>
                        <select
                          id="shBatch"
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
                        <label className="form-label" htmlFor="shCourse">
                          ট্রেড / কোর্স (ব্যাচ না বাছলে)
                        </label>
                        <select
                          id="shCourse"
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
                        <label className="form-label" htmlFor="shScope">
                          আবেদনকারীর অবস্থা
                        </label>
                        <select
                          id="shScope"
                          className="form-select"
                          value={sheetStatusScope}
                          onChange={(e) =>
                            setSheetStatusScope(
                              e.target.value as 'all' | 'নির্বাচিত' | 'অপেক্ষমাণ'
                            )
                          }
                        >
                          <option value="all">সকল আবেদনকারী ({apps.length})</option>
                          <option value="নির্বাচিত">শুধু নির্বাচিত প্রশিক্ষণার্থী</option>
                          <option value="অপেক্ষমাণ">শুধু অপেক্ষমাণ</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="form-label" htmlFor="shCustomTitle">
                          শীটের শিরোনাম (ঐচ্ছিক)
                        </label>
                        <input
                          id="shCustomTitle"
                          type="text"
                          className="form-control"
                          placeholder="স্বয়ংক্রিয় শিরোনাম"
                          value={sheetCustomTitle}
                          onChange={(e) => setSheetCustomTitle(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="shDate">
                          তারিখ / সেশন লেবেল
                        </label>
                        <input
                          id="shDate"
                          type="text"
                          className="form-control"
                          value={sheetDateLabel}
                          onChange={(e) => setSheetDateLabel(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="shRoom">
                          কক্ষ নং / ভেন্যু
                        </label>
                        <input
                          id="shRoom"
                          type="text"
                          className="form-control"
                          value={sheetRoom}
                          onChange={(e) => setSheetRoom(e.target.value)}
                        />
                      </div>
                    </div>
                    {sheetType === 'class15' && (
                      <div className="p-3.5 rounded-xl border border-[#c5dfd2] bg-[#f4faf7] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-extrabold text-[var(--green-900)]">
                              <i className="bi bi-calendar3 mr-1" aria-hidden="true"></i>
                              কাস্টম তারিখ কলাম সেটআপ (মোট {sheetDateColumns.length}টি তারিখ কলাম)
                            </p>
                            <p className="text-[11px] text-[var(--muted)]">
                              পুরো ব্যাচের জন্য তারিখ রেঞ্জ, নির্দিষ্ট দিন বা সংরক্ষিত ক্লাস সেশন অনুযায়ী কলাম তৈরি করুন
                            </p>
                          </div>
                          <div className="inline-flex flex-wrap bg-white border border-[#d5e7de] p-0.5 rounded-lg gap-0.5">
                            {(
                              [
                                ['range', 'তারিখ রেঞ্জ'],
                                ['custom', 'নিজে তারিখ দিন'],
                                ['sessions', `সংরক্ষিত (${sheetBatchSessions.length})`],
                                ['numbered', 'নম্বর (১..N)'],
                              ] as const
                            ).map(([mKey, mLabel]) => (
                              <button
                                key={mKey}
                                type="button"
                                onClick={() => setSheetDateMode(mKey)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap ${
                                  sheetDateMode === mKey
                                    ? 'bg-[var(--green-900)] text-white'
                                    : 'bg-transparent text-[var(--ink)]'
                                }`}
                              >
                                {mLabel}
                              </button>
                            ))}
                          </div>
                        </div>

                        {(sheetDateMode === 'range' || sheetDateMode === 'numbered') && (
                          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                            {sheetDateMode === 'range' && (
                              <div>
                                <label className="form-label" htmlFor="shStartDate">
                                  শুরুর তারিখ
                                </label>
                                <input
                                  id="shStartDate"
                                  type="date"
                                  className="form-control py-1.5 min-h-0 text-xs"
                                  value={sheetStartDate}
                                  onChange={(e) => setSheetStartDate(e.target.value)}
                                />
                              </div>
                            )}
                            <div>
                              <label className="form-label" htmlFor="shDayCount">
                                মোট কলাম / দিন (১–৩১)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  id="shDayCount"
                                  type="text"
                                  inputMode="numeric"
                                  className="form-control py-1.5 min-h-0 text-xs tabular-nums"
                                  value={sheetDayCount}
                                  onChange={(e) => setSheetDayCount(sanitizeDigitsInput(e.target.value, 2))}
                                />
                                {[7, 15, 20, 30].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setSheetDayCount(String(preset))}
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer tabular-nums shrink-0 ${
                                      clampAttendanceDayCount(sheetDayCount, 15) === preset
                                        ? 'border-[var(--green-900)] bg-[var(--green-900)] text-white'
                                        : 'border-[var(--line)] bg-white text-[var(--ink)]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                            {sheetDateMode === 'range' && (
                              <div className="flex flex-wrap items-center gap-3 pb-1.5 sm:col-span-2">
                                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={sheetSkipFriday}
                                    onChange={(e) => setSheetSkipFriday(e.target.checked)}
                                  />
                                  <span>শুক্রবার বাদ</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={sheetSkipSaturday}
                                    onChange={(e) => setSheetSkipSaturday(e.target.checked)}
                                  />
                                  <span>শনিবার বাদ</span>
                                </label>
                              </div>
                            )}
                          </div>
                        )}

                        {sheetDateMode === 'custom' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-end gap-2">
                              <div>
                                <label className="form-label" htmlFor="shCustomPick">
                                  তারিখ নির্বাচন করুন
                                </label>
                                <input
                                  id="shCustomPick"
                                  type="date"
                                  className="form-control py-1.5 min-h-0 text-xs"
                                  value={sheetCustomDateDraft}
                                  onChange={(e) => setSheetCustomDateDraft(e.target.value)}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!sheetCustomDateDraft) return;
                                  setSheetCustomDates((prev) =>
                                    prev.includes(sheetCustomDateDraft)
                                      ? prev
                                      : [...prev, sheetCustomDateDraft].slice(0, 31)
                                  );
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                              >
                                + তারিখ যোগ
                              </button>
                              <div className="flex-1 min-w-[200px]">
                                <label className="form-label" htmlFor="shCustomPaste">
                                  বা একাধিক তারিখ/লেবেল পেস্ট করুন (কমা বা নতুন লাইনে)
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    id="shCustomPaste"
                                    type="text"
                                    className="form-control py-1.5 min-h-0 text-xs"
                                    placeholder="2026-12-01, 2026-12-03, পরীক্ষা-১"
                                    value={sheetCustomDatesPaste}
                                    onChange={(e) => setSheetCustomDatesPaste(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const parts = sheetCustomDatesPaste
                                        .split(/[,\n;]+/g)
                                        .map((s) => s.trim())
                                        .filter(Boolean);
                                      if (parts.length === 0) return;
                                      setSheetCustomDates((prev) =>
                                        Array.from(new Set([...prev, ...parts])).slice(0, 31)
                                      );
                                      setSheetCustomDatesPaste('');
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-[var(--green-700)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    তালিকায় নিন
                                  </button>
                                </div>
                              </div>
                              {sheetCustomDates.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSheetCustomDates([])}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                                >
                                  সব মুছুন
                                </button>
                              )}
                            </div>

                            {sheetCustomDates.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {sheetCustomDates.map((dt) => (
                                  <span
                                    key={dt}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#c5dfd2] text-[11px] font-bold text-[var(--green-900)] tabular-nums"
                                  >
                                    {dt}
                                    <button
                                      type="button"
                                      aria-label={`${dt} বাদ দিন`}
                                      onClick={() =>
                                        setSheetCustomDates((prev) => prev.filter((item) => item !== dt))
                                      }
                                      className="bg-transparent border-0 text-[var(--bad)] cursor-pointer p-0 leading-none"
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[11px] text-[var(--muted)]">
                                এখনো কোনো কাস্টম তারিখ যোগ করা হয়নি — উপরের ডেট পিকার বা পেস্ট বক্স থেকে তারিখ যুক্ত করুন।
                              </p>
                            )}
                          </div>
                        )}

                        {sheetDateMode === 'sessions' && sheetBatchSessions.length === 0 && (
                          <p className="text-[11px] font-semibold text-amber-800">
                            এই ব্যাচে এখনো কোনো সংরক্ষিত দৈনিক হাজিরা সেশন নেই। ব্যাচ সিলেক্ট করুন অথবা &ldquo;তারিখ রেঞ্জ&rdquo; মোড ব্যবহার করুন।
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#d8eae1]">
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sheetFillSavedMarks}
                              onChange={(e) => setSheetFillSavedMarks(e.target.checked)}
                            />
                            <span>সংরক্ষিত হাজিরা (P/A) পূরণ করুন (বন্ধ রাখলে খালি প্রিন্ট ফর্ম হবে)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sheetShowPercent}
                              onChange={(e) => setSheetShowPercent(e.target.checked)}
                            />
                            <span>শতকরা (%) কলাম</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sheetShowSignCol}
                              onChange={(e) => setSheetShowSignCol(e.target.checked)}
                            />
                            <span>স্বাক্ষর কলাম</span>
                          </label>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-[var(--muted)]">
                        ডিফল্ট টেমপ্লেট সেটিংস পরিবর্তন করতে &ldquo;লোগো ও সেটিংস&rdquo; মেনুতে যান।
                      </span>
                      <PdfTemplateSelectorBar
                        value={
                          sheetTemplateOverride ||
                          resolveSettingTemplate(settings, 'attendanceSheetTemplate')
                        }
                        onChange={setSheetTemplateOverride}
                        label="হাজিরা শীট টেমপ্লেট"
                      />
                    </div>
                  </section>

                  {/* Live Printable A4 Sheet */}
                  <div className="sheet-preview-scroll">
                    <div
                      id="attendanceSheetA4"
                      ref={sheetRef}
                      className={`${
                        sheetType === 'class15'
                          ? 'attendance-sheet-a4-landscape'
                          : 'attendance-sheet-a4'
                      } pdf-tpl-${
                        sheetTemplateOverride ||
                        resolveSettingTemplate(settings, 'attendanceSheetTemplate')
                      }`}
                    >
                      <div className="sheet-header">
                        <img
                          src={settings.govtSealUrl || '/images/bd-seal.svg'}
                          alt="BD Seal"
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
                            {sheetCustomTitle.trim() ||
                              (sheetType === 'exam'
                                ? 'ভর্তি পরীক্ষার উপস্থিতি ও স্বাক্ষর শীট (EXAM ATTENDANCE SHEET)'
                                : sheetType === 'class15'
                                  ? `দৈনিক প্রশিক্ষণ ক্লাস হাজিরা রেজিস্টার (${sheetDateColumns.length} দিন)`
                                  : 'মনোনীত প্রশিক্ষণার্থী ও আসন বিন্যাস তালিকা')}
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
                          {sheetSelectedBatchObj?.courseName ||
                            courses.find((c) => c.id === sheetCourseFilter)?.titleBn ||
                            'সকল ট্রেড'}
                        </div>
                        <div>
                          ব্যাচ: {sheetSelectedBatchObj?.title || 'সকল ব্যাচ'} (
                          {sheetSelectedBatchObj?.batchCode || 'ALL'})
                        </div>
                        <div>তারিখ: {sheetDateLabel}</div>
                        <div>কক্ষ / স্থান: {sheetRoom}</div>
                        <div>
                          তালিকা:{' '}
                          {sheetStatusScope === 'all' ? 'সকল আবেদনকারী' : `শুধু ${sheetStatusScope}`}
                        </div>
                        <div>মোট পরীক্ষার্থী / প্রশিক্ষণার্থী: {sheetRows.length} জন</div>
                      </div>

                      {sheetRows.length === 0 ? (
                        <div className="text-center py-12 text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-lg">
                          নির্বাচিত ব্যাচ বা ফিল্টারে কোনো আবেদনকারী পাওয়া যায়নি।
                        </div>
                      ) : sheetType === 'exam' ? (
                        <table className="sheet-table">
                          <colgroup>
                            {SHEET_COLGROUPS.exam.map((col) => (
                              <col key={col.key} style={{ width: `${col.widthPct}%` }} />
                            ))}
                          </colgroup>
                          <thead>
                            <tr>
                              <th>ক্রম</th>
                              <th>ছবি</th>
                              <th>ভর্তি রোল</th>
                              <th>প্রার্থীর নাম (বাংলা ও ইংরেজি)</th>
                              <th>পিতার নাম</th>
                              <th>মোবাইল নম্বর</th>
                              <th>শিফট</th>
                              <th>পরীক্ষার্থীর স্বাক্ষর</th>
                              <th>মন্তব্য</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sheetRows.map((r, i) => (
                              <tr key={r.ref}>
                                <td className="text-center tabular-nums">{i + 1}</td>
                                <td>
                                  <img
                                    src={r.photoData || PLACEHOLDER_PHOTO}
                                    alt={r.nameBn}
                                    className="sheet-photo-thumb"
                                  />
                                </td>
                                <td className="text-center font-extrabold tabular-nums">{r.ref}</td>
                                <td>
                                  <div className="font-bold">{r.nameBn}</div>
                                  <div className="text-[10px] text-[#5b6b63]">{r.nameEn}</div>
                                </td>
                                <td>{r.fnameBn}</td>
                                <td className="text-center tabular-nums">{r.mobile}</td>
                                <td className="text-center">{r.shift}</td>
                                <td></td>
                                <td></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : sheetType === 'class15' ? (
                        sheetDateColumns.length === 0 ? (
                          <div className="text-center py-10 text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-lg">
                            কমপক্ষে ১টি তারিখ কলাম নির্বাচন করুন।
                          </div>
                        ) : (
                          <table className="sheet-table sheet-table-compact">
                            <colgroup>
                              <col style={{ width: '3.5%' }} />
                              <col style={{ width: '8.5%' }} />
                              <col style={{ width: sheetDateColumns.length > 20 ? '13%' : '16%' }} />
                              <col style={{ width: '9.5%' }} />
                              {(() => {
                                const trailingPct =
                                  4.5 + (sheetShowPercent ? 4.5 : 0) + (sheetShowSignCol ? 7 : 0);
                                const fixedPct =
                                  3.5 + 8.5 + (sheetDateColumns.length > 20 ? 13 : 16) + 9.5 + trailingPct;
                                const perDayPct = Math.max(
                                  1.6,
                                  (100 - fixedPct) / Math.max(1, sheetDateColumns.length)
                                );
                                return sheetDateColumns.map((col) => (
                                  <col key={col.key} style={{ width: `${perDayPct.toFixed(2)}%` }} />
                                ));
                              })()}
                              <col style={{ width: '4.5%' }} />
                              {sheetShowPercent && <col style={{ width: '4.5%' }} />}
                              {sheetShowSignCol && <col style={{ width: '7%' }} />}
                            </colgroup>
                            <thead>
                              <tr>
                                <th>ক্রম</th>
                                <th>রোল নং</th>
                                <th>প্রশিক্ষণার্থীর নাম</th>
                                <th>মোবাইল</th>
                                {sheetDateColumns.map((col) => (
                                  <th
                                    key={col.key}
                                    className="att-day-col tabular-nums"
                                    style={{
                                      fontSize: sheetDateColumns.length > 20 ? '7.5px' : '8.5px',
                                      lineHeight: 1.15,
                                    }}
                                  >
                                    <div>{col.label}</div>
                                    {col.subLabel && (
                                      <div className="font-normal opacity-80">{col.subLabel}</div>
                                    )}
                                  </th>
                                ))}
                                <th>মোট</th>
                                {sheetShowPercent && <th>%</th>}
                                {sheetShowSignCol && <th>স্বাক্ষর</th>}
                              </tr>
                            </thead>
                            <tbody>
                              {sheetRows.map((r, i) => {
                                let presentCount = 0;
                                let recordedCols = 0;
                                const cells = sheetDateColumns.map((col) => {
                                  if (!sheetFillSavedMarks) return { key: col.key, mark: '' };
                                  const session = resolveSessionForColumn(
                                    col,
                                    sheetBatchSessions,
                                    sheetDateMode
                                  );
                                  if (!session) return { key: col.key, mark: '' };
                                  recordedCols += 1;
                                  const isPresent = session.presentRefs.includes(r.ref);
                                  if (isPresent) presentCount += 1;
                                  return { key: col.key, mark: isPresent ? 'P' : 'A' };
                                });
                                const pctLabel =
                                  recordedCols > 0
                                    ? `${Math.round((presentCount / recordedCols) * 100)}%`
                                    : '';
                                return (
                                  <tr key={r.ref}>
                                    <td className="text-center tabular-nums">{i + 1}</td>
                                    <td className="text-center font-extrabold tabular-nums">{r.ref}</td>
                                    <td>
                                      <div className="font-bold">{r.nameBn}</div>
                                    </td>
                                    <td className="text-center tabular-nums">{r.mobile}</td>
                                    {cells.map((cell) => (
                                      <td
                                        key={cell.key}
                                        className={`att-day-col font-bold ${
                                          cell.mark === 'P'
                                            ? 'text-[#146542]'
                                            : cell.mark === 'A'
                                              ? 'text-[#b42318]'
                                              : ''
                                        }`}
                                        style={{
                                          fontSize: sheetDateColumns.length > 20 ? '8px' : '9px',
                                        }}
                                      >
                                        {cell.mark}
                                      </td>
                                    ))}
                                    <td className="text-center font-bold tabular-nums">
                                      {recordedCols > 0 ? presentCount : ''}
                                    </td>
                                    {sheetShowPercent && (
                                      <td className="text-center font-bold tabular-nums">{pctLabel}</td>
                                    )}
                                    {sheetShowSignCol && <td></td>}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )
                      ) : (
                        <table className="sheet-table">
                          <colgroup>
                            {SHEET_COLGROUPS.selected.map((col) => (
                              <col key={col.key} style={{ width: `${col.widthPct}%` }} />
                            ))}
                          </colgroup>
                          <thead>
                            <tr>
                              <th>মেধা/ক্রম</th>
                              <th>রোল নং</th>
                              <th>নাম (বাংলা ও ইংরেজি)</th>
                              <th>কোর্স ও ব্যাচ</th>
                              <th>শিফট</th>
                              <th>মোবাইল নম্বর</th>
                              <th>অবস্থা</th>
                              <th>কক্ষ / আসন</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sheetRows.map((r, i) => (
                              <tr key={r.ref}>
                                <td className="text-center tabular-nums">{i + 1}</td>
                                <td className="text-center font-extrabold tabular-nums">{r.ref}</td>
                                <td>
                                  <div className="font-bold">{r.nameBn}</div>
                                  <div className="text-[10px] text-[#5b6b63]">{r.nameEn}</div>
                                </td>
                                <td>
                                  <div>{r.courseName}</div>
                                  <div className="text-[10px] text-[#5b6b63]">{r.batch}</div>
                                </td>
                                <td className="text-center">{r.shift}</td>
                                <td className="text-center tabular-nums">{r.mobile}</td>
                                <td className="text-center font-bold">{r.appStatus}</td>
                                <td className="text-center tabular-nums">আসন-{String(i + 1).padStart(2, '0')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      <div className="sheet-sigs">
                        <div className="sheet-sig-item">
                          {settings.instructorSignatureUrl ? (
                            <img
                              src={settings.instructorSignatureUrl}
                              alt="প্রশিক্ষকের স্বাক্ষর"
                              className="sig-slot-img"
                            />
                          ) : (
                            <div className="sig-slot-spacer"></div>
                          )}
                          <span>প্রশিক্ষক / শ্রেণি সমন্বয়কের স্বাক্ষর</span>
                        </div>
                        <div className="sheet-sig-item">
                          {settings.invigilatorSignatureUrl ? (
                            <img
                              src={settings.invigilatorSignatureUrl}
                              alt="কক্ষ পরিদর্শকের স্বাক্ষর"
                              className="sig-slot-img"
                            />
                          ) : (
                            <div className="sig-slot-spacer"></div>
                          )}
                          <span>কক্ষ পরিদর্শকের স্বাক্ষর</span>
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

              {/* ---------------- BULK DOCUMENTS & BATCH PRINT ---------------- */}
              {section === 'bulk_docs' && (
                <BulkDocumentsPanel
                  mode="admin"
                  courses={courses}
                  batches={batches}
                  applications={apps}
                  payments={payments}
                  customReceipts={bulkReceipts}
                  settings={settings}
                  loading={loadingData || loadingBulkReceipts}
                  onRefresh={async () => {
                    if (token) {
                      await Promise.all([loadDashboard(token), loadBulkReceipts(token)]);
                    }
                  }}
                />
              )}

              {/* ---------------- COURSES & NOTICES ---------------- */}
              {section === 'courses_notices' && (
                <div className="grid lg:grid-cols-2 gap-5 items-start">
                  <section className="card-box space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="card-heading">নতুন প্রশিক্ষণ কোর্স / ট্রেড যোগ ও পরিচালনা</h2>
                        <p className="card-sub mb-0">
                          নতুন ট্রেড যোগ করলে স্বয়ংক্রিয়ভাবে ভর্তি ফর্ম, ব্যাচ ও মূল পোর্টালে যুক্ত হবে
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setBulkModalInitialMode('json');
                            setBulkModalKind('courses');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--amber)] bg-[#fff8e6] text-[#5c3d00] hover:bg-[var(--amber)] transition-colors text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-filetype-json" aria-hidden="true"></i>
                          <span>CSV / JSON ইম্পোর্ট</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBulkModalInitialMode('table');
                            setBulkModalKind('courses');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--green-700)] bg-[var(--green-50)] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white transition-colors text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          <i className="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i>
                          <span>বাল্ক কোর্স এন্ট্রি</span>
                        </button>
                      </div>
                    </div>

                    <form onSubmit={(e) => void handleAddCourse(e)} className="space-y-3">
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="col-span-2">
                          <label className="form-label" htmlFor="cTitleBn">
                            কোর্স / ট্রেডের নাম (বাংলায়) <span className="req">*</span>
                          </label>
                          <input
                            id="cTitleBn"
                            type="text"
                            required
                            className="form-control"
                            placeholder="যেমন: প্লাম্বিং ও পাইপ ফিটিং"
                            value={courseTitleBn}
                            onChange={(e) => setCourseTitleBn(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cCode">
                            কোড প্রিফিক্স <span className="req">*</span>
                          </label>
                          <input
                            id="cCode"
                            type="text"
                            required
                            maxLength={4}
                            className="form-control"
                            placeholder="PLB"
                            value={courseCode}
                            onChange={(e) => setCourseCode(e.target.value.toUpperCase())}
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="cTitleEn">
                            ট্রেডের নাম (ইংরেজিতে)
                          </label>
                          <input
                            id="cTitleEn"
                            type="text"
                            className="form-control"
                            placeholder="Plumbing & Pipe Fitting"
                            value={courseTitleEn}
                            onChange={(e) => setCourseTitleEn(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cSession">
                            সেশন লেবেল
                          </label>
                          <input
                            id="cSession"
                            type="text"
                            className="form-control"
                            value={courseSession}
                            onChange={(e) => setCourseSession(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="cDur">
                            মেয়াদ
                          </label>
                          <input
                            id="cDur"
                            type="text"
                            className="form-control"
                            value={courseDuration}
                            onChange={(e) => setCourseDuration(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cSeats">
                            আসন
                          </label>
                          <input
                            id="cSeats"
                            type="number"
                            className="form-control"
                            value={courseSeats}
                            onChange={(e) => setCourseSeats(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cMin">
                            সর্বনিম্ন বয়স
                          </label>
                          <input
                            id="cMin"
                            type="number"
                            className="form-control"
                            value={courseMinAge}
                            onChange={(e) => setCourseMinAge(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cMax">
                            সর্বোচ্চ বয়স
                          </label>
                          <input
                            id="cMax"
                            type="number"
                            className="form-control"
                            value={courseMaxAge}
                            onChange={(e) => setCourseMaxAge(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="cFee">
                            আবেদন ফি (৳) <span className="req">*</span>
                          </label>
                          <input
                            id="cFee"
                            type="text"
                            inputMode="numeric"
                            required
                            placeholder="ফ্রি হলে 0"
                            className="form-control tabular-nums"
                            value={courseAdmissionFee}
                            onChange={(e) => setCourseAdmissionFee(sanitizeDigitsInput(e.target.value, 5))}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="cVenue">
                            পরীক্ষার ভেন্যু / ল্যাব
                          </label>
                          <input
                            id="cVenue"
                            type="text"
                            className="form-control"
                            value={courseVenue}
                            onChange={(e) => setCourseVenue(e.target.value)}
                          />
                        </div>
                      </div>

                      <ShiftCountEditor
                        idPrefix="newCourseShift"
                        shifts={courseShifts}
                        onChange={setCourseShifts}
                      />

                      <div>
                        <label className="form-label" htmlFor="cDesc">
                          সংক্ষিপ্ত কোর্স বিবরণ
                        </label>
                        <textarea
                          id="cDesc"
                          rows={2}
                          className="form-control"
                          placeholder="ট্রেডের মূল দক্ষতা, প্রশিক্ষণ পদ্ধতি ও সনদ সংক্রান্ত তথ্য..."
                          value={courseDesc}
                          onChange={(e) => setCourseDesc(e.target.value)}
                        />
                      </div>

                      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2">
                        <label className="form-label mb-1" htmlFor="cImgUrl">
                          ট্রেড থাম্বনেইল ছবি (লিংক দিন অথবা আপলোড করুন)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            id="cImgUrl"
                            type="text"
                            className="form-control flex-1 min-w-44"
                            placeholder="/images/... অথবা ছবি আপলোড করুন"
                            value={courseImageUrl}
                            onChange={(e) => setCourseImageUrl(e.target.value)}
                          />
                          <label className="px-3 py-2.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap">
                            <i className="bi bi-upload mr-1" aria-hidden="true"></i> ছবি আপলোড
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImageUpload(e.target.files?.[0] || null, setCourseImageUrl)
                              }
                            />
                          </label>
                        </div>
                        {courseImageUrl && (
                          <div className="flex items-center gap-3 pt-1">
                            <img
                              src={courseImageUrl}
                              alt="Course thumbnail preview"
                              className="w-20 h-14 rounded-lg object-cover border border-[var(--line)]"
                            />
                            <button
                              type="button"
                              onClick={() => setCourseImageUrl('')}
                              className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                            >
                              ছবি সরান
                            </button>
                          </div>
                        )}
                      </div>

                      <button type="submit" className="btn-search py-2.5 text-sm">
                        নতুন ট্রেড / কোর্স যোগ করুন
                      </button>
                    </form>

                    <div className="pt-3 border-t border-[var(--line)] space-y-2">
                      {canAction('delete_records') && (
                        <BulkSelectBar
                          totalCount={courses.length}
                          selectedCount={courseSelection.selectedCount}
                          allSelected={courseSelection.allSelected}
                          onToggleAll={courseSelection.toggleAll}
                          onClear={courseSelection.clear}
                          onDeleteSelected={() => void handleBulkDeleteCourses()}
                          deleting={bulkDeletingKey === 'courses'}
                          labelBn="কোর্স"
                          compact
                        />
                      )}
                      <div className="divide-y divide-[#eef1ec]">
                        {courses.map((c) => (
                          <div
                            key={c.id}
                            className={`py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-2 rounded-lg ${
                              courseSelection.selectedSet.has(c.id) ? 'bg-[#fff5f4]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {canAction('delete_records') && (
                                <input
                                  type="checkbox"
                                  aria-label={`${c.titleBn} নির্বাচন করুন`}
                                  checked={courseSelection.selectedSet.has(c.id)}
                                  onChange={() => courseSelection.toggleOne(c.id)}
                                  className="w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                                />
                              )}
                              {c.imageUrl && (
                                <img
                                  src={c.imageUrl}
                                  alt={c.titleBn}
                                  className="w-12 h-10 rounded-lg object-cover border border-[var(--line)] shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-[var(--ink)] truncate">{c.titleBn}</p>
                                <p className="text-xs text-[var(--muted)] tabular-nums truncate">
                                  কোড: {c.codePrefix} · মেয়াদ: {c.duration} · আসন: {c.seats} · বয়স:{' '}
                                  {c.minAge}–{c.maxAge}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingCourse(c)}
                                className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                              >
                                সম্পাদনা
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleCourse(c)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                                  c.active
                                    ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                                    : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)]'
                                }`}
                              >
                                {c.active ? 'সক্রিয়' : 'বন্ধ'}
                              </button>
                              {canAction('delete_records') && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCourse(c)}
                                  className="px-2 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                                >
                                  মুছুন
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="card-box space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="card-heading">জরুরি নোটিশ ও নির্দেশনা</h2>
                        <p className="card-sub mb-0">হোম পোর্টালে প্রদর্শিত নোটিশ পরিচালনা করুন</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBulkModalKind('notices')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--green-700)] bg-[var(--green-50)] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white transition-colors text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <i className="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i>
                        <span>বাল্ক নোটিশ এন্ট্রি</span>
                      </button>
                    </div>

                    <form onSubmit={(e) => void handleAddNotice(e)} className="space-y-3">
                      <textarea
                        rows={3}
                        required
                        className="form-control"
                        placeholder="নতুন নোটিশ লিখুন..."
                        value={noticeText}
                        onChange={(e) => setNoticeText(e.target.value)}
                      />
                      <button type="submit" className="btn-search py-2.5 text-sm">
                        নোটিশ প্রকাশ করুন
                      </button>
                    </form>

                    <div className="pt-3 border-t border-[var(--line)] space-y-2">
                      {canAction('delete_records') && (
                        <BulkSelectBar
                          totalCount={notices.length}
                          selectedCount={noticeSelection.selectedCount}
                          allSelected={noticeSelection.allSelected}
                          onToggleAll={noticeSelection.toggleAll}
                          onClear={noticeSelection.clear}
                          onDeleteSelected={() => void handleBulkDeleteNotices()}
                          deleting={bulkDeletingKey === 'notices'}
                          labelBn="নোটিশ"
                          compact
                        />
                      )}
                      <div className="divide-y divide-[#eef1ec]">
                        {notices.map((n) => (
                          <div
                            key={n.id}
                            className={`py-2.5 px-2 rounded-lg flex items-start justify-between gap-3 ${
                              noticeSelection.selectedSet.has(n.id) ? 'bg-[#fff5f4]' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {canAction('delete_records') && (
                                <input
                                  type="checkbox"
                                  aria-label="নোটিশ নির্বাচন করুন"
                                  checked={noticeSelection.selectedSet.has(n.id)}
                                  onChange={() => noticeSelection.toggleOne(n.id)}
                                  className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                                />
                              )}
                              <div className="text-sm min-w-0">
                                <p className="text-[var(--ink)]">{n.text}</p>
                                <p className="text-xs text-[var(--muted)] mt-0.5">{n.createdAt}</p>
                              </div>
                            </div>
                            {canAction('delete_records') && (
                              <button
                                type="button"
                                aria-label="নোটিশ মুছুন"
                                onClick={() => void handleDeleteNotice(n.id)}
                                className="px-2.5 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer shrink-0"
                              >
                                মুছুন
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* ---------------- JOBS PORTAL & PUBLISHER ---------------- */}
              {section === 'jobs' && (
                <div className="space-y-5">
                  <AdminJobCircularsSection
                    token={token}
                    jobCirculars={jobCirculars}
                    govtSealUrl={settings.govtSealUrl}
                    defaultOfficeName={`অধ্যক্ষের কার্যালয়, ${settings.instituteNameBn}`}
                    defaultAddress={settings.addressBn}
                    onRefresh={() => loadDashboard(token)}
                  />

                  <section className="card-box space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="card-heading">
                          নিয়োগদাতাদের চাকরির অনুরোধ ({employerRequests.length})
                        </h2>
                        <p className="text-xs text-[var(--muted)]">
                          বাইরের নিয়োগদাতা প্রতিষ্ঠান থেকে জমা দেওয়া সার্কুলার যাচাই ও অনুমোদন করুন
                        </p>
                      </div>
                    </div>
                    {employerRequests.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-3">
                        বর্তমানে কোনো অপেক্ষমাণ নিয়োগদাতার অনুরোধ নেই।
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {canAction('delete_records') && (
                          <BulkSelectBar
                            totalCount={employerRequests.length}
                            selectedCount={employerReqSelection.selectedCount}
                            allSelected={employerReqSelection.allSelected}
                            onToggleAll={employerReqSelection.toggleAll}
                            onClear={employerReqSelection.clear}
                            onDeleteSelected={() => void handleBulkDeleteEmployerReqs()}
                            deleting={bulkDeletingKey === 'employerReqs'}
                            labelBn="অনুরোধ"
                            compact
                          />
                        )}
                        <div className="divide-y divide-[#eef1ec]">
                          {employerRequests.map((er) => (
                            <div
                              key={er.id}
                              className={`py-3.5 px-2 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                                employerReqSelection.selectedSet.has(er.id) ? 'bg-[#fff5f4]' : ''
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {canAction('delete_records') && (
                                  <input
                                    type="checkbox"
                                    aria-label={`${er.title} নির্বাচন করুন`}
                                    checked={employerReqSelection.selectedSet.has(er.id)}
                                    onChange={() => employerReqSelection.toggleOne(er.id)}
                                    className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                                  />
                                )}
                                <div className="space-y-1 min-w-0">
                                  <p className="font-extrabold text-sm text-[var(--ink)]">{er.title}</p>
                                  <p className="text-xs font-semibold text-[var(--green-900)]">
                                    {er.company} · {er.location} · পদ: {er.vacancies}টি · {er.salary}
                                  </p>
                                  <p className="text-xs text-[var(--muted)] tabular-nums">
                                    যোগাযোগ: {er.contactPerson} ({er.contactMobile}
                                    {er.contactEmail ? ` · ${er.contactEmail}` : ''}) · ট্রেড:{' '}
                                    {er.requiredCourse}
                                  </p>
                                  {er.description && (
                                    <p className="text-xs text-[#4b584f] leading-relaxed">
                                      {er.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleApproveEmployerReq(er)}
                                  className="px-3.5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                                >
                                  অনুমোদন ও প্রকাশ করুন
                                </button>
                                {canAction('delete_records') && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRejectEmployerReq(er.id)}
                                    className="px-3 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    বাতিল করুন
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  <div className="grid lg:grid-cols-12 gap-5 items-start">
                    <section className="lg:col-span-5 card-box space-y-3.5">
                      <h2 className="card-heading">নতুন জব সার্কুলার তৈরি ও প্রকাশ</h2>
                      <div className="space-y-3">
                        <div>
                          <label className="form-label" htmlFor="jTitle">
                            পদের নাম
                          </label>
                          <input
                            id="jTitle"
                            type="text"
                            className="form-control"
                            value={jobTitle}
                            onChange={(e) => setJobTitle(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="jComp">
                              প্রতিষ্ঠান
                            </label>
                            <input
                              id="jComp"
                              type="text"
                              className="form-control"
                              value={jobCompany}
                              onChange={(e) => setJobCompany(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="jLoc">
                              কর্মস্থল
                            </label>
                            <input
                              id="jLoc"
                              type="text"
                              className="form-control"
                              value={jobLocation}
                              onChange={(e) => setJobLocation(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="jCat">
                              ক্যাটাগরি
                            </label>
                            <select
                              id="jCat"
                              className="form-select"
                              value={jobCategory}
                              onChange={(e) => setJobCategory(e.target.value)}
                            >
                              <option value="শিক্ষক ও প্রশিক্ষক নিয়োগ">শিক্ষক ও প্রশিক্ষক নিয়োগ</option>
                              <option value="ড্রাইভিং ও অটোমোবাইল">ড্রাইভিং ও অটোমোবাইল</option>
                              <option value="ইলেকট্রিক্যাল">ইলেকট্রিক্যাল</option>
                              <option value="ওয়েল্ডিং ও মেকানিক্যাল">ওয়েল্ডিং ও মেকানিক্যাল</option>
                              <option value="বিদেশ / ওভারসিজ">বিদেশ / ওভারসিজ</option>
                              <option value="অন্যান্য">অন্যান্য</option>
                            </select>
                          </div>
                          <div>
                            <label className="form-label" htmlFor="jType">
                              চাকরির ধরন
                            </label>
                            <select
                              id="jType"
                              className="form-select"
                              value={jobType}
                              onChange={(e) => setJobType(e.target.value)}
                            >
                              <option value="ফুল-টাইম">ফুল-টাইম</option>
                              <option value="চুক্তিভিত্তিক">চুক্তিভিত্তিক</option>
                              <option value="চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)">চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)</option>
                              <option value="বিদেশ যাত্রা">বিদেশ যাত্রা</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="jSal">
                              বেতন
                            </label>
                            <input
                              id="jSal"
                              type="text"
                              className="form-control"
                              placeholder="১৮-২৫ হাজার"
                              value={jobSalary}
                              onChange={(e) => setJobSalary(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="jVac">
                              পদ সংখ্যা
                            </label>
                            <input
                              id="jVac"
                              type="number"
                              className="form-control"
                              value={jobVacancies}
                              onChange={(e) => setJobVacancies(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="jDead">
                              শেষ তারিখ
                            </label>
                            <input
                              id="jDead"
                              type="date"
                              className="form-control"
                              value={jobDeadline}
                              onChange={(e) => setJobDeadline(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="form-label" htmlFor="jCourse">
                              প্রয়োজনীয় ট্রেড / বিষয়
                            </label>
                            <input
                              id="jCourse"
                              type="text"
                              className="form-control"
                              value={jobCourse}
                              onChange={(e) => setJobCourse(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="form-label" htmlFor="jMemoNo">
                              স্মারক নং (ঐচ্ছিক)
                            </label>
                            <input
                              id="jMemoNo"
                              type="text"
                              placeholder="৪৯.০১..."
                              className="form-control tabular-nums"
                              value={jobMemoNo}
                              onChange={(e) => setJobMemoNo(e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="form-label" htmlFor="jQual">
                            শিক্ষাগত ও দক্ষতা যোগ্যতা (ঐচ্ছিক)
                          </label>
                          <input
                            id="jQual"
                            type="text"
                            placeholder="যেমন: ডিপ্লোমা ইন ইঞ্জিনিয়ারিং ও স্কিল লেভেল-২/৩"
                            className="form-control"
                            value={jobQualification}
                            onChange={(e) => setJobQualification(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="jDesc">
                            বিস্তারিত বিবরণ
                          </label>
                          <textarea
                            id="jDesc"
                            rows={2}
                            className="form-control"
                            value={jobDesc}
                            onChange={(e) => setJobDesc(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void submitNewJob(true)}
                            className="btn-search py-2.5 text-xs"
                          >
                            সরাসরি প্রকাশ করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => void submitNewJob(false)}
                            className="py-2.5 px-3 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] cursor-pointer"
                          >
                            ড্রাফট হিসেবে রাখুন
                          </button>
                        </div>
                      </div>
                    </section>

                    <section className="lg:col-span-7 card-box space-y-4">
                      <h2 className="card-heading">সকল জব সার্কুলার ({jobs.length})</h2>
                      {canAction('delete_records') && (
                        <BulkSelectBar
                          totalCount={jobs.length}
                          selectedCount={jobSelection.selectedCount}
                          allSelected={jobSelection.allSelected}
                          onToggleAll={jobSelection.toggleAll}
                          onClear={jobSelection.clear}
                          onDeleteSelected={() => void handleBulkDeleteJobs()}
                          deleting={bulkDeletingKey === 'jobs'}
                          labelBn="জব সার্কুলার"
                          compact
                        />
                      )}
                      <div className="divide-y divide-[#eef1ec]">
                        {jobs.map((j) => (
                          <div
                            key={j.id}
                            className={`py-3 px-2 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                              jobSelection.selectedSet.has(j.id) ? 'bg-[#fff5f4]' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {canAction('delete_records') && (
                                <input
                                  type="checkbox"
                                  aria-label={`${j.title} নির্বাচন করুন`}
                                  checked={jobSelection.selectedSet.has(j.id)}
                                  onChange={() => jobSelection.toggleOne(j.id)}
                                  className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-[var(--ink)]">{j.title}</p>
                                <p className="text-xs text-[var(--muted)] tabular-nums">
                                  {j.company} · {j.location} · পদ: {j.vacancies}টি · শেষ তারিখ: {j.deadline}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingJob(j)}
                                className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                              >
                                সম্পাদনা
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleJob(j)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                                  j.active
                                    ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                                    : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)]'
                                }`}
                              >
                                {j.active ? 'প্রকাশিত' : 'ড্রাফট/বন্ধ'}
                              </button>
                              {canAction('delete_records') && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteJob(j.id)}
                                  className="px-2.5 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                                >
                                  মুছুন
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  <section className="card-box space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="card-heading">চাকরির আবেদনসমূহ ({filteredJobApps.length})</h2>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="নাম, মোবাইল, রোল বা আইডি..."
                          className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs w-44"
                          value={jobAppSearch}
                          onChange={(e) => setJobAppSearch(e.target.value)}
                        />
                        <select
                          aria-label="জব ফিল্টার"
                          className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold"
                          value={jobAppJobFilter}
                          onChange={(e) => setJobAppJobFilter(e.target.value)}
                        >
                          <option value="সব">সকল সার্কুলার</option>
                          {jobs.map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.title}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="আবেদন অবস্থা ফিল্টার"
                          className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold"
                          value={jobAppStatusFilter}
                          onChange={(e) => setJobAppStatusFilter(e.target.value)}
                        >
                          <option value="সব">সকল অবস্থা</option>
                          <option value="আবেদন গৃহীত">আবেদন গৃহীত</option>
                          <option value="শর্টলিস্টেড">শর্টলিস্টেড</option>
                          <option value="সাক্ষাৎকার">সাক্ষাৎকার</option>
                          <option value="নিয়োগপ্রাপ্ত">নিয়োগপ্রাপ্ত</option>
                          <option value="বাতিল">বাতিল</option>
                        </select>
                        <button
                          type="button"
                          onClick={exportJobAppsCsv}
                          className="px-3.5 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
                        >
                          <i className="bi bi-filetype-csv" aria-hidden="true"></i>
                          <span>CSV ডাউনলোড</span>
                        </button>
                      </div>
                    </div>

                    {canAction('delete_records') && (
                      <BulkSelectBar
                        totalCount={filteredJobApps.length}
                        selectedCount={selectedJobAppIds.filter((id) =>
                          filteredJobApps.some((item) => item.id === id)
                        ).length}
                        allSelected={
                          filteredJobApps.length > 0 &&
                          filteredJobApps.every((item) => selectedJobAppIds.includes(item.id))
                        }
                        onToggleAll={() =>
                          setSelectedJobAppIds(
                            filteredJobApps.length > 0 &&
                              filteredJobApps.every((item) => selectedJobAppIds.includes(item.id))
                              ? []
                              : filteredJobApps.map((item) => item.id)
                          )
                        }
                        onClear={() => setSelectedJobAppIds([])}
                        onDeleteSelected={() => void handleBulkDeleteJobApps()}
                        deleting={bulkDeletingKey === 'jobApps'}
                        labelBn="জব আবেদন"
                        compact
                      />
                    )}

                    {selectedJobAppIds.length > 0 && (
                      <div className="p-3 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                          {selectedJobAppIds.length}টি নির্বাচিত:
                        </span>
                        <select
                          aria-label="বাল্ক অবস্থা"
                          className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 font-bold"
                          value={bulkJobStatus}
                          onChange={(e) => setBulkJobStatus(e.target.value as JobApplication['status'])}
                        >
                          <option value="শর্টলিস্টেড">শর্টলিস্টেড</option>
                          <option value="সাক্ষাৎকার">সাক্ষাৎকার</option>
                          <option value="নিয়োগপ্রাপ্ত">নিয়োগপ্রাপ্ত</option>
                          <option value="বাতিল">বাতিল</option>
                        </select>
                        <input
                          type="date"
                          aria-label="সাক্ষাৎকার তারিখ"
                          className="border border-[var(--line)] rounded-lg bg-white px-2 py-1.5"
                          value={bulkInterviewDate}
                          onChange={(e) => setBulkInterviewDate(e.target.value)}
                        />
                        {bulkInterviewDate && (
                          <>
                            <input
                              type="text"
                              placeholder="সময়"
                              className="border border-[var(--line)] rounded-lg bg-white px-2 py-1.5 w-24"
                              value={bulkInterviewTime}
                              onChange={(e) => setBulkInterviewTime(e.target.value)}
                            />
                            <input
                              type="text"
                              placeholder="সাক্ষাৎকারের স্থান"
                              className="border border-[var(--line)] rounded-lg bg-white px-2 py-1.5 w-44"
                              value={bulkInterviewVenue}
                              onChange={(e) => setBulkInterviewVenue(e.target.value)}
                            />
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleBulkJobAppUpdate()}
                          className="px-3.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                        >
                          একসাথে আপডেট
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedJobAppIds([])}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                            <th className="py-2 pr-2 w-7">
                              <input
                                type="checkbox"
                                aria-label="সকল নির্বাচন"
                                checked={
                                  filteredJobApps.length > 0 &&
                                  filteredJobApps.every((item) => selectedJobAppIds.includes(item.id))
                                }
                                onChange={(e) =>
                                  setSelectedJobAppIds(
                                    e.target.checked ? filteredJobApps.map((item) => item.id) : []
                                  )
                                }
                              />
                            </th>
                            <th className="py-2 pr-3">আবেদনকারী</th>
                            <th className="py-2 px-3">পদের নাম ও প্রতিষ্ঠান</th>
                            <th className="py-2 px-3">রোল ও ট্রেড</th>
                            <th className="py-2 px-3">ডকুমেন্ট ও অভিজ্ঞতা</th>
                            <th className="py-2 pl-3 text-right">অবস্থা ও পদক্ষেপ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef1ec]">
                          {filteredJobApps.map((ja) => {
                            const docCount = ja.documents?.length || 0;
                            const isSelected = selectedJobAppIds.includes(ja.id);
                            return (
                              <tr key={ja.id} className="hover:bg-[#fafbf9]">
                                <td className="py-3 pr-2">
                                  <input
                                    type="checkbox"
                                    aria-label={`${ja.applicantName} নির্বাচন`}
                                    checked={isSelected}
                                    onChange={(e) =>
                                      setSelectedJobAppIds((prev) =>
                                        e.target.checked
                                          ? [...prev, ja.id]
                                          : prev.filter((item) => item !== ja.id)
                                      )
                                    }
                                  />
                                </td>
                                <td className="py-3 pr-3">
                                  <p className="font-bold text-[var(--ink)]">{ja.applicantName}</p>
                                  <p className="text-xs text-[var(--muted)] tabular-nums">
                                    {ja.mobile} · {ja.id}
                                  </p>
                                </td>
                                <td className="py-3 px-3">
                                  <p className="font-semibold text-[var(--ink)]">{ja.jobTitle}</p>
                                  <p className="text-xs text-[var(--muted)]">{ja.company}</p>
                                </td>
                                <td className="py-3 px-3 text-xs">
                                  <p className="font-bold text-[var(--green-900)]">
                                    {ja.ttcRoll || 'সাধারণ'}
                                  </p>
                                  <p className="text-[var(--muted)]">{ja.trade}</p>
                                </td>
                                <td className="py-3 px-3 text-xs">
                                  <p className="font-semibold">{ja.experience}</p>
                                  <p className="text-[var(--green-700)] font-semibold tabular-nums">
                                    ডকুমেন্ট: {docCount}টি
                                    {ja.interviewDate ? ` · সাক্ষাৎকার: ${ja.interviewDate}` : ''}
                                  </p>
                                </td>
                                <td className="py-3 pl-3 text-right">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openJobAppDetail(ja)}
                                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap"
                                    >
                                      আবেদনপত্র ও যাচাই
                                    </button>
                                    <select
                                      aria-label={`${ja.applicantName} জব স্ট্যাটাস`}
                                      value={ja.status}
                                      onChange={(e) =>
                                        void handleJobAppStatus(
                                          ja.id,
                                          e.target.value as JobApplication['status']
                                        )
                                      }
                                      className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)]"
                                    >
                                      <option value="আবেদন গৃহীত">আবেদন গৃহীত</option>
                                      <option value="শর্টলিস্টেড">শর্টলিস্টেড</option>
                                      <option value="সাক্ষাৎকার">সাক্ষাৎকার</option>
                                      <option value="নিয়োগপ্রাপ্ত">নিয়োগপ্রাপ্ত</option>
                                      <option value="বাতিল">বাতিল</option>
                                    </select>
                                    {canAction('delete_records') && (
                                      <button
                                        type="button"
                                        aria-label={`${ja.applicantName} মুছুন`}
                                        onClick={() => void handleDeleteJobApp(ja.id)}
                                        className="px-2 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                                      >
                                        <i className="bi bi-trash" aria-hidden="true"></i>
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="card-box space-y-3">
                    <div>
                      <h2 className="card-heading">
                        চাকরি-প্রস্তুত প্রশিক্ষণার্থী পুল ({jobReadyTrainees.length})
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        যে সকল নির্বাচিত ও সনদপ্রাপ্ত প্রশিক্ষণার্থী চাকরির জন্য প্রস্তুত হিসেবে প্রোফাইল আপডেট করেছেন
                      </p>
                    </div>
                    {jobReadyTrainees.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-3">
                        এখনও কোনো চাকরি-প্রস্তুত প্রশিক্ষণার্থী প্রোফাইল যুক্ত হয়নি।
                      </p>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3">
                        {jobReadyTrainees.map((tr) => (
                          <div
                            key={tr.ref}
                            className="p-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <p className="font-extrabold text-sm text-[var(--ink)]">
                                {tr.nameBn}{' '}
                                <span className="text-xs font-bold text-[var(--green-700)] tabular-nums">
                                  ({tr.ref})
                                </span>
                              </p>
                              <p className="text-xs text-[var(--muted)]">
                                {tr.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স'} · {tr.traineeStatus}
                              </p>
                              {tr.skillsSummary && (
                                <p className="text-xs text-[var(--ink)]">দক্ষতা: {tr.skillsSummary}</p>
                              )}
                              <p className="text-xs text-[var(--muted)] tabular-nums">
                                এলাকা: {tr.preferredWorkArea || tr.district} · মোবাইল: {tr.mobile}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDetail(tr)}
                              className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              আপডেট
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* ---------------- ADMISSION EXAM RESULTS ---------------- */}
              {section === 'admission_results' && (
                <AdminAdmissionResultsSection
                  token={token}
                  applications={apps}
                  courses={courses}
                  batches={batches}
                  admissionResults={admissionResults}
                  admissionNotices={admissionNotices}
                  settings={settings}
                  onRefresh={() => loadDashboard(token)}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- RESULTS & MARK ENTRY ---------------- */}
              {section === 'results' && (
                <AdminResultsSection
                  token={token}
                  applications={apps}
                  courses={courses}
                  batches={batches}
                  marks={marks}
                  settings={settings}
                  onRefresh={() => loadDashboard(token)}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- ID CARDS GENERATOR ---------------- */}
              {section === 'id_cards' && (
                <AdminIdCardsSection
                  applications={apps}
                  courses={courses}
                  batches={batches}
                  settings={settings}
                />
              )}

              {/* ---------------- CERTIFICATES ---------------- */}
              {section === 'certificates' && (
                <AdminCertificatesSection
                  token={token}
                  applications={apps}
                  certificates={certificates}
                  settings={settings}
                  onRefresh={() => loadDashboard(token)}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- FACULTY ---------------- */}
              {section === 'faculty' && (
                <AdminFacultySection
                  token={token}
                  faculty={faculty}
                  courses={courses}
                  isSuperAdmin={currentRole === 'super_admin'}
                  onRefresh={() => loadDashboard(token)}
                  onImageUpload={handleImageUpload}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- TICKETS ---------------- */}
              {section === 'tickets' && (
                <AdminTicketsSection
                  token={token}
                  tickets={tickets}
                  faculty={faculty}
                  onRefresh={() => loadDashboard(token)}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- INTERNAL MAIL ---------------- */}
              {section === 'internal_mail' && (
                <InternalMailClient
                  token={token}
                  mode="admin"
                  onUnreadCountChange={setMailUnreadCount}
                />
              )}

              {/* ---------------- SMS & PAYMENT SIMULATION ---------------- */}
              {section === 'sms_payments' && (
                <AdminSmsPaymentSection
                  token={token}
                  applications={apps}
                  courses={courses}
                  batches={batches}
                  smsLogs={smsLogs}
                  payments={payments}
                  smsConfig={smsConfig}
                  onRefresh={() => loadDashboard(token)}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- ADVANCED FINANCE, WAIVERS, REFUNDS & RECEIPTS ---------------- */}
              {section === 'finance_advanced' && (
                <AdminFinanceAdvancedSection
                  token={token}
                  payments={payments}
                  applications={apps}
                  settings={settings}
                  onRefreshDashboard={() => void loadDashboard(token)}
                />
              )}

              {/* ---------------- RECEIPT & VOUCHER GENERATOR HUB ---------------- */}
              {section === 'receipt_hub' && (
                <AdminReceiptGeneratorSection
                  token={token}
                  settings={settings}
                  batches={batches}
                  applications={apps}
                  onSettingsUpdated={(updated) => {
                    setSettingsForm({ ...DEFAULT_SITE_SETTINGS, ...updated });
                    window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail: updated }));
                    if (firebase.user && firebase.isAdmin) {
                      void syncSiteSettingsToCloud(updated, firebase.user.uid)
                        .then(() => autoSync.markSettingsSynced(updated))
                        .catch(() => {});
                    }
                  }}
                />
              )}

              {/* ---------------- OPERATIONS: ROUTINES, EXAMS, CERT REQUESTS & FEEDBACK ---------------- */}
              {section === 'operations' && (
                <AdminOperationsSection
                  token={token}
                  courses={courses}
                  batches={batches}
                  faculty={faculty}
                  onRefreshBatches={() => loadDashboard(token)}
                />
              )}

              {/* ---------------- STAFF HR: ATTENDANCE & SALARIES ---------------- */}
              {section === 'staff_hr' && (
                <AdminStaffHrSection token={token} faculty={faculty} />
              )}

              {section === 'extended_hub' && (
                <AdminExtendedHubSection
                  token={token}
                  courses={courses}
                  batches={batches}
                  applications={apps}
                  attendanceLogs={attendanceLogs}
                  notices={notices}
                  onRefresh={() => void loadDashboard(token)}
                />
              )}

              {/* ---------------- SYSTEM TOOLS: BULK IMPORT, BACKUP, LOGS, RBAC & 2FA ---------------- */}
              {section === 'system_tools' && (
                <AdminSystemToolsSection
                  token={token}
                  currentRole={currentRole}
                  courses={courses}
                  faculty={faculty}
                  onRefreshDashboard={() => void loadDashboard(token)}
                  onPermissionsUpdated={(updatedMatrix) => {
                    if (currentRole === 'super_admin') {
                      setMyPermissions(updatedMatrix.super_admin);
                    } else {
                      setMyPermissions(updatedMatrix[currentRole]);
                    }
                  }}
                />
              )}

              {/* ---------------- FIREBASE CLOUD BACKEND ---------------- */}
              {section === 'firebase_backend' && (
                <AdminFirebaseBackendSection
                  token={token}
                  settings={settings}
                  courses={courses}
                  batches={batches}
                  notices={notices}
                  jobs={jobs}
                  jobCirculars={jobCirculars}
                  faculty={faculty}
                  applications={apps}
                  payments={payments}
                  certificates={certificates}
                  tickets={tickets}
                  jobApplications={jobApps}
                  admissionResults={admissionResults}
                  courseResults={marks}
                  autoSync={autoSync}
                  onRefreshDashboard={() => void loadDashboard(token)}
                />
              )}

              {/* ---------------- ANALYTICS ---------------- */}
              {section === 'analytics' && (
                <AdminAnalyticsSection
                  applications={apps}
                  courses={courses}
                  batches={batches}
                  attendanceLogs={attendanceLogs}
                  certificates={certificates}
                  faculty={faculty}
                  jobs={jobs}
                  jobApplications={jobApps}
                  tickets={tickets}
                  onDownloadCsv={guardedDownloadCsv}
                />
              )}

              {/* ---------------- SMART CONTROL CENTER ---------------- */}
              {section === 'smart_tools' && (
                <AdminSmartControlCenter
                  settings={settings}
                  courses={courses}
                  batches={batches}
                  applications={apps}
                  jobApplications={jobApps}
                  jobs={jobs}
                  payments={payments}
                  certificates={certificates}
                  faculty={faculty}
                  tickets={tickets}
                  onNavigateSection={(sec) => setSection(sec)}
                />
              )}

              {/* ---------------- SITE BRANDING, LOGOS & INSTITUTE SETTINGS ---------------- */}
              {section === 'site_settings' && (
                <form onSubmit={(e) => void handleSaveSiteSettings(e)} className="space-y-5">
                  <section className="card-box space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="card-heading">লোগো, সিল ও হিরো ব্যানার ছবি নিয়ন্ত্রণ</h2>
                        <p className="card-sub mb-0">
                          পোর্টালের হেডার, প্রবেশপত্র, আবেদন ফর্ম এবং হাজিরা শীটে ব্যবহৃত সকল লোগো এখান থেকে পরিবর্তন করুন
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-5 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                      >
                        {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'সকল পরিবর্তন সংরক্ষণ করুন'}
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      {(
                        [
                          {
                            key: 'govtSealUrl',
                            label: 'সরকারি সিল / লোগো (BD Seal)',
                            defaultVal: DEFAULT_SITE_SETTINGS.govtSealUrl,
                          },
                          {
                            key: 'ttcLogoUrl',
                            label: 'প্রতিষ্ঠানের মূল লোগো (Institute Logo)',
                            defaultVal: DEFAULT_SITE_SETTINGS.ttcLogoUrl,
                          },
                          {
                            key: 'projectLogoUrl',
                            label: 'সহায়ক / প্রজেক্ট লোগো (ঐচ্ছিক)',
                            defaultVal: DEFAULT_SITE_SETTINGS.projectLogoUrl,
                          },
                          {
                            key: 'heroImageUrl',
                            label: 'হোম পেজ হিরো ব্যানার ছবি',
                            defaultVal: DEFAULT_SITE_SETTINGS.heroImageUrl,
                          },
                        ] as const
                      ).map((logoCfg) => {
                        const val = settingsForm[logoCfg.key] || '';
                        return (
                          <div
                            key={logoCfg.key}
                            className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-[var(--ink)]">
                                {logoCfg.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettingsForm((prev) => ({
                                    ...prev,
                                    [logoCfg.key]: logoCfg.defaultVal,
                                  }))
                                }
                                className="text-[11px] font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
                              >
                                ডিফল্ট রিসেট
                              </button>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="w-16 h-16 rounded-lg border border-[var(--line)] bg-white flex items-center justify-center overflow-hidden shrink-0">
                                {val ? (
                                  <img
                                    src={val}
                                    alt={logoCfg.label}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <span className="text-[10px] text-[var(--muted)]">নেই</span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0 space-y-2">
                                <input
                                  type="text"
                                  aria-label={logoCfg.label}
                                  className="form-control py-1.5 text-xs min-h-0"
                                  placeholder="ছবির URL লিখুন বা আপলোড করুন"
                                  value={val}
                                  onChange={(e) =>
                                    setSettingsForm((prev) => ({
                                      ...prev,
                                      [logoCfg.key]: e.target.value,
                                    }))
                                  }
                                />
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer">
                                  <i className="bi bi-cloud-upload" aria-hidden="true"></i>
                                  <span>ডিভাইস থেকে আপলোড</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) =>
                                      handleImageUpload(e.target.files?.[0] || null, (dataUrl) =>
                                        setSettingsForm((prev) => ({
                                          ...prev,
                                          [logoCfg.key]: dataUrl,
                                        }))
                                      )
                                    }
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Site Favicon Control with Live Browser Tab Preview */}
                    <div className="p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-extrabold text-[var(--ink)] block">
                            সাইট ফেভিকন (Favicon / ব্রাউজার ট্যাব আইকন)
                          </span>
                          <span className="text-[11px] text-[var(--muted)]">
                            ব্রাউজার ট্যাব, বুকমার্ক ও মোবাইল হোম স্ক্রিনে যে ছোট আইকনটি দেখাবে (PNG, SVG, ICO, WEBP বা JPG — প্রস্তাবিত ৬৪×৬৪ বা ১২৮×১২৮ পিক্সেল)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSettingsForm((prev) => ({
                              ...prev,
                              faviconUrl: '',
                            }))
                          }
                          className="text-[11px] font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
                        >
                          ডিফল্ট রিসেট
                        </button>
                      </div>

                      <div className="grid md:grid-cols-12 gap-4 items-center">
                        {/* Icon preview + live browser tab mock */}
                        <div className="md:col-span-5 space-y-2.5">
                          <div className="flex items-center gap-3">
                            <div className="w-16 h-16 rounded-xl border border-[var(--line)] bg-white flex items-center justify-center overflow-hidden shrink-0">
                              <img
                                src={
                                  settingsForm.faviconUrl ||
                                  settingsForm.govtSealUrl ||
                                  '/images/bd-seal.svg'
                                }
                                alt="সাইট ফেভিকন প্রিভিউ"
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 object-contain"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-bold text-[var(--muted)] mb-1">
                                ব্রাউজার ট্যাব প্রিভিউ
                              </p>
                              <div className="rounded-t-lg border border-b-0 border-[#c9d4ce] bg-white px-3 py-2 flex items-center gap-2 max-w-[240px]">
                                <img
                                  src={
                                    settingsForm.faviconUrl ||
                                    settingsForm.govtSealUrl ||
                                    '/images/bd-seal.svg'
                                  }
                                  alt=""
                                  aria-hidden="true"
                                  referrerPolicy="no-referrer"
                                  className="w-4 h-4 object-contain shrink-0"
                                />
                                <span className="text-xs font-semibold text-[var(--ink)] truncate">
                                  {settingsForm.portalShortName || 'ফেঞ্চুগঞ্জ টিটিসি পোর্টাল'}
                                </span>
                                <i
                                  className="bi bi-x text-xs text-[var(--muted)] ml-auto shrink-0"
                                  aria-hidden="true"
                                ></i>
                              </div>
                              <div className="h-[2px] bg-[#dfe6e2] rounded-b max-w-[240px]" />
                            </div>
                          </div>
                          {!settingsForm.faviconUrl && (
                            <p className="text-[11px] text-[var(--muted)]">
                              বর্তমানে স্বয়ংক্রিয়ভাবে সরকারি সিল / ডিফল্ট আইকন ব্যবহৃত হচ্ছে।
                            </p>
                          )}
                        </div>

                        {/* URL & Upload controls */}
                        <div className="md:col-span-7 space-y-2">
                          <input
                            type="text"
                            aria-label="সাইট ফেভিকন URL"
                            className="form-control py-2 text-xs min-h-0"
                            placeholder="ফেভিকন ছবির URL লিখুন অথবা নিচ থেকে ফাইল আপলোড করুন"
                            value={settingsForm.faviconUrl || ''}
                            onChange={(e) =>
                              setSettingsForm((prev) => ({
                                ...prev,
                                faviconUrl: e.target.value,
                              }))
                            }
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer">
                              <i className="bi bi-cloud-upload" aria-hidden="true"></i>
                              <span>ফেভিকন আপলোড করুন</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,.ico"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0] || null;
                                  e.target.value = '';
                                  if (!file) return;
                                  if (file.size > 1024 * 1024) {
                                    void Swal.fire({
                                      icon: 'warning',
                                      title: 'ফাইল বড়',
                                      text: 'ফেভিকনের জন্য অনুগ্রহ করে ১ মেগাবাইটের কম সাইজের ছবি (PNG/SVG/ICO/WEBP) নির্বাচন করুন।',
                                      confirmButtonColor: '#0c3b2e',
                                    });
                                    return;
                                  }
                                  const allowedExt = /\.(png|jpe?g|webp|svg|ico)$/i.test(file.name);
                                  const allowedMime = /^image\/(png|jpeg|jpg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/i.test(file.type);
                                  if (!allowedMime && !allowedExt) {
                                    void Swal.fire({
                                      icon: 'warning',
                                      title: 'ফাইল ফরম্যাট সমর্থিত নয়',
                                      text: 'অনুগ্রহ করে PNG, SVG, ICO, WEBP অথবা JPG ফরম্যাটের ছবি নির্বাচন করুন।',
                                      confirmButtonColor: '#0c3b2e',
                                    });
                                    return;
                                  }
                                  handleImageUpload(file, (rawDataUrl) => {
                                    const normalizedUrl =
                                      /\.ico$/i.test(file.name) &&
                                      /^data:(application\/octet-stream|);base64,/i.test(rawDataUrl)
                                        ? rawDataUrl.replace(/^data:[^;]*;base64,/i, 'data:image/x-icon;base64,')
                                        : rawDataUrl;
                                    setSettingsForm((prev) => ({
                                      ...prev,
                                      faviconUrl: normalizedUrl,
                                    }));
                                  });
                                }}
                              />
                            </label>
                            {settingsForm.faviconUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettingsForm((prev) => ({
                                    ...prev,
                                    faviconUrl: '',
                                  }))
                                }
                                className="px-3 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                              >
                                কাস্টম ফেভিকন সরান
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="card-box space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="card-heading">
                          অফিসিয়াল ও কর্তৃপক্ষের ডিজিটাল স্বাক্ষর (একবার সংযুক্ত করুন)
                        </h3>
                        <p className="card-sub mb-0">
                          এখানে স্বাক্ষর এঁকে বা আপলোড করে রাখলে সকল আবেদনপত্র, প্রবেশপত্র ও হাজিরা শীটে স্বয়ংক্রিয়ভাবে সংযুক্ত হবে
                        </p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-4">
                      <SignatureInput
                        id="adminPrincipalSig"
                        label="অধ্যক্ষের স্বাক্ষর ও সিল"
                        value={settingsForm.principalSignatureUrl || ''}
                        onChange={(val) =>
                          setSettingsForm((prev) => ({ ...prev, principalSignatureUrl: val }))
                        }
                        helperText="আবেদন ফর্ম, প্রবেশপত্র ও হাজিরা শীটে ব্যবহৃত হবে"
                      />
                      <SignatureInput
                        id="adminInstructorSig"
                        label="প্রশিক্ষক / সমন্বয়কের স্বাক্ষর"
                        value={settingsForm.instructorSignatureUrl || ''}
                        onChange={(val) =>
                          setSettingsForm((prev) => ({ ...prev, instructorSignatureUrl: val }))
                        }
                        helperText="আবেদন ফর্ম, প্রবেশপত্র ও হাজিরা শীটে ব্যবহৃত হবে"
                      />
                      <SignatureInput
                        id="adminInvigilatorSig"
                        label="কক্ষ পরিদর্শকের স্বাক্ষর"
                        value={settingsForm.invigilatorSignatureUrl || ''}
                        onChange={(val) =>
                          setSettingsForm((prev) => ({ ...prev, invigilatorSignatureUrl: val }))
                        }
                        helperText="ভর্তি পরীক্ষার ও ক্লাস হাজিরা শীটে ব্যবহৃত হবে"
                      />
                    </div>
                  </section>

                  <div className="grid lg:grid-cols-2 gap-5">
                    <section className="card-box space-y-3">
                      <h3 className="card-heading">সরকারি শিরোনাম ও প্রতিষ্ঠানের তথ্য</h3>
                      <div>
                        <label className="form-label" htmlFor="stGov1">
                          সরকারি শিরোনাম — লাইন ১ (উপরে)
                        </label>
                        <input
                          id="stGov1"
                          type="text"
                          className="form-control"
                          value={settingsForm.govtHeaderLine1}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, govtHeaderLine1: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="stGov2">
                          অধিদপ্তর / ব্যুরো — লাইন ২ (নিচে)
                        </label>
                        <input
                          id="stGov2"
                          type="text"
                          className="form-control"
                          value={settingsForm.govtHeaderLine2}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, govtHeaderLine2: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="stGovEn">
                          সরকারি শিরোনাম (ইংরেজি)
                        </label>
                        <input
                          id="stGovEn"
                          type="text"
                          className="form-control"
                          value={settingsForm.govtTitleEn}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, govtTitleEn: e.target.value })
                          }
                        />
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="stInstBn">
                            প্রতিষ্ঠানের নাম (বাংলা)
                          </label>
                          <input
                            id="stInstBn"
                            type="text"
                            className="form-control"
                            value={settingsForm.instituteNameBn}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, instituteNameBn: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stInstEn">
                            প্রতিষ্ঠানের নাম (ইংরেজি)
                          </label>
                          <input
                            id="stInstEn"
                            type="text"
                            className="form-control"
                            value={settingsForm.instituteNameEn}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, instituteNameEn: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="stShort">
                            পোর্টাল শর্ট নাম (হেডার)
                          </label>
                          <input
                            id="stShort"
                            type="text"
                            className="form-control"
                            value={settingsForm.portalShortName}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, portalShortName: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stWeb">
                            ওয়েবসাইট URL
                          </label>
                          <input
                            id="stWeb"
                            type="text"
                            className="form-control"
                            value={settingsForm.websiteUrl}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, websiteUrl: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="stAddrBn">
                            ঠিকানা (বাংলা)
                          </label>
                          <input
                            id="stAddrBn"
                            type="text"
                            className="form-control"
                            value={settingsForm.addressBn}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, addressBn: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stAddrEn">
                            ঠিকানা (ইংরেজি)
                          </label>
                          <input
                            id="stAddrEn"
                            type="text"
                            className="form-control"
                            value={settingsForm.addressEn}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, addressEn: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    </section>

                    <section className="card-box space-y-3">
                      <h3 className="card-heading">হোম হিরো ও টেকনিক্যাল সাপোর্ট তথ্য</h3>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="stSess">
                            বর্তমান ভর্তি সেশন
                          </label>
                          <input
                            id="stSess"
                            type="text"
                            className="form-control"
                            value={settingsForm.sessionLabel}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, sessionLabel: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stHours">
                            অফিস সময়সূচি
                          </label>
                          <input
                            id="stHours"
                            type="text"
                            className="form-control"
                            value={settingsForm.officeHours}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, officeHours: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div>
                        <label className="form-label" htmlFor="stHeroTitle">
                          হোম হিরো মূল শিরোনাম
                        </label>
                        <input
                          id="stHeroTitle"
                          type="text"
                          className="form-control"
                          value={settingsForm.heroTitle}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroTitle: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="stHeroSub">
                          হোম হিরো বিবরণ
                        </label>
                        <textarea
                          id="stHeroSub"
                          rows={3}
                          className="form-control"
                          value={settingsForm.heroSubtitle}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })
                          }
                        />
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--line)]">
                        <div>
                          <label className="form-label" htmlFor="stSupLabel">
                            ফুটার সাপোর্ট লেবেল
                          </label>
                          <input
                            id="stSupLabel"
                            type="text"
                            className="form-control"
                            value={settingsForm.supportLabel}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, supportLabel: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stSupName">
                            সাপোর্ট কর্মকর্তার নাম
                          </label>
                          <input
                            id="stSupName"
                            type="text"
                            className="form-control"
                            value={settingsForm.supportName}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, supportName: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="form-label" htmlFor="stSupRole">
                            পদবি / ভূমিকা
                          </label>
                          <input
                            id="stSupRole"
                            type="text"
                            className="form-control"
                            value={settingsForm.supportRole}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, supportRole: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="form-label" htmlFor="stSupPhone">
                            হেল্পলাইন মোবাইল নম্বর
                          </label>
                          <input
                            id="stSupPhone"
                            type="text"
                            className="form-control"
                            value={settingsForm.supportPhone}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="btn-search py-2.5 text-sm"
                      >
                        {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'প্রতিষ্ঠানের সকল তথ্য সংরক্ষণ করুন'}
                      </button>
                    </section>
                  </div>

                  <AdminThemeControlSection
                    settingsForm={settingsForm}
                    savingSettings={savingSettings}
                    onChange={setSettingsForm}
                  />

                  <AdminPdfTemplatesSection
                    settingsForm={settingsForm}
                    savingSettings={savingSettings}
                    onChange={setSettingsForm}
                  />
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {/* Bulk Entry Modal */}
      {bulkModalKind && token && (
        <AdminBulkEntryModal
          key={`${bulkModalKind}-${bulkModalInitialMode}`}
          open
          kind={bulkModalKind}
          initialMode={bulkModalInitialMode}
          token={token}
          courses={courses}
          onClose={() => {
            setBulkModalKind(null);
            setBulkModalInitialMode('table');
          }}
          onSuccess={() => loadDashboard(token)}
        />
      )}

      {/* Edit Batch Modal */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEditedBatch(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  ব্যাচ সম্পাদনা ({editingBatch.batchCode})
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  ব্যাচের নাম, কোর্স, আসন, আবেদন ফি ও শিফট সংখ্যা আপনার প্রয়োজনমতো পরিবর্তন করুন
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditingBatch(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="ebTitle">
                  ব্যাচের নাম / সেশন <span className="req">*</span>
                </label>
                <input
                  id="ebTitle"
                  type="text"
                  required
                  className="form-control"
                  value={ebTitle}
                  onChange={(e) => setEbTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebCode">
                  ব্যাচ কোড <span className="req">*</span>
                </label>
                <input
                  id="ebCode"
                  type="text"
                  required
                  className="form-control"
                  value={ebCode}
                  onChange={(e) => setEbCode(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ebCourse">
                  প্রশিক্ষণ কোর্স / ট্রেড
                </label>
                <select
                  id="ebCourse"
                  className="form-select"
                  value={ebCourseId}
                  onChange={(e) => setEbCourseId(e.target.value)}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleBn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="ebStatus">
                  ব্যাচের অবস্থা
                </label>
                <select
                  id="ebStatus"
                  className="form-select"
                  value={ebStatus}
                  onChange={(e) => setEbStatus(e.target.value as BatchStatus)}
                >
                  <option value="ভর্তি খোলা">ভর্তি খোলা</option>
                  <option value="চলমান">চলমান</option>
                  <option value="ভর্তি বন্ধ">ভর্তি বন্ধ</option>
                  <option value="সমাপ্ত">সমাপ্ত</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ebLevel">
                  লেভেল
                </label>
                <input
                  id="ebLevel"
                  type="text"
                  className="form-control"
                  value={ebLevel}
                  onChange={(e) => setEbLevel(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebCycle">
                  সাইকেল নং
                </label>
                <input
                  id="ebCycle"
                  type="text"
                  className="form-control"
                  value={ebCycleNo}
                  onChange={(e) => setEbCycleNo(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebSeats">
                  আসন সংখ্যা <span className="req">*</span>
                </label>
                <input
                  id="ebSeats"
                  type="text"
                  inputMode="numeric"
                  required
                  className="form-control tabular-nums"
                  value={ebSeats}
                  onChange={(e) => setEbSeats(sanitizeDigitsInput(e.target.value, 4))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebFee">
                  আবেদন ফি (৳) <span className="req">*</span>
                </label>
                <input
                  id="ebFee"
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="ফ্রি হলে 0"
                  className="form-control tabular-nums"
                  value={ebFee}
                  onChange={(e) => setEbFee(sanitizeDigitsInput(e.target.value, 5))}
                />
              </div>
            </div>

            <ShiftCountEditor
              idPrefix="editBatchShift"
              shifts={ebShifts}
              onChange={setEbShifts}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ebStart">
                  আবেদন শুরু
                </label>
                <input
                  id="ebStart"
                  type="date"
                  required
                  className="form-control"
                  value={ebStart}
                  onChange={(e) => setEbStart(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebDead">
                  আবেদনের শেষ তারিখ <span className="req">*</span>
                </label>
                <input
                  id="ebDead"
                  type="date"
                  required
                  className="form-control"
                  value={ebDeadline}
                  onChange={(e) => setEbDeadline(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ebExDate">
                  পরীক্ষার তারিখ
                </label>
                <input
                  id="ebExDate"
                  type="text"
                  className="form-control"
                  value={ebExamDate}
                  onChange={(e) => setEbExamDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ebExTime">
                  পরীক্ষার সময়
                </label>
                <input
                  id="ebExTime"
                  type="text"
                  className="form-control"
                  value={ebExamTime}
                  onChange={(e) => setEbExamTime(e.target.value)}
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="form-label" htmlFor="ebVenue">
                  পরীক্ষার স্থান
                </label>
                <input
                  id="ebVenue"
                  type="text"
                  className="form-control"
                  value={ebExamVenue}
                  onChange={(e) => setEbExamVenue(e.target.value)}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={ebSyncApps}
                onChange={(e) => setEbSyncApps(e.target.checked)}
              />
              <span>এই ব্যাচের সকল আবেদনকারীর তথ্যে/প্রবেশপত্রে পরিবর্তনগুলো সিঙ্ক করুন</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="px-4 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingBatchEdit}
                className="px-5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                {savingBatchEdit ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Course / Trade Modal */}
      {editingCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEditedCourse(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="text-base font-extrabold text-[var(--ink)]">
                কোর্স / ট্রেড সম্পাদনা ({editingCourse.codePrefix})
              </h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditingCourse(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="ecTitleBn">
                  ট্রেডের নাম (বাংলা)
                </label>
                <input
                  id="ecTitleBn"
                  type="text"
                  required
                  className="form-control"
                  value={editingCourse.titleBn}
                  onChange={(e) => setEditingCourse({ ...editingCourse, titleBn: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecCode">
                  কোড প্রিফিক্স
                </label>
                <input
                  id="ecCode"
                  type="text"
                  required
                  maxLength={4}
                  className="form-control"
                  value={editingCourse.codePrefix}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, codePrefix: e.target.value.toUpperCase() })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ecTitleEn">
                  ট্রেডের নাম (ইংরেজি)
                </label>
                <input
                  id="ecTitleEn"
                  type="text"
                  className="form-control"
                  value={editingCourse.titleEn}
                  onChange={(e) => setEditingCourse({ ...editingCourse, titleEn: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecSession">
                  সেশন
                </label>
                <input
                  id="ecSession"
                  type="text"
                  className="form-control"
                  value={editingCourse.session}
                  onChange={(e) => setEditingCourse({ ...editingCourse, session: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ecDur">
                  মেয়াদ
                </label>
                <input
                  id="ecDur"
                  type="text"
                  className="form-control"
                  value={editingCourse.duration}
                  onChange={(e) => setEditingCourse({ ...editingCourse, duration: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecSeats">
                  আসন
                </label>
                <input
                  id="ecSeats"
                  type="number"
                  className="form-control"
                  value={editingCourse.seats}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, seats: Number(e.target.value) || 30 })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecMinAge">
                  সর্বনিম্ন বয়স
                </label>
                <input
                  id="ecMinAge"
                  type="number"
                  className="form-control"
                  value={editingCourse.minAge}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, minAge: Number(e.target.value) || 18 })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecMaxAge">
                  সর্বোচ্চ বয়স
                </label>
                <input
                  id="ecMaxAge"
                  type="number"
                  className="form-control"
                  value={editingCourse.maxAge}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, maxAge: Number(e.target.value) || 45 })
                  }
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ecFee">
                  আবেদন ফি (৳)
                </label>
                <input
                  id="ecFee"
                  type="text"
                  inputMode="numeric"
                  className="form-control tabular-nums"
                  placeholder="ফ্রি হলে 0"
                  value={editingCourse.admissionFee ?? 0}
                  onChange={(e) => {
                    const cleaned = sanitizeDigitsInput(e.target.value, 5);
                    setEditingCourse({
                      ...editingCourse,
                      admissionFee: cleaned === '' ? 0 : Number(cleaned),
                    });
                  }}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecVenue">
                  পরীক্ষার ভেন্যু / ল্যাব
                </label>
                <input
                  id="ecVenue"
                  type="text"
                  className="form-control"
                  value={editingCourse.examVenue || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, examVenue: e.target.value })}
                />
              </div>
            </div>

            <ShiftCountEditor
              idPrefix="editCourseShift"
              shifts={editingCourse.shifts || [...DEFAULT_FALLBACK_SHIFTS]}
              onChange={(nextShifts) => setEditingCourse({ ...editingCourse, shifts: nextShifts })}
            />

            <div>
              <label className="form-label" htmlFor="ecDesc">
                বিস্তারিত বিবরণ
              </label>
              <textarea
                id="ecDesc"
                rows={2}
                className="form-control"
                value={editingCourse.description || ''}
                onChange={(e) =>
                  setEditingCourse({ ...editingCourse, description: e.target.value })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="ecCat">কোর্স ক্যাটাগরি</label>
                <input
                  id="ecCat"
                  type="text"
                  className="form-control"
                  placeholder="যেমন: কারিগরি / আইটি"
                  value={editingCourse.category || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, category: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ecSched">ক্লাস শিডিউল</label>
                <input
                  id="ecSched"
                  type="text"
                  className="form-control"
                  placeholder="যেমন: রবি–বৃহস্পতি, সকাল ৯টা–১টা"
                  value={editingCourse.schedule || ''}
                  onChange={(e) => setEditingCourse({ ...editingCourse, schedule: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="ecElig">ভর্তির যোগ্যতা (Eligibility)</label>
              <input
                id="ecElig"
                type="text"
                className="form-control"
                placeholder="যেমন: ন্যূনতম এসএসসি / অষ্টম শ্রেণি পাস"
                value={editingCourse.eligibility || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, eligibility: e.target.value })}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="ecSyl">কোর্স সিলেবাস (Syllabus)</label>
              <textarea
                id="ecSyl"
                rows={3}
                className="form-control"
                placeholder="মডিউল ও প্রশিক্ষণ বিষয়সমূহ লিখুন..."
                value={editingCourse.syllabus || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, syllabus: e.target.value })}
              />
            </div>

            <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2">
              <label className="form-label mb-1" htmlFor="ecImgUrl">
                ট্রেড থাম্বনেইল ছবি
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="ecImgUrl"
                  type="text"
                  className="form-control flex-1 min-w-40"
                  value={editingCourse.imageUrl || ''}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, imageUrl: e.target.value })
                  }
                />
                <label className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap">
                  আপলোড
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleImageUpload(e.target.files?.[0] || null, (dataUrl) =>
                        setEditingCourse({ ...editingCourse, imageUrl: dataUrl })
                      )
                    }
                  />
                </label>
              </div>
              {editingCourse.imageUrl && (
                <img
                  src={editingCourse.imageUrl}
                  alt={editingCourse.titleBn}
                  className="w-24 h-16 rounded-lg object-cover border border-[var(--line)]"
                />
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={editingCourse.active}
                onChange={(e) => setEditingCourse({ ...editingCourse, active: e.target.checked })}
              />
              <span>কোর্সটি পাবলিক পোর্টাল ও ভর্তি ফর্মে সক্রিয় রাখুন</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Job Circular Modal */}
      {editingJob && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEditedJob(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="text-base font-extrabold text-[var(--ink)]">জব সার্কুলার সম্পাদনা</h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditingJob(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div>
              <label className="form-label" htmlFor="ejTitle">
                পদের নাম
              </label>
              <input
                id="ejTitle"
                type="text"
                required
                className="form-control"
                value={editingJob.title}
                onChange={(e) => setEditingJob({ ...editingJob, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ejComp">
                  প্রতিষ্ঠান
                </label>
                <input
                  id="ejComp"
                  type="text"
                  required
                  className="form-control"
                  value={editingJob.company}
                  onChange={(e) => setEditingJob({ ...editingJob, company: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ejLoc">
                  কর্মস্থল
                </label>
                <input
                  id="ejLoc"
                  type="text"
                  required
                  className="form-control"
                  value={editingJob.location}
                  onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ejSal">
                  বেতন
                </label>
                <input
                  id="ejSal"
                  type="text"
                  className="form-control"
                  value={editingJob.salary}
                  onChange={(e) => setEditingJob({ ...editingJob, salary: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ejVac">
                  পদ সংখ্যা
                </label>
                <input
                  id="ejVac"
                  type="number"
                  className="form-control"
                  value={editingJob.vacancies}
                  onChange={(e) =>
                    setEditingJob({ ...editingJob, vacancies: Number(e.target.value) || 1 })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ejDead">
                  শেষ তারিখ
                </label>
                <input
                  id="ejDead"
                  type="text"
                  className="form-control"
                  value={editingJob.deadline}
                  onChange={(e) => setEditingJob({ ...editingJob, deadline: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ejCat">
                  ক্যাটাগরি
                </label>
                <select
                  id="ejCat"
                  className="form-select"
                  value={editingJob.category}
                  onChange={(e) => setEditingJob({ ...editingJob, category: e.target.value })}
                >
                  <option value="শিক্ষক ও প্রশিক্ষক নিয়োগ">শিক্ষক ও প্রশিক্ষক নিয়োগ</option>
                  <option value="ড্রাইভিং ও অটোমোবাইল">ড্রাইভিং ও অটোমোবাইল</option>
                  <option value="ইলেকট্রিক্যাল">ইলেকট্রিক্যাল</option>
                  <option value="ওয়েল্ডিং ও মেকানিক্যাল">ওয়েল্ডিং ও মেকানিক্যাল</option>
                  <option value="বিদেশ / ওভারসিজ">বিদেশ / ওভারসিজ</option>
                  <option value="অন্যান্য">অন্যান্য</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="ejMemo">
                  স্মারক নং (ঐচ্ছিক)
                </label>
                <input
                  id="ejMemo"
                  type="text"
                  className="form-control tabular-nums"
                  value={editingJob.memoNo || ''}
                  onChange={(e) => setEditingJob({ ...editingJob, memoNo: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="form-label" htmlFor="ejQual">
                শিক্ষাগত ও দক্ষতা যোগ্যতা
              </label>
              <input
                id="ejQual"
                type="text"
                className="form-control"
                value={editingJob.qualification || ''}
                onChange={(e) => setEditingJob({ ...editingJob, qualification: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="ejDesc">
                বিস্তারিত বিবরণ
              </label>
              <textarea
                id="ejDesc"
                rows={3}
                className="form-control"
                value={editingJob.description}
                onChange={(e) => setEditingJob({ ...editingJob, description: e.target.value })}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={editingJob.active}
                onChange={(e) => setEditingJob({ ...editingJob, active: e.target.checked })}
              />
              <span>সার্কুলারটি পাবলিক জব পোর্টালে প্রকাশিত রাখুন</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Applicant Detail & Verification Modal */}
      {detailApp && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3">
              <div className="flex items-center gap-3">
                <img
                  src={detailApp.photoData || PLACEHOLDER_PHOTO}
                  alt={detailApp.nameBn}
                  className="w-14 h-16 rounded-lg object-cover border border-[var(--line)]"
                />
                <div>
                  <h3 className="text-lg font-extrabold text-[var(--ink)]">{detailApp.nameBn}</h3>
                  <p className="text-xs font-bold text-[var(--green-700)]">
                    {detailApp.ref} · {detailApp.nameEn}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setDetailApp(null)}
                className="w-9 h-9 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs bg-[var(--paper)] p-4 rounded-xl border border-[var(--line)]">
              <div>
                <span className="text-[var(--muted)]">পিতার নাম:</span>{' '}
                <strong>{detailApp.fnameBn}</strong> ({detailApp.fProf})
              </div>
              <div>
                <span className="text-[var(--muted)]">মাতার নাম:</span>{' '}
                <strong>{detailApp.mnameBn}</strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">NID ও জন্ম তারিখ:</span>{' '}
                <strong className="tabular-nums">
                  {detailApp.nid} · {detailApp.dob}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">মোবাইল ও অভিভাবক:</span>{' '}
                <strong className="tabular-nums">
                  {detailApp.mobile} · {detailApp.gMobile}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">ই-মেইল ও ধর্ম / জাতীয়তা:</span>{' '}
                <strong>
                  {detailApp.email || '—'} · {detailApp.religion || '—'} ·{' '}
                  {detailApp.nationality || 'বাংলাদেশি'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">বর্তমান ঠিকানা (বাংলা):</span>{' '}
                <strong>
                  {[
                    detailApp.area,
                    detailApp.postOffice,
                    detailApp.upazila,
                    detailApp.district,
                    detailApp.division,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </strong>
              </div>
              {(detailApp.presentVillageEn || detailApp.presentDistrictEn) && (
                <div>
                  <span className="text-[var(--muted)]">বর্তমান ঠিকানা (ইংরেজি):</span>{' '}
                  <strong>
                    {[
                      detailApp.presentVillageEn,
                      detailApp.presentPostEn,
                      detailApp.presentUpazilaEn,
                      detailApp.presentDistrictEn,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                </div>
              )}
              {(detailApp.permanentVillageBn || detailApp.permanentDistrictBn) && (
                <div>
                  <span className="text-[var(--muted)]">স্থায়ী ঠিকানা (বাংলা):</span>{' '}
                  <strong>
                    {[
                      detailApp.permanentVillageBn,
                      detailApp.permanentPostBn,
                      detailApp.permanentUpazilaBn,
                      detailApp.permanentDistrictBn,
                      detailApp.permanentDivisionBn,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                </div>
              )}
              {(detailApp.permanentVillageEn || detailApp.permanentDistrictEn) && (
                <div>
                  <span className="text-[var(--muted)]">স্থায়ী ঠিকানা (ইংরেজি):</span>{' '}
                  <strong>
                    {[
                      detailApp.permanentVillageEn,
                      detailApp.permanentPostEn,
                      detailApp.permanentUpazilaEn,
                      detailApp.permanentDistrictEn,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                </div>
              )}
              <div>
                <span className="text-[var(--muted)]">শিক্ষাগত যোগ্যতা:</span>{' '}
                <strong>
                  {detailApp.edu} ({detailApp.inst})
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">পাসপোর্ট / BRTA:</span>{' '}
                <strong>
                  পাসপোর্ট: {detailApp.hasPassport} {detailApp.passportNo} · BRTA: {detailApp.brtaLicense}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">পূর্ব প্রশিক্ষণ:</span>{' '}
                <strong>{detailApp.prevTraining}</strong>
              </div>
              {(detailApp.jobReady || detailApp.skillsSummary || detailApp.preferredWorkArea) && (
                <div className="sm:col-span-2 pt-2 border-t border-[var(--line)]">
                  <span className="text-[var(--muted)]">ক্যারিয়ার প্রোফাইল:</span>{' '}
                  <strong>
                    {detailApp.jobReady ? 'চাকরির জন্য প্রস্তুত' : 'সাধারণ'}
                    {detailApp.preferredWorkArea ? ` · কর্মক্ষেত্র: ${detailApp.preferredWorkArea}` : ''}
                    {detailApp.skillsSummary ? ` · দক্ষতা: ${detailApp.skillsSummary}` : ''}
                  </strong>
                </div>
              )}
              {(detailApp.signatureData || detailApp.guardianSignatureData) && (
                <div className="sm:col-span-2 pt-2 border-t border-[var(--line)] flex flex-wrap gap-4">
                  {detailApp.signatureData && (
                    <div>
                      <span className="text-[var(--muted)] block mb-1">প্রার্থীর সংযুক্ত স্বাক্ষর:</span>
                      <img
                        src={detailApp.signatureData}
                        alt="প্রার্থীর স্বাক্ষর"
                        className="h-10 bg-white border border-[var(--line)] rounded px-2 py-1 object-contain"
                      />
                    </div>
                  )}
                  {detailApp.guardianSignatureData && (
                    <div>
                      <span className="text-[var(--muted)] block mb-1">অভিভাবকের সংযুক্ত স্বাক্ষর:</span>
                      <img
                        src={detailApp.guardianSignatureData}
                        alt="অভিভাবকের স্বাক্ষর"
                        className="h-10 bg-white border border-[var(--line)] rounded px-2 py-1 object-contain"
                      />
                    </div>
                  )}
                </div>
              )}
              {(detailApp.nidDocData || detailApp.certDocData) && (
                <div className="sm:col-span-2 pt-2 border-t border-[var(--line)] flex flex-wrap items-center gap-2">
                  <span className="text-[var(--muted)]">আপলোডকৃত কাগজপত্র:</span>
                  {detailApp.nidDocData && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrlFile(
                          detailApp.nidDocData!,
                          detailApp.nidDocName || `${detailApp.ref}_NID`
                        )
                      }
                      className="px-3 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer inline-flex items-center gap-1"
                    >
                      <i className="bi bi-download" aria-hidden="true"></i>
                      NID ডাউনলোড ({detailApp.nidDocName || 'NID'})
                    </button>
                  )}
                  {detailApp.certDocData && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrlFile(
                          detailApp.certDocData!,
                          detailApp.certDocName || `${detailApp.ref}_Certificate`
                        )
                      }
                      className="px-3 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer inline-flex items-center gap-1"
                    >
                      <i className="bi bi-download" aria-hidden="true"></i>
                      সনদ ডাউনলোড ({detailApp.certDocName || 'Certificate'})
                    </button>
                  )}
                </div>
              )}
              <div className="sm:col-span-2 pt-2 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="text-[var(--muted)]">ফি ও পেমেন্ট অবস্থা:</span>{' '}
                  {detailApp.paymentStatus === 'পরিশোধিত' ? (
                    <strong className="text-[var(--ok)] tabular-nums">
                      পরিশোধিত · ৳{detailApp.paymentAmount || 500} ({detailApp.paymentMethod || 'Gateway'}) · TrxID: {detailApp.paymentTrxId}
                    </strong>
                  ) : (
                    <strong className="text-[var(--warn)]">অপরিশোধিত</strong>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detailApp.paymentStatus !== 'পরিশোধিত' && (
                    <button
                      type="button"
                      disabled={confirmingAppPay}
                      onClick={() => void handleConfirmCounterPaymentFromModal(detailApp)}
                      className="px-3 py-1 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                    >
                      {confirmingAppPay ? 'নিশ্চিত হচ্ছে...' : 'অফিস কাউন্টার পেমেন্ট ও SMS কনফার্ম'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDetailApp(null);
                      setSection('sms_payments');
                    }}
                    className="px-3 py-1 rounded-lg border border-[var(--line)] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    SMS ও পেমেন্ট লগ দেখুন
                  </button>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="editAppStatus">
                  ভর্তি বাছাই অবস্থা
                </label>
                <select
                  id="editAppStatus"
                  className="form-select"
                  value={editAppStatus}
                  onChange={(e) => setEditAppStatus(e.target.value)}
                >
                  <option value="অপেক্ষমাণ">অপেক্ষমাণ</option>
                  <option value="নির্বাচিত">নির্বাচিত (প্রবেশপত্র সক্রিয় হবে)</option>
                  <option value="বাতিল">বাতিল</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="editTraineeStatus">
                  প্রশিক্ষণ ও প্লেসমেন্ট অবস্থা
                </label>
                <select
                  id="editTraineeStatus"
                  className="form-select"
                  value={editTraineeStatus}
                  onChange={(e) => setEditTraineeStatus(e.target.value)}
                >
                  <option value="প্রক্রিয়াধীন">প্রক্রিয়াধীন</option>
                  <option value="প্রশিক্ষণরত">প্রশিক্ষণরত</option>
                  <option value="উত্তীর্ণ ও সনদপ্রাপ্ত">উত্তীর্ণ ও সনদপ্রাপ্ত</option>
                  <option value="চাকরিতে নিযুক্ত">চাকরিতে নিযুক্ত</option>
                </select>
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="editBatchAssign">
                নিবন্ধিত ভর্তি ব্যাচ নির্বাচন করুন (স্বয়ংক্রিয় পূরণ)
              </label>
              <select
                id="editBatchAssign"
                className="form-select"
                value={editBatchId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEditBatchId(id);
                  const found = batches.find((b) => b.id === id);
                  if (found) {
                    setEditBatch(found.title);
                    setEditLevel(found.level);
                    setEditCycleNo(found.cycleNo);
                    setEditExamDate(found.examDate);
                    setEditExamTime(found.examTime);
                  }
                }}
              >
                <option value="">নির্বাচন করুন / ম্যানুয়াল</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.batchCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="form-label" htmlFor="editBatch">
                  ব্যাচ নং
                </label>
                <input
                  id="editBatch"
                  type="text"
                  className="form-control"
                  value={editBatch}
                  onChange={(e) => setEditBatch(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="editLevel">
                  লেভেল
                </label>
                <input
                  id="editLevel"
                  type="text"
                  placeholder="NTVQF Level-1"
                  className="form-control"
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="editCycleNo">
                  সাইকেল নং
                </label>
                <input
                  id="editCycleNo"
                  type="text"
                  placeholder="Cycle-04"
                  className="form-control"
                  value={editCycleNo}
                  onChange={(e) => setEditCycleNo(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="editExamDate">
                  পরীক্ষার তারিখ
                </label>
                <input
                  id="editExamDate"
                  type="text"
                  placeholder="To Be Announced"
                  className="form-control"
                  value={editExamDate}
                  onChange={(e) => setEditExamDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="editExamTime">
                  পরীক্ষার সময়
                </label>
                <input
                  id="editExamTime"
                  type="text"
                  placeholder="10:00 AM"
                  className="form-control"
                  value={editExamTime}
                  onChange={(e) => setEditExamTime(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="editPlacedCompany">
                  কর্মসংস্থান প্রতিষ্ঠান
                </label>
                <input
                  id="editPlacedCompany"
                  type="text"
                  className="form-control"
                  placeholder="প্রতিষ্ঠানের নাম"
                  value={editPlacedCompany}
                  onChange={(e) => setEditPlacedCompany(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
              {canAction('delete_records') ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteApp(detailApp.ref)}
                  className="px-4 py-2.5 rounded-xl border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                >
                  আবেদন মুছুন
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-[var(--muted)]">
                  মুছে ফেলার অনুমতি সীমাবদ্ধ
                </span>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDetailApp(null)}
                  className="px-4 py-2.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="button"
                  disabled={savingApp}
                  onClick={() => void handleSaveApplication()}
                  className="px-5 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                >
                  {savingApp ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Job Application Verification, Interview & Full PDF Modal */}
      {detailJobApp && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="no-print flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-bold text-[var(--green-700)]">
                  পদের নাম: {detailJobApp.jobTitle} ({detailJobApp.company})
                </p>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">
                  {detailJobApp.applicantName}
                  {detailJobApp.applicantNameBn ? ` · ${detailJobApp.applicantNameBn}` : ''}
                </h3>
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  আবেদন আইডি: {detailJobApp.id} · তারিখ: {detailJobApp.appliedAt} · ডকুমেন্ট:{' '}
                  {detailJobApp.documents?.length || 0}টি
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex bg-[#eef1ec] p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setDetailJobTab('manage')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
                      detailJobTab === 'manage'
                        ? 'bg-white text-[var(--green-900)] shadow-sm'
                        : 'bg-transparent text-[var(--muted)]'
                    }`}
                  >
                    যাচাই ও সাক্ষাৎকার
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailJobTab('document')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
                      detailJobTab === 'document'
                        ? 'bg-white text-[var(--green-900)] shadow-sm'
                        : 'bg-transparent text-[var(--muted)]'
                    }`}
                  >
                    অফিশিয়াল আবেদনপত্র ও PDF
                  </button>
                </div>

                <button
                  type="button"
                  aria-label="বন্ধ করুন"
                  onClick={() => setDetailJobApp(null)}
                  className="w-9 h-9 rounded-lg border border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer bg-white"
                >
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            {detailJobTab === 'document' ? (
              <JobApplicationDocumentView
                application={detailJobApp}
                titlePrefix="Official Review Copy"
              />
            ) : (
              <div className="space-y-4">
                {/* Admin Review & Interview Scheduler Box */}
                <div className="bg-[var(--green-50)] border border-[#c5dfd2] rounded-xl p-4 space-y-3">
                  <p className="text-xs font-extrabold text-[var(--green-900)]">
                    প্রশাসনিক অবস্থা, সাক্ষাৎকারের সময়সূচি ও মন্তব্য নির্ধারণ
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="form-label" htmlFor="ejAppStatus">
                        আবেদন অবস্থা
                      </label>
                      <select
                        id="ejAppStatus"
                        className="form-select"
                        value={editJobAppStatus}
                        onChange={(e) =>
                          setEditJobAppStatus(e.target.value as JobApplication['status'])
                        }
                      >
                        <option value="আবেদন গৃহীত">আবেদন গৃহীত</option>
                        <option value="শর্টলিস্টেড">শর্টলিস্টেড</option>
                        <option value="সাক্ষাৎকার">সাক্ষাৎকার</option>
                        <option value="নিয়োগপ্রাপ্ত">নিয়োগপ্রাপ্ত</option>
                        <option value="বাতিল">বাতিল</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label" htmlFor="ejIntDate">
                        সাক্ষাৎকারের তারিখ
                      </label>
                      <input
                        id="ejIntDate"
                        type="date"
                        className="form-control"
                        value={editInterviewDate}
                        onChange={(e) => setEditInterviewDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" htmlFor="ejIntTime">
                        সময়
                      </label>
                      <input
                        id="ejIntTime"
                        type="text"
                        placeholder="10:00 AM"
                        className="form-control"
                        value={editInterviewTime}
                        onChange={(e) => setEditInterviewTime(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" htmlFor="ejIntVenue">
                        স্থান / রুম
                      </label>
                      <input
                        id="ejIntVenue"
                        type="text"
                        className="form-control"
                        value={editInterviewVenue}
                        onChange={(e) => setEditInterviewVenue(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label" htmlFor="ejRemarks">
                      আবেদনকারীর জন্য মন্তব্য / নির্দেশনা (ট্র্যাকিং পেজে প্রদর্শিত হবে)
                    </label>
                    <input
                      id="ejRemarks"
                      type="text"
                      placeholder="যেমন: মূল সনদপত্র ও NID সঙ্গে আনবেন"
                      className="form-control"
                      value={editAdminRemarks}
                      onChange={(e) => setEditAdminRemarks(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {canAction('delete_records') ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteJobApp(detailJobApp.id)}
                        className="px-3.5 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                      >
                        আবেদন মুছুন
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      disabled={savingJobApp}
                      onClick={() => void handleSaveJobAppDetail()}
                      className="px-5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                    >
                      {savingJobApp ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য ও শিডিউল সংরক্ষণ করুন'}
                    </button>
                  </div>
                </div>

                {/* Applicant Summary Grid */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs bg-[#fafbf9] border border-[var(--line)] rounded-xl p-4">
                  <div>
                    <span className="text-[var(--muted)] block">Father&apos;s Name</span>
                    <strong>{detailJobApp.fatherName || '—'}</strong>
                    {detailJobApp.fatherNameBn && (
                      <span className="block text-[var(--muted)]">{detailJobApp.fatherNameBn}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block">Mother&apos;s Name</span>
                    <strong>{detailJobApp.motherName || '—'}</strong>
                    {detailJobApp.motherNameBn && (
                      <span className="block text-[var(--muted)]">{detailJobApp.motherNameBn}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block">DOB / Gender / Religion</span>
                    <strong className="tabular-nums">
                      {detailJobApp.dob || '—'} · {detailJobApp.gender || '—'} ·{' '}
                      {detailJobApp.religion || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block">Mobile / Email</span>
                    <strong className="tabular-nums">
                      {detailJobApp.mobile} {detailJobApp.email ? `· ${detailJobApp.email}` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block">NID / Birth Reg</span>
                    <strong className="tabular-nums">
                      {detailJobApp.nidNumber || detailJobApp.birthRegNumber || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block">Quota / Dept. Status / IT</span>
                    <strong>
                      {detailJobApp.quota || '—'} · {detailJobApp.departmentalStatus || '—'} · IT:{' '}
                      {detailJobApp.itProficiency || '—'}
                    </strong>
                  </div>
                </div>

                {/* Attached Documents Quick Access */}
                <div className="border border-[var(--line)] rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-[var(--green-900)]">
                      সংযুক্ত ডকুমেন্ট ও ছবি ({detailJobApp.documents?.length || 0}টি ফাইল)
                    </p>
                    <button
                      type="button"
                      onClick={() => setDetailJobTab('document')}
                      className="text-xs font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
                    >
                      পূর্ণাঙ্গ ফর্ম ও ফাইল প্রিভিউ খুলুন →
                    </button>
                  </div>
                  {detailJobApp.documents && detailJobApp.documents.length > 0 ? (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {detailJobApp.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--line)] bg-[#fafbf9]"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--ink)] truncate">{doc.label}</p>
                            <p className="text-[11px] text-[var(--muted)] truncate">{doc.fileName}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => downloadDataUrlFile(doc.dataUrl, doc.fileName)}
                            className="px-2.5 py-1 rounded border border-[var(--line)] bg-white font-bold text-[var(--green-900)] cursor-pointer shrink-0"
                          >
                            <i className="bi bi-download" aria-hidden="true"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[var(--muted)]">কোনো ডকুমেন্ট সংযুক্ত করা হয়নি।</p>
                  )}
                </div>
              </div>
            )}

            <div className="no-print flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
              <p className="text-xs text-[var(--muted)]">
                ট্রেড: <strong>{detailJobApp.trade}</strong> · অভিজ্ঞতা:{' '}
                <strong>{detailJobApp.experience}</strong>
              </p>
              <button
                type="button"
                onClick={() => setDetailJobApp(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
