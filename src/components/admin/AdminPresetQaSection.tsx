import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import type { SupportPresetQa } from '../../types';

interface AdminPresetQaSectionProps {
  token: string;
}

const DEFAULT_CATEGORIES = [
  'ভর্তি ও আবেদন',
  'ফি ও মেয়াদ',
  'পরীক্ষা ও ফলাফল',
  'সনদপত্র',
  'জব ও ক্যারিয়ার',
  'যোগাযোগ ও সহায়তা',
  'সাধারণ',
];

const QUICK_LINK_OPTIONS: Array<{ label: string; path: string }> = [
  { label: 'কোনো লিংক নেই', path: '' },
  { label: 'অনলাইন আবেদন করুন (/apply)', path: '/apply' },
  { label: 'আবেদনপত্র ও প্রবেশপত্র ডাউনলোড (/download)', path: '/download' },
  { label: 'চলমান কোর্স ও ব্যাচ (/#coursesSection)', path: '/#coursesSection' },
  { label: 'পরীক্ষার ফলাফল দেখুন (/results)', path: '/results' },
  { label: 'সনদ যাচাই করুন (/support?tab=verify)', path: '/support?tab=verify' },
  { label: 'হেল্পডেস্ক টিকিট (/support?tab=ticket)', path: '/support?tab=ticket' },
  { label: 'জব সেবা ও চাকরি (/jobs)', path: '/jobs' },
];

