import { useEffect, useRef, useState, type CSSProperties } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { PdfTemplateSelectorBar } from './PdfTemplateSelectorBar';
import { getPdfTemplateMeta, resolveSettingTemplate } from '../data/pdfTemplates';
import { useSiteSettings } from '../hooks/useSiteSettings';
import type {
  JobApplication,
  JobDocumentAttachment,
  JobEducationInfo,
  PdfTemplateId,
} from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface JobApplicationDocumentViewProps {
  application: JobApplication;
  onClose?: () => void;
  titlePrefix?: string;
}

const PLACEHOLDER_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 90"><rect width="74" height="90" fill="#eef1ec"/><circle cx="37" cy="34" r="14" fill="#c8d1c9"/><path d="M8 90c2-22 14-30 29-30s27 8 29 30z" fill="#c8d1c9"/></svg>'
  );

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadAttachment(doc: { fileName: string; dataUrl: string }) {
  const link = document.createElement('a');
  link.href = doc.dataUrl;
  link.download = doc.fileName || 'document';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function JobApplicationDocumentView({
  application,
  onClose,
  titlePrefix = "Applicant's Copy",
}: JobApplicationDocumentViewProps) {
  const settings = useSiteSettings();
  const [tplOverride, setTplOverride] = useState<PdfTemplateId | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<JobDocumentAttachment | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const activeTplId = tplOverride || resolveSettingTemplate(settings, 'jobApplicationTemplate');
  const tpl = getPdfTemplateMeta(activeTplId);
  const isSolidHeader = activeTplId === 'royal';
  const sheetVars = {
    '--green-900': tpl.primary,
    '--green-700': tpl.secondary,
    '--green-50': tpl.tintBg,
  } as CSSProperties;

  useEffect(() => {
    const payload = [
      `AppID: ${application.id}`,
      `Post: ${application.jobTitle}`,
      `Name: ${application.applicantName}`,
      `Mobile: ${application.mobile}`,
      `Status: ${application.status}`,
      application.ttcRoll ? `TTC Roll: ${application.ttcRoll}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    QRCode.toDataURL(payload, { width: 150, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => {});
  }, [application]);

  async function handleDownloadPdf() {
    if (!sheetRef.current) return;
    setGeneratingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `${application.id}_${application.applicantName.replace(/\s+/g, '_')}.pdf`,
        orientation: 'portrait',
        marginMm: 6,
        fitSinglePageIfClose: true,
        continuationHeader: `চাকরি আবেদন ফরম — ${application.id}`,
      });
    } catch (err) {
      console.error('Job application PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGeneratingPdf(false);
    }
  }

  const eduRows: Array<{ label: string; item?: JobEducationInfo }> = [
    { label: 'SSC / Equivalent', item: application.ssc },
    { label: 'HSC / Equivalent', item: application.hsc },
    { label: 'Graduation / Equivalent', item: application.graduation },
    { label: 'Masters / Equivalent', item: application.masters },
  ].filter((row) => Boolean(row.item && row.item.examination));

  const docs = application.documents || [];

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#f5f7f5] border border-[var(--line)] rounded-xl p-3.5">
        <div>
          <p className="text-xs font-extrabold text-[var(--green-900)] uppercase tracking-wide">
            {titlePrefix} · আবেদনপত্র ও সংযুক্ত ডকুমেন্ট
          </p>
          <p className="text-xs text-[var(--muted)] tabular-nums">
            আবেদন আইডি: <strong>{application.id}</strong>
            {application.trackingPin ? ` · ট্র্যাকিং পিন: ${application.trackingPin}` : ''} · অবস্থা:{' '}
            <strong>{application.status}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PdfTemplateSelectorBar
            value={activeTplId}
            onChange={setTplOverride}
            label="টেমপ্লেট"
          />
          <button
            type="button"
            disabled={generatingPdf}
            onClick={() => void handleDownloadPdf()}
            className="px-4 py-2 rounded-lg bg-[var(--amber)] hover:bg-[var(--amber-dark)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>
            {generatingPdf ? 'পিডিএফ তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <i className="bi bi-printer-fill" aria-hidden="true"></i> প্রিন্ট করুন
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              বন্ধ করুন
            </button>
          )}
        </div>
      </div>

      {/* Printable Official A4 Sheet */}
      <div className="overflow-x-auto pb-2">
        <div
          ref={sheetRef}
          className={`bg-white rounded-lg mx-auto p-6 sm:p-8 text-[var(--ink)] max-w-[210mm] shadow-sm pdf-tpl-${activeTplId}`}
          style={{
            ...sheetVars,
            border:
              tpl.borderStyle === 'double'
                ? `3px double ${tpl.primary}`
                : tpl.borderStyle === 'ornate'
                  ? `2.5px solid ${tpl.primary}`
                  : tpl.borderStyle === 'mono'
                    ? '2px solid #111111'
                    : `2px solid ${tpl.tableBorder}`,
          }}
        >
          {/* Official Header */}
          <div
            className={`flex items-start justify-between gap-4 pb-3 mb-4 ${
              isSolidHeader ? 'p-4 -mx-2 -mt-2 rounded-lg' : ''
            }`}
            style={{
              backgroundColor: isSolidHeader ? tpl.primary : activeTplId === 'heritage' ? tpl.tintBg : '#ffffff',
              borderBottom: `3px solid ${activeTplId === 'monochrome' ? '#111111' : tpl.accent}`,
              borderTopLeftRadius: isSolidHeader ? '6px' : undefined,
              borderTopRightRadius: isSolidHeader ? '6px' : undefined,
            }}
          >
            <img
              src={settings.govtSealUrl || '/images/bd-seal.svg'}
              alt={settings.govtHeaderLine1}
              className="w-16 h-16 object-contain shrink-0 bg-white rounded-full p-0.5"
            />
            <div className="text-center flex-1">
              <p
                className="text-[11px] font-bold uppercase"
                style={{ color: isSolidHeader ? tpl.headerSub : tpl.secondary }}
              >
                {settings.govtHeaderLine1}
              </p>
              <p
                className="text-[11px] font-bold"
                style={{ color: isSolidHeader ? tpl.headerSub : tpl.secondary }}
              >
                {settings.govtHeaderLine2}
              </p>
              <h2
                className="text-lg sm:text-xl font-extrabold leading-tight mt-0.5"
                style={{ color: isSolidHeader ? tpl.headerText : tpl.primary }}
              >
                {settings.instituteNameBn}
              </h2>
              <p
                className="text-xs"
                style={{ color: isSolidHeader ? 'rgba(255,255,255,0.85)' : 'var(--muted)' }}
              >
                {settings.addressBn}
              </p>
              <div
                className="mt-2 inline-block px-4 pt-1 pb-1.5 rounded text-[11px] font-extrabold uppercase tracking-wider leading-tight"
                style={{
                  backgroundColor: isSolidHeader ? '#ffffff' : tpl.bannerBg,
                  color: isSolidHeader ? tpl.primary : tpl.bannerText,
                  border: `1.5px solid ${isSolidHeader ? tpl.accent : tpl.primary}`,
                }}
              >
                Job Placement Application · Applicant&apos;s Copy
              </div>
            </div>
            <div
              className="w-24 h-28 p-0.5 bg-white shrink-0"
              style={{ border: `2px solid ${isSolidHeader ? tpl.accent : tpl.primary}` }}
            >
              <img
                src={application.photoData || PLACEHOLDER_PHOTO}
                alt={application.applicantName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Meta Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#f5f7f5] border border-[#cbd5d0] rounded p-2.5 text-xs mb-4">
            <div>
              <span className="text-[var(--muted)] block text-[10px]">Application ID</span>
              <strong className="tabular-nums text-[var(--bad)]">{application.id}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)] block text-[10px]">Applied Date</span>
              <strong className="tabular-nums">{application.appliedAt}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)] block text-[10px]">TTC Roll (If Any)</span>
              <strong className="tabular-nums">{application.ttcRoll || 'General Applicant'}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)] block text-[10px]">Application Status</span>
              <strong className="text-[var(--green-900)]">{application.status}</strong>
            </div>
          </div>

          {/* Post Applied For */}
          <div
            className="rounded p-2.5 mb-4 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: tpl.tintBg,
              border: `1.5px solid ${tpl.tableBorder}`,
            }}
          >
            <div>
              <span className="text-[var(--muted)] font-semibold">Name of the Post: </span>
              <strong className="text-sm" style={{ color: tpl.primary }}>
                {application.jobTitle}
              </strong>
            </div>
            <div>
              <span className="text-[var(--muted)] font-semibold">Organization: </span>
              <strong className="text-[var(--ink)]">{application.company}</strong>
            </div>
          </div>

          {/* Interview Call Letter Alert (when scheduled by Admin) */}
          {(application.interviewDate || application.interviewVenue || application.adminRemarks) && (
            <div className="border-2 border-dashed border-[var(--green-700)] bg-[#eef7f2] rounded p-3 mb-4 text-xs space-y-1">
              <p className="font-extrabold text-[var(--green-900)]">
                সাক্ষাৎকার ও যাচাই নির্দেশনা (Interview / Placement Cell Notice)
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {application.interviewDate && (
                  <span>
                    তারিখ: <strong className="tabular-nums">{application.interviewDate}</strong>
                  </span>
                )}
                {application.interviewTime && (
                  <span>
                    সময়: <strong className="tabular-nums">{application.interviewTime}</strong>
                  </span>
                )}
                {application.interviewVenue && (
                  <span>
                    স্থান: <strong>{application.interviewVenue}</strong>
                  </span>
                )}
              </div>
              {application.adminRemarks && (
                <p className="text-[#2d3a34]">মন্তব্য: {application.adminRemarks}</p>
              )}
            </div>
          )}

          {/* Basic Information Table */}
          <table className="w-full border-collapse text-xs mb-4">
            <tbody>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left w-1/4 text-[var(--green-900)]">
                  Applicant&apos;s Name (EN)
                </th>
                <td className="border border-[#94a39c] p-1.5 font-bold uppercase w-1/4">
                  {application.applicantName}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left w-1/4 text-[var(--green-900)]">
                  আবেদনকারীর নাম (বাংলা)
                </th>
                <td className="border border-[#94a39c] p-1.5 font-semibold w-1/4">
                  {application.applicantNameBn || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Father&apos;s Name (EN)
                </th>
                <td className="border border-[#94a39c] p-1.5 uppercase">
                  {application.fatherName || '—'}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  পিতার নাম (বাংলা)
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.fatherNameBn || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Mother&apos;s Name (EN)
                </th>
                <td className="border border-[#94a39c] p-1.5 uppercase">
                  {application.motherName || '—'}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  মাতার নাম (বাংলা)
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.motherNameBn || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Date of Birth
                </th>
                <td className="border border-[#94a39c] p-1.5 tabular-nums">
                  {application.dob || '—'}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Gender / Religion
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.gender || '—'} · {application.religion || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Nationality / Marital
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.nationality || 'Bangladeshi'} · {application.maritalStatus || '—'}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  NID / Birth Reg
                </th>
                <td className="border border-[#94a39c] p-1.5 tabular-nums">
                  {application.nidNumber
                    ? `NID: ${application.nidNumber}`
                    : application.birthRegNumber
                      ? `B.Reg: ${application.birthRegNumber}`
                      : '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Mobile Number
                </th>
                <td className="border border-[#94a39c] p-1.5 font-bold tabular-nums">
                  {application.mobile}
                </td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Email Address
                </th>
                <td className="border border-[#94a39c] p-1.5">{application.email || '—'}</td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Quota
                </th>
                <td className="border border-[#94a39c] p-1.5">{application.quota || '—'}</td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Departmental Status
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.departmentalStatus || '—'}
                </td>
              </tr>
              <tr>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  Trade / Skill
                </th>
                <td className="border border-[#94a39c] p-1.5">{application.trade || '—'}</td>
                <th className="border border-[#94a39c] bg-[var(--green-50)] p-1.5 text-left text-[var(--green-900)]">
                  IT &amp; Computer Skill
                </th>
                <td className="border border-[#94a39c] p-1.5">
                  {application.itProficiency || '—'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Present & Permanent Address */}
          {(application.presentAddress || application.permanentAddress) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 text-xs">
              {application.presentAddress && (
                <div className="border border-[#94a39c] rounded p-2.5">
                  <p className="font-bold text-[var(--green-900)] mb-1 border-b border-[#dde3dc] pb-1">
                    Present Address (বর্তমান ঠিকানা)
                  </p>
                  <p>
                    C/O: {application.presentAddress.careOf || '—'},{' '}
                    {application.presentAddress.village}, {application.presentAddress.upazila},{' '}
                    {application.presentAddress.district}, P.O:{' '}
                    {application.presentAddress.postOffice} (
                    {application.presentAddress.postCode})
                  </p>
                </div>
              )}
              {application.permanentAddress && (
                <div className="border border-[#94a39c] rounded p-2.5">
                  <p className="font-bold text-[var(--green-900)] mb-1 border-b border-[#dde3dc] pb-1">
                    Permanent Address (স্থায়ী ঠিকানা)
                  </p>
                  <p>
                    C/O: {application.permanentAddress.careOf || '—'},{' '}
                    {application.permanentAddress.village}, {application.permanentAddress.upazila},{' '}
                    {application.permanentAddress.district}, P.O:{' '}
                    {application.permanentAddress.postOffice} (
                    {application.permanentAddress.postCode})
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Academic Qualifications */}
          {eduRows.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-extrabold text-[var(--green-900)] mb-1">
                Educational Qualifications
              </p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--green-50)] text-[var(--green-900)]">
                    <th className="border border-[#94a39c] p-1.5 text-left">Level</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Examination</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Board / University</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Roll / Subject</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Result</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Year</th>
                  </tr>
                </thead>
                <tbody>
                  {eduRows.map(({ label, item }) => (
                    <tr key={label}>
                      <td className="border border-[#94a39c] p-1.5 font-bold">{label}</td>
                      <td className="border border-[#94a39c] p-1.5">{item?.examination}</td>
                      <td className="border border-[#94a39c] p-1.5">
                        {item?.boardOrUniversity || '—'}
                      </td>
                      <td className="border border-[#94a39c] p-1.5 tabular-nums">
                        {item?.rollOrSubject || '—'}
                      </td>
                      <td className="border border-[#94a39c] p-1.5 tabular-nums">
                        {item?.result || '—'}
                        {item?.resultValue ? ` (${item.resultValue})` : ''}
                      </td>
                      <td className="border border-[#94a39c] p-1.5 tabular-nums">
                        {item?.passingYear || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Job Experience */}
          {application.jobExperiences && application.jobExperiences.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-extrabold text-[var(--green-900)] mb-1">
                Job Experiences ({application.experience})
              </p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--green-50)] text-[var(--green-900)]">
                    <th className="border border-[#94a39c] p-1.5 text-left">Designation</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Organization</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Type</th>
                    <th className="border border-[#94a39c] p-1.5 text-left">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {application.jobExperiences.map((exp, idx) => (
                    <tr key={idx}>
                      <td className="border border-[#94a39c] p-1.5 font-semibold">
                        {exp.designation}
                      </td>
                      <td className="border border-[#94a39c] p-1.5">
                        {exp.organization} {exp.address ? `(${exp.address})` : ''}
                      </td>
                      <td className="border border-[#94a39c] p-1.5">{exp.employedOn || '—'}</td>
                      <td className="border border-[#94a39c] p-1.5 tabular-nums">
                        {exp.serviceFrom} –{' '}
                        {exp.currentlyWorking ? 'Currently Working' : exp.serviceTo}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Attached Documents Summary on A4 Form */}
          <div className="border border-[#94a39c] rounded p-2.5 mb-4 text-xs">
            <p className="font-bold text-[var(--green-900)] mb-1">
              Submitted Supporting Documents ({docs.length} টি সংযুক্ত ডকুমেন্ট)
            </p>
            {docs.length === 0 ? (
              <p className="text-[var(--muted)]">কোনো অতিরিক্ত ডকুমেন্ট আপলোড করা হয়নি।</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-1">
                {docs.map((d, idx) => (
                  <p key={d.id} className="truncate">
                    {idx + 1}. <strong>{d.label}</strong> — {d.fileName} ({formatBytes(d.sizeBytes)})
                  </p>
                ))}
              </div>
            )}
            {application.notes && (
              <p className="mt-1.5 pt-1.5 border-t border-[#dde3dc] text-[var(--muted)]">
                অতিরিক্ত নোট: {application.notes}
              </p>
            )}
          </div>

          {/* Declaration, Signature & QR Footer */}
          <div className="border-t border-dashed border-[#94a39c] pt-3 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 text-xs">
            <div className="flex-1 space-y-1">
              <p className="italic text-[11px] text-[#2d3a34]">
                &ldquo;I declare that the information and documents provided above are correct, true
                and complete to the best of my knowledge and belief.&rdquo;
              </p>
              {qrUrl && (
                <div className="flex items-center gap-2.5 pt-1">
                  <img
                    src={qrUrl}
                    alt="Verification QR Code"
                    className="w-16 h-16 border border-[#cbd5d0] p-0.5 bg-white"
                  />
                  <div className="text-[10.5px] text-[var(--muted)]">
                    <p className="font-bold text-[var(--green-900)]">
                      QR যাচাইকৃত ডিজিটাল কপি
                    </p>
                    <p>{settings.instituteNameBn} · প্লেসমেন্ট সেল</p>
                    {application.trackingPin && (
                      <p className="tabular-nums">Tracking PIN: {application.trackingPin}</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="w-44 text-center shrink-0">
              {application.signatureData ? (
                <img
                  src={application.signatureData}
                  alt="Applicant Signature"
                  className="h-10 max-w-full mx-auto object-contain mb-1"
                />
              ) : (
                <div className="h-10" />
              )}
              <div className="border-t border-[var(--ink)] pt-1 font-bold">
                Applicant&apos;s Signature
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Document Attachments Viewer & Downloader (Screen only) */}
      <section className="no-print bg-white border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--green-900)]">
              সংযুক্ত সকল ডকুমেন্ট ও ফাইল ({docs.length + (application.photoData ? 1 : 0) + (application.signatureData ? 1 : 0)})
            </h3>
            <p className="text-xs text-[var(--muted)]">
              আপলোডকৃত যেকোনো ফাইল প্রিভিউ দেখতে বা কম্পিউটার/মোবাইলে ডাউনলোড করতে ক্লিক করুন
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {application.photoData && (
            <div className="border border-[var(--line)] rounded-xl p-3 bg-[#fafbf9] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={application.photoData}
                  alt="Photo"
                  className="w-10 h-12 rounded object-cover border border-[var(--line)] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--ink)] truncate">পাসপোর্ট ছবি</p>
                  <p className="text-[11px] text-[var(--muted)]">IMAGE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadAttachment({
                    fileName: `${application.id}_photo.jpg`,
                    dataUrl: application.photoData!,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer shrink-0"
              >
                <i className="bi bi-download" aria-hidden="true"></i>
              </button>
            </div>
          )}

          {application.signatureData && (
            <div className="border border-[var(--line)] rounded-xl p-3 bg-[#fafbf9] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={application.signatureData}
                  alt="Signature"
                  className="w-14 h-10 rounded object-contain border border-[var(--line)] bg-white p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--ink)] truncate">প্রার্থীর স্বাক্ষর</p>
                  <p className="text-[11px] text-[var(--muted)]">SIGNATURE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadAttachment({
                    fileName: `${application.id}_signature.png`,
                    dataUrl: application.signatureData!,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer shrink-0"
              >
                <i className="bi bi-download" aria-hidden="true"></i>
              </button>
            </div>
          )}

          {docs.map((doc) => {
            const isPdf = doc.mimeType.includes('pdf');
            return (
              <div
                key={doc.id}
                className="border border-[var(--line)] rounded-xl p-3 bg-[#fafbf9] flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isPdf ? (
                    <div className="w-10 h-11 rounded bg-[#fdecea] text-[var(--bad)] flex items-center justify-center shrink-0">
                      <i className="bi bi-file-earmark-pdf-fill text-xl" aria-hidden="true"></i>
                    </div>
                  ) : (
                    <img
                      src={doc.dataUrl}
                      alt={doc.label}
                      className="w-10 h-11 rounded object-cover border border-[var(--line)] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--ink)] truncate">{doc.label}</p>
                    <p className="text-[11px] text-[var(--muted)] truncate tabular-nums">
                      {doc.fileName} · {formatBytes(doc.sizeBytes)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--green-50)] cursor-pointer"
                    title="প্রিভিউ দেখুন"
                  >
                    <i className="bi bi-eye-fill" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAttachment(doc)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer"
                    title="ডাউনলোড করুন"
                  >
                    <i className="bi bi-download" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            );
          })}

          {docs.length === 0 && !application.photoData && !application.signatureData && (
            <p className="text-xs text-[var(--muted)] sm:col-span-2 lg:col-span-3">
              এই আবেদনের সাথে এখনও কোনো ডকুমেন্ট বা ছবি সংযুক্ত করা হয়নি।
            </p>
          )}
        </div>
      </section>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--line)] bg-[#fafbf9]">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-[var(--ink)] truncate">
                  {previewDoc.label}
                </h4>
                <p className="text-xs text-[var(--muted)] truncate tabular-nums">
                  {previewDoc.fileName} · {formatBytes(previewDoc.sizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadAttachment(previewDoc)}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
                >
                  <i className="bi bi-download mr-1" aria-hidden="true"></i> ডাউনলোড
                </button>
                <button
                  type="button"
                  aria-label="বন্ধ করুন"
                  onClick={() => setPreviewDoc(null)}
                  className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
                >
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[#eef1ec] flex items-center justify-center min-h-[340px]">
              {previewDoc.mimeType.includes('pdf') ? (
                <iframe
                  title={previewDoc.fileName}
                  src={previewDoc.dataUrl}
                  className="w-full h-[68vh] rounded-lg border border-[var(--line)] bg-white"
                />
              ) : (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.label}
                  className="max-w-full max-h-[68vh] rounded-lg border border-[var(--line)] bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
