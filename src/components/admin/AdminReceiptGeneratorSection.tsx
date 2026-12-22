import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { computeReceiptTotals } from '../../data/moneyReceipt';
import {
  RECEIPT_CATEGORY_GROUPS,
  RECEIPT_TYPE_CATALOG,
  type ReceiptCategoryGroup,
  type ReceiptTypePreset,
} from '../../data/receiptCatalog';
import type {
  AdmissionBatch,
  ApplicationRecord,
  MoneyReceiptLineItem,
  MoneyReceiptRecord,
  ReceiptDesignConfig,
  SiteSettings,
} from '../../types';
import { downloadUtf8Csv, toBnNum } from '../../utils/monthlyRegisters';
import { exportBatchDocumentsToA4Pdf, exportElementToA4Pdf } from '../../utils/pdfExport';
import {
  RECEIPT_DESIGN_UPDATED_EVENT,
  loadReceiptDesign,
} from '../../utils/receiptDesign';
import { MoneyReceiptModal } from '../MoneyReceiptModal';
import { ReceiptSlipCanvas } from '../receipt/ReceiptSlipCanvas';
import { AdminReceiptDesignTab } from './AdminReceiptDesignTab';

interface AdminReceiptGeneratorSectionProps {
  token: string;
  settings: SiteSettings;
  batches: AdmissionBatch[];
  applications: ApplicationRecord[];
  onSettingsUpdated?: (updated: SiteSettings) => void;
}

