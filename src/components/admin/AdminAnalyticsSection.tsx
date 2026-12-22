import { useMemo, useState } from 'react';
import { CourseEnrollmentTrendsChart } from './CourseEnrollmentTrendsChart';
import type {
  AdmissionBatch,
  ApplicationRecord,
  AttendanceSessionRecord,
  CertificateRecord,
  CourseItem,
  FacultyMember,
  JobApplication,
  JobPosting,
  SupportTicket,
} from '../../types';

interface AdminAnalyticsSectionProps {
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  attendanceLogs: AttendanceSessionRecord[];
  certificates: CertificateRecord[];
  faculty: FacultyMember[];
  jobs: JobPosting[];
  jobApplications: JobApplication[];
  tickets: SupportTicket[];
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

function matchesBatch(app: ApplicationRecord, batch: AdmissionBatch): boolean {
  if (app.batchId && app.batchId === batch.id) return true;
  if (!app.batchId && app.batch && app.batch === batch.title) return true;
  if (!app.batchId && !app.batch && app.courseId === batch.courseId) return true;
  return false;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function AdminAnalyticsSection({
  applications,
  courses,
  batches,
  attendanceLogs,
  certificates,
  faculty,
  jobs,
  jobApplications,
  tickets,
  onDownloadCsv,
}: AdminAnalyticsSectionProps) {
  const [courseFilter, setCourseFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');

  const scopedApps = useMemo(() => {
    const chosenBatch = batches.find((b) => b.id === batchFilter);
    return applications.filter((a) => {
      if (courseFilter !== 'all' && a.courseId !== courseFilter) return false;
      if (chosenBatch && !matchesBatch(a, chosenBatch)) return false;
      return true;
    });
  }, [applications, batches, courseFilter, batchFilter]);

  const totalApps = scopedApps.length;
  const selectedApps = scopedApps.filter((a) => a.appStatus === 'নির্বাচিত').length;

  const genderBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of scopedApps) {
      const g = (a.gender || 'উল্লেখ নেই').trim();
      map.set(g, (map.get(g) || 0) + 1);
    }
    return Array.from(map.entries()).sort((x, y) => y[1] - x[1]);
  }, [scopedApps]);

  const ageBreakdown = useMemo(() => {
    const buckets: Record<string, number> = {
      '১৮ বছরের নিচে': 0,
      '১৮–২৫ বছর': 0,
      '২৬–৩০ বছর': 0,
      '৩১–৪০ বছর': 0,
      '৪০+ বছর': 0,
      'উল্লেখ নেই': 0,
    };
    const nowYear = new Date().getFullYear();
    for (const a of scopedApps) {
      const m = String(a.dob || '').match(/^(\d{4})/);
      if (!m) {
        buckets['উল্লেখ নেই'] += 1;
        continue;
      }
      const age = nowYear - Number(m[1]);
      if (age < 18) buckets['১৮ বছরের নিচে'] += 1;
      else if (age <= 25) buckets['১৮–২৫ বছর'] += 1;
      else if (age <= 30) buckets['২৬–৩০ বছর'] += 1;
      else if (age <= 40) buckets['৩১–৪০ বছর'] += 1;
      else buckets['৪০+ বছর'] += 1;
    }
    return Object.entries(buckets);
  }, [scopedApps]);

  const monthlyBreakdown = useMemo(() => {
    const map = new Map<string, { apps: number; selected: number }>();
    for (const a of scopedApps) {
      const m = String(a.timestamp || '').slice(0, 7) || 'অজানা';
      const cur = map.get(m) || { apps: 0, selected: 0 };
      cur.apps += 1;
      if (a.appStatus === 'নির্বাচিত') cur.selected += 1;
      map.set(m, cur);
    }
    return Array.from(map.entries()).sort((x, y) => y[0].localeCompare(x[0])).slice(0, 12);
  }, [scopedApps]);

