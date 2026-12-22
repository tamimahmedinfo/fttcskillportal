import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import * as webpush from 'web-push';
import {
  buildPushNotificationPayload,
  getMailDestinationUrlForUserKind,
  sanitizePushPrefs,
  sanitizePushSubscriptionPayload,
  type StoredPushSubscription,
} from './src/data/webPush.ts';
import {
  computeReceiptTotals,
  generateReceiptSerial,
  sanitizeCustomReceiptInput,
} from './src/data/moneyReceipt.ts';
import {
  generatePaymentIntentRef,
  isMfsProvider,
  matchPaymentWithStatement,
  normalizeBdMobile,
  normalizeTrxId,
  parseMfsSmsText,
  validateTrxIdFormat,
  type MfsProvider,
} from './src/data/mfsPayment.ts';
import { DEFAULT_SITE_SETTINGS } from './src/data/defaultSettings.ts';
import { isValidPdfTemplateId } from './src/data/pdfTemplates.ts';
import {
  ALL_ADMIN_ROLES,
  canRoleAccessSection,
  canRolePerformAction,
  cloneDefaultRolePermissions,
  getRoleLabelBn,
  sanitizeRolePermissionsMatrix,
  type AdminActionPermission,
  type AdminSectionId,
  type RolePermissionsMatrix,
} from './src/data/rbac.ts';
import {
  doesRecordMatchTrainerScope,
  normalizeAssignedCourseIds,
  sanitizeFacultyRichProfilePatch,
  toPublicFacultyMember,
} from './src/data/trainerScope.ts';
import {
  MAX_MAIL_BODY_LEN,
  MAX_MAIL_SUBJECT_LEN,
  MAX_STUDENT_RECIPIENTS,
  buildInternalAddress,
  canSenderUseBroadcast,
  computeMailFolderCounts,
  filterAndSortMailbox,
  getParticipantMailState,
  isUserInMailMessage,
  isValidMailFolder,
  makeDefaultRecipientState,
  normalizeMailLabel,
  sanitizeMailAttachments,
} from './src/data/internalMail.ts';
import type {
  ActivityLogRecord,
  AdminRoleType,
  AdminSessionInfo,
  AdmissionBatch,
  AdmissionExamResultRecord,
  AdmissionExamResultStatus,
  AdmissionNoticeInstruction,
  AdmissionNoticeSheet,
  AlumniRecord,
  ApplicationRecord,
  ApplyPayload,
  AttendanceSessionEntry,
  AttendanceSessionRecord,
  BatchStatus,
  CertificateRecord,
  CertificateStatus,
  ClassRoutineItem,
  CourseItem,
  DuplicateCertRequest,
  EmailLogRecord,
  EmployerJobRequest,
  EventCalendarItem,
  ExamScheduleItem,
  ExpenseRecord,
  FacultyMember,
  FacultyStatus,
  JobAddressInfo,
  JobApplication,
  JobCircularPosition,
  JobCircularRecord,
  JobDocumentAttachment,
  JobDocumentCategory,
  JobEducationInfo,
  JobExperienceItem,
  JobPortalStats,
  JobPosting,
  MfsMerchantWalletConfig,
  MfsPaymentIntentRecord,
  MfsStatementRecord,
  MoneyReceiptRecord,
  NoticeItem,
  NoticeTargetType,
  PaymentChannelCategory,
  PaymentMethod,
  PaymentReconciliationStatus,
  PaymentRecord,
  PaymentStatus,
  PortalStats,
  PublicFacultyMember,
  PublicTraineeRecord,
  ResultGrade,
  ScholarshipWaiverRecord,
  SecuritySettingsState,
  SiteSettings,
  SmsAutomationConfig,
  StaffAccountSummary,
  StaffAttendanceRecord,
  StaffSalaryRecord,
  StudentAttendanceSummary,
  StudentDueSummary,
  StudentFeedbackItem,
  SmsDeliveryStatus,
  SmsEventType,
  SmsNotificationRecord,
  StudentMarkRecord,
  StudentProfile,
  SupportPresetQa,
  SupportTicket,
  TicketPriority,
  TicketStatus,
  TrainerDashboardResponse,
  TrainerSessionInfo,
  InternalMailDirectoryEntry,
  InternalMailMessage,
  MailLabel,
  MailParticipant,
  MailRecipientState,
  MailUserKind,
} from './src/types.ts';

const UPSTREAM_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzdFnlBm19abxYR3Mpbceg8u28LIqZYSOkH7J6OvlSAy51AogjBu6kLCa4FXhQ5JmGn/exec';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const APPS_FILE = path.join(DATA_DIR, 'applications.json');
const COURSES_FILE = path.join(DATA_DIR, 'courses.json');
const BATCHES_FILE = path.join(DATA_DIR, 'batches.json');
const ATTENDANCE_FILE = path.join(DATA_DIR, 'attendance.json');
const NOTICES_FILE = path.join(DATA_DIR, 'notices.json');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
const JOB_CIRCULARS_FILE = path.join(DATA_DIR, 'job_circulars.json');
const JOB_APPS_FILE = path.join(DATA_DIR, 'job_applications.json');
const EMPLOYER_REQ_FILE = path.join(DATA_DIR, 'employer_requests.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const STUDENT_PROFILES_FILE = path.join(DATA_DIR, 'student_profiles.json');
const CERTIFICATES_FILE = path.join(DATA_DIR, 'certificates.json');
const FACULTY_FILE = path.join(DATA_DIR, 'faculty.json');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const SUPPORT_PRESET_QA_FILE = path.join(DATA_DIR, 'support_preset_qa.json');
const MARKS_FILE = path.join(DATA_DIR, 'marks.json');
const ADMISSION_RESULTS_FILE = path.join(DATA_DIR, 'admission_results.json');
const ADMISSION_NOTICES_FILE = path.join(DATA_DIR, 'admission_notices.json');
const SMS_LOGS_FILE = path.join(DATA_DIR, 'sms_logs.json');
const PAYMENTS_FILE = path.join(DATA_DIR, 'payments.json');
const SMS_CONFIG_FILE = path.join(DATA_DIR, 'sms_config.json');
const ROUTINES_FILE = path.join(DATA_DIR, 'routines.json');
const EXAMS_FILE = path.join(DATA_DIR, 'exams.json');
const SCHOLARSHIPS_FILE = path.join(DATA_DIR, 'scholarships.json');
const CERT_REQUESTS_FILE = path.join(DATA_DIR, 'cert_requests.json');
const STAFF_ATTENDANCE_FILE = path.join(DATA_DIR, 'staff_attendance.json');
const STAFF_SALARIES_FILE = path.join(DATA_DIR, 'staff_salaries.json');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');
const ACTIVITY_LOGS_FILE = path.join(DATA_DIR, 'activity_logs.json');
const STAFF_ACCOUNTS_FILE = path.join(DATA_DIR, 'staff_accounts.json');
const ROLE_PERMISSIONS_FILE = path.join(DATA_DIR, 'role_permissions.json');
const SECURITY_SETTINGS_FILE = path.join(DATA_DIR, 'security_settings.json');
const EVENTS_FILE = path.join(DATA_DIR, 'events.json');
const EMAIL_LOGS_FILE = path.join(DATA_DIR, 'email_logs.json');
const ALUMNI_FILE = path.join(DATA_DIR, 'alumni.json');
const INTERNAL_MAIL_FILE = path.join(DATA_DIR, 'internal_mail.json');
const VAPID_KEYS_FILE = path.join(DATA_DIR, 'vapid_keys.json');
const PUSH_SUBS_FILE = path.join(DATA_DIR, 'push_subscriptions.json');
const MONEY_RECEIPTS_FILE = path.join(DATA_DIR, 'money_receipts.json');
const EXPENSES_FILE = path.join(DATA_DIR, 'expenses.json');
const MFS_INTENTS_FILE = path.join(DATA_DIR, 'mfs_intents.json');
const MFS_STATEMENTS_FILE = path.join(DATA_DIR, 'mfs_statements.json');
const MFS_CONFIG_FILE = path.join(DATA_DIR, 'mfs_merchant_config.json');

interface StoredStaffAccount extends StaffAccountSummary {
  salt: string;
  hash: string;
}

interface StoredSecuritySettings {
  twoFactorEnabled: boolean;
  twoFactorSalt?: string;
  twoFactorHash?: string;
  sessionTimeoutHours: number;
}

function getSeedRoutines(): ClassRoutineItem[] {
  return [
    {
      id: 'rt-1',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'ব্যাচ-০১ (সকাল)',
      shift: 'সকাল',
      dayOfWeek: 'রবিবার',
      startTime: '09:00',
      endTime: '11:00',
      subject: 'ইঞ্জিন মেকানিক্স ও নিরাপত্তা বিধি',
      room: 'ওয়ার্কশপ-১',
      instructorName: 'প্রশিক্ষক (অটোমোবাইল)',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'rt-2',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'ব্যাচ-০১ (সকাল)',
      shift: 'সকাল',
      dayOfWeek: 'মঙ্গলবার',
      startTime: '09:00',
      endTime: '12:00',
      subject: 'ব্যবহারিক ড্রাইভিং প্রশিক্ষণ',
      room: 'ড্রাইভিং ট্র্যাক',
      instructorName: 'প্রশিক্ষক (ড্রাইভিং)',
      createdAt: new Date().toISOString(),
    },
  ];
}

function getSeedExams(): ExamScheduleItem[] {
  return [
    {
      id: 'ex-1',
      title: 'মধ্যবর্তী মূল্যায়ন পরীক্ষা',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'সকল ব্যাচ',
      examType: 'লিখিত',
      examDate: getTodayDateISO(),
      startTime: '10:00',
      endTime: '11:30',
      room: 'হলরুম-১০১',
      totalMarks: 50,
      passMarks: 25,
      published: true,
      createdAt: new Date().toISOString(),
    },
  ];
}

function getSeedScholarships(): ScholarshipWaiverRecord[] { return []; }
function getSeedCertRequests(): DuplicateCertRequest[] { return []; }
function getSeedStaffAttendance(): StaffAttendanceRecord[] { return []; }
function getSeedStaffSalaries(): StaffSalaryRecord[] { return []; }
function getSeedFeedback(): StudentFeedbackItem[] { return []; }
function getSeedActivityLogs(): ActivityLogRecord[] { return []; }
function getSeedStaffAccounts(): StoredStaffAccount[] { return []; }
function getSeedRolePermissions(): RolePermissionsMatrix {
  return cloneDefaultRolePermissions();
}
function getRolePermissionsMatrix(): RolePermissionsMatrix {
  return sanitizeRolePermissionsMatrix(readJsonStore(ROLE_PERMISSIONS_FILE, getSeedRolePermissions));
}
function getSeedSecuritySettings(): StoredSecuritySettings {
  return { twoFactorEnabled: false, sessionTimeoutHours: 24 };
}
function getSeedEvents(): EventCalendarItem[] {
  return [
    {
      id: 'evt-seed-1',
      title: 'নতুন ব্যাচের ভর্তি ওরিয়েন্টেশন ও ক্লাস শুরু',
      eventDate: '2027-01-05',
      eventTime: 'সকাল ১০:০০',
      category: 'ভর্তি',
      location: 'একাডেমিক অডিটোরিয়াম, ফেঞ্চুগঞ্জ টিটিসি',
      description: 'সকল নির্বাচিত প্রশিক্ষণার্থীকে প্রয়োজনীয় কাগজপত্রসহ উপস্থিত থাকার অনুরোধ করা হলো।',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'evt-seed-2',
      title: 'সাপ্তাহিক নিরাপত্তা ও বাস্তব ড্রাইভিং কর্মশালা',
      eventDate: '2027-01-12',
      eventTime: 'দুপুর ০২:৩০',
      category: 'কর্মশালা',
      location: 'ড্রাইভিং প্র্যাকটিস গ্রাউন্ড',
      description: 'সড়ক নিরাপত্তা বিধি ও ট্রাফিক সাইন বিষয়ে বিশেষ প্রশিক্ষণ সেশন।',
      createdAt: new Date().toISOString(),
    },
  ];
}
function getSeedEmailLogs(): EmailLogRecord[] { return []; }
function getSeedAlumni(): AlumniRecord[] { return []; }

function appendEmailLog(params: {
  toEmail: string;
  recipientName: string;
  recipientRef?: string;
  subject: string;
  body: string;
  eventType: EmailLogRecord['eventType'];
}): EmailLogRecord {
  const logs = readJsonStore(EMAIL_LOGS_FILE, getSeedEmailLogs);
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  const record: EmailLogRecord = {
    id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    toEmail: params.toEmail.trim(),
    recipientName: params.recipientName.trim(),
    recipientRef: params.recipientRef,
    subject: params.subject.trim().slice(0, 160),
    body: params.body.trim().slice(0, 2000),
    eventType: params.eventType,
    deliveryMode: smtpConfigured ? 'smtp' : 'logged',
    status: smtpConfigured ? 'sent' : 'logged',
    createdAt: new Date().toISOString(),
  };
  writeJsonStore(EMAIL_LOGS_FILE, [record, ...logs].slice(0, 400));
  return record;
}

function appendActivityLog(
  module: string,
  action: string,
  detail: string,
  actor = 'Admin',
  role = 'super_admin'
): void {
  try {
    const logs = readJsonStore(ACTIVITY_LOGS_FILE, getSeedActivityLogs);
    const entry: ActivityLogRecord = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor,
      role,
      module,
      action,
      detail: detail.slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    writeJsonStore(ACTIVITY_LOGS_FILE, [entry, ...logs].slice(0, 300));
  } catch {
    // Non-blocking audit log
  }
}

function getSeedSettings(): SiteSettings {
  return { ...DEFAULT_SITE_SETTINGS };
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const upstreamCache = new Map<string, ApplicationRecord>();

function sanitizePresetLinkPath(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 180);
  }
  return undefined;
}

interface AdminCredential {
  salt: string;
  hash: string;
  createdAt: string;
  username?: string;
  displayName?: string;
  email?: string;
}

const adminAuthRateLimits = new Map<string, { count: number; resetAt: number }>();

function checkAdminAuthRateLimit(ip: string, maxRequests = 25, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const existing = adminAuthRateLimits.get(ip);
  if (!existing || now > existing.resetAt) {
    adminAuthRateLimits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

function normalizePhone(phone: string | undefined): string {
  let digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('880')) digits = digits.substring(2);
  if (digits.length === 10 && digits.startsWith('1')) digits = '0' + digits;
  return digits;
}

function sanitizeImageDataUrl(val: unknown): string | undefined {
  const raw = String(val || '').trim();
  if (!raw || raw.length > 3_000_000) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  if (/^(\/images\/|https?:\/\/)/i.test(raw)) {
    return raw;
  }
  return undefined;
}

function sanitizeSafeUploadDataUrl(val: unknown, maxBytes = 6_000_000): string | undefined {
  const raw = String(val || '').trim();
  if (!raw || raw.length > maxBytes) return undefined;
  if (/^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  return undefined;
}

function sanitizeRasterImageDataUrl(val: unknown, maxBytes = 2_000_000): string | undefined {
  const raw = String(val || '').trim();
  if (!raw || raw.length > maxBytes) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  return undefined;
}

const VALID_DOC_CATEGORIES = new Set<JobDocumentCategory>([
  'photo',
  'signature',
  'cv',
  'nid',
  'certificate',
  'experience',
  'license',
  'other',
]);

function sanitizeJobDocuments(rawList: unknown): JobDocumentAttachment[] {
  if (!Array.isArray(rawList)) return [];
  const out: JobDocumentAttachment[] = [];
  for (const entry of rawList.slice(0, 10)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const dataUrl = sanitizeSafeUploadDataUrl(obj.dataUrl, 6_000_000);
    if (!dataUrl) continue;
    const catRaw = String(obj.category || 'other') as JobDocumentCategory;
    const category: JobDocumentCategory = VALID_DOC_CATEGORIES.has(catRaw) ? catRaw : 'other';
    const label = String(obj.label || category).trim().slice(0, 120);
    const fileName = String(obj.fileName || 'document').trim().slice(0, 160);
    const mimeMatch = /^data:([^;]+);base64,/i.exec(dataUrl);
    const mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/octet-stream';
    const base64Part = dataUrl.split(',')[1] || '';
    const sizeBytes = Math.floor((base64Part.length * 3) / 4);
    out.push({
      id: String(obj.id || `doc-${Date.now()}-${out.length}`).trim().slice(0, 64),
      category,
      label,
      fileName,
      mimeType,
      sizeBytes,
      dataUrl,
      uploadedAt: String(obj.uploadedAt || formatNow()).trim().slice(0, 40),
    });
  }
  return out;
}

function normalizeRef(query: string): string {
  const clean = query.trim().toUpperCase();
  if (/^[A-Z]+-\d+$/.test(clean)) return clean;
  if (/^\d+$/.test(clean)) return `DBP-${clean.padStart(3, '0')}`;
  return clean;
}

function formatNow(): string {
  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(now.getDate()).padStart(2, '0');
  const mmm = months[now.getMonth()];
  const yyyy = now.getFullYear();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dd}-${mmm}-${yyyy} ${hours}:${mins} ${ampm}`;
}

const jsonStoreCache = new Map<string, { mtimeMs: number; size: number; data: unknown }>();
const resetAttemptBuckets = new Map<string, { count: number; resetAt: number }>();

function checkResetRateLimit(key: string, maxAttempts = 6, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const existing = resetAttemptBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    resetAttemptBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

function readJsonStore<T>(filePath: string, seedFactory: () => T): T {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    const seeded = seedFactory();
    const raw = JSON.stringify(seeded, null, 2);
    fs.writeFileSync(filePath, raw, 'utf8');
    try {
      const st = fs.statSync(filePath);
      jsonStoreCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, data: seeded });
    } catch {
      // Ignore stat error
    }
    return seeded;
  }
  try {
    const st = fs.statSync(filePath);
    const cached = jsonStoreCache.get(filePath);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      return cached.data as T;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as T;
    jsonStoreCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, data: parsed });
    return parsed;
  } catch {
    return seedFactory();
  }
}

function writeJsonStore<T>(filePath: string, data: T): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  try {
    const st = fs.statSync(filePath);
    jsonStoreCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, data });
  } catch {
    jsonStoreCache.delete(filePath);
  }
}

function sendSystemInternalMail(params: {
  recipientId: string;
  recipientKind: MailUserKind;
  recipientName: string;
  recipientAddress: string;
  recipientRoleLabelBn: string;
  subject: string;
  body: string;
  label: MailLabel;
}): void {
  try {
    if (!params.recipientId) return;
    const nowIso = new Date().toISOString();
    const adminSender: MailParticipant = {
      id: 'admin:super_admin',
      kind: 'admin',
      displayName: 'প্রধান অ্যাডমিন (সিস্টেম নোটিশ)',
      internalAddress: buildInternalAddress('admin', 'admin'),
      roleLabelBn: 'প্রধান অ্যাডমিন',
    };
    const msg: InternalMailMessage = {
      id: `mail-sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      threadId: `thread-sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      subject: params.subject.trim().slice(0, MAX_MAIL_SUBJECT_LEN),
      body: params.body.trim().slice(0, MAX_MAIL_BODY_LEN),
      label: params.label,
      sender: adminSender,
      recipients: [
        {
          id: params.recipientId,
          kind: params.recipientKind,
          displayName: params.recipientName || 'ব্যবহারকারী',
          internalAddress: params.recipientAddress,
          roleLabelBn: params.recipientRoleLabelBn,
        },
      ],
      isDraft: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      senderState: makeDefaultRecipientState(true),
      recipientStates: {
        [params.recipientId]: makeDefaultRecipientState(false),
      },
    };
    const current = readJsonStore(INTERNAL_MAIL_FILE, (): InternalMailMessage[] => []);
    const next = [msg, ...current];
    writeJsonStore(INTERNAL_MAIL_FILE, next);
    const destKind = params.recipientKind === 'staff' ? 'admin' : params.recipientKind;
    void dispatchPushToUserIds([params.recipientId], 'internalMail', {
      title: `নতুন নোটিশ: ${msg.subject}`,
      body: msg.body.slice(0, 140),
      url: getMailDestinationUrlForUserKind(destKind),
      tag: `mail-${msg.id}`,
    });
  } catch {
    // Non-blocking system notification
  }
}

interface StoredVapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedVapidKeys: StoredVapidKeys | null = null;

function getOrInitVapidConfig(): StoredVapidKeys | null {
  if (cachedVapidKeys) return cachedVapidKeys;
  try {
    const envPub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
    const envPriv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
    const envSubject = String(process.env.VAPID_SUBJECT || '').trim() || 'mailto:admin@fenchuganjttc.local';
    if (envPub && envPriv) {
      webpush.setVapidDetails(envSubject, envPub, envPriv);
      cachedVapidKeys = { publicKey: envPub, privateKey: envPriv, subject: envSubject };
      return cachedVapidKeys;
    }

    const existing = readJsonStore<StoredVapidKeys | null>(VAPID_KEYS_FILE, () => null);
    if (existing && existing.publicKey && existing.privateKey) {
      const subject = existing.subject || envSubject;
      webpush.setVapidDetails(subject, existing.publicKey, existing.privateKey);
      cachedVapidKeys = { publicKey: existing.publicKey, privateKey: existing.privateKey, subject };
      return cachedVapidKeys;
    }

    const generated = webpush.generateVAPIDKeys();
    const record: StoredVapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject: envSubject,
    };
    writeJsonStore(VAPID_KEYS_FILE, record);
    webpush.setVapidDetails(record.subject, record.publicKey, record.privateKey);
    cachedVapidKeys = record;
    return cachedVapidKeys;
  } catch {
    return null;
  }
}

function hashPushEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
}

async function dispatchPushToUserIds(
  userIds: string[],
  category: 'internalMail' | 'admissionStatus' | 'test',
  input: { title: string; body: string; url: string; tag: string }
): Promise<{ attempted: number; delivered: number; removed: number }> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { attempted: 0, delivered: 0, removed: 0 };
  const vapid = getOrInitVapidConfig();
  if (!vapid) return { attempted: 0, delivered: 0, removed: 0 };

  const allSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);
  const targets = allSubs.filter((sub) => {
    if (!uniqueIds.includes(sub.userId)) return false;
    if (category === 'internalMail' && !sub.prefs.internalMail) return false;
    if (category === 'admissionStatus' && !sub.prefs.admissionStatus) return false;
    return true;
  });

  if (targets.length === 0) return { attempted: 0, delivered: 0, removed: 0 };

  const payloadStr = JSON.stringify(
    buildPushNotificationPayload({
      title: input.title,
      body: input.body,
      url: input.url,
      tag: input.tag,
      category,
    })
  );

  const expiredIds = new Set<string>();
  let delivered = 0;

  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payloadStr,
          { TTL: 60 * 60 * 24 }
        );
        delivered += 1;
      } catch (err: unknown) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.add(sub.id);
        }
      }
    })
  );

  if (expiredIds.size > 0) {
    const freshSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);
    const pruned = freshSubs.filter((s) => !expiredIds.has(s.id));
    writeJsonStore(PUSH_SUBS_FILE, pruned);
  }

  return { attempted: targets.length, delivered, removed: expiredIds.size };
}

function sendStudentSystemMail(params: {
  mobile: string;
  nameBn: string;
  ref?: string;
  subject: string;
  body: string;
  label: MailLabel;
}): void {
  const cleanMob = normalizePhone(params.mobile);
  if (!cleanMob || cleanMob.length < 10) return;
  const addrId = params.ref || `s${cleanMob.slice(-6)}`;
  sendSystemInternalMail({
    recipientId: `student:${cleanMob}`,
    recipientKind: 'student',
    recipientName: params.nameBn || `শিক্ষার্থী (${cleanMob.slice(-4)})`,
    recipientAddress: buildInternalAddress('student', addrId),
    recipientRoleLabelBn: 'প্রশিক্ষণার্থী / আবেদনকারী',
    subject: params.subject,
    body: params.body,
    label: params.label,
  });
}

function getSeedCourses(): CourseItem[] {
  return [
    {
      id: 'driving-auto',
      codePrefix: 'DBP',
      titleBn: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      titleEn: 'Driving with Automechanics',
      session: 'জানুয়ারি–মার্চ ২০২৭',
      duration: '৪ মাস',
      seats: 40,
      minAge: 21,
      maxAge: 45,
      shifts: ['সকাল শিফট (৯টা থেকে ১টা)', 'বিকাল শিফট (২টা থেকে ৬টা)'],
      active: true,
      imageUrl: '/src/assets/images/trade_driving_workshop_1797271324307.jpg',
      description: 'বাস্তব ড্রাইভিং প্রশিক্ষণ, ট্রাফিক আইন, বিআরটিএ লাইসেন্স প্রস্তুতি ও অটোমোবাইল ইঞ্জিন রক্ষণাবেক্ষণ।',
      examDate: 'To Be Announced',
      examVenue: 'Academic Building (4th Floor), Fenchuganj TTC.',
      admissionFee: 500,
    },
    {
      id: 'electrical-wiring',
      codePrefix: 'ELW',
      titleBn: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      titleEn: 'Electrical House Wiring & Solar',
      session: 'জানুয়ারি–মার্চ ২০২৭',
      duration: '৩ মাস',
      seats: 30,
      minAge: 18,
      maxAge: 40,
      shifts: ['সকাল শিফট (৯টা থেকে ১টা)', 'বিকাল শিফট (২টা থেকে ৬টা)'],
      active: true,
      imageUrl: '/src/assets/images/trade_electrical_solar_1797271325066.jpg',
      description: 'আবাসিক ও ইন্ডাস্ট্রিয়াল ওয়্যারিং, ডিবি বোর্ড অ্যাসেম্বলি, সোলার পিভি সিস্টেম ও ফল্ট ডায়াগনোসিস।',
      examDate: 'To Be Announced',
      examVenue: 'Electrical Lab (2nd Floor), Fenchuganj TTC.',
      admissionFee: 300,
    },
    {
      id: 'welding-fab',
      codePrefix: 'WLD',
      titleBn: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      titleEn: 'Welding & Fabrication',
      session: 'জানুয়ারি–মার্চ ২০২৭',
      duration: '৩ মাস',
      seats: 25,
      minAge: 18,
      maxAge: 40,
      shifts: ['সকাল শিফট (৯টা থেকে ১টা)'],
      active: true,
      imageUrl: '/src/assets/images/trade_welding_metal_1797271325212.jpg',
      description: 'আর্ক, টিগ, মিগ ও পাইপ ওয়েল্ডিং (4G/6G) এবং শিপইয়ার্ড ও বিদেশের কর্মসংস্থান উপযোগী প্র্যাকটিক্যাল।',
      examDate: 'To Be Announced',
      examVenue: 'Welding Workshop (Ground Floor), Fenchuganj TTC.',
      admissionFee: 300,
    },
    {
      id: 'computer-office',
      codePrefix: 'COA',
      titleBn: 'কম্পিউটার অফিস অ্যাপ্লিকেশন',
      titleEn: 'Computer Office Application',
      session: 'জানুয়ারি–মার্চ ২০২৭',
      duration: '৩ মাস',
      seats: 35,
      minAge: 18,
      maxAge: 35,
      shifts: ['সকাল শিফট (৯টা থেকে ১টা)', 'বিকাল শিফট (২টা থেকে ৬টা)'],
      active: true,
      description: 'বাংলা ও ইংরেজি টাইপিং, এমএস অফিস, ডেটা এন্ট্রি, ইন্টারনেট ও ডিজিটাল অফিস ম্যানেজমেন্ট।',
      examDate: 'To Be Announced',
      examVenue: 'Computer Lab (3rd Floor), Fenchuganj TTC.',
      admissionFee: 400,
    },
  ];
}

function getSeedNotices(): NoticeItem[] {
  return [
    {
      id: 'n-1',
      text: 'আবেদনপত্র প্রিন্ট করে ২ কপি সদ্য তোলা ছবি, NID, পাসপোর্ট (যদি থাকে) ও শিক্ষাগত সনদের ফটোকপিসহ একাডেমিক ভবনের নিচতলা (তথ্য কেন্দ্র)-এ জমা দিতে হবে।',
      createdAt: '১০ ডিসেম্বর ২০২৬',
      important: true,
    },
    {
      id: 'n-2',
      text: 'একই মোবাইল নম্বর বা NID নম্বর দিয়ে শুধুমাত্র একবারই আবেদন করা যাবে।',
      createdAt: '১০ ডিসেম্বর ২০২৬',
    },
    {
      id: 'n-3',
      text: 'কর্তৃপক্ষের যাচাই-বাছাই শেষে নির্বাচিত প্রার্থীরা এই পোর্টাল থেকেই প্রবেশপত্র (Admit Card) ডাউনলোড করতে পারবেন এবং চাকরির পোর্টালে আবেদন করতে পারবেন।',
      createdAt: '১২ ডিসেম্বর ২০২৬',
    },
  ];
}

function getSeedApplications(): ApplicationRecord[] {
  return [
    {
      ref: 'DBP-101',
      timestamp: '10-Dec-2026 10:30 AM',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      nameBn: 'মোহাম্মদ তারেকুল ইসলাম',
      nameEn: 'MOHAMMAD TAREKUL ISLAM',
      profession: 'ছাত্র',
      fnameBn: 'মোহাম্মদ নুরুল আলম',
      fnameEn: 'MOHAMMAD NURUL ALAM',
      fProf: 'ব্যবসায়ী',
      mnameBn: 'রোকসানা আক্তার',
      mnameEn: 'ROKSANA AKTER',
      dob: '2001-05-14',
      nid: '19992216610012345',
      maritalStatus: 'অবিবাহিত',
      religion: 'ইসলাম',
      nationality: 'বাংলাদেশি',
      email: 'tarekul.islam@example.com',
      district: 'সিলেট',
      upazila: 'ফেঞ্চুগঞ্জ',
      postOffice: 'মাইজগাঁও',
      area: 'মাইজগাঁও, ফেঞ্চুগঞ্জ',
      presentVillageEn: 'Maijgaon',
      presentPostEn: 'Maijgaon',
      presentUpazilaEn: 'Fenchuganj',
      presentDistrictEn: "Sylhet",
      sameAsPresent: true,
      permanentVillageBn: 'মাইজগাঁও, ফেঞ্চুগঞ্জ',
      permanentPostBn: 'মাইজগাঁও',
      permanentUpazilaBn: 'ফেঞ্চুগঞ্জ',
      permanentDistrictBn: 'সিলেট',
      permanentVillageEn: 'Maijgaon',
      permanentPostEn: 'Maijgaon',
      permanentUpazilaEn: 'Fenchuganj',
      permanentDistrictEn: "Sylhet",
      mobile: '01812345678',
      gMobile: '01812345679',
      edu: 'এইচএসসি/সমমান',
      inst: 'ফেঞ্চুগঞ্জ সরকারি কলেজ',
      shift: 'সকাল শিফট',
      hasPassport: 'না',
      passportNo: '',
      prevTraining: 'না',
      brtaLicense: 'না',
      appStatus: 'নির্বাচিত',
      traineeStatus: 'প্রশিক্ষণরত',
      batchId: 'batch-drv-2701',
      batch: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      level: 'NTVQF Level-1',
      cycleNo: 'Cycle-04',
      examDate: '2027-01-12',
      examTime: '10:00 AM',
      jobReady: true,
      preferredWorkArea: 'সিলেট ও ঢাকা',
      skillsSummary: 'লাইট ভেহিকল ড্রাইভিং ও ইঞ্জিন সার্ভিসিং',
    },
    {
      ref: 'DBP-102',
      timestamp: '11-Dec-2026 02:15 PM',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      nameBn: 'সাদেকুল ইসলাম',
      nameEn: 'SADEKUL ISLAM',
      profession: 'ড্রাইভার',
      fnameBn: 'নুরুল হক',
      fnameEn: 'NURUL HAQUE',
      fProf: 'কৃষক',
      mnameBn: 'মর্জিনা বেগম',
      mnameEn: 'MORJINA BEGUM',
      dob: '1998-08-20',
      nid: '19982216610054321',
      maritalStatus: 'বিবাহিত',
      district: 'সিলেট',
      upazila: 'উখিয়া',
      area: 'কোটবাজার, উখিয়া',
      mobile: '01711223344',
      gMobile: '01711223345',
      edu: 'এসএসসি/সমমান',
      inst: 'পালং আদর্শ উচ্চ বিদ্যালয়',
      shift: 'বিকাল শিফট',
      hasPassport: 'হ্যাঁ',
      passportNo: 'EG0451298',
      prevTraining: 'না',
      brtaLicense: 'হ্যাঁ',
      appStatus: 'নির্বাচিত',
      traineeStatus: 'চাকরিতে নিযুক্ত',
      placedCompany: 'আল-আমিন ট্রান্সপোর্ট লিঃ, চট্টগ্রাম',
      batch: 'অক্টোবর–ডিসেম্বর ২০২৬',
      jobReady: false,
      preferredWorkArea: 'চট্টগ্রাম',
      skillsSummary: 'বিআরটিএ পেশাদার লাইসেন্সধারী ও ২ বছরের অভিজ্ঞতা',
    },
    {
      ref: 'ELW-103',
      timestamp: '12-Dec-2026 11:05 AM',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      nameBn: 'রিয়াজ উদ্দিন',
      nameEn: 'RIAZ UDDIN',
      profession: 'ছাত্র',
      fnameBn: 'মোঃ জসিম উদ্দিন',
      fnameEn: 'MD JASIM UDDIN',
      fProf: 'চাকরিজীবী',
      mnameBn: 'সালমা খাতুন',
      mnameEn: 'SALMA KHATUN',
      dob: '2002-03-10',
      nid: '20022216610098765',
      maritalStatus: 'অবিবাহিত',
      district: 'সিলেট',
      upazila: 'চকরিয়া',
      area: 'চিরিঙ্গা, চকরিয়া',
      mobile: '01855667788',
      gMobile: '01855667789',
      edu: 'এইচএসসি/সমমান',
      inst: 'চকরিয়া সরকারি কলেজ',
      shift: 'সকাল শিফট',
      hasPassport: 'না',
      passportNo: '',
      prevTraining: 'না',
      brtaLicense: 'না',
      appStatus: 'নির্বাচিত',
      traineeStatus: 'উত্তীর্ণ ও সনদপ্রাপ্ত',
      batch: 'অক্টোবর–ডিসেম্বর ২০২৬',
      jobReady: true,
      preferredWorkArea: 'সিলেট / ঢাকা',
      skillsSummary: 'হাউস ওয়্যারিং, সোলার প্যানেল ও ডিবি বোর্ড সেটআপ',
    },
    {
      ref: 'WLD-104',
      timestamp: '13-Dec-2026 04:20 PM',
      courseId: 'welding-fab',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      nameBn: 'কামরুল হাসান',
      nameEn: 'KAMRUL HASAN',
      profession: 'কারিগরি কর্মী',
      fnameBn: 'আব্দুল মালেক',
      fnameEn: 'ABDUL MALEK',
      fProf: 'ব্যবসায়ী',
      mnameBn: 'আনোয়ারা বেগম',
      mnameEn: 'ANOWARA BEGUM',
      dob: '1999-11-05',
      nid: '19992216610067890',
      maritalStatus: 'অবিবাহিত',
      district: 'সিলেট',
      upazila: 'ফেঞ্চুগঞ্জ',
      area: 'ঘিলাছড়া, ফেঞ্চুগঞ্জ',
      mobile: '01911223344',
      gMobile: '01911223345',
      edu: 'এসএসসি/সমমান',
      inst: 'ফেঞ্চুগঞ্জ সরকারি উচ্চ বিদ্যালয়',
      shift: 'সকাল শিফট',
      hasPassport: 'হ্যাঁ',
      passportNo: 'A09821345',
      prevTraining: 'না',
      brtaLicense: 'না',
      appStatus: 'নির্বাচিত',
      traineeStatus: 'চাকরিতে নিযুক্ত',
      placedCompany: 'চট্টগ্রাম মেরিন শিপইয়ার্ড',
      batch: 'অক্টোবর–ডিসেম্বর ২০২৬',
      jobReady: false,
      preferredWorkArea: 'চট্টগ্রাম / বিদেশ',
      skillsSummary: '4G ও 6G পাইপ ওয়েল্ডিং সার্টিফাইড',
    },
    {
      ref: 'DBP-105',
      timestamp: '14-Dec-2026 09:40 AM',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      nameBn: 'জাহিদুল ইসলাম',
      nameEn: 'JAHIDUL ISLAM',
      profession: 'ছাত্র',
      fnameBn: 'মোহাম্মদ ইদ্রিস',
      fnameEn: 'MOHAMMAD IDRIS',
      fProf: 'ব্যবসায়ী',
      mnameBn: 'তসলিমা আক্তার',
      mnameEn: 'TASLIMA AKTER',
      dob: '2000-07-12',
      nid: '20002216610044556',
      maritalStatus: 'অবিবাহিত',
      district: 'সিলেট',
      upazila: 'ফেঞ্চুগঞ্জ',
      area: 'উত্তর কুশিয়ারা, ফেঞ্চুগঞ্জ',
      mobile: '01611223344',
      gMobile: '01611223345',
      edu: 'এইচএসসি/সমমান',
      inst: 'ফেঞ্চুগঞ্জ সরকারি কলেজ',
      shift: 'বিকাল শিফট',
      hasPassport: 'না',
      passportNo: '',
      prevTraining: 'না',
      brtaLicense: 'না',
      appStatus: 'অপেক্ষমাণ',
      traineeStatus: 'প্রক্রিয়াধীন',
      batchId: 'batch-drv-2701',
      batch: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
    },
  ];
}

function getSeedBatches(): AdmissionBatch[] {
  return [
    {
      id: 'batch-drv-2701',
      batchCode: 'DRV-2701',
      title: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      level: 'NTVQF Level-1',
      cycleNo: 'Cycle-04',
      seats: 40,
      applicationFee: 500,
      applicationStart: '2026-12-01',
      applicationDeadline: '2027-01-25',
      examDate: '2027-01-30',
      examTime: '10:00 AM',
      examVenue: 'Academic Building (4th Floor), Fenchuganj TTC.',
      status: 'ভর্তি খোলা',
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'batch-elw-2701',
      batchCode: 'ELW-2701',
      title: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      level: 'NTVQF Level-1',
      cycleNo: 'Cycle-04',
      seats: 30,
      applicationFee: 300,
      applicationStart: '2026-12-01',
      applicationDeadline: '2027-01-25',
      examDate: '2027-01-31',
      examTime: '10:00 AM',
      examVenue: 'Electrical Lab (2nd Floor), Fenchuganj TTC.',
      status: 'ভর্তি খোলা',
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'batch-wld-2701',
      batchCode: 'WLD-2701',
      title: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      courseId: 'welding-fab',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      level: 'NTVQF Level-2',
      cycleNo: 'Cycle-04',
      seats: 25,
      applicationFee: 300,
      applicationStart: '2026-12-01',
      applicationDeadline: '2027-01-28',
      examDate: '2027-02-02',
      examTime: '10:00 AM',
      examVenue: 'Welding Workshop (Ground Floor), Fenchuganj TTC.',
      status: 'ভর্তি খোলা',
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'batch-coa-2701',
      batchCode: 'COA-2701',
      title: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      courseId: 'computer-office',
      courseName: 'কম্পিউটার অফিস অ্যাপ্লিকেশন',
      level: 'Short Course',
      cycleNo: 'Cycle-04',
      seats: 35,
      applicationFee: 400,
      applicationStart: '2026-12-01',
      applicationDeadline: '2027-01-28',
      examDate: '2027-02-03',
      examTime: '10:00 AM',
      examVenue: 'Computer Lab (3rd Floor), Fenchuganj TTC.',
      status: 'ভর্তি খোলা',
      createdAt: '01-Dec-2026 09:00 AM',
    },
  ];
}

function resolveBatchApplicationFee(
  batch: AdmissionBatch | undefined,
  course: CourseItem | undefined
): number {
  if (
    batch &&
    batch.applicationFee !== undefined &&
    batch.applicationFee !== null &&
    Number.isFinite(Number(batch.applicationFee))
  ) {
    return Math.max(0, Math.min(50000, Math.round(Number(batch.applicationFee))));
  }
  if (
    course &&
    course.admissionFee !== undefined &&
    course.admissionFee !== null &&
    Number.isFinite(Number(course.admissionFee))
  ) {
    return Math.max(0, Math.min(50000, Math.round(Number(course.admissionFee))));
  }
  return 0;
}

function normalizeServerDigits(raw: unknown): string {
  return String(raw ?? '').replace(/[০-৯]/g, (d) =>
    String('০১২৩৪৫৬৭৮৯'.indexOf(d))
  );
}

function parseOptionalBatchFee(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = normalizeServerDigits(raw).replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(0, Math.min(50000, Math.round(parsed)));
}

function parseOptionalSeats(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = normalizeServerDigits(raw).replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(1, Math.min(5000, Math.round(parsed)));
}

function normalizeShiftsListServer(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? '').trim().slice(0, 100);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

function getSeedAttendance(): AttendanceSessionRecord[] {
  return [
    {
      id: 'batch-drv-2701_2026-12-14',
      batchId: 'batch-drv-2701',
      date: '2026-12-14',
      presentRefs: ['DBP-101'],
      updatedAt: '14-Dec-2026 10:15 AM',
    },
  ];
}

function getSeedJobs(): JobPosting[] {
  return [
    {
      id: 'job-1',
      title: 'দক্ষ গাড়ি চালক ও অটোমেকানিক (হেভি ও লাইট)',
      company: 'সিলেট পরিবহন লিমিটেড',
      location: 'ফেঞ্চুগঞ্জ ও সিলেট সদর',
      category: 'ড্রাইভিং ও অটোমোবাইল',
      jobType: 'ফুল-টাইম',
      salary: '১৮,০০০ – ২৫,০০০ টাকা',
      vacancies: 8,
      deadline: '২০২৭-০১-৩০',
      requiredCourse: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      description: 'টিটিসি থেকে ড্রাইভিং ও অটোমেকানিক্স কোর্স সম্পন্নকারী এবং বৈধ ড্রাইভিং লাইসেন্সধারী প্রার্থীদের অগ্রাধিকার দেওয়া হবে। আবাসন ও খাবারের সুবিধা রয়েছে।',
      active: true,
      createdAt: '১২ ডিসেম্বর ২০২৬',
    },
    {
      id: 'job-2',
      title: 'সৌদি আরব ও আরব আমিরাত — প্রফেশনাল ড্রাইভার',
      company: 'বিএমইটি অনুমোদিত ওভারসিজ রিক্রুটমেন্ট সেল',
      location: 'রিয়াদ / দুবাই (বিদেশ যাত্রা)',
      category: 'বিদেশ / ওভারসিজ',
      jobType: 'চুক্তিভিত্তিক (২ বছর)',
      salary: '৫৫,০০০ – ৭৫,০০০ টাকা (সমতুল্য)',
      vacancies: 15,
      deadline: '২০২৭-০২-১৫',
      requiredCourse: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      description: 'বৈধ পাসপোর্ট ও টিটিসি প্রশিক্ষণ সনদ থাকতে হবে। প্রাথমিক বাছাই ফেঞ্চুগঞ্জ টিটিসি ক্যাম্পাসে অনুষ্ঠিত হবে।',
      active: true,
      createdAt: '১৩ ডিসেম্বর ২০২৬',
    },
    {
      id: 'job-3',
      title: 'ইলেকট্রিশিয়ান ও সোলার টেকনিশিয়ান',
      company: 'মেঘনা পাওয়ার অ্যান্ড এনার্জি সার্ভিসেস',
      location: 'চট্টগ্রাম ইপিজেড ও মাতারবাড়ি',
      category: 'ইলেকট্রিক্যাল',
      jobType: 'ফুল-টাইম',
      salary: '১৬,০০০ – ২২,০০০ টাকা',
      vacancies: 6,
      deadline: '২০২৭-০১-২৫',
      requiredCourse: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      description: 'ইন্ডাস্ট্রিয়াল ওয়্যারিং, ডিবি বোর্ড ও সোলার সিস্টেম ইনস্টলেশনে দক্ষ হতে হবে। নবীন উত্তীর্ণ প্রশিক্ষণার্থীরাও আবেদন করতে পারবেন।',
      active: true,
      createdAt: '১১ ডিসেম্বর ২০২৬',
    },
    {
      id: 'job-4',
      title: 'অভিজ্ঞ 4G/6G ওয়েল্ডার ও ফেব্রিকেটর',
      company: 'চট্টগ্রাম শিপইয়ার্ড ও মেরিন ইঞ্জিনিয়ারিং',
      location: 'পতেঙ্গা, চট্টগ্রাম',
      category: 'ওয়েল্ডিং ও মেকানিক্যাল',
      jobType: 'ফুল-টাইম',
      salary: '২০,০০০ – ৩২,০০০ টাকা',
      vacancies: 10,
      deadline: '২০২৭-০২-১০',
      requiredCourse: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      description: 'টিটিসি থেকে উত্তীর্ণ ও প্র্যাকটিক্যাল টেস্টে দক্ষ প্রার্থীদের সরাসরি ইন্টারভিউয়ের মাধ্যমে নিয়োগ দেওয়া হবে।',
      active: true,
      createdAt: '১৪ ডিসেম্বর ২০২৬',
    },
    {
      id: 'job-5',
      title: 'কম্পিউটার অপারেটর ও অফিস অ্যাসিস্ট্যান্ট',
      company: 'সিবিডি ডেভেলপমেন্ট অ্যান্ড আইটি সেন্টার',
      location: 'ফেঞ্চুগঞ্জ ও সিলেট শহর',
      category: 'অন্যান্য',
      jobType: 'ফুল-টাইম',
      salary: '১৪,০০০ – ১৮,০০০ টাকা',
      vacancies: 3,
      deadline: '২০২৭-০১-২০',
      requiredCourse: 'কম্পিউটার অফিস অ্যাপ্লিকেশন',
      description: 'বাংলা ও ইংরেজি টাইপিং, এমএস অফিস এবং অনলাইন পোর্টাল ব্যবস্থাপনায় দক্ষতা থাকতে হবে।',
      active: true,
      createdAt: '১৪ ডিসেম্বর ২০২৬',
    },
  ];
}

function sanitizeCircularPdfUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim();
  if (!val) return undefined;
  if ((val.startsWith('/assets/') || val.startsWith('/images/')) && !val.includes('..')) {
    return val.slice(0, 500);
  }
  if (
    /^data:(application\/pdf|image\/(png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/.test(val) &&
    val.length <= 10 * 1024 * 1024
  ) {
    return val;
  }
  return undefined;
}

function buildJobFromCircularPosition(
  circular: JobCircularRecord,
  pos: JobCircularPosition,
  existingId?: string
): JobPosting {
  const isTrainer = pos.postTitle.includes('প্রশিক্ষক');
  return {
    id: existingId || pos.linkedJobId || `job-${circular.id}-${pos.id}`,
    title: `${pos.postTitle} (${pos.tradeName})`,
    company: circular.issuingOffice,
    location: circular.officeAddress,
    category: pos.category || 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
    jobType: pos.jobType || 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
    salary:
      pos.honorariumOrSalary ||
      (isTrainer
        ? 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)'
        : '২৫০/- টাকা (প্রতি ঘণ্টা)'),
    vacancies: Number(pos.vacancies) || 1,
    deadline: circular.deadline || circular.deadlineBn || '২০২৬-০৮-২৩',
    requiredCourse: pos.tradeName,
    qualification: pos.qualificationLines.join(' · '),
    description: `${circular.title} (স্মারক নং: ${circular.memoNo})। ${
      pos.qualificationLines.join('। ')
    }। ${circular.policyReference ? `নীতিমালা: ${circular.policyReference}।` : ''}`,
    active: circular.active,
    createdAt: circular.publishDateBn || formatNow(),
    circularId: circular.id,
    memoNo: circular.memoNo,
    circularPdfUrl: circular.pdfUrl,
    applicationMode: 'অনলাইন ও সরাসরি',
  };
}

function getSeedJobCirculars(): JobCircularRecord[] {
  const trainerQualBase = (skillLevel: string) => [
    'সংশ্লিষ্ট বিষয়ে/টেকনোলজিতে বিএসসি ইন ইঞ্জিনিয়ারিং/ডিপ্লোমা ইন ইঞ্জিনিয়ারিং সনদধারী হতে হবে।',
    `সংশ্লিষ্ট অকুপেশনে ন্যূনতম স্কিল লেভেল-${skillLevel} থাকতে হবে।`,
    'CBT&A Level-4 অর্জনকারীদের ক্ষেত্রে শিক্ষাগত যোগ্যতা শিথিলযোগ্য।',
  ];
  const workerQualBase = (bnqfLevel: string) => [
    'এস এস সি / সমমান পাস।',
    `সংশ্লিষ্ট অকুপেশনে BNQF Level-${bnqfLevel} সনদধারী হতে হবে।`,
  ];

  return [
    {
      id: 'circ-fenchuganj-2026-453',
      memoNo: '৪৯.০১.৯১৩৫.০০০.১১.০০১.২৬.৪৫৩',
      publishDateBn: '৩০শে জুলাই, ২০২৬ খ্রি.',
      publishDateBangla: '১৫ই শ্রাবণ, ১৪৩৩ বঙ্গাব্দ',
      deadline: '2026-08-23',
      deadlineBn: '২৩.০৮.২০২৬ খ্রি.',
      title: 'অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কার নিয়োগিতকরণ বিজ্ঞপ্তি',
      issuingAuthority:
        'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET)',
      issuingOffice: 'অধ্যক্ষের কার্যালয়, ফেঞ্চুগঞ্জ সরকারি কারিগরি প্রশিক্ষণ কেন্দ্র',
      officeAddress: 'ফেঞ্চুগঞ্জ, সিলেট',
      officePhone: '+880 1581-891407',
      officeWebsite: 'http://www.ttc.fenchuganj.sylhet.gov.bd',
      officeEmail: 'fenchuganjttc2022@gmail.com',
      policyReference: 'অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ ও সম্মানী প্রদান নীতিমালা, ২০২৫',
      introText:
        'প্রবাসী কল্যাণ ও বৈদেশিক কর্মসংস্থান মন্ত্রণালয়ের অধীন, জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) কর্তৃক পরিচালিত ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র, সিলেট-এ অভিবাসন ও দক্ষতা উন্নয়ন তহবিলের অর্থায়নে বিএমইটি কর্তৃক দক্ষতা কোর্স পরিচালনার অনুমতি প্রাপ্তি সাপেক্ষে নিম্নবর্ণিত ট্রেডসমূহে স্বল্পমেয়াদী দক্ষতা উন্নয়ন কোর্স পরিচালনার জন্য ভবিষ্যৎ শিক্ষক প্যানেল তৈরীর নিমিত্তে অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কার নিয়োজিতকরণের লক্ষ্যে "অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ ও সম্মানী প্রদান নীতিমালা, ২০২৫" এর আলোকে উপযুক্ত প্রার্থীদের নিকট হতে দরখাস্ত আহ্বান করা যাচ্ছে।',
      sloganLine1: 'একটাই লক্ষ্য',
      sloganLine2: 'হতে হবে দক্ষ',
      positions: [
        {
          id: 'pos-1',
          slNo: '১',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'আইটি সাপোর্ট সার্ভিসেস',
          vacancies: 1,
          qualificationLines: trainerQualBase('৩/৪'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-1',
        },
        {
          id: 'pos-2',
          slNo: '২',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'EIM (ইলেকট্রিক্যাল ইনস্টলেশন অ্যান্ড মেইনটেন্যান্স)',
          vacancies: 1,
          qualificationLines: trainerQualBase('২/৩'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-2',
        },
        {
          id: 'pos-3',
          slNo: '৩',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'কনজ্যুমার ইলেকট্রনিক্স',
          vacancies: 1,
          qualificationLines: trainerQualBase('১/২'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-3',
        },
        {
          id: 'pos-4',
          slNo: '৪',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'রেফ্রিজারেশন এন্ড এয়ার কন্ডিশনিং',
          vacancies: 1,
          qualificationLines: trainerQualBase('২/৩'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-4',
        },
        {
          id: 'pos-5',
          slNo: '৫',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'মেশিন শপ প্র্যাকটিস',
          vacancies: 1,
          qualificationLines: trainerQualBase('২/৩'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-5',
        },
        {
          id: 'pos-6',
          slNo: '৬',
          postTitle: 'অতিথি প্রশিক্ষক',
          tradeName: 'অটোমোটিভ মেকানিক্স',
          vacancies: 1,
          qualificationLines: trainerQualBase('১/২'),
          honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-6',
        },
        {
          id: 'pos-7',
          slNo: '৭',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'আইটি সাপোর্ট সার্ভিসেস',
          vacancies: 1,
          qualificationLines: workerQualBase('3'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-7',
        },
        {
          id: 'pos-8',
          slNo: '৮',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'EIM (ইলেকট্রিক্যাল ইনস্টলেশন অ্যান্ড মেইনটেন্যান্স)',
          vacancies: 1,
          qualificationLines: workerQualBase('2'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-8',
        },
        {
          id: 'pos-9',
          slNo: '৯',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'কনজ্যুমার ইলেকট্রনিক্স',
          vacancies: 1,
          qualificationLines: workerQualBase('2'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-9',
        },
        {
          id: 'pos-10',
          slNo: '১০',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'রেফ্রিজারেশন এন্ড এয়ার কন্ডিশনিং',
          vacancies: 1,
          qualificationLines: workerQualBase('2'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-10',
        },
        {
          id: 'pos-11',
          slNo: '১১',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'মেশিন শপ প্র্যাকটিস',
          vacancies: 1,
          qualificationLines: workerQualBase('2'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-11',
        },
        {
          id: 'pos-12',
          slNo: '১২',
          postTitle: 'অতিথি স্কিল্ড ওয়ার্কার',
          tradeName: 'অটোমোটিভ মেকানিক্স',
          vacancies: 1,
          qualificationLines: workerQualBase('2'),
          honorariumOrSalary: '২৫০/- টাকা (প্রতি ঘণ্টা, ভ্যাট-ট্যাক্সসহ)',
          category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
          jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
          linkedJobId: 'job-circ-453-12',
        },
      ],
      terms: [
        'প্রার্থীকে জন্মসূত্রে বাংলাদেশের নাগরিক হতে হবে।',
        'আগ্রহী প্রার্থীদের জীবনবৃত্তান্ত, পাসপোর্ট সাইজের ২ কপি ছবি, অভিজ্ঞতার সনদ, নাগরিকত্বের সনদ, জাতীয় পরিচয়পত্র, সকল শিক্ষাগত যোগ্যতা সনদের সত্যায়িত কপিসহ আবেদনপত্র আগামী ২৩.০৮.২০২৬ খ্রি. তারিখের মধ্যে অধ্যক্ষ, সরকারি কারিগরি প্রশিক্ষণ কেন্দ্র, সিলেট ঠিকানায় সরাসরি/ডাকযোগে পৌঁছাতে হবে অথবা অনলাইন পোর্টালের মাধ্যমে জমা দিতে পারবেন।',
        'আবেদনপত্রে অবশ্যই প্রার্থীর মোবাইল নম্বর ও ই-মেইল নম্বর থাকতে হবে। খামের উপরে পদের নাম স্পষ্টভাবে উল্লেখ করতে হবে।',
        'লিখিত, ব্যবহারিক ও মৌখিক পরীক্ষার তারিখ, সময় ও স্থান মোবাইল এসএমএস এর মাধ্যমে জানানো হবে।',
        'একজন আমন্ত্রিত অতিথি প্রশিক্ষক তাত্ত্বিক ও ব্যবহারিক মিলে দিনে সর্বোচ্চ ৬টি ক্লাস নিতে পারবেন। তবে তাত্ত্বিক ও ব্যবহারিক মিলে প্রতি মাসে সর্বোচ্চ ৯০ (নব্বই) টি ক্লাস নিতে পারবেন। অতিথি প্রশিক্ষকগণ ভ্যাট ট্যাক্সসহ প্রতি ঘণ্টা তাত্ত্বিক ৪০০/-(চারশত) টাকা এবং ব্যবহারিক ৩৫০/-(তিনশত পঞ্চাশ) টাকা সম্মানী প্রাপ্য হবেন।',
        'অতিথি প্রশিক্ষক ও স্কিল্ড ওয়ার্কার বলতে নিয়মিত প্রশিক্ষক পদায়ন না হওয়া পর্যন্ত প্রশিক্ষণ কার্যক্রমে প্রয়োজনীয় যোগ্যতা ও অভিজ্ঞতা সম্পন্ন উপযুক্ত ব্যক্তিবর্গ এবং প্রশিক্ষণের প্রয়োজনে যে কোন আমন্ত্রিত প্রশিক্ষক ও স্কিল্ড ওয়ার্কারদেরকে বুঝাবে।',
        'আমন্ত্রিত অতিথি স্কিল্ড ওয়ার্কার ভ্যাট-ট্যাক্সসহ প্রতি ঘণ্টা ২৫০/-(দুইশত পঞ্চাশ) টাকা হিসেবে প্রাপ্য হবেন এবং একজন অতিথি স্কিল্ড ওয়ার্কার প্রতি মাসে সর্বোচ্চ ৮০ (আশি) টি ক্লাস নিতে পারবেন।',
        'টিটিসি/আইএমটি/পলিটেকনিক এর সংশ্লিষ্ট ট্রেডের অবসরপ্রাপ্ত প্রশিক্ষক এবং স্কিল্ড ওয়ার্কারগণ আবেদন করতে পারবেন।',
        'একাধিক যোগ্য প্রার্থীর ক্ষেত্রে প্রত্যেক কোর্সের মেধানুসারে প্যানেল করার ক্ষমতা কর্তৃপক্ষের থাকবে।',
        'পরীক্ষায় অংশগ্রহণের জন্য কোন প্রকার টিএ/ডিএ প্রদান করা হবে না।',
        'অতিথি প্রশিক্ষক পুল গঠন সংক্রান্ত কোন জটিলতা সৃষ্টি হলে কর্তৃপক্ষের সিদ্ধান্তই চূড়ান্ত বলে গণ্য হবে।',
        'কোন প্রকার তদবির প্রার্থীর অযোগ্যতা বলে বিবেচিত হবে।',
        'অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কার নিয়োজিতকরণ প্রক্রিয়া সম্পূর্ণ দৈনিক হাজিরার ভিত্তিতে এবং কোন কারণদর্শানো ব্যতিরেকে নিয়োজিতকরণ ও নিয়োজিত প্রক্রিয়া যেকোন পরিবর্তন/পরিমার্জন/সংশোধন/সম্পূর্ণ বাতিল করার ক্ষমতা কর্তৃপক্ষ সংরক্ষণ করেন।',
        'বিএমইটি কর্তৃক প্রয়োজনীয় আদেশ/অনুমোদন জারির পরিপ্রেক্ষিতে অতিথি প্রশিক্ষক/অতিথি স্কিল্ড ওয়ার্কার হিসেবে নিয়োগ কার্যকর হবে।',
        'ঘণ্টা ভিত্তিক অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ নিতান্তই সাময়িক এবং এই সাময়িক ব্যবস্থাপনার সাথে সংশ্লিষ্ট প্রতিষ্ঠানে তাদের নিয়োগের কোন সম্পর্ক নেই। দক্ষতা উন্নয়ন তহবিল পরিচালনা বোর্ড স্বতঃপ্রণোদিতভাবে বা ডিজি, বিএমইটি’র প্রস্তাবের প্রেক্ষিতে "অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ ও সম্মানী প্রদান নীতিমালা ২০২৫" পরিবর্তন/পরিমার্জন/সংশোধন/সম্পূর্ণ বাতিল করতে পারবে।',
      ],
      signatoryName: 'মোঃ আব্দুর রহিম',
      signatoryDesignation: 'অধ্যক্ষ',
      signatoryInstitute: 'কারিগরি প্রশিক্ষণ কেন্দ্র ফেঞ্চুগঞ্জ, সিলেট',
      signatoryDateLabel: '৩০/০৭/২০২৬',
      signatoryMobile: '01714-882739',
      signatoryEmail: 'fenchuganjttc2022@gmail.com',
      pdfUrl: '/assets/aistudio/_____________________02f2f93a.pdf',
      pdfFileName: 'Guest_Trainer_Skilled_Worker_Circular_453.pdf',
      active: true,
      createdAt: '৩০ জুলাই ২০২৬',
    },
  ];
}

function getSeedJobApps(): JobApplication[] {
  return [
    {
      id: 'ja-1',
      jobId: 'job-1',
      jobTitle: 'দক্ষ গাড়ি চালক ও অটোমেকানিক (হেভি ও লাইট)',
      company: 'সিলেট পরিবহন লিমিটেড',
      ttcRoll: 'DBP-102',
      applicantName: 'সাদেকুল ইসলাম',
      mobile: '01711223344',
      trade: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      experience: '২ বছর',
      notes: 'ফেঞ্চুগঞ্জ টিটিসি থেকে উত্তীর্ণ, বৈধ বিআরটিএ লাইসেন্স রয়েছে।',
      status: 'নিয়োগপ্রাপ্ত',
      appliedAt: '১৩ ডিসেম্বর ২০২৬',
    },
    {
      id: 'ja-2',
      jobId: 'job-3',
      jobTitle: 'ইলেকট্রিশিয়ান ও সোলার টেকনিশিয়ান',
      company: 'মেঘনা পাওয়ার অ্যান্ড এনার্জি সার্ভিসেস',
      ttcRoll: 'ELW-103',
      applicantName: 'রিয়াজ উদ্দিন',
      mobile: '01855667788',
      trade: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      experience: '১–২ বছর',
      notes: 'সোলার ইনভার্টার ও হাউস ওয়্যারিংয়ে প্র্যাকটিক্যাল দক্ষতা সম্পন্ন।',
      status: 'শর্টলিস্টেড',
      appliedAt: '১৪ ডিসেম্বর ২০২৬',
    },
  ];
}

function getSeedEmployerRequests(): EmployerJobRequest[] {
  return [
    {
      id: 'er-1',
      company: 'সী-পালস রিসোর্ট অ্যান্ড ট্রান্সপোর্ট',
      contactPerson: 'মাহমুদুল হাসান (এইচআর ম্যানেজার)',
      contactMobile: '01844556677',
      contactEmail: 'hr@seapulse-example.com',
      title: 'পর্যটন শাটল ড্রাইভার (মাইক্রোবাস)',
      location: 'ফেঞ্চুগঞ্জ, সিলেট',
      category: 'ড্রাইভিং ও অটোমোবাইল',
      jobType: 'ফুল-টাইম',
      salary: '২০,০০০ – ২৬,০০০ টাকা',
      vacancies: 4,
      deadline: '২০২৭-০২-০৫',
      requiredCourse: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      description: 'পর্যটকদের পরিবহনের জন্য নম্র, ভদ্র ও টিটিসি প্রশিক্ষিত মাইক্রোবাস চালক আবশ্যক।',
      submittedAt: '১৪ ডিসেম্বর ২০২৬',
    },
  ];
}

function getSeedCertificates(): CertificateRecord[] {
  return [
    {
      id: 'cert-1',
      certNo: 'TTC-RMU-2026-001',
      traineeRef: 'ELW-103',
      traineeNameBn: 'রিয়াজ উদ্দিন',
      traineeNameEn: 'RIAZ UDDIN',
      fatherNameBn: 'মোঃ জসিম উদ্দিন',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      level: 'NTVQF Level-1',
      issueDate: '2026-12-10',
      grade: 'Competent (A+)',
      status: 'সক্রিয়',
      remarks: 'আবাসিক ও সোলার সিস্টেম প্র্যাকটিক্যালে উত্তীর্ণ।',
      createdAt: '10-Dec-2026 03:30 PM',
    },
    {
      id: 'cert-2',
      certNo: 'TTC-RMU-2026-002',
      traineeRef: 'DBP-102',
      traineeNameBn: 'সাদেকুল ইসলাম',
      traineeNameEn: 'SADEKUL ISLAM',
      fatherNameBn: 'নুরুল হক',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      level: 'NTVQF Level-1',
      issueDate: '2026-12-11',
      grade: 'Competent (A)',
      status: 'সক্রিয়',
      remarks: 'বিআরটিএ পেশাদার ড্রাইভিং টেস্ট ও ইঞ্জিন মেইনটেন্যান্স সম্পন্ন।',
      createdAt: '11-Dec-2026 01:15 PM',
    },
    {
      id: 'cert-3',
      certNo: 'TTC-RMU-2026-003',
      traineeRef: 'WLD-104',
      traineeNameBn: 'কামরুল হাসান',
      traineeNameEn: 'KAMRUL HASAN',
      fatherNameBn: 'আব্দুল মালেক',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      level: 'NTVQF Level-2',
      issueDate: '2026-12-12',
      grade: 'Competent (A+)',
      status: 'সক্রিয়',
      remarks: '4G এবং 6G পাইপ ওয়েল্ডিং দক্ষতা মূল্যায়নে উত্তীর্ণ।',
      createdAt: '12-Dec-2026 04:45 PM',
    },
  ];
}

function getSeedFaculty(): FacultyMember[] {
  return [
    {
      id: 'fac-1',
      nameBn: 'প্রকৌশলী মোঃ কামরুজ্জামান',
      nameEn: 'Engr. Md. Kamruzzaman',
      designation: 'অধ্যক্ষ',
      department: 'প্রশাসন',
      qualification: 'বিএসসি ইন মেকানিক্যাল ইঞ্জিনিয়ারিং (চুয়েট)',
      phone: '01811000101',
      email: 'principal@fenchuganjttc.example.org',
      joiningDate: '2022-03-15',
      status: 'কর্মরত',
      bio: 'কারিগরি শিক্ষা ও দক্ষতা উন্নয়ন ব্যবস্থাপনায় ১৫ বছরের অভিজ্ঞতা।',
      showOnPublic: true,
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'fac-2',
      nameBn: 'মোহাম্মদ সাইফুল ইসলাম',
      nameEn: 'Mohammad Saiful Islam',
      designation: 'চিফ ইনস্ট্রাক্টর',
      department: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      courseId: 'driving-auto',
      qualification: 'ডিপ্লোমা ইন অটোমোবাইল ইঞ্জিনিয়ারিং · বিআরটিএ মাস্টার ট্রেইনার',
      phone: '01811000102',
      email: 'driving@fenchuganjttc.example.org',
      joiningDate: '2023-01-10',
      status: 'কর্মরত',
      bio: 'অটোমোবাইল ইঞ্জিন ডায়াগনস্টিক ও সেফ ড্রাইভিং প্রশিক্ষণে ১১ বছরের অভিজ্ঞতা।',
      showOnPublic: true,
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'fac-3',
      nameBn: 'তানভীর আহমেদ চৌধুরী',
      nameEn: 'Tanvir Ahmed Chowdhury',
      designation: 'ইনস্ট্রাক্টর',
      department: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      courseId: 'electrical-wiring',
      qualification: 'ডিপ্লোমা ইন ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং · NTVQF Assessor',
      phone: '01811000103',
      email: 'electrical@fenchuganjttc.example.org',
      joiningDate: '2023-07-01',
      status: 'কর্মরত',
      bio: 'সোলার পিভি ইনস্টলেশন ও ইন্ডাস্ট্রিয়াল মোটর কন্ট্রোল বিশেষজ্ঞ।',
      showOnPublic: true,
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'fac-4',
      nameBn: 'মোঃ রফিকুল ইসলাম',
      nameEn: 'Md. Rafiqul Islam',
      designation: 'জুনিয়র ইনস্ট্রাক্টর',
      department: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      courseId: 'welding-fab',
      qualification: 'ডিপ্লোমা ইন মেকানিক্যাল · আন্তর্জাতিক 6G সার্টিফাইড ওয়েল্ডার',
      phone: '01811000104',
      email: 'welding@fenchuganjttc.example.org',
      joiningDate: '2024-02-12',
      status: 'কর্মরত',
      bio: 'শিপইয়ার্ড ও ওভারসিজ প্রজেক্টে 4G/6G পাইপ ওয়েল্ডিং প্রশিক্ষক।',
      showOnPublic: true,
      createdAt: '01-Dec-2026 09:00 AM',
    },
    {
      id: 'fac-5',
      nameBn: 'মিনহাজুর রহমান ইরফান',
      nameEn: 'Minhajur Rahman Irfan',
      designation: 'আইটি ও কম্পিউটার প্রশিক্ষক',
      department: 'কম্পিউটার অফিস অ্যাপ্লিকেশন',
      courseId: 'computer-office',
      qualification: 'বিএসসি ইন সিএসই · পোর্টাল ও ডেটাবেস সমন্বয়ক',
      phone: '01886210305',
      email: 'it@fenchuganjttc.example.org',
      joiningDate: '2024-05-01',
      status: 'কর্মরত',
      bio: 'ডিজিটাল অফিস ম্যানেজমেন্ট, অনলাইন ভর্তি পোর্টাল ও আইটি সহায়তা পরিচালনা।',
      showOnPublic: true,
      createdAt: '01-Dec-2026 09:00 AM',
    },
  ];
}

function getSeedSupportPresetQa(): SupportPresetQa[] {
  const now = '15-Dec-2026 10:00 AM';
  return [
    {
      id: 'pqa-1',
      question: 'কীভাবে অনলাইনে ভর্তি আবেদন করব?',
      answer:
        'পোর্টালের "অনলাইন আবেদন" পেজে গিয়ে পছন্দের কোর্স ও ব্যাচ নির্বাচন করে আপনার নাম, পিতা-মাতার নাম, জন্মতারিখ, NID/জন্মনিবন্ধন, মোবাইল নম্বর ও ছবি দিয়ে ফরমটি পূরণ করুন। জমা দেওয়ার পর প্রাপ্ত রোল নম্বর সংরক্ষণ করুন এবং আবেদনপত্রটি প্রিন্ট করে রাখুন।',
      category: 'ভর্তি ও আবেদন',
      linkLabel: 'অনলাইন আবেদন করুন',
      linkPath: '/apply',
      order: 1,
      active: true,
      createdAt: now,
    },
    {
      id: 'pqa-2',
      question: 'ভর্তি ফি, কোর্সের মেয়াদ ও বয়সের সীমা কত?',
      answer:
        'সরকারি বিএমইটি/টিটিসি নিয়মিত ও প্রকল্পভিত্তিক কোর্সে অনলাইন আবেদন সম্পূর্ণ ফ্রি। কোর্সভেদে মেয়াদ, শিফট ও নির্ধারিত ফি ভিন্ন হতে পারে — চলমান প্রতিটি কোর্স ও ব্যাচের বিস্তারিত ফি ও বয়সের সীমা "কোর্স ও ব্যাচ" তালিকা থেকে দেখতে পারবেন।',
      category: 'ফি ও মেয়াদ',
      linkLabel: 'চলমান কোর্স দেখুন',
      linkPath: '/#coursesSection',
      order: 2,
      active: true,
      createdAt: now,
    },
    {
      id: 'pqa-3',
      question: 'আবেদনের পর অফিসে কী কী কাগজপত্র জমা দিতে হবে?',
      answer:
        'অনলাইন আবেদন সম্পন্ন করার পর নিম্নোক্ত কাগজপত্র একাডেমিক ভবনের নিচতলায় (তথ্য কেন্দ্র) জমা দিতে হবে:\n- প্রিন্ট করা আবেদনপত্র\n- ২ কপি সদ্য তোলা পাসপোর্ট সাইজের ছবি\n- NID বা জন্মনিবন্ধন সনদের ফটোকপি\n- শিক্ষাগত যোগ্যতার সনদের ফটোকপি\n- প্রযোজ্য ক্ষেত্রে পাসপোর্ট বা ড্রাইভিং লাইসেন্সের ফটোকপি',
      category: 'ভর্তি ও আবেদন',
      linkLabel: 'আবেদনপত্র ডাউনলোড',
      linkPath: '/download',
      order: 3,
      active: true,
      createdAt: now,
    },
    {
      id: 'pqa-4',
      question: 'প্রবেশপত্র ও ভর্তি পরীক্ষার ফলাফল কীভাবে দেখব?',
      answer:
        'হোম পেজের "আবেদনপত্র ও প্রবেশপত্র ডাউনলোড" অংশে অথবা ফলাফল পেজে আপনার রোল নম্বর/NID ও আবেদনে ব্যবহৃত মোবাইল নম্বর দিয়ে স্ট্যাটাস যাচাই করুন। নির্বাচিত হলে সাথে সাথে প্রবেশপত্র ডাউনলোড করা যাবে।',
      category: 'পরীক্ষা ও ফলাফল',
      linkLabel: 'ফলাফল দেখুন',
      linkPath: '/results',
      order: 4,
      active: true,
      createdAt: now,
    },
    {
      id: 'pqa-5',
      question: 'প্রশিক্ষণ সনদ কি দেশে ও বিদেশে বৈধ? কীভাবে যাচাই করব?',
      answer:
        'হ্যাঁ, সফলভাবে প্রশিক্ষণ সম্পন্নকারীদের BMET / BTEB / NSDA মানদণ্ডে সরকারি সনদ প্রদান করা হয়, যা দেশে ও বিদেশে কর্মসংস্থানের জন্য বৈধ। পোর্টালের "সনদ যাচাই" সেকশনে সনদ নম্বর লিখে সরাসরি যাচাই করতে পারবেন।',
      category: 'সনদপত্র',
      linkLabel: 'সনদ যাচাই করুন',
      linkPath: '/support?tab=verify',
      order: 5,
      active: true,
      createdAt: now,
    },
    {
      id: 'pqa-6',
      question: 'তালিকায় আমার প্রশ্ন নেই — কীভাবে যোগাযোগ করব?',
      answer:
        'সরাসরি অফিস সময়ে ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্রের তথ্য কেন্দ্রে ফোন করতে পারেন অথবা পোর্টালের "হেল্পডেস্ক টিকিট" অংশে আপনার বিস্তারিত প্রশ্ন লিখে জমা দিন। সংশ্লিষ্ট কর্মকর্তা দ্রুত উত্তর দেবেন।',
      category: 'যোগাযোগ ও সহায়তা',
      linkLabel: 'হেল্পডেস্ক টিকিট খুলুন',
      linkPath: '/support?tab=ticket',
      order: 6,
      active: true,
      createdAt: now,
    },
  ];
}

function getSeedTickets(): SupportTicket[] {
  return [
    {
      id: 'tkt-1',
      ticketNo: 'TKT-101',
      applicantName: 'জাহিদুল ইসলাম',
      mobile: '01611223344',
      refNo: 'DBP-105',
      category: 'ভর্তি ও প্রবেশপত্র',
      subject: 'প্রবেশপত্র ও পরীক্ষার তারিখ জানতে চাই',
      message: 'আমি বিকাল শিফটে ড্রাইভিং কোর্সে আবেদন করেছি। আমার আবেদনটি বর্তমানে অপেক্ষমাণ দেখাচ্ছে, কবে নাগাদ প্রবেশপত্র পাব?',
      priority: 'উচ্চ',
      status: 'প্রক্রিয়াধীন',
      adminReply: 'আপনার আবেদন যাচাই তালিকায় রয়েছে। আগামী সপ্তাহে বাছাই তালিকা প্রকাশ হলে পোর্টাল থেকেই প্রবেশপত্র ডাউনলোড করতে পারবেন।',
      assignedTo: 'মিনহাজুর রহমান ইরফান',
      createdAt: '14-Dec-2026 10:15 AM',
      updatedAt: '14-Dec-2026 11:00 AM',
    },
    {
      id: 'tkt-2',
      ticketNo: 'TKT-102',
      applicantName: 'রিয়াজ উদ্দিন',
      mobile: '01855667788',
      refNo: 'ELW-103',
      category: 'সনদপত্র',
      subject: 'চাকরির আবেদনের জন্য সনদ নম্বর প্রয়োজন',
      message: 'আমি মেঘনা পাওয়ারের চাকরিতে আবেদন করতে চাই। আমার অনলাইন সনদ যাচাই নম্বরটি একটু জানিয়ে দিলে উপকৃত হব।',
      priority: 'সাধারণ',
      status: 'সমাধানকৃত',
      adminReply: 'আপনার সনদ নম্বর TTC-RMU-2026-001 ইতিমধ্যে ইস্যু হয়েছে। পোর্টালের সনদ যাচাই সেকশন থেকে যাচাই করতে পারবেন।',
      assignedTo: 'তানভীর আহমেদ চৌধুরী',
      createdAt: '12-Dec-2026 02:20 PM',
      updatedAt: '12-Dec-2026 04:10 PM',
    },
    {
      id: 'tkt-3',
      ticketNo: 'TKT-103',
      applicantName: 'নুরুল আমিন',
      mobile: '01822334455',
      category: 'তথ্য সংশোধন',
      subject: 'বয়সসীমা ও পাসপোর্ট সংক্রান্ত প্রশ্ন',
      message: 'ইলেকট্রিক্যাল কোর্সে ভর্তির জন্য পাসপোর্ট থাকা কি বাধ্যতামূলক, নাকি শুধু NID দিয়ে আবেদন করা যাবে?',
      priority: 'সাধারণ',
      status: 'খোলা',
      createdAt: '14-Dec-2026 09:45 AM',
      updatedAt: '14-Dec-2026 09:45 AM',
    },
  ];
}

function clampMarkScore(val: unknown, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.min(max, Math.max(0, Math.round(num)));
}

function computeMarkOutcome(
  written: number,
  practical: number,
  viva: number,
  attendance: number
): {
  writtenMarks: number;
  practicalMarks: number;
  vivaMarks: number;
  attendanceMarks: number;
  totalMarks: number;
  grade: ResultGrade;
  passed: boolean;
} {
  const writtenMarks = clampMarkScore(written, 30);
  const practicalMarks = clampMarkScore(practical, 50);
  const vivaMarks = clampMarkScore(viva, 10);
  const attendanceMarks = clampMarkScore(attendance, 10);
  const totalMarks = writtenMarks + practicalMarks + vivaMarks + attendanceMarks;

  let grade: ResultGrade = 'Not Yet Competent (F)';
  let passed = false;
  if (totalMarks >= 80) {
    grade = 'Competent (A+)';
    passed = true;
  } else if (totalMarks >= 70) {
    grade = 'Competent (A)';
    passed = true;
  } else if (totalMarks >= 60) {
    grade = 'Competent (B)';
    passed = true;
  } else if (totalMarks >= 50) {
    grade = 'Pass';
    passed = true;
  }

  return {
    writtenMarks,
    practicalMarks,
    vivaMarks,
    attendanceMarks,
    totalMarks,
    grade,
    passed,
  };
}

function getSeedMarks(): StudentMarkRecord[] {
  return [
    {
      id: 'mrk-1',
      traineeRef: 'ELW-103',
      traineeNameBn: 'রিয়াজ উদ্দিন',
      traineeNameEn: 'RIAZ UDDIN',
      fatherNameBn: 'মোঃ জসিম উদ্দিন',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'সকাল শিফট',
      ...computeMarkOutcome(26, 44, 9, 9),
      published: true,
      remarks: 'আবাসিক ও সোলার প্র্যাকটিক্যাল মূল্যায়নে উত্তীর্ণ।',
      updatedAt: '10-Dec-2026 03:00 PM',
    },
    {
      id: 'mrk-2',
      traineeRef: 'DBP-102',
      traineeNameBn: 'সাদেকুল ইসলাম',
      traineeNameEn: 'SADEKUL ISLAM',
      fatherNameBn: 'নুরুল হক',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'বিকাল শিফট',
      ...computeMarkOutcome(22, 39, 8, 8),
      published: true,
      remarks: 'ড্রাইভিং টেস্ট ও ইঞ্জিন সার্ভিসিং সম্পন্ন।',
      updatedAt: '11-Dec-2026 12:30 PM',
    },
    {
      id: 'mrk-3',
      traineeRef: 'WLD-104',
      traineeNameBn: 'কামরুল হাসান',
      traineeNameEn: 'KAMRUL HASAN',
      fatherNameBn: 'আব্দুল মালেক',
      courseId: 'welding-fab',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'সকাল শিফট',
      ...computeMarkOutcome(24, 43, 8, 9),
      published: true,
      remarks: '4G ও 6G পাইপ ওয়েল্ডিং প্র্যাকটিক্যালে উত্তীর্ণ।',
      updatedAt: '12-Dec-2026 04:15 PM',
    },
    {
      id: 'mrk-4',
      traineeRef: 'DBP-101',
      traineeNameBn: 'মোহাম্মদ তারেকুল ইসলাম',
      traineeNameEn: 'MOHAMMAD TAREKUL ISLAM',
      fatherNameBn: 'মোহাম্মদ নুরুল আলম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchId: 'batch-drv-2701',
      batchTitle: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      shift: 'সকাল শিফট',
      ...computeMarkOutcome(21, 36, 7, 9),
      published: false,
      remarks: 'মধ্যবর্তী মূল্যায়ন নম্বর সংরক্ষিত।',
      updatedAt: '14-Dec-2026 10:45 AM',
    },
  ];
}

function normalizeAdmissionResultStatus(
  raw: unknown,
  totalScore: number
): AdmissionExamResultStatus {
  if (raw === 'নির্বাচিত (Merit)' || raw === 'অপেক্ষমাণ (Waiting)' || raw === 'অকৃতকার্য') {
    return raw;
  }
  if (totalScore >= 60) return 'নির্বাচিত (Merit)';
  if (totalScore >= 40) return 'অপেক্ষমাণ (Waiting)';
  return 'অকৃতকার্য';
}

function computeAdmissionOutcome(
  written: number,
  viva: number,
  explicitStatus?: unknown
): {
  writtenScore: number;
  practicalVivaScore: number;
  totalScore: number;
  resultStatus: AdmissionExamResultStatus;
} {
  const writtenScore = clampMarkScore(written, 50);
  const practicalVivaScore = clampMarkScore(viva, 50);
  const totalScore = writtenScore + practicalVivaScore;
  const resultStatus = normalizeAdmissionResultStatus(explicitStatus, totalScore);
  return {
    writtenScore,
    practicalVivaScore,
    totalScore,
    resultStatus,
  };
}

function recomputeAdmissionMeritRanks(
  list: AdmissionExamResultRecord[]
): AdmissionExamResultRecord[] {
  const groups = new Map<string, AdmissionExamResultRecord[]>();
  for (const rec of list) {
    const groupKey =
      rec.batchId || rec.batchTitle || rec.courseId || rec.courseName || 'default';
    const arr = groups.get(groupKey) || [];
    arr.push(rec);
    groups.set(groupKey, arr);
  }

  const rankById = new Map<string, number | undefined>();
  for (const arr of groups.values()) {
    const passing = arr
      .filter((r) => r.resultStatus !== 'অকৃতকার্য' && r.totalScore >= 40)
      .sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.writtenScore !== a.writtenScore) return b.writtenScore - a.writtenScore;
        return a.applicantRef.localeCompare(b.applicantRef);
      });
    passing.forEach((rec, idx) => {
      rankById.set(rec.id, idx + 1);
    });
  }

  return list.map((rec) => ({
    ...rec,
    meritRank:
      rec.resultStatus === 'অকৃতকার্য' || rec.totalScore < 40
        ? undefined
        : rankById.get(rec.id),
  }));
}

function getSeedAdmissionResults(): AdmissionExamResultRecord[] {
  const raw: AdmissionExamResultRecord[] = [
    {
      id: 'admres-1',
      applicantRef: 'DBP-101',
      applicantNameBn: 'মোহাম্মদ তারেকুল ইসলাম',
      applicantNameEn: 'MOHAMMAD TAREKUL ISLAM',
      fatherNameBn: 'মোহাম্মদ নুরুল আলম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchId: 'batch-drv-2701',
      batchTitle: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      shift: 'সকাল শিফট',
      ...computeAdmissionOutcome(43, 41, 'নির্বাচিত (Merit)'),
      published: true,
      remarks: 'মেধাতালিকায় প্রথম — কাগজপত্র যাচাই সম্পন্ন।',
      updatedAt: '14-Dec-2026 11:00 AM',
    },
    {
      id: 'admres-2',
      applicantRef: 'DBP-105',
      applicantNameBn: 'মোঃ সাইফুল ইসলাম',
      applicantNameEn: 'MD. SAIFUL ISLAM',
      fatherNameBn: 'নজরুল ইসলাম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchId: 'batch-drv-2701',
      batchTitle: 'ব্যাচ-০১ (জানুয়ারি–মার্চ ২০২৭)',
      shift: 'বিকাল শিফট',
      ...computeAdmissionOutcome(30, 28, 'অপেক্ষমাণ (Waiting)'),
      published: true,
      remarks: 'অপেক্ষমাণ তালিকায় ২য় — আসন শূন্য সাপেক্ষে সুযোগ।',
      updatedAt: '14-Dec-2026 11:05 AM',
    },
    {
      id: 'admres-3',
      applicantRef: 'DBP-102',
      applicantNameBn: 'সাদেকুল ইসলাম',
      applicantNameEn: 'SADEKUL ISLAM',
      fatherNameBn: 'নুরুল হক',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'বিকাল শিফট',
      ...computeAdmissionOutcome(40, 39, 'নির্বাচিত (Merit)'),
      published: true,
      remarks: 'ভর্তি পরীক্ষায় উত্তীর্ণ ও নির্বাচিত।',
      updatedAt: '10-Oct-2026 02:30 PM',
    },
    {
      id: 'admres-4',
      applicantRef: 'ELW-103',
      applicantNameBn: 'রিয়াজ উদ্দিন',
      applicantNameEn: 'RIAZ UDDIN',
      fatherNameBn: 'মোঃ জসিম উদ্দিন',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'সকাল শিফট',
      ...computeAdmissionOutcome(45, 44, 'নির্বাচিত (Merit)'),
      published: true,
      remarks: 'সর্বোচ্চ নম্বরপ্রাপ্ত (মেধাক্রম ১)।',
      updatedAt: '10-Oct-2026 02:35 PM',
    },
    {
      id: 'admres-5',
      applicantRef: 'WLD-104',
      applicantNameBn: 'কামরুল হাসান',
      applicantNameEn: 'KAMRUL HASAN',
      fatherNameBn: 'আব্দুল মালেক',
      courseId: 'welding-fab',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      batchTitle: 'অক্টোবর–ডিসেম্বর ২০২৬',
      shift: 'সকাল শিফট',
      ...computeAdmissionOutcome(41, 40, 'নির্বাচিত (Merit)'),
      published: true,
      remarks: 'ভর্তি পরীক্ষায় উত্তীর্ণ ও নির্বাচিত।',
      updatedAt: '10-Oct-2026 02:40 PM',
    },
  ];
  return recomputeAdmissionMeritRanks(raw);
}

function sanitizeRollArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((x) => normalizeRef(String(x || '')))
    .filter(Boolean)
    .slice(0, 200);
}

function sanitizeInstructionsArray(input: unknown): AdmissionNoticeInstruction[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const obj = item as { label?: unknown; text?: unknown };
      return {
        label: String(obj.label || '').trim(),
        text: String(obj.text || '').trim(),
      };
    })
    .filter((x) => x.label || x.text)
    .slice(0, 12);
}

function getSeedAdmissionNotices(): AdmissionNoticeSheet[] {
  return [
    {
      id: 'admnot-1',
      batchId: 'batch-drv-2701',
      courseId: 'driving-auto',
      courseTitle: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      projectTitle: 'দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান',
      memoNo: '৪৯.০১.২২৬৬.০০৩.১৮.২৬/৫১৫',
      noticeDateBn: '২৬-১০-২০২৬ খ্রি.',
      officeHeadline: 'অধ্যক্ষের কার্যালয়',
      officeContactLine: 'ওয়েব: www.fenchuganjttc.gov.bd, ফেসবুক: fb.com/fenchuganjttc',
      leftSloganLine1: 'দক্ষতা নিয়ে যাবো বিদেশ',
      leftSloganLine2: 'রেমিটেন্স দিয়ে গড়ব স্বদেশ',
      introText:
        'অদ্য ২৬-১০-২০২৬ খ্রি. তারিখে “দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান” শীর্ষক প্রকল্পের আওতায় অত্র প্রতিষ্ঠানে "ড্রাইভিং উইথ অটোমেকানিক্স" কোর্সে ভর্তির লক্ষ্যে অনুষ্ঠিত ভর্তি পরীক্ষা ও ভর্তি কমিটির সুপারিশের ভিত্তিতে নিম্নলিখিত রোল নম্বরধারী প্রার্থীদের চূড়ান্তভাবে নির্বাচিত ঘোষণা করা হলোঃ',
      morningMeritRolls: ['DBP-101'],
      morningWaitingRolls: [],
      afternoonMeritRolls: ['DBP-102'],
      afternoonWaitingRolls: ['DBP-105'],
      instructions: [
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
      ],
      principalName: 'মোঃ শাহ জালাল',
      principalDesignation: 'অধ্যক্ষ',
      ccList: [
        '১. পরিচালক, প্রশিক্ষণ পরিচালনা, বিএমইটি, ঢাকা।',
        '২. প্রকল্প পরিচালক, “দেশ-বিদেশে কর্মসংস্থানের জন্য ড্রাইভিং প্রশিক্ষণ প্রদান” শীর্ষক প্রকল্প, বিএমইটি, ঢাকা।',
        '৩. ইনচার্জ, অত্র প্রতিষ্ঠান।',
        '৪. নোটিশ বোর্ড / আইটি শাখা, অত্র প্রতিষ্ঠান (ওয়েবসাইট ও ফেসবুক পেজে প্রকাশের অনুরোধসহ)।',
        '৫. অফিস নথি।',
      ],
      published: true,
      updatedAt: '14-Dec-2026 11:20 AM',
    },
  ];
}

function getSeedSmsConfig(): SmsAutomationConfig {
  return {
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
}

function normalizePaymentRecord(p: PaymentRecord): PaymentRecord {
  const reconciliationStatus: PaymentReconciliationStatus =
    p.reconciliationStatus ||
    (p.status === 'পরিশোধিত' || p.status === 'মওকুফ (সরকারি)' ? 'যাচাইকৃত' : 'অপেক্ষমাণ');
  return {
    ...p,
    reconciliationStatus,
    reconciledAt:
      p.reconciledAt || (reconciliationStatus === 'যাচাইকৃত' ? p.paidAt : undefined),
    reconciledBy:
      p.reconciledBy ||
      (reconciliationStatus === 'যাচাইকৃত' ? p.verifiedBy || 'Automated Gateway' : undefined),
  };
}

function getSeedPayments(): PaymentRecord[] {
  return [
    {
      id: 'pay-1',
      trxId: 'BK261210A41',
      applicantRef: 'DBP-101',
      applicantNameBn: 'মোহাম্মদ তারেকুল ইসলাম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      mobile: '01812345678',
      amount: 500,
      method: 'bKash',
      payerMobile: '01812345678',
      purpose: 'ভর্তি ও নিবন্ধন ফি',
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: '10-Dec-2026 11:06 AM',
      reconciledBy: 'bKash Merchant Webhook',
      reconciliationNote: 'স্বয়ংক্রিয় গেটওয়ে ও মার্চেন্ট লেজার মিল সম্পন্ন',
      smsSent: true,
      paidAt: '10-Dec-2026 11:05 AM',
      verifiedBy: 'Automated Gateway (Simulation)',
    },
    {
      id: 'pay-2',
      trxId: 'NG261212B82',
      applicantRef: 'ELW-103',
      applicantNameBn: 'রিয়াজ উদ্দিন',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      mobile: '01855667788',
      amount: 300,
      method: 'Nagad',
      payerMobile: '01855667788',
      purpose: 'ভর্তি ও নিবন্ধন ফি',
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: '12-Dec-2026 11:41 AM',
      reconciledBy: 'Nagad Settlement Check',
      reconciliationNote: 'মার্চেন্ট স্টেটমেন্টের সাথে সমন্বয়কৃত',
      smsSent: true,
      paidAt: '12-Dec-2026 11:40 AM',
      verifiedBy: 'Automated Gateway (Simulation)',
    },
    {
      id: 'pay-3',
      trxId: 'RC261213R19',
      applicantRef: 'DBP-102',
      applicantNameBn: 'সাদেকুল ইসলাম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      mobile: '01711223344',
      amount: 500,
      method: 'Rocket',
      payerMobile: '01711223344',
      purpose: 'ভর্তি ও নিবন্ধন ফি',
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: '13-Dec-2026 03:15 PM',
      reconciledBy: 'DBBL Rocket API Sync',
      reconciliationNote: 'রকেট ট্রানজেকশন আইডি ও ফি যাচাই সম্পন্ন',
      smsSent: true,
      paidAt: '13-Dec-2026 03:12 PM',
      verifiedBy: 'TTC Accounts Office',
    },
    {
      id: 'pay-4',
      trxId: 'RC261214R54',
      applicantRef: 'WLD-104',
      applicantNameBn: 'কামরুল হাসান',
      courseId: 'welding-fab',
      courseName: 'ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G)',
      mobile: '01911223344',
      amount: 350,
      method: 'Rocket',
      payerMobile: '01911223344',
      purpose: 'প্রশিক্ষণ সনদ ও ব্যবহারিক ফি',
      status: 'অপেক্ষমাণ',
      reconciliationStatus: 'অপেক্ষমাণ',
      reconciliationNote: 'রকেট মার্চেন্ট স্টেটমেন্টের সাথে ক্রস-চেক অপেক্ষমাণ',
      smsSent: false,
      paidAt: '14-Dec-2026 01:20 PM',
      verifiedBy: 'Pending Verification',
    },
    {
      id: 'pay-5',
      trxId: 'BK261214B90',
      applicantRef: 'DBP-105',
      applicantNameBn: 'জাহিদুল ইসলাম',
      courseId: 'driving-auto',
      courseName: 'ড্রাইভিং উইথ অটোমেকানিক্স',
      mobile: '01611223344',
      amount: 500,
      method: 'bKash',
      payerMobile: '01611223344',
      purpose: 'ভর্তি ও নিবন্ধন ফি',
      status: 'অপেক্ষমাণ',
      reconciliationStatus: 'অপেক্ষমাণ',
      reconciliationNote: 'আবেদনকারী বিকাশ TrxID জমা দিয়েছে — যাচাই অপেক্ষমাণ',
      smsSent: false,
      paidAt: '14-Dec-2026 04:05 PM',
      verifiedBy: 'Applicant Submitted TrxID',
    },
    {
      id: 'pay-6',
      trxId: 'NG261214N33',
      applicantRef: 'ELW-103',
      applicantNameBn: 'রিয়াজ উদ্দিন',
      courseId: 'electrical-wiring',
      courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার',
      mobile: '01855667788',
      amount: 250,
      method: 'Nagad',
      payerMobile: '01855667789',
      purpose: 'ব্যবহারিক পরীক্ষা ফি',
      status: 'অপেক্ষমাণ',
      reconciliationStatus: 'অমিল / রিভিউ',
      reconciliationNote: 'নির্ধারিত ৩০০ টাকার স্থলে ২৫০ টাকা প্রেরণ ও ভিন্ন প্রেরক নম্বর — রিভিউ প্রয়োজন',
      smsSent: false,
      paidAt: '14-Dec-2026 04:45 PM',
      verifiedBy: 'Reconciliation Flag',
    },
  ];
}

function getSeedSmsLogs(): SmsNotificationRecord[] {
  const m1 =
    'অভিনন্দন মোহাম্মদ তারেকুল ইসলাম! ফেঞ্চুগঞ্জ টিটিসি-তে ড্রাইভিং উইথ অটোমেকানিক্স ভর্তি পরীক্ষার মেধাতালিকায় আপনি নির্বাচিত (মেধাক্রম #1) হয়েছেন। রোল: DBP-101।';
  const m2 =
    'ফেঞ্চুগঞ্জ টিটিসি পেমেন্ট নিশ্চিত: মোহাম্মদ তারেকুল ইসলাম (রোল: DBP-101), ড্রাইভিং উইথ অটোমেকানিক্স-এর ফি ৳500 (bKash) সফলভাবে পরিশোধিত হয়েছে। TrxID: BK261210A41।';
  const m3 =
    'সুখবর রিয়াজ উদ্দিন! ফেঞ্চুগঞ্জ টিটিসি-তে ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার কোর্সে আপনি প্রাথমিকভাবে নির্বাচিত হয়েছেন। রোল: ELW-103। প্রবেশপত্র ডাউনলোড করুন।';
  const m4 =
    'ফেঞ্চুগঞ্জ টিটিসি পেমেন্ট নিশ্চিত: রিয়াজ উদ্দিন (রোল: ELW-103), ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার-এর ফি ৳300 (Nagad) সফলভাবে পরিশোধিত হয়েছে। TrxID: NG261212B82।';

  return [
    {
      id: 'sms-1',
      smsId: 'SMS-20261214-01',
      recipientRef: 'DBP-101',
      recipientName: 'মোহাম্মদ তারেকুল ইসলাম',
      mobile: '01812345678',
      eventType: 'merit_published',
      eventLabelBn: 'মেধাতালিকা প্রকাশ',
      senderId: 'FENCHUGANJ-TTC',
      gatewayName: 'TTC SMS Gateway (Simulation)',
      message: m1,
      charCount: m1.length,
      segments: Math.max(1, Math.ceil(m1.length / 70)),
      status: 'Delivered (Simulated)',
      sentAt: '14-Dec-2026 11:02 AM',
      autoTriggered: true,
    },
    {
      id: 'sms-2',
      smsId: 'SMS-20261210-02',
      recipientRef: 'DBP-101',
      recipientName: 'মোহাম্মদ তারেকুল ইসলাম',
      mobile: '01812345678',
      eventType: 'payment_confirmed',
      eventLabelBn: 'পেমেন্ট কনফার্মেশন',
      senderId: 'FENCHUGANJ-TTC',
      gatewayName: 'TTC SMS Gateway (Simulation)',
      message: m2,
      charCount: m2.length,
      segments: Math.max(1, Math.ceil(m2.length / 70)),
      status: 'Delivered (Simulated)',
      trxId: 'BK261210A41',
      amount: 500,
      sentAt: '10-Dec-2026 11:05 AM',
      autoTriggered: true,
    },
    {
      id: 'sms-3',
      smsId: 'SMS-20261212-03',
      recipientRef: 'ELW-103',
      recipientName: 'রিয়াজ উদ্দিন',
      mobile: '01855667788',
      eventType: 'admission_selected',
      eventLabelBn: 'ভর্তি নির্বাচিত',
      senderId: 'FENCHUGANJ-TTC',
      gatewayName: 'TTC SMS Gateway (Simulation)',
      message: m3,
      charCount: m3.length,
      segments: Math.max(1, Math.ceil(m3.length / 70)),
      status: 'Delivered (Simulated)',
      sentAt: '12-Dec-2026 11:20 AM',
      autoTriggered: true,
    },
    {
      id: 'sms-4',
      smsId: 'SMS-20261212-04',
      recipientRef: 'ELW-103',
      recipientName: 'রিয়াজ উদ্দিন',
      mobile: '01855667788',
      eventType: 'payment_confirmed',
      eventLabelBn: 'পেমেন্ট কনফার্মেশন',
      senderId: 'FENCHUGANJ-TTC',
      gatewayName: 'TTC SMS Gateway (Simulation)',
      message: m4,
      charCount: m4.length,
      segments: Math.max(1, Math.ceil(m4.length / 70)),
      status: 'Delivered (Simulated)',
      trxId: 'NG261212B82',
      amount: 300,
      sentAt: '12-Dec-2026 11:40 AM',
      autoTriggered: true,
    },
  ];
}

const SMS_EVENT_LABELS: Record<SmsEventType, string> = {
  application_submitted: 'আবেদন নিশ্চিতকরণ',
  admission_selected: 'ভর্তি নির্বাচিত',
  merit_published: 'মেধাতালিকা প্রকাশ',
  payment_confirmed: 'পেমেন্ট কনফার্মেশন',
  admit_ready: 'প্রবেশপত্র প্রস্তুত',
  custom: 'কাস্টম বিজ্ঞপ্তি',
};

function renderSmsTemplate(template: string, vars: Record<string, string | number | undefined>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    const val = v !== undefined && v !== null ? String(v) : '';
    out = out.split(`{${k}}`).join(val);
  }
  return out.trim();
}

function computeSmsSegments(message: string): { charCount: number; segments: number } {
  const charCount = message.length;
  // Standard UCS-2 (70 chars/segment) for Bangla/Unicode, GSM-7 (160) for pure ASCII
  const isUnicode = /[^\x00-\x7F]/.test(message);
  const limit = isUnicode ? 70 : 160;
  return {
    charCount,
    segments: Math.max(1, Math.ceil(charCount / limit)),
  };
}

function generateTrxId(method: PaymentMethod): string {
  const prefix =
    method === 'bKash'
      ? 'BK'
      : method === 'Nagad'
        ? 'NG'
        : method === 'Rocket'
          ? 'RC'
          : method === 'Upay'
            ? 'UP'
            : method === 'CellFin'
              ? 'CF'
              : method === 'Net Banking'
                ? 'NB'
                : method === 'Card'
                  ? 'CD'
                  : 'TTC';
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}${stamp}${rand}`;
}

function dispatchSimulatedSms(params: {
  recipientRef?: string;
  recipientName: string;
  mobile: string;
  eventType: SmsEventType;
  message: string;
  autoTriggered: boolean;
  trxId?: string;
  amount?: number;
  status?: SmsDeliveryStatus;
}): SmsNotificationRecord | null {
  const cleanMob = normalizePhone(params.mobile);
  if (cleanMob.length !== 11 || !cleanMob.startsWith('01')) {
    return null;
  }
  const config = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
  const logs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
  const { charCount, segments } = computeSmsSegments(params.message);
  const code = crypto.randomBytes(2).toString('hex').toUpperCase();
  const record: SmsNotificationRecord = {
    id: `sms-${Date.now()}-${code}`,
    smsId: `SMS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${code}`,
    recipientRef: params.recipientRef,
    recipientName: params.recipientName.trim() || 'আবেদনকারী',
    mobile: cleanMob,
    eventType: params.eventType,
    eventLabelBn: SMS_EVENT_LABELS[params.eventType] || 'বিজ্ঞপ্তি',
    senderId: config.senderId || 'FENCHUGANJ-TTC',
    gatewayName: 'TTC SMS Gateway (Simulation)',
    message: params.message.trim().slice(0, 800),
    charCount,
    segments,
    status: params.status || 'Delivered (Simulated)',
    trxId: params.trxId,
    amount: params.amount,
    sentAt: formatNow(),
    autoTriggered: params.autoTriggered,
  };
  const next = [record, ...logs].slice(0, 500);
  writeJsonStore(SMS_LOGS_FILE, next);
  return record;
}

function getNextRef(records: ApplicationRecord[], prefix: string): string {
  const cleanPrefix = prefix.toUpperCase();
  let maxNum = 100;
  for (const r of records) {
    const m = new RegExp(`^${cleanPrefix}-(\\d+)$`, 'i').exec(r.ref || '');
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${cleanPrefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

function calculateAgeYears(dobStr: string): number | null {
  if (!dobStr) return null;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

async function fetchUpstreamSearch(type: string, query: string, mobile: string): Promise<ApplicationRecord | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `${UPSTREAM_SCRIPT_URL}?action=search&type=${encodeURIComponent(type)}&query=${encodeURIComponent(query)}&mobile=${encodeURIComponent(mobile)}`;
    const res = await fetch(url, { redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: string; data?: ApplicationRecord };
    if (json.status === 'success' && json.data) {
      upstreamCache.set(json.data.ref.toUpperCase(), json.data);
      return json.data;
    }
    return null;
  } catch {
    return null;
  }
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password: string, cred: AdminCredential): boolean {
  const derived = crypto.scryptSync(password, cred.salt, 64);
  const stored = Buffer.from(cred.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

interface AdminAuthRequest extends Request {
  adminSession?: AdminSessionInfo;
}

function createAdminToken(session?: Partial<AdminSessionInfo>): string {
  const role: AdminRoleType = session?.role || 'super_admin';
  const username = String(session?.username || 'admin');
  const displayName = String(session?.displayName || 'প্রধান অ্যাডমিন');
  const authProvider = session?.authProvider || (role === 'super_admin' ? 'local' : 'staff');
  const payload = Buffer.from(
    JSON.stringify({
      type: 'admin',
      role,
      username,
      displayName,
      authProvider,
      iat: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseAdminToken(token: string): AdminSessionInfo | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      type?: string;
      role?: string;
      username?: string;
      displayName?: string;
      authProvider?: string;
      exp?: number;
    };
    const isValid =
      (parsed.type === 'admin' || parsed.role === 'admin') &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now();
    if (!isValid) return null;
    const validRoles: AdminRoleType[] = ['super_admin', 'accountant', 'trainer', 'operator'];
    const normalizedRole: AdminRoleType =
      parsed.role && validRoles.includes(parsed.role as AdminRoleType)
        ? (parsed.role as AdminRoleType)
        : 'super_admin';
    const authProvider =
      parsed.authProvider === 'firebase' ||
      parsed.authProvider === 'local' ||
      parsed.authProvider === 'staff'
        ? parsed.authProvider
        : undefined;
    return {
      role: normalizedRole,
      username: parsed.username || 'admin',
      displayName: parsed.displayName || 'প্রধান অ্যাডমিন',
      authProvider,
    };
  } catch {
    return null;
  }
}

function verifyAdminToken(token: string): boolean {
  return Boolean(parseAdminToken(token));
}

function readAdminCredential(): AdminCredential | null {
  if (!fs.existsSync(ADMIN_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')) as AdminCredential;
    if (raw && raw.salt && raw.hash) return raw;
    return null;
  } catch {
    return null;
  }
}

function requireAdminAuth(req: AdminAuthRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const session = token ? parseAdminToken(token) : null;
  if (!session) {
    res.status(401).json({ status: 'error', message: 'অ্যাডমিন অনুমোদন প্রয়োজন।' });
    return;
  }
  // Re-verify local staff account active state & live role so revocation/changes apply immediately.
  // Never look up verified Firebase sessions or super_admin sessions inside staff_accounts.json.
  const shouldVerifyLocalStaff =
    session.authProvider === 'staff' ||
    (!session.authProvider && session.role !== 'super_admin' && session.username !== 'admin');

  if (shouldVerifyLocalStaff) {
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const live = accounts.find((a) => a.username.toLowerCase() === session.username.toLowerCase());
    if (!live || !live.active) {
      res.status(401).json({
        status: 'error',
        message: 'আপনার স্টাফ অ্যাকাউন্টটি নিষ্ক্রিয় বা অপসারণ করা হয়েছে।',
      });
      return;
    }
    req.adminSession = {
      role: live.role,
      username: live.username,
      displayName: live.displayName,
      facultyId: live.facultyId,
      assignedCourseIds: live.assignedCourseIds,
      authProvider: 'staff',
    };
  } else {
    req.adminSession = session;
  }
  next();
}

interface TrainerAuthRequest extends Request {
  trainerSession?: TrainerSessionInfo;
}

function createTrainerToken(session: TrainerSessionInfo): string {
  const payload = Buffer.from(
    JSON.stringify({
      type: 'trainer',
      accountId: session.accountId,
      username: session.username,
      displayName: session.displayName,
      role: session.role,
      facultyId: session.facultyId,
      assignedCourseIds: session.assignedCourseIds,
      iat: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseTrainerToken(token: string): TrainerSessionInfo | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      type?: string;
      accountId?: string;
      username?: string;
      displayName?: string;
      role?: AdminRoleType;
      facultyId?: string;
      assignedCourseIds?: string[];
      exp?: number;
    };
    if (
      parsed.type !== 'trainer' ||
      !parsed.accountId ||
      !parsed.facultyId ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      accountId: parsed.accountId,
      username: parsed.username || '',
      displayName: parsed.displayName || '',
      role: parsed.role || 'trainer',
      facultyId: parsed.facultyId,
      assignedCourseIds: Array.isArray(parsed.assignedCourseIds) ? parsed.assignedCourseIds : [],
    };
  } catch {
    return null;
  }
}

function resolveTrainerCourseScope(
  session: { facultyId?: string; assignedCourseIds?: string[]; role?: AdminRoleType },
  courses: CourseItem[],
  faculty: FacultyMember[],
  batches: AdmissionBatch[]
): {
  isScoped: boolean;
  linkedFaculty: FacultyMember | null;
  allowedCourseIds: string[];
  allowedCourseTitles: string[];
  allowedBatchIds: string[];
} {
  const linkedFaculty = session.facultyId
    ? faculty.find((f) => f.id === session.facultyId) || null
    : null;
  const combinedIds = normalizeAssignedCourseIds(
    linkedFaculty?.courseId,
    [
      ...(Array.isArray(session.assignedCourseIds) ? session.assignedCourseIds : []),
      ...(Array.isArray(linkedFaculty?.assignedCourseIds) ? linkedFaculty.assignedCourseIds : []),
    ]
  );
  const isScoped =
    session.role === 'trainer' && (combinedIds.length > 0 || Boolean(linkedFaculty));
  const allowedCourses = courses.filter((c) => combinedIds.includes(c.id));
  const allowedCourseIds = allowedCourses.map((c) => c.id);
  const allowedCourseTitles = allowedCourses.map((c) => c.titleBn);
  const allowedBatchIds = batches
    .filter((b) => allowedCourseIds.includes(b.courseId))
    .map((b) => b.id);
  return {
    isScoped,
    linkedFaculty,
    allowedCourseIds,
    allowedCourseTitles,
    allowedBatchIds,
  };
}

function requireTrainerAuth(req: TrainerAuthRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const parsed = token ? parseTrainerToken(token) : null;
  if (!parsed) {
    res.status(401).json({ status: 'error', message: 'প্রশিক্ষক লগইন প্রয়োজন।' });
    return;
  }
  const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
  const live = accounts.find((a) => a.id === parsed.accountId);
  if (!live || !live.active) {
    res.status(401).json({
      status: 'error',
      message: 'আপনার প্রশিক্ষক অ্যাকাউন্টটি নিষ্ক্রিয় বা অপসারণ করা হয়েছে।',
    });
    return;
  }
  const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
  const linkedFaculty = live.facultyId
    ? faculty.find((f) => f.id === live.facultyId)
    : undefined;
  if (!linkedFaculty) {
    res.status(401).json({
      status: 'error',
      message: 'এই অ্যাকাউন্টের সাথে কোনো প্রশিক্ষক প্রোফাইল যুক্ত নেই।',
    });
    return;
  }
  const effectiveCourseIds = normalizeAssignedCourseIds(
    linkedFaculty.courseId,
    [
      ...(Array.isArray(live.assignedCourseIds) ? live.assignedCourseIds : []),
      ...(Array.isArray(linkedFaculty.assignedCourseIds) ? linkedFaculty.assignedCourseIds : []),
    ]
  );
  req.trainerSession = {
    accountId: live.id,
    username: live.username,
    displayName: live.displayName,
    role: live.role,
    facultyId: linkedFaculty.id,
    assignedCourseIds: effectiveCourseIds,
  };
  next();
}

function requireRoles(...allowed: AdminRoleType[]) {
  return (req: AdminAuthRequest, res: Response, next: NextFunction): void => {
    const role = req.adminSession?.role || 'operator';
    if (!allowed.includes(role)) {
      res.status(403).json({
        status: 'error',
        message: `আপনার রোল (${getRoleLabelBn(role)}) এর জন্য এই কাজের অনুমতি নেই।`,
      });
      return;
    }
    next();
  };
}

interface RouteAccessRule {
  pattern: RegExp;
  sections: AdminSectionId[];
  action?: AdminActionPermission;
  superAdminOnly?: boolean;
  labelBn?: string;
}

function resolveAdminRouteAccess(method: string, subPath: string): RouteAccessRule | null {
  const m = method.toUpperCase();
  const p = subPath.split('?')[0].replace(/\/+$/, '') || '/';

  // Always allowed for authenticated staff/admin sessions
  if (
    p === '/me' ||
    p === '/dashboard' ||
    (m === 'GET' && p === '/role-permissions') ||
    (m === 'GET' && p === '/security-settings')
  ) {
    return null;
  }

  // Super-admin exclusively managed security/RBAC/backup/wipe endpoints
  if (
    p === '/role-permissions' ||
    p === '/role-permissions/reset' ||
    p === '/backup' ||
    p === '/restore' ||
    p === '/data-counts' ||
    p === '/clear-collection' ||
    p === '/fresh-reset' ||
    (p.startsWith('/staff-accounts') && m !== 'GET') ||
    (p === '/security-settings' && m !== 'GET')
  ) {
    return {
      pattern: /.*/,
      sections: ['system_tools'],
      action: 'manage_rbac',
      superAdminOnly: true,
      labelBn: 'ইউজার রোল ও সিস্টেম নিরাপত্তা',
    };
  }

  if (p === '/staff-accounts' || p === '/activity-logs') {
    return {
      pattern: /.*/,
      sections: ['system_tools'],
      action: 'manage_rbac',
      labelBn: 'অ্যাক্সেস কন্ট্রোল ও অডিট লগ',
    };
  }

  if (p === '/students/bulk-import') {
    return {
      pattern: /.*/,
      sections: ['system_tools', 'admissions'],
      action: 'create_edit',
      labelBn: 'বাল্ক শিক্ষার্থী ইমপোর্ট',
    };
  }

  if (p === '/settings') {
    return {
      pattern: /.*/,
      sections: ['site_settings'],
      action: 'manage_settings',
      labelBn: 'প্রতিষ্ঠান ও লোগো সেটিংস',
    };
  }

  if (p === '/batches' || p.startsWith('/batches/')) {
    return {
      pattern: /.*/,
      sections: ['batches'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'ভর্তি ব্যাচ',
    };
  }

  if (p === '/applications/bulk-update') {
    return {
      pattern: /.*/,
      sections: ['admissions', 'batches'],
      action: 'approve_admission',
      labelBn: 'ভর্তি বাল্ক আপডেট',
    };
  }

  if (p === '/applications/bulk-delete') {
    return {
      pattern: /.*/,
      sections: ['admissions', 'batches'],
      action: 'delete_records',
      labelBn: 'ভর্তি বাল্ক ডিলিট',
    };
  }

  if (p.startsWith('/applications/')) {
    return {
      pattern: /.*/,
      sections: ['admissions', 'batches'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'ভর্তি আবেদন',
    };
  }

  if (p === '/student-users' || p.startsWith('/student-users/')) {
    return {
      pattern: /.*/,
      sections: ['student_users', 'admissions'],
      action: m === 'GET' ? undefined : m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'স্টুডেন্ট অ্যাকাউন্ট / ইউজার',
    };
  }

  if (p === '/attendance') {
    return {
      pattern: /.*/,
      sections: ['batches', 'attendance_sheets', 'extended_hub'],
      action: 'create_edit',
      labelBn: 'হাজিরা রেকর্ড',
    };
  }

  if (p === '/courses' || p.startsWith('/courses/')) {
    return {
      pattern: /.*/,
      sections: ['courses_notices'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'কোর্স ও ট্রেড',
    };
  }

  if (p === '/notices' || p.startsWith('/notices/')) {
    return {
      pattern: /.*/,
      sections: ['courses_notices', 'batches', 'extended_hub'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'নোটিশ বোর্ড',
    };
  }

  if (
    p === '/jobs' ||
    p.startsWith('/jobs/') ||
    p === '/job-circulars' ||
    p.startsWith('/job-circulars/') ||
    p.startsWith('/job-applications') ||
    p.startsWith('/employer-requests')
  ) {
    return {
      pattern: /.*/,
      sections: ['jobs'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'জব পোর্টাল',
    };
  }

  if (p === '/certificates' || p.startsWith('/certificates/')) {
    return {
      pattern: /.*/,
      sections: ['certificates'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'সনদপত্র',
    };
  }

  if (p === '/cert-requests' || p.startsWith('/cert-requests/')) {
    return {
      pattern: /.*/,
      sections: ['operations', 'certificates'],
      action: m === 'GET' ? undefined : 'create_edit',
      labelBn: 'ডুপ্লিকেট সনদ আবেদন',
    };
  }

  if (p === '/faculty' || p.startsWith('/faculty/')) {
    return {
      pattern: /.*/,
      sections: ['faculty'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'প্রশিক্ষক ও স্টাফ ডিরেক্টরি',
    };
  }

  if (p === '/tickets' || p.startsWith('/tickets/')) {
    return {
      pattern: /.*/,
      sections: ['tickets'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'হেল্পডেস্ক টিকেট',
    };
  }

  if (p === '/marks' || p.startsWith('/marks/')) {
    return {
      pattern: /.*/,
      sections: ['results'],
      action: m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'কোর্স মার্ক ও রেজাল্ট',
    };
  }

  if (
    p === '/admission-results' ||
    p.startsWith('/admission-results/') ||
    p === '/admission-notices' ||
    p.startsWith('/admission-notices/')
  ) {
    return {
      pattern: /.*/,
      sections: ['admission_results'],
      action: m === 'GET' ? undefined : m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'ভর্তি পরীক্ষার ফলাফল',
    };
  }

  if (p === '/payments' || p.startsWith('/payments/')) {
    return {
      pattern: /.*/,
      sections: ['sms_payments', 'finance_advanced', 'admissions'],
      action: m === 'DELETE' ? 'delete_records' : 'manage_payments',
      labelBn: 'পেমেন্ট ব্যবস্থাপনা',
    };
  }

  if (p === '/scholarships' || p.startsWith('/scholarships/')) {
    return {
      pattern: /.*/,
      sections: ['finance_advanced'],
      action: m === 'GET' ? undefined : m === 'DELETE' ? 'delete_records' : 'manage_payments',
      labelBn: 'বৃত্তি ও ফি মওকুফ',
    };
  }

  if (p === '/sms/config') {
    return {
      pattern: /.*/,
      sections: ['sms_payments'],
      action: 'manage_settings',
      labelBn: 'SMS কনফিগারেশন',
    };
  }

  if (p.startsWith('/sms/')) {
    return {
      pattern: /.*/,
      sections: ['sms_payments'],
      action: m === 'DELETE' ? 'delete_records' : 'send_sms_email',
      labelBn: 'SMS প্রেরণ ও লগ',
    };
  }

  if (p === '/email-logs' || p === '/email/send') {
    return {
      pattern: /.*/,
      sections: ['extended_hub'],
      action: m === 'GET' ? undefined : 'send_sms_email',
      labelBn: 'ইমেইল নোটিফিকেশন',
    };
  }

  if (
    p === '/routines' ||
    p.startsWith('/routines/') ||
    p === '/exams' ||
    p.startsWith('/exams/') ||
    p === '/feedback' ||
    p.startsWith('/feedback/')
  ) {
    return {
      pattern: /.*/,
      sections: ['operations'],
      action: m === 'GET' ? undefined : m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'রুটিন, পরীক্ষা ও মতামত',
    };
  }

  if (
    p === '/staff-attendance' ||
    p === '/staff-salaries' ||
    p.startsWith('/staff-salaries/')
  ) {
    return {
      pattern: /.*/,
      sections: ['staff_hr'],
      action:
        m === 'GET'
          ? undefined
          : m === 'DELETE'
            ? 'delete_records'
            : p.startsWith('/staff-salaries')
              ? 'manage_payments'
              : 'create_edit',
      labelBn: 'স্টাফ হাজিরা ও বেতন',
    };
  }

  if (p === '/events' || p.startsWith('/events/') || p === '/alumni' || p.startsWith('/alumni/')) {
    return {
      pattern: /.*/,
      sections: ['extended_hub'],
      action: m === 'GET' ? undefined : m === 'DELETE' ? 'delete_records' : 'create_edit',
      labelBn: 'ইভেন্ট ও অ্যালামনাই',
    };
  }

  return null;
}

function enforceAdminRoleAccess(req: AdminAuthRequest, res: Response, next: NextFunction): void {
  const role: AdminRoleType = req.adminSession?.role || 'operator';
  if (role === 'super_admin') {
    next();
    return;
  }

  const rule = resolveAdminRouteAccess(req.method, req.path);
  if (!rule) {
    next();
    return;
  }

  if (rule.superAdminOnly) {
    res.status(403).json({
      status: 'error',
      code: 'RBAC_FORBIDDEN',
      message: `এই কাজটি (${rule.labelBn || 'সিস্টেম কনফিগারেশন'}) শুধুমাত্র প্রধান অ্যাডমিনের (Super Admin) জন্য সংরক্ষিত।`,
    });
    return;
  }

  const matrix = getRolePermissionsMatrix();
  const hasSection = rule.sections.some((sec) => canRoleAccessSection(matrix, role, sec));
  if (!hasSection) {
    res.status(403).json({
      status: 'error',
      code: 'RBAC_SECTION_DENIED',
      message: `আপনার রোল (${getRoleLabelBn(role)}) এর জন্য "${rule.labelBn || 'এই মডিউল'}" অ্যাক্সেস সীমাবদ্ধ।`,
    });
    return;
  }

  if (rule.action && !canRolePerformAction(matrix, role, rule.action)) {
    res.status(403).json({
      status: 'error',
      code: 'RBAC_ACTION_DENIED',
      message: `আপনার রোল (${getRoleLabelBn(role)}) এর জন্য এই অ্যাকশনটি (${rule.labelBn || rule.action}) অনুমতিপ্রাপ্ত নয়।`,
    });
    return;
  }

  next();
}

interface StoredStudentProfileRecord {
  profile: StudentProfile;
  auth: {
    salt: string;
    hash: string;
  };
  submittedRefs?: string[];
}

interface StudentAuthRequest extends Request {
  student?: {
    profileId: string;
    mobile: string;
  };
}

function createStudentToken(profileId: string, mobile: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'student',
      profileId,
      mobile,
      iat: Date.now(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStudentToken(token: string): { profileId: string; mobile: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      profileId?: string;
      mobile?: string;
      exp?: number;
    };
    if (
      parsed.role === 'student' &&
      parsed.profileId &&
      parsed.mobile &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    ) {
      return { profileId: parsed.profileId, mobile: parsed.mobile };
    }
    return null;
  } catch {
    return null;
  }
}

function requireStudentAuth(req: StudentAuthRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const verified = token ? verifyStudentToken(token) : null;
  if (!verified) {
    res.status(401).json({ status: 'error', message: 'প্রথমে স্টুডেন্ট প্রোফাইলে লগইন করুন।' });
    return;
  }
  req.student = verified;
  next();
}

function getBearerToken(req: Request): string {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

function isAdminRequest(req: Request): boolean {
  const token = getBearerToken(req);
  return Boolean(token && verifyAdminToken(token));
}

function getStudentRequest(req: Request): { profileId: string; mobile: string } | null {
  const token = getBearerToken(req);
  return token ? verifyStudentToken(token) : null;
}

function isAuthorizedForRecord(req: Request, recordMobile: string | undefined): boolean {
  if (isAdminRequest(req)) return true;
  const targetMobile = normalizePhone(recordMobile || '');
  if (!targetMobile) return false;
  const student = getStudentRequest(req);
  if (student && normalizePhone(student.mobile) === targetMobile) return true;
  const queryMobile = normalizePhone(String(req.query.mobile || ''));
  return queryMobile.length === 11 && queryMobile.startsWith('01') && queryMobile === targetMobile;
}

function getSeedStudentProfiles(): StoredStudentProfileRecord[] {
  return [];
}

function sanitizeStudentEdu(raw: unknown): JobEducationInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const trim = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const examination = trim(obj.examination, 80);
  const boardOrUniversity = trim(obj.boardOrUniversity, 120);
  const rollOrSubject = trim(obj.rollOrSubject, 100);
  const result = trim(obj.result, 60);
  const resultValue = trim(obj.resultValue, 40);
  const groupOrDuration = trim(obj.groupOrDuration, 80);
  const passingYear = trim(obj.passingYear, 10);
  if (!examination && !boardOrUniversity && !rollOrSubject && !result && !groupOrDuration && !passingYear) {
    return undefined;
  }
  return {
    examination,
    boardOrUniversity,
    rollOrSubject,
    result,
    resultValue: resultValue || undefined,
    groupOrDuration,
    passingYear,
  };
}

function buildStudentActivityPayload(stored: StoredStudentProfileRecord) {
  const profile = stored.profile;
  const mobile = normalizePhone(profile.mobile);
  const nidClean = String(profile.nid || '').replace(/[^0-9]/g, '');
  const linkedRoll = profile.linkedRoll ? profile.linkedRoll.toUpperCase() : '';
  const ownedRefs = new Set((stored.submittedRefs || []).map((r) => r.toUpperCase()));
  if (linkedRoll) ownedRefs.add(linkedRoll);

  const allApps = readJsonStore(APPS_FILE, getSeedApplications);
  const applications = allApps.filter((r) => {
    const rRef = r.ref.toUpperCase();
    if (ownedRefs.has(rRef)) return true;
    const sameMob = normalizePhone(r.mobile) === mobile;
    const sameNid = Boolean(nidClean && r.nid && r.nid === nidClean);
    return sameMob && sameNid;
  });

  const allRefs = new Set(applications.map((a) => a.ref.toUpperCase()));
  if (linkedRoll) allRefs.add(linkedRoll);

  const allJobs = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
  const jobApplications = allJobs.filter((j) => {
    if (normalizePhone(j.mobile) === mobile) return true;
    if (j.ttcRoll && allRefs.has(j.ttcRoll.toUpperCase())) return true;
    return false;
  });

  const allCerts = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
  const certificates = allCerts.filter((c) => allRefs.has(c.traineeRef.toUpperCase()));

  const allPayments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
  const payments = allPayments.filter(
    (p) => allRefs.has(p.applicantRef.toUpperCase()) || normalizePhone(p.mobile) === mobile
  );

  // Course/Batch IDs for scoped routines, exams, and notices
  const courseIds = new Set(applications.map((a) => a.courseId).filter(Boolean) as string[]);
  const batchTitles = new Set(applications.map((a) => a.batch).filter(Boolean) as string[]);

  const allRoutines = readJsonStore(ROUTINES_FILE, getSeedRoutines);
  const routines =
    courseIds.size > 0
      ? allRoutines.filter((rt) => courseIds.has(rt.courseId))
      : allRoutines.slice(0, 6);

  const allExams = readJsonStore(EXAMS_FILE, getSeedExams).filter((e) => e.published);
  const exams =
    courseIds.size > 0
      ? allExams.filter((ex) => courseIds.has(ex.courseId))
      : allExams;

  // Attendance Summary scoped strictly to this student's refs
  const allBatchesForAttendance = readJsonStore(BATCHES_FILE, getSeedBatches);
  const batchTitleById = new Map(allBatchesForAttendance.map((b) => [b.id, b.title]));
  const batchIds = new Set(applications.map((a) => a.batchId).filter(Boolean) as string[]);
  const allAttendance = readJsonStore(ATTENDANCE_FILE, getSeedAttendance);
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  const recentRecords: StudentAttendanceSummary['recentRecords'] = [];
  for (const session of allAttendance) {
    const resolvedBatchTitle = batchTitleById.get(session.batchId) || session.batchId || '';
    const anyEntries = (session as unknown as { entries?: Array<{ ref: string; status: string }>; presentRefs?: string[] });
    if (Array.isArray(anyEntries.entries)) {
      const hit = anyEntries.entries.find((e) => allRefs.has(String(e.ref || '').toUpperCase()));
      if (hit) {
        const st =
          hit.status === 'উপস্থিত' || hit.status === 'present'
            ? 'উপস্থিত'
            : hit.status === 'বিলম্ব' || hit.status === 'late'
              ? 'বিলম্ব'
              : 'অনুপস্থিত';
        if (st === 'উপস্থিত') presentCount += 1;
        else if (st === 'বিলম্ব') lateCount += 1;
        else absentCount += 1;
        recentRecords.push({
          date: session.date || '',
          batchTitle: resolvedBatchTitle,
          status: st,
        });
      }
    } else if (Array.isArray(anyEntries.presentRefs)) {
      const refsInBatch = Array.from(allRefs);
      if (
        refsInBatch.length > 0 &&
        (batchIds.has(session.batchId) || (resolvedBatchTitle && batchTitles.has(resolvedBatchTitle)))
      ) {
        const isPresent = anyEntries.presentRefs.some((r) => allRefs.has(String(r).toUpperCase()));
        if (isPresent) presentCount += 1;
        else absentCount += 1;
        recentRecords.push({
          date: session.date || '',
          batchTitle: resolvedBatchTitle,
          status: isPresent ? 'উপস্থিত' : 'অনুপস্থিত',
        });
      }
    }
  }
  const totalSessions = presentCount + absentCount + lateCount;
  const attendanceSummary: StudentAttendanceSummary = {
    totalSessions,
    presentCount,
    absentCount,
    lateCount,
    percentage: totalSessions > 0 ? Math.round(((presentCount + lateCount) / totalSessions) * 100) : 0,
    recentRecords: recentRecords.slice(-15).reverse(),
  };

  // Published Results scoped strictly to this student
  const admissionResults = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults).filter(
    (r) => r.published && allRefs.has(r.applicantRef.toUpperCase())
  );
  const courseResults = readJsonStore(MARKS_FILE, getSeedMarks).filter(
    (m) => m.published && allRefs.has(m.traineeRef.toUpperCase())
  );

  // Scholarships & Due Summary
  const scholarships = readJsonStore(SCHOLARSHIPS_FILE, getSeedScholarships).filter(
    (s) => s.status === 'অনুমোদিত' && allRefs.has(s.applicantRef.toUpperCase())
  );
  const courses = readJsonStore(COURSES_FILE, getSeedCourses);
  const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
  let totalCourseFee = 0;
  for (const appItem of applications) {
    const cObj = courses.find((c) => c.id === appItem.courseId);
    const bObj = batches.find(
      (b) => b.id === appItem.batchId || (b.title === appItem.batch && b.courseId === appItem.courseId)
    );
    totalCourseFee += resolveBatchApplicationFee(bObj, cObj);
  }
  const totalWaiver = scholarships.reduce((sum, s) => sum + (Number(s.calculatedAmount) || 0), 0);
  const totalPaid = payments
    .filter((p) => p.status === 'পরিশোধিত')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const totalRefunded = payments
    .filter((p) => p.refundStatus === 'refunded')
    .reduce((sum, p) => sum + (Number(p.refundAmount) || 0), 0);
  const dueSummary: StudentDueSummary = {
    totalCourseFee,
    totalWaiver,
    totalPaid,
    totalRefunded,
    dueAmount: Math.max(0, totalCourseFee - totalWaiver - (totalPaid - totalRefunded)),
  };

  // Notices scoped strictly to all + this student's course/batch/ref
  const allNotices = readJsonStore(NOTICES_FILE, getSeedNotices);
  const notices = allNotices.filter((n) => {
    const tt = n.targetType || 'all';
    const tv = String(n.targetValue || '').trim().toLowerCase();
    if (tt === 'all' || !tv) return true;
    if (tt === 'course') {
      return Array.from(courseIds).some((cid) => cid.toLowerCase() === tv) ||
        applications.some((a) => String(a.courseName || '').toLowerCase().includes(tv));
    }
    if (tt === 'batch') {
      return Array.from(batchTitles).some((bt) => bt.toLowerCase().includes(tv));
    }
    if (tt === 'student') {
      return allRefs.has(tv.toUpperCase()) || normalizePhone(tv) === mobile;
    }
    return true;
  });
  const events = readJsonStore(EVENTS_FILE, getSeedEvents).slice().sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const certRequests = readJsonStore(CERT_REQUESTS_FILE, getSeedCertRequests).filter(
    (cr) => normalizePhone(cr.mobile) === mobile || allRefs.has(cr.traineeRef.toUpperCase())
  );
  const feedback = readJsonStore(FEEDBACK_FILE, getSeedFeedback).filter(
    (f) => f.profileId === profile.id || normalizePhone(f.mobile) === mobile
  );

  return {
    profile,
    applications,
    jobApplications,
    certificates,
    payments,
    routines,
    exams,
    attendanceSummary,
    admissionResults,
    courseResults,
    scholarships,
    notices,
    events,
    certRequests,
    feedback,
    dueSummary,
  };
}

function toPublicTrainee(r: ApplicationRecord): PublicTraineeRecord {
  return {
    ref: r.ref,
    nameBn: r.nameBn,
    nameEn: r.nameEn,
    courseName: r.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স',
    shift: r.shift,
    batch: r.batch || 'জানুয়ারি–মার্চ ২০২৭',
    district: r.district,
    appStatus: r.appStatus,
    traineeStatus: r.traineeStatus || 'প্রশিক্ষণরত',
    placedCompany: r.placedCompany,
    photoData: r.photoData,
    jobReady: Boolean(r.jobReady),
    preferredWorkArea: r.preferredWorkArea,
    skillsSummary: r.skillsSummary,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  // Ensure initial JSON stores exist only on true first run (never re-seed after a fresh reset)
  const FRESH_RESET_MARKER = path.join(DATA_DIR, '.fresh_reset');
  const isFreshReset = fs.existsSync(FRESH_RESET_MARKER);
  if (!isFreshReset) {
    readJsonStore(COURSES_FILE, getSeedCourses);
    readJsonStore(BATCHES_FILE, getSeedBatches);
    readJsonStore(ATTENDANCE_FILE, getSeedAttendance);
    readJsonStore(NOTICES_FILE, getSeedNotices);
    readJsonStore(APPS_FILE, getSeedApplications);
    readJsonStore(JOBS_FILE, getSeedJobs);
    const circularFileExisted = fs.existsSync(JOB_CIRCULARS_FILE);
    const seededCirculars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars);
    if (!circularFileExisted && seededCirculars.length > 0) {
      const existingJobs = readJsonStore(JOBS_FILE, getSeedJobs);
      const existingIds = new Set(existingJobs.map((j) => j.id));
      const circularJobs: JobPosting[] = [];
      for (const circ of seededCirculars) {
        for (const pos of circ.positions) {
          const mapped = buildJobFromCircularPosition(circ, pos);
          if (!existingIds.has(mapped.id)) {
            circularJobs.push(mapped);
            existingIds.add(mapped.id);
          }
        }
      }
      if (circularJobs.length > 0) {
        writeJsonStore(JOBS_FILE, [...circularJobs, ...existingJobs]);
      }
    }
    readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests);
    readJsonStore(SETTINGS_FILE, getSeedSettings);
    readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    readJsonStore(FACULTY_FILE, getSeedFaculty);
    readJsonStore(TICKETS_FILE, getSeedTickets);
    readJsonStore(MARKS_FILE, getSeedMarks);
    readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices);

    // Only normalize existing payment records; NEVER re-inject deleted demo payments on restart
    const existingPayments = readJsonStore(PAYMENTS_FILE, getSeedPayments);
    if (existingPayments.length > 0 && existingPayments.some((p) => !p.reconciliationStatus)) {
      writeJsonStore(PAYMENTS_FILE, existingPayments.map(normalizePaymentRecord));
    }
  } else {
    // Ensure site settings file exists even after fresh reset
    if (!fs.existsSync(SETTINGS_FILE)) {
      writeJsonStore(SETTINGS_FILE, getSeedSettings());
    }
  }

  // Public site settings
  app.get('/api/site-settings', (_req, res) => {
    const settings = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };
    res.json({ settings });
  });

  // Public Admin-Managed Preset Q&A Help Desk
  app.get('/api/support-presets', (_req, res) => {
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa)
      .filter((item) => item.active)
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
    res.json({ status: 'success', items });
  });

  // Retired free-form AI live chat endpoint (replaced by admin-managed preset Q&A)
  app.post('/api/ai-support-chat', (_req, res) => {
    res.status(410).json({
      status: 'error',
      code: 'LIVE_CHAT_DISABLED',
      message: 'লাইভ চ্যাট বন্ধ রয়েছে। অনুগ্রহ করে সহায়তা ডেস্কের প্রিসেট প্রশ্নোত্তর তালিকা ব্যবহার করুন।',
    });
  });

  // Public Certificate Verification (exact Certificate No only; father's name omitted)
  app.get('/api/certificates/verify', (req, res) => {
    const query = String(req.query.cert || '').trim().toUpperCase();
    if (!query || query.length < 6) {
      res.status(400).json({ status: 'error', message: 'সঠিক সনদ নম্বর লিখুন (যেমন: TTC-RMU-2026-001)।' });
      return;
    }
    const certs = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    const match = certs.find((c) => c.certNo.toUpperCase() === query);
    if (!match) {
      res.status(404).json({
        status: 'error',
        message: 'এই সনদ নম্বরের বিপরীতে কোনো নিবন্ধিত সনদপত্র পাওয়া যায়নি।',
      });
      return;
    }
    res.json({
      status: 'success',
      certificate: {
        certNo: match.certNo,
        traineeRef: match.traineeRef,
        traineeNameBn: match.traineeNameBn,
        traineeNameEn: match.traineeNameEn,
        courseName: match.courseName,
        batchTitle: match.batchTitle,
        level: match.level,
        issueDate: match.issueDate,
        grade: match.grade,
        status: match.status,
      },
    });
  });

  // Published Course Evaluation Results (aggregate counts public; individual rows admin-only)
  app.get('/api/results/published', (req, res) => {
    const batchIdFilter = String(req.query.batchId || '').trim();
    const courseIdFilter = String(req.query.courseId || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();
    const allMarks = readJsonStore(MARKS_FILE, getSeedMarks);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);

    const published = allMarks
      .filter((m) => m.published)
      .filter((m) => {
        if (batchIdFilter && batchIdFilter !== 'all') {
          const batchObj = batches.find((b) => b.id === batchIdFilter);
          const sameBatch =
            m.batchId === batchIdFilter ||
            (batchObj && m.batchTitle === batchObj.title) ||
            (!m.batchId && !m.batchTitle && batchObj && m.courseId === batchObj.courseId);
          if (!sameBatch) return false;
        }
        if (courseIdFilter && courseIdFilter !== 'all' && m.courseId !== courseIdFilter) {
          return false;
        }
        if (
          q &&
          !m.traineeRef.toLowerCase().includes(q) &&
          !m.traineeNameBn.toLowerCase().includes(q) &&
          !m.traineeNameEn.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.totalMarks - a.totalMarks);

    const passedCount = published.filter((m) => m.passed).length;
    const passRate = published.length > 0 ? Math.round((passedCount / published.length) * 100) : 0;
    const highestMarks = published.length > 0 ? Math.max(...published.map((m) => m.totalMarks)) : 0;
    const admin = isAdminRequest(req);

    res.json({
      status: 'success',
      restricted: !admin,
      results: admin
        ? published.map((m) => ({
            id: m.id,
            traineeRef: m.traineeRef,
            traineeNameBn: m.traineeNameBn,
            traineeNameEn: m.traineeNameEn,
            fatherNameBn: m.fatherNameBn,
            courseId: m.courseId,
            courseName: m.courseName,
            batchId: m.batchId,
            batchTitle: m.batchTitle,
            shift: m.shift,
            writtenMarks: m.writtenMarks,
            practicalMarks: m.practicalMarks,
            vivaMarks: m.vivaMarks,
            attendanceMarks: m.attendanceMarks,
            totalMarks: m.totalMarks,
            grade: m.grade,
            passed: m.passed,
            published: m.published,
            remarks: m.remarks,
            updatedAt: m.updatedAt,
          }))
        : [],
      summary: {
        totalPublished: published.length,
        passedCount,
        passRate,
        highestMarks: admin ? highestMarks : 0,
      },
      batches: batches.map((b) => ({ id: b.id, title: b.title, batchCode: b.batchCode, courseId: b.courseId })),
      courses: courses.map((c) => ({ id: c.id, titleBn: c.titleBn })),
    });
  });

  // Active Certificates (count public; individual directory admin-only)
  app.get('/api/certificates/published', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const courseFilter = String(req.query.course || '').trim();
    const certs = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    const activeAll = certs.filter((c) => c.status === 'সক্রিয়');
    const admin = isAdminRequest(req);

    if (!admin) {
      res.json({
        status: 'success',
        restricted: true,
        totalActive: activeAll.length,
        certificates: [],
      });
      return;
    }

    const activeCerts = activeAll
      .filter((c) => {
        if (courseFilter && courseFilter !== 'all' && c.courseName !== courseFilter) return false;
        if (
          q &&
          !c.certNo.toLowerCase().includes(q) &&
          !c.traineeRef.toLowerCase().includes(q) &&
          !c.traineeNameBn.toLowerCase().includes(q) &&
          !c.traineeNameEn.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((c) => ({
        id: c.id,
        certNo: c.certNo,
        traineeRef: c.traineeRef,
        traineeNameBn: c.traineeNameBn,
        traineeNameEn: c.traineeNameEn,
        fatherNameBn: c.fatherNameBn,
        courseName: c.courseName,
        batchTitle: c.batchTitle,
        level: c.level,
        issueDate: c.issueDate,
        grade: c.grade,
        status: c.status,
      }));
    res.json({ status: 'success', restricted: false, totalActive: activeAll.length, certificates: activeCerts });
  });

  // Verified Course Result Lookup (requires Admin token, owning Student token, or matching Roll + Mobile)
  app.get('/api/results/verify', (req, res) => {
    const query = normalizeRef(String(req.query.ref || req.query.q || ''));
    if (!query) {
      res.status(400).json({ status: 'error', message: 'রোল নম্বর দিন।' });
      return;
    }
    const admin = isAdminRequest(req);
    const student = getStudentRequest(req);
    const inputMobile = normalizePhone(String(req.query.mobile || ''));
    if (!admin && !student && (inputMobile.length !== 11 || !inputMobile.startsWith('01'))) {
      res.status(403).json({
        status: 'error',
        code: 'VERIFICATION_REQUIRED',
        message: 'ব্যক্তিগত ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।',
      });
      return;
    }
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const ownerApp = apps.find((a) => a.ref.toUpperCase() === query);
    if (!admin) {
      if (!ownerApp || !isAuthorizedForRecord(req, ownerApp.mobile)) {
        res.status(403).json({
          status: 'error',
          code: 'VERIFICATION_REQUIRED',
          message: 'প্রদত্ত রোল ও মোবাইল নম্বর মেলেনি। শুধুমাত্র নিজস্ব নিবন্ধিত নম্বর দিয়ে ফলাফল দেখা যাবে।',
        });
        return;
      }
    }
    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    const match = marks.find(
      (m) => m.traineeRef.toUpperCase() === query && m.published
    );
    if (!match) {
      res.status(404).json({
        status: 'error',
        message: 'এই রোল নম্বরের কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।',
      });
      return;
    }
    res.json({
      status: 'success',
      result: {
        id: match.id,
        traineeRef: match.traineeRef,
        traineeNameBn: match.traineeNameBn,
        traineeNameEn: match.traineeNameEn,
        fatherNameBn: match.fatherNameBn,
        courseId: match.courseId,
        courseName: match.courseName,
        batchId: match.batchId,
        batchTitle: match.batchTitle,
        shift: match.shift,
        writtenMarks: match.writtenMarks,
        practicalMarks: match.practicalMarks,
        vivaMarks: match.vivaMarks,
        attendanceMarks: match.attendanceMarks,
        totalMarks: match.totalMarks,
        grade: match.grade,
        passed: match.passed,
        published: match.published,
        remarks: match.remarks,
        updatedAt: match.updatedAt,
      },
    });
  });

  // Verified Admission Exam Result Lookup (requires Admin token, owning Student token, or matching Roll + Mobile)
  app.get('/api/admission-results/verify', (req, res) => {
    const query = normalizeRef(String(req.query.ref || req.query.q || ''));
    if (!query) {
      res.status(400).json({ status: 'error', message: 'আবেদন রোল নম্বর দিন।' });
      return;
    }
    const admin = isAdminRequest(req);
    const student = getStudentRequest(req);
    const inputMobile = normalizePhone(String(req.query.mobile || ''));
    if (!admin && !student && (inputMobile.length !== 11 || !inputMobile.startsWith('01'))) {
      res.status(403).json({
        status: 'error',
        code: 'VERIFICATION_REQUIRED',
        message: 'ব্যক্তিগত ভর্তি ফলাফল দেখতে রোল নম্বরের পাশাপাশি নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর দিন।',
      });
      return;
    }
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const ownerApp = apps.find((a) => a.ref.toUpperCase() === query);
    if (!admin) {
      if (!ownerApp || !isAuthorizedForRecord(req, ownerApp.mobile)) {
        res.status(403).json({
          status: 'error',
          code: 'VERIFICATION_REQUIRED',
          message: 'প্রদত্ত রোল ও মোবাইল নম্বর মেলেনি। শুধুমাত্র নিজস্ব নিবন্ধিত নম্বর দিয়ে ফলাফল দেখা যাবে।',
        });
        return;
      }
    }
    const results = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const match = results.find(
      (r) => r.applicantRef.toUpperCase() === query && r.published
    );
    if (!match) {
      res.status(404).json({
        status: 'error',
        message: 'এই রোল নম্বরের কোনো প্রকাশিত ভর্তি পরীক্ষার ফলাফল পাওয়া যায়নি।',
      });
      return;
    }
    res.json({
      status: 'success',
      result: {
        id: match.id,
        applicantRef: match.applicantRef,
        applicantNameBn: match.applicantNameBn,
        applicantNameEn: match.applicantNameEn,
        fatherNameBn: match.fatherNameBn,
        courseId: match.courseId,
        courseName: match.courseName,
        batchId: match.batchId,
        batchTitle: match.batchTitle,
        shift: match.shift,
        writtenScore: match.writtenScore,
        practicalVivaScore: match.practicalVivaScore,
        totalScore: match.totalScore,
        meritRank: match.meritRank,
        resultStatus: match.resultStatus,
        published: match.published,
        remarks: match.remarks,
        updatedAt: match.updatedAt,
      },
    });
  });

  // Published Admission Exam Merit List (aggregate counts public; individual rows admin-only)
  app.get('/api/admission-results/published', (req, res) => {
    const batchIdFilter = String(req.query.batchId || '').trim();
    const courseIdFilter = String(req.query.courseId || '').trim();
    const allResults = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);

    const published = allResults
      .filter((r) => r.published)
      .filter((r) => {
        if (batchIdFilter && batchIdFilter !== 'all') {
          const batchObj = batches.find((b) => b.id === batchIdFilter);
          const sameBatch =
            r.batchId === batchIdFilter ||
            (batchObj && r.batchTitle === batchObj.title) ||
            (!r.batchId && !r.batchTitle && batchObj && r.courseId === batchObj.courseId);
          if (!sameBatch) return false;
        }
        if (courseIdFilter && courseIdFilter !== 'all' && r.courseId !== courseIdFilter) {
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

    const meritCount = published.filter((r) => r.resultStatus === 'নির্বাচিত (Merit)').length;
    const waitingCount = published.filter((r) => r.resultStatus === 'অপেক্ষমাণ (Waiting)').length;
    const admin = isAdminRequest(req);

    res.json({
      status: 'success',
      restricted: !admin,
      summary: {
        totalPublished: published.length,
        meritCount,
        waitingCount,
      },
      results: admin
        ? published.map((r) => ({
            id: r.id,
            applicantRef: r.applicantRef,
            applicantNameBn: r.applicantNameBn,
            applicantNameEn: r.applicantNameEn,
            fatherNameBn: r.fatherNameBn,
            courseId: r.courseId,
            courseName: r.courseName,
            batchId: r.batchId,
            batchTitle: r.batchTitle,
            shift: r.shift,
            writtenScore: r.writtenScore,
            practicalVivaScore: r.practicalVivaScore,
            totalScore: r.totalScore,
            meritRank: r.meritRank,
            resultStatus: r.resultStatus,
            published: r.published,
            remarks: r.remarks,
            updatedAt: r.updatedAt,
          }))
        : [],
      batches: batches.map((b) => ({ id: b.id, title: b.title, batchCode: b.batchCode, courseId: b.courseId })),
      courses: courses.map((c) => ({ id: c.id, titleBn: c.titleBn })),
    });
  });

  // Public Official Admission Result Notice Circulars
  app.get('/api/admission-notices/published', (_req, res) => {
    const allNotices = readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices);
    const published = allNotices.filter((n) => n.published);
    res.json({ status: 'success', notices: published });
  });

  // Public Faculty Directory
  app.get('/api/faculty', (_req, res) => {
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const publicList: PublicFacultyMember[] = faculty
      .filter((f) => f.showOnPublic && f.status !== 'অবসরপ্রাপ্ত')
      .map(toPublicFacultyMember);
    res.json({ faculty: publicList });
  });

  app.get('/api/faculty/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const found = faculty.find((f) => f.id === id && f.showOnPublic && f.status !== 'অবসরপ্রাপ্ত');
    if (!found) {
      res.status(404).json({ status: 'error', message: 'প্রশিক্ষক তথ্য পাওয়া যায়নি।' });
      return;
    }
    res.json({ member: toPublicFacultyMember(found) });
  });

  // ---------------- TRAINER AUTH & COURSE-SCOPED PORTAL ----------------
  app.post('/api/trainer/login', (req, res) => {
    const body = (req.body || {}) as { username?: string; password?: string };
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) {
      res.status(400).json({ status: 'error', message: 'ইউজারনেম এবং পাসওয়ার্ড দিন।' });
      return;
    }
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const staff = accounts.find((a) => a.username.toLowerCase() === username);
    if (!staff || !staff.active) {
      res.status(401).json({ status: 'error', message: 'প্রশিক্ষক অ্যাকাউন্ট পাওয়া যায়নি বা নিষ্ক্রিয়।' });
      return;
    }
    if (!verifyPasswordHash(password, { salt: staff.salt, hash: staff.hash, createdAt: staff.createdAt })) {
      res.status(401).json({ status: 'error', message: 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const linked = staff.facultyId ? faculty.find((f) => f.id === staff.facultyId) : undefined;
    if (!linked) {
      res.status(403).json({
        status: 'error',
        message: 'এই অ্যাকাউন্টের সাথে কোনো প্রশিক্ষক প্রোফাইল যুক্ত নেই। অ্যাডমিনের সাথে যোগাযোগ করুন।',
      });
      return;
    }
    const assignedCourseIds = normalizeAssignedCourseIds(linked.courseId, [
      ...(Array.isArray(staff.assignedCourseIds) ? staff.assignedCourseIds : []),
      ...(Array.isArray(linked.assignedCourseIds) ? linked.assignedCourseIds : []),
    ]);
    const session: TrainerSessionInfo = {
      accountId: staff.id,
      username: staff.username,
      displayName: staff.displayName,
      role: staff.role,
      facultyId: linked.id,
      assignedCourseIds,
    };
    appendActivityLog(
      'প্রশিক্ষক পোর্টাল',
      'প্রশিক্ষক লগইন',
      `${linked.nameBn} (@${staff.username}) প্রশিক্ষক পোর্টালে প্রবেশ করেছেন।`,
      staff.username,
      staff.role
    );
    res.json({
      status: 'success',
      token: createTrainerToken(session),
      session,
    });
  });

  app.post('/api/trainer/request-password-reset', (req, res) => {
    const ipKey = `tr-reset:${String(req.ip || 'local')}`;
    if (!checkResetRateLimit(ipKey, 6, 15 * 60 * 1000)) {
      res.status(429).json({
        status: 'error',
        message: 'অনেকবার চেষ্টা করা হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।',
      });
      return;
    }
    const body = (req.body || {}) as { username?: string; note?: string };
    const username = String(body.username || '').trim().toLowerCase();
    const note = String(body.note || '').trim().slice(0, 240);
    if (!username || username.length < 3) {
      res.status(400).json({ status: 'error', message: 'আপনার ইউজারনেম লিখুন।' });
      return;
    }
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const staff = accounts.find((a) => a.username.toLowerCase() === username && a.active);
    if (staff) {
      sendSystemInternalMail({
        recipientId: 'admin:super_admin',
        recipientKind: 'admin',
        recipientName: 'প্রধান অ্যাডমিন (অফিস)',
        recipientAddress: buildInternalAddress('admin', 'admin'),
        recipientRoleLabelBn: 'প্রধান অ্যাডমিন',
        subject: `পাসওয়ার্ড রিসেট অনুরোধ: @${staff.username}`,
        body: [
          `প্রশিক্ষক/স্টাফ অ্যাকাউন্ট @${staff.username} (${staff.displayName}) পাসওয়ার্ড রিসেটের অনুরোধ পাঠিয়েছেন।`,
          note ? `বার্তা: ${note}` : '',
          '',
          'অনুগ্রহ করে অ্যাডমিন প্যানেলের "ব্যাকআপ, ইমপোর্ট ও RBAC" অংশ থেকে অ্যাকাউন্টটি যাচাই করে নতুন পাসওয়ার্ড নির্ধারণ করে দিন।',
        ]
          .filter(Boolean)
          .join('\n'),
        label: 'জরুরি',
      });
      appendActivityLog(
        'নিরাপত্তা',
        'পাসওয়ার্ড রিসেট অনুরোধ',
        `@${staff.username} (${staff.role}) থেকে পাসওয়ার্ড রিসেটের অনুরোধ এসেছে।`,
        staff.username,
        staff.role
      );
    }
    // Always return generic message to avoid username enumeration
    res.json({
      status: 'success',
      message:
        'আপনার ইউজারনেমটি সক্রিয় থাকলে প্রধান অ্যাডমিনের ইনবক্সে পাসওয়ার্ড রিসেটের অনুরোধ পাঠানো হয়েছে।',
    });
  });

  function buildTrainerDashboard(session: TrainerSessionInfo): TrainerDashboardResponse | null {
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const profile = faculty.find((f) => f.id === session.facultyId);
    if (!profile) return null;
    const allCourses = readJsonStore(COURSES_FILE, getSeedCourses);
    const allBatches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const allApps = readJsonStore(APPS_FILE, getSeedApplications);
    const allAttendance = readJsonStore(ATTENDANCE_FILE, getSeedAttendance);
    const allMarks = readJsonStore(MARKS_FILE, getSeedMarks);
    const allAdmResults = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const allCertificates = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    const allRoutines = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    const allExams = readJsonStore(EXAMS_FILE, getSeedExams);
    const allNotices = readJsonStore(NOTICES_FILE, getSeedNotices);

    const assignedIds = session.assignedCourseIds;
    const courses = allCourses.filter((c) => assignedIds.includes(c.id));
    const courseTitles = courses.map((c) => c.titleBn);
    const batches = allBatches.filter((b) => assignedIds.includes(b.courseId));
    const batchIds = batches.map((b) => b.id);

    const applications = allApps.filter((a) =>
      doesRecordMatchTrainerScope(a, assignedIds, courseTitles, batchIds)
    );
    const attendanceLogs = allAttendance.filter((log) => batchIds.includes(log.batchId));
    const marks = allMarks.filter((m) =>
      doesRecordMatchTrainerScope(m, assignedIds, courseTitles, batchIds)
    );
    const admissionResults = allAdmResults.filter((r) =>
      doesRecordMatchTrainerScope(r, assignedIds, courseTitles, batchIds)
    );
    const certificates = allCertificates.filter((cert) =>
      doesRecordMatchTrainerScope(
        { courseName: cert.courseName },
        assignedIds,
        courseTitles,
        batchIds
      )
    );
    const routines = allRoutines.filter((rt) =>
      doesRecordMatchTrainerScope(rt, assignedIds, courseTitles, batchIds)
    );
    const exams = allExams.filter((ex) =>
      doesRecordMatchTrainerScope(ex, assignedIds, courseTitles, batchIds)
    );
    const notices = allNotices.filter(
      (n) =>
        !n.targetType ||
        n.targetType === 'all' ||
        (n.targetType === 'course' && n.targetValue && assignedIds.includes(n.targetValue)) ||
        (n.targetType === 'batch' && n.targetValue && batchIds.includes(n.targetValue))
    );

    return {
      status: 'success',
      session,
      profile,
      courses,
      batches,
      applications,
      attendanceLogs,
      marks,
      admissionResults,
      certificates,
      routines,
      exams,
      notices,
    };
  }

  app.get('/api/trainer/me', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const payload = buildTrainerDashboard(req.trainerSession!);
    if (!payload) {
      res.status(404).json({ status: 'error', message: 'প্রশিক্ষক প্রোফাইল পাওয়া যায়নি।' });
      return;
    }
    res.json(payload);
  });

  app.put('/api/trainer/profile', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const idx = faculty.findIndex((f) => f.id === session.facultyId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'প্রশিক্ষক প্রোফাইল পাওয়া যায়নি।' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const richPatch = sanitizeFacultyRichProfilePatch(body);
    let nextPhoto = faculty[idx].photoData;
    if (body.photoData !== undefined) {
      nextPhoto =
        String(body.photoData).trim() === ''
          ? undefined
          : (sanitizeImageDataUrl(body.photoData) ?? faculty[idx].photoData);
    }

    // Trainers can update rich profile fields & photo, but cannot alter role, course assignments, or status
    faculty[idx] = {
      ...faculty[idx],
      ...richPatch,
      photoData: nextPhoto,
      updatedAt: formatNow(),
    };
    writeJsonStore(FACULTY_FILE, faculty);
    appendActivityLog(
      'প্রশিক্ষক পোর্টাল',
      'প্রোফাইল হালনাগাদ',
      `${faculty[idx].nameBn} নিজের ডিরেক্টরি প্রোফাইল হালনাগাদ করেছেন।`,
      session.username,
      session.role
    );
    res.json({ status: 'success', profile: faculty[idx] });
  });

  app.post('/api/trainer/change-password', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const body = (req.body || {}) as { currentPassword?: string; newPassword?: string };
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '').trim();
    if (!currentPassword || newPassword.length < 6) {
      res.status(400).json({
        status: 'error',
        message: 'বর্তমান পাসওয়ার্ড এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।',
      });
      return;
    }
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const idx = accounts.findIndex((a) => a.id === session.accountId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }
    const acc = accounts[idx];
    if (!verifyPasswordHash(currentPassword, { salt: acc.salt, hash: acc.hash, createdAt: acc.createdAt })) {
      res.status(401).json({ status: 'error', message: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    accounts[idx] = { ...acc, salt, hash };
    writeJsonStore(STAFF_ACCOUNTS_FILE, accounts);
    res.json({ status: 'success', message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' });
  });

  app.post('/api/trainer/attendance', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const body = req.body as {
      batchId?: string;
      date?: string;
      presentRefs?: string[];
      lateRefs?: string[];
      absentRefs?: string[];
      entries?: AttendanceSessionEntry[];
    };
    const batchId = String(body.batchId || '').trim();
    const date = String(body.date || getTodayDateISO()).trim();
    if (!batchId || !date) {
      res.status(400).json({ status: 'error', message: 'ব্যাচ ও তারিখ নির্বাচন করুন।' });
      return;
    }
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const batch = batches.find((b) => b.id === batchId);
    if (!batch || !session.assignedCourseIds.includes(batch.courseId)) {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের ব্যাচের হাজিরা নিতে পারবেন।',
      });
      return;
    }
    const presentRefs = Array.isArray(body.presentRefs) ? body.presentRefs.map((r) => String(r).toUpperCase()) : [];
    const lateRefs = Array.isArray(body.lateRefs) ? body.lateRefs.map((r) => String(r).toUpperCase()) : [];
    const absentRefs = Array.isArray(body.absentRefs) ? body.absentRefs.map((r) => String(r).toUpperCase()) : [];
    const entries: AttendanceSessionEntry[] = Array.isArray(body.entries)
      ? body.entries
      : [
          ...presentRefs.map((ref) => ({ ref, status: 'উপস্থিত' as const })),
          ...lateRefs.map((ref) => ({ ref, status: 'বিলম্ব' as const })),
          ...absentRefs.map((ref) => ({ ref, status: 'অনুপস্থিত' as const })),
        ];
    const logs = readJsonStore(ATTENDANCE_FILE, getSeedAttendance);
    const sessionId = `${batchId}_${date}`;
    const entry: AttendanceSessionRecord = {
      id: sessionId,
      batchId,
      date,
      presentRefs,
      lateRefs,
      absentRefs,
      entries,
      updatedAt: formatNow(),
    };
    const idx = logs.findIndex((l) => l.id === sessionId);
    if (idx >= 0) logs[idx] = entry;
    else logs.unshift(entry);
    writeJsonStore(ATTENDANCE_FILE, logs);
    appendActivityLog(
      'উপস্থিতি',
      'প্রশিক্ষক হাজিরা সংরক্ষণ',
      `ব্যাচ: ${batch.title}, তারিখ: ${date} (উপস্থিত: ${presentRefs.length}, বিলম্ব: ${lateRefs.length}, অনুপস্থিত: ${absentRefs.length})`,
      session.username,
      session.role
    );
    res.json({ status: 'success', log: entry });
  });

  app.post('/api/trainer/marks', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const body = req.body as Partial<StudentMarkRecord>;
    const traineeRef = normalizeRef(String(body.traineeRef || ''));
    if (!traineeRef) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর রোল নম্বর দিন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const matchedApp = apps.find((a) => a.ref.toUpperCase() === traineeRef);
    const allowedTitles = courses.filter((c) => session.assignedCourseIds.includes(c.id)).map((c) => c.titleBn);
    const allowedBatchIds = batches.filter((b) => session.assignedCourseIds.includes(b.courseId)).map((b) => b.id);

    const targetCourseId = matchedApp?.courseId || body.courseId;
    const targetCourseName = matchedApp?.courseName || body.courseName;
    if (
      !doesRecordMatchTrainerScope(
        { courseId: targetCourseId, courseName: targetCourseName, batchId: matchedApp?.batchId || body.batchId },
        session.assignedCourseIds,
        allowedTitles,
        allowedBatchIds
      )
    ) {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের প্রশিক্ষণার্থীদের নম্বর এন্ট্রি করতে পারবেন।',
      });
      return;
    }

    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    const outcome = computeMarkOutcome(
      Number(body.writtenMarks ?? 0),
      Number(body.practicalMarks ?? 0),
      Number(body.vivaMarks ?? 0),
      Number(body.attendanceMarks ?? 0)
    );
    const existingIdx = marks.findIndex((m) => m.traineeRef.toUpperCase() === traineeRef);
    const existing = existingIdx >= 0 ? marks[existingIdx] : null;
    const item: StudentMarkRecord = {
      id: existing?.id || `mrk-${Date.now()}`,
      traineeRef,
      traineeNameBn: String(body.traineeNameBn || matchedApp?.nameBn || existing?.traineeNameBn || '').trim(),
      traineeNameEn: String(body.traineeNameEn || matchedApp?.nameEn || existing?.traineeNameEn || '').trim().toUpperCase(),
      fatherNameBn: String(body.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || '').trim(),
      courseId: matchedApp?.courseId || existing?.courseId || targetCourseId,
      courseName: String(matchedApp?.courseName || existing?.courseName || targetCourseName || '').trim(),
      batchId: matchedApp?.batchId || existing?.batchId || body.batchId,
      batchTitle: String(matchedApp?.batch || existing?.batchTitle || body.batchTitle || '').trim(),
      shift: String(matchedApp?.shift || existing?.shift || body.shift || '').trim(),
      ...outcome,
      published: existing?.published ?? false,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : existing?.remarks || '',
      updatedAt: formatNow(),
    };
    if (!item.traineeNameBn) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর নাম আবশ্যক।' });
      return;
    }
    if (existingIdx >= 0) marks[existingIdx] = item;
    else marks.unshift(item);
    writeJsonStore(MARKS_FILE, marks);
    appendActivityLog(
      'ফলাফল',
      'প্রশিক্ষক নম্বর সংরক্ষণ',
      `${item.traineeRef} (${item.courseName}) — মোট: ${item.totalMarks} (${item.grade})`,
      session.username,
      session.role
    );
    res.json({ status: 'success', mark: item });
  });

  app.post('/api/trainer/admission-results', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const body = req.body as Partial<AdmissionExamResultRecord>;
    const applicantRef = normalizeRef(String(body.applicantRef || ''));
    if (!applicantRef) {
      res.status(400).json({ status: 'error', message: 'আবেদনকারীর রোল নম্বর দিন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const matchedApp = apps.find((a) => a.ref.toUpperCase() === applicantRef);
    const allowedTitles = courses.filter((c) => session.assignedCourseIds.includes(c.id)).map((c) => c.titleBn);
    const allowedBatchIds = batches.filter((b) => session.assignedCourseIds.includes(b.courseId)).map((b) => b.id);

    if (
      !doesRecordMatchTrainerScope(
        {
          courseId: matchedApp?.courseId || body.courseId,
          courseName: matchedApp?.courseName || body.courseName,
          batchId: matchedApp?.batchId || body.batchId,
        },
        session.assignedCourseIds,
        allowedTitles,
        allowedBatchIds
      )
    ) {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের ভর্তি ফলাফল এন্ট্রি করতে পারবেন।',
      });
      return;
    }
    const list = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const outcome = computeAdmissionOutcome(
      Number(body.writtenScore ?? 0),
      Number(body.practicalVivaScore ?? 0),
      body.resultStatus
    );
    const existingIdx = list.findIndex((r) => r.applicantRef.toUpperCase() === applicantRef);
    const existing = existingIdx >= 0 ? list[existingIdx] : null;
    const nameBn = String(body.applicantNameBn || matchedApp?.nameBn || existing?.applicantNameBn || '').trim();
    if (!nameBn) {
      res.status(400).json({ status: 'error', message: 'আবেদনকারীর নাম আবশ্যক।' });
      return;
    }
    const item: AdmissionExamResultRecord = {
      id: existing?.id || `admres-${Date.now()}`,
      applicantRef,
      applicantNameBn: nameBn,
      applicantNameEn: String(body.applicantNameEn || matchedApp?.nameEn || existing?.applicantNameEn || nameBn).trim().toUpperCase(),
      fatherNameBn: String(body.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || '').trim(),
      courseId: matchedApp?.courseId || existing?.courseId || body.courseId,
      courseName: String(matchedApp?.courseName || existing?.courseName || body.courseName || '').trim(),
      batchId: matchedApp?.batchId || existing?.batchId || body.batchId,
      batchTitle: String(matchedApp?.batch || existing?.batchTitle || body.batchTitle || '').trim(),
      shift: String(matchedApp?.shift || existing?.shift || body.shift || '').trim(),
      ...outcome,
      published: existing?.published ?? false,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : existing?.remarks || '',
      updatedAt: formatNow(),
    };
    if (existingIdx >= 0) list[existingIdx] = item;
    else list.unshift(item);
    const ranked = recomputeAdmissionMeritRanks(list);
    writeJsonStore(ADMISSION_RESULTS_FILE, ranked);
    res.json({ status: 'success', result: ranked.find((r) => r.applicantRef === applicantRef) || item });
  });

  app.post('/api/trainer/routines', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const b = req.body as Partial<ClassRoutineItem>;
    const courseId = String(b.courseId || '').trim();
    if (!courseId || !session.assignedCourseIds.includes(courseId)) {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের রুটিন যোগ করতে পারবেন।',
      });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const course = courses.find((c) => c.id === courseId);
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const me = faculty.find((f) => f.id === session.facultyId);
    const item: ClassRoutineItem = {
      id: `rt-${Date.now()}`,
      courseId,
      courseName: course?.titleBn || String(b.courseName || '').trim(),
      batchId: b.batchId ? String(b.batchId).trim() : undefined,
      batchTitle: String(b.batchTitle || '').trim(),
      shift: String(b.shift || 'সকাল').trim(),
      dayOfWeek: String(b.dayOfWeek || 'রবিবার').trim(),
      startTime: String(b.startTime || '').trim(),
      endTime: String(b.endTime || '').trim(),
      subject: String(b.subject || '').trim(),
      room: String(b.room || me?.officeRoom || '').trim(),
      instructorName: String(b.instructorName || me?.nameBn || session.displayName).trim(),
      createdAt: formatNow(),
    };
    if (!item.subject || !item.startTime || !item.endTime) {
      res.status(400).json({ status: 'error', message: 'বিষয়, শুরুর ও শেষের সময় দিন।' });
      return;
    }
    const list = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    list.unshift(item);
    writeJsonStore(ROUTINES_FILE, list);
    res.json({ status: 'success', routine: item });
  });

  app.delete('/api/trainer/routines/:id', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const id = String(req.params.id || '');
    const list = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    const found = list.find((r) => r.id === id);
    if (!found) {
      res.status(404).json({ status: 'error', message: 'রুটিন পাওয়া যায়নি।' });
      return;
    }
    if (!session.assignedCourseIds.includes(found.courseId)) {
      res.status(403).json({ status: 'error', message: 'অন্য কোর্সের রুটিন মুছতে পারবেন না।' });
      return;
    }
    writeJsonStore(ROUTINES_FILE, list.filter((r) => r.id !== id));
    res.json({ status: 'success' });
  });

  app.post('/api/trainer/exams', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const b = req.body as Partial<ExamScheduleItem>;
    const courseId = String(b.courseId || '').trim();
    if (!courseId || !session.assignedCourseIds.includes(courseId)) {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের পরীক্ষার সূচি যোগ করতে পারবেন।',
      });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const course = courses.find((c) => c.id === courseId);
    const item: ExamScheduleItem = {
      id: `ex-${Date.now()}`,
      title: String(b.title || '').trim(),
      courseId,
      courseName: course?.titleBn || String(b.courseName || '').trim(),
      batchId: b.batchId ? String(b.batchId).trim() : undefined,
      batchTitle: String(b.batchTitle || '').trim(),
      examType: (b.examType as ExamScheduleItem['examType']) || 'ব্যবহারিক',
      examDate: String(b.examDate || '').trim(),
      startTime: String(b.startTime || '').trim(),
      endTime: String(b.endTime || '').trim(),
      room: String(b.room || '').trim(),
      totalMarks: Number(b.totalMarks || 100),
      passMarks: Number(b.passMarks || 50),
      published: false,
      createdAt: formatNow(),
    };
    if (!item.title || !item.examDate) {
      res.status(400).json({ status: 'error', message: 'পরীক্ষার শিরোনাম ও তারিখ দিন।' });
      return;
    }
    const list = readJsonStore(EXAMS_FILE, getSeedExams);
    list.unshift(item);
    writeJsonStore(EXAMS_FILE, list);
    res.json({ status: 'success', exam: item });
  });

  app.delete('/api/trainer/exams/:id', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const id = String(req.params.id || '');
    const list = readJsonStore(EXAMS_FILE, getSeedExams);
    const found = list.find((e) => e.id === id);
    if (!found) {
      res.status(404).json({ status: 'error', message: 'পরীক্ষার সূচি পাওয়া যায়নি।' });
      return;
    }
    if (!session.assignedCourseIds.includes(found.courseId)) {
      res.status(403).json({ status: 'error', message: 'অন্য কোর্সের পরীক্ষা মুছতে পারবেন না।' });
      return;
    }
    writeJsonStore(EXAMS_FILE, list.filter((e) => e.id !== id));
    res.json({ status: 'success' });
  });

  // Trainer-scoped Bulk Documents & Receipts (strictly limited to assigned courses/batches)
  app.get('/api/trainer/bulk-documents', requireTrainerAuth, (req: TrainerAuthRequest, res) => {
    const session = req.trainerSession!;
    const assignedIds = session.assignedCourseIds;
    const allCourses = readJsonStore(COURSES_FILE, getSeedCourses);
    const allBatches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const allApps = readJsonStore(APPS_FILE, getSeedApplications);
    const allPayments = readJsonStore(PAYMENTS_FILE, getSeedPayments);
    const allReceipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);

    const courses = allCourses.filter((c) => assignedIds.includes(c.id));
    const courseTitles = courses.map((c) => c.titleBn);
    const batches = allBatches.filter((b) => assignedIds.includes(b.courseId));
    const batchIds = batches.map((b) => b.id);

    const applications = allApps.filter((a) =>
      doesRecordMatchTrainerScope(a, assignedIds, courseTitles, batchIds)
    );
    const allowedRefs = new Set(
      applications.map((a) => String(a.ref || '').trim().toUpperCase()).filter(Boolean)
    );

    const payments = allPayments.filter((p) => {
      const refUpper = String(p.applicantRef || '').trim().toUpperCase();
      if (refUpper && allowedRefs.has(refUpper)) return true;
      return doesRecordMatchTrainerScope(
        { courseName: p.courseName },
        assignedIds,
        courseTitles,
        batchIds
      );
    });

    const receipts = allReceipts.filter((r) => {
      const refUpper = String(r.payerRef || '').trim().toUpperCase();
      if (refUpper && allowedRefs.has(refUpper)) return true;
      return doesRecordMatchTrainerScope(
        { courseName: r.courseName },
        assignedIds,
        courseTitles,
        batchIds
      );
    });

    res.json({
      status: 'success',
      courses,
      batches,
      applications,
      payments,
      receipts,
    });
  });

  // Public Support Tickets (Create & Track by Mobile)
  app.post('/api/tickets', (req, res) => {
    const body = req.body as Partial<SupportTicket>;
    const applicantName = String(body.applicantName || '').trim().slice(0, 120);
    const mobile = normalizePhone(body.mobile);
    const subject = String(body.subject || '').trim().slice(0, 160);
    const message = String(body.message || '').trim().slice(0, 1500);
    const category = String(body.category || 'অন্যান্য').trim().slice(0, 80);
    const refNo = body.refNo ? normalizeRef(String(body.refNo)) : undefined;

    if (!applicantName || mobile.length !== 11 || !mobile.startsWith('01') || !subject || !message) {
      res.status(400).json({
        status: 'error',
        message: 'নাম, ১১ ডিজিটের মোবাইল নম্বর, বিষয় এবং বিস্তারিত বিবরণ আবশ্যক।',
      });
      return;
    }

    const tickets = readJsonStore(TICKETS_FILE, getSeedTickets);
    let maxNum = 100;
    for (const t of tickets) {
      const m = /^TKT-(\d+)$/i.exec(t.ticketNo || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    const ticketNo = `TKT-${maxNum + 1}`;
    const now = formatNow();
    const item: SupportTicket = {
      id: `tkt-${Date.now()}`,
      ticketNo,
      applicantName,
      mobile,
      refNo,
      category,
      subject,
      message,
      priority: 'সাধারণ',
      status: 'খোলা',
      createdAt: now,
      updatedAt: now,
    };

    tickets.unshift(item);
    writeJsonStore(TICKETS_FILE, tickets);
    res.json({ status: 'success', ticket: item });
  });

  app.get('/api/tickets/track', (req, res) => {
    const mobile = normalizePhone(String(req.query.mobile || ''));
    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    const tickets = readJsonStore(TICKETS_FILE, getSeedTickets);
    const matched = tickets.filter((t) => normalizePhone(t.mobile) === mobile);
    res.json({ status: 'success', tickets: matched });
  });

  // Public summary for home & portal
  app.get('/api/portal-summary', (_req, res) => {
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const notices = readJsonStore(NOTICES_FILE, getSeedNotices).filter(
      (n) => !n.targetType || n.targetType === 'all'
    );
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const settings = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };

    const activeCourses = courses
      .filter((c) => c.active)
      .map((c) => ({
        ...c,
        admissionFee:
          c.admissionFee !== undefined
            ? c.admissionFee
            : c.id === 'driving-auto'
              ? 500
              : c.id === 'computer-office'
                ? 400
                : 300,
      }));
    const activeJobs = jobs.filter((j) => j.active);
    const publicFaculty: PublicFacultyMember[] = faculty
      .filter((f) => f.showOnPublic && f.status !== 'অবসরপ্রাপ্ত')
      .map(toPublicFacultyMember);

    const stats: PortalStats = {
      selectedTrainees: apps.filter((a) => a.appStatus === 'নির্বাচিত').length,
      activeJobs: activeJobs.length,
      placedTrainees: apps.filter((a) => a.traineeStatus === 'চাকরিতে নিযুক্ত').length,
    };

    const publishedAdmissionAll = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults).filter(
      (r) => r.published
    );
    const publishedAdmissionNotices = readJsonStore(
      ADMISSION_NOTICES_FILE,
      getSeedAdmissionNotices
    ).filter((n) => n.published);
    const publishedCourseAll = readJsonStore(MARKS_FILE, getSeedMarks).filter((m) => m.published);
    const activeCertificatesCount = readJsonStore(
      CERTIFICATES_FILE,
      getSeedCertificates
    ).filter((c) => c.status === 'সক্রিয়').length;

    const coursePassedCount = publishedCourseAll.filter((m) => m.passed).length;
    const coursePassRate =
      publishedCourseAll.length > 0
        ? Math.round((coursePassedCount / publishedCourseAll.length) * 100)
        : 0;

    const activeCirculars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars).filter(
      (c) => c.active
    );

    const resolvedBatches = batches.map((b) => ({
      ...b,
      applicationFee: resolveBatchApplicationFee(
        b,
        courses.find((c) => c.id === b.courseId)
      ),
    }));

    res.json({
      stats,
      courses: activeCourses,
      batches: resolvedBatches,
      notices,
      featuredJobs: activeJobs.slice(0, 6),
      featuredCirculars: activeCirculars.slice(0, 4),
      placedHighlights: [],
      faculty: publicFaculty,
      settings,
      publishedResults: {
        admissionResults: [],
        admissionNotices: publishedAdmissionNotices,
        courseResults: [],
        activeCertificatesCount,
        admissionTotalCount: publishedAdmissionAll.length,
        admissionMeritCount: publishedAdmissionAll.filter(
          (r) => r.resultStatus === 'নির্বাচিত (Merit)'
        ).length,
        admissionWaitingCount: publishedAdmissionAll.filter(
          (r) => r.resultStatus === 'অপেক্ষমাণ (Waiting)'
        ).length,
        courseTotalCount: publishedCourseAll.length,
        coursePassedCount,
        coursePassRate,
      },
    });
  });

  // Search application by Roll / NID + Mobile
  app.get('/api/search', async (req, res) => {
    const type = String(req.query.type || 'ref');
    const query = String(req.query.query || '').trim();
    const inputMobile = normalizePhone(String(req.query.mobile || ''));

    if (!query) {
      res.status(400).json({ status: 'error', message: 'অনুসন্ধানের জন্য রোল বা NID নম্বর লিখুন।' });
      return;
    }
    if (inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন।' });
      return;
    }

    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const normalizedRef = normalizeRef(query);

    const localMatch = records.find((r) => {
      if (type === 'nid') {
        return r.nid.trim() === query;
      }
      return (
        r.ref.toUpperCase() === normalizedRef ||
        r.ref.replace(/^[A-Z]+-/i, '') === query
      );
    });

    if (localMatch) {
      if (normalizePhone(localMatch.mobile) !== inputMobile) {
        res.json({
          status: 'error',
          message: 'আপনার দেওয়া মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না। সঠিক মোবাইল নম্বর দিয়ে চেষ্টা করুন।',
        });
        return;
      }
      const refUpper = localMatch.ref.toUpperCase();
      const admissionResult = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults).find(
        (r) => r.applicantRef.toUpperCase() === refUpper && r.published
      );
      const courseResult = readJsonStore(MARKS_FILE, getSeedMarks).find(
        (m) => m.traineeRef.toUpperCase() === refUpper && m.published
      );
      const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).filter(
        (p) => p.applicantRef.toUpperCase() === refUpper
      );
      const smsNotifications = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs).filter(
        (s) =>
          (s.recipientRef && s.recipientRef.toUpperCase() === refUpper) ||
          normalizePhone(s.mobile) === inputMobile
      );
      const enrichedApp =
        !localMatch.paymentStatus && payments.length > 0
          ? {
              ...localMatch,
              paymentStatus: payments[0].status,
              paymentAmount: payments[0].amount,
              paymentTrxId: payments[0].trxId,
              paymentMethod: payments[0].method,
              paidAt: payments[0].paidAt,
            }
          : localMatch;
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const matchedCourse = courses.find((c) => c.id === localMatch.courseId);
      const matchedBatch = batches.find(
        (b) =>
          b.id === localMatch.batchId ||
          (b.title === localMatch.batch && b.courseId === localMatch.courseId)
      );
      const suggestedFee = resolveBatchApplicationFee(matchedBatch, matchedCourse);

      res.json({
        status: 'success',
        data: enrichedApp,
        suggestedFee,
        admissionResult,
        courseResult,
        payments,
        smsNotifications,
      });
      return;
    }

    const upstream = await fetchUpstreamSearch(type, query, inputMobile);
    if (upstream) {
      if (normalizePhone(upstream.mobile) !== inputMobile) {
        res.json({
          status: 'error',
          message: 'আপনার দেওয়া মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না। সঠিক মোবাইল নম্বর দিয়ে চেষ্টা করুন।',
        });
        return;
      }
      const refUpper = upstream.ref.toUpperCase();
      const admissionResult = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults).find(
        (r) => r.applicantRef.toUpperCase() === refUpper && r.published
      );
      const courseResult = readJsonStore(MARKS_FILE, getSeedMarks).find(
        (m) => m.traineeRef.toUpperCase() === refUpper && m.published
      );
      const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).filter(
        (p) => p.applicantRef.toUpperCase() === refUpper
      );
      const smsNotifications = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs).filter(
        (s) =>
          (s.recipientRef && s.recipientRef.toUpperCase() === refUpper) ||
          normalizePhone(s.mobile) === inputMobile
      );
      res.json({
        status: 'success',
        data: upstream,
        admissionResult,
        courseResult,
        payments,
        smsNotifications,
      });
      return;
    }

    res.json({ status: 'error', message: 'এই নম্বরে কোনো আবেদন পাওয়া যায়নি।' });
  });

  // Fetch single application for PDF download (strictly owner-verified, student-owned, or admin)
  app.get('/api/application', async (req, res) => {
    const refRaw = String(req.query.ref || '').trim();
    if (!refRaw) {
      res.status(400).json({ status: 'error', message: 'রোল নম্বর উল্লেখ করা হয়নি।' });
      return;
    }
    const admin = isAdminRequest(req);
    const student = getStudentRequest(req);
    const inputMobile = normalizePhone(String(req.query.mobile || ''));
    if (!admin && !student && (inputMobile.length !== 11 || !inputMobile.startsWith('01'))) {
      res.status(403).json({
        status: 'error',
        code: 'VERIFICATION_REQUIRED',
        message: 'ব্যক্তিগত তথ্যের নিরাপত্তার জন্য আবেদনকারীর নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর যাচাই করুন।',
      });
      return;
    }

    const ref = normalizeRef(refRaw);
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const localMatch = records.find((r) => r.ref.toUpperCase() === ref);
    if (localMatch) {
      if (!isAuthorizedForRecord(req, localMatch.mobile)) {
        res.status(403).json({
          status: 'error',
          code: 'VERIFICATION_REQUIRED',
          message: 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না। শুধুমাত্র আবেদনকারী নিজেই এই ডকুমেন্ট দেখতে পারবেন।',
        });
        return;
      }
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const matchedCourse = courses.find((c) => c.id === localMatch.courseId);
      const matchedBatch = batches.find(
        (b) =>
          b.id === localMatch.batchId ||
          (b.title === localMatch.batch && b.courseId === localMatch.courseId)
      );
      const suggestedFee = resolveBatchApplicationFee(matchedBatch, matchedCourse);
      res.json({ status: 'success', data: localMatch, suggestedFee });
      return;
    }

    const cached = upstreamCache.get(ref);
    if (cached) {
      if (!isAuthorizedForRecord(req, cached.mobile)) {
        res.status(403).json({
          status: 'error',
          code: 'VERIFICATION_REQUIRED',
          message: 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।',
        });
        return;
      }
      res.json({ status: 'success', data: cached });
      return;
    }

    const lookupMobile = inputMobile || (student ? normalizePhone(student.mobile) : '');
    if (lookupMobile.length === 11) {
      const upstream = await fetchUpstreamSearch('ref', ref.replace(/^DBP-/i, ''), lookupMobile);
      if (upstream) {
        if (!isAuthorizedForRecord(req, upstream.mobile)) {
          res.status(403).json({
            status: 'error',
            code: 'VERIFICATION_REQUIRED',
            message: 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।',
          });
          return;
        }
        res.json({ status: 'success', data: upstream });
        return;
      }
    }

    res.status(404).json({ status: 'error', message: 'আবেদনপত্রটি পাওয়া যায়নি।' });
  });

  // Submit new admission application
  app.post('/api/apply', (req, res) => {
    const body = req.body as Partial<ApplyPayload>;
    const mobile = normalizePhone(body.mobile);
    const guardianMobile = normalizePhone(body.guardianMobile);
    const nid = String(body.nid || '').replace(/[^0-9]/g, '');

    if (!body.nameBn || !body.nameEn || !body.dob || !nid || !mobile || !guardianMobile) {
      res.status(400).json({ status: 'error', message: 'সকল আবশ্যক তথ্য সঠিকভাবে পূরণ করুন।' });
      return;
    }

    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const selectedCourse = courses.find((c) => c.id === body.courseId) || courses[0];

    const selectedBatch = body.batchId
      ? batches.find((b) => b.id === body.batchId)
      : batches.find((b) => b.courseId === selectedCourse?.id && b.status === 'ভর্তি খোলা') ||
        batches.find((b) => b.courseId === selectedCourse?.id);

    const todayISO = getTodayDateISO();
    if (selectedBatch) {
      if (selectedBatch.status !== 'ভর্তি খোলা') {
        res.status(400).json({
          status: 'error',
          message: `দুঃখিত, ${selectedBatch.title} ব্যাচের ভর্তি বর্তমানে "${selectedBatch.status}" অবস্থায় রয়েছে।`,
        });
        return;
      }
      if (selectedBatch.applicationDeadline && todayISO > selectedBatch.applicationDeadline) {
        res.status(400).json({
          status: 'error',
          message: `দুঃখিত, ${selectedBatch.title} ব্যাচে আবেদনের শেষ তারিখ (${selectedBatch.applicationDeadline}) অতিক্রান্ত হয়েছে।`,
        });
        return;
      }
      if (selectedBatch.applicationStart && todayISO < selectedBatch.applicationStart) {
        res.status(400).json({
          status: 'error',
          message: `এই ব্যাচে আবেদন শুরু হবে ${selectedBatch.applicationStart} তারিখে।`,
        });
        return;
      }
    }

    const minAge = selectedCourse?.minAge ?? 21;
    const maxAge = selectedCourse?.maxAge ?? 45;

    const age = calculateAgeYears(body.dob);
    if (age === null || age < minAge || age > maxAge) {
      res.status(400).json({
        status: 'error',
        message: `আবেদনকারীর বয়স ${minAge}-${maxAge} বছরের মধ্যে হতে হবে।`,
      });
      return;
    }

    if (
      mobile.length !== 11 ||
      !mobile.startsWith('01') ||
      guardianMobile.length !== 11 ||
      !guardianMobile.startsWith('01')
    ) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }

    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const dup = records.find((r) => r.nid === nid || normalizePhone(r.mobile) === mobile);
    if (dup) {
      res.json({
        status: 'duplicate',
        message: 'এই মোবাইল নম্বর বা NID নম্বর দিয়ে ইতিমধ্যে একটি আবেদন জমা দেওয়া হয়েছে।',
      });
      return;
    }

    const refNo = getNextRef(records, selectedCourse?.codePrefix || 'DBP');
    const bodyExt = req.body as Partial<ApplyPayload> & {
      photoDataUrl?: string;
      nidDocDataUrl?: string;
      certDocDataUrl?: string;
      nidDocName?: string;
      certDocName?: string;
    };
    const photoData =
      body.photo && body.photo.data && body.photo.type
        ? sanitizeSafeUploadDataUrl(`data:${body.photo.type};base64,${body.photo.data}`, 4_000_000)
        : sanitizeSafeUploadDataUrl(bodyExt.photoDataUrl, 4_000_000);
    const nidDocData =
      body.nidFile && body.nidFile.data && body.nidFile.type
        ? sanitizeSafeUploadDataUrl(`data:${body.nidFile.type};base64,${body.nidFile.data}`, 6_000_000)
        : sanitizeSafeUploadDataUrl(bodyExt.nidDocDataUrl, 6_000_000);
    const certDocData =
      body.certFile && body.certFile.data && body.certFile.type
        ? sanitizeSafeUploadDataUrl(`data:${body.certFile.type};base64,${body.certFile.data}`, 6_000_000)
        : sanitizeSafeUploadDataUrl(bodyExt.certDocDataUrl, 6_000_000);

    const sameAsPresent = Boolean(body.sameAsPresent);
    const areaBn = String(body.area || '').trim();
    const postBn = String(body.postOffice || '').trim();
    const upazilaBn = String(body.upazila || '').trim();
    const districtBn = String(body.district || '').trim();
    const divisionBn = String(body.division || '').trim();
    const permDivisionBn = String(body.permanentDivisionBn || '').trim();

    const presentVillageEn = String(body.presentVillageEn || '').trim();
    const presentPostEn = String(body.presentPostEn || '').trim();
    const presentUpazilaEn = String(body.presentUpazilaEn || '').trim();
    const presentDistrictEn = String(body.presentDistrictEn || '').trim();

    const signatureData = sanitizeRasterImageDataUrl(body.signatureData);
    const guardianSignatureData = sanitizeRasterImageDataUrl(body.guardianSignatureData);

    const record: ApplicationRecord = {
      ref: refNo,
      timestamp: formatNow(),
      courseId: selectedCourse?.id || 'driving-auto',
      courseName: selectedCourse?.titleBn || 'ড্রাইভিং উইথ অটোমেকানিক্স',
      nameBn: String(body.nameBn).trim(),
      nameEn: String(body.nameEn).trim().toUpperCase(),
      profession: String(body.profession || '').trim(),
      fnameBn: String(body.fatherNameBn || '').trim(),
      fnameEn: String(body.fatherNameEn).trim().toUpperCase(),
      fProf: String(body.fatherProfession || '').trim(),
      mnameBn: String(body.motherNameBn || '').trim(),
      mnameEn: String(body.motherNameEn || '').trim().toUpperCase(),
      dob: String(body.dob),
      nid,
      maritalStatus: String(body.maritalStatus || ''),
      religion: String(body.religion || 'ইসলাম').trim(),
      nationality: String(body.nationality || 'বাংলাদেশি').trim(),
      email: String(body.email || '').trim(),
      division: divisionBn,
      district: districtBn,
      upazila: upazilaBn,
      postOffice: postBn,
      area: areaBn,
      presentVillageEn,
      presentPostEn,
      presentUpazilaEn,
      presentDistrictEn,
      sameAsPresent,
      permanentDivisionBn: sameAsPresent ? divisionBn : permDivisionBn,
      permanentVillageBn: sameAsPresent ? areaBn : String(body.permanentVillageBn || '').trim(),
      permanentPostBn: sameAsPresent ? postBn : String(body.permanentPostBn || '').trim(),
      permanentUpazilaBn: sameAsPresent ? upazilaBn : String(body.permanentUpazilaBn || '').trim(),
      permanentDistrictBn: sameAsPresent ? districtBn : String(body.permanentDistrictBn || '').trim(),
      permanentVillageEn: sameAsPresent ? presentVillageEn : String(body.permanentVillageEn || '').trim(),
      permanentPostEn: sameAsPresent ? presentPostEn : String(body.permanentPostEn || '').trim(),
      permanentUpazilaEn: sameAsPresent ? presentUpazilaEn : String(body.permanentUpazilaEn || '').trim(),
      permanentDistrictEn: sameAsPresent ? presentDistrictEn : String(body.permanentDistrictEn || '').trim(),
      mobile,
      gMobile: guardianMobile,
      edu: String(body.education || ''),
      inst: String(body.institution || '').trim(),
      shift: String(body.shift || ''),
      hasPassport: String(body.hasPassport || 'না'),
      passportNo: String(body.passportNo || '').trim(),
      prevTraining: String(body.prevTraining || 'না'),
      brtaLicense: String(body.brtaLicense || 'না'),
      photoData,
      nidDocData,
      nidDocName: nidDocData
        ? String(body.nidFile?.name || bodyExt.nidDocName || 'NID').slice(0, 120)
        : undefined,
      certDocData,
      certDocName: certDocData
        ? String(body.certFile?.name || bodyExt.certDocName || 'Certificate').slice(0, 120)
        : undefined,
      signatureData,
      guardianSignatureData,
      appStatus: 'অপেক্ষমাণ',
      traineeStatus: 'প্রক্রিয়াধীন',
      batchId: selectedBatch?.id,
      batch: selectedBatch?.title || selectedCourse?.session || 'জানুয়ারি–মার্চ ২০২৭',
      level: selectedBatch?.level || 'Short Course',
      cycleNo: selectedBatch?.cycleNo || '',
      examDate: selectedBatch?.examDate || selectedCourse?.examDate || 'To Be Announced',
      examTime: selectedBatch?.examTime || '10:00 AM',
      jobReady: false,
    };

    records.unshift(record);
    writeJsonStore(APPS_FILE, records);

    const authHeader = req.headers.authorization || '';
    const stuToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const stuClaims = stuToken ? verifyStudentToken(stuToken) : null;
    if (stuClaims) {
      const profiles = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
      const pIdx = profiles.findIndex((s) => s.profile.id === stuClaims.profileId);
      if (pIdx !== -1) {
        const refs = new Set(profiles[pIdx].submittedRefs || []);
        refs.add(refNo);
        profiles[pIdx].submittedRefs = Array.from(refs);
        if (!profiles[pIdx].profile.linkedRoll) {
          profiles[pIdx].profile.linkedRoll = refNo;
        }
        writeJsonStore(STUDENT_PROFILES_FILE, profiles);
      }
    }

    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    let autoSms: SmsNotificationRecord | null = null;
    if (smsConfig.enabled && smsConfig.autoOnApply) {
      const msg = renderSmsTemplate(smsConfig.applyTemplate, {
        name: record.nameBn,
        ref: record.ref,
        course: record.courseName || '',
        batch: record.batch || '',
        shift: record.shift || '',
        examDate: record.examDate || '',
      });
      autoSms = dispatchSimulatedSms({
        recipientRef: record.ref,
        recipientName: record.nameBn,
        mobile: record.mobile,
        eventType: 'application_submitted',
        message: msg,
        autoTriggered: true,
      });
    }

    sendStudentSystemMail({
      mobile: record.mobile,
      nameBn: record.nameBn,
      ref: record.ref,
      subject: `ভর্তি আবেদন গৃহীত হয়েছে (রোল: ${record.ref})`,
      body: [
        `প্রিয় ${record.nameBn},`,
        '',
        `ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্রে "${record.courseName || 'প্রশিক্ষণ কোর্স'}" (${record.batch || 'চলমান ব্যাচ'}) কোর্সে আপনার অনলাইন ভর্তি আবেদন সফলভাবে গৃহীত হয়েছে।`,
        `আপনার আবেদন রোল নম্বর: ${record.ref}`,
        '',
        'পরবর্তী আপডেট, পেমেন্ট নিশ্চিতকরণ এবং পরীক্ষার ফলাফল এই ইনবক্সেই পাবেন।',
      ].join('\n'),
      label: 'ভর্তি',
    });

    const suggestedFee = resolveBatchApplicationFee(selectedBatch, selectedCourse);

    res.json({
      status: 'success',
      refNo,
      suggestedFee,
      autoSms,
    });
  });

  // ---------------- ONLINE MFS PAYMENT GATEWAY (bKash, Nagad, Rocket) ----------------
  function getDefaultMfsMerchantConfig(): MfsMerchantWalletConfig {
    return {
      bKashNumber: normalizeBdMobile(process.env.MFS_MERCHANT_BKASH || ''),
      bKashAccountType: 'Merchant',
      nagadNumber: normalizeBdMobile(process.env.MFS_MERCHANT_NAGAD || ''),
      nagadAccountType: 'Merchant',
      rocketNumber: normalizeBdMobile(process.env.MFS_MERCHANT_ROCKET || ''),
      rocketAccountType: 'Merchant',
    };
  }

  function readMfsMerchantConfig(): MfsMerchantWalletConfig {
    const saved = readJsonStore(MFS_CONFIG_FILE, getDefaultMfsMerchantConfig);
    return {
      bKashNumber: saved.bKashNumber || normalizeBdMobile(process.env.MFS_MERCHANT_BKASH || ''),
      bKashAccountType: saved.bKashAccountType === 'Personal' ? 'Personal' : 'Merchant',
      nagadNumber: saved.nagadNumber || normalizeBdMobile(process.env.MFS_MERCHANT_NAGAD || ''),
      nagadAccountType: saved.nagadAccountType === 'Personal' ? 'Personal' : 'Merchant',
      rocketNumber: saved.rocketNumber || normalizeBdMobile(process.env.MFS_MERCHANT_ROCKET || ''),
      rocketAccountType: saved.rocketAccountType === 'Personal' ? 'Personal' : 'Merchant',
      updatedAt: saved.updatedAt,
    };
  }

  function getLiveGatewayCapabilities(): Record<MfsProvider, boolean> {
    return {
      bKash: Boolean(
        process.env.BKASH_BASE_URL &&
          process.env.BKASH_APP_KEY &&
          process.env.BKASH_APP_SECRET &&
          process.env.BKASH_USERNAME &&
          process.env.BKASH_PASSWORD
      ),
      Nagad: Boolean(
        process.env.NAGAD_BASE_URL &&
          process.env.NAGAD_MERCHANT_ID &&
          process.env.NAGAD_MERCHANT_PRIVATE_KEY &&
          process.env.NAGAD_PG_PUBLIC_KEY
      ),
      Rocket: Boolean(
        process.env.ROCKET_BASE_URL &&
          process.env.ROCKET_MERCHANT_ID &&
          process.env.ROCKET_USER_ID &&
          process.env.ROCKET_PASSWORD
      ),
    };
  }

  const ALLOWED_MFS_API_HOSTS = new Set<string>([
    'tokenized.pay.bka.sh',
    'tokenized.sandbox.bka.sh',
    'api.mynagad.com',
    'sandbox.mynagad.com',
    'ecom.dutchbanglabank.com',
    'ecomtest.dutchbanglabank.com',
  ]);

  function validateOfficialMfsBaseUrl(rawUrl: string | undefined): string | null {
    if (!rawUrl) return null;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return null;
      if (!ALLOWED_MFS_API_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return null;
    }
  }

  async function verifyTrxWithLiveApi(
    provider: MfsProvider,
    trxId: string,
    expectedAmount: number
  ): Promise<
    | { mode: 'unconfigured' }
    | { mode: 'verified'; providerNote: string }
    | { mode: 'not_found' | 'error'; message: string }
  > {
    const caps = getLiveGatewayCapabilities();
    if (!caps[provider]) {
      return { mode: 'unconfigured' };
    }
    try {
      if (provider === 'bKash') {
        const base = validateOfficialMfsBaseUrl(process.env.BKASH_BASE_URL);
        if (!base) {
          return { mode: 'error', message: 'অনুমোদিত bKash গেটওয়ে URL কনফিগার করা হয়নি।' };
        }
        const tokenRes = await fetch(`${base}/tokenized/checkout/token/grant`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            username: String(process.env.BKASH_USERNAME || ''),
            password: String(process.env.BKASH_PASSWORD || ''),
          },
          body: JSON.stringify({
            app_key: String(process.env.BKASH_APP_KEY || ''),
            app_secret: String(process.env.BKASH_APP_SECRET || ''),
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!tokenRes.ok) return { mode: 'error', message: 'bKash গেটওয়ে অথেনটিকেশন ব্যর্থ হয়েছে।' };
        const tokenJson = (await tokenRes.json()) as { id_token?: string };
        if (!tokenJson.id_token) return { mode: 'error', message: 'bKash টোকেন পাওয়া যায়নি।' };

        const searchRes = await fetch(`${base}/tokenized/checkout/general/searchTransaction`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: tokenJson.id_token,
            'X-APP-Key': String(process.env.BKASH_APP_KEY || ''),
          },
          body: JSON.stringify({ trxID: trxId }),
          signal: AbortSignal.timeout(10000),
        });
        if (!searchRes.ok) return { mode: 'not_found', message: 'bKash-এ এই TrxID পাওয়া যায়নি।' };
        const sJson = (await searchRes.json()) as {
          transactionStatus?: string;
          amount?: string;
          trxID?: string;
        };
        const apiAmount = Math.round(Number(sJson.amount || 0));
        if (
          sJson.transactionStatus === 'Completed' &&
          normalizeTrxId(sJson.trxID || '') === trxId &&
          apiAmount >= Math.round(expectedAmount)
        ) {
          return { mode: 'verified', providerNote: `bKash Live API Verified (৳${apiAmount})` };
        }
        return { mode: 'not_found', message: 'bKash API-তে সমমানের সম্পন্ন লেনদেন মেলেনি।' };
      }
      // Nagad & Rocket live query adapters validate endpoints & await merchant private-key/API response
      const baseEnv =
        provider === 'Nagad' ? process.env.NAGAD_BASE_URL : process.env.ROCKET_BASE_URL;
      const base = validateOfficialMfsBaseUrl(baseEnv);
      if (!base) {
        return { mode: 'error', message: `অনুমোদিত ${provider} গেটওয়ে URL কনফিগার করা হয়নি।` };
      }
      return { mode: 'unconfigured' };
    } catch {
      return { mode: 'error', message: `${provider} সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।` };
    }
  }

  function issueOfficialReceiptForPayment(
    payment: PaymentRecord,
    batchTitle: string,
    issuedBy: string
  ): MoneyReceiptRecord {
    const existing = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const already = existing.find(
      (r) =>
        r.status !== 'বাতিল' &&
        normalizeTrxId(r.trxRef) === normalizeTrxId(payment.trxId)
    );
    if (already) return already;

    const todayIso = new Date().toISOString().slice(0, 10);
    const serial = generateReceiptSerial(existing.length, `${todayIso}T00:00:00Z`);
    const uniqueNo = existing.some((r) => r.receiptNo === serial)
      ? `${serial}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`
      : serial;
    const itemTitle = payment.purpose || 'অনলাইন ভর্তি ও নিবন্ধন ফি';
    const items = [
      {
        id: `it-${Date.now()}`,
        title: itemTitle,
        qty: 1,
        unitPrice: Math.round(payment.amount),
        lineTotal: Math.round(payment.amount),
      },
    ];
    const totals = computeReceiptTotals(items, 0, Math.round(payment.amount));
    const receipt: MoneyReceiptRecord = {
      id: `mrc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNo: uniqueNo,
      issuedDate: todayIso,
      payerNameBn: payment.applicantNameBn,
      payerRef: payment.applicantRef,
      courseName: payment.courseName || 'প্রশিক্ষণ কোর্স',
      batchTitle: batchTitle || '',
      mobile: payment.mobile,
      method: payment.method,
      trxRef: payment.trxId,
      items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      netPayable: totals.netPayable,
      paidAmount: totals.paidAmount,
      dueAmount: totals.dueAmount,
      status: totals.status,
      remarks: `${payment.method} অনলাইন পেমেন্ট (${payment.trxId}) স্বয়ংক্রিয়ভাবে যাচাইকৃত।`,
      issuedBy,
      verifyCode: uniqueNo,
      createdAt: new Date().toISOString(),
    };
    writeJsonStore(MONEY_RECEIPTS_FILE, [receipt, ...existing]);
    return receipt;
  }

  function isDuplicateVerifiedTrxId(
    trxId: string,
    excludePaymentId?: string
  ): boolean {
    const clean = normalizeTrxId(trxId);
    if (!clean) return false;
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const dupPay = payments.some(
      (p) =>
        p.id !== excludePaymentId &&
        normalizeTrxId(p.trxId) === clean &&
        (p.status === 'পরিশোধিত' || p.reconciliationStatus === 'যাচাইকৃত')
    );
    if (dupPay) return true;
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    return receipts.some(
      (r) => r.status !== 'বাতিল' && normalizeTrxId(r.trxRef) === clean
    );
  }

  function finalizeVerifiedMfsPayment(params: {
    payment: PaymentRecord;
    verifiedBy: string;
    note: string;
    statementEntryId?: string;
    intentId?: string;
  }): { payment: PaymentRecord; receipt: MoneyReceiptRecord; sms: SmsNotificationRecord | null } {
    const nowLabel = formatNow();
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appIdx = apps.findIndex(
      (a) => a.ref.toUpperCase() === params.payment.applicantRef.toUpperCase()
    );
    const appRecord = appIdx !== -1 ? apps[appIdx] : undefined;

    const updatedPayment: PaymentRecord = {
      ...params.payment,
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: nowLabel,
      reconciledBy: params.verifiedBy,
      reconciliationNote: params.note.slice(0, 220),
      verifiedBy: params.verifiedBy,
    };

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const pIdx = payments.findIndex((p) => p.id === updatedPayment.id);
    if (pIdx !== -1) {
      payments[pIdx] = updatedPayment;
    } else {
      payments.unshift(updatedPayment);
    }

    const receipt = issueOfficialReceiptForPayment(
      updatedPayment,
      appRecord?.batch || '',
      params.verifiedBy
    );

    let sms: SmsNotificationRecord | null = null;
    if (!updatedPayment.smsSent && appRecord) {
      const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
      if (smsConfig.enabled && smsConfig.autoOnPaymentConfirmed) {
        const msg = renderSmsTemplate(smsConfig.paymentTemplate, {
          name: appRecord.nameBn,
          ref: appRecord.ref,
          course: appRecord.courseName || updatedPayment.courseName,
          batch: appRecord.batch || '',
          amount: updatedPayment.amount,
          method: updatedPayment.method,
          trxId: updatedPayment.trxId,
        });
        sms = dispatchSimulatedSms({
          recipientRef: appRecord.ref,
          recipientName: appRecord.nameBn,
          mobile: appRecord.mobile,
          eventType: 'payment_confirmed',
          message: msg,
          autoTriggered: true,
          trxId: updatedPayment.trxId,
          amount: updatedPayment.amount,
        });
        updatedPayment.smsSent = true;
        if (pIdx !== -1) payments[pIdx] = updatedPayment;
      }
    }
    writeJsonStore(PAYMENTS_FILE, payments);

    if (appIdx !== -1 && appRecord) {
      apps[appIdx] = {
        ...appRecord,
        paymentStatus: 'পরিশোধিত',
        paymentAmount: updatedPayment.amount,
        paymentTrxId: updatedPayment.trxId,
        paymentMethod: updatedPayment.method,
        paidAt: updatedPayment.paidAt,
      };
      writeJsonStore(APPS_FILE, apps);
    }

    if (params.statementEntryId) {
      const stmts = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
      const sIdx = stmts.findIndex((s) => s.id === params.statementEntryId);
      if (sIdx !== -1) {
        stmts[sIdx] = {
          ...stmts[sIdx],
          claimedByPaymentId: updatedPayment.id,
          claimedByReceiptNo: receipt.receiptNo,
          claimedAt: new Date().toISOString(),
        };
        writeJsonStore(MFS_STATEMENTS_FILE, stmts);
      }
    }

    const intents = readJsonStore(MFS_INTENTS_FILE, (): MfsPaymentIntentRecord[] => []);
    const iIdx = intents.findIndex(
      (it) =>
        (params.intentId && it.id === params.intentId) ||
        (it.trxId && normalizeTrxId(it.trxId) === normalizeTrxId(updatedPayment.trxId))
    );
    if (iIdx !== -1) {
      intents[iIdx] = {
        ...intents[iIdx],
        status: 'verified',
        trxId: updatedPayment.trxId,
        paymentId: updatedPayment.id,
        receiptId: receipt.id,
        receiptNo: receipt.receiptNo,
        updatedAt: new Date().toISOString(),
      };
      writeJsonStore(MFS_INTENTS_FILE, intents);
    }

    sendStudentSystemMail({
      mobile: updatedPayment.mobile,
      nameBn: updatedPayment.applicantNameBn,
      ref: updatedPayment.applicantRef,
      subject: `পেমেন্ট যাচাই ও রিসিট ইস্যু হয়েছে (${receipt.receiptNo})`,
      body: [
        `প্রিয় ${updatedPayment.applicantNameBn},`,
        '',
        `আপনার ${updatedPayment.method} পেমেন্ট ৳${updatedPayment.amount} স্বয়ংক্রিয়ভাবে যাচাই সম্পন্ন হয়েছে।`,
        `রিসিট নং: ${receipt.receiptNo}`,
        `ট্রানজেকশন আইডি (TrxID): ${updatedPayment.trxId}`,
        `রোল নম্বর: ${updatedPayment.applicantRef}`,
        '',
        'রিসিটটি সাপোর্ট পেজ থেকে QR কোড দিয়ে যাচাই বা প্রোফাইল থেকে ডাউনলোড করতে পারবেন।',
      ].join('\n'),
      label: 'পেমেন্ট',
    });

    appendActivityLog(
      'আর্থিক',
      'স্বয়ংক্রিয় MFS পেমেন্ট যাচাই',
      `${updatedPayment.method} ${updatedPayment.trxId} — ৳${updatedPayment.amount} → রিসিট ${receipt.receiptNo}`,
      params.verifiedBy,
      'system'
    );

    return { payment: updatedPayment, receipt, sms };
  }

  function verifyWebhookSignature(req: Request, secret: string): boolean {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.startsWith('Bearer ')) {
      const provided = authHeader.slice(7).trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(secret);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
    }
    const sigHeader = String(req.headers['x-webhook-signature'] || '').trim().toLowerCase();
    if (sigHeader) {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(req.body || {}))
        .digest('hex')
        .toLowerCase();
      const a = Buffer.from(sigHeader);
      const b = Buffer.from(expected);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
    }
    return false;
  }

  function runAutoMatchPendingPayments(): {
    matchedCount: number;
    results: Array<{ trxId: string; receiptNo: string; amount: number; method: string }>;
  } {
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const statements = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    const results: Array<{ trxId: string; receiptNo: string; amount: number; method: string }> = [];

    for (const p of payments) {
      const recStatus = p.reconciliationStatus || (p.status === 'পরিশোধিত' ? 'যাচাইকৃত' : 'অপেক্ষমাণ');
      if (recStatus === 'যাচাইকৃত' || p.status === 'পরিশোধিত') continue;
      if (!isMfsProvider(p.method)) continue;
      const match = statements.find(
        (s) => !s.claimedByPaymentId && matchPaymentWithStatement(p, s)
      );
      if (!match) continue;
      const finalized = finalizeVerifiedMfsPayment({
        payment: p,
        verifiedBy: `${match.provider} Auto-Statement Matcher`,
        note: `${match.source === 'webhook' ? 'মার্চেন্ট SMS ওয়েবহুক' : 'অ্যাডমিন স্টেটমেন্ট ইমপোর্ট'}-এর সাথে TrxID ও পরিমাণ যাচাইকৃত`,
        statementEntryId: match.id,
      });
      match.claimedByPaymentId = finalized.payment.id;
      match.claimedByReceiptNo = finalized.receipt.receiptNo;
      results.push({
        trxId: finalized.payment.trxId,
        receiptNo: finalized.receipt.receiptNo,
        amount: finalized.payment.amount,
        method: finalized.payment.method,
      });
    }
    return { matchedCount: results.length, results };
  }

  // Public safe gateway status (NO secrets ever returned!)
  app.get('/api/payments/gateway-config', (_req, res) => {
    const live = getLiveGatewayCapabilities();
    const merchant = readMfsMerchantConfig();
    res.json({
      status: 'success',
      providers: [
        {
          id: 'bKash',
          liveApiConfigured: live.bKash,
          merchantNumber: merchant.bKashNumber,
          accountType: merchant.bKashAccountType,
          verificationMode: live.bKash ? 'live_api' : 'merchant_statement',
        },
        {
          id: 'Nagad',
          liveApiConfigured: live.Nagad,
          merchantNumber: merchant.nagadNumber,
          accountType: merchant.nagadAccountType,
          verificationMode: live.Nagad ? 'live_api' : 'merchant_statement',
        },
        {
          id: 'Rocket',
          liveApiConfigured: live.Rocket,
          merchantNumber: merchant.rocketNumber,
          accountType: merchant.rocketAccountType,
          verificationMode: live.Rocket ? 'live_api' : 'merchant_statement',
        },
      ],
      webhookConfigured: Boolean(process.env.MFS_WEBHOOK_SECRET),
    });
  });

  // Public: Initiate server-locked payment intent for bKash / Nagad / Rocket
  app.post('/api/payments/initiate', (req, res) => {
    const body = req.body as {
      refNo?: string;
      mobile?: string;
      provider?: string;
      purpose?: string;
    };
    const refNo = normalizeRef(String(body.refNo || ''));
    const inputMobile = normalizePhone(body.mobile);
    if (!refNo || inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'আবেদন রোল নম্বর ও ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    if (!isMfsProvider(body.provider)) {
      res.status(400).json({ status: 'error', message: 'bKash, Nagad অথবা Rocket নির্বাচন করুন।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appRecord = apps.find((r) => r.ref.toUpperCase() === refNo);
    if (!appRecord) {
      res.status(404).json({ status: 'error', message: 'এই রোল নম্বরে কোনো আবেদন পাওয়া যায়নি।' });
      return;
    }
    if (normalizePhone(appRecord.mobile) !== inputMobile) {
      res.status(403).json({ status: 'error', message: 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।' });
      return;
    }

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const existingPaid = payments.find(
      (p) => p.applicantRef.toUpperCase() === refNo && p.status === 'পরিশোধিত'
    );
    if (existingPaid) {
      const existingReceipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
      const linkedReceipt = existingReceipts.find(
        (r) => r.status !== 'বাতিল' && normalizeTrxId(r.trxRef) === normalizeTrxId(existingPaid.trxId)
      );
      res.json({
        status: 'success',
        alreadyPaid: true,
        payment: existingPaid,
        receipt: linkedReceipt || null,
        message: `এই আবেদনের ফি ইতিমধ্যে পরিশোধিত (TrxID: ${existingPaid.trxId})।`,
      });
      return;
    }

    // Server-authoritative fee calculation (never trust client-supplied fee amount)
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const matchedCourse = courses.find((c) => c.id === appRecord.courseId);
    const matchedBatch = batches.find(
      (b) =>
        b.id === appRecord.batchId ||
        (b.title === appRecord.batch && b.courseId === appRecord.courseId)
    );
    const serverFee = resolveBatchApplicationFee(matchedBatch, matchedCourse);
    if (serverFee <= 0) {
      res.status(400).json({
        status: 'error',
        message: 'এই ব্যাচে আবেদন ফি বিনামূল্যে (৳০)। অনলাইন পেমেন্টের প্রয়োজন নেই।',
      });
      return;
    }
    const lockedAmount = Math.round(serverFee);

    const liveCaps = getLiveGatewayCapabilities();
    const isLive = liveCaps[body.provider];
    const merchant = readMfsMerchantConfig();
    const merchantNumber =
      body.provider === 'bKash'
        ? merchant.bKashNumber
        : body.provider === 'Nagad'
          ? merchant.nagadNumber
          : merchant.rocketNumber;
    const accountType =
      body.provider === 'bKash'
        ? merchant.bKashAccountType
        : body.provider === 'Nagad'
          ? merchant.nagadAccountType
          : merchant.rocketAccountType;

    const intents = readJsonStore(MFS_INTENTS_FILE, (): MfsPaymentIntentRecord[] => []);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const intentRef = generatePaymentIntentRef(intents.map((i) => i.intentRef));

    const intent: MfsPaymentIntentRecord = {
      id: `mfsi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      intentRef,
      applicantRef: appRecord.ref,
      applicantNameBn: appRecord.nameBn,
      mobile: appRecord.mobile,
      courseId: appRecord.courseId,
      courseName: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
      provider: body.provider,
      amount: lockedAmount,
      purpose: String(body.purpose || 'ভর্তি ও নিবন্ধন ফি').trim().slice(0, 80),
      status: 'initiated',
      verificationMode: isLive ? 'live_api' : 'merchant_statement',
      createdAt: nowIso,
      updatedAt: nowIso,
      expiresAt,
    };

    writeJsonStore(MFS_INTENTS_FILE, [intent, ...intents].slice(0, 2000));
    res.json({
      status: 'success',
      intent,
      merchantNumber,
      accountType,
      liveApiConfigured: isLive,
    });
  });

  // Public: Automated TrxID verification for bKash / Nagad / Rocket
  app.post('/api/payments/verify-transaction', async (req, res) => {
    const body = req.body as {
      intentId?: string;
      refNo?: string;
      mobile?: string;
      provider?: string;
      trxId?: string;
      senderMobile?: string;
    };
    const refNo = normalizeRef(String(body.refNo || ''));
    const inputMobile = normalizePhone(body.mobile);
    if (!refNo || inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'আবেদন রোল ও নিবন্ধিত মোবাইল নম্বর দিন।' });
      return;
    }
    if (!isMfsProvider(body.provider)) {
      res.status(400).json({ status: 'error', message: 'সঠিক পেমেন্ট মাধ্যম (bKash/Nagad/Rocket) দিন।' });
      return;
    }
    const trxCheck = validateTrxIdFormat(body.provider, String(body.trxId || ''));
    if (!trxCheck.valid) {
      res.status(400).json({ status: 'error', message: trxCheck.message });
      return;
    }
    const cleanTrxId = trxCheck.normalized;

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appRecord = apps.find((r) => r.ref.toUpperCase() === refNo);
    if (!appRecord) {
      res.status(404).json({ status: 'error', message: 'আবেদন পাওয়া যায়নি।' });
      return;
    }
    if (normalizePhone(appRecord.mobile) !== inputMobile) {
      res.status(403).json({ status: 'error', message: 'মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।' });
      return;
    }

    const intents = readJsonStore(MFS_INTENTS_FILE, (): MfsPaymentIntentRecord[] => []);
    const matchedIntent = body.intentId
      ? intents.find((i) => i.id === body.intentId && i.applicantRef.toUpperCase() === refNo)
      : undefined;

    // Resolve server-locked amount
    let expectedAmount = matchedIntent ? matchedIntent.amount : 0;
    if (!expectedAmount) {
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const matchedCourse = courses.find((c) => c.id === appRecord.courseId);
      const matchedBatch = batches.find(
        (b) =>
          b.id === appRecord.batchId ||
          (b.title === appRecord.batch && b.courseId === appRecord.courseId)
      );
      const serverFee = resolveBatchApplicationFee(matchedBatch, matchedCourse);
      if (serverFee <= 0) {
        res.status(400).json({
          status: 'error',
          message: 'এই ব্যাচে আবেদন ফি বিনামূল্যে (৳০)। কোনো পেমেন্ট যাচাইয়ের প্রয়োজন নেই।',
        });
        return;
      }
      expectedAmount = Math.round(serverFee);
    }

    // Replay / double-spend protection
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const existingWithSameTrx = payments.find(
      (p) => normalizeTrxId(p.trxId) === cleanTrxId
    );
    if (existingWithSameTrx) {
      if (
        existingWithSameTrx.applicantRef.toUpperCase() === refNo &&
        existingWithSameTrx.status === 'পরিশোধিত'
      ) {
        const receipt = issueOfficialReceiptForPayment(
          existingWithSameTrx,
          appRecord.batch || '',
          existingWithSameTrx.verifiedBy || 'Automated Verification'
        );
        res.json({
          status: 'success',
          verified: true,
          alreadyPaid: true,
          payment: existingWithSameTrx,
          receipt,
          message: `এই TrxID ইতিমধ্যেই যাচাইকৃত ও রিসিট ইস্যু করা হয়েছে (${receipt.receiptNo})।`,
        });
        return;
      }
      if (existingWithSameTrx.applicantRef.toUpperCase() !== refNo) {
        res.status(409).json({
          status: 'error',
          message: 'এই ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই অন্য একটি আবেদনে ব্যবহৃত হয়েছে।',
        });
        return;
      }
    } else if (isDuplicateVerifiedTrxId(cleanTrxId)) {
      res.status(409).json({
        status: 'error',
        message: 'এই ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই একটি মানি রিসিটে ব্যবহৃত হয়েছে।',
      });
      return;
    }

    const senderMobile = normalizeBdMobile(body.senderMobile || inputMobile);
    if (senderMobile.length !== 11 || !senderMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের প্রেরক মোবাইল নম্বর দিন।' });
      return;
    }

    const nowLabel = formatNow();
    const pendingPayment: PaymentRecord = existingWithSameTrx || {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      trxId: cleanTrxId,
      applicantRef: appRecord.ref,
      applicantNameBn: appRecord.nameBn,
      courseId: appRecord.courseId,
      courseName: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
      mobile: appRecord.mobile,
      amount: expectedAmount,
      method: body.provider,
      channelCategory: 'MOBILE_BANKING',
      providerName: body.provider,
      maskedAccount: `${body.provider} (${senderMobile.slice(0, 3)}••••${senderMobile.slice(-3)})`,
      payerMobile: senderMobile,
      purpose: matchedIntent?.purpose || 'ভর্তি ও নিবন্ধন ফি',
      status: 'অপেক্ষমাণ',
      reconciliationStatus: 'অপেক্ষমাণ',
      reconciliationNote: 'স্বয়ংক্রিয় SMS / মার্চেন্ট স্টেটমেন্ট যাচাইয়ের অপেক্ষায়',
      smsSent: false,
      paidAt: nowLabel,
      verifiedBy: 'Pending Auto-Verification',
    };

    // 1) Try live official API verification if env credentials are configured
    const apiResult = await verifyTrxWithLiveApi(body.provider, cleanTrxId, expectedAmount);
    if (apiResult.mode === 'verified') {
      const finalized = finalizeVerifiedMfsPayment({
        payment: pendingPayment,
        verifiedBy: `${body.provider} Live API`,
        note: apiResult.providerNote,
        intentId: matchedIntent?.id,
      });
      res.json({
        status: 'success',
        verified: true,
        payment: finalized.payment,
        receipt: finalized.receipt,
        sms: finalized.sms,
        message: `${body.provider} লাইভ গেটওয়ে থেকে পেমেন্ট যাচাই সম্পন্ন ও রিসিট (${finalized.receipt.receiptNo}) ইস্যু হয়েছে।`,
      });
      return;
    }

    // 2) Try matching against verified merchant SMS / statement feed (webhook or admin import)
    const statements = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    const matchedStmt = statements.find(
      (s) =>
        !s.claimedByPaymentId &&
        matchPaymentWithStatement(
          { method: body.provider as string, trxId: cleanTrxId, amount: expectedAmount },
          s
        )
    );
    if (matchedStmt) {
      const finalized = finalizeVerifiedMfsPayment({
        payment: pendingPayment,
        verifiedBy: `${body.provider} Auto-Statement Matcher`,
        note: `${matchedStmt.source === 'webhook' ? 'মার্চেন্ট SMS ওয়েবহুক' : 'অ্যাডমিন স্টেটমেন্ট ইমপোর্ট'}-এর সাথে স্বয়ংক্রিয়ভাবে যাচাইকৃত`,
        statementEntryId: matchedStmt.id,
        intentId: matchedIntent?.id,
      });
      res.json({
        status: 'success',
        verified: true,
        payment: finalized.payment,
        receipt: finalized.receipt,
        sms: finalized.sms,
        message: `ট্রানজেকশনটি স্বয়ংক্রিয়ভাবে যাচাই সম্পন্ন হয়েছে এবং রিসিট (${finalized.receipt.receiptNo}) তৈরি হয়েছে।`,
      });
      return;
    }

    // 3) No live API/statement match yet — record strictly as PENDING (never auto-approve blindly!)
    if (!existingWithSameTrx) {
      payments.unshift(pendingPayment);
      writeJsonStore(PAYMENTS_FILE, payments);
    }
    if (matchedIntent) {
      const idx = intents.findIndex((i) => i.id === matchedIntent.id);
      if (idx !== -1) {
        intents[idx] = {
          ...intents[idx],
          status: 'pending_verification',
          trxId: cleanTrxId,
          paymentId: pendingPayment.id,
          updatedAt: new Date().toISOString(),
        };
        writeJsonStore(MFS_INTENTS_FILE, intents);
      }
    }

    appendActivityLog(
      'আর্থিক',
      'MFS পেমেন্ট অপেক্ষমাণ নিবন্ধন',
      `${body.provider} ${cleanTrxId} — ${appRecord.ref} (৳${expectedAmount})`,
      appRecord.ref,
      'student'
    );

    res.json({
      status: 'success',
      verified: false,
      payment: pendingPayment,
      receipt: null,
      message:
        apiResult.mode === 'not_found'
          ? `${body.provider} API-তে এখনো লেনদেনটি নিশ্চিত হয়নি; এটি অপেক্ষমাণ হিসেবে সংরক্ষিত হয়েছে।`
          : 'আপনার TrxID নিরাপদভাবে সংরক্ষিত হয়েছে। মার্চেন্ট SMS/স্টেটমেন্ট মিললেই স্বয়ংক্রিয়ভাবে রিসিট ইস্যু হবে।',
    });
  });

  // Public: Check payment verification status (requires ref + mobile ownership check)
  app.get('/api/payments/status/:intentId', (req, res) => {
    const intentId = String(req.params.intentId || '').trim();
    const refNo = normalizeRef(String(req.query.ref || ''));
    const inputMobile = normalizePhone(String(req.query.mobile || ''));
    if (!intentId || !refNo || inputMobile.length !== 11) {
      res.status(400).json({ status: 'error', message: 'তথ্য অসম্পূর্ণ।' });
      return;
    }
    const intents = readJsonStore(MFS_INTENTS_FILE, (): MfsPaymentIntentRecord[] => []);
    const intent = intents.find(
      (i) => i.id === intentId && i.applicantRef.toUpperCase() === refNo
    );
    if (!intent || normalizePhone(intent.mobile) !== inputMobile) {
      res.status(404).json({ status: 'error', message: 'পেমেন্ট ইনটেন্ট পাওয়া যায়নি।' });
      return;
    }
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const payment = intent.paymentId
      ? payments.find((p) => p.id === intent.paymentId) || null
      : null;
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const receipt = intent.receiptId
      ? receipts.find((r) => r.id === intent.receiptId) || null
      : null;
    res.json({ status: 'success', intent, payment, receipt });
  });

  // Authenticated Webhook: Receive incoming bKash/Nagad/Rocket merchant SMS notifications
  app.post('/api/webhooks/mfs-sms', (req, res) => {
    const secret = String(process.env.MFS_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({ status: 'error', message: 'Webhook secret not configured on server.' });
      return;
    }
    if (!verifyWebhookSignature(req, secret)) {
      res.status(401).json({ status: 'error', message: 'Unauthorized webhook signature.' });
      return;
    }

    const body = req.body as {
      smsText?: string;
      provider?: string;
      trxId?: string;
      amount?: number;
      senderMobile?: string;
      reference?: string;
    };

    let parsedEntries = body.smsText ? parseMfsSmsText(String(body.smsText)) : [];
    if (parsedEntries.length === 0 && isMfsProvider(body.provider) && body.trxId && body.amount) {
      const cleanAmt = Math.round(Number(body.amount));
      const cleanTrx = normalizeTrxId(String(body.trxId));
      if (cleanAmt > 0 && cleanTrx.length >= 8) {
        parsedEntries = [
          {
            provider: body.provider,
            trxId: cleanTrx,
            amount: cleanAmt,
            senderMobile: normalizeBdMobile(body.senderMobile) || undefined,
            reference: body.reference ? String(body.reference).slice(0, 60) : undefined,
            rawSnippet: `${body.provider} ${cleanTrx} ৳${cleanAmt}`,
          },
        ];
      }
    }

    if (parsedEntries.length === 0) {
      res.status(400).json({ status: 'error', message: 'No valid MFS transaction found in payload.' });
      return;
    }

    const existing = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    const nowIso = new Date().toISOString();
    let added = 0;
    for (const entry of parsedEntries) {
      const dup = existing.some(
        (s) => s.provider === entry.provider && normalizeTrxId(s.trxId) === normalizeTrxId(entry.trxId)
      );
      if (dup) continue;
      existing.unshift({
        id: `mfsst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        provider: entry.provider,
        trxId: entry.trxId,
        amount: entry.amount,
        senderMobile: entry.senderMobile,
        reference: entry.reference,
        source: 'webhook',
        rawSnippet: entry.rawSnippet,
        importedAt: nowIso,
      });
      added++;
    }
    if (added > 0) {
      writeJsonStore(MFS_STATEMENTS_FILE, existing.slice(0, 5000));
    }

    const matchResult = runAutoMatchPendingPayments();
    res.json({
      status: 'success',
      added,
      matchedCount: matchResult.matchedCount,
      matched: matchResult.results,
    });
  });

  // Admin: Merchant display wallet numbers config (NO API secrets!)
  app.get('/api/admin/mfs-merchant-config', requireAdminAuth, (_req, res) => {
    res.json({
      status: 'success',
      config: readMfsMerchantConfig(),
      liveApi: getLiveGatewayCapabilities(),
      webhookConfigured: Boolean(process.env.MFS_WEBHOOK_SECRET),
    });
  });

  app.patch('/api/admin/mfs-merchant-config', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const body = req.body as Partial<MfsMerchantWalletConfig>;
    const current = readMfsMerchantConfig();
    const updated: MfsMerchantWalletConfig = {
      bKashNumber:
        body.bKashNumber !== undefined
          ? normalizeBdMobile(body.bKashNumber)
          : current.bKashNumber,
      bKashAccountType: body.bKashAccountType === 'Personal' ? 'Personal' : body.bKashAccountType === 'Merchant' ? 'Merchant' : current.bKashAccountType,
      nagadNumber:
        body.nagadNumber !== undefined
          ? normalizeBdMobile(body.nagadNumber)
          : current.nagadNumber,
      nagadAccountType: body.nagadAccountType === 'Personal' ? 'Personal' : body.nagadAccountType === 'Merchant' ? 'Merchant' : current.nagadAccountType,
      rocketNumber:
        body.rocketNumber !== undefined
          ? normalizeBdMobile(body.rocketNumber)
          : current.rocketNumber,
      rocketAccountType: body.rocketAccountType === 'Personal' ? 'Personal' : body.rocketAccountType === 'Merchant' ? 'Merchant' : current.rocketAccountType,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStore(MFS_CONFIG_FILE, updated);
    appendActivityLog(
      'আর্থিক',
      'MFS মার্চেন্ট নম্বর আপডেট',
      `bKash: ${updated.bKashNumber || '-'} | Nagad: ${updated.nagadNumber || '-'} | Rocket: ${updated.rocketNumber || '-'}`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', config: updated });
  });

  // Admin: List imported/webhook MFS statement feed
  app.get('/api/admin/mfs-statements', requireAdminAuth, (_req, res) => {
    const statements = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    res.json({ status: 'success', statements });
  });

  // Admin: Bulk import bKash/Nagad/Rocket SMS messages or CSV lines & auto-verify pending payments
  app.post('/api/admin/mfs-statements/import', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawText = String((req.body as { text?: string })?.text || '');
    const parsed = parseMfsSmsText(rawText);
    if (parsed.length === 0) {
      res.status(400).json({
        status: 'error',
        message: 'বৈধ কোনো bKash/Nagad/Rocket SMS বা CSV লাইন পাওয়া যায়নি।',
      });
      return;
    }
    const existing = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    const nowIso = new Date().toISOString();
    let added = 0;
    let skipped = 0;
    for (const entry of parsed) {
      const dup = existing.some(
        (s) => s.provider === entry.provider && normalizeTrxId(s.trxId) === normalizeTrxId(entry.trxId)
      );
      if (dup) {
        skipped++;
        continue;
      }
      existing.unshift({
        id: `mfsst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        provider: entry.provider,
        trxId: entry.trxId,
        amount: entry.amount,
        senderMobile: entry.senderMobile,
        reference: entry.reference,
        source: 'admin_import',
        rawSnippet: entry.rawSnippet,
        importedAt: nowIso,
      });
      added++;
    }
    writeJsonStore(MFS_STATEMENTS_FILE, existing.slice(0, 5000));
    const matchResult = runAutoMatchPendingPayments();
    const updatedStatements = readJsonStore(MFS_STATEMENTS_FILE, (): MfsStatementRecord[] => []);
    appendActivityLog(
      'আর্থিক',
      'MFS স্টেটমেন্ট ইমপোর্ট ও অটো-ভেরিফাই',
      `নতুন: ${added}টি, স্কিপ: ${skipped}টি, অটো-ম্যাচ: ${matchResult.matchedCount}টি`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({
      status: 'success',
      parsedCount: parsed.length,
      added,
      skipped,
      matchedCount: matchResult.matchedCount,
      matched: matchResult.results,
      statements: updatedStatements,
    });
  });

  // Admin: Trigger auto-match pass on all pending MFS payments
  app.post('/api/admin/payments/auto-match', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const matchResult = runAutoMatchPendingPayments();
    appendActivityLog(
      'আর্থিক',
      'পেন্ডিং পেমেন্ট অটো-ম্যাচ',
      `ম্যাচ ও যাচাই সম্পন্ন: ${matchResult.matchedCount}টি`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({
      status: 'success',
      matchedCount: matchResult.matchedCount,
      matched: matchResult.results,
    });
  });

  // Public Simulated Payment Confirmation (requires exact ref + registered mobile verification)
  app.post('/api/payments/confirm', (req, res) => {
    const body = req.body as {
      refNo?: string;
      mobile?: string;
      method?: PaymentMethod;
      channelCategory?: PaymentChannelCategory;
      providerName?: string;
      maskedAccount?: string;
      payerMobile?: string;
      amount?: number;
      purpose?: string;
      simulateSmsFailure?: boolean;
    };
    const refNo = normalizeRef(String(body.refNo || ''));
    const inputMobile = normalizePhone(body.mobile);
    const allowedMethods = new Set<PaymentMethod>([
      'bKash',
      'Nagad',
      'Rocket',
      'Upay',
      'CellFin',
      'Net Banking',
      'Card',
      'Office Counter',
    ]);
    const method: PaymentMethod = allowedMethods.has(body.method as PaymentMethod)
      ? (body.method as PaymentMethod)
      : 'bKash';

    const allowedChannels = new Set<PaymentChannelCategory>([
      'CARDS',
      'MOBILE_BANKING',
      'NET_BANKING',
      'COUNTER',
    ]);
    const channelCategory: PaymentChannelCategory = allowedChannels.has(
      body.channelCategory as PaymentChannelCategory
    )
      ? (body.channelCategory as PaymentChannelCategory)
      : method === 'Card'
        ? 'CARDS'
        : method === 'Net Banking'
          ? 'NET_BANKING'
          : method === 'Office Counter'
            ? 'COUNTER'
            : 'MOBILE_BANKING';

    const providerName = String(body.providerName || method)
      .trim()
      .slice(0, 48);
    // Strip any unmasked long digit runs (>= 12 digits) if passed accidentally
    const rawMasked = String(body.maskedAccount || '').trim().slice(0, 48);
    const safeMaskedAccount = /\d{12,}/.test(rawMasked)
      ? `•••• ${rawMasked.replace(/\D/g, '').slice(-4)}`
      : rawMasked || undefined;

    if (!refNo) {
      res.status(400).json({ status: 'error', message: 'আবেদন রোল নম্বর উল্লেখ করুন।' });
      return;
    }
    if (inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'আবেদনে ব্যবহৃত ১১ ডিজিটের সঠিক মোবাইল নম্বর দিন।' });
      return;
    }

    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const appIdx = records.findIndex((r) => r.ref.toUpperCase() === refNo);
    if (appIdx === -1) {
      res.status(404).json({ status: 'error', message: 'এই রোল নম্বরে কোনো আবেদন পাওয়া যায়নি।' });
      return;
    }

    const appRecord = records[appIdx];
    if (normalizePhone(appRecord.mobile) !== inputMobile) {
      res.status(403).json({
        status: 'error',
        message: 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।',
      });
      return;
    }

    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const matchedCourse = courses.find((c) => c.id === appRecord.courseId);
    const matchedBatch = batches.find(
      (b) =>
        b.id === appRecord.batchId ||
        (b.title === appRecord.batch && b.courseId === appRecord.courseId)
    );
    const resolvedBatchFee = resolveBatchApplicationFee(matchedBatch, matchedCourse);
    const requestedAmount = Number(normalizeServerDigits(body.amount));
    const amount =
      Number.isFinite(requestedAmount) && requestedAmount >= 0 && requestedAmount <= 50000
        ? Math.round(requestedAmount)
        : Math.max(0, resolvedBatchFee);

    const payerMobile = body.payerMobile ? normalizePhone(body.payerMobile) : inputMobile;
    if (
      (method === 'bKash' ||
        method === 'Nagad' ||
        method === 'Rocket' ||
        method === 'Upay' ||
        method === 'CellFin') &&
      (payerMobile.length !== 11 || !payerMobile.startsWith('01'))
    ) {
      res.status(400).json({
        status: 'error',
        message: 'পেমেন্টের জন্য ১১ ডিজিটের বৈধ মোবাইল অ্যাকাউন্ট নম্বর দিন।',
      });
      return;
    }

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments);
    const existingPaid = payments.find(
      (p) => p.applicantRef.toUpperCase() === refNo && p.status === 'পরিশোধিত'
    );
    if (existingPaid) {
      res.json({
        status: 'success',
        alreadyPaid: true,
        payment: existingPaid,
        sms: null,
        message: `এই আবেদনের ফি ইতিমধ্যে পরিশোধিত (TrxID: ${existingPaid.trxId})।`,
      });
      return;
    }

    const trxId = generateTrxId(method);
    const paidAt = formatNow();
    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };

    let sms: SmsNotificationRecord | null = null;
    if (smsConfig.enabled && smsConfig.autoOnPaymentConfirmed) {
      const msg = renderSmsTemplate(smsConfig.paymentTemplate, {
        name: appRecord.nameBn,
        ref: appRecord.ref,
        course: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
        batch: appRecord.batch || '',
        amount,
        method: providerName || method,
        trxId,
      });
      sms = dispatchSimulatedSms({
        recipientRef: appRecord.ref,
        recipientName: appRecord.nameBn,
        mobile: appRecord.mobile,
        eventType: 'payment_confirmed',
        message: msg,
        autoTriggered: true,
        trxId,
        amount,
        status: body.simulateSmsFailure ? 'Failed (Simulated)' : 'Delivered (Simulated)',
      });
    }

    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      trxId,
      applicantRef: appRecord.ref,
      applicantNameBn: appRecord.nameBn,
      courseId: appRecord.courseId,
      courseName: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
      mobile: appRecord.mobile,
      amount,
      method,
      channelCategory,
      providerName,
      maskedAccount: safeMaskedAccount,
      payerMobile,
      purpose: String(body.purpose || 'ভর্তি ও নিবন্ধন ফি').trim().slice(0, 80),
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: paidAt,
      reconciledBy: `${providerName || method} Gateway (Simulation)`,
      reconciliationNote: `${channelCategory} গেটওয়ে চ্যানেলের মাধ্যমে স্বয়ংক্রিয় ভেরিফিকেশন সম্পন্ন`,
      smsSent: Boolean(sms && sms.status === 'Delivered (Simulated)'),
      paidAt,
      verifiedBy: `${providerName || method} Gateway`,
    };

    payments.unshift(payment);
    writeJsonStore(PAYMENTS_FILE, payments);

    sendStudentSystemMail({
      mobile: appRecord.mobile,
      nameBn: appRecord.nameBn,
      ref: appRecord.ref,
      subject: `পেমেন্ট নিশ্চিত হয়েছে (TrxID: ${trxId})`,
      body: [
        `প্রিয় ${appRecord.nameBn},`,
        '',
        `"${appRecord.courseName || 'প্রশিক্ষণ কোর্স'}" কোর্সের ফি ৳${amount} (${providerName || method}) সফলভাবে পরিশোধিত হয়েছে।`,
        `রোল নম্বর: ${appRecord.ref}`,
        `ট্রানজেকশন আইডি (TrxID): ${trxId}`,
        `উদ্দেশ্য: ${payment.purpose}`,
        '',
        'রসিদটি প্রোফাইলের আবেদন ও ফলাফল অংশ থেকে ডাউনলোড করতে পারবেন।',
      ].join('\n'),
      label: 'পেমেন্ট',
    });

    records[appIdx] = {
      ...appRecord,
      paymentStatus: 'পরিশোধিত',
      paymentAmount: amount,
      paymentTrxId: trxId,
      paymentMethod: method,
      paidAt,
    };
    writeJsonStore(APPS_FILE, records);

    res.json({
      status: 'success',
      payment,
      sms,
      application: records[appIdx],
    });
  });

  // Public Applicant Simulated SMS Inbox (requires matching ref + mobile)
  app.get('/api/sms/inbox', (req, res) => {
    const refNo = normalizeRef(String(req.query.ref || ''));
    const inputMobile = normalizePhone(String(req.query.mobile || ''));
    if (!refNo || inputMobile.length !== 11 || !inputMobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'রোল নম্বর এবং ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const appRecord = records.find((r) => r.ref.toUpperCase() === refNo);
    if (!appRecord || normalizePhone(appRecord.mobile) !== inputMobile) {
      res.status(403).json({ status: 'error', message: 'আবেদন রোল ও মোবাইল নম্বর মেলেনি।' });
      return;
    }

    const smsNotifications = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs).filter(
      (s) =>
        (s.recipientRef && s.recipientRef.toUpperCase() === refNo) ||
        normalizePhone(s.mobile) === inputMobile
    );
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).filter(
      (p) => p.applicantRef.toUpperCase() === refNo
    );
    res.json({ status: 'success', smsNotifications, payments });
  });

  // Trainees Directory (anonymous aggregate counts public; individual records admin-only)
  app.get('/api/trainees', (req, res) => {
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const selected = records.filter((r) => r.appStatus === 'নির্বাচিত');
    const courseCountsMap = new Map<string, number>();
    for (const r of selected) {
      const key = r.courseName || 'অন্যান্য';
      courseCountsMap.set(key, (courseCountsMap.get(key) || 0) + 1);
    }
    const stats = {
      totalSelected: selected.length,
      totalInTraining: selected.filter((r) => r.traineeStatus === 'প্রশিক্ষণরত').length,
      totalCertified: selected.filter((r) => r.traineeStatus === 'উত্তীর্ণ ও সনদপ্রাপ্ত').length,
      totalPlaced: selected.filter((r) => r.traineeStatus === 'চাকরিতে নিযুক্ত').length,
      totalJobReady: selected.filter((r) => Boolean(r.jobReady)).length,
      courseCounts: Array.from(courseCountsMap.entries()).map(([courseName, count]) => ({
        courseName,
        count,
      })),
    };
    if (isAdminRequest(req)) {
      res.json({ trainees: selected.map(toPublicTrainee), restricted: false, stats });
      return;
    }
    res.json({ trainees: [], restricted: true, stats });
  });

  // Trainee Career Readiness Profile Update (verified by Roll + Mobile)
  app.patch('/api/trainees/career-profile', (req, res) => {
    const body = req.body as {
      ref?: string;
      mobile?: string;
      jobReady?: boolean;
      preferredWorkArea?: string;
      skillsSummary?: string;
    };
    const ref = normalizeRef(String(body.ref || ''));
    const mobile = normalizePhone(body.mobile);
    if (!ref || mobile.length !== 11) {
      res.status(400).json({ status: 'error', message: 'রোল ও ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }

    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const idx = records.findIndex(
      (r) => r.ref.toUpperCase() === ref && normalizePhone(r.mobile) === mobile
    );
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'রোল ও মোবাইল নম্বর মেলেনি।' });
      return;
    }

    if (records[idx].appStatus !== 'নির্বাচিত') {
      res.status(403).json({
        status: 'error',
        message: 'শুধুমাত্র নির্বাচিত প্রশিক্ষণার্থীরা ক্যারিয়ার প্রোফাইল আপডেট করতে পারবেন।',
      });
      return;
    }

    records[idx] = {
      ...records[idx],
      jobReady: Boolean(body.jobReady),
      preferredWorkArea: String(body.preferredWorkArea || '').trim(),
      skillsSummary: String(body.skillsSummary || '').trim(),
    };
    writeJsonStore(APPS_FILE, records);
    res.json({ status: 'success', trainee: toPublicTrainee(records[idx]) });
  });

  // Public Jobs Portal endpoints
  app.get('/api/jobs', (_req, res) => {
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs).filter((j) => j.active);
    const jobCirculars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars).filter(
      (c) => c.active
    );
    const jobApps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const stats: JobPortalStats = {
      totalJobs: jobs.length,
      totalVacancies: jobs.reduce((sum, j) => sum + (Number(j.vacancies) || 0), 0),
      shortlistedCount: jobApps.filter((a) => a.status === 'শর্টলিস্টেড').length,
      interviewCount: jobApps.filter((a) => a.status === 'সাক্ষাৎকার').length,
      placedCount: jobApps.filter((a) => a.status === 'নিয়োগপ্রাপ্ত').length,
    };
    res.json({ jobs, jobCirculars, stats });
  });

  app.get('/api/jobs/track', (req, res) => {
    const mobile = normalizePhone(String(req.query.mobile || ''));
    const appId = String(req.query.appId || '').trim();
    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const matched = apps.filter((a) => {
      const sameMobile = normalizePhone(a.mobile) === mobile;
      if (!sameMobile) return false;
      if (appId) return a.id.toLowerCase() === appId.toLowerCase();
      return true;
    });
    res.json({ status: 'success', applications: matched });
  });

  app.post('/api/jobs/:id/apply', (req, res) => {
    const jobId = String(req.params.id || '');
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const job = jobs.find((j) => j.id === jobId && j.active);
    if (!job) {
      res.status(404).json({ status: 'error', message: 'চাকরির বিজ্ঞপ্তিটি পাওয়া যায়নি।' });
      return;
    }

    const trimText = (val: unknown, maxLen = 160): string =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

    const sanitizeAddress = (raw: unknown): JobAddressInfo | undefined => {
      if (!raw || typeof raw !== 'object') return undefined;
      const obj = raw as Record<string, unknown>;
      return {
        careOf: trimText(obj.careOf, 120),
        village: trimText(obj.village, 180),
        district: trimText(obj.district, 80),
        upazila: trimText(obj.upazila, 80),
        postOffice: trimText(obj.postOffice, 100),
        postCode: trimText(obj.postCode, 20),
      };
    };

    const sanitizeEdu = (raw: unknown): JobEducationInfo | undefined => {
      if (!raw || typeof raw !== 'object') return undefined;
      const obj = raw as Record<string, unknown>;
      const examination = trimText(obj.examination, 80);
      const boardOrUniversity = trimText(obj.boardOrUniversity, 120);
      const rollOrSubject = trimText(obj.rollOrSubject, 100);
      const result = trimText(obj.result, 60);
      const resultValue = trimText(obj.resultValue, 40);
      const groupOrDuration = trimText(obj.groupOrDuration, 80);
      const passingYear = trimText(obj.passingYear, 10);
      if (
        !examination &&
        !boardOrUniversity &&
        !rollOrSubject &&
        !result &&
        !groupOrDuration &&
        !passingYear
      ) {
        return undefined;
      }
      return {
        examination,
        boardOrUniversity,
        rollOrSubject,
        result,
        resultValue: resultValue || undefined,
        groupOrDuration,
        passingYear,
      };
    };

    const body = (req.body || {}) as Record<string, unknown>;
    const mobile = normalizePhone(typeof body.mobile === 'string' ? body.mobile : '');
    const confirmMobileRaw =
      typeof body.confirmMobile === 'string' ? normalizePhone(body.confirmMobile) : '';
    const applicantName = trimText(body.applicantName, 120) || trimText(body.applicantNameBn, 120);
    const trade = trimText(body.trade, 120);

    if (!applicantName || mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক নাম ও ১১ ডিজিটের মোবাইল নম্বর (01XXXXXXXXX) দিন।',
      });
      return;
    }

    if (confirmMobileRaw && confirmMobileRaw !== mobile) {
      res.status(400).json({
        status: 'error',
        message: 'Mobile Number এবং Confirm Mobile Number মিলতে হবে।',
      });
      return;
    }

    const email = trimText(body.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক ইমেইল ঠিকানা দিন।',
      });
      return;
    }

    const hasNid = trimText(body.hasNid, 10);
    const nidNumber = trimText(body.nidNumber, 30);
    if (hasNid === 'Yes' && nidNumber.length < 10) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক জাতীয় পরিচয়পত্র (NID) নম্বর দিন।',
      });
      return;
    }

    const hasBirthReg = trimText(body.hasBirthReg, 10);
    const birthRegNumber = trimText(body.birthRegNumber, 30);
    if (hasBirthReg === 'Yes' && birthRegNumber.length < 10) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক জন্ম নিবন্ধন নম্বর দিন।',
      });
      return;
    }

    const jobApps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const dup = jobApps.find((a) => a.jobId === jobId && normalizePhone(a.mobile) === mobile);
    if (dup) {
      res.json({
        status: 'duplicate',
        message: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে এই পদে আবেদন করা হয়েছে।',
      });
      return;
    }

    const presentAddress = sanitizeAddress(body.presentAddress);
    const sameAsPresent = Boolean(body.sameAsPresent);
    const permanentAddress =
      sameAsPresent && presentAddress
        ? { ...presentAddress }
        : sanitizeAddress(body.permanentAddress);

    const hasJobExperience = Boolean(body.hasJobExperience);
    const sanitizedExperiences: JobExperienceItem[] = [];
    if (hasJobExperience && Array.isArray(body.jobExperiences)) {
      for (const item of body.jobExperiences.slice(0, 10)) {
        if (!item || typeof item !== 'object') continue;
        const expObj = item as Record<string, unknown>;
        const organization = trimText(expObj.organization, 140);
        const designation = trimText(expObj.designation, 120);
        if (!organization && !designation) continue;
        sanitizedExperiences.push({
          employedOn: trimText(expObj.employedOn, 60),
          organization,
          designation,
          address: trimText(expObj.address, 180),
          serviceFrom: trimText(expObj.serviceFrom, 20),
          serviceTo: trimText(expObj.serviceTo, 20),
          currentlyWorking: Boolean(expObj.currentlyWorking),
          jobDescription: trimText(expObj.jobDescription, 300),
        });
      }
    }

    const derivedExp =
      sanitizedExperiences.length > 0
        ? `${sanitizedExperiences.length}টি পূর্ব অভিজ্ঞতা (${sanitizedExperiences[0].designation || sanitizedExperiences[0].organization})`
        : trimText(body.experience, 100) || 'নবীন / প্রশিক্ষণার্থী';

    const ssc = sanitizeEdu(body.ssc);
    const hsc = sanitizeEdu(body.hsc);
    const graduation = sanitizeEdu(body.graduation);
    const masters = sanitizeEdu(body.masters);

    const derivedTrade =
      trade ||
      graduation?.rollOrSubject ||
      hsc?.groupOrDuration ||
      ssc?.groupOrDuration ||
      job.requiredCourse;

    const photoData = sanitizeSafeUploadDataUrl(body.photoData, 4_000_000);
    const signatureData = sanitizeSafeUploadDataUrl(body.signatureData, 2_000_000);
    const documents = sanitizeJobDocuments(body.documents);
    const trackingPin = String(Math.floor(100000 + Math.random() * 900000));

    const newJobApp: JobApplication = {
      id: `ja-${Date.now()}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      ttcRoll:
        typeof body.ttcRoll === 'string' && body.ttcRoll.trim()
          ? normalizeRef(body.ttcRoll)
          : undefined,
      applicantName,
      applicantNameBn: trimText(body.applicantNameBn, 120) || undefined,
      fatherName: trimText(body.fatherName, 120) || undefined,
      fatherNameBn: trimText(body.fatherNameBn, 120) || undefined,
      motherName: trimText(body.motherName, 120) || undefined,
      motherNameBn: trimText(body.motherNameBn, 120) || undefined,
      dob: trimText(body.dob, 20) || undefined,
      nationality: trimText(body.nationality, 60) || undefined,
      religion: trimText(body.religion, 40) || undefined,
      gender: trimText(body.gender, 30) || undefined,
      hasNid: hasNid || undefined,
      nidNumber: hasNid === 'Yes' ? nidNumber : undefined,
      hasBirthReg: hasBirthReg || undefined,
      birthRegNumber: hasBirthReg === 'Yes' ? birthRegNumber : undefined,
      maritalStatus: trimText(body.maritalStatus, 40) || undefined,
      mobile,
      email: email || undefined,
      quota: trimText(body.quota, 80) || undefined,
      departmentalStatus: trimText(body.departmentalStatus, 80) || undefined,
      presentAddress,
      permanentAddress,
      sameAsPresent,
      ssc,
      hsc,
      graduation,
      masters,
      hasJobExperience,
      jobExperiences: sanitizedExperiences.length > 0 ? sanitizedExperiences : undefined,
      itProficiency: trimText(body.itProficiency, 20) || undefined,
      declarationAccepted: Boolean(body.declarationAccepted),
      trade: derivedTrade,
      experience: derivedExp,
      notes: trimText(body.notes, 400),
      photoData,
      signatureData,
      documents: documents.length > 0 ? documents : undefined,
      trackingPin,
      status: 'আবেদন গৃহীত',
      appliedAt: formatNow(),
    };

    jobApps.unshift(newJobApp);
    writeJsonStore(JOB_APPS_FILE, jobApps);
    res.json({ status: 'success', application: newJobApp });
  });

  // Applicant post-submission document upload / update (verified by mobile)
  app.patch('/api/jobs/track/:id/documents', (req, res) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as {
      mobile?: string;
      photoData?: unknown;
      signatureData?: unknown;
      documents?: unknown;
    };
    const mobile = normalizePhone(body.mobile);
    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'যাচাইয়ের জন্য সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }

    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const idx = apps.findIndex((a) => a.id === id && normalizePhone(a.mobile) === mobile);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদনপত্র বা মোবাইল নম্বর মেলেনি।' });
      return;
    }

    const nextPhoto = body.photoData ? sanitizeSafeUploadDataUrl(body.photoData, 4_000_000) : apps[idx].photoData;
    const nextSig = body.signatureData ? sanitizeSafeUploadDataUrl(body.signatureData, 2_000_000) : apps[idx].signatureData;
    const incomingDocs = sanitizeJobDocuments(body.documents);

    const existingDocs = apps[idx].documents || [];
    const mergedDocs = [...existingDocs];
    for (const doc of incomingDocs) {
      const replaceIdx = mergedDocs.findIndex(
        (d) => d.category !== 'other' && d.category === doc.category
      );
      if (replaceIdx >= 0) {
        mergedDocs[replaceIdx] = doc;
      } else if (mergedDocs.length < 12) {
        mergedDocs.push(doc);
      }
    }

    apps[idx] = {
      ...apps[idx],
      photoData: nextPhoto,
      signatureData: nextSig,
      documents: mergedDocs,
      updatedAt: formatNow(),
    };
    writeJsonStore(JOB_APPS_FILE, apps);
    res.json({ status: 'success', application: apps[idx] });
  });

  // Applicant withdraw pending job application (verified by mobile)
  app.post('/api/jobs/track/:id/withdraw', (req, res) => {
    const id = String(req.params.id || '');
    const mobile = normalizePhone(String((req.body as { mobile?: string })?.mobile || ''));
    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const idx = apps.findIndex((a) => a.id === id && normalizePhone(a.mobile) === mobile);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদনপত্র পাওয়া যায়নি।' });
      return;
    }
    if (apps[idx].status !== 'আবেদন গৃহীত') {
      res.status(400).json({
        status: 'error',
        message: 'শুধুমাত্র "আবেদন গৃহীত" অবস্থায় থাকা আবেদন প্রত্যাহার করা যায়।',
      });
      return;
    }
    apps[idx] = {
      ...apps[idx],
      status: 'বাতিল',
      adminRemarks: 'আবেদনকারীর অনুরোধে প্রত্যাহারকৃত',
      updatedAt: formatNow(),
    };
    writeJsonStore(JOB_APPS_FILE, apps);
    res.json({ status: 'success', application: apps[idx] });
  });

  // Public Employer Job Circular Request & Tracking
  app.get('/api/employer/track', (req, res) => {
    const mobile = normalizePhone(String(req.query.mobile || ''));
    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    const requests = readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests);
    const matched = requests.filter((r) => normalizePhone(r.contactMobile) === mobile);
    res.json({ status: 'success', requests: matched });
  });

  app.post('/api/employer/job-request', (req, res) => {
    const body = req.body as Partial<EmployerJobRequest>;
    const mobile = normalizePhone(body.contactMobile);
    if (!body.company || !body.contactPerson || !body.title || !body.location || mobile.length !== 11) {
      res.status(400).json({
        status: 'error',
        message: 'প্রতিষ্ঠান, যোগাযোগকারীর নাম, পদের নাম, স্থান এবং ১১ ডিজিটের মোবাইল নম্বর আবশ্যক।',
      });
      return;
    }

    const requests = readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests);
    const item: EmployerJobRequest = {
      id: `er-${Date.now()}`,
      company: String(body.company).trim(),
      contactPerson: String(body.contactPerson).trim(),
      contactMobile: mobile,
      contactEmail: String(body.contactEmail || '').trim(),
      title: String(body.title).trim(),
      location: String(body.location).trim(),
      category: String(body.category || 'অন্যান্য').trim(),
      jobType: String(body.jobType || 'ফুল-টাইম').trim(),
      salary: String(body.salary || 'আলোচনা সাপেক্ষে').trim(),
      vacancies: Number(body.vacancies) || 1,
      deadline: String(body.deadline || '২০২৭-০২-২৮').trim(),
      requiredCourse: String(body.requiredCourse || 'যেকোনো কারিগরি ট্রেড').trim(),
      description: String(body.description || '').trim(),
      submittedAt: formatNow(),
      status: 'অপেক্ষমাণ',
    };

    requests.unshift(item);
    writeJsonStore(EMPLOYER_REQ_FILE, requests);
    res.json({ status: 'success', request: item });
  });

  // Lookup TTC Roll quick-fill helper
  app.get('/api/roll-lookup', (req, res) => {
    const ref = normalizeRef(String(req.query.ref || ''));
    const mobile = normalizePhone(String(req.query.mobile || ''));
    if (!ref || mobile.length !== 11) {
      res.status(400).json({ status: 'error', message: 'রোল ও মোবাইল নম্বর দিন।' });
      return;
    }
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const found = records.find(
      (r) => r.ref.toUpperCase() === ref && normalizePhone(r.mobile) === mobile
    );
    if (!found) {
      res.json({ status: 'error', message: 'রোল ও মোবাইল নম্বর মেলেনি।' });
      return;
    }
    res.json({
      status: 'success',
      data: {
        ref: found.ref,
        nameBn: found.nameBn,
        nameEn: found.nameEn,
        fnameBn: found.fnameBn,
        fnameEn: found.fnameEn,
        mnameBn: found.mnameBn,
        mnameEn: found.mnameEn,
        dob: found.dob,
        nid: found.nid,
        maritalStatus: found.maritalStatus,
        religion: found.religion,
        nationality: found.nationality,
        email: found.email,
        district: found.district,
        upazila: found.upazila,
        postOffice: found.postOffice,
        area: found.area,
        permanentDistrictBn: found.permanentDistrictBn,
        permanentUpazilaBn: found.permanentUpazilaBn,
        permanentPostBn: found.permanentPostBn,
        permanentVillageBn: found.permanentVillageBn,
        sameAsPresent: found.sameAsPresent,
        courseName: found.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স',
        photoData: found.photoData,
        signatureData: found.signatureData,
      },
    });
  });

  // ---------------- STUDENT PROFILE AUTH & DIRECT APPLY ----------------
  app.post('/api/student/register', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const trim = (v: unknown, max = 140) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const mobile = normalizePhone(trim(body.mobile, 20));
    const password = String(body.password || '');
    const importRefRaw = trim(body.importRef, 30);
    const importRef = importRefRaw ? normalizeRef(importRefRaw) : '';

    if (mobile.length !== 11 || !mobile.startsWith('01')) {
      res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({
        status: 'error',
        message: 'নিরাপত্তার জন্য ন্যূনতম ৬ অক্ষরের পাসওয়ার্ড/পিন দিন।',
      });
      return;
    }

    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    if (store.some((s) => normalizePhone(s.profile.mobile) === mobile)) {
      res.status(409).json({
        status: 'duplicate',
        message: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে স্টুডেন্ট প্রোফাইল তৈরি করা আছে। অনুগ্রহ করে লগইন করুন।',
      });
      return;
    }

    let importedApp: ApplicationRecord | undefined;
    if (importRef) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      importedApp = apps.find(
        (r) => r.ref.toUpperCase() === importRef && normalizePhone(r.mobile) === mobile
      );
      if (!importedApp) {
        res.status(404).json({
          status: 'error',
          message: 'প্রদত্ত রোল নম্বর ও মোবাইল নম্বর মেলেনি। রোল ছাড়াই প্রোফাইল খুলুন অথবা সঠিক রোল দিন।',
        });
        return;
      }
    }

    const nameBnInput = trim(body.nameBn, 120) || importedApp?.nameBn || '';
    const nameEnInput = (trim(body.nameEn, 120) || importedApp?.nameEn || '').toUpperCase();
    if (!nameBnInput) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর বাংলা নাম লিখুন।' });
      return;
    }

    const now = formatNow();
    const profileId = `stu-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const newProfile: StudentProfile = {
      id: profileId,
      mobile,
      nameBn: nameBnInput,
      nameEn: nameEnInput,
      profession: importedApp?.profession || '',
      dob: importedApp?.dob || '',
      nid: importedApp?.nid || '',
      birthRegNumber: '',
      gender: '',
      maritalStatus: importedApp?.maritalStatus || '',
      religion: importedApp?.religion || 'ইসলাম',
      nationality: importedApp?.nationality || 'বাংলাদেশি',
      email: trim(body.email, 120) || importedApp?.email || '',
      guardianMobile: importedApp?.gMobile || '',
      fatherNameBn: importedApp?.fnameBn || '',
      fatherNameEn: importedApp?.fnameEn || '',
      fatherProfession: importedApp?.fProf || '',
      motherNameBn: importedApp?.mnameBn || '',
      motherNameEn: importedApp?.mnameEn || '',
      quota: 'Non-Quota',
      departmentalStatus: 'None',
      division: importedApp?.division || '',
      district: importedApp?.district || '',
      upazila: importedApp?.upazila || '',
      postOffice: importedApp?.postOffice || '',
      postCode: '',
      area: importedApp?.area || '',
      presentVillageEn: importedApp?.presentVillageEn || '',
      presentPostEn: importedApp?.presentPostEn || '',
      presentUpazilaEn: importedApp?.presentUpazilaEn || '',
      presentDistrictEn: importedApp?.presentDistrictEn || '',
      sameAsPresent: importedApp?.sameAsPresent ?? true,
      permanentDivisionBn: importedApp?.permanentDivisionBn || '',
      permanentDistrictBn: importedApp?.permanentDistrictBn || '',
      permanentUpazilaBn: importedApp?.permanentUpazilaBn || '',
      permanentPostBn: importedApp?.permanentPostBn || '',
      permanentPostCode: '',
      permanentVillageBn: importedApp?.permanentVillageBn || '',
      permanentVillageEn: importedApp?.permanentVillageEn || '',
      permanentPostEn: importedApp?.permanentPostEn || '',
      permanentUpazilaEn: importedApp?.permanentUpazilaEn || '',
      permanentDistrictEn: importedApp?.permanentDistrictEn || '',
      education: importedApp?.edu || '',
      institution: importedApp?.inst || '',
      preferredShift: importedApp?.shift || '',
      hasPassport: importedApp?.hasPassport || 'না',
      passportNo: importedApp?.passportNo || '',
      prevTraining: importedApp?.prevTraining || 'না',
      brtaLicense: importedApp?.brtaLicense || 'না',
      hasJobExperience: false,
      jobExperiences: [],
      itProficiency: 'Yes',
      skillsSummary: importedApp?.skillsSummary || '',
      preferredWorkArea: importedApp?.preferredWorkArea || '',
      jobReady: Boolean(importedApp?.jobReady),
      linkedRoll: importedApp?.ref,
      photoData: importedApp?.photoData,
      signatureData: importedApp?.signatureData,
      guardianSignatureData: importedApp?.guardianSignatureData,
      nidDocData: importedApp?.nidDocData,
      nidDocName: importedApp?.nidDocName,
      certDocData: importedApp?.certDocData,
      certDocName: importedApp?.certDocName,
      documents: [],
      createdAt: now,
      updatedAt: now,
    };

    const { salt, hash } = hashPassword(password);
    const stored: StoredStudentProfileRecord = {
      profile: newProfile,
      auth: { salt, hash },
      submittedRefs: importedApp ? [importedApp.ref] : [],
    };
    store.unshift(stored);
    writeJsonStore(STUDENT_PROFILES_FILE, store);

    const token = createStudentToken(newProfile.id, newProfile.mobile);
    res.json({
      status: 'success',
      token,
      ...buildStudentActivityPayload(stored),
    });
  });

  app.post('/api/student/login', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const mobile = normalizePhone(typeof body.mobile === 'string' ? body.mobile : '');
    const password = String(body.password || '');

    if (mobile.length !== 11 || !password) {
      res.status(400).json({ status: 'error', message: 'মোবাইল নম্বর এবং পাসওয়ার্ড দিন।' });
      return;
    }

    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const found = store.find((s) => normalizePhone(s.profile.mobile) === mobile);
    if (!found || !verifyPasswordHash(password, { ...found.auth, createdAt: found.profile.createdAt })) {
      res.status(401).json({ status: 'error', message: 'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }

    const token = createStudentToken(found.profile.id, found.profile.mobile);
    res.json({
      status: 'success',
      token,
      ...buildStudentActivityPayload(found),
    });
  });

  app.post('/api/student/reset-password', (req, res) => {
    const body = (req.body || {}) as {
      mobile?: string;
      verifyValue?: string;
      newPassword?: string;
    };
    const mobile = normalizePhone(String(body.mobile || ''));
    const verifyRaw = String(body.verifyValue || '').trim().toUpperCase();
    const newPassword = String(body.newPassword || '');

    if (!checkResetRateLimit(`stu-reset:${mobile || req.ip}`, 6, 15 * 60 * 1000)) {
      res.status(429).json({
        status: 'error',
        message: 'অনেকবার ভুল চেষ্টা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }

    if (mobile.length !== 11 || !mobile.startsWith('01') || !verifyRaw || newPassword.length < 6) {
      res.status(400).json({
        status: 'error',
        message: '১১ ডিজিটের মোবাইল নম্বর, যাচাই তথ্য (রোল/NID-এর শেষ ৪ ডিজিট/জন্ম সাল) এবং ন্যূনতম ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।',
      });
      return;
    }

    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const idx = store.findIndex((s) => normalizePhone(s.profile.mobile) === mobile);
    if (idx === -1) {
      res.status(400).json({
        status: 'error',
        message: 'প্রদত্ত মোবাইল নম্বর ও যাচাই তথ্য মিলেনি।',
      });
      return;
    }

    const prof = store[idx].profile;
    const apps = readJsonStore(APPS_FILE, getSeedApplications).filter(
      (a) => normalizePhone(a.mobile) === mobile
    );
    const cleanDigits = verifyRaw.replace(/[^0-9]/g, '');
    const nidCandidates = [prof.nid, ...apps.map((a) => a.nid || '')]
      .map((n) => String(n || '').replace(/[^0-9]/g, ''))
      .filter((n) => n.length >= 4);
    const dobCandidates = [prof.dob, ...apps.map((a) => a.dob || '')]
      .map((d) => String(d || '').slice(0, 4))
      .filter((y) => /^[0-9]{4}$/.test(y));
    const rollCandidates = [prof.linkedRoll || '', ...apps.map((a) => a.ref || '')]
      .map((r) => String(r || '').trim().toUpperCase())
      .filter(Boolean);

    const matchedNid = cleanDigits.length === 4 && nidCandidates.some((n) => n.endsWith(cleanDigits));
    const matchedYear = cleanDigits.length === 4 && dobCandidates.includes(cleanDigits);
    const matchedRoll = rollCandidates.includes(verifyRaw);

    if (!matchedNid && !matchedYear && !matchedRoll) {
      res.status(400).json({
        status: 'error',
        message: 'প্রদত্ত মোবাইল নম্বর ও যাচাই তথ্য মিলেনি।',
      });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    store[idx] = {
      ...store[idx],
      auth: { salt, hash },
      profile: { ...prof, updatedAt: new Date().toISOString() },
    };
    writeJsonStore(STUDENT_PROFILES_FILE, store);

    sendStudentSystemMail({
      mobile: prof.mobile,
      nameBn: prof.nameBn,
      ref: prof.linkedRoll,
      subject: 'আপনার স্টুডেন্ট প্রোফাইলের পাসওয়ার্ড পরিবর্তিত হয়েছে',
      body: [
        `প্রিয় ${prof.nameBn},`,
        '',
        'আপনার স্টুডেন্ট প্রোফাইলের পাসওয়ার্ড সফলভাবে রিসেট করা হয়েছে।',
        'আপনি যদি এই পরিবর্তন না করে থাকেন, তাহলে অবিলম্বে ফেঞ্চুগঞ্জ টিটিসি অফিসের সাথে যোগাযোগ করুন।',
      ].join('\n'),
      label: 'জরুরি',
    });
    appendActivityLog(
      'নিরাপত্তা',
      'শিক্ষার্থী পাসওয়ার্ড রিসেট',
      `${prof.nameBn} (${mobile.slice(0, 3)}****${mobile.slice(-3)}) পাসওয়ার্ড রিসেট করেছেন।`,
      prof.linkedRoll || `student-${mobile.slice(-4)}`,
      'student'
    );

    res.json({
      status: 'success',
      message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
    });
  });

  app.get('/api/student/profile', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const found = store.find((s) => s.profile.id === req.student?.profileId);
    if (!found) {
      res.status(404).json({ status: 'error', message: 'প্রোফাইল খুঁজে পাওয়া যায়নি।' });
      return;
    }
    res.json({
      status: 'success',
      ...buildStudentActivityPayload(found),
    });
  });

  app.put('/api/student/profile', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const idx = store.findIndex((s) => s.profile.id === req.student?.profileId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'প্রোফাইল খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const current = store[idx].profile;
    const body = (req.body || {}) as Record<string, unknown>;
    const trim = (v: unknown, max = 180) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

    const sameAsPresent =
      typeof body.sameAsPresent === 'boolean' ? body.sameAsPresent : current.sameAsPresent;

    const cleanExperiences: JobExperienceItem[] | undefined = Array.isArray(body.jobExperiences)
      ? body.jobExperiences
          .slice(0, 10)
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            employedOn: trim(item.employedOn, 60) || '',
            organization: trim(item.organization, 140) || '',
            designation: trim(item.designation, 120) || '',
            address: trim(item.address, 180) || '',
            serviceFrom: trim(item.serviceFrom, 20) || '',
            serviceTo: trim(item.serviceTo, 20) || '',
            currentlyWorking: Boolean(item.currentlyWorking),
            jobDescription: trim(item.jobDescription, 300) || '',
          }))
          .filter((item) => item.organization || item.designation)
      : current.jobExperiences;

    const guardianMobileRaw = trim(body.guardianMobile, 20);
    const guardianMobileClean =
      guardianMobileRaw !== undefined
        ? guardianMobileRaw
          ? normalizePhone(guardianMobileRaw)
          : ''
        : current.guardianMobile;

    const nidClean =
      body.nid !== undefined ? String(body.nid || '').replace(/[^0-9]/g, '').slice(0, 20) : current.nid;

    let linkedRoll = current.linkedRoll;
    if (typeof body.importRef === 'string' && body.importRef.trim()) {
      const targetRef = normalizeRef(body.importRef);
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const matched = apps.find(
        (r) =>
          r.ref.toUpperCase() === targetRef &&
          normalizePhone(r.mobile) === normalizePhone(current.mobile)
      );
      if (!matched) {
        res.status(404).json({
          status: 'error',
          message: 'প্রদত্ত রোল নম্বর ও আপনার প্রোফাইলের মোবাইল নম্বর মেলেনি।',
        });
        return;
      }
      linkedRoll = matched.ref;
      const refs = new Set(store[idx].submittedRefs || []);
      refs.add(matched.ref);
      store[idx].submittedRefs = Array.from(refs);
    }

    const divBn = trim(body.division, 60) ?? current.division;
    const distBn = trim(body.district, 80) ?? current.district;
    const upaBn = trim(body.upazila, 80) ?? current.upazila;
    const postBn = trim(body.postOffice, 100) ?? current.postOffice;
    const postCode = trim(body.postCode, 20) ?? current.postCode;
    const areaBn = trim(body.area, 180) ?? current.area;
    const villEn = trim(body.presentVillageEn, 160) ?? current.presentVillageEn;
    const postEn = trim(body.presentPostEn, 100) ?? current.presentPostEn;
    const upaEn = trim(body.presentUpazilaEn, 80) ?? current.presentUpazilaEn;
    const distEn = trim(body.presentDistrictEn, 80) ?? current.presentDistrictEn;

    const nextPhoto =
      body.photoData === ''
        ? undefined
        : body.photoData !== undefined
          ? sanitizeSafeUploadDataUrl(body.photoData, 4_000_000) ?? current.photoData
          : current.photoData;
    const nextSig =
      body.signatureData === ''
        ? undefined
        : body.signatureData !== undefined
          ? sanitizeRasterImageDataUrl(body.signatureData) ?? current.signatureData
          : current.signatureData;
    const nextGuardianSig =
      body.guardianSignatureData === ''
        ? undefined
        : body.guardianSignatureData !== undefined
          ? sanitizeRasterImageDataUrl(body.guardianSignatureData) ?? current.guardianSignatureData
          : current.guardianSignatureData;
    const nextNidDoc =
      body.nidDocData === ''
        ? undefined
        : body.nidDocData !== undefined
          ? sanitizeSafeUploadDataUrl(body.nidDocData, 6_000_000) ?? current.nidDocData
          : current.nidDocData;
    const nextCertDoc =
      body.certDocData === ''
        ? undefined
        : body.certDocData !== undefined
          ? sanitizeSafeUploadDataUrl(body.certDocData, 6_000_000) ?? current.certDocData
          : current.certDocData;

    const updated: StudentProfile = {
      ...current,
      nameBn: trim(body.nameBn, 120) || current.nameBn,
      nameEn: (trim(body.nameEn, 120) ?? current.nameEn).toUpperCase(),
      profession: trim(body.profession, 80) ?? current.profession,
      dob: trim(body.dob, 20) ?? current.dob,
      nid: nidClean,
      birthRegNumber: trim(body.birthRegNumber, 30) ?? current.birthRegNumber,
      gender: trim(body.gender, 30) ?? current.gender,
      maritalStatus: trim(body.maritalStatus, 40) ?? current.maritalStatus,
      religion: trim(body.religion, 40) ?? current.religion,
      nationality: trim(body.nationality, 60) ?? current.nationality,
      email: trim(body.email, 120) ?? current.email,
      guardianMobile: guardianMobileClean,
      fatherNameBn: trim(body.fatherNameBn, 120) ?? current.fatherNameBn,
      fatherNameEn: (trim(body.fatherNameEn, 120) ?? current.fatherNameEn).toUpperCase(),
      fatherProfession: trim(body.fatherProfession, 80) ?? current.fatherProfession,
      motherNameBn: trim(body.motherNameBn, 120) ?? current.motherNameBn,
      motherNameEn: (trim(body.motherNameEn, 120) ?? current.motherNameEn).toUpperCase(),
      quota: trim(body.quota, 80) ?? current.quota,
      departmentalStatus: trim(body.departmentalStatus, 80) ?? current.departmentalStatus,
      division: divBn,
      district: distBn,
      upazila: upaBn,
      postOffice: postBn,
      postCode,
      area: areaBn,
      presentVillageEn: villEn,
      presentPostEn: postEn,
      presentUpazilaEn: upaEn,
      presentDistrictEn: distEn,
      sameAsPresent,
      permanentDivisionBn: sameAsPresent ? divBn : (trim(body.permanentDivisionBn, 60) ?? current.permanentDivisionBn),
      permanentDistrictBn: sameAsPresent ? distBn : (trim(body.permanentDistrictBn, 80) ?? current.permanentDistrictBn),
      permanentUpazilaBn: sameAsPresent ? upaBn : (trim(body.permanentUpazilaBn, 80) ?? current.permanentUpazilaBn),
      permanentPostBn: sameAsPresent ? postBn : (trim(body.permanentPostBn, 100) ?? current.permanentPostBn),
      permanentPostCode: sameAsPresent ? postCode : (trim(body.permanentPostCode, 20) ?? current.permanentPostCode),
      permanentVillageBn: sameAsPresent ? areaBn : (trim(body.permanentVillageBn, 180) ?? current.permanentVillageBn),
      permanentVillageEn: sameAsPresent ? villEn : (trim(body.permanentVillageEn, 160) ?? current.permanentVillageEn),
      permanentPostEn: sameAsPresent ? postEn : (trim(body.permanentPostEn, 100) ?? current.permanentPostEn),
      permanentUpazilaEn: sameAsPresent ? upaEn : (trim(body.permanentUpazilaEn, 80) ?? current.permanentUpazilaEn),
      permanentDistrictEn: sameAsPresent ? distEn : (trim(body.permanentDistrictEn, 80) ?? current.permanentDistrictEn),
      education: trim(body.education, 100) ?? current.education,
      institution: trim(body.institution, 160) ?? current.institution,
      preferredShift: trim(body.preferredShift, 80) ?? current.preferredShift,
      hasPassport: trim(body.hasPassport, 10) ?? current.hasPassport,
      passportNo: trim(body.passportNo, 40) ?? current.passportNo,
      prevTraining: trim(body.prevTraining, 120) ?? current.prevTraining,
      brtaLicense: trim(body.brtaLicense, 40) ?? current.brtaLicense,
      ssc: body.ssc !== undefined ? sanitizeStudentEdu(body.ssc) : current.ssc,
      hsc: body.hsc !== undefined ? sanitizeStudentEdu(body.hsc) : current.hsc,
      graduation: body.graduation !== undefined ? sanitizeStudentEdu(body.graduation) : current.graduation,
      masters: body.masters !== undefined ? sanitizeStudentEdu(body.masters) : current.masters,
      hasJobExperience:
        typeof body.hasJobExperience === 'boolean' ? body.hasJobExperience : current.hasJobExperience,
      jobExperiences: cleanExperiences,
      itProficiency: trim(body.itProficiency, 20) ?? current.itProficiency,
      skillsSummary: trim(body.skillsSummary, 300) ?? current.skillsSummary,
      preferredWorkArea: trim(body.preferredWorkArea, 120) ?? current.preferredWorkArea,
      jobReady: typeof body.jobReady === 'boolean' ? body.jobReady : current.jobReady,
      linkedRoll,
      photoData: nextPhoto,
      signatureData: nextSig,
      guardianSignatureData: nextGuardianSig,
      nidDocData: nextNidDoc,
      nidDocName: nextNidDoc
        ? trim(body.nidDocName, 120) || current.nidDocName || 'NID'
        : undefined,
      certDocData: nextCertDoc,
      certDocName: nextCertDoc
        ? trim(body.certDocName, 120) || current.certDocName || 'Certificate'
        : undefined,
      documents:
        body.documents !== undefined ? sanitizeJobDocuments(body.documents) : current.documents,
      updatedAt: formatNow(),
    };

    store[idx].profile = updated;
    writeJsonStore(STUDENT_PROFILES_FILE, store);

    res.json({
      status: 'success',
      ...buildStudentActivityPayload(store[idx]),
    });
  });

  // One-click Admission Course Application directly from Student Profile
  app.post('/api/student/profile/apply-course', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const idx = store.findIndex((s) => s.profile.id === req.student?.profileId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'স্টুডেন্ট প্রোফাইল পাওয়া যায়নি।' });
      return;
    }

    const profile = store[idx].profile;
    const body = (req.body || {}) as {
      courseId?: string;
      batchId?: string;
      shift?: string;
      declarationAccepted?: boolean;
    };

    if (!body.declarationAccepted) {
      res.status(400).json({ status: 'error', message: 'অনুগ্রহ করে অঙ্গীকারনামায় সম্মতি দিন।' });
      return;
    }

    const missing: string[] = [];
    if (!profile.nameBn) missing.push('বাংলা নাম');
    if (!profile.nameEn) missing.push('ইংরেজি নাম');
    if (!profile.dob) missing.push('জন্ম তারিখ');
    if (!profile.nid) missing.push('NID নম্বর');
    if (!profile.fatherNameBn) missing.push('পিতার নাম');
    if (!profile.motherNameBn) missing.push('মাতার নাম');
    if (!profile.guardianMobile || profile.guardianMobile.length !== 11) {
      missing.push('অভিভাবকের ১১ ডিজিটের মোবাইল');
    }
    if (!profile.district || !profile.upazila || !profile.area) missing.push('বর্তমান ঠিকানা');
    if (!profile.education) missing.push('শিক্ষাগত যোগ্যতা');
    if (!profile.signatureData) missing.push('প্রার্থীর স্বাক্ষর');

    if (missing.length > 0) {
      res.status(400).json({
        status: 'error',
        message: `প্রোফাইলে এই তথ্যগুলো আগে সংরক্ষণ করুন: ${missing.join(', ')}`,
      });
      return;
    }

    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const selectedCourse = courses.find((c) => c.id === body.courseId) || courses[0];
    if (!selectedCourse) {
      res.status(404).json({ status: 'error', message: 'কোর্সটি পাওয়া যায়নি।' });
      return;
    }

    const selectedBatch = body.batchId
      ? batches.find((b) => b.id === body.batchId)
      : batches.find((b) => b.courseId === selectedCourse.id && b.status === 'ভর্তি খোলা') ||
        batches.find((b) => b.courseId === selectedCourse.id);

    const todayISO = getTodayDateISO();
    if (selectedBatch) {
      if (selectedBatch.status !== 'ভর্তি খোলা') {
        res.status(400).json({
          status: 'error',
          message: `দুঃখিত, ${selectedBatch.title} ব্যাচের ভর্তি বর্তমানে "${selectedBatch.status}" অবস্থায় রয়েছে।`,
        });
        return;
      }
      if (selectedBatch.applicationDeadline && todayISO > selectedBatch.applicationDeadline) {
        res.status(400).json({
          status: 'error',
          message: `দুঃখিত, ${selectedBatch.title} ব্যাচে আবেদনের শেষ তারিখ (${selectedBatch.applicationDeadline}) অতিক্রান্ত হয়েছে।`,
        });
        return;
      }
      if (selectedBatch.applicationStart && todayISO < selectedBatch.applicationStart) {
        res.status(400).json({
          status: 'error',
          message: `এই ব্যাচে আবেদন শুরু হবে ${selectedBatch.applicationStart} তারিখে।`,
        });
        return;
      }
    }

    const minAge = selectedCourse.minAge ?? 18;
    const maxAge = selectedCourse.maxAge ?? 45;
    const age = calculateAgeYears(profile.dob);
    if (age === null || age < minAge || age > maxAge) {
      res.status(400).json({
        status: 'error',
        message: `প্রোফাইলের জন্ম তারিখ অনুযায়ী বয়স ${minAge}-${maxAge} বছরের মধ্যে হতে হবে।`,
      });
      return;
    }

    const mobile = normalizePhone(profile.mobile);
    const nid = String(profile.nid || '').replace(/[^0-9]/g, '');
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const dup = records.find((r) => r.nid === nid || normalizePhone(r.mobile) === mobile);
    if (dup) {
      res.json({
        status: 'duplicate',
        message: `এই মোবাইল নম্বর বা NID দিয়ে ইতিমধ্যে আবেদন (${dup.ref}) জমা আছে।`,
      });
      return;
    }

    const shift =
      String(body.shift || '').trim() ||
      profile.preferredShift ||
      selectedCourse.shifts[0] ||
      'সকাল শিফট';
    const refNo = getNextRef(records, selectedCourse.codePrefix || 'DBP');
    const sameAsPresent = Boolean(profile.sameAsPresent);

    const record: ApplicationRecord = {
      ref: refNo,
      timestamp: formatNow(),
      courseId: selectedCourse.id,
      courseName: selectedCourse.titleBn,
      nameBn: profile.nameBn,
      nameEn: (profile.nameEn || profile.nameBn).toUpperCase(),
      profession: profile.profession || 'ছাত্র',
      fnameBn: profile.fatherNameBn,
      fnameEn: (profile.fatherNameEn || '').toUpperCase(),
      fProf: profile.fatherProfession || '',
      mnameBn: profile.motherNameBn,
      mnameEn: (profile.motherNameEn || '').toUpperCase(),
      dob: profile.dob,
      nid,
      maritalStatus: profile.maritalStatus || 'অবিবাহিত',
      religion: profile.religion || 'ইসলাম',
      nationality: profile.nationality || 'বাংলাদেশি',
      email: profile.email || '',
      division: profile.division || '',
      district: profile.district,
      upazila: profile.upazila,
      postOffice: profile.postOffice || '',
      area: profile.area,
      presentVillageEn: profile.presentVillageEn || '',
      presentPostEn: profile.presentPostEn || '',
      presentUpazilaEn: profile.presentUpazilaEn || '',
      presentDistrictEn: profile.presentDistrictEn || '',
      sameAsPresent,
      permanentDivisionBn: sameAsPresent ? profile.division || '' : profile.permanentDivisionBn || '',
      permanentVillageBn: sameAsPresent ? profile.area : profile.permanentVillageBn || '',
      permanentPostBn: sameAsPresent ? profile.postOffice || '' : profile.permanentPostBn || '',
      permanentUpazilaBn: sameAsPresent ? profile.upazila : profile.permanentUpazilaBn || '',
      permanentDistrictBn: sameAsPresent ? profile.district : profile.permanentDistrictBn || '',
      permanentVillageEn: sameAsPresent
        ? profile.presentVillageEn || ''
        : profile.permanentVillageEn || '',
      permanentPostEn: sameAsPresent ? profile.presentPostEn || '' : profile.permanentPostEn || '',
      permanentUpazilaEn: sameAsPresent
        ? profile.presentUpazilaEn || ''
        : profile.permanentUpazilaEn || '',
      permanentDistrictEn: sameAsPresent
        ? profile.presentDistrictEn || ''
        : profile.permanentDistrictEn || '',
      mobile,
      gMobile: normalizePhone(profile.guardianMobile),
      edu: profile.education,
      inst: profile.institution || '',
      shift,
      hasPassport: profile.hasPassport || 'না',
      passportNo: profile.passportNo || '',
      prevTraining: profile.prevTraining || 'না',
      brtaLicense: profile.brtaLicense || 'না',
      photoData: profile.photoData,
      nidDocData: profile.nidDocData,
      nidDocName: profile.nidDocName,
      certDocData: profile.certDocData,
      certDocName: profile.certDocName,
      signatureData: profile.signatureData,
      guardianSignatureData: profile.guardianSignatureData,
      appStatus: 'অপেক্ষমাণ',
      traineeStatus: 'প্রক্রিয়াধীন',
      batchId: selectedBatch?.id,
      batch: selectedBatch?.title || selectedCourse.session || 'জানুয়ারি–মার্চ ২০২৭',
      level: selectedBatch?.level || 'Short Course',
      cycleNo: selectedBatch?.cycleNo || '',
      examDate: selectedBatch?.examDate || selectedCourse.examDate || 'To Be Announced',
      examTime: selectedBatch?.examTime || '10:00 AM',
      jobReady: Boolean(profile.jobReady),
      preferredWorkArea: profile.preferredWorkArea,
      skillsSummary: profile.skillsSummary,
    };

    records.unshift(record);
    writeJsonStore(APPS_FILE, records);

    const refs = new Set(store[idx].submittedRefs || []);
    refs.add(refNo);
    store[idx].submittedRefs = Array.from(refs);
    if (!store[idx].profile.linkedRoll) {
      store[idx].profile.linkedRoll = refNo;
    }
    store[idx].profile.updatedAt = formatNow();
    writeJsonStore(STUDENT_PROFILES_FILE, store);

    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    let autoSms: SmsNotificationRecord | null = null;
    if (smsConfig.enabled && smsConfig.autoOnApply) {
      const msg = renderSmsTemplate(smsConfig.applyTemplate, {
        name: record.nameBn,
        ref: record.ref,
        course: record.courseName || '',
        batch: record.batch || '',
        shift: record.shift || '',
        examDate: record.examDate || '',
      });
      autoSms = dispatchSimulatedSms({
        recipientRef: record.ref,
        recipientName: record.nameBn,
        mobile: record.mobile,
        eventType: 'application_submitted',
        message: msg,
        autoTriggered: true,
      });
    }

    sendStudentSystemMail({
      mobile: record.mobile,
      nameBn: record.nameBn,
      ref: record.ref,
      subject: `ভর্তি আবেদন গৃহীত হয়েছে (রোল: ${record.ref})`,
      body: [
        `প্রিয় ${record.nameBn},`,
        '',
        `প্রোফাইল থেকে "${record.courseName || 'প্রশিক্ষণ কোর্স'}" (${record.batch || 'চলমান ব্যাচ'}) কোর্সে আপনার আবেদন সফলভাবে জমা হয়েছে।`,
        `রোল নম্বর: ${record.ref}`,
        '',
        'পরবর্তী আপডেট ও ফলাফল এই ইনবক্সেই জানিয়ে দেওয়া হবে।',
      ].join('\n'),
      label: 'ভর্তি',
    });

    const suggestedFee = resolveBatchApplicationFee(selectedBatch, selectedCourse);
    res.json({
      status: 'success',
      refNo,
      suggestedFee,
      autoSms,
      record,
      ...buildStudentActivityPayload(store[idx]),
    });
  });

  // One-click Job Application directly from Student Profile
  app.post('/api/student/profile/apply-job', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const idx = store.findIndex((s) => s.profile.id === req.student?.profileId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'স্টুডেন্ট প্রোফাইল পাওয়া যায়নি।' });
      return;
    }

    const profile = store[idx].profile;
    const body = (req.body || {}) as {
      jobId?: string;
      notes?: string;
      declarationAccepted?: boolean;
    };

    if (!body.declarationAccepted) {
      res.status(400).json({ status: 'error', message: 'অনুগ্রহ করে ঘোষণাপত্রে সম্মতি দিন।' });
      return;
    }

    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const job = jobs.find((j) => j.id === String(body.jobId || '') && j.active);
    if (!job) {
      res.status(404).json({ status: 'error', message: 'চাকরির বিজ্ঞপ্তিটি পাওয়া যায়নি।' });
      return;
    }

    const mobile = normalizePhone(profile.mobile);
    const applicantName = (profile.nameEn || profile.nameBn).trim();
    if (!applicantName || mobile.length !== 11) {
      res.status(400).json({ status: 'error', message: 'প্রোফাইলে নাম ও মোবাইল সংরক্ষণ করুন।' });
      return;
    }

    const jobApps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const dup = jobApps.find((a) => a.jobId === job.id && normalizePhone(a.mobile) === mobile);
    if (dup) {
      res.json({
        status: 'duplicate',
        message: `এই পদে ইতিমধ্যে আপনার আবেদন (${dup.id}) জমা রয়েছে।`,
      });
      return;
    }

    const presentAddress: JobAddressInfo = {
      careOf: profile.fatherNameEn || profile.fatherNameBn || '',
      village: profile.presentVillageEn || profile.area || '',
      district: profile.presentDistrictEn || profile.district || '',
      upazila: profile.presentUpazilaEn || profile.upazila || '',
      postOffice: profile.presentPostEn || profile.postOffice || '',
      postCode: profile.postCode || '',
    };
    const permanentAddress: JobAddressInfo = profile.sameAsPresent
      ? { ...presentAddress }
      : {
          careOf: profile.fatherNameEn || profile.fatherNameBn || '',
          village: profile.permanentVillageEn || profile.permanentVillageBn || '',
          district: profile.permanentDistrictEn || profile.permanentDistrictBn || '',
          upazila: profile.permanentUpazilaEn || profile.permanentUpazilaBn || '',
          postOffice: profile.permanentPostEn || profile.permanentPostBn || '',
          postCode: profile.permanentPostCode || '',
        };

    const experiences = profile.jobExperiences || [];
    const derivedExp =
      profile.hasJobExperience && experiences.length > 0
        ? `${experiences.length}টি পূর্ব অভিজ্ঞতা (${experiences[0].designation || experiences[0].organization})`
        : 'নবীন / প্রশিক্ষণার্থী';

    const trackingPin = String(Math.floor(100000 + Math.random() * 900000));
    const newJobApp: JobApplication = {
      id: `ja-${Date.now()}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      ttcRoll: profile.linkedRoll ? normalizeRef(profile.linkedRoll) : undefined,
      applicantName,
      applicantNameBn: profile.nameBn || undefined,
      fatherName: profile.fatherNameEn || profile.fatherNameBn || undefined,
      fatherNameBn: profile.fatherNameBn || undefined,
      motherName: profile.motherNameEn || profile.motherNameBn || undefined,
      motherNameBn: profile.motherNameBn || undefined,
      dob: profile.dob || undefined,
      nationality: profile.nationality || 'Bangladeshi',
      religion: profile.religion || undefined,
      gender: profile.gender || undefined,
      hasNid: profile.nid ? 'Yes' : 'No',
      nidNumber: profile.nid || undefined,
      hasBirthReg: profile.birthRegNumber ? 'Yes' : 'No',
      birthRegNumber: profile.birthRegNumber || undefined,
      maritalStatus: profile.maritalStatus || undefined,
      mobile,
      email: profile.email || undefined,
      quota: profile.quota || 'Non-Quota',
      departmentalStatus: profile.departmentalStatus || 'None',
      presentAddress,
      permanentAddress,
      sameAsPresent: profile.sameAsPresent,
      ssc: profile.ssc,
      hsc: profile.hsc,
      graduation: profile.graduation,
      masters: profile.masters,
      hasJobExperience: Boolean(profile.hasJobExperience && experiences.length > 0),
      jobExperiences: experiences.length > 0 ? experiences : undefined,
      itProficiency: profile.itProficiency || undefined,
      declarationAccepted: true,
      trade: profile.skillsSummary || job.requiredCourse || 'কারিগরি দক্ষতা',
      experience: derivedExp,
      notes: String(body.notes || profile.skillsSummary || '').trim().slice(0, 400),
      photoData: profile.photoData,
      signatureData: profile.signatureData,
      documents: profile.documents && profile.documents.length > 0 ? profile.documents : undefined,
      trackingPin,
      status: 'আবেদন গৃহীত',
      appliedAt: formatNow(),
    };

    jobApps.unshift(newJobApp);
    writeJsonStore(JOB_APPS_FILE, jobApps);

    res.json({
      status: 'success',
      application: newJobApp,
      ...buildStudentActivityPayload(store[idx]),
    });
  });

  // ---------------- ADMIN AUTH ----------------
  app.get('/api/admin/auth-status', (_req, res) => {
    const envPass = String(process.env.ADMIN_PASSCODE || '').trim();
    const claimed = readAdminCredential();
    const needsSetup = !envPass && !claimed;
    res.json({
      envConfigured: Boolean(envPass),
      needsSetup,
      locked: !needsSetup,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAdminAuthRateLimit(`claim:${clientIp}`, 10, 10 * 60 * 1000)) {
      res.status(429).json({
        status: 'error',
        message: 'অতিরিক্ত চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
      });
      return;
    }
    const envPass = String(process.env.ADMIN_PASSCODE || '').trim();
    if (envPass || readAdminCredential()) {
      res.status(403).json({
        status: 'error',
        code: 'ALREADY_CLAIMED',
        message: 'প্রধান অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে তৈরি করা হয়েছে এবং স্থায়ীভাবে লক করা আছে।',
      });
      return;
    }
    const body = (req.body || {}) as {
      displayName?: string;
      username?: string;
      email?: string;
      password?: string;
    };
    const displayName = String(body.displayName || 'প্রধান অ্যাডমিন').trim().slice(0, 80);
    if (displayName.length < 2) {
      res.status(400).json({
        status: 'error',
        message: 'অ্যাডমিনের পূর্ণ নাম দিন (কমপক্ষে ২ অক্ষর)।',
      });
      return;
    }
    const rawUsername = String(body.username || 'admin').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(rawUsername)) {
      res.status(400).json({
        status: 'error',
        message: 'ইউজারনেম ৩–৩২ অক্ষরের ইংরেজি ছোট হাতের অক্ষর, সংখ্যা বা . _ - হতে হবে।',
      });
      return;
    }
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।',
      });
      return;
    }
    const password = String(body.password || '');
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        status: 'error',
        message: 'পাসওয়ার্ড ৬ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const cred: AdminCredential = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
      username: rawUsername,
      displayName,
      email: email || undefined,
    };

    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      // Atomic exclusive create guarantees only ONE first-run claim ever succeeds across all devices
      fs.writeFileSync(ADMIN_FILE, JSON.stringify(cred, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EEXIST') {
        res.status(403).json({
          status: 'error',
          code: 'ALREADY_CLAIMED',
          message: 'প্রধান অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে তৈরি করা হয়েছে এবং স্থায়ীভাবে লক করা আছে।',
        });
        return;
      }
      res.status(500).json({
        status: 'error',
        message: 'অ্যাডমিন অ্যাকাউন্ট সংরক্ষণ করা যায়নি। পুনরায় চেষ্টা করুন।',
      });
      return;
    }

    const sessionInfo: AdminSessionInfo = {
      role: 'super_admin',
      username: rawUsername,
      displayName,
    };
    appendActivityLog(
      'নিরাপত্তা',
      'এককালীন প্রধান অ্যাডমিন সেটআপ',
      `${displayName} (@${rawUsername}) প্রধান অ্যাডমিন অ্যাকাউন্ট তৈরি করেছেন এবং সেটআপ স্থায়ীভাবে লক হয়েছে।`,
      rawUsername,
      'super_admin'
    );
    const token = createAdminToken(sessionInfo);
    const matrix = getRolePermissionsMatrix();
    res.json({
      status: 'success',
      token,
      session: sessionInfo,
      myPermissions: matrix.super_admin,
      rolePermissions: matrix,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAdminAuthRateLimit(`login:${clientIp}`, 25, 5 * 60 * 1000)) {
      res.status(429).json({
        status: 'error',
        message: 'অতিরিক্ত লগইন চেষ্টা করা হয়েছে। ৫ মিনিট পরে আবার চেষ্টা করুন।',
      });
      return;
    }
    const body = req.body as { username?: string; password?: string; twoFactorPin?: string };
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    const claimed = readAdminCredential();
    const claimedUser = (claimed?.username || 'admin').toLowerCase();
    const claimedEmail = (claimed?.email || '').toLowerCase();
    const isSuperAdminIdentifier =
      !username ||
      username === 'admin' ||
      username === claimedUser ||
      (claimedEmail !== '' && username === claimedEmail);

    let sessionInfo: AdminSessionInfo | null = null;

    if (!isSuperAdminIdentifier) {
      const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
      const staff = accounts.find((a) => a.username.toLowerCase() === username);
      if (!staff || !staff.active) {
        res.status(401).json({ status: 'error', message: 'স্টাফ অ্যাকাউন্ট পাওয়া যায়নি বা নিষ্ক্রিয়।' });
        return;
      }
      if (!verifyPasswordHash(password, { salt: staff.salt, hash: staff.hash, createdAt: staff.createdAt })) {
        res.status(401).json({ status: 'error', message: 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।' });
        return;
      }
      sessionInfo = {
        role: staff.role,
        username: staff.username,
        displayName: staff.displayName,
        facultyId: staff.facultyId,
        assignedCourseIds: staff.assignedCourseIds,
        authProvider: 'staff',
      };
    } else {
      const envPass = String(process.env.ADMIN_PASSCODE || '').trim();
      let ok = false;
      if (envPass) {
        const a = Buffer.from(password);
        const b = Buffer.from(envPass);
        ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else {
        if (!claimed) {
          res.status(400).json({
            status: 'error',
            message: 'প্রথমে এককালীন প্রধান অ্যাডমিন অ্যাকাউন্ট তৈরি করুন।',
          });
          return;
        }
        ok = verifyPasswordHash(password, claimed);
      }
      if (!ok) {
        res.status(401).json({ status: 'error', message: 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।' });
        return;
      }
      sessionInfo = {
        role: 'super_admin',
        username: claimed?.username || 'admin',
        displayName: claimed?.displayName || 'প্রধান অ্যাডমিন',
        authProvider: 'local',
      };
    }

    const sec = readJsonStore(SECURITY_SETTINGS_FILE, getSeedSecuritySettings);
    if (sec.twoFactorEnabled && sec.twoFactorSalt && sec.twoFactorHash) {
      const pin = String(body.twoFactorPin || '').trim();
      if (!pin) {
        res.status(403).json({
          status: 'error',
          code: 'TWO_FACTOR_REQUIRED',
          message: '২-ফ্যাক্টর সিকিউরিটি সক্রিয় রয়েছে। ৬ ডিজিটের নিরাপত্তা PIN দিন।',
        });
        return;
      }
      if (!verifyPasswordHash(pin, { salt: sec.twoFactorSalt, hash: sec.twoFactorHash, createdAt: '' })) {
        res.status(401).json({ status: 'error', message: 'নিরাপত্তা PIN সঠিক নয়।' });
        return;
      }
    }

    const matrix = getRolePermissionsMatrix();
    appendActivityLog(
      'নিরাপত্তা',
      'প্যানেল লগইন',
      `${sessionInfo.displayName} (${sessionInfo.role}) সফলভাবে প্রবেশ করেছেন।`,
      sessionInfo.username,
      sessionInfo.role
    );
    res.json({
      status: 'success',
      token: createAdminToken(sessionInfo),
      session: sessionInfo,
      myPermissions: matrix[sessionInfo.role],
      rolePermissions: sessionInfo.role === 'super_admin' ? matrix : undefined,
    });
  });

  function resolveFirebaseServerConfig(): {
    apiKey?: string;
    projectId?: string;
    firestoreDatabaseId?: string;
  } | null {
    const baseDirs = [
      process.cwd(),
      typeof import.meta.dirname === 'string' ? import.meta.dirname : '',
    ].filter(Boolean);
    for (const base of baseDirs) {
      try {
        const resolvedBase = path.resolve(base);
        const cfgPath = path.resolve(resolvedBase, 'firebase-applet-config.json');
        if (cfgPath.startsWith(resolvedBase + path.sep) && fs.existsSync(cfgPath)) {
          const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
            apiKey?: string;
            projectId?: string;
            firestoreDatabaseId?: string;
          };
          if (parsed && parsed.apiKey && parsed.projectId) {
            return parsed;
          }
        }
      } catch {
        // Continue checking fallback directory
      }
    }
    return null;
  }

  app.post('/api/admin/firebase-login', async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (!checkAdminAuthRateLimit(`fb-login:${clientIp}`, 30, 5 * 60 * 1000)) {
        res.status(429).json({
          status: 'error',
          code: 'RATE_LIMITED',
          message: 'অতিরিক্ত লগইন চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
        });
        return;
      }

      const authHeader = String(req.headers.authorization || '').trim();
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const bodyToken = String((req.body as { idToken?: string } | undefined)?.idToken || '').trim();
      const idToken = bodyToken || bearerToken;
      if (!idToken || idToken.length > 8192) {
        res.status(400).json({
          status: 'error',
          code: 'MISSING_TOKEN',
          message: 'সঠিক যাচাইকরণ টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় Google দিয়ে লগইন করুন।',
        });
        return;
      }

      const fbConfig = resolveFirebaseServerConfig();
      if (!fbConfig?.apiKey || !fbConfig?.projectId) {
        res.status(503).json({
          status: 'error',
          code: 'FIREBASE_CONFIG_MISSING',
          message: 'Firebase কনফিগারেশন সার্ভারে পাওয়া যায়নি।',
        });
        return;
      }

      // Cryptographically verify Firebase ID token directly via Google Identity Toolkit
      let verifiedUser: {
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      } | null = null;

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const lookupRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        if (!lookupRes.ok) {
          let googleReason = '';
          try {
            const errJson = (await lookupRes.json()) as {
              error?: { message?: string };
            };
            googleReason = String(errJson?.error?.message || '').trim().slice(0, 80);
          } catch {
            googleReason = `HTTP_${lookupRes.status}`;
          }
          console.error('firebase-login accounts:lookup rejected:', lookupRes.status, googleReason);
          const isConfigErr =
            googleReason.includes('API_KEY') ||
            googleReason.includes('PROJECT_NOT_FOUND') ||
            googleReason.includes('BLOCKED');
          res.status(isConfigErr ? 502 : 401).json({
            status: 'error',
            code: googleReason || `LOOKUP_${lookupRes.status}`,
            message: isConfigErr
              ? `Firebase যাচাইকরণ কী-তে সমস্যা হয়েছে (${googleReason})।`
              : 'অবৈধ বা মেয়াদোত্তীর্ণ লগইন টোকেন। পুনরায় Google দিয়ে লগইন করুন।',
          });
          return;
        }
        const lookupJson = (await lookupRes.json()) as {
          users?: Array<{
            localId?: string;
            email?: string;
            emailVerified?: boolean;
            displayName?: string;
          }>;
        };
        verifiedUser = lookupJson.users?.[0] || null;
      } catch (lookupErr) {
        const errName = lookupErr instanceof Error ? lookupErr.name : 'NetworkError';
        console.error('firebase-login accounts:lookup fetch failed:', errName);
        res.status(502).json({
          status: 'error',
          code: errName === 'AbortError' ? 'GOOGLE_TIMEOUT' : 'GOOGLE_UNREACHABLE',
          message: 'Google/Firebase যাচাইকরণ সার্ভারে সংযোগ করা যায়নি। কিছুক্ষণ পরে চেষ্টা করুন।',
        });
        return;
      }

      const email = String(verifiedUser?.email || '').trim().toLowerCase();
      const uid = String(verifiedUser?.localId || '').trim();
      const emailVerified = Boolean(verifiedUser?.emailVerified);

      if (!email || !uid) {
        res.status(401).json({
          status: 'error',
          code: 'NO_VERIFIED_ACCOUNT',
          message: 'যাচাইকৃত ইমেইল অ্যাকাউন্ট পাওয়া যায়নি।',
        });
        return;
      }

      if (!emailVerified) {
        res.status(403).json({
          status: 'error',
          code: 'EMAIL_NOT_VERIFIED',
          message: 'আপনার ইমেইলটি এখনো ভেরিফাই করা হয়নি। Google দিয়ে লগইন করুন অথবা ইমেইল ভেরিফাই করুন।',
        });
        return;
      }

      const bootAdminEmail = String(process.env.ADMIN_EMAIL || 'tamimahmed139mm@gmail.com')
        .trim()
        .toLowerCase();
      const claimed = readAdminCredential();
      const claimedEmail = (claimed?.email || '').trim().toLowerCase();

      let resolvedRole: AdminRoleType | null = null;
      let resolvedDisplayName = String(verifiedUser?.displayName || '').trim() || email.split('@')[0];

      if (email === bootAdminEmail || (claimedEmail && email === claimedEmail)) {
        resolvedRole = 'super_admin';
        resolvedDisplayName = claimed?.displayName || resolvedDisplayName || 'প্রধান অ্যাডমিন';
      } else if (/^[a-zA-Z0-9_-]{1,128}$/.test(uid) && fbConfig.firestoreDatabaseId) {
        // Check Firestore admins/{uid} using the caller's own verified ID token
        try {
          const fsController = new AbortController();
          const fsTimer = setTimeout(() => fsController.abort(), 6000);
          const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            fbConfig.projectId
          )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(uid)}`;
          const fsRes = await fetch(docUrl, {
            headers: { Authorization: `Bearer ${idToken}` },
            signal: fsController.signal,
          });
          clearTimeout(fsTimer);
          if (fsRes.ok) {
            const fsJson = (await fsRes.json()) as {
              fields?: {
                role?: { stringValue?: string };
                displayName?: { stringValue?: string };
              };
            };
            const rawRole = fsJson.fields?.role?.stringValue || '';
            if (
              rawRole === 'super_admin' ||
              rawRole === 'accountant' ||
              rawRole === 'trainer' ||
              rawRole === 'operator'
            ) {
              resolvedRole = rawRole;
              if (fsJson.fields?.displayName?.stringValue) {
                resolvedDisplayName = fsJson.fields.displayName.stringValue;
              }
            }
          }
        } catch {
          // Firestore admin lookup failed safely
        }
      }

      if (!resolvedRole) {
        res.status(403).json({
          status: 'error',
          code: 'ADMIN_EMAIL_FORBIDDEN',
          message: `এই ইমেইল (${email}) অ্যাডমিন হিসেবে অনুমোদিত নয়। প্রধান অ্যাডমিনের ইমেইল দিয়ে লগইন করুন।`,
        });
        return;
      }

      const sessionInfo: AdminSessionInfo = {
        role: resolvedRole,
        username: email,
        displayName: resolvedDisplayName,
        authProvider: 'firebase',
      };
      const matrix = getRolePermissionsMatrix();
      appendActivityLog(
        'নিরাপত্তা',
        'ইমেইল/Google লগইন',
        `${resolvedDisplayName} (${email}) Firebase যাচাইয়ের মাধ্যমে প্যানেলে প্রবেশ করেছেন।`,
        email,
        resolvedRole
      );
      res.json({
        status: 'success',
        token: createAdminToken(sessionInfo),
        session: sessionInfo,
        myPermissions: matrix[resolvedRole],
        rolePermissions: resolvedRole === 'super_admin' ? matrix : undefined,
      });
    } catch (unexpectedErr) {
      console.error('firebase-login unexpected error:', unexpectedErr);
      if (!res.headersSent) {
        res.status(500).json({
          status: 'error',
          code: 'INTERNAL_LOGIN_ERROR',
          message: 'সার্ভারে লগইন প্রক্রিয়াকরণে অপ্রত্যাশিত ত্রুটি ঘটেছে। পুনরায় চেষ্টা করুন।',
        });
      }
    }
  });

  app.get('/api/admin/me', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const role = req.adminSession?.role || 'operator';
    const matrix = getRolePermissionsMatrix();
    res.json({
      status: 'success',
      session: req.adminSession,
      myPermissions: matrix[role],
      rolePermissions: role === 'super_admin' ? matrix : undefined,
    });
  });

  app.get('/api/admin/role-permissions', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const role = req.adminSession?.role || 'operator';
    const matrix = getRolePermissionsMatrix();
    res.json({
      status: 'success',
      role,
      myPermissions: matrix[role],
      permissions: role === 'super_admin' ? matrix : { [role]: matrix[role] },
    });
  });

  app.patch('/api/admin/role-permissions', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const body = (req.body || {}) as { permissions?: unknown };
    const nextMatrix = sanitizeRolePermissionsMatrix(body.permissions);
    writeJsonStore(ROLE_PERMISSIONS_FILE, nextMatrix);
    appendActivityLog(
      'অ্যাক্সেস কন্ট্রোল',
      'রোল পারমিশন আপডেট',
      'হিসাবরক্ষক, প্রশিক্ষক ও অপারেটর রোলের অ্যাক্সেস সীমাবদ্ধতা আপডেট করা হয়েছে।',
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({
      status: 'success',
      permissions: nextMatrix,
      myPermissions: nextMatrix.super_admin,
    });
  });

  app.post('/api/admin/role-permissions/reset', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const defaults = cloneDefaultRolePermissions();
    writeJsonStore(ROLE_PERMISSIONS_FILE, defaults);
    appendActivityLog(
      'অ্যাক্সেস কন্ট্রোল',
      'রোল পারমিশন রিসেট',
      'সকল রোলের পারমিশন ডিফল্ট অবস্থায় ফিরিয়ে আনা হয়েছে।',
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({
      status: 'success',
      permissions: defaults,
      myPermissions: defaults.super_admin,
    });
  });

  // Centralized RBAC enforcement for all subsequent /api/admin/* routes
  app.use('/api/admin', (req: AdminAuthRequest, res: Response, next: NextFunction) => {
    const p = req.path.split('?')[0].replace(/\/+$/, '') || '/';
    if (p === '/auth-status' || p === '/claim' || p === '/login' || p === '/firebase-login') {
      next();
      return;
    }
    requireAdminAuth(req, res, () => {
      enforceAdminRoleAccess(req, res, next);
    });
  });

  // ---------------- PROTECTED ADMIN ROUTES ----------------
  app.get('/api/admin/dashboard', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const role: AdminRoleType = req.adminSession?.role || 'operator';
    const matrix = getRolePermissionsMatrix();
    const canAny = (...secs: AdminSectionId[]) =>
      role === 'super_admin' || secs.some((s) => canRoleAccessSection(matrix, role, s));

    const applications = canAny(
      'overview',
      'admissions',
      'batches',
      'attendance_sheets',
      'admission_results',
      'results',
      'id_cards',
      'certificates',
      'analytics',
      'extended_hub',
      'finance_advanced',
      'sms_payments'
    )
      ? readJsonStore(APPS_FILE, getSeedApplications)
      : [];
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const attendanceLogs = canAny('overview', 'batches', 'attendance_sheets', 'extended_hub', 'analytics')
      ? readJsonStore(ATTENDANCE_FILE, getSeedAttendance)
      : [];
    const notices = canAny('overview', 'courses_notices', 'batches', 'extended_hub')
      ? readJsonStore(NOTICES_FILE, getSeedNotices)
      : [];
    const jobs = canAny('overview', 'jobs', 'analytics') ? readJsonStore(JOBS_FILE, getSeedJobs) : [];
    const jobCirculars = canAny('overview', 'jobs')
      ? readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars)
      : [];
    const jobApplications = canAny('overview', 'jobs', 'analytics')
      ? readJsonStore(JOB_APPS_FILE, getSeedJobApps)
      : [];
    const employerRequests = canAny('overview', 'jobs')
      ? readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests)
      : [];
    const certificates = canAny('overview', 'certificates', 'analytics')
      ? readJsonStore(CERTIFICATES_FILE, getSeedCertificates)
      : [];
    const faculty = canAny('overview', 'faculty', 'staff_hr', 'operations', 'analytics')
      ? readJsonStore(FACULTY_FILE, getSeedFaculty)
      : [];
    const tickets = canAny('overview', 'tickets', 'analytics')
      ? readJsonStore(TICKETS_FILE, getSeedTickets)
      : [];
    const marks = canAny('overview', 'results', 'admission_results', 'certificates')
      ? readJsonStore(MARKS_FILE, getSeedMarks)
      : [];
    const admissionResults = canAny('overview', 'admission_results', 'results')
      ? readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults)
      : [];
    const admissionNotices = canAny('overview', 'admission_results', 'results')
      ? readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices)
      : [];
    const smsLogs = canAny('overview', 'sms_payments')
      ? readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs)
      : [];
    const payments = canAny('overview', 'sms_payments', 'finance_advanced', 'analytics', 'admissions')
      ? readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord)
      : [];
    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    const settings = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };
    const enrichedApplications = applications.map((a) => {
      if (a.paymentStatus) return a;
      const p = payments.find(
        (pay) => pay.applicantRef.toUpperCase() === a.ref.toUpperCase() && pay.status === 'পরিশোধিত'
      );
      if (!p) return a;
      return {
        ...a,
        paymentStatus: p.status,
        paymentAmount: p.amount,
        paymentTrxId: p.trxId,
        paymentMethod: p.method,
        paidAt: p.paidAt,
      };
    });

    const allFacultyRaw = canAny('overview', 'faculty', 'staff_hr', 'operations', 'analytics')
      ? readJsonStore(FACULTY_FILE, getSeedFaculty)
      : [];
    const staffAccountsRaw = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const scope = resolveTrainerCourseScope(req.adminSession || {}, courses, readJsonStore(FACULTY_FILE, getSeedFaculty), batches);

    const scopedCourses = scope.isScoped
      ? courses.filter((c) => scope.allowedCourseIds.includes(c.id))
      : courses;
    const scopedBatches = scope.isScoped
      ? batches.filter((b) => scope.allowedCourseIds.includes(b.courseId))
      : batches;
    const scopedApps = scope.isScoped
      ? enrichedApplications.filter((a) =>
          doesRecordMatchTrainerScope(a, scope.allowedCourseIds, scope.allowedCourseTitles, scope.allowedBatchIds)
        )
      : enrichedApplications;
    const scopedAttendance = scope.isScoped
      ? attendanceLogs.filter((l) => scope.allowedBatchIds.includes(l.batchId))
      : attendanceLogs;
    const scopedMarks = scope.isScoped
      ? marks.filter((m) =>
          doesRecordMatchTrainerScope(m, scope.allowedCourseIds, scope.allowedCourseTitles, scope.allowedBatchIds)
        )
      : marks;
    const scopedAdmissionResults = scope.isScoped
      ? admissionResults.filter((r) =>
          doesRecordMatchTrainerScope(r, scope.allowedCourseIds, scope.allowedCourseTitles, scope.allowedBatchIds)
        )
      : admissionResults;
    const scopedCertificates = scope.isScoped
      ? certificates.filter((c) =>
          doesRecordMatchTrainerScope({ courseName: c.courseName }, scope.allowedCourseIds, scope.allowedCourseTitles, scope.allowedBatchIds)
        )
      : certificates;

    const enrichedFaculty: FacultyMember[] = allFacultyRaw.map((f) => {
      const linkedAcc = staffAccountsRaw.find((a) => a.facultyId === f.id);
      return {
        ...f,
        assignedCourseIds: normalizeAssignedCourseIds(f.courseId, f.assignedCourseIds),
        hasLoginAccount: Boolean(linkedAcc),
        loginUsername: linkedAcc?.username,
        loginActive: linkedAcc?.active,
      };
    });

    res.json({
      applications: scopedApps,
      courses: scopedCourses.map((c) => ({
        ...c,
        admissionFee:
          c.admissionFee !== undefined && Number.isFinite(Number(c.admissionFee))
            ? Math.max(0, Math.min(50000, Math.round(Number(c.admissionFee))))
            : 0,
      })),
      batches: scopedBatches.map((b) => ({
        ...b,
        applicationFee: resolveBatchApplicationFee(
          b,
          courses.find((c) => c.id === b.courseId)
        ),
      })),
      attendanceLogs: scopedAttendance,
      notices,
      jobs,
      jobCirculars,
      jobApplications,
      employerRequests,
      certificates: scopedCertificates,
      faculty: enrichedFaculty,
      tickets,
      marks: scopedMarks,
      admissionResults: scopedAdmissionResults,
      admissionNotices,
      smsLogs,
      payments,
      smsConfig,
      settings,
      session: req.adminSession,
      myPermissions: matrix[role],
    });
  });

  app.patch('/api/admin/settings', requireAdminAuth, (req, res) => {
    const current = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };
    const body = req.body as Partial<SiteSettings>;
    const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
    const ALLOWED_FONTS = new Set([
      'Anek Bangla',
      'Hind Siliguri',
      'Noto Sans Bengali',
      'system-ui',
    ]);
    const safeHex = (raw: unknown, fallback: string | undefined): string => {
      if (raw === undefined) return fallback || '#0b4334';
      const val = String(raw).trim();
      return HEX_RE.test(val) ? val : fallback || '#0b4334';
    };
    const safeNumRange = (
      raw: unknown,
      fallback: number,
      min: number,
      max: number
    ): number => {
      if (raw === undefined) return fallback;
      const num = Number(raw);
      return Number.isFinite(num) ? Math.max(min, Math.min(max, Math.round(num))) : fallback;
    };
    const safeBool = (raw: unknown, fallback: boolean): boolean => {
      if (raw === undefined) return fallback;
      return Boolean(raw);
    };
    const safeStr = (raw: unknown, fallback: string, maxLen = 240): string => {
      if (raw === undefined) return fallback;
      return String(raw).trim().slice(0, maxLen);
    };
    const safeLink = (raw: unknown, fallback: string): string => {
      if (raw === undefined) return fallback;
      const val = String(raw).trim().slice(0, 300);
      if (!val) return '';
      if (val.startsWith('/') && !val.startsWith('//')) return val;
      if (val.startsWith('https://') || val.startsWith('http://')) return val;
      return fallback;
    };
    const rawFont =
      body.themeFontFamily !== undefined
        ? String(body.themeFontFamily).trim()
        : current.themeFontFamily || 'Anek Bangla';
    const safeFont = ALLOWED_FONTS.has(rawFont) ? rawFont : 'Anek Bangla';

    const updated: SiteSettings = {
      ...current,
      govtHeaderLine1:
        body.govtHeaderLine1 !== undefined
          ? String(body.govtHeaderLine1).trim()
          : current.govtHeaderLine1,
      govtHeaderLine2:
        body.govtHeaderLine2 !== undefined
          ? String(body.govtHeaderLine2).trim()
          : current.govtHeaderLine2,
      govtTitleEn:
        body.govtTitleEn !== undefined ? String(body.govtTitleEn).trim() : current.govtTitleEn,
      instituteNameBn:
        body.instituteNameBn !== undefined
          ? String(body.instituteNameBn).trim()
          : current.instituteNameBn,
      instituteNameEn:
        body.instituteNameEn !== undefined
          ? String(body.instituteNameEn).trim()
          : current.instituteNameEn,
      portalShortName:
        body.portalShortName !== undefined
          ? String(body.portalShortName).trim()
          : current.portalShortName,
      addressBn:
        body.addressBn !== undefined ? String(body.addressBn).trim() : current.addressBn,
      addressEn:
        body.addressEn !== undefined ? String(body.addressEn).trim() : current.addressEn,
      websiteUrl:
        body.websiteUrl !== undefined ? String(body.websiteUrl).trim() : current.websiteUrl,
      officeHours:
        body.officeHours !== undefined ? String(body.officeHours).trim() : current.officeHours,
      sessionLabel:
        body.sessionLabel !== undefined ? String(body.sessionLabel).trim() : current.sessionLabel,
      heroTitle:
        body.heroTitle !== undefined ? String(body.heroTitle).trim() : current.heroTitle,
      heroSubtitle:
        body.heroSubtitle !== undefined ? String(body.heroSubtitle).trim() : current.heroSubtitle,
      heroImageUrl:
        body.heroImageUrl !== undefined
          ? (String(body.heroImageUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.heroImageUrl) ?? current.heroImageUrl))
          : current.heroImageUrl,
      govtSealUrl:
        body.govtSealUrl !== undefined
          ? (String(body.govtSealUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.govtSealUrl) ?? current.govtSealUrl))
          : current.govtSealUrl,
      ttcLogoUrl:
        body.ttcLogoUrl !== undefined
          ? (String(body.ttcLogoUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.ttcLogoUrl) ?? current.ttcLogoUrl))
          : current.ttcLogoUrl,
      projectLogoUrl:
        body.projectLogoUrl !== undefined
          ? (String(body.projectLogoUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.projectLogoUrl) ?? current.projectLogoUrl))
          : current.projectLogoUrl,
      faviconUrl:
        body.faviconUrl !== undefined
          ? (String(body.faviconUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.faviconUrl) ?? (current.faviconUrl || '')))
          : (current.faviconUrl || ''),
      supportLabel:
        body.supportLabel !== undefined ? String(body.supportLabel).trim() : current.supportLabel,
      supportName:
        body.supportName !== undefined ? String(body.supportName).trim() : current.supportName,
      supportRole:
        body.supportRole !== undefined ? String(body.supportRole).trim() : current.supportRole,
      supportPhone:
        body.supportPhone !== undefined ? String(body.supportPhone).trim() : current.supportPhone,
      principalSignatureUrl:
        body.principalSignatureUrl !== undefined
          ? (String(body.principalSignatureUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.principalSignatureUrl) ?? current.principalSignatureUrl))
          : current.principalSignatureUrl,
      instructorSignatureUrl:
        body.instructorSignatureUrl !== undefined
          ? (String(body.instructorSignatureUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.instructorSignatureUrl) ?? current.instructorSignatureUrl))
          : current.instructorSignatureUrl,
      invigilatorSignatureUrl:
        body.invigilatorSignatureUrl !== undefined
          ? (String(body.invigilatorSignatureUrl).trim() === '' ? '' : (sanitizeImageDataUrl(body.invigilatorSignatureUrl) ?? current.invigilatorSignatureUrl))
          : current.invigilatorSignatureUrl,
      admitCardTemplate: isValidPdfTemplateId(body.admitCardTemplate)
        ? body.admitCardTemplate
        : current.admitCardTemplate || 'classic',
      applicationFormTemplate: isValidPdfTemplateId(body.applicationFormTemplate)
        ? body.applicationFormTemplate
        : current.applicationFormTemplate || 'classic',
      transcriptTemplate: isValidPdfTemplateId(body.transcriptTemplate)
        ? body.transcriptTemplate
        : current.transcriptTemplate || 'classic',
      resultNoticeTemplate: isValidPdfTemplateId(body.resultNoticeTemplate)
        ? body.resultNoticeTemplate
        : current.resultNoticeTemplate || 'classic',
      idCardTemplate: isValidPdfTemplateId(body.idCardTemplate)
        ? body.idCardTemplate
        : current.idCardTemplate || 'classic',
      attendanceSheetTemplate: isValidPdfTemplateId(body.attendanceSheetTemplate)
        ? body.attendanceSheetTemplate
        : current.attendanceSheetTemplate || 'classic',
      jobApplicationTemplate: isValidPdfTemplateId(body.jobApplicationTemplate)
        ? body.jobApplicationTemplate
        : current.jobApplicationTemplate || 'classic',
      jobCircularTemplate: isValidPdfTemplateId(body.jobCircularTemplate)
        ? body.jobCircularTemplate
        : current.jobCircularTemplate || 'classic',
      receiptDesign: (() => {
        const raw = body.receiptDesign;
        if (!raw || typeof raw !== 'object') return current.receiptDesign;
        const prev = current.receiptDesign;
        const VALID_TEMPLATES = new Set([
          'classic',
          'dual_copy',
          'thermal',
          'minimal',
          'modern_card',
          'govt_border',
        ]);
        const VALID_HEADER_BG = new Set(['white', 'tinted', 'solid']);
        const VALID_BORDER = new Set(['solid', 'double', 'rounded', 'dashed', 'minimal']);
        const VALID_FONT_SCALE = new Set(['compact', 'normal', 'large']);
        const VALID_LOGO_LAYOUT = new Set(['left', 'dual', 'center', 'right']);
        const VALID_LOGO_SHAPE = new Set(['square', 'circle', 'rounded']);
        const VALID_WM_TYPE = new Set(['logo', 'text']);
        const safeLogo = (val: unknown, fallback = ''): string => {
          if (val === undefined) return fallback;
          const trimmed = String(val).trim();
          if (trimmed === '') return '';
          return sanitizeImageDataUrl(trimmed) ?? fallback;
        };
        const safeOpacity = (val: unknown, fallback: number): number => {
          if (val === undefined) return fallback;
          const n = Number(val);
          if (!Number.isFinite(n)) return fallback;
          return Math.max(0.03, Math.min(0.2, Math.round(n * 100) / 100));
        };
        const pick = <T extends string>(val: unknown, set: Set<string>, fallback: T): T => {
          const s = String(val ?? '').trim();
          return set.has(s) ? (s as T) : fallback;
        };
        return {
          defaultTemplate: pick(raw.defaultTemplate, VALID_TEMPLATES, prev?.defaultTemplate || 'classic'),
          primaryColor: safeHex(raw.primaryColor, prev?.primaryColor || '#0c3b2e'),
          accentColor: safeHex(raw.accentColor, prev?.accentColor || '#f59e0b'),
          headerBgStyle: pick(raw.headerBgStyle, VALID_HEADER_BG, prev?.headerBgStyle || 'white'),
          borderStyle: pick(raw.borderStyle, VALID_BORDER, prev?.borderStyle || 'solid'),
          fontScale: pick(raw.fontScale, VALID_FONT_SCALE, prev?.fontScale || 'normal'),
          logoLayout: pick(raw.logoLayout, VALID_LOGO_LAYOUT, prev?.logoLayout || 'left'),
          logoSizePx: safeNumRange(raw.logoSizePx, prev?.logoSizePx ?? 48, 36, 76),
          logoShape: pick(raw.logoShape, VALID_LOGO_SHAPE, prev?.logoShape || 'rounded'),
          primaryLogoUrl: safeLogo(raw.primaryLogoUrl, prev?.primaryLogoUrl || ''),
          secondaryLogoUrl: safeLogo(raw.secondaryLogoUrl, prev?.secondaryLogoUrl || ''),
          showSecondaryLogo: safeBool(raw.showSecondaryLogo, prev?.showSecondaryLogo ?? false),
          showWatermark: safeBool(raw.showWatermark, prev?.showWatermark ?? true),
          watermarkType: pick(raw.watermarkType, VALID_WM_TYPE, prev?.watermarkType || 'logo'),
          watermarkText: safeStr(raw.watermarkText, prev?.watermarkText ?? 'ফেঞ্চুগঞ্জ টিটিসি', 80),
          watermarkOpacity: safeOpacity(raw.watermarkOpacity, prev?.watermarkOpacity ?? 0.06),
          showQrCode: safeBool(raw.showQrCode, prev?.showQrCode ?? true),
          showAmountInWordsEn: safeBool(raw.showAmountInWordsEn, prev?.showAmountInWordsEn ?? true),
          showStaggeredSignatures: safeBool(raw.showStaggeredSignatures, prev?.showStaggeredSignatures ?? true),
          showPrincipalSignatureImg: safeBool(raw.showPrincipalSignatureImg, prev?.showPrincipalSignatureImg ?? true),
          headerTopLine: safeStr(raw.headerTopLine, prev?.headerTopLine ?? 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · BMET পরিচালিত', 140),
          footerNote: safeStr(raw.footerNote, prev?.footerNote ?? 'এটি একটি অফিসিয়াল রশিদ। অনুগ্রহ করে সংরক্ষণ করুন।', 240),
          signLeftLabel: safeStr(raw.signLeftLabel, prev?.signLeftLabel ?? 'প্রদানকারীর স্বাক্ষর', 60),
          signMiddleLabel: safeStr(raw.signMiddleLabel, prev?.signMiddleLabel ?? 'আদায়কারী / হিসাবরক্ষক', 60),
          signRightLabel: safeStr(raw.signRightLabel, prev?.signRightLabel ?? 'অধ্যক্ষ / দায়িত্বপ্রাপ্ত কর্মকর্তা', 60),
        };
      })(),
      // Theme & Appearance
      themePrimaryColor: safeHex(body.themePrimaryColor, current.themePrimaryColor || '#0b4334'),
      themeSecondaryColor: safeHex(
        body.themeSecondaryColor,
        current.themeSecondaryColor || '#0f766e'
      ),
      themeAccentColor: safeHex(body.themeAccentColor, current.themeAccentColor || '#f59e0b'),
      themeAccentDarkColor: safeHex(
        body.themeAccentDarkColor,
        current.themeAccentDarkColor || '#d97706'
      ),
      themeAccentBrightColor: safeHex(
        body.themeAccentBrightColor,
        current.themeAccentBrightColor || '#fbbf24'
      ),
      themeSoftBgColor: safeHex(body.themeSoftBgColor, current.themeSoftBgColor || '#e8f8f2'),
      themePageBgColor: safeHex(body.themePageBgColor, current.themePageBgColor || '#f3f7f5'),
      themeCardBgColor: safeHex(body.themeCardBgColor, current.themeCardBgColor || '#ffffff'),
      themeTextColor: safeHex(body.themeTextColor, current.themeTextColor || '#11211c'),
      themeMutedTextColor: safeHex(
        body.themeMutedTextColor,
        current.themeMutedTextColor || '#50635c'
      ),
      themeBorderColor: safeHex(body.themeBorderColor, current.themeBorderColor || '#d6e2dc'),
      themeHeroStartColor: safeHex(
        body.themeHeroStartColor,
        current.themeHeroStartColor || '#073b2d'
      ),
      themeHeroEndColor: safeHex(body.themeHeroEndColor, current.themeHeroEndColor || '#0b4f6c'),
      themeCardRadius: safeNumRange(body.themeCardRadius, current.themeCardRadius ?? 16, 4, 32),
      themeFontFamily: safeFont,
      themeFontSize: safeNumRange(body.themeFontSize, current.themeFontSize ?? 15, 13, 18),
      // Top Announcement Banner
      announcementEnabled: safeBool(body.announcementEnabled, Boolean(current.announcementEnabled)),
      announcementText: safeStr(body.announcementText, current.announcementText || '', 300),
      announcementBgColor: safeHex(
        body.announcementBgColor,
        current.announcementBgColor || '#0b4334'
      ),
      announcementTextColor: safeHex(
        body.announcementTextColor,
        current.announcementTextColor || '#ffffff'
      ),
      announcementLink: safeLink(body.announcementLink, current.announcementLink || ''),
      // Editable Hero Buttons & Footer Copy
      heroPrimaryBtnText: safeStr(
        body.heroPrimaryBtnText,
        current.heroPrimaryBtnText || 'অনলাইনে আবেদন করুন',
        80
      ),
      heroSecondaryBtnText: safeStr(
        body.heroSecondaryBtnText,
        current.heroSecondaryBtnText || 'স্টুডেন্ট প্রোফাইল',
        80
      ),
      heroResultsBtnText: safeStr(
        body.heroResultsBtnText,
        current.heroResultsBtnText || 'প্রকাশিত ফলাফল দেখুন',
        80
      ),
      heroJobsBtnText: safeStr(
        body.heroJobsBtnText,
        current.heroJobsBtnText || 'জব পোর্টাল',
        80
      ),
      supportEmail: safeStr(body.supportEmail, current.supportEmail || '', 120),
      footerCopyrightText: safeStr(
        body.footerCopyrightText,
        current.footerCopyrightText || '',
        220
      ),
      // Homepage Section Visibility Toggles
      showHeroSection: safeBool(body.showHeroSection, current.showHeroSection !== false),
      showNoticesSection: safeBool(body.showNoticesSection, current.showNoticesSection !== false),
      showCoursesSection: safeBool(body.showCoursesSection, current.showCoursesSection !== false),
      showResultsSection: safeBool(body.showResultsSection, current.showResultsSection !== false),
      showFacultySection: safeBool(body.showFacultySection, current.showFacultySection !== false),
      showJobsSection: safeBool(body.showJobsSection, current.showJobsSection !== false),
      showFaqSection: safeBool(body.showFaqSection, current.showFaqSection !== false),
    };
    writeJsonStore(SETTINGS_FILE, updated);
    res.json({ status: 'success', settings: updated });
  });

  app.post('/api/admin/batches', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<AdmissionBatch>;
    if (!body.title || !body.courseId || !body.applicationDeadline) {
      res.status(400).json({
        status: 'error',
        message: 'ব্যাচের নাম, কোর্স এবং আবেদনের শেষ তারিখ দিন।',
      });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const course = courses.find((c) => c.id === body.courseId);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);

    const parsedFee = parseOptionalBatchFee(body.applicationFee);
    const resolvedFee =
      parsedFee !== undefined ? parsedFee : resolveBatchApplicationFee(undefined, course);
    const parsedSeats = parseOptionalSeats(body.seats);
    const normalizedShifts = normalizeShiftsListServer(body.shifts);

    const item: AdmissionBatch = {
      id: `batch-${Date.now()}`,
      batchCode:
        String(body.batchCode || `${course?.codePrefix || 'TTC'}-${batches.length + 1}`)
          .trim()
          .toUpperCase(),
      title: String(body.title).trim(),
      courseId: course?.id || String(body.courseId),
      courseName: course?.titleBn || String(body.courseName || 'প্রশিক্ষণ কোর্স').trim(),
      level: String(body.level || 'NTVQF Level-1').trim(),
      cycleNo: String(body.cycleNo || '').trim(),
      seats: parsedSeats ?? course?.seats ?? 30,
      applicationFee: resolvedFee,
      shifts:
        normalizedShifts.length > 0
          ? normalizedShifts
          : course?.shifts && course.shifts.length > 0
            ? [...course.shifts]
            : undefined,
      applicationStart: String(body.applicationStart || getTodayDateISO()).trim(),
      applicationDeadline: String(body.applicationDeadline).trim(),
      examDate: String(body.examDate || 'To Be Announced').trim(),
      examTime: String(body.examTime || '10:00 AM').trim(),
      examVenue: String(body.examVenue || course?.examVenue || 'Academic Building, Fenchuganj TTC.').trim(),
      status: (body.status as BatchStatus) || 'ভর্তি খোলা',
      createdAt: formatNow(),
    };

    batches.unshift(item);
    writeJsonStore(BATCHES_FILE, batches);
    res.json({ status: 'success', batch: item });
  });

  app.post('/api/admin/batches/bulk', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as Array<Record<string, unknown>>) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ status: 'error', message: 'বাল্ক তৈরির জন্য কমপক্ষে ১টি ব্যাচের তথ্য দিন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const created: AdmissionBatch[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    const allowedStatuses: BatchStatus[] = ['ভর্তি খোলা', 'চলমান', 'ভর্তি বন্ধ', 'সমাপ্ত'];

    rawItems.slice(0, 200).forEach((raw, idx) => {
      const rowNum = idx + 1;
      const title = String(raw.title || '').trim();
      const deadline = String(raw.applicationDeadline || '').trim();
      const courseToken = String(raw.courseId || raw.courseRef || raw.courseName || '').trim();
      if (!title) {
        skipped.push({ row: rowNum, reason: 'ব্যাচের নাম খালি।' });
        return;
      }
      if (!deadline) {
        skipped.push({ row: rowNum, reason: `"${title}": আবেদনের শেষ তারিখ নেই।` });
        return;
      }
      const lowerToken = courseToken.toLowerCase();
      const course =
        courses.find((c) => c.id.toLowerCase() === lowerToken) ||
        courses.find((c) => c.codePrefix.toLowerCase() === lowerToken) ||
        courses.find((c) => c.titleBn.trim().toLowerCase() === lowerToken) ||
        courses.find((c) => c.titleEn.trim().toLowerCase() === lowerToken) ||
        (courseToken ? courses.find((c) => c.titleBn.toLowerCase().includes(lowerToken)) : undefined);
      if (!course) {
        skipped.push({
          row: rowNum,
          reason: `"${title}": কোর্স (${courseToken || 'খালি'}) খুঁজে পাওয়া যায়নি।`,
        });
        return;
      }
      const parsedFee = parseOptionalBatchFee(raw.applicationFee);
      const resolvedFee =
        parsedFee !== undefined ? parsedFee : resolveBatchApplicationFee(undefined, course);
      const parsedSeats = parseOptionalSeats(raw.seats);
      const rawShifts = Array.isArray(raw.shifts)
        ? raw.shifts
        : typeof raw.shifts === 'string' && raw.shifts.trim()
          ? raw.shifts.split(/[|;]/g)
          : [];
      const normalizedShifts = normalizeShiftsListServer(rawShifts);
      const statusCandidate = String(raw.status || 'ভর্তি খোলা').trim() as BatchStatus;
      const safeStatus = allowedStatuses.includes(statusCandidate) ? statusCandidate : 'ভর্তি খোলা';
      const batchCode = String(
        raw.batchCode || `${course.codePrefix}-${batches.length + created.length + 1}`
      )
        .trim()
        .toUpperCase();

      const item: AdmissionBatch = {
        id: `batch-${Date.now()}-${idx}`,
        batchCode,
        title,
        courseId: course.id,
        courseName: course.titleBn,
        level: String(raw.level || 'NTVQF Level-1').trim(),
        cycleNo: String(raw.cycleNo || '').trim(),
        seats: parsedSeats ?? course.seats ?? 30,
        applicationFee: resolvedFee,
        shifts:
          normalizedShifts.length > 0
            ? normalizedShifts
            : course.shifts && course.shifts.length > 0
              ? [...course.shifts]
              : undefined,
        applicationStart: String(raw.applicationStart || getTodayDateISO()).trim(),
        applicationDeadline: deadline,
        examDate: String(raw.examDate || 'To Be Announced').trim(),
        examTime: String(raw.examTime || '10:00 AM').trim(),
        examVenue: String(raw.examVenue || course.examVenue || 'Academic Building, Fenchuganj TTC.').trim(),
        status: safeStatus,
        createdAt: formatNow(),
      };
      created.push(item);
    });

    if (created.length === 0) {
      res.status(400).json({
        status: 'error',
        message: skipped[0]?.reason || 'কোনো বৈধ ব্যাচ পাওয়া যায়নি।',
        skipped,
      });
      return;
    }

    batches.unshift(...created);
    writeJsonStore(BATCHES_FILE, batches);
    appendActivityLog(
      'ভর্তি ব্যাচ',
      'বাল্ক ব্যাচ তৈরি সম্পন্ন',
      `মোট ${created.length}টি ব্যাচ তৈরি, ${skipped.length}টি বাদ`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', createdCount: created.length, created, skipped });
  });

  app.patch('/api/admin/batches/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const idx = batches.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'ব্যাচটি পাওয়া যায়নি।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const body = req.body as Partial<AdmissionBatch> & { syncToApplications?: boolean };
    const prevBatch = batches[idx];
    const nextCourse = body.courseId ? courses.find((c) => c.id === body.courseId) : undefined;
    const parsedFee = parseOptionalBatchFee(body.applicationFee);
    const parsedSeats = parseOptionalSeats(body.seats);
    const hasShiftsUpdate = Array.isArray(body.shifts);
    const normalizedShifts = hasShiftsUpdate ? normalizeShiftsListServer(body.shifts) : undefined;
    const updated: AdmissionBatch = {
      ...prevBatch,
      batchCode:
        body.batchCode !== undefined
          ? String(body.batchCode).trim().toUpperCase() || prevBatch.batchCode
          : prevBatch.batchCode,
      title: body.title !== undefined ? String(body.title).trim() || prevBatch.title : prevBatch.title,
      courseId: nextCourse ? nextCourse.id : body.courseId !== undefined ? String(body.courseId).trim() || prevBatch.courseId : prevBatch.courseId,
      courseName: nextCourse
        ? nextCourse.titleBn
        : body.courseName !== undefined
          ? String(body.courseName).trim() || prevBatch.courseName
          : prevBatch.courseName,
      level: body.level !== undefined ? String(body.level).trim() : prevBatch.level,
      cycleNo: body.cycleNo !== undefined ? String(body.cycleNo).trim() : prevBatch.cycleNo,
      seats: parsedSeats !== undefined ? parsedSeats : prevBatch.seats,
      applicationFee:
        parsedFee !== undefined ? parsedFee : prevBatch.applicationFee,
      shifts: hasShiftsUpdate
        ? normalizedShifts && normalizedShifts.length > 0
          ? normalizedShifts
          : undefined
        : prevBatch.shifts,
      applicationStart:
        body.applicationStart !== undefined
          ? String(body.applicationStart).trim()
          : prevBatch.applicationStart,
      applicationDeadline:
        body.applicationDeadline !== undefined
          ? String(body.applicationDeadline).trim()
          : prevBatch.applicationDeadline,
      examDate: body.examDate !== undefined ? String(body.examDate).trim() : prevBatch.examDate,
      examTime: body.examTime !== undefined ? String(body.examTime).trim() : prevBatch.examTime,
      examVenue:
        body.examVenue !== undefined ? String(body.examVenue).trim() : prevBatch.examVenue,
      status: body.status !== undefined ? body.status : prevBatch.status,
    };

    batches[idx] = updated;
    writeJsonStore(BATCHES_FILE, batches);

    if (body.syncToApplications) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const nextApps = apps.map((a) =>
        a.batchId === updated.id || a.batch === prevBatch.title || a.batch === updated.title
          ? {
              ...a,
              batchId: updated.id,
              batch: updated.title,
              courseId: updated.courseId,
              courseName: updated.courseName,
              level: updated.level,
              cycleNo: updated.cycleNo,
              examDate: updated.examDate,
              examTime: updated.examTime,
            }
          : a
      );
      writeJsonStore(APPS_FILE, nextApps);
    }

    res.json({ status: 'success', batch: updated });
  });

  app.delete('/api/admin/batches/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    writeJsonStore(BATCHES_FILE, batches.filter((b) => b.id !== id));
    res.json({ status: 'success' });
  });

  app.post('/api/admin/applications/bulk-update', requireAdminAuth, (req, res) => {
    const body = req.body as {
      refs?: string[];
      appStatus?: string;
      traineeStatus?: string;
      batchId?: string;
      batch?: string;
      level?: string;
      cycleNo?: string;
      examDate?: string;
      examTime?: string;
    };
    const refs = Array.isArray(body.refs) ? body.refs.map((r) => normalizeRef(r)) : [];
    if (refs.length === 0) {
      res.status(400).json({ status: 'error', message: 'অন্তত একজন আবেদনকারী নির্বাচন করুন।' });
      return;
    }
    const refSet = new Set(refs);
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    let updatedCount = 0;
    let smsSentCount = 0;
    const newlySelected: ApplicationRecord[] = [];
    const nextRecords = records.map((r) => {
      if (!refSet.has(r.ref.toUpperCase())) return r;
      updatedCount++;
      const updatedRec = {
        ...r,
        appStatus: body.appStatus || r.appStatus,
        traineeStatus: body.traineeStatus || r.traineeStatus,
        batchId: body.batchId !== undefined ? body.batchId : r.batchId,
        batch: body.batch !== undefined ? body.batch : r.batch,
        level: body.level !== undefined ? body.level : r.level,
        cycleNo: body.cycleNo !== undefined ? body.cycleNo : r.cycleNo,
        examDate: body.examDate !== undefined ? body.examDate : r.examDate,
        examTime: body.examTime !== undefined ? body.examTime : r.examTime,
      };
      if (body.appStatus === 'নির্বাচিত' && r.appStatus !== 'নির্বাচিত') {
        newlySelected.push(updatedRec);
      }
      return updatedRec;
    });
    writeJsonStore(APPS_FILE, nextRecords);

    if (smsConfig.enabled && smsConfig.autoOnAdmissionSelected) {
      for (const appRec of newlySelected) {
        const msg = renderSmsTemplate(smsConfig.selectedTemplate, {
          name: appRec.nameBn,
          ref: appRec.ref,
          course: appRec.courseName || '',
          batch: appRec.batch || '',
          shift: appRec.shift || '',
          examDate: appRec.examDate || '',
        });
        const sent = dispatchSimulatedSms({
          recipientRef: appRec.ref,
          recipientName: appRec.nameBn,
          mobile: appRec.mobile,
          eventType: 'admission_selected',
          message: msg,
          autoTriggered: true,
        });
        if (sent) smsSentCount++;
      }
    }

    res.json({ status: 'success', updatedCount, smsSentCount });
  });

  app.post('/api/admin/attendance', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const body = req.body as {
      batchId?: string;
      date?: string;
      presentRefs?: string[];
      lateRefs?: string[];
      absentRefs?: string[];
      entries?: AttendanceSessionEntry[];
      sendAbsenceSms?: boolean;
    };
    const batchId = String(body.batchId || '').trim();
    const date = String(body.date || getTodayDateISO()).trim();
    if (!batchId || !date) {
      res.status(400).json({ status: 'error', message: 'ব্যাচ ও তারিখ উল্লেখ করুন।' });
      return;
    }
    if (req.adminSession?.role === 'trainer') {
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const scope = resolveTrainerCourseScope(req.adminSession, courses, faculty, batches);
      if (scope.isScoped && !scope.allowedBatchIds.includes(batchId)) {
        res.status(403).json({
          status: 'error',
          message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের ব্যাচের হাজিরা নিতে পারবেন।',
        });
        return;
      }
    }
    const presentRefs = Array.isArray(body.presentRefs) ? body.presentRefs.map((r) => String(r).toUpperCase()) : [];
    const lateRefs = Array.isArray(body.lateRefs) ? body.lateRefs.map((r) => String(r).toUpperCase()) : [];
    const absentRefs = Array.isArray(body.absentRefs) ? body.absentRefs.map((r) => String(r).toUpperCase()) : [];
    const entries: AttendanceSessionEntry[] = Array.isArray(body.entries)
      ? body.entries
      : [
          ...presentRefs.map((ref) => ({ ref, status: 'উপস্থিত' as const })),
          ...lateRefs.map((ref) => ({ ref, status: 'বিলম্ব' as const })),
          ...absentRefs.map((ref) => ({ ref, status: 'অনুপস্থিত' as const })),
        ];

    const logs = readJsonStore(ATTENDANCE_FILE, getSeedAttendance);
    const sessionId = `${batchId}_${date}`;
    let smsSentCount = 0;
    if (body.sendAbsenceSms && absentRefs.length > 0) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      for (const ref of absentRefs) {
        const student = apps.find((a) => a.ref.toUpperCase() === ref.toUpperCase());
        if (student && student.mobile) {
          dispatchSimulatedSms({
            recipientRef: student.ref,
            recipientName: student.nameBn,
            mobile: student.mobile,
            eventType: 'custom',
            message: `প্রিয় ${student.nameBn}, ${date} তারিখে আপনি ক্লাসে অনুপস্থিত ছিলেন। নিয়মিত উপস্থিত থাকার অনুরোধ করা হলো। — ফেঞ্চুগঞ্জ টিটিসি`,
            autoTriggered: true,
          });
          smsSentCount += 1;
        }
      }
    }

    const entry: AttendanceSessionRecord = {
      id: sessionId,
      batchId,
      date,
      presentRefs,
      lateRefs,
      absentRefs,
      entries,
      smsNotifiedAt: smsSentCount > 0 ? new Date().toISOString() : undefined,
      updatedAt: formatNow(),
    };
    const idx = logs.findIndex((l) => l.id === sessionId);
    if (idx >= 0) {
      logs[idx] = entry;
    } else {
      logs.unshift(entry);
    }
    writeJsonStore(ATTENDANCE_FILE, logs);
    appendActivityLog(
      'উপস্থিতি',
      'হাজিরা সংরক্ষণ',
      `ব্যাচ: ${batchId}, তারিখ: ${date} (উপস্থিত: ${presentRefs.length}, বিলম্ব: ${lateRefs.length}, অনুপস্থিত: ${absentRefs.length})`,
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({ status: 'success', log: entry, smsSentCount });
  });

  app.patch('/api/admin/applications/:ref', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const ref = normalizeRef(String(req.params.ref || ''));
    if (req.adminSession?.role === 'trainer') {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const targetApp = apps.find((a) => a.ref.toUpperCase() === ref);
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const scope = resolveTrainerCourseScope(req.adminSession, courses, faculty, batches);
      if (
        scope.isScoped &&
        (!targetApp ||
          !doesRecordMatchTrainerScope(
            targetApp,
            scope.allowedCourseIds,
            scope.allowedCourseTitles,
            scope.allowedBatchIds
          ))
      ) {
        res.status(403).json({
          status: 'error',
          message: 'অন্য কোর্স/ট্রেডের আবেদনকারীর তথ্য পরিবর্তন করা যাবে না।',
        });
        return;
      }
    }
    const body = req.body as {
      appStatus?: string;
      traineeStatus?: string;
      placedCompany?: string;
      batchId?: string;
      batch?: string;
      level?: string;
      cycleNo?: string;
      examDate?: string;
      examTime?: string;
    };
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const idx = records.findIndex((r) => r.ref.toUpperCase() === ref);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদন পাওয়া যায়নি।' });
      return;
    }

    const prevStatus = records[idx].appStatus;
    const updated = { ...records[idx] };
    if (body.appStatus) updated.appStatus = body.appStatus;
    if (body.traineeStatus) updated.traineeStatus = body.traineeStatus;
    if (body.placedCompany !== undefined) updated.placedCompany = body.placedCompany.trim();
    if (body.batchId !== undefined) updated.batchId = body.batchId.trim();
    if (body.batch !== undefined) updated.batch = body.batch.trim();
    if (body.level !== undefined) updated.level = body.level.trim();
    if (body.cycleNo !== undefined) updated.cycleNo = body.cycleNo.trim();
    if (body.examDate !== undefined) updated.examDate = body.examDate.trim();
    if (body.examTime !== undefined) updated.examTime = body.examTime.trim();

    records[idx] = updated;
    writeJsonStore(APPS_FILE, records);

    let autoSms: SmsNotificationRecord | null = null;
    if (updated.appStatus === 'নির্বাচিত' && prevStatus !== 'নির্বাচিত') {
      const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
      if (smsConfig.enabled && smsConfig.autoOnAdmissionSelected) {
        const msg = renderSmsTemplate(smsConfig.selectedTemplate, {
          name: updated.nameBn,
          ref: updated.ref,
          course: updated.courseName || '',
          batch: updated.batch || '',
          shift: updated.shift || '',
          examDate: updated.examDate || '',
        });
        autoSms = dispatchSimulatedSms({
          recipientRef: updated.ref,
          recipientName: updated.nameBn,
          mobile: updated.mobile,
          eventType: 'admission_selected',
          message: msg,
          autoTriggered: true,
        });
      }
    }

    if (body.appStatus && body.appStatus !== prevStatus) {
      sendStudentSystemMail({
        mobile: updated.mobile,
        nameBn: updated.nameBn,
        ref: updated.ref,
        subject: `ভর্তি আবেদনের অবস্থা আপডেট: ${updated.appStatus} (রোল: ${updated.ref})`,
        body: [
          `প্রিয় ${updated.nameBn},`,
          '',
          `"${updated.courseName || 'প্রশিক্ষণ কোর্স'}" (${updated.batch || ''}) কোর্সে আপনার ভর্তি আবেদনের বর্তমান অবস্থা পরিবর্তন করে "${updated.appStatus}" করা হয়েছে।`,
          `রোল নম্বর: ${updated.ref}`,
          updated.examDate ? `পরীক্ষার তারিখ: ${updated.examDate}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        label: 'ভর্তি',
      });
      const cleanMob = normalizePhone(updated.mobile);
      if (cleanMob) {
        void dispatchPushToUserIds([`student:${cleanMob}`], 'admissionStatus', {
          title: `ভর্তি স্ট্যাটাস: ${updated.appStatus}`,
          body: `রোল ${updated.ref} — "${updated.courseName || 'প্রশিক্ষণ কোর্স'}" আবেদনের অবস্থা এখন "${updated.appStatus}"।`,
          url: '/profile?tab=history',
          tag: `adm-status-${updated.ref}`,
        });
      }
    }

    res.json({ status: 'success', data: updated, autoSms });
  });

  function cleanupDeletedRefsFromStudentProfiles(deletedRefsUpper: Set<string>): void {
    if (deletedRefsUpper.size === 0) return;
    try {
      const profiles = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
      let changed = false;
      const updatedProfiles = profiles.map((entry) => {
        const nextRefs = Array.isArray(entry.submittedRefs)
          ? entry.submittedRefs.filter((r) => !deletedRefsUpper.has(String(r || '').toUpperCase()))
          : [];
        const prevRoll = String(entry.profile.linkedRoll || '').toUpperCase();
        const rollRemoved = prevRoll && deletedRefsUpper.has(prevRoll);
        if (nextRefs.length !== (entry.submittedRefs?.length || 0) || rollRemoved) {
          changed = true;
          return {
            ...entry,
            submittedRefs: nextRefs,
            profile: {
              ...entry.profile,
              linkedRoll: rollRemoved ? nextRefs[0] || undefined : entry.profile.linkedRoll,
            },
          };
        }
        return entry;
      });
      if (changed) {
        writeJsonStore(STUDENT_PROFILES_FILE, updatedProfiles);
      }
    } catch {
      // Non-blocking reference cleanup
    }
  }

  app.delete('/api/admin/applications/:ref', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const ref = normalizeRef(String(req.params.ref || ''));
    if (!ref) {
      res.status(400).json({ status: 'error', message: 'সঠিক রোল/রেফারেন্স নম্বর দিন।' });
      return;
    }
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const target = records.find((r) => r.ref.toUpperCase() === ref);
    if (!target) {
      res.status(404).json({ status: 'error', message: 'আবেদনটি পাওয়া যায়নি।' });
      return;
    }
    writeJsonStore(
      APPS_FILE,
      records.filter((r) => r.ref.toUpperCase() !== ref)
    );
    cleanupDeletedRefsFromStudentProfiles(new Set([ref]));
    appendActivityLog(
      'ভর্তি আবেদন',
      'আবেদন মুছে ফেলা',
      `${target.nameBn || target.nameEn} (${ref}) এর আবেদন স্থায়ীভাবে মুছে ফেলা হয়েছে।`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', deletedRef: ref });
  });

  app.post('/api/admin/applications/bulk-delete', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawRefs = Array.isArray((req.body as { refs?: unknown } | undefined)?.refs)
      ? ((req.body as { refs: unknown[] }).refs)
      : [];
    const uniqueRefs = Array.from(
      new Set(
        rawRefs
          .filter((r): r is string => typeof r === 'string')
          .map((r) => normalizeRef(r))
          .filter(Boolean)
      )
    ).slice(0, 500);

    if (uniqueRefs.length === 0) {
      res.status(400).json({ status: 'error', message: 'মুছে ফেলার জন্য অন্তত একটি আবেদন নির্বাচন করুন।' });
      return;
    }

    const refSet = new Set(uniqueRefs);
    const records = readJsonStore(APPS_FILE, getSeedApplications);
    const deletedRefs: string[] = [];
    const remaining = records.filter((r) => {
      const upper = r.ref.toUpperCase();
      if (refSet.has(upper)) {
        deletedRefs.push(r.ref);
        return false;
      }
      return true;
    });

    if (deletedRefs.length === 0) {
      res.status(404).json({ status: 'error', message: 'নির্বাচিত কোনো আবেদন পাওয়া যায়নি।' });
      return;
    }

    writeJsonStore(APPS_FILE, remaining);
    cleanupDeletedRefsFromStudentProfiles(new Set(deletedRefs.map((r) => r.toUpperCase())));
    appendActivityLog(
      'ভর্তি আবেদন',
      'বাল্ক আবেদন ডিলিট',
      `${deletedRefs.length}টি আবেদন (${deletedRefs.slice(0, 5).join(', ')}${deletedRefs.length > 5 ? '...' : ''}) স্থায়ীভাবে মুছে ফেলা হয়েছে।`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );

    res.json({
      status: 'success',
      deletedCount: deletedRefs.length,
      deletedRefs,
    });
  });

  // ---------------- ADMIN STUDENT ACCOUNTS / USERS ----------------
  app.get('/api/admin/student-users', requireAdminAuth, (req, res) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const jobApps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);

    const appByRef = new Map<string, ApplicationRecord>();
    const appsByMobile = new Map<string, ApplicationRecord[]>();
    for (const a of apps) {
      appByRef.set(a.ref.toUpperCase(), a);
      const mob = normalizePhone(a.mobile);
      if (mob) {
        const list = appsByMobile.get(mob) || [];
        list.push(a);
        appsByMobile.set(mob, list);
      }
    }

    const jobAppsCountByMobile = new Map<string, number>();
    for (const ja of jobApps) {
      const mob = normalizePhone(ja.mobile);
      if (mob) {
        jobAppsCountByMobile.set(mob, (jobAppsCountByMobile.get(mob) || 0) + 1);
      }
    }

    const paidByRef = new Map<string, number>();
    for (const pay of payments) {
      if (pay.status === 'পরিশোধিত' && pay.applicantRef) {
        const key = pay.applicantRef.toUpperCase();
        paidByRef.set(key, Math.max(paidByRef.get(key) || 0, Number(pay.amount) || 0));
      }
    }

    let linkedWithApps = 0;
    let totalLinkedApps = 0;
    let withDocuments = 0;
    let jobReadyCount = 0;

    const allUsers = store.map((entry) => {
      const p = entry.profile;
      const normMob = normalizePhone(p.mobile);
      const linkedMap = new Map<string, ApplicationRecord>();
      for (const ref of entry.submittedRefs || []) {
        const found = appByRef.get(String(ref || '').toUpperCase());
        if (found) linkedMap.set(found.ref.toUpperCase(), found);
      }
      if (p.linkedRoll) {
        const found = appByRef.get(p.linkedRoll.toUpperCase());
        if (found) linkedMap.set(found.ref.toUpperCase(), found);
      }
      if (normMob) {
        for (const found of appsByMobile.get(normMob) || []) {
          linkedMap.set(found.ref.toUpperCase(), found);
        }
      }

      const linkedApps = Array.from(linkedMap.values());
      const linkedAppsSummary = linkedApps.map((a) => ({
        ref: a.ref,
        courseName: a.courseName,
        batch: a.batch,
        shift: a.shift,
        appStatus: a.appStatus,
        traineeStatus: a.traineeStatus,
        paymentStatus: a.paymentStatus || (paidByRef.has(a.ref.toUpperCase()) ? 'পরিশোধিত' : undefined),
        paymentAmount: a.paymentAmount || paidByRef.get(a.ref.toUpperCase()) || undefined,
        submittedAt: a.timestamp,
      }));

      const totalPaidAmount = linkedApps.reduce((sum, a) => {
        const key = a.ref.toUpperCase();
        if (paidByRef.has(key)) return sum + (paidByRef.get(key) || 0);
        if (a.paymentStatus === 'পরিশোধিত') return sum + (Number(a.paymentAmount) || 0);
        return sum;
      }, 0);

      const docsCount = Array.isArray(p.documents) ? p.documents.length : 0;
      const hasNidDoc = Boolean(p.nidDocData);
      const hasCertDoc = Boolean(p.certDocData);
      const hasAnyDoc = hasNidDoc || hasCertDoc || docsCount > 0;

      if (linkedAppsSummary.length > 0) linkedWithApps += 1;
      totalLinkedApps += linkedAppsSummary.length;
      if (hasAnyDoc) withDocuments += 1;
      if (p.jobReady) jobReadyCount += 1;

      return {
        id: p.id,
        mobile: p.mobile,
        nameBn: p.nameBn,
        nameEn: p.nameEn,
        email: p.email || undefined,
        nid: p.nid || '',
        dob: p.dob || '',
        gender: p.gender || undefined,
        maritalStatus: p.maritalStatus || undefined,
        religion: p.religion || undefined,
        profession: p.profession || undefined,
        fatherNameBn: p.fatherNameBn || '',
        motherNameBn: p.motherNameBn || '',
        guardianMobile: p.guardianMobile || '',
        division: p.division || undefined,
        district: p.district || '',
        upazila: p.upazila || '',
        postOffice: p.postOffice || undefined,
        area: p.area || undefined,
        education: p.education || '',
        institution: p.institution || undefined,
        linkedRoll: p.linkedRoll || undefined,
        jobReady: Boolean(p.jobReady),
        hasPhoto: Boolean(p.photoData),
        photoData: p.photoData && p.photoData.length <= 200000 ? p.photoData : undefined,
        hasNidDoc,
        nidDocName: p.nidDocName || undefined,
        hasCertDoc,
        certDocName: p.certDocName || undefined,
        documentsCount: docsCount,
        submittedRefs: Array.from(new Set(entry.submittedRefs || [])),
        applications: linkedAppsSummary,
        applicationsCount: linkedAppsSummary.length,
        jobAppsCount: normMob ? jobAppsCountByMobile.get(normMob) || 0 : 0,
        totalPaidAmount,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

    const filteredUsers = query
      ? allUsers.filter((u) => {
          const hay = [
            u.nameBn,
            u.nameEn,
            u.mobile,
            u.email || '',
            u.nid,
            u.district,
            u.upazila,
            u.linkedRoll || '',
            ...u.submittedRefs,
            ...u.applications.map((a) => `${a.ref} ${a.courseName || ''}`),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(query);
        })
      : allUsers;

    res.json({
      status: 'success',
      users: filteredUsers,
      total: allUsers.length,
      stats: {
        totalAccounts: allUsers.length,
        linkedWithApps,
        totalLinkedApps,
        withDocuments,
        jobReadyCount,
      },
    });
  });

  app.get('/api/admin/student-users/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ status: 'error', message: 'সঠিক স্টুডেন্ট অ্যাকাউন্ট আইডি দিন।' });
      return;
    }
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const entry = store.find((s) => s.profile.id === id);
    if (!entry) {
      res.status(404).json({ status: 'error', message: 'স্টুডেন্ট অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }

    const p = entry.profile;
    const normMob = normalizePhone(p.mobile);
    const refSet = new Set(
      [...(entry.submittedRefs || []), p.linkedRoll || '']
        .map((r) => String(r || '').toUpperCase())
        .filter(Boolean)
    );

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const linkedApps = apps.filter(
      (a) =>
        refSet.has(a.ref.toUpperCase()) ||
        (normMob && normalizePhone(a.mobile) === normMob)
    );
    const linkedRefSet = new Set(linkedApps.map((a) => a.ref.toUpperCase()));

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments)
      .map(normalizePaymentRecord)
      .filter((pay) => linkedRefSet.has(pay.applicantRef.toUpperCase()));

    const jobApps = readJsonStore(JOB_APPS_FILE, getSeedJobApps)
      .filter((ja) => normMob && normalizePhone(ja.mobile) === normMob)
      .map((ja) => ({
        id: ja.id,
        jobTitle: ja.jobTitle,
        company: ja.company,
        trade: ja.trade,
        status: ja.status,
        appliedAt: ja.appliedAt,
      }));

    // Return sanitized profile without entry.auth credentials
    res.json({
      status: 'success',
      data: {
        profile: p,
        submittedRefs: Array.from(new Set(entry.submittedRefs || [])),
        applications: linkedApps,
        payments,
        jobApplications: jobApps,
      },
    });
  });

  app.delete('/api/admin/student-users/:id', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ status: 'error', message: 'সঠিক স্টুডেন্ট অ্যাকাউন্ট আইডি দিন।' });
      return;
    }
    const deleteApplications =
      String(req.query.deleteApplications || '').toLowerCase() === 'true' ||
      Boolean((req.body as { deleteApplications?: boolean } | undefined)?.deleteApplications);

    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const target = store.find((s) => s.profile.id === id);
    if (!target) {
      res.status(404).json({ status: 'error', message: 'স্টুডেন্ট অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }

    writeJsonStore(
      STUDENT_PROFILES_FILE,
      store.filter((s) => s.profile.id !== id)
    );

    let deletedAppsCount = 0;
    if (deleteApplications) {
      const normMob = normalizePhone(target.profile.mobile);
      const refSet = new Set(
        [...(target.submittedRefs || []), target.profile.linkedRoll || '']
          .map((r) => String(r || '').toUpperCase())
          .filter(Boolean)
      );
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const remainingApps = apps.filter((a) => {
        const shouldRemove =
          refSet.has(a.ref.toUpperCase()) ||
          (normMob && normalizePhone(a.mobile) === normMob);
        if (shouldRemove) {
          deletedAppsCount += 1;
          return false;
        }
        return true;
      });
      if (deletedAppsCount > 0) {
        writeJsonStore(APPS_FILE, remainingApps);
      }
    }

    appendActivityLog(
      'স্টুডেন্ট অ্যাকাউন্ট',
      'ইউজার অ্যাকাউন্ট মুছে ফেলা',
      `${target.profile.nameBn || target.profile.nameEn} (${target.profile.mobile}) এর অ্যাকাউন্ট মুছে ফেলা হয়েছে${deletedAppsCount > 0 ? ` এবং ${deletedAppsCount}টি সংযুক্ত আবেদনসহ` : ''}।`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );

    res.json({
      status: 'success',
      deletedProfileId: id,
      deletedAppsCount,
    });
  });

  app.post('/api/admin/courses', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<CourseItem>;
    if (!body.titleBn || !body.codePrefix) {
      res.status(400).json({ status: 'error', message: 'কোর্সের নাম ও কোড প্রিফিক্স দিন।' });
      return;
    }
    const settings = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const normalizedShifts = normalizeShiftsListServer(body.shifts);
    const parsedAdmissionFee = parseOptionalBatchFee(body.admissionFee);
    const item: CourseItem = {
      id: `course-${Date.now()}`,
      codePrefix: String(body.codePrefix).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'TTC',
      titleBn: String(body.titleBn).trim(),
      titleEn: String(body.titleEn || body.titleBn).trim(),
      session: String(body.session || settings.sessionLabel || 'জানুয়ারি–মার্চ ২০২৭').trim(),
      duration: String(body.duration || '৩ মাস').trim(),
      seats: parseOptionalSeats(body.seats) ?? 30,
      minAge: Number(normalizeServerDigits(body.minAge)) || 18,
      maxAge: Number(normalizeServerDigits(body.maxAge)) || 45,
      shifts:
        normalizedShifts.length > 0
          ? normalizedShifts
          : ['সকাল শিফট (৯টা থেকে ১টা)', 'বিকাল শিফট (২টা থেকে ৬টা)'],
      active: typeof body.active === 'boolean' ? body.active : true,
      imageUrl: String(body.imageUrl || '').trim() || undefined,
      description: String(body.description || '').trim(),
      examDate: String(body.examDate || 'To Be Announced').trim(),
      examVenue: String(body.examVenue || 'Academic Building, Fenchuganj TTC.').trim(),
      admissionFee: parsedAdmissionFee ?? 0,
      category: String(body.category || '').trim() || undefined,
      eligibility: String(body.eligibility || '').trim() || undefined,
      syllabus: String(body.syllabus || '').trim() || undefined,
      schedule: String(body.schedule || '').trim() || undefined,
    };
    courses.push(item);
    writeJsonStore(COURSES_FILE, courses);
    res.json({ status: 'success', course: item });
  });

  app.post('/api/admin/courses/bulk', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as Array<Record<string, unknown>>) : [];
    const duplicateMode: 'skip' | 'update' =
      req.body?.duplicateMode === 'update' ? 'update' : 'skip';
    if (rawItems.length === 0) {
      res.status(400).json({ status: 'error', message: 'বাল্ক তৈরির জন্য কমপক্ষে ১টি কোর্সের তথ্য দিন।' });
      return;
    }
    const settings = { ...DEFAULT_SITE_SETTINGS, ...readJsonStore(SETTINGS_FILE, getSeedSettings) };
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const created: CourseItem[] = [];
    const updated: CourseItem[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    const indexByPrefix = new Map<string, number>();
    courses.forEach((c, i) => indexByPrefix.set(c.codePrefix.toUpperCase(), i));

    const pickField = (raw: Record<string, unknown>, keys: string[]): unknown => {
      for (const k of keys) {
        if (raw[k] !== undefined && raw[k] !== null && raw[k] !== '') {
          return raw[k];
        }
      }
      return undefined;
    };

    rawItems.slice(0, 200).forEach((raw, idx) => {
      const rowNum = idx + 1;
      const titleBnRaw = pickField(raw, ['titleBn', 'title_bn', 'nameBn', 'name_bn', 'title', 'name']);
      const titleBn = String(titleBnRaw || '').trim();
      const prefixRaw = pickField(raw, ['codePrefix', 'code_prefix', 'code', 'prefix']);
      const rawPrefix = String(prefixRaw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      if (!titleBn) {
        skipped.push({ row: rowNum, reason: 'কোর্সের বাংলা নাম খালি।' });
        return;
      }
      if (!rawPrefix) {
        skipped.push({ row: rowNum, reason: `"${titleBn}": ইংরেজি কোড প্রিফিক্স (যেমন PLB) দিন।` });
        return;
      }

      const existingIdx = indexByPrefix.get(rawPrefix);
      if (existingIdx !== undefined && duplicateMode === 'skip') {
        skipped.push({ row: rowNum, reason: `"${titleBn}": কোড প্রিফিক্স "${rawPrefix}" আগে থেকেই আছে।` });
        return;
      }

      const rawShiftsVal = raw.shifts;
      const rawShifts = Array.isArray(rawShiftsVal)
        ? rawShiftsVal
        : typeof rawShiftsVal === 'string' && rawShiftsVal.trim()
          ? rawShiftsVal.split(/[|;,]/g)
          : [];
      const normalizedShifts = normalizeShiftsListServer(rawShifts);
      const rawFeeVal = pickField(raw, ['admissionFee', 'admission_fee', 'fee', 'applicationFee']);
      const parsedAdmissionFee = rawFeeVal !== undefined ? parseOptionalBatchFee(rawFeeVal) : undefined;
      const hasExplicitZeroFee =
        raw.admissionFee === 0 ||
        raw.admissionFee === '0' ||
        raw.fee === 0 ||
        raw.fee === '0' ||
        raw.admission_fee === 0 ||
        raw.admission_fee === '0';
      const activeVal = raw.active;
      const activeRaw = activeVal !== undefined ? String(activeVal).trim().toLowerCase() : undefined;
      const isActive =
        activeRaw === undefined
          ? undefined
          : !['false', '0', 'no', 'না', 'বন্ধ'].includes(activeRaw);
      const titleEnRaw = pickField(raw, ['titleEn', 'title_en', 'nameEn', 'name_en']);
      const sessionRaw = pickField(raw, ['session', 'sessionLabel']);
      const durationRaw = pickField(raw, ['duration']);
      const seatsRaw = pickField(raw, ['seats', 'seatCount']);
      const minAgeRaw = pickField(raw, ['minAge', 'min_age']);
      const maxAgeRaw = pickField(raw, ['maxAge', 'max_age']);
      const imageUrlRaw = pickField(raw, ['imageUrl', 'image_url']);
      const descriptionRaw = pickField(raw, ['description', 'desc']);
      const examDateRaw = pickField(raw, ['examDate', 'exam_date']);
      const examVenueRaw = pickField(raw, ['examVenue', 'exam_venue']);
      const categoryRaw = pickField(raw, ['category']);
      const eligibilityRaw = pickField(raw, ['eligibility']);
      const syllabusRaw = pickField(raw, ['syllabus']);
      const scheduleRaw = pickField(raw, ['schedule']);

      if (existingIdx !== undefined && duplicateMode === 'update') {
        const existing = courses[existingIdx];
        const nextCourse: CourseItem = {
          ...existing,
          titleBn,
          titleEn: titleEnRaw !== undefined ? String(titleEnRaw).trim() : existing.titleEn,
          session: sessionRaw !== undefined ? String(sessionRaw).trim() : existing.session,
          duration: durationRaw !== undefined ? String(durationRaw).trim() : existing.duration,
          seats: seatsRaw !== undefined ? parseOptionalSeats(seatsRaw) ?? existing.seats : existing.seats,
          minAge: minAgeRaw !== undefined ? Number(normalizeServerDigits(minAgeRaw)) || existing.minAge : existing.minAge,
          maxAge: maxAgeRaw !== undefined ? Number(normalizeServerDigits(maxAgeRaw)) || existing.maxAge : existing.maxAge,
          shifts: normalizedShifts.length > 0 ? normalizedShifts : existing.shifts,
          active: isActive !== undefined ? isActive : existing.active,
          imageUrl: imageUrlRaw !== undefined ? String(imageUrlRaw).trim() || undefined : existing.imageUrl,
          description: descriptionRaw !== undefined ? String(descriptionRaw).trim() : existing.description,
          examDate: examDateRaw !== undefined ? String(examDateRaw).trim() : existing.examDate,
          examVenue: examVenueRaw !== undefined ? String(examVenueRaw).trim() : existing.examVenue,
          admissionFee: hasExplicitZeroFee
            ? 0
            : parsedAdmissionFee !== undefined
              ? parsedAdmissionFee
              : existing.admissionFee,
          category: categoryRaw !== undefined ? String(categoryRaw).trim() || undefined : existing.category,
          eligibility: eligibilityRaw !== undefined ? String(eligibilityRaw).trim() || undefined : existing.eligibility,
          syllabus: syllabusRaw !== undefined ? String(syllabusRaw).trim() || undefined : existing.syllabus,
          schedule: scheduleRaw !== undefined ? String(scheduleRaw).trim() || undefined : existing.schedule,
        };
        courses[existingIdx] = nextCourse;
        updated.push(nextCourse);
        return;
      }

      const item: CourseItem = {
        id: `course-${Date.now()}-${idx}`,
        codePrefix: rawPrefix,
        titleBn,
        titleEn: String(titleEnRaw || titleBn).trim(),
        session: String(sessionRaw || settings.sessionLabel || 'জানুয়ারি–মার্চ ২০২৭').trim(),
        duration: String(durationRaw || '৩ মাস').trim(),
        seats: parseOptionalSeats(seatsRaw) ?? 30,
        minAge: Number(normalizeServerDigits(minAgeRaw)) || 18,
        maxAge: Number(normalizeServerDigits(maxAgeRaw)) || 45,
        shifts:
          normalizedShifts.length > 0
            ? normalizedShifts
            : ['সকাল শিফট (৯টা থেকে ১টা)', 'বিকাল শিফট (২টা থেকে ৬টা)'],
        active: isActive !== undefined ? isActive : true,
        imageUrl: imageUrlRaw !== undefined ? String(imageUrlRaw).trim() || undefined : undefined,
        description: String(descriptionRaw || '').trim(),
        examDate: String(examDateRaw || 'To Be Announced').trim(),
        examVenue: String(examVenueRaw || 'Academic Building, Fenchuganj TTC.').trim(),
        admissionFee: hasExplicitZeroFee ? 0 : parsedAdmissionFee ?? 0,
        category: categoryRaw !== undefined ? String(categoryRaw).trim() || undefined : undefined,
        eligibility: eligibilityRaw !== undefined ? String(eligibilityRaw).trim() || undefined : undefined,
        syllabus: syllabusRaw !== undefined ? String(syllabusRaw).trim() || undefined : undefined,
        schedule: scheduleRaw !== undefined ? String(scheduleRaw).trim() || undefined : undefined,
      };
      indexByPrefix.set(rawPrefix, courses.length);
      courses.push(item);
      created.push(item);
    });

    if (created.length === 0 && updated.length === 0) {
      res.status(400).json({
        status: 'error',
        message: skipped[0]?.reason || 'কোনো বৈধ কোর্স পাওয়া যায়নি।',
        skipped,
      });
      return;
    }

    writeJsonStore(COURSES_FILE, courses);
    appendActivityLog(
      'কোর্স / ট্রেড',
      'বাল্ক কোর্স ইম্পোর্ট সম্পন্ন',
      `নতুন ${created.length}টি, আপডেট ${updated.length}টি, বাদ ${skipped.length}টি`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({
      status: 'success',
      createdCount: created.length,
      updatedCount: updated.length,
      created,
      updated,
      skipped,
    });
  });

  app.patch('/api/admin/courses/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'কোর্স পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<CourseItem>;
    const parsedAdmissionFee = parseOptionalBatchFee(body.admissionFee);
    const parsedCourseSeats = parseOptionalSeats(body.seats);
    const hasShiftsUpdate = Array.isArray(body.shifts);
    const normalizedShifts = hasShiftsUpdate ? normalizeShiftsListServer(body.shifts) : undefined;
    courses[idx] = {
      ...courses[idx],
      codePrefix:
        body.codePrefix !== undefined
          ? String(body.codePrefix).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) ||
            courses[idx].codePrefix
          : courses[idx].codePrefix,
      titleBn: body.titleBn !== undefined ? String(body.titleBn).trim() : courses[idx].titleBn,
      titleEn: body.titleEn !== undefined ? String(body.titleEn).trim() : courses[idx].titleEn,
      duration: body.duration !== undefined ? String(body.duration).trim() : courses[idx].duration,
      seats: parsedCourseSeats !== undefined ? parsedCourseSeats : courses[idx].seats,
      minAge: body.minAge !== undefined ? Number(normalizeServerDigits(body.minAge)) || courses[idx].minAge : courses[idx].minAge,
      maxAge: body.maxAge !== undefined ? Number(normalizeServerDigits(body.maxAge)) || courses[idx].maxAge : courses[idx].maxAge,
      session: body.session !== undefined ? String(body.session).trim() : courses[idx].session,
      description:
        body.description !== undefined ? String(body.description).trim() : courses[idx].description,
      imageUrl: body.imageUrl !== undefined ? String(body.imageUrl).trim() || undefined : courses[idx].imageUrl,
      examDate: body.examDate !== undefined ? String(body.examDate).trim() : courses[idx].examDate,
      examVenue:
        body.examVenue !== undefined ? String(body.examVenue).trim() : courses[idx].examVenue,
      admissionFee:
        parsedAdmissionFee !== undefined ? parsedAdmissionFee : courses[idx].admissionFee,
      shifts:
        normalizedShifts && normalizedShifts.length > 0 ? normalizedShifts : courses[idx].shifts,
      active: typeof body.active === 'boolean' ? body.active : courses[idx].active,
      category: body.category !== undefined ? String(body.category).trim() || undefined : courses[idx].category,
      eligibility: body.eligibility !== undefined ? String(body.eligibility).trim() || undefined : courses[idx].eligibility,
      syllabus: body.syllabus !== undefined ? String(body.syllabus).trim() || undefined : courses[idx].syllabus,
      schedule: body.schedule !== undefined ? String(body.schedule).trim() || undefined : courses[idx].schedule,
    };
    writeJsonStore(COURSES_FILE, courses);
    res.json({ status: 'success', course: courses[idx] });
  });

  app.delete('/api/admin/courses/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    writeJsonStore(COURSES_FILE, courses.filter((c) => c.id !== id));
    res.json({ status: 'success' });
  });

  app.post('/api/admin/notices', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const body = req.body as {
      text?: string;
      important?: boolean;
      emergency?: boolean;
      targetType?: NoticeTargetType;
      targetValue?: string;
      attachmentName?: string;
      attachmentData?: string;
    };
    const text = String(body.text || '').trim();
    if (!text) {
      res.status(400).json({ status: 'error', message: 'নোটিশের বিবরণ লিখুন।' });
      return;
    }
    const allowedTargets: NoticeTargetType[] = ['all', 'course', 'batch', 'student'];
    const targetType: NoticeTargetType =
      body.targetType && allowedTargets.includes(body.targetType) ? body.targetType : 'all';
    const notices = readJsonStore(NOTICES_FILE, getSeedNotices);
    const item: NoticeItem = {
      id: `n-${Date.now()}`,
      text,
      createdAt: formatNow(),
      important: Boolean(body.important || body.emergency),
      emergency: Boolean(body.emergency),
      targetType,
      targetValue: targetType !== 'all' ? String(body.targetValue || '').trim() : undefined,
      attachmentName: body.attachmentName ? String(body.attachmentName).trim().slice(0, 120) : undefined,
      attachmentData: body.attachmentData ? String(body.attachmentData).slice(0, 2_500_000) : undefined,
    };
    notices.unshift(item);
    writeJsonStore(NOTICES_FILE, notices);
    appendActivityLog(
      'নোটিশ',
      item.emergency ? 'জরুরি নোটিশ প্রকাশ' : 'নতুন নোটিশ প্রকাশ',
      `${text.slice(0, 80)} (টার্গেট: ${targetType})`,
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({ status: 'success', notice: item });
  });

  app.post('/api/admin/notices/bulk', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as Array<Record<string, unknown>>) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ status: 'error', message: 'বাল্ক প্রকাশের জন্য কমপক্ষে ১টি নোটিশ দিন।' });
      return;
    }
    const allowedTargets: NoticeTargetType[] = ['all', 'course', 'batch', 'student'];
    const notices = readJsonStore(NOTICES_FILE, getSeedNotices);
    const created: NoticeItem[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];

    const toBool = (v: unknown) =>
      v === true || ['true', '1', 'yes', 'হ্যাঁ', 'হ্যা'].includes(String(v ?? '').trim().toLowerCase());

    rawItems.slice(0, 200).forEach((raw, idx) => {
      const text = String(raw.text || '').trim();
      if (!text) {
        skipped.push({ row: idx + 1, reason: 'নোটিশের বিবরণ খালি।' });
        return;
      }
      const targetRaw = String(raw.targetType || 'all').trim().toLowerCase() as NoticeTargetType;
      const targetType: NoticeTargetType = allowedTargets.includes(targetRaw) ? targetRaw : 'all';
      const emergency = toBool(raw.emergency);
      const important = toBool(raw.important) || emergency;
      created.push({
        id: `n-${Date.now()}-${idx}`,
        text,
        createdAt: formatNow(),
        important,
        emergency,
        targetType,
        targetValue: targetType !== 'all' ? String(raw.targetValue || '').trim() || undefined : undefined,
      });
    });

    if (created.length === 0) {
      res.status(400).json({
        status: 'error',
        message: skipped[0]?.reason || 'কোনো বৈধ নোটিশ পাওয়া যায়নি।',
        skipped,
      });
      return;
    }

    notices.unshift(...created.reverse());
    writeJsonStore(NOTICES_FILE, notices);
    appendActivityLog(
      'নোটিশ',
      'বাল্ক নোটিশ প্রকাশ সম্পন্ন',
      `মোট ${created.length}টি নোটিশ প্রকাশ, ${skipped.length}টি বাদ`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', createdCount: created.length, created, skipped });
  });

  app.delete('/api/admin/notices/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const notices = readJsonStore(NOTICES_FILE, getSeedNotices);
    writeJsonStore(NOTICES_FILE, notices.filter((n) => n.id !== id));
    res.json({ status: 'success' });
  });

  app.post('/api/admin/jobs', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<JobPosting>;
    if (!body.title || !body.company || !body.location) {
      res.status(400).json({ status: 'error', message: 'পদের নাম, প্রতিষ্ঠান ও স্থান উল্লেখ করুন।' });
      return;
    }
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const safePdfUrl = sanitizeCircularPdfUrl(body.circularPdfUrl);
    const item: JobPosting = {
      id: `job-${Date.now()}`,
      title: String(body.title).trim(),
      company: String(body.company).trim(),
      location: String(body.location).trim(),
      category: String(body.category || 'অন্যান্য').trim(),
      jobType: String(body.jobType || 'ফুল-টাইম').trim(),
      salary: String(body.salary || 'আলোচনা সাপেক্ষে').trim(),
      vacancies: Number(body.vacancies) || 1,
      deadline: String(body.deadline || '২০২৭-০২-২৮').trim(),
      requiredCourse: String(body.requiredCourse || 'যেকোনো কারিগরি ট্রেড').trim(),
      qualification: body.qualification ? String(body.qualification).trim().slice(0, 400) : undefined,
      memoNo: body.memoNo ? String(body.memoNo).trim().slice(0, 100) : undefined,
      circularId: body.circularId ? String(body.circularId).trim().slice(0, 80) : undefined,
      circularPdfUrl: safePdfUrl,
      applicationMode: body.applicationMode || 'অনলাইন পোর্টাল',
      description: String(body.description || '').trim(),
      active: typeof body.active === 'boolean' ? body.active : true,
      createdAt: formatNow(),
    };
    jobs.unshift(item);
    writeJsonStore(JOBS_FILE, jobs);
    res.json({ status: 'success', job: item });
  });

  app.patch('/api/admin/jobs/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const idx = jobs.findIndex((j) => j.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'বিজ্ঞপ্তি পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<JobPosting>;
    jobs[idx] = {
      ...jobs[idx],
      title: body.title !== undefined ? String(body.title).trim() : jobs[idx].title,
      company: body.company !== undefined ? String(body.company).trim() : jobs[idx].company,
      location: body.location !== undefined ? String(body.location).trim() : jobs[idx].location,
      category: body.category !== undefined ? String(body.category).trim() : jobs[idx].category,
      jobType: body.jobType !== undefined ? String(body.jobType).trim() : jobs[idx].jobType,
      salary: body.salary !== undefined ? String(body.salary).trim() : jobs[idx].salary,
      vacancies: body.vacancies !== undefined ? Number(body.vacancies) : jobs[idx].vacancies,
      deadline: body.deadline !== undefined ? String(body.deadline).trim() : jobs[idx].deadline,
      requiredCourse:
        body.requiredCourse !== undefined
          ? String(body.requiredCourse).trim()
          : jobs[idx].requiredCourse,
      qualification:
        body.qualification !== undefined
          ? String(body.qualification).trim().slice(0, 400)
          : jobs[idx].qualification,
      memoNo:
        body.memoNo !== undefined ? String(body.memoNo).trim().slice(0, 100) : jobs[idx].memoNo,
      circularPdfUrl:
        body.circularPdfUrl !== undefined
          ? sanitizeCircularPdfUrl(body.circularPdfUrl)
          : jobs[idx].circularPdfUrl,
      applicationMode:
        body.applicationMode !== undefined ? body.applicationMode : jobs[idx].applicationMode,
      description:
        body.description !== undefined ? String(body.description).trim() : jobs[idx].description,
      active: typeof body.active === 'boolean' ? body.active : jobs[idx].active,
    };
    writeJsonStore(JOBS_FILE, jobs);
    res.json({ status: 'success', job: jobs[idx] });
  });

  app.delete('/api/admin/jobs/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    writeJsonStore(JOBS_FILE, jobs.filter((j) => j.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN OFFICIAL JOB CIRCULARS ----------------
  app.post('/api/admin/job-circulars', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<JobCircularRecord> & { autoPublishJobs?: boolean };
    const title = String(body.title || '').trim();
    const memoNo = String(body.memoNo || '').trim();
    const issuingOffice = String(body.issuingOffice || '').trim();
    if (!title || !memoNo || !issuingOffice) {
      res.status(400).json({
        status: 'error',
        message: 'বিজ্ঞপ্তির শিরোনাম, স্মারক নম্বর এবং প্রকাশক কার্যালয়ের নাম আবশ্যক।',
      });
      return;
    }

    const circularId = `circ-${Date.now()}`;
    const rawPositions = Array.isArray(body.positions) ? body.positions : [];
    const positions: JobCircularPosition[] = rawPositions
      .filter((p) => p && (p.postTitle || p.tradeName))
      .map((p, idx) => ({
        id: String(p.id || `pos-${idx + 1}`).trim(),
        slNo: String(p.slNo || String(idx + 1)).trim(),
        postTitle: String(p.postTitle || '').trim(),
        tradeName: String(p.tradeName || '').trim(),
        vacancies: Math.max(1, Number(p.vacancies) || 1),
        qualificationLines: Array.isArray(p.qualificationLines)
          ? p.qualificationLines.map((l) => String(l).trim()).filter(Boolean)
          : [],
        honorariumOrSalary: p.honorariumOrSalary ? String(p.honorariumOrSalary).trim() : undefined,
        category: p.category ? String(p.category).trim() : 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
        jobType: p.jobType ? String(p.jobType).trim() : 'চুক্তিভিত্তিক',
        linkedJobId: `job-${circularId}-${idx + 1}`,
      }));

    const circular: JobCircularRecord = {
      id: circularId,
      memoNo,
      publishDateBn: String(body.publishDateBn || formatNow()).trim(),
      publishDateBangla: body.publishDateBangla ? String(body.publishDateBangla).trim() : undefined,
      deadline: String(body.deadline || '2027-02-28').trim(),
      deadlineBn: body.deadlineBn ? String(body.deadlineBn).trim() : undefined,
      title,
      issuingAuthority: String(
        body.issuingAuthority || 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET)'
      ).trim(),
      issuingOffice,
      officeAddress: String(body.officeAddress || 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬').trim(),
      officePhone: body.officePhone ? String(body.officePhone).trim() : undefined,
      officeWebsite: body.officeWebsite ? String(body.officeWebsite).trim() : undefined,
      officeEmail: body.officeEmail ? String(body.officeEmail).trim() : undefined,
      policyReference: body.policyReference ? String(body.policyReference).trim() : undefined,
      introText: String(body.introText || '').trim(),
      sloganLine1: body.sloganLine1 ? String(body.sloganLine1).trim() : 'একটাই লক্ষ্য',
      sloganLine2: body.sloganLine2 ? String(body.sloganLine2).trim() : 'হতে হবে দক্ষ',
      positions,
      terms: Array.isArray(body.terms)
        ? body.terms.map((t) => String(t).trim()).filter(Boolean)
        : [],
      signatoryName: String(body.signatoryName || 'অধ্যক্ষ').trim(),
      signatoryDesignation: String(body.signatoryDesignation || 'অধ্যক্ষ').trim(),
      signatoryInstitute: body.signatoryInstitute ? String(body.signatoryInstitute).trim() : issuingOffice,
      signatoryDateLabel: body.signatoryDateLabel ? String(body.signatoryDateLabel).trim() : undefined,
      signatoryMobile: body.signatoryMobile ? String(body.signatoryMobile).trim() : undefined,
      signatoryEmail: body.signatoryEmail ? String(body.signatoryEmail).trim() : undefined,
      pdfUrl: sanitizeCircularPdfUrl(body.pdfUrl),
      pdfFileName: body.pdfFileName ? String(body.pdfFileName).trim().slice(0, 120) : undefined,
      active: typeof body.active === 'boolean' ? body.active : true,
      createdAt: formatNow(),
    };

    const circulars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars);
    circulars.unshift(circular);
    writeJsonStore(JOB_CIRCULARS_FILE, circulars);

    let syncedJobsCount = 0;
    if (body.autoPublishJobs !== false && circular.positions.length > 0) {
      const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
      const newJobs = circular.positions.map((pos) => buildJobFromCircularPosition(circular, pos));
      writeJsonStore(JOBS_FILE, [...newJobs, ...jobs]);
      syncedJobsCount = newJobs.length;
    }

    res.json({ status: 'success', circular, syncedJobsCount });
  });

  app.patch('/api/admin/job-circulars/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const circulars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars);
    const idx = circulars.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'নিয়োগ বিজ্ঞপ্তি পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<JobCircularRecord>;
    const prev = circulars[idx];
    const updated: JobCircularRecord = {
      ...prev,
      memoNo: body.memoNo !== undefined ? String(body.memoNo).trim() : prev.memoNo,
      publishDateBn:
        body.publishDateBn !== undefined ? String(body.publishDateBn).trim() : prev.publishDateBn,
      publishDateBangla:
        body.publishDateBangla !== undefined
          ? String(body.publishDateBangla).trim()
          : prev.publishDateBangla,
      deadline: body.deadline !== undefined ? String(body.deadline).trim() : prev.deadline,
      deadlineBn: body.deadlineBn !== undefined ? String(body.deadlineBn).trim() : prev.deadlineBn,
      title: body.title !== undefined ? String(body.title).trim() : prev.title,
      issuingAuthority:
        body.issuingAuthority !== undefined
          ? String(body.issuingAuthority).trim()
          : prev.issuingAuthority,
      issuingOffice:
        body.issuingOffice !== undefined ? String(body.issuingOffice).trim() : prev.issuingOffice,
      officeAddress:
        body.officeAddress !== undefined ? String(body.officeAddress).trim() : prev.officeAddress,
      officePhone: body.officePhone !== undefined ? String(body.officePhone).trim() : prev.officePhone,
      officeWebsite:
        body.officeWebsite !== undefined ? String(body.officeWebsite).trim() : prev.officeWebsite,
      officeEmail: body.officeEmail !== undefined ? String(body.officeEmail).trim() : prev.officeEmail,
      policyReference:
        body.policyReference !== undefined
          ? String(body.policyReference).trim()
          : prev.policyReference,
      introText: body.introText !== undefined ? String(body.introText).trim() : prev.introText,
      positions: Array.isArray(body.positions) ? body.positions : prev.positions,
      terms: Array.isArray(body.terms) ? body.terms : prev.terms,
      signatoryName:
        body.signatoryName !== undefined ? String(body.signatoryName).trim() : prev.signatoryName,
      signatoryDesignation:
        body.signatoryDesignation !== undefined
          ? String(body.signatoryDesignation).trim()
          : prev.signatoryDesignation,
      signatoryInstitute:
        body.signatoryInstitute !== undefined
          ? String(body.signatoryInstitute).trim()
          : prev.signatoryInstitute,
      signatoryDateLabel:
        body.signatoryDateLabel !== undefined
          ? String(body.signatoryDateLabel).trim()
          : prev.signatoryDateLabel,
      signatoryMobile:
        body.signatoryMobile !== undefined
          ? String(body.signatoryMobile).trim()
          : prev.signatoryMobile,
      signatoryEmail:
        body.signatoryEmail !== undefined ? String(body.signatoryEmail).trim() : prev.signatoryEmail,
      pdfUrl: body.pdfUrl !== undefined ? sanitizeCircularPdfUrl(body.pdfUrl) : prev.pdfUrl,
      pdfFileName:
        body.pdfFileName !== undefined ? String(body.pdfFileName).trim() : prev.pdfFileName,
      active: typeof body.active === 'boolean' ? body.active : prev.active,
      updatedAt: formatNow(),
    };
    circulars[idx] = updated;
    writeJsonStore(JOB_CIRCULARS_FILE, circulars);

    // Keep linked jobs active state in sync when toggling active
    if (typeof body.active === 'boolean') {
      const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
      let changed = false;
      const syncedJobs = jobs.map((j) => {
        if (j.circularId === id) {
          changed = true;
          return { ...j, active: body.active! };
        }
        return j;
      });
      if (changed) writeJsonStore(JOBS_FILE, syncedJobs);
    }

    res.json({ status: 'success', circular: updated });
  });

  app.post('/api/admin/job-circulars/:id/sync-jobs', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const circulars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars);
    const circIdx = circulars.findIndex((c) => c.id === id);
    if (circIdx === -1) {
      res.status(404).json({ status: 'error', message: 'নিয়োগ বিজ্ঞপ্তি পাওয়া যায়নি।' });
      return;
    }
    const circular = circulars[circIdx];
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const existingById = new Map(jobs.map((j) => [j.id, j]));
    let addedCount = 0;
    let updatedCount = 0;

    const updatedPositions = circular.positions.map((pos) => {
      const targetJobId = pos.linkedJobId || `job-${circular.id}-${pos.id}`;
      const built = buildJobFromCircularPosition(circular, pos, targetJobId);
      if (existingById.has(targetJobId)) {
        existingById.set(targetJobId, built);
        updatedCount++;
      } else {
        existingById.set(targetJobId, built);
        addedCount++;
      }
      return { ...pos, linkedJobId: targetJobId };
    });

    circulars[circIdx] = { ...circular, positions: updatedPositions, updatedAt: formatNow() };
    writeJsonStore(JOB_CIRCULARS_FILE, circulars);

    // Put newly added jobs first, keep ordering for existing
    const existingOrderIds = new Set(jobs.map((j) => j.id));
    const newlyAdded = updatedPositions
      .map((p) => existingById.get(p.linkedJobId!))
      .filter((j): j is JobPosting => Boolean(j && !existingOrderIds.has(j.id)));
    const refreshedExisting = jobs.map((j) => existingById.get(j.id) || j);
    writeJsonStore(JOBS_FILE, [...newlyAdded, ...refreshedExisting]);

    res.json({ status: 'success', addedCount, updatedCount, circular: circulars[circIdx] });
  });

  app.delete('/api/admin/job-circulars/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const removeJobs = req.query.removeJobs === '1';
    const circulars = readJsonStore(JOB_CIRCULARS_FILE, getSeedJobCirculars);
    writeJsonStore(JOB_CIRCULARS_FILE, circulars.filter((c) => c.id !== id));
    if (removeJobs) {
      const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
      writeJsonStore(JOBS_FILE, jobs.filter((j) => j.circularId !== id));
    }
    res.json({ status: 'success' });
  });

  app.patch('/api/admin/job-applications/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const body = req.body as {
      status?: JobApplication['status'];
      interviewDate?: string;
      interviewTime?: string;
      interviewVenue?: string;
      adminRemarks?: string;
    };
    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদন পাওয়া যায়নি।' });
      return;
    }
    apps[idx] = {
      ...apps[idx],
      status: body.status !== undefined ? body.status : apps[idx].status,
      interviewDate:
        body.interviewDate !== undefined ? String(body.interviewDate).trim().slice(0, 40) : apps[idx].interviewDate,
      interviewTime:
        body.interviewTime !== undefined ? String(body.interviewTime).trim().slice(0, 40) : apps[idx].interviewTime,
      interviewVenue:
        body.interviewVenue !== undefined ? String(body.interviewVenue).trim().slice(0, 160) : apps[idx].interviewVenue,
      adminRemarks:
        body.adminRemarks !== undefined ? String(body.adminRemarks).trim().slice(0, 400) : apps[idx].adminRemarks,
      updatedAt: formatNow(),
    };
    writeJsonStore(JOB_APPS_FILE, apps);
    res.json({ status: 'success', application: apps[idx] });
  });

  app.post('/api/admin/job-applications/bulk-status', requireAdminAuth, (req, res) => {
    const body = req.body as {
      ids?: string[];
      status?: JobApplication['status'];
      interviewDate?: string;
      interviewTime?: string;
      interviewVenue?: string;
    };
    if (!Array.isArray(body.ids) || body.ids.length === 0 || !body.status) {
      res.status(400).json({ status: 'error', message: 'আবেদন এবং অবস্থা নির্বাচন করুন।' });
      return;
    }
    const idSet = new Set(body.ids.map(String));
    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    const now = formatNow();
    const updated = apps.map((a) =>
      idSet.has(a.id)
        ? {
            ...a,
            status: body.status!,
            interviewDate: body.interviewDate !== undefined ? String(body.interviewDate).trim() : a.interviewDate,
            interviewTime: body.interviewTime !== undefined ? String(body.interviewTime).trim() : a.interviewTime,
            interviewVenue: body.interviewVenue !== undefined ? String(body.interviewVenue).trim() : a.interviewVenue,
            updatedAt: now,
          }
        : a
    );
    writeJsonStore(JOB_APPS_FILE, updated);
    res.json({ status: 'success', count: idSet.size });
  });

  app.delete('/api/admin/job-applications/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const apps = readJsonStore(JOB_APPS_FILE, getSeedJobApps);
    writeJsonStore(JOB_APPS_FILE, apps.filter((a) => a.id !== id));
    res.json({ status: 'success' });
  });

  app.post('/api/admin/employer-requests/:id/approve', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const requests = readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests);
    const idx = requests.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'অনুরোধটি পাওয়া যায়নি।' });
      return;
    }
    const reqItem = requests[idx];
    const jobs = readJsonStore(JOBS_FILE, getSeedJobs);
    const newJob: JobPosting = {
      id: `job-${Date.now()}`,
      title: reqItem.title,
      company: reqItem.company,
      location: reqItem.location,
      category: reqItem.category,
      jobType: reqItem.jobType,
      salary: reqItem.salary,
      vacancies: reqItem.vacancies,
      deadline: reqItem.deadline,
      requiredCourse: reqItem.requiredCourse,
      description: reqItem.description,
      active: true,
      createdAt: formatNow(),
    };
    jobs.unshift(newJob);
    writeJsonStore(JOBS_FILE, jobs);
    writeJsonStore(EMPLOYER_REQ_FILE, requests.filter((r) => r.id !== id));
    res.json({ status: 'success', job: newJob });
  });

  app.delete('/api/admin/employer-requests/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const requests = readJsonStore(EMPLOYER_REQ_FILE, getSeedEmployerRequests);
    writeJsonStore(EMPLOYER_REQ_FILE, requests.filter((r) => r.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN CERTIFICATES ----------------
  app.post('/api/admin/certificates', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<CertificateRecord> & { markTraineeGraduated?: boolean };
    const traineeRef = normalizeRef(String(body.traineeRef || ''));
    if (!traineeRef || !body.traineeNameBn) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর রোল ও নাম আবশ্যক।' });
      return;
    }

    const certs = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    const year = new Date().getFullYear();
    let maxSeq = 0;
    for (const c of certs) {
      const m = /^TTC-RMU-\d{4}-(\d+)$/i.exec(c.certNo || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    const generatedCertNo = `TTC-RMU-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
    const certNo = String(body.certNo || generatedCertNo).trim().toUpperCase();

    if (certs.some((c) => c.certNo.toUpperCase() === certNo)) {
      res.status(400).json({ status: 'error', message: 'এই সনদ নম্বরটি ইতিমধ্যে ব্যবহৃত হয়েছে।' });
      return;
    }

    const item: CertificateRecord = {
      id: `cert-${Date.now()}`,
      certNo,
      traineeRef,
      traineeNameBn: String(body.traineeNameBn).trim(),
      traineeNameEn: String(body.traineeNameEn || body.traineeNameBn).trim().toUpperCase(),
      fatherNameBn: String(body.fatherNameBn || '').trim(),
      courseName: String(body.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স').trim(),
      batchTitle: String(body.batchTitle || 'জানুয়ারি–মার্চ ২০২৭').trim(),
      level: String(body.level || 'NTVQF Level-1').trim(),
      issueDate: String(body.issueDate || getTodayDateISO()).trim(),
      grade: String(body.grade || 'Competent (A+)').trim(),
      status: (body.status as CertificateStatus) || 'সক্রিয়',
      remarks: String(body.remarks || '').trim(),
      createdAt: formatNow(),
    };

    certs.unshift(item);
    writeJsonStore(CERTIFICATES_FILE, certs);

    if (body.markTraineeGraduated !== false) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const nextApps = apps.map((a) =>
        a.ref.toUpperCase() === traineeRef && a.traineeStatus !== 'চাকরিতে নিযুক্ত'
          ? { ...a, traineeStatus: 'উত্তীর্ণ ও সনদপ্রাপ্ত' }
          : a
      );
      writeJsonStore(APPS_FILE, nextApps);
    }

    res.json({ status: 'success', certificate: item });
  });

  app.patch('/api/admin/certificates/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const certs = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    const idx = certs.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'সনদপত্র পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<CertificateRecord>;
    certs[idx] = {
      ...certs[idx],
      grade: body.grade !== undefined ? String(body.grade).trim() : certs[idx].grade,
      level: body.level !== undefined ? String(body.level).trim() : certs[idx].level,
      batchTitle:
        body.batchTitle !== undefined ? String(body.batchTitle).trim() : certs[idx].batchTitle,
      issueDate:
        body.issueDate !== undefined ? String(body.issueDate).trim() : certs[idx].issueDate,
      status: body.status !== undefined ? body.status : certs[idx].status,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : certs[idx].remarks,
    };
    writeJsonStore(CERTIFICATES_FILE, certs);
    res.json({ status: 'success', certificate: certs[idx] });
  });

  app.delete('/api/admin/certificates/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const certs = readJsonStore(CERTIFICATES_FILE, getSeedCertificates);
    writeJsonStore(CERTIFICATES_FILE, certs.filter((c) => c.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN FACULTY ----------------
  app.post('/api/admin/faculty', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<FacultyMember>;
    if (!body.nameBn || !body.designation || !body.department) {
      res.status(400).json({
        status: 'error',
        message: 'প্রশিক্ষকের নাম, পদবি ও বিভাগ/ট্রেড আবশ্যক।',
      });
      return;
    }
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const photoData = body.photoData ? sanitizeImageDataUrl(body.photoData) : undefined;
    const item: FacultyMember = {
      id: `fac-${Date.now()}`,
      nameBn: String(body.nameBn).trim(),
      nameEn: String(body.nameEn || body.nameBn).trim(),
      designation: String(body.designation).trim(),
      department: String(body.department).trim(),
      courseId: body.courseId ? String(body.courseId).trim() : undefined,
      qualification: String(body.qualification || '').trim(),
      phone: normalizePhone(body.phone),
      email: String(body.email || '').trim(),
      joiningDate: String(body.joiningDate || '').trim(),
      photoData,
      status: (body.status as FacultyStatus) || 'কর্মরত',
      bio: String(body.bio || '').trim(),
      showOnPublic: typeof body.showOnPublic === 'boolean' ? body.showOnPublic : true,
      createdAt: formatNow(),
    };
    faculty.push(item);
    writeJsonStore(FACULTY_FILE, faculty);
    res.json({ status: 'success', member: item });
  });

  app.post('/api/admin/faculty/bulk', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as Array<Record<string, unknown>>) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ status: 'error', message: 'বাল্ক যোগ করার জন্য কমপক্ষে ১ জনের তথ্য দিন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const created: FacultyMember[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    const allowedStatuses: FacultyStatus[] = ['কর্মরত', 'ছুটিতে', 'অবসরপ্রাপ্ত'];

    rawItems.slice(0, 200).forEach((raw, idx) => {
      const nameBn = String(raw.nameBn || '').trim();
      const designation = String(raw.designation || '').trim();
      const department = String(raw.department || '').trim();
      if (!nameBn || !designation || !department) {
        skipped.push({
          row: idx + 1,
          reason: `${nameBn || `সারি ${idx + 1}`}: নাম, পদবি ও বিভাগ/ট্রেড আবশ্যক।`,
        });
        return;
      }
      const matchedCourse = raw.courseId
        ? courses.find(
            (c) =>
              c.id === String(raw.courseId).trim() ||
              c.codePrefix.toLowerCase() === String(raw.courseId).trim().toLowerCase() ||
              c.titleBn.toLowerCase() === String(raw.courseId).trim().toLowerCase()
          )
        : undefined;
      const statusRaw = String(raw.status || 'কর্মরত').trim();
      const statusCandidate = (statusRaw === 'বদলি/অবসর' ? 'অবসরপ্রাপ্ত' : statusRaw) as FacultyStatus;
      const safeStatus = allowedStatuses.includes(statusCandidate) ? statusCandidate : 'কর্মরত';
      created.push({
        id: `fac-${Date.now()}-${idx}`,
        nameBn,
        nameEn: String(raw.nameEn || nameBn).trim(),
        designation,
        department,
        courseId: matchedCourse?.id || (raw.courseId ? String(raw.courseId).trim() : undefined),
        qualification: String(raw.qualification || '').trim(),
        phone: normalizePhone(raw.phone ? String(raw.phone) : undefined),
        email: String(raw.email || '').trim(),
        joiningDate: String(raw.joiningDate || '').trim(),
        status: safeStatus,
        bio: String(raw.bio || '').trim(),
        showOnPublic: true,
        createdAt: formatNow(),
      });
    });

    if (created.length === 0) {
      res.status(400).json({
        status: 'error',
        message: skipped[0]?.reason || 'কোনো বৈধ প্রশিক্ষক/স্টাফ তথ্য পাওয়া যায়নি।',
        skipped,
      });
      return;
    }

    faculty.push(...created);
    writeJsonStore(FACULTY_FILE, faculty);
    appendActivityLog(
      'প্রশিক্ষক ও স্টাফ',
      'বাল্ক প্রশিক্ষক এন্ট্রি সম্পন্ন',
      `মোট ${created.length} জন যুক্ত, ${skipped.length} বাদ`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', createdCount: created.length, created, skipped });
  });

  app.patch('/api/admin/faculty/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const idx = faculty.findIndex((f) => f.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'প্রশিক্ষক তথ্য পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<FacultyMember>;
    let nextPhoto = faculty[idx].photoData;
    if (body.photoData !== undefined) {
      nextPhoto =
        String(body.photoData).trim() === ''
          ? undefined
          : (sanitizeImageDataUrl(body.photoData) ?? faculty[idx].photoData);
    }

    faculty[idx] = {
      ...faculty[idx],
      nameBn: body.nameBn !== undefined ? String(body.nameBn).trim() : faculty[idx].nameBn,
      nameEn: body.nameEn !== undefined ? String(body.nameEn).trim() : faculty[idx].nameEn,
      designation:
        body.designation !== undefined ? String(body.designation).trim() : faculty[idx].designation,
      department:
        body.department !== undefined ? String(body.department).trim() : faculty[idx].department,
      courseId: body.courseId !== undefined ? String(body.courseId).trim() || undefined : faculty[idx].courseId,
      qualification:
        body.qualification !== undefined
          ? String(body.qualification).trim()
          : faculty[idx].qualification,
      phone: body.phone !== undefined ? normalizePhone(body.phone) : faculty[idx].phone,
      email: body.email !== undefined ? String(body.email).trim() : faculty[idx].email,
      joiningDate:
        body.joiningDate !== undefined ? String(body.joiningDate).trim() : faculty[idx].joiningDate,
      photoData: nextPhoto,
      status: body.status !== undefined ? body.status : faculty[idx].status,
      bio: body.bio !== undefined ? String(body.bio).trim() : faculty[idx].bio,
      showOnPublic:
        typeof body.showOnPublic === 'boolean' ? body.showOnPublic : faculty[idx].showOnPublic,
    };
    writeJsonStore(FACULTY_FILE, faculty);
    res.json({ status: 'success', member: faculty[idx] });
  });

  app.post('/api/admin/faculty/:id/login-account', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const facultyId = String(req.params.id || '').trim();
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    const fIdx = faculty.findIndex((f) => f.id === facultyId);
    if (fIdx === -1) {
      res.status(404).json({ status: 'error', message: 'প্রশিক্ষক তথ্য পাওয়া যায়নি।' });
      return;
    }
    const member = faculty[fIdx];
    const b = (req.body || {}) as {
      username?: string;
      password?: string;
      assignedCourseIds?: string[];
      active?: boolean;
    };
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const validCourseIds = new Set(courses.map((c) => c.id));
    const nextCourseIds = Array.isArray(b.assignedCourseIds)
      ? Array.from(new Set(b.assignedCourseIds.map((c) => String(c).trim()).filter((id) => validCourseIds.has(id))))
      : normalizeAssignedCourseIds(member.courseId, member.assignedCourseIds).filter((id) => validCourseIds.has(id));

    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const existingIdx = accounts.findIndex((a) => a.facultyId === facultyId);

    if (existingIdx >= 0) {
      const current = accounts[existingIdx];
      let nextSalt = current.salt;
      let nextHash = current.hash;
      const newPass = String(b.password || '').trim();
      if (newPass) {
        if (newPass.length < 6) {
          res.status(400).json({ status: 'error', message: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
          return;
        }
        const hashed = hashPassword(newPass);
        nextSalt = hashed.salt;
        nextHash = hashed.hash;
      }
      const requestedUser = String(b.username || '').trim().toLowerCase().slice(0, 50);
      const nextUsername = requestedUser || current.username;
      if (
        nextUsername !== current.username &&
        accounts.some((a, i) => i !== existingIdx && a.username.toLowerCase() === nextUsername)
      ) {
        res.status(409).json({ status: 'error', message: 'এই ইউজারনেমটি অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।' });
        return;
      }
      accounts[existingIdx] = {
        ...current,
        username: nextUsername,
        displayName: member.nameBn,
        active: typeof b.active === 'boolean' ? b.active : current.active,
        assignedCourseIds: nextCourseIds,
        salt: nextSalt,
        hash: nextHash,
      };
      writeJsonStore(STAFF_ACCOUNTS_FILE, accounts);
    } else {
      const username = String(b.username || '').trim().toLowerCase().slice(0, 50);
      const password = String(b.password || '').trim();
      if (!username || password.length < 6) {
        res.status(400).json({
          status: 'error',
          message: 'নতুন লগইন তৈরির জন্য ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
        });
        return;
      }
      if (username === 'admin' || accounts.some((a) => a.username.toLowerCase() === username)) {
        res.status(409).json({ status: 'error', message: 'এই ইউজারনেমটি ইতিমধ্যেই ব্যবহৃত হচ্ছে।' });
        return;
      }
      const { salt, hash } = hashPassword(password);
      accounts.unshift({
        id: `usr-${Date.now()}`,
        username,
        displayName: member.nameBn,
        role: 'trainer',
        active: typeof b.active === 'boolean' ? b.active : true,
        facultyId,
        assignedCourseIds: nextCourseIds,
        salt,
        hash,
        createdAt: new Date().toISOString(),
      });
      writeJsonStore(STAFF_ACCOUNTS_FILE, accounts);
    }

    faculty[fIdx] = {
      ...member,
      courseId: nextCourseIds[0] || undefined,
      assignedCourseIds: nextCourseIds,
      updatedAt: formatNow(),
    };
    writeJsonStore(FACULTY_FILE, faculty);

    appendActivityLog(
      'অ্যাক্সেস কন্ট্রোল',
      'প্রশিক্ষক লগইন ও কোর্স অ্যাক্সেস সেটআপ',
      `${member.nameBn} — কোর্স সংখ্যা: ${nextCourseIds.length}`,
      req.adminSession?.username,
      req.adminSession?.role
    );
    const saved = accounts.find((a) => a.facultyId === facultyId)!;
    res.json({
      status: 'success',
      member: {
        ...faculty[fIdx],
        hasLoginAccount: true,
        loginUsername: saved.username,
        loginActive: saved.active,
      },
    });
  });

  app.delete('/api/admin/faculty/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    writeJsonStore(FACULTY_FILE, faculty.filter((f) => f.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN TICKETS ----------------
  app.post('/api/admin/tickets', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<SupportTicket>;
    if (!body.applicantName || !body.subject || !body.message) {
      res.status(400).json({ status: 'error', message: 'নাম, বিষয় এবং বিবরণ লিখুন।' });
      return;
    }
    const tickets = readJsonStore(TICKETS_FILE, getSeedTickets);
    let maxNum = 100;
    for (const t of tickets) {
      const m = /^TKT-(\d+)$/i.exec(t.ticketNo || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    const now = formatNow();
    const item: SupportTicket = {
      id: `tkt-${Date.now()}`,
      ticketNo: `TKT-${maxNum + 1}`,
      applicantName: String(body.applicantName).trim(),
      mobile: normalizePhone(body.mobile),
      refNo: body.refNo ? normalizeRef(String(body.refNo)) : undefined,
      category: String(body.category || 'অন্যান্য').trim(),
      subject: String(body.subject).trim(),
      message: String(body.message).trim(),
      priority: (body.priority as TicketPriority) || 'সাধারণ',
      status: (body.status as TicketStatus) || 'খোলা',
      adminReply: body.adminReply ? String(body.adminReply).trim() : undefined,
      assignedTo: body.assignedTo ? String(body.assignedTo).trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };
    tickets.unshift(item);
    writeJsonStore(TICKETS_FILE, tickets);
    res.json({ status: 'success', ticket: item });
  });

  app.patch('/api/admin/tickets/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const tickets = readJsonStore(TICKETS_FILE, getSeedTickets);
    const idx = tickets.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'টিকেটটি পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<SupportTicket>;
    tickets[idx] = {
      ...tickets[idx],
      status: body.status !== undefined ? body.status : tickets[idx].status,
      priority: body.priority !== undefined ? body.priority : tickets[idx].priority,
      adminReply: body.adminReply !== undefined ? String(body.adminReply).trim() : tickets[idx].adminReply,
      assignedTo: body.assignedTo !== undefined ? String(body.assignedTo).trim() : tickets[idx].assignedTo,
      updatedAt: formatNow(),
    };
    writeJsonStore(TICKETS_FILE, tickets);
    res.json({ status: 'success', ticket: tickets[idx] });
  });

  app.delete('/api/admin/tickets/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const tickets = readJsonStore(TICKETS_FILE, getSeedTickets);
    writeJsonStore(TICKETS_FILE, tickets.filter((t) => t.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN PRESET Q&A (SUPPORT DESK) ----------------
  app.get('/api/admin/support-presets', requireAdminAuth, (_req, res) => {
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa)
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
    res.json({ status: 'success', items });
  });

  app.post('/api/admin/support-presets', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<SupportPresetQa>;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    if (!question || !answer) {
      res.status(400).json({ status: 'error', message: 'প্রশ্ন এবং উত্তর উভয়ই লিখুন।' });
      return;
    }
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa);
    const maxOrder = items.reduce((max, item) => Math.max(max, Number(item.order) || 0), 0);
    const now = formatNow();
    const safeLinkPath = sanitizePresetLinkPath(body.linkPath);
    const linkLabel =
      safeLinkPath && typeof body.linkLabel === 'string' && body.linkLabel.trim()
        ? body.linkLabel.trim().slice(0, 60)
        : undefined;
    const newItem: SupportPresetQa = {
      id: `pqa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: question.slice(0, 260),
      answer: answer.slice(0, 3000),
      category: typeof body.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 60) : 'সাধারণ',
      linkLabel,
      linkPath: safeLinkPath,
      order: typeof body.order === 'number' && Number.isFinite(body.order) ? body.order : maxOrder + 1,
      active: body.active !== undefined ? Boolean(body.active) : true,
      createdAt: now,
      updatedAt: now,
    };
    items.push(newItem);
    writeJsonStore(SUPPORT_PRESET_QA_FILE, items);
    res.json({ status: 'success', item: newItem });
  });

  app.post('/api/admin/support-presets/reorder', requireAdminAuth, (req, res) => {
    const body = req.body as { orderedIds?: unknown };
    if (!Array.isArray(body?.orderedIds)) {
      res.status(400).json({ status: 'error', message: 'সঠিক ক্রম তালিকা পাওয়া যায়নি।' });
      return;
    }
    const orderedIds = body.orderedIds.map((id) => String(id));
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa);
    const updated = items
      .map((item) => ({
        ...item,
        order: orderMap.has(item.id) ? orderMap.get(item.id)! : item.order + orderedIds.length,
        updatedAt: formatNow(),
      }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
    writeJsonStore(SUPPORT_PRESET_QA_FILE, updated);
    res.json({ status: 'success', items: updated });
  });

  app.patch('/api/admin/support-presets/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa);
    const idx = items.findIndex((item) => item.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'প্রশ্নোত্তরটি পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<SupportPresetQa>;
    const nextQuestion =
      body.question !== undefined ? String(body.question).trim().slice(0, 260) : items[idx].question;
    const nextAnswer =
      body.answer !== undefined ? String(body.answer).trim().slice(0, 3000) : items[idx].answer;
    if (!nextQuestion || !nextAnswer) {
      res.status(400).json({ status: 'error', message: 'প্রশ্ন এবং উত্তর খালি রাখা যাবে না।' });
      return;
    }
    const nextLinkPath =
      body.linkPath !== undefined ? sanitizePresetLinkPath(body.linkPath) : items[idx].linkPath;
    const nextLinkLabel =
      body.linkLabel !== undefined
        ? nextLinkPath && String(body.linkLabel).trim()
          ? String(body.linkLabel).trim().slice(0, 60)
          : undefined
        : nextLinkPath
          ? items[idx].linkLabel
          : undefined;
    items[idx] = {
      ...items[idx],
      question: nextQuestion,
      answer: nextAnswer,
      category:
        body.category !== undefined
          ? String(body.category).trim().slice(0, 60) || 'সাধারণ'
          : items[idx].category,
      linkPath: nextLinkPath,
      linkLabel: nextLinkLabel,
      order:
        body.order !== undefined && typeof body.order === 'number' && Number.isFinite(body.order)
          ? body.order
          : items[idx].order,
      active: body.active !== undefined ? Boolean(body.active) : items[idx].active,
      updatedAt: formatNow(),
    };
    writeJsonStore(SUPPORT_PRESET_QA_FILE, items);
    res.json({ status: 'success', item: items[idx] });
  });

  app.delete('/api/admin/support-presets/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const items = readJsonStore(SUPPORT_PRESET_QA_FILE, getSeedSupportPresetQa);
    writeJsonStore(SUPPORT_PRESET_QA_FILE, items.filter((item) => item.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN STUDENT MARKS & RESULTS ----------------
  app.post('/api/admin/marks', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const body = req.body as Partial<StudentMarkRecord>;
    const traineeRef = normalizeRef(String(body.traineeRef || ''));
    if (!traineeRef) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর রোল নম্বর দিন।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const matchedApp = apps.find((a) => a.ref.toUpperCase() === traineeRef);
    if (req.adminSession?.role === 'trainer') {
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const scope = resolveTrainerCourseScope(req.adminSession, courses, faculty, batches);
      if (
        scope.isScoped &&
        !doesRecordMatchTrainerScope(
          {
            courseId: matchedApp?.courseId || body.courseId,
            courseName: matchedApp?.courseName || body.courseName,
            batchId: matchedApp?.batchId || body.batchId,
          },
          scope.allowedCourseIds,
          scope.allowedCourseTitles,
          scope.allowedBatchIds
        )
      ) {
        res.status(403).json({
          status: 'error',
          message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের নম্বর এন্ট্রি করতে পারবেন।',
        });
        return;
      }
    }
    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    const outcome = computeMarkOutcome(
      Number(body.writtenMarks ?? 0),
      Number(body.practicalMarks ?? 0),
      Number(body.vivaMarks ?? 0),
      Number(body.attendanceMarks ?? 0)
    );

    const existingIdx = marks.findIndex((m) => m.traineeRef.toUpperCase() === traineeRef);
    const existing = existingIdx >= 0 ? marks[existingIdx] : null;
    const item: StudentMarkRecord = {
      id: existing?.id || `mrk-${Date.now()}`,
      traineeRef,
      traineeNameBn:
        String(body.traineeNameBn || matchedApp?.nameBn || existing?.traineeNameBn || '').trim(),
      traineeNameEn:
        String(body.traineeNameEn || matchedApp?.nameEn || existing?.traineeNameEn || '')
          .trim()
          .toUpperCase(),
      fatherNameBn:
        String(body.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || '').trim(),
      courseId: body.courseId || matchedApp?.courseId || existing?.courseId,
      courseName:
        String(
          body.courseName ||
            matchedApp?.courseName ||
            existing?.courseName ||
            'ড্রাইভিং উইথ অটোমেকানিক্স'
        ).trim(),
      batchId: body.batchId || matchedApp?.batchId || existing?.batchId,
      batchTitle:
        String(
          body.batchTitle || matchedApp?.batch || existing?.batchTitle || 'জানুয়ারি–মার্চ ২০২৭'
        ).trim(),
      shift: String(body.shift || matchedApp?.shift || existing?.shift || '').trim(),
      ...outcome,
      published:
        typeof body.published === 'boolean' ? body.published : existing?.published ?? false,
      remarks:
        body.remarks !== undefined ? String(body.remarks).trim() : existing?.remarks || '',
      updatedAt: formatNow(),
    };

    if (!item.traineeNameBn) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর নাম আবশ্যক।' });
      return;
    }

    if (existingIdx >= 0) {
      marks[existingIdx] = item;
    } else {
      marks.unshift(item);
    }
    writeJsonStore(MARKS_FILE, marks);
    if (item.published && !existing?.published && matchedApp?.mobile) {
      sendStudentSystemMail({
        mobile: matchedApp.mobile,
        nameBn: item.traineeNameBn,
        ref: item.traineeRef,
        subject: `কোর্স ফলাফল প্রকাশিত হয়েছে (রোল: ${item.traineeRef})`,
        body: [
          `প্রিয় ${item.traineeNameBn},`,
          '',
          `"${item.courseName}" (${item.batchTitle}) কোর্সের আপনার চূড়ান্ত ফলাফল প্রকাশিত হয়েছে।`,
          `মোট নম্বর: ${item.totalMarks} | গ্রেড: ${item.grade} | ফলাফল: ${item.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'}`,
        ].join('\n'),
        label: 'পরীক্ষা ও ফলাফল',
      });
    }
    res.json({ status: 'success', mark: item });
  });

  app.post('/api/admin/marks/bulk', requireAdminAuth, (req, res) => {
    const body = req.body as { entries?: Array<Partial<StudentMarkRecord>> };
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (entries.length === 0) {
      res.status(400).json({ status: 'error', message: 'সংরক্ষণের জন্য কোনো নম্বর পাওয়া যায়নি।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    let savedCount = 0;

    for (const entry of entries) {
      const traineeRef = normalizeRef(String(entry.traineeRef || ''));
      if (!traineeRef) continue;
      const matchedApp = apps.find((a) => a.ref.toUpperCase() === traineeRef);
      const existingIdx = marks.findIndex((m) => m.traineeRef.toUpperCase() === traineeRef);
      const existing = existingIdx >= 0 ? marks[existingIdx] : null;
      const nameBn = String(
        entry.traineeNameBn || matchedApp?.nameBn || existing?.traineeNameBn || ''
      ).trim();
      if (!nameBn) continue;

      const outcome = computeMarkOutcome(
        Number(entry.writtenMarks ?? 0),
        Number(entry.practicalMarks ?? 0),
        Number(entry.vivaMarks ?? 0),
        Number(entry.attendanceMarks ?? 0)
      );

      const item: StudentMarkRecord = {
        id: existing?.id || `mrk-${Date.now()}-${savedCount}`,
        traineeRef,
        traineeNameBn: nameBn,
        traineeNameEn: String(
          entry.traineeNameEn || matchedApp?.nameEn || existing?.traineeNameEn || nameBn
        )
          .trim()
          .toUpperCase(),
        fatherNameBn: String(
          entry.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || ''
        ).trim(),
        courseId: entry.courseId || matchedApp?.courseId || existing?.courseId,
        courseName: String(
          entry.courseName ||
            matchedApp?.courseName ||
            existing?.courseName ||
            'ড্রাইভিং উইথ অটোমেকানিক্স'
        ).trim(),
        batchId: entry.batchId || matchedApp?.batchId || existing?.batchId,
        batchTitle: String(
          entry.batchTitle || matchedApp?.batch || existing?.batchTitle || 'জানুয়ারি–মার্চ ২০২৭'
        ).trim(),
        shift: String(entry.shift || matchedApp?.shift || existing?.shift || '').trim(),
        ...outcome,
        published:
          typeof entry.published === 'boolean' ? entry.published : existing?.published ?? false,
        remarks:
          entry.remarks !== undefined ? String(entry.remarks).trim() : existing?.remarks || '',
        updatedAt: formatNow(),
      };

      if (existingIdx >= 0) {
        marks[existingIdx] = item;
      } else {
        marks.unshift(item);
      }
      savedCount++;
    }

    writeJsonStore(MARKS_FILE, marks);
    res.json({ status: 'success', savedCount, marks });
  });

  app.patch('/api/admin/marks/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    const idx = marks.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'নম্বরের রেকর্ডটি পাওয়া যায়নি।' });
      return;
    }
    const body = req.body as Partial<StudentMarkRecord>;
    const current = marks[idx];
    const outcome = computeMarkOutcome(
      body.writtenMarks !== undefined ? body.writtenMarks : current.writtenMarks,
      body.practicalMarks !== undefined ? body.practicalMarks : current.practicalMarks,
      body.vivaMarks !== undefined ? body.vivaMarks : current.vivaMarks,
      body.attendanceMarks !== undefined ? body.attendanceMarks : current.attendanceMarks
    );

    marks[idx] = {
      ...current,
      ...outcome,
      published: typeof body.published === 'boolean' ? body.published : current.published,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : current.remarks,
      updatedAt: formatNow(),
    };
    writeJsonStore(MARKS_FILE, marks);
    res.json({ status: 'success', mark: marks[idx] });
  });

  app.delete('/api/admin/marks/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const marks = readJsonStore(MARKS_FILE, getSeedMarks);
    writeJsonStore(MARKS_FILE, marks.filter((m) => m.id !== id));
    res.json({ status: 'success' });
  });

  // ---------------- ADMIN ADMISSION EXAM RESULTS & MERIT SHEET ----------------
  app.get('/api/admin/admission-results', requireAdminAuth, (_req, res) => {
    const results = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    res.json({ status: 'success', admissionResults: results });
  });

  app.post('/api/admin/admission-results', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const body = req.body as Partial<AdmissionExamResultRecord> & { syncAppStatus?: boolean };
    const applicantRef = normalizeRef(String(body.applicantRef || ''));
    if (!applicantRef) {
      res.status(400).json({ status: 'error', message: 'আবেদনকারীর রোল নম্বর দিন।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const matchedIdx = apps.findIndex((a) => a.ref.toUpperCase() === applicantRef);
    const matchedApp = matchedIdx >= 0 ? apps[matchedIdx] : null;
    if (req.adminSession?.role === 'trainer') {
      const courses = readJsonStore(COURSES_FILE, getSeedCourses);
      const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
      const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
      const scope = resolveTrainerCourseScope(req.adminSession, courses, faculty, batches);
      if (
        scope.isScoped &&
        !doesRecordMatchTrainerScope(
          {
            courseId: matchedApp?.courseId || body.courseId,
            courseName: matchedApp?.courseName || body.courseName,
            batchId: matchedApp?.batchId || body.batchId,
          },
          scope.allowedCourseIds,
          scope.allowedCourseTitles,
          scope.allowedBatchIds
        )
      ) {
        res.status(403).json({
          status: 'error',
          message: 'শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের ভর্তি ফলাফল এন্ট্রি করতে পারবেন।',
        });
        return;
      }
    }
    const list = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);

    const outcome = computeAdmissionOutcome(
      Number(body.writtenScore ?? 0),
      Number(body.practicalVivaScore ?? 0),
      body.resultStatus
    );

    const existingIdx = list.findIndex((r) => r.applicantRef.toUpperCase() === applicantRef);
    const existing = existingIdx >= 0 ? list[existingIdx] : null;
    const nameBn = String(
      body.applicantNameBn || matchedApp?.nameBn || existing?.applicantNameBn || ''
    ).trim();
    if (!nameBn) {
      res.status(400).json({ status: 'error', message: 'আবেদনকারীর নাম আবশ্যক।' });
      return;
    }

    const item: AdmissionExamResultRecord = {
      id: existing?.id || `admres-${Date.now()}`,
      applicantRef,
      applicantNameBn: nameBn,
      applicantNameEn: String(
        body.applicantNameEn || matchedApp?.nameEn || existing?.applicantNameEn || nameBn
      )
        .trim()
        .toUpperCase(),
      fatherNameBn: String(
        body.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || ''
      ).trim(),
      courseId: body.courseId || matchedApp?.courseId || existing?.courseId,
      courseName: String(
        body.courseName ||
          matchedApp?.courseName ||
          existing?.courseName ||
          'ড্রাইভিং উইথ অটোমেকানিক্স'
      ).trim(),
      batchId: body.batchId || matchedApp?.batchId || existing?.batchId,
      batchTitle: String(
        body.batchTitle || matchedApp?.batch || existing?.batchTitle || 'জানুয়ারি–মার্চ ২০২৭'
      ).trim(),
      shift: String(body.shift || matchedApp?.shift || existing?.shift || '').trim(),
      ...outcome,
      published:
        typeof body.published === 'boolean' ? body.published : existing?.published ?? false,
      remarks:
        body.remarks !== undefined ? String(body.remarks).trim() : existing?.remarks || '',
      updatedAt: formatNow(),
    };

    if (existingIdx >= 0) {
      list[existingIdx] = item;
    } else {
      list.unshift(item);
    }

    const ranked = recomputeAdmissionMeritRanks(list);
    writeJsonStore(ADMISSION_RESULTS_FILE, ranked);

    if (body.syncAppStatus && matchedIdx >= 0) {
      apps[matchedIdx] = {
        ...apps[matchedIdx],
        appStatus:
          item.resultStatus === 'নির্বাচিত (Merit)'
            ? 'নির্বাচিত'
            : item.resultStatus === 'অপেক্ষমাণ (Waiting)'
              ? 'অপেক্ষমাণ'
              : 'বাতিল',
      };
      writeJsonStore(APPS_FILE, apps);
    }

    const saved = ranked.find((r) => r.id === item.id) || item;
    let autoSms: SmsNotificationRecord | null = null;
    const wasPublishedMerit = Boolean(
      existing && existing.published && existing.resultStatus === 'নির্বাচিত (Merit)'
    );
    if (
      saved.published &&
      saved.resultStatus === 'নির্বাচিত (Merit)' &&
      !wasPublishedMerit &&
      matchedApp
    ) {
      const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
      if (smsConfig.enabled && smsConfig.autoOnMeritPublished) {
        const msg = renderSmsTemplate(smsConfig.meritTemplate, {
          name: saved.applicantNameBn,
          ref: saved.applicantRef,
          course: saved.courseName,
          batch: saved.batchTitle,
          meritRank: saved.meritRank ?? 1,
        });
        autoSms = dispatchSimulatedSms({
          recipientRef: saved.applicantRef,
          recipientName: saved.applicantNameBn,
          mobile: matchedApp.mobile,
          eventType: 'merit_published',
          message: msg,
          autoTriggered: true,
        });
      }
      sendStudentSystemMail({
        mobile: matchedApp.mobile,
        nameBn: saved.applicantNameBn,
        ref: saved.applicantRef,
        subject: `ভর্তি পরীক্ষার ফলাফল প্রকাশিত: ${saved.resultStatus} (রোল: ${saved.applicantRef})`,
        body: [
          `অভিনন্দন ${saved.applicantNameBn}!`,
          '',
          `"${saved.courseName}" (${saved.batchTitle}) ভর্তি পরীক্ষার ফলাফল প্রকাশিত হয়েছে।`,
          `আপনার অবস্থান: ${saved.resultStatus}${saved.meritRank ? ` (মেধাক্রম #${saved.meritRank})` : ''}`,
          `রোল নম্বর: ${saved.applicantRef}`,
        ].join('\n'),
        label: 'পরীক্ষা ও ফলাফল',
      });
    }

    res.json({ status: 'success', result: saved, admissionResults: ranked, autoSms });
  });

  app.post('/api/admin/admission-results/bulk', requireAdminAuth, (req, res) => {
    const body = req.body as {
      entries?: Array<Partial<AdmissionExamResultRecord>>;
      syncAppStatus?: boolean;
    };
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (entries.length === 0) {
      res.status(400).json({ status: 'error', message: 'সংরক্ষণের জন্য কোনো তথ্য পাওয়া যায়নি।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const list = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    let savedCount = 0;
    let appsDirty = false;

    for (const entry of entries) {
      const applicantRef = normalizeRef(String(entry.applicantRef || ''));
      if (!applicantRef) continue;
      const matchedIdx = apps.findIndex((a) => a.ref.toUpperCase() === applicantRef);
      const matchedApp = matchedIdx >= 0 ? apps[matchedIdx] : null;
      const existingIdx = list.findIndex((r) => r.applicantRef.toUpperCase() === applicantRef);
      const existing = existingIdx >= 0 ? list[existingIdx] : null;
      const nameBn = String(
        entry.applicantNameBn || matchedApp?.nameBn || existing?.applicantNameBn || ''
      ).trim();
      if (!nameBn) continue;

      const outcome = computeAdmissionOutcome(
        Number(entry.writtenScore ?? 0),
        Number(entry.practicalVivaScore ?? 0),
        entry.resultStatus
      );

      const item: AdmissionExamResultRecord = {
        id: existing?.id || `admres-${Date.now()}-${savedCount}`,
        applicantRef,
        applicantNameBn: nameBn,
        applicantNameEn: String(
          entry.applicantNameEn || matchedApp?.nameEn || existing?.applicantNameEn || nameBn
        )
          .trim()
          .toUpperCase(),
        fatherNameBn: String(
          entry.fatherNameBn || matchedApp?.fnameBn || existing?.fatherNameBn || ''
        ).trim(),
        courseId: entry.courseId || matchedApp?.courseId || existing?.courseId,
        courseName: String(
          entry.courseName ||
            matchedApp?.courseName ||
            existing?.courseName ||
            'ড্রাইভিং উইথ অটোমেকানিক্স'
        ).trim(),
        batchId: entry.batchId || matchedApp?.batchId || existing?.batchId,
        batchTitle: String(
          entry.batchTitle || matchedApp?.batch || existing?.batchTitle || 'জানুয়ারি–মার্চ ২০২৭'
        ).trim(),
        shift: String(entry.shift || matchedApp?.shift || existing?.shift || '').trim(),
        ...outcome,
        published:
          typeof entry.published === 'boolean' ? entry.published : existing?.published ?? false,
        remarks:
          entry.remarks !== undefined ? String(entry.remarks).trim() : existing?.remarks || '',
        updatedAt: formatNow(),
      };

      if (existingIdx >= 0) {
        list[existingIdx] = item;
      } else {
        list.unshift(item);
      }

      if (body.syncAppStatus && matchedIdx >= 0) {
        apps[matchedIdx] = {
          ...apps[matchedIdx],
          appStatus:
            item.resultStatus === 'নির্বাচিত (Merit)'
              ? 'নির্বাচিত'
              : item.resultStatus === 'অপেক্ষমাণ (Waiting)'
                ? 'অপেক্ষমাণ'
                : 'বাতিল',
        };
        appsDirty = true;
      }
      savedCount++;
    }

    const ranked = recomputeAdmissionMeritRanks(list);
    writeJsonStore(ADMISSION_RESULTS_FILE, ranked);
    if (appsDirty) {
      writeJsonStore(APPS_FILE, apps);
    }

    let smsSentCount = 0;
    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    if (smsConfig.enabled && smsConfig.autoOnMeritPublished) {
      const existingLogs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
      const alreadyMeritSms = new Set(
        existingLogs
          .filter((l) => l.eventType === 'merit_published' && l.recipientRef)
          .map((l) => l.recipientRef!.toUpperCase())
      );
      for (const r of ranked) {
        if (
          r.published &&
          r.resultStatus === 'নির্বাচিত (Merit)' &&
          !alreadyMeritSms.has(r.applicantRef.toUpperCase())
        ) {
          const matchedApp = apps.find(
            (a) => a.ref.toUpperCase() === r.applicantRef.toUpperCase()
          );
          if (matchedApp) {
            const msg = renderSmsTemplate(smsConfig.meritTemplate, {
              name: r.applicantNameBn,
              ref: r.applicantRef,
              course: r.courseName,
              batch: r.batchTitle,
              meritRank: r.meritRank ?? 1,
            });
            const sent = dispatchSimulatedSms({
              recipientRef: r.applicantRef,
              recipientName: r.applicantNameBn,
              mobile: matchedApp.mobile,
              eventType: 'merit_published',
              message: msg,
              autoTriggered: true,
            });
            if (sent) {
              alreadyMeritSms.add(r.applicantRef.toUpperCase());
              smsSentCount++;
            }
          }
        }
      }
    }

    res.json({ status: 'success', savedCount, smsSentCount, admissionResults: ranked });
  });

  app.patch('/api/admin/admission-results/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const list = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'ভর্তি পরীক্ষার ফলাফল রেকর্ডটি পাওয়া যায়নি।' });
      return;
    }

    const body = req.body as Partial<AdmissionExamResultRecord> & { syncAppStatus?: boolean };
    const current = list[idx];
    const outcome = computeAdmissionOutcome(
      body.writtenScore !== undefined ? Number(body.writtenScore) : current.writtenScore,
      body.practicalVivaScore !== undefined
        ? Number(body.practicalVivaScore)
        : current.practicalVivaScore,
      body.resultStatus !== undefined ? body.resultStatus : undefined
    );

    const updatedItem: AdmissionExamResultRecord = {
      ...current,
      ...outcome,
      published: typeof body.published === 'boolean' ? body.published : current.published,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : current.remarks,
      updatedAt: formatNow(),
    };
    list[idx] = updatedItem;

    const ranked = recomputeAdmissionMeritRanks(list);
    writeJsonStore(ADMISSION_RESULTS_FILE, ranked);

    if (body.syncAppStatus) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const matchedIdx = apps.findIndex(
        (a) => a.ref.toUpperCase() === updatedItem.applicantRef.toUpperCase()
      );
      if (matchedIdx >= 0) {
        apps[matchedIdx] = {
          ...apps[matchedIdx],
          appStatus:
            updatedItem.resultStatus === 'নির্বাচিত (Merit)'
              ? 'নির্বাচিত'
              : updatedItem.resultStatus === 'অপেক্ষমাণ (Waiting)'
                ? 'অপেক্ষমাণ'
                : 'বাতিল',
        };
        writeJsonStore(APPS_FILE, apps);
      }
    }

    const saved = ranked.find((r) => r.id === id) || updatedItem;
    let autoSms: SmsNotificationRecord | null = null;
    const wasPublishedMerit = current.published && current.resultStatus === 'নির্বাচিত (Merit)';
    if (saved.published && saved.resultStatus === 'নির্বাচিত (Merit)' && !wasPublishedMerit) {
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const matchedApp = apps.find(
        (a) => a.ref.toUpperCase() === saved.applicantRef.toUpperCase()
      );
      const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
      if (matchedApp && smsConfig.enabled && smsConfig.autoOnMeritPublished) {
        const msg = renderSmsTemplate(smsConfig.meritTemplate, {
          name: saved.applicantNameBn,
          ref: saved.applicantRef,
          course: saved.courseName,
          batch: saved.batchTitle,
          meritRank: saved.meritRank ?? 1,
        });
        autoSms = dispatchSimulatedSms({
          recipientRef: saved.applicantRef,
          recipientName: saved.applicantNameBn,
          mobile: matchedApp.mobile,
          eventType: 'merit_published',
          message: msg,
          autoTriggered: true,
        });
      }
      if (matchedApp) {
        sendStudentSystemMail({
          mobile: matchedApp.mobile,
          nameBn: saved.applicantNameBn,
          ref: saved.applicantRef,
          subject: `ভর্তি পরীক্ষার মেধাতালিকা আপডেট: ${saved.resultStatus} (রোল: ${saved.applicantRef})`,
          body: [
            `প্রিয় ${saved.applicantNameBn},`,
            '',
            `"${saved.courseName}" (${saved.batchTitle}) ভর্তি পরীক্ষার মেধাতালিকা প্রকাশিত হয়েছে।`,
            `ফলাফল: ${saved.resultStatus}${saved.meritRank ? ` (মেধাক্রম #${saved.meritRank})` : ''}`,
          ].join('\n'),
          label: 'পরীক্ষা ও ফলাফল',
        });
      }
    }

    res.json({ status: 'success', result: saved, admissionResults: ranked, autoSms });
  });

  app.delete('/api/admin/admission-results/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const list = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const ranked = recomputeAdmissionMeritRanks(list.filter((r) => r.id !== id));
    writeJsonStore(ADMISSION_RESULTS_FILE, ranked);
    res.json({ status: 'success', admissionResults: ranked });
  });

  // ---------------- ADMIN OFFICIAL ADMISSION NOTICE CIRCULARS ----------------
  app.get('/api/admin/admission-notices', requireAdminAuth, (_req, res) => {
    const admissionNotices = readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices);
    res.json({ status: 'success', admissionNotices });
  });

  app.post('/api/admin/admission-notices', requireAdminAuth, (req, res) => {
    const body = req.body as Partial<AdmissionNoticeSheet>;
    const courseTitle = String(body.courseTitle || '').trim();
    const memoNo = String(body.memoNo || '').trim();
    if (!courseTitle || !memoNo) {
      res.status(400).json({ status: 'error', message: 'কোর্সের নাম এবং স্মারক নং আবশ্যক।' });
      return;
    }

    const list = readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices);
    const targetId = body.id ? String(body.id).trim() : '';
    const existingIdx = targetId ? list.findIndex((n) => n.id === targetId) : -1;

    const record: AdmissionNoticeSheet = {
      id: existingIdx >= 0 ? list[existingIdx].id : `admnot-${Date.now()}`,
      batchId: body.batchId ? String(body.batchId).trim() : undefined,
      courseId: body.courseId ? String(body.courseId).trim() : undefined,
      courseTitle,
      projectTitle: String(body.projectTitle || '').trim(),
      memoNo,
      noticeDateBn: String(body.noticeDateBn || '').trim(),
      officeHeadline: String(body.officeHeadline || 'অধ্যক্ষের কার্যালয়').trim(),
      officeContactLine: String(body.officeContactLine || '').trim(),
      leftSloganLine1: String(body.leftSloganLine1 || 'দক্ষতা নিয়ে যাবো বিদেশ').trim(),
      leftSloganLine2: String(body.leftSloganLine2 || 'রেমিটেন্স দিয়ে গড়ব স্বদেশ').trim(),
      introText: String(body.introText || '').trim(),
      morningMeritRolls: sanitizeRollArray(body.morningMeritRolls),
      morningWaitingRolls: sanitizeRollArray(body.morningWaitingRolls),
      afternoonMeritRolls: sanitizeRollArray(body.afternoonMeritRolls),
      afternoonWaitingRolls: sanitizeRollArray(body.afternoonWaitingRolls),
      instructions: sanitizeInstructionsArray(body.instructions),
      principalName: String(body.principalName || 'মোঃ শাহ জালাল').trim(),
      principalDesignation: String(body.principalDesignation || 'অধ্যক্ষ').trim(),
      ccList: Array.isArray(body.ccList)
        ? body.ccList.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 15)
        : [],
      published: typeof body.published === 'boolean' ? body.published : true,
      updatedAt: formatNow(),
    };

    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }

    writeJsonStore(ADMISSION_NOTICES_FILE, list);
    res.json({ status: 'success', notice: record, admissionNotices: list });
  });

  app.delete('/api/admin/admission-notices/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const list = readJsonStore(ADMISSION_NOTICES_FILE, getSeedAdmissionNotices);
    const next = list.filter((n) => n.id !== id);
    writeJsonStore(ADMISSION_NOTICES_FILE, next);
    res.json({ status: 'success', admissionNotices: next });
  });

  // ---------------- ADMIN SMS & PAYMENT SIMULATION ROUTES ----------------
  app.post('/api/admin/payments', requireAdminAuth, (req, res) => {
    const body = req.body as {
      applicantRef?: string;
      amount?: number;
      method?: PaymentMethod;
      purpose?: string;
      payerMobile?: string;
      sendSms?: boolean;
    };
    const applicantRef = normalizeRef(String(body.applicantRef || ''));
    if (!applicantRef) {
      res.status(400).json({ status: 'error', message: 'আবেদনকারীর রোল নম্বর নির্বাচন করুন।' });
      return;
    }

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appIdx = apps.findIndex((a) => a.ref.toUpperCase() === applicantRef);
    if (appIdx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদনকারী পাওয়া যায়নি।' });
      return;
    }

    const appRecord = apps[appIdx];
    const allowedMethods = new Set<PaymentMethod>([
      'bKash',
      'Nagad',
      'Rocket',
      'Upay',
      'CellFin',
      'Net Banking',
      'Card',
      'Office Counter',
    ]);
    const method: PaymentMethod = allowedMethods.has(body.method as PaymentMethod)
      ? (body.method as PaymentMethod)
      : 'Office Counter';
    const rawAmount = Number(body.amount);
    const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 500;
    const trxId = generateTrxId(method);
    const paidAt = formatNow();

    const shouldSms = body.sendSms !== false;
    const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    let sms: SmsNotificationRecord | null = null;
    if (shouldSms && smsConfig.enabled) {
      const msg = renderSmsTemplate(smsConfig.paymentTemplate, {
        name: appRecord.nameBn,
        ref: appRecord.ref,
        course: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
        batch: appRecord.batch || '',
        amount,
        method,
        trxId,
      });
      sms = dispatchSimulatedSms({
        recipientRef: appRecord.ref,
        recipientName: appRecord.nameBn,
        mobile: appRecord.mobile,
        eventType: 'payment_confirmed',
        message: msg,
        autoTriggered: false,
        trxId,
        amount,
      });
    }

    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      trxId,
      applicantRef: appRecord.ref,
      applicantNameBn: appRecord.nameBn,
      courseId: appRecord.courseId,
      courseName: appRecord.courseName || 'প্রশিক্ষণ কোর্স',
      mobile: appRecord.mobile,
      amount,
      method,
      payerMobile: body.payerMobile ? normalizePhone(body.payerMobile) : appRecord.mobile,
      purpose: String(body.purpose || 'ভর্তি ও নিবন্ধন ফি').trim().slice(0, 80),
      status: 'পরিশোধিত',
      reconciliationStatus: 'যাচাইকৃত',
      reconciledAt: paidAt,
      reconciledBy: 'TTC Admin Office',
      reconciliationNote: 'অ্যাডমিন প্যানেল থেকে যাচাইকৃত ও নিবন্ধিত',
      smsSent: Boolean(sms),
      paidAt,
      verifiedBy: 'TTC Admin Office',
    };

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    payments.unshift(payment);
    writeJsonStore(PAYMENTS_FILE, payments);

    sendStudentSystemMail({
      mobile: appRecord.mobile,
      nameBn: appRecord.nameBn,
      ref: appRecord.ref,
      subject: `পেমেন্ট নিশ্চিত হয়েছে (TrxID: ${trxId})`,
      body: [
        `প্রিয় ${appRecord.nameBn},`,
        '',
        `অফিস কর্তৃক আপনার ৳${amount} (${method}) পেমেন্ট নিশ্চিত করা হয়েছে।`,
        `রোল নম্বর: ${appRecord.ref} | TrxID: ${trxId}`,
      ].join('\n'),
      label: 'পেমেন্ট',
    });

    apps[appIdx] = {
      ...appRecord,
      paymentStatus: 'পরিশোধিত',
      paymentAmount: amount,
      paymentTrxId: trxId,
      paymentMethod: method,
      paidAt,
    };
    writeJsonStore(APPS_FILE, apps);

    res.json({ status: 'success', payment, sms, payments, application: apps[appIdx] });
  });

  app.patch('/api/admin/payments/:id/reconcile', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const body = req.body as {
      reconciliationStatus?: PaymentReconciliationStatus;
      reconciliationNote?: string;
      sendSms?: boolean;
    };
    const allowedStatuses = new Set<PaymentReconciliationStatus>([
      'যাচাইকৃত',
      'অপেক্ষমাণ',
      'অমিল / রিভিউ',
    ]);
    if (!body.reconciliationStatus || !allowedStatuses.has(body.reconciliationStatus)) {
      res.status(400).json({ status: 'error', message: 'সঠিক রিকনসিলিয়েশন স্ট্যাটাস নির্বাচন করুন।' });
      return;
    }

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const idx = payments.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'পেমেন্ট ট্রানজেকশনটি পাওয়া যায়নি।' });
      return;
    }

    const target = payments[idx];
    const nowLabel = formatNow();
    const nextPaymentStatus: PaymentStatus =
      body.reconciliationStatus === 'যাচাইকৃত' ? 'পরিশোধিত' : 'অপেক্ষমাণ';

    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appIdx = apps.findIndex(
      (a) => a.ref.toUpperCase() === target.applicantRef.toUpperCase()
    );

    let sms: SmsNotificationRecord | null = null;
    if (
      body.reconciliationStatus === 'যাচাইকৃত' &&
      body.sendSms !== false &&
      !target.smsSent &&
      appIdx !== -1
    ) {
      const smsConfig = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
      if (smsConfig.enabled && smsConfig.autoOnPaymentConfirmed) {
        const appRecord = apps[appIdx];
        const msg = renderSmsTemplate(smsConfig.paymentTemplate, {
          name: appRecord.nameBn,
          ref: appRecord.ref,
          course: appRecord.courseName || target.courseName,
          batch: appRecord.batch || '',
          amount: target.amount,
          method: target.method,
          trxId: target.trxId,
        });
        sms = dispatchSimulatedSms({
          recipientRef: appRecord.ref,
          recipientName: appRecord.nameBn,
          mobile: appRecord.mobile,
          eventType: 'payment_confirmed',
          message: msg,
          autoTriggered: true,
          trxId: target.trxId,
          amount: target.amount,
        });
      }
    }

    const updatedPayment: PaymentRecord = {
      ...target,
      status: nextPaymentStatus,
      reconciliationStatus: body.reconciliationStatus,
      reconciledAt: nowLabel,
      reconciledBy: 'TTC Admin Reconciliation',
      reconciliationNote:
        body.reconciliationNote !== undefined
          ? String(body.reconciliationNote).trim().slice(0, 220)
          : target.reconciliationNote,
      smsSent: target.smsSent || Boolean(sms),
      verifiedBy:
        body.reconciliationStatus === 'যাচাইকৃত'
          ? 'TTC Admin Reconciled'
          : body.reconciliationStatus === 'অমিল / রিভিউ'
            ? 'Flagged for Review'
            : 'Pending Verification',
    };

    payments[idx] = updatedPayment;
    writeJsonStore(PAYMENTS_FILE, payments);

    if (appIdx !== -1) {
      if (body.reconciliationStatus === 'যাচাইকৃত') {
        apps[appIdx] = {
          ...apps[appIdx],
          paymentStatus: 'পরিশোধিত',
          paymentAmount: updatedPayment.amount,
          paymentTrxId: updatedPayment.trxId,
          paymentMethod: updatedPayment.method,
          paidAt: updatedPayment.paidAt,
        };
      } else {
        const hasOtherPaid = payments.some(
          (p, i) =>
            i !== idx &&
            p.applicantRef.toUpperCase() === target.applicantRef.toUpperCase() &&
            p.status === 'পরিশোধিত'
        );
        if (!hasOtherPaid && apps[appIdx].paymentTrxId === updatedPayment.trxId) {
          apps[appIdx] = {
            ...apps[appIdx],
            paymentStatus: 'অপেক্ষমাণ',
          };
        }
      }
      writeJsonStore(APPS_FILE, apps);
    }

    res.json({ status: 'success', payment: updatedPayment, payments, sms });
  });

  app.post('/api/admin/payments/reconcile-bulk', requireAdminAuth, (req, res) => {
    const body = req.body as { method?: PaymentMethod | 'all' };
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const nowLabel = formatNow();
    let reconciledCount = 0;
    let appsDirty = false;

    const updatedPayments = payments.map((p) => {
      const recState = p.reconciliationStatus || (p.status === 'পরিশোধিত' ? 'যাচাইকৃত' : 'অপেক্ষমাণ');
      if (recState !== 'অপেক্ষমাণ') return p;
      if (body.method && body.method !== 'all' && p.method !== body.method) return p;

      reconciledCount++;
      const appIdx = apps.findIndex(
        (a) => a.ref.toUpperCase() === p.applicantRef.toUpperCase()
      );
      if (appIdx !== -1) {
        apps[appIdx] = {
          ...apps[appIdx],
          paymentStatus: 'পরিশোধিত',
          paymentAmount: p.amount,
          paymentTrxId: p.trxId,
          paymentMethod: p.method,
          paidAt: p.paidAt,
        };
        appsDirty = true;
      }

      return {
        ...p,
        status: 'পরিশোধিত' as PaymentStatus,
        reconciliationStatus: 'যাচাইকৃত' as PaymentReconciliationStatus,
        reconciledAt: nowLabel,
        reconciledBy: 'TTC Batch Reconciliation',
        reconciliationNote: p.reconciliationNote || 'ব্যাচ রিকনসিলিয়েশনে যাচাইকৃত',
        verifiedBy: 'TTC Batch Reconciled',
      };
    });

    if (reconciledCount > 0) {
      writeJsonStore(PAYMENTS_FILE, updatedPayments);
      if (appsDirty) {
        writeJsonStore(APPS_FILE, apps);
      }
    }

    res.json({ status: 'success', reconciledCount, payments: updatedPayments });
  });

  app.post('/api/admin/sms/send', requireAdminAuth, (req, res) => {
    const body = req.body as {
      targetMode?: 'single' | 'selected' | 'merit' | 'unpaid' | 'custom';
      refs?: string[];
      customMobile?: string;
      customName?: string;
      eventType?: SmsEventType;
      message?: string;
      simulateFailure?: boolean;
    };
    const templateMsg = String(body.message || '').trim();
    if (!templateMsg) {
      res.status(400).json({ status: 'error', message: 'SMS বার্তা লিখুন।' });
      return;
    }

    const eventType: SmsEventType = body.eventType || 'custom';
    const status: SmsDeliveryStatus = body.simulateFailure
      ? 'Failed (Simulated)'
      : 'Delivered (Simulated)';
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const admResults = readJsonStore(ADMISSION_RESULTS_FILE, getSeedAdmissionResults);
    const created: SmsNotificationRecord[] = [];

    if (body.targetMode === 'custom') {
      const cleanMob = normalizePhone(body.customMobile);
      if (cleanMob.length !== 11 || !cleanMob.startsWith('01')) {
        res.status(400).json({ status: 'error', message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' });
        return;
      }
      const msg = renderSmsTemplate(templateMsg, {
        name: body.customName || 'আবেদনকারী',
        ref: 'TTC-INFO',
        course: 'ফেঞ্চুগঞ্জ টিটিসি',
        batch: '',
      });
      const rec = dispatchSimulatedSms({
        recipientName: body.customName || 'কাস্টম প্রাপক',
        mobile: cleanMob,
        eventType,
        message: msg,
        autoTriggered: false,
        status,
      });
      if (rec) created.push(rec);
    } else {
      let targets: ApplicationRecord[] = [];
      if (body.targetMode === 'selected') {
        targets = apps.filter((a) => a.appStatus === 'নির্বাচিত');
      } else if (body.targetMode === 'merit') {
        const meritRefs = new Set(
          admResults
            .filter((r) => r.resultStatus === 'নির্বাচিত (Merit)')
            .map((r) => r.applicantRef.toUpperCase())
        );
        targets = apps.filter((a) => meritRefs.has(a.ref.toUpperCase()));
      } else if (body.targetMode === 'unpaid') {
        targets = apps.filter((a) => a.paymentStatus !== 'পরিশোধিত');
      } else if (Array.isArray(body.refs) && body.refs.length > 0) {
        const refSet = new Set(body.refs.map((r) => normalizeRef(r)));
        targets = apps.filter((a) => refSet.has(a.ref.toUpperCase()));
      }

      if (targets.length === 0) {
        res.status(400).json({ status: 'error', message: 'SMS পাঠানোর জন্য কোনো প্রাপক পাওয়া যায়নি।' });
        return;
      }

      for (const a of targets) {
        const meritMatch = admResults.find(
          (r) => r.applicantRef.toUpperCase() === a.ref.toUpperCase()
        );
        const msg = renderSmsTemplate(templateMsg, {
          name: a.nameBn,
          ref: a.ref,
          course: a.courseName || 'প্রশিক্ষণ কোর্স',
          batch: a.batch || '',
          shift: a.shift || '',
          examDate: a.examDate || '',
          meritRank: meritMatch?.meritRank ?? '',
          amount: a.paymentAmount ?? '',
          trxId: a.paymentTrxId ?? '',
          method: a.paymentMethod ?? '',
        });
        const rec = dispatchSimulatedSms({
          recipientRef: a.ref,
          recipientName: a.nameBn,
          mobile: a.mobile,
          eventType,
          message: msg,
          autoTriggered: false,
          trxId: a.paymentTrxId,
          amount: a.paymentAmount,
          status,
        });
        if (rec) created.push(rec);
      }
    }

    const smsLogs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
    res.json({ status: 'success', sentCount: created.length, sent: created, smsLogs });
  });

  app.post('/api/admin/sms/logs/:id/resend', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const logs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
    const target = logs.find((l) => l.id === id);
    if (!target) {
      res.status(404).json({ status: 'error', message: 'SMS লগ পাওয়া যায়নি।' });
      return;
    }
    const resent = dispatchSimulatedSms({
      recipientRef: target.recipientRef,
      recipientName: target.recipientName,
      mobile: target.mobile,
      eventType: target.eventType,
      message: target.message,
      autoTriggered: false,
      trxId: target.trxId,
      amount: target.amount,
      status: 'Delivered (Simulated)',
    });
    const smsLogs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
    res.json({ status: 'success', sms: resent, smsLogs });
  });

  app.delete('/api/admin/sms/logs/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const logs = readJsonStore(SMS_LOGS_FILE, getSeedSmsLogs);
    const next = logs.filter((l) => l.id !== id);
    writeJsonStore(SMS_LOGS_FILE, next);
    res.json({ status: 'success', smsLogs: next });
  });

  app.patch('/api/admin/sms/config', requireAdminAuth, (req, res) => {
    const current = { ...getSeedSmsConfig(), ...readJsonStore(SMS_CONFIG_FILE, getSeedSmsConfig) };
    const body = req.body as Partial<SmsAutomationConfig>;
    const updated: SmsAutomationConfig = {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      senderId:
        body.senderId !== undefined
          ? String(body.senderId).trim().toUpperCase().slice(0, 15) || current.senderId
          : current.senderId,
      autoOnApply:
        typeof body.autoOnApply === 'boolean' ? body.autoOnApply : current.autoOnApply,
      autoOnAdmissionSelected:
        typeof body.autoOnAdmissionSelected === 'boolean'
          ? body.autoOnAdmissionSelected
          : current.autoOnAdmissionSelected,
      autoOnMeritPublished:
        typeof body.autoOnMeritPublished === 'boolean'
          ? body.autoOnMeritPublished
          : current.autoOnMeritPublished,
      autoOnPaymentConfirmed:
        typeof body.autoOnPaymentConfirmed === 'boolean'
          ? body.autoOnPaymentConfirmed
          : current.autoOnPaymentConfirmed,
      applyTemplate:
        body.applyTemplate !== undefined
          ? String(body.applyTemplate).trim().slice(0, 600)
          : current.applyTemplate,
      selectedTemplate:
        body.selectedTemplate !== undefined
          ? String(body.selectedTemplate).trim().slice(0, 600)
          : current.selectedTemplate,
      meritTemplate:
        body.meritTemplate !== undefined
          ? String(body.meritTemplate).trim().slice(0, 600)
          : current.meritTemplate,
      paymentTemplate:
        body.paymentTemplate !== undefined
          ? String(body.paymentTemplate).trim().slice(0, 600)
          : current.paymentTemplate,
    };
    writeJsonStore(SMS_CONFIG_FILE, updated);
    res.json({ status: 'success', smsConfig: updated });
  });

  // ---------------- STUDENT SELF-SERVICE NEW MODULES ----------------
  app.post('/api/student/cert-requests', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const found = store.find((s) => s.profile.id === req.student?.profileId);
    if (!found) {
      res.status(404).json({ status: 'error', message: 'প্রোফাইল পাওয়া যায়নি।' });
      return;
    }
    const body = (req.body || {}) as { certNo?: string; traineeRef?: string; reason?: string };
    const certNo = String(body.certNo || '').trim().toUpperCase().slice(0, 60);
    const reason = String(body.reason || '').trim().slice(0, 400);
    if (!certNo || !reason) {
      res.status(400).json({ status: 'error', message: 'সনদ নম্বর ও আবেদনের কারণ লিখুন।' });
      return;
    }
    const reqs = readJsonStore(CERT_REQUESTS_FILE, getSeedCertRequests);
    const entry: DuplicateCertRequest = {
      id: `cr-${Date.now()}`,
      certNo,
      traineeRef: String(body.traineeRef || found.profile.linkedRoll || '').trim().toUpperCase(),
      studentNameBn: found.profile.nameBn || found.profile.nameEn || 'শিক্ষার্থী',
      mobile: found.profile.mobile,
      reason,
      status: 'অপেক্ষমাণ',
      requestedAt: new Date().toISOString(),
    };
    const next = [entry, ...reqs];
    writeJsonStore(CERT_REQUESTS_FILE, next);
    res.json({ status: 'success', request: entry });
  });

  app.post('/api/student/feedback', requireStudentAuth, (req: StudentAuthRequest, res) => {
    const store = readJsonStore(STUDENT_PROFILES_FILE, getSeedStudentProfiles);
    const found = store.find((s) => s.profile.id === req.student?.profileId);
    if (!found) {
      res.status(404).json({ status: 'error', message: 'প্রোফাইল পাওয়া যায়নি।' });
      return;
    }
    const body = (req.body || {}) as {
      category?: string;
      rating?: number;
      subject?: string;
      message?: string;
    };
    const subject = String(body.subject || '').trim().slice(0, 140);
    const message = String(body.message || '').trim().slice(0, 800);
    if (!subject || !message) {
      res.status(400).json({ status: 'error', message: 'বিষয় ও বিস্তারিত বার্তা লিখুন।' });
      return;
    }
    const category = body.category === 'অভিযোগ' ? 'অভিযোগ' : 'মতামত / ফিডব্যাক';
    const ratingRaw = Number(body.rating);
    const rating =
      category === 'মতামত / ফিডব্যাক' && Number.isFinite(ratingRaw)
        ? Math.min(5, Math.max(1, Math.round(ratingRaw)))
        : undefined;
    const all = readJsonStore(FEEDBACK_FILE, getSeedFeedback);
    const entry: StudentFeedbackItem = {
      id: `fb-${Date.now()}`,
      profileId: found.profile.id,
      mobile: found.profile.mobile,
      studentNameBn: found.profile.nameBn || found.profile.nameEn || 'শিক্ষার্থী',
      refNo: found.profile.linkedRoll || undefined,
      category,
      rating,
      subject,
      message,
      status: 'নতুন',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeJsonStore(FEEDBACK_FILE, [entry, ...all]);
    res.json({ status: 'success', feedback: entry });
  });

  // ---------------- ADMIN: CLASS ROUTINES ----------------
  app.get('/api/admin/routines', requireAdminAuth, (_req, res) => {
    res.json({ status: 'success', routines: readJsonStore(ROUTINES_FILE, getSeedRoutines) });
  });

  app.post('/api/admin/routines', requireAdminAuth, (req, res) => {
    const b = (req.body || {}) as Partial<ClassRoutineItem>;
    if (!b.courseId || !b.dayOfWeek || !b.startTime || !b.subject) {
      res.status(400).json({ status: 'error', message: 'কোর্স, বার, সময় ও বিষয় আবশ্যক।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const courseName =
      b.courseName || courses.find((c) => c.id === b.courseId)?.titleBn || String(b.courseId);
    const list = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    const item: ClassRoutineItem = {
      id: `rt-${Date.now()}`,
      courseId: String(b.courseId),
      courseName: String(courseName).slice(0, 140),
      batchId: b.batchId ? String(b.batchId) : undefined,
      batchTitle: String(b.batchTitle || 'সকল ব্যাচ').slice(0, 120),
      shift: String(b.shift || 'সকাল').slice(0, 40),
      dayOfWeek: String(b.dayOfWeek).slice(0, 40),
      startTime: String(b.startTime).slice(0, 20),
      endTime: String(b.endTime || '').slice(0, 20),
      subject: String(b.subject).slice(0, 160),
      room: String(b.room || '').slice(0, 60),
      instructorName: String(b.instructorName || '').slice(0, 100),
      notes: b.notes ? String(b.notes).trim().slice(0, 400) : undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...list];
    writeJsonStore(ROUTINES_FILE, next);
    appendActivityLog('রুটিন', 'নতুন ক্লাস রুটিন যুক্ত', `${item.dayOfWeek} - ${item.subject}`);
    res.json({ status: 'success', routine: item, routines: next });
  });

  app.post('/api/admin/routines/bulk', requireAdminAuth, (req, res) => {
    const body = (req.body || {}) as { items?: Array<Partial<ClassRoutineItem>> };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ status: 'error', message: 'অন্তত একটি রুটিন তথ্য প্রদান করুন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const list = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    const now = new Date().toISOString();
    const created: ClassRoutineItem[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const b = rawItems[i];
      if (!b || !b.courseId || !b.dayOfWeek || !b.startTime || !b.subject) continue;
      const courseName =
        b.courseName || courses.find((c) => c.id === b.courseId)?.titleBn || String(b.courseId);
      created.push({
        id: `rt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        courseId: String(b.courseId),
        courseName: String(courseName).slice(0, 140),
        batchId: b.batchId ? String(b.batchId) : undefined,
        batchTitle: String(b.batchTitle || 'সকল ব্যাচ').slice(0, 120),
        shift: String(b.shift || 'সকাল').slice(0, 40),
        dayOfWeek: String(b.dayOfWeek).slice(0, 40),
        startTime: String(b.startTime).slice(0, 20),
        endTime: String(b.endTime || '').slice(0, 20),
        subject: String(b.subject).slice(0, 160),
        room: String(b.room || '').slice(0, 60),
        instructorName: String(b.instructorName || '').slice(0, 100),
        notes: b.notes ? String(b.notes).trim().slice(0, 400) : undefined,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (created.length === 0) {
      res.status(400).json({ status: 'error', message: 'বৈধ কোনো রুটিন তথ্য পাওয়া যায়নি।' });
      return;
    }
    const next = [...created, ...list];
    writeJsonStore(ROUTINES_FILE, next);
    appendActivityLog('রুটিন', 'একাধিক ক্লাস রুটিন যুক্ত', `${created.length}টি স্লট সংরক্ষিত হয়েছে`);
    res.json({ status: 'success', createdCount: created.length, routines: next });
  });

  app.patch('/api/admin/routines/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const list = readJsonStore(ROUTINES_FILE, getSeedRoutines);
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'ক্লাস রুটিনটি পাওয়া যায়নি।' });
      return;
    }
    const b = (req.body || {}) as Partial<ClassRoutineItem>;
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const nextCourseId = b.courseId !== undefined ? String(b.courseId).trim() || list[idx].courseId : list[idx].courseId;
    const matchedCourse = courses.find((c) => c.id === nextCourseId);
    const updated: ClassRoutineItem = {
      ...list[idx],
      courseId: nextCourseId,
      courseName:
        b.courseName !== undefined
          ? String(b.courseName).trim().slice(0, 140) || (matchedCourse?.titleBn ?? list[idx].courseName)
          : matchedCourse?.titleBn ?? list[idx].courseName,
      batchId: b.batchId !== undefined ? (String(b.batchId).trim() || undefined) : list[idx].batchId,
      batchTitle:
        b.batchTitle !== undefined ? String(b.batchTitle).trim().slice(0, 120) || 'সকল ব্যাচ' : list[idx].batchTitle,
      shift: b.shift !== undefined ? String(b.shift).trim().slice(0, 40) || 'সকাল' : list[idx].shift,
      dayOfWeek: b.dayOfWeek !== undefined ? String(b.dayOfWeek).trim().slice(0, 40) || list[idx].dayOfWeek : list[idx].dayOfWeek,
      startTime: b.startTime !== undefined ? String(b.startTime).trim().slice(0, 20) || list[idx].startTime : list[idx].startTime,
      endTime: b.endTime !== undefined ? String(b.endTime).trim().slice(0, 20) : list[idx].endTime,
      subject: b.subject !== undefined ? String(b.subject).trim().slice(0, 160) || list[idx].subject : list[idx].subject,
      room: b.room !== undefined ? String(b.room).trim().slice(0, 60) : list[idx].room,
      instructorName:
        b.instructorName !== undefined ? String(b.instructorName).trim().slice(0, 100) : list[idx].instructorName,
      notes:
        b.notes !== undefined
          ? String(b.notes).trim().slice(0, 400) || undefined
          : list[idx].notes,
      updatedAt: new Date().toISOString(),
    };
    const next = list.slice();
    next[idx] = updated;
    writeJsonStore(ROUTINES_FILE, next);
    appendActivityLog('রুটিন', 'ক্লাস রুটিন হালনাগাদ', `${updated.dayOfWeek} (${updated.startTime}) - ${updated.subject}`);
    res.json({ status: 'success', routine: updated, routines: next });
  });

  app.delete('/api/admin/routines/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(ROUTINES_FILE, getSeedRoutines).filter((r) => r.id !== id);
    writeJsonStore(ROUTINES_FILE, next);
    res.json({ status: 'success', routines: next });
  });

  // ---------------- ADMIN: EXAM SCHEDULES ----------------
  app.get('/api/admin/exams', requireAdminAuth, (_req, res) => {
    res.json({ status: 'success', exams: readJsonStore(EXAMS_FILE, getSeedExams) });
  });

  app.post('/api/admin/exams', requireAdminAuth, (req, res) => {
    const b = (req.body || {}) as Partial<ExamScheduleItem>;
    if (!b.title || !b.courseId || !b.examDate) {
      res.status(400).json({ status: 'error', message: 'পরীক্ষার শিরোনাম, কোর্স ও তারিখ দিন।' });
      return;
    }
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const courseName =
      b.courseName || courses.find((c) => c.id === b.courseId)?.titleBn || String(b.courseId);
    const list = readJsonStore(EXAMS_FILE, getSeedExams);
    const item: ExamScheduleItem = {
      id: `ex-${Date.now()}`,
      title: String(b.title).slice(0, 140),
      courseId: String(b.courseId),
      courseName: String(courseName).slice(0, 140),
      batchId: b.batchId ? String(b.batchId) : undefined,
      batchTitle: String(b.batchTitle || 'সকল ব্যাচ').slice(0, 120),
      examType: (b.examType || 'লিখিত') as ExamScheduleItem['examType'],
      examDate: String(b.examDate).slice(0, 30),
      startTime: String(b.startTime || '10:00').slice(0, 20),
      endTime: String(b.endTime || '11:30').slice(0, 20),
      room: String(b.room || '').slice(0, 60),
      totalMarks: Math.max(1, Number(b.totalMarks) || 100),
      passMarks: Math.max(0, Number(b.passMarks) || 40),
      published: b.published !== false,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...list];
    writeJsonStore(EXAMS_FILE, next);
    appendActivityLog('পরীক্ষা', 'নতুন পরীক্ষার সময়সূচি', `${item.title} (${item.examDate})`);
    res.json({ status: 'success', exams: next });
  });

  app.delete('/api/admin/exams/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(EXAMS_FILE, getSeedExams).filter((e) => e.id !== id);
    writeJsonStore(EXAMS_FILE, next);
    res.json({ status: 'success', exams: next });
  });

  // ---------------- ADMIN: SCHOLARSHIPS / WAIVERS / DISCOUNTS ----------------
  app.get('/api/admin/scholarships', requireAdminAuth, (_req, res) => {
    res.json({
      status: 'success',
      scholarships: readJsonStore(SCHOLARSHIPS_FILE, getSeedScholarships),
    });
  });

  app.post('/api/admin/scholarships', requireAdminAuth, (req, res) => {
    const b = (req.body || {}) as Partial<ScholarshipWaiverRecord>;
    const ref = normalizeRef(String(b.applicantRef || ''));
    if (!ref) {
      res.status(400).json({ status: 'error', message: 'রোল নম্বর দিন।' });
      return;
    }
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const appMatch = apps.find((a) => a.ref.toUpperCase() === ref);
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);
    const courseFee = appMatch
      ? resolveBatchApplicationFee(
          batches.find((bt) => bt.id === appMatch.batchId),
          courses.find((c) => c.id === appMatch.courseId)
        )
      : 500;
    const discountMode = b.discountMode === 'percent' ? 'percent' : 'fixed';
    const value = Math.max(0, Number(b.value) || 0);
    const calculatedAmount =
      discountMode === 'percent'
        ? Math.min(courseFee, Math.round((courseFee * Math.min(100, value)) / 100))
        : Math.min(courseFee || 999999, Math.round(value));

    const item: ScholarshipWaiverRecord = {
      id: `sch-${Date.now()}`,
      applicantRef: ref,
      studentNameBn: String(b.studentNameBn || appMatch?.nameBn || ref).slice(0, 140),
      courseName: String(b.courseName || appMatch?.courseName || 'সাধারণ').slice(0, 140),
      type: (b.type || 'ফি মওকুফ (Waiver)') as ScholarshipWaiverRecord['type'],
      discountMode,
      value,
      calculatedAmount,
      reason: String(b.reason || 'বিশেষ বিবেচনা').slice(0, 260),
      status: (b.status || 'অনুমোদিত') as ScholarshipWaiverRecord['status'],
      grantedAt: new Date().toISOString(),
    };
    const next = [item, ...readJsonStore(SCHOLARSHIPS_FILE, getSeedScholarships)];
    writeJsonStore(SCHOLARSHIPS_FILE, next);
    appendActivityLog('আর্থিক', 'বৃত্তি / ছাড় প্রদান', `${ref} — ৳${calculatedAmount} (${item.type})`);
    res.json({ status: 'success', scholarships: next });
  });

  app.delete('/api/admin/scholarships/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(SCHOLARSHIPS_FILE, getSeedScholarships).filter((s) => s.id !== id);
    writeJsonStore(SCHOLARSHIPS_FILE, next);
    res.json({ status: 'success', scholarships: next });
  });

  // ---------------- ADMIN: CUSTOM MONEY RECEIPT GENERATOR ----------------
  app.get('/api/admin/money-receipts', requireAdminAuth, (_req, res) => {
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    res.json({ status: 'success', receipts });
  });

  app.post('/api/admin/money-receipts', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const sanitized = sanitizeCustomReceiptInput(req.body);
    if (!sanitized) {
      res.status(400).json({
        status: 'error',
        message: 'প্রদানকারীর নাম এবং কমপক্ষে একটি বৈধ ফি খাত ও টাকার পরিমাণ দিন।',
      });
      return;
    }
    const existing = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const nowIso = new Date().toISOString();
    const totals = computeReceiptTotals(sanitized.items, sanitized.discount, sanitized.paidAmount);
    const receiptNo = generateReceiptSerial(existing.length, `${sanitized.issuedDate}T00:00:00Z`);
    const uniqueNo = existing.some((r) => r.receiptNo === receiptNo)
      ? `${receiptNo}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`
      : receiptNo;

    const record: MoneyReceiptRecord = {
      id: `mrc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNo: uniqueNo,
      issuedDate: sanitized.issuedDate,
      payerNameBn: sanitized.payerNameBn,
      payerRef: sanitized.payerRef,
      courseName: sanitized.courseName,
      batchTitle: sanitized.batchTitle,
      mobile: sanitized.mobile,
      method: sanitized.method,
      trxRef: sanitized.trxRef,
      items: sanitized.items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      netPayable: totals.netPayable,
      paidAmount: totals.paidAmount,
      dueAmount: totals.dueAmount,
      status: totals.status,
      remarks: sanitized.remarks,
      issuedBy: req.adminSession?.displayName || req.adminSession?.username || 'অ্যাডমিন / হিসাব শাখা',
      verifyCode: uniqueNo,
      createdAt: nowIso,
    };

    const next = [record, ...existing];
    writeJsonStore(MONEY_RECEIPTS_FILE, next);
    appendActivityLog(
      'আর্থিক',
      'মানি রিসিট তৈরি',
      `${record.receiptNo} — ${record.payerNameBn} (৳${record.paidAmount}/${record.netPayable})`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );

    if (sanitized.sendInternalMail && record.mobile) {
      sendStudentSystemMail({
        mobile: record.mobile,
        nameBn: record.payerNameBn,
        ref: record.payerRef || undefined,
        subject: `মানি রিসিট ইস্যু হয়েছে: ${record.receiptNo} (৳${record.paidAmount})`,
        body: [
          `প্রিয় ${record.payerNameBn},`,
          '',
          `আপনার নামে অফিসিয়াল মানি রিসিট ইস্যু করা হয়েছে।`,
          `রিসিট নং: ${record.receiptNo}`,
          `তারিখ: ${record.issuedDate}`,
          `মোট প্রদেয়: ৳${record.netPayable} | পরিশোধিত: ৳${record.paidAmount} | বকেয়া: ৳${record.dueAmount}`,
          `মাধ্যম: ${record.method}`,
          record.remarks ? `মন্তব্য: ${record.remarks}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        label: 'পেমেন্ট',
      });
    }

    res.json({ status: 'success', receipt: record, receipts: next });
  });

  app.patch('/api/admin/money-receipts/:id/void', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '');
    const reason = String((req.body as { reason?: string })?.reason || '').trim().slice(0, 240);
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const idx = receipts.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'রিসিট পাওয়া যায়নি।' });
      return;
    }
    const updated: MoneyReceiptRecord = {
      ...receipts[idx],
      status: 'বাতিল',
      voidReason: reason || 'অ্যাডমিন কর্তৃক বাতিলকৃত',
      voidedAt: new Date().toISOString(),
    };
    receipts[idx] = updated;
    writeJsonStore(MONEY_RECEIPTS_FILE, receipts);
    appendActivityLog(
      'আর্থিক',
      'মানি রিসিট বাতিল',
      `${updated.receiptNo} — কারণ: ${updated.voidReason}`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', receipt: updated, receipts });
  });

  app.post('/api/admin/money-receipts/:id/remind', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '');
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const target = receipts.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ status: 'error', message: 'রিসিট পাওয়া যায়নি।' });
      return;
    }
    if (target.status === 'বাতিল' || target.dueAmount <= 0) {
      res.status(400).json({ status: 'error', message: 'এই রিসিটে কোনো বকেয়া নেই।' });
      return;
    }
    if (!target.mobile || target.mobile.length < 10) {
      res.status(400).json({ status: 'error', message: 'রিসিটে বৈধ মোবাইল নম্বর সংযুক্ত নেই।' });
      return;
    }
    sendStudentSystemMail({
      mobile: target.mobile,
      nameBn: target.payerNameBn,
      ref: target.payerRef || undefined,
      subject: `বকেয়া ফি পরিশোধের স্মারক (রিসিট: ${target.receiptNo})`,
      body: [
        `প্রিয় ${target.payerNameBn},`,
        '',
        `আপনার রিসিট নং ${target.receiptNo} (${target.courseName || 'প্রশিক্ষণ ফি'}) বাবদ এখনো ৳${target.dueAmount} বকেয়া রয়েছে।`,
        `অনুগ্রহ করে অফিস হিসাব শাখায় অথবা নির্ধারিত মাধ্যমে দ্রুত বকেয়া ফি পরিশোধ করুন।`,
      ].join('\n'),
      label: 'পেমেন্ট',
    });
    appendActivityLog(
      'আর্থিক',
      'বকেয়া স্মারক প্রেরণ',
      `${target.receiptNo} — ${target.payerNameBn} (বকেয়া ৳${target.dueAmount})`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', message: `${target.payerNameBn}-কে বকেয়া স্মারক মেইল ও পুশ পাঠানো হয়েছে।` });
  });

  // ---------------- ADMIN: INSTITUTIONAL EXPENSE TRACKER ----------------
  const VALID_EXPENSE_CATEGORIES = new Set<ExpenseRecord['category']>([
    'বিদ্যুৎ/পানি বিল',
    'অফিস সরবরাহ',
    'প্রশিক্ষণ উপকরণ',
    'রক্ষণাবেক্ষণ',
    'সম্মানী/ভাতা',
    'আপ্যায়ন',
    'অন্যান্য',
  ]);

  app.get('/api/admin/expenses', requireAdminAuth, (_req, res) => {
    const expenses = readJsonStore(EXPENSES_FILE, (): ExpenseRecord[] => []);
    res.json({ status: 'success', expenses });
  });

  app.post('/api/admin/expenses', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const b = (req.body || {}) as Partial<ExpenseRecord>;
    const title = String(b.title || '').trim().slice(0, 140);
    const amount = Math.round((Number(b.amount) || 0) * 100) / 100;
    if (!title || amount <= 0 || amount > 100000000) {
      res.status(400).json({ status: 'error', message: 'খরচের বিবরণ এবং সঠিক টাকার পরিমাণ দিন।' });
      return;
    }
    const categoryRaw = String(b.category || 'অন্যান্য') as ExpenseRecord['category'];
    const category = VALID_EXPENSE_CATEGORIES.has(categoryRaw) ? categoryRaw : 'অন্যান্য';
    const dateRaw = String(b.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : new Date().toISOString().slice(0, 10);

    const existing = readJsonStore(EXPENSES_FILE, (): ExpenseRecord[] => []);
    const voucherNo =
      String(b.voucherNo || '').trim().slice(0, 40) ||
      `EXP-${date.slice(0, 7).replace('-', '')}-${String(existing.length + 1).padStart(3, '0')}`;

    const record: ExpenseRecord = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      voucherNo,
      date,
      category,
      title,
      amount,
      method: String(b.method || 'Office Counter').trim().slice(0, 50),
      note: String(b.note || '').trim().slice(0, 240) || undefined,
      recordedBy: req.adminSession?.displayName || req.adminSession?.username || 'অ্যাডমিন',
      createdAt: new Date().toISOString(),
    };
    const next = [record, ...existing];
    writeJsonStore(EXPENSES_FILE, next);
    appendActivityLog(
      'আর্থিক',
      'ব্যয় নিবন্ধন',
      `${record.voucherNo} — ${record.title} (৳${record.amount})`,
      req.adminSession?.username || 'admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', expense: record, expenses: next });
  });

  app.delete('/api/admin/expenses/:id', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '');
    const existing = readJsonStore(EXPENSES_FILE, (): ExpenseRecord[] => []);
    const next = existing.filter((e) => e.id !== id);
    writeJsonStore(EXPENSES_FILE, next);
    res.json({ status: 'success', expenses: next });
  });

  // ---------------- PUBLIC PRIVACY-SAFE RECEIPT VERIFICATION ----------------
  app.get('/api/verify/receipt/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase().slice(0, 60);
    if (!code || code.length < 3) {
      res.status(400).json({ status: 'error', message: 'সঠিক রিসিট বা ট্রানজেকশন নম্বর দিন।' });
      return;
    }

    const maskName = (name: string) => {
      const words = name.trim().split(/\s+/);
      return words
        .map((w) => (w.length <= 2 ? w : `${w.slice(0, 2)}***`))
        .join(' ');
    };
    const maskRef = (ref: string) => {
      if (!ref || ref.length <= 4) return ref || '—';
      return `${ref.slice(0, 3)}***${ref.slice(-2)}`;
    };

    const customReceipts = readJsonStore(MONEY_RECEIPTS_FILE, (): MoneyReceiptRecord[] => []);
    const foundCustom = customReceipts.find(
      (r) => r.receiptNo.toUpperCase() === code || r.verifyCode.toUpperCase() === code
    );
    if (foundCustom) {
      res.json({
        status: 'success',
        verified: {
          source: 'custom_receipt',
          receiptNo: foundCustom.receiptNo,
          receiptStatus: foundCustom.status,
          issuedDate: foundCustom.issuedDate,
          payerNameMasked: maskName(foundCustom.payerNameBn),
          refMasked: maskRef(foundCustom.payerRef),
          courseName: foundCustom.courseName || 'প্রশিক্ষণ ফি / অন্যান্য',
          netPayable: foundCustom.netPayable,
          paidAmount: foundCustom.paidAmount,
          dueAmount: foundCustom.dueAmount,
          method: foundCustom.method,
          itemCount: foundCustom.items.length,
        },
      });
      return;
    }

    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const foundPay = payments.find((p) => p.trxId.toUpperCase() === code);
    if (foundPay) {
      const refundAmt = foundPay.refundStatus === 'refunded' ? Number(foundPay.refundAmount) || 0 : 0;
      const net = Math.max(0, Number(foundPay.amount) - refundAmt);
      res.json({
        status: 'success',
        verified: {
          source: 'payment',
          receiptNo: foundPay.trxId,
          receiptStatus: foundPay.refundStatus === 'refunded' ? 'রিফান্ডকৃত' : foundPay.status,
          issuedDate: /^\d{4}-\d{2}-\d{2}/.test(foundPay.paidAt || '')
            ? (foundPay.paidAt || '').slice(0, 10)
            : String(foundPay.paidAt || '').split(' ')[0] || '—',
          payerNameMasked: maskName(foundPay.applicantNameBn),
          refMasked: maskRef(foundPay.applicantRef),
          courseName: foundPay.courseName || foundPay.purpose,
          netPayable: Number(foundPay.amount),
          paidAmount: net,
          dueAmount: 0,
          method: foundPay.providerName || foundPay.method,
          itemCount: 1,
        },
      });
      return;
    }

    res.status(404).json({
      status: 'error',
      message: 'এই রিসিট বা ট্রানজেকশন নম্বরের কোনো রেকর্ড পাওয়া যায়নি।',
    });
  });

  // ---------------- ADMIN: PAYMENT REFUND ----------------
  app.patch('/api/admin/payments/:id/refund', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const b = (req.body || {}) as { refundAmount?: number; refundReason?: string };
    const payments = readJsonStore(PAYMENTS_FILE, getSeedPayments).map(normalizePaymentRecord);
    const idx = payments.findIndex((p) => p.trxId === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'পেমেন্ট রেকর্ড পাওয়া যায়নি।' });
      return;
    }
    const maxAmt = Number(payments[idx].amount) || 0;
    const refundAmount = Math.min(maxAmt, Math.max(0, Number(b.refundAmount ?? maxAmt) || 0));
    payments[idx] = {
      ...payments[idx],
      refundStatus: 'refunded',
      refundAmount,
      refundReason: String(b.refundReason || 'অ্যাডমিন অনুমোদিত রিফান্ড').slice(0, 240),
      refundedAt: new Date().toISOString(),
    };
    writeJsonStore(PAYMENTS_FILE, payments);
    appendActivityLog('আর্থিক', 'পেমেন্ট রিফান্ড', `${id} — ৳${refundAmount}`);
    res.json({ status: 'success', payment: payments[idx], payments });
  });

  // ---------------- ADMIN: DUPLICATE CERTIFICATE REQUESTS ----------------
  app.get('/api/admin/cert-requests', requireAdminAuth, (_req, res) => {
    res.json({
      status: 'success',
      requests: readJsonStore(CERT_REQUESTS_FILE, getSeedCertRequests),
    });
  });

  app.patch('/api/admin/cert-requests/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const b = (req.body || {}) as { status?: DuplicateCertRequest['status']; adminNote?: string };
    const list = readJsonStore(CERT_REQUESTS_FILE, getSeedCertRequests);
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'আবেদন পাওয়া যায়নি।' });
      return;
    }
    list[idx] = {
      ...list[idx],
      status: b.status || list[idx].status,
      adminNote: b.adminNote !== undefined ? String(b.adminNote).slice(0, 300) : list[idx].adminNote,
      resolvedAt: new Date().toISOString(),
    };
    writeJsonStore(CERT_REQUESTS_FILE, list);
    appendActivityLog('সনদপত্র', 'ডুপ্লিকেট আবেদন আপডেট', `${list[idx].certNo} → ${list[idx].status}`);
    res.json({ status: 'success', requests: list });
  });

  // ---------------- ADMIN: STAFF ATTENDANCE & SALARIES ----------------
  app.get('/api/admin/staff-attendance', requireAdminAuth, (_req, res) => {
    res.json({
      status: 'success',
      records: readJsonStore(STAFF_ATTENDANCE_FILE, getSeedStaffAttendance),
    });
  });

  app.post('/api/admin/staff-attendance', requireAdminAuth, (req, res) => {
    const b = (req.body || {}) as {
      date?: string;
      staffId?: string;
      staffNameBn?: string;
      designation?: string;
      status?: StaffAttendanceRecord['status'];
      note?: string;
    };
    if (!b.date || !b.staffId || !b.status) {
      res.status(400).json({ status: 'error', message: 'তারিখ, স্টাফ ও উপস্থিতির অবস্থা আবশ্যক।' });
      return;
    }
    const list = readJsonStore(STAFF_ATTENDANCE_FILE, getSeedStaffAttendance);
    const keyIdx = list.findIndex((r) => r.date === b.date && r.staffId === b.staffId);
    const record: StaffAttendanceRecord = {
      id: keyIdx !== -1 ? list[keyIdx].id : `sa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: String(b.date).slice(0, 20),
      staffId: String(b.staffId),
      staffNameBn: String(b.staffNameBn || 'স্টাফ').slice(0, 120),
      designation: String(b.designation || '').slice(0, 100),
      status: b.status,
      note: b.note ? String(b.note).slice(0, 200) : undefined,
      updatedAt: new Date().toISOString(),
    };
    if (keyIdx !== -1) list[keyIdx] = record;
    else list.unshift(record);
    writeJsonStore(STAFF_ATTENDANCE_FILE, list);
    res.json({ status: 'success', records: list });
  });

  app.get('/api/admin/staff-salaries', requireAdminAuth, (_req, res) => {
    res.json({
      status: 'success',
      salaries: readJsonStore(STAFF_SALARIES_FILE, getSeedStaffSalaries),
    });
  });

  app.post('/api/admin/staff-salaries', requireAdminAuth, (req, res) => {
    const b = (req.body || {}) as Partial<StaffSalaryRecord>;
    if (!b.staffId || !b.month) {
      res.status(400).json({ status: 'error', message: 'স্টাফ ও মাস নির্বাচন করুন।' });
      return;
    }
    const basicSalary = Math.max(0, Number(b.basicSalary) || 0);
    const bonus = Math.max(0, Number(b.bonus) || 0);
    const deduction = Math.max(0, Number(b.deduction) || 0);
    const netSalary = Math.max(0, basicSalary + bonus - deduction);
    const status = b.status === 'বকেয়া' ? 'বকেয়া' : 'পরিশোধিত';
    const item: StaffSalaryRecord = {
      id: `sal-${Date.now()}`,
      staffId: String(b.staffId),
      staffNameBn: String(b.staffNameBn || 'স্টাফ').slice(0, 120),
      designation: String(b.designation || '').slice(0, 100),
      month: String(b.month).slice(0, 20),
      basicSalary,
      bonus,
      deduction,
      netSalary,
      status,
      method: String(b.method || 'ব্যাংক ট্রান্সফার').slice(0, 60),
      paidAt: status === 'পরিশোধিত' ? new Date().toISOString() : undefined,
      note: b.note ? String(b.note).slice(0, 200) : undefined,
    };
    const next = [item, ...readJsonStore(STAFF_SALARIES_FILE, getSeedStaffSalaries)];
    writeJsonStore(STAFF_SALARIES_FILE, next);
    appendActivityLog('স্টাফ বেতন', 'বেতন রেকর্ড যুক্ত', `${item.staffNameBn} (${item.month}) — ৳${netSalary}`);
    res.json({ status: 'success', salaries: next });
  });

  app.delete('/api/admin/staff-salaries/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(STAFF_SALARIES_FILE, getSeedStaffSalaries).filter((s) => s.id !== id);
    writeJsonStore(STAFF_SALARIES_FILE, next);
    res.json({ status: 'success', salaries: next });
  });

  // ---------------- ADMIN: STUDENT FEEDBACK & COMPLAINTS ----------------
  app.get('/api/admin/feedback', requireAdminAuth, (_req, res) => {
    res.json({ status: 'success', feedback: readJsonStore(FEEDBACK_FILE, getSeedFeedback) });
  });

  app.patch('/api/admin/feedback/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const b = (req.body || {}) as { status?: StudentFeedbackItem['status']; adminReply?: string };
    const list = readJsonStore(FEEDBACK_FILE, getSeedFeedback);
    const idx = list.findIndex((f) => f.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'রেকর্ড পাওয়া যায়নি।' });
      return;
    }
    list[idx] = {
      ...list[idx],
      status: b.status || list[idx].status,
      adminReply: b.adminReply !== undefined ? String(b.adminReply).slice(0, 600) : list[idx].adminReply,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStore(FEEDBACK_FILE, list);
    res.json({ status: 'success', feedback: list });
  });

  // ---------------- ADMIN: ACTIVITY LOGS ----------------
  app.get('/api/admin/activity-logs', requireAdminAuth, (_req, res) => {
    res.json({ status: 'success', logs: readJsonStore(ACTIVITY_LOGS_FILE, getSeedActivityLogs) });
  });

  // ---------------- ADMIN: RBAC STAFF ACCOUNTS ----------------
  app.get('/api/admin/staff-accounts', requireAdminAuth, (_req, res) => {
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts).map(
      ({ salt: _s, hash: _h, ...safe }) => safe
    );
    res.json({ status: 'success', accounts });
  });

  app.post('/api/admin/staff-accounts', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const b = (req.body || {}) as {
      username?: string;
      displayName?: string;
      role?: AdminRoleType;
      password?: string;
      facultyId?: string;
      assignedCourseIds?: string[];
    };
    const username = String(b.username || '').trim().toLowerCase().slice(0, 50);
    const displayName = String(b.displayName || '').trim().slice(0, 100);
    const password = String(b.password || '');
    if (!username || !displayName || password.length < 6) {
      res.status(400).json({
        status: 'error',
        message: 'ইউজারনেম, নাম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
      });
      return;
    }
    const list = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    if (username === 'admin' || list.some((a) => a.username === username)) {
      res.status(409).json({ status: 'error', message: 'এই ইউজারনেমটি ইতিমধ্যেই ব্যবহৃত হচ্ছে।' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const allowedRoles: AdminRoleType[] = ['super_admin', 'accountant', 'trainer', 'operator'];
    const role: AdminRoleType = b.role && allowedRoles.includes(b.role) ? b.role : 'operator';
    const facultyId = b.facultyId ? String(b.facultyId).trim() : undefined;
    const assignedCourseIds = Array.isArray(b.assignedCourseIds)
      ? Array.from(new Set(b.assignedCourseIds.map((c) => String(c).trim()).filter(Boolean)))
      : undefined;
    const created: StoredStaffAccount = {
      id: `usr-${Date.now()}`,
      username,
      displayName,
      role,
      active: true,
      facultyId,
      assignedCourseIds,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...list];
    writeJsonStore(STAFF_ACCOUNTS_FILE, next);
    appendActivityLog(
      'অ্যাক্সেস কন্ট্রোল',
      'নতুন স্টাফ অ্যাকাউন্ট তৈরি',
      `${username} (${role})`,
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({
      status: 'success',
      accounts: next.map(({ salt: _s, hash: _h, ...safe }) => safe),
    });
  });

  app.patch('/api/admin/staff-accounts/:id', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '');
    const b = (req.body || {}) as {
      displayName?: string;
      role?: AdminRoleType;
      active?: boolean;
      newPassword?: string;
      facultyId?: string;
      assignedCourseIds?: string[];
    };
    const list = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'স্টাফ অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }
    const current = list[idx];
    const nextRole: AdminRoleType =
      b.role && ALL_ADMIN_ROLES.includes(b.role) ? b.role : current.role;
    const nextActive = typeof b.active === 'boolean' ? b.active : current.active;
    const nextDisplayName =
      typeof b.displayName === 'string' && b.displayName.trim()
        ? b.displayName.trim().slice(0, 100)
        : current.displayName;
    const nextFacultyId =
      b.facultyId !== undefined ? String(b.facultyId).trim() || undefined : current.facultyId;
    const nextCourseIds = Array.isArray(b.assignedCourseIds)
      ? Array.from(new Set(b.assignedCourseIds.map((c) => String(c).trim()).filter(Boolean)))
      : current.assignedCourseIds;
    let nextSalt = current.salt;
    let nextHash = current.hash;
    if (typeof b.newPassword === 'string' && b.newPassword.trim().length > 0) {
      if (b.newPassword.trim().length < 6) {
        res.status(400).json({ status: 'error', message: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
        return;
      }
      const hashed = hashPassword(b.newPassword.trim());
      nextSalt = hashed.salt;
      nextHash = hashed.hash;
    }
    const updated: StoredStaffAccount = {
      ...current,
      displayName: nextDisplayName,
      role: nextRole,
      active: nextActive,
      facultyId: nextFacultyId,
      assignedCourseIds: nextCourseIds,
      salt: nextSalt,
      hash: nextHash,
    };
    const nextList = [...list];
    nextList[idx] = updated;
    writeJsonStore(STAFF_ACCOUNTS_FILE, nextList);
    appendActivityLog(
      'অ্যাক্সেস কন্ট্রোল',
      'স্টাফ অ্যাকাউন্ট আপডেট',
      `${updated.username} → ${getRoleLabelBn(updated.role)} (${updated.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'})`,
      req.adminSession?.username,
      req.adminSession?.role
    );
    res.json({
      status: 'success',
      accounts: nextList.map(({ salt: _s, hash: _h, ...safe }) => safe),
    });
  });

  app.delete('/api/admin/staff-accounts/:id', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '');
    const list = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
    const removed = list.find((a) => a.id === id);
    const next = list.filter((a) => a.id !== id);
    writeJsonStore(STAFF_ACCOUNTS_FILE, next);
    if (removed) {
      appendActivityLog(
        'অ্যাক্সেস কন্ট্রোল',
        'স্টাফ অ্যাকাউন্ট মুছে ফেলা',
        `${removed.username} (${removed.role})`,
        req.adminSession?.username,
        req.adminSession?.role
      );
    }
    res.json({
      status: 'success',
      accounts: next.map(({ salt: _s, hash: _h, ...safe }) => safe),
    });
  });

  // ---------------- ADMIN: SECURITY & 2FA SETTINGS ----------------
  app.get('/api/admin/security-settings', requireAdminAuth, (_req, res) => {
    const sec = readJsonStore(SECURITY_SETTINGS_FILE, getSeedSecuritySettings);
    const summary: SecuritySettingsState = {
      twoFactorEnabled: Boolean(sec.twoFactorEnabled),
      twoFactorPinSet: Boolean(sec.twoFactorSalt && sec.twoFactorHash),
      sessionTimeoutHours: sec.sessionTimeoutHours || 24,
    };
    res.json({ status: 'success', security: summary });
  });

  app.patch('/api/admin/security-settings', requireAdminAuth, requireRoles('super_admin'), (req, res) => {
    const current = readJsonStore(SECURITY_SETTINGS_FILE, getSeedSecuritySettings);
    const b = (req.body || {}) as {
      twoFactorEnabled?: boolean;
      newPin?: string;
      sessionTimeoutHours?: number;
    };
    let twoFactorSalt = current.twoFactorSalt;
    let twoFactorHash = current.twoFactorHash;
    if (b.newPin !== undefined && String(b.newPin).trim().length > 0) {
      const pin = String(b.newPin).trim();
      if (!/^[0-9]{6}$/.test(pin)) {
        res.status(400).json({ status: 'error', message: '৬ ডিজিটের সংখ্যাভিত্তিক PIN দিন।' });
        return;
      }
      const hashed = hashPassword(pin);
      twoFactorSalt = hashed.salt;
      twoFactorHash = hashed.hash;
    }
    const enable = typeof b.twoFactorEnabled === 'boolean' ? b.twoFactorEnabled : current.twoFactorEnabled;
    if (enable && (!twoFactorSalt || !twoFactorHash)) {
      res.status(400).json({ status: 'error', message: '২FA চালু করার আগে ৬ ডিজিটের PIN সেট করুন।' });
      return;
    }
    const updated: StoredSecuritySettings = {
      twoFactorEnabled: enable,
      twoFactorSalt,
      twoFactorHash,
      sessionTimeoutHours: Math.min(72, Math.max(1, Number(b.sessionTimeoutHours) || 24)),
    };
    writeJsonStore(SECURITY_SETTINGS_FILE, updated);
    appendActivityLog('নিরাপত্তা', '২FA সেটিংস আপডেট', enable ? '২FA সক্রিয় করা হয়েছে' : '২FA নিষ্ক্রিয় করা হয়েছে');
    res.json({
      status: 'success',
      security: {
        twoFactorEnabled: updated.twoFactorEnabled,
        twoFactorPinSet: Boolean(updated.twoFactorSalt && updated.twoFactorHash),
        sessionTimeoutHours: updated.sessionTimeoutHours,
      },
    });
  });

  app.post('/api/admin/change-password', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const session = req.adminSession;
    const body = (req.body || {}) as { currentPassword?: string; newPassword?: string };
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');

    if (!currentPassword || newPassword.length < 6) {
      res.status(400).json({
        status: 'error',
        message: 'বর্তমান পাসওয়ার্ড এবং ন্যূনতম ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।',
      });
      return;
    }

    const isLocalStaffChange =
      session?.authProvider === 'staff' ||
      (!session?.authProvider && session?.role !== 'super_admin' && session?.username !== 'admin');
    if (isLocalStaffChange && session?.username) {
      const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
      const idx = accounts.findIndex(
        (a) => a.username.toLowerCase() === session.username.toLowerCase()
      );
      if (idx === -1 || !accounts[idx].active) {
        res.status(404).json({ status: 'error', message: 'স্টাফ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }
      if (
        !verifyPasswordHash(currentPassword, {
          salt: accounts[idx].salt,
          hash: accounts[idx].hash,
          createdAt: accounts[idx].createdAt,
        })
      ) {
        res.status(401).json({ status: 'error', message: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
        return;
      }
      const hashed = hashPassword(newPassword);
      accounts[idx] = { ...accounts[idx], salt: hashed.salt, hash: hashed.hash };
      writeJsonStore(STAFF_ACCOUNTS_FILE, accounts);
      appendActivityLog(
        'নিরাপত্তা',
        'পাসওয়ার্ড পরিবর্তন',
        `@${accounts[idx].username} নিজের পাসওয়ার্ড পরিবর্তন করেছেন।`,
        accounts[idx].username,
        accounts[idx].role
      );
      res.json({ status: 'success', message: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' });
      return;
    }

    const envPass = String(process.env.ADMIN_PASSCODE || '').trim();
    if (envPass) {
      res.status(409).json({
        status: 'error',
        message:
          'বর্তমানে পাসওয়ার্ডটি Secrets প্যানেলের ADMIN_PASSCODE থেকে নিয়ন্ত্রিত হচ্ছে। পরিবর্তন করতে Secrets প্যানেলে গিয়ে ADMIN_PASSCODE আপডেট করুন।',
      });
      return;
    }

    const cred = readAdminCredential();
    if (!cred || !verifyPasswordHash(currentPassword, cred)) {
      res.status(401).json({ status: 'error', message: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    writeJsonStore(ADMIN_FILE, {
      ...cred,
      salt,
      hash,
      createdAt: cred.createdAt || new Date().toISOString(),
    });
    appendActivityLog(
      'নিরাপত্তা',
      'প্রধান অ্যাডমিন পাসওয়ার্ড পরিবর্তন',
      'প্রধান অ্যাডমিন প্যানেল থেকে পাসওয়ার্ড পরিবর্তন করা হয়েছে।',
      'admin',
      'super_admin'
    );
    res.json({ status: 'success', message: 'প্রধান অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' });
  });

  // ---------------- ADMIN: BULK STUDENT IMPORT (CSV/JSON) ----------------
  app.post('/api/admin/students/bulk-import', requireAdminAuth, (req, res) => {
    const body = (req.body || {}) as {
      rows?: Array<{
        nameBn?: string;
        nameEn?: string;
        mobile?: string;
        nid?: string;
        courseId?: string;
        batch?: string;
        shift?: string;
        gender?: string;
        district?: string;
        education?: string;
        fatherNameBn?: string;
      }>;
    };
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
    if (rows.length === 0) {
      res.status(400).json({ status: 'error', message: 'ইমপোর্ট করার জন্য কোনো বৈধ সারি পাওয়া যায়নি।' });
      return;
    }
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    let maxSerial = apps.reduce((max, a) => {
      const m = a.ref.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 100);
    let importedCount = 0;
    const skipped: string[] = [];

    for (const row of rows) {
      const mob = normalizePhone(row.mobile || '');
      const nameBn = String(row.nameBn || row.nameEn || '').trim();
      if (!nameBn || mob.length !== 11) {
        skipped.push(nameBn || row.mobile || 'অসম্পূর্ণ তথ্য');
        continue;
      }
      const course = courses.find((c) => c.id === row.courseId) || courses[0];
      const prefix = course?.codePrefix || 'DBP';
      maxSerial += 1;
      const newRef = `${prefix}-${maxSerial}`;
      const newApp: ApplicationRecord = {
        ref: newRef,
        timestamp: new Date().toISOString(),
        nameBn,
        nameEn: String(row.nameEn || nameBn).trim(),
        profession: 'শিক্ষার্থী',
        dob: '2000-01-01',
        gender: String(row.gender || 'পুরুষ').trim(),
        nid: String(row.nid || '').replace(/[^0-9]/g, ''),
        maritalStatus: 'অবিবাহিত',
        religion: 'ইসলাম',
        nationality: 'বাংলাদেশী',
        mobile: mob,
        gMobile: mob,
        fnameBn: String(row.fatherNameBn || '').trim(),
        fnameEn: '',
        fProf: '',
        mnameBn: '',
        mnameEn: '',
        district: String(row.district || 'সিলেট').trim(),
        upazila: 'ফেঞ্চুগঞ্জ',
        postOffice: 'ফেঞ্চুগঞ্জ',
        area: '',
        sameAsPresent: true,
        edu: String(row.education || 'এসএসসি').trim(),
        inst: '',
        hasPassport: 'না',
        passportNo: '',
        prevTraining: 'না',
        brtaLicense: 'না',
        shift: String(row.shift || 'সকাল').trim(),
        batch: String(row.batch || 'আমদানি ব্যাচ').trim(),
        courseId: course?.id || 'driving-auto',
        courseName: course?.titleBn || 'ড্রাইভিং উইথ অটোমেকানিক্স',
        appStatus: 'নির্বাচিত',
        traineeStatus: 'প্রশিক্ষণরত',
      };
      apps.unshift(newApp);
      importedCount += 1;
    }

    writeJsonStore(APPS_FILE, apps);
    appendActivityLog('বাল্ক ইমপোর্ট', 'শিক্ষার্থী ইমপোর্ট সম্পন্ন', `মোট ${importedCount} জন যুক্ত, ${skipped.length} বাদ`);
    res.json({ status: 'success', importedCount, skippedCount: skipped.length, skipped: skipped.slice(0, 20) });
  });

  // ---------------- ADMIN: DATA BACKUP, RESTORE, FRESH RESET & MISSING DELETES ----------------
  const MANAGEABLE_DATA_STORES: Record<string, { file: string; labelBn: string; group: 'records' | 'catalog' | 'logs' }> = {
    applications: { file: APPS_FILE, labelBn: 'ভর্তি আবেদন', group: 'records' },
    payments: { file: PAYMENTS_FILE, labelBn: 'পেমেন্ট রেকর্ড', group: 'records' },
    moneyReceipts: { file: MONEY_RECEIPTS_FILE, labelBn: 'মানি রিসিট', group: 'records' },
    expenses: { file: EXPENSES_FILE, labelBn: 'খরচ / ভাউচার', group: 'records' },
    scholarships: { file: SCHOLARSHIPS_FILE, labelBn: 'বৃত্তি ও ফি মওকুফ', group: 'records' },
    attendance: { file: ATTENDANCE_FILE, labelBn: 'হাজিরা রেকর্ড', group: 'records' },
    marks: { file: MARKS_FILE, labelBn: 'কোর্স মার্ক ও রেজাল্ট', group: 'records' },
    admissionResults: { file: ADMISSION_RESULTS_FILE, labelBn: 'ভর্তি পরীক্ষার রেজাল্ট', group: 'records' },
    admissionNotices: { file: ADMISSION_NOTICES_FILE, labelBn: 'ভর্তি নোটিশ শীট', group: 'records' },
    certificates: { file: CERTIFICATES_FILE, labelBn: 'সনদপত্র', group: 'records' },
    certRequests: { file: CERT_REQUESTS_FILE, labelBn: 'ডুপ্লিকেট সনদ আবেদন', group: 'records' },
    tickets: { file: TICKETS_FILE, labelBn: 'হেল্পডেস্ক টিকেট', group: 'records' },
    feedback: { file: FEEDBACK_FILE, labelBn: 'মতামত ও অভিযোগ', group: 'records' },
    jobApplications: { file: JOB_APPS_FILE, labelBn: 'চাকরির আবেদন', group: 'records' },
    employerRequests: { file: EMPLOYER_REQ_FILE, labelBn: 'নিয়োগদাতা রিকোয়েস্ট', group: 'records' },
    studentProfiles: { file: STUDENT_PROFILES_FILE, labelBn: 'স্টুডেন্ট প্রোফাইল', group: 'records' },
    staffAttendance: { file: STAFF_ATTENDANCE_FILE, labelBn: 'স্টাফ হাজিরা', group: 'records' },
    staffSalaries: { file: STAFF_SALARIES_FILE, labelBn: 'স্টাফ বেতন', group: 'records' },
    alumni: { file: ALUMNI_FILE, labelBn: 'অ্যালামনাই তালিকা', group: 'records' },
    mfsIntents: { file: MFS_INTENTS_FILE, labelBn: 'MFS পেমেন্ট ইন্টেন্ট', group: 'records' },
    mfsStatements: { file: MFS_STATEMENTS_FILE, labelBn: 'MFS স্টেটমেন্ট', group: 'records' },
    courses: { file: COURSES_FILE, labelBn: 'কোর্স / ট্রেড', group: 'catalog' },
    batches: { file: BATCHES_FILE, labelBn: 'ভর্তি ব্যাচ', group: 'catalog' },
    notices: { file: NOTICES_FILE, labelBn: 'নোটিশ বোর্ড', group: 'catalog' },
    events: { file: EVENTS_FILE, labelBn: 'ইভেন্ট ক্যালেন্ডার', group: 'catalog' },
    routines: { file: ROUTINES_FILE, labelBn: 'ক্লাস রুটিন', group: 'catalog' },
    exams: { file: EXAMS_FILE, labelBn: 'পরীক্ষার সময়সূচি', group: 'catalog' },
    jobs: { file: JOBS_FILE, labelBn: 'জব পোস্টিং', group: 'catalog' },
    jobCirculars: { file: JOB_CIRCULARS_FILE, labelBn: 'জব সার্কুলার', group: 'catalog' },
    faculty: { file: FACULTY_FILE, labelBn: 'প্রশিক্ষক ও স্টাফ ডিরেক্টরি', group: 'catalog' },
    smsLogs: { file: SMS_LOGS_FILE, labelBn: 'SMS লগ', group: 'logs' },
    emailLogs: { file: EMAIL_LOGS_FILE, labelBn: 'ইমেইল লগ', group: 'logs' },
    internalMail: { file: INTERNAL_MAIL_FILE, labelBn: 'অভ্যন্তরীণ মেইল', group: 'logs' },
    activityLogs: { file: ACTIVITY_LOGS_FILE, labelBn: 'অ্যাক্টিভিটি অডিট লগ', group: 'logs' },
  };

  function markFreshResetActive(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(path.join(DATA_DIR, '.fresh_reset'), new Date().toISOString(), 'utf8');
    } catch {
      // Non-fatal marker error
    }
  }

  function readArrayStoreSafe(filePath: string): unknown[] {
    if (!fs.existsSync(filePath)) return [];
    const data = readJsonStore<unknown>(filePath, () => []);
    return Array.isArray(data) ? data : [];
  }

  app.get('/api/admin/data-counts', requireAdminAuth, requireRoles('super_admin'), (_req, res) => {
    const stores = Object.entries(MANAGEABLE_DATA_STORES).map(([key, meta]) => ({
      key,
      labelBn: meta.labelBn,
      group: meta.group,
      count: readArrayStoreSafe(meta.file).length,
    }));
    res.json({
      status: 'success',
      freshResetActive: fs.existsSync(path.join(DATA_DIR, '.fresh_reset')),
      totalRecords: stores.reduce((sum, s) => sum + s.count, 0),
      stores,
    });
  });

  app.post('/api/admin/clear-collection', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const body = (req.body || {}) as { key?: unknown; keys?: unknown };
    const requestedKeys: string[] = [];
    if (typeof body.key === 'string' && body.key.trim()) {
      requestedKeys.push(body.key.trim());
    }
    if (Array.isArray(body.keys)) {
      for (const k of body.keys) {
        if (typeof k === 'string' && k.trim()) requestedKeys.push(k.trim());
      }
    }
    const validKeys = Array.from(new Set(requestedKeys)).filter((k) =>
      Object.prototype.hasOwnProperty.call(MANAGEABLE_DATA_STORES, k)
    );
    if (validKeys.length === 0) {
      res.status(400).json({ status: 'error', message: 'বৈধ ডেটা সংগ্রহ নির্বাচন করুন।' });
      return;
    }

    const cleared: Record<string, number> = {};
    for (const key of validKeys) {
      const meta = MANAGEABLE_DATA_STORES[key];
      const before = readArrayStoreSafe(meta.file).length;
      writeJsonStore(meta.file, []);
      if (key === 'applications') {
        upstreamCache.clear();
      }
      cleared[key] = before;
    }
    markFreshResetActive();

    const clearedTotal = Object.values(cleared).reduce((a, b) => a + b, 0);
    if (!validKeys.includes('activityLogs')) {
      appendActivityLog(
        'ডেটা রিসেট',
        'সংগ্রহ মুছে ফেলা হয়েছে',
        `${validKeys.join(', ')} (মোট ${clearedTotal}টি রেকর্ড)`,
        req.adminSession?.displayName || 'Admin',
        req.adminSession?.role || 'super_admin'
      );
    }

    res.json({
      status: 'success',
      cleared,
      clearedTotal,
      message: `মোট ${clearedTotal}টি রেকর্ড স্থায়ীভাবে মুছে ফেলা হয়েছে।`,
    });
  });

  app.post('/api/admin/fresh-reset', requireAdminAuth, requireRoles('super_admin'), (req: AdminAuthRequest, res) => {
    const body = (req.body || {}) as { mode?: unknown; keys?: unknown };
    const mode = body.mode === 'all' ? 'all' : body.mode === 'custom' ? 'custom' : 'demo_records';
    let targetKeys: string[];
    if (mode === 'all') {
      targetKeys = Object.keys(MANAGEABLE_DATA_STORES);
    } else if (mode === 'custom' && Array.isArray(body.keys)) {
      targetKeys = Array.from(
        new Set(
          body.keys
            .filter((k): k is string => typeof k === 'string')
            .filter((k) => Object.prototype.hasOwnProperty.call(MANAGEABLE_DATA_STORES, k))
        )
      );
    } else {
      targetKeys = Object.entries(MANAGEABLE_DATA_STORES)
        .filter(([, meta]) => meta.group !== 'catalog')
        .map(([k]) => k);
    }

    if (targetKeys.length === 0) {
      res.status(400).json({ status: 'error', message: 'মুছে ফেলার জন্য অন্তত একটি সংগ্রহ নির্বাচন করুন।' });
      return;
    }

    const cleared: Record<string, number> = {};
    for (const key of targetKeys) {
      const meta = MANAGEABLE_DATA_STORES[key];
      const before = readArrayStoreSafe(meta.file).length;
      writeJsonStore(meta.file, []);
      if (key === 'applications') {
        upstreamCache.clear();
      }
      cleared[key] = before;
    }
    markFreshResetActive();

    const clearedTotal = Object.values(cleared).reduce((a, b) => a + b, 0);
    if (!targetKeys.includes('activityLogs')) {
      appendActivityLog(
        'ফ্রেশ রিসেট',
        mode === 'all' ? 'সম্পূর্ণ সিস্টেম রিসেট' : 'ডেমো ডেটা রিসেট',
        `মোট ${targetKeys.length}টি সংগ্রহ থেকে ${clearedTotal}টি রেকর্ড মুছে ফেলা হয়েছে।`,
        req.adminSession?.displayName || 'Admin',
        req.adminSession?.role || 'super_admin'
      );
    }

    res.json({
      status: 'success',
      mode,
      cleared,
      clearedCollections: targetKeys.length,
      clearedTotal,
      message: `${targetKeys.length}টি সংগ্রহ থেকে মোট ${clearedTotal}টি রেকর্ড মুছে সম্পূর্ণ ফ্রেশ করা হয়েছে।`,
    });
  });

  app.delete('/api/admin/payments/:id', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '').trim();
    const payments = readJsonStore(PAYMENTS_FILE, () => [] as PaymentRecord[]);
    const next = payments.filter((p) => p.id !== id && p.trxId !== id);
    if (next.length === payments.length) {
      res.status(404).json({ status: 'error', message: 'পেমেন্ট রেকর্ড পাওয়া যায়নি।' });
      return;
    }
    writeJsonStore(PAYMENTS_FILE, next);
    markFreshResetActive();
    appendActivityLog(
      'পেমেন্ট',
      'পেমেন্ট রেকর্ড মুছে ফেলা',
      `ID: ${id}`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', deletedId: id, payments: next });
  });

  app.delete('/api/admin/money-receipts/:id', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const id = String(req.params.id || '').trim();
    const receipts = readJsonStore(MONEY_RECEIPTS_FILE, () => [] as MoneyReceiptRecord[]);
    const next = receipts.filter((r) => r.id !== id && r.receiptNo !== id);
    if (next.length === receipts.length) {
      res.status(404).json({ status: 'error', message: 'মানি রিসিট পাওয়া যায়নি।' });
      return;
    }
    writeJsonStore(MONEY_RECEIPTS_FILE, next);
    appendActivityLog(
      'মানি রিসিট',
      'রিসিট মুছে ফেলা',
      `ID: ${id}`,
      req.adminSession?.displayName || 'Admin',
      req.adminSession?.role || 'super_admin'
    );
    res.json({ status: 'success', deletedId: id });
  });

  app.delete('/api/admin/activity-logs', requireAdminAuth, requireRoles('super_admin'), (_req, res) => {
    writeJsonStore(ACTIVITY_LOGS_FILE, []);
    res.json({ status: 'success', message: 'সকল অডিট লগ মুছে ফেলা হয়েছে।' });
  });

  app.get('/api/admin/backup', requireAdminAuth, requireRoles('super_admin'), (_req, res) => {
    const data: Record<string, unknown> = {};
    for (const [key, meta] of Object.entries(MANAGEABLE_DATA_STORES)) {
      data[key] = readArrayStoreSafe(meta.file);
    }
    data.settings = readJsonStore(SETTINGS_FILE, getSeedSettings);
    const snapshot = {
      exportedAt: new Date().toISOString(),
      version: '3.0',
      data,
    };
    appendActivityLog('ব্যাকআপ', 'সম্পূর্ণ ডেটা ব্যাকআপ ডাউনলোড', 'সিস্টেম স্ন্যাপশট এক্সপোর্ট হয়েছে।');
    res.json({ status: 'success', snapshot });
  });

  app.post('/api/admin/restore', requireAdminAuth, requireRoles('super_admin'), (req, res) => {
    const payload = (req.body || {}) as { data?: Record<string, unknown> };
    const data = payload.data;
    if (!data || typeof data !== 'object') {
      res.status(400).json({ status: 'error', message: 'বৈধ ব্যাকআপ JSON ফাইল দিন।' });
      return;
    }
    let restoredKeys = 0;
    for (const [key, meta] of Object.entries(MANAGEABLE_DATA_STORES)) {
      if (Array.isArray(data[key])) {
        writeJsonStore(meta.file, data[key]);
        if (key === 'applications') {
          upstreamCache.clear();
        }
        restoredKeys += 1;
      }
    }
    if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
      writeJsonStore(SETTINGS_FILE, { ...DEFAULT_SITE_SETTINGS, ...(data.settings as object) });
      restoredKeys += 1;
    }
    appendActivityLog('ব্যাকআপ', 'ডেটা রিস্টোর সম্পন্ন', `${restoredKeys}টি সংগ্রহ সফলভাবে পুনরুদ্ধার হয়েছে।`);
    res.json({ status: 'success', restoredKeys });
  });

  // ---------------- EVENT CALENDAR (PUBLIC NON-SENSITIVE + ADMIN) ----------------
  app.get('/api/events', (_req, res) => {
    const events = readJsonStore(EVENTS_FILE, getSeedEvents)
      .slice()
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    res.json({ status: 'success', events });
  });

  app.get('/api/admin/events', requireAdminAuth, (_req, res) => {
    const events = readJsonStore(EVENTS_FILE, getSeedEvents)
      .slice()
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    res.json({ status: 'success', events });
  });

  app.post('/api/admin/events', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const b = (req.body || {}) as Partial<EventCalendarItem>;
    const title = String(b.title || '').trim();
    const eventDate = String(b.eventDate || '').trim();
    if (!title || !eventDate) {
      res.status(400).json({ status: 'error', message: 'ইভেন্টের শিরোনাম ও তারিখ দিন।' });
      return;
    }
    const allowedCats: EventCalendarItem['category'][] = ['পরীক্ষা', 'ভর্তি', 'ছুটি', 'কর্মশালা', 'জরুরি', 'সাধারণ'];
    const category: EventCalendarItem['category'] =
      b.category && allowedCats.includes(b.category) ? b.category : 'সাধারণ';
    const list = readJsonStore(EVENTS_FILE, getSeedEvents);
    const created: EventCalendarItem = {
      id: `evt-${Date.now()}`,
      title,
      eventDate,
      eventTime: String(b.eventTime || '').trim() || undefined,
      category,
      location: String(b.location || '').trim() || undefined,
      description: String(b.description || '').trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...list].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    writeJsonStore(EVENTS_FILE, next);
    appendActivityLog('ক্যালেন্ডার', 'নতুন ইভেন্ট যুক্ত', `${title} (${eventDate})`, req.adminSession?.username, req.adminSession?.role);
    res.json({ status: 'success', events: next });
  });

  app.delete('/api/admin/events/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(EVENTS_FILE, getSeedEvents).filter((e) => e.id !== id);
    writeJsonStore(EVENTS_FILE, next);
    res.json({ status: 'success', events: next });
  });

  // ---------------- EMAIL NOTIFICATION LOGS & QUEUE ----------------
  app.get('/api/admin/email-logs', requireAdminAuth, (_req, res) => {
    const logs = readJsonStore(EMAIL_LOGS_FILE, getSeedEmailLogs);
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    res.json({ status: 'success', logs, smtpConfigured });
  });

  app.post('/api/admin/email/send', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const b = (req.body || {}) as {
      toEmail?: string;
      recipientName?: string;
      recipientRef?: string;
      subject?: string;
      body?: string;
      eventType?: EmailLogRecord['eventType'];
    };
    const toEmail = String(b.toEmail || '').trim();
    const subject = String(b.subject || '').trim();
    const body = String(b.body || '').trim();
    if (!toEmail || !toEmail.includes('@') || !subject || !body) {
      res.status(400).json({ status: 'error', message: 'সঠিক ইমেইল, বিষয় ও বার্তা লিখুন।' });
      return;
    }
    const log = appendEmailLog({
      toEmail,
      recipientName: String(b.recipientName || toEmail).trim(),
      recipientRef: b.recipientRef,
      subject,
      body,
      eventType: b.eventType || 'manual',
    });
    appendActivityLog('যোগাযোগ', 'ইমেইল লগ/প্রেরণ', `${toEmail} — ${subject}`, req.adminSession?.username, req.adminSession?.role);
    res.json({
      status: 'success',
      log,
      logs: readJsonStore(EMAIL_LOGS_FILE, getSeedEmailLogs),
    });
  });

  // ---------------- ALUMNI MANAGEMENT ----------------
  app.get('/api/admin/alumni', requireAdminAuth, (_req, res) => {
    const alumni = readJsonStore(ALUMNI_FILE, getSeedAlumni);
    res.json({ status: 'success', alumni });
  });

  app.post('/api/admin/alumni', requireAdminAuth, (req: AdminAuthRequest, res) => {
    const b = (req.body || {}) as Partial<AlumniRecord>;
    const nameBn = String(b.nameBn || '').trim();
    const traineeRef = normalizeRef(String(b.traineeRef || ''));
    const mobile = normalizePhone(String(b.mobile || ''));
    if (!nameBn || !traineeRef) {
      res.status(400).json({ status: 'error', message: 'প্রশিক্ষণার্থীর নাম ও রোল নম্বর দিন।' });
      return;
    }
    const list = readJsonStore(ALUMNI_FILE, getSeedAlumni);
    const created: AlumniRecord = {
      id: `alm-${Date.now()}`,
      traineeRef,
      nameBn,
      courseName: String(b.courseName || '').trim(),
      batch: String(b.batch || '').trim(),
      graduationYear: String(b.graduationYear || new Date().getFullYear()).trim(),
      mobile,
      email: String(b.email || '').trim() || undefined,
      currentRole: String(b.currentRole || 'কর্মরত').trim(),
      companyName: String(b.companyName || '').trim(),
      workLocation: String(b.workLocation || 'বাংলাদেশ').trim(),
      monthlyIncome: String(b.monthlyIncome || '').trim() || undefined,
      notes: String(b.notes || '').trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...list];
    writeJsonStore(ALUMNI_FILE, next);
    appendActivityLog('অ্যালামনাই', 'অ্যালামনাই যুক্ত', `${traineeRef} — ${nameBn}`, req.adminSession?.username, req.adminSession?.role);
    res.json({ status: 'success', alumni: next });
  });

  app.delete('/api/admin/alumni/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '');
    const next = readJsonStore(ALUMNI_FILE, getSeedAlumni).filter((a) => a.id !== id);
    writeJsonStore(ALUMNI_FILE, next);
    res.json({ status: 'success', alumni: next });
  });

  // =========================================================================
  // INTERNAL PORTAL EMAIL & MESSAGING SYSTEM (Zero Third-Party / 100% Free)
  // Accessible to Admin, Staff, Trainers, and Students via unified Bearer auth
  // =========================================================================
  interface PortalMailAuthUser extends MailParticipant {
    allowedCourseIds: string[];
    allowedBatchIds: string[];
  }

  interface PortalMailRequest extends Request {
    mailUser?: PortalMailAuthUser;
  }

  function getSeedInternalMail(): InternalMailMessage[] {
    const nowIso = new Date().toISOString();
    const adminSender: MailParticipant = {
      id: 'admin:super_admin',
      kind: 'admin',
      displayName: 'প্রধান অ্যাডমিন (অফিস)',
      internalAddress: buildInternalAddress('admin', 'admin'),
      roleLabelBn: 'প্রধান অ্যাডমিন',
    };
    return [
      {
        id: 'mail-seed-welcome-1',
        threadId: 'thread-seed-welcome-1',
        subject: 'ফেঞ্চুগঞ্জ টিটিসি অভ্যন্তরীণ মেইল সিস্টেমে স্বাগতম',
        body: [
          'আসসালামু আলাইকুম,',
          '',
          'পোর্টালের নিজস্ব অভ্যন্তরীণ ই-মেইল ও মেসেজিং সিস্টেম চালু করা হয়েছে। কোনো পেইড থার্ড-পার্টি সেবা ছাড়াই অ্যাডমিন, স্টাফ, প্রশিক্ষক এবং শিক্ষার্থীরা এখান থেকে সরাসরি পরস্পরের সাথে নিরাপদ বার্তা ও ফাইল আদান-প্রদান করতে পারবেন।',
          '',
          '• ইনবক্স, প্রেরিত, খসড়া, তারকাচিহ্নিত, আর্কাইভ ও ট্র্যাশ ফোল্ডার সুবিধা রয়েছে।',
          '• অ্যাডমিন ও প্রশিক্ষকরা অনুমোদিত কোর্স/ব্যাচের শিক্ষার্থীদের একসাথে নোটিশ পাঠাতে পারবেন।',
          '• প্রতিটি বার্তার পঠন/মুছে ফেলার অবস্থা ব্যবহারকারীভেদে সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকে।',
          '',
          'শুভেচ্ছান্তে,',
          'প্রশাসন বিভাগ, ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র।',
        ].join('\n'),
        label: 'অফিশিয়াল নোটিশ',
        sender: adminSender,
        recipients: [],
        broadcastLabel: 'পোর্টাল স্বাগত বার্তা',
        isDraft: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        senderState: makeDefaultRecipientState(true),
        recipientStates: {},
      },
    ];
  }

  function resolveMailUserFromRequest(req: Request): PortalMailAuthUser | null {
    const token = getBearerToken(req);
    if (!token) return null;

    // 1. Check dedicated trainer portal token
    const trainerParsed = parseTrainerToken(token);
    if (trainerParsed) {
      const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
      const live = accounts.find((a) => a.id === trainerParsed.accountId);
      if (!live || !live.active) return null;
      const scope = resolveTrainerCourseScope(
        live,
        readJsonStore(COURSES_FILE, getSeedCourses),
        readJsonStore(FACULTY_FILE, getSeedFaculty),
        readJsonStore(BATCHES_FILE, getSeedBatches)
      );
      return {
        id: `staff:${live.id}`,
        kind: live.role === 'super_admin' ? 'admin' : live.role === 'trainer' ? 'trainer' : 'staff',
        displayName: scope.linkedFaculty?.nameBn || live.displayName,
        internalAddress: buildInternalAddress(
          live.role === 'super_admin' ? 'admin' : live.role === 'trainer' ? 'trainer' : 'staff',
          live.username
        ),
        roleLabelBn: getRoleLabelBn(live.role),
        allowedCourseIds: scope.allowedCourseIds,
        allowedBatchIds: scope.allowedBatchIds,
      };
    }

    // 2. Check admin / staff token
    const adminSession = parseAdminToken(token);
    if (adminSession) {
      const isFirebaseOrSuperAdmin =
        adminSession.authProvider === 'firebase' ||
        adminSession.role === 'super_admin' ||
        !adminSession.username ||
        adminSession.username === 'admin';
      if (isFirebaseOrSuperAdmin) {
        return {
          id: 'admin:super_admin',
          kind: 'admin',
          displayName: adminSession.displayName || 'প্রধান অ্যাডমিন (অফিস)',
          internalAddress: buildInternalAddress('admin', 'admin'),
          roleLabelBn: 'প্রধান অ্যাডমিন',
          allowedCourseIds: [],
          allowedBatchIds: [],
        };
      }
      const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts);
      const live = accounts.find(
        (a) => a.username.toLowerCase() === adminSession.username.toLowerCase()
      );
      if (!live || !live.active) return null;
      const scope = resolveTrainerCourseScope(
        live,
        readJsonStore(COURSES_FILE, getSeedCourses),
        readJsonStore(FACULTY_FILE, getSeedFaculty),
        readJsonStore(BATCHES_FILE, getSeedBatches)
      );
      const kind =
        live.role === 'super_admin' ? 'admin' : live.role === 'trainer' ? 'trainer' : 'staff';
      return {
        id: `staff:${live.id}`,
        kind,
        displayName: scope.linkedFaculty?.nameBn || live.displayName,
        internalAddress: buildInternalAddress(kind, live.username),
        roleLabelBn: getRoleLabelBn(live.role),
        allowedCourseIds: scope.allowedCourseIds,
        allowedBatchIds: scope.allowedBatchIds,
      };
    }

    // 3. Check student token
    const studentSession = verifyStudentToken(token);
    if (studentSession) {
      const mobile = normalizePhone(studentSession.mobile);
      const profiles = readJsonStore(STUDENT_PROFILES_FILE, (): StudentProfile[] => []);
      const profile = profiles.find((p) => normalizePhone(p.mobile) === mobile);
      const apps = readJsonStore(APPS_FILE, getSeedApplications);
      const matchedApp = apps.find((a) => normalizePhone(a.mobile) === mobile);
      const displayName =
        profile?.nameBn || matchedApp?.nameBn || `শিক্ষার্থী (${mobile.slice(-4)})`;
      const addrId = matchedApp?.ref || profile?.linkedRoll || `s${mobile.slice(-6)}`;
      return {
        id: `student:${mobile}`,
        kind: 'student',
        displayName,
        internalAddress: buildInternalAddress('student', addrId),
        roleLabelBn: 'প্রশিক্ষণার্থী / আবেদনকারী',
        allowedCourseIds: [],
        allowedBatchIds: [],
      };
    }

    return null;
  }

  function requirePortalMailAuth(
    req: PortalMailRequest,
    res: Response,
    next: NextFunction
  ): void {
    const user = resolveMailUserFromRequest(req);
    if (!user) {
      res.status(401).json({
        status: 'error',
        message: 'অভ্যন্তরীণ মেইল ব্যবহার করতে অনুগ্রহ করে লগইন করুন।',
      });
      return;
    }
    req.mailUser = user;
    next();
  }

  function buildStudentMailParticipants(): Array<{
    participant: MailParticipant;
    courseId?: string;
    courseName?: string;
    batchId?: string;
    batchTitle?: string;
    ref?: string;
  }> {
    const map = new Map<
      string,
      {
        participant: MailParticipant;
        courseId?: string;
        courseName?: string;
        batchId?: string;
        batchTitle?: string;
        ref?: string;
      }
    >();
    const apps = readJsonStore(APPS_FILE, getSeedApplications);
    for (const app of apps) {
      const mobile = normalizePhone(app.mobile);
      if (!mobile || mobile.length < 10) continue;
      const uid = `student:${mobile}`;
      if (!map.has(uid)) {
        map.set(uid, {
          participant: {
            id: uid,
            kind: 'student',
            displayName: app.nameBn || app.nameEn || `শিক্ষার্থী (${mobile.slice(-4)})`,
            internalAddress: buildInternalAddress('student', app.ref || `s${mobile.slice(-6)}`),
            roleLabelBn: 'প্রশিক্ষণার্থী',
          },
          courseId: app.courseId,
          courseName: app.courseName,
          batchId: app.batchId,
          batchTitle: app.batch,
          ref: app.ref,
        });
      }
    }
    const profiles = readJsonStore(STUDENT_PROFILES_FILE, (): StudentProfile[] => []);
    for (const prof of profiles) {
      const mobile = normalizePhone(prof.mobile);
      if (!mobile || mobile.length < 10) continue;
      const uid = `student:${mobile}`;
      if (!map.has(uid)) {
        map.set(uid, {
          participant: {
            id: uid,
            kind: 'student',
            displayName: prof.nameBn || prof.nameEn || `শিক্ষার্থী (${mobile.slice(-4)})`,
            internalAddress: buildInternalAddress('student', prof.linkedRoll || `s${mobile.slice(-6)}`),
            roleLabelBn: 'আবেদনকারী',
          },
          ref: prof.linkedRoll,
        });
      }
    }
    return Array.from(map.values());
  }

  function buildStaffMailParticipants(): MailParticipant[] {
    const list: MailParticipant[] = [
      {
        id: 'admin:super_admin',
        kind: 'admin',
        displayName: 'প্রধান অ্যাডমিন (অফিস)',
        internalAddress: buildInternalAddress('admin', 'admin'),
        roleLabelBn: 'প্রধান অ্যাডমিন',
      },
    ];
    const accounts = readJsonStore(STAFF_ACCOUNTS_FILE, getSeedStaffAccounts).filter((a) => a.active);
    const faculty = readJsonStore(FACULTY_FILE, getSeedFaculty);
    for (const acc of accounts) {
      const linked = acc.facultyId ? faculty.find((f) => f.id === acc.facultyId) : undefined;
      const kind =
        acc.role === 'super_admin' ? 'admin' : acc.role === 'trainer' ? 'trainer' : 'staff';
      list.push({
        id: `staff:${acc.id}`,
        kind,
        displayName: linked?.nameBn || acc.displayName,
        internalAddress: buildInternalAddress(kind, acc.username),
        roleLabelBn: linked?.designation ? `${linked.designation} (${getRoleLabelBn(acc.role)})` : getRoleLabelBn(acc.role),
      });
    }
    return list;
  }

  function buildMailDirectoryForUser(me: PortalMailAuthUser): InternalMailDirectoryEntry[] {
    const entries: InternalMailDirectoryEntry[] = [];
    const staffList = buildStaffMailParticipants();
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);

    // Everyone can message Admin, active Staff, and Trainers (except self)
    for (const s of staffList) {
      if (s.id === me.id) continue;
      // Hide private operator/accountant accounts? Keep office staff visible to admin/trainers,
      // and show admin + trainers (+ office support staff) cleanly with NO private phone/email
      if (me.kind === 'student' && s.kind === 'staff') continue;
      entries.push({
        id: s.id,
        kind: s.kind,
        displayName: s.displayName,
        internalAddress: s.internalAddress,
        roleLabelBn: s.roleLabelBn,
      });
    }

    if (me.kind === 'student') {
      return entries;
    }

    // Broadcast groups for Admin/Staff/Trainers
    entries.push({
      id: 'broadcast:all_trainers',
      kind: 'broadcast',
      displayName: 'সকল সক্রিয় প্রশিক্ষক',
      internalAddress: 'all-trainers@fenchuganjttc.internal',
      roleLabelBn: 'গ্রুপ বার্তা',
      broadcastType: 'all_trainers',
    });

    if (me.kind === 'admin' || me.kind === 'staff') {
      entries.push({
        id: 'broadcast:all_staff',
        kind: 'broadcast',
        displayName: 'সকল স্টাফ, অপারেটর ও প্রশিক্ষক',
        internalAddress: 'all-staff@fenchuganjttc.internal',
        roleLabelBn: 'গ্রুপ বার্তা',
        broadcastType: 'all_staff',
      });
      entries.push({
        id: 'broadcast:all_students',
        kind: 'broadcast',
        displayName: 'সকল শিক্ষার্থী ও আবেদনকারী',
        internalAddress: 'all-students@fenchuganjttc.internal',
        roleLabelBn: 'গ্রুপ বার্তা',
        broadcastType: 'all_students',
      });
    }

    const visibleCourses =
      me.kind === 'trainer'
        ? courses.filter((c) => me.allowedCourseIds.includes(c.id))
        : courses;
    for (const c of visibleCourses) {
      entries.push({
        id: `broadcast:course:${c.id}`,
        kind: 'broadcast',
        displayName: `কোর্স: ${c.titleBn}`,
        internalAddress: `${c.codePrefix.toLowerCase()}@course.fenchuganjttc.internal`,
        roleLabelBn: 'কোর্সভিত্তিক গ্রুপ',
        subtitle: `এই কোর্সের সকল শিক্ষার্থী`,
        broadcastType: 'course_students',
        targetId: c.id,
      });
    }

    const visibleBatches =
      me.kind === 'trainer'
        ? batches.filter((b) => me.allowedBatchIds.includes(b.id) || me.allowedCourseIds.includes(b.courseId))
        : batches;
    for (const b of visibleBatches) {
      entries.push({
        id: `broadcast:batch:${b.id}`,
        kind: 'broadcast',
        displayName: `ব্যাচ: ${b.title} (${b.courseName})`,
        internalAddress: `${(b.batchCode || b.id).toLowerCase()}@batch.fenchuganjttc.internal`,
        roleLabelBn: 'ব্যাচভিত্তিক গ্রুপ',
        broadcastType: 'batch_students',
        targetId: b.id,
      });
    }

    // Individual student directory (strictly scoped for trainers; NO raw mobile/NID exposed!)
    const allStudents = buildStudentMailParticipants();
    const scopedStudents =
      me.kind === 'trainer'
        ? allStudents.filter(
            (st) =>
              (st.courseId && me.allowedCourseIds.includes(st.courseId)) ||
              (st.batchId && me.allowedBatchIds.includes(st.batchId))
          )
        : allStudents;

    for (const st of scopedStudents.slice(0, 300)) {
      entries.push({
        id: st.participant.id,
        kind: 'student',
        displayName: st.participant.displayName,
        internalAddress: st.participant.internalAddress,
        roleLabelBn: st.participant.roleLabelBn,
        subtitle: [st.ref, st.courseName, st.batchTitle].filter(Boolean).join(' · ') || undefined,
      });
    }

    return entries;
  }

  function loadMessagesForMailUser(me: PortalMailAuthUser): InternalMailMessage[] {
    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    const welcome = messages.find((m) => m.id === 'mail-seed-welcome-1');
    if (
      welcome &&
      welcome.sender.id !== me.id &&
      !welcome.recipients.some((r) => r.id === me.id) &&
      !welcome.recipientStates[me.id]
    ) {
      welcome.recipients.push({
        id: me.id,
        kind: me.kind,
        displayName: me.displayName,
        internalAddress: me.internalAddress,
        roleLabelBn: me.roleLabelBn,
      });
      welcome.recipientStates[me.id] = makeDefaultRecipientState(false);
      writeJsonStore(INTERNAL_MAIL_FILE, messages);
    }
    return messages;
  }

  app.get('/api/mail/summary', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const messages = loadMessagesForMailUser(me);
    const counts = computeMailFolderCounts(messages, me.id);
    const { allowedCourseIds: _c, allowedBatchIds: _b, ...safeMe } = me;
    res.json({ status: 'success', me: safeMe, counts });
  });

  app.get('/api/mail/directory', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const directory = buildMailDirectoryForUser(me);
    res.json({ status: 'success', directory });
  });

  app.get('/api/mail/messages', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const folder = isValidMailFolder(req.query.folder);
    const q = String(req.query.q || '');
    const label = String(req.query.label || '');
    const unreadOnly = String(req.query.unreadOnly || '') === '1';
    const messages = loadMessagesForMailUser(me);
    const items = filterAndSortMailbox(messages, me.id, folder, { q, label, unreadOnly });
    const counts = computeMailFolderCounts(messages, me.id);
    res.json({ status: 'success', folder, items, counts });
  });

  app.get('/api/mail/threads/:threadId', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const threadId = String(req.params.threadId || '').trim();
    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    const threadItems = messages
      .filter((m) => m.threadId === threadId && isUserInMailMessage(m, me.id))
      .filter((m) => {
        const st = getParticipantMailState(m, me.id);
        return Boolean(st && !st.deletedPermanently);
      })
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((m) => ({
        id: m.id,
        threadId: m.threadId,
        subject: m.subject,
        body: m.body,
        snippet: m.body.slice(0, 110),
        label: m.label,
        sender: m.sender,
        recipients: m.recipients,
        broadcastLabel: m.broadcastLabel,
        attachments: m.attachments,
        isDraft: m.isDraft,
        isSender: m.sender.id === me.id,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
        state: getParticipantMailState(m, me.id)!,
        threadCount: 1,
      }));
    if (threadItems.length === 0) {
      res.status(404).json({ status: 'error', message: 'বার্তা সূত্রটি পাওয়া যায়নি।' });
      return;
    }
    res.json({ status: 'success', messages: threadItems });
  });

  app.post('/api/mail/send', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const b = (req.body || {}) as {
      draftId?: string;
      threadId?: string;
      recipientIds?: string[];
      subject?: string;
      body?: string;
      label?: string;
      isDraft?: boolean;
      attachments?: unknown;
    };

    const isDraft = Boolean(b.isDraft);
    const subject = String(b.subject || '').trim().slice(0, MAX_MAIL_SUBJECT_LEN);
    const body = String(b.body || '').trim().slice(0, MAX_MAIL_BODY_LEN);
    const label = normalizeMailLabel(b.label);
    const attachments = sanitizeMailAttachments(b.attachments);

    if (!isDraft && (!subject || !body)) {
      res.status(400).json({
        status: 'error',
        message: 'বার্তা পাঠানোর জন্য বিষয় এবং মূল বার্তা অবশ্যই লিখুন।',
      });
      return;
    }

    const requestedIds = Array.isArray(b.recipientIds)
      ? Array.from(new Set(b.recipientIds.map((r) => String(r).trim()).filter(Boolean)))
      : [];

    if (!isDraft && requestedIds.length === 0) {
      res.status(400).json({
        status: 'error',
        message: 'কমপক্ষে একজন প্রাপক বা গ্রুপ নির্বাচন করুন।',
      });
      return;
    }

    if (me.kind === 'student' && requestedIds.length > MAX_STUDENT_RECIPIENTS) {
      res.status(400).json({
        status: 'error',
        message: `একবারে সর্বোচ্চ ${MAX_STUDENT_RECIPIENTS} জনকে বার্তা পাঠানো যাবে।`,
      });
      return;
    }

    const directory = buildMailDirectoryForUser(me);
    const dirMap = new Map(directory.map((d) => [d.id, d]));
    const staffList = buildStaffMailParticipants();
    const allStudents = buildStudentMailParticipants();
    const courses = readJsonStore(COURSES_FILE, getSeedCourses);
    const batches = readJsonStore(BATCHES_FILE, getSeedBatches);

    const resolvedRecipients = new Map<string, MailParticipant>();
    const broadcastLabels: string[] = [];

    for (const rid of requestedIds) {
      const dirEntry = dirMap.get(rid);
      if (!dirEntry) {
        if (!isDraft) {
          res.status(403).json({
            status: 'error',
            message: 'নির্বাচিত প্রাপকদের একজনকে বার্তা পাঠানোর অনুমতি আপনার নেই বা প্রাপকটি পাওয়া যায়নি।',
          });
          return;
        }
        continue;
      }

      if (dirEntry.kind === 'broadcast') {
        if (
          !canSenderUseBroadcast(
            me.kind,
            dirEntry.broadcastType,
            dirEntry.targetId,
            me.allowedCourseIds,
            me.allowedBatchIds
          )
        ) {
          res.status(403).json({
            status: 'error',
            message: 'এই গ্রুপে বার্তা পাঠানোর অনুমতি আপনার নেই।',
          });
          return;
        }
        broadcastLabels.push(dirEntry.displayName);

        if (dirEntry.broadcastType === 'all_trainers') {
          for (const s of staffList) {
            if (s.kind === 'trainer' && s.id !== me.id) resolvedRecipients.set(s.id, s);
          }
        } else if (dirEntry.broadcastType === 'all_staff') {
          for (const s of staffList) {
            if (s.id !== me.id) resolvedRecipients.set(s.id, s);
          }
        } else if (dirEntry.broadcastType === 'all_students') {
          for (const st of allStudents.slice(0, 500)) {
            resolvedRecipients.set(st.participant.id, st.participant);
          }
        } else if (dirEntry.broadcastType === 'course_students' && dirEntry.targetId) {
          const courseObj = courses.find((c) => c.id === dirEntry.targetId);
          for (const st of allStudents.slice(0, 500)) {
            if (
              st.courseId === dirEntry.targetId ||
              (courseObj && st.courseName === courseObj.titleBn)
            ) {
              resolvedRecipients.set(st.participant.id, st.participant);
            }
          }
        } else if (dirEntry.broadcastType === 'batch_students' && dirEntry.targetId) {
          const batchObj = batches.find((bt) => bt.id === dirEntry.targetId);
          for (const st of allStudents.slice(0, 500)) {
            if (
              st.batchId === dirEntry.targetId ||
              (batchObj && st.batchTitle === batchObj.title && (!batchObj.courseId || st.courseId === batchObj.courseId))
            ) {
              resolvedRecipients.set(st.participant.id, st.participant);
            }
          }
        }
      } else {
        resolvedRecipients.set(dirEntry.id, {
          id: dirEntry.id,
          kind: dirEntry.kind,
          displayName: dirEntry.displayName,
          internalAddress: dirEntry.internalAddress,
          roleLabelBn: dirEntry.roleLabelBn,
        });
      }
    }

    const recipients = Array.from(resolvedRecipients.values());
    if (!isDraft && recipients.length === 0) {
      res.status(400).json({
        status: 'error',
        message: 'নির্বাচিত গ্রুপ বা ঠিকানায় বর্তমানে কোনো সক্রিয় প্রাপক নেই।',
      });
      return;
    }

    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    const nowIso = new Date().toISOString();
    const { allowedCourseIds: _c, allowedBatchIds: _b, ...safeSender } = me;

    // Validate thread reply authorization (cannot inject into someone else's thread)
    let threadId = `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (b.threadId) {
      const existingThread = messages.some(
        (m) => m.threadId === b.threadId && isUserInMailMessage(m, me.id)
      );
      if (existingThread) {
        threadId = String(b.threadId);
      }
    }

    const recipientStates: Record<string, MailRecipientState> = {};
    for (const r of recipients) {
      recipientStates[r.id] = makeDefaultRecipientState(false);
    }

    const nextList = [...messages];
    let savedMsg: InternalMailMessage;

    if (b.draftId) {
      const dIdx = nextList.findIndex(
        (m) => m.id === b.draftId && m.sender.id === me.id && m.isDraft
      );
      if (dIdx >= 0) {
        savedMsg = {
          ...nextList[dIdx],
          subject: subject || '(বিষয়হীন খসড়া)',
          body,
          label,
          recipients,
          broadcastLabel: broadcastLabels.join(', ') || undefined,
          attachments: attachments.length > 0 ? attachments : nextList[dIdx].attachments,
          isDraft,
          updatedAt: nowIso,
          createdAt: isDraft ? nextList[dIdx].createdAt : nowIso,
          recipientStates,
        };
        nextList[dIdx] = savedMsg;
      } else {
        savedMsg = {
          id: `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          threadId,
          subject: subject || '(বিষয়হীন খসড়া)',
          body,
          label,
          sender: safeSender,
          recipients,
          broadcastLabel: broadcastLabels.join(', ') || undefined,
          attachments: attachments.length > 0 ? attachments : undefined,
          isDraft,
          createdAt: nowIso,
          updatedAt: nowIso,
          senderState: makeDefaultRecipientState(true),
          recipientStates,
        };
        nextList.unshift(savedMsg);
      }
    } else {
      savedMsg = {
        id: `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        threadId,
        subject: subject || '(বিষয়হীন খসড়া)',
        body,
        label,
        sender: safeSender,
        recipients,
        broadcastLabel: broadcastLabels.join(', ') || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        isDraft,
        createdAt: nowIso,
        updatedAt: nowIso,
        senderState: makeDefaultRecipientState(true),
        recipientStates,
      };
      nextList.unshift(savedMsg);
    }

    writeJsonStore(INTERNAL_MAIL_FILE, nextList);
    if (!isDraft && (me.kind === 'admin' || me.kind === 'staff' || me.kind === 'trainer')) {
      appendActivityLog(
        'অভ্যন্তরীণ মেইল',
        'বার্তা প্রেরণ',
        `${savedMsg.subject} → ${savedMsg.broadcastLabel || `${recipients.length} জন`}`,
        me.internalAddress,
        me.kind
      );
    }

    if (!isDraft && recipients.length > 0) {
      for (const r of recipients) {
        const destKind = r.kind === 'staff' ? 'admin' : r.kind;
        void dispatchPushToUserIds([r.id], 'internalMail', {
          title: `নতুন মেইল: ${savedMsg.sender.displayName}`,
          body: savedMsg.subject,
          url: getMailDestinationUrlForUserKind(destKind),
          tag: `mail-${savedMsg.id}`,
        });
      }
    }

    const counts = computeMailFolderCounts(nextList, me.id);
    res.json({
      status: 'success',
      message: isDraft ? 'খসড়া হিসেবে সংরক্ষিত হয়েছে।' : `${recipients.length} জন প্রাপকের কাছে বার্তা পাঠানো হয়েছে।`,
      mail: {
        id: savedMsg.id,
        threadId: savedMsg.threadId,
        isDraft: savedMsg.isDraft,
        recipientCount: recipients.length,
      },
      counts,
    });
  });

  app.patch('/api/mail/messages/:id/state', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const msgId = String(req.params.id || '');
    const b = (req.body || {}) as {
      read?: boolean;
      starred?: boolean;
      archived?: boolean;
      trashed?: boolean;
    };
    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    const idx = messages.findIndex((m) => m.id === msgId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'বার্তাটি পাওয়া যায়নি।' });
      return;
    }
    const msg = messages[idx];
    if (!isUserInMailMessage(msg, me.id)) {
      res.status(403).json({ status: 'error', message: 'এই বার্তায় অ্যাক্সেসের অনুমতি নেই।' });
      return;
    }
    const applyPatch = (st: MailRecipientState): MailRecipientState => ({
      ...st,
      read: typeof b.read === 'boolean' ? b.read : st.read,
      readAt: b.read === true ? st.readAt || new Date().toISOString() : st.readAt,
      starred: typeof b.starred === 'boolean' ? b.starred : st.starred,
      archived: typeof b.archived === 'boolean' ? b.archived : st.archived,
      trashed: typeof b.trashed === 'boolean' ? b.trashed : st.trashed,
    });

    if (msg.sender.id === me.id) {
      messages[idx] = {
        ...msg,
        senderState: applyPatch(msg.senderState || makeDefaultRecipientState(true)),
      };
    } else {
      const current = msg.recipientStates[me.id] || makeDefaultRecipientState(false);
      messages[idx] = {
        ...msg,
        recipientStates: {
          ...msg.recipientStates,
          [me.id]: applyPatch(current),
        },
      };
    }
    writeJsonStore(INTERNAL_MAIL_FILE, messages);
    const counts = computeMailFolderCounts(messages, me.id);
    const updatedState = getParticipantMailState(messages[idx], me.id);
    res.json({ status: 'success', state: updatedState, counts });
  });

  app.post('/api/mail/messages/bulk-state', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const b = (req.body || {}) as {
      ids?: string[];
      read?: boolean;
      archived?: boolean;
      trashed?: boolean;
    };
    const ids = Array.isArray(b.ids) ? new Set(b.ids.map((id) => String(id))) : new Set<string>();
    if (ids.size === 0) {
      res.status(400).json({ status: 'error', message: 'কোনো বার্তা নির্বাচন করা হয়নি।' });
      return;
    }
    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    let updatedCount = 0;
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (!ids.has(msg.id) || !isUserInMailMessage(msg, me.id)) continue;
      const patch = (st: MailRecipientState): MailRecipientState => ({
        ...st,
        read: typeof b.read === 'boolean' ? b.read : st.read,
        archived: typeof b.archived === 'boolean' ? b.archived : st.archived,
        trashed: typeof b.trashed === 'boolean' ? b.trashed : st.trashed,
      });
      if (msg.sender.id === me.id) {
        messages[i] = { ...msg, senderState: patch(msg.senderState || makeDefaultRecipientState(true)) };
      } else {
        messages[i] = {
          ...msg,
          recipientStates: {
            ...msg.recipientStates,
            [me.id]: patch(msg.recipientStates[me.id] || makeDefaultRecipientState(false)),
          },
        };
      }
      updatedCount++;
    }
    writeJsonStore(INTERNAL_MAIL_FILE, messages);
    res.json({ status: 'success', updatedCount, counts: computeMailFolderCounts(messages, me.id) });
  });

  app.delete('/api/mail/messages/:id', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const msgId = String(req.params.id || '');
    const messages = readJsonStore(INTERNAL_MAIL_FILE, getSeedInternalMail);
    const idx = messages.findIndex((m) => m.id === msgId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', message: 'বার্তাটি পাওয়া যায়নি।' });
      return;
    }
    const msg = messages[idx];
    if (!isUserInMailMessage(msg, me.id)) {
      res.status(403).json({ status: 'error', message: 'অনুমতি নেই।' });
      return;
    }
    if (msg.sender.id === me.id && msg.isDraft) {
      messages.splice(idx, 1);
    } else if (msg.sender.id === me.id) {
      messages[idx] = {
        ...msg,
        senderState: {
          ...(msg.senderState || makeDefaultRecipientState(true)),
          trashed: true,
          deletedPermanently: true,
        },
      };
    } else {
      messages[idx] = {
        ...msg,
        recipientStates: {
          ...msg.recipientStates,
          [me.id]: {
            ...(msg.recipientStates[me.id] || makeDefaultRecipientState(false)),
            trashed: true,
            deletedPermanently: true,
          },
        },
      };
    }
    writeJsonStore(INTERNAL_MAIL_FILE, messages);
    res.json({ status: 'success', counts: computeMailFolderCounts(messages, me.id) });
  });

  // --- Web Push Notification APIs ---
  app.get('/api/push/vapid-public-key', (_req, res) => {
    const vapid = getOrInitVapidConfig();
    if (!vapid) {
      res.json({ enabled: false, publicKey: '' });
      return;
    }
    res.json({ enabled: true, publicKey: vapid.publicKey });
  });

  app.get('/api/push/status', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const endpoint = String(req.query.endpoint || '').trim();
    const allSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);
    const mine = allSubs.filter((s) => s.userId === me.id);
    const matching = endpoint ? mine.find((s) => s.endpoint === endpoint) : mine[0];
    res.json({
      status: 'success',
      subscribed: Boolean(endpoint ? matching : mine.length > 0),
      deviceCount: mine.length,
      prefs: matching?.prefs || mine[0]?.prefs || { internalMail: true, admissionStatus: true },
    });
  });

  app.post('/api/push/subscribe', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const sanitized = sanitizePushSubscriptionPayload(req.body);
    if (!sanitized) {
      res.status(400).json({
        status: 'error',
        message: 'সঠিক এবং নিরাপদ HTTPS পুশ সাবস্ক্রিপশন তথ্য পাওয়া যায়নি।',
      });
      return;
    }
    const vapid = getOrInitVapidConfig();
    if (!vapid) {
      res.status(503).json({
        status: 'error',
        message: 'সার্ভারে পুশ নোটিফিকেশন কনফিগার করা হয়নি।',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const id = hashPushEndpoint(sanitized.endpoint);
    const userKind: StoredPushSubscription['userKind'] =
      me.kind === 'staff' ? 'admin' : me.kind;
    const allSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);
    const idx = allSubs.findIndex((s) => s.id === id);

    const record: StoredPushSubscription = {
      id,
      userId: me.id,
      userKind,
      endpoint: sanitized.endpoint,
      keys: sanitized.keys,
      prefs: sanitized.prefs,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 140),
      createdAt: idx >= 0 ? allSubs[idx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (idx >= 0) {
      allSubs[idx] = record;
    } else {
      allSubs.unshift(record);
    }
    writeJsonStore(PUSH_SUBS_FILE, allSubs);
    const deviceCount = allSubs.filter((s) => s.userId === me.id).length;

    res.json({
      status: 'success',
      subscriptionId: record.id,
      prefs: record.prefs,
      deviceCount,
      message: 'ব্রাউজার পুশ নোটিফিকেশন সক্রিয় করা হয়েছে।',
    });
  });

  app.patch('/api/push/preferences', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const allSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);
    const mine = allSubs.filter((s) => s.userId === me.id);
    if (mine.length === 0) {
      res.status(404).json({
        status: 'error',
        message: 'এই অ্যাকাউন্টে কোনো সক্রিয় পুশ ডিভাইস নেই।',
      });
      return;
    }
    const nextPrefs = sanitizePushPrefs(req.body, mine[0].prefs);
    const nowIso = new Date().toISOString();
    const updated = allSubs.map((s) =>
      s.userId === me.id ? { ...s, prefs: nextPrefs, updatedAt: nowIso } : s
    );
    writeJsonStore(PUSH_SUBS_FILE, updated);
    res.json({ status: 'success', prefs: nextPrefs });
  });

  app.post('/api/push/unsubscribe', requirePortalMailAuth, (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const body = (req.body || {}) as { endpoint?: string; allDevices?: boolean };
    const endpoint = String(body.endpoint || '').trim();
    const allSubs = readJsonStore(PUSH_SUBS_FILE, (): StoredPushSubscription[] => []);

    const remaining = allSubs.filter((s) => {
      if (s.userId !== me.id) return true;
      if (body.allDevices) return false;
      if (endpoint && s.endpoint === endpoint) return false;
      return true;
    });

    if (remaining.length !== allSubs.length) {
      writeJsonStore(PUSH_SUBS_FILE, remaining);
    }
    const deviceCount = remaining.filter((s) => s.userId === me.id).length;
    res.json({
      status: 'success',
      deviceCount,
      message: 'পুশ নোটিফিকেশন বন্ধ করা হয়েছে।',
    });
  });

  app.post('/api/push/test', requirePortalMailAuth, async (req: PortalMailRequest, res) => {
    const me = req.mailUser!;
    const destKind = me.kind === 'staff' ? 'admin' : me.kind;
    const result = await dispatchPushToUserIds([me.id], 'test', {
      title: 'ফেঞ্চুগঞ্জ টিটিসি — টেস্ট নোটিফিকেশন',
      body: 'আপনার রিয়েল-টাইম ব্রাউজার পুশ অ্যালার্ট সঠিকভাবে কাজ করছে।',
      url: getMailDestinationUrlForUserKind(destKind),
      tag: `ttc-test-${Date.now()}`,
    });
    if (result.attempted === 0) {
      res.status(400).json({
        status: 'error',
        message: 'আগে এই ডিভাইসে ব্রাউজার পুশ নোটিফিকেশন চালু করুন।',
      });
      return;
    }
    res.json({
      status: 'success',
      delivered: result.delivered,
      attempted: result.attempted,
      message:
        result.delivered > 0
          ? `${result.delivered}টি ডিভাইসে টেস্ট নোটিফিকেশন পাঠানো হয়েছে।`
          : 'পুশ সার্ভারে টেস্ট পাঠানো যায়নি (ব্রাউজার সাবস্ক্রিপশন মেয়াদোত্তীর্ণ হতে পারে)।',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        port: PORT,
        allowedHosts: ['.run.app', 'localhost', '127.0.0.1'],
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
