import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type { FacultyMember, StaffAttendanceRecord, StaffSalaryRecord } from '../../types';

interface AdminStaffHrSectionProps {
  token: string;
  faculty: FacultyMember[];
}

export function AdminStaffHrSection({ token, faculty }: AdminStaffHrSectionProps) {
  const [tab, setTab] = useState<'attendance' | 'salary'>('attendance');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attRecords, setAttRecords] = useState<StaffAttendanceRecord[]>([]);
  const [salaries, setSalaries] = useState<StaffSalaryRecord[]>([]);

  // Salary form
  const [salStaffId, setSalStaffId] = useState(faculty[0]?.id || '');
  const [salMonth, setSalMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [salBasic, setSalBasic] = useState(25000);
  const [salBonus, setSalBonus] = useState(0);
  const [salDeduct, setSalDeduct] = useState(0);
  const [salStatus, setSalStatus] = useState<'পরিশোধিত' | 'বকেয়া'>('পরিশোধিত');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const visibleSalaryIds = useMemo(() => salaries.map((s) => s.id), [salaries]);
  const salarySelection = useBulkSelection(visibleSalaryIds);

  const loadAll = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        fetch('/api/admin/staff-attendance', { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : { records: [] }))
          .catch(() => ({ records: [] })),
        fetch('/api/admin/staff-salaries', { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : { salaries: [] }))
          .catch(() => ({ salaries: [] })),
      ]);
      setAttRecords((r1 as { records?: StaffAttendanceRecord[] }).records || []);
      setSalaries((r2 as { salaries?: StaffSalaryRecord[] }).salaries || []);
    } catch {
      // ignore transient network failure
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (faculty.length > 0 && !faculty.some((f) => f.id === salStaffId)) {
      setSalStaffId(faculty[0].id);
    }
  }, [faculty, salStaffId]);

  async function markAttendance(f: FacultyMember, status: StaffAttendanceRecord['status']) {
    const res = await fetch('/api/admin/staff-attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        date: attDate,
        staffId: f.id,
        staffNameBn: f.nameBn,
        designation: f.designation,
        status,
      }),
    });
    const json = (await res.json()) as { records?: StaffAttendanceRecord[] };
    if (res.ok && json.records) setAttRecords(json.records);
  }

  async function addSalary(e: React.FormEvent) {
    e.preventDefault();
    const staff = faculty.find((f) => f.id === salStaffId) || faculty[0];
    if (!staff) return;
    const res = await fetch('/api/admin/staff-salaries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        staffId: staff.id,
        staffNameBn: staff.nameBn,
        designation: staff.designation,
        month: salMonth,
        basicSalary: salBasic,
        bonus: salBonus,
        deduction: salDeduct,
        status: salStatus,
      }),
    });
    const json = (await res.json()) as { salaries?: StaffSalaryRecord[] };
    if (res.ok && json.salaries) {
      setSalaries(json.salaries);
      void Swal.fire({ icon: 'success', title: 'বেতন রেকর্ড সংরক্ষিত হয়েছে', timer: 1200, showConfirmButton: false });
    }
  }

  async function deleteSalary(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'বেতন রেকর্ড মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/staff-salaries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { salaries?: StaffSalaryRecord[] };
    if (res.ok && json.salaries) setSalaries(json.salaries);
  }

  async function handleBulkDeleteSalaries() {
    if (salarySelection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: salarySelection.selectedIds,
        labelBn: 'বেতন রেকর্ড',
        getUrl: (id) => `/api/admin/staff-salaries/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        salarySelection.clear();
        await loadAll();
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('attendance')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer ${
            tab === 'attendance' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
          }`}
        >
          স্টাফ ও প্রশিক্ষক হাজিরা
        </button>
        <button
          type="button"
          onClick={() => setTab('salary')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer ${
            tab === 'salary' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
          }`}
        >
          মাসিক বেতন ব্যবস্থাপনা ({salaries.length})
        </button>
      </div>

      {tab === 'attendance' && (
        <div className="card-box space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">দৈনিক স্টাফ উপস্থিতি</h3>
            <input type="date" className="form-control w-44 py-1.5 text-xs" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
          </div>
          {faculty.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">প্রথমে শিক্ষক ও স্টাফ সেকশনে সদস্য যোগ করুন।</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-3">নাম ও পদবি</th>
                    <th className="py-2 px-3">বিভাগ</th>
                    <th className="py-2 px-3">বর্তমান অবস্থা</th>
                    <th className="py-2 pl-3 text-right">হাজিরা চিহ্নিত করুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {faculty.map((f) => {
                    const hit = attRecords.find((r) => r.date === attDate && r.staffId === f.id);
                    return (
                      <tr key={f.id}>
                        <td className="py-2.5 pr-3 font-bold">{f.nameBn}<br /><span className="text-[var(--muted)] font-normal">{f.designation}</span></td>
                        <td className="py-2.5 px-3">{f.department}</td>
                        <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)]">{hit?.status || 'অনির্ধারিত'}</td>
                        <td className="py-2.5 pl-3 text-right space-x-1 whitespace-nowrap">
                          {(['উপস্থিত', 'বিলম্ব', 'অনুপস্থিত', 'ছুটি'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void markAttendance(f, st)}
                              className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                                hit?.status === st
                                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                                  : 'bg-white text-[var(--ink)] border-[var(--line)]'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'salary' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void addSalary(e)} className="card-box grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <h3 className="sm:col-span-2 lg:col-span-6 text-sm font-extrabold text-[var(--green-900)]">
              নতুন বেতন রেকর্ড যুক্ত করুন
            </h3>
            <select className="form-select lg:col-span-2" value={salStaffId} onChange={(e) => setSalStaffId(e.target.value)}>
              {faculty.map((f) => (
                <option key={f.id} value={f.id}>{f.nameBn} — {f.designation}</option>
              ))}
            </select>
            <input className="form-control" type="month" value={salMonth} onChange={(e) => setSalMonth(e.target.value)} />
            <input className="form-control" type="number" placeholder="মূল বেতন" value={salBasic} onChange={(e) => setSalBasic(Number(e.target.value))} />
            <input className="form-control" type="number" placeholder="বোনাস" value={salBonus} onChange={(e) => setSalBonus(Number(e.target.value))} />
            <input className="form-control" type="number" placeholder="কর্তন" value={salDeduct} onChange={(e) => setSalDeduct(Number(e.target.value))} />
            <select className="form-select" value={salStatus} onChange={(e) => setSalStatus(e.target.value as 'পরিশোধিত' | 'বকেয়া')}>
              <option value="পরিশোধিত">পরিশোধিত</option>
              <option value="বকেয়া">বকেয়া</option>
            </select>
            <button type="submit" className="btn-submit-main sm:col-span-2 lg:col-span-5 py-2.5 text-xs">
              + বেতন সংরক্ষণ করুন (নিট: ৳{Math.max(0, salBasic + salBonus - salDeduct).toLocaleString('en-US')})
            </button>
          </form>

          <div className="card-box space-y-3 overflow-x-auto">
            <BulkSelectBar
              totalCount={salaries.length}
              selectedCount={salarySelection.selectedCount}
              allSelected={salarySelection.allSelected}
              onToggleAll={salarySelection.toggleAll}
              onClear={salarySelection.clear}
              onDeleteSelected={() => void handleBulkDeleteSalaries()}
              deleting={bulkDeleting}
              labelBn="বেতন রেকর্ড"
              compact
            />
            {salaries.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">কোনো বেতন রেকর্ড নেই।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব বেতন রেকর্ড নির্বাচন"
                        checked={salarySelection.allSelected}
                        onChange={salarySelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                    <th className="py-2 pr-3">মাস</th>
                    <th className="py-2 px-3">নাম ও পদবি</th>
                    <th className="py-2 px-3">মূল / বোনাস / কর্তন</th>
                    <th className="py-2 px-3">নিট বেতন</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {salaries.map((s) => (
                    <tr key={s.id} className={salarySelection.selectedSet.has(s.id) ? 'bg-[#fff5f4]' : ''}>
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`${s.staffNameBn} (${s.month}) নির্বাচন`}
                          checked={salarySelection.selectedSet.has(s.id)}
                          onChange={() => salarySelection.toggleOne(s.id)}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums font-bold">{s.month}</td>
                      <td className="py-2.5 px-3 font-semibold">{s.staffNameBn} ({s.designation})</td>
                      <td className="py-2.5 px-3 tabular-nums">৳{s.basicSalary} / +৳{s.bonus} / -৳{s.deduction}</td>
                      <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)] tabular-nums">৳{s.netSalary}</td>
                      <td className="py-2.5 px-3 font-bold">{s.status}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button type="button" onClick={() => void deleteSalary(s.id)} className="px-2 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer">
                          মুছুন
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
  );
}
