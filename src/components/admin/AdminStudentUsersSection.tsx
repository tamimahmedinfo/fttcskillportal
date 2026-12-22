import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import type {
  AdminStudentUserDetail,
  AdminStudentUserSummary,
  AdminStudentUsersStats,
} from '../../types';
import { BulkSelectBar, confirmAndRunBulkDelete, useBulkSelection } from './BulkSelectBar';

interface AdminStudentUsersSectionProps {
  token: string;
  canDelete: boolean;
  onNavigate: (path: string) => void;
  onRefreshDashboard: () => void;
  onCountChange?: (count: number) => void;
  onDownloadCsv: (filename: string, headers: string[], rows: (string | number)[][]) => void;
}

type FilterMode = 'all' | 'with_apps' | 'without_apps' | 'with_docs' | 'job_ready';

function safeDownloadDataUrl(dataUrl: string | undefined, fileName: string) {
  if (!dataUrl) return;
  if (!/^data:/i.test(dataUrl) && !/^https?:\/\//i.test(dataUrl)) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName || 'document';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const DEFAULT_STATS: AdminStudentUsersStats = {
  totalAccounts: 0,
  linkedWithApps: 0,
  totalLinkedApps: 0,
  withDocuments: 0,
  jobReadyCount: 0,
};

const PAGE_SIZE = 15;

export function AdminStudentUsersSection({
  token,
  canDelete,
  onNavigate,
  onRefreshDashboard,
  onCountChange,
  onDownloadCsv,
}: AdminStudentUsersSectionProps) {
  const [users, setUsers] = useState<AdminStudentUserSummary[]>([]);
  const [stats, setStats] = useState<AdminStudentUsersStats>(DEFAULT_STATS);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [page, setPage] = useState(1);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<AdminStudentUserDetail | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/student-users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        users?: AdminStudentUserSummary[];
        stats?: AdminStudentUsersStats;
        total?: number;
        message?: string;
      };
      if (!res.ok || json.status !== 'success') {
        setErrorMsg(json.message || 'স্টুডেন্ট অ্যাকাউন্ট তালিকা লোড করা যায়নি।');
        return;
      }
      const list = Array.isArray(json.users) ? json.users : [];
      setUsers(list);
      setStats(json.stats || DEFAULT_STATS);
      onCountChange?.(typeof json.total === 'number' ? json.total : list.length);
    } catch {
      setErrorMsg('সার্ভারে সংযোগ করা যায়নি। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [token, onCountChange]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterMode === 'with_apps' && u.applicationsCount === 0) return false;
      if (filterMode === 'without_apps' && u.applicationsCount > 0) return false;
      if (filterMode === 'with_docs' && !u.hasNidDoc && !u.hasCertDoc && u.documentsCount === 0) {
        return false;
      }
      if (filterMode === 'job_ready' && !u.jobReady) return false;

      if (!q) return true;
      const hay = [
        u.nameBn,
        u.nameEn,
        u.mobile,
        u.email || '',
        u.nid,
        u.district,
        u.upazila,
        u.education,
        u.linkedRoll || '',
        ...u.submittedRefs,
        ...u.applications.map((a) => `${a.ref} ${a.courseName || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [users, search, filterMode]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selection = useBulkSelection(filteredUsers.map((u) => u.id));

  async function handleBulkDeleteUsers() {
    if (!canDelete || selection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: selection.selectedIds,
        labelBn: 'স্টুডেন্ট অ্যাকাউন্ট',
        getUrl: (id) => `/api/admin/student-users/${encodeURIComponent(id)}`,
        warningText: 'নির্বাচিত স্টুডেন্ট অ্যাকাউন্টগুলো স্থায়ীভাবে মুছে যাবে। সংযুক্ত ভর্তি আবেদনগুলো অক্ষত থাকবে।',
      });
      if (result.deletedCount > 0) {
        selection.clear();
        await loadUsers();
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  async function openDetail(userId: string) {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/admin/student-users/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        data?: AdminStudentUserDetail;
        message?: string;
      };
      if (!res.ok || json.status !== 'success' || !json.data) {
        await Swal.fire({
          icon: 'error',
          title: 'তথ্য লোড হয়নি',
          text: json.message || 'স্টুডেন্ট প্রোফাইল পাওয়া যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      setDetailData(json.data);
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সংযোগ ত্রুটি',
        text: 'সার্ভার থেকে তথ্য আনা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDeleteUser(u: {
    id: string;
    nameBn: string;
    mobile: string;
    applicationsCount: number;
  }) {
    if (!canDelete) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: 'আপনার রোলের জন্য স্টুডেন্ট অ্যাকাউন্ট মুছে ফেলার অনুমতি নেই।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    let deleteApplications = false;
    if (u.applicationsCount > 0) {
      const choice = await Swal.fire({
        icon: 'warning',
        title: `${u.nameBn} (${u.mobile})`,
        text: `এই অ্যাকাউন্টের সাথে ${u.applicationsCount}টি ভর্তি আবেদন যুক্ত আছে। আপনি কীভাবে মুছতে চান?`,
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: 'শুধু অ্যাকাউন্ট মুছুন',
        denyButtonText: `অ্যাকাউন্ট ও ${u.applicationsCount}টি আবেদনসহ মুছুন`,
        cancelButtonText: 'বাতিল',
        confirmButtonColor: '#d97706',
        denyButtonColor: '#b42318',
      });
      if (choice.isDismissed) return;
      deleteApplications = choice.isDenied;
    } else {
      const confirm = await Swal.fire({
        icon: 'warning',
        title: `${u.nameBn} (${u.mobile}) মুছবেন?`,
        text: 'স্টুডেন্ট অ্যাকাউন্টটি স্থায়ীভাবে মুছে যাবে।',
        showCancelButton: true,
        confirmButtonText: 'হ্যাঁ, মুছুন',
        cancelButtonText: 'বাতিল',
        confirmButtonColor: '#b42318',
      });
      if (!confirm.isConfirmed) return;
    }

    setDeletingId(u.id);
    try {
      const res = await fetch(
        `/api/admin/student-users/${encodeURIComponent(u.id)}${deleteApplications ? '?deleteApplications=true' : ''}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ deleteApplications }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        deletedAppsCount?: number;
        message?: string;
      };
      if (!res.ok || json.status !== 'success') {
        await Swal.fire({
          icon: 'error',
          title: 'মুছে ফেলা যায়নি',
          text: json.message || 'অ্যাকাউন্ট মুছে ফেলা সম্ভব হয়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }

      if (detailData?.profile.id === u.id) {
        setDetailData(null);
      }
      await loadUsers();
      if (deleteApplications && (json.deletedAppsCount || 0) > 0) {
        onRefreshDashboard();
      }
      await Swal.fire({
        icon: 'success',
        title: 'সফলভাবে মুছে ফেলা হয়েছে',
        text:
          deleteApplications && (json.deletedAppsCount || 0) > 0
            ? `অ্যাকাউন্ট ও ${json.deletedAppsCount}টি সংযুক্ত আবেদন মুছে ফেলা হয়েছে।`
            : 'স্টুডেন্ট অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলা হয়েছে।',
        confirmButtonColor: '#0c3b2e',
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সংযোগ ত্রুটি',
        text: 'সার্ভারে পৌঁছানো যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteLinkedApplication(ref: string, ownerUserId: string) {
    if (!canDelete) {
      await Swal.fire({
        icon: 'warning',
        title: 'অনুমতি সীমাবদ্ধ',
        text: 'আপনার রোলের জন্য আবেদন মুছে ফেলার অনুমতি নেই।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `আবেদন ${ref} মুছবেন?`,
      text: 'আবেদনটি স্থায়ীভাবে মুছে যাবে। স্টুডেন্ট অ্যাকাউন্টটি অক্ষত থাকবে।',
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
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'মুছে ফেলা যায়নি',
        text: json.message || 'আবেদনটি মুছে ফেলা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    await Promise.all([loadUsers(), openDetail(ownerUserId)]);
    onRefreshDashboard();
  }

  function handleExportCsv() {
    onDownloadCsv(
      `fenchuganjttc-student-accounts-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'নাম (বাংলা)',
        'নাম (ইংরেজি)',
        'মোবাইল',
        'ইমেইল',
        'NID',
        'জন্ম তারিখ',
        'পিতার নাম',
        'মাতার নাম',
        'জেলা',
        'উপজেলা',
        'শিক্ষাগত যোগ্যতা',
        'সংযুক্ত রোলসমূহ',
        'আবেদন সংখ্যা',
        'জব আবেদন',
        'পরিশোধিত (৳)',
        'ডকুমেন্ট',
        'জব-রেডি',
        'নিবন্ধনের তারিখ',
      ],
      filteredUsers.map((u) => [
        u.id,
        u.nameBn,
        u.nameEn,
        u.mobile,
        u.email || '',
        u.nid,
        u.dob,
        u.fatherNameBn,
        u.motherNameBn,
        u.district,
        u.upazila,
        u.education,
        u.applications.map((a) => a.ref).join(', ') || u.linkedRoll || '',
        u.applicationsCount,
        u.jobAppsCount,
        u.totalPaidAmount,
        u.hasNidDoc || u.hasCertDoc || u.documentsCount > 0 ? 'হ্যাঁ' : 'না',
        u.jobReady ? 'হ্যাঁ' : 'না',
        u.createdAt,
      ])
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-box py-4 px-4">
          <p className="text-xs font-bold text-[var(--muted)]">মোট স্টুডেন্ট অ্যাকাউন্ট</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {stats.totalAccounts}
          </p>
        </div>
        <div className="card-box py-4 px-4">
          <p className="text-xs font-bold text-[var(--muted)]">আবেদনের সাথে যুক্ত</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {stats.linkedWithApps}
          </p>
        </div>
        <div className="card-box py-4 px-4">
          <p className="text-xs font-bold text-[var(--muted)]">মোট সংযুক্ত আবেদন</p>
          <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
            {stats.totalLinkedApps}
          </p>
        </div>
        <div className="card-box py-4 px-4">
          <p className="text-xs font-bold text-[var(--muted)]">ডকুমেন্টসহ প্রোফাইল</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {stats.withDocuments}
          </p>
        </div>
      </div>

      {/* Main Directory Card */}
      <section className="card-box space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="card-heading">নিবন্ধিত স্টুডেন্ট অ্যাকাউন্ট ও ইউজার তালিকা</h2>
            <p className="card-sub mb-0">
              পোর্টালে নিবন্ধিত সকল শিক্ষার্থীর প্রোফাইল, সংযুক্ত আবেদন, ডকুমেন্ট ও পেমেন্টের তথ্য
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="ইউজার ফিল্টার"
              value={filterMode}
              onChange={(e) => {
                setFilterMode(e.target.value as FilterMode);
                setPage(1);
              }}
              className="border border-[var(--line)] rounded-xl bg-white px-3 py-2 text-xs font-bold text-[var(--ink)]"
            >
              <option value="all">সব অ্যাকাউন্ট ({users.length})</option>
              <option value="with_apps">আবেদনসহ</option>
              <option value="without_apps">আবেদনবিহীন</option>
              <option value="with_docs">ডকুমেন্টসহ</option>
              <option value="job_ready">জব-রেডি</option>
            </select>

            <div className="input-group-custom w-full sm:w-60">
              <span className="prefix-tag">
                <i className="bi bi-search" aria-hidden="true"></i>
              </span>
              <input
                type="text"
                className="input-clean py-2 text-sm"
                placeholder="নাম, মোবাইল, NID, রোল..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => void loadUsers()}
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[#f4f7f5] cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>
              <span>রিফ্রেশ</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredUsers.length === 0}
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <i className="bi bi-filetype-csv" aria-hidden="true"></i>
              <span>CSV</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[var(--bad-bg)] border border-[#f4c3bd] text-xs font-bold text-[var(--bad)]">
            {errorMsg}
          </div>
        )}

        {canDelete && filteredUsers.length > 0 && (
          <BulkSelectBar
            totalCount={filteredUsers.length}
            selectedCount={selection.selectedCount}
            allSelected={selection.allSelected}
            onToggleAll={selection.toggleAll}
            onClear={selection.clear}
            onDeleteSelected={() => void handleBulkDeleteUsers()}
            deleting={bulkDeleting}
            labelBn="অ্যাকাউন্ট"
          />
        )}

        {loading ? (
          <div className="py-12 text-center text-sm font-semibold text-[var(--muted)]">
            স্টুডেন্ট অ্যাকাউন্ট তালিকা লোড হচ্ছে...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-[var(--line)] rounded-xl">
            <i className="bi bi-person-x text-3xl text-[var(--muted)]" aria-hidden="true"></i>
            <p className="text-sm font-bold text-[var(--ink)]">কোনো স্টুডেন্ট অ্যাকাউন্ট পাওয়া যায়নি</p>
            <p className="text-xs text-[var(--muted)]">
              {search || filterMode !== 'all'
                ? 'ফিল্টার বা সার্চ কিওয়ার্ড পরিবর্তন করে দেখুন।'
                : 'শিক্ষার্থীরা প্রোফাইল তৈরি করলে এখানে তাদের তথ্য দেখা যাবে।'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                  {canDelete && (
                    <th className="py-2.5 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব অ্যাকাউন্ট নির্বাচন"
                        checked={selection.allSelected}
                        onChange={selection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-2.5 pr-3">শিক্ষার্থী</th>
                  <th className="py-2.5 px-3">যোগাযোগ ও NID</th>
                  <th className="py-2.5 px-3">ঠিকানা ও শিক্ষা</th>
                  <th className="py-2.5 px-3">আবেদন ও পেমেন্ট</th>
                  <th className="py-2.5 px-3">ডকুমেন্ট ও তারিখ</th>
                  <th className="py-2.5 pl-3 text-right">ব্যবস্থাপনা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {pagedUsers.map((u) => {
                  const initials = (u.nameEn || u.nameBn || 'S').trim().slice(0, 1).toUpperCase();
                  return (
                    <tr
                      key={u.id}
                      className={selection.selectedSet.has(u.id) ? 'bg-[#fff5f4]' : 'hover:bg-[#fafbf9]'}
                    >
                      {canDelete && (
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`${u.nameBn} নির্বাচন`}
                            checked={selection.selectedSet.has(u.id)}
                            onChange={() => selection.toggleOne(u.id)}
                            className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          {u.photoData ? (
                            <img
                              src={u.photoData}
                              alt={u.nameBn}
                              className="w-9 h-9 rounded-full object-cover border border-[var(--line)] shrink-0"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-full bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] flex items-center justify-center font-extrabold text-sm shrink-0">
                              {initials}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--ink)] truncate">{u.nameBn}</p>
                            <p className="text-xs text-[var(--muted)] truncate">
                              {u.nameEn || '—'}
                              {u.jobReady && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--ok-bg)] text-[var(--ok)] text-[10px] font-bold">
                                  জব-রেডি
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        <p className="font-bold text-[var(--ink)]">{u.mobile}</p>
                        <p className="text-[var(--muted)] truncate max-w-[180px]">
                          {u.email || 'ইমেইল নেই'}
                        </p>
                        <p className="text-[var(--muted)]">NID: {u.nid || '—'}</p>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <p className="font-semibold text-[var(--ink)]">
                          {[u.upazila, u.district].filter(Boolean).join(', ') || '—'}
                        </p>
                        <p className="text-[var(--muted)]">{u.education || '—'}</p>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold tabular-nums ${
                              u.applicationsCount > 0
                                ? 'bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2]'
                                : 'bg-[#f1f3f0] text-[var(--muted)]'
                            }`}
                          >
                            {u.applicationsCount}টি ভর্তি আবেদন
                          </span>
                          {u.jobAppsCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-[#eff6ff] text-[#1d4ed8] font-bold tabular-nums">
                              {u.jobAppsCount}টি জব
                            </span>
                          )}
                        </div>
                        {u.applications.length > 0 && (
                          <p className="text-[11px] text-[var(--muted)] mt-1 tabular-nums truncate max-w-[200px]">
                            রোল: {u.applications.map((a) => a.ref).join(', ')}
                          </p>
                        )}
                        {u.totalPaidAmount > 0 && (
                          <p className="text-[11px] font-bold text-[var(--ok)] tabular-nums">
                            পরিশোধিত: ৳{u.totalPaidAmount}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <p className="font-semibold text-[var(--ink)]">
                          {[
                            u.hasNidDoc ? 'NID' : '',
                            u.hasCertDoc ? 'সনদ' : '',
                            u.documentsCount > 0 ? `+${u.documentsCount} ফাইল` : '',
                          ]
                            .filter(Boolean)
                            .join(', ') || 'ডকুমেন্ট নেই'}
                        </p>
                        <p className="text-[11px] text-[var(--muted)] tabular-nums">
                          {u.createdAt || '—'}
                        </p>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={detailLoading}
                          onClick={() => void openDetail(u.id)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] text-xs font-bold cursor-pointer"
                        >
                          বিস্তারিত
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === u.id}
                            onClick={() => void handleDeleteUser(u)}
                            title="অ্যাকাউন্ট মুছুন"
                            aria-label={`${u.nameBn} অ্যাকাউন্ট মুছুন`}
                            className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer hover:bg-[#fee2e2] disabled:opacity-50"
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
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)] text-xs">
            <span className="text-[var(--muted)] font-semibold tabular-nums">
              দেখানো হচ্ছে {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredUsers.length)} (মোট {filteredUsers.length} জন)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold disabled:opacity-40 cursor-pointer"
              >
                আগের পৃষ্ঠা
              </button>
              <span className="px-2.5 py-1.5 font-extrabold text-[var(--green-900)] tabular-nums">
                পৃষ্ঠা {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold disabled:opacity-40 cursor-pointer"
              >
                পরের পৃষ্ঠা
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Student Account Detail Modal */}
      {detailData && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                {detailData.profile.photoData ? (
                  <img
                    src={detailData.profile.photoData}
                    alt={detailData.profile.nameBn}
                    className="w-16 h-16 rounded-xl object-cover border border-[var(--line)] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] flex items-center justify-center text-2xl font-extrabold shrink-0">
                    {(detailData.profile.nameEn || detailData.profile.nameBn || 'S')
                      .trim()
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-lg font-extrabold text-[var(--ink)] truncate">
                    {detailData.profile.nameBn}
                  </h3>
                  <p className="text-xs font-semibold text-[var(--muted)] truncate">
                    {detailData.profile.nameEn || '—'} · আইডি: {detailData.profile.id}
                  </p>
                  <p className="text-xs font-bold text-[var(--green-900)] tabular-nums mt-0.5">
                    মোবাইল: {detailData.profile.mobile}
                    {detailData.profile.email ? ` · ${detailData.profile.email}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                aria-label="বন্ধ করুন"
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] cursor-pointer flex items-center justify-center shrink-0"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            {/* Personal Info Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs bg-[#f7f9f7] border border-[var(--line)] rounded-xl p-4">
              <div>
                <span className="text-[var(--muted)] block">পিতার নাম</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.fatherNameBn || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">মাতার নাম</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.motherNameBn || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">অভিভাবকের মোবাইল</span>
                <strong className="text-[var(--ink)] tabular-nums">
                  {detailData.profile.guardianMobile || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">NID নম্বর</span>
                <strong className="text-[var(--ink)] tabular-nums">
                  {detailData.profile.nid || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">জন্ম তারিখ</span>
                <strong className="text-[var(--ink)] tabular-nums">
                  {detailData.profile.dob || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">ধর্ম ও লিঙ্গ</span>
                <strong className="text-[var(--ink)]">
                  {[detailData.profile.religion, detailData.profile.gender]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">শিক্ষাগত যোগ্যতা</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.education || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">প্রতিষ্ঠান</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.institution || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">পেশা</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.profession || '—'}
                </strong>
              </div>
              <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[var(--line)]">
                <span className="text-[var(--muted)] block">বর্তমান ঠিকানা</span>
                <strong className="text-[var(--ink)]">
                  {[
                    detailData.profile.area,
                    detailData.profile.postOffice,
                    detailData.profile.upazila,
                    detailData.profile.district,
                    detailData.profile.division,
                  ]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">নিবন্ধন</span>
                <strong className="text-[var(--ink)] tabular-nums">
                  {detailData.profile.createdAt || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">সর্বশেষ আপডেট</span>
                <strong className="text-[var(--ink)] tabular-nums">
                  {detailData.profile.updatedAt || '—'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--muted)] block">পাসপোর্ট / ড্রাইভিং লাইসেন্স</span>
                <strong className="text-[var(--ink)]">
                  {detailData.profile.passportNo || detailData.profile.hasPassport || '—'} /{' '}
                  {detailData.profile.brtaLicense || '—'}
                </strong>
              </div>
            </div>

            {/* Uploaded Documents */}
            {(detailData.profile.nidDocData ||
              detailData.profile.certDocData ||
              (detailData.profile.documents && detailData.profile.documents.length > 0)) && (
              <div className="space-y-2">
                <h4 className="text-sm font-extrabold text-[var(--ink)]">সংরক্ষিত ডকুমেন্টসমূহ</h4>
                <div className="flex flex-wrap gap-2">
                  {detailData.profile.nidDocData && (
                    <button
                      type="button"
                      onClick={() =>
                        safeDownloadDataUrl(
                          detailData.profile.nidDocData,
                          detailData.profile.nidDocName || `${detailData.profile.mobile}_NID`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <i className="bi bi-download" aria-hidden="true"></i>
                      NID ({detailData.profile.nidDocName || 'NID'})
                    </button>
                  )}
                  {detailData.profile.certDocData && (
                    <button
                      type="button"
                      onClick={() =>
                        safeDownloadDataUrl(
                          detailData.profile.certDocData,
                          detailData.profile.certDocName || `${detailData.profile.mobile}_Certificate`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <i className="bi bi-download" aria-hidden="true"></i>
                      সনদ ({detailData.profile.certDocName || 'Certificate'})
                    </button>
                  )}
                  {detailData.profile.documents?.map((docItem) => (
                    <button
                      key={docItem.id}
                      type="button"
                      onClick={() => safeDownloadDataUrl(docItem.dataUrl, docItem.fileName)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <i className="bi bi-paperclip" aria-hidden="true"></i>
                      {docItem.label || docItem.fileName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Linked Admission Applications */}
            <div className="space-y-2">
              <h4 className="text-sm font-extrabold text-[var(--ink)]">
                সংযুক্ত ভর্তি আবেদনসমূহ ({detailData.applications.length}টি)
              </h4>
              {detailData.applications.length === 0 ? (
                <p className="text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-xl p-4 text-center">
                  এই অ্যাকাউন্টের সাথে কোনো ভর্তি আবেদন যুক্ত নেই।
                </p>
              ) : (
                <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f7f9f7] border-b border-[var(--line)] text-[var(--muted)]">
                        <th className="py-2 px-3">রোল</th>
                        <th className="py-2 px-3">কোর্স ও ব্যাচ</th>
                        <th className="py-2 px-3">স্ট্যাটাস</th>
                        <th className="py-2 px-3">পেমেন্ট</th>
                        <th className="py-2 px-3 text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef1ec]">
                      {detailData.applications.map((app) => (
                        <tr key={app.ref}>
                          <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)] tabular-nums">
                            {app.ref}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-[var(--ink)]">{app.courseName || '—'}</p>
                            <p className="text-[var(--muted)]">{app.batch || app.shift}</p>
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {app.appStatus} ({app.traineeStatus})
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">
                            {app.paymentStatus === 'পরিশোধিত' ? (
                              <span className="text-[var(--ok)] font-bold">
                                পরিশোধিত (৳{app.paymentAmount || 500})
                              </span>
                            ) : (
                              <span className="text-[var(--muted)]">অপরিশোধিত</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailData(null);
                                onNavigate(`/download?ref=${encodeURIComponent(app.ref)}&doc=app`);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white font-bold cursor-pointer"
                            >
                              PDF
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeleteLinkedApplication(
                                    app.ref,
                                    detailData.profile.id
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] font-bold cursor-pointer"
                              >
                                আবেদন মুছুন
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Linked Job Applications */}
            {detailData.jobApplications.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-extrabold text-[var(--ink)]">
                  জব আবেদনসমূহ ({detailData.jobApplications.length}টি)
                </h4>
                <div className="grid sm:grid-cols-2 gap-2 text-xs">
                  {detailData.jobApplications.map((ja) => (
                    <div
                      key={ja.id}
                      className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]"
                    >
                      <p className="font-bold text-[var(--ink)]">{ja.jobTitle}</p>
                      <p className="text-[var(--muted)]">
                        {ja.company} · {ja.trade}
                      </p>
                      <p className="text-[11px] font-bold text-[var(--green-900)] mt-1">
                        {ja.status} · {ja.appliedAt}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--line)]">
              {canDelete ? (
                <button
                  type="button"
                  disabled={deletingId === detailData.profile.id}
                  onClick={() =>
                    void handleDeleteUser({
                      id: detailData.profile.id,
                      nameBn: detailData.profile.nameBn,
                      mobile: detailData.profile.mobile,
                      applicationsCount: detailData.applications.length,
                    })
                  }
                  className="px-4 py-2 rounded-xl border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <i className="bi bi-trash3" aria-hidden="true"></i>
                  <span>অ্যাকাউন্ট মুছুন</span>
                </button>
              ) : (
                <span className="text-xs text-[var(--muted)] font-semibold">
                  মুছে ফেলার অনুমতি সীমাবদ্ধ
                </span>
              )}
              <button
                type="button"
                onClick={() => setDetailData(null)}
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
