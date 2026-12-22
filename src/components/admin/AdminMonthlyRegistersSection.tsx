import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import type {
  AdmissionBatch,
  ApplicationRecord,
  AttendanceSessionRecord,
  CourseItem,
  FacultyMember,
  SiteSettings,
  StaffAttendanceRecord,
} from '../../types';
import { exportBatchDocumentsToA4Pdf } from '../../utils/pdfExport';
import {
  buildConsecutiveMonths,
  downloadUtf8Csv,
  getCurrentMonthKey,
  getDefaultBdHolidays,
  loadSavedHolidays,
  resolveStaffDayMark,
  resolveTraineeDayMark,
  saveHolidays,
  toBnNum,
  type HolidayItem,
  type MonthSheetMeta,
} from '../../utils/monthlyRegisters';

interface AdminMonthlyRegistersSectionProps {
  token: string;
  settings: SiteSettings;
  courses: CourseItem[];
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  attendanceLogs: AttendanceSessionRecord[];
  faculty: FacultyMember[];
}

type ToolTab = 'class_3m' | 'staff_sheet' | 'allowance_kit' | 'seat_plan' | 'holidays_logbook';

const STATUS_ALLOW_LABELS = new Set(['নির্বাচিত', 'ভর্তি সম্পন্ন', 'অনুমোদিত', 'অপেক্ষমাণ', 'নতুন']);

