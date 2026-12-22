import { useCallback, useEffect, useMemo, useState } from 'react';
import { sanitizeDigitsInput } from '../../utils/bengaliText';
import Swal from 'sweetalert2';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import {
  ADMIN_ACTION_LIST,
  ADMIN_SECTION_LIST,
  ALL_ACTION_IDS,
  ALL_ADMIN_ROLES,
  ALL_SECTION_IDS,
  ROLE_METADATA,
  cloneDefaultRolePermissions,
  type AdminActionPermission,
  type AdminSectionId,
  type RolePermissionsMatrix,
} from '../../data/rbac';
import type {
  ActivityLogRecord,
  AdminRoleType,
  CourseItem,
  FacultyMember,
  SecuritySettingsState,
  StaffAccountSummary,
} from '../../types';

interface AdminSystemToolsSectionProps {
  token: string;
  currentRole: AdminRoleType;
  courses?: CourseItem[];
  faculty?: FacultyMember[];
  onRefreshDashboard: () => void;
  onPermissionsUpdated?: (matrix: RolePermissionsMatrix) => void;
}

const SECTION_GROUPS = Array.from(new Set(ADMIN_SECTION_LIST.map((s) => s.group)));
const EDITABLE_ROLES: AdminRoleType[] = ['accountant', 'trainer', 'operator'];

