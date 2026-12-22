import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApplicationRecord, MoneyReceiptRecord, PaymentRecord } from '../types.ts';
import {
  SHEET_COLGROUPS,
  buildUnifiedReceiptEntries,
  chunkItemsForTwoUp,
  filterApplicationsForBulk,
  filterReceiptsForBulk,
  getColgroupTotalPct,
  sanitizeBulkPdfFilename,
} from './bulkDocuments.ts';

function makeApp(overrides: Partial<ApplicationRecord> = {}): ApplicationRecord {
  return {
    ref: 'TTC-1001',
    courseId: 'c-web',
    courseName: 'ওয়েব ডিজাইন',
    batchId: 'b-2027-1',
    batch: 'জানুয়ারি–মার্চ ২০২৭',
    shift: 'সকাল',
    level: 'Short Course',
    cycleNo: '1',
    nameBn: 'রাশেদ করিম',
    nameEn: 'RASHED KARIM',
    fnameBn: 'করিম উদ্দিন',
    fnameEn: 'KARIM UDDIN',
    mnameBn: 'আমেনা বেগম',
    mnameEn: 'AMENA BEGUM',
    dob: '2001-01-01',
    nid: '1234567890',
    edu: 'HSC',
    inst: 'Fenchuganj College',
    mobile: '01711111111',
    gMobile: '01722222222',
    email: 'rashed@example.com',
    nationality: 'বাংলাদেশি',
    religion: 'ইসলাম',
    profession: 'শিক্ষার্থী',
    maritalStatus: 'অবিবাহিত',
    hasPassport: 'না',
    passportNo: '',
    prevTraining: '',
    brtaLicense: '',
    fProf: 'ব্যবসায়ী',
    district: 'সিলেট',
    upazila: 'ফেঞ্চুগঞ্জ',
    area: 'ফেঞ্চুগঞ্জ সদর',
    timestamp: '2026-12-01',
    appStatus: 'নির্বাচিত',
    photoData: '',
    ...overrides,
  };
}

test('every A4 sheet colgroup sums to exactly 100%', () => {
  for (const [name, cols] of Object.entries(SHEET_COLGROUPS)) {
    const total = getColgroupTotalPct(cols);
    assert.equal(total, 100, `Sheet "${name}" colgroup summed to ${total}% instead of 100%`);
    for (const c of cols) {
      assert.ok(c.widthPct > 0, `Column "${c.key}" in "${name}" must have positive width`);
    }
  }
});

test('filterApplicationsForBulk filters strictly by course, batch, status, and search', () => {
  const apps = [
    makeApp({ ref: 'TTC-1', courseId: 'c-web', batchId: 'b-1', appStatus: 'নির্বাচিত', nameBn: 'করিম' }),
    makeApp({ ref: 'TTC-2', courseId: 'c-web', batchId: 'b-2', appStatus: 'অপেক্ষমাণ', nameBn: 'রহিম' }),
    makeApp({
      ref: 'TTC-3',
      courseId: 'c-elec',
      courseName: 'ইলেকট্রিক্যাল',
      batchId: 'b-3',
      batch: 'এপ্রিল–জুন ২০২৭',
      appStatus: 'নির্বাচিত',
      nameBn: 'সাকিব',
    }),
  ];

  const byCourse = filterApplicationsForBulk(apps, { courseId: 'c-web', courseName: 'ওয়েব ডিজাইন' });
  assert.deepEqual(byCourse.map((a) => a.ref), ['TTC-1', 'TTC-2']);

  const byBatch = filterApplicationsForBulk(apps, { batchId: 'b-1', batchTitle: 'জানুয়ারি–মার্চ ২০২৭' });
  assert.deepEqual(byBatch.map((a) => a.ref), ['TTC-1']);

  const byStatus = filterApplicationsForBulk(apps, { status: 'অপেক্ষমাণ' });
  assert.deepEqual(byStatus.map((a) => a.ref), ['TTC-2']);

  const bySearch = filterApplicationsForBulk(apps, { search: 'সাকিব' });
  assert.deepEqual(bySearch.map((a) => a.ref), ['TTC-3']);
});

test('buildUnifiedReceiptEntries deduplicates custom receipt and payment by trxId and attaches app batch/course', () => {
  const apps = [makeApp({ ref: 'TTC-99', courseId: 'c-web', batchId: 'b-2027-1', batch: 'ব্যাচ-০১' })];
  const payments: PaymentRecord[] = [
    {
      id: 'p1',
      trxId: 'TXN-DUP',
      applicantRef: 'TTC-99',
      applicantNameBn: 'রাশেদ করিম',
      courseName: 'ওয়েব ডিজাইন',
      mobile: '01711111111',
      method: 'bKash',
      amount: 500,
      purpose: 'ভর্তি ফি',
      status: 'পরিশোধিত',
      paidAt: '2026-12-10 10:00',
      smsSent: false,
    },
    {
      id: 'p2',
      trxId: 'TXN-ONLY',
      applicantRef: 'TTC-99',
      applicantNameBn: 'রাশেদ করিম',
      courseName: 'ওয়েব ডিজাইন',
      mobile: '01711111111',
      method: 'Nagad',
      amount: 1000,
      purpose: 'কোর্স ফি',
      status: 'পরিশোধিত',
      paidAt: '2026-12-11',
      smsSent: false,
    },
  ];
  const customReceipts: MoneyReceiptRecord[] = [
    {
      id: 'mr1',
      receiptNo: 'MR-2026-0001',
      issuedDate: '2026-12-10',
      payerNameBn: 'রাশেদ করিম',
      payerRef: 'TTC-99',
      courseName: 'ওয়েব ডিজাইন',
      batchTitle: 'ব্যাচ-০১',
      mobile: '01711111111',
      method: 'bKash',
      trxRef: 'TXN-DUP',
      status: 'পরিশোধিত',
      items: [{ id: 'i1', title: 'ভর্তি ফি', qty: 1, unitPrice: 500, lineTotal: 500 }],
      subtotal: 500,
      discount: 0,
      netPayable: 500,
      paidAmount: 500,
      dueAmount: 0,
      remarks: '',
      issuedBy: 'অ্যাডমিন',
      verifyCode: 'VRF-1001',
      createdAt: '2026-12-10',
    },
  ];

  const unified = buildUnifiedReceiptEntries(payments, customReceipts, apps);
  assert.equal(unified.length, 2);
  assert.equal(unified[0].receiptNo, 'MR-2026-0001');
  assert.equal(unified[1].receiptNo, 'TXN-ONLY');
  assert.equal(unified[1].batchId, 'b-2027-1');

  const filtered = filterReceiptsForBulk(unified, { courseId: 'c-web', batchId: 'b-2027-1', status: 'পরিশোধিত' });
  assert.equal(filtered.length, 2);
});

test('chunkItemsForTwoUp pairs odd and even lists cleanly', () => {
  assert.deepEqual(chunkItemsForTwoUp(['A', 'B', 'C']), [
    ['A', 'B'],
    ['C', null],
  ]);
  assert.deepEqual(chunkItemsForTwoUp(['A', 'B']), [['A', 'B']]);
  assert.deepEqual(chunkItemsForTwoUp([]), []);
});

test('sanitizeBulkPdfFilename keeps clean Bengali/ASCII characters', () => {
  const fname = sanitizeBulkPdfFilename('AdmitCards', 'ওয়েব ডিজাইন / IT', 'ব্যাচ-০১');
  assert.ok(fname.endsWith('.pdf'));
  assert.ok(!fname.includes('/'));
  assert.ok(!fname.includes(' '));
});
