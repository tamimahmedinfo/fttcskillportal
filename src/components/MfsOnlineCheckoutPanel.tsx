import { useEffect, useState } from 'react';
import { sanitizePhoneInput } from '../utils/bengaliText';
import QRCode from 'qrcode';
import {
  MFS_PROVIDER_META,
  buildMfsUssdInstruction,
  normalizeTrxId,
  validateTrxIdFormat,
  type MfsProvider,
} from '../data/mfsPayment';
import type {
  MfsPaymentIntentRecord,
  MoneyReceiptRecord,
  PaymentRecord,
  SmsNotificationRecord,
} from '../types';

interface GatewayProviderStatus {
  id: MfsProvider;
  liveApiConfigured: boolean;
  merchantNumber: string;
  accountType: 'Merchant' | 'Personal';
  verificationMode: 'live_api' | 'merchant_statement';
}

interface MfsOnlineCheckoutPanelProps {
  provider: MfsProvider;
  refNo: string;
  mobile: string;
  courseName?: string;
  fallbackAmount: number;
  onChangeProvider: () => void;
  onVerified: (result: {
    payment: PaymentRecord;
    receipt: MoneyReceiptRecord | null;
    sms: SmsNotificationRecord | null;
  }) => void;
  onPendingRecorded?: (payment: PaymentRecord, message: string) => void;
}