  const yearlyBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of scopedApps) {
      const y = String(a.timestamp || '').slice(0, 4) || 'অজানা';
      map.set(y, (map.get(y) || 0) + 1);
    }
    return Array.from(map.entries()).sort((x, y) => y[0].localeCompare(x[0]));
  }, [scopedApps]);

  const exportExcelReport = () => {
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const safeCell = (v: unknown) => {
      const s = String(v ?? '');
      return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    };
    const rowsHtml = scopedApps
      .map(
        (a) =>
          `<tr><td>${esc(safeCell(a.ref))}</td><td>${esc(safeCell(a.nameBn))}</td><td>${esc(safeCell(a.gender || '—'))}</td><td>${esc(safeCell(a.dob || '—'))}</td><td>${esc(safeCell(a.courseName || '—'))}</td><td>${esc(safeCell(a.batch || '—'))}</td><td>${esc(safeCell(a.appStatus))}</td><td>${esc(safeCell(a.timestamp?.slice(0, 10) || '—'))}</td></tr>`
      )
      .join('');
    const html = `<html><head><meta charset="utf-8" /></head><body><table border="1"><thead><tr><th>রোল</th><th>নাম</th><th>লিঙ্গ</th><th>জন্ম তারিখ</th><th>কোর্স</th><th>ব্যাচ</th><th>অবস্থা</th><th>তারিখ</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fenchuganj_ttc_report_${new Date().toISOString().slice(0, 10)}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const trainingApps = scopedApps.filter((a) => a.traineeStatus === 'প্রশিক্ষণরত').length;
  const graduatedApps = scopedApps.filter(
    (a) => a.traineeStatus === 'উত্তীর্ণ ও সনদপ্রাপ্ত' || a.traineeStatus === 'চাকরিতে নিযুক্ত'
  ).length;
  const placedApps = scopedApps.filter((a) => a.traineeStatus === 'চাকরিতে নিযুক্ত').length;

  const activeCerts = certificates.filter((c) => c.status === 'সক্রিয়').length;
  const resolvedTickets = tickets.filter(
    (t) => t.status === 'সমাধানকৃত' || t.status === 'বন্ধ'
  ).length;
  const activeFacultyCount = faculty.filter((f) => f.status === 'কর্মরত').length;

  // Funnel stages
  const funnelStages = [
    { label: 'মোট ভর্তি আবেদন', count: totalApps, color: '#0c3b2e' },
    { label: 'নির্বাচিত প্রার্থী', count: selectedApps, color: '#14634a' },
    { label: 'বর্তমানে প্রশিক্ষণরত', count: trainingApps, color: '#d99a0b' },
    { label: 'উত্তীর্ণ ও সনদপ্রাপ্ত (মোট)', count: graduatedApps, color: '#157347' },
    { label: 'চাকরিতে নিযুক্ত (প্লেসমেন্ট)', count: placedApps, color: '#0f5132' },
  ];

  // Trade-wise demand vs seat capacity
  const tradeStats = useMemo(() => {
    return courses.map((course) => {
      const cApps = scopedApps.filter(
        (a) => a.courseId === course.id || a.courseName === course.titleBn
      );
      const cSelected = cApps.filter((a) => a.appStatus === 'নির্বাচিত').length;
      const cCerts = certificates.filter((c) => c.courseName === course.titleBn).length;
      const cFaculty = faculty.filter(
        (f) => f.courseId === course.id || f.department === course.titleBn
      ).length;
      return {
        id: course.id,
        titleBn: course.titleBn,
        codePrefix: course.codePrefix,
        seats: course.seats,
        applied: cApps.length,
        selected: cSelected,
        certs: cCerts,
        facultyCount: cFaculty,
        fillPct: pct(cSelected, course.seats),
      };
    });
  }, [courses, scopedApps, certificates, faculty]);

  // Batch attendance & seat utilization
  const batchStats = useMemo(() => {
    return batches
      .filter((b) => (courseFilter === 'all' ? true : b.courseId === courseFilter))
      .map((b) => {
        const bApps = applications.filter((a) => matchesBatch(a, b));
        const bSelected = bApps.filter((a) => a.appStatus === 'নির্বাচিত');
        const sessions = attendanceLogs.filter((l) => l.batchId === b.id);
        let avgAttendancePct = 0;
        if (sessions.length > 0 && bSelected.length > 0) {
          const sumRates = sessions.reduce(
            (acc, s) => acc + Math.min(100, pct(s.presentRefs.length, bSelected.length)),
            0
          );
          avgAttendancePct = Math.round(sumRates / sessions.length);
        }
        const bCerts = certificates.filter((c) => c.batchTitle === b.title).length;
        return {
          id: b.id,
          batchCode: b.batchCode,
          title: b.title,
          courseName: b.courseName,
          status: b.status,
          seats: b.seats,
          applied: bApps.length,
          selected: bSelected.length,
          sessionCount: sessions.length,
          avgAttendancePct,
          certsIssued: bCerts,
        };
      });
  }, [batches, applications, attendanceLogs, certificates, courseFilter]);

  // Geographic & demographic distributions
  const upazilaCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of scopedApps) {
      const key = a.upazila || a.district || 'অন্যান্য';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [scopedApps]);

  const eduCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of scopedApps) {
      const key = a.edu || 'উল্লেখ নেই';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [scopedApps]);

  const shiftStats = useMemo(() => {
    let morning = 0;
    let afternoon = 0;
    for (const a of scopedApps) {
      if ((a.shift || '').includes('বিকাল')) afternoon++;
      else morning++;
    }
    return { morning, afternoon };
  }, [scopedApps]);

  const jobStatusBreakdown = useMemo(() => {
    const statuses: JobApplication['status'][] = [
      'আবেদন গৃহীত',
      'শর্টলিস্টেড',
      'সাক্ষাৎকার',
      'নিয়োগপ্রাপ্ত',
      'বাতিল',
    ];
    return statuses.map((st) => ({
      status: st,
      count: jobApplications.filter((ja) => ja.status === st).length,
    }));
  }, [jobApplications]);

  const ticketCategoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tickets) {
      map.set(t.category, (map.get(t.category) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [tickets]);

  const totalVacancies = jobs.filter((j) => j.active).reduce((acc, j) => acc + (j.vacancies || 0), 0);

  return (
    <div className="space-y-5">
      {/* Filter & Export Toolbar */}
      <section className="card-box flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="card-heading">টিটিসি অপারেশনস ও প্রশিক্ষণ অ্যানালিটিক্স</h2>
          <p className="text-xs text-[var(--muted)]">
            ভর্তি আবেদন, ট্রেড সক্ষমতা, ক্লাস হাজিরা, সনদ, কর্মসংস্থান ও হেল্পডেস্ক পারফরম্যান্স
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="ট্রেড ফিল্টার"
            className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-2 text-xs font-bold"
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setBatchFilter('all');
            }}
          >
            <option value="all">সকল ট্রেড / কোর্স</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titleBn}
              </option>
            ))}
          </select>

          <select
            aria-label="ব্যাচ ফিল্টার"
            className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-2 text-xs font-bold"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
          >
            <option value="all">সকল ব্যাচ</option>
            {batches
              .filter((b) => courseFilter === 'all' || b.courseId === courseFilter)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.batchCode})
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={() =>
              onDownloadCsv(
                'fenchuganjttc-trade-analytics.csv',
                ['Course Code', 'Course Name', 'Seats', 'Applied', 'Selected', 'Fill %', 'Certificates', 'Faculty'],
                tradeStats.map((t) => [
                  t.codePrefix,
                  t.titleBn,
                  t.seats,
                  t.applied,
                  t.selected,
                  `${t.fillPct}%`,
                  t.certs,
                  t.facultyCount,
                ])
              )
            }
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
          >
            <i className="bi bi-filetype-csv" aria-hidden="true"></i>
            <span>রিপোর্ট CSV</span>
          </button>
        </div>
      </section>

      {/* Top 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">নির্বাচন অনুপাত (Selection Rate)</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {pct(selectedApps, totalApps)}%
          </p>
          <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
            {selectedApps} / {totalApps} আবেদনকারী
          </p>
        </div>

        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">ইস্যুকৃত সক্রিয় সনদ</p>
          <p className="text-2xl font-extrabold text-[var(--green-700)] tabular-nums mt-1">
            {activeCerts}
          </p>
          <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
            উত্তীর্ণ প্রশিক্ষণার্থী: {graduatedApps} জন
          </p>
        </div>

        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">কর্মসংস্থান / শূন্যপদ</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {placedApps} / {totalVacancies}
          </p>
          <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
            জব আবেদন জমা: {jobApplications.length}টি
          </p>
        </div>

        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">টিকেট সমাধান ও জনবল</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {pct(resolvedTickets, tickets.length)}%
          </p>
          <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
            সমাধান: {resolvedTickets}/{tickets.length} · কর্মরত প্রশিক্ষক: {activeFacultyCount}
          </p>
        </div>
      </div>

      {/* Course-wise Enrollment Trends (Recharts) */}
      <CourseEnrollmentTrendsChart
        applications={scopedApps}
        courses={courses}
        batches={batches}
      />

      {/* Funnel + Trade Demand vs Seats */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 card-box space-y-4">
          <div>
            <h3 className="card-heading">ভর্তি থেকে কর্মসংস্থান ধাপ</h3>
            <p className="text-xs text-[var(--muted)]">
              আবেদনকারীর সংখ্যা অনুযায়ী প্রশিক্ষণ ও প্লেসমেন্ট প্রবাহ
            </p>
          </div>
          <div className="space-y-3">
            {funnelStages.map((stage) => {
              const widthPct = totalApps > 0 ? Math.max(4, pct(stage.count, totalApps)) : 0;
              return (
                <div key={stage.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ink)]">{stage.label}</span>
                    <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                      {stage.count} ({pct(stage.count, totalApps)}%)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-[#eef1ec] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%`, backgroundColor: stage.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--line)] grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-[var(--muted)] font-semibold">সকাল শিফট পছন্দ</p>
              <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                {shiftStats.morning} জন ({pct(shiftStats.morning, totalApps)}%)
              </p>
            </div>
            <div>
              <p className="text-[var(--muted)] font-semibold">বিকাল শিফট পছন্দ</p>
              <p className="text-base font-extrabold text-[var(--ink)] tabular-nums">
                {shiftStats.afternoon} জন ({pct(shiftStats.afternoon, totalApps)}%)
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 card-box space-y-4">
          <div>
            <h3 className="card-heading">ট্রেডভিত্তিক আবেদন ও আসন পূর্ণতার হার</h3>
            <p className="text-xs text-[var(--muted)]">
              প্রতিটি কোর্সে অনুমোদিত আসন, প্রাপ্ত আবেদন, নির্বাচিত প্রার্থী ও সনদ সংখ্যা
            </p>
          </div>
          <div className="space-y-3.5">
            {tradeStats.map((t) => {
              const barWidth = Math.min(100, t.fillPct);
              return (
                <div key={t.id} className="space-y-1.5 pb-3 border-b border-[#eef1ec] last:border-b-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--ink)]">
                      {t.titleBn}{' '}
                      <span className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                        ({t.codePrefix})
                      </span>
                    </p>
                    <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                      আবেদন: <strong className="text-[var(--ink)]">{t.applied}</strong> · নির্বাচিত:{' '}
                      <strong className="text-[var(--green-900)]">{t.selected}</strong>/{t.seats} ·
                      সনদ: <strong className="text-[var(--ok)]">{t.certs}</strong> · প্রশিক্ষক:{' '}
                      <strong className="text-[var(--ink)]">{t.facultyCount}</strong>
                    </p>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#eef1ec] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--green-700)]"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Batch Attendance & Utilization Table */}
      <section className="card-box space-y-3">
        <div>
          <h3 className="card-heading">ব্যাচভিত্তিক হাজিরা ও সনদ অগ্রগতি</h3>
          <p className="text-xs text-[var(--muted)]">
            দৈনিক সংরক্ষিত ক্লাস হাজিরা এবং ব্যাচ অনুযায়ী আসন ব্যবহারের হিসাব
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
                <th className="py-2 pr-3">ব্যাচ কোড</th>
                <th className="py-2 px-3">ব্যাচ ও ট্রেড</th>
                <th className="py-2 px-3">অবস্থা</th>
                <th className="py-2 px-3 text-right">আবেদন</th>
                <th className="py-2 px-3 text-right">নির্বাচিত / আসন</th>
                <th className="py-2 px-3 text-right">হাজিরা সেশন</th>
                <th className="py-2 px-3 text-right">গড় উপস্থিতি</th>
                <th className="py-2 pl-3 text-right">সনদ ইস্যু</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ec]">
              {batchStats.map((b) => (
                <tr key={b.id} className="hover:bg-[#fafbf9]">
                  <td className="py-2.5 pr-3 font-extrabold text-[var(--green-900)] tabular-nums whitespace-nowrap">
                    {b.batchCode}
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-bold text-[var(--ink)]">{b.title}</p>
                    <p className="text-xs text-[var(--muted)]">{b.courseName}</p>
                  </td>
                  <td className="py-2.5 px-3 text-xs font-bold">{b.status}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{b.applied}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[var(--green-900)]">
                    {b.selected} / {b.seats}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{b.sessionCount} দিন</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[var(--ok)]">
                    {b.sessionCount > 0 ? `${b.avgAttendancePct}%` : '—'}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums font-bold">{b.certsIssued}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 3-Column Operations Grid: Location, Education/Jobs, Tickets */}
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <section className="card-box space-y-3">
          <h3 className="card-heading">উপজেলা / অঞ্চলভিত্তিক আবেদনকারী</h3>
          {upazilaCounts.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">কোনো তথ্য নেই।</p>
          ) : (
            <div className="space-y-2.5">
              {upazilaCounts.map(([place, count]) => (
                <div key={place} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[var(--ink)]">{place}</span>
                    <span className="tabular-nums font-bold text-[var(--green-900)]">
                      {count} জন ({pct(count, totalApps)}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#eef1ec] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--amber-dark)]"
                      style={{ width: `${Math.max(6, pct(count, totalApps))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[var(--line)] space-y-1.5">
            <p className="text-xs font-extrabold text-[var(--muted)]">শিক্ষাগত যোগ্যতা</p>
            {eduCounts.map(([edu, count]) => (
              <div key={edu} className="flex justify-between text-xs tabular-nums">
                <span className="text-[var(--ink)] font-semibold">{edu}</span>
                <span className="font-bold text-[var(--green-900)]">{count} জন</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card-box space-y-3">
          <h3 className="card-heading">জব পোর্টাল ও নিয়োগ অগ্রগতি</h3>
          <div className="space-y-2">
            {jobStatusBreakdown.map((item) => (
              <div
                key={item.status}
                className="flex items-center justify-between py-1.5 border-b border-[#eef1ec] last:border-b-0 text-xs"
              >
                <span className="font-bold text-[var(--ink)]">{item.status}</span>
                <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                  {item.count} টি
                </span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-[var(--line)] text-xs text-[var(--muted)] tabular-nums space-y-1">
            <p>
              সক্রিয় চাকরির বিজ্ঞপ্তি: <strong className="text-[var(--ink)]">{jobs.filter((j) => j.active).length}</strong>টি
            </p>
            <p>
              মোট ঘোষিত শূন্যপদ: <strong className="text-[var(--ok)]">{totalVacancies}</strong>টি
            </p>
          </div>
        </section>

        <section className="card-box space-y-3">
          <h3 className="card-heading">হেল্পডেস্ক টিকেট বিশ্লেষণ</h3>
          {ticketCategoryBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">কোনো টিকেট নেই।</p>
          ) : (
            <div className="space-y-2">
              {ticketCategoryBreakdown.map(([cat, count]) => (
                <div
                  key={cat}
                  className="flex items-center justify-between py-1.5 border-b border-[#eef1ec] last:border-b-0 text-xs"
                >
                  <span className="font-bold text-[var(--ink)]">{cat}</span>
                  <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                    {count} টি
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pt-2 border-t border-[var(--line)] text-xs text-[var(--muted)] tabular-nums space-y-1">
            <p>
              খোলা ও প্রক্রিয়াধীন:{' '}
              <strong className="text-[var(--warn)]">
                {tickets.filter((t) => t.status === 'খোলা' || t.status === 'প্রক্রিয়াধীন').length}
              </strong>
              টি
            </p>
            <p>
              সমাধানকৃত ও বন্ধ: <strong className="text-[var(--ok)]">{resolvedTickets}</strong>টি
            </p>
          </div>
        </section>
      </div>

      <section className="card-box space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="card-heading">লিঙ্গ, বয়স ও মাসিক/বার্ষিক বিস্তারিত রিপোর্ট</h3>
            <p className="text-xs text-[var(--muted)]">প্রশিক্ষণার্থীদের জনমিতিক পরিসংখ্যান ও Excel/প্রিন্ট রিপোর্ট।</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportExcelReport} className="btn-primary text-xs px-3.5 py-2">
              <i className="bi bi-file-earmark-excel mr-1" aria-hidden="true"></i> Excel (.xls) ডাউনলোড
            </button>
            <button type="button" onClick={() => window.print()} className="btn-outline text-xs px-3.5 py-2">
              <i className="bi bi-printer mr-1" aria-hidden="true"></i> রিপোর্ট প্রিন্ট
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
            <p className="text-xs font-extrabold text-[var(--green-900)]">লিঙ্গভিত্তিক রিপোর্ট</p>
            {genderBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">তথ্য নেই</p>
            ) : (
              genderBreakdown.map(([g, count]) => (
                <div key={g} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold">{g}</span>
                    <span className="tabular-nums font-bold text-[var(--green-900)]">{count} জন ({pct(count, totalApps)}%)</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.max(4, pct(count, totalApps))}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
            <p className="text-xs font-extrabold text-[var(--green-900)]">বয়সভিত্তিক রিপোর্ট</p>
            {ageBreakdown.map(([bucket, count]) => (
              <div key={bucket} className="flex justify-between text-xs tabular-nums">
                <span className="font-semibold text-[var(--ink)]">{bucket}</span>
                <span className="font-bold text-[var(--green-900)]">{count} জন</span>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
            <p className="text-xs font-extrabold text-[var(--green-900)]">বার্ষিক ও সাম্প্রতিক মাসিক ভর্তি</p>
            <div className="space-y-1 pb-2 border-b border-[var(--line)]">
              {yearlyBreakdown.map(([yr, count]) => (
                <div key={yr} className="flex justify-between text-xs tabular-nums">
                  <span className="font-bold">সাল {yr}</span>
                  <span className="font-extrabold text-[var(--green-900)]">{count} আবেদন</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
              {monthlyBreakdown.map(([m, st]) => (
                <div key={m} className="flex justify-between text-[11px] tabular-nums">
                  <span className="text-[var(--muted)]">{m}</span>
                  <span className="font-semibold">মোট {st.apps} · নির্বাচিত {st.selected}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
