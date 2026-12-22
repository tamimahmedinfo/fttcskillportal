import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeDigitsInput, sanitizePhoneInput } from '../utils/bengaliText';
import Swal from 'sweetalert2';
import { JobDocumentUploader } from './JobDocumentUploader';
import { ALL_DISTRICTS, getUpazilasByDistrict } from '../data/bdLocations';
import { useStudentSession } from '../hooks/useStudentSession';
import { auth } from '../lib/firebase';
import { saveCloudJobApplication } from '../services/firebaseBackend';
import type {
  JobAddressInfo,
  JobApplication,
  JobDocumentAttachment,
  JobEducationInfo,
  JobExperienceItem,
  JobPosting,
  StudentProfile,
} from '../types';

const LAST_PROFILE_KEY = 'ttc_last_job_applicant_profile_v1';

interface JobApplicationFormProps {
  job: JobPosting;
  onBack: () => void;
  onSubmitted: (application: JobApplication) => void;
}

const EMPTY_ADDRESS: JobAddressInfo = {
  careOf: '',
  village: '',
  district: '',
  upazila: '',
  postOffice: '',
  postCode: '',
};

const EMPTY_EDU: JobEducationInfo = {
  examination: '',
  boardOrUniversity: '',
  rollOrSubject: '',
  result: '',
  resultValue: '',
  groupOrDuration: '',
  passingYear: '',
};

function createEmptyExperience(): JobExperienceItem {
  return {
    employedOn: '',
    organization: '',
    designation: '',
    address: '',
    serviceFrom: '',
    serviceTo: '',
    currentlyWorking: false,
    jobDescription: '',
  };
}

const YEARS = Array.from({ length: 43 }, (_, idx) => String(2027 - idx));

const SSC_EXAMS = ['S.S.C', 'Dakhil', 'S.S.C Vocational', 'O Level / Equivalent', 'Equivalent'];
const HSC_EXAMS = [
  'H.S.C',
  'Alim',
  'Business Management (BM)',
  'Diploma-in-Engineering',
  'H.S.C Vocational',
  'A Level / Equivalent',
  'Equivalent',
];
const BOARDS = [
  'Dhaka',
  'Chattogram',
  'Cumilla',
  'Rajshahi',
  'Jashore',
  'Barishal',
  'Sylhet',
  'Dinajpur',
  'Mymensingh',
  'Madrasah',
  'Technical (BTEB)',
  'Open University',
  'Others',
];
const SSC_HSC_GROUPS = [
  'Science',
  'Humanities',
  'Business Studies',
  'Vocational / Technical',
  'General',
  'Others',
];
const SSC_HSC_RESULTS = [
  'GPA (out of 5)',
  'GPA (out of 4)',
  '1st Division',
  '2nd Division',
  '3rd Division',
  'Passed',
];

const GRAD_EXAMS = [
  'B.Sc',
  'B.A',
  'B.S.S',
  'B.Com / B.B.A',
  'B.Sc Engineering',
  'Fazil',
  'Pass Course',
  'Equivalent',
];
const MASTERS_EXAMS = [
  'M.Sc',
  'M.A',
  'M.S.S',
  'M.Com / M.B.A',
  'M.Sc Engineering',
  'Kamil',
  'Equivalent',
];
const UNIVERSITIES = [
  'National University',
  'University of Dhaka',
  'University of Chittagong',
  'University of Rajshahi',
  'Bangladesh University of Engineering & Technology (BUET)',
  'Chittagong University of Engineering & Technology (CUET)',
  'Bangladesh Technical Education Board (BTEB)',
  'Islamic Arabic University',
  'Bangladesh Open University',
  'Private / Other University',
];
const DEGREE_RESULTS = [
  'CGPA (out of 4)',
  'CGPA (out of 5)',
  '1st Class',
  '2nd Class',
  '3rd Class',
  'Passed',
];

function generateCaptchaCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function JobApplicationForm({ job, onBack, onSubmitted }: JobApplicationFormProps) {
  const studentSession = useStudentSession();
  const [profilePrefilledId, setProfilePrefilledId] = useState('');

  // Optional TTC Roll quick-fill
  const [ttcRoll, setTtcRoll] = useState('');
  const [lookupMobile, setLookupMobile] = useState('');
  const [lookingUp, setLookingUp] = useState(false);

  // Basic Information (matching PDF page 1)
  const [applicantName, setApplicantName] = useState('');
  const [applicantNameBn, setApplicantNameBn] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [fatherNameBn, setFatherNameBn] = useState('');
  const [motherName, setMotherName] = useState('');
  const [motherNameBn, setMotherNameBn] = useState('');
  const [dob, setDob] = useState('');
  const [nationality, setNationality] = useState('Bangladeshi');
  const [religion, setReligion] = useState('');
  const [gender, setGender] = useState('');
  const [hasNid, setHasNid] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [hasBirthReg, setHasBirthReg] = useState('');
  const [birthRegNumber, setBirthRegNumber] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [mobile, setMobile] = useState('');
  const [confirmMobile, setConfirmMobile] = useState('');
  const [email, setEmail] = useState('');
  const [quota, setQuota] = useState('');
  const [departmentalStatus, setDepartmentalStatus] = useState('');

  // Present & Permanent Address
  const [presentAddress, setPresentAddress] = useState<JobAddressInfo>({ ...EMPTY_ADDRESS });
  const [permanentAddress, setPermanentAddress] = useState<JobAddressInfo>({ ...EMPTY_ADDRESS });
  const [sameAsPresent, setSameAsPresent] = useState(false);

  // Education Levels
  const [ssc, setSsc] = useState<JobEducationInfo>({ ...EMPTY_EDU });
  const [hsc, setHsc] = useState<JobEducationInfo>({ ...EMPTY_EDU });
  const [graduation, setGraduation] = useState<JobEducationInfo>({ ...EMPTY_EDU });
  const [masters, setMasters] = useState<JobEducationInfo>({ ...EMPTY_EDU });

  // Job Experiences
  const [hasJobExperience, setHasJobExperience] = useState(false);
  const [jobExperiences, setJobExperiences] = useState<JobExperienceItem[]>([
    createEmptyExperience(),
  ]);

  // Other Qualifications & TTC Trade Notes
  const [itProficiency, setItProficiency] = useState('');
  const [trade, setTrade] = useState(job.requiredCourse || '');
  const [notes, setNotes] = useState('');

  // Photo, Signature & Supporting Documents
  const [photoData, setPhotoData] = useState('');
  const [signatureData, setSignatureData] = useState('');
  const [documents, setDocuments] = useState<JobDocumentAttachment[]>([]);

  // Verification Code, Declaration & UI Helpers
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [savedDraftExists, setSavedDraftExists] = useState(false);
  const [hasLastProfile, setHasLastProfile] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftKey = `ttc_job_draft_${job.id}`;

  const presentUpazilas = useMemo(
    () => getUpazilasByDistrict(presentAddress.district),
    [presentAddress.district]
  );
  const permanentUpazilas = useMemo(
    () => getUpazilasByDistrict(permanentAddress.district),
    [permanentAddress.district]
  );

  function applySerializedProfile(raw: Record<string, unknown>) {
    if (typeof raw.ttcRoll === 'string') setTtcRoll(raw.ttcRoll);
    if (typeof raw.applicantName === 'string') setApplicantName(raw.applicantName);
    if (typeof raw.applicantNameBn === 'string') setApplicantNameBn(raw.applicantNameBn);
    if (typeof raw.fatherName === 'string') setFatherName(raw.fatherName);
    if (typeof raw.fatherNameBn === 'string') setFatherNameBn(raw.fatherNameBn);
    if (typeof raw.motherName === 'string') setMotherName(raw.motherName);
    if (typeof raw.motherNameBn === 'string') setMotherNameBn(raw.motherNameBn);
    if (typeof raw.dob === 'string') setDob(raw.dob);
    if (typeof raw.nationality === 'string') setNationality(raw.nationality);
    if (typeof raw.religion === 'string') setReligion(raw.religion);
    if (typeof raw.gender === 'string') setGender(raw.gender);
    if (typeof raw.hasNid === 'string') setHasNid(raw.hasNid);
    if (typeof raw.nidNumber === 'string') setNidNumber(raw.nidNumber);
    if (typeof raw.hasBirthReg === 'string') setHasBirthReg(raw.hasBirthReg);
    if (typeof raw.birthRegNumber === 'string') setBirthRegNumber(raw.birthRegNumber);
    if (typeof raw.maritalStatus === 'string') setMaritalStatus(raw.maritalStatus);
    if (typeof raw.mobile === 'string') setMobile(raw.mobile);
    if (typeof raw.confirmMobile === 'string') setConfirmMobile(raw.confirmMobile);
    if (typeof raw.email === 'string') setEmail(raw.email);
    if (typeof raw.quota === 'string') setQuota(raw.quota);
    if (typeof raw.departmentalStatus === 'string') setDepartmentalStatus(raw.departmentalStatus);
    if (raw.presentAddress && typeof raw.presentAddress === 'object') {
      setPresentAddress(raw.presentAddress as JobAddressInfo);
    }
    if (raw.permanentAddress && typeof raw.permanentAddress === 'object') {
      setPermanentAddress(raw.permanentAddress as JobAddressInfo);
    }
    if (typeof raw.sameAsPresent === 'boolean') setSameAsPresent(raw.sameAsPresent);
    if (raw.ssc && typeof raw.ssc === 'object') setSsc(raw.ssc as JobEducationInfo);
    if (raw.hsc && typeof raw.hsc === 'object') setHsc(raw.hsc as JobEducationInfo);
    if (raw.graduation && typeof raw.graduation === 'object')
      setGraduation(raw.graduation as JobEducationInfo);
    if (raw.masters && typeof raw.masters === 'object') setMasters(raw.masters as JobEducationInfo);
    if (typeof raw.hasJobExperience === 'boolean') setHasJobExperience(raw.hasJobExperience);
    if (Array.isArray(raw.jobExperiences) && raw.jobExperiences.length > 0) {
      setJobExperiences(raw.jobExperiences as JobExperienceItem[]);
    }
    if (typeof raw.itProficiency === 'string') setItProficiency(raw.itProficiency);
    if (typeof raw.trade === 'string' && raw.trade) setTrade(raw.trade);
    if (typeof raw.notes === 'string') setNotes(raw.notes);
  }

  function applyActiveStudentProfile(p: StudentProfile) {
    if (p.linkedRoll) setTtcRoll(p.linkedRoll);
    if (p.nameEn) setApplicantName(p.nameEn.toUpperCase());
    if (p.nameBn) setApplicantNameBn(p.nameBn);
    if (p.fatherNameEn) setFatherName(p.fatherNameEn.toUpperCase());
    if (p.fatherNameBn) setFatherNameBn(p.fatherNameBn);
    if (p.motherNameEn) setMotherName(p.motherNameEn.toUpperCase());
    if (p.motherNameBn) setMotherNameBn(p.motherNameBn);
    if (p.dob) setDob(p.dob);
    setNationality(p.nationality?.includes('বাংলা') ? 'Bangladeshi' : p.nationality || 'Bangladeshi');

    const rel = p.religion || '';
    if (rel.includes('ইসলাম') || rel === 'Islam') setReligion('Islam');
    else if (rel.includes('হিন্দু') || rel === 'Hinduism') setReligion('Hinduism');
    else if (rel.includes('বৌদ্ধ') || rel === 'Buddhism') setReligion('Buddhism');
    else if (rel.includes('খ্রিষ্ট') || rel.includes('খ্রিস্ট') || rel === 'Christianity')
      setReligion('Christianity');
    else if (rel) setReligion('Others');

    if (p.gender) setGender(p.gender);
    if (p.nid) {
      setHasNid('Yes');
      setNidNumber(p.nid);
    } else {
      setHasNid('No');
    }
    if (p.birthRegNumber) {
      setHasBirthReg('Yes');
      setBirthRegNumber(p.birthRegNumber);
    } else {
      setHasBirthReg('No');
    }

    const ms = p.maritalStatus || '';
    if (ms.includes('অবিবাহিত') || ms === 'Unmarried') setMaritalStatus('Unmarried');
    else if (ms.includes('বিবাহিত') || ms === 'Married') setMaritalStatus('Married');

    if (p.mobile) {
      setMobile(p.mobile);
      setConfirmMobile(p.mobile);
    }
    if (p.email) setEmail(p.email);
    if (p.quota) setQuota(p.quota);
    if (p.departmentalStatus) setDepartmentalStatus(p.departmentalStatus);

    setPresentAddress({
      careOf: p.fatherNameEn || p.fatherNameBn || '',
      village: p.presentVillageEn || p.area || '',
      district: p.presentDistrictEn || p.district || '',
      upazila: p.presentUpazilaEn || p.upazila || '',
      postOffice: p.presentPostEn || p.postOffice || '',
      postCode: p.postCode || '',
    });
    setSameAsPresent(Boolean(p.sameAsPresent));
    if (!p.sameAsPresent) {
      setPermanentAddress({
        careOf: p.fatherNameEn || p.fatherNameBn || '',
        village: p.permanentVillageEn || p.permanentVillageBn || '',
        district: p.permanentDistrictEn || p.permanentDistrictBn || '',
        upazila: p.permanentUpazilaEn || p.permanentUpazilaBn || '',
        postOffice: p.permanentPostEn || p.permanentPostBn || '',
        postCode: p.permanentPostCode || '',
      });
    }

    if (p.ssc) setSsc({ ...EMPTY_EDU, ...p.ssc });
    if (p.hsc) setHsc({ ...EMPTY_EDU, ...p.hsc });
    if (p.graduation) setGraduation({ ...EMPTY_EDU, ...p.graduation });
    if (p.masters) setMasters({ ...EMPTY_EDU, ...p.masters });
    setHasJobExperience(Boolean(p.hasJobExperience && p.jobExperiences && p.jobExperiences.length > 0));
    if (p.jobExperiences && p.jobExperiences.length > 0) {
      setJobExperiences(p.jobExperiences);
    }
    if (p.itProficiency) setItProficiency(p.itProficiency);
    if (p.skillsSummary) setTrade(p.skillsSummary);
    if (p.photoData) setPhotoData(p.photoData);
    if (p.signatureData) setSignatureData(p.signatureData);
    if (p.documents && p.documents.length > 0) setDocuments(p.documents);
    setProfilePrefilledId(p.id);
  }

  useEffect(() => {
    try {
      const existingDraft = localStorage.getItem(draftKey);
      if (existingDraft) {
        const parsed = JSON.parse(existingDraft) as Record<string, unknown>;
        if (parsed.applicantName || parsed.mobile || parsed.applicantNameBn) {
          setSavedDraftExists(true);
        }
      }
      const lastProfile = localStorage.getItem(LAST_PROFILE_KEY);
      if (lastProfile) {
        setHasLastProfile(true);
      }
    } catch {
      // Ignore storage availability errors
    }
  }, [draftKey]);

  useEffect(() => {
    if (
      studentSession.isLoggedIn &&
      studentSession.profile &&
      profilePrefilledId !== studentSession.profile.id &&
      !applicantName.trim() &&
      !applicantNameBn.trim() &&
      !mobile.trim()
    ) {
      applyActiveStudentProfile(studentSession.profile);
    }
  }, [studentSession.isLoggedIn, studentSession.profile]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!applicantName && !applicantNameBn && !mobile && !fatherName) return;
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            ttcRoll,
            applicantName,
            applicantNameBn,
            fatherName,
            fatherNameBn,
            motherName,
            motherNameBn,
            dob,
            nationality,
            religion,
            gender,
            hasNid,
            nidNumber,
            hasBirthReg,
            birthRegNumber,
            maritalStatus,
            mobile,
            confirmMobile,
            email,
            quota,
            departmentalStatus,
            presentAddress,
            permanentAddress,
            sameAsPresent,
            ssc,
            hsc,
            graduation,
            masters,
            hasJobExperience,
            jobExperiences,
            itProficiency,
            trade,
            notes,
          })
        );
      } catch {
        // Ignore quota errors
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    draftKey,
    ttcRoll,
    applicantName,
    applicantNameBn,
    fatherName,
    fatherNameBn,
    motherName,
    motherNameBn,
    dob,
    nationality,
    religion,
    gender,
    hasNid,
    nidNumber,
    hasBirthReg,
    birthRegNumber,
    maritalStatus,
    mobile,
    confirmMobile,
    email,
    quota,
    departmentalStatus,
    presentAddress,
    permanentAddress,
    sameAsPresent,
    ssc,
    hsc,
    graduation,
    masters,
    hasJobExperience,
    jobExperiences,
    itProficiency,
    trade,
    notes,
  ]);

  function handleRestoreDraft() {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      applySerializedProfile(JSON.parse(raw) as Record<string, unknown>);
      setSavedDraftExists(false);
    } catch {
      setSavedDraftExists(false);
    }
  }

  function handleDiscardDraft() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    setSavedDraftExists(false);
  }

  function handleLoadLastProfile() {
    try {
      const raw = localStorage.getItem(LAST_PROFILE_KEY);
      if (!raw) return;
      applySerializedProfile(JSON.parse(raw) as Record<string, unknown>);
      void Swal.fire({
        icon: 'success',
        title: 'পূর্ববর্তী প্রোফাইল লোড হয়েছে',
        text: 'ব্যক্তিগত, ঠিকানা ও শিক্ষাগত তথ্য ফর্মে যুক্ত হয়েছে। অনুগ্রহ করে ছবি ও ডকুমেন্ট যাচাই করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } catch {
      // Ignore
    }
  }

  // Sync Permanent Address whenever Same as Present Address is checked
  useEffect(() => {
    if (sameAsPresent) {
      setPermanentAddress({ ...presentAddress });
    }
  }, [sameAsPresent, presentAddress]);

  const drawCaptcha = useCallback((code: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#f8faf8';
    ctx.fillRect(0, 0, w, h);

    // Subtle noise dots and strike lines matching the PDF verification box
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(12, 59, 46, 0.22)' : 'rgba(91, 107, 99, 0.25)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = 'rgba(20, 99, 74, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.random() * 20, Math.random() * h);
      ctx.lineTo(w - Math.random() * 20, Math.random() * h);
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    const step = (w - 28) / code.length;
    for (let i = 0; i < code.length; i++) {
      const char = code[i];
      ctx.save();
      const x = 18 + i * step;
      const y = h / 2 + (Math.random() * 6 - 3);
      const angle = (Math.random() - 0.5) * 0.26;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#0c3b2e';
      ctx.fillText(char, 0, 0);
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    drawCaptcha(captchaCode);
  }, [captchaCode, drawCaptcha]);

  function handleRefreshCaptcha() {
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
  }

  async function handleRollLookup() {
    const cleanRoll = ttcRoll.trim();
    const cleanMobile = (lookupMobile || mobile).replace(/[^0-9]/g, '');
    if (!cleanRoll || cleanMobile.length !== 11) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য দিন',
        text: 'রোল নম্বর এবং ১১ ডিজিটের মোবাইল নম্বর লিখে যাচাই করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setLookingUp(true);
    try {
      const res = await fetch(
        `/api/roll-lookup?ref=${encodeURIComponent(cleanRoll)}&mobile=${encodeURIComponent(cleanMobile)}`
      );
      const json = (await res.json()) as {
        status: string;
        message?: string;
        data?: {
          ref: string;
          nameBn?: string;
          nameEn?: string;
          fnameBn?: string;
          fnameEn?: string;
          mnameBn?: string;
          mnameEn?: string;
          dob?: string;
          nid?: string;
          maritalStatus?: string;
          religion?: string;
          nationality?: string;
          email?: string;
          district?: string;
          upazila?: string;
          postOffice?: string;
          area?: string;
          permanentDistrictBn?: string;
          permanentUpazilaBn?: string;
          permanentPostBn?: string;
          permanentVillageBn?: string;
          sameAsPresent?: boolean;
          courseName?: string;
          photoData?: string;
          signatureData?: string;
        };
      };

      if (json.status === 'success' && json.data) {
        const d = json.data;
        setTtcRoll(d.ref);
        if (d.nameEn) setApplicantName(d.nameEn);
        if (d.nameBn) setApplicantNameBn(d.nameBn);
        if (d.fnameEn) setFatherName(d.fnameEn);
        if (d.fnameBn) setFatherNameBn(d.fnameBn);
        if (d.mnameEn) setMotherName(d.mnameEn);
        if (d.mnameBn) setMotherNameBn(d.mnameBn);
        if (d.dob) setDob(d.dob);
        if (d.nationality) setNationality(d.nationality);
        if (d.email) setEmail(d.email);
        if (d.nid) {
          setHasNid('Yes');
          setNidNumber(d.nid);
        }
        if (d.maritalStatus) {
          if (d.maritalStatus.includes('অবিবাহিত')) setMaritalStatus('Unmarried');
          else if (d.maritalStatus.includes('বিবাহিত')) setMaritalStatus('Married');
        }
        if (d.religion) {
          if (d.religion.includes('ইসলাম')) setReligion('Islam');
          else if (d.religion.includes('হিন্দু')) setReligion('Hinduism');
          else if (d.religion.includes('বৌদ্ধ')) setReligion('Buddhism');
          else if (d.religion.includes('খ্রিষ্ট')) setReligion('Christianity');
        }
        setMobile(cleanMobile);
        setConfirmMobile(cleanMobile);
        if (d.courseName) setTrade(d.courseName);
        if (d.photoData) setPhotoData(d.photoData);
        if (d.signatureData) setSignatureData(d.signatureData);

        const nextPresent: JobAddressInfo = {
          careOf: d.fnameEn || d.fnameBn || '',
          village: d.area || '',
          district: d.district || '',
          upazila: d.upazila || '',
          postOffice: d.postOffice || '',
          postCode: '',
        };
        setPresentAddress(nextPresent);
        if (d.sameAsPresent) {
          setSameAsPresent(true);
        } else if (d.permanentDistrictBn || d.permanentVillageBn) {
          setSameAsPresent(false);
          setPermanentAddress({
            careOf: d.fnameEn || d.fnameBn || '',
            village: d.permanentVillageBn || '',
            district: d.permanentDistrictBn || '',
            upazila: d.permanentUpazilaBn || '',
            postOffice: d.permanentPostBn || '',
            postCode: '',
          });
        }

        await Swal.fire({
          icon: 'success',
          title: 'রোল যাচাই সম্পন্ন',
          text: `${d.nameBn || d.nameEn || d.ref} এর তথ্য ফর্মে যুক্ত হয়েছে। অনুগ্রহ করে বাকি ঘরগুলো মিলিয়ে নিন।`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'মেলেনি',
          text: json.message || 'রোল ও মোবাইল নম্বর পাওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'ত্রুটি',
        text: 'রোল যাচাই করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setLookingUp(false);
    }
  }

  function updateExperience(index: number, patch: Partial<JobExperienceItem>) {
    setJobExperiences((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addExperience() {
    setJobExperiences((prev) => [...prev, createEmptyExperience()]);
  }

  function removeExperience(index: number) {
    setJobExperiences((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const cleanMobile = mobile.replace(/[^0-9]/g, '');
    const cleanConfirmMobile = confirmMobile.replace(/[^0-9]/g, '');

    if (!applicantName.trim() || !applicantNameBn.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'আবেদনকারীর নাম আবশ্যক',
        text: 'ইংরেজি এবং বাংলা উভয় ঘরে আবেদনকারীর নাম লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (!fatherName.trim() || !motherName.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'পিতা ও মাতার নাম দিন',
        text: "Father's Name এবং Mother's Name পূরণ করুন।",
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (!dob || !religion || !gender || !maritalStatus || !quota || !departmentalStatus) {
      await Swal.fire({
        icon: 'warning',
        title: 'মৌলিক তথ্য অসম্পূর্ণ',
        text: 'Date of Birth, Religion, Gender, Marital Status, Quota এবং Departmental Status নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (hasNid === 'Yes' && nidNumber.trim().length < 10) {
      await Swal.fire({
        icon: 'warning',
        title: 'NID নম্বর দিন',
        text: 'National ID "Yes" নির্বাচন করলে সঠিক NID নম্বর লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (hasBirthReg === 'Yes' && birthRegNumber.trim().length < 10) {
      await Swal.fire({
        icon: 'warning',
        title: 'Birth Registration নম্বর দিন',
        text: 'Birth Registration "Yes" নির্বাচন করলে সঠিক নম্বর লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (cleanMobile.length !== 11 || !cleanMobile.startsWith('01')) {
      await Swal.fire({
        icon: 'warning',
        title: 'ভুল মোবাইল নম্বর',
        text: '১১ ডিজিটের সঠিক মোবাইল নম্বর (01XXXXXXXXX) দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (cleanMobile !== cleanConfirmMobile) {
      await Swal.fire({
        icon: 'warning',
        title: 'মোবাইল নম্বর মেলেনি',
        text: 'Mobile Number এবং Confirm Mobile Number হুবহু একই হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (!presentAddress.village.trim() || !presentAddress.district || !presentAddress.upazila) {
      await Swal.fire({
        icon: 'warning',
        title: 'বর্তমান ঠিকানা অসম্পূর্ণ',
        text: 'Present Address অংশে গ্রাম/রাস্তা, জেলা ও উপজেলা পূরণ করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (
      !sameAsPresent &&
      (!permanentAddress.village.trim() || !permanentAddress.district || !permanentAddress.upazila)
    ) {
      await Swal.fire({
        icon: 'warning',
        title: 'স্থায়ী ঠিকানা অসম্পূর্ণ',
        text: 'Permanent Address পূরণ করুন অথবা "Same as Present Address" টিক দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (!itProficiency) {
      await Swal.fire({
        icon: 'warning',
        title: 'কম্পিউটার দক্ষতা নির্বাচন করুন',
        text: 'Other Qualifications অংশে IT & Computer Operation প্রশ্নের উত্তর নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      await Swal.fire({
        icon: 'error',
        title: 'Verification Code মেলেনি',
        text: 'ছবিতে প্রদর্শিত Verification Code সঠিকভাবে লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      handleRefreshCaptcha();
      return;
    }

    if (!declarationAccepted) {
      await Swal.fire({
        icon: 'warning',
        title: 'ঘোষণাপত্রে সম্মতি দিন',
        text: 'আবেদন জমা দিতে নিচের Declaration চেকবক্সে টিক দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ttcRoll: ttcRoll.trim() || undefined,
          applicantName: applicantName.trim(),
          applicantNameBn: applicantNameBn.trim(),
          fatherName: fatherName.trim(),
          fatherNameBn: fatherNameBn.trim(),
          motherName: motherName.trim(),
          motherNameBn: motherNameBn.trim(),
          dob,
          nationality,
          religion,
          gender,
          hasNid: hasNid || 'No',
          nidNumber: hasNid === 'Yes' ? nidNumber.trim() : undefined,
          hasBirthReg: hasBirthReg || 'No',
          birthRegNumber: hasBirthReg === 'Yes' ? birthRegNumber.trim() : undefined,
          maritalStatus,
          mobile: cleanMobile,
          confirmMobile: cleanConfirmMobile,
          email: email.trim(),
          quota,
          departmentalStatus,
          presentAddress,
          permanentAddress: sameAsPresent ? presentAddress : permanentAddress,
          sameAsPresent,
          ssc,
          hsc,
          graduation,
          masters,
          hasJobExperience,
          jobExperiences: hasJobExperience ? jobExperiences : [],
          itProficiency,
          declarationAccepted,
          trade: trade.trim() || job.requiredCourse,
          notes: notes.trim(),
          photoData: photoData || undefined,
          signatureData: signatureData || undefined,
          documents: documents.length > 0 ? documents : undefined,
        }),
      });

      const json = (await res.json()) as {
        status: string;
        message?: string;
        application?: JobApplication;
      };

      if (json.status === 'success' && json.application) {
        if (auth.currentUser?.emailVerified) {
          void saveCloudJobApplication(json.application, auth.currentUser.uid).catch(() => {});
        }
        try {
          localStorage.removeItem(draftKey);
          localStorage.setItem(
            LAST_PROFILE_KEY,
            JSON.stringify({
              ttcRoll: ttcRoll.trim(),
              applicantName: applicantName.trim(),
              applicantNameBn: applicantNameBn.trim(),
              fatherName: fatherName.trim(),
              fatherNameBn: fatherNameBn.trim(),
              motherName: motherName.trim(),
              motherNameBn: motherNameBn.trim(),
              dob,
              nationality,
              religion,
              gender,
              hasNid,
              nidNumber,
              hasBirthReg,
              birthRegNumber,
              maritalStatus,
              mobile: cleanMobile,
              confirmMobile: cleanConfirmMobile,
              email: email.trim(),
              quota,
              departmentalStatus,
              presentAddress,
              permanentAddress: sameAsPresent ? presentAddress : permanentAddress,
              sameAsPresent,
              ssc,
              hsc,
              graduation,
              masters,
              hasJobExperience,
              jobExperiences: hasJobExperience ? jobExperiences : [],
              itProficiency,
              trade: trade.trim() || job.requiredCourse,
              notes: notes.trim(),
            })
          );
        } catch {
          // Ignore storage write issues
        }
        if (studentSession.isLoggedIn) {
          void studentSession.refresh();
        }
        setShowReviewModal(false);
        await Swal.fire({
          icon: 'success',
          title: 'আবেদন সফলভাবে জমা হয়েছে',
          text: `পদের নাম: ${job.title} — আবেদন নম্বর: ${json.application.id}`,
          confirmButtonColor: '#0c3b2e',
        });
        onSubmitted(json.application);
      } else {
        await Swal.fire({
          icon: json.status === 'duplicate' ? 'warning' : 'error',
          title: json.status === 'duplicate' ? 'ইতিমধ্যে আবেদনকৃত' : 'আবেদন জমা হয়নি',
          text: json.message || 'অনুগ্রহ করে সকল তথ্য যাচাই করে আবার চেষ্টা করুন।',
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
      setSubmitting(false);
    }
  }

  const mobileMismatch =
    confirmMobile.length > 0 && confirmMobile.replace(/[^0-9]/g, '') !== mobile.replace(/[^0-9]/g, '');

  const completionMilestones = [
    {
      label: 'মৌলিক তথ্য',
      done: Boolean(applicantName.trim() && applicantNameBn.trim() && fatherName.trim() && dob && mobile.length === 11),
    },
    {
      label: 'ঠিকানা',
      done: Boolean(presentAddress.village.trim() && presentAddress.district && presentAddress.upazila),
    },
    {
      label: 'শিক্ষাগত যোগ্যতা',
      done: Boolean(ssc.examination || hsc.examination || graduation.examination),
    },
    {
      label: 'দক্ষতা ও অভিজ্ঞতা',
      done: Boolean(itProficiency),
    },
    {
      label: 'ছবি ও ডকুমেন্ট',
      done: Boolean(photoData || signatureData || documents.length > 0),
    },
    {
      label: 'যাচাই ও ঘোষণা',
      done: Boolean(captchaInput.trim().toUpperCase() === captchaCode && declarationAccepted),
    },
  ];
  const completedCount = completionMilestones.filter((m) => m.done).length;
  const progressPct = Math.round((completedCount / completionMilestones.length) * 100);

  return (
    <div className="bg-white border border-[#cdd6cf] rounded-2xl shadow-sm overflow-hidden">
      {/* Top Application Form Header Tab & Back Action */}
      <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3 bg-[#fafbf9]">
        <div>
          <span className="inline-block bg-[#14634a] text-white text-xs sm:text-sm font-bold px-5 py-1.5 rounded-t-lg rounded-br-lg">
            Application Form
          </span>
          <div className="mt-3 flex flex-wrap items-baseline gap-2.5 text-sm sm:text-base">
            <span className="font-semibold text-[var(--muted)]">Name of the Post:</span>
            <span className="font-extrabold text-[var(--green-900)]">{job.title}</span>
            <span className="text-xs text-[var(--muted)]">({job.company})</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {studentSession.isLoggedIn && studentSession.profile && (
            <button
              type="button"
              onClick={() => {
                applyActiveStudentProfile(studentSession.profile!);
                void Swal.fire({
                  icon: 'success',
                  title: 'স্টুডেন্ট প্রোফাইল থেকে তথ্য লোড হয়েছে',
                  timer: 1500,
                  showConfirmButton: false,
                });
              }}
              className="px-3 py-2 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] hover:bg-[#dceee5] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
              <span>প্রোফাইল ({studentSession.profile.nameBn}) থেকে লোড</span>
            </button>
          )}
          {hasLastProfile && (
            <button
              type="button"
              onClick={handleLoadLastProfile}
              className="px-3 py-2 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] hover:bg-[#dceee5] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <i className="bi bi-person-check-fill" aria-hidden="true"></i>
              <span>সর্বশেষ আবেদন থেকে পূরণ</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <i className="bi bi-arrow-left" aria-hidden="true"></i>
            <span>পদ পরিবর্তন করুন (Available Posts)</span>
          </button>
        </div>
      </div>

      {/* Section Completeness Progress Strip */}
      <div className="px-4 sm:px-6 py-3 bg-white border-b border-[var(--line)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-[var(--green-900)]">
            ফর্ম পূরণ অগ্রগতি ({completedCount}/{completionMilestones.length} ধাপ সম্পন্ন)
          </span>
          <span className="font-extrabold text-[var(--green-700)] tabular-nums">{progressPct}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-[#e8ece9] overflow-hidden">
          <div
            className="h-full bg-[#14634a] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold">
          {completionMilestones.map((m) => (
            <span key={m.label} className={m.done ? 'text-[var(--ok)]' : 'text-[var(--muted)]'}>
              {m.done ? '✓' : '○'} {m.label}
            </span>
          ))}
        </div>
      </div>

      {savedDraftExists && (
        <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-[#fff8e6] border border-[#ebd396] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-extrabold text-[#5c4302]">
              এই পদের জন্য আপনার একটি অসম্পূর্ণ খসড়া (Draft) সংরক্ষিত আছে
            </p>
            <p className="text-[#785c10]">চাইলে আগের পূরণকৃত তথ্যগুলো এক ক্লিকে ফিরিয়ে আনতে পারেন।</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
            >
              তথ্য ফিরিয়ে আনুন
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="px-3 py-1.5 rounded-lg border border-[#d6c289] bg-white text-[#5c4302] font-bold cursor-pointer"
            >
              বাদ দিন
            </button>
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="p-4 sm:p-6 space-y-6">
        {/* Optional TTC Roll Autofill Helper */}
        <div className="bg-[var(--green-50)] border border-[#c5dfd2] rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold text-[var(--green-900)]">
              টিটিসি প্রশিক্ষণার্থী হলে রোল ও মোবাইল নম্বর দিয়ে তথ্য অটো-ফিল করুন (ঐচ্ছিক)
            </p>
            <p className="text-[var(--muted)]">
              নাম, পিতা-মাতার নাম, জন্ম তারিখ, NID ও ঠিকানা স্বয়ংক্রিয়ভাবে পূরণ হবে
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              placeholder="রোল (যেমন: DBP-101)"
              value={ttcRoll}
              onChange={(e) => setTtcRoll(e.target.value)}
              className="form-control min-h-[38px] py-1.5 px-3 text-xs bg-white sm:w-36"
            />
            <input
              type="tel"
              inputMode="tel"
              maxLength={16}
              placeholder="মোবাইল (01...)"
              value={lookupMobile || mobile}
              onChange={(e) => setLookupMobile(sanitizePhoneInput(e.target.value))}
              className="form-control min-h-[38px] py-1.5 px-3 text-xs bg-white sm:w-36 tabular-nums"
            />
            <button
              type="button"
              disabled={lookingUp}
              onClick={() => void handleRollLookup()}
              className="px-4 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border-0"
            >
              {lookingUp ? 'খোঁজা হচ্ছে...' : 'রোল যাচাই'}
            </button>
          </div>
        </div>

        {/* Section 1: Basic Information */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            Basic Information
          </div>
          <div className="p-4 sm:p-5 space-y-3 bg-white">
            {/* Applicant Name (En / Bn) */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfNameEn">
                Applicant&apos;s Name <span className="req">*</span>
              </label>
              <input
                id="jfNameEn"
                type="text"
                required
                placeholder="Full Name in English (e.g. MD. TAREKUL ISLAM)"
                className="form-control min-h-[40px] py-1.5 text-sm uppercase"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
              />
            </div>

            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfNameBn">
                আবেদনকারীর নাম (বাংলায়) <span className="req">*</span>
              </label>
              <input
                id="jfNameBn"
                type="text"
                required
                placeholder="আবেদনকারীর নাম (বাংলায়)"
                className="form-control min-h-[40px] py-1.5 text-sm"
                value={applicantNameBn}
                onChange={(e) => setApplicantNameBn(e.target.value)}
              />
            </div>

            {/* Father's Name (En / Bn) */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfFatherEn">
                Father&apos;s Name <span className="req">*</span>
              </label>
              <input
                id="jfFatherEn"
                type="text"
                required
                placeholder="Father's Name in English"
                className="form-control min-h-[40px] py-1.5 text-sm uppercase"
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
              />
            </div>

            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfFatherBn">
                পিতার নাম (বাংলায়)
              </label>
              <input
                id="jfFatherBn"
                type="text"
                placeholder="পিতার নাম (বাংলায়)"
                className="form-control min-h-[40px] py-1.5 text-sm"
                value={fatherNameBn}
                onChange={(e) => setFatherNameBn(e.target.value)}
              />
            </div>

            {/* Mother's Name (En / Bn) */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfMotherEn">
                Mother&apos;s Name <span className="req">*</span>
              </label>
              <input
                id="jfMotherEn"
                type="text"
                required
                placeholder="Mother's Name in English"
                className="form-control min-h-[40px] py-1.5 text-sm uppercase"
                value={motherName}
                onChange={(e) => setMotherName(e.target.value)}
              />
            </div>

            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfMotherBn">
                মাতার নাম (বাংলায়)
              </label>
              <input
                id="jfMotherBn"
                type="text"
                placeholder="মাতার নাম (বাংলায়)"
                className="form-control min-h-[40px] py-1.5 text-sm"
                value={motherNameBn}
                onChange={(e) => setMotherNameBn(e.target.value)}
              />
            </div>

            {/* Date of Birth */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfDob">
                Date of Birth <span className="req">*</span>
              </label>
              <input
                id="jfDob"
                type="date"
                required
                className="form-control min-h-[40px] py-1.5 text-sm tabular-nums"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </div>

            {/* Nationality */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfNat">
                Nationality <span className="req">*</span>
              </label>
              <select
                id="jfNat"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
              >
                <option value="Bangladeshi">Bangladeshi</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Religion */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfRel">
                Religion <span className="req">*</span>
              </label>
              <select
                id="jfRel"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={religion}
                onChange={(e) => setReligion(e.target.value)}
              >
                <option value="">Select</option>
                <option value="Islam">Islam</option>
                <option value="Hinduism">Hinduism</option>
                <option value="Buddhism">Buddhism</option>
                <option value="Christianity">Christianity</option>
                <option value="Others">Others</option>
              </select>
            </div>

            {/* Gender */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfGen">
                Gender <span className="req">*</span>
              </label>
              <select
                id="jfGen"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* National ID */}
            <div className="grid md:grid-cols-[240px_1fr] items-start gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)] pt-2" htmlFor="jfNid">
                National ID <span className="req">*</span>
              </label>
              <div className="space-y-2">
                <select
                  id="jfNid"
                  required
                  className="form-select min-h-[40px] py-1.5 text-sm"
                  value={hasNid}
                  onChange={(e) => setHasNid(e.target.value)}
                >
                  <option value="">Select</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
                {hasNid === 'Yes' && (
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="Enter 10 or 17 digit NID Number"
                    className="form-control min-h-[40px] py-1.5 text-sm tabular-nums"
                    value={nidNumber}
                    onChange={(e) => setNidNumber(sanitizeDigitsInput(e.target.value, 17))}
                  />
                )}
              </div>
            </div>

            {/* Birth Registration */}
            <div className="grid md:grid-cols-[240px_1fr] items-start gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)] pt-2" htmlFor="jfBreg">
                Birth Registration <span className="req">*</span>
              </label>
              <div className="space-y-2">
                <select
                  id="jfBreg"
                  required
                  className="form-select min-h-[40px] py-1.5 text-sm"
                  value={hasBirthReg}
                  onChange={(e) => setHasBirthReg(e.target.value)}
                >
                  <option value="">Select</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
                {hasBirthReg === 'Yes' && (
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="Enter 17 digit Birth Registration Number"
                    className="form-control min-h-[40px] py-1.5 text-sm tabular-nums"
                    value={birthRegNumber}
                    onChange={(e) => setBirthRegNumber(sanitizeDigitsInput(e.target.value, 17))}
                  />
                )}
              </div>
            </div>

            {/* Marital Status */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfMarital">
                Marital Status <span className="req">*</span>
              </label>
              <select
                id="jfMarital"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value)}
              >
                <option value="">Select</option>
                <option value="Unmarried">Unmarried</option>
                <option value="Married">Married</option>
                <option value="Divorced">Divorced</option>
                <option value="Widowed">Widowed</option>
              </select>
            </div>

            {/* Mobile Number & Confirm Mobile Number */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfMob">
                Mobile Number <span className="req">*</span>
              </label>
              <input
                id="jfMob"
                type="tel"
                inputMode="tel"
                required
                maxLength={16}
                placeholder="01XXXXXXXXX"
                className="form-control min-h-[40px] py-1.5 text-sm tabular-nums"
                value={mobile}
                onChange={(e) => setMobile(sanitizePhoneInput(e.target.value))}
              />
            </div>
            <div className="grid md:grid-cols-[240px_1fr] items-start gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)] pt-2" htmlFor="jfMob2">
                Confirm Mobile Number <span className="req">*</span>
              </label>
              <div>
                <input
                  id="jfMob2"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={16}
                  placeholder="Re-type 01XXXXXXXXX"
                  className={`form-control min-h-[40px] py-1.5 text-sm tabular-nums ${
                    mobileMismatch ? '!border-[var(--bad)]' : ''
                  }`}
                  value={confirmMobile}
                  onChange={(e) => setConfirmMobile(sanitizePhoneInput(e.target.value))}
                />
                {mobileMismatch && (
                  <p className="text-xs font-semibold text-[var(--bad)] mt-1">
                    মোবাইল নম্বরটি প্রথম ঘরের সাথে মিলছে না
                  </p>
                )}
              </div>
            </div>

            {/* Email */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfEmail">
                Email
              </label>
              <input
                id="jfEmail"
                type="email"
                placeholder="example@email.com"
                className="form-control min-h-[40px] py-1.5 text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {/* Quota */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfQuota">
                Quota <span className="req">*</span>
              </label>
              <select
                id="jfQuota"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={quota}
                onChange={(e) => setQuota(e.target.value)}
              >
                <option value="">Select</option>
                <option value="Non-Quota">Non-Quota</option>
                <option value="Freedom Fighter / Child of Freedom Fighter">
                  Freedom Fighter / Child of Freedom Fighter
                </option>
                <option value="Ethnic Minority">Ethnic Minority</option>
                <option value="Physically Challenged">Physically Challenged</option>
                <option value="Ansar-VDP">Ansar-VDP</option>
                <option value="Orphan">Orphan</option>
                <option value="TTC Graduate Priority">TTC Graduate Priority</option>
              </select>
            </div>

            {/* Departmental Status */}
            <div className="grid md:grid-cols-[240px_1fr] items-center gap-2">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfDept">
                Departmental Status <span className="req">*</span>
              </label>
              <select
                id="jfDept"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={departmentalStatus}
                onChange={(e) => setDepartmentalStatus(e.target.value)}
              >
                <option value="">Select</option>
                <option value="None">None</option>
                <option value="Govt. Employee">Govt. Employee</option>
                <option value="Autonomous / Semi-Govt">Autonomous / Semi-Govt</option>
                <option value="Departmental Candidate">Departmental Candidate</option>
              </select>
            </div>
          </div>
        </section>

        {/* Section 2: Present Address & Permanent Address (2-column side-by-side) */}
        <section className="grid lg:grid-cols-2 gap-4 items-start">
          {/* Present Address */}
          <div className="border border-[#cfd8d1] rounded-xl overflow-hidden lg:mt-7">
            <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
              Present Address (বর্তমান ঠিকানা)
            </div>
            <div className="p-4 space-y-3 bg-white">
              <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                <label className="text-xs font-bold text-[var(--ink)]" htmlFor="paCare">
                  Care Of <span className="req">*</span>
                </label>
                <input
                  id="paCare"
                  type="text"
                  required
                  className="form-control min-h-[38px] py-1.5 text-sm"
                  value={presentAddress.careOf}
                  onChange={(e) =>
                    setPresentAddress((p) => ({ ...p, careOf: e.target.value }))
                  }
                />
              </div>

              <div className="grid sm:grid-cols-[140px_1fr] items-start gap-2">
                <label className="text-xs font-bold text-[var(--ink)] pt-2" htmlFor="paVillage">
                  Village/ Road/ House/ Flat <span className="req">*</span>
                </label>
                <textarea
                  id="paVillage"
                  rows={2}
                  required
                  className="form-control py-1.5 text-sm"
                  value={presentAddress.village}
                  onChange={(e) =>
                    setPresentAddress((p) => ({ ...p, village: e.target.value }))
                  }
                />
              </div>

              <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                <label className="text-xs font-bold text-[var(--ink)]" htmlFor="paDist">
                  District <span className="req">*</span>
                </label>
                <select
                  id="paDist"
                  required
                  className="form-select min-h-[38px] py-1.5 text-sm"
                  value={presentAddress.district}
                  onChange={(e) =>
                    setPresentAddress((p) => ({
                      ...p,
                      district: e.target.value,
                      upazila: '',
                    }))
                  }
                >
                  <option value="">Select</option>
                  {ALL_DISTRICTS.map((d) => (
                    <option key={d.bn} value={d.bn}>
                      {d.en} ({d.bn})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                <label className="text-xs font-bold text-[var(--ink)]" htmlFor="paUpa">
                  Upazila/P.S. <span className="req">*</span>
                </label>
                <select
                  id="paUpa"
                  required
                  className="form-select min-h-[38px] py-1.5 text-sm"
                  value={presentAddress.upazila}
                  onChange={(e) =>
                    setPresentAddress((p) => ({ ...p, upazila: e.target.value }))
                  }
                >
                  <option value="">Select</option>
                  {presentUpazilas.map((u) => (
                    <option key={u.bn} value={u.bn}>
                      {u.en} ({u.bn})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                <label className="text-xs font-bold text-[var(--ink)]" htmlFor="paPost">
                  Post Office <span className="req">*</span>
                </label>
                <input
                  id="paPost"
                  type="text"
                  required
                  className="form-control min-h-[38px] py-1.5 text-sm"
                  value={presentAddress.postOffice}
                  onChange={(e) =>
                    setPresentAddress((p) => ({ ...p, postOffice: e.target.value }))
                  }
                />
              </div>

              <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                <label className="text-xs font-bold text-[var(--ink)]" htmlFor="paCode">
                  Post Code <span className="req">*</span>
                </label>
                <input
                  id="paCode"
                  type="text"
                  required
                  maxLength={10}
                  className="form-control min-h-[38px] py-1.5 text-sm tabular-nums"
                  value={presentAddress.postCode}
                  onChange={(e) =>
                    setPresentAddress((p) => ({
                      ...p,
                      postCode: sanitizeDigitsInput(e.target.value, 6),
                    }))
                  }
                />
              </div>
            </div>
          </div>

          {/* Permanent Address */}
          <div>
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--green-900)] mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sameAsPresent}
                onChange={(e) => setSameAsPresent(e.target.checked)}
                className="w-4 h-4 accent-[#14634a]"
              />
              <span>Same as Present Address</span>
            </label>

            <div className="border border-[#cfd8d1] rounded-xl overflow-hidden">
              <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
                Permanent Address (স্থায়ী ঠিকানা)
              </div>
              <div className={`p-4 space-y-3 ${sameAsPresent ? 'bg-[#f4f6f4]' : 'bg-white'}`}>
                <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                  <label className="text-xs font-bold text-[var(--ink)]" htmlFor="permCare">
                    Care Of <span className="req">*</span>
                  </label>
                  <input
                    id="permCare"
                    type="text"
                    required
                    disabled={sameAsPresent}
                    className="form-control min-h-[38px] py-1.5 text-sm"
                    value={permanentAddress.careOf}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({ ...p, careOf: e.target.value }))
                    }
                  />
                </div>

                <div className="grid sm:grid-cols-[140px_1fr] items-start gap-2">
                  <label className="text-xs font-bold text-[var(--ink)] pt-2" htmlFor="permVillage">
                    Village/ Road/ House/ Flat <span className="req">*</span>
                  </label>
                  <textarea
                    id="permVillage"
                    rows={2}
                    required
                    disabled={sameAsPresent}
                    className="form-control py-1.5 text-sm"
                    value={permanentAddress.village}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({ ...p, village: e.target.value }))
                    }
                  />
                </div>

                <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                  <label className="text-xs font-bold text-[var(--ink)]" htmlFor="permDist">
                    District <span className="req">*</span>
                  </label>
                  <select
                    id="permDist"
                    required
                    disabled={sameAsPresent}
                    className="form-select min-h-[38px] py-1.5 text-sm"
                    value={permanentAddress.district}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({
                        ...p,
                        district: e.target.value,
                        upazila: '',
                      }))
                    }
                  >
                    <option value="">Select</option>
                    {ALL_DISTRICTS.map((d) => (
                      <option key={d.bn} value={d.bn}>
                        {d.en} ({d.bn})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                  <label className="text-xs font-bold text-[var(--ink)]" htmlFor="permUpa">
                    Upazila/P.S. <span className="req">*</span>
                  </label>
                  <select
                    id="permUpa"
                    required
                    disabled={sameAsPresent}
                    className="form-select min-h-[38px] py-1.5 text-sm"
                    value={permanentAddress.upazila}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({ ...p, upazila: e.target.value }))
                    }
                  >
                    <option value="">Select</option>
                    {permanentUpazilas.map((u) => (
                      <option key={u.bn} value={u.bn}>
                        {u.en} ({u.bn})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                  <label className="text-xs font-bold text-[var(--ink)]" htmlFor="permPost">
                    Post Office <span className="req">*</span>
                  </label>
                  <input
                    id="permPost"
                    type="text"
                    required
                    disabled={sameAsPresent}
                    className="form-control min-h-[38px] py-1.5 text-sm"
                    value={permanentAddress.postOffice}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({ ...p, postOffice: e.target.value }))
                    }
                  />
                </div>

                <div className="grid sm:grid-cols-[140px_1fr] items-center gap-2">
                  <label className="text-xs font-bold text-[var(--ink)]" htmlFor="permCode">
                    Post Code <span className="req">*</span>
                  </label>
                  <input
                    id="permCode"
                    type="text"
                    required
                    maxLength={10}
                    disabled={sameAsPresent}
                    className="form-control min-h-[38px] py-1.5 text-sm tabular-nums"
                    value={permanentAddress.postCode}
                    onChange={(e) =>
                      setPermanentAddress((p) => ({
                        ...p,
                        postCode: sanitizeDigitsInput(e.target.value, 6),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: SSC/Equivalent Level */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            SSC/Equivalent Level
          </div>
          <div className="p-4 grid md:grid-cols-2 gap-3.5 bg-white">
            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscExam">
                Examination
              </label>
              <select
                id="sscExam"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={ssc.examination}
                onChange={(e) => setSsc((s) => ({ ...s, examination: e.target.value }))}
              >
                <option value="">Select</option>
                {SSC_EXAMS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscBoard">
                Board
              </label>
              <select
                id="sscBoard"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={ssc.boardOrUniversity}
                onChange={(e) => setSsc((s) => ({ ...s, boardOrUniversity: e.target.value }))}
              >
                <option value="">Select</option>
                {BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscRoll">
                Roll No
              </label>
              <input
                id="sscRoll"
                type="text"
                placeholder="SSC Roll No"
                className="form-control min-h-[38px] py-1.5 text-sm tabular-nums"
                value={ssc.rollOrSubject}
                onChange={(e) => setSsc((s) => ({ ...s, rollOrSubject: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscResult">
                Result
              </label>
              <div className="flex gap-2">
                <select
                  id="sscResult"
                  className="form-select min-h-[38px] py-1.5 text-sm flex-1"
                  value={ssc.result}
                  onChange={(e) => setSsc((s) => ({ ...s, result: e.target.value }))}
                >
                  <option value="">Select</option>
                  {SSC_HSC_RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {ssc.result.includes('GPA') && (
                  <input
                    type="text"
                    placeholder="GPA"
                    className="form-control min-h-[38px] py-1.5 text-sm w-24 tabular-nums"
                    value={ssc.resultValue || ''}
                    onChange={(e) => setSsc((s) => ({ ...s, resultValue: e.target.value }))}
                  />
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscGroup">
                Group/Subject
              </label>
              <select
                id="sscGroup"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={ssc.groupOrDuration}
                onChange={(e) => setSsc((s) => ({ ...s, groupOrDuration: e.target.value }))}
              >
                <option value="">Select</option>
                {SSC_HSC_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="sscYear">
                Passing Year
              </label>
              <select
                id="sscYear"
                className="form-select min-h-[38px] py-1.5 text-sm tabular-nums"
                value={ssc.passingYear}
                onChange={(e) => setSsc((s) => ({ ...s, passingYear: e.target.value }))}
              >
                <option value="">Select</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Section 4: HSC/Equivalent Level */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            HSC/Equivalent Level
          </div>
          <div className="p-4 grid md:grid-cols-2 gap-3.5 bg-white">
            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscExam">
                Examination
              </label>
              <select
                id="hscExam"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={hsc.examination}
                onChange={(e) => setHsc((s) => ({ ...s, examination: e.target.value }))}
              >
                <option value="">Select</option>
                {HSC_EXAMS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscBoard">
                Board
              </label>
              <select
                id="hscBoard"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={hsc.boardOrUniversity}
                onChange={(e) => setHsc((s) => ({ ...s, boardOrUniversity: e.target.value }))}
              >
                <option value="">Select</option>
                {BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscRoll">
                Roll No
              </label>
              <input
                id="hscRoll"
                type="text"
                placeholder="HSC Roll No"
                className="form-control min-h-[38px] py-1.5 text-sm tabular-nums"
                value={hsc.rollOrSubject}
                onChange={(e) => setHsc((s) => ({ ...s, rollOrSubject: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscResult">
                Result
              </label>
              <div className="flex gap-2">
                <select
                  id="hscResult"
                  className="form-select min-h-[38px] py-1.5 text-sm flex-1"
                  value={hsc.result}
                  onChange={(e) => setHsc((s) => ({ ...s, result: e.target.value }))}
                >
                  <option value="">Select</option>
                  {SSC_HSC_RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {hsc.result.includes('GPA') && (
                  <input
                    type="text"
                    placeholder="GPA"
                    className="form-control min-h-[38px] py-1.5 text-sm w-24 tabular-nums"
                    value={hsc.resultValue || ''}
                    onChange={(e) => setHsc((s) => ({ ...s, resultValue: e.target.value }))}
                  />
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscGroup">
                Group/Subject
              </label>
              <select
                id="hscGroup"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={hsc.groupOrDuration}
                onChange={(e) => setHsc((s) => ({ ...s, groupOrDuration: e.target.value }))}
              >
                <option value="">Select</option>
                {SSC_HSC_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="hscYear">
                Passing Year
              </label>
              <select
                id="hscYear"
                className="form-select min-h-[38px] py-1.5 text-sm tabular-nums"
                value={hsc.passingYear}
                onChange={(e) => setHsc((s) => ({ ...s, passingYear: e.target.value }))}
              >
                <option value="">Select</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Section 5: Graduation/Equivalent Level (Page 2 of PDF) */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            Graduation/Equivalent Level
          </div>
          <div className="p-4 grid md:grid-cols-2 gap-3.5 bg-white">
            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradExam">
                Examination
              </label>
              <select
                id="gradExam"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={graduation.examination}
                onChange={(e) => setGraduation((s) => ({ ...s, examination: e.target.value }))}
              >
                <option value="">Select</option>
                {GRAD_EXAMS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradSub">
                Subject/Degree
              </label>
              <input
                id="gradSub"
                type="text"
                placeholder="Subject / Degree Name"
                className="form-control min-h-[38px] py-1.5 text-sm"
                value={graduation.rollOrSubject}
                onChange={(e) => setGraduation((s) => ({ ...s, rollOrSubject: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradUniv">
                University/Inst.
              </label>
              <select
                id="gradUniv"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={graduation.boardOrUniversity}
                onChange={(e) =>
                  setGraduation((s) => ({ ...s, boardOrUniversity: e.target.value }))
                }
              >
                <option value="">Select</option>
                {UNIVERSITIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradRes">
                Result
              </label>
              <div className="flex gap-2">
                <select
                  id="gradRes"
                  className="form-select min-h-[38px] py-1.5 text-sm flex-1"
                  value={graduation.result}
                  onChange={(e) => setGraduation((s) => ({ ...s, result: e.target.value }))}
                >
                  <option value="">Select</option>
                  {DEGREE_RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {graduation.result.includes('CGPA') && (
                  <input
                    type="text"
                    placeholder="CGPA"
                    className="form-control min-h-[38px] py-1.5 text-sm w-24 tabular-nums"
                    value={graduation.resultValue || ''}
                    onChange={(e) =>
                      setGraduation((s) => ({ ...s, resultValue: e.target.value }))
                    }
                  />
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradYear">
                Passing Year
              </label>
              <select
                id="gradYear"
                className="form-select min-h-[38px] py-1.5 text-sm tabular-nums"
                value={graduation.passingYear}
                onChange={(e) => setGraduation((s) => ({ ...s, passingYear: e.target.value }))}
              >
                <option value="">Select</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="gradDur">
                Course Duration
              </label>
              <select
                id="gradDur"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={graduation.groupOrDuration}
                onChange={(e) =>
                  setGraduation((s) => ({ ...s, groupOrDuration: e.target.value }))
                }
              >
                <option value="">Select</option>
                <option value="2 Years">2 Years</option>
                <option value="3 Years">3 Years</option>
                <option value="4 Years">4 Years</option>
                <option value="5 Years">5 Years</option>
              </select>
            </div>
          </div>
        </section>

        {/* Section 6: Masters/Equivalent Level (Page 2 of PDF) */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            Masters/Equivalent Level
          </div>
          <div className="p-4 grid md:grid-cols-2 gap-3.5 bg-white">
            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masExam">
                Examination
              </label>
              <select
                id="masExam"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={masters.examination}
                onChange={(e) => setMasters((s) => ({ ...s, examination: e.target.value }))}
              >
                <option value="">Select</option>
                {MASTERS_EXAMS.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masSub">
                Subject/Degree
              </label>
              <input
                id="masSub"
                type="text"
                placeholder="Subject / Degree Name"
                className="form-control min-h-[38px] py-1.5 text-sm"
                value={masters.rollOrSubject}
                onChange={(e) => setMasters((s) => ({ ...s, rollOrSubject: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masUniv">
                University/Inst.
              </label>
              <select
                id="masUniv"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={masters.boardOrUniversity}
                onChange={(e) => setMasters((s) => ({ ...s, boardOrUniversity: e.target.value }))}
              >
                <option value="">Select</option>
                {UNIVERSITIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masRes">
                Result
              </label>
              <div className="flex gap-2">
                <select
                  id="masRes"
                  className="form-select min-h-[38px] py-1.5 text-sm flex-1"
                  value={masters.result}
                  onChange={(e) => setMasters((s) => ({ ...s, result: e.target.value }))}
                >
                  <option value="">Select</option>
                  {DEGREE_RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {masters.result.includes('CGPA') && (
                  <input
                    type="text"
                    placeholder="CGPA"
                    className="form-control min-h-[38px] py-1.5 text-sm w-24 tabular-nums"
                    value={masters.resultValue || ''}
                    onChange={(e) => setMasters((s) => ({ ...s, resultValue: e.target.value }))}
                  />
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masYear">
                Passing Year
              </label>
              <select
                id="masYear"
                className="form-select min-h-[38px] py-1.5 text-sm tabular-nums"
                value={masters.passingYear}
                onChange={(e) => setMasters((s) => ({ ...s, passingYear: e.target.value }))}
              >
                <option value="">Select</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
              <label className="text-xs font-bold text-[var(--ink)]" htmlFor="masDur">
                Course Duration
              </label>
              <select
                id="masDur"
                className="form-select min-h-[38px] py-1.5 text-sm"
                value={masters.groupOrDuration}
                onChange={(e) => setMasters((s) => ({ ...s, groupOrDuration: e.target.value }))}
              >
                <option value="">Select</option>
                <option value="1 Year">1 Year</option>
                <option value="1.5 Years">1.5 Years</option>
                <option value="2 Years">2 Years</option>
              </select>
            </div>
          </div>
        </section>

        {/* Section 7: Job Experiences (Page 2 of PDF) */}
        <section>
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ink)] mb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={hasJobExperience}
              onChange={(e) => setHasJobExperience(e.target.checked)}
              className="w-4 h-4 accent-[#14634a]"
            />
            <span>If Applicable</span>
          </label>

          <div className="border border-[#cfd8d1] rounded-xl overflow-hidden">
            <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold flex items-center justify-between gap-2">
              <span>Job Experiences</span>
              <button
                type="button"
                disabled={!hasJobExperience}
                onClick={addExperience}
                className={`px-3 py-1 rounded-full text-xs font-bold border-0 transition-colors ${
                  hasJobExperience
                    ? 'bg-[#68a98a] hover:bg-[#579979] text-white cursor-pointer'
                    : 'bg-white/20 text-white/60 cursor-not-allowed'
                }`}
              >
                + ADD MORE
              </button>
            </div>

            <div className={`p-4 space-y-4 ${hasJobExperience ? 'bg-white' : 'bg-[#f4f6f4] opacity-75'}`}>
              {jobExperiences.map((exp, idx) => (
                <div
                  key={idx}
                  className="border border-[#e3e8e4] rounded-lg p-3.5 space-y-3 relative bg-[#fafbf9]"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#7eb26d] text-white text-xs font-extrabold tabular-nums">
                      {idx + 1}
                    </span>
                    {hasJobExperience && jobExperiences.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeExperience(idx)}
                        className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer hover:underline"
                      >
                        অপসারণ করুন
                      </button>
                    )}
                  </div>

                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
                      <label className="text-xs font-bold text-[var(--ink)]">Employed on</label>
                      <select
                        disabled={!hasJobExperience}
                        className="form-select min-h-[38px] py-1.5 text-sm"
                        value={exp.employedOn}
                        onChange={(e) => updateExperience(idx, { employedOn: e.target.value })}
                      >
                        <option value="">Select</option>
                        <option value="Permanent">Permanent</option>
                        <option value="Contractual">Contractual</option>
                        <option value="Part-Time">Part-Time</option>
                        <option value="Self-Employed / Workshop">Self-Employed / Workshop</option>
                        <option value="Overseas">Overseas</option>
                      </select>
                    </div>

                    <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
                      <label className="text-xs font-bold text-[var(--ink)]">Organization</label>
                      <input
                        type="text"
                        disabled={!hasJobExperience}
                        className="form-control min-h-[38px] py-1.5 text-sm"
                        value={exp.organization}
                        onChange={(e) => updateExperience(idx, { organization: e.target.value })}
                      />
                    </div>

                    <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
                      <label className="text-xs font-bold text-[var(--ink)]">Designation/Post</label>
                      <input
                        type="text"
                        disabled={!hasJobExperience}
                        className="form-control min-h-[38px] py-1.5 text-sm"
                        value={exp.designation}
                        onChange={(e) => updateExperience(idx, { designation: e.target.value })}
                      />
                    </div>

                    <div className="grid sm:grid-cols-[135px_1fr] items-center gap-2">
                      <label className="text-xs font-bold text-[var(--ink)]">Address</label>
                      <input
                        type="text"
                        disabled={!hasJobExperience}
                        className="form-control min-h-[38px] py-1.5 text-sm"
                        value={exp.address}
                        onChange={(e) => updateExperience(idx, { address: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-[135px_1fr] items-start gap-2">
                    <label className="text-xs font-bold text-[var(--ink)] pt-2">
                      Length of Service
                    </label>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          disabled={!hasJobExperience}
                          className="form-control min-h-[38px] py-1.5 text-xs w-auto tabular-nums"
                          value={exp.serviceFrom}
                          onChange={(e) => updateExperience(idx, { serviceFrom: e.target.value })}
                        />
                        <span className="text-xs font-bold text-[var(--muted)]">to</span>
                        <input
                          type="date"
                          disabled={!hasJobExperience || exp.currentlyWorking}
                          className="form-control min-h-[38px] py-1.5 text-xs w-auto tabular-nums"
                          value={exp.currentlyWorking ? '' : exp.serviceTo}
                          onChange={(e) => updateExperience(idx, { serviceTo: e.target.value })}
                        />
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!hasJobExperience}
                          checked={exp.currentlyWorking}
                          onChange={(e) =>
                            updateExperience(idx, {
                              currentlyWorking: e.target.checked,
                              serviceTo: e.target.checked ? '' : exp.serviceTo,
                            })
                          }
                          className="w-3.5 h-3.5 accent-[#14634a]"
                        />
                        <span>CurrentlyWorking</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-[135px_1fr] items-start gap-2">
                    <label className="text-xs font-bold text-[var(--ink)] pt-2">
                      Job Description
                    </label>
                    <div>
                      <textarea
                        rows={2}
                        maxLength={300}
                        disabled={!hasJobExperience}
                        className="form-control py-1.5 text-sm"
                        value={exp.jobDescription}
                        onChange={(e) => updateExperience(idx, { jobDescription: e.target.value })}
                      />
                      <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                        {300 - exp.jobDescription.length} characters remaining
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 8: Other Qualifications/Experiences (Page 2 of PDF) */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            Other Qualifications/Experiences
          </div>
          <div className="p-4 space-y-3 bg-white">
            <div className="grid md:grid-cols-[1fr_240px] items-center gap-3">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfItProf">
                1) Do you have proficiency in information technology and computer operation?{' '}
                <span className="req">*</span>
              </label>
              <select
                id="jfItProf"
                required
                className="form-select min-h-[40px] py-1.5 text-sm"
                value={itProficiency}
                onChange={(e) => setItProficiency(e.target.value)}
              >
                <option value="">Select</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>

            <div className="grid md:grid-cols-2 gap-3 pt-2 border-t border-[#eef1ec]">
              <div>
                <label className="text-xs font-bold text-[var(--ink)] block mb-1" htmlFor="jfTrade">
                  প্রশিক্ষণ ট্রেড / বিশেষ দক্ষতা (ঐচ্ছিক)
                </label>
                <input
                  id="jfTrade"
                  type="text"
                  className="form-control min-h-[38px] py-1.5 text-sm"
                  value={trade}
                  onChange={(e) => setTrade(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[var(--ink)] block mb-1" htmlFor="jfNotes">
                  অতিরিক্ত তথ্য / বিআরটিএ লাইসেন্স বা পাসপোর্ট নং (ঐচ্ছিক)
                </label>
                <input
                  id="jfNotes"
                  type="text"
                  className="form-control min-h-[38px] py-1.5 text-sm"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 9: Photo, Signature & Supporting Documents Upload */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold flex flex-wrap items-center justify-between gap-2">
            <span>Photo, Signature &amp; Supporting Documents (ছবি, স্বাক্ষর ও সংশ্লিষ্ট কাগজপত্র)</span>
            <span className="text-xs font-semibold text-white/90">
              {documents.length}টি ডকুমেন্ট সংযুক্ত
            </span>
          </div>
          <div className="p-4 sm:p-5 bg-white">
            <JobDocumentUploader
              photoData={photoData}
              onPhotoChange={setPhotoData}
              signatureData={signatureData}
              onSignatureChange={setSignatureData}
              documents={documents}
              onDocumentsChange={setDocuments}
            />
          </div>
        </section>

        {/* Section 10: Verification Code (Page 2 of PDF) */}
        <section className="border border-[#cfd8d1] rounded-xl overflow-hidden">
          <div className="bg-[#14634a] text-white px-4 py-2 text-sm font-bold">
            Verification Code
          </div>
          <div className="p-4 sm:p-5 bg-white">
            <div className="grid md:grid-cols-[200px_190px_1fr] items-center gap-4">
              <label className="text-xs sm:text-sm font-bold text-[var(--ink)]" htmlFor="jfCaptcha">
                Enter the Verification Code: <span className="req">*</span>
              </label>

              <div className="text-center">
                <canvas
                  ref={canvasRef}
                  width={176}
                  height={48}
                  className="border border-[var(--line)] rounded-lg mx-auto block bg-[#f8faf8]"
                  aria-label="Verification code image"
                />
                <button
                  type="button"
                  onClick={handleRefreshCaptcha}
                  className="mt-1 text-xs font-bold text-[#1d5bd6] hover:underline bg-transparent border-0 cursor-pointer"
                >
                  Refresh? click here
                </button>
              </div>

              <input
                id="jfCaptcha"
                type="text"
                required
                placeholder="Type the 6-character code"
                className="form-control min-h-[42px] py-2 text-sm uppercase tracking-widest font-bold"
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
              />
            </div>
          </div>
        </section>

        {/* Declaration & Submit / Preview Actions */}
        <div className="space-y-4 pt-1">
          <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--ink)] cursor-pointer bg-[#fafbf9] border border-[var(--line)] rounded-xl p-3.5">
            <input
              type="checkbox"
              checked={declarationAccepted}
              onChange={(e) => setDeclarationAccepted(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#14634a] shrink-0"
            />
            <span className="italic">
              I declare that the information and documents provided above are correct, true and
              complete to the best of my knowledge and belief. And I would like to go to the next
              step.
            </span>
          </label>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowReviewModal(true)}
              className="px-6 py-3 rounded-lg border border-[var(--green-700)] bg-white text-[var(--green-900)] font-extrabold text-sm cursor-pointer hover:bg-[var(--green-50)] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <i className="bi bi-eye-fill" aria-hidden="true"></i>
              <span>জমা দেওয়ার আগে ফর্ম প্রিভিউ</span>
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-w-[200px] px-10 py-3 rounded-lg bg-[#14634a] hover:bg-[#0c3b2e] text-white font-extrabold text-sm sm:text-base border-0 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'আবেদন জমা হচ্ছে...' : 'আবেদন চূড়ান্ত জমা দিন'}
            </button>
          </div>
        </div>
      </form>

      {/* Pre-Submit Summary Review Modal */}
      {showReviewModal && (
        <div
          className="fixed inset-0 z-[70] bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-bold text-[var(--green-700)]">
                  Pre-Submission Review · {job.title}
                </p>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">
                  আপনার পূরণকৃত আবেদন ও সংযুক্ত ডকুমেন্ট প্রিভিউ
                </h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setShowReviewModal(false)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs bg-[#fafbf9] border border-[var(--line)] rounded-xl p-4">
              <div>
                <span className="text-[var(--muted)] block">নাম (EN / বাংলা)</span>
                <strong>
                  {applicantName || '—'} {applicantNameBn ? `(${applicantNameBn})` : ''}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">পিতা / মাতা</span>
                <strong>
                  {fatherName || '—'} / {motherName || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">মোবাইল ও ইমেইল</span>
                <strong className="tabular-nums">
                  {mobile || '—'} {email ? `· ${email}` : ''}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">জন্ম তারিখ · ধর্ম · লিঙ্গ</span>
                <strong>
                  {dob || '—'} · {religion || '—'} · {gender || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">NID / জন্ম নিবন্ধন</span>
                <strong className="tabular-nums">
                  {hasNid === 'Yes' ? `NID: ${nidNumber}` : hasBirthReg === 'Yes' ? `B.Reg: ${birthRegNumber}` : 'দেওয়া হয়নি'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">বর্তমান ঠিকানা</span>
                <strong>
                  {[presentAddress.village, presentAddress.upazila, presentAddress.district]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </strong>
              </div>
            </div>

            <div className="border border-[var(--line)] rounded-xl p-4 space-y-2.5 text-xs">
              <p className="font-extrabold text-[var(--green-900)]">
                সংযুক্ত ছবি, স্বাক্ষর ও ডকুমেন্ট ({documents.length + (photoData ? 1 : 0) + (signatureData ? 1 : 0)})
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {photoData ? (
                  <img
                    src={photoData}
                    alt="Photo"
                    className="w-14 h-16 rounded object-cover border border-[var(--line)]"
                  />
                ) : (
                  <span className="text-[var(--muted)]">ছবি নেই</span>
                )}
                {signatureData ? (
                  <img
                    src={signatureData}
                    alt="Signature"
                    className="h-12 max-w-[140px] object-contain border border-[var(--line)] rounded px-2 bg-white"
                  />
                ) : (
                  <span className="text-[var(--muted)]">স্বাক্ষর নেই</span>
                )}
              </div>
              {documents.length > 0 ? (
                <ul className="list-disc pl-5 space-y-0.5 text-[var(--ink)]">
                  {documents.map((d) => (
                    <li key={d.id}>
                      <strong>{d.label}</strong> — {d.fileName}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[var(--muted)]">কোনো ডকুমেন্ট সংযুক্ত করা হয়নি (চাইলে জমার পরও আপলোড করতে পারবেন)।</p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                তথ্য সংশোধন করুন
              </button>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                ঠিক আছে, ফর্মে ফিরে যান
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
