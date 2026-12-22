import { useState } from 'react';
import Swal from 'sweetalert2';
import { getFacultyProfileRichnessCount, normalizeAssignedCourseIds } from '../../data/trainerScope';
import { getSafeInitials, sanitizePhoneInput } from '../../utils/bengaliText';
import type { CourseItem, FacultyMember, FacultyStatus } from '../../types';
import { BulkSelectBar, confirmAndRunBulkDelete, useBulkSelection } from './BulkSelectBar';
import { AdminBulkEntryModal } from './AdminBulkEntryModal';

interface AdminFacultySectionProps {
  token: string;
  faculty: FacultyMember[];
  courses: CourseItem[];
  isSuperAdmin?: boolean;
  onRefresh: () => Promise<void>;
  onImageUpload: (file: File | null, onLoad: (dataUrl: string) => void) => void;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

const DESIGNATIONS = [
  'অধ্যক্ষ',
  'উপাধ্যক্ষ',
  'চিফ ইনস্ট্রাক্টর',
  'সিনিয়র ইনস্ট্রাক্টর',
  'ইনস্ট্রাক্টর',
  'জুনিয়র ইনস্ট্রাক্টর',
  'আইটি ও কম্পিউটার প্রশিক্ষক',
  'অফিস সহায়ক',
];

async function extractErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { message?: string; error?: string };
    return json.message || json.error || fallback;
  } catch {
    return fallback;
  }
}

