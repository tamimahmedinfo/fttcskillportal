import type { MoneyReceiptLineItem, MoneyReceiptRecord } from '../types';

const BN_ONES = [
  '',
  'এক',
  'দুই',
  'তিন',
  'চার',
  'পাঁচ',
  'ছয়',
  'সাত',
  'আট',
  'নয়',
  'দশ',
  'এগারো',
  'বারো',
  'তেরো',
  'চৌদ্দ',
  'পনেরো',
  'ষোল',
  'সতেরো',
  'আঠারো',
  'উনিশ',
  'বিশ',
  'একুশ',
  'বাইশ',
  'তেইশ',
  'চব্বিশ',
  'পঁচিশ',
  'ছাব্বিশ',
  'সাতাশ',
  'আটাশ',
  'ঊনত্রিশ',
  'ত্রিশ',
  'একত্রিশ',
  'বত্রিশ',
  'তেত্রিশ',
  'চৌত্রিশ',
  'পঁয়ত্রিশ',
  'ছত্রিশ',
  'সাঁইত্রিশ',
  'আটত্রিশ',
  'ঊনচল্লিশ',
  'চল্লিশ',
  'একচল্লিশ',
  'বিয়াল্লিশ',
  'তেতাল্লিশ',
  'চুয়াল্লিশ',
  'পঁয়তাল্লিশ',
  'ছেচল্লিশ',
  'সাতচল্লিশ',
  'আটচল্লিশ',
  'ঊনপঞ্চাশ',
  'পঞ্চাশ',
  'একান্ন',
  'বায়ান্ন',
  'তিপ্পান্ন',
  'চুয়ান্ন',
  'পঞ্চান্ন',
  'ছাপ্পান্ন',
  'সাতান্ন',
  'আটান্ন',
  'ঊনষাট',
  'ষাট',
  'একষট্টি',
  'বাষট্টি',
  'তেষট্টি',
  'চৌষট্টি',
  'পঁয়ষট্টি',
  'ছেষট্টি',
  'সাতষট্টি',
  'আটষট্টি',
  'ঊনসত্তর',
  'সত্তর',
  'একাত্তর',
  'বাহাত্তর',
  'তিয়াত্তর',
  'চুয়াত্তর',
  'পঁচাত্তর',
  'ছিয়াত্তর',
  'সাতাত্তর',
  'আটাত্তর',
  'ঊনআশি',
  'আশি',
  'একাশি',
  'বিরাশি',
  'তিরাশি',
  'চুরাশি',
  'পঁচাশি',
  'ছিয়াশি',
  'সাতাশি',
  'আটাশি',
  'ঊননব্বই',
  'নব্বই',
  'একানব্বই',
  'বিরানব্বই',
  'তিরানব্বই',
  'চুরানব্বই',
  'পঁচানব্বই',
  'ছিয়ানব্বই',
  'সাতানব্বই',
  'আটানব্বই',
  'নিরানব্বই',
];

const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

export function numberToBengaliWords(rawAmount: number): string {
  const n = Math.floor(Math.max(0, Number.isFinite(rawAmount) ? rawAmount : 0));
  if (n === 0) return 'শূন্য টাকা মাত্র';

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore > 0) parts.push(`${crore < 100 ? BN_ONES[crore] : String(crore)} কোটি`);
  if (lakh > 0) parts.push(`${BN_ONES[lakh]} লক্ষ`);
  if (thousand > 0) parts.push(`${BN_ONES[thousand]} হাজার`);
  if (hundred > 0) parts.push(`${BN_ONES[hundred]} শত`);
  if (rest > 0) parts.push(BN_ONES[rest]);

  return `${parts.join(' ').trim()} টাকা মাত্র`;
}

