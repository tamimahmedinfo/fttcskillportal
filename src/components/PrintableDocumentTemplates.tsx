import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { UnifiedReceiptEntry } from '../data/bulkDocuments';
import { numberToBengaliWords, numberToEnglishWords } from '../data/moneyReceipt';
import type { ApplicationRecord, SiteSettings } from '../types';

const PLACEHOLDER_PHOTO =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 144'%3E%3Crect width='120' height='144' fill='%23eef2f0'/%3E%3Ccircle cx='60' cy='50' r='24' fill='%2394a3b8'/%3E%3Cpath d='M20 132c0-22 18-38 40-38s40 16 40 38' fill='%2394a3b8'/%3E%3Ctext x='60' y='138' text-anchor='middle' font-family='sans-serif' font-size='10' fill='%23475569'%3EPHOTO%3C/text%3E%3C/svg%3E";

function useQrDataUrl(text: string): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!text) {
      setUrl('');
      return;
    }
    QRCode.toDataURL(text, {
      width: 120,
      margin: 1,
      color: { dark: '#0c3b2e', light: '#ffffff' },
    })
      .then((res) => {
        if (!cancelled) setUrl(res);
      })
      .catch(() => {
        if (!cancelled) setUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [text]);
  return url;
}

export interface AdmissionFormPrintDocProps {
  record: ApplicationRecord;
  settings: SiteSettings;
  printedAt: string;
}

