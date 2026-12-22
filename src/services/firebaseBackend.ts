import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  OperationType,
  cleanUndefined,
  db,
  handleFirestoreError,
  safeNum,
  safeUrl,
  toSafeDocId,
  truncStr,
} from '../lib/firebase';
import type {
  AdminRoleType,
  AdmissionBatch,
  AdmissionExamResultRecord,
  ApplicationRecord,
  CertificateRecord,
  ClassRoutineItem,
  CourseItem,
  EventCalendarItem,
  ExamScheduleItem,
  FacultyMember,
  JobApplication,
  JobCircularRecord,
  JobPosting,
  NoticeItem,
  PaymentRecord,
  SiteSettings,
  StudentMarkRecord,
  StudentProfile,
  SupportTicket,
} from '../types';

export interface CloudAdminRecord {
  uid: string;
  email?: string;
  displayName?: string;
  role: AdminRoleType;
  addedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CloudCollectionKey =
  | 'courses'
  | 'batches'
  | 'notices'
  | 'events'
  | 'jobs'
  | 'jobCirculars'
  | 'faculty'
  | 'routines'
  | 'exams'
  | 'results'
  | 'publicCertificates'
  | 'applications'
  | 'payments'
  | 'certificates'
  | 'tickets'
  | 'jobApplications'
  | 'studentProfiles'
  | 'activityLogs'
  | 'feedback'
  | 'admins';

export const PUBLIC_COLLECTIONS: CloudCollectionKey[] = [
  'courses',
  'batches',
  'notices',
  'events',
  'jobs',
  'jobCirculars',
  'faculty',
  'routines',
  'exams',
  'results',
];

export const ADMIN_MANAGED_COLLECTIONS: CloudCollectionKey[] = [
  ...PUBLIC_COLLECTIONS,
  'publicCertificates',
  'applications',
  'payments',
  'certificates',
  'tickets',
  'jobApplications',
  'studentProfiles',
  'feedback',
  'activityLogs',
  'admins',
];

const VALID_BATCH_STATUSES = ['ভর্তি খোলা', 'চলমান', 'ভর্তি বন্ধ', 'সমাপ্ত'] as const;
const VALID_EVENT_CATEGORIES = ['পরীক্ষা', 'ভর্তি', 'ছুটি', 'কর্মশালা', 'জরুরি', 'সাধারণ'] as const;
const VALID_FACULTY_STATUSES = ['কর্মরত', 'ছুটিতে', 'অবসরপ্রাপ্ত'] as const;
const VALID_PAYMENT_STATUSES = ['পরিশোধিত', 'অপেক্ষমাণ', 'মওকুফ (সরকারি)'] as const;
const VALID_CERT_STATUSES = ['সক্রিয়', 'স্থগিত', 'বাতিল'] as const;
const VALID_TICKET_STATUSES = ['খোলা', 'প্রক্রিয়াধীন', 'সমাধানকৃত', 'বন্ধ'] as const;
const VALID_TICKET_PRIORITIES = ['সাধারণ', 'উচ্চ', 'জরুরি'] as const;
const VALID_JOB_APP_STATUSES = [
  'আবেদন গৃহীত',
  'শর্টলিস্টেড',
  'সাক্ষাৎকার',
  'নিয়োগপ্রাপ্ত',
  'বাতিল',
] as const;

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(val as T) ? (val as T) : fallback;
}

