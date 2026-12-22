import { useState } from 'react';
import { DEFAULT_SITE_SETTINGS } from '../../data/defaultSettings';
import {
  THEME_FONT_OPTIONS,
  THEME_PRESETS,
  applySiteThemeToDocument,
  sanitizeHexColor,
} from '../../utils/themeEngine';
import type { SiteSettings } from '../../types';

interface AdminThemeControlSectionProps {
  settingsForm: SiteSettings;
  savingSettings: boolean;
  onChange: (next: SiteSettings) => void;
}

type ColorFieldKey =
  | 'themePrimaryColor'
  | 'themeSecondaryColor'
  | 'themeAccentColor'
  | 'themeAccentBrightColor'
  | 'themeAccentDarkColor'
  | 'themeHeroStartColor'
  | 'themeHeroEndColor'
  | 'themeSoftBgColor'
  | 'themePageBgColor'
  | 'themeCardBgColor'
  | 'themeTextColor'
  | 'themeMutedTextColor'
  | 'themeBorderColor';

const COLOR_FIELDS: Array<{ key: ColorFieldKey; label: string; group: 'brand' | 'surface' }> = [
  { key: 'themePrimaryColor', label: 'প্রাইমারি কালার (হেডার/বাটন)', group: 'brand' },
  { key: 'themeSecondaryColor', label: 'সেকেন্ডারি কালার (অ্যাকসেন্ট)', group: 'brand' },
  { key: 'themeAccentColor', label: 'হাইলাইট / CTA বাটন কালার', group: 'brand' },
  { key: 'themeAccentBrightColor', label: 'CTA উজ্জ্বল গ্রেডিয়েন্ট', group: 'brand' },
  { key: 'themeAccentDarkColor', label: 'CTA গাঢ় গ্রেডিয়েন্ট', group: 'brand' },
  { key: 'themeHeroStartColor', label: 'হিরো ব্যানার শুরু', group: 'brand' },
  { key: 'themeHeroEndColor', label: 'হিরো ব্যানার শেষ', group: 'brand' },
  { key: 'themePageBgColor', label: 'পেজ ব্যাকগ্রাউন্ড', group: 'surface' },
  { key: 'themeCardBgColor', label: 'কার্ড ব্যাকগ্রাউন্ড', group: 'surface' },
  { key: 'themeSoftBgColor', label: 'হালকা হাইলাইট ব্যাকগ্রাউন্ড', group: 'surface' },
  { key: 'themeTextColor', label: 'মূল লেখার কালার', group: 'surface' },
  { key: 'themeMutedTextColor', label: 'হালকা লেখার কালার', group: 'surface' },
  { key: 'themeBorderColor', label: 'বর্ডার / লাইন কালার', group: 'surface' },
];

const VISIBILITY_TOGGLES: Array<{
  key:
    | 'showHeroSection'
    | 'showNoticesSection'
    | 'showCoursesSection'
    | 'showResultsSection'
    | 'showFacultySection'
    | 'showJobsSection'
    | 'showFaqSection';
  label: string;
  desc: string;
}> = [
  { key: 'showHeroSection', label: 'হিরো ব্যানার সেকশন', desc: 'হোম পেজের উপরের প্রধান ব্যানার ও বাটন' },
  { key: 'showNoticesSection', label: 'নোটিশ বোর্ড', desc: 'জরুরি ও সাম্প্রতিক নোটিশ তালিকা' },
  { key: 'showCoursesSection', label: 'কোর্স ও ব্যাচ তালিকা', desc: 'চলমান প্রশিক্ষণ কোর্স ও তুলনা টুল' },
  { key: 'showResultsSection', label: 'ফলাফল বোর্ড', desc: 'ভর্তি ও কোর্স ফলাফল প্রিভিউ' },
  { key: 'showFacultySection', label: 'প্রশিক্ষকমণ্ডলী', desc: 'শিক্ষক ও প্রশিক্ষকদের পরিচিতি' },
  { key: 'showJobsSection', label: 'জব ও সার্কুলার', desc: 'সর্বশেষ নিয়োগ বিজ্ঞপ্তি ও চাকরি' },
  { key: 'showFaqSection', label: 'সাধারণ জিজ্ঞাসা (FAQ)', desc: 'ভর্তি ও কোর্স সংক্রান্ত প্রশ্নোত্তর' },
];

