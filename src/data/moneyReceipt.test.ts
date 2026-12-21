import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReceiptsCsv,
  computeReceiptTotals,
  generateReceiptSerial,
  numberToBengaliWords,
  numberToEnglishWords,
  sanitizeCustomReceiptInput,
} from './moneyReceipt.ts';

test('numberToBengaliWords and numberToEnglishWords format Bangladeshi Taka amounts', () => {
  assert.equal(numberToBengaliWords(0), 'শূন্য টাকা মাত্র');
  assert.equal(numberToBengaliWords(500), 'পাঁচ শত টাকা মাত্র');
  assert.equal(numberToBengaliWords(1250), 'এক হাজার দুই শত পঞ্চাশ টাকা মাত্র');
  assert.equal(numberToBengaliWords(125000), 'এক লক্ষ পঁচিশ হাজার টাকা মাত্র');

  assert.equal(numberToEnglishWords(0), 'Zero Taka Only');
  assert.equal(numberToEnglishWords(1250), 'One Thousand Two Hundred Fifty Taka Only');
  assert.equal(numberToEnglishWords(100500), 'One Lakh Five Hundred Taka Only');
});

test('computeReceiptTotals enforces accurate bounds and status', () => {
  const paid = computeReceiptTotals(
    [
      { id: '1', title: 'ভর্তি ফি', qty: 1, unitPrice: 500, lineTotal: 500 },
      { id: '2', title: 'প্রশিক্ষণ ফি', qty: 2, unitPrice: 1000, lineTotal: 2000 },
    ],
    200,
    2300
  );
  assert.equal(paid.subtotal, 2500);
  assert.equal(paid.discount, 200);
  assert.equal(paid.netPayable, 2300);
  assert.equal(paid.dueAmount, 0);
  assert.equal(paid.status, 'পরিশোধিত');

  const partial = computeReceiptTotals(
    [{ id: '1', title: 'ভর্তি ফি', qty: 1, unitPrice: 1000, lineTotal: 1000 }],
    1500,
    300
  );
  assert.equal(partial.discount, 1000);
  assert.equal(partial.netPayable, 0);
  assert.equal(partial.paidAmount, 0);

  const partialReal = computeReceiptTotals(
    [{ id: '1', title: 'ভর্তি ফি', qty: 1, unitPrice: 1000, lineTotal: 1000 }],
    0,
    400
  );
  assert.equal(partialReal.dueAmount, 600);
  assert.equal(partialReal.status, 'আংশিক');
});

test('generateReceiptSerial, sanitizeCustomReceiptInput, and CSV escaping work safely', () => {
  assert.equal(generateReceiptSerial(4, '2026-12-20T00:00:00Z'), 'MR-202612-0005');

  const invalid = sanitizeCustomReceiptInput({ payerNameBn: 'রহিম', items: [] });
  assert.equal(invalid, null);

  const valid = sanitizeCustomReceiptInput({
    payerNameBn: 'মোঃ রহিম',
    payerRef: 'dbp-101',
    mobile: '017-1234-5678',
    items: [{ title: 'ভর্তি ফি', qty: 2, unitPrice: 500 }],
    discount: 100,
    paidAmount: 600,
  });
  assert.ok(valid);
  assert.equal(valid?.payerRef, 'DBP-101');
  assert.equal(valid?.mobile, '01712345678');
  assert.equal(valid?.paidAmount, 600);

  const csv = buildReceiptsCsv([
    {
      id: '1',
      receiptNo: 'MR-202612-0001',
      issuedDate: '2026-12-20',
      payerNameBn: '=HYPERLINK("bad")',
      payerRef: 'DBP-101',
      courseName: 'Driving',
      batchTitle: 'Batch 1',
      mobile: '01711111111',
      method: 'Cash',
      trxRef: '',
      items: [],
      subtotal: 500,
      discount: 0,
      netPayable: 500,
      paidAmount: 500,
      dueAmount: 0,
      status: 'পরিশোধিত',
      remarks: '',
      issuedBy: 'admin',
      verifyCode: 'MR-202612-0001',
      createdAt: '2026-12-20T00:00:00Z',
    },
  ]);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
});
