import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { MFS_PROVIDER_META, parseMfsSmsText, type MfsProvider } from '../../data/mfsPayment';
import type { MfsMerchantWalletConfig, MfsStatementRecord } from '../../types';

interface AdminMfsGatewayTabProps {
  token: string;
  onRefreshDashboard: () => void;
}

const DEFAULT_CONFIG: MfsMerchantWalletConfig = {
  bKashNumber: '',
  bKashAccountType: 'Merchant',
  nagadNumber: '',
  nagadAccountType: 'Merchant',
  rocketNumber: '',
  rocketAccountType: 'Merchant',
};

export function AdminMfsGatewayTab({ token, onRefreshDashboard }: AdminMfsGatewayTabProps) {
  const [config, setConfig] = useState<MfsMerchantWalletConfig>(DEFAULT_CONFIG);
  const [liveApi, setLiveApi] = useState<Record<MfsProvider, boolean>>({
    bKash: false,
    Nagad: false,
    Rocket: false,
  });
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [statements, setStatements] = useState<MfsStatementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [importing, setImporting] = useState(false);
  const [matching, setMatching] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, stRes] = await Promise.all([
        fetch('/api/admin/mfs-merchant-config', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/mfs-statements', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const cfgJson = (await cfgRes.json()) as {
        status?: string;
        config?: MfsMerchantWalletConfig;
        liveApi?: Record<MfsProvider, boolean>;
        webhookConfigured?: boolean;
      };
      if (cfgRes.ok && cfgJson.status === 'success' && cfgJson.config) {
        setConfig(cfgJson.config);
        if (cfgJson.liveApi) setLiveApi(cfgJson.liveApi);
        setWebhookConfigured(Boolean(cfgJson.webhookConfigured));
      }
      const stJson = (await stRes.json()) as {
        status?: string;
        statements?: MfsStatementRecord[];
      };
      if (stRes.ok && stJson.status === 'success' && Array.isArray(stJson.statements)) {
        setStatements(stJson.statements);
      }
    } catch {
      // Ignore passive load error
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const parsedPreview = useMemo(() => parseMfsSmsText(smsText), [smsText]);

  async function handleSaveConfig() {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/admin/mfs-merchant-config', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(config),
      });
      const json = (await res.json()) as { status?: string; config?: MfsMerchantWalletConfig; message?: string };
      if (res.ok && json.status === 'success' && json.config) {
        setConfig(json.config);
        void Swal.fire({
          icon: 'success',
          title: 'সংরক্ষিত হয়েছে',
          text: 'bKash, Nagad ও Rocket মার্চেন্ট নম্বর আপডেট করা হয়েছে।',
          timer: 1800,
          showConfirmButton: false,
        });
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'সংরক্ষণ করা যায়নি।' });
      }
    } catch {
      void Swal.fire({ icon: 'error', title: 'ত্রুটি', text: 'সার্ভারের সাথে সংযোগ ব্যর্থ।' });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleImportAndMatch() {
    if (parsedPreview.length === 0) {
      void Swal.fire({
        icon: 'warning',
        title: 'বৈধ SMS বা CSV পাওয়া যায়নি',
        text: 'অনুগ্রহ করে bKash, Nagad বা Rocket পেমেন্ট SMS অথবা CSV লাইন পেস্ট করুন।',
      });
      return;
    }
    setImporting(true);
    try {
      const res = await fetch('/api/admin/mfs-statements/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: smsText }),
      });
      const json = (await res.json()) as {
        status?: string;
        added?: number;
        skipped?: number;
        matchedCount?: number;
        statements?: MfsStatementRecord[];
        message?: string;
      };
      if (res.ok && json.status === 'success') {
        if (Array.isArray(json.statements)) setStatements(json.statements);
        setSmsText('');
        onRefreshDashboard();
        void Swal.fire({
          icon: 'success',
          title: 'ইমপোর্ট ও অটো-ভেরিফাই সম্পন্ন',
          text: `নতুন এন্ট্রি: ${json.added || 0}টি · ডুপ্লিকেট বাদ: ${json.skipped || 0}টি · অটো-ম্যাচ ও রিসিট ইস্যু: ${json.matchedCount || 0}টি।`,
        });
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'ইমপোর্ট করা যায়নি।' });
      }
    } catch {
      void Swal.fire({ icon: 'error', title: 'ত্রুটি', text: 'সার্ভারের সাথে সংযোগ ব্যর্থ।' });
    } finally {
      setImporting(false);
    }
  }

  async function handleRunAutoMatch() {
    setMatching(true);
    try {
      const res = await fetch('/api/admin/payments/auto-match', {
        method: 'POST',
        headers: authHeaders,
      });
      const json = (await res.json()) as { status?: string; matchedCount?: number };
      if (res.ok && json.status === 'success') {
        await loadData();
        onRefreshDashboard();
        void Swal.fire({
          icon: 'info',
          title: 'অটো-ম্যাচ সম্পন্ন',
          text: `${json.matchedCount || 0}টি অপেক্ষমাণ পেমেন্ট যাচাই ও রিসিট ইস্যু হয়েছে।`,
        });
      }
    } catch {
      void Swal.fire({ icon: 'error', title: 'ত্রুটি', text: 'সার্ভারের সাথে সংযোগ ব্যর্থ।' });
    } finally {
      setMatching(false);
    }
  }

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/mfs-sms` : '/api/webhooks/mfs-sms';

  return (
    <div className="space-y-5">
      {/* Live Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(['bKash', 'Nagad', 'Rocket'] as MfsProvider[]).map((prov) => {
          const meta = MFS_PROVIDER_META[prov];
          const isLive = liveApi[prov];
          const num =
            prov === 'bKash'
              ? config.bKashNumber
              : prov === 'Nagad'
                ? config.nagadNumber
                : config.rocketNumber;
          return (
            <div
              key={prov}
              className="rounded-xl border p-4 bg-white space-y-1.5"
              style={{ borderColor: `${meta.brandColor}40` }}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-extrabold text-sm text-[var(--ink)]">
                  <span
                    className="w-7 h-7 rounded-md text-white text-[10px] font-black grid place-items-center"
                    style={{ backgroundColor: meta.brandColor }}
                  >
                    {meta.shortCode}
                  </span>
                  {meta.labelEn} ({meta.labelBn})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isLive
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {isLive ? 'Live API সক্রিয়' : 'SMS/স্টেটমেন্ট মোড'}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)] tabular-nums">
                মার্চেন্ট নম্বর: <strong className="text-[var(--ink)]">{num || 'সেট করা হয়নি'}</strong>
              </p>
            </div>
          );
        })}
      </div>

      {/* Public Display Merchant Numbers Config */}
      <section className="rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[var(--green-900)]">
              অফিসিয়াল মার্চেন্ট নম্বর সেটিংস (প্রদর্শনের জন্য)
            </h4>
            <p className="text-xs text-[var(--muted)]">
              এগুলো শুধুমাত্র শিক্ষার্থীদের ফি প্রেরণের নম্বর হিসেবে দেখাবে। গোপন API কী শুধুমাত্র সার্ভারের Secrets / Environment Variables-এ নিরাপদে রাখতে হবে।
            </p>
          </div>
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void handleSaveConfig()}
            className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
          >
            {savingConfig ? 'সংরক্ষণ হচ্ছে...' : 'নম্বর সংরক্ষণ করুন'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              { key: 'bKash', numField: 'bKashNumber', typeField: 'bKashAccountType' },
              { key: 'Nagad', numField: 'nagadNumber', typeField: 'nagadAccountType' },
              { key: 'Rocket', numField: 'rocketNumber', typeField: 'rocketAccountType' },
            ] as const
          ).map(({ key, numField, typeField }) => (
            <div key={key} className="border border-[var(--line)] rounded-lg p-3 space-y-2 bg-[#fafbf9]">
              <label className="block text-xs font-extrabold text-[var(--ink)]">
                {MFS_PROVIDER_META[key].labelEn} ({MFS_PROVIDER_META[key].labelBn})
              </label>
              <input
                type="tel"
                maxLength={11}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-[var(--line)] bg-white text-xs font-bold tabular-nums"
                value={config[numField]}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    [numField]: e.target.value.replace(/\D/g, '').slice(0, 11),
                  }))
                }
              />
              <select
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-semibold"
                value={config[typeField]}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    [typeField]: e.target.value === 'Personal' ? 'Personal' : 'Merchant',
                  }))
                }
              >
                <option value="Merchant">Merchant (পেমেন্ট)</option>
                <option value="Personal">Personal (সেন্ড মানি)</option>
              </select>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[#f8faf9] px-3 py-2 text-[11px] text-[var(--muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            SMS ওয়েবহুক URL:{' '}
            <code className="font-bold text-[var(--green-900)]">{webhookUrl}</code>
          </span>
          <span className="font-bold">
            {webhookConfigured ? 'ওয়েবহুক সিক্রেট সক্রিয় ✓' : 'সার্ভারে MFS_WEBHOOK_SECRET কনফিগার করা হয়নি'}
          </span>
        </div>
      </section>

      {/* SMS / Statement Bulk Importer & Automated Receipt Matcher */}
      <section className="rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[var(--green-900)]">
              bKash / Nagad / Rocket SMS বা স্টেটমেন্ট অটো-ম্যাচার
            </h4>
            <p className="text-xs text-[var(--muted)]">
              একাধিক পেমেন্ট SMS অথবা CSV লাইন (<code>bKash,BK261210A41,500,017...,DBP-101</code>) পেস্ট করলে স্বয়ংক্রিয়ভাবে অপেক্ষমাণ পেমেন্ট যাচাই ও QR রিসিট ইস্যু হবে।
            </p>
          </div>
          <button
            type="button"
            disabled={matching}
            onClick={() => void handleRunAutoMatch()}
            className="px-3.5 py-2 rounded-xl border border-[var(--green-900)] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {matching ? 'ম্যাচ হচ্ছে...' : 'পেন্ডিং পেমেন্ট অটো-ম্যাচ'}
          </button>
        </div>

        <textarea
          rows={5}
          placeholder={`উদাহরণ:\nYou have received Tk 500.00 from 01712345678. Ref DBP-101. TrxID BK9X24LM88\nNagad,NG261212B82,500,01812345678,ELW-103`}
          className="w-full p-3 rounded-xl border border-[var(--line)] text-xs font-mono leading-relaxed"
          value={smsText}
          onChange={(e) => setSmsText(e.target.value)}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
            শনাক্তকৃত বৈধ লেনদেন: <strong className="text-[var(--green-900)]">{parsedPreview.length}টি</strong>
          </p>
          <button
            type="button"
            disabled={importing || parsedPreview.length === 0}
            onClick={() => void handleImportAndMatch()}
            className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
          >
            {importing ? 'ইমপোর্ট ও যাচাই চলছে...' : 'ইমপোর্ট ও অটো-ভেরিফাই করুন'}
          </button>
        </div>
      </section>

      {/* Imported / Webhook Statement Feed Table */}
      <section className="rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold text-[var(--green-900)]">
            যাচাইকৃত SMS / স্টেটমেন্ট ফিড ({statements.length})
          </h4>
        </div>

        {loading ? (
          <p className="text-xs text-[var(--muted)] py-4">লোড হচ্ছে...</p>
        ) : statements.length === 0 ? (
          <p className="text-xs text-[var(--muted)] py-6 text-center border border-dashed border-[var(--line)] rounded-xl">
            এখনো কোনো মার্চেন্ট SMS বা স্টেটমেন্ট এন্ট্রি ইমপোর্ট করা হয়নি।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3">মাধ্যম</th>
                  <th className="py-2 pr-3">TrxID</th>
                  <th className="py-2 pr-3">পরিমাণ</th>
                  <th className="py-2 pr-3">প্রেরক</th>
                  <th className="py-2 pr-3">উৎস</th>
                  <th className="py-2">ম্যাচ স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {statements.slice(0, 40).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-bold">{s.provider}</td>
                    <td className="py-2 pr-3 font-extrabold text-[var(--green-900)]">{s.trxId}</td>
                    <td className="py-2 pr-3 font-bold">৳{s.amount}</td>
                    <td className="py-2 pr-3">{s.senderMobile || '—'}</td>
                    <td className="py-2 pr-3">
                      {s.source === 'webhook' ? 'ওয়েবহুক' : 'ইমপোর্ট'}
                    </td>
                    <td className="py-2">
                      {s.claimedByReceiptNo ? (
                        <span className="font-bold text-emerald-700">
                          ম্যাচকৃত ({s.claimedByReceiptNo})
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">ম্যাচের অপেক্ষায়</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
