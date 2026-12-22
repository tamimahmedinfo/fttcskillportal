export type ApplicationStatus = 'অপেক্ষমাণ' | 'নির্বাচিত' | 'বাতিল' | 'রিজেক্ট তালিকায় স্থান প্রাপ্ত';

export type TraineeStatus = 'প্রক্রিয়াধীন' | 'প্রশিক্ষণরত' | 'উত্তীর্ণ ও সনদপ্রাপ্ত' | 'চাকরিতে নিযুক্ত';

export interface ApplicationRecord {
  ref: string;
  timestamp: string;
  courseId?: string;
  courseName?: string;
  nameBn: string;
  nameEn: string;
  profession: string;
  fnameBn: string;
  fnameEn: string;
  fProf: string;
  mnameBn: string;
  mnameEn: string;
  dob: string;
  gender?: string;
  nid: string;
  maritalStatus: string;
  religion?: string;
  nationality?: string;
  email?: string;
  division?: string;
  district: string;
  upazila: string;
  postOffice?: string;
  area: string;
  presentVillageEn?: string;
  presentPostEn?: string;
  presentUpazilaEn?: string;
  presentDistrictEn?: string;
  sameAsPresent?: boolean;
  permanentDivisionBn?: string;
  permanentVillageBn?: string;
  permanentPostBn?: string;
  permanentUpazilaBn?: string;
  permanentDistrictBn?: string;
  permanentVillageEn?: string;
  permanentPostEn?: string;
  permanentUpazilaEn?: string;
  permanentDistrictEn?: string;
  mobile: string;
  gMobile: string;
  edu: string;
  inst: string;
  shift: string;
  hasPassport: string;
  passportNo: string;
  prevTraining: string;
  brtaLicense: string;
  photoData?: string;
  nidDocData?: string;
  nidDocName?: string;
  certDocData?: string;
  certDocName?: string;
  signatureData?: string;
  guardianSignatureData?: string;
  appStatus: ApplicationStatus | string;
  traineeStatus?: TraineeStatus | string;
  placedCompany?: string;
  batchId?: string;
  batch?: string;
  level?: string;
  cycleNo?: string;
  examDate?: string;
  examTime?: string;
  jobReady?: boolean;
  preferredWorkArea?: string;
  skillsSummary?: string;
  paymentStatus?: PaymentStatus;
  paymentAmount?: number;
  paymentTrxId?: string;
  paymentMethod?: PaymentMethod;
  paidAt?: string;
}

export type BatchStatus = 'ভর্তি খোলা' | 'চলমান' | 'ভর্তি বন্ধ' | 'সমাপ্ত';

export interface AdmissionBatch {
  id: string;
  batchCode: string;
  title: string;
  courseId: string;
  courseName: string;
  level: string;
  cycleNo: string;
  seats: number;
  applicationFee?: number;
  shifts?: string[];
  applicationStart: string;
  applicationDeadline: string;
  examDate: string;
  examTime: string;
  examVenue: string;
  status: BatchStatus;
  createdAt: string;
}

export interface AttendanceSessionEntry {
  ref: string;
  status: 'উপস্থিত' | 'অনুপস্থিত' | 'বিলম্ব';
}

export interface AttendanceSessionRecord {
  id: string;
  batchId: string;
  date: string;
  presentRefs: string[];
  lateRefs?: string[];
  absentRefs?: string[];
  entries?: AttendanceSessionEntry[];
  smsNotifiedAt?: string;
  updatedAt: string;
}

export interface PublicTraineeRecord {
  ref: string;
  nameBn: string;
  nameEn: string;
  courseName: string;
  shift: string;
  batch: string;
  district: string;
  appStatus: string;
  traineeStatus: TraineeStatus | string;
  placedCompany?: string;
  photoData?: string;
  jobReady?: boolean;
  preferredWorkArea?: string;
  skillsSummary?: string;
}

export interface CourseItem {
  id: string;
  codePrefix: string;
  titleBn: string;
  titleEn: string;
  session: string;
  duration: string;
  seats: number;
  minAge: number;
  maxAge: number;
  shifts: string[];
  active: boolean;
  imageUrl?: string;
  description?: string;
  examDate?: string;
  examVenue?: string;
  admissionFee?: number;
  category?: string;
  eligibility?: string;
  syllabus?: string;
  schedule?: string;
}

export type NoticeTargetType = 'all' | 'course' | 'batch' | 'student';

export interface NoticeItem {
  id: string;
  text: string;
  createdAt: string;
  important?: boolean;
  emergency?: boolean;
  targetType?: NoticeTargetType;
  targetValue?: string;
  attachmentName?: string;
  attachmentData?: string;
}

export interface EventCalendarItem {
  id: string;
  title: string;
  eventDate: string;
  eventTime?: string;
  category: 'পরীক্ষা' | 'ভর্তি' | 'ছুটি' | 'কর্মশালা' | 'জরুরি' | 'সাধারণ';
  location?: string;
  description?: string;
  createdAt: string;
}

