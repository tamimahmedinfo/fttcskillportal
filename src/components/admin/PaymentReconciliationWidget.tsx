import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Swal from 'sweetalert2';
import type {
  PaymentMethod,
  PaymentReconciliationStatus,
  PaymentRecord,
} from '../../types';

interface PaymentReconciliationWidgetProps {
  token: string;
  payments: PaymentRecord[];
  compact?: boolean;
  onRefresh: () => Promise<void>;
  onOpenFullPayments?: () => void;
  onDownloadCsv?: (filename: string, headers: string[], rows: unknown[][]) => void;
}

type MfsChannelKey = 'bKash' | 'Nagad' | 'Rocket';

interface ChannelMeta {
  key: MfsChannelKey;
  labelBn: string;
  brandColor: string;
  prefixHint: string;
}

const MFS_CHANNELS: ChannelMeta[] = [
  { key: 'bKash', labelBn: 'বিকাশ (bKash)', brandColor: '#d12053', prefixHint: 'Trx: BK...' },
  { key: 'Nagad', labelBn: 'নগদ (Nagad)', brandColor: '#f26522', prefixHint: 'Trx: NG...' },
  { key: 'Rocket', labelBn: 'রকেট (Rocket)', brandColor: '#8c3494', prefixHint: 'Trx: RC...' },
];

function resolveReconciliationStatus(p: PaymentRecord): PaymentReconciliationStatus {
  if (p.reconciliationStatus) return p.reconciliationStatus;
  if (p.status === 'পরিশোধিত' || p.status === 'মওকুফ (সরকারি)') return 'যাচাইকৃত';
  return 'অপেক্ষমাণ';
}

interface ChartTooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

interface CustomReconcileTooltipProps {
  active?: boolean;
  payload?: ChartTooltipPayloadEntry[];
  label?: string;
  unitPrefix: string;
  unitSuffix: string;
}

