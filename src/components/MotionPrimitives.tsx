import { useEffect, useState, type ReactNode } from 'react';
import { animate, motion, useScroll, useSpring } from 'motion/react';

export const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 190,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[3.5px] bg-[linear-gradient(90deg,#059669_0%,#0ea5e9_35%,#f59e0b_70%,#e11d48_100%)] origin-left z-[70] pointer-events-none print:hidden"
      style={{ scaleX }}
    />
  );
}

interface AmbientGlowBackdropProps {
  variant?: 'hero' | 'ocean' | 'sunset';
}

export function AmbientGlowBackdrop({ variant = 'hero' }: AmbientGlowBackdropProps) {
  const colors =
    variant === 'ocean'
      ? {
          a: 'bg-sky-400/25',
          b: 'bg-emerald-400/20',
          c: 'bg-amber-300/20',
        }
      : variant === 'sunset'
        ? {
            a: 'bg-amber-400/28',
            b: 'bg-rose-400/20',
            c: 'bg-teal-300/20',
          }
        : {
            a: 'bg-emerald-400/25',
            b: 'bg-sky-400/22',
            c: 'bg-amber-400/24',
          };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className={`orb-drift-a absolute -top-20 -left-16 w-64 h-64 rounded-full blur-3xl ${colors.a}`}
      />
      <div
        className={`orb-drift-b absolute -bottom-24 right-8 w-72 h-72 rounded-full blur-3xl ${colors.b}`}
      />
      <div
        className={`orb-drift-a absolute top-1/3 right-1/3 w-44 h-44 rounded-full blur-3xl ${colors.c}`}
      />
    </div>
  );
}

interface AnimatedProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function AnimatedProgressRing({
  percent,
  size = 86,
  strokeWidth = 7,
  label,
}: AnimatedProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={label ? `${label} ${clamped}%` : `${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="stuRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#stuRingGrad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: EASE_SMOOTH }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white leading-tight">
        <span className="text-lg font-extrabold tabular-nums">{clamped}%</span>
        {label && <span className="text-[10px] font-semibold text-white/80">{label}</span>}
      </div>
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  suffix?: string;
  duration?: number;
}

export function AnimatedNumber({ value, suffix = '', duration = 1.1 }: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    const controls = animate(display, target, {
      duration,
      ease: EASE_SMOOTH,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}

interface RevealSectionProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  id?: string;
}

export function RevealSection({ children, className, delay = 0, id }: RevealSectionProps) {
  return (
    <motion.div
      id={id}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration: 0.48, delay, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerGridProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
}

export function StaggerGrid({ children, className, stagger = 0.06 }: StaggerGridProps) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.05 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 20, scale: 0.975 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.44, ease: EASE_SMOOTH },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface PageTransitionProps {
  routeKey: string;
  children: ReactNode;
}

export function PageTransition({ routeKey, children }: PageTransitionProps) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3, ease: EASE_SMOOTH }}
    >
      {children}
    </motion.div>
  );
}

export function TabSlideContent({
  tabKey,
  children,
}: {
  tabKey: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      key={tabKey}
      initial={{ opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.994 }}
      transition={{ duration: 0.25, ease: EASE_SMOOTH }}
    >
      {children}
    </motion.div>
  );
}