export interface EmailLogRecord {
  id: string;
  toEmail: string;
  recipientName: string;
  recipientRef?: string;
  subject: string;
  body: string;
  eventType: 'admission_confirm' | 'payment_receipt' | 'exam_notice' | 'manual' | 'general';
  deliveryMode: 'smtp' | 'logged';
  status: 'sent' | 'logged' | 'failed';
  createdAt: string;
}

export interface AlumniRecord {
  id: string;
  traineeRef: string;
  nameBn: string;
  courseName: string;
  batch: string;
  graduationYear: string;
  mobile: string;
  email?: string;
  currentRole: string;
  companyName: string;
  workLocation: string;
  monthlyIncome?: string;
  notes?: string;
  createdAt: string;
}

export interface AdminSessionInfo {
  role: AdminRoleType;
  username: string;
  displayName: string;
  facultyId?: string;
  assignedCourseIds?: string[];
  authProvider?: 'local' | 'firebase' | 'staff';
}

export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  category: string;
  jobType: string;
  salary: string;
  vacancies: number;
  deadline: string;
  requiredCourse: string;
  description: string;
  active: boolean;
  createdAt: string;
  circularId?: string;
  memoNo?: string;
  qualification?: string;
  circularPdfUrl?: string;
  applicationMode?: 'অনলাইন ও সরাসরি' | 'অনলাইন পোর্টাল' | 'সরাসরি / ডাকযোগে';
}

export interface JobCircularPosition {
  id: string;
  slNo: string;
  postTitle: string;
  tradeName: string;
  vacancies: number;
  qualificationLines: string[];
  honorariumOrSalary?: string;
  category?: string;
  jobType?: string;
  linkedJobId?: string;
}

