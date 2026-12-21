import { forwardRef, useState } from 'react';
import { resolveSettingTemplate } from '../data/pdfTemplates';
import type { AdmissionNoticeSheet, PdfTemplateId, SiteSettings } from '../types';

interface OfficialResultNoticeSheetProps {
  notice: AdmissionNoticeSheet;
  settings: SiteSettings;
  elementId?: string;
  templateOverride?: PdfTemplateId;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnNumberPadded(num: number): string {
  const str = String(num).padStart(2, '0');
  return str.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] || d);
}

function chunkRolls(rolls: string[], size = 10): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < rolls.length; i += size) {
    rows.push(rolls.slice(i, i + size));
  }
  return rows;
}

function RollGridBlock({ title, rolls }: { title: string; rolls: string[] }) {
  if (rolls.length === 0) return null;
  const rows = chunkRolls(rolls, 10);

  return (
    <div style={{ marginBottom: '10px', pageBreakInside: 'avoid' }}>
      <p
        style={{
          fontSize: '12.5px',
          fontWeight: 800,
          color: '#111111',
          margin: '0 0 3px 0',
        }}
      >
        {title} (মোট {toBnNumberPadded(rolls.length)} জন):
      </p>
      <table className="official-notice-grid-table">
        <colgroup>
          {Array.from({ length: 10 }, (_, idx) => (
            <col key={idx} style={{ width: '10%' }} />
          ))}
        </colgroup>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr key={rowIdx}>
              {row.map((roll, colIdx) => (
                <td key={`${roll}-${colIdx}`}>{roll}</td>
              ))}
              {row.length < 10 &&
                Array.from({ length: 10 - row.length }, (_, emptyIdx) => (
                  <td
                    key={`empty-${emptyIdx}`}
                    style={{ border: 'none', background: 'transparent' }}
                  />
                ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const OfficialResultNoticeSheet = forwardRef<
  HTMLDivElement,
  OfficialResultNoticeSheetProps
>(function OfficialResultNoticeSheet(
  { notice, settings, elementId = 'officialNoticeSheetA4', templateOverride },
  ref
) {
  const [ttcLogoErr, setTtcLogoErr] = useState(false);
  const [projLogoErr, setProjLogoErr] = useState(false);
  const activeTpl =
    templateOverride || resolveSettingTemplate(settings, 'resultNoticeTemplate');

  const hasAnyRolls =
    notice.morningMeritRolls.length > 0 ||
    notice.morningWaitingRolls.length > 0 ||
    notice.afternoonMeritRolls.length > 0 ||
    notice.afternoonWaitingRolls.length > 0;

  return (
    <div
      id={elementId}
      ref={ref}
      className={`official-notice-a4 pdf-tpl-${activeTpl}`}
    >
      {/* Top 3-column Government Letterhead */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '6px',
        }}
      >
        {/* Left emblem + slogan */}
        <div
          style={{
            width: '42mm',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            paddingTop: '4px',
          }}
        >
          {settings.ttcLogoUrl && !ttcLogoErr ? (
            <img
              src={settings.ttcLogoUrl}
              alt="TTC Emblem"
              onError={() => setTtcLogoErr(true)}
              style={{
                width: '14mm',
                height: '14mm',
                objectFit: 'contain',
                marginBottom: '3px',
              }}
            />
          ) : (
            <div
              style={{
                width: '13mm',
                height: '13mm',
                borderRadius: '50%',
                border: '1.5px solid #0c3b2e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '9px',
                fontWeight: 800,
                color: '#0c3b2e',
                marginBottom: '3px',
              }}
            >
              BMET
            </div>
          )}
          <p
            style={{
              fontSize: '9.5px',
              fontWeight: 700,
              lineHeight: 1.25,
              color: '#1f2d27',
              margin: 0,
            }}
          >
            “{notice.leftSloganLine1}
            <br />
            {notice.leftSloganLine2}”
          </p>
        </div>

        {/* Center Govt Seal & Office Header */}
        <div style={{ flex: 1, textAlign: 'center' }}>
          <img
            src={settings.govtSealUrl || '/images/bd-seal.svg'}
            alt="Government Seal"
            style={{
              width: '12mm',
              height: '12mm',
              objectFit: 'contain',
              display: 'block',
              margin: '0 auto 3px auto',
            }}
          />
          <p style={{ fontSize: '12.5px', fontWeight: 700, margin: 0, lineHeight: 1.28 }}>
            {settings.govtHeaderLine1 || 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার'}
          </p>
          <p style={{ fontSize: '12px', fontWeight: 600, margin: 0, lineHeight: 1.28 }}>
            {notice.officeHeadline || 'অধ্যক্ষের কার্যালয়'}
          </p>
          <p style={{ fontSize: '14.5px', fontWeight: 800, margin: '1px 0', lineHeight: 1.28 }}>
            {settings.instituteNameBn || 'কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি)- রামু'}
          </p>
          <p style={{ fontSize: '11px', margin: 0, lineHeight: 1.3 }}>
            {settings.addressBn || 'জোয়ারিয়ানালা, রামু, কক্সবাজার-৪৭৩০'}
          </p>
          {notice.officeContactLine && (
            <p style={{ fontSize: '10.5px', margin: 0, lineHeight: 1.3 }}>
              {notice.officeContactLine}
            </p>
          )}
        </div>

        {/* Right Logo Spacer / Optional Project Logo */}
        <div
          style={{
            width: '42mm',
            display: 'flex',
            justifyContent: 'flex-end',
            paddingTop: '4px',
          }}
        >
          {settings.projectLogoUrl && !projLogoErr && (
            <img
              src={settings.projectLogoUrl}
              alt="Project Emblem"
              onError={() => setProjLogoErr(true)}
              style={{ width: '16mm', height: '16mm', objectFit: 'contain' }}
            />
          )}
        </div>
      </div>

      {/* Top Memo & Date Rule */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: '1px solid #111111',
          borderBottom: '1px solid #111111',
          padding: '4px 4px 6px',
          marginTop: '4px',
          fontSize: '12px',
          fontWeight: 600,
          lineHeight: 1.35,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span>স্মারক নংঃ {notice.memoNo}</span>
        <span>তারিখঃ {notice.noticeDateBn}</span>
      </div>

      {/* Main Centered Underlined Title */}
      <div style={{ textAlign: 'center', margin: '10px 0 8px 0' }}>
        <h2
          style={{
            display: 'inline-block',
            fontSize: '15px',
            fontWeight: 800,
            borderBottom: '1.5px solid #111111',
            paddingBottom: '4px',
            lineHeight: 1.35,
            margin: 0,
            color: '#111111',
          }}
        >
          ভর্তি পরীক্ষার চূড়ান্ত ফলাফল &quot;{notice.courseTitle}&quot;
        </h2>
      </div>

      {/* Intro Paragraph */}
      <p
        style={{
          fontSize: '12.5px',
          lineHeight: 1.55,
          textAlign: 'justify',
          margin: '0 0 10px 0',
          color: '#111111',
        }}
      >
        {notice.introText}
      </p>

      {/* Shift-wise Roll Number Grids */}
      {!hasAnyRolls ? (
        <div
          style={{
            border: '1px dashed #9fb0a5',
            padding: '14px',
            textAlign: 'center',
            fontSize: '12px',
            color: '#5b6b63',
            marginBottom: '12px',
          }}
        >
          এই নোটিশে কোনো রোল নম্বর যোগ করা হয়নি। বাম/উপরের ফর্ম থেকে রোল লোড বা এন্ট্রি করুন।
        </div>
      ) : (
        <div style={{ marginBottom: '10px' }}>
          <RollGridBlock
            title="সকাল শিফট চূড়ান্ত ফলাফলের রোলসমূহ"
            rolls={notice.morningMeritRolls}
          />
          <RollGridBlock
            title="অপেক্ষমান তালিকার রোলসমূহ"
            rolls={notice.morningWaitingRolls}
          />
          <RollGridBlock
            title="বিকাল শিফট চূড়ান্ত ফলাফলের রোলসমূহ"
            rolls={notice.afternoonMeritRolls}
          />
          <RollGridBlock
            title="অপেক্ষমান তালিকার রোলসমূহ"
            rolls={notice.afternoonWaitingRolls}
          />
        </div>
      )}

      {/* Instructions Section */}
      {notice.instructions.length > 0 && (
        <div style={{ marginTop: '10px', marginBottom: '10px', pageBreakInside: 'avoid' }}>
          <p
            style={{
              fontSize: '12.5px',
              fontWeight: 800,
              margin: '0 0 4px 0',
              color: '#111111',
            }}
          >
            ভর্তি সংক্রান্ত জরুরি নির্দেশনাবলী:
          </p>
          <div style={{ paddingLeft: '6px', fontSize: '12px', lineHeight: 1.5 }}>
            {notice.instructions.map((inst, idx) => (
              <p key={idx} style={{ margin: '0 0 2px 0' }}>
                <strong>{inst.label}</strong> {inst.text}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Principal Signature Block (Right Aligned) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: '14px',
          marginBottom: '10px',
          pageBreakInside: 'avoid',
        }}
      >
        <div
          style={{
            minWidth: '58mm',
            textAlign: 'center',
            fontSize: '12px',
            lineHeight: 1.35,
          }}
        >
          {settings.principalSignatureUrl ? (
            <img
              src={settings.principalSignatureUrl}
              alt="অধ্যক্ষের স্বাক্ষর"
              style={{
                maxHeight: '13mm',
                maxWidth: '38mm',
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto 2px auto',
              }}
            />
          ) : (
            <div style={{ height: '11mm' }} />
          )}
          <p style={{ fontWeight: 800, margin: 0 }}>{notice.principalName}</p>
          <p style={{ margin: 0 }}>{notice.principalDesignation}</p>
          <p style={{ margin: 0 }}>
            {settings.instituteNameBn || 'কারিগরি প্রশিক্ষণ কেন্দ্র- রামু'}
          </p>
          <p style={{ margin: 0 }}>
            {settings.addressBn || 'জোয়ারিয়ানালা, রামু, কক্সবাজার- ৪৭৩০'}
          </p>
        </div>
      </div>

      {/* Bottom Repeat Memo & Date */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '12px',
          fontWeight: 600,
          marginTop: '10px',
          marginBottom: '8px',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span>স্মারক নং- {notice.memoNo}</span>
        <span>তারিখ: {notice.noticeDateBn}</span>
      </div>

      {/* CC Distribution List */}
      {notice.ccList.length > 0 && (
        <div style={{ fontSize: '11.5px', lineHeight: 1.48, pageBreakInside: 'avoid' }}>
          <p style={{ fontWeight: 800, margin: '0 0 3px 0' }}>
            সদয় অবগতি ও প্রয়োজনীয় কার্যার্থে অনুলিপি প্রেরণ করা হলো:
          </p>
          {notice.ccList.map((line, idx) => (
            <p key={idx} style={{ margin: '0 0 1px 0', paddingLeft: '6px' }}>
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
});
