import type {
  ApplicationRecord,
  MoneyReceiptLineItem,
  MoneyReceiptRecord,
  PaymentRecord,
} from '../types.ts';

export interface SheetColSpec {
  key: string;
  widthPct: number;
}

/**
 * Exact percentage column distributions summing to 100% for every A4 sheet template.
 * Guarantees crisp `table-layout: fixed` alignment across browser print & html2canvas PDF export.
 */
export const SHEET_COLGROUPS = {
  exam: [
    { key: 'sl', widthPct: 5 },
    { key: 'photo', widthPct: 7 },
    { key: 'roll', widthPct: 11 },
    { key: 'name', widthPct: 19 },
    { key: 'father', widthPct: 13 },
    { key: 'mobile', widthPct: 12 },
    { key: 'shift', widthPct: 7 },
    { key: 'signature', widthPct: 18 },
    { key: 'remarks', widthPct: 8 },
  ],
  class15: [
    { key: 'sl', widthPct: 3.5 },
    { key: 'roll', widthPct: 8.5 },
    { key: 'name', widthPct: 18 },
    { key: 'mobile', widthPct: 10 },
    ...Array.from({ length: 15 }, (_, i) => ({
      key: `d${i + 1}`,
      widthPct: 3.6,
    })),
    { key: 'total', widthPct: 6 },
  ],
  selected: [
    { key: 'sl', widthPct: 7 },
    { key: 'roll', widthPct: 11 },
    { key: 'name', widthPct: 20 },
    { key: 'course', widthPct: 21 },
    { key: 'shift', widthPct: 8 },
    { key: 'mobile', widthPct: 12 },
    { key: 'status', widthPct: 11 },
    { key: 'seat', widthPct: 10 },
  ],
  course_results: [
    { key: 'sl', widthPct: 6 },
    { key: 'roll', widthPct: 9.5 },
    { key: 'name', widthPct: 17 },
    { key: 'father', widthPct: 12.5 },
    { key: 'written', widthPct: 7.5 },
    { key: 'practical', widthPct: 8.5 },
    { key: 'viva', widthPct: 6.5 },
    { key: 'att', widthPct: 6.5 },
    { key: 'total', widthPct: 7 },
    { key: 'grade', widthPct: 6.5 },
    { key: 'status', widthPct: 12.5 },
  ],
  admission_results: [
    { key: 'merit', widthPct: 7 },
    { key: 'roll', widthPct: 10 },
    { key: 'name', widthPct: 18 },
    { key: 'father', widthPct: 13 },
    { key: 'shiftCourse', widthPct: 16 },
    { key: 'written', widthPct: 7.5 },
    { key: 'viva', widthPct: 9.5 },
    { key: 'total', widthPct: 7 },
    { key: 'status', widthPct: 12 },
  ],
} as const satisfies Record<string, readonly SheetColSpec[]>;

export function getColgroupTotalPct(cols: readonly SheetColSpec[]): number {
  const sum = cols.reduce((acc, c) => acc + c.widthPct, 0);
  return Math.round(sum * 100) / 100;
}

export interface BulkFilterCriteria {
  courseId?: string;
  courseName?: string;
  batchId?: string;
  batchTitle?: string;
  status?: string;
  search?: string;
}

export function normalizeMatchText(v: string | undefined | null): string {
  return String(v || '').trim().toLowerCase();
}

export function matchesCourseAndBatch(
  item: {
    courseId?: string;
    courseName?: string;
    batchId?: string;
    batch?: string;
    batchTitle?: string;
  },
  criteria: BulkFilterCriteria
): boolean {
  const wantCourseId = normalizeMatchText(criteria.courseId);
  const wantCourseName = normalizeMatchText(criteria.courseName);
  const wantBatchId = normalizeMatchText(criteria.batchId);
  const wantBatchTitle = normalizeMatchText(criteria.batchTitle);

  if (wantCourseId && wantCourseId !== 'all') {
    const itemCourseId = normalizeMatchText(item.courseId);
    const itemCourseName = normalizeMatchText(item.courseName);
    if (itemCourseId) {
      if (itemCourseId !== wantCourseId) return false;
    } else if (!wantCourseName || itemCourseName !== wantCourseName) {
      return false;
    }
  }

  if (wantBatchId && wantBatchId !== 'all') {
    const itemBatchId = normalizeMatchText(item.batchId);
    const itemBatchName = normalizeMatchText(item.batch || item.batchTitle);
    if (itemBatchId) {
      if (itemBatchId !== wantBatchId) return false;
    } else if (!wantBatchTitle || itemBatchName !== wantBatchTitle) {
      return false;
    }
  }

  return true;
}

