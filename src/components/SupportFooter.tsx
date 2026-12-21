import { RevealSection } from './MotionPrimitives';
import { useSiteSettings } from '../hooks/useSiteSettings';

interface SupportFooterProps {
  onNavigate?: (path: string) => void;
}

export function SupportFooter({ onNavigate }: SupportFooterProps) {
  const settings = useSiteSettings();
  const cleanTel = (settings.supportPhone || '01886210305').replace(/[^0-9+]/g, '');

  function go(e: React.MouseEvent, path: string) {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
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
            <p className="mt-0.5">
              {settings.addressBn} · অফিস সময়: {settings.officeHours}
              {settings.supportEmail?.trim() ? (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href={`mailto:${settings.supportEmail.trim()}`}
                    className="text-[var(--green-900)] hover:underline font-semibold"
                  >
                    {settings.supportEmail.trim()}
                  </a>
                </>
              ) : null}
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
          </div>
        </div>
      </footer>
    </RevealSection>
  );
}
