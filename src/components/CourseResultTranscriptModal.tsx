import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { EASE_SMOOTH } from './MotionPrimitives';
import { PdfTemplateSelectorBar } from './PdfTemplateSelectorBar';
import { getPdfTemplateMeta, resolveSettingTemplate } from '../data/pdfTemplates';
import type { PdfTemplateId, SiteSettings, StudentMarkRecord } from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface CourseResultTranscriptModalProps {
  record: StudentMarkRecord;
  settings: SiteSettings;
  onClose: () => void;
}

export function CourseResultTranscriptModal({
  record,
  settings,
  onClose,
}: CourseResultTranscriptModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [tplOverride, setTplOverride] = useState<PdfTemplateId | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const activeTplId = tplOverride || resolveSettingTemplate(settings, 'transcriptTemplate');
  const tpl = getPdfTemplateMeta(activeTplId);

  useEffect(() => {
    const verifyUrl = `${window.location.origin}/results?tab=course&ref=${encodeURIComponent(record.traineeRef)}`;
    QRCode.toDataURL(verifyUrl, { width: 140, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [record.traineeRef]);

  async function handleDownloadPdf() {
    if (!sheetRef.current) return;
    setDownloading(true);
    try {
      await exportElementToA4Pdf({
        element: sheetRef.current,
        filename: `${record.traineeRef}-Result-Transcript.pdf`,
        orientation: 'portrait',
        marginMm: 8,
        fitSinglePageIfClose: true,
      });
    } catch (err) {
      console.error('Transcript PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.26, ease: EASE_SMOOTH }}
        className="bg-white border border-[var(--line)] rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden print:border-0 print:max-h-none print:max-w-full"
      >
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--line)] bg-[#f8faf8]">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              অফিশিয়াল মূল্যায়ন ফলাফল বিবরণী (Result Transcript)
            </h3>
            <p className="text-xs text-[var(--muted)] tabular-nums truncate">
              রোল: {record.traineeRef} · {record.traineeNameBn}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PdfTemplateSelectorBar
              value={activeTplId}
              onChange={setTplOverride}
              label="নম্বরপত্র টেমপ্লেট"
            />
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[var(--green-900)] text-white border-0 cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
              {downloading ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-lg text-xs font-bold border border-[var(--line)] bg-white text-[var(--ink)] cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i> প্রিন্ট
            </button>
            <button
              type="button"
              aria-label="বন্ধ করুন"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-[var(--line)] flex items-center justify-center bg-white cursor-pointer"
            >
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto bg-[#f5f6f2] print:p-0 print:bg-white">
          <div
            ref={sheetRef}
            className="bg-white rounded-xl p-6 sm:p-8 space-y-5 text-[#14201b] print:border-0"
            style={{
              border:
                tpl.borderStyle === 'double'
                  ? `3px double ${tpl.primary}`
                  : `2px solid ${tpl.primary}`,
            }}
          >
            {/* Header */}
            <div
              className="flex items-start justify-between gap-4 p-3 rounded-lg"
              style={{
                background:
                  tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                    ? tpl.primary
                    : tpl.tintBg,
                borderBottom: `3px solid ${tpl.accent}`,
              }}
            >
              <div className="flex items-center gap-3">
                <img
                  src={settings.govtSealUrl || '/images/bd-seal.svg'}
                  alt={settings.govtHeaderLine1}
                  className="w-14 h-14 object-contain shrink-0 bg-white rounded-lg p-1"
                />
                <div>
                  <p
                    className="text-xs font-bold"
                    style={{
                      color:
                        tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                          ? tpl.headerSub
                          : tpl.secondary,
                    }}
                  >
                    {settings.govtHeaderLine1} · {settings.govtHeaderLine2}
                  </p>
                  <h4
                    className="text-lg font-extrabold leading-snug"
                    style={{
                      color:
                        tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                          ? '#ffffff'
                          : tpl.primary,
                    }}
                  >
                    {settings.instituteNameBn}
                  </h4>
                  <p
                    className="text-xs"
                    style={{
                      color:
                        tpl.borderStyle === 'solid' || tpl.borderStyle === 'clean'
                          ? '#e2e8f0'
                          : '#5b6b63',
                    }}
                  >
                    {settings.addressBn}
                  </p>
                </div>
              </div>
              {qrUrl && (
                <div className="text-center shrink-0 bg-white p-1 rounded">
                  <img
                    src={qrUrl}
                    alt="Verification QR"
                    className="w-16 h-16 border border-[#dde3dc] rounded p-0.5"
                  />
                  <p className="text-[10px] font-bold text-[#5b6b63] mt-0.5">যাচাই QR</p>
                </div>
              )}
            </div>

            <div className="text-center">
              <h5
                className="inline-block text-base font-extrabold pb-2 leading-tight"
                style={{
                  color: tpl.primary,
                  borderBottom: `2.5px solid ${tpl.accent}`,
                }}
              >
                প্রশিক্ষণ মূল্যায়ন নম্বরপত্র (Academic Assessment Transcript)
              </h5>
            </div>

            {/* Candidate Meta Table */}
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-xs border border-[#dde3dc] rounded-xl p-4 bg-[#fafbf9]">
              <div className="flex justify-between gap-2 border-b border-[#eaeee9] pb-1.5">
                <span className="text-[#5b6b63]">রোল নম্বর</span>
                <strong className="tabular-nums text-[#0c3b2e]">{record.traineeRef}</strong>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#eaeee9] pb-1.5">
                <span className="text-[#5b6b63]">ব্যাচ ও শিফট</span>
                <strong>
                  {record.batchTitle} ({record.shift})
                </strong>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#eaeee9] pb-1.5">
                <span className="text-[#5b6b63]">প্রশিক্ষণার্থীর নাম (বাংলা)</span>
                <strong>{record.traineeNameBn}</strong>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#eaeee9] pb-1.5">
                <span className="text-[#5b6b63]">নাম (ইংরেজি)</span>
                <strong>{record.traineeNameEn}</strong>
              </div>
              <div className="flex justify-between gap-2 border-b sm:border-b-0 border-[#eaeee9] pb-1.5 sm:pb-0">
                <span className="text-[#5b6b63]">পিতার নাম</span>
                <strong>{record.fatherNameBn || '—'}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5b6b63]">ট্রেড / কোর্স</span>
                <strong className="text-right">{record.courseName}</strong>
              </div>
            </div>

            {/* Marks Breakdown Table */}
            <div
              className="overflow-x-auto rounded-xl"
              style={{ border: `1px solid ${tpl.tableBorder}` }}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    style={{
                      background: tpl.tableHeaderBg,
                      color: tpl.primary,
                      borderBottom: `1px solid ${tpl.tableBorder}`,
                    }}
                  >
                    <th className="py-2.5 px-3 font-extrabold">মূল্যায়নের অংশ</th>
                    <th className="py-2.5 px-3 text-center font-extrabold">পূর্ণমান</th>
                    <th className="py-2.5 px-3 text-center font-extrabold">প্রাপ্ত নম্বর</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaeee9] tabular-nums">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">লিখিত পরীক্ষা (Theoretical)</td>
                    <td className="py-2.5 px-3 text-center">৩০</td>
                    <td className="py-2.5 px-3 text-center font-bold">{record.writtenMarks}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">ব্যবহারিক পরীক্ষা (Practical Job)</td>
                    <td className="py-2.5 px-3 text-center">৫০</td>
                    <td className="py-2.5 px-3 text-center font-bold">{record.practicalMarks}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">মৌখিক পরীক্ষা (Viva Voce)</td>
                    <td className="py-2.5 px-3 text-center">১০</td>
                    <td className="py-2.5 px-3 text-center font-bold">{record.vivaMarks}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">উপস্থিতি ও শৃঙ্খলা (Attendance)</td>
                    <td className="py-2.5 px-3 text-center">১০</td>
                    <td className="py-2.5 px-3 text-center font-bold">{record.attendanceMarks}</td>
                  </tr>
                  <tr
                    className="font-extrabold"
                    style={{ background: tpl.tintBg, color: tpl.primary }}
                  >
                    <td className="py-2.5 px-3">সর্বমোট নম্বর</td>
                    <td className="py-2.5 px-3 text-center">১০০</td>
                    <td className="py-2.5 px-3 text-center text-sm">{record.totalMarks}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Final Verdict & Signature */}
            <div
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 text-xs"
              style={{
                border: `1.5px solid ${tpl.tableBorder}`,
                background: tpl.tintBg,
              }}
            >
              <div className="space-y-1">
                <p className="text-[#5b6b63]">মূল্যায়ন গ্রেড ও ফলাফল</p>
                <p className="text-base font-extrabold" style={{ color: tpl.primary }}>
                  {record.grade} · {record.passed ? 'উত্তীর্ণ (Competent)' : 'পুনঃমূল্যায়নযোগ্য'}
                </p>
                {record.remarks && (
                  <p className="text-[#4b584f]">মন্তব্য: {record.remarks}</p>
                )}
              </div>
              <div className="text-right tabular-nums text-[#5b6b63]">
                <p>প্রকাশের তারিখ</p>
                <p className="font-bold text-[#14201b]">{record.updatedAt}</p>
              </div>
            </div>

            <div className="signature-block pt-4 flex items-end justify-between gap-4 text-xs text-[#4b584f]">
              <p className="max-w-xs text-[11px]">
                এটি অনলাইন পোর্টাল থেকে তৈরি ডিজিটাল ফলাফল বিবরণী। QR কোড স্ক্যান করে অথবা {settings.websiteUrl || 'fenchuganjttc.gov.bd'} পোর্টালে ফলাফল যাচাই করা যাবে।
              </p>
              <div className="text-center min-w-[160px]">
                {settings.principalSignatureUrl && (
                  <img
                    src={settings.principalSignatureUrl}
                    alt="Principal Signature"
                    className="h-10 mx-auto object-contain mb-1"
                  />
                )}
                <div className="border-t border-[#9fb0a5] pt-1 font-bold text-[#14201b]">
                  অধ্যক্ষ, {settings.instituteNameBn}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