export function filterApplicationsForBulk(
  applications: ApplicationRecord[],
  criteria: BulkFilterCriteria
): ApplicationRecord[] {
  const wantStatus = String(criteria.status || 'all').trim();
  const q = normalizeMatchText(criteria.search);

  return applications.filter((app) => {
    if (!matchesCourseAndBatch(app, criteria)) return false;
    if (wantStatus && wantStatus !== 'all' && app.appStatus !== wantStatus) {
      return false;
    }
    if (q) {
      const hay = [
        app.ref,
        app.nameBn,
        app.nameEn,
        app.mobile,
        app.courseName,
        app.batch,
        app.nid,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface UnifiedReceiptEntry {
  id: string;
  source: 'custom' | 'payment';
  receiptNo: string;
  issuedDate: string;
  payerNameBn: string;
  payerRef: string;
  courseId?: string;
  courseName: string;
  batchId?: string;
  batchTitle: string;
  mobile: string;
  method: string;
  trxRef: string;
  status: string;
  items: MoneyReceiptLineItem[];
  subtotal: number;
  discount: number;
  refundAmount: number;
  refundReason?: string;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  remarks: string;
  issuedBy: string;
  voidReason?: string;
}

export function buildUnifiedReceiptEntries(
  payments: PaymentRecord[],
  customReceipts: MoneyReceiptRecord[],
  applications: ApplicationRecord[]
): UnifiedReceiptEntry[] {
  const appByRef = new Map<string, ApplicationRecord>();
  for (const app of applications) {
    if (app.ref) {
      appByRef.set(app.ref.trim().toUpperCase(), app);
    }
  }

  const seenKeys = new Set<string>();
  const entries: UnifiedReceiptEntry[] = [];

  for (const r of customReceipts) {
    const key = normalizeMatchText(r.receiptNo);
    const trxKey = normalizeMatchText(r.trxRef);
    if (key) seenKeys.add(key);
    if (trxKey) seenKeys.add(trxKey);
    const matchedApp = r.payerRef ? appByRef.get(r.payerRef.trim().toUpperCase()) : undefined;
    entries.push({
      id: `cr-${r.id}`,
      source: 'custom',
      receiptNo: r.receiptNo,
      issuedDate: r.issuedDate,
      payerNameBn: r.payerNameBn,
      payerRef: r.payerRef || '—',
      courseId: matchedApp?.courseId,
      courseName: r.courseName || matchedApp?.courseName || 'প্রশিক্ষণ ফি / অন্যান্য',
      batchId: matchedApp?.batchId,
      batchTitle: r.batchTitle || matchedApp?.batch || '',
      mobile: r.mobile || matchedApp?.mobile || '—',
      method: r.method,
      trxRef: r.trxRef || '',
      status: r.status,
      items: r.items || [],
      subtotal: Number(r.subtotal) || 0,
      discount: Number(r.discount) || 0,
      refundAmount: 0,
      netPayable: Number(r.netPayable) || 0,
      paidAmount: Number(r.paidAmount) || 0,
      dueAmount: Number(r.dueAmount) || 0,
      remarks: r.remarks || '',
      issuedBy: r.issuedBy || 'অফিস হিসাব শাখা',
      voidReason: r.voidReason,
    });
  }

  for (const p of payments) {
    const trxKey = normalizeMatchText(p.trxId);
    if (trxKey && seenKeys.has(trxKey)) continue;
    if (trxKey) seenKeys.add(trxKey);
    const matchedApp = p.applicantRef ? appByRef.get(p.applicantRef.trim().toUpperCase()) : undefined;
    const amount = Number(p.amount) || 0;
    const refund = p.refundStatus === 'refunded' ? Number(p.refundAmount) || 0 : 0;
    const net = Math.max(0, amount - refund);
    entries.push({
      id: `pay-${p.id}`,
      source: 'payment',
      receiptNo: p.trxId,
      issuedDate: /^\d{4}-\d{2}-\d{2}/.test(p.paidAt || '')
        ? p.paidAt.slice(0, 10)
        : String(p.paidAt || '').trim() || new Date().toISOString().slice(0, 10),
      payerNameBn: p.applicantNameBn,
      payerRef: p.applicantRef || '—',
      courseId: matchedApp?.courseId,
      courseName: p.courseName || matchedApp?.courseName || 'প্রশিক্ষণ কোর্স',
      batchId: matchedApp?.batchId,
      batchTitle: matchedApp?.batch || '',
      mobile: p.mobile || matchedApp?.mobile || '—',
      method: p.providerName || p.method,
      trxRef: p.trxId,
      status: p.refundStatus === 'refunded' ? 'বাতিল' : p.status,
      items: [
        {
          id: `pay-item-${p.id}`,
          title: `${p.purpose || 'ভর্তি / প্রশিক্ষণ ফি'}${p.installmentNo ? ` (কিস্তি #${p.installmentNo})` : ''}`,
          qty: 1,
          unitPrice: amount,
          lineTotal: amount,
        },
      ],
      subtotal: amount,
      discount: 0,
      refundAmount: refund,
      refundReason: p.refundReason,
      netPayable: amount,
      paidAmount: net,
      dueAmount: 0,
      remarks: '',
      issuedBy: p.verifiedBy || 'অফিস হিসাব শাখা',
    });
  }

  return entries;
}

export function filterReceiptsForBulk(
  receipts: UnifiedReceiptEntry[],
  criteria: BulkFilterCriteria
): UnifiedReceiptEntry[] {
  const wantStatus = String(criteria.status || 'all').trim();
  const q = normalizeMatchText(criteria.search);

  return receipts.filter((r) => {
    if (!matchesCourseAndBatch(r, criteria)) return false;
    if (wantStatus && wantStatus !== 'all' && r.status !== wantStatus) {
      return false;
    }
    if (q) {
      const hay = [
        r.receiptNo,
        r.trxRef,
        r.payerRef,
        r.payerNameBn,
        r.mobile,
        r.courseName,
        r.batchTitle,
        r.method,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function chunkItemsForTwoUp<T>(items: T[]): Array<[T, T | null]> {
  const pairs: Array<[T, T | null]> = [];
  for (let i = 0; i < items.length; i += 2) {
    pairs.push([items[i], items[i + 1] ?? null]);
  }
  return pairs;
}

export function sanitizeBulkPdfFilename(prefix: string, courseLabel?: string, batchLabel?: string): string {
  const clean = (s?: string) =>
    String(s || '')
      .trim()
      .replace(/[^A-Za-z0-9\u0980-\u09FF_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36);
  const parts = [clean(prefix), clean(courseLabel), clean(batchLabel)].filter(Boolean);
  return `${parts.join('_') || 'TTC_Bulk_Documents'}.pdf`;
}