function enUnder100(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${EN_TENS[t]} ${EN_ONES[o]}` : EN_TENS[t];
}

export function numberToEnglishWords(rawAmount: number): string {
  const n = Math.floor(Math.max(0, Number.isFinite(rawAmount) ? rawAmount : 0));
  if (n === 0) return 'Zero Taka Only';

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore > 0) parts.push(`${crore < 100 ? enUnder100(crore) : String(crore)} Crore`);
  if (lakh > 0) parts.push(`${enUnder100(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${enUnder100(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${EN_ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(enUnder100(rest));

  return `${parts.join(' ').trim()} Taka Only`;
}

export function generateReceiptSerial(existingCount: number, dateIso = new Date().toISOString()): string {
  const ym = dateIso.slice(0, 7).replace('-', '');
  const seq = String(Math.max(1, existingCount + 1)).padStart(4, '0');
  return `MR-${ym}-${seq}`;
}

export function computeReceiptTotals(
  items: MoneyReceiptLineItem[],
  rawDiscount = 0,
  rawPaidAmount?: number
): {
  subtotal: number;
  discount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  status: 'পরিশোধিত' | 'আংশিক' | 'বকেয়া';
} {
  const subtotal = Math.max(
    0,
    Math.round(
      items.reduce((sum, item) => {
        const qty = Math.max(1, Number(item.qty) || 1);
        const unit = Math.max(0, Number(item.unitPrice) || 0);
        return sum + qty * unit;
      }, 0) * 100
    ) / 100
  );
  const discount = Math.min(subtotal, Math.max(0, Math.round((Number(rawDiscount) || 0) * 100) / 100));
  const netPayable = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
  const paidAmount =
    rawPaidAmount === undefined || !Number.isFinite(Number(rawPaidAmount))
      ? netPayable
      : Math.min(netPayable, Math.max(0, Math.round(Number(rawPaidAmount) * 100) / 100));
  const dueAmount = Math.max(0, Math.round((netPayable - paidAmount) * 100) / 100);
  const status =
    dueAmount <= 0 && netPayable > 0
      ? 'পরিশোধিত'
      : paidAmount > 0 && dueAmount > 0
        ? 'আংশিক'
        : netPayable === 0
          ? 'পরিশোধিত'
          : 'বকেয়া';

  return { subtotal, discount, netPayable, paidAmount, dueAmount, status };
}

export function sanitizeCustomReceiptInput(raw: unknown): {
  payerNameBn: string;
  payerRef: string;
  courseName: string;
  batchTitle: string;
  mobile: string;
  method: string;
  trxRef: string;
  issuedDate: string;
  remarks: string;
  items: MoneyReceiptLineItem[];
  discount: number;
  paidAmount: number;
  sendInternalMail: boolean;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const payerNameBn = String(obj.payerNameBn || '').trim().slice(0, 120);
  if (!payerNameBn) return null;

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: MoneyReceiptLineItem[] = [];
  for (const it of rawItems.slice(0, 20)) {
    if (!it || typeof it !== 'object') continue;
    const itemObj = it as Record<string, unknown>;
    const title = String(itemObj.title || '').trim().slice(0, 120);
    const qty = Math.min(999, Math.max(1, Math.floor(Number(itemObj.qty) || 1)));
    const unitPrice = Math.min(10000000, Math.max(0, Math.round((Number(itemObj.unitPrice) || 0) * 100) / 100));
    if (!title || unitPrice <= 0) continue;
    items.push({
      id: `item-${items.length + 1}`,
      title,
      qty,
      unitPrice,
      lineTotal: Math.round(qty * unitPrice * 100) / 100,
    });
  }
  if (items.length === 0) return null;

  const discount = Math.max(0, Number(obj.discount) || 0);
  const totals = computeReceiptTotals(
    items,
    discount,
    obj.paidAmount === undefined || obj.paidAmount === '' ? undefined : Number(obj.paidAmount)
  );
  const dateRaw = String(obj.issuedDate || '').trim();
  const issuedDate = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw)
    ? dateRaw
    : new Date().toISOString().slice(0, 10);

  return {
    payerNameBn,
    payerRef: String(obj.payerRef || '').trim().toUpperCase().slice(0, 40),
    courseName: String(obj.courseName || '').trim().slice(0, 120),
    batchTitle: String(obj.batchTitle || '').trim().slice(0, 80),
    mobile: String(obj.mobile || '').replace(/[^0-9]/g, '').slice(0, 15),
    method: String(obj.method || 'Office Counter').trim().slice(0, 50),
    trxRef: String(obj.trxRef || '').trim().slice(0, 60),
    issuedDate,
    remarks: String(obj.remarks || '').trim().slice(0, 300),
    items,
    discount: totals.discount,
    paidAmount: totals.paidAmount,
    sendInternalMail: Boolean(obj.sendInternalMail),
  };
}

function csvSafeCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildReceiptsCsv(rows: MoneyReceiptRecord[]): string {
  const header = [
    'ReceiptNo',
    'Date',
    'PayerName',
    'RollRef',
    'Mobile',
    'Course',
    'Method',
    'Subtotal',
    'Discount',
    'NetPayable',
    'Paid',
    'Due',
    'Status',
  ].join(',');
  const lines = rows.map((r) =>
    [
      r.receiptNo,
      r.issuedDate,
      r.payerNameBn,
      r.payerRef,
      r.mobile,
      r.courseName,
      r.method,
      r.subtotal,
      r.discount,
      r.netPayable,
      r.paidAmount,
      r.dueAmount,
      r.status,
    ]
      .map(csvSafeCell)
      .join(',')
  );
  return `\uFEFF${[header, ...lines].join('\n')}`;
}