export function AdmissionFormPrintDoc({
  record,
  settings,
  printedAt,
}: AdmissionFormPrintDocProps) {
  const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/support?tab=verify&ref=${encodeURIComponent(record.ref)}`;
  const qrUrl = useQrDataUrl(verifyUrl);
  const presentBn =
    [
      record.area ? `গ্রাম: ${record.area}` : '',
      record.postOffice ? `ডাকঘর: ${record.postOffice}` : '',
      record.upazila ? `উপজেলা: ${record.upazila}` : '',
      record.district ? `জেলা: ${record.district}` : '',
      record.division ? `বিভাগ: ${record.division}` : '',
    ]
      .filter(Boolean)
      .join(', ') || '—';
  const presentEn = [
    record.presentVillageEn ? `Vill: ${record.presentVillageEn}` : '',
    record.presentPostEn ? `Post: ${record.presentPostEn}` : '',
    record.presentUpazilaEn ? `Upazila: ${record.presentUpazilaEn}` : '',
    record.presentDistrictEn ? `Dist: ${record.presentDistrictEn}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const permanentBn =
    [
      record.permanentVillageBn ? `গ্রাম: ${record.permanentVillageBn}` : '',
      record.permanentPostBn ? `ডাকঘর: ${record.permanentPostBn}` : '',
      record.permanentUpazilaBn ? `উপজেলা: ${record.permanentUpazilaBn}` : '',
      record.permanentDistrictBn ? `জেলা: ${record.permanentDistrictBn}` : '',
      record.permanentDivisionBn ? `বিভাগ: ${record.permanentDivisionBn}` : '',
    ]
      .filter(Boolean)
      .join(', ') || presentBn;
  const permanentEn = [
    record.permanentVillageEn ? `Vill: ${record.permanentVillageEn}` : '',
    record.permanentPostEn ? `Post: ${record.permanentPostEn}` : '',
    record.permanentUpazilaEn ? `Upazila: ${record.permanentUpazilaEn}` : '',
    record.permanentDistrictEn ? `Dist: ${record.permanentDistrictEn}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const courseLabel = record.courseName || 'প্রশিক্ষণ কোর্স';

  return (
    <div
      className="pdf-wrapper-inner pdf-watermark-host bg-white text-[#14201b]"
      style={{
        width: '100%',
        minHeight: '296mm',
        padding: '9mm 12mm',
        position: 'relative',
        boxSizing: 'border-box',
      }}
    >
      <div className="top-info-bar">
        <div className="form-no">
          SERIAL / ROLL NO: <span>{record.ref}</span>
        </div>
        <div className="download-time">Printed: {printedAt}</div>
      </div>

      <div className="pdf-header">
        <img
          className="header-logo"
          src={settings.govtSealUrl || '/images/bd-seal.svg'}
          alt="BD Govt Logo"
        />
        <div className="header-text">
          <h3>{settings.govtHeaderLine1}</h3>
          <h3>{settings.govtHeaderLine2}</h3>
          <h2>{settings.instituteNameBn}</h2>
          <p>{settings.addressBn}</p>
          <div className="page-title-box">
            <div className="page-title">ADMISSION APPLICATION FORM</div>
          </div>
        </div>
        <div className="photo-box">
          <img
            src={record.photoData || PLACEHOLDER_PHOTO}
            alt={record.nameBn}
          />
        </div>
      </div>

      <div className="course-roll-section">
        <div className="course-line">
          ট্রেডের নাম:{' '}
          <span className="course-name">
            {courseLabel} ({record.batch || 'চলমান ব্যাচ'})
          </span>
        </div>
        <div className="roll-box">
          <p className="title">SERIAL / ROLL</p>
          <p className="roll-number">{record.ref}</p>
        </div>
      </div>

      <table className="pdf-table">
        <tbody>
          <tr>
            <th style={{ width: '24%' }}>০১. প্রশিক্ষণার্থীর নাম (বাংলায়)</th>
            <td style={{ width: '26%' }}>{record.nameBn}</td>
            <th style={{ width: '22%' }}>ইংরেজিতে (বড় অক্ষরে)</th>
            <td style={{ width: '28%' }}>{(record.nameEn || '').toUpperCase()}</td>
          </tr>
          <tr>
            <th>০২. পিতার নাম (বাংলায়)</th>
            <td>{record.fnameBn}</td>
            <th>ইংরেজিতে (বড় অক্ষরে)</th>
            <td>{(record.fnameEn || '').toUpperCase()}</td>
          </tr>
          <tr>
            <th>০৩. মাতার নাম (বাংলায়)</th>
            <td>{record.mnameBn}</td>
            <th>ইংরেজিতে (বড় অক্ষরে)</th>
            <td>{(record.mnameEn || '').toUpperCase()}</td>
          </tr>
          <tr>
            <th>০৪. প্রার্থীর মোবাইল</th>
            <td className="tabular-nums">{record.mobile}</td>
            <th>অভিভাবকের মোবাইল</th>
            <td className="tabular-nums">{record.gMobile || '—'}</td>
          </tr>
          <tr>
            <th>০৫. প্রার্থীর ই-মেইল</th>
            <td>{record.email || 'প্রযোজ্য নয়'}</td>
            <th>০৬. জাতীয় পরিচয়পত্র (NID)</th>
            <td className="tabular-nums">{record.nid || '—'}</td>
          </tr>
          <tr>
            <th>০৭. বর্তমান ঠিকানা (বাংলা)</th>
            <td colSpan={3}>{presentBn}</td>
          </tr>
          {presentEn && (
            <tr>
              <th>০৮. বর্তমান ঠিকানা (ইংরেজি)</th>
              <td colSpan={3}>{presentEn}</td>
            </tr>
          )}
          <tr>
            <th>০৯. স্থায়ী ঠিকানা (বাংলা)</th>
            <td colSpan={3}>{permanentBn}</td>
          </tr>
          {permanentEn && (
            <tr>
              <th>১০. স্থায়ী ঠিকানা (ইংরেজি)</th>
              <td colSpan={3}>{permanentEn}</td>
            </tr>
          )}
          <tr>
            <th>১১. শিক্ষাগত যোগ্যতা</th>
            <td>
              {record.edu || '—'} {record.inst ? `(${record.inst})` : ''}
            </td>
            <th>১৩. ধর্ম ও জাতীয়তা</th>
            <td>
              {record.religion || 'ইসলাম'} · {record.nationality || 'বাংলাদেশি'}
            </td>
          </tr>
          <tr>
            <th>১৪. জন্ম তারিখ ও পেশা</th>
            <td>
              {record.dob || '—'} · {record.profession || '—'}
              {record.maritalStatus ? ` (${record.maritalStatus})` : ''}
            </td>
            <th>শিফট ও অন্যান্য</th>
            <td className="shift-highlight">
              {record.shift} · পাসপোর্ট: {record.hasPassport || 'না'}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="instruction-box">
        <strong>১৬. সংযোজন ও অঙ্গীকার:</strong> (ক) NID ফটোকপি (খ) শিক্ষাগত যোগ্যতার সনদপত্রের ফটোকপি (গ) ২ কপি পাসপোর্ট সাইজের ছবি। &ldquo;আমি এই মর্মে অঙ্গীকার করছি যে, অত্র প্রতিষ্ঠানে ভর্তির পর শিক্ষা প্রতিষ্ঠানের সকল আইন ও নিয়ম-কানুন পালন করতে বাধ্য থাকব।&rdquo;
      </div>

      <div className="status-section">
        <div className="candidate-sig-wrap">
          {record.signatureData ? (
            <img
              src={record.signatureData}
              alt="প্রার্থীর স্বাক্ষর"
              className="sig-slot-img"
            />
          ) : (
            <div className="sig-slot-spacer"></div>
          )}
          <div className="candidate-sig">প্রার্থীর স্বাক্ষর ও তারিখ</div>
        </div>
        <div className="admission-status">
          <strong>অবস্থা / Admission Status:</strong>
          <div className="checkbox-group">
            <span>[{record.appStatus === 'নির্বাচিত' ? '✓' : ' '}] নির্বাচিত</span>
            <span>[{record.appStatus === 'অপেক্ষমাণ' ? '✓' : ' '}] অপেক্ষমাণ</span>
            <span>[{record.appStatus === 'বাতিল' ? '✓' : ' '}] বাতিল</span>
          </div>
        </div>
      </div>

      <div className="office-use-box">
        <div className="office-use-title">
          <span>(অফিস কর্তৃক পূরণীয় / FOR OFFICE USE)</span>
        </div>
        <div className="office-use-grid">
          <div>
            ভর্তি পরীক্ষার রোল নং: <strong className="tabular-nums">{record.ref}</strong>
          </div>
          <div>
            কোর্সের নাম: <strong>{courseLabel}</strong>
          </div>
          <div>
            লেভেল: <strong>{record.level || 'Short Course'}</strong>
          </div>
          <div>
            ব্যাচ নং: <strong>{record.batch || '—'}</strong>
          </div>
          <div>
            সাইকেল নং: <strong>{record.cycleNo || '—'}</strong>
          </div>
          <div>
            তারিখ: <strong className="tabular-nums">{record.timestamp || '—'}</strong>
          </div>
        </div>
        <div className="office-sigs">
          <div className="office-sigs-tier-top">
            <div className="office-sig-item">
              {record.guardianSignatureData ? (
                <img
                  src={record.guardianSignatureData}
                  alt="অভিভাবকের স্বাক্ষর"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <span>অভিভাবকের স্বাক্ষর ও তারিখ</span>
            </div>
            <div className="office-sig-item">
              {settings.instructorSignatureUrl ? (
                <img
                  src={settings.instructorSignatureUrl}
                  alt="প্রশিক্ষকের স্বাক্ষর"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <span>প্রশিক্ষকের স্বাক্ষর ও তারিখ</span>
            </div>
          </div>
          <div className="office-sigs-tier-bottom">
            <div className="office-sig-item office-sig-item-authority">
              {settings.principalSignatureUrl ? (
                <img
                  src={settings.principalSignatureUrl}
                  alt="অধ্যক্ষের স্বাক্ষর ও সিল"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <span>অধ্যক্ষের স্বাক্ষর, তারিখ ও সিল</span>
            </div>
          </div>
        </div>
      </div>

      <div className="qr-section">
        <div>
          <p className="qr-verify-title">ONLINE FORM VERIFICATION</p>
          <p className="qr-verify-sub">
            Admission Roll: {record.ref} · {settings.instituteNameEn}
          </p>
          <p className="qr-verify-sub">
            IT Support: {settings.supportName} | {settings.supportPhone}
          </p>
        </div>
        <div className="qr-scan-wrap">
          <p className="qr-scan-label">SCAN TO VERIFY</p>
          {qrUrl && <img src={qrUrl} alt="QR" width={60} height={60} />}
        </div>
      </div>
    </div>
  );
}

export interface AdmitCardPrintDocProps {
  record: ApplicationRecord;
  settings: SiteSettings;
  printedAt: string;
  compact?: boolean;
}

export function AdmitCardPrintDoc({
  record,
  settings,
  printedAt,
  compact = false,
}: AdmitCardPrintDocProps) {
  const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/support?tab=verify&ref=${encodeURIComponent(record.ref)}`;
  const qrUrl = useQrDataUrl(verifyUrl);
  const courseLabel = record.courseName || 'প্রশিক্ষণ কোর্স';

  if (compact) {
    return (
      <div className="admit-compact-card">
        <div className="flex items-center justify-between text-[9.5px] font-bold text-[#4b584f] border-b border-dashed border-[#cbd5d0] pb-1 mb-2">
          <span className="tabular-nums">
            ROLL NO: <strong className="text-[#0c3b2e]">{record.ref}</strong>
          </span>
          <span>Printed: {printedAt}</span>
        </div>

        <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#0c3b2e]">
          <img
            src={settings.govtSealUrl || '/images/bd-seal.svg'}
            alt="Logo"
            className="w-11 h-11 object-contain shrink-0"
          />
          <div className="flex-1 text-center min-w-0">
            <p className="text-[9.5px] font-bold text-[#14634a] leading-tight">
              {settings.govtHeaderLine1}
            </p>
            <h3 className="text-[13.5px] font-extrabold text-[#0c3b2e] leading-snug">
              {settings.instituteNameBn}
            </h3>
            <p className="text-[9.5px] text-[#5b6b63] leading-tight">{settings.addressBn}</p>
            <div className="inline-block mt-1 px-3 py-0.5 bg-[#0c3b2e] text-white rounded text-[9.5px] font-extrabold tracking-wide">
              প্রবেশ পত্র / ADMISSION ADMIT CARD
            </div>
          </div>
          <div className="w-[21mm] h-[25mm] border border-[#0c3b2e] rounded overflow-hidden shrink-0 bg-[#f8fafc]">
            <img
              src={record.photoData || PLACEHOLDER_PHOTO}
              alt={record.nameBn}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 my-2 p-1.5 rounded bg-[#f5f7f5] border border-[#cbd5d0] text-[10px]">
          <div className="space-y-0.5 min-w-0">
            <p className="font-bold text-[#0c3b2e]">
              ট্রেড: {courseLabel} ({record.batch || 'চলমান ব্যাচ'})
            </p>
            <p className="text-[#334155] tabular-nums">
              <strong>তারিখ:</strong> {record.examDate || 'ঘোষণা সাপেক্ষে'} ·{' '}
              <strong>সময়:</strong> {record.examTime || 'সকাল ১০:০০'} ·{' '}
              <strong>শিফট:</strong> {record.shift}
            </p>
          </div>
          <div className="text-center border-2 border-[#0c3b2e] bg-white rounded px-2.5 py-1 shrink-0">
            <p className="text-[8px] font-bold text-[#64748b] leading-none">ROLL</p>
            <p className="text-[12px] font-extrabold text-[#0c3b2e] tabular-nums leading-tight mt-0.5">
              {record.ref}
            </p>
          </div>
        </div>

        <table className="sheet-table sheet-table-compact">
          <colgroup>
            <col style={{ width: '21%' }} />
            <col style={{ width: '29%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '30%' }} />
          </colgroup>
          <tbody>
            <tr>
              <th>প্রার্থীর নাম</th>
              <td colSpan={3} className="font-extrabold text-[10.5px]">
                {record.nameBn} ({(record.nameEn || '').toUpperCase()})
              </td>
            </tr>
            <tr>
              <th>পিতার নাম</th>
              <td>{record.fnameBn}</td>
              <th>মাতার নাম</th>
              <td>{record.mnameBn}</td>
            </tr>
            <tr>
              <th>মোবাইল নম্বর</th>
              <td className="tabular-nums font-bold">{record.mobile}</td>
              <th>NID / জন্ম তারিখ</th>
              <td className="tabular-nums">
                {record.nid || '—'} · {record.dob || '—'}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="flex items-end justify-between gap-3 mt-2.5 pt-1">
          <div className="flex items-end gap-4 flex-1 text-[9.5px] font-bold text-[#1e293b]">
            <div className="text-center min-w-[28mm]">
              {record.signatureData ? (
                <img
                  src={record.signatureData}
                  alt="Candidate Sig"
                  className="h-7 mx-auto object-contain mb-0.5"
                />
              ) : (
                <div className="h-7"></div>
              )}
              <div className="border-t border-[#1e293b] pt-0.5">প্রার্থীর স্বাক্ষর</div>
            </div>
            <div className="text-center min-w-[30mm]">
              {settings.instructorSignatureUrl ? (
                <img
                  src={settings.instructorSignatureUrl}
                  alt="Instructor Sig"
                  className="h-7 mx-auto object-contain mb-0.5"
                />
              ) : (
                <div className="h-7"></div>
              )}
              <div className="border-t border-[#1e293b] pt-0.5">প্রশিক্ষকের স্বাক্ষর</div>
            </div>
            <div className="text-center min-w-[30mm]">
              {settings.principalSignatureUrl ? (
                <img
                  src={settings.principalSignatureUrl}
                  alt="Principal Sig"
                  className="h-7 mx-auto object-contain mb-0.5"
                />
              ) : (
                <div className="h-7"></div>
              )}
              <div className="border-t border-[#1e293b] pt-0.5">অধ্যক্ষের স্বাক্ষর</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-dashed border-[#cbd5d0]">
            <div className="text-right text-[8.5px] text-[#475569] leading-tight max-w-[44mm]">
              <p className="font-extrabold text-[#0c3b2e]">নির্দেশনা:</p>
              <p>মূল NID ও প্রবেশপত্র সাথে আনুন। পরীক্ষার ১৫ মিনিট পূর্বে উপস্থিত হন।</p>
            </div>
            {qrUrl && (
              <img src={qrUrl} alt="QR" width={46} height={46} className="shrink-0" />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pdf-wrapper-inner bg-white text-[#14201b]"
      style={{
        width: '100%',
        minHeight: '296mm',
        padding: '10mm 12mm',
        boxSizing: 'border-box',
      }}
    >
      <div className="admit-border">
        <div className="top-info-bar top-info-bar-admit">
          <div className="form-no">
            ROLL NO: <span>{record.ref}</span>
          </div>
          <div className="download-time">Printed: {printedAt}</div>
        </div>

        <div className="pdf-header pdf-header-admit">
          <img
            className="header-logo"
            src={settings.govtSealUrl || '/images/bd-seal.svg'}
            alt="BD Govt Logo"
          />
          <div className="header-text">
            <h3>{settings.govtHeaderLine1}</h3>
            <h3>{settings.govtHeaderLine2}</h3>
            <h2>{settings.instituteNameBn}</h2>
            <p>{settings.addressBn}</p>
          </div>
          <div className="photo-box">
            <img
              src={record.photoData || PLACEHOLDER_PHOTO}
              alt={record.nameBn}
            />
          </div>
        </div>

        <div className="page-title-box page-title-box-admit">
          <div className="page-title">প্রবেশ পত্র / ADMISSION TEST ADMIT CARD</div>
        </div>

        <div className="course-line course-line-admit">
          ট্রেডের নাম / Applied Course:{' '}
          <span className="course-name">
            {courseLabel} ({record.batch || 'চলমান ব্যাচ'})
          </span>
        </div>

        <div className="exam-info">
          <div>
            <p className="exam-info-line">
              <strong className="exam-info-label">পরীক্ষার তারিখ / EXAM DATE:</strong>{' '}
              {record.examDate || 'To Be Announced'}
            </p>
            <p className="exam-info-line">
              <strong className="exam-info-label">পরীক্ষার সময় / TIME:</strong>{' '}
              {record.examTime || '10:00 AM'}
            </p>
            <p className="exam-info-line-last">
              <strong className="exam-info-label">কেন্দ্র / VENUE:</strong>{' '}
              {settings.instituteNameEn}
            </p>
          </div>
          <div className="roll-box">
            <p className="title">ADMISSION ROLL</p>
            <p className="roll-number">{record.ref}</p>
          </div>
        </div>

        <table className="pdf-table pdf-table-admit">
          <tbody>
            <tr>
              <th style={{ width: '25%' }}>ভর্তি পরীক্ষার রোল নং</th>
              <td className="admit-roll-cell" style={{ width: '25%' }}>
                {record.ref}
              </td>
              <th className="admit-shift-th" style={{ width: '22%' }}>
                APPLIED SHIFT
              </th>
              <td className="admit-shift-td" style={{ width: '28%' }}>
                {record.shift}
              </td>
            </tr>
            <tr>
              <th>প্রার্থীর পূর্ণনাম (বাংলা ও ইংরেজি)</th>
              <td colSpan={3} className="admit-candidate-name">
                {record.nameBn} ({(record.nameEn || '').toUpperCase()})
              </td>
            </tr>
            <tr>
              <th>পিতার নাম (বাংলায়)</th>
              <td>{record.fnameBn}</td>
              <th>মাতার নাম (বাংলায়)</th>
              <td>{record.mnameBn}</td>
            </tr>
            <tr>
              <th>NID NUMBER</th>
              <td className="tabular-nums">{record.nid || '—'}</td>
              <th>ব্যাচ / লেভেল</th>
              <td>
                {record.batch || '—'} {record.level ? `· ${record.level}` : ''}
              </td>
            </tr>
            <tr>
              <th>MOBILE NUMBER</th>
              <td className="tabular-nums">{record.mobile}</td>
              <th>DATE OF BIRTH</th>
              <td className="tabular-nums">{record.dob || '—'}</td>
            </tr>
          </tbody>
        </table>

        <div className="signatures">
          <div className="sig-tier-top">
            <div className="sign-line">
              {record.signatureData ? (
                <img
                  src={record.signatureData}
                  alt="প্রার্থীর স্বাক্ষর"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <div className="sign-line-label">প্রার্থীর স্বাক্ষর</div>
            </div>
            <div className="sign-line">
              {settings.instructorSignatureUrl ? (
                <img
                  src={settings.instructorSignatureUrl}
                  alt="প্রশিক্ষকের স্বাক্ষর"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <div className="sign-line-label">প্রশিক্ষকের স্বাক্ষর ও তারিখ</div>
            </div>
          </div>
          <div className="sig-tier-bottom">
            <div className="sign-line sign-line-authority">
              {settings.principalSignatureUrl ? (
                <img
                  src={settings.principalSignatureUrl}
                  alt="অধ্যক্ষের স্বাক্ষর ও সিল"
                  className="sig-slot-img"
                />
              ) : (
                <div className="sig-slot-spacer"></div>
              )}
              <div className="sign-line-label">অধ্যক্ষের স্বাক্ষর, তারিখ ও সিল</div>
            </div>
          </div>
        </div>

        <div className="qr-section qr-section-admit">
          <div>
            <p className="exam-inst-title">EXAM INSTRUCTIONS</p>
            <p className="exam-inst-line">
              1. Bring this printed Admit Card &amp; original NID to the exam hall.
            </p>
            <p className="exam-inst-line">
              2. Mobile phones are strictly prohibited during the exam.
            </p>
            <p className="exam-inst-line-last">
              3. Candidates must arrive at the venue 15 minutes before the exam.
            </p>
          </div>
          {qrUrl && <img src={qrUrl} alt="QR" width={76} height={76} />}
        </div>
      </div>
    </div>
  );
}

export interface MoneyReceiptPrintDocProps {
  receipt: UnifiedReceiptEntry;
  settings: SiteSettings;
  layout?: 'classic' | 'dual_copy';
}

export function MoneyReceiptPrintDoc({
  receipt,
  settings,
  layout = 'dual_copy',
}: MoneyReceiptPrintDocProps) {
  const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/support?tab=verify&receipt=${encodeURIComponent(receipt.receiptNo)}`;
  const qrUrl = useQrDataUrl(verifyUrl);
  const bnWords = numberToBengaliWords(receipt.paidAmount);
  const enWords = numberToEnglishWords(receipt.paidAmount);

  const stampText =
    receipt.status === 'বাতিল'
      ? 'বাতিল / VOID'
      : receipt.status === 'আংশিক'
        ? 'আংশিক / PARTIAL'
        : receipt.status === 'বকেয়া'
          ? 'বকেয়া / DUE'
          : 'পরিশোধিত / PAID';

  const stampClass =
    receipt.status === 'বাতিল'
      ? 'border-red-600 text-red-700 bg-red-50'
      : receipt.status === 'আংশিক' || receipt.status === 'বকেয়া'
        ? 'border-amber-600 text-amber-800 bg-amber-50'
        : 'border-emerald-700 text-emerald-800 bg-emerald-50';

  const renderCopy = (copyLabel?: string, compact = false) => (
    <div
      className={`receipt-print-card bg-white rounded-xl border-2 border-[#0c3b2e] text-[#111827] ${
        compact ? 'p-4 space-y-2.5' : 'p-6 space-y-4'
      }`}
    >
      {copyLabel && (
        <div className="flex items-center justify-between text-[9.5px] font-extrabold uppercase tracking-wider text-[#4b5563] border-b border-dashed border-[#cbd5e1] pb-1">
          <span>{copyLabel}</span>
          <span className="tabular-nums">{receipt.receiptNo}</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-3 pb-2.5 border-b-2 border-[#0c3b2e]">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={settings.govtSealUrl || '/images/bd-seal.svg'}
            alt="Logo"
            className={`${compact ? 'w-10 h-10' : 'w-12 h-12'} object-contain shrink-0`}
          />
          <div className="min-w-0">
            <h2
              className={`${compact ? 'text-[14px]' : 'text-[17px]'} font-extrabold text-[#0c3b2e] leading-tight`}
            >
              {settings.instituteNameBn}
            </h2>
            <p className="text-[10px] font-semibold text-[#4b5563] leading-snug">
              {settings.instituteNameEn}
            </p>
            <p className="text-[9.5px] text-[#6b7280] leading-snug">{settings.addressBn}</p>
          </div>
        </div>
        <div className="text-right shrink-0 space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded bg-[#0c3b2e] text-white text-[10px] font-extrabold tracking-wide">
            MONEY RECEIPT
          </span>
          <p className="text-[10px] font-bold text-[#111827] tabular-nums">
            নং: {receipt.receiptNo}
          </p>
          <p className="text-[9.5px] text-[#4b5563] tabular-nums">
            তারিখ: {receipt.issuedDate}
          </p>
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-x-4 gap-y-1.5 ${compact ? 'text-[10.5px]' : 'text-[11.5px]'}`}>
        <div>
          <span className="text-[#64748b] font-semibold">প্রদানকারীর নাম: </span>
          <strong className="text-[#0f172a]">{receipt.payerNameBn}</strong>
        </div>
        <div>
          <span className="text-[#64748b] font-semibold">রোল / রেফারেন্স: </span>
          <strong className="tabular-nums">{receipt.payerRef || '—'}</strong>
        </div>
        <div>
          <span className="text-[#64748b] font-semibold">কোর্স / ট্রেড: </span>
          <strong>{receipt.courseName}</strong>
        </div>
        <div>
          <span className="text-[#64748b] font-semibold">ব্যাচ / মোবাইল: </span>
          <strong className="tabular-nums">
            {receipt.batchTitle ? `${receipt.batchTitle} · ` : ''}
            {receipt.mobile}
          </strong>
        </div>
        <div>
          <span className="text-[#64748b] font-semibold">মাধ্যম: </span>
          <strong>{receipt.method}</strong>
        </div>
        <div>
          <span className="text-[#64748b] font-semibold">TrxID: </span>
          <strong className="tabular-nums">{receipt.trxRef || '—'}</strong>
        </div>
      </div>

      <table className="sheet-table">
        <colgroup>
          <col style={{ width: '9%' }} />
          <col style={{ width: '49%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '15%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>ক্রম</th>
            <th>বিবরণ / ফি খাত</th>
            <th>সংখ্যা</th>
            <th>হার (৳)</th>
            <th>মোট (৳)</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, idx) => (
            <tr key={item.id || idx}>
              <td className="text-center tabular-nums">{idx + 1}</td>
              <td className="font-semibold">{item.title}</td>
              <td className="text-center tabular-nums">{item.qty}</td>
              <td className="text-right tabular-nums">{Number(item.unitPrice).toLocaleString('en-US')}</td>
              <td className="text-right font-bold tabular-nums">{Number(item.lineTotal).toLocaleString('en-US')}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-1.5 text-[10px]">
          <p className="leading-snug">
            <strong className="text-[#0c3b2e]">কথায় (বাংলা):</strong> {bnWords} টাকা মাত্র।
          </p>
          <p className="leading-snug text-[#475569]">
            <strong>In Words:</strong> {enWords} Taka Only.
          </p>
          <div className="pt-1 flex items-center gap-2">
            <span className={`inline-block px-2.5 py-0.5 border-2 rounded font-extrabold text-[10px] ${stampClass}`}>
              {stampText}
            </span>
            {receipt.remarks && (
              <span className="text-[#475569]">মন্তব্য: {receipt.remarks}</span>
            )}
          </div>
        </div>
        <div className="w-48 text-[10.5px] space-y-0.5 border border-[#cbd5d0] rounded-lg p-2 bg-[#f8faf9] shrink-0 tabular-nums">
          <div className="flex justify-between">
            <span>উপ-মোট:</span>
            <span>৳{receipt.subtotal.toLocaleString('en-US')}</span>
          </div>
          {receipt.discount > 0 && (
            <div className="flex justify-between text-[#15803d]">
              <span>ছাড়:</span>
              <span>-৳{receipt.discount.toLocaleString('en-US')}</span>
            </div>
          )}
          <div className="flex justify-between font-extrabold text-[#0c3b2e] border-t border-[#cbd5d0] pt-1">
            <span>পরিশোধিত:</span>
            <span>৳{receipt.paidAmount.toLocaleString('en-US')}</span>
          </div>
          {receipt.dueAmount > 0 && (
            <div className="flex justify-between font-bold text-[#b42318]">
              <span>বকেয়া:</span>
              <span>৳{receipt.dueAmount.toLocaleString('en-US')}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-end justify-between gap-4 pt-2">
        <div className="flex items-center gap-2.5">
          {qrUrl && <img src={qrUrl} alt="QR" width={compact ? 48 : 60} height={compact ? 48 : 60} />}
          <div className="text-[9px] text-[#64748b] leading-snug">
            <p className="font-bold text-[#0c3b2e]">QR যাচাইযোগ্য রসিদ</p>
            <p>প্রস্তুতকারী: {receipt.issuedBy}</p>
          </div>
        </div>
        <div className="flex items-end gap-8 text-[10px] font-bold text-[#1e293b]">
          <div className="text-center min-w-[30mm]">
            <div className="h-7"></div>
            <div className="border-t border-[#1e293b] pt-0.5">প্রদানকারীর স্বাক্ষর</div>
          </div>
          <div className="text-center min-w-[32mm]">
            {settings.principalSignatureUrl ? (
              <img
                src={settings.principalSignatureUrl}
                alt="Authorized Sig"
                className="h-7 mx-auto object-contain mb-0.5"
              />
            ) : (
              <div className="h-7"></div>
            )}
            <div className="border-t border-[#1e293b] pt-0.5">হিসাবরক্ষক / কর্তৃপক্ষ</div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="bg-white"
      style={{
        width: '100%',
        minHeight: '296mm',
        padding: layout === 'dual_copy' ? '6mm 8mm' : '12mm 12mm',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: layout === 'dual_copy' ? 'space-between' : 'flex-start',
        gap: layout === 'dual_copy' ? '4mm' : '0',
      }}
    >
      {layout === 'dual_copy' ? (
        <>
          {renderCopy('অফিস কপি / OFFICE COPY', true)}
          <div className="batch-cut-divider">✂ এখান থেকে কাটুন / CUT ALONG THIS LINE</div>
          {renderCopy('প্রশিক্ষণার্থী কপি / TRAINEE COPY', true)}
        </>
      ) : (
        renderCopy(undefined, false)
      )}
    </div>
  );
}
