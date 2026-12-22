import { useRef, useState } from 'react';
import Swal from 'sweetalert2';
import type { ReceiptDesignConfig, ReceiptTemplateStyle, SiteSettings } from '../../types';
import {
  BORDER_STYLE_OPTIONS,
  DEFAULT_RECEIPT_DESIGN,
  FONT_SCALE_OPTIONS,
  HEADER_BG_OPTIONS,
  LOGO_LAYOUT_OPTIONS,
  LOGO_SHAPE_OPTIONS,
  RECEIPT_TEMPLATE_LIST,
  RECEIPT_THEME_PRESETS,
  saveLocalReceiptDesign,
} from '../../utils/receiptDesign';
import { ReceiptSlipCanvas } from '../receipt/ReceiptSlipCanvas';

interface AdminReceiptDesignTabProps {
  token: string;
  settings: SiteSettings;
  design: ReceiptDesignConfig;
  onChangeDesign: (next: ReceiptDesignConfig) => void;
  onSettingsUpdated?: (updated: SiteSettings) => void;
}

const SAMPLE_ITEMS = [
  { id: 's1', title: 'ভর্তি ফি (Admission Fee)', qty: 1, unitPrice: 1200, lineTotal: 1200 },
  { id: 's2', title: 'আইডি কার্ড ও ল্যাব ফি', qty: 1, unitPrice: 300, lineTotal: 300 },
];

