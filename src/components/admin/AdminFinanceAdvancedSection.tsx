import { useCallback, useEffect, useMemo, useState } from 'react';
import { sanitizePhoneInput } from '../../utils/bengaliText';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Swal from 'sweetalert2';
import {
  buildReceiptsCsv,
  computeReceiptTotals,
  numberToBengaliWords,
  numberToEnglishWords,
} from '../../data/moneyReceipt';
import { MoneyReceiptModal } from '../MoneyReceiptModal';
import { AdminMfsGatewayTab } from './AdminMfsGatewayTab';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type {
  ApplicationRecord,
  ExpenseRecord,
  MoneyReceiptLineItem,
  MoneyReceiptRecord,
  PaymentRecord,
  ScholarshipWaiverRecord,
  SiteSettings,
} from '../../types';

interface AdminFinanceAdvancedSectionProps {
  token: string;
  payments: PaymentRecord[];
  applications: ApplicationRecord[];
  settings: SiteSettings;
  onRefreshDashboard: () => void;
}

type FinanceTab =
  | 'statement'
  | 'generator'
  | 'receipts'
  | 'expenses'
  | 'scholarships'
  | 'refunds'
  | 'dues'
  | 'mfs_gateway';

const FEE_PRESETS = [
  { title: 'ভর্তি আবেদন ফি', unitPrice: 500 },
  { title: 'প্রশিক্ষণ কোর্স ফি', unitPrice: 1500 },
  { title: 'পরীক্ষা ও মূল্যায়ন ফি', unitPrice: 300 },
  { title: 'সনদপত্র / ট্রান্সক্রিপ্ট ফি', unitPrice: 200 },
  { title: 'আইডি কার্ড ও ল্যানিয়ার্ড', unitPrice: 100 },
  { title: 'ওয়ার্কশপ উপকরণ ফি', unitPrice: 400 },
];

const EXPENSE_CATEGORIES: ExpenseRecord['category'][] = [
  'বিদ্যুৎ/পানি বিল',
  'অফিস সরবরাহ',
  'প্রশিক্ষণ উপকরণ',
  'রক্ষণাবেক্ষণ',
  'সম্মানী/ভাতা',
  'আপ্যায়ন',
  'অন্যান্য',
];

const PAYMENT_METHODS = [
  'Office Counter',
  'bKash',
  'Nagad',
  'Rocket',
  'Bank Transfer',
  'Cheque',
];

