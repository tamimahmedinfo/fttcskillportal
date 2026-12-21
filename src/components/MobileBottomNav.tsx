import { motion } from 'motion/react';

interface MobileBottomNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const QUICK_TABS = [
  { label: 'হোম', path: '/', icon: 'bi-house-door-fill' },
  { label: 'ভর্তি', path: '/apply', icon: 'bi-pencil-square' },
  { label: 'প্রোফাইল', path: '/profile', icon: 'bi-person-circle' },
  { label: 'ফলাফল', path: '/results', icon: 'bi-trophy-fill' },
  { label: 'জব সেবা', path: '/jobs', icon: 'bi-briefcase-fill' },
] as const;

export function MobileBottomNav({ currentPath, onNavigate }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="মোবাইল দ্রুত মেনু"
      className="md:hidden print:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[var(--line)] shadow-[0_-6px_22px_rgba(11,67,52,0.08)]"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {QUICK_TABS.map((tab) => {
          const active =
            tab.path === '/'
              ? currentPath === '/' || currentPath === '/index.php'
              : currentPath.startsWith(tab.path);
          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => onNavigate(tab.path)}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 border-0 bg-transparent cursor-pointer transition-colors ${
                active ? 'text-[var(--green-900)]' : 'text-[var(--muted)]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <motion.span
                  layoutId="mobile-bottom-active-bar"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute top-0 left-3 right-3 h-[3px] rounded-b-full bg-[linear-gradient(90deg,#059669,#f59e0b,#0284c7)]"
                />
              )}
              <i className={`bi ${tab.icon} text-[19px] leading-none`} aria-hidden="true" />
              <span
                className={`text-[10.5px] leading-tight whitespace-nowrap ${
                  active ? 'font-extrabold' : 'font-semibold'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
