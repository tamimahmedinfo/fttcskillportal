import {
  PDF_DOCUMENT_SETTING_FIELDS,
  PDF_TEMPLATES,
  resolveSettingTemplate,
  type PdfTemplateMeta,
} from '../../data/pdfTemplates';
import type { PdfTemplateId, SiteSettings } from '../../types';

interface AdminPdfTemplatesSectionProps {
  settingsForm: SiteSettings;
  savingSettings: boolean;
  onChange: (next: SiteSettings) => void;
}

function MiniTemplatePreview({ tpl }: { tpl: PdfTemplateMeta }) {
  return (
    <div
      className="w-full h-24 rounded-lg bg-white overflow-hidden flex flex-col justify-between p-1.5"
      style={{
        border:
          tpl.borderStyle === 'double'
            ? `3px double ${tpl.primary}`
            : tpl.borderStyle === 'ornate'
              ? `2px solid ${tpl.primary}`
              : tpl.borderStyle === 'mono'
                ? '1.5px solid #111111'
                : `1.5px solid ${tpl.tableBorder}`,
      }}
      aria-hidden="true"
    >
      {/* Mini header */}
      <div
        className="rounded-[3px] px-1.5 py-1 flex items-center justify-between gap-1"
        style={{
          background:
            tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
              ? tpl.primary
              : tpl.tintBg,
          borderBottom: `2px solid ${tpl.accent}`,
        }}
      >
        <div
          className="w-3 h-3 rounded-full shrink-0"
          style={{
            background:
              tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                ? tpl.accent
                : tpl.primary,
          }}
        />
        <div className="flex-1 space-y-0.5">
          <div
            className="h-1.5 w-3/4 mx-auto rounded-full"
            style={{
              background:
                tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                  ? '#ffffff'
                  : tpl.primary,
            }}
          />
          <div
            className="h-1 w-1/2 mx-auto rounded-full opacity-60"
            style={{
              background:
                tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                  ? '#e2e8f0'
                  : tpl.secondary,
            }}
          />
        </div>
        <div
          className="w-3 h-3.5 rounded-[2px] shrink-0 bg-white"
          style={{ border: `1px solid ${tpl.primary}` }}
        />
      </div>

      {/* Mini table rows */}
      <div className="space-y-1 px-0.5 my-1">
        <div className="grid grid-cols-3 gap-0.5">
          <div className="h-2 rounded-[2px]" style={{ background: tpl.tableHeaderBg }} />
          <div className="h-2 col-span-2 rounded-[2px] bg-[#f1f5f9]" />
        </div>
        <div className="grid grid-cols-3 gap-0.5">
          <div className="h-2 rounded-[2px]" style={{ background: tpl.tableHeaderBg }} />
          <div className="h-2 col-span-2 rounded-[2px] bg-[#f8fafc]" />
        </div>
      </div>

      {/* Mini footer */}
      <div className="flex items-center justify-between pt-0.5 border-t border-[#e2e8f0]">
        <div className="h-1 w-8 rounded-full bg-[#94a3b8]" />
        <div
          className="px-1.5 py-0.5 rounded-[2px] text-[7px] font-extrabold leading-none"
          style={{
            border: `1px solid ${tpl.rollBorder}`,
            color: tpl.rollText,
          }}
        >
          ROLL
        </div>
        <div className="h-2.5 w-2.5 rounded-[2px] bg-[#1e293b]/80" />
      </div>
    </div>
  );
}