type HubTab = 'builder' | 'bulk_event' | 'blank_book' | 'ledger' | 'design';
export function AdminReceiptGeneratorSection({
  token,
  settings,
  batches,
  applications,
  onSettingsUpdated,
}: AdminReceiptGeneratorSectionProps) {
  const [tab, setTab] = useState<HubTab>('builder');
  const [design, setDesign] = useState<ReceiptDesignConfig>(() => loadReceiptDesign(settings));
  const [savedReceipts, setSavedReceipts] = useState<MoneyReceiptRecord[]>([]);
  const [activeModalReceipt, setActiveModalReceipt] = useState<MoneyReceiptRecord | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    setDesign(loadReceiptDesign(settings));
  }, [settings.receiptDesign]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<ReceiptDesignConfig>).detail;
      if (detail) setDesign(detail);
    };
    window.addEventListener(RECEIPT_DESIGN_UPDATED_EVENT, handler);
    return () => window.removeEventListener(RECEIPT_DESIGN_UPDATED_EVENT, handler);
  }, []);

  // ---- TAB 1: Interactive Builder ----
  const [groupFilter, setGroupFilter] = useState<'সব' | ReceiptCategoryGroup>('সব');
  const [selectedPreset, setSelectedPreset] = useState<ReceiptTypePreset>(RECEIPT_TYPE_CATALOG[0]);
  const [customTitleBn, setCustomTitleBn] = useState(RECEIPT_TYPE_CATALOG[0].titleBn);
  const [lookupText, setLookupText] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerRef, setPayerRef] = useState('');
  const [mobile, setMobile] = useState('');
  const [courseName, setCourseName] = useState('');
  const [batchTitle, setBatchTitle] = useState('');
  const [method, setMethod] = useState('নগদ (Office Counter)');
  const [trxRef, setTrxRef] = useState('');
  const [issuedDate, setIssuedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<MoneyReceiptLineItem[]>([
    {
      id: 'item-1',
      title: RECEIPT_TYPE_CATALOG[0].titleBn.replace(/\s*রশিদ$/, ''),
      qty: 1,
      unitPrice: RECEIPT_TYPE_CATALOG[0].defaultAmount,
      lineTotal: RECEIPT_TYPE_CATALOG[0].defaultAmount,
    },
  ]);
  const [discount, setDiscount] = useState(0);
  const [paidMode, setPaidMode] = useState<'full' | 'custom'>('full');
  const [paidCustom, setPaidCustom] = useState(RECEIPT_TYPE_CATALOG[0].defaultAmount);
  const [remarks, setRemarks] = useState(RECEIPT_TYPE_CATALOG[0].defaultRemark);
  const [copyLayout, setCopyLayout] = useState<'single' | 'dual'>('dual');
  const [sendMail, setSendMail] = useState(false);
  const [savingReceipt, setSavingReceipt] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);

  // ---- TAB 2: Bulk Event / Picnic Batch Receipt Pack ----
  const [bulkPresetId, setBulkPresetId] = useState('picnic_tour');
  const [bulkBatchId, setBulkBatchId] = useState(batches[0]?.id || 'ALL');
  const [bulkAmount, setBulkAmount] = useState(800);
  const [bulkEventNote, setBulkEventNote] = useState('বার্ষিক পিকনিক ও শিক্ষা সফর ২০২৬');
  const [bulkDate, setBulkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const bulkPageRefs = useRef<Array<HTMLDivElement | null>>([]);

  // ---- TAB 3: Blank Pre-numbered Receipt Book ----
  const [blankPresetId, setBlankPresetId] = useState('picnic_tour');
  const [blankStartNo, setBlankStartNo] = useState(1);
  const [blankCount, setBlankCount] = useState(10);
  const [blankPrefix, setBlankPrefix] = useState('PIC');
  const [blankRemark, setBlankRemark] = useState('বার্ষিক পিকনিক ও শিক্ষা সফর চাঁদা বাবদ গৃহীত।');
  const blankPageRefs = useRef<Array<HTMLDivElement | null>>([]);

  // ---- TAB 4: Ledger ----
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerStatus, setLedgerStatus] = useState('সব');

  const loadReceipts = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const res = await fetch('/api/admin/money-receipts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { receipts?: MoneyReceiptRecord[] };
      if (Array.isArray(json.receipts)) setSavedReceipts(json.receipts);
    } finally {
      setLoadingLedger(false);
    }
  }, [token]);

  useEffect(() => {
    void loadReceipts();
  }, [loadReceipts]);

  useEffect(() => {
    if (bulkBatchId !== 'ALL' && !batches.some((b) => b.id === bulkBatchId)) {
      setBulkBatchId(batches[0]?.id || 'ALL');
    }
  }, [batches, bulkBatchId]);

  const filteredCatalog = useMemo(() => {
    if (groupFilter === 'সব') return RECEIPT_TYPE_CATALOG;
    return RECEIPT_TYPE_CATALOG.filter((p) => p.group === groupFilter);
  }, [groupFilter]);

  const totals = useMemo(
    () =>
      computeReceiptTotals(
        items,
        discount,
        paidMode === 'full' ? undefined : paidCustom
      ),
    [items, discount, paidMode, paidCustom]
  );

  function applyPreset(preset: ReceiptTypePreset, mode: 'replace' | 'append') {
    setSelectedPreset(preset);
    setCustomTitleBn(preset.titleBn);
    const label = preset.titleBn.replace(/\s*রশিদ$/, '');
    const newItem: MoneyReceiptLineItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: label,
      qty: 1,
      unitPrice: preset.defaultAmount,
      lineTotal: preset.defaultAmount,
    };
    if (mode === 'replace') {
      setItems([newItem]);
      setRemarks(preset.defaultRemark);
      setPaidCustom(preset.defaultAmount);
      setDiscount(0);
    } else {
      setItems((prev) => [...prev, newItem]);
    }
  }

  function updateItem(idx: number, patch: Partial<MoneyReceiptLineItem>) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        next.lineTotal = (Math.max(1, Number(next.qty) || 1)) * (Math.max(0, Number(next.unitPrice) || 0));
        return next;
      })
    );
  }

  function handleLookupApplicant() {
    const q = lookupText.trim().toLowerCase();
    if (!q) return;
    const found = applications.find(
      (a) =>
        (a.ref || '').toLowerCase() === q ||
        (a.mobile || '').includes(q) ||
        (a.nameBn || '').toLowerCase().includes(q) ||
        (a.nameEn || '').toLowerCase().includes(q)
    );
    if (!found) {
      void Swal.fire({
        icon: 'info',
        title: 'খুঁজে পাওয়া যায়নি',
        text: 'এই রোল, মোবাইল বা নামে কোনো আবেদনকারী পাওয়া যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setPayerName(found.nameBn || found.nameEn);
    setPayerRef(found.ref);
    setMobile(found.mobile);
    setCourseName(found.courseName || '');
    setBatchTitle(found.batch || '');
  }

  async function handleSaveAndOpenOfficial() {
    if (!payerName.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'প্রদানকারীর নাম দিন',
        text: 'রশিদ সংরক্ষণ করতে নাম লেখা আবশ্যক।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSavingReceipt(true);
    try {
      const res = await fetch('/api/admin/money-receipts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          payerNameBn: payerName.trim(),
          payerRef: payerRef.trim(),
          courseName: courseName.trim() || customTitleBn,
          batchTitle: batchTitle.trim(),
          mobile: mobile.trim(),
          method,
          trxRef: trxRef.trim(),
          issuedDate,
          remarks: remarks.trim() || customTitleBn,
          items,
          discount,
          paidAmount: totals.paidAmount,
          sendInternalMail: sendMail,
        }),
      });
      const json = (await res.json()) as {
        status?: string;
        receipt?: MoneyReceiptRecord;
        receipts?: MoneyReceiptRecord[];
        message?: string;
      };
      if (!res.ok || !json.receipt) {
        await Swal.fire({
          icon: 'error',
          title: 'সংরক্ষণ ব্যর্থ',
          text: json.message || 'রশিদ তৈরি করা যায়নি।',
        });
        return;
      }
      if (json.receipts) setSavedReceipts(json.receipts);
      else await loadReceipts();
      setActiveModalReceipt(json.receipt);
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সংযোগ ত্রুটি',
        text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setSavingReceipt(false);
    }
  }

  async function handleDownloadPreviewPdf() {
    if (!previewRef.current) return;
    setExportingPdf(true);
    try {
      await exportElementToA4Pdf({
        element: previewRef.current,
        filename: `receipt-${selectedPreset.code}-${issuedDate}.pdf`,
        orientation: 'portrait',
        marginMm: 6,
        fitSinglePageIfClose: true,
        imageQuality: 0.95,
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'PDF তৈরি ব্যর্থ',
        text: 'অনুগ্রহ করে প্রিন্ট বাটন ব্যবহার করুন অথবা আবার চেষ্টা করুন।',
      });
    } finally {
      setExportingPdf(false);
    }
  }

  // Bulk Event Pack computed
  const bulkPreset = useMemo(
    () => RECEIPT_TYPE_CATALOG.find((p) => p.id === bulkPresetId) || RECEIPT_TYPE_CATALOG[0],
    [bulkPresetId]
  );
  const bulkBatch = useMemo(() => batches.find((b) => b.id === bulkBatchId), [batches, bulkBatchId]);
  const bulkTrainees = useMemo(() => {
    return applications
      .filter((a) => {
        if (bulkBatchId !== 'ALL' && bulkBatch) {
          const match =
            a.batchId === bulkBatch.id ||
            (a.batch && a.batch === bulkBatch.title) ||
            (!a.batchId && a.courseId === bulkBatch.courseId);
          if (!match) return false;
        }
        return a.appStatus !== 'বাতিল';
      })
      .sort((a, b) => (a.ref || '').localeCompare(b.ref || '', 'en'));
  }, [applications, bulkBatch, bulkBatchId]);

  const bulkPages = useMemo(() => {
    const pages: ApplicationRecord[][] = [];
    for (let i = 0; i < bulkTrainees.length; i += 2) {
      pages.push(bulkTrainees.slice(i, i + 2));
    }
    return pages;
  }, [bulkTrainees]);

  // Blank Receipt Book computed
  const blankPreset = useMemo(
    () => RECEIPT_TYPE_CATALOG.find((p) => p.id === blankPresetId) || RECEIPT_TYPE_CATALOG[0],
    [blankPresetId]
  );
  const blankPages = useMemo(() => {
    const safeCount = Math.max(1, Math.min(40, Number(blankCount) || 10));
    const serials = Array.from({ length: safeCount }, (_, i) => {
      const n = Math.max(1, Number(blankStartNo) || 1) + i;
      return `${(blankPrefix || blankPreset.code).toUpperCase()}-${String(n).padStart(4, '0')}`;
    });
    const pages: string[][] = [];
    for (let i = 0; i < serials.length; i += 2) {
      pages.push(serials.slice(i, i + 2));
    }
    return pages;
  }, [blankCount, blankStartNo, blankPrefix, blankPreset.code]);

  async function exportMultiPages(refs: Array<HTMLDivElement | null>, filename: string) {
    const valid = refs.filter((el): el is HTMLDivElement => el !== null);
    if (valid.length === 0) return;
    setExportingPdf(true);
    try {
      await exportBatchDocumentsToA4Pdf({
        elements: valid,
        filename,
        orientation: 'portrait',
        marginMm: 6,
        fitSinglePageIfClose: true,
        imageQuality: 0.94,
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'PDF তৈরি ব্যর্থ',
        text: 'অনুগ্রহ করে প্রিন্ট বাটন ব্যবহার করুন অথবা কম সংখ্যক পৃষ্ঠা নিয়ে চেষ্টা করুন।',
      });
    } finally {
      setExportingPdf(false);
    }
  }

  // Ledger computed
  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return savedReceipts.filter((r) => {
      if (ledgerStatus !== 'সব' && r.status !== ledgerStatus) return false;
      if (!q) return true;
      return (
        r.receiptNo.toLowerCase().includes(q) ||
        r.payerNameBn.toLowerCase().includes(q) ||
        (r.payerRef || '').toLowerCase().includes(q) ||
        (r.mobile || '').includes(q) ||
        (r.courseName || '').toLowerCase().includes(q) ||
        r.items.some((i) => i.title.toLowerCase().includes(q))
      );
    });
  }, [savedReceipts, ledgerSearch, ledgerStatus]);

  const ledgerStats = useMemo(() => {
    const active = savedReceipts.filter((r) => r.status !== 'বাতিল');
    return {
      totalCount: savedReceipts.length,
      collected: active.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0),
      due: active.reduce((s, r) => s + (Number(r.dueAmount) || 0), 0),
      voided: savedReceipts.filter((r) => r.status === 'বাতিল').length,
    };
  }, [savedReceipts]);

  async function handleVoidReceipt(r: MoneyReceiptRecord) {
    const { value: reason, isConfirmed } = await Swal.fire({
      icon: 'warning',
      title: `${r.receiptNo} বাতিল করবেন?`,
      input: 'text',
      inputPlaceholder: 'বাতিলের কারণ লিখুন...',
      showCancelButton: true,
      confirmButtonText: 'বাতিল চিহ্নিত করুন',
      cancelButtonText: 'ফিরে যান',
      confirmButtonColor: '#b42318',
    });
    if (!isConfirmed) return;
    try {
      const res = await fetch(`/api/admin/money-receipts/${encodeURIComponent(r.id)}/void`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: reason || 'অ্যাডমিন কর্তৃক বাতিল' }),
      });
      if (!res.ok) {
        await Swal.fire({ icon: 'error', title: 'বাতিল করা যায়নি', text: 'অনুগ্রহ করে আবার চেষ্টা করুন।' });
        return;
      }
      const json = (await res.json()) as { receipts?: MoneyReceiptRecord[] };
      if (json.receipts) setSavedReceipts(json.receipts);
    } catch {
      await Swal.fire({ icon: 'error', title: 'সংযোগ ত্রুটি', text: 'রশিদ বাতিল করা যায়নি।' });
    }
  }

  async function handleDeleteReceipt(r: MoneyReceiptRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${r.receiptNo} স্থায়ীভাবে মুছবেন?`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    try {
      const res = await fetch(`/api/admin/money-receipts/${encodeURIComponent(r.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        await Swal.fire({ icon: 'error', title: 'মুছে ফেলা যায়নি', text: 'অনুগ্রহ করে আবার চেষ্টা করুন।' });
        return;
      }
      setSavedReceipts((prev) => prev.filter((item) => item.id !== r.id));
    } catch {
      await Swal.fire({ icon: 'error', title: 'সংযোগ ত্রুটি', text: 'রশিদ মুছে ফেলা যায়নি।' });
    }
  }

  const previewSerial = `PREVIEW-${selectedPreset.code}-${issuedDate.replace(/-/g, '').slice(2)}`;

  return (
    <div className="space-y-4">
      {/* Top Hub Tabs */}
      <section className="card-box space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="card-heading">
              রশিদ ও অন্যান্য ডকুমেন্ট জেনারেটর ({toBnNum(RECEIPT_TYPE_CATALOG.length)} ধরনের রশিদ)
            </h2>
            <p className="text-xs text-[var(--muted)]">
              ভর্তি, ফরম বিক্রয়, রেজিস্ট্রেশন, সেশন, বেতন, পরীক্ষা, সনদ, জামানত, হোস্টেল, পিকনিকসহ
              সব ধরনের অফিসিয়াল রশিদ, ব্যাচ প্যাক ও ফাঁকা রশিদ বই তৈরি করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap"
          >
            <i className="bi bi-printer-fill mr-1" aria-hidden="true"></i>প্রিন্ট করুন
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl border border-[var(--line)]">
          {(
            [
              { id: 'builder', icon: 'bi-receipt-cutoff', label: 'রশিদ তৈরি (২৬ ধরন)' },
              { id: 'bulk_event', icon: 'bi-bus-front-fill', label: 'পিকনিক / ব্যাচ বাল্ক রশিদ' },
              { id: 'blank_book', icon: 'bi-journals', label: 'ফাঁকা রশিদ বই (বই প্রিন্ট)' },
              { id: 'ledger', icon: 'bi-list-check', label: `সংরক্ষিত রশিদ (${savedReceipts.length})` },
              { id: 'design', icon: 'bi-palette2', label: 'টেমপ্লেট ও লোগো ডিজাইন' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold border-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-[var(--green-900)] text-white shadow-sm'
                  : 'bg-transparent text-[var(--ink)] hover:bg-white/60'
              }`}
            >
              <i className={`bi ${t.icon}`} aria-hidden="true"></i>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* =================== TAB 1: INTERACTIVE RECEIPT BUILDER =================== */}
      {tab === 'builder' && (
        <div className="space-y-4">
          {/* Receipt Type Catalog Picker */}
          <section className="card-box space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                ধাপ ১: রশিদের ধরন নির্বাচন করুন
              </h3>
              <div className="flex flex-wrap gap-1">
                {(['সব', ...RECEIPT_CATEGORY_GROUPS] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupFilter(g)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                      groupFilter === g
                        ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                        : 'bg-white text-[var(--muted)] border-[var(--line)] hover:text-[var(--green-900)]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
              {filteredCatalog.map((preset) => {
                const isSelected = selectedPreset.id === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`p-2.5 rounded-xl border transition-colors flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-[var(--green-900)] bg-[var(--green-50)]'
                        : 'border-[var(--line)] bg-white hover:border-[var(--green-700)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => applyPreset(preset, 'replace')}
                      className="text-left bg-transparent border-0 p-0 cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <i className={`bi ${preset.icon} text-sm text-[var(--green-700)]`} aria-hidden="true"></i>
                        <span className="text-[10px] font-extrabold text-[var(--muted)] tabular-nums">
                          ৳{preset.defaultAmount}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-[var(--ink)] leading-snug">
                        {preset.titleBn}
                      </p>
                      <p className="text-[10px] text-[var(--muted)] leading-tight truncate">
                        {preset.titleEn}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset(preset, 'append')}
                      className="text-[10px] font-bold text-[var(--green-700)] bg-white/80 border border-[#c5dfd2] rounded px-1.5 py-0.5 cursor-pointer hover:bg-white self-start"
                    >
                      + কম্বোতে যোগ
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Form + Live Preview Split */}
          <div className="grid xl:grid-cols-12 gap-4 items-start">
            {/* Builder Form */}
            <section className="xl:col-span-5 card-box space-y-3 no-print">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                ধাপ ২: তথ্য ও টাকার বিবরণ
              </h3>

              {/* Applicant Auto-Lookup */}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="রোল নং / মোবাইল / নাম লিখে অটো-ফিল..."
                  className="form-control text-xs flex-1"
                  value={lookupText}
                  onChange={(e) => setLookupText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupApplicant();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleLookupApplicant}
                  className="px-3 py-2 rounded-xl bg-[var(--green-50)] border border-[#c5dfd2] text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap"
                >
                  খুঁজুন
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="form-label text-xs" htmlFor="rcTitle">রশিদের শিরোনাম</label>
                  <input id="rcTitle" className="form-control text-xs" value={customTitleBn} onChange={(e) => setCustomTitleBn(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcName">প্রদানকারীর নাম <span className="req">*</span></label>
                  <input id="rcName" className="form-control text-xs" placeholder="শিক্ষার্থী/দাতার নাম" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcRef">রোল / আইডি নং</label>
                  <input id="rcRef" className="form-control text-xs" placeholder="যেমন: DBP-101" value={payerRef} onChange={(e) => setPayerRef(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcMobile">মোবাইল নম্বর</label>
                  <input id="rcMobile" className="form-control text-xs" placeholder="01XXXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcDate">তারিখ</label>
                  <input id="rcDate" type="date" className="form-control text-xs" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcCourse">কোর্স / বিভাগ</label>
                  <input id="rcCourse" className="form-control text-xs" value={courseName} onChange={(e) => setCourseName(e.target.value)} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcBatch">ব্যাচ</label>
                  <input id="rcBatch" className="form-control text-xs" value={batchTitle} onChange={(e) => setBatchTitle(e.target.value)} />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2 pt-2 border-t border-[#eef1ec]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[var(--ink)]">ফি / খাতের তালিকা</span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        { id: `item-${Date.now()}`, title: 'অন্যান্য ফি', qty: 1, unitPrice: 100, lineTotal: 100 },
                      ])
                    }
                    className="text-[11px] font-bold text-[var(--green-700)] hover:underline cursor-pointer"
                  >
                    + নতুন খাত যোগ
                  </button>
                </div>
                {items.map((it, idx) => (
                  <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      className="form-control text-xs col-span-6"
                      value={it.title}
                      onChange={(e) => updateItem(idx, { title: e.target.value })}
                    />
                    <input
                      type="number"
                      min={1}
                      className="form-control text-xs col-span-2"
                      value={it.qty}
                      onChange={(e) => updateItem(idx, { qty: Math.max(1, Number(e.target.value) || 1) })}
                    />
                    <input
                      type="number"
                      min={0}
                      className="form-control text-xs col-span-3"
                      value={it.unitPrice}
                      onChange={(e) => updateItem(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })}
                    />
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-[var(--bad)] font-bold bg-transparent border-0 cursor-pointer disabled:opacity-30"
                      aria-label="খাত মুছুন"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              {/* Payment, Discount & Method */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#eef1ec]">
                <div>
                  <label className="form-label text-xs" htmlFor="rcDisc">ছাড় (৳)</label>
                  <input id="rcDisc" type="number" min={0} className="form-control text-xs" value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))} />
                </div>
                <div>
                  <label className="form-label text-xs" htmlFor="rcPaidMode">পরিশোধের ধরন</label>
                  <select id="rcPaidMode" className="form-select text-xs" value={paidMode} onChange={(e) => setPaidMode(e.target.value as 'full' | 'custom')}>
                    <option value="full">সম্পূর্ণ (৳{totals.netPayable})</option>
                    <option value="custom">আংশিক / কাস্টম</option>
                  </select>
                </div>
                {paidMode === 'custom' && (
                  <div>
                    <label className="form-label text-xs" htmlFor="rcPaidVal">পরিশোধিত (৳)</label>
                    <input id="rcPaidVal" type="number" min={0} className="form-control text-xs" value={paidCustom} onChange={(e) => setPaidCustom(Math.max(0, Number(e.target.value) || 0))} />
                  </div>
                )}
                <div>
                  <label className="form-label text-xs" htmlFor="rcMethod">মাধ্যম</label>
                  <select id="rcMethod" className="form-select text-xs" value={method} onChange={(e) => setMethod(e.target.value)}>
                    <option value="নগদ (Office Counter)">নগদ (অফিস কাউন্টার)</option>
                    <option value="bKash">বিকাশ (bKash)</option>
                    <option value="Nagad">নগদ (Nagad)</option>
                    <option value="Rocket">রকেট (Rocket)</option>
                    <option value="Bank Deposit">ব্যাংক জমা</option>
                  </select>
                </div>
                <div className={paidMode === 'custom' ? 'sm:col-span-2' : 'col-span-2'}>
                  <label className="form-label text-xs" htmlFor="rcTrx">TrxID / রেফারেন্স</label>
                  <input id="rcTrx" className="form-control text-xs" placeholder="ঐচ্ছিক" value={trxRef} onChange={(e) => setTrxRef(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="form-label text-xs" htmlFor="rcRem">মন্তব্য</label>
                <input id="rcRem" className="form-control text-xs" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input type="checkbox" checked={sendMail} onChange={(e) => setSendMail(e.target.checked)} className="w-3.5 h-3.5 accent-[var(--green-900)]" />
                  <span>শিক্ষার্থীর ইনবক্সে পাঠান</span>
                </label>
                <select
                  aria-label="প্রিন্ট কপি লেআউট"
                  className="border border-[var(--line)] rounded-lg px-2 py-1 text-xs font-bold bg-white"
                  value={copyLayout}
                  onChange={(e) => setCopyLayout(e.target.value as 'single' | 'dual')}
                >
                  <option value="dual">দ্বৈত কপি (শিক্ষার্থী + অফিস)</option>
                  <option value="single">একক কপি (A4)</option>
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingReceipt}
                  onClick={() => void handleSaveAndOpenOfficial()}
                  className="py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
                >
                  <i className="bi bi-check2-circle mr-1" aria-hidden="true"></i>
                  {savingReceipt ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও অফিসিয়াল রশিদ'}
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPreviewPdf()}
                  className="py-2.5 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer disabled:opacity-60"
                >
                  <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                  {exportingPdf ? 'PDF হচ্ছে...' : 'সরাসরি PDF ডাউনলোড'}
                </button>
              </div>
            </section>

            {/* Live Printable Preview */}
            <section className="xl:col-span-7 overflow-x-auto bg-white border border-[var(--line)] rounded-2xl p-4 shadow-sm">
              <div ref={previewRef} className="bg-white space-y-4" style={{ minWidth: '620px' }}>
                <ReceiptSlipCanvas
                  settings={settings}
                  design={design}
                  forceTemplate={copyLayout === 'dual' ? (design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate) : undefined}
                  receiptTitleBn={customTitleBn}
                  receiptTitleEn={selectedPreset.titleEn}
                  receiptNo={previewSerial}
                  copyLabel={copyLayout === 'dual' ? 'শিক্ষার্থী কপি' : undefined}
                  issuedDate={issuedDate}
                  payerName={payerName}
                  payerRef={payerRef}
                  mobile={mobile}
                  courseName={courseName}
                  batchTitle={batchTitle}
                  method={method}
                  trxRef={trxRef}
                  items={items}
                  discount={discount}
                  paidAmount={totals.paidAmount}
                  remarks={remarks}
                  compact={copyLayout === 'dual'}
                />

                {copyLayout === 'dual' && (
                  <>
                    <div style={{ borderTop: '1.5px dashed #64748b', textAlign: 'center', fontSize: '9px', color: '#64748b', lineHeight: 0 }}>
                      <span style={{ background: '#fff', padding: '0 8px' }}>✂ এখান থেকে কেটে আলাদা করুন</span>
                    </div>
                    <ReceiptSlipCanvas
                      settings={settings}
                      design={design}
                      forceTemplate={design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate}
                      receiptTitleBn={customTitleBn}
                      receiptTitleEn={selectedPreset.titleEn}
                      receiptNo={previewSerial}
                      copyLabel="অফিস কপি"
                      issuedDate={issuedDate}
                      payerName={payerName}
                      payerRef={payerRef}
                      mobile={mobile}
                      courseName={courseName}
                      batchTitle={batchTitle}
                      method={method}
                      trxRef={trxRef}
                      items={items}
                      discount={discount}
                      paidAmount={totals.paidAmount}
                      remarks={remarks}
                      compact
                    />
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =================== TAB 2: BULK PICNIC / EVENT RECEIPT PACK =================== */}
      {tab === 'bulk_event' && (
        <div className="space-y-4">
          <section className="card-box grid sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
            <div>
              <label className="form-label text-xs" htmlFor="bkType">রশিদের ধরন</label>
              <select
                id="bkType"
                className="form-select text-xs"
                value={bulkPresetId}
                onChange={(e) => {
                  setBulkPresetId(e.target.value);
                  const found = RECEIPT_TYPE_CATALOG.find((p) => p.id === e.target.value);
                  if (found) {
                    setBulkAmount(found.defaultAmount);
                    setBulkEventNote(found.defaultRemark);
                  }
                }}
              >
                {RECEIPT_TYPE_CATALOG.map((p) => (
                  <option key={p.id} value={p.id}>{p.titleBn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="bkBatch">ব্যাচ</label>
              <select id="bkBatch" className="form-select text-xs" value={bulkBatchId} onChange={(e) => setBulkBatchId(e.target.value)}>
                <option value="ALL">
                  সকল ব্যাচ ({applications.filter((a) => a.appStatus !== 'বাতিল').length})
                </option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.batchCode})</option>)}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="bkAmt">টাকার পরিমাণ (৳)</label>
              <input id="bkAmt" type="number" min={0} className="form-control text-xs" value={bulkAmount} onChange={(e) => setBulkAmount(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="bkDate">তারিখ</label>
              <input id="bkDate" type="date" className="form-control text-xs" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={exportingPdf || bulkTrainees.length === 0}
                onClick={() =>
                  void exportMultiPages(
                    bulkPageRefs.current.slice(0, bulkPages.length),
                    `bulk-${bulkPreset.code}-${bulkBatch?.batchCode || 'all'}.pdf`
                  )
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                সব PDF ({toBnNum(bulkTrainees.length)}টি)
              </button>
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <label className="form-label text-xs" htmlFor="bkNote">অনুষ্ঠান / বিবরণ / মন্তব্য</label>
              <input id="bkNote" className="form-control text-xs" value={bulkEventNote} onChange={(e) => setBulkEventNote(e.target.value)} />
            </div>
          </section>

          {bulkPages.length === 0 ? (
            <div className="card-box text-center text-xs text-[var(--muted)] py-10">
              নির্বাচিত ব্যাচে কোনো প্রশিক্ষণার্থী পাওয়া যায়নি।
            </div>
          ) : (
            <div className="space-y-5">
              {bulkPages.map((pair, pIdx) => (
                <div key={pIdx} className="overflow-x-auto bg-white border border-[var(--line)] rounded-xl p-4 shadow-sm">
                  <div
                    ref={(el) => {
                      bulkPageRefs.current[pIdx] = el;
                    }}
                    className="bg-white space-y-5"
                    style={{ minWidth: '640px', pageBreakAfter: pIdx < bulkPages.length - 1 ? 'always' : 'auto' }}
                  >
                    {pair.map((t, sIdx) => {
                      const serialNum = pIdx * 2 + sIdx + 1;
                      return (
                        <div key={t.ref} className="space-y-4">
                          {sIdx === 1 && (
                            <div style={{ borderTop: '1.5px dashed #64748b', textAlign: 'center', fontSize: '9px', color: '#64748b', lineHeight: 0 }}>
                              <span style={{ background: '#fff', padding: '0 8px' }}>✂ কাটার দাগ</span>
                            </div>
                          )}
                          <ReceiptSlipCanvas
                            settings={settings}
                            design={design}
                            forceTemplate={design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate}
                            receiptTitleBn={bulkPreset.titleBn}
                            receiptTitleEn={bulkPreset.titleEn}
                            receiptNo={`${bulkPreset.code}-${bulkDate.slice(0, 4)}-${String(serialNum).padStart(4, '0')}`}
                            issuedDate={bulkDate}
                            payerName={t.nameBn || t.nameEn}
                            payerRef={t.ref}
                            mobile={t.mobile}
                            courseName={t.courseName || bulkBatch?.courseName || ''}
                            batchTitle={t.batch || bulkBatch?.title || ''}
                            method="নগদ (অফিস কাউন্টার)"
                            trxRef=""
                            items={[
                              {
                                id: `b-${t.ref}`,
                                title: bulkPreset.titleBn.replace(/\s*রশিদ$/, ''),
                                qty: 1,
                                unitPrice: bulkAmount,
                                lineTotal: bulkAmount,
                              },
                            ]}
                            discount={0}
                            paidAmount={bulkAmount}
                            remarks={bulkEventNote}
                            compact
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================== TAB 3: BLANK RECEIPT BOOK GENERATOR =================== */}
      {tab === 'blank_book' && (
        <div className="space-y-4">
          <section className="card-box grid sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
            <div>
              <label className="form-label text-xs" htmlFor="blType">রশিদ বইয়ের ধরন</label>
              <select
                id="blType"
                className="form-select text-xs"
                value={blankPresetId}
                onChange={(e) => {
                  setBlankPresetId(e.target.value);
                  const found = RECEIPT_TYPE_CATALOG.find((p) => p.id === e.target.value);
                  if (found) {
                    setBlankPrefix(found.code);
                    setBlankRemark(found.defaultRemark);
                  }
                }}
              >
                {RECEIPT_TYPE_CATALOG.map((p) => (
                  <option key={p.id} value={p.id}>{p.titleBn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="blPref">কোড প্রিফিক্স</label>
              <input id="blPref" className="form-control text-xs" maxLength={8} value={blankPrefix} onChange={(e) => setBlankPrefix(e.target.value.toUpperCase())} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="blStart">শুরুর সিরিয়াল</label>
              <input id="blStart" type="number" min={1} className="form-control text-xs" value={blankStartNo} onChange={(e) => setBlankStartNo(Math.max(1, Number(e.target.value) || 1))} />
            </div>
            <div>
              <label className="form-label text-xs" htmlFor="blCnt">কতটি রশিদ? (১–৪০)</label>
              <input id="blCnt" type="number" min={1} max={40} className="form-control text-xs" value={blankCount} onChange={(e) => setBlankCount(Math.max(1, Math.min(40, Number(e.target.value) || 10)))} />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() =>
                  void exportMultiPages(
                    blankPageRefs.current.slice(0, blankPages.length),
                    `blank-receipt-book-${blankPrefix || blankPreset.code}.pdf`
                  )
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--amber)] text-[#2a1d00] text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <i className="bi bi-file-earmark-pdf-fill mr-1" aria-hidden="true"></i>
                বই PDF ({toBnNum(blankPages.length)} পৃষ্ঠা)
              </button>
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <label className="form-label text-xs" htmlFor="blRem">রশিদে ছাপানো স্থায়ী নোট</label>
              <input id="blRem" className="form-control text-xs" value={blankRemark} onChange={(e) => setBlankRemark(e.target.value)} />
            </div>
          </section>

          <div className="space-y-5">
            {blankPages.map((serialPair, pIdx) => (
              <div key={pIdx} className="overflow-x-auto bg-white border border-[var(--line)] rounded-xl p-4 shadow-sm">
                <div
                  ref={(el) => {
                    blankPageRefs.current[pIdx] = el;
                  }}
                  className="bg-white space-y-5"
                  style={{ minWidth: '640px', pageBreakAfter: pIdx < blankPages.length - 1 ? 'always' : 'auto' }}
                >
                  {serialPair.map((serial, sIdx) => (
                    <div key={serial} className="space-y-4">
                      {sIdx === 1 && (
                        <div style={{ borderTop: '1.5px dashed #64748b', textAlign: 'center', fontSize: '9px', color: '#64748b', lineHeight: 0 }}>
                          <span style={{ background: '#fff', padding: '0 8px' }}>✂ কাটার দাগ</span>
                        </div>
                      )}
                      <ReceiptSlipCanvas
                        settings={settings}
                        design={design}
                        forceTemplate={design.defaultTemplate === 'thermal' ? 'classic' : design.defaultTemplate}
                        receiptTitleBn={blankPreset.titleBn}
                        receiptTitleEn={blankPreset.titleEn}
                        receiptNo={serial}
                        issuedDate=""
                        payerName=""
                        payerRef=""
                        mobile=""
                        courseName=""
                        batchTitle=""
                        method=""
                        trxRef=""
                        items={[
                          {
                            id: `bl-${serial}`,
                            title: blankPreset.titleBn.replace(/\s*রশিদ$/, ''),
                            qty: 1,
                            unitPrice: 0,
                            lineTotal: 0,
                          },
                        ]}
                        discount={0}
                        paidAmount={0}
                        remarks={blankRemark}
                        compact
                        blankMode
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================== TAB 4: SAVED RECEIPTS LEDGER =================== */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
              <p className="text-xs font-semibold text-[var(--muted)]">মোট রশিদ</p>
              <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
                {toBnNum(ledgerStats.totalCount)}
              </p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
              <p className="text-xs font-semibold text-[var(--muted)]">মোট আদায়</p>
              <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
                ৳ {ledgerStats.collected.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
              <p className="text-xs font-semibold text-[var(--muted)]">মোট বকেয়া</p>
              <p className="text-2xl font-extrabold text-[var(--bad)] tabular-nums mt-1">
                ৳ {ledgerStats.due.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
              <p className="text-xs font-semibold text-[var(--muted)]">বাতিলকৃত রশিদ</p>
              <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
                {toBnNum(ledgerStats.voided)}
              </p>
            </div>
          </div>

          <section className="card-box space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="form-control text-xs min-h-[38px] w-60"
                  placeholder="রশিদ নং, নাম, রোল বা খাত খুঁজুন..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                />
                <select
                  className="form-select text-xs min-h-[38px]"
                  value={ledgerStatus}
                  onChange={(e) => setLedgerStatus(e.target.value)}
                >
                  <option value="সব">সকল অবস্থা</option>
                  <option value="পরিশোধিত">পরিশোধিত</option>
                  <option value="আংশিক">আংশিক</option>
                  <option value="বকেয়া">বকেয়া</option>
                  <option value="বাতিল">বাতিল</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadUtf8Csv(
                    'fenchuganjttc-receipts-ledger.csv',
                    ['রশিদ নং', 'তারিখ', 'নাম', 'রোল', 'মোবাইল', 'বিবরণ', 'মোট', 'পরিশোধিত', 'বকেয়া', 'মাধ্যম', 'অবস্থা'],
                    filteredLedger.map((r) => [
                      r.receiptNo,
                      r.issuedDate,
                      r.payerNameBn,
                      r.payerRef || '',
                      r.mobile || '',
                      r.items.map((i) => i.title).join('; '),
                      r.netPayable,
                      r.paidAmount,
                      r.dueAmount,
                      r.method,
                      r.status,
                    ])
                  )
                }
                className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer"
              >
                <i className="bi bi-filetype-csv mr-1" aria-hidden="true"></i>CSV ডাউনলোড
              </button>
            </div>

            {loadingLedger ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">লোড হচ্ছে...</p>
            ) : filteredLedger.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-8 text-center border border-dashed border-[var(--line)] rounded-xl">
                কোনো সংরক্ষিত রশিদ পাওয়া যায়নি।
              </p>
            ) : (
              <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-3">রশিদ ও তারিখ</th>
                    <th className="py-2 px-3">প্রদানকারী</th>
                    <th className="py-2 px-3">খাত / বিবরণ</th>
                    <th className="py-2 px-3 text-right">পরিশোধিত / বকেয়া</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredLedger.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-bold tabular-nums">
                        <div className="text-[var(--green-900)]">{r.receiptNo}</div>
                        <div className="text-[11px] text-[var(--muted)]">{r.issuedDate}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold">{r.payerNameBn}</div>
                        <div className="text-[11px] text-[var(--muted)] tabular-nums">
                          {r.payerRef || '—'} · {r.mobile || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px] truncate">
                        {r.items.map((i) => i.title).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        <div className="font-extrabold text-[var(--ok)]">
                          ৳ {Number(r.paidAmount).toLocaleString('en-IN')}
                        </div>
                        {r.dueAmount > 0 && (
                          <div className="text-[11px] font-bold text-[var(--bad)]">
                            বকেয়া: ৳ {Number(r.dueAmount).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold">{r.status}</td>
                      <td className="py-2.5 pl-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setActiveModalReceipt(r)}
                          className="px-2.5 py-1 rounded bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                        >
                          দেখুন / PDF
                        </button>
                        {r.status !== 'বাতিল' && (
                          <button
                            type="button"
                            onClick={() => void handleVoidReceipt(r)}
                            className="px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 font-bold cursor-pointer"
                          >
                            বাতিল
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteReceipt(r)}
                          className="px-2 py-1 rounded border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] font-bold cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {/* =================== TAB 5: TEMPLATE & LOGO DESIGN =================== */}
      {tab === 'design' && (
        <AdminReceiptDesignTab
          token={token}
          settings={settings}
          design={design}
          onChangeDesign={setDesign}
          onSettingsUpdated={onSettingsUpdated}
        />
      )}

      {activeModalReceipt && (
        <MoneyReceiptModal
          customReceipt={activeModalReceipt}
          settings={settings}
          onClose={() => setActiveModalReceipt(null)}
        />
      )}
    </div>
  );
}
