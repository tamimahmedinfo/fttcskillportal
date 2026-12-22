import { useMemo, useState } from 'react';
import { sanitizePhoneInput } from '../../utils/bengaliText';
import Swal from 'sweetalert2';
import { SimulatedSmsModal } from '../SimulatedSmsPreview';
import { PaymentReconciliationWidget } from './PaymentReconciliationWidget';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type {
  AdmissionBatch,
  ApplicationRecord,
  CourseItem,
  PaymentMethod,
  PaymentRecord,
  SmsAutomationConfig,
  SmsEventType,
  SmsNotificationRecord,
} from '../../types';

interface AdminSmsPaymentSectionProps {
  token: string;
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches?: AdmissionBatch[];
  smsLogs: SmsNotificationRecord[];
  payments: PaymentRecord[];
  smsConfig: SmsAutomationConfig;
  onRefresh: () => Promise<void>;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

const DEFAULT_CONFIG: SmsAutomationConfig = {
  enabled: true,
  senderId: 'FENCHUGANJ-TTC',
  autoOnApply: true,
  autoOnAdmissionSelected: true,
  autoOnMeritPublished: true,
  autoOnPaymentConfirmed: true,
  applyTemplate:
    'অভিনন্দন {name}! ফেঞ্চুগঞ্জ টিটিসি-তে {course} ({batch}) কোর্সে আপনার ভর্তি আবেদন গৃহীত হয়েছে। রোল নং: {ref}। পোর্টালে ফর্ম/স্ট্যাটাস দেখুন।',
  selectedTemplate:
    'সুখবর {name}! ফেঞ্চুগঞ্জ টিটিসি-তে {course} ({batch}) কোর্সে আপনি প্রাথমিকভাবে নির্বাচিত হয়েছেন। রোল: {ref}। প্রবেশপত্র পোর্টাল থেকে ডাউনলোড করুন।',
  meritTemplate:
    'অভিনন্দন {name}! {course} ভর্তি পরীক্ষার মেধাতালিকায় আপনি নির্বাচিত (মেধাক্রম #{meritRank}) হয়েছেন। রোল: {ref}। দ্রুত ভর্তি প্রক্রিয়া সম্পন্ন করুন।',
  paymentTemplate:
    'ফেঞ্চুগঞ্জ টিটিসি পেমেন্ট নিশ্চিত: {name} (রোল: {ref}), {course}-এর ফি ৳{amount} ({method}) সফলভাবে পরিশোধিত হয়েছে। TrxID: {trxId}।',
};

export function AdminSmsPaymentSection({
  token,
  applications,
  courses,
  batches = [],
  smsLogs,
  payments,
  smsConfig,
  onRefresh,
  onDownloadCsv,
}: AdminSmsPaymentSectionProps) {
  const [subTab, setSubTab] = useState<'logs' | 'payments' | 'compose' | 'automation'>('logs');

  // SMS Log filter state
  const [smsQuery, setSmsQuery] = useState('');
  const [smsEventFilter, setSmsEventFilter] = useState<string>('all');
  const [smsStatusFilter, setSmsStatusFilter] = useState<string>('all');
  const [inspectSms, setInspectSms] = useState<SmsNotificationRecord | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Payment Confirmation form state
  const [payRef, setPayRef] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Office Counter');
  const [payAmount, setPayAmount] = useState('500');
  const [payPayerMobile, setPayPayerMobile] = useState('');
  const [payPurpose, setPayPurpose] = useState('ভর্তি ও নিবন্ধন ফি');
  const [paySendSms, setPaySendSms] = useState(true);
  const [savingPay, setSavingPay] = useState(false);
  const [paySearch, setPaySearch] = useState('');

  // Compose / Bulk SMS Simulator state
  const [targetMode, setTargetMode] = useState<
    'single' | 'selected' | 'merit' | 'unpaid' | 'custom'
  >('selected');
  const [singleRef, setSingleRef] = useState('');
  const [customMobile, setCustomMobile] = useState('');
  const [customName, setCustomName] = useState('');
  const [composeEventType, setComposeEventType] = useState<SmsEventType>('admission_selected');
  const [composeMessage, setComposeMessage] = useState(
    smsConfig?.selectedTemplate || DEFAULT_CONFIG.selectedTemplate
  );
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [sendingSms, setSendingSms] = useState(false);

  // Automation settings form state
  const [cfg, setCfg] = useState<SmsAutomationConfig>({ ...DEFAULT_CONFIG, ...smsConfig });
  const [savingConfig, setSavingConfig] = useState(false);
  const [bulkDeletingSms, setBulkDeletingSms] = useState(false);
  const [bulkDeletingPayments, setBulkDeletingPayments] = useState(false);

  const deliveredCount = useMemo(
    () => smsLogs.filter((l) => l.status === 'Delivered (Simulated)').length,
    [smsLogs]
  );
  const admissionAlertCount = useMemo(
    () =>
      smsLogs.filter(
        (l) =>
          l.eventType === 'admission_selected' ||
          l.eventType === 'merit_published' ||
          l.eventType === 'application_submitted'
      ).length,
    [smsLogs]
  );
  const paymentSmsCount = useMemo(
    () => smsLogs.filter((l) => l.eventType === 'payment_confirmed').length,
    [smsLogs]
  );
  const totalCollectedAmount = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'পরিশোধিত')
        .reduce((acc, p) => acc + (Number(p.amount) || 0), 0),
    [payments]
  );

  const filteredSms = useMemo(() => {
    const q = smsQuery.trim().toLowerCase();
    return smsLogs.filter((s) => {
      if (smsEventFilter !== 'all' && s.eventType !== smsEventFilter) return false;
      if (smsStatusFilter !== 'all' && s.status !== smsStatusFilter) return false;
      if (!q) return true;
      return (
        s.recipientName.toLowerCase().includes(q) ||
        (s.recipientRef || '').toLowerCase().includes(q) ||
        s.mobile.includes(q) ||
        s.message.toLowerCase().includes(q) ||
        (s.trxId || '').toLowerCase().includes(q)
      );
    });
  }, [smsLogs, smsQuery, smsEventFilter, smsStatusFilter]);

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (!q) return true;
      return (
        p.applicantRef.toLowerCase().includes(q) ||
        p.applicantNameBn.toLowerCase().includes(q) ||
        p.trxId.toLowerCase().includes(q) ||
        p.mobile.includes(q) ||
        p.courseName.toLowerCase().includes(q)
      );
    });
  }, [payments, paySearch]);

  const visibleSmsIds = useMemo(() => filteredSms.map((s) => s.id), [filteredSms]);
  const smsSelection = useBulkSelection(visibleSmsIds);

  const visiblePaymentIds = useMemo(() => filteredPayments.map((p) => p.id), [filteredPayments]);
  const paymentSelection = useBulkSelection(visiblePaymentIds);

  const unpaidApplicants = useMemo(
    () => applications.filter((a) => a.paymentStatus !== 'পরিশোধিত'),
    [applications]
  );

  const composeCharInfo = useMemo(() => {
    const len = composeMessage.length;
    const isUnicode = /[^\x00-\x7F]/.test(composeMessage);
    const limit = isUnicode ? 70 : 160;
    return {
      len,
      segments: Math.max(1, Math.ceil(len / limit)),
      encoding: isUnicode ? 'Unicode (বাংলা)' : 'GSM-7',
    };
  }, [composeMessage]);

  async function handleResendSms(id: string) {
    setResendingId(id);
    try {
      const res = await fetch(`/api/admin/sms/logs/${encodeURIComponent(id)}/resend`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'SMS পুনরায় পাঠানো হয়েছে',
          text: 'সিমুলেটেড SMS ডেলিভারি সম্পন্ন হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setResendingId(null);
    }
  }

  async function handleDeleteSms(id: string) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'SMS লগ মুছে ফেলবেন?',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/sms/logs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onRefresh();
    }
  }

  async function handleBulkDeleteSms() {
    if (smsSelection.selectedCount === 0) return;
    setBulkDeletingSms(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: smsSelection.selectedIds,
        labelBn: 'SMS লগ',
        getUrl: (id) => `/api/admin/sms/logs/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        smsSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeletingSms(false);
    }
  }

  async function handleDeletePayment(payment: PaymentRecord) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'পেমেন্ট রেকর্ড মুছবেন?',
      text: `${payment.applicantNameBn} (${payment.trxId} · ৳${payment.amount}) স্থায়ীভাবে মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/admin/payments/${encodeURIComponent(payment.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onRefresh();
      await Swal.fire({
        icon: 'success',
        title: 'মুছে ফেলা হয়েছে',
        text: `TrxID: ${payment.trxId} সফলভাবে মুছে ফেলা হয়েছে।`,
        confirmButtonColor: '#0c3b2e',
      });
    } else {
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      await Swal.fire({
        icon: 'error',
        title: 'মুছতে ব্যর্থ',
        text: json.message || 'পেমেন্ট রেকর্ডটি মুছে ফেলা যায়নি।',
        confirmButtonColor: '#0c3b2e',
      });
    }
  }

  async function handleBulkDeletePayments() {
    if (paymentSelection.selectedCount === 0) return;
    setBulkDeletingPayments(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: paymentSelection.selectedIds,
        labelBn: 'পেমেন্ট রেকর্ড',
        getUrl: (id) => `/api/admin/payments/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        paymentSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeletingPayments(false);
    }
  }

  async function handleCreatePayment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!payRef) return;
    setSavingPay(true);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          applicantRef: payRef,
          amount: Number(payAmount) || 500,
          method: payMethod,
          payerMobile: payPayerMobile || undefined,
          purpose: payPurpose,
          sendSms: paySendSms,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        message?: string;
        payment?: PaymentRecord;
        sms?: SmsNotificationRecord | null;
      };
      if (res.ok && json.status === 'success' && json.payment) {
        setPayRef('');
        setPayPayerMobile('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'পেমেন্ট কনফার্ম সম্পন্ন',
          text: json.sms
            ? `TrxID: ${json.payment.trxId} সংরক্ষিত হয়েছে এবং ${json.sms.mobile} নম্বরে স্বয়ংক্রিয় SMS পাঠানো হয়েছে।`
            : `TrxID: ${json.payment.trxId} সংরক্ষিত হয়েছে।`,
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'পেমেন্ট সংরক্ষণ করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingPay(false);
    }
  }

  async function handleSendManualSms(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!composeMessage.trim()) return;
    setSendingSms(true);
    try {
      const res = await fetch('/api/admin/sms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetMode,
          refs: targetMode === 'single' && singleRef ? [singleRef] : undefined,
          customMobile: targetMode === 'custom' ? customMobile : undefined,
          customName: targetMode === 'custom' ? customName : undefined,
          eventType: composeEventType,
          message: composeMessage,
          simulateFailure,
        }),
      });
      const json = (await res.json()) as {
        status: string;
        sentCount?: number;
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        await onRefresh();
        setSubTab('logs');
        await Swal.fire({
          icon: simulateFailure ? 'warning' : 'success',
          title: simulateFailure
            ? `${json.sentCount || 0}টি SMS ব্যর্থ হিসেবে লগ হয়েছে (টেস্ট)`
            : `${json.sentCount || 0}টি SMS ডেলিভার্ড হয়েছে`,
          text: 'SMS লগ তালিকায় বিস্তারিত দেখতে ও মোবাইল স্ক্রিনে প্রিভিউ করতে পারবেন।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'পাঠানো যায়নি',
          text: json.message || 'SMS পাঠানো যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSendingSms(false);
    }
  }

  async function handleSaveAutomationConfig(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch('/api/admin/sms/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(cfg),
      });
      if (res.ok) {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'অটোমেশন সেটিংস সংরক্ষিত',
          text: 'স্বয়ংক্রিয় SMS নিয়ম ও টেমপ্লেট হালনাগাদ করা হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSavingConfig(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট প্রেরিত SMS</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {smsLogs.length}
          </p>
          <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
            সফল ডেলিভারি: {deliveredCount}টি
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">ভর্তি ও মেধা SMS</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {admissionAlertCount}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">আবেদন / বাছাই / মেধাতালিকা</p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">পেমেন্ট কনফার্মেশন SMS</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {paymentSmsCount}
          </p>
          <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
            পরিশোধিত রেকর্ড: {payments.length}টি
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট আদায় (সিমুলেশন)</p>
          <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
            ৳{totalCollectedAmount}
          </p>
          <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
            বকেয়া প্রার্থী: {unpaidApplicants.length} জন
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 bg-[#eef1ec] p-1 rounded-xl w-fit">
          {(
            [
              { id: 'logs', icon: 'bi-chat-left-text-fill', label: `SMS লগ (${smsLogs.length})` },
              {
                id: 'payments',
                icon: 'bi-credit-card-2-front-fill',
                label: `পেমেন্ট কনফার্মেশন (${payments.length})`,
              },
              { id: 'compose', icon: 'bi-send-fill', label: 'ম্যানুয়াল ও বাল্ক SMS' },
              { id: 'automation', icon: 'bi-sliders', label: 'অটোমেশন ও টেমপ্লেট' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id
                  ? 'bg-white text-[var(--green-900)] shadow-sm'
                  : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <i className={`bi ${t.icon} mr-1.5`} aria-hidden="true"></i>
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'logs' && (
          <button
            type="button"
            onClick={() =>
              onDownloadCsv(
                'FenchuganjTTC-SMS-Simulation-Logs.csv',
                ['SMS ID', 'রোল', 'নাম', 'মোবাইল', 'ইভেন্ট', 'স্ট্যাটাস', 'সময়', 'বার্তা'],
                filteredSms.map((s) => [
                  s.smsId,
                  s.recipientRef || '—',
                  s.recipientName,
                  s.mobile,
                  s.eventLabelBn,
                  s.status,
                  s.sentAt,
                  s.message,
                ])
              )
            }
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <i className="bi bi-file-earmark-spreadsheet mr-1.5" aria-hidden="true"></i>
            CSV এক্সপোর্ট
          </button>
        )}
      </div>

      {/* Tab 1: SMS Logs */}
      {subTab === 'logs' && (
        <section className="card-box space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="card-heading">স্বয়ংক্রিয় ও ম্যানুয়াল SMS ডেলিভারি লগ</h2>
              <p className="card-sub mb-0">
                আবেদন জমা, ভর্তি নির্বাচিত, মেধাতালিকা প্রকাশ ও পেমেন্ট কনফার্ম হলে স্বয়ংক্রিয়ভাবে এখানে SMS লগ যুক্ত হয়
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                className="form-control sm:w-56 text-xs"
                placeholder="রোল, নাম, মোবাইল বা TrxID..."
                value={smsQuery}
                onChange={(e) => setSmsQuery(e.target.value)}
              />
              <select
                aria-label="ইভেন্ট ফিল্টার"
                className="form-select sm:w-44 text-xs font-bold"
                value={smsEventFilter}
                onChange={(e) => setSmsEventFilter(e.target.value)}
              >
                <option value="all">সকল ইভেন্ট</option>
                <option value="application_submitted">আবেদন নিশ্চিতকরণ</option>
                <option value="admission_selected">ভর্তি নির্বাচিত</option>
                <option value="merit_published">মেধাতালিকা প্রকাশ</option>
                <option value="payment_confirmed">পেমেন্ট কনফার্মেশন</option>
                <option value="custom">কাস্টম বিজ্ঞপ্তি</option>
              </select>
              <select
                aria-label="স্ট্যাটাস ফিল্টার"
                className="form-select sm:w-40 text-xs font-bold"
                value={smsStatusFilter}
                onChange={(e) => setSmsStatusFilter(e.target.value)}
              >
                <option value="all">সকল অবস্থা</option>
                <option value="Delivered (Simulated)">ডেলিভার্ড</option>
                <option value="Failed (Simulated)">ব্যর্থ</option>
              </select>
            </div>
          </div>

          <BulkSelectBar
            totalCount={filteredSms.length}
            selectedCount={smsSelection.selectedCount}
            allSelected={smsSelection.allSelected}
            onToggleAll={smsSelection.toggleAll}
            onClear={smsSelection.clear}
            onDeleteSelected={() => void handleBulkDeleteSms()}
            deleting={bulkDeletingSms}
            labelBn="SMS লগ"
            compact
          />

          {filteredSms.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
              নির্বাচিত ফিল্টারে কোনো SMS রেকর্ড পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f4f7f4] border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2.5 pl-3 pr-1 w-8">
                      <input
                        type="checkbox"
                        aria-label="সব SMS লগ নির্বাচন"
                        checked={smsSelection.allSelected}
                        onChange={smsSelection.toggleAll}
                        className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">প্রাপক ও রোল</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">মোবাইল</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">ধরন</th>
                    <th className="py-2.5 px-3">বার্তা ও সময়</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">অবস্থা</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec] bg-white">
                  {filteredSms.map((s) => {
                    const isFailed = s.status === 'Failed (Simulated)';
                    const isSelected = smsSelection.selectedSet.has(s.id);
                    return (
                      <tr key={s.id} className={isSelected ? 'bg-[#fff5f4]' : 'hover:bg-[#fafbf9]'}>
                        <td className="py-2.5 pl-3 pr-1">
                          <input
                            type="checkbox"
                            aria-label={`${s.recipientName} SMS নির্বাচন`}
                            checked={isSelected}
                            onChange={() => smsSelection.toggleOne(s.id)}
                            className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-[var(--ink)]">{s.recipientName}</p>
                          <p className="text-[11px] text-[var(--muted)] tabular-nums">
                            {s.recipientRef || 'কাস্টম'} · {s.autoTriggered ? 'স্বয়ংক্রিয়' : 'ম্যানুয়াল'}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-bold tabular-nums whitespace-nowrap">
                          {s.mobile}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-bold text-[var(--green-900)]">{s.eventLabelBn}</span>
                        </td>
                        <td className="py-2.5 px-3 max-w-md">
                          <p className="text-[var(--ink)] line-clamp-2">{s.message}</p>
                          <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
                            {s.sentAt} · {s.charCount} অক্ষর ({s.segments} পার্ট)
                            {s.trxId ? ` · TrxID: ${s.trxId}` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-extrabold ${
                              isFailed ? 'text-[var(--bad)]' : 'text-[var(--ok)]'
                            }`}
                          >
                            {isFailed ? 'ব্যর্থ ✕' : 'ডেলিভার্ড ✓✓'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectSms(s)}
                              className="px-2.5 py-1 rounded-lg border border-[#c5dfd2] bg-[#f4fbf7] text-[var(--green-900)] text-[11px] font-bold cursor-pointer"
                            >
                              স্ক্রিন প্রিভিউ
                            </button>
                            <button
                              type="button"
                              disabled={resendingId === s.id}
                              onClick={() => void handleResendSms(s.id)}
                              className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-[11px] font-bold cursor-pointer"
                            >
                              {resendingId === s.id ? '...' : 'পুনরায় পাঠান'}
                            </button>
                            <button
                              type="button"
                              aria-label="মুছুন"
                              onClick={() => void handleDeleteSms(s.id)}
                              className="px-2 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-[11px] font-bold cursor-pointer"
                            >
                              <i className="bi bi-trash" aria-hidden="true"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Payment Confirmation & MFS Reconciliation */}
      {subTab === 'payments' && (
        <div className="space-y-5">
          <PaymentReconciliationWidget
            token={token}
            payments={payments}
            onRefresh={onRefresh}
            onDownloadCsv={onDownloadCsv}
          />
          <div className="grid lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-5 card-box space-y-4">
            <div>
              <h2 className="card-heading">পেমেন্ট কনফার্মেশন ও SMS ট্রিগার</h2>
              <p className="card-sub mb-0">
                অফিস কাউন্টার বা অনলাইন পেমেন্ট যাচাই করে নিবন্ধন করলে স্বয়ংক্রিয়ভাবে SMS পাঠানো হবে
              </p>
            </div>

            <form onSubmit={(e) => void handleCreatePayment(e)} className="space-y-3">
              <div>
                <label className="form-label" htmlFor="admPayRef">
                  প্রার্থী / রোল নির্বাচন করুন <span className="req">*</span>
                </label>
                <select
                  id="admPayRef"
                  required
                  className="form-select"
                  value={payRef}
                  onChange={(e) => {
                    const ref = e.target.value;
                    setPayRef(ref);
                    const app = applications.find((a) => a.ref === ref);
                    if (app) {
                      const batch = batches.find(
                        (b) =>
                          b.id === app.batchId ||
                          (b.title === app.batch && b.courseId === app.courseId)
                      );
                      const course = courses.find((c) => c.id === app.courseId);
                      const resolvedFee = batch?.applicationFee ?? course?.admissionFee ?? 500;
                      setPayAmount(String(resolvedFee > 0 ? resolvedFee : 500));
                      setPayPayerMobile(app.mobile);
                    }
                  }}
                >
                  <option value="">-- আবেদনকারী বাছাই করুন --</option>
                  {applications.map((a) => (
                    <option key={a.ref} value={a.ref}>
                      {a.ref} — {a.nameBn} ({a.paymentStatus === 'পরিশোধিত' ? 'পরিশোধিত' : 'বকেয়া'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="form-label" htmlFor="admPayMethod">
                    পেমেন্ট মাধ্যম
                  </label>
                  <select
                    id="admPayMethod"
                    className="form-select"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="Office Counter">Office Counter</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                    <option value="Upay">Upay</option>
                    <option value="CellFin">CellFin</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Card">Card / Bank</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="admPayAmt">
                    পরিমাণ (৳) <span className="req">*</span>
                  </label>
                  <input
                    id="admPayAmt"
                    type="number"
                    min={50}
                    max={50000}
                    required
                    className="form-control tabular-nums font-bold"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="form-label" htmlFor="admPayMob">
                    প্রদানকারীর নম্বর
                  </label>
                  <input
                    id="admPayMob"
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    placeholder="01XXXXXXXXX"
                    className="form-control tabular-nums"
                    value={payPayerMobile}
                    onChange={(e) => setPayPayerMobile(sanitizePhoneInput(e.target.value))}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="admPayPurpose">
                    ফি-এর খাত
                  </label>
                  <input
                    id="admPayPurpose"
                    type="text"
                    className="form-control"
                    value={payPurpose}
                    onChange={(e) => setPayPurpose(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={paySendSms}
                  onChange={(e) => setPaySendSms(e.target.checked)}
                />
                <span>পেমেন্টের সাথে সাথেই প্রাপককে স্বয়ংক্রিয় নিশ্চিতকরণ SMS পাঠান</span>
              </label>

              <button
                type="submit"
                disabled={savingPay || !payRef}
                className="btn-submit-main text-xs py-3"
              >
                {savingPay ? 'সংরক্ষণ হচ্ছে...' : 'পেমেন্ট নিশ্চিত করুন ও SMS পাঠান'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 card-box space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="card-heading">পেমেন্ট কনফার্মেশন লেজার</h2>
                <p className="card-sub mb-0">সকল পরিশোধিত ফি ও ট্রানজেকশন তালিকা</p>
              </div>
              <input
                type="text"
                className="form-control sm:w-56 text-xs"
                placeholder="TrxID, রোল বা নাম..."
                value={paySearch}
                onChange={(e) => setPaySearch(e.target.value)}
              />
            </div>

            <BulkSelectBar
              totalCount={filteredPayments.length}
              selectedCount={paymentSelection.selectedCount}
              allSelected={paymentSelection.allSelected}
              onToggleAll={paymentSelection.toggleAll}
              onClear={paymentSelection.clear}
              onDeleteSelected={() => void handleBulkDeletePayments()}
              deleting={bulkDeletingPayments}
              labelBn="পেমেন্ট রেকর্ড"
              compact
            />

            {filteredPayments.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
                কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।
              </div>
            ) : (
              <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f4f7f4] border-b border-[var(--line)] text-[var(--muted)]">
                      <th className="py-2.5 pl-3 pr-1 w-8">
                        <input
                          type="checkbox"
                          aria-label="সব পেমেন্ট রেকর্ড নির্বাচন"
                          checked={paymentSelection.allSelected}
                          onChange={paymentSelection.toggleAll}
                          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-3 whitespace-nowrap">TrxID</th>
                      <th className="py-2.5 px-3">প্রার্থী ও কোর্স</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">মাধ্যম</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">পরিমাণ</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">SMS</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ec] bg-white">
                    {filteredPayments.map((p) => {
                      const isSelected = paymentSelection.selectedSet.has(p.id);
                      return (
                      <tr key={p.id} className={isSelected ? 'bg-[#fff5f4]' : 'hover:bg-[#fafbf9]'}>
                        <td className="py-2.5 pl-3 pr-1">
                          <input
                            type="checkbox"
                            aria-label={`${p.trxId} নির্বাচন`}
                            checked={isSelected}
                            onChange={() => paymentSelection.toggleOne(p.id)}
                            className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-extrabold text-[var(--green-900)] tabular-nums whitespace-nowrap">
                          {p.trxId}
                          <span className="block text-[10px] font-normal text-[var(--muted)]">
                            {p.paidAt}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-[var(--ink)]">
                            {p.applicantNameBn} ({p.applicantRef})
                          </p>
                          <p className="text-[11px] text-[var(--muted)]">
                            {p.courseName} · {p.mobile}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">{p.method}</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-[var(--ok)] tabular-nums whitespace-nowrap">
                          ৳{p.amount}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              p.smsSent ? 'text-[var(--ok)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {p.smsSent ? 'প্রেরিত ✓' : '—'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            className="px-2 py-1 rounded border border-[#f2b8b5] bg-[#fef3f2] text-[#b42318] hover:bg-[#fee4e2] text-[11px] font-bold transition-colors cursor-pointer"
                            onClick={() => void handleDeletePayment(p)}
                          >
                            মুছুন
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {/* Tab 3: Manual & Bulk SMS Simulator */}
      {subTab === 'compose' && (
        <section className="card-box space-y-4 max-w-3xl">
          <div>
            <h2 className="card-heading">ম্যানুয়াল ও বাল্ক SMS সিমুলেটর</h2>
            <p className="card-sub mb-0">
              নির্বাচিত প্রার্থী, মেধাতালিকাভুক্ত প্রার্থী বা নির্দিষ্ট রোল নম্বরে তাৎক্ষণিক SMS পাঠান এবং টেমপ্লেট পরীক্ষা করুন
            </p>
          </div>

          <form onSubmit={(e) => void handleSendManualSms(e)} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="smsTargetMode">
                  প্রাপক গ্রুপ
                </label>
                <select
                  id="smsTargetMode"
                  className="form-select"
                  value={targetMode}
                  onChange={(e) =>
                    setTargetMode(
                      e.target.value as 'single' | 'selected' | 'merit' | 'unpaid' | 'custom'
                    )
                  }
                >
                  <option value="selected">
                    প্রাথমিকভাবে নির্বাচিত সকল ({applications.filter((a) => a.appStatus === 'নির্বাচিত').length} জন)
                  </option>
                  <option value="merit">মেধাতালিকায় নির্বাচিত সকল প্রার্থী</option>
                  <option value="unpaid">ফি বকেয়া আবেদনকারী ({unpaidApplicants.length} জন)</option>
                  <option value="single">একজন নির্দিষ্ট আবেদনকারী (রোল)</option>
                  <option value="custom">কাস্টম মোবাইল নম্বর</option>
                </select>
              </div>

              <div>
                <label className="form-label" htmlFor="smsEvtType">
                  বার্তার ধরন
                </label>
                <select
                  id="smsEvtType"
                  className="form-select"
                  value={composeEventType}
                  onChange={(e) => {
                    const val = e.target.value as SmsEventType;
                    setComposeEventType(val);
                    if (val === 'admission_selected') setComposeMessage(cfg.selectedTemplate);
                    else if (val === 'merit_published') setComposeMessage(cfg.meritTemplate);
                    else if (val === 'payment_confirmed') setComposeMessage(cfg.paymentTemplate);
                    else if (val === 'application_submitted') setComposeMessage(cfg.applyTemplate);
                  }}
                >
                  <option value="admission_selected">ভর্তি নির্বাচিত</option>
                  <option value="merit_published">মেধাতালিকা প্রকাশ</option>
                  <option value="payment_confirmed">পেমেন্ট কনফার্মেশন</option>
                  <option value="application_submitted">আবেদন নিশ্চিতকরণ</option>
                  <option value="admit_ready">প্রবেশপত্র প্রস্তুত</option>
                  <option value="custom">কাস্টম বিজ্ঞপ্তি</option>
                </select>
              </div>
            </div>

            {targetMode === 'single' && (
              <div>
                <label className="form-label" htmlFor="smsSingleRef">
                  আবেদনকারীর রোল নির্বাচন করুন <span className="req">*</span>
                </label>
                <select
                  id="smsSingleRef"
                  required
                  className="form-select"
                  value={singleRef}
                  onChange={(e) => setSingleRef(e.target.value)}
                >
                  <option value="">-- রোল বাছাই করুন --</option>
                  {applications.map((a) => (
                    <option key={a.ref} value={a.ref}>
                      {a.ref} — {a.nameBn} ({a.mobile})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetMode === 'custom' && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="form-label" htmlFor="smsCustMob">
                    মোবাইল নম্বর <span className="req">*</span>
                  </label>
                  <input
                    id="smsCustMob"
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    required
                    placeholder="01XXXXXXXXX"
                    className="form-control tabular-nums"
                    value={customMobile}
                    onChange={(e) => setCustomMobile(sanitizePhoneInput(e.target.value))}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="smsCustName">
                    প্রাপকের নাম
                  </label>
                  <input
                    id="smsCustName"
                    type="text"
                    placeholder="নাম লিখুন"
                    className="form-control"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="form-label mb-0" htmlFor="smsBodyInput">
                  SMS বার্তা <span className="req">*</span>
                </label>
                <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                  {composeCharInfo.len} অক্ষর · {composeCharInfo.segments} পার্ট ({composeCharInfo.encoding})
                </span>
              </div>
              <textarea
                id="smsBodyInput"
                rows={4}
                required
                className="form-control"
                value={composeMessage}
                onChange={(e) => setComposeMessage(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['{name}', '{ref}', '{course}', '{batch}', '{meritRank}', '{amount}', '{trxId}'].map(
                  (tokenTag) => (
                    <button
                      key={tokenTag}
                      type="button"
                      onClick={() => setComposeMessage((prev) => `${prev} ${tokenTag}`.trim())}
                      className="px-2 py-1 rounded-md border border-[var(--line)] bg-[#fafbf9] text-[11px] font-bold text-[var(--green-900)] cursor-pointer"
                    >
                      + {tokenTag}
                    </button>
                  )
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
              />
              <span>গেটওয়ে ব্যর্থতা সিমুলেট করুন (পুনরায় পাঠানোর টেস্টের জন্য)</span>
            </label>

            <button
              type="submit"
              disabled={sendingSms}
              className="btn-submit-main text-xs py-3"
            >
              <i className="bi bi-send-fill mr-1.5" aria-hidden="true"></i>
              {sendingSms ? 'পাঠানো হচ্ছে...' : 'সিমুলেটেড SMS পাঠান'}
            </button>
          </form>
        </section>
      )}

      {/* Tab 4: Automation Rules & Templates */}
      {subTab === 'automation' && (
        <form onSubmit={(e) => void handleSaveAutomationConfig(e)} className="card-box space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="card-heading">স্বয়ংক্রিয় SMS গেটওয়ে ও টেমপ্লেট সেটিংস</h2>
              <p className="card-sub mb-0">
                কোন ইভেন্টে স্বয়ংক্রিয় SMS ট্রিগার হবে তা নিয়ন্ত্রণ করুন
              </p>
            </div>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
            >
              {savingConfig ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl border border-[var(--line)] bg-[#fafbf9]">
            <label className="flex items-center gap-2.5 text-xs font-extrabold text-[var(--green-900)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.enabled}
                onChange={(e) => setCfg((prev) => ({ ...prev, enabled: e.target.checked }))}
              />
              <span>মাস্টার অটো-SMS সিমুলেশন চালু</span>
            </label>
            <div>
              <label className="form-label" htmlFor="cfgSenderId">
                SMS Sender ID (Masking)
              </label>
              <input
                id="cfgSenderId"
                type="text"
                maxLength={15}
                className="form-control uppercase font-bold"
                value={cfg.senderId}
                onChange={(e) => setCfg((prev) => ({ ...prev, senderId: e.target.value.toUpperCase() }))}
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoOnApply}
                onChange={(e) => setCfg((prev) => ({ ...prev, autoOnApply: e.target.checked }))}
              />
              <span>নতুন ভর্তি আবেদন জমা হলে SMS</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoOnAdmissionSelected}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, autoOnAdmissionSelected: e.target.checked }))
                }
              />
              <span>প্রার্থী &quot;নির্বাচিত&quot; হলে স্বয়ংক্রিয় SMS</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoOnMeritPublished}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, autoOnMeritPublished: e.target.checked }))
                }
              />
              <span>মেধাতালিকা প্রকাশিত হলে নির্বাচিতদের SMS</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoOnPaymentConfirmed}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, autoOnPaymentConfirmed: e.target.checked }))
                }
              />
              <span>পেমেন্ট কনফার্ম হলে তাৎক্ষণিক রশিদ SMS</span>
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="form-label" htmlFor="tplApply">
                আবেদন নিশ্চিতকরণ টেমপ্লেট
              </label>
              <textarea
                id="tplApply"
                rows={2}
                className="form-control text-xs"
                value={cfg.applyTemplate}
                onChange={(e) => setCfg((prev) => ({ ...prev, applyTemplate: e.target.value }))}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="tplSelected">
                ভর্তি নির্বাচিত টেমপ্লেট
              </label>
              <textarea
                id="tplSelected"
                rows={2}
                className="form-control text-xs"
                value={cfg.selectedTemplate}
                onChange={(e) => setCfg((prev) => ({ ...prev, selectedTemplate: e.target.value }))}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="tplMerit">
                মেধাতালিকা প্রকাশ টেমপ্লেট
              </label>
              <textarea
                id="tplMerit"
                rows={2}
                className="form-control text-xs"
                value={cfg.meritTemplate}
                onChange={(e) => setCfg((prev) => ({ ...prev, meritTemplate: e.target.value }))}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="tplPayment">
                পেমেন্ট কনফার্মেশন টেমপ্লেট
              </label>
              <textarea
                id="tplPayment"
                rows={2}
                className="form-control text-xs"
                value={cfg.paymentTemplate}
                onChange={(e) => setCfg((prev) => ({ ...prev, paymentTemplate: e.target.value }))}
              />
            </div>
          </div>
        </form>
      )}

      {inspectSms && (
        <SimulatedSmsModal sms={inspectSms} onClose={() => setInspectSms(null)} />
      )}
    </div>
  );
}
