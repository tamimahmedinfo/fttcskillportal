import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { numberToBengaliWords, numberToEnglishWords } from '../data/moneyReceipt';
import type {
  MoneyReceiptLineItem,
  MoneyReceiptRecord,
  PaymentRecord,
  ReceiptTemplateStyle,
  SiteSettings,
} from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface MoneyReceiptModalProps {
  payment?: PaymentRecord;
  customReceipt?: MoneyReceiptRecord;
  settings: SiteSettings;
  onClose: () => void;
}

const TEMPLATE_OPTIONS: Array<{ id: ReceiptTemplateStyle; label: string; icon: string }> = [
  { id: 'classic', label: 'অফিশিয়াল একক', icon: 'bi-file-earmark-text' },
  { id: 'dual_copy', label: 'দ্বৈত কপি (অফিস+শিক্ষার্থী)', icon: 'bi-files' },
  { id: 'thermal', label: 'থার্মাল POS', icon: 'bi-receipt' },
  { id: 'minimal', label: 'মিনিমাল কালো-সাদা', icon: 'bi-printer' },
];

interface NormalizedReceiptView {
  receiptNo: string;
  issuedDate: string;
  payerNameBn: string;
  payerRef: string;
  courseName: string;
  batchTitle: string;
  mobile: string;
  method: string;
  trxRef: string;
  status: 'পরিশোধিত' | 'আংশিক' | 'বকেয়া' | 'বাতিল' | string;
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

export function MoneyReceiptModal({
  payment,
  customReceipt,
  settings,
  onClose,
}: MoneyReceiptModalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [template, setTemplate] = useState<ReceiptTemplateStyle>('classic');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const view = useMemo<NormalizedReceiptView | null>(() => {
    if (customReceipt) {
      return {
        receiptNo: customReceipt.receiptNo,
        issuedDate: customReceipt.issuedDate,
        payerNameBn: customReceipt.payerNameBn,
        payerRef: customReceipt.payerRef || '—',
        courseName: customReceipt.courseName || 'প্রশিক্ষণ ফি / অন্যান্য',
        batchTitle: customReceipt.batchTitle || '',
        mobile: customReceipt.mobile || '—',
        method: customReceipt.method,
        trxRef: customReceipt.trxRef || '',
        status: customReceipt.status,
        items: customReceipt.items,
        subtotal: customReceipt.subtotal,
        discount: customReceipt.discount,
        refundAmount: 0,
        netPayable: customReceipt.netPayable,
        paidAmount: customReceipt.paidAmount,
        dueAmount: customReceipt.dueAmount,
        remarks: customReceipt.remarks,
        issuedBy: customReceipt.issuedBy || 'অফিস হিসাব শাখা',
        voidReason: customReceipt.voidReason,
      };
    }
    if (payment) {
      const amount = Number(payment.amount) || 0;
      const refund = payment.refundStatus === 'refunded' ? Number(payment.refundAmount) || 0 : 0;
      const net = Math.max(0, amount - refund);
      return {
        receiptNo: payment.trxId,
        issuedDate: /^\d{4}-\d{2}-\d{2}/.test(payment.paidAt || '')
          ? payment.paidAt.slice(0, 10)
          : String(payment.paidAt || '').trim() || new Date().toISOString().slice(0, 10),
        payerNameBn: payment.applicantNameBn,
        payerRef: payment.applicantRef || '—',
        courseName: payment.courseName || 'প্রশিক্ষণ কোর্স',
        batchTitle: '',
        mobile: payment.mobile || '—',
        method: payment.providerName || payment.method,
        trxRef: payment.trxId,
        status: payment.refundStatus === 'refunded' ? 'বাতিল' : payment.status,
        items: [
          {
            id: 'pay-1',
            title: `${payment.purpose || 'ভর্তি / প্রশিক্ষণ ফি'}${payment.installmentNo ? ` (কিস্তি #${payment.installmentNo})` : ''}`,
            qty: 1,
            unitPrice: amount,
            lineTotal: amount,
          },
        ],
        subtotal: amount,
        discount: 0,
        refundAmount: refund,
        refundReason: payment.refundReason,
        netPayable: amount,
        paidAmount: net,
        dueAmount: 0,
        remarks: '',
        issuedBy: payment.verifiedBy || 'অফিস হিসাব শাখা',
      };
    }
    return null;
  }, [payment, customReceipt]);

  useEffect(() => {
    if (!view) return;
    let cancelled = false;
    const verifyUrl = `${window.location.origin}/support?tab=verify&receipt=${encodeURIComponent(view.receiptNo)}`;
    QRCode.toDataURL(verifyUrl, { width: 120, margin: 1, color: { dark: '#0c3b2e', light: '#ffffff' } })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [view]);

  if (!view) return null;

  const isMinimal = template === 'minimal';
  const accentColor = isMinimal ? '#111827' : '#0c3b2e';
  const bnWords = numberToBengaliWords(view.paidAmount);
  const enWords = numberToEnglishWords(view.paidAmount);

  const stampText =
    view.status === 'বাতিল'
      ? 'বাতিল / VOID'
      : view.status === 'আংশিক'
        ? 'আংশিক / PARTIAL'
        : view.status === 'বকেয়া'
          ? 'বকেয়া / DUE'
          : 'পরিশোধিত / PAID';

  const stampColor =
    view.status === 'বাতিল'
      ? 'border-red-600 text-red-700 bg-red-50'
      : view.status === 'আংশিক' || view.status === 'বকেয়া'
        ? 'border-amber-600 text-amber-800 bg-amber-50'
        : isMinimal
          ? 'border-neutral-900 text-neutral-900 bg-neutral-100'
          : 'border-emerald-700 text-emerald-800 bg-emerald-50';

  async function handlePdf() {
    if (!sheetRef.current || !view) return;
    setDownloading(true);
    try {
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `Receipt_${view.receiptNo}_${template}.pdf`,
        orientation: 'portrait',
        marginMm: template === 'dual_copy' ? 6 : 8,
        fitSinglePageIfClose: true,
      });
    } catch {
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে প্রিন্ট বাটন ব্যবহার করুন।',
      });
    } finally {
      setDownloading(false);
    }
  }

  function renderReceiptBody(copyLabel?: string, compact = false) {
    if (!view) return null;
    return (
      <div
        className={`relative bg-white rounded-xl text-[#111827] overflow-hidden ${
          isMinimal ? 'border-2 border-[#111827]' : 'border-2 border-[#0c3b2e]'
        } ${compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'}`}
      >
        {copyLabel && (
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#4b5563] border-b border-dashed border-[#cbd5e1] pb-1.5">
            <span>{copyLabel}</span>
            <span className="tabular-nums">{view.receiptNo}</span>
          </div>
        )}

        <div
          className={`flex items-start justify-between gap-3 pb-3 ${
            isMinimal ? 'border-b-2 border-[#111827]' : 'border-b-2 border-[#0c3b2e]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={settings.govtSealUrl || '/images/bd-seal.svg'}
              alt="Logo"
              className={`${compact ? 'w-10 h-10' : 'w-12 h-12'} object-contain shrink-0`}
            />
            <div className="min-w-0">
              <h2
                className={`${compact ? 'text-sm' : 'text-base sm:text-lg'} font-extrabold leading-tight`}
                style={{ color: accentColor }}
              >
                {settings.instituteNameBn}
              </h2>
              <p className="text-[10.5px] font-semibold text-[#4b5563] leading-snug">
                {settings.instituteNameEn}
              </p>
              <p className="text-[10px] text-[#6b7280] leading-snug">{settings.addressBn}</p>
            </div>
          </div>

          <div className="text-right shrink-0 space-y-1">
            <span
              className="inline-block px-2.5 py-0.5 rounded text-white text-[10.5px] font-extrabold tracking-wide"
              style={{ backgroundColor: accentColor }}
            >
              MONEY RECEIPT
            </span>
            <p className="text-[10.5px] font-bold text-[#111827] tabular-nums">
              নং: {view.receiptNo}
            </p>
            <p className="text-[10px] text-[#6b7280] tabular-nums">
              তারিখ: {view.issuedDate ? new Date(view.issuedDate).toLocaleDateString('bn-BD') : '—'}
            </p>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px] rounded-lg border ${
            isMinimal ? 'bg-white border-[#9ca3af]' : 'bg-[#f8faf9] border-[#d1e2d9]'
          } ${compact ? 'p-2.5' : 'p-3.5'}`}
        >
          <div className="min-w-0">
            <span className="text-[#6b7280] block text-[10px]">প্রদানকারীর নাম</span>
            <strong className="text-[#111827] break-words">{view.payerNameBn}</strong>
          </div>
          <div className="min-w-0">
            <span className="text-[#6b7280] block text-[10px]">রোল / আইডি</span>
            <strong className="tabular-nums" style={{ color: accentColor }}>
              {view.payerRef}
            </strong>
          </div>
          <div className="min-w-0">
            <span className="text-[#6b7280] block text-[10px]">মোবাইল নম্বর</span>
            <strong className="tabular-nums">{view.mobile}</strong>
          </div>
          <div className="min-w-0 col-span-2 sm:col-span-2">
            <span className="text-[#6b7280] block text-[10px]">কোর্স / ট্রেড</span>
            <strong className="break-words">
              {view.courseName}
              {view.batchTitle ? ` (${view.batchTitle})` : ''}
            </strong>
          </div>
          <div className="min-w-0">
            <span className="text-[#6b7280] block text-[10px]">পেমেন্ট মাধ্যম</span>
            <strong>{view.method}</strong>
            {view.trxRef && view.trxRef !== view.receiptNo && (
              <span className="block text-[9.5px] text-[#6b7280] tabular-nums">Ref: {view.trxRef}</span>
            )}
          </div>
        </div>

        <table className="w-full border-collapse text-[11px] border border-[#cbd5e1]">
          <thead>
            <tr
              className={isMinimal ? 'bg-[#f3f4f6] text-[#111827]' : 'bg-[#eef4f1] text-[#0c3b2e]'}
            >
              <th className="border border-[#cbd5e1] py-1.5 px-2.5 text-left w-10">#</th>
              <th className="border border-[#cbd5e1] py-1.5 px-2.5 text-left">ফি খাত / বিবরণ</th>
              <th className="border border-[#cbd5e1] py-1.5 px-2 text-center w-14">সংখ্যা</th>
              <th className="border border-[#cbd5e1] py-1.5 px-2 text-right w-20">দর</th>
              <th className="border border-[#cbd5e1] py-1.5 px-2.5 text-right w-24">মোট (৳)</th>
            </tr>
          </thead>
          <tbody>
            {view.items.map((it, idx) => (
              <tr key={it.id || idx}>
                <td className="border border-[#cbd5e1] py-1.5 px-2.5 tabular-nums">{idx + 1}</td>
                <td className="border border-[#cbd5e1] py-1.5 px-2.5 font-semibold">{it.title}</td>
                <td className="border border-[#cbd5e1] py-1.5 px-2 text-center tabular-nums">
                  {it.qty}
                </td>
                <td className="border border-[#cbd5e1] py-1.5 px-2 text-right tabular-nums">
                  {Number(it.unitPrice).toLocaleString('en-US')}
                </td>
                <td className="border border-[#cbd5e1] py-1.5 px-2.5 text-right font-bold tabular-nums">
                  {Number(it.lineTotal).toLocaleString('en-US')}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={4} className="border border-[#cbd5e1] py-1 px-2.5 text-right text-[#4b5563]">
                উপ-মোট (Subtotal)
              </td>
              <td className="border border-[#cbd5e1] py-1 px-2.5 text-right font-semibold tabular-nums">
                ৳{view.subtotal.toLocaleString('en-US')}
              </td>
            </tr>
            {view.discount > 0 && (
              <tr>
                <td colSpan={4} className="border border-[#cbd5e1] py-1 px-2.5 text-right text-[#059669]">
                  ছাড় / মওকুফ (Discount)
                </td>
                <td className="border border-[#cbd5e1] py-1 px-2.5 text-right font-semibold text-[#059669] tabular-nums">
                  - ৳{view.discount.toLocaleString('en-US')}
                </td>
              </tr>
            )}
            {view.refundAmount > 0 && (
              <tr>
                <td colSpan={4} className="border border-[#cbd5e1] py-1 px-2.5 text-right text-[#b91c1c]">
                  রিফান্ড ({view.refundReason || 'সমন্বয়'})
                </td>
                <td className="border border-[#cbd5e1] py-1 px-2.5 text-right font-semibold text-[#b91c1c] tabular-nums">
                  - ৳{view.refundAmount.toLocaleString('en-US')}
                </td>
              </tr>
            )}
            <tr className={isMinimal ? 'bg-[#f3f4f6]' : 'bg-[#eef4f1]'}>
              <td colSpan={4} className="border border-[#cbd5e1] py-1.5 px-2.5 text-right font-extrabold">
                পরিশোধিত নিট টাকা (Paid)
              </td>
              <td
                className="border border-[#cbd5e1] py-1.5 px-2.5 text-right font-extrabold tabular-nums text-xs"
                style={{ color: accentColor }}
              >
                ৳{view.paidAmount.toLocaleString('en-US')}
              </td>
            </tr>
            {view.dueAmount > 0 && (
              <tr className="bg-amber-50">
                <td colSpan={4} className="border border-[#cbd5e1] py-1 px-2.5 text-right font-bold text-amber-800">
                  বকেয়া (Due)
                </td>
                <td className="border border-[#cbd5e1] py-1 px-2.5 text-right font-extrabold text-amber-800 tabular-nums">
                  ৳{view.dueAmount.toLocaleString('en-US')}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] bg-[#fafafa] border border-[#e5e7eb] rounded-lg px-3 py-2">
          <div className="space-y-0.5 min-w-0">
            <p className="font-bold text-[#111827]">
              কথায়: <span className="font-semibold">{bnWords}</span>
            </p>
            <p className="text-[10px] text-[#4b5563]">In Words: {enWords}</p>
            {view.remarks && (
              <p className="text-[10px] text-[#374151]">মন্তব্য: {view.remarks}</p>
            )}
            {view.voidReason && (
              <p className="text-[10px] font-bold text-red-700">বাতিলের কারণ: {view.voidReason}</p>
            )}
          </div>
          <span className={`px-2.5 py-1 rounded border-2 font-extrabold text-[10px] tracking-wider uppercase shrink-0 ${stampColor}`}>
            {stampText}
          </span>
        </div>

        <div className={`flex items-end justify-between gap-4 ${compact ? 'pt-3' : 'pt-5'} text-[10.5px] text-[#4b5563]`}>
          <div className="flex items-center gap-2.5">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Receipt Verification QR"
                className={`${compact ? 'w-12 h-12' : 'w-16 h-16'} border border-[#cbd5e1] rounded p-0.5 bg-white shrink-0`}
              />
            )}
            <div className="space-y-0.5">
              <p className="font-bold text-[#111827]">QR যাচাইযোগ্য ইলেকট্রনিক রিসিট</p>
              <p className="text-[10px]">প্রস্তুতকারক: {view.issuedBy}</p>
              <p className="text-[9.5px] text-[#6b7280]">স্ক্যান করে অনলাইনে সত্যতা যাচাই করুন</p>
            </div>
          </div>

          <div className="text-center w-36 shrink-0">
            {settings.principalSignatureUrl && (
              <img
                src={settings.principalSignatureUrl}
                alt="Signature"
                className={`${compact ? 'h-7' : 'h-9'} mx-auto object-contain mb-0.5`}
              />
            )}
            <div className="border-t border-[#374151] pt-1 font-bold text-[#111827]">
              কর্তৃপক্ষের স্বাক্ষর
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="মানি রিসিট ও ইনভয়েস"
    >
      <div className="bg-white rounded-2xl border border-[var(--line)] max-w-3xl w-full p-4 sm:p-6 space-y-4 my-auto max-h-[95vh] overflow-y-auto print:border-0 print:max-w-full print:max-h-none">
        {/* Controls Header */}
        <div className="no-print space-y-3 pb-3 border-b border-[var(--line)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[var(--green-900)]">
                মানি রিসিট জেনারেটর প্রিভিউ
              </h3>
              <p className="text-xs text-[var(--muted)] tabular-nums">
                রিসিট নং: {view.receiptNo} · {view.payerNameBn}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handlePdf()}
                className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                {downloading ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট
              </button>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={onClose}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white grid place-items-center cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTemplate(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                  template === opt.id
                    ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                    : 'bg-[#f8faf9] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                }`}
              >
                <i className={`bi ${opt.icon} mr-1`} aria-hidden="true"></i>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Printable Sheet Area */}
        <div ref={sheetRef} className="bg-white">
          {template === 'dual_copy' ? (
            <div className="space-y-3">
              {renderReceiptBody('অফিস কপি / OFFICE COPY', true)}
              <div className="flex items-center gap-2 my-1">
                <div className="flex-1 border-t-2 border-dashed border-[#94a3b8]"></div>
                <span className="text-[10px] text-[#64748b] font-bold whitespace-nowrap px-1">
                  ✂ এখান থেকে কাটুন
                </span>
                <div className="flex-1 border-t-2 border-dashed border-[#94a3b8]"></div>
              </div>
              {renderReceiptBody('শিক্ষার্থী কপি / STUDENT COPY', true)}
            </div>
          ) : template === 'thermal' ? (
            <div className="max-w-[320px] mx-auto border border-dashed border-[#111827] p-4 rounded-md bg-white text-[#111827] space-y-2.5 text-[11px]">
              <div className="text-center border-b border-dashed border-[#111827] pb-2">
                <p className="font-extrabold text-sm leading-tight">{settings.instituteNameBn}</p>
                <p className="text-[10px]">{settings.addressBn}</p>
                <p className="font-bold text-[10px] mt-1 tracking-wider">*** MONEY RECEIPT ***</p>
              </div>
              <div className="space-y-0.5 tabular-nums text-[10.5px]">
                <div className="flex justify-between">
                  <span>রিসিট নং:</span>
                  <strong>{view.receiptNo}</strong>
                </div>
                <div className="flex justify-between">
                  <span>তারিখ:</span>
                  <span>{view.issuedDate}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>নাম:</span>
                  <strong className="text-right leading-snug">{view.payerNameBn}</strong>
                </div>
                <div className="flex justify-between">
                  <span>রোল:</span>
                  <span>{view.payerRef}</span>
                </div>
                <div className="flex justify-between">
                  <span>মাধ্যম:</span>
                  <span>{view.method}</span>
                </div>
              </div>
              <div className="border-t border-b border-dashed border-[#111827] py-2 space-y-1">
                {view.items.map((it, i) => (
                  <div key={it.id || i} className="flex justify-between gap-2 text-[10.5px]">
                    <span className="truncate">
                      {it.title} ×{it.qty}
                    </span>
                    <span className="tabular-nums font-bold">
                      ৳{Number(it.lineTotal).toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5 tabular-nums text-[10.5px]">
                <div className="flex justify-between">
                  <span>উপ-মোট:</span>
                  <span>৳{view.subtotal.toLocaleString('en-US')}</span>
                </div>
                {view.discount > 0 && (
                  <div className="flex justify-between">
                    <span>ছাড়:</span>
                    <span>-৳{view.discount.toLocaleString('en-US')}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs font-extrabold border-t border-dashed border-[#111827] pt-1">
                  <span>পরিশোধিত:</span>
                  <span>৳{view.paidAmount.toLocaleString('en-US')}</span>
                </div>
                {view.dueAmount > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>বকেয়া:</span>
                    <span>৳{view.dueAmount.toLocaleString('en-US')}</span>
                  </div>
                )}
              </div>
              <p className="text-[9.5px] text-center border-t border-dashed border-[#111827] pt-1.5">
                {bnWords}
              </p>
              {qrDataUrl && (
                <div className="flex flex-col items-center pt-1">
                  <img src={qrDataUrl} alt="QR" className="w-16 h-16" />
                  <span className="text-[9px]">যাচাই করতে স্ক্যান করুন</span>
                </div>
              )}
              <p className="text-[9.5px] text-center font-semibold pt-1">
                ধন্যবাদ · {stampText}
              </p>
            </div>
          ) : (
            renderReceiptBody()
          )}
        </div>
      </div>
    </div>
  );
}