export function AdminThemeControlSection({
  settingsForm,
  savingSettings,
  onChange,
}: AdminThemeControlSectionProps) {
  const [activeTab, setActiveTab] = useState<'colors' | 'announcement' | 'content' | 'sections'>('colors');

  function updateAndPreview(patch: Partial<SiteSettings>) {
    const next = { ...settingsForm, ...patch };
    onChange(next);
    applySiteThemeToDocument(next);
  }

  function resetThemeColors() {
    updateAndPreview({
      themePrimaryColor: DEFAULT_SITE_SETTINGS.themePrimaryColor,
      themeSecondaryColor: DEFAULT_SITE_SETTINGS.themeSecondaryColor,
      themeAccentColor: DEFAULT_SITE_SETTINGS.themeAccentColor,
      themeAccentDarkColor: DEFAULT_SITE_SETTINGS.themeAccentDarkColor,
      themeAccentBrightColor: DEFAULT_SITE_SETTINGS.themeAccentBrightColor,
      themeSoftBgColor: DEFAULT_SITE_SETTINGS.themeSoftBgColor,
      themePageBgColor: DEFAULT_SITE_SETTINGS.themePageBgColor,
      themeCardBgColor: DEFAULT_SITE_SETTINGS.themeCardBgColor,
      themeTextColor: DEFAULT_SITE_SETTINGS.themeTextColor,
      themeMutedTextColor: DEFAULT_SITE_SETTINGS.themeMutedTextColor,
      themeBorderColor: DEFAULT_SITE_SETTINGS.themeBorderColor,
      themeHeroStartColor: DEFAULT_SITE_SETTINGS.themeHeroStartColor,
      themeHeroEndColor: DEFAULT_SITE_SETTINGS.themeHeroEndColor,
      themeCardRadius: DEFAULT_SITE_SETTINGS.themeCardRadius,
      themeFontFamily: DEFAULT_SITE_SETTINGS.themeFontFamily,
      themeFontSize: DEFAULT_SITE_SETTINGS.themeFontSize,
    });
  }

  return (
    <section className="card-box space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="card-heading flex items-center gap-2">
            <i className="bi bi-palette2 text-[var(--green-700)]" aria-hidden="true"></i>
            সম্পূর্ণ সাইট থিম, কালার ও কনটেন্ট স্টুডিও
          </h2>
          <p className="card-sub mb-0">
            যেকোনো কালার, ফন্ট, ব্যানার, অ্যানাউন্সমেন্ট বার, বাটনের লেখা এবং সেকশন অন/অফ এখান থেকে লাইভ পরিবর্তন করুন। পরিবর্তন সাথে সাথে প্রিভিউ হবে; স্থায়ীভাবে সব ডিভাইসে চালু রাখতে &ldquo;সকল পরিবর্তন সংরক্ষণ করুন&rdquo; চাপুন।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={resetThemeColors}
            className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer"
          >
            <i className="bi bi-arrow-counterclockwise mr-1" aria-hidden="true"></i>
            ডিফল্ট কালার
          </button>
          <button
            type="submit"
            disabled={savingSettings}
            className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
          >
            {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'সকল পরিবর্তন সংরক্ষণ করুন'}
          </button>
        </div>
      </div>

      {/* Inner Studio Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {(
          [
            { id: 'colors', icon: 'bi-palette-fill', label: 'কালার ও থিম' },
            { id: 'announcement', icon: 'bi-megaphone-fill', label: 'টপ ব্যানার ও নোটিশ' },
            { id: 'content', icon: 'bi-fonts', label: 'বাটন ও ফুটার লেখা' },
            { id: 'sections', icon: 'bi-layout-wtf', label: 'সেকশন অন/অফ' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                : 'bg-[var(--paper)] text-[var(--ink)] border-[var(--line)] hover:bg-white'
            }`}
          >
            <i className={`bi ${tab.icon}`} aria-hidden="true"></i>
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: COLORS, PRESETS & TYPOGRAPHY */}
      {activeTab === 'colors' && (
        <div className="space-y-5">
          {/* 1-Click Presets */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[var(--ink)]">এক-ক্লিকে থিম প্রিসেট</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const isActive =
                  settingsForm.themePrimaryColor?.toLowerCase() ===
                    preset.values.themePrimaryColor?.toLowerCase() &&
                  settingsForm.themeHeroEndColor?.toLowerCase() ===
                    preset.values.themeHeroEndColor?.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateAndPreview(preset.values)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[var(--green-900)] ring-2 ring-[var(--green-700)]/25 bg-[var(--green-50)]'
                        : 'border-[var(--line)] bg-white hover:bg-[var(--paper)]'
                    }`}
                  >
                    <div className="flex gap-1 mb-2">
                      {preset.preview.map((hex, i) => (
                        <span
                          key={i}
                          className="h-5 flex-1 rounded-md border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <p className="text-xs font-extrabold text-[var(--ink)]">{preset.nameBn}</p>
                    <p className="text-[10px] text-[var(--muted)] leading-tight mt-0.5">{preset.descBn}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Mini Preview */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: sanitizeHexColor(settingsForm.themePageBgColor, '#f3f7f5'),
              borderColor: sanitizeHexColor(settingsForm.themeBorderColor, '#d6e2dc'),
            }}
          >
            <div
              className="rounded-xl p-4 text-white flex flex-wrap items-center justify-between gap-3"
              style={{
                background: `linear-gradient(125deg, ${sanitizeHexColor(
                  settingsForm.themeHeroStartColor,
                  '#073b2d'
                )} 0%, ${sanitizeHexColor(
                  settingsForm.themeSecondaryColor,
                  '#0f766e'
                )} 48%, ${sanitizeHexColor(settingsForm.themeHeroEndColor, '#0b4f6c')} 100%)`,
                borderRadius: `${settingsForm.themeCardRadius ?? 16}px`,
              }}
            >
              <div>
                <p className="text-[11px] opacity-85 font-semibold">লাইভ প্রিভিউ ব্যানার</p>
                <p className="text-sm font-extrabold">{settingsForm.instituteNameBn}</p>
              </div>
              <span
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold text-[#1f1400]"
                style={{
                  background: `linear-gradient(135deg, ${sanitizeHexColor(
                    settingsForm.themeAccentBrightColor,
                    '#fbbf24'
                  )}, ${sanitizeHexColor(settingsForm.themeAccentColor, '#f59e0b')})`,
                }}
              >
                {settingsForm.heroPrimaryBtnText || 'অনলাইনে আবেদন করুন'}
              </span>
            </div>
            <div
              className="p-3 border flex items-center justify-between gap-3"
              style={{
                backgroundColor: sanitizeHexColor(settingsForm.themeCardBgColor, '#ffffff'),
                borderColor: sanitizeHexColor(settingsForm.themeBorderColor, '#d6e2dc'),
                borderRadius: `${settingsForm.themeCardRadius ?? 16}px`,
                color: sanitizeHexColor(settingsForm.themeTextColor, '#11211c'),
              }}
            >
              <div>
                <p className="text-xs font-bold">নমুনা কার্ড শিরোনাম</p>
                <p
                  className="text-[11px]"
                  style={{ color: sanitizeHexColor(settingsForm.themeMutedTextColor, '#50635c') }}
                >
                  সাইটের সব কার্ড, বাটন ও লেখা এই থিমে দেখা যাবে।
                </p>
              </div>
              <span
                className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                style={{
                  backgroundColor: sanitizeHexColor(settingsForm.themeSoftBgColor, '#e8f8f2'),
                  color: sanitizeHexColor(settingsForm.themePrimaryColor, '#0b4334'),
                }}
              >
                সক্রিয় ব্যাজ
              </span>
            </div>
          </div>

          {/* Color Pickers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold text-[var(--ink)]">ব্র্যান্ড ও হিরো কালার</h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {COLOR_FIELDS.filter((f) => f.group === 'brand').map((field) => {
                  const val = sanitizeHexColor(
                    settingsForm[field.key],
                    (DEFAULT_SITE_SETTINGS[field.key] as string) || '#0b4334'
                  );
                  return (
                    <div
                      key={field.key}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--line)] bg-white"
                    >
                      <input
                        type="color"
                        value={val.slice(0, 7)}
                        onChange={(e) => updateAndPreview({ [field.key]: e.target.value })}
                        className="w-9 h-9 rounded-lg border border-[var(--line)] cursor-pointer p-0.5 bg-transparent shrink-0"
                        aria-label={field.label}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[var(--ink)] truncate">{field.label}</p>
                        <input
                          type="text"
                          value={settingsForm[field.key] || val}
                          onChange={(e) => updateAndPreview({ [field.key]: e.target.value })}
                          className="w-full text-[11px] font-mono text-[var(--muted)] bg-transparent border-0 p-0 focus:outline-none"
                          maxLength={9}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold text-[var(--ink)]">ব্যাকগ্রাউন্ড, কার্ড ও টেক্সট কালার</h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {COLOR_FIELDS.filter((f) => f.group === 'surface').map((field) => {
                  const val = sanitizeHexColor(
                    settingsForm[field.key],
                    (DEFAULT_SITE_SETTINGS[field.key] as string) || '#ffffff'
                  );
                  return (
                    <div
                      key={field.key}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--line)] bg-white"
                    >
                      <input
                        type="color"
                        value={val.slice(0, 7)}
                        onChange={(e) => updateAndPreview({ [field.key]: e.target.value })}
                        className="w-9 h-9 rounded-lg border border-[var(--line)] cursor-pointer p-0.5 bg-transparent shrink-0"
                        aria-label={field.label}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[var(--ink)] truncate">{field.label}</p>
                        <input
                          type="text"
                          value={settingsForm[field.key] || val}
                          onChange={(e) => updateAndPreview({ [field.key]: e.target.value })}
                          className="w-full text-[11px] font-mono text-[var(--muted)] bg-transparent border-0 p-0 focus:outline-none"
                          maxLength={9}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Typography & Radius */}
          <div className="grid sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]">
            <div>
              <label className="form-label text-xs" htmlFor="themeFontSelect">
                সাইটের ফন্ট স্টাইল
              </label>
              <select
                id="themeFontSelect"
                className="form-select min-h-[42px] text-xs"
                value={settingsForm.themeFontFamily || 'Anek Bangla'}
                onChange={(e) => updateAndPreview({ themeFontFamily: e.target.value })}
              >
                {THEME_FONT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="themeFontSizeRange">
                ফন্ট সাইজ: <span className="font-extrabold">{settingsForm.themeFontSize ?? 15}px</span>
              </label>
              <input
                id="themeFontSizeRange"
                type="range"
                min={13}
                max={18}
                step={1}
                value={settingsForm.themeFontSize ?? 15}
                onChange={(e) => updateAndPreview({ themeFontSize: Number(e.target.value) })}
                className="w-full mt-2 accent-[var(--green-900)]"
              />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="themeRadiusRange">
                কার্ড কর্নার রাউন্ড: <span className="font-extrabold">{settingsForm.themeCardRadius ?? 16}px</span>
              </label>
              <input
                id="themeRadiusRange"
                type="range"
                min={4}
                max={28}
                step={2}
                value={settingsForm.themeCardRadius ?? 16}
                onChange={(e) => updateAndPreview({ themeCardRadius: Number(e.target.value) })}
                className="w-full mt-2 accent-[var(--green-900)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TOP ANNOUNCEMENT BANNER */}
      {activeTab === 'announcement' && (
        <div className="space-y-4">
          <label className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settingsForm.announcementEnabled)}
              onChange={(e) => updateAndPreview({ announcementEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--green-900)]"
            />
            <div>
              <strong className="block text-sm text-[var(--ink)]">
                সাইটের একদম উপরে অ্যানাউন্সমেন্ট ব্যানার দেখান
              </strong>
              <span className="text-xs text-[var(--muted)]">
                জরুরি ভর্তি ঘোষণা, ছুটির খবর বা বিশেষ অফার সব পেজের উপরে প্রদর্শিত হবে।
              </span>
            </div>
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="form-label" htmlFor="stAnnText">
                ব্যানারের লেখা
              </label>
              <input
                id="stAnnText"
                type="text"
                className="form-control"
                placeholder="যেমন: ২০২৭ সেশনের ভর্তি আবেদন চলছে — শেষ তারিখ ২৮ ফেব্রুয়ারি!"
                value={settingsForm.announcementText || ''}
                onChange={(e) => updateAndPreview({ announcementText: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="stAnnLink">
                ক্লিক করলে কোথায় যাবে (ঐচ্ছিক URL)
              </label>
              <input
                id="stAnnLink"
                type="text"
                className="form-control"
                placeholder="/apply বা /results"
                value={settingsForm.announcementLink || ''}
                onChange={(e) => updateAndPreview({ announcementLink: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label text-xs" htmlFor="stAnnBg">
                  ব্যাকগ্রাউন্ড কালার
                </label>
                <input
                  id="stAnnBg"
                  type="color"
                  className="w-full h-11 rounded-xl border border-[var(--line)] cursor-pointer p-1 bg-white"
                  value={sanitizeHexColor(settingsForm.announcementBgColor, '#0b4334').slice(0, 7)}
                  onChange={(e) => updateAndPreview({ announcementBgColor: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label text-xs" htmlFor="stAnnFg">
                  লেখার কালার
                </label>
                <input
                  id="stAnnFg"
                  type="color"
                  className="w-full h-11 rounded-xl border border-[var(--line)] cursor-pointer p-1 bg-white"
                  value={sanitizeHexColor(settingsForm.announcementTextColor, '#ffffff').slice(0, 7)}
                  onChange={(e) => updateAndPreview({ announcementTextColor: e.target.value })}
                />
              </div>
            </div>
          </div>

          {settingsForm.announcementText && (
            <div
              className="rounded-xl px-4 py-2.5 text-center text-xs font-bold"
              style={{
                backgroundColor: sanitizeHexColor(settingsForm.announcementBgColor, '#0b4334'),
                color: sanitizeHexColor(settingsForm.announcementTextColor, '#ffffff'),
              }}
            >
              প্রিভিউ: {settingsForm.announcementText}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BUTTON LABELS & FOOTER */}
      {activeTab === 'content' && (
        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="form-label" htmlFor="stHeroBtn1">
              হিরো প্রধান বাটনের লেখা
            </label>
            <input
              id="stHeroBtn1"
              type="text"
              className="form-control"
              value={settingsForm.heroPrimaryBtnText || ''}
              onChange={(e) => updateAndPreview({ heroPrimaryBtnText: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="stHeroBtn2">
              হিরো ২য় বাটন (প্রোফাইল)
            </label>
            <input
              id="stHeroBtn2"
              type="text"
              className="form-control"
              value={settingsForm.heroSecondaryBtnText || ''}
              onChange={(e) => updateAndPreview({ heroSecondaryBtnText: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="stHeroBtn3">
              হিরো ৩য় বাটন (ফলাফল)
            </label>
            <input
              id="stHeroBtn3"
              type="text"
              className="form-control"
              value={settingsForm.heroResultsBtnText || ''}
              onChange={(e) => updateAndPreview({ heroResultsBtnText: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="stHeroBtn4">
              হিরো ৪র্থ বাটন (জব)
            </label>
            <input
              id="stHeroBtn4"
              type="text"
              className="form-control"
              value={settingsForm.heroJobsBtnText || ''}
              onChange={(e) => updateAndPreview({ heroJobsBtnText: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="stSupEmail">
              অফিসিয়াল ইমেইল (ফুটার)
            </label>
            <input
              id="stSupEmail"
              type="email"
              className="form-control"
              placeholder="info@fenchuganjttc.gov.bd"
              value={settingsForm.supportEmail || ''}
              onChange={(e) => updateAndPreview({ supportEmail: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="stFooterCopy">
              কাস্টম কপিরাইট / ফুটার ক্রেডিট
            </label>
            <input
              id="stFooterCopy"
              type="text"
              className="form-control"
              placeholder="© ২০২৭ ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র"
              value={settingsForm.footerCopyrightText || ''}
              onChange={(e) => updateAndPreview({ footerCopyrightText: e.target.value })}
            />
          </div>
        </div>
      )}

      {/* TAB 4: SECTION VISIBILITY */}
      {activeTab === 'sections' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {VISIBILITY_TOGGLES.map((item) => {
            const checked = settingsForm[item.key] !== false;
            return (
              <label
                key={item.key}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  checked
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-[var(--line)] bg-[var(--paper)] opacity-80'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => updateAndPreview({ [item.key]: e.target.checked })}
                  className="mt-1 w-4 h-4 accent-[var(--green-900)]"
                />
                <span>
                  <strong className="block text-xs text-[var(--ink)]">{item.label}</strong>
                  <span className="text-[11px] text-[var(--muted)]">{item.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      )}
    </section>
  );
}
