import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import { EASE_SMOOTH } from '../components/MotionPrimitives';
import { PaymentSimulationModal } from '../components/PaymentSimulationModal';
import { PortalHeader } from '../components/PortalHeader';
import { SignatureInput } from '../components/SignatureInput';
import { SimulatedSmsCard, SimulatedSmsModal } from '../components/SimulatedSmsPreview';
import { SupportFooter } from '../components/SupportFooter';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { useStudentSession } from '../hooks/useStudentSession';
import { auth } from '../lib/firebase';
import { saveCloudApplication } from '../services/firebaseBackend';
import { sanitizeDigitsInput, sanitizePhoneInput } from '../utils/bengaliText';
import {
  formatFeeLabelBn,
  resolveEntityFee,
  resolveEntityShifts,
} from '../utils/batchConfig';
import {
  BD_DIVISIONS,
  getDistrictEn,
  getDistrictsByDivision,
  getUpazilaEn,
  getUpazilasByDistrict,
} from '../data/bdLocations';
import type {
  AdmissionBatch,
  ApplyFilePayload,
  ApplyPayload,
  ApplyResponse,
  CourseItem,
  PaymentRecord,
  PortalSummaryResponse,
  SmsNotificationRecord,
  StudentProfile,
} from '../types';

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

const BTN_COLOR = '#0c3b2e';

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

function validPhone(v: string): boolean {
  return v.length === 11 && v.startsWith('01');
}

function readFileAsBase64(file: File | null): Promise<ApplyFilePayload | null> {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const resultStr = String(reader.result || '');
      resolve({
        data: resultStr.split(',')[1] || '',
        type: file.type,
        name: file.name,
      });
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

const ADMISSION_DRAFT_KEY = 'ttc_admission_draft_v1';
const SAFE_PHOTO_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const SAFE_DOC_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
]);

