import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdmissionBatch, ApplicationRecord, CourseItem } from '../../types';

interface CourseEnrollmentTrendsChartProps {
  applications: ApplicationRecord[];
  courses: CourseItem[];
  batches: AdmissionBatch[];
  compact?: boolean;
  onOpenFullAnalytics?: () => void;
}

type TrendViewMode = 'timeline' | 'batch' | 'comparison';
type TrendMetricMode = 'enrolled' | 'applied';
type AccumulationMode = 'cumulative' | 'daily';

const COURSE_PALETTE = [
  '#0c3b2e', // Deep Forest Green
  '#d97706', // Amber Gold
  '#0284c7', // Ocean Blue
  '#15803d', // Emerald Green
  '#7c3aed', // Violet
  '#be123c', // Crimson Rose
  '#0f766e', // Teal
];

const MONTHS_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseAppDate(timestamp?: string): { sortKey: string; label: string } {
  if (!timestamp) return { sortKey: '9999-99-99', label: 'তারিখহীন' };
  const raw = timestamp.trim();

  // Match DD-MMM-YYYY (e.g. "10-Dec-2026 10:30 AM")
  const dmyMatch = raw.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const monthIdx = MONTHS_MAP[dmyMatch[2].toLowerCase()];
    const year = Number(dmyMatch[3]);
    if (monthIdx !== undefined && !Number.isNaN(day) && !Number.isNaN(year)) {
      const mm = String(monthIdx + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return {
        sortKey: `${year}-${mm}-${dd}`,
        label: `${dd} ${SHORT_MONTHS[monthIdx]} '${String(year).slice(-2)}`,
      };
    }
  }

  // Match YYYY-MM-DD
  const isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const dd = isoMatch[3];
    const mName = SHORT_MONTHS[monthIdx] || isoMatch[2];
    return {
      sortKey: `${isoMatch[1]}-${isoMatch[2]}-${dd}`,
      label: `${dd} ${mName} '${String(year).slice(-2)}`,
    };
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const mIdx = parsed.getMonth();
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(mIdx + 1).padStart(2, '0');
    return {
      sortKey: `${year}-${mm}-${dd}`,
      label: `${dd} ${SHORT_MONTHS[mIdx]} '${String(year).slice(-2)}`,
    };
  }

  return { sortKey: raw, label: raw.slice(0, 12) };
}

function resolveCourseId(app: ApplicationRecord, courses: CourseItem[]): string {
  if (app.courseId && courses.some((c) => c.id === app.courseId)) {
    return app.courseId;
  }
  const byName = courses.find((c) => c.titleBn === app.courseName);
  if (byName) return byName.id;
  return app.courseId || app.courseName || 'other';
}

function shortCourseName(titleBn: string, codePrefix?: string): string {
  const words = titleBn.trim().split(/\s+/);
  if (words.length <= 2) return titleBn;
  return codePrefix ? `${words.slice(0, 2).join(' ')} (${codePrefix})` : words.slice(0, 2).join(' ');
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  unitLabel?: string;
}

