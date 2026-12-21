import { useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { PortalLoader } from './PortalLoader';
import {
  buildUnifiedReceiptEntries,
  chunkItemsForTwoUp,
  filterApplicationsForBulk,
  filterReceiptsForBulk,
  sanitizeBulkPdfFilename,
} from '../data/bulkDocuments';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CourseItem,
  MoneyReceiptRecord,
  PaymentRecord,
  SiteSettings,
} from '../types';
import { exportBatchDocumentsToA4Pdf } from '../utils/pdfExport';
import {
  AdmissionFormPrintDoc,
  AdmitCardPrintDoc,
  MoneyReceiptPrintDoc,
} from './PrintableDocumentTemplates';

export type BulkDocKind = 'admission_form' | 'admit_card' | 'money_receipt';

interface BulkDocumentsPanelProps {
  mode: 'admin' | 'trainer';
  courses: CourseItem[];
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  payments: PaymentRecord[];
  customReceipts: MoneyReceiptRecord[];
  settings: SiteSettings;
  loading?: boolean;
  onRefresh?: () => Promise<void>;
}

const APP_STATUS_OPTIONS = ['all', 'নির্বাচিত', 'অপেক্ষমাণ', 'নতুন', 'বাতিল'] as const;
const RECEIPT_STATUS_OPTIONS = ['all', 'পরিশোধিত', 'আংশিক', 'বকেয়া', 'বাতিল'] as const;

