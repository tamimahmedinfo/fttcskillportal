import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import { RevealSection, EASE_SMOOTH } from './MotionPrimitives';
import { useSiteSettings } from '../hooks/useSiteSettings';

interface SupportFooterProps {
  onNavigate?: (path: string) => void;
}

export function SupportFooter({ onNavigate }: SupportFooterProps) {
  const settings = useSiteSettings();
  const cleanTel = (settings.supportPhone || '01886210305').replace(/[^0-9+]/g, '');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [showPortalQr, setShowPortalQr] = useState(false);
  const [portalQrUrl, setPortalQrUrl] = useState('');

  useEffect(() => {
    if (!showPortalQr) return;
    let cancelled = false;
    QRCode.toDataURL(window.location.origin, {
      width: 220,
      margin: 2,
      color: { dark: '#073b2d', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setPortalQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPortalQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [showPortalQr]);

  function go(e: React.MouseEvent, path: string) {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  }

  function handleCopyAddress() {
    const full = `${settings.instituteNameBn}, ${settings.addressBn}`;
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(full)
      .then(() => {
        setCopiedAddr(true);
        window.setTimeout(() => setCopiedAddr(false), 1800);
      })
      .catch(() => {});
  }

  return (
    <RevealSection>
      <footer className="space-y-4">
        <div className="support card-hover-lift">
          <div className="support-text">
            <div className="support-label">{settings.supportLabel}</div>
            <p className="support-name">{settings.supportName}</p>
            <p className="support-role">{settings.supportRole}</p>
          </div>
          <a
            href={`tel:${cleanTel}`}
            className="call-btn hover:scale-[1.03] active:scale-[0.98] transition-transform"
          >
            <i className="bi bi-telephone-fill" aria-hidden="true"></i> {settings.supportPhone}
          </a>
        </div>

        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--muted)]">
          <div>
            <p className="font-bold text-[var(--ink)]">{settings.instituteNameBn}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span>
                {settings.addressBn} · অফিস সময়: {settings.officeHours}
              </span>
              {settings.supportEmail?.trim() ? (
                <>
                  <span>·</span>
                  <a
                    href={`mailto:${settings.supportEmail.trim()}`}
                    className="text-[var(--green-900)] hover:underline font-semibold"
                  >
                    {settings.supportEmail.trim()}
                  </a>
                </>
              ) : null}
              <button
                type="button"
                onClick={handleCopyAddress}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--line)] bg-[#fafbf9] text-[10.5px] font-bold text-[var(--green-900)] cursor-pointer hover:bg-[var(--green-50)]"
              >
                <i
                  className={`bi ${copiedAddr ? 'bi-check2' : 'bi-copy'}`}
                  aria-hidden="true"
                ></i>
                <span>{copiedAddr ? 'কপি হয়েছে' : 'ঠিকানা কপি'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPortalQr(true)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--line)] bg-[#fafbf9] text-[10.5px] font-bold text-[var(--green-900)] cursor-pointer hover:bg-[var(--green-50)]"
              >
                <i className="bi bi-qr-code" aria-hidden="true"></i>
                <span>শেয়ার QR</span>
              </button>
            </p>
            {settings.footerCopyrightText?.trim() ? (
              <p className="mt-1 text-[11px] text-[var(--muted)]">{settings.footerCopyrightText.trim()}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-[var(--green-900)]">
            <a href="/apply" onClick={(e) => go(e, '/apply')} className="hover:underline">
              অনলাইন ভর্তি
            </a>
            <a href="/results" onClick={(e) => go(e, '/results')} className="hover:underline">
              ফলাফল বোর্ড
            </a>
            <a href="/trainees" onClick={(e) => go(e, '/trainees')} className="hover:underline">
              প্রশিক্ষণার্থী
            </a>
            <a href="/jobs" onClick={(e) => go(e, '/jobs')} className="hover:underline">
              জব পোর্টাল
            </a>
            <a href="/support" onClick={(e) => go(e, '/support')} className="hover:underline">
              সনদ যাচাই ও হেল্পডেস্ক
            </a>
            <a href="/trainer" onClick={(e) => go(e, '/trainer')} className="hover:underline">
              প্রশিক্ষক পোর্টাল
            </a>
            <a href="/admin" onClick={(e) => go(e, '/admin')} className="hover:underline">
              অ্যাডমিন প্যানেল
            </a>
            <a
              href="/developer"
              onClick={(e) => go(e, '/developer')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white transition-colors"
            >
              <i className="bi bi-code-slash" aria-hidden="true"></i>
              <span>ডেভেলপার সম্পর্কে</span>
            </a>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {showPortalQr && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 no-print"
            onClick={() => setShowPortalQr(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--line)] rounded-2xl max-w-xs w-full p-5 space-y-3 text-center shadow-2xl"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-extrabold text-[var(--ink)]">পোর্টাল QR শেয়ার</p>
                <button
                  type="button"
                  aria-label="বন্ধ করুন"
                  onClick={() => setShowPortalQr(false)}
                  className="w-7 h-7 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
                >
                  <i className="bi bi-x-lg text-xs" aria-hidden="true"></i>
                </button>
              </div>
              <p className="text-[11px] text-[var(--muted)]">{settings.instituteNameBn}</p>
              <div className="flex justify-center p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                {portalQrUrl ? (
                  <img src={portalQrUrl} alt="Portal QR Code" className="w-44 h-44 rounded-lg" />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-xs text-[var(--muted)]">
                    QR তৈরি হচ্ছে...
                  </div>
                )}
              </div>
              {portalQrUrl && (
                <a
                  href={portalQrUrl}
                  download="Fenchuganj-TTC-Portal-QR.png"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold"
                >
                  <i className="bi bi-download" aria-hidden="true"></i>
                  <span>QR ডাউনলোড করুন</span>
                </a>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </RevealSection>
  );
}
