import { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import type { CourseItem } from '../../types';
import { sanitizeDigitsInput, sanitizePhoneInput } from '../../utils/bengaliText';

export type BulkEntityKind = 'batches' | 'courses' | 'notices' | 'faculty';
export type BulkEntryMode = 'table' | 'csv' | 'json';

interface AdminBulkEntryModalProps {
  open: boolean;
  kind: BulkEntityKind;
  initialMode?: BulkEntryMode;
  token: string;
  courses: CourseItem[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

type RowData = Record<string, string>;

interface EntityMeta {
  title: string;
  subtitle: string;
  endpoint: string;
  filename: string;
  headers: string[];
  headerLabels: string[];
  sampleRows: string[][];
  csvHint: string;
}

const META: Record<BulkEntityKind, EntityMeta> = {
  batches: {
    title: 'বাল্ক ভর্তি ব্যাচ এন্ট্রি',
    subtitle: 'একসাথে একাধিক ব্যাচ টেবিলে পূরণ করুন অথবা Excel/CSV থেকে পেস্ট বা আপলোড করুন',
    endpoint: '/api/admin/batches/bulk',
    filename: 'batches-bulk-template.csv',
    headers: [
      'title',
      'batchCode',
      'courseRef',
      'level',
      'cycleNo',
      'seats',
      'applicationFee',
      'shifts',
      'applicationStart',
      'applicationDeadline',
      'examDate',
      'examTime',
      'examVenue',
      'status',
    ],
    headerLabels: [
      'ব্যাচের নাম *',
      'কোড',
      'কোর্স কোড/নাম *',
      'লেভেল',
      'সাইকেল',
      'আসন',
      'ফি (৳, ফ্রি=0)',
      'শিফট (| দিয়ে আলাদা)',
      'শুরু (YYYY-MM-DD)',
      'শেষ তারিখ *',
      'পরীক্ষার তারিখ',
      'পরীক্ষার সময়',
      'স্থান',
      'স্ট্যাটাস',
    ],
    sampleRows: [
      [
        'এপ্রিল–জুন ২০২৭ (ব্যাচ-০২)',
        'DRV-2702',
        'DRV',
        'NTVQF Level-1',
        'Cycle-05',
        '40',
        '500',
        'সকাল শিফট (৯টা–১টা) | বিকাল শিফট (২টা–৬টা)',
        '2027-03-01',
        '2027-03-25',
        '2027-03-30',
        '10:00 AM',
        'Academic Building, Fenchuganj TTC.',
        'ভর্তি খোলা',
      ],
      [
        'এপ্রিল–জুন ২০২৭ (ব্যাচ-০২)',
        'ELW-2702',
        'ELW',
        'NTVQF Level-1',
        'Cycle-05',
        '30',
        '0',
        'সকাল শিফট (৯টা–১টা)',
        '2027-03-01',
        '2027-03-25',
        'To Be Announced',
        '10:00 AM',
        'Electrical Lab, Fenchuganj TTC.',
        'ভর্তি খোলা',
      ],
    ],
    csvHint: 'একাধিক শিফট লিখতে | (পাইপ) অথবা ; (সেমিকোলন) ব্যবহার করুন। ফ্রি ব্যাচের জন্য applicationFee ঘরে 0 দিন।',
  },
  courses: {
    title: 'বাল্ক কোর্স / ট্রেড এন্ট্রি',
    subtitle: 'একসাথে একাধিক নতুন প্রশিক্ষণ কোর্স/ট্রেড যুক্ত করুন (ফি ও শিফট কাস্টমভাবে)',
    endpoint: '/api/admin/courses/bulk',
    filename: 'courses-bulk-template.csv',
    headers: [
      'titleBn',
      'codePrefix',
      'titleEn',
      'duration',
      'seats',
      'admissionFee',
      'shifts',
      'minAge',
      'maxAge',
      'session',
      'examVenue',
      'category',
      'description',
    ],
    headerLabels: [
      'বাংলা নাম *',
      'কোড প্রিফিক্স *',
      'ইংরেজি নাম',
      'মেয়াদ',
      'আসন',
      'আবেদন ফি (৳)',
      'শিফট (| দিয়ে আলাদা)',
      'ন্যূনতম বয়স',
      'সর্বোচ্চ বয়স',
      'সেশন',
      'ভেন্যু',
      'ক্যাটাগরি',
      'বিবরণ',
    ],
    sampleRows: [
      [
        'প্লাম্বিং ও পাইপ ফিটিং',
        'PLB',
        'Plumbing & Pipe Fitting',
        '৩ মাস',
        '30',
        '300',
        'সকাল শিফট (৯টা–১টা) | বিকাল শিফট (২টা–৬টা)',
        '18',
        '45',
        'জানুয়ারি–মার্চ ২০২৭',
        'Plumbing Lab, Fenchuganj TTC.',
        'কারিগরি',
        'আবাসিক ও কমার্শিয়াল প্লাম্বিং প্রশিক্ষণ',
      ],
      [
        'রেফ্রিজারেশন অ্যান্ড এয়ার কন্ডিশনিং',
        'RAC',
        'Refrigeration & Air Conditioning',
        '৪ মাস',
        '25',
        '0',
        'সকাল শিফট (৯টা–১টা)',
        '18',
        '40',
        'জানুয়ারি–মার্চ ২০২৭',
        'RAC Lab, Fenchuganj TTC.',
        'ইলেকট্রিক্যাল ও কুলিং',
        'এসি ও ফ্রিজ রিপেয়ারিং ও সার্ভিসিং',
      ],
    ],
    csvHint: 'codePrefix অবশ্যই ইউনিক ইংরেজি অক্ষরের (সর্বোচ্চ ৪ অক্ষর) হতে হবে। একাধিক শিফটের মাঝে | দিন।',
  },
  notices: {
    title: 'বাল্ক নোটিশ প্রকাশ',
    subtitle: 'একসাথে একাধিক সাধারণ, গুরুত্বপূর্ণ বা জরুরি নোটিশ প্রকাশ করুন',
    endpoint: '/api/admin/notices/bulk',
    filename: 'notices-bulk-template.csv',
    headers: ['text', 'important', 'emergency', 'targetType', 'targetValue'],
    headerLabels: ['নোটিশের বিবরণ *', 'গুরুত্বপূর্ণ (হ্যাঁ/না)', 'জরুরি (হ্যাঁ/না)', 'টার্গেট (all/course/batch)', 'টার্গেট মান'],
    sampleRows: [
      ['আগামীকাল সকল ট্রেডের ব্যবহারিক ক্লাস যথাসময়ে অনুষ্ঠিত হবে।', 'হ্যাঁ', 'না', 'all', ''],
      ['ড্রাইভিং ব্যাচ-০১ এর মৌখিক পরীক্ষা রবিবার সকাল ১০টায়।', 'হ্যাঁ', 'হ্যাঁ', 'batch', 'DRV-2701'],
    ],
    csvHint: 'targetType হতে পারে all, course, batch বা student।',
  },
  faculty: {
    title: 'বাল্ক প্রশিক্ষক / স্টাফ এন্ট্রি',
    subtitle: 'একসাথে একাধিক প্রশিক্ষক, কর্মকর্তা ও স্টাফের তথ্য ডিরেক্টরিতে যুক্ত করুন',
    endpoint: '/api/admin/faculty/bulk',
    filename: 'faculty-bulk-template.csv',
    headers: ['nameBn', 'nameEn', 'designation', 'department', 'phone', 'email', 'qualification', 'status'],
    headerLabels: ['নাম (বাংলা) *', 'নাম (ইংরেজি)', 'পদবি *', 'বিভাগ/ট্রেড *', 'মোবাইল', 'ইমেইল', 'যোগ্যতা', 'অবস্থা'],
    sampleRows: [
      ['মোঃ হাসান আলী', 'Md. Hasan Ali', 'চিফ ইন্সট্রাক্টর', 'ইলেকট্রিক্যাল', '01711000001', 'hasan@ttc.gov.bd', 'বিএসসি (ইইই)', 'কর্মরত'],
      ['সাদিয়া রহমান', 'Sadia Rahman', 'ইন্সট্রাক্টর', 'কম্পিউটার অফিস অ্যাপ্লিকেশন', '01811000002', 'sadia@ttc.gov.bd', 'এমএসসি (সিএসই)', 'কর্মরত'],
    ],
    csvHint: 'অবস্থা হতে পারে: কর্মরত, ছুটিতে বা অবসরপ্রাপ্ত।',
  },
};

function createEmptyRow(kind: BulkEntityKind, courses: CourseItem[]): RowData {
  const today = new Date().toISOString().slice(0, 10);
  const firstCourse = courses[0];
  if (kind === 'batches') {
    return {
      title: '',
      batchCode: '',
      courseRef: firstCourse?.id || '',
      level: 'NTVQF Level-1',
      cycleNo: '',
      seats: String(firstCourse?.seats ?? 30),
      applicationFee: '',
      shifts: (firstCourse?.shifts || ['সকাল শিফট (৯টা–১টা)', 'বিকাল শিফট (২টা–৬টা)']).join(' | '),
      applicationStart: today,
      applicationDeadline: '',
      examDate: 'To Be Announced',
      examTime: '10:00 AM',
      examVenue: firstCourse?.examVenue || 'Academic Building, Fenchuganj TTC.',
      status: 'ভর্তি খোলা',
    };
  }
  if (kind === 'courses') {
    return {
      titleBn: '',
      codePrefix: '',
      titleEn: '',
      duration: '৩ মাস',
      seats: '30',
      admissionFee: '',
      shifts: 'সকাল শিফট (৯টা–১টা) | বিকাল শিফট (২টা–৬টা)',
      minAge: '18',
      maxAge: '45',
      session: 'জানুয়ারি–মার্চ ২০২৭',
      examVenue: 'Academic Building, Fenchuganj TTC.',
      category: '',
      description: '',
    };
  }
  if (kind === 'notices') {
    return {
      text: '',
      important: 'না',
      emergency: 'না',
      targetType: 'all',
      targetValue: '',
    };
  }
  return {
    nameBn: '',
    nameEn: '',
    designation: '',
    department: '',
    phone: '',
    email: '',
    qualification: '',
    status: 'কর্মরত',
  };
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseBulkText(text: string, headers: string[]): RowData[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const firstCols = parseDelimitedLine(lines[0], delimiter).map((c) => c.toLowerCase());
  const headerLower = headers.map((h) => h.toLowerCase());
  const looksLikeHeader = firstCols.some((c) => headerLower.includes(c));
  const dataLines = looksLikeHeader ? lines.slice(1) : lines;
  const colMap = looksLikeHeader ? firstCols : headerLower;

  return dataLines.map((line) => {
    const cols = parseDelimitedLine(line, delimiter);
    const row: RowData = {};
    headers.forEach((h) => {
      const idx = colMap.indexOf(h.toLowerCase());
      row[h] = idx >= 0 ? cols[idx] || '' : '';
    });
    if (!looksLikeHeader) {
      headers.forEach((h, i) => {
        row[h] = cols[i] || '';
      });
    }
    return row;
  });
}

function escapeCsvCell(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function parseJsonItems(raw: string): { rows: RowData[]; error: string | null } {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { rows: [], error: null };
  try {
    const parsed: unknown = JSON.parse(trimmed);
    let list: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.courses)) list = obj.courses;
      else if (Array.isArray(obj.items)) list = obj.items;
      else if (Array.isArray(obj.data)) list = obj.data;
      else if (Array.isArray(obj.records)) list = obj.records;
    }
    if (!list) {
      return {
        rows: [],
        error: 'JSON অবশ্যই একটি অ্যারে [...] হতে হবে অথবা { "courses": [...] } বা { "items": [...] } ফরম্যাটে হতে হবে।',
      };
    }
    const rows: RowData[] = list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
      .map((item) => {
        const out: RowData = {};
        Object.entries(item).forEach(([k, v]) => {
          if (Array.isArray(v)) {
            out[k] = v.map((x) => String(x ?? '').trim()).filter(Boolean).join(' | ');
          } else if (typeof v === 'boolean') {
            out[k] = v ? 'true' : 'false';
          } else if (v === null || v === undefined) {
            out[k] = '';
          } else {
            out[k] = String(v).trim();
          }
        });
        // Normalize common aliases so preview table renders smoothly
        if (!out.titleBn) out.titleBn = out.title_bn || out.nameBn || out.name_bn || out.title || out.name || '';
        if (!out.codePrefix) out.codePrefix = (out.code_prefix || out.code || out.prefix || '').toUpperCase();
        if (!out.titleEn) out.titleEn = out.title_en || out.nameEn || out.name_en || '';
        if (out.admissionFee === undefined || out.admissionFee === '') {
          out.admissionFee = out.admission_fee || out.fee || out.applicationFee || '';
        }
        return out;
      });
    return { rows, error: null };
  } catch (err) {
    return {
      rows: [],
      error: `সঠিক JSON ফরম্যাট নয়: ${err instanceof Error ? err.message : 'Syntax error'}`,
    };
  }
}

export function AdminBulkEntryModal({
  open,
  kind,
  initialMode = 'table',
  token,
  courses,
  onClose,
  onSuccess,
}: AdminBulkEntryModalProps) {
  const meta = META[kind];
  const [mode, setMode] = useState<BulkEntryMode>(initialMode);
  const [rows, setRows] = useState<RowData[]>(() => [
    createEmptyRow(kind, courses),
    createEmptyRow(kind, courses),
    createEmptyRow(kind, courses),
  ]);
  const [csvText, setCsvText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [submitting, setSubmitting] = useState(false);

  const existingCoursePrefixes = useMemo(
    () => new Set(courses.map((c) => c.codePrefix.toUpperCase())),
    [courses]
  );

  const parsedCsvRows = useMemo(() => parseBulkText(csvText, meta.headers), [csvText, meta.headers]);
  const parsedJson = useMemo(() => parseJsonItems(jsonText), [jsonText]);

  const activeRows = useMemo(() => {
    if (mode === 'csv') return parsedCsvRows;
    if (mode === 'json') return parsedJson.rows;
    return rows.filter((r) => {
      if (kind === 'batches') return Boolean(r.title?.trim() || r.batchCode?.trim());
      if (kind === 'courses') return Boolean(r.titleBn?.trim() || r.codePrefix?.trim());
      if (kind === 'notices') return Boolean(r.text?.trim());
      return Boolean(r.nameBn?.trim() || r.designation?.trim());
    });
  }, [mode, parsedCsvRows, parsedJson.rows, rows, kind]);

  if (!open) return null;

  function updateRow(idx: number, key: string, val: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: val } : r)));
  }

  function addRows(count: number) {
    setRows((prev) => [
      ...prev,
      ...Array.from({ length: count }, () => createEmptyRow(kind, courses)),
    ]);
  }

  function duplicateLastRow() {
    setRows((prev) => {
      if (prev.length === 0) return [createEmptyRow(kind, courses)];
      return [...prev, { ...prev[prev.length - 1] }];
    });
  }

  function removeRow(idx: number) {
    setRows((prev) => (prev.length <= 1 ? [createEmptyRow(kind, courses)] : prev.filter((_, i) => i !== idx)));
  }

  function buildSampleJsonPayload(): Array<Record<string, unknown>> {
    return meta.sampleRows.map((row) => {
      const obj: Record<string, unknown> = {};
      meta.headers.forEach((h, i) => {
        const val = row[i] ?? '';
        if (h === 'shifts') {
          obj[h] = val
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean);
        } else if (h === 'seats' || h === 'admissionFee' || h === 'applicationFee' || h === 'minAge' || h === 'maxAge') {
          obj[h] = val === '' ? '' : Number(val);
        } else {
          obj[h] = val;
        }
      });
      if (kind === 'courses') obj.active = true;
      return obj;
    });
  }

  function handleDownloadTemplate() {
    const csvLines = [
      meta.headers.join(','),
      ...meta.sampleRows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = meta.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadJsonTemplate() {
    const payload = buildSampleJsonPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = meta.filename.replace(/\.csv$/i, '.json');
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFileUpload(file: File | null, target: 'csv' | 'json') {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (target === 'json') setJsonText(content);
      else setCsvText(content);
    };
    reader.readAsText(file, 'utf-8');
  }

  async function handleSubmit() {
    if (mode === 'json' && parsedJson.error) {
      await Swal.fire({
        icon: 'error',
        title: 'JSON ফরম্যাটে ত্রুটি',
        text: parsedJson.error,
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (activeRows.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'কোনো তথ্য নেই',
        text: 'কমপক্ষে ১টি সারি পূরণ করুন অথবা CSV/JSON পেস্ট করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payloadItems = activeRows.map((r) => {
        if (kind === 'batches') {
          return {
            title: r.title,
            batchCode: r.batchCode,
            courseId: r.courseRef,
            courseRef: r.courseRef,
            level: r.level,
            cycleNo: r.cycleNo,
            seats: r.seats,
            applicationFee: r.applicationFee,
            shifts: r.shifts,
            applicationStart: r.applicationStart,
            applicationDeadline: r.applicationDeadline,
            examDate: r.examDate,
            examTime: r.examTime,
            examVenue: r.examVenue,
            status: r.status,
          };
        }
        return { ...r };
      });

      const bodyPayload: Record<string, unknown> = { items: payloadItems };
      if (kind === 'courses') {
        bodyPayload.duplicateMode = duplicateMode;
      }

      const res = await fetch(meta.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        createdCount?: number;
        updatedCount?: number;
        skipped?: Array<{ row: number; reason: string }>;
      };
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'বাল্ক এন্ট্রি ব্যর্থ হয়েছে',
          text: json.message || 'তথ্যগুলো যাচাই করে আবার চেষ্টা করুন।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }

      const createdCount = json.createdCount ?? 0;
      const updatedCount = json.updatedCount ?? 0;
      const skippedSummary =
        json.skipped && json.skipped.length > 0
          ? `<br/><div style="margin-top:8px;text-align:left;font-size:12px;max-height:120px;overflow:auto;"><strong>বাদ পড়া (${json.skipped.length}):</strong><ul style="margin:4px 0 0 16px;padding:0;">${json.skipped
              .slice(0, 10)
              .map((s) => `<li>সারি ${s.row}: ${s.reason}</li>`)
              .join('')}</ul></div>`
          : '';
      const detailText =
        updatedCount > 0
          ? `নতুন যুক্ত: <strong>${createdCount}টি</strong>, আপডেট: <strong>${updatedCount}টি</strong>${skippedSummary}`
          : skippedSummary || 'সবগুলো রেকর্ড সফলভাবে সংরক্ষিত হয়েছে।';

      await onSuccess();
      await Swal.fire({
        icon: 'success',
        title:
          updatedCount > 0
            ? `মোট ${createdCount + updatedCount}টি কোর্স প্রসেস হয়েছে!`
            : `মোট ${createdCount}টি এন্ট্রি সম্পন্ন!`,
        html: detailText,
        confirmButtonColor: '#0c3b2e',
      });
      setRows([createEmptyRow(kind, courses), createEmptyRow(kind, courses)]);
      setCsvText('');
      setJsonText('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[var(--line)] rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 border-b border-[var(--line)] bg-[#fafbf9]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[var(--ink)]">{meta.title}</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">{meta.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 rounded-lg border border-[#c5dfd2] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap hover:bg-[var(--green-50)]"
            >
              <i className="bi bi-download mr-1" aria-hidden="true"></i>নমুনা CSV
            </button>
            {kind === 'courses' && (
              <button
                type="button"
                onClick={handleDownloadJsonTemplate}
                className="px-3 py-1.5 rounded-lg border border-[#c5dfd2] bg-white text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap hover:bg-[var(--green-50)]"
              >
                <i className="bi bi-filetype-json mr-1" aria-hidden="true"></i>নমুনা JSON
              </button>
            )}
            <button
              type="button"
              aria-label="বন্ধ করুন"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
            >
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="px-5 py-2.5 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="inline-flex flex-wrap bg-[#eef1ec] p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setMode('table')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                mode === 'table' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
              }`}
            >
              <i className="bi bi-table mr-1" aria-hidden="true"></i>টেবিলে সারি যোগ করে ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('csv')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                mode === 'csv' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
              }`}
            >
              <i className="bi bi-file-earmark-spreadsheet mr-1" aria-hidden="true"></i>CSV / Excel ({parsedCsvRows.length})
            </button>
            {kind === 'courses' && (
              <button
                type="button"
                onClick={() => setMode('json')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                  mode === 'json' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
                }`}
              >
                <i className="bi bi-filetype-json mr-1" aria-hidden="true"></i>JSON ইম্পোর্ট ({parsedJson.rows.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {kind === 'courses' && (
              <select
                aria-label="ডুপ্লিকেট কোড থাকলে কী হবে"
                className="border border-[var(--line)] rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)]"
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as 'skip' | 'update')}
              >
                <option value="skip">একই কোড থাকলে এড়িয়ে যান</option>
                <option value="update">একই কোড থাকলে আপডেট করুন</option>
              </select>
            )}
            {mode === 'table' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => addRows(1)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer hover:bg-[var(--green-50)]"
                >
                  + ১টি সারি
                </button>
                <button
                  type="button"
                  onClick={() => addRows(5)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer hover:bg-[var(--green-50)]"
                >
                  + ৫টি সারি
                </button>
                <button
                  type="button"
                  onClick={duplicateLastRow}
                  className="px-2.5 py-1.5 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer"
                >
                  <i className="bi bi-copy mr-1" aria-hidden="true"></i>শেষ সারি কপি
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-3">
          {mode === 'table' ? (
            <>
              <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                  <thead className="bg-[#f4f7f5] text-[var(--ink)]">
                    <tr>
                      <th className="p-2 border-b border-[var(--line)] w-9 text-center">#</th>
                      {kind === 'batches' && (
                        <>
                          <th className="p-2 border-b border-[var(--line)] min-w-[180px]">ব্যাচের নাম *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[100px]">কোড</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[170px]">কোর্স *</th>
                          <th className="p-2 border-b border-[var(--line)] w-20">আসন</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">ফি (৳)</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[200px]">শিফট (| দিয়ে আলাদা)</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[135px]">শেষ তারিখ *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[120px]">স্ট্যাটাস</th>
                        </>
                      )}
                      {kind === 'courses' && (
                        <>
                          <th className="p-2 border-b border-[var(--line)] min-w-[180px]">কোর্সের নাম (বাংলা) *</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">কোড *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[150px]">ইংরেজি নাম</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">মেয়াদ</th>
                          <th className="p-2 border-b border-[var(--line)] w-20">আসন</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">ফি (৳)</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[210px]">শিফট (| দিয়ে আলাদা)</th>
                        </>
                      )}
                      {kind === 'notices' && (
                        <>
                          <th className="p-2 border-b border-[var(--line)] min-w-[320px]">নোটিশের বিবরণ *</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">গুরুত্বপূর্ণ</th>
                          <th className="p-2 border-b border-[var(--line)] w-24">জরুরি</th>
                          <th className="p-2 border-b border-[var(--line)] w-32">টার্গেট</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[140px]">টার্গেট মান</th>
                        </>
                      )}
                      {kind === 'faculty' && (
                        <>
                          <th className="p-2 border-b border-[var(--line)] min-w-[160px]">নাম (বাংলা) *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[140px]">নাম (ইংরেজি)</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[140px]">পদবি *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[150px]">বিভাগ/ট্রেড *</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[125px]">মোবাইল</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[140px]">ইমেইল</th>
                          <th className="p-2 border-b border-[var(--line)] min-w-[120px]">যোগ্যতা</th>
                        </>
                      )}
                      <th className="p-2 border-b border-[var(--line)] w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ec]">
                    {rows.map((r, idx) => (
                      <tr key={idx} className="hover:bg-[#fafbf9]">
                        <td className="p-1.5 text-center font-bold text-[var(--muted)] tabular-nums">
                          {idx + 1}
                        </td>
                        {kind === 'batches' && (
                          <>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="ব্যাচ-০২ (এপ্রিল–জুন)"
                                value={r.title || ''}
                                onChange={(e) => updateRow(idx, 'title', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="DRV-2702"
                                value={r.batchCode || ''}
                                onChange={(e) => updateRow(idx, 'batchCode', e.target.value.toUpperCase())}
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                className="form-select py-1.5 px-2 text-xs"
                                value={r.courseRef || ''}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  const c = courses.find((item) => item.id === nextId);
                                  setRows((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            courseRef: nextId,
                                            seats: row.seats || String(c?.seats ?? 30),
                                            shifts:
                                              c?.shifts && c.shifts.length > 0
                                                ? c.shifts.join(' | ')
                                                : row.shifts,
                                            examVenue: c?.examVenue || row.examVenue,
                                          }
                                        : row
                                    )
                                  );
                                }}
                              >
                                <option value="">কোর্স বাছাই</option>
                                {courses.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.titleBn} ({c.codePrefix})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                className="form-control py-1.5 px-2 text-xs tabular-nums"
                                value={r.seats || ''}
                                onChange={(e) => updateRow(idx, 'seats', sanitizeDigitsInput(e.target.value, 4))}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="ফ্রি=0"
                                className="form-control py-1.5 px-2 text-xs tabular-nums"
                                value={r.applicationFee || ''}
                                onChange={(e) =>
                                  updateRow(idx, 'applicationFee', sanitizeDigitsInput(e.target.value, 5))
                                }
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="সকাল | বিকাল"
                                value={r.shifts || ''}
                                onChange={(e) => updateRow(idx, 'shifts', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="date"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.applicationDeadline || ''}
                                onChange={(e) => updateRow(idx, 'applicationDeadline', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                className="form-select py-1.5 px-2 text-xs"
                                value={r.status || 'ভর্তি খোলা'}
                                onChange={(e) => updateRow(idx, 'status', e.target.value)}
                              >
                                <option value="ভর্তি খোলা">ভর্তি খোলা</option>
                                <option value="চলমান">চলমান</option>
                                <option value="ভর্তি বন্ধ">ভর্তি বন্ধ</option>
                                <option value="সমাপ্ত">সমাপ্ত</option>
                              </select>
                            </td>
                          </>
                        )}
                        {kind === 'courses' && (
                          <>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="প্লাম্বিং ও পাইপ ফিটিং"
                                value={r.titleBn || ''}
                                onChange={(e) => updateRow(idx, 'titleBn', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                maxLength={4}
                                className="form-control py-1.5 px-2 text-xs uppercase"
                                placeholder="PLB"
                                value={r.codePrefix || ''}
                                onChange={(e) =>
                                  updateRow(idx, 'codePrefix', e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                                }
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="Plumbing"
                                value={r.titleEn || ''}
                                onChange={(e) => updateRow(idx, 'titleEn', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.duration || ''}
                                onChange={(e) => updateRow(idx, 'duration', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                className="form-control py-1.5 px-2 text-xs tabular-nums"
                                value={r.seats || ''}
                                onChange={(e) => updateRow(idx, 'seats', sanitizeDigitsInput(e.target.value, 4))}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="ফ্রি=0"
                                className="form-control py-1.5 px-2 text-xs tabular-nums"
                                value={r.admissionFee || ''}
                                onChange={(e) =>
                                  updateRow(idx, 'admissionFee', sanitizeDigitsInput(e.target.value, 5))
                                }
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="সকাল | বিকাল"
                                value={r.shifts || ''}
                                onChange={(e) => updateRow(idx, 'shifts', e.target.value)}
                              />
                            </td>
                          </>
                        )}
                        {kind === 'notices' && (
                          <>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="নোটিশের লেখা..."
                                value={r.text || ''}
                                onChange={(e) => updateRow(idx, 'text', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                className="form-select py-1.5 px-2 text-xs"
                                value={r.important || 'না'}
                                onChange={(e) => updateRow(idx, 'important', e.target.value)}
                              >
                                <option value="না">না</option>
                                <option value="হ্যাঁ">হ্যাঁ</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <select
                                className="form-select py-1.5 px-2 text-xs"
                                value={r.emergency || 'না'}
                                onChange={(e) => updateRow(idx, 'emergency', e.target.value)}
                              >
                                <option value="না">না</option>
                                <option value="হ্যাঁ">হ্যাঁ</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <select
                                className="form-select py-1.5 px-2 text-xs"
                                value={r.targetType || 'all'}
                                onChange={(e) => updateRow(idx, 'targetType', e.target.value)}
                              >
                                <option value="all">সবার জন্য</option>
                                <option value="course">নির্দিষ্ট কোর্স</option>
                                <option value="batch">নির্দিষ্ট ব্যাচ</option>
                                <option value="student">নির্দিষ্ট রোল</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                placeholder="যেমন: DRV-2701"
                                disabled={(r.targetType || 'all') === 'all'}
                                value={r.targetValue || ''}
                                onChange={(e) => updateRow(idx, 'targetValue', e.target.value)}
                              />
                            </td>
                          </>
                        )}
                        {kind === 'faculty' && (
                          <>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.nameBn || ''}
                                onChange={(e) => updateRow(idx, 'nameBn', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.nameEn || ''}
                                onChange={(e) => updateRow(idx, 'nameEn', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.designation || ''}
                                onChange={(e) => updateRow(idx, 'designation', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.department || ''}
                                onChange={(e) => updateRow(idx, 'department', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="tel"
                                inputMode="tel"
                                className="form-control py-1.5 px-2 text-xs tabular-nums"
                                value={r.phone || ''}
                                onChange={(e) => updateRow(idx, 'phone', sanitizePhoneInput(e.target.value))}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="email"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.email || ''}
                                onChange={(e) => updateRow(idx, 'email', e.target.value)}
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                className="form-control py-1.5 px-2 text-xs"
                                value={r.qualification || ''}
                                onChange={(e) => updateRow(idx, 'qualification', e.target.value)}
                              />
                            </td>
                          </>
                        )}
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            aria-label="সারি মুছুন"
                            onClick={() => removeRow(idx)}
                            className="w-7 h-7 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] grid place-items-center cursor-pointer"
                          >
                            <i className="bi bi-trash3 text-[11px]" aria-hidden="true"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[var(--muted)]">{meta.csvHint}</p>
            </>
          ) : mode === 'csv' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                <div className="text-xs text-[var(--muted)]">
                  <strong className="text-[var(--ink)]">কলাম ক্রম:</strong>{' '}
                  <span className="font-mono text-[11px]">{meta.headers.join(', ')}</span>
                </div>
                <label className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold cursor-pointer whitespace-nowrap">
                  <i className="bi bi-upload mr-1" aria-hidden="true"></i>CSV ফাইল আপলোড
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files?.[0] || null, 'csv')}
                  />
                </label>
              </div>
              <textarea
                rows={7}
                className="form-control font-mono text-xs"
                placeholder={`নমুনা CSV ডাউনলোড করুন অথবা Excel / Google Sheets থেকে সরাসরি সারিগুলো এখানে পেস্ট করুন...`}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <p className="text-[11px] text-[var(--muted)]">{meta.csvHint}</p>

              {parsedCsvRows.length > 0 && (
                <div className="overflow-x-auto border border-[#c5dfd2] rounded-xl bg-[#f8fcfa]">
                  <p className="px-3 py-2 text-xs font-extrabold text-[var(--green-900)] border-b border-[#c5dfd2]">
                    প্রিভিউ ({parsedCsvRows.length}টি সারি শনাক্ত হয়েছে)
                  </p>
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-white text-[var(--muted)]">
                        <th className="p-2 border-b border-[#d9ebe1]">#</th>
                        {kind === 'courses' && (
                          <th className="p-2 border-b border-[#d9ebe1] whitespace-nowrap">অবস্থা</th>
                        )}
                        {meta.headerLabels.slice(0, 8).map((lbl) => (
                          <th key={lbl} className="p-2 border-b border-[#d9ebe1] whitespace-nowrap">
                            {lbl}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e4efe9]">
                      {parsedCsvRows.slice(0, 30).map((row, i) => {
                        const codeUpper = String(row.codePrefix || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
                        const exists = kind === 'courses' && codeUpper && existingCoursePrefixes.has(codeUpper);
                        return (
                          <tr key={i}>
                            <td className="p-2 font-bold tabular-nums">{i + 1}</td>
                            {kind === 'courses' && (
                              <td className="p-2 whitespace-nowrap">
                                {exists ? (
                                  <span
                                    className={`font-bold ${
                                      duplicateMode === 'update' ? 'text-[var(--warn)]' : 'text-[var(--muted)]'
                                    }`}
                                  >
                                    {duplicateMode === 'update' ? 'আপডেট' : 'এড়িয়ে যাবে'}
                                  </span>
                                ) : (
                                  <span className="font-bold text-[var(--ok)]">নতুন</span>
                                )}
                              </td>
                            )}
                            {meta.headers.slice(0, 8).map((h) => (
                              <td key={h} className="p-2 max-w-[180px] truncate">
                                {row[h] || '—'}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                <div className="text-xs text-[var(--muted)]">
                  <strong className="text-[var(--ink)]">সমর্থিত ফরম্যাট:</strong>{' '}
                  <span className="font-mono text-[11px]">[ &#123; titleBn, codePrefix, ... &#125; ]</span> অথবা{' '}
                  <span className="font-mono text-[11px]">&#123; "courses": [...] &#125;</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setJsonText(JSON.stringify(buildSampleJsonPayload(), null, 2))}
                    className="px-3 py-1.5 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <i className="bi bi-lightning-charge mr-1" aria-hidden="true"></i>নমুনা লোড
                  </button>
                  <label className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold cursor-pointer whitespace-nowrap">
                    <i className="bi bi-upload mr-1" aria-hidden="true"></i>JSON ফাইল আপলোড
                    <input
                      type="file"
                      accept=".json,application/json,text/plain"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0] || null, 'json')}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={9}
                className="form-control font-mono text-xs"
                placeholder={`[\n  {\n    "titleBn": "প্লাম্বিং ও পাইপ ফিটিং",\n    "codePrefix": "PLB",\n    "duration": "৩ মাস",\n    "seats": 30,\n    "admissionFee": 500,\n    "shifts": ["সকাল শিফট (৯টা–১টা)", "বিকাল শিফট (২টা–৬টা)"]\n  }\n]`}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
              />
              {parsedJson.error && (
                <div className="p-2.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold">
                  {parsedJson.error}
                </div>
              )}
              <p className="text-[11px] text-[var(--muted)]">
                কী-এর নাম হিসেবে titleBn/nameBn, codePrefix/code, admissionFee/fee ও shifts (অ্যারে বা | দিয়ে আলাদা) স্বয়ংক্রিয়ভাবে চেনা হবে।
              </p>

              {parsedJson.rows.length > 0 && !parsedJson.error && (
                <div className="overflow-x-auto border border-[#c5dfd2] rounded-xl bg-[#f8fcfa]">
                  <p className="px-3 py-2 text-xs font-extrabold text-[var(--green-900)] border-b border-[#c5dfd2]">
                    JSON প্রিভিউ ({parsedJson.rows.length}টি কোর্স শনাক্ত হয়েছে)
                  </p>
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-white text-[var(--muted)]">
                        <th className="p-2 border-b border-[#d9ebe1]">#</th>
                        <th className="p-2 border-b border-[#d9ebe1] whitespace-nowrap">অবস্থা</th>
                        {meta.headerLabels.slice(0, 8).map((lbl) => (
                          <th key={lbl} className="p-2 border-b border-[#d9ebe1] whitespace-nowrap">
                            {lbl}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e4efe9]">
                      {parsedJson.rows.slice(0, 30).map((row, i) => {
                        const codeUpper = String(row.codePrefix || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
                        const exists = codeUpper && existingCoursePrefixes.has(codeUpper);
                        return (
                          <tr key={i}>
                            <td className="p-2 font-bold tabular-nums">{i + 1}</td>
                            <td className="p-2 whitespace-nowrap">
                              {exists ? (
                                <span
                                  className={`font-bold ${
                                    duplicateMode === 'update' ? 'text-[var(--warn)]' : 'text-[var(--muted)]'
                                  }`}
                                >
                                  {duplicateMode === 'update' ? 'আপডেট' : 'এড়িয়ে যাবে'}
                                </span>
                              ) : (
                                <span className="font-bold text-[var(--ok)]">নতুন</span>
                              )}
                            </td>
                            {meta.headers.slice(0, 8).map((h) => (
                              <td key={h} className="p-2 max-w-[180px] truncate">
                                {row[h] || '—'}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[#fafbf9] flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--muted)]">
            সংরক্ষণের জন্য প্রস্তুত: <strong className="text-[var(--green-900)] tabular-nums">{activeRows.length}</strong> টি এন্ট্রি
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={submitting || activeRows.length === 0}
              onClick={() => void handleSubmit()}
              className="px-5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
            >
              <i className="bi bi-check2-circle mr-1" aria-hidden="true"></i>
              {submitting ? 'সংরক্ষণ হচ্ছে...' : `সবগুলো সংরক্ষণ করুন (${activeRows.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
