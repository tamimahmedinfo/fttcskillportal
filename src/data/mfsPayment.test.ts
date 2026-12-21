import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generatePaymentIntentRef,
  matchPaymentWithStatement,
  normalizeTrxId,
  parseMfsSmsText,
  validateTrxIdFormat,
} from './mfsPayment.ts';

test('normalizeTrxId uppercases and strips spaces and symbols', () => {
  assert.equal(normalizeTrxId(' bk-2612 10a41 '), 'BK261210A41');
  assert.equal(normalizeTrxId('72ab!49cd#'), '72AB49CD');
});

test('validateTrxIdFormat validates provider bounds and rejects dummy repeated chars', () => {
  assert.equal(validateTrxIdFormat('bKash', 'BK261210A41').valid, true);
  assert.equal(validateTrxIdFormat('Nagad', '72AB49CD').valid, true);
  assert.equal(validateTrxIdFormat('Rocket', '481290441234').valid, true);

  assert.equal(validateTrxIdFormat('bKash', '').valid, false);
  assert.equal(validateTrxIdFormat('bKash', 'AB12').valid, false);
  assert.equal(validateTrxIdFormat('bKash', '0000000000').valid, false);
  assert.equal(validateTrxIdFormat('Nagad', 'AAAAAAAAAA').valid, false);
});

test('parseMfsSmsText parses bKash, Nagad, Rocket SMS and CSV lines', () => {
  const sample = [
    'You have received Tk 500.00 from 01712345678. Ref DBP-101. Fee Tk 0.00. Balance Tk 10,500.00. TrxID BK9X24LM88 at 20/12/2026 10:15',
    'Cash Received in Nagad. Amount: Tk 1,500.00 from 01812345678. TxnID: 72AB49CD99. Ref: ELW-103.',
    'DBBL Rocket Payment received BDT 300 from 01911223344 Transaction ID: RC9988776611 Ref: WLD-105',
    'bKash,BK261299Z11,750,01799887766,COMP-204',
  ].join('\n');

  const parsed = parseMfsSmsText(sample);
  assert.equal(parsed.length, 4);

  assert.equal(parsed[0].provider, 'bKash');
  assert.equal(parsed[0].trxId, 'BK9X24LM88');
  assert.equal(parsed[0].amount, 500);
  assert.equal(parsed[0].senderMobile, '01712345678');
  assert.equal(parsed[0].reference, 'DBP-101');

  assert.equal(parsed[1].provider, 'Nagad');
  assert.equal(parsed[1].trxId, '72AB49CD99');
  assert.equal(parsed[1].amount, 1500);
  assert.equal(parsed[1].senderMobile, '01812345678');

  assert.equal(parsed[2].provider, 'Rocket');
  assert.equal(parsed[2].trxId, 'RC9988776611');
  assert.equal(parsed[2].amount, 300);

  assert.equal(parsed[3].provider, 'bKash');
  assert.equal(parsed[3].trxId, 'BK261299Z11');
  assert.equal(parsed[3].amount, 750);
  assert.equal(parsed[3].reference, 'COMP-204');
});

test('parseMfsSmsText deduplicates duplicate provider+trxId entries', () => {
  const text = [
    'bKash,BK261299Z11,500,01799887766,DBP-101',
    'bKash,bk261299z11,500,01799887766,DBP-101',
  ].join('\n');
  assert.equal(parseMfsSmsText(text).length, 1);
});

test('matchPaymentWithStatement checks provider, trxId, and covered amount', () => {
  const entry = { provider: 'bKash' as const, trxId: 'BK261299Z11', amount: 500 };
  assert.equal(matchPaymentWithStatement({ method: 'bKash', trxId: 'bk261299z11', amount: 500 }, entry), true);
  assert.equal(matchPaymentWithStatement({ method: 'bKash', trxId: 'BK261299Z11', amount: 400 }, entry), true);
  assert.equal(matchPaymentWithStatement({ method: 'bKash', trxId: 'BK261299Z11', amount: 600 }, entry), false);
  assert.equal(matchPaymentWithStatement({ method: 'Nagad', trxId: 'BK261299Z11', amount: 500 }, entry), false);
  assert.equal(matchPaymentWithStatement({ method: 'bKash', trxId: 'OTHER1234', amount: 500 }, entry), false);
});

test('generatePaymentIntentRef increments sequential monthly IDs', () => {
  const date = new Date(2026, 11, 20); // Dec 2026
  assert.equal(generatePaymentIntentRef([], date), 'PAY-202612-0001');
  assert.equal(
    generatePaymentIntentRef(['PAY-202612-0001', 'PAY-202612-0009', 'PAY-202611-0099'], date),
    'PAY-202612-0010'
  );
});