export function AdminPdfTemplatesSection({
  settingsForm,
  savingSettings,
  onChange,
}: AdminPdfTemplatesSectionProps) {
  function applyToAll(templateId: PdfTemplateId) {
    onChange({
      ...settingsForm,
      admitCardTemplate: templateId,
      applicationFormTemplate: templateId,
      transcriptTemplate: templateId,
      resultNoticeTemplate: templateId,
      idCardTemplate: templateId,
      attendanceSheetTemplate: templateId,
      jobApplicationTemplate: templateId,
      jobCircularTemplate: templateId,
    });
  }

  return (
    <section className="card-box space-y-5 overflow-hidden relative">
      <div
        className="rainbow-divider -mx-[18px] -mt-5 sm:-mx-6 sm:-mt-6 mb-1"
        aria-hidden="true"
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="card-heading">
            PDF ও প্রিন্ট ডকুমেন্ট টেমপ্লেট সেটিংস (সকল ফরম ও প্রবেশপত্র)
          </h3>
          <p className="card-sub mb-0">
            প্রবেশপত্র, আবেদন ফরম, নম্বরপত্র, ফলাফল শীট, আইডি কার্ড, হাজিরা শীট ও চাকরির PDF-এর জন্য আলাদা আলাদা ডিজাইন টেমপ্লেট নির্ধারণ করুন
          </p>
        </div>
        <button
          type="submit"
          disabled={savingSettings}
          className="px-5 py-2.5 rounded-xl btn-vibrant-emerald text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
        >
          <i className="bi bi-check2-circle mr-1.5" aria-hidden="true"></i>
          {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'টেমপ্লেট সেটিংস সংরক্ষণ করুন'}
        </button>
      </div>

      {/* 5 Available Theme Gallery with Apply-All Button */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold text-[var(--ink)]">
          উপলব্ধ ৫টি প্রফেশনাল PDF থিম (এক ক্লিকে সবগুলোতে প্রয়োগ করুন)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {PDF_TEMPLATES.map((tpl) => {
            const allUsingThis = PDF_DOCUMENT_SETTING_FIELDS.every(
              (f) => resolveSettingTemplate(settingsForm, f.key) === tpl.id
            );
            return (
              <div
                key={tpl.id}
                className={`rounded-2xl border p-3 bg-[#fafcfb] space-y-2.5 transition-all card-hover-lift ${
                  allUsingThis
                    ? 'border-[var(--teal-700)] ring-2 ring-[#0f766e]/20 bg-white'
                    : 'border-[var(--line)]'
                }`}
              >
                <MiniTemplatePreview tpl={tpl} />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: tpl.swatchGradient }}
                      aria-hidden="true"
                    />
                    <p className="text-xs font-extrabold text-[var(--ink)] truncate">
                      {tpl.nameBn}
                    </p>
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-snug">
                    {tpl.taglineBn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => applyToAll(tpl.id)}
                  className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    allUsingThis
                      ? 'bg-[#e8f8f2] text-[#0b4334] border-[#8ed7bc]'
                      : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[#f0f7f4]'
                  }`}
                >
                  {allUsingThis ? 'সবগুলোতে সক্রিয়' : 'সব ডকুমেন্টে প্রয়োগ করুন'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Document Template Assignment Grid */}
      <div className="pt-3 border-t border-[var(--line)] space-y-3">
        <p className="text-xs font-extrabold text-[var(--ink)]">
          প্রতিটি PDF ডকুমেন্টের জন্য আলাদা ডিফল্ট টেমপ্লেট নির্ধারণ করুন
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {PDF_DOCUMENT_SETTING_FIELDS.map((field) => {
            const currentId = resolveSettingTemplate(settingsForm, field.key);
            const currentTpl =
              PDF_TEMPLATES.find((t) => t.id === currentId) || PDF_TEMPLATES[0];
            return (
              <div
                key={field.key}
                className="rounded-xl border border-[var(--line)] bg-white p-3.5 space-y-2.5 shadow-[0_2px_8px_rgba(11,67,52,0.03)]"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="w-8 h-8 rounded-lg grid place-items-center shrink-0 text-white"
                    style={{ background: currentTpl.swatchGradient }}
                  >
                    <i className={`bi ${field.icon} text-sm`} aria-hidden="true"></i>
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">
                      {field.labelBn}
                    </p>
                    <p className="text-[10.5px] text-[var(--muted)] leading-snug mt-0.5">
                      {field.descBn}
                    </p>
                  </div>
                </div>
                <select
                  aria-label={field.labelBn}
                  value={currentId}
                  onChange={(e) =>
                    onChange({
                      ...settingsForm,
                      [field.key]: e.target.value as PdfTemplateId,
                    })
                  }
                  className="form-select py-2 text-xs min-h-0"
                >
                  {PDF_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.nameBn} ({tpl.nameEn})
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-[var(--muted)]">
          পরামর্শ: এখানে সংরক্ষণ করার পর ডাউনলোড পেজ ও অ্যাডমিন প্রিন্ট প্যানেলগুলোতে স্বয়ংক্রিয়ভাবে এই টেমপ্লেট চালু হবে। প্রয়োজনে ব্যবহারকারীরা প্রিন্টের সময় প্রিভিউ বার থেকেও অস্থায়ীভাবে টেমপ্লেট বদলে নিতে পারবেন।
        </p>
      </div>
    </section>
  );
}
