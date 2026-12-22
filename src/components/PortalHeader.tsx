import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { useStudentSession } from '../hooks/useStudentSession';
import { sanitizeHexColor } from '../utils/themeEngine';
import { EASE_SMOOTH } from './MotionPrimitives';
import { openPortalCommandPalette } from './PortalCommandPalette';

interface PortalHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const NAV_ITEMS = [
  { label: 'হোম', path: '/', icon: 'bi-house-door-fill' },
  { label: 'ভর্তি', path: '/apply', icon: 'bi-pencil-square' },
  { label: 'প্রোফাইল', path: '/profile', icon: 'bi-person-circle' },
  { label: 'ফলাফল', path: '/results', icon: 'bi-trophy-fill' },
  { label: 'প্রশিক্ষণার্থী', path: '/trainees', icon: 'bi-people-fill' },
  { label: 'জব সেবা', path: '/jobs', icon: 'bi-briefcase-fill' },
  { label: 'সহায়তা', path: '/support', icon: 'bi-headset' },
];

export function PortalHeader({ currentPath, onNavigate }: PortalHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoBroken, setLogoBroken] = useState(false);
  const [studentUnreadMail, setStudentUnreadMail] = useState(0);
  const settings = useSiteSettings();
  const studentSession = useStudentSession();

  useEffect(() => {
    if (!studentSession.isLoggedIn || !studentSession.token) {
      setStudentUnreadMail(0);
      return;
    }
    let cancelled = false;
    const fetchUnread = () => {
      fetch('/api/mail/summary', {
        headers: { Authorization: `Bearer ${studentSession.token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json: { counts?: { unreadInbox?: number } } | null) => {
          if (!cancelled && json?.counts && typeof json.counts.unreadInbox === 'number') {
            setStudentUnreadMail(json.counts.unreadInbox);
          }
        })
        .catch(() => {});
    };
    fetchUnread();
    const timer = window.setInterval(fetchUnread, 15000);
    window.addEventListener('focus', fetchUnread);
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === 'TTC_PUSH_RECEIVED') {
        fetchUnread();
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', fetchUnread);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [studentSession.isLoggedIn, studentSession.token]);

  useEffect(() => {
    setLogoBroken(false);
  }, [settings.ttcLogoUrl]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  function handleNav(path: string) {
    setMobileOpen(false);
    onNavigate(path);
  }

  const announcementText = (settings.announcementText || '').trim();
  const showAnnouncement = Boolean(settings.announcementEnabled && announcementText);
  const announcementLink = (settings.announcementLink || '').trim();
  const isInternalAnnouncementLink =
    announcementLink.startsWith('/') && !announcementLink.startsWith('//');
  const isExternalAnnouncementLink =
    announcementLink.startsWith('https://') || announcementLink.startsWith('http://');
  const announcementBg = sanitizeHexColor(settings.announcementBgColor, '#0b4334');
  const announcementFg = sanitizeHexColor(settings.announcementTextColor, '#ffffff');

  return (
    <>
      {showAnnouncement && (
        <div
          role="region"
          aria-label="জরুরি ঘোষণা"
          className="w-full px-3 sm:px-5 py-2 text-xs sm:text-[13px] font-bold text-center border-b border-black/10"
          style={{
            backgroundColor: announcementBg,
            color: announcementFg,
            paddingTop: 'calc(0.5rem + env(safe-area-inset-top))',
          }}
        >
          <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <i className="bi bi-megaphone-fill shrink-0" aria-hidden="true"></i>
            {isInternalAnnouncementLink ? (
              <a
                href={announcementLink}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(announcementLink);
                }}
                className="underline decoration-white/50 hover:decoration-current underline-offset-2 text-inherit"
              >
                {announcementText}
              </a>
            ) : isExternalAnnouncementLink ? (
              <a
                href={announcementLink}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/50 hover:decoration-current underline-offset-2 text-inherit"
              >
                {announcementText}
              </a>
            ) : (
              <span>{announcementText}</span>
            )}
          </div>
        </div>
      )}
      <header
        className={`sticky top-0 z-50 border-b border-[var(--line)] transition-all duration-200 ${
          scrolled
            ? 'bg-white/92 backdrop-blur-md shadow-[0_8px_24px_rgba(11,67,52,0.08)]'
            : 'bg-white/96 backdrop-blur-xs'
        }`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <div className="max-w-[1200px] mx-auto px-3 sm:px-5 lg:px-7 h-15 sm:h-16 flex items-center justify-between gap-3 lg:gap-6">
        <motion.a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          whileHover={{ x: 2 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink text-[var(--green-900)] font-extrabold text-[15px] sm:text-lg tracking-tight no-underline"
        >
          <motion.img
            whileHover={{ rotate: 8, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="w-8 h-8 object-contain shrink-0"
            src={settings.govtSealUrl || '/images/bd-seal.svg'}
            alt={settings.govtHeaderLine1}
          />
          {settings.ttcLogoUrl && !logoBroken && (
            <img
              className="w-7 h-7 object-contain shrink-0 hidden sm:block"
              src={settings.ttcLogoUrl}
              alt={settings.instituteNameBn}
              onError={() => setLogoBroken(true)}
            />
          )}
          <span className="truncate">{settings.portalShortName}</span>
        </motion.a>

        {/* Full inline nav on laptop/desktop (lg+) to prevent crowding on 768px tablets */}
        <nav className="hidden lg:flex items-center gap-4 xl:gap-6 shrink-0" aria-label="প্রধান মেনু">
          {NAV_ITEMS.map((item) => {
            const active =
              item.path === '/'
                ? currentPath === '/' || currentPath === '/index.php'
                : currentPath.startsWith(item.path);
            const showLoggedDot = item.path === '/profile' && studentSession.isLoggedIn;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`relative whitespace-nowrap shrink-0 text-sm font-semibold transition-colors py-1.5 inline-flex items-center gap-1.5 ${
                  active
                    ? 'text-[var(--green-900)]'
                    : 'text-[var(--muted)] hover:text-[var(--green-900)]'
                }`}
              >
                {showLoggedDot && (
                  <i
                    className="bi bi-person-check-fill text-[#059669] text-sm shrink-0"
                    title="সক্রিয় স্টুডেন্ট প্রোফাইল"
                    aria-hidden="true"
                  ></i>
                )}
                <span>{item.label}</span>
                {active && (
                  <motion.span
                    layoutId="portal-nav-indicator"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="absolute left-0 right-0 bottom-0 h-[3px] rounded-full bg-[linear-gradient(90deg,#059669,#f59e0b,#0284c7)]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1, scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={openPortalCommandPalette}
            aria-label="দ্রুত অনুসন্ধান (Ctrl+K)"
            title="দ্রুত অনুসন্ধান (Ctrl+K)"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl border border-[var(--line)] bg-[#fafbf9] text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer shrink-0 text-xs font-bold"
          >
            <i className="bi bi-search text-sm" aria-hidden="true"></i>
            <span className="hidden xl:inline text-[11px] text-[var(--muted)] border border-[var(--line)] bg-white px-1.5 py-0.5 rounded-md">
              Ctrl K
            </span>
          </motion.button>
          {studentSession.isLoggedIn && (
            <motion.a
              href="/profile?tab=mail"
              whileHover={{ y: -1, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              aria-label={`অভ্যন্তরীণ মেইল নোটিফিকেশন${studentUnreadMail > 0 ? ` (${studentUnreadMail}টি অপঠিত)` : ''}`}
              title="অভ্যন্তরীণ মেইল ও নোটিফিকেশন"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/profile?tab=mail');
              }}
              className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-[var(--green-900)] hover:bg-[var(--green-50)] shrink-0"
            >
              <i className="bi bi-bell-fill text-base" aria-hidden="true"></i>
              {studentUnreadMail > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#b42318] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-sm">
                  {studentUnreadMail > 99 ? '99+' : studentUnreadMail}
                </span>
              )}
            </motion.a>
          )}

          <motion.a
            href="/trainer"
            whileHover={{ y: -1, scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/trainer');
            }}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border whitespace-nowrap shrink-0 transition-colors ${
              currentPath.startsWith('/trainer')
                ? 'bg-[var(--green-50)] text-[var(--green-900)] border-[#9fd4b6]'
                : 'bg-white text-[var(--green-900)] border-[var(--line)] hover:bg-[var(--green-50)]'
            }`}
          >
            <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
            প্রশিক্ষক পোর্টাল
          </motion.a>

          <motion.a
            href="/admin"
            whileHover={{ y: -1, scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/admin');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-xl text-xs font-extrabold btn-vibrant-emerald text-white whitespace-nowrap shrink-0"
          >
            <i className="bi bi-shield-lock-fill" aria-hidden="true"></i>
            অ্যাডমিন প্যানেল
          </motion.a>

          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            aria-label={mobileOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] cursor-pointer"
          >
            <i className={`bi ${mobileOpen ? 'bi-x-lg' : 'bi-list'} text-xl`} aria-hidden="true"></i>
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_SMOOTH }}
            className="lg:hidden border-t border-[var(--line)] bg-white overflow-hidden shadow-lg"
          >
            <div className="max-w-[1200px] mx-auto px-3.5 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {NAV_ITEMS.map((item, idx) => {
                const active =
                  item.path === '/'
                    ? currentPath === '/' || currentPath === '/index.php'
                    : currentPath.startsWith(item.path);
                const showLoggedDot = item.path === '/profile' && studentSession.isLoggedIn;
                return (
                  <motion.a
                    key={item.path}
                    href={item.path}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.028, duration: 0.18 }}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav(item.path);
                    }}
                    className={`flex items-center justify-between px-3.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--green-50)] text-[var(--green-900)] border border-[#b6dfc7]'
                        : 'text-[var(--ink)] hover:bg-[var(--paper)] border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <i
                        className={`bi ${item.icon} ${
                          active ? 'text-[var(--green-700)]' : 'text-[var(--muted)]'
                        }`}
                        aria-hidden="true"
                      ></i>
                      <span>{item.label}</span>
                    </span>
                    {showLoggedDot && (
                      <span className="text-[11px] font-bold text-[#059669]">সক্রিয়</span>
                    )}
                  </motion.a>
                );
              })}
              <a
                href="/trainer"
                onClick={(e) => {
                  e.preventDefault();
                  handleNav('/trainer');
                }}
                className="flex items-center justify-center gap-2 px-3.5 min-h-[44px] rounded-xl text-sm font-extrabold border border-[#9fd4b6] bg-[var(--green-50)] text-[var(--green-900)] text-center mt-1.5"
              >
                <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
                প্রশিক্ষক পোর্টাল
              </a>
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  handleNav('/admin');
                }}
                className="flex items-center justify-center gap-2 px-3.5 min-h-[44px] rounded-xl text-sm font-extrabold bg-[var(--green-900)] text-white text-center mt-1.5"
              >
                <i className="bi bi-shield-lock-fill" aria-hidden="true"></i>
                অ্যাডমিন প্যানেল
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {scrolled && <div className="rainbow-divider opacity-85" aria-hidden="true" />}
      </header>
    </>
  );
}
