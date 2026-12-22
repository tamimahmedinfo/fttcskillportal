import { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import type {
  AdmissionBatch,
  ClassRoutineItem,
  CourseItem,
  EventCalendarItem,
  ExamScheduleItem,
  FacultyMember,
} from '../../types';
import {
  ALL_DAYS_BN,
  DEFAULT_SHIFT_NAMES,
  MONTH_NAMES_BN,
  SHIFT_PRESETS,
  WORK_DAYS_BN,
  buildMonthGrid,
  detectScheduleConflicts,
  downloadScheduleCsv,
  getLocalIsoDate,
  getShiftStyle,
  inferShiftFromTime,
  normalizeDateIso,
  normalizeShiftKey,
  sortRoutinesByTime,
  toBnDigits,
} from '../../utils/scheduleCalendar';

interface AdminScheduleCalendarModuleProps {
  token: string;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  faculty: FacultyMember[];
  routines: ClassRoutineItem[];
  exams: ExamScheduleItem[];
  events: EventCalendarItem[];
  onRoutinesChange: (next: ClassRoutineItem[]) => void;
  onRefreshBatches?: () => Promise<void>;
}

type ScheduleView = 'weekly' | 'monthly' | 'shifts';

interface RoutineFormState {
  editingId: string | null;
  courseId: string;
  batchId: string;
  batchTitle: string;
  shift: string;
  dayOfWeek: string;
  multiDays: string[];
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  instructorName: string;
  notes: string;
}

export function AdminScheduleCalendarModule({
  token,
  courses,
  batches,
  faculty,
  routines,
  exams,
  events,
  onRoutinesChange,
  onRefreshBatches,
}: AdminScheduleCalendarModuleProps) {
  const [view, setView] = useState<ScheduleView>('weekly');
  const [includeFriday, setIncludeFriday] = useState(false);

  // Filters
  const [courseFilter, setCourseFilter] = useState('সব');
  const [batchFilter, setBatchFilter] = useState('সব');
  const [shiftFilter, setShiftFilter] = useState('সব');
  const [instructorFilter, setInstructorFilter] = useState('সব');
  const [searchQuery, setSearchQuery] = useState('');

  // Monthly calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState(() => getLocalIsoDate(new Date()));

  // Drag & Drop state (weekly grid)
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCell, setDragOverCell] = useState<string | null>(null);

  // Routine Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<RoutineFormState>({
    editingId: null,
    courseId: courses[0]?.id || '',
    batchId: '',
    batchTitle: 'সকল ব্যাচ',
    shift: 'সকাল',
    dayOfWeek: 'রবিবার',
    multiDays: ['রবিবার'],
    startTime: '09:00',
    endTime: '11:00',
    subject: '',
    room: '',
    instructorName: '',
    notes: '',
  });

  // Inline Batch Shift Manager drafts
  const [shiftDrafts, setShiftDrafts] = useState<Record<string, string[]>>({});
  const [customShiftText, setCustomShiftText] = useState<Record<string, string>>({});
  const [savingBatchId, setSavingBatchId] = useState<string | null>(null);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  });

  const daysToShow = useMemo(
    () => (includeFriday ? [...ALL_DAYS_BN] : [...WORK_DAYS_BN]),
    [includeFriday]
  );

  // Distinct options for filter dropdowns
  const batchFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of batches) {
      map.set(b.title, b.title);
    }
    for (const r of routines) {
      if (r.batchTitle) map.set(r.batchTitle, r.batchTitle);
    }
    return Array.from(map.values());
  }, [batches, routines]);

  const instructorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const f of faculty) if (f.nameBn) set.add(f.nameBn);
    for (const r of routines) if (r.instructorName) set.add(r.instructorName);
    return Array.from(set);
  }, [faculty, routines]);

  const allShiftKeys = useMemo(() => {
    const set = new Set<string>(DEFAULT_SHIFT_NAMES);
    for (const r of routines) {
      if (r.shift) set.add(normalizeShiftKey(r.shift));
    }
    for (const b of batches) {
      if (Array.isArray(b.shifts)) {
        for (const s of b.shifts) {
          if (s.trim()) set.add(normalizeShiftKey(s));
        }
      }
    }
    return Array.from(set);
  }, [routines, batches]);

  // Filtered routines
  const filteredRoutines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortRoutinesByTime(
      routines.filter((r) => {
        if (courseFilter !== 'সব' && r.courseId !== courseFilter) return false;
        if (batchFilter !== 'সব' && r.batchTitle !== batchFilter) return false;
        if (shiftFilter !== 'সব' && normalizeShiftKey(r.shift) !== shiftFilter) return false;
        if (instructorFilter !== 'সব' && r.instructorName !== instructorFilter) return false;
        if (q) {
          const hay = `${r.subject} ${r.courseName} ${r.batchTitle} ${r.room} ${r.instructorName} ${r.shift}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
    );
  }, [routines, courseFilter, batchFilter, shiftFilter, instructorFilter, searchQuery]);

  // Conflict detection on FULL routines list (so filtered views still warn accurately)
  const allConflicts = useMemo(() => detectScheduleConflicts(routines), [routines]);
  const conflictRoutineIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of allConflicts) {
      set.add(c.first.id);
      set.add(c.second.id);
    }
    return set;
  }, [allConflicts]);

  // Monthly Calendar cells & date-indexed items
  const monthCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);

  const calendarMetaByIso = useMemo(() => {
    const map = new Map<
      string,
      {
        exams: ExamScheduleItem[];
        events: EventCalendarItem[];
        batchStarts: AdmissionBatch[];
        batchDeadlines: AdmissionBatch[];
        batchExams: AdmissionBatch[];
      }
    >();
    const ensure = (iso: string) => {
      if (!map.has(iso)) {
        map.set(iso, {
          exams: [],
          events: [],
          batchStarts: [],
          batchDeadlines: [],
          batchExams: [],
        });
      }
      return map.get(iso)!;
    };

    for (const ex of exams) {
      const iso = normalizeDateIso(ex.examDate);
      if (iso) ensure(iso).exams.push(ex);
    }
    for (const ev of events) {
      const iso = normalizeDateIso(ev.eventDate);
      if (iso) ensure(iso).events.push(ev);
    }
    for (const b of batches) {
      const sIso = normalizeDateIso(b.applicationStart);
      if (sIso) ensure(sIso).batchStarts.push(b);
      const dIso = normalizeDateIso(b.applicationDeadline);
      if (dIso) ensure(dIso).batchDeadlines.push(b);
      const eIso = normalizeDateIso(b.examDate);
      if (eIso) ensure(eIso).batchExams.push(b);
    }
    return map;
  }, [exams, events, batches]);

  const selectedCell = useMemo(() => {
    const fromGrid = monthCells.find((c) => c.iso === selectedIso);
    if (fromGrid) return fromGrid;
    const d = new Date(selectedIso + 'T00:00:00');
    const jsDay = Number.isNaN(d.getTime()) ? 0 : d.getDay();
    const dayNames = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
    return {
      iso: selectedIso,
      date: d,
      dayNum: Number.isNaN(d.getTime()) ? 1 : d.getDate(),
      dayNameBn: dayNames[jsDay],
      inMonth: true,
      isToday: selectedIso === getLocalIsoDate(new Date()),
      isFriday: jsDay === 5,
    };
  }, [monthCells, selectedIso]);

  const selectedDayRoutines = useMemo(
    () => filteredRoutines.filter((r) => r.dayOfWeek === selectedCell.dayNameBn),
    [filteredRoutines, selectedCell.dayNameBn]
  );

  const selectedDayMeta = calendarMetaByIso.get(selectedIso) || {
    exams: [],
    events: [],
    batchStarts: [],
    batchDeadlines: [],
    batchExams: [],
  };

  const monthExamAndEventCount = useMemo(() => {
    let count = 0;
    const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-`;
    for (const [iso, meta] of calendarMetaByIso.entries()) {
      if (iso.startsWith(prefix)) {
        count += meta.exams.length + meta.events.length + meta.batchExams.length;
      }
    }
    return count;
  }, [calendarMetaByIso, calYear, calMonth]);

  // Modal helpers
  function openCreateModal(prefill?: {
    dayOfWeek?: string;
    shift?: string;
    courseId?: string;
    batchId?: string;
    batchTitle?: string;
  }) {
    const shiftKey = prefill?.shift ? normalizeShiftKey(prefill.shift) : 'সকাল';
    const preset = SHIFT_PRESETS.find((p) => p.id === shiftKey);
    const chosenDay = prefill?.dayOfWeek || 'রবিবার';
    const chosenCourseId =
      prefill?.courseId ||
      (courseFilter !== 'সব' ? courseFilter : courses[0]?.id || '');
    const matchingBatch = prefill?.batchId
      ? batches.find((b) => b.id === prefill.batchId)
      : batches.find((b) => b.courseId === chosenCourseId);
    setForm({
      editingId: null,
      courseId: chosenCourseId,
      batchId: prefill?.batchId ?? matchingBatch?.id ?? '',
      batchTitle: prefill?.batchTitle ?? matchingBatch?.title ?? 'সকল ব্যাচ',
      shift: prefill?.shift || shiftKey,
      dayOfWeek: chosenDay,
      multiDays: [chosenDay],
      startTime: preset?.defaultStart || '09:00',
      endTime: preset?.defaultEnd || '11:00',
      subject: '',
      room: '',
      instructorName: '',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEditModal(rt: ClassRoutineItem) {
    setForm({
      editingId: rt.id,
      courseId: rt.courseId,
      batchId: rt.batchId || '',
      batchTitle: rt.batchTitle || 'সকল ব্যাচ',
      shift: rt.shift || inferShiftFromTime(rt.startTime),
      dayOfWeek: rt.dayOfWeek,
      multiDays: [rt.dayOfWeek],
      startTime: rt.startTime || '09:00',
      endTime: rt.endTime || '11:00',
      subject: rt.subject,
      room: rt.room || '',
      instructorName: rt.instructorName || '',
      notes: rt.notes || '',
    });
    setModalOpen(true);
  }

  function openDuplicateModal(rt: ClassRoutineItem) {
    const nextDayIdx = (ALL_DAYS_BN.indexOf(rt.dayOfWeek as (typeof ALL_DAYS_BN)[number]) + 1) % WORK_DAYS_BN.length;
    const nextDay = WORK_DAYS_BN[nextDayIdx] || 'সোমবার';
    setForm({
      editingId: null,
      courseId: rt.courseId,
      batchId: rt.batchId || '',
      batchTitle: rt.batchTitle || 'সকল ব্যাচ',
      shift: rt.shift || 'সকাল',
      dayOfWeek: nextDay,
      multiDays: [nextDay],
      startTime: rt.startTime || '09:00',
      endTime: rt.endTime || '11:00',
      subject: rt.subject,
      room: rt.room || '',
      instructorName: rt.instructorName || '',
      notes: rt.notes || '',
    });
    setModalOpen(true);
  }

  function handleFormCourseChange(nextCourseId: string) {
    const firstBatch = batches.find((b) => b.courseId === nextCourseId);
    const firstShift = firstBatch?.shifts?.[0] || form.shift;
    setForm((prev) => ({
      ...prev,
      courseId: nextCourseId,
      batchId: firstBatch?.id || '',
      batchTitle: firstBatch?.title || 'সকল ব্যাচ',
      shift: firstShift,
    }));
  }

  function handleFormBatchChange(nextBatchId: string) {
    if (!nextBatchId) {
      setForm((prev) => ({ ...prev, batchId: '', batchTitle: 'সকল ব্যাচ' }));
      return;
    }
    const found = batches.find((b) => b.id === nextBatchId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      batchId: found.id,
      batchTitle: found.title,
      shift: found.shifts?.[0] || prev.shift,
    }));
  }

  function handleFormShiftChange(nextShift: string) {
    const preset = SHIFT_PRESETS.find((p) => p.id === normalizeShiftKey(nextShift));
    setForm((prev) => ({
      ...prev,
      shift: nextShift,
      startTime: !prev.editingId && preset ? preset.defaultStart : prev.startTime,
      endTime: !prev.editingId && preset ? preset.defaultEnd : prev.endTime,
    }));
  }

  function toggleMultiDay(day: string) {
    setForm((prev) => {
      const exists = prev.multiDays.includes(day);
      const next = exists
        ? prev.multiDays.filter((d) => d !== day)
        : [...prev.multiDays, day];
      return {
        ...prev,
        multiDays: next,
        dayOfWeek: next[0] || prev.dayOfWeek,
      };
    });
  }

  // Inline live conflict check inside the modal
  const modalConflicts = useMemo(() => {
    if (!modalOpen || !form.startTime) return [];
    const days = form.editingId ? [form.dayOfWeek] : form.multiDays;
    const courseName = courses.find((c) => c.id === form.courseId)?.titleBn || form.courseId;
    const fakeItems: ClassRoutineItem[] = days.map((day, idx) => ({
      id: form.editingId || `__preview-${idx}`,
      courseId: form.courseId,
      courseName,
      batchId: form.batchId || undefined,
      batchTitle: form.batchTitle || 'সকল ব্যাচ',
      shift: form.shift || 'সকাল',
      dayOfWeek: day,
      startTime: form.startTime,
      endTime: form.endTime,
      subject: form.subject || 'নতুন ক্লাস',
      room: form.room,
      instructorName: form.instructorName,
      createdAt: '',
    }));
    const pool = form.editingId
      ? routines.filter((r) => r.id !== form.editingId)
      : routines;
    return detectScheduleConflicts([...fakeItems, ...pool]).filter((c) =>
      fakeItems.some((f) => f.id === c.first.id || f.id === c.second.id)
    );
  }, [modalOpen, form, courses, routines]);

  async function handleSaveRoutine(e: React.FormEvent) {
    e.preventDefault();
    if (!form.courseId || !form.subject.trim() || !form.startTime) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'কোর্স, বিষয় এবং শুরুর সময় প্রদান করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (!form.editingId && form.multiDays.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'বার নির্বাচন করুন',
        text: 'অন্তত একটি বার নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const courseName = courses.find((c) => c.id === form.courseId)?.titleBn || form.courseId;
    setSaving(true);
    try {
      if (form.editingId) {
        const res = await fetch(
          `/api/admin/routines/${encodeURIComponent(form.editingId)}`,
          {
            method: 'PATCH',
            headers: authHeaders(),
            body: JSON.stringify({
              courseId: form.courseId,
              courseName,
              batchId: form.batchId || '',
              batchTitle: form.batchTitle.trim() || 'সকল ব্যাচ',
              shift: form.shift.trim() || 'সকাল',
              dayOfWeek: form.dayOfWeek,
              startTime: form.startTime,
              endTime: form.endTime,
              subject: form.subject.trim(),
              room: form.room.trim(),
              instructorName: form.instructorName.trim(),
              notes: form.notes.trim(),
            }),
          }
        );
        const json = (await res.json()) as {
          status?: string;
          routines?: ClassRoutineItem[];
          message?: string;
        };
        if (!res.ok || !json.routines) {
          await Swal.fire({
            icon: 'error',
            title: 'আপডেট ব্যর্থ',
            text: json.message || 'রুটিন আপডেট করা যায়নি।',
          });
          return;
        }
        onRoutinesChange(json.routines);
        setModalOpen(false);
        await Swal.fire({
          icon: 'success',
          title: 'রুটিন হালনাগাদ হয়েছে',
          timer: 1300,
          showConfirmButton: false,
        });
      } else if (form.multiDays.length === 1) {
        const res = await fetch('/api/admin/routines', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            courseId: form.courseId,
            courseName,
            batchId: form.batchId || undefined,
            batchTitle: form.batchTitle.trim() || 'সকল ব্যাচ',
            shift: form.shift.trim() || 'সকাল',
            dayOfWeek: form.multiDays[0],
            startTime: form.startTime,
            endTime: form.endTime,
            subject: form.subject.trim(),
            room: form.room.trim(),
            instructorName: form.instructorName.trim(),
            notes: form.notes.trim() || undefined,
          }),
        });
        const json = (await res.json()) as {
          status?: string;
          routines?: ClassRoutineItem[];
          message?: string;
        };
        if (!res.ok || !json.routines) {
          await Swal.fire({
            icon: 'error',
            title: 'ব্যর্থ',
            text: json.message || 'রুটিন সংরক্ষণ করা যায়নি।',
          });
          return;
        }
        onRoutinesChange(json.routines);
        setModalOpen(false);
        await Swal.fire({
          icon: 'success',
          title: 'নতুন ক্লাস রুটিন যুক্ত হয়েছে',
          timer: 1300,
          showConfirmButton: false,
        });
      } else {
        const items = form.multiDays.map((day) => ({
          courseId: form.courseId,
          courseName,
          batchId: form.batchId || undefined,
          batchTitle: form.batchTitle.trim() || 'সকল ব্যাচ',
          shift: form.shift.trim() || 'সকাল',
          dayOfWeek: day,
          startTime: form.startTime,
          endTime: form.endTime,
          subject: form.subject.trim(),
          room: form.room.trim(),
          instructorName: form.instructorName.trim(),
          notes: form.notes.trim() || undefined,
        }));
        const res = await fetch('/api/admin/routines/bulk', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ items }),
        });
        const json = (await res.json()) as {
          status?: string;
          createdCount?: number;
          routines?: ClassRoutineItem[];
          message?: string;
        };
        if (!res.ok || !json.routines) {
          await Swal.fire({
            icon: 'error',
            title: 'ব্যর্থ',
            text: json.message || 'রুটিন সংরক্ষণ করা যায়নি।',
          });
          return;
        }
        onRoutinesChange(json.routines);
        setModalOpen(false);
        await Swal.fire({
          icon: 'success',
          title: `${toBnDigits(json.createdCount || items.length)}টি ক্লাস স্লট যুক্ত হয়েছে`,
          timer: 1500,
          showConfirmButton: false,
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRoutine(rt: ClassRoutineItem) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ক্লাস স্লটটি মুছে ফেলবেন?',
      text: `${rt.dayOfWeek} (${rt.startTime}) · ${rt.subject}`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/routines/${encodeURIComponent(rt.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { routines?: ClassRoutineItem[] };
    if (res.ok && json.routines) {
      onRoutinesChange(json.routines);
      setModalOpen(false);
    }
  }

  // Drag & Drop move between Day × Shift cells
  async function handleDropIntoCell(targetDay: string, targetShift: string) {
    setDragOverCell(null);
    const id = draggingId;
    setDraggingId(null);
    if (!id) return;
    const item = routines.find((r) => r.id === id);
    if (!item) return;
    if (item.dayOfWeek === targetDay && normalizeShiftKey(item.shift) === targetShift) {
      return;
    }
    const preset = SHIFT_PRESETS.find((p) => p.id === targetShift);
    const shiftChanged = normalizeShiftKey(item.shift) !== targetShift;
    const nextStart = shiftChanged && preset ? preset.defaultStart : item.startTime;
    const nextEnd = shiftChanged && preset ? preset.defaultEnd : item.endTime;

    const optimistic = routines.map((r) =>
      r.id === id
        ? { ...r, dayOfWeek: targetDay, shift: targetShift, startTime: nextStart, endTime: nextEnd }
        : r
    );
    onRoutinesChange(optimistic);

    try {
      const res = await fetch(`/api/admin/routines/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          dayOfWeek: targetDay,
          shift: targetShift,
          startTime: nextStart,
          endTime: nextEnd,
        }),
      });
      const json = (await res.json()) as { routines?: ClassRoutineItem[] };
      if (res.ok && json.routines) {
        onRoutinesChange(json.routines);
      } else {
        onRoutinesChange(routines);
      }
    } catch {
      onRoutinesChange(routines);
    }
  }

  // Batch Shift Manager handlers
  function getBatchShifts(batch: AdmissionBatch): string[] {
    if (shiftDrafts[batch.id] !== undefined) return shiftDrafts[batch.id];
    return Array.isArray(batch.shifts) ? batch.shifts : [];
  }

  function toggleBatchShiftPreset(batch: AdmissionBatch, shiftName: string) {
    const current = getBatchShifts(batch);
    const exists = current.includes(shiftName);
    const next = exists ? current.filter((s) => s !== shiftName) : [...current, shiftName];
    setShiftDrafts((prev) => ({ ...prev, [batch.id]: next }));
  }

  function addCustomBatchShift(batch: AdmissionBatch) {
    const raw = (customShiftText[batch.id] || '').trim();
    if (!raw) return;
    const current = getBatchShifts(batch);
    if (!current.includes(raw)) {
      setShiftDrafts((prev) => ({ ...prev, [batch.id]: [...current, raw] }));
    }
    setCustomShiftText((prev) => ({ ...prev, [batch.id]: '' }));
  }

  function removeBatchShift(batch: AdmissionBatch, shiftName: string) {
    const current = getBatchShifts(batch);
    setShiftDrafts((prev) => ({ ...prev, [batch.id]: current.filter((s) => s !== shiftName) }));
  }

  async function saveBatchShifts(batch: AdmissionBatch) {
    const nextShifts = getBatchShifts(batch);
    setSavingBatchId(batch.id);
    try {
      const res = await fetch(`/api/admin/batches/${encodeURIComponent(batch.id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ shifts: nextShifts }),
      });
      const json = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || json.status !== 'success') {
        await Swal.fire({
          icon: 'error',
          title: 'সংরক্ষণ ব্যর্থ',
          text: json.message || 'ব্যাচের শিফট আপডেট করা যায়নি।',
        });
        return;
      }
      setShiftDrafts((prev) => {
        const copy = { ...prev };
        delete copy[batch.id];
        return copy;
      });
      if (onRefreshBatches) {
        await onRefreshBatches();
      }
      await Swal.fire({
        icon: 'success',
        title: `"${batch.title}" এর শিফট সংরক্ষিত হয়েছে`,
        timer: 1400,
        showConfirmButton: false,
      });
    } finally {
      setSavingBatchId(null);
    }
  }

  function changeMonth(delta: number) {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  }

  function jumpToToday() {
    const t = new Date();
    setCalYear(t.getFullYear());
    setCalMonth(t.getMonth());
    setSelectedIso(getLocalIsoDate(t));
  }

  const courseBatchesForForm = useMemo(
    () => batches.filter((b) => b.courseId === form.courseId),
    [batches, form.courseId]
  );

  const selectedBatchForForm = useMemo(
    () => batches.find((b) => b.id === form.batchId),
    [batches, form.batchId]
  );

  const suggestedShiftsForForm = useMemo(() => {
    const list = new Set<string>(DEFAULT_SHIFT_NAMES);
    if (selectedBatchForForm?.shifts) {
      for (const s of selectedBatchForForm.shifts) {
        if (s.trim()) list.add(s.trim());
      }
    }
    return Array.from(list);
  }, [selectedBatchForForm]);

  const activeFiltersCount =
    (courseFilter !== 'সব' ? 1 : 0) +
    (batchFilter !== 'সব' ? 1 : 0) +
    (shiftFilter !== 'সব' ? 1 : 0) +
    (instructorFilter !== 'সব' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Print-Only Formal Header */}
      <div className="hidden print:block text-center border-b-2 border-[var(--green-900)] pb-3 mb-4">
        <h1 className="text-lg font-extrabold text-[var(--green-900)]">
          ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র (ফেঞ্চুগঞ্জ টিটিসি), সিলেট-৩১১৬
        </h1>
        <p className="text-xs font-semibold text-gray-700">
          সাপ্তাহিক ক্লাস রুটিন ও শিফট সময়সূচি
          {courseFilter !== 'সব'
            ? ` · কোর্স: ${courses.find((c) => c.id === courseFilter)?.titleBn || courseFilter}`
            : ''}
          {batchFilter !== 'সব' ? ` · ব্যাচ: ${batchFilter}` : ''}
          {shiftFilter !== 'সব' ? ` · শিফট: ${shiftFilter}` : ''}
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট ক্লাস স্লট</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {toBnDigits(routines.length)}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সক্রিয় ব্যাচ</p>
          <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
            {toBnDigits(batches.length)}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সময়সূচি সংঘাত</p>
          <p
            className={`text-2xl font-extrabold tabular-nums mt-1 ${
              allConflicts.length > 0 ? 'text-[var(--bad)]' : 'text-[var(--ok)]'
            }`}
          >
            {toBnDigits(allConflicts.length)}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">
            {MONTH_NAMES_BN[calMonth]}ের পরীক্ষা ও ইভেন্ট
          </p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {toBnDigits(monthExamAndEventCount)}
          </p>
        </div>
      </div>

      {/* Conflict Alert Banner */}
      {allConflicts.length > 0 && (
        <div className="rounded-xl border border-[#f4c3bd] bg-[var(--bad-bg)] p-3.5 space-y-2 no-print">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[var(--bad)] flex items-center gap-1.5">
              <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
              <span>
                সময়সূচিতে {toBnDigits(allConflicts.length)}টি সংঘাত (Conflict) শনাক্ত হয়েছে
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            {allConflicts.slice(0, 4).map((cf) => (
              <div
                key={cf.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/85 rounded-lg px-3 py-1.5 border border-[#f4c3bd]"
              >
                <span className="text-[var(--ink)]">
                  <strong>{cf.dayOfWeek}</strong> · {cf.reasonBn}:{' '}
                  <span className="font-semibold">
                    {cf.first.subject} ({cf.first.startTime}–{cf.first.endTime})
                  </span>{' '}
                  এবং{' '}
                  <span className="font-semibold">
                    {cf.second.subject} ({cf.second.startTime}–{cf.second.endTime})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => openEditModal(cf.second)}
                  className="px-2.5 py-1 rounded bg-[var(--bad)] text-white text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap"
                >
                  সংশোধন করুন
                </button>
              </div>
            ))}
            {allConflicts.length > 4 && (
              <p className="text-[11px] text-[var(--bad)] font-semibold">
                আরও {toBnDigits(allConflicts.length - 4)}টি সংঘাত রয়েছে — লাল চিহ্নিত স্লটগুলো
                পরীক্ষা করুন।
              </p>
            )}
          </div>
        </div>
      )}

      {/* Toolbar: View Switcher + Actions + Filters */}
      <section className="card-box space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-[#eef1ec] p-1 rounded-xl border border-[var(--line)]">
            {(
              [
                { id: 'weekly', icon: 'bi-grid-3x3-gap-fill', label: 'সাপ্তাহিক রুটিন' },
                { id: 'monthly', icon: 'bi-calendar3', label: 'মাসিক ক্যালেন্ডার' },
                { id: 'shifts', icon: 'bi-clock-history', label: `ব্যাচ শিফট (${batches.length})` },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-extrabold border-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  view === v.id
                    ? 'bg-white text-[var(--green-900)] shadow-sm'
                    : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <i className={`bi ${v.icon}`} aria-hidden="true"></i>
                <span>{v.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-plus-lg" aria-hidden="true"></i>
              <span>নতুন ক্লাস / রুটিন</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadScheduleCsv('fenchuganjttc-class-routine.csv', filteredRoutines)
              }
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-filetype-csv" aria-hidden="true"></i>
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setView('weekly');
                setTimeout(() => window.print(), 100);
              }}
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-printer-fill" aria-hidden="true"></i>
              <span>প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Filter Row */}
        {view !== 'shifts' && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-[#eef1ec]">
            <select
              aria-label="কোর্স ফিল্টার"
              className="form-select text-xs min-h-[38px]"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="সব">সকল কোর্স</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleBn}
                </option>
              ))}
            </select>
            <select
              aria-label="ব্যাচ ফিল্টার"
              className="form-select text-xs min-h-[38px]"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
            >
              <option value="সব">সকল ব্যাচ</option>
              {batchFilterOptions.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
            <select
              aria-label="শিফট ফিল্টার"
              className="form-select text-xs min-h-[38px]"
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
            >
              <option value="সব">সকল শিফট</option>
              {allShiftKeys.map((sh) => (
                <option key={sh} value={sh}>
                  {sh}
                </option>
              ))}
            </select>
            <select
              aria-label="প্রশিক্ষক ফিল্টার"
              className="form-select text-xs min-h-[38px]"
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
            >
              <option value="সব">সকল প্রশিক্ষক</option>
              {instructorOptions.map((ins) => (
                <option key={ins} value={ins}>
                  {ins}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="বিষয় বা রুম খুঁজুন..."
              className="form-control text-xs min-h-[38px]"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="flex items-center justify-between gap-2 px-1">
              <label className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--muted)] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includeFriday}
                  onChange={(e) => setIncludeFriday(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--green-900)]"
                />
                <span>শুক্রবারসহ</span>
              </label>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCourseFilter('সব');
                    setBatchFilter('সব');
                    setShiftFilter('সব');
                    setInstructorFilter('সব');
                    setSearchQuery('');
                  }}
                  className="text-[11px] font-bold text-[var(--bad)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  রিসেট
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ============ VIEW 1: WEEKLY TIMETABLE GRID (DRAG & DROP) ============ */}
      {view === 'weekly' && (
        <section className="card-box space-y-3 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <p className="text-xs text-[var(--muted)]">
              <i className="bi bi-arrows-move mr-1" aria-hidden="true"></i>
              যেকোনো ক্লাস কার্ড <strong>টেনে (Drag &amp; Drop)</strong> অন্য বার বা শিফটে সরিয়ে
              নিন, অথবা খালি ঘরে <strong>+ যোগ</strong> বাটনে ক্লিক করুন।
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {SHIFT_PRESETS.map((p) => (
                <span
                  key={p.id}
                  className={`px-2 py-0.5 rounded border ${p.badgeClass}`}
                >
                  {p.id}
                </span>
              ))}
            </div>
          </div>

          <div className="min-w-[820px]">
            <table className="w-full border-collapse table-fixed text-xs">
              <thead>
                <tr className="bg-[var(--green-900)] text-white">
                  <th className="w-28 p-2.5 text-left border border-[#1a5241]">শিফট / সময়</th>
                  {daysToShow.map((day) => (
                    <th key={day} className="p-2.5 text-center border border-[#1a5241] font-extrabold">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allShiftKeys.map((shiftKey) => {
                  const preset = SHIFT_PRESETS.find((p) => p.id === shiftKey);
                  return (
                    <tr key={shiftKey} className="align-top">
                      <td className="p-2.5 bg-[#f4f7f4] border border-[var(--line)]">
                        <p className="font-extrabold text-[var(--green-900)]">{shiftKey}</p>
                        {preset && (
                          <p className="text-[10.5px] text-[var(--muted)] tabular-nums mt-0.5">
                            {preset.rangeLabel}
                          </p>
                        )}
                      </td>
                      {daysToShow.map((day) => {
                        const cellKey = `${day}::${shiftKey}`;
                        const cellItems = filteredRoutines.filter(
                          (r) =>
                            r.dayOfWeek === day &&
                            normalizeShiftKey(r.shift) === shiftKey
                        );
                        const isOver = dragOverCell === cellKey;
                        return (
                          <td
                            key={cellKey}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverCell !== cellKey) setDragOverCell(cellKey);
                            }}
                            onDragLeave={() => {
                              if (dragOverCell === cellKey) setDragOverCell(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              void handleDropIntoCell(day, shiftKey);
                            }}
                            className={`p-1.5 border border-[var(--line)] min-h-[100px] transition-colors ${
                              isOver
                                ? 'bg-[#dff2e7] ring-2 ring-inset ring-[var(--green-700)]'
                                : day === 'শুক্রবার'
                                  ? 'bg-[#fafafa]'
                                  : 'bg-white'
                            }`}
                          >
                            <div className="space-y-1.5 min-h-[82px] flex flex-col">
                              {cellItems.map((rt) => {
                                const style = getShiftStyle(rt.shift);
                                const hasConflict = conflictRoutineIds.has(rt.id);
                                return (
                                  <div
                                    key={rt.id}
                                    draggable
                                    onDragStart={() => setDraggingId(rt.id)}
                                    onDragEnd={() => {
                                      setDraggingId(null);
                                      setDragOverCell(null);
                                    }}
                                    onClick={() => openEditModal(rt)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openEditModal(rt);
                                      }
                                    }}
                                    className={`group rounded-lg border border-l-[3px] p-2 cursor-grab active:cursor-grabbing transition-shadow hover:shadow-sm ${
                                      hasConflict
                                        ? 'border-[#f4c3bd] border-l-[var(--bad)] bg-[#fff5f4]'
                                        : `border-[var(--line)] ${style.borderClass} bg-[#fafcf9] hover:bg-white`
                                    } ${draggingId === rt.id ? 'opacity-45' : ''}`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-[10.5px] font-extrabold text-[var(--green-900)] tabular-nums">
                                        {rt.startTime}–{rt.endTime || '—'}
                                      </span>
                                      {hasConflict && (
                                        <i
                                          className="bi bi-exclamation-triangle-fill text-[11px] text-[var(--bad)]"
                                          title="সময়সূচি সংঘাত রয়েছে"
                                          aria-label="সময়সূচি সংঘাত"
                                        ></i>
                                      )}
                                    </div>
                                    <p className="font-extrabold text-[11.5px] text-[var(--ink)] leading-snug mt-0.5 line-clamp-2">
                                      {rt.subject}
                                    </p>
                                    <p className="text-[10.5px] text-[var(--muted)] leading-tight mt-0.5 truncate">
                                      {rt.batchTitle} · {rt.courseName}
                                    </p>
                                    <p className="text-[10px] text-[#55635a] mt-0.5 truncate">
                                      {rt.room || 'রুম নির্ধারিত নয়'}
                                      {rt.instructorName ? ` · ${rt.instructorName}` : ''}
                                    </p>
                                  </div>
                                );
                              })}

                              <button
                                type="button"
                                onClick={() =>
                                  openCreateModal({ dayOfWeek: day, shift: shiftKey })
                                }
                                className="mt-auto w-full py-1 rounded border border-dashed border-[#c9d6cd] text-[10.5px] font-bold text-[var(--muted)] hover:text-[var(--green-900)] hover:border-[var(--green-700)] hover:bg-[var(--green-50)] transition-colors cursor-pointer no-print"
                              >
                                + যোগ করুন
                              </button>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ============ VIEW 2: MONTHLY CALENDAR ============ */}
      {view === 'monthly' && (
        <div className="grid xl:grid-cols-3 gap-4">
          <section className="xl:col-span-2 card-box space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  aria-label="পূর্ববর্তী মাস"
                  className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer hover:bg-[var(--green-50)]"
                >
                  <i className="bi bi-chevron-left" aria-hidden="true"></i>
                </button>
                <h3 className="text-base font-extrabold text-[var(--green-900)] min-w-[140px] text-center">
                  {MONTH_NAMES_BN[calMonth]} {toBnDigits(calYear)}
                </h3>
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  aria-label="পরবর্তী মাস"
                  className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer hover:bg-[var(--green-50)]"
                >
                  <i className="bi bi-chevron-right" aria-hidden="true"></i>
                </button>
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer"
                >
                  আজ
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-800">
                  <span className="w-2 h-2 rounded-full bg-emerald-600"></span>ক্লাস
                </span>
                <span className="inline-flex items-center gap-1 text-amber-800">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>ভর্তি পরীক্ষা/ডেডলাইন
                </span>
                <span className="inline-flex items-center gap-1 text-sky-800">
                  <span className="w-2 h-2 rounded-full bg-sky-600"></span>পরীক্ষা
                </span>
                <span className="inline-flex items-center gap-1 text-indigo-800">
                  <span className="w-2 h-2 rounded-full bg-indigo-600"></span>ইভেন্ট
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-extrabold text-[var(--green-900)]">
              {ALL_DAYS_BN.map((d) => (
                <div
                  key={d}
                  className={`py-1.5 rounded-lg ${
                    d === 'শুক্রবার' ? 'bg-red-50 text-red-700' : 'bg-[#eef1ec]'
                  }`}
                >
                  {d.slice(0, 4)}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell) => {
                const dayClasses = filteredRoutines.filter(
                  (r) => r.dayOfWeek === cell.dayNameBn
                );
                const meta = calendarMetaByIso.get(cell.iso);
                const isSelected = cell.iso === selectedIso;
                const examCount = (meta?.exams.length || 0) + (meta?.batchExams.length || 0);
                const eventCount = meta?.events.length || 0;
                const milestoneCount =
                  (meta?.batchStarts.length || 0) + (meta?.batchDeadlines.length || 0);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedIso(cell.iso)}
                    className={`min-h-[76px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--green-900)] bg-[var(--green-50)] ring-2 ring-[var(--green-900)]/20'
                        : cell.isToday
                          ? 'border-[var(--green-700)] bg-emerald-50/40'
                          : cell.inMonth
                            ? cell.isFriday
                              ? 'border-[#eee] bg-[#fafafa]'
                              : 'border-[var(--line)] bg-white hover:bg-[#f7faf7]'
                            : 'border-transparent bg-[#f4f5f4] opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          cell.isToday
                            ? 'px-1.5 py-0.5 rounded-md bg-[var(--green-900)] text-white'
                            : cell.isFriday
                              ? 'text-red-700'
                              : 'text-[var(--ink)]'
                        }`}
                      >
                        {toBnDigits(cell.dayNum)}
                      </span>
                    </div>

                    <div className="space-y-0.5 mt-1 w-full">
                      {dayClasses.length > 0 && (
                        <div className="text-[9.5px] font-bold px-1 py-0.5 rounded bg-emerald-100 text-emerald-900 truncate">
                          {toBnDigits(dayClasses.length)}টি ক্লাস
                        </div>
                      )}
                      {examCount > 0 && (
                        <div className="text-[9.5px] font-bold px-1 py-0.5 rounded bg-sky-100 text-sky-900 truncate">
                          {toBnDigits(examCount)}টি পরীক্ষা
                        </div>
                      )}
                      {milestoneCount > 0 && (
                        <div className="text-[9.5px] font-bold px-1 py-0.5 rounded bg-amber-100 text-amber-900 truncate">
                          ব্যাচ তারিখ ({toBnDigits(milestoneCount)})
                        </div>
                      )}
                      {eventCount > 0 && (
                        <div className="text-[9.5px] font-bold px-1 py-0.5 rounded bg-indigo-100 text-indigo-900 truncate">
                          {toBnDigits(eventCount)}টি ইভেন্ট
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Inspector */}
          <aside className="card-box space-y-3 h-fit">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-2.5">
              <div>
                <p className="text-[11px] font-bold text-[var(--green-700)] tabular-nums">
                  {selectedCell.iso}
                </p>
                <h3 className="text-base font-extrabold text-[var(--green-900)]">
                  {selectedCell.dayNameBn}, {toBnDigits(selectedCell.dayNum)}{' '}
                  {MONTH_NAMES_BN[selectedCell.date.getMonth()]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal({ dayOfWeek: selectedCell.dayNameBn })}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap"
              >
                + এই বারে ক্লাস
              </button>
            </div>

            {/* Milestones / Exams / Events */}
            {(selectedDayMeta.batchExams.length > 0 ||
              selectedDayMeta.batchStarts.length > 0 ||
              selectedDayMeta.batchDeadlines.length > 0 ||
              selectedDayMeta.exams.length > 0 ||
              selectedDayMeta.events.length > 0) && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold text-[var(--muted)]">
                  বিশেষ সময়সূচি ও পরীক্ষা
                </p>
                {selectedDayMeta.batchExams.map((b) => (
                  <div key={`be-${b.id}`} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs">
                    <p className="font-extrabold text-amber-900">ভর্তি পরীক্ষা: {b.title}</p>
                    <p className="text-[11px] text-amber-800">{b.examTime || '—'} · {b.examVenue || '—'}</p>
                  </div>
                ))}
                {selectedDayMeta.batchStarts.map((b) => (
                  <div key={`bs-${b.id}`} className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                    <p className="font-extrabold text-emerald-900">আবেদন শুরু: {b.title}</p>
                  </div>
                ))}
                {selectedDayMeta.batchDeadlines.map((b) => (
                  <div key={`bd-${b.id}`} className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs">
                    <p className="font-extrabold text-orange-900">আবেদনের শেষ দিন: {b.title}</p>
                  </div>
                ))}
                {selectedDayMeta.exams.map((ex) => (
                  <div key={`ex-${ex.id}`} className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-xs">
                    <p className="font-extrabold text-sky-900">{ex.title} ({ex.examType})</p>
                    <p className="text-[11px] text-sky-800 tabular-nums">
                      {ex.startTime}–{ex.endTime} · {ex.courseName} · {ex.room || '—'}
                    </p>
                  </div>
                ))}
                {selectedDayMeta.events.map((ev) => (
                  <div key={`ev-${ev.id}`} className="p-2 rounded-lg bg-indigo-50 border border-indigo-200 text-xs">
                    <p className="font-extrabold text-indigo-900">{ev.title}</p>
                    <p className="text-[11px] text-indigo-800">
                      {ev.eventTime || ''} {ev.location ? `· ${ev.location}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Day's Recurring Class Routines */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold text-[var(--muted)]">
                ক্লাস রুটিন ({toBnDigits(selectedDayRoutines.length)})
              </p>
              {selectedDayRoutines.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-4 text-center border border-dashed border-[var(--line)] rounded-xl">
                  {selectedCell.dayNameBn} বারে কোনো ক্লাস নির্ধারিত নেই।
                </p>
              ) : (
                selectedDayRoutines.map((rt) => {
                  const style = getShiftStyle(rt.shift);
                  const hasConflict = conflictRoutineIds.has(rt.id);
                  return (
                    <div
                      key={rt.id}
                      onClick={() => openEditModal(rt)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') openEditModal(rt);
                      }}
                      className={`p-2.5 rounded-xl border border-l-[3px] cursor-pointer hover:bg-[var(--green-50)] transition-colors ${
                        hasConflict
                          ? 'border-[#f4c3bd] border-l-[var(--bad)] bg-[#fff5f4]'
                          : `border-[var(--line)] ${style.borderClass} bg-white`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                          {rt.startTime}–{rt.endTime || '—'}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${style.badgeClass}`}>
                          {rt.shift}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-[var(--ink)] mt-1">{rt.subject}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {rt.courseName} · {rt.batchTitle}
                      </p>
                      <p className="text-[11px] text-[#55635a]">
                        {rt.room || 'রুম নেই'} · {rt.instructorName || 'প্রশিক্ষক নির্ধারিত নয়'}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ============ VIEW 3: BATCH SHIFT MANAGER ============ */}
      {view === 'shifts' && (
        <section className="space-y-3">
          {batches.length === 0 ? (
            <div className="card-box text-center text-xs text-[var(--muted)] py-10">
              এখনো কোনো ব্যাচ তৈরি হয়নি। "ব্যাচ ব্যবস্থাপনা" সেকশন থেকে নতুন ব্যাচ তৈরি করুন।
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {batches.map((batch) => {
                const currentShifts = getBatchShifts(batch);
                const isDirty = shiftDrafts[batch.id] !== undefined;
                const mappedRoutines = routines.filter(
                  (r) => r.batchId === batch.id || r.batchTitle === batch.title
                );
                return (
                  <div key={batch.id} className="card-box space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-extrabold text-[var(--green-700)] tabular-nums">
                          {batch.batchCode} · {batch.status}
                        </p>
                        <h3 className="text-sm font-extrabold text-[var(--ink)]">{batch.title}</h3>
                        <p className="text-xs text-[var(--muted)]">
                          {batch.courseName} · আসন: {toBnDigits(batch.seats)}টি · রুটিন স্লট:{' '}
                          {toBnDigits(mappedRoutines.length)}টি
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal({
                            courseId: batch.courseId,
                            batchId: batch.id,
                            batchTitle: batch.title,
                            shift: currentShifts[0] || 'সকাল',
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        + রুটিন যোগ
                      </button>
                    </div>

                    {/* Quick Toggle Preset Shifts */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[var(--muted)]">
                        প্রিসেট শিফট নির্বাচন করুন:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DEFAULT_SHIFT_NAMES.map((name) => {
                          const active = currentShifts.includes(name);
                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => toggleBatchShiftPreset(batch, name)}
                              className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Shift Tags */}
                    {currentShifts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {currentShifts.map((sh) => (
                          <span
                            key={sh}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                              getShiftStyle(sh).badgeClass
                            }`}
                          >
                            <span>{sh}</span>
                            <button
                              type="button"
                              aria-label={`${sh} সরান`}
                              onClick={() => removeBatchShift(batch, sh)}
                              className="bg-transparent border-0 text-current opacity-70 hover:opacity-100 cursor-pointer leading-none"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Custom Shift Input */}
                    <div className="flex items-center gap-2 pt-1 border-t border-[#eef1ec]">
                      <input
                        type="text"
                        placeholder="কাস্টম শিফট (যেমন: সকাল ৮:৩০–১১:৩০)"
                        className="form-control text-xs min-h-[36px] flex-1"
                        value={customShiftText[batch.id] || ''}
                        onChange={(e) =>
                          setCustomShiftText((prev) => ({
                            ...prev,
                            [batch.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomBatchShift(batch);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => addCustomBatchShift(batch)}
                        className="px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                      >
                        যোগ
                      </button>
                      <button
                        type="button"
                        disabled={!isDirty || savingBatchId === batch.id}
                        onClick={() => void saveBatchShifts(batch)}
                        className="px-3.5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {savingBatchId === batch.id ? 'সংরক্ষণ...' : 'সংরক্ষণ'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ============ ADD / EDIT ROUTINE MODAL ============ */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveRoutine(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-extrabold text-[var(--green-700)]">
                  ক্যালেন্ডার ও শিডিউল ব্যবস্থাপনা
                </p>
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  {form.editingId ? 'ক্লাস রুটিন সম্পাদনা করুন' : 'নতুন ক্লাস রুটিন যোগ করুন'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="schCourse">
                  কোর্স <span className="req">*</span>
                </label>
                <select
                  id="schCourse"
                  className="form-select"
                  value={form.courseId}
                  onChange={(e) => handleFormCourseChange(e.target.value)}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleBn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="schBatch">
                  ব্যাচ
                </label>
                <select
                  id="schBatch"
                  className="form-select"
                  value={form.batchId}
                  onChange={(e) => handleFormBatchChange(e.target.value)}
                >
                  <option value="">সকল ব্যাচ</option>
                  {courseBatchesForForm.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.batchCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="form-label" htmlFor="schShift">
                  শিফট
                </label>
                <input
                  id="schShift"
                  type="text"
                  list="schShiftSuggestions"
                  className="form-control"
                  value={form.shift}
                  onChange={(e) => handleFormShiftChange(e.target.value)}
                />
                <datalist id="schShiftSuggestions">
                  {suggestedShiftsForForm.map((sh) => (
                    <option key={sh} value={sh} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="form-label" htmlFor="schStart">
                  শুরুর সময় <span className="req">*</span>
                </label>
                <input
                  id="schStart"
                  type="time"
                  required
                  className="form-control"
                  value={form.startTime}
                  onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="schEnd">
                  শেষ সময়
                </label>
                <input
                  id="schEnd"
                  type="time"
                  className="form-control"
                  value={form.endTime}
                  onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
                />
              </div>
            </div>

            {/* Day selector: Single dropdown on Edit, Multi-day checkboxes on Create */}
            {form.editingId ? (
              <div>
                <label className="form-label" htmlFor="schDay">
                  বার <span className="req">*</span>
                </label>
                <select
                  id="schDay"
                  className="form-select"
                  value={form.dayOfWeek}
                  onChange={(e) => setForm((p) => ({ ...p, dayOfWeek: e.target.value }))}
                >
                  {ALL_DAYS_BN.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="form-label">
                  কোন কোন বারে ক্লাস হবে? (একাধিক নির্বাচন করা যাবে) <span className="req">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {ALL_DAYS_BN.map((day) => {
                    const checked = form.multiDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleMultiDay(day)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                            : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="form-label" htmlFor="schSubject">
                বিষয় / মডিউল <span className="req">*</span>
              </label>
              <input
                id="schSubject"
                type="text"
                required
                placeholder="যেমন: ব্যবহারিক ড্রাইভিং ও রক্ষণাবেক্ষণ"
                className="form-control"
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="schRoom">
                  রুম / ওয়ার্কশপ
                </label>
                <input
                  id="schRoom"
                  type="text"
                  placeholder="যেমন: ওয়ার্কশপ-১ / ল্যাব-২০২"
                  className="form-control"
                  value={form.room}
                  onChange={(e) => setForm((p) => ({ ...p, room: e.target.value }))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="schInstructor">
                  প্রশিক্ষক
                </label>
                <input
                  id="schInstructor"
                  type="text"
                  list="schFacultyList"
                  placeholder="প্রশিক্ষকের নাম"
                  className="form-control"
                  value={form.instructorName}
                  onChange={(e) => setForm((p) => ({ ...p, instructorName: e.target.value }))}
                />
                <datalist id="schFacultyList">
                  {faculty.map((f) => (
                    <option key={f.id} value={f.nameBn} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="schNotes">
                নোট / নির্দেশনা (ঐচ্ছিক)
              </label>
              <input
                id="schNotes"
                type="text"
                placeholder="যেমন: সেফটি বুট ও ল্যাব কোট আবশ্যক"
                className="form-control"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>

            {/* Live Conflict Preview */}
            {modalConflicts.length > 0 && (
              <div className="rounded-xl border border-[#f4c3bd] bg-[var(--bad-bg)] p-3 text-xs text-[var(--bad)] space-y-1">
                <p className="font-extrabold flex items-center gap-1.5">
                  <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
                  <span>সতর্কতা: সময়সূচি সংঘাত পাওয়া গেছে!</span>
                </p>
                {modalConflicts.slice(0, 3).map((cf) => (
                  <p key={cf.id}>
                    • {cf.dayOfWeek} — {cf.reasonBn} (
                    {cf.first.id.startsWith('__') ? cf.second.subject : cf.first.subject})
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
              <div className="flex items-center gap-2">
                {form.editingId && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const orig = routines.find((r) => r.id === form.editingId);
                        if (orig) openDuplicateModal(orig);
                      }}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      কপি করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const orig = routines.find((r) => r.id === form.editingId);
                        if (orig) void handleDeleteRoutine(orig);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#f4c3bd] bg-[var(--bad-bg)] text-xs font-bold text-[var(--bad)] cursor-pointer"
                    >
                      মুছুন
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? 'সংরক্ষণ হচ্ছে...'
                    : form.editingId
                      ? 'হালনাগাদ করুন'
                      : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
