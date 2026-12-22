import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { PaymentSimulationModal } from '../components/PaymentSimulationModal';
import { PdfTemplateSelectorBar } from '../components/PdfTemplateSelectorBar';
import { PortalLoader } from '../components/PortalLoader';
import { resolveSettingTemplate } from '../data/pdfTemplates';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { getAdminAuthToken } from '../utils/adminAuth';
import { getStudentAuthToken } from '../hooks/useStudentSession';
import { sanitizePhoneInput } from '../utils/bengaliText';
import type { ApplicationRecord, PdfTemplateId, SearchResponse } from '../types';
import { exportElementToA4Pdf } from '../utils/pdfExport';

const PLACEHOLDER_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 90"><rect width="74" height="90" fill="#eef1ec"/><circle cx="37" cy="34" r="14" fill="#c8d1c9"/><path d="M8 90c2-22 14-30 29-30s27 8 29 30z" fill="#c8d1c9"/></svg>'
  );

function formatDownloadedTime(): string {
  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(now.getDate()).padStart(2, '0');
  const mmm = months[now.getMonth()];
  const yyyy = now.getFullYear();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dd}-${mmm}-${yyyy} ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
}

interface DownloadPageProps {
  refNo: string;
  docType: 'app' | 'admit';
  onNavigate: (path: string) => void;
}