export function AdminPresetQaSection({ token }: AdminPresetQaSectionProps) {
  const [items, setItems] = useState<SupportPresetQa[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('সব');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupportPresetQa | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [linkPath, setLinkPath] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const loadPresets = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/admin/support-presets', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        status?: string;
        items?: SupportPresetQa[];
        message?: string;
      };
      if (!res.ok || data.status !== 'success') {
        setLoadError(data.message || 'প্রিসেট প্রশ্নোত্তর লোড করা যায়নি।');
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setLoadError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadPresets();
  }, [loadPresets]);

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const okCat = categoryFilter === 'সব' || (item.category || 'সাধারণ') === categoryFilter;
      const okSt =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? item.active : !item.active);
      const okQ =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q);
      return okCat && okSt && okQ;
    });
  }, [items, search, categoryFilter, statusFilter]);

  const visibleIds = useMemo(() => filtered.map((i) => i.id), [filtered]);
  const selection = useBulkSelection(visibleIds);

  const isFiltered =
    search.trim() !== '' || categoryFilter !== 'সব' || statusFilter !== 'all';

  function openCreateModal() {
    setEditing(null);
    setQuestion('');
    setAnswer('');
    setCategory(DEFAULT_CATEGORIES[0]);
    setLinkPath('');
    setLinkLabel('');
    setActive(true);
    setModalOpen(true);
  }

  function openEditModal(item: SupportPresetQa) {
    setEditing(item);
    setQuestion(item.question);
    setAnswer(item.answer);
    setCategory(item.category || 'সাধারণ');
    setLinkPath(item.linkPath || '');
    setLinkLabel(item.linkLabel || '');
    setActive(item.active);
    setModalOpen(true);
  }

  function handleQuickLinkSelect(nextPath: string) {
    setLinkPath(nextPath);
    if (!nextPath) {
      setLinkLabel('');
      return;
    }
    const found = QUICK_LINK_OPTIONS.find((opt) => opt.path === nextPath);
    if (found && !linkLabel.trim()) {
      setLinkLabel(found.label.replace(/\s*\(.*\)\s*$/, '').trim());
    }
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedQ = question.trim();
    const trimmedA = answer.trim();
    if (!trimmedQ || !trimmedA) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'অনুগ্রহ করে প্রশ্ন এবং উত্তর উভয়ই লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    const trimmedPath = linkPath.trim();
    if (trimmedPath && (!trimmedPath.startsWith('/') || trimmedPath.startsWith('//'))) {
      await Swal.fire({
        icon: 'warning',
        title: 'সঠিক লিংক দিন',
        text: 'লিংকটি অবশ্যই / দিয়ে শুরু হতে হবে (যেমন: /apply বা /results)।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        question: trimmedQ,
        answer: trimmedA,
        category: category.trim() || 'সাধারণ',
        linkPath: trimmedPath,
        linkLabel: trimmedPath ? linkLabel.trim() || 'বিস্তারিত দেখুন' : '',
        active,
      };
      const url = editing
        ? `/api/admin/support-presets/${encodeURIComponent(editing.id)}`
        : '/api/admin/support-presets';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== 'success') {
        await Swal.fire({
          icon: 'error',
          title: 'সংরক্ষণ করা যায়নি',
          text: data.message || 'আবার চেষ্টা করুন।',
          confirmButtonColor: '#b42318',
        });
        return;
      }
      setModalOpen(false);
      await loadPresets();
      window.dispatchEvent(new CustomEvent('ttc-support-presets-updated'));
      await Swal.fire({
        icon: 'success',
        title: editing ? 'প্রশ্নোত্তর আপডেট হয়েছে' : 'নতুন প্রশ্নোত্তর যুক্ত হয়েছে',
        text: 'সাইটের সহায়তা ডেস্কে পরিবর্তনটি সঙ্গে সঙ্গে দেখা যাবে।',
        timer: 1800,
        showConfirmButton: false,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: SupportPresetQa) {
    try {
      const res = await fetch(
        `/api/admin/support-presets/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ active: !item.active }),
        }
      );
      if (res.ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, active: !item.active } : row
          )
        );
        window.dispatchEvent(new CustomEvent('ttc-support-presets-updated'));
      }
    } catch {
      // ignore transient error
    }
  }

  async function handleMove(id: string, direction: -1 | 1) {
    if (reordering || isFiltered) return;
    const idx = items.findIndex((i) => i.id === id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= items.length) return;
    const next = items.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setItems(next.map((item, index) => ({ ...item, order: index + 1 })));
    setReordering(true);
    try {
      const res = await fetch('/api/admin/support-presets/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderedIds: next.map((i) => i.id) }),
      });
      if (res.ok) {
        window.dispatchEvent(new CustomEvent('ttc-support-presets-updated'));
      } else {
        await loadPresets();
      }
    } finally {
      setReordering(false);
    }
  }

  async function handleDelete(item: SupportPresetQa) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'প্রশ্নোত্তরটি মুছে ফেলবেন?',
      text: item.question,
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(
      `/api/admin/support-presets/${encodeURIComponent(item.id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok) {
      await loadPresets();
      window.dispatchEvent(new CustomEvent('ttc-support-presets-updated'));
    }
  }

  async function handleBulkDelete() {
    if (selection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const result = await confirmAndRunBulkDelete({
        token,
        ids: selection.selectedIds,
        labelBn: 'প্রশ্নোত্তর',
        getUrl: (id) => `/api/admin/support-presets/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        selection.clear();
        await loadPresets();
        window.dispatchEvent(new CustomEvent('ttc-support-presets-updated'));
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  const activeCount = items.filter((i) => i.active).length;
  const inactiveCount = items.length - activeCount;
  const uniqueCategoryCount = new Set(items.map((i) => i.category || 'সাধারণ')).size;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট প্রিসেট প্রশ্ন</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {items.length}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সক্রিয় (সাইটে দৃশ্যমান)</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">লুকানো / নিষ্ক্রিয়</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {inactiveCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট বিভাগ</p>
          <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums mt-1">
            {uniqueCategoryCount}
          </p>
        </div>
      </div>

      {/* Main Panel */}
      <section className="card-box space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="card-heading">
              প্রিসেট প্রশ্নোত্তর (সহায়তা ডেস্ক) ({filtered.length})
            </h2>
            <p className="text-xs text-[var(--muted)]">
              লাইভ চ্যাটের পরিবর্তে ভিজিটররা নিচের ডানপাশের সহায়তা বাটনে ক্লিক করে এখানে
              নির্ধারিত প্রশ্ন ও উত্তরগুলোই দেখতে পাবেন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-plus-lg mr-1" aria-hidden="true"></i>নতুন প্রশ্নোত্তর যোগ
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-[#eef1ec] p-1 rounded-xl w-fit">
            {[
              { id: 'all' as const, label: 'সব' },
              { id: 'active' as const, label: 'সক্রিয়' },
              { id: 'inactive' as const, label: 'নিষ্ক্রিয়' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-[var(--green-900)] shadow-sm'
                    : 'bg-transparent text-[var(--muted)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="বিভাগ ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-2 text-xs font-bold"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="সব">সকল বিভাগ</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="প্রশ্ন বা উত্তর খুঁজুন..."
              className="form-control min-h-[38px] py-1.5 text-sm w-full sm:w-56 min-w-0"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {isFiltered && items.length > 0 && (
          <p className="text-[11.5px] text-[var(--muted)]">
            ক্রম (উপরে/নিচে) পরিবর্তন করতে ফিল্টার ও সার্চ খালি করুন।
          </p>
        )}

        <BulkSelectBar
          totalCount={filtered.length}
          selectedCount={selection.selectedCount}
          allSelected={selection.allSelected}
          onToggleAll={selection.toggleAll}
          onClear={selection.clear}
          onDeleteSelected={() => void handleBulkDelete()}
          deleting={bulkDeleting}
          labelBn="প্রশ্নোত্তর"
          compact
        />

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--muted)]">
            প্রশ্নোত্তর তালিকা লোড হচ্ছে...
          </div>
        ) : loadError ? (
          <div className="py-8 text-center border border-[#f4c3bd] bg-[var(--bad-bg)] rounded-xl space-y-2">
            <p className="text-xs font-bold text-[var(--bad)]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadPresets()}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#f4c3bd] text-xs font-bold text-[var(--bad)] cursor-pointer"
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)] space-y-2">
            <p>কোনো প্রিসেট প্রশ্নোত্তর পাওয়া যায়নি।</p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                প্রথম প্রশ্নোত্তর যোগ করুন
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#eef1ec]">
            {filtered.map((item, idx) => (
              <div
                key={item.id}
                className={`py-4 px-2 -mx-2 rounded-lg flex flex-col lg:flex-row lg:items-start justify-between gap-3 ${
                  selection.selectedSet.has(item.id)
                    ? 'bg-[#fff5f4]'
                    : !item.active
                      ? 'opacity-70'
                      : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    aria-label={`${item.question} নির্বাচন`}
                    checked={selection.selectedSet.has(item.id)}
                    onChange={() => selection.toggleOne(item.id)}
                    className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                  />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-extrabold text-[var(--green-900)] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-[var(--muted)]">
                        {item.category || 'সাধারণ'}
                      </span>
                      <span className="text-[var(--muted)]">·</span>
                      <span
                        className={`font-extrabold ${
                          item.active ? 'text-[var(--ok)]' : 'text-[var(--warn)]'
                        }`}
                      >
                        {item.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </span>
                      {item.linkPath && (
                        <>
                          <span className="text-[var(--muted)]">·</span>
                          <span className="text-[var(--green-700)] font-semibold">
                            বাটন: {item.linkLabel || item.linkPath} ({item.linkPath})
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-extrabold text-sm text-[var(--ink)]">{item.question}</p>
                    <p className="text-xs text-[#4b584f] leading-relaxed whitespace-pre-line">
                      {item.answer}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isFiltered || reordering || idx === 0}
                    onClick={() => void handleMove(item.id, -1)}
                    title="উপরে তুলুন"
                    aria-label="উপরে তুলুন"
                    className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-arrow-up" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    disabled={isFiltered || reordering || idx === filtered.length - 1}
                    onClick={() => void handleMove(item.id, 1)}
                    title="নিচে নামান"
                    aria-label="নিচে নামান"
                    className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white text-[var(--ink)] text-xs cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-arrow-down" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(item)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
                      item.active
                        ? 'border-[#e8d5a8] bg-[#fffaf0] text-[#8a5b00]'
                        : 'border-[#c5dfd2] bg-[var(--green-50)] text-[var(--green-900)]'
                    }`}
                  >
                    {item.active ? 'লুকান' : 'সক্রিয় করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                  >
                    সম্পাদনা
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-extrabold text-[var(--green-700)]">
                  সহায়তা ডেস্ক প্রিসেট প্রশ্নোত্তর
                </p>
                <h3 className="text-base font-extrabold text-[var(--ink)]">
                  {editing ? 'প্রশ্নোত্তর সম্পাদনা করুন' : 'নতুন প্রিসেট প্রশ্নোত্তর যোগ করুন'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div>
              <label className="form-label" htmlFor="pqaQuestion">
                প্রশ্ন <span className="req">*</span>
              </label>
              <input
                id="pqaQuestion"
                type="text"
                required
                maxLength={260}
                placeholder="যেমন: কীভাবে অনলাইনে ভর্তি আবেদন করব?"
                className="form-control"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="pqaAnswer">
                নির্ধারিত উত্তর <span className="req">*</span>
              </label>
              <textarea
                id="pqaAnswer"
                rows={5}
                required
                maxLength={3000}
                placeholder={'ভিজিটর এই প্রশ্নে ক্লিক করলে এই উত্তরটি দেখতে পাবেন।\nতালিকা দেখাতে প্রতি লাইনের শুরুতে "- " ব্যবহার করতে পারেন।'}
                className="form-control"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="form-label" htmlFor="pqaCategory">
                  বিভাগ
                </label>
                <input
                  id="pqaCategory"
                  type="text"
                  list="pqaCategorySuggestions"
                  maxLength={60}
                  className="form-control"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <datalist id="pqaCategorySuggestions">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="form-label" htmlFor="pqaQuickLink">
                  ঐচ্ছিক পেজ লিংক বাটন
                </label>
                <select
                  id="pqaQuickLink"
                  className="form-select"
                  value={
                    QUICK_LINK_OPTIONS.some((o) => o.path === linkPath)
                      ? linkPath
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') return;
                    handleQuickLinkSelect(e.target.value);
                  }}
                >
                  {QUICK_LINK_OPTIONS.map((opt) => (
                    <option key={opt.path || 'none'} value={opt.path}>
                      {opt.label}
                    </option>
                  ))}
                  {!QUICK_LINK_OPTIONS.some((o) => o.path === linkPath) && (
                    <option value="__custom__">কাস্টম লিংক ({linkPath})</option>
                  )}
                </select>
              </div>
            </div>

            {linkPath && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="form-label" htmlFor="pqaLinkPath">
                    লিংক পথ (Path)
                  </label>
                  <input
                    id="pqaLinkPath"
                    type="text"
                    placeholder="/apply"
                    className="form-control"
                    value={linkPath}
                    onChange={(e) => setLinkPath(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="pqaLinkLabel">
                    বাটনের লেখা
                  </label>
                  <input
                    id="pqaLinkLabel"
                    type="text"
                    maxLength={60}
                    placeholder="যেমন: অনলাইন আবেদন করুন"
                    className="form-control"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm font-semibold text-[var(--ink)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 accent-[var(--green-900)]"
              />
              <span>সাইটের সহায়তা ডেস্কে সক্রিয় রাখুন</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : editing ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
