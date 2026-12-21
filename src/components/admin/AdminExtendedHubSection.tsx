import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import type {
  AdmissionBatch,
  AlumniRecord,
  ApplicationRecord,
  AttendanceSessionRecord,
  CourseItem,
  EmailLogRecord,
  EventCalendarItem,
  NoticeItem,
  NoticeTargetType,
} from '../../types';
import { exportElementToA4Pdf } from '../../utils/pdfExport';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';

interface Props {
  token: string;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  attendanceLogs: AttendanceSessionRecord[];
  notices: NoticeItem[];
  onRefresh: () => void;
}

type HubTab = 'attendance' | 'notices' | 'events' | 'alumni' | 'email';

export function AdminExtendedHubSection({
  token,
  courses,
  batches,
  applications,
  attendanceLogs,
  notices,
  onRefresh,
}: Props) {
  const [tab, setTab] = useState<HubTab>('attendance');
  const [events, setEvents] = useState<EventCalendarItem[]>([]);
  const [alumni, setAlumni] = useState<AlumniRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  // Attendance state
  const [selectedBatchId, setSelectedBatchId] = useState(batches[0]?.id || '');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attMonth, setAttMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [statusMap, setStatusMap] = useState<Record<string, 'উপস্থিত' | 'অনুপস্থিত' | 'বিলম্ব'>>({});
  const [sendAbsenceSms, setSendAbsenceSms] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);
  const pdfSheetRef = useRef<HTMLDivElement | null>(null);

  // Targeted notice state
  const [nText, setNText] = useState('');
  const [nTargetType, setNTargetType] = useState<NoticeTargetType>('all');
  const [nTargetValue, setNTargetValue] = useState('');
  const [nImportant, setNImportant] = useState(false);
  const [nEmergency, setNEmergency] = useState(false);
  const [nAttachName, setNAttachName] = useState('');
  const [nAttachData, setNAttachData] = useState('');

  // Event state
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('');
  const [evCat, setEvCat] = useState<EventCalendarItem['category']>('সাধারণ');
  const [evLocation, setEvLocation] = useState('');
  const [evDesc, setEvDesc] = useState('');

  // Alumni state
  const [alRef, setAlRef] = useState('');
  const [alName, setAlName] = useState('');
  const [alCourse, setAlCourse] = useState('');
  const [alBatch, setAlBatch] = useState('');
  const [alYear, setAlYear] = useState(String(new Date().getFullYear()));
  const [alMobile, setAlMobile] = useState('');
  const [alRole, setAlRole] = useState('');
  const [alCompany, setAlCompany] = useState('');
  const [alLocation, setAlLocation] = useState('বাংলাদেশ');
  const [alIncome, setAlIncome] = useState('');
  const [alQuery, setAlQuery] = useState('');

  // Email state
  const [emTo, setEmTo] = useState('');
  const [emName, setEmName] = useState('');
  const [emSubject, setEmSubject] = useState('');
  const [emBody, setEmBody] = useState('');
  const [emType, setEmType] = useState<EmailLogRecord['eventType']>('admission_confirm');
  const [bulkDeletingNotices, setBulkDeletingNotices] = useState(false);
  const [bulkDeletingEvents, setBulkDeletingEvents] = useState(false);
  const [bulkDeletingAlumni, setBulkDeletingAlumni] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadAuxData = useCallback(async () => {
    try {
      const [evR, alR, emR] = await Promise.all([
        fetch('/api/admin/events', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/alumni', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/email-logs', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (evR.ok) {
        const j = (await evR.json()) as { events?: EventCalendarItem[] };
        setEvents(j.events || []);
      }
      if (alR.ok) {
        const j = (await alR.json()) as { alumni?: AlumniRecord[] };
        setAlumni(j.alumni || []);
      }
      if (emR.ok) {
        const j = (await emR.json()) as { logs?: EmailLogRecord[]; smtpConfigured?: boolean };
        setEmailLogs(j.logs || []);
        setSmtpConfigured(Boolean(j.smtpConfigured));
      }
    } catch {
      // ignore transient
    }
  }, [token]);

  useEffect(() => {
    void loadAuxData();
  }, [loadAuxData]);

  useEffect(() => {
    if (!selectedBatchId && batches[0]?.id) {
      setSelectedBatchId(batches[0].id);
    }
  }, [batches, selectedBatchId]);

  const batchObj = useMemo(
    () => batches.find((b) => b.id === selectedBatchId),
    [batches, selectedBatchId]
  );

  const batchStudents = useMemo(() => {
    if (!batchObj) return [];
    return applications.filter(
      (a) =>
        a.batchId === batchObj.id ||
        (a.batch && a.batch === batchObj.title) ||
        (!a.batchId && a.courseId === batchObj.courseId)
    );
  }, [applications, batchObj]);

  useEffect(() => {
    const existing = attendanceLogs.find(
      (l) => l.batchId === selectedBatchId && l.date === attDate
    );
    const next: Record<string, 'উপস্থিত' | 'অনুপস্থিত' | 'বিলম্ব'> = {};
    for (const st of batchStudents) {
      const ref = st.ref.toUpperCase();
      if (existing?.entries?.length) {
        const hit = existing.entries.find((e) => e.ref.toUpperCase() === ref);
        next[ref] = hit?.status || 'উপস্থিত';
      } else if (existing?.lateRefs?.some((r) => r.toUpperCase() === ref)) {
        next[ref] = 'বিলম্ব';
      } else if (existing?.presentRefs?.some((r) => r.toUpperCase() === ref)) {
        next[ref] = 'উপস্থিত';
      } else if (existing?.absentRefs?.some((r) => r.toUpperCase() === ref)) {
        next[ref] = 'অনুপস্থিত';
      } else {
        next[ref] = 'উপস্থিত';
      }
    }
    setStatusMap(next);
  }, [attendanceLogs, selectedBatchId, attDate, batchStudents]);

  const monthlySummary = useMemo(() => {
    const sessions = attendanceLogs.filter(
      (l) => l.batchId === selectedBatchId && (l.date || '').startsWith(attMonth)
    );
    return batchStudents.map((st) => {
      const ref = st.ref.toUpperCase();
      let present = 0;
      let late = 0;
      let absent = 0;
      for (const s of sessions) {
        const hit = s.entries?.find((e) => e.ref.toUpperCase() === ref);
        if (hit) {
          if (hit.status === 'উপস্থিত') present += 1;
          else if (hit.status === 'বিলম্ব') late += 1;
          else absent += 1;
        } else if (s.lateRefs?.some((r) => r.toUpperCase() === ref)) {
          late += 1;
        } else if (s.presentRefs?.some((r) => r.toUpperCase() === ref)) {
          present += 1;
        } else {
          absent += 1;
        }
      }
      const total = present + late + absent;
      const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
      return { ref, nameBn: st.nameBn, mobile: st.mobile, total, present, late, absent, pct };
    });
  }, [attendanceLogs, selectedBatchId, attMonth, batchStudents]);

  const handleSaveAttendance = async () => {
    if (!selectedBatchId) return;
    setSavingAtt(true);
    try {
      const presentRefs: string[] = [];
      const lateRefs: string[] = [];
      const absentRefs: string[] = [];
      const entries = batchStudents.map((st) => {
        const ref = st.ref.toUpperCase();
        const status = statusMap[ref] || 'উপস্থিত';
        if (status === 'উপস্থিত') presentRefs.push(ref);
        else if (status === 'বিলম্ব') lateRefs.push(ref);
        else absentRefs.push(ref);
        return { ref, status };
      });
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          batchId: selectedBatchId,
          date: attDate,
          presentRefs,
          lateRefs,
          absentRefs,
          entries,
          sendAbsenceSms,
        }),
      });
      const json = (await res.json()) as { status: string; smsSentCount?: number; message?: string };
      if (res.ok && json.status === 'success') {
        void Swal.fire({
          icon: 'success',
          title: 'হাজিরা সংরক্ষিত হয়েছে',
          text:
            json.smsSentCount && json.smsSentCount > 0
              ? `অনুপস্থিত ${json.smsSentCount} জন শিক্ষার্থীকে SMS লগ তৈরি করা হয়েছে।`
              : `উপস্থিত: ${presentRefs.length}, বিলম্ব: ${lateRefs.length}, অনুপস্থিত: ${absentRefs.length}`,
          timer: 2600,
          showConfirmButton: false,
        });
        onRefresh();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
      }
    } finally {
      setSavingAtt(false);
    }
  };

  const handleDownloadAttendancePdf = async () => {
    if (!pdfSheetRef.current) return;
    await exportElementToA4Pdf({
      element: pdfSheetRef.current,
      filename: `attendance_${attMonth}_${batchObj?.batchCode || 'batch'}.pdf`,
      orientation: 'portrait',
    });
  };

  const handleNoticeFile = (file: File | null) => {
    if (!file) {
      setNAttachName('');
      setNAttachData('');
      return;
    }
    if (file.size > 1_800_000) {
      void Swal.fire({ icon: 'warning', title: 'ফাইলের সাইজ ১.৮ মেগাবাইটের কম হতে হবে।' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setNAttachName(file.name);
      setNAttachData(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        text: nText,
        important: nImportant,
        emergency: nEmergency,
        targetType: nTargetType,
        targetValue: nTargetValue,
        attachmentName: nAttachName || undefined,
        attachmentData: nAttachData || undefined,
      }),
    });
    const json = (await res.json()) as { status: string; message?: string };
    if (res.ok && json.status === 'success') {
      setNText('');
      setNTargetValue('');
      setNAttachName('');
      setNAttachData('');
      setNImportant(false);
      setNEmergency(false);
      void Swal.fire({ icon: 'success', title: 'নোটিশ প্রকাশিত হয়েছে', timer: 1600, showConfirmButton: false });
      onRefresh();
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'প্রকাশ করা যায়নি।' });
    }
  };

  const handleDeleteNotice = async (id: string) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'নোটিশটি মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/notices/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    onRefresh();
  };

  const handleBulkDeleteNotices = async () => {
    if (noticeSelection.selectedCount === 0) return;
    setBulkDeletingNotices(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: noticeSelection.selectedIds,
        labelBn: 'নোটিশ',
        getUrl: (id) => `/api/admin/notices/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        noticeSelection.clear();
        onRefresh();
      }
    } finally {
      setBulkDeletingNotices(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/events', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: evTitle,
        eventDate: evDate,
        eventTime: evTime,
        category: evCat,
        location: evLocation,
        description: evDesc,
      }),
    });
    const json = (await res.json()) as { status: string; events?: EventCalendarItem[]; message?: string };
    if (res.ok && json.status === 'success') {
      setEvents(json.events || []);
      setEvTitle('');
      setEvTime('');
      setEvLocation('');
      setEvDesc('');
      void Swal.fire({ icon: 'success', title: 'ইভেন্ট যুক্ত হয়েছে', timer: 1500, showConfirmButton: false });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ইভেন্টটি মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const json = (await res.json()) as { events?: EventCalendarItem[] };
      setEvents(json.events || []);
    }
  };

  const handleBulkDeleteEvents = async () => {
    if (eventSelection.selectedCount === 0) return;
    setBulkDeletingEvents(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: eventSelection.selectedIds,
        labelBn: 'ইভেন্ট',
        getUrl: (id) => `/api/admin/events/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        eventSelection.clear();
        await loadAuxData();
      }
    } finally {
      setBulkDeletingEvents(false);
    }
  };

  const handleQuickFillAlumni = (refVal: string) => {
    setAlRef(refVal);
    const hit = applications.find((a) => a.ref.toUpperCase() === refVal.trim().toUpperCase());
    if (hit) {
      setAlName(hit.nameBn);
      setAlCourse(hit.courseName || '');
      setAlBatch(hit.batch || '');
      setAlMobile(hit.mobile || '');
      if (hit.placedCompany) setAlCompany(hit.placedCompany);
    }
  };

  const handleCreateAlumni = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/alumni', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        traineeRef: alRef,
        nameBn: alName,
        courseName: alCourse,
        batch: alBatch,
        graduationYear: alYear,
        mobile: alMobile,
        currentRole: alRole,
        companyName: alCompany,
        workLocation: alLocation,
        monthlyIncome: alIncome,
      }),
    });
    const json = (await res.json()) as { status: string; alumni?: AlumniRecord[]; message?: string };
    if (res.ok && json.status === 'success') {
      setAlumni(json.alumni || []);
      setAlRef('');
      setAlName('');
      setAlCompany('');
      setAlRole('');
      setAlIncome('');
      void Swal.fire({ icon: 'success', title: 'অ্যালামনাই তথ্য সংরক্ষিত', timer: 1500, showConfirmButton: false });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
    }
  };

  const handleDeleteAlumni = async (id: string) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'অ্যালামনাই রেকর্ড মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/alumni/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const json = (await res.json()) as { alumni?: AlumniRecord[] };
      setAlumni(json.alumni || []);
    }
  };

  const handleBulkDeleteAlumni = async () => {
    if (alumniSelection.selectedCount === 0) return;
    setBulkDeletingAlumni(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: alumniSelection.selectedIds,
        labelBn: 'অ্যালামনাই রেকর্ড',
        getUrl: (id) => `/api/admin/alumni/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        alumniSelection.clear();
        await loadAuxData();
      }
    } finally {
      setBulkDeletingAlumni(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/email/send', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        toEmail: emTo,
        recipientName: emName,
        subject: emSubject,
        body: emBody,
        eventType: emType,
      }),
    });
    const json = (await res.json()) as { status: string; logs?: EmailLogRecord[]; message?: string };
    if (res.ok && json.status === 'success') {
      setEmailLogs(json.logs || []);
      setEmTo('');
      setEmName('');
      setEmSubject('');
      setEmBody('');
      void Swal.fire({
        icon: 'success',
        title: smtpConfigured ? 'ইমেইল পাঠানো হয়েছে' : 'ইমেইল লগে সংরক্ষিত হয়েছে',
        timer: 1800,
        showConfirmButton: false,
      });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'ইমেইল পাঠানো যায়নি।' });
    }
  };

  const filteredAlumni = useMemo(() => {
    const q = alQuery.trim().toLowerCase();
    if (!q) return alumni;
    return alumni.filter(
      (a) =>
        a.nameBn.toLowerCase().includes(q) ||
        a.traineeRef.toLowerCase().includes(q) ||
        a.companyName.toLowerCase().includes(q) ||
        a.courseName.toLowerCase().includes(q)
    );
  }, [alumni, alQuery]);

  const visibleNoticeIds = useMemo(() => notices.map((n) => n.id), [notices]);
  const noticeSelection = useBulkSelection(visibleNoticeIds);

  const visibleEventIds = useMemo(() => events.map((e) => e.id), [events]);
  const eventSelection = useBulkSelection(visibleEventIds);

  const visibleAlumniIds = useMemo(() => filteredAlumni.map((a) => a.id), [filteredAlumni]);
  const alumniSelection = useBulkSelection(visibleAlumniIds);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[var(--line)] rounded-2xl p-4 flex flex-wrap gap-2">
        {(
          [
            { id: 'attendance', label: 'হাজিরা (বিলম্ব, SMS ও PDF শিট)' },
            { id: 'notices', label: `টার্গেটেড নোটিশ ও সংযুক্তি (${notices.length})` },
            { id: 'events', label: `ইভেন্ট ক্যালেন্ডার (${events.length})` },
            { id: 'alumni', label: `অ্যালামনাই ডিরেক্টরি (${alumni.length})` },
            { id: 'email', label: `ইমেইল লগ ও কিউ (${emailLogs.length})` },
          ] as Array<{ id: HubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-0 cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[var(--green-800)] text-white'
                : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[#e8eee6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-end gap-3 justify-between">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">ব্যাচ নির্বাচন</label>
                  <select className="form-control" value={selectedBatchId} onChange={(e) => setSelectedBatchId(e.target.value)}>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.batchCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">হাজিরার তারিখ</label>
                  <input type="date" className="form-control" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#7c2d12] bg-[#fff7ed] border border-[#fed7aa] px-3 py-2 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendAbsenceSms}
                    onChange={(e) => setSendAbsenceSms(e.target.checked)}
                  />
                  অনুপস্থিতদের অটো-SMS পাঠান
                </label>
              </div>
              <button
                type="button"
                disabled={savingAtt || batchStudents.length === 0}
                onClick={() => void handleSaveAttendance()}
                className="btn-primary text-xs px-4 py-2.5 disabled:opacity-60"
              >
                {savingAtt ? 'সংরক্ষণ হচ্ছে...' : 'হাজিরা সংরক্ষণ করুন'}
              </button>
            </div>

            {batchStudents.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">এই ব্যাচে কোনো প্রশিক্ষণার্থী পাওয়া যায়নি।</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                      <th className="py-2 pr-3">রোল</th>
                      <th className="py-2 px-3">প্রশিক্ষণার্থীর নাম</th>
                      <th className="py-2 px-3">মোবাইল</th>
                      <th className="py-2 pl-3">উপস্থিতির অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ec]">
                    {batchStudents.map((st) => {
                      const ref = st.ref.toUpperCase();
                      const val = statusMap[ref] || 'উপস্থিত';
                      return (
                        <tr key={st.ref}>
                          <td className="py-2.5 pr-3 font-extrabold text-[var(--green-900)]">{st.ref}</td>
                          <td className="py-2.5 px-3 font-bold">{st.nameBn}</td>
                          <td className="py-2.5 px-3 text-[var(--muted)]">{st.mobile}</td>
                          <td className="py-2.5 pl-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(['উপস্থিত', 'বিলম্ব', 'অনুপস্থিত'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setStatusMap((prev) => ({ ...prev, [ref]: opt }))}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                    val === opt
                                      ? opt === 'উপস্থিত'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : opt === 'বিলম্ব'
                                          ? 'bg-amber-500 text-white border-amber-500'
                                          : 'bg-red-600 text-white border-red-600'
                                      : 'bg-white text-[var(--muted)] border-[var(--line)]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--green-900)]">মাসিক উপস্থিতি রিপোর্ট ও PDF শিট</h3>
                <p className="text-[11px] text-[var(--muted)]">যেকোনো মাসের ব্যাচভিত্তিক উপস্থিতি A4 PDF আকারে ডাউনলোড করুন।</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="month" className="form-control" value={attMonth} onChange={(e) => setAttMonth(e.target.value)} />
                <button
                  type="button"
                  onClick={() => void handleDownloadAttendancePdf()}
                  className="btn-outline text-xs px-3.5 py-2"
                >
                  <i className="bi bi-file-earmark-pdf mr-1" aria-hidden="true"></i> উপস্থিতি শিট PDF
                </button>
              </div>
            </div>

            <div ref={pdfSheetRef} className="bg-white p-4 border border-[var(--line)] rounded-xl space-y-3">
              <div className="text-center border-b border-[var(--line)] pb-2">
                <h4 className="text-sm font-extrabold text-[var(--green-900)]">মাসিক উপস্থিতি প্রতিবেদন — {batchObj?.title || 'ব্যাচ'}</h4>
                <p className="text-[11px] text-[var(--muted)]">মাস: {attMonth} | মোট প্রশিক্ষণার্থী: {monthlySummary.length} জন</p>
              </div>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2">রোল</th>
                    <th className="py-2 px-2">নাম</th>
                    <th className="py-2 px-2 text-center">মোট ক্লাস</th>
                    <th className="py-2 px-2 text-center">উপস্থিত</th>
                    <th className="py-2 px-2 text-center">বিলম্ব</th>
                    <th className="py-2 px-2 text-center">অনুপস্থিত</th>
                    <th className="py-2 pl-2 text-right">শতাংশ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {monthlySummary.map((r) => (
                    <tr key={r.ref}>
                      <td className="py-2 pr-2 font-bold">{r.ref}</td>
                      <td className="py-2 px-2">{r.nameBn}</td>
                      <td className="py-2 px-2 text-center tabular-nums">{r.total}</td>
                      <td className="py-2 px-2 text-center text-emerald-700 font-bold tabular-nums">{r.present}</td>
                      <td className="py-2 px-2 text-center text-amber-700 font-bold tabular-nums">{r.late}</td>
                      <td className="py-2 px-2 text-center text-red-700 font-bold tabular-nums">{r.absent}</td>
                      <td className="py-2 pl-2 text-right font-extrabold tabular-nums">{r.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'notices' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateNotice(e)} className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">টার্গেটেড নোটিশ প্রকাশ (সংযুক্তিসহ)</h3>
            <textarea
              className="form-control min-h-[84px]"
              required
              placeholder="নোটিশের বিস্তারিত বিবরণ লিখুন..."
              value={nText}
              onChange={(e) => setNText(e.target.value)}
            />
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">কার জন্য নোটিশ</label>
                <select className="form-control" value={nTargetType} onChange={(e) => setNTargetType(e.target.value as NoticeTargetType)}>
                  <option value="all">সবার জন্য (পাবলিক + স্টুডেন্ট)</option>
                  <option value="course">নির্দিষ্ট কোর্স</option>
                  <option value="batch">নির্দিষ্ট ব্যাচ</option>
                  <option value="student">নির্দিষ্ট শিক্ষার্থী (রোল/মোবাইল)</option>
                </select>
              </div>
              {nTargetType !== 'all' && (
                <div>
                  <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                    {nTargetType === 'course' ? 'কোর্স নির্বাচন' : nTargetType === 'batch' ? 'ব্যাচের নাম' : 'রোল বা মোবাইল'}
                  </label>
                  {nTargetType === 'course' ? (
                    <select className="form-control" value={nTargetValue} onChange={(e) => setNTargetValue(e.target.value)} required>
                      <option value="">বাছাই করুন</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.titleBn}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="form-control"
                      required
                      placeholder={nTargetType === 'batch' ? 'যেমন: ব্যাচ-০১' : 'যেমন: DBP-101'}
                      value={nTargetValue}
                      onChange={(e) => setNTargetValue(e.target.value)}
                    />
                  )}
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">সংযুক্তি ফাইল (PDF/ছবি, ঐচ্ছিক)</label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="form-control text-xs"
                  onChange={(e) => handleNoticeFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={nImportant} onChange={(e) => setNImportant(e.target.checked)} />
                গুরুত্বপূর্ণ নোটিশ
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-red-700 cursor-pointer">
                <input type="checkbox" checked={nEmergency} onChange={(e) => setNEmergency(e.target.checked)} />
                জরুরি বিজ্ঞপ্তি (Emergency)
              </label>
              <button type="submit" className="btn-primary text-xs px-4 py-2 ml-auto">নোটিশ প্রকাশ করুন</button>
            </div>
          </form>

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-2.5">
            <BulkSelectBar
              totalCount={notices.length}
              selectedCount={noticeSelection.selectedCount}
              allSelected={noticeSelection.allSelected}
              onToggleAll={noticeSelection.toggleAll}
              onClear={noticeSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteNotices()}
              deleting={bulkDeletingNotices}
              labelBn="নোটিশ"
              compact
            />
            {notices.map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border flex flex-wrap items-start justify-between gap-2 ${
                  noticeSelection.selectedSet.has(n.id)
                    ? 'bg-[#fff5f4] border-[#f4c3bd]'
                    : 'border-[var(--line)]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    aria-label="নোটিশ নির্বাচন"
                    checked={noticeSelection.selectedSet.has(n.id)}
                    onChange={() => noticeSelection.toggleOne(n.id)}
                    className="mt-0.5 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                  />
                  <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {n.emergency && <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">জরুরি</span>}
                    {n.important && !n.emergency && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">গুরুত্বপূর্ণ</span>}
                    <span className="px-2 py-0.5 rounded bg-[#edf4eb] text-[var(--green-900)]">
                      টার্গেট: {n.targetType === 'course' ? `কোর্স (${n.targetValue})` : n.targetType === 'batch' ? `ব্যাচ (${n.targetValue})` : n.targetType === 'student' ? `শিক্ষার্থী (${n.targetValue})` : 'সবাই'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[var(--ink)]">{n.text}</p>
                  {n.attachmentName && n.attachmentData && (
                    <a
                      href={n.attachmentData}
                      download={n.attachmentName}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline"
                    >
                      <i className="bi bi-paperclip" aria-hidden="true"></i> {n.attachmentName}
                    </a>
                  )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteNotice(n.id)}
                  className="text-[11px] text-red-700 font-bold bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg cursor-pointer"
                >
                  মুছুন
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'events' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateEvent(e)} className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">নতুন ইভেন্ট ক্যালেন্ডারে যুক্ত করুন</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input className="form-control" required placeholder="ইভেন্টের শিরোনাম" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} />
              <input className="form-control" type="date" required value={evDate} onChange={(e) => setEvDate(e.target.value)} />
              <input className="form-control" placeholder="সময় (যেমন: সকাল ১০:০০)" value={evTime} onChange={(e) => setEvTime(e.target.value)} />
              <select className="form-control" value={evCat} onChange={(e) => setEvCat(e.target.value as EventCalendarItem['category'])}>
                {(['সাধারণ', 'ভর্তি', 'পরীক্ষা', 'কর্মশালা', 'ছুটি', 'জরুরি'] as const).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input className="form-control" placeholder="স্থান" value={evLocation} onChange={(e) => setEvLocation(e.target.value)} />
              <input className="form-control" placeholder="সংক্ষিপ্ত বিবরণ" value={evDesc} onChange={(e) => setEvDesc(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary text-xs px-4 py-2">ইভেন্ট সংরক্ষণ করুন</button>
          </form>

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <BulkSelectBar
              totalCount={events.length}
              selectedCount={eventSelection.selectedCount}
              allSelected={eventSelection.allSelected}
              onToggleAll={eventSelection.toggleAll}
              onClear={eventSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteEvents()}
              deleting={bulkDeletingEvents}
              labelBn="ইভেন্ট"
              compact
            />
            <div className="grid md:grid-cols-2 gap-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className={`p-3.5 rounded-xl border flex justify-between gap-3 ${
                    eventSelection.selectedSet.has(ev.id)
                      ? 'bg-[#fff5f4] border-[#f4c3bd]'
                      : 'border-[var(--line)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`${ev.title} নির্বাচন`}
                      checked={eventSelection.selectedSet.has(ev.id)}
                      onChange={() => eventSelection.toggleOne(ev.id)}
                      className="mt-0.5 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-[#edf4eb] text-[var(--green-900)]">{ev.category}</span>
                      <p className="text-xs font-extrabold text-[var(--ink)]">{ev.title}</p>
                      <p className="text-[11px] text-[var(--muted)]">{ev.eventDate} {ev.eventTime ? `· ${ev.eventTime}` : ''} {ev.location ? `· ${ev.location}` : ''}</p>
                      {ev.description && <p className="text-[11px] text-[#374151]">{ev.description}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteEvent(ev.id)}
                    className="self-start text-[11px] text-red-700 bg-red-50 border border-red-200 px-2 py-1 rounded-lg cursor-pointer shrink-0"
                  >
                    মুছুন
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'alumni' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateAlumni(e)} className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">অ্যালামনাই / প্রাক্তন প্রশিক্ষণার্থী যুক্ত করুন</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input className="form-control" required placeholder="রোল নং (যেমন: DBP-101)" value={alRef} onChange={(e) => handleQuickFillAlumni(e.target.value)} />
              <input className="form-control" required placeholder="নাম (বাংলায়)" value={alName} onChange={(e) => setAlName(e.target.value)} />
              <input className="form-control" placeholder="কোর্স" value={alCourse} onChange={(e) => setAlCourse(e.target.value)} />
              <input className="form-control" placeholder="ব্যাচ" value={alBatch} onChange={(e) => setAlBatch(e.target.value)} />
              <input className="form-control" placeholder="পাসের বছর" value={alYear} onChange={(e) => setAlYear(e.target.value)} />
              <input className="form-control" placeholder="মোবাইল" value={alMobile} onChange={(e) => setAlMobile(e.target.value)} />
              <input className="form-control" placeholder="বর্তমান পদবি / পেশা" value={alRole} onChange={(e) => setAlRole(e.target.value)} />
              <input className="form-control" placeholder="প্রতিষ্ঠান / কোম্পানি" value={alCompany} onChange={(e) => setAlCompany(e.target.value)} />
              <input className="form-control" placeholder="কর্মস্থল / দেশ" value={alLocation} onChange={(e) => setAlLocation(e.target.value)} />
              <input className="form-control" placeholder="মাসিক আয় (ঐচ্ছিক)" value={alIncome} onChange={(e) => setAlIncome(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary text-xs px-4 py-2">অ্যালামনাই তালিকায় যুক্ত করুন</button>
          </form>

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3 overflow-x-auto">
            <input
              className="form-control max-w-xs"
              placeholder="নাম, রোল বা কোম্পানি দিয়ে খুঁজুন..."
              value={alQuery}
              onChange={(e) => setAlQuery(e.target.value)}
            />
            <BulkSelectBar
              totalCount={filteredAlumni.length}
              selectedCount={alumniSelection.selectedCount}
              allSelected={alumniSelection.allSelected}
              onToggleAll={alumniSelection.toggleAll}
              onClear={alumniSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteAlumni()}
              deleting={bulkDeletingAlumni}
              labelBn="অ্যালামনাই রেকর্ড"
              compact
            />
            {filteredAlumni.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">কোনো অ্যালামনাই তথ্য পাওয়া যায়নি।</p>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব অ্যালামনাই নির্বাচন"
                        checked={alumniSelection.allSelected}
                        onChange={alumniSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                    <th className="py-2 pr-3">রোল ও নাম</th>
                    <th className="py-2 px-3">কোর্স ও বছর</th>
                    <th className="py-2 px-3">কর্মক্ষেত্র ও পদবি</th>
                    <th className="py-2 px-3">লোকেশন</th>
                    <th className="py-2 pl-3 text-right">মুছুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredAlumni.map((a) => (
                    <tr key={a.id} className={alumniSelection.selectedSet.has(a.id) ? 'bg-[#fff5f4]' : ''}>
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`${a.nameBn} নির্বাচন`}
                          checked={alumniSelection.selectedSet.has(a.id)}
                          onChange={() => alumniSelection.toggleOne(a.id)}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pr-3 font-bold">{a.nameBn}<span className="block text-[10px] text-[var(--muted)]">{a.traineeRef}</span></td>
                      <td className="py-2.5 px-3">{a.courseName} ({a.graduationYear})</td>
                      <td className="py-2.5 px-3">{a.currentRole} · {a.companyName || '—'}</td>
                      <td className="py-2.5 px-3">{a.workLocation}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button type="button" onClick={() => void handleDeleteAlumni(a.id)} className="text-[11px] text-red-700 bg-red-50 border border-red-200 px-2 py-1 rounded cursor-pointer">মুছুন</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'email' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleSendEmail(e)} className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">ইমেইল নোটিফিকেশন প্রেরণ ও লগ</h3>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${smtpConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                {smtpConfigured ? 'SMTP সার্ভার সংযুক্ত' : 'লগ/কিউ মোড (SMTP সেট করা নেই)'}
              </span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input className="form-control" type="email" required placeholder="প্রাপকের ইমেইল" value={emTo} onChange={(e) => setEmTo(e.target.value)} />
              <input className="form-control" placeholder="প্রাপকের নাম" value={emName} onChange={(e) => setEmName(e.target.value)} />
              <select className="form-control" value={emType} onChange={(e) => setEmType(e.target.value as EmailLogRecord['eventType'])}>
                <option value="admission_confirm">ভর্তি নিশ্চিতকরণ</option>
                <option value="payment_receipt">পেমেন্ট রিসিট</option>
                <option value="exam_notice">পরীক্ষার নোটিশ</option>
                <option value="manual">সাধারণ / ম্যানুয়াল</option>
              </select>
            </div>
            <input className="form-control" required placeholder="ইমেইলের বিষয় (Subject)" value={emSubject} onChange={(e) => setEmSubject(e.target.value)} />
            <textarea className="form-control min-h-[84px]" required placeholder="বার্তার বিস্তারিত লিখুন..." value={emBody} onChange={(e) => setEmBody(e.target.value)} />
            <button type="submit" className="btn-primary text-xs px-4 py-2">ইমেইল পাঠান / লগ করুন</button>
          </form>

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-2 overflow-x-auto">
            {emailLogs.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">এখনো কোনো ইমেইল লগ নেই।</p>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-3">প্রাপক</th>
                    <th className="py-2 px-3">বিষয়</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3">সময়</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {emailLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-3 font-bold">{l.recipientName}<span className="block text-[10px] text-[var(--muted)]">{l.toEmail}</span></td>
                      <td className="py-2.5 px-3">{l.subject}</td>
                      <td className="py-2.5 px-3 font-bold">{l.status === 'sent' ? 'প্রেরিত' : 'লগ সংরক্ষিত'}</td>
                      <td className="py-2.5 pl-3 text-[var(--muted)]">{new Date(l.createdAt).toLocaleString('bn-BD')}</td>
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