function formatBytesShort(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface FileState {
  file: File | null;
  previewUrl: string;
  fileName: string;
}

const INITIAL_FILE_STATE: FileState = {
  file: null,
  previewUrl: '',
  fileName: '',
};

interface ApplyPageProps {
  currentPath: string;
  initialCourseId?: string;
  initialBatchId?: string;
  onNavigate: (path: string) => void;
}

export function ApplyPage({
  currentPath,
  initialCourseId,
  initialBatchId,
  onNavigate,
}: ApplyPageProps) {
  const settings = useSiteSettings();
  const studentSession = useStudentSession();
  const [profilePrefilledId, setProfilePrefilledId] = useState('');
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batches, setBatches] = useState<AdmissionBatch[]>([]);
  const [courseId, setCourseId] = useState(initialCourseId || 'driving-auto');
  const [batchId, setBatchId] = useState(initialBatchId || '');

  // ০১, ১১, ১৩, ১৪, ১৫ - Personal Information
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [profession, setProfession] = useState('');
  const [dob, setDob] = useState('');
  const [nid, setNid] = useState('');
  const [religion, setReligion] = useState('');
  const [nationality, setNationality] = useState('বাংলাদেশি');
  const [maritalStatus, setMaritalStatus] = useState('');

  // ০২, ০৩ - Family Information
  const [fatherNameBn, setFatherNameBn] = useState('');
  const [fatherNameEn, setFatherNameEn] = useState('');
  const [fatherProfession, setFatherProfession] = useState('');
  const [motherNameBn, setMotherNameBn] = useState('');
  const [motherNameEn, setMotherNameEn] = useState('');

  // ০৪, ০৫ - Contact
  const [mobile, setMobile] = useState('');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [email, setEmail] = useState('');

  // ০৭ - Present Address (Bangla)
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [postOffice, setPostOffice] = useState('');
  const [area, setArea] = useState('');

  // ০৮ - Present Address (English)
  const [presentVillageEn, setPresentVillageEn] = useState('');
  const [presentPostEn, setPresentPostEn] = useState('');
  const [presentUpazilaEn, setPresentUpazilaEn] = useState('');
  const [presentDistrictEn, setPresentDistrictEn] = useState('');

  // ০৯ & ১০ - Permanent Address (Bangla & English)
  const [sameAsPresent, setSameAsPresent] = useState(false);
  const [permanentDivisionBn, setPermanentDivisionBn] = useState('');
  const [permanentDistrictBn, setPermanentDistrictBn] = useState('');
  const [permanentUpazilaBn, setPermanentUpazilaBn] = useState('');
  const [permanentPostBn, setPermanentPostBn] = useState('');
  const [permanentVillageBn, setPermanentVillageBn] = useState('');
  const [permanentVillageEn, setPermanentVillageEn] = useState('');
  const [permanentPostEn, setPermanentPostEn] = useState('');
  const [permanentUpazilaEn, setPermanentUpazilaEn] = useState('');
  const [permanentDistrictEn, setPermanentDistrictEn] = useState('');

  // ১১ & Course/Additional
  const [education, setEducation] = useState('');
  const [institution, setInstitution] = useState('');
  const [shift, setShift] = useState('');
  const [hasPassport, setHasPassport] = useState('না');
  const [passportNo, setPassportNo] = useState('');
  const [brtaLicense, setBrtaLicense] = useState('না');
  const [prevTraining, setPrevTraining] = useState('না');

  // ১৬ - Attachments & Signatures
  const [photoState, setPhotoState] = useState<FileState>(INITIAL_FILE_STATE);
  const [nidState, setNidState] = useState<FileState>(INITIAL_FILE_STATE);
  const [certState, setCertState] = useState<FileState>(INITIAL_FILE_STATE);
  const [signatureData, setSignatureData] = useState('');
  const [guardianSignatureData, setGuardianSignatureData] = useState('');

  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedFee, setSubmittedFee] = useState<number>(500);
  const [submittedSmsList, setSubmittedSmsList] = useState<SmsNotificationRecord[]>([]);
  const [submittedPayment, setSubmittedPayment] = useState<PaymentRecord | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [inspectSms, setInspectSms] = useState<SmsNotificationRecord | null>(null);
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(ADMISSION_DRAFT_KEY));
    } catch {
      return false;
    }
  });
  const [previewDocModal, setPreviewDocModal] = useState<{
    title: string;
    dataUrl: string;
    isPdf: boolean;
  } | null>(null);

  useEffect(() => {
    fetch('/api/portal-summary')
      .then((res) => res.json())
      .then((data: PortalSummaryResponse) => {
        let nextCourseId = initialCourseId || courseId;
        if (Array.isArray(data.courses) && data.courses.length > 0) {
          setCourses(data.courses);
          if (initialCourseId && data.courses.some((c) => c.id === initialCourseId)) {
            nextCourseId = initialCourseId;
            setCourseId(initialCourseId);
          } else if (!data.courses.some((c) => c.id === courseId)) {
            nextCourseId = data.courses[0].id;
            setCourseId(nextCourseId);
          }
        }
        if (Array.isArray(data.batches)) {
          setBatches(data.batches);
          const matching = data.batches.filter((b) => b.courseId === nextCourseId);
          const preferred =
            (initialBatchId && matching.find((b) => b.id === initialBatchId)) ||
            matching.find((b) => b.status === 'ভর্তি খোলা') ||
            matching[0];
          if (preferred) setBatchId(preferred.id);
        }
      })
      .catch(() => {});
  }, [initialCourseId, initialBatchId]);

  useEffect(() => {
    if (submittedRef) return;
    if (!nameBn.trim() && !mobile.trim() && !nid.trim() && !fatherNameBn.trim()) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          ADMISSION_DRAFT_KEY,
          JSON.stringify({
            courseId,
            batchId,
            nameBn,
            nameEn,
            profession,
            dob,
            nid,
            religion,
            nationality,
            maritalStatus,
            fatherNameBn,
            fatherNameEn,
            fatherProfession,
            motherNameBn,
            motherNameEn,
            mobile,
            guardianMobile,
            email,
            division,
            district,
            upazila,
            postOffice,
            area,
            presentVillageEn,
            presentPostEn,
            presentUpazilaEn,
            presentDistrictEn,
            sameAsPresent,
            permanentDivisionBn,
            permanentDistrictBn,
            permanentUpazilaBn,
            permanentPostBn,
            permanentVillageBn,
            permanentVillageEn,
            permanentPostEn,
            permanentUpazilaEn,
            permanentDistrictEn,
            education,
            institution,
            shift,
            hasPassport,
            passportNo,
            brtaLicense,
            prevTraining,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    submittedRef,
    courseId,
    batchId,
    nameBn,
    nameEn,
    profession,
    dob,
    nid,
    religion,
    nationality,
    maritalStatus,
    fatherNameBn,
    fatherNameEn,
    fatherProfession,
    motherNameBn,
    motherNameEn,
    mobile,
    guardianMobile,
    email,
    division,
    district,
    upazila,
    postOffice,
    area,
    presentVillageEn,
    presentPostEn,
    presentUpazilaEn,
    presentDistrictEn,
    sameAsPresent,
    permanentDivisionBn,
    permanentDistrictBn,
    permanentUpazilaBn,
    permanentPostBn,
    permanentVillageBn,
    permanentVillageEn,
    permanentPostEn,
    permanentUpazilaEn,
    permanentDistrictEn,
    education,
    institution,
    shift,
    hasPassport,
    passportNo,
    brtaLicense,
    prevTraining,
  ]);

  function handleRestoreAdmissionDraft() {
    try {
      const raw = localStorage.getItem(ADMISSION_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      if (typeof d.courseId === 'string' && !initialCourseId) setCourseId(d.courseId);
      if (typeof d.batchId === 'string' && !initialBatchId) setBatchId(d.batchId);
      if (typeof d.nameBn === 'string') setNameBn(d.nameBn);
      if (typeof d.nameEn === 'string') setNameEn(d.nameEn);
      if (typeof d.profession === 'string') setProfession(d.profession);
      if (typeof d.dob === 'string') setDob(d.dob);
      if (typeof d.nid === 'string') setNid(d.nid);
      if (typeof d.religion === 'string') setReligion(d.religion);
      if (typeof d.nationality === 'string') setNationality(d.nationality);
      if (typeof d.maritalStatus === 'string') setMaritalStatus(d.maritalStatus);
      if (typeof d.fatherNameBn === 'string') setFatherNameBn(d.fatherNameBn);
      if (typeof d.fatherNameEn === 'string') setFatherNameEn(d.fatherNameEn);
      if (typeof d.fatherProfession === 'string') setFatherProfession(d.fatherProfession);
      if (typeof d.motherNameBn === 'string') setMotherNameBn(d.motherNameBn);
      if (typeof d.motherNameEn === 'string') setMotherNameEn(d.motherNameEn);
      if (typeof d.mobile === 'string') setMobile(d.mobile);
      if (typeof d.guardianMobile === 'string') setGuardianMobile(d.guardianMobile);
      if (typeof d.email === 'string') setEmail(d.email);
      if (typeof d.division === 'string') setDivision(d.division);
      if (typeof d.district === 'string') setDistrict(d.district);
      if (typeof d.upazila === 'string') setUpazila(d.upazila);
      if (typeof d.postOffice === 'string') setPostOffice(d.postOffice);
      if (typeof d.area === 'string') setArea(d.area);
      if (typeof d.presentVillageEn === 'string') setPresentVillageEn(d.presentVillageEn);
      if (typeof d.presentPostEn === 'string') setPresentPostEn(d.presentPostEn);
      if (typeof d.presentUpazilaEn === 'string') setPresentUpazilaEn(d.presentUpazilaEn);
      if (typeof d.presentDistrictEn === 'string') setPresentDistrictEn(d.presentDistrictEn);
      if (typeof d.sameAsPresent === 'boolean') setSameAsPresent(d.sameAsPresent);
      if (typeof d.permanentDivisionBn === 'string') setPermanentDivisionBn(d.permanentDivisionBn);
      if (typeof d.permanentDistrictBn === 'string') setPermanentDistrictBn(d.permanentDistrictBn);
      if (typeof d.permanentUpazilaBn === 'string') setPermanentUpazilaBn(d.permanentUpazilaBn);
      if (typeof d.permanentPostBn === 'string') setPermanentPostBn(d.permanentPostBn);
      if (typeof d.permanentVillageBn === 'string') setPermanentVillageBn(d.permanentVillageBn);
      if (typeof d.permanentVillageEn === 'string') setPermanentVillageEn(d.permanentVillageEn);
      if (typeof d.permanentPostEn === 'string') setPermanentPostEn(d.permanentPostEn);
      if (typeof d.permanentUpazilaEn === 'string') setPermanentUpazilaEn(d.permanentUpazilaEn);
      if (typeof d.permanentDistrictEn === 'string') setPermanentDistrictEn(d.permanentDistrictEn);
      if (typeof d.education === 'string') setEducation(d.education);
      if (typeof d.institution === 'string') setInstitution(d.institution);
      if (typeof d.shift === 'string') setShift(d.shift);
      if (typeof d.hasPassport === 'string') setHasPassport(d.hasPassport);
      if (typeof d.passportNo === 'string') setPassportNo(d.passportNo);
      if (typeof d.brtaLicense === 'string') setBrtaLicense(d.brtaLicense);
      if (typeof d.prevTraining === 'string') setPrevTraining(d.prevTraining);
      setHasSavedDraft(false);
    } catch {
      setHasSavedDraft(false);
    }
  }

  function handleDiscardAdmissionDraft() {
    try {
      localStorage.removeItem(ADMISSION_DRAFT_KEY);
    } catch {
      // Ignore
    }
    setHasSavedDraft(false);
  }

  function applyFromStudentProfile(p: StudentProfile) {
    if (p.nameBn) setNameBn(p.nameBn);
    if (p.nameEn) setNameEn(p.nameEn.toUpperCase());
    if (p.profession) setProfession(p.profession);
    if (p.dob) setDob(p.dob);
    if (p.nid) setNid(p.nid);
    if (p.religion) setReligion(p.religion);
    if (p.nationality) setNationality(p.nationality);
    if (p.maritalStatus) setMaritalStatus(p.maritalStatus);
    if (p.fatherNameBn) setFatherNameBn(p.fatherNameBn);
    if (p.fatherNameEn) setFatherNameEn(p.fatherNameEn.toUpperCase());
    if (p.fatherProfession) setFatherProfession(p.fatherProfession);
    if (p.motherNameBn) setMotherNameBn(p.motherNameBn);
    if (p.motherNameEn) setMotherNameEn(p.motherNameEn.toUpperCase());
    if (p.mobile) setMobile(p.mobile);
    if (p.guardianMobile) setGuardianMobile(p.guardianMobile);
    if (p.email) setEmail(p.email);
    if (p.division) setDivision(p.division);
    if (p.district) setDistrict(p.district);
    if (p.upazila) setUpazila(p.upazila);
    if (p.postOffice) setPostOffice(p.postOffice);
    if (p.area) setArea(p.area);
    if (p.presentVillageEn) setPresentVillageEn(p.presentVillageEn);
    if (p.presentPostEn) setPresentPostEn(p.presentPostEn);
    if (p.presentUpazilaEn) setPresentUpazilaEn(p.presentUpazilaEn);
    if (p.presentDistrictEn) setPresentDistrictEn(p.presentDistrictEn);
    setSameAsPresent(Boolean(p.sameAsPresent));
    if (p.permanentDivisionBn) setPermanentDivisionBn(p.permanentDivisionBn);
    if (p.permanentDistrictBn) setPermanentDistrictBn(p.permanentDistrictBn);
    if (p.permanentUpazilaBn) setPermanentUpazilaBn(p.permanentUpazilaBn);
    if (p.permanentPostBn) setPermanentPostBn(p.permanentPostBn);
    if (p.permanentVillageBn) setPermanentVillageBn(p.permanentVillageBn);
    if (p.permanentVillageEn) setPermanentVillageEn(p.permanentVillageEn);
    if (p.permanentPostEn) setPermanentPostEn(p.permanentPostEn);
    if (p.permanentUpazilaEn) setPermanentUpazilaEn(p.permanentUpazilaEn);
    if (p.permanentDistrictEn) setPermanentDistrictEn(p.permanentDistrictEn);
    if (p.education) setEducation(p.education);
    if (p.institution) setInstitution(p.institution);
    if (p.preferredShift) setShift(p.preferredShift);
    if (p.hasPassport) setHasPassport(p.hasPassport);
    if (p.passportNo) setPassportNo(p.passportNo);
    if (p.brtaLicense) setBrtaLicense(p.brtaLicense);
    if (p.prevTraining) setPrevTraining(p.prevTraining);
    if (p.photoData && !photoState.file) {
      setPhotoState({ file: null, previewUrl: p.photoData, fileName: 'প্রোফাইল পাসপোর্ট ছবি' });
    }
    if (p.nidDocData && !nidState.file) {
      setNidState({ file: null, previewUrl: p.nidDocData, fileName: p.nidDocName || 'প্রোফাইল NID' });
    }
    if (p.certDocData && !certState.file) {
      setCertState({
        file: null,
        previewUrl: p.certDocData,
        fileName: p.certDocName || 'প্রোফাইল সনদ',
      });
    }
    if (p.signatureData) setSignatureData(p.signatureData);
    if (p.guardianSignatureData) setGuardianSignatureData(p.guardianSignatureData);
    setProfilePrefilledId(p.id);
  }

  useEffect(() => {
    if (
      studentSession.isLoggedIn &&
      studentSession.profile &&
      profilePrefilledId !== studentSession.profile.id &&
      !nameBn.trim() &&
      !mobile.trim() &&
      !nid.trim()
    ) {
      applyFromStudentProfile(studentSession.profile);
    }
  }, [studentSession.isLoggedIn, studentSession.profile]);

  const activeCourse = courses.find((c) => c.id === courseId);
  const courseBatches = batches.filter((b) => b.courseId === courseId);
  const selectedBatch =
    courseBatches.find((b) => b.id === batchId) ||
    courseBatches.find((b) => b.status === 'ভর্তি খোলা') ||
    courseBatches[0];
  const availableShifts = resolveEntityShifts(selectedBatch, activeCourse);

  useEffect(() => {
    if (availableShifts.length === 1 && shift !== availableShifts[0]) {
      setShift(availableShifts[0]);
      return;
    }
    if (shift && !availableShifts.includes(shift)) {
      setShift('');
    }
  }, [availableShifts.join('|'), shift]);

  const todayISO = getTodayDateISO();
  const batchExpired = Boolean(
    selectedBatch?.applicationDeadline && todayISO > selectedBatch.applicationDeadline
  );
  const batchNotStarted = Boolean(
    selectedBatch?.applicationStart && todayISO < selectedBatch.applicationStart
  );
  const isBatchClosed = Boolean(
    selectedBatch && (selectedBatch.status !== 'ভর্তি খোলা' || batchExpired || batchNotStarted)
  );

  const minAge = activeCourse?.minAge ?? 21;
  const maxAge = activeCourse?.maxAge ?? 45;

  const age = computeAge(dob);
  const ageInvalid = age !== null && (age < minAge || age > maxAge);
  const ageValid = age !== null && age >= minAge && age <= maxAge;

  function handleCourseSelect(nextCourseId: string) {
    setCourseId(nextCourseId);
    const matching = batches.filter((b) => b.courseId === nextCourseId);
    const openMatch = matching.find((b) => b.status === 'ভর্তি খোলা') || matching[0];
    setBatchId(openMatch ? openMatch.id : '');
  }

  const districtOptions = getDistrictsByDivision(division);
  const upazilaOptions = getUpazilasByDistrict(district);
  const permDistrictOptions = getDistrictsByDivision(permanentDivisionBn);
  const permUpazilaOptions = getUpazilasByDistrict(permanentDistrictBn);

  function handleDivisionChange(val: string) {
    setDivision(val);
    if (val === 'অন্যান্য') {
      setDistrict('অন্যান্য');
      setUpazila('অন্যান্য');
      setPresentDistrictEn('Others');
      setPresentUpazilaEn('Others');
    } else {
      setDistrict('');
      setUpazila('');
      setPresentDistrictEn('');
      setPresentUpazilaEn('');
    }
  }

  function handleDistrictChange(val: string) {
    setDistrict(val);
    const distEn = getDistrictEn(val);
    setPresentDistrictEn(distEn);
    if (val === 'অন্যান্য') {
      setUpazila('অন্যান্য');
      setPresentUpazilaEn('Others');
    } else {
      setUpazila('');
      setPresentUpazilaEn('');
    }
  }

  function handleUpazilaChange(val: string) {
    setUpazila(val);
    const upaEn = getUpazilaEn(district, val);
    if (upaEn) {
      setPresentUpazilaEn(upaEn);
    }
  }

  function handlePermDivisionChange(val: string) {
    setPermanentDivisionBn(val);
    if (val === 'অন্যান্য') {
      setPermanentDistrictBn('অন্যান্য');
      setPermanentUpazilaBn('অন্যান্য');
      setPermanentDistrictEn('Others');
      setPermanentUpazilaEn('Others');
    } else {
      setPermanentDistrictBn('');
      setPermanentUpazilaBn('');
      setPermanentDistrictEn('');
      setPermanentUpazilaEn('');
    }
  }

  function handlePermDistrictChange(val: string) {
    setPermanentDistrictBn(val);
    const distEn = getDistrictEn(val);
    setPermanentDistrictEn(distEn);
    if (val === 'অন্যান্য') {
      setPermanentUpazilaBn('অন্যান্য');
      setPermanentUpazilaEn('Others');
    } else {
      setPermanentUpazilaBn('');
      setPermanentUpazilaEn('');
    }
  }

  function handlePermUpazilaChange(val: string) {
    setPermanentUpazilaBn(val);
    const upaEn = getUpazilaEn(permanentDistrictBn, val);
    if (upaEn) {
      setPermanentUpazilaEn(upaEn);
    }
  }

  function handleSameAsPresentToggle(checked: boolean) {
    setSameAsPresent(checked);
    if (checked) {
      setPermanentDivisionBn(division);
      setPermanentDistrictBn(district);
      setPermanentUpazilaBn(upazila);
      setPermanentPostBn(postOffice);
      setPermanentVillageBn(area);
      setPermanentVillageEn(presentVillageEn);
      setPermanentPostEn(presentPostEn);
      setPermanentUpazilaEn(presentUpazilaEn);
      setPermanentDistrictEn(presentDistrictEn);
    }
  }

  function handleFileChange(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<FileState>>,
    allowPdf: boolean
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = allowPdf ? SAFE_DOC_TYPES : SAFE_PHOTO_TYPES;
    if (!allowed.has(file.type)) {
      void Swal.fire({
        icon: 'warning',
        title: 'অসমর্থিত ফাইল ফরম্যাট',
        text: allowPdf
          ? 'শুধুমাত্র JPG, PNG, WEBP ছবি অথবা PDF ফাইল আপলোড করা যাবে।'
          : 'ছবির জন্য শুধুমাত্র JPG, PNG বা WEBP ফরম্যাট ব্যবহার করুন।',
        confirmButtonColor: BTN_COLOR,
      });
      e.target.value = '';
      setter(INITIAL_FILE_STATE);
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'সর্বোচ্চ ২ মেগাবাইটের ফাইল আপলোড করুন।',
        confirmButtonColor: BTN_COLOR,
      });
      e.target.value = '';
      setter(INITIAL_FILE_STATE);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      setter({
        file,
        previewUrl: String(ev.target?.result || ''),
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (isBatchClosed && selectedBatch) {
      await Swal.fire({
        icon: 'warning',
        title: 'আবেদন গ্রহণ বন্ধ',
        text: batchExpired
          ? `এই ব্যাচে আবেদনের শেষ তারিখ (${selectedBatch.applicationDeadline}) অতিক্রান্ত হয়েছে।`
          : batchNotStarted
            ? `এই ব্যাচে আবেদন শুরু হবে ${selectedBatch.applicationStart} তারিখে।`
            : `ব্যাচটির বর্তমান অবস্থা: ${selectedBatch.status}`,
        confirmButtonColor: BTN_COLOR,
      });
      return;
    }

    const cleanMobile = mobile.trim();
    const cleanGuardian = guardianMobile.trim();

    if (age === null || age < minAge || age > maxAge) {
      await Swal.fire({
        icon: 'warning',
        title: 'বয়স উপযুক্ত নয়',
        text: `আবেদনকারীর বয়স ${minAge}-${maxAge} বছরের মধ্যে হতে হবে।`,
        confirmButtonColor: BTN_COLOR,
      });
      return;
    }

    if (!validPhone(cleanMobile) || !validPhone(cleanGuardian)) {
      await Swal.fire({
        icon: 'warning',
        title: 'ভুল মোবাইল নম্বর',
        text: 'নিজের ও অভিভাবকের উভয়ের ১১ ডিজিটের সঠিক নম্বর (01XXXXXXXXX) দিন।',
        confirmButtonColor: BTN_COLOR,
      });
      return;
    }

    if (!signatureData) {
      await Swal.fire({
        icon: 'warning',
        title: 'প্রার্থীর স্বাক্ষর প্রয়োজন',
        text: 'অনুগ্রহ করে ১৬ নম্বর ধাপে প্রার্থীর স্বাক্ষর আঁকুন অথবা ছবি আপলোড করুন।',
        confirmButtonColor: BTN_COLOR,
      });
      return;
    }

    void Swal.fire({
      title: 'আবেদন জমা হচ্ছে...',
      html: 'ছবি, স্বাক্ষর ও ফাইল আপলোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন।',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading(),
    });
    setSubmitting(true);

    try {
      const payload: ApplyPayload = {
        courseId,
        batchId: selectedBatch?.id,
        nameBn: nameBn.trim(),
        nameEn: nameEn.trim(),
        profession: profession.trim(),
        dob,
        nid: nid.trim(),
        maritalStatus,
        religion,
        nationality: nationality.trim(),
        email: email.trim(),
        fatherNameBn: fatherNameBn.trim(),
        fatherNameEn: fatherNameEn.trim(),
        fatherProfession: fatherProfession.trim(),
        motherNameBn: motherNameBn.trim(),
        motherNameEn: motherNameEn.trim(),
        mobile: cleanMobile,
        guardianMobile: cleanGuardian,
        division,
        district,
        upazila,
        postOffice: postOffice.trim(),
        area: area.trim(),
        presentVillageEn: presentVillageEn.trim(),
        presentPostEn: presentPostEn.trim(),
        presentUpazilaEn: presentUpazilaEn.trim(),
        presentDistrictEn: presentDistrictEn.trim(),
        sameAsPresent,
        permanentDivisionBn: (sameAsPresent ? division : permanentDivisionBn).trim(),
        permanentDistrictBn: (sameAsPresent ? district : permanentDistrictBn).trim(),
        permanentUpazilaBn: (sameAsPresent ? upazila : permanentUpazilaBn).trim(),
        permanentPostBn: (sameAsPresent ? postOffice : permanentPostBn).trim(),
        permanentVillageBn: (sameAsPresent ? area : permanentVillageBn).trim(),
        permanentVillageEn: (sameAsPresent ? presentVillageEn : permanentVillageEn).trim(),
        permanentPostEn: (sameAsPresent ? presentPostEn : permanentPostEn).trim(),
        permanentUpazilaEn: (sameAsPresent ? presentUpazilaEn : permanentUpazilaEn).trim(),
        permanentDistrictEn: (sameAsPresent ? presentDistrictEn : permanentDistrictEn).trim(),
        education,
        institution: institution.trim(),
        shift,
        hasPassport,
        passportNo: passportNo.trim(),
        prevTraining,
        brtaLicense,
        photo: await readFileAsBase64(photoState.file),
        nidFile: await readFileAsBase64(nidState.file),
        certFile: await readFileAsBase64(certState.file),
        photoDataUrl: !photoState.file && photoState.previewUrl ? photoState.previewUrl : undefined,
        nidDocDataUrl: !nidState.file && nidState.previewUrl ? nidState.previewUrl : undefined,
        nidDocName: !nidState.file && nidState.fileName ? nidState.fileName : undefined,
        certDocDataUrl: !certState.file && certState.previewUrl ? certState.previewUrl : undefined,
        certDocName: !certState.file && certState.fileName ? certState.fileName : undefined,
        signatureData,
        guardianSignatureData: guardianSignatureData || undefined,
      };

      const res = await fetch('/api/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(studentSession.token ? { Authorization: `Bearer ${studentSession.token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const result = (await res.json()) as ApplyResponse;

      if (result.status === 'success' && result.refNo) {
        if (auth.currentUser?.emailVerified) {
          void saveCloudApplication(
            {
              ref: result.refNo,
              timestamp: new Date().toISOString(),
              courseId,
              courseName: activeCourse?.titleBn || courseId,
              batchId: selectedBatch?.id,
              batch: selectedBatch?.title,
              nameBn: nameBn.trim(),
              nameEn: nameEn.trim(),
              fnameBn: fatherNameBn.trim(),
              mnameBn: motherNameBn.trim(),
              dob,
              nid: nid.trim(),
              mobile: cleanMobile,
              gMobile: cleanGuardian,
              email: email.trim(),
              district,
              upazila,
              edu: education,
              inst: institution.trim(),
              shift,
              appStatus: 'অপেক্ষমাণ',
              paymentStatus: 'অপেক্ষমাণ',
            },
            auth.currentUser.uid
          ).catch(() => {});
        }
        try {
          localStorage.removeItem(ADMISSION_DRAFT_KEY);
        } catch {
          // Ignore
        }
        if (studentSession.isLoggedIn) {
          void studentSession.refresh();
        }
        Swal.close();
        setSubmittedRef(result.refNo);
        setSubmittedFee(
          result.suggestedFee ?? resolveEntityFee(selectedBatch, activeCourse)
        );
        setSubmittedSmsList(result.autoSms ? [result.autoSms] : []);
        setSubmittedPayment(null);
        window.scrollTo(0, 0);
      } else if (result.status === 'duplicate') {
        await Swal.fire({
          icon: 'warning',
          title: 'ডুপ্লিকেট আবেদন',
          text: result.message || 'এই তথ্য দিয়ে ইতিমধ্যে আবেদন করা হয়েছে।',
          confirmButtonColor: BTN_COLOR,
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: result.message || 'সাবমিট করতে সমস্যা হয়েছে।',
          confirmButtonColor: BTN_COLOR,
        });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'নেটওয়ার্ক সমস্যা',
        text: 'ইন্টারনেট কানেকশন চেক করে আবার চেষ্টা করুন।',
        confirmButtonColor: BTN_COLOR,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />

      <main className="wrap">
        {!submittedRef ? (
          <>
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.44, ease: EASE_SMOOTH }}
              className="intro"
              id="introBox"
            >
              <h1>ভর্তি আবেদন ফর্ম (ASSET শর্ট কোর্স ও নিয়মিত ট্রেড)</h1>
              <p>
                {activeCourse?.titleBn || 'ড্রাইভিং উইথ অটোমেকানিক্স'}, {settings.instituteNameBn} — সনদপত্র অনুযায়ী সকল তথ্য নির্ভুলভাবে পূরণ করুন
              </p>
            </motion.section>

            {/* Student Profile Sync Banner */}
            {studentSession.isLoggedIn && studentSession.profile ? (
              <div className="border border-[#c5dfd2] bg-[var(--green-50)] rounded-xl p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <i className="bi bi-person-check-fill text-lg text-[var(--green-900)]" aria-hidden="true"></i>
                  <div>
                    <p className="font-extrabold text-[var(--green-900)]">
                      লগইনকৃত প্রোফাইল: {studentSession.profile.nameBn} ({studentSession.profile.mobile})
                    </p>
                    <p className="text-[var(--muted)]">
                      প্রোফাইল থেকে ব্যক্তিগত তথ্য, ঠিকানা, ছবি, স্বাক্ষর ও সনদ স্বয়ংক্রিয়ভাবে ফর্মে সংযুক্ত হয়েছে।
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyFromStudentProfile(studentSession.profile!)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--green-900)] text-white cursor-pointer border-0 whitespace-nowrap"
                  >
                    প্রোফাইল তথ্য পুনরায় লোড
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/profile')}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-[var(--green-900)] border border-[#c5dfd2] cursor-pointer whitespace-nowrap"
                  >
                    প্রোফাইল থেকে ১-ক্লিকে আবেদন
                  </button>
                </div>
              </div>
            ) : (
              <div className="border border-[var(--line)] bg-[#fafbf9] rounded-xl p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <i className="bi bi-person-badge text-lg text-[var(--green-700)]" aria-hidden="true"></i>
                  <div>
                    <p className="font-extrabold text-[var(--ink)]">
                      স্টুডেন্ট প্রোফাইল থাকলে ফর্ম পূরণ না করেই এক ক্লিকে আবেদন করুন
                    </p>
                    <p className="text-[var(--muted)]">
                      একবার প্রোফাইলে তথ্য, ছবি ও স্বাক্ষর সংরক্ষণ করলে সব কোর্স ও চাকরিতে সরাসরি ব্যবহার করা যাবে।
                    </p>
                  </div>
                </div>
                <a
                  href="/profile"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/profile');
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-[var(--green-900)] border border-[#c5dfd2] no-underline hover:bg-[var(--green-50)] whitespace-nowrap"
                >
                  প্রোফাইল তৈরি / লগইন
                </a>
              </div>
            )}

            <AnimatePresence>
            {hasSavedDraft && (
              <motion.div
                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.25, ease: EASE_SMOOTH }}
                className="overflow-hidden"
              >
              <div className="border border-[#c5dfd2] bg-[var(--green-50)] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <i className="bi bi-clock-history text-lg text-[var(--green-900)]" aria-hidden="true"></i>
                  <div>
                    <p className="font-extrabold text-[var(--green-900)]">
                      পূর্বে সংরক্ষিত একটি অসম্পূর্ণ আবেদন ড্রাফট পাওয়া গেছে
                    </p>
                    <p className="text-[var(--muted)]">
                      আপনি চাইলে আগের পূরণ করা তথ্যগুলো ফিরিয়ে এনে বাকি অংশ সম্পন্ন করতে পারেন।
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRestoreAdmissionDraft}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--green-900)] text-white cursor-pointer border-0 whitespace-nowrap"
                  >
                    তথ্য ফিরিয়ে আনুন
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardAdmissionDraft}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-[var(--ink)] border border-[var(--line)] cursor-pointer whitespace-nowrap"
                  >
                    মুছে ফেলুন
                  </button>
                </div>
              </div>
              </motion.div>
            )}
            </AnimatePresence>

            <form className="apply-form" onSubmit={(e) => void handleSubmit(e)}>
              {/* Course & Batch Selection */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">ক</span>
                  <h2>কোর্স ও ভর্তি ব্যাচ নির্বাচন</h2>
                </div>
                <div className="form-grid">
                  <div className={courseBatches.length > 0 ? '' : 'full'}>
                    <label className="form-label" htmlFor="courseSelect">
                      আবেদনকৃত কোর্স / ট্রেডের নাম <span className="req">*</span>
                    </label>
                    <select
                      id="courseSelect"
                      className="form-select"
                      value={courseId}
                      onChange={(e) => handleCourseSelect(e.target.value)}
                    >
                      {courses.length > 0 ? (
                        courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.titleBn} ({c.duration} · বয়স {c.minAge}–{c.maxAge} বছর)
                          </option>
                        ))
                      ) : (
                        <option value="driving-auto">ড্রাইভিং উইথ অটোমেকানিক্স</option>
                      )}
                    </select>
                  </div>

                  {courseBatches.length > 0 && (
                    <div>
                      <label className="form-label" htmlFor="batchSelect">
                        ভর্তি ব্যাচ ও সময়সীমা <span className="req">*</span>
                      </label>
                      <select
                        id="batchSelect"
                        className="form-select"
                        value={selectedBatch?.id || ''}
                        onChange={(e) => setBatchId(e.target.value)}
                      >
                        {courseBatches.map((b) => {
                          const bFee = resolveEntityFee(b, activeCourse);
                          return (
                            <option key={b.id} value={b.id}>
                              {b.title} (শেষ তারিখ: {b.applicationDeadline} ·{' '}
                              {bFee === 0 ? 'বিনামূল্যে' : `ফি ৳${bFee}`})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {selectedBatch && (
                    <div className="full">
                      <div className="rounded-xl border border-[var(--line)] bg-[#fafbf9] p-3.5 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-[var(--green-900)]">
                            {selectedBatch.title} ({selectedBatch.batchCode}) · {selectedBatch.level}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              isBatchClosed ? 'text-[var(--bad)]' : 'text-[var(--ok)]'
                            }`}
                          >
                            {isBatchClosed ? 'আবেদন বন্ধ' : 'আবেদন গ্রহণ চলছে'}
                          </span>
                        </div>
                        <p className="text-[var(--muted)] tabular-nums">
                          আবেদনের সময়: {selectedBatch.applicationStart} থেকে{' '}
                          <strong className="text-[var(--ink)]">{selectedBatch.applicationDeadline}</strong> · মোট আসন:{' '}
                          {selectedBatch.seats}টি · শিফট: {availableShifts.length}টি · আবেদন ফি:{' '}
                          <strong className="text-[var(--green-900)]">
                            {formatFeeLabelBn(resolveEntityFee(selectedBatch, activeCourse))}
                          </strong>
                        </p>
                        <p className="text-[var(--muted)] tabular-nums">
                          সম্ভাব্য পরীক্ষা: {selectedBatch.examDate} ({selectedBatch.examTime}) · স্থান:{' '}
                          {selectedBatch.examVenue}
                        </p>
                      </div>

                      {isBatchClosed && (
                        <div className="status-banner st-danger mt-3 mb-0">
                          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
                          <span>
                            {batchExpired
                              ? `দুঃখিত, ${selectedBatch.title} ব্যাচে আবেদনের শেষ তারিখ (${selectedBatch.applicationDeadline}) অতিক্রান্ত হয়েছে। অন্য চালু ব্যাচ বা কোর্স নির্বাচন করুন।`
                              : batchNotStarted
                                ? `এই ব্যাচে আবেদন গ্রহণ শুরু হবে ${selectedBatch.applicationStart} তারিখে।`
                                : `দুঃখিত, ${selectedBatch.title} ব্যাচের ভর্তি বর্তমানে "${selectedBatch.status}" অবস্থায় রয়েছে।`}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* ১ */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">১</span>
                  <h2>ব্যক্তিগত তথ্য</h2>
                </div>
                <div className="form-grid">
                  <div>
                    <label className="form-label" htmlFor="nameBn">
                      প্রশিক্ষণার্থীর নাম (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="nameBn"
                      placeholder="শুধুমাত্র বাংলায় লিখুন"
                      required
                      autoComplete="name"
                      value={nameBn}
                      onChange={(e) => setNameBn(e.target.value.replace(/[^\u0980-\u09FF\s.-]/g, ''))}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="nameEn">
                      ইংরেজিতে (বড় অক্ষরে / Capital) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control uppercase"
                      id="nameEn"
                      placeholder="IN CAPITAL LETTERS"
                      required
                      value={nameEn}
                      onChange={(e) =>
                        setNameEn(e.target.value.replace(/[^A-Za-z\s.-]/g, '').toUpperCase())
                      }
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="profession">
                      পেশা <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="profession"
                      placeholder="যেমন: ছাত্র / বেকার / চাকরিজীবী"
                      required
                      value={profession}
                      onChange={(e) => setProfession(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="dob">
                      জন্ম তারিখ <span className="req">*</span>
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      id="dob"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                    />
                    {ageInvalid && (
                      <div className="age-msg age-err">
                        বর্তমান বয়স {age} বছর। বয়স {minAge}-{maxAge} বছরের মধ্যে হতে হবে।
                      </div>
                    )}
                    {ageValid && <div className="age-msg age-ok">বয়স উপযুক্ত ({age} বছর)</div>}
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="nid">
                      জাতীয় পরিচয় পত্রের নম্বর (NID) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="nid"
                      placeholder="শুধুমাত্র সংখ্যা (১০ বা ১৭ ডিজিট)"
                      inputMode="numeric"
                      maxLength={17}
                      required
                      value={nid}
                      onChange={(e) => setNid(sanitizeDigitsInput(e.target.value, 17))}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="religion">
                      ধর্ম <span className="req">*</span>
                    </label>
                    <select
                      id="religion"
                      className="form-select"
                      required
                      value={religion}
                      onChange={(e) => setReligion(e.target.value)}
                    >
                      <option value="">নির্বাচন করুন</option>
                      <option value="ইসলাম">ইসলাম</option>
                      <option value="হিন্দু">হিন্দু</option>
                      <option value="বৌদ্ধ">বৌদ্ধ</option>
                      <option value="খ্রিস্টান">খ্রিস্টান</option>
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="nationality">
                      জাতীয়তা <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="nationality"
                      required
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                    />
                  </div>
                  <div className="full">
                    <span className="form-label">
                      বৈবাহিক অবস্থা <span className="req">*</span>
                    </span>
                    <div className="radio-grid">
                      <div className="radio-option">
                        <input
                          type="radio"
                          name="marital"
                          id="unmarried"
                          value="অবিবাহিত"
                          required
                          checked={maritalStatus === 'অবিবাহিত'}
                          onChange={(e) => setMaritalStatus(e.target.value)}
                        />
                        <label htmlFor="unmarried">অবিবাহিত</label>
                      </div>
                      <div className="radio-option">
                        <input
                          type="radio"
                          name="marital"
                          id="married"
                          value="বিবাহিত"
                          checked={maritalStatus === 'বিবাহিত'}
                          onChange={(e) => setMaritalStatus(e.target.value)}
                        />
                        <label htmlFor="married">বিবাহিত</label>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* ২ */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">২</span>
                  <h2>পারিবারিক তথ্য</h2>
                </div>
                <div className="form-grid">
                  <div>
                    <label className="form-label" htmlFor="fatherNameBn">
                      পিতার নাম (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="fatherNameBn"
                      placeholder="শুধুমাত্র বাংলায়"
                      required
                      value={fatherNameBn}
                      onChange={(e) =>
                        setFatherNameBn(e.target.value.replace(/[^\u0980-\u09FF\s.-]/g, ''))
                      }
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="fatherNameEn">
                      পিতার নাম ইংরেজিতে (বড় অক্ষরে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control uppercase"
                      id="fatherNameEn"
                      placeholder="IN CAPITAL LETTERS"
                      required
                      value={fatherNameEn}
                      onChange={(e) =>
                        setFatherNameEn(e.target.value.replace(/[^A-Za-z\s.-]/g, '').toUpperCase())
                      }
                    />
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="fatherProfession">
                      পিতার পেশা <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="fatherProfession"
                      required
                      value={fatherProfession}
                      onChange={(e) => setFatherProfession(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="motherNameBn">
                      মাতার নাম (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="motherNameBn"
                      placeholder="শুধুমাত্র বাংলায়"
                      required
                      value={motherNameBn}
                      onChange={(e) =>
                        setMotherNameBn(e.target.value.replace(/[^\u0980-\u09FF\s.-]/g, ''))
                      }
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="motherNameEn">
                      মাতার নাম ইংরেজিতে (বড় অক্ষরে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control uppercase"
                      id="motherNameEn"
                      placeholder="IN CAPITAL LETTERS"
                      required
                      value={motherNameEn}
                      onChange={(e) =>
                        setMotherNameEn(e.target.value.replace(/[^A-Za-z\s.-]/g, '').toUpperCase())
                      }
                    />
                  </div>
                </div>
              </section>

              {/* ৩ */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">৩</span>
                  <h2>যোগাযোগ, বর্তমান ও স্থায়ী ঠিকানা</h2>
                </div>
                <div className="form-grid">
                  <div>
                    <label className="form-label" htmlFor="mobile">
                      প্রার্থীর মোবাইল নম্বর <span className="req">*</span>
                    </label>
                    <input
                      type="tel"
                      className="form-control"
                      id="mobile"
                      placeholder="01XXXXXXXXX"
                      maxLength={16}
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(sanitizePhoneInput(e.target.value))}
                    />
                    <p className="hint">এই নম্বর দিয়েই পরে আবেদনপত্র ডাউনলোড করতে হবে।</p>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="guardianMobile">
                      অভিভাবকের মোবাইল নম্বর <span className="req">*</span>
                    </label>
                    <input
                      type="tel"
                      className="form-control"
                      id="guardianMobile"
                      placeholder="01XXXXXXXXX"
                      maxLength={16}
                      inputMode="tel"
                      required
                      value={guardianMobile}
                      onChange={(e) => setGuardianMobile(sanitizePhoneInput(e.target.value))}
                    />
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="applicantEmail">
                      প্রার্থীর ই-মেইল (যদি থাকে)
                    </label>
                    <input
                      type="email"
                      className="form-control"
                      id="applicantEmail"
                      placeholder="example@email.com"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  {/* ০৭. বর্তমান ঠিকানা (বাংলায়) */}
                  <div className="full pt-3 mt-1 border-t border-[var(--line)]">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      ০৭. বর্তমান ঠিকানা (বাংলায়)
                    </h3>
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="division">
                      বিভাগ <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="division"
                      required
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                    >
                      <option value="">বিভাগ নির্বাচন করুন</option>
                      {BD_DIVISIONS.map((div) => (
                        <option key={div.divisionBn} value={div.divisionBn}>
                          {div.divisionBn}
                        </option>
                      ))}
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="district">
                      জেলা <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="district"
                      required
                      disabled={!division}
                      value={district}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                    >
                      {!division ? (
                        <option value="">আগে বিভাগ নির্বাচন করুন</option>
                      ) : division === 'অন্যান্য' ? (
                        <option value="অন্যান্য">অন্যান্য</option>
                      ) : (
                        <>
                          <option value="">জেলা নির্বাচন করুন</option>
                          {districtOptions.map((d) => (
                            <option key={d.bn} value={d.bn}>
                              {d.bn}
                            </option>
                          ))}
                          <option value="অন্যান্য">অন্যান্য</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="upazila">
                      উপজেলা <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="upazila"
                      required
                      disabled={!district}
                      value={upazila}
                      onChange={(e) => handleUpazilaChange(e.target.value)}
                    >
                      {!district ? (
                        <option value="">আগে জেলা নির্বাচন করুন</option>
                      ) : district === 'অন্যান্য' ? (
                        <option value="অন্যান্য">অন্যান্য</option>
                      ) : (
                        <>
                          <option value="">উপজেলা নির্বাচন করুন</option>
                          {upazilaOptions.map((u) => (
                            <option key={u.bn} value={u.bn}>
                              {u.bn}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="postOffice">
                      ডাকঘর (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="postOffice"
                      placeholder="ডাকঘরের নাম"
                      required
                      value={postOffice}
                      onChange={(e) => setPostOffice(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="area">
                      গ্রাম / এলাকা / রোড (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="area"
                      placeholder="গ্রামের নাম ও ওয়ার্ড/রোড"
                      required
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                    />
                  </div>

                  {/* ০৮. বর্তমান ঠিকানা (ইংরেজিতে) */}
                  <div className="full pt-3 mt-1 border-t border-[var(--line)]">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      ০৮. বর্তমান ঠিকানা (ইংরেজিতে / Present Address in English)
                    </h3>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="presVillEn">
                      Vill (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="presVillEn"
                      placeholder="Village / Area"
                      required
                      value={presentVillageEn}
                      onChange={(e) => setPresentVillageEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="presPostEn">
                      Post (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="presPostEn"
                      placeholder="Post Office"
                      required
                      value={presentPostEn}
                      onChange={(e) => setPresentPostEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="presUpazilaEn">
                      Upazila (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="presUpazilaEn"
                      placeholder="Upazila"
                      required
                      value={presentUpazilaEn}
                      onChange={(e) => setPresentUpazilaEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="presDistEn">
                      Dist (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="presDistEn"
                      placeholder="District"
                      required
                      value={presentDistrictEn}
                      onChange={(e) => setPresentDistrictEn(e.target.value)}
                    />
                  </div>

                  {/* ০৯ & ১০. স্থায়ী ঠিকানা */}
                  <div className="full pt-3 mt-1 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      ০৯ ও ১০. স্থায়ী ঠিকানা (বাংলা ও ইংরেজিতে)
                    </h3>
                    <label
                      className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer bg-[var(--green-50)] border border-[#c5dfd2] px-3 py-1.5 rounded-lg"
                      htmlFor="sameAddrCheck"
                    >
                      <input
                        id="sameAddrCheck"
                        type="checkbox"
                        checked={sameAsPresent}
                        onChange={(e) => handleSameAsPresentToggle(e.target.checked)}
                      />
                      <span>বর্তমান ও স্থায়ী ঠিকানা একই</span>
                    </label>
                  </div>

                  <div>
                    <label className="form-label" htmlFor="permVillBn">
                      গ্রাম (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permVillBn"
                      placeholder="স্থায়ী গ্রাম / এলাকা"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? area : permanentVillageBn}
                      onChange={(e) => setPermanentVillageBn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permPostBn">
                      ডাকঘর (বাংলায়) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permPostBn"
                      placeholder="স্থায়ী ডাকঘর"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? postOffice : permanentPostBn}
                      onChange={(e) => setPermanentPostBn(e.target.value)}
                    />
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="permDivBn">
                      বিভাগ (বাংলায়) <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="permDivBn"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? division : permanentDivisionBn}
                      onChange={(e) => handlePermDivisionChange(e.target.value)}
                    >
                      <option value="">বিভাগ নির্বাচন করুন</option>
                      {BD_DIVISIONS.map((div) => (
                        <option key={div.divisionBn} value={div.divisionBn}>
                          {div.divisionBn}
                        </option>
                      ))}
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permDistBn">
                      জেলা (বাংলায়) <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="permDistBn"
                      required={!sameAsPresent}
                      disabled={sameAsPresent || (!sameAsPresent && !permanentDivisionBn)}
                      value={sameAsPresent ? district : permanentDistrictBn}
                      onChange={(e) => handlePermDistrictChange(e.target.value)}
                    >
                      {sameAsPresent ? (
                        <option value={district}>{district || 'বর্তমান ঠিকানা অনুযায়ী'}</option>
                      ) : !permanentDivisionBn ? (
                        <option value="">আগে বিভাগ নির্বাচন করুন</option>
                      ) : permanentDivisionBn === 'অন্যান্য' ? (
                        <option value="অন্যান্য">অন্যান্য</option>
                      ) : (
                        <>
                          <option value="">জেলা নির্বাচন করুন</option>
                          {permDistrictOptions.map((d) => (
                            <option key={d.bn} value={d.bn}>
                              {d.bn}
                            </option>
                          ))}
                          <option value="অন্যান্য">অন্যান্য</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permUpazilaBn">
                      উপজেলা (বাংলায়) <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="permUpazilaBn"
                      required={!sameAsPresent}
                      disabled={sameAsPresent || (!sameAsPresent && !permanentDistrictBn)}
                      value={sameAsPresent ? upazila : permanentUpazilaBn}
                      onChange={(e) => handlePermUpazilaChange(e.target.value)}
                    >
                      {sameAsPresent ? (
                        <option value={upazila}>{upazila || 'বর্তমান ঠিকানা অনুযায়ী'}</option>
                      ) : !permanentDistrictBn ? (
                        <option value="">আগে জেলা নির্বাচন করুন</option>
                      ) : permanentDistrictBn === 'অন্যান্য' ? (
                        <option value="অন্যান্য">অন্যান্য</option>
                      ) : (
                        <>
                          <option value="">উপজেলা নির্বাচন করুন</option>
                          {permUpazilaOptions.map((u) => (
                            <option key={u.bn} value={u.bn}>
                              {u.bn}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="form-label" htmlFor="permVillEn">
                      Permanent Vill (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permVillEn"
                      placeholder="Village (English)"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? presentVillageEn : permanentVillageEn}
                      onChange={(e) => setPermanentVillageEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permPostEn">
                      Permanent Post (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permPostEn"
                      placeholder="Post Office (English)"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? presentPostEn : permanentPostEn}
                      onChange={(e) => setPermanentPostEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permUpazilaEn">
                      Permanent Upazila (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permUpazilaEn"
                      placeholder="Upazila (English)"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? presentUpazilaEn : permanentUpazilaEn}
                      onChange={(e) => setPermanentUpazilaEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="permDistEn">
                      Permanent Dist (ইংরেজিতে) <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="permDistEn"
                      placeholder="District (English)"
                      required={!sameAsPresent}
                      disabled={sameAsPresent}
                      value={sameAsPresent ? presentDistrictEn : permanentDistrictEn}
                      onChange={(e) => setPermanentDistrictEn(e.target.value)}
                    />
                  </div>
                </div>
              </section>

              {/* ৪ */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">৪</span>
                  <h2>শিক্ষাগত যোগ্যতা ও কোর্স</h2>
                </div>
                <div className="form-grid">
                  <div>
                    <label className="form-label" htmlFor="education">
                      সর্বশেষ শিক্ষাগত যোগ্যতা <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="education"
                      required
                      value={education}
                      onChange={(e) => setEducation(e.target.value)}
                    >
                      <option value="">নির্বাচন করুন</option>
                      <option value="অষ্টম শ্রেণি/জেএসসি">অষ্টম শ্রেণি / জেএসসি</option>
                      <option value="এসএসসি/সমমান">এসএসসি / সমমান</option>
                      <option value="এইচএসসি/সমমান">এইচএসসি / সমমান</option>
                      <option value="ডিপ্লোমা/সমমান">ডিপ্লোমা / সমমান</option>
                      <option value="স্নাতক/সমমান">স্নাতক বা তদূর্ধ্ব</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="institution">
                      শিক্ষা প্রতিষ্ঠানের নাম <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="institution"
                      required
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                    />
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="shift">
                      শিফট পছন্দ <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="shift"
                      required
                      value={shift}
                      onChange={(e) => setShift(e.target.value)}
                    >
                      <option value="">নির্বাচন করুন</option>
                      {availableShifts.map((shiftOption) => (
                        <option key={shiftOption} value={shiftOption}>
                          {shiftOption}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="hasPassport">
                      পাসপোর্ট আছে কি? <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="hasPassport"
                      required
                      value={hasPassport}
                      onChange={(e) => setHasPassport(e.target.value)}
                    >
                      <option value="না">না</option>
                      <option value="হ্যাঁ">হ্যাঁ</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="passportNo">
                      পাসপোর্ট নম্বর (যদি থাকে)
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      id="passportNo"
                      value={passportNo}
                      onChange={(e) => setPassportNo(e.target.value)}
                    />
                  </div>
                  <div className="full">
                    <label className="form-label" htmlFor="brtaLicense">
                      BRTA লাইসেন্স আছে? <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="brtaLicense"
                      required
                      value={brtaLicense}
                      onChange={(e) => setBrtaLicense(e.target.value)}
                    >
                      <option value="না">না (আবেদনযোগ্য)</option>
                      <option value="হ্যাঁ">হ্যাঁ (প্রয়োজন নেই)</option>
                    </select>
                  </div>
                  <div className="full">
                    <label className="form-label label-warn" htmlFor="prevTraining">
                      পূর্বে ASSET, SEIP, ILO (ISEC) বা অন্য ড্রাইভিং প্রজেক্টে প্রশিক্ষণ নিয়েছেন?{' '}
                      <span className="req">*</span>
                    </label>
                    <select
                      className="form-select"
                      id="prevTraining"
                      required
                      value={prevTraining}
                      onChange={(e) => setPrevTraining(e.target.value)}
                    >
                      <option value="না">না</option>
                      <option value="হ্যাঁ">হ্যাঁ</option>
                    </select>
                  </div>
                </div>
              </section>

              {/* ৫ */}
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">৫</span>
                  <h2>১৬. সংযোজন (ডকুমেন্টস আপলোড)</h2>
                </div>
                <p className="hint upload-hint-lead">
                  সংযোজন: (ক) NID ফটোকপি (খ) শিক্ষাগত যোগ্যতার সনদপত্রের ফটোকপি (গ) সদ্য তোলা পাসপোর্ট সাইজের রঙিন ছবি। প্রতিটি ফাইল সর্বোচ্চ ২ মেগাবাইট।
                </p>
                <div className="upload-grid">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="form-label mb-0">
                        সদ্য তোলা রঙিন ছবি <span className="req">*</span>
                      </span>
                      {(photoState.file || photoState.previewUrl) && (
                        <button
                          type="button"
                          onClick={() => setPhotoState(INITIAL_FILE_STATE)}
                          className="text-[11px] font-bold text-red-600 hover:underline bg-transparent border-0 cursor-pointer"
                        >
                          সরান
                        </button>
                      )}
                    </div>
                    <div className="upload-tile">
                      {!photoState.previewUrl && (
                        <div>
                          <i className="bi bi-person-bounding-box upload-icon" aria-hidden="true"></i>
                          <span className="upload-hint">ছবি নির্বাচন করুন (JPG/PNG)</span>
                        </div>
                      )}
                      <input
                        type="file"
                        id="photo"
                        accept="image/png,image/jpeg,image/webp"
                        required={!photoState.file && !photoState.previewUrl}
                        aria-label="সদ্য তোলা রঙিন ছবি"
                        onChange={(e) => handleFileChange(e, setPhotoState, false)}
                      />
                      {photoState.previewUrl && (
                        <img
                          className="preview-img"
                          src={photoState.previewUrl}
                          alt="ছবির প্রিভিউ"
                        />
                      )}
                    </div>
                    {(photoState.file || photoState.previewUrl) && (
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--muted)]">
                        <span className="truncate max-w-[140px]">
                          {photoState.fileName || 'প্রোফাইল থেকে সংযুক্ত'}
                        </span>
                        <span className="tabular-nums">
                          {photoState.file ? formatBytesShort(photoState.file.size) : 'সংরক্ষিত'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="form-label mb-0">
                        NID এর কপি <span className="req">*</span>
                      </span>
                      {(nidState.file || nidState.previewUrl) && (
                        <div className="flex items-center gap-2">
                          {nidState.previewUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocModal({
                                  title: 'NID এর কপি',
                                  dataUrl: nidState.previewUrl,
                                  isPdf:
                                    nidState.file?.type === 'application/pdf' ||
                                    nidState.previewUrl.startsWith('data:application/pdf'),
                                })
                              }
                              className="text-[11px] font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer"
                            >
                              দেখুন
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setNidState(INITIAL_FILE_STATE)}
                            className="text-[11px] font-bold text-red-600 hover:underline bg-transparent border-0 cursor-pointer"
                          >
                            সরান
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="upload-tile">
                      {!nidState.file && !nidState.previewUrl && (
                        <div>
                          <i className="bi bi-card-heading upload-icon" aria-hidden="true"></i>
                          <span className="upload-hint">NID (ছবি / PDF)</span>
                        </div>
                      )}
                      <input
                        type="file"
                        id="nidFile"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        required={!nidState.file && !nidState.previewUrl}
                        aria-label="NID এর কপি"
                        onChange={(e) => handleFileChange(e, setNidState, true)}
                      />
                      {nidState.previewUrl &&
                        !nidState.previewUrl.startsWith('data:application/pdf') &&
                        nidState.file?.type !== 'application/pdf' && (
                          <img className="preview-img" src={nidState.previewUrl} alt="NID প্রিভিউ" />
                        )}
                      {(nidState.file?.type === 'application/pdf' ||
                        nidState.previewUrl.startsWith('data:application/pdf')) && (
                        <div className="file-name flex flex-col items-center gap-1">
                          <i className="bi bi-file-earmark-pdf-fill text-2xl text-red-600" aria-hidden="true"></i>
                          <span className="text-[11px] font-bold truncate max-w-full">
                            {nidState.fileName || 'NID PDF'}
                          </span>
                        </div>
                      )}
                    </div>
                    {(nidState.file || nidState.previewUrl) && (
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--muted)]">
                        <span className="truncate max-w-[140px]">
                          {nidState.fileName || 'প্রোফাইল থেকে সংযুক্ত'}
                        </span>
                        <span className="tabular-nums">
                          {nidState.file ? formatBytesShort(nidState.file.size) : 'সংরক্ষিত'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="form-label mb-0">
                        শিক্ষাগত যোগ্যতার সনদ <span className="req">*</span>
                      </span>
                      {(certState.file || certState.previewUrl) && (
                        <div className="flex items-center gap-2">
                          {certState.previewUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocModal({
                                  title: 'শিক্ষাগত যোগ্যতার সনদ',
                                  dataUrl: certState.previewUrl,
                                  isPdf:
                                    certState.file?.type === 'application/pdf' ||
                                    certState.previewUrl.startsWith('data:application/pdf'),
                                })
                              }
                              className="text-[11px] font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer"
                            >
                              দেখুন
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setCertState(INITIAL_FILE_STATE)}
                            className="text-[11px] font-bold text-red-600 hover:underline bg-transparent border-0 cursor-pointer"
                          >
                            সরান
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="upload-tile">
                      {!certState.file && !certState.previewUrl && (
                        <div>
                          <i className="bi bi-file-earmark-text upload-icon" aria-hidden="true"></i>
                          <span className="upload-hint">সনদ (ছবি / PDF)</span>
                        </div>
                      )}
                      <input
                        type="file"
                        id="certFile"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        required={!certState.file && !certState.previewUrl}
                        aria-label="শিক্ষাগত যোগ্যতার সনদ"
                        onChange={(e) => handleFileChange(e, setCertState, true)}
                      />
                      {certState.previewUrl &&
                        !certState.previewUrl.startsWith('data:application/pdf') &&
                        certState.file?.type !== 'application/pdf' && (
                          <img className="preview-img" src={certState.previewUrl} alt="সনদ প্রিভিউ" />
                        )}
                      {(certState.file?.type === 'application/pdf' ||
                        certState.previewUrl.startsWith('data:application/pdf')) && (
                        <div className="file-name flex flex-col items-center gap-1">
                          <i className="bi bi-file-earmark-pdf-fill text-2xl text-red-600" aria-hidden="true"></i>
                          <span className="text-[11px] font-bold truncate max-w-full">
                            {certState.fileName || 'Certificate PDF'}
                          </span>
                        </div>
                      )}
                    </div>
                    {(certState.file || certState.previewUrl) && (
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--muted)]">
                        <span className="truncate max-w-[140px]">
                          {certState.fileName || 'প্রোফাইল থেকে সংযুক্ত'}
                        </span>
                        <span className="tabular-nums">
                          {certState.file ? formatBytesShort(certState.file.size) : 'সংরক্ষিত'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-4 mt-4 border-t border-[var(--line)]">
                  <SignatureInput
                    id="candidateSig"
                    label="প্রার্থীর স্বাক্ষর (ড্র করুন অথবা আপলোড)"
                    required
                    value={signatureData}
                    onChange={setSignatureData}
                    helperText="আবেদনপত্র ও প্রবেশপত্রে স্বয়ংক্রিয়ভাবে আপনার স্বাক্ষর সংযুক্ত হবে।"
                  />
                  <SignatureInput
                    id="guardianSig"
                    label="অভিভাবকের স্বাক্ষর (ঐচ্ছিক)"
                    value={guardianSignatureData}
                    onChange={setGuardianSignatureData}
                    helperText="চাইলে এখনই সংযুক্ত করতে পারেন অথবা প্রিন্ট করার পর স্বাক্ষর নেওয়া যাবে।"
                  />
                </div>
              </section>

              {/* Agreement */}
              <section className="step-card">
                <label className="agree" htmlFor="agreement">
                  <input
                    type="checkbox"
                    id="agreement"
                    required
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                  />
                  <span>
                    আমি এই মর্মে অঙ্গীকার করছি যে, উপরে প্রদত্ত সকল তথ্য সম্পূর্ণ সত্য এবং অত্র প্রতিষ্ঠানে ভর্তির পর শিক্ষা প্রতিষ্ঠানের সকল আইন ও নিয়ম-কানুন পালন করতে বাধ্য থাকব। কোনো তথ্য ভুল প্রমাণিত হলে কর্তৃপক্ষ আমার ভর্তি বাতিল করার অধিকার রাখে।
                  </span>
                </label>
                <button
                  type="submit"
                  className="btn-submit-main"
                  disabled={submitting || ageInvalid || isBatchClosed}
                >
                  {isBatchClosed ? 'আবেদনের সময়সীমা শেষ / বন্ধ' : 'আবেদন সাবমিট করুন'}
                </button>
              </section>
            </form>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.42, ease: EASE_SMOOTH }}
            className="success-screen"
          >
            <motion.div
              initial={{ scale: 0.4, rotate: -18, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 18, delay: 0.12 }}
              className="success-badge"
            >
              <i className="bi bi-check-lg" aria-hidden="true"></i>
            </motion.div>
            <h2>আবেদন সফলভাবে জমা হয়েছে</h2>
            <p className="sub">আপনার রেফারেন্স / রোল নম্বরটি সংরক্ষণ করে রাখুন</p>
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.22, ease: EASE_SMOOTH }}
              className="ref-display"
            >
              {submittedRef}
            </motion.div>
            <p className="sub">আবেদনপত্র ডাউনলোড করে প্রিন্ট নিন এবং ২ কপি পাসপোর্ট ছবি ও কাগজপত্রসহ তথ্য কেন্দ্রে জমা দিন।</p>

            {/* Payment confirmation simulation CTA / receipt */}
            <div className="max-w-xl mx-auto text-left my-5 space-y-3">
              {submittedPayment ? (
                <div className="border border-[#b6dfc7] bg-[#f4fbf7] rounded-xl p-4 space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[var(--ok)]">
                      <i className="bi bi-check-circle-fill mr-1" aria-hidden="true"></i>
                      ভর্তি ও নিবন্ধন ফি পরিশোধিত
                    </span>
                    <strong className="text-[var(--green-900)]">
                      ৳{submittedPayment.amount} ({submittedPayment.method})
                    </strong>
                  </div>
                  <p className="text-[var(--muted)]">
                    TrxID: <strong className="text-[var(--ink)]">{submittedPayment.trxId}</strong> · সময়:{' '}
                    {submittedPayment.paidAt}
                  </p>
                </div>
              ) : submittedFee === 0 ? (
                <div className="border border-[#b6dfc7] bg-[#f4fbf7] rounded-xl p-4 space-y-1 text-xs">
                  <p className="font-extrabold text-[var(--ok)]">
                    <i className="bi bi-patch-check-fill mr-1.5" aria-hidden="true"></i>
                    সরকারি / বৃত্তি ব্যাচ — আবেদন ফি মওকুফ (বিনামূল্যে ৳০)
                  </p>
                  <p className="text-[var(--muted)]">
                    নির্বাচিত এই ব্যাচে আবেদন সম্পূর্ণ বিনামূল্যে। কোনো ভর্তি বা আবেদন ফি পরিশোধের প্রয়োজন নেই।
                  </p>
                </div>
              ) : (
                <div className="border border-[#e6d5a3] bg-[#fdfaf0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <p className="font-extrabold text-[#5c4304]">
                      অনলাইন ফি পেমেন্ট ও SMS কনফার্মেশন (সিমুলেশন)
                    </p>
                    <p className="text-[#785c10] tabular-nums">
                      ব্যাচ আবেদন ফি: ৳{submittedFee} · পেমেন্ট করলেই মোবাইলে স্বয়ংক্রিয় SMS যাবে
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(true)}
                    className="px-4 py-2 rounded-xl bg-[#3668b8] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 hover:bg-[#2a5599]"
                  >
                    <i className="bi bi-credit-card-2-front-fill mr-1.5" aria-hidden="true"></i>
                    ৳{submittedFee} অনলাইন পেমেন্ট গেটওয়ে
                  </button>
                </div>
              )}

              {submittedSmsList.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-extrabold text-[var(--green-900)]">
                    আপনার মোবাইলে প্রেরিত স্বয়ংক্রিয় SMS ({mobile})
                  </p>
                  {submittedSmsList.map((sms) => (
                    <SimulatedSmsCard
                      key={sms.id}
                      sms={sms}
                      onInspect={(item) => setInspectSms(item)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="success-actions">
              <a
                href={`/download?ref=${encodeURIComponent(submittedRef)}&doc=app`}
                className="btn-submit-main"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/download?ref=${encodeURIComponent(submittedRef)}&doc=app`);
                }}
              >
                <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i> আবেদনপত্র ডাউনলোড করুন
              </a>
              <a
                href="/"
                className="btn-outline"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/');
                }}
              >
                মূল পোর্টালে ফিরে যান
              </a>
            </div>
          </motion.div>
        )}

        <SupportFooter onNavigate={onNavigate} />
      </main>

      {showPaymentModal && submittedRef && (
        <PaymentSimulationModal
          refNo={submittedRef}
          applicantName={nameBn}
          courseName={activeCourse?.titleBn}
          mobile={mobile.trim()}
          instituteName={settings.instituteNameBn}
          govtSealUrl={settings.govtSealUrl}
          defaultAmount={submittedFee}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={({ payment, sms }) => {
            setSubmittedPayment(payment);
            if (sms) {
              setSubmittedSmsList((prev) => [sms, ...prev]);
            }
          }}
        />
      )}

      {inspectSms && (
        <SimulatedSmsModal sms={inspectSms} onClose={() => setInspectSms(null)} />
      )}

      <AnimatePresence>
      {previewDocModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--line)]">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">{previewDocModal.title}</h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPreviewDocModal(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[#f6f8f6] flex items-center justify-center">
              {previewDocModal.isPdf ? (
                <iframe
                  title={previewDocModal.title}
                  src={previewDocModal.dataUrl}
                  className="w-full h-[65vh] rounded-lg border border-[var(--line)] bg-white"
                />
              ) : (
                <img
                  src={previewDocModal.dataUrl}
                  alt={previewDocModal.title}
                  className="max-w-full max-h-[65vh] rounded-lg border border-[var(--line)] object-contain bg-white"
                />
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
}
