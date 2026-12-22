import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import Swal from 'sweetalert2';
import { BulkDocumentsPanel } from '../components/BulkDocumentsPanel';
import { FacultyProfileModal } from '../components/FacultyProfileModal';
import { InternalMailClient } from '../components/InternalMailClient';
import { EASE_SMOOTH } from '../components/MotionPrimitives';
import { PortalHeader } from '../components/PortalHeader';
import { SupportFooter } from '../components/SupportFooter';
import { toPublicFacultyMember } from '../data/trainerScope';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { getSafeInitials, sanitizePhoneInput } from '../utils/bengaliText';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CourseItem,
  FacultyEducationEntry,
  FacultyExperienceEntry,
  FacultyMember,
  FacultySocialLinks,
  MoneyReceiptRecord,
  PaymentRecord,
  TrainerDashboardResponse,
} from '../types';

interface TrainerPortalPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

type TrainerTab =
  | 'overview'
  | 'profile'
  | 'students'
  | 'attendance'
  | 'marks'
  | 'routines'
  | 'bulk_docs'
  | 'mail'
  | 'account';

const DAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শনিবার'];

export function TrainerPortalPage({ currentPath, onNavigate }: TrainerPortalPageProps) {
  const settings = useSiteSettings();
  // Keep auth token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string>('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetUsername, setResetUsername] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const [data, setData] = useState<TrainerDashboardResponse | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [activeTab, setActiveTab] = useState<TrainerTab>('overview');
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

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

  const [bulkData, setBulkData] = useState<{
    courses: CourseItem[];
    batches: AdmissionBatch[];
    applications: ApplicationRecord[];
    payments: PaymentRecord[];
    receipts: MoneyReceiptRecord[];
  } | null>(null);
  const [loadingBulk, setLoadingBulk] = useState(false);

  const loadTrainerBulkDocs = useCallback(async (authToken: string) => {
    setLoadingBulk(true);
    try {
      const res = await fetch('/api/trainer/bulk-documents', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          courses?: CourseItem[];
          batches?: AdmissionBatch[];
          applications?: ApplicationRecord[];
          payments?: PaymentRecord[];
          receipts?: MoneyReceiptRecord[];
        };
        setBulkData({
          courses: json.courses || [],
          batches: json.batches || [],
          applications: json.applications || [],
          payments: json.payments || [],
          receipts: json.receipts || [],
        });
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingBulk(false);
    }
  }, []);

  useEffect(() => {
    if (token && activeTab === 'bulk_docs') {
      void loadTrainerBulkDocs(token);
    }
  }, [token, activeTab, loadTrainerBulkDocs]);

  // Rich Profile Editor State
  const [editBio, setEditBio] = useState('');
  const [editQual, setEditQual] = useState('');
  const [editSpec, setEditSpec] = useState('');
  const [editOfficeRoom, setEditOfficeRoom] = useState('');
  const [editOfficeHours, setEditOfficeHours] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editShowContact, setEditShowContact] = useState(false);
  const [editPhoto, setEditPhoto] = useState('');
  const [editResearch, setEditResearch] = useState('');
  const [editSkills, setEditSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [editCerts, setEditCerts] = useState<string[]>([]);
  const [certInput, setCertInput] = useState('');
  const [editAchievements, setEditAchievements] = useState<string[]>([]);
  const [achInput, setAchInput] = useState('');
  const [editLanguages, setEditLanguages] = useState<string[]>([]);
  const [langInput, setLangInput] = useState('');
  const [editEducation, setEditEducation] = useState<FacultyEducationEntry[]>([]);
  const [editExperience, setEditExperience] = useState<FacultyExperienceEntry[]>([]);
  const [editSocial, setEditSocial] = useState<FacultySocialLinks>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Students Filter
  const [studentSearch, setStudentSearch] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState('সব');

  // Attendance State
  const [attBatchId, setAttBatchId] = useState('');
  const [attDate, setAttDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())
  );
  const [attStatuses, setAttStatuses] = useState<Record<string, 'উপস্থিত' | 'বিলম্ব' | 'অনুপস্থিত'>>({});
  const [savingAtt, setSavingAtt] = useState(false);

  // Marks Entry State
  const [markRef, setMarkRef] = useState('');
  const [markWritten, setMarkWritten] = useState('24');
  const [markPractical, setMarkPractical] = useState('42');
  const [markViva, setMarkViva] = useState('8');
  const [markAtt, setMarkAtt] = useState('9');
  const [markRemarks, setMarkRemarks] = useState('');
  const [savingMark, setSavingMark] = useState(false);

  // Admission Result Entry State
  const [admRef, setAdmRef] = useState('');
  const [admWritten, setAdmWritten] = useState('35');
  const [admViva, setAdmViva] = useState('35');
  const [admRemarks, setAdmRemarks] = useState('');
  const [savingAdm, setSavingAdm] = useState(false);

  // Routine & Exam Form State
  const [rtCourseId, setRtCourseId] = useState('');
  const [rtDay, setRtDay] = useState(DAYS_BN[0]);
  const [rtShift, setRtShift] = useState('সকাল');
  const [rtStart, setRtStart] = useState('09:00');
  const [rtEnd, setRtEnd] = useState('11:00');
  const [rtSubject, setRtSubject] = useState('');
  const [rtRoom, setRtRoom] = useState('');
  const [exCourseId, setExCourseId] = useState('');
  const [exTitle, setExTitle] = useState('');
  const [exType, setExType] = useState<'লিখিত' | 'ব্যবহারিক' | 'মৌখিক' | 'মডেল টেস্ট' | 'চূড়ান্ত মূল্যায়ন'>('ব্যবহারিক');
  const [exDate, setExDate] = useState('');
  const [exRoom, setExRoom] = useState('');

  // Password Change State
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const hydrateProfileForm = useCallback((p: FacultyMember) => {
    setEditBio(p.bio || '');
    setEditQual(p.qualification || '');
    setEditSpec(p.specialization || '');
    setEditOfficeRoom(p.officeRoom || '');
    setEditOfficeHours(p.officeHours || '');
    setEditPhone(p.phone || '');
    setEditEmail(p.email || '');
    setEditShowContact(Boolean(p.showContactPublic));
    setEditPhoto(p.photoData || '');
    setEditResearch(p.researchOrProjects || '');
    setEditSkills(p.skills || []);
    setEditCerts(p.certifications || []);
    setEditAchievements(p.achievements || []);
    setEditLanguages(p.languages || []);
    setEditEducation(p.educationHistory || []);
    setEditExperience(p.experienceHistory || []);
    setEditSocial(p.socialLinks || {});
  }, []);

  const loadDashboard = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setLoadingDash(true);
      try {
        const res = await fetch('/api/trainer/me', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          setToken('');
          setData(null);
          return;
        }
        if (!res.ok) throw new Error('Failed to load trainer dashboard');
        const json = (await res.json()) as TrainerDashboardResponse;
        setData(json);
        hydrateProfileForm(json.profile);
        if (json.batches.length > 0) {
          setAttBatchId((prev) => prev || json.batches[0].id);
        }
        if (json.courses.length > 0) {
          setRtCourseId((prev) => prev || json.courses[0].id);
          setExCourseId((prev) => prev || json.courses[0].id);
        }
      } catch {
        void Swal.fire({
          icon: 'error',
          title: 'তথ্য লোড করা যায়নি',
          text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
          confirmButtonColor: '#0c3b2e',
        });
      } finally {
        setLoadingDash(false);
      }
    },
    [hydrateProfileForm]
  );

  useEffect(() => {
    if (token) {
      void loadDashboard(token);
    }
  }, [token, loadDashboard]);

  // Populate attendance checklist for selected batch + date
  const batchTrainees = useMemo(() => {
    if (!data || !attBatchId) return [];
    return data.applications.filter(
      (a) => a.batchId === attBatchId && (a.appStatus === 'নির্বাচিত' || a.traineeStatus === 'প্রশিক্ষণরত')
    );
  }, [data, attBatchId]);

  useEffect(() => {
    if (!data || !attBatchId || !attDate) return;
    const existing = data.attendanceLogs.find(
      (l) => l.batchId === attBatchId && l.date === attDate
    );
    const next: Record<string, 'উপস্থিত' | 'বিলম্ব' | 'অনুপস্থিত'> = {};
    for (const s of batchTrainees) {
      if (existing?.presentRefs.includes(s.ref.toUpperCase())) next[s.ref] = 'উপস্থিত';
      else if (existing?.lateRefs?.includes(s.ref.toUpperCase())) next[s.ref] = 'বিলম্ব';
      else if (existing?.absentRefs?.includes(s.ref.toUpperCase())) next[s.ref] = 'অনুপস্থিত';
      else next[s.ref] = 'উপস্থিত';
    }
    setAttStatuses(next);
  }, [data, attBatchId, attDate, batchTrainees]);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch('/api/trainer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = (await res.json()) as { status: string; token?: string; message?: string };
      if (res.ok && json.token) {
        setToken(json.token);
        setPassword('');
      } else {
        setLoginError(json.message || 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।');
      }
    } catch {
      setLoginError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    setToken('');
    setData(null);
    setActiveTab('overview');
  }

  function handlePhotoFile(file: File | null) {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ছবির আকার বড়',
        text: 'অনুগ্রহ করে ১.৫ এমবির কম সাইজের ছবি আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setEditPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function addTag(
    raw: string,
    list: string[],
    setList: (next: string[]) => void,
    clear: (v: string) => void
  ) {
    const val = raw.trim();
    if (!val) return;
    if (list.some((x) => x.toLowerCase() === val.toLowerCase())) {
      clear('');
      return;
    }
    setList([...list, val]);
    clear('');
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    setSavingProfile(true);
    try {
      const res = await fetch('/api/trainer/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bio: editBio,
          qualification: editQual,
          specialization: editSpec,
          officeRoom: editOfficeRoom,
          officeHours: editOfficeHours,
          phone: editPhone,
          email: editEmail,
          showContactPublic: editShowContact,
          photoData: editPhoto,
          researchOrProjects: editResearch,
          skills: editSkills,
          certifications: editCerts,
          achievements: editAchievements,
          languages: editLanguages,
          educationHistory: editEducation,
          experienceHistory: editExperience,
          socialLinks: editSocial,
        }),
      });
      const json = (await res.json()) as { profile?: FacultyMember; message?: string };
      if (res.ok && json.profile) {
        setData((prev) => (prev ? { ...prev, profile: json.profile! } : prev));
        hydrateProfileForm(json.profile);
        await Swal.fire({
          icon: 'success',
          title: 'প্রোফাইল সফলভাবে সংরক্ষিত হয়েছে',
          text: 'এখন পাবলিক প্রশিক্ষকমণ্ডলী ডিরেক্টরিতে আপনার আপডেট করা তথ্য দেখা যাবে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'সংরক্ষণ ব্যর্থ হয়েছে',
          text: json.message || 'অনুগ্রহ করে আবার চেষ্টা করুন।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveAttendance() {
    if (!token || !attBatchId) return;
    setSavingAtt(true);
    try {
      const presentRefs = batchTrainees
        .filter((s) => (attStatuses[s.ref] || 'উপস্থিত') === 'উপস্থিত')
        .map((s) => s.ref);
      const lateRefs = batchTrainees
        .filter((s) => attStatuses[s.ref] === 'বিলম্ব')
        .map((s) => s.ref);
      const absentRefs = batchTrainees
        .filter((s) => attStatuses[s.ref] === 'অনুপস্থিত')
        .map((s) => s.ref);
      const res = await fetch('/api/trainer/attendance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ batchId: attBatchId, date: attDate, presentRefs, lateRefs, absentRefs }),
      });
      const json = (await res.json()) as { message?: string };
      if (res.ok) {
        await loadDashboard(token);
        await Swal.fire({
          icon: 'success',
          title: 'হাজিরা সংরক্ষিত হয়েছে',
          text: `উপস্থিত: ${presentRefs.length}, বিলম্ব: ${lateRefs.length}, অনুপস্থিত: ${absentRefs.length}`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
      }
    } finally {
      setSavingAtt(false);
    }
  }

  async function handleSaveMark(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !markRef.trim()) return;
    setSavingMark(true);
    try {
      const res = await fetch('/api/trainer/marks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          traineeRef: markRef.trim(),
          writtenMarks: Number(markWritten),
          practicalMarks: Number(markPractical),
          vivaMarks: Number(markViva),
          attendanceMarks: Number(markAtt),
          remarks: markRemarks,
        }),
      });
      const json = (await res.json()) as { message?: string };
      if (res.ok) {
        setMarkRef('');
        setMarkRemarks('');
        await loadDashboard(token);
        await Swal.fire({ icon: 'success', title: 'নম্বর সংরক্ষিত হয়েছে', confirmButtonColor: '#0c3b2e' });
      } else {
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
      }
    } finally {
      setSavingMark(false);
    }
  }

  async function handleSaveAdmissionResult(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !admRef.trim()) return;
    setSavingAdm(true);
    try {
      const res = await fetch('/api/trainer/admission-results', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          applicantRef: admRef.trim(),
          writtenScore: Number(admWritten),
          practicalVivaScore: Number(admViva),
          remarks: admRemarks,
        }),
      });
      const json = (await res.json()) as { message?: string };
      if (res.ok) {
        setAdmRef('');
        setAdmRemarks('');
        await loadDashboard(token);
        await Swal.fire({ icon: 'success', title: 'ভর্তি ফলাফল সংরক্ষিত হয়েছে', confirmButtonColor: '#0c3b2e' });
      } else {
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
      }
    } finally {
      setSavingAdm(false);
    }
  }

  async function handleAddRoutine(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !rtCourseId || !rtSubject.trim()) return;
    const res = await fetch('/api/trainer/routines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        courseId: rtCourseId,
        dayOfWeek: rtDay,
        shift: rtShift,
        startTime: rtStart,
        endTime: rtEnd,
        subject: rtSubject.trim(),
        room: rtRoom.trim(),
      }),
    });
    const json = (await res.json()) as { message?: string };
    if (res.ok) {
      setRtSubject('');
      await loadDashboard(token);
    } else {
      await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
    }
  }

  async function handleDeleteRoutine(id: string) {
    if (!token) return;
    const res = await fetch(`/api/trainer/routines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) await loadDashboard(token);
  }

  async function handleAddExam(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || !exCourseId || !exTitle.trim() || !exDate) return;
    const res = await fetch('/api/trainer/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        courseId: exCourseId,
        title: exTitle.trim(),
        examType: exType,
        examDate: exDate,
        room: exRoom.trim(),
      }),
    });
    const json = (await res.json()) as { message?: string };
    if (res.ok) {
      setExTitle('');
      await loadDashboard(token);
    } else {
      await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
    }
  }

  async function handleDeleteExam(id: string) {
    if (!token) return;
    const res = await fetch(`/api/trainer/exams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) await loadDashboard(token);
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    setChangingPass(true);
    try {
      const res = await fetch('/api/trainer/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: currPass, newPassword: newPass }),
      });
      const json = (await res.json()) as { message?: string };
      if (res.ok) {
        setCurrPass('');
        setNewPass('');
        await Swal.fire({ icon: 'success', title: 'পাসওয়ার্ড পরিবর্তিত হয়েছে', confirmButtonColor: '#0c3b2e' });
      } else {
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: json.message, confirmButtonColor: '#0c3b2e' });
      }
    } finally {
      setChangingPass(false);
    }
  }

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = studentSearch.trim().toLowerCase();
    return data.applications.filter((a) => {
      const okStatus = studentStatusFilter === 'সব' || a.appStatus === studentStatusFilter;
      if (!okStatus) return false;
      if (!q) return true;
      return (
        a.ref.toLowerCase().includes(q) ||
        a.nameBn.toLowerCase().includes(q) ||
        a.nameEn.toLowerCase().includes(q) ||
        a.mobile.includes(q)
      );
    });
  }, [data, studentSearch, studentStatusFilter]);

  const previewMember = useMemo(() => {
    if (!data) return null;
    return toPublicFacultyMember({
      ...data.profile,
      bio: editBio,
      qualification: editQual,
      specialization: editSpec,
      officeRoom: editOfficeRoom,
      officeHours: editOfficeHours,
      phone: editPhone,
      email: editEmail,
      showContactPublic: editShowContact,
      photoData: editPhoto || undefined,
      researchOrProjects: editResearch,
      skills: editSkills,
      certifications: editCerts,
      achievements: editAchievements,
      languages: editLanguages,
      educationHistory: editEducation,
      experienceHistory: editExperience,
      socialLinks: editSocial,
    });
  }, [
    data,
    editAchievements,
    editBio,
    editCerts,
    editEducation,
    editEmail,
    editExperience,
    editLanguages,
    editOfficeHours,
    editOfficeRoom,
    editPhone,
    editPhoto,
    editQual,
    editResearch,
    editShowContact,
    editSkills,
    editSocial,
    editSpec,
  ]);

  return (
    <>
      <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />

      <main className="portal-container">
        {!token || !data ? (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_SMOOTH }}
            className="max-w-lg w-full mx-auto card-box space-y-5 my-4 sm:my-8"
          >
            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--green-900)] text-white flex items-center justify-center text-2xl shadow-md">
                <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
              </div>
              <h1 className="text-xl font-extrabold text-[var(--green-900)]">
                প্রশিক্ষক পোর্টাল লগইন
              </h1>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {settings.instituteNameBn}-এর নির্ধারিত কোর্স/ট্রেডের তথ্য পরিচালনা ও নিজের ডিরেক্টরি প্রোফাইল সমৃদ্ধ করতে লগইন করুন
              </p>
            </div>

            {loginError && (
              <div className="status-banner st-danger">
                <i className="bi bi-x-circle-fill shrink-0" aria-hidden="true"></i>
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
              <div>
                <label className="form-label" htmlFor="trUser">
                  ইউজারনেম <span className="req">*</span>
                </label>
                <input
                  id="trUser"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="অ্যাডমিন প্রদত্ত ইউজারনেম"
                  className="form-control"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="trPass">
                  পাসওয়ার্ড <span className="req">*</span>
                </label>
                <input
                  id="trPass"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="আপনার পাসওয়ার্ড দিন"
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResetUsername(username);
                    setResetFeedback(null);
                    setResetOpen((prev) => !prev);
                  }}
                  className="text-xs font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer p-0"
                >
                  পাসওয়ার্ড ভুলে গেছেন?
                </button>
              </div>
              <button
                type="submit"
                disabled={loggingIn || loadingDash}
                className="btn-submit-main py-3 text-sm"
              >
                <i className="bi bi-box-arrow-in-right mr-1.5" aria-hidden="true"></i>
                {loggingIn ? 'যাচাই হচ্ছে...' : 'প্রশিক্ষক পোর্টালে প্রবেশ করুন'}
              </button>
            </form>

            {resetOpen && (
              <div className="p-4 rounded-xl bg-[#f4fbf7] border border-[#b6dfc7] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--green-900)]">
                      পাসওয়ার্ড রিসেটের অনুরোধ পাঠান
                    </h2>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">
                      আপনার ইউজারনেম দিলে প্রধান অ্যাডমিনের অভ্যন্তরীণ মেইলে জরুরি রিসেট অনুরোধ চলে যাবে।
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
                {resetFeedback && (
                  <div className="p-2.5 rounded-lg bg-white border border-[#9fd4b6] text-xs font-semibold text-[var(--green-900)]">
                    {resetFeedback}
                  </div>
                )}
                <div>
                  <label className="form-label" htmlFor="trResetUser">
                    ইউজারনেম
                  </label>
                  <input
                    id="trResetUser"
                    type="text"
                    className="form-control"
                    placeholder="যেমন: trainer45"
                    value={resetUsername}
                    onChange={(e) => setResetUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="trResetNote">
                    অতিরিক্ত নোট / যোগাযোগের নম্বর (ঐচ্ছিক)
                  </label>
                  <input
                    id="trResetNote"
                    type="text"
                    maxLength={240}
                    className="form-control"
                    placeholder="যেমন: ০১৭XXXXXXXX নম্বরে নতুন পাসওয়ার্ড দিন"
                    value={resetNote}
                    onChange={(e) => setResetNote(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  disabled={resetBusy}
                  onClick={async () => {
                    if (!resetUsername.trim()) {
                      void Swal.fire({
                        icon: 'warning',
                        title: 'ইউজারনেম দিন',
                        confirmButtonColor: '#0c3b2e',
                      });
                      return;
                    }
                    setResetBusy(true);
                    setResetFeedback(null);
                    try {
                      const res = await fetch('/api/trainer/request-password-reset', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          username: resetUsername.trim(),
                          note: resetNote.trim(),
                        }),
                      });
                      const json = (await res.json()) as { message?: string };
                      setResetFeedback(
                        json.message ||
                          'আপনার ইউজারনেম সঠিক হলে প্রধান অ্যাডমিনের কাছে পাসওয়ার্ড রিসেটের অনুরোধ পাঠানো হয়েছে।'
                      );
                      if (res.ok) setResetNote('');
                    } catch {
                      setResetFeedback('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
                    } finally {
                      setResetBusy(false);
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
                >
                  {resetBusy ? 'অনুরোধ পাঠানো হচ্ছে...' : 'অ্যাডমিনকে অনুরোধ পাঠান'}
                </button>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#f4fbf7] border border-[#c5dfd2] text-xs text-[#2f4b3d] space-y-1">
              <p className="font-bold">লগইন তথ্য কোথায় পাবেন?</p>
              <p className="leading-relaxed">
                নিরাপত্তার স্বার্থে প্রতিটি প্রশিক্ষকের ইউজারনেম, পাসওয়ার্ড এবং কোর্স/ট্রেডের এক্সেস অ্যাডমিন প্যানেলের <strong>প্রশিক্ষক ও স্টাফ ডিরেক্টরি</strong> থেকে প্রধান অ্যাডমিন নির্ধারণ করে দেন।
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-xs font-bold">
              <button
                type="button"
                onClick={() => onNavigate('/support?tab=faculty')}
                className="text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer"
              >
                ← প্রশিক্ষকমণ্ডলী ডিরেক্টরি
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="text-[var(--muted)] hover:text-[var(--ink)] bg-transparent border-0 cursor-pointer"
              >
                অ্যাডমিন প্যানেল →
              </button>
            </div>
          </motion.section>
        ) : (
          <div className="space-y-5">
            {/* Trainer Hero Header */}
            <section className="intro flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {data.profile.photoData ? (
                  <img
                    src={data.profile.photoData}
                    alt={data.profile.nameBn}
                    className="w-16 h-20 rounded-2xl object-cover border-2 border-white/40 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-2xl bg-white/15 border-2 border-white/30 text-white font-extrabold text-xl flex items-center justify-center shrink-0">
                    {getSafeInitials(data.profile.nameBn)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#fbd067]">
                    {data.profile.designation} · @{data.session.username}
                  </p>
                  <h1 className="truncate">{data.profile.nameBn}</h1>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {data.courses.length === 0 ? (
                      <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-bold">
                        প্রশাসনিক / সাধারণ প্রোফাইল
                      </span>
                    ) : (
                      data.courses.map((c) => (
                        <span
                          key={c.id}
                          className="px-2.5 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-300/40 text-[11px] font-bold text-white"
                        >
                          {c.titleBn}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-eye-fill mr-1" aria-hidden="true"></i>
                  পাবলিক প্রিভিউ
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout()}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-box-arrow-right mr-1" aria-hidden="true"></i>
                  লগআউট
                </button>
              </div>
            </section>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full min-w-0 pb-1">
              {(
                [
                  { id: 'overview', label: 'ড্যাশবোর্ড', icon: 'bi-speedometer2' },
                  { id: 'profile', label: 'আমার প্রোফাইল ও তথ্য', icon: 'bi-person-vcard' },
                  { id: 'students', label: `শিক্ষার্থী (${data.applications.length})`, icon: 'bi-people' },
                  { id: 'attendance', label: 'উপস্থিতি', icon: 'bi-check2-square' },
                  { id: 'marks', label: 'নম্বর ও ফলাফল', icon: 'bi-clipboard-data' },
                  { id: 'routines', label: 'রুটিন ও পরীক্ষা', icon: 'bi-calendar-week' },
                  { id: 'bulk_docs', label: 'বাল্ক প্রিন্ট ও PDF', icon: 'bi-printer' },
                  {
                    id: 'mail',
                    label: mailUnreadCount > 0 ? `অভ্যন্তরীণ মেইল (${mailUnreadCount})` : 'অভ্যন্তরীণ মেইল',
                    icon: 'bi-envelope-paper',
                  },
                  { id: 'account', label: 'পাসওয়ার্ড', icon: 'bi-shield-lock' },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                        : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--paper)]'
                    }`}
                  >
                    <i className={`bi ${t.icon}`} aria-hidden="true"></i>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Overview */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="card-box">
                    <p className="text-xs font-semibold text-[var(--muted)]">নির্ধারিত কোর্স / ট্রেড</p>
                    <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                      {data.courses.length}
                    </p>
                  </div>
                  <div className="card-box">
                    <p className="text-xs font-semibold text-[var(--muted)]">মোট আবেদনকারী (কোর্সভিত্তিক)</p>
                    <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
                      {data.applications.length}
                    </p>
                  </div>
                  <div className="card-box">
                    <p className="text-xs font-semibold text-[var(--muted)]">নির্বাচিত প্রশিক্ষণার্থী</p>
                    <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
                      {data.applications.filter((a) => a.appStatus === 'নির্বাচিত').length}
                    </p>
                  </div>
                  <div className="card-box">
                    <p className="text-xs font-semibold text-[var(--muted)]">মোট ব্যাচ / সনদ</p>
                    <p className="text-2xl font-extrabold text-[#b45309] tabular-nums mt-1">
                      {data.batches.length} / {data.certificates.length}
                    </p>
                  </div>
                </div>

                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card-box space-y-3">
                    <h2 className="card-heading">আপনার নির্ধারিত কোর্স ও ব্যাচ</h2>
                    {data.batches.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-4">
                        এই অ্যাকাউন্টে এখনো কোনো ব্যাচ নির্ধারিত নেই। অ্যাডমিন আপনার কোর্স নির্ধারণ করলে এখানে দেখা যাবে।
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {data.batches.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-extrabold text-[var(--ink)]">{b.title}</p>
                              <p className="text-[var(--muted)]">
                                {b.courseName} · আসন: {b.seats}
                              </p>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-md bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] font-bold">
                              {b.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="card-box space-y-3">
                    <h2 className="card-heading">দ্রুত কাজ ও প্রোফাইল</h2>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setActiveTab('profile')}
                        className="p-3.5 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] text-left cursor-pointer hover:bg-[#eaf6ef]"
                      >
                        <p className="text-xs font-extrabold text-[var(--green-900)]">
                          প্রোফাইল সমৃদ্ধ করুন
                        </p>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5">
                          যোগ্যতা, অভিজ্ঞতা, দক্ষতা ও সনদ যোগ করুন
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('attendance')}
                        className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] text-left cursor-pointer hover:bg-white"
                      >
                        <p className="text-xs font-extrabold text-[var(--ink)]">দৈনিক হাজিরা নিন</p>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5">
                          শুধুমাত্র আপনার ব্যাচের প্রশিক্ষণার্থীরা
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('marks')}
                        className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] text-left cursor-pointer hover:bg-white"
                      >
                        <p className="text-xs font-extrabold text-[var(--ink)]">নম্বর ও মূল্যায়ন</p>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5">
                          লিখিত, প্র্যাকটিক্যাল ও মৌখিক নম্বর
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPreview(true)}
                        className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-left cursor-pointer hover:bg-amber-100/70"
                      >
                        <p className="text-xs font-extrabold text-amber-900">পাবলিক প্রিভিউ</p>
                        <p className="text-[11px] text-amber-800/80 mt-0.5">
                          ডিরেক্টরিতে আপনার প্রোফাইল যেমন দেখাবে
                        </p>
                      </button>
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* Tab 2: Rich Profile Editor */}
            {activeTab === 'profile' && (
              <form onSubmit={(e) => void handleSaveProfile(e)} className="card-box space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                  <div>
                    <h2 className="card-heading">পাবলিক ডিরেক্টরি প্রোফাইল সম্পাদনা</h2>
                    <p className="card-sub mb-0">
                      এখানে যোগ করা সকল তথ্য ‘অধ্যক্ষ ও প্রশিক্ষকমণ্ডলী’ ডিরেক্টরিতে বিস্তারিত দেখুন পপ-আপে প্রদর্শিত হবে
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPreview(true)}
                      className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      <i className="bi bi-eye mr-1" aria-hidden="true"></i> প্রিভিউ
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
                    >
                      {savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}
                    </button>
                  </div>
                </div>

                {/* Basic & Photo */}
                <div className="grid lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-3 space-y-2.5">
                    <span className="form-label block">প্রোফাইল ছবি</span>
                    <div className="flex flex-col items-center gap-2.5 p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                      {editPhoto ? (
                        <img
                          src={editPhoto}
                          alt={data.profile.nameBn}
                          className="w-24 h-28 rounded-xl object-cover border border-[var(--line)] bg-white"
                        />
                      ) : (
                        <div className="w-24 h-28 rounded-xl bg-[var(--green-900)] text-white font-extrabold text-2xl flex items-center justify-center">
                          {getSafeInitials(data.profile.nameBn)}
                        </div>
                      )}
                      <label className="px-3 py-1.5 rounded-lg bg-white border border-[var(--line)] text-xs font-bold text-[var(--green-900)] cursor-pointer">
                        ছবি আপলোড
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handlePhotoFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      {editPhoto && (
                        <button
                          type="button"
                          onClick={() => setEditPhoto('')}
                          className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                        >
                          ছবি সরান
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-9 space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="form-label" htmlFor="tpQual">
                          প্রধান শিক্ষাগত যোগ্যতা (সংক্ষিপ্ত)
                        </label>
                        <input
                          id="tpQual"
                          className="form-control"
                          value={editQual}
                          onChange={(e) => setEditQual(e.target.value)}
                          placeholder="যেমন: ডিপ্লোমা ইন ইলেকট্রিক্যাল · NTVQF Assessor"
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="tpSpec">
                          বিশেষ দক্ষতার ক্ষেত্র (Specialization)
                        </label>
                        <input
                          id="tpSpec"
                          className="form-control"
                          value={editSpec}
                          onChange={(e) => setEditSpec(e.target.value)}
                          placeholder="যেমন: সোলার পিভি ও ইন্ডাস্ট্রিয়াল মোটর কন্ট্রোল"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="form-label" htmlFor="tpRoom">
                          কক্ষ / ল্যাব / ওয়ার্কশপ
                        </label>
                        <input
                          id="tpRoom"
                          className="form-control"
                          value={editOfficeRoom}
                          onChange={(e) => setEditOfficeRoom(e.target.value)}
                          placeholder="যেমন: কম্পিউটার ল্যাব-১, দ্বিতীয় তলা"
                        />
                      </div>
                      <div>
                        <label className="form-label" htmlFor="tpHours">
                          সাক্ষাৎ ও পরামর্শের সময়সূচি
                        </label>
                        <input
                          id="tpHours"
                          className="form-control"
                          value={editOfficeHours}
                          onChange={(e) => setEditOfficeHours(e.target.value)}
                          placeholder="যেমন: রবি–বৃহঃ সকাল ৯:০০ – দুপুর ১:০০"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="form-label" htmlFor="tpBio">
                        বিস্তারিত পরিচিতি (About / Bio)
                      </label>
                      <textarea
                        id="tpBio"
                        rows={3}
                        className="form-control"
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        placeholder="আপনার শিক্ষকতা ও পেশাগত অভিজ্ঞতার সংক্ষিপ্ত বিবরণ লিখুন..."
                      />
                    </div>
                  </div>
                </div>

                {/* Contact & Visibility */}
                <div className="p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      যোগাযোগ তথ্য ও গোপনীয়তা
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editShowContact}
                        onChange={(e) => setEditShowContact(e.target.checked)}
                      />
                      <span>মোবাইল ও ই-মেইল পাবলিক ডিরেক্টরিতে দেখান</span>
                    </label>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={16}
                      placeholder="মোবাইল নম্বর (01XXXXXXXXX)"
                      className="form-control bg-white"
                      value={editPhone}
                      onChange={(e) => setEditPhone(sanitizePhoneInput(e.target.value))}
                    />
                    <input
                      type="email"
                      placeholder="ই-মেইল ঠিকানা"
                      className="form-control bg-white"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                    />
                  </div>
                </div>

                {/* Skills Chips */}
                <div className="space-y-2">
                  <label className="form-label block">বিশেষ দক্ষতা ও টুলস (Skills)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="form-control flex-1"
                      placeholder="যেমন: Solar PV, AutoCAD, Excel"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(skillInput, editSkills, setEditSkills, setSkillInput);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => addTag(skillInput, editSkills, setEditSkills, setSkillInput)}
                      className="px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer shrink-0"
                    >
                      + যোগ
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {editSkills.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-xs font-bold text-[var(--green-900)]"
                      >
                        {s}
                        <button
                          type="button"
                          onClick={() => setEditSkills(editSkills.filter((x) => x !== s))}
                          className="text-[var(--bad)] bg-transparent border-0 cursor-pointer p-0"
                          aria-label={`${s} সরান`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Education History */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      শিক্ষাগত যোগ্যতার তালিকা
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditEducation([
                          ...editEducation,
                          { degree: '', institution: '', year: '', result: '' },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-xs font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      + ডিগ্রি যোগ করুন
                    </button>
                  </div>
                  {editEducation.map((edu, idx) => (
                    <div
                      key={idx}
                      className="grid sm:grid-cols-12 gap-2 p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]"
                    >
                      <input
                        className="form-control bg-white sm:col-span-4 text-xs"
                        placeholder="ডিগ্রি / সনদ"
                        value={edu.degree}
                        onChange={(e) => {
                          const next = [...editEducation];
                          next[idx] = { ...edu, degree: e.target.value };
                          setEditEducation(next);
                        }}
                      />
                      <input
                        className="form-control bg-white sm:col-span-4 text-xs"
                        placeholder="শিক্ষা প্রতিষ্ঠান"
                        value={edu.institution}
                        onChange={(e) => {
                          const next = [...editEducation];
                          next[idx] = { ...edu, institution: e.target.value };
                          setEditEducation(next);
                        }}
                      />
                      <input
                        className="form-control bg-white sm:col-span-1 text-xs"
                        placeholder="সাল"
                        value={edu.year || ''}
                        onChange={(e) => {
                          const next = [...editEducation];
                          next[idx] = { ...edu, year: e.target.value };
                          setEditEducation(next);
                        }}
                      />
                      <input
                        className="form-control bg-white sm:col-span-2 text-xs"
                        placeholder="ফলাফল"
                        value={edu.result || ''}
                        onChange={(e) => {
                          const next = [...editEducation];
                          next[idx] = { ...edu, result: e.target.value };
                          setEditEducation(next);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setEditEducation(editEducation.filter((_, i) => i !== idx))}
                        className="sm:col-span-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold cursor-pointer py-2"
                      >
                        মুছুন
                      </button>
                    </div>
                  ))}
                </div>

                {/* Experience History */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                      কর্মঅভিজ্ঞতার তালিকা
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditExperience([
                          ...editExperience,
                          { role: '', organization: '', duration: '', summary: '' },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-xs font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      + অভিজ্ঞতা যোগ করুন
                    </button>
                  </div>
                  {editExperience.map((exp, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2"
                    >
                      <div className="grid sm:grid-cols-12 gap-2">
                        <input
                          className="form-control bg-white sm:col-span-4 text-xs"
                          placeholder="পদবি"
                          value={exp.role}
                          onChange={(e) => {
                            const next = [...editExperience];
                            next[idx] = { ...exp, role: e.target.value };
                            setEditExperience(next);
                          }}
                        />
                        <input
                          className="form-control bg-white sm:col-span-4 text-xs"
                          placeholder="প্রতিষ্ঠান"
                          value={exp.organization}
                          onChange={(e) => {
                            const next = [...editExperience];
                            next[idx] = { ...exp, organization: e.target.value };
                            setEditExperience(next);
                          }}
                        />
                        <input
                          className="form-control bg-white sm:col-span-3 text-xs"
                          placeholder="সময়কাল (যেমন: ২০২১–বর্তমান)"
                          value={exp.duration || ''}
                          onChange={(e) => {
                            const next = [...editExperience];
                            next[idx] = { ...exp, duration: e.target.value };
                            setEditExperience(next);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditExperience(editExperience.filter((_, i) => i !== idx))
                          }
                          className="sm:col-span-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold cursor-pointer py-2"
                        >
                          মুছুন
                        </button>
                      </div>
                      <input
                        className="form-control bg-white text-xs"
                        placeholder="কাজের সংক্ষিপ্ত বিবরণ"
                        value={exp.summary || ''}
                        onChange={(e) => {
                          const next = [...editExperience];
                          next[idx] = { ...exp, summary: e.target.value };
                          setEditExperience(next);
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Certifications */}
                <div className="space-y-2">
                  <label className="form-label block">পেশাগত সনদ ও বিশেষ প্রশিক্ষণ</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="form-control flex-1"
                      placeholder="যেমন: BTEB NTVQF Level-4 Assessor"
                      value={certInput}
                      onChange={(e) => setCertInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(certInput, editCerts, setEditCerts, setCertInput);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => addTag(certInput, editCerts, setEditCerts, setCertInput)}
                      className="px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer shrink-0"
                    >
                      + যোগ
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {editCerts.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[var(--line)] text-xs font-semibold"
                      >
                        {c}
                        <button
                          type="button"
                          onClick={() => setEditCerts(editCerts.filter((x) => x !== c))}
                          className="text-[var(--bad)] bg-transparent border-0 cursor-pointer p-0"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Achievements */}
                <div className="space-y-2">
                  <label className="form-label block">পুরস্কার, অর্জন ও বিশেষ অবদান</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="form-control flex-1"
                      placeholder="পুরস্কার বা উল্লেখযোগ্য অর্জনের বিবরণ"
                      value={achInput}
                      onChange={(e) => setAchInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(achInput, editAchievements, setEditAchievements, setAchInput);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTag(achInput, editAchievements, setEditAchievements, setAchInput)
                      }
                      className="px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer shrink-0"
                    >
                      + যোগ
                    </button>
                  </div>
                  <ul className="space-y-1.5">
                    {editAchievements.map((a) => (
                      <li
                        key={a}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950"
                      >
                        <span>{a}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditAchievements(editAchievements.filter((x) => x !== a))
                          }
                          className="text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Languages & Research */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="form-label block">ভাষাগত দক্ষতা</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="form-control flex-1"
                        placeholder="যেমন: বাংলা, ইংরেজি"
                        value={langInput}
                        onChange={(e) => setLangInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag(langInput, editLanguages, setEditLanguages, setLangInput);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          addTag(langInput, editLanguages, setEditLanguages, setLangInput)
                        }
                        className="px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                      >
                        + যোগ
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {editLanguages.map((l) => (
                        <span
                          key={l}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-xs font-bold"
                        >
                          {l}
                          <button
                            type="button"
                            onClick={() => setEditLanguages(editLanguages.filter((x) => x !== l))}
                            className="text-[var(--bad)] bg-transparent border-0 cursor-pointer p-0"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="form-label" htmlFor="tpResearch">
                      গবেষণা, প্রকল্প বা প্রশিক্ষণ উপকরণ
                    </label>
                    <textarea
                      id="tpResearch"
                      rows={3}
                      className="form-control"
                      value={editResearch}
                      onChange={(e) => setEditResearch(e.target.value)}
                      placeholder="আপনার তৈরি কোর্স ম্যানুয়াল, গাইড বা প্রকল্পের বিবরণ"
                    />
                  </div>
                </div>

                {/* Social Links */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                    সোশ্যাল ও পোর্টফোলিও লিংক (ঐচ্ছিক, https:// সহ)
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="url"
                      className="form-control text-xs"
                      placeholder="LinkedIn URL (https://linkedin.com/in/...)"
                      value={editSocial.linkedin || ''}
                      onChange={(e) => setEditSocial({ ...editSocial, linkedin: e.target.value })}
                    />
                    <input
                      type="url"
                      className="form-control text-xs"
                      placeholder="Facebook URL (https://facebook.com/...)"
                      value={editSocial.facebook || ''}
                      onChange={(e) => setEditSocial({ ...editSocial, facebook: e.target.value })}
                    />
                    <input
                      type="url"
                      className="form-control text-xs"
                      placeholder="YouTube Channel URL"
                      value={editSocial.youtube || ''}
                      onChange={(e) => setEditSocial({ ...editSocial, youtube: e.target.value })}
                    />
                    <input
                      type="url"
                      className="form-control text-xs"
                      placeholder="Website / Portfolio URL"
                      value={editSocial.portfolio || ''}
                      onChange={(e) => setEditSocial({ ...editSocial, portfolio: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => setShowPreview(true)}
                    className="px-4 py-2.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                  >
                    পাবলিক প্রিভিউ দেখুন
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-6 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
                  >
                    {savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}
                  </button>
                </div>
              </form>
            )}

            {/* Tab 3: Scoped Students */}
            {activeTab === 'students' && (
              <section className="card-box space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="card-heading">আপনার কোর্সের আবেদনকারী ও প্রশিক্ষণার্থী</h2>
                    <p className="card-sub mb-0">
                      নিরাপত্তার স্বার্থে শুধুমাত্র আপনার নির্ধারিত কোর্স/ট্রেডের তথ্য এখানে দেখানো হচ্ছে
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="search"
                    placeholder="রোল, নাম বা মোবাইল খুঁজুন..."
                    className="form-control sm:col-span-2"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                  <select
                    className="form-select"
                    aria-label="অবস্থা ফিল্টার"
                    value={studentStatusFilter}
                    onChange={(e) => setStudentStatusFilter(e.target.value)}
                  >
                    <option value="সব">সকল অবস্থা</option>
                    <option value="অপেক্ষমাণ">অপেক্ষমাণ</option>
                    <option value="নির্বাচিত">নির্বাচিত</option>
                    <option value="বাতিল">বাতিল</option>
                  </select>
                </div>

                {filteredStudents.length === 0 ? (
                  <p className="text-xs text-[var(--muted)] py-8 text-center">
                    আপনার নির্ধারিত কোর্সে কোনো শিক্ষার্থী পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                      <thead>
                        <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                          <th className="py-2 pr-3">রোল</th>
                          <th className="py-2 px-3">নাম</th>
                          <th className="py-2 px-3">কোর্স ও ব্যাচ</th>
                          <th className="py-2 px-3">শিফট</th>
                          <th className="py-2 px-3">মোবাইল</th>
                          <th className="py-2 pl-3">অবস্থা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef1ec]">
                        {filteredStudents.map((s) => (
                          <tr key={s.ref}>
                            <td className="py-2.5 pr-3 font-extrabold text-[var(--green-900)] tabular-nums">
                              {s.ref}
                            </td>
                            <td className="py-2.5 px-3 font-bold">{s.nameBn}</td>
                            <td className="py-2.5 px-3">
                              {s.courseName}
                              {s.batch ? ` · ${s.batch}` : ''}
                            </td>
                            <td className="py-2.5 px-3">{s.shift || '—'}</td>
                            <td className="py-2.5 px-3 tabular-nums">{s.mobile}</td>
                            <td className="py-2.5 pl-3">
                              <span className="px-2 py-0.5 rounded-md bg-[var(--green-50)] border border-[#c5dfd2] font-bold text-[var(--green-900)]">
                                {s.appStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Tab 4: Attendance */}
            {activeTab === 'attendance' && (
              <section className="card-box space-y-4">
                <div>
                  <h2 className="card-heading">দৈনিক হাজিরা ও উপস্থিতি (কোর্সভিত্তিক)</h2>
                  <p className="card-sub mb-0">
                    শুধুমাত্র আপনার নির্ধারিত ব্যাচের নির্বাচিত প্রশিক্ষণার্থীদের হাজিরা সংরক্ষণ করুন
                  </p>
                </div>

                {data.batches.length === 0 ? (
                  <p className="text-xs text-[var(--muted)] py-6 text-center">
                    আপনার জন্য এখনো কোনো ব্যাচ নির্ধারিত নেই।
                  </p>
                ) : (
                  <>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <select
                        className="form-select"
                        aria-label="ব্যাচ নির্বাচন"
                        value={attBatchId}
                        onChange={(e) => setAttBatchId(e.target.value)}
                      >
                        {data.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title} ({b.courseName})
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        className="form-control"
                        value={attDate}
                        onChange={(e) => setAttDate(e.target.value)}
                      />
                      <button
                        type="button"
                        disabled={savingAtt || batchTrainees.length === 0}
                        onClick={() => void handleSaveAttendance()}
                        className="btn-submit-main py-2.5 text-xs disabled:opacity-60"
                      >
                        {savingAtt ? 'সংরক্ষণ হচ্ছে...' : 'হাজিরা সংরক্ষণ করুন'}
                      </button>
                    </div>

                    {batchTrainees.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-6 text-center">
                        এই ব্যাচে এখনো কোনো নির্বাচিত প্রশিক্ষণার্থী নেই।
                      </p>
                    ) : (
                      <div className="divide-y divide-[#eef1ec]">
                        {batchTrainees.map((s) => {
                          const st = attStatuses[s.ref] || 'উপস্থিত';
                          return (
                            <div
                              key={s.ref}
                              className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div>
                                <span className="font-extrabold text-[var(--green-900)] tabular-nums mr-2">
                                  {s.ref}
                                </span>
                                <span className="font-bold">{s.nameBn}</span>
                              </div>
                              <div className="flex gap-1.5">
                                {(['উপস্থিত', 'বিলম্ব', 'অনুপস্থিত'] as const).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setAttStatuses((prev) => ({ ...prev, [s.ref]: opt }))
                                    }
                                    className={`px-3 py-1 rounded-lg border font-bold cursor-pointer ${
                                      st === opt
                                        ? opt === 'উপস্থিত'
                                          ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                                          : opt === 'বিলম্ব'
                                            ? 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d19b]'
                                            : 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                                        : 'bg-white text-[var(--muted)] border-[var(--line)]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Tab 5: Marks & Admission Results */}
            {activeTab === 'marks' && (
              <div className="grid lg:grid-cols-2 gap-5 items-start">
                <section className="card-box space-y-4">
                  <h2 className="card-heading">কোর্স মূল্যায়ন ও নম্বর এন্ট্রি</h2>
                  <form onSubmit={(e) => void handleSaveMark(e)} className="space-y-3">
                    <input
                      className="form-control"
                      required
                      placeholder="প্রশিক্ষণার্থীর রোল (যেমন: ELW-103)"
                      value={markRef}
                      onChange={(e) => setMarkRef(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold">লিখিত (৩০)</span>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          className="form-control"
                          value={markWritten}
                          onChange={(e) => setMarkWritten(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">প্র্যাকটিক্যাল (৫০)</span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          className="form-control"
                          value={markPractical}
                          onChange={(e) => setMarkPractical(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">মৌখিক (১০)</span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          className="form-control"
                          value={markViva}
                          onChange={(e) => setMarkViva(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">উপস্থিতি (১০)</span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          className="form-control"
                          value={markAtt}
                          onChange={(e) => setMarkAtt(e.target.value)}
                        />
                      </label>
                    </div>
                    <input
                      className="form-control"
                      placeholder="মন্তব্য (ঐচ্ছিক)"
                      value={markRemarks}
                      onChange={(e) => setMarkRemarks(e.target.value)}
                    />
                    <button type="submit" disabled={savingMark} className="btn-submit-main py-2.5 text-xs">
                      {savingMark ? 'সংরক্ষণ হচ্ছে...' : 'নম্বর সংরক্ষণ করুন'}
                    </button>
                  </form>

                  <div className="divide-y divide-[#eef1ec] pt-2">
                    {data.marks.map((m) => (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold">
                            {m.traineeRef} · {m.traineeNameBn}
                          </p>
                          <p className="text-[var(--muted)]">{m.courseName}</p>
                        </div>
                        <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                          {m.totalMarks} ({m.grade})
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="card-box space-y-4">
                  <h2 className="card-heading">ভর্তি পরীক্ষার স্কোর এন্ট্রি</h2>
                  <form onSubmit={(e) => void handleSaveAdmissionResult(e)} className="space-y-3">
                    <input
                      className="form-control"
                      required
                      placeholder="আবেদনকারীর রোল (যেমন: DBP-101)"
                      value={admRef}
                      onChange={(e) => setAdmRef(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold">লিখিত (৫০)</span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          className="form-control"
                          value={admWritten}
                          onChange={(e) => setAdmWritten(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">মৌখিক/ব্যবহারিক (৫০)</span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          className="form-control"
                          value={admViva}
                          onChange={(e) => setAdmViva(e.target.value)}
                        />
                      </label>
                    </div>
                    <input
                      className="form-control"
                      placeholder="মন্তব্য (ঐচ্ছিক)"
                      value={admRemarks}
                      onChange={(e) => setAdmRemarks(e.target.value)}
                    />
                    <button type="submit" disabled={savingAdm} className="btn-submit-main py-2.5 text-xs">
                      {savingAdm ? 'সংরক্ষণ হচ্ছে...' : 'ভর্তি স্কোর সংরক্ষণ করুন'}
                    </button>
                  </form>

                  <div className="divide-y divide-[#eef1ec] pt-2">
                    {data.admissionResults.map((r) => (
                      <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold">
                            {r.applicantRef} · {r.applicantNameBn}
                          </p>
                          <p className="text-[var(--muted)]">{r.resultStatus}</p>
                        </div>
                        <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                          {r.totalScore} / 100
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* Tab 6: Routines & Exams */}
            {activeTab === 'routines' && (
              <div className="grid lg:grid-cols-2 gap-5 items-start">
                <section className="card-box space-y-4">
                  <h2 className="card-heading">ক্লাস রুটিন (কোর্সভিত্তিক)</h2>
                  <form onSubmit={(e) => void handleAddRoutine(e)} className="grid sm:grid-cols-2 gap-2.5">
                    <select
                      className="form-select sm:col-span-2"
                      value={rtCourseId}
                      onChange={(e) => setRtCourseId(e.target.value)}
                    >
                      {data.courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.titleBn}
                        </option>
                      ))}
                    </select>
                    <select className="form-select" value={rtDay} onChange={(e) => setRtDay(e.target.value)}>
                      {DAYS_BN.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select className="form-select" value={rtShift} onChange={(e) => setRtShift(e.target.value)}>
                      <option value="সকাল">সকাল</option>
                      <option value="বিকাল">বিকাল</option>
                    </select>
                    <input type="time" className="form-control" value={rtStart} onChange={(e) => setRtStart(e.target.value)} />
                    <input type="time" className="form-control" value={rtEnd} onChange={(e) => setRtEnd(e.target.value)} />
                    <input
                      className="form-control"
                      required
                      placeholder="বিষয় / টপিক"
                      value={rtSubject}
                      onChange={(e) => setRtSubject(e.target.value)}
                    />
                    <input
                      className="form-control"
                      placeholder="কক্ষ / ল্যাব"
                      value={rtRoom}
                      onChange={(e) => setRtRoom(e.target.value)}
                    />
                    <button type="submit" className="sm:col-span-2 btn-submit-main py-2 text-xs">
                      + রুটিনে যোগ করুন
                    </button>
                  </form>

                  <div className="divide-y divide-[#eef1ec]">
                    {data.routines.map((rt) => (
                      <div key={rt.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold">
                            {rt.dayOfWeek} ({rt.startTime}–{rt.endTime}) · {rt.subject}
                          </p>
                          <p className="text-[var(--muted)]">
                            {rt.courseName} {rt.room ? `· ${rt.room}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRoutine(rt.id)}
                          className="text-red-700 font-bold bg-transparent border-0 cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="card-box space-y-4">
                  <h2 className="card-heading">পরীক্ষার সময়সূচি (কোর্সভিত্তিক)</h2>
                  <form onSubmit={(e) => void handleAddExam(e)} className="grid sm:grid-cols-2 gap-2.5">
                    <select
                      className="form-select sm:col-span-2"
                      value={exCourseId}
                      onChange={(e) => setExCourseId(e.target.value)}
                    >
                      {data.courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.titleBn}
                        </option>
                      ))}
                    </select>
                    <input
                      className="form-control sm:col-span-2"
                      required
                      placeholder="পরীক্ষার শিরোনাম"
                      value={exTitle}
                      onChange={(e) => setExTitle(e.target.value)}
                    />
                    <select
                      className="form-select"
                      value={exType}
                      onChange={(e) => setExType(e.target.value as typeof exType)}
                    >
                      <option value="ব্যবহারিক">ব্যবহারিক</option>
                      <option value="লিখিত">লিখিত</option>
                      <option value="মৌখিক">মৌখিক</option>
                      <option value="মডেল টেস্ট">মডেল টেস্ট</option>
                      <option value="চূড়ান্ত মূল্যায়ন">চূড়ান্ত মূল্যায়ন</option>
                    </select>
                    <input type="date" required className="form-control" value={exDate} onChange={(e) => setExDate(e.target.value)} />
                    <input
                      className="form-control sm:col-span-2"
                      placeholder="পরীক্ষা কক্ষ / ওয়ার্কশপ"
                      value={exRoom}
                      onChange={(e) => setExRoom(e.target.value)}
                    />
                    <button type="submit" className="sm:col-span-2 btn-submit-main py-2 text-xs">
                      + পরীক্ষা সূচি যোগ করুন
                    </button>
                  </form>

                  <div className="divide-y divide-[#eef1ec]">
                    {data.exams.map((ex) => (
                      <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold">
                            {ex.title} ({ex.examType})
                          </p>
                          <p className="text-[var(--muted)] tabular-nums">
                            {ex.examDate} · {ex.courseName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExam(ex.id)}
                          className="text-red-700 font-bold bg-transparent border-0 cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* Tab: Bulk Documents & Batch Print */}
            {activeTab === 'bulk_docs' && token && (
              <BulkDocumentsPanel
                mode="trainer"
                courses={bulkData?.courses || data.courses}
                batches={bulkData?.batches || data.batches}
                applications={bulkData?.applications || data.applications}
                payments={bulkData?.payments || []}
                customReceipts={bulkData?.receipts || []}
                settings={settings}
                loading={loadingBulk}
                onRefresh={() => loadTrainerBulkDocs(token)}
              />
            )}

            {/* Tab: Internal Mail */}
            {activeTab === 'mail' && token && (
              <InternalMailClient
                token={token}
                mode="trainer"
                onUnreadCountChange={setMailUnreadCount}
              />
            )}

            {/* Tab 7: Account Password */}
            {activeTab === 'account' && (
              <section className="card-box max-w-lg space-y-4">
                <h2 className="card-heading">পাসওয়ার্ড পরিবর্তন</h2>
                <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
                  <input
                    type="password"
                    required
                    className="form-control"
                    placeholder="বর্তমান পাসওয়ার্ড"
                    value={currPass}
                    onChange={(e) => setCurrPass(e.target.value)}
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    className="form-control"
                    placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                  />
                  <button type="submit" disabled={changingPass} className="btn-submit-main py-2.5 text-xs">
                    {changingPass ? 'পরিবর্তন হচ্ছে...' : 'পাসওয়ার্ড আপডেট করুন'}
                  </button>
                </form>
              </section>
            )}
          </div>
        )}

        <SupportFooter onNavigate={onNavigate} />
      </main>

      {showPreview && previewMember && (
        <FacultyProfileModal
          member={previewMember}
          onClose={() => setShowPreview(false)}
          isPreview
        />
      )}
    </>
  );
}
