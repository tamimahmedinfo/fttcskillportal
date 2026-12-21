import { useState } from 'react';
import { motion } from 'motion/react';
import { EASE_SMOOTH } from './MotionPrimitives';

export interface PortalLoaderProps {
  mode?: 'fullscreen' | 'section' | 'inline';
  label?: string;
  subtitle?: string;
  emblemUrl?: string;
  instituteName?: string;
}

export function PortalLoader({
  mode = 'section',
  label = 'তথ্য লোড হচ্ছে...',
  subtitle,
  emblemUrl,
  instituteName = 'কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু',
}: PortalLoaderProps) {
  const [imgBroken, setImgBroken] = useState(false);
  const resolvedEmblem = !imgBroken ? emblemUrl || '/images/bd-seal.svg' : '/images/bd-seal.svg';

  const ringSize = mode === 'fullscreen' ? 112 : mode === 'inline' ? 54 : 80;
  const emblemSize = mode === 'fullscreen' ? 52 : mode === 'inline' ? 24 : 38;

  const emblemMarkup = (
    <div
      className="relative grid place-items-center shrink-0"
      style={{ width: ringSize, height: ringSize }}
      aria-hidden="true"
    >
      {/* Ambient breathing halo */}
      <div
        className="portal-emblem-breathe absolute inset-1 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(15, 118, 110, 0.24) 0%, rgba(245, 158, 11, 0.14) 55%, transparent 74%)',
        }}
      />

      {/* Counter-rotating subtle dashed outer ring */}
      <svg
        width={ringSize}
        height={ringSize}
        viewBox="0 0 100 100"
        className="portal-orbit-ccw absolute inset-0"
      >
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="var(--green-700)"
          strokeOpacity="0.22"
          strokeWidth="1.8"
          strokeDasharray="6 8"
          strokeLinecap="round"
        />
      </svg>

      {/* Precision emerald + amber gold orbital arc */}
      <svg
        width={ringSize}
        height={ringSize}
        viewBox="0 0 100 100"
        className="portal-orbit-cw absolute inset-0"
      >
        <defs>
          <linearGradient id={`ttcArcGrad-${mode}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--green-900)" />
            <stop offset="58%" stopColor="var(--green-700)" />
            <stop offset="100%" stopColor="var(--amber)" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke="var(--line)"
          strokeOpacity="0.65"
          strokeWidth="3.5"
        />
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke={`url(#ttcArcGrad-${mode})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray="88 152"
        />
        <circle cx="50" cy="12" r="3.6" fill="var(--amber)" />
      </svg>

      {/* Inner porcelain emblem core */}
      <div
        className="relative grid place-items-center rounded-full bg-white border border-[var(--line)] shadow-sm overflow-hidden"
        style={{
          width: Math.round(ringSize * 0.62),
          height: Math.round(ringSize * 0.62),
        }}
      >
        {!imgBroken ? (
          <img
            src={resolvedEmblem}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgBroken(true)}
            className="object-contain"
            style={{ width: emblemSize, height: emblemSize }}
          />
        ) : (
          <i
            className="bi bi-mortarboard-fill text-[var(--green-900)]"
            style={{ fontSize: Math.round(emblemSize * 0.72) }}
          ></i>
        )}
      </div>
    </div>
  );

  const progressTrack = (
    <div
      aria-hidden="true"
      className="relative overflow-hidden rounded-full bg-[#e3ece8]"
      style={{
        width: mode === 'fullscreen' ? 210 : mode === 'inline' ? 110 : 156,
        height: mode === 'inline' ? 3 : 4.5,
      }}
    >
      <div
        className="portal-shimmer-bar absolute inset-y-0 left-0 w-2/5 rounded-full"
        style={{
          background:
            'linear-gradient(90deg, var(--green-900) 0%, var(--green-700) 55%, var(--amber) 100%)',
        }}
      />
    </div>
  );

  if (mode === 'fullscreen') {
    return (
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 1.015 }}
        transition={{ duration: 0.36, ease: EASE_SMOOTH }}
        className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 text-center select-none"
        style={{
          backgroundColor: 'var(--paper)',
          backgroundImage:
            'radial-gradient(ellipse 60% 45% at 18% 12%, rgba(15, 118, 110, 0.14), transparent 62%), radial-gradient(ellipse 52% 40% at 86% 88%, rgba(245, 158, 11, 0.12), transparent 60%)',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: EASE_SMOOTH }}
          className="flex flex-col items-center gap-4 max-w-sm"
        >
          {emblemMarkup}

          <div className="space-y-1">
            <p className="text-base sm:text-lg font-extrabold text-[var(--green-900)] tracking-tight leading-snug">
              {instituteName}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-[var(--muted)]">
              {label}
            </p>
          </div>

          {progressTrack}

          {subtitle && (
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">{subtitle}</p>
          )}
        </motion.div>
      </motion.div>
    );
  }

  if (mode === 'inline') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-2.5 py-6 px-4 text-center"
      >
        {emblemMarkup}
        <p className="text-xs font-bold text-[var(--green-900)]">{label}</p>
        {progressTrack}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3.5 py-10 px-4 text-center"
    >
      {emblemMarkup}
      <div className="space-y-1">
        <p className="text-sm font-extrabold text-[var(--green-900)]">{label}</p>
        {subtitle && (
          <p className="text-xs text-[var(--muted)] max-w-xs mx-auto">{subtitle}</p>
        )}
      </div>
      {progressTrack}
    </div>
  );
}
