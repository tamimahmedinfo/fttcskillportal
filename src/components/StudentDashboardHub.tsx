import { useCallback, useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { CourseResultTranscriptModal } from './CourseResultTranscriptModal';
import { MoneyReceiptModal } from './MoneyReceiptModal';
import { PortalLoader } from './PortalLoader';
import { getStudentAuthToken } from '../hooks/useStudentSession';
import type {
  PaymentRecord,
  SiteSettings,
  StudentMarkRecord,
  StudentProfileActivityResponse,
} from '../types';

interface StudentDashboardHubProps {
  settings: SiteSettings;
  onNavigate: (path: string) => void;
}

export function StudentDashboardHub({ settings, onNavigate }: StudentDashboardHubProps) {
  const [data, setData] = useState<StudentProfileActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'overview' | 'routine' | 'finance' | 'results' | 'feedback'>('overview');
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [transcript, setTranscript] = useState<StudentMarkRecord | null>(null);

  // Duplicate certificate request form
  const [dupCertNo, setDupCertNo] = useState('');
  const [dupReason, setDupReason] = useState('');
  const [submittingDup, setSubmittingDup] = useState(false);

  // Feedback / Complaint form
  const [fbCat, setFbCat] = useState<'মতামত / ফিডব্যাক' | 'অভিযোগ'>('মতামত / ফিডব্যাক');
  const [fbRating, setFbRating] = useState(5);
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  const fetchHub = useCallback(async () => {
    const token = getStudentAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/student/profile', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as StudentProfileActivityResponse;
        setData(json);
        if (json.certificates && json.certificates.length > 0 && !dupCertNo) {
          setDupCertNo(json.certificates[0].certNo);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [dupCertNo]);

  useEffect(() => {
    void fetchHub();
  }, [fetchHub]);

  async function submitDuplicateCert(e: React.FormEvent) {
    e.preventDefault();
    const token = getStudentAuthToken();
    if (!token) return;
    setSubmittingDup(true);
    try {
      const res = await fetch('/api/student/cert-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ certNo: dupCertNo, reason: dupReason }),
      });
      const json = (await res.json()) as { status: string; message?: string };
      if (res.ok && json.status === 'success') {
        setDupReason('');
        void Swal.fire({ icon: 'success', title: 'ডুপ্লিকেট সনদের আবেদন জমা হয়েছে', timer: 1400, showConfirmButton: false });
        void fetchHub();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'আবেদন জমা দেওয়া যায়নি।' });
      }
    } finally {
      setSubmittingDup(false);
    }
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    const token = getStudentAuthToken();
    if (!token) return;
    setSubmittingFb(true);
    try {
      const res = await fetch('/api/student/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          category: fbCat,
          rating: fbCat === 'মতামত / ফিডব্যাক' ? fbRating : undefined,
          subject: fbSubject,
          message: fbMessage,
        }),
      });
      const json = (await res.json()) as { status: string; message?: string };
      if (res.ok && json.status === 'success') {
        setFbSubject('');
        setFbMessage('');
        void Swal.fire({ icon: 'success', title: 'আপনার বার্তা জমা হয়েছে', timer: 1400, showConfirmButton: false });
        void fetchHub();
      } else {
        void Swal.fire({ icon: 'error', title: 'ব্যর্থ', text: json.message || 'জমা দেওয়া যায়নি।' });
      }
    } finally {
      setSubmittingFb(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-[var(--line)] rounded-2xl">
        <PortalLoader
          mode="section"
          label="ড্যাশবোর্ড তথ্য লোড হচ্ছে..."
          emblemUrl={settings.faviconUrl || settings.govtSealUrl}
          instituteName={settings.instituteNameBn}
        />
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const att = data.attendanceSummary || {
    totalSessions: 0,
    presentCount: 0,
    absentCount: 0,
    lateCount: 0,
    percentage: 0,
    recentRecords: [],
  };
  const due = data.dueSummary || {
    totalCourseFee: 0,
    totalWaiver: 0,
    totalPaid: 0,
    totalRefunded: 0,
    dueAmount: 0,
  };
  const routines = data.routines || [];
  const exams = data.exams || [];
  const notices = data.notices || [];
  const events = data.events || [];
  const courseResults = data.courseResults || [];
  const admissionResults = data.admissionResults || [];
  const scholarships = data.scholarships || [];
  const certRequests = data.certRequests || [];
  const feedbackList = data.feedback || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 bg-white border border-[var(--line)] p-1.5 rounded-xl w-fit">
        {(
          [
            { id: 'overview', label: 'ওভারভিউ ও নোটিশ' },
            { id: 'routine', label: `ক্লাস রুটিন ও পরীক্ষা (${routines.length + exams.length})` },
            { id: 'finance', label: `ফি, বকেয়া ও রিসিট (${data.payments.length})` },
            { id: 'results', label: `উপস্থিতি, ফলাফল ও সনদ` },
            { id: 'feedback', label: `মতামত ও অভিযোগ (${feedbackList.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-2 rounded-lg text-xs font-bold border-0 cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-[var(--green-900)] text-white' : 'bg-transparent text-[var(--ink)] hover:bg-[#f1f7f5]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[var(--line)] rounded-2xl p-4">
              <p className="text-xs text-[var(--muted)] font-semibold">উপস্থিতির হার</p>
              <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">{att.percentage}%</p>
              <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">{att.presentCount + att.lateCount}/{att.totalSessions} ক্লাস</p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-2xl p-4">
              <p className="text-xs text-[var(--muted)] font-semibold">মোট পরিশোধিত ফি</p>
              <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">৳{due.totalPaid}</p>
              <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">ছাড়/বৃত্তি: ৳{due.totalWaiver}</p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-2xl p-4">
              <p className="text-xs text-[var(--muted)] font-semibold">বকেয়া ফি</p>
              <p className={`text-2xl font-extrabold tabular-nums mt-1 ${due.dueAmount > 0 ? 'text-red-600' : 'text-[var(--ok)]'}`}>
                ৳{due.dueAmount}
              </p>
              <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">মোট নির্ধারিত: ৳{due.totalCourseFee}</p>
            </div>
            <div className="bg-white border border-[var(--line)] rounded-2xl p-4">
              <p className="text-xs text-[var(--muted)] font-semibold">সনদ ও ফলাফল</p>
              <p className="text-2xl font-extrabold text-blue-700 tabular-nums mt-1">{data.certificates.length}</p>
              <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">প্রকাশিত ফলাফল: {courseResults.length + admissionResults.length}</p>
            </div>
          </div>

          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--green-900)]">নোটিশ বোর্ড ও ঘোষণা</h3>
              <button
                type="button"
                onClick={() => onNavigate('/support?tab=ticket')}
                className="text-xs font-bold text-[var(--green-700)] bg-transparent border-0 cursor-pointer hover:underline"
              >
                হেল্পডেস্ক সহায়তা →
              </button>
            </div>
            {notices.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">কোনো সাম্প্রতিক নোটিশ নেই।</p>
            ) : (
              <div className="divide-y divide-[#eef1ec]">
                {notices.slice(0, 6).map((n) => (
                  <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {n.emergency && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-800">
                          জরুরি
                        </span>
                      )}
                      {n.important && !n.emergency && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          গুরুত্বপূর্ণ
                        </span>
                      )}
                      {n.targetType && n.targetType !== 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                          {n.targetType === 'course' ? 'আপনার কোর্স' : n.targetType === 'batch' ? 'আপনার ব্যাচ' : 'ব্যক্তিগত'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[var(--ink)]">{n.text}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
                      <span>
                        {(() => {
                          if (!n.createdAt) return '';
                          const d = new Date(n.createdAt);
                          return Number.isNaN(d.getTime()) ? n.createdAt : d.toLocaleDateString('bn-BD');
                        })()}
                      </span>
                      {n.attachmentName && n.attachmentData && (
                        <a
                          href={n.attachmentData}
                          download={n.attachmentName}
                          className="font-bold text-sky-700 hover:underline inline-flex items-center gap-1"
                        >
                          <i className="bi bi-paperclip" aria-hidden="true"></i> {n.attachmentName}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">গুরুত্বপূর্ণ ইভেন্ট ক্যালেন্ডার</h3>
            {events.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">কোনো আসন্ন ইভেন্ট নির্ধারিত নেই।</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {events.slice(0, 6).map((ev) => (
                  <div key={ev.id} className="p-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-[var(--green-900)] border border-[var(--line)]">
                        {ev.category}
                      </span>
                      <span className="text-[11px] font-bold text-[var(--green-800)] tabular-nums">{ev.eventDate}</span>
                    </div>
                    <p className="text-xs font-extrabold text-[var(--ink)]">{ev.title}</p>
                    {(ev.eventTime || ev.location) && (
                      <p className="text-[11px] text-[var(--muted)]">{[ev.eventTime, ev.location].filter(Boolean).join(' · ')}</p>
                    )}
                    {ev.description && <p className="text-[11px] text-[#374151]">{ev.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'routine' && (
        <div className="grid xl:grid-cols-2 gap-4">
          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">সাপ্তাহিক ক্লাস রুটিন</h3>
            {routines.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">এখনো কোনো রুটিন প্রকাশিত হয়নি।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2">বার ও সময়</th>
                    <th className="py-2 px-2">বিষয়</th>
                    <th className="py-2 pl-2">রুম / প্রশিক্ষক</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {routines.map((rt) => (
                    <tr key={rt.id}>
                      <td className="py-2 pr-2 font-bold tabular-nums whitespace-nowrap">{rt.dayOfWeek}<br /><span className="text-[var(--muted)] font-normal">{rt.startTime}–{rt.endTime}</span></td>
                      <td className="py-2 px-2 font-semibold">{rt.subject}<br /><span className="text-[11px] text-[var(--muted)]">{rt.courseName}</span></td>
                      <td className="py-2 pl-2 text-[var(--muted)]">{rt.room || '—'}<br />{rt.instructorName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">পরীক্ষার সময়সূচি</h3>
            {exams.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">কোনো আসন্ন পরীক্ষার সময়সূচি নেই।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-2">তারিখ ও সময়</th>
                    <th className="py-2 px-2">পরীক্ষা ও ধরন</th>
                    <th className="py-2 pl-2">রুম / নম্বর</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {exams.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2 pr-2 font-bold tabular-nums whitespace-nowrap">{ex.examDate}<br /><span className="text-[var(--muted)] font-normal">{ex.startTime}–{ex.endTime}</span></td>
                      <td className="py-2 px-2 font-semibold">{ex.title}<br /><span className="text-[11px] text-[var(--muted)]">{ex.examType} · {ex.courseName}</span></td>
                      <td className="py-2 pl-2 tabular-nums">{ex.room || '—'}<br /><span className="text-[var(--muted)]">{ex.totalMarks} নম্বর</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {subTab === 'finance' && (
        <div className="space-y-4">
          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div><span className="text-[var(--muted)] block">মোট কোর্স ফি</span><strong className="text-base tabular-nums">৳{due.totalCourseFee}</strong></div>
            <div><span className="text-[var(--muted)] block">বৃত্তি / ছাড়</span><strong className="text-base text-blue-700 tabular-nums">৳{due.totalWaiver}</strong></div>
            <div><span className="text-[var(--muted)] block">পরিশোধিত</span><strong className="text-base text-[var(--ok)] tabular-nums">৳{due.totalPaid}</strong></div>
            <div><span className="text-[var(--muted)] block">অবশিষ্ট বকেয়া</span><strong className={`text-base tabular-nums ${due.dueAmount > 0 ? 'text-red-600' : 'text-[var(--ok)]'}`}>৳{due.dueAmount}</strong></div>
          </div>

          {scholarships.length > 0 && (
            <div className="bg-[#f4fbf7] border border-[#b6dfc7] rounded-2xl p-4 text-xs space-y-1">
              <strong className="text-[var(--green-900)]">অনুমোদিত বৃত্তি / ফি মওকুফ:</strong>
              {scholarships.map((s) => (
                <p key={s.id}>{s.type}: <strong>৳{s.calculatedAmount}</strong> — {s.reason}</p>
              ))}
            </div>
          )}

          <div className="bg-white border border-[var(--line)] rounded-2xl p-5 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-[var(--green-900)] mb-3">পেমেন্ট ইতিহাস ও মানি রিসিট</h3>
            {data.payments.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-4">কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2 pr-3">TrxID</th>
                    <th className="py-2 px-3">কোর্স ও মাধ্যম</th>
                    <th className="py-2 px-3">পরিমাণ</th>
                    <th className="py-2 px-3">অবস্থা</th>
                    <th className="py-2 pl-3 text-right">রিসিট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {data.payments.map((p) => (
                    <tr key={p.trxId}>
                      <td className="py-2.5 pr-3 font-bold tabular-nums">{p.trxId}</td>
                      <td className="py-2.5 px-3">{p.courseName} · {p.providerName || p.method}</td>
                      <td className="py-2.5 px-3 font-extrabold tabular-nums">৳{p.amount}</td>
                      <td className="py-2.5 px-3 font-bold">{p.status}{p.refundStatus === 'refunded' ? ' (রিফান্ড)' : ''}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(p)}
                          className="px-3 py-1 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer"
                        >
                          রিসিট / PDF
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

      {subTab === 'results' && (
        <div className="space-y-4">
          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">উপস্থিতির রিপোর্ট ({att.percentage}%)</h3>
            <div className="h-3 bg-[#eef1ec] rounded-full overflow-hidden">
              <div className="h-full bg-[linear-gradient(90deg,#059669,#14b8a6)] rounded-full transition-all" style={{ width: `${Math.min(100, att.percentage)}%` }} />
            </div>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              উপস্থিত: <strong>{att.presentCount}</strong> · বিলম্ব: <strong>{att.lateCount}</strong> · অনুপস্থিত: <strong>{att.absentCount}</strong>
            </p>
          </section>

          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">প্রকাশিত পরীক্ষার ফলাফল</h3>
            {courseResults.length === 0 && admissionResults.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">এখনো কোনো ফলাফল প্রকাশিত হয়নি।</p>
            ) : (
              <div className="space-y-2.5">
                {admissionResults.map((ar) => (
                  <div key={ar.id} className="border border-[var(--line)] bg-[var(--paper)] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong>ভর্তি পরীক্ষা: {ar.courseName}</strong>
                      <p className="text-[var(--muted)] tabular-nums">রোল: {ar.applicantRef} · মোট: {ar.totalScore} · {ar.resultStatus}</p>
                    </div>
                  </div>
                ))}
                {courseResults.map((cr) => (
                  <div key={cr.id} className="border border-[#c5dfd2] bg-[#f8fcfa] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong>কোর্স মূল্যায়ন: {cr.courseName}</strong>
                      <p className="text-[var(--muted)] tabular-nums">রোল: {cr.traineeRef} · মোট: {cr.totalMarks}/100 · গ্রেড: {cr.grade}</p>
                    </div>
                    <button type="button" onClick={() => setTranscript(cr)} className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white font-bold border-0 cursor-pointer">
                      নম্বরপত্র / PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">ডুপ্লিকেট সনদপত্রের আবেদন</h3>
            <form onSubmit={(e) => void submitDuplicateCert(e)} className="grid sm:grid-cols-[1fr_1.5fr_auto] gap-2.5">
              <input className="form-control text-xs" required placeholder="সনদ নম্বর (যেমন: TTC-RMU-...)" value={dupCertNo} onChange={(e) => setDupCertNo(e.target.value)} />
              <input className="form-control text-xs" required placeholder="আবেদনের কারণ (হারিয়ে গেছে / নষ্ট হয়েছে)" value={dupReason} onChange={(e) => setDupReason(e.target.value)} />
              <button type="submit" disabled={submittingDup} className="btn-submit-main px-4 py-2 text-xs whitespace-nowrap">
                {submittingDup ? 'পাঠানো হচ্ছে...' : 'আবেদন করুন'}
              </button>
            </form>
            {certRequests.length > 0 && (
              <div className="divide-y divide-[#eef1ec] text-xs pt-2">
                {certRequests.map((r) => (
                  <div key={r.id} className="py-2 flex justify-between gap-2">
                    <span><strong>{r.certNo}</strong> — {r.reason}</span>
                    <span className="font-bold text-[var(--green-900)]">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'feedback' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void submitFeedback(e)} className="bg-white border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--green-900)]">মতামত, ফিডব্যাক অথবা অভিযোগ জমা দিন</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <select className="form-select text-xs" value={fbCat} onChange={(e) => setFbCat(e.target.value as 'মতামত / ফিডব্যাক' | 'অভিযোগ')}>
                <option value="মতামত / ফিডব্যাক">মতামত / ফিডব্যাক</option>
                <option value="অভিযোগ">অনলাইন অভিযোগ</option>
              </select>
              {fbCat === 'মতামত / ফিডব্যাক' && (
                <select className="form-select text-xs" value={fbRating} onChange={(e) => setFbRating(Number(e.target.value))}>
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>রেটিং: {'★'.repeat(n)} ({n}/5)</option>)}
                </select>
              )}
            </div>
            <input className="form-control text-xs" required placeholder="বিষয়" value={fbSubject} onChange={(e) => setFbSubject(e.target.value)} />
            <textarea className="form-control text-xs" required rows={3} placeholder="বিস্তারিত লিখুন..." value={fbMessage} onChange={(e) => setFbMessage(e.target.value)} />
            <button type="submit" disabled={submittingFb} className="btn-submit-main w-auto px-6 py-2.5 text-xs">
              {submittingFb ? 'জমা হচ্ছে...' : 'জমা দিন'}
            </button>
          </form>

          {feedbackList.length > 0 && (
            <div className="space-y-2.5">
              {feedbackList.map((f) => (
                <div key={f.id} className="bg-white border border-[var(--line)] rounded-2xl p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <strong>{f.subject} ({f.category})</strong>
                    <span className="font-bold text-[var(--green-700)]">{f.status}</span>
                  </div>
                  <p className="text-[#4b5563]">{f.message}</p>
                  {f.adminReply && (
                    <p className="bg-[#f4fbf7] border border-[#c5dfd2] rounded-lg p-2.5 text-[var(--green-900)]">
                      <strong>অ্যাডমিনের উত্তর:</strong> {f.adminReply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {receiptPayment && (
        <MoneyReceiptModal payment={receiptPayment} settings={settings} onClose={() => setReceiptPayment(null)} />
      )}
      {transcript && (
        <CourseResultTranscriptModal record={transcript} settings={settings} onClose={() => setTranscript(null)} />
      )}
    </div>
  );
}