function serializeCourse(item: CourseItem): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'course');
  return cleanUndefined({
    id,
    codePrefix: truncStr(item.codePrefix || 'TTC', 20) || 'TTC',
    titleBn: truncStr(item.titleBn || 'কোর্স', 200) || 'কোর্স',
    titleEn: truncStr(item.titleEn, 200) || undefined,
    session: truncStr(item.session, 100) || undefined,
    duration: truncStr(item.duration, 80) || undefined,
    seats: safeNum(item.seats, 0, 5000, 30),
    minAge: item.minAge !== undefined ? safeNum(item.minAge, 10, 80, 18) : undefined,
    maxAge: item.maxAge !== undefined ? safeNum(item.maxAge, 10, 100, 45) : undefined,
    shifts: Array.isArray(item.shifts)
      ? item.shifts.slice(0, 10).map((s) => truncStr(s, 100)).filter(Boolean)
      : undefined,
    active: Boolean(item.active),
    imageUrl: safeUrl(item.imageUrl, 500),
    description: truncStr(item.description, 1500) || undefined,
    examDate: truncStr(item.examDate, 100) || undefined,
    examVenue: truncStr(item.examVenue, 240) || undefined,
    admissionFee:
      item.admissionFee !== undefined ? safeNum(item.admissionFee, 0, 100000, 0) : undefined,
    category: truncStr(item.category, 120) || undefined,
    eligibility: truncStr(item.eligibility, 500) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeBatch(item: AdmissionBatch): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'batch');
  return cleanUndefined({
    id,
    batchCode: truncStr(item.batchCode || id, 40) || id,
    title: truncStr(item.title || 'ব্যাচ', 160) || 'ব্যাচ',
    courseId: toSafeDocId(item.courseId || 'general', 'course'),
    courseName: truncStr(item.courseName, 200) || undefined,
    level: truncStr(item.level, 100) || undefined,
    cycleNo: truncStr(item.cycleNo, 60) || undefined,
    seats: safeNum(item.seats, 0, 5000, 30),
    applicationFee:
      item.applicationFee !== undefined ? safeNum(item.applicationFee, 0, 100000, 0) : undefined,
    shifts: Array.isArray(item.shifts)
      ? item.shifts.slice(0, 10).map((s) => truncStr(s, 100)).filter(Boolean)
      : undefined,
    applicationStart: truncStr(item.applicationStart, 40) || undefined,
    applicationDeadline: truncStr(item.applicationDeadline, 40) || undefined,
    examDate: truncStr(item.examDate, 40) || undefined,
    examTime: truncStr(item.examTime, 40) || undefined,
    examVenue: truncStr(item.examVenue, 240) || undefined,
    status: pickEnum(item.status, VALID_BATCH_STATUSES, 'ভর্তি খোলা'),
    createdAt: truncStr(item.createdAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeNotice(item: NoticeItem): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'notice');
  const targetType =
    item.targetType && ['all', 'course', 'batch', 'student'].includes(item.targetType)
      ? item.targetType
      : undefined;
  return cleanUndefined({
    id,
    text: truncStr(item.text || 'নোটিশ', 2000) || 'নোটিশ',
    createdAt: truncStr(item.createdAt, 60) || undefined,
    important: item.important !== undefined ? Boolean(item.important) : undefined,
    emergency: item.emergency !== undefined ? Boolean(item.emergency) : undefined,
    targetType,
    targetValue: truncStr(item.targetValue, 120) || undefined,
    attachmentName: truncStr(item.attachmentName, 180) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeEvent(item: EventCalendarItem): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'event');
  return cleanUndefined({
    id,
    title: truncStr(item.title || 'ইভেন্ট', 200) || 'ইভেন্ট',
    eventDate: truncStr(item.eventDate || new Date().toISOString().slice(0, 10), 40),
    eventTime: truncStr(item.eventTime, 60) || undefined,
    category: pickEnum(item.category, VALID_EVENT_CATEGORIES, 'সাধারণ'),
    location: truncStr(item.location, 240) || undefined,
    description: truncStr(item.description, 1500) || undefined,
    createdAt: truncStr(item.createdAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeJob(item: JobPosting): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'job');
  return cleanUndefined({
    id,
    title: truncStr(item.title || 'নিয়োগ বিজ্ঞপ্তি', 240),
    company: truncStr(item.company || 'প্রতিষ্ঠান', 200),
    location: truncStr(item.location, 200) || undefined,
    category: truncStr(item.category, 120) || undefined,
    jobType: truncStr(item.jobType, 80) || undefined,
    salary: truncStr(item.salary, 120) || undefined,
    vacancies: safeNum(item.vacancies, 0, 10000, 1),
    deadline: truncStr(item.deadline, 60) || undefined,
    requiredCourse: truncStr(item.requiredCourse, 200) || undefined,
    description: truncStr(item.description, 3000) || undefined,
    active: Boolean(item.active),
    circularId: truncStr(item.circularId, 80) || undefined,
    memoNo: truncStr(item.memoNo, 120) || undefined,
    qualification: truncStr(item.qualification, 500) || undefined,
    applicationMode: truncStr(item.applicationMode, 80) || undefined,
    createdAt: truncStr(item.createdAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeJobCircular(item: JobCircularRecord): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'circular');
  const positions = Array.isArray(item.positions)
    ? item.positions.slice(0, 30).map((pos) => ({
        id: truncStr(pos.id, 60),
        slNo: truncStr(pos.slNo, 20),
        postTitle: truncStr(pos.postTitle, 200),
        tradeName: truncStr(pos.tradeName, 160),
        vacancies: safeNum(pos.vacancies, 0, 1000, 1),
        honorariumOrSalary: truncStr(pos.honorariumOrSalary, 120),
      }))
    : undefined;
  const terms = Array.isArray(item.terms)
    ? item.terms.slice(0, 40).map((t) => truncStr(t, 400)).filter(Boolean)
    : undefined;
  return cleanUndefined({
    id,
    memoNo: truncStr(item.memoNo, 140) || undefined,
    publishDateBn: truncStr(item.publishDateBn, 80) || undefined,
    deadline: truncStr(item.deadline, 60) || undefined,
    title: truncStr(item.title || 'নিয়োগ বিজ্ঞপ্তি', 300),
    issuingAuthority: truncStr(item.issuingAuthority, 240) || undefined,
    issuingOffice: truncStr(item.issuingOffice, 240) || undefined,
    officeAddress: truncStr(item.officeAddress, 300) || undefined,
    introText: truncStr(item.introText, 2500) || undefined,
    signatoryName: truncStr(item.signatoryName, 160) || undefined,
    signatoryDesignation: truncStr(item.signatoryDesignation, 200) || undefined,
    positions,
    terms,
    active: Boolean(item.active),
    createdAt: truncStr(item.createdAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeFaculty(item: FacultyMember): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'faculty');
  return cleanUndefined({
    id,
    employeeId: truncStr(item.employeeId, 60) || undefined,
    nameBn: truncStr(item.nameBn || 'প্রশিক্ষক', 160),
    nameEn: truncStr(item.nameEn, 160) || undefined,
    designation: truncStr(item.designation || 'প্রশিক্ষক', 160),
    department: truncStr(item.department, 160) || undefined,
    courseId: truncStr(item.courseId, 80) || undefined,
    qualification: truncStr(item.qualification, 300) || undefined,
    specialization: truncStr(item.specialization, 300) || undefined,
    officeRoom: truncStr(item.officeRoom, 100) || undefined,
    officeHours: truncStr(item.officeHours, 120) || undefined,
    bio: truncStr(item.bio, 1500) || undefined,
    status: pickEnum(item.status, VALID_FACULTY_STATUSES, 'কর্মরত'),
    showOnPublic: Boolean(item.showOnPublic),
    updatedAt: serverTimestamp(),
  });
}

function serializeRoutine(item: ClassRoutineItem): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'routine');
  return cleanUndefined({
    id,
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    shift: truncStr(item.shift, 80) || undefined,
    dayOfWeek: truncStr(item.dayOfWeek || 'রবিবার', 40),
    startTime: truncStr(item.startTime, 30) || undefined,
    endTime: truncStr(item.endTime, 30) || undefined,
    subject: truncStr(item.subject || 'ক্লাস', 240),
    room: truncStr(item.room, 120) || undefined,
    instructorName: truncStr(item.instructorName, 160) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeExam(item: ExamScheduleItem): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'exam');
  return cleanUndefined({
    id,
    title: truncStr(item.title || 'পরীক্ষা', 240),
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    examType: truncStr(item.examType, 60) || undefined,
    examDate: truncStr(item.examDate || new Date().toISOString().slice(0, 10), 40),
    startTime: truncStr(item.startTime, 30) || undefined,
    endTime: truncStr(item.endTime, 30) || undefined,
    room: truncStr(item.room, 120) || undefined,
    totalMarks: safeNum(item.totalMarks, 0, 1000, 100),
    passMarks: safeNum(item.passMarks, 0, 1000, 40),
    published: Boolean(item.published),
    updatedAt: serverTimestamp(),
  });
}

function serializeAdmissionResult(item: AdmissionExamResultRecord): Record<string, unknown> {
  const id = toSafeDocId(`adm-${item.id || item.applicantRef}`, 'adm');
  return cleanUndefined({
    id,
    resultKind: 'admission',
    applicantRef: truncStr(item.applicantRef || id, 40),
    nameBn: truncStr(item.applicantNameBn || 'আবেদনকারী', 160),
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    shift: truncStr(item.shift, 80) || undefined,
    totalScore: safeNum(item.totalScore, 0, 1000, 0),
    gradeOrStatus: truncStr(item.resultStatus, 80) || undefined,
    meritRank:
      item.meritRank !== undefined && Number(item.meritRank) >= 1
        ? safeNum(item.meritRank, 1, 100000, 1)
        : undefined,
    passed: item.resultStatus !== 'অকৃতকার্য',
    published: Boolean(item.published),
    updatedAt: serverTimestamp(),
  });
}

function serializeCourseResult(item: StudentMarkRecord): Record<string, unknown> {
  const id = toSafeDocId(`crs-${item.id || item.traineeRef}`, 'crs');
  return cleanUndefined({
    id,
    resultKind: 'course',
    applicantRef: truncStr(item.traineeRef || id, 40),
    nameBn: truncStr(item.traineeNameBn || 'প্রশিক্ষণার্থী', 160),
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    shift: truncStr(item.shift, 80) || undefined,
    totalScore: safeNum(item.totalMarks, 0, 1000, 0),
    gradeOrStatus: truncStr(item.grade, 80) || undefined,
    passed: Boolean(item.passed),
    published: Boolean(item.published),
    updatedAt: serverTimestamp(),
  });
}

function serializeApplication(item: ApplicationRecord, ownerUid?: string): Record<string, unknown> {
  const ref = toSafeDocId(item.ref, 'app');
  return cleanUndefined({
    ref,
    ownerUid: ownerUid ? truncStr(ownerUid, 128) : undefined,
    timestamp: truncStr(item.timestamp, 60) || undefined,
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    batchId: truncStr(item.batchId, 80) || undefined,
    batch: truncStr(item.batch, 160) || undefined,
    nameBn: truncStr(item.nameBn || 'আবেদনকারী', 160),
    nameEn: truncStr(item.nameEn, 160) || undefined,
    fnameBn: truncStr(item.fnameBn, 160) || undefined,
    mnameBn: truncStr(item.mnameBn, 160) || undefined,
    dob: truncStr(item.dob, 30) || undefined,
    nid: truncStr(item.nid, 40) || undefined,
    mobile: truncStr(item.mobile, 25) || undefined,
    gMobile: truncStr(item.gMobile, 25) || undefined,
    email: truncStr(item.email, 160) || undefined,
    district: truncStr(item.district, 80) || undefined,
    upazila: truncStr(item.upazila, 80) || undefined,
    edu: truncStr(item.edu, 120) || undefined,
    inst: truncStr(item.inst, 200) || undefined,
    shift: truncStr(item.shift, 80) || undefined,
    appStatus: truncStr(item.appStatus || 'অপেক্ষমাণ', 60),
    traineeStatus: truncStr(item.traineeStatus, 60) || undefined,
    paymentStatus: truncStr(item.paymentStatus, 60) || undefined,
    paymentAmount:
      item.paymentAmount !== undefined ? safeNum(item.paymentAmount, 0, 200000, 0) : undefined,
    paymentTrxId: truncStr(item.paymentTrxId, 80) || undefined,
    placedCompany: truncStr(item.placedCompany, 200) || undefined,
    jobReady: item.jobReady !== undefined ? Boolean(item.jobReady) : undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializePayment(item: PaymentRecord, ownerUid?: string): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'pay');
  return cleanUndefined({
    id,
    ownerUid: ownerUid ? truncStr(ownerUid, 128) : undefined,
    trxId: truncStr(item.trxId || id, 80),
    applicantRef: truncStr(item.applicantRef || 'N-A', 40),
    applicantNameBn: truncStr(item.applicantNameBn, 160) || undefined,
    courseId: truncStr(item.courseId, 80) || undefined,
    courseName: truncStr(item.courseName, 200) || undefined,
    mobile: truncStr(item.mobile, 25) || undefined,
    amount: safeNum(item.amount, 0, 500000, 0),
    method: truncStr(item.method || 'Office Counter', 40),
    purpose: truncStr(item.purpose, 200) || undefined,
    status: pickEnum(item.status, VALID_PAYMENT_STATUSES, 'অপেক্ষমাণ'),
    reconciliationStatus: truncStr(item.reconciliationStatus, 40) || undefined,
    paidAt: truncStr(item.paidAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeCertificate(item: CertificateRecord, ownerUid?: string): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'cert');
  return cleanUndefined({
    id,
    ownerUid: ownerUid ? truncStr(ownerUid, 128) : undefined,
    certNo: truncStr(item.certNo || id, 80),
    traineeRef: truncStr(item.traineeRef, 40) || undefined,
    traineeNameBn: truncStr(item.traineeNameBn || 'প্রশিক্ষণার্থী', 160),
    traineeNameEn: truncStr(item.traineeNameEn, 160) || undefined,
    fatherNameBn: truncStr(item.fatherNameBn, 160) || undefined,
    courseName: truncStr(item.courseName || 'কোর্স', 200),
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    level: truncStr(item.level, 100) || undefined,
    issueDate: truncStr(item.issueDate, 40) || undefined,
    grade: truncStr(item.grade, 60) || undefined,
    status: pickEnum(item.status, VALID_CERT_STATUSES, 'সক্রিয়'),
    updatedAt: serverTimestamp(),
  });
}

function serializePublicCertificate(item: CertificateRecord): Record<string, unknown> {
  const certNo = toSafeDocId(item.certNo || item.id, 'cert');
  return cleanUndefined({
    certNo,
    traineeRef: truncStr(item.traineeRef, 40) || undefined,
    traineeNameBn: truncStr(item.traineeNameBn || 'প্রশিক্ষণার্থী', 160),
    courseName: truncStr(item.courseName || 'কোর্স', 200),
    batchTitle: truncStr(item.batchTitle, 160) || undefined,
    level: truncStr(item.level, 100) || undefined,
    issueDate: truncStr(item.issueDate, 40) || undefined,
    grade: truncStr(item.grade, 60) || undefined,
    status: pickEnum(item.status, VALID_CERT_STATUSES, 'সক্রিয়'),
    updatedAt: serverTimestamp(),
  });
}

function serializeTicket(item: SupportTicket, ownerUid?: string): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'ticket');
  return cleanUndefined({
    id,
    ownerUid: ownerUid ? truncStr(ownerUid, 128) : undefined,
    ticketNo: truncStr(item.ticketNo || id, 60),
    applicantName: truncStr(item.applicantName || 'আবেদনকারী', 160),
    mobile: truncStr(item.mobile, 25) || undefined,
    refNo: truncStr(item.refNo, 40) || undefined,
    category: truncStr(item.category, 120) || undefined,
    subject: truncStr(item.subject || 'সহায়তা', 200),
    message: truncStr(item.message || '-', 2500),
    priority: pickEnum(item.priority, VALID_TICKET_PRIORITIES, 'সাধারণ'),
    status: pickEnum(item.status, VALID_TICKET_STATUSES, 'খোলা'),
    adminReply: truncStr(item.adminReply, 2500) || undefined,
    createdAt: truncStr(item.createdAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

function serializeJobApplication(item: JobApplication, ownerUid?: string): Record<string, unknown> {
  const id = toSafeDocId(item.id, 'jobapp');
  return cleanUndefined({
    id,
    ownerUid: ownerUid ? truncStr(ownerUid, 128) : undefined,
    jobId: toSafeDocId(item.jobId || 'job', 'job'),
    jobTitle: truncStr(item.jobTitle, 240) || undefined,
    company: truncStr(item.company, 200) || undefined,
    applicantName: truncStr(item.applicantName || 'আবেদনকারী', 160),
    mobile: truncStr(item.mobile, 25) || undefined,
    email: truncStr(item.email, 160) || undefined,
    trade: truncStr(item.trade, 160) || undefined,
    experience: truncStr(item.experience, 500) || undefined,
    status: pickEnum(item.status, VALID_JOB_APP_STATUSES, 'আবেদন গৃহীত'),
    appliedAt: truncStr(item.appliedAt, 60) || undefined,
    updatedAt: serverTimestamp(),
  });
}

async function writeInChunks(
  items: Array<{ collectionName: string; docId: string; data: Record<string, unknown> }>,
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  const CHUNK_SIZE = 300;
  let done = 0;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, item.collectionName, item.docId), item.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, chunk[0]?.collectionName || 'batch');
    }
    done += chunk.length;
    onProgress?.(done, items.length);
  }
  return done;
}

export async function fetchCloudCollectionCounts(
  isAdmin: boolean
): Promise<Partial<Record<CloudCollectionKey, number>>> {
  const targets = isAdmin ? ADMIN_MANAGED_COLLECTIONS : PUBLIC_COLLECTIONS;
  const counts: Partial<Record<CloudCollectionKey, number>> = {};
  await Promise.all(
    targets.map(async (colName) => {
      try {
        let countTarget = collection(db, colName);
        if (!isAdmin) {
          if (colName === 'faculty') {
            countTarget = query(countTarget, where('showOnPublic', '==', true)) as unknown as typeof countTarget;
          } else if (colName === 'exams' || colName === 'results') {
            countTarget = query(countTarget, where('published', '==', true)) as unknown as typeof countTarget;
          }
        }
        const snap = await getCountFromServer(countTarget);
        counts[colName] = snap.data().count;
      } catch {
        counts[colName] = -1;
      }
    })
  );
  return counts;
}

export async function syncSiteSettingsToCloud(
  settings: SiteSettings,
  actorUid: string
): Promise<void> {
  const payload: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(settings)) {
    if (typeof val === 'string') {
      // Strip inline base64 images so the settings doc stays compact in Firestore
      if (/^data:/i.test(val)) continue;
      payload[key] = val.slice(0, 500);
    } else if (typeof val === 'boolean' || typeof val === 'number') {
      payload[key] = val;
    }
  }
  try {
    await setDoc(doc(db, 'portalSettings', 'site'), {
      id: 'site',
      isPublic: true,
      payload,
      updatedBy: truncStr(actorUid, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'portalSettings/site');
  }
}

export async function loadSiteSettingsFromCloud(): Promise<Partial<SiteSettings> | null> {
  try {
    const snap = await getDoc(doc(db, 'portalSettings', 'site'));
    if (!snap.exists()) return null;
    const data = snap.data() as { payload?: Partial<SiteSettings> };
    return data.payload || null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'portalSettings/site');
  }
}

export interface SyncBundleInput {
  settings?: SiteSettings;
  courses?: CourseItem[];
  batches?: AdmissionBatch[];
  notices?: NoticeItem[];
  events?: EventCalendarItem[];
  jobs?: JobPosting[];
  jobCirculars?: JobCircularRecord[];
  faculty?: FacultyMember[];
  routines?: ClassRoutineItem[];
  exams?: ExamScheduleItem[];
  admissionResults?: AdmissionExamResultRecord[];
  courseResults?: StudentMarkRecord[];
  applications?: ApplicationRecord[];
  payments?: PaymentRecord[];
  certificates?: CertificateRecord[];
  tickets?: SupportTicket[];
  jobApplications?: JobApplication[];
}

export async function syncPortalBundleToCloud(
  bundle: SyncBundleInput,
  actorUid: string,
  options: {
    includeCatalog: boolean;
    includePrivate: boolean;
    maxApplications?: number;
    onProgress?: (label: string, done: number, total: number) => void;
  }
): Promise<Record<string, number>> {
  const summary: Record<string, number> = {};
  const entries: Array<{ collectionName: string; docId: string; data: Record<string, unknown> }> = [];

  const pushItems = <T,>(
    colName: string,
    list: T[] | undefined,
    serializer: (item: T) => Record<string, unknown>,
    idKey: string
  ) => {
    if (!Array.isArray(list) || list.length === 0) return;
    summary[colName] = (summary[colName] || 0) + list.length;
    for (const raw of list) {
      const data = serializer(raw);
      const docId = toSafeDocId(String(data[idKey] || ''), colName);
      entries.push({ collectionName: colName, docId, data });
    }
  };

  if (options.includeCatalog) {
    if (bundle.settings) {
      await syncSiteSettingsToCloud(bundle.settings, actorUid);
      summary.portalSettings = 1;
    }
    pushItems('courses', bundle.courses, serializeCourse, 'id');
    pushItems('batches', bundle.batches, serializeBatch, 'id');
    pushItems('notices', bundle.notices, serializeNotice, 'id');
    pushItems('events', bundle.events, serializeEvent, 'id');
    pushItems('jobs', bundle.jobs, serializeJob, 'id');
    pushItems('jobCirculars', bundle.jobCirculars, serializeJobCircular, 'id');
    pushItems('faculty', bundle.faculty, serializeFaculty, 'id');
    pushItems('routines', bundle.routines, serializeRoutine, 'id');
    pushItems('exams', bundle.exams, serializeExam, 'id');
    pushItems('results', bundle.admissionResults, serializeAdmissionResult, 'id');
    pushItems('results', bundle.courseResults, serializeCourseResult, 'id');
    pushItems('publicCertificates', bundle.certificates, serializePublicCertificate, 'certNo');
  }

  if (options.includePrivate) {
    const appCap = Math.max(0, Math.min(250, options.maxApplications ?? 50));
    const slicedApps = Array.isArray(bundle.applications)
      ? bundle.applications.slice(0, appCap)
      : [];
    pushItems('applications', slicedApps, (a) => serializeApplication(a), 'ref');
    pushItems('payments', bundle.payments, (p) => serializePayment(p), 'id');
    pushItems('certificates', bundle.certificates, (c) => serializeCertificate(c), 'id');
    pushItems('tickets', bundle.tickets, (t) => serializeTicket(t), 'id');
    pushItems('jobApplications', bundle.jobApplications, (j) => serializeJobApplication(j), 'id');
  }

  if (entries.length > 0) {
    await writeInChunks(entries, (done, total) => {
      options.onProgress?.('Firestore-এ ডেটা সিঙ্ক হচ্ছে…', done, total);
    });
  }

  await appendCloudActivityLog({
    actorUid,
    actor: 'Cloud Admin',
    role: 'super_admin',
    module: 'firebase',
    action: 'sync',
    detail: `Synced ${entries.length} documents to Firestore`,
  });

  return summary;
}

export async function listCloudCollection(
  collectionName: CloudCollectionKey,
  maxDocs = 50
): Promise<Array<DocumentData & { _docId: string }>> {
  try {
    const q = query(collection(db, collectionName), limit(Math.min(200, Math.max(1, maxDocs))));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function saveCloudNotice(notice: NoticeItem): Promise<void> {
  const data = serializeNotice(notice);
  const docId = String(data.id);
  try {
    await setDoc(doc(db, 'notices', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notices/${docId}`);
  }
}

export async function deleteCloudDocument(
  collectionName: CloudCollectionKey,
  docId: string
): Promise<void> {
  const safeId = toSafeDocId(docId);
  try {
    await deleteDoc(doc(db, collectionName, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${safeId}`);
  }
}

export async function listCloudAdmins(): Promise<CloudAdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as CloudAdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addCloudAdmin(input: {
  uid: string;
  email?: string;
  displayName?: string;
  role: AdminRoleType;
  addedBy: string;
}): Promise<void> {
  const safeUid = toSafeDocId(input.uid, 'uid');
  const adminRef = doc(db, 'admins', safeUid);
  try {
    const existingSnap = await getDoc(adminRef);
    if (existingSnap.exists()) {
      await updateDoc(
        adminRef,
        cleanUndefined({
          email: truncStr(input.email, 160) || undefined,
          displayName: truncStr(input.displayName, 120) || undefined,
          role: input.role,
          addedBy: truncStr(input.addedBy, 128),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        adminRef,
        cleanUndefined({
          uid: safeUid,
          email: truncStr(input.email, 160) || undefined,
          displayName: truncStr(input.displayName, 120) || undefined,
          role: input.role,
          addedBy: truncStr(input.addedBy, 128),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${safeUid}`);
  }
}

export async function appendCloudActivityLog(input: {
  actorUid: string;
  actor: string;
  role: string;
  module: string;
  action: string;
  detail: string;
}): Promise<void> {
  const id = `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      actorUid: truncStr(input.actorUid, 128),
      actor: truncStr(input.actor, 120) || 'Admin',
      role: truncStr(input.role, 40) || 'super_admin',
      module: truncStr(input.module, 80) || 'system',
      action: truncStr(input.action, 80) || 'update',
      detail: truncStr(input.detail, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-blocking audit write
    console.warn('Cloud audit log skipped:', error);
  }
}

export async function saveStudentCloudProfile(
  ownerUid: string,
  profile: Partial<StudentProfile>
): Promise<void> {
  const safeUid = toSafeDocId(ownerUid);
  const data = cleanUndefined({
    ownerUid: safeUid,
    mobile: truncStr(profile.mobile, 25) || undefined,
    nameBn: truncStr(profile.nameBn || 'শিক্ষার্থী', 160) || 'শিক্ষার্থী',
    nameEn: truncStr(profile.nameEn, 160) || undefined,
    email: truncStr(profile.email, 160) || undefined,
    nid: truncStr(profile.nid, 40) || undefined,
    dob: truncStr(profile.dob, 30) || undefined,
    fatherNameBn: truncStr(profile.fatherNameBn, 160) || undefined,
    motherNameBn: truncStr(profile.motherNameBn, 160) || undefined,
    district: truncStr(profile.district, 80) || undefined,
    upazila: truncStr(profile.upazila, 80) || undefined,
    education: truncStr(profile.education, 120) || undefined,
    institution: truncStr(profile.institution, 200) || undefined,
    skillsSummary: truncStr(profile.skillsSummary, 1000) || undefined,
    preferredWorkArea: truncStr(profile.preferredWorkArea, 200) || undefined,
    linkedRoll: truncStr(profile.linkedRoll, 40) || undefined,
    jobReady: profile.jobReady !== undefined ? Boolean(profile.jobReady) : undefined,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'studentProfiles', safeUid), data, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studentProfiles/${safeUid}`);
  }
}

export async function loadStudentCloudProfile(
  ownerUid: string
): Promise<Record<string, unknown> | null> {
  const safeUid = toSafeDocId(ownerUid);
  try {
    const snap = await getDoc(doc(db, 'studentProfiles', safeUid));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `studentProfiles/${safeUid}`);
  }
}

export async function listMyCloudTickets(ownerUid: string): Promise<Array<DocumentData & { _docId: string }>> {
  try {
    const q = query(collection(db, 'tickets'), where('ownerUid', '==', ownerUid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tickets');
  }
}

export async function verifyPublicCertificateInCloud(
  certNo: string
): Promise<Record<string, unknown> | null> {
  const safeNo = toSafeDocId(certNo);
  try {
    const snap = await getDoc(doc(db, 'publicCertificates', safeNo));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicCertificates/${safeNo}`);
  }
}

export async function exportCloudBackup(
  collections: CloudCollectionKey[] = PUBLIC_COLLECTIONS
): Promise<Record<string, Array<DocumentData & { _docId: string }>>> {
  const out: Record<string, Array<DocumentData & { _docId: string }>> = {};
  for (const colName of collections) {
    out[colName] = await listCloudCollection(colName, 200);
  }
  return out;
}

export async function clearCloudCollection(
  collectionName: CloudCollectionKey,
  maxPerPass = 250
): Promise<number> {
  if (collectionName === 'admins') {
    throw new Error('ক্লাউড অ্যাডমিন রেজিস্ট্রি নিরাপত্তা কারণে বাল্ক মুছে ফেলা যায় না।');
  }
  let deleted = 0;
  try {
    // Delete in bounded batches until collection is empty (capped to prevent runaway loops)
    for (let pass = 0; pass < 20; pass++) {
      const snap = await getDocs(query(collection(db, collectionName), limit(maxPerPass)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      deleted += snap.size;
      if (snap.size < maxPerPass) break;
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
  }
}

export async function clearAllCloudCollections(
  collections: CloudCollectionKey[],
  onProgress?: (colName: CloudCollectionKey, deleted: number) => void
): Promise<Record<string, number>> {
  const summary: Record<string, number> = {};
  for (const col of collections) {
    if (col === 'admins') continue;
    const count = await clearCloudCollection(col);
    summary[col] = count;
    onProgress?.(col, count);
  }
  return summary;
}

// ---------------------------------------------------------------------------
// Direct Cloud Savers (for verified Google users submitting portal forms)
// ---------------------------------------------------------------------------

export async function saveCloudApplication(
  item: Partial<ApplicationRecord> & { ref: string; nameBn: string; appStatus: string },
  ownerUid: string
): Promise<void> {
  const data = serializeApplication(
    { ...(item as ApplicationRecord), appStatus: 'অপেক্ষমাণ' },
    ownerUid
  );
  const docId = String(data.ref);
  try {
    await setDoc(doc(db, 'applications', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `applications/${docId}`);
  }
}

export async function saveCloudJobApplication(
  item: JobApplication,
  ownerUid: string
): Promise<void> {
  const data = serializeJobApplication(
    { ...item, status: 'আবেদন গৃহীত' },
    ownerUid
  );
  const docId = String(data.id);
  try {
    await setDoc(doc(db, 'jobApplications', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `jobApplications/${docId}`);
  }
}

export async function saveCloudTicket(
  item: SupportTicket,
  ownerUid: string
): Promise<void> {
  const safeItem = { ...item, status: 'খোলা' as const };
  delete safeItem.adminReply;
  const data = serializeTicket(safeItem, ownerUid);
  const docId = String(data.id);
  try {
    await setDoc(doc(db, 'tickets', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tickets/${docId}`);
  }
}

// ---------------------------------------------------------------------------
// Public Cross-Device Cloud Overlay Loaders (quota-safe bounded queries)
// ---------------------------------------------------------------------------

export interface PublicPortalCloudOverlay {
  hasCloudData: boolean;
  courses?: CourseItem[];
  batches?: AdmissionBatch[];
  notices?: NoticeItem[];
  jobs?: JobPosting[];
  jobCirculars?: JobCircularRecord[];
  faculty?: FacultyMember[];
  settings?: Partial<SiteSettings>;
}

async function safeGetPublicList<T>(colName: CloudCollectionKey, maxDocs = 100): Promise<T[]> {
  try {
    const q = query(collection(db, colName), limit(Math.min(150, Math.max(1, maxDocs))));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: (d.data().id as string) || d.id }) as T);
  } catch {
    return [];
  }
}

export async function loadPublicPortalOverlay(): Promise<PublicPortalCloudOverlay> {
  try {
    const [courses, batches, notices, jobs, jobCirculars, facultySnap, settingsSnap] =
      await Promise.all([
        safeGetPublicList<CourseItem>('courses', 80),
        safeGetPublicList<AdmissionBatch>('batches', 80),
        safeGetPublicList<NoticeItem>('notices', 60),
        safeGetPublicList<JobPosting>('jobs', 60),
        safeGetPublicList<JobCircularRecord>('jobCirculars', 40),
        getDocs(
          query(
            collection(db, 'faculty'),
            where('showOnPublic', '==', true),
            limit(80)
          )
        ).catch(() => null),
        getDoc(doc(db, 'portalSettings', 'site')).catch(() => null),
      ]);

    const faculty = facultySnap
      ? facultySnap.docs.map((d) => ({ ...d.data(), id: (d.data().id as string) || d.id }) as FacultyMember)
      : [];
    const settingsPayload =
      settingsSnap && settingsSnap.exists()
        ? ((settingsSnap.data() as { payload?: Partial<SiteSettings> }).payload || undefined)
        : undefined;

    const hasCloudData =
      courses.length > 0 ||
      batches.length > 0 ||
      notices.length > 0 ||
      jobs.length > 0 ||
      jobCirculars.length > 0 ||
      faculty.length > 0 ||
      Boolean(settingsPayload);

    return {
      hasCloudData,
      courses: courses.length > 0 ? courses : undefined,
      batches: batches.length > 0 ? batches : undefined,
      notices: notices.length > 0 ? notices : undefined,
      jobs: jobs.length > 0 ? jobs : undefined,
      jobCirculars: jobCirculars.length > 0 ? jobCirculars : undefined,
      faculty: faculty.length > 0 ? faculty : undefined,
      settings: settingsPayload,
    };
  } catch {
    return { hasCloudData: false };
  }
}

export async function loadCloudJobsAndCirculars(): Promise<{
  jobs: JobPosting[];
  jobCirculars: JobCircularRecord[];
}> {
  const [jobs, jobCirculars] = await Promise.all([
    safeGetPublicList<JobPosting>('jobs', 80),
    safeGetPublicList<JobCircularRecord>('jobCirculars', 40),
  ]);
  return { jobs, jobCirculars };
}

export async function loadCloudPublicFaculty(): Promise<FacultyMember[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'faculty'), where('showOnPublic', '==', true), limit(100))
    );
    return snap.docs.map((d) => ({ ...d.data(), id: (d.data().id as string) || d.id }) as FacultyMember);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Diff-Based Auto-Sync Helpers (used by useAdminAutoCloudSync)
// ---------------------------------------------------------------------------

export interface AutoSyncCollectionEntry {
  colName: CloudCollectionKey;
  docs: Array<{ docId: string; data: Record<string, unknown> }>;
  allowDeletes: boolean;
}

export function buildAdminAutoSyncCollections(input: {
  courses: CourseItem[];
  batches: AdmissionBatch[];
  notices: NoticeItem[];
  events?: EventCalendarItem[];
  jobs: JobPosting[];
  jobCirculars: JobCircularRecord[];
  faculty: FacultyMember[];
  routines?: ClassRoutineItem[];
  exams?: ExamScheduleItem[];
  admissionResults: AdmissionExamResultRecord[];
  courseResults: StudentMarkRecord[];
  applications: ApplicationRecord[];
  payments: PaymentRecord[];
  certificates: CertificateRecord[];
  tickets: SupportTicket[];
  jobApplications: JobApplication[];
  maxApplications?: number;
}): AutoSyncCollectionEntry[] {
  const appCap = Math.max(0, Math.min(200, input.maxApplications ?? 100));
  const mapList = <T,>(
    list: T[],
    serializer: (item: T) => Record<string, unknown>,
    idKey: string,
    prefix: string
  ) =>
    list.map((raw) => {
      const data = serializer(raw);
      return { docId: toSafeDocId(String(data[idKey] || ''), prefix), data };
    });

  const combinedResults = [
    ...mapList(input.admissionResults, serializeAdmissionResult, 'id', 'adm'),
    ...mapList(input.courseResults, serializeCourseResult, 'id', 'crs'),
  ];

  const entries: AutoSyncCollectionEntry[] = [
    { colName: 'courses', docs: mapList(input.courses, serializeCourse, 'id', 'course'), allowDeletes: true },
    { colName: 'batches', docs: mapList(input.batches, serializeBatch, 'id', 'batch'), allowDeletes: true },
    { colName: 'notices', docs: mapList(input.notices, serializeNotice, 'id', 'notice'), allowDeletes: true },
    { colName: 'jobs', docs: mapList(input.jobs, serializeJob, 'id', 'job'), allowDeletes: true },
    { colName: 'jobCirculars', docs: mapList(input.jobCirculars, serializeJobCircular, 'id', 'circular'), allowDeletes: true },
    { colName: 'faculty', docs: mapList(input.faculty, serializeFaculty, 'id', 'faculty'), allowDeletes: true },
    { colName: 'results', docs: combinedResults, allowDeletes: true },
    {
      colName: 'publicCertificates',
      docs: mapList(input.certificates, serializePublicCertificate, 'certNo', 'cert'),
      allowDeletes: true,
    },
    { colName: 'certificates', docs: mapList(input.certificates, (c) => serializeCertificate(c), 'id', 'cert'), allowDeletes: true },
    { colName: 'payments', docs: mapList(input.payments, (p) => serializePayment(p), 'id', 'pay'), allowDeletes: true },
    { colName: 'tickets', docs: mapList(input.tickets, (t) => serializeTicket(t), 'id', 'ticket'), allowDeletes: true },
    { colName: 'jobApplications', docs: mapList(input.jobApplications, (j) => serializeJobApplication(j), 'id', 'jobapp'), allowDeletes: true },
    {
      colName: 'applications',
      docs: mapList(input.applications.slice(0, appCap), (a) => serializeApplication(a), 'ref', 'app'),
      allowDeletes: false,
    },
  ];

  if (Array.isArray(input.events)) {
    entries.push({ colName: 'events', docs: mapList(input.events, serializeEvent, 'id', 'event'), allowDeletes: true });
  }
  if (Array.isArray(input.routines)) {
    entries.push({ colName: 'routines', docs: mapList(input.routines, serializeRoutine, 'id', 'routine'), allowDeletes: true });
  }
  if (Array.isArray(input.exams)) {
    entries.push({ colName: 'exams', docs: mapList(input.exams, serializeExam, 'id', 'exam'), allowDeletes: true });
  }

  return entries;
}

export async function applyCloudDiffBatch(
  upserts: Array<{ collectionName: CloudCollectionKey; docId: string; data: Record<string, unknown> }>,
  deletes: Array<{ collectionName: CloudCollectionKey; docId: string }>
): Promise<number> {
  const ops: Array<
    | { kind: 'set'; collectionName: CloudCollectionKey; docId: string; data: Record<string, unknown> }
    | { kind: 'delete'; collectionName: CloudCollectionKey; docId: string }
  > = [
    ...upserts.map((u) => ({ kind: 'set' as const, ...u })),
    ...deletes.map((d) => ({ kind: 'delete' as const, ...d })),
  ];
  if (ops.length === 0) return 0;

  const byCollection = new Map<
    CloudCollectionKey,
    Array<
      | { kind: 'set'; collectionName: CloudCollectionKey; docId: string; data: Record<string, unknown> }
      | { kind: 'delete'; collectionName: CloudCollectionKey; docId: string }
    >
  >();
  for (const op of ops) {
    const bucket = byCollection.get(op.collectionName) || [];
    bucket.push(op);
    byCollection.set(op.collectionName, bucket);
  }

  const CHUNK_SIZE = 250;
  let total = 0;
  for (const [colName, colOps] of byCollection.entries()) {
    for (let i = 0; i < colOps.length; i += CHUNK_SIZE) {
      const chunk = colOps.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, op.collectionName, op.docId);
        if (op.kind === 'set') {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      try {
        await batch.commit();
        total += chunk.length;
      } catch (error) {
        const targetPath = chunk.length === 1 ? `${colName}/${chunk[0].docId}` : colName;
        handleFirestoreError(error, OperationType.WRITE, targetPath);
      }
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// Cloud -> Local Restore Snapshot Builder
// ---------------------------------------------------------------------------

function normalizeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('toDate' in obj && typeof obj.toDate === 'function') {
      try {
        return (obj.toDate as () => Date)().toISOString();
      } catch {
        return undefined;
      }
    }
    if (Array.isArray(value)) {
      return value.map(normalizeFirestoreValue);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === '_docId' || k === 'updatedAt' || k === 'updatedBy') continue;
      out[k] = normalizeFirestoreValue(v);
    }
    return out;
  }
  return value;
}

export async function pullCloudSnapshotForRestore(includePrivate: boolean): Promise<{
  data: Record<string, unknown>;
  counts: Record<string, number>;
}> {
  const catalogCols: CloudCollectionKey[] = [
    'courses',
    'batches',
    'notices',
    'events',
    'jobs',
    'jobCirculars',
    'faculty',
    'routines',
    'exams',
  ];
  const privateCols: CloudCollectionKey[] = [
    'applications',
    'payments',
    'certificates',
    'tickets',
    'jobApplications',
  ];
  const targetCols = includePrivate ? [...catalogCols, ...privateCols] : catalogCols;

  const data: Record<string, unknown> = {};
  const counts: Record<string, number> = {};

  const [settingsSnap, ...colResults] = await Promise.all([
    getDoc(doc(db, 'portalSettings', 'site')).catch(() => null),
    ...targetCols.map(async (colName) => {
      try {
        const docs = await listCloudCollection(colName, 200);
        return { colName, docs };
      } catch {
        return { colName, docs: [] };
      }
    }),
  ]);

  if (settingsSnap && settingsSnap.exists()) {
    const payload = (settingsSnap.data() as { payload?: Record<string, unknown> }).payload;
    if (payload && typeof payload === 'object') {
      data.settings = normalizeFirestoreValue(payload);
      counts.settings = 1;
    }
  }

  for (const res of colResults) {
    if (res.docs.length === 0) continue;
    data[res.colName] = res.docs.map((raw) => {
      const cleaned = normalizeFirestoreValue(raw) as Record<string, unknown>;
      if (!cleaned.id && res.colName !== 'applications') {
        cleaned.id = raw._docId;
      }
      return cleaned;
    });
    counts[res.colName] = res.docs.length;
  }

  return { data, counts };
}
