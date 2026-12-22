import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import type {
  MoneyReceiptLineItem,
  MoneyReceiptRecord,
  PaymentRecord,
  ReceiptDesignConfig,
  ReceiptTemplateStyle,
  SiteSettings,
} from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import {
  RECEIPT_DESIGN_UPDATED_EVENT,
  RECEIPT_TEMPLATE_LIST,
  loadReceiptDesign,
} from '../utils/receiptDesign';
import { ReceiptSlipCanvas } from './receipt/ReceiptSlipCanvas';

interface MoneyReceiptModalProps {
  payment?: PaymentRecord;
  customReceipt?: MoneyReceiptRecord;
  settings: SiteSettings;
  onClose: () => void;
}

const TEMPLATE_OPTIONS: Array<{ id: ReceiptTemplateStyle; label: string; icon: string }> =
  RECEIPT_TEMPLATE_LIST.map((t) => ({ id: t.id, label: t.label, icon: t.icon }));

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
  const [design, setDesign] = useState<ReceiptDesignConfig>(() => loadReceiptDesign(settings));
  const [template, setTemplate] = useState<ReceiptTemplateStyle>(() => loadReceiptDesign(settings).defaultTemplate);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const next = loadReceiptDesign(settings);
    setDesign(next);
    setTemplate(next.defaultTemplate);
  }, [settings.receiptDesign]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<ReceiptDesignConfig>).detail;
      if (detail) {
        setDesign(detail);
        setTemplate(detail.defaultTemplate);
      }
    };
    window.addEventListener(RECEIPT_DESIGN_UPDATED_EVENT, handler);
    return () => window.removeEventListener(RECEIPT_DESIGN_UPDATED_EVENT, handler);
  }, []);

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
    if (!view || !design.showQrCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const verifyUrl = `${window.location.origin}/support?tab=verify&receipt=${encodeURIComponent(view.receiptNo)}`;
    QRCode.toDataURL(verifyUrl, {
      width: 120,
      margin: 1,
      color: { dark: design.primaryColor || '#0c3b2e', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [view, design.showQrCode, design.primaryColor]);

  if (!view) return null;

  const extraRemarks = [
    view.remarks,
    view.refundAmount > 0 ? `রিফান্ড: ৳${view.refundAmount}${view.refundReason ? ` (${view.refundReason})` : ''}` : '',
    view.voidReason ? `বাতিলের কারণ: ${view.voidReason}` : '',
  ]
    .filter(Boolean)
    .join(' · ');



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

  function renderSlip(copyLabel?: string, compact = false, forceTemplate?: ReceiptTemplateStyle) {
    if (!view) return null;
    const derivedTitle = (() => {
      if (customReceipt && view.items.length === 1 && view.items[0]?.title) {
        const raw = view.items[0].title.trim();
        return raw.endsWith('রশিদ') ? raw : `${raw} রশিদ`;
      }
      if (customReceipt && view.items.length > 1) {
        return 'সমন্বিত ফি ও মানি রশিদ';
      }
      return view.courseName || 'মানি রিসিট';
    })();
    return (
      <ReceiptSlipCanvas
        settings={settings}
        design={design}
        forceTemplate={forceTemplate}
        receiptTitleBn={derivedTitle}
        receiptTitleEn="MONEY RECEIPT"
        receiptNo={view.receiptNo}
        copyLabel={copyLabel}
        issuedDate={view.issuedDate}
        payerName={view.payerNameBn}
        payerRef={view.payerRef}
        mobile={view.mobile}
        courseName={view.courseName}
        batchTitle={view.batchTitle}
        method={view.method}
        trxRef={view.trxRef}
        items={view.items}
        discount={view.discount}
        paidAmount={view.paidAmount}
        remarks={extraRemarks}
        qrDataUrl={qrDataUrl}
        issuedBy={view.issuedBy}
        compact={compact}
      />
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
              {renderSlip('অফিস কপি / OFFICE COPY', true, design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate)}
              <div className="flex items-center gap-2 my-1">
                <div className="flex-1 border-t-2 border-dashed border-[#94a3b8]"></div>
                <span className="text-[10px] text-[#64748b] font-bold whitespace-nowrap px-1">
                  ✂ এখান থেকে কাটুন
                </span>
                <div className="flex-1 border-t-2 border-dashed border-[#94a3b8]"></div>
              </div>
              {renderSlip('শিক্ষার্থী কপি / STUDENT COPY', true, design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate)}
            </div>
          ) : (
            renderSlip(undefined, false, template)
          )}
        </div>
      </div>
    </div>
  );
}