function RegisterHeader({
  settings,
  title,
  subtitle,
  metaItems,
}: {
  settings: SiteSettings;
  title: string;
  subtitle?: string;
  metaItems: Array<{ label: string; value: string }>;
}) {
  return (
    <div style={{ borderBottom: '2px solid #0c3b2e', paddingBottom: '8px', marginBottom: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <img
          src={settings.govtSealUrl || '/images/bd-seal.svg'}
          alt="Seal"
          style={{ width: '48px', height: '48px', objectFit: 'contain', flexShrink: 0 }}
        />
        <div style={{ textAlign: 'center', flex: 1 }}>
          <p style={{ fontSize: '10px', margin: 0, color: '#334155', fontWeight: 600 }}>
            গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET)
          </p>
          <h2 style={{ fontSize: '16px', margin: '1px 0', color: '#0c3b2e', fontWeight: 800 }}>
            {settings.instituteNameBn || 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র'}
          </h2>
          <p style={{ fontSize: '10px', margin: 0, color: '#475569' }}>
            {settings.addressBn || 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬'}
          </p>
          <div
            style={{
              display: 'inline-block',
              marginTop: '4px',
              padding: '2px 12px',
              border: '1px solid #0c3b2e',
              backgroundColor: '#eef6f1',
              color: '#0c3b2e',
              fontSize: '11.5px',
              fontWeight: 800,
              borderRadius: '4px',
            }}
          >
            {title}
          </div>
          {subtitle && (
            <p style={{ fontSize: '9.5px', margin: '2px 0 0', color: '#334155', fontWeight: 600 }}>
              {subtitle}
            </p>
          )}
        </div>
        <div
          style={{
            width: '72px',
            fontSize: '9px',
            textAlign: 'right',
            color: '#475569',
            lineHeight: 1.4,
            flexShrink: 0,
          }}
        >
          <div>কোড: BMET</div>
          <div>মুদ্রণ: {new Date().toLocaleDateString('en-GB')}</div>
        </div>
      </div>

      {metaItems.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 16px',
            marginTop: '6px',
            paddingTop: '5px',
            borderTop: '1px dashed #94a3b8',
            fontSize: '10px',
            color: '#0f172a',
          }}
        >
          {metaItems.map((m) => (
            <span key={m.label}>
              <strong>{m.label}:</strong> {m.value}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Staggered hierarchical authority signature footer (matching official BD govt hierarchy). */
function HierarchicalSignatures({
  leftLabel,
  middleLabel,
  rightLabel,
}: {
  leftLabel: string;
  middleLabel: string;
  rightLabel: string;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: '16px',
        marginTop: '24px',
        paddingTop: '6px',
        fontSize: '10px',
        color: '#0f172a',
        alignItems: 'end',
      }}
    >
      <div style={{ textAlign: 'center', paddingTop: '28px' }}>
        <div style={{ borderTop: '1px solid #334155', width: '78%', margin: '0 auto 3px' }} />
        <div style={{ fontWeight: 700 }}>{leftLabel}</div>
        <div style={{ fontSize: '9px', color: '#475569' }}>তারিখ: ____________</div>
      </div>
      <div style={{ textAlign: 'center', paddingTop: '14px' }}>
        <div style={{ borderTop: '1px solid #334155', width: '78%', margin: '0 auto 3px' }} />
        <div style={{ fontWeight: 700 }}>{middleLabel}</div>
        <div style={{ fontSize: '9px', color: '#475569' }}>তারিখ: ____________</div>
      </div>
      <div style={{ textAlign: 'center', paddingTop: '0px' }}>
        <div style={{ borderTop: '1px solid #0c3b2e', width: '78%', margin: '0 auto 3px' }} />
        <div style={{ fontWeight: 800, color: '#0c3b2e' }}>{rightLabel}</div>
        <div style={{ fontSize: '9px', color: '#475569' }}>সিল ও স্বাক্ষর</div>
      </div>
    </div>
  );
}

export function AdminMonthlyRegistersSection({
  token,
  settings,
  courses,
  batches,
  applications,
  attendanceLogs,
  faculty,
}: AdminMonthlyRegistersSectionProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('class_3m');
  const [exportingPdf, setExportingPdf] = useState(false);

  // Shared Holiday list (persisted in localStorage)
  const [holidays, setHolidays] = useState<HolidayItem[]>(() => loadSavedHolidays());
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayLabel, setNewHolidayLabel] = useState('');

  // ---- TAB 1: 3-Month Class Attendance ----
  const [clsBatchId, setClsBatchId] = useState<string>(batches[0]?.id || 'ALL');
  const [clsShift, setClsShift] = useState<string>('সব');
  const [clsStartMonth, setClsStartMonth] = useState<string>(() => getCurrentMonthKey());
  const [clsMonthCount, setClsMonthCount] = useState<number>(3);
  const [clsSkipFri, setClsSkipFri] = useState(true);
  const [clsSkipSat, setClsSkipSat] = useState(false);
  const [clsAutoFill, setClsAutoFill] = useState(true);
  const [clsOnlySelected, setClsOnlySelected] = useState(false);
  const [clsShowMobile, setClsShowMobile] = useState(false);
  const [clsExtraRows, setClsExtraRows] = useState(3);
  const [clsCompact, setClsCompact] = useState(false);
  const classSheetRefs = useRef<Array<HTMLDivElement | null>>([]);

  // ---- TAB 2: Staff Monthly Attendance ----
  const [staffRecords, setStaffRecords] = useState<StaffAttendanceRecord[]>([]);
  const [staffStartMonth, setStaffStartMonth] = useState<string>(() => getCurrentMonthKey());
  const [staffMonthCount, setStaffMonthCount] = useState<number>(1);
  const [staffLayout, setStaffLayout] = useState<'monthly' | 'daily_inout'>('monthly');
  const [staffDailyDate, setStaffDailyDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [staffOnlyActive, setStaffOnlyActive] = useState(true);
  const [staffSkipFri, setStaffSkipFri] = useState(true);
  const [staffSkipSat, setStaffSkipSat] = useState(true);
  const [staffAutoFill, setStaffAutoFill] = useState(true);
  const [staffExtraRows, setStaffExtraRows] = useState(2);
  const staffSheetRefs = useRef<Array<HTMLDivElement | null>>([]);

  // ---- TAB 3: Allowance / Stipend / Kit Register ----
  const [kitBatchId, setKitBatchId] = useState<string>(batches[0]?.id || 'ALL');
  const [kitTitle, setKitTitle] = useState('মাসিক প্রশিক্ষণ ভাতা ও উপকরণ বিতরণ রেজিস্টার');
  const [kitMonthLabel, setKitMonthLabel] = useState(() => getCurrentMonthKey());
  const [kitAmountPerHead, setKitAmountPerHead] = useState<string>('1500');
  const [kitItemLabel, setKitItemLabel] = useState('ভাতা / মডিউল ও টুলকিট');
  const [kitExtraRows, setKitExtraRows] = useState(3);
  const kitSheetRef = useRef<HTMLDivElement | null>(null);

  // ---- TAB 4: Exam Seat Plan & Room Signature Sheets ----
  const [seatBatchId, setSeatBatchId] = useState<string>(batches[0]?.id || 'ALL');
  const [seatExamTitle, setSeatExamTitle] = useState('চূড়ান্ত লিখিত ও ব্যবহারিক মূল্যায়ন');
  const [seatExamDate, setSeatExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [seatExamTime, setSeatExamTime] = useState('সকাল ১০:০০ ঘটিকা');
  const [seatRoomsText, setSeatRoomsText] = useState('হল-১০১, ল্যাব-২০২, ওয়ার্কশপ-০১');
  const [seatPerRoom, setSeatPerRoom] = useState(20);
  const [seatMode, setSeatMode] = useState<'attendance' | 'desk_cards'>('attendance');
  const seatSheetRefs = useRef<Array<HTMLDivElement | null>>([]);

  // ---- TAB 5: Blank Workshop / Visitor / Daily Class Logbook ----
  const [logType, setLogType] = useState<'workshop' | 'visitor' | 'lesson'>('workshop');
  const [logMonthLabel, setLogMonthLabel] = useState(() => getCurrentMonthKey());
  const [logRowCount, setLogRowCount] = useState(22);
  const [logRoomName, setLogRoomName] = useState('কম্পিউটার ল্যাব / ওয়ার্কশপ-০১');
  const logSheetRef = useRef<HTMLDivElement | null>(null);

  const loadStaffAttendance = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/staff-attendance', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { records?: StaffAttendanceRecord[] };
      if (Array.isArray(data.records)) {
        setStaffRecords(data.records);
      }
    } catch {
      // silent fallback
    }
  }, [token]);

  useEffect(() => {
    void loadStaffAttendance();
  }, [loadStaffAttendance]);

  useEffect(() => {
    saveHolidays(holidays);
  }, [holidays]);

  useEffect(() => {
    const fallback = batches[0]?.id || 'ALL';
    if (clsBatchId !== 'ALL' && !batches.some((b) => b.id === clsBatchId)) setClsBatchId(fallback);
    if (kitBatchId !== 'ALL' && !batches.some((b) => b.id === kitBatchId)) setKitBatchId(fallback);
    if (seatBatchId !== 'ALL' && !batches.some((b) => b.id === seatBatchId)) setSeatBatchId(fallback);
  }, [batches, clsBatchId, kitBatchId, seatBatchId]);

  // Helper: filter trainees for a selected batchId + shift
  const getBatchTrainees = useCallback(
    (batchId: string, shiftFilter: string, onlySelected: boolean) => {
      const batch = batches.find((b) => b.id === batchId);
      return applications
        .filter((a) => {
          if (batchId !== 'ALL' && batch) {
            const matchBatch =
              a.batchId === batch.id ||
              (a.batch && a.batch === batch.title) ||
              (!a.batchId && a.courseId === batch.courseId);
            if (!matchBatch) return false;
          }
          if (shiftFilter !== 'সব' && (a.shift || '') !== shiftFilter) return false;
          if (onlySelected && !STATUS_ALLOW_LABELS.has(String(a.appStatus || ''))) return false;
          if (onlySelected && (a.appStatus === 'অপেক্ষমাণ' || a.appStatus === 'নতুন')) return false;
          return a.appStatus !== 'বাতিল';
        })
        .sort((a, b) => (a.ref || '').localeCompare(b.ref || '', 'en'));
    },
    [applications, batches]
  );

  // Class sheet computed data
  const clsBatch = useMemo(() => batches.find((b) => b.id === clsBatchId), [batches, clsBatchId]);
  const clsCourse = useMemo(
    () => (clsBatch ? courses.find((c) => c.id === clsBatch.courseId) : undefined),
    [courses, clsBatch]
  );
  const clsTrainees = useMemo(
    () => getBatchTrainees(clsBatchId, clsShift, clsOnlySelected),
    [getBatchTrainees, clsBatchId, clsShift, clsOnlySelected]
  );
  const clsBatchLogs = useMemo(
    () =>
      clsBatchId === 'ALL'
        ? attendanceLogs
        : attendanceLogs.filter((l) => l.batchId === clsBatchId),
    [attendanceLogs, clsBatchId]
  );
  const clsMonths = useMemo(
    () =>
      buildConsecutiveMonths(clsStartMonth, clsMonthCount, {
        skipFriday: clsSkipFri,
        skipSaturday: clsSkipSat,
        holidays,
      }),
    [clsStartMonth, clsMonthCount, clsSkipFri, clsSkipSat, holidays]
  );
  const clsShiftOptions = useMemo(() => {
    const set = new Set<string>();
    if (clsBatch?.shifts) for (const s of clsBatch.shifts) if (s.trim()) set.add(s.trim());
    for (const a of applications) if (a.shift?.trim()) set.add(a.shift.trim());
    return Array.from(set);
  }, [clsBatch, applications]);

  // Staff sheet computed data
  const filteredStaff = useMemo(
    () =>
      faculty.filter((f) => {
        if (!staffOnlyActive) return true;
        return f.status === 'কর্মরত' || !f.status;
      }),
    [faculty, staffOnlyActive]
  );
  const staffMonths = useMemo(
    () =>
      buildConsecutiveMonths(staffStartMonth, staffMonthCount, {
        skipFriday: staffSkipFri,
        skipSaturday: staffSkipSat,
        holidays,
      }),
    [staffStartMonth, staffMonthCount, staffSkipFri, staffSkipSat, holidays]
  );

  // Allowance/Kit register computed data
  const kitBatch = useMemo(() => batches.find((b) => b.id === kitBatchId), [batches, kitBatchId]);
  const kitTrainees = useMemo(
    () => getBatchTrainees(kitBatchId, 'সব', false),
    [getBatchTrainees, kitBatchId]
  );
  const kitUnitAmount = Math.max(0, Number(kitAmountPerHead) || 0);

  // Exam seat plan computed data
  const seatBatch = useMemo(() => batches.find((b) => b.id === seatBatchId), [batches, seatBatchId]);
  const seatTrainees = useMemo(
    () => getBatchTrainees(seatBatchId, 'সব', false),
    [getBatchTrainees, seatBatchId]
  );
  const seatRoomChunks = useMemo(() => {
    const rooms = seatRoomsText
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
    const safeRooms = rooms.length > 0 ? rooms : ['হল-১০১'];
    const cap = Math.max(1, Math.min(100, Number(seatPerRoom) || 20));
    const chunks: Array<{ roomName: string; trainees: ApplicationRecord[]; startSerial: number }> =
      [];
    let cursor = 0;
    let roomIdx = 0;
    while (cursor < seatTrainees.length || chunks.length === 0) {
      const slice = seatTrainees.slice(cursor, cursor + cap);
      const roomLabel =
        roomIdx < safeRooms.length
          ? safeRooms[roomIdx]
          : `${safeRooms[safeRooms.length - 1]} (${roomIdx + 1})`;
      chunks.push({ roomName: roomLabel, trainees: slice, startSerial: cursor + 1 });
      cursor += cap;
      roomIdx += 1;
      if (seatTrainees.length === 0) break;
    }
    return chunks;
  }, [seatRoomsText, seatPerRoom, seatTrainees]);

  // Export handlers
  async function exportElementsPdf(
    elements: Array<HTMLElement | null>,
    filename: string,
    orientation: 'landscape' | 'portrait' = 'landscape'
  ) {
    const valid = elements.filter((el): el is HTMLElement => el !== null);
    if (valid.length === 0) return;
    setExportingPdf(true);
    try {
      await exportBatchDocumentsToA4Pdf({
        elements: valid,
        filename,
        orientation,
        marginMm: 4,
        fitSinglePageIfClose: true,
        imageQuality: 0.94,
      });
    } catch (err) {
      console.error('Register PDF export failed:', err);
      await Swal.fire({
        icon: 'error',
        title: 'PDF তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে প্রিন্ট বাটন ব্যবহার করুন অথবা আবার চেষ্টা করুন।',
        confirmButtonColor: '#b42318',
      });
    } finally {
      setExportingPdf(false);
    }
  }

  function handleExportClassCsv(monthMeta: MonthSheetMeta) {
    const headers = [
      'ক্রম',
      'রোল নং',
      'প্রশিক্ষণার্থীর নাম',
      'পিতার নাম',
      'মোবাইল',
      ...monthMeta.days.map((d) => `${d.day} (${d.weekdayShortBn})`),
      'মোট উপ.',
      'মোট অনু.',
      'উপস্থিতি %',
    ];
    const rows = clsTrainees.map((t, idx) => {
      let present = 0;
      let absent = 0;
      const marks = monthMeta.days.map((d) => {
        if (d.isOffDay) return d.holidayLabel ? 'H' : d.isFriday ? 'F' : 'S';
        if (!clsAutoFill) return '';
        const m = resolveTraineeDayMark(t.ref, d.iso, clsBatchLogs);
        if (m === 'P' || m === 'L') present += 1;
        else if (m === 'A') absent += 1;
        return m;
      });
      const total = present + absent;
      const pct = total > 0 ? `${Math.round((present / total) * 100)}%` : '';
      return [idx + 1, t.ref, t.nameBn || t.nameEn, t.fnameBn || '', t.mobile, ...marks, present || '', absent || '', pct];
    });
    downloadUtf8Csv(
      `class-attendance-${clsBatch?.batchCode || 'batch'}-${monthMeta.monthKey}.csv`,
      headers,
      rows
    );
  }

  function handleExportStaffCsv(monthMeta: MonthSheetMeta) {
    const headers = [
      'ক্রম',
      'নাম',
      'পদবি',
      'বিভাগ',
      'মোবাইল',
      ...monthMeta.days.map((d) => `${d.day} (${d.weekdayShortBn})`),
      'উপস্থিত',
      'অনুপস্থিত',
      'ছুটি',
    ];
    const rows = filteredStaff.map((s, idx) => {
      let p = 0;
      let a = 0;
      let cl = 0;
      const marks = monthMeta.days.map((d) => {
        if (d.isOffDay) return d.holidayLabel ? 'H' : 'W';
        if (!staffAutoFill) return '';
        const m = resolveStaffDayMark(s.id, d.iso, staffRecords);
        if (m === 'P' || m === 'L') p += 1;
        else if (m === 'A') a += 1;
        else if (m === 'CL') cl += 1;
        return m;
      });
      return [idx + 1, s.nameBn, s.designation, s.department || '', s.phone || '', ...marks, p || '', a || '', cl || ''];
    });
    downloadUtf8Csv(`staff-attendance-${monthMeta.monthKey}.csv`, headers, rows);
  }

  function addHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayLabel.trim()) return;
    setHolidays((prev) => {
      const next = prev.filter((h) => h.date !== newHolidayDate);
      next.push({ date: newHolidayDate, label: newHolidayLabel.trim() });
      return next.sort((a, b) => a.date.localeCompare(b.date));
    });
    setNewHolidayDate('');
    setNewHolidayLabel('');
  }

  function removeHoliday(date: string) {
    setHolidays((prev) => prev.filter((h) => h.date !== date));
  }

  return (
    <div className="space-y-4">
      {/* Top Tool Tabs */}
      <section className="card-box space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="card-heading">৩ মাসের হাজিরা শীট, স্টাফ রেজিস্টার ও প্রিন্ট টুলস</h2>
            <p className="text-xs text-[var(--muted)]">
              মাস ও ৩ মাস আকারে আলাদা পেজযুক্ত A4 ল্যান্ডস্কেপ PDF হাজিরা শীট, কর্মকর্তা-কর্মচারী
              রেজিস্টার, ভাতা বিতরণ তালিকা, সিট প্ল্যান এবং লগবুক তৈরি করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-printer-fill" aria-hidden="true"></i>
              <span>প্রিন্ট করুন</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl border border-[var(--line)]">
          {(
            [
              { id: 'class_3m', icon: 'bi-calendar3-range-fill', label: '৩ মাসের ক্লাস হাজিরা শীট' },
              { id: 'staff_sheet', icon: 'bi-person-badge-fill', label: 'কর্মকর্তা-কর্মচারী হাজিরা' },
              { id: 'allowance_kit', icon: 'bi-cash-stack', label: 'ভাতা ও উপকরণ রেজিস্টার' },
              { id: 'seat_plan', icon: 'bi-grid-3x2-gap-fill', label: 'পরীক্ষার সিট প্ল্যান' },
              {
                id: 'holidays_logbook',
                icon: 'bi-journal-bookmark-fill',
                label: `ছুটির তালিকা ও লগবুক (${toBnNum(holidays.length)})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold border-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-[var(--green-900)] text-white shadow-sm'
                  : 'bg-transparent text-[var(--ink)] hover:bg-white/60'
              }`}
            >
              <i className={`bi ${t.icon}`} aria-hidden="true"></i>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* =================== TAB 1: 3-MONTH CLASS ATTENDANCE =================== */}
      {activeTab === 'class_3m' && (
        <div className="space-y-4">
          <section className="card-box space-y-3 no-print">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="form-label text-xs" htmlFor="clsBatchSel">ব্যাচ নির্বাচন</label>
                <select
                  id="clsBatchSel"
                  className="form-select text-xs"
                  value={clsBatchId}
                  onChange={(e) => setClsBatchId(e.target.value)}
                >
                  <option value="ALL">সকল ব্যাচ ({applications.length})</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.batchCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="clsShiftSel">শিফট</label>
                <select
                  id="clsShiftSel"
                  className="form-select text-xs"
                  value={clsShift}
                  onChange={(e) => setClsShift(e.target.value)}
                >
                  <option value="সব">সকল শিফট</option>
                  {clsShiftOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="clsStartM">শুরুর মাস</label>
                <input
                  id="clsStartM"
                  type="month"
                  className="form-control text-xs"
                  value={clsStartMonth}
                  onChange={(e) => setClsStartMonth(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="clsDur">কত মাসের শীট?</label>
                <select
                  id="clsDur"
                  className="form-select text-xs"
                  value={clsMonthCount}
                  onChange={(e) => setClsMonthCount(Number(e.target.value))}
                >
                  <option value={1}>১ মাসের শীট</option>
                  <option value={2}>২ মাসের শীট (২ পৃষ্ঠা)</option>
                  <option value={3}>৩ মাসের শীট (৩ পৃষ্ঠা)</option>
                  <option value={6}>৬ মাসের শীট (৬ পৃষ্ঠা)</option>
                </select>
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="clsExtra">অতিরিক্ত খালি সারি</label>
                <input
                  id="clsExtra"
                  type="number"
                  min={0}
                  max={25}
                  className="form-control text-xs"
                  value={clsExtraRows}
                  onChange={(e) => setClsExtraRows(Math.max(0, Math.min(25, Number(e.target.value) || 0)))}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#eef1ec]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[var(--ink)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsSkipFri} onChange={(e) => setClsSkipFri(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>শুক্রবার ছুটি</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsSkipSat} onChange={(e) => setClsSkipSat(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>শনিবার ছুটি</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsAutoFill} onChange={(e) => setClsAutoFill(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>পূর্বের হাজিরা অটো-ফিল (P/A/L)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsOnlySelected} onChange={(e) => setClsOnlySelected(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>শুধু নির্বাচিত/ভর্তি</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsShowMobile} onChange={(e) => setClsShowMobile(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>মোবাইল কলাম</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={clsCompact} onChange={(e) => setClsCompact(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>কমপ্যাক্ট সাইজ</span>
                </label>
              </div>

              <button
                type="button"
                disabled={exportingPdf}
                onClick={() =>
                  void exportElementsPdf(
                    classSheetRefs.current.slice(0, clsMonths.length),
                    `class-attendance-${clsBatch?.batchCode || 'batch'}-${clsStartMonth}-${clsMonths.length}m.pdf`,
                    'landscape'
                  )
                }
                className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                {exportingPdf
                  ? 'PDF তৈরি হচ্ছে...'
                  : `সম্পূর্ণ ${toBnNum(clsMonths.length)} মাসের PDF ডাউনলোড`}
              </button>
            </div>
          </section>

          {/* Render 1 A4 Landscape sheet per month */}
          <div className="space-y-6">
            {clsMonths.map((monthMeta, mIdx) => {
              const blankRows = Array.from({ length: clsExtraRows });
              return (
                <div key={monthMeta.monthKey} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 no-print px-1">
                    <span className="text-xs font-extrabold text-[var(--green-900)]">
                      মাস {toBnNum(mIdx + 1)}: {monthMeta.monthNameBn} {toBnNum(monthMeta.year)} ·
                      কর্মদিবস: {toBnNum(monthMeta.workingDaysCount)} দিন · প্রশিক্ষণার্থী:{' '}
                      {toBnNum(clsTrainees.length)} জন
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportClassCsv(monthMeta)}
                        className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--green-900)] cursor-pointer"
                      >
                        <i className="bi bi-filetype-csv mr-1" aria-hidden="true"></i>CSV
                      </button>
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={() =>
                          void exportElementsPdf(
                            [classSheetRefs.current[mIdx]],
                            `class-attendance-${clsBatch?.batchCode || 'batch'}-${monthMeta.monthKey}.pdf`,
                            'landscape'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-[var(--green-900)] text-white text-[11px] font-bold border-0 cursor-pointer disabled:opacity-60"
                      >
                        <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                        শুধু {monthMeta.monthNameBn} PDF
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
                    <div
                      ref={(el) => {
                        classSheetRefs.current[mIdx] = el;
                      }}
                      className="bg-white text-black"
                      style={{
                        padding: clsCompact ? '10px 12px' : '14px 16px',
                        minWidth: '1040px',
                        pageBreakAfter: mIdx < clsMonths.length - 1 ? 'always' : 'auto',
                        fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
                      }}
                    >
                      <RegisterHeader
                        settings={settings}
                        title={`মাসিক ক্লাস হাজিরা শীট — ${monthMeta.monthNameBn} ${toBnNum(monthMeta.year)}`}
                        subtitle={
                          clsMonths.length > 1
                            ? `মোট ${toBnNum(clsMonths.length)} মাস মেয়াদি রেজিস্টার (পর্ব ${toBnNum(mIdx + 1)}/${toBnNum(clsMonths.length)})`
                            : undefined
                        }
                        metaItems={[
                          { label: 'কোর্স/ট্রেড', value: clsCourse?.titleBn || clsBatch?.courseName || 'সকল কোর্স' },
                          { label: 'ব্যাচ', value: clsBatch ? `${clsBatch.title} (${clsBatch.batchCode})` : 'সকল ব্যাচ' },
                          { label: 'শিফট', value: clsShift === 'সব' ? (clsBatch?.shifts?.join(', ') || 'সকল শিফট') : clsShift },
                          { label: 'মোট কর্মদিবস', value: `${toBnNum(monthMeta.workingDaysCount)} দিন` },
                          { label: 'প্রশিক্ষণার্থী', value: `${toBnNum(clsTrainees.length)} জন` },
                        ]}
                      />

                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: clsCompact ? '7.5px' : '8.5px',
                          tableLayout: 'fixed',
                        }}
                      >
                        <thead>
                          <tr style={{ backgroundColor: '#eef6f1' }}>
                            <th style={{ border: '1px solid #334155', width: '24px', padding: '3px 1px' }}>ক্র.</th>
                            <th style={{ border: '1px solid #334155', width: '58px', padding: '3px 2px' }}>রোল নং</th>
                            <th style={{ border: '1px solid #334155', width: '126px', padding: '3px 4px', textAlign: 'left' }}>প্রশিক্ষণার্থীর নাম</th>
                            {clsShowMobile && (
                              <th style={{ border: '1px solid #334155', width: '68px', padding: '3px 2px' }}>মোবাইল</th>
                            )}
                            {monthMeta.days.map((d) => (
                              <th
                                key={d.iso}
                                title={d.holidayLabel || d.weekdayShortBn}
                                style={{
                                  border: '1px solid #334155',
                                  padding: '2px 0',
                                  textAlign: 'center',
                                  backgroundColor: d.holidayLabel
                                    ? '#fee2e2'
                                    : d.isOffDay
                                      ? '#e2e8f0'
                                      : '#eef6f1',
                                  color: d.holidayLabel ? '#991b1b' : '#0f172a',
                                }}
                              >
                                <div style={{ fontWeight: 800, lineHeight: 1.05 }}>{d.day}</div>
                                <div style={{ fontSize: '6.5px', fontWeight: 600, color: '#475569' }}>
                                  {d.weekdayShortBn}
                                </div>
                              </th>
                            ))}
                            <th style={{ border: '1px solid #334155', width: '26px', padding: '2px 1px' }}>উপ.</th>
                            <th style={{ border: '1px solid #334155', width: '26px', padding: '2px 1px' }}>অনু.</th>
                            <th style={{ border: '1px solid #334155', width: '30px', padding: '2px 1px' }}>%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {clsTrainees.map((t, idx) => {
                            let present = 0;
                            let absent = 0;
                            const cells = monthMeta.days.map((d) => {
                              if (d.isOffDay) {
                                return {
                                  iso: d.iso,
                                  text: d.holidayLabel ? 'H' : d.isFriday ? 'F' : 'S',
                                  bg: d.holidayLabel ? '#fef2f2' : '#f1f5f9',
                                  color: d.holidayLabel ? '#b91c1c' : '#64748b',
                                };
                              }
                              const mark = clsAutoFill ? resolveTraineeDayMark(t.ref, d.iso, clsBatchLogs) : '';
                              if (mark === 'P' || mark === 'L') present += 1;
                              else if (mark === 'A') absent += 1;
                              return {
                                iso: d.iso,
                                text: mark,
                                bg: mark === 'P' ? '#ecfdf5' : mark === 'A' ? '#fef2f2' : mark === 'L' ? '#fefce8' : '#ffffff',
                                color: mark === 'P' ? '#065f46' : mark === 'A' ? '#b91c1c' : mark === 'L' ? '#92400e' : '#0f172a',
                              };
                            });
                            const total = present + absent;
                            const pct = total > 0 ? `${Math.round((present / total) * 100)}%` : '';
                            return (
                              <tr key={t.ref} style={{ height: clsCompact ? '17px' : '21px' }}>
                                <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{idx + 1}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700, fontSize: '7.5px' }}>
                                  {t.ref}
                                </td>
                                <td style={{ border: '1px solid #475569', padding: '1px 4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>
                                  {t.nameBn || t.nameEn}
                                </td>
                                {clsShowMobile && (
                                  <td style={{ border: '1px solid #475569', textAlign: 'center', fontSize: '7.5px' }}>
                                    {t.mobile}
                                  </td>
                                )}
                                {cells.map((c) => (
                                  <td
                                    key={c.iso}
                                    style={{
                                      border: '1px solid #475569',
                                      textAlign: 'center',
                                      fontWeight: 700,
                                      backgroundColor: c.bg,
                                      color: c.color,
                                      padding: 0,
                                    }}
                                  >
                                    {c.text}
                                  </td>
                                ))}
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{present || ''}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{absent || ''}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{pct}</td>
                              </tr>
                            );
                          })}

                          {blankRows.map((_, bIdx) => (
                            <tr key={`blank-${bIdx}`} style={{ height: clsCompact ? '17px' : '21px' }}>
                              <td style={{ border: '1px solid #475569', textAlign: 'center', color: '#64748b' }}>
                                {clsTrainees.length + bIdx + 1}
                              </td>
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                              {clsShowMobile && <td style={{ border: '1px solid #475569' }} />}
                              {monthMeta.days.map((d) => (
                                <td
                                  key={d.iso}
                                  style={{
                                    border: '1px solid #475569',
                                    backgroundColor: d.holidayLabel ? '#fef2f2' : d.isOffDay ? '#f1f5f9' : '#fff',
                                  }}
                                />
                              ))}
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '5px', fontSize: '8.5px', color: '#334155' }}>
                        <span>সংকেত: P = উপস্থিত · A = অনুপস্থিত · L = বিলম্ব · F = শুক্রবার · S = শনিবার · H = সরকারি ছুটি</span>
                        <span>
                          {monthMeta.days
                            .filter((d) => d.holidayLabel)
                            .map((d) => `${d.day} ${monthMeta.monthNameBn}: ${d.holidayLabel}`)
                            .join(' | ')}
                        </span>
                      </div>

                      <HierarchicalSignatures
                        leftLabel="সংশ্লিষ্ট প্রশিক্ষক"
                        middleLabel="চিফ ইন্সট্রাক্টর / বিভাগীয় প্রধান"
                        rightLabel="অধ্যক্ষ"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================== TAB 2: STAFF & OFFICER ATTENDANCE =================== */}
      {activeTab === 'staff_sheet' && (
        <div className="space-y-4">
          <section className="card-box space-y-3 no-print">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="form-label text-xs" htmlFor="stLayout">রেজিস্টারের ধরন</label>
                <select
                  id="stLayout"
                  className="form-select text-xs"
                  value={staffLayout}
                  onChange={(e) => setStaffLayout(e.target.value as 'monthly' | 'daily_inout')}
                >
                  <option value="monthly">মাসিক গ্রিড (১–৩১ দিন)</option>
                  <option value="daily_inout">দৈনিক আগমন-প্রস্থান ও স্বাক্ষর</option>
                </select>
              </div>
              {staffLayout === 'monthly' ? (
                <>
                  <div>
                    <label className="form-label text-xs" htmlFor="stMonth">শুরুর মাস</label>
                    <input
                      id="stMonth"
                      type="month"
                      className="form-control text-xs"
                      value={staffStartMonth}
                      onChange={(e) => setStaffStartMonth(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label text-xs" htmlFor="stDur">কত মাসের শীট?</label>
                    <select
                      id="stDur"
                      className="form-select text-xs"
                      value={staffMonthCount}
                      onChange={(e) => setStaffMonthCount(Number(e.target.value))}
                    >
                      <option value={1}>১ মাস (১ পৃষ্ঠা)</option>
                      <option value={3}>৩ মাস (৩ পৃষ্ঠা)</option>
                      <option value={6}>৬ মাস (৬ পৃষ্ঠা)</option>
                    </select>
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <label className="form-label text-xs" htmlFor="stDay">তারিখ</label>
                  <input
                    id="stDay"
                    type="date"
                    className="form-control text-xs"
                    value={staffDailyDate}
                    onChange={(e) => setStaffDailyDate(e.target.value)}
                  />
                </div>
              )}
              <div>
                <label className="form-label text-xs" htmlFor="stExtra">অতিরিক্ত খালি সারি</label>
                <input
                  id="stExtra"
                  type="number"
                  min={0}
                  max={20}
                  className="form-control text-xs"
                  value={staffExtraRows}
                  onChange={(e) => setStaffExtraRows(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() =>
                    void exportElementsPdf(
                      staffLayout === 'monthly'
                        ? staffSheetRefs.current.slice(0, staffMonths.length)
                        : [staffSheetRefs.current[0]],
                      staffLayout === 'monthly'
                        ? `staff-attendance-${staffStartMonth}-${staffMonths.length}m.pdf`
                        : `staff-daily-register-${staffDailyDate}.pdf`,
                      'landscape'
                    )
                  }
                  className="w-full px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {exportingPdf ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold pt-2 border-t border-[#eef1ec]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={staffOnlyActive} onChange={(e) => setStaffOnlyActive(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                <span>শুধু সক্রিয় কর্মকর্তা/কর্মচারী</span>
              </label>
              {staffLayout === 'monthly' && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={staffSkipFri} onChange={(e) => setStaffSkipFri(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                    <span>শুক্রবার ছুটি</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={staffSkipSat} onChange={(e) => setStaffSkipSat(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                    <span>শনিবার ছুটি</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={staffAutoFill} onChange={(e) => setStaffAutoFill(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                    <span>ডিজিটাল হাজিরা অটো-ফিল (P/A/L/CL)</span>
                  </label>
                </>
              )}
            </div>
          </section>

          {staffLayout === 'monthly' ? (
            <div className="space-y-6">
              {staffMonths.map((monthMeta, mIdx) => (
                <div key={monthMeta.monthKey} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 no-print px-1">
                    <span className="text-xs font-extrabold text-[var(--green-900)]">
                      {monthMeta.monthNameBn} {toBnNum(monthMeta.year)} · কর্মদিবস:{' '}
                      {toBnNum(monthMeta.workingDaysCount)} দিন · কর্মকর্তা/কর্মচারী:{' '}
                      {toBnNum(filteredStaff.length)} জন
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExportStaffCsv(monthMeta)}
                      className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      <i className="bi bi-filetype-csv mr-1" aria-hidden="true"></i>CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
                    <div
                      ref={(el) => {
                        staffSheetRefs.current[mIdx] = el;
                      }}
                      className="bg-white text-black"
                      style={{
                        padding: '14px 16px',
                        minWidth: '1040px',
                        pageBreakAfter: mIdx < staffMonths.length - 1 ? 'always' : 'auto',
                        fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
                      }}
                    >
                      <RegisterHeader
                        settings={settings}
                        title={`কর্মকর্তা ও কর্মচারীদের মাসিক হাজিরা রেজিস্টার — ${monthMeta.monthNameBn} ${toBnNum(monthMeta.year)}`}
                        metaItems={[
                          { label: 'মোট জনবল', value: `${toBnNum(filteredStaff.length)} জন` },
                          { label: 'মোট কর্মদিবস', value: `${toBnNum(monthMeta.workingDaysCount)} দিন` },
                          { label: 'অফিস সময়', value: settings.officeHours || 'রবি–বৃহঃ সকাল ৯:০০–বিকাল ৫:০০' },
                        ]}
                      />
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.2px', tableLayout: 'fixed' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#eef6f1' }}>
                            <th style={{ border: '1px solid #334155', width: '24px', padding: '3px 1px' }}>ক্র.</th>
                            <th style={{ border: '1px solid #334155', width: '126px', padding: '3px 4px', textAlign: 'left' }}>নাম</th>
                            <th style={{ border: '1px solid #334155', width: '98px', padding: '3px 4px', textAlign: 'left' }}>পদবি</th>
                            {monthMeta.days.map((d) => (
                              <th
                                key={d.iso}
                                style={{
                                  border: '1px solid #334155',
                                  padding: '2px 0',
                                  textAlign: 'center',
                                  backgroundColor: d.holidayLabel ? '#fee2e2' : d.isOffDay ? '#e2e8f0' : '#eef6f1',
                                }}
                              >
                                <div style={{ fontWeight: 800 }}>{d.day}</div>
                                <div style={{ fontSize: '6px' }}>{d.weekdayShortBn}</div>
                              </th>
                            ))}
                            <th style={{ border: '1px solid #334155', width: '25px' }}>উপ.</th>
                            <th style={{ border: '1px solid #334155', width: '25px' }}>অনু.</th>
                            <th style={{ border: '1px solid #334155', width: '25px' }}>ছুটি</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStaff.map((s, idx) => {
                            let p = 0;
                            let a = 0;
                            let cl = 0;
                            const cells = monthMeta.days.map((d) => {
                              if (d.isOffDay) {
                                return {
                                  iso: d.iso,
                                  text: d.holidayLabel ? 'H' : 'W',
                                  bg: d.holidayLabel ? '#fef2f2' : '#f1f5f9',
                                  color: d.holidayLabel ? '#b91c1c' : '#64748b',
                                };
                              }
                              const mark = staffAutoFill ? resolveStaffDayMark(s.id, d.iso, staffRecords) : '';
                              if (mark === 'P' || mark === 'L') p += 1;
                              else if (mark === 'A') a += 1;
                              else if (mark === 'CL') cl += 1;
                              return {
                                iso: d.iso,
                                text: mark,
                                bg: mark === 'P' ? '#ecfdf5' : mark === 'A' ? '#fef2f2' : mark === 'CL' ? '#eff6ff' : mark === 'L' ? '#fefce8' : '#fff',
                                color: mark === 'P' ? '#065f46' : mark === 'A' ? '#b91c1c' : mark === 'CL' ? '#1d4ed8' : mark === 'L' ? '#92400e' : '#0f172a',
                              };
                            });
                            return (
                              <tr key={s.id} style={{ height: '22px' }}>
                                <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{idx + 1}</td>
                                <td style={{ border: '1px solid #475569', padding: '1px 4px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {s.nameBn}
                                </td>
                                <td style={{ border: '1px solid #475569', padding: '1px 4px', fontSize: '7.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {s.designation}
                                </td>
                                {cells.map((c) => (
                                  <td key={c.iso} style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700, backgroundColor: c.bg, color: c.color, padding: 0 }}>
                                    {c.text}
                                  </td>
                                ))}
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{p || ''}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{a || ''}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{cl || ''}</td>
                              </tr>
                            );
                          })}
                          {Array.from({ length: staffExtraRows }).map((_, idx) => (
                            <tr key={`sb-${idx}`} style={{ height: '22px' }}>
                              <td style={{ border: '1px solid #475569', textAlign: 'center', color: '#64748b' }}>
                                {filteredStaff.length + idx + 1}
                              </td>
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                              {monthMeta.days.map((d) => (
                                <td key={d.iso} style={{ border: '1px solid #475569', backgroundColor: d.holidayLabel ? '#fef2f2' : d.isOffDay ? '#f1f5f9' : '#fff' }} />
                              ))}
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                              <td style={{ border: '1px solid #475569' }} />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p style={{ fontSize: '8.5px', color: '#334155', marginTop: '5px' }}>
                        সংকেত: P = উপস্থিত · A = অনুপস্থিত · L = বিলম্ব · CL = ছুটি · W = সাপ্তাহিক ছুটি · H = সরকারি ছুটি
                      </p>
                      <HierarchicalSignatures
                        leftLabel="হিসাবরক্ষক / অফিস সহকারী"
                        middleLabel="উপাধ্যক্ষ / চিফ ইন্সট্রাক্টর"
                        rightLabel="অধ্যক্ষ"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Daily In/Out Signature Log Sheet */
            <div className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
              <div
                ref={(el) => {
                  staffSheetRefs.current[0] = el;
                }}
                className="bg-white text-black"
                style={{ padding: '16px 20px', minWidth: '900px', fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif" }}
              >
                <RegisterHeader
                  settings={settings}
                  title="দৈনিক কর্মকর্তা ও কর্মচারী আগমন-প্রস্থান ও স্বাক্ষর রেজিস্টার"
                  metaItems={[
                    { label: 'তারিখ', value: staffDailyDate },
                    { label: 'মোট জনবল', value: `${toBnNum(filteredStaff.length)} জন` },
                    { label: 'অফিস সময়', value: settings.officeHours || 'সকাল ৯:০০ – বিকাল ৫:০০' },
                  ]}
                />
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#eef6f1' }}>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '36px' }}>ক্রম</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>নাম</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>পদবি</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '92px' }}>মোবাইল</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '80px' }}>আগমন সময়</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '115px' }}>স্বাক্ষর (প্রবেশ)</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '80px' }}>প্রস্থান সময়</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '115px' }}>স্বাক্ষর (প্রস্থান)</th>
                      <th style={{ border: '1px solid #334155', padding: '5px', width: '105px' }}>মন্তব্য</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStaff.map((s, idx) => (
                      <tr key={s.id} style={{ height: '30px' }}>
                        <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{idx + 1}</td>
                        <td style={{ border: '1px solid #475569', padding: '3px 6px', fontWeight: 700 }}>{s.nameBn}</td>
                        <td style={{ border: '1px solid #475569', padding: '3px 6px' }}>{s.designation}</td>
                        <td style={{ border: '1px solid #475569', textAlign: 'center', fontSize: '9px' }}>{s.phone || '—'}</td>
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                      </tr>
                    ))}
                    {Array.from({ length: staffExtraRows }).map((_, idx) => (
                      <tr key={`io-blank-${idx}`} style={{ height: '30px' }}>
                        <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{filteredStaff.length + idx + 1}</td>
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                      </tr>
                    ))}
                  </tbody>
                </table>
                <HierarchicalSignatures
                  leftLabel="দায়িত্বপ্রাপ্ত অফিস সহকারী"
                  middleLabel="চিফ ইন্সট্রাক্টর"
                  rightLabel="অধ্যক্ষ"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================== TAB 3: ALLOWANCE / STIPEND & KIT REGISTER =================== */}
      {activeTab === 'allowance_kit' && (
        <div className="space-y-4">
          <section className="card-box grid sm:grid-cols-2 lg:grid-cols-3 gap-3 no-print">
            <div>
              <label className="form-label text-xs" htmlFor="kitBatch">ব্যাচ</label>
              <select id="kitBatch" className="form-select text-xs" value={kitBatchId} onChange={(e) => setKitBatchId(e.target.value)}>
                <option value="ALL">সকল ব্যাচ ({applications.length})</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.batchCode})</option>)}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="kitTitle">রেজিস্টারের শিরোনাম</label>
              <input id="kitTitle" className="form-control text-xs" value={kitTitle} onChange={(e) => setKitTitle(e.target.value)} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="kitItem">বিতরণের বিবরণ</label>
              <input id="kitItem" className="form-control text-xs" value={kitItemLabel} onChange={(e) => setKitItemLabel(e.target.value)} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="kitMonth">মাস / সেশন</label>
              <input id="kitMonth" className="form-control text-xs" value={kitMonthLabel} onChange={(e) => setKitMonthLabel(e.target.value)} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="kitAmt">জনপ্রতি ভাতা/টাকা (ঐচ্ছিক)</label>
              <input id="kitAmt" type="number" min={0} className="form-control text-xs" value={kitAmountPerHead} onChange={(e) => setKitAmountPerHead(e.target.value)} />
            </div>
            <div className="flex items-end gap-2">
              <div className="w-24">
                <label className="form-label text-xs" htmlFor="kitExtra">খালি সারি</label>
                <input id="kitExtra" type="number" min={0} max={20} className="form-control text-xs" value={kitExtraRows} onChange={(e) => setKitExtraRows(Math.max(0, Number(e.target.value) || 0))} />
              </div>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void exportElementsPdf([kitSheetRef.current], `allowance-register-${kitBatch?.batchCode || 'all'}.pdf`, 'landscape')}
                className="flex-1 px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>A4 PDF ডাউনলোড
              </button>
            </div>
          </section>

          <div className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
            <div
              ref={kitSheetRef}
              className="bg-white text-black"
              style={{ padding: '16px 20px', minWidth: '940px', fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif" }}
            >
              <RegisterHeader
                settings={settings}
                title={kitTitle}
                metaItems={[
                  { label: 'ব্যাচ', value: kitBatch ? `${kitBatch.title} (${kitBatch.batchCode})` : 'সকল ব্যাচ' },
                  { label: 'বিবরণ', value: kitItemLabel },
                  { label: 'মাস/সেশন', value: kitMonthLabel },
                  { label: 'মোট প্রশিক্ষণার্থী', value: `${toBnNum(kitTrainees.length)} জন` },
                  ...(kitUnitAmount > 0
                    ? [{ label: 'সর্বমোট বরাদ্দ', value: `৳ ${(kitUnitAmount * kitTrainees.length).toLocaleString('en-IN')}` }]
                    : []),
                ]}
              />
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#eef6f1' }}>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '32px' }}>ক্র.</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '74px' }}>রোল নং</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>প্রশিক্ষণার্থীর নাম</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>পিতার নাম</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '100px' }}>NID</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '86px' }}>মোবাইল</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '76px' }}>পরিমাণ (৳)</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '140px' }}>স্বাক্ষর / টিপসই</th>
                    <th style={{ border: '1px solid #334155', padding: '5px', width: '84px' }}>তারিখ/মন্তব্য</th>
                  </tr>
                </thead>
                <tbody>
                  {kitTrainees.map((t, idx) => (
                    <tr key={t.ref} style={{ height: '30px' }}>
                      <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{idx + 1}</td>
                      <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{t.ref}</td>
                      <td style={{ border: '1px solid #475569', padding: '2px 6px', fontWeight: 700 }}>{t.nameBn || t.nameEn}</td>
                      <td style={{ border: '1px solid #475569', padding: '2px 6px' }}>{t.fnameBn || t.fnameEn || '—'}</td>
                      <td style={{ border: '1px solid #475569', textAlign: 'center', fontSize: '8.5px' }}>{t.nid || '—'}</td>
                      <td style={{ border: '1px solid #475569', textAlign: 'center', fontSize: '8.5px' }}>{t.mobile}</td>
                      <td style={{ border: '1px solid #475569', textAlign: 'right', paddingRight: '6px', fontWeight: 700 }}>
                        {kitUnitAmount > 0 ? kitUnitAmount.toLocaleString('en-IN') : ''}
                      </td>
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                    </tr>
                  ))}
                  {Array.from({ length: kitExtraRows }).map((_, idx) => (
                    <tr key={`kb-${idx}`} style={{ height: '30px' }}>
                      <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{kitTrainees.length + idx + 1}</td>
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                      <td style={{ border: '1px solid #475569' }} />
                    </tr>
                  ))}
                  {kitUnitAmount > 0 && kitTrainees.length > 0 && (
                    <tr style={{ backgroundColor: '#eef6f1', fontWeight: 800 }}>
                      <td colSpan={6} style={{ border: '1px solid #334155', textAlign: 'right', padding: '5px 8px' }}>
                        সর্বমোট ({toBnNum(kitTrainees.length)} জন):
                      </td>
                      <td style={{ border: '1px solid #334155', textAlign: 'right', padding: '5px 6px' }}>
                        ৳ {(kitUnitAmount * kitTrainees.length).toLocaleString('en-IN')}
                      </td>
                      <td colSpan={2} style={{ border: '1px solid #334155' }} />
                    </tr>
                  )}
                </tbody>
              </table>
              <HierarchicalSignatures
                leftLabel="বিতরণকারী / হিসাবরক্ষক"
                middleLabel="বিভাগীয় প্রধান / চিফ ইন্সট্রাক্টর"
                rightLabel="অধ্যক্ষ"
              />
            </div>
          </div>
        </div>
      )}

      {/* =================== TAB 4: EXAM SEAT PLAN & SIGNATURE SHEETS =================== */}
      {activeTab === 'seat_plan' && (
        <div className="space-y-4">
          <section className="card-box grid sm:grid-cols-2 lg:grid-cols-3 gap-3 no-print">
            <div>
              <label className="form-label text-xs" htmlFor="spBatch">ব্যাচ</label>
              <select id="spBatch" className="form-select text-xs" value={seatBatchId} onChange={(e) => setSeatBatchId(e.target.value)}>
                <option value="ALL">সকল ব্যাচ ({applications.length})</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.batchCode})</option>)}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="spTitle">পরীক্ষার শিরোনাম</label>
              <input id="spTitle" className="form-control text-xs" value={seatExamTitle} onChange={(e) => setSeatExamTitle(e.target.value)} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="spRooms">কক্ষসমূহ (কমা দিয়ে)</label>
              <input id="spRooms" className="form-control text-xs" value={seatRoomsText} onChange={(e) => setSeatRoomsText(e.target.value)} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="spDate">তারিখ ও সময়</label>
              <div className="flex gap-1.5">
                <input id="spDate" type="date" className="form-control text-xs flex-1" value={seatExamDate} onChange={(e) => setSeatExamDate(e.target.value)} />
                <input aria-label="পরীক্ষার সময়" className="form-control text-xs w-36" value={seatExamTime} onChange={(e) => setSeatExamTime(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="form-label text-xs" htmlFor="spCap">প্রতি কক্ষে আসন</label>
                <input id="spCap" type="number" min={1} max={100} className="form-control text-xs" value={seatPerRoom} onChange={(e) => setSeatPerRoom(Math.max(1, Number(e.target.value) || 20))} />
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="spMode">ভিউ</label>
                <select id="spMode" className="form-select text-xs" value={seatMode} onChange={(e) => setSeatMode(e.target.value as 'attendance' | 'desk_cards')}>
                  <option value="attendance">কক্ষ স্বাক্ষর শীট</option>
                  <option value="desk_cards">বেঞ্চ সিট কার্ড</option>
                </select>
              </div>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() =>
                  void exportElementsPdf(
                    seatSheetRefs.current.slice(0, seatRoomChunks.length),
                    `exam-seat-plan-${seatBatch?.batchCode || 'all'}-${seatMode}.pdf`,
                    seatMode === 'desk_cards' ? 'portrait' : 'landscape'
                  )
                }
                className="w-full px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                সব কক্ষ PDF ({toBnNum(seatRoomChunks.length)} পৃষ্ঠা)
              </button>
            </div>
          </section>

          <div className="space-y-5">
            {seatRoomChunks.map((chunk, idx) => (
              <div key={chunk.roomName} className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
                <div
                  ref={(el) => {
                    seatSheetRefs.current[idx] = el;
                  }}
                  className="bg-white text-black"
                  style={{
                    padding: '16px 20px',
                    minWidth: seatMode === 'desk_cards' ? '720px' : '900px',
                    pageBreakAfter: idx < seatRoomChunks.length - 1 ? 'always' : 'auto',
                    fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
                  }}
                >
                  <RegisterHeader
                    settings={settings}
                    title={
                      seatMode === 'desk_cards'
                        ? `পরীক্ষার আসন কার্ড (Desk Labels) — ${chunk.roomName}`
                        : `পরীক্ষার্থীদের কক্ষভিত্তিক হাজিরা ও স্বাক্ষর শীট — ${chunk.roomName}`
                    }
                    metaItems={[
                      { label: 'পরীক্ষা', value: seatExamTitle },
                      { label: 'কক্ষ', value: chunk.roomName },
                      { label: 'তারিখ ও সময়', value: `${seatExamDate} · ${seatExamTime}` },
                      { label: 'ব্যাচ', value: seatBatch ? seatBatch.title : 'সকল ব্যাচ' },
                      { label: 'পরীক্ষার্থী', value: `${toBnNum(chunk.trainees.length)} জন` },
                    ]}
                  />

                  {seatMode === 'attendance' ? (
                    <>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#eef6f1' }}>
                            <th style={{ border: '1px solid #334155', padding: '5px', width: '36px' }}>আসন</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', width: '80px' }}>রোল নং</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>পরীক্ষার্থীর নাম</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', textAlign: 'left' }}>পিতার নাম</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', width: '90px' }}>উত্তরপত্র নং</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', width: '125px' }}>স্বাক্ষর</th>
                            <th style={{ border: '1px solid #334155', padding: '5px', width: '74px' }}>উপ./অনু.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chunk.trainees.length === 0 ? (
                            <tr>
                              <td colSpan={7} style={{ border: '1px solid #475569', textAlign: 'center', padding: '16px', color: '#64748b' }}>
                                নির্বাচিত ব্যাচে কোনো পরীক্ষার্থী পাওয়া যায়নি।
                              </td>
                            </tr>
                          ) : (
                            chunk.trainees.map((t, i) => (
                              <tr key={t.ref} style={{ height: '28px' }}>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 700 }}>{chunk.startSerial + i}</td>
                                <td style={{ border: '1px solid #475569', textAlign: 'center', fontWeight: 800 }}>{t.ref}</td>
                                <td style={{ border: '1px solid #475569', padding: '2px 6px', fontWeight: 700 }}>{t.nameBn || t.nameEn}</td>
                                <td style={{ border: '1px solid #475569', padding: '2px 6px' }}>{t.fnameBn || t.fnameEn || '—'}</td>
                                <td style={{ border: '1px solid #475569' }} />
                                <td style={{ border: '1px solid #475569' }} />
                                <td style={{ border: '1px solid #475569' }} />
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                      <HierarchicalSignatures
                        leftLabel="কক্ষ পরিদর্শক"
                        middleLabel="পরীক্ষা নিয়ন্ত্রক / চিফ ইন্সট্রাক্টর"
                        rightLabel="অধ্যক্ষ"
                      />
                    </>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '10px' }}>
                      {chunk.trainees.map((t, i) => (
                        <div
                          key={t.ref}
                          style={{
                            border: '1.5px dashed #0c3b2e',
                            borderRadius: '6px',
                            padding: '8px 10px',
                            backgroundColor: '#fafcf9',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#0c3b2e', fontWeight: 800 }}>
                            <span>আসন #{chunk.startSerial + i}</span>
                            <span>{chunk.roomName}</span>
                          </div>
                          <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a', margin: '3px 0' }}>
                            {t.ref}
                          </div>
                          <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#1e293b' }}>
                            {t.nameBn || t.nameEn}
                          </div>
                          <div style={{ fontSize: '8.5px', color: '#475569', marginTop: '2px' }}>
                            {t.courseName || seatBatch?.courseName || ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================== TAB 5: HOLIDAYS & BLANK LOGBOOKS =================== */}
      {activeTab === 'holidays_logbook' && (
        <div className="grid xl:grid-cols-5 gap-4">
          {/* Holiday Calendar Manager */}
          <section className="xl:col-span-2 card-box space-y-3 no-print h-fit">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                  সরকারি ও প্রতিষ্ঠানের ছুটি তালিকা
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  এখানে যুক্ত তারিখগুলো সব ক্লাস ও স্টাফ হাজিরা শীটে স্বয়ংক্রিয়ভাবে লাল (H) চিহ্নিত হবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHolidays(getDefaultBdHolidays(new Date().getFullYear()))}
                className="text-[11px] font-bold text-[var(--green-700)] hover:underline cursor-pointer whitespace-nowrap"
              >
                ডিফল্ট রিসেট
              </button>
            </div>

            <form onSubmit={addHoliday} className="space-y-2 border-t border-[#eef1ec] pt-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  className="form-control text-xs"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                />
                <input
                  type="text"
                  required
                  placeholder="ছুটির বিবরণ (যেমন: ঈদ ছুটি)"
                  className="form-control text-xs"
                  value={newHolidayLabel}
                  onChange={(e) => setNewHolidayLabel(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                + ছুটি তালিকাভুক্ত করুন
              </button>
            </form>

            <div className="divide-y divide-[#eef1ec] max-h-[380px] overflow-y-auto">
              {holidays.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-6 text-center">কোনো ছুটি যুক্ত নেই।</p>
              ) : (
                holidays.map((h) => (
                  <div key={h.date} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-extrabold text-[var(--bad)] tabular-nums mr-2">{h.date}</span>
                      <span className="font-semibold text-[var(--ink)]">{h.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeHoliday(h.date)}
                      className="text-[var(--bad)] font-bold text-xs px-2 py-0.5 rounded bg-[var(--bad-bg)] border border-[#f4c3bd] cursor-pointer"
                    >
                      মুছুন
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Blank Printable Logbook Generator */}
          <div className="xl:col-span-3 space-y-3">
            <section className="card-box grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 no-print">
              <select className="form-select text-xs" value={logType} onChange={(e) => setLogType(e.target.value as 'workshop' | 'visitor' | 'lesson')}>
                <option value="workshop">ওয়ার্কশপ / ল্যাব লগবুক</option>
                <option value="visitor">অতিথি / ভিজিটর রেজিস্টার</option>
                <option value="lesson">দৈনিক পাঠ ও ক্লাস ডায়েরি</option>
              </select>
              <input className="form-control text-xs" placeholder="ল্যাব / রুম" value={logRoomName} onChange={(e) => setLogRoomName(e.target.value)} />
              <input className="form-control text-xs" placeholder="মাস/সেশন" value={logMonthLabel} onChange={(e) => setLogMonthLabel(e.target.value)} />
              <div className="flex gap-1.5">
                <input type="number" min={10} max={35} className="form-control text-xs w-16" value={logRowCount} onChange={(e) => setLogRowCount(Math.max(10, Math.min(35, Number(e.target.value) || 20)))} />
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void exportElementsPdf([logSheetRef.current], `logbook-${logType}-${logMonthLabel}.pdf`, 'landscape')}
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                >
                  PDF ডাউনলোড
                </button>
              </div>
            </section>

            <div className="overflow-x-auto bg-white rounded-xl border border-[var(--line)] shadow-sm">
              <div
                ref={logSheetRef}
                className="bg-white text-black"
                style={{ padding: '16px 20px', minWidth: '760px', fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif" }}
              >
                <RegisterHeader
                  settings={settings}
                  title={
                    logType === 'workshop'
                      ? 'ওয়ার্কশপ / কম্পিউটার ল্যাব ব্যবহার ও যন্ত্রপাতি লগবুক'
                      : logType === 'visitor'
                        ? 'অফিস অতিথি ও অভিভাবক সাক্ষাৎ রেজিস্টার'
                        : 'দৈনিক পাঠ পরিকল্পনা ও ক্লাস ডায়েরি রেজিস্টার'
                  }
                  metaItems={[
                    { label: 'স্থান / কক্ষ', value: logRoomName },
                    { label: 'মাস / সেশন', value: logMonthLabel },
                  ]}
                />
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#eef6f1' }}>
                      {(logType === 'workshop'
                        ? ['তারিখ', 'সময় (হতে–পর্যন্ত)', 'ব্যবহৃত যন্ত্রপাতি/টুলস', 'কাজের বিবরণ', 'অবস্থা (ভালো/ত্রুটি)', 'ব্যবহারকারী ও স্বাক্ষর']
                        : logType === 'visitor'
                          ? ['ক্রম', 'তারিখ ও সময়', 'আগন্তুকের নাম ও ঠিকানা', 'মোবাইল নম্বর', 'সাক্ষাতের উদ্দেশ্য', 'স্বাক্ষর ও মন্তব্য']
                          : ['তারিখ', 'ব্যাচ ও শিফট', 'পাঠের বিষয় / মডিউল', 'মোট উপস্থিত', 'গৃহীত প্র্যাকটিক্যাল কাজ', 'প্রশিক্ষকের স্বাক্ষর']
                      ).map((col) => (
                        <th key={col} style={{ border: '1px solid #334155', padding: '5px' }}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: logRowCount }).map((_, idx) => (
                      <tr key={idx} style={{ height: '24px' }}>
                        <td style={{ border: '1px solid #475569', textAlign: 'center', width: '52px', color: '#64748b' }}>
                          {logType === 'visitor' ? idx + 1 : ''}
                        </td>
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                        <td style={{ border: '1px solid #475569' }} />
                      </tr>
                    ))}
                  </tbody>
                </table>
                <HierarchicalSignatures
                  leftLabel="ল্যাব সহকারী / অফিস সহকারী"
                  middleLabel="চিফ ইন্সট্রাক্টর"
                  rightLabel="অধ্যক্ষ"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