export function BulkDocumentsPanel({
  mode,
  courses,
  batches,
  applications,
  payments,
  customReceipts,
  settings,
  loading = false,
  onRefresh,
}: BulkDocumentsPanelProps) {
  const [docKind, setDocKind] = useState<BulkDocKind>('admit_card');
  const [courseFilter, setCourseFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [admitPerPage, setAdmitPerPage] = useState<1 | 2>(2);
  const [receiptLayout, setReceiptLayout] = useState<'dual_copy' | 'classic'>('dual_copy');
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(new Set());
  const [showPreviewLimit, setShowPreviewLimit] = useState(12);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const cancelRef = useRef(false);
  const pagesContainerRef = useRef<HTMLDivElement | null>(null);

  const printedAt = useMemo(
    () =>
      new Intl.DateTimeFormat('bn-BD', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Dhaka',
      }).format(new Date()),
    []
  );

  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === courseFilter),
    [courses, courseFilter]
  );

  const filteredBatches = useMemo(() => {
    if (courseFilter === 'all') return batches;
    return batches.filter((b) => b.courseId === courseFilter);
  }, [batches, courseFilter]);

  const selectedBatchObj = useMemo(
    () => batches.find((b) => b.id === batchFilter),
    [batches, batchFilter]
  );

  const criteria = useMemo(
    () => ({
      courseId: courseFilter,
      courseName: selectedCourseObj?.titleBn,
      batchId: batchFilter,
      batchTitle: selectedBatchObj?.title,
      status: statusFilter,
      search,
    }),
    [courseFilter, selectedCourseObj, batchFilter, selectedBatchObj, statusFilter, search]
  );

  const unifiedReceipts = useMemo(
    () => buildUnifiedReceiptEntries(payments, customReceipts, applications),
    [payments, customReceipts, applications]
  );

  const matchedApps = useMemo(
    () => filterApplicationsForBulk(applications, criteria),
    [applications, criteria]
  );

  const matchedReceipts = useMemo(
    () => filterReceiptsForBulk(unifiedReceipts, criteria),
    [unifiedReceipts, criteria]
  );

  const activeItems = useMemo(() => {
    if (docKind === 'money_receipt') {
      return matchedReceipts.map((r) => ({
        id: r.id,
        primaryLabel: r.payerNameBn,
        code: r.receiptNo,
        meta: `${r.courseName}${r.batchTitle ? ` · ${r.batchTitle}` : ''}`,
        status: r.status,
        extra: `৳${r.paidAmount.toLocaleString('en-US')}`,
      }));
    }
    return matchedApps.map((a) => ({
      id: a.ref,
      primaryLabel: a.nameBn,
      code: a.ref,
      meta: `${a.courseName}${a.batch ? ` · ${a.batch}` : ''}`,
      status: a.appStatus,
      extra: a.mobile,
    }));
  }, [docKind, matchedApps, matchedReceipts]);

  const selectedIds = useMemo(() => {
    const out: string[] = [];
    for (const item of activeItems) {
      if (!deselectedIds.has(item.id)) out.push(item.id);
    }
    return out;
  }, [activeItems, deselectedIds]);

  const selectedApps = useMemo(
    () => matchedApps.filter((a) => !deselectedIds.has(a.ref)),
    [matchedApps, deselectedIds]
  );

  const selectedReceipts = useMemo(
    () => matchedReceipts.filter((r) => !deselectedIds.has(r.id)),
    [matchedReceipts, deselectedIds]
  );

  const admitPairs = useMemo(() => chunkItemsForTwoUp(selectedApps), [selectedApps]);

  const totalPrintPages =
    docKind === 'admit_card' && admitPerPage === 2
      ? admitPairs.length
      : selectedIds.length;

  function handleSwitchKind(nextKind: BulkDocKind) {
    setDocKind(nextKind);
    setStatusFilter('all');
    setDeselectedIds(new Set());
  }

  function handleCourseChange(nextCourseId: string) {
    setCourseFilter(nextCourseId);
    setBatchFilter('all');
    setDeselectedIds(new Set());
  }

  function handleToggleItem(id: string) {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSelectAll() {
    setDeselectedIds(new Set());
  }

  function handleClearAll() {
    setDeselectedIds(new Set(activeItems.map((i) => i.id)));
  }

  async function handleBulkPdfDownload() {
    if (selectedIds.length === 0) {
      void Swal.fire({
        icon: 'warning',
        title: 'কোনো রেকর্ড নির্বাচিত নেই',
        text: 'অনুগ্রহ করে অন্তত একটি রেকর্ড নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    if (selectedIds.length > 60) {
      const confirm = await Swal.fire({
        icon: 'question',
        title: `${selectedIds.length}টি ডকুমেন্টের বড় PDF`,
        text: 'একসাথে ৬০টির বেশি ডকুমেন্ট ডাউনলোডে কিছু সময় লাগতে পারে। আপনি কি চালিয়ে যেতে চান?',
        showCancelButton: true,
        confirmButtonText: 'হ্যাঁ, তৈরি করুন',
        cancelButtonText: 'বাতিল',
        confirmButtonColor: '#0c3b2e',
      });
      if (!confirm.isConfirmed) return;
    }

    // Ensure all selected pages are mounted in the DOM container before capturing
    const prevLimit = showPreviewLimit;
    setShowPreviewLimit(Math.max(selectedIds.length, 500));
    setExporting(true);
    cancelRef.current = false;
    setProgress({ current: 0, total: totalPrintPages });

    await new Promise((r) => setTimeout(r, 120));

    try {
      const container = pagesContainerRef.current;
      if (!container) throw new Error('Print container not ready.');
      const pageEls = Array.from(
        container.querySelectorAll<HTMLElement>('[data-batch-page="true"]')
      );
      if (pageEls.length === 0) {
        throw new Error('No pages mounted.');
      }

      const kindPrefix =
        docKind === 'admission_form'
          ? 'AdmissionForms'
          : docKind === 'admit_card'
            ? 'AdmitCards'
            : 'MoneyReceipts';
      const filename = sanitizeBulkPdfFilename(
        kindPrefix,
        selectedCourseObj?.titleBn || 'AllCourses',
        selectedBatchObj?.batchCode || selectedBatchObj?.title || 'AllBatches'
      );

      await exportBatchDocumentsToA4Pdf({
        elements: pageEls,
        filename,
        orientation: 'portrait',
        marginMm: 0,
        fitSinglePageIfClose: true,
        imageQuality: pageEls.length > 15 ? 0.86 : 0.93,
        onProgress: (current, total) => setProgress({ current, total }),
        shouldCancel: () => cancelRef.current,
      });

      void Swal.fire({
        icon: 'success',
        title: 'বাল্ক PDF ডাউনলোড সম্পন্ন!',
        text: `${pageEls.length} পৃষ্ঠার A4 পিডিএফ ফাইল সফলভাবে তৈরি হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } catch (err) {
      if ((err as Error)?.message === 'BATCH_CANCELLED') {
        void Swal.fire({
          icon: 'info',
          title: 'বাল্ক PDF বাতিল করা হয়েছে',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        console.error('Bulk PDF export failed:', err);
        void Swal.fire({
          icon: 'error',
          title: 'বাল্ক PDF তৈরি করা যায়নি',
          text: 'অনুগ্রহ করে সংখ্যা কমিয়ে চেষ্টা করুন অথবা "ব্যাচ প্রিন্ট (A4)" বাটন ব্যবহার করুন।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setExporting(false);
      setProgress(null);
      setShowPreviewLimit(prevLimit);
    }
  }

  function handleBatchPrint() {
    if (selectedIds.length === 0) {
      void Swal.fire({
        icon: 'warning',
        title: 'কোনো রেকর্ড নির্বাচিত নেই',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (showPreviewLimit < selectedIds.length) {
      setShowPreviewLimit(Math.max(selectedIds.length, 500));
      window.setTimeout(() => window.print(), 180);
      return;
    }
    window.print();
  }

  const visibleAppPages = selectedApps.slice(0, showPreviewLimit);
  const visibleAdmitPairs = admitPairs.slice(0, showPreviewLimit);
  const visibleReceiptPages = selectedReceipts.slice(0, showPreviewLimit);

  return (
    <div className="space-y-4">
      {/* Control Panel (hidden during print) */}
      <section className="card-box space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="card-heading">
              বাল্ক ডকুমেন্ট ডাউনলোড ও ব্যাচ প্রিন্ট (A4)
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {mode === 'trainer'
                ? 'আপনার নির্ধারিত কোর্স ও ব্যাচের ভর্তি ফর্ম, প্রবেশপত্র এবং মানি রিসিট একসাথে পিডিএফ ডাউনলোড বা প্রিন্ট করুন।'
                : 'কোর্স বা ব্যাচ অনুযায়ী ভর্তি ফর্ম, প্রবেশপত্র ও মানি রিসিট এক ক্লিকে বাল্ক PDF ডাউনলোড বা ব্যাচ প্রিন্ট করুন।'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRefresh && (
              <button
                type="button"
                disabled={loading || exporting}
                onClick={() => void onRefresh()}
                className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-arrow-clockwise mr-1" aria-hidden="true"></i>
                রিফ্রেশ
              </button>
            )}
            <button
              type="button"
              disabled={exporting || selectedIds.length === 0}
              onClick={() => void handleBulkPdfDownload()}
              className="px-4 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
              {exporting && progress
                ? `PDF তৈরি হচ্ছে (${progress.current}/${progress.total})...`
                : `বাল্ক PDF ডাউনলোড (${totalPrintPages} পৃষ্ঠা)`}
            </button>
            {exporting && (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
              >
                বাতিল
              </button>
            )}
            <button
              type="button"
              disabled={exporting || selectedIds.length === 0}
              onClick={handleBatchPrint}
              className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i>
              ব্যাচ প্রিন্ট (A4)
            </button>
          </div>
        </div>

        {/* Export Progress Bar */}
        {exporting && progress && (
          <div className="space-y-1.5 bg-[#f2f7f4] border border-[var(--line)] rounded-xl p-3">
            <div className="flex justify-between text-xs font-bold text-[var(--green-900)] tabular-nums">
              <span>মাল্টি-পেজ A4 PDF রেন্ডার হচ্ছে...</span>
              <span>
                {progress.current} / {progress.total} পৃষ্ঠা
              </span>
            </div>
            <div className="h-2 rounded-full bg-white overflow-hidden border border-[var(--line)]">
              <div
                className="h-full bg-[var(--green-700)] transition-all duration-200"
                style={{
                  width: `${Math.min(100, Math.round((progress.current / Math.max(1, progress.total)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Document Type Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'admit_card',
                label: 'প্রবেশপত্র (Admit Cards)',
                sub: '১টি অথবা ২টি প্রতি A4 পৃষ্ঠা',
                icon: 'bi-person-badge-fill',
              },
              {
                id: 'admission_form',
                label: 'ভর্তি ফর্ম (Admission Forms)',
                sub: 'প্রতিটি ফর্ম আলাদা A4 পৃষ্ঠা',
                icon: 'bi-file-earmark-text-fill',
              },
              {
                id: 'money_receipt',
                label: 'মানি রিসিট (Money Receipts)',
                sub: 'অফিশিয়াল একক বা দ্বৈত কপি',
                icon: 'bi-receipt-cutoff',
              },
            ] as const
          ).map((opt) => {
            const active = docKind === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSwitchKind(opt.id)}
                className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                  active
                    ? 'border-[var(--green-900)] bg-[#edf5f0]'
                    : 'border-[var(--line)] bg-white hover:bg-[var(--paper)]'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-base ${
                    active
                      ? 'bg-[var(--green-900)] text-white'
                      : 'bg-[#f1f5f3] text-[var(--green-900)]'
                  }`}
                >
                  <i className={`bi ${opt.icon}`} aria-hidden="true"></i>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[var(--ink)]">{opt.label}</p>
                  <p className="text-[11px] text-[var(--muted)]">{opt.sub}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="form-label" htmlFor="bulkCourse">
              কোর্স / ট্রেড
            </label>
            <select
              id="bulkCourse"
              className="form-control"
              value={courseFilter}
              onChange={(e) => handleCourseChange(e.target.value)}
            >
              <option value="all">সকল কোর্স / ট্রেড</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleBn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="bulkBatch">
              ব্যাচ নির্বাচন
            </label>
            <select
              id="bulkBatch"
              className="form-control"
              value={batchFilter}
              onChange={(e) => {
                setBatchFilter(e.target.value);
                setDeselectedIds(new Set());
              }}
            >
              <option value="all">সকল ব্যাচ</option>
              {filteredBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.batchCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="bulkStatus">
              অবস্থা (Status)
            </label>
            <select
              id="bulkStatus"
              className="form-control"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setDeselectedIds(new Set());
              }}
            >
              {(docKind === 'money_receipt' ? RECEIPT_STATUS_OPTIONS : APP_STATUS_OPTIONS).map(
                (st) => (
                  <option key={st} value={st}>
                    {st === 'all' ? 'সকল অবস্থা' : st}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="bulkSearch">
              খুঁজুন (নাম / রোল / মোবাইল)
            </label>
            <input
              id="bulkSearch"
              type="text"
              className="form-control"
              placeholder="রোল, নাম বা TrxID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {docKind === 'admit_card' ? (
            <div>
              <label className="form-label" htmlFor="bulkAdmitLayout">
                প্রতি A4 পৃষ্ঠায় প্রবেশপত্র
              </label>
              <select
                id="bulkAdmitLayout"
                className="form-control"
                value={admitPerPage}
                onChange={(e) => setAdmitPerPage(e.target.value === '1' ? 1 : 2)}
              >
                <option value={2}>২টি (কাটিং গাইডসহ — সাশ্রয়ী)</option>
                <option value={1}>১টি (পূর্ণ A4 পৃষ্ঠা)</option>
              </select>
            </div>
          ) : docKind === 'money_receipt' ? (
            <div>
              <label className="form-label" htmlFor="bulkReceiptLayout">
                রিসিট লেআউট
              </label>
              <select
                id="bulkReceiptLayout"
                className="form-control"
                value={receiptLayout}
                onChange={(e) =>
                  setReceiptLayout(e.target.value === 'classic' ? 'classic' : 'dual_copy')
                }
              >
                <option value="dual_copy">দ্বৈত কপি (অফিস + শিক্ষার্থী)</option>
                <option value="classic">একক অফিশিয়াল কপি</option>
              </select>
            </div>
          ) : (
            <div className="flex items-end">
              <div className="w-full px-3 py-2.5 rounded-xl bg-[#f5f7f5] border border-[var(--line)] text-[11px] font-bold text-[var(--green-900)]">
                লেআউট: প্রতিটি ফর্ম আলাদা A4 পাতা
              </div>
            </div>
          )}
        </div>

        {/* Selection List Bar */}
        <div className="border border-[var(--line)] rounded-xl overflow-hidden">
          <div className="bg-[#f5f7f5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)]">
            <p className="text-xs font-extrabold text-[var(--green-900)] tabular-nums">
              মিল পাওয়া গেছে: {activeItems.length}টি · নির্বাচিত: {selectedIds.length}টি · মোট A4 পাতা: {totalPrintPages}টি
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-bold text-[var(--green-900)] cursor-pointer"
              >
                সব নির্বাচন
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-2.5 py-1 rounded-lg bg-white border border-[var(--line)] text-[11px] font-bold text-red-700 cursor-pointer"
              >
                সব বাতিল
              </button>
            </div>
          </div>

          {loading ? (
            <PortalLoader
              mode="inline"
              label="তথ্য লোড হচ্ছে..."
              emblemUrl={settings.faviconUrl || settings.govtSealUrl}
            />
          ) : activeItems.length === 0 ? (
            <p className="text-xs text-[var(--muted)] text-center py-6">
              নির্বাচিত কোর্স, ব্যাচ বা ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি।
            </p>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-[var(--line)] bg-white">
              {activeItems.map((item) => {
                const checked = !deselectedIds.has(item.id);
                return (
                  <label
                    key={item.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-[#f8fbf9]' : 'hover:bg-slate-50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleItem(item.id)}
                        className="w-4 h-4 accent-[#0c3b2e] shrink-0"
                      />
                      <span className="font-extrabold text-[var(--green-900)] tabular-nums shrink-0">
                        {item.code}
                      </span>
                      <span className="font-bold text-[var(--ink)] truncate">
                        {item.primaryLabel}
                      </span>
                      <span className="text-[11px] text-[var(--muted)] truncate hidden sm:inline">
                        ({item.meta})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-[11px] text-[var(--muted)] hidden md:inline">
                        {item.extra}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#eaf4ef] text-[#0c3b2e] text-[10px] font-bold">
                        {item.status}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Live Multi-Page A4 Preview & Print Container */}
      {selectedIds.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <p className="text-xs font-bold text-[var(--green-900)] tabular-nums">
              লাইভ A4 প্রিভিউ (প্রদর্শিত: {Math.min(showPreviewLimit, totalPrintPages)} / {totalPrintPages} পৃষ্ঠা)
            </p>
            {totalPrintPages > showPreviewLimit && (
              <button
                type="button"
                onClick={() => setShowPreviewLimit(totalPrintPages)}
                className="px-3 py-1 rounded-lg bg-white border border-[var(--line)] text-xs font-bold text-[var(--green-900)] cursor-pointer"
              >
                বাকি সব ({totalPrintPages - showPreviewLimit}টি) পৃষ্ঠা দেখান
              </button>
            )}
          </div>

          <div className="sheet-preview-scroll">
            <div ref={pagesContainerRef} className="bulk-print-stack flex flex-col gap-5">
              {docKind === 'admission_form' &&
                visibleAppPages.map((app) => (
                  <div key={app.ref} data-batch-page="true" className="batch-doc-page">
                    <AdmissionFormPrintDoc
                      record={app}
                      settings={settings}
                      printedAt={printedAt}
                    />
                  </div>
                ))}

              {docKind === 'admit_card' &&
                admitPerPage === 1 &&
                visibleAppPages.map((app) => (
                  <div key={app.ref} data-batch-page="true" className="batch-doc-page">
                    <AdmitCardPrintDoc
                      record={app}
                      settings={settings}
                      printedAt={printedAt}
                      compact={false}
                    />
                  </div>
                ))}

              {docKind === 'admit_card' &&
                admitPerPage === 2 &&
                visibleAdmitPairs.map(([first, second], idx) => (
                  <div
                    key={`${first.ref}-${second?.ref || 'single'}-${idx}`}
                    data-batch-page="true"
                    className="batch-doc-page batch-doc-page-2up"
                  >
                    <AdmitCardPrintDoc
                      record={first}
                      settings={settings}
                      printedAt={printedAt}
                      compact
                    />
                    {second && (
                      <>
                        <div className="batch-cut-divider">
                          ✂ এখান থেকে কাটুন / CUT ALONG THIS LINE
                        </div>
                        <AdmitCardPrintDoc
                          record={second}
                          settings={settings}
                          printedAt={printedAt}
                          compact
                        />
                      </>
                    )}
                  </div>
                ))}

              {docKind === 'money_receipt' &&
                visibleReceiptPages.map((r) => (
                  <div key={r.id} data-batch-page="true" className="batch-doc-page">
                    <MoneyReceiptPrintDoc
                      receipt={r}
                      settings={settings}
                      layout={receiptLayout}
                    />
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