export function MfsOnlineCheckoutPanel({
  provider,
  refNo,
  mobile,
  courseName,
  fallbackAmount,
  onChangeProvider,
  onVerified,
  onPendingRecorded,
}: MfsOnlineCheckoutPanelProps) {
  const meta = MFS_PROVIDER_META[provider];

  const [providerStatus, setProviderStatus] = useState<GatewayProviderStatus | null>(null);
  const [intent, setIntent] = useState<MfsPaymentIntentRecord | null>(null);
  const [merchantNumber, setMerchantNumber] = useState('');
  const [accountType, setAccountType] = useState<'Merchant' | 'Personal'>('Merchant');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<'num' | 'ref' | 'amt' | null>(null);

  const [senderMobile, setSenderMobile] = useState(mobile);
  const [trxId, setTrxId] = useState('');
  const [busyInit, setBusyInit] = useState(false);
  const [busyVerify, setBusyVerify] = useState(false);
  const [busyPoll, setBusyPoll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingState, setPendingState] = useState<{
    payment: PaymentRecord;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/gateway-config')
      .then((r) => r.json())
      .then((json: { status?: string; providers?: GatewayProviderStatus[] }) => {
        if (!active || json.status !== 'success' || !Array.isArray(json.providers)) return;
        const found = json.providers.find((p) => p.id === provider) || null;
        if (found) {
          setProviderStatus(found);
          setMerchantNumber(found.merchantNumber || '');
          setAccountType(found.accountType || 'Merchant');
        }
      })
      .catch(() => {
        // Ignore network fetch error on passive config hint
      });
    return () => {
      active = false;
    };
  }, [provider]);

  useEffect(() => {
    if (!intent) {
      setQrDataUrl('');
      return;
    }
    const payload = [
      `TTC-FENCHUGANJ-FEE`,
      `PROV:${provider}`,
      `NUM:${merchantNumber || 'OFFICE'}`,
      `AMT:${intent.amount}`,
      `REF:${refNo}`,
      `INTENT:${intent.intentRef}`,
    ].join('|');
    QRCode.toDataURL(payload, { width: 140, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [intent, merchantNumber, provider, refNo]);

  async function copyValue(key: 'num' | 'ref' | 'amt', val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleInitiate() {
    setErrorMsg(null);
    setBusyInit(true);
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refNo,
          mobile,
          provider,
          purpose: 'ভর্তি ও নিবন্ধন ফি',
        }),
      });
      const json = (await res.json()) as {
        status: string;
        alreadyPaid?: boolean;
        payment?: PaymentRecord;
        receipt?: MoneyReceiptRecord | null;
        intent?: MfsPaymentIntentRecord;
        merchantNumber?: string;
        accountType?: 'Merchant' | 'Personal';
        message?: string;
      };
      if (!res.ok || json.status !== 'success') {
        setErrorMsg(json.message || 'পেমেন্ট শুরু করা যায়নি।');
        return;
      }
      if (json.alreadyPaid && json.payment) {
        onVerified({
          payment: json.payment,
          receipt: json.receipt || null,
          sms: null,
        });
        return;
      }
      if (json.intent) {
        setIntent(json.intent);
        if (json.merchantNumber !== undefined) setMerchantNumber(json.merchantNumber);
        if (json.accountType) setAccountType(json.accountType);
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setBusyInit(false);
    }
  }

  async function handleVerify() {
    setErrorMsg(null);
    const check = validateTrxIdFormat(provider, trxId);
    if (!check.valid) {
      setErrorMsg(check.message || 'সঠিক ট্রানজেকশন আইডি লিখুন।');
      return;
    }
    const cleanSender = senderMobile.replace(/\D/g, '');
    if (cleanSender.length !== 11 || !cleanSender.startsWith('01')) {
      setErrorMsg('সঠিক ১১ ডিজিটের প্রেরক মোবাইল নম্বর (01XXXXXXXXX) দিন।');
      return;
    }

    setBusyVerify(true);
    try {
      const res = await fetch('/api/payments/verify-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intent?.id,
          refNo,
          mobile,
          provider,
          trxId: check.normalized,
          senderMobile: cleanSender,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        verified?: boolean;
        payment?: PaymentRecord;
        receipt?: MoneyReceiptRecord | null;
        sms?: SmsNotificationRecord | null;
        message?: string;
      };
      if (!res.ok || json.status !== 'success') {
        setErrorMsg(json.message || 'ট্রানজেকশন যাচাই করা যায়নি।');
        return;
      }
      if (json.verified && json.payment) {
        setPendingState(null);
        onVerified({
          payment: json.payment,
          receipt: json.receipt || null,
          sms: json.sms || null,
        });
      } else if (json.payment) {
        const msg =
          json.message ||
          'আপনার TrxID সংরক্ষিত হয়েছে; মার্চেন্ট SMS/স্টেটমেন্ট মিললেই স্বয়ংক্রিয়ভাবে রিসিট ইস্যু হবে।';
        setPendingState({ payment: json.payment, message: msg });
        onPendingRecorded?.(json.payment, msg);
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setBusyVerify(false);
    }
  }

  async function handlePollStatus() {
    if (!intent) return;
    setErrorMsg(null);
    setBusyPoll(true);
    try {
      const q = new URLSearchParams({ ref: refNo, mobile });
      const res = await fetch(`/api/payments/status/${encodeURIComponent(intent.id)}?${q.toString()}`);
      const json = (await res.json()) as {
        status: string;
        intent?: MfsPaymentIntentRecord;
        payment?: PaymentRecord | null;
        receipt?: MoneyReceiptRecord | null;
      };
      if (res.ok && json.status === 'success' && json.intent) {
        setIntent(json.intent);
        if (json.intent.status === 'verified' && json.payment) {
          setPendingState(null);
          onVerified({
            payment: json.payment,
            receipt: json.receipt || null,
            sms: null,
          });
        } else {
          setErrorMsg('এখনো স্বয়ংক্রিয় যাচাই সম্পন্ন হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
        }
      }
    } catch {
      setErrorMsg('স্ট্যাটাস চেক করা যায়নি।');
    } finally {
      setBusyPoll(false);
    }
  }

  const displayAmount = intent ? intent.amount : fallbackAmount;

  return (
    <div className="space-y-3">
      {/* Selected Provider Banner */}
      <div
        className="flex items-center justify-between p-3 rounded-lg border"
        style={{ backgroundColor: meta.accentBg, borderColor: `${meta.brandColor}40` }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={{ backgroundColor: meta.brandColor }}
            className="w-9 h-9 rounded-lg text-white text-xs font-black flex items-center justify-center shrink-0"
          >
            {meta.shortCode}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#1e293b] leading-tight">
              {meta.labelEn} ({meta.labelBn})
            </p>
            <p className="text-[11px] font-semibold text-[#475569]">
              {providerStatus?.liveApiConfigured
                ? 'লাইভ গেটওয়ে API সংযুক্ত'
                : 'স্বয়ংক্রিয় TrxID ও রিসিট যাচাই'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onChangeProvider}
          className="text-xs font-bold text-[#3b71ca] bg-transparent border-0 cursor-pointer hover:underline whitespace-nowrap"
        >
          পরিবর্তন
        </button>
      </div>

      {/* Step 1: Initiate Server-Locked Intent */}
      {!intent && !pendingState && (
        <div className="space-y-3 border border-[#e2e8f0] rounded-lg p-3.5 bg-[#f8fafc] text-xs">
          <div className="flex items-center justify-between tabular-nums">
            <span className="text-[#475569] font-semibold">নির্ধারিত ফি (সার্ভার যাচাইকৃত):</span>
            <strong className="text-sm text-[#0c3b2e]">৳{fallbackAmount} BDT</strong>
          </div>
          {courseName && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#475569]">কোর্স / খাত:</span>
              <strong className="text-right text-[#1e293b]">{courseName}</strong>
            </div>
          )}
          <p className="text-[11px] text-[#475569] leading-relaxed">
            পেমেন্ট শুরু করলে একটি ইউনিক পেমেন্ট রেফারেন্স (PAY-...) তৈরি হবে। এরপর {meta.labelBn} দিয়ে ফি পরিশোধ করে TrxID যাচাই করলেই সাথে সাথে QR-যুক্ত মানি রিসিট পাবেন।
          </p>
          <button
            type="button"
            disabled={busyInit}
            onClick={() => void handleInitiate()}
            style={{ backgroundColor: meta.brandColor }}
            className="w-full py-2.5 px-4 rounded-lg text-white text-xs font-extrabold border-0 cursor-pointer hover:opacity-95 disabled:opacity-60"
          >
            {busyInit ? 'পেমেন্ট শুরু হচ্ছে...' : `${meta.labelBn} দিয়ে ৳${fallbackAmount} পেমেন্ট শুরু করুন`}
          </button>
        </div>
      )}

      {/* Step 2: Merchant Instructions + QR + Automated TrxID Verification */}
      {intent && !pendingState && (
        <div className="space-y-3">
          <div className="border border-[#e2e8f0] rounded-lg p-3 bg-[#f8fafc] space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-1.5 tabular-nums">
              <span className="font-bold text-[#475569]">পেমেন্ট আইডি</span>
              <strong className="text-[#0c3b2e]">{intent.intentRef}</strong>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-1.5 bg-white border border-[#cbd5e1] rounded-md px-2.5 py-1.5">
                  <div className="min-w-0">
                    <span className="block text-[10px] text-[#64748b]">
                      {meta.labelBn} {accountType === 'Merchant' ? 'মার্চেন্ট' : 'পার্সোনাল'} নম্বর
                    </span>
                    <strong className="text-sm tabular-nums text-[#0f172a]">
                      {merchantNumber || 'অফিস থেকে সংগ্রহ করুন'}
                    </strong>
                  </div>
                  {merchantNumber && (
                    <button
                      type="button"
                      onClick={() => void copyValue('num', merchantNumber)}
                      className="px-2 py-1 rounded bg-[#f1f5f9] text-[10px] font-bold text-[#334155] border-0 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'num' ? 'কপি হয়েছে' : 'কপি'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyValue('amt', String(displayAmount))}
                    className="flex items-center justify-between bg-white border border-[#cbd5e1] rounded-md px-2 py-1 text-left cursor-pointer"
                  >
                    <span>
                      <span className="block text-[10px] text-[#64748b]">পরিমাণ</span>
                      <strong className="text-xs tabular-nums text-[#0c3b2e]">৳{displayAmount}</strong>
                    </span>
                    <span className="text-[10px] font-bold text-[#3b71ca]">
                      {copiedKey === 'amt' ? '✓' : 'কপি'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyValue('ref', refNo)}
                    className="flex items-center justify-between bg-white border border-[#cbd5e1] rounded-md px-2 py-1 text-left cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block text-[10px] text-[#64748b]">রেফারেন্স</span>
                      <strong className="text-xs tabular-nums text-[#0f172a] block truncate">{refNo}</strong>
                    </span>
                    <span className="text-[10px] font-bold text-[#3b71ca] shrink-0">
                      {copiedKey === 'ref' ? '✓' : 'কপি'}
                    </span>
                  </button>
                </div>
              </div>

              {qrDataUrl && (
                <div className="shrink-0 text-center bg-white border border-[#cbd5e1] rounded-md p-1">
                  <img src={qrDataUrl} alt="Payment Info QR" className="w-[74px] h-[74px]" />
                  <span className="block text-[9px] font-bold text-[#64748b]">তথ্য QR</span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#334155] leading-relaxed bg-white rounded-md p-2 border border-[#e2e8f0]">
              <i className="bi bi-info-circle-fill mr-1" style={{ color: meta.brandColor }} aria-hidden="true"></i>
              {buildMfsUssdInstruction(provider, merchantNumber, displayAmount, refNo)}
            </p>
          </div>

          {/* TrxID Automated Verification Inputs */}
          <div className="space-y-2.5">
            <div>
              <label className="form-label text-xs" htmlFor="mfsSenderMobile">
                যে {meta.labelBn} নম্বর থেকে টাকা পাঠিয়েছেন <span className="req">*</span>
              </label>
              <input
                id="mfsSenderMobile"
                type="tel"
                maxLength={16}
                inputMode="tel"
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-[#cbd5e1] text-sm font-bold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                value={senderMobile}
                onChange={(e) => setSenderMobile(sanitizePhoneInput(e.target.value))}
              />
            </div>

            <div>
              <label className="form-label text-xs" htmlFor="mfsTrxInput">
                ট্রানজেকশন আইডি (TrxID / TxnID) <span className="req">*</span>
              </label>
              <input
                id="mfsTrxInput"
                type="text"
                autoComplete="off"
                placeholder={meta.trxPlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-[#cbd5e1] text-sm font-extrabold uppercase tabular-nums tracking-wide text-[#0f172a] focus:outline-none focus:border-[#3b71ca]"
                value={trxId}
                onChange={(e) => setTrxId(normalizeTrxId(e.target.value))}
              />
              <p className="text-[10.5px] text-[#64748b] mt-1">{meta.trxHintBn}</p>
            </div>

            <button
              type="button"
              disabled={busyVerify}
              onClick={() => void handleVerify()}
              style={{ backgroundColor: meta.brandColor }}
              className="w-full py-2.5 px-4 rounded-lg text-white text-xs font-extrabold border-0 cursor-pointer hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-1.5"
            >
              <i className="bi bi-patch-check-fill" aria-hidden="true"></i>
              <span>{busyVerify ? 'যাচাই হচ্ছে...' : 'ট্রানজেকশন যাচাই ও রিসিট নিন'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Pending Automated Verification State */}
      {pendingState && (
        <div className="space-y-3 border border-amber-300 bg-amber-50 rounded-lg p-3.5 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <i className="bi bi-hourglass-split text-amber-600 text-base shrink-0 mt-0.5" aria-hidden="true"></i>
            <div className="space-y-1">
              <p className="font-extrabold">স্বয়ংক্রিয় যাচাইয়ের অপেক্ষায় (অপেক্ষমাণ)</p>
              <p className="text-[11px] leading-relaxed">{pendingState.message}</p>
            </div>
          </div>
          <div className="bg-white rounded-md border border-amber-200 p-2.5 space-y-1 tabular-nums text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#64748b]">মাধ্যম ও TrxID</span>
              <strong>{pendingState.payment.method} · {pendingState.payment.trxId}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748b]">পরিমাণ</span>
              <strong>৳{pendingState.payment.amount} BDT</strong>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyPoll}
              onClick={() => void handlePollStatus()}
              className="flex-1 py-2 px-3 rounded-lg bg-amber-700 text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
            >
              {busyPoll ? 'চেক হচ্ছে...' : 'স্ট্যাটাস পুনরায় যাচাই করুন'}
            </button>
            <button
              type="button"
              onClick={() => setPendingState(null)}
              className="py-2 px-3 rounded-lg border border-amber-300 bg-white text-amber-900 text-xs font-bold cursor-pointer"
            >
              TrxID সংশোধন
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="status-banner st-danger mb-0 text-xs">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
