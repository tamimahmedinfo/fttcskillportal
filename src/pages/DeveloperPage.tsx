import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ArrowUp,
  Award,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Globe,
  GraduationCap,
  Languages,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  RevealSection,
  StaggerGrid,
  StaggerItem,
} from '../components/MotionPrimitives';
import { PortalHeader } from '../components/PortalHeader';
import { SupportFooter } from '../components/SupportFooter';
import {
  CV_PDF_URL,
  DEV_CONTACT,
  DEVELOPER_PHOTO_URL,
  EDUCATION,
  EXPERIENCES,
  LANGUAGES,
  PERSONAL_INFO,
  PORTAL_SHOWCASE_FEATURES,
  ROTATING_ROLES,
  SKILL_RADAR_DATA,
  UNIFIED_CERTIFICATIONS,
  buildVCardString,
  downloadDeveloperVCard,
  getExperienceYearsCount,
  type CertCategory,
  type DevLang,
  type UnifiedCertification,
} from '../data/developerProfile';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface DeveloperPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

type DevTab = 'all' | 'portal' | 'experience' | 'education' | 'skills' | 'contact';

export function DeveloperPage({ currentPath, onNavigate }: DeveloperPageProps) {
  const [lang, setLang] = useState<DevLang>('bn');
  const [activeTab, setActiveTab] = useState<DevTab>('all');
  const [roleIdx, setRoleIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [certQuery, setCertQuery] = useState('');
  const [certCategory, setCertCategory] = useState<CertCategory>('all');
  const [selectedCert, setSelectedCert] = useState<UnifiedCertification | null>(null);
  const [expandedExpIdx, setExpandedExpIdx] = useState<number>(0);

  // QR Share Modal
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrMode, setQrMode] = useState<'url' | 'vcard'>('url');
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Quick Inquiry Form (real WhatsApp / Email launch)
  const [inqName, setInqName] = useState('');
  const [inqContact, setInqContact] = useState('');
  const [inqSubject, setInqSubject] = useState('');
  const [inqMessage, setInqMessage] = useState('');

  // A4 Summary PDF Export
  const [exportingPdf, setExportingPdf] = useState(false);
  const summaryPdfRef = useRef<HTMLDivElement | null>(null);

  // Floating scroll-to-top
  const [showScrollTop, setShowScrollTop] = useState(false);

  const isBn = lang === 'bn';
  const experienceYears = useMemo(() => getExperienceYearsCount(), []);
  const rotatingRoles = ROTATING_ROLES[lang];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRoleIdx((prev) => (prev + 1) % rotatingRoles.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [rotatingRoles.length]);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!showQrModal) return;
    const payload =
      qrMode === 'url'
        ? `${window.location.origin}/developer`
        : buildVCardString();
    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#073b2d', light: '#ffffff' },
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
  }, [showQrModal, qrMode]);

  function copyText(key: string, value: string) {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
      })
      .catch(() => {});
  }

  const filteredCerts = useMemo(() => {
    const q = certQuery.trim().toLowerCase();
    return UNIFIED_CERTIFICATIONS.filter((c) => {
      const okCat = certCategory === 'all' || c.category === certCategory;
      const okQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.competencies.toLowerCase().includes(q) ||
        c.authority.toLowerCase().includes(q) ||
        (c.level || '').toLowerCase().includes(q);
      return okCat && okQ;
    });
  }, [certQuery, certCategory]);

  const certCategoryCounts = useMemo(() => {
    const map: Record<CertCategory, number> = {
      all: UNIFIED_CERTIFICATIONS.length,
      nsda: 0,
      design: 0,
      ai_marketing: 0,
      pedagogy: 0,
      govt: 0,
    };
    UNIFIED_CERTIFICATIONS.forEach((c) => {
      map[c.category] += 1;
    });
    return map;
  }, []);

  async function handleExportSummaryPdf() {
    if (!summaryPdfRef.current || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: summaryPdfRef.current,
        filename: 'Tamim-Developer-Profile-Fenchuganj-TTC.pdf',
        orientation: 'portrait',
        marginMm: 8,
        fitSinglePageIfClose: true,
        continuationHeader: 'Tamim — Developer & Trainer Profile (Fenchuganj TTC)',
      });
    } catch (err) {
      console.error('Developer PDF export failed:', err);
    } finally {
      setExportingPdf(false);
    }
  }

  function buildInquiryText(): string {
    return [
      `Assalamu Alaikum Tamim,`,
      inqSubject.trim() ? `Subject: ${inqSubject.trim()}` : '',
      inqMessage.trim() || 'I visited your developer profile on the Fenchuganj TTC portal.',
      '',
      inqName.trim() ? `Name: ${inqName.trim()}` : '',
      inqContact.trim() ? `Contact: ${inqContact.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const tabs: Array<{ id: DevTab; label: string }> = isBn
    ? [
        { id: 'all', label: 'সব তথ্য' },
        { id: 'portal', label: 'পোর্টাল ফিচার' },
        { id: 'experience', label: 'অভিজ্ঞতা' },
        { id: 'education', label: 'শিক্ষা' },
        { id: 'skills', label: 'দক্ষতা ও সনদ (১৮)' },
        { id: 'contact', label: 'ব্যক্তিগত ও যোগাযোগ' },
      ]
    : [
        { id: 'all', label: 'Overview' },
        { id: 'portal', label: 'Portal Modules' },
        { id: 'experience', label: 'Experience' },
        { id: 'education', label: 'Education' },
        { id: 'skills', label: 'Skills & Certs (18)' },
        { id: 'contact', label: 'Personal & Contact' },
      ];

  const stats = [
    { label: isBn ? 'NSDA সার্টিফায়েড স্কিল' : 'NSDA Certified Skills', value: 6, suffix: '+' },
    { label: isBn ? 'মোট সনদ ও প্রশিক্ষণ' : 'Total Certifications', value: UNIFIED_CERTIFICATIONS.length, suffix: '' },
    { label: isBn ? 'কর্মঅভিজ্ঞতার প্রতিষ্ঠান' : 'Career Organizations', value: EXPERIENCES.length, suffix: '' },
    { label: isBn ? 'ডিজাইন ও ট্রেনিং অভিজ্ঞতা' : 'Years Experience', value: experienceYears, suffix: '+ yrs' },
  ];

  const showPortal = activeTab === 'all' || activeTab === 'portal';
  const showExp = activeTab === 'all' || activeTab === 'experience';
  const showEdu = activeTab === 'all' || activeTab === 'education';
  const showSkills = activeTab === 'all' || activeTab === 'skills';
  const showContact = activeTab === 'all' || activeTab === 'contact';

  const whatsappUrl = `https://wa.me/${DEV_CONTACT.whatsappNumber}?text=${encodeURIComponent(
    buildInquiryText()
  )}`;
  const mailtoUrl = `mailto:${DEV_CONTACT.email}?subject=${encodeURIComponent(
    inqSubject.trim() || 'Inquiry from Fenchuganj TTC Portal'
  )}&body=${encodeURIComponent(buildInquiryText())}`;

  return (
    <div className="page-shell">
      <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />

      <main className="space-y-6">
        {/* Top Utility Strip */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_SMOOTH }}
          className="flex flex-wrap items-center justify-between gap-2.5 bg-white border border-[var(--line)] rounded-2xl px-4 py-2.5 shadow-sm no-print"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[#fafbf9] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] cursor-pointer transition-colors"
            >
              ← {isBn ? 'হোমে ফিরুন' : 'Back Home'}
            </button>
            <button
              type="button"
              onClick={() => copyText('link', `${window.location.origin}/developer`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
            >
              {copiedKey === 'link' ? (
                <Check className="w-3.5 h-3.5 text-[var(--ok)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[var(--green-700)]" aria-hidden="true" />
              )}
              <span>
                {copiedKey === 'link'
                  ? isBn
                    ? 'লিংক কপি হয়েছে!'
                    : 'Link Copied!'
                  : isBn
                    ? 'প্রোফাইল লিংক কপি'
                    : 'Copy Profile Link'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c5dfd2] bg-[var(--green-50)] text-[var(--green-900)] hover:bg-[var(--green-900)] hover:text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'QR শেয়ার' : 'QR Share'}</span>
            </button>
            <button
              type="button"
              onClick={downloadDeveloperVCard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-[var(--green-700)]" aria-hidden="true" />
              <span>{isBn ? 'কন্টাক্ট সেভ (.vcf)' : 'Save vCard'}</span>
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleExportSummaryPdf()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--amber)] bg-[#fff8e6] text-[#5c3d00] hover:bg-[var(--amber)] text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {exportingPdf
                  ? isBn
                    ? 'PDF হচ্ছে...'
                    : 'Exporting...'
                  : isBn
                    ? 'প্রোফাইল PDF'
                    : 'Profile PDF'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:opacity-95"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'English' : 'বাংলা'}</span>
            </button>
          </div>
        </motion.div>

        {/* Animated Hero Profile Card */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_SMOOTH }}
          className="relative overflow-hidden rounded-[22px] border border-[#0f5240] bg-gradient-to-br from-[#073b2d] via-[#0b4b3b] to-[#0b4f6c] text-white p-6 sm:p-8 lg:p-10 shadow-xl"
        >
          {/* Ambient Animated Rings */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.12, 1], opacity: [0.18, 0.3, 0.18] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full border-[2px] border-[#fbbf24]/40 bg-[#fbbf24]/10"
          />
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.16, 1], opacity: [0.14, 0.25, 0.14] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
            className="pointer-events-none absolute -bottom-28 -left-24 w-72 h-72 rounded-full bg-[#2dd4bf]/15 blur-2xl"
          />

          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6 lg:gap-8">
            {/* Portrait with animated halo */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, ease: EASE_SMOOTH, delay: 0.1 }}
              className="relative shrink-0"
            >
              <motion.div
                aria-hidden="true"
                animate={{ rotate: 360 }}
                transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
                className="absolute -inset-1.5 rounded-full bg-gradient-to-tr from-[#fbbf24] via-[#2dd4bf] to-transparent opacity-85"
              />
              <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full overflow-hidden border-[3px] border-white/90 bg-[#0b4334] shadow-2xl">
                <img
                  src={DEVELOPER_PHOTO_URL}
                  alt="Tamim — Portal Developer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <span className="absolute -bottom-1 right-1 w-8 h-8 rounded-full bg-[#fbbf24] text-[#073b2d] flex items-center justify-center shadow-md border-2 border-white">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
            </motion.div>

            {/* Identity & Actions */}
            <div className="flex-1 text-center md:text-left space-y-3 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[11px] font-bold tracking-wide text-[#fde68a]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isBn
                    ? 'পোর্টাল ডেভেলপার ও প্রশিক্ষক · NSDA Certified (Level-3 & 4)'
                    : 'Portal Developer & Trainer · NSDA Certified (Level-3 & 4)'}
                </span>
              </div>

              <div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  Tamim <span className="text-[#fde68a] font-bold text-2xl sm:text-3xl">(তামিম)</span>
                </h1>
                {/* Rotating Animated Role Subtitle */}
                <div className="h-7 mt-1.5 flex items-center justify-center md:justify-start overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={`${lang}-${roleIdx}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.32, ease: EASE_SMOOTH }}
                      className="text-sm sm:text-base font-semibold text-[#a7f3d0]"
                    >
                      {rotatingRoles[roleIdx]}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>

              {/* Contact Chips with One-Click Copy */}
              <div className="flex flex-wrap justify-center md:justify-start gap-2 text-xs text-white/90 pt-1">
                <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-lg border border-white/15">
                  <MapPin className="w-3.5 h-3.5 text-[#fde68a]" aria-hidden="true" />
                  <span>{DEV_CONTACT.addressShort}</span>
                </span>
                <button
                  type="button"
                  onClick={() => copyText('phone', DEV_CONTACT.phoneTel)}
                  className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg border border-white/15 transition-colors tabular-nums text-white cursor-pointer"
                >
                  {copiedKey === 'phone' ? (
                    <Check className="w-3.5 h-3.5 text-[#6ee7b7]" aria-hidden="true" />
                  ) : (
                    <Phone className="w-3.5 h-3.5 text-[#fde68a]" aria-hidden="true" />
                  )}
                  <span>
                    {copiedKey === 'phone' ? (isBn ? 'কপি হয়েছে' : 'Copied') : DEV_CONTACT.phoneDisplay}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText('email', DEV_CONTACT.email)}
                  className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg border border-white/15 transition-colors text-white cursor-pointer"
                >
                  {copiedKey === 'email' ? (
                    <Check className="w-3.5 h-3.5 text-[#6ee7b7]" aria-hidden="true" />
                  ) : (
                    <Mail className="w-3.5 h-3.5 text-[#fde68a]" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'email' ? (isBn ? 'কপি হয়েছে' : 'Copied') : DEV_CONTACT.email}</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap justify-center md:justify-start gap-2.5 pt-2">
                <a
                  href={CV_PDF_URL}
                  download="CV_of_Tamim.pdf"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#fbbf24] hover:bg-[#f59e0b] text-[#073b2d] text-sm font-extrabold transition-transform active:scale-[0.98] shadow-lg"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{isBn ? 'পূর্ণাঙ্গ CV ডাউনলোড' : 'Download Full CV'}</span>
                </a>
                <a
                  href={`https://wa.me/${DEV_CONTACT.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-bold transition-transform active:scale-[0.98] shadow"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`tel:${DEV_CONTACT.phoneTel}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-sm font-bold transition-colors"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span>{isBn ? 'কল করুন' : 'Call'}</span>
                </a>
                <a
                  href={CV_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-sm font-bold transition-colors"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>{isBn ? 'CV দেখুন' : 'View CV'}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Animated Stats Row */}
          <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 mt-7 pt-6 border-t border-white/15">
            {stats.map((st, idx) => (
              <motion.div
                key={st.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.2 + idx * 0.07, ease: EASE_SMOOTH }}
                className="rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-center md:text-left"
              >
                <p className="text-2xl sm:text-3xl font-extrabold text-[#fde68a] tabular-nums">
                  <AnimatedNumber value={st.value} />
                  {st.suffix}
                </p>
                <p className="text-[11px] sm:text-xs text-white/85 mt-0.5">{st.label}</p>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* Career Objective */}
        <RevealSection>
          <section className="card-box">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[var(--ink)]">
                  {isBn ? 'ক্যারিয়ার লক্ষ্য (Career Objective)' : 'Career Objective'}
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed mt-1">
                  &ldquo;To get a job in a well-reputed organization in a suitable position having the
                  intention to work with honesty, sincerity, responsibility and to face the challenge
                  of time and gain experience and skill for a successful career.&rdquo;
                </p>
              </div>
            </div>
          </section>
        </RevealSection>

        {/* Animated Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-[var(--line)] p-1.5 rounded-2xl shadow-sm no-print">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border-0 cursor-pointer transition-colors whitespace-nowrap ${
                  active ? 'text-white' : 'text-[var(--ink)] hover:text-[var(--green-900)] bg-transparent'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dev-active-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[var(--green-900)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${lang}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: EASE_SMOOTH }}
            className="space-y-6"
          >
            {/* Portal Features Showcase */}
            {showPortal && (
              <section className="card-box space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#fff8e6] border border-[#f5d380] text-[#92400e] flex items-center justify-center">
                      <Layers className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="card-heading mb-0">
                        {isBn
                          ? 'এই পোর্টালে নির্মিত প্রধান ফিচারসমূহ'
                          : 'Built Modules in Fenchuganj TTC Portal'}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        {isBn
                          ? 'যেকোনো কার্ডে ক্লিক করে সরাসরি সেই মডিউলে যান'
                          : 'Click any module card to explore it directly'}
                      </p>
                    </div>
                  </div>
                </div>

                <StaggerGrid className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {PORTAL_SHOWCASE_FEATURES.map((feat) => (
                    <StaggerItem key={feat.path}>
                      <button
                        type="button"
                        onClick={() => onNavigate(feat.path)}
                        className="w-full h-full text-left rounded-xl border border-[var(--line)] bg-[#fafbf9] hover:bg-white hover:border-[var(--green-700)] hover:shadow-md p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1.5">
                          <div className="w-8 h-8 rounded-lg bg-[var(--green-900)] text-white flex items-center justify-center">
                            <i className={`bi ${feat.icon} text-sm`} aria-hidden="true"></i>
                          </div>
                          <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink)]">
                            {isBn ? feat.titleBn : feat.titleEn}
                          </h3>
                          <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                            {isBn ? feat.descBn : feat.descEn}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-[var(--green-700)]">
                          {isBn ? 'খুলুন →' : 'Open →'}
                        </span>
                      </button>
                    </StaggerItem>
                  ))}
                </StaggerGrid>
              </section>
            )}

            {/* Work Experience Interactive Timeline */}
            {showExp && (
              <section className="card-box space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center">
                      <Briefcase className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="card-heading mb-0">
                        {isBn ? 'কর্মঅভিজ্ঞতা (Work Experience)' : 'Work Experience'}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        {isBn
                          ? `২০১৮ থেকে ২০২৬ পর্যন্ত মোট ${experienceYears}+ বছরের পেশাগত যাত্রা (বিস্তারিত দেখতে ক্লিক করুন)`
                          : `${experienceYears}+ years of design & training journey since 2018 (click to expand)`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="relative pl-6 sm:pl-8 space-y-3.5 before:absolute before:left-[11px] sm:before:left-[15px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#d1e5dc]">
                  {EXPERIENCES.map((exp, idx) => {
                    const isOpen = expandedExpIdx === idx;
                    return (
                      <motion.div
                        key={exp.company}
                        initial={{ opacity: 0, x: -16 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true, amount: 0.2 }}
                        transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_SMOOTH }}
                        className={`relative rounded-xl border transition-shadow hover:shadow-md ${
                          exp.highlight
                            ? 'border-[var(--green-700)] bg-[var(--green-50)]/70'
                            : 'border-[var(--line)] bg-white'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[22px] sm:-left-[26px] top-5 w-3.5 h-3.5 rounded-full border-2 border-white shadow ${
                            exp.highlight ? 'bg-[#f59e0b] ring-4 ring-[#f59e0b]/25' : 'bg-[var(--green-700)]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setExpandedExpIdx(isOpen ? -1 : idx)}
                          className="w-full text-left p-4 bg-transparent border-0 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">
                                {exp.company}
                              </h3>
                              <p className="text-xs sm:text-sm font-semibold text-[var(--green-900)] mt-0.5">
                                {exp.role}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-bold text-[var(--muted)] tabular-nums whitespace-nowrap">
                                {exp.duration}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[var(--green-900)] text-white text-[10.5px] font-bold whitespace-nowrap">
                                {isBn ? exp.spanBn : exp.spanEn}
                              </span>
                              <ChevronDown
                                className={`w-4 h-4 text-[var(--muted)] transition-transform ${
                                  isOpen ? 'rotate-180' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        </button>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                              className="overflow-hidden"
                            >
                              <p className="px-4 pb-4 text-xs sm:text-sm text-[var(--muted)] border-t border-[var(--line)]/60 pt-2.5">
                                {isBn ? exp.detailsBn : exp.detailsEn}
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Education */}
            {showEdu && (
              <section className="card-box space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center">
                    <GraduationCap className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="card-heading mb-0">
                      {isBn ? 'শিক্ষাগত যোগ্যতা (Educational Background)' : 'Educational Background'}
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      {isBn ? 'একাডেমিক ডিগ্রি ও ফলাফল' : 'Academic degrees and results'}
                    </p>
                  </div>
                </div>

                <StaggerGrid className="grid md:grid-cols-3 gap-4">
                  {EDUCATION.map((edu) => (
                    <StaggerItem key={edu.degree}>
                      <div className="h-full rounded-2xl border border-[var(--line)] bg-[#fafbf9] p-4 flex flex-col justify-between gap-3 hover:border-[var(--green-700)] hover:shadow-md transition-all">
                        <div className="space-y-1.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-extrabold ${
                              edu.status === 'active'
                                ? 'bg-[#fef3c7] text-[#92400e]'
                                : 'bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2]'
                            }`}
                          >
                            {isBn ? edu.yearBn : edu.yearEn}
                          </span>
                          <h3 className="text-sm font-extrabold text-[var(--ink)]">{edu.degree}</h3>
                          <p className="text-xs font-semibold text-[var(--green-900)]">{edu.department}</p>
                          <p className="text-xs text-[var(--muted)]">{edu.institute}</p>
                        </div>
                        <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs">
                          <span className="text-[var(--muted)]">{isBn ? 'ফলাফল' : 'Result'}</span>
                          <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                            {edu.result}
                          </span>
                        </div>
                      </div>
                    </StaggerItem>
                  ))}
                </StaggerGrid>
              </section>
            )}

            {/* Interactive Skill Radar + Searchable Certifications Explorer */}
            {showSkills && (
              <div className="space-y-6">
                {/* Competency Radar Chart */}
                <section className="card-box grid lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center">
                        <Award className="w-4.5 h-4.5" aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="card-heading mb-0">
                          {isBn ? 'দক্ষতা ম্যাট্রিক্স (Competency Radar)' : 'Competency Radar'}
                        </h2>
                        <p className="text-xs text-[var(--muted)]">
                          {isBn
                            ? 'সিভিতে উল্লিখিত সনদ ও প্রশিক্ষণের ওপর ভিত্তি করে ভিজ্যুয়াল সারসংক্ষেপ'
                            : 'Visual summary mapped from verified CV certifications'}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {SKILL_RADAR_DATA.map((d) => (
                        <div
                          key={d.area}
                          className="rounded-xl border border-[var(--line)] bg-[#fafbf9] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="font-semibold text-[var(--ink)] truncate">{d.area}</span>
                          <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                            {d.score}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-7 h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={SKILL_RADAR_DATA}>
                        <PolarGrid stroke="#d4e4dc" />
                        <PolarAngleAxis
                          dataKey="area"
                          tick={{ fill: '#11211c', fontSize: 11, fontWeight: 700 }}
                        />
                        <Radar
                          name="Competency"
                          dataKey="score"
                          stroke="#0b4334"
                          fill="#0f766e"
                          fillOpacity={0.32}
                          strokeWidth={2.5}
                        />
                        <Tooltip
                          formatter={(val: unknown) => [`${String(val)}%`, isBn ? 'দক্ষতা' : 'Score']}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                {/* Searchable & Filterable Certifications Explorer */}
                <section className="card-box space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h2 className="card-heading mb-0">
                        {isBn
                          ? `সকল সনদ ও প্রশিক্ষণ এক্সপ্লোরার (${filteredCerts.length}/${UNIFIED_CERTIFICATIONS.length})`
                          : `Certifications & Training Explorer (${filteredCerts.length}/${UNIFIED_CERTIFICATIONS.length})`}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        {isBn
                          ? 'নাম বা প্রতিষ্ঠান লিখে খুঁজুন; বিস্তারিত দেখতে যেকোনো কার্ডে ক্লিক করুন'
                          : 'Search by skill or authority; click any card for details'}
                      </p>
                    </div>
                    <div className="relative w-full md:w-72">
                      <Search
                        className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        className="form-control pl-9 py-2 text-xs"
                        placeholder={isBn ? 'যেমন: NSDA, AI, PLC, UI/UX...' : 'Search NSDA, AI, PLC, UI/UX...'}
                        value={certQuery}
                        onChange={(e) => setCertQuery(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Category Filter Bar */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', isBn ? 'সব' : 'All'],
                        ['nsda', isBn ? 'NSDA টেকনিক্যাল' : 'NSDA Technical'],
                        ['pedagogy', isBn ? 'পেডাগজি (CBA/CBT&A)' : 'Pedagogy'],
                        ['design', isBn ? 'ডিজাইন ও মোশন' : 'Design & Motion'],
                        ['ai_marketing', isBn ? 'AI ও কনটেন্ট' : 'AI & Content'],
                        ['govt', isBn ? 'সরকারি ও a2i' : 'Govt. / a2i'],
                      ] as const
                    ).map(([catKey, catLabel]) => {
                      const active = certCategory === catKey;
                      return (
                        <button
                          key={catKey}
                          type="button"
                          onClick={() => setCertCategory(catKey)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                              : 'bg-[#fafbf9] border-[var(--line)] text-[var(--ink)] hover:border-[var(--green-700)]'
                          }`}
                        >
                          {catLabel} ({certCategoryCounts[catKey]})
                        </button>
                      );
                    })}
                  </div>

                  {filteredCerts.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-xl">
                      {isBn
                        ? 'আপনার অনুসন্ধানের সাথে মিলে এমন কোনো সনদ পাওয়া যায়নি।'
                        : 'No certifications match your search.'}
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredCerts.map((cert) => (
                        <motion.button
                          key={cert.id}
                          layout
                          type="button"
                          onClick={() => setSelectedCert(cert)}
                          className="text-left h-full rounded-xl border border-[var(--line)] bg-white hover:border-[var(--green-700)] hover:shadow-md p-4 transition-shadow cursor-pointer flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  cert.accent === 'emerald'
                                    ? 'bg-[#e8f8f2] text-[#0c513d]'
                                    : cert.accent === 'amber'
                                      ? 'bg-[#fff8e6] text-[#92400e]'
                                      : cert.accent === 'teal'
                                        ? 'bg-[#e6f7f7] text-[#0f5c5c]'
                                        : 'bg-[#eef2ff] text-[#3730a3]'
                                }`}
                              >
                                {isBn ? cert.categoryLabelBn : cert.categoryLabelEn}
                              </span>
                              {cert.level && (
                                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[var(--green-900)] text-white text-[10px] font-bold">
                                  {cert.level}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-extrabold text-[var(--ink)]">{cert.title}</h3>
                            <p className="text-xs text-[var(--muted)] line-clamp-2">
                              {cert.competencies}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-[var(--line)]/70 flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-[var(--green-700)] truncate">
                              {cert.authority}
                            </span>
                            <span className="font-bold text-[var(--ink)] shrink-0 ml-2">
                              {isBn ? 'বিস্তারিত →' : 'Details →'}
                            </span>
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* Languages, Personal Info & Direct Inquiry */}
            {showContact && (
              <div className="space-y-6">
                <div className="grid lg:grid-cols-12 gap-5">
                  <section className="lg:col-span-5 card-box space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center">
                        <Languages className="w-4.5 h-4.5" aria-hidden="true" />
                      </div>
                      <h2 className="card-heading mb-0">
                        {isBn ? 'ভাষাগত দক্ষতা (Language Proficiency)' : 'Language Proficiency'}
                      </h2>
                    </div>

                    <div className="space-y-5">
                      {LANGUAGES.map((langItem) => (
                        <div key={langItem.nameEn} className="space-y-2.5">
                          <p className="text-sm font-extrabold text-[var(--green-900)]">
                            {isBn ? langItem.nameBn : langItem.nameEn}
                          </p>
                          <div className="space-y-2">
                            {langItem.skills.map((s, sIdx) => (
                              <div key={s.label} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-[var(--ink)]">{s.label}</span>
                                  <span className="text-[11px] font-bold text-[var(--green-700)]">
                                    {s.level}
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-[#e8efec] overflow-hidden">
                                  <motion.div
                                    initial={{ width: 0 }}
                                    whileInView={{ width: `${s.pct}%` }}
                                    viewport={{ once: true }}
                                    transition={{
                                      duration: 0.7,
                                      delay: sIdx * 0.08,
                                      ease: EASE_SMOOTH,
                                    }}
                                    className="h-full rounded-full bg-gradient-to-r from-[var(--green-900)] to-[#0f766e]"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="lg:col-span-7 card-box space-y-4">
                    <h2 className="card-heading mb-0">
                      {isBn ? 'ব্যক্তিগত তথ্য (Personal Information)' : 'Personal Information'}
                    </h2>
                    <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                      {PERSONAL_INFO.map((item) => (
                        <div
                          key={item.labelEn}
                          className={`rounded-xl border border-[var(--line)] bg-[#fafbf9] px-3.5 py-2.5 ${
                            item.wide ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <p className="text-[10.5px] font-semibold text-[var(--muted)]">
                            {isBn ? item.labelBn : item.labelEn}
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-[var(--ink)] mt-0.5">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)] italic">
                      <span>
                        &ldquo;I do hereby declare that the above information is true and correct to the
                        best of my knowledge.&rdquo;
                      </span>
                      <span className="font-extrabold not-italic text-[var(--green-900)]">
                        — Tamim
                      </span>
                    </div>
                  </section>
                </div>

                {/* Direct Contact / Message Composer (Real WhatsApp & Email) */}
                <section className="card-box space-y-4 no-print">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] flex items-center justify-center">
                      <Send className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="card-heading mb-0">
                        {isBn ? 'সরাসরি বার্তা পাঠান (Quick Message)' : 'Send a Direct Message'}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        {isBn
                          ? 'আপনার বার্তাটি লিখে এক ক্লিকে WhatsApp অথবা ইমেইলে পাঠান'
                          : 'Compose your message and send directly via WhatsApp or Email'}
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="form-label" htmlFor="inqName">
                        {isBn ? 'আপনার নাম' : 'Your Name'}
                      </label>
                      <input
                        id="inqName"
                        type="text"
                        className="form-control"
                        placeholder={isBn ? 'আপনার নাম লিখুন' : 'Your full name'}
                        value={inqName}
                        onChange={(e) => setInqName(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" htmlFor="inqContact">
                        {isBn ? 'মোবাইল / ইমেইল' : 'Phone / Email'}
                      </label>
                      <input
                        id="inqContact"
                        type="text"
                        className="form-control"
                        placeholder="01XXXXXXXXX"
                        value={inqContact}
                        onChange={(e) => setInqContact(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" htmlFor="inqSubject">
                        {isBn ? 'বিষয়' : 'Subject'}
                      </label>
                      <input
                        id="inqSubject"
                        type="text"
                        className="form-control"
                        placeholder={isBn ? 'ওয়েব ডেভেলপমেন্ট / প্রশিক্ষণ / পরামর্শ' : 'Project / Training / Inquiry'}
                        value={inqSubject}
                        onChange={(e) => setInqSubject(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="inqMessage">
                      {isBn ? 'বার্তা' : 'Message'}
                    </label>
                    <textarea
                      id="inqMessage"
                      rows={3}
                      className="form-control"
                      placeholder={
                        isBn
                          ? 'আপনার প্রশ্ন, প্রজেক্ট বা মতামত এখানে লিখুন...'
                          : 'Write your message here...'
                      }
                      value={inqMessage}
                      onChange={(e) => setInqMessage(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-bold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>{isBn ? 'WhatsApp-এ পাঠান' : 'Send via WhatsApp'}</span>
                    </a>
                    <a
                      href={mailtoUrl}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--green-900)] hover:opacity-95 text-white text-xs sm:text-sm font-bold transition-opacity"
                    >
                      <Mail className="w-4 h-4" aria-hidden="true" />
                      <span>{isBn ? 'ইমেইলে পাঠান' : 'Send via Email'}</span>
                    </a>
                  </div>
                </section>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Hidden Clean A4 Summary Container for One-Click PDF Export */}
        <div className="fixed -left-[9999px] top-0 w-[210mm] bg-white text-[#11211c] p-8" aria-hidden="true">
          <div ref={summaryPdfRef} className="space-y-4 font-sans text-xs">
            <div className="flex items-center gap-4 border-b-2 border-[#0b4334] pb-4">
              <img
                src={DEVELOPER_PHOTO_URL}
                alt="Tamim"
                className="w-20 h-20 rounded-lg object-cover border border-[#cbd5d0]"
              />
              <div>
                <h1 className="text-2xl font-extrabold text-[#0b4334]">Tamim (তামিম)</h1>
                <p className="font-bold text-sm text-[#0f766e]">
                  Guest Trainer (Graphic Design, ASSET Project) &amp; Portal Developer
                </p>
                <p className="text-xs text-[#50635c] mt-0.5">
                  {DEV_CONTACT.mailingAddress} · {DEV_CONTACT.phoneDisplay} · {DEV_CONTACT.email}
                </p>
              </div>
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#0b4334] uppercase border-b border-[#d6e2dc] pb-1 mb-2">
                Educational Background
              </h2>
              {EDUCATION.map((e) => (
                <div key={e.degree} className="mb-1.5 flex justify-between gap-2">
                  <span>
                    <strong>{e.degree}</strong> — {e.department}, {e.institute}
                  </span>
                  <span className="font-bold shrink-0">
                    {e.result} ({e.yearEn})
                  </span>
                </div>
              ))}
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#0b4334] uppercase border-b border-[#d6e2dc] pb-1 mb-2">
                Work Experience
              </h2>
              {EXPERIENCES.map((exp) => (
                <div key={exp.company} className="mb-1.5 flex justify-between gap-2">
                  <span>
                    <strong>{exp.company}</strong> — {exp.role}
                  </span>
                  <span className="shrink-0">{exp.duration}</span>
                </div>
              ))}
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#0b4334] uppercase border-b border-[#d6e2dc] pb-1 mb-2">
                Certifications &amp; Training ({UNIFIED_CERTIFICATIONS.length})
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                {UNIFIED_CERTIFICATIONS.map((c) => (
                  <div key={c.id} className="text-[11px]">
                    • <strong>{c.title}</strong>
                    {c.level ? ` (${c.level})` : ''} — {c.authority}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <SupportFooter onNavigate={onNavigate} />
      </main>

      {/* Certification Detail Modal */}
      <AnimatePresence>
        {selectedCert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 no-print"
            onClick={() => setSelectedCert(null)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              transition={{ duration: 0.22, ease: EASE_SMOOTH }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--line)] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] text-[11px] font-bold">
                    {isBn ? selectedCert.categoryLabelBn : selectedCert.categoryLabelEn}
                    {selectedCert.level ? ` · ${selectedCert.level}` : ''}
                  </span>
                  <h3 className="text-lg font-extrabold text-[var(--ink)] mt-2">
                    {selectedCert.title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setSelectedCert(null)}
                  className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white grid place-items-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-[#fafbf9] border border-[var(--line)] p-3.5">
                  <p className="text-[11px] font-bold text-[var(--muted)]">
                    {isBn ? 'মূল দক্ষতা (Key Competencies)' : 'Key Competencies'}
                  </p>
                  <p className="font-semibold text-[var(--ink)] mt-1">{selectedCert.competencies}</p>
                </div>
                <div className="rounded-xl bg-[#fafbf9] border border-[var(--line)] p-3.5">
                  <p className="text-[11px] font-bold text-[var(--muted)]">
                    {isBn ? 'সনদ প্রদানকারী কর্তৃপক্ষ (Authority)' : 'Certifying Authority'}
                  </p>
                  <p className="font-bold text-[var(--green-900)] mt-1">{selectedCert.authority}</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedCert(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                >
                  {isBn ? 'বন্ধ করুন' : 'Close'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Code Share Modal */}
      <AnimatePresence>
        {showQrModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 no-print"
            onClick={() => setShowQrModal(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_SMOOTH }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--line)] rounded-2xl max-w-sm w-full p-6 space-y-4 text-center shadow-2xl"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  {isBn ? 'স্ক্যান করে শেয়ার / সেভ করুন' : 'Scan to Share or Save'}
                </h3>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowQrModal(false)}
                  className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white grid place-items-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="inline-flex bg-[#eef1ec] p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setQrMode('url')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                    qrMode === 'url' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
                  }`}
                >
                  {isBn ? 'প্রোফাইল লিংক' : 'Profile Link'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('vcard')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer ${
                    qrMode === 'vcard' ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
                  }`}
                >
                  {isBn ? 'কন্টাক্ট (vCard)' : 'Contact (vCard)'}
                </button>
              </div>

              <div className="flex justify-center p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Developer QR Code" className="w-48 h-48 rounded-lg" />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-xs text-[var(--muted)]">
                    QR তৈরি হচ্ছে...
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={qrMode === 'url' ? 'Tamim-Profile-QR.png' : 'Tamim-vCard-QR.png'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBn ? 'QR ডাউনলোড' : 'Download QR'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={downloadDeveloperVCard}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.vcf</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Scroll to Top Button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            type="button"
            aria-label="Scroll to top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-20 md:bottom-6 right-5 z-40 w-11 h-11 rounded-full bg-[var(--green-900)] text-white shadow-xl border-2 border-white flex items-center justify-center cursor-pointer hover:bg-[#0f766e] transition-colors no-print"
          >
            <ArrowUp className="w-5 h-5" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
