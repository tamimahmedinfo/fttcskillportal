import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { exportElementToA4Pdf } from '../../utils/pdfExport';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type {
  ApplicationRecord,
  CertificateRecord,
  CertificateStatus,
  SiteSettings,
} from '../../types';

interface AdminCertificatesSectionProps {
  token: string;
  applications: ApplicationRecord[];
  certificates: CertificateRecord[];
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

function getTodayDateISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

export function AdminCertificatesSection({
  token,
  applications,
  certificates,
  settings,
  onRefresh,
  onDownloadCsv,
}: AdminCertificatesSectionProps) {
  const [selectedRef, setSelectedRef] = useState('');
  const [certNo, setCertNo] = useState('');
  const [traineeRef, setTraineeRef] = useState('');
  const [traineeNameBn, setTraineeNameBn] = useState('');
  const [traineeNameEn, setTraineeNameEn] = useState('');
  const [fatherNameBn, setFatherNameBn] = useState('');
  const [courseName, setCourseName] = useState('');
  const [batchTitle, setBatchTitle] = useState('');
  const [level, setLevel] = useState('NTVQF Level-1');
  const [issueDate, setIssueDate] = useState(() => getTodayDateISO());
  const [grade, setGrade] = useState('Competent (A+)');
  const [remarks, setRemarks] = useState('');
  const [markGraduated, setMarkGraduated] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'সব' | CertificateStatus>('সব');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Preview / PDF Modal
  const [previewCert, setPreviewCert] = useState<CertificateRecord | null>(null);
  const [previewQr, setPreviewQr] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const certDocRef = useRef<HTMLDivElement | null>(null);

  const filteredCerts = useMemo(
    () =>
      certificates.filter((c) => {
        const okStatus = statusFilter === 'সব' || c.status === statusFilter;
        const q = search.trim().toLowerCase();
        const okQ =
          !q ||
          c.certNo.toLowerCase().includes(q) ||
          c.traineeRef.toLowerCase().includes(q) ||
          c.traineeNameBn.toLowerCase().includes(q) ||
          c.traineeNameEn.toLowerCase().includes(q) ||
          c.courseName.toLowerCase().includes(q);
        return okStatus && okQ;
      }),
    [certificates, statusFilter, search]
  );

  const visibleCertIds = useMemo(() => filteredCerts.map((c) => c.id), [filteredCerts]);
  const certSelection = useBulkSelection(visibleCertIds);

  const eligibleTrainees = useMemo(
    () => applications.filter((a) => a.appStatus === 'নির্বাচিত'),
    [applications]
  );

  const issuedRefSet = useMemo(
    () => new Set(certificates.map((c) => c.traineeRef.toUpperCase())),
    [certificates]
  );

  const pendingCertCount = useMemo(
    () =>
      eligibleTrainees.filter(
        (a) =>
          (a.traineeStatus === 'উত্তীর্ণ ও সনদপ্রাপ্ত' || a.traineeStatus === 'চাকরিতে নিযুক্ত') &&
          !issuedRefSet.has(a.ref.toUpperCase())
      ).length,
    [eligibleTrainees, issuedRefSet]
  );

  useEffect(() => {
    if (!previewCert) {
      setPreviewQr('');
      return;
    }
    const verifyUrl = `${window.location.origin}/support?verify=${encodeURIComponent(previewCert.certNo)}`;
    QRCode.toDataURL(verifyUrl, { width: 140, margin: 1 })
      .then((url) => setPreviewQr(url))
      .catch(() => setPreviewQr(''));
  }, [previewCert]);

  function handleSelectTrainee(ref: string) {
    setSelectedRef(ref);
    const found = eligibleTrainees.find((a) => a.ref === ref);
    if (!found) return;
    setTraineeRef(found.ref);
    setTraineeNameBn(found.nameBn);
    setTraineeNameEn(found.nameEn);
    setFatherNameBn(found.fnameBn);
    setCourseName(found.courseName || 'ড্রাইভিং উইথ অটোমেকানিক্স');
    setBatchTitle(found.batch || settings.sessionLabel);
    setLevel(found.level || 'NTVQF Level-1');
  }

  async function handleIssueCertificate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!traineeRef.trim() || !traineeNameBn.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'প্রশিক্ষণার্থী নির্বাচন করুন অথবা রোল ও নাম লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/certificates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          certNo: certNo.trim() || undefined,
          traineeRef: traineeRef.trim(),
          traineeNameBn: traineeNameBn.trim(),
          traineeNameEn: traineeNameEn.trim() || traineeNameBn.trim(),
          fatherNameBn: fatherNameBn.trim(),
          courseName: courseName.trim(),
          batchTitle: batchTitle.trim(),
          level: level.trim(),
          issueDate,
          grade,
          remarks: remarks.trim(),
          markTraineeGraduated: markGraduated,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        certificate?: CertificateRecord;
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        setSelectedRef('');
        setCertNo('');
        setTraineeRef('');
        setTraineeNameBn('');
        setTraineeNameEn('');
        setFatherNameBn('');
        setCourseName('');
        setBatchTitle('');
        setRemarks('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'সনদপত্র ইস্যু সম্পন্ন',
          text: `সনদ নম্বর: ${json.certificate?.certNo || ''}`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'সনদপত্র ইস্যু করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(cert: CertificateRecord, status: CertificateStatus) {
    await fetch(`/api/admin/certificates/${encodeURIComponent(cert.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    await onRefresh();
  }

  async function handleDeleteCert(cert: CertificateRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${cert.certNo} মুছে ফেলবেন?`,
      text: `${cert.traineeNameBn}-এর সনদ রেকর্ড তালিকা থেকে মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/certificates/${encodeURIComponent(cert.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await onRefresh();
  }

  async function handleBulkDeleteCerts() {
    if (certSelection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: certSelection.selectedIds,
        labelBn: 'সনদপত্র',
        getUrl: (id) => `/api/admin/certificates/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        certSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleDownloadCertPdf() {
    if (!certDocRef.current || !previewCert) return;
    setDownloadingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: certDocRef.current,
        filename: `${previewCert.certNo}_${previewCert.traineeRef}_Certificate.pdf`,
        orientation: 'landscape',
        marginMm: 6,
        fitSinglePageIfClose: true,
      });
    } catch (err) {
      console.error('Certificate PDF export failed:', err);
      void Swal.fire({
        icon: 'error',
        title: 'সনদ পিডিএফ তৈরি করা যায়নি',
        text: 'অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  const activeCount = certificates.filter((c) => c.status === 'সক্রিয়').length;
  const revokedCount = certificates.filter((c) => c.status !== 'সক্রিয়').length;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট ইস্যুকৃত সনদ</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {certificates.length}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সক্রিয় ও যাচাইযোগ্য</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">স্থগিত / বাতিল</p>
          <p className="text-2xl font-extrabold text-[var(--bad)] tabular-nums mt-1">
            {revokedCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সনদ ইস্যু বাকি (উত্তীর্ণ)</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {pendingCertCount}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Issue Certificate Form */}
        <section className="lg:col-span-5 card-box space-y-3.5">
          <div>
            <h2 className="card-heading">নতুন প্রশিক্ষণ সনদপত্র ইস্যু করুন</h2>
            <p className="card-sub mb-0">
              নির্বাচিত বা উত্তীর্ণ প্রশিক্ষণার্থী বেছে নিয়ে তাৎক্ষণিক QR কোডযুক্ত সনদ তৈরি করুন
            </p>
          </div>

          <form onSubmit={(e) => void handleIssueCertificate(e)} className="space-y-3">
            <div>
              <label className="form-label" htmlFor="certTraineeSelect">
                প্রশিক্ষণার্থী নির্বাচন করুন (স্বয়ংক্রিয় পূরণ)
              </label>
              <select
                id="certTraineeSelect"
                className="form-select"
                value={selectedRef}
                onChange={(e) => handleSelectTrainee(e.target.value)}
              >
                <option value="">-- তালিকা থেকে বাছাই করুন --</option>
                {eligibleTrainees.map((t) => (
                  <option key={t.ref} value={t.ref}>
                    {t.ref} — {t.nameBn} ({t.traineeStatus || 'প্রশিক্ষণরত'})
                    {issuedRefSet.has(t.ref.toUpperCase()) ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="certRoll">
                  রোল নম্বর <span className="req">*</span>
                </label>
                <input
                  id="certRoll"
                  type="text"
                  required
                  placeholder="ELW-103"
                  className="form-control"
                  value={traineeRef}
                  onChange={(e) => setTraineeRef(e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="certNoInput">
                  সনদ নম্বর (ঐচ্ছিক)
                </label>
                <input
                  id="certNoInput"
                  type="text"
                  placeholder="স্বয়ংক্রিয় তৈরি হবে"
                  className="form-control"
                  value={certNo}
                  onChange={(e) => setCertNo(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="certNameBn">
                  প্রশিক্ষণার্থীর নাম (বাংলা) <span className="req">*</span>
                </label>
                <input
                  id="certNameBn"
                  type="text"
                  required
                  className="form-control"
                  value={traineeNameBn}
                  onChange={(e) => setTraineeNameBn(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="certNameEn">
                  নাম (ইংরেজিতে)
                </label>
                <input
                  id="certNameEn"
                  type="text"
                  className="form-control"
                  value={traineeNameEn}
                  onChange={(e) => setTraineeNameEn(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="certFather">
                  পিতার নাম
                </label>
                <input
                  id="certFather"
                  type="text"
                  className="form-control"
                  value={fatherNameBn}
                  onChange={(e) => setFatherNameBn(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="certCourse">
                  কোর্স / ট্রেড
                </label>
                <input
                  id="certCourse"
                  type="text"
                  required
                  className="form-control"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="certBatch">
                  ব্যাচ / সেশন
                </label>
                <input
                  id="certBatch"
                  type="text"
                  className="form-control"
                  value={batchTitle}
                  onChange={(e) => setBatchTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="certLevel">
                  লেভেল
                </label>
                <input
                  id="certLevel"
                  type="text"
                  className="form-control"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="certGrade">
                  মূল্যায়ন / গ্রেড
                </label>
                <select
                  id="certGrade"
                  className="form-select"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                >
                  <option value="Competent (A+)">Competent (A+)</option>
                  <option value="Competent (A)">Competent (A)</option>
                  <option value="Competent (B)">Competent (B)</option>
                  <option value="Pass">Pass</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="certDate">
                  ইস্যু তারিখ
                </label>
                <input
                  id="certDate"
                  type="date"
                  required
                  className="form-control"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="certRemarks">
                মন্তব্য / দক্ষতার বিবরণ
              </label>
              <input
                id="certRemarks"
                type="text"
                placeholder="যেমন: প্র্যাকটিক্যাল অ্যাসেসমেন্টে উত্তীর্ণ"
                className="form-control"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={markGraduated}
                onChange={(e) => setMarkGraduated(e.target.checked)}
              />
              <span>প্রশিক্ষণার্থীর অবস্থা স্বয়ংক্রিয়ভাবে &lsquo;উত্তীর্ণ ও সনদপ্রাপ্ত&rsquo; করুন</span>
            </label>

            <button type="submit" disabled={submitting} className="btn-search py-2.5 text-sm">
              {submitting ? 'সংরক্ষণ হচ্ছে...' : 'সনদপত্র ইস্যু ও সংরক্ষণ করুন'}
            </button>
          </form>
        </section>

        {/* Certificates Registry */}
        <section className="lg:col-span-7 card-box space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="card-heading">নিবন্ধিত সনদপত্র তালিকা ({filteredCerts.length})</h2>
              <p className="text-xs text-[var(--muted)]">
                প্রতিটি সনদ পাবলিক যাচাই পোর্টালে সনদ নম্বর বা রোল দিয়ে যাচাই করা যায়
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onDownloadCsv(
                  `fenchuganjttc-certificates-${getTodayDateISO()}.csv`,
                  [
                    'Certificate No',
                    'Roll',
                    'Name (Bn)',
                    'Name (En)',
                    'Course',
                    'Batch',
                    'Level',
                    'Grade',
                    'Issue Date',
                    'Status',
                  ],
                  filteredCerts.map((c) => [
                    c.certNo,
                    c.traineeRef,
                    c.traineeNameBn,
                    c.traineeNameEn,
                    c.courseName,
                    c.batchTitle,
                    c.level,
                    c.grade,
                    c.issueDate,
                    c.status,
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-filetype-csv" aria-hidden="true"></i>
              <span>CSV ডাউনলোড</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              placeholder="সনদ নম্বর, রোল, নাম বা ট্রেড..."
              className="form-control min-h-[40px] py-1.5 text-sm flex-1 min-w-0"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="সনদ অবস্থা ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'সব' | CertificateStatus)}
            >
              <option value="সব">সকল অবস্থা</option>
              <option value="সক্রিয়">সক্রিয়</option>
              <option value="স্থগিত">স্থগিত</option>
              <option value="বাতিল">বাতিল</option>
            </select>
          </div>

          <BulkSelectBar
            totalCount={filteredCerts.length}
            selectedCount={certSelection.selectedCount}
            allSelected={certSelection.allSelected}
            onToggleAll={certSelection.toggleAll}
            onClear={certSelection.clear}
            onDeleteSelected={() => void handleBulkDeleteCerts()}
            deleting={bulkDeleting}
            labelBn="সনদপত্র"
            compact
          />

          {filteredCerts.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
              কোনো সনদপত্র পাওয়া যায়নি।
            </div>
          ) : (
            <div className="divide-y divide-[#eef1ec]">
              {filteredCerts.map((c) => (
                <div
                  key={c.id}
                  className={`py-3.5 px-2 -mx-2 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    certSelection.selectedSet.has(c.id) ? 'bg-[#fff5f4]' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`${c.certNo} নির্বাচন`}
                      checked={certSelection.selectedSet.has(c.id)}
                      onChange={() => certSelection.toggleOne(c.id)}
                      className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                        {c.certNo} · রোল: {c.traineeRef} · ইস্যু: {c.issueDate}
                      </p>
                      <p className="font-bold text-sm text-[var(--ink)]">
                        {c.traineeNameBn}{' '}
                        <span className="text-xs font-semibold text-[var(--muted)]">
                          ({c.traineeNameEn})
                        </span>
                      </p>
                      <p className="text-xs text-[var(--muted)]">
                        {c.courseName} · {c.level} · ফলাফল: <strong>{c.grade}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      aria-label={`${c.certNo} অবস্থা`}
                      value={c.status}
                      onChange={(e) => void handleStatusChange(c, e.target.value as CertificateStatus)}
                      className={`border rounded-lg px-2 py-1 text-xs font-bold cursor-pointer ${
                        c.status === 'সক্রিয়'
                          ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                          : c.status === 'স্থগিত'
                            ? 'bg-[var(--warn-bg)] text-[var(--warn)] border-[#f3d991]'
                            : 'bg-[var(--bad-bg)] text-[var(--bad)] border-[#f4c3bd]'
                      }`}
                    >
                      <option value="সক্রিয়">সক্রিয়</option>
                      <option value="স্থগিত">স্থগিত</option>
                      <option value="বাতিল">বাতিল</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setPreviewCert(c)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                    >
                      <i className="bi bi-award mr-1" aria-hidden="true"></i>সনদ ও PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCert(c)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Certificate Preview & PDF Export Modal */}
      {previewCert && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-5 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[94vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  সনদপত্র প্রিভিউ — {previewCert.certNo}
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  A4 ল্যান্ডস্কেপ ফরম্যাটে প্রিন্ট বা PDF ডাউনলোড করুন
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => void handleDownloadCertPdf()}
                  className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {downloadingPdf ? 'PDF তৈরি হচ্ছে...' : 'সার্টিফিকেট PDF ডাউনলোড'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div
                ref={certDocRef}
                data-pdf-preserve-frame="true"
                className="mx-auto bg-white text-[#14201b] relative"
                style={{
                  width: '280mm',
                  minHeight: '194mm',
                  padding: '12mm 16mm',
                  border: '6px double #0c3b2e',
                  boxSizing: 'border-box',
                }}
              >
                <div
                  style={{
                    border: '1.5px solid #d99a0b',
                    padding: '10mm 14mm',
                    minHeight: '166mm',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  {/* Header */}
                  <div className="flex items-center justify-between gap-4 border-b-2 border-[#0c3b2e] pb-4">
                    <img
                      src={settings.govtSealUrl || '/images/bd-seal.svg'}
                      alt="BD Govt Seal"
                      className="w-16 h-16 object-contain"
                    />
                    <div className="text-center flex-1">
                      <p className="text-xs font-bold text-[#14634a] uppercase tracking-wide">
                        {settings.govtHeaderLine1} · {settings.govtHeaderLine2}
                      </p>
                      <h2 className="text-2xl font-extrabold text-[#0c3b2e] mt-0.5">
                        {settings.instituteNameBn}
                      </h2>
                      <p className="text-xs font-semibold text-[#5b6b63]">
                        {settings.instituteNameEn} · {settings.addressEn}
                      </p>
                      <div className="inline-block mt-2 px-6 py-1 bg-[#eaf4ef] border border-[#0c3b2e] rounded text-sm font-extrabold text-[#0c3b2e] tracking-widest uppercase">
                        CERTIFICATE OF COMPETENCY
                      </div>
                    </div>
                    {settings.ttcLogoUrl ? (
                      <img
                        src={settings.ttcLogoUrl}
                        alt="TTC Logo"
                        className="w-16 h-16 object-contain"
                      />
                    ) : (
                      <div className="w-16 h-16" />
                    )}
                  </div>

                  {/* Body */}
                  <div className="py-5 text-center space-y-3">
                    <div className="flex justify-between text-xs font-bold text-[#5b6b63] tabular-nums px-2">
                      <span>Certificate No: <strong className="text-[#0c3b2e]">{previewCert.certNo}</strong></span>
                      <span>Roll / Reg No: <strong className="text-[#b42318]">{previewCert.traineeRef}</strong></span>
                      <span>Issue Date: <strong className="text-[#0c3b2e]">{previewCert.issueDate}</strong></span>
                    </div>

                    <p className="text-sm text-[#3f4f47] pt-2">
                      This is to certify that
                    </p>
                    <h3 className="text-3xl font-extrabold text-[#0c3b2e] tracking-tight">
                      {previewCert.traineeNameEn}
                    </h3>
                    <p className="text-base font-bold text-[#14201b]">
                      ({previewCert.traineeNameBn})
                      {previewCert.fatherNameBn ? ` · পিতা: ${previewCert.fatherNameBn}` : ''}
                    </p>

                    <p className="text-sm text-[#3f4f47] max-w-2xl mx-auto leading-relaxed pt-1">
                      has successfully completed the practical and theoretical training course in{' '}
                      <strong className="text-[#0c3b2e]">{previewCert.courseName}</strong> under{' '}
                      <strong>{previewCert.batchTitle}</strong> ({previewCert.level}) and achieved{' '}
                      <strong className="text-[#14634a]">{previewCert.grade}</strong>.
                    </p>

                    {previewCert.remarks && (
                      <p className="text-xs text-[#5b6b63] italic">{previewCert.remarks}</p>
                    )}
                  </div>

                  {/* Footer Signatures & QR */}
                  <div className="flex items-end justify-between gap-6 pt-4 border-t border-[#dde3dc]">
                    <div className="text-center min-w-[160px]">
                      {settings.instructorSignatureUrl ? (
                        <img
                          src={settings.instructorSignatureUrl}
                          alt="Instructor Signature"
                          className="h-9 mx-auto object-contain mb-1"
                        />
                      ) : (
                        <div className="h-9" />
                      )}
                      <div className="border-t border-[#14201b] pt-1 text-xs font-bold">
                        Chief Instructor / Trade Lead
                      </div>
                    </div>

                    <div className="flex flex-col items-center text-center">
                      {previewQr && (
                        <img src={previewQr} alt="Verification QR" className="w-16 h-16" />
                      )}
                      <span className="text-[10px] font-bold text-[#5b6b63] mt-0.5">
                        SCAN TO VERIFY · {previewCert.certNo}
                      </span>
                    </div>

                    <div className="text-center min-w-[160px]">
                      {settings.principalSignatureUrl ? (
                        <img
                          src={settings.principalSignatureUrl}
                          alt="Principal Signature"
                          className="h-9 mx-auto object-contain mb-1"
                        />
                      ) : (
                        <div className="h-9" />
                      )}
                      <div className="border-t border-[#14201b] pt-1 text-xs font-bold">
                        Principal · {settings.instituteNameEn}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