export interface JobCircularRecord {
  id: string;
  memoNo: string;
  publishDateBn: string;
  publishDateBangla?: string;
  deadline: string;
  deadlineBn?: string;
  title: string;
  issuingAuthority: string;
  issuingOffice: string;
  officeAddress: string;
  officePhone?: string;
  officeWebsite?: string;
  officeEmail?: string;
  policyReference?: string;
  introText: string;
  sloganLine1?: string;
  sloganLine2?: string;
  positions: JobCircularPosition[];
  terms: string[];
  signatoryName: string;
  signatoryDesignation: string;
  signatoryInstitute?: string;
  signatoryDateLabel?: string;
  signatoryMobile?: string;
  signatoryEmail?: string;
  pdfUrl?: string;
  pdfFileName?: string;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface EmployerJobRequest {
  id: string;
  company: string;
  contactPerson: string;
  contactMobile: string;
  contactEmail?: string;
  title: string;
  location: string;
  category: string;
  jobType: string;
  salary: string;
  vacancies: number;
  deadline: string;
  requiredCourse: string;
  description: string;
  submittedAt: string;
  status?: 'অপেক্ষমাণ' | 'অনুমোদিত' | 'বাতিল';
}

export type JobAppStatus = 'আবেদন গৃহীত' | 'শর্টলিস্টেড' | 'সাক্ষাৎকার' | 'নিয়োগপ্রাপ্ত' | 'বাতিল';

export type JobDocumentCategory =
  | 'photo'
  | 'signature'
  | 'cv'
  | 'nid'
  | 'certificate'
  | 'experience'
  | 'license'
  | 'other';

export interface JobDocumentAttachment {
  id: string;
  category: JobDocumentCategory;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface JobAddressInfo {
  careOf: string;
  village: string;
  district: string;
  upazila: string;
  postOffice: string;
  postCode: string;
}

export interface JobEducationInfo {
  examination: string;
  boardOrUniversity: string;
  rollOrSubject: string;
  result: string;
  resultValue?: string;
  groupOrDuration: string;
  passingYear: string;
}

export interface JobExperienceItem {
  employedOn: string;
  organization: string;
  designation: string;
  address: string;
  serviceFrom: string;
  serviceTo: string;
  currentlyWorking: boolean;
  jobDescription: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  ttcRoll?: string;
  applicantName: string;
  applicantNameBn?: string;
  fatherName?: string;
  fatherNameBn?: string;
  motherName?: string;
  motherNameBn?: string;
  dob?: string;
  nationality?: string;
  religion?: string;
  gender?: string;
  hasNid?: string;
  nidNumber?: string;
  hasBirthReg?: string;
  birthRegNumber?: string;
  maritalStatus?: string;
  mobile: string;
  email?: string;
  quota?: string;
  departmentalStatus?: string;
  presentAddress?: JobAddressInfo;
  permanentAddress?: JobAddressInfo;
  sameAsPresent?: boolean;
  ssc?: JobEducationInfo;
  hsc?: JobEducationInfo;
  graduation?: JobEducationInfo;
  masters?: JobEducationInfo;
  hasJobExperience?: boolean;
  jobExperiences?: JobExperienceItem[];
  itProficiency?: string;
  declarationAccepted?: boolean;
  trade: string;
  experience: string;
  notes: string;
  photoData?: string;
  signatureData?: string;
  documents?: JobDocumentAttachment[];
  interviewDate?: string;
  interviewTime?: string;
  interviewVenue?: string;
  adminRemarks?: string;
  trackingPin?: string;
  status: JobAppStatus;
  appliedAt: string;
  updatedAt?: string;
}

export interface PortalStats {
  totalApplications?: number;
  selectedTrainees: number;
  activeJobs: number;
  placedTrainees: number;
}

export interface JobPortalStats {
  totalJobs: number;
  totalVacancies: number;
  totalApplications?: number;
  shortlistedCount: number;
  interviewCount: number;
  placedCount: number;
}

export type PdfTemplateId = 'classic' | 'royal' | 'modern' | 'heritage' | 'monochrome';

export interface SiteSettings {
  govtHeaderLine1: string;
  govtHeaderLine2: string;
  govtTitleEn: string;
  instituteNameBn: string;
  instituteNameEn: string;
  portalShortName: string;
  addressBn: string;
  addressEn: string;
  websiteUrl: string;
  officeHours: string;
  sessionLabel: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  govtSealUrl: string;
  ttcLogoUrl: string;
  projectLogoUrl: string;
  faviconUrl?: string;
  supportLabel: string;
  supportName: string;
  supportRole: string;
  supportPhone: string;
  principalSignatureUrl: string;
  instructorSignatureUrl: string;
  invigilatorSignatureUrl: string;
  admitCardTemplate?: PdfTemplateId;
  applicationFormTemplate?: PdfTemplateId;
  transcriptTemplate?: PdfTemplateId;
  resultNoticeTemplate?: PdfTemplateId;
  idCardTemplate?: PdfTemplateId;
  attendanceSheetTemplate?: PdfTemplateId;
  jobApplicationTemplate?: PdfTemplateId;
  jobCircularTemplate?: PdfTemplateId;
  receiptDesign?: ReceiptDesignConfig;
  // Theme & Appearance Controls
  themePrimaryColor?: string;
  themeSecondaryColor?: string;
  themeAccentColor?: string;
  themeAccentDarkColor?: string;
  themeAccentBrightColor?: string;
  themeSoftBgColor?: string;
  themePageBgColor?: string;
  themeCardBgColor?: string;
  themeTextColor?: string;
  themeMutedTextColor?: string;
  themeBorderColor?: string;
  themeHeroStartColor?: string;
  themeHeroEndColor?: string;
  themeCardRadius?: number;
  themeFontFamily?: string;
  themeFontSize?: number;
  // Top Announcement Banner
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementBgColor?: string;
  announcementTextColor?: string;
  announcementLink?: string;
  // Editable Hero Buttons & Footer Copy
  heroPrimaryBtnText?: string;
  heroSecondaryBtnText?: string;
  heroResultsBtnText?: string;
  heroJobsBtnText?: string;
  supportEmail?: string;
  footerCopyrightText?: string;
  // Homepage Section Visibility Toggles
  showHeroSection?: boolean;
  showNoticesSection?: boolean;
  showCoursesSection?: boolean;
  showResultsSection?: boolean;
  showFacultySection?: boolean;
  showJobsSection?: boolean;
  showFaqSection?: boolean;
}

export interface PublicCertificateSummary {
  id: string;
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
  status: CertificateStatus;
}

export interface PublishedResultsOverview {
  admissionResults: AdmissionExamResultRecord[];
  admissionNotices: AdmissionNoticeSheet[];
  courseResults: StudentMarkRecord[];
  activeCertificatesCount: number;
  admissionTotalCount?: number;
  admissionMeritCount: number;
  admissionWaitingCount: number;
  courseTotalCount?: number;
  coursePassedCount: number;
  coursePassRate: number;
}

export interface PortalSummaryResponse {
  stats: PortalStats;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  batchCounts?: Record<string, number>;
  notices: NoticeItem[];
  featuredJobs: JobPosting[];
  featuredCirculars?: JobCircularRecord[];
  placedHighlights: PublicTraineeRecord[];
  faculty?: PublicFacultyMember[];
  settings?: SiteSettings;
  publishedResults?: PublishedResultsOverview;
}

export interface SearchResponse {
  status: 'success' | 'error';
  message?: string;
  data?: ApplicationRecord;
  suggestedFee?: number;
  admissionResult?: AdmissionExamResultRecord;
  courseResult?: StudentMarkRecord;
  payments?: PaymentRecord[];
  smsNotifications?: SmsNotificationRecord[];
}

export interface ApplyFilePayload {
  data: string;
  type: string;
  name: string;
}

export interface ApplyPayload {
  courseId?: string;
  batchId?: string;
  nameBn: string;
  nameEn: string;
  profession: string;
  dob: string;
  nid: string;
  maritalStatus: string;
  religion: string;
  nationality: string;
  email?: string;
  fatherNameBn: string;
  fatherNameEn: string;
  fatherProfession: string;
  motherNameBn: string;
  motherNameEn: string;
  mobile: string;
  guardianMobile: string;
  division?: string;
  district: string;
  upazila: string;
  postOffice: string;
  area: string;
  presentVillageEn: string;
  presentPostEn: string;
  presentUpazilaEn: string;
  presentDistrictEn: string;
  sameAsPresent: boolean;
  permanentDivisionBn?: string;
  permanentDistrictBn: string;
  permanentUpazilaBn: string;
  permanentPostBn: string;
  permanentVillageBn: string;
  permanentVillageEn: string;
  permanentPostEn: string;
  permanentUpazilaEn: string;
  permanentDistrictEn: string;
  education: string;
  institution: string;
  shift: string;
  hasPassport: string;
  passportNo: string;
  prevTraining: string;
  brtaLicense: string;
  photo: ApplyFilePayload | null;
  nidFile: ApplyFilePayload | null;
  certFile: ApplyFilePayload | null;
  photoDataUrl?: string;
  nidDocDataUrl?: string;
  nidDocName?: string;
  certDocDataUrl?: string;
  certDocName?: string;
  signatureData?: string;
  guardianSignatureData?: string;
}

export interface ApplyResponse {
  status: 'success' | 'duplicate' | 'error';
  refNo?: string;
  message?: string;
  suggestedFee?: number;
  autoSms?: SmsNotificationRecord | null;
}

export type CertificateStatus = 'সক্রিয়' | 'স্থগিত' | 'বাতিল';

export interface CertificateRecord {
  id: string;
  certNo: string;
  traineeRef: string;
  traineeNameBn: string;
  traineeNameEn: string;
  fatherNameBn: string;
  courseName: string;
  batchTitle: string;
  level: string;
  issueDate: string;
  grade: string;
  status: CertificateStatus;
  remarks?: string;
  createdAt: string;
}

export type FacultyStatus = 'কর্মরত' | 'ছুটিতে' | 'অবসরপ্রাপ্ত';

export interface FacultyEducationEntry {
  degree: string;
  institution: string;
  year?: string;
  result?: string;
}

export interface FacultyExperienceEntry {
  role: string;
  organization: string;
  duration?: string;
  summary?: string;
}

export interface FacultySocialLinks {
  linkedin?: string;
  facebook?: string;
  portfolio?: string;
  youtube?: string;
}

export interface FacultyMember {
  id: string;
  employeeId?: string;
  nameBn: string;
  nameEn: string;
  designation: string;
  department: string;
  courseId?: string;
  assignedCourseIds?: string[];
  qualification: string;
  phone: string;
  email?: string;
  joiningDate?: string;
  officeRoom?: string;
  officeHours?: string;
  specialization?: string;
  skills?: string[];
  certifications?: string[];
  educationHistory?: FacultyEducationEntry[];
  experienceHistory?: FacultyExperienceEntry[];
  achievements?: string[];
  languages?: string[];
  researchOrProjects?: string;
  socialLinks?: FacultySocialLinks;
  showContactPublic?: boolean;
  photoData?: string;
  status: FacultyStatus;
  bio?: string;
  showOnPublic: boolean;
  createdAt: string;
  updatedAt?: string;
  hasLoginAccount?: boolean;
  loginUsername?: string;
  loginActive?: boolean;
}

export interface PublicFacultyMember {
  id: string;
  employeeId?: string;
  nameBn: string;
  nameEn: string;
  designation: string;
  department: string;
  courseId?: string;
  assignedCourseIds?: string[];
  qualification: string;
  joiningDate?: string;
  officeRoom?: string;
  officeHours?: string;
  specialization?: string;
  skills?: string[];
  certifications?: string[];
  educationHistory?: FacultyEducationEntry[];
  experienceHistory?: FacultyExperienceEntry[];
  achievements?: string[];
  languages?: string[];
  researchOrProjects?: string;
  socialLinks?: FacultySocialLinks;
  publicPhone?: string;
  publicEmail?: string;
  photoData?: string;
  bio?: string;
  status: FacultyStatus;
  updatedAt?: string;
}

export interface TrainerSessionInfo {
  accountId: string;
  username: string;
  displayName: string;
  role: AdminRoleType;
  facultyId: string;
  assignedCourseIds: string[];
}

export interface TrainerDashboardResponse {
  status: 'success';
  session: TrainerSessionInfo;
  profile: FacultyMember;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  attendanceLogs: AttendanceSessionRecord[];
  marks: StudentMarkRecord[];
  admissionResults: AdmissionExamResultRecord[];
  certificates: CertificateRecord[];
  routines: ClassRoutineItem[];
  exams: ExamScheduleItem[];
  notices: NoticeItem[];
}

export type TicketStatus = 'খোলা' | 'প্রক্রিয়াধীন' | 'সমাধানকৃত' | 'বন্ধ';
export type TicketPriority = 'সাধারণ' | 'উচ্চ' | 'জরুরি';

export interface SupportTicket {
  id: string;
  ticketNo: string;
  applicantName: string;
  mobile: string;
  refNo?: string;
  category: string;
  subject: string;
  message: string;
  priority: TicketPriority;
  status: TicketStatus;
  adminReply?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
}

export type ResultGrade =
  | 'Competent (A+)'
  | 'Competent (A)'
  | 'Competent (B)'
  | 'Pass'
  | 'Not Yet Competent (F)';

export interface StudentMarkRecord {
  id: string;
  traineeRef: string;
  traineeNameBn: string;
  traineeNameEn: string;
  fatherNameBn: string;
  courseId?: string;
  courseName: string;
  batchId?: string;
  batchTitle: string;
  shift: string;
  writtenMarks: number;
  practicalMarks: number;
  vivaMarks: number;
  attendanceMarks: number;
  totalMarks: number;
  grade: ResultGrade | string;
  passed: boolean;
  published: boolean;
  remarks?: string;
  updatedAt: string;
}

export type AdmissionExamResultStatus =
  | 'নির্বাচিত (Merit)'
  | 'অপেক্ষমাণ (Waiting)'
  | 'অকৃতকার্য';

export interface AdmissionExamResultRecord {
  id: string;
  applicantRef: string;
  applicantNameBn: string;
  applicantNameEn: string;
  fatherNameBn: string;
  courseId?: string;
  courseName: string;
  batchId?: string;
  batchTitle: string;
  shift: string;
  writtenScore: number;
  practicalVivaScore: number;
  totalScore: number;
  meritRank?: number;
  resultStatus: AdmissionExamResultStatus;
  published: boolean;
  remarks?: string;
  updatedAt: string;
}

export interface AdmissionNoticeInstruction {
  label: string;
  text: string;
}

export interface AdmissionNoticeSheet {
  id: string;
  batchId?: string;
  courseId?: string;
  courseTitle: string;
  projectTitle: string;
  memoNo: string;
  noticeDateBn: string;
  officeHeadline: string;
  officeContactLine: string;
  leftSloganLine1: string;
  leftSloganLine2: string;
  introText: string;
  morningMeritRolls: string[];
  morningWaitingRolls: string[];
  afternoonMeritRolls: string[];
  afternoonWaitingRolls: string[];
  instructions: AdmissionNoticeInstruction[];
  principalName: string;
  principalDesignation: string;
  ccList: string[];
  published: boolean;
  updatedAt: string;
}

export type PaymentMethod =
  | 'bKash'
  | 'Nagad'
  | 'Rocket'
  | 'Upay'
  | 'CellFin'
  | 'Net Banking'
  | 'Card'
  | 'Office Counter';
export type PaymentChannelCategory = 'CARDS' | 'MOBILE_BANKING' | 'NET_BANKING' | 'COUNTER';
export type PaymentStatus = 'পরিশোধিত' | 'অপেক্ষমাণ' | 'মওকুফ (সরকারি)';
export type PaymentReconciliationStatus = 'যাচাইকৃত' | 'অপেক্ষমাণ' | 'অমিল / রিভিউ';

export interface PaymentRecord {
  id: string;
  trxId: string;
  applicantRef: string;
  applicantNameBn: string;
  courseId?: string;
  courseName: string;
  mobile: string;
  amount: number;
  method: PaymentMethod;
  channelCategory?: PaymentChannelCategory;
  providerName?: string;
  maskedAccount?: string;
  payerMobile?: string;
  purpose: string;
  status: PaymentStatus;
  reconciliationStatus?: PaymentReconciliationStatus;
  reconciledAt?: string;
  reconciledBy?: string;
  reconciliationNote?: string;
  smsSent: boolean;
  paidAt: string;
  verifiedBy?: string;
  feeType?: 'admission' | 'course' | 'installment' | 'certificate' | 'other';
  installmentNo?: number;
  refundStatus?: 'none' | 'refunded';
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: string;
}

export type ReceiptTemplateStyle =
  | 'classic'
  | 'dual_copy'
  | 'thermal'
  | 'minimal'
  | 'modern_card'
  | 'govt_border';

export type ReceiptHeaderBgStyle = 'white' | 'tinted' | 'solid';
export type ReceiptBorderStyle = 'solid' | 'double' | 'rounded' | 'dashed' | 'minimal';
export type ReceiptFontScale = 'compact' | 'normal' | 'large';
export type ReceiptLogoLayout = 'left' | 'dual' | 'center' | 'right';
export type ReceiptLogoShape = 'square' | 'circle' | 'rounded';
export type ReceiptWatermarkType = 'logo' | 'text';

export interface ReceiptDesignConfig {
  defaultTemplate: ReceiptTemplateStyle;
  primaryColor: string;
  accentColor: string;
  headerBgStyle: ReceiptHeaderBgStyle;
  borderStyle: ReceiptBorderStyle;
  fontScale: ReceiptFontScale;
  logoLayout: ReceiptLogoLayout;
  logoSizePx: number;
  logoShape: ReceiptLogoShape;
  primaryLogoUrl: string;
  secondaryLogoUrl: string;
  showSecondaryLogo: boolean;
  showWatermark: boolean;
  watermarkType: ReceiptWatermarkType;
  watermarkText: string;
  watermarkOpacity: number;
  showQrCode: boolean;
  showAmountInWordsEn: boolean;
  showStaggeredSignatures: boolean;
  showPrincipalSignatureImg: boolean;
  headerTopLine: string;
  footerNote: string;
  signLeftLabel: string;
  signMiddleLabel: string;
  signRightLabel: string;
}

export interface MoneyReceiptLineItem {
  id: string;
  title: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface MoneyReceiptRecord {
  id: string;
  receiptNo: string;
  issuedDate: string;
  payerNameBn: string;
  payerRef: string;
  courseName: string;
  batchTitle: string;
  mobile: string;
  method: string;
  trxRef: string;
  items: MoneyReceiptLineItem[];
  subtotal: number;
  discount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  status: 'পরিশোধিত' | 'আংশিক' | 'বকেয়া' | 'বাতিল';
  remarks: string;
  issuedBy: string;
  verifyCode: string;
  voidReason?: string;
  voidedAt?: string;
  createdAt: string;
}

export interface MfsMerchantWalletConfig {
  bKashNumber: string;
  bKashAccountType: 'Merchant' | 'Personal';
  nagadNumber: string;
  nagadAccountType: 'Merchant' | 'Personal';
  rocketNumber: string;
  rocketAccountType: 'Merchant' | 'Personal';
  updatedAt?: string;
}

export interface MfsPaymentIntentRecord {
  id: string;
  intentRef: string;
  applicantRef: string;
  applicantNameBn: string;
  mobile: string;
  courseId?: string;
  courseName: string;
  provider: 'bKash' | 'Nagad' | 'Rocket';
  amount: number;
  purpose: string;
  status: 'initiated' | 'pending_verification' | 'verified' | 'expired';
  verificationMode: 'live_api' | 'merchant_statement';
  gatewayPaymentId?: string;
  trxId?: string;
  paymentId?: string;
  receiptId?: string;
  receiptNo?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface MfsStatementRecord {
  id: string;
  provider: 'bKash' | 'Nagad' | 'Rocket';
  trxId: string;
  amount: number;
  senderMobile?: string;
  reference?: string;
  source: 'webhook' | 'admin_import';
  rawSnippet: string;
  claimedByPaymentId?: string;
  claimedByReceiptNo?: string;
  claimedAt?: string;
  importedAt: string;
}

export interface ExpenseRecord {
  id: string;
  voucherNo: string;
  date: string;
  category:
    | 'বিদ্যুৎ/পানি বিল'
    | 'অফিস সরবরাহ'
    | 'প্রশিক্ষণ উপকরণ'
    | 'রক্ষণাবেক্ষণ'
    | 'সম্মানী/ভাতা'
    | 'আপ্যায়ন'
    | 'অন্যান্য';
  title: string;
  amount: number;
  method: string;
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export type SmsEventType =
  | 'application_submitted'
  | 'admission_selected'
  | 'merit_published'
  | 'payment_confirmed'
  | 'admit_ready'
  | 'custom';

export type SmsDeliveryStatus = 'Delivered (Simulated)' | 'Queued' | 'Failed (Simulated)';

export interface SmsNotificationRecord {
  id: string;
  smsId: string;
  recipientRef?: string;
  recipientName: string;
  mobile: string;
  eventType: SmsEventType;
  eventLabelBn: string;
  senderId: string;
  gatewayName: string;
  message: string;
  charCount: number;
  segments: number;
  status: SmsDeliveryStatus;
  trxId?: string;
  amount?: number;
  sentAt: string;
  autoTriggered: boolean;
}

export interface SmsAutomationConfig {
  enabled: boolean;
  senderId: string;
  autoOnApply: boolean;
  autoOnAdmissionSelected: boolean;
  autoOnMeritPublished: boolean;
  autoOnPaymentConfirmed: boolean;
  applyTemplate: string;
  selectedTemplate: string;
  meritTemplate: string;
  paymentTemplate: string;
}

export interface StudentProfile {
  id: string;
  mobile: string;
  nameBn: string;
  nameEn: string;
  profession: string;
  dob: string;
  nid: string;
  birthRegNumber?: string;
  gender?: string;
  maritalStatus: string;
  religion: string;
  nationality: string;
  email?: string;
  guardianMobile: string;
  fatherNameBn: string;
  fatherNameEn: string;
  fatherProfession: string;
  motherNameBn: string;
  motherNameEn: string;
  quota?: string;
  departmentalStatus?: string;
  // Present Address
  division?: string;
  district: string;
  upazila: string;
  postOffice: string;
  postCode?: string;
  area: string;
  presentVillageEn?: string;
  presentPostEn?: string;
  presentUpazilaEn?: string;
  presentDistrictEn?: string;
  // Permanent Address
  sameAsPresent: boolean;
  permanentDivisionBn?: string;
  permanentDistrictBn?: string;
  permanentUpazilaBn?: string;
  permanentPostBn?: string;
  permanentPostCode?: string;
  permanentVillageBn?: string;
  permanentVillageEn?: string;
  permanentPostEn?: string;
  permanentUpazilaEn?: string;
  permanentDistrictEn?: string;
  // Education & Training
  education: string;
  institution: string;
  preferredShift?: string;
  hasPassport: string;
  passportNo?: string;
  prevTraining: string;
  brtaLicense: string;
  ssc?: JobEducationInfo;
  hsc?: JobEducationInfo;
  graduation?: JobEducationInfo;
  masters?: JobEducationInfo;
  // Experience & Skills
  hasJobExperience?: boolean;
  jobExperiences?: JobExperienceItem[];
  itProficiency?: string;
  skillsSummary?: string;
  preferredWorkArea?: string;
  jobReady?: boolean;
  linkedRoll?: string;
  // Media & Documents Vault
  photoData?: string;
  signatureData?: string;
  guardianSignatureData?: string;
  nidDocData?: string;
  nidDocName?: string;
  certDocData?: string;
  certDocName?: string;
  documents?: JobDocumentAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface ClassRoutineItem {
  id: string;
  courseId: string;
  courseName: string;
  batchId?: string;
  batchTitle: string;
  shift: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  instructorName: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ExamScheduleItem {
  id: string;
  title: string;
  courseId: string;
  courseName: string;
  batchId?: string;
  batchTitle: string;
  examType: 'লিখিত' | 'ব্যবহারিক' | 'মৌখিক' | 'মডেল টেস্ট' | 'চূড়ান্ত মূল্যায়ন';
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  totalMarks: number;
  passMarks: number;
  published: boolean;
  createdAt: string;
}

export interface ScholarshipWaiverRecord {
  id: string;
  applicantRef: string;
  studentNameBn: string;
  courseName: string;
  type: 'বৃত্তি (Scholarship)' | 'ফি মওকুফ (Waiver)' | 'বিশেষ ছাড় (Discount)';
  discountMode: 'fixed' | 'percent';
  value: number;
  calculatedAmount: number;
  reason: string;
  status: 'অনুমোদিত' | 'বিবেচনাধীন' | 'বাতিল';
  grantedAt: string;
}

export interface DuplicateCertRequest {
  id: string;
  certNo: string;
  traineeRef: string;
  studentNameBn: string;
  mobile: string;
  reason: string;
  status: 'অপেক্ষমাণ' | 'অনুমোদিত' | 'ইস্যুকৃত' | 'প্রত্যাখ্যাত';
  adminNote?: string;
  requestedAt: string;
  resolvedAt?: string;
}

export interface StaffAttendanceRecord {
  id: string;
  date: string;
  staffId: string;
  staffNameBn: string;
  designation: string;
  status: 'উপস্থিত' | 'অনুপস্থিত' | 'বিলম্ব' | 'ছুটি';
  note?: string;
  updatedAt: string;
}

export interface StaffSalaryRecord {
  id: string;
  staffId: string;
  staffNameBn: string;
  designation: string;
  month: string;
  basicSalary: number;
  bonus: number;
  deduction: number;
  netSalary: number;
  status: 'পরিশোধিত' | 'বকেয়া';
  method: string;
  paidAt?: string;
  note?: string;
}

export interface StudentFeedbackItem {
  id: string;
  profileId?: string;
  mobile: string;
  studentNameBn: string;
  refNo?: string;
  category: 'মতামত / ফিডব্যাক' | 'অভিযোগ';
  rating?: number;
  subject: string;
  message: string;
  status: 'নতুন' | 'পর্যালোচনাধীন' | 'সমাধানকৃত';
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogRecord {
  id: string;
  actor: string;
  role: string;
  module: string;
  action: string;
  detail: string;
  createdAt: string;
}

export type AdminRoleType = 'super_admin' | 'accountant' | 'trainer' | 'operator';

export interface StaffAccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: AdminRoleType;
  active: boolean;
  facultyId?: string;
  assignedCourseIds?: string[];
  createdAt: string;
}

export interface SecuritySettingsState {
  twoFactorEnabled: boolean;
  twoFactorPinSet: boolean;
  sessionTimeoutHours: number;
}

export interface StudentAttendanceSummary {
  totalSessions: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  percentage: number;
  recentRecords: Array<{
    date: string;
    batchTitle: string;
    status: 'উপস্থিত' | 'অনুপস্থিত' | 'বিলম্ব';
  }>;
}

export interface StudentDueSummary {
  totalCourseFee: number;
  totalWaiver: number;
  totalPaid: number;
  totalRefunded: number;
  dueAmount: number;
}

export interface StudentProfileActivityResponse {
  profile: StudentProfile;
  applications: ApplicationRecord[];
  jobApplications: JobApplication[];
  certificates: CertificateRecord[];
  payments: PaymentRecord[];
  routines?: ClassRoutineItem[];
  exams?: ExamScheduleItem[];
  attendanceSummary?: StudentAttendanceSummary;
  admissionResults?: AdmissionExamResultRecord[];
  courseResults?: StudentMarkRecord[];
  scholarships?: ScholarshipWaiverRecord[];
  notices?: NoticeItem[];
  events?: EventCalendarItem[];
  certRequests?: DuplicateCertRequest[];
  feedback?: StudentFeedbackItem[];
  dueSummary?: StudentDueSummary;
}

export type MailUserKind = 'admin' | 'staff' | 'trainer' | 'student';

export type MailFolder = 'inbox' | 'starred' | 'sent' | 'drafts' | 'archive' | 'trash';

export type MailLabel =
  | 'সাধারণ'
  | 'ভর্তি'
  | 'পরীক্ষা ও ফলাফল'
  | 'পেমেন্ট'
  | 'উপস্থিতি'
  | 'জরুরি'
  | 'অফিশিয়াল নোটিশ';

export interface MailParticipant {
  id: string;
  kind: MailUserKind;
  displayName: string;
  internalAddress: string;
  roleLabelBn: string;
}

export interface MailAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface MailRecipientState {
  read: boolean;
  readAt?: string;
  starred: boolean;
  archived: boolean;
  trashed: boolean;
  deletedPermanently?: boolean;
}

export interface InternalMailMessage {
  id: string;
  threadId: string;
  subject: string;
  body: string;
  label: MailLabel;
  sender: MailParticipant;
  recipients: MailParticipant[];
  broadcastLabel?: string;
  attachments?: MailAttachment[];
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  senderState: MailRecipientState;
  recipientStates: Record<string, MailRecipientState>;
}

export interface InternalMailViewItem {
  id: string;
  threadId: string;
  subject: string;
  body: string;
  snippet: string;
  label: MailLabel;
  sender: MailParticipant;
  recipients: MailParticipant[];
  broadcastLabel?: string;
  attachments?: MailAttachment[];
  isDraft: boolean;
  isSender: boolean;
  createdAt: string;
  updatedAt: string;
  state: MailRecipientState;
  threadCount: number;
}

export interface InternalMailDirectoryEntry {
  id: string;
  kind: MailUserKind | 'broadcast';
  displayName: string;
  internalAddress: string;
  roleLabelBn: string;
  subtitle?: string;
  broadcastType?:
    | 'all_trainers'
    | 'all_staff'
    | 'all_students'
    | 'course_students'
    | 'batch_students';
  targetId?: string;
}

export interface InternalMailFolderCounts {
  inbox: number;
  unreadInbox: number;
  starred: number;
  sent: number;
  drafts: number;
  archive: number;
  trash: number;
}

export interface InternalMailSummaryResponse {
  status: 'success';
  me: MailParticipant;
  counts: InternalMailFolderCounts;
}

export interface AdminStudentLinkedApp {
  ref: string;
  courseName?: string;
  batch?: string;
  shift: string;
  appStatus: string;
  traineeStatus: string;
  paymentStatus?: string;
  paymentAmount?: number;
  submittedAt: string;
}

export interface AdminStudentUserSummary {
  id: string;
  mobile: string;
  nameBn: string;
  nameEn: string;
  email?: string;
  nid: string;
  dob: string;
  gender?: string;
  maritalStatus?: string;
  religion?: string;
  profession?: string;
  fatherNameBn: string;
  motherNameBn: string;
  guardianMobile: string;
  division?: string;
  district: string;
  upazila: string;
  postOffice?: string;
  area?: string;
  education: string;
  institution?: string;
  linkedRoll?: string;
  jobReady?: boolean;
  hasPhoto: boolean;
  photoData?: string;
  hasNidDoc: boolean;
  nidDocName?: string;
  hasCertDoc: boolean;
  certDocName?: string;
  documentsCount: number;
  submittedRefs: string[];
  applications: AdminStudentLinkedApp[];
  applicationsCount: number;
  jobAppsCount: number;
  totalPaidAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStudentUsersStats {
  totalAccounts: number;
  linkedWithApps: number;
  totalLinkedApps: number;
  withDocuments: number;
  jobReadyCount: number;
}

export interface AdminStudentUserDetail {
  profile: StudentProfile;
  submittedRefs: string[];
  applications: ApplicationRecord[];
  payments: PaymentRecord[];
  jobApplications: Array<{
    id: string;
    jobTitle: string;
    company: string;
    trade: string;
    status: string;
    appliedAt: string;
  }>;
}

export interface SupportPresetQa {
  id: string;
  question: string;
  answer: string;
  category?: string;
  linkLabel?: string;
  linkPath?: string;
  order: number;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}