export function AdminSystemToolsSection({
  token,
  currentRole,
  courses = [],
  faculty = [],
  onRefreshDashboard,
  onPermissionsUpdated,
}: AdminSystemToolsSectionProps) {
  const isSuperAdmin = currentRole === 'super_admin';
  const [tab, setTab] = useState<'rbac' | 'import' | 'backup' | 'logs' | 'security'>(
    isSuperAdmin ? 'rbac' : 'import'
  );
  const [csvText, setCsvText] = useState(
    'nameBn,mobile,gender,district,courseId,batch\nমোঃ আরিফ হোসেন,01712345678,পুরুষ,সিলেট,driving-auto,ব্যাচ-০১'
  );
  const [importing, setImporting] = useState(false);

  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [accounts, setAccounts] = useState<StaffAccountSummary[]>([]);
  const [matrix, setMatrix] = useState<RolePermissionsMatrix>(() => cloneDefaultRolePermissions());
  const [savedMatrixJson, setSavedMatrixJson] = useState<string>(() =>
    JSON.stringify(cloneDefaultRolePermissions())
  );
  const [savingMatrix, setSavingMatrix] = useState(false);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [security, setSecurity] = useState<SecuritySettingsState>({
    twoFactorEnabled: false,
    twoFactorPinSet: false,
    sessionTimeoutHours: 24,
  });

  // RBAC create account form
  const [uName, setUName] = useState('');
  const [uDisplay, setUDisplay] = useState('');
  const [uRole, setURole] = useState<AdminRoleType>('operator');
  const [uPass, setUPass] = useState('');
  const [uFacultyId, setUFacultyId] = useState('');
  const [uCourseIds, setUCourseIds] = useState<string[]>([]);

  // Account course/faculty scope edit modal
  const [scopeAccount, setScopeAccount] = useState<StaffAccountSummary | null>(null);
  const [scopeFacultyId, setScopeFacultyId] = useState('');
  const [scopeCourseIds, setScopeCourseIds] = useState<string[]>([]);

  // 2FA & password change forms
  const [newPin, setNewPin] = useState('');
  const [logModuleFilter, setLogModuleFilter] = useState('সব');
  const [currPass, setCurrPass] = useState('');
  const [nextAdminPass, setNextAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Fresh reset & demo data wipe state
  const [dataStores, setDataStores] = useState<
    Array<{ key: string; labelBn: string; group: 'records' | 'catalog' | 'logs'; count: number }>
  >([]);
  const [freshResetActive, setFreshResetActive] = useState(false);
  const [loadingDataCounts, setLoadingDataCounts] = useState(false);
  const [wipingKey, setWipingKey] = useState<string | null>(null);
  const [selectedWipeKeys, setSelectedWipeKeys] = useState<string[]>([]);
  const [bulkDeletingAccounts, setBulkDeletingAccounts] = useState(false);

  const visibleAccountIds = useMemo(() => accounts.map((a) => a.id), [accounts]);
  const accountSelection = useBulkSelection(visibleAccountIds);

  const isMatrixDirty = JSON.stringify(matrix) !== savedMatrixJson;

  const loadAll = useCallback(async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      fetch('/api/admin/activity-logs', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
      fetch('/api/admin/staff-accounts', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
      fetch('/api/admin/security-settings', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
      fetch('/api/admin/role-permissions', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
    ]);
    setLogs((r1 as { logs?: ActivityLogRecord[] }).logs || []);
    setAccounts((r2 as { accounts?: StaffAccountSummary[] }).accounts || []);
    if ((r3 as { security?: SecuritySettingsState }).security) {
      setSecurity((r3 as { security: SecuritySettingsState }).security);
    }
    const permData = r4 as { permissions?: Partial<RolePermissionsMatrix> };
    if (permData.permissions && isSuperAdmin) {
      const merged: RolePermissionsMatrix = {
        ...cloneDefaultRolePermissions(),
        ...(permData.permissions as RolePermissionsMatrix),
      };
      setMatrix(merged);
      setSavedMatrixJson(JSON.stringify(merged));
    }
    if (isSuperAdmin) {
      setLoadingDataCounts(true);
      try {
        const dcRes = await fetch('/api/admin/data-counts', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (dcRes.ok) {
          const dc = (await dcRes.json()) as {
            freshResetActive?: boolean;
            stores?: Array<{ key: string; labelBn: string; group: 'records' | 'catalog' | 'logs'; count: number }>;
          };
          setFreshResetActive(Boolean(dc.freshResetActive));
          setDataStores(Array.isArray(dc.stores) ? dc.stores : []);
        }
      } catch {
        // ignore transient errors
      } finally {
        setLoadingDataCounts(false);
      }
    }
  }, [token, isSuperAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function toggleSection(role: AdminRoleType, sectionId: AdminSectionId) {
    if (role === 'super_admin' || !isSuperAdmin) return;
    setMatrix((prev) => {
      const current = prev[role].sections;
      const next = current.includes(sectionId)
        ? current.filter((s) => s !== sectionId)
        : [...current, sectionId];
      return {
        ...prev,
        [role]: { ...prev[role], sections: next },
      };
    });
  }

  function toggleAction(role: AdminRoleType, actionId: AdminActionPermission) {
    if (role === 'super_admin' || !isSuperAdmin) return;
    setMatrix((prev) => {
      const current = prev[role].actions;
      const next = current.includes(actionId)
        ? current.filter((a) => a !== actionId)
        : [...current, actionId];
      return {
        ...prev,
        [role]: { ...prev[role], actions: next },
      };
    });
  }

  function setAllSectionsForRole(role: AdminRoleType, enableAll: boolean) {
    if (role === 'super_admin' || !isSuperAdmin) return;
    setMatrix((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        sections: enableAll ? ALL_SECTION_IDS.filter((id) => id !== 'system_tools') : ['overview'],
      },
    }));
  }

  async function handleSaveMatrix() {
    if (!isSuperAdmin) return;
    setSavingMatrix(true);
    try {
      const res = await fetch('/api/admin/role-permissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ permissions: matrix }),
      });
      const json = (await res.json()) as {
        status?: string;
        permissions?: RolePermissionsMatrix;
        message?: string;
      };
      if (res.ok && json.permissions) {
        setMatrix(json.permissions);
        setSavedMatrixJson(JSON.stringify(json.permissions));
        onPermissionsUpdated?.(json.permissions);
        void Swal.fire({
          icon: 'success',
          title: 'রোল পারমিশন সংরক্ষিত হয়েছে',
          text: 'নতুন অ্যাক্সেস সীমাবদ্ধতা এখন সকল স্টাফ অ্যাকাউন্টে কার্যকর হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
        void loadAll();
      } else {
        void Swal.fire({
          icon: 'error',
          title: 'ব্যর্থ',
          text: json.message || 'পারমিশন সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingMatrix(false);
    }
  }

  async function handleResetMatrix() {
    if (!isSuperAdmin) return;
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ডিফল্ট পারমিশনে ফিরিয়ে আনবেন?',
      text: 'হিসাবরক্ষক, প্রশিক্ষক ও অপারেটর রোলের সীমাবদ্ধতা ডিফল্ট সেটিংসে রিসেট হবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, রিসেট করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#0c3b2e',
    });
    if (!confirm.isConfirmed) return;
    setSavingMatrix(true);
    try {
      const res = await fetch('/api/admin/role-permissions/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { permissions?: RolePermissionsMatrix; message?: string };
      if (res.ok && json.permissions) {
        setMatrix(json.permissions);
        setSavedMatrixJson(JSON.stringify(json.permissions));
        onPermissionsUpdated?.(json.permissions);
        void Swal.fire({
          icon: 'success',
          title: 'ডিফল্ট পারমিশন পুনরুদ্ধার হয়েছে',
          timer: 1400,
          showConfirmButton: false,
        });
        void loadAll();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'রিসেট করা যায়নি।' });
      }
    } finally {
      setSavingMatrix(false);
    }
  }

  async function handleBulkImport() {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      void Swal.fire({ icon: 'warning', title: 'CSV ডেটা কমপক্ষে ২ লাইনের হতে হবে' });
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] || '';
      });
      return obj;
    });
    setImporting(true);
    try {
      const res = await fetch('/api/admin/students/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rows }),
      });
      const json = (await res.json()) as {
        status: string;
        importedCount?: number;
        skippedCount?: number;
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        void Swal.fire({
          icon: 'success',
          title: 'ইমপোর্ট সম্পন্ন হয়েছে',
          text: `${json.importedCount} জন শিক্ষার্থী যুক্ত হয়েছে (${json.skippedCount || 0}টি বাদ)।`,
        });
        onRefreshDashboard();
        void loadAll();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'ইমপোর্ট করা যায়নি।' });
      }
    } finally {
      setImporting(false);
    }
  }

  async function handleBackupDownload() {
    const res = await fetch('/api/admin/backup', { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      void Swal.fire({ icon: 'error', title: 'অনুমতি নেই', text: err.message || 'ব্যাকআপ ডাউনলোড করা যায়নি।' });
      return;
    }
    const json = (await res.json()) as { snapshot?: unknown };
    if (!json.snapshot) return;
    const blob = new Blob([JSON.stringify(json.snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fenchuganj_ttc_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    void loadAll();
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: unknown };
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ data: parsed.data || parsed }),
      });
      const json = (await res.json()) as { status: string; restoredKeys?: number; message?: string };
      if (res.ok && json.status === 'success') {
        void Swal.fire({
          icon: 'success',
          title: 'রিস্টোর সফল হয়েছে',
          text: `${json.restoredKeys}টি সংগ্রহ পুনরুদ্ধার হয়েছে।`,
        });
        onRefreshDashboard();
        void loadAll();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'রিস্টোর করা যায়নি।' });
      }
    } catch {
      void Swal.fire({ icon: 'error', title: 'ভুল JSON ফাইল' });
    }
  }

  async function handleClearSingleStore(store: { key: string; labelBn: string; count: number }) {
    if (!isSuperAdmin) return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `"${store.labelBn}" এর সকল ডেটা মুছবেন?`,
      text: `মোট ${store.count}টি রেকর্ড স্থায়ীভাবে মুছে যাবে। রিস্টার্ট করলেও ডেমো ডেটা আর ফিরে আসবে না।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, সব মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    setWipingKey(store.key);
    try {
      const res = await fetch('/api/admin/clear-collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ key: store.key }),
      });
      const json = (await res.json()) as { status?: string; message?: string };
      if (res.ok && json.status === 'success') {
        void Swal.fire({
          icon: 'success',
          title: 'মুছে ফেলা হয়েছে',
          text: json.message || 'সংগ্রহটি খালি করা হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
        onRefreshDashboard();
        void loadAll();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'মুছে ফেলা যায়নি।' });
      }
    } finally {
      setWipingKey(null);
    }
  }

  async function handleFreshReset(mode: 'demo_records' | 'all' | 'custom') {
    if (!isSuperAdmin) return;
    if (mode === 'custom' && selectedWipeKeys.length === 0) {
      void Swal.fire({
        icon: 'info',
        title: 'সংগ্রহ নির্বাচন করুন',
        text: 'মুছে ফেলার জন্য অন্তত একটি সংগ্রহের পাশে টিক চিহ্ন দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    const title =
      mode === 'all'
        ? 'সম্পূর্ণ সিস্টেম ফ্রেশ রিসেট করবেন?'
        : mode === 'custom'
          ? `নির্বাচিত ${selectedWipeKeys.length}টি সংগ্রহ মুছে ফেলবেন?`
          : 'সকল ডেমো রেকর্ড ও লগ মুছে ফেলবেন?';
    const text =
      mode === 'all'
        ? 'কোর্স, ব্যাচ, আবেদন, পেমেন্ট, ফলাফল, জব, নোটিশসহ সব ডেটা স্থায়ীভাবে খালি হবে। অ্যাডমিন অ্যাকাউন্ট ও সেটিংস অক্ষত থাকবে।'
        : 'নির্বাচিত ডেটা স্থায়ীভাবে মুছে যাবে। প্রয়োজনে আগে JSON ব্যাকআপ ডাউনলোড করে নিন।';

    const confirm = await Swal.fire({
      icon: 'warning',
      title,
      text,
      showCancelButton: true,
      confirmButtonText: mode === 'all' ? 'হ্যাঁ, সম্পূর্ণ ফ্রেশ করুন' : 'হ্যাঁ, মুছে ফেলুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;

    setWipingKey(mode);
    try {
      const res = await fetch('/api/admin/fresh-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(mode === 'custom' ? { mode, keys: selectedWipeKeys } : { mode }),
      });
      const json = (await res.json()) as { status?: string; message?: string };
      if (res.ok && json.status === 'success') {
        setSelectedWipeKeys([]);
        void Swal.fire({
          icon: 'success',
          title: 'ফ্রেশ রিসেট সম্পন্ন হয়েছে',
          text: json.message || 'সকল নির্বাচিত ডেটা মুছে ফেলা হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
        onRefreshDashboard();
        void loadAll();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'রিসেট করা যায়নি।' });
      }
    } finally {
      setWipingKey(null);
    }
  }

  async function handleClearAuditLogs() {
    if (!isSuperAdmin) return;
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'সকল অডিট লগ মুছবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#be123c',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch('/api/admin/activity-logs', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      void Swal.fire({ icon: 'success', title: 'সকল অডিট লগ মুছে ফেলা হয়েছে', timer: 1300, showConfirmButton: false });
      void loadAll();
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/staff-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        username: uName,
        displayName: uDisplay,
        role: uRole,
        password: uPass,
        facultyId: uFacultyId || undefined,
        assignedCourseIds: uRole === 'trainer' ? uCourseIds : undefined,
      }),
    });
    const json = (await res.json()) as { accounts?: StaffAccountSummary[]; message?: string };
    if (res.ok && json.accounts) {
      setAccounts(json.accounts);
      setUName('');
      setUDisplay('');
      setUPass('');
      setUFacultyId('');
      setUCourseIds([]);
      void Swal.fire({
        icon: 'success',
        title: 'স্টাফ অ্যাকাউন্ট তৈরি হয়েছে',
        timer: 1300,
        showConfirmButton: false,
      });
      void loadAll();
      onRefreshDashboard();
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'তৈরি করা যায়নি।' });
    }
  }

  async function handleUpdateAccount(
    account: StaffAccountSummary,
    patch: {
      role?: AdminRoleType;
      active?: boolean;
      newPassword?: string;
      facultyId?: string;
      assignedCourseIds?: string[];
    }
  ) {
    setBusyAccountId(account.id);
    try {
      const res = await fetch(`/api/admin/staff-accounts/${encodeURIComponent(account.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { accounts?: StaffAccountSummary[]; message?: string };
      if (res.ok && json.accounts) {
        setAccounts(json.accounts);
        void loadAll();
        onRefreshDashboard();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'আপডেট করা যায়নি।' });
      }
    } finally {
      setBusyAccountId(null);
    }
  }

  function openScopeModal(account: StaffAccountSummary) {
    setScopeAccount(account);
    setScopeFacultyId(account.facultyId || '');
    setScopeCourseIds(account.assignedCourseIds || []);
  }

  async function handleSaveScopeModal(e: React.FormEvent) {
    e.preventDefault();
    if (!scopeAccount) return;
    await handleUpdateAccount(scopeAccount, {
      facultyId: scopeFacultyId,
      assignedCourseIds: scopeCourseIds,
    });
    setScopeAccount(null);
    void Swal.fire({
      icon: 'success',
      title: 'কোর্স ও প্রশিক্ষক লিংক আপডেট হয়েছে',
      timer: 1300,
      showConfirmButton: false,
    });
  }

  async function handleResetStaffPassword(account: StaffAccountSummary) {
    const { value: nextPass } = await Swal.fire({
      title: `${account.displayName} এর পাসওয়ার্ড পরিবর্তন`,
      input: 'password',
      inputPlaceholder: 'নতুন পাসওয়ার্ড (ন্যূনতম ৬ অক্ষর)',
      inputAttributes: { minlength: '6' },
      showCancelButton: true,
      confirmButtonColor: '#0c3b2e',
      confirmButtonText: 'পরিবর্তন করুন',
      cancelButtonText: 'বাতিল',
    });
    if (!nextPass) return;
    if (String(nextPass).trim().length < 6) {
      void Swal.fire({ icon: 'warning', title: 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন' });
      return;
    }
    await handleUpdateAccount(account, { newPassword: String(nextPass).trim() });
    void Swal.fire({ icon: 'success', title: 'পাসওয়ার্ড আপডেট হয়েছে', timer: 1200, showConfirmButton: false });
  }

  async function handleDeleteAccount(account: StaffAccountSummary) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${account.username} অ্যাকাউন্ট মুছে ফেলবেন?`,
      text: 'ব্যবহারকারী আর এই অ্যাকাউন্ট দিয়ে লগইন করতে পারবেন না।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/staff-accounts/${encodeURIComponent(account.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { accounts?: StaffAccountSummary[]; message?: string };
    if (res.ok && json.accounts) {
      setAccounts(json.accounts);
      void loadAll();
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'মুছে ফেলা যায়নি।' });
    }
  }

  async function handleBulkDeleteAccounts() {
    if (!isSuperAdmin || accountSelection.selectedCount === 0) return;
    setBulkDeletingAccounts(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: accountSelection.selectedIds,
        labelBn: 'স্টাফ অ্যাকাউন্ট',
        getUrl: (id) => `/api/admin/staff-accounts/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        accountSelection.clear();
        await loadAll();
        onRefreshDashboard();
      }
    } finally {
      setBulkDeletingAccounts(false);
    }
  }

  async function handleSaveSecurity(enable: boolean) {
    const res = await fetch('/api/admin/security-settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ twoFactorEnabled: enable, newPin: newPin.trim() || undefined }),
    });
    const json = (await res.json()) as { security?: SecuritySettingsState; message?: string };
    if (res.ok && json.security) {
      setSecurity(json.security);
      setNewPin('');
      void Swal.fire({
        icon: 'success',
        title: 'নিরাপত্তা সেটিংস সংরক্ষিত হয়েছে',
        timer: 1200,
        showConfirmButton: false,
      });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'আপডেট করা যায়নি।' });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl w-fit">
        {(
          [
            { id: 'rbac', label: `রোল ও অ্যাক্সেস কন্ট্রোল (${accounts.length})` },
            { id: 'import', label: 'বাল্ক ইমপোর্ট (CSV)' },
            { id: 'backup', label: 'ব্যাকআপ ও রিস্টোর' },
            { id: 'logs', label: `অ্যাক্টিভিটি লগ (${logs.length})` },
            { id: 'security', label: '২FA নিরাপত্তা' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors ${
              tab === t.id ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)] hover:bg-white/60'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ---------------- RBAC: STAFF ACCOUNTS + ROLE LIMITATIONS MATRIX ---------------- */}
      {tab === 'rbac' && (
        <div className="space-y-5">
          {!isSuperAdmin && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
              রোল পারমিশন এবং স্টাফ অ্যাকাউন্ট পরিবর্তন শুধুমাত্র প্রধান অ্যাডমিনের (Super Admin) জন্য সংরক্ষিত।
            </div>
          )}

          {/* Role overview cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ALL_ADMIN_ROLES.map((roleId) => {
              const meta = ROLE_METADATA[roleId];
              const cfg = matrix[roleId];
              const userCount =
                roleId === 'super_admin'
                  ? accounts.filter((a) => a.role === 'super_admin').length + 1
                  : accounts.filter((a) => a.role === roleId).length;
              return (
                <div
                  key={roleId}
                  className="bg-white border border-[var(--line)] rounded-xl p-4 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badgeClass}`}>
                        {meta.labelBn}
                      </span>
                      <span className="text-[11px] font-bold text-[var(--muted)] tabular-nums">
                        {userCount} জন
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] leading-snug">{meta.description}</p>
                  </div>
                  <div className="pt-2 border-t border-[#eef1ec] flex items-center justify-between text-[11px] font-bold text-[var(--green-900)] tabular-nums">
                    <span>
                      মডিউল: {cfg.sections.length}/{ALL_SECTION_IDS.length}
                    </span>
                    <span>
                      অ্যাকশন: {cfg.actions.length}/{ALL_ACTION_IDS.length}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Role Permissions Matrix */}
          {isSuperAdmin && (
            <div className="card-box space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                    User Role অনুযায়ী এক্সেস ও সীমাবদ্ধতা কন্ট্রোল (Permissions Matrix)
                  </h3>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    কোন রোল কোন মডিউল দেখতে পারবে এবং কী কী কাজ করতে পারবে তা এখান থেকে সরাসরি নির্ধারণ করুন। পরিবর্তন সংরক্ষণ করলে সাথে সাথে কার্যকর হবে।
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isMatrixDirty && (
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                      অসংরক্ষিত পরিবর্তন রয়েছে
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingMatrix}
                    onClick={() => void handleResetMatrix()}
                    className="px-3.5 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[#f4f6f3] cursor-pointer"
                  >
                    ডিফল্ট রিসেট
                  </button>
                  <button
                    type="button"
                    disabled={savingMatrix || !isMatrixDirty}
                    onClick={() => void handleSaveMatrix()}
                    className="btn-submit-main w-auto px-5 py-2 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-check2-circle mr-1.5" aria-hidden="true"></i>
                    {savingMatrix ? 'সংরক্ষণ হচ্ছে...' : 'পারমিশন সংরক্ষণ করুন'}
                  </button>
                </div>
              </div>

              {/* Section / Module Access Table */}
              <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                  <thead className="bg-[#f4f7f5] text-[var(--green-900)]">
                    <tr>
                      <th className="py-2.5 px-3 font-extrabold">মডিউল / সেকশন (Sidebar Access)</th>
                      <th className="py-2.5 px-2 text-center font-extrabold w-28">প্রধান অ্যাডমিন</th>
                      {EDITABLE_ROLES.map((roleId) => (
                        <th key={roleId} className="py-2.5 px-2 text-center font-extrabold w-32">
                          <div>{ROLE_METADATA[roleId].labelBn}</div>
                          <div className="mt-1 flex justify-center gap-1 font-semibold text-[10px]">
                            <button
                              type="button"
                              onClick={() => setAllSectionsForRole(roleId, true)}
                              className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-pointer"
                            >
                              সব
                            </button>
                            <button
                              type="button"
                              onClick={() => setAllSectionsForRole(roleId, false)}
                              className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200 cursor-pointer"
                            >
                              ন্যূনতম
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ec]">
                    {SECTION_GROUPS.map((groupName) => (
                      <GroupRows
                        key={groupName}
                        groupName={groupName}
                        matrix={matrix}
                        onToggle={toggleSection}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action Limitation Controls */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-extrabold text-[var(--green-900)]">
                  অ্যাকশন সীমাবদ্ধতা (তৈরি, মুছে ফেলা, অনুমোদন, পেমেন্ট, এক্সপোর্ট ও সেটিংস)
                </h4>
                <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                  <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                    <thead className="bg-[#f4f7f5] text-[var(--green-900)]">
                      <tr>
                        <th className="py-2.5 px-3 font-extrabold">অনুমোদিত কাজ (Action Limitation)</th>
                        <th className="py-2.5 px-2 text-center font-extrabold w-28">প্রধান অ্যাডমিন</th>
                        {EDITABLE_ROLES.map((roleId) => (
                          <th key={roleId} className="py-2.5 px-2 text-center font-extrabold w-32">
                            {ROLE_METADATA[roleId].labelBn}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef1ec]">
                      {ADMIN_ACTION_LIST.map((act) => (
                        <tr key={act.id} className="hover:bg-[#fafcf9]">
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-[var(--ink)]">{act.label}</p>
                            <p className="text-[11px] text-[var(--muted)]">{act.description}</p>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 text-emerald-800"
                              title="সর্বদা অনুমোদিত"
                            >
                              <i className="bi bi-lock-fill text-[11px]" aria-hidden="true"></i>
                            </span>
                          </td>
                          {EDITABLE_ROLES.map((roleId) => {
                            const checked = matrix[roleId].actions.includes(act.id);
                            const isLockedForRole = act.id === 'manage_rbac';
                            return (
                              <td key={roleId} className="py-2.5 px-2 text-center">
                                {isLockedForRole ? (
                                  <span
                                    className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-gray-100 text-gray-400"
                                    title="শুধুমাত্র প্রধান অ্যাডমিন"
                                  >
                                    <i className="bi bi-slash-circle text-[11px]" aria-hidden="true"></i>
                                  </span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    aria-label={`${ROLE_METADATA[roleId].labelBn} - ${act.label}`}
                                    checked={checked}
                                    onChange={() => toggleAction(roleId, act.id)}
                                    className="w-4 h-4 accent-[#0c3b2e] cursor-pointer"
                                  />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Create Staff Account Form */}
          {isSuperAdmin && (
            <form onSubmit={(e) => void handleCreateAccount(e)} className="card-box space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                নতুন স্টাফ অ্যাকাউন্ট তৈরি করুন
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  className="form-control"
                  required
                  placeholder="ইউজারনেম (যেমন: trainer1)"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                />
                <input
                  className="form-control"
                  required
                  placeholder="প্রদর্শিত নাম"
                  value={uDisplay}
                  onChange={(e) => setUDisplay(e.target.value)}
                />
                <select
                  className="form-select"
                  aria-label="স্টাফ রোল নির্বাচন"
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as AdminRoleType)}
                >
                  <option value="super_admin">প্রধান অ্যাডমিন (Super Admin)</option>
                  <option value="accountant">হিসাবরক্ষক (Accountant)</option>
                  <option value="trainer">প্রশিক্ষক (Trainer)</option>
                  <option value="operator">ডেটা অপারেটর (Operator)</option>
                </select>
                <input
                  className="form-control"
                  type="password"
                  required
                  minLength={6}
                  placeholder="পাসওয়ার্ড (৬+ অক্ষর)"
                  value={uPass}
                  onChange={(e) => setUPass(e.target.value)}
                />
                <button type="submit" className="btn-submit-main py-2.5 text-xs">
                  + অ্যাকাউন্ট যুক্ত
                </button>
              </div>

              {uRole === 'trainer' && (
                <div className="rounded-xl border border-[#c5dfd2] bg-[#f4fbf7] p-3.5 space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="form-label" htmlFor="uFacultyLink">
                        প্রশিক্ষক প্রোফাইলের সাথে যুক্ত করুন
                      </label>
                      <select
                        id="uFacultyLink"
                        className="form-select"
                        value={uFacultyId}
                        onChange={(e) => {
                          const fid = e.target.value;
                          setUFacultyId(fid);
                          const matched = faculty.find((f) => f.id === fid);
                          if (matched) {
                            if (!uDisplay.trim()) setUDisplay(matched.nameBn);
                            const preset = matched.assignedCourseIds?.length
                              ? matched.assignedCourseIds
                              : matched.courseId
                                ? [matched.courseId]
                                : [];
                            if (preset.length > 0) setUCourseIds(preset);
                          }
                        }}
                      >
                        <option value="">— কোনো প্রোফাইল লিংক করবেন না —</option>
                        {faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nameBn} ({f.designation} — {f.department})
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-[#2d4e3e] leading-relaxed">
                      প্রশিক্ষক রোল হলে নিচের যে কোর্সগুলো টিক দেওয়া থাকবে কেবল সেগুলোর শিক্ষার্থী, হাজিরা, নম্বর ও রুটিনে তিনি অ্যাক্সেস পাবেন।
                    </p>
                  </div>
                  {courses.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {courses.map((c) => {
                        const checked = uCourseIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                              checked
                                ? 'bg-[var(--green-900)] text-white border-[var(--green-900)] font-bold'
                                : 'bg-white text-[var(--ink)] border-[var(--line)]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={checked}
                              onChange={() =>
                                setUCourseIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id]
                                )
                              }
                            />
                            <i
                              className={`bi ${checked ? 'bi-check-square-fill' : 'bi-square'}`}
                              aria-hidden="true"
                            ></i>
                            <span>{c.titleBn}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {/* Existing Staff Accounts Table */}
          <div className="card-box overflow-x-auto space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">নিবন্ধিত স্টাফ অ্যাকাউন্টসমূহ</h3>
            {isSuperAdmin && (
              <BulkSelectBar
                totalCount={accounts.length}
                selectedCount={accountSelection.selectedCount}
                allSelected={accountSelection.allSelected}
                onToggleAll={accountSelection.toggleAll}
                onClear={accountSelection.clear}
                onDeleteSelected={() => void handleBulkDeleteAccounts()}
                deleting={bulkDeletingAccounts}
                labelBn="স্টাফ অ্যাকাউন্ট"
                compact
              />
            )}
            {accounts.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">
                কোনো অতিরিক্ত স্টাফ অ্যাকাউন্ট নেই। উপরের ফর্ম থেকে হিসাবরক্ষক, প্রশিক্ষক বা অপারেটর অ্যাকাউন্ট তৈরি করুন।
              </p>
            ) : (
              <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    {isSuperAdmin && (
                      <th className="py-2 pr-2 w-8">
                        <input
                          type="checkbox"
                          aria-label="সব স্টাফ অ্যাকাউন্ট নির্বাচন"
                          checked={accountSelection.allSelected}
                          onChange={accountSelection.toggleAll}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2 pr-3">ইউজারনেম</th>
                    <th className="py-2 px-3">নাম ও সংযুক্ত প্রোফাইল</th>
                    <th className="py-2 px-3">রোল</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {accounts.map((a) => {
                    const linkedFac = a.facultyId ? faculty.find((f) => f.id === a.facultyId) : undefined;
                    const assignedIds = a.assignedCourseIds || [];
                    return (
                    <tr key={a.id} className={accountSelection.selectedSet.has(a.id) ? 'bg-[#fff5f4]' : ''}>
                      {isSuperAdmin && (
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`${a.username} নির্বাচন`}
                            checked={accountSelection.selectedSet.has(a.id)}
                            onChange={() => accountSelection.toggleOne(a.id)}
                            className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2.5 pr-3 font-bold text-[var(--green-900)]">{a.username}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold">{a.displayName}</p>
                        {(linkedFac || assignedIds.length > 0) && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {linkedFac && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-900">
                                প্রোফাইল: {linkedFac.nameBn}
                              </span>
                            )}
                            {assignedIds.map((cid) => {
                              const cObj = courses.find((c) => c.id === cid);
                              return (
                                <span
                                  key={cid}
                                  className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-bold text-sky-900"
                                >
                                  {cObj?.titleBn || cid}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {isSuperAdmin ? (
                          <select
                            aria-label={`${a.username} এর রোল`}
                            disabled={busyAccountId === a.id}
                            value={a.role}
                            onChange={(e) =>
                              void handleUpdateAccount(a, { role: e.target.value as AdminRoleType })
                            }
                            className="form-select py-1 text-xs w-auto min-w-[140px]"
                          >
                            <option value="super_admin">প্রধান অ্যাডমিন</option>
                            <option value="accountant">হিসাবরক্ষক</option>
                            <option value="trainer">প্রশিক্ষক</option>
                            <option value="operator">ডেটা অপারেটর</option>
                          </select>
                        ) : (
                          <span className="font-semibold">{ROLE_METADATA[a.role]?.labelBn || a.role}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            a.active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {a.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                        {isSuperAdmin && (
                          <>
                            {a.role === 'trainer' && (
                              <button
                                type="button"
                                disabled={busyAccountId === a.id}
                                onClick={() => openScopeModal(a)}
                                className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-900 font-bold cursor-pointer"
                              >
                                কোর্স ও প্রোফাইল
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyAccountId === a.id}
                              onClick={() => void handleUpdateAccount(a, { active: !a.active })}
                              className="px-2.5 py-1 rounded-md border border-[var(--line)] bg-white text-[var(--ink)] font-bold cursor-pointer hover:bg-[#f4f6f3]"
                            >
                              {a.active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                            </button>
                            <button
                              type="button"
                              disabled={busyAccountId === a.id}
                              onClick={() => void handleResetStaffPassword(a)}
                              className="px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 text-sky-800 font-bold cursor-pointer"
                            >
                              পাসওয়ার্ড
                            </button>
                            <button
                              type="button"
                              disabled={busyAccountId === a.id}
                              onClick={() => void handleDeleteAccount(a)}
                              className="px-2.5 py-1 rounded-md bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                            >
                              মুছুন
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'import' && (
        <div className="card-box space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--green-900)]">
            বাল্ক শিক্ষার্থী ইমপোর্ট (Excel CSV ফরম্যাট)
          </h3>
          <p className="text-xs text-[var(--muted)]">
            Excel থেকে CSV ফরম্যাটে কপি করে নিচে পেস্ট করুন। প্রতিটি সারিতে স্বয়ংক্রিয়ভাবে ক্রমিক রোল নম্বর তৈরি হবে।
          </p>
          <textarea
            rows={7}
            className="form-control font-mono text-xs"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => void handleBulkImport()}
            className="btn-submit-main w-auto px-6 py-2.5 text-xs"
          >
            <i className="bi bi-file-earmark-arrow-up mr-1.5" aria-hidden="true"></i>
            {importing ? 'ইমপোর্ট হচ্ছে...' : 'শিক্ষার্থী তালিকা ইমপোর্ট করুন'}
          </button>
        </div>
      )}

      {tab === 'backup' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="card-box space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">সম্পূর্ণ ডেটা ব্যাকআপ</h3>
              <p className="text-xs text-[var(--muted)]">
                আবেদন, পেমেন্ট, ফলাফল, জব, রুটিন, পরীক্ষা, সনদ, স্টাফ বেতন, লগ ও সেটিংসের নিরাপদ JSON ব্যাকআপ ডাউনলোড করুন।
              </p>
              <button
                type="button"
                onClick={() => void handleBackupDownload()}
                className="btn-submit-main w-auto px-5 py-2.5 text-xs"
              >
                <i className="bi bi-cloud-download-fill mr-1.5" aria-hidden="true"></i> JSON ব্যাকআপ ডাউনলোড
              </button>
            </div>
            <div className="card-box space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">ব্যাকআপ থেকে রিস্টোর</h3>
              <p className="text-xs text-[var(--muted)]">
                আগের ডাউনলোড করা JSON ব্যাকআপ ফাইল নির্বাচন করে তথ্য পুনরুদ্ধার করুন।
              </p>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleRestoreFile(e)}
                className="form-control text-xs"
              />
            </div>
          </div>

          {isSuperAdmin && (
            <div className="card-box border-rose-200 bg-rose-50/35 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-rose-900 flex items-center gap-1.5">
                    <i className="bi bi-trash3-fill text-rose-600" aria-hidden="true"></i>
                    ডেমো ডেটা মুছুন ও ফ্রেশ স্টার্ট (Fresh Reset)
                  </h3>
                  <p className="text-xs text-rose-800/80 mt-0.5">
                    বিদ্যমান সকল ডেমো রেকর্ড এক ক্লিকে বা আলাদা আলাদাভাবে মুছে ফেলুন। মুছে ফেলার পর সার্ভার রিস্টার্ট করলেও অটো-ডেমো ডেটা আর ফিরে আসবে না।
                  </p>
                </div>
                {freshResetActive && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold">
                    অটো-সিড লকড (ফ্রেশ মোড)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={wipingKey !== null}
                  onClick={() => void handleFreshReset('demo_records')}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                >
                  <i className="bi bi-eraser-fill mr-1.5" aria-hidden="true"></i>
                  {wipingKey === 'demo_records' ? 'মুছে ফেলা হচ্ছে…' : 'সকল রেকর্ড ও লগ মুছুন (কোর্স/ব্যাচ রাখুন)'}
                </button>
                <button
                  type="button"
                  disabled={wipingKey !== null}
                  onClick={() => void handleFreshReset('all')}
                  className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 cursor-pointer disabled:opacity-50"
                >
                  <i className="bi bi-exclamation-octagon-fill mr-1.5" aria-hidden="true"></i>
                  {wipingKey === 'all' ? 'রিসেট হচ্ছে…' : 'সম্পূর্ণ ফ্রেশ স্টার্ট (সব ডেটা খালি করুন)'}
                </button>
                {selectedWipeKeys.length > 0 && (
                  <button
                    type="button"
                    disabled={wipingKey !== null}
                    onClick={() => void handleFreshReset('custom')}
                    className="px-4 py-2 rounded-xl bg-white text-rose-700 border border-rose-300 text-xs font-bold hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                  >
                    নির্বাচিত {selectedWipeKeys.length}টি সংগ্রহ মুছুন
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-rose-200 bg-white">
                {loadingDataCounts ? (
                  <div className="p-5 text-center text-xs text-[var(--muted)]">ডেটা সংখ্যা লোড হচ্ছে…</div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-rose-50/70 text-rose-900">
                      <tr>
                        <th className="p-2.5 w-8">
                          <input
                            type="checkbox"
                            aria-label="সব নির্বাচন করুন"
                            checked={dataStores.length > 0 && selectedWipeKeys.length === dataStores.length}
                            onChange={(e) =>
                              setSelectedWipeKeys(e.target.checked ? dataStores.map((s) => s.key) : [])
                            }
                          />
                        </th>
                        <th className="p-2.5 font-bold">সংগ্রহের নাম</th>
                        <th className="p-2.5 font-bold">ধরন</th>
                        <th className="p-2.5 font-bold text-right">রেকর্ড সংখ্যা</th>
                        <th className="p-2.5 font-bold text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-100">
                      {dataStores.map((s) => (
                        <tr key={s.key} className="hover:bg-rose-50/30">
                          <td className="p-2.5">
                            <input
                              type="checkbox"
                              checked={selectedWipeKeys.includes(s.key)}
                              onChange={(e) =>
                                setSelectedWipeKeys((prev) =>
                                  e.target.checked ? [...prev, s.key] : prev.filter((k) => k !== s.key)
                                )
                              }
                            />
                          </td>
                          <td className="p-2.5 font-bold text-[var(--ink)]">
                            {s.labelBn}{' '}
                            <span className="font-mono text-[10px] font-normal text-[var(--muted)]">({s.key})</span>
                          </td>
                          <td className="p-2.5 text-[var(--muted)]">
                            {s.group === 'catalog' ? 'ক্যাটালগ' : s.group === 'logs' ? 'লগ' : 'রেকর্ড'}
                          </td>
                          <td className="p-2.5 text-right font-extrabold tabular-nums text-[var(--ink)]">
                            {s.count}
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              disabled={s.count === 0 || wipingKey !== null}
                              onClick={() => void handleClearSingleStore(s)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold text-[11px] hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                            >
                              {wipingKey === s.key ? 'মুছছে…' : 'মুছুন'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (() => {
        const logModules = ['সব', ...Array.from(new Set(logs.map((l) => l.module).filter(Boolean)))];
        const filteredLogs =
          logModuleFilter === 'সব' ? logs : logs.filter((l) => l.module === logModuleFilter);
        return (
          <div className="card-box overflow-x-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                সাম্প্রতিক অ্যাক্টিভিটি অডিট লগ ({filteredLogs.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="মডিউল অনুযায়ী ফিল্টার"
                  className="form-select w-auto min-h-[34px] py-1 text-xs"
                  value={logModuleFilter}
                  onChange={(e) => setLogModuleFilter(e.target.value)}
                >
                  {logModules.map((mod) => (
                    <option key={mod} value={mod}>
                      {mod === 'সব' ? 'সব মডিউল' : mod}
                    </option>
                  ))}
                </select>
                {isSuperAdmin && logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAuditLogs()}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    <i className="bi bi-trash3 mr-1" aria-hidden="true"></i>
                    সব লগ মুছুন
                  </button>
                )}
              </div>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3">সময়</th>
                  <th className="py-2 px-3">ব্যবহারকারী</th>
                  <th className="py-2 px-3">মডিউল</th>
                  <th className="py-2 px-3">কার্যক্রম</th>
                  <th className="py-2 pl-3">বিবরণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {filteredLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 tabular-nums whitespace-nowrap text-[var(--muted)]">
                      {new Date(l.createdAt).toLocaleString('bn-BD')}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-[var(--muted)]">
                      <span className="font-bold text-[var(--ink)]">{l.actor}</span>{' '}
                      <span className="text-[10px]">({l.role})</span>
                    </td>
                    <td className="py-2 px-3 font-bold">{l.module}</td>
                    <td className="py-2 px-3 font-semibold text-[var(--green-900)]">{l.action}</td>
                    <td className="py-2 pl-3">{l.detail}</td>
                  </tr>
                ))}
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--muted)]">
                      এই মডিউলে কোনো অডিট লগ পাওয়া যায়নি।
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })()}

      {tab === 'security' && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="card-box space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              টু-ফ্যাক্টর নিরাপত্তা PIN (2FA)
            </h3>
            <p className="text-xs text-[var(--muted)]">
              বর্তমান অবস্থা:{' '}
              <strong className={security.twoFactorEnabled ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}>
                {security.twoFactorEnabled ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
              </strong>
            </p>
            <input
              type="password"
              maxLength={6}
              inputMode="numeric"
              className="form-control tabular-nums"
              placeholder="নতুন ৬ ডিজিটের নিরাপত্তা PIN"
              value={newPin}
              onChange={(e) => setNewPin(sanitizeDigitsInput(e.target.value, 6))}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSaveSecurity(true)}
                className="btn-submit-main w-auto px-5 py-2.5 text-xs"
              >
                ২FA সক্রিয় করুন
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSecurity(false)}
                className="px-4 py-2.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                ২FA বন্ধ করুন
              </button>
            </div>
          </div>

          <form
            className="card-box space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!currPass.trim() || nextAdminPass.trim().length < 6) {
                void Swal.fire({
                  icon: 'warning',
                  title: 'তথ্য অসম্পূর্ণ',
                  text: 'বর্তমান পাসওয়ার্ড এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।',
                  confirmButtonColor: '#0c3b2e',
                });
                return;
              }
              if (nextAdminPass !== confirmAdminPass) {
                void Swal.fire({
                  icon: 'warning',
                  title: 'পাসওয়ার্ড মেলেনি',
                  text: 'নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।',
                  confirmButtonColor: '#0c3b2e',
                });
                return;
              }
              setChangingPass(true);
              try {
                const res = await fetch('/api/admin/change-password', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    currentPassword: currPass,
                    newPassword: nextAdminPass,
                  }),
                });
                const json = (await res.json()) as { status?: string; message?: string };
                if (res.ok && json.status === 'success') {
                  setCurrPass('');
                  setNextAdminPass('');
                  setConfirmAdminPass('');
                  void loadAll();
                  void Swal.fire({
                    icon: 'success',
                    title: 'পাসওয়ার্ড পরিবর্তিত হয়েছে',
                    text: json.message || 'নিরাপদে আপনার পাসওয়ার্ড আপডেট করা হয়েছে।',
                    confirmButtonColor: '#0c3b2e',
                  });
                } else {
                  void Swal.fire({
                    icon: res.status === 409 ? 'info' : 'error',
                    title: res.status === 409 ? 'এনভায়রনমেন্ট সিক্রেট সক্রিয়' : 'পরিবর্তন ব্যর্থ',
                    text: json.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
                    confirmButtonColor: '#0c3b2e',
                  });
                }
              } finally {
                setChangingPass(false);
              }
            }}
          >
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              পাসওয়ার্ড পরিবর্তন
            </h3>
            <p className="text-xs text-[var(--muted)]">
              আপনার বর্তমান পাসওয়ার্ড যাচাই করে নতুন নিরাপদ পাসওয়ার্ড সেট করুন।
            </p>
            <input
              type="password"
              autoComplete="current-password"
              className="form-control text-xs"
              placeholder="বর্তমান পাসওয়ার্ড"
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
            />
            <input
              type="password"
              autoComplete="new-password"
              className="form-control text-xs"
              placeholder="নতুন পাসওয়ার্ড (ন্যূনতম ৬ অক্ষর)"
              value={nextAdminPass}
              onChange={(e) => setNextAdminPass(e.target.value)}
            />
            <input
              type="password"
              autoComplete="new-password"
              className="form-control text-xs"
              placeholder="নতুন পাসওয়ার্ড পুনরায় লিখুন"
              value={confirmAdminPass}
              onChange={(e) => setConfirmAdminPass(e.target.value)}
            />
            <button
              type="submit"
              disabled={changingPass}
              className="btn-submit-main w-auto px-5 py-2.5 text-xs disabled:opacity-60"
            >
              <i className="bi bi-key-fill mr-1.5" aria-hidden="true"></i>
              {changingPass ? 'পরিবর্তন হচ্ছে...' : 'পাসওয়ার্ড আপডেট করুন'}
            </button>
          </form>
        </div>
      )}

      {scopeAccount && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setScopeAccount(null)}
        >
          <form
            onSubmit={(e) => void handleSaveScopeModal(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  প্রশিক্ষক প্রোফাইল ও কোর্স অ্যাক্সেস নির্ধারণ
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  @{scopeAccount.username} · {scopeAccount.displayName}
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setScopeAccount(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div>
              <label className="form-label" htmlFor="scopeFacSelect">
                সংযুক্ত প্রশিক্ষক প্রোফাইল
              </label>
              <select
                id="scopeFacSelect"
                className="form-select"
                value={scopeFacultyId}
                onChange={(e) => setScopeFacultyId(e.target.value)}
              >
                <option value="">— কোনো প্রোফাইল সংযুক্ত নেই —</option>
                {faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nameBn} ({f.designation} — {f.department})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--ink)]">
                অনুমোদিত কোর্স / ট্রেড ({scopeCourseIds.length}টি নির্বাচিত)
              </p>
              <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                {courses.map((c) => {
                  const checked = scopeCourseIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
                          : 'bg-white border-[var(--line)] text-[var(--ink)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="accent-[#0c3b2e]"
                        checked={checked}
                        onChange={() =>
                          setScopeCourseIds((prev) =>
                            prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                      />
                      <span>{c.titleBn}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setScopeAccount(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={busyAccountId === scopeAccount.id}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface GroupRowsProps {
  groupName: string;
  matrix: RolePermissionsMatrix;
  onToggle: (role: AdminRoleType, sectionId: AdminSectionId) => void;
}

function GroupRows({ groupName, matrix, onToggle }: GroupRowsProps) {
  const items = ADMIN_SECTION_LIST.filter((s) => s.group === groupName);
  return (
    <>
      <tr className="bg-[#f8faf9]">
        <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold text-[var(--muted)]">
          {groupName}
        </td>
      </tr>
      {items.map((sec) => (
        <tr key={sec.id} className="hover:bg-[#fafcf9]">
          <td className="py-2 px-3 font-semibold text-[var(--ink)]">{sec.label}</td>
          <td className="py-2 px-2 text-center">
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 text-emerald-800"
              title="সর্বদা অনুমোদিত"
            >
              <i className="bi bi-lock-fill text-[11px]" aria-hidden="true"></i>
            </span>
          </td>
          {EDITABLE_ROLES.map((roleId) => {
            const checked = matrix[roleId].sections.includes(sec.id);
            const isLocked = sec.id === 'system_tools';
            return (
              <td key={roleId} className="py-2 px-2 text-center">
                {isLocked ? (
                  <span
                    className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-gray-100 text-gray-400"
                    title="শুধুমাত্র প্রধান অ্যাডমিন"
                  >
                    <i className="bi bi-slash-circle text-[11px]" aria-hidden="true"></i>
                  </span>
                ) : (
                  <input
                    type="checkbox"
                    aria-label={`${ROLE_METADATA[roleId].labelBn} - ${sec.label}`}
                    checked={checked}
                    onChange={() => onToggle(roleId, sec.id)}
                    className="w-4 h-4 accent-[#0c3b2e] cursor-pointer"
                  />
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
