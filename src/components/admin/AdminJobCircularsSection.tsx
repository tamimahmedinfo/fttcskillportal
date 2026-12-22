import { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { OfficialJobCircularView } from '../OfficialJobCircularView';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type { JobCircularPosition, JobCircularRecord } from '../../types';

interface AdminJobCircularsSectionProps {
  token: string;
  jobCirculars: JobCircularRecord[];
  govtSealUrl?: string;
  defaultOfficeName?: string;
  defaultAddress?: string;
  onRefresh: () => Promise<void>;
}

const DEFAULT_TERMS_TEXT = [
  'প্রার্থীকে জন্মসূত্রে বাংলাদেশের নাগরিক হতে হবে।',
  'আগ্রহী প্রার্থীদের জীবনবৃত্তান্ত, পাসপোর্ট সাইজের ২ কপি ছবি, নাগরিকত্ব সনদ, জাতীয় পরিচয়পত্র ও সকল শিক্ষাগত/দক্ষতা সনদের কপিসহ নির্ধারিত তারিখের মধ্যে আবেদন জমা দিতে হবে।',
  'আবেদনপত্রে অবশ্যই প্রার্থীর মোবাইল নম্বর ও ই-মেইল নম্বর থাকতে হবে।',
  'লিখিত, ব্যবহারিক ও মৌখিক পরীক্ষার তারিখ, সময় ও স্থান মোবাইল এসএমএস এর মাধ্যমে জানানো হবে।',
  'কর্তৃপক্ষ কোন কারণ দর্শানো ব্যতিরেকে নিয়োগ প্রক্রিয়া পরিবর্তন বা বাতিল করার ক্ষমতা সংরক্ষণ করেন।',
].join('\n');

function createEmptyPosition(idx: number): JobCircularPosition {
  return {
    id: `pos-${Date.now()}-${idx}`,
    slNo: String(idx),
    postTitle: 'অতিথি প্রশিক্ষক',
    tradeName: '',
    vacancies: 1,
    qualificationLines: [
      'সংশ্লিষ্ট বিষয়ে/টেকনোলজিতে বিএসসি/ডিপ্লোমা ইন ইঞ্জিনিয়ারিং সনদধারী হতে হবে।',
      'সংশ্লিষ্ট অকুপেশনে ন্যূনতম স্কিল লেভেল-২/৩ থাকতে হবে।',
    ],
    honorariumOrSalary: 'তাত্ত্বিক ৪০০/- ও ব্যবহারিক ৩৫০/- টাকা (প্রতি ঘণ্টা)',
    category: 'শিক্ষক ও প্রশিক্ষক নিয়োগ',
    jobType: 'চুক্তিভিত্তিক (ঘণ্টা ভিত্তিক)',
  };
}

export function AdminJobCircularsSection({
  token,
  jobCirculars,
  govtSealUrl,
  defaultOfficeName = 'অধ্যক্ষের কার্যালয়, ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র',
  defaultAddress = 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬',
  onRefresh,
}: AdminJobCircularsSectionProps) {
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewCircular, setPreviewCircular] = useState<JobCircularRecord | null>(null);

  // Builder form state
  const [memoNo, setMemoNo] = useState('৪৯.০১.২২৬৬.০০০.১১.০০১.২৬/');
  const [publishDateBn, setPublishDateBn] = useState('১৫ ডিসেম্বর ২০২৬');
  const [publishDateBangla, setPublishDateBangla] = useState('');
  const [deadline, setDeadline] = useState('2027-02-28');
  const [deadlineBn, setDeadlineBn] = useState('');
  const [title, setTitle] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState(
    'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET)'
  );
  const [issuingOffice, setIssuingOffice] = useState(defaultOfficeName);
  const [officeAddress, setOfficeAddress] = useState(defaultAddress);
  const [officePhone, setOfficePhone] = useState('');
  const [officeWebsite, setOfficeWebsite] = useState('');
  const [officeEmail, setOfficeEmail] = useState('');
  const [policyReference, setPolicyReference] = useState(
    'অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ ও সম্মানী প্রদান নীতিমালা, ২০২৫'
  );
  const [introText, setIntroText] = useState(
    'জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) কর্তৃক পরিচালিত অত্র কারিগরি প্রশিক্ষণ কেন্দ্রে দক্ষতা উন্নয়ন কোর্স পরিচালনার নিমিত্তে নিম্নবর্ণিত পদসমূহে যোগ্য প্রার্থীদের নিকট হতে দরখাস্ত আহ্বান করা যাচ্ছে।'
  );
  const [positions, setPositions] = useState<JobCircularPosition[]>([createEmptyPosition(1)]);
  const [termsText, setTermsText] = useState(DEFAULT_TERMS_TEXT);
  const [signatoryName, setSignatoryName] = useState('অধ্যক্ষ');
  const [signatoryDesignation, setSignatoryDesignation] = useState('অধ্যক্ষ');
  const [signatoryInstitute, setSignatoryInstitute] = useState(defaultOfficeName);
  const [signatoryMobile, setSignatoryMobile] = useState('');
  const [signatoryEmail, setSignatoryEmail] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [autoPublishJobs, setAutoPublishJobs] = useState(true);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const visibleCircularIds = useMemo(() => jobCirculars.map((c) => c.id), [jobCirculars]);
  const circularSelection = useBulkSelection(visibleCircularIds);

  function resetBuilder() {
    setEditingId(null);
    setMemoNo('৪৯.০১.২২৬৬.০০০.১১.০০১.২৬/');
    setPublishDateBn('১৫ ডিসেম্বর ২০২৬');
    setPublishDateBangla('');
    setDeadline('2027-02-28');
    setDeadlineBn('');
    setTitle('');
    setIssuingAuthority('গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET)');
    setIssuingOffice(defaultOfficeName);
    setOfficeAddress(defaultAddress);
    setOfficePhone('');
    setOfficeWebsite('');
    setOfficeEmail('');
    setPolicyReference('অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কারদের আমন্ত্রণ ও সম্মানী প্রদান নীতিমালা, ২০২৫');
    setIntroText(
      'জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) কর্তৃক পরিচালিত অত্র কারিগরি প্রশিক্ষণ কেন্দ্রে দক্ষতা উন্নয়ন কোর্স পরিচালনার নিমিত্তে নিম্নবর্ণিত পদসমূহে যোগ্য প্রার্থীদের নিকট হতে দরখাস্ত আহ্বান করা যাচ্ছে।'
    );
    setPositions([createEmptyPosition(1)]);
    setTermsText(DEFAULT_TERMS_TEXT);
    setSignatoryName('অধ্যক্ষ');
    setSignatoryDesignation('অধ্যক্ষ');
    setSignatoryInstitute(defaultOfficeName);
    setSignatoryMobile('');
    setSignatoryEmail('');
    setPdfUrl('');
    setPdfFileName('');
    setAutoPublishJobs(true);
    setActive(true);
  }

  function loadForEdit(circ: JobCircularRecord) {
    setEditingId(circ.id);
    setMemoNo(circ.memoNo);
    setPublishDateBn(circ.publishDateBn);
    setPublishDateBangla(circ.publishDateBangla || '');
    setDeadline(circ.deadline);
    setDeadlineBn(circ.deadlineBn || '');
    setTitle(circ.title);
    setIssuingAuthority(circ.issuingAuthority);
    setIssuingOffice(circ.issuingOffice);
    setOfficeAddress(circ.officeAddress);
    setOfficePhone(circ.officePhone || '');
    setOfficeWebsite(circ.officeWebsite || '');
    setOfficeEmail(circ.officeEmail || '');
    setPolicyReference(circ.policyReference || '');
    setIntroText(circ.introText);
    setPositions(circ.positions.length > 0 ? circ.positions.map((p) => ({ ...p })) : [createEmptyPosition(1)]);
    setTermsText(circ.terms.join('\n'));
    setSignatoryName(circ.signatoryName);
    setSignatoryDesignation(circ.signatoryDesignation);
    setSignatoryInstitute(circ.signatoryInstitute || '');
    setSignatoryMobile(circ.signatoryMobile || '');
    setSignatoryEmail(circ.signatoryEmail || '');
    setPdfUrl(circ.pdfUrl || '');
    setPdfFileName(circ.pdfFileName || '');
    setActive(circ.active);
    setShowBuilder(true);
  }

  function handlePdfFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'অনুগ্রহ করে ৬ মেগাবাইটের কম আকারের PDF বা ছবি আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      void Swal.fire({
        icon: 'warning',
        title: 'ভুল ফাইল ধরন',
        text: 'শুধুমাত্র PDF, PNG, JPG বা WEBP ফাইল আপলোড করা যাবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfUrl(reader.result);
        setPdfFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  function updatePosition(idx: number, patch: Partial<JobCircularPosition>) {
    setPositions((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  async function handleSubmitCircular(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim() || !memoNo.trim() || !issuingOffice.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'বিজ্ঞপ্তির শিরোনাম, স্মারক নং এবং কার্যালয়ের নাম দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const validPositions = positions.filter((p) => p.postTitle.trim() || p.tradeName.trim());
    if (validPositions.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'কমপক্ষে ১টি পদ যোগ করুন',
        text: 'সার্কুলারে অন্তত একটি পদ ও ট্রেডের নাম উল্লেখ করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        memoNo: memoNo.trim(),
        publishDateBn: publishDateBn.trim(),
        publishDateBangla: publishDateBangla.trim() || undefined,
        deadline: deadline.trim(),
        deadlineBn: deadlineBn.trim() || undefined,
        title: title.trim(),
        issuingAuthority: issuingAuthority.trim(),
        issuingOffice: issuingOffice.trim(),
        officeAddress: officeAddress.trim(),
        officePhone: officePhone.trim() || undefined,
        officeWebsite: officeWebsite.trim() || undefined,
        officeEmail: officeEmail.trim() || undefined,
        policyReference: policyReference.trim() || undefined,
        introText: introText.trim(),
        positions: validPositions,
        terms: termsText
          .split('\n')
          .map((t) => t.trim())
          .filter(Boolean),
        signatoryName: signatoryName.trim(),
        signatoryDesignation: signatoryDesignation.trim(),
        signatoryInstitute: signatoryInstitute.trim() || undefined,
        signatoryMobile: signatoryMobile.trim() || undefined,
        signatoryEmail: signatoryEmail.trim() || undefined,
        pdfUrl: pdfUrl || undefined,
        pdfFileName: pdfFileName || undefined,
        active,
        autoPublishJobs: editingId ? false : autoPublishJobs,
      };

      const url = editingId
        ? `/api/admin/job-circulars/${encodeURIComponent(editingId)}`
        : '/api/admin/job-circulars';
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        status: string;
        syncedJobsCount?: number;
        message?: string;
      };

      if (res.ok && json.status === 'success') {
        await onRefresh();
        setShowBuilder(false);
        resetBuilder();
        await Swal.fire({
          icon: 'success',
          title: editingId ? 'অফিশিয়াল সার্কুলার আপডেট হয়েছে' : 'নতুন জব সার্কুলার প্রকাশিত হয়েছে',
          text:
            json.syncedJobsCount && json.syncedJobsCount > 0
              ? `সার্কুলারের ${json.syncedJobsCount}টি পদ স্বয়ংক্রিয়ভাবে জব পোর্টালে আবেদনযোগ্য পদ হিসেবে যোগ করা হয়েছে।`
              : undefined,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'সংরক্ষণ ব্যর্থ',
          text: json.message || 'সার্কুলার সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncPositionsToJobs(circ: JobCircularRecord) {
    setSyncingId(circ.id);
    try {
      const res = await fetch(`/api/admin/job-circulars/${encodeURIComponent(circ.id)}/sync-jobs`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        status: string;
        addedCount?: number;
        updatedCount?: number;
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'জব পোর্টালে পদসমূহ সিঙ্ক সম্পন্ন',
          text: `নতুন যোগ হয়েছে: ${json.addedCount ?? 0}টি, হালনাগাদ: ${json.updatedCount ?? 0}টি পদ।`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'সিঙ্ক করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSyncingId(null);
    }
  }

  async function handleToggleCircularActive(circ: JobCircularRecord) {
    await fetch(`/api/admin/job-circulars/${encodeURIComponent(circ.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: !circ.active }),
    });
    await onRefresh();
  }

  async function handleDeleteCircular(circ: JobCircularRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'অফিশিয়াল সার্কুলারটি মুছবেন?',
      text: `${circ.title} (স্মারক: ${circ.memoNo}) এবং এর সাথে যুক্ত সব জব পোস্ট মুছে ফেলা হবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, সার্কুলার ও যুক্ত পদ মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/job-circulars/${encodeURIComponent(circ.id)}?removeJobs=1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await onRefresh();
  }
  async function handleBulkDeleteCirculars() {
    if (circularSelection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: circularSelection.selectedIds,
        labelBn: 'জব সার্কুলার',
        getUrl: (id) => `/api/admin/job-circulars/${encodeURIComponent(id)}?removeJobs=1`,
        warningText: 'নির্বাচিত সার্কুলারগুলোর সাথে যুক্ত সকল জব পোস্টও স্থায়ীভাবে মুছে যাবে।',
      });
      if (!result.cancelled && result.deletedCount > 0) {
        circularSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeleting(false);
    }
  }
  return (
    <section className="card-box space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="card-heading">
            অফিশিয়াল নিয়োগ বিজ্ঞপ্তি ও জব সার্কুলার সিস্টেম ({jobCirculars.length})
          </h2>
          <p className="text-xs text-[var(--muted)]">
            বহু-পদের সরকারি/টিটিসি নিয়োগ বিজ্ঞপ্তি, PDF ফাইল সংযুক্তি, শর্তাবলি তৈরি ও ১ ক্লিকে সব পদ জব পোর্টালে যুক্ত করুন
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showBuilder) {
              setShowBuilder(false);
              resetBuilder();
            } else {
              resetBuilder();
              setShowBuilder(true);
            }
          }}
          className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
        >
          <i className={`bi ${showBuilder ? 'bi-x-lg' : 'bi-plus-lg'}`} aria-hidden="true"></i>
          <span>{showBuilder ? 'ফর্ম বন্ধ করুন' : 'নতুন জব সার্কুলার তৈরি করুন'}</span>
        </button>
      </div>

      {/* Circular Builder Form */}
      {showBuilder && (
        <form
          onSubmit={(e) => void handleSubmitCircular(e)}
          className="border border-[#c5dfd2] bg-[#f7faf8] rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dce7e0] pb-2.5">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              {editingId ? 'অফিশিয়াল জব সার্কুলার সম্পাদনা' : 'নতুন অফিশিয়াল জব সার্কুলার প্রকাশনা'}
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              <span>পাবলিক পোর্টালে সক্রিয় রাখুন</span>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="form-label" htmlFor="circTitle">
                বিজ্ঞপ্তির শিরোনাম <span className="req">*</span>
              </label>
              <input
                id="circTitle"
                type="text"
                required
                placeholder="যেমন: অতিথি প্রশিক্ষক ও অতিথি স্কিল্ড ওয়ার্কার নিয়োগিতকরণ বিজ্ঞপ্তি"
                className="form-control"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circMemo">
                স্মারক নং <span className="req">*</span>
              </label>
              <input
                id="circMemo"
                type="text"
                required
                className="form-control tabular-nums"
                value={memoNo}
                onChange={(e) => setMemoNo(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circPubDate">
                প্রকাশের তারিখ (ইংরেজি/বাংলা)
              </label>
              <input
                id="circPubDate"
                type="text"
                className="form-control"
                value={publishDateBn}
                onChange={(e) => setPublishDateBn(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circDeadline">
                আবেদনের শেষ তারিখ
              </label>
              <input
                id="circDeadline"
                type="date"
                className="form-control"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circDeadlineBn">
                শেষ তারিখ (বাংলা লেবেল, ঐচ্ছিক)
              </label>
              <input
                id="circDeadlineBn"
                type="text"
                placeholder="যেমন: ২৩.০৮.২০২৬ খ্রি."
                className="form-control"
                value={deadlineBn}
                onChange={(e) => setDeadlineBn(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circOffice">
                প্রকাশক কার্যালয় <span className="req">*</span>
              </label>
              <input
                id="circOffice"
                type="text"
                required
                className="form-control"
                value={issuingOffice}
                onChange={(e) => setIssuingOffice(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circAddr">
                ঠিকানা / কর্মস্থল
              </label>
              <input
                id="circAddr"
                type="text"
                className="form-control"
                value={officeAddress}
                onChange={(e) => setOfficeAddress(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="circAuth">
                মন্ত্রণালয় / অধিদপ্তর
              </label>
              <input
                id="circAuth"
                type="text"
                className="form-control"
                value={issuingAuthority}
                onChange={(e) => setIssuingAuthority(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="form-label" htmlFor="circIntro">
              বিজ্ঞপ্তির সূচনা অনুচ্ছেদ ও নীতিমালা
            </label>
            <textarea
              id="circIntro"
              rows={2}
              className="form-control"
              value={introText}
              onChange={(e) => setIntroText(e.target.value)}
            />
          </div>

          {/* Multi-Position Builder */}
          <div className="space-y-2.5 pt-2 border-t border-[#dce7e0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[var(--green-900)]">
                সার্কুলারের পদ ও ট্রেড তালিকা ({positions.length}টি পদ)
              </p>
              <button
                type="button"
                onClick={() =>
                  setPositions((prev) => [...prev, createEmptyPosition(prev.length + 1)])
                }
                className="px-3 py-1.5 rounded-lg bg-white border border-[var(--green-700)] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                + আরও একটি পদ যোগ করুন
              </button>
            </div>

            <div className="space-y-2.5">
              {positions.map((pos, idx) => (
                <div
                  key={pos.id || idx}
                  className="bg-white border border-[var(--line)] rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--green-900)] tabular-nums">
                      পদ #{idx + 1}
                    </span>
                    {positions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPositions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="px-2 py-0.5 rounded border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-[11px] font-bold cursor-pointer"
                      >
                        বাদ দিন
                      </button>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                        পদের নাম
                      </label>
                      <input
                        type="text"
                        className="form-control text-xs"
                        placeholder="অতিথি প্রশিক্ষক"
                        value={pos.postTitle}
                        onChange={(e) => updatePosition(idx, { postTitle: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                        ট্রেড / বিষয়
                      </label>
                      <input
                        type="text"
                        className="form-control text-xs"
                        placeholder="আইটি সাপোর্ট সার্ভিসেস"
                        value={pos.tradeName}
                        onChange={(e) => updatePosition(idx, { tradeName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                        পদের সংখ্যা
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="form-control text-xs"
                        value={pos.vacancies}
                        onChange={(e) =>
                          updatePosition(idx, { vacancies: Math.max(1, Number(e.target.value) || 1) })
                        }
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                        সম্মানী / বেতন
                      </label>
                      <input
                        type="text"
                        className="form-control text-xs"
                        value={pos.honorariumOrSalary || ''}
                        onChange={(e) =>
                          updatePosition(idx, { honorariumOrSalary: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[var(--muted)] block mb-1">
                      শিক্ষাগত ও দক্ষতা যোগ্যতা (প্রতি লাইনে একটি পয়েন্ট)
                    </label>
                    <textarea
                      rows={2}
                      className="form-control text-xs"
                      value={pos.qualificationLines.join('\n')}
                      onChange={(e) =>
                        updatePosition(idx, {
                          qualificationLines: e.target.value
                            .split('\n')
                            .map((l) => l.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Terms + Signatory + PDF Attachment */}
          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#dce7e0]">
            <div>
              <label className="form-label" htmlFor="circTerms">
                শর্তাবলি ও নির্দেশিকা (প্রতি লাইনে একটি শর্ত)
              </label>
              <textarea
                id="circTerms"
                rows={4}
                className="form-control text-xs"
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
              />
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="form-label" htmlFor="circSigName">
                    স্বাক্ষরকারীর নাম
                  </label>
                  <input
                    id="circSigName"
                    type="text"
                    className="form-control text-xs"
                    value={signatoryName}
                    onChange={(e) => setSignatoryName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="circSigDesig">
                    পদবি
                  </label>
                  <input
                    id="circSigDesig"
                    type="text"
                    className="form-control text-xs"
                    value={signatoryDesignation}
                    onChange={(e) => setSignatoryDesignation(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="circSigMob">
                    যোগাযোগ মোবাইল
                  </label>
                  <input
                    id="circSigMob"
                    type="text"
                    className="form-control text-xs"
                    value={signatoryMobile}
                    onChange={(e) => setSignatoryMobile(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="circSigEmail">
                    ইমেইল
                  </label>
                  <input
                    id="circSigEmail"
                    type="email"
                    className="form-control text-xs"
                    value={signatoryEmail}
                    onChange={(e) => setSignatoryEmail(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="form-label" htmlFor="circPdfUpload">
                  মূল PDF / স্ক্যান কপি সংযুক্তি (ঐচ্ছিক, সর্বোচ্চ ৬ MB)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="circPdfUpload"
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    onChange={handlePdfFileUpload}
                    className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[var(--green-900)] file:text-white file:font-bold cursor-pointer"
                  />
                  {pdfUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPdfUrl('');
                        setPdfFileName('');
                      }}
                      className="text-xs font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer underline"
                    >
                      ফাইল সরান ({pdfFileName || 'সংযুক্ত'})
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#dce7e0]">
            {!editingId ? (
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--green-900)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPublishJobs}
                  onChange={(e) => setAutoPublishJobs(e.target.checked)}
                />
                <span>
                  প্রকাশের সাথে সাথেই সার্কুলারের সব পদ ({positions.length}টি) জব পোর্টালে আবেদনযোগ্য পদ হিসেবে যুক্ত করুন
                </span>
              </label>
            ) : (
              <span className="text-xs text-[var(--muted)]">
                সংরক্ষণের পর পদের তালিকা সিঙ্ক করতে কার্ডের &ldquo;জব পোর্টালে সব পদ সিঙ্ক করুন&rdquo; বাটন ব্যবহার করুন।
              </span>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  setShowBuilder(false);
                  resetBuilder();
                }}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap"
              >
                {saving
                  ? 'সংরক্ষণ হচ্ছে...'
                  : editingId
                    ? 'সার্কুলার আপডেট করুন'
                    : 'অফিশিয়াল সার্কুলার প্রকাশ করুন'}
              </button>
            </div>
          </div>
        </form>
      )}

      <BulkSelectBar
        totalCount={jobCirculars.length}
        selectedCount={circularSelection.selectedCount}
        allSelected={circularSelection.allSelected}
        onToggleAll={circularSelection.toggleAll}
        onClear={circularSelection.clear}
        onDeleteSelected={() => void handleBulkDeleteCirculars()}
        deleting={bulkDeleting}
        labelBn="জব সার্কুলার"
        compact
      />

      {/* Existing Official Circulars List */}
      {jobCirculars.length === 0 ? (
        <p className="text-xs text-[var(--muted)] py-3">
          এখনও কোনো অফিশিয়াল নিয়োগ বিজ্ঞপ্তি যোগ করা হয়নি।
        </p>
      ) : (
        <div className="divide-y divide-[#eef1ec]">
          {jobCirculars.map((circ) => {
            const totalVac = circ.positions.reduce(
              (sum, p) => sum + (Number(p.vacancies) || 1),
              0
            );
            return (
              <div
                key={circ.id}
                className={`py-3.5 px-2 -mx-2 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  circularSelection.selectedSet.has(circ.id) ? 'bg-[#fff5f4]' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    aria-label={`${circ.title} নির্বাচন`}
                    checked={circularSelection.selectedSet.has(circ.id)}
                    onChange={() => circularSelection.toggleOne(circ.id)}
                    className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                  />
                  <div className="space-y-1 min-w-0">
                  <p className="text-xs font-bold text-[var(--green-700)] tabular-nums">
                    স্মারক: {circ.memoNo} · প্রকাশ: {circ.publishDateBn} · শেষ তারিখ:{' '}
                    {circ.deadlineBn || circ.deadline}
                    {circ.pdfUrl ? ' · PDF সংযুক্ত' : ''}
                  </p>
                  <p className="font-extrabold text-sm text-[var(--ink)]">{circ.title}</p>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {circ.issuingOffice} ({circ.officeAddress}) · {circ.positions.length}টি ক্যাটাগরিতে{' '}
                    <strong>{totalVac}টি</strong> শূন্য পদ
                  </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewCircular(circ)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--green-700)] bg-[#f4fbf7] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    বিজ্ঞপ্তি ও PDF দেখুন
                  </button>
                  <button
                    type="button"
                    disabled={syncingId === circ.id}
                    onClick={() => void handleSyncPositionsToJobs(circ)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                  >
                    {syncingId === circ.id ? 'সিঙ্ক হচ্ছে...' : 'জব তালিকায় সব পদ সিঙ্ক'}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadForEdit(circ)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    সম্পাদনা
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleCircularActive(circ)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer whitespace-nowrap ${
                      circ.active
                        ? 'bg-[var(--ok-bg)] text-[var(--ok)] border-[#b6dfc7]'
                        : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)]'
                    }`}
                  >
                    {circ.active ? 'প্রকাশিত' : 'বন্ধ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCircular(circ)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Official Circular Preview Modal */}
      {previewCircular && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6">
            <OfficialJobCircularView
              circular={previewCircular}
              govtSealUrl={govtSealUrl}
              onClose={() => setPreviewCircular(null)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
