import { useRef, useState, type CSSProperties } from 'react';
import Swal from 'sweetalert2';
import { PdfTemplateSelectorBar } from './PdfTemplateSelectorBar';
import { getPdfTemplateMeta, resolveSettingTemplate } from '../data/pdfTemplates';
import { useSiteSettings } from '../hooks/useSiteSettings';
import type { JobCircularPosition, JobCircularRecord, PdfTemplateId } from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface OfficialJobCircularViewProps {
  circular: JobCircularRecord;
  govtSealUrl?: string;
  onApplyPosition?: (circular: JobCircularRecord, pos: JobCircularPosition) => void;
  onClose?: () => void;
}

function isSafeAssetOrDataUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if ((trimmed.startsWith('/assets/') || trimmed.startsWith('/images/')) && !trimmed.includes('..')) {
    return true;
  }
  return /^data:(application\/pdf|image\/(png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/.test(trimmed);
}

export function OfficialJobCircularView({
  circular,
  govtSealUrl,
  onApplyPosition,
  onClose,
}: OfficialJobCircularViewProps) {
  const settings = useSiteSettings();
  const [viewTab, setViewTab] = useState<'structured' | 'pdf'>('structured');
  const [tplOverride, setTplOverride] = useState<PdfTemplateId | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const activeTplId = tplOverride || resolveSettingTemplate(settings, 'jobCircularTemplate');
  const tpl = getPdfTemplateMeta(activeTplId);
  const isSolidHeader = activeTplId === 'royal';
  const sheetVars = {
    '--green-900': tpl.primary,
    '--green-700': tpl.secondary,
    '--green-50': tpl.tintBg,
  } as CSSProperties;

  const safePdfUrl = isSafeAssetOrDataUrl(circular.pdfUrl) ? circular.pdfUrl : undefined;
  const isImageAttachment = Boolean(safePdfUrl && safePdfUrl.startsWith('data:image/'));
  const totalPositionsCount = circular.positions.reduce(
    (sum, p) => sum + (Number(p.vacancies) || 1),
    0
  );

  async function handleDownloadGeneratedPdf() {
    if (!sheetRef.current) return;
    setDownloadingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `Job-Circular-${circular.id}.pdf`,
        orientation: 'portrait',
        marginMm: 6,
        fitSinglePageIfClose: true,
        continuationHeader: `নিয়োগ বিজ্ঞপ্তি — ${circular.title}`,
      });
    } catch (err) {
      console.error('Job circular PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[var(--line)]">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#eef1ec]">
          <button
            type="button"
            onClick={() => setViewTab('structured')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              viewTab === 'structured'
                ? 'bg-white text-[var(--green-900)] shadow-xs'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            বিজ্ঞপ্তি ও সরাসরি আবেদন ({circular.positions.length} পদ)
          </button>
          {safePdfUrl && (
            <button
              type="button"
              onClick={() => setViewTab('pdf')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewTab === 'pdf'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)]'
              }`}
            >
              সংযুক্ত মূল বিজ্ঞপ্তি (PDF/স্ক্যান)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {safePdfUrl && (
            <a
              href={safePdfUrl}
              download={circular.pdfFileName || `${circular.id}.pdf`}
              className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <i className="bi bi-file-earmark-pdf-fill text-[var(--bad)]" aria-hidden="true"></i>
              <span>মূল PDF ডাউনলোড</span>
            </a>
          )}
          {viewTab === 'structured' && (
            <>
              <PdfTemplateSelectorBar
                value={activeTplId}
                onChange={setTplOverride}
                label="টেমপ্লেট"
              />
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadGeneratedPdf()}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <i className="bi bi-download" aria-hidden="true"></i>
                <span>{downloadingPdf ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <i className="bi bi-printer" aria-hidden="true"></i>
                <span>প্রিন্ট</span>
              </button>
            </>
          )}
          {onClose && (
            <button
              type="button"
              aria-label="বন্ধ করুন"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer shrink-0"
            >
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          )}
        </div>
      </div>

      {/* Embedded Original PDF / Image Scan View */}
      {viewTab === 'pdf' && safePdfUrl ? (
        <div className="border border-[var(--line)] rounded-xl overflow-hidden bg-[#f4f6f4]">
          {isImageAttachment ? (
            <div className="p-4 flex justify-center">
              <img
                src={safePdfUrl}
                alt={circular.title}
                referrerPolicy="no-referrer"
                className="max-w-full h-auto rounded-lg border border-[var(--line)]"
              />
            </div>
          ) : (
            <iframe
              src={safePdfUrl}
              title={circular.title}
              className="w-full h-[72vh] border-0 bg-white"
            />
          )}
        </div>
      ) : (
        /* Structured A4 Official Circular Sheet */
        <div
          ref={sheetRef}
          className={`bg-white rounded-xl p-5 sm:p-6 text-[#141a16] space-y-4 shadow-xs pdf-tpl-${activeTplId}`}
          style={{
            ...sheetVars,
            border:
              tpl.borderStyle === 'double'
                ? `3px double ${tpl.primary}`
                : tpl.borderStyle === 'ornate'
                  ? `2.5px solid ${tpl.primary}`
                  : tpl.borderStyle === 'mono'
                    ? '2px solid #111111'
                    : `1.5px solid ${tpl.tableBorder}`,
          }}
        >
          {/* Official Header */}
          <div
            className={`flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4 pb-3.5 ${
              isSolidHeader ? 'p-4 -mx-1 -mt-1 rounded-lg' : ''
            }`}
            style={{
              backgroundColor: isSolidHeader ? tpl.primary : activeTplId === 'heritage' ? tpl.tintBg : '#ffffff',
              borderBottom: `3px solid ${activeTplId === 'monochrome' ? '#111111' : tpl.accent}`,
            }}
          >
            <div className="flex items-center gap-3 shrink-0">
              <img
                src={govtSealUrl || '/images/bd-seal.svg'}
                alt="Govt Seal"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain bg-white rounded-full p-0.5"
              />
              {(circular.sloganLine1 || circular.sloganLine2) && (
                <div
                  className="rounded px-2.5 py-1.5 text-[10px] font-extrabold text-center leading-tight"
                  style={{
                    border: `1px solid ${isSolidHeader ? 'rgba(255,255,255,0.4)' : tpl.tableBorder}`,
                    color: isSolidHeader ? '#ffffff' : tpl.primary,
                    backgroundColor: isSolidHeader ? 'rgba(255,255,255,0.08)' : '#ffffff',
                  }}
                >
                  <p>{circular.sloganLine1}</p>
                  <p>{circular.sloganLine2}</p>
                </div>
              )}
            </div>

            <div className="text-center flex-1 space-y-0.5">
              <p
                className="text-xs font-bold"
                style={{ color: isSolidHeader ? tpl.headerSub : '#2b3b32' }}
              >
                {circular.issuingAuthority}
              </p>
              <h2
                className="text-base sm:text-lg font-extrabold"
                style={{ color: isSolidHeader ? tpl.headerText : tpl.primary }}
              >
                {circular.issuingOffice}
              </h2>
              <p
                className="text-xs font-semibold"
                style={{ color: isSolidHeader ? 'rgba(255,255,255,0.88)' : '#3f4f46' }}
              >
                {circular.officeAddress}
              </p>
              <p
                className="text-[11px] tabular-nums"
                style={{ color: isSolidHeader ? 'rgba(255,255,255,0.78)' : '#4c5b53' }}
              >
                {[
                  circular.officePhone ? `ফোনঃ ${circular.officePhone}` : '',
                  circular.officeWebsite || '',
                  circular.officeEmail ? `ইমেইলঃ ${circular.officeEmail}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div
              className="text-right text-[11px] font-bold tabular-nums shrink-0 space-y-0.5"
              style={{ color: isSolidHeader ? 'rgba(255,255,255,0.92)' : '#2d3a34' }}
            >
              {circular.publishDateBangla && <p>{circular.publishDateBangla}</p>}
              <p>তারিখঃ {circular.publishDateBn}</p>
              <p style={{ color: isSolidHeader ? tpl.accent : 'var(--bad)' }}>
                শেষ তারিখঃ {circular.deadlineBn || circular.deadline}
              </p>
            </div>
          </div>

          {/* Memo & Title */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#223029] tabular-nums">
              <span>স্মারক নংঃ {circular.memoNo}</span>
              <span>মোট শূন্য পদঃ {totalPositionsCount}টি</span>
            </div>

            <div className="text-center py-0.5">
              <h3
                className="inline-block text-base sm:text-lg font-extrabold pb-2.5 leading-tight"
                style={{
                  color: tpl.primary,
                  borderBottom: `2px solid ${tpl.primary}`,
                }}
              >
                {circular.title}
              </h3>
              {circular.policyReference && (
                <p className="text-xs font-semibold text-[#4c5b53] mt-1.5">
                  নীতিমালাঃ {circular.policyReference}
                </p>
              )}
            </div>

            {circular.introText && (
              <p className="text-xs sm:text-[13px] leading-relaxed text-[#1e2923] text-justify">
                {circular.introText}
              </p>
            )}
          </div>

          {/* Positions & Qualification Table */}
          <div className="overflow-x-auto">
            <table
              className="w-full text-left border-collapse text-xs"
              style={{ border: `1px solid ${tpl.tableBorder}` }}
            >
              <thead>
                <tr
                  className="font-extrabold"
                  style={{ backgroundColor: tpl.tableHeaderBg, color: tpl.primary }}
                >
                  <th
                    className="px-2 py-2 text-center whitespace-nowrap w-12"
                    style={{ border: `1px solid ${tpl.tableBorder}` }}
                  >
                    ক্র নং
                  </th>
                  <th
                    className="px-2.5 py-2 min-w-[165px]"
                    style={{ border: `1px solid ${tpl.tableBorder}` }}
                  >
                    পদ ও ট্রেডের নাম
                  </th>
                  <th
                    className="px-2 py-2 text-center whitespace-nowrap w-24"
                    style={{ border: `1px solid ${tpl.tableBorder}` }}
                  >
                    পদের সংখ্যা
                  </th>
                  <th
                    className="px-2.5 py-2 min-w-[240px]"
                    style={{ border: `1px solid ${tpl.tableBorder}` }}
                  >
                    শিক্ষাগত ও দক্ষতা যোগ্যতা
                  </th>
                  <th
                    className="px-2.5 py-2 min-w-[125px]"
                    style={{ border: `1px solid ${tpl.tableBorder}` }}
                  >
                    সম্মানী / বেতন
                  </th>
                  {onApplyPosition && (
                    <th
                      className="no-print px-2.5 py-2 text-center w-28"
                      style={{ border: `1px solid ${tpl.tableBorder}` }}
                    >
                      আবেদন
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {circular.positions.map((pos, idx) => (
                  <tr key={pos.id || idx} className="align-top hover:bg-[#fafbf9]">
                    <td className="border border-[#96a49b] px-2 py-1.5 text-center font-bold tabular-nums">
                      {pos.slNo || idx + 1}
                    </td>
                    <td className="border border-[#96a49b] px-2.5 py-1.5">
                      <p className="font-extrabold text-[var(--ink)]">{pos.postTitle}</p>
                      <p className="text-[11px] font-semibold text-[var(--green-900)]">
                        ({pos.tradeName})
                      </p>
                    </td>
                    <td className="border border-[#96a49b] px-2 py-1.5 text-center font-bold tabular-nums whitespace-nowrap">
                      {pos.vacancies}টি
                    </td>
                    <td className="border border-[#96a49b] px-2.5 py-1.5">
                      <ul className="list-none p-0 m-0 space-y-0.5 text-[11.5px] leading-snug text-[#25312b]">
                        {pos.qualificationLines.map((line, qIdx) => (
                          <li key={qIdx} className="flex items-start gap-1.5">
                            <span className="shrink-0 font-extrabold" style={{ color: tpl.primary }}>
                              •
                            </span>
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="border border-[#96a49b] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#1e2923] tabular-nums">
                      {pos.honorariumOrSalary || 'বিধি মোতাবেক'}
                    </td>
                    {onApplyPosition && (
                      <td className="no-print border border-[#96a49b] px-2.5 py-1.5 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => onApplyPosition(circular, pos)}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-[11px] font-bold border-0 cursor-pointer whitespace-nowrap"
                        >
                          আবেদন করুন
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Terms & Conditions */}
          {circular.terms.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <h4
                className="text-xs font-extrabold pb-1.5"
                style={{ color: tpl.primary, borderBottom: `1px solid ${tpl.tableBorder}` }}
              >
                আবেদনের শর্তাবলী ও সম্মানী নির্দেশিকাঃ
              </h4>
              <ol className="list-none p-0 m-0 space-y-1 text-[11.5px] leading-snug text-[#25312b]">
                {circular.terms.map((term, tIdx) => (
                  <li key={tIdx} className="flex items-start gap-1.5">
                    <span className="shrink-0 font-bold tabular-nums min-w-[1.2rem]">
                      {tIdx + 1}.
                    </span>
                    <span>{term}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Signatory Footer */}
          <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 border-t border-[#e0e6e1]">
            <div className="text-[11px] text-[#4c5b53] space-y-0.5">
              <p>অনলাইন পোর্টাল আবেদন: জব সেবা পোর্টাল (/jobs)</p>
              <p>প্রকাশের তারিখ: {circular.publishDateBn}</p>
            </div>
            <div className="text-center sm:text-right text-xs space-y-0.5 ml-auto">
              <p className="font-extrabold text-[var(--ink)]">{circular.signatoryName}</p>
              <p className="font-bold text-[#2b3b32]">{circular.signatoryDesignation}</p>
              {circular.signatoryInstitute && (
                <p className="text-[11px] text-[#3f4f46]">{circular.signatoryInstitute}</p>
              )}
              {circular.signatoryMobile && (
                <p className="text-[11px] text-[#3f4f46] tabular-nums">
                  মোবাঃ {circular.signatoryMobile}
                </p>
              )}
              {circular.signatoryEmail && (
                <p className="text-[11px] text-[#3f4f46]">E-mail: {circular.signatoryEmail}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