function AnalyticsTooltip({ active, payload, label, unitLabel = 'জন' }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white border border-[var(--line)] rounded-xl shadow-md px-3.5 py-2.5 text-xs space-y-1.5 max-w-[260px]">
      <p className="font-extrabold text-[var(--green-900)] border-b border-[#eef1ec] pb-1">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey || entry.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--ink)] font-semibold truncate">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color || '#0c3b2e' }}
                aria-hidden="true"
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-extrabold text-[var(--ink)] tabular-nums shrink-0">
              {entry.value ?? 0} {unitLabel}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CourseEnrollmentTrendsChart({
  applications,
  courses,
  batches,
  compact = false,
  onOpenFullAnalytics,
}: CourseEnrollmentTrendsChartProps) {
  const [viewMode, setViewMode] = useState<TrendViewMode>('timeline');
  const [metricMode, setMetricMode] = useState<TrendMetricMode>('applied');
  const [accMode, setAccMode] = useState<AccumulationMode>('cumulative');
  const [hiddenCourseIds, setHiddenCourseIds] = useState<string[]>([]);

  // Active series definitions based on courses + any unmatched course references in applications
  const courseSeries = useMemo(() => {
    const map = new Map<string, { id: string; label: string; shortLabel: string; color: string; seats: number }>();
    courses.forEach((c, idx) => {
      map.set(c.id, {
        id: c.id,
        label: c.titleBn,
        shortLabel: shortCourseName(c.titleBn, c.codePrefix),
        color: COURSE_PALETTE[idx % COURSE_PALETTE.length],
        seats: c.seats || 0,
      });
    });
    applications.forEach((a) => {
      const cid = resolveCourseId(a, courses);
      if (!map.has(cid)) {
        const idx = map.size;
        map.set(cid, {
          id: cid,
          label: a.courseName || cid,
          shortLabel: shortCourseName(a.courseName || cid),
          color: COURSE_PALETTE[idx % COURSE_PALETTE.length],
          seats: 30,
        });
      }
    });
    return Array.from(map.values());
  }, [courses, applications]);

  function toggleCourseVisibility(courseId: string) {
    setHiddenCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  }

  // 1. Timeline data (daily + cumulative across all dates)
  const timelineData = useMemo(() => {
    const dateMap = new Map<string, { sortKey: string; label: string; counts: Record<string, number> }>();
    const filtered =
      metricMode === 'enrolled'
        ? applications.filter((a) => a.appStatus === 'নির্বাচিত')
        : applications;

    for (const app of filtered) {
      const { sortKey, label } = parseAppDate(app.timestamp);
      const cid = resolveCourseId(app, courses);
      let bucket = dateMap.get(sortKey);
      if (!bucket) {
        bucket = { sortKey, label, counts: {} };
        dateMap.set(sortKey, bucket);
      }
      bucket.counts[cid] = (bucket.counts[cid] || 0) + 1;
    }

    const sorted = Array.from(dateMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const running: Record<string, number> = {};

    return sorted.map((bucket) => {
      const row: Record<string, string | number> = {
        date: bucket.label,
      };
      let total = 0;
      for (const cs of courseSeries) {
        const dailyCount = bucket.counts[cs.id] || 0;
        running[cs.id] = (running[cs.id] || 0) + dailyCount;
        const val = accMode === 'cumulative' ? running[cs.id] : dailyCount;
        row[cs.id] = val;
        total += val;
      }
      row.total = total;
      return row;
    });
  }, [applications, courses, courseSeries, metricMode, accMode]);

  // 2. Batch / Session trend data
  const batchTrendData = useMemo(() => {
    const sessionLabels = new Map<string, { label: string; order: number; counts: Record<string, number> }>();
    const filtered =
      metricMode === 'enrolled'
        ? applications.filter((a) => a.appStatus === 'নির্বাচিত')
        : applications;

    // Pre-seed known batch titles in order
    batches.forEach((b, idx) => {
      const key = b.title || b.batchCode;
      if (!sessionLabels.has(key)) {
        sessionLabels.set(key, { label: key, order: 100 + idx, counts: {} });
      }
    });

    for (const app of filtered) {
      const matchedBatch = batches.find((b) => b.id === app.batchId || b.title === app.batch);
      const rawSession = matchedBatch?.title || app.batch || 'সাধারণ ব্যাচ';
      const existing = sessionLabels.get(rawSession);
      const orderHint = rawSession.includes('২০২৬') ? 10 : rawSession.includes('২০২৭') ? 200 : 300;
      const bucket = existing || { label: rawSession, order: orderHint, counts: {} };
      const cid = resolveCourseId(app, courses);
      bucket.counts[cid] = (bucket.counts[cid] || 0) + 1;
      sessionLabels.set(rawSession, bucket);
    }

    return Array.from(sessionLabels.values())
      .filter((b) => Object.values(b.counts).some((v) => v > 0))
      .sort((a, b) => a.order - b.order)
      .map((bucket) => {
        const row: Record<string, string | number> = {
          session: bucket.label.length > 26 ? `${bucket.label.slice(0, 24)}…` : bucket.label,
        };
        for (const cs of courseSeries) {
          row[cs.id] = bucket.counts[cs.id] || 0;
        }
        return row;
      });
  }, [applications, batches, courses, courseSeries, metricMode]);

  // 3. Course comparison data (Seats vs Applied vs Selected vs Graduated/Placed)
  const comparisonData = useMemo(() => {
    return courseSeries.map((cs) => {
      const cApps = applications.filter((a) => resolveCourseId(a, courses) === cs.id);
      const enrolled = cApps.filter((a) => a.appStatus === 'নির্বাচিত').length;
      const pending = cApps.filter((a) => a.appStatus === 'অপেক্ষমাণ').length;
      const placedOrCert = cApps.filter(
        (a) => a.traineeStatus === 'উত্তীর্ণ ও সনদপ্রাপ্ত' || a.traineeStatus === 'চাকরিতে নিযুক্ত'
      ).length;
      return {
        course: cs.shortLabel,
        fullCourse: cs.label,
        seats: cs.seats,
        applied: cApps.length,
        enrolled,
        pending,
        completed: placedOrCert,
      };
    });
  }, [applications, courses, courseSeries]);

  const totalApplied = applications.length;
  const totalEnrolled = applications.filter((a) => a.appStatus === 'নির্বাচিত').length;
  const totalSeats = courses.reduce((acc, c) => acc + (c.seats || 0), 0);
  const topCourse = useMemo(() => {
    if (comparisonData.length === 0) return null;
    return [...comparisonData].sort((a, b) => b.applied - a.applied)[0];
  }, [comparisonData]);

  const visibleSeries = courseSeries.filter((cs) => !hiddenCourseIds.includes(cs.id));

  return (
    <section className="card-box space-y-4">
      {/* Header & View Switchers */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="card-heading">কোর্সভিত্তিক ভর্তি ও এনরোলমেন্ট প্রবণতা (Enrollment Trends)</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
            মোট আবেদন: <strong className="text-[var(--ink)]">{totalApplied}</strong> · নির্বাচিত:{' '}
            <strong className="text-[var(--green-900)]">{totalEnrolled}</strong>/{totalSeats} আসন
            {topCourse ? ` · সর্বোচ্চ চাহিদা: ${topCourse.fullCourse} (${topCourse.applied} জন)` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chart View Mode Segmented Switch */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#eef1ec]">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              সময়রেখা প্রবণতা
            </button>
            <button
              type="button"
              onClick={() => setViewMode('batch')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'batch'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              ব্যাচ / সেশন অনুযায়ী
            </button>
            <button
              type="button"
              onClick={() => setViewMode('comparison')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'comparison'
                  ? 'bg-white text-[var(--green-900)] shadow-xs'
                  : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              আসন বনাম ভর্তি
            </button>
          </div>

          {onOpenFullAnalytics && (
            <button
              type="button"
              onClick={onOpenFullAnalytics}
              className="px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap shrink-0"
            >
              পূর্ণ অ্যানালিটিক্স
            </button>
          )}
        </div>
      </div>

      {/* Sub-Controls & Interactive Course Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#eef1ec]">
        {viewMode !== 'comparison' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--line)] bg-[#fafbf9]">
              <button
                type="button"
                onClick={() => setMetricMode('applied')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 ${
                  metricMode === 'applied'
                    ? 'bg-[var(--green-900)] text-white'
                    : 'bg-transparent text-[var(--muted)]'
                }`}
              >
                সকল আবেদন
              </button>
              <button
                type="button"
                onClick={() => setMetricMode('enrolled')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 ${
                  metricMode === 'enrolled'
                    ? 'bg-[var(--green-900)] text-white'
                    : 'bg-transparent text-[var(--muted)]'
                }`}
              >
                নির্বাচিত ভর্তি
              </button>
            </div>

            {viewMode === 'timeline' && (
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--line)] bg-[#fafbf9]">
                <button
                  type="button"
                  onClick={() => setAccMode('cumulative')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 ${
                    accMode === 'cumulative'
                      ? 'bg-[var(--amber)] text-[#2a1d00]'
                      : 'bg-transparent text-[var(--muted)]'
                  }`}
                >
                  ক্রমবর্ধমান (Cumulative)
                </button>
                <button
                  type="button"
                  onClick={() => setAccMode('daily')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0 ${
                    accMode === 'daily'
                      ? 'bg-[var(--amber)] text-[#2a1d00]'
                      : 'bg-transparent text-[var(--muted)]'
                  }`}
                >
                  দৈনিক (Daily)
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted)]">
            প্রতিটি ট্রেডের মোট আবেদন, নির্বাচিত ভর্তি এবং অনুমোদিত আসন সংখ্যার তুলনামূলক চিত্র
          </p>
        )}

        {/* Course Toggle Buttons (only when viewing multi-course trends) */}
        {viewMode !== 'comparison' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {courseSeries.map((cs) => {
              const hidden = hiddenCourseIds.includes(cs.id);
              return (
                <button
                  key={cs.id}
                  type="button"
                  onClick={() => toggleCourseVisibility(cs.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-opacity ${
                    hidden
                      ? 'border-[var(--line)] bg-[#fafbf9] text-[var(--muted)] opacity-55'
                      : 'border-[var(--line)] bg-white text-[var(--ink)]'
                  }`}
                  title={hidden ? 'চার্টে দেখাতে ক্লিক করুন' : 'চার্ট থেকে লুকাতে ক্লিক করুন'}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: cs.color }}
                    aria-hidden="true"
                  />
                  <span>{cs.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Recharts Canvas */}
      {applications.length === 0 ? (
        <div className="h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-[var(--line)] rounded-xl bg-[#fafbf9] p-6">
          <p className="text-sm font-bold text-[var(--ink)]">এখনও কোনো ভর্তি আবেদন জমা পড়েনি</p>
          <p className="text-xs text-[var(--muted)] mt-1">
            নতুন আবেদন জমা হওয়ার সাথে সাথে কোর্সভিত্তিক এনরোলমেন্ট চার্ট স্বয়ংক্রিয়ভাবে আপডেট হবে।
          </p>
        </div>
      ) : (
        <div className={`w-full min-w-0 ${compact ? 'h-[280px]' : 'h-[330px]'}`}>
          <ResponsiveContainer width="100%" height="100%">
            {viewMode === 'timeline' ? (
              <AreaChart data={timelineData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <defs>
                  {visibleSeries.map((cs) => (
                    <linearGradient key={cs.id} id={`grad-${cs.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={cs.color} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={cs.color} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e8e1" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={{ stroke: '#d6dcd3' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600, paddingTop: '8px' }}
                />
                {visibleSeries.map((cs) => (
                  <Area
                    key={cs.id}
                    type="monotone"
                    dataKey={cs.id}
                    name={cs.shortLabel}
                    stroke={cs.color}
                    strokeWidth={2.25}
                    fill={`url(#grad-${cs.id})`}
                    dot={{ r: 3.5, strokeWidth: 1.5, fill: '#fff' }}
                    activeDot={{ r: 5.5 }}
                  />
                ))}
              </AreaChart>
            ) : viewMode === 'batch' ? (
              <BarChart data={batchTrendData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e8e1" vertical={false} />
                <XAxis
                  dataKey="session"
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={{ stroke: '#d6dcd3' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600, paddingTop: '8px' }}
                />
                {visibleSeries.map((cs) => (
                  <Bar
                    key={cs.id}
                    dataKey={cs.id}
                    name={cs.shortLabel}
                    fill={cs.color}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={38}
                  />
                ))}
              </BarChart>
            ) : (
              <ComposedChart data={comparisonData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e8e1" vertical={false} />
                <XAxis
                  dataKey="course"
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={{ stroke: '#d6dcd3' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#4c5b53', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600, paddingTop: '8px' }}
                />
                <Bar
                  dataKey="applied"
                  name="মোট আবেদন"
                  fill="#0284c7"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="enrolled"
                  name="নির্বাচিত ভর্তি"
                  fill="#0c3b2e"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="completed"
                  name="উত্তীর্ণ / প্লেসমেন্ট"
                  fill="#15803d"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
                <Line
                  type="monotone"
                  dataKey="seats"
                  name="অনুমোদিত আসন"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#d97706' }}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
