import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { EASE_SMOOTH } from './MotionPrimitives';
import { getSafeInitials } from '../utils/bengaliText';
import { sanitizeExternalUrl } from '../data/trainerScope';
import type { PublicFacultyMember } from '../types';

interface FacultyProfileModalProps {
  member: PublicFacultyMember;
  onClose: () => void;
  onNavigate?: (path: string) => void;
  isPreview?: boolean;
}

export function FacultyProfileModal({
  member,
  onClose,
  onNavigate,
  isPreview = false,
}: FacultyProfileModalProps) {
  const [photoBroken, setPhotoBroken] = useState(false);

  useEffect(() => {
    setPhotoBroken(false);
  }, [member.id, member.photoData]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const showPhoto = Boolean(member.photoData) && !photoBroken;
  const isActive = member.status === 'কর্মরত';
  const linkedinUrl = sanitizeExternalUrl(member.socialLinks?.linkedin);
  const facebookUrl = sanitizeExternalUrl(member.socialLinks?.facebook);
  const portfolioUrl = sanitizeExternalUrl(member.socialLinks?.portfolio);
  const youtubeUrl = sanitizeExternalUrl(member.socialLinks?.youtube);
  const hasSocial = Boolean(linkedinUrl || facebookUrl || portfolioUrl || youtubeUrl);

  const skills = member.skills || [];
  const certifications = member.certifications || [];
  const education = member.educationHistory || [];
  const experience = member.experienceHistory || [];
  const achievements = member.achievements || [];
  const languages = member.languages || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="faculty-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_SMOOTH }}
        className="bg-white border border-[var(--line)] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Rich Profile Header */}
        <div className="bg-[linear-gradient(125deg,#073b2d_0%,#0f766e_58%,#0c4a6e_100%)] text-white p-5 sm:p-6 relative rounded-t-2xl">
          {isPreview && (
            <span className="inline-block mb-3 px-2.5 py-0.5 rounded-md bg-[var(--amber)] text-[#2a1d00] text-[11px] font-extrabold">
              পাবলিক ডিরেক্টরি প্রিভিউ
            </span>
          )}
          <button
            type="button"
            aria-label="বন্ধ করুন"
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 flex items-center justify-center cursor-pointer transition-colors"
          >
            <i className="bi bi-x-lg text-sm" aria-hidden="true"></i>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pr-10">
            {showPhoto ? (
              <img
                src={member.photoData}
                alt={member.nameBn}
                referrerPolicy="no-referrer"
                onError={() => setPhotoBroken(true)}
                className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl object-cover border-2 border-white/40 shrink-0 bg-white shadow-md"
              />
            ) : (
              <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl bg-white/15 border-2 border-white/35 text-white font-extrabold text-2xl flex items-center justify-center shrink-0">
                {getSafeInitials(member.nameBn)}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold border ${
                    isActive
                      ? 'bg-emerald-500/20 text-emerald-100 border-emerald-300/40'
                      : 'bg-amber-400/20 text-amber-100 border-amber-300/40'
                  }`}
                >
                  {member.status}
                </span>
                {member.employeeId && (
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-white/15 text-white/95 tabular-nums border border-white/20">
                    আইডি: {member.employeeId}
                  </span>
                )}
              </div>
              <h3
                id="faculty-modal-title"
                className="text-xl sm:text-2xl font-extrabold leading-snug"
              >
                {member.nameBn}
              </h3>
              {member.nameEn && member.nameEn !== member.nameBn && (
                <p className="text-xs sm:text-sm text-emerald-100/90 font-medium">
                  {member.nameEn}
                </p>
              )}
              <p className="text-sm font-bold text-[#fbd067]">
                {member.designation} · {member.department}
              </p>
              {member.specialization && (
                <p className="text-xs text-white/90 leading-relaxed pt-0.5">
                  <i className="bi bi-stars mr-1.5 text-[#fbd067]" aria-hidden="true"></i>
                  {member.specialization}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 space-y-6">
          {/* Key Info Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#fafbf9] border border-[var(--line)] space-y-0.5">
              <span className="text-[11px] font-semibold text-[var(--muted)] flex items-center gap-1.5">
                <i className="bi bi-building" aria-hidden="true"></i> বিভাগ / ট্রেড
              </span>
              <strong className="text-[var(--ink)] block leading-snug">{member.department}</strong>
            </div>

            {member.joiningDate && (
              <div className="p-3 rounded-xl bg-[#fafbf9] border border-[var(--line)] space-y-0.5">
                <span className="text-[11px] font-semibold text-[var(--muted)] flex items-center gap-1.5">
                  <i className="bi bi-calendar-check" aria-hidden="true"></i> যোগদানের তারিখ
                </span>
                <strong className="text-[var(--ink)] block tabular-nums">
                  {member.joiningDate}
                </strong>
              </div>
            )}

            {member.officeRoom && (
              <div className="p-3 rounded-xl bg-[#fafbf9] border border-[var(--line)] space-y-0.5">
                <span className="text-[11px] font-semibold text-[var(--muted)] flex items-center gap-1.5">
                  <i className="bi bi-geo-alt" aria-hidden="true"></i> কক্ষ / ওয়ার্কশপ
                </span>
                <strong className="text-[var(--ink)] block leading-snug">
                  {member.officeRoom}
                </strong>
              </div>
            )}

            {member.officeHours && (
              <div className="p-3 rounded-xl bg-[#fafbf9] border border-[var(--line)] space-y-0.5 sm:col-span-2 lg:col-span-2">
                <span className="text-[11px] font-semibold text-[var(--muted)] flex items-center gap-1.5">
                  <i className="bi bi-clock" aria-hidden="true"></i> সাক্ষাৎ ও পরামর্শের সময়
                </span>
                <strong className="text-[var(--ink)] block leading-snug">
                  {member.officeHours}
                </strong>
              </div>
            )}

            {member.publicPhone && (
              <div className="p-3 rounded-xl bg-[#f4fbf7] border border-[#b6dfc7] space-y-0.5">
                <span className="text-[11px] font-semibold text-[var(--green-700)] flex items-center gap-1.5">
                  <i className="bi bi-telephone" aria-hidden="true"></i> যোগাযোগ নম্বর
                </span>
                <a
                  href={`tel:${member.publicPhone.replace(/[^0-9+]/g, '')}`}
                  className="font-extrabold text-[var(--green-900)] hover:underline block tabular-nums"
                >
                  {member.publicPhone}
                </a>
              </div>
            )}

            {member.publicEmail && (
              <div className="p-3 rounded-xl bg-[#f4fbf7] border border-[#b6dfc7] space-y-0.5 sm:col-span-2">
                <span className="text-[11px] font-semibold text-[var(--green-700)] flex items-center gap-1.5">
                  <i className="bi bi-envelope" aria-hidden="true"></i> ই-মেইল
                </span>
                <a
                  href={`mailto:${member.publicEmail}`}
                  className="font-extrabold text-[var(--green-900)] hover:underline block break-all"
                >
                  {member.publicEmail}
                </a>
              </div>
            )}
          </div>

          {/* Bio */}
          {member.bio && (
            <section className="space-y-1.5">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-person-lines-fill text-[var(--green-700)]" aria-hidden="true"></i>
                সংক্ষিপ্ত পরিচিতি
              </h4>
              <p className="text-sm text-[#3c4a42] leading-relaxed whitespace-pre-line">
                {member.bio}
              </p>
            </section>
          )}

          {/* Skills */}
          {skills.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-tools text-[var(--green-700)]" aria-hidden="true"></i>
                বিশেষ দক্ষতা ও প্রশিক্ষণ ক্ষেত্র
              </h4>
              <div className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-xs font-bold text-[var(--green-900)]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Education */}
          {(education.length > 0 || member.qualification) && (
            <section className="space-y-2.5">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-mortarboard-fill text-[var(--green-700)]" aria-hidden="true"></i>
                শিক্ষাগত যোগ্যতা
              </h4>
              {member.qualification && (
                <p className="text-xs font-bold text-[#2d3a34] bg-[#fafbf9] border border-[var(--line)] rounded-xl px-3.5 py-2.5">
                  {member.qualification}
                </p>
              )}
              {education.length > 0 && (
                <div className="space-y-2">
                  {education.map((edu, idx) => (
                    <div
                      key={`${edu.degree}-${idx}`}
                      className="p-3.5 rounded-xl border border-[var(--line)] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[var(--ink)]">{edu.degree}</p>
                        <p className="text-xs text-[var(--muted)] mt-0.5">{edu.institution}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                        {edu.year && (
                          <span className="px-2 py-0.5 rounded-md bg-[var(--paper)] border border-[var(--line)] font-bold text-[var(--ink)]">
                            {edu.year}
                          </span>
                        )}
                        {edu.result && (
                          <span className="px-2 py-0.5 rounded-md bg-[var(--ok-bg)] border border-[#b6dfc7] font-bold text-[var(--ok)]">
                            {edu.result}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Work Experience */}
          {experience.length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-briefcase-fill text-[var(--green-700)]" aria-hidden="true"></i>
                কর্মঅভিজ্ঞতা ও পেশাগত ইতিহাস
              </h4>
              <div className="space-y-2.5">
                {experience.map((exp, idx) => (
                  <div
                    key={`${exp.role}-${idx}`}
                    className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-[var(--ink)]">{exp.role}</p>
                      {exp.duration && (
                        <span className="px-2.5 py-0.5 rounded-md bg-white border border-[var(--line)] text-[11px] font-bold text-[var(--green-700)]">
                          {exp.duration}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[var(--green-700)]">
                      {exp.organization}
                    </p>
                    {exp.summary && (
                      <p className="text-xs text-[#4b584f] leading-relaxed pt-0.5">{exp.summary}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Certifications */}
          {certifications.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-patch-check-fill text-[var(--green-700)]" aria-hidden="true"></i>
                পেশাগত সনদ ও বিশেষ প্রশিক্ষণ
              </h4>
              <ul className="grid sm:grid-cols-2 gap-2">
                {certifications.map((cert) => (
                  <li
                    key={cert}
                    className="flex items-start gap-2 p-2.5 rounded-xl border border-[var(--line)] bg-[#f8fcfa] text-xs font-semibold text-[var(--ink)]"
                  >
                    <i
                      className="bi bi-check-circle-fill text-[var(--ok)] mt-0.5 shrink-0"
                      aria-hidden="true"
                    ></i>
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Achievements */}
          {achievements.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-trophy-fill text-[#b45309]" aria-hidden="true"></i>
                পুরস্কার, অর্জন ও বিশেষ অবদান
              </h4>
              <ul className="space-y-1.5">
                {achievements.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-xs sm:text-sm text-[#3c4a42] leading-relaxed"
                  >
                    <i
                      className="bi bi-star-fill text-[#d97706] mt-1 text-[11px] shrink-0"
                      aria-hidden="true"
                    ></i>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Research / Projects */}
          {member.researchOrProjects && (
            <section className="space-y-1.5">
              <h4 className="text-sm font-extrabold text-[var(--green-900)] flex items-center gap-2 border-b border-[var(--line)] pb-1.5">
                <i className="bi bi-journal-richtext text-[var(--green-700)]" aria-hidden="true"></i>
                গবেষণা, প্রকল্প ও প্রশিক্ষণ উপকরণ
              </h4>
              <p className="text-xs sm:text-sm text-[#3c4a42] leading-relaxed whitespace-pre-line bg-[#fafbf9] border border-[var(--line)] rounded-xl p-3.5">
                {member.researchOrProjects}
              </p>
            </section>
          )}

          {/* Languages & External Links */}
          {(languages.length > 0 || hasSocial) && (
            <div className="grid sm:grid-cols-2 gap-4 pt-1">
              {languages.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-extrabold text-[var(--green-900)] flex items-center gap-1.5">
                    <i className="bi bi-translate text-[var(--green-700)]" aria-hidden="true"></i>
                    ভাষাগত দক্ষতা
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {languages.map((lang) => (
                      <span
                        key={lang}
                        className="px-2.5 py-1 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-xs font-bold text-[var(--ink)]"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {hasSocial && (
                <section className="space-y-2">
                  <h4 className="text-xs font-extrabold text-[var(--green-900)] flex items-center gap-1.5">
                    <i className="bi bi-link-45deg text-[var(--green-700)]" aria-hidden="true"></i>
                    প্রোফাইল ও পোর্টফোলিও লিংক
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {linkedinUrl && (
                      <a
                        href={linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold hover:bg-sky-100"
                      >
                        <i className="bi bi-linkedin" aria-hidden="true"></i> LinkedIn
                      </a>
                    )}
                    {facebookUrl && (
                      <a
                        href={facebookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold hover:bg-blue-100"
                      >
                        <i className="bi bi-facebook" aria-hidden="true"></i> Facebook
                      </a>
                    )}
                    {youtubeUrl && (
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs font-bold hover:bg-red-100"
                      >
                        <i className="bi bi-youtube" aria-hidden="true"></i> YouTube
                      </a>
                    )}
                    {portfolioUrl && (
                      <a
                        href={portfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-[var(--ink)] text-xs font-bold hover:bg-[#eaeef0]"
                      >
                        <i className="bi bi-globe" aria-hidden="true"></i> ওয়েবসাইট
                      </a>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-[#fafbf9] border-t border-[var(--line)] rounded-b-2xl flex flex-wrap items-center justify-between gap-3">
          {!isPreview && onNavigate ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('/trainer');
              }}
              className="text-xs font-bold text-[var(--green-700)] hover:underline bg-transparent border-0 cursor-pointer flex items-center gap-1.5"
            >
              <i className="bi bi-person-badge-fill" aria-hidden="true"></i>
              আপনি কি এই প্রশিক্ষক? লগইন করে তথ্য আপডেট করুন
            </button>
          ) : (
            <span className="text-xs text-[var(--muted)]">
              সর্বশেষ হালনাগাদ: {member.updatedAt || '—'}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:bg-[var(--green-700)] transition-colors"
          >
            বন্ধ করুন
          </button>
        </div>
      </motion.div>
    </div>
  );
}
