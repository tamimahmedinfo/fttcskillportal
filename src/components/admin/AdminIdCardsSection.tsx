import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { PdfTemplateSelectorBar } from '../PdfTemplateSelectorBar';
import { getPdfTemplateMeta, resolveSettingTemplate } from '../../data/pdfTemplates';
import { exportElementToA4Pdf } from '../../utils/pdfExport';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CourseItem,
  PdfTemplateId,
  SiteSettings,
} from '../../types';

interface AdminIdCardsSectionProps {
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  settings: SiteSettings;
}

const PLACEHOLDER_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 90"><rect width="74" height="90" fill="#eef1ec"/><circle cx="37" cy="34" r="14" fill="#c8d1c9"/><path d="M8 90c2-22 14-30 29-30s27 8 29 30z" fill="#c8d1c9"/></svg>'
  );

function matchesBatch(app: ApplicationRecord, batch: AdmissionBatch): boolean {
  if (app.batchId && app.batchId === batch.id) return true;
  if (!app.batchId && app.batch && app.batch === batch.title) return true;
  if (!app.batchId && !app.batch && app.courseId === batch.courseId) return true;
  return false;
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

export function AdminIdCardsSection({
  applications,
  courses,
  batches,
  settings,
}: AdminIdCardsSectionProps) {
  const [batchFilter, setBatchFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusScope, setStatusScope] = useState<'নির্বাচিত' | 'all'>('নির্বাচিত');
  const [search, setSearch] = useState('');

  const [selectedRefs, setSelectedRefs] = useState<string[]>([]);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [sideMode, setSideMode] = useState<'both' | 'front'>('both');
  const [validityLabel, setValidityLabel] = useState('৩০ জুন ২০২৭');
  const [cardSubtitle, setCardSubtitle] = useState('TRAINEE IDENTITY CARD');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [tplOverride, setTplOverride] = useState<PdfTemplateId | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const sheetRef = useRef<HTMLDivElement | null>(null);

  const activeTplId = tplOverride || resolveSettingTemplate(settings, 'idCardTemplate');
  const tpl = getPdfTemplateMeta(activeTplId);
  const isMono = activeTplId === 'monochrome';
  const idHeaderBg = isMono ? '#ffffff' : tpl.primary;
  const idHeaderText = isMono ? '#111111' : '#ffffff';
  const idHeaderSub = isMono ? '#374151' : 'rgba(255,255,255,0.85)';
  const idRollBg = isMono ? '#111111' : tpl.primary;
  const idRollText = isMono ? '#ffffff' : activeTplId === 'modern' ? '#ffffff' : tpl.accent;
  const idAccentBorder = isMono ? '#111111' : tpl.accent;
  const idTagBg = isMono ? '#111111' : activeTplId === 'modern' ? '#ffffff' : tpl.accent;
  const idTagText = isMono ? '#ffffff' : activeTplId === 'modern' ? tpl.primary : '#1f1600';
  const idOuterBorder =
    tpl.borderStyle === 'double'
      ? `2px double ${tpl.primary}`
      : tpl.borderStyle === 'mono'
        ? '1.5px solid #111111'
        : `1.5px solid ${tpl.primary}`;

  const selectedBatchObj = useMemo(
    () => batches.find((b) => b.id === batchFilter) || null,
    [batches, batchFilter]
  );

  const filteredTrainees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusScope === 'নির্বাচিত' && a.appStatus !== 'নির্বাচিত') return false;
      if (selectedBatchObj && !matchesBatch(a, selectedBatchObj)) return false;
      if (!selectedBatchObj && courseFilter !== 'all' && a.courseId !== courseFilter) {
        return false;
      }
      if (
        q &&
        !a.ref.toLowerCase().includes(q) &&
        !a.nameBn.toLowerCase().includes(q) &&
        !a.nameEn.toLowerCase().includes(q) &&
        !a.mobile.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applications, statusScope, selectedBatchObj, courseFilter, search]);

  // Default to selecting filtered trainees when filter returns results and selection is empty
  useEffect(() => {
    setSelectedRefs((prev) => {
      const validSet = new Set(applications.map((a) => a.ref));
      const kept = prev.filter((r) => validSet.has(r));
      if (kept.length > 0) return kept;
      return filteredTrainees.slice(0, 6).map((a) => a.ref);
    });
  }, [applications, filteredTrainees]);

  const cardsToRender = useMemo(() => {
    const picked = new Set(selectedRefs);
    return filteredTrainees.filter((t) => picked.has(t.ref));
  }, [filteredTrainees, selectedRefs]);

  useEffect(() => {
    let active = true;
    async function buildQrs() {
      const updates: Record<string, string> = {};
      for (const trainee of cardsToRender) {
        if (qrMap[trainee.ref]) continue;
        try {
          const url = `${window.location.origin}/download?ref=${encodeURIComponent(trainee.ref)}&doc=admit`;
          updates[trainee.ref] = await QRCode.toDataURL(url, { width: 120, margin: 1 });
        } catch {
          // ignore QR errors for individual items
        }
      }
      if (active && Object.keys(updates).length > 0) {
        setQrMap((prev) => ({ ...prev, ...updates }));
      }
    }
    void buildQrs();
    return () => {
      active = false;
    };
  }, [cardsToRender, qrMap]);

  async function handleDownloadPdf() {
    if (!sheetRef.current || cardsToRender.length === 0) return;
    setGeneratingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `FenchuganjTTC-Trainee-ID-Cards-${getTodayDateISO()}.pdf`,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        continuationHeader: 'প্রশিক্ষণার্থী আইডি কার্ড শীট — ফেঞ্চুগঞ্জ টিটিসি',
      });
    } catch (err) {
      console.error('ID cards PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'আইডি কার্ড পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <section className="card-box space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="card-heading">প্রশিক্ষণার্থী আইডি কার্ড জেনারেটর (Trainee ID Card)</h2>
            <p className="text-xs text-[var(--muted)]">
              এক বা একাধিক নির্বাচিত প্রশিক্ষণার্থী বেছে নিয়ে QR কোড ও অধ্যক্ষের স্বাক্ষরসহ প্রিন্টযোগ্য CR80 আইডি কার্ড তৈরি করুন
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PdfTemplateSelectorBar
              value={activeTplId}
              onChange={setTplOverride}
              label="আইডি কার্ড টেমপ্লেট"
            />
            <button
              type="button"
              disabled={generatingPdf || cardsToRender.length === 0}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
              {generatingPdf
                ? 'PDF তৈরি হচ্ছে...'
                : `আইডি কার্ড PDF (${cardsToRender.length})`}
            </button>
            <button
              type="button"
              disabled={cardsToRender.length === 0}
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট করুন
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="form-label" htmlFor="idBatch">
              ভর্তি ব্যাচ
            </label>
            <select
              id="idBatch"
              className="form-select"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
            >
              <option value="all">সকল ব্যাচ</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.batchCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="idCourse">
              কোর্স / ট্রেড
            </label>
            <select
              id="idCourse"
              className="form-select"
              disabled={batchFilter !== 'all'}
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="all">সকল কোর্স</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleBn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="idScope">
              প্রশিক্ষণার্থীর অবস্থা
            </label>
            <select
              id="idScope"
              className="form-select"
              value={statusScope}
              onChange={(e) => setStatusScope(e.target.value as 'নির্বাচিত' | 'all')}
            >
              <option value="নির্বাচিত">শুধু নির্বাচিত প্রশিক্ষণার্থী</option>
              <option value="all">সকল আবেদনকারী</option>
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="idSearch">
              অনুসন্ধান
            </label>
            <input
              id="idSearch"
              type="text"
              className="form-control"
              placeholder="রোল, নাম বা মোবাইল..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="form-label" htmlFor="idOrient">
              কার্ডের ধরন (Layout)
            </label>
            <select
              id="idOrient"
              className="form-select"
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
            >
              <option value="portrait">লম্বালম্বি কার্ড (Portrait 54×86mm)</option>
              <option value="landscape">আড়াআড়ি কার্ড (Landscape 86×54mm)</option>
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="idSide">
              প্রিন্ট সাইড
            </label>
            <select
              id="idSide"
              className="form-select"
              value={sideMode}
              onChange={(e) => setSideMode(e.target.value as 'both' | 'front')}
            >
              <option value="both">সামনে ও পেছনের অংশ (Front & Back)</option>
              <option value="front">শুধু সামনের অংশ (Front Only)</option>
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="idValid">
              কার্ডের মেয়াদকাল (Validity)
            </label>
            <input
              id="idValid"
              type="text"
              className="form-control"
              value={validityLabel}
              onChange={(e) => setValidityLabel(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="idTag">
              কার্ডের শিরোনাম
            </label>
            <input
              id="idTag"
              type="text"
              className="form-control"
              value={cardSubtitle}
              onChange={(e) => setCardSubtitle(e.target.value)}
            />
          </div>
        </div>

        {/* Trainee Picker */}
        <div className="border border-[var(--line)] rounded-xl p-3.5 bg-[#fafbf9] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[var(--green-900)]">
              প্রশিক্ষণার্থী নির্বাচন করুন ({cardsToRender.length} / {filteredTrainees.length} জন নির্বাচিত)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedRefs(filteredTrainees.map((t) => t.ref))}
                className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                সবাইকে বাছাই করুন
              </button>
              <button
                type="button"
                onClick={() => setSelectedRefs([])}
                className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                সব মুছুন
              </button>
            </div>
          </div>

          {filteredTrainees.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-2">
              এই ফিল্টারে কোনো প্রশিক্ষণার্থী পাওয়া যায়নি।
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {filteredTrainees.map((t) => {
                const checked = selectedRefs.includes(t.ref);
                return (
                  <label
                    key={t.ref}
                    className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[var(--green-50)] border-[#9ec9b4] text-[var(--green-900)]'
                        : 'bg-white border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedRefs((prev) =>
                          e.target.checked
                            ? [...prev, t.ref]
                            : prev.filter((r) => r !== t.ref)
                        )
                      }
                    />
                    <span className="font-extrabold tabular-nums shrink-0">{t.ref}</span>
                    <span className="font-semibold truncate">{t.nameBn}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Printable A4 ID Card Sheet */}
      <div className="sheet-preview-scroll">
        <div
          id="idCardSheetA4"
          ref={sheetRef}
          className={`attendance-sheet-a4 pdf-tpl-${activeTplId}`}
          style={{ padding: '8mm' }}
        >
          <div
            className="flex items-center justify-between pb-2 mb-3 text-[10.5px] font-bold"
            style={{ borderBottom: `1.5px solid ${tpl.tableBorder}`, color: tpl.primary }}
          >
            <span>
              {settings.instituteNameBn} — প্রশিক্ষণার্থী আইডি কার্ড শীট
            </span>
            <span className="tabular-nums">
              মোট কার্ড: {cardsToRender.length}টি · মেয়াদ: {validityLabel}
            </span>
          </div>

          {cardsToRender.length === 0 ? (
            <div className="text-center py-16 text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-lg">
              আইডি কার্ড তৈরি করতে উপরের তালিকা থেকে কমপক্ষে একজন প্রশিক্ষণার্থী নির্বাচন করুন।
            </div>
          ) : orientation === 'portrait' ? (
            <div
              className="grid gap-3 justify-items-center"
              style={{
                gridTemplateColumns: sideMode === 'both' ? 'repeat(1, 1fr)' : 'repeat(3, 1fr)',
              }}
            >
              {cardsToRender.map((t) => {
                const frontCard = (
                  <div
                    className="border border-dashed border-[#9aa79f] p-[2px] bg-white"
                    style={{ width: '56mm', height: '88mm' }}
                  >
                    <div
                      className="w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between bg-white text-[#14201b]"
                      style={{ border: idOuterBorder }}
                    >
                      {/* Top Header */}
                      <div>
                        <div
                          className="px-2 py-1.5 flex items-center gap-1.5"
                          style={{
                            backgroundColor: idHeaderBg,
                            color: idHeaderText,
                            borderBottom: `2.5px solid ${idAccentBorder}`,
                          }}
                        >
                          <img
                            src={settings.govtSealUrl || '/images/bd-seal.svg'}
                            alt="Seal"
                            className="w-6 h-6 object-contain shrink-0 bg-white rounded-full p-0.5"
                          />
                          <div className="min-w-0 leading-tight">
                            <p
                              className="text-[7.5px] font-semibold truncate"
                              style={{ color: idHeaderSub }}
                            >
                              {settings.govtHeaderLine2}
                            </p>
                            <p
                              className="text-[9.5px] font-extrabold truncate"
                              style={{ color: idHeaderText }}
                            >
                              {settings.instituteNameBn}
                            </p>
                          </div>
                        </div>
                        <div
                          className="text-center text-[8px] font-extrabold tracking-wider pt-0.5 pb-1 leading-tight"
                          style={{
                            backgroundColor: tpl.tintBg,
                            color: tpl.primary,
                            borderBottom: `1px solid ${tpl.tableBorder}`,
                          }}
                        >
                          {cardSubtitle}
                        </div>
                      </div>

                      {/* Photo + Core Info */}
                      <div className="px-2 py-1 flex flex-col items-center text-center gap-1">
                        <div
                          className="w-[19mm] h-[23mm] rounded overflow-hidden bg-[#f5f6f2] p-0.5"
                          style={{ border: `1.5px solid ${tpl.primary}` }}
                        >
                          <img
                            src={t.photoData || PLACEHOLDER_PHOTO}
                            alt={t.nameBn}
                            className="w-full h-full object-cover rounded-[2px]"
                          />
                        </div>
                        <span
                          className="inline-block px-2 pt-0.5 pb-1 leading-tight rounded text-[9.5px] font-extrabold tabular-nums tracking-wide"
                          style={{ backgroundColor: idRollBg, color: idRollText }}
                        >
                          ROLL: {t.ref}
                        </span>
                        <div className="leading-tight">
                          <p className="text-[11px] font-extrabold" style={{ color: tpl.primary }}>
                            {t.nameBn}
                          </p>
                          <p className="text-[8px] font-bold text-[#5b6b63] uppercase">
                            {t.nameEn}
                          </p>
                        </div>

                        <div className="w-full text-left text-[8.2px] leading-snug space-y-0.5 border-t border-[#dde3dc] pt-1 mt-0.5">
                          <p className="truncate">
                            <span className="text-[#5b6b63]">ট্রেড:</span>{' '}
                            <strong className="text-[#14201b]">{t.courseName}</strong>
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">পিতা:</span>{' '}
                            <strong>{t.fnameBn}</strong>
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">ব্যাচ:</span>{' '}
                            <strong>{t.batch || settings.sessionLabel}</strong>
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">শিফট:</span>{' '}
                            <strong>{t.shift}</strong>
                          </p>
                        </div>
                      </div>

                      {/* Footer */}
                      <div className="px-2 pb-1.5 pt-1 border-t border-[#dde3dc] bg-[#fafbf9] flex items-end justify-between gap-1">
                        <div className="text-[7.5px] leading-tight">
                          <p className="text-[#5b6b63]">মেয়াদকাল</p>
                          <p className="font-extrabold text-[#b42318] tabular-nums">
                            {validityLabel}
                          </p>
                        </div>
                        <div className="text-center">
                          {settings.principalSignatureUrl ? (
                            <img
                              src={settings.principalSignatureUrl}
                              alt="Principal Sign"
                              className="h-4 max-w-[44px] object-contain mx-auto"
                            />
                          ) : (
                            <div className="h-3"></div>
                          )}
                          <p className="text-[7px] font-bold border-t border-[#14201b] pt-0.5 px-1">
                            অধ্যক্ষ
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );

                const backCard = (
                  <div
                    className="border border-dashed border-[#9aa79f] p-[2px] bg-white"
                    style={{ width: '56mm', height: '88mm' }}
                  >
                    <div
                      className="w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between bg-white text-[#14201b]"
                      style={{ border: idOuterBorder }}
                    >
                      <div
                        className="px-2 py-1.5 text-center"
                        style={{
                          backgroundColor: idHeaderBg,
                          color: idHeaderText,
                          borderBottom: `2px solid ${idAccentBorder}`,
                        }}
                      >
                        <p className="text-[9px] font-extrabold">প্রশিক্ষণার্থী জরুরি তথ্য</p>
                        <p className="text-[7px]" style={{ color: idHeaderSub }}>
                          TRAINEE INFORMATION
                        </p>
                      </div>

                      <div className="px-2.5 py-1.5 text-[8.5px] leading-snug space-y-1">
                        <p className="tabular-nums">
                          <span className="text-[#5b6b63]">মোবাইল:</span>{' '}
                          <strong>{t.mobile}</strong>
                        </p>
                        <p className="tabular-nums">
                          <span className="text-[#5b6b63]">জরুরি/অভিভাবক:</span>{' '}
                          <strong>{t.gMobile || '—'}</strong>
                        </p>
                        <p className="tabular-nums truncate">
                          <span className="text-[#5b6b63]">NID নং:</span>{' '}
                          <strong>{t.nid}</strong>
                        </p>
                        <p className="leading-tight">
                          <span className="text-[#5b6b63]">ঠিকানা:</span>{' '}
                          <strong>
                            {[t.area, t.upazila, t.district].filter(Boolean).join(', ')}
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-col items-center justify-center px-2">
                        {qrMap[t.ref] ? (
                          <img
                            src={qrMap[t.ref]}
                            alt={`${t.ref} QR`}
                            className="w-16 h-16 rounded p-0.5 bg-white"
                            style={{ border: `1px solid ${tpl.tableBorder}` }}
                          />
                        ) : (
                          <div
                            className="w-16 h-16 rounded flex items-center justify-center text-[8px] text-[#5b6b63]"
                            style={{ border: `1px solid ${tpl.tableBorder}` }}
                          >
                            QR
                          </div>
                        )}
                        <p className="text-[7px] font-bold mt-0.5" style={{ color: tpl.primary }}>
                          অনলাইন প্রবেশপত্র ও তথ্য যাচাই
                        </p>
                      </div>

                      <div
                        className="px-2 py-1.5 text-center space-y-0.5"
                        style={{
                          backgroundColor: tpl.tintBg,
                          borderTop: `1px solid ${tpl.tableBorder}`,
                        }}
                      >
                        <p
                          className="text-[7.5px] font-bold leading-tight"
                          style={{ color: tpl.primary }}
                        >
                          এই কার্ডটি হারিয়ে গেলে নিচের ঠিকানায় জমা দিন:
                        </p>
                        <p className="text-[8px] font-extrabold text-[#14201b]">
                          {settings.instituteNameBn}
                        </p>
                        <p className="text-[7.2px] text-[#5b6b63] leading-tight">
                          {settings.addressBn} · হেল্পলাইন: {settings.supportPhone}
                        </p>
                      </div>
                    </div>
                  </div>
                );

                if (sideMode === 'front') {
                  return <div key={t.ref}>{frontCard}</div>;
                }

                return (
                  <div
                    key={t.ref}
                    className="flex items-center justify-center gap-3 w-full pb-2 border-b border-dotted border-[#dde3dc] break-inside-avoid"
                  >
                    {frontCard}
                    {backCard}
                  </div>
                );
              })}
            </div>
          ) : (
            /* LANDSCAPE CR80 (86x54mm) */
            <div
              className="grid gap-3 justify-items-center"
              style={{
                gridTemplateColumns: sideMode === 'both' ? 'repeat(1, 1fr)' : 'repeat(2, 1fr)',
              }}
            >
              {cardsToRender.map((t) => {
                const frontLandscape = (
                  <div
                    className="border border-dashed border-[#9aa79f] p-[2px] bg-white"
                    style={{ width: '88mm', height: '56mm' }}
                  >
                    <div
                      className="w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between bg-white text-[#14201b]"
                      style={{ border: idOuterBorder }}
                    >
                      <div
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: idHeaderBg,
                          color: idHeaderText,
                          borderBottom: `2.5px solid ${idAccentBorder}`,
                        }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <img
                            src={settings.govtSealUrl || '/images/bd-seal.svg'}
                            alt="Seal"
                            className="w-6 h-6 object-contain shrink-0 bg-white rounded-full p-0.5"
                          />
                          <div className="min-w-0 leading-tight">
                            <p
                              className="text-[7px] font-semibold truncate"
                              style={{ color: idHeaderSub }}
                            >
                              {settings.govtHeaderLine2}
                            </p>
                            <p
                              className="text-[9.5px] font-extrabold truncate"
                              style={{ color: idHeaderText }}
                            >
                              {settings.instituteNameBn}
                            </p>
                          </div>
                        </div>
                        <span
                          className="text-[7.5px] font-extrabold px-1.5 pt-0.5 pb-1 leading-tight rounded shrink-0"
                          style={{ backgroundColor: idTagBg, color: idTagText }}
                        >
                          {cardSubtitle}
                        </span>
                      </div>

                      <div className="px-2.5 py-1 flex items-center gap-2.5 flex-1">
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <div
                            className="w-[17mm] h-[21mm] rounded overflow-hidden bg-[#f5f6f2] p-0.5"
                            style={{ border: `1.5px solid ${tpl.primary}` }}
                          >
                            <img
                              src={t.photoData || PLACEHOLDER_PHOTO}
                              alt={t.nameBn}
                              className="w-full h-full object-cover rounded-[2px]"
                            />
                          </div>
                          <span
                            className="px-1.5 pt-0.5 pb-1 leading-tight rounded text-[8.5px] font-extrabold tabular-nums"
                            style={{ backgroundColor: idRollBg, color: idRollText }}
                          >
                            {t.ref}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5 text-[8.3px] leading-snug">
                          <p
                            className="text-[11px] font-extrabold truncate"
                            style={{ color: tpl.primary }}
                          >
                            {t.nameBn}
                          </p>
                          <p className="text-[7.8px] font-bold text-[#5b6b63] uppercase truncate">
                            {t.nameEn}
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">ট্রেড:</span>{' '}
                            <strong>{t.courseName}</strong>
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">পিতা:</span>{' '}
                            <strong>{t.fnameBn}</strong>
                          </p>
                          <p className="truncate">
                            <span className="text-[#5b6b63]">ব্যাচ:</span>{' '}
                            <strong>{t.batch || settings.sessionLabel}</strong> · {t.shift}
                          </p>
                        </div>
                      </div>

                      <div className="px-2.5 py-1 border-t border-[#dde3dc] bg-[#fafbf9] flex items-end justify-between text-[7.5px]">
                        <span className="tabular-nums">
                          মেয়াদ: <strong className="text-[#b42318]">{validityLabel}</strong>
                        </span>
                        <div className="flex items-end gap-1.5">
                          {settings.principalSignatureUrl && (
                            <img
                              src={settings.principalSignatureUrl}
                              alt="Principal Sign"
                              className="h-3.5 max-w-[40px] object-contain"
                            />
                          )}
                          <span className="font-bold border-t border-[#14201b] pt-0.5 px-1">
                            অধ্যক্ষের স্বাক্ষর
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );

                const backLandscape = (
                  <div
                    className="border border-dashed border-[#9aa79f] p-[2px] bg-white"
                    style={{ width: '88mm', height: '56mm' }}
                  >
                    <div
                      className="w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between bg-white text-[#14201b]"
                      style={{ border: idOuterBorder }}
                    >
                      <div
                        className="px-2.5 py-1 flex items-center justify-between text-[8.5px] font-extrabold"
                        style={{
                          backgroundColor: idHeaderBg,
                          color: idHeaderText,
                          borderBottom: `2px solid ${idAccentBorder}`,
                        }}
                      >
                        <span>প্রশিক্ষণার্থী পরিচয়পত্র — জরুরি তথ্য</span>
                        <span className="tabular-nums" style={{ color: idRollText }}>
                          {t.ref}
                        </span>
                      </div>

                      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 flex-1">
                        <div className="min-w-0 flex-1 text-[8.2px] leading-snug space-y-1">
                          <p className="tabular-nums">
                            <span className="text-[#5b6b63]">মোবাইল:</span>{' '}
                            <strong>{t.mobile}</strong>
                          </p>
                          <p className="tabular-nums">
                            <span className="text-[#5b6b63]">জরুরি যোগাযোগ:</span>{' '}
                            <strong>{t.gMobile || '—'}</strong>
                          </p>
                          <p className="tabular-nums truncate">
                            <span className="text-[#5b6b63]">NID:</span>{' '}
                            <strong>{t.nid}</strong>
                          </p>
                          <p className="leading-tight">
                            <span className="text-[#5b6b63]">ঠিকানা:</span>{' '}
                            <strong>
                              {[t.area, t.upazila, t.district].filter(Boolean).join(', ')}
                            </strong>
                          </p>
                        </div>

                        <div className="text-center shrink-0">
                          {qrMap[t.ref] ? (
                            <img
                              src={qrMap[t.ref]}
                              alt={`${t.ref} QR`}
                              className="w-16 h-16 rounded p-0.5 bg-white"
                              style={{ border: `1px solid ${tpl.tableBorder}` }}
                            />
                          ) : (
                            <div
                              className="w-16 h-16 rounded flex items-center justify-center text-[8px] text-[#5b6b63]"
                              style={{ border: `1px solid ${tpl.tableBorder}` }}
                            >
                              QR
                            </div>
                          )}
                        </div>
                      </div>

                      <div
                        className="px-2.5 py-1 text-center text-[7.5px]"
                        style={{
                          backgroundColor: tpl.tintBg,
                          borderTop: `1px solid ${tpl.tableBorder}`,
                        }}
                      >
                        <span className="font-bold" style={{ color: tpl.primary }}>
                          {settings.instituteNameBn}, {settings.addressBn} · হেল্পলাইন:{' '}
                          {settings.supportPhone}
                        </span>
                      </div>
                    </div>
                  </div>
                );

                if (sideMode === 'front') {
                  return <div key={t.ref}>{frontLandscape}</div>;
                }

                return (
                  <div
                    key={t.ref}
                    className="flex items-center justify-center gap-3 w-full pb-2 border-b border-dotted border-[#dde3dc] break-inside-avoid"
                  >
                    {frontLandscape}
                    {backLandscape}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