export function AdminFinanceAdvancedSection({
  token,
  payments,
  applications,
  settings,
  onRefreshDashboard,
}: AdminFinanceAdvancedSectionProps) {
  const [tab, setTab] = useState<FinanceTab>('generator');
  const [scholarships, setScholarships] = useState<ScholarshipWaiverRecord[]>([]);
  const [customReceipts, setCustomReceipts] = useState<MoneyReceiptRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const [selectedPaymentReceipt, setSelectedPaymentReceipt] = useState<PaymentRecord | null>(null);
  const [selectedCustomReceipt, setSelectedCustomReceipt] = useState<MoneyReceiptRecord | null>(null);
  const [monthFilter, setMonthFilter] = useState(() => new Date().toISOString().slice(0, 7));

  // Receipt Register filters
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptStatusFilter, setReceiptStatusFilter] = useState('সব');

  // Custom Money Receipt Generator state
  const [genLookupRef, setGenLookupRef] = useState('');
  const [genPayerName, setGenPayerName] = useState('');
  const [genPayerRef, setGenPayerRef] = useState('');
  const [genMobile, setGenMobile] = useState('');
  const [genCourse, setGenCourse] = useState('');
  const [genBatch, setGenBatch] = useState('');
  const [genMethod, setGenMethod] = useState('Office Counter');
  const [genTrxRef, setGenTrxRef] = useState('');
  const [genDate, setGenDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [genItems, setGenItems] = useState<MoneyReceiptLineItem[]>([
    { id: 'row-1', title: 'ভর্তি আবেদন ফি', qty: 1, unitPrice: 500, lineTotal: 500 },
  ]);
  const [genDiscount, setGenDiscount] = useState(0);
  const [genPaidMode, setGenPaidMode] = useState<'full' | 'custom'>('full');
  const [genPaidCustom, setGenPaidCustom] = useState(500);
  const [genRemarks, setGenRemarks] = useState('');
  const [genSendMail, setGenSendMail] = useState(true);
  const [savingReceipt, setSavingReceipt] = useState(false);

  // Expense form state
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('প্রশিক্ষণ উপকরণ');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expMethod, setExpMethod] = useState('Office Counter');
  const [expVoucher, setExpVoucher] = useState('');
  const [expNote, setExpNote] = useState('');
  const [expCatFilter, setExpCatFilter] = useState('সব');
  const [savingExpense, setSavingExpense] = useState(false);

  // Scholarship form
  const [schRef, setSchRef] = useState('');
  const [schType, setSchType] = useState<ScholarshipWaiverRecord['type']>('ফি মওকুফ (Waiver)');
  const [schMode, setSchMode] = useState<'fixed' | 'percent'>('fixed');
  const [schValue, setSchValue] = useState(200);
  const [schReason, setSchReason] = useState('');
  const [bulkDeletingExp, setBulkDeletingExp] = useState(false);
  const [bulkDeletingSch, setBulkDeletingSch] = useState(false);

  const loadAllFinance = useCallback(async () => {
    const [rSch, rRec, rExp] = await Promise.all([
      fetch('/api/admin/scholarships', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
      fetch('/api/admin/money-receipts', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
      fetch('/api/admin/expenses', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.ok ? r.json() : {}
      ),
    ]);
    setScholarships((rSch as { scholarships?: ScholarshipWaiverRecord[] }).scholarships || []);
    setCustomReceipts((rRec as { receipts?: MoneyReceiptRecord[] }).receipts || []);
    setExpenses((rExp as { expenses?: ExpenseRecord[] }).expenses || []);
  }, [token]);

  useEffect(() => {
    void loadAllFinance();
  }, [loadAllFinance]);

  const paidPayments = useMemo(
    () => payments.filter((p) => p.status === 'পরিশোধিত'),
    [payments]
  );

  const activeCustomReceipts = useMemo(
    () => customReceipts.filter((r) => r.status !== 'বাতিল'),
    [customReceipts]
  );

  const dueReceipts = useMemo(
    () => activeCustomReceipts.filter((r) => r.dueAmount > 0),
    [activeCustomReceipts]
  );

  const todayISO = new Date().toISOString().slice(0, 10);

  const dailyIncome = useMemo(() => {
    const fromPay = paidPayments
      .filter((p) => (p.paidAt || '').slice(0, 10) === todayISO)
      .reduce(
        (s, p) =>
          s +
          (Number(p.amount) || 0) -
          (p.refundStatus === 'refunded' ? Number(p.refundAmount) || 0 : 0),
        0
      );
    const fromCustom = activeCustomReceipts
      .filter((r) => r.issuedDate === todayISO)
      .reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
    return fromPay + fromCustom;
  }, [paidPayments, activeCustomReceipts, todayISO]);

  const monthlyIncome = useMemo(() => {
    const fromPay = paidPayments
      .filter((p) => (p.paidAt || '').slice(0, 7) === monthFilter)
      .reduce(
        (s, p) =>
          s +
          (Number(p.amount) || 0) -
          (p.refundStatus === 'refunded' ? Number(p.refundAmount) || 0 : 0),
        0
      );
    const fromCustom = activeCustomReceipts
      .filter((r) => r.issuedDate.slice(0, 7) === monthFilter)
      .reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
    return fromPay + fromCustom;
  }, [paidPayments, activeCustomReceipts, monthFilter]);

  const monthlyExpense = useMemo(
    () =>
      expenses
        .filter((e) => e.date.slice(0, 7) === monthFilter)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [expenses, monthFilter]
  );

  const totalRefunded = useMemo(
    () =>
      payments
        .filter((p) => p.refundStatus === 'refunded')
        .reduce((s, p) => s + (Number(p.refundAmount) || 0), 0),
    [payments]
  );

  const totalWaivers = useMemo(
    () =>
      scholarships
        .filter((s) => s.status === 'অনুমোদিত')
        .reduce((s, x) => s + (Number(x.calculatedAmount) || 0), 0),
    [scholarships]
  );

  const totalDues = useMemo(
    () => dueReceipts.reduce((s, r) => s + (Number(r.dueAmount) || 0), 0),
    [dueReceipts]
  );

  const netMonthlyBalance = monthlyIncome - monthlyExpense;

  const chartData = useMemo(
    () => [
      { label: 'মাসিক আয়', amount: monthlyIncome },
      { label: 'মাসিক ব্যয়', amount: monthlyExpense },
      { label: 'বকেয়া', amount: totalDues },
      { label: 'বৃত্তি/ছাড়', amount: totalWaivers },
      { label: 'রিফান্ড', amount: totalRefunded },
    ],
    [monthlyIncome, monthlyExpense, totalDues, totalWaivers, totalRefunded]
  );

  const byMethod = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of paidPayments) {
      const k = p.providerName || p.method;
      map.set(k, (map.get(k) || 0) + (Number(p.amount) || 0));
    }
    for (const r of activeCustomReceipts) {
      map.set(r.method, (map.get(r.method) || 0) + (Number(r.paidAmount) || 0));
    }
    return Array.from(map.entries());
  }, [paidPayments, activeCustomReceipts]);

  // Live generator totals
  const genTotals = useMemo(
    () =>
      computeReceiptTotals(
        genItems,
        genDiscount,
        genPaidMode === 'full' ? undefined : genPaidCustom
      ),
    [genItems, genDiscount, genPaidMode, genPaidCustom]
  );

  function handleAutoFillFromRoll() {
    const q = genLookupRef.trim().toUpperCase();
    if (!q) return;
    const match = applications.find(
      (a) => a.ref.toUpperCase() === q || a.mobile === genLookupRef.trim()
    );
    if (!match) {
      void Swal.fire({
        icon: 'info',
        title: 'আবেদনকারী পাওয়া যায়নি',
        text: 'সঠিক রোল নম্বর বা মোবাইল নম্বর লিখে চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setGenPayerName(match.nameBn);
    setGenPayerRef(match.ref);
    setGenMobile(match.mobile || '');
    setGenCourse(match.courseName || '');
    setGenBatch(match.batch || '');
  }

  function updateItem(idx: number, patch: Partial<MoneyReceiptLineItem>) {
    setGenItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const qty = Math.max(1, Number(patch.qty ?? it.qty) || 1);
        const unitPrice = Math.max(0, Number(patch.unitPrice ?? it.unitPrice) || 0);
        return {
          ...it,
          ...patch,
          qty,
          unitPrice,
          lineTotal: Math.round(qty * unitPrice * 100) / 100,
        };
      })
    );
  }

  function addPresetItem(title: string, unitPrice: number) {
    setGenItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        qty: 1,
        unitPrice,
        lineTotal: unitPrice,
      },
    ]);
  }

  async function handleGenerateReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!genPayerName.trim()) {
      void Swal.fire({ icon: 'warning', title: 'প্রদানকারীর নাম দিন', confirmButtonColor: '#0c3b2e' });
      return;
    }
    const validItems = genItems.filter((it) => it.title.trim() && it.unitPrice > 0);
    if (validItems.length === 0) {
      void Swal.fire({
        icon: 'warning',
        title: 'কমপক্ষে একটি ফি খাত যোগ করুন',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSavingReceipt(true);
    try {
      const res = await fetch('/api/admin/money-receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          payerNameBn: genPayerName,
          payerRef: genPayerRef,
          mobile: genMobile,
          courseName: genCourse,
          batchTitle: genBatch,
          method: genMethod,
          trxRef: genTrxRef,
          issuedDate: genDate,
          items: validItems,
          discount: genDiscount,
          paidAmount: genPaidMode === 'full' ? undefined : genPaidCustom,
          remarks: genRemarks,
          sendInternalMail: genSendMail,
        }),
      });
      const json = (await res.json()) as {
        status?: string;
        receipt?: MoneyReceiptRecord;
        receipts?: MoneyReceiptRecord[];
        message?: string;
      };
      if (res.ok && json.receipt) {
        if (json.receipts) setCustomReceipts(json.receipts);
        setSelectedCustomReceipt(json.receipt);
        setGenTrxRef('');
        setGenRemarks('');
        void Swal.fire({
          icon: 'success',
          title: 'মানি রিসিট তৈরি হয়েছে',
          text: `রিসিট নং: ${json.receipt.receiptNo}`,
          timer: 1400,
          showConfirmButton: false,
        });
      } else {
        void Swal.fire({
          icon: 'error',
          title: 'ব্যর্থ হয়েছে',
          text: json.message || 'রিসিট তৈরি করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingReceipt(false);
    }
  }

  async function handleVoidReceipt(r: MoneyReceiptRecord) {
    const { value: reason } = await Swal.fire({
      title: `রিসিট বাতিল করবেন? (${r.receiptNo})`,
      input: 'text',
      inputPlaceholder: 'বাতিলের কারণ লিখুন...',
      showCancelButton: true,
      confirmButtonColor: '#b91c1c',
      confirmButtonText: 'বাতিল করুন',
      cancelButtonText: 'ফিরে যান',
    });
    if (reason === undefined) return;
    const res = await fetch(`/api/admin/money-receipts/${encodeURIComponent(r.id)}/void`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason }),
    });
    const json = (await res.json()) as { receipts?: MoneyReceiptRecord[] };
    if (res.ok && json.receipts) {
      setCustomReceipts(json.receipts);
      void Swal.fire({ icon: 'success', title: 'রিসিট বাতিল হয়েছে', timer: 1200, showConfirmButton: false });
    }
  }

  async function handleSendDueReminder(r: MoneyReceiptRecord) {
    const res = await fetch(`/api/admin/money-receipts/${encodeURIComponent(r.id)}/remind`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { status?: string; message?: string };
    void Swal.fire({
      icon: res.ok ? 'success' : 'error',
      title: res.ok ? 'স্মারক পাঠানো হয়েছে' : 'পাঠানো যায়নি',
      text: json.message,
      confirmButtonColor: '#0c3b2e',
    });
  }

  function handleExportReceiptsCsv() {
    const csv = buildReceiptsCsv(filteredCustomReceipts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `money_receipts_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) {
      void Swal.fire({ icon: 'warning', title: 'খরচের বিবরণ ও পরিমাণ দিন', confirmButtonColor: '#0c3b2e' });
      return;
    }
    setSavingExpense(true);
    try {
      const res = await fetch('/api/admin/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          date: expDate,
          category: expCategory,
          title: expTitle,
          amount: expAmount,
          method: expMethod,
          voucherNo: expVoucher,
          note: expNote,
        }),
      });
      const json = (await res.json()) as { expenses?: ExpenseRecord[]; message?: string };
      if (res.ok && json.expenses) {
        setExpenses(json.expenses);
        setExpTitle('');
        setExpAmount(0);
        setExpVoucher('');
        setExpNote('');
        void Swal.fire({ icon: 'success', title: 'ব্যয় নিবন্ধিত হয়েছে', timer: 1200, showConfirmButton: false });
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
      }
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ব্যয়ের এন্ট্রি মুছবেন?',
      showCancelButton: true,
      confirmButtonColor: '#b91c1c',
      confirmButtonText: 'মুছুন',
      cancelButtonText: 'বাতিল',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { expenses?: ExpenseRecord[] };
    if (res.ok && json.expenses) setExpenses(json.expenses);
  }

  async function handleBulkDeleteExpenses() {
    if (expenseSelection.selectedCount === 0) return;
    setBulkDeletingExp(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: expenseSelection.selectedIds,
        labelBn: 'ব্যয় রেকর্ড',
        getUrl: (id) => `/api/admin/expenses/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        expenseSelection.clear();
        await loadAllFinance();
      }
    } finally {
      setBulkDeletingExp(false);
    }
  }

  async function handleGrantScholarship(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/scholarships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        applicantRef: schRef,
        type: schType,
        discountMode: schMode,
        value: schValue,
        reason: schReason,
        status: 'অনুমোদিত',
      }),
    });
    const json = (await res.json()) as {
      status: string;
      scholarships?: ScholarshipWaiverRecord[];
      message?: string;
    };
    if (res.ok && json.scholarships) {
      setScholarships(json.scholarships);
      setSchRef('');
      setSchReason('');
      void Swal.fire({
        icon: 'success',
        title: 'বৃত্তি / ছাড় অনুমোদিত হয়েছে',
        timer: 1300,
        showConfirmButton: false,
      });
    } else {
      void Swal.fire({
        icon: 'error',
        title: 'ব্যর্থ',
        text: json.message || 'তথ্য সংরক্ষণ করা যায়নি।',
      });
    }
  }

  async function handleDeleteScholarship(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'বৃত্তি / ছাড়ের রেকর্ড মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonColor: '#b91c1c',
      confirmButtonText: 'মুছুন',
      cancelButtonText: 'বাতিল',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/scholarships/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { scholarships?: ScholarshipWaiverRecord[] };
    if (res.ok && json.scholarships) setScholarships(json.scholarships);
  }

  async function handleBulkDeleteScholarships() {
    if (scholarshipSelection.selectedCount === 0) return;
    setBulkDeletingSch(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: scholarshipSelection.selectedIds,
        labelBn: 'বৃত্তি / ছাড়',
        getUrl: (id) => `/api/admin/scholarships/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        scholarshipSelection.clear();
        await loadAllFinance();
      }
    } finally {
      setBulkDeletingSch(false);
    }
  }

  async function handleRefund(p: PaymentRecord) {
    const { value: reason } = await Swal.fire({
      title: `রিফান্ড নিশ্চিত করুন (${p.trxId})`,
      input: 'text',
      inputLabel: `সর্বোচ্চ রিফান্ডযোগ্য পরিমাণ: ৳${p.amount}`,
      inputPlaceholder: 'রিফান্ডের কারণ লিখুন...',
      showCancelButton: true,
      confirmButtonColor: '#b91c1c',
      confirmButtonText: 'রিফান্ড সম্পন্ন করুন',
      cancelButtonText: 'বাতিল',
    });
    if (reason === undefined) return;
    const res = await fetch(`/api/admin/payments/${encodeURIComponent(p.trxId)}/refund`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        refundAmount: p.amount,
        refundReason: reason || 'অ্যাডমিন অনুমোদিত রিফান্ড',
      }),
    });
    if (res.ok) {
      void Swal.fire({
        icon: 'success',
        title: 'রিফান্ড সম্পন্ন হয়েছে',
        timer: 1200,
        showConfirmButton: false,
      });
      onRefreshDashboard();
    }
  }

  const filteredCustomReceipts = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return customReceipts.filter((r) => {
      if (receiptStatusFilter !== 'সব' && r.status !== receiptStatusFilter) return false;
      if (!q) return true;
      return (
        r.receiptNo.toLowerCase().includes(q) ||
        r.payerNameBn.toLowerCase().includes(q) ||
        r.payerRef.toLowerCase().includes(q) ||
        r.mobile.includes(q) ||
        r.courseName.toLowerCase().includes(q)
      );
    });
  }, [customReceipts, receiptSearch, receiptStatusFilter]);

  const filteredExpenses = useMemo(
    () =>
      expCatFilter === 'সব' ? expenses : expenses.filter((e) => e.category === expCatFilter),
    [expenses, expCatFilter]
  );

  const visibleExpenseIds = useMemo(() => filteredExpenses.map((e) => e.id), [filteredExpenses]);
  const expenseSelection = useBulkSelection(visibleExpenseIds);

  const visibleScholarshipIds = useMemo(() => scholarships.map((s) => s.id), [scholarships]);
  const scholarshipSelection = useBulkSelection(visibleScholarshipIds);

  const tabs: Array<{ id: FinanceTab; label: string; icon: string }> = [
    { id: 'generator', label: 'মানি রিসিট জেনারেটর', icon: 'bi-receipt-cutoff' },
    { id: 'receipts', label: `রিসিট রেজিস্টার (${customReceipts.length + paidPayments.length})`, icon: 'bi-journal-text' },
    { id: 'statement', label: 'আয়-ব্যয় বিবরণী', icon: 'bi-graph-up-arrow' },
    { id: 'expenses', label: `ব্যয় (${expenses.length})`, icon: 'bi-wallet2' },
    { id: 'dues', label: `বকেয়া (${dueReceipts.length})`, icon: 'bi-exclamation-triangle' },
    { id: 'mfs_gateway', label: 'bKash/Nagad/Rocket অটো-যাচাই', icon: 'bi-phone-fill' },
    { id: 'scholarships', label: `বৃত্তি ও ছাড় (${scholarships.length})`, icon: 'bi-award' },
    { id: 'refunds', label: 'রিফান্ড', icon: 'bi-arrow-counterclockwise' },
  ];

  return (
    <div className="space-y-4">
      {/* Sub Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1.5 rounded-xl">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-[var(--green-900)] text-white shadow-sm'
                : 'bg-transparent text-[var(--ink)] hover:bg-white/60'
            }`}
          >
            <i className={`bi ${t.icon} mr-1.5`} aria-hidden="true"></i>
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: FULL CUSTOM MONEY RECEIPT GENERATOR */}
      {tab === 'generator' && (
        <div className="grid xl:grid-cols-12 gap-4 items-start">
          <form onSubmit={(e) => void handleGenerateReceipt(e)} className="xl:col-span-8 card-box space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                  নতুন মানি রিসিট জেনারেটর (QR + ৪টি প্রিন্ট টেমপ্লেট)
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  একাধিক ফি খাত, ছাড়, আংশিক পরিশোধ, বাংলা/ইংরেজি কথায় টাকা ও তাৎক্ষণিক PDF তৈরি করুন।
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  className="form-control min-h-[34px] py-1 text-xs w-40 tabular-nums"
                  placeholder="রোল/মোবাইল দিয়ে খুঁজুন"
                  value={genLookupRef}
                  onChange={(e) => setGenLookupRef(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleAutoFillFromRoll}
                  className="px-3 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#9fd4b6] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  অটো-ফিল
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="form-label" htmlFor="mrcName">
                  প্রদানকারীর নাম <span className="req">*</span>
                </label>
                <input
                  id="mrcName"
                  className="form-control"
                  required
                  placeholder="শিক্ষার্থীর বা ব্যক্তির নাম"
                  value={genPayerName}
                  onChange={(e) => setGenPayerName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcRef">রোল / আইডি</label>
                <input
                  id="mrcRef"
                  className="form-control tabular-nums"
                  placeholder="যেমন: DBP-101"
                  value={genPayerRef}
                  onChange={(e) => setGenPayerRef(e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcMob">মোবাইল নম্বর</label>
                <input
                  id="mrcMob"
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  className="form-control tabular-nums"
                  placeholder="01XXXXXXXXX"
                  value={genMobile}
                  onChange={(e) => setGenMobile(sanitizePhoneInput(e.target.value))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcCourse">কোর্স / ট্রেড</label>
                <input
                  id="mrcCourse"
                  className="form-control"
                  placeholder="কোর্সের নাম"
                  value={genCourse}
                  onChange={(e) => setGenCourse(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcBatch">ব্যাচ / সেশন</label>
                <input
                  id="mrcBatch"
                  className="form-control"
                  placeholder="যেমন: ব্যাচ-০১"
                  value={genBatch}
                  onChange={(e) => setGenBatch(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcDate">তারিখ</label>
                <input
                  id="mrcDate"
                  type="date"
                  className="form-control tabular-nums"
                  value={genDate}
                  onChange={(e) => setGenDate(e.target.value)}
                />
              </div>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-[var(--muted)]">দ্রুত ফি খাত যোগ করুন:</p>
              <div className="flex flex-wrap gap-1.5">
                {FEE_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => addPresetItem(preset.title, preset.unitPrice)}
                    className="px-2.5 py-1 rounded-lg bg-[#f4fbf7] border border-[#c3e2d1] text-[11px] font-bold text-[var(--green-900)] cursor-pointer hover:bg-[var(--green-50)]"
                  >
                    + {preset.title} (৳{preset.unitPrice})
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Item Lines */}
            <div className="border border-[var(--line)] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#f4f7f5] text-[var(--green-900)]">
                  <tr>
                    <th className="py-2 px-3">ফি খাত / বিবরণ</th>
                    <th className="py-2 px-2 w-20">সংখ্যা</th>
                    <th className="py-2 px-2 w-28">দর (৳)</th>
                    <th className="py-2 px-3 w-24 text-right">মোট (৳)</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {genItems.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="py-1.5 px-2">
                        <input
                          className="form-control min-h-[34px] py-1 text-xs"
                          placeholder="খাতের বিবরণ"
                          value={it.title}
                          onChange={(e) => updateItem(idx, { title: e.target.value })}
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={1}
                          className="form-control min-h-[34px] py-1 text-xs tabular-nums"
                          value={it.qty}
                          onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          className="form-control min-h-[34px] py-1 text-xs tabular-nums"
                          value={it.unitPrice}
                          onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right font-extrabold tabular-nums">
                        ৳{it.lineTotal.toLocaleString('en-US')}
                      </td>
                      <td className="py-1.5 px-1 text-center">
                        {genItems.length > 1 && (
                          <button
                            type="button"
                            aria-label="খাত সরান"
                            onClick={() => setGenItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="w-7 h-7 rounded bg-red-50 text-red-700 border border-red-200 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="form-label" htmlFor="mrcMethod">পেমেন্ট মাধ্যম</label>
                <select
                  id="mrcMethod"
                  className="form-select"
                  value={genMethod}
                  onChange={(e) => setGenMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="mrcTrx">TrxID / রেফারেন্স</label>
                <input
                  id="mrcTrx"
                  className="form-control tabular-nums"
                  placeholder="ঐচ্ছিক"
                  value={genTrxRef}
                  onChange={(e) => setGenTrxRef(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcDisc">ছাড় / মওকুফ (৳)</label>
                <input
                  id="mrcDisc"
                  type="number"
                  min={0}
                  className="form-control tabular-nums"
                  value={genDiscount}
                  onChange={(e) => setGenDiscount(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="mrcPaidMode">পরিশোধের ধরন</label>
                <select
                  id="mrcPaidMode"
                  className="form-select"
                  value={genPaidMode}
                  onChange={(e) => {
                    const mode = e.target.value as 'full' | 'custom';
                    setGenPaidMode(mode);
                    if (mode === 'custom') setGenPaidCustom(genTotals.netPayable);
                  }}
                >
                  <option value="full">সম্পূর্ণ পরিশোধ</option>
                  <option value="custom">আংশিক / কাস্টম</option>
                </select>
              </div>
            </div>

            {genPaidMode === 'custom' && (
              <div className="max-w-xs">
                <label className="form-label" htmlFor="mrcPaidAmt">এখন পরিশোধিত টাকা (৳)</label>
                <input
                  id="mrcPaidAmt"
                  type="number"
                  min={0}
                  max={genTotals.netPayable}
                  className="form-control tabular-nums"
                  value={genPaidCustom}
                  onChange={(e) => setGenPaidCustom(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            )}

            <div>
              <label className="form-label" htmlFor="mrcNote">মন্তব্য / নোট (ঐচ্ছিক)</label>
              <input
                id="mrcNote"
                className="form-control"
                placeholder="যেমন: ১ম কিস্তি হিসেবে গৃহীত..."
                value={genRemarks}
                onChange={(e) => setGenRemarks(e.target.value)}
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                className="accent-[var(--green-900)]"
                checked={genSendMail}
                onChange={(e) => setGenSendMail(e.target.checked)}
              />
              শিক্ষার্থীর অভ্যন্তরীণ মেইল ও পুশ নোটিফিকেশনে রিসিট নোটিশ পাঠান
            </label>

            <button
              type="submit"
              disabled={savingReceipt}
              className="btn-submit-main py-3 text-xs disabled:opacity-60"
            >
              <i className="bi bi-receipt-cutoff mr-1.5" aria-hidden="true"></i>
              {savingReceipt ? 'রিসিট তৈরি হচ্ছে...' : 'মানি রিসিট তৈরি ও প্রিভিউ / PDF খুলুন'}
            </button>
          </form>

          {/* Live Calculation Summary Card */}
          <aside className="xl:col-span-4 card-box space-y-3 bg-[#f9fcfa] border-[#b6dfc7]">
            <h4 className="text-sm font-extrabold text-[var(--green-900)]">
              তাৎক্ষণিক হিসাব সারসংক্ষেপ
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">উপ-মোট (Subtotal)</span>
                <strong className="tabular-nums">৳{genTotals.subtotal.toLocaleString('en-US')}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">ছাড় / মওকুফ</span>
                <strong className="text-[#059669] tabular-nums">- ৳{genTotals.discount.toLocaleString('en-US')}</strong>
              </div>
              <div className="flex justify-between border-t border-[var(--line)] pt-2">
                <span className="font-bold">মোট প্রদেয়</span>
                <strong className="tabular-nums text-sm">৳{genTotals.netPayable.toLocaleString('en-US')}</strong>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-[var(--green-900)]">পরিশোধিত</span>
                <strong className="text-[var(--green-900)] tabular-nums text-base">
                  ৳{genTotals.paidAmount.toLocaleString('en-US')}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-amber-700">বকেয়া</span>
                <strong className="text-amber-700 tabular-nums">
                  ৳{genTotals.dueAmount.toLocaleString('en-US')}
                </strong>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white border border-[var(--line)] space-y-1 text-[11px]">
              <p className="font-bold text-[var(--green-900)]">কথায় (বাংলা):</p>
              <p>{numberToBengaliWords(genTotals.paidAmount)}</p>
              <p className="font-bold text-[var(--muted)] pt-1">In Words (English):</p>
              <p className="text-[var(--muted)]">{numberToEnglishWords(genTotals.paidAmount)}</p>
            </div>

            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              রিসিট তৈরি হলে আপনি <strong>অফিশিয়াল একক</strong>, <strong>দ্বৈত কপি (অফিস+শিক্ষার্থী)</strong>, <strong>থার্মাল POS</strong> ও <strong>মিনিমাল কালো-সাদা</strong> টেমপ্লেটে QR কোডসহ PDF বা প্রিন্ট করতে পারবেন।
            </p>
          </aside>
        </div>
      )}

      {/* TAB 2: RECEIPTS REGISTER */}
      {tab === 'receipts' && (
        <div className="space-y-4">
          <div className="card-box flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <input
                type="search"
                className="form-control min-h-[36px] py-1.5 text-xs max-w-xs"
                placeholder="রিসিট নং, নাম, রোল বা মোবাইল খুঁজুন..."
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
              />
              <select
                className="form-select w-auto min-h-[36px] py-1 text-xs"
                value={receiptStatusFilter}
                onChange={(e) => setReceiptStatusFilter(e.target.value)}
              >
                <option value="সব">সব অবস্থা</option>
                <option value="পরিশোধিত">পরিশোধিত</option>
                <option value="আংশিক">আংশিক</option>
                <option value="বকেয়া">বকেয়া</option>
                <option value="বাতিল">বাতিল</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportReceiptsCsv}
              className="px-3.5 py-2 rounded-lg bg-[var(--green-50)] border border-[#9fd4b6] text-[var(--green-900)] text-xs font-bold cursor-pointer"
            >
              <i className="bi bi-file-earmark-spreadsheet mr-1" aria-hidden="true"></i>
              CSV এক্সপোর্ট
            </button>
          </div>

          <div className="card-box overflow-x-auto space-y-2">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              কাস্টম মানি রিসিটসমূহ ({filteredCustomReceipts.length})
            </h3>
            {filteredCustomReceipts.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-5 text-center">
                এখনো কোনো কাস্টম মানি রিসিট তৈরি হয়নি। &ldquo;মানি রিসিট জেনারেটর&rdquo; ট্যাব থেকে তৈরি করুন।
              </p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-3">রিসিট নং ও তারিখ</th>
                    <th className="py-2 px-3">নাম ও রোল</th>
                    <th className="py-2 px-3">পরিশোধিত / মোট</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredCustomReceipts.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 tabular-nums">
                        <strong className="text-[var(--green-900)]">{r.receiptNo}</strong>
                        <span className="block text-[10.5px] text-[var(--muted)]">{r.issuedDate}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <strong>{r.payerNameBn}</strong>
                        <span className="block text-[10.5px] text-[var(--muted)]">{r.payerRef || '—'} · {r.courseName}</span>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums font-bold">
                        ৳{r.paidAmount.toLocaleString('en-US')} / ৳{r.netPayable.toLocaleString('en-US')}
                        {r.dueAmount > 0 && (
                          <span className="block text-[10.5px] text-amber-700">বকেয়া: ৳{r.dueAmount}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                            r.status === 'বাতিল'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : r.status === 'পরিশোধিত'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomReceipt(r)}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                        >
                          <i className="bi bi-receipt mr-1" aria-hidden="true"></i>PDF / প্রিন্ট
                        </button>
                        {r.status !== 'বাতিল' && (
                          <button
                            type="button"
                            onClick={() => void handleVoidReceipt(r)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                          >
                            বাতিল
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card-box overflow-x-auto space-y-2">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              অনলাইন ও যাচাইকৃত পেমেন্ট রিসিট ({paidPayments.length})
            </h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3">TrxID</th>
                  <th className="py-2 px-3">শিক্ষার্থী ও রোল</th>
                  <th className="py-2 px-3">কোর্স</th>
                  <th className="py-2 px-3">পরিমাণ</th>
                  <th className="py-2 pl-3 text-right">মানি রিসিট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {paidPayments.slice(0, 60).map((p) => (
                  <tr key={p.trxId}>
                    <td className="py-2.5 pr-3 font-bold tabular-nums">{p.trxId}</td>
                    <td className="py-2.5 px-3">{p.applicantNameBn} ({p.applicantRef})</td>
                    <td className="py-2.5 px-3">{p.courseName}</td>
                    <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)] tabular-nums">৳{p.amount}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentReceipt(p)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                      >
                        <i className="bi bi-receipt mr-1" aria-hidden="true"></i> রিসিট / PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ENHANCED STATEMENT */}
      {tab === 'statement' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">মাসিক আর্থিক বিবরণী ও তুলনা</h3>
            <input
              type="month"
              className="form-control w-44 py-1.5 text-xs"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="card-box p-4">
              <p className="text-[11px] text-[var(--muted)] font-semibold">আজকের নিট আয়</p>
              <p className="text-xl font-extrabold text-[var(--ok)] tabular-nums mt-1">৳{dailyIncome.toLocaleString('en-US')}</p>
            </div>
            <div className="card-box p-4">
              <p className="text-[11px] text-[var(--muted)] font-semibold">মাসিক মোট আয়</p>
              <p className="text-xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">৳{monthlyIncome.toLocaleString('en-US')}</p>
            </div>
            <div className="card-box p-4">
              <p className="text-[11px] text-[var(--muted)] font-semibold">মাসিক মোট ব্যয়</p>
              <p className="text-xl font-extrabold text-red-700 tabular-nums mt-1">৳{monthlyExpense.toLocaleString('en-US')}</p>
            </div>
            <div className="card-box p-4">
              <p className="text-[11px] text-[var(--muted)] font-semibold">মাসিক নিট ব্যালেন্স</p>
              <p className={`text-xl font-extrabold tabular-nums mt-1 ${netMonthlyBalance >= 0 ? 'text-[#059669]' : 'text-red-700'}`}>
                ৳{netMonthlyBalance.toLocaleString('en-US')}
              </p>
            </div>
            <div className="card-box p-4">
              <p className="text-[11px] text-[var(--muted)] font-semibold">মোট বকেয়া</p>
              <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-1">৳{totalDues.toLocaleString('en-US')}</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 card-box space-y-2">
              <h4 className="text-sm font-extrabold text-[var(--green-900)]">আর্থিক তুলনামূলক চার্ট</h4>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5ebe7" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => [`৳${Number(val).toLocaleString('en-US')}`, 'পরিমাণ']} />
                    <Bar dataKey="amount" fill="#0c3b2e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 card-box space-y-3">
              <h4 className="text-sm font-extrabold text-[var(--green-900)]">মাধ্যমভিত্তিক আয়</h4>
              <div className="space-y-2">
                {byMethod.map(([method, amt]) => (
                  <div
                    key={method}
                    className="border border-[var(--line)] bg-[var(--paper)] rounded-xl p-3 flex justify-between items-center text-xs"
                  >
                    <span className="font-bold">{method}</span>
                    <strong className="text-[var(--green-900)] tabular-nums">
                      ৳{amt.toLocaleString('en-US')}
                    </strong>
                  </div>
                ))}
                {byMethod.length === 0 && (
                  <p className="text-xs text-[var(--muted)] text-center py-4">কোনো আয়ের তথ্য নেই।</p>
                )}
              </div>
              <p className="text-[11px] text-[var(--muted)]">
                বৃত্তি ও ছাড়: ৳{totalWaivers.toLocaleString('en-US')} · রিফান্ড: ৳{totalRefunded.toLocaleString('en-US')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXPENSE TRACKER */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleAddExpense(e)} className="card-box grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <h3 className="sm:col-span-2 lg:col-span-6 text-sm font-extrabold text-[var(--green-900)]">
              নতুন প্রাতিষ্ঠানিক ব্যয় নিবন্ধন করুন
            </h3>
            <input type="date" className="form-control text-xs tabular-nums" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
            <select className="form-select text-xs" value={expCategory} onChange={(e) => setExpCategory(e.target.value as ExpenseRecord['category'])}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input className="form-control text-xs lg:col-span-2" required placeholder="খরচের বিবরণ (যেমন: কম্পিউটার ল্যাব কেবল)" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} />
            <input type="number" min={1} className="form-control text-xs tabular-nums" required placeholder="পরিমাণ (৳)" value={expAmount || ''} onChange={(e) => setExpAmount(Number(e.target.value))} />
            <select className="form-select text-xs" value={expMethod} onChange={(e) => setExpMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input className="form-control text-xs sm:col-span-1 lg:col-span-2" placeholder="ভাউচার নং (ঐচ্ছিক)" value={expVoucher} onChange={(e) => setExpVoucher(e.target.value)} />
            <input className="form-control text-xs sm:col-span-1 lg:col-span-2" placeholder="নোট (ঐচ্ছিক)" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
            <button type="submit" disabled={savingExpense} className="btn-submit-main sm:col-span-2 lg:col-span-2 py-2 text-xs">
              + ব্যয় সংরক্ষণ করুন
            </button>
          </form>

          <div className="card-box overflow-x-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">
                ব্যয়ের খতিয়ান ({filteredExpenses.length})
              </h3>
              <select
                className="form-select w-auto min-h-[34px] py-1 text-xs"
                value={expCatFilter}
                onChange={(e) => setExpCatFilter(e.target.value)}
              >
                <option value="সব">সব খাত</option>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <BulkSelectBar
              totalCount={filteredExpenses.length}
              selectedCount={expenseSelection.selectedCount}
              allSelected={expenseSelection.allSelected}
              onToggleAll={expenseSelection.toggleAll}
              onClear={expenseSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteExpenses()}
              deleting={bulkDeletingExp}
              labelBn="ব্যয় রেকর্ড"
              compact
            />
            {filteredExpenses.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">কোনো ব্যয়ের রেকর্ড নেই।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব ব্যয় রেকর্ড নির্বাচন"
                        checked={expenseSelection.allSelected}
                        onChange={expenseSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                    <th className="py-2 pr-3">ভাউচার ও তারিখ</th>
                    <th className="py-2 px-3">খাত</th>
                    <th className="py-2 px-3">বিবরণ</th>
                    <th className="py-2 px-3">পরিমাণ</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {filteredExpenses.map((ex) => (
                    <tr key={ex.id} className={expenseSelection.selectedSet.has(ex.id) ? 'bg-[#fff5f4]' : ''}>
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`${ex.title} নির্বাচন`}
                          checked={expenseSelection.selectedSet.has(ex.id)}
                          onChange={() => expenseSelection.toggleOne(ex.id)}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        <strong>{ex.voucherNo}</strong>
                        <span className="block text-[10.5px] text-[var(--muted)]">{ex.date}</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{ex.category}</td>
                      <td className="py-2.5 px-3">{ex.title}</td>
                      <td className="py-2.5 px-3 font-extrabold text-red-700 tabular-nums">৳{ex.amount.toLocaleString('en-US')}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteExpense(ex.id)}
                          className="px-2.5 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: DUE FOLLOW-UP */}
      {tab === 'dues' && (
        <div className="card-box overflow-x-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">
              বকেয়া ফি ফলো-আপ ও স্মারক ({dueReceipts.length}টি)
            </h3>
            <span className="text-xs font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg tabular-nums">
              মোট বকেয়া: ৳{totalDues.toLocaleString('en-US')}
            </span>
          </div>
          {dueReceipts.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">বর্তমানে কোনো রিসিটে বকেয়া নেই।</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3">রিসিট নং</th>
                  <th className="py-2 px-3">শিক্ষার্থী ও মোবাইল</th>
                  <th className="py-2 px-3">পরিশোধিত / বকেয়া</th>
                  <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1ec]">
                {dueReceipts.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 tabular-nums font-bold">{r.receiptNo}</td>
                    <td className="py-2.5 px-3">
                      <strong>{r.payerNameBn}</strong>
                      <span className="block text-[10.5px] text-[var(--muted)] tabular-nums">{r.mobile || 'মোবাইল নেই'}</span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      ৳{r.paidAmount} / <strong className="text-amber-700">বকেয়া ৳{r.dueAmount}</strong>
                    </td>
                    <td className="py-2.5 pl-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedCustomReceipt(r)}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white font-bold cursor-pointer"
                      >
                        রিসিট দেখুন
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSendDueReminder(r)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                      >
                        <i className="bi bi-bell-fill mr-1" aria-hidden="true"></i>স্মারক পাঠান
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 6: SCHOLARSHIPS */}
      {tab === 'scholarships' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleGrantScholarship(e)} className="card-box grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <h3 className="sm:col-span-2 lg:col-span-5 text-sm font-extrabold text-[var(--green-900)]">
              নতুন বৃত্তি / ফি মওকুফ / বিশেষ ছাড় অনুমোদন করুন
            </h3>
            <input className="form-control" required placeholder="রোল নং (যেমন: DBP-101)" value={schRef} onChange={(e) => setSchRef(e.target.value)} />
            <select className="form-select" value={schType} onChange={(e) => setSchType(e.target.value as ScholarshipWaiverRecord['type'])}>
              <option value="ফি মওকুফ (Waiver)">ফি মওকুফ (Waiver)</option>
              <option value="বৃত্তি (Scholarship)">বৃত্তি (Scholarship)</option>
              <option value="বিশেষ ছাড় (Discount)">বিশেষ ছাড় (Discount)</option>
            </select>
            <select className="form-select" value={schMode} onChange={(e) => setSchMode(e.target.value as 'fixed' | 'percent')}>
              <option value="fixed">নির্দিষ্ট টাকা (৳)</option>
              <option value="percent">শতাংশ (%)</option>
            </select>
            <input className="form-control" type="number" min={1} required value={schValue} onChange={(e) => setSchValue(Number(e.target.value))} />
            <input className="form-control" placeholder="কারণ / মন্তব্য" value={schReason} onChange={(e) => setSchReason(e.target.value)} />
            <button type="submit" className="btn-submit-main sm:col-span-2 lg:col-span-5 py-2.5 text-xs">
              + অনুমোদন ও সংরক্ষণ করুন
            </button>
          </form>

          <div className="card-box space-y-3 overflow-x-auto">
            <BulkSelectBar
              totalCount={scholarships.length}
              selectedCount={scholarshipSelection.selectedCount}
              allSelected={scholarshipSelection.allSelected}
              onToggleAll={scholarshipSelection.toggleAll}
              onClear={scholarshipSelection.clear}
              onDeleteSelected={() => void handleBulkDeleteScholarships()}
              deleting={bulkDeletingSch}
              labelBn="বৃত্তি / ছাড়"
              compact
            />
            {scholarships.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">কোনো বৃত্তি বা ছাড় রেকর্ড নেই।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব বৃত্তি ও ছাড় নির্বাচন"
                        checked={scholarshipSelection.allSelected}
                        onChange={scholarshipSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                    <th className="py-2 pr-3">রোল ও নাম</th>
                    <th className="py-2 px-3">ধরন</th>
                    <th className="py-2 px-3">ছাড়ের পরিমাণ</th>
                    <th className="py-2 px-3">কারণ</th>
                    <th className="py-2 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {scholarships.map((s) => (
                    <tr key={s.id} className={scholarshipSelection.selectedSet.has(s.id) ? 'bg-[#fff5f4]' : ''}>
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`${s.applicantRef} নির্বাচন`}
                          checked={scholarshipSelection.selectedSet.has(s.id)}
                          onChange={() => scholarshipSelection.toggleOne(s.id)}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pr-3 font-bold">{s.applicantRef} — {s.studentNameBn}</td>
                      <td className="py-2.5 px-3">{s.type}</td>
                      <td className="py-2.5 px-3 font-extrabold text-[var(--ok)] tabular-nums">৳{s.calculatedAmount}</td>
                      <td className="py-2.5 px-3 text-[var(--muted)]">{s.reason}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button type="button" onClick={() => void handleDeleteScholarship(s.id)} className="px-2 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer">
                          মুছুন
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: REFUNDS */}
      {tab === 'refunds' && (
        <div className="card-box overflow-x-auto">
          <h3 className="text-sm font-extrabold text-[var(--green-900)] mb-3">পেমেন্ট রিফান্ড ব্যবস্থাপনা</h3>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                <th className="py-2 pr-3">TrxID ও রোল</th>
                <th className="py-2 px-3">শিক্ষার্থী</th>
                <th className="py-2 px-3">পরিমাণ</th>
                <th className="py-2 px-3">রিফান্ড অবস্থা</th>
                <th className="py-2 pl-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec]">
              {paidPayments.map((p) => (
                <tr key={p.trxId}>
                  <td className="py-2.5 pr-3 tabular-nums font-bold">
                    {p.trxId}
                    <br />
                    <span className="text-[var(--muted)]">{p.applicantRef}</span>
                  </td>
                  <td className="py-2.5 px-3">{p.applicantNameBn}</td>
                  <td className="py-2.5 px-3 font-extrabold tabular-nums">৳{p.amount}</td>
                  <td className="py-2.5 px-3">
                    {p.refundStatus === 'refunded' ? (
                      <span className="text-red-700 font-bold">রিফান্ডকৃত (৳{p.refundAmount})</span>
                    ) : (
                      <span className="text-[var(--ok)] font-bold">পরিশোধিত</span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {p.refundStatus !== 'refunded' && (
                      <button
                        type="button"
                        onClick={() => void handleRefund(p)}
                        className="px-2.5 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                      >
                        রিফান্ড দিন
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'mfs_gateway' && (
        <AdminMfsGatewayTab
          token={token}
          onRefreshDashboard={() => {
            onRefreshDashboard();
            void loadAllFinance();
          }}
        />
      )}

      {(selectedPaymentReceipt || selectedCustomReceipt) && (
        <MoneyReceiptModal
          payment={selectedPaymentReceipt || undefined}
          customReceipt={selectedCustomReceipt || undefined}
          settings={settings}
          onClose={() => {
            setSelectedPaymentReceipt(null);
            setSelectedCustomReceipt(null);
          }}
        />
      )}
    </div>
  );
}