export function AdminFacultySection({
  token,
  faculty,
  courses,
  isSuperAdmin = false,
  onRefresh,
  onImageUpload,
  onDownloadCsv,
}: AdminFacultySectionProps) {
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [designation, setDesignation] = useState('ইনস্ট্রাক্টর');
  const [department, setDepartment] = useState(courses[0]?.titleBn || 'প্রশাসন');
  const [qualification, setQualification] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [bio, setBio] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [showOnPublic, setShowOnPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('সব');
  const [statusFilter, setStatusFilter] = useState<'সব' | FacultyStatus>('সব');
  const [showCreateForm, setShowCreateForm] = useState(faculty.length === 0);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [editingMember, setEditingMember] = useState<FacultyMember | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Trainer login & course-access modal state
  const [accessMember, setAccessMember] = useState<FacultyMember | null>(null);
  const [accessUsername, setAccessUsername] = useState('');
  const [accessPassword, setAccessPassword] = useState('');
  const [accessActive, setAccessActive] = useState(true);
  const [accessCourseIds, setAccessCourseIds] = useState<string[]>([]);
  const [savingAccess, setSavingAccess] = useState(false);

  function openAccessModal(member: FacultyMember) {
    setAccessMember(member);
    setAccessUsername(member.loginUsername || '');
    setAccessPassword('');
    setAccessActive(member.hasLoginAccount ? member.loginActive !== false : true);
    setAccessCourseIds(normalizeAssignedCourseIds(member.courseId, member.assignedCourseIds));
  }

  function toggleAccessCourse(courseId: string) {
    setAccessCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  }

  async function handleSaveLoginAccess(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!accessMember) return;
    if (!accessMember.hasLoginAccount && (!accessUsername.trim() || accessPassword.trim().length < 6)) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'নতুন প্রশিক্ষক লগইন তৈরির জন্য ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (accessPassword.trim() && accessPassword.trim().length < 6) {
      await Swal.fire({
        icon: 'warning',
        title: 'পাসওয়ার্ড ছোট',
        text: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSavingAccess(true);
    try {
      const res = await fetch(
        `/api/admin/faculty/${encodeURIComponent(accessMember.id)}/login-account`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            username: accessUsername.trim() || undefined,
            password: accessPassword.trim() || undefined,
            assignedCourseIds: accessCourseIds,
            active: accessActive,
          }),
        }
      );
      if (res.ok) {
        setAccessMember(null);
        setAccessPassword('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'প্রশিক্ষক লগইন ও কোর্স অ্যাক্সেস সংরক্ষিত হয়েছে',
          text: 'প্রশিক্ষক এখন /trainer পোর্টালে লগইন করে নির্ধারিত কোর্সের তথ্য ও নিজের প্রোফাইল পরিচালনা করতে পারবেন।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        const msg = await extractErrorMessage(res, 'লগইন অ্যাক্সেস সংরক্ষণ করা যায়নি।');
        await Swal.fire({
          icon: 'error',
          title: 'ব্যর্থ হয়েছে',
          text: msg,
          confirmButtonColor: '#0c3b2e',
        });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSavingAccess(false);
    }
  }

  const departmentOptions = Array.from(
    new Set(['প্রশাসন', ...courses.map((c) => c.titleBn), ...faculty.map((f) => f.department)])
  );

  async function handleCreateFaculty(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nameBn.trim() || !designation.trim() || !department.trim()) return;
    setSubmitting(true);
    try {
      const matchedCourse = courses.find((c) => c.titleBn === department);
      const res = await fetch('/api/admin/faculty', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nameBn: nameBn.trim(),
          nameEn: nameEn.trim() || nameBn.trim(),
          designation: designation.trim(),
          department: department.trim(),
          courseId: matchedCourse?.id,
          qualification: qualification.trim(),
          phone: phone.trim(),
          email: email.trim(),
          joiningDate: joiningDate.trim(),
          bio: bio.trim(),
          photoData: photoData || undefined,
          showOnPublic,
          status: 'কর্মরত',
        }),
      });
      if (res.ok) {
        setNameBn('');
        setNameEn('');
        setQualification('');
        setPhone('');
        setEmail('');
        setJoiningDate('');
        setBio('');
        setPhotoData('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'প্রশিক্ষক / স্টাফ যুক্ত হয়েছে',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        const msg = await extractErrorMessage(res, 'প্রশিক্ষক যোগ করা যায়নি।');
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: msg, confirmButtonColor: '#0c3b2e' });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdited(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEdit(true);
    try {
      const matchedCourse = courses.find((c) => c.titleBn === editingMember.department);
      const res = await fetch(`/api/admin/faculty/${encodeURIComponent(editingMember.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...editingMember,
          nameBn: editingMember.nameBn.trim(),
          nameEn: editingMember.nameEn.trim() || editingMember.nameBn.trim(),
          designation: editingMember.designation.trim(),
          department: editingMember.department.trim(),
          courseId: matchedCourse?.id,
          qualification: editingMember.qualification.trim(),
          phone: editingMember.phone.trim(),
          email: (editingMember.email || '').trim(),
          joiningDate: (editingMember.joiningDate || '').trim(),
          bio: (editingMember.bio || '').trim(),
        }),
      });
      if (res.ok) {
        const editedId = editingMember.id;
        setBrokenPhotoIds((prev) => {
          if (!prev[editedId]) return prev;
          const next = { ...prev };
          delete next[editedId];
          return next;
        });
        setEditingMember(null);
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'তথ্য হালনাগাদ হয়েছে',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        const msg = await extractErrorMessage(res, 'তথ্য হালনাগাদ করা যায়নি।');
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: msg, confirmButtonColor: '#0c3b2e' });
      }
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleStatusChange(member: FacultyMember, status: FacultyStatus) {
    try {
      const res = await fetch(`/api/admin/faculty/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const msg = await extractErrorMessage(res, 'অবস্থা পরিবর্তন করা যায়নি।');
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: msg, confirmButtonColor: '#0c3b2e' });
        return;
      }
      await onRefresh();
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'অবস্থা পরিবর্তন করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleTogglePublic(member: FacultyMember) {
    try {
      const res = await fetch(`/api/admin/faculty/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ showOnPublic: !member.showOnPublic }),
      });
      if (!res.ok) {
        const msg = await extractErrorMessage(res, 'পাবলিক প্রদর্শন পরিবর্তন করা যায়নি।');
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: msg, confirmButtonColor: '#0c3b2e' });
        return;
      }
      await onRefresh();
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'পাবলিক প্রদর্শন পরিবর্তন করা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleDelete(member: FacultyMember) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${member.nameBn}-কে মুছে ফেলবেন?`,
      text: 'প্রশিক্ষক ডিরেক্টরি থেকে তথ্যটি মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    try {
      const res = await fetch(`/api/admin/faculty/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const msg = await extractErrorMessage(res, 'প্রশিক্ষক মুছে ফেলা যায়নি।');
        await Swal.fire({ icon: 'error', title: 'ব্যর্থ হয়েছে', text: msg, confirmButtonColor: '#0c3b2e' });
        return;
      }
      await onRefresh();
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'প্রশিক্ষক মুছে ফেলা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  const filtered = faculty.filter((f) => {
    const okDept = deptFilter === 'সব' || f.department === deptFilter;
    const okStatus = statusFilter === 'সব' || f.status === statusFilter;
    const q = search.trim().toLowerCase();
    const okQ =
      !q ||
      f.nameBn.toLowerCase().includes(q) ||
      f.nameEn.toLowerCase().includes(q) ||
      f.designation.toLowerCase().includes(q) ||
      f.phone.includes(q) ||
      (f.email || '').toLowerCase().includes(q);
    return okDept && okStatus && okQ;
  });

  const selection = useBulkSelection(filtered.map((f) => f.id));

  async function handleBulkDelete() {
    if (selection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: selection.selectedIds,
        labelBn: 'প্রশিক্ষক / স্টাফ',
        getUrl: (id) => `/api/admin/faculty/${encodeURIComponent(id)}`,
      });
      if (result.deletedCount > 0) {
        selection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  const activeCount = faculty.filter((f) => f.status === 'কর্মরত').length;
  const leaveCount = faculty.filter((f) => f.status === 'ছুটিতে').length;
  const publicCount = faculty.filter((f) => f.showOnPublic && f.status !== 'অবসরপ্রাপ্ত').length;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট প্রশিক্ষক ও স্টাফ</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {faculty.length}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">বর্তমানে কর্মরত</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">ছুটিতে</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {leaveCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">হোম ও পাবলিক পোর্টালে</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {publicCount}
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {/* Collapsible Create Faculty Form */}
        <section className="card-box space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="card-heading">নতুন প্রশিক্ষক / স্টাফ যোগ করুন</h2>
              <p className="card-sub mb-0">
                ট্রেডভিত্তিক প্রশিক্ষক, অধ্যক্ষ ও প্রশাসনিক কর্মকর্তাদের ডিরেক্টরি পরিচালনা করুন
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 border border-[var(--green-700)] bg-[var(--green-50)] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white transition-colors"
              >
                <i className="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i>
                <span>বাল্ক এন্ট্রি</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 border ${
                  showCreateForm
                    ? 'border-[var(--line)] bg-white text-[var(--ink)]'
                    : 'border-0 bg-[var(--green-900)] text-white'
                }`}
              >
                <i
                  className={`bi ${showCreateForm ? 'bi-chevron-up' : 'bi-person-plus-fill'}`}
                  aria-hidden="true"
                ></i>
                <span>{showCreateForm ? 'ফর্ম লুকান' : 'নতুন প্রশিক্ষক যোগ করুন'}</span>
              </button>
            </div>
          </div>

          {showCreateForm && (
          <form onSubmit={(e) => void handleCreateFaculty(e)} className="space-y-3 pt-2 border-t border-[var(--line)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="facNameBn">
                  নাম (বাংলায়) <span className="req">*</span>
                </label>
                <input
                  id="facNameBn"
                  type="text"
                  required
                  placeholder="যেমন: মোঃ হাসান আলী"
                  className="form-control"
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="facNameEn">
                  নাম (ইংরেজিতে)
                </label>
                <input
                  id="facNameEn"
                  type="text"
                  placeholder="Md. Hasan Ali"
                  className="form-control"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="facDesig">
                  পদবি <span className="req">*</span>
                </label>
                <select
                  id="facDesig"
                  className="form-select"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                >
                  {DESIGNATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="facDept">
                  বিভাগ / ট্রেড <span className="req">*</span>
                </label>
                <select
                  id="facDept"
                  className="form-select"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                >
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="facQual">
                  শিক্ষাগত যোগ্যতা ও সনদ
                </label>
                <input
                  id="facQual"
                  type="text"
                  placeholder="যেমন: ডিপ্লোমা ইন ইলেকট্রিক্যাল · NTVQF Assessor"
                  className="form-control"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="facPhone">
                  মোবাইল নম্বর
                </label>
                <input
                  id="facPhone"
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  placeholder="01XXXXXXXXX"
                  className="form-control"
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="facJoin">
                  যোগদানের তারিখ
                </label>
                <input
                  id="facJoin"
                  type="date"
                  className="form-control"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="facEmail">
                ই-মেইল
              </label>
              <input
                id="facEmail"
                type="email"
                placeholder="instructor@fenchuganjttc.example.org"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="facBio">
                সংক্ষিপ্ত অভিজ্ঞতা / পরিচিতি
              </label>
              <textarea
                id="facBio"
                rows={2}
                className="form-control"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink)]">প্রশিক্ষকের ছবি</span>
                <label className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer">
                  <i className="bi bi-upload mr-1" aria-hidden="true"></i> ছবি আপলোড
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      onImageUpload(e.target.files?.[0] || null, setPhotoData)
                    }
                  />
                </label>
              </div>
              {photoData && (
                <div className="flex items-center gap-3">
                  <img
                    src={photoData}
                    alt="Faculty preview"
                    className="w-12 h-14 rounded-lg object-cover border border-[var(--line)]"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoData('')}
                    className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                  >
                    ছবি সরান
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnPublic}
                  onChange={(e) => setShowOnPublic(e.target.checked)}
                />
                <span>হোম পেজ ও পাবলিক পোর্টালে প্রদর্শন করুন</span>
              </label>

              <button type="submit" disabled={submitting} className="btn-search py-2.5 px-6 text-sm w-full sm:w-auto">
                {submitting ? 'সংরক্ষণ হচ্ছে...' : 'প্রশিক্ষক যোগ করুন'}
              </button>
            </div>
          </form>
          )}
        </section>

        {/* Full-width Faculty Directory List */}
        <section className="card-box space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="card-heading">প্রশিক্ষক ও স্টাফ ডিরেক্টরি ({filtered.length})</h2>
              <p className="text-xs text-[var(--muted)]">
                কর্মরত প্রশিক্ষকদের তথ্য ও পাবলিক দৃশ্যমানতা এখান থেকে নিয়ন্ত্রণ করুন
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onDownloadCsv(
                  'fenchuganjttc-faculty-directory.csv',
                  ['Name (Bn)', 'Name (En)', 'Designation', 'Department', 'Qualification', 'Phone', 'Email', 'Status', 'Public'],
                  filtered.map((f) => [
                    f.nameBn,
                    f.nameEn,
                    f.designation,
                    f.department,
                    f.qualification,
                    f.phone,
                    f.email || '',
                    f.status,
                    f.showOnPublic ? 'Yes' : 'No',
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-filetype-csv" aria-hidden="true"></i>
              <span>CSV ডাউনলোড</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="নাম, পদবি বা মোবাইল..."
              className="form-control min-h-[40px] py-1.5 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="বিভাগ ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-1.5 text-xs font-bold"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="সব">সকল বিভাগ / ট্রেড</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <select
              aria-label="অবস্থা ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-1.5 text-xs font-bold"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'সব' | FacultyStatus)}
            >
              <option value="সব">সকল অবস্থা</option>
              <option value="কর্মরত">কর্মরত</option>
              <option value="ছুটিতে">ছুটিতে</option>
              <option value="অবসরপ্রাপ্ত">অবসরপ্রাপ্ত</option>
            </select>
          </div>

          <BulkSelectBar
            totalCount={filtered.length}
            selectedCount={selection.selectedCount}
            allSelected={selection.allSelected}
            onToggleAll={selection.toggleAll}
            onClear={selection.clear}
            onDeleteSelected={() => void handleBulkDelete()}
            deleting={bulkDeleting}
            labelBn="প্রশিক্ষক"
          />

          {filtered.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
              কোনো প্রশিক্ষক বা স্টাফ পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {filtered.map((f) => {
                const isSelected = selection.selectedSet.has(f.id);
                return (
                <article
                  key={f.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors min-w-0 ${
                    isSelected
                      ? 'bg-[#fff5f4] border-[#f4c3bd]'
                      : 'bg-[#fcfdfc] border-[var(--line)] hover:border-[#b7cec2]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`${f.nameBn} নির্বাচন`}
                      checked={isSelected}
                      onChange={() => selection.toggleOne(f.id)}
                      className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                    />
                    {f.photoData && !brokenPhotoIds[f.id] ? (
                      <img
                        src={f.photoData}
                        alt={f.nameBn}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenPhotoIds((prev) => ({ ...prev, [f.id]: true }))
                        }
                        className="w-12 h-14 rounded-lg object-cover border border-[var(--line)] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-14 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] font-extrabold text-sm flex items-center justify-center shrink-0">
                        {getSafeInitials(f.nameBn)}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <p className="font-extrabold text-sm text-[var(--ink)] break-words leading-snug">
                        {f.nameBn}
                      </p>
                      <p className="text-xs font-semibold text-[var(--green-700)] break-words">
                        {f.designation} · {f.department}
                      </p>
                      {(f.qualification || f.nameEn) && (
                        <p className="text-xs text-[var(--muted)] break-words">
                          {f.qualification || f.nameEn}
                        </p>
                      )}
                      <p className="text-xs text-[var(--muted)] tabular-nums break-all">
                        মোবাইল: {f.phone || '—'}
                        {f.email ? ` · ${f.email}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        {f.hasLoginAccount ? (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border break-all ${
                              f.loginActive !== false
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            লগইন {f.loginActive !== false ? 'সক্রিয়' : 'নিষ্ক্রিয়'}: @{f.loginUsername}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold border bg-[#f5f6f3] text-[var(--muted)] border-[var(--line)]">
                            লগইন নেই
                          </span>
                        )}
                        {normalizeAssignedCourseIds(f.courseId, f.assignedCourseIds).map((cid) => {
                          const cObj = courses.find((c) => c.id === cid);
                          return (
                            <span
                              key={cid}
                              className="px-2 py-0.5 rounded-md text-[10.5px] font-bold border bg-sky-50 text-sky-900 border-sky-200"
                            >
                              {cObj?.titleBn || cid}
                            </span>
                          );
                        })}
                        {getFacultyProfileRichnessCount(f) > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold border bg-amber-50 text-amber-900 border-amber-200 tabular-nums">
                            প্রোফাইল তথ্য: {getFacultyProfileRichnessCount(f)}টি
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#e8ece8]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label={`${f.nameBn} অবস্থা`}
                        value={f.status}
                        onChange={(e) => void handleStatusChange(f, e.target.value as FacultyStatus)}
                        className={`border rounded-lg px-2 py-1 text-xs font-bold cursor-pointer ${
                          f.status === 'কর্মরত'
                            ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                            : f.status === 'ছুটিতে'
                              ? 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d991]'
                              : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)]'
                        }`}
                      >
                        <option value="কর্মরত">কর্মরত</option>
                        <option value="ছুটিতে">ছুটিতে</option>
                        <option value="অবসরপ্রাপ্ত">অবসরপ্রাপ্ত</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublic(f)}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
                          f.showOnPublic
                            ? 'bg-[var(--green-50)] text-[var(--green-900)] border-[#c5dfd2]'
                            : 'bg-white text-[var(--muted)] border-[var(--line)]'
                        }`}
                      >
                        {f.showOnPublic ? 'পাবলিক' : 'গোপন'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => openAccessModal(f)}
                          className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-sky-900 text-xs font-bold cursor-pointer hover:bg-sky-100 whitespace-nowrap"
                        >
                          লগইন ও কোর্স
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingMember(f)}
                        className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        সম্পাদনা
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(f)}
                        className="px-2.5 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        মুছুন
                      </button>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Edit Faculty Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEdited(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="text-base font-extrabold text-[var(--ink)]">প্রশিক্ষক তথ্য সম্পাদনা</h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditingMember(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="efNameBn">
                  নাম (বাংলা)
                </label>
                <input
                  id="efNameBn"
                  type="text"
                  required
                  className="form-control"
                  value={editingMember.nameBn}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, nameBn: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="efNameEn">
                  নাম (ইংরেজি)
                </label>
                <input
                  id="efNameEn"
                  type="text"
                  className="form-control"
                  value={editingMember.nameEn}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, nameEn: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="efDesig">
                  পদবি
                </label>
                <input
                  id="efDesig"
                  type="text"
                  required
                  className="form-control"
                  value={editingMember.designation}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, designation: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="efDept">
                  বিভাগ / ট্রেড
                </label>
                <input
                  id="efDept"
                  type="text"
                  required
                  className="form-control"
                  value={editingMember.department}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, department: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="efQual">
                যোগ্যতা
              </label>
              <input
                id="efQual"
                type="text"
                className="form-control"
                value={editingMember.qualification}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, qualification: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="efPhone">
                  মোবাইল
                </label>
                <input
                  id="efPhone"
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  className="form-control"
                  value={editingMember.phone}
                  onChange={(e) =>
                    setEditingMember({
                      ...editingMember,
                      phone: sanitizePhoneInput(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="form-label" htmlFor="efEmail">
                  ই-মেইল
                </label>
                <input
                  id="efEmail"
                  type="email"
                  className="form-control"
                  value={editingMember.email || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, email: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="efBio">
                পরিচিতি
              </label>
              <textarea
                id="efBio"
                rows={2}
                className="form-control"
                value={editingMember.bio || ''}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, bio: e.target.value })
                }
              />
            </div>

            <div>
              <label className="form-label" htmlFor="efJoinDate">
                যোগদানের তারিখ
              </label>
              <input
                id="efJoinDate"
                type="date"
                className="form-control"
                value={editingMember.joiningDate || ''}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, joiningDate: e.target.value })
                }
              />
            </div>

            <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink)]">প্রশিক্ষকের ছবি</span>
                <label className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer">
                  <i className="bi bi-upload mr-1" aria-hidden="true"></i> ছবি পরিবর্তন করুন
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      onImageUpload(e.target.files?.[0] || null, (dataUrl) =>
                        setEditingMember((prev) =>
                          prev ? { ...prev, photoData: dataUrl } : prev
                        )
                      )
                    }
                  />
                </label>
              </div>
              {editingMember.photoData && (
                <div className="flex items-center gap-3">
                  <img
                    src={editingMember.photoData}
                    alt={editingMember.nameBn}
                    className="w-12 h-14 rounded-lg object-cover border border-[var(--line)]"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingMember({ ...editingMember, photoData: '' })}
                    className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
                  >
                    ছবি সরান
                  </button>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={editingMember.showOnPublic}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, showOnPublic: e.target.checked })
                }
              />
              <span>হোম পেজ ও পাবলিক পোর্টালে প্রদর্শন করুন</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                {savingEdit ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Trainer Login & Course Access Modal */}
      {accessMember && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trainer-access-modal-title"
          onClick={() => setAccessMember(null)}
        >
          <form
            onSubmit={(e) => void handleSaveLoginAccess(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h3
                  id="trainer-access-modal-title"
                  className="text-base font-extrabold text-[var(--ink)]"
                >
                  প্রশিক্ষক লগইন ও কোর্স অ্যাক্সেস
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {accessMember.nameBn} · {accessMember.designation}
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setAccessMember(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="rounded-xl bg-[#f4fbf7] border border-[#c5dfd2] p-3 text-xs text-[#284739]">
              প্রশিক্ষক এই অ্যাকাউন্ট দিয়ে <strong>/trainer</strong> পোর্টালে লগইন করে কেবল নিচে নির্বাচিত কোর্স/ট্রেডের শিক্ষার্থী, হাজিরা, নম্বর, রুটিন এবং নিজের বিস্তারিত প্রোফাইল সম্পাদনা করতে পারবেন।
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="accUsername">
                  ইউজারনেম <span className="req">*</span>
                </label>
                <input
                  id="accUsername"
                  type="text"
                  required
                  placeholder="যেমন: trainer_elec"
                  className="form-control"
                  value={accessUsername}
                  onChange={(e) => setAccessUsername(e.target.value.replace(/\s+/g, ''))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="accPassword">
                  {accessMember.hasLoginAccount
                    ? 'নতুন পাসওয়ার্ড (পরিবর্তন করতে চাইলে)'
                    : 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'}
                  {!accessMember.hasLoginAccount && <span className="req"> *</span>}
                </label>
                <input
                  id="accPassword"
                  type="password"
                  required={!accessMember.hasLoginAccount}
                  minLength={accessMember.hasLoginAccount ? undefined : 6}
                  placeholder={accessMember.hasLoginAccount ? 'খালি রাখলে আগেরটি থাকবে' : 'কমপক্ষে ৬ অক্ষর'}
                  className="form-control"
                  value={accessPassword}
                  onChange={(e) => setAccessPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--ink)]">
                অনুমোদিত কোর্স / ট্রেড নির্বাচন করুন ({accessCourseIds.length}টি নির্বাচিত)
              </p>
              {courses.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">কোনো কোর্স পাওয়া যায়নি।</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                  {courses.map((course) => {
                    const checked = accessCourseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
                            : 'bg-white border-[var(--line)] text-[var(--ink)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-[#0c3b2e]"
                          checked={checked}
                          onChange={() => toggleAccessCourse(course.id)}
                        />
                        <span className="leading-snug">
                          {course.titleBn}
                          <span className="block text-[10.5px] font-normal text-[var(--muted)]">
                            কোড: {course.codePrefix}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {accessCourseIds.length === 0 && (
                <p className="text-[11px] font-semibold text-amber-800">
                  কোনো কোর্স নির্বাচন না করলে প্রশিক্ষক কোনো কোর্সের শিক্ষার্থী বা নম্বর দেখতে পারবেন না (শুধু নিজের প্রোফাইল সম্পাদনা করতে পারবেন)।
                </p>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={accessActive}
                onChange={(e) => setAccessActive(e.target.checked)}
              />
              <span>লগইন অ্যাকাউন্ট সক্রিয় রাখুন</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setAccessMember(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingAccess}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                {savingAccess ? 'সংরক্ষণ হচ্ছে...' : 'লগইন ও কোর্স সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
      {showBulkModal && (
        <AdminBulkEntryModal
          open
          kind="faculty"
          token={token}
          courses={courses}
          onClose={() => setShowBulkModal(false)}
          onSuccess={onRefresh}
        />
      )}
    </div>
  );
}