export function DownloadPage({ refNo, docType, onNavigate }: DownloadPageProps) {
  const settings = useSiteSettings();
  const [record, setRecord] = useState<ApplicationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [photoSrc, setPhotoSrc] = useState<string>(PLACEHOLDER_PHOTO);
  const [downloadedAt] = useState<string>(() => formatDownloadedTime());
  const [generating, setGenerating] = useState(false);
  const [suggestedFee, setSuggestedFee] = useState<number>(500);
  const [showPayModal, setShowPayModal] = useState(false);
  const [templateOverride, setTemplateOverride] = useState<PdfTemplateId | null>(null);
  const [fitToScreen, setFitToScreen] = useState(true);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [unscaledHeight, setUnscaledHeight] = useState(1123);
  const [requiresVerification, setRequiresVerification] = useState(false);
  const [verifyMobile, setVerifyMobile] = useState('');
  const [verifiedMobile, setVerifiedMobile] = useState('');
  const pdfWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // A4 width at 96dpi is ~794px; auto-scale cleanly on mobile & tablet portrait
  const a4Px = 794;
  const isNarrowPreview = viewportWidth < 830;
  const previewScale =
    isNarrowPreview && fitToScreen && !generating
      ? Math.max(0.36, Math.min(1, (viewportWidth - 24) / a4Px))
      : 1;

  const defaultTemplate = resolveSettingTemplate(
    settings,
    docType === 'admit' ? 'admitCardTemplate' : 'applicationFormTemplate'
  );
  const activeTemplate: PdfTemplateId = templateOverride || defaultTemplate;

  useEffect(() => {
    const el = pdfWrapperRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = el.offsetHeight;
      if (h > 0) setUnscaledHeight(h);
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, record, docType, activeTemplate]);

  useEffect(() => {
    setTemplateOverride(null);
  }, [docType]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRequiresVerification(false);

    const authToken = getAdminAuthToken() || getStudentAuthToken();
    const headers: Record<string, string> = {};
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const mobileQuery = verifiedMobile ? `&mobile=${encodeURIComponent(verifiedMobile)}` : '';

    fetch(`/api/application?ref=${encodeURIComponent(refNo)}${mobileQuery}`, { headers })
      .then(async (res) => ({
        status: res.status,
        json: (await res.json()) as SearchResponse & { code?: string },
      }))
      .then(async ({ status, json }) => {
        if (!active) return;
        if (status === 403 && json.code === 'VERIFICATION_REQUIRED') {
          setRecord(null);
          setRequiresVerification(true);
          setError(
            verifiedMobile
              ? json.message || 'প্রদত্ত মোবাইল নম্বরটি এই আবেদনের সাথে মিলছে না।'
              : null
          );
          setLoading(false);
          return;
        }
        if (json.status !== 'success' || !json.data) {
          setRecord(null);
          setError(json.message || 'আবেদনপত্রটি পাওয়া যায়নি।');
          setLoading(false);
          return;
        }
        const data = json.data;
        setRequiresVerification(false);
        setRecord(data);
        if (json.suggestedFee !== undefined) {
          setSuggestedFee(json.suggestedFee);
        }
        setPhotoSrc(data.photoData || PLACEHOLDER_PHOTO);

        const qrPayload = `Roll: ${data.ref} | Session: ${data.batch || 'Jan-Mar 2027'}`;
        const qrDataUrl = await QRCode.toDataURL(qrPayload, {
          width: 160,
          margin: 1,
        });
        if (active) {
          setQrUrl(qrDataUrl);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError('সার্ভার থেকে তথ্য লোড করা যায়নি।');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [refNo, verifiedMobile]);

  function handleVerifySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = sanitizePhoneInput(verifyMobile);
    if (cleaned.length !== 11 || !cleaned.startsWith('01')) {
      setError('সঠিক ১১ ডিজিটের নিবন্ধিত মোবাইল নম্বর (01XXXXXXXXX) লিখুন।');
      return;
    }
    setError(null);
    setVerifiedMobile(cleaned);
  }

  async function handleDownloadPdf() {
    if (!pdfWrapperRef.current || !record) return;
    setGenerating(true);
    const fileName =
      docType === 'admit' ? `${record.ref}_AdmitCard.pdf` : `${record.ref}_Application.pdf`;

    try {
      await exportElementToA4Pdf({
        element: pdfWrapperRef.current,
        filename: fileName,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
      });
    } catch (err) {
      console.error('PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন অথবা প্রিন্ট বাটন ব্যবহার করুন।',
      });
    } finally {
      setGenerating(false);
    }
  }

  const courseLabel = record?.courseName || 'Driving with Automechanics';
  const presentBn = record
    ? [
        record.area ? `গ্রাম: ${record.area}` : '',
        record.postOffice ? `ডাকঘর: ${record.postOffice}` : '',
        record.upazila ? `উপজেলা: ${record.upazila}` : '',
        record.district ? `জেলা: ${record.district}` : '',
        record.division ? `বিভাগ: ${record.division}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const presentEn = record
    ? [
        record.presentVillageEn ? `Vill: ${record.presentVillageEn}` : '',
        record.presentPostEn ? `Post: ${record.presentPostEn}` : '',
        record.presentUpazilaEn ? `Upazila: ${record.presentUpazilaEn}` : '',
        record.presentDistrictEn ? `Dist: ${record.presentDistrictEn}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const permanentBn = record
    ? [
        record.permanentVillageBn ? `গ্রাম: ${record.permanentVillageBn}` : '',
        record.permanentPostBn ? `ডাকঘর: ${record.permanentPostBn}` : '',
        record.permanentUpazilaBn ? `উপজেলা: ${record.permanentUpazilaBn}` : '',
        record.permanentDistrictBn ? `জেলা: ${record.permanentDistrictBn}` : '',
        record.permanentDivisionBn ? `বিভাগ: ${record.permanentDivisionBn}` : '',
      ]
        .filter(Boolean)
        .join(', ') || presentBn
    : '';
  const permanentEn = record
    ? [
        record.permanentVillageEn ? `Vill: ${record.permanentVillageEn}` : '',
        record.permanentPostEn ? `Post: ${record.permanentPostEn}` : '',
        record.permanentUpazilaEn ? `Upazila: ${record.permanentUpazilaEn}` : '',
        record.permanentDistrictEn ? `Dist: ${record.permanentDistrictEn}` : '',
      ]
        .filter(Boolean)
        .join(', ') || presentEn
    : '';

  return (
    <>
      <div className="download-panel" id="downloadPanel">
        <a
          href="/"
          className="btn-back"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
        >
          <i className="bi bi-arrow-left" aria-hidden="true"></i> পোর্টালে ফিরুন
        </a>
        <div className="flex flex-wrap items-center gap-2">
          {!loading && !error && record && (
            <PdfTemplateSelectorBar
              value={activeTemplate}
              onChange={setTemplateOverride}
              label={docType === 'admit' ? 'প্রবেশপত্র টেমপ্লেট' : 'ফরম টেমপ্লেট'}
            />
          )}
          {!loading && !error && record && record.paymentStatus !== 'পরিশোধিত' && suggestedFee > 0 && (
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="px-3.5 py-2 rounded-lg bg-[#3668b8] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap hover:bg-[#2a5599]"
            >
              <i className="bi bi-credit-card-2-front-fill mr-1.5" aria-hidden="true"></i>
              অনলাইন ফি পেমেন্ট গেটওয়ে (৳{suggestedFee})
            </button>
          )}
          {!loading && !error && record && isNarrowPreview && (
            <button
              type="button"
              onClick={() => setFitToScreen((prev) => !prev)}
              className="no-print px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <i
                className={`bi ${fitToScreen ? 'bi-zoom-in' : 'bi-aspect-ratio'} mr-1`}
                aria-hidden="true"
              ></i>
              {fitToScreen ? '১০০% সাইজ' : 'স্ক্রিনে ফিট'}
            </button>
          )}
          <button
            type="button"
            className="btn-save"
            disabled={loading || !!error || generating}
            onClick={() => void handleDownloadPdf()}
          >
            <i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i>{' '}
            {generating ? 'পিডিএফ তৈরি হচ্ছে...' : 'পিডিএফ ডাউনলোড করুন'}
          </button>
        </div>
      </div>

      {loading && (
        <main className="wrap">
          <div className="card-box">
            <PortalLoader
              mode="section"
              label="তথ্য লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন..."
              emblemUrl={settings.faviconUrl || settings.govtSealUrl}
              instituteName={settings.instituteNameBn}
            />
          </div>
        </main>
      )}

      {!loading && requiresVerification && (
        <main className="wrap">
          <div className="card-box max-w-md mx-auto space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] grid place-items-center shrink-0">
                <i className="bi bi-shield-lock-fill text-xl" aria-hidden="true"></i>
              </div>
              <div>
                <h3 className="card-heading">নিরাপদ তথ্য যাচাই</h3>
                <p className="card-sub mb-0">
                  প্রশিক্ষণার্থীর ব্যক্তিগত তথ্যের সুরক্ষার জন্য শুধুমাত্র আবেদনকারী নিজেই নিবন্ধিত মোবাইল নম্বর যাচাই করে{' '}
                  {docType === 'admit' ? 'প্রবেশপত্র' : 'আবেদনপত্র'} দেখতে ও ডাউনলোড করতে পারবেন।
                </p>
              </div>
            </div>

            <div className="bg-[var(--paper)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[var(--muted)] font-semibold">রোল / রেফারেন্স নম্বর</span>
              <strong className="text-[var(--green-900)] tabular-nums text-sm">{refNo}</strong>
            </div>

            {error && (
              <div className="status-banner st-danger">
                <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleVerifySubmit} className="space-y-3">
              <div>
                <label htmlFor="verifyDocMobile" className="form-label">
                  আবেদনে নিবন্ধিত মোবাইল নম্বর <span className="req">*</span>
                </label>
                <input
                  id="verifyDocMobile"
                  type="tel"
                  required
                  maxLength={16}
                  inputMode="tel"
                  placeholder="01XXXXXXXXX"
                  className="form-control tabular-nums"
                  value={verifyMobile}
                  onChange={(e) => setVerifyMobile(sanitizePhoneInput(e.target.value))}
                />
              </div>
              <button type="submit" className="btn-submit-main w-full text-sm py-3">
                <i className="bi bi-unlock-fill mr-1.5" aria-hidden="true"></i>
                যাচাই করে ডকুমেন্ট খুলুন
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-xs">
              <a
                href="/profile"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/profile');
                }}
                className="font-bold text-[var(--green-700)] hover:underline"
              >
                স্টুডেন্ট প্রোফাইলে লগইন করুন →
              </a>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/');
                }}
                className="font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
              >
                মূল পোর্টালে ফিরুন
              </a>
            </div>
          </div>
        </main>
      )}

      {!loading && !requiresVerification && error && (
        <main className="wrap">
          <div className="card-box">
            <h3 className="card-heading">তথ্য পাওয়া যায়নি</h3>
            <p className="card-sub">{error}</p>
            <a
              href="/"
              className="btn-outline"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
            >
              মূল পোর্টালে ফিরে যান
            </a>
          </div>
        </main>
      )}

      {!loading && !error && record && (
        <div className="preview-scroll">
          <div
            className={previewScale < 1 ? 'mx-auto overflow-hidden' : ''}
            style={
              previewScale < 1
                ? {
                    width: `${Math.round(a4Px * previewScale)}px`,
                    height: `${Math.ceil(unscaledHeight * previewScale) + 6}px`,
                  }
                : undefined
            }
          >
            <div
              style={
                previewScale < 1
                  ? {
                      transform: `scale(${previewScale})`,
                      transformOrigin: 'top left',
                      width: `${a4Px}px`,
                    }
                  : undefined
              }
            >
              <div id="pdfWrapper" ref={pdfWrapperRef} className={`pdf-tpl-${activeTemplate}`}>
            {docType === 'app' ? (
              <>
                <div className="top-info-bar">
                  <div className="form-no">
                    SERIAL / ROLL NO: <span>{record.ref}</span>
                  </div>
                  <div className="download-time">Downloaded: {downloadedAt}</div>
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
                      src={photoSrc}
                      alt="Photo"
                      onError={() => setPhotoSrc(PLACEHOLDER_PHOTO)}
                    />
                  </div>
                </div>

                <div className="course-roll-section">
                  <div className="course-line">
                    ট্রেডের নাম:{' '}
                    <span className="course-name">
                      {courseLabel} ({record.batch || 'জানুয়ারি–মার্চ ২০২৭'})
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
                      <th>০১. প্রশিক্ষণার্থীর নাম (বাংলায়)</th>
                      <td>{record.nameBn}</td>
                      <th>ইংরেজিতে (বড় অক্ষরে)</th>
                      <td>{record.nameEn.toUpperCase()}</td>
                    </tr>
                    <tr>
                      <th>০২. পিতার নাম (বাংলায়)</th>
                      <td>{record.fnameBn}</td>
                      <th>ইংরেজিতে (বড় অক্ষরে)</th>
                      <td>{record.fnameEn.toUpperCase()}</td>
                    </tr>
                    <tr>
                      <th>০৩. মাতার নাম (বাংলায়)</th>
                      <td>{record.mnameBn}</td>
                      <th>ইংরেজিতে (বড় অক্ষরে)</th>
                      <td>{record.mnameEn.toUpperCase()}</td>
                    </tr>
                    <tr>
                      <th>০৪. প্রার্থীর মোবাইল</th>
                      <td>{record.mobile}</td>
                      <th>অভিভাবকের মোবাইল</th>
                      <td>{record.gMobile}</td>
                    </tr>
                    <tr>
                      <th>০৫. প্রার্থীর ই-মেইল</th>
                      <td>{record.email || 'প্রযোজ্য নয়'}</td>
                      <th>০৬. জাতীয় পরিচয়পত্র (NID)</th>
                      <td>{record.nid}</td>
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
                        {record.edu} ({record.inst})
                      </td>
                      <th>১৩. ধর্ম ও ১৫. জাতীয়তা</th>
                      <td>
                        {record.religion || 'ইসলাম'} · {record.nationality || 'বাংলাদেশি'}
                      </td>
                    </tr>
                    <tr>
                      <th>১৪. জন্ম তারিখ ও পেশা</th>
                      <td>
                        {record.dob} · {record.profession} ({record.maritalStatus})
                      </td>
                      <th>শিফট ও অন্যান্য</th>
                      <td className="shift-highlight">
                        {record.shift} · পাসপোর্ট: {record.hasPassport}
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
                      <span>[ &nbsp; ] নির্বাচিত</span>
                      <span>[ &nbsp; ] অপেক্ষমাণ</span>
                      <span>[ &nbsp; ] বাতিল</span>
                    </div>
                  </div>
                </div>

                <div className="office-use-box">
                  <div className="office-use-title">
                    <span>(অফিস কর্তৃক পূরণীয় / FOR OFFICE USE)</span>
                  </div>
                  <div className="office-use-grid">
                    <div>
                      ভর্তি পরীক্ষার রোল নং: <strong>{record.ref}</strong>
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
                      তারিখ: <strong>{record.timestamp}</strong>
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
              </>
            ) : (
              <div className="admit-border">
                <div className="top-info-bar top-info-bar-admit">
                  <div className="form-no">
                    ROLL NO: <span>{record.ref}</span>
                  </div>
                  <div className="download-time">Downloaded: {downloadedAt}</div>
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
                      src={photoSrc}
                      alt="Photo"
                      onError={() => setPhotoSrc(PLACEHOLDER_PHOTO)}
                    />
                  </div>
                </div>

                <div className="page-title-box page-title-box-admit">
                  <div className="page-title">প্রবেশ পত্র / ADMISSION TEST ADMIT CARD</div>
                </div>

                <div className="course-line course-line-admit">
                  ট্রেডের নাম / Applied Course:{' '}
                  <span className="course-name">
                    {courseLabel} ({record.batch || 'Jan–Mar 2027'})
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
                      <strong className="exam-info-label">কেন্দ্র / VENUE:</strong> {settings.instituteNameEn}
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
                      <th>ভর্তি পরীক্ষার রোল নং</th>
                      <td className="admit-roll-cell">{record.ref}</td>
                      <th className="admit-shift-th">APPLIED SHIFT</th>
                      <td className="admit-shift-td">{record.shift}</td>
                    </tr>
                    <tr>
                      <th>প্রার্থীর পূর্ণনাম (বাংলা ও ইংরেজি)</th>
                      <td colSpan={3} className="admit-candidate-name">
                        {record.nameBn} ({record.nameEn.toUpperCase()})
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
                      <td>{record.nid}</td>
                      <th>ব্যাচ / লেভেল</th>
                      <td>
                        {record.batch || 'Jan–Mar 2027'} {record.level ? `· ${record.level}` : ''}
                      </td>
                    </tr>
                    <tr>
                      <th>MOBILE NUMBER</th>
                      <td>{record.mobile}</td>
                      <th>DATE OF BIRTH</th>
                      <td>{record.dob}</td>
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
            )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showPayModal && record && (
        <PaymentSimulationModal
          refNo={record.ref}
          applicantName={record.nameBn}
          courseName={record.courseName}
          mobile={record.mobile}
          instituteName={settings.instituteNameBn}
          govtSealUrl={settings.govtSealUrl}
          defaultAmount={suggestedFee > 0 ? suggestedFee : 500}
          onClose={() => setShowPayModal(false)}
          onSuccess={({ application }) => {
            if (application) {
              setRecord((prev) => (prev ? { ...prev, ...application } : prev));
            }
          }}
        />
      )}
    </>
  );
}
