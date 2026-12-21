import { useState } from 'react';
import type { SmsNotificationRecord } from '../types';

interface SimulatedSmsCardProps {
  sms: SmsNotificationRecord;
  compact?: boolean;
  onInspect?: (sms: SmsNotificationRecord) => void;
}

export function SimulatedSmsCard({ sms, compact = false, onInspect }: SimulatedSmsCardProps) {
  const isFailed = sms.status === 'Failed (Simulated)';

  return (
    <div className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-xl p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-[var(--green-900)]">
          <i className="bi bi-chat-left-text-fill text-[var(--green-700)]" aria-hidden="true"></i>
          <span>{sms.senderId}</span>
          <span aria-hidden="true">·</span>
          <span>{sms.eventLabelBn}</span>
        </div>
        <span
          className={`text-[11px] font-extrabold tabular-nums ${
            isFailed ? 'text-[var(--bad)]' : 'text-[var(--ok)]'
          }`}
        >
          {isFailed ? 'ব্যর্থ (সিমুলেশন)' : 'ডেলিভার্ড ✓✓'}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-[var(--ink)] bg-white border border-[var(--line)] rounded-lg px-3 py-2.5">
        {sms.message}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)] tabular-nums">
        <span>
          প্রাপক: <strong className="text-[var(--ink)]">{sms.mobile}</strong> · {sms.sentAt}
          {!compact && ` · ${sms.charCount} অক্ষর (${sms.segments} পার্ট)`}
        </span>
        {onInspect && (
          <button
            type="button"
            onClick={() => onInspect(sms)}
            className="text-[11px] font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer p-0 whitespace-nowrap"
          >
            মোবাইল স্ক্রিনে দেখুন →
          </button>
        )}
      </div>
    </div>
  );
}

interface SimulatedSmsModalProps {
  sms: SmsNotificationRecord;
  onClose: () => void;
}

export function SimulatedSmsModal({ sms, onClose }: SimulatedSmsModalProps) {
  const [copied, setCopied] = useState(false);
  const isFailed = sms.status === 'Failed (Simulated)';

  function handleCopy() {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(sms.message).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[var(--line)] rounded-2xl max-w-md w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--line)] bg-[#f8faf8]">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              মোবাইল SMS ইনবক্স প্রিভিউ (সিমুলেশন)
            </h3>
            <p className="text-[11px] text-[var(--muted)] tabular-nums">
              {sms.smsId} · {sms.gatewayName}
            </p>
          </div>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white flex items-center justify-center cursor-pointer"
          >
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>

        <div className="p-5 bg-[#eef1ec] flex justify-center">
          {/* Clean mobile handset frame */}
          <div className="w-full max-w-[320px] rounded-[28px] border-4 border-[#18221c] bg-white overflow-hidden">
            <div className="bg-[#18221c] text-white px-4 py-2.5 flex items-center justify-between text-[11px] tabular-nums">
              <span className="font-bold">GP / Robi 4G</span>
              <span className="font-semibold text-[#cfe3da]">{sms.mobile}</span>
            </div>

            <div className="px-4 py-3 border-b border-[var(--line)] bg-[#f8faf8] flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[var(--green-900)] text-white flex items-center justify-center text-xs font-extrabold shrink-0">
                TTC
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[var(--ink)] truncate">{sms.senderId}</p>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  {sms.eventLabelBn} · {sms.autoTriggered ? 'স্বয়ংক্রিয় সতর্কবার্তা' : 'ম্যানুয়াল বার্তা'}
                </p>
              </div>
            </div>

            <div className="p-4 space-y-3 bg-[#f6f8f6] min-h-[180px]">
              <p className="text-center text-[10px] font-semibold text-[var(--muted)] tabular-nums">
                {sms.sentAt}
              </p>

              <div className="bg-white border border-[var(--line)] rounded-2xl rounded-tl-sm p-3.5 text-xs leading-relaxed text-[var(--ink)]">
                {sms.message}
              </div>

              <div className="flex items-center justify-between text-[11px] px-1 tabular-nums">
                <span className="text-[var(--muted)]">
                  {sms.charCount} অক্ষর · {sms.segments} SMS পার্ট
                </span>
                <span className={`font-extrabold ${isFailed ? 'text-[var(--bad)]' : 'text-[var(--ok)]'}`}>
                  {isFailed ? 'ডেলিভারি ব্যর্থ ✕' : 'ডেলিভার্ড ✓✓'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--line)] bg-white flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[#fafbf9] text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap"
          >
            <i className="bi bi-clipboard mr-1" aria-hidden="true"></i>
            {copied ? 'কপি হয়েছে' : 'বার্তা কপি করুন'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
          >
            ঠিক আছে
          </button>
        </div>
      </div>
    </div>
  );
}