function safeColorInputHex(raw: string, fallback: string): string {
  const s = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

export function AdminReceiptDesignTab({
  token,
  settings,
  design,
  onChangeDesign,
  onSettingsUpdated,
}: AdminReceiptDesignTabProps) {
  const [saving, setSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState<'active' | 'dual' | 'thermal'>('active');
  const primaryInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryInputRef = useRef<HTMLInputElement | null>(null);

  function update(patch: Partial<ReceiptDesignConfig>) {
    onChangeDesign({ ...design, ...patch });
  }

  function handleLogoUpload(slot: 'primaryLogoUrl' | 'secondaryLogoUrl', file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/i.test(file.type)) {
      void Swal.fire({
        icon: 'warning',
        title: 'অসমর্থিত ফরম্যাট',
        text: 'PNG, JPG, WebP অথবা SVG লোগো আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইলটি অনেক বড়',
        text: 'সর্বোচ্চ ১.৫ মেগাবাইটের মধ্যে লোগো আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (slot === 'secondaryLogoUrl') {
        update({ secondaryLogoUrl: dataUrl, showSecondaryLogo: true });
      } else {
        update({ primaryLogoUrl: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDesign() {
    setSaving(true);
    try {
      saveLocalReceiptDesign(design);
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ receiptDesign: design }),
      });
      const json = (await res.json()) as { status?: string; settings?: SiteSettings; message?: string };
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'সার্ভারে সংরক্ষণ ব্যর্থ',
          text: json.message || 'ব্রাউজারে লোকালভাবে সেভ হয়েছে, তবে সার্ভারে সংরক্ষণ করা যায়নি।',
        });
        return;
      }
      if (json.settings) onSettingsUpdated?.(json.settings);
      await Swal.fire({
        icon: 'success',
        title: 'রশিদ ডিজাইন সংরক্ষিত হয়েছে!',
        text: 'নতুন টেমপ্লেট ও লোগো সেটিংস সকল রশিদ, পিকনিক প্যাক, ফাঁকা বই ও PDF প্রিন্টে প্রয়োগ হয়েছে।',
        timer: 2000,
        showConfirmButton: false,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDefault() {
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ডিফল্ট ডিজাইনে ফিরবেন?',
      text: 'সব কাস্টম রঙ, লোগো প্লেসমেন্ট ও টেক্সট প্রাথমিক অবস্থায় ফিরে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, রিসেট করুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#0c3b2e',
    });
    if (!confirm.isConfirmed) return;
    onChangeDesign({ ...DEFAULT_RECEIPT_DESIGN });
    saveLocalReceiptDesign({ ...DEFAULT_RECEIPT_DESIGN });
  }

  const effectivePreviewTemplate: ReceiptTemplateStyle =
    previewMode === 'dual' ? 'dual_copy' : previewMode === 'thermal' ? 'thermal' : design.defaultTemplate;

  return (
    <div className="grid xl:grid-cols-12 gap-4 items-start">
      {/* Left: Customization Controls */}
      <div className="xl:col-span-6 space-y-4 no-print">
        {/* 1. Theme Presets */}
        <section className="card-box space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                ১. রেডিমেড থিম প্রিসেট
              </h3>
              <p className="text-[11px] text-[var(--muted)]">
                এক ক্লিকে পুরো রশিদের রঙ, বর্ডার ও হেডার স্টাইল পরিবর্তন করুন
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleResetDefault()}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <i className="bi bi-arrow-counterclockwise mr-1" aria-hidden="true"></i>রিসেট
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {RECEIPT_THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => update(preset.patch)}
                className="text-left p-2.5 rounded-xl border border-[var(--line)] bg-white hover:border-[var(--green-700)] cursor-pointer transition-colors space-y-1"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                    style={{ backgroundColor: preset.patch.primaryColor }}
                  />
                  <span
                    className="w-3 h-3 rounded-full border border-black/10 shrink-0"
                    style={{ backgroundColor: preset.patch.accentColor }}
                  />
                </div>
                <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">{preset.name}</p>
                <p className="text-[10px] text-[var(--muted)] leading-tight">{preset.desc}</p>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Default Print Template */}
        <section className="card-box space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--green-900)]">
            ২. ডিফল্ট প্রিন্ট টেমপ্লেট নির্বাচন
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {RECEIPT_TEMPLATE_LIST.map((tpl) => {
              const active = design.defaultTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => update({ defaultTemplate: tpl.id })}
                  className={`text-left p-2.5 rounded-xl border cursor-pointer transition-colors space-y-1 ${
                    active
                      ? 'border-[var(--green-900)] bg-[var(--green-50)]'
                      : 'border-[var(--line)] bg-white hover:border-[var(--green-700)]'
                  }`}
                >
                  <i
                    className={`bi ${tpl.icon} text-base ${active ? 'text-[var(--green-900)]' : 'text-[var(--muted)]'}`}
                    aria-hidden="true"
                  ></i>
                  <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">{tpl.label}</p>
                  <p className="text-[10px] text-[var(--muted)] leading-tight">{tpl.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Logo Design Customizer */}
        <section className="card-box space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--green-900)]">
            ৩. লোগো ডিজাইন ও প্লেসমেন্ট কাস্টমাইজেশন
          </h3>

          <div className="grid sm:grid-cols-2 gap-3">
            {/* Primary Logo Slot */}
            <div className="p-3 rounded-xl border border-[var(--line)] bg-[#f8faf9] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--ink)]">প্রধান লোগো / সিল</span>
                {design.primaryLogoUrl && (
                  <button
                    type="button"
                    onClick={() => update({ primaryLogoUrl: '' })}
                    className="text-[10px] font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer hover:underline"
                  >
                    ডিফল্ট ব্যবহার করুন
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <img
                  src={design.primaryLogoUrl || settings.govtSealUrl || '/images/bd-seal.svg'}
                  alt="Primary Logo Preview"
                  className="w-12 h-12 object-contain bg-white border border-[var(--line)] p-1 shrink-0"
                  style={{ borderRadius: design.logoShape === 'circle' ? '9999px' : design.logoShape === 'rounded' ? '10px' : '2px' }}
                />
                <div className="space-y-1 min-w-0">
                  <input
                    ref={primaryInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      handleLogoUpload('primaryLogoUrl', e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => primaryInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-[11px] font-bold border-0 cursor-pointer"
                  >
                    <i className="bi bi-upload mr-1" aria-hidden="true"></i>আপলোড করুন
                  </button>
                  <div className="flex flex-wrap gap-1">
                    {settings.govtSealUrl && (
                      <button
                        type="button"
                        onClick={() => update({ primaryLogoUrl: settings.govtSealUrl })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[var(--line)] font-semibold cursor-pointer"
                      >
                        সরকারি সিল
                      </button>
                    )}
                    {settings.ttcLogoUrl && (
                      <button
                        type="button"
                        onClick={() => update({ primaryLogoUrl: settings.ttcLogoUrl })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[var(--line)] font-semibold cursor-pointer"
                      >
                        TTC লোগো
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Secondary Logo Slot */}
            <div className="p-3 rounded-xl border border-[var(--line)] bg-[#f8faf9] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showSecondaryLogo}
                    onChange={(e) => update({ showSecondaryLogo: e.target.checked })}
                    className="w-3.5 h-3.5 accent-[var(--green-900)]"
                  />
                  <span>দ্বিতীয় লোগো দেখান</span>
                </label>
                {design.secondaryLogoUrl && (
                  <button
                    type="button"
                    onClick={() => update({ secondaryLogoUrl: '' })}
                    className="text-[10px] font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer hover:underline"
                  >
                    মুছুন
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                {design.secondaryLogoUrl || settings.ttcLogoUrl || settings.projectLogoUrl ? (
                  <img
                    src={design.secondaryLogoUrl || settings.ttcLogoUrl || settings.projectLogoUrl}
                    alt="Secondary Logo Preview"
                    className="w-12 h-12 object-contain bg-white border border-[var(--line)] p-1 shrink-0"
                    style={{ borderRadius: design.logoShape === 'circle' ? '9999px' : design.logoShape === 'rounded' ? '10px' : '2px' }}
                  />
                ) : (
                  <div className="w-12 h-12 bg-white border border-dashed border-[var(--line)] rounded-lg grid place-items-center text-[10px] text-[var(--muted)] shrink-0">
                    নেই
                  </div>
                )}
                <div className="space-y-1 min-w-0">
                  <input
                    ref={secondaryInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      handleLogoUpload('secondaryLogoUrl', e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => secondaryInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[var(--green-900)] text-[var(--green-900)] text-[11px] font-bold cursor-pointer"
                  >
                    <i className="bi bi-image mr-1" aria-hidden="true"></i>আপলোড
                  </button>
                  <div className="flex flex-wrap gap-1">
                    {settings.projectLogoUrl && (
                      <button
                        type="button"
                        onClick={() => update({ secondaryLogoUrl: settings.projectLogoUrl, showSecondaryLogo: true })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[var(--line)] font-semibold cursor-pointer"
                      >
                        প্রজেক্ট লোগো
                      </button>
                    )}
                    {settings.ttcLogoUrl && (
                      <button
                        type="button"
                        onClick={() => update({ secondaryLogoUrl: settings.ttcLogoUrl, showSecondaryLogo: true })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[var(--line)] font-semibold cursor-pointer"
                      >
                        TTC লোগো
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Logo Placement, Size & Shape */}
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div>
              <span className="form-label text-xs block mb-1">লোগোর অবস্থান</span>
              <div className="grid grid-cols-2 gap-1.5">
                {LOGO_LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      update({
                        logoLayout: opt.id,
                        showSecondaryLogo: opt.id === 'dual' ? true : design.showSecondaryLogo,
                      })
                    }
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer flex items-center gap-1 ${
                      design.logoLayout === opt.id
                        ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                        : 'bg-white text-[var(--ink)] border-[var(--line)]'
                    }`}
                  >
                    <i className={`bi ${opt.icon}`} aria-hidden="true"></i>
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-[var(--ink)]">লোগোর আকার</span>
                  <span className="font-extrabold text-[var(--green-900)] tabular-nums">{design.logoSizePx}px</span>
                </div>
                <input
                  type="range"
                  min={36}
                  max={76}
                  step={2}
                  value={design.logoSizePx}
                  onChange={(e) => update({ logoSizePx: Number(e.target.value) })}
                  className="w-full accent-[var(--green-900)]"
                />
              </div>
              <div>
                <span className="form-label text-xs block mb-1">লোগো ফ্রেম শেপ</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {LOGO_SHAPE_OPTIONS.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => update({ logoShape: sh.id })}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        design.logoShape === sh.id
                          ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                          : 'bg-white text-[var(--ink)] border-[var(--line)]'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Colors, Header, Border & Font */}
        <section className="card-box space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--green-900)]">
            ৪. রঙ, হেডার, বর্ডার ও ফন্ট সাইজ
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="form-label text-xs" htmlFor="rdPrimary">প্রধান রঙ</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="rdPrimary"
                  type="color"
                  value={safeColorInputHex(design.primaryColor, '#0c3b2e')}
                  onChange={(e) => update({ primaryColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-[var(--line)] cursor-pointer p-0.5 bg-white"
                />
                <input
                  className="form-control text-xs font-mono"
                  value={design.primaryColor}
                  onChange={(e) => update({ primaryColor: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="rdAccent">অ্যাকসেন্ট রঙ</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="rdAccent"
                  type="color"
                  value={safeColorInputHex(design.accentColor, '#f59e0b')}
                  onChange={(e) => update({ accentColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-[var(--line)] cursor-pointer p-0.5 bg-white"
                />
                <input
                  className="form-control text-xs font-mono"
                  value={design.accentColor}
                  onChange={(e) => update({ accentColor: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="rdHeaderBg">হেডার ব্যাকগ্রাউন্ড</label>
              <select
                id="rdHeaderBg"
                className="form-select text-xs"
                value={design.headerBgStyle}
                onChange={(e) => update({ headerBgStyle: e.target.value as ReceiptDesignConfig['headerBgStyle'] })}
              >
                {HEADER_BG_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="rdBorder">বর্ডার স্টাইল</label>
              <select
                id="rdBorder"
                className="form-select text-xs"
                value={design.borderStyle}
                onChange={(e) => update({ borderStyle: e.target.value as ReceiptDesignConfig['borderStyle'] })}
              >
                {BORDER_STYLE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label text-xs" htmlFor="rdFontScale">ফন্টের আকার</label>
              <select
                id="rdFontScale"
                className="form-select text-xs"
                value={design.fontScale}
                onChange={(e) => update({ fontScale: e.target.value as ReceiptDesignConfig['fontScale'] })}
              >
                {FONT_SCALE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          </div>
        </section>

        {/* 5. Watermark, Texts & Signatures */}
        <section className="card-box space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--green-900)]">
            ৫. ওয়াটারমার্ক, টেক্সট ও স্বাক্ষরের লেবেল
          </h3>

          <div className="p-3 rounded-xl border border-[var(--line)] bg-[#f8faf9] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer">
                <input
                  type="checkbox"
                  checked={design.showWatermark}
                  onChange={(e) => update({ showWatermark: e.target.checked })}
                  className="w-3.5 h-3.5 accent-[var(--green-900)]"
                />
                <span>ব্যাকগ্রাউন্ড ওয়াটারমার্ক চালু রাখুন</span>
              </label>
              <div className="flex gap-1">
                {(['logo', 'text'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => update({ watermarkType: t })}
                    className={`px-2 py-1 rounded text-[10.5px] font-bold border cursor-pointer ${
                      design.watermarkType === t
                        ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                        : 'bg-white text-[var(--ink)] border-[var(--line)]'
                    }`}
                  >
                    {t === 'logo' ? 'লোগো' : 'টেক্সট'}
                  </button>
                ))}
              </div>
            </div>
            {design.showWatermark && (
              <div className="grid sm:grid-cols-2 gap-2.5 items-center">
                {design.watermarkType === 'text' ? (
                  <input
                    className="form-control text-xs"
                    placeholder="ওয়াটারমার্ক লেখা..."
                    value={design.watermarkText}
                    onChange={(e) => update({ watermarkText: e.target.value })}
                  />
                ) : (
                  <span className="text-[11px] text-[var(--muted)]">প্রধান লোগোটি হালকাভাবে মাঝে দেখানো হবে।</span>
                )}
                <div>
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>স্বচ্ছতা (Opacity)</span>
                    <span className="tabular-nums">{Math.round(design.watermarkOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.03}
                    max={0.2}
                    step={0.01}
                    value={design.watermarkOpacity}
                    onChange={(e) => update({ watermarkOpacity: Number(e.target.value) })}
                    className="w-full accent-[var(--green-900)]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <div className="sm:col-span-2">
              <label className="form-label text-xs" htmlFor="rdHeaderLine">হেডারের উপরের লাইন</label>
              <input
                id="rdHeaderLine"
                className="form-control text-xs"
                value={design.headerTopLine}
                onChange={(e) => update({ headerTopLine: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="form-label text-xs" htmlFor="rdFooterNote">ফুটার / সতর্কবার্তা নোট</label>
              <input
                id="rdFooterNote"
                className="form-control text-xs"
                value={design.footerNote}
                onChange={(e) => update({ footerNote: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="rdS1">বাম স্বাক্ষর লেবেল</label>
              <input id="rdS1" className="form-control text-xs" value={design.signLeftLabel} onChange={(e) => update({ signLeftLabel: e.target.value })} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="rdS2">মাঝের স্বাক্ষর লেবেল</label>
              <input id="rdS2" className="form-control text-xs" value={design.signMiddleLabel} onChange={(e) => update({ signMiddleLabel: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="form-label text-xs" htmlFor="rdS3">ডান (শীর্ষ) স্বাক্ষর লেবেল</label>
              <input id="rdS3" className="form-control text-xs" value={design.signRightLabel} onChange={(e) => update({ signRightLabel: e.target.value })} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2 pt-1 text-xs">
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={design.showQrCode} onChange={(e) => update({ showQrCode: e.target.checked })} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
              <span>QR কোড যাচাইকরণ</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={design.showAmountInWordsEn} onChange={(e) => update({ showAmountInWordsEn: e.target.checked })} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
              <span>ইংরেজিতে টাকার কথা</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={design.showStaggeredSignatures} onChange={(e) => update({ showStaggeredSignatures: e.target.checked })} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
              <span>পদমর্যাদা অনুযায়ী ধাপযুক্ত স্বাক্ষর</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={design.showPrincipalSignatureImg} onChange={(e) => update({ showPrincipalSignatureImg: e.target.checked })} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
              <span>অধ্যক্ষের ডিজিটাল স্বাক্ষর ইমেজ</span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveDesign()}
              className="w-full py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
            >
              <i className="bi bi-check2-circle mr-1.5" aria-hidden="true"></i>
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'রশিদ টেমপ্লেট ও লোগো ডিজাইন সংরক্ষণ করুন'}
            </button>
          </div>
        </section>
      </div>

      {/* Right: Sticky Live Preview */}
      <div className="xl:col-span-6 space-y-3 xl:sticky xl:top-4">
        <section className="card-box space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">লাইভ প্রিভিউ</h3>
              <p className="text-[11px] text-[var(--muted)]">
                ডানপাশের নমুনা রশিদে তাৎক্ষণিক পরিবর্তন দেখুন
              </p>
            </div>
            <div className="flex gap-1 bg-[#eef1ec] p-1 rounded-lg border border-[var(--line)]">
              {(
                [
                  { id: 'active', label: 'বর্তমান টেমপ্লেট' },
                  { id: 'dual', label: 'দ্বৈত কপি' },
                  { id: 'thermal', label: 'থার্মাল POS' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMode(m.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold border-0 cursor-pointer ${
                    previewMode === m.id ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto bg-[#f3f6f4] border border-[var(--line)] rounded-xl p-3">
            <div className={effectivePreviewTemplate === 'thermal' ? '' : 'min-w-[540px]'}>
              {effectivePreviewTemplate === 'dual_copy' ? (
                <div className="space-y-3">
                  <ReceiptSlipCanvas
                    settings={settings}
                    design={design}
                    forceTemplate={design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate}
                    receiptTitleBn="ভর্তি ফি রশিদ"
                    receiptTitleEn="Admission Fee Receipt"
                    receiptNo="ADM-2026-0042"
                    copyLabel="শিক্ষার্থী কপি"
                    issuedDate="2026-12-22"
                    payerName="মোঃ রাফি আহমেদ"
                    payerRef="FTTC-108"
                    mobile="01711-000000"
                    courseName="কম্পিউটার অপারেশন (লেভেল-৩)"
                    batchTitle="ব্যাচ-০৫ (সকাল)"
                    method="নগদ (অফিস কাউন্টার)"
                    trxRef="REF-9920"
                    items={SAMPLE_ITEMS}
                    discount={100}
                    paidAmount={1400}
                    remarks="নমুনা প্রিভিউ — ভর্তি ও ল্যাব ফি বাবদ গৃহীত।"
                    compact
                  />
                  <div style={{ borderTop: '1.5px dashed #64748b', textAlign: 'center', fontSize: '9px', color: '#64748b', lineHeight: 0 }}>
                    <span style={{ background: '#f3f6f4', padding: '0 8px' }}>✂ এখান থেকে কেটে আলাদা করুন</span>
                  </div>
                  <ReceiptSlipCanvas
                    settings={settings}
                    design={design}
                    forceTemplate={design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate}
                    receiptTitleBn="ভর্তি ফি রশিদ"
                    receiptTitleEn="Admission Fee Receipt"
                    receiptNo="ADM-2026-0042"
                    copyLabel="অফিস কপি"
                    issuedDate="2026-12-22"
                    payerName="মোঃ রাফি আহমেদ"
                    payerRef="FTTC-108"
                    mobile="01711-000000"
                    courseName="কম্পিউটার অপারেশন (লেভেল-৩)"
                    batchTitle="ব্যাচ-০৫ (সকাল)"
                    method="নগদ (অফিস কাউন্টার)"
                    trxRef="REF-9920"
                    items={SAMPLE_ITEMS}
                    discount={100}
                    paidAmount={1400}
                    remarks="নমুনা প্রিভিউ — ভর্তি ও ল্যাব ফি বাবদ গৃহীত।"
                    compact
                  />
                </div>
              ) : (
                <ReceiptSlipCanvas
                  settings={settings}
                  design={design}
                  forceTemplate={effectivePreviewTemplate}
                  receiptTitleBn="ভর্তি ফি রশিদ"
                  receiptTitleEn="Admission Fee Receipt"
                  receiptNo="ADM-2026-0042"
                  issuedDate="2026-12-22"
                  payerName="মোঃ রাফি আহমেদ"
                  payerRef="FTTC-108"
                  mobile="01711-000000"
                  courseName="কম্পিউটার অপারেশন (লেভেল-৩)"
                  batchTitle="ব্যাচ-০৫ (সকাল)"
                  method="নগদ (অফিস কাউন্টার)"
                  trxRef="REF-9920"
                  items={SAMPLE_ITEMS}
                  discount={100}
                  paidAmount={1400}
                  remarks="নমুনা প্রিভিউ — ভর্তি ও ল্যাব ফি বাবদ গৃহীত।"
                  issuedBy="হিসাব শাখা"
                />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