function CustomReconcileTooltip({
  active,
  payload,
  label,
  unitPrefix,
  unitSuffix,
}: CustomReconcileTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-xs shadow-sm space-y-1">
      <p className="font-extrabold text-[var(--ink)]">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4">
          <span className="font-semibold text-[var(--muted)]">{entry.name}</span>
          <span className="font-extrabold tabular-nums text-[var(--ink)]">
            {unitPrefix}
            {Number(entry.value || 0).toLocaleString('en-US')}
            {unitSuffix}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PaymentReconciliationWidget({
  token,
  payments,
  compact = false,
  onRefresh,
  onOpenFullPayments,
  onDownloadCsv,
}: PaymentReconciliationWidgetProps) {
  const [channelFilter, setChannelFilter] = useState<'all_mfs' | MfsChannelKey | 'other'>('all_mfs');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentReconciliationStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartMetric, setChartMetric] = useState<'amount' | 'count'>('amount');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const mfsPayments = useMemo(
    () =>
      payments.filter(
        (p) => p.method === 'bKash' || p.method === 'Nagad' || p.method === 'Rocket'
      ),
    [payments]
  );

  const otherPayments = useMemo(
    () =>
      payments.filter(
        (p) => p.method !== 'bKash' && p.method !== 'Nagad' && p.method !== 'Rocket'
      ),
    [payments]
  );

  const channelSummaries = useMemo(() => {
    return MFS_CHANNELS.map((ch) => {
      const list = mfsPayments.filter((p) => p.method === ch.key);
      let verifiedCount = 0;
      let verifiedAmount = 0;
      let pendingCount = 0;
      let pendingAmount = 0;
      let mismatchCount = 0;
      let mismatchAmount = 0;

      for (const p of list) {
        const st = resolveReconciliationStatus(p);
        const amt = Number(p.amount) || 0;
        if (st === 'যাচাইকৃত') {
          verifiedCount++;
          verifiedAmount += amt;
        } else if (st === 'অমিল / রিভিউ') {
          mismatchCount++;
          mismatchAmount += amt;
        } else {
          pendingCount++;
          pendingAmount += amt;
        }
      }

      const totalCount = list.length;
      const totalAmount = verifiedAmount + pendingAmount + mismatchAmount;
      const verifiedRate = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;

      return {
        ...ch,
        totalCount,
        totalAmount,
        verifiedCount,
        verifiedAmount,
        pendingCount,
        pendingAmount,
        mismatchCount,
        mismatchAmount,
        verifiedRate,
      };
    });
  }, [mfsPayments]);

  const overallMfsTotals = useMemo(() => {
    let totalAmount = 0;
    let verifiedAmount = 0;
    let verifiedCount = 0;
    let pendingCount = 0;
    let mismatchCount = 0;

    for (const ch of channelSummaries) {
      totalAmount += ch.totalAmount;
      verifiedAmount += ch.verifiedAmount;
      verifiedCount += ch.verifiedCount;
      pendingCount += ch.pendingCount;
      mismatchCount += ch.mismatchCount;
    }

    const totalCount = mfsPayments.length;
    const verificationRate = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;
    return {
      totalCount,
      totalAmount,
      verifiedAmount,
      verifiedCount,
      pendingCount,
      mismatchCount,
      verificationRate,
    };
  }, [channelSummaries, mfsPayments.length]);

  const chartData = useMemo(() => {
    return channelSummaries.map((ch) => ({
      name: ch.key,
      যাচাইকৃত: chartMetric === 'amount' ? ch.verifiedAmount : ch.verifiedCount,
      অপেক্ষমাণ: chartMetric === 'amount' ? ch.pendingAmount : ch.pendingCount,
      অমিল: chartMetric === 'amount' ? ch.mismatchAmount : ch.mismatchCount,
    }));
  }, [channelSummaries, chartMetric]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (channelFilter === 'all_mfs') {
        if (p.method !== 'bKash' && p.method !== 'Nagad' && p.method !== 'Rocket') return false;
      } else if (channelFilter === 'other') {
        if (p.method === 'bKash' || p.method === 'Nagad' || p.method === 'Rocket') return false;
      } else if (p.method !== channelFilter) {
        return false;
      }

      const recStatus = resolveReconciliationStatus(p);
      if (statusFilter !== 'all' && recStatus !== statusFilter) return false;

      if (!q) return true;
      return (
        p.trxId.toLowerCase().includes(q) ||
        p.applicantRef.toLowerCase().includes(q) ||
        p.applicantNameBn.toLowerCase().includes(q) ||
        (p.payerMobile || p.mobile).toLowerCase().includes(q) ||
        p.courseName.toLowerCase().includes(q)
      );
    });
  }, [payments, channelFilter, statusFilter, searchQuery]);

  const visibleRows = compact ? filteredTransactions.slice(0, 6) : filteredTransactions;

  async function handleUpdateReconciliation(
    p: PaymentRecord,
    nextStatus: PaymentReconciliationStatus,
    promptForNote: boolean
  ) {
    let note = p.reconciliationNote || '';
    if (promptForNote) {
      const result = await Swal.fire({
        title:
          nextStatus === 'অমিল / রিভিউ'
            ? `অমিল / রিভিউ নোট (${p.trxId})`
            : `রিকনসিলিয়েশন নোট হালনাগাদ (${p.trxId})`,
        input: 'text',
        inputValue: note,
        inputPlaceholder: 'যেমন: মার্চেন্ট স্টেটমেন্টে টাকার পরিমাণ কম/ভিন্ন নম্বর...',
        showCancelButton: true,
        confirmButtonText: 'সংরক্ষণ করুন',
        cancelButtonText: 'বাতিল',
        confirmButtonColor: nextStatus === 'অমিল / রিভিউ' ? '#b42318' : '#0c3b2e',
      });
      if (!result.isConfirmed) return;
      note = String(result.value || '').trim();
    } else if (!note && nextStatus === 'যাচাইকৃত') {
      note = `${p.method} ট্রানজেকশন যাচাই ও সমন্বয় সম্পন্ন`;
    }

    setBusyId(p.id);
    try {
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(p.id)}/reconcile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reconciliationStatus: nextStatus,
          reconciliationNote: note,
          sendSms: nextStatus === 'যাচাইকৃত',
        }),
      });
      const json = (await res.json()) as {
        status: string;
        message?: string;
        sms?: { mobile: string } | null;
      };
      if (res.ok && json.status === 'success') {
        await onRefresh();
        await Swal.fire({
          icon: nextStatus === 'যাচাইকৃত' ? 'success' : 'info',
          title:
            nextStatus === 'যাচাইকৃত'
              ? `${p.trxId} যাচাই সম্পন্ন`
              : `${p.trxId} — ${nextStatus}`,
          text: json.sms
            ? `রিকনসিলিয়েশন হালনাগাদ হয়েছে এবং ${json.sms.mobile} নম্বরে নিশ্চিতকরণ SMS পাঠানো হয়েছে।`
            : 'পেমেন্ট রিকনসিলিয়েশন স্ট্যাটাস সফলভাবে হালনাগাদ হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'ত্রুটি',
          text: json.message || 'রিকনসিলিয়েশন আপডেট করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkReconcilePending(methodFilter?: PaymentMethod | 'all') {
    setBulkBusy(true);
    try {
      const res = await fetch('/api/admin/payments/reconcile-bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ method: methodFilter || 'all' }),
      });
      const json = (await res.json()) as { status: string; reconciledCount?: number };
      if (res.ok && json.status === 'success') {
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'ব্যাচ রিকনসিলিয়েশন সম্পন্ন',
          text: `${json.reconciledCount || 0}টি অপেক্ষমাণ লেনদেন যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।`,
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <section className="card-box space-y-5" aria-label="মোবাইল ব্যাংকিং পেমেন্ট যাচাই ও রিকনসিলিয়েশন">
      {/* Header & Top Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="card-heading">
            পেমেন্ট যাচাই ও রিকনসিলিয়েশন (bKash, Nagad ও Rocket)
          </h2>
          <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
            মোট MFS লেনদেন: <strong>{overallMfsTotals.totalCount}টি</strong>
            <span className="mx-1.5" aria-hidden="true">·</span>
            যাচাইকৃত আদায়: <strong className="text-[var(--ok)]">৳{overallMfsTotals.verifiedAmount.toLocaleString('en-US')}</strong>
            <span className="mx-1.5" aria-hidden="true">·</span>
            যাচাই হার: <strong>{overallMfsTotals.verificationRate}%</strong>
            <span className="mx-1.5" aria-hidden="true">·</span>
            অপেক্ষমাণ: <strong className="text-[var(--warn)]">{overallMfsTotals.pendingCount}টি</strong>
            <span className="mx-1.5" aria-hidden="true">·</span>
            অমিল/রিভিউ: <strong className="text-[var(--bad)]">{overallMfsTotals.mismatchCount}টি</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {overallMfsTotals.pendingCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkReconcilePending('all')}
              className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] hover:bg-[var(--green-700)] text-white text-xs font-bold border-0 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {bulkBusy
                ? 'সমন্বয় হচ্ছে...'
                : `সকল অপেক্ষমাণ যাচাই করুন (${overallMfsTotals.pendingCount})`}
            </button>
          )}

          {onDownloadCsv && (
            <button
              type="button"
              onClick={() =>
                onDownloadCsv(
                  'FenchuganjTTC-MFS-Payment-Reconciliation.csv',
                  [
                    'TrxID',
                    'মাধ্যম',
                    'প্রেরক নম্বর',
                    'রোল',
                    'প্রার্থী',
                    'কোর্স',
                    'পরিমাণ (৳)',
                    'পেমেন্ট অবস্থা',
                    'রিকনসিলিয়েশন',
                    'তারিখ',
                    'নোট',
                  ],
                  filteredTransactions.map((p) => [
                    p.trxId,
                    p.method,
                    p.payerMobile || p.mobile,
                    p.applicantRef,
                    p.applicantNameBn,
                    p.courseName,
                    p.amount,
                    p.status,
                    resolveReconciliationStatus(p),
                    p.paidAt,
                    p.reconciliationNote || '',
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <i className="bi bi-file-earmark-spreadsheet mr-1.5" aria-hidden="true"></i>
              CSV এক্সপোর্ট
            </button>
          )}

          {compact && onOpenFullPayments && (
            <button
              type="button"
              onClick={onOpenFullPayments}
              className="px-3.5 py-2 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] hover:bg-[var(--green-50)] text-xs font-bold text-[var(--green-900)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              পূর্ণাঙ্গ পেমেন্ট ও SMS লেজার →
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Provider Breakdown Matrix (Single Surface with Hairline Dividers) */}
      <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden bg-[#fafbf9]">
        {channelSummaries.map((ch) => {
          const isSelected = channelFilter === ch.key;
          const total = Math.max(1, ch.totalCount);
          const verifiedPct = (ch.verifiedCount / total) * 100;
          const pendingPct = (ch.pendingCount / total) * 100;
          const mismatchPct = (ch.mismatchCount / total) * 100;

          return (
            <div
              key={ch.key}
              style={{ borderTop: `3px solid ${ch.brandColor}` }}
              className={`p-4 flex flex-col justify-between gap-3 transition-colors ${
                isSelected ? 'bg-white' : 'bg-[#fafbf9] hover:bg-white'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">{ch.labelBn}</h3>
                    <p className="text-[11px] text-[var(--muted)] tabular-nums">{ch.prefixHint}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span
                      className="text-xs font-extrabold"
                      style={{ color: ch.brandColor }}
                    >
                      {ch.verifiedRate}% যাচাইকৃত
                    </span>
                    <span className="block text-[11px] text-[var(--muted)]">
                      {ch.totalCount}টি লেনদেন
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-[var(--muted)]">মোট লেনদেনকৃত অর্থ</p>
                  <p className="text-xl font-extrabold text-[var(--ink)] tabular-nums">
                    ৳{ch.totalAmount.toLocaleString('en-US')}
                  </p>
                </div>

                {/* Proportional Status Bar */}
                <div
                  className="h-2 rounded-full bg-[#e4e9e2] overflow-hidden flex"
                  role="img"
                  aria-label={`${ch.key}: ${ch.verifiedCount} যাচাইকৃত, ${ch.pendingCount} অপেক্ষমাণ, ${ch.mismatchCount} অমিল`}
                >
                  {ch.verifiedCount > 0 && (
                    <div
                      style={{ width: `${verifiedPct}%` }}
                      className="h-full bg-[#15803d]"
                      title={`যাচাইকৃত: ${ch.verifiedCount}টি`}
                    />
                  )}
                  {ch.pendingCount > 0 && (
                    <div
                      style={{ width: `${pendingPct}%` }}
                      className="h-full bg-[#d97706]"
                      title={`অপেক্ষমাণ: ${ch.pendingCount}টি`}
                    />
                  )}
                  {ch.mismatchCount > 0 && (
                    <div
                      style={{ width: `${mismatchPct}%` }}
                      className="h-full bg-[#be123c]"
                      title={`অমিল: ${ch.mismatchCount}টি`}
                    />
                  )}
                </div>

                {/* Status Rows */}
                <div className="space-y-1 text-xs pt-1 border-t border-[#e8ece7] tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--ok)]">যাচাইকৃত (Reconciled)</span>
                    <span className="font-extrabold text-[var(--ink)]">
                      {ch.verifiedCount}টি · ৳{ch.verifiedAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--warn)]">অপেক্ষমাণ (Pending)</span>
                    <span className="font-extrabold text-[var(--ink)]">
                      {ch.pendingCount}টি · ৳{ch.pendingAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--bad)]">অমিল / রিভিউ (Mismatch)</span>
                    <span className="font-extrabold text-[var(--ink)]">
                      {ch.mismatchCount}টি · ৳{ch.mismatchAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setChannelFilter(isSelected ? 'all_mfs' : ch.key)}
                className={`w-full py-1.5 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                    : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                }`}
              >
                {isSelected ? `${ch.key} ফিল্টার সক্রিয় (সব দেখুন)` : `${ch.key} লেনদেন ফিল্টার করুন`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Stacked Comparison Chart (bKash vs Nagad vs Rocket Reconciliation Status) */}
      <div className="border border-[var(--line)] rounded-xl bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              মাধ্যমভিত্তিক রিকনসিলিয়েশন তুলনা (bKash / Nagad / Rocket)
            </h3>
            <p className="text-[11px] text-[var(--muted)]">
              যাচাইকৃত, অপেক্ষমাণ ও অমিল/রিভিউ লেনদেনের অবস্থান
            </p>
          </div>
          <div className="inline-flex bg-[#eef1ec] p-1 rounded-lg gap-1">
            <button
              type="button"
              onClick={() => setChartMetric('amount')}
              className={`px-3 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chartMetric === 'amount'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)]'
              }`}
            >
              পরিমাণ (৳)
            </button>
            <button
              type="button"
              onClick={() => setChartMetric('count')}
              className={`px-3 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chartMetric === 'count'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)]'
              }`}
            >
              লেনদেন সংখ্যা
            </button>
          </div>
        </div>

        <div className="w-full h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8ece7" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#1a2520', fontSize: 12, fontWeight: 700 }}
                axisLine={{ stroke: '#d6ded4' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#5b6861', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
                tickFormatter={(val: number) =>
                  chartMetric === 'amount' ? `৳${val}` : String(val)
                }
              />
              <Tooltip
                content={
                  <CustomReconcileTooltip
                    unitPrefix={chartMetric === 'amount' ? '৳' : ''}
                    unitSuffix={chartMetric === 'amount' ? '' : 'টি'}
                  />
                }
              />
              <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
              <Bar dataKey="যাচাইকৃত" stackId="rec" fill="#15803d" radius={[0, 0, 0, 0]} maxBarSize={56} />
              <Bar dataKey="অপেক্ষমাণ" stackId="rec" fill="#d97706" radius={[0, 0, 0, 0]} maxBarSize={56} />
              <Bar dataKey="অমিল" stackId="rec" fill="#be123c" radius={[4, 4, 0, 0]} maxBarSize={56} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter & Search Toolbar for Reconciliation Ledger */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-1 border-t border-[var(--line)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap bg-[#eef1ec] p-1 rounded-xl gap-1">
            {(
              [
                { id: 'all_mfs', label: `সব MFS (${mfsPayments.length})` },
                { id: 'bKash', label: 'bKash' },
                { id: 'Nagad', label: 'Nagad' },
                { id: 'Rocket', label: 'Rocket' },
                ...(otherPayments.length > 0
                  ? [{ id: 'other' as const, label: `অন্যান্য (${otherPayments.length})` }]
                  : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChannelFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  channelFilter === tab.id
                    ? 'bg-white text-[var(--green-900)] shadow-xs'
                    : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap bg-[#eef1ec] p-1 rounded-xl gap-1">
            {(
              [
                { id: 'all', label: 'সকল অবস্থা' },
                { id: 'যাচাইকৃত', label: 'যাচাইকৃত' },
                { id: 'অপেক্ষমাণ', label: 'অপেক্ষমাণ' },
                { id: 'অমিল / রিভিউ', label: 'অমিল / রিভিউ' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st.id
                    ? 'bg-white text-[var(--green-900)] shadow-xs'
                    : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          className="form-control lg:w-64 text-xs"
          placeholder="TrxID, রোল, নাম বা মোবাইল..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Transaction Reconciliation Ledger Table */}
      {visibleRows.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl space-y-2">
          <p className="text-sm font-bold text-[var(--ink)]">
            নির্বাচিত ফিল্টারে কোনো লেনদেন পাওয়া যায়নি
          </p>
          <p className="text-xs text-[var(--muted)]">
            অন্য পেমেন্ট মাধ্যম বা রিকনসিলিয়েশন স্ট্যাটাস নির্বাচন করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setChannelFilter('all_mfs');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer"
          >
            ফিল্টার রিসেট করুন
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f4f7f4] border-b border-[var(--line)] text-[var(--muted)]">
                <th className="py-2.5 px-3 whitespace-nowrap">TrxID ও সময়</th>
                <th className="py-2.5 px-3 whitespace-nowrap">মাধ্যম ও প্রেরক</th>
                <th className="py-2.5 px-3">প্রার্থী ও কোর্স</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">পরিমাণ</th>
                <th className="py-2.5 px-3">রিকনসিলিয়েশন অবস্থা</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">যাচাই অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec] bg-white">
              {visibleRows.map((p) => {
                const recStatus = resolveReconciliationStatus(p);
                const isBusy = busyId === p.id;
                const methodColor =
                  p.method === 'bKash'
                    ? '#d12053'
                    : p.method === 'Nagad'
                      ? '#f26522'
                      : p.method === 'Rocket'
                        ? '#8c3494'
                        : '#0c3b2e';

                return (
                  <tr key={p.id} className="hover:bg-[#fafbf9]">
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      <span className="font-extrabold text-[var(--green-900)]">{p.trxId}</span>
                      <span className="block text-[11px] text-[var(--muted)]">{p.paidAt}</span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-extrabold" style={{ color: methodColor }}>
                        {p.providerName || p.method}
                      </span>
                      <span className="block text-[11px] text-[var(--muted)] tabular-nums">
                        {p.maskedAccount || p.payerMobile || p.mobile}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-[var(--ink)]">
                        {p.applicantNameBn} ({p.applicantRef})
                      </p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {p.courseName} · {p.purpose}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold tabular-nums whitespace-nowrap text-[var(--ink)]">
                      ৳{Number(p.amount || 0).toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-3 min-w-[190px]">
                      <span
                        className={`font-extrabold ${
                          recStatus === 'যাচাইকৃত'
                            ? 'text-[var(--ok)]'
                            : recStatus === 'অমিল / রিভিউ'
                              ? 'text-[var(--bad)]'
                              : 'text-[var(--warn)]'
                        }`}
                      >
                        {recStatus === 'যাচাইকৃত'
                          ? 'যাচাইকৃত ✓'
                          : recStatus === 'অমিল / রিভিউ'
                            ? 'অমিল / রিভিউ !'
                            : 'অপেক্ষমাণ'}
                      </span>
                      {p.reconciliationNote && (
                        <p className="text-[11px] text-[var(--muted)] mt-0.5 line-clamp-2">
                          {p.reconciliationNote}
                        </p>
                      )}
                      {p.reconciledAt && (
                        <p className="text-[10px] text-[var(--muted)] tabular-nums mt-0.5">
                          {p.reconciledBy ? `${p.reconciledBy} · ` : ''}
                          {p.reconciledAt}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {recStatus !== 'যাচাইকৃত' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReconciliation(p, 'যাচাইকৃত', false)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--ok-bg)] border border-[#b6dfc7] text-[var(--ok)] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            {isBusy ? '...' : 'যাচাই সম্পন্ন'}
                          </button>
                        )}
                        {recStatus !== 'অমিল / রিভিউ' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReconciliation(p, 'অমিল / রিভিউ', true)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--bad-bg)] border border-[#f4c3bd] text-[var(--bad)] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            অমিল
                          </button>
                        )}
                        {recStatus === 'অমিল / রিভিউ' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReconciliation(p, 'অপেক্ষমাণ', true)}
                            className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            রিভিউ নোট
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {compact && filteredTransactions.length > 6 && onOpenFullPayments && (
        <div className="flex items-center justify-between text-xs pt-1">
          <span className="text-[var(--muted)] tabular-nums">
            মোট {filteredTransactions.length}টি লেনদেনের মধ্যে সাম্প্রতিক ৬টি প্রদর্শিত হচ্ছে
          </span>
          <button
            type="button"
            onClick={onOpenFullPayments}
            className="font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline whitespace-nowrap"
          >
            সব {filteredTransactions.length}টি লেনদেন দেখুন →
          </button>
        </div>
      )}
    </section>
  );
}
