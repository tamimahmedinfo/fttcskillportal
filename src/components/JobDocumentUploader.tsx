import { useState } from 'react';
import Swal from 'sweetalert2';
import { SignatureInput } from './SignatureInput';
import type { JobDocumentAttachment, JobDocumentCategory } from '../types';

interface JobDocumentUploaderProps {
  photoData: string;
  onPhotoChange: (val: string) => void;
  signatureData: string;
  onSignatureChange: (val: string) => void;
  documents: JobDocumentAttachment[];
  onDocumentsChange: (docs: JobDocumentAttachment[]) => void;
  compactMode?: boolean;
}

const ALLOWED_DOC_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const STANDARD_SLOTS: Array<{
  category: Exclude<JobDocumentCategory, 'photo' | 'signature' | 'other'>;
  label: string;
  hint: string;
  recommended?: boolean;
}> = [
  {
    category: 'cv',
    label: 'জীবনবৃত্তান্ত (CV / Resume)',
    hint: 'PDF অথবা JPG/PNG (সর্বোচ্চ ৪ MB)',
    recommended: true,
  },
  {
    category: 'nid',
    label: 'জাতীয় পরিচয়পত্র (NID) / জন্ম নিবন্ধন',
    hint: 'স্পষ্ট স্ক্যান বা ছবি',
    recommended: true,
  },
  {
    category: 'certificate',
    label: 'শিক্ষাগত ও টিটিসি প্রশিক্ষণ সনদ',
    hint: 'SSC / কারিগরি সনদপত্রের কপি',
    recommended: true,
  },
  {
    category: 'experience',
    label: 'কর্মঅভিজ্ঞতার সনদ (Experience)',
    hint: 'যদি পূর্ব অভিজ্ঞতা থাকে',
  },
  {
    category: 'license',
    label: 'বিআরটিএ লাইসেন্স / পাসপোর্ট কপি',
    hint: 'ড্রাইভিং বা বিদেশ যাত্রা পদের জন্য',
  },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

export function JobDocumentUploader({
  photoData,
  onPhotoChange,
  signatureData,
  onSignatureChange,
  documents,
  onDocumentsChange,
  compactMode = false,
}: JobDocumentUploaderProps) {
  const [previewDoc, setPreviewDoc] = useState<JobDocumentAttachment | null>(null);
  const [otherLabel, setOtherLabel] = useState('');

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
      await Swal.fire({
        icon: 'warning',
        title: 'ভুল ফাইল ফরম্যাট',
        text: 'পাসপোর্ট ছবির জন্য শুধুমাত্র JPG, PNG অথবা WEBP ছবি দিন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      await Swal.fire({
        icon: 'warning',
        title: 'ছবি বড়',
        text: 'অনুগ্রহ করে ২.৫ মেগাবাইটের কম সাইজের ছবি আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const dataUrl = await readDataUrl(file);
    if (dataUrl) onPhotoChange(dataUrl);
  }

  async function handleSlotUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    category: JobDocumentCategory,
    label: string
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = file.type.toLowerCase();
    if (!ALLOWED_DOC_MIMES.has(mime)) {
      await Swal.fire({
        icon: 'warning',
        title: 'অসমর্থিত ফাইল',
        text: 'শুধুমাত্র PDF, JPG, PNG অথবা WEBP ফাইল আপলোড করা যাবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      await Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'প্রতিটি ডকুমেন্টের সর্বোচ্চ সাইজ ৪ মেগাবাইট হতে পারবে।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    const dataUrl = await readDataUrl(file);
    if (!dataUrl) return;

    const nextDoc: JobDocumentAttachment = {
      id: `doc-${category}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category,
      label: label.trim() || file.name,
      fileName: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      dataUrl,
      uploadedAt: new Date().toLocaleDateString('en-GB'),
    };

    if (category === 'other') {
      const othersCount = documents.filter((d) => d.category === 'other').length;
      if (othersCount >= 4) {
        await Swal.fire({
          icon: 'warning',
          title: 'সর্বোচ্চ সীমা',
          text: 'সর্বোচ্চ ৪টি অতিরিক্ত ডকুমেন্ট যুক্ত করা যাবে।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      onDocumentsChange([...documents, nextDoc]);
      setOtherLabel('');
    } else {
      const filtered = documents.filter((d) => d.category !== category);
      onDocumentsChange([...filtered, nextDoc]);
    }
  }

  function removeDoc(docId: string) {
    onDocumentsChange(documents.filter((d) => d.id !== docId));
  }

  const otherDocs = documents.filter((d) => d.category === 'other');
  const checklistCount =
    (photoData ? 1 : 0) +
    (signatureData ? 1 : 0) +
    (documents.some((d) => d.category === 'cv') ? 1 : 0) +
    (documents.some((d) => d.category === 'nid') ? 1 : 0) +
    (documents.some((d) => d.category === 'certificate') ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Document Readiness Bar */}
      <div className="bg-[var(--green-50)] border border-[#c5dfd2] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <p className="font-extrabold text-[var(--green-900)]">
            প্রয়োজনীয় ডকুমেন্ট প্রস্তুতি চেকলিস্ট ({checklistCount}/5 সম্পন্ন)
          </p>
          <p className="text-[var(--muted)] mt-0.5">
            ছবি, স্বাক্ষর, CV, NID ও সনদপত্র যুক্ত করলে নিয়োগদাতার কাছে আপনার আবেদন অধিক গ্রহণযোগ্য হয়।
          </p>
        </div>
        <div className="flex flex-wrap gap-2 font-bold tabular-nums">
          <span className={photoData ? 'text-[var(--ok)]' : 'text-[var(--muted)]'}>
            {photoData ? '✓' : '○'} ছবি
          </span>
          <span className={signatureData ? 'text-[var(--ok)]' : 'text-[var(--muted)]'}>
            {signatureData ? '✓' : '○'} স্বাক্ষর
          </span>
          <span
            className={
              documents.some((d) => d.category === 'cv') ? 'text-[var(--ok)]' : 'text-[var(--muted)]'
            }
          >
            {documents.some((d) => d.category === 'cv') ? '✓' : '○'} CV
          </span>
          <span
            className={
              documents.some((d) => d.category === 'nid') ? 'text-[var(--ok)]' : 'text-[var(--muted)]'
            }
          >
            {documents.some((d) => d.category === 'nid') ? '✓' : '○'} NID
          </span>
          <span
            className={
              documents.some((d) => d.category === 'certificate')
                ? 'text-[var(--ok)]'
                : 'text-[var(--muted)]'
            }
          >
            {documents.some((d) => d.category === 'certificate') ? '✓' : '○'} সনদ
          </span>
        </div>
      </div>

      {/* Photo & Signature Row */}
      <div className={`grid ${compactMode ? 'sm:grid-cols-2' : 'lg:grid-cols-2'} gap-4 items-start`}>
        {/* Passport Photo Upload */}
        <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="form-label mb-0">পাসপোর্ট সাইজের রঙিন ছবি (Photo)</span>
            {photoData && (
              <button
                type="button"
                onClick={() => onPhotoChange('')}
                className="text-[11px] font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer"
              >
                সরান
              </button>
            )}
          </div>
          <div className="flex items-center gap-3.5">
            <div className="w-20 h-24 rounded-lg border-2 border-dashed border-[#9fb0a5] bg-white flex items-center justify-center overflow-hidden shrink-0">
              {photoData ? (
                <img src={photoData} alt="প্রার্থীর ছবি" className="w-full h-full object-cover" />
              ) : (
                <i className="bi bi-person-bounding-box text-2xl text-[var(--muted)]" aria-hidden="true"></i>
              )}
            </div>
            <div className="space-y-2 flex-1 min-w-0">
              <p className="text-[11.5px] text-[var(--muted)] leading-snug">
                আবেদনপত্রের অফিশিয়াল কপিতে ছাপা হবে। JPG/PNG/WEBP (সর্বোচ্চ ২.৫ MB)।
              </p>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-bold cursor-pointer">
                <i className="bi bi-camera-fill" aria-hidden="true"></i>
                {photoData ? 'ছবি পরিবর্তন করুন' : 'ছবি আপলোড করুন'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e)}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Signature Input (Draw or Upload) */}
        <SignatureInput
          id="jobApplicantSig"
          label="প্রার্থীর স্বাক্ষর (আঁকুন বা ছবি আপলোড)"
          value={signatureData}
          onChange={onSignatureChange}
          helperText="আবেদনপত্রের Applicant's Copy-তে স্বাক্ষর সংযুক্ত হবে (PNG/JPG)।"
        />
      </div>

      {/* Standard Supporting Document Slots */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {STANDARD_SLOTS.map((slot) => {
          const attached = documents.find((d) => d.category === slot.category);
          const isPdf = attached?.mimeType.includes('pdf');
          return (
            <div
              key={slot.category}
              className={`border rounded-xl p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                attached
                  ? 'border-[#b6dfc7] bg-[#f4faf6]'
                  : 'border-[var(--line)] bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">
                    {slot.label}
                    {slot.recommended && (
                      <span className="text-[10px] font-bold text-[var(--green-700)] ml-1">
                        (গুরুত্বপূর্ণ)
                      </span>
                    )}
                  </p>
                </div>
                <p className="text-[11px] text-[var(--muted)]">{slot.hint}</p>
              </div>

              {attached ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 bg-white border border-[#c5dfd2] rounded-lg p-2">
                    {isPdf ? (
                      <i
                        className="bi bi-file-earmark-pdf-fill text-lg text-[var(--bad)] shrink-0"
                        aria-hidden="true"
                      ></i>
                    ) : (
                      <img
                        src={attached.dataUrl}
                        alt={attached.label}
                        className="w-8 h-8 rounded object-cover border border-[var(--line)] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[var(--ink)] truncate">
                        {attached.fileName}
                      </p>
                      <p className="text-[10px] text-[var(--muted)] tabular-nums">
                        {formatBytes(attached.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(attached)}
                      className="flex-1 py-1.5 px-2 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--ink)] cursor-pointer hover:bg-[var(--green-50)]"
                    >
                      <i className="bi bi-eye mr-1" aria-hidden="true"></i>দেখুন
                    </button>
                    <label className="flex-1 py-1.5 px-2 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--green-900)] cursor-pointer text-center hover:bg-[var(--green-50)]">
                      বদলান
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        className="hidden"
                        onChange={(e) => void handleSlotUpload(e, slot.category, slot.label)}
                      />
                    </label>
                    <button
                      type="button"
                      aria-label="অপসারণ করুন"
                      onClick={() => removeDoc(attached.id)}
                      className="py-1.5 px-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[11px] font-bold text-[var(--bad)] cursor-pointer"
                    >
                      <i className="bi bi-trash" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-dashed border-[#9fb0a5] bg-[#fafbf9] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] cursor-pointer transition-colors">
                  <i className="bi bi-cloud-arrow-up-fill" aria-hidden="true"></i>
                  <span>ফাইল নির্বাচন করুন</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => void handleSlotUpload(e, slot.category, slot.label)}
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>

      {/* Additional Custom Supporting Documents */}
      <div className="border border-[var(--line)] rounded-xl p-3.5 bg-[#fafbf9] space-y-3">
        <div>
          <p className="text-xs font-extrabold text-[var(--ink)]">
            অতিরিক্ত সহায়ক ডকুমেন্ট যুক্ত করুন (সর্বোচ্চ ৪টি)
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            যেমন: চারিত্রিক সনদ, পুলিশ ক্লিয়ারেন্স, নাগরিকত্ব সনদ, ভাষা দক্ষতা সনদ ইত্যাদি
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            placeholder="ডকুমেন্টের নাম লিখুন (যেমন: পুলিশ ক্লিয়ারেন্স)"
            className="form-control min-h-[38px] py-1.5 text-xs bg-white flex-1"
            value={otherLabel}
            onChange={(e) => setOtherLabel(e.target.value)}
          />
          <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0">
            <i className="bi bi-plus-circle-fill" aria-hidden="true"></i> ফাইল আপলোড করুন
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              onChange={(e) =>
                void handleSlotUpload(
                  e,
                  'other',
                  otherLabel.trim() || `অতিরিক্ত ডকুমেন্ট ${otherDocs.length + 1}`
                )
              }
            />
          </label>
        </div>

        {otherDocs.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-2">
            {otherDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 bg-white border border-[var(--line)] rounded-lg p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[var(--ink)] truncate">{doc.label}</p>
                  <p className="text-[11px] text-[var(--muted)] truncate tabular-nums">
                    {doc.fileName} · {formatBytes(doc.sizeBytes)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="px-2 py-1 rounded border border-[var(--line)] bg-white text-[11px] font-bold cursor-pointer"
                  >
                    দেখুন
                  </button>
                  <button
                    type="button"
                    onClick={() => removeDoc(doc.id)}
                    className="px-2 py-1 rounded border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-[11px] font-bold cursor-pointer"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[75] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[var(--line)] rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--line)] bg-[#fafbf9]">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-[var(--ink)] truncate">
                  {previewDoc.label}
                </h4>
                <p className="text-xs text-[var(--muted)] truncate">
                  {previewDoc.fileName} · {formatBytes(previewDoc.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPreviewDoc(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[#eef1ec] flex items-center justify-center min-h-[300px]">
              {previewDoc.mimeType.includes('pdf') ? (
                <iframe
                  title={previewDoc.fileName}
                  src={previewDoc.dataUrl}
                  className="w-full h-[64vh] rounded-lg border border-[var(--line)] bg-white"
                />
              ) : (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.label}
                  className="max-w-full max-h-[64vh] rounded-lg border border-[var(--line)] bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
