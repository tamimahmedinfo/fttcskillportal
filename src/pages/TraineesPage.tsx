import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Swal from 'sweetalert2';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  RevealSection,
  StaggerGrid,
  StaggerItem,
} from '../components/MotionPrimitives';
import { PortalHeader } from '../components/PortalHeader';
import { SupportFooter } from '../components/SupportFooter';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { sanitizePhoneInput } from '../utils/bengaliText';

interface TraineeStatsSummary {
  totalSelected: number;
  totalInTraining: number;
  totalCertified: number;
  totalPlaced: number;
  totalJobReady: number;
  courseCounts: Array<{ courseName: string; count: number }>;
}

const EMPTY_STATS: TraineeStatsSummary = {
  totalSelected: 0,
  totalInTraining: 0,
  totalCertified: 0,
  totalPlaced: 0,
  totalJobReady: 0,
  courseCounts: [],
};

interface TraineesPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function TraineesPage({ currentPath, onNavigate }: TraineesPageProps) {
  const settings = useSiteSettings();
  const [stats, setStats] = useState<TraineeStatsSummary>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);

  // Career profile self-update modal (strictly verified by Roll + Mobile)
  const [showCareerModal, setShowCareerModal] = useState(false);
  const [careerRoll, setCareerRoll] = useState('');
  const [careerMobile, setCareerMobile] = useState('');
  const [careerReady, setCareerReady] = useState(true);
  const [careerArea, setCareerArea] = useState('');
  const [careerSkills, setCareerSkills] = useState('');
  const [savingCareer, setSavingCareer] = useState(false);

  async function fetchTraineeStats() {
    setLoading(true);
    try {
      const res = await fetch('/api/trainees');
      const data = (await res.json()) as { stats?: TraineeStatsSummary };
      if (data.stats) setStats(data.stats);
    } catch {
      // Silent fallback
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchTraineeStats();
  }, []);

  async function handleSaveCareerProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingCareer(true);
    try {
      const res = await fetch('/api/trainees/career-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: careerRoll.trim(),
          mobile: careerMobile.replace(/[^0-9]/g, ''),
          jobReady: careerReady,
          preferredWorkArea: careerArea.trim(),
          skillsSummary: careerSkills.trim(),
        }),
      });
      const json = (await res.json()) as { status: string; message?: string };
      if (res.ok && json.status === 'success') {
        setShowCareerModal(false);
        await fetchTraineeStats();
        await Swal.fire({
          icon: 'success',
          title: 'প্রোফাইল আপডেট হয়েছে',
          text: 'আপনার দক্ষতা ও চাকরির প্রাপ্যতা তথ্য সংরক্ষিত হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'যাচাই ব্যর্থ',
          text: json.message || 'রোল ও মোবাইল নম্বর সঠিক নয়।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingCareer(false);
    }
  }

  return (
    <>
      <PortalHeader currentPath={currentPath} onNavigate={onNavigate} />

      <main className="portal-container">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, ease: EASE_SMOOTH }}
          className="intro flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <h1>প্রশিক্ষণার্থী পরিসংখ্যান ও ক্যারিয়ার সেবা</h1>
            <p>
              {settings.instituteNameBn}-এর প্রশিক্ষণার্থীদের গোপনীয়তা সুরক্ষিত রাখতে ব্যক্তিগত তথ্য পাবলিক পোর্টালে প্রদর্শন করা হয় না
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setShowCareerModal(true)}
              className="btn-apply whitespace-nowrap shrink-0 text-sm py-2.5 px-4"
            >
              <i className="bi bi-person-gear" aria-hidden="true"></i> ক্যারিয়ার প্রোফাইল আপডেট
            </button>
          </div>
        </motion.section>

        {/* Anonymous Aggregate Summary Cards */}
        <section>
          <StaggerGrid className="grid grid-cols-2 lg:grid-cols-5 gap-3.5" stagger={0.06}>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">মোট নির্বাচিত</p>
              <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                {loading ? '—' : <AnimatedNumber value={stats.totalSelected} suffix=" জন" />}
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">প্রশিক্ষণরত</p>
              <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
                {loading ? '—' : <AnimatedNumber value={stats.totalInTraining} suffix=" জন" />}
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">উত্তীর্ণ ও সনদপ্রাপ্ত</p>
              <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
                {loading ? '—' : <AnimatedNumber value={stats.totalCertified} suffix=" জন" />}
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl p-4 card-hover-lift">
              <p className="text-xs font-semibold text-[var(--muted)]">চাকরিতে নিযুক্ত</p>
              <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
                {loading ? '—' : <AnimatedNumber value={stats.totalPlaced} suffix=" জন" />}
              </p>
            </StaggerItem>
            <StaggerItem className="bg-white border border-[var(--line)] rounded-2xl p-4 card-hover-lift col-span-2 lg:col-span-1">
              <p className="text-xs font-semibold text-[var(--muted)]">চাকরি-প্রস্তুত পুল</p>
              <p className="text-2xl font-extrabold text-[#1d4ed8] tabular-nums mt-1">
                {loading ? '—' : <AnimatedNumber value={stats.totalJobReady} suffix=" জন" />}
              </p>
            </StaggerItem>
          </StaggerGrid>
        </section>

        {/* Privacy Protection Notice & Self-Service Hub */}
        <RevealSection>
          <section className="card-box space-y-5">
            <div className="flex flex-col md:flex-row md:items-center gap-4 border border-[#c5dfd2] bg-[#f8fcfa] rounded-2xl p-5">
              <div className="w-12 h-12 rounded-2xl bg-[var(--green-900)] text-white grid place-items-center shrink-0">
                <i className="bi bi-shield-check text-2xl" aria-hidden="true"></i>
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--green-900)]">
                  প্রশিক্ষণার্থীর ব্যক্তিগত তথ্য সুরক্ষিত রয়েছে
                </h2>
                <p className="text-xs sm:text-sm text-[#364940] leading-relaxed">
                  নিরাপত্তা ও গোপনীয়তা নীতির অংশ হিসেবে কোনো প্রশিক্ষণার্থীর নাম, ছবি, ঠিকানা, মোবাইল নম্বর, জাতীয় পরিচয়পত্র বা ফলাফল পাবলিক পোর্টালে তালিকা আকারে দেখানো হয় না। কেবলমাত্র সংশ্লিষ্ট প্রশিক্ষণার্থী নিজস্ব স্টুডেন্ট প্রোফাইলে লগইন করে অথবা রোল ও নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বর যাচাই করে নিজের তথ্য দেখতে পারবেন।
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <article className="border border-[var(--line)] rounded-2xl p-5 bg-[#fafbf9] flex flex-col justify-between gap-4 card-hover-lift">
                <div className="space-y-2">
                  <span className="w-10 h-10 rounded-xl bg-[var(--green-50)] text-[var(--green-900)] grid place-items-center">
                    <i className="bi bi-person-badge-fill text-lg" aria-hidden="true"></i>
                  </span>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">নিজস্ব স্টুডেন্ট প্রোফাইল</h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    লগইন করে আপনার নিজের সকল আবেদন, প্রবেশপত্র, পেমেন্ট, সনদপত্র ও চাকরির আবেদন নিরাপদে দেখুন।
                  </p>
                </div>
                <a
                  href="/profile"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/profile');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors"
                >
                  প্রোফাইলে লগইন করুন <i className="bi bi-arrow-right" aria-hidden="true"></i>
                </a>
              </article>

              <article className="border border-[var(--line)] rounded-2xl p-5 bg-[#fafbf9] flex flex-col justify-between gap-4 card-hover-lift">
                <div className="space-y-2">
                  <span className="w-10 h-10 rounded-xl bg-[#eaf3ff] text-[#1d4ed8] grid place-items-center">
                    <i className="bi bi-patch-check-fill text-lg" aria-hidden="true"></i>
                  </span>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">নিজস্ব ফলাফল ও সনদ যাচাই</h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    রোল ও নিবন্ধিত মোবাইল নম্বর দিয়ে নিজের ফলাফল অথবা সঠিক সনদ নম্বর দিয়ে সনদপত্রের সত্যতা যাচাই করুন।
                  </p>
                </div>
                <a
                  href="/support?tab=verify"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/support?tab=verify');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[#1d4ed8] text-[#1d4ed8] bg-white text-xs font-bold hover:bg-[#eaf3ff] transition-colors"
                >
                  যাচাই সেবায় যান <i className="bi bi-arrow-right" aria-hidden="true"></i>
                </a>
              </article>

              <article className="border border-[var(--line)] rounded-2xl p-5 bg-[#fafbf9] flex flex-col justify-between gap-4 card-hover-lift sm:col-span-2 lg:col-span-1">
                <div className="space-y-2">
                  <span className="w-10 h-10 rounded-xl bg-[#fff8e6] text-[#b45309] grid place-items-center">
                    <i className="bi bi-briefcase-fill text-lg" aria-hidden="true"></i>
                  </span>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">ক্যারিয়ার প্রাপ্যতা আপডেট</h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    নির্বাচিত প্রশিক্ষণার্থীরা রোল ও নিবন্ধিত মোবাইল নম্বর যাচাই করে নিজেদের দক্ষতা ও চাকরির প্রাপ্যতা আপডেট করতে পারবেন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCareerModal(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[var(--green-900)] text-[var(--green-900)] bg-white text-xs font-bold hover:bg-[var(--green-50)] transition-colors cursor-pointer"
                >
                  প্রোফাইল আপডেট করুন <i className="bi bi-pencil-square" aria-hidden="true"></i>
                </button>
              </article>
            </div>

            {stats.courseCounts.length > 0 && (
              <div className="pt-4 border-t border-[var(--line)] space-y-3">
                <h3 className="text-sm font-extrabold text-[var(--ink)]">
                  ট্রেডভিত্তিক নির্বাচিত প্রশিক্ষণার্থী সংখ্যা (বেনামী পরিসংখ্যান)
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {stats.courseCounts.map((item) => (
                    <div
                      key={item.courseName}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs"
                    >
                      <span className="font-semibold text-[var(--ink)] truncate">{item.courseName}</span>
                      <strong className="text-[var(--green-900)] tabular-nums whitespace-nowrap shrink-0">
                        {item.count} জন
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </RevealSection>

        <SupportFooter onNavigate={onNavigate} />
      </main>

      {/* Career Readiness Self-Update Modal */}
      <AnimatePresence>
      {showCareerModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">
                  প্রশিক্ষণার্থী ক্যারিয়ার প্রোফাইল আপডেট
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  রোল ও নিবন্ধিত মোবাইল নম্বর যাচাই করে চাকরির প্রাপ্যতা ও দক্ষতা সংরক্ষণ করুন
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setShowCareerModal(false)}
                className="w-9 h-9 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveCareerProfile(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="form-label" htmlFor="cRoll">
                    টিটিসি রোল নম্বর <span className="req">*</span>
                  </label>
                  <input
                    id="cRoll"
                    type="text"
                    required
                    placeholder="DBP-101"
                    className="form-control"
                    value={careerRoll}
                    onChange={(e) => setCareerRoll(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="cMobile">
                    নিবন্ধিত মোবাইল <span className="req">*</span>
                  </label>
                  <input
                    id="cMobile"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={16}
                    placeholder="01XXXXXXXXX"
                    className="form-control"
                    value={careerMobile}
                    onChange={(e) => setCareerMobile(sanitizePhoneInput(e.target.value))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label" htmlFor="cArea">
                  পছন্দের কর্মস্থল
                </label>
                <input
                  id="cArea"
                  type="text"
                  placeholder="যেমন: সিলেট / ঢাকা / বিদেশ"
                  className="form-control"
                  value={careerArea}
                  onChange={(e) => setCareerArea(e.target.value)}
                />
              </div>

              <div>
                <label className="form-label" htmlFor="cSkills">
                  অর্জিত দক্ষতা / লাইসেন্স / অভিজ্ঞতা
                </label>
                <textarea
                  id="cSkills"
                  rows={2}
                  placeholder="যেমন: লাইট ড্রাইভিং লাইসেন্স, ইঞ্জিন সার্ভিসিং..."
                  className="form-control"
                  value={careerSkills}
                  onChange={(e) => setCareerSkills(e.target.value)}
                />
              </div>

              <label className="agree mb-0" htmlFor="cReady">
                <input
                  id="cReady"
                  type="checkbox"
                  checked={careerReady}
                  onChange={(e) => setCareerReady(e.target.checked)}
                />
                <span>আমি বর্তমানে নতুন চাকরির সুযোগের জন্য প্রস্তুত</span>
              </label>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCareerModal(false)}
                  className="btn-outline w-auto px-5 cursor-pointer bg-white"
                >
                  বাতিল
                </button>
                <button type="submit" disabled={savingCareer} className="btn-submit-main text-sm py-3">
                  {savingCareer ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
}
