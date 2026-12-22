import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import { AdminScheduleCalendarModule } from './AdminScheduleCalendarModule';
import type {
  AdmissionBatch,
  ClassRoutineItem,
  CourseItem,
  DuplicateCertRequest,
  EventCalendarItem,
  ExamScheduleItem,
  FacultyMember,
  StudentFeedbackItem,
} from '../../types';

interface AdminOperationsSectionProps {
  token: string;
  courses: CourseItem[];
  batches?: AdmissionBatch[];
  faculty: FacultyMember[];
  onRefreshBatches?: () => Promise<void>;
}

const DAYS = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার'];

export function AdminOperationsSection({
  token,
  courses,
  batches = [],
  faculty,
  onRefreshBatches,
}: AdminOperationsSectionProps) {
  const [tab, setTab] = useState<'calendar' | 'routines' | 'exams' | 'cert_requests' | 'feedback'>('calendar');
  const [routines, setRoutines] = useState<ClassRoutineItem[]>([]);
  const [exams, setExams] = useState<ExamScheduleItem[]>([]);
  const [events, setEvents] = useState<EventCalendarItem[]>([]);
  const [certRequests, setCertRequests] = useState<DuplicateCertRequest[]>([]);
  const [feedback, setFeedback] = useState<StudentFeedbackItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Routine form
  const [rtCourseId, setRtCourseId] = useState(courses[0]?.id || 'driving-auto');
  const [rtBatch, setRtBatch] = useState('সকল ব্যাচ');
  const [rtDay, setRtDay] = useState('রবিবার');
  const [rtStart, setRtStart] = useState('09:00');
  const [rtEnd, setRtEnd] = useState('11:00');
  const [rtSubject, setRtSubject] = useState('');
  const [rtRoom, setRtRoom] = useState('');
  const [rtInstructor, setRtInstructor] = useState('');

  // Exam form
  const [exTitle, setExTitle] = useState('');
  const [exCourseId, setExCourseId] = useState(courses[0]?.id || 'driving-auto');
  const [exBatch, setExBatch] = useState('সকল ব্যাচ');
  const [exType, setExType] = useState<ExamScheduleItem['examType']>('লিখিত');
  const [exDate, setExDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exStart, setExStart] = useState('10:00');
  const [exEnd, setExEnd] = useState('11:30');
  const [exRoom, setExRoom] = useState('হলরুম-১০১');
  const [exTotal, setExTotal] = useState(100);
  const [exPass, setExPass] = useState(40);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [bulkDeletingRoutines, setBulkDeletingRoutines] = useState(false);
  const [bulkDeletingExams, setBulkDeletingExams] = useState(false);

  const visibleRoutineIds = useMemo(() => routines.map((r) => r.id), [routines]);
  const routineSelection = useBulkSelection(visibleRoutineIds);

  const visibleExamIds = useMemo(() => exams.map((ex) => ex.id), [exams]);
  const examSelection = useBulkSelection(visibleExamIds);

  const headers = useCallback(
    () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }),
    [token]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const safeGet = (url: string, fallback: Record<string, unknown>) =>
        fetch(url, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : fallback))
          .catch(() => fallback);
      const [r1, r2, r3, r4, r5] = await Promise.all([
        safeGet('/api/admin/routines', { routines: [] }),
        safeGet('/api/admin/exams', { exams: [] }),
        safeGet('/api/admin/cert-requests', { requests: [] }),
        safeGet('/api/admin/feedback', { feedback: [] }),
        safeGet('/api/admin/events', { events: [] }),
      ]);
      setRoutines((r1 as { routines?: ClassRoutineItem[] }).routines || []);
      setExams((r2 as { exams?: ExamScheduleItem[] }).exams || []);
      setCertRequests((r3 as { requests?: DuplicateCertRequest[] }).requests || []);
      setFeedback((r4 as { feedback?: StudentFeedbackItem[] }).feedback || []);
      setEvents((r5 as { events?: EventCalendarItem[] }).events || []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.id === rtCourseId)) {
      setRtCourseId(courses[0].id);
    }
    if (courses.length > 0 && !courses.some((c) => c.id === exCourseId)) {
      setExCourseId(courses[0].id);
    }
  }, [courses, rtCourseId, exCourseId]);

  async function addRoutine(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/routines', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        courseId: rtCourseId,
        batchTitle: rtBatch,
        dayOfWeek: rtDay,
        startTime: rtStart,
        endTime: rtEnd,
        subject: rtSubject,
        room: rtRoom,
        instructorName: rtInstructor,
      }),
    });
    const json = (await res.json()) as { status: string; routines?: ClassRoutineItem[]; message?: string };
    if (res.ok && json.routines) {
      setRoutines(json.routines);
      setRtSubject('');
      setRtRoom('');
      void Swal.fire({ icon: 'success', title: 'ক্লাস রুটিন যুক্ত হয়েছে', timer: 1300, showConfirmButton: false });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'রুটিন সংরক্ষণ করা যায়নি।' });
    }
  }

  async function deleteRoutine(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'রুটিনটি মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/routines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { routines?: ClassRoutineItem[] };
    if (res.ok && json.routines) setRoutines(json.routines);
  }

  async function handleBulkDeleteRoutines() {
    if (routineSelection.selectedCount === 0) return;
    setBulkDeletingRoutines(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: routineSelection.selectedIds,
        labelBn: 'ক্লাস রুটিন',
        getUrl: (id) => `/api/admin/routines/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        routineSelection.clear();
        await loadAll();
      }
    } finally {
      setBulkDeletingRoutines(false);
    }
  }

  async function addExam(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/exams', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        title: exTitle,
        courseId: exCourseId,
        batchTitle: exBatch,
        examType: exType,
        examDate: exDate,
        startTime: exStart,
        endTime: exEnd,
        room: exRoom,
        totalMarks: exTotal,
        passMarks: exPass,
        published: true,
      }),
    });
    const json = (await res.json()) as { status: string; exams?: ExamScheduleItem[]; message?: string };
    if (res.ok && json.exams) {
      setExams(json.exams);
      setExTitle('');
      void Swal.fire({ icon: 'success', title: 'পরীক্ষার সময়সূচি যুক্ত হয়েছে', timer: 1300, showConfirmButton: false });
    } else {
      void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
    }
  }

  async function deleteExam(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'পরীক্ষার সময়সূচিটি মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/exams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { exams?: ExamScheduleItem[] };
    if (res.ok && json.exams) setExams(json.exams);
  }

  async function handleBulkDeleteExams() {
    if (examSelection.selectedCount === 0) return;
    setBulkDeletingExams(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: examSelection.selectedIds,
        labelBn: 'পরীক্ষার সময়সূচি',
        getUrl: (id) => `/api/admin/exams/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        examSelection.clear();
        await loadAll();
      }
    } finally {
      setBulkDeletingExams(false);
    }
  }

  async function updateCertReq(id: string, status: DuplicateCertRequest['status']) {
    const res = await fetch(`/api/admin/cert-requests/${id}`, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ status }),
    });
    const json = (await res.json()) as { requests?: DuplicateCertRequest[] };
    if (res.ok && json.requests) setCertRequests(json.requests);
  }

  async function replyFeedback(id: string, status: StudentFeedbackItem['status']) {
    const adminReply = replyDrafts[id] || '';
    const res = await fetch(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ status, adminReply }),
    });
    const json = (await res.json()) as { feedback?: StudentFeedbackItem[] };
    if (res.ok && json.feedback) {
      setFeedback(json.feedback);
      void Swal.fire({ icon: 'success', title: 'উত্তর সংরক্ষিত হয়েছে', timer: 1200, showConfirmButton: false });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl w-fit no-print">
        {(
          [
            { id: 'calendar', label: 'ক্যালেন্ডার ও শিডিউল (শিফট)' },
            { id: 'routines', label: `রুটিন তালিকা (${routines.length})` },
            { id: 'exams', label: `পরীক্ষার সময়সূচি (${exams.length})` },
            { id: 'cert_requests', label: `ডুপ্লিকেট সনদ আবেদন (${certRequests.length})` },
            { id: 'feedback', label: `মতামত ও অভিযোগ (${feedback.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors ${
              tab === t.id ? 'bg-[var(--green-900)] text-white shadow-sm' : 'bg-transparent text-[var(--ink)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-xs text-[var(--muted)] no-print">তথ্য লোড হচ্ছে...</p>}

      {tab === 'calendar' && (
        <AdminScheduleCalendarModule
          token={token}
          courses={courses}
          batches={batches}
          faculty={faculty}
          routines={routines}
          exams={exams}
          events={events}
          onRoutinesChange={setRoutines}
          onRefreshBatches={onRefreshBatches}
        />
      )}

      {tab === 'routines' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void addRoutine(e)} className="card-box grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <h3 className="sm:col-span-2 lg:col-span-4 text-sm font-extrabold text-[var(--green-900)]">
              নতুন ক্লাস রুটিন যোগ করুন
            </h3>
            <select className="form-select" value={rtCourseId} onChange={(e) => setRtCourseId(e.target.value)}>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.titleBn}</option>
              ))}
            </select>
            <input className="form-control" placeholder="ব্যাচ (যেমন: ব্যাচ-০১)" value={rtBatch} onChange={(e) => setRtBatch(e.target.value)} />
            <select className="form-select" value={rtDay} onChange={(e) => setRtDay(e.target.value)}>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input className="form-control" required placeholder="বিষয় / মডিউল" value={rtSubject} onChange={(e) => setRtSubject(e.target.value)} />
            <input className="form-control" type="time" value={rtStart} onChange={(e) => setRtStart(e.target.value)} />
            <input className="form-control" type="time" value={rtEnd} onChange={(e) => setRtEnd(e.target.value)} />
            <input className="form-control" placeholder="রুম / ওয়ার্কশপ" value={rtRoom} onChange={(e) => setRtRoom(e.target.value)} />
            <input
              list="facultyNamesList"
              className="form-control"
              placeholder="প্রশিক্ষকের নাম"
              value={rtInstructor}
              onChange={(e) => setRtInstructor(e.target.value)}
            />
            <datalist id="facultyNamesList">
              {faculty.map((f) => <option key={f.id} value={f.nameBn} />)}
            </datalist>
            <button type="submit" className="btn-submit-main sm:col-span-2 lg:col-span-4 py-2.5 text-xs">
              + রুটিন সংরক্ষণ করুন
            </button>
          </form>

          <div className="card-box space-y-3 overflow-x-auto">
            <BulkSelectBar
              totalCount={routines.length}
              selectedCount={routineSelection.selectedCount}
              allSelected={routineSelection.allSelected}
              onToggleAll={routineSelection.toggleAll}
              onClear={routineSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteRoutines()}
              deleting={bulkDeletingRoutines}
              labelBn="ক্লাস রুটিন"
              compact
            />
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="সব রুটিন নির্বাচন"
                      checked={routineSelection.allSelected}
                      onChange={routineSelection.toggleAll}
                      className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                    />
                  </th>
                  <th className="py-2 pr-3">বার ও সময়</th>
                  <th className="py-2 px-3">কোর্স ও ব্যাচ</th>
                  <th className="py-2 px-3">বিষয়</th>
                  <th className="py-2 px-3">রুম ও প্রশিক্ষক</th>
                  <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {routines.map((rt) => (
                  <tr key={rt.id} className={routineSelection.selectedSet.has(rt.id) ? 'bg-[#fff5f4]' : ''}>
                    <td className="py-2.5 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`${rt.subject} নির্বাচন`}
                        checked={routineSelection.selectedSet.has(rt.id)}
                        onChange={() => routineSelection.toggleOne(rt.id)}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 pr-3 font-bold tabular-nums whitespace-nowrap">
                      {rt.dayOfWeek} · {rt.startTime}–{rt.endTime}
                    </td>
                    <td className="py-2.5 px-3">{rt.courseName} ({rt.batchTitle})</td>
                    <td className="py-2.5 px-3 font-semibold">{rt.subject}</td>
                    <td className="py-2.5 px-3 text-[var(--muted)]">{rt.room || '—'} · {rt.instructorName || '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteRoutine(rt.id)}
                        className="px-2.5 py-1 rounded bg-red-50 text-red-700 font-bold border border-red-200 cursor-pointer"
                      >
                        মুছুন
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'exams' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void addExam(e)} className="card-box grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <h3 className="sm:col-span-2 lg:col-span-4 text-sm font-extrabold text-[var(--green-900)]">
              নতুন পরীক্ষা ও সময়সূচি তৈরি করুন
            </h3>
            <input className="form-control sm:col-span-2" required placeholder="পরীক্ষার শিরোনাম (যেমন: চূড়ান্ত ব্যবহারিক পরীক্ষা)" value={exTitle} onChange={(e) => setExTitle(e.target.value)} />
            <select className="form-select" value={exCourseId} onChange={(e) => setExCourseId(e.target.value)}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.titleBn}</option>)}
            </select>
            <select className="form-select" value={exType} onChange={(e) => setExType(e.target.value as ExamScheduleItem['examType'])}>
              {['লিখিত', 'ব্যবহারিক', 'মৌখিক', 'মডেল টেস্ট', 'চূড়ান্ত মূল্যায়ন'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input className="form-control" type="date" required value={exDate} onChange={(e) => setExDate(e.target.value)} />
            <input className="form-control" type="time" value={exStart} onChange={(e) => setExStart(e.target.value)} />
            <input className="form-control" type="time" value={exEnd} onChange={(e) => setExEnd(e.target.value)} />
            <input className="form-control" placeholder="রুম / হল" value={exRoom} onChange={(e) => setExRoom(e.target.value)} />
            <input className="form-control" placeholder="ব্যাচ" value={exBatch} onChange={(e) => setExBatch(e.target.value)} />
            <input className="form-control" type="number" placeholder="পূর্ণমান" value={exTotal} onChange={(e) => setExTotal(Number(e.target.value))} />
            <input className="form-control" type="number" placeholder="পাস নম্বর" value={exPass} onChange={(e) => setExPass(Number(e.target.value))} />
            <button type="submit" className="btn-submit-main py-2.5 text-xs">+ পরীক্ষা প্রকাশ করুন</button>
          </form>

          <div className="card-box space-y-3 overflow-x-auto">
            <BulkSelectBar
              totalCount={exams.length}
              selectedCount={examSelection.selectedCount}
              allSelected={examSelection.allSelected}
              onToggleAll={examSelection.toggleAll}
              onClear={examSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteExams()}
              deleting={bulkDeletingExams}
              labelBn="পরীক্ষার সময়সূচি"
              compact
            />
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="সব পরীক্ষা নির্বাচন"
                      checked={examSelection.allSelected}
                      onChange={examSelection.toggleAll}
                      className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                    />
                  </th>
                  <th className="py-2 pr-3">তারিখ ও সময়</th>
                  <th className="py-2 px-3">শিরোনাম ও ধরন</th>
                  <th className="py-2 px-3">কোর্স ও ব্যাচ</th>
                  <th className="py-2 px-3">পূর্ণমান / পাস</th>
                  <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {exams.map((ex) => (
                  <tr key={ex.id} className={examSelection.selectedSet.has(ex.id) ? 'bg-[#fff5f4]' : ''}>
                    <td className="py-2.5 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`${ex.title} নির্বাচন`}
                        checked={examSelection.selectedSet.has(ex.id)}
                        onChange={() => examSelection.toggleOne(ex.id)}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums font-bold">{ex.examDate} · {ex.startTime}–{ex.endTime}</td>
                    <td className="py-2.5 px-3 font-semibold">{ex.title} ({ex.examType})</td>
                    <td className="py-2.5 px-3">{ex.courseName} · {ex.batchTitle}</td>
                    <td className="py-2.5 px-3 tabular-nums">{ex.totalMarks} / {ex.passMarks}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <button type="button" onClick={() => void deleteExam(ex.id)} className="px-2.5 py-1 rounded bg-red-50 text-red-700 font-bold border border-red-200 cursor-pointer">
                        মুছুন
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'cert_requests' && (
        <div className="card-box overflow-x-auto">
          <h3 className="text-sm font-extrabold text-[var(--green-900)] mb-3">
            ডুপ্লিকেট সনদপত্রের আবেদনসমূহ
          </h3>
          {certRequests.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">কোনো ডুপ্লিকেট সনদ আবেদন নেই।</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3">সনদ ও রোল</th>
                  <th className="py-2 px-3">শিক্ষার্থী</th>
                  <th className="py-2 px-3">কারণ</th>
                  <th className="py-2 px-3">অবস্থা</th>
                  <th className="py-2 pl-3 text-right">সিদ্ধান্ত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {certRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-bold tabular-nums">{r.certNo}<br /><span className="text-[var(--muted)]">{r.traineeRef}</span></td>
                    <td className="py-2.5 px-3">{r.studentNameBn}<br /><span className="text-[var(--muted)] tabular-nums">{r.mobile}</span></td>
                    <td className="py-2.5 px-3">{r.reason}</td>
                    <td className="py-2.5 px-3 font-bold">{r.status}</td>
                    <td className="py-2.5 pl-3 text-right space-x-1">
                      <button type="button" onClick={() => void updateCertReq(r.id, 'অনুমোদিত')} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold cursor-pointer">অনুমোদন</button>
                      <button type="button" onClick={() => void updateCertReq(r.id, 'ইস্যুকৃত')} className="px-2 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold cursor-pointer">ইস্যুকৃত</button>
                      <button type="button" onClick={() => void updateCertReq(r.id, 'প্রত্যাখ্যাত')} className="px-2 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer">বাতিল</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="space-y-3">
          {feedback.length === 0 ? (
            <div className="card-box text-center text-xs text-[var(--muted)] py-8">এখনো কোনো মতামত বা অভিযোগ জমা পড়েনি।</div>
          ) : (
            feedback.map((f) => (
              <div key={f.id} className="card-box space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-[var(--green-700)]">{f.category} {f.rating ? `· ${'★'.repeat(f.rating)}` : ''}</span>
                    <h4 className="text-sm font-extrabold text-[var(--ink)]">{f.subject}</h4>
                    <p className="text-xs text-[var(--muted)]">{f.studentNameBn} ({f.mobile}) · অবস্থা: <strong>{f.status}</strong></p>
                  </div>
                </div>
                <p className="text-xs text-[#374151] bg-[var(--paper)] p-3 rounded-lg">{f.message}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    className="form-control flex-1 text-xs"
                    placeholder="অ্যাডমিনের উত্তর লিখুন..."
                    value={replyDrafts[f.id] ?? f.adminReply ?? ''}
                    onChange={(e) => setReplyDrafts((p) => ({ ...p, [f.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => void replyFeedback(f.id, 'সমাধানকৃত')}
                    className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                  >
                    উত্তর ও সমাধান চিহ্নিত করুন
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
